import { describe, expect, it } from "vitest"
import { readTourPreferences, shouldShowTourPrompts } from "./preferences"

describe("tour preferences", () => {
  it("shows prompts when nothing is stored", () => {
    expect(readTourPreferences(undefined)).toEqual({ showPrompts: true })
    expect(readTourPreferences(null)).toEqual({ showPrompts: true })
    expect(readTourPreferences({})).toEqual({ showPrompts: true })
    expect(readTourPreferences({ tourPreferences: {} })).toEqual({ showPrompts: true })
  })

  it("only hides prompts on an explicit false", () => {
    expect(readTourPreferences({ tourPreferences: { showPrompts: false } })).toEqual({ showPrompts: false })
    expect(readTourPreferences({ tourPreferences: { showPrompts: true } })).toEqual({ showPrompts: true })
  })

  it("treats missing launcher data as show", () => {
    expect(shouldShowTourPrompts(undefined)).toBe(true)
    expect(shouldShowTourPrompts(null)).toBe(true)
    expect(shouldShowTourPrompts({ showPrompts: true })).toBe(true)
    expect(shouldShowTourPrompts({ showPrompts: false })).toBe(false)
  })
})
