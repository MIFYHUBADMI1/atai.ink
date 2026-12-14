/**
 * MongoDB document shapes for every persisted collection (spec sections 3–9,
 * 20). These mirror the existing in-app model types (`MirrorProject`,
 * `BuildRun`, `CreditTransaction`) plus everything net-new for this phase:
 * users, sessions, verification/reset tokens, rate-limit buckets, provider
 * usage, and project assets.
 */
import type { ObjectId } from "mongodb"
import type { DemoKind } from "@/lib/demo/constants"
import type { MirrorProject, BuildRun, CreditTransaction } from "@/lib/types/project"
import type {
  AnalyticsFirstTouch,
  AnalyticsForm,
  AnalyticsGeo,
  AnalyticsUtm,
} from "@/lib/analytics/product/attribution"

export type AuthProvider = "password" | "google" | "github"

export interface UserOnboarding {
  source?: string
  role?: string
  signalType?: "url" | "idea"
  /** New founder-focused field (set during onboarding). */
  businessDescription?: string
  destination?: string
  businessGoal?: string
  revenueTarget?: string
  targetUsers?: string
  effortScale?: number
  hoursPerDay?: string
  intent?: string
  /** The plan ID chosen in onboarding. */
  selectedPlanId?: string
  /** Set server-side when `selectedPlanId` resolves to a free, sellable
   *  catalog plan. Lets the plan gate trust the choice without re-reading the
   *  catalog on every request; never accepted from request input. */
  planConfirmedAt?: number
  /** The fork chosen in the mission: build, import, or connect. */
  path?: string
  completedAt?: number
  dismissedAt?: number
}

/**
 * A single credit bucket — one entry per subscription grant or plan switch.
 * Multiple buckets can coexist; they are consumed oldest-expiry-first.
 */
export interface CreditBucket {
  /** Unique per-grant identity. Set on all new grants; lets expiry, renewal
   *  and consumption address one bucket exactly even when a subscription owns
   *  several (annual grants 12 monthly buckets under one subscription id).
   *  Optional so pre-existing buckets stay valid — callers must fall back to
   *  subscriptionId matching when absent. */
  bucketId?: string
  /** The Dodo subscription ID that created this bucket. */
  subscriptionId: string
  /** The plan ID this bucket belongs to. */
  planId: string
  /** Credits remaining in this bucket. */
  amount: number
  /** Original amount granted (for reference). */
  originalAmount: number
  /** When this bucket's credits expire (epoch ms). */
  expiresAt: number
  /** When this bucket was created (epoch ms). */
  createdAt: number
}

/**
 * Founder-owned switches for the optional Market & Grow features. These are
 * the FOUNDER's choices, flipped from /settings/features — the operator's env
 * kill switches still gate everything above them, and pricing/credit costs
 * stay entirely admin-controlled.
 */
export interface FeaturePreferences {
  /** Crawl-based SEO visibility audits (credit-charging per run). */
  seoAudit?: boolean
  /** Growth tasks list with AI-proposed, founder-approved tasks (free). */
  growthTasks?: boolean
  /** Plan-only campaign planning surface (free, never executes). */
  campaigns?: boolean
  /** Stage-aware business lessons: core curriculum + AI personal lessons (credit-charging per pack). */
  lessons?: boolean
}

/** One guided-tour progress record as stored on the user. Mirrors TourProgress
 * in lib/tour/types.ts; declared here so the schema stays self-contained. */
export interface TourProgressRecord {
  step: number
  status: "in-progress" | "completed" | "dismissed"
  updatedAt: number
  paused?: boolean
  skipped?: string[]
}

export interface UserDoc {
  _id: ObjectId
  id: string // string mirror of _id for callers that expect a string id
  email: string
  name: string
  passwordHash?: string
  authProvider: AuthProvider
  googleId?: string
  githubId?: string
  githubUsername?: string
  githubAccessToken?: string
  emailVerified: boolean
  imageUrl?: string
  imageFileId?: string
  /** @deprecated Use subscriptionCredits + permanentCredits instead. Kept for migration. */
  credits: number
  /** Subscription credits — expire at end of billing period, consumed first. */
  subscriptionCredits: number
  /** Permanent credits — never expire, consumed after subscription credits. */
  permanentCredits: number
  /** Start of the current subscription billing period (epoch ms). */
  subscriptionPeriodStart?: number
  /** End of the current subscription billing period (epoch ms). */
  subscriptionPeriodEnd?: number
  /**
   * Individual subscription credit buckets, each with its own expiry.
   * On plan switch, new bucket is pushed instead of replacing the old one.
   * Consumed oldest-expiry-first. The sum of all bucket.amount values
   * equals subscriptionCredits (kept in sync atomically).
   */
  creditBuckets?: CreditBucket[]
  /** Idempotency keys of credit reversals already applied to this balance. */
  creditReversalKeys?: string[]
  isAdmin?: boolean
  /** A curated demo account. Real rows, real pages, no fake runtime. */
  isDemo?: boolean
  demoKind?: DemoKind
  /** Version of the seeded dataset. A mismatch means the seeder must run. */
  demoVersion?: number
  demoSeededAt?: number
  onboarding?: UserOnboarding
  /** Founder-owned feature switches — see FeaturePreferences. */
  featurePreferences?: FeaturePreferences
  /** Guided-tour progress, keyed by tour id. Written only by /api/settings/tours. */
  tourProgress?: Record<string, TourProgressRecord>
  /** Founder-owned guidance preferences. A missing field means the default. */
  tourPreferences?: {
    /** Show the in-context "On this page" tour bar. Defaults to true. */
    showPrompts?: boolean
  }
  /** Feedback/diagnostics consent, mirrored from the settings page. */
  feedbackPrivacy?: {
    launcherEnabled?: boolean
    collectPage?: boolean
    collectDevice?: boolean
    collectErrors?: boolean
    autoScreenshot?: boolean
  }
  /** Picked AI co-founder engine tier id (see lib/cofounder/models.ts). */
  cofounderModelTier?: string
  /** Founder-defined co-founder identity and tone (see lib/cofounder/persona.ts). */
  cofounderProfile?: {
    name?: string
    archetype?: string
    detail?: number
    directness?: number
    instructions?: string
    updatedAt?: number
  }
  /** What the co-founder is allowed to see in its context block. */
  cofounderContext?: {
    historyDepth?: number
    includePlanBrief?: boolean
    includeAnalytics?: boolean
    includeRecentProjects?: boolean
    includeBusinessAssessment?: boolean
    notes?: string
    updatedAt?: number
  }
  /** Founder narrowing of the closed tool registry — removal only. */
  cofounderTools?: {
    disabledTools?: string[]
    allowConsequential?: boolean
    updatedAt?: number
  }
  suspended?: boolean
  suspendedAt?: number
  suspendedReason?: string
  banned?: boolean
  bannedAt?: number
  bannedReason?: string
  createdAt: number
  updatedAt: number
  lastLoginAt?: number
  deletedAt?: number
  /** User's preferred UI theme. Defaults to "system" if not set. */
  theme?: "system" | "dark" | "light" | "light-blue" | "glass"
  /** The account's one permanent referral code (e.g. ATAI-X7K29P). */
  referralCode?: string
  /** When the one-time referral code was created. Absent on legacy codes. */
  referralCodeCreatedAt?: number
  /** User ID of the person who referred this user (set once at registration). */
  referredBy?: string
}

