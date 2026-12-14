import { DEMO_COOKIE_MAX_AGE_SECONDS, DEMO_COOKIE_NAME } from "./constants"

const DELETE_EXPIRES = "Thu, 01 Jan 1970 00:00:00 GMT"

function serialize(input: {
  value: string
  maxAgeSeconds: number
  secure: boolean
  domain?: string
}): string {
  const parts = [
    `${DEMO_COOKIE_NAME}=${encodeURIComponent(input.value)}`,
    "Path=/",
    `Max-Age=${input.maxAgeSeconds}`,
    "HttpOnly",
    "SameSite=Lax",
  ]
  if (input.domain) parts.push(`Domain=${input.domain}`)
  if (input.secure) parts.push("Secure")
  if (input.maxAgeSeconds === 0) parts.push(`Expires=${DELETE_EXPIRES}`)
  return parts.join("; ")
}

export function demoCookieHeader(value: string, input: { secure: boolean; domain?: string }): string {
  return serialize({
    value,
    maxAgeSeconds: DEMO_COOKIE_MAX_AGE_SECONDS,
    secure: input.secure,
    domain: input.domain,
  })
}

/** Clear the host-only demo marker. Called whenever a real session is written
 * so a stale marker can never make a normal account read-only. */
export function clearDemoCookieHeader(input: { secure: boolean; domain?: string }): string {
  return serialize({ value: "", maxAgeSeconds: 0, secure: input.secure, domain: input.domain })
}
