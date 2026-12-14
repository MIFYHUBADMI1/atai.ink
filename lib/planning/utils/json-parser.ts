/**
 * Bulletproof JSON Parser
 * 
 * Handles malformed AI responses and extracts valid JSON no matter what.
 * Uses multiple strategies to ensure parsing never fails.
 */

import { logger } from "@/lib/logging/logger"

/**
 * Parse JSON with multiple fallback strategies
 * 
 * Strategy 1: Try direct JSON.parse
 * Strategy 2: Extract from markdown code fences
 * Strategy 3: Find JSON object boundaries
 * Strategy 4: Fix common JSON errors (missing commas, quotes, trailing commas)
 * Strategy 5: Extract key-value pairs manually
 * 
 * @param text - Raw AI response text
 * @param context - Context for logging (e.g., "IdeaUnderstanding", "Research")
 * @returns Parsed object or null if all strategies fail
 */
export function parseAIJson(text: string, context: string): any | null {
  // Strategy 1: Try direct parse
  try {
    return JSON.parse(text)
  } catch (error) {
    logger.info(`[${context}] Direct parse failed`, "Trying extraction strategies")
  }

  // Strategy 2: Extract from markdown code fences
  const fenceMatch = text.match(/```(?:json)?\s*\n?([\s\S]*?)\n?\s*```/)
  if (fenceMatch && fenceMatch[1]) {
    try {
      return JSON.parse(fenceMatch[1].trim())
    } catch (error) {
      logger.info(`[${context}] Markdown fence extraction failed`, "Trying JSON boundaries")
    }
  }

  // Strategy 3: Find JSON object boundaries
  const braceStart = text.indexOf("{")
  const braceEnd = text.lastIndexOf("}")

  if (braceStart !== -1 && braceEnd > braceStart) {
    const extracted = text.slice(braceStart, braceEnd + 1)
    try {
      return JSON.parse(extracted)
    } catch (error) {
      logger.info(`[${context}] Boundary extraction failed`, "Trying JSON repair")

      // Strategy 4: Try to fix common JSON errors
      const repaired = repairJson(extracted)
      if (repaired) {
        try {
          return JSON.parse(repaired)
        } catch (error) {
          logger.info(`[${context}] JSON repair failed`, "Trying array extraction")
        }
      }
    }
  }

  // Strategy 5: Try to extract array if object fails
  const arrayStart = text.indexOf("[")
  const arrayEnd = text.lastIndexOf("]")

  if (arrayStart !== -1 && arrayEnd > arrayStart) {
    const extracted = text.slice(arrayStart, arrayEnd + 1)
    try {
      return JSON.parse(extracted)
    } catch (error) {
      logger.info(`[${context}] Array extraction failed`, "All strategies exhausted")
    }
  }

  logger.error(`[${context}] All JSON parsing strategies failed`, "Unable to parse JSON", {
    textPreview: text.slice(0, 500),
  })

  return null
}

/**
 * Recover JSON that was cut off mid-generation (token-limit truncations).
 *
 * Walks the text tracking string/escape state, remembers the last position
 * where an element completed cleanly, rewinds to it, and closes everything
 * still open. Complete entries survive; only the half-written tail is lost.
 *
 * @param text - Truncated JSON-ish text
 * @returns Parsed partial value, or null if even the first entry is unusable
 */
export function salvageTruncatedJson(text: string): unknown | null {
  const start = text.indexOf("{")
  if (start === -1) return null
  const body = text.slice(start)

  const stack: string[] = []
  let inString = false
  let escaped = false
  let cutAt = -1
  let cutStack: string[] | null = null

  for (let i = 0; i < body.length; i++) {
    const ch = body[i]
    if (inString) {
      if (escaped) escaped = false
      else if (ch === "\\") escaped = true
      else if (ch === '"') inString = false
      continue
    }
    if (ch === '"') {
      inString = true
    } else if (ch === "{" || ch === "[") {
      stack.push(ch === "{" ? "}" : "]")
    } else if (ch === "}" || ch === "]") {
      if (stack.pop() !== ch) return null
      cutAt = i + 1
      cutStack = [...stack]
    } else if (ch === ",") {
      cutAt = i
      cutStack = [...stack]
    }
  }

  // Only meaningful for text that actually ended mid-structure.
  if (!inString && stack.length === 0) return null
  if (cutAt <= 0 || !cutStack) return null

  const candidate = `${body.slice(0, cutAt).replace(/\s+$/, "")}${[...cutStack].reverse().join("")}`
  try {
    return JSON.parse(candidate)
  } catch {
    return null
  }
}


