import { createHash } from "node:crypto"
import { isPasswordStrongEnough, MIN_PASSWORD_LENGTH } from "@/lib/auth/crypto"
import { AppError } from "@/lib/errors"

export { MIN_PASSWORD_LENGTH }
export const MAX_PASSWORD_LENGTH = 1024

const PWNED_RANGE_URL = "https://api.pwnedpasswords.com/range/"
const PWNED_TIMEOUT_MS = 3_000

export interface BreachCheckOptions {
  /** Injectable for tests and for deployments that proxy outbound traffic. */
  fetchImpl?: typeof fetch
  timeoutMs?: number
}

export interface BreachCheckResult {
  breached: boolean
  /** False when the check could not run (network/HTTP failure). Sign-up must
   * never be blocked by our inability to reach the breach service. */
  checked: boolean
  occurrences?: number
}

/**
 * Have I Been Pwned range API with k-anonymity: we send only the first five
 * characters of the SHA-1 hash, so the password never leaves this process.
 * A network failure fails open — the length rule still applies.
 */
export async function isPasswordBreached(
  password: string,
  options: BreachCheckOptions = {},
): Promise<BreachCheckResult> {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  if (typeof fetchImpl !== "function") return { breached: false, checked: false }

  const digest = createHash("sha1").update(password, "utf8").digest("hex").toUpperCase()
  const prefix = digest.slice(0, 5)
  const suffix = digest.slice(5)
  const timeoutMs = options.timeoutMs ?? PWNED_TIMEOUT_MS

  try {
    const response = await fetchImpl(`${PWNED_RANGE_URL}${prefix}`, {
      headers: {
        // Ask HIBP to pad the response so its size cannot hint at matches.
        "Add-Padding": "true",
        "User-Agent": "Atai-Password-Check",
      },
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (!response.ok) return { breached: false, checked: false }

    const body = await response.text()
    for (const line of body.split("\n")) {
      const separator = line.indexOf(":")
      if (separator < 0) continue
      const candidate = line.slice(0, separator).trim().toUpperCase()
      if (candidate !== suffix) continue
      const occurrences = Number.parseInt(line.slice(separator + 1).trim(), 10) || 0
      return { breached: occurrences > 0, checked: true, occurrences }
    }
    return { breached: false, checked: true }
  } catch {
    return { breached: false, checked: false }
  }
}

/**
 * The one password rule for every entry point (register, reset, change,
 * admin reset): length first, then the breach list. Throws a VALIDATION
 * AppError so callers share the same 422 envelope and wording.
 */
export async function assertPasswordAcceptable(
  password: string,
  options: BreachCheckOptions = {},
): Promise<void> {
  if (!isPasswordStrongEnough(password) || password.length > MAX_PASSWORD_LENGTH) {
    throw new AppError(
      "VALIDATION",
      `Choose a password between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH.toLocaleString()} characters.`,
      422,
    )
  }

  const result = await isPasswordBreached(password, options)
  if (result.breached) {
    throw new AppError(
      "VALIDATION",
      "This password has appeared in a known data breach. Choose a different one.",
      422,
    )
  }
}