// ─── Referral Document ─────────────────────────────────────────────────────

export type ReferralStatus =
  | "registered"
  | "verified"
  | "active"
  | "milestone_reached"
  | "blocked"

/**
 * One of an account's referral links. An account may hold at most two active
 * links (slots 1 and 2); deleting a link frees its slot. `deletedAt: null` is
 * the active marker used by the partial unique indexes.
 */
export interface ReferralLinkDoc {
  _id?: ObjectId
  id: string
  userId: string
  code: string
  slot: 1 | 2
  /** True when this row was migrated from the old automatic user.referralCode. */
  legacy?: boolean
  createdAt: number
  updatedAt: number
  deletedAt: number | null
}

export interface ReferralDoc {
  _id: ObjectId
  id: string
  /** The user who referred (referrer). */
  referrerUserId: string
  /** The user who was referred. */
  referredUserId: string
  /** The referral code that was used. */
  referralCode: string
  /** Current status of this referral relationship. */
  status: ReferralStatus
  /** Whether the configured verification reward has been issued. */
  verificationRewardIssued: boolean
  /** Whether the configured usage milestone reward has been issued. */
  milestoneRewardIssued: boolean
  /** Cumulative eligible application-generation usage by the referred user (credits consumed on successful builds only). */
  eligibleUsage: number
  /** Risk/fraud flags for admin review. */
  fraudFlags?: string[]
  review?: { decision: "approve" | "block"; adminId: string; reason: string; reviewedAt: number; approvedFlags: string[] }
  createdAt: number
  updatedAt: number
}

export interface SessionDoc {
  _id: ObjectId
  userId: string
  tokenHash: string
  userAgent?: string
  createdAt: number
  lastSeenAt?: number
  expiresAt: Date
}

export type VerificationPurpose = "email_verify" | "password_reset" | "email_change" | "session_eviction"

export interface VerificationTokenDoc {
  _id: ObjectId
  userId: string
  purpose: VerificationPurpose
  tokenHash: string
  metadata?: Record<string, unknown>
  createdAt: number
  expiresAt: Date
  usedAt?: number
  /** Session-eviction resend abuse controls. */
  resendCount?: number
  lastResentAt?: Date
  resendBlockedUntil?: Date
}

export interface RateLimitDoc {
  _id: ObjectId
  key: string // `${action}:${identifier}`
  count: number
  windowStart: number
  expiresAt: Date
  /** Verification resends only: extra attempts earned by correcting an address. */
  extraGranted?: number
}

export interface ProjectAssetDoc {
  _id: ObjectId
  id: string
  userId: string
  projectId?: string
  kind: "avatar" | "screenshot" | "asset" | "upload" | "visual"
  fileId: string
  filePath: string
  fileName: string
  url: string
  mimeType: string
  size: number
  width?: number
  height?: number
  createdAt: number
  /** Optional metadata for visual mockups and other generated content */
  metadata?: Record<string, unknown>
}

/** A short-lived, database-backed lock for entitlement capacity checks. */
export interface BillingResourceLockDoc {
  _id: string
  holder: string
  expiresAt: number
}

export type BillingResourceKind = "customDomain" | "subdomain" | "storage"

/**
 * A pending capacity claim. A slot hold counts toward the plan limit until the
 * provider succeeds and the real resource is persisted; a storage hold counts
 * bytes until the write completes or fails.
 */
export interface BillingResourceHoldDoc {
  _id: string
  scopeKey: string
  kind: BillingResourceKind
  resourceId: string
  userId: string
  /** Storage only. */
  bytes?: number
  /** Request context used for idempotent retries and recovery. */
  metadata?: Record<string, unknown>
  createdAt: number
  expiresAt: number
}

