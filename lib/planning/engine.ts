import "server-only"

import { resolveCofounderModel } from "@/lib/cofounder/model"
import { logger } from "@/lib/logging/logger"
import type {
  PlanningEngineRef,
  PlanningFailure,
  PlanningFailureReason,
} from "@/lib/types/planning-engine"

/** Resolve the engine the founder picked in /settings/ai. A failed read falls
 * back to the shared model, exactly like a co-founder turn, so planning never
 * fails because the settings read did. */
export async function resolvePlanningEngine(userId: string): Promise<PlanningEngineRef | undefined> {
  try {
    const resolved = await resolveCofounderModel(userId)
    return {
      tierId: resolved.tier.id,
      tierName: resolved.tier.name,
      modelId: resolved.modelId,
      creditsPerMessage: resolved.tier.creditsPerMessage,
    }
  } catch (error) {
    logger.warn("planning.engine", "engine read failed; planning will use the shared model", {
      userId,
      error: error instanceof Error ? error.message : String(error),
    })
    return undefined
  }
}

export { planCostForEngine } from "@/lib/types/planning-engine"

/** Translate a provider/parser failure into the founder-facing reason. */
export function classifyPlanningFailure(error: unknown): PlanningFailureReason {
  const message = error instanceof Error ? error.message : String(error)
  const lower = message.toLowerCase()

  if (
    lower.includes("parse") ||
    lower.includes("json") ||
    lower.includes("schema validation") ||
    lower.includes("expected ','") ||
    lower.includes("unexpected token")
  ) {
    return "format"
  }
  if (lower.includes("timeout") || lower.includes("timed out") || lower.includes("aborted")) {
    return "timeout"
  }
  if (lower.includes("rate limit") || lower.includes("too many requests") || lower.includes("429")) {
    return "rate_limited"
  }
  if (
    lower.includes("not found") ||
    lower.includes("no longer available") ||
    lower.includes("model unavailable") ||
    lower.includes("model_not_found") ||
    lower.includes("404")
  ) {
    return "model_unavailable"
  }
  if (lower.includes("rejected") || lower.includes("invalid request") || lower.includes("unauthorized") || lower.includes("401") || lower.includes("403")) {
    return "rejected"
  }
  if (lower.includes("provider") || lower.includes("502") || lower.includes("503") || lower.includes("504") || lower.includes("server error")) {
    return "provider_error"
  }
  return "unknown"
}

/** Read engine metadata attached by a stage error. */
function engineFromError(error: unknown): PlanningEngineRef | undefined {
  if (!error || typeof error !== "object" || !("engine" in error)) return undefined
  const value = (error as { engine?: unknown }).engine
  if (!value || typeof value !== "object") return undefined
  const engine = value as Partial<PlanningEngineRef>
  if (typeof engine.tierId !== "string" || typeof engine.tierName !== "string" || typeof engine.modelId !== "string") {
    return undefined
  }
  return {
    tierId: engine.tierId,
    tierName: engine.tierName,
    modelId: engine.modelId,
    creditsPerMessage: typeof engine.creditsPerMessage === "number" ? engine.creditsPerMessage : 0,
  }
}

/** Build the durable failure the Collaborate workspace renders. */
export function planningFailureFromError(
  error: unknown,
  fallbackEngine?: PlanningEngineRef,
): PlanningFailure | null {
  const engine = engineFromError(error) ?? fallbackEngine
  if (!engine) return null
  const reason = (error && typeof error === "object" && "reason" in error
    ? (error as { reason?: PlanningFailureReason }).reason
    : undefined) ?? classifyPlanningFailure(error)
  const stage = (error && typeof error === "object" && "stage" in error
    ? (error as { stage?: unknown }).stage
    : undefined) ?? "planning"
  const message = error instanceof Error ? error.message : String(error)
  return {
    stage: typeof stage === "string" ? stage : "planning",
    engine,
    reason,
    message,
    at: Date.now(),
  }
}
