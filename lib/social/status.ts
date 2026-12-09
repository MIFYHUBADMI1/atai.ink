import type { SocialPostStatus, SocialPostTarget, SocialTargetStatus } from "@/lib/types/social"

const PROVIDER_STATUS_MAP: Record<string, SocialPostStatus> = {
  DRAFT: "draft",
  SCHEDULED: "scheduled",
  PROCESSING: "processing",
  POSTED: "posted",
  RETRYING: "retrying",
  ERROR: "error",
  REVIEW: "review",
  DELETED: "cancelled",
}

export function providerStatusLabel(status: string | undefined): string {
  if (!status) return "Unknown"
  return status.replaceAll("_", " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase())
}

export function viewStatusForProvider(status: string | undefined): SocialPostStatus {
  if (!status) return "unknown"
  return PROVIDER_STATUS_MAP[status.trim().toUpperCase()] ?? "unknown"
}

export function targetStatusForProvider(status: string | undefined): SocialTargetStatus {
  const normalized = status?.trim().toUpperCase()
  if (normalized === "POSTED" || normalized === "PUBLISHED") return "posted"
  if (normalized === "ERROR" || normalized === "FAILED" || normalized === "DELETED") return "failed"
  if (normalized === "PENDING" || normalized === "PROCESSING" || normalized === "SCHEDULED" || normalized === "RETRYING") {
    return "pending"
  }
  return "unknown"
}

/**
 * A provider POSTED can still contain a failed target. Never show a green
 * "published" chip for a partial delivery.
 */
export function derivePostStatus(input: {
  providerStatus: string | undefined
  targets: SocialPostTarget[]
}): SocialPostStatus {
  const mapped = viewStatusForProvider(input.providerStatus)
  if (mapped === "posted" && input.targets.some((target) => target.status === "failed")) return "partial"
  return mapped
}

export const SOCIAL_POST_STATUS_LABEL: Record<SocialPostStatus, string> = {
  draft: "Draft",
  queued: "Queued",
  scheduled: "Scheduled",
  processing: "Processing",
  posted: "Posted",
  partial: "Partially posted",
  retrying: "Retrying",
  review: "In review",
  error: "Failed",
  cancelled: "Cancelled",
  needs_attention: "Needs attention",
  unknown: "Unknown",
}

export function isTerminalSocialStatus(status: SocialPostStatus): boolean {
  return status === "posted" || status === "partial" || status === "error" || status === "cancelled"
}
