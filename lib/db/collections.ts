import { getDb } from "@/lib/db/mongodb"
import type { UserDoc, SessionDoc, VerificationTokenDoc, RateLimitDoc, ProjectAssetDoc, ProjectAttachmentDoc, ProviderUsageDoc, TopUpDoc, PublishEventDoc, ReferralDoc, ReferralLinkDoc, DocFeedbackDoc, WebhookEventDoc, PlanningRunDoc, ProjectLikeDoc, UserFollowDoc, ProjectForkDoc, ProjectGitHubDoc, SeoAuditDoc, ContentItemDoc, BrandProfileDoc, GrowthTaskDoc, GrowthTaskHistoryDoc, CampaignDoc, CampaignHistoryDoc, AnalyticsEventDoc, BillingResourceLockDoc, BillingResourceHoldDoc } from "@/lib/types/db"
import type {
  BusinessDoc,
  BusinessMemberDoc,
  BusinessNotificationDeliveryDoc,
  BusinessNotificationPreferencesDoc,
  BusinessRolloutDoc,
  ConnectedApplicationDoc,
} from "@/lib/types/business"
import type {
  BuilderConnectionDoc,
  BuilderDispatchJobDoc,
  BuilderOAuthStateDoc,
  ImplementationTaskDoc,
  ImplementationTaskEventDoc,
} from "@/lib/types/builder"
import type {
  FeatureRequestDoc,
  FeatureRequestInternalNoteDoc,
  FeatureRequestStatusHistoryDoc,
  FeatureRequestUpdateDoc,
  FeatureRequestVoteDoc,
} from "@/lib/feature-requests/types"
import type { MirrorProject, BuildRun } from "@/lib/types/project"
import type { BusinessDomainDoc } from "@/lib/types/business-intake"
import type { BusinessKnowledgeChunkDoc, BusinessKnowledgeDocumentDoc } from "@/lib/types/business-knowledge"
import type { SeoSuggestionDoc } from "@/lib/types/seo-suggestion"
import type { CofounderConversationMongoDoc, PendingActionRecord } from "@/lib/cofounder/types"
import type { AssistantConversationMongoDoc } from "@/lib/types/assistant-conversation"
import type {
  SocialAccountDoc,
  SocialPostDoc,
  SocialUploadDoc,
  SocialWorkspaceDoc,
} from "@/lib/types/social"
import type { CofounderModelTierDoc } from "@/lib/cofounder/models"
import type {
  AutonomousAgentDoc,
  AgentRunDoc,
  AgentReportShareDoc,
  AgentFindingDoc,
  AgentMetricSnapshotDoc,
  AgentMemoryDoc,
  AgentTaskDoc,
  AgentActivityDoc,
  AgentEventDoc,
  AgentSweepRecordDoc,
} from "@/lib/types/autonomous-agents"
import type { CronRunDoc } from "@/lib/types/cron"
import type { ProjectChatMongoDoc } from "@/lib/types/collab-chat"
import type { CreditLedgerEntry, BuildAuthorization, PaymentRecord, SubscriptionRecord, EntitlementVersionRecord, PlanCatalogVersionRecord } from "@/lib/billing/billing-types"
import type { CommercialProductDoc, CommercialProductVersionDoc, DodoProductMappingDoc, CommercialCatalogVersionDoc, CatalogStateDoc, CatalogSnapshotDoc } from "@/lib/billing/catalog/types"
import { ensureCommercialCatalogIndexes } from "@/lib/billing/catalog/indexes"
import { ensureOAuthIdentityIndexes, OAUTH_IDENTITY_INDEXES } from "@/lib/auth/oauth-identity-indexes"
import type { ResourceDoc } from "@/lib/resources/admin-types"
import type { LessonDoc } from "@/lib/lessons/admin-types"
import type { GeneratedLessonDoc } from "@/lib/lessons/types"
import type { LessonCategoryDoc } from "@/lib/lessons/taxonomy"
import type { LearningPathDoc } from "@/lib/lessons/paths"
import type { UserLessonActivityDoc } from "@/lib/lessons/activity"
import type {
  BlogArticleDoc,
  BlogCampaignDoc,
  BlogCategoryDoc,
  BlogNewsletterDoc,
  BlogRedirectDoc,
  BlogRevisionDoc,
  BlogSettingsDoc,
  BlogStatDoc,
} from "@/lib/blog/types"
import type {
  FeedbackAttachmentDoc,
  FeedbackCommentDoc,
  FeedbackIncidentDoc,
  FeedbackReportDoc,
  FeedbackRewardDoc,
  FeedbackSettingsDoc,
} from "@/lib/feedback/types"
import type { SiteSettingsDoc } from "@/lib/site-settings"
import { isShutdownError } from "@/lib/server/benign-disconnect"

/** Cache the Db reference across hot reloads so we don't re-resolve per call. */
const globalForDb = globalThis as unknown as {
  __mirrorDb?: Awaited<ReturnType<typeof getDb>>
  // Shared across module instances (HMR / duplicated bundles) so the index
  // bootstrap runs exactly once per process no matter how many callers race.
  __mirrorIndexesPromise?: Promise<void>
  __mirrorIndexesReady?: boolean
  /** After a failed bootstrap, do not retry on every request (see below). */
  __mirrorIndexesRetryAt?: number
}
let dbReady = false

async function getDbCached() {
  if (!globalForDb.__mirrorDb) globalForDb.__mirrorDb = await getDb()
  // Ensure indexes once after the first connection — never block requests
  // after the initial call.
  if (!dbReady) {
    dbReady = true
    ensureIndexes().catch((e) => console.error("[v0] ensureIndexes: startup failed", e))
  }
  return globalForDb.__mirrorDb
}

export async function usersCol() {
  return (await getDbCached()).collection<UserDoc>("users")
}
export async function sessionsCol() {
  return (await getDbCached()).collection<SessionDoc>("sessions")
}
export async function verificationTokensCol() {
  return (await getDbCached()).collection<VerificationTokenDoc>("verification_tokens")
}
export async function rateLimitsCol() {
  return (await getDbCached()).collection<RateLimitDoc>("rate_limits")
}
export async function projectsCol() {
  return (await getDbCached()).collection<MirrorProject & { _id?: unknown }>("projects")
}
export async function buildRunsCol() {
  return (await getDbCached()).collection<BuildRun & { _id?: unknown }>("build_runs")
}
export async function projectAssetsCol() {
  return (await getDbCached()).collection<ProjectAssetDoc>("project_assets")
}
export async function projectAttachmentsCol() {
  return (await getDbCached()).collection<ProjectAttachmentDoc>("project_attachments")
}
export async function providerUsageCol() {
  return (await getDbCached()).collection<ProviderUsageDoc>("provider_usage")
}
export async function topupsCol() {
  return (await getDbCached()).collection<TopUpDoc & { _id?: unknown }>("topups")
}
export async function publishEventsCol() {
  return (await getDbCached()).collection<PublishEventDoc & { _id?: unknown }>("publish_events")
}
export async function referralsCol() {
  return (await getDbCached()).collection<ReferralDoc & { _id?: unknown }>("referrals")
}
export async function referralLinksCol() {
  return (await getDbCached()).collection<ReferralLinkDoc & { _id?: unknown }>("referral_links")
}
export async function docFeedbackCol() {
  return (await getDbCached()).collection<DocFeedbackDoc & { _id?: unknown }>("doc_feedback")
}
export async function resourcesCol() {
  return (await getDbCached()).collection<ResourceDoc & { _id?: unknown }>("resources")
}

/**
 * Operator-published business lessons (/admin/lessons). Global founder-facing
 * library entries, stage-tagged and merged over the in-code core curriculum.
 * The core curriculum stays in code — these documents are ADDITIONS.
 */
export async function lessonsCol() {
  return (await getDbCached()).collection<LessonDoc & { _id?: unknown }>("lessons")
}

/**
 * Per-project AI lesson packs (`business_lessons`). Ownership-scoped by
 * userId + projectId; a run inserts a new versioned pack and archives the
 * previous active one. Link-only by projectId — never embedded in `projects`.
 */
export async function businessLessonsCol() {
  return (await getDbCached()).collection<GeneratedLessonDoc & { _id?: unknown }>("business_lessons")
}

/** Operator overrides for the curated lesson taxonomy (names, order, hidden). */
export async function lessonCategoriesCol() {
  return (await getDbCached()).collection<LessonCategoryDoc & { _id?: unknown }>("lesson_categories")
}

/** Admin-managed learning paths; built-in defaults are overlaid at read. */
export async function learningPathsCol() {
  return (await getDbCached()).collection<LearningPathDoc & { _id?: unknown }>("learning_paths")
}

/** Per-user lesson activity — one row per user + lesson (unique index). */
export async function userLessonsCol() {
  return (await getDbCached()).collection<UserLessonActivityDoc & { _id?: unknown }>("user_lessons")
}
export async function webhookEventsCol() {
  return (await getDbCached()).collection<WebhookEventDoc & { _id?: unknown }>("webhook_events")
}

// ─── Unified Billing Collections ─────────────────────────────────────────────

export async function creditLedgerCol() {
  return (await getDbCached()).collection<CreditLedgerEntry>("credit_ledger")
}

export async function buildAuthorizationsCol() {
  return (await getDbCached()).collection<BuildAuthorization>("build_authorizations")
}

export async function paymentRecordsCol() {
  return (await getDbCached()).collection<PaymentRecord>("payment_records")
}

export async function subscriptionRecordsCol() {
  return (await getDbCached()).collection<SubscriptionRecord>("subscription_records")
}

/** Published entitlement catalog versions (Phase A1). Immutable per version. */
export async function entitlementVersionsCol() {
  return (await getDbCached()).collection<EntitlementVersionRecord>("entitlement_versions")
}

