import "server-only"
import { totalumFetch, isTotalumConfigured } from "./client"
import { TotalumError, isLaunchTimeout } from "./errors"
import { acquireTotalumAdmission, releaseTotalumAdmissionForProject } from "./admission"
import { logger } from "@/lib/logging/logger"
import type {
  LaunchProjectRequest,
  LaunchProjectResponse,
  AgentStatusResponse,
  AgentProgressResponse,
  TotalumProject,
  CreditCosts,
  CreditBalance,
  DeploymentStatusResponse,
  DeployResponse,
  VersionItem,
  VersionDiffResponse,
  ServerLogsResponse,
  AccountInfo,
  SecretItem,
  SourceCodeResponse,
  AddCustomDomainRequest,
  AddCustomDomainResponse,
  FullConversationResponse,
  LogsResponse,
} from "./types"

export { isTotalumConfigured, TotalumError }

export interface TotalumCallOptions {
  /** Owner used by the admission gate. Omit for tests and scripts. */
  userId?: string
  /** Priority accounts may use the reserved admission slots. */
  priority?: boolean
}

const ENGINE_V2_FALLBACK_CODES = new Set([
  "ENGINE_REQUEST_NOT_ELIGIBLE",
  "ENGINE_V2_REQUIRES_PLATFORM_ACCOUNT",
  "ENGINE_V2_DISABLED",
])

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function withRateLimitRetry<T>(
  opts: TotalumCallOptions | undefined,
  kind: "launch" | "agent" | "deploy",
  work: () => Promise<T>,
): Promise<T> {
  try {
    return await work()
  } catch (error) {
    if (!(error instanceof TotalumError)) throw error
    const rateLimited = error.code === "RATE_LIMITED" || error.code === "RATE_LIMIT_EXCEEDED"
    const transientLaunch = kind === "launch" && error.code === "LAUNCH_PROJECT_ERROR"
    const retryable = rateLimited || transientLaunch
    // Rate-limit retries are a priority benefit. A transient launch failure
    // created nothing, so every account gets the same one retry.
    if (!retryable || (rateLimited && !opts?.priority)) throw error
    // One bounded retry only: a long Retry-After must reach the founder, not
    // hold a serverless request open.
    const wait = error.retryAfterSeconds
    if (wait !== undefined && wait > 5) throw error
    await sleep((wait ?? 2) * 1000)
    return work()
  }
}

async function withTotalumCall<T>(
  opts: TotalumCallOptions | undefined,
  kind: "launch" | "agent" | "deploy",
  work: () => Promise<T>,
  hold?: { projectId: string },
): Promise<T> {
  const holdForPrompt = hold !== undefined
  const release = await acquireTotalumAdmission({
    userId: opts?.userId,
    priority: opts?.priority === true,
    kind,
    projectId: hold?.projectId,
    holdForPrompt,
  })
  let succeeded = false
  let ambiguousTimeout = false
  try {
    const result = await withRateLimitRetry(opts, kind, work)
    succeeded = true
    return result
  } catch (error) {
    // A timeout means the prompt may already be running. Keep the lease so the
    // account cannot exceed its concurrency; the launch callers reconcile and
    // release it explicitly when Totalum has no such project.
    ambiguousTimeout = holdForPrompt && isLaunchTimeout(error)
    throw error
  } finally {
    // A prompt lease stays with the running build until the status route sees
    // a terminal state. A deploy, a definite failure and an unreconciled
    // timeout release immediately.
    if (!holdForPrompt || (!succeeded && !ambiguousTimeout)) {
      await release().catch((error) => {
        logger.warn("totalum.admission", "release failed; the lease will expire", {
          kind,
          message: (error as Error).message,
        })
      })
    }
  }
}

/**
 * POST /projects/launch — create the project and start the initial build.
 *
 * Priority accounts request the current (v2) engine. If Totalum refuses v2 for
 * this account, the launch is retried once without the field so the build still
 * starts on the account's default engine. A refusal creates nothing, which is
 * why the fallback is safe.
 *
 * A 200 from launch only means the project exists. Totalum reports the first
 * prompt separately, and `agent.started: false` (or an `agent` warning) means
 * the plan was never sent. In that case the same prompt is sent to
 * `agent/start`; a created project with an idle agent is never reported as a
 * running build.
 */
