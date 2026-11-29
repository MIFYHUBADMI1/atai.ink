import "server-only"

import { z } from "zod"

import { fail, handleRouteError, ok } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { startLovableOAuth } from "@/lib/connected-business/builders/lovable"

const StartSchema = z
  .object({
    clientId: z.string().trim().min(1).max(300),
    clientSecret: z.string().trim().max(500).optional(),
  })
  .strip()

export async function POST(req: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "write")
    const { businessId } = await params
    const parsed = StartSchema.safeParse(await req.json().catch(() => ({})))
    if (!parsed.success) {
      return fail("VALIDATION", "Enter the Lovable OAuth Client ID from your workspace.", 422)
    }
    return ok(
      await startLovableOAuth({
        businessId,
        actor: actorOf(user),
        clientId: parsed.data.clientId,
        ...(parsed.data.clientSecret ? { clientSecret: parsed.data.clientSecret } : {}),
      }),
    )
  } catch (error) {
    return handleRouteError("api.businesses.builders.lovable.start", error)
  }
}
