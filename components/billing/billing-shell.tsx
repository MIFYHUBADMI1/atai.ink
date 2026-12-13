"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { ArrowLeft, CreditCard, LayoutDashboard, Scale } from "lucide-react"

import { AccountMenu } from "@/components/account-menu"
import { AuthGate } from "@/components/auth/auth-gate"
import { BrandLogo } from "@/components/brand-logo"
import { ThemeToggle } from "@/components/theme-toggle"
import { cn } from "@/lib/utils"

const BILLING_NAV = [
  { href: "/settings/billing", label: "Billing & credits", icon: CreditCard },
  { href: "/settings/billing/compare", label: "Compare plans", icon: Scale },
] as const

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`)
}

/**
 * Billing has its own narrow shell. The main workspace sidebar is deliberately
 * absent here: comparing plans needs the width, and the only destinations that
 * belong to this journey are billing and the comparison itself.
 */
export function BillingShell({
  title = "Billing",
  children,
}: {
  title?: string
  children: React.ReactNode
}) {
  const pathname = usePathname()

  return (
    <AuthGate next={pathname || "/settings/billing"}>
      <div className="min-h-svh bg-background text-foreground">
        <div className="flex min-h-svh">
          <aside className="sticky top-0 hidden h-svh w-56 shrink-0 flex-col border-r border-border bg-card/40 md:flex">
            <div className="p-4">
              <BrandLogo size={28} href="/dashboard" />
            </div>
            <div className="px-3">
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
                Billing
              </p>
              <nav aria-label="Billing" className="mt-3 space-y-1">
                {BILLING_NAV.map(({ href, label, icon: Icon }) => {
                  const active = isActive(pathname, href)
                  return (
                    <Link
                      key={href}
                      href={href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors",
                        active
                          ? "bg-primary/10 text-foreground ring-1 ring-primary/20"
                          : "text-muted-foreground hover:bg-accent hover:text-foreground",
                      )}
                    >
                      <Icon className={cn("size-4 shrink-0", active ? "text-primary" : "text-muted-foreground")} />
                      <span className="font-medium">{label}</span>
                    </Link>
                  )
                })}
              </nav>
            </div>
            <div className="mt-auto space-y-1 border-t border-border p-3">
              <Link
                href="/settings"
                className="flex items-center gap-3 rounded-lg px-3 py-2 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                <ArrowLeft className="size-3.5" /> Settings
              </Link>
              <Link
                href="/dashboard"
                className="flex items-center gap-3 rounded-lg px-3 py-2 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                <LayoutDashboard className="size-3.5" /> Dashboard
              </Link>
            </div>
          </aside>

          <div className="flex min-w-0 flex-1 flex-col">
            <header className="sticky top-0 z-30 border-b border-border bg-background/85 backdrop-blur">
              <div className="flex items-center justify-between gap-3 px-3 py-2.5 sm:px-5 sm:py-3 lg:px-6">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="md:hidden">
                    <BrandLogo size={26} href="/dashboard" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
                      Billing
                    </p>
                    <h1 className="truncate text-sm font-semibold sm:text-base">{title}</h1>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <ThemeToggle />
                  <AccountMenu />
                </div>
              </div>
              <nav
                aria-label="Billing sections"
                className="flex gap-2 overflow-x-auto px-3 pb-2.5 scrollbar-none sm:px-5 md:hidden"
              >
                {BILLING_NAV.map(({ href, label }) => {
                  const active = isActive(pathname, href)
                  return (
                    <Link
                      key={href}
                      href={href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                        active
                          ? "border-primary bg-primary/10 text-foreground"
                          : "border-border bg-card text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {label}
                    </Link>
                  )
                })}
              </nav>
            </header>

            <main className="mx-auto w-full max-w-[96rem] px-3 py-5 sm:px-6 sm:py-7 lg:px-8">
              {children}
            </main>
          </div>
        </div>
      </div>
    </AuthGate>
  )
}
