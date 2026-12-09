import type { ObjectId } from "mongodb"

/**
 * Connected-business entities (ADR-8).
 *
 * A business is the company. A connected application is one of its digital
 * assets. A project is an application Atai builds, and is a different thing —
 * these types never describe a project.
 *
 * @module lib/types/business
 */

export const BUSINESS_STATUSES = ["draft", "active", "suspended", "archived"] as const
export type BusinessStatus = (typeof BUSINESS_STATUSES)[number]

export const BUSINESS_ROLES = ["owner", "admin", "marketer", "developer", "finance", "viewer"] as const
export type BusinessRole = (typeof BUSINESS_ROLES)[number]

export const APPLICATION_KINDS = [
  "marketing_site",
  "saas_app",
  "customer_portal",
  "storefront",
  "mobile_backend",
  "other",
] as const
export type ApplicationKind = (typeof APPLICATION_KINDS)[number]

export type MemberStatus = "active" | "invited" | "removed"

/** A founder-editable specialist team profile. The fields are preferences for
 *  how the specialist speaks, never rules that can override its grounding. */
export type BusinessTeamTone = "direct" | "coaching" | "analytical" | "warm"
export type BusinessTeamKey = "seoSpecialist" | "analyticsTeam"

export interface BusinessTeamProfile {
  name: string
  role: string
  tone: BusinessTeamTone
  instructions: string
  updatedAt?: number
}

export interface BusinessTeamSettings {
  seoSpecialist: BusinessTeamProfile
  analyticsTeam: BusinessTeamProfile
  updatedAt?: number
  updatedBy?: string
}

export interface RawBusinessTeamSettings {
  seoSpecialist?: Partial<BusinessTeamProfile>
  analyticsTeam?: Partial<BusinessTeamProfile>
  updatedAt?: number
  updatedBy?: string
}

/** Which applications a member may act on. `all` is the default. */
export type MemberScope = { kind: "all" } | { kind: "applications"; applicationIds: string[] }

export type SuggestedNameSource = "website_title" | "hostname" | "founder" | "project_name"

/**
 * Set only on rows a migration run created. Rollback refuses to delete any row
 * without it, and refuses to delete a row that no longer matches what the run
 * wrote — a record touched after migration is not migration-owned any more.
 */
export interface MigrationStamp {
  id: string
  runId: string
  createdAt: number
}

/** Evidence that the customer's own application talks to Atai. Derived on read. */
export interface ApplicationConnection {
  firstSeenAt?: number
  lastSeenAt?: number
  seenCalls?: number
  revokedAt?: number
}

/** A connected business. */
export interface BusinessDoc {
  _id?: ObjectId
  id: string
  /** Lookup and billing only. Authorisation always goes through business_members. */
  ownerId: string
  name: string
  /** ImageKit URL only. Provider file ids stay in provider usage, never here. */
  logoUrl?: string
  /** A short tagline the founder writes in Settings. */
  description?: string
  /** Free text, not an enum: a fixed taxonomy would need its own admin surface. */
  industry?: string
  suggestedName?: string
  suggestedNameSource?: SuggestedNameSource
  status: BusinessStatus
  /** Set only by the migration for a project that predates this model. */
  legacyProjectId?: string
  migration?: MigrationStamp
  schemaVersion: number
  createdAt: number
  updatedAt: number
  archivedAt?: number
  /** The status the business held before it was archived, so restore is exact. */
  archivedFrom?: BusinessStatus
  restoredBy?: string
  restoredAt?: number
  /** Progress through the post-connection "Getting started" roadmap. Only
   *  steps a founder marks complete by hand are stored here; evidence-based
   *  completion (a key, a recorded event) is derived on read. */
  onboarding?: BusinessOnboardingProgress
  /** Names, roles, tone and instructions for the two specialist teams. */
  teamSettings?: BusinessTeamSettings
}

/** One roadmap step a founder marked complete. Evidence-derived steps are not
 *  written here, so the record is always "someone said this is done". */
export interface BusinessOnboardingStepRecord {
  completedAt: number
  completedBy?: string
  source: "manual"
}

export interface BusinessOnboardingProgress {
  steps?: Record<string, BusinessOnboardingStepRecord>
  updatedAt?: number
}

export interface ConnectedApplicationDoc {
  _id?: ObjectId
  id: string
  businessId: string
  name: string
  kind: ApplicationKind
  primaryUrl: string
  /** Lowercased, IDNA-punycoded, no port. */
  hostname: string
  /** Canonical path prefix: "" for the origin root, otherwise "/shop". */
  basePath: string
  /**
   * Every application on one hostname shares this value. Same-origin
   * applications share a trust domain: a key for one is only as safe as the
   * server that also holds the other. Path scoping is organisational, never a
   * security boundary.
   */
  trustDomain: string
  hostVerified: boolean
  connection: ApplicationConnection
  legacyProjectId?: string
  migration?: MigrationStamp
  createdAt: number
  updatedAt: number
  /**
   * Missing means active. `null` is accepted as the same thing because the
   * origin index is partial on `archivedAt: null` and MongoDB matches that
   * predicate against missing fields too — the two must stay interchangeable.
   */
  archivedAt?: number | null
}

export interface BusinessMemberDoc {
  _id?: ObjectId
  id: string
  businessId: string
  userId: string
  role: BusinessRole
  status: MemberStatus
  scope: MemberScope
  invitedBy?: string
  /** Who restored a removed member, and when. Never set on first creation. */
  reactivatedBy?: string
  reactivatedAt?: number
  migration?: MigrationStamp
  createdAt: number
  updatedAt: number
}

/** A member row plus the display identity resolved from the account. */
export interface BusinessMemberView extends BusinessMemberDoc {
  userEmail?: string
  userName?: string
}

export const BUSINESS_NOTIFICATION_KINDS = [
  "weeklySummary",
  "lowCredits",
  "connectionFailures",
  "security",
] as const
export type BusinessNotificationKind = (typeof BUSINESS_NOTIFICATION_KINDS)[number]

export interface BusinessNotificationPreferences {
  weeklySummary: boolean
  lowCredits: boolean
  connectionFailures: boolean
  security: boolean
}

export interface BusinessNotificationPreferencesDoc extends BusinessNotificationPreferences {
  _id?: ObjectId
  id: string
  businessId: string
  createdAt: number
  updatedAt: number
  updatedBy?: string
}

/** One claimed delivery, so a retried sweep cannot send the same email twice. */
export interface BusinessNotificationDeliveryDoc {
  _id?: ObjectId
  id: string
  key: string
  businessId: string
  createdAt: number
  expiresAt: number
}

export const BUSINESS_SCHEMA_VERSION = 1

/**
 * Admin-controlled rollout for the connected-business workspace.
 *
 * One document, id `connected-business`. Its presence means an admin has taken
 * control; its absence means the deployment's env vars still decide. The
 * distinction is reported to the admin UI so an operator is never unsure which
 * switch is actually in effect.
 */
export interface BusinessRolloutDoc {
  id: string
  mode: "off" | "internal" | "all"
  /** User ids allowed while mode is `internal`. */
  cohort: string[]
  updatedAt: number
  updatedBy?: string
}
