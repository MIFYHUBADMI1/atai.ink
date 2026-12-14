import Link from "next/link"
import type { ComponentType, ReactNode } from "react"
import { ArrowRight, Check, LockKeyhole, Sparkles } from "lucide-react"

import { buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"

/**
 * The concealment gate.
 *
 * A founder whose plan does not include a capability must not see that
 * surface's real design or data — a banner above the real page (or a blur over
 * it) still leaks the layout and, worse, ships the rows to the browser. This
 * component replaces the page instead: it renders a sealed, deliberately
 * abstract preview (never the real components), what the feature does, where it
 * unlocks on the plan ladder, and one honest way forward.
 *
 * It is presentation only and server-safe (no hooks), so a Server Component can
 * render it without shipping the gated page to the client.
 */

type IconType = ComponentType<{ className?: string }>

export interface PlanLadderEntry {
  name: string
  included: boolean
  current?: boolean
}

export interface LockedFeatureProps {
  /** The capability name, e.g. "Autonomous agents". Used for the eyebrow and copy lookup. */
  feature: string
  /** The plan that first includes it, e.g. "Scale". */
  requiredPlan?: string
  /** The server's denial reason, shown small. Never the headline. */
  reason?: string
  /** Overrides the headline from the copy map / fallback. */
  title?: string
  /** Overrides the selling line from the copy map. */
  description?: string
  /** What the feature unlocks. Defaults to the copy map. */
  unlocks?: string[]
  plans?: PlanLadderEntry[]
  currentPlan?: string | null
  icon?: IconType
  /** A real product mark for the sealed preview, instead of a generic icon. */
  iconSrc?: string
  primaryHref?: string
  primaryLabel?: string
  secondaryHref?: string
  secondaryLabel?: string
  /** Extra line under the CTAs, e.g. "You already have 2 agents; they are kept." */
  note?: ReactNode
  footnote?: string
  /** The cover is the page's main heading on a page, but a section heading inside a dialog. */
  headingLevel?: "h1" | "h2"
  className?: string
}

const PLAN_LADDER = ["Explorer", "Starter", "Premium Starter", "Growth", "Scale", "Enterprise"] as const

const FEATURE_COPY: Record<
  string,
  { title?: string; description: string; unlocks: string[]; requiredPlan?: string }
> = {
  "Autonomous agents": {
    description:
      "Start, Scout, Optimize, Watch and Brief agents read one business on a schedule and write what they found while you are away. You keep every decision.",
    unlocks: [
      "Agents that run on your schedule — no prompt needed",
      "Evidence-backed findings and a ranked next step",
      "Start, Scout, Optimize, Watch and Brief, each with its own job",
      "Read-only by design: they never build, publish or spend",
    ],
    requiredPlan: "Scale",
  },
  "Social publishing": {
    description:
      "Write once, confirm the accounts and time, and let Atai hand the post to bundle.social. Atai never stores a social password or OAuth token.",
    unlocks: [
      "Connect LinkedIn, X, Facebook, Instagram, YouTube, TikTok and more",
      "Compose once and publish to every connected account",
      "Schedule, retry and cancel posts with a clear status",
      "Per-post pricing from your Atai credits",
    ],
    requiredPlan: "Premium Starter",
  },
  Analytics: {
    description:
      "See what visitors actually do: where they land, where they leave, and which paths turn into customers.",
    unlocks: [
      "Visitors, pages, referrers and conversion funnels",
      "Retention cohorts and session timelines",
      "Promotion impact measured against a fixed baseline",
      "Live updates and a raw CSV export",
    ],
    requiredPlan: "Premium Starter",
  },
  "Business finances": {
    description:
      "Revenue, provider cost and net position across every business you run — read-only, and never estimated.",
    unlocks: [
      "Attributed earnings and runtime spend in one place",
      "Provider cost and net position per business",
      "A portfolio roll-up across every business",
      "Reading never charges credits",
    ],
    requiredPlan: "Premium Starter",
  },
  "SEO & visibility": {
    description:
      "A real crawl of your site, scored, with the fixes ranked by impact — and a brief your team can act on.",
    unlocks: [
      "A full technical crawl with a scored report",
      "Ranked fixes, risks and next actions",
      "A downloadable brief for your agent or team",
      "AI-visibility and content opportunities",
    ],
    requiredPlan: "Premium Starter",
  },
  "Marketing Studio": {
    description:
      "Draft on-brand posts, pages and campaigns, refine them with the co-founder, and publish without leaving Atai.",
    unlocks: [
      "On-brand content in your own voice",
      "Refine, vary and publish to social",
      "Every asset saved in one library",
      "Brand settings that keep the work consistent",
    ],
    requiredPlan: "Premium Starter",
  },
  "Ads & Growth": {
    description:
      "Campaigns made by people, not tools — priced in Atai credits and measured against where you started.",
    unlocks: [
      "Human-crafted campaigns for your audience",
      "Packages priced in Atai credits",
      "A promotion window measured against a fixed baseline",
      "Requests tracked from brief to launch",
    ],
    requiredPlan: "Growth",
  },
  "Knowledge base": {
    description:
      "Turn the evidence Atai already holds into cited answers your co-founder can use — and that you can search.",
    unlocks: [
      "Cited answers from your website, assessment and audits",
      "Saved conversations, notes and files in one place",
      "Private by default — only you see your own chats",
      "Search that names the document it came from",
    ],
    requiredPlan: "Scale",
  },
  "Coding agents": {
    description:
      "Hand approved work to Cursor, Lovable or a GitHub agent, and watch it land — without losing control of the repository.",
    unlocks: [
      "Connect Cursor, Lovable or GitHub handoff",
      "Approval-first tasks with opt-in autopilot",
      "Status, retries and refunds handled for you",
      "Every change reviewed before it counts as done",
    ],
    requiredPlan: "Premium Starter",
  },
  "Competition intelligence": {
    description:
      "See how the market positions itself, where the gaps are, and what to say next — grounded in public evidence.",
    unlocks: [
      "The competitive story your plan already holds",
      "Live, source-linked research when you ask for it",
      "Gaps and angles ranked by what the evidence shows",
      "A snapshot you can compare over time",
    ],
    requiredPlan: "Growth",
  },
  "Customer insights": {
    description:
      "Go past page views: who comes back, who is slipping away, and which actions predict a customer.",
    unlocks: [
      "Segments, cohorts and lifecycle drop-off",
      "Rage/dead-click friction and form abandonment",
      "At-risk customer lists and a check-in message",
      "Activation correlation across the people you serve",
    ],
    requiredPlan: "Scale",
  },
}

const DEFAULT_UNLOCKS = [
  "The full workspace, not a preview",
  "Every report, action and setting",
  "Live data for this business",
  "The same experience every higher plan gets",
]

/** Older pages name the same capability differently; keep one source of copy. */
const FEATURE_ALIASES: Record<string, string> = {
  Advertising: "Ads & Growth",
  "The Studio": "Marketing Studio",
  "SEO & conversion": "SEO & visibility",
}

export function featureCopy(feature: string) {
  return FEATURE_COPY[FEATURE_ALIASES[feature] ?? feature]
}

export function hasFeatureCopy(feature: string): boolean {
  return Boolean(featureCopy(feature))
}

/** "Analytics is not included on this plan" → "Analytics". */
export function featureNameFromTitle(title: string): string {
  const direct = title
    .replace(/\s+is not included on (?:this|your current) plan\.?$/i, "")
    .replace(/\s+is part of .*$/i, "")
    .replace(/\s+are not included on (?:this|your current) plan\.?$/i, "")
    .trim()
  if (hasFeatureCopy(direct)) return direct
  // Server reasons are not always written as a title ("Your plan does not
  // include AI Marketing Studio."), so fall back to the capability it names.
  const lower = title.toLowerCase()
  const known = [...Object.keys(FEATURE_COPY), ...Object.keys(FEATURE_ALIASES)]
  return known.find((name) => lower.includes(name.toLowerCase())) ?? direct
}

function ladderFor(requiredPlan: string, currentPlan?: string | null): PlanLadderEntry[] {
  const requiredIndex = PLAN_LADDER.indexOf(requiredPlan as (typeof PLAN_LADDER)[number])
  return PLAN_LADDER.map((name, index) => ({
    name,
    included: requiredIndex >= 0 ? index >= requiredIndex : name === requiredPlan,
    current: currentPlan ? name === currentPlan : false,
  }))
}

function SealedPreview({ icon: Icon = Sparkles, iconSrc }: { icon?: IconType; iconSrc?: string }) {
  return (
    <div
      aria-hidden
      className="relative min-h-[200px] overflow-hidden rounded-xl border border-border/70 bg-gradient-to-br from-primary/15 via-background to-background sm:min-h-[280px] sm:rounded-2xl"
    >
      <div
        className="absolute inset-0 text-primary/25"
        style={{
          backgroundImage:
            "linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)",
          backgroundSize: "26px 26px",
          maskImage: "radial-gradient(ellipse at center, black, transparent 78%)",
          WebkitMaskImage: "radial-gradient(ellipse at center, black, transparent 78%)",
        }}
      />
      {/* A deliberately abstract silhouette — never the real page layout. */}
      <div className="absolute inset-4 space-y-3 opacity-70 blur-[7px] sm:inset-6">
        <div className="h-3 w-2/3 rounded-full bg-foreground/20" />
        <div className="h-3 w-1/2 rounded-full bg-foreground/15" />
        <div className="mt-6 grid grid-cols-3 gap-2">
          <div className="h-14 rounded-lg bg-foreground/10" />
          <div className="h-14 rounded-lg bg-foreground/10" />
          <div className="h-14 rounded-lg bg-foreground/10" />
        </div>
        <div className="h-3 w-3/4 rounded-full bg-foreground/15" />
        <div className="h-3 w-2/5 rounded-full bg-foreground/10" />
      </div>
      <div className="absolute inset-0 bg-background/55 backdrop-blur-md" />
      <div className="absolute inset-0 grid place-items-center">
        <div className="relative flex flex-col items-center gap-3 text-center">
          <span className="absolute -inset-8 rounded-full bg-primary/15 blur-2xl" />
          <span
            className={cn(
              "relative grid place-items-center overflow-hidden rounded-2xl border shadow-xl",
              iconSrc
                ? "size-20 border-transparent bg-transparent"
                : "size-16 border-primary/30 bg-background/85 text-primary",
            )}
          >
            {iconSrc ? (
              // eslint-disable-next-line @next/next/no-img-element -- the product mark is a pre-sized CDN asset
              <img
                src={iconSrc}
                alt=""
                loading="lazy"
                decoding="async"
                className="size-full object-contain drop-shadow-[0_10px_24px_rgba(0,0,0,0.35)]"
              />
            ) : (
              <Icon className="size-7" />
            )}
          </span>
          <span className="relative inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-background/80 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
            <LockKeyhole className="size-3" /> Sealed
          </span>
        </div>
      </div>
      <p className="absolute inset-x-0 bottom-3 text-center font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground/80">
        Preview unlocks with your plan
      </p>
    </div>
  )
}

export function LockedFeaturePage({
  feature,
  requiredPlan,
  reason,
  title,
  description,
  unlocks,
  plans,
  currentPlan,
  icon,
  iconSrc,
  primaryHref = "/settings/billing",
  primaryLabel,
  secondaryHref = "/pricing",
  secondaryLabel = "Compare plans",
  note,
  footnote = "Nothing on this page is loaded until your plan includes it.",
  headingLevel = "h1",
  className,
}: LockedFeatureProps) {
  const copy = featureCopy(feature)
  const resolvedPlan = requiredPlan ?? copy?.requiredPlan ?? "Premium Starter"
  const resolvedTitle = title ?? copy?.title ?? `${feature} is part of ${resolvedPlan}.`
  const resolvedDescription = description ?? copy?.description ?? ""
  const resolvedUnlocks = unlocks ?? copy?.unlocks ?? DEFAULT_UNLOCKS
  const planLadder = plans ?? ladderFor(resolvedPlan, currentPlan)
  const Icon = icon ?? Sparkles
  const Heading = headingLevel

  return (
    <section
      className={cn(
        "relative isolate mx-auto my-4 w-full max-w-5xl overflow-hidden rounded-2xl border border-border/70 bg-card px-4 py-6 sm:my-6 sm:rounded-3xl sm:px-8 sm:py-10",
        className,
      )}
    >
      <div aria-hidden className="pointer-events-none absolute -top-32 -right-24 size-72 rounded-full bg-primary/10 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-40 -left-24 size-80 rounded-full bg-primary/5 blur-3xl" />

      <div className="relative grid items-center gap-6 sm:gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.16em] text-primary">
              <LockKeyhole className="size-3 shrink-0" />
              <span className="break-words">{feature}</span>
            </span>
            <span className="inline-flex max-w-full items-center rounded-full bg-muted px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
              <span className="break-words">{resolvedPlan}</span>
            </span>
          </div>

          <Heading className="mt-4 max-w-2xl break-words text-balance text-2xl font-semibold tracking-tight sm:text-3xl">
            {resolvedTitle}
          </Heading>
          {resolvedDescription ? (
            <p className="mt-3 max-w-xl break-words text-sm leading-6 text-muted-foreground">{resolvedDescription}</p>
          ) : null}

          {resolvedUnlocks.length > 0 ? (
            <ul className="mt-5 grid gap-2.5 sm:grid-cols-2">
              {resolvedUnlocks.map((item) => (
                <li key={item} className="flex items-start gap-2 text-sm leading-6 text-foreground/90">
                  <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
                    <Check className="size-3" aria-hidden />
                  </span>
                  <span className="min-w-0 break-words">{item}</span>
                </li>
              ))}
            </ul>
          ) : null}

          <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <Link
              href={primaryHref}
              className={cn(buttonVariants({ size: "sm" }), "w-full justify-center sm:w-auto")}
            >
              {primaryLabel ?? `Unlock with ${resolvedPlan}`}
              <ArrowRight className="ml-1.5 size-4" aria-hidden />
            </Link>
            <Link
              href={secondaryHref}
              className={cn(buttonVariants({ variant: "outline", size: "sm" }), "w-full justify-center sm:w-auto")}
            >
              {secondaryLabel}
            </Link>
          </div>

          {planLadder.length > 0 ? (
            <div className="mt-6">
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">Where it unlocks</p>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {planLadder.map((plan) => (
                  <span
                    key={plan.name}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium",
                      plan.included
                        ? "border-emerald-300/60 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        : "border-border bg-muted/50 text-muted-foreground",
                      plan.current && "ring-1 ring-primary/40",
                    )}
                  >
                    {plan.included ? <Check className="size-2.5" aria-hidden /> : <LockKeyhole className="size-2.5" aria-hidden />}
                    {plan.name}
                    {plan.current ? <span className="text-muted-foreground">· you</span> : null}
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          {note ? <p className="mt-4 text-xs leading-5 text-muted-foreground">{note}</p> : null}
          {reason ? <p className="mt-3 text-xs leading-5 text-muted-foreground/80">{reason}</p> : null}
          <p className="mt-3 text-xs leading-5 text-muted-foreground/80">{footnote}</p>
        </div>

        <SealedPreview icon={Icon} iconSrc={iconSrc} />
      </div>
    </section>
  )
}

/**
 * The same language for a single section or capability inside an otherwise
 * available page: a sealed card with one line and one way forward.
 */
export function LockedSection({
  feature,
  requiredPlan,
  description,
  icon: Icon = LockKeyhole,
  primaryHref = "/settings/billing",
  primaryLabel,
  className,
}: {
  feature: string
  requiredPlan?: string
  description?: string
  icon?: IconType
  primaryHref?: string
  primaryLabel?: string
  className?: string
}) {
  const copy = featureCopy(feature)
  const resolvedPlan = requiredPlan ?? copy?.requiredPlan ?? "a higher plan"
  return (
    <div
      className={cn(
        "relative isolate overflow-hidden rounded-2xl border border-border/70 bg-gradient-to-br from-primary/10 via-card to-card p-4 sm:p-5",
        className,
      )}
    >
      <div aria-hidden className="pointer-events-none absolute -top-16 -right-12 size-40 rounded-full bg-primary/10 blur-3xl" />
      <div className="relative flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-primary/25 bg-background/80 text-primary">
            <Icon className="size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="break-words font-mono text-[10px] uppercase tracking-[0.16em] text-primary">
              {feature} · {resolvedPlan}
            </p>
            <p className="mt-1 break-words text-sm leading-6 text-muted-foreground">
              {description ?? copy?.description ?? "This part of the workspace opens on a higher plan."}
            </p>
          </div>
        </div>
        <Link
          href={primaryHref}
          className={cn(buttonVariants({ size: "sm" }), "w-full shrink-0 justify-center sm:w-auto")}
        >
          {primaryLabel ?? `Unlock with ${resolvedPlan}`}
          <ArrowRight className="ml-1.5 size-4" aria-hidden />
        </Link>
      </div>
    </div>
  )
}
