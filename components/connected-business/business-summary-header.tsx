import Link from "next/link"
import { BadgeCheck, CheckCircle2, Globe, KeyRound, MessagesSquare, PlugZap, ScanText, Sparkles, ShieldQuestion } from "lucide-react"

import { BusinessLogo } from "@/components/connected-business/business-logo"
import { Chip, PageHero } from "@/components/connected-business/page-ui"
import { Badge } from "@/components/ui/badge"
import { buttonVariants } from "@/components/ui/button"
import { formatTimestamp } from "@/lib/client/format"

/**
 * The one header a connected business gets.
 *
 * The overview and the connection page used to repeat the same facts in a page
 * hero and a second "Connected business" block. This component owns that header
 * once: name, address, proof, connection state and the links out of it.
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
  description?: React.ReactNode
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

  return (
    <PageHero
      eyebrow={eyebrow}
      title={title}
      description={description}
      leading={<BusinessLogo name={title} logoUrl={logoUrl} className="size-12 rounded-2xl" />}
      meta={
        <>
          {industry ? <Chip tone="primary">{industry}</Chip> : null}
          {displayHost ? (
            <Chip tone="primary">
              <Globe className="size-3" aria-hidden />
              <span className="break-all">{displayHost}</span>
            </Chip>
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
          {pagesRead > 0 ? (
            <Chip>
              <ScanText className="size-3" aria-hidden />
              {pagesRead} page{pagesRead === 1 ? "" : "s"} read
            </Chip>
          ) : null}
          {lastSeenAt ? <Chip>Last call {formatTimestamp(lastSeenAt)}</Chip> : null}
          {keyIssuedAt ? (
            <Chip>
              <KeyRound className="size-3" aria-hidden />
              Key issued
            </Chip>
          ) : null}
          {objectives.map((objective) => (
            <Badge key={objective} variant="secondary">
              {objective}
            </Badge>
          ))}
        </>
      }
      actions={
        firstReadHref || connectionHref || askHref ? (
          <>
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
          </>
        ) : undefined
      }
    />
  )
}
