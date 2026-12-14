"use client"

import { useState, useCallback, useEffect, useRef } from "react"
import Link from "next/link"
import { AuthTrigger } from "@/components/auth/auth-trigger"
import {
  ArrowRight,
  Code2,
  Compass,
  Globe,
  Lightbulb,
  Rocket,
  Zap,
  CreditCard,
  Settings,
  HelpCircle,
  FileText,
  CheckCircle2,
  ArrowLeft,
  Upload,
  Puzzle,
  Crown,
  Database,
  GitCompare,
  DollarSign,
  Megaphone,
  BookOpen,
  RefreshCw,
  Shield,
  Users,
  Bot,
  ExternalLink,
  PlayCircle,
} from "lucide-react"
import { buttonVariants } from "@/components/ui/button"
import { SiteHeader } from "@/components/site-header"
import { SiteFooter } from "@/components/site-footer"
import { DocsSearch } from "@/components/docs-search"
import { DocsResourceBridge } from "@/components/docs-resource-bridge"
import { PUBLIC_DOCS, publicDocHref } from "@/lib/docs/public-docs"
import { VideoEmbed } from "@/components/video-embed"
import { useOnboardingVideoEmbedUrl } from "@/lib/client/onboarding-video"
import { ScrollProgress } from "@/components/scroll-progress"
import { BrandMark } from "@/components/brand-logo"
import type { PublicBillingConfig } from "@/lib/billing/public-config-types"

/* ═══════════════════════════════════════════════════════════════
   SECTION METADATA (for search)
   ═══════════════════════════════════════════════════════════════ */

const sectionMeta = [
  { id: "getting-started", label: "Getting Started", icon: Rocket, keywords: ["signup", "register", "account", "first project", "quick start", "begin", "new user", "free credits", "free"] },
  { id: "demo", label: "Demo Accounts", icon: PlayCircle, keywords: ["demo", "public demo", "private demo", "try atai", "sample data", "read-only", "continue with demo", "explore", "walkthrough"] },
  { id: "how-it-works", label: "How It Works", icon: Zap, keywords: ["understand", "plan", "build", "workflow", "process", "stages", "overview"] },
  { id: "pipeline-modes", label: "Atai Standard & Pro", icon: Crown, keywords: ["standard", "pro", "mode", "pipeline", "stages", "quality", "credits", "comparison", "7 stage"] },
  { id: "website-mode", label: "Website Mode", icon: Globe, keywords: ["url", "website", "reference", "inspiration", "scrape", "crawl", "deep crawl", "relevant", "link", "paste", "competitor"] },
  { id: "idea-mode", label: "Idea Mode", icon: Lightbulb, keywords: ["idea", "describe", "description", "problem", "solution", "business model", "founder form", "target audience"] },
  { id: "connect-business", label: "Connect an Existing Business", icon: Globe, keywords: ["existing business", "connect", "already running", "cursor", "lovable", "bolt", "replit", "v0", "live site", "domain", "assessment", "connection"] },
  { id: "collaborate", label: "Collaborate & Refine Plan", icon: Users, keywords: ["collaborate", "plan", "refine", "review", "chat", "ai chat", "plan_ready", "submit plan", "before build"] },
  { id: "cofounder", label: "Your AI Co-founder", icon: Users, keywords: ["co-founder", "cofounder", "ai chat", "ask", "advice", "specialists", "tools", "persona", "engine", "scope"] },
  { id: "understanding", label: "Understanding & Planning", icon: Compass, keywords: ["analysis", "plan", "features", "data model", "user flows", "design direction", "blueprint"] },
  { id: "editing-your-plan", label: "Editing Your Plan", icon: FileText, keywords: ["edit", "customize", "modify", "change", "enable", "disable", "features", "instructions"] },
  { id: "building", label: "Building Your Product", icon: Code2, keywords: ["build", "generate", "compile", "deploy", "frontend", "backend", "database", "code"] },
  { id: "coding-agents", label: "Coding Agents", icon: Code2, keywords: ["cursor", "lovable", "coding agent", "builder", "github issue", "pull request", "handoff", "autopilot", "replit", "bolt", "v0", "copilot", "windsurf"] },
  { id: "autonomous-agents", label: "Autonomous Agents", icon: Bot, keywords: ["autonomous agents", "agent", "start", "scout", "optimize", "watch", "brief", "scheduled report", "hourly", "custom schedule", "email report", "share report", "compare reports", "export report"] },
  { id: "database-manager", label: "Database Manager", icon: Database, keywords: ["database", "tables", "records", "fields", "schema", "data", "crud", "create", "edit", "delete"] },
  { id: "workspace", label: "Working With Your Product", icon: Puzzle, keywords: ["workspace", "preview", "source code", "instruction bar", "database manager", "edit", "changes"] },
  { id: "publishing", label: "Publishing & Domains", icon: Upload, keywords: ["publish", "domain", "subdomain", "dns", "deploy", "live", "url", "https", "custom domain"] },
  { id: "growth", label: "Growth, Studio & Analytics", icon: Megaphone, keywords: ["growth", "analytics", "seo", "audit", "product analytics", "customers", "priorities", "studio", "social", "social publishing", "linkedin", "instagram", "youtube", "tiktok", "ads", "campaigns", "competition"] },
  { id: "credits", label: "Credits & Billing", icon: CreditCard, keywords: ["credits", "billing", "payment", "price", "cost", "top up", "dodo", "free"] },
  { id: "appearance", label: "Themes & Appearance", icon: Settings, keywords: ["theme", "dark", "light", "glass", "glassmorphism", "appearance", "system", "colour", "color"] },
  { id: "account", label: "Account & Settings", icon: Settings, keywords: ["account", "profile", "password", "security", "settings", "referral", "refer", "earn"] },
  { id: "github", label: "GitHub Integration", icon: GitCompare, keywords: ["github", "git", "repo", "repository", "push", "auto-push", "build from", "source control", "version control", "connect", "oauth"] },
  { id: "tours", label: "Guided Tours", icon: BookOpen, keywords: ["tour", "tours", "walkthrough", "onboarding", "guide", "tutorial", "spotlight", "help"] },
  { id: "refresh", label: "Updating the Workspace", icon: RefreshCw, keywords: ["refresh", "update", "reload", "stale", "cooldown", "three minutes", "sync", "workspace"] },
  { id: "faq", label: "Frequently Asked Questions", icon: HelpCircle, keywords: ["faq", "question", "answer", "help", "support", "problem", "issue", "export", "mobile", "secure"] },
]

/* ═══════════════════════════════════════════════════════════════
   COMPONENT
   ═══════════════════════════════════════════════════════════════ */

