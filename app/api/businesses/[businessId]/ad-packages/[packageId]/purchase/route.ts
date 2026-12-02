import "server-only"

import { z } from "zod"

import { fail, failInsufficientCredits, handleRouteError, ok } from "@/lib/api/respond"
import { readJsonBody } from "@/lib/api/request-body"
import { requireUser } from "@/lib/auth/session"
import { requireWorkspace } from "@/lib/business/http"
import { getAvailableCredits } from "@/lib/billing/credit-service"
import { adPackageRequestView, purchaseAdPackage } from "@/lib/connected-business/ads-packages"
import { AppError } from "@/lib/errors"
import { getPricingPackage } from "@/lib/marketing/ads/pricing"

/**
 * POST /api/businesses/[businessId]/ad-packages/[packageId]/purchase
 *
 * The package is the quotation: the request is created, the proposal is issued
 * at the package price, the founder accepts by buying, and the existing ads
 * ledger takes the credits. A shortfall is a real 402 with both numbers.
 */

const BodySchema = z
  .object({
    idempotencyKey: z.string().min(8).max(120),
    pitch: z.string().trim().min(20).max(1000),
  })
  .strict()

export async function POST(
  req: Request,
  { params }: { params: Promise<{ businessId: string; packageId: string }> },
) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "write")
    const { businessId, packageId } = await params

    const parsed = BodySchema.safeParse(await readJsonBody(req, 4096))
    if (!parsed.success) {
      return fail("VALIDATION", "Tell us what to promote (at least 20 characters) and send a request key.", 422)
    }

    const purchase = await purchaseAdPackage({
      businessId,
      userId: user.id,
      packageId,
      pitch: parsed.data.pitch,
      idempotencyKey: parsed.data.idempotencyKey,
    })
    return ok({ request: adPackageRequestView(purchase.request), package: purchase.package })
  } catch (error) {
    if (error instanceof AppError && error.code === "INSUFFICIENT_CREDITS") {
      const { packageId } = await params
      const [pkg, available] = await Promise.all([
        getPricingPackage(packageId).catch(() => null),
        getAvailableCredits((await requireUser()).id).catch(() => 0),
      ])
      return failInsufficientCredits({
        required: pkg?.creditsPrice ?? 0,
        available,
        message: pkg
          ? `This package costs ${pkg.creditsPrice.toLocaleString()} credits and you have ${available.toLocaleString()} available.`
          : undefined,
      })
    }
    if (
      error instanceof AppError &&
      (error.code === "VALIDATION" || error.code === "NOT_FOUND" || error.code === "BUSINESS_FORBIDDEN")
    ) {
      return fail(error.code, error.message, error.status)
    }
    return handleRouteError("businesses.ad-packages.purchase", error)
  }
}
