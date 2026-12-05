"use client"

import { useMemo, useState } from "react"
import { CheckCircle2, ChevronRight, Globe2, Route, Sparkles } from "lucide-react"

import type { ProductGeoStat, ProductJourney } from "@/lib/analytics/product/summary"
import { cn } from "@/lib/utils"

import { VisitorCountriesList } from "./visitor-countries-list"
import { buildVisitorCountryRows, formatVisitorCount } from "./visitor-geo"
import { VisitorWorldMap } from "./visitor-world-map"

export interface AudiencePanelProps {
  countries: ProductGeoStat[]
  visitors: number
  windowDays: number
  journeys: ProductJourney[]
  conversions: Array<{ name: string; count: number }>
  customEvents: Array<{ name: string; count: number }>
}

/**
 * The audience half of the analytics page: a night globe, the ranked countries
 * that drive it, the paths visits repeat, and the events the app records.
 *
 * One piece of state ties the globe and the list together — hovering a country
 * in either place lights the same country in both, and clicking pins it. The
 * data is unchanged; this only decides how it is shown.
 */
export function AudiencePanel({
  countries,
  visitors,
  windowDays,
  journeys,
  conversions,
  customEvents,
}: AudiencePanelProps) {
  const rows = useMemo(() => buildVisitorCountryRows(countries, visitors), [countries, visitors])
  const [selectedCode, setSelectedCode] = useState<string | null>(null)
  const [hoverCode, setHoverCode] = useState<string | null>(null)
  const [mapView, setMapView] = useState<"globe" | "flat">("globe")
  const activeCode = hoverCode ?? selectedCode

  const locatedVisitors = rows.reduce((sum, row) => sum + row.visitors, 0)
  const unlocatedVisitors = Math.max(0, visitors - locatedVisitors)
  const maxJourneySessions = Math.max(1, ...journeys.map((journey) => journey.sessions))
  const eventRows = [
    ...conversions.map((event) => ({ ...event, conversion: true })),
    ...customEvents.map((event) => ({ ...event, conversion: false })),
  ]
  const maxEventCount = Math.max(1, ...eventRows.map((event) => event.count))
  const totalRecorded = eventRows.reduce((sum, event) => sum + event.count, 0)

  function select(code: string) {
    setSelectedCode((current) => (current === code ? null : code))
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Where they are</p>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] text-muted-foreground">visitors by country</span>
            <div
              role="group"
              aria-label="Map view"
              className="inline-flex items-center rounded-full border border-border/70 bg-background/60 p-0.5"
            >
              {(["globe", "flat"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setMapView(value)}
                  aria-pressed={mapView === value}
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[10px] font-medium transition-colors",
                    mapView === value
                      ? "bg-primary/10 text-primary"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {value === "globe" ? "Globe" : "Flat map"}
                </button>
              ))}
            </div>
          </div>
        </div>

        {rows.length === 0 ? (
          <div className="relative mt-3 overflow-hidden rounded-2xl border border-cyan-500/15 bg-[#050c17] p-6 text-center">
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_35%,rgba(34,211,238,0.16),transparent_62%)]"
            />
            <div className="relative">
              <Globe2 className="mx-auto size-6 text-cyan-300/70" />
              <p className="mt-2 text-sm font-medium text-cyan-50">No location recorded yet</p>
              <p className="mx-auto mt-1 max-w-sm text-xs leading-5 text-cyan-100/50">
                Visitors appear here once the snippet sends a country from the edge. Until then the map stays dark.
              </p>
            </div>
          </div>
        ) : (
          <div className="mt-3 grid gap-4 lg:grid-cols-[minmax(0,1fr)_288px]">
            <div className="relative overflow-hidden rounded-2xl border border-cyan-500/15 bg-[#050c17] ring-1 ring-inset ring-white/5">
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0 opacity-70"
                style={{
                  backgroundImage:
                    "radial-gradient(1.2px 1.2px at 18% 22%, rgba(226,242,255,0.55), transparent 60%), radial-gradient(1px 1px at 72% 16%, rgba(226,242,255,0.4), transparent 60%), radial-gradient(1px 1px at 86% 44%, rgba(226,242,255,0.3), transparent 60%), radial-gradient(1.4px 1.4px at 38% 68%, rgba(226,242,255,0.26), transparent 60%), radial-gradient(1px 1px at 8% 74%, rgba(226,242,255,0.3), transparent 60%), radial-gradient(1px 1px at 58% 88%, rgba(226,242,255,0.22), transparent 60%)",
                }}
              />
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_30%,rgba(34,211,238,0.18),transparent_60%)]"
              />
              <div className="relative flex flex-wrap items-center justify-between gap-2 px-3 pt-2">
                <span
                  className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-cyan-200/70"
                  title={
                    unlocatedVisitors > 0
                      ? `${formatVisitorCount(visitors)} visitors in this window; ${formatVisitorCount(locatedVisitors)} carried a country.`
                      : undefined
                  }
                >
                  <Globe2 className="size-3" aria-hidden />
                  {formatVisitorCount(locatedVisitors)} located visitor{locatedVisitors === 1 ? "" : "s"} ·{" "}
                  {rows.length} countr{rows.length === 1 ? "y" : "ies"}
                </span>
                <span className="font-mono text-[10px] text-cyan-100/50">last {windowDays} days</span>
              </div>
              <div className="relative p-1 sm:p-2">
                <VisitorWorldMap
                  rows={rows}
                  activeCode={activeCode}
                  selectedCode={selectedCode}
                  onHover={setHoverCode}
                  onSelect={select}
                  view={mapView}
                />
              </div>
            </div>
            <VisitorCountriesList
              rows={rows}
              activeCode={activeCode}
              selectedCode={selectedCode}
              onHover={setHoverCode}
              onSelect={select}
            />
          </div>
        )}
      </div>

      <div className="min-w-0 border-t border-border/70 pt-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">The usual paths</p>
          <span className="text-[10px] text-muted-foreground">
            {journeys.length} repeated path{journeys.length === 1 ? "" : "s"}
          </span>
        </div>

        {journeys.length === 0 ? (
          <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-dashed border-border/70 bg-muted/10 p-3">
            <Route className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
            <p className="text-xs leading-5 text-muted-foreground">
              No repeated page sequence yet. A path appears once two visits share the same order of pages.
            </p>
          </div>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {journeys.slice(0, 6).map((journey, index) => (
              <li
                key={journey.steps.join(">")}
                title={journey.steps.join(" → ")}
                className={cn(
                  "rounded-xl border px-3 py-2",
                  index === 0 ? "border-primary/30 bg-primary/[0.04]" : "border-border/70 bg-background/40",
                )}
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  {journey.steps.map((step, stepIndex) => (
                    <span key={`${step}-${stepIndex}`} className="inline-flex min-w-0 items-center gap-1.5">
                      {stepIndex > 0 ? (
                        <ChevronRight className="size-3 shrink-0 text-muted-foreground/50" aria-hidden />
                      ) : null}
                      <span className="max-w-[15rem] truncate rounded-md bg-muted px-1.5 py-0.5 font-mono text-[10px] text-foreground/90">
                        {step}
                      </span>
                    </span>
                  ))}
                  <span className="ml-auto shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium tabular-nums text-primary">
                    {journey.sessions} session{journey.sessions === 1 ? "" : "s"}
                  </span>
                </div>
                <span className="mt-2 block h-1 overflow-hidden rounded-full bg-muted" aria-hidden>
                  <span
                    className="block h-full rounded-full bg-gradient-to-r from-primary/60 to-primary"
                    style={{ width: `${Math.max(4, (journey.sessions / maxJourneySessions) * 100)}%` }}
                  />
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="min-w-0 border-t border-border/70 pt-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
            Events and conversions
          </p>
          <span className="text-[10px] text-muted-foreground">
            {eventRows.length > 0 ? `${formatVisitorCount(totalRecorded)} recorded` : "nothing recorded yet"}
          </span>
        </div>

        {eventRows.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-border/70 bg-muted/10 p-3 text-xs leading-5 text-muted-foreground">
            No custom events or conversions in this window. Call{" "}
            <span className="font-mono text-foreground">ataiAnalytics.track(&quot;purchase&quot;)</span> from the app to
            record one.
          </p>
        ) : (
          <ul className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {eventRows.map((event) => (
              <li
                key={`${event.conversion ? "conversion" : "event"}-${event.name}`}
                className={cn(
                  "rounded-xl border p-2.5",
                  event.conversion
                    ? "border-emerald-500/25 bg-emerald-500/[0.05]"
                    : "border-border/70 bg-background/40",
                )}
              >
                <div className="flex items-center gap-1.5">
                  {event.conversion ? (
                    <CheckCircle2 className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
                  ) : (
                    <Sparkles className="size-3.5 shrink-0 text-primary" aria-hidden />
                  )}
                  <span className="min-w-0 flex-1 truncate font-mono text-[11px]" title={event.name}>
                    {event.name}
                  </span>
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-1.5 text-[10px] font-medium tabular-nums",
                      event.conversion
                        ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                        : "bg-muted text-muted-foreground",
                    )}
                  >
                    {formatVisitorCount(event.count)}
                  </span>
                </div>
                <span className="mt-2 block h-1 overflow-hidden rounded-full bg-muted" aria-hidden>
                  <span
                    className={cn("block h-full rounded-full", event.conversion ? "bg-emerald-500" : "bg-primary/70")}
                    style={{ width: `${Math.max(4, (event.count / maxEventCount) * 100)}%` }}
                  />
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