export function DocsContent({ billing }: { billing: PublicBillingConfig }) {
  const { buildTierCosts, mirrorPipelineCosts, deploymentCosts, rewards } = billing
  const onboardingVideoEmbed = useOnboardingVideoEmbedUrl()
  const [visibleIds, setVisibleIds] = useState<string[]>(
    sectionMeta.map((s) => s.id),
  )

  const handleFilter = useCallback((ids: string[]) => {
    setVisibleIds(ids)
  }, [])

  const isVisible = (id: string) => visibleIds.includes(id)

  return (
    <>
      <ScrollProgress />
      <SiteHeader activePage="/docs" />

      {/* Hero */}
      <section className="border-b border-border bg-card/40">
        <div className="mx-auto max-w-7xl px-6 py-16 lg:px-10">
          <Link
            href="/resources"
            className="mb-6 inline-flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" />
            Back to Resources
          </Link>
          <div className="mb-4 flex items-center gap-3">
            <BrandMark size={32} />
            <p className="font-mono text-xs uppercase tracking-[0.2em] text-primary">
              Documentation
            </p>
          </div>
          <h1 className="text-balance text-4xl font-semibold tracking-tight sm:text-5xl">
            Everything you need to build with Atai
          </h1>
          <p className="mt-5 max-w-2xl text-lg leading-8 text-muted-foreground">
            Step-by-step guides, detailed explanations, and answers to common
            questions. Learn how to go from an idea, a competitor URL, or a
            business you already run to a fully running operation — with app,
            database, payments, users, an AI co-founder, growth tools, marketing
            and infrastructure included.
          </p>
          <div className="mt-7 flex flex-col gap-3 rounded-xl border border-primary/25 bg-primary/5 px-5 py-4 sm:flex-row sm:items-center">
            <div className="flex min-w-0 items-start gap-3 sm:flex-1">
              <BookOpen className="mt-0.5 size-5 shrink-0 text-primary" />
              <p className="min-w-0 text-sm leading-6 text-muted-foreground">
                <strong className="text-foreground">New to Atai?</strong> Read the complete onboarding
                guide — every step from start to scale, billing &amp; credits, and
                fixes for common problems.
              </p>
            </div>
            <Link
              href="/docs/onboarding"
              className="inline-flex w-full shrink-0 items-center justify-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 sm:w-auto"
            >
              Extended guide <ArrowRight className="size-3.5" />
            </Link>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-6 py-12 lg:px-10 lg:grid lg:grid-cols-[220px_1fr] lg:gap-12">
        {/* Sidebar Navigation */}
        <aside className="hidden lg:block">
          <ScrollSpyNav sectionIds={sectionMeta.map((s) => s.id)} visibleIds={visibleIds} />
        </aside>

        {/* Content */}
        <div className="prose-custom min-w-0 max-w-3xl space-y-16">

          {/* Mobile search */}
          <div className="lg:hidden">
            <DocsSearch sections={sectionMeta} onFilter={handleFilter} />
          </div>

          {/* ─── DOCUMENTATION LIBRARY ─── */}
          <section className="not-prose">
            <p className="mb-3 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
              Documentation library — every public guide
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {PUBLIC_DOCS.map((doc) => {
                const Icon = doc.group === "Engineering notes" ? Code2 : BookOpen
                return (
                  <Link
                    key={doc.slug}
                    href={publicDocHref(doc)}
                    className="group flex flex-col rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                      <Icon className="size-3.5 text-primary" aria-hidden />
                      {doc.group}
                      {doc.noindex ? <span className="rounded-full border border-border px-1.5 py-0.5">Engineering</span> : null}
                    </div>
                    <p className="mt-2 text-sm font-semibold text-foreground">{doc.title}</p>
                    <p className="mt-1 text-xs leading-5 text-muted-foreground">{doc.description}</p>
                    <span className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-primary">
                      Read guide <ArrowRight className="size-3 transition-transform group-hover:translate-x-0.5" aria-hidden />
                    </span>
                  </Link>
                )
              })}
            </div>
          </section>

          {/* ─── QUICK LINKS ─── */}
          <section className="not-prose">
            <p className="mb-3 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Quick links — product pages</p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {[
                { href: "/new/existing", icon: Globe, label: "Connect an existing business", desc: "Keep a live app and connect it as it is", color: "text-teal-600 dark:text-teal-400", bg: "bg-teal-500/10" },
                { href: "/cofounder", icon: Users, label: "AI co-founder", desc: "Ask, plan, and get work moving", color: "text-fuchsia-600 dark:text-fuchsia-400", bg: "bg-fuchsia-500/10" },
                { href: "/tours", icon: BookOpen, label: "Guided tours", desc: "Interactive walkthroughs on the real product", color: "text-indigo-600 dark:text-indigo-400", bg: "bg-indigo-500/10" },
                { href: "/sdk", icon: Code2, label: "Atai SDK & API", desc: "@atai-group/sdk + Runtime API reference — keys, endpoints, limits", color: "text-cyan-600 dark:text-cyan-400", bg: "bg-cyan-500/10" },
                { href: "/developers", icon: Zap, label: "Developer Portal", desc: "Infrastructure services, quickstart, and API access", color: "text-violet-600 dark:text-violet-400", bg: "bg-violet-500/10" },
                { href: "/pricing", icon: DollarSign, label: "Pricing", desc: "Plans, credit packs & build costs", color: "text-emerald-600 dark:text-emerald-400", bg: "bg-emerald-500/10" },
                { href: "/modes-comparison", icon: GitCompare, label: "Modes Comparison", desc: "Legacy vs Heavy pipeline breakdown", color: "text-purple-600 dark:text-purple-400", bg: "bg-purple-500/10" },
                { href: "/dashboard", icon: Rocket, label: "Dashboard", desc: "Your businesses & activity", color: "text-primary", bg: "bg-primary/10" },
                { href: "/new", icon: Lightbulb, label: "New business", desc: "Start planning a business", color: "text-amber-600 dark:text-amber-400", bg: "bg-amber-500/10" },
                { href: "/account", icon: Settings, label: "Account & Settings", desc: "Profile, security & billing", color: "text-sky-600 dark:text-sky-400", bg: "bg-sky-500/10" },
                { href: "/referrals", icon: Users, label: "Refer & Earn", desc: "Share your referral link for credits", color: "text-rose-600 dark:text-rose-400", bg: "bg-rose-500/10" },
                { href: "/settings/billing", icon: CreditCard, label: "Billing", desc: "Manage your subscription & credits", color: "text-orange-600 dark:text-orange-400", bg: "bg-orange-500/10" },
                { href: "/resources", icon: BookOpen, label: "Resources", desc: "Guides, tutorials & more", color: "text-teal-600 dark:text-teal-400", bg: "bg-teal-500/10" },
                { href: "/about", icon: Shield, label: "About Atai", desc: "Our mission and story", color: "text-indigo-600 dark:text-indigo-400", bg: "bg-indigo-500/10" },
              ].map(({ href, icon: Icon, label, desc, color, bg }) => (
                <Link
                  key={href}
                  href={href}
                  className="group flex min-w-0 items-center gap-3 overflow-hidden rounded-xl border border-border bg-card px-4 py-3 transition-all hover:border-primary/40 hover:shadow-md hover:shadow-primary/5 hover:-translate-y-0.5"
                >
                  <div className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${bg}`}>
                    <Icon className={`size-4 ${color}`} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors">{label}</p>
                    <p className="text-[11px] text-muted-foreground truncate">{desc}</p>
                  </div>
                  <ExternalLink className="ml-auto size-3.5 shrink-0 text-muted-foreground/40 group-hover:text-primary/60 transition-colors" />
                </Link>
              ))}
            </div>
          </section>

          <DocsResourceBridge />

          {/* ─── GETTING STARTED ─── */}
          <section id="getting-started" style={{ opacity: isVisible("getting-started") ? 1 : 0.25, transition: "opacity 0.2s" }}>
            <SectionHeader icon={Rocket} title="Getting Started" />
            <div className="space-y-6 text-muted-foreground leading-7">
              <p>
                Atai is the AI business-building platform. You give it a starting point — a business idea, a competitor&apos;s website, or a GitHub repository — and it helps create a complete website or product you can collaborate on, refine, publish, and grow into a real business.
              </p>
              <p>
                You don&apos;t need to know how to code. You don&apos;t need a technical co-founder. You don&apos;t need to assemble a team. Atai brings together an AI co-founder, specialist agents, product development, technology, and infrastructure so you can focus on the vision and the customers.
              </p>

              {/* Admin-configured onboarding video — hidden until one is set in /admin */}
              <VideoEmbed
                title="Getting Started with Atai"
                duration="3:45"
                src={onboardingVideoEmbed ?? undefined}
              />

              <h3 className="text-lg font-semibold text-foreground mt-8">What you&apos;ll need</h3>
              <ul className="space-y-2">
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> A free Atai account</li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> A website that inspires you, an existing product, or a business idea to start from</li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> Credits for planning and analysis. New accounts start with {rewards.welcomeBonus.toLocaleString()} free credits; production builds and launches need a paid plan.</li>
              </ul>

              <h3 className="text-lg font-semibold text-foreground mt-8">Your journey from idea to business</h3>
              <div className="space-y-4">
                {[
                  { step: 1, title: "Create an account", body: `Sign up with your email or Google account. You get ${rewards.welcomeBonus.toLocaleString()} free credits to start — no credit card required.` },
                  { step: 2, title: "Choose your starting point", body: "Describe a new business idea, use a website that inspires you, bring an existing GitHub codebase, or connect a business you already run — the setup asks which path you want before anything else." },
                  { step: 3, title: "Atai analyses and plans", body: "Atai reads your input, understands the business, and creates a structured plan you can review." },
                  { step: 4, title: "Collaborate & refine the plan", body: "Review your plan on the Collaborate page. Chat with the AI to adjust features, flows, and business model before anything is built." },
                  { step: 5, title: "Submit and build", body: "Once you're happy with the plan, click Submit. A paid plan is required for production builds; Explorer covers planning. Atai builds the website or product — frontend, backend, database, customer accounts, and infrastructure." },
                  { step: 6, title: "Launch", body: "One click publishes your business to a free subdomain or your own domain. HTTPS, CDN, and global hosting included." },
                  { step: 7, title: "Operate", body: "Manage your customers, product, data, payments and business from the Atai dashboard." },
                  { step: 8, title: "Grow", body: "Improve the product, acquire customers, experiment, and keep building as your business scales." },
                ].map(({ step, title, body }) => (
                  <div key={step} className="flex gap-4 rounded-lg border border-border bg-card p-4">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 font-mono text-sm font-bold text-primary">{step}</span>
                    <div>
                      <p className="font-medium text-foreground">{title}</p>
                      <p className="mt-1 text-sm">{body}</p>
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex items-center gap-3 rounded-xl border border-primary/30 bg-primary/5 px-5 py-4">
                <BookOpen className="size-5 shrink-0 text-primary" />
                <p className="text-sm">
                  Prefer to be shown around?{" "}
                  <Link href="/tours" className="font-medium text-primary underline-offset-2 hover:underline">
                    Take a guided tour
                  </Link>{" "}
                  — interactive walkthroughs on the real product, one decision at a time.
                </p>
              </div>
            </div>
            <SectionFeedbackInline sectionId="getting-started" />
          </section>

          {/* ─── DEMO ACCOUNTS ─── */}
          <section id="demo" style={{ opacity: isVisible("demo") ? 1 : 0.25, transition: "opacity 0.2s" }}>
            <SectionHeader icon={PlayCircle} title="Demo Accounts" />
            <div className="space-y-6 text-muted-foreground leading-7">
              <p>
                Atai has two curated demo accounts. Both are real accounts with sample rows, so the pages they open behave
                the way they do for a founder — there is no separate demo data path to learn.
              </p>

              <div className="rounded-xl border border-primary/30 bg-primary/5 p-5">
                <h3 className="text-lg font-semibold text-foreground">Public demo — read-only</h3>
                <p className="mt-2 text-sm">
                  Open it from <Link href="/demo" className="font-medium text-primary underline-offset-2 hover:underline">/demo</Link>,
                  or choose <strong className="text-foreground">Continue with demo account</strong> on the sign-in or
                  create-account form. No sign-up is needed.
                </p>
                <p className="mt-3 text-sm">
                  The public demo is seeded for the dashboard and the pages in its sidebar: analytics, agent
                  reports, finance and the credit ledger. Reads are open. A project or connected-business workspace
                  is not part of the public demo — opening one asks you to create your own account. Writes, builds,
                  purchases and credit spending are disabled at the edge, so the demo stays ready for the next
                  visitor.
                </p>
              </div>

              <h3 className="text-lg font-semibold text-foreground mt-8">What the public demo includes</h3>
              <ul className="space-y-2">
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> A dashboard with revenue, visits, agent findings and the next action</li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> Product analytics with traffic, funnels, retention and page-level detail</li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> Autonomous agents with completed runs, findings, tasks and reports</li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> Finance, referrals and billing history in the sidebar</li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> A seeded credit balance. Agent runs show the fixed 250-credit charge, but the demo cannot start a new paid run</li>
              </ul>

              <h3 className="text-lg font-semibold text-foreground mt-8">What you cannot do</h3>
              <p>
                The public demo does not save changes, start builds, connect services, send co-founder messages or
                spend credits. If you try, Atai explains that the demo is read-only and offers a link to create your
                own account. That is deliberate: the account is shared, so one visitor cannot change what the next
                visitor sees.
              </p>

              <h3 className="text-lg font-semibold text-foreground mt-8">Private demo</h3>
              <p>
                Administrators can also seed a second, fully interactive demo account from{" "}
                <Link href="/admin/demo" className="font-medium text-primary underline-offset-2 hover:underline">/admin/demo</Link>.
                It is for live walkthroughs, not public links. Its email and password are shown only on that admin page.
              </p>

              <h3 className="text-lg font-semibold text-foreground mt-8">Ready to use your own data?</h3>
              <p>
                Create an account and start with an idea, a website, a GitHub repository, or a business you already
                run. Your own workspace has its own credits, data and history; nothing from the demo carries over.
              </p>

              <div className="flex flex-wrap gap-2">
                <Link href="/demo" className={buttonVariants({ size: "sm" })}>
                  Open the public demo <ArrowRight className="size-4" />
                </Link>
                <Link href="/register" className={buttonVariants({ variant: "outline", size: "sm" })}>
                  Create your own account
                </Link>
              </div>
            </div>
            <SectionFeedbackInline sectionId="demo" />
          </section>

          {/* ─── HOW IT WORKS ─── */}
          <section id="how-it-works" style={{ opacity: isVisible("how-it-works") ? 1 : 0.25, transition: "opacity 0.2s" }}>
            <SectionHeader icon={Zap} title="How It Works" />
            <div className="space-y-6 text-muted-foreground leading-7">
              <p>
                Atai works in three stages: <strong className="text-foreground">Understand</strong>, <strong className="text-foreground">Plan</strong>, and <strong className="text-foreground">Build</strong>.
              </p>

              <div className="grid gap-4 sm:grid-cols-3">
                {[
                  { icon: Compass, title: "Understand", body: "Atai reads your starting point — a website or idea — and figures out what it is, what it does, and how it's structured." },
                  { icon: FileText, title: "Plan", body: "It creates a detailed blueprint of the application: screens, features, data, and design direction. You review and edit this before anything is built." },
                  { icon: Code2, title: "Build", body: "Once you approve the plan, Atai generates a complete, working application with a real frontend, backend, and database." },
                ].map(({ icon: Icon, title, body }) => (
                  <div key={title} className="rounded-xl border border-border bg-card p-5">
                    <Icon className="size-5 text-primary mb-3" />
                    <h3 className="font-medium text-foreground">{title}</h3>
                    <p className="mt-2 text-sm leading-6">{body}</p>
                  </div>
                ))}
              </div>

              <p>
                The key difference from other tools is that Atai understands the full business picture before building. It doesn&apos;t just generate screens — it creates a complete website or product with working data, customer accounts, and real functionality.
              </p>
            </div>
            <SectionFeedbackInline sectionId="how-it-works" />
          </section>

          {/* ─── PIPELINE MODES ─── */}
          <section id="pipeline-modes" style={{ opacity: isVisible("pipeline-modes") ? 1 : 0.25, transition: "opacity 0.2s" }}>
            <SectionHeader icon={Crown} title="Atai Standard & Pro Modes" />
            <div className="space-y-6 text-muted-foreground leading-7">
              <p>
                Atai offers two pipeline modes when planning your business website or product. You choose the mode when starting a new business — it controls how deeply the AI analyses, plans, and prepares the build.
              </p>

              <div className="grid gap-5 lg:grid-cols-2">
                {/* Standard */}
                <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-6">
                  <div className="flex items-center gap-3">
                    <div className="flex size-10 items-center justify-center rounded-xl bg-primary/10">
                      <Zap className="size-5 text-primary" />
                    </div>
                    <div>
                      <p className="font-semibold text-foreground">Atai Standard</p>
                      <p className="text-xs text-muted-foreground">Fast · efficient pipeline</p>
                    </div>
                    <span className="ml-auto rounded-full bg-primary/10 px-2.5 py-0.5 font-mono text-[10px] font-medium text-primary">DEFAULT</span>
                  </div>
                  <ul className="space-y-1.5 text-sm">
                    {["30–60 second processing", "5 credits for scrape + 5 for planning", "25k / 50k / 75k credits for builds", "Good for prototypes and most applications", "Single-pass specification generation"].map(item => (
                      <li key={item} className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-0.5 shrink-0" />{item}</li>
                    ))}
                  </ul>
                </div>

                {/* Pro */}
                <div className="flex flex-col gap-4 rounded-xl border-2 border-primary/40 bg-primary/5 p-6">
                  <div className="flex items-center gap-3">
                    <div className="flex size-10 items-center justify-center rounded-xl bg-primary/20">
                      <Crown className="size-5 text-primary" />
                    </div>
                    <div>
                      <p className="font-semibold text-foreground">Atai Pro</p>
                      <p className="text-xs text-muted-foreground">Premium · 7-stage pipeline</p>
                    </div>
                    <span className="ml-auto rounded-full bg-primary px-2.5 py-0.5 font-mono text-[10px] font-medium text-primary-foreground">PREMIUM</span>
                  </div>
                  <ul className="space-y-1.5 text-sm">
                    {["2–5 minute processing", "100 credits for scrape + 100 for planning", "50k / 75k / 100k credits for builds", "Research, critique, repair & validation stages", "Up to 200% better output quality"].map(item => (
                      <li key={item} className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-0.5 shrink-0" />{item}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <h3 className="text-lg font-semibold text-foreground">The 7 Pro mode stages</h3>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:col-span-2">
                {[
                  { n: "1", stage: "Understanding", desc: "Deep analysis of your website or idea" },
                  { n: "2", stage: "Research", desc: "Detects missing features, security gaps & best practices" },
                  { n: "3", stage: "Planning", desc: "Generates a comprehensive application specification" },
                  { n: "4", stage: "Critique", desc: "Independent quality review of the plan" },
                  { n: "5", stage: "Repair", desc: "Fixes issues found during critique" },
                  { n: "6", stage: "Validation", desc: "Ensures the spec is complete and consistent" },
                  { n: "7", stage: "Sanitization", desc: "Final cleanup and optimisation" },
                ].map(({ n, stage, desc }) => (
                  <div key={stage} className="flex gap-3 rounded-lg border border-border bg-card p-4">
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/10 font-mono text-xs font-bold text-primary">{n}</span>
                    <div>
                      <p className="text-sm font-medium text-foreground">{stage}</p>
                      <p className="mt-0.5 text-xs leading-5">{desc}</p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex items-center gap-3 rounded-xl border border-primary/30 bg-primary/5 px-5 py-4">
                <GitCompare className="size-5 shrink-0 text-primary" />
                <p className="text-sm">
                  Want a full side-by-side comparison?{" "}
                  <Link href="/modes-comparison" className="font-medium text-primary underline-offset-2 hover:underline">
                    View the Modes Comparison page →
                  </Link>
                </p>
              </div>
            </div>
            <SectionFeedbackInline sectionId="pipeline-modes" />
          </section>

          {/* ─── WEBSITE MODE ─── */}
          <section id="website-mode" style={{ opacity: isVisible("website-mode") ? 1 : 0.25, transition: "opacity 0.2s" }}>
            <SectionHeader icon={Globe} title="Website Mode" />
            <div className="space-y-6 text-muted-foreground leading-7">
              <p>
                Website Mode lets you point Atai at a live website and use it as business context for the website or product you want to create.
              </p>

              <h3 className="text-lg font-semibold text-foreground">How to use Website Mode</h3>
              <ol className="space-y-3 list-decimal list-inside">
                <li>Go to your dashboard and click <strong className="text-foreground">New business</strong></li>
                <li>Select <strong className="text-foreground">Use a website</strong></li>
                <li>Paste the website that inspires your business</li>
                <li>Choose your analysis mode:
                  <ul className="mt-2 space-y-1 list-disc list-inside ml-4">
                    <li><strong className="text-foreground">Relevant Info</strong> — Atai analyzes the most important pages, understands the product, and creates a custom plan. Best for most projects.</li>
                    <li><strong className="text-foreground">Deep Crawl</strong> — Atai reads more of the website and gives you the fullest picture for planning. Best when you need detailed market or product context.</li>
                  </ul>
                </li>
                <li>Review the analysis and plan that Atai creates</li>
                <li>Edit anything you want, then click <strong className="text-foreground">Build</strong></li>
              </ol>

              <h3 className="text-lg font-semibold text-foreground mt-8">What Website Mode analyzes</h3>
              <p>When Atai analyzes a website, it looks at:</p>
              <ul className="space-y-2">
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> <span><strong className="text-foreground">Pages and navigation</strong> — the structure, menus, and how pages connect</span></li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> <span><strong className="text-foreground">Design and layout</strong> — colors, fonts, spacing, and visual patterns</span></li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> <span><strong className="text-foreground">Features and functionality</strong> — what the site does, user flows, and interactive elements</span></li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> <span><strong className="text-foreground">Content and copy</strong> — text, images, and media across the site</span></li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> <span><strong className="text-foreground">Data patterns</strong> — what kind of information the site stores and displays</span></li>
              </ul>

              <h3 className="text-lg font-semibold text-foreground mt-8">Website Mode works best with</h3>
              <ul className="space-y-2">
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> Marketing websites and landing pages</li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> Application dashboards and admin panels</li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> E-commerce storefronts</li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> Portfolio and showcase sites</li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> SaaS product interfaces</li>
              </ul>
            </div>
            <SectionFeedbackInline sectionId="website-mode" />
          </section>

          {/* ─── IDEA MODE ─── */}
          <section id="idea-mode" style={{ opacity: isVisible("idea-mode") ? 1 : 0.25, transition: "opacity 0.2s" }}>
            <SectionHeader icon={Lightbulb} title="Idea Mode — Founder Form" />
            <div className="space-y-6 text-muted-foreground leading-7">
              <p>
                Idea Mode lets you start from a business description instead of a website. Rather than a single free-text box, Atai uses a structured <strong className="text-foreground">Founder Form</strong> — five fields that help the AI generate a far more accurate and relevant business and product plan.
              </p>

              <h3 className="text-lg font-semibold text-foreground">The five fields</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  { title: "Business / product name", required: false, body: "What you want to call your product. Optional — you can name it later." },
                  { title: "The problem you are solving", required: true, body: "Describe the pain or gap your business addresses. This drives the whole plan." },
                  { title: "Your target audience", required: false, body: "Who the product is for — freelancers, small businesses, students, etc." },
                  { title: "The solution", required: true, body: "How your product solves the problem. Plain language is perfect." },
                  { title: "Business model", required: false, body: "How you plan to make money: SaaS subscription, One-time purchase, Marketplace / commission, Free with paid upgrades, or Other." },
                ].map(({ title, required, body }) => (
                  <div key={title} className="rounded-lg border border-border bg-card p-4">
                    <div className="flex items-center gap-2 mb-1">
                      <p className="font-medium text-foreground text-sm">{title}</p>
                      {required && <span className="rounded-full bg-primary/10 px-2 py-0.5 font-mono text-[9px] font-bold text-primary uppercase">Required</span>}
                    </div>
                    <p className="text-sm">{body}</p>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-primary/20 bg-primary/5 px-5 py-4">
                <p className="text-sm font-semibold text-foreground mb-1">Why structured fields matter</p>
                <p className="text-sm">The business model field is especially important — it tells the AI whether to scaffold payment flows, subscription logic, marketplace commission handling, or free-tier upgrade gates. The more context you provide, the better the plan.</p>
              </div>

              <h3 className="text-lg font-semibold text-foreground">How to use Idea Mode</h3>
              <ol className="space-y-3 list-decimal list-inside">
                <li>Go to your dashboard and click <strong className="text-foreground">New business</strong></li>
                <li>Select <strong className="text-foreground">Start from an idea</strong></li>
                <li>Fill in the business details — at minimum the Problem and Solution fields</li>
                <li>Click <strong className="text-foreground">Generate business plan</strong></li>
                <li>Atai takes you to the Collaborate page to review and refine before building</li>
              </ol>
            </div>
            <SectionFeedbackInline sectionId="idea-mode" />
          </section>

          {/* ─── CONNECT AN EXISTING BUSINESS ─── */}
          <section id="connect-business" style={{ opacity: isVisible("connect-business") ? 1 : 0.25, transition: "opacity 0.2s" }}>
            <SectionHeader icon={Globe} title="Connect an Existing Business" />
            <div className="space-y-6 text-muted-foreground leading-7">
              <p>
                If you already run a business with a live app — built with <strong className="text-foreground">Cursor, Lovable, Bolt, Replit, v0</strong>, or any other tool — you do not have to rebuild it. Atai reads your public pages, writes an honest first assessment, and then helps you operate and grow the business you already have.
              </p>

              <div className="flex items-start gap-3 rounded-xl border border-primary/25 bg-primary/5 px-5 py-4">
                <CheckCircle2 className="size-5 shrink-0 text-primary mt-0.5" />
                <p className="text-sm leading-6">
                  <strong className="text-foreground">Atai never rebuilds or redeploys your site.</strong> Your application keeps running exactly where it is. Atai reads it, connects to it, and gives you a workspace for the business around it.
                </p>
              </div>

              <h3 className="text-lg font-semibold text-foreground">How to start the connection</h3>
              <ol className="space-y-3 list-decimal list-inside">
                <li>Open <strong className="text-foreground">New business</strong> from your dashboard.</li>
                <li>Choose <strong className="text-foreground">&ldquo;Already running an application?&rdquo;</strong> (or go straight to <Link href="/new/existing" className="text-primary underline">/new/existing</Link>).</li>
                <li>Enter the address of your live app, describe the business in your own words, and pick the goals you care about.</li>
                <li>Press <strong className="text-foreground">Connect</strong>. Atai reads the site and writes the first read.</li>
              </ol>

              <h3 className="text-lg font-semibold text-foreground mt-8">The three setup steps</h3>
              <p>
                A connected business is walked through setup one step at a time. You only see the step you are on, and the next one opens when the current one is finished.
              </p>
              <div className="space-y-3">
                {[
                  {
                    n: "1",
                    title: "Your co-founder's first read",
                    body: "Atai reads your website and your own words, then writes an assessment of what the business does, who it serves, and what to fix first. If the AI engine fails, use Fix the issue to pick another engine, or Try again — you are never charged twice for a finished step.",
                  },
                  {
                    n: "2",
                    title: "Prove the website is yours",
                    body: "Add the meta tag or small verification file Atai gives you to your site, then press Check. A file belongs in the site root (public/ on Vercel and Next.js; public_html on WordPress). Every address you add must be proved or removed — an unproved address blocks other accounts from connecting it.",
                  },
                  {
                    n: "3",
                    title: "Connect your application",
                    body: "Issue a connection key, then let your app call Atai once (the SDK's health.check() handshake). Check now re-reads the status and tells you what it saw.",
                  },
                ].map(({ n, title, body }) => (
                  <div key={n} className="flex gap-4 rounded-lg border border-border bg-card p-4">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 font-mono text-sm font-bold text-primary">{n}</span>
                    <div>
                      <p className="font-medium text-foreground">{title}</p>
                      <p className="mt-1 text-sm leading-6">{body}</p>
                    </div>
                  </div>
                ))}
              </div>

              <h3 className="text-lg font-semibold text-foreground mt-8">After setup: your business workspace</h3>
              <p>
                Once all three steps are done, your workspace opens with <strong className="text-foreground">Overview, Applications, Growth, SEO & conversion, Analytics, Builder, Plan, Money, Settings</strong> and <strong className="text-foreground">Connection</strong>. This is the operate surface for a business that already exists — it never links you back into the build toolchain.
              </p>

              <h3 className="text-lg font-semibold text-foreground mt-8">Applications and teammates</h3>
              <p>
                One business can hold more than one <strong className="text-foreground">application</strong> — for example a marketing site and an internal tool. Each application keeps its own address and scope.
              </p>
              <p>
                You can invite <strong className="text-foreground">teammates</strong> and give each a role: owner, admin, marketer, developer, finance, or viewer. Roles decide what a person can see and change; only the owner can manage money. A member can only grant access they already hold, and a business has exactly one owner.
              </p>

              <h3 className="text-lg font-semibold text-foreground mt-8">What Atai never does</h3>
              <ul className="space-y-2">
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> It does not rebuild, redeploy, or edit your existing codebase.</li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> It does not publish anything or run ads for you.</li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> It does not claim a domain you have not proved, and it never discloses who else has connected a site.</li>
              </ul>
              <p className="text-sm">
                One business belongs to exactly one Atai account. If the site is already connected to another account, you will see a plain message and the address will not be taken from the other owner.
              </p>
            </div>
            <SectionFeedbackInline sectionId="connect-business" />
          </section>

          {/* ─── COLLABORATE & REFINE ─── */}
          <section id="collaborate" style={{ opacity: isVisible("collaborate") ? 1 : 0.25, transition: "opacity 0.2s" }}>
            <SectionHeader icon={Users} title="Collaborate & Refine Your Plan" />
            <div className="space-y-6 text-muted-foreground leading-7">
              <p>
                After analysis completes — for any mode (Idea, Website, or GitHub) — Atai transitions your project to <strong className="text-foreground">Plan Ready</strong> state instead of launching the build immediately. This gives you a chance to review and refine the plan before any credits are spent on the build.
              </p>

              <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 px-5 py-4">
                <p className="text-sm font-semibold text-foreground mb-1">No credits are charged until you click "Submit Plan &amp; Start Building"</p>
                <p className="text-sm">Analysis credits are charged when the plan is generated. Build credits are only reserved when you explicitly approve and launch the build from the Collaborate page.</p>
              </div>

              <h3 className="text-lg font-semibold text-foreground">The Collaborate page</h3>
              <p>The Collaborate page is a split-view interface:</p>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-border bg-card p-5">
                  <p className="font-semibold text-foreground text-sm mb-2">Left panel — Your plan (60%)</p>
                  <ul className="space-y-1.5 text-sm">
                    {["What is being built", "Who the app is for", "Key features", "How users will use the app", "Data the app manages", "How users sign in", "Runtime & Integrations — the Atai capabilities your app will use (AI, messaging, payments, and more)", "Your recorded project preferences"].map(item => (
                      <li key={item} className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-0.5 shrink-0" />{item}</li>
                    ))}
                  </ul>
                  <p className="mt-3 text-xs text-muted-foreground">Written in plain business language — no technical jargon.</p>
                </div>
                <div className="rounded-xl border border-primary/20 bg-primary/5 p-5">
                  <p className="font-semibold text-foreground text-sm mb-2">Right panel — AI Chat (40%)</p>
                  <p className="text-sm mb-3">Chat directly with the AI to refine the plan before building:</p>
                  <ul className="space-y-1.5 text-sm">
                    {["Ask questions about what will be built", "Request changes to features or flows", "Adjust the business model", "Add or remove functionality", "The plan updates in real time"].map(item => (
                      <li key={item} className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-0.5 shrink-0" />{item}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <h3 className="text-lg font-semibold text-foreground">Runtime &amp; Integrations — the plan-to-SDK connection</h3>
              <p>
                When you describe a feature that needs AI, messaging, payments, search, maps or similar, the AI plans it in Atai&apos;s own capability vocabulary and writes it into the <strong className="text-foreground">Runtime &amp; Integrations</strong> plan section. That section isn&apos;t just documentation — the build honors it: the generated application is wired to the official <strong className="text-foreground">@atai-group/sdk</strong> with a project-scoped runtime API key (<code className="rounded bg-muted px-1 font-mono text-xs">ATAI_API_KEY</code>) provisioned automatically, so the features you planned actually call Atai. Curious what your app can call? Read the{" "}
                <Link href="/sdk" className="font-medium text-primary underline-offset-2 hover:underline">Atai SDK &amp; Runtime API reference →</Link>
              </p>

              <h3 className="text-lg font-semibold text-foreground">How to reach the Collaborate page</h3>
              <ol className="space-y-2 list-decimal list-inside">
                <li>After analysis completes, the project enters <strong className="text-foreground">Plan Ready</strong> state</li>
                <li>A <strong className="text-foreground">Review plan</strong> button appears in the project workspace header</li>
                <li>Click it to open the Collaborate page</li>
                <li>Chat with the AI to refine the plan as much as you need</li>
                <li>When satisfied, click <strong className="text-foreground">Submit Plan &amp; Start Building</strong></li>
              </ol>

              <p>
                You can also access the Collaborate page at any time via the workspace action buttons at the top of your project page.
              </p>
            </div>
            <SectionFeedbackInline sectionId="collaborate" />
          </section>

          {/* ─── AI CO-FOUNDER ─── */}
          <section id="cofounder" style={{ opacity: isVisible("cofounder") ? 1 : 0.25, transition: "opacity 0.2s" }}>
            <SectionHeader icon={Users} title="Your AI Co-founder" />
            <div className="space-y-6 text-muted-foreground leading-7">
              <p>
                Your AI co-founder is a dedicated workspace at{" "}
                <Link href="/cofounder" className="text-primary underline">/cofounder</Link>{" "}
                where you can think out loud, ask for advice, and get work moving. It already knows the business you are working on — your setup answers, your plan, and the read of your site — so you do not have to explain everything from scratch.
              </p>

              <h3 className="text-lg font-semibold text-foreground">What it knows</h3>
              <ul className="space-y-2">
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> Your role, revenue goal, customer scale, available time, and whether you want product help or full business help.</li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> The plan, the current state of the business, and the first assessment of your site.</li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> Nothing private: it never reads your credentials.</li>
              </ul>

              <h3 className="text-lg font-semibold text-foreground mt-8">One conversation per scope</h3>
              <p>
                The co-founder keeps a separate conversation for each scope: your whole account, a specific project, or a connected business. Open it from the header, from a business workspace, or with{" "}
                <code className="rounded bg-muted px-1.5 py-0.5 text-xs">/cofounder?scope=business&amp;scopeId=…</code>. The browser never decides which transcript you see — the server resolves the scope and checks that you belong to it.
              </p>

              <h3 className="text-lg font-semibold text-foreground mt-8">What it can do</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  { title: "Explain and advise", body: "Ask why the plan recommends something, what to do this week, or how a page works." },
                  { title: "Revise the plan", body: "Ask for a correction and it can propose a plan change for you to approve." },
                  { title: "Run research and audits", body: "Competitor research and SEO audits are real tools with real costs — it asks before spending." },
                  { title: "Propose tasks", body: "It can suggest next actions; you stay in control of what actually runs." },
                ].map(({ title, body }) => (
                  <div key={title} className="rounded-lg border border-border bg-card p-4">
                    <p className="text-sm font-medium text-foreground">{title}</p>
                    <p className="mt-1 text-sm leading-6">{body}</p>
                  </div>
                ))}
              </div>
              <p className="text-sm">
                On a connected business, build-only tools (request a build, deploy, plan-at-build) are hidden — the co-founder cannot propose work your surface cannot carry out.
              </p>

              <h3 className="text-lg font-semibold text-foreground mt-8">Credits and control</h3>
              <ul className="space-y-2">
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> Each message costs credits based on the engine tier you choose. If your balance is short, you get a clear top-up dialog with the exact gap — not a failed request.</li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> Press Stop and you keep the partial reply you already paid for.</li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> In Settings you can choose the engine, persona, name, background notes, history depth, and which tools it may use. You can only narrow its powers, never widen them beyond your plan.</li>
              </ul>
            </div>
            <SectionFeedbackInline sectionId="cofounder" />
          </section>

          {/* ─── UNDERSTANDING & PLANNING ─── */}
          <section id="understanding" style={{ opacity: isVisible("understanding") ? 1 : 0.25, transition: "opacity 0.2s" }}>
            <SectionHeader icon={Compass} title="Understanding & Planning" />
            <div className="space-y-6 text-muted-foreground leading-7">
              <p>
                After Atai analyzes your starting point, it creates a detailed business and product plan. This is the most important step — it&apos;s where Atai figures out exactly what your product needs.
              </p>

              <h3 className="text-lg font-semibold text-foreground">What the plan includes</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  { title: "Product Type", body: "What kind of product this is — a marketplace, a dashboard, a portfolio, etc." },
                  { title: "Purpose", body: "A clear description of what the product does and who it's for." },
                  { title: "Features", body: "A checklist of capabilities — customer accounts, dashboards, payments, file uploads, and more." },
                  { title: "Data Model", body: "What information the product stores — users, products, orders, and how they relate." },
                  { title: "User Flows", body: "Step-by-step paths customers take through the product." },
                  { title: "Design Direction", body: "Colors, fonts, layout style, and visual approach." },
                ].map(({ title, body }) => (
                  <div key={title} className="rounded-lg border border-border bg-card p-4">
                    <p className="font-medium text-foreground text-sm">{title}</p>
                    <p className="mt-1 text-sm">{body}</p>
                  </div>
                ))}
              </div>

              <p>
                You can review and edit every part of this plan before building. Nothing gets built until you say it&apos;s ready.
              </p>
            </div>
            <SectionFeedbackInline sectionId="understanding" />
          </section>

          {/* ─── EDITING YOUR PLAN ─── */}
          <section id="editing-your-plan" style={{ opacity: isVisible("editing-your-plan") ? 1 : 0.25, transition: "opacity 0.2s" }}>
            <SectionHeader icon={FileText} title="Editing Your Plan" />
            <div className="space-y-6 text-muted-foreground leading-7">
              <p>
                The plan Atai creates is a starting point — not a final answer. You can change anything before building.
              </p>

              <h3 className="text-lg font-semibold text-foreground">What you can edit</h3>
              <ul className="space-y-2">
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> <span><strong className="text-foreground">Enable or disable features</strong> — turn on payments, admin panels, file uploads, or any other capability</span></li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> <span><strong className="text-foreground">Add or remove data types</strong> — define what information your product stores</span></li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> <span><strong className="text-foreground">Change the design direction</strong> — update colors, fonts, and visual style</span></li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> <span><strong className="text-foreground">Modify user flows</strong> — change how customers move through the product</span></li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> <span><strong className="text-foreground">Add custom instructions</strong> — tell Atai about specific requirements or preferences</span></li>
              </ul>

              <p>
                After editing, Atai will update the plan to reflect your changes. You can go back and forth as many times as you need.
              </p>
            </div>
            <SectionFeedbackInline sectionId="editing-your-plan" />
          </section>

          {/* ─── BUILDING ─── */}
          <section id="building" style={{ opacity: isVisible("building") ? 1 : 0.25, transition: "opacity 0.2s" }}>
            <SectionHeader icon={Code2} title="Building Your Product" />
            <div className="space-y-6 text-muted-foreground leading-7">
              <p>
                When you click <strong className="text-foreground">Build</strong>, Atai generates your complete application. This usually takes a few minutes.
              </p>

              <h3 className="text-lg font-semibold text-foreground">What gets built</h3>
              <p>Your application includes everything it needs to work:</p>
              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  "A complete user interface with multiple screens",
                  "Working navigation between pages",
                  "A database to store your application data",
                  "User accounts with sign-up and login",
                  "A backend that handles data and logic",
                  "Responsive design that works on phones and computers",
                  "An API layer connecting the interface to the backend",
                  "Deployment configuration ready to publish",
                ].map((item) => (
                  <div key={item} className="flex items-start gap-2 rounded-lg border border-border bg-card px-3 py-2">
                    <CheckCircle2 className="size-4 text-primary mt-0.5 shrink-0" />
                    <span className="text-sm">{item}</span>
                  </div>
                ))}
              </div>

              <h3 className="text-lg font-semibold text-foreground mt-8">What happens after building</h3>
              <p>Once the build is complete, you can:</p>
              <ul className="space-y-2">
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> Preview your application in a live environment</li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> Open the source code and make changes directly</li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> Send instructions to continue building and adding features</li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> Publish to a web address for anyone to access</li>
              </ul>
            </div>
            <SectionFeedbackInline sectionId="building" />
          </section>

          {/* ─── CODING AGENTS ─── */}
          <section id="coding-agents" style={{ opacity: isVisible("coding-agents") ? 1 : 0.25, transition: "opacity 0.2s" }}>
            <SectionHeader icon={Code2} title="Coding Agents (Cursor, Lovable & GitHub Handoff)" />
            <div className="space-y-6 text-muted-foreground leading-7">
              <p>
                A connected business has a <strong className="text-foreground">Builder</strong> page where Atai writes the brief and hands implementation work to an AI coding agent. You stay in control: Atai prepares the task, you approve it, and only then is it sent.
              </p>

              <div className="flex items-start gap-3 rounded-xl border border-border bg-card px-5 py-4">
                <Shield className="size-5 shrink-0 text-primary mt-0.5" />
                <p className="text-sm leading-6">
                  <strong className="text-foreground">The Builder unlocks after your domain is proved.</strong> Atai will not send work to an agent for a business it has not proved you own.
                </p>
              </div>

              <h3 className="text-lg font-semibold text-foreground">What each provider can do</h3>
              <div className="space-y-3">
                {[
                  { name: "Cursor", body: "Direct Cloud Agents work against your repository and can open a pull request. Paste your own Cursor API key — it is encrypted and never shown in a browser response." },
                  { name: "Lovable", body: "Connects directly over Lovable's MCP server. Register your own Lovable OAuth client, choose a project, then send work and track its status. A Business or Enterprise Lovable workspace is required." },
                  { name: "GitHub, Replit, Bolt, v0, Copilot, Windsurf", body: "These receive a structured GitHub Issue in your connected repository. Atai does not claim remote control it does not have." },
                ].map(({ name, body }) => (
                  <div key={name} className="rounded-lg border border-border bg-card p-4">
                    <p className="text-sm font-medium text-foreground">{name}</p>
                    <p className="mt-1 text-sm leading-6">{body}</p>
                  </div>
                ))}
              </div>

              <h3 className="text-lg font-semibold text-foreground mt-8">How a task runs</h3>
              <ol className="space-y-3 list-decimal list-inside">
                <li>Atai reads your business and the repository, then writes a structured implementation prompt.</li>
                <li>You review and approve the task.</li>
                <li>Atai dispatches it to the provider and tracks the run.</li>
                <li>When the agent finishes, the task moves to <strong className="text-foreground">awaiting review</strong>. You accept the change to complete it.</li>
              </ol>

              <h3 className="text-lg font-semibold text-foreground mt-8">Costs and autopilot</h3>
              <ul className="space-y-2">
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> Creating a prompt and queueing a task each cost credits. Both are refunded if creation or dispatch fails.</li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> <strong className="text-foreground">Autopilot</strong> is an opt-in switch per connection. Leave it off and every task waits for your approval.</li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> You can connect more than one provider and choose which one is the default.</li>
              </ul>
              <p className="text-sm">
                Open it from <strong className="text-foreground">Business → Builder</strong>, or read the connection guide Atai generates for your app in <strong className="text-foreground">Business → Settings</strong>.
              </p>
            </div>
            <SectionFeedbackInline sectionId="coding-agents" />
          </section>

          {/* ─── AUTONOMOUS AGENTS ─── */}
          <section id="autonomous-agents" style={{ opacity: isVisible("autonomous-agents") ? 1 : 0.25, transition: "opacity 0.2s" }}>
            <SectionHeader icon={Bot} title="Autonomous Agents" />
            <div className="space-y-6 text-muted-foreground leading-7">
              <p>
                An autonomous agent reads one business and writes a report while you are away. It is <strong className="text-foreground">read-only by design</strong>: no tool builds, deploys, publishes, spends or changes a record. You keep every decision.
              </p>

              <div className="flex items-start gap-3 rounded-xl border border-border bg-card px-5 py-4">
                <Shield className="size-5 shrink-0 text-primary mt-0.5" />
                <p className="text-sm leading-6">
                  <strong className="text-foreground">Agents are included from Scale.</strong> A locked plan shows a sealed cover and keeps the agents you already have; nothing new runs until the plan includes them.
                </p>
              </div>

              <h3 className="text-lg font-semibold text-foreground">The five kinds</h3>
              <div className="space-y-3">
                {[
                  { name: "Start", body: "Launch readiness. Finds what blocks launch, what is merely unfinished, and the smallest next step." },
                  { name: "Scout", body: "Opportunity discovery. Finds market, competitor and customer opportunities with evidence." },
                  { name: "Optimize", body: "Improvement. Finds the highest-impact conversion, SEO and operational fixes, ranked by impact and effort." },
                  { name: "Watch", body: "Change detection. Reports a drop, a break, a failed connection, a stalled step or a new risk — and says plainly when nothing changed." },
                  { name: "Brief", body: "A short, prioritized brief of where the business stands, what changed and the three things that matter most now." },
                ].map(({ name, body }) => (
                  <div key={name} className="rounded-lg border border-border bg-card p-4">
                    <p className="text-sm font-medium text-foreground">{name}</p>
                    <p className="mt-1 text-sm leading-6">{body}</p>
                  </div>
                ))}
              </div>

              <h3 className="text-lg font-semibold text-foreground mt-8">When it runs</h3>
              <ul className="space-y-2">
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> Choose <strong className="text-foreground">only when I run it</strong>, or a recurring schedule: hourly, daily, weekly, or a custom interval from 1 to 168 hours.</li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> A recurring agent starts its first run when you create it. Atai&apos;s scheduler wakes at least daily, so an hourly or custom schedule is best-effort: a run can start later than the hour you picked.</li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> Pause an agent at any time. Resuming schedules its next run immediately.</li>
              </ul>

              <h3 className="text-lg font-semibold text-foreground mt-8">What a report contains</h3>
              <p>
                Every report has a summary, findings with a severity and the evidence behind them, and a ranked list of next steps. Each run reads the agent&apos;s previous report, so <strong className="text-foreground">Watch</strong> and <strong className="text-foreground">Brief</strong> tell you what changed instead of repeating the same description.
              </p>
              <p>
                A scheduled report can email you when it lands; turn that off per agent in its settings. Every completed report also appears in the dashboard&apos;s <strong className="text-foreground">Latest agent reports</strong> card and in the notification centre. Manual runs never email because you are already watching.
              </p>

              <h3 className="text-lg font-semibold text-foreground mt-8">Export, compare and share</h3>
              <ul className="space-y-2">
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> <strong className="text-foreground">Export</strong> downloads the selected report as Markdown.</li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> <strong className="text-foreground">Compare</strong> diffs two completed reports. Findings are matched by title; a changed severity or detail counts as changed, not new.</li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> <strong className="text-foreground">Share</strong> creates a read-only link that expires in 30 days and can be revoked. The link never shows your objective, email or internal ids.</li>
              </ul>

              <h3 className="text-lg font-semibold text-foreground mt-8">Cost</h3>
              <p>
                A run costs the number of credits shown in the create dialog and on the agent page. A failed run is refunded. Creating an agent is free.
              </p>
              <p className="text-sm">
                Open <strong className="text-foreground">Agents</strong> from the dashboard, or follow a report link at <span className="font-mono text-foreground">/agents/&lt;id&gt;?run=&lt;runId&gt;</span>.
              </p>
            </div>
            <SectionFeedbackInline sectionId="autonomous-agents" />
          </section>

          {/* ─── DATABASE MANAGER ─── */}
          <section id="database-manager" style={{ opacity: isVisible("database-manager") ? 1 : 0.25, transition: "opacity 0.2s" }}>
            <SectionHeader icon={Database} title="Database Manager" />
            <div className="space-y-6 text-muted-foreground leading-7">
              <p>
                Every application Atai builds comes with a live database. The Database Manager lets you browse tables, view records, create new entries, edit existing ones, and delete data — all without touching code or writing SQL.
              </p>

              <h3 className="text-lg font-semibold text-foreground">How to access the Database Manager</h3>
              <ol className="space-y-3 list-decimal list-inside">
                <li>Open any built project from your dashboard</li>
                <li>Click the <strong className="text-foreground">Database</strong> button in the project header</li>
                <li>You&apos;ll see all the tables your app uses, with their field schemas</li>
                <li>Click any table to browse and manage its records</li>
              </ol>

              <h3 className="text-lg font-semibold text-foreground">What you can do</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  { title: "Browse Tables", desc: "See all your database tables with their field types, relations, and record counts." },
                  { title: "View Records", desc: "Paginated grid view of all records. Supports filtering by any field and sorting in either direction." },
                  { title: "Create Records", desc: "Add new rows directly from the browser — no code needed. All field types are supported." },
                  { title: "Edit Records", desc: "Click any row to edit its fields inline. Changes are saved immediately to the live database." },
                  { title: "Delete Records", desc: "Remove individual records with a confirmation step to prevent accidental deletions." },
                  { title: "Schema View", desc: "See field names, types, and relationships. Understand your data model at a glance." },
                ].map(({ title, desc }) => (
                  <div key={title} className="rounded-lg border border-border bg-card p-4">
                    <p className="text-sm font-semibold text-foreground">{title}</p>
                    <p className="mt-1 text-sm">{desc}</p>
                  </div>
                ))}
              </div>

              <h3 className="text-lg font-semibold text-foreground">Field types</h3>
              <p>The database manager displays every field type with its own colour and icon so you can instantly tell what kind of data each column holds:</p>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  { type: "string", color: "bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-200 dark:border-blue-800", icon: "fa-font" },
                  { type: "number", color: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800", icon: "fa-hashtag" },
                  { type: "date", color: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800", icon: "fa-calendar" },
                  { type: "boolean", color: "bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border-indigo-200 dark:border-indigo-800", icon: "fa-toggle-on" },
                  { type: "options", color: "bg-purple-500/10 text-purple-700 dark:text-purple-400 border-purple-200 dark:border-purple-800", icon: "fa-list" },
                  { type: "file", color: "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-800", icon: "fa-file" },
                  { type: "long-string", color: "bg-sky-500/10 text-sky-700 dark:text-sky-400 border-sky-200 dark:border-sky-800", icon: "fa-align-left" },
                  { type: "objectReference", color: "bg-orange-500/10 text-orange-700 dark:text-orange-400 border-orange-200 dark:border-orange-800", icon: "fa-link" },
                ].map(({ type, color, icon }) => (
                  <div key={type} className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${color}`}>
                    <i className={`fa-solid ${icon} text-[10px]`} />
                    <span className="font-mono">{type}</span>
                  </div>
                ))}
              </div>

              <div className="flex items-center gap-3 rounded-xl border border-border bg-card px-5 py-4">
                <Database className="size-5 shrink-0 text-primary" />
                <p className="text-sm">
                  The Database Manager is available at{" "}
                  <span className="font-mono text-xs text-foreground bg-muted px-1.5 py-0.5 rounded">
                    /project/[id]/database
                  </span>{" "}
                  for any project that has been built.
                </p>
              </div>
            </div>
            <SectionFeedbackInline sectionId="database-manager" />
          </section>

          {/* ─── WORKSPACE ─── */}
          <section id="workspace" style={{ opacity: isVisible("workspace") ? 1 : 0.25, transition: "opacity 0.2s" }}>
            <SectionHeader icon={Puzzle} title="Working With Your Application" />
            <div className="space-y-6 text-muted-foreground leading-7">
              <p>
                After your application is built, the workspace gives you full control. You can keep building, modify the code, or send instructions to add new features.
              </p>

              <h3 className="text-lg font-semibold text-foreground">The workspace includes</h3>
              <ul className="space-y-2">
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> <span><strong className="text-foreground">Live preview</strong> — see your application running in real time</span></li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> <span><strong className="text-foreground">Source code viewer</strong> — browse and edit the generated code</span></li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> <span><strong className="text-foreground">Instruction bar</strong> — describe changes you want and Atai will implement them</span></li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> <span><strong className="text-foreground">Database manager</strong> — view and manage your application&apos;s data directly</span></li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> <span><strong className="text-foreground">Deployment controls</strong> — publish, unpublish, and manage your live application</span></li>
              </ul>

              <h3 className="text-lg font-semibold text-foreground mt-8">Sending instructions</h3>
              <p>Use the instruction bar to describe changes in plain language. Atai will implement them for you. Some examples:</p>
              <div className="space-y-2">
                {[
                  "Add a search bar to the dashboard",
                  "Change the color scheme to blue and white",
                  "Add a settings page where users can update their profile",
                  "Create a report page that shows monthly sales data",
                  "Add email notifications when a new order comes in",
                ].map((example) => (
                  <div key={example} className="rounded-lg border border-border bg-card px-4 py-2.5 font-mono text-sm text-muted-foreground">
                    &quot;{example}&quot;
                  </div>
                ))}
              </div>
            </div>
            <SectionFeedbackInline sectionId="workspace" />
          </section>

          {/* ─── PUBLISHING ─── */}
          <section id="publishing" style={{ opacity: isVisible("publishing") ? 1 : 0.25, transition: "opacity 0.2s" }}>
            <SectionHeader icon={Upload} title="Publishing & Domains" />
            <div className="space-y-6 text-muted-foreground leading-7">
              <p>
                Once your application is ready, you can publish it to the web so anyone can access it. Atai offers two publishing options.
              </p>

              <h3 className="text-lg font-semibold text-foreground">Free Subdomain</h3>
              <p>
                Every published application gets a free web address. This is free forever, includes automatic security (HTTPS), and works instantly — no setup required.
              </p>

              <h3 className="text-lg font-semibold text-foreground mt-8">Custom Domain</h3>
              <p>
                Connect your own domain name (like <strong className="text-foreground">yourapp.com</strong>) for a professional, branded experience. You&apos;ll need to update a few settings at your domain provider — Atai walks you through it step by step.
              </p>

              <h3 className="text-lg font-semibold text-foreground mt-8">How to publish</h3>
              <ol className="space-y-3 list-decimal list-inside">
                <li>Open your project and click <strong className="text-foreground">Publish</strong></li>
                <li>Choose between a free subdomain or a custom domain</li>
                <li>For custom domains, follow the DNS setup instructions</li>
                <li>Your application goes live within minutes</li>
              </ol>
            </div>
            <SectionFeedbackInline sectionId="publishing" />
          </section>

          {/* ─── GROWTH & ANALYTICS ─── */}
          <section id="growth" style={{ opacity: isVisible("growth") ? 1 : 0.25, transition: "opacity 0.2s" }}>
            <SectionHeader icon={Megaphone} title="Growth, Studio & Analytics" />
            <div className="space-y-6 text-muted-foreground leading-7">
              <p>
                Growth is where the read of your business turns into customers. A connected business has <strong className="text-foreground">Studio</strong>, <strong className="text-foreground">Social</strong>, <strong className="text-foreground">SEO &amp; conversion</strong> and <strong className="text-foreground">Analytics</strong> inside its own workspace, all reusing the assessment you already paid for. A built app has the same growth tools inside its project workspace.
              </p>

              <h3 className="text-lg font-semibold text-foreground">What you will find</h3>
              <div className="space-y-3">
                {[
                  { title: "What to fix first", body: "Your assessment's priorities, ordered by what holds the business back most, with a link to work on each one where Atai can actually carry it out." },
                  { title: "Your site reading", body: "The pages Atai actually read, page by page, so every piece of advice can be traced back to real evidence." },
                  { title: "SEO audit", body: "Audits the address Atai may audit — your proved domain or your deployed app — and returns a prioritized list of fixes. The price is quoted before it runs and refunded if it fails." },
                  { title: "Suggestion files", body: `Ask the SEO Specialist for a full fix file on one page, the whole site, or a focused question. Each file is one message at ${billing.aiMessageCosts.seoSpecialist} credits, quoted before it starts. A retry is a new message, and a run that produces nothing usable is refunded automatically — a failed attempt never costs you twice.` },
                  { title: "Product analytics", body: "Only once your app reports events. Install the snippet, use a publishable key, or call atai.analytics in @atai-group/sdk 1.1.1; Atai then shows sessions, pages, journeys, time on page, entry and exit pages, referrer addresses, conversions and where people stop. Each list is a ranked bar with its share, and when no external referrers exist the card says so instead of showing an empty table. No numbers are invented." },
                  { title: "Studio", body: "Create copy, emails, social posts, timelines, images, voiceovers and videos in your own voice, grounded in the business Atai read. The same Studio appears in a connected-business workspace and a built-app workspace — it is one component, not two products." },
                  { title: "Social publishing", body: "Connect any of the 15 supported networks — LinkedIn, X, Facebook, Instagram, YouTube, TikTok, Threads, Pinterest, Reddit, Discord, Slack, Bluesky, Mastodon, Google Business and Snapchat. After a Studio result, choose accounts, adjust the caption, add a destination where the network needs one, then publish or schedule. Nothing is posted until you confirm it." },
                  { title: "Ads and campaigns", body: "Plan campaigns and prepare ad work. Atai drafts; you approve, publish, and pay on the ad platform yourself." },
                  { title: "Competitor research", body: "Live web research on the names you give, saved as a report with its evidence." },
                ].map(({ title, body }) => (
                  <div key={title} className="rounded-lg border border-border bg-card p-4">
                    <p className="text-sm font-medium text-foreground">{title}</p>
                    <p className="mt-1 text-sm leading-6">{body}</p>
                  </div>
                ))}
              </div>

              <div className="flex items-start gap-3 rounded-xl border border-border bg-card px-5 py-4">
                <CheckCircle2 className="size-5 shrink-0 text-primary mt-0.5" />
                <p className="text-sm leading-6">
                  <strong className="text-foreground">A site Atai does not host is measured honestly.</strong> If your app is not yet reporting events, the analytics panel shows an install step — not a grid of zeroes. A number appears only when a real visitor reported one.
                </p>
              </div>

              <div className="flex items-start gap-3 rounded-xl border border-border bg-card px-5 py-4">
                <FileText className="size-5 shrink-0 text-primary mt-0.5" />
                <p className="text-sm leading-6">
                  <strong className="text-foreground">A suggestion file is a document, not a chat reply.</strong> While it is being written the button shows progress and cannot be pressed twice, so a slow reply is never started again. The file opens in its own panel on a desktop and scrolls with the page on a phone, so a long plan is readable anywhere.
                </p>
              </div>

              <h3 className="text-lg font-semibold text-foreground mt-8">Where it lives</h3>
              <ul className="space-y-2">
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> Connected business: <strong className="text-foreground">Studio</strong>, <strong className="text-foreground">Social</strong>, <strong className="text-foreground">SEO &amp; conversion</strong> and <strong className="text-foreground">Analytics</strong> in the business rail.</li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> Built app: <strong className="text-foreground">Market &amp; grow</strong>, <strong className="text-foreground">Studio</strong>, <strong className="text-foreground">Social</strong>, <strong className="text-foreground">Ads</strong>, <strong className="text-foreground">Campaigns</strong> and <strong className="text-foreground">Competition</strong> in the workspace.</li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> Deeper guidance: the <Link href="/docs/growth-marketing" className="text-primary underline">Growth &amp; Marketing playbook</Link> and the <Link href="/docs/analytics" className="text-primary underline">Product analytics guide with screenshots</Link>.</li>
              </ul>
            </div>
            <SectionFeedbackInline sectionId="growth" />
          </section>

          {/* ─── CREDITS ─── */}
          <section id="credits" style={{ opacity: isVisible("credits") ? 1 : 0.25, transition: "opacity 0.2s" }}>
            <SectionHeader icon={CreditCard} title="Credits & Billing" />
            <div className="space-y-6 text-muted-foreground leading-7">
              <p>
                Atai uses a credit system. Credits are spent when Atai analyzes websites, generates plans, and builds applications.
                Explorer is free. Starter, Premium Starter, Growth, Scale and Enterprise include a monthly credit allowance and can be billed monthly or annually; you can also buy permanent credit packs that never expire.
                The amounts below are standard defaults — the <Link href="/pricing" className="font-medium text-primary underline-offset-2 hover:underline">Pricing page</Link> and your build confirmation dialog always show the current numbers.
              </p>

              <h3 className="text-lg font-semibold text-foreground">How credits work</h3>
              <ul className="space-y-2">
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> <span><strong className="text-foreground">Subscription & permanent credits</strong> — monthly plans plus one-time credit packs</span></li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> <span><strong className="text-foreground">{rewards.welcomeBonus.toLocaleString()} free credits</strong> — every new account starts with credits to try Atai</span></li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> <span><strong className="text-foreground">Buy more anytime</strong> — purchase permanent credit packs or subscribe through secure checkout</span></li>
              </ul>

              <h3 className="text-lg font-semibold text-foreground mt-8">What costs credits</h3>
              <div className="grid gap-2 sm:grid-cols-2">
                {[
                  { action: "Website analysis (scrape)", cost: mirrorPipelineCosts.scrapeCost },
                  { action: "Plan generation", cost: mirrorPipelineCosts.planCost },
                  { action: "Deep crawl", cost: mirrorPipelineCosts.deepCrawlCost },
                  { action: "Simple application build", cost: buildTierCosts.simple },
                  { action: "Medium application build", cost: buildTierCosts.medium },
                  { action: "Complex application build", cost: buildTierCosts.complex },
                  { action: "Publish / deploy", cost: deploymentCosts.deployCost },
                  { action: "SEO Specialist message or suggestion file", cost: billing.aiMessageCosts.seoSpecialist },
                ].map(({ action, cost }) => (
                  <div key={action} className="flex items-center justify-between rounded-lg border border-border bg-card px-4 py-3">
                    <span className="text-sm font-medium text-foreground">{action}</span>
                    <span className="font-mono text-sm text-primary">{cost.toLocaleString()} credits</span>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-border bg-card px-5 py-4">
                <p className="text-sm leading-6">
                  <strong className="text-foreground">AI messages are charged per message.</strong> Co-founder and SEO Specialist replies are priced when you send them, and the price is shown first. A retry is a new message. A reply that fails before any text arrives, or a suggestion file that is replaced before it finishes, is refunded automatically — and a duplicated run of the same request is never billed twice.
                </p>
              </div>

              <div className="flex items-center gap-3 rounded-xl border border-primary/30 bg-primary/5 px-5 py-4">
                <DollarSign className="size-5 shrink-0 text-primary" />
                <p className="text-sm">
                  See full plan pricing, credit packs, and hosting options on the{" "}
                  <Link href="/pricing" className="font-medium text-primary underline-offset-2 hover:underline">Pricing page →</Link>
                  {" "}or compare modes on the{" "}
                  <Link href="/modes-comparison" className="font-medium text-primary underline-offset-2 hover:underline">Modes Comparison page →</Link>
                </p>
              </div>

              <h3 className="text-lg font-semibold text-foreground mt-8">Build cost tiers</h3>
              <p>Atai automatically classifies your project into one of three tiers based on the complexity of its specification:</p>
              <ul className="space-y-2">
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> <span><strong className="text-foreground">Simple</strong> — straightforward apps with basic pages and minimal logic</span></li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> <span><strong className="text-foreground">Medium</strong> — multi-page apps with authentication, data models, and dashboards</span></li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> <span><strong className="text-foreground">Complex</strong> — advanced apps with multiple features, integrations, admin panels, and payments</span></li>
              </ul>
            </div>
            <SectionFeedbackInline sectionId="credits" />
          </section>

          {/* ─── APPEARANCE ─── */}
          <section id="appearance" style={{ opacity: isVisible("appearance") ? 1 : 0.25, transition: "opacity 0.2s" }}>
            <SectionHeader icon={Settings} title="Themes & Appearance" />
            <div className="space-y-6 text-muted-foreground leading-7">
              <p>
                Atai supports five visual themes. Your preference is saved automatically and synced across devices when you&apos;re signed in.
              </p>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {[
                  { name: "System", desc: "Follows your OS preference — dark when your OS is dark, light when it's light.", badge: "Default" },
                  { name: "Dark", desc: "True neutral dark background. High contrast, easy on the eyes in low light.", badge: null },
                  { name: "Light", desc: "Clean pure-white background. Great for bright environments.", badge: null },
                  { name: "Light Blue", desc: "Soft blue-tinted light theme. A cooler alternative to plain white.", badge: null },
                  { name: "Glass", desc: "Glassmorphism — translucent, frosted-glass surfaces with backdrop-blur. Vivid and modern.", badge: "Visual" },
                ].map(({ name, desc, badge }) => (
                  <div key={name} className="rounded-xl border border-border bg-card p-4">
                    <div className="flex items-center gap-2 mb-2">
                      <p className="font-semibold text-foreground text-sm">{name}</p>
                      {badge && <span className="rounded-full bg-primary/10 px-2 py-0.5 font-mono text-[9px] font-bold text-primary uppercase">{badge}</span>}
                    </div>
                    <p className="text-sm">{desc}</p>
                  </div>
                ))}
              </div>

              <h3 className="text-lg font-semibold text-foreground">How to change your theme</h3>
              <ol className="space-y-2 list-decimal list-inside">
                <li>Click the theme icon button in the top navigation bar (any page)</li>
                <li>Select your preferred theme from the dropdown</li>
                <li>The theme applies instantly — no page reload needed</li>
                <li>Or go to <Link href="/settings/appearance" className="font-medium text-primary hover:underline">Settings → Appearance</Link> for a full preview of each theme</li>
              </ol>

              <div className="rounded-xl border border-border bg-card px-5 py-4">
                <p className="text-sm font-semibold text-foreground mb-1">Theme persistence</p>
                <ul className="space-y-1.5 text-sm">
                  <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-0.5 shrink-0" />Saved to <code className="rounded bg-muted px-1 font-mono text-xs">atai:theme</code> in your browser localStorage immediately</li>
                  <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-0.5 shrink-0" />Synced to your account in the database when signed in</li>
                  <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-0.5 shrink-0" />Loaded from your account on next login — works across devices</li>
                </ul>
              </div>
            </div>
            <SectionFeedbackInline sectionId="appearance" />
          </section>

          {/* ─── ACCOUNT ─── */}
          <section id="account" style={{ opacity: isVisible("account") ? 1 : 0.25, transition: "opacity 0.2s" }}>
            <SectionHeader icon={Settings} title="Account & Settings" />
            <div className="space-y-6 text-muted-foreground leading-7">
              <h3 className="text-lg font-semibold text-foreground">Managing your account</h3>
              <ul className="space-y-2">
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> <span><strong className="text-foreground">Profile</strong> — update your name, profile picture, and display preferences</span></li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> <span><strong className="text-foreground">Security</strong> — change your password, manage active sessions, and update your email</span></li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> <span><strong className="text-foreground">Billing</strong> — view your credit balance, transaction history, and top up credits</span></li>
              </ul>

              <h3 className="text-lg font-semibold text-foreground mt-8">Refer and earn</h3>
              <p>
                Invite friends to Atai and both sides earn bonus credits. Someone who joins through your link receives{" "}
                <strong className="text-foreground">{rewards.referralSignupBonus.toLocaleString()} bonus credits</strong>. You receive{" "}
                <strong className="text-foreground">{rewards.referralVerificationReward.toLocaleString()} credits</strong> when they verify their account, plus{" "}
                <strong className="text-foreground">{rewards.referralMilestoneReward.toLocaleString()} credits</strong> when their successful builds reach{" "}
                {rewards.referralMilestoneThreshold.toLocaleString()} eligible credits. Share your link from the{" "}
                <strong className="text-foreground">Refer &amp; Earn</strong> page in your account menu, or read the{" "}
                <a href="/referral-program" className="text-primary underline">referral program guide</a>.
              </p>
            </div>
            <SectionFeedbackInline sectionId="account" />
          </section>

          {/* ─── GITHUB INTEGRATION ─── */}
          <section id="github" style={{ opacity: isVisible("github") ? 1 : 0.25, transition: "opacity 0.2s" }}>
            <SectionHeader icon={GitCompare} title="GitHub Integration" />
            <div className="space-y-6 text-muted-foreground leading-7">
              <p>
                Connect your GitHub account to unlock powerful version control features for your Atai projects. GitHub integration enables automatic code pushing and building from existing repositories.
              </p>

              <h3 className="text-lg font-semibold text-foreground">What is GitHub integration?</h3>
              <p>
                GitHub integration allows you to link your Atai projects with your GitHub repositories. Once connected, you can:
              </p>
              <ul className="space-y-2">
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> <span><strong className="text-foreground">Auto-push to GitHub</strong> — Automatically push your built application code to a GitHub repository after each successful build</span></li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> <span><strong className="text-foreground">Build from existing repos</strong> — Use an existing GitHub repository as the source for AI analysis and application generation</span></li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> <span><strong className="text-foreground">Version control</strong> — Track all changes to your project code with full git history</span></li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> <span><strong className="text-foreground">Team collaboration</strong> — Share your code with team members or contributors through GitHub</span></li>
              </ul>

              <h3 className="text-lg font-semibold text-foreground mt-8">How to connect GitHub</h3>
              <p><strong className="text-foreground">Step 1: Connect your GitHub account</strong></p>
              <ul className="space-y-2">
                <li>• Go to <strong className="text-foreground">Settings → Profile</strong></li>
                <li>• Scroll to the <strong className="text-foreground">Connected Services</strong> section</li>
                <li>• Click <strong className="text-foreground">Connect GitHub</strong></li>
                <li>• Sign in with your GitHub account and authorize Atai</li>
              </ul>

              <p className="mt-6"><strong className="text-foreground">Step 2: Enable integration for a project</strong></p>
              <ul className="space-y-2">
                <li>• Open any project workspace</li>
                <li>• Click the <strong className="text-foreground">GitHub</strong> button in the top action bar</li>
                <li>• Choose your integration mode (see below)</li>
                <li>• Select or create a repository</li>
                <li>• Click <strong className="text-foreground">Connect</strong></li>
              </ul>

              <h3 className="text-lg font-semibold text-foreground mt-8">Integration modes</h3>

              <div className="rounded-lg border border-border bg-card p-5 mt-4">
                <h4 className="text-sm font-semibold text-foreground mb-3">📤 Push to GitHub (Auto-push mode)</h4>
                <p className="text-sm">
                  Automatically push your built application code to a GitHub repository after each successful build. Perfect for:
                </p>
                <ul className="mt-2 space-y-1 text-sm">
                  <li>• Backing up your code</li>
                  <li>• Tracking changes over time</li>
                  <li>• Deploying to external hosting (Vercel, Netlify, etc.)</li>
                  <li>• Sharing with team members</li>
                </ul>
              </div>

              <div className="rounded-lg border border-border bg-card p-5 mt-4">
                <h4 className="text-sm font-semibold text-foreground mb-3">📖 Build from repo (Source mode)</h4>
                <p className="text-sm">
                  Use an existing GitHub repository as the starting point for AI analysis. The AI will:
                </p>
                <ul className="mt-2 space-y-1 text-sm">
                  <li>• Read your README and code files</li>
                  <li>• Analyze your application structure</li>
                  <li>• Generate a specification based on your existing codebase</li>
                  <li>• Build or enhance the application</li>
                </ul>
                <p className="mt-3 text-sm">
                  Great for migrating existing projects or building on top of starter templates.
                </p>
              </div>

              <h3 className="text-lg font-semibold text-foreground mt-8">Managing your repositories</h3>
              <p>
                When connecting GitHub, you can:
              </p>
              <ul className="space-y-2">
                <li>• Select from your existing GitHub repositories</li>
                <li>• Create new repositories directly from Atai</li>
                <li>• Choose which branch to push to (default: main)</li>
                <li>• View push history and commit links</li>
                <li>• Disconnect at any time</li>
              </ul>

              <h3 className="text-lg font-semibold text-foreground mt-8">Benefits of GitHub integration</h3>
              <div className="grid gap-3 sm:grid-cols-2 mt-4">
                <div className="rounded-lg border border-green-500/30 bg-green-500/5 p-4">
                  <p className="font-semibold text-sm text-green-600 dark:text-green-400 mb-2">✓ Version History</p>
                  <p className="text-xs text-muted-foreground">Track every change with full git commit history</p>
                </div>
                <div className="rounded-lg border border-blue-500/30 bg-blue-500/5 p-4">
                  <p className="font-semibold text-sm text-blue-600 dark:text-blue-400 mb-2">✓ Collaboration</p>
                  <p className="text-xs text-muted-foreground">Share code with team members effortlessly</p>
                </div>
                <div className="rounded-lg border border-purple-500/30 bg-purple-500/5 p-4">
                  <p className="font-semibold text-sm text-purple-600 dark:text-purple-400 mb-2">✓ Backup & Safety</p>
                  <p className="text-xs text-muted-foreground">Your code is safely stored on GitHub</p>
                </div>
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-4">
                  <p className="font-semibold text-sm text-amber-600 dark:text-amber-400 mb-2">✓ External Deployment</p>
                  <p className="text-xs text-muted-foreground">Deploy to Vercel, Netlify, or any git-based host</p>
                </div>
              </div>

              <h3 className="text-lg font-semibold text-foreground mt-8">Frequently asked questions</h3>
              <div className="space-y-4 mt-4">
                <div>
                  <p className="font-semibold text-foreground text-sm">Do I need a GitHub account?</p>
                  <p className="text-sm mt-1">Yes. You need a free GitHub account to use this feature. Sign up at <a href="https://github.com/signup" target="_blank" rel="noreferrer" className="text-primary hover:underline">github.com/signup</a></p>
                </div>
                <div>
                  <p className="font-semibold text-foreground text-sm">Can I use private repositories?</p>
                  <p className="text-sm mt-1">Yes. Atai supports both public and private repositories. Your code remains private if your repository is private.</p>
                </div>
                <div>
                  <p className="font-semibold text-foreground text-sm">What happens if I disconnect?</p>
                  <p className="text-sm mt-1">Disconnecting stops future auto-pushes but doesn't delete any code already in your GitHub repository. Your git history remains intact.</p>
                </div>
                <div>
                  <p className="font-semibold text-foreground text-sm">Can I connect multiple projects to the same repo?</p>
                  <p className="text-sm mt-1">Yes, but we recommend using different repositories or branches for each project to avoid conflicts.</p>
                </div>
              </div>
            </div>
            <SectionFeedbackInline sectionId="github" />
          </section>

          {/* ─── GUIDED TOURS ─── */}
          <section id="tours" style={{ opacity: isVisible("tours") ? 1 : 0.25, transition: "opacity 0.2s" }}>
            <SectionHeader icon={BookOpen} title="Guided Tours" />
            <div className="space-y-6 text-muted-foreground leading-7">
              <p>
                Guided tours are short, interactive walkthroughs that run on the real product — not on a demo. Each tour moves a spotlight across the screen, explains one decision at a time, and lets you move at your own pace. Open them any time at{" "}
                <Link href="/tours" className="text-primary underline">/tours</Link>, or when Atai offers one in context.
              </p>

              <h3 className="text-lg font-semibold text-foreground">Tours you can take</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  "Welcome to Atai",
                  "Where everything is",
                  "Create your first business",
                  "Connect your existing business",
                  "Understand your business workspace",
                  "Working with your AI co-founder and teams",
                  "Hosting and managing your application",
                  "Market, marketing and advertising",
                  "Your business finances",
                  "Competition and positioning",
                  "Application intelligence",
                  "Business lessons and resources",
                ].map((title) => (
                  <div key={title} className="flex items-start gap-2 rounded-lg border border-border bg-card p-3">
                    <CheckCircle2 className="size-4 text-primary mt-0.5 shrink-0" />
                    <span className="text-sm">{title}</span>
                  </div>
                ))}
              </div>

              <h3 className="text-lg font-semibold text-foreground mt-8">How they behave</h3>
              <ul className="space-y-2">
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> Progress is saved to your account, so you can stop and resume later.</li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> A tour never clicks anything that spends credits, charges money, publishes, or deletes. Those steps are explained, and you operate them yourself.</li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> Tours only appear for features that are switched on for your account — you will never be shown a walkthrough of a page you cannot open.</li>
              </ul>
              <p className="text-sm">
                Prefer reading? The <Link href="/docs/onboarding" className="text-primary underline">extended onboarding guide</Link> covers the same ground in words.
              </p>
            </div>
            <SectionFeedbackInline sectionId="tours" />
          </section>

          {/* ─── REFRESH ─── */}
          <section id="refresh" style={{ opacity: isVisible("refresh") ? 1 : 0.25, transition: "opacity 0.2s" }}>
            <SectionHeader icon={RefreshCw} title="Updating the Workspace" />
            <div className="space-y-6 text-muted-foreground leading-7">
              <p>
                The <strong className="text-foreground">Update</strong> button sits in the top bar next to Tours and Help. It is a deliberate
                refresh: it asks Atai to re-read the data this workspace shares and then render the current page again.
              </p>

              <h3 className="text-lg font-semibold text-foreground">What it refreshes</h3>
              <ul className="space-y-2">
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> Your session, including the current credit balance.</li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> Your project list and the connected-business list on the dashboard.</li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> The open business&apos;s snapshot, when you are inside a connected business.</li>
                <li className="flex items-start gap-2"><CheckCircle2 className="size-4 text-primary mt-1 shrink-0" /> The server-rendered page itself, so server-side data is read again.</li>
              </ul>

              <h3 className="text-lg font-semibold text-foreground">The three-minute cooldown</h3>
              <p>
                After you press Update the button locks for three minutes and shows a countdown such as <span className="font-mono text-foreground">2:41</span>.
                The cooldown keeps a single founder from turning the button into a polling loop against the database. It is not a punishment:
                the background refresh for your session and open business still runs, and anything that changes the data (creating, deleting, editing) refreshes it immediately.
              </p>
              <p>
                The button only reads. It never spends credits, builds, deploys, publishes or changes your data. If the button is counting down,
                wait for it to return before pressing it again.
              </p>

              <h3 className="text-lg font-semibold text-foreground">When to use it</h3>
              <p>
                Use it after a change made in another tab or on another device, after a teammate updates a business, or when a list looks stale.
                Build progress has its own automatic polling, so you do not need to press Update while something is building.
              </p>
            </div>
            <SectionFeedbackInline sectionId="refresh" />
          </section>

          {/* ─── FAQ ─── */}
          <section id="faq" style={{ opacity: isVisible("faq") ? 1 : 0.25, transition: "opacity 0.2s" }}>
            <SectionHeader icon={HelpCircle} title="Frequently Asked Questions" />
            <div className="space-y-6 text-muted-foreground leading-7">
              {[
                {
                  q: "Do I need to know how to code?",
                  a: "No. Atai handles all the technical work. You describe what you want, review the plan, and click build. If you do know how to code, you can also edit the generated code directly.",
                },
                {
                  q: "What kind of applications can Atai build?",
                  a: "Atai can build a wide range of web applications — dashboards, marketplaces, portfolios, admin panels, booking systems, content platforms, and more. If it has a user interface and stores data, Atai can build it.",
                },
                {
                  q: "Can I edit the application after it's built?",
                  a: "Yes. You can edit the source code directly, or use the instruction bar to describe changes in plain language. Atai will implement them for you.",
                },
                {
                  q: "How long does it take to build an application?",
                  a: "Most applications are built within a few minutes. The analysis and planning stage takes 30-60 seconds, and the build itself usually takes 1-3 minutes depending on complexity.",
                },
                {
                  q: "Can I connect my own domain name?",
                  a: "Yes. After publishing, you can connect any domain you own. Atai provides step-by-step instructions for updating your domain settings.",
                },
                {
                  q: "Is my data secure?",
                  a: "Yes. Atai uses industry-standard encryption for all data. Your account is protected with secure sessions, and your application data is stored in encrypted databases.",
                },
                {
                  q: "What happens if I run out of credits?",
                  a: "You can purchase additional credits at any time in Settings → Billing. Your existing projects and applications remain accessible — you just need credits to build new ones or make changes.",
                },
                {
                  q: "Can I export my application?",
                  a: "Yes. You can view and download your application's source code from the workspace. The code is yours to use however you like.",
                },
                {
                  q: "Does Atai work on mobile?",
                  a: "Atai is designed for desktop use. The applications it builds are fully responsive and work great on mobile devices.",
                },
                {
                  q: "What is the difference between Website Mode and Idea Mode?",
                  a: "Website Mode starts from an existing website — Atai analyzes it and builds something based on it. Idea Mode starts from a description — you tell Atai what you want, and it creates a plan from scratch.",
                },
              ].map(({ q, a }) => (
                <div key={q} className="rounded-lg border border-border bg-card p-5">
                  <h3 className="font-medium text-foreground">{q}</h3>
                  <p className="mt-2 text-sm leading-6">{a}</p>
                </div>
              ))}
            </div>
            <SectionFeedbackInline sectionId="faq" />
          </section>

          {/* ─── CTA ─── */}
          <section className="rounded-xl border border-border bg-card p-8">
            <h2 className="text-2xl font-semibold tracking-tight text-center">Ready to build?</h2>
            <p className="mt-3 text-center text-muted-foreground">Start with {rewards.welcomeBonus.toLocaleString()} free credits. No credit card required.</p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <AuthTrigger view="signup" next="/new/idea" className={buttonVariants({ size: "lg" }) + " inline-flex"}>
                Get started free <ArrowRight className="size-4 ml-1.5" />
              </AuthTrigger>
              <Link href="/pricing" className={buttonVariants({ size: "lg", variant: "outline" }) + " inline-flex"}>
                <DollarSign className="size-4 mr-1.5" /> View pricing
              </Link>
              <Link href="/modes-comparison" className={buttonVariants({ size: "lg", variant: "outline" }) + " inline-flex"}>
                <GitCompare className="size-4 mr-1.5" /> Compare modes
              </Link>
            </div>

            <div className="mt-8 grid gap-2 sm:grid-cols-3 border-t border-border pt-6">
              {[
                { href: "/dashboard", icon: Rocket, label: "Go to dashboard" },
                { href: "/settings/billing", icon: CreditCard, label: "Manage billing" },
                { href: "/referrals", icon: Users, label: "Refer & earn credits" },
              ].map(({ href, icon: Icon, label }) => (
                <Link
                  key={href}
                  href={href}
                  className="flex items-center justify-center gap-2 rounded-lg border border-border px-4 py-2.5 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                >
                  <Icon className="size-4" />
                  {label}
                </Link>
              ))}
            </div>
          </section>

        </div>
      </div>

      {/* Related pages — full-width below main grid, for SEO cross-linking */}
      <div className="mx-auto max-w-7xl px-6 py-12 lg:px-10 border-t border-border">
        <p className="mb-4 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Explore more</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { href: "/resources", icon: BookOpen, label: "Resource Library", desc: "Guides, tutorials, roadmaps, videos, and downloads", color: "text-teal-600 dark:text-teal-400", bg: "bg-teal-500/10" },
            { href: "/sdk", icon: Code2, label: "SDK & API Reference", desc: "The @atai-group/sdk and Runtime API — keys, endpoints, capabilities", color: "text-cyan-600 dark:text-cyan-400", bg: "bg-cyan-500/10" },
            { href: "/developers", icon: Zap, label: "Developer Portal", desc: "Build with Atai's infrastructure — AI, payments, maps, and 40+ services", color: "text-violet-600 dark:text-violet-400", bg: "bg-violet-500/10" },
            { href: "/pricing", icon: DollarSign, label: "Pricing & Credits", desc: "Plans, credit packs, and what every action costs", color: "text-emerald-600 dark:text-emerald-400", bg: "bg-emerald-500/10" },
            { href: "/about", icon: Shield, label: "About Atai", desc: "Our mission, team, and the story behind the platform", color: "text-indigo-600 dark:text-indigo-400", bg: "bg-indigo-500/10" },
          ].map(({ href, icon: Icon, label, desc, color, bg }) => (
            <Link
              key={href}
              href={href}
              className="group flex min-w-0 items-center gap-3 overflow-hidden rounded-xl border border-border bg-card px-4 py-3 transition-all hover:border-primary/40 hover:shadow-md hover:-translate-y-0.5"
            >
              <div className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${bg}`}>
                <Icon className={`size-4 ${color}`} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors">{label}</p>
                <p className="text-[11px] text-muted-foreground truncate">{desc}</p>
              </div>
            </Link>
          ))}
        </div>
      </div>

      <SiteFooter activePage="/docs" />
    </>
  )
}

/* ═══════════════════════════════════════════════════════════════
   HELPERS
   ═══════════════════════════════════════════════════════════════ */

function SectionHeader({ icon: Icon, title }: { icon: React.ComponentType<{ className?: string }>; title: string }) {
  return (
    <div className="mb-6 flex items-center gap-3 border-b border-border pb-4">
      <div className="flex size-9 items-center justify-center rounded-lg bg-primary/10">
        <Icon className="size-5 text-primary" />
      </div>
      <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
    </div>
  )
}

// ─── Scroll-spy sidebar navigation ─────────────────────────────────────────

/**
 * Sidebar nav that highlights whichever section is currently in the viewport
 * using IntersectionObserver. The active item gets a left accent bar and bold
 * text so it visually pops from the rest.
 */
function ScrollSpyNav({
  sectionIds,
  visibleIds,
}: {
  sectionIds: string[]
  visibleIds: string[]
}) {
  const [activeId, setActiveId] = useState("")
  const observerRef = useRef<IntersectionObserver | null>(null)

  useEffect(() => {
    observerRef.current?.disconnect()

    const callbacks = new Map<string, IntersectionObserverCallback>()
    for (const id of sectionIds) {
      callbacks.set(id, ([entry]) => {
        if (entry?.isIntersecting) setActiveId(id)
      })
    }

    observerRef.current = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const cb = callbacks.get(entry.target.id)
          if (cb) cb([entry] as IntersectionObserverEntry[], observerRef.current!)
        }
      },
      {
        // Trigger when the section header enters the top 20% of the viewport
        rootMargin: "-15% 0px -70% 0px",
        threshold: 0,
      },
    )

    for (const id of sectionIds) {
      const el = document.getElementById(id)
      if (el) observerRef.current.observe(el)
    }

    return () => observerRef.current?.disconnect()
  }, [sectionIds])

  const metaMap = Object.fromEntries(sectionMeta.map((s) => [s.id, s]))

  return (
    <nav className="sticky top-24 space-y-1">
      <DocsSearch sections={sectionMeta} onFilter={() => { }} />
      {sectionIds.map((id) => {
        const meta = metaMap[id]
        if (!meta) return null
        const Icon = meta.icon
        const isActive = id === activeId
        const isVisible = visibleIds.includes(id)

        return (
          <a
            key={id}
            href={`#${id}`}
            className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-all ${isActive
              ? "bg-primary/5 text-foreground font-medium border-l-2 border-primary pl-4"
              : isVisible
                ? "text-muted-foreground hover:bg-accent/50 hover:text-foreground border-l-2 border-transparent"
                : "text-muted-foreground/30 border-l-2 border-transparent"
              }`}
          >
            <Icon className="size-4 shrink-0" />
            {meta.label}
          </a>
        )
      })}
    </nav>
  )
}

// ─── Feedback widget ───────────────────────────────────────────────────────

/**
 * Inline feedback widget — persists votes to the database and shows
 * aggregate counts. Uses a browser fingerprint as visitor ID so each
 * visitor can change their vote per section.
 */
function SectionFeedbackInline({ sectionId }: { sectionId: string }) {
  const [vote, setVote] = useState<"up" | "down" | null>(null)
  const [stats, setStats] = useState<{ up: number; down: number } | null>(null)
  const [sending, setSending] = useState(false)

  const handleVote = async (v: "up" | "down") => {
    if (sending) return
    setSending(true)
    setVote(v)

    try {
      // Generate a stable visitor ID from browser fingerprint
      const visitorId = getVisitorId()
      const res = await fetch("/api/public/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sectionId, vote: v, visitorId }),
      })
      const json = await res.json()
      if (json.ok && json.data?.stats) {
        setStats(json.data.stats)
      }
    } catch {
      // Silently fail — feedback is best-effort
    }
  }

  if (vote) {
    return (
      <div className="mt-8 flex items-center gap-2 rounded-lg border border-border bg-card/50 px-4 py-3 text-sm text-muted-foreground">
        <CheckCircle2 className="size-4 shrink-0 text-primary" />
        <span>
          {vote === "up"
            ? "Glad this helped! Thanks for the feedback."
            : "Sorry to hear that. We'll work on improving this section."}
        </span>
        {stats && (
          <span className="ml-auto text-xs text-muted-foreground/60">
            {stats.up + stats.down} {stats.up + stats.down === 1 ? "vote" : "votes"}
          </span>
        )}
      </div>
    )
  }

  return (
    <div className="mt-8 flex items-center gap-3 rounded-lg border border-border bg-card/50 px-4 py-3 text-sm text-muted-foreground">
      <span>Was this section helpful?</span>
      <div className="flex items-center gap-1.5">
        <button
          onClick={() => handleVote("up")}
          disabled={sending}
          className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-xs font-medium transition-colors hover:border-primary/50 hover:bg-primary/5 hover:text-foreground disabled:opacity-50"
          aria-label="Yes, this was helpful"
        >
          👍 Yes
        </button>
        <button
          onClick={() => handleVote("down")}
          disabled={sending}
          className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-xs font-medium transition-colors hover:border-border hover:bg-accent/50 hover:text-foreground disabled:opacity-50"
          aria-label="No, this was not helpful"
        >
          👎 No
        </button>
      </div>
    </div>
  )
}

/**
 * Generate a stable visitor ID from browser signals. Stored in localStorage
 * so it persists across page loads but isn't tied to a real identity.
 */
function getVisitorId(): string {
  const STORAGE_KEY = "ms_feedback_visitor"
  try {
    const existing = localStorage.getItem(STORAGE_KEY)
    if (existing) return existing
    // Generate a random ID
    const id = crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`
    localStorage.setItem(STORAGE_KEY, id)
    return id
  } catch {
    // localStorage unavailable (SSR, private browsing, etc.)
    return `fallback-${Date.now()}`
  }
}
