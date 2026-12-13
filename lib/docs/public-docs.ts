export type PublicDocGroup = "Founder guides" | "Engineering notes"

export type PublicDoc = {
  /** URL path after /docs, e.g. "analytics" or "implementation/atai-product-analytics". */
  slug: string
  /** Markdown file under docs/. */
  file: string
  title: string
  shortTitle: string
  eyebrow: string
  description: string
  group: PublicDocGroup
  updated: string
  /** Engineering notes stay visible in the docs hub but out of search. */
  noindex?: boolean
  notice?: {
    text: string
    href: string
    label: string
  }
}

/**
 * The allowlist of markdown files that are public documentation.
 *
 * A file under docs/ is not public just because it exists. Audits, history,
 * implementation reports and runbooks stay internal. Add a guide here only
 * when it is written for a founder or customer, then add its route and a
 * sitemap entry if it should be indexed.
 */
export const PUBLIC_DOCS: PublicDoc[] = [
  {
    slug: "onboarding",
    file: "ONBOARDING_GUIDE.md",
    title: "New user onboarding guide",
    shortTitle: "Onboarding",
    eyebrow: "Documentation · Getting started",
    description:
      "A complete, plain-language guide to starting, planning, building, publishing, running and growing a business on Atai.",
    group: "Founder guides",
    updated: "2026-12-12",
  },
  {
    slug: "runtime-api",
    file: "RUNTIME_API_SDK_KEYS.md",
    title: "Runtime API, SDK & API keys",
    shortTitle: "Runtime API & SDK",
    eyebrow: "Documentation · Developers",
    description:
      "The unified capability API, the @atai-group/sdk, key types, safe key handling, endpoints and limits.",
    group: "Founder guides",
    updated: "2026-12-12",
  },
  {
    slug: "database-manager",
    file: "DATABASE_MANAGER.md",
    title: "Database Manager handbook",
    shortTitle: "Database Manager",
    eyebrow: "Documentation · Your app",
    description:
      "Model tables and records, choose field types, add relations and use the REST API behind the Database Manager — in plain language.",
    group: "Founder guides",
    updated: "2026-12-12",
  },
  {
    slug: "growth-marketing",
    file: "GROWTH_MARKETING_PLAYBOOK.md",
    title: "Growth & marketing playbook",
    shortTitle: "Growth & marketing",
    eyebrow: "Documentation · Growth",
    description:
      "The growth overview, Studio, social publishing, SEO audit, ads and campaigns, market research, referrals and feature gating.",
    group: "Founder guides",
    updated: "2026-12-12",
  },
  {
    slug: "analytics",
    file: "PRODUCT_ANALYTICS_GUIDE.md",
    title: "Product analytics guide",
    shortTitle: "Product analytics",
    eyebrow: "Documentation · Analytics",
    description:
      "At a glance, traffic and sources, audience and paths, engagement detail, what the numbers mean and how the snippet and SDK report events.",
    group: "Founder guides",
    updated: "2026-12-12",
  },
  {
    slug: "blog-writing",
    file: "BLOG_WRITING_PLAYBOOK.md",
    title: "The Atai Blog Writing Playbook",
    shortTitle: "Blog writing",
    eyebrow: "Documentation · Blog Studio",
    description:
      "A practical guide to the article format that renders well on the Atai blog, reads well for people, and gives search engines and AI assistants the structure they need.",
    group: "Founder guides",
    updated: "2026-12-12",
  },
  {
    slug: "troubleshooting",
    file: "TROUBLESHOOTING_USER.md",
    title: "Troubleshooting & error reference",
    shortTitle: "Troubleshooting",
    eyebrow: "Documentation · Help",
    description:
      "A symptom-to-cause-to-fix reference for the common problems founders meet in Atai.",
    group: "Founder guides",
    updated: "2026-12-12",
  },
  {
    slug: "implementation/atai-product-analytics",
    file: "implementation/atai-product-analytics.md",
    title: "Product analytics — implementation note",
    shortTitle: "Analytics implementation",
    eyebrow: "Documentation · Engineering note",
    description:
      "The engineering detail behind product analytics: the snippet, collector, event model, SDK and verification. The founder-facing guide is /docs/analytics.",
    group: "Engineering notes",
    updated: "2026-12-12",
    noindex: true,
    notice: {
      text: "This is the engineering implementation note. For the founder-facing explanation with screenshots, read the Product analytics guide.",
      href: "/docs/analytics",
      label: "Read the founder guide",
    },
  },
]

export function publicDocBySlug(slug: string): PublicDoc | undefined {
  return PUBLIC_DOCS.find((doc) => doc.slug === slug)
}

export function publicDocHref(doc: PublicDoc): string {
  return `/docs/${doc.slug}`
}
