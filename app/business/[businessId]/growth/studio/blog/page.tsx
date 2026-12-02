import Link from "next/link"
import { ArrowLeft } from "lucide-react"

import { BlogStudio } from "@/components/connected-business/blog-studio"
import { Chip, PageHero } from "@/components/connected-business/page-ui"
import { blogStudioSnapshot } from "@/lib/connected-business/blog-studio"
import { businessPageContext } from "@/lib/connected-business/page-context"

export const dynamic = "force-dynamic"

/**
 * The Blog Studio: posts a founder writes for the Atai blog, from a Growth
 * Package. Submitting is the billable event; publishing is an editor's
 * decision, never this page's.
 */
export default async function BlogStudioPage({ params }: { params: Promise<{ businessId: string }> }) {
  const { businessId } = await params
  const { user, business } = await businessPageContext(businessId, "content.write")
  const snapshot = await blogStudioSnapshot({ businessId: business.id, userId: user.id })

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
      />

      <BlogStudio businessId={business.id} initial={snapshot} />

      <Link
        href={`/business/${business.id}/growth`}
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" aria-hidden />
        Back to growth
      </Link>
    </div>
  )
}
