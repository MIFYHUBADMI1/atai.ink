import Link from "next/link"
import { ArrowRight, CheckCircle2, KeyRound, PlugZap } from "lucide-react"

import { Chip, SectionCard } from "@/components/connected-business/page-ui"
import { buttonVariants } from "@/components/ui/button"
import { formatTimestamp } from "@/lib/client/format"
import type { IntakeView } from "@/lib/existing-business/view"

/**
 * The completed connection, reduced to one card.
 *
 * Once the three setup steps are finished the overview stops carrying the
 * stepper: the key, the handshake snippet and the step rail move to
 * `/business/<id>/connection`, and this summary is the way back to them.
 */
export function ConnectionSummary({
  businessId,
  connection,
  hostname,
  domainVerified,
}: {
  businessId: string
  connection: IntakeView["connection"]
  hostname?: string
  domainVerified: boolean
}) {
  const displayHost = hostname?.replace(/^https?:\/\//, "").replace(/\/$/, "")

  return (
    <SectionCard
      icon={PlugZap}
      title="Connection"
      description="Your application is connected. Atai now works from live signals, not only the first website read."
      actions={
        <Link href={`/business/${businessId}/connection`} className={buttonVariants({ variant: "outline", size: "sm" })}>
          Connection details
          <ArrowRight className="size-3.5" />
        </Link>
      }
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Chip tone="success">
            <CheckCircle2 className="size-3" aria-hidden />
            Connected
          </Chip>
          {connection.lastSeenAt ? <Chip>Last call {formatTimestamp(connection.lastSeenAt)}</Chip> : null}
          {domainVerified ? <Chip>Domain proved</Chip> : null}
          {connection.guideIssuedAt ? (
            <Chip>
              <KeyRound className="size-3" aria-hidden />
              Key issued
            </Chip>
          ) : null}
        </div>
        <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
          {displayHost ? `${displayHost} is proved and calling Atai. ` : ""}
          The key and handshake instructions live on the Connection page, so this overview stays focused on applications
          and growth.
        </p>
      </div>
    </SectionCard>
  )
}
