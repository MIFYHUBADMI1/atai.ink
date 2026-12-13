import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { PublicDocPage } from "@/components/docs/public-doc-page"
import { publicDocBySlug } from "@/lib/docs/public-docs"
import { readPublicDoc } from "@/lib/docs/read-public-doc"
import { SITE_URL } from "@/lib/env"

export const dynamic = "force-static"

const doc = publicDocBySlug("blog-writing")

export const metadata: Metadata = {
  title: `${doc?.title ?? "Blog writing playbook"} | Atai Documentation`,
  description: doc?.description,
  alternates: { canonical: "/docs/blog-writing" },
  robots: { index: true, follow: true },
  openGraph: {
    type: "article",
    locale: "en_US",
    url: `${SITE_URL}/docs/blog-writing`,
    siteName: "Atai",
    title: doc?.title ?? "The Atai Blog Writing Playbook",
    description: doc?.description,
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: "Atai blog writing playbook" }],
  },
  twitter: {
    card: "summary_large_image",
    title: doc?.title ?? "The Atai Blog Writing Playbook",
    description: doc?.description,
    images: ["/og-image.png"],
  },
}

export default function BlogWritingDocPage() {
  if (!doc) notFound()
  return <PublicDocPage doc={doc} markdown={readPublicDoc(doc)} />
}