export interface ProviderUsageDoc {
  _id: ObjectId
  id: string
  provider: "firecrawl" | "totalum" | "imagekit" | "email"
  operation: string
  userId?: string
  projectId?: string
  succeeded: boolean
  costEstimate?: number
  metadata?: Record<string, unknown>
  createdAt: number
}

// ─── Top-Up Document ───────────────────────────────────────────────────────

export type TopUpStatus =
  | "pending"
  | "awaiting_payment"
  | "payment_submitted"
  | "analyzing"
  | "manual_review"
  | "approved"
  | "rejected"
  | "amount_mismatch"
  | "duplicate"
  | "expired"
  | "cancelled"

export type PaymentNetwork = "mtn" | "airtel"

export interface AIAnalysisResult {
  extractedAmount?: number | null
  extractedCurrency?: string | null
  extractedRecipientName?: string | null
  extractedRecipientPhone?: string | null
  extractedSenderName?: string | null
  extractedSenderPhone?: string | null
  extractedTransactionId?: string | null
  extractedPaymentReference?: string | null
  extractedDate?: string | null
  extractedTime?: string | null
  extractedNetwork?: string | null
  extractedTransactionFee?: string | null
  extractedBalance?: string | null
  otherVisibleInformation?: string | null
  confidence: number
  recommendation: "MATCH" | "REVIEW" | "MISMATCH"
  rawResponse?: string
}

export interface TopUpDoc {
  _id: ObjectId
  id: string
  userId: string
  packageId: string
  credits: number
  expectedAmount: number
  paymentReference: string
  payerPhone: string
  paymentNetwork: PaymentNetwork
  status: TopUpStatus
  evidenceFileIds: string[]
  evidenceHashes: string[]
  aiAnalysis?: AIAnalysisResult
  transactionIdUsed?: string
  verifiedAt?: number
  verifiedBy?: string
  rejectionReason?: string
  createdAt: number
  updatedAt: number
  expiresAt: number
}

// ─── Publish Event Document ──────────────────────────────────────────────────

export type PublishEventStatus = "started" | "success" | "failed"
export type PublishEventType = "subdomain" | "custom_domain"

export interface PublishEventDoc {
  _id: ObjectId
  id: string
  userId: string
  projectId: string
  projectName: string
  eventType: PublishEventType
  status: PublishEventStatus
  creditsCharged: number
  productionUrl?: string
  customDomain?: string
  error?: string
  durationMs?: number
  createdAt: number
}

// ─── Doc Feedback Document ──────────────────────────────────────────────────

export type FeedbackVote = "up" | "down"

export interface DocFeedbackDoc {
  _id: ObjectId
  /** Unique key: `${sectionId}:${visitorId}` to prevent duplicate votes */
  key: string
  /** Doc section ID, e.g. "getting-started" */
  sectionId: string
  /** Anonymous visitor identifier (hashed fingerprint) */
  visitorId: string
  /** The vote */
  vote: FeedbackVote
  createdAt: number
  updatedAt: number
}

// ─── Dodo Webhook Event Document ──────────────────────────────────────────

/**
 * received → (live delivery) processed | unresolved | failed.
 * Phase 3 recovery adds: processing (claimed by a recovery worker — the
 * atomic claim itself, so two workers can never process one event), and
 * manual_review (terminal for operators: retries exhausted or the event is
 * not safely re-processable; NEVER auto-replayed).
 */
export type WebhookEventStatus =
  | "received"
  | "processed"
  | "processing"
  | "failed"
  | "ignored"
  | "unresolved"
  | "manual_review"
export type WebhookEventProvider = "dodo"

export interface WebhookEventDoc {
  _id: ObjectId
  /** Internal id. */
  id: string
  /** The provider that sent the webhook. */
  provider: WebhookEventProvider
  /** The Dodo webhook-id header (unique per event, used for idempotency). */
  webhookId: string
  /** The event type, e.g. "payment.succeeded", "subscription.active". */
  eventType: string
  /** Raw payload body for audit. */
  payload: Record<string, unknown>
  /** SHA-256 hash of the raw payload for integrity checks. */
  payloadHash: string
  /** Processing status. */
  status: WebhookEventStatus
  /** Error message if processing failed. */
  error?: string
  /** Timestamps. */
  receivedAt: number
  processedAt?: number
  /**
   * Phase 3 recovery bookkeeping (all optional — historical docs predate
   * them and are treated as attempts: 0).
   */
  /** Number of processing attempts (live delivery counts as the first). */
  attempts?: number
  /** Last attempt start (live or recovery). */
  lastAttemptAt?: number
  /** Earliest time a recovery worker may claim this event (backoff). */
  nextAttemptAt?: number
  /** Safe, secret-free reason recorded at the terminal manual-review state. */
  reviewReason?: string
}

// ─── Planning Run Document ─────────────────────────────────────────────────

export interface PlanningRunDoc {
  _id: ObjectId
  id: string
  projectId: string
  userId: string
  mode: "idea" | "website" | "deepCrawl"
  startedAt: number
  completedAt?: number
  status: "running" | "completed" | "failed"
  stageResults: Array<{
    stage: string
    model: string
    startedAt: number
    completedAt: number
    durationMs: number
    tokens: number
    success: boolean
    retries: number
    error?: string
  }>
  totalTokens: number
  totalDurationMs: number
  outcome?: {
    specificationId?: string
    qualityScore?: number
    completenessScore?: number
    legacy?: boolean
  }
  error?: string
  createdAt: number
}

