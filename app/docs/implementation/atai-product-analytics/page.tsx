import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { PublicDocPage } from "@/components/docs/public-doc-page"
import { publicDocBySlug } from "@/lib/docs/public-docs"
import { readPublicDoc } from "@/lib/docs/read-public-doc"
import { SITE_URL } from "@/lib/env"

export const dynamic = "force-static"

const doc = publicDocBySlug("implementation/atai-product-analytics")

export const metadata: Metadata = {
  title: `${doc?.title ?? "Product analytics implementation note"} | Atai Documentation`,
  description: doc?.description,
  alternates: { canonical: "/docs/implementation/atai-product-analytics" },
  robots: { index: false, follow: true },
  openGraph: {
    type: "article",
    locale: "en_US",
    url: `${SITE_URL}/docs/implementation/atai-product-analytics`,
    siteName: "Atai",
    title: doc?.title ?? "Product analytics — implementation note",
    description: doc?.description,
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: "Atai product analytics implementation note" }],
  },
  twitter: {
    card: "summary_large_image",
    title: doc?.title ?? "Product analytics — implementation note",
    description: doc?.description,
    images: ["/og-image.png"],
  },
}

export default function AnalyticsImplementationDocPage() {
  if (!doc) notFound()
  return <PublicDocPage doc={doc} markdown={readPublicDoc(doc)} />
}
