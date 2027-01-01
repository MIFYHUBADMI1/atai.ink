"use client"

import { useState } from "react"
import Link from "next/link"
import { ArrowRight, BookOpen, Building2, Code2, FileText, Globe2, Lightbulb } from "lucide-react"
import { buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { HeroProductStack } from "@/components/landing/product-shot"
import { ShowcaseToggle } from "@/components/landing/showcase-media"
import { AuthTrigger } from "@/components/auth/auth-trigger"
import { useSession } from "@/lib/client/api"
import { LandingComposer } from "@/components/landing/composer"

type EntryPath = "new" | "existing"

const BRINGS = [
  { icon: Globe2, title: "Your live website", body: "Atai reads it and understands your offer, your pages, your market." },
  { icon: Code2, title: "Your code or project", body: "A GitHub repo — yours, or one built with another AI app builder." },
  { icon: FileText, title: "Or just your words", body: "No site yet? Describe what you already run in your own words." },
]

export function LandingHero({
  ctaHref,
  ctaLabel,
}: {
  ctaHref: string
  ctaLabel: string
}) {
  const { session } = useSession()
  const [entry, setEntry] = useState<EntryPath>("new")

  return (
    <section className="relative mx-auto w-full max-w-7xl px-6 pb-14 pt-4 lg:px-10 lg:pb-20 lg:pt-6">
      <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-8">
        <div className="flex flex-col items-start">
          <p className="lp-badge mb-3 inline-flex items-center gap-2 rounded-full border border-indigo-500/20 bg-indigo-500/8 px-4 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-indigo-600 dark:text-indigo-300">
            <span className="lp-live-dot size-1.5 rounded-full bg-indigo-500" />
            2027 gift: Atai Connect is free
          </p>

          <h1 className="lp-h1 max-w-2xl text-balance text-[1.85rem] font-black leading-[1.12] tracking-[-0.04em] sm:text-4xl lg:text-[2.6rem]">
            See why visitors leave your site—and get copy-paste prompts for your AI coding
            agent to <span className="lp-gradient-text">fix it.</span>
          </h1>

          <p className="lp-copy mt-3 max-w-lg text-pretty text-sm leading-6 text-muted-foreground sm:text-base">
            Atai Connect gives you free behavioral analytics and SEO audits without touching your existing code. It
            tracks real user paths and drop-off points, tells you why visitors aren’t converting, and generates
            ready-to-paste fix prompts for Cursor, Claude, and other AI coding agents — plus a free Marketing Studio to
            draft posts, emails, and videos. Built for solo founders.
          </p>

          <div className="mt-5 flex w-full flex-wrap items-center gap-2">
            {session ? (
              <Link
                href="/new/existing"
                data-atai-cta="connect my site free"
                className={cn(buttonVariants({ size: "sm" }), "lp-cta-primary h-10 gap-1.5 px-4 text-sm font-semibold")}
              >
                Connect my site — free
                <ArrowRight className="size-3.5" />
              </Link>
            ) : (
              <AuthTrigger
                view="signup"
                next="/new/existing"
                data-atai-cta="connect my site free"
                className={cn(buttonVariants({ size: "sm" }), "lp-cta-primary h-10 gap-1.5 px-4 text-sm font-semibold")}
              >
                Connect my site — free
                <ArrowRight className="size-3.5" />
              </AuthTrigger>
            )}
            <a
              href="#how-it-works"
              className={cn(buttonVariants({ variant: "outline", size: "sm" }), "h-10 px-4 text-sm")}
            >
              See how Atai works
            </a>
          </div>

          <p className="lp-copy mt-4 max-w-lg text-pretty text-xs leading-5 text-muted-foreground">
            Prefer to start something new? Describe the business you want below — Atai plans it, then builds it.
          </p>

          <div
            role="tablist"
            aria-label="Choose how to start with Atai"
            className="lp-hero-input mt-5 grid w-full grid-cols-2 items-stretch gap-1 rounded-full border border-transparent bg-card/90 p-1 backdrop-blur-md sm:max-w-xl"
          >
            <button
              type="button"
              role="tab"
              id="entry-tab-new"
              aria-selected={entry === "new"}
              aria-controls="entry-panel-new"
              onClick={() => setEntry("new")}
              className={cn(
                "inline-flex h-9 min-w-0 items-center justify-center gap-1.5 rounded-full px-2.5 text-xs font-semibold transition-all sm:px-4 sm:text-sm",
                entry === "new"
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Lightbulb className="size-3.5 shrink-0" aria-hidden />
              <span className="truncate">Start with an idea</span>
            </button>
            <button
              type="button"
              role="tab"
              id="entry-tab-existing"
              aria-selected={entry === "existing"}
              aria-controls="entry-panel-existing"
              onClick={() => setEntry("existing")}
              className={cn(
                "inline-flex h-9 min-w-0 items-center justify-center gap-1.5 rounded-full px-2.5 text-xs font-semibold transition-all sm:px-4 sm:text-sm",
                entry === "existing"
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Building2 className="size-3.5 shrink-0" aria-hidden />
              <span className="truncate">I already have a business</span>
            </button>
          </div>

          {entry === "new" ? (
            <div id="entry-panel-new" role="tabpanel" aria-labelledby="entry-tab-new" className="mt-1.5 w-full">
              <LandingComposer />
            </div>
          ) : (
            <div
              id="entry-panel-existing"
              role="tabpanel"
              aria-labelledby="entry-tab-existing"
              className="mt-1.5 w-full rounded-[1.35rem] border border-transparent bg-card/90 p-4 backdrop-blur-md sm:p-5"
            >
              <p className="text-sm font-semibold">
                Do not start over. Keep running what already works.
              </p>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">
                Connect a business you already run — or a project built with another AI app builder. Atai reads what
                you share, gives you an honest first assessment, and your AI teams take it from there: no rebuild, no
                switching tools, nothing thrown away.
              </p>
              <ul className="mt-4 space-y-3">
                {BRINGS.map((item) => (
                  <li key={item.title} className="flex gap-3">
                    <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-300">
                      <item.icon className="size-3.5" aria-hidden />
                    </span>
                    <span className="text-sm leading-5">
                      <span className="font-semibold">{item.title}</span>
                      <span className="mt-0.5 block text-muted-foreground">{item.body}</span>
                    </span>
                  </li>
                ))}
              </ul>
              <div className="mt-5 flex flex-wrap items-center gap-2">
                {session ? (
                  <Link
                    href="/new/existing"
                    data-atai-cta="connect my business"
                    className={cn(buttonVariants({ size: "sm" }), "lp-cta-primary h-9 gap-1.5 px-4 font-semibold")}
                  >
                    Connect my business
                    <ArrowRight className="size-3.5" />
                  </Link>
                ) : (
                  <AuthTrigger
                    view="signup"
                    next="/new/existing"
                    data-atai-cta="connect my business"
                    className={cn(buttonVariants({ size: "sm" }), "lp-cta-primary h-9 gap-1.5 px-4 font-semibold")}
                  >
                    Connect my business
                    <ArrowRight className="size-3.5" />
                  </AuthTrigger>
                )}
                <span className="text-xs text-muted-foreground">Takes about two minutes — your words are enough to begin.</span>
              </div>
            </div>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            {session ? (
              <Link
                href={ctaHref}
                data-atai-cta="open my businesses"
                className={cn(buttonVariants({ size: "sm" }), "lp-cta-primary h-9 gap-1.5 px-4 font-semibold")}
              >
                {ctaLabel}
                <ArrowRight className="size-3.5" />
              </Link>
            ) : (
              <AuthTrigger
                view="signup"
                next="/new/idea"
                data-atai-cta="start my business"
                className={cn(buttonVariants({ size: "sm" }), "lp-cta-primary h-9 gap-1.5 px-4 font-semibold")}
              >
                {ctaLabel}
                <ArrowRight className="size-3.5" />
              </AuthTrigger>
            )}
          </div>
          <Link
            href="/resources"
            className="mt-3 inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <BookOpen className="size-3.5" />
            Browse the resource library — guides, tutorials, roadmaps, documents, and videos
          </Link>
        </div>

        <div className="flex flex-col gap-3 lg:mt-6 lg:self-start">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">
              Product showcase
            </p>
            <ShowcaseToggle />
          </div>
          <HeroProductStack />
        </div>
      </div>
    </section>
  )
}
