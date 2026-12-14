import { describe, it, expect, vi } from "vitest"

vi.mock("@/lib/logging/logger", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

import {
  extractJsonObject,
  isCompleteJsonObject,
  parseJsonObjectWithRecovery,
  parseJsonWithRecovery,
  parseLooseJsonObject,
  salvageTruncatedJson,
} from "./json-parser"

describe("salvageTruncatedJson", () => {
  it("recovers complete array elements from a response cut mid-object", () => {
    const truncated = '{"missingFeatures": [{"description": "Admin Dashboard", "severity": "critical"}, {"description": "User Man'
    const salvaged = salvageTruncatedJson(truncated) as any
    expect(salvaged).not.toBeNull()
    expect(salvaged.missingFeatures).toEqual([{ description: "Admin Dashboard", severity: "critical" }])
  })

  it("recovers complete entries when cut mid-string", () => {
    const truncated = '{"securityConcerns": [{"description": "No auth"}], "uxGaps": [{"description": "Missing loading s'
    const salvaged = salvageTruncatedJson(truncated) as any
    expect(salvaged).not.toBeNull()
    expect(salvaged.securityConcerns).toHaveLength(1)
    expect(salvaged.uxGaps ?? []).toHaveLength(0)
  })

  it("ignores braces and brackets inside strings", () => {
    const truncated = '{"notes": ["a } b", "[c", '
    const salvaged = salvageTruncatedJson(truncated) as any
    expect(salvaged).not.toBeNull()
    expect(salvaged.notes).toEqual(["a } b", "[c"])
  })

  it("returns null when nothing usable precedes the cut", () => {
    expect(salvageTruncatedJson('{"missingFeatures": [{"descri')).toBeNull()
  })

  it("returns null for text that is already complete JSON (caller's own parse wins)", () => {
    expect(salvageTruncatedJson('{"a": 1}')).toBeNull()
  })

  it("returns null when there is no object at all", () => {
    expect(salvageTruncatedJson("no json here")).toBeNull()
  })
})

describe("parseJsonWithRecovery", () => {
  it("recovers a plan whose reply was cut off after a complete property", () => {
    const truncated =
      '{"title":"SkillHire","applicationType":"web_app","description":"A local service app","purpose":"Book vetted pros","adminConsole":"Owner-only console",'
    const parsed = parseJsonWithRecovery(truncated) as Record<string, unknown>

    expect(parsed.title).toBe("SkillHire")
    expect(parsed.adminConsole).toBe("Owner-only console")
  })

  it("still throws when the text is not JSON and cannot be salvaged", () => {
    expect(() => parseJsonWithRecovery("not json")).toThrow()
  })
})

describe("extractJsonObject", () => {
  it("does not stop at a closing brace inside a string", () => {
    const text = 'Here is the plan: {"title":"Use { and } in copy","description":"still here"} done'
    expect(extractJsonObject(text)).toBe('{"title":"Use { and } in copy","description":"still here"}')
  })

  it("keeps the whole object when the reply is cut off", () => {
    const text = '{"title":"SkillHire","description":"cut'
    expect(extractJsonObject(text)).toBe('{"title":"SkillHire","description":"cut')
  })
})

describe("parseJsonObjectWithRecovery", () => {
  it("keeps complete top-level fields when a raw newline breaks one long string", () => {
    const raw = '{"title":"SkillHire","description":"Line one\nLine two","adminConsole":"Owner-only console"}'
    const parsed = parseJsonObjectWithRecovery(raw)

    expect(parsed).toMatchObject({
      title: "SkillHire",
      description: "Line one\nLine two",
      adminConsole: "Owner-only console",
    })
    expect(isCompleteJsonObject(raw)).toBe(false)
  })

  it("keeps the fields before a cut-off string", () => {
    const parsed = parseJsonObjectWithRecovery(
      '{"title":"SkillHire","applicationType":"web_app","description":"A local service app","adminConsole":"Operators use /dashboard for their',
    )

    expect(parsed).toMatchObject({
      title: "SkillHire",
      applicationType: "web_app",
      description: "A local service app",
    })
  })

  it("does not let one malformed nested value discard the earlier fields", () => {
    const parsed = parseLooseJsonObject(
      '{"title":"SkillHire","targetUsers":["owner",], "purpose":"Book vetted pros"}',
    )

    expect(parsed).toMatchObject({ title: "SkillHire", purpose: "Book vetted pros" })
  })
})
