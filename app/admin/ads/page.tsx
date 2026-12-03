"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import useSWR from "swr"
import {
  ChevronRight,
  Inbox,
  Megaphone,
  PackageSearch,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
} from "lucide-react"

import { Chip, EmptyPanel, PageHero, StatTile, type ChipTone } from "@/components/connected-business/page-ui"
import { jsonFetcher } from "@/lib/client/api"
import { AD_REQUEST_PRIORITY_LABELS, AD_REQUEST_STATUS_LABELS } from "@/lib/marketing/ads/request-shared"
import { AD_REQUEST_STATUSES } from "@/lib/types/ads"
import { cn } from "@/lib/utils"

type Row = {
  id: string
  projectId: string
  userId: string
  businessName: string
  liveUrl: string
  surface: "project" | "business"
  businessId: string | null
  objective: string
  channels: string[]
  budgetNote: string
  status: keyof typeof AD_REQUEST_STATUS_LABELS
  priority: keyof typeof AD_REQUEST_PRIORITY_LABELS
  assignedAdminEmail: string
  submittedAt: number
  creditsCharged: number
}

const STATUS_TONE: Record<string, ChipTone> = {
  submitted: "primary",
  under_review: "warning",
  needs_info: "warning",
  proposal_prepared: "primary",
  awaiting_approval: "warning",
  awaiting_payment: "warning",
  approved: "success",
  scheduled: "success",
  in_progress: "success",
  paused: "muted",
  completed: "success",
  rejected: "danger",
  cancelled: "muted",
  refunded: "muted",
}

const PRIORITY_TONE: Record<string, ChipTone> = {
  low: "muted",
  normal: "muted",
  high: "warning",
  urgent: "danger",
}

function campaignTitle(row: Row): string {
  const objective = row.objective?.trim()
  if (objective) return objective
  return `Promotion for ${row.businessName || "this business"}`
}

function hostOf(url: string): string {
  if (!url) return ""
  try {
    return new URL(url).hostname
  } catch {
    return url
  }
}

function submittedLabel(ts: number): string {
  return new Date(ts).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })
}

