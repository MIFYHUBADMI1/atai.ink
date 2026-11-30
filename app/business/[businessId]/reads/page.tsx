import Link from "next/link"
import { BadgeCheck, BookOpenCheck, Globe, ScanText, ShieldQuestion, Sparkles } from "lucide-react"

import { NotConnected } from "@/components/connected-business/not-connected"
import { Chip, EmptyPanel, PageHero, SectionCard } from "@/components/connected-business/page-ui"
import { SiteReadingCard } from "@/components/connected-business/site-reading-card"
import { AssessmentReport } from "@/components/existing-business/assessment-report"
import { buttonVariants } from "@/components/ui/button"
import { formatTimestamp } from "@/lib/client/format"
import { businessPageContext } from "@/lib/connected-business/page-context"
import { buildIntakeView } from "@/lib/existing-business/view"
import { listProjectDomains } from "@/lib/domain/service"

export const dynamic = "force-dynamic"

/**
 * The co-founder's read, on its own page.
 *
 * The overview and connection page carry only the summary and the way here.
 * This is where the assessment and the pages it was written from live, so a
 * founder can read the reasoning without the setup chrome around it.
 */
export default async function BusinessReadsPage({
  params,
}: {
  params: Promise<{ businessId: string }>
}) {
  const { businessId } = await params
  const { business, project } = await businessPageContext(businessId, "growth.read")

  if (!project) return <NotConnected businessId={business.id} what="co-founder reads" />

  const domains = await listProjectDomains(project.id)
  const view = buildIntakeView(project, domains)
  const reading = project.intake?.website?.reading ?? null
  const assessment = view.assessment.result
  const hostname = view.domain.hostname ?? view.website.url?.replace(/^https?:\/\//, "").replace(/\/$/, "") ?? null
  const pagesRead = reading?.pages.length ?? 0

  return (
    <div className="flex flex-col gap-6">
      <PageHero
        eyebrow="Co-founder reads"
        title="What your co-founder read"
        description="The assessment and the pages behind it. Every line here comes from your site, your description or a clearly labelled assumption — never from invented traffic, revenue or rankings."
        meta={
          <>
            {hostname ? (
              <Chip tone="primary">
                <Globe className="size-3" aria-hidden />
                <span className="break-all">{hostname}</span>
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
            {assessment?.generatedAt ? <Chip>Written {formatTimestamp(assessment.generatedAt)}</Chip> : null}
          </>
        }
        actions={
          <Link href={`/business/${business.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
            Back to overview
          </Link>
        }
      />

      {assessment ? (
        <SectionCard
          icon={Sparkles}
          title="The first read"
          description="What Atai understood, what it recommends first, and the evidence behind each call."
        >
          <AssessmentReport assessment={assessment} />
        </SectionCard>
      ) : (
        <EmptyPanel
          icon={BookOpenCheck}
          title="No read has been written yet"
          description="The first read appears here once the assessment has finished. It is written from your own words and the public pages of your site."
          action={
            <Link href={`/business/${business.id}`} className={buttonVariants()}>
              Back to the setup
            </Link>
          }
        />
      )}

      <SiteReadingCard
        businessId={business.id}
        reading={reading}
        hostname={hostname}
        verified={view.domain.verified}
      />
    </div>
  )
}
