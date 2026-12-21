"use client"

import { useEffect } from "react"
import useSWR from "swr"
import { useClientStore } from "@/lib/store/client-store"
import { notifyPlanLimit, isPlanLimitCode } from "@/lib/client/plan-limit"
import { notifyDemoReadOnly } from "@/lib/client/demo"
import type { Project } from "@/lib/types/project"
import type { ProjectAccessView } from "@/lib/billing/entitlements/types"
import type { BusinessStatus } from "@/lib/types/business"
import type { ProductComparison } from "@/lib/analytics/product/insights"
import type { PortfolioApplication, PortfolioProjectAnalytics } from "@/lib/analytics/product/portfolio-types"
import type { ProductSummary } from "@/lib/analytics/product/summary"

export interface SessionUser {
  id: string
  email: string
  name: string
  authProvider: "password" | "google" | "github"
  emailVerified: boolean
  imageUrl?: string
  /** Connection STATUS only — the GitHub access token never leaves the server. */
  githubConnected?: boolean
  /** Non-secret GitHub login name, for display when githubConnected. */
  githubUsername?: string
  /** Connection STATUS only — set when a Google identity is linked. */
  googleConnected?: boolean
  credits: number
  isAdmin?: boolean
  isDemo?: boolean
  demoKind?: "public" | "private"
  onboarding?: {
    /** Legacy fields */
    source?: string
    signalType?: "url" | "idea"
    /** New founder-focused fields (Requirement 6) */
    businessDescription?: string
    role?: string
    destination?: string
    businessGoal?: string
    revenueTarget?: string
    targetUsers?: string
    effortScale?: number
    hoursPerDay?: string
    intent?: string
    selectedPlanId?: string
    path?: string
    /** Always set when onboarding is complete */
    completedAt?: number
    dismissedAt?: number
  }
  suspended?: boolean
  banned?: boolean
  createdAt: number
}

export interface SessionInfo {
  userId: string
  user: SessionUser
  /** Server-authoritative onboarding plan gate. The client never infers it
   *  from a plan id. */
  planRequired?: boolean
  credits: {
    balance: number
    reserved: number
    available: number
    /** The active plan's monthly credit grant — the fixed pool the live balance spends down. 0 = no active plan. */
    allowance: number
  }
}

export type BuildTier = "simple" | "medium" | "complex"

export interface CreditCostTable {
  configured: boolean
  Atai: {
    initialBuild: { reserve: number; low: number; high: number; basis: string }
    followup: { reserve: number; low: number; high: number; basis: string }
  }
  provider: unknown
  /** Structured per-tier build costs (legacy/heavy pipeline modes) for client display. */
  buildTiers?: Record<BuildTier, { label: string; legacy: number; heavy: number }>
  /** Per-tier follow-up edit costs (matches the server's getBuildCost). */
  followupByTier?: Record<BuildTier, number>
}

/** Every API route responds with the `{ ok, data }` / `{ ok: false, error }`
 * envelope from `lib/api/respond.ts`. These helpers unwrap it once so call
 * sites can work with plain payloads. */
type Envelope<T> = {
  ok: true
  data: T
} | {
  ok: false
  error?: { code?: string; message?: string; meta?: Record<string, unknown> }
}

/** Failures keep the wire contract: `code` for branching, `status` for HTTP
 * meaning, and `meta` for the numbers a route sent (credits, limits). */
export interface ApiError extends Error {
  code?: string
  status?: number
  meta?: Record<string, unknown>
}

function unwrap<T>(body: unknown, status: number, notify = false): T {
  if (body && typeof body === "object" && "ok" in body) {
    const envelope = body as Envelope<T>
    if (envelope.ok) return envelope.data
    const err = new Error(envelope.error?.message ?? `Request failed (${status})`) as ApiError
    err.code = envelope.error?.code
    err.status = status
    if (envelope.error?.meta) err.meta = envelope.error.meta
    if (notify && err.status === 402 && isPlanLimitCode(err.code)) {
      notifyPlanLimit({ message: err.message, meta: err.meta })
    }
    if (notify && err.code === "DEMO_READ_ONLY") {
      notifyDemoReadOnly({ message: err.message })
    }
    throw err
  }
  throw new Error(`Request failed (${status})`)
}

