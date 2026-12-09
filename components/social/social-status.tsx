import { Chip, type ChipTone } from "@/components/connected-business/page-ui"
import type { SocialPostStatus, SocialTargetStatus } from "@/lib/types/social"

const STATUS_TONE: Record<SocialPostStatus, ChipTone> = {
  draft: "muted",
  queued: "primary",
  scheduled: "primary",
  processing: "warning",
  posted: "success",
  partial: "warning",
  retrying: "warning",
  review: "warning",
  error: "danger",
  cancelled: "muted",
  needs_attention: "danger",
  unknown: "muted",
}

const STATUS_LABEL: Record<SocialPostStatus, string> = {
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

const TARGET_TONE: Record<SocialTargetStatus, ChipTone> = {
  pending: "primary",
  posted: "success",
  failed: "danger",
  unknown: "muted",
}

export function SocialStatusChip({ status }: { status: SocialPostStatus }) {
  return <Chip tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</Chip>
}

export function SocialTargetChip({ status }: { status: SocialTargetStatus }) {
  return <Chip tone={TARGET_TONE[status]}>{status}</Chip>
}

export function socialStatusLabel(status: SocialPostStatus): string {
  return STATUS_LABEL[status]
}
