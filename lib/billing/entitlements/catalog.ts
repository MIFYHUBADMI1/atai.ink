/**
 * Atai — Plan catalog & entitlement computation (Phase 3).
 *
 * This is the entitlement projection of the single plan catalog in
 * `lib/billing/catalog/plans.ts`. It is the source of entitlement truth
 * consumed by the entitlement service, while prices, grants and caps are
 * written once in the plan catalog. It deliberately does NOT replace
 * lib/billing/config.ts's billing plumbing (Dodo products, ledger types,
 * credit valuation) — it layers entitlements on top.
 *
 * @module lib/billing/entitlements/catalog
 */

import type {
  CommercialPlanId,
  EntitlementSet,
  EntitlementOp,
  EntitlementCheck,
} from "./types"
import {
  PLAN_DEFINITIONS,
  PLAN_ORDER,
  type PlanBase,
} from "@/lib/billing/catalog/plans"

export const ENTITLEMENT_VERSION = "ENT_V2"

/**
 * Approved commercial prices (USD), derived from the single plan catalog.
 * Kept as a named export for the admin/pricing surfaces that read it.
 */
export const PLAN_PRICING: Record<
  CommercialPlanId,
  { monthly: number | null; annual: number | null }
> = Object.fromEntries(
  PLAN_ORDER.map((id) => [id, PLAN_DEFINITIONS[id].pricing]),
) as Record<CommercialPlanId, { monthly: number | null; annual: number | null }>

export const POPULAR_PLAN: CommercialPlanId =
  PLAN_ORDER.find((id) => PLAN_DEFINITIONS[id].popular) ?? "growth"

/**
 * Monthly credit allocations, derived from the single plan catalog. The
 * historical name is kept for import compatibility; the amounts are final.
 */
export const PROVISIONAL_MONTHLY_CREDITS: Record<CommercialPlanId, number | null> =
  Object.fromEntries(
    PLAN_ORDER.map((id) => [id, PLAN_DEFINITIONS[id].monthlyCredits]),
  ) as Record<CommercialPlanId, number | null>

export const PLAN_BASE: Record<CommercialPlanId, PlanBase> = Object.fromEntries(
  PLAN_ORDER.map((id) => [id, PLAN_DEFINITIONS[id].base]),
) as Record<CommercialPlanId, PlanBase>

export interface BuildCounts {
  businesses: number
  productionApps: number
  subdomains: number
  customDomainsConsumed: number
}

export interface BuildOpts {
  grandfathered?: boolean
  preserveLegacyBehavior?: boolean
  legacyPlanId?: string
  /** Override the monthly grant (admin-configured). */
  monthlyGrantOverride?: number | null
}

export function buildEntitlementSet(
  planId: CommercialPlanId,
  counts: BuildCounts,
  opts: BuildOpts = {},
): EntitlementSet {
  const base = PLAN_BASE[planId]
  const isExplorer = planId === "explorer"

  // Grandfathered legacy free users keep production capability during transition.
  const preserve = !!opts.preserveLegacyBehavior
  const planningOnly = isExplorer && !preserve

  // When preserving legacy behavior, remove the artificial caps (legacy free
  // accounts had no creation cap) so existing users are never silently reduced.
  const businessMax = preserve ? "unlimited" : base.businesses
  const appMax = preserve ? "unlimited" : base.productionApps

  return {
    commercialPlanId: planId,
    legacyPlanId: opts.legacyPlanId,
    entitlementVersion: ENTITLEMENT_VERSION,
    grandfathered: !!opts.grandfathered,
    preserveLegacyBehavior: preserve,
    planningOnly,
    businesses: { max: businessMax, current: counts.businesses },
    productionApps: { max: appMax, current: counts.productionApps },
    subdomains: { max: base.subdomains, current: counts.subdomains },
    customDomainsIncluded: { max: base.customDomains, consumed: counts.customDomainsConsumed },
    infra: {
      defaultTier: base.infraDefault,
      maxTier: base.infraMax,
      storageBytes: null,
      computePriority: base.computePriority,
    },
    credits: {
      monthlyGrant:
        opts.monthlyGrantOverride !== undefined ? opts.monthlyGrantOverride : PROVISIONAL_MONTHLY_CREDITS[planId],
      planningOnlyAmount: isExplorer ? PROVISIONAL_MONTHLY_CREDITS.explorer : null,
      consumptionOrder: ["subscription", "permanent"],
    },
    ai: {
      cofounderTier: base.cofounderTier,
      teams: base.teams,
      teamCustomization: base.teamCustomization,
      agents: { ...base.agents },
    },
    operate: { ...base.operate },
    marketing: { ...base.marketing },
    bi: { ...base.bi },
    education: { ...base.education },
    support: base.support,
    availability: { ...base.availability },
  }
}


/**
 * The multi-business capability, including the pre-launch Scale/Enterprise
 * snapshots that were compiled while the capability was still copy-only.
 * An explicit compiled decision always wins; this only fills the missing case.
 */
