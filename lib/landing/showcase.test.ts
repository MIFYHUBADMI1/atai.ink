import { describe, expect, it } from "vitest"

import {
  LANDING_SHOWCASE_SLOTS,
  defaultLandingShowcase,
  landingShowcaseMode,
  normaliseLandingShowcase,
  showcaseMediaFor,
  showcaseVideos,
} from "./showcase"

const slot = LANDING_SHOWCASE_SLOTS[0].id

describe("landing showcase", () => {
  it("starts on images with every slot unconfigured", () => {
    const showcase = defaultLandingShowcase()
    expect(showcase.defaultMode).toBe("images")
    expect(showcase.items).toHaveLength(LANDING_SHOWCASE_SLOTS.length)
    expect(showcaseVideos(showcase)).toEqual({})
  })

  it("keeps a usable https video for a known slot", () => {
    const showcase = normaliseLandingShowcase({
      defaultMode: "videos",
      items: [{ sectionSlot: slot, videoUrl: "https://cdn.example.com/demo.mp4", isActive: true }],
    })
    expect(showcaseVideos(showcase)).toEqual({ [slot]: "https://cdn.example.com/demo.mp4" })
    expect(landingShowcaseMode(showcase)).toBe("videos")
  })

  it("refuses a non-https video and drops an unknown slot", () => {
    const showcase = normaliseLandingShowcase({
      defaultMode: "videos",
      items: [
        { sectionSlot: slot, videoUrl: "javascript:alert(1)", isActive: true },
        { sectionSlot: "not-a-slot", videoUrl: "https://cdn.example.com/x.mp4", isActive: true },
      ],
    })
    expect(showcaseVideos(showcase)).toEqual({})
    expect(showcase.items.every((item) => LANDING_SHOWCASE_SLOTS.some((s) => s.id === item.sectionSlot))).toBe(true)
  })

  it("does not open on videos when no active video exists", () => {
    const showcase = normaliseLandingShowcase({
      defaultMode: "videos",
      items: [{ sectionSlot: slot, videoUrl: "https://cdn.example.com/demo.mp4", isActive: false }],
    })
    expect(landingShowcaseMode(showcase)).toBe("images")
  })

  it("treats a stored video as on unless it was explicitly switched off", () => {
    const showcase = normaliseLandingShowcase({
      items: [{ sectionSlot: slot, videoUrl: "https://cdn.example.com/demo.mp4" }],
    })
    expect(showcaseVideos(showcase)).toEqual({ [slot]: "https://cdn.example.com/demo.mp4" })
  })

  it("falls back to the default for a malformed document", () => {
    expect(normaliseLandingShowcase(null)).toEqual(defaultLandingShowcase())
    expect(normaliseLandingShowcase({ items: "nope" })).toEqual(defaultLandingShowcase())
  })

  it("accepts a map keyed by slot id", () => {
    const showcase = normaliseLandingShowcase({
      items: { [slot]: { videoUrl: "https://cdn.example.com/demo.mp4", isActive: true } },
    })
    expect(showcaseVideos(showcase)).toEqual({ [slot]: "https://cdn.example.com/demo.mp4" })
  })
})

describe("showcase media source", () => {
  it("plays a direct video file as itself", () => {
    expect(showcaseMediaFor("https://cdn.example.com/demo.mp4")).toEqual({
      kind: "file",
      src: "https://cdn.example.com/demo.mp4",
    })
  })

  it.each([
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://youtu.be/dQw4w9WgXcQ",
    "https://www.youtube.com/shorts/dQw4w9WgXcQ",
    "https://www.youtube.com/embed/dQw4w9WgXcQ",
  ])("turns %s into a muted looping embed", (url) => {
    const media = showcaseMediaFor(url)
    expect(media.kind).toBe("youtube")
    expect(media.src.startsWith("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?")).toBe(true)
    expect(media.src).toContain("autoplay=1")
    expect(media.src).toContain("mute=1")
    expect(media.src).toContain("loop=1")
    expect(media.src).toContain("playlist=dQw4w9WgXcQ")
    expect(media.poster).toBe("https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg")
  })

  it("keeps a YouTube link that is stored for a slot", () => {
    const showcase = normaliseLandingShowcase({
      items: [{ sectionSlot: slot, videoUrl: "https://youtu.be/dQw4w9WgXcQ", isActive: true }],
    })
    expect(showcaseVideos(showcase)).toEqual({ [slot]: "https://youtu.be/dQw4w9WgXcQ" })
    expect(showcaseMediaFor(showcaseVideos(showcase)[slot]).kind).toBe("youtube")
  })
})
