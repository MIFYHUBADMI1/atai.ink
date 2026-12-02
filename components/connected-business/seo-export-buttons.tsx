"use client"

import { useEffect, useRef, useState } from "react"
import { Copy, Download, Loader2 } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  buildSeoExportPayload,
  copyToClipboard,
  downloadTextFile,
  seoExportLabel,
  type SeoBriefSuggestionLoader,
  type SeoExportKind,
  type SeoExportState,
} from "@/lib/connected-business/seo-export"
import type { SeoBriefInput } from "@/lib/connected-business/seo-fix-brief"
import { loadSeoBriefSuggestions } from "@/lib/connected-business/seo-suggestions-client"
import { cn } from "@/lib/utils"

const DONE_MS = 2_000
const MIN_GENERATING_MS = 700

async function minimumDelay(startedAt: number, ms: number): Promise<void> {
  const remaining = ms - (Date.now() - startedAt)
  if (remaining > 0) await new Promise((resolve) => setTimeout(resolve, remaining))
}

function CheckStroke({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden>
      <path
        d="M5 13l4 4L19 7"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="animate-check-stroke"
      />
    </svg>
  )
}

/** The one visual for both exports: idle, busy and confirmed are props, so the
 * confirmation state is renderable (and testable) without a DOM. */
export function SeoExportButtonView({
  kind,
  state,
  onClick,
}: {
  kind: SeoExportKind
  state: SeoExportState
  onClick: () => void
}) {
  const idleIcon =
    kind === "brief" ? (
      <Download className="mr-2 size-3.5 transition-transform duration-200 group-hover:translate-y-0.5 motion-reduce:transform-none" aria-hidden />
    ) : (
      <Copy className="mr-2 size-3.5 transition-transform duration-150 group-active:scale-90 motion-reduce:transform-none" aria-hidden />
    )
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      onClick={onClick}
      disabled={state === "busy"}
      data-state={state}
      className={cn(
        "group relative overflow-hidden transition-all duration-200",
        "hover:-translate-y-0.5 hover:border-primary/40 active:scale-[0.97] active:duration-150",
        state === "done" && "border-emerald-500/40 bg-emerald-500/5 text-emerald-700 dark:text-emerald-400",
        "motion-reduce:transform-none motion-reduce:transition-none",
      )}
    >
      {state === "busy" ? (
        <Loader2 className="mr-2 size-3.5 animate-spin motion-reduce:animate-none" aria-hidden />
      ) : state === "done" ? (
        <CheckStroke className="mr-2 size-3.5" />
      ) : (
        idleIcon
      )}
      {seoExportLabel(kind, state)}
      {state === "busy" ? (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-primary/15 to-transparent animate-[shimmer-slide_0.9s_ease-in-out_infinite] motion-reduce:hidden"
        />
      ) : null}
      <span role="status" aria-live="polite" className="sr-only">
        {state === "done"
          ? kind === "copy"
            ? "Copied all 5 stages to the clipboard"
            : "Brief downloaded"
          : state === "busy"
            ? "Working…"
            : ""}
      </span>
    </Button>
  )
}

export function SeoBriefDownloadButton({
  input,
  businessId,
  loadSuggestions = loadSeoBriefSuggestions,
}: {
  input: SeoBriefInput
  businessId?: string
  loadSuggestions?: SeoBriefSuggestionLoader
}) {
  const [state, setState] = useState<SeoExportState>("idle")
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current)
  }, [])

  async function download() {
    if (state === "busy") return
    if (timer.current) clearTimeout(timer.current)
    const startedAt = Date.now()
    setState("busy")
    try {
      const payload = await buildSeoExportPayload(input, businessId ? loadSuggestions : undefined)
      await minimumDelay(startedAt, MIN_GENERATING_MS)
      if (!downloadTextFile(payload.filename, payload.markdown)) throw new Error("download blocked")
      setState("done")
      toast.success("Fix brief downloaded — it carries all five stages.")
      timer.current = setTimeout(() => setState("idle"), DONE_MS)
    } catch {
      setState("idle")
      toast.error("The brief could not be saved. Allow downloads for this site and try again.")
    }
  }

  return <SeoExportButtonView kind="brief" state={state} onClick={() => void download()} />
}

export function SeoCopyFindingsButton({
  input,
  businessId,
  loadSuggestions = loadSeoBriefSuggestions,
}: {
  input: SeoBriefInput
  businessId?: string
  loadSuggestions?: SeoBriefSuggestionLoader
}) {
  const [state, setState] = useState<SeoExportState>("idle")
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current)
  }, [])

  async function copy() {
    if (state === "busy") return
    if (timer.current) clearTimeout(timer.current)
    setState("busy")
    try {
      const payload = await buildSeoExportPayload(input, businessId ? loadSuggestions : undefined)
      if (!(await copyToClipboard(payload.clipboard))) throw new Error("clipboard blocked")
      setState("done")
      timer.current = setTimeout(() => setState("idle"), DONE_MS)
    } catch {
      setState("idle")
      toast.error("The clipboard is blocked here. Download the brief instead.")
    }
  }

  return <SeoExportButtonView kind="copy" state={state} onClick={() => void copy()} />
}
