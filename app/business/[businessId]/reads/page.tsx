import { redirect } from "next/navigation"

export const dynamic = "force-dynamic"

/**
 * The co-founder's read now lives inside the SEO & conversion audit, because
 * the audit needs the same assessment and the same site read to explain its
 * findings. The old address stays as a redirect for bookmarks and old links.
 */
export default async function BusinessReadsPage({
  params,
}: {
  params: Promise<{ businessId: string }>
}) {
  const { businessId } = await params
  redirect(`/business/${businessId}/seo-conversion-audit`)
}