export async function launchProject(
  req: LaunchProjectRequest,
  opts?: TotalumCallOptions,
): Promise<LaunchProjectResponse> {
  const launch = await withTotalumCall(opts, "launch", async () => {
    try {
      return await launchOnce(req)
    } catch (error) {
      if (
        req.engineVersion === "v2" &&
        error instanceof TotalumError &&
        ENGINE_V2_FALLBACK_CODES.has(error.code)
      ) {
        logger.warn("totalum.launch", "v2 engine unavailable; retrying on the account default", {
          code: error.code,
          projectId: req.projectId,
        })
        const { engineVersion: _engineVersion, ...fallback } = req
        return launchOnce(fallback)
      }
      throw error
    }
  }, { projectId: req.projectId })

  return ensureLaunchAgentStarted(launch, req, opts)
}

async function launchOnce(req: LaunchProjectRequest): Promise<LaunchProjectResponse> {
  const raw = await totalumFetch<Record<string, unknown>>("POST", "/projects/launch", req, 60_000)
  // Normalize the project id across common field names.
  const projectId = (raw.projectId ?? raw.project_id ?? raw.id ?? raw.projectID ?? raw.projectIdString) as string | undefined
  if (!projectId) {
    logger.warn("totalum.launch", "launch response had no project id", { keys: Object.keys(raw) })
    throw new TotalumError("UNKNOWN", "Totalum launch succeeded but returned no project id")
  }
  return {
    projectId,
    status: raw.status as string | undefined,
    requestedProjectId: raw.requestedProjectId as string | undefined,
    agent: raw.agent as LaunchProjectResponse["agent"],
    warnings: Array.isArray(raw.warnings) ? raw.warnings as LaunchProjectResponse["warnings"] : undefined,
  }
}

/**
 * A created project is only a started build when its first prompt reached the
 * agent. Totalum answers the launch at once and reports a failed prompt step as
 * a warning; without this check the workspace claimed to be building while
 * Totalum sat idle.
 */
async function ensureLaunchAgentStarted(
  launch: LaunchProjectResponse,
  req: LaunchProjectRequest,
  opts?: TotalumCallOptions,
): Promise<LaunchProjectResponse> {
  const agentWarning = launch.warnings?.find((warning) => warning.step === "agent")
  const agentFailed = launch.agent?.started === false || (launch.agent?.started === undefined && Boolean(agentWarning))
  if (!agentFailed) return launch

  const detail = agentWarning?.errorCode
    ? `${agentWarning.errorCode}${agentWarning.errorMessage ? `: ${agentWarning.errorMessage}` : ""}`
    : launch.agent?.message ?? "no first-prompt status"
  logger.warn("totalum.launch", "project created but its first prompt did not start; sending it again", {
    projectId: launch.projectId,
    detail,
  })

  try {
    const started = await withRateLimitRetry(opts, "agent", () =>
      totalumFetch<{ status?: string; runId?: string }>(
        "POST",
        `/projects/${encodeURIComponent(launch.projectId)}/agent/start`,
        { prompt: req.prompt, ...(req.tier ? { tier: req.tier } : {}) },
        60_000,
      ),
    )
    return {
      ...launch,
      agent: { ...launch.agent, started: true, status: started.status ?? "init", runId: started.runId },
      warnings: launch.warnings?.filter((warning) => warning.step !== "agent"),
    }
  } catch (error) {
    // The launch may have started the run just as it reported otherwise.
    if (error instanceof TotalumError && error.code === "AGENT_RUNNING") {
      logger.warn("totalum.launch", "first prompt was already running despite the launch warning", {
        projectId: launch.projectId,
      })
      return {
        ...launch,
        agent: { ...launch.agent, started: true, status: "init" },
        warnings: launch.warnings?.filter((warning) => warning.step !== "agent"),
      }
    }

    await releaseTotalumAdmissionForProject(launch.projectId)
    const reason = error instanceof TotalumError ? error.friendlyMessage : "Please try again."
    logger.error("totalum.launch", "first prompt could not be started", {
      projectId: launch.projectId,
      code: error instanceof TotalumError ? error.code : "UNKNOWN",
      detail: error instanceof Error ? error.message : String(error),
    })
    const notStarted = new TotalumError(
      "AGENT_NOT_STARTED",
      `Your project was created, but its first build prompt did not start. ${reason}`,
      502,
    )
    notStarted.projectId = launch.projectId
    throw notStarted
  }
}

/** GET /projects/:id/agent/status — poll async agent progress. */
export async function getAgentStatus(projectId: string): Promise<AgentStatusResponse> {
  return totalumFetch<AgentStatusResponse>("GET", `/projects/${encodeURIComponent(projectId)}/agent/status`)
}

