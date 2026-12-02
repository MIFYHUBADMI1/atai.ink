"use client"

import { useCallback, useEffect, useState, type FormEvent } from "react"
import { toast } from "sonner"
import { CalendarDays, Loader2, Megaphone, Plus, Rocket, Target, Wallet } from "lucide-react"

import { CopyField } from "@/components/connected-business/copy-field"
import { Chip, type ChipTone } from "@/components/connected-business/page-ui"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { jsonFetcher, patchJson, postJson } from "@/lib/client/api"
import {
  CAMPAIGN_CHANNELS,
  CAMPAIGN_CHANNEL_LABELS,
  trackedLinkFor,
  type CampaignView,
} from "@/lib/connected-business/campaign-view"
import type { CampaignChannel, CampaignKind, CampaignStatus } from "@/lib/types/db"
import { cn } from "@/lib/utils"

/**
 * Step 4's working panel: plan a campaign, launch it, and get the link Atai can
 * measure.
 *
 * Atai plans and tracks; it never posts, sends or spends. "Launch" flips the
 * stored status to `active` — the founder still has to put the link somewhere —
 * and the roadmap step completes from that evidence, not from a click that only
 * says "done".
 */

const STATUS_LABEL: Record<CampaignStatus, string> = {
  draft: "Draft",
  active: "Live",
  paused: "Paused",
  completed: "Finished",
  cancelled: "Cancelled",
}

const STATUS_TONE: Record<CampaignStatus, ChipTone> = {
  draft: "muted",
  active: "success",
  paused: "warning",
  completed: "primary",
  cancelled: "muted",
}

function formatMoney(cents: number | null): string | null {
  if (cents === null || !Number.isFinite(cents)) return null
  return (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 })
}

function fromInputDate(value: string): number | null {
  if (!value) return null
  const ms = new Date(`${value}T00:00:00`).getTime()
  return Number.isFinite(ms) ? ms : null
}

interface FormState {
  name: string
  objective: string
  channels: CampaignChannel[]
  startDate: string
  budget: string
}

const EMPTY_FORM: FormState = { name: "", objective: "", channels: [], startDate: "", budget: "" }

export function LaunchCampaignDialog({
  businessId,
  siteUrl,
  initialCampaigns,
  open,
  onOpenChange,
  onCompleted,
}: {
  businessId: string
  /** The address the founder proved — the base of every tracked link. */
  siteUrl: string | null
  /** What the page already read, so the panel opens on content, not a skeleton. */
  initialCampaigns: CampaignView[]
  open: boolean
  onOpenChange: (open: boolean) => void
  onCompleted: () => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100vw-1rem)] max-w-[calc(100vw-1rem)] gap-0 overflow-hidden p-0 sm:max-w-2xl">
        <div className="flex max-h-[92svh] flex-col">
          <div className="min-w-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6">
            <DialogHeader className="pr-8">
              <DialogTitle className="text-lg sm:text-xl">Launch your first campaign</DialogTitle>
              <DialogDescription>
                Plan one campaign, launch it, and share the tracked link. Atai records what arrives — it never posts,
                sends or spends for you.
              </DialogDescription>
            </DialogHeader>
            <LaunchCampaignBody
              businessId={businessId}
              siteUrl={siteUrl}
              initialCampaigns={initialCampaigns}
              open={open}
              onCompleted={onCompleted}
              onClose={() => onOpenChange(false)}
            />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

