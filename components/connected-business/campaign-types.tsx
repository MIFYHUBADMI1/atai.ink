"use client"

import { useState } from "react"
import useSWR from "swr"
import { ArrowRight, BadgeCheck, Coins, Loader2, Megaphone, ShieldCheck, Sparkles } from "lucide-react"
import { toast } from "sonner"

import { Chip } from "@/components/connected-business/page-ui"
import { Button } from "@/components/ui/button"
import { jsonFetcher, postJson } from "@/lib/client/api"
import type {
  GrowthPackageOverviewView,
  GrowthPackagePurchaseView,
} from "@/lib/types/growth-packages"

/**
 * The campaign type picker.
 *
 * Two types are real today: a plan the founder runs themselves, and the SEO &
 * Visibility package, which is bought before it can be planned. Every number on
 * this card comes from the API — the price is never written here, so an admin
 * edit changes what the founder sees.
 */

function dueLabel(ms: number | null): string {
  if (!ms) return ""
  return new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short" })
}

function expertCopy(purchase: GrowthPackagePurchaseView): string {
  switch (purchase.expertPostState) {
    case "delivered":
      return "The Atai team's article has been delivered."
    case "in_progress":
      return `The Atai team is writing your article — due ${dueLabel(purchase.expertPostDueAt)}.`
    case "cancelled":
      return "The expert article on this package was cancelled."
    default:
      return `An Atai expert is writing one article — due ${dueLabel(purchase.expertPostDueAt)}.`
  }
}

export function CampaignTypes({
  businessId,
  initial,
  onPlan,
}: {
  businessId: string
  /** What the page already read, so the card opens on content. */
  initial: GrowthPackageOverviewView
  onPlan: (kind: "manual" | "seo_package") => void
}) {
  const { data, mutate } = useSWR<GrowthPackageOverviewView>(
    `/api/businesses/${businessId}/growth-packages`,
    jsonFetcher,
    { fallbackData: initial },
  )
  const [buying, setBuying] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // One key per purchase attempt: a double click or a retried request charges once.
  const [purchaseKey, setPurchaseKey] = useState(() => crypto.randomUUID())

  const seoOffer = (data?.packages ?? []).find((pkg) => pkg.kind === "seo_visibility") ?? null
  const seoPurchase = (data?.purchases ?? []).find((purchase) => purchase.kind === "seo_visibility") ?? null
  const postCredits = seoPurchase?.blogPostCreditsRemaining ?? 0

  async function buy() {
    if (!seoOffer) return
    setBuying(true)
    setError(null)
    try {
      await postJson<{ purchase: GrowthPackagePurchaseView }>(
        `/api/businesses/${businessId}/growth-packages/${seoOffer.id}/purchase`,
        { idempotencyKey: purchaseKey },
      )
      await mutate()
      setPurchaseKey(crypto.randomUUID())
      toast.success(`${seoOffer.name} is yours. ${seoOffer.blogPostCredits} post credits are ready.`)
    } catch (e) {
      // A 402 already opened the credits gate; anything else is said here.
      setError(e instanceof Error ? e.message : "The purchase did not go through.")
    } finally {
      setBuying(false)
    }
  }

  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2 className="text-sm font-semibold">Campaign types</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Pick the kind of campaign you are running. A package type is bought first, then planned — you are never
          asked to pay for work Atai has not agreed to do.
        </p>
      </div>

      {error ? (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <div className="grid gap-3 lg:grid-cols-2">
        <article className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4">
          <div className="flex items-start justify-between gap-3">
            <span className="grid size-9 place-items-center rounded-xl bg-primary/10 text-primary">
              <Megaphone className="size-4" aria-hidden />
            </span>
            <Chip tone="muted">Free</Chip>
          </div>
          <div>
            <h3 className="text-sm font-semibold">Plan it yourself</h3>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">
              Name the campaign, pick the channels, set a planned budget and share the tracked link. Atai records what
              arrives; it never posts, sends or spends for you.
            </p>
          </div>
          <Button type="button" variant="outline" size="sm" className="mt-auto self-start" onClick={() => onPlan("manual")}>
            Plan a campaign
            <ArrowRight className="ml-1 size-3.5" aria-hidden />
          </Button>
        </article>

        <article className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4">
          <div className="flex items-start justify-between gap-3">
            <span className="grid size-9 place-items-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <Sparkles className="size-4" aria-hidden />
            </span>
            {seoPurchase ? (
              <Chip tone="success">
                <BadgeCheck className="size-3" aria-hidden />
                Owned
              </Chip>
            ) : seoOffer ? (
              <Chip tone="primary">{seoOffer.creditsPrice.toLocaleString()} credits</Chip>
            ) : (
              <Chip tone="muted">Not available</Chip>
            )}
          </div>

          <div>
            <h3 className="text-sm font-semibold">{seoOffer?.name ?? "SEO & Visibility Package"}</h3>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">
              {seoOffer?.description ??
                "Improve how your business ranks and how visible it is in search. This package is not open for purchase right now."}
            </p>
          </div>

          {seoOffer ? (
            <ul className="flex flex-col gap-1.5 text-sm text-muted-foreground">
              <li className="flex items-start gap-2">
                <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
                {seoOffer.blogPostCredits} blog posts you write in the Atai Blog Studio
              </li>
              {seoOffer.expertPostIncluded ? (
                <li className="flex items-start gap-2">
                  <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
                  One article written by the Atai team, within {seoOffer.expertPostSlaDays} business days
                </li>
              ) : null}
              <li className="flex items-start gap-2">
                <Coins className="mt-0.5 size-3.5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden />
                Every post goes to review before it is published
              </li>
            </ul>
          ) : null}

          {seoPurchase ? (
            <div className="mt-auto flex flex-col gap-2 border-t border-border pt-3">
              <p className="text-xs text-muted-foreground">
                {postCredits} of {seoPurchase.blogPostCredits} post credits left
                {postCredits === 0 ? " — every post on this package has been submitted." : "."}
              </p>
              <p className="text-xs text-muted-foreground">{expertCopy(seoPurchase)}</p>
              <Button
                type="button"
                size="sm"
                variant={postCredits > 0 ? "default" : "outline"}
                className="self-start"
                onClick={() => onPlan("seo_package")}
              >
                Plan the SEO campaign
                <ArrowRight className="ml-1 size-3.5" aria-hidden />
              </Button>
            </div>
          ) : seoOffer ? (
            <Button
              type="button"
              size="sm"
              className="mt-auto self-start"
              disabled={buying}
              onClick={() => void buy()}
            >
              {buying ? (
                <Loader2 className="mr-1 size-3.5 animate-spin" aria-hidden />
              ) : (
                <Coins className="mr-1 size-3.5" aria-hidden />
              )}
              Buy for {seoOffer.creditsPrice.toLocaleString()} credits
            </Button>
          ) : null}
        </article>
      </div>
    </section>
  )
}