/** Published price book versions (Phase A1). Immutable per version. */
export async function planCatalogVersionsCol() {
  return (await getDbCached()).collection<PlanCatalogVersionRecord>("plan_catalog_versions")
}

/** A7.0 commercial catalog: stable product identities. */
export async function commercialProductsCol() {
  return (await getDbCached()).collection<CommercialProductDoc>("commercial_products")
}

/** A7.0 commercial catalog: immutable product versions. */
export async function commercialProductVersionsCol() {
  return (await getDbCached()).collection<CommercialProductVersionDoc>("commercial_product_versions")
}

/** A7.0 commercial catalog: ATAI version ↔ Dodo product mappings. */
export async function dodoProductMappingsCol() {
  return (await getDbCached()).collection<DodoProductMappingDoc>("dodo_product_mappings")
}

/** A7.0 commercial catalog: immutable publication snapshots. */
export async function commercialCatalogVersionsCol() {
  return (await getDbCached()).collection<CommercialCatalogVersionDoc>("commercial_catalog_versions")
}

/** The current catalog generation counter used by the cached snapshot layer. */
export async function commercialCatalogStateCol() {
  return (await getDbCached()).collection<CatalogStateDoc>("commercial_catalog_state")
}

/** Last successfully resolved catalog snapshot, for cold starts and DB outages. */
export async function commercialCatalogSnapshotsCol() {
  return (await getDbCached()).collection<CatalogSnapshotDoc>("commercial_catalog_snapshots")
}

/**
 * Short-lived locks and holds for entitlement capacity. Locks serialize a
 * check-and-reserve section; holds are the durable capacity claim that bridges
 * authorization, provider work and the final project/asset write.
 */
export async function billingResourceLocksCol() {
  return (await getDbCached()).collection<BillingResourceLockDoc>("billing_resource_locks")
}

export async function billingResourceHoldsCol() {
  return (await getDbCached()).collection<BillingResourceHoldDoc>("billing_resource_holds")
}

export async function planningRunsCol() {
  return (await getDbCached()).collection<PlanningRunDoc & { _id?: unknown }>("planning_runs")
}

/**
 * Captured page screenshots for the click heatmap fallback. Keyed by
 * business + absolute page URL so two businesses can never read each other's
 * capture, with a TTL index so an expired provider URL is never served.
 */
export async function sitePreviewShotsCol() {
  return (await getDbCached()).collection<SitePreviewShotDoc & { _id?: unknown }>("site_preview_shots")
}

export async function firecrawlCacheCol() {
  return (await getDbCached()).collection<FirecrawlCacheDoc & { _id?: unknown }>("firecrawl_cache")
}

/**
 * SEO audit history (Phase 3 — W2). A durable per-run record of a
 * deterministic audit of a project's own deployed URL. Separate from the
 * transient `firecrawl_cache` (TTL) so audit findings persist and can be
 * compared over time. Link-only by projectId — never embedded in `projects`.
 */
export async function seoAuditsCol() {
  return (await getDbCached()).collection<SeoAuditDoc & { _id?: unknown }>("seo_audits")
}

/**
 * Marketing Studio content drafts (Phase 4 — W3). Durable, immutable-version
 * drafts of AI-generated marketing copy, always labeled with an `origin` that
 * keeps them DISTINCT from the business-plan `specification` prose. Link-only
 * by projectId — never embedded in `projects`. No publish state (that needs the
 * job substrate, deferred to W4/W5).
 */
export async function contentItemsCol() {
  return (await getDbCached()).collection<ContentItemDoc & { _id?: unknown }>("content_items")
}

/**
 * Persisted brand profile (Phase 4 v2). ONE row per project, founder-authored
 * preferences that ground every generation. Link-only by projectId — never
 * embedded in `projects`, and never a measured signal.
 */
export async function brandProfilesCol() {
  return (await getDbCached()).collection<BrandProfileDoc & { _id?: unknown }>("brand_profiles")
}

/**
 * Managed growth tasks (Phase 5 — W4). A durable per-project LIST of next-step
 * tasks with status/priority/due, plus an append-only history. This is NOT a
 * scheduler — no timer here executes anything (the job substrate does not
 * exist). Link-only by projectId — never embedded in `projects`.
 */
export async function growthTasksCol() {
  return (await getDbCached()).collection<GrowthTaskDoc & { _id?: unknown }>("growth_tasks")
}

/** Append-only lifecycle trail for growth tasks. Never updated or deleted. */
export async function growthTaskHistoryCol() {
  return (await getDbCached()).collection<GrowthTaskHistoryDoc & { _id?: unknown }>("growth_task_history")
}

/**
 * Campaign PLANS (Phase 6 — W5). Objectives/channels/budget are tracked, never
 * executed or spent — there is no execution/scheduling table because the job
 * substrate does not exist and is not faked. Link-only by projectId.
 */
export async function campaignsCol() {
  return (await getDbCached()).collection<CampaignDoc & { _id?: unknown }>("campaigns")
}

/** Append-only lifecycle trail for campaigns. Never updated or deleted. */
export async function campaignHistoryCol() {
  return (await getDbCached()).collection<CampaignHistoryDoc & { _id?: unknown }>("campaign_history")
}

export async function projectLikesCol() {
  return (await getDbCached()).collection<ProjectLikeDoc & { _id?: unknown }>("project_likes")
}

export async function userFollowsCol() {
  return (await getDbCached()).collection<UserFollowDoc & { _id?: unknown }>("user_follows")
}

export async function projectForksCol() {
  return (await getDbCached()).collection<ProjectForkDoc & { _id?: unknown }>("project_forks")
}

export async function projectGitHubCol() {
  return (await getDbCached()).collection<ProjectGitHubDoc & { _id?: unknown }>("project_github")
}

/**
 * Domain ownership records (Phase 1.5). ONE row per claimed hostname per
 * business, holding the current challenge (hashed token only) and a bounded
 * status history. Its own collection because hostname uniqueness is a
 * CROSS-BUSINESS question — it cannot be enforced from inside a project
 * document. Link-only by projectId; the verification target is always the
 * exact hostname, never the registrable domain.
 */
export async function businessDomainsCol() {
  return (await getDbCached()).collection<BusinessDomainDoc & { _id?: import("mongodb").ObjectId }>("business_domains")
}

export async function businessesCol() {
  return (await getDbCached()).collection<BusinessDoc>("businesses")
}
export async function connectedApplicationsCol() {
  return (await getDbCached()).collection<ConnectedApplicationDoc>("connected_applications")
}
export async function businessMembersCol() {
  return (await getDbCached()).collection<BusinessMemberDoc>("business_members")
}

/** Social publishing: one workspace per business or project. */
export async function socialWorkspacesCol() {
  return (await getDbCached()).collection<SocialWorkspaceDoc>("social_workspaces")
}
export async function socialAccountsCol() {
  return (await getDbCached()).collection<SocialAccountDoc>("social_accounts")
}
export async function socialPostsCol() {
  return (await getDbCached()).collection<SocialPostDoc>("social_posts")
}
export async function socialUploadsCol() {
  return (await getDbCached()).collection<SocialUploadDoc>("social_uploads")
}

/** Business knowledge base: one row per source document. */
export async function businessKnowledgeDocumentsCol() {
  return (await getDbCached()).collection<BusinessKnowledgeDocumentDoc>("business_knowledge_documents")
}

/** Search index: embedded chunks scoped by business (and private owner). */
export async function businessKnowledgeChunksCol() {
  return (await getDbCached()).collection<BusinessKnowledgeChunkDoc>("business_knowledge_chunks")
}

/** One notification-preferences document per business. Missing means defaults. */
export async function businessNotificationPreferencesCol() {
  return (await getDbCached()).collection<BusinessNotificationPreferencesDoc>("business_notification_preferences")
}

/** Short-lived delivery claims so a retried sweep cannot send twice. */
export async function businessNotificationDeliveriesCol() {
  return (await getDbCached()).collection<BusinessNotificationDeliveryDoc>("business_notification_deliveries")
}

/** Admin-controlled rollout switch for the connected-business workspace. */
export async function businessRolloutCol() {
  return (await getDbCached()).collection<BusinessRolloutDoc>("business_rollout")
}

/** Persistent co-founder suggestion files for the SEO & conversion journey. */
export async function seoSuggestionsCol() {
  return (await getDbCached()).collection<SeoSuggestionDoc>("seo_suggestion_files")
}

/** One builder connection per business and provider. Secrets are ciphertext. */
export async function builderConnectionsCol() {
  return (await getDbCached()).collection<BuilderConnectionDoc>("builder_connections")
}

/** Durable implementation tasks. The prompt and every external id live here. */
export async function implementationTasksCol() {
  return (await getDbCached()).collection<ImplementationTaskDoc>("implementation_tasks")
}

/** Append-only task lifecycle trail. */
export async function implementationTaskEventsCol() {
  return (await getDbCached()).collection<ImplementationTaskEventDoc>("implementation_task_events")
}

/** Durable dispatch outbox. Provider work is claimed here, not in the browser request. */
export async function builderDispatchJobsCol() {
  return (await getDbCached()).collection<BuilderDispatchJobDoc>("builder_dispatch_jobs")
}

/** Persistent autonomous agents, one row per founder-configured worker. */
export async function autonomousAgentsCol() {
  return (await getDbCached()).collection<AutonomousAgentDoc>("autonomous_agents")
}

/** Durable queue and history for autonomous agent runs. */
export async function agentRunsCol() {
  return (await getDbCached()).collection<AgentRunDoc>("agent_runs")
}

/** Read-only public links to completed agent reports. */
export async function agentReportSharesCol() {
  return (await getDbCached()).collection<AgentReportShareDoc>("agent_report_shares")
}

