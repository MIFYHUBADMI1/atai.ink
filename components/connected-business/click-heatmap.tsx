"use client"

import { useEffect, useRef, useState, type CSSProperties, type FocusEvent, type MouseEvent } from "react"
import { AppWindow, Crosshair, Flame, Loader2, Monitor, Smartphone } from "lucide-react"

import type { ProductHeatmapCell } from "@/lib/analytics/product/summary"
import { cn } from "@/lib/utils"

import {
  formatZoneCoordinate,
  groupClickZones,
  previewBlocker,
  previewLabel,
  previewScale,
  previewUrl,
  VIEWPORTS,
  zoneIntensity,
  zoneKey,
  zoneShare,
  zoneSize,
  type ClickViewport,
  type ClickZonePage,
} from "./click-zone-view"

const HEAT_GRADIENT =
  "radial-gradient(circle, rgba(255,58,58,0.95) 0%, rgba(255,108,38,0.82) 22%, rgba(255,196,0,0.55) 45%, rgba(74,222,128,0.28) 68%, rgba(74,222,128,0) 82%)"

interface TooltipState {
  title: string
  coordinates: string
  detail: string
  x: number
  y: number
}

type FrameState = "idle" | "loading" | "ready" | "failed"

/**
 * Click zones drawn over the real page. The read model already produced the
 * page, position and count of every click; this component only decides how the
 * page is shown and where the heat lands on it.
 */
