import "server-only"

import { createHash } from "node:crypto"
import { createIssue } from "@/lib/integrations/github/client"
import type { BuilderProvider, ImplementationDispatchKind } from "@/lib/types/builder"
import { GITHUB_HANDOFF_PROVIDERS, providerSupports } from "./capabilities"
import { builderProviderConfig } from "./config"

export interface DispatchInput {
  prompt: string
  title: string
  repoOwner?: string
  repoName?: string
  branch?: string
  projectUrl?: string
  /** GitHub token for the account that connected the repo. Never persisted. */
  githubToken?: string
  /** Decrypted Cursor key. */
  credential?: string
  /** Stable task id; Cursor accepts a client-supplied agentId for idempotency. */
  idempotencyKey?: string
}

export interface DispatchResult {
  kind: ImplementationDispatchKind
  externalId?: string
  externalRunId?: string
  externalMessageId?: string
  externalThreadId?: string
  externalUrl?: string
  /** Provider-reported state, when the provider returns one. */
  state?: string
}

export interface ProviderStatusResult {
  state: string
  externalRunId?: string
  externalUrl?: string
  pullRequestUrl?: string
  branch?: string
  result?: string
  failure?: string
}

function cursorAgentId(seed: string): string {
  const hex = createHash("sha256").update(seed).digest("hex")
  const variant = ((Number.parseInt(hex[16], 16) & 0x3) | 0x8).toString(16)
  return `bc-${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`
}

function nestedRecord(value: unknown, key: string): Record<string, unknown> | undefined {
  if (!value || typeof value !== "object") return undefined
  const nested = (value as Record<string, unknown>)[key]
  return nested && typeof nested === "object" ? (nested as Record<string, unknown>) : undefined
}

export class BuilderProviderError extends Error {
  constructor(
    public code:
      | "BUILDER_NOT_CONFIGURED"
      | "BUILDER_AUTH_MISSING"
      | "BUILDER_REPO_MISSING"
      | "BUILDER_DISPATCH_FAILED",
    message: string,
    public status = 502,
  ) {
    super(message)
    this.name = "BuilderProviderError"
  }
}

function repoFullName(input: DispatchInput): string {
  if (!input.repoOwner || !input.repoName) {
    throw new BuilderProviderError("BUILDER_REPO_MISSING", "Choose the GitHub repository this builder should work in.", 400)
  }
  return `${input.repoOwner}/${input.repoName}`
}

function responseValue(data: unknown, keys: string[]): string | undefined {
  if (!data || typeof data !== "object") return undefined
  const record = data as Record<string, unknown>
  for (const key of keys) {
    if (typeof record[key] === "string") return record[key]
    if (typeof record[key] === "number") return String(record[key])
  }
  return undefined
}


async function requestJson(url: string, init: RequestInit, timeoutMs = 30_000): Promise<{ response: Response; data: unknown }> {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) })
  const text = await response.text().catch(() => "")
  let data: unknown = {}
  try {
    data = text ? JSON.parse(text) : {}
  } catch {
    data = { text }
  }
  return { response, data }
}

async function githubHandoff(input: DispatchInput): Promise<DispatchResult> {
  if (!input.githubToken) {
    throw new BuilderProviderError(
      "BUILDER_AUTH_MISSING",
      "Connect GitHub to this account before handing a task to a repository.",
      403,
    )
  }
  const repo = repoFullName(input)
  const [owner, name] = repo.split("/")
  const issue = await createIssue(input.githubToken, owner, name, input.title, input.prompt)
  return { kind: "handoff", externalId: String(issue.number), externalUrl: issue.html_url }
}

async function cursorDispatch(input: DispatchInput): Promise<DispatchResult> {
  if (!input.credential) {
    throw new BuilderProviderError("BUILDER_AUTH_MISSING", "Reconnect Cursor with a Cloud Agents API key.", 403)
  }
  const repo = repoFullName(input)
  const config = builderProviderConfig()
  const auth = Buffer.from(`${input.credential}:`).toString("base64")
  const requestedAgentId = input.idempotencyKey ? cursorAgentId(input.idempotencyKey) : undefined
  const { response, data } = await requestJson(
    `${config.cursorApiBaseUrl.replace(/\/$/, "")}/v1/agents`,
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        prompt: { text: input.prompt },
        repos: [
          {
            url: `https://github.com/${repo}`,
            ...(input.branch ? { startingRef: input.branch } : {}),
          },
        ],
        autoCreatePR: true,
        ...(requestedAgentId ? { agentId: requestedAgentId } : {}),
      }),
    },
  )
  if (response.status === 409 && requestedAgentId && /agent_id_conflict/.test(JSON.stringify(data))) {
    return {
      kind: "direct",
      externalId: requestedAgentId,
      externalUrl: `https://cursor.com/agents/${requestedAgentId}`,
      state: "creating",
    }
  }
  if (!response.ok) {
    throw new BuilderProviderError(
      "BUILDER_DISPATCH_FAILED",
      `Cursor rejected the prompt (${response.status}). Check the API key and repository access.`,
      502,
    )
  }
  const agent = nestedRecord(data, "agent")
  const run = nestedRecord(data, "run")
  const agentId = responseValue(agent, ["id"]) ?? responseValue(data, ["id", "agentId"])
  const runId = responseValue(run, ["id"]) ?? responseValue(data, ["runId"])
  const state = responseValue(run, ["status"]) ?? responseValue(agent, ["status"]) ?? responseValue(data, ["status", "state"])
  return {
    kind: "direct",
    ...(agentId ? { externalId: agentId } : {}),
    ...(runId ? { externalRunId: runId } : {}),
    ...(agentId ? { externalUrl: `https://cursor.com/agents/${agentId}` } : {}),
    ...(state ? { state } : {}),
  }
}

