import { after } from "next/server"

/**
 * Keep background work alive past the response. Serverless platforms freeze
 * an idle function as soon as it answers unless `after` extends it to the
 * route's `maxDuration`. Outside a request scope (tests, scripts) there is
 * nothing to attach to, so the already-started promise simply runs.
 */
export function keepAlive(work: Promise<unknown>): void {
  try {
    after(() => work)
  } catch {
    // Not in a request scope — the caller owns the promise.
  }
}