/** GET /projects/:id/agent/progress — stage, files, builds and checks. */
export async function getAgentProgress(projectId: string): Promise<AgentProgressResponse> {
  return totalumFetch<AgentProgressResponse>("GET", `/projects/${encodeURIComponent(projectId)}/agent/progress`)
}

/** GET /projects/:id/agent/full-conversation — full conversation history. */
export async function getFullConversation(projectId: string): Promise<FullConversationResponse> {
  return totalumFetch<FullConversationResponse>("GET", `/projects/${encodeURIComponent(projectId)}/agent/full-conversation`)
}

/** POST /projects/:id/agent/stop — send stop signal to running agent. */
export async function stopAgent(projectId: string): Promise<{ message: string }> {
  try {
    const result = await totalumFetch<{ message: string }>("POST", `/projects/${encodeURIComponent(projectId)}/agent/stop`)
    await releaseTotalumAdmissionForProject(projectId)
    return result
  } catch (error) {
    // Nothing is running, so nothing should hold a lease.
    if (error instanceof TotalumError && error.code === "NO_PROCESS_RUNNING") {
      await releaseTotalumAdmissionForProject(projectId)
    }
    throw error
  }
}

/** POST /projects/:id/agent/start — send a follow-up development prompt. */
export async function runAgent(
  projectId: string,
  prompt: string,
  opts?: TotalumCallOptions & { tier?: "cheap" | "normal" },
): Promise<{ status?: string }> {
  return withTotalumCall(
    opts,
    "agent",
    () =>
      totalumFetch(
        "POST",
        `/projects/${encodeURIComponent(projectId)}/agent/start`,
        { prompt, ...(opts?.tier ? { tier: opts.tier } : {}) },
        60_000,
      ),
    { projectId },
  )
}

/** GET /projects/:id — full project record incl. development preview URLs. */
export async function getProject(projectId: string): Promise<TotalumProject> {
  return totalumFetch<TotalumProject>("GET", `/projects/${encodeURIComponent(projectId)}`)
}

export async function isProjectIdAvailable(projectId: string): Promise<boolean> {
  try {
    await getProject(projectId)
    return false
  } catch (error) {
    if (error instanceof TotalumError && error.code === "PROJECT_NOT_FOUND") return true
    throw error
  }
}

/** GET /projects/:id/source-code — signed archive URL for latest source. */
export async function getSourceCode(projectId: string): Promise<SourceCodeResponse> {
  const raw = await totalumFetch<Record<string, unknown>>("GET", `/projects/${encodeURIComponent(projectId)}/source-code`, undefined, 60_000)
  logger.info("totalum.source", "source-code response", { projectId, filesCount: raw.filesCount, hasDownloadUrl: Boolean(raw.downloadUrl), mode: raw.mode })
  return {
    filesCount: (raw.filesCount as number) ?? 0,
    lastCommitSha: raw.lastCommitSha as string | undefined,
    downloadUrl: (raw.downloadUrl as string | null) ?? null,
    mode: raw.mode as string | undefined,
  }
}

/** GET /credit-costs — current usage-based credit costs. Never hard-coded. */
export async function getCreditCosts(): Promise<CreditCosts> {
  return totalumFetch<CreditCosts>("GET", "/credit-costs")
}

/**
 * Resolve the correct development preview URL following the documented
 * precedence: use `developmentUrlFieldToUse` when present, otherwise prefer the
 * cached url and fall back to the temporal one (spec section 11).
 */
export function resolveDevelopmentUrl(project: TotalumProject): string | undefined {
  const field = project.developmentUrlFieldToUse
  if (field && typeof project[field] === "string") return project[field] as string
  return project.cachedDevelopmentUrl ?? project.temporalDevelopmentProjectUrl
}

/**
 * Capabilities below are referenced by the spec (deployment, stop, credit
 * balance/limits, files, database, secrets, versions) but their exact
 * request/response shapes were NOT in the supplied documentation. Per the
 * "do not invent endpoints" rule (spec sections 8 & 49), these surface a clear
 * "documentation pending" error rather than guessing a path. Fill in the
 * documented path/shape when the Totalum docs are provided.
 */
function documentationPending(capability: string): never {
  throw new TotalumError(
    "UNKNOWN",
    `Totalum "${capability}" endpoint is not documented in the supplied spec. Add the documented endpoint to enable it.`,
  )
}