function lovableLink(input: DispatchInput): DispatchResult {
  const config = builderProviderConfig()
  const base = input.projectUrl?.trim() || config.lovablePromptBaseUrl
  try {
    const url = new URL(base)
    url.searchParams.set("prompt", input.prompt)
    return { kind: "prompt_link", externalUrl: url.toString() }
  } catch {
    const url = new URL(config.lovablePromptBaseUrl)
    url.searchParams.set("prompt", input.prompt)
    return { kind: "prompt_link", externalUrl: url.toString() }
  }
}

/** A cheap documented call that proves the key can list the account's agents. */
export async function validateCursorKey(credential: string): Promise<void> {
  const config = builderProviderConfig()
  const auth = Buffer.from(`${credential}:`).toString("base64")
  try {
    const { response } = await requestJson(
      `${config.cursorApiBaseUrl.replace(/\/$/, "")}/v1/agents?limit=1`,
      { method: "GET", headers: { Authorization: `Basic ${auth}`, Accept: "application/json" } },
      15_000,
    )
    if (response.status === 401 || response.status === 403) {
      throw new BuilderProviderError("BUILDER_AUTH_MISSING", "Cursor rejected that API key.", 403)
    }
    if (!response.ok) {
      throw new BuilderProviderError("BUILDER_NOT_CONFIGURED", `Cursor validation failed (${response.status}).`, 502)
    }
  } catch (error) {
    if (error instanceof BuilderProviderError) throw error
    throw new BuilderProviderError("BUILDER_NOT_CONFIGURED", "Cursor could not be reached. Try again shortly.", 502)
  }
}

export async function dispatchToBuilder(provider: BuilderProvider, input: DispatchInput): Promise<DispatchResult> {
  if (provider === "cursor") return cursorDispatch(input)
  if (provider === "lovable") return lovableLink(input)
  if (GITHUB_HANDOFF_PROVIDERS.includes(provider)) return githubHandoff(input)
  throw new BuilderProviderError("BUILDER_NOT_CONFIGURED", "That builder is not supported yet.", 400)
}

/** Cursor is the only provider in this release with a documented status API. */
export async function fetchBuilderTaskStatus(
  provider: BuilderProvider,
  input: { credential?: string; externalAgentId?: string; externalRunId?: string },
): Promise<ProviderStatusResult | null> {
  if (provider !== "cursor" || !input.credential || !input.externalAgentId) return null
  if (!providerSupports(provider, "execution_status")) return null
  const config = builderProviderConfig()
  const auth = Buffer.from(`${input.credential}:`).toString("base64")
  const base = config.cursorApiBaseUrl.replace(/\/$/, "")
  const agentResult = await requestJson(
    `${base}/v1/agents/${encodeURIComponent(input.externalAgentId)}`,
    { method: "GET", headers: { Authorization: `Basic ${auth}`, Accept: "application/json" } },
  )
  if (!agentResult.response.ok) {
    throw new BuilderProviderError("BUILDER_DISPATCH_FAILED", `Cursor status check failed (${agentResult.response.status}).`, 502)
  }
  const agentStatus = responseValue(agentResult.data, ["status", "state"]) ?? "unknown"
  const latestRunId =
    input.externalRunId ?? responseValue(agentResult.data, ["latestRunId", "lastRunId"]) ?? undefined
  if (!latestRunId) {
    return {
      state: agentStatus,
      ...(responseValue(agentResult.data, ["url", "agentUrl"]) ? { externalUrl: responseValue(agentResult.data, ["url", "agentUrl"]) } : {}),
    }
  }
  const runResult = await requestJson(
    `${base}/v1/agents/${encodeURIComponent(input.externalAgentId)}/runs/${encodeURIComponent(latestRunId)}`,
    { method: "GET", headers: { Authorization: `Basic ${auth}`, Accept: "application/json" } },
  )
  if (!runResult.response.ok) {
    throw new BuilderProviderError("BUILDER_DISPATCH_FAILED", `Cursor run check failed (${runResult.response.status}).`, 502)
  }
  const run = runResult.data
  const git = nestedRecord(run, "git")
  const branches = Array.isArray(git?.branches) ? git.branches : []
  const firstBranch = branches.find((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === "object"))
  return {
    state: responseValue(run, ["status", "state"]) ?? agentStatus,
    externalRunId: latestRunId,
    ...(firstBranch && typeof firstBranch.prUrl === "string" ? { pullRequestUrl: firstBranch.prUrl } : {}),
    ...(firstBranch && typeof firstBranch.branch === "string" ? { branch: firstBranch.branch } : {}),
    ...(responseValue(run, ["result", "summary"]) ? { result: responseValue(run, ["result", "summary"]) } : {}),
    ...(responseValue(run, ["failure", "error"]) ? { failure: responseValue(run, ["failure", "error"]) } : {}),
  }
}

export async function sendCursorFollowUp(input: {
  credential: string
  externalAgentId: string
  prompt: string
}): Promise<{ externalRunId?: string }> {
  const config = builderProviderConfig()
  const auth = Buffer.from(`${input.credential}:`).toString("base64")
  const { response, data } = await requestJson(
    `${config.cursorApiBaseUrl.replace(/\/$/, "")}/v1/agents/${encodeURIComponent(input.externalAgentId)}/runs`,
    {
      method: "POST",
      headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ prompt: { text: input.prompt } }),
    },
  )
  if (!response.ok) {
    throw new BuilderProviderError("BUILDER_DISPATCH_FAILED", `Cursor rejected the follow-up (${response.status}).`, 502)
  }
  return {
    ...(responseValue(data, ["runId", "id"]) ? { externalRunId: responseValue(data, ["runId", "id"]) } : {}),
  }
}
