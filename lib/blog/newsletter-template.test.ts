import { describe, expect, it } from "vitest"

/**
 * The announcement email that goes to a subscriber.
 *
 * The email carries admin-authored text, so the only safe assumption is that
 * it may contain markup — it must never be able to carry executable markup
 * into a mail client.
 */

import {
  buildAnnouncementEmail,
  buildAnnouncementSubject,
  buildPersonalizedAnnouncementSubject,
  escapeHtml,
  humanizeCategory,
  nameFromEmail,
} from "@/lib/blog/newsletter-template"

const input = {
  title: "How to validate a business idea",
  excerpt: "Validate before you build.",
  metaDescription: "A practical guide to validating a business idea before you build the product.",
  url: "https://atai.ink/blog/validate-a-business-idea",
  unsubscribeUrl: "https://atai.ink/api/blog/newsletter/unsubscribe?id=sub-1",
  category: "business-building",
  readingMinutes: 4,
  recipientName: "Ada",
  featuredImageUrl: "https://atai.ink/images/validate.jpg",
  featuredImageAlt: "A founder validating an idea",
}

describe("buildAnnouncementSubject", () => {
  it("names the publication and the article for campaign history", () => {
    expect(buildAnnouncementSubject("A guide")).toBe("New on Atai Insights: A guide")
  })

  it("never produces an empty subject", () => {
    expect(buildAnnouncementSubject("   ")).toBe("New on Atai Insights: A new guide")
  })
})

describe("buildPersonalizedAnnouncementSubject", () => {
  it("opens with the reader's name", () => {
    expect(buildPersonalizedAnnouncementSubject("Ada", "A guide")).toBe("Good news, Ada: A guide")
  })

  it("shortens a long title", () => {
    const subject = buildPersonalizedAnnouncementSubject("Ada", "x".repeat(200))
    expect(subject.length).toBeLessThan(120)
    expect(subject).toContain("…")
  })
})

describe("nameFromEmail", () => {
  it("turns the local part into a friendly name", () => {
    expect(nameFromEmail("john.doe@example.com")).toBe("John")
    expect(nameFromEmail("ada_lovelace+founder@example.com")).toBe("Ada")
  })

  it("falls back to Reader when there is nothing to use", () => {
    expect(nameFromEmail("")).toBe("Reader")
    expect(nameFromEmail(undefined)).toBe("Reader")
  })
})

describe("humanizeCategory", () => {
  it("turns a slug into a label", () => {
    expect(humanizeCategory("business-building")).toBe("Business Building")
    expect(humanizeCategory("ai_technology")).toBe("AI Technology")
  })

  it("falls back to Atai", () => {
    expect(humanizeCategory("")).toBe("Atai")
  })
})

