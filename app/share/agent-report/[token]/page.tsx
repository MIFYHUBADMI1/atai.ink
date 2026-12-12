import type { Metadata } from "next"
import Link from "next/link"
import { Bot } from "lucide-react"

import { AgentReportView } from "@/components/agents/agent-report"
import { buttonVariants } from "@/components/ui/button"
import { AGENT_KIND_LABELS } from "@/lib/agents/labels"
import { resolveReportShare } from "@/lib/agents/shares"
import { formatTimestamp } from "@/lib/client/format"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Agent report - Atai",
  description: "A read-only report shared from Atai.",
  robots: { index: false, follow: false },
}

export default async function SharedAgentReportPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const shared = await resolveReportShare(token).catch(() => null)

  if (!shared) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-background px-4 py-10">
        <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-center">
          <span className="mx-auto flex size-11 items-center justify-center rounded-xl bg-muted text-muted-foreground">
            <Bot className="size-5" aria-hidden />
          </span>
          <h1 className="mt-4 text-lg font-semibold tracking-tight">This link is no longer available</h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            The report was unshared, the link expired, or it never existed. Ask the person who sent it for a new
            link.
          </p>
          <Link href="/" className={`${buttonVariants({ variant: "outline", size: "sm" })} mt-5`}>
            Go to Atai
          </Link>
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-dvh bg-background px-4 py-8 sm:px-6 sm:py-12">
      <div className="mx-auto w-full max-w-3xl">
        <header className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-5">
          <div className="min-w-0">
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Shared report</p>
            <h1 className="mt-1 truncate text-2xl font-semibold tracking-tight">{shared.agentName}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {AGENT_KIND_LABELS[shared.kind]} agent · {shared.projectName} ·{" "}
              {formatTimestamp(shared.report.generatedAt)}
            </p>
          </div>
          <span className="rounded-full border border-border bg-card px-3 py-1 text-[11px] text-muted-foreground">
            Read-only
          </span>
        </header>

        <div className="mt-6 rounded-2xl border border-border bg-card p-4 sm:p-6">
          <AgentReportView report={shared.report} />
        </div>

        <footer className="mt-6 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
          <p>
            Shared from Atai. This link is read-only and expires {formatTimestamp(shared.expiresAt)}.
          </p>
          <Link href="/" className="font-medium text-primary hover:underline">
            Atai
          </Link>
        </footer>
      </div>
    </main>
  )
}
