import { SITE_URL } from "@/lib/env"
import {
  emailButton,
  emailFooterLink,
  escapeHtml as escapeHtmlValue,
  renderEmailShell,
  safeHttpUrl,
} from "@/lib/email/layout"

export function escapeHtml(value: string): string {
  return escapeHtmlValue(value)
}

interface AnnouncementEmailInput {
  /** Article title. */
  title: string
  /** Short summary. Used as the meta description fallback. */
  excerpt: string
  /** Canonical public URL of the article. */
  url: string
  /** One-click unsubscribe URL for this reader. */
  unsubscribeUrl: string
  /** Editorial category, shown as a label. */
  category?: string
  /** Reading time in minutes. */
  readingMinutes?: number
  /** "Atai Insights" by default. */
  publication?: string
  /** The subscriber's name, used in the greeting. */
  recipientName?: string
  /** Used to derive a friendly name when `recipientName` is absent. */
  recipientEmail?: string
  /** The article's meta description, shown below the featured image. */
  metaDescription?: string
  /** The article's real featured image. Omitted when the article has none. */
  featuredImageUrl?: string
  /** Alt text for the featured image. */
  featuredImageAlt?: string
}

export interface AnnouncementEmail {
  subject: string
  html: string
  text: string
}

const DEFAULT_PUBLICATION = "Atai Insights"

export function buildAnnouncementSubject(title: string, publication = DEFAULT_PUBLICATION): string {
  return `New on ${publication.trim() || DEFAULT_PUBLICATION}: ${title.trim() || "A new guide"}`
}

/** A subject that opens with the reader's name, as the email body does. */
export function buildPersonalizedAnnouncementSubject(name: string, title: string): string {
  const cleanName = displayName(name)
  const cleanTitle = title.trim() || "A new guide"
  const shortTitle = cleanTitle.length > 88 ? `${cleanTitle.slice(0, 85).trimEnd()}…` : cleanTitle
  return `Good news, ${cleanName}: ${shortTitle}`
}

function displayName(value?: string): string {
  const cleaned = (value ?? "").trim().replace(/\s+/g, " ")
  return cleaned ? cleaned.slice(0, 80) : "Reader"
}

/**
 * A friendly first name from an address, so a subscriber who only gave an
 * email still sees a greeting rather than a placeholder.
 */
export function nameFromEmail(email?: string): string {
  const local = (email ?? "").split("@")[0] ?? ""
  const candidate = local
    .split(/[._+-]+/)
    .map((part) => part.replace(/[^a-z0-9]/gi, ""))
    .find((part) => /[a-z]/i.test(part))
  if (!candidate) return "Reader"
  return candidate.charAt(0).toUpperCase() + candidate.slice(1).toLowerCase()
}

export function humanizeCategory(category?: string): string {
  const cleaned = (category ?? "").trim()
  if (!cleaned) return "Atai"
  const acronyms = new Set(["ai", "seo", "saas", "api", "b2b", "b2c"])
  return cleaned
    .split(/[-_]+/)
    .filter(Boolean)
    .map((word) =>
      acronyms.has(word.toLowerCase()) ? word.toUpperCase() : word.charAt(0).toUpperCase() + word.slice(1),
    )
    .join(" ")
}

function imageBlock(articleUrl: string, imageUrl: string, alt: string): string {
  if (!imageUrl) return ""
  const image = `<img src="${escapeHtml(imageUrl)}" alt="${escapeHtml(alt)}" width="536" style="display:block;width:100%;max-width:536px;height:auto;border:1px solid #e4e4e7;border-radius:12px;" />`
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 16px 0;">
    <tr>
      <td style="padding:0;">
        ${articleUrl ? `<a href="${escapeHtml(articleUrl)}" style="display:block;text-decoration:none;">${image}</a>` : image}
      </td>
    </tr>
  </table>`
}

function promotionalBlock(siteUrl: string): string {
  if (!siteUrl) return ""
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 20px 0;">
    <tr>
      <td class="email-box" bgcolor="#eef2ff" style="background-color:#eef2ff;border:1px solid #e0e7ff;border-radius:14px;padding:20px;">
        <p class="email-accent" style="margin:0 0 8px 0;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#4f46e5;">Your next move</p>
        <p class="email-heading" style="margin:0 0 8px 0;font-size:18px;line-height:1.35;font-weight:700;letter-spacing:-0.01em;color:#18181b;">Build a business, not just a website.</p>
        <p class="email-text" style="margin:0 0 10px 0;font-size:14px;line-height:1.7;color:#3f3f46;">Atai gives you an AI team to start, build, run, manage, market, and grow your own online digital business — with the ambition to build millions, even billions, in revenue.</p>
        <p class="email-text" style="margin:0;font-size:14px;line-height:1.7;color:#3f3f46;">New here, or received this by mistake? <a href="${escapeHtml(siteUrl)}" class="email-link" style="color:#4f46e5;font-weight:600;">Visit Atai.ink</a> to see what you can build.</p>
      </td>
    </tr>
  </table>`
}

