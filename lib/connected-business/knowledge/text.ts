/**
 * Pure text helpers for the business knowledge base. No database, no provider,
 * no request — every function here is deterministic and safe to test alone.
 *
 * @module lib/connected-business/knowledge/text
 */

const CONTROL_CHARS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g

const STOP_WORDS = new Set([
  "the", "and", "for", "are", "but", "not", "you", "your", "with", "this",
  "that", "from", "have", "has", "was", "were", "will", "can", "could",
  "would", "should", "about", "into", "than", "then", "them", "they",
  "there", "their", "what", "when", "where", "which", "who", "how", "why",
  "our", "ours", "its", "it's", "a", "an", "of", "to", "in", "on", "at",
  "by", "or", "as", "is", "be", "we", "i",
])

/** Strip markup that would make a passage unreadable, keep real text. */
export function cleanKnowledgeText(value: string): string {
  return value
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(CONTROL_CHARS, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}

export function tokenizeKnowledgeText(value: string): string[] {
  return value
    .toLowerCase()
    .split(/[^a-z0-9]+/i)
    .map((token) => token.trim())
    .filter((token) => token.length >= 2 && !STOP_WORDS.has(token))
}

/** A short, readable excerpt centred on the first query token that appears. */
export function snippetFor(value: string, query: string, maxChars = 320): string {
  const clean = value.replace(/\s+/g, " ").trim()
  if (clean.length <= maxChars) return clean
  const tokens = tokenizeKnowledgeText(query)
  let index = -1
  for (const token of tokens) {
    const found = clean.toLowerCase().indexOf(token)
    if (found >= 0) {
      index = found
      break
    }
  }
  if (index < 0) return `${clean.slice(0, maxChars - 1).trimEnd()}…`
  const start = Math.max(0, index - Math.floor(maxChars / 3))
  const end = Math.min(clean.length, start + maxChars)
  const prefix = start > 0 ? "…" : ""
  const suffix = end < clean.length ? "…" : ""
  return `${prefix}${clean.slice(start, end).trim()}${suffix}`
}

export function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0
  let dot = 0
  let aNorm = 0
  let bNorm = 0
  for (let i = 0; i < a.length; i += 1) {
    const av = a[i] ?? 0
    const bv = b[i] ?? 0
    dot += av * bv
    aNorm += av * av
    bNorm += bv * bv
  }
  if (aNorm === 0 || bNorm === 0) return 0
  return dot / (Math.sqrt(aNorm) * Math.sqrt(bNorm))
}