/** True for a plain JSON object, not an array or null. */
function isJsonObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value)
}

/** Decode a quoted string, tolerating raw newlines and invalid escapes. */
function decodeJsonString(raw: string): string {
  try {
    return JSON.parse(`"${raw}"`) as string
  } catch {
    return raw
      .replace(/\\n/g, "\n")
      .replace(/\\r/g, "\r")
      .replace(/\\t/g, "\t")
      .replace(/\\"/g, '"')
      .replace(/\\\\/g, "\\")
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, " ")
  }
}

/** Read one JSON string starting at `start`; a truncated string is returned as-is. */
function readJsonString(text: string, start: number): { value: string; end: number } | null {
  if (text[start] !== '"') return null
  let raw = ""
  let escaped = false
  for (let i = start + 1; i < text.length; i++) {
    const ch = text[i]!
    if (escaped) {
      raw += `\\${ch}`
      escaped = false
      continue
    }
    if (ch === "\\") {
      escaped = true
      continue
    }
    if (ch === '"') return { value: decodeJsonString(raw), end: i + 1 }
    raw += ch
  }
  return raw.trim() ? { value: decodeJsonString(raw), end: text.length } : null
}

/** Find the closing brace/bracket for a nested value, respecting strings. */
function findBalancedEnd(text: string, start: number): number {
  const open = text[start]
  if (open !== "{" && open !== "[") return -1
  let depth = 0
  let inString = false
  let escaped = false
  for (let i = start; i < text.length; i++) {
    const ch = text[i]!
    if (inString) {
      if (escaped) escaped = false
      else if (ch === "\\") escaped = true
      else if (ch === '"') inString = false
      continue
    }
    if (ch === '"') inString = true
    else if (ch === "{" || ch === "[") depth += 1
    else if (ch === "}" || ch === "]") {
      depth -= 1
      if (depth === 0) return i + 1
    }
  }
  return -1
}

/** Parse a value, repairing raw control characters and a truncated tail. */
function parseValueText(raw: string): unknown | null {
  try {
    return JSON.parse(raw)
  } catch {
    try {
      return JSON.parse(escapeControlCharactersInStrings(raw))
    } catch {
      return salvageTruncatedJson(raw)
    }
  }
}

/** Read one JSON value starting at `start`. */
function readJsonValue(text: string, start: number): { value: unknown; end: number } | null {
  let i = start
  while (i < text.length && /\s/.test(text[i]!)) i += 1
  const ch = text[i]
  if (ch === '"') {
    const parsed = readJsonString(text, i)
    return parsed ? { value: parsed.value, end: parsed.end } : null
  }
  if (ch === "{" || ch === "[") {
    const end = findBalancedEnd(text, i)
    if (end === -1) return null
    const value = parseValueText(text.slice(i, end))
    return value === null ? null : { value, end }
  }
  for (const literal of ["true", "false", "null"] as const) {
    if (text.startsWith(literal, i)) {
      return { value: JSON.parse(literal), end: i + literal.length }
    }
  }
  const number = text.slice(i).match(/^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/)
  if (number) return { value: Number(number[0]), end: i + number[0].length }
  return null
}

/** Skip a malformed value to the next top-level comma or the object's close. */
function skipToNextTopLevelComma(text: string, start: number): number {
  let depth = 0
  let inString = false
  let escaped = false
  for (let i = start; i < text.length; i++) {
    const ch = text[i]!
    if (inString) {
      if (escaped) escaped = false
      else if (ch === "\\") escaped = true
      else if (ch === '"') inString = false
      continue
    }
    if (ch === '"') inString = true
    else if (ch === "{" || ch === "[") depth += 1
    else if (ch === "}" || ch === "]") {
      if (depth === 0) return i
      depth -= 1
    } else if (ch === "," && depth === 0) {
      return i + 1
    }
  }
  return -1
}

/**
 * Extract the top-level fields of an object even when the reply is not valid
 * JSON. A cut-off string, a raw newline inside a string, or one malformed
 * nested value must not throw away the fields that did arrive.
 */
