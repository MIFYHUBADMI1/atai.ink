import "server-only"

import { ObjectId } from "mongodb"
import { agentReportSharesCol, agentRunsCol, autonomousAgentsCol } from "@/lib/db/collections"
import { getAppUrl } from "@/lib/env"
import { AppError } from "@/lib/errors"
import { store } from "@/lib/store/store"
import { cryptoId } from "@/lib/store/id"
import type {
  AgentReport,
  AgentReportShareDoc,
  AgentRunDoc,
  AutonomousAgentDoc,
  AutonomousAgentKind,
} from "@/lib/types/autonomous-agents"
import { createShareToken, decryptShareToken, encryptShareToken, hashShareToken } from "./share-token"
import type { AgentReportShareView } from "./views"

const SHARE_TTL_MS = 30 * 24 * 60 * 60 * 1000

export function reportShareUrl(token: string): string {
  return `${getAppUrl()}/share/agent-report/${token}`
}

function toShareView(doc: AgentReportShareDoc): AgentReportShareView {
  return {
    url: reportShareUrl(decryptShareToken(doc.tokenCipher)),
    createdAt: doc.createdAt,
    expiresAt: doc.expiresAt,
  }
}

/** The live link for one run, or null when none exists. */
export async function getReportShare(
  userId: string,
  agentId: string,
  runId: string,
): Promise<AgentReportShareView | null> {
  const now = Date.now()
  const doc = (await (await agentReportSharesCol()).findOne({
    userId,
    agentId,
    runId,
    revokedAt: { $exists: false },
    expiresAt: { $gt: now },
  })) as unknown as AgentReportShareDoc | null
  if (!doc) return null
  try {
    return toShareView(doc)
  } catch {
    return null
  }
}

/**
 * One live link per run: creating a new one revokes the previous. A share only
 * ever points at a completed report the caller owns.
 */
export async function createReportShare(
  userId: string,
  agentId: string,
  runId: string,
): Promise<AgentReportShareView> {
  const run = (await (await agentRunsCol()).findOne({
    id: runId,
    agentId,
    userId,
    status: "completed",
    report: { $exists: true },
  })) as unknown as AgentRunDoc | null
  if (!run) throw new AppError("NOT_FOUND", "We couldn't find that report.", 404)

  const now = Date.now()
  const col = await agentReportSharesCol()
  await col.updateMany(
    { userId, agentId, runId, revokedAt: { $exists: false } },
    { $set: { revokedAt: now } },
  )
  const token = createShareToken()
  const doc: AgentReportShareDoc = {
    _id: new ObjectId(),
    id: `agentshare_${cryptoId()}`,
    tokenHash: hashShareToken(token),
    tokenCipher: encryptShareToken(token),
    userId,
    agentId,
    runId,
    createdAt: now,
    expiresAt: now + SHARE_TTL_MS,
  }
  await col.insertOne(doc)
  return { url: reportShareUrl(token), createdAt: now, expiresAt: doc.expiresAt }
}

export async function revokeReportShare(userId: string, agentId: string, runId: string): Promise<void> {
  await (await agentReportSharesCol()).updateMany(
    { userId, agentId, runId, revokedAt: { $exists: false } },
    { $set: { revokedAt: Date.now() } },
  )
}

export interface SharedAgentReport {
  agentName: string
  kind: AutonomousAgentKind
  projectName: string
  report: AgentReport
  sharedAt: number
  expiresAt: number
}

/**
 * Public read. The share row, the run and the agent must all still line up, so
 * a tampered or stale row cannot expose a different run. Expired and revoked
 * links are simply not found.
 */
export async function resolveReportShare(token: string): Promise<SharedAgentReport | null> {
  if (!token || token.length > 200) return null
  const doc = (await (await agentReportSharesCol()).findOne({
    tokenHash: hashShareToken(token),
    revokedAt: { $exists: false },
    expiresAt: { $gt: Date.now() },
  })) as unknown as AgentReportShareDoc | null
  if (!doc) return null

  const run = (await (await agentRunsCol()).findOne({
    id: doc.runId,
    agentId: doc.agentId,
    userId: doc.userId,
    status: "completed",
  })) as unknown as AgentRunDoc | null
  if (!run?.report) return null
  const agent = (await (await autonomousAgentsCol()).findOne({
    id: doc.agentId,
    userId: doc.userId,
  })) as unknown as AutonomousAgentDoc | null
  if (!agent) return null

  const project = await store.getProject(run.projectId)
  return {
    agentName: agent.name,
    kind: agent.kind,
    projectName: project?.name?.trim() || "this business",
    report: run.report,
    sharedAt: doc.createdAt,
    expiresAt: doc.expiresAt,
  }
}