/** Shared, deduplicated business findings. One row per real issue/opportunity. */
export async function agentFindingsCol() {
  return (await getDbCached()).collection<AgentFindingDoc>("agent_findings")
}

/** Numeric business readings captured per run for change detection. */
export async function agentMetricSnapshotsCol() {
  return (await getDbCached()).collection<AgentMetricSnapshotDoc>("agent_metric_snapshots")
}

/** Bounded business memory shared by every agent on a business. */
export async function agentMemoryCol() {
  return (await getDbCached()).collection<AgentMemoryDoc>("agent_memory")
}

/** Proposed/approved work produced by agents. */
export async function agentTasksCol() {
  return (await getDbCached()).collection<AgentTaskDoc>("agent_tasks")
}

/** Append-only activity trail for the AI team workspace. */
export async function agentActivityCol() {
  return (await getDbCached()).collection<AgentActivityDoc>("agent_activity")
}

/** Durable, deduplicated event queue for event-driven agent runs. */
export async function agentEventsCol() {
  return (await getDbCached()).collection<AgentEventDoc>("agent_events")
}

/** One row per scheduler sweep, so the UI can state when it actually ran. */
export async function agentSweepsCol() {
  return (await getDbCached()).collection<AgentSweepRecordDoc>("agent_sweeps")
}

/** One row per scheduled-job invocation, including its returned values. */
export async function cronRunsCol() {
  return (await getDbCached()).collection<CronRunDoc>("cron_runs")
}

/** Short-lived Lovable MCP OAuth state; deleted on callback. */
export async function builderOAuthStatesCol() {
  return (await getDbCached()).collection<BuilderOAuthStateDoc>("builder_oauth_states")
}

export async function featureRequestsCol() {
  return (await getDbCached()).collection<FeatureRequestDoc & { _id?: unknown }>("feature_requests")
}

export async function featureRequestVotesCol() {
  return (await getDbCached()).collection<FeatureRequestVoteDoc & { _id?: unknown }>("feature_request_votes")
}

export async function featureRequestStatusHistoryCol() {
  return (await getDbCached()).collection<FeatureRequestStatusHistoryDoc & { _id?: unknown }>("feature_request_status_history")
}

export async function featureRequestUpdatesCol() {
  return (await getDbCached()).collection<FeatureRequestUpdateDoc & { _id?: unknown }>("feature_request_updates")
}

export async function featureRequestInternalNotesCol() {
  return (await getDbCached()).collection<FeatureRequestInternalNoteDoc & { _id?: unknown }>("feature_request_internal_notes")
}

// ─── Co-founder workspace collections ────────────────────────────────────────

export async function cofounderConversationsCol() {
  return (await getDbCached()).collection<CofounderConversationMongoDoc>("cofounder_conversations")
}

/** Saved transcripts for the in-page SEO Specialist and Analytics Team panels. */
export async function assistantConversationsCol() {
  return (await getDbCached()).collection<AssistantConversationMongoDoc>("assistant_conversations")
}

export async function cofounderPendingActionsCol() {
  return (await getDbCached()).collection<PendingActionRecord>("cofounder_pending_actions")
}

/** Admin-managed AI co-founder engine catalog (name → model → price). */
export async function cofounderModelTiersCol() {
  return (await getDbCached()).collection<CofounderModelTierDoc>("cofounder_model_tiers")
}

/** Project-scoped co-founder conversation threads (Collaborate workspace). */
export async function projectChatsCol() {
  return (await getDbCached()).collection<ProjectChatMongoDoc>("project_chats")
}

/**
 * First-party product analytics events (runtime `analytics` capability).
 * Project-scoped by the authenticated API key; a TTL index on `expiresAt`
 * auto-purges events after the retention window. Link-only by projectId.
 */
export async function analyticsEventsCol() {
  return (await getDbCached()).collection<AnalyticsEventDoc>("analytics_events")
}

/**
 * Atai Insights — the platform blog / Content Studio. Articles are the single
 * source of truth for /blog; the legacy `blog/*.md` files are a one-time import
 * seed, not a parallel publishing system.
 */
export async function blogArticlesCol() {
  return (await getDbCached()).collection<BlogArticleDoc & { _id?: unknown }>("blog_articles")
}
export async function blogCategoriesCol() {
  return (await getDbCached()).collection<BlogCategoryDoc & { _id?: unknown }>("blog_categories")
}
export async function blogRedirectsCol() {
  return (await getDbCached()).collection<BlogRedirectDoc & { _id?: unknown }>("blog_redirects")
}
export async function blogRevisionsCol() {
  return (await getDbCached()).collection<BlogRevisionDoc & { _id?: unknown }>("blog_revisions")
}
export async function blogStatsCol() {
  return (await getDbCached()).collection<BlogStatDoc & { _id?: unknown }>("blog_stats")
}
export async function blogNewsletterCol() {
  return (await getDbCached()).collection<BlogNewsletterDoc & { _id?: unknown }>("blog_newsletter")
}
export async function blogSettingsCol() {
  return (await getDbCached()).collection<BlogSettingsDoc & { _id?: unknown }>("blog_settings")
}
export async function blogCampaignsCol() {
  return (await getDbCached()).collection<BlogCampaignDoc & { _id?: unknown }>("blog_campaigns")
}

// ─── Atai Feedback Hub collections ───────────────────────────────────────────

export async function feedbackReportsCol() {
  return (await getDbCached()).collection<FeedbackReportDoc & { _id?: unknown }>("feedback_reports")
}
export async function feedbackCommentsCol() {
  return (await getDbCached()).collection<FeedbackCommentDoc & { _id?: unknown }>("feedback_comments")
}
export async function feedbackIncidentsCol() {
  return (await getDbCached()).collection<FeedbackIncidentDoc & { _id?: unknown }>("feedback_incidents")
}
export async function feedbackRewardsCol() {
  return (await getDbCached()).collection<FeedbackRewardDoc & { _id?: unknown }>("feedback_rewards")
}
export async function feedbackAttachmentsCol() {
  return (await getDbCached()).collection<FeedbackAttachmentDoc & { _id?: unknown }>("feedback_attachments")
}
export async function feedbackSettingsCol() {
  return (await getDbCached()).collection<FeedbackSettingsDoc & { _id?: unknown }>("feedback_settings")
}

// ─── Site-wide settings ──────────────────────────────────────────────────────

export async function siteSettingsCol() {
  return (await getDbCached()).collection<SiteSettingsDoc & { _id?: unknown }>("site_settings")
}

/** Append-only audit trail for every administrative feedback action. */
export async function feedbackAuditCol() {
  return (await getDbCached()).collection<{
    id: string
    reportId: string | null
    actorId: string
    action: string
    detail?: string
    createdAt: number
  } & { _id?: unknown }>("feedback_audit")
}

// ─── Type Definitions for Firecrawl Cache ────────────────────────────────────

export interface SitePreviewShotDoc {
  key: string
  businessId: string
  imageUrl: string
  capturedAt: number
  expiresAt: number
}

export interface FirecrawlCacheDoc {
  url: string // normalized URL (cache key)
  evidence: unknown // WebsiteEvidence JSON
  crawlMode: "smart" | "deep"
  collectedAt: number
  expiresAt: number // TTL for cache invalidation
  createdAt: number
}

/**
 * Drop legacy non-sparse unique id indexes once per process. These exist on
 * older databases where `id: null` records broke uniqueness; after dropping
 * they are replaced by the sparse versions below.
 */
let legacyIndexesDropped = false
async function dropLegacyIndexes() {
  if (legacyIndexesDropped) return
  legacyIndexesDropped = true
  const [users, projects, buildRuns, assets, usage, topups] = await Promise.all([
    usersCol(), projectsCol(), buildRunsCol(), projectAssetsCol(), providerUsageCol(), topupsCol(),
  ])
  await dropLegacyOAuthIdentityIndexes(users)
  await Promise.all([
    projects.dropIndex("id_1").catch(() => undefined),
    buildRuns.dropIndex("id_1").catch(() => undefined),
    assets.dropIndex("id_1").catch(() => undefined),
    usage.dropIndex("id_1").catch(() => undefined),
    // Legacy Mobile Money TTL — it auto-deleted historical top-up records,
    // which must be preserved for audit/reconciliation/support after the
    // gateway was discontinued. Dropping the index stops further deletion;
    // no documents are deleted here.
    topups.dropIndex("expiresAt_1").catch(() => undefined),
  ])
}

/**
 * Remove the old non-unique `googleId_1` / `githubId_1` indexes. A unique index
 * cannot be created over the same key with different options, and the old
 * index is the one that allowed two accounts to share an OAuth identity.
 * New indexes carry explicit names, so this never drops the replacement.
 */
async function dropLegacyOAuthIdentityIndexes(users: Awaited<ReturnType<typeof usersCol>>): Promise<void> {
  const indexes = await users.listIndexes().toArray().catch(() => [])
  for (const index of indexes) {
    const keys = Object.keys(index.key ?? {})
    if (keys.length !== 1) continue
    const field = keys[0]
    if (field !== "googleId" && field !== "githubId") continue
    if (index.name === OAUTH_IDENTITY_INDEXES[field] && index.unique) continue
    await users.dropIndex(index.name ?? "").catch(() => undefined)
  }
}

/**
 * Create indexes idempotently on first DB access (spec section 20). Mongo's
 * `createIndex` is a no-op if an equivalent index already exists, so this is
 * safe to call repeatedly and cheap after the first call per process.
 */
const INDEX_RETRY_COOLDOWN_MS = 60_000

