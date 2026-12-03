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
import { formatNumber } from "@/lib/client/format"
import { postJson, type ApiError } from "@/lib/client/api"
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
  siteUrl,
  canBuy,
}: {
  businessId: string
  businessName: string
  packages: AdPackageOfferView[]
  siteUrl: string | null
  canBuy: boolean
}) {
  const [selected, setSelected] = useState<AdPackageOfferView | null>(null)
  const [pitch, setPitch] = useState("")
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [shortfall, setShortfall] = useState<JourneyCost | null>(null)
  const [bought, setBought] = useState<AdPackagePurchaseView | null>(null)

  if (packages.length === 0) return null

  function open(pkg: AdPackageOfferView) {
    setSelected(pkg)
    setPitch("")
    setConfirmed(false)
    setError(null)
    setBought(null)
  }

  async function buy() {
    if (!selected) return
    setBusy(true)
    setError(null)
    try {
      const result = await postJson<{ request: AdPackagePurchaseView }>(
        `/api/businesses/${businessId}/ad-packages/${selected.id}/purchase`,
        { pitch, idempotencyKey: `adpkg_${businessId}_${selected.id}_${Date.now()}` },
      )
      setBought(result.request)
      setSelected(null)
      toast.success("Package bought. Atai's team has the campaign.", {
        description: "You will see it in the Ads workspace, and Atai will confirm the schedule.",
      })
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
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="rounded-2xl border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-1.5 text-sm font-semibold">
            <Megaphone className="size-3.5 text-primary" aria-hidden />
            Campaigns made by people, not tools
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            A fixed-price campaign crafted by Atai&apos;s team — real people who write, design and place it, not a
            template. That is why it stands out from the automated noise and sounds like your business. Pay in Atai
            Credits.
          </p>
        </div>
        <Chip tone="primary">Made by people</Chip>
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
        </div>
      ) : null}

      <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {packages.map((pkg) => (
          <li key={pkg.id} className="flex min-w-0 flex-col gap-2 rounded-xl border border-border bg-background p-3">
            <div className="flex min-w-0 items-start justify-between gap-2">
              <p className="min-w-0 break-words text-sm font-semibold">{pkg.name}</p>
              <span className="shrink-0 text-xs font-medium text-primary">
                {formatNumber(pkg.creditsPrice)} cr
              </span>
            </div>
            <p className="text-xs leading-5 text-muted-foreground">{pkg.description}</p>
            <p className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
              {pkg.durationDays} days · {formatNumber(pkg.estimatedImpressionsMin)}–
              {formatNumber(pkg.estimatedImpressionsMax)} est. impressions
            </p>
            <div className="mt-auto flex items-center justify-between gap-2 pt-1">
              <span className="truncate text-[11px] text-muted-foreground">{pkg.channels.join(" · ")}</span>
              <Button
                type="button"
                size="sm"
                disabled={!siteUrl || !canBuy}
                onClick={() => open(pkg)}
              >
                Buy
                <ArrowRight className="ml-1 size-3.5" aria-hidden />
              </Button>
            </div>
          </li>
        ))}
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
