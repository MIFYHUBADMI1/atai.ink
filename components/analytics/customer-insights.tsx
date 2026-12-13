"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { ArrowUpRight, LockKeyhole, Sparkles, Users } from "lucide-react"
import { toast } from "sonner"

import { SectionCard } from "@/components/connected-business/page-ui"
import { buttonVariants } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import {
  CustomerInsightsLocked,
  CustomerInsightsView,
} from "@/components/analytics/customer-insights-view"
import type {
  CustomerInsightSegment,
  CustomerInsightTab,
  CustomerInsightWindow,
  CustomerInsights,
  CustomerPersonTimeline,
} from "@/lib/analytics/product/customer-insights"

export interface CustomerInsightsPanelProps {
  projectIds?: string[]
  /** Business routes pass their own base so the anchor project id never reaches the browser. */
  apiBase?: string
  canAccess?: boolean
  denialMessage?: string
  businessId?: string
  businessName?: string
  title?: string
  description?: string
  defaultOpen?: boolean
}

function errorMessage(body: unknown): string {
  if (body && typeof body === "object" && "error" in body) {
    const error = (body as { error?: { message?: string } }).error
    if (error?.message) return error.message
  }
  return "The report could not be loaded. Try again in a moment."
}

export function CustomerInsightsPanel({
  projectIds,
  apiBase = "/api/analytics/customer-insights",
  canAccess = true,
  denialMessage,
  businessId,
  businessName,
  title = "Customer insights",
  description = "Retention cohorts, the action that predicts staying, health segments and the people who are slipping away.",
  defaultOpen = false,
}: CustomerInsightsPanelProps) {
  const [open, setOpen] = useState(defaultOpen)
  const [timeframe, setTimeframe] = useState<CustomerInsightWindow>(30)
  const [segment, setSegment] = useState<CustomerInsightSegment>("all")
  const [tab, setTab] = useState<CustomerInsightTab>("overview")
  const [data, setData] = useState<CustomerInsights | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [personKey, setPersonKey] = useState<string | null>(null)
  const [timeline, setTimeline] = useState<CustomerPersonTimeline | null>(null)
  const [timelineLoading, setTimelineLoading] = useState(false)
  const [timelineError, setTimelineError] = useState<string | null>(null)

  const requestId = useRef(0)
  const abortRef = useRef<AbortController | null>(null)
  const personRequestId = useRef(0)
  const personAbortRef = useRef<AbortController | null>(null)
  const projectIdsKey = projectIds?.join(",") ?? ""

  const urlFor = useCallback(
    (nextWindow: CustomerInsightWindow, extra: Record<string, string> = {}) => {
      const params = new URLSearchParams({ window: String(nextWindow) })
      if (projectIdsKey) params.set("projectIds", projectIdsKey)
      for (const [key, value] of Object.entries(extra)) params.set(key, value)
      return `${apiBase}?${params.toString()}`
    },
    [apiBase, projectIdsKey],
  )

  const load = useCallback(async () => {
    if (!canAccess) return
    const id = requestId.current + 1
    requestId.current = id
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    setLoading(true)
    setError(null)
    try {
      const response = await fetch(urlFor(timeframe), { signal: controller.signal, cache: "no-store" })
      const body = await response.json().catch(() => null)
      if (!response.ok) throw new Error(errorMessage(body))
      if (id !== requestId.current) return
      setData((body as { data?: CustomerInsights }).data ?? null)
    } catch (cause) {
      if (controller.signal.aborted || id !== requestId.current) return
      setError(cause instanceof Error ? cause.message : "The report could not be loaded.")
    } finally {
      if (id === requestId.current) setLoading(false)
    }
  }, [canAccess, urlFor, timeframe])

  useEffect(() => {
    if (open && canAccess) void load()
  }, [open, canAccess, load])

  const closePerson = useCallback(() => {
    personAbortRef.current?.abort()
    personRequestId.current += 1
    setPersonKey(null)
    setTimeline(null)
    setTimelineError(null)
    setTimelineLoading(false)
  }, [])

  const openPerson = useCallback(
    async (key: string) => {
      setPersonKey(key)
      setTimeline(null)
      setTimelineError(null)
      setTimelineLoading(true)
      const id = personRequestId.current + 1
      personRequestId.current = id
      personAbortRef.current?.abort()
      const controller = new AbortController()
      personAbortRef.current = controller
      try {
        const response = await fetch(urlFor(timeframe, { personKey: key }), {
          signal: controller.signal,
          cache: "no-store",
        })
        const body = await response.json().catch(() => null)
        if (!response.ok) throw new Error(errorMessage(body))
        if (id !== personRequestId.current) return
        setTimeline((body as { data?: CustomerPersonTimeline }).data ?? null)
      } catch (cause) {
        if (controller.signal.aborted || id !== personRequestId.current) return
        setTimelineError(cause instanceof Error ? cause.message : "The user timeline could not be loaded.")
      } finally {
        if (id === personRequestId.current) setTimelineLoading(false)
      }
    },
    [urlFor, timeframe],
  )

  const onWindow = useCallback(
    (next: CustomerInsightWindow) => {
      if (next === timeframe) return
      setTimeframe(next)
      setData(null)
      setError(null)
      closePerson()
    },
    [closePerson, timeframe],
  )

  const copyAtRisk = useCallback(async () => {
    if (!data) return
    const ids = data.peopleBySegment.slipping.map((person) => person.id)
    if (ids.length === 0) {
      toast.info("No slipping-away users to copy in this window.")
      return
    }
    try {
      await navigator.clipboard.writeText(ids.join("\n"))
      toast.success(
        data.health.atRiskPeople > ids.length
          ? `Copied ${ids.length} user IDs. Export the list for all ${data.health.atRiskPeople}.`
          : `Copied ${ids.length} slipping-away user IDs.`,
      )
    } catch {
      toast.error("The browser blocked clipboard access. Use the CSV export instead.")
    }
  }, [data])

  const copyMessage = useCallback(async () => {
    const message = [
      "Hi {{first_name}},",
      "",
      "I'm the founder of {{product}}. I noticed you haven't been back in a while, and I'd love to understand what got in the way.",
      "Was there something missing, confusing or not worth coming back for?",
      "",
      "If you have two minutes, reply and tell me. I read every message.",
      "",
      "— {{founder_name}}",
    ].join("\n")
    try {
      await navigator.clipboard.writeText(message)
      toast.success("Check-in message copied. Replace the placeholders and send it in your own tool.")
    } catch {
      toast.error("The browser blocked clipboard access.")
    }
  }, [])

  const cofounderHref = useCallback(
    (prompt: string) => {
      const params = new URLSearchParams({ prompt })
      if (businessId) {
        params.set("scope", "business")
        params.set("scopeId", businessId)
      }
      return `/cofounder?${params.toString()}`
    },
    [businessId],
  )

  const handleOpenChange = useCallback(
    (next: boolean) => {
      setOpen(next)
      if (!next) {
        abortRef.current?.abort()
        requestId.current += 1
        closePerson()
      }
    },
    [closePerson],
  )

  const exportHref = urlFor(timeframe, { format: "csv", segment })
  const atRiskExportHref = urlFor(timeframe, { format: "csv", segment: "at_risk" })

  if (!canAccess) {
    return (
      <SectionCard
        icon={LockKeyhole}
        title={title}
        description="This report is not included in your current plan."
        actions={
          <Link href="/settings/billing" className={buttonVariants({ variant: "outline", size: "sm" })}>
            <Sparkles className="size-3.5" aria-hidden />
            See plans
          </Link>
        }
      >
        <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
          {denialMessage ?? "Customer insights is included on Scale and Enterprise."}
        </p>
        <p className="mt-2 text-xs text-muted-foreground">
          Nothing about this report is shown until your plan includes it.
        </p>
      </SectionCard>
    )
  }

  return (
    <>
      <SectionCard
        icon={Users}
        title={title}
        description={description}
        actions={
          canAccess ? (
            <button type="button" onClick={() => setOpen(true)} className={buttonVariants({ size: "sm" })}>
              <Users className="size-3.5" aria-hidden />
              Open customer insights
            </button>
          ) : (
            <Link href="/settings/billing" className={buttonVariants({ variant: "outline", size: "sm" })}>
              <Sparkles className="size-3.5" aria-hidden />
              See plans
            </Link>
          )
        }
      >
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {[
            "Cohort retention by signup week",
            "The early action that predicts staying",
            "Champions, slipping users and unactivated signups",
            "User timelines, at-risk exports and AI handoff",
          ].map((item) => (
            <div key={item} className="flex items-start gap-2 rounded-lg bg-muted/25 p-2.5 text-xs leading-5 text-muted-foreground">
              <span className="mt-1 size-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
              {item}
            </div>
          ))}
        </div>
        {businessName ? (
          <p className="mt-3 flex items-center gap-1 text-xs text-muted-foreground">
            Reads the analytics for {businessName}. The anchor project id stays on the server.
            <ArrowUpRight className="size-3" aria-hidden />
          </p>
        ) : null}
      </SectionCard>

      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent
          showCloseButton={false}
          className="flex h-[100dvh] max-h-[100dvh] w-full max-w-none flex-col gap-0 overflow-hidden rounded-none p-0 sm:h-auto sm:max-h-[92vh] sm:max-w-6xl sm:rounded-2xl"
        >
          <DialogTitle className="sr-only">Customer insights</DialogTitle>
          {canAccess ? (
            <CustomerInsightsView
              data={data}
              window={timeframe}
              segment={segment}
              tab={tab}
              loading={loading}
              error={error}
              personKey={personKey}
              timeline={timeline}
              timelineLoading={timelineLoading}
              timelineError={timelineError}
              exportHref={exportHref}
              atRiskExportHref={atRiskExportHref}
              cofounderHref={cofounderHref}
              onWindow={onWindow}
              onSegment={setSegment}
              onTab={setTab}
              onRefresh={() => void load()}
              onPerson={(key) => void openPerson(key)}
              onClosePerson={closePerson}
              onCopyAtRisk={() => void copyAtRisk()}
              onCopyMessage={() => void copyMessage()}
              onClose={() => handleOpenChange(false)}
            />
          ) : (
            <CustomerInsightsLocked denialMessage={denialMessage} onClose={() => handleOpenChange(false)} />
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
