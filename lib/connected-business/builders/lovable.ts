import "server-only"

import { randomBytes, createHash } from "node:crypto"
import { getAppUrl } from "@/lib/env"
import { AppError } from "@/lib/errors"
import { requireBusinessAccess } from "@/lib/business/access"
import { builderConnectionsCol, builderOAuthStatesCol } from "@/lib/db/collections"
import { logger } from "@/lib/logging/logger"
import type { Actor } from "@/lib/business/permissions"
import type { BuilderConnectionDoc } from "@/lib/types/builder"
import { builderProviderConfig } from "./config"
import { encryptBuilderSecret, decryptBuilderSecret } from "./secrets"
import { callMcpTool, listMcpTools, McpError, openMcpSession, type McpSession } from "./mcp"
import { BuilderProviderError } from "./providers"

const SCOPES = "offline projects:read projects:write workspaces:read workspaces:write"
const STATE_TTL_MS = 10 * 60_000

/**
 * One callback for every business. Lovable lets a registered OAuth client
 * carry at most ten exact redirect URIs, so a per-business path cannot scale;
 * the state row already carries the business id.
 */
export function lovableCallbackUrl(): string {
  return `${getAppUrl()}/api/builders/lovable/callback`
}

export function lovableOAuthScopes(): string[] {
  return SCOPES.split(" ")
}

function base64url(value: Buffer): string {
  return value.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "")
}

function challenge(verifier: string): string {
  return base64url(createHash("sha256").update(verifier).digest())
}

