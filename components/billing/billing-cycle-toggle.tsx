"use client"

import { cn } from "@/lib/utils"
import type { AnnualOffer, BillingCycle } from "@/lib/billing/plan-display"

export function BillingCycleToggle({
  cycle,
  onChange,
  offer,
}: {
  cycle: BillingCycle
  onChange: (cycle: BillingCycle) => void
  offer: AnnualOffer
}) {
  if (!offer.offered) return null

  return (
    <div
      role="group"
      aria-label="Billing cycle"
      className="inline-flex shrink-0 items-center rounded-lg border border-border bg-background p-1"
    >
      {(["monthly", "annual"] as const).map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={cycle === option}
          onClick={() => onChange(option)}
          className={cn(
            "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
            cycle === option
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {option === "monthly" ? "Monthly" : "Annual"}
          {option === "annual" && offer.maxSavingPct > 0 ? (
            <span className={cn("ml-1.5 text-[10px]", cycle === "annual" ? "text-primary-foreground/80" : "text-primary")}>
              −{offer.maxSavingPct}%
            </span>
          ) : null}
        </button>
      ))}
    </div>
  )
}
