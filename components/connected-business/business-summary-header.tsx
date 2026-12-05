import Link from "next/link"
import type { ReactNode } from "react"
import { BadgeCheck, CheckCircle2, Globe, PlugZap, Sparkles, ShieldQuestion } from "lucide-react"

import { Chip } from "@/components/connected-business/page-ui"
import { buttonVariants } from "@/components/ui/button"

/**
 * The page-level header for the connected-business workspace.
 *
 * The shell already owns the business identity — its logo, name and status sit
 * in the rail and the sticky top bar — so this header never repeats them. It
 * follows the analytics page: an `h1` for the page, the address and status
 * pills, one support line, a compact focus row, then the actions on the right.
 */
export function BusinessSummaryHeader({
  title,
  description,
  industry,
  hostname,
  domainVerified,
  connected,
  objectives = [],
  firstReadHref,
  connectionHref,
}: {
  title: string
  description?: ReactNode
  industry?: string | null
  hostname?: string | null
  domainVerified: boolean
  connected: boolean
  objectives?: string[]
  firstReadHref?: string
  connectionHref?: string
}) {
  const displayHost = hostname?.replace(/^https?:\/\//, "").replace(/\/$/, "")

  return (
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">{title}</h1>

          {displayHost ? (
            <span className="inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-full border border-border/70 bg-muted/40 px-2.5 py-0.5 text-[11px] text-muted-foreground">
              <Globe className="size-3 shrink-0" aria-hidden />
              <span className="truncate">{displayHost}</span>
            </span>
          ) : null}

          {industry ? <Chip tone="primary">{industry}</Chip> : null}

          {domainVerified ? (
            <Chip tone="success">
              <BadgeCheck className="size-3" aria-hidden />
              Domain proved
            </Chip>
          ) : (
            <Chip tone="warning">
              <ShieldQuestion className="size-3" aria-hidden />
              Domain not proved
            </Chip>
          )}

          <Chip tone={connected ? "success" : "warning"}>
            {connected ? <CheckCircle2 className="size-3" aria-hidden /> : <PlugZap className="size-3" aria-hidden />}
            {connected ? "Connected" : "Not connected"}
          </Chip>
        </div>

        {description ? (
          <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">{description}</p>
        ) : null}

        {objectives.length > 0 ? (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Focus</span>
            {objectives.map((objective) => (
              <span
                key={objective}
                className="rounded-full border border-border/70 bg-background px-2 py-0.5 text-[11px] text-muted-foreground"
              >
                {objective}
              </span>
            ))}
          </div>
        ) : null}
      </div>

      {firstReadHref || connectionHref ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {firstReadHref ? (
            <Link href={firstReadHref} className={buttonVariants({ variant: "outline", size: "sm" })}>
              <Sparkles className="size-3.5" />
              Your first read is ready
            </Link>
          ) : null}
          {connectionHref ? (
            <Link href={connectionHref} className={buttonVariants({ variant: "outline", size: "sm" })}>
              <PlugZap className="size-3.5" />
              Connection details
            </Link>
          ) : null}
        </div>
      ) : null}
    </header>
  )
}
