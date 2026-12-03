import Link from "next/link"
import { ArrowLeft } from "lucide-react"

import { BlogStudio } from "@/components/connected-business/blog-studio"
import { BlogWritingPlaybookDownload } from "@/components/connected-business/blog-writing-playbook-download"
import { Chip, PageHero } from "@/components/connected-business/page-ui"
import { blogStudioSnapshot } from "@/lib/connected-business/blog-studio"
import { businessPageContext } from "@/lib/connected-business/page-context"
import { auditableSiteUrl } from "@/lib/connected-business/site-url"
import { SITE_URL } from "@/lib/env"

export const dynamic = "force-dynamic"

/**
 * The Blog Studio: posts a founder writes for the Atai blog, from a Growth
 * Package. Submitting is the billable event; publishing is an editor's
 * decision, never this page's.
 */
export default async function BlogStudioPage({ params }: { params: Promise<{ businessId: string }> }) {
  const { businessId } = await params
  const { user, business, project } = await businessPageContext(businessId, "content.write")
  const snapshot = await blogStudioSnapshot({ businessId: business.id, userId: user.id })
  const site = await auditableSiteUrl(project, business.id)

  return (
    <div className="flex flex-col gap-6">
      <PageHero
        eyebrow="Growth · Studio"
        title="Blog Studio"
        description="Write a post for the Atai blog. Our editors review it before it is published — you keep the byline and the link."
        meta={
          <Chip tone={snapshot.entitlements.postCreditsRemaining > 0 ? "success" : "muted"}>
            {snapshot.entitlements.postCreditsRemaining} of {snapshot.entitlements.postCreditsTotal} post credits left
          </Chip>
        }
        actions={<BlogWritingPlaybookDownload label="Writing playbook (.md)" />}
      />

      <BlogStudio
        businessId={business.id}
        initial={snapshot}
        businessName={business.name}
        siteUrl={site?.url ?? null}
        blogSiteUrl={SITE_URL}
        canBuy={project?.userId === user.id}
      />

      <Link
        href={`/business/${business.id}/onboarding`}
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" aria-hidden />
        Back to Getting started
      </Link>
    </div>
  )
}
