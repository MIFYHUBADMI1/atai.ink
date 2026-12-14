import "server-only"

import { listCompetitionSnapshots } from "@/lib/marketing/competition-snapshot"
import type { MirrorProject } from "@/lib/types/project"
import type {
  AgentMemoryDoc,
  AgentMetricSnapshotDoc,
  AutonomousAgentDoc,
} from "@/lib/types/autonomous-agents"
import { buildFindingsDigest, listOpenFindingsForProject, type AgentFindingView, type MeasuredFinding } from "./findings"
import { buildMemoryDigest, getOrCreateMemory } from "./memory"
import {
  buildSnapshotDigest,
  buildSnapshotFindings,
  compareSnapshots,
  latestSnapshot,
  type MetricChange,
} from "./snapshots"

export interface MarketBrief {
  capturedAt: number
  queries: string[]
  sources: Array<{ title: string; url?: string; kind?: string; relevance?: string }>
  competitors: Array<{
    name: string
    website?: string
    category: string
    why: string
    verification: string
    confidence: string
    evidenceUrls: string[]
  }>
  opportunities: Array<{
    text: string
    confidence?: string
    impact?: string
    effort?: string
    nextStep?: string
    evidenceUrls: string[]
  }>
}

/** Read the newest already-paid competitor research. It never runs a search and
 * never spends a credit; if the founder has not run research, the brief is
 * empty and Scout is told to say so. */
export async function latestMarketResearch(userId: string, projectId: string): Promise<MarketBrief | null> {
  const snapshots = await listCompetitionSnapshots(userId, projectId)
  const latest = snapshots.find((snapshot) => snapshot.research || snapshot.competitionReport)
  if (!latest) return null
  const sources = latest.research?.sources ?? []
  const byId = new Map(sources.map((source, index) => [`s${index + 1}`, source.url]))
  const urlsFor = (evidence: Array<{ sourceId?: string }> | undefined): string[] =>
    (evidence ?? [])
      .map((item) => (item.sourceId ? byId.get(item.sourceId) : undefined))
      .filter((url): url is string => Boolean(url))
  return {
    capturedAt: latest.research?.collectedAt ?? latest.createdAt,
    queries: latest.research?.queries ?? [],
    sources: sources.slice(0, 10).map((source) => ({
      title: source.title,
      ...(source.url ? { url: source.url } : {}),
      ...(source.kind ? { kind: source.kind } : {}),
      ...(source.relevance ? { relevance: source.relevance } : {}),
    })),
    competitors: (latest.competitionReport?.competitors ?? []).slice(0, 8).map((competitor) => ({
      name: competitor.name,
      ...(competitor.website ? { website: competitor.website } : {}),
      category: competitor.category,
      why: competitor.whyItMayCompete,
      verification: competitor.verification,
      confidence: competitor.confidence,
      evidenceUrls: urlsFor(competitor.evidence),
    })),
    opportunities: (latest.competitionReport?.opportunities ?? []).slice(0, 6).map((opportunity) => ({
      text: opportunity.text,
      ...(opportunity.confidence ? { confidence: opportunity.confidence } : {}),
      ...(opportunity.impact ? { impact: opportunity.impact } : {}),
      ...(opportunity.effort ? { effort: opportunity.effort } : {}),
      ...(opportunity.nextStep ? { nextStep: opportunity.nextStep } : {}),
      evidenceUrls: urlsFor(opportunity.evidence),
    })),
  }
}

export function buildMarketDigest(market: MarketBrief | null): string {
  if (!market) {
    return "STORED MARKET RESEARCH: none. Do not claim competitor or market research was performed. Any market idea must be labelled a hypothesis."
  }
  const lines = [
    `STORED MARKET RESEARCH (already paid for; collected ${new Date(market.capturedAt).toISOString()}; background data):`,
  ]
  if (market.queries.length > 0) lines.push(`Queries run: ${market.queries.slice(0, 4).join("; ")}`)
  if (market.competitors.length > 0) {
    lines.push("Competitors found in the sources:")
    for (const competitor of market.competitors.slice(0, 5)) {
      lines.push(
        `- ${competitor.name} (${competitor.category}, ${competitor.verification}/${competitor.confidence}): ${competitor.why.slice(
          0,
          200,
        )}${competitor.website ? ` ${competitor.website}` : ""}`,
      )
    }
  }
  if (market.opportunities.length > 0) {
    lines.push("Opportunities established by the research:")
    for (const opportunity of market.opportunities.slice(0, 4)) {
      lines.push(
        `- ${opportunity.text.slice(0, 220)}${opportunity.confidence ? ` (${opportunity.confidence})` : ""}${
          opportunity.evidenceUrls[0] ? ` ${opportunity.evidenceUrls[0]}` : ""
        }`,
      )
    }
  }
  if (market.sources.length > 0) {
    lines.push(`Sources: ${market.sources.slice(0, 5).map((source) => source.url ?? source.title).join("; ")}`)
  }
  return lines.join("\n")
}

export interface AgentIntelligence {
  memory: AgentMemoryDoc
  findings: AgentFindingView[]
  market: MarketBrief | null
  previousSnapshot: AgentMetricSnapshotDoc | null
  currentSnapshot: AgentMetricSnapshotDoc | null
  changes: MetricChange[]
  measuredFindings: MeasuredFinding[]
  promptBlock: string
}

/** Assemble the shared context every agent turn starts from. */
export async function buildAgentIntelligence(input: {
  userId: string
  project: MirrorProject
  agent: AutonomousAgentDoc
  currentSnapshot: AgentMetricSnapshotDoc | null
}): Promise<AgentIntelligence> {
  const previousSnapshot = await latestSnapshot(
    input.project.id,
    input.currentSnapshot?.capturedAt ?? Date.now(),
  )
  const changes = input.currentSnapshot ? compareSnapshots(previousSnapshot, input.currentSnapshot) : []
  const measuredFindings = input.currentSnapshot ? buildSnapshotFindings(changes) : []
  const [memory, findings] = await Promise.all([
    getOrCreateMemory({
      userId: input.userId,
      project: input.project,
      ...(input.agent.businessId ? { businessId: input.agent.businessId } : {}),
    }),
    listOpenFindingsForProject(input.userId, input.project.id, 12),
  ])
  const wantsMarket = input.agent.kind === "scout" || input.agent.kind === "optimize" || input.agent.kind === "brief"
  const market = wantsMarket ? await latestMarketResearch(input.userId, input.project.id) : null
  const promptBlock = [
    buildMemoryDigest(memory),
    buildFindingsDigest(findings),
    buildSnapshotDigest(previousSnapshot, input.currentSnapshot, changes),
    ...(wantsMarket ? [buildMarketDigest(market)] : []),
  ].join("\n\n")
  return {
    memory,
    findings,
    market,
    previousSnapshot,
    currentSnapshot: input.currentSnapshot,
    changes,
    measuredFindings,
    promptBlock,
  }
}
