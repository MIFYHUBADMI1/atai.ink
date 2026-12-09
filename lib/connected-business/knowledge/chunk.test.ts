import { describe, expect, it } from "vitest"

import { chunkKnowledgeText } from "./chunk"
import { cleanKnowledgeText, snippetFor, tokenizeKnowledgeText } from "./text"

describe("knowledge chunking", () => {
  it("splits a long document into bounded, overlapping chunks", () => {
    const sentence = "Customers keep asking whether the starter plan includes the analytics dashboard."
    const text = Array.from({ length: 40 }, (_, index) => `${sentence} Section ${index}.`).join(" ")
    const chunks = chunkKnowledgeText(text, { maxChars: 220, overlap: 50 })
    expect(chunks.length).toBeGreaterThan(3)
    for (const chunk of chunks) expect(chunk.length).toBeLessThanOrEqual(270)
    expect(chunks.join(" ")).toContain("Section 39")
  })

  it("keeps a short source in one chunk and drops an empty one", () => {
    expect(chunkKnowledgeText("A short but real business note.")).toHaveLength(1)
    expect(chunkKnowledgeText("   \n\n ")).toEqual([])
  })

  it("caps the number of chunks per document", () => {
    const text = Array.from({ length: 200 }, (_, index) => `Sentence number ${index} has enough words to matter.`).join(" ")
    expect(chunkKnowledgeText(text, { maxChars: 200, maxChunks: 4 })).toHaveLength(4)
  })

  it("cleans markup and keeps readable text", () => {
    const cleaned = cleanKnowledgeText("<h1>Pricing</h1><script>alert(1)</script><p>Starts at &amp; 20 credits.</p>")
    expect(cleaned).toBe("Pricing Starts at & 20 credits.")
  })

  it("builds a citation snippet around a query term", () => {
    const text = `${"Intro. ".repeat(30)} The refund policy is thirty days. ${"Outro. ".repeat(30)}`
    const snippet = snippetFor(text, "refund policy", 120)
    expect(snippet).toContain("refund policy")
    expect(snippet.length).toBeLessThanOrEqual(122)
  })

  it("tokenizes meaningful words and drops stop words", () => {
    expect(tokenizeKnowledgeText("The SEO audit found missing titles")).toEqual(["seo", "audit", "found", "missing", "titles"])
  })
})
