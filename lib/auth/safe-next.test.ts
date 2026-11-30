import { describe, expect, it } from "vitest"
import { safeNextPath } from "./safe-next"

describe("safeNextPath", () => {
  it("keeps a normal same-origin path with query and hash", () => {
    expect(safeNextPath("/project/p1?tab=build#top", "/dashboard")).toBe("/project/p1?tab=build#top")
  })

  it.each([
    ["absolute URL", "https://evil.example/"],
    ["protocol-relative URL", "//evil.example/"],
    ["newline before a protocol-relative URL", "/\n//evil.example/"],
    ["tab before a protocol-relative URL", "/\t//evil.example/"],
    ["backslash before a protocol-relative URL", "/\\evil.example/"],
    ["internal API path", "/api/me"],
    ["internal Next asset path", "/_next/static/chunk.js"],
    ["encoded dot-segments that normalise to a protocol-relative path", "/%2e%2e//evil.example/"],
  ])("rejects %s", (_label, value) => {
    expect(safeNextPath(value, "/dashboard")).toBe("/dashboard")
  })

  it("rejects empty and non-path values", () => {
    expect(safeNextPath("", "/dashboard")).toBe("/dashboard")
    expect(safeNextPath(null, "/dashboard")).toBe("/dashboard")
    expect(safeNextPath("dashboard", "/dashboard")).toBe("/dashboard")
  })
})
