import "server-only"

import { z } from "zod"

import { fail, failInsufficientCredits, handleRouteError, ok } from "@/lib/api/respond"
import { readJsonBody } from "@/lib/api/request-body"
import { requireUser } from "@/lib/auth/session"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { getAvailableCredits } from "@/lib/billing/credit-service"
import { purchasePackageForBusiness } from "@/lib/connected-business/growth-packages"
import { AppError } from "@/lib/errors"
import { getGrowthPackage } from "@/lib/growth-packages/catalog"

/**
 * POST /api/businesses/[businessId]/growth-packages/[packageId]/purchase
 *
 * Charges the acting member's Atai Credits and records the entitlement on the
 * business. The client key makes a double click or a retried request charge
 * once. A shortfall is a real 402 with both numbers, so the UI can say exactly
 * how many credits are missing instead of a bare "payment failed".
 */

const BodySchema = z.object({ idempotencyKey: z.string().min(8).max(120) }).strict()

export async function POST(
  req: Request,
  { params }: { params: Promise<{ businessId: string; packageId: string }> },
) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "write")
    const { businessId, packageId } = await params

    const parsed = BodySchema.safeParse(await readJsonBody(req, 2048))
    if (!parsed.success) return fail("VALIDATION", "A purchase needs an idempotency key.", 422)

    const purchase = await purchasePackageForBusiness({
      businessId,
      actor: actorOf(user),
      packageId,
      idempotencyKey: parsed.data.idempotencyKey,
    })

    return ok({ purchase })
  } catch (error) {
    if (error instanceof AppError && error.code === "INSUFFICIENT_CREDITS") {
      // The service does not read a balance twice; the refusal is the one place
      // that needs both numbers side by side.
      const { packageId } = await params
      const [pkg, available] = await Promise.all([
        getGrowthPackage(packageId).catch(() => null),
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
    return handleRouteError("businesses.growth-packages.purchase", error)
  }
}

