/**
 * Presentation rules for the billing catalog.
 *
 * The catalog is data, not a layout. Everything here is pure and shared by the
 * billing cards and the comparison page so a price, a limit or a saving is
 * calculated once and cannot disagree between the two surfaces.
 */

import { CREDIT_UNIT_NAME, formatUSD, type SubscriptionPlan } from "./config"
import { annualPlanSaving } from "./plan-savings"

export type BillingCycle = "monthly" | "annual"

export interface PlanPriceView {
  amount: string
  suffix: string
  /** The line under the price: billed total, or why annual is not offered. */
  note?: string
  savingsPct: number
  /** Real money saved over the term, from the two catalog prices. */
  savingsUSD: number
  annual: boolean
}

export interface AnnualOffer {
  offered: boolean
  maxSavingPct: number
}

export type PlanCellValue = boolean | string | null

export interface PlanComparisonRow {
  label: string
  values: Record<string, PlanCellValue>
}

export interface PlanComparisonGroup {
  title: string
  rows: PlanComparisonRow[]
}

/** Free first, then ascending monthly price; contact/custom sales last. */
export function sortPlansForDisplay(plans: SubscriptionPlan[]): SubscriptionPlan[] {
  return [...plans].sort((a, b) => {
    const aCustom = a.custom || a.purchaseState === "contact" ? 1 : 0
    const bCustom = b.custom || b.purchaseState === "contact" ? 1 : 0
    if (aCustom !== bCustom) return aCustom - bCustom
    if (a.priceUSD !== b.priceUSD) return a.priceUSD - b.priceUSD
    return a.name.localeCompare(b.name)
  })
}

export function annualOfferForPlans(plans: SubscriptionPlan[]): AnnualOffer {
  const savings = plans
    .filter(
      (plan) =>
        !plan.custom &&
        plan.priceUSD > 0 &&
        plan.annualPurchaseState === "available" &&
        Boolean(plan.annualPriceUSD),
    )
    .map((plan) => annualPlanSaving(plan))
    .filter((saving): saving is NonNullable<typeof saving> => saving !== null)

  return {
    offered: savings.length > 0,
    maxSavingPct: savings.length > 0 ? Math.max(...savings.map((saving) => saving.savingPct)) : 0,
  }
}

export function planPriceView(plan: SubscriptionPlan, cycle: BillingCycle): PlanPriceView {
  if (plan.custom || plan.purchaseState === "contact") {
    return { amount: "Custom", suffix: "", note: "Talk to us", savingsPct: 0, savingsUSD: 0, annual: false }
  }
  if (plan.purchaseState === "soon") {
    return { amount: "Soon", suffix: "", note: "Pricing to be announced", savingsPct: 0, savingsUSD: 0, annual: false }
  }
  if (plan.priceUSD === 0) {
    return { amount: "Free", suffix: "", note: "No card required", savingsPct: 0, savingsUSD: 0, annual: false }
  }

  const saving = annualPlanSaving(plan)
  const annualPrice = plan.annualPriceUSD
  const annualAvailable =
    Boolean(annualPrice) && plan.annualPurchaseState === "available" && saving !== null

  if (cycle === "annual" && annualPrice && annualAvailable) {
    return {
      amount: formatUSD(annualPrice),
      suffix: "/yr",
      note: `Billed ${formatUSD(annualPrice)}/yr`,
      savingsPct: saving?.savingPct ?? 0,
      savingsUSD: saving?.savingUSD ?? 0,
      annual: true,
    }
  }

  return {
    amount: formatUSD(plan.priceUSD),
    suffix: "/mo",
    note: cycle === "annual" ? "Annual billing is not available on this plan" : undefined,
    savingsPct: saving?.savingPct ?? 0,
    savingsUSD: saving?.savingUSD ?? 0,
    annual: false,
  }
}

export interface PlanCreditValue {
  credits: number
  priceUSD: number
  creditsPerDollar: number
  usdPerThousandCredits: number
}

/**
 * The credit value of a plan for the cycle the buyer is looking at. Bonus
 * credits are one-time, so they are deliberately not folded into a recurring
 * per-dollar figure; the comparison table shows them on their own row.
 */
