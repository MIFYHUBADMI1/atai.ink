import Link from "next/link"
import { ArrowRight, BarChart3, Bot, PlayCircle, Wallet } from "lucide-react"

import { getCurrentUser } from "@/lib/auth/session"
import { SiteFooter } from "@/components/site-footer"
import { SiteHeader } from "@/components/site-header"
import { buttonVariants } from "@/components/ui/button"

export const dynamic = "force-dynamic"

export const metadata = {
  title: "Explore the Atai demo",
  description: "Explore a real Atai dashboard filled with analytics, agent reports, finance and credits.",
}

const HIGHLIGHTS = [
  { icon: BarChart3, label: "Analytics", detail: "Traffic, funnels, retention and the pages where visits end." },
  { icon: Bot, label: "Agent reports", detail: "Scheduled findings, proposed tasks and the run history behind them." },
  { icon: Wallet, label: "Finance", detail: "Earnings, runtime spend and the credit ledger behind them." },
]

export default async function DemoLandingPage() {
  const viewer = await getCurrentUser().catch(() => null)
  const alreadyInDemo = viewer?.isDemo === true

  return (
    <>
      <SiteHeader />
      <main className="mx-auto flex min-h-[70vh] w-full max-w-4xl flex-col justify-center px-4 py-16 sm:px-6">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Live demo</p>
        <h1 className="mt-3 text-3xl font-black tracking-tight sm:text-4xl">Explore Atai from a real dashboard</h1>
        <p className="mt-4 max-w-2xl text-base leading-7 text-muted-foreground">
          The public demo is a real Atai account with curated rows: a dashboard filled with revenue, analytics, agent
          reports and a credit ledger. The dashboard and the pages in its sidebar are open. A project or
          connected-business workspace opens only with your own account. Changes, builds and purchases are disabled,
          so nothing you do can alter the demo or spend its credits.
        </p>

        <div className="mt-8 grid gap-3 sm:grid-cols-3">
          {HIGHLIGHTS.map(({ icon: Icon, label, detail }) => (
            <div key={label} className="rounded-xl border border-border bg-card p-4">
              <Icon className="size-4 text-muted-foreground" aria-hidden />
              <p className="mt-3 text-sm font-semibold">{label}</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">{detail}</p>
            </div>
          ))}
        </div>

        {viewer ? (
          <p className="mt-6 rounded-lg border border-amber-500/30 bg-amber-500/8 px-4 py-3 text-xs leading-5 text-amber-900 dark:text-amber-100">
            {alreadyInDemo
              ? "You are already in a demo account. Starting again refreshes the curated rows."
              : `You are signed in as ${viewer.email}. Starting the demo switches this browser to the demo account; sign back in afterwards.`}
          </p>
        ) : null}

        <div className="mt-8 flex flex-col gap-2 sm:flex-row">
          <a href="/api/demo/start" className={buttonVariants({ size: "lg" })}>
            <PlayCircle className="size-4" />
            Start the demo
          </a>
          <Link href="/register" className={buttonVariants({ variant: "outline", size: "lg" })}>
            Create your own account
            <ArrowRight className="size-4" />
          </Link>
        </div>

        <p className="mt-6 text-xs text-muted-foreground">
          Read-only. The demo does not open a project or connected-business workspace; create your own account to work
          inside one.
        </p>
      </main>
      <SiteFooter />
    </>
  )
}
