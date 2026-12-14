"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useId, useState } from "react"
import {
  AppWindow,
  ArrowLeft,
  BarChart3,
  BookOpen,
  Bot,
  Code2,
  Compass,
  LayoutDashboard,
  Menu,
  MessagesSquare,
  PenLine,
  PlugZap,
  Rocket,
  SearchCheck,
  Settings,
  Share2,
  Sparkles,
  Wallet,
  X,
} from "lucide-react"

import { AccountMenu } from "@/components/account-menu"
import { BusinessBillingCard } from "@/components/connected-business/business-billing-card"
import { BusinessLogo } from "@/components/connected-business/business-logo"
import { BusinessDataProvider } from "@/components/connected-business/business-data-provider"
import { BusinessCheckoutReturn } from "@/components/connected-business/business-checkout-return"
import { BrandLogo } from "@/components/brand-logo"
import { CreditMeter } from "@/components/credit-meter"
import { DashboardNotifications } from "@/components/dashboard/dashboard-notifications"
import { DemoModeBanner } from "@/components/demo/demo-mode-banner"
import { ThemeToggle } from "@/components/theme-toggle"
import { RefreshWorkspaceButton } from "@/components/workspace/refresh-workspace-button"
import { useSession } from "@/lib/client/api"
import { hidesCofounderForDemo } from "@/lib/demo/constants"
import { cn } from "@/lib/utils"
import type { BusinessStatus } from "@/lib/types/business"

/**
 * The connected-business shell.
 *
 * Deliberately not `DashboardShell`: this workspace has no source, database,
 * environment, hosting or deploy screens. It keeps the same chrome — a fixed
 * rail, a sticky workspace header, the co-founder entry point and the same
 * account controls — so a founder moving between a project and a connected
 * business does not have to relearn the page.
 *
 * Every href here is `/business/<id>/…` or a global destination. The isolation
 * test fails the build if a `/project/` link appears in this tree.
 */

export const BUSINESS_NAV = [
  { href: "", label: "Overview", icon: LayoutDashboard, tour: "nav-business-overview" },
  { href: "/onboarding", label: "Getting started", icon: Rocket, tour: "nav-business-onboarding" },
  { href: "/applications", label: "Applications", icon: AppWindow, tour: "nav-business-applications" },
  {
    href: "/seo-conversion-audit",
    label: "SEO & conversion",
    icon: SearchCheck,
    tour: "nav-business-seo",
  },
  { href: "/analytics", label: "Analytics", icon: BarChart3, tour: "nav-business-analytics" },
  { href: "/growth/studio", label: "Studio", icon: PenLine, tour: "nav-business-studio" },
  { href: "/social", label: "Social", icon: Share2, tour: "nav-business-social" },
  { href: "/knowledge", label: "Knowledge", icon: BookOpen, tour: "nav-business-knowledge" },
  { href: "/agents", label: "AI team", icon: Bot, tour: "nav-business-agents" },
  { href: "/builder", label: "Builder", icon: Code2, tour: "nav-business-builder" },
  { href: "/plan", label: "Plan", icon: MessagesSquare, tour: "nav-business-plan" },
  { href: "/money", label: "Money", icon: Wallet, tour: "nav-business-money" },
  { href: "/settings", label: "Settings", icon: Settings, tour: "nav-business-settings" },
  { href: "/connection", label: "Connection", icon: PlugZap, tour: "nav-business-connection" },
] as const

const STATUS_LABEL: Record<BusinessStatus, string> = {
  draft: "Draft",
  active: "Active",
  suspended: "Suspended",
  archived: "Archived",
}

const STATUS_CLASS: Record<BusinessStatus, string> = {
  draft: "bg-muted text-muted-foreground",
  active: "bg-success/15 text-success",
  suspended: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
  archived: "bg-muted text-muted-foreground",
}

function isActivePath(pathname: string, root: string, href: string): boolean {
  if (href === "") return pathname === root
  const target = `${root}${href}`
  return pathname === target || pathname.startsWith(`${target}/`)
}

