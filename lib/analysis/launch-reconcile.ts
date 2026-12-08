import { isProjectIdAvailable } from "@/lib/integrations/totalum/service"
import type { LaunchProjectResponse } from "@/lib/integrations/totalum/types"
import { TotalumError } from "@/lib/integrations/totalum/errors"
import { logger } from "@/lib/logging/logger"

/**
 * A launch that dies on our side is ambiguous: our acknowledgement timeout, a
 * dropped reply, or an unreadable response body does NOT mean Totalum rejected
 * the launch — the build may already be live. Totalum owns the truth, so before
 * refunding or failing anything, poll it for the requested project id.
 */
const AMBIGUOUS_LAUNCH_CODES: ReadonlySet<TotalumError["code"]> = new Set([
  "SERVER_NOT_READY",
  "PROVIDER_UNREACHABLE",
  "LAUNCH_PROJECT_ERROR",
  "PROJECT_ALREADY_EXISTS",
  "UNKNOWN",
])

export async function reconcileAmbiguousLaunch(
  requestedProjectId: string,
  error: unknown,
): Promise<LaunchProjectResponse | null> {
  // Only a provider error can hide an accepted launch. An admission refusal
  // (AppError) or any other local failure definitely sent nothing.
  if (!(error instanceof TotalumError) || !AMBIGUOUS_LAUNCH_CODES.has(error.code)) return null
  logger.warn("build.launch", "launch acknowledgement lost — asking Totalum whether the build started", {
    requestedProjectId,
    code: error.code,
    message: error.message,
  })
  // The abort may have raced Totalum's own processing, so one "not found" is
  // not final — re-check once on a short delay before conceding failure.
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, 2_000))
    try {
      if (!(await isProjectIdAvailable(requestedProjectId))) {
        return { projectId: requestedProjectId }
      }
    } catch (pollError) {
      logger.warn("build.launch", "reconciliation poll failed", {
        requestedProjectId,
        message: (pollError as Error).message,
      })
    }
  }
  return null
}