const JSON_TIMEOUT_MS = 15_000

/** A model turn is not a JSON read. Auto-complete and plan analysis can take
 * minutes on a free engine, and a 15s abort used to mark every section as
 * failed while the server was still writing. */
export const LONG_AI_TIMEOUT_MS = 240_000

export interface RequestOptions {
  timeoutMs?: number
  signal?: AbortSignal
}

function requestSignal(options?: RequestOptions): AbortSignal {
  const timeout = AbortSignal.timeout(options?.timeoutMs ?? JSON_TIMEOUT_MS)
  return options?.signal ? AbortSignal.any([timeout, options.signal]) : timeout
}

export async function jsonFetcher<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: { accept: "application/json" }, credentials: "include", cache: "no-store", signal: requestSignal() })
  const body = await res.json().catch(() => null)
  return unwrap<T>(body, res.status)
}

export async function postJson<T>(url: string, payload?: unknown, options?: RequestOptions): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: payload === undefined ? undefined : JSON.stringify(payload),
    signal: requestSignal(options),
  })
  const body = await res.json().catch(() => null)
  return unwrap<T>(body, res.status, true)
}

export async function putJson<T>(url: string, payload?: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "PUT",
    credentials: "include",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: payload === undefined ? undefined : JSON.stringify(payload),
    signal: requestSignal(),
  })
  const body = await res.json().catch(() => null)
  return unwrap<T>(body, res.status, true)
}

export async function patchJson<T>(url: string, payload?: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "PATCH",
    credentials: "include",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: payload === undefined ? undefined : JSON.stringify(payload),
    signal: requestSignal(),
  })
  const body = await res.json().catch(() => null)
  return unwrap<T>(body, res.status, true)
}

/** POST a JSON body and read the reply as newline-delimited JSON, handing each
 * prose frame to `onDelta` while the server is still writing. Resolves with the
 * terminal `{ done: true, … }` frame; throws like `unwrap` on an error frame or
 * a non-OK response, so callers keep one failure path.
 *
 * `signal` lets the caller stop the turn mid-reply: the fetch is cut and the
 * rejection carries `code: "STOPPED"` so the UI can tell a founder's Stop press
 * apart from a provider failure. */
export async function postNdjson<T>(
  url: string,
  payload: unknown,
  handlers: {
    onDelta: (text: string) => void
    onMeta?: (frame: Record<string, unknown>) => void
    signal?: AbortSignal
  },
): Promise<T> {
  const stopped = () => {
    if (!handlers.signal?.aborted) return null
    const err = new Error("Stopped.") as Error & { code?: string }
    err.code = "STOPPED"
    return err
  }

  const res = await fetch(url, {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json", accept: "application/x-ndjson" },
    body: JSON.stringify(payload),
    signal: handlers.signal,
  }).catch((e: unknown) => {
    throw stopped() ?? e
  })

  if (!res.ok || !res.body) {
    const body = await res.json().catch(() => null)
    return unwrap<T>(body, res.status, true)
  }

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ""
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      let newlineAt = buffer.indexOf("\n")
      while (newlineAt !== -1) {
        const line = buffer.slice(0, newlineAt).trim()
        buffer = buffer.slice(newlineAt + 1)
        if (!line) continue
        const frame = JSON.parse(line) as Record<string, unknown>
        if (typeof frame.delta === "string") handlers.onDelta(frame.delta)
        else if (frame.error) {
          const error = frame.error as { code?: string; message?: string }
          const err = new Error(error.message ?? "Request failed.") as Error & { code?: string }
          err.code = error.code
          // Error frames arrive after the response headers, so the plan gate
          // has already run; these are AI/provider failures. Treating an
          // `AI_UNAVAILABLE` timeout as a plan limit showed "needs a higher
          // plan" to founders whose plan was fine.
          throw err
        } else if (frame.done) return frame as unknown as T
        else handlers.onMeta?.(frame)
        newlineAt = buffer.indexOf("\n")
      }
    }
  } catch (e) {
    // Founder pressed Stop: the server sees the disconnect and settles the
    // credits there, so this is a clean exit, not a failure to report.
    const wasStopped = stopped()
    if (wasStopped) {
      void reader.cancel().catch(() => {})
      throw wasStopped
    }
    throw e
  }
  // Truncated stream (proxy cut, tab closed): never pretend it succeeded.
  const wasStopped = stopped()
  if (wasStopped) throw wasStopped
  throw new Error("The co-founder's reply ended before it finished. Please try again.")
}

