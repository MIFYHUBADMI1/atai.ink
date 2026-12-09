import Link from "next/link"
import {
  ArrowRight,
  CheckCircle2,
  Clock3,
  Compass,
  Hammer,
  LockKeyhole,
  Rocket,
  Sparkles,
  TrendingUp,
  type LucideIcon,
} from "lucide-react"

import { buttonVariants } from "@/components/ui/button"
import { LESSON_STAGE_META, type LessonStage } from "@/lib/lessons/types"
import {
  playbookHref,
  type FounderPlaybook,
} from "@/lib/playbooks/catalog"
import { cn } from "@/lib/utils"

const STAGE_ICON: Record<LessonStage, LucideIcon> = {
  planning: Compass,
  building: Hammer,
  live: Rocket,
  growing: TrendingUp,
}

function StageLink({ playbook, active }: { playbook: FounderPlaybook; active: boolean }) {
  const Icon = STAGE_ICON[playbook.stage]
  return (
    <Link
      href={playbookHref(playbook.stage)}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group flex min-w-0 flex-col gap-2 rounded-2xl border p-4 transition-colors",
        active
          ? "border-primary/40 bg-primary/5 shadow-sm"
          : "border-border/70 bg-card hover:border-primary/25 hover:bg-primary/[0.03]",
      )}
    >
      <span
        className={cn(
          "grid size-8 place-items-center rounded-lg",
          active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
        )}
      >
        <Icon className="size-4" aria-hidden />
      </span>
      <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
        {LESSON_STAGE_META[playbook.stage].label}
      </span>
      <span className="text-sm font-semibold leading-5 text-foreground">{playbook.title}</span>
      <span className="line-clamp-2 text-xs leading-5 text-muted-foreground">{playbook.summary}</span>
    </Link>
  )
}

function LockedPanel({
  playbook,
  signedIn,
  reason,
}: {
  playbook: FounderPlaybook
  signedIn: boolean
  reason?: string
}) {
  return (
    <section className="rounded-2xl border border-border/70 bg-muted/25 p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-background text-primary ring-1 ring-border">
          <LockKeyhole className="size-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">
            {signedIn ? "Full playbooks are part of Growth" : "Sign in to use the full playbook"}
          </p>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">
            {reason ??
              (signedIn
                ? `Growth adds all four stage playbooks, the operating steps, the checklist and a tailored co-founder prompt. This ${LESSON_STAGE_META[playbook.stage].label.toLowerCase()} preview shows the outcome and what the playbook is for.`
                : `The preview shows the outcome and when to use this ${LESSON_STAGE_META[playbook.stage].label.toLowerCase()} playbook. Sign in to see the full library and your plan.`)}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {signedIn ? (
              <Link href="/settings/billing" className={buttonVariants({ size: "sm" })}>
                See plans
              </Link>
            ) : (
              <Link href="/login?next=%2Fplaybooks" className={buttonVariants({ size: "sm" })}>
                Sign in
              </Link>
            )}
            <Link href="/lessons" className={buttonVariants({ size: "sm", variant: "outline" })}>
              Browse lessons
            </Link>
          </div>
          <p className="mt-4 text-[11px] leading-5 text-muted-foreground">
            Inside: {playbook.steps.length} operating steps and a {playbook.checklist.length}-point checklist.
          </p>
        </div>
      </div>
    </section>
  )
}

export function PlaybookLibrary({
  playbooks,
  selected,
  full,
  signedIn,
  reason,
}: {
  playbooks: readonly FounderPlaybook[]
  selected: FounderPlaybook
  full: boolean
  signedIn: boolean
  reason?: string
}) {
  const Icon = STAGE_ICON[selected.stage]
  return (
    <div className="flex flex-col gap-6">
      <nav aria-label="Playbook stages" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {playbooks.map((playbook) => (
          <StageLink key={playbook.stage} playbook={playbook} active={playbook.stage === selected.stage} />
        ))}
      </nav>

      <article className="overflow-hidden rounded-3xl border border-border/70 bg-card">
        <header className="border-b border-border/70 bg-gradient-to-br from-primary/[0.07] via-background to-background p-5 sm:p-7">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.16em] text-primary">
              <Icon className="size-3.5" aria-hidden />
              {LESSON_STAGE_META[selected.stage].label} playbook
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-background px-2.5 py-1 text-[11px] text-muted-foreground">
              <Clock3 className="size-3.5" aria-hidden />
              {selected.estimatedMinutes} min
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-background px-2.5 py-1 text-[11px] text-muted-foreground">
              {selected.steps.length} steps
            </span>
          </div>
          <h2 className="mt-4 max-w-2xl text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
            {selected.title}
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">{selected.summary}</p>
        </header>

        <div className="grid gap-6 p-5 sm:p-7 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="flex min-w-0 flex-col gap-6">
            <section>
              <h3 className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                What you leave with
              </h3>
              <p className="mt-2 flex items-start gap-2 text-sm leading-6 text-foreground">
                <Sparkles className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                {selected.outcome}
              </p>
            </section>

            {full ? (
              <section>
                <h3 className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                  The sequence
                </h3>
                <ol className="mt-3 flex flex-col gap-3">
                  {selected.steps.map((step, index) => (
                    <li key={step.id} className="flex gap-3 rounded-2xl border border-border/60 bg-background/60 p-4">
                      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary/10 font-mono text-[11px] font-semibold text-primary">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-foreground">{step.title}</p>
                        <p className="mt-1 text-sm leading-6 text-muted-foreground">{step.detail}</p>
                        {step.href ? (
                          <Link
                            href={step.href}
                            className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                          >
                            {step.linkLabel ?? "Open"}
                            <ArrowRight className="size-3" aria-hidden />
                          </Link>
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ol>
              </section>
            ) : (
              <LockedPanel playbook={selected} signedIn={signedIn} reason={reason} />
            )}
          </div>

          <aside className="flex min-w-0 flex-col gap-5">
            <section className="rounded-2xl border border-border/70 bg-muted/25 p-4">
              <h3 className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                When to use it
              </h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{selected.whenToUse}</p>
            </section>

            {full ? (
              <>
                <section className="rounded-2xl border border-border/70 bg-background p-4">
                  <h3 className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                    Done looks like
                  </h3>
                  <ul className="mt-3 flex flex-col gap-2.5">
                    {selected.checklist.map((item) => (
                      <li key={item} className="flex items-start gap-2 text-xs leading-5 text-muted-foreground">
                        <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
                        {item}
                      </li>
                    ))}
                  </ul>
                </section>
                <Link
                  href={`/cofounder?prompt=${encodeURIComponent(selected.cofounderPrompt)}`}
                  className={buttonVariants({ className: "w-full" })}
                >
                  Ask the co-founder to tailor it
                  <ArrowRight className="size-4" aria-hidden />
                </Link>
              </>
            ) : (
              <section className="rounded-2xl border border-dashed border-border bg-muted/15 p-4">
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                  Included from Growth
                </p>
                <p className="mt-2 text-xs leading-5 text-muted-foreground">
                  The full library gives you the sequence, the checklist and a co-founder prompt for every stage.
                </p>
              </section>
            )}
          </aside>
        </div>
      </article>
    </div>
  )
}
