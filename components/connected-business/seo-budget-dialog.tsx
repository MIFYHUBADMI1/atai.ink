"use client"

import Link from "next/link"
import { ArrowRight, Coins } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { formatNumber } from "@/lib/client/format"

export interface SeoBudgetStep {
  label: string
  value: number
}

export interface SeoBudgetCost {
  steps: SeoBudgetStep[]
  total: number
  available: number
  shortfall: number
}

export type SeoBudgetMode = "shortfall" | "low_balance"

export function describeSeoBudget(cost: SeoBudgetCost, mode: SeoBudgetMode) {
  const total = formatNumber(cost.total)
  const available = formatNumber(cost.available)
  const shortfall = formatNumber(cost.shortfall)
  return mode === "shortfall"
    ? {
        eyebrow: "Full SEO process",
        headline: `You are ${shortfall} credits short`,
        lead: `The full process costs ${total} credits: reading, first assessment, technical crawl and AI report. You have ${available}. Nothing has been charged and no step has run.`,
        cta: `Add ${shortfall} credits`,
      }
    : {
        eyebrow: "Balance low",
        headline: "Your balance is low after the SEO report",
        lead: `The full process costs ${total} credits. You have ${available} left, so the next run needs a top-up first.`,
        cta: "Add credits",
      }
}

/**
 * One dialog for both budget moments: before the first step when the balance
 * cannot cover the whole process, and after the report when the remaining
 * balance is below the next full run. It always names every step and links to
 * both the top-up page and the billing page.
 */
export function SeoBudgetDialog({
  open,
  onOpenChange,
  cost,
  mode,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  cost: SeoBudgetCost
  mode: SeoBudgetMode
}) {
  const copy = describeSeoBudget(cost, mode)
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <p className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.18em] text-primary">
            <Coins className="size-3.5" /> {copy.eyebrow}
          </p>
          <DialogTitle className="text-xl font-semibold">{copy.headline}</DialogTitle>
          <p className="text-sm leading-relaxed text-muted-foreground">{copy.lead}</p>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <dl className="rounded-xl border border-border/70 bg-secondary/30 p-4 text-sm">
            {cost.steps.map((step) => (
              <div key={step.label} className="flex items-center justify-between gap-3 py-0.5">
                <dt>{step.label}</dt>
                <dd className="font-mono tabular-nums">{formatNumber(step.value)}</dd>
              </div>
            ))}
            <div className="mt-2 flex items-center justify-between gap-3 border-t border-border/70 pt-2 font-medium">
              <dt>Full process</dt>
              <dd className="font-mono tabular-nums">{formatNumber(cost.total)}</dd>
            </div>
            <div className="mt-2 flex items-center justify-between gap-3 text-muted-foreground">
              <dt>Your balance</dt>
              <dd className="font-mono tabular-nums">{formatNumber(cost.available)}</dd>
            </div>
            {mode === "shortfall" ? (
              <div className="mt-1 flex items-center justify-between gap-3 font-semibold text-primary">
                <dt>Still needed</dt>
                <dd className="font-mono tabular-nums">{formatNumber(cost.shortfall)}</dd>
              </div>
            ) : null}
          </dl>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
            <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
              Not now
            </Button>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" render={<Link href="/settings/billing" />}>
                Billing
              </Button>
              <Button size="sm" className="gap-1.5" render={<Link href="/billing/top-up" />}>
                {copy.cta}
                <ArrowRight className="size-4" />
              </Button>
            </div>
          </div>

          <p className="text-[11px] leading-relaxed text-muted-foreground">
            Credits are taken before a step runs. A failed crawl is refunded in full; if the crawl completes but the AI
            report does not, only the report share is refunded.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  )
}
