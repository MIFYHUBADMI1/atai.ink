import { describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

import {
  mergeAssistantMessages,
  nextConversationTitle,
  previewFromMessages,
  titleFromMessage,
} from "./assistant-conversations"

describe("assistant conversation titles", () => {
  it("uses the first question as the title", () => {
    expect(titleFromMessage("Why is /pricing exiting so often?")).toBe("Why is /pricing exiting so often?")
  })

  it("collapses whitespace so a pasted brief is one line", () => {
    expect(titleFromMessage("  Why\n\n is   this\npage slow?  ")).toBe("Why is this page slow?")
  })

  it("truncates a long question with an ellipsis inside the limit", () => {
    const title = titleFromMessage("a".repeat(200))
    expect(title.length).toBeLessThanOrEqual(60)
    expect(title.endsWith("…")).toBe(true)
  })

  it("falls back to a neutral title for an empty message", () => {
    expect(titleFromMessage("   ")).toBe("New chat")
  })
})

describe("assistant conversation previews", () => {
  it("previews the last reply, stripped of markdown noise", () => {
    const preview = previewFromMessages([
      { id: "1", role: "user", content: "What is wrong with /pricing?", at: 1 },
      { id: "2", role: "assistant", content: "## The title is missing\n\nAdd **one** clear title.", at: 2 },
    ])
    expect(preview).toBe("The title is missing Add one clear title.")
  })

  it("is empty when nothing was said", () => {
    expect(previewFromMessages([])).toBe("")
  })
})

describe("mergeAssistantMessages", () => {
  it("skips a message id that is already saved, so a retry cannot duplicate", () => {
    const existing = [{ id: "m1", role: "user" as const, content: "Why?", at: 1 }]
    const merged = mergeAssistantMessages(existing, [
      { id: "m1", role: "user", content: "Why?", at: 1 },
      { id: "m1_reply", role: "assistant", content: "Because.", at: 2 },
    ])
    expect(merged.map((message) => message.id)).toEqual(["m1", "m1_reply"])
  })

  it("never grows past the cap", () => {
    const existing = [{ id: "m1", role: "user" as const, content: "one", at: 1 }]
    const merged = mergeAssistantMessages(
      existing,
      [
        { id: "m2", role: "assistant" as const, content: "two", at: 2 },
        { id: "m3", role: "user" as const, content: "three", at: 3 },
      ],
      2,
    )
    expect(merged).toHaveLength(2)
  })
})

describe("nextConversationTitle", () => {
  it("names a new chat from its first question", () => {
    expect(
      nextConversationTitle("New chat", [{ id: "m1", role: "user", content: "Why is /pricing exiting?", at: 1 }]),
    ).toBe("Why is /pricing exiting?")
  })

  it("keeps a title the founder chose", () => {
    expect(
      nextConversationTitle("Pricing work", [{ id: "m1", role: "user", content: "Why is /pricing exiting?", at: 1 }]),
    ).toBe("Pricing work")
  })
})