// Re-exported for convenience so Mongo-aware modules can import model +
// persistence types from a single place.
export type { MirrorProject, BuildRun, CreditTransaction }

// ─── Explore / Social Document Types ─────────────────────────────────────────

/** A user liking a public project */
export interface ProjectLikeDoc {
  _id: ObjectId
  id: string
  userId: string      // who liked
  projectId: string   // which project
  createdAt: number
}

/** A user following another user */
export interface UserFollowDoc {
  _id: ObjectId
  id: string
  followerId: string  // who is following
  followingId: string // who is being followed
  createdAt: number
}

/** A user forking a public project (creates a new project for them) */
export interface ProjectForkDoc {
  _id: ObjectId
  id: string
  originalProjectId: string   // the source project
  originalUserId: string      // original owner
  forkedProjectId: string     // new project created for the fork
  forkedByUserId: string      // who forked it
  createdAt: number
}

// ─── Explore / Social Document Types ─────────────────────────────────────────

/** A user liking a public project */
export interface ProjectLikeDoc {
  _id: ObjectId
  id: string
  userId: string
  projectId: string
  createdAt: number
}

/** A user following another user */
export interface UserFollowDoc {
  _id: ObjectId
  id: string
  followerId: string
  followingId: string
  createdAt: number
}

/** A fork record — tracks who forked what into which new project */
export interface ProjectForkDoc {
  _id: ObjectId
  id: string
  originalProjectId: string
  originalUserId: string
  forkedProjectId: string
  forkedByUserId: string
  createdAt: number
}

// ─── GitHub Integration ───────────────────────────────────────────────────────

/** Per-project GitHub connection — one doc per project */
export interface ProjectGitHubDoc {
  _id: ObjectId
  id: string
  projectId: string
  userId: string
  /** push = export code to GitHub; build-from = use repo as analysis source */
  mode: "push" | "build-from"
  /** Sub-mode for build-from: clone (build from scratch) or extend (continue existing app) */
  githubSubMode?: "clone" | "extend"
  /** User's custom request for extend mode (what to add/change) */
  userRequest?: string
  repoOwner: string
  repoName: string
  branch: string
  /** Preflight metadata from creation, so the pipeline need not re-read it. */
  repoPrivate?: boolean
  repoLanguage?: string
  /** Last successful push timestamp */
  lastPushedAt?: number
  /** Last pushed commit SHA */
  lastPushedSha?: string
  /** push status for latest operation */
  pushStatus?: "ok" | "failed" | "skipped_no_source"
  pushError?: string
  createdAt: number
  updatedAt: number
}

// ─── Project Attachments (composer files handed to the builder at launch) ────

/** Files attached in the landing composer, staged server-side until the first build consumes them */
export interface ProjectAttachmentDoc {
  _id: ObjectId
  id: string
  projectId: string
  userId: string
  name: string
  /** Raw byte length of the decoded file */
  size: number
  /** MIME type from the data URI */
  contentType: string
  /** Full data URI (base64 payload) — deleted from Mongo once the build consumes it */
  content: string
  createdAt: number
}
//
// A durable, per-run snapshot of a deterministic audit of a project's OWN
// deployed URL. Findings are derived only from the evidence the Firecrawl
// service actually exposes; anything not observable is stored as `not_observed`
// rather than guessed. No ranking/traffic claims — see lib/marketing/seo.

export type SeoFindingStatus = "pass" | "fail" | "not_observed"

/**
 * Atai's assessment of how much a finding could matter. This is an internal
 * severity used to prioritise work and weight the audit score — it is NOT a
 * prediction of search-engine impact.
 */
export type SeoFindingSeverity = "critical" | "high" | "medium" | "low" | "info"

/** Grouping used by the SEO workspace to filter findings. */
export type SeoFindingCategory =
  | "security"
  | "metadata"
  | "structure"
  | "content"
  | "links"
  | "media"
  | "crawlability"

export interface SeoFinding {
  /** Stable check id (e.g. "title_present"). */
  id: string
  /** Human-readable check label. */
  label: string
  status: SeoFindingStatus
  /**
   * Evidence string when observed (e.g. the title text, a length). NEVER a
   * fabricated number. Omitted when status is `not_observed`.
   */
  observed?: string
  /** Why a check could not be evaluated (missing evidence). */
  note?: string
  /** Optional for audits stored before severity existed (v1.1 addition). */
  severity?: SeoFindingSeverity
  category?: SeoFindingCategory
  /** Page URLs the finding applies to (bounded). Absent for site-wide checks. */
  affectedUrls?: string[]
}

/**
 * Transparent, reproducible internal audit score. Derived ONLY from checks
 * that were actually evaluated (`pass`/`fail`) — a check whose evidence was
 * missing (`not_observed`) is excluded, never counted as a failure.
 */
export interface SeoAuditScore {
  /** Weighted 0-100 score; `null` when no check was eligible to be scored. */
  value: number | null
  /** Scoring algorithm version, so historical audits stay interpretable. */
  version: string
  /** Severity weight contributed by passing / failing eligible checks. */
  passedWeight: number
  failedWeight: number
  /** Checks excluded from scoring because no evidence was available. */
  notApplicable: number
}

/** Priority the model assigns to a recommendation. */
export type SeoRecommendationPriority = "high" | "medium" | "low"

/**
 * AI-generated guidance, always derived from findings Atai actually observed.
 * `origin` is the provenance marker: these are recommendations, never measured
 * search-engine facts.
 */
