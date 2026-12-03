"use client"

import { useState } from "react"
import Link from "next/link"
import { toast } from "sonner"
import { ArrowRight, Coins, Loader2, Megaphone } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { CreditsShortfallDialog, type JourneyCost } from "@/components/existing-business/credits-shortfall-dialog"
import { Chip } from "@/components/connected-business/page-ui"
import {
  PromotionStatusChip,
  usePromotionClock,
} from "@/components/connected-business/promotion-banner"
import { formatNumber } from "@/lib/client/format"
import { cn } from "@/lib/utils"
import { postJson, type ApiError } from "@/lib/client/api"
import { formatPromotionDate, promotionDaysLeft, type PromotionView } from "@/lib/types/promotions"
import type { AdPackageOfferView, AdPackagePurchaseView } from "@/lib/connected-business/ads-packages"

/**
 * Advertising packages for a connected business.
 *
 * The package is the quotation: the price shown is the number the purchase
 * route charges, the campaign is crafted and run by Atai's team, and nothing
 * is published automatically. A shortfall opens the same dialog every other
 * credit refusal uses, so the founder sees the gap rather than "payment failed".
 */
export function AdPackages({
  businessId,
  businessName,
  packages,
  promotions = [],
  siteUrl,
  canBuy,
  onPurchased,
}: {
  businessId: string
  businessName: string
  packages: AdPackageOfferView[]
  /** Paid campaigns whose promotion window is still running (or just ended). */
  promotions?: PromotionView[]
  siteUrl: string | null
  canBuy: boolean
  /** Re-read the promotion list so a bought package locks without a reload. */
  onPurchased?: () => void | Promise<unknown>
}) {
  const [selected, setSelected] = useState<AdPackageOfferView | null>(null)
  const [pitch, setPitch] = useState("")
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [shortfall, setShortfall] = useState<JourneyCost | null>(null)
  const [bought, setBought] = useState<AdPackagePurchaseView | null>(null)
  const [boughtFor, setBoughtFor] = useState<string | null>(null)
  const [purchaseKey, setPurchaseKey] = useState<string | null>(null)
  const now = usePromotionClock()

  if (packages.length === 0) return null

  function open(pkg: AdPackageOfferView) {
    setSelected(pkg)
    setPitch("")
    setConfirmed(false)
    setError(null)
    setBought(null)
    setPurchaseKey(crypto.randomUUID())
  }

  async function buy() {
    if (!selected) return
    const key = purchaseKey ?? crypto.randomUUID()
    setPurchaseKey(key)
    setBusy(true)
    setError(null)
    try {
      const result = await postJson<{ request: AdPackagePurchaseView }>(
        `/api/businesses/${businessId}/ad-packages/${selected.id}/purchase`,
        { pitch, idempotencyKey: key },
      )
      setBought(result.request)
      setBoughtFor(selected.id)
      setSelected(null)
      setPurchaseKey(null)
      toast.success("Package bought. Atai's team has the campaign.", {
        description: "You will see it in the Ads workspace, and Atai will confirm the schedule.",
      })
      void onPurchased?.()
    } catch (e) {
      const apiError = e as ApiError
      if (apiError.code === "INSUFFICIENT_CREDITS") {
        const required = Number(apiError.meta?.required ?? selected.creditsPrice)
        const available = Number(apiError.meta?.available ?? 0)
        setShortfall({
          readCost: 0,
          assessmentCost: required,
          required,
          available,
          shortfall: Math.max(0, required - available),
          label: selected.name,
        })
        setSelected(null)
      } else {
        setError(e instanceof Error ? e.message : "The package could not be bought.")
        if (apiError.code === "PROMOTION_ACTIVE") {
          // A stale card offered a package that is already running; re-read it.
          void onPurchased?.()
        }
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="rounded-2xl border border-border bg-card p-4 sm:p-5">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold">
            <Megaphone className="size-3.5 text-primary" aria-hidden />
            Campaigns made by people, not tools
          </h2>
          <Chip tone="primary">Made by people</Chip>
        </div>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          A fixed-price campaign crafted by Atai&apos;s team — real people who write, design and place it, not a
          template. That is why it stands out from the automated noise and sounds like your business. Pay in Atai
          Credits.
        </p>
      </div>

      {!siteUrl ? (
        <p className="mt-3 rounded-xl border border-dashed border-border px-3 py-2 text-xs text-muted-foreground">
          Prove your domain first — a paid campaign must point at a site you own.
        </p>
      ) : !canBuy ? (
        <p className="mt-3 rounded-xl border border-dashed border-border px-3 py-2 text-xs text-muted-foreground">
          Only the business owner can buy an advertising package.
        </p>
      ) : null}

      {bought ? (
        <div className="mt-3 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3">
          <p className="text-sm font-medium">Package bought — {bought.title}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {formatNumber(bought.creditsPrice)} credits charged. Atai&apos;s team will confirm the schedule before
            anything goes live.
          </p>
          {bought.promotionEndsAt ? (
            <p className="mt-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              {bought.promotionEndsAt > now
                ? `Your promotion runs until ${formatPromotionDate(bought.promotionEndsAt)}.`
                : `Your promotion ended ${formatPromotionDate(bought.promotionEndsAt)}.`}
            </p>
          ) : null}
        </div>
      ) : null}

      <ul className="mt-4 grid gap-3 sm:grid-cols-2">
        {packages.map((pkg) => {
          const justBought: PromotionView | null =
            bought && boughtFor === pkg.id && bought.promotionEndsAt && bought.promotionEndsAt > now
              ? {
                  id: bought.id,
                  source: "ad_package",
                  packageId: pkg.id,
                  packageName: bought.title,
                  purchasedAt: bought.createdAt,
                  durationDays: pkg.durationDays,
                  endsAt: bought.promotionEndsAt,
                  active: true,
                  daysLeft: promotionDaysLeft(bought.promotionEndsAt, now),
                }
              : null
          const activePromotion = promotions.find((row) => row.packageId === pkg.id && row.endsAt > now) ?? justBought
          return (
            <li
              key={pkg.id}
              className="flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-background p-4 transition-colors hover:border-primary/30"
            >
              <div className="flex min-w-0 items-start justify-between gap-2">
                <p className="min-w-0 flex-1 text-sm font-semibold leading-5 break-words">{pkg.name}</p>
                <span
                  className={cn(
                    "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold",
                    activePromotion ? "bg-muted text-muted-foreground" : "bg-primary/10 text-primary",
                  )}
                >
                  {formatNumber(pkg.creditsPrice)} cr
                </span>
              </div>

              {activePromotion ? (
                <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                  <PromotionStatusChip promotion={activePromotion} now={now} compact />
                  <span className="text-[11px] text-muted-foreground">
                    Ends {formatPromotionDate(activePromotion.endsAt)}
                  </span>
                </div>
              ) : null}

              <p className="text-xs leading-5 text-muted-foreground">{pkg.description}</p>

              <p className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                {pkg.durationDays} days · {formatNumber(pkg.estimatedImpressionsMin)}–
                {formatNumber(pkg.estimatedImpressionsMax)} est. impressions
              </p>

              {activePromotion ? (
                <p className="text-[11px] leading-5 text-emerald-700 dark:text-emerald-400">
                  This promotion is already running. You can buy it again once it ends.
                </p>
              ) : (
                <p className="text-[11px] leading-5 text-muted-foreground">
                  Starts when you buy. Nothing goes live until Atai&apos;s team confirms the schedule with you.
                </p>
              )}

              <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3">
                <span className="min-w-0 flex-1 truncate text-[11px] text-muted-foreground">
                  {pkg.channels.join(" · ")}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant={activePromotion ? "outline" : "default"}
                  disabled={!siteUrl || !canBuy || Boolean(activePromotion)}
                  onClick={() => open(pkg)}
                >
                  {activePromotion ? "Running" : "Buy"}
                  {activePromotion ? null : <ArrowRight className="ml-1 size-3.5" aria-hidden />}
                </Button>
              </div>
            </li>
          )
        })}
      </ul>

      <p className="mt-3 text-[11px] text-muted-foreground">
        Every campaign is written and run by a person, not a template — that is what makes it stand out. Atai&apos;s
        team reports what it did, and nothing is posted on your behalf automatically.
      </p>

      <Dialog open={selected !== null} onOpenChange={(next) => (next ? undefined : setSelected(null))}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <p className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.18em] text-primary">
              <Coins className="size-3.5" /> {selected?.name}
            </p>
            <DialogTitle className="text-xl font-semibold">
              {formatNumber(selected?.creditsPrice ?? 0)} Atai Credits
            </DialogTitle>
          </DialogHeader>

          <div className="flex flex-col gap-3">
            <div className="rounded-xl bg-muted/60 p-3 text-xs leading-5 text-muted-foreground">
              <p>
                <span className="font-medium text-foreground">Promoting:</span> {siteUrl}
              </p>
              <p className="mt-1">
                <span className="font-medium text-foreground">Crafted by:</span> Atai&apos;s team, for{" "}
                {selected?.durationDays} days.
              </p>
              <p className="mt-1">
                <span className="font-medium text-foreground">Reach:</span>{" "}
                {formatNumber(selected?.estimatedImpressionsMin ?? 0)}–
                {formatNumber(selected?.estimatedImpressionsMax ?? 0)} estimated impressions.
              </p>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="ad-pitch">What should people know about {businessName}?</Label>
              <Textarea
                id="ad-pitch"
                value={pitch}
                rows={3}
                maxLength={1000}
                onChange={(event) => setPitch(event.target.value)}
                placeholder="One or two sentences in your own words. The team writes the creative from this."
              />
            </div>

            <label className="flex items-start gap-2 text-xs leading-5 text-muted-foreground">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(event) => setConfirmed(event.target.checked)}
                className="mt-0.5 size-3.5 shrink-0"
              />
              <span>
                The address and business information are correct, and Atai&apos;s team will craft and run this
                campaign.
              </span>
            </label>

            <p className="text-xs leading-5 text-muted-foreground">
              By buying, you agree to the{" "}
              <Link href="/advertising-terms" className="text-primary hover:underline">
                Advertising Terms &amp; Data Policy
              </Link>
              .
            </p>

            {error ? (
              <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                {error}
              </p>
            ) : null}

            <Button type="button" disabled={busy || !confirmed || pitch.trim().length < 20} onClick={() => void buy()}>
              {busy ? <Loader2 className="mr-1 size-3.5 animate-spin" aria-hidden /> : <Coins className="mr-1 size-3.5" aria-hidden />}
              Pay {formatNumber(selected?.creditsPrice ?? 0)} credits
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <CreditsShortfallDialog
        open={shortfall !== null}
        onOpenChange={(next) => (next ? undefined : setShortfall(null))}
        cost={shortfall}
        businessName={businessName}
        stepLabel="Advertising package"
        stepHint="The campaign has not been created. Add credits and buy it again from this page."
        variant="purchase"
      />
    </section>
  )
}
