import { Skeleton } from "@/components/ui/skeleton"

/**
 * First-paint placeholder for the analytics dashboard.
 *
 * Background refreshes keep the current page visible; this only covers the
 * initial server read, so the founder sees the dashboard's shape instead of a
 * blank screen while the window, funnel and retention are loaded.
 */
export default function AnalyticsLoading() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading analytics dashboard">
      <div className="space-y-3 rounded-3xl border border-border/70 bg-card p-5 sm:p-7">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-8 w-80 max-w-full" />
        <Skeleton className="h-4 w-full max-w-2xl" />
        <div className="flex gap-2 pt-1">
          <Skeleton className="h-5 w-24 rounded-full" />
          <Skeleton className="h-5 w-20 rounded-full" />
          <Skeleton className="h-5 w-28 rounded-full" />
        </div>
      </div>

      <div className="rounded-2xl border border-border/80 bg-card p-4 sm:p-5">
        <Skeleton className="h-5 w-32" />
        <Skeleton className="mt-2 h-4 w-64 max-w-full" />
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={`kpi-${index}`} className="rounded-2xl border border-border/80 p-4">
              <Skeleton className="h-3 w-16" />
              <Skeleton className="mt-3 h-8 w-24" />
              <Skeleton className="mt-3 h-4 w-32" />
              <Skeleton className="mt-3 h-10 w-full" />
            </div>
          ))}
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={`stat-${index}`} className="h-24 w-full rounded-2xl" />
          ))}
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="rounded-2xl border border-border/80 bg-card p-5 xl:col-span-2">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="mt-2 h-4 w-72 max-w-full" />
          <Skeleton className="mt-4 h-[300px] w-full rounded-xl" />
        </div>
        <div className="rounded-2xl border border-border/80 bg-card p-5">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="mt-2 h-4 w-56 max-w-full" />
          <div className="mt-6 flex items-center gap-4">
            <Skeleton className="size-44 shrink-0 rounded-full" />
            <div className="flex-1 space-y-2">
              {Array.from({ length: 4 }, (_, index) => (
                <Skeleton key={`legend-${index}`} className="h-3 w-full" />
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {Array.from({ length: 2 }, (_, index) => (
          <div key={`bar-${index}`} className="rounded-2xl border border-border/80 bg-card p-5">
            <Skeleton className="h-5 w-36" />
            <Skeleton className="mt-2 h-4 w-60 max-w-full" />
            <Skeleton className="mt-4 h-48 w-full rounded-xl" />
          </div>
        ))}
      </div>
    </div>
  )
}
