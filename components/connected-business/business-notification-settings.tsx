"use client"

import { useState } from "react"
import { Bell } from "lucide-react"
import { toast } from "sonner"

import { SectionCard } from "@/components/connected-business/page-ui"
import { Checkbox } from "@/components/ui/checkbox"
import { patchJson } from "@/lib/client/api"
import type { BusinessNotificationPreferences } from "@/lib/types/business"

const OPTIONS: Array<{
  key: keyof BusinessNotificationPreferences
  title: string
  description: string
}> = [
  {
    key: "weeklySummary",
    title: "Weekly summary",
    description: "One email each week with visits, your best page and how setup is going.",
  },
  {
    key: "lowCredits",
    title: "Low credits",
    description: "Tell me when the balance is close to the point where work stops.",
  },
  {
    key: "connectionFailures",
    title: "Connection failures",
    description: "Tell me when the domain check or the live handshake stops working.",
  },
  {
    key: "security",
    title: "Security and access",
    description: "Tell me when someone joins, leaves, releases a domain, or changes the business state.",
  },
]

export function BusinessNotificationSettings({
  businessId,
  initial,
  canManage,
  archived,
}: {
  businessId: string
  initial: BusinessNotificationPreferences
  canManage: boolean
  archived: boolean
}) {
  const [preferences, setPreferences] = useState(initial)
  const [saving, setSaving] = useState<keyof BusinessNotificationPreferences | null>(null)
  const readOnly = !canManage || archived

  async function toggle(key: keyof BusinessNotificationPreferences, next: boolean) {
    if (readOnly || saving) return
    const previous = preferences
    setPreferences({ ...preferences, [key]: next })
    setSaving(key)
    try {
      const payload = await patchJson<{ preferences: BusinessNotificationPreferences }>(
        `/api/businesses/${businessId}/notifications`,
        { [key]: next },
      )
      setPreferences(payload.preferences)
      toast.success("Notification settings saved")
    } catch (error) {
      setPreferences(previous)
      toast.error((error as Error).message || "Could not save notification settings")
    } finally {
      setSaving(null)
    }
  }

  return (
    <SectionCard
      icon={Bell}
      title="Notifications"
      description="These emails go to the business owner. They never include credentials or customer data."
    >
      <div className="flex flex-col gap-2">
        {OPTIONS.map((option) => {
          const checked = preferences[option.key]
          return (
            <label
              key={option.key}
              className="flex cursor-pointer items-start gap-3 rounded-xl border border-border/80 bg-card p-3 transition-colors hover:border-primary/30 hover:bg-accent/30"
            >
              <Checkbox
                checked={checked}
                disabled={readOnly || saving !== null}
                onCheckedChange={(value) => void toggle(option.key, value === true)}
                className="mt-0.5"
                aria-label={option.title}
              />
              <span className="min-w-0">
                <span className="block text-sm font-medium">{option.title}</span>
                <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">{option.description}</span>
              </span>
            </label>
          )
        })}
        {readOnly ? (
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            {archived
              ? "Restore this business before changing its notifications."
              : "Only an owner or admin can change these settings."}
          </p>
        ) : null}
      </div>
    </SectionCard>
  )
}
