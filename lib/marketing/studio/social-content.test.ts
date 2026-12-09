import { describe, expect, it } from "vitest"

import { socialCaptionForContent, socialMediaUrlsForContent } from "./social-content"

const base = {
  title: "Launch",
  body: "",
  brief: { brief: "A short brief" },
}

describe("Studio social content", () => {
  it("uses the body first, then the brief, then the title", () => {
    expect(socialCaptionForContent({ ...base, body: "Ready to post" })).toBe("Ready to post")
    expect(socialCaptionForContent(base)).toBe("A short brief")
    expect(socialCaptionForContent({ ...base, brief: {} })).toBe("Launch")
  })

  it("does not use a visual prompt as the caption for an image or video", () => {
    const visual = { ...base, kind: "image", body: "A detailed image-generation prompt" }
    expect(socialCaptionForContent(visual)).toBe("A short brief")
    expect(socialCaptionForContent({ ...visual, brief: {} })).toBe("Launch")
  })

  it("includes a generated image only when the server asks for inline media", () => {
    const content = { ...base, media: { kind: "image" as const, dataUrl: "data:image/png;base64,abc" } }
    expect(socialMediaUrlsForContent(content)).toEqual(["data:image/png;base64,abc"])
    expect(socialMediaUrlsForContent(content, { includeDataUrls: false })).toEqual([])
  })

  it("extracts a public video URL from the provider job output", () => {
    const content = {
      ...base,
      media: { kind: "video" as const, providerOutput: { data: { output: "https://cdn.example.com/clip.mp4" } } },
    }
    expect(socialMediaUrlsForContent(content)).toEqual(["https://cdn.example.com/clip.mp4"])
  })

  it("does not send audio to social", () => {
    expect(socialMediaUrlsForContent({ ...base, media: { kind: "audio", dataUrl: "data:audio/mpeg;base64,abc" } })).toEqual([])
  })
})
