import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { SeoExportButtonView } from "./seo-export-buttons"

const render = (kind: "brief" | "copy", state: "idle" | "busy" | "done") =>
  renderToStaticMarkup(<SeoExportButtonView kind={kind} state={state} onClick={() => {}} />)

describe("SeoExportButtonView", () => {
  it("shows the idle download affordance with the icon nudge", () => {
    const html = render("brief", "idle")
    expect(html).toContain("Download fix brief")
    expect(html).toContain('data-state="idle"')
    expect(html).toContain("group-hover:translate-y-0.5")
    expect(html).toContain("hover:-translate-y-0.5")
    expect(html).toContain("motion-reduce:transition-none")
    expect(html).not.toContain("shimmer-slide")
  })

  it("shows the generating state with a spinner and a shimmer", () => {
    const html = render("brief", "busy")
    expect(html).toContain("Preparing brief…")
    expect(html).toContain("animate-spin")
    expect(html).toContain("shimmer-slide")
    expect(html).toContain("disabled")
    expect(html).toContain("Working…")
  })

  it("morphs into the downloaded confirmation with a drawn check", () => {
    const html = render("brief", "done")
    expect(html).toContain("Brief downloaded")
    expect(html).toContain('data-state="done"')
    expect(html).toContain("animate-check-stroke")
    expect(html).toContain("emerald")
    expect(html).toContain("Brief downloaded") // aria-live copy
  })

  it("labels the copy button through its three states", () => {
    expect(render("copy", "idle")).toContain("Copy SEO findings")
    expect(render("copy", "busy")).toContain("Copying…")
    const done = render("copy", "done")
    expect(done).toContain("Copied all 5 stages")
    expect(done).toContain("Copied all 5 stages to the clipboard")
    expect(done).toContain("active:scale-[0.97]")
    expect(done).toContain("motion-reduce:transform-none")
  })

  it("announces state changes politely", () => {
    const html = render("copy", "idle")
    expect(html).toContain('role="status"')
    expect(html).toContain('aria-live="polite"')
  })
})
