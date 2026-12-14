import { notFound, redirect } from "next/navigation"
import { Building2 } from "lucide-react"

import { BusinessShell } from "@/components/connected-business/business-shell"
import { LockedFeaturePage } from "@/components/billing/locked-feature"
import { getCurrentUser } from "@/lib/auth/session"
import { requireBusinessAccess } from "@/lib/business/access"
import { businessWorkspaceAccess } from "@/lib/business/flags"
import { userActor } from "@/lib/business/permissions"
import { AppError } from "@/lib/errors"
import { isPublicDemo } from "@/lib/demo/constants"

export const dynamic = "force-dynamic"

/**
 * The connected-business workspace.
 *
 * Two gates, in order: the surface must be open for the account
 * (`businessWorkspaceAccess` — an active member is always inside), and the
 * caller must hold `business.read` on this specific business. A non-member gets
 * 404, never 403, so the workspace never discloses that a business exists.
 *
 * Each page repeats the authorisation call: a layout gate does not excuse a
 * page gate, because pages are also reachable through other render paths.
 */
export default async function BusinessLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ businessId: string }>
}) {
  const { businessId } = await params
  const user = await getCurrentUser()
  if (!user) redirect(`/login?next=${encodeURIComponent(`/business/${businessId}`)}`)
  if (isPublicDemo(user)) redirect(`/demo/unlock?next=${encodeURIComponent(`/business/${businessId}`)}`)
  if (!user.emailVerified) redirect(`/verify-email-required?next=${encodeURIComponent(`/business/${businessId}`)}`)

  const surface = await businessWorkspaceAccess(user.id, businessId)
  if (!surface.enabled) notFound()

  let business
  try {
    const access = await requireBusinessAccess({
      businessId,
      actor: userActor(user.id),
      permission: "business.read",
    })
    business = access.business
  } catch (error) {
    if (error instanceof AppError && error.code === "PLAN_LIMIT") {
      return (
        <div className="mx-auto flex min-h-[70svh] w-full max-w-5xl items-center px-4 py-10 sm:px-6">
          <LockedFeaturePage
            feature="Connected business"
            requiredPlan="Higher plan"
            title="The connected-business workspace is not on this plan"
            description={error.message}
            plans={[]}
            icon={Building2}
            primaryHref="/settings/billing"
            primaryLabel="See plans"
          />
        </div>
      )
    }
    if (
      error instanceof AppError &&
      (error.code === "NOT_FOUND" || error.code === "BUSINESS_NOT_FOUND")
    ) {
      notFound()
    }
    // A permission refusal or a suspended business is not a missing page; let
    // the segment error boundary explain it.
    throw error
  }

  const canManageIntegrations = await requireBusinessAccess({
    businessId,
    actor: userActor(user.id),
    permission: "integrations.manage",
  })
    .then(() => true)
    .catch(() => false)

  const canPublishGrowth = await requireBusinessAccess({
    businessId,
    actor: userActor(user.id),
    permission: "growth.publish",
  })
    .then(() => true)
    .catch(() => false)

  return (
    <BusinessShell
      businessId={business.id}
      businessName={business.name}
      businessLogoUrl={business.logoUrl ?? null}
      status={business.status}
      showBuilder={canManageIntegrations}
      showStudio={canPublishGrowth}
    >
      {children}
    </BusinessShell>
  )
}
