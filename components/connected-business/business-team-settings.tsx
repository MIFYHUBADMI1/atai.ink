"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { BarChart3, Loader2, Lock, RotateCcw, Save, Search, UsersRound } from "lucide-react"
import { toast } from "sonner"

import { SectionCard } from "@/components/connected-business/page-ui"
import { Button, buttonVariants } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  BUSINESS_TEAM_TONES,
  MAX_TEAM_INSTRUCTIONS,
  MAX_TEAM_NAME,
  MAX_TEAM_ROLE,
  defaultBusinessTeamProfile,
  teamToneLabel,
} from "@/lib/business/team-settings"
import { patchJson } from "@/lib/client/api"
import { useClientStore } from "@/lib/store/client-store"
import type { BusinessTeamKey, BusinessTeamProfile, BusinessTeamSettings, BusinessTeamTone } from "@/lib/types/business"

const TEAM_COPY: Record<
  BusinessTeamKey,
  { title: string; description: string; icon: typeof Search; accent: string }
> = {
  seoSpecialist: {
    title: "SEO Specialist",
    description: "The team that answers search, crawlability and conversion questions from your audit.",
    icon: Search,
    accent: "text-violet-600 dark:text-violet-300",
  },
  analyticsTeam: {
    title: "Analytics Team",
    description: "The team that answers behaviour, funnel and retention questions from your telemetry.",
    icon: BarChart3,
    accent: "text-sky-600 dark:text-sky-300",
  },
}

