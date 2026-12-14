import { byCountry, byIso, countries as countryTable } from "country-code-lookup"

import type { ProductGeoStat } from "@/lib/analytics/product/summary"
import { formatCompactNumber } from "@/lib/client/format"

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
 * Stored geo values are normally ISO alpha-2 codes, but imported and demo
 * rows have carried full country names. `byIso` throws for anything longer
 * than three characters, so a name must never reach it unchecked.
 */
function lookupCountry(value: string) {
  const trimmed = value.trim()
  if (!trimmed) return null

  try {
    if (/^\d{1,3}$/.test(trimmed)) return byIso(Number(trimmed))
    if (/^[A-Za-z]{2,3}$/.test(trimmed)) return byIso(trimmed.toUpperCase())
  } catch {
    return null
  }

  const exact = byCountry(trimmed)
  if (exact) return exact

  const lower = trimmed.toLowerCase()
  return countryTable.find((country) => country.country.toLowerCase() === lower) ?? null
}

/**
 * Turns the stored ISO country codes into display rows for the map and the
 * ranked list. The share is taken against the window's total visitors so the
 * percentages answer "how much of my traffic is here", not "how much of the
 * top eight".
 */
export function buildVisitorCountryRows(countries: ProductGeoStat[], totalVisitors: number): VisitorCountryRow[] {
  const rows = countries.flatMap((country) => {
    const stored = country.name.trim()
    if (!stored) return []

    const lookup = lookupCountry(stored)
    return [
      {
        code: lookup?.iso2 ?? stored.toUpperCase(),
        numericId: normalizeCountryId(lookup?.isoNo),
        name: lookup?.country ?? stored,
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

/** Fixed locale so the server-rendered map and the hydrated browser agree. */
export function formatVisitorCount(value: number): string {
  return formatCompactNumber(Math.max(0, Math.round(value)), { plus: true })
}