export interface SeoRecommendation {
  title: string
  /** Why the finding matters, in plain language for a nontechnical founder. */
  whyItMatters: string
  /** The concrete change to make. */
  action: string
  /** Ids of the stored findings this recommendation is grounded in. */
  findingIds: string[]
  priority: SeoRecommendationPriority
  requiresDeveloper: boolean
  /** Page the recommendation applies to, when the finding is page-specific. */
  pageUrl?: string
  origin: "ai_generated_from_observed_findings"
}

export type SeoAnalysisSeverity = "critical" | "high" | "medium" | "low"

/** One problem the strict SEO analysis is prepared to name. */
export interface SeoAnalysisIssue {
  title: string
  severity: SeoAnalysisSeverity
  /** The observed finding or analytics fact this issue rests on. */
  evidence: string
  whyItMatters: string
  action: string
  findingIds: string[]
  pages?: string[]
}

/** A place to work next, tied back to the checks that justify it. */
export interface SeoAnalysisPriority {
  area: string
  why: string
  action: string
  findingIds: string[]
}

export interface SeoAnalysisMostCritical {
  title: string
  whyItMatters: string
  evidence: string
  action: string
  findingIds: string[]
}

/**
 * Strict, founder-facing SEO assessment generated from the deterministic
 * findings, the live analytics read and the founder's own business context.
 * It is guidance, not a ranking or traffic measurement, and it is never shown
 * as a perfect score when the crawl could not verify every required signal.
 */
export interface SeoAnalysisReport {
  headline: string
  verdict: string
  scoreExplanation: string
  mostCriticalFinding: SeoAnalysisMostCritical
  issues: SeoAnalysisIssue[]
  risks: string[]
  whereToWork: SeoAnalysisPriority[]
  nextSteps: string[]
}

/**
 * Refund state for a charged run that did not complete. `pending` means the
 * failed audit is stored but the reversal has not been confirmed yet — the
 * history never claims a refund that did not happen.
 */
export type SeoRefundStatus = "pending" | "refunded" | "not_charged" | "failed"

export interface SeoRefundInfo {
  status: SeoRefundStatus
  /** Credits involved in the reversal (the amount charged for this run). */
  amount?: number
  at?: number
}

/**
 * Provenance of the recommendation step, so the UI can be honest when the AI
 * step was skipped or failed while the deterministic audit succeeded.
 */
export interface SeoRecommendationsMeta {
  status: "generated" | "raw" | "no_findings" | "unavailable"
  model?: string
  generatedAt?: number
}

export type SeoAuditStatus = "completed" | "failed"

/** One page returned by the built-in search provider for `site:<host>`. */
export interface SeoSearchVisibilityResult {
  title: string
  url: string
  description?: string
}

/**
 * A bounded sample of what the built-in search provider returns for a site.
 * It is not Google Search Console, a ranking position, or an index-status API;
 * an empty sample is never treated as proof that a page is missing.
 */
export interface SeoSearchVisibility {
  status: "observed" | "unavailable"
  query: string
  results: SeoSearchVisibilityResult[]
  note: string
  checkedAt: number
}

export interface SeoAuditDoc {
  _id: ObjectId
  /** Business id (`seo_...`) — mirrors _id for callers expecting a string. */
  id: string
  userId: string
  projectId: string
  /** The exact URL audited (the project's own recorded production URL). */
  url: string
  status: SeoAuditStatus
  /** Findings snapshot. */
  findings: SeoFinding[]
  /** Counts by status for cheap display. */
  score: { pass: number; fail: number; notObserved: number }
  /** Weighted, versioned score. Absent on audits stored before v1.1. */
  auditScore?: SeoAuditScore
  /** AI guidance grounded in `findings`. Absent when unavailable/skipped. */
  recommendations?: SeoRecommendation[]
  /** Why recommendations are present/absent — never inferred by the UI. */
  recommendationsMeta?: SeoRecommendationsMeta
  /** Strict analysis generated from the findings, analytics and business context. */
  analysis?: SeoAnalysisReport
  /** The model's reply when it could not be parsed into `analysis`. Shown
   * verbatim rather than discarded, so a usable AI answer is never hidden. */
  analysisRaw?: string
  /** Why `analysisRaw` was kept instead of a structured report. */
  analysisParseIssue?: string
  /** What the built-in search provider returned for this site, when checked. */
  searchVisibility?: SeoSearchVisibility
  /** Pages the crawl actually covered (breadth). */
  pagesCrawled: number
  /** Credits charged for this run (0 when the run was free). */
  creditsCharged: number
  /** Present on failed runs: what happened to the charge. */
  refund?: SeoRefundInfo
  /** Present when the crawl completed but the AI report did not: the report
   * share of the charge was returned and the crawl share was kept. */
  reportRefund?: {
    amount: number
    status: "refunded" | "failed" | "not_charged"
    at: number
  }
  /** Set when status is "failed" — a safe, non-technical reason only. */
  error?: string
  /** Whether the crawl evidence came from the 7-day Firecrawl cache. */
  fromCache: boolean
  startedAt: number
  completedAt?: number
  createdAt: number
}

// ─── Marketing Studio content (Phase 4 — W3) ─────────────────────────────────

/** Fixed, product-defined copy templates. The AI fills these scaffolds; it is
 * never allowed to invent a new "kind" or a publishing action. */
export type StudioTemplate =
  | "landing_hero"
  | "feature_blurb"
  | "email_welcome"
  | "ad_headline"