/** GET /account — retrieve credit balance and account details. */
export async function getAccountInfo(): Promise<AccountInfo> {
  return totalumFetch<AccountInfo>("GET", "/account")
}
/** PATCH /projects/:projectId — update label, description, or group. */
export async function updateProject(
  projectId: string,
  patch: { label?: string | null; description?: string | null; groupId?: string | null },
): Promise<{ projectId: string; label?: string; description: string; groupId?: string }> {
  return totalumFetch("PATCH", `/projects/${encodeURIComponent(projectId)}`, patch)
}

/** PATCH /projects/:projectId/credit-limits — set monthly spending caps. */
export async function setProjectCreditLimits(
  projectId: string,
  limits: { maxDevelopmentCreditsPerMonth?: number | null; maxInfrastructureCreditsPerMonth?: number | null },
): Promise<{ creditLimits: { maxDevelopmentCreditsPerMonth: number | null; maxInfrastructureCreditsPerMonth: number | null } }> {
  return totalumFetch("PATCH", `/projects/${encodeURIComponent(projectId)}/credit-limits`, limits)
}
/** GET /projects/:id/versions — list version history. */
export async function listVersions(projectId: string, limit = 20, skip = 0): Promise<{ versions: VersionItem[]; totalCount: number }> {
  const params = new URLSearchParams({ limit: String(limit), skip: String(skip) })
  return totalumFetch<{ versions: VersionItem[]; totalCount: number }>("GET", `/projects/${encodeURIComponent(projectId)}/versions?${params.toString()}`)
}

/** GET /projects/:id/version-diff — unified diff for a version. */
export async function getVersionDiff(projectId: string, commitSha: string): Promise<VersionDiffResponse> {
  return totalumFetch<VersionDiffResponse>("GET", `/projects/${encodeURIComponent(projectId)}/version-diff?commitSha=${encodeURIComponent(commitSha)}`)
}

/** POST /projects/:id/versions/:versionId/recover — restore a previous version. */
export async function recoverVersion(projectId: string, versionId: string): Promise<{ message: string }> {
  return totalumFetch<{ message: string }>("POST", `/projects/${encodeURIComponent(projectId)}/versions/${encodeURIComponent(versionId)}/recover`)
}

/** GET /projects/:id/backend/dev/logs — dev server logs. */
export async function getDevLogs(projectId: string): Promise<LogsResponse> {
  return totalumFetch<LogsResponse>("GET", `/projects/${encodeURIComponent(projectId)}/backend/dev/logs`)
}

/** GET /projects/:id/backend/prod/logs — production logs. */
export async function getProdLogs(projectId: string, opts?: { getOnlyLastLogs?: boolean; regexSearch?: string }): Promise<LogsResponse> {
  const params = new URLSearchParams()
  if (opts?.getOnlyLastLogs) params.set("getOnlyLastLogs", "true")
  if (opts?.regexSearch) params.set("regexSearch", opts.regexSearch)
  const qs = params.toString()
  return totalumFetch<LogsResponse>("GET", `/projects/${encodeURIComponent(projectId)}/backend/prod/logs${qs ? `?${qs}` : ""}`)
}

/** POST /projects/:id/deployments/deploy — publish to production. */
export async function deployProject(projectId: string, opts?: TotalumCallOptions): Promise<DeployResponse> {
  return withTotalumCall(opts, "deploy", () =>
    totalumFetch<DeployResponse>(
      "POST",
      `/projects/${encodeURIComponent(projectId)}/deployments/deploy`,
      undefined,
      60_000,
    ),
  )
}

/** GET /projects/:id/deployments/status — poll deployment progress. */
export async function getDeploymentStatus(projectId: string): Promise<DeploymentStatusResponse> {
  return totalumFetch<DeploymentStatusResponse>("GET", `/projects/${encodeURIComponent(projectId)}/deployments/status`)
}

/** PUT /projects/:id/domain — attach a custom domain. */
export async function addCustomDomain(projectId: string, req: AddCustomDomainRequest): Promise<AddCustomDomainResponse> {
  return totalumFetch<AddCustomDomainResponse>("PUT", `/projects/${encodeURIComponent(projectId)}/domain`, req, 30_000)
}

/** DELETE /projects/:id/domain — remove custom domain. */
export async function removeCustomDomain(projectId: string): Promise<{ message: string }> {
  return totalumFetch<{ message: string }>("DELETE", `/projects/${encodeURIComponent(projectId)}/domain`)
}
export async function getFiles(_projectId: string): Promise<never> {
  return documentationPending("getFiles")
}

