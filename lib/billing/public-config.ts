import "server-only"

import {
  getBuildTierCosts,
  getDeploymentCosts,
  getMirrorPipelineCosts,
  getPromotionalOffers,
  getRewardSettings,
  getSeoAuditCosts,
  getVisualPricing,
} from "./runtime-config"
import { SEO_SPECIALIST_CHAT_CREDITS } from "@/lib/connected-business/seo-specialist-chat"
import { publicPromotionalOffers } from "./offers"
import type { PublicBillingConfig } from "./public-config-types"

/**
 * One read of the billing authority for public marketing/help surfaces.
 * Every number is admin-configurable; pages must not repeat these values.
 */
export async function getPublicBillingConfig(): Promise<PublicBillingConfig> {
  const [rewards, buildTierCosts, mirrorPipelineCosts, deploymentCosts, visualPricing, seoAuditCosts, offers] = await Promise.all([
    getRewardSettings(),
    getBuildTierCosts(),
    getMirrorPipelineCosts(),
    getDeploymentCosts(),
    getVisualPricing(),
    getSeoAuditCosts(),
    getPromotionalOffers(),
  ])

  return {
    rewards,
    buildTierCosts,
    mirrorPipelineCosts,
    deploymentCosts,
    seoAuditCosts,
    aiMessageCosts: { seoSpecialist: SEO_SPECIALIST_CHAT_CREDITS },
    visualPricing,
    offers: publicPromotionalOffers(offers),
  }
}
