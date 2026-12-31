"use client"

import { useEffect } from "react"
import { usePathname } from "next/navigation"

type AtaiAnalyticsWindow = Window & {
  ataiAnalytics?: { track?: (name: string, properties?: Record<string, string>) => void }
}

/** Mark a control with this attribute to record it as the main call to action. */
export const CTA_ATTRIBUTE = "data-atai-cta"

type CtaElement = { getAttribute: (name: string) => string | null }
type ClosestTarget = { closest: (selector: string) => CtaElement | null }

/**
 * The label of the marked control a click landed on (or inside), or `null` for
 * an ordinary click. Kept pure so the mapping is testable without a DOM.
 */
export function ctaLabelFor(target: unknown): string | null {
  if (!target || typeof (target as Partial<ClosestTarget>).closest !== "function") return null
  const marked = (target as ClosestTarget).closest(`[${CTA_ATTRIBUTE}]`)
  if (!marked) return null
  const label = (marked.getAttribute(CTA_ATTRIBUTE) ?? "").trim()
  return label || "main_cta"
}

/**
 * One `cta_clicked` event per press of a control marked with `data-atai-cta`.
 * A single delegated capture listener means a server-rendered CTA needs no
 * client wrapper, and it runs before the control's own handler, so a navigation
 * cannot cancel it. A no-op when the snippet is not installed.
 */
export function AtaiCtaTracker() {
  const pathname = usePathname()

  useEffect(() => {
    function onClick(event: MouseEvent) {
      const label = ctaLabelFor(event.target)
      if (!label) return
      const analytics = (window as AtaiAnalyticsWindow).ataiAnalytics
      try {
        analytics?.track?.("cta_clicked", { label, path: pathname ?? "" })
      } catch {
        /* Analytics must never break the click. */
      }
    }
    document.addEventListener("click", onClick, true)
    return () => document.removeEventListener("click", onClick, true)
  }, [pathname])

  return null
}
