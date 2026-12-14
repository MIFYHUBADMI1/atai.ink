import "server-only"

import { randomUUID } from "crypto"
import type { Collection } from "mongodb"
import { ObjectId } from "mongodb"

import { AppError } from "@/lib/errors"
import { hashPassword } from "@/lib/auth/crypto"
import { getDb } from "@/lib/db/mongodb"
import {
  agentActivityCol,
  agentEventsCol,
  agentFindingsCol,
  agentMemoryCol,
  agentMetricSnapshotsCol,
  agentRunsCol,
  agentSweepsCol,
  agentTasksCol,
  analyticsEventsCol,
  assistantConversationsCol,
  autonomousAgentsCol,
  businessDomainsCol,
  businessKnowledgeChunksCol,
  businessKnowledgeDocumentsCol,
  businessMembersCol,
  businessesCol,
  cofounderConversationsCol,
  connectedApplicationsCol,
  contentItemsCol,
  creditLedgerCol,
  projectsCol,
  referralLinksCol,
  seoAuditsCol,
  seoSuggestionsCol,
  subscriptionRecordsCol,
  usersCol,
} from "@/lib/db/collections"
import { growthPackagePurchasesCol } from "@/lib/db/growth-package-collections"
import { chunkKnowledgeText } from "@/lib/connected-business/knowledge/chunk"
import { LOCAL_EMBEDDING_DIMENSIONS, LOCAL_EMBEDDING_MODEL } from "@/lib/connected-business/knowledge/embed"
import { tokenizeKnowledgeText } from "@/lib/connected-business/knowledge/text"
import { logger } from "@/lib/logging/logger"
import type { UserDoc } from "@/lib/types/db"

import { DEMO_SEED_VERSION, type DemoKind } from "./constants"
import { DEMO_PRIVATE_PASSWORD } from "./credentials"
import { buildDemoDataset } from "./datasets"

const SEED_LOCK_MS = 120_000
const LOCK_COLLECTION = "demo_seed_locks"

export interface DemoSeedResult {
  userId: string
  kind: DemoKind
  email: string
  seeded: boolean
}

function localVector(text: string): number[] {
  const vector = new Array<number>(LOCAL_EMBEDDING_DIMENSIONS).fill(0)
  for (const token of tokenizeKnowledgeText(text)) {
    let hash = 2166136261
    for (let index = 0; index < token.length; index += 1) {
      hash ^= token.charCodeAt(index)
      hash = Math.imul(hash, 16777619)
    }
    vector[Math.abs(hash) % LOCAL_EMBEDDING_DIMENSIONS] += 1
  }
  const norm = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0))
  return norm > 0 ? vector.map((value) => value / norm) : vector
}

async function upsertDocs(col: Collection<any>, docs: Array<Record<string, unknown>>) {
  for (const doc of docs) {
    const { _id, ...rest } = doc
    try {
      await col.updateOne(
        { id: doc.id },
        { $set: rest, $setOnInsert: { _id: _id ?? new ObjectId() } },
        { upsert: true },
      )
    } catch (error) {
      logger.error("demo.seed", "document upsert failed", {
        collection: col.collectionName,
        id: doc.id,
        message: error instanceof Error ? error.message : String(error),
      })
      throw error
    }
  }
}

async function acquireSeedLock(kind: DemoKind): Promise<{ lockId: string; owner: string }> {
  const db = await getDb()
  const locks = db.collection<{ _id: string; owner?: string; expiresAt?: number; startedAt?: number }>(LOCK_COLLECTION)
  const lockId = `demo-seed-${kind}`
  const owner = randomUUID()
  const now = Date.now()
  try {
    await locks.findOneAndUpdate(
      { _id: lockId, expiresAt: { $lt: now } },
      { $set: { owner, expiresAt: now + SEED_LOCK_MS, startedAt: now } },
      { upsert: true, returnDocument: "after" },
    )
  } catch (error) {
    if ((error as { code?: number }).code === 11000) {
      throw new AppError("RATE_LIMITED", "The demo is being prepared. Please try again in a moment.", 409)
    }
    throw error
  }
  return { lockId, owner }
}

async function releaseSeedLock(lockId: string, owner: string) {
  try {
    const db = await getDb()
    await db.collection<{ _id: string; owner?: string }>(LOCK_COLLECTION).deleteOne({ _id: lockId, owner })
  } catch (error) {
    logger.warn("demo.seed", "lock release failed", { message: error instanceof Error ? error.message : String(error) })
  }
}

