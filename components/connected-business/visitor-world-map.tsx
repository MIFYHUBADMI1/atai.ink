"use client"

import { geoCentroid } from "d3-geo"
import { Minus, Plus, RotateCcw } from "lucide-react"
import { useMemo, useRef, useState, type ComponentProps, type ReactNode } from "react"
import { ComposableMap, Geographies, Geography, Marker, Sphere, ZoomableGroup } from "react-simple-maps"
import worldAtlas from "world-atlas/countries-110m.json"

import { formatVisitorCount, formatVisitorShare, normalizeCountryId, type VisitorCountryRow } from "./visitor-geo"

const worldGeography = worldAtlas as unknown as ComponentProps<typeof Geographies>["geography"]

const MAP_WIDTH = 800
const MAP_HEIGHT = 400
const MIN_ZOOM = 1
const MAX_ZOOM = 4

interface HoverState {
  key: string
  name: string
  visitors: number
  share: number
  x: number
  y: number
}

interface TooltipTarget {
  key: string
  name: string
  visitors: number
  share: number
}

function featureNameOf(geography: { properties?: unknown }): string | undefined {
  const properties = geography.properties as { name?: string } | undefined
  return properties?.name
}

function centroidOf(geography: unknown): [number, number] | undefined {
  const centroid = geoCentroid(geography as Parameters<typeof geoCentroid>[0])
  if (!Number.isFinite(centroid[0]) || !Number.isFinite(centroid[1])) return undefined
  return centroid
}

/**
 * Choropleth world map for visitor countries. Shading is the visitor volume;
 * pins mark the same hotspots so small countries stay visible. The map is
 * presentation only — it reads the rows built by `buildVisitorCountryRows`.
 */