export function parseLooseJsonObject(text: string): Record<string, unknown> | null {
  const start = text.indexOf("{")
  if (start === -1) return null
  const result: Record<string, unknown> = {}
  let i = start + 1

  while (i < text.length) {
    while (i < text.length && /[\s,]/.test(text[i]!)) i += 1
    if (i >= text.length || text[i] === "}") break
    if (text[i] !== '"') break

    const key = readJsonString(text, i)
    if (!key) break
    i = key.end
    while (i < text.length && /\s/.test(text[i]!)) i += 1
    if (text[i] !== ":") break
    i += 1

    const value = readJsonValue(text, i)
    if (!value) {
      const next = skipToNextTopLevelComma(text, i)
      if (next <= i) break
      i = next
      continue
    }
    result[key.value] = value.value
    i = value.end
  }

  return Object.keys(result).length > 0 ? result : null
}

/** Escape raw control characters only inside JSON strings. */
function escapeControlCharactersInStrings(text: string): string {
  let out = ""
  let inString = false
  let escaped = false
  for (const ch of text) {
    if (inString) {
      if (escaped) {
        out += ch
        escaped = false
      } else if (ch === "\\") {
        out += ch
        escaped = true
      } else if (ch === '"') {
        out += ch
        inString = false
      } else if (ch === "\n") {
        out += "\\n"
      } else if (ch === "\r") {
        out += "\\r"
      } else if (ch === "\t") {
        out += "\\t"
      } else if (ch < " ") {
        out += `\\u${ch.charCodeAt(0).toString(16).padStart(4, "0")}`
      } else {
        out += ch
      }
      continue
    }
    if (ch === '"') inString = true
    out += ch
  }
  return out
}

/** Slice out the first object, ignoring braces inside quoted strings. */
export function extractJsonObject(text: string): string {
  const start = text.indexOf("{")
  if (start === -1) return text.trim()
  let depth = 0
  let inString = false
  let escaped = false
  for (let i = start; i < text.length; i++) {
    const ch = text[i]!
    if (inString) {
      if (escaped) escaped = false
      else if (ch === "\\") escaped = true
      else if (ch === '"') inString = false
      continue
    }
    if (ch === '"') inString = true
    else if (ch === "{") depth += 1
    else if (ch === "}") {
      depth -= 1
      if (depth === 0) return text.slice(start, i + 1)
    }
  }
  return text.slice(start).trim()
}

/** True when the whole text is one complete, strict JSON object. */
export function isCompleteJsonObject(text: string): boolean {
  try {
    return isJsonObject(JSON.parse(text.trim()))
  } catch {
    return false
  }
}

/**
 * Parse an object, keeping every usable top-level field when the full reply is
 * not valid JSON. This is the planning path's recovery entry point: a model
 * that runs out of tokens or writes a raw newline inside a long section still
 * produces a plan the founder can review and finish in Collaborate.
 */
export function parseJsonObjectWithRecovery(text: string): Record<string, unknown> | null {
  const trimmed = text.trim()
  if (!trimmed) return null

  try {
    const direct = JSON.parse(trimmed)
    if (isJsonObject(direct)) return direct
  } catch {
    // Fall through to recovery.
  }

  // Read fields first: this keeps a string that was cut off mid-sentence,
  // which closing the last complete structure would discard.
  const loose = parseLooseJsonObject(trimmed)
  const salvaged = salvageTruncatedJson(trimmed)
  if (isJsonObject(loose) && isJsonObject(salvaged)) return { ...salvaged, ...loose }
  if (loose) return loose
  if (isJsonObject(salvaged)) return salvaged

  const repaired = escapeControlCharactersInStrings(trimmed)
  if (repaired !== trimmed) {
    try {
      const direct = JSON.parse(repaired)
      if (isJsonObject(direct)) return direct
    } catch {
      // Fall through to the loose scanner on the repaired text.
    }
    const repairedLoose = parseLooseJsonObject(repaired)
    const repairedSalvaged = salvageTruncatedJson(repaired)
    if (isJsonObject(repairedLoose) && isJsonObject(repairedSalvaged)) {
      return { ...repairedSalvaged, ...repairedLoose }
    }
    if (repairedLoose) return repairedLoose
    if (isJsonObject(repairedSalvaged)) return repairedSalvaged
  }

  return null
}

/**
 * Parse JSON, recovering a response that was cut off mid-generation.
 *
 * A token-limit truncation is not a schema problem: every complete property
 * before the cut is usable. Try the strict parse first, then salvage the
 * complete prefix and close the open structures.
 */
