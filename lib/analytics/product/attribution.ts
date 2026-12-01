/**
 * Product analytics — attribution and event-quality rules.
 *
 * Pure functions shared by the runtime mapper, the public collector and the
 * read model. They decide what a referrer, campaign, channel, geo value,
 * revenue amount and interaction flag look like once they are stored, so the
 * browser and server paths cannot describe the same visit differently.
 */

export interface AnalyticsUtm {
  source?: string
  medium?: string
  campaign?: string
  term?: string
  content?: string
}

export interface AnalyticsFirstTouch {
  referrer?: string
  referrerHost?: string
  landingPath?: string
  channel?: string
  utm?: AnalyticsUtm
  timestamp?: number
}

export interface AnalyticsGeo {
  country?: string
  region?: string
  city?: string
}

export interface AnalyticsForm {
  id?: string
  step?: string
  status?: "start" | "submit" | "abandon" | "error"
}

export interface AnalyticsRevenueInput {
  amount: number
  currency: string
}

export const MAX_REFERRER_URL_CHARS = 500
export const MAX_UTM_CHARS = 120
export const MAX_GEO_CHARS = 80
export const MAX_FORM_ID_CHARS = 120
export const MAX_FORM_STEP_CHARS = 80

const UTM_KEYS = ["source", "medium", "campaign", "term", "content"] as const
const SEARCH_HOSTS = /(^|\.)(google|bing|yahoo|duckduckgo|baidu|yandex|ecosia|ask|aol)\./i
const SOCIAL_HOSTS =
  /(^|\.)(facebook|instagram|linkedin|twitter|x|tiktok|pinterest|reddit|youtube|threads|mastodon|bsky|snapchat|whatsapp|telegram)\./i
const PII_LIKE_KEY =
  /(e-?mail|phone|mobile|address|ssn|social.?security|credit.?card|card.?number|iban|passport|date.?of.?birth|dob|full.?name|first.?name|last.?name)/i

function text(value: unknown, max: number): string | undefined {
  if (typeof value !== "string") return undefined
  const trimmed = value.trim()
  return trimmed ? trimmed.slice(0, max) : undefined
}

/** Query keys that must never be persisted, even inside a referrer URL. */
function isSensitiveQueryKey(key: string): boolean {
  return /(token|key|secret|password|auth|session|code|signature|credential|email|phone)/i.test(key)
}

/**
 * A full referring URL, minus credentials, fragment and sensitive query keys.
 * UTM parameters survive because they are attribution, not identity.
 */
export function normaliseReferrerUrl(raw?: string | null): string | undefined {
  if (!raw) return undefined
  try {
    const url = new URL(raw.trim())
    if (url.protocol !== "http:" && url.protocol !== "https:") return undefined
    url.username = ""
    url.password = ""
    url.hash = ""
    for (const key of [...url.searchParams.keys()]) {
      if (isSensitiveQueryKey(key) && !/^utm_/i.test(key)) url.searchParams.delete(key)
    }
    return url.toString().slice(0, MAX_REFERRER_URL_CHARS)
  } catch {
    return undefined
  }
}

export function referrerHostOf(raw?: string | null): string | undefined {
  if (!raw) return undefined
  try {
    const url = new URL(raw)
    if (url.protocol !== "http:" && url.protocol !== "https:") return undefined
    return url.hostname.toLowerCase().slice(0, MAX_GEO_CHARS)
  } catch {
    return undefined
  }
}

/** UTM parameters from a URL (the landing URL or the referrer). */
export function parseUtmFromUrl(raw?: string | null): AnalyticsUtm | undefined {
  if (!raw) return undefined
  try {
    const url = new URL(raw)
    const utm: AnalyticsUtm = {}
    for (const key of UTM_KEYS) {
      const value = text(url.searchParams.get(`utm_${key}`), MAX_UTM_CHARS)
      if (value) utm[key] = key === "source" || key === "medium" ? value.toLowerCase() : value
    }
    return Object.keys(utm).length > 0 ? utm : undefined
  } catch {
    return undefined
  }
}

export function normaliseUtm(raw?: AnalyticsUtm | null): AnalyticsUtm | undefined {
  if (!raw || typeof raw !== "object") return undefined
  const utm: AnalyticsUtm = {}
  for (const key of UTM_KEYS) {
    const value = text(raw[key], MAX_UTM_CHARS)
    if (value) utm[key] = key === "source" || key === "medium" ? value.toLowerCase() : value
  }
  return Object.keys(utm).length > 0 ? utm : undefined
}

/** A campaign channel, from UTM when present, otherwise from the referrer. */
export function channelFor(
  utm?: AnalyticsUtm | null,
  referrerHost?: string | null,
  referrer?: string | null,
): string {
  const medium = utm?.medium?.toLowerCase()
  if (medium) {
    if (/(cpc|ppc|paid|display|retarget)/.test(medium)) return "paid"
    if (/email|newsletter/.test(medium)) return "email"
    if (/social/.test(medium)) return "social"
    if (/organic/.test(medium)) return "organic"
    if (/referral/.test(medium)) return "referral"
    if (/affiliate/.test(medium)) return "affiliate"
  }
  if (utm?.source) return "campaign"

  const host = referrerHost || referrerHostOf(referrer)
  if (!host) return "direct"
  if (SEARCH_HOSTS.test(host)) return "organic"
  if (SOCIAL_HOSTS.test(host)) return "social"
  return "referral"
}

