import Link from "next/link"
import { Code2, ShieldCheck } from "lucide-react"

import { BuilderWorkspace } from "@/components/connected-business/builder-workspace"
import { Chip, EmptyPanel, PageHero } from "@/components/connected-business/page-ui"
import { buttonVariants } from "@/components/ui/button"
import { builderDashboard } from "@/lib/connected-business/builders/service"
import { businessPageContext } from "@/lib/connected-business/page-context"
import { listProjectDomains } from "@/lib/domain/service"
import { userActor } from "@/lib/business/permissions"

export const dynamic = "force-dynamic"

/**
 * Connect a coding agent to a connected business.
 *
 * The page is business-addressed and membership-gated. It never exposes the
 * anchor project id, credentials or repository contents to the browser.
 */
export default async function BusinessBuilderPage({ params }: { params: Promise<{ businessId: string }> }) {
  const { businessId } = await params
  const { user, business, project } = await businessPageContext(businessId, "integrations.manage")
  const domains = project ? await listProjectDomains(project.id) : []
  if (!domains.some((domain) => domain.status === "verified")) {
    return (
      <EmptyPanel
        icon={ShieldCheck}
        title="Prove your domain first"
        description="Connecting a coding agent unlocks after the website or domain verification step is complete. Atai will not send work to a builder for a business it has not proved you own."
        action={
          <Link href={`/business/${business.id}`} className={buttonVariants()}>
            Finish verification in Overview
          </Link>
        }
      />
    )
  }
  const dashboard = await builderDashboard({
    businessId: business.id,
    actor: userActor(user.id),
    includeRepositoryContext: true,
  })

  return (
    <div className="flex flex-col gap-6">
      <PageHero
        eyebrow="Builder"
        title="Connect your coding agent"
        description="Atai owns the business read, the plan and the orchestration. Your coding agent owns the implementation. Nothing is sent until you approve a task."
        meta={
          <>
            <Chip tone="primary">
              <Code2 className="size-3" aria-hidden />
              {dashboard.connections.length} connected
            </Chip>
            <Chip tone="muted">
              <ShieldCheck className="size-3" aria-hidden />
              Approval-first
            </Chip>
          </>
        }
      />
      <BuilderWorkspace businessId={business.id} initial={dashboard} />
    </div>
  )
}
