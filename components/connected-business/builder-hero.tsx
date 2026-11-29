import { ArrowRight, CheckCircle2, Play, Sparkles } from "lucide-react"

import { ProviderLogo } from "./provider-logo"
import type { BuilderProvider } from "@/lib/types/builder"

const FLOATING_PROVIDERS: Array<{ provider: BuilderProvider; className: string }> = [
  { provider: "cursor", className: "left-[4%] top-[7%] -rotate-6" },
  { provider: "lovable", className: "left-[33%] top-0 rotate-3" },
  { provider: "replit", className: "right-[17%] top-[4%] -rotate-2" },
  { provider: "bolt", className: "right-[1%] top-[20%] rotate-6" },
  { provider: "github", className: "left-0 top-[43%] rotate-3" },
  { provider: "v0", className: "right-[1%] top-[47%] -rotate-3" },
  { provider: "windsurf", className: "hidden left-[9%] top-[63%] rotate-2 sm:grid" },
]

export function BuilderHero({
  businessActive,
  domainVerified,
  onConnect,
  onLearn,
}: {
  businessActive: boolean
  domainVerified: boolean
  onConnect: () => void
  onLearn: () => void
}) {
  return (
    <section className="relative overflow-hidden rounded-[28px] border border-blue-100 bg-gradient-to-br from-sky-50 via-white to-violet-50 p-5 shadow-[0_24px_80px_-48px_rgba(37,99,235,0.45)] sm:p-7 lg:p-8 dark:border-slate-800 dark:from-slate-900 dark:via-slate-950 dark:to-violet-950/40">
      <div aria-hidden className="pointer-events-none absolute -left-20 -top-24 size-72 rounded-full bg-blue-300/25 blur-3xl dark:bg-blue-500/10" />
      <div aria-hidden className="pointer-events-none absolute -bottom-32 right-1/3 size-80 rounded-full bg-violet-300/25 blur-3xl dark:bg-violet-500/10" />

      <div className="relative grid items-center gap-7 lg:grid-cols-[minmax(0,1.08fr)_minmax(360px,0.92fr)] lg:gap-4">
        <div className="flex min-w-0 flex-col items-start">
          <div className="flex flex-wrap items-center gap-2">
            {businessActive ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                <CheckCircle2 className="size-3.5" aria-hidden />
                Business Connected
              </span>
            ) : null}
            {domainVerified ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                <CheckCircle2 className="size-3.5" aria-hidden />
                Domain Verified
              </span>
            ) : null}
          </div>

          <h1 className="mt-4 max-w-2xl text-balance text-3xl font-bold tracking-[-0.035em] text-slate-950 sm:text-4xl lg:text-[2.65rem] lg:leading-[1.06] dark:text-white">
            Connect Your{" "}
            <span className="bg-gradient-to-r from-blue-600 via-blue-500 to-violet-600 bg-clip-text text-transparent">
              Coding Agent
            </span>
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-6 text-slate-600 sm:text-[15px] sm:leading-7 dark:text-slate-300">
            Already building with AI? Connect the tools you use to develop your application and let your Atai AI
            co-founder turn business insights into actionable implementation tasks.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onConnect}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-[0_12px_30px_-12px_rgba(37,99,235,0.8)] transition-colors hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
            >
              <Sparkles className="size-4" aria-hidden />
              Connect Your Builder
              <ArrowRight className="size-4" aria-hidden />
            </button>
            <button
              type="button"
              onClick={onLearn}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-2 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-slate-300 dark:hover:text-blue-300"
            >
              <span className="grid size-6 place-items-center rounded-full border border-slate-300 text-blue-600 dark:border-slate-700 dark:text-blue-300">
                <Play className="size-2.5 fill-current" aria-hidden />
              </span>
              Learn how it works
            </button>
          </div>
        </div>

        <HeroVisual />
      </div>
    </section>
  )
}

function HeroVisual() {
  return (
    <div aria-hidden className="relative mx-auto w-full max-w-[480px]">
      <div className="relative aspect-[1.38/1] w-full">
        <div className="absolute inset-x-[8%] bottom-[2%] h-[26%] rounded-[50%] bg-blue-400/20 blur-2xl dark:bg-blue-500/10" />
        <div className="absolute inset-x-[15%] top-[4%] h-[76%] rounded-[50%] border border-blue-200/70 dark:border-blue-900/40" />
        <div className="absolute inset-x-[22%] top-[12%] h-[62%] rounded-[50%] border border-violet-200/60 dark:border-violet-900/30" />

        {FLOATING_PROVIDERS.map(({ provider, className }) => (
          <div
            key={provider}
            className={`absolute grid place-items-center rounded-2xl border border-white/80 bg-white p-1.5 shadow-[0_18px_40px_-22px_rgba(15,23,42,0.45)] ring-1 ring-slate-900/5 ${className}`}
          >
            <ProviderLogo provider={provider} size="lg" />
          </div>
        ))}

        <div className="absolute left-1/2 top-[37%] w-[58%] -translate-x-1/2">
          <div className="rounded-[18px] border border-slate-700/80 bg-slate-950 p-1.5 shadow-[0_30px_60px_-20px_rgba(15,23,42,0.75)]">
            <div className="flex aspect-[1.6/1] items-center justify-center rounded-[12px] bg-[radial-gradient(circle_at_50%_35%,#172554_0%,#0f172a_55%,#020617_100%)]">
              <span className="bg-gradient-to-r from-cyan-300 via-blue-400 to-violet-400 bg-clip-text font-mono text-4xl font-black tracking-[-0.12em] text-transparent sm:text-5xl">
                &lt;/&gt;
              </span>
            </div>
          </div>
          <div className="mx-auto h-2 w-[112%] rounded-b-2xl bg-gradient-to-b from-slate-700 to-slate-900 shadow-lg" />
          <div className="mx-auto h-1.5 w-[32%] rounded-b-full bg-slate-800" />
        </div>

        <div className="absolute bottom-[3%] right-[9%]">
          <div className="relative grid size-16 place-items-center rounded-[22px] bg-gradient-to-br from-violet-400 via-blue-500 to-cyan-400 p-[2px] shadow-[0_18px_40px_-16px_rgba(79,70,229,0.8)] sm:size-20">
            <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 rounded-[20px] bg-slate-950">
              <div className="flex gap-2">
                <span className="size-2 rounded-full bg-cyan-300 shadow-[0_0_10px_rgba(103,232,249,0.9)]" />
                <span className="size-2 rounded-full bg-cyan-300 shadow-[0_0_10px_rgba(103,232,249,0.9)]" />
              </div>
              <span className="h-1 w-7 rounded-full bg-blue-400/80" />
            </div>
            <span className="absolute -top-3 left-1/2 h-3 w-0.5 -translate-x-1/2 bg-violet-300" />
            <span className="absolute -top-4 left-1/2 size-1.5 -translate-x-1/2 rounded-full bg-cyan-300" />
          </div>
        </div>
      </div>
    </div>
  )
}