export function buildAnnouncementEmail(input: AnnouncementEmailInput): AnnouncementEmail {
  const publication = input.publication?.trim() || DEFAULT_PUBLICATION
  const title = input.title.trim() || "A new guide"
  const category = humanizeCategory(input.category)
  const metaDescription = (input.metaDescription ?? input.excerpt ?? "").trim()
  const articleUrl = safeHttpUrl(input.url)
  const unsubscribeUrl = safeHttpUrl(input.unsubscribeUrl)
  const siteUrl = (safeHttpUrl(SITE_URL) || "https://atai.ink").replace(/\/+$/, "")
  const imageUrl = safeHttpUrl(input.featuredImageUrl ?? "")
  const imageAlt = input.featuredImageAlt?.trim() || title
  const greetingName = input.recipientName?.trim()
    ? displayName(input.recipientName)
    : nameFromEmail(input.recipientEmail)

  const subject = buildPersonalizedAnnouncementSubject(greetingName, title)
  const meta = [category, input.readingMinutes ? `${input.readingMinutes} min read` : ""].filter(Boolean).join(" · ")

  const text = [
    `Good news, ${greetingName}!`,
    `We are proud to inform you that a new ${category} article, "${title}", has just been released on Atai. Read on to learn more about the latest ${category} updates we're bringing out especially for you.`,
    imageUrl ? `Featured image: ${imageAlt} — ${imageUrl}` : "",
    metaDescription,
    articleUrl ? `Read More: ${articleUrl}` : "",
    articleUrl,
    "Build a business, not just a website.",
    "Atai gives you an AI team to start, build, run, manage, market, and grow your own online digital business — with the ambition to build millions, even billions, in revenue.",
    `New here, or received this by mistake? Visit ${siteUrl} to see what you can build.`,
    `You are receiving this because you subscribed to ${publication}. New guides, no spam.`,
    `Visit Atai.ink: ${siteUrl}`,
    `Terms of Service: ${siteUrl}/terms`,
    `Privacy Policy: ${siteUrl}/privacy`,
    unsubscribeUrl ? `Unsubscribe from ${publication}: ${unsubscribeUrl}` : "",
  ]
    .filter(Boolean)
    .join("\n\n")

  const intro = `<p class="email-text" style="margin:0 0 18px 0;font-size:15px;line-height:1.7;color:#3f3f46;">We are proud to inform you that a new <strong class="email-strong" style="color:#18181b;font-weight:700;">${escapeHtml(category)}</strong> article, <strong class="email-strong" style="color:#18181b;font-weight:700;">${escapeHtml(title)}</strong>, has just been released on Atai. Read on to learn more about the latest ${escapeHtml(category)} updates we're bringing out especially for you.</p>`

  const summary = metaDescription
    ? `<p class="email-muted" style="margin:0 0 20px 0;font-size:15px;line-height:1.7;color:#52525b;">${escapeHtml(metaDescription)}</p>`
    : ""

  const bodyHtml = [
    meta
      ? `<p class="email-faint" style="margin:0 0 14px 0;font-size:12px;font-weight:600;letter-spacing:0.04em;text-transform:uppercase;color:#71717a;">${escapeHtml(meta)}</p>`
      : "",
    intro,
    imageBlock(articleUrl, imageUrl, imageAlt),
    summary,
    articleUrl ? emailButton(articleUrl, "Read More") : "",
    promotionalBlock(siteUrl),
  ].join("")

  const footerHtml = [
    emailFooterLink(siteUrl, "Visit Atai.ink"),
    emailFooterLink(`${siteUrl}/terms`, "Terms of Service"),
    emailFooterLink(`${siteUrl}/privacy`, "Privacy Policy"),
    unsubscribeUrl ? emailFooterLink(unsubscribeUrl, `Unsubscribe from ${publication}`) : "",
  ].join("")

  const html = renderEmailShell({
    title,
    preheader: `${category}: ${title}`,
    eyebrow: category,
    heading: `Good news, ${greetingName}!`,
    publication: "Atai",
    footerNote: `You are receiving this because you subscribed to ${publication}. New guides, no spam.`,
    bodyHtml,
    footerHtml,
  })

  return { subject, html, text }
}