function BusinessSidebarBody({
  businessId,
  businessName,
  businessLogoUrl,
  status,
  pathname,
  showBuilder,
  showStudio,
  onNavigate,
}: {
  businessId: string
  businessName: string
  businessLogoUrl?: string | null
  status: BusinessStatus
  pathname: string
  showBuilder: boolean
  showStudio: boolean
  onNavigate?: () => void
}) {
  const root = `/business/${businessId}`
  const nav = BUSINESS_NAV.filter(
    (item) =>
      (item.href !== "/builder" || showBuilder) && (item.href !== "/growth/studio" || showStudio),
  )

  return (
    <div className="flex h-full flex-col text-foreground">
      <div className="flex h-16 shrink-0 items-center px-4">
        <BrandLogo href="/dashboard" size={30} />
      </div>

      <div className="shrink-0 px-3 pb-2">
        <div className="rounded-xl border border-border bg-background p-3">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">Connected business</p>
          <div className="mt-2 flex min-w-0 items-center gap-2.5">
            <BusinessLogo
              name={businessName}
              logoUrl={businessLogoUrl}
              className="size-9 rounded-xl ring-1 ring-border"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold tracking-tight">{businessName}</p>
              <span
                className={cn(
                  "mt-1 inline-flex rounded-full px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.14em]",
                  STATUS_CLASS[status],
                )}
              >
                {STATUS_LABEL[status]}
              </span>
            </div>
          </div>
        </div>

        <Link
          href="/projects"
          onClick={onNavigate}
          className="mt-2 inline-flex min-h-10 w-full items-center gap-2 rounded-xl px-2.5 text-sm text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowLeft className="size-4 shrink-0" aria-hidden />
          All businesses
        </Link>
      </div>

      <nav className="min-h-0 flex-1 overflow-y-auto px-3 py-3" aria-label="Business workspace">
        <p className="px-2 pb-1 font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">Workspace</p>
        <ul className="space-y-1">
          {nav.map((item) => {
            const active = isActivePath(pathname, root, item.href)
            const Icon = item.icon
            return (
              <li key={item.href}>
                <Link
                  href={`${root}${item.href}`}
                  onClick={onNavigate}
                  data-atai-tour={item.tour}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "group flex min-h-11 w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    active
                      ? "bg-primary/10 text-primary ring-1 ring-primary/20"
                      : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
                  )}
                >
                  <Icon className={cn("size-4 shrink-0", active ? "text-primary" : "text-muted-foreground group-hover:text-primary")} aria-hidden />
                  <span className="truncate">{item.label}</span>
                </Link>
              </li>
            )
          })}
        </ul>
      </nav>

      <div className="shrink-0 space-y-3 border-t border-border p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <BusinessBillingCard />
      </div>
    </div>
  )
}

