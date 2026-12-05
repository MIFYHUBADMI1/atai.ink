"use client"

import { useState } from "react"
import useSWR from "swr"
import { Check, Clock, Copy, Gift, Loader2, Lock, Pencil, Rocket, Shield, Trash2, Users } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { deleteJson, jsonFetcher, patchJson, postJson, useSession } from "@/lib/client/api"
import { toast } from "sonner"
import type { PublicRewards } from "@/lib/billing/public-config-types"

interface ReferralLinkInfo {
  id: string
  code: string
  link: string
  createdAt: number
  updatedAt: number
  canEdit: boolean
  locked: boolean
  editableUntil: number
  legacy: boolean
}

interface ReferralInfo {
  links: ReferralLinkInfo[]
  limit: number
  stats: {
    totalReferrals: number
    successfulReferrals: number
    pendingReferrals: number
    verificationRewards: number
    milestoneRewards: number
    totalCreditsEarned: number
  }
  referrals: Array<{
    id: string
    status: string
    verificationRewardIssued: boolean
    milestoneRewardIssued: boolean
    eligibleUsage: number
    createdAt: number
  }>
  rewards: PublicRewards
}

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  registered: { label: "Joined", color: "text-muted-foreground" },
  verified: { label: "Verified", color: "text-green-500" },
  active: { label: "Building", color: "text-blue-500" },
  milestone_reached: { label: "Milestone Reached", color: "text-primary" },
  blocked: { label: "Blocked", color: "text-destructive" },
}

function formatUsage(usage: number): string {
  if (usage >= 1000) return `${(usage / 1000).toFixed(1)}k`
  return String(usage)
}

function formatDate(ts: number): string {
  return new Date(ts).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  })
}

