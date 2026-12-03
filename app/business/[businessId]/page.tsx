import Link from "next/link"
import { Code2, Globe, Rocket, ShieldQuestion } from "lucide-react"

import { BusinessSummaryHeader } from "@/components/connected-business/business-summary-header"
import { EmptyPanel, SectionCard } from "@/components/connected-business/page-ui"
import { BusinessProfile } from "@/components/existing-business/business-profile"
import { Button, buttonVariants } from "@/components/ui/button"
import { builderDashboard } from "@/lib/connected-business/builders/service"
import { businessPageContext } from "@/lib/connected-business/page-context"
import { businessBaseRef } from "@/lib/connected-business/surface"
import { requireBusinessAccess } from "@/lib/business/access"
import { userActor } from "@/lib/business/permissions"
import { listProjectDomains } from "@/lib/domain/service"
import { businessSteps } from "@/lib/existing-business/steps"
import { buildIntakeView } from "@/lib/existing-business/view"
import { store } from "@/lib/store/store"

export const dynamic = "force-dynamic"

/**
 * The connected business's home.
 *
 * While setup is unfinished it is the existing onboarding stepper — assessment,
 * domain proof, connection — rendered inside the business workspace. Once all
 * three steps are done the stepper moves to `/connection` and this page keeps
 * only one summary header plus a compact coding-agent card, so the overview
 * stays focused on the business itself.
 */
export default async function BusinessOverviewPage({
  params,
}: {
  params: Promise<{ businessId: string }>
}) {
  const { businessId } = await params
  const { user, business, anchor } = await businessPageContext(businessId, "business.read")

  if (!anchor) return <NoAnchorYet businessId={business.id} />

  const project = await store.getProject(anchor.projectId)
  if (!project) return <NoAnchorYet businessId={business.id} />

  const domains = await listProjectDomains(anchor.projectId)
  const view = buildIntakeView(project, domains)
  const { steps, current } = businessSteps(view)
  const setupComplete = current === -1
  const doneCount = steps.filter((step) => step.done).length
  const pagesRead = project.intake?.website?.reading?.pages.length ?? 0
  const hostname = view.domain.hostname ?? view.website.url?.replace(/^https?:\/\//, "").replace(/\/$/, "")
  const canManageBuilders = await requireBusinessAccess({
    businessId: business.id,
    actor: userActor(user.id),
    permission: "integrations.manage",
  })
    .then(() => true)
    .catch(() => false)
  const builderEligible = view.domain.verified && canManageBuilders
  const builder = builderEligible
    ? await builderDashboard({ businessId: business.id, actor: userActor(user.id) }).catch(() => null)
    : null

  return (
    <div className="flex flex-col gap-6">
      <BusinessSummaryHeader
        title={business.name}
        description={
          setupComplete
            ? "All three steps are done. Your co-founder can see this business now — ask it anything, or open the read behind its advice."
            : `${doneCount} of ${steps.length} steps done. Finish this one and the next opens on its own.`
        }
        logoUrl={business.logoUrl}
        industry={business.industry}
        hostname={hostname}
        domainVerified={view.domain.verified}
        connected={view.connection.status === "verified"}
        lastSeenAt={view.connection.lastSeenAt}
        keyIssuedAt={view.connection.guideIssuedAt}
        pagesRead={pagesRead}
        objectives={view.objectives.map((objective) => objective.label)}
        firstReadHref={view.assessment.result ? `/business/${business.id}/seo-conversion-audit` : undefined}
        connectionHref={setupComplete ? `/business/${business.id}/connection` : undefined}
        askHref={`/cofounder?scope=business&scopeId=${encodeURIComponent(business.id)}`}
      />

      {setupComplete ? (
        <SectionCard
          icon={Rocket}
          title="Onboard your application or business"
          description="A guided path that takes Atai from connected to genuinely useful — analytics, a site audit, your first campaign and more. Your progress is saved as you go."
          actions={
            <Link href={`/business/${business.id}/onboarding`} className={buttonVariants()}>
              Start onboarding
            </Link>
          }
        />
      ) : null}

      {setupComplete ? null : (
        <BusinessProfile
          projectId={anchor.projectId}
          initialView={view}
          base={businessBaseRef(business.id)}
          apiBase={`/api/businesses/${business.id}`}
          costUrl={`/api/billing/business-connect?businessId=${business.id}`}
          engineSettingsNext={`/business/${business.id}`}
          hideHeader
        />
      )}

      {builderEligible ? (
        <SectionCard
          icon={Code2}
          title={builder && builder.connections.length > 0 ? "Your coding agent" : "Connect your coding agent"}
          description={
            builder
              ? `${builder.connections.length} builder${builder.connections.length === 1 ? "" : "s"} connected · ${builder.tasks.length} implementation task${builder.tasks.length === 1 ? "" : "s"} · Approval-first.`
              : "Builder status could not be loaded. Open the builder page to connect an agent or try again."
          }
          actions={
            <Link href={`/business/${business.id}/builder`} className={buttonVariants({ size: "sm" })}>
              {builder && builder.connections.length > 0 ? "Open builder" : "Connect builder"}
            </Link>
          }
        />
      ) : null}

      {canManageBuilders && !view.domain.verified ? (
        <SectionCard
          icon={ShieldQuestion}
          title="Connect your coding agent"
          description="Unlocks after the website or domain is proved. Atai will not send work to a builder for a business it has not proved you own."
          actions={
            <Button variant="outline" size="sm" disabled>
              Locked until domain is proved
            </Button>
          }
        />
      ) : null}
    </div>
  )
}

/**
 * A business with no anchor project has nothing to read yet. It is not an
 * error: it is a business that was added by name, before a site was connected.
 */
function NoAnchorYet({ businessId }: { businessId: string }) {
  return (
    <EmptyPanel
      icon={Globe}
      title="Connect the site this business runs on"
      description="Once the address is connected and proved, Atai can read it, tell you what to fix first, and help you market and grow — without touching your codebase."
      action={
        <>
          <Link href="/new/existing" className={buttonVariants()}>
            Connect an existing business
          </Link>
          <Link href={`/business/${businessId}/applications`} className={buttonVariants({ variant: "outline" })}>
            See applications
          </Link>
        </>
      }
    />
  )
}
