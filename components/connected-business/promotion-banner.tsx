"use client"

import { useEffect, useState } from "react"
import { CalendarClock, Lock, TimerReset } from "lucide-react"

import { Chip } from "@/components/connected-business/page-ui"
import { cn } from "@/lib/utils"
import { formatPromotionCountdown, formatPromotionDate, type PromotionView } from "@/lib/types/promotions"

/**
 * Promotion state, shown wherever a package can be bought.
 *
 * The server decides whether a promotion is running; this file only renders
 * that answer and counts down to the end the server stored. A minute-level
 * clock is enough: the number is in days, and a founder who leaves the tab
 * open should not see "4 days left" the morning after it ended.
 */
export function usePromotionClock(intervalMs = 60_000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(timer)
  }, [intervalMs])
  return now
}

export function PromotionStatusChip({
  promotion,
  now,
  className,
  compact = false,
}: {
  promotion: PromotionView
  now: number
  className?: string
  /** Drop the "Running" label; the countdown alone is enough in a narrow card. */
  compact?: boolean
}) {
  if (promotion.endsAt > now) {
    return (
      <Chip tone="success">
        <TimerReset className="size-3" aria-hidden />
        <span className={cn("whitespace-nowrap", className)}>
          {compact
            ? formatPromotionCountdown(promotion.endsAt, now)
            : `Running · ${formatPromotionCountdown(promotion.endsAt, now)}`}
        </span>
      </Chip>
    )
  }
  return (
    <Chip tone="muted">
      <CalendarClock className="size-3" aria-hidden />
      <span className={cn("whitespace-nowrap", className)}>Ended {formatPromotionDate(promotion.endsAt)}</span>
    </Chip>
  )
}

/**
 * The repurchase block. It names the package, the exact end date and the days
 * left, so "already running" is not a dead end with no answer to "until when?".
 */
export function PromotionLockNote({
  promotion,
  now,
  className,
}: {
  promotion: PromotionView
  now: number
  className?: string
}) {
  return (
    <div
      role="status"
      className={cn(
        "flex items-start gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/5 px-3 py-2.5 text-xs leading-5 text-emerald-900 dark:text-emerald-200",
        className,
      )}
    >
      <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
      <p>
        <span className="font-semibold">{promotion.packageName}</span> is already running until{" "}
        <span className="font-medium">{formatPromotionDate(promotion.endsAt)}</span> —{" "}
        {formatPromotionCountdown(promotion.endsAt, now)}. You can buy it again once it ends.
      </p>
    </div>
  )
}
