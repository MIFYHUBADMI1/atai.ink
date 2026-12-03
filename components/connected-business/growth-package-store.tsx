"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import useSWR from "swr"
import {
  ArrowRight,
  BadgeCheck,
  BookOpen,
  Coins,
  Loader2,
  Mail,
  Search,
  Sparkles,
  TrendingUp,
  Users,
} from "lucide-react"
import { toast } from "sonner"

import { Chip } from "@/components/connected-business/page-ui"
import {
  PromotionLockNote,
  PromotionStatusChip,
  usePromotionClock,
} from "@/components/connected-business/promotion-banner"
import { buttonVariants, Button } from "@/components/ui/button"
import { jsonFetcher, postJson, type ApiError } from "@/lib/client/api"
import { formatPromotionDate } from "@/lib/types/promotions"
import type {
  GrowthPackageOfferView,
  GrowthPackageOverviewView,
  GrowthPackagePurchaseView,
} from "@/lib/types/growth-packages"

/**
 * The growth packages, opened in place from the onboarding step and the growth
 * page.
 *
 * A package is the product: the price and every inclusion come from the admin
 * catalogue (`/admin/growth-packages`), never from this file. Buying it is what
 * grants the blog post credits, so the buyer lands in the Blog Studio straight
 * away — the place the work they just paid for actually happens.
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

function inclusions(pkg: GrowthPackageOfferView): Array<{ icon: typeof BookOpen; text: string }> {
  const rows: Array<{ icon: typeof BookOpen; text: string }> = []
  if (pkg.blogPostCredits > 0) {
    rows.push({
      icon: BookOpen,
      text: `Up to ${pkg.blogPostCredits} blog posts you write in the Atai Blog Studio`,
    })
  }
  if (pkg.seoOptimisations > 0) {
    rows.push({ icon: Search, text: `${pkg.seoOptimisations} search-engine optimisation passes` })
  }
  if (pkg.visibilityLiftPercent > 0) {
    rows.push({
      icon: TrendingUp,
      text: `A visibility target of up to ${pkg.visibilityLiftPercent}% across search and AI answers`,
    })
  }
  if (pkg.expertPostIncluded) {
    rows.push({
      icon: Users,
      text: `One article written by the Atai team, within ${pkg.expertPostSlaDays} business days`,
    })
  }
  rows.push({ icon: BadgeCheck, text: "Every post is reviewed by an Atai editor before it is published" })
  rows.push({ icon: Mail, text: "You are subscribed to the Atai blog newsletter when you buy" })
  return rows
}

export function GrowthPackageStore({
  businessId,
  initial,
  showHeading = true,
}: {
  businessId: string
  /** What the page already read, so the cards open on content. */
  initial: GrowthPackageOverviewView
  /** False when the surrounding dialog already carries the heading. */
  showHeading?: boolean
}) {
  const router = useRouter()
  const { data, mutate } = useSWR<GrowthPackageOverviewView>(
    `/api/businesses/${businessId}/growth-packages`,
    jsonFetcher,
    { fallbackData: initial },
  )
  const [buying, setBuying] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  // One key per purchase attempt: a double click or a retried request charges once.
  const [purchaseKeys, setPurchaseKeys] = useState<Record<string, string>>({})

  const packages = data?.packages ?? []
  const purchases = data?.purchases ?? []
  const promotions = data?.promotions ?? []
  const now = usePromotionClock()
  const studioHref = `/business/${businessId}/growth/studio/blog`

  async function buy(pkg: GrowthPackageOfferView) {
    const key = purchaseKeys[pkg.id] ?? crypto.randomUUID()
    // Keep the key before the request: a lost response must be retried with the
    // same key, or the ledger cannot tell the retry from a second purchase.
    setPurchaseKeys((current) => (current[pkg.id] ? current : { ...current, [pkg.id]: key }))
    setBuying(pkg.id)
    setError(null)
    try {
      const result = await postJson<{ purchase: GrowthPackagePurchaseView }>(
        `/api/businesses/${businessId}/growth-packages/${pkg.id}/purchase`,
        { idempotencyKey: key },
      )
      // The purchase is already paid; a failed re-read must not make it look
      // like the purchase failed. The next poll or reopen will catch up.
      await mutate().catch(() => undefined)
      setPurchaseKeys((current) => {
        const next = { ...current }
        delete next[pkg.id]
        return next
      })
      const endsAt = result.purchase.promotionEndsAt
      toast.success(`${pkg.name} is yours.`, {
        description: endsAt
          ? `${pkg.blogPostCredits} post credits are ready in the Blog Studio. Your promotion runs until ${formatPromotionDate(endsAt)}.`
          : `${pkg.blogPostCredits} post credits are ready in the Blog Studio.`,
      })
      // Stay on the card so the countdown and the repurchase lock are visible;
      // the card's own link is the way into the studio.
      setBuying(null)
      // The onboarding step outside this dialog reads its own server data, so
      // refresh it too or the step would still look unstarted after closing.
      router.refresh()
    } catch (e) {
      // A 402 already opened the credits gate; anything else is said here.
      setError(e instanceof Error ? e.message : "The purchase did not go through.")
      if ((e as ApiError).code === "PROMOTION_ACTIVE") {
        // The card was stale: re-read so it shows the running window instead
        // of offering the same purchase again.
        void mutate()
      }
      setBuying(null)
    }
  }

  return (
    <section className="flex flex-col gap-3">
      {showHeading ? (
        <div>
          <h2 className="text-sm font-semibold">Growth packages</h2>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            A package includes blog posts you write in the Atai Blog Studio. Every post is reviewed by an editor before
            it is published, and some packages also include one article written by the Atai team.
          </p>
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      {packages.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border px-4 py-6 text-sm text-muted-foreground">
          No package is on sale right now.
        </p>
      ) : (
        <div className={packages.length > 1 ? "grid gap-4 md:grid-cols-2" : "grid gap-4"}>
          {packages.map((pkg) => {
            const purchase = purchases.find((row) => row.packageId === pkg.id) ?? null
            const activePromotion = promotions.find((row) => row.packageId === pkg.id && row.endsAt > now) ?? null
            const latestPromotion = promotions.find((row) => row.packageId === pkg.id) ?? null
            const remaining = purchase?.blogPostCreditsRemaining ?? 0
            const windowEnded = purchase?.promotionEndsAt != null && purchase.promotionEndsAt <= now
            const endedAt = latestPromotion?.endsAt ?? purchase?.promotionEndsAt ?? null
            return (
              <article key={pkg.id} className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 sm:p-5">
                <div className="flex items-start justify-between gap-3">
                  <span className="grid size-9 place-items-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                    <Sparkles className="size-4" aria-hidden />
                  </span>
                  {activePromotion ? (
                    <PromotionStatusChip promotion={activePromotion} now={now} />
                  ) : purchase ? (
                    <Chip tone="success">
                      <BadgeCheck className="size-3" aria-hidden />
                      Owned
                    </Chip>
                  ) : (
                    <Chip tone="primary">{pkg.creditsPrice.toLocaleString()} credits</Chip>
                  )}
                </div>

                <div>
                  <h3 className="text-sm font-semibold">{pkg.name}</h3>
                  <p className="mt-1 text-sm leading-6 text-muted-foreground">{pkg.description}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Promotion runs for {pkg.durationDays} day{pkg.durationDays === 1 ? "" : "s"} from purchase.
                  </p>
                </div>

                <ul className="flex flex-col gap-1.5 text-sm text-muted-foreground">
                  {inclusions(pkg).map((row) => (
                    <li key={row.text} className="flex items-start gap-2">
                      <row.icon className="mt-0.5 size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
                      <span>{row.text}</span>
                    </li>
                  ))}
                </ul>

                {activePromotion ? (
                  <div className="mt-auto flex flex-col gap-2 border-t border-border pt-3">
                    <PromotionLockNote promotion={activePromotion} now={now} />
                    {purchase ? (
                      <p className="text-xs text-muted-foreground">
                        {remaining} of {purchase.blogPostCredits} post credits left. {expertCopy(purchase)}
                      </p>
                    ) : null}
                    <Link href={studioHref} className={`${buttonVariants({ size: "sm" })} self-start`}>
                      {remaining > 0 ? "Write your first post" : "Open the Blog Studio"}
                      <ArrowRight className="ml-1 size-3.5" aria-hidden />
                    </Link>
                  </div>
                ) : purchase ? (
                  <div className="mt-auto flex flex-col gap-2 border-t border-border pt-3">
                    <p className="text-xs text-muted-foreground">
                      {remaining} of {purchase.blogPostCredits} post credits left
                      {remaining === 0 ? " — every post on this package has been submitted." : "."}
                    </p>
                    <p className="text-xs text-muted-foreground">{expertCopy(purchase)}</p>
                    {endedAt ? (
                      <p className="text-xs text-muted-foreground">
                        Your last promotion ended {formatPromotionDate(endedAt)}.
                      </p>
                    ) : null}
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={studioHref} className={buttonVariants({ size: "sm" })}>
                        {remaining > 0 ? "Write your first post" : "Open the Blog Studio"}
                        <ArrowRight className="ml-1 size-3.5" aria-hidden />
                      </Link>
                      {windowEnded ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={buying === pkg.id}
                          onClick={() => void buy(pkg)}
                        >
                          {buying === pkg.id ? (
                            <Loader2 className="mr-1 size-3.5 animate-spin" aria-hidden />
                          ) : (
                            <Coins className="mr-1 size-3.5" aria-hidden />
                          )}
                          Start a new promotion — {pkg.creditsPrice.toLocaleString()} credits
                        </Button>
                      ) : null}
                    </div>
                  </div>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    className="mt-auto self-start"
                    disabled={buying === pkg.id}
                    onClick={() => void buy(pkg)}
                  >
                    {buying === pkg.id ? (
                      <Loader2 className="mr-1 size-3.5 animate-spin" aria-hidden />
                    ) : (
                      <Coins className="mr-1 size-3.5" aria-hidden />
                    )}
                    Buy for {pkg.creditsPrice.toLocaleString()} credits
                  </Button>
                )}
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}
