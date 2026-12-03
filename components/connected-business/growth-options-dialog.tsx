"use client"

import { useState, type ComponentProps } from "react"
import { useRouter } from "next/navigation"
import useSWR from "swr"
import { ArrowLeft, ChevronRight, Megaphone, SearchCheck } from "lucide-react"

import { AdPackages } from "@/components/connected-business/ad-packages"
import { GrowthPackageStore } from "@/components/connected-business/growth-package-store"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { jsonFetcher } from "@/lib/client/api"
import type { AdPackageOfferView } from "@/lib/connected-business/ads-packages"
import type { PromotionView } from "@/lib/types/promotions"
import type { GrowthPackageOverviewView } from "@/lib/types/growth-packages"

type TriggerVariant = ComponentProps<typeof Button>["variant"]
type TriggerSize = ComponentProps<typeof Button>["size"]

/** The two kinds of growth a founder can buy work for. */
export type GrowthOption = "seo" | "audience"

interface AdPackagesPayload {
  packages: AdPackageOfferView[]
  promotions?: PromotionView[]
  businessName?: string
  siteUrl?: string | null
  canBuy?: boolean
}

/**
 * The growth options, opened in place.
 *
 * Step 4 is the marketing/growth step, not a single tactic, so the modal first
 * asks which kind of growth the founder wants — search visibility or a wider
 * audience — and then shows the packages that do that work. The stores fetch
 * and charge exactly as they do everywhere else; this component only supplies
 * the selector and the frame.
 */
export function GrowthOptionsDialog({
  businessId,
  businessName = "",
  siteUrl = null,
  canBuy = false,
  growth,
  initialOption = null,
  triggerLabel,
  triggerVariant = "default",
  triggerSize = "sm",
  triggerClassName,
}: {
  businessId: string
  /** What the page already read, so the cards open on content. */
  growth?: GrowthPackageOverviewView | null
  /** Open straight on one option; step 4 opens on the selector. */
  initialOption?: GrowthOption | null
  businessName?: string
  siteUrl?: string | null
  canBuy?: boolean
  triggerLabel: string
  triggerVariant?: TriggerVariant
  triggerSize?: TriggerSize
  triggerClassName?: string
}) {
  const [open, setOpen] = useState(false)
  const [option, setOption] = useState<GrowthOption | null>(initialOption)
  const router = useRouter()

  const { data: growthData, error: growthError } = useSWR<GrowthPackageOverviewView>(
    open ? `/api/businesses/${businessId}/growth-packages` : null,
    jsonFetcher,
    { fallbackData: growth ?? undefined },
  )
  const { data: adData, error: adError, mutate: mutateAds } = useSWR<AdPackagesPayload>(
    open && option === "audience" ? `/api/businesses/${businessId}/ad-packages` : null,
    jsonFetcher,
  )

  function changeOpen(next: boolean) {
    setOpen(next)
    // Opening lands on the option this page asked for (the running promotion
    // when there is one); closing clears the choice for the next visit.
    setOption(next ? initialOption : null)
  }

  const title =
    option === "seo" ? "Improve SEO visibility" : option === "audience" ? "Grow your user base" : "Grow your business"
  const description =
    option === "seo"
      ? "Blog posts for the Atai blog, search-engine optimisation and, on some packages, an article from the Atai team."
      : option === "audience"
        ? "Reach new people, win attention and bring visitors back with campaigns crafted by Atai's team."
        : "Choose what you want to grow first. Each option shows the packages that do that work."

  return (
    <>
      <Button
        type="button"
        variant={triggerVariant}
        size={triggerSize}
        className={triggerClassName}
        onClick={() => setOpen(true)}
      >
        {triggerLabel}
        <ChevronRight className="ml-1 size-4" aria-hidden />
      </Button>

      <Dialog open={open} onOpenChange={changeOpen}>
        <DialogContent className="w-[calc(100vw-1rem)] max-w-[calc(100vw-1rem)] gap-0 overflow-hidden p-0 sm:max-w-3xl">
          <div className="flex max-h-[92svh] flex-col">
            <div className="min-w-0 flex-1 overflow-y-auto p-4 sm:p-6">
              <DialogHeader className="pr-8">
                <DialogTitle className="text-lg sm:text-xl">{title}</DialogTitle>
                <DialogDescription>{description}</DialogDescription>
              </DialogHeader>

              {option === null ? (
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <OptionCard
                    icon={SearchCheck}
                    title="Improve SEO visibility"
                    detail="Blog posts for the Atai blog, search-engine optimisation and an expert article on some packages."
                    onClick={() => setOption("seo")}
                  />
                  <OptionCard
                    icon={Megaphone}
                    title="Grow your user base"
                    detail="Reach new people, win attention and bring visitors back with campaigns crafted by Atai's team."
                    onClick={() => setOption("audience")}
                  />
                </div>
              ) : (
                <div className="mt-4 flex flex-col gap-3">
                  <button
                    type="button"
                    onClick={() => setOption(null)}
                    className="inline-flex w-fit items-center gap-1.5 text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                  >
                    <ArrowLeft className="size-3.5" aria-hidden />
                    All options
                  </button>

                  {option === "seo" ? (
                    growthData ? (
                      <GrowthPackageStore businessId={businessId} initial={growthData} showHeading={false} />
                    ) : growthError ? (
                      <LoadError message="The packages could not be loaded. Close this and try again." />
                    ) : (
                      <LoadingSkeleton />
                    )
                  ) : adData ? (
                    adData.packages.length > 0 ? (
                      <AdPackages
                        businessId={businessId}
                        businessName={adData.businessName || businessName}
                        packages={adData.packages}
                        promotions={adData.promotions ?? []}
                        siteUrl={adData.siteUrl ?? siteUrl}
                        canBuy={adData.canBuy ?? canBuy}
                        onPurchased={() => {
                          void mutateAds()
                          router.refresh()
                        }}
                      />
                    ) : (
                      <p className="rounded-xl border border-dashed border-border px-4 py-6 text-sm text-muted-foreground">
                        No advertising package is on sale right now.
                      </p>
                    )
                  ) : adError ? (
                    <LoadError message="The ad packages could not be loaded. Close this and try again." />
                  ) : (
                    <LoadingSkeleton />
                  )}
                </div>
              )}
            </div>

            <DialogFooter className="mx-0 mb-0">
              <DialogClose render={<Button type="button" variant="outline" className="w-full sm:w-auto" />}>
                Close
              </DialogClose>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}

function OptionCard({
  icon: Icon,
  title,
  detail,
  onClick,
}: {
  icon: typeof SearchCheck
  title: string
  detail: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex min-w-0 flex-col items-start gap-3 rounded-xl border border-border bg-background p-4 text-left transition-colors hover:border-primary/40 hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary">
        <Icon className="size-5" aria-hidden />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold">{title}</span>
        <span className="mt-1 block text-xs leading-5 text-muted-foreground">{detail}</span>
      </span>
      <span className="mt-auto inline-flex items-center gap-1 text-xs font-medium text-primary">
        See packages
        <ChevronRight className="size-3.5" aria-hidden />
      </span>
    </button>
  )
}

function LoadError({ message }: { message: string }) {
  return (
    <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
      {message}
    </p>
  )
}

function LoadingSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-busy="true" aria-label="Loading packages">
      <div className="h-4 w-40 animate-pulse rounded bg-muted" />
      <div className="h-28 animate-pulse rounded-xl bg-muted" />
    </div>
  )
}
