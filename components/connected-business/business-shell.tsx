"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import {
  AppWindow,
  ArrowLeft,
  ArrowRight,
  Building2,
  ChevronDown,
  Code2,
  Crown,
  GraduationCap,
  Home,
  LayoutDashboard,
  Lightbulb,
  Menu,
  MessagesSquare,
  Plus,
  Search,
  Server,
  Settings,
  Swords,
  TrendingUp,
  Wallet,
  X,
} from "lucide-react"

import { AccountMenu } from "@/components/account-menu"
import { BrandMark } from "@/components/brand-logo"
import { DashboardNotifications } from "@/components/dashboard/dashboard-notifications"
import { useSession } from "@/lib/client/api"
import { cn } from "@/lib/utils"
import type { BusinessStatus } from "@/lib/types/business"

/**
 * The connected-business shell.
 *
 * Deliberately not `DashboardShell`: this workspace has no source, database,
 * environment, hosting or deploy screens, so it must not render the project
 * navigation groups at all. Every href here is `/business/<id>/…` — the
 * isolation test fails the build if a `/project/` link appears in this tree.
 */

export const BUSINESS_NAV = [
  { href: "", label: "Overview", icon: LayoutDashboard, tour: "nav-business-overview" },
  { href: "/applications", label: "Applications", icon: AppWindow, tour: "nav-business-applications" },
  { href: "/growth", label: "Growth", icon: TrendingUp, tour: "nav-business-growth" },
  { href: "/builder", label: "Builder", icon: Code2, tour: "nav-business-builder" },
  { href: "/plan", label: "Plan", icon: MessagesSquare, tour: "nav-business-plan" },
  { href: "/money", label: "Money", icon: Wallet, tour: "nav-business-money" },
  { href: "/settings", label: "Settings", icon: Settings, tour: "nav-business-settings" },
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

function initialOf(name: string): string {
  const letter = name.trim().charAt(0)
  return letter ? letter.toUpperCase() : "B"
}

const BUILDER_APP_NAV = [
  { href: "/dashboard", label: "Dashboard", icon: Home, match: (path: string) => path === "/dashboard" },
  { href: "/projects", label: "All Businesses", icon: Building2, match: (path: string) => path === "/projects" },
  { href: "/hosting", label: "Hosting", icon: Server, match: (path: string) => path.startsWith("/hosting") },
  { href: "/market", label: "Market & Grow", icon: TrendingUp, match: (path: string) => path.startsWith("/market") },
  { href: "/finances", label: "Business Finances", icon: Wallet, match: (path: string) => path.startsWith("/finances") },
  { href: "/lessons", label: "Business Lessons", icon: GraduationCap, match: (path: string) => path.startsWith("/lessons") },
  { href: "/competition", label: "Competition", icon: Swords, match: (path: string) => path.startsWith("/competition") },
  { href: "/feature-requests", label: "Feature Requests", icon: Lightbulb, match: (path: string) => path.startsWith("/feature-requests") },
] as const

function BuilderProfile() {
  const { session, isLoading } = useSession()
  return (
    <div className="flex min-w-0 items-center gap-2.5 rounded-xl px-1 py-1">
      <AccountMenu />
      <div className="min-w-0">
        <p className="truncate text-xs font-semibold text-foreground">
          {isLoading ? "Loading…" : session?.user.name ?? "Your account"}
        </p>
        <p className="truncate text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
          {session?.user.isAdmin ? "Admin" : "Founder"}
        </p>
      </div>
    </div>
  )
}

function BuilderSidebarBody({
  businessId,
  businessName,
  status,
  pathname,
  showBuilder,
  onNavigate,
}: {
  businessId: string
  businessName: string
  status: BusinessStatus
  pathname: string
  showBuilder: boolean
  onNavigate?: () => void
}) {
  const root = `/business/${businessId}`

  return (
    <div className="flex h-full flex-col text-foreground">
      <div className="flex h-16 shrink-0 items-center gap-2.5 px-5">
        <BrandMark size={30} />
        <Link href="/dashboard" onClick={onNavigate} className="text-lg font-semibold tracking-tight text-foreground">
          Atai
        </Link>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 pb-4" aria-label="Builder workspace">
        <ul className="space-y-1">
          {BUILDER_APP_NAV.map((item) => {
            const active = item.match(pathname)
            const Icon = item.icon
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "group flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] font-medium transition-colors",
                    active
                      ? "bg-accent text-foreground"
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

        <div className="my-4 border-t border-border" />

        <div className="mb-2 flex items-center justify-between px-2">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">Connected Business</p>
          <ChevronDown className="size-3.5 text-muted-foreground/70" aria-hidden />
        </div>

        <div className="mb-2 flex min-w-0 items-center gap-2.5 rounded-xl border border-border bg-background p-2.5">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-primary to-primary/60 text-xs font-semibold text-primary-foreground">
            {initialOf(businessName)}
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-foreground">{businessName}</p>
            <p className="truncate text-[10px] uppercase tracking-[0.14em] text-muted-foreground">{STATUS_LABEL[status]}</p>
          </div>
        </div>

        <ul className="space-y-1">
          {BUSINESS_NAV.filter((item) => item.href !== "/builder" || showBuilder).map((item) => {
            const href = `${root}${item.href}`
            const active = item.href === "" ? pathname === root : pathname.startsWith(href)
            const Icon = item.icon
            return (
              <li key={item.href}>
                <Link
                  href={href}
                  onClick={onNavigate}
                  data-atai-tour={item.tour}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "group flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] font-medium transition-colors",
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

      <div className="shrink-0 space-y-3 border-t border-border p-3">
        <Link
          href="/pricing"
          onClick={onNavigate}
          className="block rounded-2xl border border-primary/20 bg-primary/10 p-3.5 text-foreground transition-colors hover:bg-primary/15"
        >
          <div className="flex items-center gap-2">
            <Crown className="size-4 text-primary" aria-hidden />
            <p className="text-sm font-semibold">Upgrade your plan</p>
          </div>
          <p className="mt-1 text-[11px] leading-4 text-muted-foreground">Unlock more powerful features and higher limits.</p>
          <span className="mt-2.5 inline-flex items-center gap-1 text-[11px] font-semibold text-primary">
            Upgrade Now <ArrowRight className="size-3" aria-hidden />
          </span>
        </Link>
        <BuilderProfile />
      </div>
    </div>
  )
}

function BuilderAppShell({
  businessId,
  businessName,
  status,
  showBuilder,
  pathname,
  children,
}: {
  businessId: string
  businessName: string
  status: BusinessStatus
  showBuilder: boolean
  pathname: string
  children: React.ReactNode
}) {
  const router = useRouter()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [query, setQuery] = useState("")
  const searchRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])

  useEffect(() => {
    setMobileOpen(false)
  }, [pathname])

  function submitSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = query.trim()
    router.push(value ? `/explore?q=${encodeURIComponent(value)}` : "/explore")
  }

  return (
    <div className="min-h-svh bg-background text-foreground">
      <div className="flex min-h-svh">
        <aside className="sticky top-0 hidden h-svh w-[248px] shrink-0 overflow-hidden border-r border-border bg-card/40 lg:block">
          <BuilderSidebarBody
            businessId={businessId}
            businessName={businessName}
            status={status}
            pathname={pathname}
            showBuilder={showBuilder}
          />
        </aside>

        {mobileOpen ? (
          <div className="fixed inset-0 z-50 lg:hidden">
            <button
              type="button"
              className="absolute inset-0 bg-black/40 backdrop-blur-sm"
              aria-label="Close navigation"
              onClick={() => setMobileOpen(false)}
            />
            <aside className="relative h-full w-[min(286px,86vw)] border-r border-border bg-card shadow-2xl">
              <button
                type="button"
                className="absolute right-3 top-4 z-10 grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
                aria-label="Close navigation"
                onClick={() => setMobileOpen(false)}
              >
                <X className="size-4" />
              </button>
              <BuilderSidebarBody
                businessId={businessId}
                businessName={businessName}
                status={status}
                pathname={pathname}
                showBuilder={showBuilder}
                onNavigate={() => setMobileOpen(false)}
              />
            </aside>
          </div>
        ) : null}

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 border-b border-border/80 bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70">
            <div className="flex h-16 items-center gap-2 px-3 sm:gap-3 sm:px-5 lg:px-7">
              <button
                type="button"
                className="grid size-9 shrink-0 place-items-center rounded-lg border border-border text-muted-foreground transition-colors hover:bg-accent hover:text-foreground lg:hidden"
                aria-label="Open navigation"
                onClick={() => setMobileOpen(true)}
              >
                <Menu className="size-4" />
              </button>

              <form onSubmit={submitSearch} className="relative min-w-0 flex-1 sm:max-w-xl">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <input
                  ref={searchRef}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search in your workspace..."
                  aria-label="Search in your workspace"
                  className="h-10 w-full rounded-full border border-border bg-muted/50 pl-9 pr-16 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-primary/50 focus:bg-background focus-visible:ring-2 focus-visible:ring-ring"
                />
                <kbd className="pointer-events-none absolute right-2 top-1/2 hidden -translate-y-1/2 rounded-md border border-border bg-background px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline-flex">
                  Ctrl + K
                </kbd>
              </form>

              <div className="ml-auto flex shrink-0 items-center gap-2">
                <DashboardNotifications />
                <Link
                  href="/new"
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Plus className="size-4" aria-hidden />
                  <span className="hidden sm:inline">Create Business</span>
                </Link>
              </div>
            </div>
          </header>

          <main className="mx-auto w-full max-w-[1500px] px-3 py-5 sm:px-5 sm:py-7 lg:px-8">{children}</main>
        </div>
      </div>
    </div>
  )
}

export function BusinessShell({
  businessId,
  businessName,
  status,
  showBuilder = true,
  children,
}: {
  businessId: string
  businessName: string
  status: BusinessStatus
  showBuilder?: boolean
  children: React.ReactNode
}) {
  const pathname = usePathname()
  const root = `/business/${businessId}`

  if (pathname === `${root}/builder`) {
    return (
      <BuilderAppShell
        businessId={businessId}
        businessName={businessName}
        status={status}
        showBuilder={showBuilder}
        pathname={pathname}
      >
        {children}
      </BuilderAppShell>
    )
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-30 border-b border-border/80 bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70">
        <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-3 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <span
                aria-hidden
                className="grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-primary to-primary/60 text-sm font-semibold text-primary-foreground shadow-sm"
              >
                {initialOf(businessName)}
              </span>
              <div className="flex min-w-0 flex-col">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="truncate text-sm font-semibold tracking-tight">{businessName}</span>
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.14em]",
                      STATUS_CLASS[status],
                    )}
                  >
                    {STATUS_LABEL[status]}
                  </span>
                </div>
                <span className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                  <Building2 className="size-3" aria-hidden />
                  Connected business
                </span>
              </div>
            </div>
            <Link
              href="/projects"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:border-primary/30 hover:text-foreground"
            >
              <ArrowLeft className="size-3.5" aria-hidden />
              <span className="hidden sm:inline">All businesses</span>
            </Link>
          </div>

          <nav
            aria-label="Business workspace"
            className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {BUSINESS_NAV.filter((item) => item.href !== "/builder" || showBuilder).map((item) => {
              const href = `${root}${item.href}`
              const active = item.href === "" ? pathname === root : pathname.startsWith(href)
              const Icon = item.icon
              return (
                <Link
                  key={item.href}
                  href={href}
                  data-atai-tour={item.tour}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium transition-colors",
                    active
                      ? "bg-primary/10 text-primary ring-1 ring-primary/20"
                      : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                  )}
                >
                  <Icon className="size-4" aria-hidden />
                  {item.label}
                </Link>
              )
            })}
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">{children}</main>
    </div>
  )
}
