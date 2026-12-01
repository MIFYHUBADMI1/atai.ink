"use client"

import { useId, useMemo, useState, type ReactNode } from "react"
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Copy,
  Crosshair,
  Flame,
  FormInput,
  Gauge,
  ListFilter,
  MousePointerBan,
  ScrollText,
} from "lucide-react"
import { toast } from "sonner"

import { SectionCard } from "@/components/connected-business/page-ui"
import type {
  ProductEngagement,
  ProductFormStat,
  ProductHeatmapCell,
  ProductIntent,
  ProductScrollStat,
} from "@/lib/analytics/product/summary"

/**
 * The engagement Bento grid.
 *
 * Five tiles on a 12-column grid: intent, scroll depth, forms, friction and the
 * click heatmap. Everything here is presentation over the stored summary — the
 * scores, counts and coordinates arrive ready to render, and the only local
 * state is which page the heatmap is filtered to and which row is in focus.
 */

const GAUGE_ARC = "M 16 70 A 54 54 0 0 1 124 70"
const DROP_OFF_WARNING = 0.5

function clampPercent(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)))
}

function intentBand(score: number): { label: string; stroke: string; text: string } {
  if (score >= 70) {
    return {
      label: "High intent",
      stroke: "var(--color-emerald-500)",
      text: "text-emerald-700 dark:text-emerald-400",
    }
  }
  if (score >= 40) {
    return {
      label: "Medium intent",
      stroke: "var(--color-amber-500)",
      text: "text-amber-700 dark:text-amber-400",
    }
  }
  return {
    label: "Low intent",
    stroke: "var(--color-rose-500)",
    text: "text-rose-700 dark:text-rose-400",
  }
}

function depthBarTone(depth: number): { bar: string; text: string } {
  if (depth >= 50) {
    return { bar: "bg-gradient-to-r from-emerald-400 to-emerald-500", text: "text-emerald-700 dark:text-emerald-400" }
  }
  if (depth >= 20) {
    return { bar: "bg-gradient-to-r from-amber-400 to-amber-500", text: "text-amber-700 dark:text-amber-400" }
  }
  return { bar: "bg-gradient-to-r from-rose-400 to-rose-500", text: "text-rose-700 dark:text-rose-400" }
}

function zoneKey(cell: ProductHeatmapCell): string {
  return `${cell.path}-${cell.xPct}-${cell.yPct}`
}

interface FrictionRow {
  key: string
  type: "rage" | "dead"
  label: string
  count: number
  paths: string[]
}

function groupFriction(engagement: ProductEngagement): FrictionRow[] {
  const rows = new Map<string, FrictionRow>()
  const add = (type: FrictionRow["type"], target: { label: string; path: string; count: number }) => {
    const key = `${type}:${target.label}`
    const existing = rows.get(key)
    if (existing) {
      existing.count += target.count
      if (!existing.paths.includes(target.path)) existing.paths.push(target.path)
      return
    }
    rows.set(key, { key, type, label: target.label, count: target.count, paths: [target.path] })
  }

  engagement.topRageTargets.forEach((target) => add("rage", target))
  engagement.topDeadTargets.forEach((target) => add("dead", target))
  return [...rows.values()].sort((a, b) => b.count - a.count)
}

function EmptyTile({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-xl border border-dashed border-border/70 bg-muted/10 p-4 text-xs leading-5 text-muted-foreground">
      {children}
    </p>
  )
}

function IntentPill({ label, value, dot }: { label: string; value: number; dot: string }) {
  return (
    <div className="flex min-w-0 flex-col items-center gap-1 rounded-xl border border-border/70 bg-background/40 px-2 py-2">
      <span className="flex items-center gap-1.5">
        <span className={`size-1.5 rounded-full ${dot}`} aria-hidden />
        <span className="text-sm font-semibold tabular-nums">{value}</span>
      </span>
      <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted-foreground">{label}</span>
    </div>
  )
}

