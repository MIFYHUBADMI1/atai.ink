/**
 * Atai — THE commercial plan catalog.
 *
 * This is the single place a plan's price, monthly credit grant, caps,
 * availability and customer-facing copy are defined. Every other billing
 * module (entitlement computation, display catalog, price book, code catalog,
 * checkout, pricing page, terms) derives from here.
 *
 * To add, remove or re-price a plan, edit this file and the `CommercialPlanId`
 * union in `lib/billing/entitlements/types.ts`. Do not copy these values into
 * another module.
 *
 * @module lib/billing/catalog/plans
 */

import type {
  AICofounderTier,
  CommercialPlanId,
  SupportTier,
  TeamTier,
} from "@/lib/billing/entitlements/types"
import type { InfrastructurePlanId } from "@/lib/infrastructure/plans"

export interface PlanBase {
  businesses: number | "unlimited"
  productionApps: number | "unlimited"
  subdomains: number
  customDomains: number
  infraDefault: InfrastructurePlanId | null
  infraMax: InfrastructurePlanId | null
  computePriority: boolean
  cofounderTier: AICofounderTier
  teams: TeamTier
  teamCustomization: boolean
  operate: {
    connectedBusiness: boolean
    applications: boolean
    members: boolean
  }
  agents: { start: boolean; scout: boolean; optimize: boolean; watch: boolean; brief: boolean }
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
  support: SupportTier
  availability: { agents: boolean; marketingAutomation: boolean; knowledgeBase: boolean }
}

export interface PlanDefinition {
  id: CommercialPlanId
  name: string
  tagline: string
  /** USD prices. `null` means custom / not published. */
  pricing: { monthly: number | null; annual: number | null }
  /** Monthly Atai Credit grant. `null` means negotiated or none. */
  monthlyCredits: number | null
  popular?: boolean
  custom?: boolean
  base: PlanBase
  features: string[]
  notIncluded?: string[]
}

const NO_AGENTS = { start: false, scout: false, optimize: false, watch: false, brief: false } as const
const NO_AVAILABILITY = { agents: false, marketingAutomation: false, knowledgeBase: false } as const
// Every plan can read, assess and operate a business it already runs. The
// capability is admin-editable, so a future plan can opt out without a code
// change; the default preserves access for existing founders.
const OPERATE_INCLUDED = { connectedBusiness: true, applications: true, members: true } as const

