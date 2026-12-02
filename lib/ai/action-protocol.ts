/**
 * One wire format for "the model asked the page to do something".
 *
 * The reply carries a fenced block; the page validates it and executes it
 * under the founder's own session, so a specialist never holds a credential.
 * An unknown type, an unknown target or malformed JSON is dropped — never
 * rendered and never executed.
 */
const ACTION_FENCE = /```atai-action[ \t]*\n([\s\S]*?)```/g

export function parseActionBlocks<T>(
  reply: string,
  validate: (value: unknown) => T | null,
): { text: string; actions: T[] } {
  const actions: T[] = []
  const text = reply
    .replace(ACTION_FENCE, (_match, body: string) => {
      try {
        const parsed = validate(JSON.parse(body))
        if (parsed) actions.push(parsed)
      } catch {
        // A half-written block is not an instruction.
      }
      return ""
    })
    .replace(/\n{3,}/g, "\n\n")
    .trim()
  return { text, actions }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value)
}

export function boundedString(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  return trimmed ? trimmed.slice(0, max) : null
}
