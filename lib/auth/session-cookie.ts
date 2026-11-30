import type { NextResponse } from "next/server"

/**
 * The session cookie's one name. Kept here so the raw header writer and the
 * server-side session resolver cannot drift apart.
 */
export const SESSION_COOKIE_NAME = "Atai_session"

const SESSION_COOKIE_PATH = "/"
const DELETE_EXPIRES = "Thu, 01 Jan 1970 00:00:00 GMT"

function serializeSessionCookie(input: {
  value: string
  domain?: string
  maxAgeSeconds: number
  secure: boolean
}): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(input.value)}`,
    `Path=${SESSION_COOKIE_PATH}`,
    `Max-Age=${input.maxAgeSeconds}`,
    "HttpOnly",
    "SameSite=Lax",
  ]
  if (input.domain) parts.push(`Domain=${input.domain}`)
  if (input.secure) parts.push("Secure")
  if (input.maxAgeSeconds === 0) parts.push(`Expires=${DELETE_EXPIRES}`)
  return parts.join("; ")
}

/**
 * Build every `Set-Cookie` value needed to replace or clear the session.
 *
 * Next's `cookies().delete()` is keyed by name only, so two deletes for the
 * same cookie name (host-only and domain-scoped) collapse into one and the
 * final `cookies().set()` overwrites both. Raw `Set-Cookie` headers are the
 * only way to remove both shapes and then write the new one.
 */
export function sessionCookieHeaders(input: {
  token?: string | null
  domain?: string
  maxAgeSeconds: number
  secure: boolean
}): string[] {
  const headers = [
    serializeSessionCookie({
      value: "",
      domain: undefined,
      maxAgeSeconds: 0,
      secure: input.secure,
    }),
  ]

  if (input.domain) {
    headers.push(
      serializeSessionCookie({
        value: "",
        domain: input.domain,
        maxAgeSeconds: 0,
        secure: input.secure,
      }),
    )
  }

  if (input.token) {
    headers.push(
      serializeSessionCookie({
        value: input.token,
        domain: input.domain,
        maxAgeSeconds: input.maxAgeSeconds,
        secure: input.secure,
      }),
    )
  }

  return headers
}

/** Append session cookies without letting Next's name-keyed jar collapse them. */
export function applySessionCookieHeaders<T extends NextResponse>(
  response: T,
  headers: string[] | null | undefined,
): T {
  for (const header of headers ?? []) response.headers.append("set-cookie", header)
  return response
}
