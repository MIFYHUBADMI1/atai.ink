import type { OnboardingPathId } from "@/lib/onboarding/profile"
import type { StartMode } from "@/lib/start/detect-input"

export const FIRST_MISSION_DRAFT_KEY = "atai:first-mission-draft"

export type OnboardingSource =
  | "landing_idea"
  | "landing_mirror"
  | "landing_url"
  | "landing_github"
  | "dashboard_start"
  | "dashboard_idea"
  | "dashboard_mirror"
  | "dashboard_url"
  | "dashboard_github"
  | "direct_project_creation"

export type FirstMissionSurface = "hide" | "redirect-pending" | "mission" | "empty-cta"

export const MISSION_BEATS = [
  "theme",
  "plan",
  "path",
  "vision",
  "tour",
  "verify",
  "context",
  "source",
  "role",
  "win",
  "users",
  "pace",
  "intent",
] as const

export type MissionBeat = (typeof MISSION_BEATS)[number]

export type FirstMissionDraft = {
  vision?: string
  /** Source link captured by the composer; survives a reload so the start keeps its crawl. */
  url?: string
  followUp?: string
  mode?: StartMode
  modeTouched?: boolean
  beat?: MissionBeat
  path?: OnboardingPathId
  source?: string
  role?: string
  building?: "url" | "idea" | ""
  revenueTarget?: string
  targetUsers?: string
  effortScale?: number | null
  hoursPerDay?: string
  intent?: string
  selectedPlanId?: string
  flowVersion?: number
}

export function missionBeatList(includeContext: boolean, includeVerify = false, includeVideo = false): MissionBeat[] {
  const beats: MissionBeat[] = ["theme"]
  // Billing needs a verified account, so verification gates the plan choice
  // instead of sitting after it.
  if (includeVerify) beats.push("verify")
  beats.push("plan", "path", "vision")
  if (includeVideo) beats.push("tour")
  if (includeContext) beats.push("context")
  beats.push("source", "role", "win", "users", "pace", "intent")
  return beats
}

export function missionProgress(beat: MissionBeat, includeContext: boolean, includeVerify = false, includeVideo = false) {
  const beats = missionBeatList(includeContext, includeVerify, includeVideo)
  const index = Math.max(0, beats.indexOf(beat))
  return {
    step: index + 1,
    total: beats.length,
    percent: Math.round(((index + 1) / beats.length) * 100),
  }
}

/**
 * Where a starting point leaves the onboarding overlay. `null` means "stay":
 * building from an idea continues the same mission.
 */
export function destinationForPath(path: OnboardingPathId): string | null {
  if (path === "connect") return "/new/existing"
  if (path === "import") return "/new/github"
  return null
}

export function pathWithoutMissionParam(pathname: string, search: string): string {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search)
  params.delete("mission")
  const query = params.toString()
  const path = pathname || "/dashboard"
  return query ? `${path}?${query}` : path
}

const ACTIVATION_DESTINATION = /^\/project\/([A-Za-z0-9_-]+)(?:\/[A-Za-z0-9._~-]+)?$/

/**
 * An activation destination is a project the founder can actually open. The
 * server must not store an arbitrary client-supplied path in onboarding — this
 * is the one shape the product writes, and it is also where the project id for
 * the ownership check comes from.
 */
export function projectIdFromActivationDestination(value?: string | null): string | null {
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  if (!trimmed || trimmed.length > 300 || trimmed.includes("..")) return null
  const match = ACTIVATION_DESTINATION.exec(trimmed)
  if (!match) return null
  return match[1]
}

export function parseFirstMissionDraft(raw: string | null): FirstMissionDraft | null {
  if (!raw) return null
  const trimmed = raw.trim()
  if (!trimmed) return null
  if (trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed) as FirstMissionDraft
      if (!parsed || typeof parsed !== "object") return null
      if (parsed.beat && !MISSION_BEATS.includes(parsed.beat)) {
        return { ...parsed, beat: undefined }
      }
      return parsed
    } catch {
      return null
    }
  }
  return { vision: trimmed }
}

export function sourceForMode(mode: StartMode, origin: "landing" | "dashboard" | "direct"): OnboardingSource {
  if (origin === "direct") return "direct_project_creation"
  const prefix = origin === "landing" ? "landing" : "dashboard"
  if (mode === "github") return `${prefix}_github`
  if (mode === "website") return `${prefix}_mirror`
  if (mode === "url") return `${prefix}_url`
  return `${prefix}_idea`
}

export function signalForMode(mode: StartMode): "url" | "idea" {
  return mode === "idea" ? "idea" : "url"
}

export function composeVision(vision: string, followUp?: string) {
  const main = vision.trim()
  const extra = followUp?.trim()
  if (!extra) return main
  return `${main}\n\nAdditional context: ${extra}`
}

export type FounderContextInput = {
  role?: string
  revenueTarget?: string
  targetUsers?: string
  pace?: string
  intent?: string
}

/**
 * The mission asks who the founder is, what winning looks like, who the
 * product is for, how much time they have, and whether they want product alone
 * or product plus business. Those answers must reach the first plan; storing
 * them only on the user made the questions feel like a survey.
 */
export function composeFounderContext(input: FounderContextInput): string {
  const lines = [
    input.role ? `Founder role: ${input.role}` : "",
    input.revenueTarget ? `Revenue goal: ${input.revenueTarget}` : "",
    input.targetUsers ? `Customer scale: ${input.targetUsers}` : "",
    input.pace ? `Time available: ${input.pace}` : "",
    input.intent ? `What they want from Atai: ${input.intent}` : "",
  ].filter(Boolean)
  return lines.length ? `Founder context:\n${lines.join("\n")}` : ""
}

export function needsFollowUp(mode: StartMode, vision: string): boolean {
  const text = vision.trim()
  if (!text) return false
  if (mode === "website" || mode === "url") {
    return /^https?:\/\//i.test(text) && text.split(/\s+/).length < 4
  }
  if (mode === "github") {
    return (/github\.com\//i.test(text) || /^[\w.-]+\/[\w.-]+$/.test(text)) && text.split(/\s+/).length < 4
  }
  if (/\b(for|restaurants?|founders?|students?|teachers?|clinics?|teams?|smb|small businesses?|freelancers?|parents?|shop(?:s|owners?)?)\b/i.test(text)) {
    return false
  }
  // Vague idea — one extra question. Enough detail → start.
  return text.length > 0 && text.length < 40
}

export function followUpPrompt(mode: StartMode): string {
  if (mode === "website" || mode === "url") return "What do you want this to become?"
  if (mode === "github") return "What are you trying to build or change?"
  return "Who are you building this for?"
}

export function resolveFirstMissionSurface(input: {
  isReady: boolean
  projectCount: number
  completedAt?: number
  dismissedAt?: number
  hasPendingStart: boolean
  forceMission?: boolean
  /** False for a new account that has not chosen a plan yet. Such an account
   * must see the mission, even when it has a pending landing start or an old
   * dismissal, because the plan step is mandatory. */
  hasPlan?: boolean
}): FirstMissionSurface {
  if (!input.isReady) return "hide"
  if (input.projectCount > 0 || input.completedAt) return "hide"
  if (input.hasPlan === false) return "mission"
  if (input.hasPendingStart) return "redirect-pending"
  if (input.forceMission) return "mission"
  if (input.dismissedAt) return "empty-cta"
  return "mission"
}