function userFields(input: {
  id: string
  email: string
  name: string
  isDemo: boolean
  demoKind: DemoKind
  now: number
  subscriptionCredits: number
  permanentCredits: number
  subscriptionPeriodStart?: number
  subscriptionPeriodEnd?: number
  planId: string
  onboarding?: UserDoc["onboarding"]
  referralCode?: string
  passwordHash?: string
}): Partial<UserDoc> {
  const total = input.subscriptionCredits + input.permanentCredits
  return {
    id: input.id,
    email: input.email,
    name: input.name,
    authProvider: "password",
    ...(input.passwordHash ? { passwordHash: input.passwordHash } : {}),
    emailVerified: true,
    credits: total,
    subscriptionCredits: input.subscriptionCredits,
    permanentCredits: input.permanentCredits,
    subscriptionPeriodStart: input.subscriptionPeriodStart,
    subscriptionPeriodEnd: input.subscriptionPeriodEnd,
    creditBuckets: input.subscriptionPeriodStart && input.subscriptionPeriodEnd
      ? [{
          bucketId: `demo_bucket_${input.demoKind}`,
          subscriptionId: `sub_demo_${input.demoKind}`,
          planId: input.planId,
          amount: input.subscriptionCredits,
          originalAmount: input.subscriptionCredits,
          expiresAt: input.subscriptionPeriodEnd,
          createdAt: input.subscriptionPeriodStart,
        }]
      : [],
    isAdmin: false,
    isDemo: input.isDemo,
    demoKind: input.demoKind,
    onboarding: input.onboarding,
    referralCode: input.referralCode,
    theme: "light",
    updatedAt: input.now,
  }
}

async function upsertUser(fields: Partial<UserDoc>, now: number) {
  const users = await usersCol()
  const existing = fields.id ? await users.findOne({ id: fields.id }) : null
  try {
    await users.updateOne(
      { id: fields.id },
      { $set: fields, $setOnInsert: { _id: existing?._id ?? new ObjectId(), createdAt: now } },
      { upsert: true },
    )
  } catch (error) {
    logger.error("demo.seed", "user upsert failed", {
      id: fields.id,
      email: fields.email,
      message: error instanceof Error ? error.message : String(error),
    })
    throw error
  }
}

