"use client"

import { SearchCheck } from "lucide-react"

import { SeoSpecialistTrigger } from "@/components/connected-business/seo-specialist-panel"

import { SeoBriefDownloadButton, SeoCopyFindingsButton } from "@/components/connected-business/seo-export-buttons"
import { Button } from "@/components/ui/button"
import { SEO_JOURNEY_TARGET_EVENT, type SeoJourneyStageId } from "@/lib/connected-business/seo-journey"
import type { SeoBriefInput } from "@/lib/connected-business/seo-fix-brief"

/**
 * The page's only hero actions: reach the audit runner, and take the brief.
 * The runner lives inside the journey client component, so the trigger is a
 * window event the journey listens for — it always reveals Stage 01 and
 * focuses the button, even when the journey opened on a later step.
 */
export function SeoAuditHeroActions({
  hasAudit,
  briefInput,
  canRun = true,
}: {
  hasAudit: boolean
  briefInput?: SeoBriefInput | null
  canRun?: boolean
}) {
  function focusAuditRunner() {
    if (typeof window === "undefined") return
    const stage: SeoJourneyStageId = "discover"
    window.dispatchEvent(new CustomEvent(SEO_JOURNEY_TARGET_EVENT, { detail: { stage } }))
  }

  return (
    <div className="flex flex-wrap items-center gap-2 lg:justify-end">
      <SeoSpecialistTrigger />
      {briefInput ? <SeoCopyFindingsButton input={briefInput} businessId={briefInput.journey.businessId} /> : null}
      {briefInput ? <SeoBriefDownloadButton input={briefInput} businessId={briefInput.journey.businessId} /> : null}
      {canRun ? (
        <Button type="button" size="sm" onClick={focusAuditRunner}>
          <SearchCheck className="size-3.5" aria-hidden />
          {hasAudit ? "Re-run the audit" : "Run the audit"}
        </Button>
      ) : null}
    </div>
  )
}