export function planCreditValue(
  plan: SubscriptionPlan,
  cycle: BillingCycle = "monthly",
): PlanCreditValue | null {
  if (plan.custom || plan.purchaseState === "contact" || plan.purchaseState === "soon") {
    return null
  }

  const months = plan.annualMonths && plan.annualMonths > 0 ? plan.annualMonths : 12
  const annual =
    cycle === "annual" &&
    Boolean(plan.annualPriceUSD) &&
    plan.annualPurchaseState === "available"
  const priceUSD = annual ? plan.annualPriceUSD ?? 0 : plan.priceUSD
  const monthlyCredits = plan.limits?.monthlyCredits ?? plan.mirrorCredits
  const credits = annual
    ? plan.annualCredits ?? monthlyCredits * months
    : monthlyCredits

  if (priceUSD <= 0 || credits <= 0) return null

  return {
    credits,
    priceUSD,
    creditsPerDollar: credits / priceUSD,
    usdPerThousandCredits: (priceUSD / credits) * 1_000,
  }
}

export function formatCreditValue(
  plan: SubscriptionPlan,
  cycle: BillingCycle = "monthly",
): PlanCellValue {
  const value = planCreditValue(plan, cycle)
  if (!value) return null
  return `${Math.round(value.creditsPerDollar).toLocaleString()} / $1`
}

/**
 * The plan with the most credits for a dollar, from the catalog values only.
 * Ties prefer the catalog's popular plan, then the cheaper plan. A comparison
 * needs at least two paid plans before a badge means anything.
 */
export function bestValuePlanId(
  plans: SubscriptionPlan[],
  cycle: BillingCycle = "monthly",
): string | null {
  const candidates = plans
    .filter((plan) => !plan.custom && plan.priceUSD > 0 && plan.purchaseState !== "soon")
    .map((plan) => ({ plan, value: planCreditValue(plan, cycle) }))
    .filter((entry): entry is { plan: SubscriptionPlan; value: PlanCreditValue } => entry.value !== null)

  if (candidates.length < 2) return null

  candidates.sort(
    (a, b) =>
      b.value.creditsPerDollar - a.value.creditsPerDollar ||
      Number(Boolean(b.plan.popular)) - Number(Boolean(a.plan.popular)) ||
      a.plan.priceUSD - b.plan.priceUSD ||
      a.plan.name.localeCompare(b.plan.name),
  )
  return candidates[0]?.plan.id ?? null
}

/** Clean the common raw unit strings a catalog row can carry. */
export function formatFeatureLabel(value: string): string {
  return value
    .replace(/\b1\s+apps\b/gi, "1 App")
    .replace(/\b(\d[\d,]*)\s+apps\b/gi, "$1 Apps")
    .replace(/\b1\s+projects\b/gi, "1 Project")
    .replace(/\b(\d[\d,]*)\s+projects\b/gi, "$1 Projects")
}

/**
 * Feature copy that repeats a row the table already has. A catalog may write
 * "280,000 monthly credits" or "Support tier: priority" as a feature; showing
 * those beside the structured credit and support rows makes the comparison
 * look duplicated and noisy.
 */
const STRUCTURED_FEATURE_PATTERNS = [
  /\bcredits?\b/i,
  /^support(?: tier)?\b/i,
  /\b(?:community|standard|direct|priority|premium) support$/i,
  /^(?:unlimited|\d[\d,]*)\s+(?:business|businesses|projects?)$/i,
  /^(?:unlimited|\d[\d,]*)\s+(?:production apps?|apps?)$/i,
  /^(?:unlimited|\d[\d,]*)\s+custom domains?$/i,
  /^launch (?:up to )?(?:unlimited|\d[\d,]*)\s+business/i,
  /^(?:unlimited|\d[\d,]*)\s+production apps? on/i,
  /^specialist teams$/i,
  /^ai marketing studio$/i,
  /^social publishing$/i,
  /^marketing automation$/i,
  /^multi-business analytics$/i,
  /^ads & competition monitoring$/i,
  /^stage-specific founder playbooks$/i,
  /^priority compute$/i,
  /^business knowledge base/i,
  /^autonomous agents/i,
  /^full bi suite/i,
  /^business intelligence basics$/i,
  /^ai co-founder/i,
  /^(?:advanced|premium) ai co-founder$/i,
]

export function isStructuredFeatureLabel(value: string): boolean {
  return STRUCTURED_FEATURE_PATTERNS.some((pattern) => pattern.test(value))
}

