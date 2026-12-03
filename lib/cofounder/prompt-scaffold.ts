/**
 * Automated surfaces (the SEO suggestion worker) run a long, structured prompt
 * through the same co-founder conversation as a founder's own message. The
 * founder should see the request they made, not the scaffolding around it:
 * `Scope:` headers and an `<evidence>` JSON blob are instructions for the
 * model, not prose for a chat bubble.
 *
 * This module is isomorphic: the chat renders it in the browser, so it must
 * never import a server-only module.
 */

export interface PromptContextSource {
  label: string
  completeness?: string
  collectedAt?: number
  windowDays?: number
  pagePath?: string
  note?: string
}

export interface PromptScaffoldContext {
  title?: string
  scope?: string
  /** The human request, also used as the message body. */
  request: string
  sources: PromptContextSource[]
  evidenceCount: number
}

export interface ParsedUserPrompt {
  text: string
  context: PromptScaffoldContext | null
}

const EVIDENCE_OPEN = "<evidence>"
const EVIDENCE_CLOSE = "</evidence>"

function singleLine(content: string, label: string): string | undefined {
  const match = content.match(new RegExp(`^${label}\\s*(.+)$`, "mi"))
  return match?.[1]?.trim() || undefined
}

/**
 * The request can be followed by a blank line, the evidence section or the
 * closing instruction. Everything in between is the founder's own words.
 */
function requestValue(content: string): string | undefined {
  const match = content.match(
    /^Founder request:\s*([\s\S]*?)(?:\n\s*\n|\nEvidence sources:|\nEvidence snapshot|\nReturn only|$)/im,
  )
  return match?.[1]?.trim() || undefined
}

function evidenceBlock(content: string): string | undefined {
  const start = content.indexOf(EVIDENCE_OPEN)
  if (start === -1) return undefined
  const end = content.indexOf(EVIDENCE_CLOSE, start + EVIDENCE_OPEN.length)
  if (end === -1) return undefined
  return content.slice(start + EVIDENCE_OPEN.length, end).trim()
}

function sourceFromUnknown(value: unknown): PromptContextSource | null {
  if (!value || typeof value !== "object") return null
  const row = value as Record<string, unknown>
  const label = typeof row.label === "string" ? row.label.trim() : ""
  if (!label) return null
  return {
    label,
    ...(typeof row.completeness === "string" ? { completeness: row.completeness } : {}),
    ...(typeof row.collectedAt === "number" ? { collectedAt: row.collectedAt } : {}),
    ...(typeof row.windowDays === "number" ? { windowDays: row.windowDays } : {}),
    ...(typeof row.pagePath === "string" ? { pagePath: row.pagePath } : {}),
    ...(typeof row.note === "string" ? { note: row.note } : {}),
  }
}

function sourcesFromEvidence(raw: string): PromptContextSource[] {
  try {
    const parsed = JSON.parse(raw) as { sources?: unknown }
    if (!Array.isArray(parsed.sources)) return []
    return parsed.sources
      .map(sourceFromUnknown)
      .filter((source): source is PromptContextSource => source !== null)
  } catch {
    return []
  }
}

/** Fallback for a snapshot we cannot parse: the prompt also lists its sources
 * in a readable bullet block, which is enough to label the chip. */
function sourcesFromLines(content: string): PromptContextSource[] {
  const section = content.match(
    /Evidence sources:\s*([\s\S]*?)(?:\n\s*\n|Evidence snapshot|Return only|$)/i,
  )?.[1]
  if (!section) return []
  return section
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.startsWith("- "))
    .map((line) => {
      const body = line.slice(2).trim()
      const match = body.match(/^(.*?)\s*\(([^)]*)\)(?:\s*—\s*(.*))?$/)
      const label = (match?.[1] ?? body).trim()
      if (!label) return null
      return {
        label,
        ...(match?.[2] ? { completeness: match[2].split(";")[0]?.trim() } : {}),
        ...(match?.[3] ? { note: match[3].trim() } : {}),
      }
    })
    .filter((source): source is PromptContextSource => source !== null)
}

/**
 * Only a message that carries the full automated shape is rewritten. A normal
 * founder message that happens to say "Founder request:" is left untouched.
 */
export function parseUserPrompt(content: string): ParsedUserPrompt {
  const text = content.trim()
  if (!text.includes("Founder request:")) return { text: content, context: null }

  const evidence = evidenceBlock(text)
  if (!evidence && !text.includes("Scope:")) return { text: content, context: null }

  const request = requestValue(text)
  if (!request) return { text: content, context: null }

  const fromEvidence = evidence ? sourcesFromEvidence(evidence) : []
  const sources = fromEvidence.length ? fromEvidence : sourcesFromLines(text)
  const title = singleLine(text, "File title:")
  const scope = singleLine(text, "Scope:")

  return {
    text: request,
    context: {
      ...(title ? { title } : {}),
      ...(scope ? { scope } : {}),
      request,
      sources,
      evidenceCount: sources.length,
    },
  }
}

/** One line for the collapsed chip; the expanded view lists each source. */
export function contextSummary(context: PromptScaffoldContext): string {
  const labels = [...new Set(context.sources.map((source) => source.label))]
  if (labels.length === 0) return "Context attached"
  const count = context.sources.length
  const countLabel = count === 1 ? "1 evidence source" : `${count} evidence sources`
  const shown = labels.slice(0, 3).join(", ")
  return `Context attached: ${countLabel} (${shown}${labels.length > 3 ? ", …" : ""})`
}
