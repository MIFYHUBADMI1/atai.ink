import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { LoadingButton } from "./loading-button"

describe("LoadingButton", () => {
  it("shows a spinner, marks itself busy and is disabled while loading", () => {
    const html = renderToStaticMarkup(
      <LoadingButton loading loadingLabel="Saving…">
        Save
      </LoadingButton>,
    )
    expect(html).toContain("animate-spin")
    expect(html).toContain('aria-busy="true"')
    expect(html).toContain('data-loading="true"')
    expect(html).toContain("Saving…")
    expect(html).toContain("invisible")
    expect(html).toContain('disabled=""')
  })

  it("renders its label and stays enabled when idle", () => {
    const html = renderToStaticMarkup(<LoadingButton>Save</LoadingButton>)
    expect(html).toContain("Save")
    expect(html).not.toContain("animate-spin")
    expect(html).not.toContain('disabled=""')
  })
})

import { Button } from "./button"

describe("Button loading", () => {
  it("keeps the label in place, overlays a spinner and disables the control", () => {
    const html = renderToStaticMarkup(<Button loading>Save</Button>)
    expect(html).toContain("Save")
    expect(html).toContain("invisible")
    expect(html).toContain("animate-spin")
    expect(html).toContain('aria-busy="true"')
    expect(html).toContain('disabled=""')
  })
})
