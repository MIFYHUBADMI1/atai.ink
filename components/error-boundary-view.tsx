"use client"

import { useEffect, useRef, useState } from "react"
import { AlertTriangle, ArrowLeft, Loader2, RotateCcw } from "lucide-react"

import { buildClientErrorReport, reportClientError, type BoundaryScope } from "@/lib/client-error-report"

/**
 * One fallback for every boundary, so the founder sees the same calm copy
 * whether the failure was in a page, the business shell, or the app root.
 *
 * It says what failed, what is unaffected, offers "Try again", gives a way
 * back, and prints the digest. The digest is the join key to the server log
 * line the boundary's report writes — that is the difference between a dead end
 * and a diagnosable failure.
 */

const COPY: Record<BoundaryScope, { title: string; body: string; back: { href: string; label: string } }> = {
  app: {
    title: "This part of the workspace did not load",
    body: "Something went wrong while drawing this page. Nothing you saved was changed, and the rest of Atai keeps working.",
    back: { href: "/projects", label: "Go to your businesses" },
  },
  business: {
    title: "This business workspace did not load",
    body: "The business shell hit an error while loading. Your business, its claims and its credits are untouched — only this view failed.",
    back: { href: "/projects", label: "Back to all businesses" },
  },
  page: {
    title: "This part of the workspace did not load",
    body: "This step hit an error while drawing. Everything you have already saved is safe; the rest of the business still works.",
    back: { href: "/projects", label: "Back to all businesses" },
  },
  global: {
    title: "Atai hit an unexpected error",
    body: "The page could not be drawn. Your account, credits and businesses are unaffected. Try again, or reload the page.",
    back: { href: "/", label: "Go to the home page" },
  },
}

// A Next.js `reset()` remounts the boundary, so local state alone cannot keep
// the spinner visible. This survives the remount and expires on its own.
let retryPendingUntil = 0
const RETRY_FEEDBACK_MS = 12_000

/** How long a workspace page may stay blank before the failure card is shown.
 * A slow server render is not a failure yet, and the card appearing first is
 * what made a loading page look broken. */
export const ERROR_GRACE_MS = 120_000

export function ErrorBoundaryView({
  scope,
  error,
  retry,
  backHref,
  backLabel,
  className,
  graceMs = 0,
}: {
  scope: BoundaryScope
  error: unknown
  retry: () => void
  backHref?: string
  backLabel?: string
  className?: string
  /** Wait this long before replacing the page with the failure card. */
  graceMs?: number
}) {
  const copy = COPY[scope]
  const report = buildClientErrorReport(scope, error)
  const [retrying, setRetrying] = useState(() => Date.now() < retryPendingUntil)
  const [visible, setVisible] = useState(graceMs <= 0)

  useEffect(() => {
    if (visible) return
    const timer = setTimeout(() => setVisible(true), graceMs)
    return () => clearTimeout(timer)
  }, [graceMs, visible])

  useEffect(() => {
    if (!retrying) return
    const remaining = Math.max(0, retryPendingUntil - Date.now())
    const timer = setTimeout(() => {
      retryPendingUntil = 0
      setRetrying(false)
    }, remaining)
    return () => clearTimeout(timer)
  }, [retrying])

  function handleRetry() {
    if (retrying) return
    retryPendingUntil = Date.now() + RETRY_FEEDBACK_MS
    setRetrying(true)
    retry()
  }

  // Report once per (scope, message, digest): a boundary can re-render many
  // times, but one failure is one log line.
  const reported = useRef<string | null>(null)
  useEffect(() => {
    const key = `${scope}:${report.message}:${report.digest ?? ""}`
    if (reported.current === key) return
    reported.current = key
    void reportClientError(report)
  }, [scope, report])

  if (!visible) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex min-h-[40vh] w-full flex-col items-center justify-center gap-3 px-4 py-10 text-center"
      >
        <span
          className="size-6 animate-spin rounded-full border-2 border-primary border-t-transparent"
          aria-hidden
        />
        <p className="text-sm text-muted-foreground">Loading this page…</p>
      </div>
    )
  }

  return (
    <div
      role="alert"
      className={
        className ??
        "mx-auto flex w-full max-w-xl flex-col items-start gap-4 rounded-2xl border border-destructive/30 bg-card p-6 shadow-sm"
      }
    >
      <span className="flex size-10 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
        <AlertTriangle className="size-5" aria-hidden />
      </span>
      <div className="flex flex-col gap-1.5">
        <h1 className="text-xl font-semibold tracking-tight text-balance">{copy.title}</h1>
        <p className="text-sm leading-6 text-muted-foreground">{copy.body}</p>
      </div>

      {report.digest ? (
        <p className="w-full rounded-lg bg-muted px-3 py-2 font-mono text-[11px] text-muted-foreground">
          Reference: <span className="break-all text-foreground">{report.digest}</span>
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleRetry}
          disabled={retrying}
          aria-busy={retrying}
          className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3.5 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-wait disabled:opacity-80"
        >
          {retrying ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : (
            <RotateCcw className="size-4" aria-hidden />
          )}
          {retrying ? "Retrying…" : "Try again"}
        </button>
        <a
          href={backHref ?? copy.back.href}
          className="inline-flex items-center gap-1.5 rounded-full border border-border px-3.5 py-2 text-sm font-medium text-muted-foreground transition-colors hover:border-primary/30 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowLeft className="size-4" aria-hidden />
          {backLabel ?? copy.back.label}
        </a>
      </div>

      {report.message ? (
        <details className="w-full rounded-lg border border-border/60 bg-muted/40 px-3 py-2 text-[11px] text-muted-foreground">
          <summary className="cursor-pointer select-none font-medium">Technical details</summary>
          <p className="mt-1 break-words font-mono leading-relaxed">{report.message}</p>
          {report.path ? (
            <p className="mt-1 break-all font-mono leading-relaxed">Page: {report.path}</p>
          ) : null}
        </details>
      ) : null}

      <p className="text-[11px] leading-relaxed text-muted-foreground">
        If it keeps happening, quote the reference above to support — it points at the exact failure in our logs.
      </p>
    </div>
  )
}