export function LaunchCampaignBody({
  businessId,
  siteUrl,
  initialCampaigns,
  open,
  initialKind = "manual",
  requestForm = 0,
  onCompleted,
  onClose,
}: {
  businessId: string
  siteUrl: string | null
  initialCampaigns: CampaignView[]
  open: boolean
  /** Set by the campaign type picker; the route still enforces the purchase. */
  initialKind?: CampaignKind
  /** Increments when the picker asks for the planner; opens the form. */
  requestForm?: number
  onCompleted: () => void
  onClose: () => void
}) {
  const [campaigns, setCampaigns] = useState<CampaignView[] | null>(initialCampaigns)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [creating, setCreating] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [marking, setMarking] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await jsonFetcher<{ campaigns: CampaignView[] }>(`/api/businesses/${businessId}/campaigns`)
      setCampaigns(data.campaigns)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Your campaigns could not be loaded. Please try again.")
    } finally {
      setLoading(false)
    }
  }, [businessId])

  useEffect(() => {
    if (open) void load()
  }, [open, load])

  useEffect(() => {
    if (requestForm > 0) setFormOpen(true)
  }, [requestForm])

  const hasLaunched = (campaigns ?? []).some(
    (campaign) => campaign.status === "active" || campaign.status === "paused" || campaign.status === "completed",
  )
  const showForm = formOpen || (campaigns !== null && campaigns.length === 0)

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = form.name.trim()
    if (name.length < 3) {
      setError("Give the campaign a short name (at least 3 characters).")
      return
    }
    const startDate = fromInputDate(form.startDate)
    let plannedBudgetCents: number | null = null
    if (form.budget.trim() !== "") {
      const amount = Number(form.budget)
      if (!Number.isFinite(amount) || amount < 0) {
        setError("The planned budget must be a positive number, or left blank.")
        return
      }
      plannedBudgetCents = Math.round(amount * 100)
    }

    setCreating(true)
    setError(null)
    try {
      const data = await postJson<{ campaign: CampaignView }>(`/api/businesses/${businessId}/campaigns`, {
        name,
        kind: initialKind,
        objective: form.objective.trim() || undefined,
        channels: form.channels,
        plannedBudgetCents,
        startDate,
      })
      setCampaigns((current) => [data.campaign, ...(current ?? [])])
      setForm(EMPTY_FORM)
      setFormOpen(false)
      toast.success("Campaign planned. Launch it when you are ready.")
    } catch (e) {
      setError(e instanceof Error ? e.message : "The campaign could not be saved. Please try again.")
    } finally {
      setCreating(false)
    }
  }

  async function setStatus(campaign: CampaignView, status: CampaignStatus) {
    setBusyId(campaign.id)
    setError(null)
    try {
      const data = await patchJson<{ campaign: CampaignView }>(
        `/api/businesses/${businessId}/campaigns/${campaign.id}`,
        { status },
      )
      setCampaigns((current) => (current ?? []).map((item) => (item.id === data.campaign.id ? data.campaign : item)))
      if (status === "active" && campaign.status === "draft") {
        toast.success("Campaign launched. Share the tracked link wherever you post or send it.")
        onCompleted()
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "The campaign could not be updated. Please try again.")
    } finally {
      setBusyId(null)
    }
  }

  async function markDone() {
    setMarking(true)
    setError(null)
    try {
      await postJson(`/api/businesses/${businessId}/onboarding`, { stepId: "launch" })
      toast.success("Step marked complete.")
      onCompleted()
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : "The step could not be marked complete. Please try again.")
    } finally {
      setMarking(false)
    }
  }

  function toggleChannel(channel: CampaignChannel) {
    setForm((current) => ({
      ...current,
      channels: current.channels.includes(channel)
        ? current.channels.filter((item) => item !== channel)
        : [...current.channels, channel],
    }))
  }

  return (
    <div className="mt-4 flex flex-col gap-4">
      {hasLaunched ? (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3">
          <Rocket className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
          <p className="min-w-0 text-xs leading-5 text-emerald-800 dark:text-emerald-300">
            You have a launched campaign, so this step is complete and the next one opens on the roadmap.
          </p>
        </div>
      ) : null}

      {error ? (
        <p
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive"
        >
          {error}
        </p>
      ) : null}

      {loading && campaigns === null ? (
        <div className="flex flex-col gap-2" aria-busy>
          {[0, 1].map((row) => (
            <div key={row} className="h-16 animate-pulse rounded-xl bg-muted" />
          ))}
        </div>
      ) : null}

      {campaigns && campaigns.length > 0 ? (
        <section className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
              {campaigns.length === 1 ? "1 campaign" : `${campaigns.length} campaigns`}
            </p>
            {!showForm ? (
              <Button type="button" size="sm" variant="ghost" onClick={() => setFormOpen(true)}>
                <Plus className="mr-1 size-3.5" aria-hidden />
                Plan another
              </Button>
            ) : null}
          </div>
          <ul className="flex flex-col gap-2">
            {campaigns.map((campaign) => (
              <CampaignRow
                key={campaign.id}
                campaign={campaign}
                siteUrl={siteUrl}
                busy={busyId === campaign.id}
                onLaunch={() => void setStatus(campaign, "active")}
                onPause={() => void setStatus(campaign, "paused")}
              />
            ))}
          </ul>
        </section>
      ) : null}

      {showForm ? (
        <form onSubmit={create} className="flex flex-col gap-3 rounded-xl border border-border/80 bg-card p-3 sm:p-4">
          <div className="flex items-center gap-2">
            <span className="grid size-7 place-items-center rounded-lg bg-primary/10 text-primary">
              <Megaphone className="size-3.5" aria-hidden />
            </span>
            <p className="text-sm font-medium">New campaign</p>
            {initialKind !== "manual" ? <Chip tone="primary">SEO &amp; Visibility package</Chip> : null}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="launch-name">Name</Label>
            <Input
              id="launch-name"
              value={form.name}
              onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
              placeholder="Spring menu launch"
              maxLength={120}
              required
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="launch-objective">What should it achieve?</Label>
            <Textarea
              id="launch-objective"
              value={form.objective}
              onChange={(event) => setForm((current) => ({ ...current, objective: event.target.value }))}
              placeholder="Bring back customers who ordered last spring."
              rows={2}
              maxLength={2000}
            />
          </div>

          <fieldset className="flex flex-col gap-1.5">
            <legend className="text-sm font-medium">Where will you run it?</legend>
            <div className="flex flex-wrap gap-1.5">
              {CAMPAIGN_CHANNELS.map((channel) => {
                const active = form.channels.includes(channel)
                return (
                  <button
                    key={channel}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleChannel(channel)}
                    className={cn(
                      "rounded-full border px-3 py-1 text-xs transition-colors",
                      active
                        ? "border-primary/40 bg-primary/10 text-primary"
                        : "border-border text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {CAMPAIGN_CHANNEL_LABELS[channel]}
                  </button>
                )
              })}
            </div>
          </fieldset>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="launch-start" className="flex items-center gap-1.5">
                <CalendarDays className="size-3.5 text-muted-foreground" aria-hidden />
                Start date
              </Label>
              <Input
                id="launch-start"
                type="date"
                value={form.startDate}
                onChange={(event) => setForm((current) => ({ ...current, startDate: event.target.value }))}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="launch-budget" className="flex items-center gap-1.5">
                <Wallet className="size-3.5 text-muted-foreground" aria-hidden />
                Budget (USD)
              </Label>
              <Input
                id="launch-budget"
                type="number"
                min="0"
                step="1"
                inputMode="decimal"
                value={form.budget}
                onChange={(event) => setForm((current) => ({ ...current, budget: event.target.value }))}
                placeholder="Optional"
              />
              <p className="text-[11px] text-muted-foreground">Tracked only — Atai never spends it.</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" size="sm" disabled={creating}>
              {creating ? (
                <Loader2 className="mr-1 size-3.5 animate-spin" aria-hidden />
              ) : (
                <Target className="mr-1 size-3.5" aria-hidden />
              )}
              Plan campaign
            </Button>
            {campaigns && campaigns.length > 0 ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  setFormOpen(false)
                  setForm(EMPTY_FORM)
                }}
              >
                Cancel
              </Button>
            ) : null}
          </div>
        </form>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3">
        <p className="text-[11px] text-muted-foreground">
          {hasLaunched ? "Pause or resume a campaign here at any time." : "Already launched this somewhere else?"}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {!hasLaunched ? (
            <Button type="button" size="sm" variant="ghost" onClick={() => void markDone()} disabled={marking}>
              {marking ? <Loader2 className="mr-1 size-3.5 animate-spin" aria-hidden /> : null}
              Mark step done
            </Button>
          ) : null}
          <Button type="button" size="sm" variant="outline" onClick={onClose}>
            Done
          </Button>
        </div>
      </div>
    </div>
  )
}