export default function AdminAdsPage() {
  const [status, setStatus] = useState("submitted")
  const [q, setQ] = useState("")
  const [page, setPage] = useState(1)
  const listUrl = useMemo(() => {
    const params = new URLSearchParams({ status, page: String(page), pageSize: "25" })
    if (q.trim()) params.set("q", q.trim())
    return `/api/admin/ads?${params}`
  }, [status, q, page])
  const { data, error, isLoading } = useSWR<{ items: Row[]; total: number; page: number }>(listUrl, jsonFetcher)
  const { data: statsData } = useSWR<{ stats: Record<string, number> }>("/api/admin/ads?stats=1", jsonFetcher)

  const stats = statsData?.stats ?? {}
  const items = data?.items ?? []
  const total = data?.total ?? 0
  const hasFilters = status !== "all" || q.trim().length > 0

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6">
      <PageHero
        eyebrow="Advertising"
        title="Promotion inbox"
        description="Atai executes campaigns manually. Nothing here publishes ads automatically."
        meta={
          <>
            <Chip tone="primary">Manual execution</Chip>
            <Chip tone="muted">{total.toLocaleString()} requests</Chip>
            <Chip tone="muted">{Number(stats.submitted ?? 0).toLocaleString()} new</Chip>
          </>
        }
        actions={
          <Link
            href="/admin/ads/packages"
            className="inline-flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-sm font-medium transition-colors hover:bg-muted"
          >
            <PackageSearch className="size-4" aria-hidden />
            Pricing packages
          </Link>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile label="New submissions" value={Number(stats.submitted ?? 0).toLocaleString()} icon={Send} tone="primary" />
        <StatTile
          label="Needs review"
          value={(Number(stats.under_review ?? 0) + Number(stats.needs_info ?? 0)).toLocaleString()}
          icon={Search}
          tone="warning"
        />
        <StatTile
          label="Awaiting customer"
          value={(Number(stats.awaiting_approval ?? 0) + Number(stats.awaiting_payment ?? 0)).toLocaleString()}
          icon={Inbox}
          tone="warning"
        />
        <StatTile
          label="Credits collected"
          value={Number(stats.creditsCollected ?? 0).toLocaleString()}
          icon={ShieldCheck}
          tone="success"
        />
      </div>

      <section className="rounded-2xl border border-border/80 bg-card p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <label className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">Status</span>
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value)
                setPage(1)
              }}
              className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
            >
              <option value="all">All statuses</option>
              {AD_REQUEST_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {AD_REQUEST_STATUS_LABELS[value]}
                </option>
              ))}
            </select>
          </label>
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <input
              value={q}
              onChange={(e) => {
                setQ(e.target.value)
                setPage(1)
              }}
              placeholder="Search by campaign, business or URL"
              className="w-full rounded-lg border border-border bg-background py-2 pl-9 pr-3 text-sm"
            />
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-border/80 bg-card">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2">
            <span className="grid size-7 place-items-center rounded-lg bg-primary/10 text-primary">
              <Megaphone className="size-3.5" aria-hidden />
            </span>
            <h2 className="text-sm font-semibold tracking-tight">Campaigns</h2>
          </div>
          <span className="text-xs text-muted-foreground">
            {total.toLocaleString()} request{total === 1 ? "" : "s"}
          </span>
        </div>

        {isLoading ? (
          <p className="px-4 py-6 text-sm text-muted-foreground sm:px-5">Loading campaigns…</p>
        ) : null}
        {error ? <p className="px-4 py-6 text-sm text-destructive sm:px-5">Could not load the inbox.</p> : null}
        {!isLoading && !error && items.length === 0 ? (
          <div className="p-4 sm:p-5">
            <EmptyPanel
              icon={Sparkles}
              title={hasFilters ? "No campaigns match" : "No campaigns yet"}
              description={
                hasFilters
                  ? "Try a different status or clear the search. The campaign stays in the inbox under its own status."
                  : "A founder’s promotion request appears here as soon as it is submitted."
              }
            />
          </div>
        ) : null}

        {items.length > 0 ? (
          <ul className="divide-y divide-border/70">
            {items.map((row) => (
              <li key={row.id}>
                <Link
                  href={`/admin/ads/${row.id}`}
                  className="group flex flex-col gap-3 px-4 py-4 transition-colors hover:bg-muted/40 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-semibold tracking-tight">{campaignTitle(row)}</p>
                      <Chip tone={row.surface === "business" ? "primary" : "muted"}>
                        {row.surface === "business" ? "Business" : "Project"}
                      </Chip>
                    </div>
                    <p className="mt-1 truncate text-xs text-muted-foreground">
                      {row.businessName || "Unknown business"}
                      {row.liveUrl ? (
                        <>
                          <span className="px-1.5 text-border" aria-hidden>
                            ·
                          </span>
                          <span className="font-mono">{hostOf(row.liveUrl)}</span>
                        </>
                      ) : null}
                    </p>
                    {row.channels.length > 0 ? (
                      <p className="mt-1 truncate text-xs text-muted-foreground">
                        Channels: {row.channels.join(", ")}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                    <Chip tone={STATUS_TONE[row.status] ?? "muted"}>
                      {AD_REQUEST_STATUS_LABELS[row.status] ?? row.status}
                    </Chip>
                    <Chip tone={PRIORITY_TONE[row.priority] ?? "muted"}>
                      {AD_REQUEST_PRIORITY_LABELS[row.priority] ?? row.priority}
                    </Chip>
                    <span className="text-xs text-muted-foreground">{submittedLabel(row.submittedAt)}</span>
                    <ChevronRight
                      className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                      aria-hidden
                    />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span>Page {data?.page ?? page}</span>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className={cn(
              "rounded-lg border border-border px-3 py-1.5 transition-colors",
              page <= 1 ? "cursor-not-allowed opacity-50" : "hover:bg-muted",
            )}
          >
            Previous
          </button>
          <button
            type="button"
            disabled={items.length < 25}
            onClick={() => setPage((p) => p + 1)}
            className={cn(
              "rounded-lg border border-border px-3 py-1.5 transition-colors",
              items.length < 25 ? "cursor-not-allowed opacity-50" : "hover:bg-muted",
            )}
          >
            Next
          </button>
        </div>
      </div>
    </div>
  )
}