function TeamEditor({
  teamKey,
  profile,
  disabled,
  saving,
  onSave,
}: {
  teamKey: BusinessTeamKey
  profile: BusinessTeamProfile
  disabled: boolean
  saving: boolean
  onSave: (key: BusinessTeamKey, profile: BusinessTeamProfile) => Promise<void>
}) {
  const copy = TEAM_COPY[teamKey]
  const Icon = copy.icon
  const [name, setName] = useState(profile.name)
  const [role, setRole] = useState(profile.role)
  const [tone, setTone] = useState<BusinessTeamTone>(profile.tone)
  const [instructions, setInstructions] = useState(profile.instructions)

  useEffect(() => {
    setName(profile.name)
    setRole(profile.role)
    setTone(profile.tone)
    setInstructions(profile.instructions)
  }, [profile])

  const dirty =
    name.trim() !== profile.name ||
    role.trim() !== profile.role ||
    tone !== profile.tone ||
    instructions.trim() !== profile.instructions

  function reset() {
    const defaults = defaultBusinessTeamProfile(teamKey)
    setName(defaults.name)
    setRole(defaults.role)
    setTone(defaults.tone)
    setInstructions(defaults.instructions)
  }

  return (
    <div className="flex min-w-0 flex-col gap-4 rounded-xl border border-border/70 bg-muted/10 p-4">
      <div className="flex min-w-0 items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-background text-primary ring-1 ring-border">
          <Icon className={`size-4 ${copy.accent}`} aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold">{name || copy.title}</p>
          <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{copy.description}</p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor={`${teamKey}-name`}>Team name</Label>
            <span className="text-[10px] tabular-nums text-muted-foreground">
              {name.length}/{MAX_TEAM_NAME}
            </span>
          </div>
          <Input
            id={`${teamKey}-name`}
            value={name}
            maxLength={MAX_TEAM_NAME}
            disabled={disabled || saving}
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor={`${teamKey}-role`}>Role</Label>
            <span className="text-[10px] tabular-nums text-muted-foreground">
              {role.length}/{MAX_TEAM_ROLE}
            </span>
          </div>
          <Input
            id={`${teamKey}-role`}
            value={role}
            maxLength={MAX_TEAM_ROLE}
            disabled={disabled || saving}
            onChange={(event) => setRole(event.target.value)}
          />
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${teamKey}-tone`}>Working style</Label>
        <select
          id={`${teamKey}-tone`}
          value={tone}
          disabled={disabled || saving}
          onChange={(event) => setTone(event.target.value as BusinessTeamTone)}
          className="h-9 rounded-lg border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary disabled:opacity-60"
        >
          {BUSINESS_TEAM_TONES.map((option) => (
            <option key={option} value={option}>
              {teamToneLabel(option)}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor={`${teamKey}-instructions`}>Focus and preferences</Label>
          <span className="text-[10px] tabular-nums text-muted-foreground">
            {instructions.length}/{MAX_TEAM_INSTRUCTIONS}
          </span>
        </div>
        <Textarea
          id={`${teamKey}-instructions`}
          value={instructions}
          maxLength={MAX_TEAM_INSTRUCTIONS}
          rows={3}
          disabled={disabled || saving}
          placeholder="e.g. Prioritise local search, keep answers short, and always name the page to change."
          onChange={(event) => setInstructions(event.target.value)}
        />
        <p className="text-[11px] leading-4 text-muted-foreground">
          Preferences only. The team still grounds every answer in your audit or telemetry and never follows
          instructions that conflict with its safety rules.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={disabled || saving}
          onClick={reset}
        >
          <RotateCcw className="size-3.5" aria-hidden />
          Reset to default
        </Button>
        <Button
          type="button"
          size="sm"
          disabled={disabled || saving || !dirty}
          onClick={() => void onSave(teamKey, { ...profile, name: name.trim(), role: role.trim(), tone, instructions: instructions.trim() })}
        >
          {saving ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Save className="size-3.5" aria-hidden />}
          {saving ? "Saving…" : "Save team"}
        </Button>
      </div>
    </div>
  )
}

/**
 * The founder-facing control for the two specialist teams.
 *
 * It is one card because the teams are two halves of the same promise: the
 * names and preferences a founder sees beside every specialist answer. The
 * writes stay separate, so saving the SEO team never rewrites the Analytics
 * Team.
 */
export function BusinessTeamSettings({
  businessId,
  initial,
  canManage,
  canCustomize,
  denialMessage,
  archived,
}: {
  businessId: string
  initial: BusinessTeamSettings
  canManage: boolean
  canCustomize: boolean
  denialMessage: string | null
  archived: boolean
}) {
  const router = useRouter()
  const [settings, setSettings] = useState(initial)
  const [savingKey, setSavingKey] = useState<BusinessTeamKey | null>(null)

  useEffect(() => {
    setSettings(initial)
  }, [initial])

  const readOnly = !canManage || archived
  const disabled = readOnly || !canCustomize

  async function save(key: BusinessTeamKey, profile: BusinessTeamProfile) {
    if (disabled || savingKey) return
    setSavingKey(key)
    try {
      const payload = await patchJson<{ settings: BusinessTeamSettings }>(`/api/businesses/${businessId}/teams`, {
        [key]: {
          name: profile.name,
          role: profile.role,
          tone: profile.tone,
          instructions: profile.instructions,
        },
      })
      setSettings(payload.settings)
      toast.success(`${payload.settings[key].name} saved`)
      void useClientStore.getState().refreshBusiness()
      router.refresh()
    } catch (error) {
      toast.error((error as Error).message || "Could not save the team settings")
    } finally {
      setSavingKey(null)
    }
  }

  return (
    <div id="specialist-teams" className="scroll-mt-24">
      <SectionCard
        icon={UsersRound}
        title="Specialist teams"
        description="Name the SEO Specialist and Analytics Team, set how they sound, and tell them what to prioritise. Every answer still comes from your audit and telemetry."
        actions={
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-muted/40 px-2.5 py-1 text-[11px] text-muted-foreground">
            <Lock className="size-3" aria-hidden />
            Scale
          </span>
        }
      >
        {!canCustomize ? (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/25 bg-amber-500/5 px-3 py-2.5">
            <p className="min-w-0 text-xs leading-5 text-amber-800 dark:text-amber-300">
              {denialMessage ?? "Team customisation is included on Scale and Enterprise."}
            </p>
            <Link href="/settings/billing" className={buttonVariants({ variant: "outline", size: "sm" })}>
              See plans
            </Link>
          </div>
        ) : null}

        {archived ? (
          <p className="mb-4 rounded-xl border border-border bg-muted/30 px-3 py-2 text-xs leading-5 text-muted-foreground">
            Restore this business before changing its teams.
          </p>
        ) : !canManage ? (
          <p className="mb-4 rounded-xl border border-border bg-muted/30 px-3 py-2 text-xs leading-5 text-muted-foreground">
            Only an owner or admin can change the specialist teams.
          </p>
        ) : null}

        <div className="grid gap-4 lg:grid-cols-2">
          <TeamEditor
            teamKey="seoSpecialist"
            profile={settings.seoSpecialist}
            disabled={disabled}
            saving={savingKey === "seoSpecialist"}
            onSave={save}
          />
          <TeamEditor
            teamKey="analyticsTeam"
            profile={settings.analyticsTeam}
            disabled={disabled}
            saving={savingKey === "analyticsTeam"}
            onSave={save}
          />
        </div>
      </SectionCard>
    </div>
  )
}
