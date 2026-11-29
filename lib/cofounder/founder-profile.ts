import {
  ONBOARDING_HOURS,
  ONBOARDING_INTENTS,
  ONBOARDING_PATHS,
  ONBOARDING_REVENUE_TARGETS,
  ONBOARDING_ROLES,
  ONBOARDING_SOURCES,
  ONBOARDING_USER_TARGETS,
  labelFor,
} from "@/lib/onboarding/profile"
import type { UserOnboarding } from "@/lib/types/db"

const PLAN_LABELS: Record<string, string> = {
  explorer: "Explorer",
  starter: "Starter",
  growth: "Growth",
  scale: "Scale",
  enterprise: "Enterprise",
}

function clip(value: string | undefined, max: number): string {
  const text = value?.trim()
  if (!text) return ""
  return text.length > max ? `${text.slice(0, max)}…` : text
}

/**
 * The co-founder is sold as a collaborator who already knows the founder.
 * Onboarding is where the founder said who they are, what winning looks like,
 * who the product is for, and how much time they have. Turn those ids into the
 * labels the founder picked, and keep free text bounded. Never include
 * credentials or anything outside the onboarding record.
 */
export function buildFounderProfile(name: string, onboarding?: UserOnboarding | null): string {
  if (!onboarding) return ""
  const lines = [
    onboarding.role ? `Role: ${labelFor(ONBOARDING_ROLES, onboarding.role)}` : "",
    onboarding.source ? `Heard about Atai: ${labelFor(ONBOARDING_SOURCES, onboarding.source)}` : "",
    onboarding.businessDescription ? `Building: ${clip(onboarding.businessDescription, 400)}` : "",
    onboarding.businessGoal ? `Goal: ${clip(onboarding.businessGoal, 300)}` : "",
    onboarding.revenueTarget ? `Revenue target: ${labelFor(ONBOARDING_REVENUE_TARGETS, onboarding.revenueTarget)}` : "",
    onboarding.targetUsers ? `Customer scale: ${labelFor(ONBOARDING_USER_TARGETS, onboarding.targetUsers)}` : "",
    onboarding.hoursPerDay ? `Time available: ${labelFor(ONBOARDING_HOURS, onboarding.hoursPerDay)}` : "",
    onboarding.intent ? `Wants from Atai: ${labelFor(ONBOARDING_INTENTS, onboarding.intent)}` : "",
    onboarding.path ? `Starting path: ${labelFor(ONBOARDING_PATHS, onboarding.path)}` : "",
    onboarding.selectedPlanId
      ? `Plan chosen in onboarding: ${PLAN_LABELS[onboarding.selectedPlanId] ?? onboarding.selectedPlanId}`
      : "",
  ].filter(Boolean)

  if (!lines.length) return ""
  return `Name: ${name}\n${lines.join("\n")}`
}