/** "1 App", "10 Apps", "Unlimited Projects", never "1 apps". */
export function formatLimit(
  value: number | "unlimited" | null | undefined,
  singular: string,
  plural: string,
): string {
  if (value === "unlimited") return `Unlimited ${plural}`
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    return `No ${plural.charAt(0).toLowerCase()}${plural.slice(1)}`
  }
  const rounded = Math.max(0, Math.trunc(value))
  return `${rounded.toLocaleString()} ${rounded === 1 ? singular : plural}`
}

function formatIncluded(value: number | "unlimited" | null | undefined): PlanCellValue {
  if (value === "unlimited") return "Unlimited"
  if (typeof value !== "number" || value <= 0) return null
  return `${Math.trunc(value).toLocaleString()} included`
}

function formatCredits(value: number | null | undefined, monthly: boolean): PlanCellValue {
  if (typeof value !== "number" || value <= 0) return null
  return `${value.toLocaleString()}${monthly ? " /mo" : ""}`
}

export function formatSupportTier(value: string | null | undefined): string {
  if (!value) return "—"
  return value.charAt(0).toUpperCase() + value.slice(1)
}

export function planHighlights(plan: SubscriptionPlan): string[] {
  const limits = plan.limits
  const highlights: string[] = []

  if (plan.mirrorCredits > 0) {
    highlights.push(
      `${plan.mirrorCredits.toLocaleString()} ${CREDIT_UNIT_NAME}${plan.priceUSD > 0 ? "/mo" : ""}`,
    )
  }
  if (limits) {
    if (limits.businesses === "unlimited" || limits.businesses > 0) {
      highlights.push(formatLimit(limits.businesses, "Project", "Projects"))
    }
    if (limits.productionApps === "unlimited" || limits.productionApps > 0) {
      highlights.push(formatLimit(limits.productionApps, "App", "Apps"))
    }
    if (limits.customDomains > 0) {
      highlights.push(formatLimit(limits.customDomains, "Custom domain", "Custom domains"))
    } else if (limits.subdomains > 0) {
      highlights.push(formatLimit(limits.subdomains, "Subdomain", "Subdomains"))
    }
  }

  for (const feature of plan.features) {
    if (highlights.length >= 4) break
    const label = formatFeatureLabel(feature)
    if (!highlights.includes(label)) highlights.push(label)
  }
  return highlights.slice(0, 4)
}

function valuesFor(
  plans: SubscriptionPlan[],
  value: (plan: SubscriptionPlan) => PlanCellValue,
): Record<string, PlanCellValue> {
  return Object.fromEntries(plans.map((plan) => [plan.id, value(plan)]))
}

export function anyAgent(plan: SubscriptionPlan): boolean {
  const agents = plan.limits?.agents
  if (!agents) return false
  return agents.start || agents.scout || agents.optimize || agents.watch || agents.brief
}

/**
 * Every entitlement row the catalog exposes, grouped the way a buyer compares
 * plans. A missing limit is `null`, which the table renders as an em dash.
 */
