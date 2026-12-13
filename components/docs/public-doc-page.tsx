import Link from "next/link"
import { ArrowLeft, ArrowRight, BookOpen, Code2, Info } from "lucide-react"

import { SiteHeader } from "@/components/site-header"
import { SiteFooter } from "@/components/site-footer"
import { MarkdownArticle } from "@/components/resources/markdown-article"
import { markdownHeadings } from "@/lib/resources/media"
import { SITE_URL } from "@/lib/env"
import type { PublicDoc } from "@/lib/docs/public-docs"

export function PublicDocPage({ doc, markdown }: { doc: PublicDoc; markdown: string }) {
  const sections = markdownHeadings(markdown)
  const canonical = `${SITE_URL}/docs/${doc.slug}`
  const Icon = doc.group === "Engineering notes" ? Code2 : BookOpen

  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "TechArticle",
    mainEntityOfPage: { "@type": "WebPage", "@id": canonical },
    headline: doc.title,
    description: doc.description,
    dateModified: doc.updated,
    author: { "@type": "Organization", name: "Atai", url: SITE_URL },
    publisher: {
      "@type": "Organization",
      name: "Atai",
      url: SITE_URL,
      logo: { "@type": "ImageObject", url: `${SITE_URL}/og-image.png` },
    },
    about: { "@type": "Thing", name: "Atai documentation" },
    proficiencyLevel: doc.group === "Engineering notes" ? "Expert" : "Beginner",
  }
  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "Docs", item: `${SITE_URL}/docs` },
      { "@type": "ListItem", position: 3, name: doc.shortTitle, item: canonical },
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
              <Icon className="size-5" aria-hidden />
            </span>
            <p className="font-mono text-xs uppercase tracking-[0.2em] text-primary">{doc.eyebrow}</p>
          </div>
          <h1 className="text-balance text-4xl font-semibold tracking-tight sm:text-5xl">{doc.title}</h1>
          <p className="mt-5 max-w-3xl text-lg leading-8 text-muted-foreground">{doc.description}</p>
          <p className="mt-4 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
            Updated {doc.updated}
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <a
              href={`#${sections[0]?.id ?? "overview"}`}
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
            >
              Start reading <ArrowRight className="size-4" />
            </a>
            <Link
              href="/docs"
              className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-2.5 text-sm font-medium transition-colors hover:bg-accent"
            >
              All guides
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
                className="block rounded-md px-2.5 py-1.5 text-xs leading-5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                {text}
              </a>
            ))}
          </nav>
        </aside>

        <article className="doc-body max-w-3xl min-w-0">
          {doc.notice && (
            <div className="mb-8 flex flex-col gap-3 rounded-xl border border-primary/25 bg-primary/5 p-4 sm:flex-row sm:items-start">
              <Info className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
              <div className="min-w-0">
                <p className="text-sm leading-6 text-muted-foreground">{doc.notice.text}</p>
                <Link
                  href={doc.notice.href}
                  className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-primary underline decoration-primary/30 underline-offset-4 hover:decoration-primary"
                >
                  {doc.notice.label} <ArrowRight className="size-3.5" aria-hidden />
                </Link>
              </div>
            </div>
          )}
          <MarkdownArticle markdown={markdown} className="doc-body" />
        </article>
      </div>

      <SiteFooter />
    </main>
  )
}
