import type { Metadata } from "next"
import Link from "next/link"
import { ArrowRight, BookOpen, LockKeyhole, Sparkles } from "lucide-react"

import { AppHeader } from "@/components/app-header"
import { PlaybookLibrary } from "@/components/playbooks/playbook-library"
import { buttonVariants } from "@/components/ui/button"
import { getCurrentUser } from "@/lib/auth/session"
import {
  FOUNDER_PLAYBOOKS,
  isPlaybookStage,
  playbookForStage,
} from "@/lib/playbooks/catalog"
import { playbookAccessForUser } from "@/lib/playbooks/access"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Founder playbooks - Atai",
  description:
    "Stage-specific founder playbooks: planning, building, live and growing. Each one names the outcome, the sequence, the checklist and the next conversation.",
}

export default async function PlaybooksPage({
  searchParams,
}: {
  searchParams: Promise<{ stage?: string }>
}) {
  const user = await getCurrentUser()
  const access = await playbookAccessForUser(user?.id)
  const { stage } = await searchParams
  const selected = playbookForStage(isPlaybookStage(stage) ? stage : "planning")

  return (
    <main className="min-h-svh bg-background text-foreground">
      <AppHeader />
      <div className="mx-auto w-full max-w-6xl px-4 pb-20 pt-10 sm:px-6 lg:px-8">
        <header className="max-w-3xl">
          <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
            <BookOpen className="size-4" /> Founder playbooks
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
            The operating sequence for the stage you are in.
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-7 text-muted-foreground">
            A playbook is not another course. It is the short list of moves that changes the evidence in front of you —
            planning, building, live and growing — with a checklist and a co-founder prompt for each stage.
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/5 px-2.5 py-1 text-[11px] font-medium text-primary">
              <Sparkles className="size-3.5" aria-hidden />
              {access.full ? "Included in your plan" : "Preview"}
            </span>
            <Link href="/lessons" className={buttonVariants({ size: "sm", variant: "outline" })}>
              Browse lessons
              <ArrowRight className="size-3.5" aria-hidden />
            </Link>
            {!access.full && access.signedIn ? (
              <Link href="/settings/billing" className={buttonVariants({ size: "sm", variant: "ghost" })}>
                <LockKeyhole className="size-3.5" aria-hidden />
                See plans
              </Link>
            ) : null}
          </div>
        </header>

        <div className="mt-9">
          <PlaybookLibrary
            playbooks={FOUNDER_PLAYBOOKS}
            selected={selected}
            full={access.full}
            signedIn={access.signedIn}
            {...(access.reason ? { reason: access.reason } : {})}
          />
        </div>
      </div>
    </main>
  )
}