/**
 * Draft-only lifecycle. There is deliberately NO `published` or `scheduled`
 * status: no publishing integration exists, so the product must never claim
 * one. `ready_for_review` means the founder considers the draft finished.
 */
export type ContentItemStatus = "draft" | "ready_for_review"

/** Content kinds produced by the Market & Grow AI studio. */
export type MarketAssetKind =
  | "copy"
  | "email"
  | "social"
  | "timeline"
  | "blog"
  | "brief"
  | "image"
  | "voice"
  | "video"

/** Stored media for a market asset. Binary data is bounded before storage. */
export interface MarketAssetMedia {
  /** Media family — text assets store no media here (their body is the deliverable). */
  kind: "image" | "audio" | "video"
  /** Inline data URL for image/audio (omitted when too large to store). */
  dataUrl?: string
  mimeType?: string
  /** Async video job reference (the provider generates out of band). */
  jobId?: string
  status?: string
  /** Provider job output, reduced to JSON-safe scalars. */
  providerOutput?: unknown
  /** True when the media exceeded the storage bound and was not persisted. */
  notPersisted?: boolean
}

/** One runtime call made while producing an asset (audit + credit display). */
export interface MarketAssetRuntimeCall {
  requestId: string
  capability: string
  operation: string
  creditsCharged: number
  model?: string
}

/** Provenance for a generated market asset. */
export interface MarketAssetRuntime {
  /** Project API key used automatically, or the workspace session identity. */
  keySource: "project_api_key" | "workspace"
  apiKeyId: string
  keyLabel: string
  calls: MarketAssetRuntimeCall[]
  totalCreditsCharged: number
}

/** The brief the founder gave the studio (shown with the result). */
export interface MarketAssetBrief {
  brief: string
  tone?: string
  language?: string
  channel?: string
  audience?: string
  aspectRatio?: string
  durationSeconds?: number
  voiceStyle?: string
  /** Extra direction the founder gave for this generation. */
  instructions?: string
}

/**
 * A single marketing-copy draft. Drafts are DISTINCT from the business-plan
 * `specification` prose: `origin` is always "ai_generated_marketing_content"
 * so nothing here can ever be mistaken for a founder-authored plan section or
 * a measured result. Editing produces a NEW doc chained via `parentContentId`
 * (immutable version history) — there is no publish/scheduling field because
 * publishing needs the job substrate (W4/W5) and is intentionally absent.
 */
export interface ContentItemDoc {
  _id: ObjectId
  /** Business id (`content_...`) — mirrors _id for callers expecting a string. */
  id: string
  userId: string
  projectId: string
  kind: "marketing_copy" | "marketing_asset"
  template: StudioTemplate | "market_studio"
  status: ContentItemStatus
  /** Short human label shown in the Studio list. */
  title: string
  /** The generated (or hand-edited) copy. */
  body: string
  /** 1-based version. v1 is the AI draft; edits append v2, v3 … */
  version: number
  /** For v ≥ 2, the id of the original draft this version chains from. */
  parentContentId?: string
  /** Always "ai_generated_marketing_content" — the content-vs-spec-prose guard. */
  origin: "ai_generated_marketing_content"
  /** Model id used for the initial generation (omitted on pure edits). */
  model?: string
  /** Market & Grow studio asset metadata (absent on plain copy drafts). */
  assetKind?: MarketAssetKind
  media?: MarketAssetMedia
  runtime?: MarketAssetRuntime
  brief?: MarketAssetBrief
  /** Credits charged to create THIS doc (0 for free saves/edits). */
  creditsCharged: number
  /** Optional channel label from the brief (e.g. instagram, email). */
  channel?: string
  /** Founder-managed tags for library organisation (bounded). */
  tags?: string[]
  /**
   * Planned publishing date, stored as an epoch ms. This is a PLAN only —
   * nothing is scheduled with any external platform, and a passed date never
   * means a post was published.
   */
  plannedAt?: number
  /** Set on an alternative generated from this item (not a version chain). */
  variantOf?: string
  /** Set when a one-click kit generated this asset (launch kit, ads bench, competitor snapshot). */
  kit?: "launch" | "ads" | "competition"
  /** Stable slot id inside the kit; the newest item per slot fronts the kit view. */
  kitSlot?: string
  /** The founder's raw kit inputs (e.g. the ads bench offer/audience), kept so the
   * bench can prefill them on return. Bounded strings only; never provider output. */
  kitInput?: Record<string, string>
  /**
   * Live-research evidence collected at REQUEST time for competition snapshots:
   * the exact queries run and every source the analysis could draw from,
   * rendered on the competition page as references. Never written to by
   * anything else.
   */
  research?: MarketAssetResearch
  /**
   * Validated structured competition report (live-research runs from Nov 2026
   * onward). The body is a founder-facing rendering of THIS object; raw model
   * output is never persisted. Absent on legacy markdown-only snapshots.
   */
  competitionReport?: import("@/lib/marketing/competition-report").CompetitionReport
  createdAt: number
  updatedAt: number
}

/** Relevance category assigned to a live-research source at collection time. */
export type MarketSourceCategory =
  | "competitor_website"
  | "competitor_product"
  | "pricing_page"
  | "industry_report"
  | "customer_research"
  | "news"
  | "market_data"
  | "data_tool"
  | "irrelevant"

export type MarketSourceRelevance = "high" | "medium" | "low" | "irrelevant"

