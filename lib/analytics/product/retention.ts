/**
 * Product analytics retention.
 *
 * `expiresAt` is written per event, so changing the setting affects new events
 * immediately without rebuilding the TTL index. The default stays 90 days.
 */

export const DEFAULT_ANALYTICS_RETENTION_DAYS = 90
export const MAX_ANALYTICS_RETENTION_DAYS = 365

export function analyticsRetentionDays(): number {
  const raw = process.env.ANALYTICS_RETENTION_DAYS
  if (!raw) return DEFAULT_ANALYTICS_RETENTION_DAYS
  const parsed = Number(raw)
  if (!Number.isFinite(parsed)) return DEFAULT_ANALYTICS_RETENTION_DAYS
  return Math.max(1, Math.min(MAX_ANALYTICS_RETENTION_DAYS, Math.floor(parsed)))
}

export function maxAnalyticsWindowDays(): number {
  return analyticsRetentionDays()
}
