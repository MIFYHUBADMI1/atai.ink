import "server-only"

import type { Actor } from "@/lib/business/permissions"
import {
  createCampaign,
  listCampaigns,
  updateCampaignStatus,
} from "@/lib/marketing/campaigns/service"
import type { CampaignChannel, CampaignStatus } from "@/lib/types/db"

import { resolveBusinessAnchorProject } from "./anchor"
import { toCampaignView, type CampaignView } from "./campaign-view"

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
  const created = await createCampaign({
    userId: ownerId,
    projectId: project.id,
    name: input.name,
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
