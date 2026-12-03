import type { Metadata } from "next"
import Link from "next/link"

import { SiteFooter } from "@/components/site-footer"
import { SiteHeader } from "@/components/site-header"
import { SITE_URL } from "@/lib/env"

export const metadata: Metadata = {
  title: "Advertising Terms & Data Policy | Atai",
  description:
    "What data Atai uses to tailor an advertising campaign, who can see it, what it never uses, and the terms of the service.",
  alternates: { canonical: "/advertising-terms" },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: `${SITE_URL}/advertising-terms`,
    siteName: "Atai",
    title: "Advertising Terms & Data Policy | Atai",
    description:
      "What data Atai uses to tailor an advertising campaign, who can see it, what it never uses, and the terms of the service.",
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: "Atai Advertising Terms & Data Policy" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Advertising Terms & Data Policy | Atai",
    description:
      "What data Atai uses to tailor an advertising campaign, who can see it, what it never uses, and the terms of the service.",
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: "Atai Advertising Terms & Data Policy" }],
  },
}

const structuredData = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  name: "Atai Advertising Terms & Data Policy",
  description:
    "How Atai uses business context to tailor an advertising campaign, what it never uses, and the terms of the advertising service.",
  url: `${SITE_URL}/advertising-terms`,
  isPartOf: { "@type": "WebSite", name: "Atai", url: SITE_URL },
}

const TOC = [
  ["about", "About this policy"],
  ["applies", "Who this applies to"],
  ["submission", "What you give us"],
  ["context", "Business context we may use"],
  ["never", "What Atai never uses"],
  ["use", "How Atai uses it"],
  ["access", "Who can see it"],
  ["retention", "Retention and deletion"],
  ["choices", "Your choices and rights"],
  ["terms", "Campaign terms"],
  ["contact", "Contact"],
] as const

