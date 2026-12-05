"use client"

import { geoCentroid, geoEquirectangular, geoGraticule10, geoInterpolate, geoOrthographic, geoPath } from "d3-geo"
import { Minus, Plus, RotateCcw } from "lucide-react"
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react"
import { feature } from "topojson-client"
import worldAtlas from "world-atlas/countries-110m.json"

import { cn } from "@/lib/utils"

import {
  arcLift,
  arcStrength,
  clampLatitude,
  clampSpin,
  clampZoom,
  IDLE_DEGREES_PER_SECOND,
  inertiaStep,
  isFrontFacing,
  MAX_ZOOM,
  MIN_ZOOM,
  nearestMarker,
  pulseOpacity,
  pulseProgress,
  pulseRadius,
  spikeHeight,
  wrapLongitude,
  type ProjectedMarker,
} from "./globe-physics"
import { formatVisitorCount, formatVisitorShare, normalizeCountryId, type VisitorCountryRow } from "./visitor-geo"

interface WorldFeature {
  id?: string | number
  properties?: { name?: string } | null
  geometry: unknown
}

const topology = worldAtlas as unknown as { objects: { countries: unknown } }
const world = feature(topology as never, topology.objects.countries as never) as unknown as {
  features: WorldFeature[]
}
const worldFeatures: WorldFeature[] = world.features

const featureById = new Map<string, WorldFeature>()
const centroidById = new Map<string, [number, number]>()
for (const item of worldFeatures) {
  const id = normalizeCountryId(item.id)
  if (!id) continue
  featureById.set(id, item)
  const centroid = geoCentroid(item as unknown as Parameters<typeof geoCentroid>[0])
  if (Number.isFinite(centroid[0]) && Number.isFinite(centroid[1])) centroidById.set(id, centroid)
}

const TAU = Math.PI * 2

/**
 * The globe is a lit surface, not a flat map with pins on it. The land is a dot
 * matrix, traffic countries glow in solid cyan, spikes stand up from the
 * surface, and the whole sphere is draggable with weight: momentum, damping and
 * a slow idle spin. Everything is drawn on a canvas so rotation stays smooth.
 */
const GLOBE = {
  land: "#16283d",
  border: "rgba(120,170,220,0.34)",
  dot: "rgba(158,203,255,0.42)",
  accent: "#22d3ee",
  accentHot: "#e0f2fe",
} as const

function visitorFill(ratio: number): string {
  const clamped = Math.max(0, Math.min(1, ratio))
  const lightness = Math.round(24 + 48 * Math.pow(clamped, 0.65))
  return `hsl(188 85% ${lightness}%)`
}

interface TooltipState {
  code: string
  name: string
  visitors: number
  share: number
  x: number
  y: number
}

interface Marker extends ProjectedMarker {
  tipY: number
  name: string
  visitors: number
  share: number
}

export type VisitorMapView = "globe" | "flat"