describe("buildAnnouncementEmail", () => {
  it("greets the reader by name and announces the category and title", () => {
    const email = buildAnnouncementEmail(input)

    expect(email.subject).toBe("Good news, Ada: How to validate a business idea")
    expect(email.html).toContain("Good news, Ada!")
    expect(email.html).toContain("Business Building")
    expect(email.html).toContain("How to validate a business idea")
    expect(email.text).toContain("Good news, Ada!")
    expect(email.text).toContain("a new Business Building article")
  })

  it("sends the real featured image and links it to the article", () => {
    const email = buildAnnouncementEmail(input)

    expect(email.html).toContain('src="https://atai.ink/images/validate.jpg"')
    expect(email.html).toContain('alt="A founder validating an idea"')
    expect(email.html).toMatch(
      /<a href="https:\/\/atai\.ink\/blog\/validate-a-business-idea"[^>]*><img src="https:\/\/atai\.ink\/images\/validate\.jpg"/,
    )
    expect(email.text).toContain("Featured image: A founder validating an idea")
  })

  it("puts the meta description under the image and the CTA below it", () => {
    const email = buildAnnouncementEmail(input)
    const imageAt = email.html.indexOf("validate.jpg")
    const metaAt = email.html.indexOf("A practical guide to validating a business idea")
    const ctaAt = email.html.indexOf("Read More")

    expect(imageAt).toBeGreaterThan(-1)
    expect(metaAt).toBeGreaterThan(imageAt)
    expect(ctaAt).toBeGreaterThan(metaAt)
  })

  it("includes the raw article URL below the button as a fallback", () => {
    const email = buildAnnouncementEmail(input)

    expect(email.html).toContain("If the button does not work")
    expect(email.html).toContain("https://atai.ink/blog/validate-a-business-idea")
    expect(email.text).toContain("Read More: https://atai.ink/blog/validate-a-business-idea")
  })

  it("promotes Atai and links the homepage, terms, privacy and unsubscribe", () => {
    const email = buildAnnouncementEmail(input)

    expect(email.html).toContain("Build a business, not just a website.")
    expect(email.html).toContain("millions, even billions")
    expect(email.html).toContain("Visit Atai.ink")
    expect(email.html).toContain("Terms of Service")
    expect(email.html).toContain("Privacy Policy")
    expect(email.html).toContain("Unsubscribe from Atai Insights")
    expect(email.html).toContain("https://atai.ink/api/blog/newsletter/unsubscribe?id=sub-1")
    expect(email.text).toContain("Terms of Service:")
    expect(email.text).toContain("Privacy Policy:")
  })

  it("never sends a placeholder when the article has no image", () => {
    const email = buildAnnouncementEmail({ ...input, featuredImageUrl: undefined })

    expect(email.html).not.toContain("<img")
    expect(email.html).not.toContain("{{")
    expect(email.text).not.toContain("Featured image:")
  })

  it("derives a greeting when the subscriber only has an email", () => {
    const email = buildAnnouncementEmail({
      ...input,
      recipientName: undefined,
      recipientEmail: "reader@example.com",
    })

    expect(email.html).toContain("Good news, Reader!")
    expect(email.subject).toBe("Good news, Reader: How to validate a business idea")
  })

  it("escapes markup in the name, title, meta description and alt text", () => {
    const email = buildAnnouncementEmail({
      ...input,
      recipientName: "</script><script>alert(1)</script>",
      title: "</script><script>alert(1)</script>",
      metaDescription: "<img src=x onerror=alert(1)>",
      featuredImageAlt: '"><script>alert(1)</script>',
    })

    expect(email.html).not.toContain("<script>alert(1)</script>")
    expect(email.html).not.toContain("<img src=x")
    expect(email.html).toContain("&lt;script&gt;")
  })

  it("drops a link that is not http(s)", () => {
    const email = buildAnnouncementEmail({ ...input, url: "javascript:alert(1)" })

    expect(email.html).not.toContain("javascript:alert(1)")
    expect(email.html).not.toContain("Read More")
  })

  it("always offers a way out", () => {
    const email = buildAnnouncementEmail(input)

    expect(email.html).toMatch(/Unsubscribe from Atai Insights/)
    expect(email.text).toMatch(/you subscribed to Atai Insights/)
  })

  it("uses the shared email-safe shell", () => {
    const email = buildAnnouncementEmail(input)

    expect(email.html).toContain("<!DOCTYPE html>")
    expect(email.html).toContain('role="presentation"')
    expect(email.html).toContain('bgcolor="#f4f4f5"')
    expect(email.html).toContain("prefers-color-scheme: dark")
    expect(email.html).not.toContain("linear-gradient")
    expect(email.html).not.toContain("backdrop-filter")
    expect(email.html).not.toContain("@keyframes")
  })
})

describe("escapeHtml", () => {
  it("escapes the characters that break out of markup", () => {
    expect(escapeHtml(`<a href="x">&'`)).toBe("&lt;a href=&quot;x&quot;&gt;&amp;&#39;")
  })
})
