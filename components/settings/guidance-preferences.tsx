"use client"

import { useState } from "react"
import Link from "next/link"
import { useSWRConfig } from "swr"
import { patchJson, type ApiError } from "@/lib/client/api"

interface PatchResponse {
  preferences: { showPrompts: boolean }
}

function Switch({
  enabled,
  disabled,
  onFlip,
}: {
  enabled: boolean
  disabled: boolean
  onFlip: () => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={enabled}
      aria-label="In-context tour prompts on or off"
      disabled={disabled}
      onClick={onFlip}
      className={[
        "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-200",
        enabled ? "border-primary bg-primary" : "border-border bg-muted",
        disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer",
      ].join(" ")}
    >
      <span
        className={[
          "inline-block size-4 rounded-full bg-background shadow transition-transform duration-200",
          enabled ? "translate-x-6 bg-primary-foreground" : "translate-x-1",
        ].join(" ")}
      />
    </button>
  )
}

export function GuidancePreferences({ showPrompts }: { showPrompts: boolean }) {
  const [enabled, setEnabled] = useState(showPrompts)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { mutate } = useSWRConfig()

  async function flip() {
    const next = !enabled
    setPending(true)
    setError(null)
    // Optimistic; the PATCH reply, or a revert, is the truth.
    setEnabled(next)
    try {
      const res = await patchJson<PatchResponse>("/api/settings/tours/preferences", { showPrompts: next })
      setEnabled(res.preferences.showPrompts)
      // The page launcher reads this key, so the bar disappears without a reload.
      // A failed revalidation must not undo a save that already happened.
      await mutate("api/settings/tours").catch(() => {})
    } catch (e) {
      setEnabled(!next)
      const err = e as ApiError
      setError(err.message || "That setting didn't take — try again.")
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="border border-border bg-card p-6">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-lg font-medium">In-context tour prompts</h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            On pages that have a guided tour, Atai can show a small “On this page” bar with a one-click way to start
            it. Turn this off to stop those prompts appearing while you work.
          </p>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            The tour library stays open. You can start any tour from{" "}
            <Link href="/tours" className="text-primary hover:underline">
              Guided tours
            </Link>{" "}
            whenever you choose; this switch only controls the passive prompt.
          </p>
        </div>
        <div className="flex flex-col items-center gap-2">
          <Switch enabled={enabled} disabled={pending} onFlip={() => void flip()} />
          <span className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">
            {enabled ? "On" : "Off"}
          </span>
        </div>
      </div>
      {error ? (
        <p className="mt-4 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </section>
  )
}