export function VisitorWorldMap({
  rows,
  activeCode,
  selectedCode,
  onHover,
  onSelect,
  view = "globe",
  heightClassName = "h-[300px] sm:h-[360px] lg:h-[420px]",
}: {
  rows: VisitorCountryRow[]
  activeCode?: string | null
  selectedCode?: string | null
  onHover?: (code: string | null) => void
  onSelect?: (code: string) => void
  /** "flat" shows every market at once; "globe" is the default draggable sphere. */
  view?: VisitorMapView
  /** A shorter map for summary surfaces; the full analytics page keeps the default. */
  heightClassName?: string
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [tooltip, setTooltip] = useState<TooltipState | null>(null)
  const [dragging, setDragging] = useState(false)
  const [zoom, setZoom] = useState(MIN_ZOOM)

  const rowsRef = useRef(rows)
  const viewRef = useRef<VisitorMapView>(view)
  const activeRef = useRef<string | null>(null)
  const selectedRef = useRef<string | null>(null)
  const zoomRef = useRef(MIN_ZOOM)
  const hoverRef = useRef(false)
  const hoverCodeRef = useRef<string | null>(null)
  const markersRef = useRef<Marker[]>([])
  const rotationRef = useRef({ lambda: -12, phi: 14 })
  const velocityRef = useRef({ lambda: 0, phi: 0 })
  const dragRef = useRef({ active: false, pointerId: -1, x: 0, y: 0, last: 0, moved: 0 })
  const lastActiveRef = useRef(0)
  const visibleRef = useRef(true)
  const reducedRef = useRef(false)
  const sizeRef = useRef({ width: 0, height: 0 })
  const onHoverRef = useRef(onHover)
  const onSelectRef = useRef(onSelect)

  useEffect(() => {
    rowsRef.current = rows
  }, [rows])
  useEffect(() => {
    viewRef.current = view
    dragRef.current.active = false
    velocityRef.current = { lambda: 0, phi: 0 }
    hoverCodeRef.current = null
    setDragging(false)
    setTooltip(null)
  }, [view])
  useEffect(() => {
    activeRef.current = activeCode ?? null
  }, [activeCode])
  useEffect(() => {
    selectedRef.current = selectedCode ?? null
  }, [selectedCode])
  useEffect(() => {
    onHoverRef.current = onHover
    onSelectRef.current = onSelect
  }, [onHover, onSelect])

  const changeZoom = useCallback((next: number) => {
    const value = clampZoom(next)
    zoomRef.current = value
    setZoom(value)
  }, [])

  const resetView = useCallback(() => {
    rotationRef.current = { lambda: -12, phi: 14 }
    velocityRef.current = { lambda: 0, phi: 0 }
    changeZoom(MIN_ZOOM)
  }, [changeZoom])

  useEffect(() => {
    const canvas = canvasRef.current
    const container = containerRef.current
    if (!canvas || !container) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    const media = window.matchMedia("(prefers-reduced-motion: reduce)")
    reducedRef.current = media.matches
    const onMediaChange = () => {
      reducedRef.current = media.matches
    }
    media.addEventListener("change", onMediaChange)

    const globeProjection = geoOrthographic().clipAngle(90).precision(0.4)
    const flatProjection = geoEquirectangular().precision(0.4)
    const globePath = geoPath(globeProjection, ctx)
    const flatPath = geoPath(flatProjection, ctx)
    const graticule = geoGraticule10()

    const dotCanvas = document.createElement("canvas")
    dotCanvas.width = 6
    dotCanvas.height = 6
    const dotCtx = dotCanvas.getContext("2d")
    if (dotCtx) {
      dotCtx.fillStyle = GLOBE.dot
      dotCtx.beginPath()
      dotCtx.arc(3, 3, 1.15, 0, TAU)
      dotCtx.fill()
    }
    const dotPattern = ctx.createPattern(dotCanvas, "repeat")

    const resize = () => {
      const rect = container.getBoundingClientRect()
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      sizeRef.current = { width: Math.max(1, rect.width), height: Math.max(1, rect.height) }
      canvas.width = Math.round(rect.width * dpr)
      canvas.height = Math.round(rect.height * dpr)
      canvas.style.width = `${rect.width}px`
      canvas.style.height = `${rect.height}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(container)

    const visibility = new IntersectionObserver(
      (entries) => {
        visibleRef.current = entries[0]?.isIntersecting ?? true
      },
      { threshold: 0.05 },
    )
    visibility.observe(container)

    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey) return
      event.preventDefault()
      changeZoom(zoomRef.current * (event.deltaY > 0 ? 0.92 : 1.08))
    }
    canvas.addEventListener("wheel", onWheel, { passive: false })

    const draw = (now: number) => {
      const { width, height } = sizeRef.current
      if (width < 2 || height < 2) return
      ctx.clearRect(0, 0, width, height)

      const isFlat = viewRef.current === "flat"
      const cx = width / 2
      const cy = height / 2
      const radius = Math.max(40, Math.min(width, height) / 2 - 24)
      const zoomLevel = zoomRef.current
      const rotation = rotationRef.current
      const projection = isFlat ? flatProjection : globeProjection
      const path = isFlat ? flatPath : globePath
      const flatScale = isFlat
        ? Math.max(1, Math.min((width - 32) / (Math.PI * 2), (height - 32) / Math.PI) * zoomLevel)
        : 0

      if (isFlat) {
        // Keep the starfield faintly visible behind the flat map; the container
        // already supplies the night background.
        ctx.fillStyle = "rgba(5,12,23,0.55)"
        ctx.fillRect(0, 0, width, height)
        flatProjection.translate([cx, cy]).scale(flatScale)
      } else {
        globeProjection
          .translate([cx, cy])
          .scale(radius * zoomLevel)
          .rotate([rotation.lambda, rotation.phi, 0])

        const halo = ctx.createRadialGradient(cx, cy, radius * 0.86, cx, cy, radius * 1.22)
        halo.addColorStop(0, "rgba(34,211,238,0.30)")
        halo.addColorStop(0.45, "rgba(34,211,238,0.10)")
        halo.addColorStop(1, "rgba(34,211,238,0)")
        ctx.fillStyle = halo
        ctx.beginPath()
        ctx.arc(cx, cy, radius * 1.22, 0, TAU)
        ctx.fill()

        const ocean = ctx.createRadialGradient(cx - radius * 0.35, cy - radius * 0.42, radius * 0.05, cx, cy, radius)
        ocean.addColorStop(0, "#123a52")
        ocean.addColorStop(0.5, "#0a2033")
        ocean.addColorStop(1, "#040b16")
        ctx.beginPath()
        ctx.arc(cx, cy, radius, 0, TAU)
        ctx.fillStyle = ocean
        ctx.fill()
      }

      ctx.beginPath()
      path(graticule)
      ctx.strokeStyle = "rgba(56,189,248,0.14)"
      ctx.lineWidth = 0.6
      ctx.stroke()

      const rowsNow = rowsRef.current
      const rowById = new Map<string, VisitorCountryRow>()
      for (const row of rowsNow) if (row.numericId) rowById.set(row.numericId, row)
      const maxVisitors = Math.max(1, ...rowsNow.map((row) => row.visitors))
      const active = hoverCodeRef.current ?? activeRef.current ?? selectedRef.current
      const activeRow = active ? rowsNow.find((row) => row.code === active) : undefined

      ctx.beginPath()
      for (const item of worldFeatures) path(item as unknown as Parameters<typeof path>[0])
      ctx.fillStyle = GLOBE.land
      ctx.fill()

      if (dotPattern) {
        ctx.save()
        ctx.beginPath()
        for (const item of worldFeatures) {
          const id = normalizeCountryId(item.id)
          if (id && rowById.has(id)) continue
          path(item as unknown as Parameters<typeof path>[0])
        }
        ctx.clip()
        ctx.fillStyle = dotPattern
        ctx.fillRect(0, 0, width, height)
        ctx.restore()
      }

      ctx.beginPath()
      for (const item of worldFeatures) path(item as unknown as Parameters<typeof path>[0])
      ctx.strokeStyle = GLOBE.border
      ctx.lineWidth = 0.45
      ctx.stroke()

      for (const row of rowsNow) {
        if (!row.numericId) continue
        const item = featureById.get(row.numericId)
        if (!item) continue
        ctx.beginPath()
        path(item as unknown as Parameters<typeof path>[0])
        ctx.fillStyle = visitorFill(row.visitors / maxVisitors)
        ctx.fill()
        ctx.strokeStyle = "rgba(207,250,254,0.35)"
        ctx.lineWidth = 0.5
        ctx.stroke()
      }

      if (activeRow?.numericId) {
        const item = featureById.get(activeRow.numericId)
        if (item) {
          ctx.save()
          ctx.beginPath()
          path(item as unknown as Parameters<typeof path>[0])
          ctx.fillStyle = "rgba(165,243,252,0.55)"
          ctx.shadowColor = GLOBE.accent
          ctx.shadowBlur = 16
          ctx.fill()
          ctx.shadowBlur = 0
          ctx.strokeStyle = GLOBE.accentHot
          ctx.lineWidth = 1.2
          ctx.stroke()
          ctx.restore()
        }
      }

      if (isFlat) {
        const mapWidth = Math.PI * 2 * flatScale
        const mapHeight = Math.PI * flatScale
        ctx.strokeStyle = "rgba(103,232,249,0.28)"
        ctx.lineWidth = 1
        ctx.strokeRect(cx - mapWidth / 2, cy - mapHeight / 2, mapWidth, mapHeight)
      }

      if (!isFlat) {
        ctx.save()
        ctx.beginPath()
        ctx.arc(cx, cy, radius, 0, TAU)
        ctx.clip()
        const sun = ctx.createRadialGradient(
          cx - radius * 0.45,
          cy - radius * 0.5,
          radius * 0.05,
          cx - radius * 0.45,
          cy - radius * 0.5,
          radius * 1.05,
        )
        sun.addColorStop(0, "rgba(186,230,253,0.16)")
        sun.addColorStop(0.6, "rgba(186,230,253,0.03)")
        sun.addColorStop(1, "rgba(186,230,253,0)")
        ctx.fillStyle = sun
        ctx.fillRect(0, 0, width, height)
        const night = ctx.createRadialGradient(
          cx + radius * 0.75,
          cy + radius * 0.7,
          radius * 0.1,
          cx + radius * 0.75,
          cy + radius * 0.7,
          radius * 1.35,
        )
        night.addColorStop(0, "rgba(2,6,12,0.52)")
        night.addColorStop(0.55, "rgba(2,6,12,0.26)")
        night.addColorStop(1, "rgba(2,6,12,0)")
        ctx.fillStyle = night
        ctx.fillRect(0, 0, width, height)
        ctx.restore()

        ctx.beginPath()
        ctx.arc(cx, cy, radius, 0, TAU)
        ctx.strokeStyle = "rgba(103,232,249,0.6)"
        ctx.lineWidth = 1.4
        ctx.shadowColor = GLOBE.accent
        ctx.shadowBlur = 14
        ctx.stroke()
        ctx.shadowBlur = 0
      }

      // The markets with traffic are joined by lifted arcs: great-circle arcs
      // on the globe, quadratic curves on the flat map. The brightness is the
      // geometric mean of the two shares, so a busy pair stands out and a thin
      // one stays quiet; a dot travels along each arc.
      const linkRows = rowsNow
        .filter((row) => row.numericId && centroidById.has(row.numericId))
        .slice(0, 6)
      for (let i = 0; i < linkRows.length; i += 1) {
        for (let j = i + 1; j < linkRows.length; j += 1) {
          const from = centroidById.get(linkRows[i].numericId as string)
          const to = centroidById.get(linkRows[j].numericId as string)
          if (!from || !to) continue
          // Hovering or selecting a market brings its links forward.
          const linked = active === linkRows[i].code || active === linkRows[j].code
          const strength = linked ? 1 : arcStrength(linkRows[i].share, linkRows[j].share)

          if (isFlat) {
            const fromPoint = projection(from)
            const toPoint = projection(to)
            if (!fromPoint || !toPoint) continue
            const [x1, y1] = fromPoint
            const [x2, y2] = toPoint
            const distance = Math.hypot(x2 - x1, y2 - y1)
            const controlX = (x1 + x2) / 2
            const controlY = (y1 + y2) / 2 - Math.min(48, distance * 0.18)
            ctx.beginPath()
            ctx.moveTo(x1, y1)
            ctx.quadraticCurveTo(controlX, controlY, x2, y2)
            ctx.strokeStyle = `rgba(125,240,255,${(0.1 + 0.32 * strength).toFixed(3)})`
            ctx.lineWidth = 0.55 + 1.05 * strength
            ctx.stroke()

            if (!reducedRef.current) {
              const phase = (now / 2600 + i * 0.21 + j * 0.13) % 1
              const mt = 1 - phase
              const x = mt * mt * x1 + 2 * mt * phase * controlX + phase * phase * x2
              const y = mt * mt * y1 + 2 * mt * phase * controlY + phase * phase * y2
              ctx.beginPath()
              ctx.arc(x, y, 1.2 + 1.2 * strength, 0, TAU)
              ctx.fillStyle = "rgba(224,242,254,0.92)"
              ctx.shadowColor = GLOBE.accent
              ctx.shadowBlur = 6
              ctx.fill()
              ctx.shadowBlur = 0
            }
            continue
          }

          if (!isFrontFacing(from, rotation.lambda, rotation.phi)) continue
          if (!isFrontFacing(to, rotation.lambda, rotation.phi)) continue
          const interpolate = geoInterpolate(from, to)
          const samples = 26
          ctx.beginPath()
          let drawing = false
          for (let step = 0; step <= samples; step += 1) {
            const t = step / samples
            const coordinate = interpolate(t) as [number, number]
            if (!isFrontFacing(coordinate, rotation.lambda, rotation.phi)) {
              drawing = false
              continue
            }
            const point = projection(coordinate)
            if (!point) {
              drawing = false
              continue
            }
            const lift = arcLift(t)
            const x = cx + (point[0] - cx) * lift
            const y = cy + (point[1] - cy) * lift
            if (drawing) ctx.lineTo(x, y)
            else {
              ctx.moveTo(x, y)
              drawing = true
            }
          }
          ctx.strokeStyle = `rgba(125,240,255,${(0.1 + 0.32 * strength).toFixed(3)})`
          ctx.lineWidth = 0.55 + 1.05 * strength
          ctx.stroke()

          if (!reducedRef.current) {
            const phase = (now / 2600 + i * 0.21 + j * 0.13) % 1
            const coordinate = interpolate(phase) as [number, number]
            if (isFrontFacing(coordinate, rotation.lambda, rotation.phi)) {
              const point = projection(coordinate)
              if (point) {
                const lift = arcLift(phase)
                const x = cx + (point[0] - cx) * lift
                const y = cy + (point[1] - cy) * lift
                ctx.beginPath()
                ctx.arc(x, y, 1.2 + 1.2 * strength, 0, TAU)
                ctx.fillStyle = "rgba(224,242,254,0.92)"
                ctx.shadowColor = GLOBE.accent
                ctx.shadowBlur = 6
                ctx.fill()
                ctx.shadowBlur = 0
              }
            }
          }
        }
      }

      const markers: Marker[] = []
      rowsNow.forEach((row, index) => {
        if (!row.numericId) return
        const coordinate = centroidById.get(row.numericId)
        if (!coordinate) return
        if (!isFrontFacing(coordinate, rotation.lambda, rotation.phi)) return
        const point = projection(coordinate)
        if (!point) return
        const [x, y] = point
        const ratio = row.visitors / maxVisitors
        const isActive = active === row.code
        const spike = spikeHeight(row.visitors, maxVisitors, zoomLevel)
        const tipY = y - spike
        markers.push({ code: row.code, x, y, tipY, name: row.name, visitors: row.visitors, share: row.share })

        if (isActive || index < 3) {
          for (let ring = 0; ring < 2; ring += 1) {
            const progress = pulseProgress(now, 2400, index * 0.17 + ring * 0.5)
            ctx.beginPath()
            ctx.arc(x, y, pulseRadius(progress, 3, 18), 0, TAU)
            ctx.strokeStyle = `rgba(103,232,249,${pulseOpacity(progress).toFixed(3)})`
            ctx.lineWidth = 1
            ctx.stroke()
          }
        }

        ctx.beginPath()
        ctx.arc(x, y, 6 + 3 * Math.sqrt(ratio), 0, TAU)
        ctx.fillStyle = "rgba(34,211,238,0.16)"
        ctx.fill()

        ctx.beginPath()
        ctx.arc(x, y, 2 + 2.4 * Math.sqrt(ratio), 0, TAU)
        ctx.fillStyle = isActive ? GLOBE.accentHot : "rgba(224,242,254,0.9)"
        ctx.shadowColor = GLOBE.accent
        ctx.shadowBlur = isActive ? 14 : 7
        ctx.fill()
        ctx.shadowBlur = 0

        if (spike > 0) {
          const stem = ctx.createLinearGradient(x, y, x, tipY)
          stem.addColorStop(0, "rgba(34,211,238,0.10)")
          stem.addColorStop(1, "rgba(224,242,254,0.9)")
          ctx.beginPath()
          ctx.moveTo(x, y)
          ctx.lineTo(x, tipY)
          ctx.strokeStyle = stem
          ctx.lineWidth = isActive ? 2.4 : 1.5
          ctx.stroke()

          ctx.beginPath()
          ctx.arc(x, tipY, isActive ? 3.2 : 2.1, 0, TAU)
          ctx.fillStyle = GLOBE.accentHot
          ctx.shadowColor = GLOBE.accent
          ctx.shadowBlur = 8
          ctx.fill()
          ctx.shadowBlur = 0
        }

        if (isActive) {
          ctx.font = "600 11px ui-sans-serif, system-ui, -apple-system, sans-serif"
          ctx.textAlign = "center"
          ctx.lineWidth = 3
          ctx.strokeStyle = "rgba(3,10,20,0.9)"
          ctx.strokeText(row.name, x, tipY - 8)
          ctx.fillStyle = GLOBE.accentHot
          ctx.fillText(row.name, x, tipY - 8)
        }
      })
      markersRef.current = markers
    }

    let raf = 0
    let last = performance.now()
    let lastDraw = 0

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      const dt = Math.min(48, Math.max(0, now - last))
      last = now
      if (!visibleRef.current || document.hidden) return

      const rotation = rotationRef.current
      const velocity = velocityRef.current
      const draggingNow = dragRef.current.active
      const settled = Math.abs(velocity.lambda) < 1 && Math.abs(velocity.phi) < 1
      const flatNow = viewRef.current === "flat"

      if (!flatNow && !draggingNow && !settled) {
        rotation.lambda = wrapLongitude(rotation.lambda + (velocity.lambda * dt) / 1000)
        rotation.phi = clampLatitude(rotation.phi + (velocity.phi * dt) / 1000)
        velocity.lambda = inertiaStep(velocity.lambda, dt)
        velocity.phi = inertiaStep(velocity.phi, dt)
      } else if (
        !flatNow &&
        !draggingNow &&
        !hoverRef.current &&
        !reducedRef.current &&
        now - lastActiveRef.current > 900
      ) {
        rotation.lambda = wrapLongitude(rotation.lambda + (IDLE_DEGREES_PER_SECOND * dt) / 1000)
      }

      if (draggingNow || now - lastDraw >= 32) {
        draw(now)
        lastDraw = now
      }
    }
    raf = requestAnimationFrame(tick)

    return () => {
      cancelAnimationFrame(raf)
      observer.disconnect()
      visibility.disconnect()
      media.removeEventListener("change", onMediaChange)
      canvas.removeEventListener("wheel", onWheel)
    }
  }, [changeZoom])

  function handlePointerDown(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (viewRef.current === "flat") {
      dragRef.current = {
        active: false,
        pointerId: -1,
        x: event.clientX,
        y: event.clientY,
        last: performance.now(),
        moved: 0,
      }
      lastActiveRef.current = performance.now()
      return
    }
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // A synthetic or already-released pointer cannot be captured; dragging still works.
    }
    dragRef.current = {
      active: true,
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      last: performance.now(),
      moved: 0,
    }
    velocityRef.current = { lambda: 0, phi: 0 }
    lastActiveRef.current = performance.now()
    setDragging(true)
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    const x = event.clientX - rect.left
    const y = event.clientY - rect.top
    const drag = dragRef.current

    if (drag.active) {
      const dx = event.clientX - drag.x
      const dy = event.clientY - drag.y
      const now = performance.now()
      const dt = Math.max(8, now - drag.last)
      const rotation = rotationRef.current
      rotation.lambda = wrapLongitude(rotation.lambda + dx * 0.28)
      rotation.phi = clampLatitude(rotation.phi - dy * 0.24)
      velocityRef.current = {
        lambda: clampSpin(((dx * 0.28) / dt) * 1000 * 0.55),
        phi: clampSpin(((-dy * 0.24) / dt) * 1000 * 0.55),
      }
      drag.x = event.clientX
      drag.y = event.clientY
      drag.last = now
      drag.moved += Math.abs(dx) + Math.abs(dy)
      lastActiveRef.current = now
      return
    }

    if (viewRef.current === "flat") {
      // The flat map does not drag, but a scroll or swipe that starts on a
      // marker must not count as a click when the pointer lifts.
      drag.moved += Math.abs(event.clientX - drag.x) + Math.abs(event.clientY - drag.y)
      drag.x = event.clientX
      drag.y = event.clientY
    }

    const code = nearestMarker(markersRef.current, x, y, 18)
    if (code !== hoverCodeRef.current) {
      hoverCodeRef.current = code
      onHoverRef.current?.(code)
      const marker = markersRef.current.find((item) => item.code === code)
      setTooltip(
        marker
          ? { code: marker.code, name: marker.name, visitors: marker.visitors, share: marker.share, x: marker.x, y: marker.tipY }
          : null,
      )
    }
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLCanvasElement>) {
    const drag = dragRef.current
    drag.active = false
    setDragging(false)
    lastActiveRef.current = performance.now()
    try {
      if (drag.pointerId >= 0 && event.currentTarget.hasPointerCapture(drag.pointerId)) {
        event.currentTarget.releasePointerCapture(drag.pointerId)
      }
    } catch {
      // Capture was never taken, nothing to release.
    }
    drag.pointerId = -1
    if (drag.moved < 6) {
      const rect = event.currentTarget.getBoundingClientRect()
      const code = nearestMarker(markersRef.current, event.clientX - rect.left, event.clientY - rect.top, 18)
      if (code) onSelectRef.current?.(code)
    }
  }

  function handlePointerEnter() {
    hoverRef.current = true
    lastActiveRef.current = performance.now()
  }

  function handlePointerLeave() {
    hoverRef.current = false
    hoverCodeRef.current = null
    setTooltip(null)
    onHoverRef.current?.(null)
  }

  return (
    <div className="relative w-full">
      <div ref={containerRef} className={cn("relative", heightClassName)}>
        <canvas
          ref={canvasRef}
          role="img"
          aria-label="World map of visitors by country"
          className={cn(
            "block h-full w-full touch-pan-y select-none rounded-xl",
            view === "flat" ? "cursor-default" : dragging ? "cursor-grabbing" : "cursor-grab",
          )}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerEnter={handlePointerEnter}
          onPointerLeave={handlePointerLeave}
        />

        <div className="absolute right-2 top-2 z-10 flex flex-col gap-1">
          <MapControl label="Zoom in" onClick={() => changeZoom(zoomRef.current * 1.15)} disabled={zoom >= MAX_ZOOM}>
            <Plus className="size-3.5" />
          </MapControl>
          <MapControl label="Zoom out" onClick={() => changeZoom(zoomRef.current / 1.15)} disabled={zoom <= MIN_ZOOM}>
            <Minus className="size-3.5" />
          </MapControl>
          <MapControl label="Reset map" onClick={resetView} disabled={zoom === MIN_ZOOM}>
            <RotateCcw className="size-3.5" />
          </MapControl>
        </div>

        {tooltip ? (
          <div
            role="tooltip"
            className="pointer-events-none absolute z-20 w-48 rounded-xl border border-cyan-400/20 bg-[#061321]/95 p-3 text-xs text-cyan-50 shadow-[0_18px_40px_-12px_rgba(0,0,0,0.8)] backdrop-blur"
            style={{ left: tooltip.x, top: tooltip.y, transform: "translate(-50%, calc(-100% - 10px))" }}
          >
            <p className="break-words font-medium">{tooltip.name}</p>
            <dl className="mt-1.5 space-y-1 text-cyan-100/60">
              <div className="flex items-center justify-between gap-3">
                <dt>Visitors</dt>
                <dd className="font-medium tabular-nums text-cyan-50">{formatVisitorCount(tooltip.visitors)}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt>Share</dt>
                <dd className="font-medium tabular-nums text-cyan-50">{formatVisitorShare(tooltip.share)}%</dd>
              </div>
            </dl>
          </div>
        ) : null}

      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 px-1 pt-1 text-[10px] text-cyan-100/50">
        <span className="inline-flex items-center gap-1.5">
          <span>Fewer</span>
          <span
            className="h-1.5 w-20 rounded-full"
            style={{ background: `linear-gradient(to right, ${visitorFill(0)}, ${visitorFill(0.55)}, ${visitorFill(1)})` }}
            aria-hidden
          />
          <span>More visitors</span>
        </span>
        <span>
          {view === "flat"
            ? "All markets at once · arcs link them · scroll to zoom"
            : "Arcs link the markets with traffic · drag to spin · scroll to zoom"}
        </span>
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
      className={cn(
        "grid size-7 place-items-center rounded-lg border border-cyan-300/20 bg-[#0a1a2c]/90 text-cyan-100/70 shadow-sm backdrop-blur transition-colors",
        "hover:border-cyan-300/40 hover:text-cyan-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300/40",
        "disabled:cursor-not-allowed disabled:opacity-30",
      )}
    >
      {children}
    </button>
  )
}
