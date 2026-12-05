"use client"

import { useState } from "react"
import useSWR from "swr"
import { Check, Clock, Copy, Gift, Loader2, Lock, Rocket, Shield, Users } from "lucide-react"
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
import { jsonFetcher, postJson, useSession } from "@/lib/client/api"
import { toast } from "sonner"
import type { PublicRewards } from "@/lib/billing/public-config-types"

interface ReferralInfo {
  referralCode: string | null
  referralLink: string | null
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
  const [copied, setCopied] = useState(false)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [codeInput, setCodeInput] = useState("")
  const [emailInput, setEmailInput] = useState("")
  const [confirmed, setConfirmed] = useState(false)
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)

  const accountEmail = session?.user.email ?? ""
  const emailMatches =
    accountEmail.length > 0 && emailInput.trim().toLowerCase() === accountEmail.toLowerCase()
  const canCreate = !creating && emailMatches && confirmed

  async function copyLink() {
    if (!data?.referralLink) return
    try {
      await navigator.clipboard.writeText(data.referralLink)
      setCopied(true)
      toast.success("Referral link copied!")
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error("Failed to copy link")
    }
  }

  function handleDialogChange(open: boolean) {
    if (creating) return
    setDialogOpen(open)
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
      const res = await postJson<{ referralCode: string; referralLink: string }>("/api/referrals", {
        email: emailInput.trim(),
        confirm: true,
        ...(codeInput.trim() ? { code: codeInput.trim() } : {}),
      })
      await mutate()
      setDialogOpen(false)
      toast.success(`Your referral link is ready: ${res.referralCode}`)
    } catch (e) {
      setCreateError(e instanceof Error ? e.message : "Couldn't create your referral link")
    } finally {
      setCreating(false)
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

      {/* Referral Link */}
      <Card>
        <CardContent className="py-6">
          {data.referralCode && data.referralLink ? (
            <>
              <p className="mb-3 text-sm font-medium text-muted-foreground">Your Referral Link</p>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1 truncate rounded-lg border border-border bg-muted/50 px-4 py-3 font-mono text-sm">
                  {data.referralLink}
                </div>
                <Button onClick={() => void copyLink()} className="shrink-0" aria-label="Copy referral link">
                  {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
                  {copied ? "Copied!" : "Copy Link"}
                </Button>
              </div>
              <p className="mt-2 font-mono text-xs text-muted-foreground">
                Your code: <span className="text-foreground">{data.referralCode}</span>
              </p>
              <div className="mt-4 flex items-start gap-3 rounded-lg border border-border bg-muted/30 p-3 text-xs leading-5 text-muted-foreground">
                <Lock className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                <p>
                  This is the only referral link for this account, and it is permanent. Every registration through
                  it is attributed to you. Need to change it?{" "}
                  <a href="mailto:support@atai.ink" className="font-medium text-primary hover:underline">
                    Contact support@atai.ink
                  </a>
                  .
                </p>
              </div>
            </>
          ) : (
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-sm font-medium">Your Referral Link</p>
                <p className="mt-1 text-sm leading-6 text-muted-foreground">
                  You haven&apos;t created your referral link yet. Each account can create one link, once.
                </p>
              </div>
              <Button onClick={() => setDialogOpen(true)} className="shrink-0">
                Create referral link
              </Button>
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
            {data.referralCode
              ? "Share your referral link to start earning credits."
              : "Create your referral link above to start earning credits."}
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

      <AlertDialog open={dialogOpen} onOpenChange={handleDialogChange}>
        <AlertDialogContent className="max-h-[min(90vh,44rem)] overflow-y-auto">
          <AlertDialogHeader>
            <AlertDialogTitle>Create your one referral link</AlertDialogTitle>
            <AlertDialogDescription className="block space-y-2">
              <span className="block">
                Each Atai account can create one referral link, once. This link is permanent for this account, and
                anyone who registers through it is attributed to you.
              </span>
              <span className="block">
                If you need to change it later, contact{" "}
                <a href="mailto:support@atai.ink" className="font-medium text-foreground underline underline-offset-2">
                  support@atai.ink
                </a>
                . You will not be able to create another link from this page.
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
                I understand I can create only one referral link for this account, and I cannot change it without
                contacting support.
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
    </section>
  )
}
