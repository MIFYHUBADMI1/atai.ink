import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import type { SocialPostView } from "@/lib/types/social"
import { SocialPostList } from "./social-post-list"

function post(overrides: Partial<SocialPostView>): SocialPostView {
  return {
    id: "post_1",
    status: "scheduled",
    title: "Launch",
    caption: "We are live",
    platforms: ["x"],
    mediaUrls: [],
    targets: [{ platform: "x", status: "pending" }],
    creditsCharged: 100,
    refunded: false,
    createdAt: 1,
    updatedAt: 2,
    ...overrides,
  }
}

const noop = async () => undefined

describe("SocialPostList", () => {
  it("shows a draft's Edit and Cancel actions", () => {
    const html = renderToStaticMarkup(
      <SocialPostList posts={[post({ status: "draft", creditsCharged: 0 })]} busy={false} onCancel={noop} onRetry={noop} onEdit={() => undefined} />,
    )
    expect(html).toContain("Draft")
    expect(html).toContain("Edit draft")
    expect(html).toContain("Cancel")
    expect(html).not.toContain("Retry")
  })

  it("offers Retry only for a failed post", () => {
    const failed = renderToStaticMarkup(
      <SocialPostList
        posts={[post({ status: "error", error: "Provider rejected the post" })]}
        busy={false}
        onCancel={noop}
        onRetry={noop}
        onEdit={() => undefined}
      />,
    )
    expect(failed).toContain("Failed")
    expect(failed).toContain("Retry")
    expect(failed).toContain("Provider rejected the post")
    expect(failed).not.toContain("Edit draft")

    const posted = renderToStaticMarkup(
      <SocialPostList posts={[post({ status: "posted" })]} busy={false} onCancel={noop} onRetry={noop} onEdit={() => undefined} />,
    )
    expect(posted).not.toContain("Retry")
    expect(posted).not.toContain("Cancel")
  })

  it("shows a refund and a permalink when the provider published it", () => {
    const html = renderToStaticMarkup(
      <SocialPostList
        posts={[post({ status: "posted", permalink: "https://x.example/post/1", refunded: true })]}
        busy={false}
        onCancel={noop}
        onRetry={noop}
        onEdit={() => undefined}
      />,
    )
    expect(html).toContain("Posted")
    expect(html).toContain("refunded")
    expect(html).toContain("https://x.example/post/1")
  })
})