export function ClickHeatmap({
  heatmap,
  siteUrl,
}: {
  heatmap: ProductHeatmapCell[]
  /** The founder's own origin. Recorded paths belong to that site, not to this workspace. */
  siteUrl?: string | null
}) {
  const pages = groupClickZones(heatmap)
  const [selectedPath, setSelectedPath] = useState<string | null>(null)
  const [viewport, setViewport] = useState<ClickViewport>("desktop")
  const [opacity, setOpacity] = useState(85)
  const [frameState, setFrameState] = useState<FrameState>("idle")
  const [tooltip, setTooltip] = useState<TooltipState | null>(null)
  // The live page is loaded on request: a preview visit must be a deliberate
  // act, and the collector ignores it (see the snippet's preview guard).
  const [showLive, setShowLive] = useState(false)

  const active: ClickZonePage | undefined = pages.find((page) => page.path === selectedPath) ?? pages[0]
  const external = Boolean(siteUrl)
  const blocker = active ? previewBlocker(active.path, { siteUrl }) : null
  const previewable = Boolean(active) && blocker === null
  const size = VIEWPORTS[viewport]

  const frameRef = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  const maxHeight = viewport === "mobile" ? 620 : 760

  useEffect(() => {
    const element = frameRef.current
    if (!element) return
    const update = () => setScale(previewScale(element.clientWidth, size, maxHeight))
    update()
    const observer = new ResizeObserver(update)
    observer.observe(element)
    return () => observer.disconnect()
  }, [size, maxHeight])

  useEffect(() => {
    if (!previewable || !showLive) return
    setFrameState("loading")
    const timer = window.setTimeout(() => {
      setFrameState((state) => (state === "loading" ? "failed" : state))
    }, 8000)
    return () => window.clearTimeout(timer)
  }, [previewable, showLive, selectedPath, viewport])

  // A frame that failed falls back to the wireframe, and the button offers
  // another try rather than pretending the live page is still showing.
  useEffect(() => {
    if (frameState === "failed" && showLive) setShowLive(false)
  }, [frameState, showLive])

  if (!active) return null

  const max = Math.max(1, ...active.cells.map((cell) => cell.count))
  const total = active.total
  const live = previewable && showLive && frameState !== "failed"
  const frameSrc = previewUrl(active.path, siteUrl, { preview: true })

  function selectPage(path: string) {
    setSelectedPath(path)
    setTooltip(null)
  }

  function showTooltip(
    event: MouseEvent<HTMLElement> | FocusEvent<HTMLElement>,
    cell: ProductHeatmapCell,
  ) {
    const rect = event.currentTarget.getBoundingClientRect()
    const half = 120
    setTooltip({
      title: active!.path,
      coordinates: formatZoneCoordinate(cell),
      detail: `${cell.count} click${cell.count === 1 ? "" : "s"} · ${zoneShare(cell.count, total)}% of page clicks`,
      x: Math.min(Math.max(rect.left + rect.width / 2, half), Math.max(half, window.innerWidth - half)),
      y: rect.top,
    })
  }

  return (
    <div className="grid min-w-0 gap-4 lg:grid-cols-[216px_minmax(0,1fr)]">
      <PageSelector pages={pages} selected={active.path} onSelect={selectPage} />

      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            role="group"
            aria-label="Preview viewport"
            className="inline-flex rounded-full border border-border/80 bg-muted/50 p-0.5"
          >
            {(["desktop", "mobile"] as const).map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={viewport === option}
                onClick={() => setViewport(option)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  viewport === option
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {option === "desktop" ? <Monitor className="size-3" aria-hidden /> : <Smartphone className="size-3" aria-hidden />}
                {VIEWPORTS[option].label}
              </button>
            ))}
          </div>

          {previewable ? (
            <button
              type="button"
              onClick={() => setShowLive((current) => !current)}
              aria-pressed={showLive}
              className="rounded-full border border-border/80 px-2.5 py-1 text-[11px] text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {showLive ? "Show wireframe" : "Load live page"}
            </button>
          ) : null}

          <label className="flex items-center gap-2 text-[11px] text-muted-foreground">
            <span className="whitespace-nowrap">Heatmap opacity</span>
            <input
              type="range"
              min={20}
              max={100}
              step={5}
              value={opacity}
              onChange={(event) => setOpacity(Number(event.target.value))}
              aria-label="Heatmap opacity"
              className="h-1 w-24 accent-rose-500"
            />
            <span className="w-8 text-right tabular-nums">{opacity}%</span>
          </label>
        </div>

        <div className="overflow-hidden rounded-xl border border-border/70 bg-card/60">
          <div className="flex items-center gap-2 border-b border-border/60 bg-card/80 px-2.5 py-1.5">
            <span className="size-1.5 rounded-full bg-rose-400/70" aria-hidden />
            <span className="size-1.5 rounded-full bg-amber-400/70" aria-hidden />
            <span className="size-1.5 rounded-full bg-emerald-400/70" aria-hidden />
            <span className="ml-1 flex min-w-0 flex-1 items-center gap-1.5 rounded-md bg-background/70 px-2 py-0.5">
              <AppWindow className="size-3 shrink-0 text-muted-foreground" aria-hidden />
              <span className="truncate font-mono text-[10px] text-muted-foreground">
                {previewLabel(active.path, siteUrl)}
              </span>
            </span>
            <span className="shrink-0 font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
              {size.width}×{size.height}
            </span>
          </div>

          <div ref={frameRef} className="flex w-full justify-center">
            <div
              className="relative overflow-hidden bg-background"
              style={{ width: Math.round(size.width * scale), height: Math.round(size.height * scale) }}
            >
              {live ? (
                <div
                  className="absolute left-0 top-0"
                  style={{
                    width: size.width,
                    height: size.height,
                    transform: `scale(${scale})`,
                    transformOrigin: "top left",
                  }}
                >
                  <iframe
                    key={`${frameSrc}-${viewport}`}
                    src={frameSrc}
                    title={`Live preview of ${active.path}`}
                    loading="lazy"
                    tabIndex={-1}
                    aria-hidden
                    className="pointer-events-none absolute inset-0 h-full w-full border-0 bg-white"
                    onLoad={(event) => {
                      try {
                        const doc = event.currentTarget.contentDocument
                        const title = doc?.title ?? ""
                        const body = doc?.body?.innerText?.slice(0, 400) ?? ""
                        if (/404|not found/i.test(title) || /error code: 404|page not found/i.test(body)) {
                          setFrameState("failed")
                          return
                        }
                      } catch {
                        // Another origin: the frame rendered, we simply cannot inspect it.
                      }
                      setFrameState("ready")
                    }}
                    onError={() => setFrameState("failed")}
                  />

                  <div
                    className="pointer-events-none absolute inset-0 z-10"
                    style={{ opacity: opacity / 100 } as CSSProperties}
                  >
                    {active.cells.map((cell) => (
                      <HeatSpot
                        key={zoneKey(cell)}
                        cell={cell}
                        max={max}
                        total={total}
                        onShow={showTooltip}
                        onHide={() => setTooltip(null)}
                      />
                    ))}
                  </div>

                  {frameState === "loading" ? (
                    <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex justify-center p-4">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card/95 px-2.5 py-1 text-[10px] text-muted-foreground shadow-sm">
                        <Loader2 className="size-3 animate-spin" aria-hidden />
                        Loading {active.path}
                      </span>
                    </div>
                  ) : null}
                </div>
              ) : (
                <PageWireframe
                  page={active}
                  blocker={blocker}
                  failed={frameState === "failed"}
                  max={max}
                  total={total}
                  opacity={opacity}
                  onShow={showTooltip}
                  onHide={() => setTooltip(null)}
                />
              )}

              {previewable && !live ? (
                <button
                  type="button"
                  onClick={() => setShowLive(true)}
                  className="absolute right-3 top-3 z-20 inline-flex items-center gap-1.5 rounded-full border border-border bg-card/95 px-2.5 py-1.5 text-[11px] font-medium text-foreground shadow-sm transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <AppWindow className="size-3" aria-hidden />
                  {frameState === "failed" ? "Try live page" : "Load live page"}
                </button>
              ) : null}
            </div>
          </div>
        </div>

        {external && live ? (
          <p className="text-[10px] leading-4 text-muted-foreground">
            This page is loaded from {previewLabel("/", siteUrl).replace(/\/$/, "")}. Some sites refuse to be embedded —
            if it stays blank, switch to the wireframe.
          </p>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span>Fewer</span>
            <span className="h-1.5 w-24 rounded-full" style={{ background: HEAT_GRADIENT }} aria-hidden />
            <span>More clicks</span>
          </span>
          <span className="tabular-nums">
            {total} click{total === 1 ? "" : "s"} · {active.cells.length} zone
            {active.cells.length === 1 ? "" : "s"}
          </span>
        </div>
      </div>

      {tooltip ? (
        <div
          role="tooltip"
          className="pointer-events-none fixed z-50 w-56 rounded-xl border border-border bg-card/95 p-3 text-xs shadow-xl backdrop-blur"
          style={{ left: tooltip.x, top: tooltip.y, transform: "translate(-50%, calc(-100% - 10px))" }}
        >
          <p className="truncate font-mono text-[10px] text-muted-foreground">{tooltip.title}</p>
          <p className="mt-0.5 font-medium text-foreground">{tooltip.coordinates}</p>
          <p className="mt-1 text-[11px] text-foreground/90">{tooltip.detail}</p>
        </div>
      ) : null}
    </div>
  )
}

function PageSelector({
  pages,
  selected,
  onSelect,
}: {
  pages: ClickZonePage[]
  selected: string
  onSelect: (path: string) => void
}) {
  return (
    <div className="min-w-0">
      <p className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Pages</p>
      <ul className="flex gap-1.5 overflow-x-auto pb-1 lg:max-h-[420px] lg:flex-col lg:overflow-y-auto lg:overflow-x-hidden lg:pr-1">
        {pages.map((page) => {
          const isSelected = page.path === selected
          return (
            <li key={page.path} className="min-w-0 shrink-0 lg:shrink">
              <button
                type="button"
                onClick={() => onSelect(page.path)}
                aria-pressed={isSelected}
                title={page.path}
                className={cn(
                  "flex w-full min-w-[132px] items-center gap-2 rounded-lg border px-2 py-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:min-w-0",
                  isSelected
                    ? "border-primary/30 bg-primary/10 text-foreground"
                    : "border-transparent text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                )}
              >
                <Flame
                  className={cn("size-3 shrink-0", isSelected ? "text-rose-500" : "text-muted-foreground/60")}
                  aria-hidden
                />
                <span className="min-w-0 flex-1 truncate font-mono text-[11px]">{page.path}</span>
                <span className="shrink-0 rounded bg-background/70 px-1.5 text-[10px] tabular-nums">{page.total}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function HeatSpot({
  cell,
  max,
  total,
  onShow,
  onHide,
}: {
  cell: ProductHeatmapCell
  max: number
  total: number
  onShow: (event: MouseEvent<HTMLElement> | FocusEvent<HTMLElement>, cell: ProductHeatmapCell) => void
  onHide: () => void
}) {
  const intensity = zoneIntensity(cell.count, max)
  const size = zoneSize(intensity)
  return (
    <div
      className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
      style={{ left: `${cell.xPct}%`, top: `${cell.yPct}%` }}
    >
      <span
        data-zone={zoneKey(cell)}
        tabIndex={0}
        aria-label={`${cell.path}, ${formatZoneCoordinate(cell)}, ${cell.count} click${
          cell.count === 1 ? "" : "s"
        }, ${zoneShare(cell.count, total)}% of page clicks`}
        onMouseEnter={(event) => onShow(event, cell)}
        onFocus={(event) => onShow(event, cell)}
        onMouseLeave={onHide}
        onBlur={onHide}
        className="pointer-events-auto block cursor-crosshair rounded-full transition-transform duration-150 hover:scale-[1.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
        style={{ width: size, height: size, background: HEAT_GRADIENT, opacity: 0.5 + intensity * 0.5 }}
      />
      <span
        className="pointer-events-none absolute left-1/2 top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/90 bg-rose-500 shadow-[0_0_10px_2px_rgba(244,63,94,0.55)]"
        aria-hidden
      />
    </div>
  )
}

function PageWireframe({
  page,
  blocker,
  failed,
  max,
  total,
  opacity,
  onShow,
  onHide,
}: {
  page: ClickZonePage
  blocker: "dynamic" | "origin" | null
  failed?: boolean
  max: number
  total: number
  opacity: number
  onShow: (event: MouseEvent<HTMLElement> | FocusEvent<HTMLElement>, cell: ProductHeatmapCell) => void
  onHide: () => void
}) {
  const reason =
    blocker === "dynamic"
      ? "This route has a parameter, so there is no single page to load. The heatmap is drawn on a wireframe."
      : blocker === "origin"
        ? "We do not know which site these pages belong to yet. Prove your domain and this preview will load it."
        : failed
          ? "The page could not be loaded. The heatmap is drawn on a wireframe."
          : "Load the live page to see your real layout. Preview visits are not counted."

  return (
    <div className="absolute inset-0">
      <div
        className="absolute inset-0 opacity-60"
        style={{
          backgroundImage:
            "radial-gradient(circle, color-mix(in oklab, var(--border) 85%, transparent) 1px, transparent 1px)",
          backgroundSize: "16px 16px",
        }}
        aria-hidden
      />
      <div className="absolute inset-0 p-[6%]">
        <div className="mx-auto flex h-full max-w-[720px] flex-col gap-3">
          <div className="flex items-center gap-2">
            <span className="size-5 rounded-md bg-foreground/10" />
            <span className="h-2 w-16 rounded-full bg-foreground/10" />
            <span className="ml-auto h-2 w-10 rounded-full bg-foreground/[0.07]" />
          </div>
          <div className="mt-[6%] h-3 w-2/3 rounded-full bg-foreground/10" />
          <div className="h-2 w-1/2 rounded-full bg-foreground/[0.07]" />
          <div className="mt-2 flex gap-2">
            <span className="h-6 w-24 rounded-lg bg-primary/20" />
            <span className="h-6 w-20 rounded-lg bg-foreground/[0.07]" />
          </div>
          <div className="mt-[4%] grid flex-1 grid-cols-3 gap-2">
            <span className="rounded-lg border border-border/60 bg-foreground/[0.04]" />
            <span className="rounded-lg border border-border/60 bg-foreground/[0.04]" />
            <span className="rounded-lg border border-border/60 bg-foreground/[0.04]" />
          </div>
        </div>
      </div>

      <div className="absolute inset-x-0 top-3 z-10 flex justify-center">
        <span className="inline-flex max-w-[90%] items-center gap-1.5 rounded-full border border-border bg-card/95 px-2.5 py-1 font-mono text-[10px] text-muted-foreground shadow-sm">
          <Crosshair className="size-3 shrink-0" aria-hidden />
          <span className="truncate">{page.path}</span>
          <span className="shrink-0 rounded bg-muted px-1 text-[9px] uppercase tracking-wide">wireframe</span>
        </span>
      </div>

      <div
        className="pointer-events-none absolute inset-0 z-10"
        style={{ opacity: opacity / 100 } as CSSProperties}
      >
        {page.cells.map((cell) => (
          <HeatSpot
            key={zoneKey(cell)}
            cell={cell}
            max={max}
            total={total}
            onShow={onShow}
            onHide={onHide}
          />
        ))}
      </div>

      <p className="absolute inset-x-3 bottom-2 z-10 mx-auto max-w-[92%] text-center text-[10px] leading-4 text-muted-foreground">
        {reason}
      </p>
    </div>
  )
}
