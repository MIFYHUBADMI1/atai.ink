import type { BusinessDoc, BusinessMemberDoc, ConnectedApplicationDoc } from "@/lib/types/business"
import type { BuilderDashboard } from "./builders/service"
import type { IntakeView } from "@/lib/existing-business/view"

/** One payload for the client business store. Server pages still render their
 * first paint from their own authorised reads; this snapshot is the shared
 * cache that keeps every client component on the same data after mount. */
export interface BusinessSnapshot {
  business: BusinessDoc
  applications: ConnectedApplicationDoc[]
  archivedApplications: ConnectedApplicationDoc[]
  members: BusinessMemberDoc[]
  /** Omitted when the caller did not ask for the builder dashboard. */
  builder?: BuilderDashboard | null
  view?: IntakeView | null
}

/** The one refresh cadence for the business workspace. */
export const BUSINESS_REFRESH_INTERVAL_MS = 180_000
