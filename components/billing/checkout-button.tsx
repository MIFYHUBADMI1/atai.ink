"use client"

import { useEffect, useRef, useState } from "react"
import { cn } from "@/lib/utils"

/**
 * The checkout request is bounded. A hung provider call used to leave the
 * button spinning forever; after this long the founder gets the retry controls
 * back instead.
 */
const CHECKOUT_TIMEOUT_MS = 45_000

interface CheckoutButtonProps {
  /** 'subscription' or 'permanent' */
  type: "subscription" | "permanent"
  /** Plan ID (for subscriptions) or pack ID (for permanent credits) */
  productId: string
  /** Billing cycle for commercial subscriptions. Default monthly. */
  billingCycle?: "monthly" | "annual"
  children: React.ReactNode
  className?: string
  disabled?: boolean
  returnPath?: string
  onBeforeCheckout?: () => void | Promise<void>
}

/**
 * Initiates a Dodo Payments checkout session and redirects the user.
 *
 * Flow:
 * 1. POST to /api/billing/checkout with product details
 * 2. Receive checkout_url from Dodo
 * 3. Redirect user to Dodo hosted checkout
 * 4. After payment, Dodo sends webhook → we grant credits
 */
export function CheckoutButton({
  type,
  productId,
  billingCycle,
  children,
  className,
  disabled = false,
  returnPath,
  onBeforeCheckout,
}: CheckoutButtonProps) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [timedOut, setTimedOut] = useState(false)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => () => abortRef.current?.abort(), [])

  async function handleCheckout() {
    if (loading || disabled) return
    setLoading(true)
    setError(null)
    setTimedOut(false)

    const controller = new AbortController()
    abortRef.current = controller
    const timer = setTimeout(() => controller.abort(), CHECKOUT_TIMEOUT_MS)

    try {
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, productId, billingCycle, returnPath }),
        signal: controller.signal,
      })

      const json = await res.json()

      if (json.ok && json.data?.checkoutUrl) {
        clearTimeout(timer)
        await onBeforeCheckout?.()
        window.location.href = json.data.checkoutUrl
        return
      }

      const msg = json.error?.message ?? "Failed to start checkout. Please try again."
      setError(msg)
      setLoading(false)
    } catch (err) {
      if ((err as { name?: string } | null)?.name === "AbortError") {
        setTimedOut(true)
        setError("Checkout is taking longer than expected. Try again, or reload the page.")
      } else {
        setError("Network error. Please check your connection and try again.")
      }
      setLoading(false)
    } finally {
      clearTimeout(timer)
      abortRef.current = null
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <button
        onClick={() => void handleCheckout()}
        disabled={loading || disabled}
        className={cn(
          "inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium transition-colors",
          "bg-primary text-primary-foreground hover:bg-primary/90",
          "disabled:opacity-50 disabled:cursor-not-allowed",
          className,
        )}
      >
        {loading ? (
          <>
            <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
            Redirecting...
          </>
        ) : timedOut ? (
          "Try again"
        ) : (
          children
        )}
      </button>
      {error && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-destructive">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="underline underline-offset-2 hover:text-destructive/80"
          >
            Reload page
          </button>
        </div>
      )}
    </div>
  )
}
