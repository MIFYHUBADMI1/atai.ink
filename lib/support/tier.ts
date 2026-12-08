import type { EntitlementSet, SupportTier } from "@/lib/billing/entitlements/types"

export interface SupportPlan {
  tier: SupportTier
  label: string
  queue: string
  priority: number
  description: string
}

export const SUPPORT_PLANS: Record<SupportTier, SupportPlan> = {
  community: {
    tier: "community",
    label: "Community support",
    queue: "Community",
    priority: 0,
    description: "Reports from this account enter the community triage queue.",
  },
  standard: {
    tier: "standard",
    label: "Standard support",
    queue: "Standard",
    priority: 1,
    description: "Reports from this account enter the standard support queue.",
  },
  direct: {
    tier: "direct",
    label: "Direct support",
    queue: "Direct",
    priority: 2,
    description: "Reports from this account enter the direct support queue.",
  },
  priority: {
    tier: "priority",
    label: "Priority support",
    queue: "Priority",
    priority: 3,
    description: "Reports from this account enter the priority support queue.",
  },
  premium: {
    tier: "premium",
    label: "Premium support",
    queue: "Premium",
    priority: 4,
    description: "Reports from this account enter the premium support queue.",
  },
}

export function supportPlanFor(tier: SupportTier | null | undefined): SupportPlan {
  return SUPPORT_PLANS[tier ?? "community"] ?? SUPPORT_PLANS.community
}

export function supportPlanFromEntitlement(
  set: Pick<EntitlementSet, "support"> | null | undefined,
): SupportPlan {
  return supportPlanFor(set?.support)
}
