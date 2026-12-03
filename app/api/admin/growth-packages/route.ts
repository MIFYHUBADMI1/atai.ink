import { z } from "zod"

import { fail, handleRouteError, ok } from "@/lib/api/respond"
import { requireAdmin } from "@/lib/auth/session"
import { listGrowthPackages, upsertGrowthPackage } from "@/lib/growth-packages/catalog"
import { listExpertPostQueue, packageView, purchaseView } from "@/lib/growth-packages/purchases"
import { GROWTH_PACKAGE_KINDS } from "@/lib/types/growth-packages"

/**
 * Admin: the growth-package catalogue and the expert-post queue.
 *
 * Same contract as `/api/admin/ads/packages`: the admin reads every row
 * (including inactive ones) and writes prices here. No customer route can.
 */

const UpsertSchema = z
  .object({
    id: z.string().min(1).max(80).optional(),
    kind: z.enum(GROWTH_PACKAGE_KINDS),
    name: z.string().min(1).max(80),
    description: z.string().max(800).optional(),
    creditsPrice: z.number().int().min(1).max(1_000_000),
    blogPostCredits: z.number().int().min(0).max(50),
    seoOptimisations: z.number().int().min(0).max(20).optional(),
    visibilityLiftPercent: z.number().int().min(0).max(100).optional(),
    durationDays: z.number().int().min(1).max(365).optional(),
    expertPostIncluded: z.boolean().optional(),
    expertPostSlaDays: z.number().int().min(0).max(30).optional(),
    active: z.boolean().optional(),
  })
  .strict()

export async function GET() {
  try {
    await requireAdmin()
    const [packages, queue] = await Promise.all([listGrowthPackages({ includeInactive: true }), listExpertPostQueue()])
    return ok({
      packages: packages.map(packageView),
      expertPostQueue: queue.map(purchaseView),
    })
  } catch (e) {
    return handleRouteError("api.admin.growth-packages.get", e)
  }
}

export async function POST(req: Request) {
  try {
    await requireAdmin()
    const parsed = UpsertSchema.safeParse(await req.json().catch(() => ({})))
    if (!parsed.success) return fail("VALIDATION", "Check the package fields.", 422)
    const pkg = await upsertGrowthPackage(parsed.data)
    return ok({ package: packageView(pkg) })
  } catch (e) {
    return handleRouteError("api.admin.growth-packages.post", e)
  }
}