export function buildComparisonGroups(
  plans: SubscriptionPlan[],
  billingCycle: BillingCycle = "monthly",
): PlanComparisonGroup[] {
  const groups: PlanComparisonGroup[] = [
    {
      title: "AI credits & limits",
      rows: [
        {
          label: "Monthly Atai Credits",
          values: valuesFor(plans, (plan) =>
            formatCredits(plan.limits?.monthlyCredits ?? plan.mirrorCredits, plan.priceUSD > 0),
          ),
        },
        {
          label: "Bonus credits",
          values: valuesFor(plans, (plan) => {
            const bonus = Math.max(0, Math.trunc(plan.bonusCredits ?? 0))
            return bonus > 0 ? `+${bonus.toLocaleString()} one-time` : null
          }),
        },
        {
          label: "Credits per $1",
          values: valuesFor(plans, (plan) => formatCreditValue(plan, billingCycle)),
        },
        {
          label: "Projects / Businesses",
          values: valuesFor(plans, (plan) =>
            plan.limits ? formatLimit(plan.limits.businesses, "Project", "Projects") : null,
          ),
        },
        {
          label: "Active apps",
          values: valuesFor(plans, (plan) =>
            plan.limits ? formatLimit(plan.limits.productionApps, "App", "Apps") : null,
          ),
        },
      ],
    },
    {
      title: "Deployment & domains",
      rows: [
        {
          label: "Production build",
          values: valuesFor(plans, (plan) => {
            const apps = plan.limits?.productionApps
            if (apps === "unlimited") return "Unlimited"
            return typeof apps === "number" ? formatIncluded(apps) : null
          }),
        },
        {
          label: "Subdomains",
          values: valuesFor(plans, (plan) => formatIncluded(plan.limits?.subdomains)),
        },
        {
          label: "Custom domains",
          values: valuesFor(plans, (plan) => formatIncluded(plan.limits?.customDomains)),
        },
      ],
    },
    {
      title: "AI & autonomy",
      rows: [
        {
          label: "Standard AI models",
          values: valuesFor(plans, (plan) =>
            plan.limits ? plan.limits.cofounderTier !== "limited" : null,
          ),
        },
        {
          label: "Upgraded AI autonomy",
          values: valuesFor(plans, (plan) =>
            plan.limits
              ? plan.limits.cofounderTier === "advanced" || plan.limits.cofounderTier === "premium"
              : null,
          ),
        },
        {
          label: "Dedicated compute power",
          values: valuesFor(plans, (plan) => plan.limits?.computePriority ?? null),
        },
        {
          label: "Autonomous agents",
          values: valuesFor(plans, (plan) => (plan.limits ? anyAgent(plan) : null)),
        },
        {
          label: "Specialist teams",
          values: valuesFor(plans, (plan) =>
            plan.limits ? plan.limits.teams !== "none" : null,
          ),
        },
      ],
    },
    {
      title: "Growth & intelligence",
      rows: [
        {
          label: "SEO",
          values: valuesFor(plans, (plan) => plan.limits?.marketing.seo ?? null),
        },
        {
          label: "AI Marketing Studio",
          values: valuesFor(plans, (plan) => plan.limits?.marketing.content ?? null),
        },
        {
          label: "Social publishing",
          values: valuesFor(plans, (plan) => plan.limits?.marketing.socialPublish ?? null),
        },
        {
          label: "Ads & competition monitoring",
          values: valuesFor(plans, (plan) =>
            plan.limits ? plan.limits.marketing.ads && plan.limits.bi.competitionMonitoring : null,
          ),
        },
        {
          label: "Marketing automation",
          values: valuesFor(plans, (plan) => plan.limits?.marketing.automation ?? null),
        },
        {
          label: "Multi-business analytics",
          values: valuesFor(plans, (plan) => plan.limits?.bi.multiBusiness ?? null),
        },
        {
          label: "Business knowledge base",
          values: valuesFor(plans, (plan) =>
            plan.limits
              ? plan.limits.marketing.knowledgeBase || plan.limits.bi.knowledgeBase
              : null,
          ),
        },
        {
          label: "Product analytics",
          values: valuesFor(plans, (plan) => plan.limits?.bi.analytics ?? null),
        },
        {
          label: "Financial intelligence",
          values: valuesFor(plans, (plan) => plan.limits?.bi.financial ?? null),
        },
        {
          label: "Founder playbooks",
          values: valuesFor(plans, (plan) => plan.limits?.education.playbooks ?? null),
        },
      ],
    },
    {
      title: "Support & access",
      rows: [
        {
          label: "Support",
          values: valuesFor(plans, (plan) => formatSupportTier(plan.limits?.support)),
        },
        {
          label: "Lesson library",
          values: valuesFor(plans, (plan) =>
            plan.limits ? (plan.limits.education.lessons === "full" ? "Full library" : "Selected") : null,
          ),
        },
      ],
    },
  ]

  const featureLabels = [
    ...new Set(
      plans.flatMap((plan) =>
        [...plan.features, ...(plan.notIncluded ?? [])].map(formatFeatureLabel),
      ),
    ),
  ].filter((label) => !isStructuredFeatureLabel(label))
  if (featureLabels.length > 0) {
    groups.push({
      title: "Plan features",
      rows: featureLabels.map((feature) => ({
        label: feature,
        values: valuesFor(plans, (plan) =>
          plan.features.some((candidate) => formatFeatureLabel(candidate) === feature),
        ),
      })),
    })
  }

  return groups
}
