import "server-only"

import { getDb } from "@/lib/db/mongodb"

import { isDemoProjectId } from "./constants"
import type { DemoEarningDoc } from "./types"

export interface DemoEarningPayment {
  paymentId: string
  amountMinor: number | null
  currency: string | null
  status: string
  createdAt: number | null
  subscriptionId: string | null
  customerEmail: string | null
  checkoutId: string | null
}

/**
 * Demo payments are curated rows, not a live payment-provider read. Returning
 * null for anything else keeps the real finance path untouched.
 */
export async function demoEarningsForProject(
  projectId: string,
  sinceMs: number,
): Promise<DemoEarningPayment[] | null> {
  if (!isDemoProjectId(projectId)) return null

  const db = await getDb()
  const rows = await db
    .collection<DemoEarningDoc>("demo_earnings")
    .find({ projectId, createdAt: { $gte: sinceMs } })
    .sort({ createdAt: -1 })
    .limit(5_000)
    .toArray()

  if (rows.length === 0) return null

  return rows.map((row) => ({
    paymentId: row.paymentId,
    amountMinor: row.amountMinor,
    currency: row.currency,
    status: row.status,
    createdAt: row.createdAt,
    subscriptionId: row.subscriptionId,
    customerEmail: row.customerEmail,
    checkoutId: row.checkoutId,
  }))
}