export async function ensureIndexes(): Promise<void> {
  if (globalForDb.__mirrorIndexesReady) return
  if (globalForDb.__mirrorIndexesPromise) return globalForDb.__mirrorIndexesPromise
  // A failed bootstrap used to be retried by every single caller (rate limits,
  // auth helpers, …), which re-ran the whole index build concurrently and kept
  // hammering an already-struggling pool. Back off instead.
  if (globalForDb.__mirrorIndexesRetryAt && Date.now() < globalForDb.__mirrorIndexesRetryAt) return

  globalForDb.__mirrorIndexesPromise = runEnsureIndexes()
    .then(() => {
      globalForDb.__mirrorIndexesReady = true
    })
    .catch((error) => {
      // Index creation is best-effort — never fail a request over it. A close
      // during shutdown is not a failure, so it is not worth an error line.
      if (!isShutdownError(error)) console.error("[v0] ensureIndexes: failed", error)
      globalForDb.__mirrorIndexesRetryAt = Date.now() + INDEX_RETRY_COOLDOWN_MS
    })
    .finally(() => {
      globalForDb.__mirrorIndexesPromise = undefined
    })
  return globalForDb.__mirrorIndexesPromise
}

/**
 * Process index creation in small batches to avoid exhausting the connection
 * pool during startup. Each batch waits for completion before starting the
 * next, allowing regular queries to interleave.
 */
async function batchedIndexCreation(operations: Array<Promise<unknown>>, batchSize = 5): Promise<void> {
  for (let i = 0; i < operations.length; i += batchSize) {
    const batch = operations.slice(i, i + batchSize)
    await Promise.all(batch)
  }
}

