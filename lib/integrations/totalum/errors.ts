/** Totalum error codes → friendly, user-facing messages (spec sections 28).
 * Raw technical errors are never shown to ordinary users. */

export type TotalumErrorCode =
  | "MISSING_PROJECT_ID"
  | "PROJECT_NOT_FOUND"
  | "PROJECT_ID_UNAVAILABLE"
  | "PROJECT_ALREADY_EXISTS"
  | "INSUFFICIENT_CREDITS"
  | "VCAAS_INSUFFICIENT_CREDITS"
  | "MAX_PROJECTS_REACHED"
  | "RATE_LIMIT_EXCEEDED"
  | "RATE_LIMITED"
  | "SERVER_NOT_READY"
  | "LAUNCH_PROJECT_ERROR"
  | "PROJECT_CREDIT_LIMIT_REACHED"
  | "PROJECT_PAUSED_BY_USER"
  | "VALIDATION_ERROR"
  | "AGENT_NOT_STARTED"
  | "AGENT_RUNNING"
  | "DEPLOYMENT_RUNNING"
  | "OPERATION_IN_PROGRESS"
  | "NO_PROCESS_RUNNING"
  | "ENGINE_REQUEST_NOT_ELIGIBLE"
  | "ENGINE_V2_REQUIRES_PLATFORM_ACCOUNT"
  | "ENGINE_V2_DISABLED"
  | "ENGINE_LEGACY_UNAVAILABLE"
  | "PROVIDER_NOT_CONFIGURED"
  | "UNAUTHORIZED_PROJECT_ACCESS"
  | "PROVIDER_UNREACHABLE"
  | "TLS_CLOCK"
  | "UNKNOWN"

const FRIENDLY: Record<TotalumErrorCode, string> = {
  MISSING_PROJECT_ID: "Something went wrong starting this build. Please try again.",
  PROJECT_NOT_FOUND: "We couldn't find this project. It may have been removed.",
  PROJECT_ID_UNAVAILABLE: "That business address is already in use. Choose another address.",
  PROJECT_ALREADY_EXISTS: "That business address is already in use. Choose another address.",
  INSUFFICIENT_CREDITS: "You don't have enough credits for this build. Please top up and try again.",
  VCAAS_INSUFFICIENT_CREDITS: "The build engine account is out of credits. Please contact support.",
  UNAUTHORIZED_PROJECT_ACCESS: "You don't have permission to perform this action on this project.",
  MAX_PROJECTS_REACHED: "You've reached your project limit. Please remove a project or upgrade.",
  RATE_LIMIT_EXCEEDED: "Too many requests right now. Please wait a moment and try again.",
  RATE_LIMITED: "The build engine is at capacity right now. Please wait a moment and try again.",
  SERVER_NOT_READY: "Your project is still starting up. Please try again in a few seconds.",
  LAUNCH_PROJECT_ERROR: "The build engine had a temporary problem and nothing was created. Please try again.",
  PROJECT_CREDIT_LIMIT_REACHED: "This project has reached its monthly credit limit.",
  PROJECT_PAUSED_BY_USER: "This project is paused in the build engine. Resume it before starting a build.",
  VALIDATION_ERROR: "The build engine rejected this build prompt. Please try again, or contact support if it keeps happening.",
  AGENT_NOT_STARTED: "Your project was created, but its first build prompt did not start. Please try again.",
  AGENT_RUNNING: "Your project is already being built. Please wait for the current build to finish.",
  DEPLOYMENT_RUNNING: "A deployment is already in progress. Please wait for it to finish.",
  OPERATION_IN_PROGRESS: "Another operation is using this project. Please wait for it to finish.",
  NO_PROCESS_RUNNING: "There's no active build to stop.",
  ENGINE_REQUEST_NOT_ELIGIBLE: "The current build engine isn't available for this account yet. Retrying on the account's default engine.",
  ENGINE_V2_REQUIRES_PLATFORM_ACCOUNT: "The current build engine needs a Totalum platform account. Retrying on the account's default engine.",
  ENGINE_V2_DISABLED: "The current build engine is temporarily unavailable. Retrying on the account's default engine.",
  ENGINE_LEGACY_UNAVAILABLE: "This account can only create projects on the current build engine.",
  PROVIDER_NOT_CONFIGURED:
    "The build engine isn't connected yet. Add your Totalum API key to enable building.",
  PROVIDER_UNREACHABLE:
    "The build engine couldn't be reached — the connection failed before your plan was sent. Nothing was built and nothing was charged, so it is safe to try again.",
  TLS_CLOCK:
    "Atai couldn't reach the build engine because this computer's clock looks wrong (the engine's security certificate isn't valid yet). Turn on automatic date and time in Windows, then try again.",
  UNKNOWN: "Something went wrong. Please try again.",
}

