import type {
  AgentActionKind,
  AgentFindingSeverity,
  AgentReport,
  AgentReportAction,
  AgentReportFinding,
} from "@/lib/types/autonomous-agents"

const MAX_SUMMARY = 4_000
const MAX_FINDINGS = 6
const MAX_ACTIONS = 6
const MAX_TITLE = 160
const MAX_DETAIL = 1_200
const MAX_EVIDENCE = 500

function text(value: unknown, limit: number): string {
  if (typeof value !== "string") return ""
  return value.replace(/\s+/g, " ").trim().slice(0, limit)
}

function severity(value: unknown): AgentFindingSeverity {
  return value === "high" || value === "low" ? value : "medium"
}

function actionKind(value: unknown): AgentActionKind {
  return value === "do" || value === "ask" ? value : "review"
}

/** Pull the last fenced JSON object, or the last balanced object in the reply. */
export function extractJsonObject(input: string): string | null {
  const fenced = [...input.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)].at(-1)?.[1]
  const candidate = fenced ?? input
  const start = candidate.indexOf("{")
  if (start === -1) return null

  let depth = 0
  let inString = false
  let escaped = false
  for (let index = start; index < candidate.length; index += 1) {
    const char = candidate[index]
    if (inString) {
      if (escaped) escaped = false
      else if (char === "\\") escaped = true
      else if (char === '"') inString = false
      continue
    }
    if (char === '"') {
      inString = true
      continue
    }
    if (char === "{") depth += 1
    if (char === "}") {
      depth -= 1
      if (depth === 0) return candidate.slice(start, index + 1)
    }
  }
  return null
}

function parseObject(raw: string): Record<string, unknown> | null {
  for (const attempt of [raw, raw.replace(/,\s*([}\]])/g, "$1")]) {
    try {
      const parsed: unknown = JSON.parse(attempt)
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>
      }
    } catch {
      // Try the trailing-comma repair next, then give up.
    }
  }
  return null
}

function normaliseFinding(value: unknown): AgentReportFinding | null {
  if (!value || typeof value !== "object") return null
  const record = value as Record<string, unknown>
  const title = text(record.title, MAX_TITLE)
  const detail = text(record.detail, MAX_DETAIL)
  if (!title || !detail) return null
  const evidence = text(record.evidence, MAX_EVIDENCE)
  return { title, detail, ...(evidence ? { evidence } : {}), severity: severity(record.severity) }
}

function normaliseAction(value: unknown): AgentReportAction | null {
  if (!value || typeof value !== "object") return null
  const record = value as Record<string, unknown>
  const title = text(record.title, MAX_TITLE)
  const detail = text(record.detail, MAX_DETAIL)
  if (!title || !detail) return null
  return { title, detail, kind: actionKind(record.kind) }
}

/**
 * Turn a model reply into the report the product renders. A usable JSON reply
 * is normalised field by field; an unusable one is kept verbatim so the founder
 * sees what the engine actually said instead of an empty "no findings" screen.
 */
export function parseAgentReport(input: string, now = Date.now()): AgentReport {
  const raw = input.trim()
  const json = extractJsonObject(raw)
  const parsed = json ? parseObject(json) : null
  const body = parsed && typeof parsed.report === "object" && parsed.report
    ? (parsed.report as Record<string, unknown>)
    : parsed

  if (!body) {
    return {
      summary: raw.slice(0, MAX_SUMMARY) || "The agent returned no text.",
      findings: [],
      actions: [],
      generatedAt: now,
      parsed: false,
      ...(raw ? { raw } : {}),
    }
  }

  const findings = Array.isArray(body.findings)
    ? body.findings.map(normaliseFinding).filter((finding): finding is AgentReportFinding => Boolean(finding)).slice(0, MAX_FINDINGS)
    : []
  const actions = Array.isArray(body.actions)
    ? body.actions.map(normaliseAction).filter((action): action is AgentReportAction => Boolean(action)).slice(0, MAX_ACTIONS)
    : []
  const summary = text(body.summary, MAX_SUMMARY)

  if (!summary && findings.length === 0 && actions.length === 0) {
    return {
      summary: raw.slice(0, MAX_SUMMARY) || "The agent returned no text.",
      findings: [],
      actions: [],
      generatedAt: now,
      parsed: false,
      ...(raw ? { raw } : {}),
    }
  }

  return {
    summary: summary || "The agent completed its read but wrote no summary.",
    findings,
    actions,
    generatedAt: now,
    parsed: true,
  }
}
