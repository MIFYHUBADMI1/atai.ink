import type { Metadata } from "next"
import fs from "node:fs"
import path from "node:path"
import Link from "next/link"
import { ArrowLeft, ArrowRight, BarChart3 } from "lucide-react"
import { SiteHeader } from "@/components/site-header"
import { SiteFooter } from "@/components/site-footer"
import { MarkdownArticle } from "@/components/resources/markdown-article"
import { markdownHeadings } from "@/lib/resources/media"
import { SITE_URL } from "@/lib/env"

export const dynamic = "force-static"

const GUIDE_PATH = path.join(process.cwd(), "docs", "PRODUCT_ANALYTICS_GUIDE.md")

function loadGuide(): string {
  try {
    const raw = fs.readFileSync(GUIDE_PATH, "utf8")
    return raw.replace(/^# [^\n]*\n+/, "")
  } catch {
    return [
      "# Product analytics guide unavailable",
      "",
      "The guide content could not be loaded. Open Analytics from your business or project workspace.",
    ].join("\n")
  }
}

export const metadata: Metadata = {
  title: "Product analytics guide | Atai Documentation",
  description:
    "See what visitors do in your Atai application: traffic, sources, audience, paths, engagement, conversions and revenue — with annotated screenshots and a plain-language explanation of every view.",
  keywords: [
    "Atai analytics",
    "product analytics",
    "traffic analytics",
    "audience analytics",
    "engagement analytics",
    "visitor analytics",
    "Atai documentation",
  ],
  alternates: { canonical: "/docs/analytics" },
  robots: { index: true, follow: true },
  openGraph: {
    type: "article",
    locale: "en_US",
    url: `${SITE_URL}/docs/analytics`,
    siteName: "Atai",
    title: "Product analytics guide | Atai",
    description:
      "At a glance, traffic and sources, audience and paths, and engagement detail — the four analytics views explained with screenshots.",
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: "Atai product analytics guide" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Product analytics guide | Atai",
    description: "The four Atai analytics views, explained with screenshots.",
    images: ["/og-image.png"],
  },
}

export default function AnalyticsGuidePage() {
  const markdown = loadGuide()
  const sections = markdownHeadings(markdown)
  const canonical = `${SITE_URL}/docs/analytics`

  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "TechArticle",
    mainEntityOfPage: { "@type": "WebPage", "@id": canonical },
    headline: "Product analytics: what your visitors do",
    description:
      "How to read Atai product analytics: At a glance, traffic and sources, audience and paths, engagement detail, and the event model behind them.",
    image: [`${SITE_URL}/landing-images/analytics-at-a-glance.webp`],
    datePublished: "2026-12-12",
    dateModified: "2026-12-12",
    author: { "@type": "Organization", name: "Atai", url: SITE_URL },
    publisher: {
      "@type": "Organization",
      name: "Atai",
      url: SITE_URL,
      logo: { "@type": "ImageObject", url: `${SITE_URL}/og-image.png` },
    },
    about: { "@type": "Thing", name: "Atai product analytics" },
    proficiencyLevel: "Beginner",
  }
  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "Docs", item: `${SITE_URL}/docs` },
      { "@type": "ListItem", position: 3, name: "Product analytics", item: canonical },
    ],
  }

  return (
    <main className="min-h-screen bg-background text-foreground">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify([articleJsonLd, breadcrumbJsonLd]) }}
      />
      <SiteHeader activePage="/docs" />

      <section className="border-b border-border bg-card/40">
        <div className="mx-auto max-w-7xl px-6 py-14 lg:px-10">
          <Link
            href="/docs"
            className="mb-6 inline-flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" />
            Back to docs
          </Link>
          <div className="mb-4 flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary">
              <BarChart3 className="size-5" aria-hidden />
            </span>
            <p className="font-mono text-xs uppercase tracking-[0.2em] text-primary">
              Documentation · Analytics
            </p>
          </div>
          <h1 className="text-balance text-4xl font-semibold tracking-tight sm:text-5xl">
            Product analytics: what your visitors do
          </h1>
          <p className="mt-5 max-w-3xl text-lg leading-8 text-muted-foreground">
            Traffic, sources, audience, paths and engagement in one readable workspace. This guide
            explains each view, what the numbers mean, and how the data gets there — with screenshots
            shared by one of our first users.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <a
              href={`#${sections[0]?.id ?? "at-a-glance"}`}
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
            >
              Start reading <ArrowRight className="size-4" />
            </a>
            <Link
              href="/docs/growth-marketing"
              className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-2.5 text-sm font-medium transition-colors hover:bg-accent"
            >
              Growth playbook
            </Link>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-6 py-12 lg:grid lg:grid-cols-[240px_1fr] lg:gap-12 lg:px-10">
        <aside className="hidden lg:block">
          <nav className="sticky top-24 max-h-[calc(100vh-8rem)] space-y-1 overflow-y-auto pr-2" aria-label="On this page">
            <p className="mb-3 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
              On this page
            </p>
            {sections.map(({ id, text }) => (
              <a
                key={id}
                href={`#${id}`}
                className={`block rounded-md px-2.5 py-1.5 text-xs leading-5 transition-colors ${
                  /^\d+\./.test(text)
                    ? "font-semibold text-foreground hover:bg-accent"
                    : "pl-4 text-muted-foreground hover:bg-accent hover:text-foreground"
                }`}
              >
                {text}
              </a>
            ))}
          </nav>
        </aside>

        <article className="doc-body max-w-3xl min-w-0">
          <MarkdownArticle markdown={markdown} className="doc-body" />
        </article>
      </div>

      <SiteFooter />
    </main>
  )
}