export function CampaignRow({
  campaign,
  siteUrl,
  busy,
  onLaunch,
  onPause,
}: {
  campaign: CampaignView
  siteUrl: string | null
  busy: boolean
  onLaunch: () => void
  onPause: () => void
}) {
  const link = campaign.status === "cancelled" ? null : trackedLinkFor(campaign, siteUrl)
  const budget = formatMoney(campaign.plannedBudgetCents)

  return (
    <li className="rounded-xl border border-border/80 bg-card p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="min-w-0 truncate text-sm font-medium">{campaign.name}</p>
            <Chip tone={STATUS_TONE[campaign.status]}>{STATUS_LABEL[campaign.status]}</Chip>
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
            {campaign.channels.length > 0 ? (
              <span>{campaign.channels.map((channel) => CAMPAIGN_CHANNEL_LABELS[channel]).join(" · ")}</span>
            ) : (
              <span>No channel chosen</span>
            )}
            {budget ? <span>Budget {budget} (tracked)</span> : null}
            {campaign.startDate ? (
              <span>
                Starts{" "}
                {new Date(campaign.startDate).toLocaleDateString(undefined, {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })}
              </span>
            ) : null}
          </p>
          {campaign.objective ? (
            <p className="mt-1 line-clamp-2 text-xs leading-5 text-muted-foreground">{campaign.objective}</p>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {campaign.status === "draft" ? (
            <Button type="button" size="sm" onClick={onLaunch} disabled={busy}>
              {busy ? (
                <Loader2 className="mr-1 size-3.5 animate-spin" aria-hidden />
              ) : (
                <Rocket className="mr-1 size-3.5" aria-hidden />
              )}
              Launch
            </Button>
          ) : null}
          {campaign.status === "active" ? (
            <Button type="button" size="sm" variant="outline" onClick={onPause} disabled={busy}>
              Pause
            </Button>
          ) : null}
          {campaign.status === "paused" ? (
            <Button type="button" size="sm" variant="outline" onClick={onLaunch} disabled={busy}>
              Resume
            </Button>
          ) : null}
        </div>
      </div>

      {link ? (
        <div className="mt-2">
          <CopyField
            label="Tracked link"
            value={link}
            hint="Post or send this link. Every visit it brings is attributed to this campaign."
          />
        </div>
      ) : null}
    </li>
  )
}
