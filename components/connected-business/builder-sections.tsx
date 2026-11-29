import Link from "next/link"
import {
  ArrowRight,
  Brain,
  Building2,
  ChevronRight,
  Crown,
  Info,
  Link2,
  Send,
  Sparkles,
  Zap,
} from "lucide-react"

export function BuilderBreadcrumb({
  businessId,
  businessName,
}: {
  businessId: string
  businessName: string
}) {
  return (
    <nav aria-label="Breadcrumb" className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
      <Link href="/projects" className="transition-colors hover:text-primary">
        Business
      </Link>
      <ChevronRight className="size-3.5 shrink-0" aria-hidden />
      <Link
        href={`/business/${businessId}`}
        className="min-w-0 max-w-[16rem] truncate transition-colors hover:text-primary"
      >
        {businessName}
      </Link>
      <ChevronRight className="size-3.5 shrink-0" aria-hidden />
      <span className="font-medium text-foreground">Connect Your Coding Agent</span>
    </nav>
  )
}

const STEPS = [
  {
    number: "01",
    title: "Connect Your Business",
    description: "Link your existing application and verify your domain.",
    icon: Building2,
  },
  {
    number: "02",
    title: "Connect Your Builder",
    description: "Choose and authorize your preferred coding platform.",
    icon: Link2,
  },
  {
    number: "03",
    title: "Let Atai Plan",
    description: "Our AI co-founder analyzes your business and creates implementation plans.",
    icon: Brain,
  },
  {
    number: "04",
    title: "Dispatch & Track",
    description: "Send approved tasks to your coding agent and monitor progress.",
    icon: Send,
  },
] as const

export function HowItWorks() {
  return (
    <section
      id="how-it-works"
      className="scroll-mt-24 rounded-2xl border border-border/80 bg-card p-5 shadow-sm sm:p-6"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/20">
          <Zap className="size-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <h2 className="text-lg font-semibold tracking-tight text-foreground">How It Works</h2>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">
            Get started in just a few simple steps and let Atai handle the rest.
          </p>
        </div>
      </div>

      <ol className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-3">
        {STEPS.map((step, index) => {
          const Icon = step.icon
          return (
            <li key={step.number} className="relative flex min-w-0 gap-3 lg:flex-col lg:gap-2">
              <div className="flex shrink-0 flex-col items-center">
                <span className="grid size-9 place-items-center rounded-full bg-primary/10 font-mono text-xs font-bold text-primary ring-1 ring-primary/20">
                  {step.number}
                </span>
                {index < STEPS.length - 1 ? (
                  <span className="mt-1 hidden h-full w-px flex-1 bg-border sm:block lg:hidden" aria-hidden />
                ) : null}
              </div>
              <div className="min-w-0 pb-1">
                <div className="flex items-center gap-1.5">
                  <Icon className="size-3.5 text-primary" aria-hidden />
                  <h3 className="text-sm font-semibold text-foreground">{step.title}</h3>
                </div>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">{step.description}</p>
              </div>
              {index < STEPS.length - 1 ? (
                <ChevronRight className="absolute -right-2.5 top-2 hidden size-4 text-muted-foreground/40 lg:block" aria-hidden />
              ) : null}
            </li>
          )
        })}
      </ol>
    </section>
  )
}

export function BuilderProCard() {
  return (
    <aside className="relative overflow-hidden rounded-2xl border border-primary/20 bg-gradient-to-br from-primary/10 via-card to-accent/30 p-5 text-card-foreground shadow-sm sm:p-6">
      <div aria-hidden className="pointer-events-none absolute -right-8 -top-10 size-40 rounded-full bg-primary/10 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-14 -left-10 size-40 rounded-full bg-accent/30 blur-3xl" />
      <div className="relative flex items-start justify-between gap-3">
        <span className="grid size-10 place-items-center rounded-xl bg-primary/10 ring-1 ring-primary/20">
          <Crown className="size-5 text-primary" aria-hidden />
        </span>
        <span className="rounded-full bg-primary/10 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-primary ring-1 ring-primary/20">
          Atai plans
        </span>
      </div>
      <h2 className="relative mt-4 text-xl font-semibold tracking-tight text-balance">Supercharge Your Development</h2>
      <p className="relative mt-2 text-sm leading-6 text-muted-foreground">
        Compare current plans, monthly credits and limits as your business grows.
      </p>
      <Link
        href="/pricing"
        className="relative mt-5 inline-flex min-h-10 items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        View plans
        <ArrowRight className="size-4" aria-hidden />
      </Link>
      <Sparkles aria-hidden className="pointer-events-none absolute -bottom-3 right-5 size-20 rotate-12 text-primary/10" />
    </aside>
  )
}

export function BuilderInfoBanner() {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-primary/20 bg-primary/5 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-2.5">
        <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
          <Info className="size-3.5" aria-hidden />
        </span>
        <p className="text-sm leading-6 text-muted-foreground">
          Your AI co-founder works with your connected tools to turn business opportunities into real improvements.
        </p>
      </div>
      <Link
        href="/docs"
        className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-primary hover:underline"
      >
        View Documentation
        <ArrowRight className="size-3.5" aria-hidden />
      </Link>
    </div>
  )
}