export async function deleteJson<T>(url: string, payload?: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "DELETE",
    credentials: "include",
    headers: {
      accept: "application/json",
      ...(payload === undefined ? {} : { "content-type": "application/json" }),
    },
    body: payload === undefined ? undefined : JSON.stringify(payload),
    signal: requestSignal(),
  })
  const body = await res.json().catch(() => null)
  return unwrap<T>(body, res.status, true)
}

// ─── useSession ───────────────────────────────────────────────────────────────
//
// Backed by Zustand instead of a raw SWR subscription.
//
// Previous behaviour: SWR polled /api/me every 30s from EVERY component that
// called useSession (account-menu, credit-meter, edit-workspace, etc.), each
// creating its own subscription with a 15s dedup window. Under load with many
// concurrent users that's a lot of unnecessary DB reads.
//
// New behaviour:
// - Data lives in the Zustand store — one fetch shared across all components.
// - Background refresh runs once per tab every 120s (not per component).
// - Any action that changes credits calls invalidateSession() for an immediate
//   targeted re-fetch instead of waiting for the next poll cycle.
// - On logout, clearAll() wipes the store so no data bleeds to the next session.

export function useSession() {
  const session = useClientStore((s) => s.session)
  const sessionLoading = useClientStore((s) => s.sessionLoading)
  const sessionError = useClientStore((s) => s.sessionError)
  const fetchSession = useClientStore((s) => s.fetchSession)
  const invalidateSession = useClientStore((s) => s.invalidateSession)
  const startSessionRefresh = useClientStore((s) => s.startSessionRefresh)
  const stopSessionRefresh = useClientStore((s) => s.stopSessionRefresh)
  const sessionFetchedAt = useClientStore((s) => s.sessionFetchedAt)

  // Fetch on first mount if we have no data yet
  useEffect(() => {
    if (!session && !sessionLoading && !sessionFetchedAt) {
      void fetchSession()
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Start the background refresh loop when this hook mounts; stop on unmount.
  // Multiple callers are safe — startSessionRefresh is a no-op if already running.
  useEffect(() => {
    startSessionRefresh()
    return () => stopSessionRefresh()
  }, [startSessionRefresh, stopSessionRefresh])

  // Resume intelligently: when a hidden tab becomes visible again, revalidate
  // shared data once IF it's stale — no polling while the user isn't looking.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== "visible") return
      const { sessionFetchedAt, sessionLoading } = useClientStore.getState()
      // Focus/visibility is the first chance this tab gets to notice that the
      // shared cookie was changed by another tab. Re-read after a short floor
      // so normal tab switching cannot hammer /api/me.
      if (!sessionLoading && (!sessionFetchedAt || Date.now() - sessionFetchedAt > 30_000)) {
        void useClientStore.getState().fetchSession()
      }
    }
    document.addEventListener("visibilitychange", onVisible)
    window.addEventListener("focus", onVisible)
    return () => {
      document.removeEventListener("visibilitychange", onVisible)
      window.removeEventListener("focus", onVisible)
    }
  }, [])

  return {
    session,
    error: sessionError ? new Error(sessionError) : null,
    // isLoading is true when:
    // 1. A fetch is actively in flight, OR
    // 2. We have never fetched yet (sessionFetchedAt is null) and have no session
    //    — covers the window between mount and the first useEffect fetch completing.
    isLoading: sessionLoading || (!session && !sessionFetchedAt),
    refresh: invalidateSession,
  }
}