export function normaliseFirstTouch(raw?: AnalyticsFirstTouch | null): AnalyticsFirstTouch | undefined {
  if (!raw || typeof raw !== "object") return undefined
  const referrer = normaliseReferrerUrl(raw.referrer)
  const referrerHost = text(raw.referrerHost, MAX_GEO_CHARS) || referrerHostOf(referrer)
  const landingPath = text(raw.landingPath, 300)
  const utm = normaliseUtm(raw.utm)
  if (!referrer && !referrerHost && !landingPath && !utm) return undefined
  const channel = text(raw.channel, 40) || channelFor(utm, referrerHost, referrer)
  const timestamp =
    typeof raw.timestamp === "number" && Number.isFinite(raw.timestamp) ? Math.round(raw.timestamp) : undefined
  return {
    ...(referrer ? { referrer } : {}),
    ...(referrerHost ? { referrerHost } : {}),
    ...(landingPath ? { landingPath } : {}),
    channel,
    ...(utm ? { utm } : {}),
    ...(timestamp !== undefined ? { timestamp } : {}),
  }
}

export function normaliseGeo(raw?: AnalyticsGeo | null): AnalyticsGeo | undefined {
  if (!raw || typeof raw !== "object") return undefined
  const rawCountry = text(raw.country, MAX_GEO_CHARS)
  const country = rawCountry && /^[A-Za-z]{2,3}$/.test(rawCountry) ? rawCountry.slice(0, 2).toUpperCase() : undefined
  const region = text(raw.region, MAX_GEO_CHARS)
  const city = text(raw.city, MAX_GEO_CHARS)
  if (!country && !region && !city) return undefined
  return {
    ...(country ? { country } : {}),
    ...(region ? { region } : {}),
    ...(city ? { city } : {}),
  }
}

export function normaliseForm(raw?: AnalyticsForm | null): AnalyticsForm | undefined {
  if (!raw || typeof raw !== "object") return undefined
  const id = text(raw.id, MAX_FORM_ID_CHARS)
  const step = text(raw.step, MAX_FORM_STEP_CHARS)
  const status =
    raw.status === "start" || raw.status === "submit" || raw.status === "abandon" || raw.status === "error"
      ? raw.status
      : undefined
  if (!id && !step && !status) return undefined
  return { ...(id ? { id } : {}), ...(step ? { step } : {}), ...(status ? { status } : {}) }
}

export function normaliseClickPosition(raw?: { xPct?: number; yPct?: number } | null): { xPct: number; yPct: number } | undefined {
  if (!raw || typeof raw !== "object") return undefined
  const x = typeof raw.xPct === "number" && Number.isFinite(raw.xPct) ? Math.max(0, Math.min(100, raw.xPct)) : undefined
  const y = typeof raw.yPct === "number" && Number.isFinite(raw.yPct) ? Math.max(0, Math.min(100, raw.yPct)) : undefined
  if (x === undefined || y === undefined) return undefined
  return { xPct: Math.round(x * 10) / 10, yPct: Math.round(y * 10) / 10 }
}

export function normaliseScrollDepth(raw?: number | null): number | undefined {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return undefined
  return Math.max(0, Math.min(100, Math.round(raw)))
}

/** Revenue is stored in minor units so floating point never changes a total. */
export function normaliseRevenue(raw?: AnalyticsRevenueInput | null): { revenueMinor: number; currency: string } | undefined {
  if (!raw || typeof raw !== "object") return undefined
  if (typeof raw.amount !== "number" || !Number.isFinite(raw.amount) || raw.amount < 0) return undefined
  const currency = typeof raw.currency === "string" ? raw.currency.trim().toUpperCase() : ""
  if (!/^[A-Z]{3}$/.test(currency)) return undefined
  return { revenueMinor: Math.round(raw.amount * 100), currency }
}

export function isPiiLikeKey(key: string): boolean {
  return PII_LIKE_KEY.test(key)
}

/** A browser origin (scheme + host + optional port), never a path. */
export function normaliseOrigin(raw?: string | null): string | undefined {
  if (!raw) return undefined
  try {
    const url = new URL(raw.trim())
    if (url.protocol !== "http:" && url.protocol !== "https:") return undefined
    return url.origin.toLowerCase()
  } catch {
    return undefined
  }
}

/** Empty allowlist means the key works from any origin (legacy keys). */
export function originAllowed(origin: string | null | undefined, allowed: string[] | undefined): boolean {
  if (!allowed || allowed.length === 0) return true
  const candidate = normaliseOrigin(origin)
  if (!candidate) return false
  return allowed.some((entry) => normaliseOrigin(entry) === candidate)
}
