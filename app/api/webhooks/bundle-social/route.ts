import "server-only"

import { fail, handleRouteError, ok } from "@/lib/api/respond"
import { isBundleSocialWebhookConfigured, bundleSocialConfig } from "@/lib/social/config"
import { applyBundleSocialEvent } from "@/lib/social/webhook-effects"
import { parseBundleSocialEvent, verifyBundleSocialSignature } from "@/lib/social/webhook"

export const maxDuration = 60

export async function POST(request: Request) {
  try {
    if (!isBundleSocialWebhookConfigured()) {
      return fail("SOCIAL_NOT_CONFIGURED", "Social publishing is not configured yet.", 503)
    }

    const rawBody = await request.text()
    const signature = request.headers.get("x-signature")
    if (!verifyBundleSocialSignature(rawBody, signature, bundleSocialConfig().webhookSecret)) {
      return fail("UNAUTHORIZED", "Invalid webhook signature.", 401)
    }

    const event = parseBundleSocialEvent(rawBody)
    if (!event) return fail("VALIDATION", "Malformed webhook payload.", 400)

    const result = await applyBundleSocialEvent(event)
    return ok(result)
  } catch (error) {
    return handleRouteError("api.webhooks.bundle-social", error)
  }
}
