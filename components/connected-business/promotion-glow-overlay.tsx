"use client"

import { useEffect, useState } from "react"
import { createPortal } from "react-dom"

import { cn } from "@/lib/utils"

/** Matches the overlay's fade transition in globals.css. */
const FADE_MS = 800

/**
 * The promotion impact surface gets a liquid wash that settles into an edge
 * glow, never a frame.
 *
 * The DOM is portalled to <body> once hydrated. The analytics page lives
 * inside the business shell, and a parent stacking context or clip must not be
 * able to hide a viewport layer; the portal keeps the layer at the top of the
 * document while `pointer-events-none` keeps it out of the way of clicks.
 *
 * Three gradient layers do the work: a short full-screen wash, a perimeter
 * glow, and one entry ripple. There is no live filter: every soft edge is
 * already baked into the radial gradients, so the browser only composites
 * opacity and transform.
 */
export function PromotionGlowOverlay({ active }: { active: boolean }) {
  const [mounted, setMounted] = useState(active)
  const [visible, setVisible] = useState(active)
  const [host, setHost] = useState<HTMLElement | null>(null)

  useEffect(() => {
    setHost(document.body)
  }, [])

  useEffect(() => {
    if (active) {
      setMounted(true)
      const frame = requestAnimationFrame(() => setVisible(true))
      return () => cancelAnimationFrame(frame)
    }

    setVisible(false)
    const timer = window.setTimeout(() => setMounted(false), FADE_MS)
    return () => window.clearTimeout(timer)
  }, [active])

  if (!mounted) return null

  const overlay = (
    <div
      aria-hidden="true"
      data-promotion-glow=""
      className={cn(
        "promotion-glow pointer-events-none fixed inset-0 z-40",
        visible ? "promotion-glow--visible" : "promotion-glow--hidden",
      )}
    >
      <span className="promotion-glow__wash" />
      <span className="promotion-glow__edge" />
      <span className="promotion-glow__ripple" />
    </div>
  )

  return host ? createPortal(overlay, host) : overlay
}
