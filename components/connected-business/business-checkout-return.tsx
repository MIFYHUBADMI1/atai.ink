"use client"

import { useEffect, useRef } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

import { applyCheckoutReturn } from "@/lib/billing/checkout-return-client"
import { useSession } from "@/lib/client/api"

const RETURN_PARAMS = ["subscription_id", "payment_id", "checkout_id", "status"]

/**
 * A checkout can start from the business rail and return to the business page.
 * Sync the subscription, refresh the shared session so the rail immediately
 * reflects the new plan/credits, and strip the provider query without sending
 * the founder to billing.
 */
export function BusinessCheckoutReturn() {
  const router = useRouter()
  const { session, refresh } = useSession()
  const handled = useRef(false)

  useEffect(() => {
    if (!session || handled.current) return

    const params = new URLSearchParams(window.location.search)
    if (!RETURN_PARAMS.some((name) => params.has(name))) return

    handled.current = true
    const cancelled = ["failed", "cancelled", "canceled"].includes(params.get("status") ?? "")

    void (async () => {
      if (!cancelled && params.get("subscription_id")) {
        await applyCheckoutReturn(params).catch(() => null)
      }
      await refresh()
      if (cancelled) toast.info("Checkout was cancelled. Nothing was charged.")
      else toast.success("Payment received. Your plan and credits are being updated.")

      const url = new URL(window.location.href)
      for (const name of RETURN_PARAMS) url.searchParams.delete(name)
      router.replace(`${url.pathname}${url.search}`, { scroll: false })
      router.refresh()
    })()
  }, [session, refresh, router])

  return null
}