export function BusinessShell({
  businessId,
  businessName,
  businessLogoUrl,
  status,
  showBuilder = true,
  showStudio = true,
  children,
}: {
  businessId: string
  businessName: string
  businessLogoUrl?: string | null
  status: BusinessStatus
  showBuilder?: boolean
  showStudio?: boolean
  children: React.ReactNode
}) {
  const pathname = usePathname()
  const { session } = useSession()
  const hideCofounder = hidesCofounderForDemo(session?.user)
  const root = `/business/${businessId}`
  const [mobileOpen, setMobileOpen] = useState(false)
  const drawerId = useId()

  const activeNav = BUSINESS_NAV.find((item) => isActivePath(pathname, root, item.href))
  const title = pathname === root ? businessName : activeNav?.label ?? businessName
  // The plan page is the co-founder conversation; a second entry point in the
  // header would open a different surface for the same conversation.
  const onPlan = pathname === `${root}/plan`

  useEffect(() => {
    setMobileOpen(false)
  }, [pathname])

  useEffect(() => {
    if (!mobileOpen) return
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setMobileOpen(false)
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [mobileOpen])

  return (
    <div className="min-h-svh bg-background text-foreground">
      <BusinessDataProvider businessId={businessId} />
      <BusinessCheckoutReturn />
      <div className="flex min-h-svh">
        <aside className="sticky top-0 hidden h-svh w-60 shrink-0 flex-col overflow-hidden border-r border-border bg-card/40 md:flex">
          <BusinessSidebarBody
            businessId={businessId}
            businessName={businessName}
            businessLogoUrl={businessLogoUrl}
            status={status}
            pathname={pathname}
            showBuilder={showBuilder}
            showStudio={showStudio}
          />
        </aside>

        {mobileOpen ? (
          <div className="fixed inset-0 z-50 md:hidden">
            <button
              type="button"
              className="absolute inset-0 bg-background/70 backdrop-blur-sm"
              aria-label="Close navigation"
              onClick={() => setMobileOpen(false)}
            />
            <aside
              id={drawerId}
              role="dialog"
              aria-modal="true"
              aria-label="Business navigation"
              className="relative z-50 flex h-full w-[min(18rem,86vw)] flex-col border-r border-border bg-background shadow-xl"
            >
              <button
                type="button"
                className="absolute right-3 top-4 z-10 grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label="Close navigation"
                onClick={() => setMobileOpen(false)}
              >
                <X className="size-4" />
              </button>
              <BusinessSidebarBody
                businessId={businessId}
                businessName={businessName}
                businessLogoUrl={businessLogoUrl}
                status={status}
                pathname={pathname}
                showBuilder={showBuilder}
                showStudio={showStudio}
                onNavigate={() => setMobileOpen(false)}
              />
            </aside>
          </div>
        ) : null}

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 border-b border-border bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70">
            <div className="flex min-h-16 items-center justify-between gap-2 px-3 py-2 sm:gap-3 sm:px-4 lg:px-6">
              <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
                <button
                  type="button"
                  className="grid size-9 shrink-0 place-items-center rounded-lg border border-border text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:hidden"
                  aria-expanded={mobileOpen}
                  aria-controls={drawerId}
                  aria-label="Open navigation"
                  onClick={() => setMobileOpen(true)}
                >
                  <Menu className="size-4" />
                </button>

                <BusinessLogo
                  name={businessName}
                  logoUrl={businessLogoUrl}
                  className="size-8 rounded-lg ring-1 ring-border"
                />

                <div className="min-w-0">
                  <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Atai</p>
                  <div className="flex min-w-0 items-center gap-2">
                    <p className="truncate text-sm font-semibold tracking-tight sm:text-base">{title}</p>
                    <span
                      className={cn(
                        "hidden shrink-0 rounded-full px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.14em] sm:inline-flex",
                        STATUS_CLASS[status],
                      )}
                    >
                      {STATUS_LABEL[status]}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                {onPlan || hideCofounder ? null : (
                  <Link
                    href={`/cofounder?scope=business&scopeId=${encodeURIComponent(businessId)}`}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-primary px-2.5 py-1.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-3 sm:text-sm"
                    title="Ask your AI co-founder"
                  >
                    <Sparkles className="size-3.5" aria-hidden />
                    <span className="hidden sm:inline">Ask your AI co-founder</span>
                    <span className="sm:hidden">Ask</span>
                  </Link>
                )}

                <Link
                  href="/tours"
                  className="hidden min-h-9 items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:inline-flex"
                  title="Guided tours"
                >
                  <Compass className="size-3.5" aria-hidden />
                  <span className="hidden lg:inline">Tours</span>
                </Link>
                <RefreshWorkspaceButton businessId={businessId} />
                <Link
                  href="/docs"
                  className="hidden min-h-9 items-center rounded-lg border border-border px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:inline-flex"
                >
                  Help
                </Link>
                <DashboardNotifications />
                <div className="hidden lg:block">
                  <CreditMeter />
                </div>
                <div className="hidden sm:block">
                  <ThemeToggle />
                </div>
                <AccountMenu />
              </div>
            </div>
          </header>

          <DemoModeBanner />
          <main className="mx-auto w-full max-w-[1500px] px-3 py-4 sm:px-5 sm:py-6 lg:px-8">{children}</main>
        </div>
      </div>
    </div>
  )
}
