import "server-only"

import type { Actor } from "@/lib/business/permissions"
import {
  createCampaign,
  listCampaigns,
  updateCampaignStatus,
} from "@/lib/marketing/campaigns/service"
import type { CampaignChannel, CampaignKind, CampaignStatus } from "@/lib/types/db"
import { isCampaignKind } from "@/lib/types/db"
import { PACKAGE_KIND_FOR_CAMPAIGN } from "@/lib/types/growth-packages"
import { AppError } from "@/lib/errors"

import { resolveBusinessAnchorProject } from "./anchor"
import { toCampaignView, type CampaignView } from "./campaign-view"
import { packageReadyFor } from "./growth-packages"

export type { CampaignView } from "./campaign-view"

/**
 * Campaigns, addressed by business.
 *
 * The campaign store is project-scoped (`lib/marketing/campaigns/service.ts`),
 * and a connected business has no project surface. These functions are the one
 * bridge: authorise the member, resolve the anchor project, and hand the
 * project's owning account to the store — a member passing their own id would
 * write a campaign the owner never sees.
 *
 * Nothing here sends, posts or spends. A campaign is a plan the founder
 * launches; Atai tracks what the link brings back.
 */

/**
 * A draft is a plan, not a launch; a cancelled campaign is a plan the founder
 * abandoned. Everything else has actually gone live at least once.
 */
/** The anchor project's campaigns, for a page that has already authorised the
 *  caller. Read-only and free. */
export async function campaignsForProject(projectId: string): Promise<CampaignView[]> {
  const campaigns = await listCampaigns(projectId, { limit: 50 })
  return campaigns.map(toCampaignView)
}

export async function listCampaignsForBusiness(input: {
  businessId: string
  actor: Actor
}): Promise<CampaignView[]> {
  const { project } = await resolveBusinessAnchorProject({
    businessId: input.businessId,
    actor: input.actor,
    permission: "growth.read",
  })
  const campaigns = await listCampaigns(project.id)
  return campaigns.map(toCampaignView)
}

export async function createCampaignForBusiness(input: {
  businessId: string
  actor: Actor
  name: string
  /** `manual` unless the caller picked a package campaign type. */
  kind?: CampaignKind
  objective?: string
  channels?: CampaignChannel[]
  plannedBudgetCents?: number | null
  utmCampaign?: string | null
  startDate?: number | null
  endDate?: number | null
  notes?: string
}): Promise<CampaignView> {
  const { project, ownerId } = await resolveBusinessAnchorProject({
    businessId: input.businessId,
    actor: input.actor,
    permission: "growth.publish",
  })

  const kind: CampaignKind = isCampaignKind(input.kind) ? input.kind : "manual"
  let packageId: string | null = null
  if (kind !== "manual") {
    // A package campaign is a promise Atai owes work. It cannot be planned
    // before the package is bought — the store alone cannot check that.
    const packageKind = PACKAGE_KIND_FOR_CAMPAIGN[kind]
    if (!packageKind) throw new AppError("VALIDATION", "That campaign type is not available.", 422)
    const readiness = await packageReadyFor(input.businessId, packageKind)
    if (!readiness.purchased) {
      throw new AppError("VALIDATION", "Buy the package before starting this campaign type.", 402)
    }
    packageId = readiness.purchase?.packageId ?? null
  }

  const created = await createCampaign({
    userId: ownerId,
    projectId: project.id,
    name: input.name,
    kind,
    packageId,
    objective: input.objective,
    channels: input.channels,
    plannedBudgetCents: input.plannedBudgetCents ?? null,
    utmCampaign: input.utmCampaign ?? null,
    startDate: input.startDate ?? null,
    endDate: input.endDate ?? null,
    notes: input.notes,
    origin: "user_created",
  })
  return toCampaignView(created)
}

export async function setCampaignStatusForBusiness(input: {
  businessId: string
  actor: Actor
  campaignId: string
  status: CampaignStatus
}): Promise<CampaignView> {
  const { project, ownerId } = await resolveBusinessAnchorProject({
    businessId: input.businessId,
    actor: input.actor,
    permission: "growth.publish",
  })
  const updated = await updateCampaignStatus({
    userId: ownerId,
    projectId: project.id,
    campaignId: input.campaignId,
    status: input.status,
  })
  return toCampaignView(updated)
}
