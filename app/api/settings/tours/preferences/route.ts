import { z } from "zod"
import { requireUser } from "@/lib/auth/session"
import { usersCol } from "@/lib/db/collections"
import { ok, fail, handleRouteError } from "@/lib/api/respond"
import { tourPreferencesForUser } from "@/lib/tour/server"

/**
 * GET   /api/settings/tours/preferences — the founder's guidance preferences.
 * PATCH /api/settings/tours/preferences — flip the in-context prompt bar.
 *
 * This only controls passive prompts. It never disables the Tour Center or a
 * tour the founder explicitly starts from `/tours`.
 */

const PatchSchema = z
  .object({
    showPrompts: z.boolean(),
  })
  .strict()

export async function GET() {
  try {
    const user = await requireUser({ allowPlanless: true })
    return ok({ preferences: await tourPreferencesForUser(user.id) })
  } catch (e) {
    return handleRouteError("api.settings.tours.preferences.get", e)
  }
}

export async function PATCH(req: Request) {
  try {
    const user = await requireUser({ allowPlanless: true })
    const body = PatchSchema.safeParse(await req.json().catch(() => null))
    if (!body.success) {
      return fail("VALIDATION", "Send { \"showPrompts\": true } or { \"showPrompts\": false }.", 422)
    }

    const col = await usersCol()
    await col.updateOne(
      { id: user.id },
      {
        $set: {
          "tourPreferences.showPrompts": body.data.showPrompts,
          updatedAt: Date.now(),
        },
      },
    )

    return ok({ preferences: { showPrompts: body.data.showPrompts } })
  } catch (e) {
    return handleRouteError("api.settings.tours.preferences.patch", e)
  }
}
