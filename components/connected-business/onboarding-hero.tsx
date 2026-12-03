import { Rocket } from "lucide-react"

/**
 * The "Getting started" hero.
 *
 * The page title and the progress summary share one card so the right-hand
 * side of the header carries a number instead of whitespace, and the bar sits
 * in a quiet strip along the bottom edge. Values come straight from the
 * roadmap, so the count and the percentage can never disagree.
 */
export function OnboardingHero({ completed, total }: { completed: number; total: number }) {
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0

  return (
    <section className="overflow-hidden rounded-2xl border border-border/90 bg-card shadow-[0_1px_3px_rgba(0,0,0,0.03),0_8px_24px_-12px_rgba(15,23,42,0.06)]">
      <div className="flex flex-col gap-6 p-6 sm:p-8 lg:flex-row lg:items-start lg:justify-between lg:gap-10">
        <div className="min-w-0 max-w-2xl">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-primary ring-1 ring-inset ring-primary/15">
            <Rocket className="size-3" aria-hidden />
            Getting started
          </span>
          <h1 className="mt-3 break-words text-2xl font-semibold tracking-tight text-balance text-foreground sm:text-[28px]">
            Onboard your application or business
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
            A guided path that takes Atai from connected to genuinely useful — install analytics, audit the site, then
            choose how to grow. Your progress is saved as you go.
          </p>
        </div>

        <div className="flex shrink-0 flex-col gap-1.5 lg:items-end lg:text-right">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Your progress</p>
          <div className="flex items-center gap-2.5">
            <span className="text-2xl font-bold tracking-tight text-foreground tabular-nums">{percent}%</span>
            <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground tabular-nums">
              {completed} of {total} steps complete
            </span>
          </div>
        </div>
      </div>

      <div className="border-t border-border/60 bg-muted/40 px-6 py-4 sm:px-8">
        <div
          className="h-2 w-full overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Onboarding progress"
        >
          <div
            className="h-full rounded-full bg-gradient-to-r from-primary to-primary/70 transition-all duration-500 ease-out"
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>
    </section>
  )
}
