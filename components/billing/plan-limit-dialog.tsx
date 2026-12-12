"use client"

import { useEffect, useState } from "react"

import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { PLAN_LIMIT_EVENT, type PlanLimitDetail } from "@/lib/client/plan-limit"

import { LockedFeaturePage, featureNameFromTitle, hasFeatureCopy } from "./locked-feature"

/**
 * The pure mapping from a refusal to the cover's props, kept separate so it is
 * testable without a DOM. A named capability reuses its selling copy; anything
 * else gets one honest line and a generic "See plans" action.
 */
export function planLimitCover(detail: PlanLimitDetail) {
  const message = detail.message
  const feature = message ? featureNameFromTitle(message) : "This feature"
  const mapped = hasFeatureCopy(feature)
  return {
    feature: mapped ? feature : "This feature",
    requiredPlan: mapped ? undefined : "A higher plan",
    title: mapped ? undefined : "This action needs a higher plan",
    description: mapped ? undefined : message ?? "Your current plan does not include this action.",
    reason: mapped ? message : undefined,
    plans: mapped ? undefined : [],
    primaryLabel: mapped ? undefined : "See plans",
  }
}

/**
 * The cover for an action, not a page.
 *
 * `unwrap` in `lib/client/api.ts` announces every `PLAN_LIMIT` reply on
 * `atai:plan-limit`; this listens once (mounted in the root layout) and shows
 * the same sealed cover over whatever page the founder was using. The message
 * usually names the capability ("Analytics is not included on this plan"), so
 * the tailored copy is reused; an unnamed limit falls back to one honest line.
 */
export function PlanLimitDialog() {
  const [detail, setDetail] = useState<PlanLimitDetail | null>(null)

  useEffect(() => {
    const onPlanLimit = (event: Event) => {
      const custom = event as CustomEvent<PlanLimitDetail>
      setDetail(custom.detail ?? {})
    }
    window.addEventListener(PLAN_LIMIT_EVENT, onPlanLimit)
    return () => window.removeEventListener(PLAN_LIMIT_EVENT, onPlanLimit)
  }, [])

  const cover = detail ? planLimitCover(detail) : null
  if (!cover) return null

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next) setDetail(null)
      }}
    >
      <DialogContent className="max-h-[92dvh] w-[calc(100%-1rem)] max-w-[calc(100%-1rem)] gap-0 overflow-y-auto rounded-2xl p-0 sm:max-w-3xl">
        <DialogTitle className="sr-only">
          {cover.feature !== "This feature"
            ? `${cover.feature} needs a higher plan`
            : "This action needs a higher plan"}
        </DialogTitle>
        <LockedFeaturePage
          {...cover}
          headingLevel="h2"
          className="my-0 max-w-none rounded-none border-0 bg-transparent px-4 pb-6 pt-10 shadow-none sm:my-0 sm:rounded-none sm:px-8 sm:pb-8 sm:pt-8"
          footnote="Your current plan is unchanged. Nothing was charged or started."
        />
      </DialogContent>
    </Dialog>
  )
}
