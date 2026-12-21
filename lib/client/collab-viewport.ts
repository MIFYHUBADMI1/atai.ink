/**
 * Decide whether the Collaborate shell should be pinned to the visual
 * viewport instead of `100dvh`.
 *
 * Only an on-screen keyboard justifies a shorter shell. iOS keeps the layout
 * viewport at full height when the keyboard opens, so the shell has to follow
 * `visualViewport`; but a transient visual-viewport change (PageDown/PageUp,
 * browser chrome, a screenshot tool, a keyboard that closed without a final
 * resize event) must never leave the workspace half-height.
 *
 * Returns the pixel height to apply, or null to fall back to `100dvh`.
 */
export const KEYBOARD_SHRINK_THRESHOLD_PX = 80

const NON_TEXT_INPUT_TYPES = new Set([
  "button",
  "checkbox",
  "color",
  "file",
  "hidden",
  "image",
  "radio",
  "range",
  "reset",
  "submit",
])

export function isTextEntryElement(element: {
  tagName?: string
  isContentEditable?: boolean
  type?: string
} | null): boolean {
  if (!element) return false
  if (element.isContentEditable) return true
  const tag = element.tagName?.toUpperCase()
  if (tag === "TEXTAREA") return true
  if (tag !== "INPUT") return false
  const type = (element.type || "text").toLowerCase()
  return !NON_TEXT_INPUT_TYPES.has(type)
}

export function collabViewportHeight(input: {
  visualHeight: number
  visualWidth: number
  layoutHeight: number
  layoutWidth: number
  textEntryFocused: boolean
}): number | null {
  // Pinch zoom shrinks the visual viewport without shrinking the layout, and
  // the layout has already been reflowed for it — dvh is the honest height.
  if (input.visualWidth < input.layoutWidth - 1) return null
  // No focused text field means no keyboard to make room for.
  if (!input.textEntryFocused) return null
  if (input.layoutHeight - input.visualHeight < KEYBOARD_SHRINK_THRESHOLD_PX) return null
  return Math.max(0, Math.floor(input.visualHeight) - 1)
}
