import { boundedString, isRecord, parseActionBlocks } from "@/lib/ai/action-protocol"
import type { ProductSummary } from "@/lib/analytics/product/summary"

/** The only model the Analytics Team may answer with, deployment-wide. */
export const ANALYTICS_CHAT_MODEL = "openrouter/free"

/** Flat price of one Analytics Team message. */
export const ANALYTICS_CHAT_CREDITS = 20

export interface AnalyticsStarterQuestion {
  id: string
  question: string
}

/**
 * Starter chips are generated from the window on screen, so the first click
 * asks about something this founder actually has: the control people keep
 * pressing, the page that ends visits, the source that works.
 */
export function analyticsStarterQuestions(summary: ProductSummary): AnalyticsStarterQuestion[] {
  const starters: AnalyticsStarterQuestion[] = []

  const rage = summary.engagement.topRageTargets[0]
  if (rage) {
    starters.push({
      id: "rage",
      question: `Why does “${rage.label}” keep getting pressed on ${rage.path}?`,
    })
  }

  const exit = [...summary.topPages].filter((page) => page.exits > 0).sort((a, b) => b.exits - a.exits)[0]
  if (exit) {
    starters.push({ id: "exit", question: `Why do visits end on ${exit.path}?` })
  }

  const referrer = summary.referrerUrls[0]
  if (referrer) {
    starters.push({ id: "sources", question: "Where do my visits come from, and which source is working?" })
  }

  starters.push({ id: "meaning", question: "What do these numbers actually mean?" })

  const fallbacks: AnalyticsStarterQuestion[] = [
    { id: "first-fix", question: "Which page should I fix first?" },
    { id: "sample", question: "Is my sample big enough to trust these numbers?" },
  ]
  for (const fallback of fallbacks) {
    if (starters.length >= 3) break
    if (!starters.some((starter) => starter.id === fallback.id)) starters.push(fallback)
  }

  return starters.slice(0, 4)
}

/** The pill in the drawer header: the site and the window it is reading. */
export function analyticsTeamSnapshotLabel(hostname: string | null | undefined, windowDays: number): string {
  const site = hostname?.trim() || "this site"
  return `${site} · ${windowDays}d`
}

export interface AnalyticsWorklogStep {
  label: string
  detail?: string
}

function quoteAsk(message: string): string {
  const ask = message.replace(/\s+/g, " ").trim()
  return ask.length > 72 ? `${ask.slice(0, 71).trimEnd()}…` : ask
}

/**
 * The staged checklist shown while the reply is being written. These name the
 * analytics work the request actually performs — open the window, read pages
 * and exits, check clicks and depth, rank, draft — never co-founder language.
 */
export function buildAnalyticsTeamWorklogSteps(input: {
  message: string
  windowDays: number
  hostname?: string | null
}): AnalyticsWorklogStep[] {
  const window = `${input.windowDays}-day`
  return [
    {
      label: `Opening the ${window} window`,
      detail: input.hostname ? `Reading ${input.hostname} from the stored telemetry` : "Reading the stored telemetry",
    },
    {
      label: "Reading pages and exits",
      detail: "Entry pages, exit pages and the sessions each one holds",
    },
    {
      label: "Checking clicks and scroll depth",
      detail: "Rage clicks, dead clicks and how far each page was actually read",
    },
    {
      label: "Ranking findings by traffic lost",
      detail: "Ordering the snapshot so the busiest friction comes first",
    },
    {
      label: "Writing from the snapshot",
      detail: `Answering “${quoteAsk(input.message)}” without leaving the recorded data`,
    },
  ]
}

/** Short assistant turns for follow-ups. The snapshot is re-read every turn,
 * so the exact wording of an old reply adds little; the questions carry the
 * thread and the trimmed replies keep the references pointing the right way. */
export function compactChatHistory(
  messages: Array<{ role: "user" | "assistant"; content: string }>,
  options: { maxTurns?: number; assistantChars?: number } = {},
): Array<{ role: "user" | "assistant"; content: string }> {
  const maxTurns = options.maxTurns ?? 8
  const assistantChars = options.assistantChars ?? 400
  const trimmed = messages
    .filter((message) => message.content.trim().length > 0)
    .slice(-maxTurns)
  // A window that starts on an assistant turn has lost its question; drop it
  // so the provider never sees an answer with nothing to answer.
  while (trimmed.length > 0 && trimmed[0].role === "assistant") trimmed.shift()
  return trimmed.map((message) => {
      const text = message.content.trim()
      if (message.role === "user") return { role: message.role, content: text.slice(0, 1_000) }
      return {
        role: message.role,
        content: text.length > assistantChars ? `${text.slice(0, assistantChars).trimEnd()}…` : text,
      }
    })
}

/** The one download address for a window's fix brief — the prompt, the panel
 * and the route all use this shape, so a link the model writes always works. */
export function analyticsBriefUrl(businessId: string, windowDays: number): string {
  return `/api/businesses/${encodeURIComponent(businessId)}/analytics/brief?windowDays=${Math.max(1, Math.round(windowDays))}`
}

export const ANALYTICS_TEAM_ACTION_EVENT = "atai:analytics-team:action"

/**
 * What the Analytics Team may ask the page to do. Same wire format as the SEO
 * Specialist: the page executes it under the founder's session, so the team
 * never holds a credential and never bypasses the live bar's own controls.
 */
export type AnalyticsTeamAction =
  | { type: "set_window"; days: number }
  | { type: "refresh" }
  | { type: "pause_live" }
  | { type: "resume_live" }
  | { type: "open_brief" }
  | { type: "download_csv" }
  | { type: "copy_fix"; text: string }

function toAction(value: unknown): AnalyticsTeamAction | null {
  if (!isRecord(value)) return null
  switch (value.type) {
    case "set_window": {
      const raw = typeof value.days === "number" ? value.days : Number.parseInt(String(value.days ?? ""), 10)
      return Number.isFinite(raw) && raw >= 1 && raw <= 365 ? { type: "set_window", days: Math.round(raw) } : null
    }
    case "refresh":
      return { type: "refresh" }
    case "pause_live":
      return { type: "pause_live" }
    case "resume_live":
      return { type: "resume_live" }
    case "open_brief":
      return { type: "open_brief" }
    case "download_csv":
      return { type: "download_csv" }
    case "copy_fix": {
      const text = boundedString(value.text, 20_000)
      return text ? { type: "copy_fix", text } : null
    }
    default:
      return null
  }
}

/** Split the reply into what the founder reads and what the page executes. */
export function parseAnalyticsTeamActions(reply: string): { text: string; actions: AnalyticsTeamAction[] } {
  return parseActionBlocks(reply, toAction)
}

/** The nearest window the page actually offers, so a request for 14d lands on
 * the closest real range instead of a dead link. */
export function nearestAnalyticsWindow(days: number, offered: number[]): number | null {
  if (offered.length === 0) return null
  return offered.reduce((best, candidate) =>
    Math.abs(candidate - days) < Math.abs(best - days) ? candidate : best,
  )
}
