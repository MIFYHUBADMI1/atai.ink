import type { ObjectId } from "mongodb"

import type { CreditLedgerEntry, SubscriptionRecord } from "@/lib/billing/billing-types"
import type {
  AgentActivityDoc,
  AgentEventDoc,
  AgentFindingDoc,
  AgentMemoryDoc,
  AgentMetricSnapshotDoc,
  AgentRunDoc,
  AgentSweepRecordDoc,
  AgentTaskDoc,
  AutonomousAgentDoc,
} from "@/lib/types/autonomous-agents"
import type { BusinessDoc, BusinessMemberDoc, ConnectedApplicationDoc } from "@/lib/types/business"
import type { BusinessDomainDoc } from "@/lib/types/business-intake"
import type { BusinessKnowledgeDocumentDoc } from "@/lib/types/business-knowledge"
import type { AssistantConversationDoc } from "@/lib/types/assistant-conversation"
import type { CofounderConversationMongoDoc } from "@/lib/cofounder/types"
import type {
  AnalyticsEventDoc,
  ContentItemDoc,
  ReferralLinkDoc,
  SeoAuditDoc,
} from "@/lib/types/db"
import type { GrowthPackagePurchaseDoc } from "@/lib/types/growth-packages"
import type { MirrorProject } from "@/lib/types/project"
import type { RuntimeUsageDoc } from "@/lib/runtime/types"
import type { SeoSuggestionDoc } from "@/lib/types/seo-suggestion"

import type { DemoKind } from "./constants"

export interface DemoUserSeed {
  id: string
  email: string
  name: string
  imageUrl?: string
  isAdmin?: boolean
  isDemo?: boolean
  password?: string
}

/** A demo-only payment row, read by the finance service instead of the live
 * payment provider. Shape matches the normalized `ProjectPayment` subset. */
export interface DemoEarningDoc {
  _id: ObjectId
  projectId: string
  paymentId: string
  amountMinor: number
  currency: string
  status: "succeeded" | "pending" | "failed"
  createdAt: number
  subscriptionId: string | null
  customerEmail: string | null
  checkoutId: string | null
}

export interface DemoDataset {
  kind: DemoKind
  version: number
  user: DemoUserSeed
  teammate: DemoUserSeed
  plan: { commercialPlanId: string; subscriptionCredits: number; permanentCredits: number }
  business: BusinessDoc
  members: BusinessMemberDoc[]
  applications: ConnectedApplicationDoc[]
  domain: BusinessDomainDoc
  project: MirrorProject
  buildProject: MirrorProject
  analyticsEvents: AnalyticsEventDoc[]
  buildAnalyticsEvents: AnalyticsEventDoc[]
  runtimeUsage: RuntimeUsageDoc[]
  demoEarnings: DemoEarningDoc[]
  seoAudit: SeoAuditDoc
  agents: AutonomousAgentDoc[]
  runs: AgentRunDoc[]
  findings: AgentFindingDoc[]
  snapshots: AgentMetricSnapshotDoc[]
  memory: AgentMemoryDoc
  tasks: AgentTaskDoc[]
  activity: AgentActivityDoc[]
  agentEvents: AgentEventDoc[]
  sweep: AgentSweepRecordDoc
  growthPurchase: GrowthPackagePurchaseDoc
  knowledgeDocuments: BusinessKnowledgeDocumentDoc[]
  contentItems: ContentItemDoc[]
  subscription: SubscriptionRecord
  creditLedger: CreditLedgerEntry[]
  referralLink: ReferralLinkDoc
  assistantConversations: AssistantConversationDoc[]
  cofounderConversations: CofounderConversationMongoDoc[]
  suggestion?: SeoSuggestionDoc
}

export type DemoObjectId = ObjectId
