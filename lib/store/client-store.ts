"use client"

/**
 * Client-side Zustand store for stable, session-scoped data.
 *
 * WHY ZUSTAND INSTEAD OF PURE SWR HERE:
 * SWR is ideal for data that can change server-side without user action
 * (project build state, live activity, etc.). But for data that only
 * changes as a direct result of user actions — session info, project list,
 * business list, credit cost table — polling the DB every 30s per browser tab
 * is wasteful.
 *
 * This store:
 * 1. Fetches once on first access and serves from memory for the rest of
 *    the session (no per-component SWR subscription overhead).
 * 2. Exposes invalidate() and refresh() so any action that mutates data can
 *    trigger a targeted re-fetch instead of relying on timers.
 * 3. Clears completely on logout so no data bleeds between accounts.
 *
 * Polling cadence:
 * - Session (/api/me): background revalidation every 5 minutes while the tab
 *   is visible + immediately on tab focus when stale + on-demand
 *   invalidation after any credits-changing action (build, top-up, etc.)
 * - Theme (/api/user/theme): fetched once per session alongside session init;
 *   PATCHed on change. Never re-polled.
 * - Projects (/api/projects): no background polling; invalidated on create,
 *   delete, or explicit refresh only.
 * - Businesses (/api/businesses): reused for three minutes, then read once on
 *   the next dashboard mount; the header Update button forces it immediately.
 * - Business access (/api/business/access): a five-minute rollout check, so the
 *   dashboard card does not re-ask on every route change.
 * - CreditCosts (/api/credit-costs): fetched once, never re-fetched
 *   (config only changes on deployments).
 * - Business (/api/businesses/[id]/snapshot): one shared snapshot per open
 *   workspace, refreshed every 3 minutes and after a mutation. The server
 *   still authorises every read; this slice is a cache, not a permission.
 */

import { create } from "zustand"
import type { SessionInfo, CreditCostTable, BusinessSummary } from "@/lib/client/api"
import type { ProjectSummary } from "@/lib/types/project"
import type { BusinessDoc, BusinessMemberDoc, ConnectedApplicationDoc } from "@/lib/types/business"
import type { BuilderDashboard } from "@/lib/connected-business/builders/service"
import type { BusinessSnapshot } from "@/lib/connected-business/snapshot"
import { reuseBuilder, reuseRows, sameValue } from "@/lib/store/reconcile"
import { BUSINESS_REFRESH_INTERVAL_MS } from "@/lib/connected-business/snapshot"
import type { Theme } from "@/components/theme-provider"
import { clearBrowserStorage, readLastUserId, writeLastUserId } from "@/lib/auth/session-storage"

// ─── Helpers ────────────────────────────────────────────────────────────────

const SESSION_REFRESH_INTERVAL_MS = 300_000 // 5 minutes — shared-data revalidation policy
const STALE_THRESHOLD_MS = 300_000 // stale after 5 minutes
const BUSINESS_LIST_REFRESH_INTERVAL_MS = 180_000 // the dashboard list is not live data
const BUSINESS_ACCESS_REFRESH_INTERVAL_MS = 300_000 // rollout access is not live data
let sessionFetchGeneration = 0
let sessionInflight: Promise<void> | null = null
let projectsFetchGeneration = 0
let businessesFetchGeneration = 0
let businessesInflight: Promise<void> | null = null
let businessAccessFetchGeneration = 0
let businessAccessInflight: Promise<void> | null = null
let creditCostsFetchGeneration = 0
let themeFetchGeneration = 0
let businessFetchGeneration = 0
let businessInflight: { businessId: string; includeBuilder: boolean; promise: Promise<void> } | null = null

