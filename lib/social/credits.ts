import "server-only"

import { consumeCredits, getAvailableCredits, grantCredits } from "@/lib/billing/credit-service"
import { getSocialCosts } from "@/lib/billing/runtime-config"
import { logger } from "@/lib/logging/logger"

export async function getSocialPostCost(): Promise<number> {
  return (await getSocialCosts()).postCost
}

export async function getSocialPostAffordability(userId: string): Promise<{
  cost: number
  available: number
  affordable: boolean
}> {
  const cost = await getSocialPostCost()
  const available = await getAvailableCredits(userId)
  return { cost, available, affordable: cost <= 0 || available >= cost }
}

/** Charge one post. The post id is the idempotency key, so a retry is free. */
export async function chargeSocialPostCredits(input: {
  userId: string
  projectId: string
  postId: string
  amount: number
}): Promise<boolean> {
  if (input.amount <= 0) return true
  const available = await getAvailableCredits(input.userId)
  if (available < input.amount) return false

  const result = await consumeCredits({
    userId: input.userId,
    amount: input.amount,
    transactionType: "social_post_charge",
    idempotencyKey: `social_${input.postId}`,
    referenceType: "project",
    referenceId: input.projectId,
    projectId: input.projectId,
    metadata: { reason: "Social post", feature: "social_publish" },
  })
  if (!result.success) {
    logger.warn("credits.social", "consume failed", {
      userId: input.userId,
      projectId: input.projectId,
      postId: input.postId,
      amount: input.amount,
    })
  }
  return result.success
}

/** Refund exactly the amount charged. Never throws into the post path. */
export async function refundSocialPostCredits(input: {
  userId: string
  projectId: string
  postId: string
  amount: number
}): Promise<boolean> {
  if (input.amount <= 0) return false
  try {
    await grantCredits({
      userId: input.userId,
      creditType: "permanent",
      amount: input.amount,
      transactionType: "social_post_refund",
      idempotencyKey: `social_${input.postId}_refund`,
      referenceType: "project",
      referenceId: input.projectId,
      projectId: input.projectId,
      metadata: { reason: "Social post was not accepted — refund", feature: "social_publish" },
    })
    return true
  } catch (error) {
    logger.warn("credits.social", "refund failed", {
      userId: input.userId,
      projectId: input.projectId,
      postId: input.postId,
      message: error instanceof Error ? error.message : String(error),
    })
    return false
  }
}