function IntentCard({ intent }: { intent: ProductIntent }) {
  const score = clampPercent(intent.averageScore)
  const band = intentBand(score)
  const hasSignal = score > 0 || intent.high + intent.medium + intent.low > 0
  const angle = Math.PI * (1 - score / 100)
  const markerX = 70 + 54 * Math.cos(angle)
  const markerY = 70 - 54 * Math.sin(angle)

  return (
    <SectionCard
      icon={Gauge}
      title="Intent"
      description="Average intent across scored sessions."
      className="flex h-full flex-col lg:col-span-4"
      bodyClassName="flex flex-1 flex-col"
    >
      {!hasSignal ? (
        <EmptyTile>No intent score was recorded in this window.</EmptyTile>
      ) : (
        <>
          <div className="relative mx-auto w-full max-w-[230px]">
            <svg
              viewBox="0 0 140 82"
              className="w-full"
              role="img"
              aria-label={`Average intent score ${score} out of 100. ${band.label}.`}
            >
              <defs>
                <linearGradient id="intent-scale" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="var(--color-rose-500)" stopOpacity="0.55" />
                  <stop offset="50%" stopColor="var(--color-amber-500)" stopOpacity="0.55" />
                  <stop offset="100%" stopColor="var(--color-emerald-500)" stopOpacity="0.55" />
                </linearGradient>
              </defs>
              <path d={GAUGE_ARC} fill="none" stroke="url(#intent-scale)" strokeWidth={10} strokeLinecap="round" opacity={0.35} />
              <path
                d={GAUGE_ARC}
                fill="none"
                stroke={band.stroke}
                strokeWidth={10}
                strokeLinecap="round"
                pathLength={100}
                strokeDasharray={`${score} 100`}
                className="transition-[stroke-dasharray] duration-200 ease-out"
                style={{ filter: `drop-shadow(0 0 5px color-mix(in oklab, ${band.stroke} 55%, transparent))` }}
              />
              <circle
                cx={markerX}
                cy={markerY}
                r={4.5}
                fill={band.stroke}
                stroke="var(--card)"
                strokeWidth={2}
                style={{ transition: "cx 300ms ease-out, cy 300ms ease-out" }}
              />
              <text x="14" y="80" textAnchor="middle" fontSize="7" fill="var(--muted-foreground)">
                0
              </text>
              <text x="126" y="80" textAnchor="middle" fontSize="7" fill="var(--muted-foreground)">
                100
              </text>
            </svg>
            <div className="pointer-events-none absolute inset-x-0 bottom-2 flex flex-col items-center">
              <span className="flex items-baseline gap-1">
                <span className="text-3xl font-semibold tabular-nums tracking-tight">{score}</span>
                <span className="text-[11px] text-muted-foreground">/ 100</span>
              </span>
              <span className={`mt-0.5 inline-flex items-center gap-1.5 text-[11px] font-medium ${band.text}`}>
                <span className="size-1.5 rounded-full bg-current" aria-hidden />
                {band.label}
              </span>
            </div>
          </div>
          <div className="mt-auto grid grid-cols-3 gap-2 pt-4">
            <IntentPill label="High" value={intent.high} dot="bg-emerald-500" />
            <IntentPill label="Medium" value={intent.medium} dot="bg-amber-500" />
            <IntentPill label="Low" value={intent.low} dot="bg-rose-500" />
          </div>
        </>
      )}
    </SectionCard>
  )
}