export function VisitorWorldMap({ rows }: { rows: VisitorCountryRow[] }) {
  const [hovered, setHovered] = useState<HoverState | null>(null)
  const [zoom, setZoom] = useState(MIN_ZOOM)
  const [center, setCenter] = useState<[number, number]>([0, 0])
  const containerRef = useRef<HTMLDivElement>(null)

  const maxVisitors = Math.max(1, ...rows.map((row) => row.visitors))
  const rowById = useMemo(() => {
    const map = new Map<string, VisitorCountryRow>()
    for (const row of rows) {
      if (row.numericId) map.set(row.numericId, row)
    }
    return map
  }, [rows])

  function showTooltip(target: TooltipTarget, event: { clientX: number; clientY: number }) {
    const rect = containerRef.current?.getBoundingClientRect()
    if (!rect) return
    const x = Math.min(Math.max(event.clientX - rect.left, 100), Math.max(100, rect.width - 100))
    const y = Math.max(event.clientY - rect.top, 84)
    setHovered({ ...target, x, y })
  }

  function hideTooltip(key: string) {
    setHovered((current) => (current?.key === key ? null : current))
  }

  function zoomIn() {
    setZoom(Math.min(MAX_ZOOM, Math.round((zoom + 0.5) * 10) / 10))
  }

  function zoomOut() {
    const next = Math.max(MIN_ZOOM, Math.round((zoom - 0.5) * 10) / 10)
    setZoom(next)
    if (next === MIN_ZOOM) setCenter([0, 0])
  }

  function resetView() {
    setZoom(MIN_ZOOM)
    setCenter([0, 0])
  }

  const isReset = zoom === MIN_ZOOM && center[0] === 0 && center[1] === 0

  return (
    <div ref={containerRef} className="relative w-full">
      <ComposableMap
        width={MAP_WIDTH}
        height={MAP_HEIGHT}
        projection="geoEqualEarth"
        projectionConfig={{ scale: 145 }}
        className="h-auto w-full"
        aria-label="World map of visitors by country"
      >
        <Sphere id="atai-visitor-map-sphere" fill="var(--muted)" fillOpacity={0.18} stroke="var(--border)" strokeWidth={0.5} />
        <ZoomableGroup
          center={center}
          zoom={zoom}
          minZoom={MIN_ZOOM}
          maxZoom={MAX_ZOOM}
          filterZoomEvent={(event) => event.type === "mousedown" || event.type === "mousemove" || event.type === "mouseup"}
          onMoveEnd={({ coordinates, zoom: nextZoom }) => {
            if (coordinates) setCenter(coordinates)
            if (nextZoom !== undefined) setZoom(nextZoom)
          }}
        >
          <Geographies geography={worldGeography}>
            {({ geographies }) => {
              const centroids = new Map<string, [number, number]>()
              for (const geography of geographies) {
                const id = normalizeCountryId(geography.id)
                if (!id || !rowById.has(id)) continue
                const centroid = centroidOf(geography)
                if (centroid) centroids.set(id, centroid)
              }

              return (
                <>
                  {geographies.map((geography) => {
                    const featureId = normalizeCountryId(geography.id)
                    const row = featureId ? rowById.get(featureId) : undefined
                    const featureName = featureNameOf(geography)
                    const key = featureId ? `id:${featureId}` : `name:${featureName ?? "unknown"}`
                    const isHovered = hovered?.key === key
                    const ratio = row ? row.visitors / maxVisitors : 0
                    const fillOpacity = row ? (isHovered ? 0.95 : 0.24 + 0.7 * ratio) : isHovered ? 0.62 : 0.42

                    return (
                      <Geography
                        key={key}
                        geography={geography}
                        fill={row ? "var(--primary)" : "var(--muted)"}
                        fillOpacity={fillOpacity}
                        stroke={isHovered ? "var(--foreground)" : "var(--border)"}
                        strokeWidth={isHovered ? 0.9 : 0.4}
                        strokeLinejoin="round"
                        style={{ outline: "none", cursor: "pointer", transition: "fill-opacity 120ms ease" }}
                        onMouseEnter={(event) =>
                          showTooltip(
                            {
                              key,
                              name: row?.name ?? featureName ?? "Unknown country",
                              visitors: row?.visitors ?? 0,
                              share: row?.share ?? 0,
                            },
                            event,
                          )
                        }
                        onMouseLeave={() => hideTooltip(key)}
                      />
                    )
                  })}

                  {rows.map((row) => {
                    if (!row.numericId) return null
                    const centroid = centroids.get(row.numericId)
                    if (!centroid) return null

                    const key = `id:${row.numericId}`
                    const isHovered = hovered?.key === key
                    const ratio = row.visitors / maxVisitors
                    const dot = 2.6 + 3.2 * Math.sqrt(ratio)
                    const halo = dot * 2.4

                    return (
                      <Marker key={`marker-${row.code}`} coordinates={centroid}>
                        <g
                          style={{ cursor: "pointer" }}
                          onMouseEnter={(event) =>
                            showTooltip(
                              { key, name: row.name, visitors: row.visitors, share: row.share },
                              event,
                            )
                          }
                          onMouseLeave={() => hideTooltip(key)}
                        >
                          <circle r={halo} fill="var(--primary)" fillOpacity={isHovered ? 0.3 : 0.16} />
                          <circle
                            r={dot}
                            fill="var(--primary)"
                            fillOpacity={isHovered ? 1 : 0.85}
                            stroke="var(--background)"
                            strokeWidth={1.1}
                          />
                        </g>
                      </Marker>
                    )
                  })}
                </>
              )
            }}
          </Geographies>
        </ZoomableGroup>
      </ComposableMap>

      <div className="absolute right-2 top-2 z-10 flex flex-col gap-1">
        <MapControl label="Zoom in" onClick={zoomIn} disabled={zoom >= MAX_ZOOM}>
          <Plus className="size-3.5" />
        </MapControl>
        <MapControl label="Zoom out" onClick={zoomOut} disabled={zoom <= MIN_ZOOM}>
          <Minus className="size-3.5" />
        </MapControl>
        <MapControl label="Reset map" onClick={resetView} disabled={isReset}>
          <RotateCcw className="size-3.5" />
        </MapControl>
      </div>

      {hovered ? (
        <div
          role="tooltip"
          className="pointer-events-none absolute z-20 w-44 rounded-xl border border-border bg-card/95 p-3 text-xs shadow-xl backdrop-blur"
          style={{ left: hovered.x, top: hovered.y, transform: "translate(-50%, calc(-100% - 10px))" }}
        >
          <p className="break-words font-medium text-foreground">{hovered.name}</p>
          <dl className="mt-1.5 space-y-1 text-muted-foreground">
            <div className="flex items-center justify-between gap-3">
              <dt>Visitors</dt>
              <dd className="font-medium tabular-nums text-foreground">{formatVisitorCount(hovered.visitors)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt>Share</dt>
              <dd className="font-medium tabular-nums text-foreground">{formatVisitorShare(hovered.share)}%</dd>
            </div>
          </dl>
        </div>
      ) : null}

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-1 text-[10px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span>Fewer</span>
          <span className="h-1.5 w-20 rounded-full bg-gradient-to-r from-primary/20 to-primary" aria-hidden />
          <span>More visitors</span>
        </span>
        <span>Drag to pan · use the controls to zoom</span>
      </div>
    </div>
  )
}

function MapControl({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string
  onClick: () => void
  disabled?: boolean
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className="grid size-7 place-items-center rounded-lg border border-border bg-card/95 text-muted-foreground shadow-sm backdrop-blur transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-40"
    >
      {children}
    </button>
  )
}
