import { createHmac, timingSafeEqual } from "crypto"

export interface BundleSocialEvent {
  type: string
  data: Record<string, unknown>
}

export function verifyBundleSocialSignature(
  rawBody: string,
  signature: string | null | undefined,
  secret: string,
): boolean {
  if (!signature || !secret) return false
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex")
  const provided = signature.trim().toLowerCase()
  if (provided.length !== expected.length) return false
  try {
    return timingSafeEqual(Buffer.from(provided, "utf8"), Buffer.from(expected, "utf8"))
  } catch {
    return false
  }
}

export function parseBundleSocialEvent(rawBody: string): BundleSocialEvent | null {
  try {
    const parsed = JSON.parse(rawBody) as unknown
    if (!parsed || typeof parsed !== "object") return null
    const record = parsed as Record<string, unknown>
    if (typeof record.type !== "string" || !record.type.trim()) return null
    const data = record.data
    if (!data || typeof data !== "object" || Array.isArray(data)) return null
    return { type: record.type, data: data as Record<string, unknown> }
  } catch {
    return null
  }
}

export function eventTeamId(event: BundleSocialEvent): string | null {
  const data = event.data
  for (const key of ["teamId", "team_id"]) {
    if (typeof data[key] === "string" && data[key]) return data[key] as string
  }
  if (event.type.startsWith("team.") && typeof data.id === "string" && data.id) return data.id
  const post = data.post
  if (post && typeof post === "object") {
    const record = post as Record<string, unknown>
    if (typeof record.teamId === "string" && record.teamId) return record.teamId
    if (typeof record.team_id === "string" && record.team_id) return record.team_id
  }
  return null
}

export function eventProviderPost(event: BundleSocialEvent): Record<string, unknown> | null {
  const post = event.data.post
  if (post && typeof post === "object" && !Array.isArray(post)) return post as Record<string, unknown>
  if (typeof event.data.status === "string" || typeof event.data.id === "string") return event.data
  return null
}
