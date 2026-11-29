import "server-only"

import { handleRouteError, ok } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { disconnectBuilder, updateBuilderSettings } from "@/lib/connected-business/builders/service"
import { z } from "zod"

const SettingsSchema = z.object({
  autopilot: z.boolean().optional(),
  isDefault: z.boolean().optional(),
}).refine((value) => value.autopilot !== undefined || value.isDefault !== undefined, {
  message: "No settings provided.",
})

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ businessId: string; connectionId: string }> },
) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "write")
    const { businessId, connectionId } = await params
    const parsed = SettingsSchema.safeParse(await req.json().catch(() => null))
    if (!parsed.success) return Response.json({ error: { message: "Check the builder settings." } }, { status: 422 })
    return ok({
      connection: await updateBuilderSettings({
        businessId,
        connectionId,
        actor: actorOf(user),
        ...parsed.data,
      }),
    })
  } catch (error) {
    return handleRouteError("api.businesses.builders.connection.patch", error)
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ businessId: string; connectionId: string }> },
) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "write")
    const { businessId, connectionId } = await params
    await disconnectBuilder({ businessId, connectionId, actor: actorOf(user) })
    return ok({ disconnected: true })
  } catch (error) {
    return handleRouteError("api.businesses.builders.connection.delete", error)
  }
}