export async function seedDemoAccount(kind: DemoKind, options: { force?: boolean } = {}): Promise<DemoSeedResult> {
  if (kind !== "public" && kind !== "private") {
    throw new AppError("VALIDATION", "Unknown demo account kind.", 400)
  }

  const users = await usersCol()
  const dataset = buildDemoDataset(kind)
  const existing = await users.findOne({ id: dataset.user.id })
  if (!options.force && existing?.demoVersion === DEMO_SEED_VERSION && existing.demoSeededAt) {
    return { userId: dataset.user.id, kind, email: dataset.user.email, seeded: false }
  }

  const { lockId, owner } = await acquireSeedLock(kind)
  try {
    const now = Date.now()
    const data = buildDemoDataset(kind, now)
    const total = data.plan.subscriptionCredits + data.plan.permanentCredits
    const passwordHash = kind === "private" ? await hashPassword(DEMO_PRIVATE_PASSWORD) : undefined

    await upsertUser(userFields({
      id: data.user.id,
      email: data.user.email,
      name: data.user.name,
      isDemo: true,
      demoKind: kind,
      now,
      subscriptionCredits: data.plan.subscriptionCredits,
      permanentCredits: data.plan.permanentCredits,
      subscriptionPeriodStart: data.subscription.currentPeriodStart,
      subscriptionPeriodEnd: data.subscription.currentPeriodEnd,
      planId: data.plan.commercialPlanId,
      referralCode: data.referralLink.code,
      passwordHash,
      onboarding: {
        source: "demo",
        role: "founder",
        signalType: "url",
        businessDescription: data.business.description,
        destination: "operate",
        businessGoal: kind === "public" ? "grow subscriptions" : "grow qualified conversations",
        revenueTarget: kind === "public" ? "10k_50k" : "50k_100k",
        targetUsers: data.project.intake?.targetCustomers ?? data.business.description,
        effortScale: 3,
        hoursPerDay: "4_6",
        intent: "business",
        selectedPlanId: data.plan.commercialPlanId,
        planConfirmedAt: now - 90 * 86_400_000,
        path: "connect",
        completedAt: now - 88 * 86_400_000,
      },
    }), now)

    await upsertUser(userFields({
      id: data.teammate.id,
      email: data.teammate.email,
      name: data.teammate.name,
      isDemo: true,
      demoKind: kind,
      now,
      subscriptionCredits: 0,
      permanentCredits: 0,
      planId: data.plan.commercialPlanId,
      onboarding: { source: "demo", path: "connect", selectedPlanId: data.plan.commercialPlanId, planConfirmedAt: now - 60 * 86_400_000, completedAt: now - 60 * 86_400_000 },
    }), now)

    await upsertDocs(await businessesCol(), [data.business as unknown as Record<string, unknown>])
    await upsertDocs(await businessMembersCol(), data.members as unknown as Array<Record<string, unknown>>)
    await upsertDocs(await connectedApplicationsCol(), data.applications as unknown as Array<Record<string, unknown>>)
    await upsertDocs(await businessDomainsCol(), [data.domain as unknown as Record<string, unknown>])
    await upsertDocs(await projectsCol(), [data.project as unknown as Record<string, unknown>, data.buildProject as unknown as Record<string, unknown>])
    await upsertDocs(await seoAuditsCol(), [data.seoAudit as unknown as Record<string, unknown>])
    await upsertDocs(await seoSuggestionsCol(), data.suggestion ? [data.suggestion as unknown as Record<string, unknown>] : [])
    await upsertDocs(await subscriptionRecordsCol(), [data.subscription as unknown as Record<string, unknown>])
    await upsertDocs(await creditLedgerCol(), data.creditLedger as unknown as Array<Record<string, unknown>>)
    await upsertDocs(await referralLinksCol(), [data.referralLink as unknown as Record<string, unknown>])
    await upsertDocs(await autonomousAgentsCol(), data.agents as unknown as Array<Record<string, unknown>>)
    await upsertDocs(await agentRunsCol(), data.runs as unknown as Array<Record<string, unknown>>)
    await upsertDocs(await agentFindingsCol(), data.findings as unknown as Array<Record<string, unknown>>)
    await upsertDocs(await agentMetricSnapshotsCol(), data.snapshots as unknown as Array<Record<string, unknown>>)
    await upsertDocs(await agentMemoryCol(), [data.memory as unknown as Record<string, unknown>])
    await upsertDocs(await agentTasksCol(), data.tasks as unknown as Array<Record<string, unknown>>)
    await upsertDocs(await agentActivityCol(), data.activity as unknown as Array<Record<string, unknown>>)
    await upsertDocs(await agentEventsCol(), data.agentEvents as unknown as Array<Record<string, unknown>>)
    await upsertDocs(await agentSweepsCol(), [data.sweep as unknown as Record<string, unknown>])
    await upsertDocs(await growthPackagePurchasesCol(), [data.growthPurchase as unknown as Record<string, unknown>])
    await upsertDocs(await businessKnowledgeDocumentsCol(), data.knowledgeDocuments as unknown as Array<Record<string, unknown>>)
    await upsertDocs(await contentItemsCol(), data.contentItems as unknown as Array<Record<string, unknown>>)
    await upsertDocs(await assistantConversationsCol(), data.assistantConversations as unknown as Array<Record<string, unknown>>)
    await upsertDocs(await cofounderConversationsCol(), data.cofounderConversations as unknown as Array<Record<string, unknown>>)

    const analytics = await analyticsEventsCol()
    await analytics.deleteMany({ projectId: { $in: [data.project.id, data.buildProject.id] } })
    const allEvents = [...data.analyticsEvents, ...data.buildAnalyticsEvents]
    if (allEvents.length > 0) await analytics.insertMany(allEvents)

    const db = await getDb()
    const demoProjectIds = [data.project.id, data.buildProject.id]
    const runtimeUsage = db.collection("runtime_usage")
    await runtimeUsage.deleteMany({ projectId: { $in: demoProjectIds } })
    if (data.runtimeUsage.length > 0) await runtimeUsage.insertMany(data.runtimeUsage)

    const demoEarnings = db.collection("demo_earnings")
    await demoEarnings.deleteMany({ projectId: { $in: demoProjectIds } })
    if (data.demoEarnings.length > 0) await demoEarnings.insertMany(data.demoEarnings)

    const chunks = await businessKnowledgeChunksCol()
    await chunks.deleteMany({ businessId: data.business.id })
    for (const document of data.knowledgeDocuments) {
      const texts = chunkKnowledgeText(document.text)
      if (texts.length === 0) continue
      await chunks.insertMany(texts.map((text, index) => ({
        _id: new ObjectId(),
        id: `${document.id}:chunk:${index}`,
        businessId: data.business.id,
        documentId: document.id,
        source: document.source,
        title: document.title,
        visibility: "business" as const,
        chunkIndex: index,
        text,
        tokens: tokenizeKnowledgeText(text),
        embedding: localVector(text),
        embeddingModel: LOCAL_EMBEDDING_MODEL,
        embeddingDimensions: LOCAL_EMBEDDING_DIMENSIONS,
        createdAt: document.createdAt,
        updatedAt: document.updatedAt,
      })))
      await businessKnowledgeDocumentsCol().then((col) => col.updateOne({ id: document.id }, { $set: { chunkCount: texts.length, indexedAt: now } }))
    }

    await users.updateOne(
      { id: data.user.id },
      { $set: { demoVersion: DEMO_SEED_VERSION, demoSeededAt: now, updatedAt: now, credits: total } },
    )
    await users.updateOne(
      { id: data.teammate.id },
      { $set: { demoVersion: DEMO_SEED_VERSION, demoSeededAt: now, updatedAt: now } },
    )

    logger.info("demo.seed", "demo account seeded", { kind, userId: data.user.id, events: allEvents.length })
    return { userId: data.user.id, kind, email: data.user.email, seeded: true }
  } finally {
    await releaseSeedLock(lockId, owner)
  }
}
