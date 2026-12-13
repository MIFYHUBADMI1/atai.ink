/**
 * Client-safe plan limits.
 *
 * The published catalog stores the full entitlement snapshot. A customer card
 * only needs the limits and capability flags, so this is the one projection
 * both the DB catalog and the code catalog use. Keeping it out of the
 * entitlement service means a Client Component never imports authorization
 * code just to render "1 App".
 */

import type { PlanBase } from "@/lib/billing/catalog/plans"
import type { EntitlementSet } from "@/lib/billing/entitlements/types"

export interface SubscriptionPlanLimits {
  businesses: number | "unlimited"
  productionApps: number | "unlimited"
  subdomains: number
  customDomains: number
  infraDefault: string | null
  infraMax: string | null
  monthlyCredits: number | null
  computePriority: boolean
  cofounderTier: string
  teams: string
  teamCustomization: boolean
  marketing: {
    seo: boolean
    content: boolean
    ads: boolean
    automation: boolean
    socialPublish: boolean
    knowledgeBase: boolean
  }
  bi: {
    financial: boolean
    analytics: boolean
    competitionMonitoring: boolean
    multiBusiness: boolean
    customerInsights: boolean
    knowledgeBase: boolean
  }
  education: { paths: boolean; lessons: "selected" | "full"; playbooks: boolean }
  support: string
  agents: { start: boolean; scout: boolean; optimize: boolean; watch: boolean; brief: boolean }
  availability: { agents: boolean; marketingAutomation: boolean; knowledgeBase: boolean }
}

function count(value: unknown): number | "unlimited" {
  if (value === "unlimited") return "unlimited"
  if (typeof value !== "number" || !Number.isFinite(value)) return 0
  return Math.max(0, Math.trunc(value))
}

function number(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0
  return Math.max(0, Math.trunc(value))
}

function bool(value: unknown): boolean {
  return value === true
}

export function planLimitsFromBase(
  base: PlanBase,
  monthlyCredits: number | null,
): SubscriptionPlanLimits {
  return {
    businesses: count(base.businesses),
    productionApps: count(base.productionApps),
    subdomains: number(base.subdomains),
    customDomains: number(base.customDomains),
    infraDefault: base.infraDefault,
    infraMax: base.infraMax,
    monthlyCredits,
    computePriority: bool(base.computePriority),
    cofounderTier: base.cofounderTier,
    teams: base.teams,
    teamCustomization: bool(base.teamCustomization),
    marketing: { ...base.marketing },
    bi: { ...base.bi },
    education: { ...base.education },
    support: base.support,
    agents: { ...base.agents },
    availability: { ...base.availability },
  }
}

export function planLimitsFromEntitlement(
  snapshot: Partial<EntitlementSet> | null | undefined,
): SubscriptionPlanLimits | undefined {
  if (!snapshot) return undefined
  const marketing = snapshot.marketing
  const bi = snapshot.bi
  const education = snapshot.education
  const agents = snapshot.ai?.agents
  const availability = snapshot.availability

  return {
    businesses: count(snapshot.businesses?.max),
    productionApps: count(snapshot.productionApps?.max),
    subdomains: number(snapshot.subdomains?.max),
    customDomains: number(snapshot.customDomainsIncluded?.max),
    infraDefault: snapshot.infra?.defaultTier ?? null,
    infraMax: snapshot.infra?.maxTier ?? null,
    monthlyCredits:
      typeof snapshot.credits?.monthlyGrant === "number" ? snapshot.credits.monthlyGrant : null,
    computePriority: bool(snapshot.infra?.computePriority),
    cofounderTier: snapshot.ai?.cofounderTier ?? "limited",
    teams: snapshot.ai?.teams ?? "none",
    teamCustomization: bool(snapshot.ai?.teamCustomization),
    marketing: {
      seo: bool(marketing?.seo),
      content: bool(marketing?.content),
      ads: bool(marketing?.ads),
      automation: bool(marketing?.automation),
      socialPublish: bool(marketing?.socialPublish),
      knowledgeBase: bool(marketing?.knowledgeBase),
    },
    bi: {
      financial: bool(bi?.financial),
      analytics: bool(bi?.analytics),
      competitionMonitoring: bool(bi?.competitionMonitoring),
      multiBusiness: bool(bi?.multiBusiness),
      customerInsights: bool(bi?.customerInsights),
      knowledgeBase: bool(bi?.knowledgeBase),
    },
    education: {
      paths: bool(education?.paths),
      lessons: education?.lessons === "full" ? "full" : "selected",
      playbooks: bool(education?.playbooks),
    },
    support: snapshot.support ?? "community",
    agents: {
      start: bool(agents?.start),
      scout: bool(agents?.scout),
      optimize: bool(agents?.optimize),
      watch: bool(agents?.watch),
      brief: bool(agents?.brief),
    },
    availability: {
      agents: bool(availability?.agents),
      marketingAutomation: bool(availability?.marketingAutomation),
      knowledgeBase: bool(availability?.knowledgeBase),
    },
  }
}
