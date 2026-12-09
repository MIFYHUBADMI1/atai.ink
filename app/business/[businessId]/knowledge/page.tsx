import Link from "next/link"
import { redirect } from "next/navigation"
import { BookOpen, LockKeyhole } from "lucide-react"

import { KnowledgeWorkspace } from "@/components/connected-business/knowledge-workspace"
import { Chip, EmptyPanel, PageHero } from "@/components/connected-business/page-ui"
import { buttonVariants } from "@/components/ui/button"
import { requireBusinessAccess } from "@/lib/business/access"
import { businessPageContext } from "@/lib/connected-business/page-context"
import { getKnowledgeOverview } from "@/lib/connected-business/knowledge/service"
import { AppError } from "@/lib/errors"

export const dynamic = "force-dynamic"

export default async function BusinessKnowledgePage({
  params,
}: {
  params: Promise<{ businessId: string }>
}) {
  const { businessId } = await params
  const { user, actor, business, anchor, project } = await businessPageContext(businessId, "business.read")

  if (!anchor || !project) redirect(`/business/${business.id}`)

  let overview
  try {
    overview = await getKnowledgeOverview({ businessId: business.id, actor, userId: user.id })
  } catch (error) {
    if (
      error instanceof AppError &&
      (error.code === "KNOWLEDGE_BASE_UNAVAILABLE" || error.code === "KNOWLEDGE_BASE_NOT_LAUNCHED")
    ) {
      const upgrade = error.code === "KNOWLEDGE_BASE_UNAVAILABLE"
      return (
        <div className="flex flex-col gap-5">
          <PageHero
            eyebrow="Knowledge base"
            title="The memory behind every answer."
            description="A business knowledge base turns the evidence Atai already holds into cited answers your co-founder can use."
          />
          <EmptyPanel
            headingLevel="h2"
            icon={LockKeyhole}
            title={upgrade ? "Knowledge base is part of Scale" : "Knowledge base is not available yet"}
            description={
              upgrade
                ? "Upgrade this business's plan to index its website read, assessment, applications, SEO audits, notes and files, then search them with citations."
                : "The feature is being prepared. Nothing is indexed or charged until it is available."
            }
            action={
              <div className="flex flex-wrap gap-2">
                {upgrade ? (
                  <Link href="/settings/billing" className={buttonVariants()}>
                    View plans
                  </Link>
                ) : null}
                <Link href={`/business/${business.id}`} className={buttonVariants({ variant: "outline" })}>
                  Back to overview
                </Link>
              </div>
            }
          />
        </div>
      )
    }
    if (error instanceof AppError && error.code === "BUSINESS_NOT_MIGRATED") redirect(`/business/${business.id}`)
    throw error
  }

  const canManage = await requireBusinessAccess({
    businessId: business.id,
    actor,
    permission: "business.manage",
  })
    .then(() => true)
    .catch(() => false)

  return (
    <div className="flex flex-col gap-5">
      <PageHero
        eyebrow="Knowledge base"
        title="The memory behind every answer."
        description="Search what Atai has read about this business — the website, the assessment, applications, SEO audits, saved conversations, notes and files. Every answer cites the document it came from."
        leading={
          <span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/15">
            <BookOpen className="size-5" aria-hidden />
          </span>
        }
        meta={
          <>
            <Chip tone="primary">{overview.stats.documents} documents</Chip>
            <Chip tone="success">{overview.stats.chunks} passages</Chip>
            <Chip tone="muted">Cited search</Chip>
            <Chip tone="muted">Conversations stay private</Chip>
          </>
        }
      />
      <KnowledgeWorkspace businessId={business.id} overview={overview} canManage={canManage} userId={user.id} />
    </div>
  )
}