async function registerClient(redirectUri: string): Promise<{ clientId: string; clientSecret?: string }> {
  const config = builderProviderConfig()
  const response = await fetch(`${config.lovableOAuthBaseUrl.replace(/\/$/, "")}/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      client_name: "Atai",
      redirect_uris: [redirectUri],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
      scope: SCOPES,
    }),
    signal: AbortSignal.timeout(20_000),
  })
  const data = (await response.json().catch(() => null)) as {
    client_id?: string
    client_secret?: string
    error?: string
    error_description?: string
  } | null
  if (!response.ok) {
    const detail = data?.error_description || data?.error
    const hint =
      data?.error === "invalid_redirect_uri"
        ? " Register a Web server OAuth client in your own Lovable workspace with the callback URL above, then enter its Client ID and Client secret in the builder form."
        : ""
    throw new AppError(
      "AI_UNAVAILABLE",
      detail
        ? `Lovable rejected the OAuth client registration: ${detail}.${hint}`
        : "Lovable did not register Atai as an OAuth client. Register a Web server OAuth client in your own Lovable workspace and enter its Client ID and Client secret in the builder form.",
      502,
    )
  }
  if (!data?.client_id) throw new AppError("AI_UNAVAILABLE", "Lovable returned no OAuth client id.", 502)
  return {
    clientId: data.client_id,
    ...(data.client_secret ? { clientSecret: data.client_secret } : {}),
  }
}

export async function startLovableOAuth(input: {
  businessId: string
  actor: Actor
  clientId?: string
  clientSecret?: string
}): Promise<{ url: string }> {
  await requireBusinessAccess({
    businessId: input.businessId,
    actor: input.actor,
    permission: "integrations.manage",
  })
  if (input.actor.kind !== "user") throw new AppError("BUSINESS_FORBIDDEN")

  const redirectUri = lovableCallbackUrl()
  const enteredClientId = input.clientId?.trim()
  if (!enteredClientId && process.env.NODE_ENV === "production") {
    throw new AppError(
      "VALIDATION",
      "Enter the OAuth Client ID and Client Secret from your own Lovable workspace. Lovable only allows dynamic registration for localhost callbacks.",
      400,
    )
  }
  const client = enteredClientId
    ? {
        clientId: enteredClientId,
        ...(input.clientSecret?.trim() ? { clientSecret: input.clientSecret.trim() } : {}),
      }
    : await registerClient(redirectUri)
  const state = base64url(randomBytes(24))
  const verifier = base64url(randomBytes(32))
  const config = builderProviderConfig()

  const states = await builderOAuthStatesCol()
  await states.deleteMany({ expiresAt: { $lt: Date.now() } })
  await states.insertOne({
    id: `boauth_${randomBytes(12).toString("hex")}`,
    businessId: input.businessId,
    actorId: input.actor.id,
    provider: "lovable",
    state,
    codeVerifier: encryptBuilderSecret(verifier),
    clientId: client.clientId,
    ...(client.clientSecret ? { clientSecret: encryptBuilderSecret(client.clientSecret) } : {}),
    redirectUri,
    createdAt: Date.now(),
    expiresAt: Date.now() + STATE_TTL_MS,
  })

  const params = new URLSearchParams({
    response_type: "code",
    client_id: client.clientId,
    redirect_uri: redirectUri,
    scope: SCOPES,
    state,
    code_challenge: challenge(verifier),
    code_challenge_method: "S256",
    resource: config.lovableMcpUrl,
  })
  return { url: `${config.lovableOAuthBaseUrl.replace(/\/$/, "")}/authorize?${params.toString()}` }
}

export async function lovableOAuthBusinessId(state: string): Promise<string | null> {
  const doc = await (await builderOAuthStatesCol()).findOne({ state, provider: "lovable" })
  return doc?.businessId ?? null
}

export async function finishLovableOAuth(input: {
  /** Omitted by the stable callback; the state row carries the business id. */
  businessId?: string
  actorId: string
  code: string
  state: string
}): Promise<BuilderConnectionDoc> {
  const states = await builderOAuthStatesCol()
  const doc = await states.findOne({
    state: input.state,
    provider: "lovable",
    ...(input.businessId ? { businessId: input.businessId } : {}),
  })
  if (!doc || doc.expiresAt < Date.now() || doc.actorId !== input.actorId) {
    throw new AppError("VALIDATION", "This Lovable connection request expired. Start again.", 400)
  }
  await requireBusinessAccess({
    businessId: doc.businessId,
    actor: { kind: "user", id: input.actorId },
    permission: "integrations.manage",
  })
  const verifier = decryptBuilderSecret(doc.codeVerifier)
  const clientSecret = doc.clientSecret ? decryptBuilderSecret(doc.clientSecret) : undefined
  const config = builderProviderConfig()
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code: input.code,
    redirect_uri: doc.redirectUri,
    client_id: doc.clientId,
    code_verifier: verifier,
    resource: config.lovableMcpUrl,
  })
  if (clientSecret) body.set("client_secret", clientSecret)
  const response = await fetch(`${config.lovableOAuthBaseUrl.replace(/\/$/, "")}/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: body.toString(),
    signal: AbortSignal.timeout(20_000),
  })
  const tokens = (await response.json().catch(() => null)) as {
    access_token?: string
    refresh_token?: string
    expires_in?: number
    error_description?: string
  } | null
  if (!response.ok || !tokens?.access_token) {
    throw new AppError("AI_UNAVAILABLE", tokens?.error_description ?? "Lovable did not return an access token.", 502)
  }

  const now = Date.now()
  const set: Partial<BuilderConnectionDoc> = {
    status: "connected",
    connectionType: "mcp_oauth",
    capabilities: ["direct_dispatch", "follow_up", "execution_status", "task_handoff", "prompt_link"],
    connectedBy: doc.actorId,
    accountLabel: "Lovable MCP",
    lovableAccessToken: encryptBuilderSecret(tokens.access_token),
    ...(tokens.refresh_token ? { lovableRefreshToken: encryptBuilderSecret(tokens.refresh_token) } : {}),
    ...(tokens.expires_in ? { lovableTokenExpiresAt: now + tokens.expires_in * 1000 } : {}),
    lovableClientId: doc.clientId,
    ...(doc.clientSecret ? { lovableClientSecret: doc.clientSecret } : {}),
    lastValidatedAt: now,
    lastError: null,
    updatedAt: now,
  }
  const col = await builderConnectionsCol()
  const existing = await col.findOne({ businessId: doc.businessId, provider: "lovable" })
  if (existing) {
    await col.updateOne(
      { id: existing.id },
      {
        $set: set,
        $unset: {
          cursorApiKey: "",
          projectUrl: "",
          lovableProjectId: "",
          lovableProjectName: "",
          lovableWorkspaceId: "",
          ...(doc.clientSecret ? {} : { lovableClientSecret: "" }),
        },
      },
    )
    await states.deleteOne({ id: doc.id })
    const updated = await col.findOne({ id: existing.id })
    if (!updated) throw new AppError("NOT_FOUND")
    return updated
  }
  const created: BuilderConnectionDoc = {
    id: `bld_${randomBytes(12).toString("hex")}`,
    businessId: doc.businessId,
    provider: "lovable",
    status: "connected",
    connectionType: "mcp_oauth",
    capabilities: ["direct_dispatch", "follow_up", "execution_status", "task_handoff", "prompt_link"],
    accountLabel: "Lovable MCP",
    lovableAccessToken: encryptBuilderSecret(tokens.access_token),
    ...(tokens.refresh_token ? { lovableRefreshToken: encryptBuilderSecret(tokens.refresh_token) } : {}),
    ...(tokens.expires_in ? { lovableTokenExpiresAt: now + tokens.expires_in * 1000 } : {}),
    lovableClientId: doc.clientId,
    ...(doc.clientSecret ? { lovableClientSecret: doc.clientSecret } : {}),
    connectedBy: doc.actorId,
    createdAt: now,
    updatedAt: now,
    lastValidatedAt: now,
  }
  await col.insertOne(created)
  await states.deleteOne({ id: doc.id })
  return created
}

