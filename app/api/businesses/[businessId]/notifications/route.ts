import { z } from "zod"

import { fail, handleRouteError, ok } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { requireBusinessAccess } from "@/lib/business/access"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { updateBusinessNotificationPreferences } from "@/lib/business/notifications"
import {
  DEFAULT_BUSINESS_NOTIFICATION_PREFERENCES,
  readBusinessNotificationPreferences,
} from "@/lib/notifications/business-preferences"

const PreferencesSchema = z
  .object({
    weeklySummary: z.boolean().optional(),
    lowCredits: z.boolean().optional(),
    connectionFailures: z.boolean().optional(),
    security: z.boolean().optional(),
  })
  .refine(
    (value) => Object.values(value).some((entry) => entry !== undefined),
    "Choose at least one notification setting.",
  )

export async function GET(_request: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "read")
    const { businessId } = await params
    await requireBusinessAccess({ businessId, actor: actorOf(user), permission: "business.read" })
    const preferences = await readBusinessNotificationPreferences(businessId)
    return ok({ preferences: preferences ?? DEFAULT_BUSINESS_NOTIFICATION_PREFERENCES })
  } catch (error) {
    return handleRouteError("api.businesses.notifications.get", error)
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "write")
    const { businessId } = await params
    const parsed = PreferencesSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) {
      return fail(
        "VALIDATION",
        parsed.error.issues[0]?.message ?? "Choose at least one notification setting.",
        422,
      )
    }
    const preferences = await updateBusinessNotificationPreferences({
      businessId,
      actor: actorOf(user),
      patch: parsed.data,
    })
    return ok({
      preferences: {
        weeklySummary: preferences.weeklySummary,
        lowCredits: preferences.lowCredits,
        connectionFailures: preferences.connectionFailures,
        security: preferences.security,
      },
    })
  } catch (error) {
    return handleRouteError("api.businesses.notifications.patch", error)
  }
}
