import { byIso } from "country-code-lookup"

import type { ProductGeoStat } from "@/lib/analytics/product/summary"

export interface VisitorCountryRow {
  /** ISO 3166-1 alpha-2 code, e.g. "US". */
  code: string
  /** ISO 3166-1 numeric id used by the world atlas, without leading zeroes. */
  numericId?: string
  name: string
  visitors: number
  sessions: number
  /** Share of the window's visitors, 0–100. */
  share: number
}

export function normalizeCountryId(value: string | number | null | undefined): string | undefined {
  if (value === null || value === undefined) return undefined
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? String(parsed) : undefined
}

/**
 * Turns the stored ISO country codes into display rows for the map and the
 * ranked list. The share is taken against the window's total visitors so the
 * percentages answer "how much of my traffic is here", not "how much of the
 * top eight".
 */
export function buildVisitorCountryRows(countries: ProductGeoStat[], totalVisitors: number): VisitorCountryRow[] {
  const rows = countries.flatMap((country) => {
    const code = country.name.trim().toUpperCase()
    if (!code) return []

    const lookup = byIso(code)
    return [
      {
        code,
        numericId: normalizeCountryId(lookup?.isoNo),
        name: lookup?.country ?? code,
        visitors: Math.max(0, country.visitors),
        sessions: Math.max(0, country.sessions),
      },
    ]
  })

  const locatedVisitors = rows.reduce((sum, row) => sum + row.visitors, 0)
  const denominator = totalVisitors > 0 ? totalVisitors : locatedVisitors

  return rows
    .map((row) => ({
      ...row,
      share: denominator > 0 ? (row.visitors / denominator) * 100 : 0,
    }))
    .sort((a, b) => b.visitors - a.visitors || b.sessions - a.sessions)
}

export function formatVisitorShare(share: number): string {
  if (share > 0 && share < 0.1) return "<0.1"
  return share.toFixed(share >= 10 ? 0 : 1)
}

/**
 * The country flag from its ISO code, as regional-indicator emoji. No sprite,
 * no dependency, and an empty string for anything that is not two letters so
 * an unknown country keeps its name instead of a broken glyph.
 */
export function flagEmoji(code: string): string {
  const value = code.trim().toUpperCase()
  if (!/^[A-Z]{2}$/.test(value)) return ""
  return String.fromCodePoint(...[...value].map((char) => 0x1f1e6 + char.charCodeAt(0) - 65))
}

const VISITOR_NUMBER = new Intl.NumberFormat("en-US")

/** Fixed locale so the server-rendered map and the hydrated browser agree. */
export function formatVisitorCount(value: number): string {
  return VISITOR_NUMBER.format(Math.max(0, Math.round(value)))
}