class ApiClientError extends Error {
  status: number
  code?: string
  constructor(message: string, status: number, code?: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

function isUnauthorized(error: unknown): boolean {
  if (error instanceof ApiClientError) {
    return error.status === 401 || error.code === "UNAUTHORIZED"
  }
  return false
}

async function apiFetch<T>(url: string): Promise<T> {
  const res = await fetch(url, {
    headers: { accept: "application/json" },
    cache: "no-store",
    credentials: "include",
    signal: AbortSignal.timeout(12_000),
  })
  const body = await res.json().catch(() => null)
  if (body && typeof body === "object" && "ok" in body) {
    if ((body as { ok: boolean }).ok) return (body as { data: T }).data
    const error = (body as { error?: { message?: string; code?: string } }).error
    throw new ApiClientError(error?.message ?? `Request failed (${res.status})`, res.status, error?.code)
  }
  throw new ApiClientError(`Request failed (${res.status})`, res.status)
}

// ─── Session slice ───────────────────────────────────────────────────────────

interface SessionSlice {
  session: SessionInfo | null
  sessionLoading: boolean
  sessionError: string | null
  sessionFetchedAt: number | null
  /** Background refresh timer id */
  _sessionTimer: ReturnType<typeof setInterval> | null
  /** Number of mounted consumers sharing the timer */
  _sessionTimerRefs: number

  fetchSession: () => Promise<void>
  /** Immediately re-fetch session (e.g. after a build or top-up changes credits) */
  invalidateSession: () => Promise<void>
  /** Start a 2-minute background refresh loop */
  startSessionRefresh: () => void
  stopSessionRefresh: () => void
}

// ─── Projects slice ──────────────────────────────────────────────────────────

interface ProjectsSlice {
  projects: ProjectSummary[]
  projectsLoading: boolean
  projectsError: string | null
  projectsFetchedAt: number | null

  fetchProjects: () => Promise<void>
  /** Re-fetch after create/delete/rename */
  invalidateProjects: () => Promise<void>
}

// ─── Businesses list slice ──────────────────────────────────────────────────

interface BusinessesSlice {
  businesses: BusinessSummary[]
  businessesLoading: boolean
  businessesError: string | null
  businessesFetchedAt: number | null

  /** Shared read of /api/businesses. Fresh data is reused instead of re-read. */
  fetchBusinesses: (options?: { force?: boolean }) => Promise<void>
  /** Re-read after create/delete/archive, or from the manual update button. */
  invalidateBusinesses: () => Promise<void>

  businessAccessEnabled: boolean | null
  businessAccessLoading: boolean
  businessAccessError: string | null
  businessAccessFetchedAt: number | null
  /** Shared read of /api/business/access; the rollout flag is cached. */
  fetchBusinessAccess: (options?: { force?: boolean }) => Promise<void>
  invalidateBusinessAccess: () => Promise<void>
}

// ─── CreditCosts slice ───────────────────────────────────────────────────────

interface CreditCostsSlice {
  creditCosts: CreditCostTable | null
  creditCostsLoading: boolean
  creditCostsFetchedAt: number | null

  fetchCreditCosts: () => Promise<void>
}

interface ThemeSlice {
  theme: Theme | null
  themeFetched: boolean
  themeLoading: boolean
  fetchTheme: () => Promise<void>
  /** Optimistic local update + fire-and-forget persistence. */
  setTheme: (theme: Theme) => void
}

// ─── Business slice ──────────────────────────────────────────────────────────

interface BusinessSlice {
  businessId: string | null
  business: BusinessDoc | null
  businessApplications: ConnectedApplicationDoc[]
  businessArchivedApplications: ConnectedApplicationDoc[]
  businessMembers: BusinessMemberDoc[]
  businessBuilder: BuilderDashboard | null
  businessLoading: boolean
  businessRefreshing: boolean
  businessError: string | null
  businessFetchedAt: number | null
  businessIncludeBuilder: boolean
  _businessTimer: ReturnType<typeof setInterval> | null

  /** Seed from a server page without another request. */
  hydrateBusiness: (businessId: string, snapshot: BusinessSnapshot) => void
  /** Shared read of the one snapshot endpoint; in-flight calls are deduped. */
  fetchBusiness: (businessId: string, options?: { force?: boolean; includeBuilder?: boolean }) => Promise<void>
  /** Re-read the active business after a mutation. */
  refreshBusiness: () => Promise<void>
  /** Keep a builder response in the shared cache after a local action. */
  setBusinessBuilder: (businessId: string, builder: BuilderDashboard) => void
  /** Keep an optimistic application/member change in the shared cache. */
  setBusinessApplications: (
    businessId: string,
    applications: ConnectedApplicationDoc[],
    archivedApplications: ConnectedApplicationDoc[],
  ) => void
  setBusinessMembers: (businessId: string, members: BusinessMemberDoc[]) => void
  startBusinessRefresh: (businessId: string, includeBuilder?: boolean) => void
  stopBusinessRefresh: () => void
}

// ─── Lifecycle slice ─────────────────────────────────────────────────────────

interface LifecycleSlice {
  /** Bumped whenever user-scoped caches must be discarded (SWR keys on it). */
  dataEpoch: number
  /** Wipe user-scoped slices while keeping the authenticated session. */
  clearUserScopedData: () => void
  /** Wipe all data — called on logout */
  clearAll: () => void
}

// ─── Combined store type ─────────────────────────────────────────────────────

type ClientStore = SessionSlice & ProjectsSlice & BusinessesSlice & CreditCostsSlice & BusinessSlice & ThemeSlice & LifecycleSlice

// ─── Store implementation ────────────────────────────────────────────────────

export const useClientStore = create<ClientStore>((set, get) => ({
  dataEpoch: 0,

  // ── Session ────────────────────────────────────────────────────────────────

  session: null,
  sessionLoading: false,
  sessionError: null,
  sessionFetchedAt: null,
  _sessionTimer: null,
  _sessionTimerRefs: 0,

  fetchSession: () => {
    // In-flight dedup: N components calling fetchSession simultaneously share
    // ONE /api/me request instead of N.
    if (sessionInflight) return sessionInflight
    const generation = ++sessionFetchGeneration
    // Loading is for the first answer only. A background refresh keeps the
    // current session on screen; flipping this flag made the header and credit
    // meter replace themselves with skeletons every refresh.
    const state = get()
    set({ sessionLoading: !state.session && state.sessionFetchedAt === null, sessionError: null })
    let promise: Promise<void> | null = null
    promise = (async () => {
      try {
        const data = await apiFetch<SessionInfo>("/api/me")
        if (generation !== sessionFetchGeneration) return
        const previous = get().session
        const lastUser = readLastUserId()
        const changedUser = Boolean(previous && previous.userId !== data.userId)
        const changedStorageUser = Boolean(lastUser && lastUser !== data.userId)
        const shouldReset = changedUser || changedStorageUser
        if (shouldReset) get().clearUserScopedData()
        if (shouldReset) await clearBrowserStorage()
        if (generation !== sessionFetchGeneration) return
        writeLastUserId(data.userId)
        set({ session: data, sessionLoading: false, sessionError: null, sessionFetchedAt: Date.now() })
      } catch (e) {
        if (generation !== sessionFetchGeneration) return
        // A timeout is not a sign-out. Only the server saying 401 clears the
        // session; treating a slow /api/me as signed-out mixed old page data
        // with a null session and let a later retry resurrect the wrong user.
        const signedOut = isUnauthorized(e)
        if (signedOut) {
          const state = get()
          const hadUserData = Boolean(
            state.session || state.projects.length > 0 || state.businessId || readLastUserId(),
          )
          if (hadUserData) {
            get().clearUserScopedData()
            await clearBrowserStorage()
            if (generation !== sessionFetchGeneration) return
            writeLastUserId(null)
          }
        }
        set({
          session: signedOut ? null : get().session,
          sessionLoading: false,
          sessionError: signedOut ? null : e instanceof Error ? e.message : "Failed to load session",
          sessionFetchedAt: Date.now(),
        })
      } finally {
        if (sessionInflight === promise) sessionInflight = null
      }
    })()
    sessionInflight = promise
    return promise
  },

  invalidateSession: async () => {
    // Force a re-fetch regardless of how recently we fetched
    set({ sessionFetchedAt: null })
    await get().fetchSession()
  },

  startSessionRefresh: () => {
    const refs = get()._sessionTimerRefs + 1
    set({ _sessionTimerRefs: refs })
    const existing = get()._sessionTimer
    if (existing) return // already running
    const timer = setInterval(() => {
      const { sessionFetchedAt, sessionLoading } = get()
      // Only re-fetch if data is actually stale and no fetch is in flight
      if (!sessionLoading && (!sessionFetchedAt || Date.now() - sessionFetchedAt > STALE_THRESHOLD_MS)) {
        void get().fetchSession()
      }
    }, SESSION_REFRESH_INTERVAL_MS)
    set({ _sessionTimer: timer })
  },

  stopSessionRefresh: () => {
    const refs = Math.max(0, get()._sessionTimerRefs - 1)
    set({ _sessionTimerRefs: refs })
    if (refs > 0) return
    const timer = get()._sessionTimer
    if (timer) {
      clearInterval(timer)
      set({ _sessionTimer: null })
    }
  },

  // ── Projects ───────────────────────────────────────────────────────────────

  projects: [],
  projectsLoading: false,
  projectsError: null,
  projectsFetchedAt: null,

  fetchProjects: async () => {
    if (get().projectsLoading) return
    if (!get().session) {
      // A missing session means "not asked yet", not "no projects". Marking the
      // list fetched here used to leave the sidebar locked forever on a cold
      // load that raced the session request.
      set({ projectsLoading: false })
      return
    }
    const generation = ++projectsFetchGeneration
    set({ projectsLoading: true, projectsError: null })
    try {
      const data = await apiFetch<{ projects: ProjectSummary[] }>("/api/projects")
      if (generation !== projectsFetchGeneration) return
      set({ projects: data.projects, projectsLoading: false, projectsFetchedAt: Date.now() })
    } catch (e) {
      if (generation !== projectsFetchGeneration) return
      set({
        projectsLoading: false,
        projectsError: e instanceof Error ? e.message : "Failed to load projects",
      })
    }
  },

  invalidateProjects: async () => {
    set({ projectsFetchedAt: null })
    await get().fetchProjects()
  },

  // ── Businesses list ────────────────────────────────────────────────────────

  businesses: [],
  businessesLoading: false,
  businessesError: null,
  businessesFetchedAt: null,

  fetchBusinesses: (options = {}) => {
    if (businessesInflight) return businessesInflight
    const current = get()
    if (
      !options.force &&
      current.businessesFetchedAt &&
      Date.now() - current.businessesFetchedAt < BUSINESS_LIST_REFRESH_INTERVAL_MS
    ) {
      return Promise.resolve()
    }

    const generation = ++businessesFetchGeneration
    set({ businessesLoading: current.businesses.length === 0, businessesError: null })

    let promise: Promise<void> | null = null
    promise = (async () => {
      try {
        const data = await apiFetch<{ businesses: BusinessSummary[] }>("/api/businesses")
        if (generation !== businessesFetchGeneration) return
        set({
          businesses: Array.isArray(data.businesses) ? data.businesses : [],
          businessesLoading: false,
          businessesError: null,
          businessesFetchedAt: Date.now(),
        })
      } catch (e) {
        if (generation !== businessesFetchGeneration) return
        const status = (e as { status?: number } | null)?.status
        set({
          businesses: status === 401 || status === 403 || status === 404 ? [] : get().businesses,
          businessesLoading: false,
          businessesError: e instanceof Error ? e.message : "Failed to load businesses",
          businessesFetchedAt: Date.now(),
        })
      } finally {
        if (businessesInflight === promise) businessesInflight = null
      }
    })()
    businessesInflight = promise
    return promise
  },

  invalidateBusinesses: async () => {
    set({ businessesFetchedAt: null })
    // A list read that started before the mutation must finish before the
    // forced read; otherwise the old request wins and the new row stays hidden.
    if (businessesInflight) await businessesInflight
    await get().fetchBusinesses({ force: true })
  },

  businessAccessEnabled: null,
  businessAccessLoading: false,
  businessAccessError: null,
  businessAccessFetchedAt: null,

  fetchBusinessAccess: (options = {}) => {
    if (businessAccessInflight) return businessAccessInflight
    const current = get()
    if (
      !options.force &&
      current.businessAccessFetchedAt &&
      Date.now() - current.businessAccessFetchedAt < BUSINESS_ACCESS_REFRESH_INTERVAL_MS
    ) {
      return Promise.resolve()
    }

    const generation = ++businessAccessFetchGeneration
    set({ businessAccessLoading: current.businessAccessEnabled === null, businessAccessError: null })

    let promise: Promise<void> | null = null
    promise = (async () => {
      try {
        const data = await apiFetch<{ enabled: boolean }>("/api/business/access")
        if (generation !== businessAccessFetchGeneration) return
        set({
          businessAccessEnabled: data?.enabled === true,
          businessAccessLoading: false,
          businessAccessError: null,
          businessAccessFetchedAt: Date.now(),
        })
      } catch (e) {
        if (generation !== businessAccessFetchGeneration) return
        const status = (e as { status?: number } | null)?.status
        set({
          businessAccessEnabled:
            status === 401 || status === 403 || status === 404 ? false : get().businessAccessEnabled,
          businessAccessLoading: false,
          businessAccessError: e instanceof Error ? e.message : "Failed to load business access",
          businessAccessFetchedAt: Date.now(),
        })
      } finally {
        if (businessAccessInflight === promise) businessAccessInflight = null
      }
    })()
    businessAccessInflight = promise
    return promise
  },

  invalidateBusinessAccess: async () => {
    set({ businessAccessFetchedAt: null })
    if (businessAccessInflight) await businessAccessInflight
    await get().fetchBusinessAccess({ force: true })
  },

  // ── CreditCosts ────────────────────────────────────────────────────────────

  creditCosts: null,
  creditCostsLoading: false,
  creditCostsFetchedAt: null,

  fetchCreditCosts: async () => {
    // Only fetch once per session — cost table doesn't change at runtime
    if (get().creditCosts || get().creditCostsLoading) return
    const generation = ++creditCostsFetchGeneration
    set({ creditCostsLoading: true })
    try {
      const data = await apiFetch<CreditCostTable>("/api/credit-costs")
      if (generation !== creditCostsFetchGeneration) return
      set({ creditCosts: data, creditCostsLoading: false, creditCostsFetchedAt: Date.now() })
    } catch {
      if (generation !== creditCostsFetchGeneration) return
      set({ creditCostsLoading: false })
    }
  },

  // ── Business ───────────────────────────────────────────────────────────────

  businessId: null,
  business: null,
  businessApplications: [],
  businessArchivedApplications: [],
  businessMembers: [],
  businessBuilder: null,
  businessLoading: false,
  businessRefreshing: false,
  businessError: null,
  businessFetchedAt: null,
  businessIncludeBuilder: false,
  _businessTimer: null,

  hydrateBusiness: (businessId, snapshot) => {
    const current = get()
    const sameBusiness = current.businessId === businessId
    // An omitted optional field means "this caller did not ask for it", not
    // "the server has none". Keep the last builder/view rather than blanking
    // a page that already loaded it — but never carry one business's builder
    // into another.
    const incomingBuilder = snapshot.builder === undefined ? (sameBusiness ? current.businessBuilder : null) : snapshot.builder
    const reconcileFrom = sameBusiness ? current : null
    const business =
      reconcileFrom && sameValue(reconcileFrom.business, snapshot.business) ? reconcileFrom.business : snapshot.business

    set({
      businessId,
      // A poll that returned the same data keeps every reference, so subscribers
      // do not re-render for a snapshot that says nothing new.
      business,
      businessApplications: reuseRows(reconcileFrom?.businessApplications ?? [], snapshot.applications, (row) => row.id),
      businessArchivedApplications: reuseRows(
        reconcileFrom?.businessArchivedApplications ?? [],
        snapshot.archivedApplications,
        (row) => row.id,
      ),
      businessMembers: reuseRows(reconcileFrom?.businessMembers ?? [], snapshot.members, (row) => row.id),
      businessBuilder: reuseBuilder(reconcileFrom?.businessBuilder ?? null, incomingBuilder),
      businessLoading: false,
      businessRefreshing: false,
      businessError: null,
      businessFetchedAt: Date.now(),
    })
  },

  fetchBusiness: (businessId, options = {}) => {
    const includeBuilder = options.includeBuilder === true
    if (businessInflight?.businessId === businessId) {
      const inFlight = businessInflight
      const needsAnotherRead = options.force || (includeBuilder && !inFlight.includeBuilder)
      return needsAnotherRead
        ? inFlight.promise.then(() => get().fetchBusiness(businessId, { force: true, includeBuilder }))
        : inFlight.promise
    }

    const current = get()
    const hasData = current.businessId === businessId && current.business !== null
    if (!options.force && hasData && current.businessFetchedAt && Date.now() - current.businessFetchedAt < BUSINESS_REFRESH_INTERVAL_MS) {
      return Promise.resolve()
    }

    const generation = ++businessFetchGeneration
    set({
      businessId,
      businessIncludeBuilder: includeBuilder,
      businessLoading: !hasData,
      businessRefreshing: hasData,
      businessError: null,
    })

    const promise = (async () => {
      try {
        const query = includeBuilder ? "?include=builder" : ""
        const snapshot = await apiFetch<BusinessSnapshot>(`/api/businesses/${businessId}/snapshot${query}`)
        if (generation !== businessFetchGeneration) return
        get().hydrateBusiness(businessId, snapshot)
      } catch (e) {
        if (generation !== businessFetchGeneration) return
        const status = e instanceof ApiClientError ? e.status : 0
        if (status === 401 || status === 403 || status === 404) {
          // Access was revoked, the session expired, or the business is gone.
          // Keeping the old snapshot would leave the previous workspace on
          // screen after the server has already said no.
          set({
            businessId: null,
            business: null,
            businessApplications: [],
            businessArchivedApplications: [],
            businessMembers: [],
            businessBuilder: null,
            businessLoading: false,
            businessRefreshing: false,
            businessError: e instanceof Error ? e.message : "This business is no longer available.",
            businessFetchedAt: Date.now(),
          })
          return
        }
        set({
          businessLoading: false,
          businessRefreshing: false,
          businessError: e instanceof Error ? e.message : "Failed to load this business",
          businessFetchedAt: Date.now(),
        })
      } finally {
        if (businessInflight?.businessId === businessId) businessInflight = null
      }
    })()
    businessInflight = { businessId, includeBuilder, promise }
    return promise
  },

  refreshBusiness: async () => {
    const businessId = get().businessId
    if (businessId) await get().fetchBusiness(businessId, { force: true })
  },

  setBusinessBuilder: (businessId, builder) => {
    const current = get()
    if (current.businessId !== businessId) return
    const next = reuseBuilder(current.businessBuilder, builder)
    if (next === current.businessBuilder) return
    set({ businessBuilder: next })
  },

  setBusinessApplications: (businessId, applications, archivedApplications) => {
    const current = get()
    if (current.businessId !== businessId) return
    const nextApplications = reuseRows(current.businessApplications, applications, (row) => row.id)
    const nextArchived = reuseRows(current.businessArchivedApplications, archivedApplications, (row) => row.id)
    if (nextApplications === current.businessApplications && nextArchived === current.businessArchivedApplications) return
    set({ businessApplications: nextApplications, businessArchivedApplications: nextArchived })
  },

  setBusinessMembers: (businessId, members) => {
    const current = get()
    if (current.businessId !== businessId) return
    const next = reuseRows(current.businessMembers, members, (row) => row.id)
    if (next === current.businessMembers) return
    set({ businessMembers: next })
  },

  startBusinessRefresh: (businessId, includeBuilder = false) => {
    const current = get()
    if (current._businessTimer && current.businessId === businessId && current.businessIncludeBuilder === includeBuilder) return
    if (current._businessTimer) clearInterval(current._businessTimer)
    const timer = setInterval(() => {
      const state = get()
      const id = state.businessId
      if (!id) return
      void state.fetchBusiness(id, { force: true, includeBuilder: state.businessIncludeBuilder })
    }, BUSINESS_REFRESH_INTERVAL_MS)
    set({ _businessTimer: timer, businessId, businessIncludeBuilder: includeBuilder })
  },

  stopBusinessRefresh: () => {
    const timer = get()._businessTimer
    if (timer) clearInterval(timer)
    set({ _businessTimer: null })
  },

  // ── Theme ──────────────────────────────────────────────────────────────────

  theme: null,
  themeFetched: false,
  themeLoading: false,

  fetchTheme: async () => {
    if (get().themeFetched || get().themeLoading) return
    const generation = ++themeFetchGeneration
    set({ themeLoading: true })
    try {
      const data = await apiFetch<{ theme: Theme }>("/api/user/theme")
      if (generation !== themeFetchGeneration) return
      set({ theme: data.theme, themeFetched: true, themeLoading: false })
    } catch {
      if (generation !== themeFetchGeneration) return
      set({ themeFetched: true, themeLoading: false })
    }
  },

  setTheme: (theme: Theme) => {
    set({ theme })
    void fetch("/api/user/theme", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ theme }),
    }).catch(() => { /* unauthenticated — localStorage stays authoritative */ })
  },

  // ── Lifecycle ──────────────────────────────────────────────────────────────

  clearUserScopedData: () => {
    // Invalidate every read that could still be in flight for the previous
    // account. A response that lands after this point is ignored instead of
    // repopulating the store under the new session.
    projectsFetchGeneration++
    businessesFetchGeneration++
    businessesInflight = null
    businessAccessFetchGeneration++
    businessAccessInflight = null
    creditCostsFetchGeneration++
    themeFetchGeneration++
    businessFetchGeneration++
    businessInflight = null
    const businessTimer = get()._businessTimer
    if (businessTimer) clearInterval(businessTimer)
    set({
      dataEpoch: get().dataEpoch + 1,
      projects: [],
      projectsLoading: false,
      projectsError: null,
      projectsFetchedAt: null,
      businesses: [],
      businessesLoading: false,
      businessesError: null,
      businessesFetchedAt: null,
      businessAccessEnabled: null,
      businessAccessLoading: false,
      businessAccessError: null,
      businessAccessFetchedAt: null,
      creditCosts: null,
      creditCostsLoading: false,
      creditCostsFetchedAt: null,
      businessId: null,
      business: null,
      businessApplications: [],
      businessArchivedApplications: [],
      businessMembers: [],
      businessBuilder: null,
      businessLoading: false,
      businessRefreshing: false,
      businessError: null,
      businessFetchedAt: null,
      businessIncludeBuilder: false,
      _businessTimer: null,
      theme: null,
      themeFetched: false,
      themeLoading: false,
    })
  },

  clearAll: () => {
    const timer = get()._sessionTimer
    if (timer) clearInterval(timer)
    const businessTimer = get()._businessTimer
    if (businessTimer) clearInterval(businessTimer)
    sessionFetchGeneration++
    sessionInflight = null
    get().clearUserScopedData()
    set({
      session: null,
      sessionLoading: false,
      sessionError: null,
      sessionFetchedAt: null,
      _sessionTimer: null,
      _sessionTimerRefs: 0,
      _businessTimer: null,
    })
  },

}))

// ─── Convenience selectors (stable references, no re-render on unrelated changes) ──

export const selectDataEpoch = (s: ClientStore) => s.dataEpoch
export const selectSession = (s: ClientStore) => s.session
export const selectSessionLoading = (s: ClientStore) => s.sessionLoading
export const selectProjects = (s: ClientStore) => s.projects
export const selectProjectsLoading = (s: ClientStore) => s.projectsLoading
export const selectBusinesses = (s: ClientStore) => s.businesses
export const selectCreditCosts = (s: ClientStore) => s.creditCosts

export const selectBusiness = (s: ClientStore) => s.business
export const selectBusinessApplications = (s: ClientStore) => s.businessApplications
export const selectBusinessMembers = (s: ClientStore) => s.businessMembers
export const selectBusinessBuilder = (s: ClientStore) => s.businessBuilder
