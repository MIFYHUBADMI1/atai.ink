import { postJson } from "@/lib/client/api"
import type { PendingStart } from "@/lib/auth/client-intent"
import type { OnboardingSource } from "@/lib/onboarding/state"

export type OnboardingActivationInput = {
  businessDescription?: string
  source?: OnboardingSource | string
  signalType?: "url" | "idea"
  path?: "build" | "import" | "connect"
  destination: string
  selectedPlanId?: string
}

export async function recordOnboardingActivation(input: OnboardingActivationInput) {
  await postJson("/api/auth/onboarding", {
    activated: true,
    businessDescription: input.businessDescription,
    source: input.source,
    signalType: input.signalType,
    path: input.path,
    destination: input.destination,
    ...(input.selectedPlanId ? { selectedPlanId: input.selectedPlanId } : {}),
  })
}

/**
 * The pending-start handoff and the completed activation must agree. Keeping
 * this pure makes the `/start` contract testable without rendering the page.
 */
export function activationForStart(input: {
  pending: PendingStart
  projectId: string
  planId?: string | null
}): OnboardingActivationInput {
  return {
    businessDescription: input.pending.prompt,
    source: input.pending.source,
    signalType: input.pending.signalType ?? (input.pending.mode === "idea" ? "idea" : "url"),
    path: input.pending.mode === "github" ? "import" : "build",
    destination: `/project/${input.projectId}/collaborate`,
    ...(input.planId ? { selectedPlanId: input.planId } : {}),
  }
}

export async function saveOnboardingProfile(input: Record<string, unknown>) {
  await postJson("/api/auth/onboarding", input)
}

export async function recordOnboardingDismissed() {
  await postJson("/api/auth/onboarding", { dismissed: true })
}
