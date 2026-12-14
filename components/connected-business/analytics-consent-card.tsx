"use client"

import { useState } from "react"
import { ShieldCheck } from "lucide-react"
import { toast } from "sonner"

import { patchJson } from "@/lib/client/api"

/**
 * The operate-surface equivalent of the Intelligence page's consent switch.
 * The permission is stored on the anchor project, so granting it here also
 * lets the co-founder and every agent read the same analytics.
 */
export function AnalyticsConsentCard({
  businessId,
  initialEnabled,
  canManage,
}: {
  businessId: string
  initialEnabled: boolean
  canManage: boolean
}) {
  const [enabled, setEnabled] = useState(initialEnabled)
  const [busy, setBusy] = useState(false)

  async function toggle() {
    if (!canManage || busy) return
    setBusy(true)
    try {
      const result = await patchJson<{ enabled: boolean; message?: string }>(
        `/api/businesses/${businessId}/analytics-consent`,
        { enabled: !enabled },
      )
      setEnabled(result.enabled)
      toast.success(result.message ?? "Analytics permission updated.")
    } catch (error) {
      toast.error((error as Error).message || "Failed to update analytics permission.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <ShieldCheck className="size-4 text-muted-foreground" />
          <h2 className="text-sm font-medium text-foreground">AI team analytics access</h2>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-[0.14em] ${
              enabled ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"
            }`}
          >
            {enabled ? "Granted" : "Off"}
          </span>
        </div>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">
          Allow your co-founder and agents to read this business&apos;s product analytics — visits, sources, funnels and
          retention — and suggest improvements. Off by default; you can revoke it at any time.
        </p>
      </div>
      <button
        type="button"
        onClick={toggle}
        disabled={busy || !canManage}
        className={`shrink-0 rounded-lg px-4 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
          enabled
            ? "border border-border bg-card hover:bg-accent"
            : "bg-primary text-primary-foreground hover:bg-primary/90"
        }`}
      >
        {!canManage ? "Owner only" : busy ? "Updating…" : enabled ? "Revoke permission" : "Grant permission"}
      </button>
    </div>
  )
}
