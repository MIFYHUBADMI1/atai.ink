import { describe, expect, it } from "vitest"

import {
  collabViewportHeight,
  isTextEntryElement,
  KEYBOARD_SHRINK_THRESHOLD_PX,
} from "./collab-viewport"

describe("isTextEntryElement", () => {
  it("accepts text inputs, textareas and contenteditable", () => {
    expect(isTextEntryElement({ tagName: "TEXTAREA" })).toBe(true)
    expect(isTextEntryElement({ tagName: "INPUT" })).toBe(true)
    expect(isTextEntryElement({ tagName: "INPUT", type: "email" })).toBe(true)
    expect(isTextEntryElement({ tagName: "DIV", isContentEditable: true })).toBe(true)
  })

  it("rejects buttons, non-text inputs and ordinary content", () => {
    expect(isTextEntryElement(null)).toBe(false)
    expect(isTextEntryElement({ tagName: "BUTTON" })).toBe(false)
    expect(isTextEntryElement({ tagName: "INPUT", type: "checkbox" })).toBe(false)
    expect(isTextEntryElement({ tagName: "DIV" })).toBe(false)
  })
})

describe("collabViewportHeight", () => {
  const base = {
    visualHeight: 637,
    visualWidth: 1366,
    layoutHeight: 637,
    layoutWidth: 1366,
    textEntryFocused: false,
  }

  it("falls back to dvh when no text field is focused", () => {
    expect(collabViewportHeight({ ...base, visualHeight: 319 })).toBeNull()
  })

  it("follows the keyboard-shrunk visual viewport", () => {
    expect(collabViewportHeight({ ...base, visualHeight: 319, textEntryFocused: true })).toBe(318)
  })

  it("ignores a shrink smaller than a keyboard", () => {
    expect(
      collabViewportHeight({
        ...base,
        visualHeight: 637 - KEYBOARD_SHRINK_THRESHOLD_PX + 1,
        textEntryFocused: true,
      }),
    ).toBeNull()
  })

  it("ignores pinch zoom", () => {
    expect(
      collabViewportHeight({ ...base, visualWidth: 683, visualHeight: 319, textEntryFocused: true }),
    ).toBeNull()
  })
})
