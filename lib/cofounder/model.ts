import "server-only"
import type { LanguageModel } from "ai"
import { usersCol } from "@/lib/db/collections"
import { logger } from "@/lib/logging/logger"
import { openRouterChatModel, resolveModelId, MODEL, MODEL_ID } from "@/lib/analysis/model"
import { resolveEntitlements } from "@/lib/billing/entitlements/service"
import {
  COFOUNDER_MODEL_TIERS,
  filterCofounderTiersForPlan,
  type CofounderModelTier,
} from "./models"
import { getCofounderTier, listCofounderTiers } from "./model-catalog"

/**
 * Per-user co-founder model resolution (the /settings/ai tier picker).
 *
 * The founder's choice is stored on the user doc (`cofounderModelTier`) and
 * read fresh on every turn — same fail-soft discipline as feature
 * preferences: a storage hiccup falls back to the default tier, never throws
 * inside an agent turn. The tier CATALOG itself is admin-managed
 * (model-catalog.ts); this file only resolves which engine a given founder
 * gets.
 */

export interface ResolvedCofounderModel {
  tier: CofounderModelTier
  modelId: string
  model: LanguageModel
}

/** Read the founder's stored tier id. Fail-soft → undefined (caller defaults). */
export async function readCofounderModelTier(userId: string): Promise<string | undefined> {
  try {
    const col = await usersCol()
    const doc = await col.findOne({ id: userId }, { projection: { cofounderModelTier: 1 } })
    const tier = doc?.cofounderModelTier
    return typeof tier === "string" ? tier : undefined
  } catch (e) {
    logger.warn("cofounder.model", "Failed to read model tier; using default", {
      userId,
      error: e instanceof Error ? e.message : String(e),
    })
    return undefined
  }
}

/** Persist the founder's tier pick. Throws on unknown ids or a missing user —
 * the API route validates against the live catalog before calling, so a throw
 * here is a real bug. */
export async function writeCofounderModelTier(userId: string, tierId: string): Promise<CofounderModelTier> {
  const tier = await getCofounderTier(tierId)
  if (!tier) {
    throw new Error(`Unknown co-founder model tier: ${tierId}`)
  }
  const col = await usersCol()
  const result = await col.updateOne(
    { id: userId },
    { $set: { cofounderModelTier: tierId, updatedAt: Date.now() } },
  )
  if (result.matchedCount === 0) {
    throw new Error(`Model tier write matched no user for ${userId}`)
  }
  logger.info("cofounder.model", "Founder switched co-founder model tier", { userId, tierId })
  return tier
}

/**
 * The catalog a founder may choose from, narrowed by the plan's
 * `ai.cofounderTier` capability. The full catalog is still used by admin
 * screens; this is the customer-facing view.
 */
export async function listCofounderTiersForUser(userId: string): Promise<CofounderModelTier[]> {
  const tiers = await listCofounderTiers()
  try {
    const set = await resolveEntitlements(userId)
    return filterCofounderTiersForPlan(tiers, set.ai.cofounderTier)
  } catch (e) {
    logger.warn("cofounder.model", "Plan tier read failed; limiting to free engines", {
      userId,
      error: e instanceof Error ? e.message : String(e),
    })
    return filterCofounderTiersForPlan(tiers, "limited")
  }
}

/** Resolve the model handle for one agent turn. Env override
 * COFOUNDER_MODEL_TIER lets the operator force a tier deployment-wide;
 * otherwise the founder's stored pick wins, then the first catalog tier. A
 * stored id that no longer exists in the catalog (deleted/disabled) falls
 * back to the default the same way. The plan's engine ceiling is applied
 * before the stored pick, so a downgrade takes effect on the next turn. */
export async function resolveCofounderModel(userId: string): Promise<ResolvedCofounderModel> {
  const tiers = await listCofounderTiersForUser(userId)
  const fallback = tiers[0] ?? COFOUNDER_MODEL_TIERS[0]
  const envTier = process.env.COFOUNDER_MODEL_TIER
  const storedId = envTier || (await readCofounderModelTier(userId))
  const tier = (storedId && tiers.find((t) => t.id === storedId)) || fallback
  return { tier, modelId: resolveModelId(tier.modelId), model: openRouterChatModel(tier.modelId) }
}

/** Resolve a caller-pinned tier instead of the user's stored choice. Used by
 * surfaces that charge their own flat price on their own engine (the SEO
 * Specialist's 20-credit message), so the agent pipeline stays untouched. */
export function pinnedCofounderModel(tier: CofounderModelTier): ResolvedCofounderModel {
  return { tier, modelId: resolveModelId(tier.modelId), model: openRouterChatModel(tier.modelId) }
}

/** The engine for the Collaborate AI actions (plan chat, plan analysis,
 * section auto-complete). They are co-founder work, so they answer on the
 * founder's /settings/ai pick — not on the env-only shared model. A failed
 * settings read falls back to the shared model so the action still runs. */
export async function resolveCollaborateEngine(userId: string): Promise<{
  model: LanguageModel
  modelId: string
  tierId?: string
  tierName?: string
}> {
  try {
    const resolved = await resolveCofounderModel(userId)
    return {
      model: resolved.model,
      modelId: resolved.modelId,
      tierId: resolved.tier.id,
      tierName: resolved.tier.name,
    }
  } catch (e) {
    logger.warn("cofounder.model", "Collaborate engine read failed; using the shared model", {
      userId,
      error: e instanceof Error ? e.message : String(e),
    })
    return { model: MODEL, modelId: MODEL_ID }
  }
}

/** Catalog for API/UI serialization. */
export async function listCofounderModelTiers(): Promise<readonly CofounderModelTier[]> {
  return listCofounderTiers()
}

export { COFOUNDER_MODEL_TIERS as DEFAULT_COFUNDER_MODEL_TIERS }