async function runEnsureIndexes(): Promise<void> {
  const [users, sessions, tokens, rateLimits, projects, buildRuns, assets, usage] = await Promise.all([
    usersCol(), sessionsCol(), verificationTokensCol(), rateLimitsCol(),
    projectsCol(), buildRunsCol(), projectAssetsCol(), providerUsageCol(),
  ])

  // Drop legacy indexes once, then create all indexes.
  await dropLegacyIndexes()

  // Critical path indexes first (users, sessions, tokens) — these are needed
  // for authentication and are the hottest queries. Process in small batches
  // to avoid saturating the pool during startup.
  await batchedIndexCreation([
    users.createIndex({ email: 1 }, { unique: true }),
    users.createIndex({ referralCode: 1 }, { sparse: true }),
    // Supports findUserById: findOne({ id, deletedAt: { $exists: false } })
    // Without this compound index, every session resolution does a collection
    // scan on users, holding a pool connection longer than necessary.
    users.createIndex({ id: 1, deletedAt: 1 }, { sparse: true, name: "users_id_deleted" }),
    // Supports lookups and expiry queries on individual credit buckets
    users.createIndex({ "creditBuckets.subscriptionId": 1 }, { sparse: true }),
    users.createIndex({ "creditBuckets.expiresAt": 1 }, { sparse: true }),
    // Supports the admin "top users by credits" query: find non-deleted users
    // sorted by credits descending — without this index it requires a full
    // collection scan + in-memory sort.
    users.createIndex({ deletedAt: 1, credits: -1 }, { sparse: true, name: "users_credits_desc" }),
    sessions.createIndex({ tokenHash: 1 }, { unique: true }),
    sessions.createIndex({ userId: 1 }),
    sessions.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    tokens.createIndex({ tokenHash: 1 }, { unique: true }),
    tokens.createIndex({ userId: 1, purpose: 1 }),
    tokens.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    rateLimits.createIndex({ key: 1 }, { unique: true }),
    rateLimits.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    projects.createIndex({ id: 1 }, { unique: true, sparse: true, name: "projects_id_unique" }),
    projects.createIndex({ requestedProjectId: 1 }, { unique: true, sparse: true, name: "projects_requested_project_id_unique" }),
    projects.createIndex({ userId: 1, updatedAt: -1 }),
    projects.createIndex(
      { "infrastructure.status": 1, "infrastructure.expiresAt": 1 },
      { name: "projects_infrastructure_lifecycle" },
    ),
    // Anchor lookup: a connected business resolves its hidden project by this
    // field. Sparse because an ordinary build project never has one.
    projects.createIndex({ businessId: 1 }, { sparse: true, name: "projects_business_id" }),
    buildRuns.createIndex({ id: 1 }, { unique: true, sparse: true, name: "build_runs_id_unique" }),
    buildRuns.createIndex({ mirrorProjectId: 1, startedAt: -1 }),
    assets.createIndex({ id: 1 }, { unique: true, sparse: true, name: "project_assets_id_unique" }),
    assets.createIndex({ userId: 1, createdAt: -1 }),
    usage.createIndex({ id: 1 }, { unique: true, sparse: true, name: "provider_usage_id_unique" }),
    usage.createIndex({ provider: 1, createdAt: -1 }),
  ])

  // OAuth identities must be one-to-one. The preflight reports collisions
  // instead of silently unlinking an account; unique partial indexes make the
  // final check atomic when two callbacks race.
  const oauthIndexes = await ensureOAuthIdentityIndexes(users)
  if (oauthIndexes.error) {
    if (!isShutdownError(oauthIndexes.error)) console.error("[v0] ensureIndexes: OAuth identity indexes failed", oauthIndexes.error)
  }

  // Publish event indexes
  const publishEvents = await publishEventsCol()
  await batchedIndexCreation([
    publishEvents.createIndex({ id: 1 }, { unique: true, sparse: true, name: "publish_events_id_unique" }),
    publishEvents.createIndex({ userId: 1, createdAt: -1 }),
    publishEvents.createIndex({ projectId: 1, createdAt: -1 }),
    publishEvents.createIndex({ status: 1, createdAt: -1 }),
    publishEvents.createIndex({ createdAt: -1 }),
  ])

  // Project attachment indexes — attachments are looked up by project at
  // launch and deleted by project in the delete cascade (no TTL: a founder
  // may legitimately build weeks after attaching).
  const attachments = await projectAttachmentsCol()
  await batchedIndexCreation([
    attachments.createIndex({ id: 1 }, { unique: true, sparse: true, name: "project_attachments_id_unique" }),
    attachments.createIndex({ projectId: 1 }),
  ])

  // Top-up indexes (historical Mobile Money records — retained permanently
  // for audit/support; NO TTL: the gateway is discontinued but its records
  // must not be auto-deleted by routine index creation)
  const topups = await topupsCol()
  await batchedIndexCreation([
    topups.createIndex({ id: 1 }, { unique: true, sparse: true, name: "topups_id_unique" }),
    topups.createIndex({ userId: 1, createdAt: -1 }),
    topups.createIndex({ paymentReference: 1 }, { unique: true }),
    topups.createIndex({ status: 1, createdAt: -1 }),
  ]).catch((error) => {
    // Log but don't crash — indexes are best-effort; the app can still
    // function (albeit slower) without them on the first request.
    if (!isShutdownError(error)) console.error("[v0] ensureIndexes: failed", error)
  })

  // Referral indexes
  const referrals = await referralsCol()
  const referralLinks = await referralLinksCol()
  await batchedIndexCreation([
    referrals.createIndex({ id: 1 }, { unique: true, sparse: true, name: "referrals_id_unique" }),
    referrals.createIndex({ referrerUserId: 1, createdAt: -1 }),
    referrals.createIndex({ referredUserId: 1 }, { unique: true }),
    referrals.createIndex({ referralCode: 1 }),
    referralLinks.createIndex({ id: 1 }, { unique: true, name: "referral_links_id_unique" }),
    referralLinks.createIndex({ userId: 1, createdAt: 1 }),
    // Two active links per account: a unique (userId, slot) pair, with
    // deleted rows excluded so deleting frees the slot. `deletedAt: null`
    // matches both null and missing, as MongoDB partial indexes require.
    referralLinks.createIndex(
      { userId: 1, slot: 1 },
      { unique: true, partialFilterExpression: { deletedAt: null }, name: "referral_links_user_slot_unique" },
    ),
    referralLinks.createIndex(
      { code: 1 },
      { unique: true, partialFilterExpression: { deletedAt: null }, name: "referral_links_code_unique" },
    ),
  ])

  // Doc feedback indexes
  const docFeedback = await docFeedbackCol()
  await batchedIndexCreation([
    docFeedback.createIndex({ key: 1 }, { unique: true, name: "doc_feedback_key_unique" }),
    docFeedback.createIndex({ sectionId: 1, vote: 1 }),
  ])

  // Resource library indexes
  const resources = await resourcesCol()
  await batchedIndexCreation([
    resources.createIndex({ id: 1 }, { unique: true, sparse: true, name: "resources_id_unique" }),
    resources.createIndex({ category: 1, slug: 1 }, { unique: true, name: "resources_category_slug_unique" }),
    resources.createIndex({ status: 1, updatedAtMs: -1 }),
    resources.createIndex({ featured: 1, status: 1, publishedAt: -1 }),
  ])

  // Atai Insights (blog) indexes. Slugs are the public URL identity; the
  // public read path filters by status and sorts by publication date.
  const blogArticles = await blogArticlesCol()
  await batchedIndexCreation([
    blogArticles.createIndex({ id: 1 }, { unique: true, sparse: true, name: "blog_articles_id_unique" }),
    blogArticles.createIndex({ slug: 1 }, { unique: true, name: "blog_articles_slug_unique" }),
    blogArticles.createIndex({ status: 1, publishedAt: -1 }),
    blogArticles.createIndex({ category: 1, status: 1 }),
    blogArticles.createIndex({ scheduledFor: 1, status: 1 }),
    // The admin list is sorted by recency.
    blogArticles.createIndex({ updatedAtMs: -1 }),
  ])
  const blogCategories = await blogCategoriesCol()
  await batchedIndexCreation([
    blogCategories.createIndex({ id: 1 }, { unique: true, sparse: true, name: "blog_categories_id_unique" }),
    blogCategories.createIndex({ slug: 1 }, { unique: true, name: "blog_categories_slug_unique" }),
  ])
  const blogRedirects = await blogRedirectsCol()
  await batchedIndexCreation([
    blogRedirects.createIndex({ id: 1 }, { unique: true, sparse: true, name: "blog_redirects_id_unique" }),
    blogRedirects.createIndex({ from: 1 }, { unique: true, name: "blog_redirects_from_unique" }),
  ])
  const blogRevisions = await blogRevisionsCol()
  await batchedIndexCreation([
    blogRevisions.createIndex({ id: 1 }, { unique: true, sparse: true, name: "blog_revisions_id_unique" }),
    blogRevisions.createIndex({ articleId: 1, createdAtMs: -1 }),
  ])
  const blogStats = await blogStatsCol()
  await batchedIndexCreation([
    blogStats.createIndex({ date: 1, slug: 1 }, { unique: true, name: "blog_stats_date_slug_unique" }),
    blogStats.createIndex({ slug: 1, date: -1 }),
  ])
  const blogNewsletter = await blogNewsletterCol()
  await batchedIndexCreation([
    blogNewsletter.createIndex({ id: 1 }, { unique: true, sparse: true, name: "blog_newsletter_id_unique" }),
    blogNewsletter.createIndex({ email: 1 }, { unique: true, name: "blog_newsletter_email_unique" }),
  ])
  const blogCampaigns = await blogCampaignsCol()
  await batchedIndexCreation([
    blogCampaigns.createIndex({ id: 1 }, { unique: true, sparse: true, name: "blog_campaigns_id_unique" }),
    blogCampaigns.createIndex({ createdAtMs: -1 }),
    blogCampaigns.createIndex({ articleId: 1, createdAtMs: -1 }),
  ])
  const blogSettings = await blogSettingsCol()
  await batchedIndexCreation([
    blogSettings.createIndex({ id: 1 }, { unique: true, sparse: true, name: "blog_settings_id_unique" }),
  ])

  // Business lessons indexes. Published-library reads filter by status (the
  // stage filter is applied in memory over a small published set); admin list
  // reads sort by recency; slugs must be unique for clean /lessons/<slug> URLs.
  const lessons = await lessonsCol()
  await batchedIndexCreation([
    lessons.createIndex({ id: 1 }, { unique: true, sparse: true, name: "lessons_id_unique" }),
    lessons.createIndex({ slug: 1 }, { unique: true, name: "lessons_slug_unique" }),
    lessons.createIndex({ status: 1, updatedAtMs: -1 }),
  ])

  // Per-project AI lesson packs: ownership-scoped reads by project + active
  // status, history reads by pack version.
  const businessLessons = await businessLessonsCol()
  await batchedIndexCreation([
    businessLessons.createIndex({ id: 1 }, { unique: true, sparse: true, name: "business_lessons_id_unique" }),
    businessLessons.createIndex({ projectId: 1, status: 1, version: -1 }),
    businessLessons.createIndex({ userId: 1, createdAt: -1 }),
  ])

  // Learning structure: category overrides, admin-managed paths, and one
  // activity row per user + lesson so progress can never duplicate.
  const lessonCategories = await lessonCategoriesCol()
  await batchedIndexCreation([
    lessonCategories.createIndex({ id: 1 }, { unique: true, name: "lesson_categories_id_unique" }),
  ])

  const learningPaths = await learningPathsCol()
  await batchedIndexCreation([
    learningPaths.createIndex({ id: 1 }, { unique: true, name: "learning_paths_id_unique" }),
    learningPaths.createIndex({ slug: 1 }, { unique: true, name: "learning_paths_slug_unique" }),
    learningPaths.createIndex({ status: 1, featured: -1, order: 1 }),
  ])

  const userLessons = await userLessonsCol()
  await batchedIndexCreation([
    userLessons.createIndex(
      { userId: 1, lessonRef: 1 },
      { unique: true, name: "user_lessons_user_lesson_unique" },
    ),
    userLessons.createIndex({ userId: 1, updatedAt: -1 }),
  ])

  // Webhook event indexes
  const webhookEvents = await webhookEventsCol()
  await batchedIndexCreation([
    webhookEvents.createIndex({ id: 1 }, { unique: true, sparse: true, name: "webhook_events_id_unique" }),
    webhookEvents.createIndex({ webhookId: 1 }, { unique: true, name: "webhook_events_webhook_id_unique" }),
    webhookEvents.createIndex({ eventType: 1, receivedAt: -1 }),
    webhookEvents.createIndex({ status: 1, receivedAt: -1 }),
    // Recovery-worker claim pattern: { status, nextAttemptAt } + oldest-first
    // by receivedAt (lib/billing/webhook-recovery.ts claimNextEvent).
    webhookEvents.createIndex({ status: 1, nextAttemptAt: 1, receivedAt: 1 }, { name: "webhook_events_recovery_claim" }),
    webhookEvents.createIndex({ receivedAt: -1 }),
  ])

  // ─── Unified Billing Indexes ────────────────────────────────────────────
  const creditLedger = await creditLedgerCol()
  await batchedIndexCreation([
    // Unique identifier for ledger entries
    creditLedger.createIndex({ id: 1 }, { unique: true, sparse: true, name: "credit_ledger_id_unique" }),
    // Composite index for user credit history queries (most common query pattern)
    creditLedger.createIndex({ userId: 1, createdAt: -1 }),
    // Composite index for filtered user queries by credit type
    creditLedger.createIndex({ userId: 1, creditType: 1, createdAt: -1 }),
    // Unique idempotency key to prevent duplicate operations
    creditLedger.createIndex({ idempotencyKey: 1 }, { unique: true, name: "credit_ledger_idempotency_unique" }),
    // Index for querying by transaction type (admin reports and analytics)
    creditLedger.createIndex({ transactionType: 1, createdAt: -1 }),
    // Index for querying ledger entries by reference (e.g., all entries for a build)
    creditLedger.createIndex({ referenceType: 1, referenceId: 1 }),
    // First-class project attribution (Phase 1): direct project filtering of
    // credit movement. Sparse-ish by nature — account-level entries simply
    // have no projectId and are ignored by the index. Idempotent (createIndex
    // is a no-op when an equivalent index already exists).
    creditLedger.createIndex({ projectId: 1, createdAt: -1 }, { name: "credit_ledger_project_created" }),
    // General time-series index for admin ledger viewer
    creditLedger.createIndex({ createdAt: -1 }),
    // Index for filtering by credit type in admin views
    creditLedger.createIndex({ creditType: 1, createdAt: -1 }),
  ])

  const buildAuths = await buildAuthorizationsCol()
  await batchedIndexCreation([
    buildAuths.createIndex({ id: 1 }, { unique: true, sparse: true, name: "build_auth_id_unique" }),
    buildAuths.createIndex({ userId: 1, createdAt: -1 }),
    buildAuths.createIndex({ projectId: 1, createdAt: -1 }),
    buildAuths.createIndex({ status: 1, createdAt: -1 }),
    buildAuths.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
  ])

  const paymentRecords = await paymentRecordsCol()
  await batchedIndexCreation([
    paymentRecords.createIndex({ id: 1 }, { unique: true, sparse: true, name: "payment_records_id_unique" }),
    paymentRecords.createIndex({ dodoPaymentId: 1 }, { unique: true, name: "payment_records_dodo_id_unique" }),
    paymentRecords.createIndex({ userId: 1, createdAt: -1 }),
    paymentRecords.createIndex({ status: 1, createdAt: -1 }),
  ])

  const subRecords = await subscriptionRecordsCol()
  await batchedIndexCreation([
    subRecords.createIndex({ id: 1 }, { unique: true, sparse: true, name: "subscription_records_id_unique" }),
    subRecords.createIndex({ dodoSubscriptionId: 1 }, { unique: true, name: "subscription_records_dodo_id_unique" }),
    subRecords.createIndex({ userId: 1, createdAt: -1 }),
    subRecords.createIndex({ status: 1, createdAt: -1 }),
    // Migration/reconciliation: find records still needing pinned terms.
    subRecords.createIndex({ termsStatus: 1, updatedAt: -1 }, { name: "subscription_records_terms_status" }),
    subRecords.createIndex({ "purchasedTerms.pricingVersion": 1 }, { name: "subscription_records_pricing_version" }),
  ])

  // Published catalog version references (Phase A1) — one immutable doc per
  // version. The unique index makes the idempotent seed a no-op on re-run.
  const entitlementVersions = await entitlementVersionsCol()
  await batchedIndexCreation([
    entitlementVersions.createIndex({ version: 1 }, { unique: true, name: "entitlement_versions_version_unique" }),
  ])

  const planCatalogVersions = await planCatalogVersionsCol()
  await batchedIndexCreation([
    planCatalogVersions.createIndex({ version: 1 }, { unique: true, name: "plan_catalog_versions_version_unique" }),
  ])

  // A7.0 commercial catalog. Product identity is stable; versions are
  // immutable; Dodo mappings are unique per environment and cycle.
  const commercialProducts = await commercialProductsCol()
  const commercialProductVersions = await commercialProductVersionsCol()
  const dodoProductMappings = await dodoProductMappingsCol()
  const commercialCatalogVersions = await commercialCatalogVersionsCol()
  await ensureCommercialCatalogIndexes({
    products: commercialProducts,
    versions: commercialProductVersions,
    mappings: dodoProductMappings,
    catalogVersions: commercialCatalogVersions,
    state: await commercialCatalogStateCol(),
    snapshots: await commercialCatalogSnapshotsCol(),
  })

  // Entitlement capacity locks/holds. Locks are deleted on release or by the
  // next contender once expired; holds are queried by scope+kind (slots) or
  // project (storage) and are never trusted after `expiresAt`.
  const resourceLocks = await billingResourceLocksCol()
  const resourceHolds = await billingResourceHoldsCol()
  await batchedIndexCreation([
    resourceLocks.createIndex(
      { expiresAt: 1 },
      { name: "billing_resource_locks_expiry_ttl", expireAfterSeconds: 0 },
    ),
    resourceHolds.createIndex(
      { scopeKey: 1, kind: 1, expiresAt: 1 },
      { name: "billing_resource_holds_scope_kind" },
    ),
    resourceHolds.createIndex(
      { resourceId: 1, kind: 1, expiresAt: 1 },
      { name: "billing_resource_holds_resource_kind" },
    ),
    resourceHolds.createIndex(
      { expiresAt: 1 },
      { name: "billing_resource_holds_expiry_ttl", expireAfterSeconds: 0 },
    ),
  ])

  // Planning run indexes
  const planningRuns = await planningRunsCol()
  await batchedIndexCreation([
    planningRuns.createIndex({ id: 1 }, { unique: true, sparse: true, name: "planning_runs_id_unique" }),
    planningRuns.createIndex({ projectId: 1 }),
    planningRuns.createIndex({ userId: 1, startedAt: -1 }),
    // TTL index for 90-day retention
    planningRuns.createIndex({ createdAt: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 }),
  ])

  // Heatmap preview screenshots: one capture per business + page, expiring.
  const sitePreviewShots = await sitePreviewShotsCol()
  await batchedIndexCreation([
    sitePreviewShots.createIndex({ key: 1 }, { unique: true, name: "site_preview_shots_key_unique" }),
    sitePreviewShots.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
  ])

  // Firecrawl cache indexes
  const firecrawlCache = await firecrawlCacheCol()
  await batchedIndexCreation([
    // Unique URL + crawl mode combination
    firecrawlCache.createIndex({ url: 1, crawlMode: 1 }, { unique: true, name: "firecrawl_cache_url_mode_unique" }),
    // TTL index for automatic cache expiration (7 days)
    firecrawlCache.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
  ])

  // SEO audit indexes (Phase 3 — W2). Ownership-scoped reads by project.
  const seoAudits = await seoAuditsCol()
  await batchedIndexCreation([
    seoAudits.createIndex({ id: 1 }, { unique: true, sparse: true, name: "seo_audits_id_unique" }),
    seoAudits.createIndex({ projectId: 1, createdAt: -1 }),
    seoAudits.createIndex({ userId: 1, createdAt: -1 }),
  ])

  // Marketing Studio content indexes (Phase 4 — W3). Ownership-scoped reads by
  // project; id unique; version chains resolved by parentContentId.
  const contentItems = await contentItemsCol()
  await batchedIndexCreation([
    contentItems.createIndex({ id: 1 }, { unique: true, sparse: true, name: "content_items_id_unique" }),
    contentItems.createIndex({ projectId: 1, updatedAt: -1 }),
    contentItems.createIndex({ userId: 1, createdAt: -1 }),
    contentItems.createIndex({ parentContentId: 1, version: -1 }),
    // Library search/filter + calendar reads stay project-scoped and bounded.
    contentItems.createIndex({ projectId: 1, status: 1, updatedAt: -1 }),
    contentItems.createIndex({ projectId: 1, plannedAt: 1 }),
    contentItems.createIndex({ projectId: 1, kind: 1, kit: 1, kitSlot: 1, createdAt: -1 }),
  ])

  // Brand profile (Phase 4 v2): exactly one profile per project.
  const brandProfiles = await brandProfilesCol()
  await brandProfiles.createIndex({ projectId: 1 }, { unique: true, name: "brand_profiles_project_unique" })

  // Growth task indexes (Phase 5 — W4). Ownership-scoped reads by project;
  // list reads filter by status then recency; history is append-only by task.
  const growthTasks = await growthTasksCol()
  const growthTaskHistory = await growthTaskHistoryCol()
  await batchedIndexCreation([
    growthTasks.createIndex({ id: 1 }, { unique: true, sparse: true, name: "growth_tasks_id_unique" }),
    growthTasks.createIndex({ projectId: 1, status: 1, updatedAt: -1 }),
    growthTasks.createIndex({ userId: 1, createdAt: -1 }),
    growthTaskHistory.createIndex({ id: 1 }, { unique: true, sparse: true, name: "growth_task_history_id_unique" }),
    growthTaskHistory.createIndex({ taskId: 1, createdAt: -1 }),
  ])

  // Campaign indexes (Phase 6 — W5). Ownership-scoped reads by project; list
  // reads filter by status then recency; history is append-only by campaign.
  const campaigns = await campaignsCol()
  const campaignHistory = await campaignHistoryCol()
  await batchedIndexCreation([
    campaigns.createIndex({ id: 1 }, { unique: true, sparse: true, name: "campaigns_id_unique" }),
    campaigns.createIndex({ projectId: 1, status: 1, updatedAt: -1 }),
    campaigns.createIndex({ userId: 1, createdAt: -1 }),
    campaignHistory.createIndex({ id: 1 }, { unique: true, sparse: true, name: "campaign_history_id_unique" }),
    campaignHistory.createIndex({ campaignId: 1, createdAt: -1 }),
  ])

  // Product analytics events (runtime `analytics`). Summary reads scan a
  // project's events inside a time window; top-event reads filter by name.
  // The TTL index auto-purges events after the retention window (90 days).
  const analyticsEvents = await analyticsEventsCol()
  await batchedIndexCreation([
    analyticsEvents.createIndex({ projectId: 1, timestamp: -1 }, { name: "analytics_events_project_time" }),
    analyticsEvents.createIndex({ projectId: 1, name: 1, timestamp: -1 }, { name: "analytics_events_project_name_time" }),
    analyticsEvents.createIndex({ projectId: 1, visitorId: 1, timestamp: -1 }, { name: "analytics_events_project_visitor_time" }),
    analyticsEvents.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
  ])

  // Social / explore indexes
  const projectLikes = await projectLikesCol()
  await batchedIndexCreation([
    projectLikes.createIndex({ userId: 1, projectId: 1 }, { unique: true, name: "project_likes_unique" }),
    projectLikes.createIndex({ projectId: 1 }),
    projectLikes.createIndex({ userId: 1 }),
  ])
  const userFollows = await userFollowsCol()
  await batchedIndexCreation([
    userFollows.createIndex({ followerId: 1, followingId: 1 }, { unique: true, name: "user_follows_unique" }),
    userFollows.createIndex({ followerId: 1 }),
    userFollows.createIndex({ followingId: 1 }),
  ])
  const projectForks = await projectForksCol()
  await batchedIndexCreation([
    projectForks.createIndex({ forkedByUserId: 1, originalProjectId: 1 }, { unique: true, name: "project_forks_unique" }),
    projectForks.createIndex({ originalProjectId: 1 }),
    projectForks.createIndex({ forkedByUserId: 1 }),
  ])

  // GitHub integration indexes
  const projectGitHub = await projectGitHubCol()
  await batchedIndexCreation([
    projectGitHub.createIndex({ projectId: 1 }, { unique: true, name: "project_github_project_unique" }),
    projectGitHub.createIndex({ userId: 1 }),
  ])

  // Domain ownership indexes. The hostname index is UNIQUE across unreleased
  // records, which is what makes "this domain already belongs to another
  // business" a database guarantee rather than a check-then-insert race.
  const businessDomains = await businessDomainsCol()
  await batchedIndexCreation([
    businessDomains.createIndex({ id: 1 }, { unique: true, sparse: true, name: "business_domains_id_unique" }),
    // `$exists: false` is not a legal partial-index predicate (MongoDB rejects
    // it as `$not: {field: {$exists: true}}`), so an equality on `null` is the
    // supported way to mean "not released": it matches both a missing field and
    // an explicit null, and the app never writes an explicit null anyway.
    businessDomains.createIndex(
      { hostname: 1 },
      { unique: true, partialFilterExpression: { releasedAt: null }, name: "business_domains_hostname_active_unique" },
    ),
    // One business, one claim. The canonical index is the database guarantee
    // behind "this website is already connected" — a check-then-insert race can
    // never create a second primary claim for the same business. Alias records
    // (apex + www inside one project) are excluded, as are released records.
    //
    // Isolated on purpose: historical duplicates would make this fail, and one
    // failing index must not abort the rest of the bootstrap. The report script
    // names the rows to release; the app-level claim check still refuses new
    // duplicates in the meantime.
    businessDomains
      .createIndex(
        { canonicalHostname: 1 },
        {
          unique: true,
          partialFilterExpression: {
            releasedAt: null,
            aliasOf: null,
            canonicalHostname: { $type: "string" },
          },
          name: "business_domains_canonical_active_unique",
        },
      )
      .catch((error) => {
        console.error(
          "[v0] business_domains canonical index not built — run scripts/backfill-business-claims.ts dry-run to see the collisions, then restart",
          error,
        )
      }),
    businessDomains.createIndex({ projectId: 1, createdAt: -1 }),
    businessDomains.createIndex({ userId: 1, updatedAt: -1 }),
  ])


  const featureRequests = await featureRequestsCol()
  const featureVotes = await featureRequestVotesCol()
  const featureHistory = await featureRequestStatusHistoryCol()
  const featureUpdates = await featureRequestUpdatesCol()
  const featureNotes = await featureRequestInternalNotesCol()

  // Co-founder workspace indexes: per-user conversation lookups and
  // efficient, ownership-scoped pending-action claims.
  const cofounderConversations = await cofounderConversationsCol()
  const cofounderPendingActions = await cofounderPendingActionsCol()
  const assistantConversations = await assistantConversationsCol()
  const projectChats = await projectChatsCol()
  await batchedIndexCreation([
    cofounderConversations.createIndex({ id: 1 }, { unique: true, sparse: true, name: "cofounder_conversations_id_unique" }),
    cofounderConversations.createIndex({ userId: 1, updatedAt: -1 }),
    cofounderPendingActions.createIndex({ id: 1 }, { unique: true, name: "cofounder_pending_actions_id_unique" }),
    cofounderConversations.createIndex(
      { userId: 1, activeProjectId: 1, updatedAt: -1 },
      { name: "cofounder_conversations_scope" },
    ),
    assistantConversations.createIndex({ id: 1 }, { unique: true, name: "assistant_conversations_id_unique" }),
    assistantConversations.createIndex(
      { userId: 1, businessId: 1, kind: 1, updatedAt: -1 },
      { name: "assistant_conversations_owner_business_kind" },
    ),
    cofounderPendingActions.createIndex({ userId: 1, status: 1, createdAt: -1 }),
    cofounderPendingActions.createIndex({ conversationId: 1, status: 1 }),
    cofounderPendingActions.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, sparse: true }),
    projectChats.createIndex({ id: 1 }, { unique: true, name: "project_chats_id_unique" }),
    projectChats.createIndex({ projectId: 1, userId: 1, updatedAt: -1 }),
  ])

  await batchedIndexCreation([
    featureRequests.createIndex({ id: 1 }, { unique: true, sparse: true, name: "feature_requests_id_unique" }),
    featureRequests.createIndex({ status: 1, voteCount: -1 }),
    featureRequests.createIndex({ category: 1, createdAt: -1 }),
    featureRequests.createIndex({ authorId: 1, createdAt: -1 }),
    featureRequests.createIndex({ updatedAt: -1 }),
    featureRequests.createIndex({ createdAt: -1 }),
    featureRequests.createIndex({ hidden: 1, status: 1 }),
    featureVotes.createIndex({ featureRequestId: 1, userId: 1 }, { unique: true, name: "feature_request_votes_unique" }),
    featureVotes.createIndex({ userId: 1 }),
    featureVotes.createIndex({ featureRequestId: 1 }),
    featureHistory.createIndex({ featureRequestId: 1, createdAt: -1 }),
    featureUpdates.createIndex({ featureRequestId: 1, createdAt: -1 }),
    featureNotes.createIndex({ featureRequestId: 1, createdAt: -1 }),
  ])

  // ─── Atai Feedback Hub indexes ──────────────────────────────────────────
  const feedbackReports = await feedbackReportsCol()
  const feedbackComments = await feedbackCommentsCol()
  const feedbackIncidents = await feedbackIncidentsCol()
  const feedbackRewards = await feedbackRewardsCol()
  const feedbackAttachments = await feedbackAttachmentsCol()
  const feedbackSettings = await feedbackSettingsCol()
  const feedbackAudit = await feedbackAuditCol()
  await batchedIndexCreation([
    feedbackReports.createIndex({ id: 1 }, { unique: true, sparse: true, name: "feedback_reports_id_unique" }),
    feedbackReports.createIndex({ reference: 1 }, { unique: true, sparse: true, name: "feedback_reports_reference_unique" }),
    feedbackReports.createIndex({ userId: 1, createdAt: -1 }),
    feedbackReports.createIndex({ status: 1, createdAt: -1 }),
    feedbackReports.createIndex({ severity: 1, createdAt: -1 }),
    feedbackReports.createIndex({ fingerprint: 1 }, { sparse: true }),
    feedbackReports.createIndex({ incidentId: 1 }, { sparse: true }),
    feedbackReports.createIndex({ createdAt: -1 }),
    feedbackComments.createIndex({ id: 1 }, { unique: true, sparse: true, name: "feedback_comments_id_unique" }),
    feedbackComments.createIndex({ reportId: 1, createdAt: 1 }),
    feedbackIncidents.createIndex({ id: 1 }, { unique: true, sparse: true, name: "feedback_incidents_id_unique" }),
    feedbackIncidents.createIndex({ status: 1, updatedAt: -1 }),
    // One reward record per report — the hard guarantee against double payout.
    feedbackRewards.createIndex({ reportId: 1 }, { unique: true, name: "feedback_rewards_report_unique" }),
    feedbackRewards.createIndex({ userId: 1, createdAt: -1 }),
    feedbackRewards.createIndex({ id: 1 }, { unique: true, sparse: true, name: "feedback_rewards_id_unique" }),
    feedbackAttachments.createIndex({ id: 1 }, { unique: true, sparse: true, name: "feedback_attachments_id_unique" }),
    feedbackAttachments.createIndex({ userId: 1, createdAt: -1 }),
    // Recordings/screenshots auto-expire — diagnostic aids, not archives.
    feedbackAttachments.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    feedbackSettings.createIndex({ id: 1 }, { unique: true, name: "feedback_settings_id_unique" }),
    feedbackAudit.createIndex({ reportId: 1, createdAt: -1 }, { sparse: true }),
    feedbackAudit.createIndex({ createdAt: -1 }),
  ])

  // Connected businesses (ADR-8). One business per hostname stays enforced on
  // business_domains; these indexes enforce the model's own invariants. A
  // failure here is logged and retried on a later call, but it does prevent
  // __mirrorIndexesReady from being set for that attempt.
  const [businesses, applications, members, domains, rollout, notificationPreferences, notificationDeliveries, builderConnections, implementationTasks, implementationTaskEvents, builderDispatchJobs, builderOAuthStates, autonomousAgents, agentRuns, agentReportShares, agentFindings, agentSnapshots, agentMemory, agentTasks, agentActivity, agentEvents, agentSweeps, cronRuns, knowledgeDocuments, knowledgeChunks] = await Promise.all([
    businessesCol(),
    connectedApplicationsCol(),
    businessMembersCol(),
    businessDomainsCol(),
    businessRolloutCol(),
    businessNotificationPreferencesCol(),
    businessNotificationDeliveriesCol(),
    builderConnectionsCol(),
    implementationTasksCol(),
    implementationTaskEventsCol(),
    builderDispatchJobsCol(),
    builderOAuthStatesCol(),
    autonomousAgentsCol(),
    agentRunsCol(),
    agentReportSharesCol(),
    agentFindingsCol(),
    agentMetricSnapshotsCol(),
    agentMemoryCol(),
    agentTasksCol(),
    agentActivityCol(),
    agentEventsCol(),
    agentSweepsCol(),
    cronRunsCol(),
    businessKnowledgeDocumentsCol(),
    businessKnowledgeChunksCol(),
  ])
  await batchedIndexCreation([
    businesses.createIndex(
      { legacyProjectId: 1 },
      {
        unique: true,
        partialFilterExpression: { legacyProjectId: { $type: "string" } },
        name: "businesses_legacy_project_unique",
      },
    ),
    businesses.createIndex({ ownerId: 1, createdAt: -1 }),
    applications.createIndex(
      { businessId: 1, hostname: 1, basePath: 1 },
      {
        unique: true,
        partialFilterExpression: { archivedAt: null },
        name: "connected_applications_origin_unique",
      },
    ),
    applications.createIndex({ businessId: 1, createdAt: 1 }),
    applications.createIndex(
      { legacyProjectId: 1 },
      {
        unique: true,
        partialFilterExpression: { legacyProjectId: { $type: "string" } },
        name: "connected_applications_legacy_unique",
      },
    ),
    members.createIndex({ businessId: 1, userId: 1 }, { unique: true, name: "business_members_unique" }),
    // One active owner per business. Ownership is seated once, at creation, so
    // a concurrent second call fails here rather than producing two owners.
    members.createIndex(
      { businessId: 1 },
      {
        unique: true,
        partialFilterExpression: { role: "owner", status: "active" },
        name: "business_members_one_owner",
      },
    ),
    members.createIndex({ userId: 1, status: 1 }),
    knowledgeDocuments.createIndex({ id: 1 }, { unique: true, name: "business_knowledge_documents_id_unique" }),
    knowledgeDocuments.createIndex(
      { businessId: 1, sourceKey: 1 },
      { unique: true, name: "business_knowledge_documents_source_unique" },
    ),
    knowledgeDocuments.createIndex({ businessId: 1, updatedAt: -1 }, { name: "business_knowledge_documents_business_time" }),
    knowledgeDocuments.createIndex(
      { businessId: 1, source: 1, ownerUserId: 1 },
      { name: "business_knowledge_documents_source_owner" },
    ),
    knowledgeChunks.createIndex({ id: 1 }, { unique: true, name: "business_knowledge_chunks_id_unique" }),
    knowledgeChunks.createIndex(
      { businessId: 1, documentId: 1, chunkIndex: 1 },
      { name: "business_knowledge_chunks_document" },
    ),
    knowledgeChunks.createIndex({ businessId: 1, visibility: 1, ownerUserId: 1 }, { name: "business_knowledge_chunks_scope" }),
    domains.createIndex({ businessId: 1, createdAt: -1 }),
    // One settings document. Without this, two admins saving at the same moment
    // can both upsert and leave two documents disagreeing about who is allowed in.
    rollout.createIndex({ id: 1 }, { unique: true, name: "business_rollout_singleton" }),
    notificationPreferences.createIndex(
      { businessId: 1 },
      { unique: true, name: "business_notification_preferences_business_unique" },
    ),
    notificationDeliveries.createIndex({ key: 1 }, { unique: true, name: "business_notification_deliveries_key_unique" }),
    notificationDeliveries.createIndex({ businessId: 1 }, { name: "business_notification_deliveries_business" }),
    notificationDeliveries.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, name: "business_notification_deliveries_ttl" }),
    builderConnections.createIndex({ id: 1 }, { unique: true, name: "builder_connections_id_unique" }),
    builderConnections.createIndex(
      { businessId: 1, provider: 1 },
      { unique: true, name: "builder_connections_business_provider_unique" },
    ),
    implementationTasks.createIndex({ id: 1 }, { unique: true, name: "implementation_tasks_id_unique" }),
    implementationTasks.createIndex({ businessId: 1, createdAt: -1 }, { name: "implementation_tasks_business_time" }),
    implementationTasks.createIndex({ connectionId: 1, status: 1 }, { name: "implementation_tasks_connection_status" }),
    implementationTaskEvents.createIndex({ id: 1 }, { unique: true, name: "implementation_task_events_id_unique" }),
    implementationTaskEvents.createIndex({ taskId: 1, createdAt: 1 }, { name: "implementation_task_events_task_time" }),
    builderDispatchJobs.createIndex({ id: 1 }, { unique: true, name: "builder_dispatch_jobs_id_unique" }),
    builderDispatchJobs.createIndex({ status: 1, nextAttemptAt: 1 }, { name: "builder_dispatch_jobs_ready" }),
    builderDispatchJobs.createIndex({ taskId: 1, status: 1 }, { name: "builder_dispatch_jobs_task_status" }),
    builderOAuthStates.createIndex({ id: 1 }, { unique: true, name: "builder_oauth_states_id_unique" }),
    builderOAuthStates.createIndex({ state: 1 }, { unique: true, name: "builder_oauth_states_state_unique" }),
    builderOAuthStates.createIndex({ expiresAt: 1 }, { name: "builder_oauth_states_expiry" }),
    autonomousAgents.createIndex({ id: 1 }, { unique: true, name: "autonomous_agents_id_unique" }),
    autonomousAgents.createIndex({ userId: 1, updatedAt: -1 }, { name: "autonomous_agents_user_time" }),
    autonomousAgents.createIndex({ status: 1, nextRunAt: 1 }, { name: "autonomous_agents_due" }),
    // One agent of each kind per business. The read-then-insert check in
    // `createAgent` cannot stop two concurrent creates; the database does.
    autonomousAgents.createIndex(
      { userId: 1, projectId: 1, kind: 1 },
      { unique: true, name: "autonomous_agents_kind_unique" },
    ),
    agentRuns.createIndex({ id: 1 }, { unique: true, name: "agent_runs_id_unique" }),
    agentRuns.createIndex({ agentId: 1, createdAt: -1 }, { name: "agent_runs_agent_time" }),
    agentRuns.createIndex({ userId: 1, createdAt: -1 }, { name: "agent_runs_user_time" }),
    agentRuns.createIndex({ status: 1, nextAttemptAt: 1 }, { name: "agent_runs_ready" }),
    agentRuns.createIndex({ agentId: 1, status: 1 }, { name: "agent_runs_agent_status" }),
    // One active run per agent. A partial unique index is the database fact
    // behind "this agent is already working" — a read-then-insert check cannot
    // stop two concurrent manual runs from both charging.
    agentRuns.createIndex(
      { agentId: 1 },
      {
        unique: true,
        partialFilterExpression: { active: true },
        name: "agent_runs_active_unique",
      },
    ),
    agentReportShares.createIndex({ id: 1 }, { unique: true, name: "agent_report_shares_id_unique" }),
    agentReportShares.createIndex({ tokenHash: 1 }, { unique: true, name: "agent_report_shares_token_unique" }),
    agentReportShares.createIndex({ userId: 1, agentId: 1, runId: 1 }, { name: "agent_report_shares_owner" }),
    agentReportShares.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, name: "agent_report_shares_ttl" }),
    agentFindings.createIndex({ id: 1 }, { unique: true, name: "agent_findings_id_unique" }),
    agentFindings.createIndex(
      { projectId: 1, key: 1 },
      { unique: true, name: "agent_findings_project_key_unique" },
    ),
    agentFindings.createIndex(
      { userId: 1, projectId: 1, status: 1, lastSeenAt: -1 },
      { name: "agent_findings_owner_status" },
    ),
    agentFindings.createIndex({ userId: 1, lastSeenAt: -1 }, { name: "agent_findings_owner_time" }),
    agentSnapshots.createIndex({ id: 1 }, { unique: true, name: "agent_metric_snapshots_id_unique" }),
    agentSnapshots.createIndex(
      { projectId: 1, capturedAt: -1 },
      { name: "agent_metric_snapshots_project_time" },
    ),
    agentSnapshots.createIndex({ runId: 1 }, { name: "agent_metric_snapshots_run" }),
    agentMemory.createIndex({ id: 1 }, { unique: true, name: "agent_memory_id_unique" }),
    agentMemory.createIndex({ projectId: 1 }, { unique: true, name: "agent_memory_project_unique" }),
    agentTasks.createIndex({ id: 1 }, { unique: true, name: "agent_tasks_id_unique" }),
    agentTasks.createIndex(
      { userId: 1, projectId: 1, status: 1, updatedAt: -1 },
      { name: "agent_tasks_owner_status" },
    ),
    agentTasks.createIndex({ projectId: 1, dedupeKey: 1 }, { name: "agent_tasks_dedupe" }),
    // One open task per dedupe key. `proposeTask` checks first, but two agents
    // finishing at the same time could both pass the check; the database settles it.
    agentTasks.createIndex(
      { projectId: 1, dedupeKey: 1 },
      {
        unique: true,
        partialFilterExpression: {
          status: { $in: ["proposed", "awaiting_approval", "approved", "in_progress", "blocked"] },
        },
        name: "agent_tasks_open_dedupe_unique",
      },
    ),
    agentTasks.createIndex({ userId: 1, updatedAt: -1 }, { name: "agent_tasks_owner_time" }),
    agentActivity.createIndex({ id: 1 }, { unique: true, name: "agent_activity_id_unique" }),
    agentActivity.createIndex(
      { userId: 1, projectId: 1, at: -1 },
      { name: "agent_activity_owner_time" },
    ),
    agentActivity.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, name: "agent_activity_ttl" }),
    agentEvents.createIndex({ id: 1 }, { unique: true, name: "agent_events_id_unique" }),
    agentEvents.createIndex({ dedupeKey: 1 }, { unique: true, name: "agent_events_dedupe_unique" }),
    agentEvents.createIndex({ status: 1, createdAt: 1 }, { name: "agent_events_pending" }),
    agentEvents.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, name: "agent_events_ttl" }),
    agentSweeps.createIndex({ id: 1 }, { unique: true, name: "agent_sweeps_id_unique" }),
    agentSweeps.createIndex({ startedAt: -1 }, { name: "agent_sweeps_recent" }),
    agentSweeps.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, name: "agent_sweeps_ttl" }),
    cronRuns.createIndex({ id: 1 }, { unique: true, name: "cron_runs_id_unique" }),
    cronRuns.createIndex({ jobId: 1, startedAt: -1 }, { name: "cron_runs_job_time" }),
    cronRuns.createIndex({ status: 1, startedAt: -1 }, { name: "cron_runs_status_time" }),
    cronRuns.createIndex({ startedAt: -1 }, { name: "cron_runs_recent" }),
    cronRuns.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, name: "cron_runs_ttl" }),
  ])

  const seoSuggestions = await seoSuggestionsCol()
  await batchedIndexCreation([
    seoSuggestions.createIndex({ id: 1 }, { unique: true, name: "seo_suggestion_files_id_unique" }),
    seoSuggestions.createIndex(
      { businessId: 1, requestKey: 1 },
      { unique: true, name: "seo_suggestion_files_request_unique" },
    ),
    seoSuggestions.createIndex(
      { businessId: 1, createdAt: -1 },
      { name: "seo_suggestion_files_business_created" },
    ),
  ])

  // Social publishing. One workspace per owner; one account per platform per
  // workspace; one post per client idempotency key. A provider id is sparse
  // until the post is accepted.
  const [socialWorkspaces, socialAccounts, socialPosts, socialUploads] = await Promise.all([
    socialWorkspacesCol(),
    socialAccountsCol(),
    socialPostsCol(),
    socialUploadsCol(),
  ])
  await batchedIndexCreation([
    socialWorkspaces.createIndex(
      { ownerType: 1, ownerId: 1 },
      { unique: true, name: "social_workspaces_owner_unique" },
    ),
    socialWorkspaces.createIndex(
      { bundleTeamId: 1 },
      { unique: true, sparse: true, name: "social_workspaces_team_unique" },
    ),
    socialWorkspaces.createIndex({ status: 1 }, { name: "social_workspaces_status" }),
    socialAccounts.createIndex(
      { workspaceId: 1, platform: 1 },
      { unique: true, name: "social_accounts_workspace_platform_unique" },
    ),
    socialAccounts.createIndex(
      { bundleAccountId: 1 },
      { unique: true, sparse: true, name: "social_accounts_bundle_unique" },
    ),
    socialAccounts.createIndex({ workspaceId: 1 }, { name: "social_accounts_workspace" }),
    socialPosts.createIndex({ referenceKey: 1 }, { unique: true, name: "social_posts_reference_unique" }),
    socialPosts.createIndex(
      { workspaceId: 1, idempotencyKey: 1 },
      { unique: true, name: "social_posts_idempotency_unique" },
    ),
    socialPosts.createIndex(
      { workspaceId: 1, status: 1, scheduledFor: 1 },
      { name: "social_posts_workspace_status_schedule" },
    ),
    socialPosts.createIndex(
      { bundlePostId: 1 },
      { unique: true, sparse: true, name: "social_posts_bundle_unique" },
    ),
    socialPosts.createIndex({ workspaceId: 1, createdAt: -1 }, { name: "social_posts_workspace_time" }),
    socialUploads.createIndex(
      { workspaceId: 1, url: 1 },
      { unique: true, name: "social_uploads_workspace_url_unique" },
    ),
  ])
}
