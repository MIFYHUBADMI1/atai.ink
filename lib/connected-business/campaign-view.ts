/**
 * The campaign shape the browser sees, and the one rule for "launched".
 *
 * Kept free of `server-only` so the launch panel and the API share one type:
 * the dialog must never invent a field the route does not return, and the
 * roadmap's completion rule must be the same one the page applies.
 */

import { buildTrackedUrl, channelToUtmMedium, slugify } from "@/lib/marketing/campaigns/utm"
import type { CampaignChannel, CampaignDoc, CampaignKind, CampaignStatus } from "@/lib/types/db"

export interface CampaignView {
  id: string
  name: string
  objective: string
  channels: CampaignChannel[]
  status: CampaignStatus
  /** `manual` for every row written before package campaigns existed. */
  kind: CampaignKind
  packageId: string | null
  plannedBudgetCents: number | null
  utmCampaign: string | null
  startDate: number | null
  endDate: number | null
  createdAt: number
  updatedAt: number
}

export const CAMPAIGN_CHANNELS: readonly CampaignChannel[] = [
  "email",
  "social",
  "content",
  "seo",
  "referral",
  "other",
]

export const CAMPAIGN_CHANNEL_LABELS: Record<CampaignChannel, string> = {
  email: "Email",
  social: "Social",
  content: "Content",
  seo: "Search",
  referral: "Referral",
  other: "Other",
}

export function toCampaignView(doc: CampaignDoc): CampaignView {
  return {
    id: doc.id,
    name: doc.name,
    objective: doc.objective,
    channels: doc.channels,
    status: doc.status,
    kind: doc.kind ?? "manual",
    packageId: doc.packageId ?? null,
    plannedBudgetCents: doc.plannedBudgetCents,
    utmCampaign: doc.utmCampaign,
    startDate: doc.startDate,
    endDate: doc.endDate,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  }
}

/**
 * A draft is a plan, not a launch; a cancelled campaign is a plan the founder
 * abandoned. Everything else has actually gone live at least once.
 */
export function campaignCountsAsLaunched(status: CampaignStatus): boolean {
  return status !== "draft" && status !== "cancelled"
}

/** The tracked link for a campaign, or null when the site address is unusable. */
export function trackedLinkFor(
  campaign: Pick<CampaignView, "name" | "channels" | "utmCampaign">,
  siteUrl: string | null,
): string | null {
  if (!siteUrl) return null
  const channel = campaign.channels[0] ?? "other"
  const result = buildTrackedUrl(siteUrl, {
    utmSource: channel,
    utmMedium: channelToUtmMedium(channel),
    utmCampaign: campaign.utmCampaign ?? slugify(campaign.name),
  })
  return result.url
}

