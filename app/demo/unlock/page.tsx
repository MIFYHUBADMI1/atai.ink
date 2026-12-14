import Link from "next/link"
import { ArrowRight, BarChart3, Bot, LayoutDashboard, LockKeyhole, Wallet } from "lucide-react"

import { SiteFooter } from "@/components/site-footer"
import { SiteHeader } from "@/components/site-header"
import { buttonVariants } from "@/components/ui/button"
import { safeNextPath } from "@/lib/auth/safe-next"
import { getCurrentUser } from "@/lib/auth/session"

export const dynamic = "force-dynamic"

export const metadata = {
  title: "Open this workspace with your own account",
  description:
    "The public Atai demo shows the dashboard and its sidebar pages. A project or connected-business workspace opens with your own account.",
}

const STILL_OPEN = [
  { href: "/dashboard", label: "Dashboard", detail: "Revenue, visits, agents and the next action.", icon: LayoutDashboard },
  { href: "/analytics", label: "Analytics", detail: "Traffic, funnels, retention and paths.", icon: BarChart3 },
  { href: "/finances", label: "Finances", detail: "Earnings, spend and the credit ledger.", icon: Wallet },
  { href: "/agents", label: "Agents", detail: "Scheduled findings and proposed tasks.", icon: Bot },
]

export default async function DemoUnlockPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>
}) {
  const { next } = await searchParams
  const target = safeNextPath(next, "/dashboard")
  const viewer = await getCurrentUser().catch(() => null)

  return (
    <>
      <SiteHeader />
      <main className="mx-auto flex min-h-[70vh] w-full max-w-3xl flex-col justify-center px-4 py-16 sm:px-6">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Demo boundary</p>
        <h1 className="mt-3 text-3xl font-black tracking-tight sm:text-4xl">This workspace needs your own account</h1>
        <p className="mt-4 max-w-2xl text-base leading-7 text-muted-foreground">
          The public demo shows the dashboard and the pages in its sidebar. A project or connected-business workspace
          holds live account data, so it opens only for the account that owns it.
        </p>

        <div className="mt-8 rounded-2xl border border-border bg-card p-5">
          <div className="flex items-start gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
              <LockKeyhole className="size-4" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold">Create your own account to open this workspace</p>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">
                You will get your own dashboard, credits and a clean workspace. Nothing from the demo is copied into
                your account.
              </p>
              <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                <Link href={`/register?next=${encodeURIComponent(target)}`} className={buttonVariants({ size: "lg" })}>
                  Create your account
                  <ArrowRight className="size-4" />
                </Link>
                <Link
                  href={`/login?next=${encodeURIComponent(target)}`}
                  className={buttonVariants({ variant: "outline", size: "lg" })}
                >
                  Sign in
                </Link>
              </div>
            </div>
          </div>
        </div>

        <p className="mt-8 text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
          Still open in the demo
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {STILL_OPEN.map(({ href, label, detail, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className="flex min-w-0 items-start gap-3 rounded-xl border border-border bg-card p-3 transition-colors hover:bg-accent"
            >
              <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="min-w-0">
                <span className="block text-sm font-semibold">{label}</span>
                <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">{detail}</span>
              </span>
            </Link>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          <Link href="/dashboard" className="font-medium text-primary underline-offset-2 hover:underline">
            Back to the demo dashboard
          </Link>
          {viewer?.isDemo ? <span>You are still signed in to the public demo.</span> : null}
        </div>
      </main>
      <SiteFooter />
    </>
  )
}
