import type { Instrumentation } from "next"

import { isBenignDisconnect } from "@/lib/server/benign-disconnect"
import { logger } from "@/lib/logging/logger"

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return

  await import("./instrumentation.node")
}

/**
 * The one place a server render failure reaches our logs.
 *
 * Next.js omits the message from the browser in production and shows only the
 * digest, so without this line the founder's reference points at nothing. The
 * digest is the join key: the error card shows it, and this line carries the
 * stack that explains it.
 */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (isBenignDisconnect(error)) return

  const record =
    error && typeof error === "object"
      ? (error as { digest?: unknown; message?: unknown; stack?: unknown })
      : undefined
  const digest = typeof record?.digest === "string" ? record.digest : undefined

  // Redirects and not-found are control flow, not failures.
  if (digest?.startsWith("NEXT_REDIRECT") || digest === "NEXT_NOT_FOUND") return

  logger.error("server_error", "a server render failed", {
    digest,
    message: typeof record?.message === "string" ? record.message : String(error),
    stack: typeof record?.stack === "string" ? record.stack : undefined,
    path: request?.path,
    method: request?.method,
    routePath: context?.routePath,
    routeType: context?.routeType,
    renderSource: context?.renderSource,
  })
}
