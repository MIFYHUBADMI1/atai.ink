"use client"

import { useState, type ComponentProps } from "react"
import useSWR from "swr"
import { ChevronRight } from "lucide-react"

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
import type { GrowthPackageOverviewView } from "@/lib/types/growth-packages"

type TriggerVariant = ComponentProps<typeof Button>["variant"]
type TriggerSize = ComponentProps<typeof Button>["size"]

/**
 * The growth packages, opened in place.
 *
 * Step 4 of the onboarding roadmap needs a growth package before the founder
 * can start the marketing work. Sending them to a separate page to buy one is a
 * detour, so the same store opens here instead. The store still fetches and
 * charges exactly as it does everywhere else; this component only supplies the
 * frame.
 */
export function GrowthPackagesDialog({
  businessId,
  growth,
  triggerLabel,
  triggerVariant = "default",
  triggerSize = "sm",
  triggerClassName,
}: {
  businessId: string
  /** What the page already read, so the cards open on content. */
  growth?: GrowthPackageOverviewView | null
  triggerLabel: string
  triggerVariant?: TriggerVariant
  triggerSize?: TriggerSize
  triggerClassName?: string
}) {
  const [open, setOpen] = useState(false)
  const { data, error } = useSWR<GrowthPackageOverviewView>(
    open ? `/api/businesses/${businessId}/growth-packages` : null,
    jsonFetcher,
    { fallbackData: growth ?? undefined },
  )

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

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="w-[calc(100vw-1rem)] max-w-[calc(100vw-1rem)] gap-0 overflow-hidden p-0 sm:max-w-3xl">
          <div className="flex max-h-[92svh] flex-col">
            <div className="min-w-0 flex-1 overflow-y-auto p-4 sm:p-6">
              <DialogHeader className="pr-8">
                <DialogTitle className="text-lg sm:text-xl">Growth packages</DialogTitle>
                <DialogDescription>
                  Blog posts for the Atai blog, search-engine optimisation and, on some packages, an article from the
                  Atai team. Every post is reviewed by an editor before it is published.
                </DialogDescription>
              </DialogHeader>

              <div className="mt-4">
                {data ? (
                  <GrowthPackageStore businessId={businessId} initial={data} />
                ) : error ? (
                  <p
                    role="alert"
                    className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive"
                  >
                    The packages could not be loaded. Close this and try again.
                  </p>
                ) : (
                  <div className="flex flex-col gap-3" aria-busy="true" aria-label="Loading packages">
                    <div className="h-4 w-40 animate-pulse rounded bg-muted" />
                    <div className="h-28 animate-pulse rounded-xl bg-muted" />
                  </div>
                )}
              </div>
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
