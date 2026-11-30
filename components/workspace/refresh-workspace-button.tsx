"use client"

import { useEffect, useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import { RefreshCw } from "lucide-react"
import { mutate } from "swr"
import { toast } from "sonner"

import { useSession } from "@/lib/client/api"
import {
  WORKSPACE_REFRESH_COOLDOWN_MS,
  clearRefreshCooldown,
  formatRefreshRemaining,
  readRefreshCooldown,
  refreshCooldownKey,
  writeRefreshCooldown,
} from "@/lib/client/workspace-refresh"
import { useClientStore } from "@/lib/store/client-store"
import { cn } from "@/lib/utils"

/**
 * One deliberate refresh for the whole workspace.
 *
 * The button re-reads the shared store slices and asks the server to render the
 * current page again. It is rate-limited in the browser for three minutes so a
 * founder cannot turn it into a polling loop against the database.
 */
export function RefreshWorkspaceButton({
  className,
  businessId,
}: {
  className?: string
  /** Exact business being viewed; avoids refreshing a stale store id. */
  businessId?: string
}) {
  const router = useRouter()
  const pathname = usePathname()
  const { session } = useSession()
  const key = refreshCooldownKey(session?.user.id)
  const [until, setUntil] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const remaining = typeof window === "undefined" ? 0 : readRefreshCooldown(window.localStorage, key)
    setUntil(remaining > 0 ? Date.now() + remaining : 0)
    setNow(Date.now())
  }, [key])

  useEffect(() => {
    if (!until) return
    const timer = setInterval(() => setNow(Date.now()), 1_000)
    return () => clearInterval(timer)
  }, [until])

  useEffect(() => {
    if (!until || now < until) return
    if (typeof window !== "undefined") clearRefreshCooldown(window.localStorage, key)
    setUntil(0)
  }, [now, until, key])

  const remaining = Math.max(0, until - now)
  const cooling = remaining > 0
  const label = busy ? "Updating…" : cooling ? formatRefreshRemaining(remaining) : "Update"
  const title = cooling
    ? `Update is available again in ${formatRefreshRemaining(remaining)}. This keeps repeated refreshes from querying the database.`
    : "Update this page and the shared workspace data"

  async function handleClick() {
    if (busy) return
    if (cooling) {
      toast.message("Update is cooling down", {
        description: `You can update again in ${formatRefreshRemaining(remaining)}. This keeps repeated refreshes from querying the database.`,
      })
      return
    }

    const nextUntil = Date.now() + WORKSPACE_REFRESH_COOLDOWN_MS
    setUntil(nextUntil)
    setNow(Date.now())
    if (typeof window !== "undefined") writeRefreshCooldown(window.localStorage, key, nextUntil)
    setBusy(true)

    try {
      const store = useClientStore.getState()
      const tasks: Promise<unknown>[] = [
        store.invalidateSession(),
        store.invalidateProjects(),
        store.invalidateBusinesses(),
        store.invalidateBusinessAccess(),
        // The dashboard also renders SWR-backed panels (activity, portfolio,
        // rollout access). Revalidate the mounted keys so Update is not only
        // a server refresh.
        mutate(() => true),
      ]
      if (businessId) {
        tasks.push(store.fetchBusiness(businessId, { force: true, includeBuilder: pathname.includes("/builder") }))
      } else if (pathname.startsWith("/business/") && store.businessId) {
        tasks.push(store.refreshBusiness())
      }

      const results = await Promise.allSettled(tasks)
      router.refresh()

      if (results.some((result) => result.status === "rejected")) {
        toast.error("Some workspace data could not be updated", {
          description: "The rest of the page is unchanged. Try again after the cooldown.",
        })
      } else {
        toast.success("Workspace updated", {
          description: "Your session, businesses and this page are reading fresh data.",
        })
      }
    } catch (error) {
      toast.error("Workspace could not be updated", {
        description: error instanceof Error ? error.message : "Try again after the cooldown.",
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <button
      type="button"
      data-atai-tour="header-refresh"
      onClick={handleClick}
      disabled={busy}
      aria-label={cooling ? `Update available in ${formatRefreshRemaining(remaining)}` : "Update this page"}
      aria-disabled={cooling}
      title={title}
      className={cn(
        "inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-wait disabled:opacity-60",
        cooling && "cursor-not-allowed opacity-70",
        className,
      )}
    >
      <RefreshCw className={cn("size-3.5", busy && "animate-spin")} aria-hidden />
      <span className={cn(cooling || busy ? "inline" : "hidden lg:inline")}>{label}</span>
    </button>
  )
}
