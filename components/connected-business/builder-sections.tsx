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
    <nav aria-label="Breadcrumb" className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
      <Link href="/projects" className="transition-colors hover:text-blue-600 dark:hover:text-blue-300">
        Business
      </Link>
      <ChevronRight className="size-3.5 shrink-0" aria-hidden />
      <Link
        href={`/business/${businessId}`}
        className="min-w-0 max-w-[16rem] truncate transition-colors hover:text-blue-600 dark:hover:text-blue-300"
      >
        {businessName}
      </Link>
      <ChevronRight className="size-3.5 shrink-0" aria-hidden />
      <span className="font-medium text-slate-700 dark:text-slate-200">Connect Your Coding Agent</span>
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
      className="scroll-mt-24 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_18px_50px_-36px_rgba(15,23,42,0.25)] sm:p-6 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-amber-50 text-amber-500 ring-1 ring-amber-200/70 dark:bg-amber-950/40 dark:text-amber-300 dark:ring-amber-900/50">
          <Zap className="size-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <h2 className="text-lg font-semibold tracking-tight text-slate-950 dark:text-white">How It Works</h2>
          <p className="mt-1 text-sm leading-6 text-slate-500 dark:text-slate-400">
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
                <span className="grid size-9 place-items-center rounded-full bg-blue-50 font-mono text-xs font-bold text-blue-600 ring-1 ring-blue-100 dark:bg-blue-950/50 dark:text-blue-300 dark:ring-blue-900/60">
                  {step.number}
                </span>
                {index < STEPS.length - 1 ? (
                  <span className="mt-1 hidden h-full w-px flex-1 bg-slate-200 sm:block lg:hidden dark:bg-slate-800" aria-hidden />
                ) : null}
              </div>
              <div className="min-w-0 pb-1">
                <div className="flex items-center gap-1.5">
                  <Icon className="size-3.5 text-blue-500 dark:text-blue-400" aria-hidden />
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{step.title}</h3>
                </div>
                <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">{step.description}</p>
              </div>
              {index < STEPS.length - 1 ? (
                <ChevronRight className="absolute -right-2.5 top-2 hidden size-4 text-slate-300 lg:block dark:text-slate-700" aria-hidden />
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
    <aside className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0b1230] via-[#21145f] to-[#3b1c87] p-5 text-white shadow-[0_24px_60px_-30px_rgba(49,46,129,0.75)] sm:p-6">
      <div aria-hidden className="pointer-events-none absolute -right-8 -top-10 size-40 rounded-full bg-violet-400/20 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-14 -left-10 size-40 rounded-full bg-blue-400/20 blur-3xl" />
      <div className="relative flex items-start justify-between gap-3">
        <span className="grid size-10 place-items-center rounded-xl bg-white/10 ring-1 ring-white/15">
          <Crown className="size-5 text-amber-300" aria-hidden />
        </span>
        <span className="rounded-full bg-white/10 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-violet-100 ring-1 ring-white/10">
          Atai plans
        </span>
      </div>
      <h2 className="relative mt-4 text-xl font-semibold tracking-tight text-balance">Supercharge Your Development</h2>
      <p className="relative mt-2 text-sm leading-6 text-violet-100/85">
        Compare current plans, monthly credits and limits as your business grows.
      </p>
      <Link
        href="/pricing"
        className="relative mt-5 inline-flex min-h-10 items-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-[#21145f] transition-colors hover:bg-violet-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
      >
        View plans
        <ArrowRight className="size-4" aria-hidden />
      </Link>
      <Sparkles aria-hidden className="pointer-events-none absolute -bottom-3 right-5 size-20 rotate-12 text-white/10" />
    </aside>
  )
}

export function BuilderInfoBanner() {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-blue-100 bg-blue-50/70 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-blue-900/50 dark:bg-blue-950/30">
      <div className="flex min-w-0 items-start gap-2.5">
        <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-blue-100 text-blue-600 dark:bg-blue-900/60 dark:text-blue-300">
          <Info className="size-3.5" aria-hidden />
        </span>
        <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">
          Your AI co-founder works with your connected tools to turn business opportunities into real improvements.
        </p>
      </div>
      <Link
        href="/docs"
        className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-blue-700 hover:underline dark:text-blue-300"
      >
        View Documentation
        <ArrowRight className="size-3.5" aria-hidden />
      </Link>
    </div>
  )
}