/** One live-search source behind a competition snapshot's analysis. */
export interface MarketResearchSource {
  kind: "web" | "news" | "research" | "data_tool"
  title: string
  /** Sanitized http(s) URL only; data tools may have none. */
  url?: string
  /** Display host derived from the URL. */
  domain?: string
  /** Search-result snippet / tool description, clipped. */
  snippet?: string
  /** Clipped page content for scraped web results — why the analysis said what it said. */
  excerpt?: string
  /** ISO day for news results. */
  date?: string
  /** Alexandria data-tool provider name. */
  provider?: string
  /** Which derived search query (0-based) produced this source. */
  queryIndex?: number
  /** Deterministic relevance classification (absent on pre-classification runs). */
  category?: MarketSourceCategory
  relevance?: MarketSourceRelevance
  relevanceReason?: string
}

export interface MarketAssetResearch {
  /** The exact search queries run — shown to the founder for transparency. */
  queries: string[]
  collectedAt: number
  sources: MarketResearchSource[]
  /** Credits charged for the live-search step itself (the AI analysis is metered separately). */
  researchCreditsCharged: number
}

// ─── Brand profile (Phase 4 v2) ─────────────────────────────────────────────

/**
 * One persisted, project-scoped brand profile. Values are founder-authored
 * preferences (not measured facts) and are reused to ground every generation.
 */
export interface BrandProfileDoc {
  _id: ObjectId
  id: string
  userId: string
  projectId: string
  /** Optional override for the project name used in copy. */
  brandName?: string
  /** One-line description of the business, if the founder wants it tighter. */
  description?: string
  tone?: string
  audience?: string
  valueProposition?: string
  differentiators?: string[]
  /** Words/phrases to favour. */
  vocabulary?: string[]
  /** Claims or words to avoid (e.g. "best in the world", "guaranteed"). */
  avoid?: string[]
  callToAction?: string
  createdAt: number
  updatedAt: number
}

// ─── Marketing growth tasks (Phase 5 — W4) ──────────────────────────────────

/** Lifecycle of a managed growth task. Deliberately small and reversible. */
export type GrowthTaskStatus = "open" | "done" | "dismissed"

export type GrowthTaskPriority = "low" | "medium" | "high"

/** Provenance of a task row. AI-authored proposals are labelled distinctly
 * from founder-created or next-step-seeded tasks so nothing is mistaken for a
 * measured outcome or an instruction the system has already carried out. */
export type GrowthTaskOrigin = "ai_generated" | "user_created" | "next_step_seed"

/**
 * A managed growth task. This is a LIST, not a scheduler: status/priority/due
 * are recorded and change-logged, but NOTHING here executes on a timer — the
 * job substrate (Phase 0) does not exist and is intentionally not faked.
 * `dueAt`/`completedAt` use a real null (unknown/absent), never 0.
 */
export interface GrowthTaskDoc {
  _id: ObjectId
  /** Business id (`task_...`) — mirrors _id for callers expecting a string. */
  id: string
  userId: string
  projectId: string
  title: string
  detail?: string
  status: GrowthTaskStatus
  priority: GrowthTaskPriority
  /** Epoch ms, or null when the task has no deadline. */
  dueAt: number | null
  /** When seeded from a derived next step, that step's id (a link only). */
  sourceNextStepId?: string
  origin: GrowthTaskOrigin
  createdAt: number
  updatedAt: number
  /** Epoch ms when the task first became "done"; null otherwise. */
  completedAt: number | null
}

/**
 * Append-only audit trail of a task's lifecycle. Never mutated or deleted:
 * every create / status / field change adds a new immutable row so the history
 * is durable and inspectable.
 */
export interface GrowthTaskHistoryDoc {
  _id: ObjectId
  id: string
  taskId: string
  projectId: string
  userId: string
  /** "created" | "status" | "updated". */
  action: "created" | "status" | "updated"
  /** Field that changed for a "status"/"updated" row (omitted on create). */
  field?: "status" | "priority" | "dueAt" | "title"
  from?: string | null
  to?: string | null
  changedBy: string
  reason?: string
  createdAt: number
}

// ─── Marketing campaigns (Phase 6 — W5, planning & tracking only) ────────────

/** Lifecycle of a campaign PLAN. Terminal states are enforced by the service. */
export type CampaignStatus = "draft" | "active" | "paused" | "completed" | "cancelled"

/** Channels a founder can plan around. These are LABELS for tracking only —
 * Atai performs NO posting, sending, or spend on any channel here (email
 * execution needs the consent layer; social/ad posting needs per-platform
 * approvals; none exist). */
export type CampaignChannel = "email" | "social" | "content" | "seo" | "referral" | "other"

/** Provenance of a campaign row. AI-proposals are labelled distinctly from
 * founder-created plans; never a measured outcome. */
export type CampaignOrigin = "ai_generated" | "user_created"

/**
 * What kind of campaign this is. `manual` is a plan the founder runs; a
 * package kind is a campaign type that requires the matching purchase to
 * exist, which is what separates "I will post this" from "Atai owes me work".
 */
export type CampaignKind = "manual" | "seo_package"

export const CAMPAIGN_KINDS: readonly CampaignKind[] = ["manual", "seo_package"]

export function isCampaignKind(value: unknown): value is CampaignKind {
  return typeof value === "string" && (CAMPAIGN_KINDS as readonly string[]).includes(value)
}

/**
 * A campaign PLAN — objectives/channels/budget are TRACKED, not executed or
 * spent. There is deliberately no execution/attempt table here: `campaign_executions`
 * needs the job substrate (Phase 0) which does not exist and is not faked, so a
 * campaign records only what the founder plans and the status they set manually.
 * `plannedBudgetCents` is a founder-entered planning number — Atai never charges,
 * spends, or reports ad spend. `utmCampaign` feeds the pure link-builder only;
 * nothing here mutates the checkout or webhook payloads (that attribution branch
 * is deferred, money-gated). Link-only by projectId — never embedded in `projects`.
 */