export function ReferralDashboard() {
  const { data, error, isLoading, mutate } = useSWR<ReferralInfo>("/api/referrals", jsonFetcher)
  const { session } = useSession()
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [codeInput, setCodeInput] = useState("")
  const [emailInput, setEmailInput] = useState("")
  const [confirmed, setConfirmed] = useState(false)
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)
  const [editingLink, setEditingLink] = useState<ReferralLinkInfo | null>(null)
  const [editCode, setEditCode] = useState("")
  const [savingEdit, setSavingEdit] = useState(false)
  const [editError, setEditError] = useState<string | null>(null)
  const [deletingLink, setDeletingLink] = useState<ReferralLinkInfo | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const accountEmail = session?.user.email ?? ""
  const emailMatches =
    accountEmail.length > 0 && emailInput.trim().toLowerCase() === accountEmail.toLowerCase()
  const linkCount = data?.links.length ?? 0
  const limit = data?.limit ?? 2
  const canCreate = !creating && linkCount < limit && emailMatches && confirmed

  async function copyLink(link: ReferralLinkInfo) {
    try {
      await navigator.clipboard.writeText(link.link)
      setCopiedId(link.id)
      toast.success("Referral link copied!")
      setTimeout(() => setCopiedId((current) => (current === link.id ? null : current)), 2000)
    } catch {
      toast.error("Failed to copy link")
    }
  }

  function handleCreateChange(open: boolean) {
    if (creating) return
    setCreateOpen(open)
    if (open) {
      setCodeInput("")
      setEmailInput("")
      setConfirmed(false)
      setCreateError(null)
    }
  }

  async function createReferralLink() {
    if (!canCreate) return
    setCreating(true)
    setCreateError(null)
    try {
      const res = await postJson<{ link: ReferralLinkInfo }>("/api/referrals", {
        email: emailInput.trim(),
        confirm: true,
        ...(codeInput.trim() ? { code: codeInput.trim() } : {}),
      })
      await mutate()
      setCreateOpen(false)
      toast.success(`Referral link created: ${res.link.code}`)
    } catch (e) {
      setCreateError(e instanceof Error ? e.message : "Couldn't create your referral link")
    } finally {
      setCreating(false)
    }
  }

  function openEdit(link: ReferralLinkInfo) {
    setEditingLink(link)
    setEditCode(link.code)
    setEditError(null)
  }

  async function saveEdit() {
    if (!editingLink || savingEdit || !editCode.trim()) return
    setSavingEdit(true)
    setEditError(null)
    try {
      await patchJson<{ link: ReferralLinkInfo }>(`/api/referrals/${editingLink.id}`, { code: editCode.trim() })
      await mutate()
      setEditingLink(null)
      toast.success("Referral code updated")
    } catch (e) {
      setEditError(e instanceof Error ? e.message : "Couldn't update the referral code")
    } finally {
      setSavingEdit(false)
    }
  }

  function openDelete(link: ReferralLinkInfo) {
    setDeletingLink(link)
    setDeleteError(null)
  }

  async function confirmDelete() {
    if (!deletingLink || deleting) return
    setDeleting(true)
    setDeleteError(null)
    try {
      await deleteJson(`/api/referrals/${deletingLink.id}`)
      await mutate()
      setDeletingLink(null)
      toast.success("Referral link deleted")
    } catch (e) {
      setDeleteError(e instanceof Error ? e.message : "Couldn't delete the referral link")
    } finally {
      setDeleting(false)
    }
  }

  if (isLoading) {
    return (
      <section className="mx-auto flex w-full max-w-4xl flex-col gap-10 px-6 py-10 lg:px-10 lg:py-14">
        <div className="animate-pulse space-y-4">
          <div className="h-8 w-48 rounded bg-muted" />
          <div className="h-4 w-96 rounded bg-muted" />
          <div className="h-32 rounded-lg bg-muted" />
        </div>
      </section>
    )
  }

  if (error || !data) {
    return (
      <section className="mx-auto flex w-full max-w-4xl flex-col gap-10 px-6 py-10 lg:px-10 lg:py-14">
        <p className="text-sm text-destructive">Failed to load referral information. Please try again.</p>
      </section>
    )
  }

  const { referralVerificationReward: verification, referralMilestoneReward: milestone, referralSignupBonus: signup, referralMilestoneThreshold: threshold } = data.rewards
  const maxReward = verification + milestone

  return (
    <section className="mx-auto flex w-full max-w-4xl flex-col gap-10 px-6 py-10 lg:px-10 lg:py-14">
      {/* Hero */}
      <div className="flex flex-col gap-4 border-b border-border pb-10">
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-primary">Referrals</p>
        <h1 className="text-balance text-4xl font-semibold tracking-tight sm:text-5xl">
          Refer & Earn Credits
        </h1>
        <p className="max-w-2xl text-pretty text-lg leading-8 text-muted-foreground">
          Invite people to build with Atai and earn credits when they become active users.
        </p>
      </div>

      {/* Referral Links */}
      <Card>
        <CardContent className="py-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <p className="text-sm font-medium">Your Referral Links</p>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">
                {linkCount} of {limit} used. Each account can have up to two links. A code can be edited for 30
                days after creation; after that it is locked, but you can delete the link and create another.
              </p>
            </div>
            {linkCount < limit ? (
              <Button onClick={() => setCreateOpen(true)} className="shrink-0">
                Create referral link
              </Button>
            ) : (
              <p className="shrink-0 rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                Both links are in use. Delete one to create another.
              </p>
            )}
          </div>

          {linkCount === 0 ? (
            <div className="mt-5 rounded-xl border border-dashed border-border p-6 text-center">
              <p className="text-sm font-medium">No referral links yet</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Create one to start sharing. You can add a second later.
              </p>
            </div>
          ) : (
            <div className="mt-5 space-y-3">
              {data.links.map((link) => (
                <div key={link.id} className="rounded-xl border border-border bg-background p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                    <div className="min-w-0 flex-1">
                      <div className="truncate rounded-lg border border-border bg-muted/50 px-3 py-2 font-mono text-sm">
                        {link.link}
                      </div>
                      <p className="mt-2 font-mono text-[11px] text-muted-foreground">
                        Code {link.code} · Created {formatDate(link.createdAt)}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void copyLink(link)}
                        aria-label={`Copy referral link ${link.code}`}
                      >
                        {copiedId === link.id ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                        {copiedId === link.id ? "Copied" : "Copy"}
                      </Button>
                      {link.canEdit ? (
                        <Button variant="outline" size="sm" onClick={() => openEdit(link)}>
                          <Pencil className="size-3.5" />
                          Edit
                        </Button>
                      ) : null}
                      <Button variant="outline" size="sm" onClick={() => openDelete(link)}>
                        <Trash2 className="size-3.5" />
                        Delete
                      </Button>
                    </div>
                  </div>
                  <p className="mt-3 flex items-start gap-2 text-xs leading-5 text-muted-foreground">
                    {link.locked ? (
                      <>
                        <Lock className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
                        <span>
                          Code locked after 30 days. Delete this link and create a new one if you need a different
                          code.
                        </span>
                      </>
                    ) : (
                      <>
                        <Clock className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
                        <span>
                          Editable until {formatDate(link.editableUntil)}. After that the code is locked; deleting
                          the link still frees the slot.
                        </span>
                      </>
                    )}
                  </p>
                  {link.legacy ? (
                    <p className="mt-2 rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-xs leading-5 text-amber-700 dark:text-amber-300">
                      This link came from the old automatic setup. Delete it if you want to create your own link
                      in its slot.
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Reward Explanation */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardContent className="flex gap-4 py-6">
            <div className="rounded-lg bg-green-500/10 p-3 h-fit">
              <Gift className="size-6 text-green-500" />
            </div>
            <div>
              <h3 className="text-lg font-semibold">{verification.toLocaleString()} Credits</h3>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">
                Earn {verification.toLocaleString()} credits when someone joins through your referral link and verifies their account.
              </p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex gap-4 py-6">
            <div className="rounded-lg bg-primary/10 p-3 h-fit">
              <Rocket className="size-6 text-primary" />
            </div>
            <div>
              <h3 className="text-lg font-semibold">+{milestone.toLocaleString()} Credits</h3>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">
                Earn an additional {milestone.toLocaleString()} credits when your referral successfully uses {threshold.toLocaleString()} credits to build applications.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Max per referral */}
      <div className="rounded-lg border border-border bg-card/50 px-6 py-4 text-center">
        <p className="text-lg font-medium">
          Up to <span className="text-primary font-semibold">{maxReward.toLocaleString()} Credits</span> per successful referral
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          Whoever you invite also gets {signup.toLocaleString()} bonus credits when they join, on top of their welcome credits.
        </p>
      </div>

      {/* Stats */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="py-5">
            <div className="flex items-center gap-3">
              <div className="rounded-lg bg-primary/10 p-2">
                <Users className="size-4 text-primary" />
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Successful Referrals</p>
                <p className="mt-1 text-2xl font-semibold">{data.stats.successfulReferrals}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-5">
            <div className="flex items-center gap-3">
              <div className="rounded-lg bg-amber-500/10 p-2">
                <Clock className="size-4 text-amber-500" />
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Pending Referrals</p>
                <p className="mt-1 text-2xl font-semibold">{data.stats.pendingReferrals}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-5">
            <div className="flex items-center gap-3">
              <div className="rounded-lg bg-green-500/10 p-2">
                <Gift className="size-4 text-green-500" />
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Credits Earned</p>
                <p className="mt-1 text-2xl font-semibold text-green-500">+{data.stats.totalCreditsEarned.toLocaleString()}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Detailed Stats */}
      {(data.stats.verificationRewards > 0 || data.stats.milestoneRewards > 0) && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Card>
            <CardContent className="py-5">
              <p className="text-xs text-muted-foreground">Verification Rewards</p>
              <p className="mt-2 text-xl font-semibold">{data.stats.verificationRewards}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {(data.stats.verificationRewards * verification).toLocaleString()} credits awarded
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="py-5">
              <p className="text-xs text-muted-foreground">Usage Milestones</p>
              <p className="mt-2 text-xl font-semibold">{data.stats.milestoneRewards}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {(data.stats.milestoneRewards * milestone).toLocaleString()} credits awarded
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Referral List */}
      {data.referrals.length > 0 && (
        <div>
          <h2 className="text-lg font-semibold mb-4">Your Referrals</h2>
          <div className="rounded-lg border border-border overflow-hidden">
            <div className="grid grid-cols-[1fr_auto_auto] gap-4 px-4 py-3 bg-muted/50 text-xs font-medium text-muted-foreground border-b border-border">
              <span>Referral</span>
              <span>Status</span>
              <span className="text-right">Reward</span>
            </div>
            <div className="divide-y divide-border">
              {data.referrals.map((r) => {
                const status = STATUS_LABELS[r.status] ?? { label: r.status, color: "text-muted-foreground" }
                let rewardText = "Pending"
                let rewardColor = "text-muted-foreground"
                if (r.verificationRewardIssued && r.milestoneRewardIssued) {
                  rewardText = `+${maxReward.toLocaleString()}`
                  rewardColor = "text-green-500"
                } else if (r.verificationRewardIssued) {
                  rewardText = `+${verification.toLocaleString()}`
                  rewardColor = "text-green-500"
                }
                return (
                  <div key={r.id} className="grid grid-cols-[1fr_auto_auto] gap-4 px-4 py-3 items-center">
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">Referral</p>
                      <p className="text-xs text-muted-foreground">{formatDate(r.createdAt)}</p>
                    </div>
                    <Badge variant="outline" className={`text-xs ${status.color}`}>
                      {status.label}
                    </Badge>
                    <span className={`font-mono text-sm font-medium ${rewardColor}`}>
                      {rewardText}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {/* Progress for active referrals */}
      {data.referrals.some((r) => !r.milestoneRewardIssued && r.eligibleUsage > 0) && (
        <div>
          <h2 className="text-lg font-semibold mb-4">Referral Progress</h2>
          <div className="space-y-3">
            {data.referrals
              .filter((r) => !r.milestoneRewardIssued && r.eligibleUsage > 0)
              .map((r) => {
                const progress = threshold > 0 ? Math.min((r.eligibleUsage / threshold) * 100, 100) : 0
                return (
                  <Card key={r.id}>
                    <CardContent className="py-4">
                      <div className="flex items-center justify-between mb-2">
                        <p className="text-sm font-medium">Referral activity</p>
                        <p className="text-xs text-muted-foreground">
                          {formatUsage(r.eligibleUsage)} / {threshold.toLocaleString()}
                        </p>
                      </div>
                      <div className="h-2 rounded-full bg-muted overflow-hidden">
                        <div
                          className="h-full rounded-full bg-primary transition-all"
                          style={{ width: `${progress}%` }}
                          role="progressbar"
                          aria-valuenow={r.eligibleUsage}
                          aria-valuemin={0}
                          aria-valuemax={threshold}
                          aria-label={`${formatUsage(r.eligibleUsage)} of ${threshold.toLocaleString()} credits used`}
                        />
                      </div>
                      <p className="mt-1.5 text-xs text-muted-foreground">
                        {Math.max(0, threshold - r.eligibleUsage).toLocaleString()} credits remaining to milestone
                      </p>
                    </CardContent>
                  </Card>
                )
              })}
          </div>
        </div>
      )}

      {/* Empty State */}
      {data.referrals.length === 0 && (
        <div className="rounded-lg border border-dashed border-border p-10 text-center">
          <Users className="size-10 text-muted-foreground mx-auto mb-3" />
          <p className="text-lg font-medium">No referrals yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {data.links.length > 0
              ? "Share a referral link to start earning credits."
              : "Create a referral link above to start earning credits."}
          </p>
        </div>
      )}

      {/* Fraud Policy */}
      <div className="rounded-lg border border-border bg-card/50 px-6 py-5">
        <div className="flex items-start gap-3">
          <Shield className="size-5 text-muted-foreground mt-0.5 shrink-0" />
          <div>
            <p className="text-sm font-medium">Referral Policy</p>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">
              Referral rewards are intended for genuine new users. Attempts to create fraudulent,
              duplicate, self-referred, or manipulated accounts to obtain rewards may result in
              referral rewards being removed and the associated account being suspended.
            </p>
          </div>
        </div>
      </div>

      <AlertDialog open={createOpen} onOpenChange={handleCreateChange}>
        <AlertDialogContent className="max-h-[min(90vh,44rem)] overflow-y-auto">
          <AlertDialogHeader>
            <AlertDialogTitle>Create a referral link</AlertDialogTitle>
            <AlertDialogDescription className="block space-y-2">
              <span className="block">
                Each Atai account can have up to two referral links. You can edit a link&apos;s code for 30 days
                after creating it. After that the code is locked, but you can delete the link and create another.
              </span>
              <span className="block">
                Anyone who registers through this link is attributed to you. You have used {linkCount} of {limit}{" "}
                links.
              </span>
            </AlertDialogDescription>
          </AlertDialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="referral-code">Referral code (optional)</Label>
              <Input
                id="referral-code"
                value={codeInput}
                onChange={(event) => setCodeInput(event.target.value)}
                placeholder="ATAI-YOUR-NAME"
                maxLength={40}
                autoComplete="off"
                disabled={creating}
                className="font-mono"
              />
              <p className="text-xs leading-5 text-muted-foreground">
                Leave blank and Atai will generate one. Codes start with{" "}
                <span className="font-mono text-foreground">ATAI-</span> and use 3–30 letters, numbers, or dashes
                after it.
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="referral-email">Confirm your account email</Label>
              <Input
                id="referral-email"
                type="email"
                value={emailInput}
                onChange={(event) => setEmailInput(event.target.value)}
                placeholder={accountEmail || "you@example.com"}
                autoComplete="email"
                disabled={creating}
                aria-invalid={Boolean(emailInput.trim()) && !emailMatches}
              />
              <p className="text-xs leading-5 text-muted-foreground">
                {emailInput.trim() && !emailMatches
                  ? "That email does not match the email on this account."
                  : "Type the email address you use to sign in."}
              </p>
            </div>

            <label
              htmlFor="referral-confirm"
              className="flex items-start gap-3 rounded-lg border border-border bg-muted/30 p-3 text-sm leading-6"
            >
              <Checkbox
                id="referral-confirm"
                checked={confirmed}
                onCheckedChange={(checked) => setConfirmed(checked === true)}
                disabled={creating}
                className="mt-0.5"
              />
              <span>
                I understand I can have up to two referral links, and a code can only be edited for 30 days after
                the link is created.
              </span>
            </label>

            {createError ? (
              <p className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
                {createError}
              </p>
            ) : null}
          </div>

          <AlertDialogFooter>
            <AlertDialogCancel disabled={creating}>Cancel</AlertDialogCancel>
            <Button onClick={() => void createReferralLink()} disabled={!canCreate}>
              {creating ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : null}
              {creating ? "Creating…" : "Create referral link"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={Boolean(editingLink)}
        onOpenChange={(open) => {
          if (!open && !savingEdit) setEditingLink(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Edit referral code</AlertDialogTitle>
            <AlertDialogDescription>
              {editingLink
                ? `You can change this code until ${formatDate(editingLink.editableUntil)}. After that it is locked. The old link stops working when you save.`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>

          <div className="space-y-2">
            <Label htmlFor="edit-referral-code">Referral code</Label>
            <Input
              id="edit-referral-code"
              value={editCode}
              onChange={(event) => setEditCode(event.target.value)}
              placeholder="ATAI-YOUR-NAME"
              maxLength={40}
              autoComplete="off"
              disabled={savingEdit}
              className="font-mono"
            />
            <p className="text-xs leading-5 text-muted-foreground">
              Codes start with <span className="font-mono text-foreground">ATAI-</span> and use 3–30 letters,
              numbers, or dashes after it.
            </p>
            {editError ? (
              <p className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
                {editError}
              </p>
            ) : null}
          </div>

          <AlertDialogFooter>
            <AlertDialogCancel disabled={savingEdit}>Cancel</AlertDialogCancel>
            <Button onClick={() => void saveEdit()} disabled={savingEdit || !editCode.trim()}>
              {savingEdit ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : null}
              {savingEdit ? "Saving…" : "Save code"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={Boolean(deletingLink)}
        onOpenChange={(open) => {
          if (!open && !deleting) setDeletingLink(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this referral link?</AlertDialogTitle>
            <AlertDialogDescription className="block space-y-2">
              <span className="block">
                {deletingLink ? deletingLink.link : ""} will stop working. Anyone using it will no longer be
                attributed to you, and the slot is freed so you can create another link.
              </span>
              <span className="block">Referrals already recorded stay in your history. This cannot be undone.</span>
            </AlertDialogDescription>
          </AlertDialogHeader>

          {deleteError ? (
            <p className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
              {deleteError}
            </p>
          ) : null}

          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <Button variant="destructive" onClick={() => void confirmDelete()} disabled={deleting}>
              {deleting ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : null}
              {deleting ? "Deleting…" : "Delete link"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  )
}