async function lovableSession(connection: BuilderConnectionDoc): Promise<McpSession> {
  if (!connection.lovableAccessToken) {
    throw new AppError("BUSINESS_FORBIDDEN", "Reconnect Lovable through MCP first.", 403)
  }
  const config = builderProviderConfig()
  let accessToken = decryptBuilderSecret(connection.lovableAccessToken)
  if (
    connection.lovableTokenExpiresAt &&
    connection.lovableTokenExpiresAt < Date.now() + 60_000 &&
    connection.lovableRefreshToken
  ) {
    const body = new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: decryptBuilderSecret(connection.lovableRefreshToken),
      client_id: connection.lovableClientId ?? "",
    })
    if (connection.lovableClientSecret) body.set("client_secret", decryptBuilderSecret(connection.lovableClientSecret))
    const response = await fetch(`${config.lovableOAuthBaseUrl.replace(/\/$/, "")}/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
      body: body.toString(),
      signal: AbortSignal.timeout(20_000),
    })
    const refreshed = (await response.json().catch(() => null)) as { access_token?: string; refresh_token?: string; expires_in?: number } | null
    if (!response.ok || !refreshed?.access_token) {
      throw new AppError("BUSINESS_FORBIDDEN", "Lovable authorization expired. Reconnect Lovable.", 401)
    }
    accessToken = refreshed.access_token
    await (await builderConnectionsCol()).updateOne(
      { id: connection.id },
      {
        $set: {
          lovableAccessToken: encryptBuilderSecret(refreshed.access_token),
          ...(refreshed.refresh_token ? { lovableRefreshToken: encryptBuilderSecret(refreshed.refresh_token) } : {}),
          ...(refreshed.expires_in ? { lovableTokenExpiresAt: Date.now() + refreshed.expires_in * 1000 } : {}),
          updatedAt: Date.now(),
        },
      },
    )
  }
  try {
    return await openMcpSession({ url: config.lovableMcpUrl, token: accessToken })
  } catch (error) {
    if (error instanceof AppError || error instanceof BuilderProviderError) throw error
    throw new AppError(
      "AI_UNAVAILABLE",
      error instanceof Error ? error.message : "Lovable MCP could not open a session.",
      error instanceof McpError && error.status === 401 ? 401 : 502,
    )
  }
}

function asBuilderFailure(error: unknown): never {
  if (error instanceof AppError || error instanceof BuilderProviderError) throw error
  const message = error instanceof Error ? error.message : String(error)
  const status = error instanceof McpError && error.status === 401 ? 401 : 502
  throw new BuilderProviderError("BUILDER_DISPATCH_FAILED", message, status)
}

function parseJsonText(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

export async function listLovableProjects(input: {
  businessId: string
  actor: Actor
}): Promise<Array<{ id: string; name: string; url?: string }>> {
  await requireBusinessAccess({
    businessId: input.businessId,
    actor: input.actor,
    permission: "integrations.manage",
  })
  const connection = await (await builderConnectionsCol()).findOne({ businessId: input.businessId, provider: "lovable" })
  if (!connection) throw new AppError("NOT_FOUND", "Connect Lovable first.")
  const session = await lovableSession(connection)
  try {
    const tools = await listMcpTools(session)
    if (!tools.some((tool) => tool.name === "list_projects")) {
      throw new AppError("AI_UNAVAILABLE", "Lovable MCP did not expose list_projects.", 502)
    }
    let workspaceId = connection.lovableWorkspaceId
    if (!workspaceId && tools.some((tool) => tool.name === "get_me")) {
      const me = parseJsonText((await callMcpTool(session, "get_me", {})).text) as {
        workspace_id?: string
        workspaces?: Array<{ id?: string; workspace_id?: string }>
      } | null
      workspaceId = me?.workspace_id ?? me?.workspaces?.[0]?.id ?? me?.workspaces?.[0]?.workspace_id
    }
    if (!workspaceId && tools.some((tool) => tool.name === "list_workspaces")) {
      const listed = parseJsonText((await callMcpTool(session, "list_workspaces", { limit: 1 })).text) as {
        workspaces?: Array<{ id?: string; workspace_id?: string }>
      } | Array<{ id?: string; workspace_id?: string }> | null
      const first = Array.isArray(listed) ? listed[0] : listed?.workspaces?.[0]
      workspaceId = first?.id ?? first?.workspace_id
    }
    if (workspaceId) {
      await (await builderConnectionsCol()).updateOne(
        { id: connection.id },
        { $set: { lovableWorkspaceId: workspaceId, updatedAt: Date.now() } },
      )
    }
    const result = await callMcpTool(session, "list_projects", workspaceId ? { workspace_id: workspaceId } : {})
    const parsed = parseJsonText(result.text) as
      | { projects?: Array<{ id?: string; name?: string; project_id?: string; editor_url?: string; preview_url?: string }> }
      | Array<{ id?: string; name?: string; project_id?: string; editor_url?: string; preview_url?: string }>
      | null
    const rows = Array.isArray(parsed) ? parsed : parsed?.projects ?? []
    return rows
      .map((row) => ({
        id: row.id ?? row.project_id ?? "",
        name: row.name ?? row.id ?? row.project_id ?? "Lovable project",
        ...(row.editor_url || row.preview_url ? { url: row.editor_url ?? row.preview_url } : {}),
      }))
      .filter((row) => Boolean(row.id))
  } catch (error) {
    if (error instanceof AppError) throw error
    throw new AppError("AI_UNAVAILABLE", error instanceof Error ? error.message : "Lovable MCP could not list projects.", 502)
  }
}

export async function selectLovableProject(input: {
  businessId: string
  actor: Actor
  projectId: string
  projectName?: string
  workspaceId?: string
}): Promise<void> {
  await requireBusinessAccess({
    businessId: input.businessId,
    actor: input.actor,
    permission: "integrations.manage",
  })
  const result = await (await builderConnectionsCol()).updateOne(
    { businessId: input.businessId, provider: "lovable" },
    {
      $set: {
        lovableProjectId: input.projectId.slice(0, 200),
        ...(input.projectName ? { lovableProjectName: input.projectName.slice(0, 200) } : {}),
        ...(input.workspaceId ? { lovableWorkspaceId: input.workspaceId.slice(0, 200) } : {}),
        updatedAt: Date.now(),
      },
    },
  )
  if (result.matchedCount === 0) throw new AppError("NOT_FOUND", "Connect Lovable first.")
}

export async function lovableDispatch(input: {
  connection: BuilderConnectionDoc
  prompt: string
}): Promise<{ externalMessageId?: string; externalThreadId?: string; externalTaskUrl?: string; state: string }> {
  if (!input.connection.lovableProjectId) {
    throw new AppError("VALIDATION", "Choose a Lovable project before dispatching.", 400)
  }
  const session = await lovableSession(input.connection)
  const result = await callMcpTool(session, "send_message", {
    project_id: input.connection.lovableProjectId,
    message: input.prompt,
    wait: false,
  }).catch(asBuilderFailure)
  const parsed = parseJsonText(result.text) as {
    message_id?: string
    id?: string
    thread_id?: string
    url?: string
    response?: { status?: string }
  } | null
  return {
    ...(parsed?.message_id || parsed?.id ? { externalMessageId: parsed.message_id ?? parsed.id } : {}),
    ...(parsed?.thread_id ? { externalThreadId: parsed.thread_id } : {}),
    externalTaskUrl: parsed?.url ?? `https://lovable.dev/projects/${input.connection.lovableProjectId}`,
    state: parsed?.response?.status ?? "running",
  }
}

