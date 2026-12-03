"use client"

import { useEffect, useState } from "react"

import { cn } from "@/lib/utils"

/** Matches the overlay's fade transition in globals.css. */
const FADE_MS = 900

/**
 * The promotion impact surface gets an ambient liquid edge, not a frame.
 *
 * The layer is fixed and pointer-events-none, so it can sit above the page
 * chrome without taking a click or a scroll. The centre is masked out by CSS;
 * only the perimeter carries colour, and the blobs drift slowly enough to be
 * noticed only when the reader pauses.
 */
export function PromotionGlowOverlay({ active }: { active: boolean }) {
  const [mounted, setMounted] = useState(active)
  const [visible, setVisible] = useState(active)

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

  return (
    <div
      aria-hidden="true"
      data-promotion-glow=""
      className={cn(
        "promotion-glow pointer-events-none fixed inset-0 z-40",
        visible ? "promotion-glow--visible" : "promotion-glow--hidden",
      )}
    >
      <span className="promotion-glow__wash" />
      <span className="promotion-glow__ripple" />
      <span className="promotion-glow__blob promotion-glow__blob--a" />
      <span className="promotion-glow__blob promotion-glow__blob--b" />
      <span className="promotion-glow__blob promotion-glow__blob--c" />
      <span className="promotion-glow__blob promotion-glow__blob--d" />
      <span className="promotion-glow__blob promotion-glow__blob--e" />
      <span className="promotion-glow__blob promotion-glow__blob--f" />
      <span className="promotion-glow__rim" />
    </div>
  )
}