// ─── useAccountTheme ──────────────────────────────────────────────────────────
//
// Server-persisted theme preference from the shared store — fetched once per
// session, never re-polled. ThemeProvider consumes this instead of issuing
// its own /api/user/theme request on every mount.

export function useAccountTheme() {
  const theme = useClientStore((s) => s.theme)
  const themeFetched = useClientStore((s) => s.themeFetched)
  const fetchTheme = useClientStore((s) => s.fetchTheme)
  const setThemePref = useClientStore((s) => s.setTheme)

  useEffect(() => {
    if (!themeFetched) void fetchTheme()
  }, [themeFetched, fetchTheme])

  return { theme, themeFetched, setTheme: setThemePref }
}

// ─── useProjects ──────────────────────────────────────────────────────────────
//
// Backed by Zustand — one fetch per session, not per component mount.
//
// Previous behaviour: SWR revalidated on every focus event with no polling
// floor, so switching tabs repeatedly could hammer /api/projects.
//
// New behaviour: fetch once on first access, serve from store.
// Invalidate explicitly after project create/delete/rename.

export function useProjects() {
  const session = useClientStore((s) => s.session)
  const projects = useClientStore((s) => s.projects)
  const projectsLoading = useClientStore((s) => s.projectsLoading)
  const projectsError = useClientStore((s) => s.projectsError)
  const fetchProjects = useClientStore((s) => s.fetchProjects)
  const invalidateProjects = useClientStore((s) => s.invalidateProjects)
  const projectsFetchedAt = useClientStore((s) => s.projectsFetchedAt)

  useEffect(() => {
    if (!session || projectsError) return
    if (!projectsLoading && !projectsFetchedAt) {
      void fetchProjects()
    }
  }, [session, projectsLoading, projectsError, projectsFetchedAt, fetchProjects])

  return {
    projects,
    error: projectsError ? new Error(projectsError) : null,
    isLoading: projectsLoading && projects.length === 0,
    // An empty list is not the same thing as "we have not asked yet".
    hasLoaded: projectsFetchedAt !== null || Boolean(projectsError),
    // refresh() re-fetches the list — call after create/delete/rename
    refresh: invalidateProjects,
  }
}

// ─── useCreditCosts ───────────────────────────────────────────────────────────
//
// Fetched once per session from the Zustand store.
// Previously had no dedup config — could refetch every 2s on remount.