export async function lovableStatus(input: {
  connection: BuilderConnectionDoc
  messageId?: string
  threadId?: string
}): Promise<{ state: string; result?: string; failure?: string } | null> {
  if (!input.connection.lovableProjectId || !input.messageId) return null
  const session = await lovableSession(input.connection)
  const result = await callMcpTool(session, "get_message", {
    project_id: input.connection.lovableProjectId,
    message_id: input.messageId,
    ...(input.threadId ? { thread_id: input.threadId } : {}),
    wait_seconds: 0,
  }).catch(asBuilderFailure)
  const parsed = parseJsonText(result.text) as {
    status?: string
    result?: string
    error?: string
    response?: { status?: string; summary?: string; error?: string; commit_sha?: string }
  } | null
  const response = parsed?.response
  return {
    state: response?.status ?? parsed?.status ?? "running",
    ...(response?.summary ?? parsed?.result ? { result: response?.summary ?? parsed?.result } : {}),
    ...(response?.error ?? parsed?.error ? { failure: response?.error ?? parsed?.error } : {}),
  }
}

export async function lovableFollowUp(input: {
  connection: BuilderConnectionDoc
  prompt: string
}): Promise<{ externalMessageId?: string; externalThreadId?: string; state: string }> {
  const result = await lovableDispatch(input)
  return {
    ...(result.externalMessageId ? { externalMessageId: result.externalMessageId } : {}),
    ...(result.externalThreadId ? { externalThreadId: result.externalThreadId } : {}),
    state: result.state,
  }
}

export function logLovableMcpFailure(error: unknown) {
  logger.warn("connected-business.builder.lovable", "Lovable MCP operation failed", {
    message: error instanceof Error ? error.message : String(error),
  })
}
