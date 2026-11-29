"use client"

import { postJson } from "@/lib/client/api"
import { restorePendingStart } from "@/lib/auth/client-intent"

export type CheckoutReturn = {
  next: "start" | "billing" | "none"
  /** The plan the synced subscription actually put the account on, when known. */
  planId: string | null
}

export async function applyCheckoutReturn(search: URLSearchParams): Promise<CheckoutReturn> {
  const subscriptionId = search.get("subscription_id")
  const status = search.get("status")
  if (!subscriptionId || (status && status !== "active" && status !== "succeeded")) {
    return { next: "none", planId: null }
  }

  let planId: string | null = null
  try {
    const synced = await postJson<{ recorded?: boolean; planId?: string }>("/api/billing/sync", { subscriptionId })
    if (synced?.recorded && typeof synced.planId === "string" && synced.planId) {
      planId = synced.planId
    }
  } catch {
    /* webhook may still catch up */
  }

  const pending = await restorePendingStart()
  return { next: pending?.prompt ? "start" : "billing", planId }
}