export function useCreditCosts() {
  const creditCosts = useClientStore((s) => s.creditCosts)
  const creditCostsLoading = useClientStore((s) => s.creditCostsLoading)
  const fetchCreditCosts = useClientStore((s) => s.fetchCreditCosts)

  useEffect(() => {
    void fetchCreditCosts()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return { costs: creditCosts, isLoading: creditCostsLoading, error: null }
}

// ─── usePublicStats ───────────────────────────────────────────────────────────
// Landing page only — kept as SWR with a long dedup window.

export function usePublicStats() {
  const { data } = useSWR<{ builders: number }>("/api/public/stats", jsonFetcher, {
    revalidateOnFocus: false,
    dedupingInterval: 60000,
  })
  return data?.builders ?? 0
}

// ─── useProject ───────────────────────────────────────────────────────────────
// Per-project live data — kept as SWR because it genuinely changes on the server.

export function useProject(id: string | null, options?: { pollWhileBuilding?: boolean }) {
  const { data, error, isLoading, mutate } = useSWR<{ project: Project; access?: ProjectAccessView }>(
    id ? `/api/projects/${id}` : null,
    jsonFetcher,
    {
      keepPreviousData: true,
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
      refreshInterval: (latest) => {
        if (!options?.pollWhileBuilding) return 0
        const state = latest?.project?.state
        const priority = latest?.access?.computePriority?.enabled === true
        if (
          state === "building" ||
          state === "analyzing" ||
          state === "analysis_complete" ||
          state === "deploying"
        ) {
          return priority ? 3000 : 5000
        }
        // `created` / `pending_plan` are pre-pipeline waiting states; polling
        // lets the GET route notice a run that never started and self-heal it.
        if (state === "created" || state === "pending_plan") return priority ? 4000 : 6000
        return 0
      },
    },
  )
  return { project: data?.project ?? null, access: data?.access ?? null, error, isLoading, refresh: mutate }
}

// ─── useProjectActivity ───────────────────────────────────────────────────────
//
// CANONICAL hook for /api/projects/{id}/activity.
//
// Previously three separate useSWR calls existed in:
//  - edit-workspace.tsx body (5s/30s)
//  - edit-workspace.tsx ConversationTab (5s/15s)
//  - project-activity.tsx (10s always)
//
// Each created its own SWR subscription with its own timer. Even though SWR
// deduplicates the actual network request, three independent timers meant the
// minimum polling interval was effectively the lowest of all three. With the
// project in an idle state that was still 10s.
//
// Now: one hook, one SWR key, one timer. All consumers share the same cache
// entry. Idle interval raised to 60s — activity only changes during builds.

export interface ActivityEvent {
  id: string
  at: number
  level: string
  stage: string
  message: string
}

export function useProjectActivity(projectId: string, isBuilding: boolean, enabled = true) {
  const { data, error, isLoading, mutate } = useSWR<{ events?: ActivityEvent[]; data?: { events?: ActivityEvent[] } }>(
    enabled && projectId ? `/api/projects/${projectId}/activity` : null,
    jsonFetcher,
    {
      // Building: 5s — need fast event updates
      // Idle: 60s — activity doesn't change when nothing is happening
      refreshInterval: isBuilding ? 5000 : 60000,
      dedupingInterval: 4000,
      keepPreviousData: true,
      revalidateOnFocus: isBuilding, // only revalidate on focus when something can have changed
    },
  )
  return {
    events: data?.events ?? data?.data?.events ?? [],
    error,
    isLoading,
    refresh: mutate,
  }
}

// ─── useProjectStatus ─────────────────────────────────────────────────────────
//
// Canonical hook for /api/projects/{id}/status.
// Disabled (key = null) when the project is not in an active state,
// preventing unnecessary Totalum sync calls on idle projects.

export function useProjectStatus(projectId: string, isActive: boolean, computePriority = false) {
  const { data, error, mutate } = useSWR(
    isActive ? `/api/projects/${projectId}/status` : null,
    jsonFetcher,
    {
      // Totalum asks for 10–15s. Priority accounts get the fast end of that
      // window; normal accounts get the slow end.
      refreshInterval: computePriority ? 10000 : 15000,
      dedupingInterval: 5000,
      keepPreviousData: true,
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
    },
  )
  return { statusData: data, error, refresh: mutate }
}

// ─── usePortfolioOverview ──────────────────────────────────────────────────
//
// Whole-portfolio finance overview for the home dashboard panel. Every number
// is computed server-side (/api/finances/summary over lib/finances/*); the
// browser only renders it. A 5 min poll is plenty for a trend — none of this
// is per-request metering data the user acts on live.

export interface PortfolioDailyPoint {
  /** UTC date bucket, YYYY-MM-DD. */
  date: string
  creditsCharged: number
  /** Attributed earnings that day, minor units. */
  earningsMinor: number
  /** USD the providers reported; null when nothing reported a cost. */
  providerCostUsd: number | null
}

export interface PortfolioBusinessRow {
  projectId: string
  projectName: string
  requests: number
  creditsCharged: number
  /** null while that project's earnings feed has not reported "ok". */
  earningsMinor: number | null
  currency: string | null
}

export interface PortfolioOverview {
  generatedAt: number
  days: number
  daily: PortfolioDailyPoint[]
  totals: {
    requests: number
    succeeded: number
    failed: number
    creditsCharged: number
    /** null = earnings feed unavailable, never a fabricated zero. */
    earningsMinor: number | null
    providerCostUsd: number | null
    providerCostUnavailableCount: number
    succeededPayments: number
    pendingPayments: number
    currencies: string[]
  }
  prior: { requests: number; creditsCharged: number; earningsMinor: number | null }
  spendChangePct: number | null
  earningsStatus: "ok" | "unavailable" | "error"
  earningsNote: string | null
  projectsCount: number
  earningsSweepComplete: boolean
  byProject: PortfolioBusinessRow[]
}

export type PortfolioRange = 14 | 30 | 90

export function usePortfolioOverview(days: PortfolioRange = 30, enabled = true) {
  const { data, error, isLoading, mutate } = useSWR<PortfolioOverview>(
    enabled ? `/api/finances/summary?days=${days}` : null,
    jsonFetcher,
    {
      refreshInterval: 300_000,
      dedupingInterval: 60_000,
      keepPreviousData: true,
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
    },
  )
  return { overview: data ?? null, error, isLoading, refresh: mutate }
}

// ─── usePortfolioAnalytics ───────────────────────────────────────────────────
//
// The dashboard summary reuses the same portfolio read as /analytics. It does
// not ask for a previous window: the dashboard shows the current shape, and
// the full page owns comparisons. Five minutes is plenty for a traffic
// summary; a live poll belongs on the analytics page.

export type AnalyticsRange = 7 | 30 | 90

export interface PortfolioAnalyticsSummary {
  summary: ProductSummary
  comparison: ProductComparison | null
  byProject: PortfolioProjectAnalytics[]
  applications: PortfolioApplication[]
  truncated: boolean
  sampled: boolean
  windowDays: number
  projectsWithData: number
}

export function usePortfolioAnalytics(days: AnalyticsRange = 30) {
  const { data, error, isLoading, isValidating, mutate } = useSWR<PortfolioAnalyticsSummary>(
    `/api/analytics/portfolio?windowDays=${days}&timeline=1`,
    jsonFetcher,
    {
      refreshInterval: 300_000,
      dedupingInterval: 60_000,
      keepPreviousData: true,
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
    },
  )
  return { analytics: data ?? null, error, isLoading, isValidating, refresh: mutate }
}

// ─── Connected business ───────────────────────────────────────────────────────
// The workspace sits behind an admin-controlled rollout, so every entry point
// asks the server before rendering a link that would land on a 404. The store
// caches that answer so the dashboard and portfolio do not re-ask on each mount.

export function useBusinessAccess() {
  const enabled = useClientStore((s) => s.businessAccessEnabled)
  const loading = useClientStore((s) => s.businessAccessLoading)
  const fetchedAt = useClientStore((s) => s.businessAccessFetchedAt)
  const fetchBusinessAccess = useClientStore((s) => s.fetchBusinessAccess)

  useEffect(() => {
    // The store skips the request when its five-minute cache is still fresh.
    void fetchBusinessAccess()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return { enabled: enabled === true, isLoading: loading && fetchedAt === null }
}

export function useBusinesses() {
  // The list is no longer gated on the rollout: an account with no business
  // simply gets an empty array, and the server decides what the caller may see.
  // It lives in the shared store so opening the dashboard again does not re-read
  // the database. A mutation or the header's Update button forces a fresh read.
  const businesses = useClientStore((s) => s.businesses)
  const businessesLoading = useClientStore((s) => s.businessesLoading)
  const businessesError = useClientStore((s) => s.businessesError)
  const businessesFetchedAt = useClientStore((s) => s.businessesFetchedAt)
  const fetchBusinesses = useClientStore((s) => s.fetchBusinesses)
  const invalidateBusinesses = useClientStore((s) => s.invalidateBusinesses)

  useEffect(() => {
    // The store skips the request when its three-minute cache is still fresh.
    void fetchBusinesses()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return {
    businesses,
    error: businessesError ? new Error(businessesError) : null,
    isLoading: businessesLoading && businesses.length === 0,
    hasLoaded: businessesFetchedAt !== null || Boolean(businessesError),
    refresh: invalidateBusinesses,
  }
}

export interface BusinessSummary {
  id: string
  name: string
  status: BusinessStatus
  createdAt: number
  updatedAt: number
  logoUrl?: string
  description?: string
  industry?: string
}
