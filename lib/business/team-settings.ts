import type {
  BusinessTeamKey,
  BusinessTeamProfile,
  BusinessTeamSettings,
  BusinessTeamTone,
  RawBusinessTeamSettings,
} from "@/lib/types/business"

export const BUSINESS_TEAM_KEYS = ["seoSpecialist", "analyticsTeam"] as const
export const BUSINESS_TEAM_TONES = ["direct", "coaching", "analytical", "warm"] as const

export const MAX_TEAM_NAME = 60
export const MAX_TEAM_ROLE = 120
export const MAX_TEAM_INSTRUCTIONS = 1_200

export const DEFAULT_BUSINESS_TEAM_PROFILES: Record<BusinessTeamKey, BusinessTeamProfile> = {
  seoSpecialist: {
    name: "SEO Specialist",
    role: "Technical SEO and conversion specialist",
    tone: "direct",
    instructions: "",
  },
  analyticsTeam: {
    name: "Analytics Team",
    role: "Product analytics and retention lead",
    tone: "analytical",
    instructions: "",
  },
}

const TONE_INSTRUCTIONS: Record<BusinessTeamTone, string> = {
  direct: "Direct and specific: lead with the verdict, then the smallest next step.",
  coaching: "Coaching: explain the why briefly and give the founder a decision they can make.",
  analytical: "Analytical: lead with the number, the comparison and the confidence.",
  warm: "Warm and plain-spoken: be encouraging without hiding the problem.",
}

export function teamToneInstruction(tone: BusinessTeamTone): string {
  return TONE_INSTRUCTIONS[tone]
}

export function teamToneLabel(tone: BusinessTeamTone): string {
  return tone.charAt(0).toUpperCase() + tone.slice(1)
}

export function defaultBusinessTeamProfile(key: BusinessTeamKey): BusinessTeamProfile {
  return { ...DEFAULT_BUSINESS_TEAM_PROFILES[key] }
}

export function defaultBusinessTeamSettings(): BusinessTeamSettings {
  return {
    seoSpecialist: defaultBusinessTeamProfile("seoSpecialist"),
    analyticsTeam: defaultBusinessTeamProfile("analyticsTeam"),
  }
}

function cleanTeamText(value: unknown, max: number): string {
  if (typeof value !== "string") return ""
  return value
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .replace(/\r\n/g, "\n")
    .trim()
    .slice(0, max)
    .trim()
}

function resolveTone(value: unknown, fallback: BusinessTeamTone): BusinessTeamTone {
  return typeof value === "string" && (BUSINESS_TEAM_TONES as readonly string[]).includes(value)
    ? (value as BusinessTeamTone)
    : fallback
}

export function resolveTeamProfile(key: BusinessTeamKey, raw: Partial<BusinessTeamProfile> = {}): BusinessTeamProfile {
  const fallback = DEFAULT_BUSINESS_TEAM_PROFILES[key]
  return {
    name: cleanTeamText(raw.name, MAX_TEAM_NAME) || fallback.name,
    role: cleanTeamText(raw.role, MAX_TEAM_ROLE) || fallback.role,
    tone: resolveTone(raw.tone, fallback.tone),
    instructions: cleanTeamText(raw.instructions, MAX_TEAM_INSTRUCTIONS),
    ...(typeof raw.updatedAt === "number" ? { updatedAt: raw.updatedAt } : {}),
  }
}

export function resolveBusinessTeamSettings(raw: RawBusinessTeamSettings = {}): BusinessTeamSettings {
  return {
    seoSpecialist: resolveTeamProfile("seoSpecialist", raw.seoSpecialist),
    analyticsTeam: resolveTeamProfile("analyticsTeam", raw.analyticsTeam),
    ...(typeof raw.updatedAt === "number" ? { updatedAt: raw.updatedAt } : {}),
    ...(typeof raw.updatedBy === "string" ? { updatedBy: raw.updatedBy } : {}),
  }
}

/**
 * Write-time validation. Reads are tolerant, writes are not: an empty name or
 * an unsupported tone must be a client error rather than silently replaced.
 */
export function validateTeamProfilePatch(
  key: BusinessTeamKey,
  patch: Partial<BusinessTeamProfile>,
): string | null {
  if (patch.name !== undefined) {
    const name = patch.name.trim()
    if (!name) return "Give the team a name."
    if (name.length > MAX_TEAM_NAME) return `Keep the team name to ${MAX_TEAM_NAME} characters or fewer.`
  }
  if (patch.role !== undefined) {
    const role = patch.role.trim()
    if (!role) return "Give the team a role."
    if (role.length > MAX_TEAM_ROLE) return `Keep the team role to ${MAX_TEAM_ROLE} characters or fewer.`
  }
  if (patch.tone !== undefined && !(BUSINESS_TEAM_TONES as readonly string[]).includes(patch.tone)) {
    return "Choose a supported team tone."
  }
  if (patch.instructions !== undefined && patch.instructions.length > MAX_TEAM_INSTRUCTIONS) {
    return `Keep team instructions to ${MAX_TEAM_INSTRUCTIONS} characters or fewer.`
  }
  if (patch.name === undefined && patch.role === undefined && patch.tone === undefined && patch.instructions === undefined) {
    return `Choose at least one setting for the ${key === "seoSpecialist" ? "SEO Specialist" : "Analytics Team"}.`
  }
  return null
}
