import Link from "next/link"
import { BadgeCheck, Code2, Globe, PlugZap, ScanText, ShieldQuestion } from "lucide-react"

import { Chip, EmptyPanel, PageHero, SectionCard } from "@/components/connected-business/page-ui"
import { ConnectionSummary } from "@/components/connected-business/connection-summary"
import { BusinessProfile } from "@/components/existing-business/business-profile"
import { Button, buttonVariants } from "@/components/ui/button"
import { businessBaseRef } from "@/lib/connected-business/surface"
import { builderDashboard } from "@/lib/connected-business/builders/service"
import { businessPageContext } from "@/lib/connected-business/page-context"
import { userActor } from "@/lib/business/permissions"
import { requireBusinessAccess } from "@/lib/business/access"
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
 * only a compact connection summary, so the overview stays focused on the
 * business itself. The verification logic is not reimplemented here:
 * `BusinessProfile` owns it and the same API routes run it.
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
  const { current } = businessSteps(view)
  const setupComplete = current === -1
  const pagesRead = project.intake?.website?.reading?.pages.length ?? 0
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
      <PageHero
        eyebrow="Connected business"
        title={business.name}
        description="This workspace manages and grows the business you already run. Your code, database and hosting stay where they are — Atai never asks for them."
        meta={
          <>
            {view.website.url ? (
              <Chip tone="primary">
                <Globe className="size-3" aria-hidden />
                <span className="break-all">{view.website.url.replace(/^https?:\/\//, "")}</span>
              </Chip>
            ) : null}
            {view.domain.verified ? (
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
            {pagesRead > 0 ? (
              <Chip>
                <ScanText className="size-3" aria-hidden />
                {pagesRead} page{pagesRead === 1 ? "" : "s"} read
              </Chip>
            ) : null}
            {setupComplete ? (
              <Chip tone="success">
                <PlugZap className="size-3" aria-hidden />
                Connected
              </Chip>
            ) : null}
          </>
        }
      />

      {setupComplete ? (
        <ConnectionSummary
          businessId={business.id}
          connection={view.connection}
          hostname={view.domain.hostname ?? view.website.url}
          domainVerified={view.domain.verified}
        />
      ) : (
        <BusinessProfile
          projectId={anchor.projectId}
          initialView={view}
          base={businessBaseRef(business.id)}
          apiBase={`/api/businesses/${business.id}`}
          costUrl={`/api/billing/business-connect?businessId=${business.id}`}
          engineSettingsNext={`/business/${business.id}`}
          headingLevel="h2"
        />
      )}

      {builderEligible ? (
        <SectionCard
          icon={Code2}
          title="Connect Your Coding Agent"
          description="Already building with AI? Connect the tool that develops your application and let your Atai co-founder turn business insights into implementation tasks for it."
          actions={
            <Link href={`/business/${business.id}/builder`} className={buttonVariants()}>
              {builder && builder.connections.length > 0 ? "Manage your builder" : "Connect your builder"}
            </Link>
          }
        >
          <div className="flex flex-col gap-3">
            <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
              Your AI co-founder plans the work while your preferred coding agent handles implementation. Nothing is dispatched without your approval.
            </p>
            {builder ? (
              <div className="flex flex-wrap gap-2">
                <Chip tone={builder.connections.length > 0 ? "success" : "muted"}>
                  {builder.connections.length > 0 ? `${builder.connections.length} builder${builder.connections.length === 1 ? "" : "s"} connected` : "No builder connected yet"}
                </Chip>
                <Chip tone="muted">
                  {builder.tasks.length} implementation task{builder.tasks.length === 1 ? "" : "s"}
                </Chip>
                <Chip tone="muted">Approval-first</Chip>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                Builder status could not be loaded. Open the builder page to connect an agent or try again.
              </p>
            )}
          </div>
        </SectionCard>
      ) : null}

      {canManageBuilders && !view.domain.verified ? (
        <SectionCard
          icon={ShieldQuestion}
          title="Connect Your Coding Agent"
          description="This unlocks after the website or domain verification step is complete. Atai will not send work to a builder for a business it has not proved you own."
          actions={
            <Button variant="outline" disabled>
              Locked until domain is proved
            </Button>
          }
        >
          <p className="text-sm leading-6 text-muted-foreground">
            Finish the domain proof in the step above. Then the Connect your builder button appears here and in the Builder navigation.
          </p>
        </SectionCard>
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