export const PLAN_DEFINITIONS: Record<CommercialPlanId, PlanDefinition> = {
  explorer: {
    id: "explorer",
    name: "Explorer",
    tagline: "Map out your business, free. No card, no launch yet.",
    pricing: { monthly: 0, annual: 0 },
    monthlyCredits: 500,
    base: {
      // One planning business. Production is blocked separately, so the free
      // funnel can reach a plan without allowing a live business.
      businesses: 1,
      productionApps: 0,
      subdomains: 0,
      customDomains: 0,
      infraDefault: null,
      infraMax: null,
      computePriority: false,
      cofounderTier: "limited",
      teams: "none",
      teamCustomization: false,
      operate: { ...OPERATE_INCLUDED },
      agents: { ...NO_AGENTS },
      marketing: { seo: false, content: false, ads: false, automation: false, socialPublish: false, knowledgeBase: false },
      bi: { financial: false, analytics: false, competitionMonitoring: false, multiBusiness: false, customerInsights: false, knowledgeBase: false },
      education: { paths: false, lessons: "selected", playbooks: false },
      support: "community",
      availability: { ...NO_AVAILABILITY },
    },
    features: [
      "Plan your business with the AI co-founder",
      "Planning credits on email verification",
      "Research markets & competitors",
      "Explore what Atai can build for you",
      "Community support",
    ],
    notIncluded: [
      "Launch & host production businesses",
      "Monthly credit grants",
      "Social publishing",
      "Custom domains",
      "Specialist teams",
      "Priority builds",
      "Direct support",
    ],
  },
  starter: {
    id: "starter",
    name: "Starter",
    tagline: "Launch one simple business and start selling.",
    pricing: { monthly: 20, annual: 220 },
    monthlyCredits: 24_000,
    base: {
      businesses: 1,
      productionApps: 1,
      subdomains: 1,
      customDomains: 0,
      infraDefault: "basic",
      infraMax: "basic",
      computePriority: false,
      cofounderTier: "core",
      teams: "none",
      teamCustomization: false,
      operate: { ...OPERATE_INCLUDED },
      agents: { ...NO_AGENTS },
      marketing: { seo: false, content: false, ads: false, automation: false, socialPublish: false, knowledgeBase: false },
      bi: { financial: false, analytics: false, competitionMonitoring: false, multiBusiness: false, customerInsights: false, knowledgeBase: false },
      education: { paths: false, lessons: "selected", playbooks: false },
      support: "standard",
      availability: { ...NO_AVAILABILITY },
    },
    features: [
      "24,000 Atai Credits each month",
      "Launch 1 business",
      "1 production app on your Atai subdomain",
      "AI co-founder (core)",
      "Basic hosting (100 MB)",
      "Standard support",
    ],
    notIncluded: [
      "Specialist teams",
      "SEO & content marketing",
      "Social publishing",
      "Business intelligence",
      "Custom domains",
      "Ads & competition monitoring",
      "Stage-specific founder playbooks",
      "Priority builds",
      "Direct support",
    ],
  },
  premium_starter: {
    id: "premium_starter",
    name: "Premium Starter",
    tagline: "Launch your first real business with the full toolkit.",
    pricing: { monthly: 89.99, annual: 989.89 },
    monthlyCredits: 117_000,
    base: {
      businesses: 1,
      productionApps: 1,
      subdomains: 1,
      customDomains: 0,
      infraDefault: "starter",
      infraMax: "starter",
      computePriority: false,
      cofounderTier: "core",
      teams: "core",
      teamCustomization: false,
      operate: { ...OPERATE_INCLUDED },
      agents: { ...NO_AGENTS },
      marketing: { seo: true, content: true, ads: false, automation: false, socialPublish: true, knowledgeBase: false },
      bi: { financial: true, analytics: true, competitionMonitoring: false, multiBusiness: false, customerInsights: false, knowledgeBase: false },
      education: { paths: false, lessons: "selected", playbooks: false },
      support: "standard",
      availability: { ...NO_AVAILABILITY },
    },
    features: [
      "117,000 Atai Credits each month",
      "Launch 1 business",
      "1 production app on your Atai subdomain",
      "AI co-founder (core)",
      "Specialist teams",
      "SEO & AI Marketing Studio",
      "Social publishing",
      "Business intelligence basics",
      "1 GB hosting",
      "Standard support",
    ],
    notIncluded: [
      "Custom domains",
      "Ads & competition monitoring",
      "Stage-specific founder playbooks",
      "Priority builds",
      "Direct support",
    ],
  },
  growth: {
    id: "growth",
    name: "Growth",
    tagline: "Run several businesses and grow them with ads.",
    pricing: { monthly: 199.99, annual: 2199.89 },
    monthlyCredits: 360_000,
    popular: true,
    base: {
      businesses: 4,
      productionApps: 4,
      subdomains: 1,
      customDomains: 1,
      infraDefault: "business",
      infraMax: "business",
      computePriority: false,
      cofounderTier: "advanced",
      teams: "expanded",
      teamCustomization: false,
      operate: { ...OPERATE_INCLUDED },
      agents: { ...NO_AGENTS },
      marketing: { seo: true, content: true, ads: true, automation: false, socialPublish: true, knowledgeBase: false },
      bi: { financial: true, analytics: true, competitionMonitoring: true, multiBusiness: false, customerInsights: false, knowledgeBase: false },
      education: { paths: true, lessons: "full", playbooks: true },
      support: "direct",
      availability: { ...NO_AVAILABILITY },
    },
    features: [
      "360,000 Atai Credits each month",
      "Launch up to 4 businesses",
      "4 production apps",
      "1 custom domain",
      "Advanced AI co-founder",
      "Expanded teams",
      "AI Marketing Studio",
      "Social publishing",
      "Ads & competition monitoring",
      "Stage-specific founder playbooks",
      "Direct support",
    ],
    notIncluded: [
      "Business knowledge base",
      "Priority compute",
      "Premium support",
    ],
  },
  scale: {
    id: "scale",
    name: "Scale",
    tagline: "Operate at scale across unlimited businesses.",
    pricing: { monthly: 499.99, annual: 5499.89 },
    monthlyCredits: 1_000_000,
    base: {
      businesses: "unlimited",
      productionApps: "unlimited",
      subdomains: 1,
      customDomains: 4,
      infraDefault: "enterprise",
      infraMax: "enterprise",
      computePriority: true,
      cofounderTier: "premium",
      teams: "premium",
      teamCustomization: true,
      operate: { ...OPERATE_INCLUDED },
      // Capability slots; each is gated by `availability` until launched.
      agents: { start: true, scout: true, optimize: true, watch: true, brief: true },
      marketing: { seo: true, content: true, ads: true, automation: true, socialPublish: true, knowledgeBase: true },
      bi: { financial: true, analytics: true, competitionMonitoring: true, multiBusiness: true, customerInsights: true, knowledgeBase: true },
      education: { paths: true, lessons: "full", playbooks: true },
      support: "premium",
      availability: { ...NO_AVAILABILITY, agents: true, knowledgeBase: true },
    },
    features: [
      "1,000,000 Atai Credits each month",
      "Unlimited businesses",
      "Unlimited production apps",
      "Business knowledge base with cited search",
      "AI Marketing Studio",
      "Social publishing",
      "4 custom domains",
      "Premium AI co-founder",
      "Premium specialist teams + customization",
      "Autonomous agents (start, scout, optimize, watch, brief)",
      "Full BI suite (financial, analytics, competition, multi-business, customer insights)",
      "Stage-specific founder playbooks",
      "Priority compute",
      "Premium support",
    ],
    notIncluded: [
      "Custom volume & dedicated infrastructure (Enterprise)",
    ],
  },
  enterprise: {
    id: "enterprise",
    name: "Enterprise",
    tagline: "Custom volume, dedicated infrastructure, and white-glove support.",
    pricing: { monthly: null, annual: null },
    monthlyCredits: null,
    custom: true,
    base: {
      businesses: "unlimited",
      productionApps: "unlimited",
      subdomains: 99,
      customDomains: 99,
      infraDefault: "enterprise",
      infraMax: "enterprise",
      computePriority: true,
      cofounderTier: "premium",
      teams: "premium",
      teamCustomization: true,
      operate: { ...OPERATE_INCLUDED },
      agents: { start: true, scout: true, optimize: true, watch: true, brief: true },
      marketing: { seo: true, content: true, ads: true, automation: true, socialPublish: true, knowledgeBase: true },
      bi: { financial: true, analytics: true, competitionMonitoring: true, multiBusiness: true, customerInsights: true, knowledgeBase: true },
      education: { paths: true, lessons: "full", playbooks: true },
      support: "premium",
      availability: { ...NO_AVAILABILITY, agents: true, knowledgeBase: true },
    },
    features: [
      "Everything in Scale, tailored to your operation",
      "Social publishing",
      "Autonomous agents (start, scout, optimize, watch, brief)",
      "Custom credit volume",
      "Dedicated infrastructure",
      "SLA-backed uptime",
      "White-glove onboarding",
      "Dedicated account manager",
    ],
    notIncluded: [
      "Fixed public pricing (negotiated per contract)",
    ],
  },
}

/** Display order used by every customer-facing surface. */
export const PLAN_ORDER: readonly CommercialPlanId[] = [
  "explorer",
  "starter",
  "premium_starter",
  "growth",
  "scale",
  "enterprise",
]

export function planDefinition(id: CommercialPlanId): PlanDefinition {
  return PLAN_DEFINITIONS[id]
}
