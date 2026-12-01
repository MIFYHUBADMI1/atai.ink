import { formatVisitorCount, formatVisitorShare, type VisitorCountryRow } from "./visitor-geo"

/**
 * The ranked companion to the map. It reads the same rows, so a country's bar
 * and its map shading always agree.
 */
export function VisitorCountriesList({ rows, limit = 8 }: { rows: VisitorCountryRow[]; limit?: number }) {
  const visible = rows.slice(0, limit)
  const max = Math.max(1, ...visible.map((row) => row.visitors))

  return (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between gap-2">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Top countries</p>
        <span className="text-[10px] text-muted-foreground">visitors</span>
      </div>
      <ol className="mt-2 space-y-2.5">
        {visible.map((row, index) => (
          <li key={row.code}>
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <span className="flex min-w-0 flex-1 items-baseline gap-1.5">
                <span className="w-4 shrink-0 text-right font-mono text-[10px] tabular-nums text-muted-foreground">
                  {index + 1}
                </span>
                <span className="min-w-0 truncate text-foreground" title={row.name}>
                  {row.name}
                </span>
              </span>
              <span className="shrink-0 tabular-nums text-muted-foreground">{formatVisitorCount(row.visitors)}</span>
              <span className="w-11 shrink-0 text-right tabular-nums text-muted-foreground">
                {formatVisitorShare(row.share)}%
              </span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary"
                style={{ width: `${Math.max(3, (row.visitors / max) * 100)}%` }}
              />
            </div>
          </li>
        ))}
      </ol>
    </div>
  )
}