function ScrollCard({ scroll }: { scroll: ProductScrollStat }) {
  return (
    <SectionCard
      icon={ScrollText}
      title="Scroll by page"
      description="How far down each page people read."
      className="flex h-full flex-col lg:col-span-8"
      bodyClassName="flex flex-1 flex-col"
      actions={
        scroll.averageDepth !== undefined ? (
          <span className="rounded-full bg-muted px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
            {scroll.averageDepth}% site average
          </span>
        ) : undefined
      }
    >
      {scroll.byPage.length === 0 ? (
        <EmptyTile>No scroll depth was recorded in this window.</EmptyTile>
      ) : (
        <ul className="flex flex-col gap-2">
          {scroll.byPage.slice(0, 5).map((page) => {
            const depth = clampPercent(page.averageDepth)
            const tone = depthBarTone(depth)
            return (
              <li
                key={page.path}
                className="-mx-1.5 min-w-0 rounded-lg px-1.5 py-1 transition-colors duration-150 hover:bg-muted/40"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className="min-w-0 flex-1 truncate font-mono text-xs" title={page.path}>
                    {page.path}
                  </span>
                  <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10px] tabular-nums text-muted-foreground">
                    {page.samples} read{page.samples === 1 ? "" : "s"}
                  </span>
                  <span className={`shrink-0 text-xs font-semibold tabular-nums ${tone.text}`}>{depth}% avg</span>
                </div>
                <div
                  role="progressbar"
                  aria-valuenow={depth}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={`${page.path}: average scroll depth ${depth} percent`}
                  className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted"
                >
                  <div
                    className={`h-full rounded-full transition-[width] duration-200 ease-out ${tone.bar}`}
                    style={{ width: `${depth}%` }}
                  />
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {scroll.byPage.length > 0 ? (
        <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border/60 pt-3 text-[11px] text-muted-foreground">
          <span>{scroll.samples} scroll samples</span>
          {scroll.p50Depth !== undefined ? (
            <span>
              median <span className="font-medium tabular-nums text-foreground">{scroll.p50Depth}%</span>
            </span>
          ) : null}
          {scroll.p90Depth !== undefined ? (
            <span>
              90th percentile <span className="font-medium tabular-nums text-foreground">{scroll.p90Depth}%</span>
            </span>
          ) : null}
        </div>
      ) : null}
    </SectionCard>
  )
}

function FormsCard({ forms }: { forms: ProductFormStat[] }) {
  return (
    <SectionCard
      icon={FormInput}
      title="Forms"
      description="Started, submitted and dropped off."
      className="flex h-full flex-col lg:col-span-6"
      bodyClassName="flex flex-1 flex-col"
    >
      {forms.length === 0 ? (
        <EmptyTile>No form activity was recorded in this window.</EmptyTile>
      ) : (
        <div className="min-w-0 overflow-x-auto">
          <table className="w-full min-w-[360px] border-collapse text-xs">
            <thead>
              <tr className="border-b border-border/70 text-left text-muted-foreground">
                <th scope="col" className="py-1.5 pr-2 font-medium">
                  Form
                </th>
                <th scope="col" className="py-1.5 pr-2 text-right font-medium">
                  Start
                </th>
                <th scope="col" className="py-1.5 pr-2 text-right font-medium">
                  Sent
                </th>
                <th scope="col" className="py-1.5 pr-2 text-right font-medium">
                  Left
                </th>
                <th scope="col" className="py-1.5 text-right font-medium">
                  Done
                </th>
              </tr>
            </thead>
            <tbody>
              {forms.slice(0, 5).map((form) => {
                const done = clampPercent(form.completionRate * 100)
                const dropOff = form.started > 0 ? form.abandoned / form.started : 0
                const warning = form.abandoned > 0 && dropOff >= DROP_OFF_WARNING
                return (
                  <tr
                    key={form.id}
                    className="border-b border-border/50 transition-colors duration-150 last:border-0 hover:bg-muted/40"
                  >
                    <td className="max-w-[9rem] truncate py-2 pr-2 font-mono" title={form.id}>
                      {form.id}
                    </td>
                    <td className="py-2 pr-2 text-right tabular-nums">{form.started}</td>
                    <td className="py-2 pr-2 text-right tabular-nums">{form.submitted}</td>
                    <td className="py-2 pr-2 text-right tabular-nums">
                      {warning ? (
                        <span
                          className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-700 ring-1 ring-inset ring-amber-500/30 dark:text-amber-400"
                          title={`High drop-off: ${Math.round(dropOff * 100)}% of starts left`}
                        >
                          <AlertTriangle className="size-2.5" aria-hidden />
                          {form.abandoned}
                        </span>
                      ) : (
                        form.abandoned
                      )}
                    </td>
                    <td className="py-2 text-right">
                      <span className="inline-flex items-center gap-2">
                        <span className="tabular-nums">{done}%</span>
                        <span
                          role="progressbar"
                          aria-valuenow={done}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-label={`${form.id}: ${done} percent completed`}
                          className="hidden h-1 w-12 overflow-hidden rounded-full bg-muted sm:inline-block"
                        >
                          <span
                            className="block h-full rounded-full bg-gradient-to-r from-emerald-400 to-emerald-500 transition-[width] duration-200 ease-out"
                            style={{ width: `${done}%` }}
                          />
                        </span>
                      </span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </SectionCard>
  )
}

function FrictionCard({ engagement }: { engagement: ProductEngagement }) {
  const rows = useMemo(() => groupFriction(engagement), [engagement])
  const [copied, setCopied] = useState<string | null>(null)

  async function copy(row: FrictionRow) {
    try {
      await navigator.clipboard.writeText(row.label)
      setCopied(row.key)
      setTimeout(() => setCopied((current) => (current === row.key ? null : current)), 1500)
    } catch {
      toast.error("Could not copy — select the text and copy it manually.")
    }
  }

  return (
    <SectionCard
      icon={Flame}
      title="Friction"
      description="Rage and dead clicks, grouped by target."
      className="flex h-full flex-col lg:col-span-6"
      bodyClassName="flex flex-1 flex-col"
      actions={
        engagement.rageClicks + engagement.deadClicks > 0 ? (
          <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.14em]">
            <span className="text-rose-700 dark:text-rose-400">{engagement.rageClicks} rage</span>
            <span className="text-muted-foreground/50" aria-hidden>
              ·
            </span>
            <span className="text-amber-700 dark:text-amber-400">{engagement.deadClicks} dead</span>
          </div>
        ) : undefined
      }
    >
      {rows.length === 0 ? (
        <EmptyTile>No rage or dead clicks were recorded in this window.</EmptyTile>
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.slice(0, 6).map((row) => {
            const isRage = row.type === "rage"
            return (
              <li
                key={row.key}
                className="flex min-w-0 items-center gap-2 rounded-lg border border-border/60 bg-background/40 px-2 py-1.5 transition-colors duration-150 hover:border-border hover:bg-muted/30"
                title={row.paths.join(", ")}
              >
                <span
                  className={`inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.12em] ring-1 ring-inset ${
                    isRage
                      ? "bg-rose-500/10 text-rose-700 ring-rose-500/25 dark:text-rose-400"
                      : "bg-amber-500/10 text-amber-700 ring-amber-500/25 dark:text-amber-400"
                  }`}
                >
                  {isRage ? <Flame className="size-2.5" aria-hidden /> : <MousePointerBan className="size-2.5" aria-hidden />}
                  {row.type}
                </span>
                <button
                  type="button"
                  onClick={() => copy(row)}
                  aria-label={`Copy ${row.label}`}
                  className={`group flex min-w-0 flex-1 items-center gap-1.5 rounded-md border px-1.5 py-0.5 text-left transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${
                    copied === row.key
                      ? "border-emerald-500/40 bg-emerald-500/5"
                      : "border-border/70 bg-muted/40 hover:border-primary/40 hover:bg-primary/5"
                  }`}
                >
                  <code className="min-w-0 flex-1 truncate font-mono text-[11px]">{row.label}</code>
                  {copied === row.key ? (
                    <Check className="size-3 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
                  ) : (
                    <Copy
                      className="size-3 shrink-0 text-muted-foreground opacity-60 transition-opacity duration-150 group-hover:opacity-100"
                      aria-hidden
                    />
                  )}
                </button>
                <span className="shrink-0 rounded-full bg-foreground/5 px-2 py-0.5 text-[10px] font-semibold tabular-nums ring-1 ring-inset ring-border">
                  {row.count}
                </span>
              </li>
            )
          })}
        </ul>
      )}
      <span role="status" aria-live="polite" className="sr-only">
        {copied ? "Copied to clipboard" : ""}
      </span>
    </SectionCard>
  )
}

function HeatmapWireframe({
  cells,
  max,
  active,
}: {
  cells: ProductHeatmapCell[]
  max: number
  active: string | null
}) {
  return (
    <div className="relative h-[280px] w-full overflow-hidden rounded-xl border border-border/70 bg-card/50 lg:h-[320px]" aria-hidden>
      <div className="flex items-center gap-1 border-b border-border/60 bg-card/70 px-2 py-1.5">
        <span className="size-1.5 rounded-full bg-rose-400/70" />
        <span className="size-1.5 rounded-full bg-amber-400/70" />
        <span className="size-1.5 rounded-full bg-emerald-400/70" />
        <span className="ml-2 h-1.5 flex-1 rounded-full bg-muted" />
      </div>
      <div
        className="absolute inset-x-0 bottom-0 top-[26px]"
        style={{
          backgroundImage:
            "radial-gradient(circle, color-mix(in oklab, var(--border) 85%, transparent) 1px, transparent 1px)",
          backgroundSize: "16px 16px",
        }}
      >
        <div className="pointer-events-none absolute inset-0 p-4">
          <div className="h-2 w-1/3 rounded-full bg-foreground/[0.06]" />
          <div className="mt-2.5 h-1.5 w-2/3 rounded-full bg-foreground/[0.05]" />
          <div className="mt-1.5 h-1.5 w-1/2 rounded-full bg-foreground/[0.05]" />
          <div className="mt-4 h-7 w-24 rounded-lg bg-foreground/[0.06]" />
        </div>
        {cells.map((cell) => {
          const key = zoneKey(cell)
          const ratio = max > 0 ? cell.count / max : 0
          const size = Math.round(10 + ratio * 18)
          const isActive = active === key
          return (
            <span
              key={key}
              data-zone={key}
              className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full transition-[transform,opacity] duration-150 ease-out ${
                isActive ? "z-10 animate-pulse" : ""
              }`}
              style={{
                left: `${cell.xPct}%`,
                top: `${cell.yPct}%`,
                width: size,
                height: size,
                background:
                  "radial-gradient(circle, var(--primary) 0%, color-mix(in oklab, var(--primary) 55%, transparent) 55%, transparent 100%)",
                opacity: isActive ? 1 : active ? 0.3 : 0.45 + ratio * 0.45,
                boxShadow:
                  "0 0 0 1.5px var(--card), 0 0 12px 2px color-mix(in oklab, var(--primary) 45%, transparent)",
              }}
            >
              {isActive ? <span className="absolute inset-0 animate-ping rounded-full bg-primary/30" /> : null}
            </span>
          )
        })}
      </div>
    </div>
  )
}

function HeatmapCard({ heatmap }: { heatmap: ProductHeatmapCell[] }) {
  const selectId = useId()
  const [page, setPage] = useState("all")
  const [active, setActive] = useState<string | null>(null)

  const pages = useMemo(() => [...new Set(heatmap.map((cell) => cell.path))].sort(), [heatmap])
  const effectivePage = page !== "all" && pages.includes(page) ? page : "all"
  const cells = useMemo(
    () => (effectivePage === "all" ? heatmap : heatmap.filter((cell) => cell.path === effectivePage)),
    [heatmap, effectivePage],
  )
  const max = cells.reduce((top, cell) => Math.max(top, cell.count), 1)

  return (
    <SectionCard
      icon={Crosshair}
      title="Hottest click zones"
      description="Where people press, as a percentage across and down each page."
      className="flex h-full flex-col lg:col-span-12"
      bodyClassName="flex flex-1 flex-col"
      actions={
        heatmap.length > 0 ? (
          <div className="flex items-center gap-2">
            <span className="hidden font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground sm:inline">
              {cells.length} zone{cells.length === 1 ? "" : "s"}
            </span>
            <label htmlFor={selectId} className="sr-only">
              Filter click zones by page
            </label>
            <div className="relative">
              <ListFilter
                className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <select
                id={selectId}
                value={effectivePage}
                onChange={(event) => {
                  setPage(event.target.value)
                  setActive(null)
                }}
                className="h-8 max-w-[190px] appearance-none rounded-lg border border-border bg-background pl-7 pr-7 text-xs text-foreground outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="all">All pages</option>
                {pages.map((path) => (
                  <option key={path} value={path}>
                    {path}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
            </div>
          </div>
        ) : undefined
      }
    >
      {heatmap.length === 0 ? (
        <EmptyTile>No click positions were recorded in this window.</EmptyTile>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="flex min-w-0 flex-col">
            <HeatmapWireframe cells={cells} max={max} active={active} />
            <div className="mt-2 flex items-center justify-end gap-2 text-[10px] text-muted-foreground" aria-hidden>
              <span>fewer</span>
              <span className="h-1.5 w-20 rounded-full bg-gradient-to-r from-primary/15 via-primary/45 to-primary" />
              <span>more clicks</span>
            </div>
          </div>
          <div className="flex min-w-0 flex-col">
            <ul className="max-h-[320px] min-w-0 overflow-y-auto pr-1" onMouseLeave={() => setActive(null)}>
              {cells.map((cell) => {
                const key = zoneKey(cell)
                const isActive = active === key
                return (
                  <li key={key}>
                    <button
                      type="button"
                      onMouseEnter={() => setActive(key)}
                      onFocus={() => setActive(key)}
                      onBlur={() => setActive(null)}
                      aria-label={`${cell.path}, ${cell.xPct}% across and ${cell.yPct}% down, ${cell.count} click${
                        cell.count === 1 ? "" : "s"
                      }`}
                      className={`flex w-full min-w-0 items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${
                        isActive ? "bg-primary/10 ring-1 ring-inset ring-primary/20" : "hover:bg-muted/60"
                      }`}
                    >
                      <span
                        className="size-1.5 shrink-0 rounded-full bg-primary"
                        style={{ opacity: 0.35 + (max > 0 ? cell.count / max : 0) * 0.65 }}
                        aria-hidden
                      />
                      <span className="min-w-0 flex-1 truncate font-mono" title={cell.path}>
                        {cell.path}
                      </span>
                      <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-muted-foreground">
                        {cell.xPct}% / {cell.yPct}%
                      </span>
                      <span className="w-8 shrink-0 text-right font-medium tabular-nums">{cell.count}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
            <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2 text-[11px] text-muted-foreground">
              <span className="min-w-0 truncate font-mono">{effectivePage === "all" ? "All pages" : effectivePage}</span>
              <span className="shrink-0 tabular-nums">
                {cells.reduce((total, cell) => total + cell.count, 0)} clicks · {cells.length} zone
                {cells.length === 1 ? "" : "s"}
              </span>
            </div>
          </div>
        </div>
      )}
    </SectionCard>
  )
}

export function EngagementBento({
  scroll,
  forms,
  engagement,
  heatmap,
  intent,
}: {
  scroll: ProductScrollStat
  forms: ProductFormStat[]
  engagement: ProductEngagement
  heatmap: ProductHeatmapCell[]
  intent: ProductIntent
}) {
  return (
    <div className="grid gap-4 lg:grid-cols-12">
      <IntentCard intent={intent} />
      <ScrollCard scroll={scroll} />
      <FormsCard forms={forms} />
      <FrictionCard engagement={engagement} />
      <HeatmapCard heatmap={heatmap} />
    </div>
  )
}
