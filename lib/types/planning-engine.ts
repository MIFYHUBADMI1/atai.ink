/** The co-founder engine selected in /settings/ai, carried into a planning run. */
export interface PlanningEngineRef {
  tierId: string
  tierName: string
  modelId: string
  /** The engine's price. The plan's base price is multiplied by this when it
   * is above zero; a free engine leaves the base price unchanged. */
  creditsPerMessage: number
}

/** Why an engine could not finish a planning stage, in the founder's terms. */
export type PlanningFailureReason =
  | "timeout"
  | "model_unavailable"
  | "rate_limited"
  | "provider_error"
  | "rejected"
  | "format"
  | "unknown"

/** A free engine leaves the base plan price alone; a paid engine multiplies
 * it by its per-message price. This is the one pricing rule for planning. */
export function planCostForEngine(
  baseCost: number,
  engine?: Pick<PlanningEngineRef, "creditsPerMessage">,
): number {
  const multiplier = engine && engine.creditsPerMessage > 0 ? engine.creditsPerMessage : 1
  return Math.max(0, Math.round(baseCost * multiplier))
}

/** A planning-stage engine failure the Collaborate workspace can explain and
 * act on without reading server logs. */
export interface PlanningFailure {
  stage: string
  engine: PlanningEngineRef
  reason: PlanningFailureReason
  /** Operator-facing detail. The founder sees the reason and engine name. */
  message: string
  at: number
}
