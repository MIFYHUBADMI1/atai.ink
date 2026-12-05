import Link from "next/link"
import type { ReactNode } from "react"
import { BadgeCheck, CheckCircle2, Globe, KeyRound, MessagesSquare, PlugZap, Sparkles, ShieldQuestion } from "lucide-react"

import { BusinessLogo } from "@/components/connected-business/business-logo"
import { Chip } from "@/components/connected-business/page-ui"
import { buttonVariants } from "@/components/ui/button"
import { formatTimestamp } from "@/lib/client/format"

/**
 * The one header a connected business gets.
 *
 * It mirrors the analytics page header — an eyebrow, a title row with the
 * address and status pills, a support line, then a single muted facts line —
 * so the Overview and Connection pages share one compact, professional header
 * instead of a stack of loose badges.
 */
export function BusinessSummaryHeader({
  eyebrow = "Connected business",
  title,
  description,
  logoUrl,
  industry,
  hostname,
  domainVerified,
  connected,
  lastSeenAt,
  keyIssuedAt,
  pagesRead = 0,
  objectives = [],
  firstReadHref,
  connectionHref,
  askHref,
}: {
  eyebrow?: string
  title: string
  description?: ReactNode
  logoUrl?: string | null
  industry?: string | null
  hostname?: string | null
  domainVerified: boolean
  connected: boolean
  lastSeenAt?: number | null
  keyIssuedAt?: number | null
  pagesRead?: number
  objectives?: string[]
  firstReadHref?: string
  connectionHref?: string
  askHref?: string
}) {
  const displayHost = hostname?.replace(/^https?:\/\//, "").replace(/\/$/, "")

  const facts: ReactNode[] = []
  if (pagesRead > 0) {
    facts.push(
      <span key="pages">
        {pagesRead} page{pagesRead === 1 ? "" : "s"} read
      </span>,
    )
  }
  if (lastSeenAt) {
    facts.push(<span key="last">Last call {formatTimestamp(lastSeenAt, { dateStyle: "medium" })}</span>)
  }
  if (keyIssuedAt) {
    facts.push(
      <span key="key" className="inline-flex items-center gap-1">
        <KeyRound className="size-3" aria-hidden />
        Key issued
      </span>,
    )
  }
  if (objectives.length > 0) {
    facts.push(
      <span key="focus" className="min-w-0">
        Focus: {objectives.join(" · ")}
      </span>,
    )
  }

  return (
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <BusinessLogo name={title} logoUrl={logoUrl} className="size-10 rounded-2xl" />
          <div className="min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-primary">{eyebrow}</p>
            <h1 className="mt-0.5 break-words text-xl font-semibold tracking-tight sm:text-2xl">{title}</h1>
          </div>

          {industry ? <Chip tone="primary">{industry}</Chip> : null}

          {displayHost ? (
            <span className="inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-full border border-border/70 bg-muted/40 px-2.5 py-0.5 text-[11px] text-muted-foreground">
              <Globe className="size-3 shrink-0" aria-hidden />
              <span className="truncate">{displayHost}</span>
            </span>
          ) : null}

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
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">{description}</p>
        ) : null}

        {facts.length > 0 ? (
          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            {facts.map((fact, index) => (
              <span key={index} className="inline-flex min-w-0 items-center gap-2">
                {index > 0 ? <span className="size-1 rounded-full bg-border" aria-hidden /> : null}
                {fact}
              </span>
            ))}
          </div>
        ) : null}
      </div>

      {firstReadHref || connectionHref || askHref ? (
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
          {askHref ? (
            <Link href={askHref} className={buttonVariants({ size: "sm" })}>
              <MessagesSquare className="size-3.5" />
              Ask your co-founder
            </Link>
          ) : null}
        </div>
      ) : null}
    </header>
  )
}