export default function AdvertisingTermsPage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
      <SiteHeader />
      <main className="min-h-svh bg-background text-foreground">
        <div className="mx-auto max-w-3xl px-6 py-16 lg:px-10">
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-primary">Advertising Terms & Data Policy</p>
          <h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-5xl">
            Advertising terms and how we use your data
          </h1>
          <p className="mt-6 text-lg leading-8 text-muted-foreground">
            This page explains what Atai reads to tailor an advertising campaign, who can see it, what it never
            uses, and the terms that apply when you request or buy a campaign. It sits alongside the{" "}
            <Link href="/privacy" className="text-primary hover:underline">
              Privacy Policy
            </Link>{" "}
            and the{" "}
            <Link href="/terms" className="text-primary hover:underline">
              Terms of Service
            </Link>
            .
          </p>

          <nav aria-label="On this page" className="mt-10 rounded-2xl border border-border bg-card p-5">
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">On this page</p>
            <ol className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
              {TOC.map(([id, label], index) => (
                <li key={id}>
                  <a href={`#${id}`} className="text-muted-foreground hover:text-foreground">
                    {index + 1}. {label}
                  </a>
                </li>
              ))}
            </ol>
          </nav>

          <div className="mt-12 space-y-10 text-base leading-7 text-muted-foreground">
            <section id="about">
              <h2 className="mb-3 text-xl font-semibold text-foreground">1. About this policy</h2>
              <p>
                Atai&apos;s advertising service is run by people, not automated publishing tools. To prepare a
                campaign, Atai&apos;s team needs to understand the business it is advertising. This page says
                exactly what it reads, why, who sees it, and what it never touches.
              </p>
              <p className="mt-3">
                Where this page and the main Privacy Policy or Terms of Service differ, the main documents
                control. This page adds advertising-specific detail; it does not replace them.
              </p>
            </section>

            <section id="applies">
              <h2 className="mb-3 text-xl font-semibold text-foreground">2. Who this applies to</h2>
              <p>It applies to every advertising request or purchase made through Atai, including:</p>
              <ul className="mt-3 list-disc list-inside space-y-1">
                <li>a request submitted from a project workspace;</li>
                <li>a package bought from a connected-business workspace.</li>
              </ul>
              <p className="mt-3">
                In both cases the request belongs to the account that submitted or paid for it, and the business
                it advertises is the subject of the campaign.
              </p>
            </section>

            <section id="submission">
              <h2 className="mb-3 text-xl font-semibold text-foreground">3. What you give us</h2>
              <p>When you request or buy a campaign, you give Atai:</p>
              <ul className="mt-3 list-disc list-inside space-y-1">
                <li>the business name and live URL;</li>
                <li>a description, industry, target audience and main product;</li>
                <li>your goals and the pitch you want people to see;</li>
                <li>preferences such as channels, duration, budget note and instructions;</li>
                <li>any assets you attach, such as a logo or screenshots;</li>
                <li>the confirmations you tick before submitting.</li>
              </ul>
              <p className="mt-3">
                You confirm that the URL is correct, the information is accurate, and you own or are authorised
                to use every asset you attach.
              </p>
            </section>

            <section id="context">
              <h2 className="mb-3 text-xl font-semibold text-foreground">4. Business context Atai may use</h2>
              <p>To tailor the campaign, Atai&apos;s team may read:</p>
              <ul className="mt-3 list-disc list-inside space-y-1">
                <li>your business profile and description;</li>
                <li>the website read Atai captured when you connected the business;</li>
                <li>the assessment built from that read;</li>
                <li>analytics aggregates for the site — sessions, page views, channels, conversions and revenue;</li>
                <li>the latest SEO audit;</li>
                <li>growth packages you bought and blog posts you submitted;</li>
                <li>previous campaign requests for the same business or project;</li>
                <li>member names, emails and roles on the business;</li>
                <li>your name and email as the founder;</li>
                <li>your other projects on the same account.</li>
              </ul>
              <p className="mt-3">
                Analytics are aggregates. Atai does not use individual visitor records, and it does not receive
                the identity of the people who visited your site.
              </p>
            </section>

            <section id="never">
              <h2 className="mb-3 text-xl font-semibold text-foreground">5. What Atai never uses</h2>
              <p>The advertising dossier never includes:</p>
              <ul className="mt-3 list-disc list-inside space-y-1">
                <li>passwords or authentication secrets;</li>
                <li>API keys, runtime keys or domain-verification tokens;</li>
                <li>payment card details;</li>
                <li>end-visitor identifiers or personal data;</li>
                <li>private repository contents.</li>
              </ul>
            </section>

            <section id="use">
              <h2 className="mb-3 text-xl font-semibold text-foreground">6. How Atai uses it</h2>
              <p>
                Atai uses the context above to write the creative, choose the audience and channels, prepare the
                quotation, run the campaign manually, and report what happened. It is not used to train a
                public model, sold, or published as your data.
              </p>
            </section>

            <section id="access">
              <h2 className="mb-3 text-xl font-semibold text-foreground">7. Who can see it</h2>
              <p>
                Atai&apos;s advertising team and authorised administrators can see the request and the business
                context attached to it. It is not sold, not published, and not shared with another founder.
              </p>
            </section>

            <section id="retention">
              <h2 className="mb-3 text-xl font-semibold text-foreground">8. Retention and deletion</h2>
              <p>
                Atai keeps the request, the campaign record and the context needed to run and report it while
                those records are needed. Deleting your account or business follows the rules in the Privacy
                Policy; billing, refund and audit records are retained where the law or accounting requires it.
              </p>
            </section>

            <section id="choices">
              <h2 className="mb-3 text-xl font-semibold text-foreground">9. Your choices and rights</h2>
              <p>
                You can correct your submission, ask Atai to change or stop a campaign, and ask what is held
                about you. Contact{" "}
                <a href="mailto:support@atai.ink" className="text-primary hover:underline">
                  support@atai.ink
                </a>
                . The rights in the Privacy Policy still apply.
              </p>
            </section>

            <section id="terms">
              <h2 className="mb-3 text-xl font-semibold text-foreground">10. Campaign terms</h2>
              <ul className="mt-3 list-disc list-inside space-y-1">
                <li>Campaigns are executed manually by Atai&apos;s team. Nothing is published automatically.</li>
                <li>
                  Impression and reach figures are estimates, not guarantees. Atai does not promise a
                  particular result, ranking or return.
                </li>
                <li>
                  You approve the quotation and pay in Atai Credits before work starts. The package price shown
                  on the purchase screen is the price the quotation uses.
                </li>
                <li>
                  Refunds follow the{" "}
                  <Link href="/refund-policy" className="text-primary hover:underline">
                    Refund Policy
                  </Link>
                  .
                </li>
                <li>
                  You confirm you own or are authorised to use every asset you attach, and that the campaign
                  does not promote prohibited or unlawful content.
                </li>
                <li>Third-party advertising platforms&apos; own terms apply to the placements they run.</li>
                <li>Atai keeps the campaign history so you and Atai can see what was run.</li>
              </ul>
            </section>

            <section id="contact">
              <h2 className="mb-3 text-xl font-semibold text-foreground">11. Contact</h2>
              <p>
                Questions about this policy or a campaign? Email{" "}
                <a href="mailto:support@atai.ink" className="text-primary hover:underline">
                  support@atai.ink
                </a>
                .
              </p>
              <p className="mt-3">
                See also the{" "}
                <Link href="/privacy" className="text-primary hover:underline">
                  Privacy Policy
                </Link>
                , the{" "}
                <Link href="/terms" className="text-primary hover:underline">
                  Terms of Service
                </Link>{" "}
                and the{" "}
                <Link href="/refund-policy" className="text-primary hover:underline">
                  Refund Policy
                </Link>
                .
              </p>
            </section>
          </div>
        </div>

        <SiteFooter
          activePage="/advertising-terms"
          links={[
            { href: "/", label: "Home" },
            { href: "/pricing", label: "Pricing" },
            { href: "/privacy", label: "Privacy" },
            { href: "/terms", label: "Terms" },
            { href: "/refund-policy", label: "Refunds" },
          ]}
        />
      </main>
    </>
  )
}