/** GET /projects/:id — list secrets (values never returned). */
/** GET /projects/:id/database/tables-structure — retrieve all table definitions. */
export async function getDatabaseTables(projectId: string): Promise<import("./types").TablesStructureResponse> {
  return totalumFetch<import("./types").TablesStructureResponse>("GET", `/projects/${encodeURIComponent(projectId)}/database/tables-structure`)
}

/** POST /projects/:id/database/query — query records with filters, sorting, pagination. */
export async function queryDatabase(
  projectId: string,
  tableName: string,
  queryOptions?: import("./types").DatabaseQueryOptions,
): Promise<import("./types").DatabaseQueryResponse> {
  return totalumFetch<import("./types").DatabaseQueryResponse>("POST", `/projects/${encodeURIComponent(projectId)}/database/query`, {
    tableName,
    queryOptions,
  })
}

/** POST /projects/:id/database/records — create a new record. */
export async function createDatabaseRecord(
  projectId: string,
  tableName: string,
  data: Record<string, unknown>,
): Promise<import("./types").DatabaseRecordResponse> {
  return totalumFetch<import("./types").DatabaseRecordResponse>("POST", `/projects/${encodeURIComponent(projectId)}/database/records`, {
    tableName,
    data,
  })
}

/** PATCH /projects/:id/database/records/:recordId — edit an existing record. */
export async function editDatabaseRecord(
  projectId: string,
  tableName: string,
  recordId: string,
  data: Record<string, unknown>,
): Promise<import("./types").DatabaseRecordResponse> {
  return totalumFetch<import("./types").DatabaseRecordResponse>("PATCH", `/projects/${encodeURIComponent(projectId)}/database/records/${encodeURIComponent(recordId)}`, {
    tableName,
    data,
  })
}

/** DELETE /projects/:id/database/records/:recordId — delete a record. */
export async function deleteDatabaseRecord(
  projectId: string,
  tableName: string,
  recordId: string,
): Promise<import("./types").DatabaseDeleteRecordResponse> {
  return totalumFetch<import("./types").DatabaseDeleteRecordResponse>("DELETE", `/projects/${encodeURIComponent(projectId)}/database/records/${encodeURIComponent(recordId)}?tableName=${encodeURIComponent(tableName)}`)
}

/** POST /projects/:id/database/records/:recordId/link — link two records (many-to-many). */
export async function linkDatabaseRecords(
  projectId: string,
  tableName: string,
  recordId: string,
  propertyId: string,
  referenceId: string,
): Promise<import("./types").DatabaseLinkResponse> {
  return totalumFetch<import("./types").DatabaseLinkResponse>("POST", `/projects/${encodeURIComponent(projectId)}/database/records/${encodeURIComponent(recordId)}/link`, {
    tableName,
    propertyId,
    referenceId,
  })
}

/** DELETE /projects/:id/database/records/:recordId/link — unlink two records (many-to-many). */
export async function unlinkDatabaseRecords(
  projectId: string,
  tableName: string,
  recordId: string,
  propertyId: string,
  referenceId: string,
): Promise<import("./types").DatabaseUnlinkResponse> {
  return totalumFetch<import("./types").DatabaseUnlinkResponse>("DELETE", `/projects/${encodeURIComponent(projectId)}/database/records/${encodeURIComponent(recordId)}/link`, {
    tableName,
    propertyId,
    referenceId,
  })
}

export async function getSecrets(projectId: string): Promise<{ secrets: SecretItem[] }> {
  const data = await totalumFetch<TotalumProject>("GET", `/projects/${encodeURIComponent(projectId)}`)
  return { secrets: (data as Record<string, unknown> & { secrets?: SecretItem[] }).secrets ?? [] }
}

/** POST /projects/:id/secrets — create a secret. */
export async function createSecret(
  projectId: string,
  secret: { secretName: string; secretValue: string; environment?: string },
): Promise<SecretItem> {
  return totalumFetch<SecretItem>("POST", `/projects/${encodeURIComponent(projectId)}/secrets`, secret)
}

/** DELETE /projects/:id/secrets/:secretId — remove a secret. */
export async function deleteSecret(projectId: string, secretId: string): Promise<{ success: boolean }> {
  return totalumFetch<{ success: boolean }>("DELETE", `/projects/${encodeURIComponent(projectId)}/secrets/${encodeURIComponent(secretId)}`)
}

/** POST /projects/:projectId/agent/server/start-or-restart — restart the dev server. */
export async function startOrRestartServer(projectId: string): Promise<{ message: string; status: string }> {
  return totalumFetch<{ message: string; status: string }>("POST", `/projects/${encodeURIComponent(projectId)}/agent/server/start-or-restart`, undefined, 60_000)
}