export class TotalumError extends Error {
  code: TotalumErrorCode
  status?: number
  /** Seconds Totalum asked us to wait (from `Retry-After`) on a 429. */
  retryAfterSeconds?: number
  /** Set when launch created the provider project but its first prompt failed. */
  projectId?: string
  constructor(code: TotalumErrorCode, message?: string, status?: number, retryAfterSeconds?: number) {
    super(message ?? code)
    this.code = code
    this.status = status
    this.retryAfterSeconds = retryAfterSeconds
  }
  get friendlyMessage() {
    return FRIENDLY[this.code] ?? FRIENDLY.UNKNOWN
  }
}

/** Our own request timeout, where the provider may still have accepted the call. */
export function isLaunchTimeout(error: unknown): boolean {
  return error instanceof TotalumError && error.code === "SERVER_NOT_READY" && error.message === "timeout"
}

export function friendlyMessageFor(code: string | undefined): string {
  return FRIENDLY[(code as TotalumErrorCode) ?? "UNKNOWN"] ?? FRIENDLY.UNKNOWN
}

/** Map an HTTP status + optional server code string to a TotalumError. */
export function mapTotalumError(status: number, body: string, retryAfterSeconds?: number): TotalumError {
  const upper = body.toUpperCase()
  const known: TotalumErrorCode[] = [
    "MISSING_PROJECT_ID",
    "PROJECT_NOT_FOUND",
    "PROJECT_ID_UNAVAILABLE",
    "PROJECT_ALREADY_EXISTS",
    "VCAAS_INSUFFICIENT_CREDITS",
    "INSUFFICIENT_CREDITS",
    "MAX_PROJECTS_REACHED",
    "ENGINE_V2_REQUIRES_PLATFORM_ACCOUNT",
    "ENGINE_REQUEST_NOT_ELIGIBLE",
    "ENGINE_V2_DISABLED",
    "ENGINE_LEGACY_UNAVAILABLE",
    "RATE_LIMIT_EXCEEDED",
    "RATE_LIMITED",
    "SERVER_NOT_READY",
    "LAUNCH_PROJECT_ERROR",
    "PROJECT_CREDIT_LIMIT_REACHED",
    "PROJECT_PAUSED_BY_USER",
    "VALIDATION_ERROR",
    "AGENT_RUNNING",
    "DEPLOYMENT_RUNNING",
    "OPERATION_IN_PROGRESS",
    "NO_PROCESS_RUNNING",
  ]
  const found = known.find((c) => upper.includes(c))
  if (found) return new TotalumError(found, body, status, retryAfterSeconds)
  if (status === 429) return new TotalumError("RATE_LIMIT_EXCEEDED", body, status, retryAfterSeconds)
  if (status === 404) return new TotalumError("PROJECT_NOT_FOUND", body, status)
  if (status === 409) return new TotalumError("PROJECT_ID_UNAVAILABLE", body, status)
  if (status === 403) return new TotalumError("UNAUTHORIZED_PROJECT_ACCESS", body, status)
  if (status === 402) return new TotalumError("INSUFFICIENT_CREDITS", body, status)
  // A 5xx is the provider failing, not the founder's request — it must not be
  // reported as a client error, or the UI blames the plan that was never read.
  if (status >= 500) return new TotalumError("PROVIDER_UNREACHABLE", body, status)
  return new TotalumError("UNKNOWN", body, status)
}
