"use client"

import { Globe2 } from "lucide-react"

import { cn } from "@/lib/utils"

import { flagEmoji, formatVisitorCount, formatVisitorShare, type VisitorCountryRow } from "./visitor-geo"

/**
 * The ranked companion to the globe. It reads the same rows, so a country's bar
 * and its map shading always agree, and the row is the map's remote control:
 * hover lights the country, click pins it, clicking it again lets go.
 *
 * Cyan is the geography channel on this page, so the bars match the map rather
 * than borrowing the primary accent used by the entry/exit bars.
 */
export function VisitorCountriesList({
  rows,
  limit = 8,
  activeCode,
  selectedCode,
  onHover,
  onSelect,
}: {
  rows: VisitorCountryRow[]
  limit?: number
  activeCode?: string | null
  selectedCode?: string | null
  onHover?: (code: string | null) => void
  onSelect?: (code: string) => void
}) {
  const visible = rows.slice(0, limit)
  const max = Math.max(1, ...visible.map((row) => row.visitors))
  const total = rows.reduce((sum, row) => sum + row.visitors, 0)
  const remaining = rows.length - visible.length
  const selectedRow = selectedCode ? rows.find((row) => row.code === selectedCode) : undefined

  return (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between gap-2">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Top countries</p>
        <span className="text-[10px] text-muted-foreground">
          {formatVisitorCount(total)} visitor{total === 1 ? "" : "s"}
        </span>
      </div>

      {selectedRow ? (
        <p className="mt-1.5 flex items-center justify-between gap-2 rounded-md bg-cyan-500/10 px-2 py-1 text-[10px] text-muted-foreground">
          <span className="min-w-0 truncate">
            Focused on <span className="font-medium text-foreground">{selectedRow.name}</span>
          </span>
          <button
            type="button"
            onClick={() => onSelect?.(selectedRow.code)}
            className="shrink-0 font-medium text-foreground underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Clear
          </button>
        </p>
      ) : null}

      <ol className="mt-2 flex flex-col gap-1">
        {visible.map((row, index) => {
          const active = activeCode === row.code
          const selected = selectedCode === row.code
          const flag = flagEmoji(row.code)

          return (
            <li key={row.code}>
              <button
                type="button"
                onClick={() => onSelect?.(row.code)}
                onMouseEnter={() => onHover?.(row.code)}
                onMouseLeave={() => onHover?.(null)}
                onFocus={() => onHover?.(row.code)}
                onBlur={() => onHover?.(null)}
                aria-pressed={selected}
                aria-label={`${row.name}: ${formatVisitorCount(row.visitors)} visitors, ${formatVisitorShare(row.share)} percent${
                  selected ? ", focused on the map" : ""
                }`}
                title={`${row.name} · ${formatVisitorCount(row.visitors)} visitors · ${formatVisitorShare(row.share)}%`}
                className={cn(
                  "w-full rounded-lg border px-2 py-1.5 text-left transition-colors duration-150",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  selected
                    ? "border-cyan-500/50 bg-cyan-500/[0.08]"
                    : active
                      ? "border-border bg-muted/40"
                      : "border-transparent hover:bg-muted/30",
                )}
              >
                <span className="flex items-center gap-2">
                  <span className="w-3.5 shrink-0 text-right font-mono text-[10px] tabular-nums text-muted-foreground">
                    {index + 1}
                  </span>
                  <span className="w-5 shrink-0 text-center text-sm leading-none" aria-hidden>
                    {flag || <Globe2 className="mx-auto size-3.5 text-muted-foreground" />}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-xs text-foreground">{row.name}</span>
                  <span className="shrink-0 tabular-nums text-xs text-foreground">{formatVisitorCount(row.visitors)}</span>
                  <span className="w-10 shrink-0 text-right font-mono text-[10px] tabular-nums text-muted-foreground">
                    {formatVisitorShare(row.share)}%
                  </span>
                </span>
                <span className="mt-1 block h-1 overflow-hidden rounded-full bg-muted" aria-hidden>
                  <span
                    className={cn("block h-full rounded-full", selected ? "bg-cyan-400" : "bg-gradient-to-r from-cyan-500 to-cyan-300")}
                    style={{ width: `${Math.max(3, (row.visitors / max) * 100)}%` }}
                  />
                </span>
              </button>
            </li>
          )
        })}
      </ol>

      {remaining > 0 ? (
        <p className="mt-2 text-[10px] text-muted-foreground">+{remaining} more countries in the map</p>
      ) : null}
    </div>
  )
}