export function multiBusinessAnalyticsIncluded(set: EntitlementSet): boolean {
  if (set.bi.multiBusiness && set.bi.analytics) return true
  return (
    set.access?.accessMultiBusinessAnalytics === undefined &&
    set.bi.analytics &&
    (set.commercialPlanId === "scale" || set.commercialPlanId === "enterprise")
  )
}

function allow(): EntitlementCheck {
  return { allowed: true }
}

function deny(code: string, reason: string): EntitlementCheck {
  return { allowed: false, code, reason }
}

/**
 * Pure authorization decision. Given an EntitlementSet and an operation,
 * returns whether it is permitted. This is the single place plan semantics
 * are interpreted — keep it exhaustive and side-effect free.
 */
export function checkEntitlement(
  set: EntitlementSet,
  op: EntitlementOp,
  ctx?: {
    agent?: "start" | "scout" | "optimize" | "watch" | "brief"
    /** A rebuild of an app that already exists does not spend another slot. */
    hasExistingProductionApp?: boolean
  },
): EntitlementCheck {
  // A compiled capability decision wins before any legacy plan rule. `false`
  // denies; `true` continues into the normal operation checks so limits and
  // availability still apply.
  if (set.access?.[op] === false) {
    return deny(
      "CAPABILITY_NOT_INCLUDED",
      "This plan does not include this capability. Upgrade to use it.",
    )
  }

  switch (op) {
    case "createProject":
    case "forkProject": {
      // Planning-only is NOT a create block: Explorer may hold one planning
      // business (businesses.max = 1) so the free funnel can reach a plan.
      // Production is blocked separately, on buildProduction/deploy.
      if (set.businesses.max === "unlimited") return allow()
      if (set.businesses.current >= set.businesses.max) {
        if (set.commercialPlanId === "explorer") {
          return deny(
            "BUSINESS_LIMIT_REACHED",
            "Explorer is a planning-only plan with one business. Upgrade to Starter to run more.",
          )
        }
        return deny("BUSINESS_LIMIT_REACHED", `Your plan allows ${set.businesses.max} business(es). Upgrade to create more.`)
      }
      return allow()
    }
    case "buildProduction": {
      if (set.planningOnly) {
        return deny(
          "EXPLORER_PLANNING_ONLY",
          "Explorer is a planning-only plan. Upgrade to Starter to build, launch and host a business.",
        )
      }
      if (
        !ctx?.hasExistingProductionApp &&
        set.productionApps.max !== "unlimited" &&
        set.productionApps.current >= set.productionApps.max
      ) {
        return deny(
          "PRODUCTION_APP_LIMIT",
          `Your plan allows ${set.productionApps.max} production app(s). Upgrade to build another.`,
        )
      }
      return allow()
    }
    case "deploy":
    case "provisionDatabase":
    case "useStorage": {
      if (set.planningOnly) {
        return deny(
          "EXPLORER_PLANNING_ONLY",
          "Explorer is a planning-only plan. Upgrade to Starter to build, launch and host a business.",
        )
      }
      return allow()
    }
    case "connectSubdomain": {
      if (set.subdomains.max <= 0) return deny("SUBDOMAIN_NOT_INCLUDED", "Your plan does not include a free subdomain.")
      if (set.subdomains.current >= set.subdomains.max) return deny("SUBDOMAIN_LIMIT", "Subdomain limit reached for your plan.")
      return allow()
    }
    case "registerCustomDomain": {
      if (set.customDomainsIncluded.max <= 0) {
        return deny("CUSTOM_DOMAIN_NOT_INCLUDED", "Your plan does not include a custom domain registration.")
      }
      if (set.customDomainsIncluded.consumed >= set.customDomainsIncluded.max) {
        return deny("CUSTOM_DOMAIN_LIMIT", "Included custom-domain registrations consumed. Additional domains can be purchased separately.")
      }
      return allow()
    }
    case "useAICofounder": {
      // Every plan (incl. Explorer "limited") provides at least a limited Co-founder.
      return allow()
    }
    case "useRuntime":
    case "useSdk": {
      // Legacy snapshots have no explicit decision and keep the pre-capability
      // behaviour. A compiled plan writes `access[op] = false` to deny.
      return allow()
    }
    case "useSpecialistTeam": {
      // A review-pending or grandfathered account keeps its legacy capability
      // until an operator settles the purchased terms.
      if (set.ai.teams === "none" && !set.preserveLegacyBehavior) {
        return deny("NO_TEAMS", "Specialist teams require Premium Starter or higher.")
      }
      return allow()
    }
    case "customizeSpecialistTeam": {
      if (!set.ai.teamCustomization) {
        return deny("TEAM_CUSTOMIZATION_UNAVAILABLE", "Team customisation requires Scale or higher.")
      }
      return allow()
    }
    case "useConnectedBusiness": {
      // Missing on historical snapshots: those accounts already used the
      // surface and keep it. A compiled plan writes an explicit decision.
      if (set.operate?.connectedBusiness === false) {
        return deny(
          "CONNECTED_BUSINESS_UNAVAILABLE",
          "This plan does not include the connected-business workspace. Upgrade to operate a business you already run.",
        )
      }
      return allow()
    }
    case "useBusinessApplications": {
      if (set.operate?.applications === false) {
        return deny(
          "BUSINESS_APPLICATIONS_UNAVAILABLE",
          "This plan does not include connected-business applications. Upgrade to manage them.",
        )
      }
      return allow()
    }
    case "useBusinessMembers": {
      if (set.operate?.members === false) {
        return deny(
          "BUSINESS_MEMBERS_UNAVAILABLE",
          "This plan does not include team members for a connected business. Upgrade to invite people.",
        )
      }
      return allow()
    }
    case "useAgent": {
      const which = ctx?.agent ?? "start"
      // A snapshot published before a new kind existed has no key for it. The
      // agent toggle is all-or-nothing, so fall back to `start` rather than
      // denying a kind the plan actually includes.
      const allowed = set.ai.agents[which] ?? set.ai.agents.start
      if (!allowed) return deny("AGENT_UNAVAILABLE", `Agent ${which} is not available on this plan.`)
      // Agent snapshots compiled before the capability launched can carry
      // `availability.agents: false` while the plan already includes every
      // kind. The inclusion is the truth; the env flag is the kill switch.
      return allow()
    }
    case "useCompetitionIntel": {
      if (set.bi.competitionMonitoring) return allow()
      if (set.planningOnly) return allow() // explorer research-only path
      if (set.preserveLegacyBehavior) return allow() // unresolved historical capability
      return deny("COMPETITION_MONITORING_UNAVAILABLE", "Competition monitoring requires Growth or higher.")
    }
    case "useMarketingAutomation": {
      if (!set.marketing.automation) return deny("MARKETING_AUTOMATION_UNAVAILABLE", "Marketing automation requires Scale.")
      if (!set.availability.marketingAutomation) return deny("MARKETING_AUTOMATION_NOT_LAUNCHED", "Marketing automation is not yet available.")
      return allow()
    }
    case "publishSocial": {
      // Social launched after some subscriptions froze their entitlement
      // snapshot. The current plan ladder is the offer, so a paid plan that now
      // includes social is not locked by an old pre-launch `false`; an explicit
      // compiled denial in `access` still wins above, and Starter/Explorer stay
      // locked.
      const planSocial =
        (PLAN_BASE as Record<string, PlanBase | undefined>)[set.commercialPlanId]?.marketing.socialPublish ?? false
      return set.marketing.socialPublish || planSocial
        ? allow()
        : deny("SOCIAL_PUBLISH_UNAVAILABLE", "Social publishing requires Premium Starter or higher.")
    }
    case "useSEO":
      return set.marketing.seo ? allow() : deny("SEO_UNAVAILABLE", "SEO requires Premium Starter or higher.")
    case "accessMarketingStudio":
      return set.marketing.content
        ? allow()
        : deny("MARKETING_STUDIO_UNAVAILABLE", "Marketing Studio requires Premium Starter or higher.")
    case "useKnowledgeBase": {
      if (!set.bi.knowledgeBase) return deny("KNOWLEDGE_BASE_UNAVAILABLE", "Knowledge base requires Scale or higher.")
      if (!set.availability.knowledgeBase) return deny("KNOWLEDGE_BASE_NOT_LAUNCHED", "Knowledge base is not yet available.")
      return allow()
    }
    case "accessLearningPath":
      return set.education.paths ? allow() : deny("LEARNING_PATHS_UNAVAILABLE", "Learning paths require Growth or higher.")
    case "accessPlaybooks":
      return set.education.playbooks ? allow() : deny("PLAYBOOKS_UNAVAILABLE", "Founder playbooks require Growth or higher.")
    case "accessBI":
      return set.bi.financial ? allow() : deny("BI_UNAVAILABLE", "Business intelligence requires Premium Starter or higher.")
    case "accessMultiBusinessAnalytics":
      return multiBusinessAnalyticsIncluded(set)
        ? allow()
        : deny(
            "MULTI_BUSINESS_ANALYTICS_UNAVAILABLE",
            "Multi-business analytics requires Scale or higher.",
          )
    case "accessCustomerInsights":
      return set.bi.customerInsights && set.bi.financial && set.bi.analytics
        ? allow()
        : deny(
            "CUSTOMER_INSIGHTS_UNAVAILABLE",
            "Customer insights requires Scale or higher.",
          )
    case "accessAds":
      return set.marketing.ads ? allow() : deny("ADS_UNAVAILABLE", "Advertising requires Growth or higher.")
    default:
      return deny("UNKNOWN_OPERATION", "Unknown entitlement operation.")
  }
}
