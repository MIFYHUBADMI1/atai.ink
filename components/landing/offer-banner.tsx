"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { ArrowRight, Gift, X } from "lucide-react"

const STORAGE_KEY = "atai_offer_banner_2027"

/**
 * Top-of-page 2027 announcement. Dismissal is remembered in localStorage, so it
 * is per browser and needs no server state; the banner renders on the server
 * pass and hides itself after mount when it was dismissed before.
 */
export function OfferBanner() {
  const [visible, setVisible] = useState(true)

  useEffect(() => {
    try {
      setVisible(window.localStorage.getItem(STORAGE_KEY) !== "dismissed")
    } catch {
      setVisible(true)
    }
  }, [])

  function dismiss() {
    setVisible(false)
    try {
      window.localStorage.setItem(STORAGE_KEY, "dismissed")
    } catch {
      // A private-mode browser has no storage; the banner simply comes back.
    }
  }

  if (!visible) return null

  return (
    <div className="relative isolate overflow-hidden border-b border-indigo-500/25 bg-[linear-gradient(90deg,#4f46e5_0%,#7c3aed_45%,#db2777_100%)] text-white">
      <div
        className="pointer-events-none absolute inset-0 opacity-30 [background:radial-gradient(120px_60px_at_15%_0%,white,transparent)]"
        aria-hidden
      />
      <div className="mx-auto flex w-full max-w-7xl items-center gap-2 px-4 py-2 sm:gap-3 sm:px-6 lg:px-10">
        <Gift className="size-4 shrink-0" aria-hidden />
        <p className="min-w-0 flex-1 text-[11px] font-medium leading-4 sm:text-xs sm:leading-5">
          <span className="font-semibold">2027 New Year gift for solo founders:</span>{" "}
          <span className="text-white/90">
            Atai Connect behavioral analytics, SEO audits, AI fix prompts &amp; Marketing Studio are 100% free for
            every atai.ink account.
          </span>
        </p>
        <Link
          href="/new/existing"
          data-atai-cta="claim the 2027 gift"
          className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset ring-white/30 transition-colors hover:bg-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          Claim it
          <ArrowRight className="size-3" aria-hidden />
        </Link>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss the 2027 offer"
          className="shrink-0 rounded-full p-1 text-white/80 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          <X className="size-3.5" aria-hidden />
        </button>
      </div>
    </div>
  )
}