export interface CampaignDoc {
  _id: ObjectId
  /** Business id (`campaign_...`) — mirrors _id for callers expecting a string. */
  id: string
  userId: string
  projectId: string
  name: string
  /** The founder's own stated goal. Free text; never a claim or projection. */
  objective: string
  channels: CampaignChannel[]
  status: CampaignStatus
  /** Defaults to `manual`. A package kind can only be created when the
   *  business owns the matching purchase. */
  kind: CampaignKind
  /** The package this campaign was planned from, when it has one. */
  packageId: string | null
  /** Planned budget as tracked by the founder (integer cents). Never spend. */
  plannedBudgetCents: number | null
  /** UTM `campaign` slug for tracked links (convention helper only). */
  utmCampaign: string | null
  startDate: number | null
  endDate: number | null
  notes?: string
  /**
   * Studio asset ids attached to this plan. Validated against the project's own
   * content library on every write — references only, never a copy of the asset,
   * and never an asset from another project. Absent on plans with no attachments.
   */
  assetIds?: string[]
  origin: CampaignOrigin
  createdAt: number
  updatedAt: number
  /** Timestamps of the most recent pause / cancel transitions (null until then). */
  pausedAt: number | null
  cancelledAt: number | null
}

/**
 * Append-only audit trail of a campaign's lifecycle. Never mutated or deleted:
 * every create / status transition / field change adds a new immutable row.
 */
export interface CampaignHistoryDoc {
  _id: ObjectId
  id: string
  campaignId: string
  projectId: string
  userId: string
  action: "created" | "status" | "updated"
  field?:
    | "status"
    | "name"
    | "objective"
    | "channels"
    | "plannedBudgetCents"
    | "utmCampaign"
    | "startDate"
    | "endDate"
    | "notes"
    | "assetIds"
  from?: string | null
  to?: string | null
  changedBy: string
  reason?: string
  createdAt: number
}

// ─── First-party product analytics (runtime `analytics` capability) ──────────

/**
 * One tracked product-analytics event from a generated application. Events are
 * scoped to the project behind the authenticated runtime API key (never client
 * input) and auto-purged after the retention window via a TTL index on
 * `expiresAt`. `properties` holds bounded, scalar app data only — never
 * credentials or raw request payloads.
 */
export interface AnalyticsEventDoc {
  _id?: ObjectId
  /** Project the event belongs to — from the API key identity, server-derived. */
  projectId: string
  /** Runtime environment of the key that recorded the event. */
  environment: "development" | "production"
  /** Provider-neutral event name (e.g. "page_view", "signup", "add_to_cart"). */
  name: string
  /**
   * What kind of interaction this is. Page views, clicks and page leaves come
   * from the browser collector; anything the app names itself is `custom`.
   */
  kind?: "page_view" | "click" | "page_leave" | "session_start" | "conversion" | "custom"
  /** Stable anonymous visitor identifier supplied by the app, when present. */
  visitorId?: string
  /** Known end user (the app's own user id), when the event carries one. */
  userId?: string
  /** Per-event idempotency id; retries with the same id are dropped. */
  eventId?: string
  /** One visit (30-minute idle window), so pages can be counted per session. */
  sessionId?: string
  /** Route the event happened on, with id-shaped segments collapsed to `:id`. */
  path?: string
  /** Full referring URL, credentials and sensitive query keys removed. */
  referrer?: string
  /** Host of the referring page, kept for cheap grouping. */
  referrerHost?: string
  /** Campaign parameters, from the landing URL or an explicit SDK value. */
  utm?: AnalyticsUtm
  /** Derived traffic channel: direct, organic, social, referral, paid, email, campaign, affiliate. */
  channel?: string
  /** The visitor's first attributed touch, persisted by the snippet across visits. */
  firstTouch?: AnalyticsFirstTouch
  /** Coarse geography from the request edge — never an IP address. */
  geo?: AnalyticsGeo
  /** Coarse device class; never a model, never a fingerprint. */
  device?: "mobile" | "tablet" | "desktop"
  /** Time spent on the page before leaving, when the collector reports it. */
  durationMs?: number
  /** Furthest scroll position on the page, 0–100. */
  scrollDepth?: number
  /** Form lifecycle, so abandonment is visible without recording field values. */
  form?: AnalyticsForm
  /** Three or more rapid clicks on the same target. */
  rageClick?: boolean
  /** A click that produced no navigation or visible change. */
  deadClick?: boolean
  /** Normalized click position for a click heatmap, 0–100 on each axis. */
  clickPosition?: { xPct: number; yPct: number }
  /** Revenue in minor units (cents) for a conversion event. */
  revenueMinor?: number
  /** ISO 4217 currency for `revenueMinor`. */
  currency?: string
  /** What was pressed, for a click event. No input values are ever recorded. */
  element?: { role?: string; label?: string }
  /** Bounded scalar event properties (safe app data; credential-like keys dropped). */
  properties?: Record<string, string | number | boolean>
  /** When the event occurred (epoch ms; client-supplied, clamped server-side). */
  timestamp: number
  /** When the runtime persisted the event (epoch ms; server clock). */
  recordedAt: number
  /** TTL expiry — Mongo auto-deletes the event after the retention window. */
  expiresAt: Date
}

