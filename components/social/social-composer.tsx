"use client"

import { useEffect, useMemo, useState } from "react"
import { CalendarClock, FileText, ImagePlus, PenLine, Send, X } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { SectionCard } from "@/components/connected-business/page-ui"
import { CreditsShortfallDialog, type JourneyCost } from "@/components/existing-business/credits-shortfall-dialog"
import { Textarea } from "@/components/ui/textarea"
import {
  SOCIAL_PLATFORM_DEFINITIONS,
  SOCIAL_PLATFORM_SETTINGS,
  platformLabel,
} from "@/lib/social/platforms"
import type {
  SocialAccountView,
  SocialDraftView,
  SocialPlatform,
  SocialPlatformSettings,
  SocialPostView,
} from "@/lib/types/social"

type ComposerMode = "draft" | "schedule" | "publish"

function newIdempotencyKey(): string {
  try {
    return crypto.randomUUID()
  } catch {
    return `social_${Date.now()}_${Math.random().toString(36).slice(2)}`
  }
}

function localDateTimeToIso(value: string): number | undefined {
  if (!value) return undefined
  const parsed = Date.parse(value)
  return Number.isFinite(parsed) ? parsed : undefined
}

function defaultScheduleValue(): string {
  const date = new Date(Date.now() + 30 * 60 * 1000)
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function SocialComposer({
  apiBase,
  accounts,
  drafts,
  cost,
  planIncluded,
  busy,
  businessName,
  editPost,
  onCreated,
  initialCaption,
  initialMediaUrls,
  contentId,
  presetMediaLabel,
  presetNote,
}: {
  apiBase: string
  accounts: SocialAccountView[]
  drafts: SocialDraftView[]
  cost: number
  planIncluded: boolean
  busy: boolean
  businessName: string
  editPost?: SocialPostView | null
  onCreated: (post: SocialPostView) => void
  /** Prefill from a Marketing Studio creation. */
  initialCaption?: string
  initialMediaUrls?: string[]
  /** When set, publish/schedule attaches the creation's media on the server. */
  contentId?: string
  presetMediaLabel?: string
  presetNote?: string
}) {
  const connected = accounts.filter((account) => account.status === "connected")
  const [caption, setCaption] = useState(initialCaption ?? "")
  const [platforms, setPlatforms] = useState<SocialPlatform[]>([])
  const [overrides, setOverrides] = useState<Partial<Record<SocialPlatform, string>>>({})
  const [settings, setSettings] = useState<Partial<Record<SocialPlatform, SocialPlatformSettings>>>({})
  const [overrideTab, setOverrideTab] = useState<SocialPlatform | null>(null)
  const [media, setMedia] = useState<string[]>(initialMediaUrls ?? [])
  const [mediaInput, setMediaInput] = useState("")
  const [schedule, setSchedule] = useState(defaultScheduleValue)
  const [draftPickerOpen, setDraftPickerOpen] = useState(false)
  const [confirm, setConfirm] = useState<{ mode: ComposerMode; idempotencyKey: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [shortfall, setShortfall] = useState<JourneyCost | null>(null)

  useEffect(() => {
    if (!editPost) return
    setEditingId(editPost.id)
    setCaption(editPost.caption)
    setPlatforms(editPost.platforms)
    setOverrides(editPost.overrides ?? {})
    setSettings(editPost.settings ?? {})
    setMedia(editPost.mediaUrls)
  }, [editPost])

  const selectedAccounts = useMemo(
    () => connected.filter((account) => platforms.includes(account.platform)),
    [connected, platforms],
  )
  const selectedMaxMedia = useMemo(
    () =>
      platforms.length > 0
        ? Math.min(...platforms.map((platform) => SOCIAL_PLATFORM_DEFINITIONS[platform].maxMedia))
        : 10,
    [platforms],
  )
  const videoPlatforms = platforms.filter((platform) => SOCIAL_PLATFORM_DEFINITIONS[platform].mediaKind === "video")
  const overrideDefinition = overrideTab ? SOCIAL_PLATFORM_DEFINITIONS[overrideTab] : null
  const overrideLimit = overrideDefinition
    ? overrideDefinition.overrideMaxLength ?? overrideDefinition.maxTextLength
    : 0

  function togglePlatform(platform: SocialPlatform) {
    setPlatforms((current) =>
      current.includes(platform) ? current.filter((item) => item !== platform) : [...current, platform],
    )
    if (overrideTab === platform) setOverrideTab(null)
  }

  function addMedia() {
    const value = mediaInput.trim()
    if (!value) return
    if (!value.startsWith("https://")) {
      toast.error("Media must be a public HTTPS URL.")
      return
    }
    if (media.length >= selectedMaxMedia) {
      toast.error(`Attach at most ${selectedMaxMedia} media file${selectedMaxMedia === 1 ? "" : "s"} for the selected platforms.`)
      return
    }
    setMedia((current) => [...current, value])
    setMediaInput("")
  }

  function applyDraft(draft: SocialDraftView) {
    setCaption(draft.body)
    setDraftPickerOpen(false)
  }

  async function submit(mode: ComposerMode, idempotencyKey: string) {
    setSaving(true)
    try {
      const editing = Boolean(editingId) && mode === "draft"
      const fromContent = Boolean(contentId) && !editing
      const response = await fetch(
        fromContent ? `${apiBase}/from-content` : editing ? `${apiBase}/posts/${editingId}` : `${apiBase}/posts`,
        {
          method: editing ? "PATCH" : "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(
            editing
              ? { caption, platforms, overrides, settings, mediaUrls: media }
              : {
                  mode,
                  caption,
                  platforms,
                  overrides,
                  settings,
                  ...(fromContent
                    ? { contentId, ...(media.length > 0 ? { mediaUrls: media } : {}) }
                    : { mediaUrls: media }),
                  scheduledFor: mode === "schedule" ? localDateTimeToIso(schedule) : undefined,
                  idempotencyKey,
                },
          ),
        },
      )
      const json = (await response.json()) as {
        ok?: boolean
        data?: { post?: SocialPostView }
        error?: { code?: string; message?: string; meta?: { required?: number; available?: number } }
      }
      if (response.status === 402 && json.error?.code === "INSUFFICIENT_CREDITS") {
        const required = json.error.meta?.required ?? cost
        const available = json.error.meta?.available ?? 0
        setShortfall({
          readCost: 0,
          assessmentCost: required,
          required,
          available,
          shortfall: Math.max(0, required - available),
          label: "publishing this post",
        })
        setConfirm(null)
        return
      }
      if (!response.ok || !json.ok || !json.data?.post) {
        throw new Error(json.error?.message ?? "Could not save the post.")
      }
      onCreated(json.data.post)
      toast.success(
        mode === "draft" ? "Draft saved." : mode === "schedule" ? "Post scheduled." : "Post sent to bundle.social.",
      )
      setConfirm(null)
      setEditingId(null)
      if (mode !== "draft" && !contentId) {
        setCaption("")
        setPlatforms([])
        setOverrides({})
        setSettings({})
        setMedia([])
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save the post.")
    } finally {
      setSaving(false)
    }
  }

  function request(mode: ComposerMode) {
    if (!planIncluded) {
      toast.error("Social publishing is not included on this plan.")
      return
    }
    if (!caption.trim()) {
      toast.error("Write a caption first.")
      return
    }
    if (platforms.length === 0) {
      toast.error("Choose at least one platform.")
      return
    }
    if (mode === "draft") {
      void submit("draft", newIdempotencyKey())
      return
    }
    if (connected.length === 0) {
      toast.error("Connect an account before publishing.")
      return
    }
    const missing = platforms.filter((platform) => !connected.some((account) => account.platform === platform))
    if (missing.length > 0) {
      toast.error(`Connect ${missing.map(platformLabel).join(", ")} before publishing.`)
      return
    }
    const missingDestination = platforms.find((platform) => {
      const definition = SOCIAL_PLATFORM_SETTINGS[platform]
      return definition ? !settings[platform]?.[definition.key]?.trim() : false
    })
    if (missingDestination) {
      const definition = SOCIAL_PLATFORM_SETTINGS[missingDestination]
      toast.error(`Choose a ${definition?.label.toLowerCase() ?? "destination"} for ${platformLabel(missingDestination)}.`)
      return
    }
    if (mode === "schedule") {
      const at = localDateTimeToIso(schedule)
      if (!at || at < Date.now() + 5 * 60 * 1000) {
        toast.error("Schedule the post at least 5 minutes ahead.")
        return
      }
    }
    setConfirm({ mode, idempotencyKey: newIdempotencyKey() })
  }

  return (
    <SectionCard
      icon={PenLine}
      title={editingId ? "Edit draft" : contentId ? "Publish this creation" : "Write a post"}
      description={`One caption, optional per-platform overrides, and an explicit confirmation before anything is scheduled or published. ${cost > 0 ? `Each post costs ${cost.toLocaleString()} credits.` : "Posting is free on this plan."}`}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {editingId ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setEditingId(null)
                setCaption("")
                setPlatforms([])
                setOverrides({})
                setSettings({})
                setMedia([])
              }}
            >
              Stop editing
            </Button>
          ) : null}
          <Button
            variant="outline"
            size="sm"
            onClick={() => setDraftPickerOpen(true)}
            disabled={busy || drafts.length === 0 || Boolean(contentId)}
          >
            <FileText className="size-3.5" /> Use a Studio draft
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        {presetNote ? (
          <p className="rounded-xl border border-primary/20 bg-primary/5 px-3 py-2 text-xs leading-5 text-muted-foreground">
            {presetNote}
          </p>
        ) : null}
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="social-caption">Caption</Label>
          <Textarea
            id="social-caption"
            value={caption}
            onChange={(event) => setCaption(event.target.value)}
            rows={5}
            maxLength={10_000}
            placeholder="What should this business say?"
            disabled={busy}
          />
        </div>

        <div className="flex flex-col gap-2">
          <p className="text-xs font-medium text-muted-foreground">Platforms</p>
          <div className="flex flex-wrap gap-2">
            {Object.values(SOCIAL_PLATFORM_DEFINITIONS).map((definition) => {
              const account = connected.find((item) => item.platform === definition.id)
              const selected = platforms.includes(definition.id)
              return (
                <button
                  key={definition.id}
                  type="button"
                  onClick={() => togglePlatform(definition.id)}
                  disabled={busy}
                  aria-pressed={selected}
                  className={`rounded-full border px-3 py-1.5 text-xs transition-colors disabled:opacity-50 ${
                    selected
                      ? "border-primary/30 bg-primary/10 text-primary"
                      : "border-border bg-background text-muted-foreground hover:bg-muted"
                  }`}
                >
                  {definition.label}
                  {!account ? " · connect first" : ""}
                </button>
              )
            })}
          </div>
        </div>

        {platforms.some((platform) => SOCIAL_PLATFORM_SETTINGS[platform]) ? (
          <div className="rounded-2xl border border-border bg-background p-3">
            <p className="text-xs font-medium text-muted-foreground">Where it posts</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {platforms.map((platform) => {
                const destination = SOCIAL_PLATFORM_SETTINGS[platform]
                if (!destination) return null
                const account = connected.find((item) => item.platform === platform)
                const channels = account?.channels ?? []
                const value = settings[platform]?.[destination.key] ?? ""
                const update = (next: string) =>
                  setSettings((current) => ({
                    ...current,
                    [platform]: { ...current[platform], [destination.key]: next },
                  }))
                return (
                  <div key={platform} className="flex min-w-0 flex-col gap-1.5">
                    <Label htmlFor={`social-destination-${platform}`}>
                      {platformLabel(platform)} · {destination.label}
                    </Label>
                    {channels.length > 0 ? (
                      <select
                        id={`social-destination-${platform}`}
                        value={value}
                        onChange={(event) => update(event.target.value)}
                        disabled={busy}
                        className="h-9 w-full rounded-lg border border-border bg-background px-2.5 text-sm"
                      >
                        <option value="">Choose a {destination.label.toLowerCase()}</option>
                        {channels.map((channel) => {
                          const optionValue = destination.fromChannel(channel)
                          if (!optionValue) return null
                          return (
                            <option key={channel.id} value={optionValue}>
                              {channel.name || channel.username || optionValue}
                            </option>
                          )
                        })}
                      </select>
                    ) : (
                      <Input
                        id={`social-destination-${platform}`}
                        value={value}
                        onChange={(event) => update(event.target.value)}
                        placeholder={destination.placeholder}
                        disabled={busy}
                      />
                    )}
                    <p className="text-[11px] text-muted-foreground">
                      Choose from the connected account, or paste the exact {destination.label.toLowerCase()}.
                    </p>
                  </div>
                )
              })}
            </div>
          </div>
        ) : null}

        {platforms.length > 0 ? (
          <div className="rounded-2xl border border-border bg-background p-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-xs text-muted-foreground">Per-platform text</span>
              {platforms.map((platform) => (
                <button
                  key={platform}
                  type="button"
                  onClick={() => setOverrideTab(overrideTab === platform ? null : platform)}
                  className={`rounded-full px-2.5 py-1 text-[11px] ${
                    overrideTab === platform ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
                  }`}
                >
                  {platformLabel(platform)}
                </button>
              ))}
            </div>
            {overrideTab && overrideDefinition ? (
              <div className="mt-3">
                <Textarea
                  value={overrides[overrideTab] ?? ""}
                  onChange={(event) =>
                    setOverrides((current) => ({ ...current, [overrideTab]: event.target.value }))
                  }
                  rows={3}
                  maxLength={overrideLimit}
                  placeholder={`Leave empty to use ${overrideDefinition.textLabel ? `the first line as the ${overrideDefinition.textLabel}` : "the main caption"}. ${platformLabel(overrideTab)} allows ${overrideLimit.toLocaleString()} characters.`}
                  disabled={busy}
                />
                {overrideDefinition.textLabel ? (
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    The main caption becomes the {platformLabel(overrideTab)} description; this field is the{" "}
                    {overrideDefinition.textLabel}.
                  </p>
                ) : null}
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {(overrides[overrideTab] ?? caption).length.toLocaleString()} / {overrideLimit.toLocaleString()}
                </p>
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="flex flex-col gap-2">
          <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <ImagePlus className="size-3.5" /> Media
          </p>
          <div className="flex gap-2">
            <Input
              value={mediaInput}
              onChange={(event) => setMediaInput(event.target.value)}
              placeholder="https://… (image or video)"
              disabled={busy}
            />
            <Button type="button" variant="outline" onClick={addMedia} disabled={busy}>
              Add
            </Button>
          </div>
          {media.length > 0 ? (
            <ul className="flex flex-col gap-1">
              {media.map((url) => (
                <li key={url} className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
                  <span className="min-w-0 flex-1 break-all">{url}</span>
                  <button
                    type="button"
                    onClick={() => setMedia((current) => current.filter((item) => item !== url))}
                    aria-label="Remove media"
                    className="rounded p-1 hover:bg-muted"
                  >
                    <X className="size-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          {videoPlatforms.length > 0 ? (
            <p className="text-[11px] text-muted-foreground">
              {videoPlatforms.map(platformLabel).join(" and ")} publish video. Add one public video URL.
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="social-schedule" className="flex items-center gap-1.5">
            <CalendarClock className="size-3.5" /> Schedule
          </Label>
          <Input
            id="social-schedule"
            type="datetime-local"
            value={schedule}
            onChange={(event) => setSchedule(event.target.value)}
            disabled={busy}
          />
          <p className="text-[11px] text-muted-foreground">
            At least 5 minutes ahead. Publish now ignores this field.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => request("draft")} disabled={busy || saving || !planIncluded}>
            Save draft
          </Button>
          <Button variant="secondary" onClick={() => request("schedule")} disabled={busy || saving || !planIncluded}>
            Schedule
          </Button>
          <Button onClick={() => request("publish")} disabled={busy || saving || !planIncluded}>
            <Send className="size-3.5" /> Publish now
          </Button>
        </div>
      </div>

      <Dialog open={draftPickerOpen} onOpenChange={setDraftPickerOpen}>
        <DialogContent className="max-h-[80vh] overflow-x-hidden overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Use a Studio draft</DialogTitle>
            <DialogDescription>Pick a saved draft. You can edit the caption before publishing.</DialogDescription>
          </DialogHeader>
          <ul className="flex flex-col gap-2">
            {drafts.map((draft) => (
              <li key={draft.id}>
                <button
                  type="button"
                  onClick={() => applyDraft(draft)}
                  className="w-full rounded-xl border border-border bg-background p-3 text-left hover:bg-muted"
                >
                  <span className="block text-sm font-medium">{draft.title}</span>
                  <span className="mt-1 block line-clamp-2 text-xs text-muted-foreground">{draft.body}</span>
                </button>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>

      <CreditsShortfallDialog
        open={shortfall !== null}
        onOpenChange={(next) => (next ? undefined : setShortfall(null))}
        cost={shortfall}
        businessName={businessName}
        stepLabel="Social post"
        stepHint="Nothing was scheduled or published. Add credits and publish the same post again from this composer."
        variant="purchase"
      />

      <Dialog open={confirm !== null} onOpenChange={(open) => !open && setConfirm(null)}>
        <DialogContent className="overflow-x-hidden">
          <DialogHeader>
            <DialogTitle>{confirm?.mode === "schedule" ? "Schedule this post?" : "Publish this post now?"}</DialogTitle>
            <DialogDescription>
              Review the exact accounts, destinations, caption, media and time. This is the final confirmation.
            </DialogDescription>
          </DialogHeader>
          <dl className="flex flex-col gap-2 text-sm">
            <div>
              <dt className="text-xs text-muted-foreground">Accounts</dt>
              <dd>{selectedAccounts.map((account) => `${platformLabel(account.platform)}${account.handle ? ` (${account.handle})` : ""}`).join(", ") || "None"}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Caption</dt>
              <dd className="max-h-40 overflow-y-auto whitespace-pre-wrap break-words">{caption}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Media</dt>
              <dd className="break-all">
                {media.length > 0 ? media.join(", ") : presetMediaLabel ?? "No media"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Time</dt>
              <dd>{confirm?.mode === "schedule" ? new Date(localDateTimeToIso(schedule) ?? Date.now()).toLocaleString() : "Now"}</dd>
            </div>
          </dl>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirm(null)} disabled={saving}>
              Go back
            </Button>
            <Button
              onClick={() => confirm && submit(confirm.mode, confirm.idempotencyKey)}
              loading={saving}
            >
              {confirm?.mode === "schedule" ? "Schedule post" : "Publish now"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SectionCard>
  )
}
