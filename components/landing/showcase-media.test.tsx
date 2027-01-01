import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { normaliseLandingShowcase } from "@/lib/landing/showcase"
import { LandingShowcaseProvider, ShowcaseToggle } from "./showcase-media"
import { ProductShot } from "./product-shot"

const VIDEO = "https://cdn.example.com/atai-demo.mp4"

function render(showcase: ReturnType<typeof normaliseLandingShowcase>) {
  return renderToStaticMarkup(
    createElement(
      LandingShowcaseProvider,
      { showcase },
      createElement(ShowcaseToggle),
      createElement(ProductShot, {
        slot: "hero-primary",
        src: "/landing-images/atai-project-workspace.png",
        alt: "Atai workspace",
        width: 1536,
        height: 1024,
      }),
    ),
  )
}

const withVideo = normaliseLandingShowcase({
  defaultMode: "images",
  items: [{ sectionSlot: "hero-primary", videoUrl: VIDEO, isActive: true }],
})

describe("landing showcase media", () => {
  it("shows the screenshot and no switch when no video is configured", () => {
    const html = render(normaliseLandingShowcase(null))
    expect(html).not.toContain("<video")
    expect(html).not.toContain("Demo videos")
    expect(html).toContain("atai-project-workspace.png")
  })

  it("offers the switch when a video exists, and opens on images by default", () => {
    const html = render(withVideo)
    expect(html).toContain("Demo videos")
    expect(html).toContain('aria-pressed="true"')
    expect(html).not.toContain("<video")
  })

  it("renders the video in place of the screenshot when videos is the default", () => {
    const html = render({ ...withVideo, defaultMode: "videos" })
    expect(html).toContain("<video")
    expect(html).toContain(VIDEO)
    expect(html).toContain('aria-label="Atai workspace"')
  })
})

describe("landing showcase YouTube media", () => {
  const youTube = normaliseLandingShowcase({
    defaultMode: "videos",
    items: [{ sectionSlot: "hero-primary", videoUrl: "https://youtu.be/dQw4w9WgXcQ", isActive: true }],
  })

  it("embeds a YouTube link instead of a video element", () => {
    const html = render(youTube)
    expect(html).toContain("<iframe")
    expect(html).toContain("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?")
    expect(html).toContain('title="Atai workspace"')
    expect(html).not.toContain("<video")
  })
})
