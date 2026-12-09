import { cleanKnowledgeText } from "./text"

/**
 * Bounded, overlapping chunks. Overlap keeps a sentence that straddles a
 * boundary retrievable from either side; the hard cap keeps one large upload
 * from producing an unbounded number of embedding calls.
 *
 * @module lib/connected-business/knowledge/chunk
 */

export const KNOWLEDGE_CHUNK_CHARS = 900
export const KNOWLEDGE_CHUNK_OVERLAP = 120
export const MAX_KNOWLEDGE_CHUNKS = 120
export const MAX_KNOWLEDGE_DOCUMENT_CHARS = 120_000

function splitLongUnit(unit: string, maxChars: number): string[] {
  const words = unit.split(/\s+/).filter(Boolean)
  const parts: string[] = []
  let current = ""
  for (const word of words) {
    if (current.length + word.length + 1 > maxChars && current) {
      parts.push(current)
      current = word
    } else {
      current = current ? `${current} ${word}` : word
    }
  }
  if (current) parts.push(current)
  return parts
}

function unitsFor(text: string, maxChars: number): string[] {
  const units: string[] = []
  for (const paragraph of text.split(/\n{2,}/)) {
    const trimmed = paragraph.trim()
    if (!trimmed) continue
    for (const sentence of trimmed.split(/(?<=[.!?])\s+/)) {
      const clean = sentence.trim()
      if (!clean) continue
      if (clean.length > maxChars) units.push(...splitLongUnit(clean, maxChars))
      else units.push(clean)
    }
  }
  return units
}

export function chunkKnowledgeText(
  value: string,
  options: { maxChars?: number; overlap?: number; maxChunks?: number } = {},
): string[] {
  const maxChars = Math.max(200, options.maxChars ?? KNOWLEDGE_CHUNK_CHARS)
  const overlap = Math.max(0, Math.min(options.overlap ?? KNOWLEDGE_CHUNK_OVERLAP, Math.floor(maxChars / 2)))
  const maxChunks = Math.max(1, options.maxChunks ?? MAX_KNOWLEDGE_CHUNKS)
  const clean = cleanKnowledgeText(value).slice(0, MAX_KNOWLEDGE_DOCUMENT_CHARS)
  if (!clean) return []

  const chunks: string[] = []
  let buffer = ""
  for (const unit of unitsFor(clean, maxChars)) {
    if (buffer && buffer.length + unit.length + 1 > maxChars) {
      chunks.push(buffer.trim())
      if (chunks.length >= maxChunks) return chunks
      buffer = overlap > 0 ? buffer.slice(-overlap).trim() : ""
    }
    buffer = buffer ? `${buffer} ${unit}` : unit
  }
  if (buffer.trim()) chunks.push(buffer.trim())
  return chunks.slice(0, maxChunks)
}