export function parseJsonWithRecovery(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch (error) {
    const salvaged = salvageTruncatedJson(text)
    if (salvaged !== null) return salvaged
    throw error
  }
}

/**
 * Attempt to repair common JSON formatting errors
 * 
 * Fixes:
 * - Missing commas between properties
 * - Trailing commas before closing braces
 * - Unquoted property names
 * - Single quotes instead of double quotes
 * - Control characters and invalid escapes
 * 
 * @param json - Malformed JSON string
 * @returns Repaired JSON string or null if repair impossible
 */
function repairJson(json: string): string | null {
  try {
    let repaired = json

    // Fix control characters
    repaired = repaired.replace(/[\x00-\x1F\x7F]/g, "")

    // Fix single quotes to double quotes (but not within strings)
    repaired = repaired.replace(/'/g, '"')

    // Fix missing commas between properties (}"property" or }"\nproperty")
    repaired = repaired.replace(/"\s*\n\s*"/g, '",\n"')
    repaired = repaired.replace(/}(\s*)"([^"]+)":/g, '},\n"$2":')
    repaired = repaired.replace(/](\s*)"([^"]+)":/g, '],\n"$2":')

    // Fix missing commas between array elements
    repaired = repaired.replace(/}(\s*){/g, '},\n{')
    repaired = repaired.replace(/](\s*)\[/g, '],\n[')

    // Remove trailing commas before closing braces/brackets
    repaired = repaired.replace(/,(\s*[}\]])/g, "$1")

    // Fix common typos in boolean/null values
    repaired = repaired.replace(/:\s*True\b/gi, ": true")
    repaired = repaired.replace(/:\s*False\b/gi, ": false")
    repaired = repaired.replace(/:\s*None\b/gi, ": null")

    // Remove comments (// and /* */)
    repaired = repaired.replace(/\/\/.*$/gm, "")
    repaired = repaired.replace(/\/\*[\s\S]*?\*\//g, "")

    return repaired
  } catch (error) {
    return null
  }
}

/**
 * Parse JSON with Zod schema validation and intelligent defaults
 * 
 * If parsing fails, constructs a minimal valid object using schema defaults.
 * 
 * @param text - Raw AI response text
 * @param schema - Zod schema for validation
 * @param context - Context for logging
 * @returns Validated object that matches schema
 */
export function parseAndValidate<T>(
  text: string,
  schema: any,
  context: string
): T {
  // Try to parse the JSON
  const parsed = parseAIJson(text, context)

  if (!parsed) {
    logger.error(`[${context}] Could not extract JSON`, "Using defaults", {})
    // Return a minimal valid object based on schema defaults
    return schema.parse({})
  }

  // Try to validate with schema
  try {
    return schema.parse(parsed) as T
  } catch (error) {
    logger.warn(`[${context}] Schema validation failed, attempting partial parse`, "Schema validation failed", {
      error: error instanceof Error ? error.message : String(error),
    })

    // Try to salvage what we can by merging with defaults
    try {
      const defaults = schema.parse({})
      const merged = { ...defaults, ...parsed }
      return schema.parse(merged) as T
    } catch (error) {
      logger.error(`[${context}] Partial parse failed, using full defaults`, "Partial parse failed", {
        error: error instanceof Error ? error.message : String(error),
      })
      return schema.parse({}) as T
    }
  }
}

/**
 * Extract and validate specific fields from AI response
 * 
 * Used when AI returns extra commentary around the JSON.
 * 
 * @param text - Raw AI response
 * @param requiredFields - Array of required field names
 * @returns Object containing only the required fields
 */
export function extractFields(
  text: string,
  requiredFields: string[]
): Record<string, any> {
  const parsed = parseAIJson(text, "FieldExtraction")

  if (!parsed || typeof parsed !== "object") {
    return {}
  }

  const extracted: Record<string, any> = {}

  for (const field of requiredFields) {
    if (field in parsed) {
      extracted[field] = parsed[field]
    }
  }

  return extracted
}

/**
 * Check if text contains valid JSON
 * 
 * @param text - Text to check
 * @returns true if valid JSON found
 */
export function hasValidJson(text: string): boolean {
  return parseAIJson(text, "ValidationCheck") !== null
}

/**
 * Pretty format JSON for debugging
 * 
 * @param obj - Object to format
 * @returns Pretty-printed JSON string
 */
export function prettyJson(obj: any): string {
  try {
    return JSON.stringify(obj, null, 2)
  } catch (error) {
    return String(obj)
  }
}
