import type { Metadata } from "next"
import { SITE_URL } from "@/lib/env"
import { DocsContent } from "@/components/docs-content"
import { getPublicBillingConfig } from "@/lib/billing/public-config"

const DOC_SECTIONS = [
  ["getting-started", "Getting Started"],
  ["demo", "Demo Accounts"],
  ["how-it-works", "How It Works"],
  ["pipeline-modes", "Atai Standard & Pro"],
  ["website-mode", "Website Mode"],
  ["idea-mode", "Idea Mode"],
  ["connect-business", "Connect an Existing Business"],
  ["collaborate", "Collaborate & Refine Plan"],
  ["cofounder", "Your AI Co-founder"],
  ["understanding", "Understanding & Planning"],
  ["editing-your-plan", "Editing Your Plan"],
  ["building", "Building Your Application"],
  ["coding-agents", "Coding Agents"],
  ["autonomous-agents", "Autonomous Agents"],
  ["database-manager", "Database Manager"],
  ["workspace", "Working With Your App"],
  ["publishing", "Publishing & Domains"],
  ["growth", "Growth, Studio & Analytics"],
  ["credits", "Credits & Billing"],
  ["appearance", "Themes & Appearance"],
  ["account", "Account & Settings"],
  ["github", "GitHub Integration"],
  ["tours", "Guided Tours"],
  ["faq", "Frequently Asked Questions"],
] as const

export const metadata: Metadata = {
  title: "Atai Documentation | Guides, Tutorials & Help",
  description:
    "Complete guide to Atai. Learn how to turn websites and ideas into working applications, connect a business you already run, create in Studio, publish to 15 social networks, work with your AI co-founder, coding agents and autonomous agents, publish to custom domains, grow with analytics, and get the most out of every feature.",
  keywords: [
    "Atai documentation",
    "how to use Atai",
    "AI business platform guide",
    "idea mode",
    "website mode",
    "GitHub mode",
    "connect existing business",
    "AI co-founder",
    "coding agents",
    "autonomous agents",
    "scheduled agent reports",
    "guided tours",
    "publish a website",
    "custom domains",
    "AI credits and billing",
    "Content Studio",
    "social publishing",
    "schedule social posts",
  ],
  alternates: { canonical: "/docs", types: { "text/plain": [{ url: "/llms.txt" }] } },
  robots: { index: true, follow: true },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: `${SITE_URL}/docs`,
    siteName: "Atai",
    title: "Atai Documentation | Guides, Tutorials & Help",
    description:
      "Complete guide to Atai. Learn how to turn websites and ideas into working applications.",
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: "Atai Documentation" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Atai Documentation | Guides, Tutorials & Help",
    description: "Complete guide to Atai — tutorials, guides, and help.",
    images: ["/og-image.png"],
  },
}

const jsonLd = [
  {
    "@context": "https://schema.org",
    "@type": "TechArticle",
    headline: "Atai Documentation",
    name: "Atai Documentation",
    description:
      "Complete guide to Atai: how to turn an idea or website into a working application, connect a business you already run, create and publish in Studio, plan with AI co-founders and teams, build, publish to a custom domain, manage credits, and operate and grow a business.",
    url: `${SITE_URL}/docs`,
    mainEntityOfPage: { "@type": "WebPage", "@id": `${SITE_URL}/docs` },
    author: { "@type": "Organization", name: "Atai", url: SITE_URL },
    publisher: { "@type": "Organization", name: "Atai", url: SITE_URL },
    inLanguage: "en",
    isAccessibleForFree: true,
    articleSection: "Product documentation",
    about: [
      { "@type": "Thing", name: "Starting an online business with AI" },
      { "@type": "Thing", name: "Building a website or application" },
      { "@type": "Thing", name: "Connecting a business that already runs" },
      { "@type": "Thing", name: "Working with an AI co-founder and coding agents" },
      { "@type": "Thing", name: "Autonomous agents that read a business on a schedule" },
      { "@type": "Thing", name: "Publishing and custom domains" },
      { "@type": "Thing", name: "Growing with analytics and guided tours" },
    ],
    hasPart: DOC_SECTIONS.map(([id, name]) => ({
      "@type": "TechArticle",
      name,
      url: `${SITE_URL}/docs#${id}`,
    })),
  },
  {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "Documentation", item: `${SITE_URL}/docs` },
    ],
  },
]

export const dynamic = "force-dynamic"

export default async function DocsPage() {
  const billing = await getPublicBillingConfig()
  return (
    <main data-atai-tour="docs-hub" className="min-h-screen bg-background text-foreground">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <DocsContent billing={billing} />
    </main>
  )
}
