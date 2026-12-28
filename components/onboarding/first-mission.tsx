"use client"

import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { BrandMark } from "@/components/brand-logo"
import { Button } from "@/components/ui/button"
import { ChoiceGrid } from "@/components/onboarding/choice-grid"
import { OnboardingPlanStep } from "@/components/onboarding/plan-step"
import { OnboardingPathStep } from "@/components/onboarding/path-step"
import { OnboardingThemePicker } from "@/components/onboarding/theme-picker"
import { LandingComposer } from "@/components/landing/composer"
import {
  loadComposerPrefs,
  saveComposerPrefs,
  type ComposerAttachment,
  type ComposerStorageKeys,
} from "@/lib/start/composer-prefs"
import { useProjects, useSession } from "@/lib/client/api"
import { useOnboardingVideoEmbedUrl } from "@/lib/client/onboarding-video"
import { VideoEmbed } from "@/components/video-embed"
import { peekPendingStart, restorePendingStart, resendVerificationEmail, savePendingStart } from "@/lib/auth/client-intent"
import { recordOnboardingDismissed, saveOnboardingProfile } from "@/lib/onboarding/activate"
import { applyCheckoutReturn } from "@/lib/billing/checkout-return-client"
import { ONBOARDING_COPY } from "@/lib/onboarding/copy"
import type { OnboardingPlanCheck } from "@/lib/onboarding/plan"
import {
  ONBOARDING_INTENTS,
  ONBOARDING_PACE,
  ONBOARDING_PATHS,
  ONBOARDING_REVENUE_TARGETS,
  ONBOARDING_ROLES,
  ONBOARDING_SOURCES,
  ONBOARDING_USER_TARGETS,
  labelFor,
  type OnboardingPathId,
} from "@/lib/onboarding/profile"
import {
  FIRST_MISSION_DRAFT_KEY,
  composeFounderContext,
  composeVision,
  destinationForPath,
  followUpPrompt,
  missionBeatList,
  missionProgress,
  parseFirstMissionDraft,
  pathWithoutMissionParam,
  resolveFirstMissionSurface,
  signalForMode,
  sourceForMode,
  type MissionBeat,
} from "@/lib/onboarding/state"
import {
  detectStartMode,
  extractGithubRepo,
  extractWebsiteUrl,
  promptForStart,
  type StartMode,
} from "@/lib/start/detect-input"

const ONBOARDING_COMPOSER_KEYS: ComposerStorageKeys = {
  prefs: "atai:onboarding-composer",
  contents: "atai:onboarding-composer-file-contents",
}

const BEAT_TITLE: Record<MissionBeat, { heading: string; description: string }> = {
  theme: {
    heading: "Make Atai feel like yours",
    description: "Pick a theme for your workspace. You can change it anytime in Settings → Appearance.",
  },
  path: {
    heading: "How do you want to use Atai?",
    description: "Pick your starting point. The other two stay open from your dashboard.",
  },
  vision: { heading: ONBOARDING_COPY.visionHeading, description: ONBOARDING_COPY.visionDescription },
  tour: {
    heading: "Take the quick tour",
    description: "A short walkthrough of how Atai turns your starting point into a running business.",
  },
  context: { heading: "", description: "" },
  source: {
    heading: "How did you find Atai?",
    description: "Helps us know where founders actually come from — one tap.",
  },
  role: {
    heading: "What best describes you?",
    description: "So Atai can talk to you like a teammate, not a generic chatbot.",
  },
  win: {
    heading: "What does winning look like?",
    description: "Pick the outcome you want Atai pointed at. You can change this later.",
  },
  users: {
    heading: "Who are you trying to reach?",
    description: "A scale, not a forecast. Nearest answer is fine.",
  },
  pace: {
    heading: "How hard are you going?",
    description: "This sets the pace of the plan — not a commitment.",
  },
  intent: {
    heading: "What should Atai help with?",
    description: "Builder only, or product and business together.",
  },
  plan: {
    heading: "Choose your plan",
    description: "Pick a plan to continue. You can change it later in billing.",
  },
  verify: {
    heading: ONBOARDING_COPY.verifyHeading,
    description: ONBOARDING_COPY.verifyDescription,
  },
}

export function FirstMission() {
  return (
    <Suspense fallback={null}>
      <FirstMissionInner />
    </Suspense>
  )
}

function FirstMissionInner() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const { session, refresh } = useSession()
  const { projects, hasLoaded: projectsLoaded } = useProjects()
  const videoEmbed = useOnboardingVideoEmbedUrl()
  const [vision, setVision] = useState("")
  const [visionUrl, setVisionUrl] = useState<string | undefined>(undefined)
  const [mode, setMode] = useState<StartMode>("idea")
  const [modeTouched, setModeTouched] = useState(false)
  const [followUp, setFollowUp] = useState("")
  const [beat, setBeat] = useState<MissionBeat>("theme")
  const [path, setPath] = useState<OnboardingPathId | "">("")
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [source, setSource] = useState("")
  const [role, setRole] = useState("")
  const [building, setBuilding] = useState<"url" | "idea" | "">("")
  const [revenueTarget, setRevenueTarget] = useState("")
  const [targetUsers, setTargetUsers] = useState("")
  const [effortScale, setEffortScale] = useState<number | null>(null)
  const [hoursPerDay, setHoursPerDay] = useState("")
  const [intent, setIntent] = useState("")
  const [selectedPlanId, setSelectedPlanId] = useState("")
  const [confirmedPlanId, setConfirmedPlanId] = useState<string | null>(null)
  const [planCheck, setPlanCheck] = useState<OnboardingPlanCheck>({ requiresCheckout: false, ready: false })
  const [checkoutReady, setCheckoutReady] = useState(() => !searchParams.get("subscription_id"))
  const checkoutSynced = useRef(false)
  const [closed, setClosed] = useState(false)
  const [attachments, setAttachments] = useState<ComposerAttachment[]>([])
  const [projectTitle, setProjectTitle] = useState("")
  const [draftHydrated, setDraftHydrated] = useState(false)
  const hydrated = useRef(false)
  const advanceTimer = useRef<number | null>(null)

  const handlePlanCheck = useCallback((check: OnboardingPlanCheck) => {
    setPlanCheck((current) =>
      current.ready === check.ready &&
      current.requiresCheckout === check.requiresCheckout &&
      current.confirmedPlanId === check.confirmedPlanId
        ? current
        : check,
    )
    if (check.confirmedPlanId) setConfirmedPlanId(check.confirmedPlanId)
    else if (check.requiresCheckout) setConfirmedPlanId(null)
  }, [])

  useEffect(() => {
    if (beat !== "plan") setPlanCheck({ requiresCheckout: false, ready: false })
  }, [beat])

  const pending = typeof window === "undefined" ? null : peekPendingStart()
  // The server resolves "has a plan" from the published catalog, live
  // subscriptions and legacy work. Never infer it from a plan id here.
  const hasPlan = session?.planRequired === false
  const surface = resolveFirstMissionSurface({
    isReady: Boolean(session) && projectsLoaded,
    projectCount: projects.length,
    completedAt: session?.user.onboarding?.completedAt,
    dismissedAt: session?.user.onboarding?.dismissedAt,
    hasPendingStart: Boolean(pending?.prompt && pending.href),
    forceMission: !closed && searchParams.get("mission") === "1",
    hasPlan,
  })

  useEffect(() => {
    if (surface !== "redirect-pending") return
    void restorePendingStart().then((restored) => {
      router.replace(restored?.href || "/start")
    })
  }, [surface, router])

  useEffect(() => {
    if (surface !== "mission" || !session || hydrated.current) return
    hydrated.current = true
    const existing = session.user.onboarding
    const pendingStart = peekPendingStart()
    let draft: ReturnType<typeof parseFirstMissionDraft> = null
    try {
      draft = parseFirstMissionDraft(sessionStorage.getItem(`${FIRST_MISSION_DRAFT_KEY}:${session.user.id}`))
      if (draft?.vision) setVision(draft.vision)
      if (!draft?.vision && pendingStart?.prompt) setVision(pendingStart.prompt)
      if (draft?.followUp) setFollowUp(draft.followUp)
      if (draft?.url) setVisionUrl(draft.url)
      if (draft?.mode) {
        setMode(draft.mode)
        // Restore the touched flag too: without it a composer that was locked
        // to website/github drifts back to "idea" after a reload, and the
        // pending start is saved in the wrong mode (no crawl, no sourceUrl).
        if (draft?.modeTouched) setModeTouched(true)
      } else if (pendingStart?.mode) {
        setMode(pendingStart.mode)
        setModeTouched(true)
        if (pendingStart.url) setVisionUrl(pendingStart.url)
      }
      if (draft?.beat) setBeat(draft.beat === "vision" && draft.flowVersion !== 2 ? "theme" : draft.beat)
      if (draft?.path) setPath(draft.path)
      if (draft?.source) setSource(draft.source)
      if (draft?.role) setRole(draft.role)
      if (draft?.building) setBuilding(draft.building)
      if (draft?.revenueTarget) setRevenueTarget(draft.revenueTarget)
      if (draft?.targetUsers) setTargetUsers(draft.targetUsers)
      if (typeof draft?.effortScale === "number") setEffortScale(draft.effortScale)
      if (draft?.hoursPerDay) setHoursPerDay(draft.hoursPerDay)
      if (draft?.intent) setIntent(draft.intent)
      if (draft?.selectedPlanId) setSelectedPlanId(draft.selectedPlanId)
    } catch {
      /* ignore */
    }
    if (existing?.source) setSource((current) => current || existing.source || "")
    if (existing?.role) setRole((current) => current || existing.role || "")
    if (existing?.signalType) setBuilding((current) => current || existing.signalType || "")
    if (existing?.revenueTarget) setRevenueTarget((current) => current || existing.revenueTarget || "")
    if (existing?.targetUsers) setTargetUsers((current) => current || existing.targetUsers || "")
    if (existing?.effortScale) setEffortScale((current) => current ?? existing.effortScale ?? null)
    if (existing?.hoursPerDay) setHoursPerDay((current) => current || existing.hoursPerDay || "")
    if (existing?.intent) setIntent((current) => current || existing.intent || "")
    if (existing?.selectedPlanId) {
      setSelectedPlanId((current) => current || existing.selectedPlanId || "")
    }
    if (existing?.path) {
      const restoredPath = ONBOARDING_PATHS.find((option) => option.id === existing.path)
      if (restoredPath) setPath((current) => current || restoredPath.id)
    }
    if (existing?.businessDescription) setVision((current) => current || existing.businessDescription || "")
    try {
      const composerPrefs = loadComposerPrefs(ONBOARDING_COMPOSER_KEYS)
      const restoredPrompt = draft?.vision?.trim()
        ? draft.vision
        : existing?.businessDescription?.trim()
          ? existing.businessDescription
          : composerPrefs.prompt
      if (draft || existing?.businessDescription) {
        saveComposerPrefs(
          {
            ...composerPrefs,
            prompt: restoredPrompt,
            mode: draft?.mode ?? composerPrefs.mode,
          },
          ONBOARDING_COMPOSER_KEYS,
        )
      }
    } catch {
      /* ignore */
    }
    setDraftHydrated(true)
  }, [surface, session])

  const detected = useMemo(() => detectStartMode(vision), [vision])
  const effectiveMode = modeTouched ? mode : (detected ?? mode)
  useEffect(() => {
    // The verify beat waits for the explicit Resend button. Auto-sending here
    // would spend the 3-minute cooldown and the 24-hour budget just by walking
    // back and forth through the mission.
    if (beat !== "verify") return
    if (session?.user.emailVerified) setBeat("plan")
  }, [beat, session?.user.emailVerified])

  const includeVerify = Boolean(session && !session.user.emailVerified) || beat === "verify"
  const includeVideo = Boolean(videoEmbed) || beat === "tour"
  const beats = missionBeatList(true, includeVerify, includeVideo)
  const progress = missionProgress(beat, true, includeVerify, includeVideo)

  useEffect(() => {
    if (surface !== "mission" || !session) return
    try {
      sessionStorage.setItem(
        `${FIRST_MISSION_DRAFT_KEY}:${session.user.id}`,
        JSON.stringify({
          vision,
          visionUrl,
          followUp,
          mode: effectiveMode,
          modeTouched,
          beat,
          path,
          source,
          role,
          building,
          revenueTarget,
          targetUsers,
          effortScale,
          hoursPerDay,
          intent,
          selectedPlanId,
          flowVersion: 2,
        }),
      )
    } catch {
      /* ignore */
    }
  }, [
    vision,
    visionUrl,
    followUp,
    effectiveMode,
    modeTouched,
    beat,
    path,
    source,
    role,
    building,
    revenueTarget,
    targetUsers,
    effortScale,
    hoursPerDay,
    intent,
    selectedPlanId,
    surface,
    session,
  ])

  useEffect(() => {
    const subscriptionId = searchParams.get("subscription_id")
    if (!subscriptionId || checkoutSynced.current) return
    checkoutSynced.current = true
    let cancelled = false
    setCheckoutReady(false)
    void (async () => {
      try {
        const result = await applyCheckoutReturn(searchParams)
        if (cancelled) return
        if (result.planId) {
          setSelectedPlanId(result.planId)
          try {
            const key = `${FIRST_MISSION_DRAFT_KEY}:${session?.user.id ?? "pending"}`
            const draft = parseFirstMissionDraft(sessionStorage.getItem(key)) ?? {}
            sessionStorage.setItem(
              key,
              JSON.stringify({ ...draft, selectedPlanId: result.planId, beat: "plan" }),
            )
          } catch {
            /* the plan step still reads the live catalog */
          }
        }
        await refresh()
      } catch {
        /* A failed sync is not fatal: the plan step re-reads the catalog. */
      } finally {
        if (!cancelled) {
          setCheckoutReady(true)
          const next = new URLSearchParams(searchParams.toString())
          for (const key of ["subscription_id", "status", "payment_id", "customer_id", "product_id"]) {
            next.delete(key)
          }
          const query = next.toString()
          router.replace(`/dashboard${query ? `?${query}` : ""}`, { scroll: false })
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [searchParams, router, refresh, session?.user.id])

  useEffect(() => {
    return () => {
      if (advanceTimer.current) window.clearTimeout(advanceTimer.current)
    }
  }, [])

  if (closed || surface !== "mission") return null

  if (!checkoutReady) {
    return (
      <div
        data-onboarding-mission
        className="fixed inset-0 z-50 flex h-dvh flex-col items-center justify-center gap-4 bg-background px-6 text-center text-foreground"
      >
        <BrandMark />
        <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
          Confirming your plan
        </p>
        <h1 className="text-2xl font-black tracking-tight">Almost there.</h1>
        <p className="max-w-sm text-sm leading-6 text-muted-foreground">
          We are confirming your checkout and bringing you back to onboarding. This can take a moment.
        </p>
      </div>
    )
  }

  const firstName = session?.user.name?.trim().split(/\s+/)[0]
  const profilePayload = {
    source: source || undefined,
    role: role || undefined,
    signalType: (building || signalForMode(effectiveMode)) as "url" | "idea",
    businessDescription: vision.trim() || undefined,
    businessGoal: vision.trim() || undefined,
    revenueTarget: revenueTarget || undefined,
    targetUsers: targetUsers || undefined,
    effortScale: effortScale ?? undefined,
    hoursPerDay: hoursPerDay || undefined,
    intent: intent || undefined,
    selectedPlanId: confirmedPlanId ?? undefined,
    path: path || undefined,
  }

  function persistQuiet(extra?: Record<string, unknown>) {
    void saveOnboardingProfile({ ...profilePayload, ...extra }).catch(() => {})
  }

  function go(next: MissionBeat, extra?: Record<string, unknown>) {
    setError(null)
    setBeat(next)
    persistQuiet(extra)
  }

  function advanceTo(next: MissionBeat, extra?: Record<string, unknown>) {
    if (advanceTimer.current) window.clearTimeout(advanceTimer.current)
    persistQuiet(extra)
    const reduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
    advanceTimer.current = window.setTimeout(() => {
      setError(null)
      setBeat(next)
    }, reduced ? 0 : 140)
  }

  function previousBeat() {
    const list = missionBeatList(true, includeVerify, includeVideo)
    const index = list.indexOf(beat)
    if (index <= 0) {
      setBeat("theme")
      return
    }
    setBeat(list[index - 1] ?? "theme")
  }

  function dropMissionFromUrl() {
    const next = pathWithoutMissionParam(pathname || "/dashboard", searchParams.toString())
    const current = `${pathname || "/dashboard"}${searchParams.toString() ? `?${searchParams.toString()}` : ""}`
    if (next !== current) router.replace(next, { scroll: false })
  }

  async function skip() {
    if (!confirmedPlanId || confirmedPlanId !== selectedPlanId) {
      setError("Choose a plan before leaving onboarding.")
      return
    }
    setBusy(true)
    setError(null)
    setClosed(true)
    dropMissionFromUrl()
    try {
      await saveOnboardingProfile(profilePayload)
      await recordOnboardingDismissed()
      await refresh()
    } catch {
      setClosed(false)
      setError(ONBOARDING_COPY.skipError)
      setBusy(false)
    }
  }

  /** The beat that follows the vision step when no tour video is queued. */
  function postVisionBeat(): MissionBeat {
    return "context"
  }

  async function continueFromPlan() {
    if (!confirmedPlanId || confirmedPlanId !== selectedPlanId) return
    setBusy(true)
    setError(null)
    try {
      await saveOnboardingProfile(profilePayload)
      // `/api/me` owns the plan gate now, so refresh before the next surface
      // reads it. Otherwise a just-chosen free plan looks planless for a beat.
      await refresh()
      const index = beats.indexOf("plan")
      const next = beats[index + 1]
      if (next) go(next)
    } catch {
      setError(ONBOARDING_COPY.skipError)
    } finally {
      setBusy(false)
    }
  }

  async function finish() {
    if (!confirmedPlanId || confirmedPlanId !== selectedPlanId) {
      setError("Choose a plan before starting.")
      setBeat("plan")
      return
    }
    if (!intent) {
      setError("Choose what Atai should help with.")
      return
    }
    setBusy(true)
    setError(null)
    try {
      await saveOnboardingProfile(profilePayload)
      await refresh()
      goToCreate()
    } catch {
      setError(ONBOARDING_COPY.skipError)
      setBusy(false)
    }
  }

  function persistStartIntent() {
    const pace =
      ONBOARDING_PACE.find((item) => item.hoursPerDay === hoursPerDay) ??
      ONBOARDING_PACE.find((item) => item.effortScale === effortScale)
    const founderContext = composeFounderContext({
      role: role ? labelFor(ONBOARDING_ROLES, role) : undefined,
      revenueTarget: revenueTarget ? labelFor(ONBOARDING_REVENUE_TARGETS, revenueTarget) : undefined,
      targetUsers: targetUsers ? labelFor(ONBOARDING_USER_TARGETS, targetUsers) : undefined,
      pace: pace ? `${pace.label} (${pace.hint})` : hoursPerDay || undefined,
      intent: intent ? labelFor(ONBOARDING_INTENTS, intent) : undefined,
    })
    const composed = composeVision(
      promptForStart(effectiveMode, vision),
      [followUp, founderContext].filter(Boolean).join("\n\n"),
    )
    if (!composed.trim()) return
    // Capture the source link from the composer draft itself (not the composed
    // prose, which also contains follow-up notes and founder context that can
    // pollute URL extraction). This is what guarantees website/github starts
    // carry a clean url into buildCreatePayload.
    const startMode: StartMode = effectiveMode === "url" ? "website" : effectiveMode
    const sourceUrl =
      startMode === "github"
        ? visionUrl ?? extractGithubRepo(vision) ?? undefined
        : startMode === "website"
          ? visionUrl ?? extractWebsiteUrl(vision) ?? undefined
          : undefined
    const pendingFiles = attachments
      .filter((file): file is ComposerAttachment & { content: string } => Boolean(file.content))
      .map(({ name, content, size }) => ({ name, content, size }))
    savePendingStart({
      prompt: composed,
      title: projectTitle.trim() || undefined,
      href: "/start",
      source: source || sourceForMode(effectiveMode, "dashboard"),
      signalType: building || signalForMode(effectiveMode),
      mode: effectiveMode,
      pipelineMode: "heavy",
      ...(sourceUrl ? { url: sourceUrl } : {}),
      files: pendingFiles.length ? pendingFiles : undefined,
    })
  }

  /**
   * The starting point decides the rest of the journey, so it is asked before
   * anything is written or built. "Build" continues onboarding; the other two
   * hand the founder to the flow that already exists for them.
   */
  function choosePath(next: OnboardingPathId) {
    setPath(next)
    persistQuiet({ path: next })
    const destination = destinationForPath(next)
    if (!destination) {
      go("vision")
      return
    }
    router.push(destination)
  }

  function goToCreate() {
    persistStartIntent()
    router.push("/start")
  }

  async function prepareCheckout() {
    await saveOnboardingProfile({ ...profilePayload, selectedPlanId: selectedPlanId || undefined })
  }

  const title = beat === "context" ? followUpPrompt(effectiveMode) : BEAT_TITLE[beat].heading
  const description = beat === "context" ? "One line is enough. Skip if you already said it." : BEAT_TITLE[beat].description
  const showContinue =
    beat === "theme" || beat === "context" || hasBeatValue(beat, { source, role, revenueTarget, targetUsers, effortScale, intent })
  const planSelectionConfirmed = Boolean(confirmedPlanId && confirmedPlanId === selectedPlanId)

  return (
    <div
      data-onboarding-mission
      className="onboarding-shell fixed inset-0 z-50 flex h-dvh flex-col overflow-hidden bg-background text-foreground"
    >
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border/60 px-4 py-2.5 sm:px-6">
        <BrandMark />
        <div className="flex min-w-0 items-center gap-2">
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
            Step {progress.step} of {progress.total}
          </p>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => void skip()}
            disabled={busy || !planSelectionConfirmed}
            className="text-muted-foreground"
            aria-label="Close onboarding"
            title={confirmedPlanId ? undefined : "Choose a plan to continue"}
          >
            Close
          </Button>
        </div>
      </div>
      <div className="h-0.5 shrink-0 bg-border/70" aria-hidden>
        <div
          className="h-full bg-indigo-500 transition-[width] duration-300 ease-out motion-reduce:transition-none"
          style={{ width: `${progress.percent}%` }}
        />
      </div>

      <div className="mx-auto flex min-h-0 w-full max-w-2xl flex-1 flex-col overflow-y-auto px-4 py-4 sm:px-6">
        <div className="flex min-h-full w-full flex-col justify-center gap-4 sm:gap-5">
        {firstName && beat === "theme" ? <p className="text-sm text-muted-foreground">Welcome, {firstName}.</p> : null}

        {beat === "theme" ? (
          <BeatShell title={title} description={description}>
            <OnboardingThemePicker />
            <p className="text-xs leading-5 text-muted-foreground">
              The preview updates as you choose. You can change it anytime in Settings → Appearance.
            </p>
          </BeatShell>
        ) : null}

        {beat === "path" ? (
          <BeatShell title={title} description={description}>
            <OnboardingPathStep value={path} onChoose={choosePath} disabled={busy} />
          </BeatShell>
        ) : null}

        {beat === "vision" ? (
          <>
            <div>
              <h1 className="text-balance text-2xl font-black tracking-tight sm:text-3xl">{title}</h1>
              <p className="mt-2 max-w-xl text-pretty text-sm leading-6 text-muted-foreground">{description}</p>
            </div>
            <div className="flex min-h-0 flex-col gap-3">
              {draftHydrated ? (
                <LandingComposer
                  showIntro={false}
                  showModes
                  surface="onboarding"
                  storageKeys={ONBOARDING_COMPOSER_KEYS}
                  onDraftChange={(draft) => {
                    setVision(draft.prompt)
                    setVisionUrl(draft.url)
                    setProjectTitle(draft.title)
                    setAttachments(draft.files)
                    setMode(draft.mode)
                    setModeTouched(true)
                  }}
                  onDraftSubmit={(draft) => {
                    setVision(draft.prompt)
                    setVisionUrl(draft.url)
                    setProjectTitle(draft.title)
                    setAttachments(draft.files)
                    setMode(draft.mode)
                    setModeTouched(true)
                    if (!building) setBuilding(signalForMode(draft.mode))
                    persistQuiet({
                      signalType: signalForMode(draft.mode),
                      businessDescription: draft.prompt.trim(),
                      businessGoal: draft.prompt.trim(),
                    })
                    go(includeVideo ? "tour" : "context")
                  }}
                  autoDetectMode
                  submitLabel="Continue"
                  className="border-0 bg-transparent px-0 shadow-none"
                />
              ) : (
                <div className="h-40 rounded-[1.35rem] border border-border bg-card/60" aria-hidden />
              )}
            </div>
          </>
        ) : null}

        {beat === "tour" ? (
          <BeatShell title={title} description={description}>
            {videoEmbed ? (
              <VideoEmbed title="Getting Started with Atai" src={videoEmbed} />
            ) : (
              <p className="rounded-2xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
                The tour video isn&apos;t available right now — you can keep going.
              </p>
            )}
          </BeatShell>
        ) : null}

        {beat === "context" ? (
          <div className="flex flex-col gap-4">
            <div>
              <p className="text-sm font-medium text-indigo-600 dark:text-indigo-300">{ONBOARDING_COPY.gotIt}</p>
              <h1 className="mt-1 text-2xl font-black tracking-tight sm:text-3xl">{title}</h1>
              <p className="mt-2 truncate text-sm text-muted-foreground">{vision.trim()}</p>
            </div>
            <textarea
              value={followUp}
              autoFocus
              onChange={(event) => setFollowUp(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault()
                  go("source")
                }
              }}
              placeholder={ONBOARDING_COPY.audiencePlaceholder}
              rows={2}
              className="w-full resize-none rounded-2xl border border-border bg-card px-4 py-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/20"
            />
          </div>
        ) : null}

        {beat === "source" ? (
          <BeatShell title={title} description={description}>
            <ChoiceGrid
              layout="cards"
              value={source}
              options={ONBOARDING_SOURCES}
              onChange={(id) => {
                setSource(id)
                advanceTo("role", { source: id })
              }}
            />
          </BeatShell>
        ) : null}

        {beat === "role" ? (
          <BeatShell title={title} description={description}>
            <ChoiceGrid
              layout="cards"
              value={role}
              options={ONBOARDING_ROLES}
              onChange={(id) => {
                setRole(id)
                advanceTo("win", { role: id })
              }}
            />
          </BeatShell>
        ) : null}

        {beat === "win" ? (
          <BeatShell title={title} description={description}>
            <ChoiceGrid
              layout="cards"
              value={revenueTarget}
              options={ONBOARDING_REVENUE_TARGETS}
              onChange={(id) => {
                setRevenueTarget(id)
                advanceTo("users", { revenueTarget: id })
              }}
            />
          </BeatShell>
        ) : null}

        {beat === "users" ? (
          <BeatShell title={title} description={description}>
            <ChoiceGrid
              layout="cards"
              value={targetUsers}
              options={ONBOARDING_USER_TARGETS}
              onChange={(id) => {
                setTargetUsers(id)
                advanceTo("pace", { targetUsers: id })
              }}
            />
          </BeatShell>
        ) : null}

        {beat === "pace" ? (
          <BeatShell title={title} description={description}>
            <ChoiceGrid
              layout="cards"
              value={ONBOARDING_PACE.find((item) => item.effortScale === effortScale)?.id}
              options={ONBOARDING_PACE}
              onChange={(id) => {
                const pace = ONBOARDING_PACE.find((item) => item.id === id)
                if (!pace) return
                setEffortScale(pace.effortScale)
                setHoursPerDay(pace.hoursPerDay)
                advanceTo("intent", { effortScale: pace.effortScale, hoursPerDay: pace.hoursPerDay })
              }}
            />
          </BeatShell>
        ) : null}

        {beat === "intent" ? (
          <BeatShell title={title} description={description}>
            <ChoiceGrid
              layout="cards"
              value={intent}
              options={ONBOARDING_INTENTS}
              onChange={(id) => {
                setIntent(id)
                persistQuiet({ intent: id })
              }}
            />
          </BeatShell>
        ) : null}

        {beat === "verify" ? (
          <VerifyEmailBeat
            email={session?.user.email ?? ""}
            verified={Boolean(session?.user.emailVerified)}
            busy={busy}
            onResend={async () => {
              setBusy(true)
              setError(null)
              try {
                const result = await resendVerificationEmail()
                if (result && typeof result === "object" && "alreadyVerified" in result) {
                  await refresh()
                  return
                }
              } catch (err) {
                setError(err instanceof Error ? err.message : "Couldn't send the verification email.")
              } finally {
                setBusy(false)
              }
            }}
            onChecked={async () => {
              setBusy(true)
              setError(null)
              try {
                await refresh()
              } finally {
                setBusy(false)
              }
            }}
          />
        ) : null}

        {beat === "plan" ? (
          <OnboardingPlanStep
            selectedPlanId={selectedPlanId}
            onSelect={setSelectedPlanId}
            onBeforeCheckout={() => prepareCheckout()}
            onPlanCheckChange={handlePlanCheck}
          />
        ) : null}

        {error ? <p className="text-sm text-destructive" role="alert">{error}</p> : null}
        </div>
      </div>

      <footer className="shrink-0 border-t border-border/60 px-4 py-3 sm:px-6">
        <div className="mx-auto flex w-full max-w-2xl items-center justify-between gap-3">
          <div className="flex items-center gap-1">
            {beat !== "theme" ? (
              <Button variant="ghost" onClick={previousBeat} disabled={busy} className="text-muted-foreground">
                Back
              </Button>
            ) : null}
            <Button
              variant="ghost"
              onClick={() => void skip()}
              disabled={busy || !planSelectionConfirmed}
              className="text-muted-foreground"
              title={planSelectionConfirmed ? undefined : "Choose a plan to continue"}
            >
              {planSelectionConfirmed ? ONBOARDING_COPY.secondaryCta : "Choose a plan to continue"}
            </Button>
          </div>
          {beat === "context" ? (
            <Button onClick={() => go("source")} disabled={busy}>Continue</Button>
          ) : null}
          {beat === "tour" ? (
            <Button onClick={() => go(postVisionBeat())} disabled={busy}>Continue</Button>
          ) : null}
          {beat === "verify" ? (
            <Button
              onClick={() => go("plan")}
              disabled={busy || !session?.user.emailVerified}
            >
              Continue
            </Button>
          ) : null}
          {beat !== "vision" && beat !== "context" && beat !== "plan" && beat !== "intent" && showContinue ? (
            <Button
              onClick={() => {
                const list = beats
                const index = list.indexOf(beat)
                const next = list[index + 1]
                if (next) go(next)
              }}
              disabled={busy}
            >
              Continue
            </Button>
          ) : null}
          {beat === "plan" ? (
            <Button
              onClick={() => void continueFromPlan()}
              disabled={busy || !planCheck.ready || planCheck.requiresCheckout || !planSelectionConfirmed}
            >
              {!planCheck.ready
                ? "Loading plans…"
                : planCheck.requiresCheckout
                  ? "Complete checkout above"
                  : "Continue"}
            </Button>
          ) : null}
          {beat === "intent" ? (
            <Button
              onClick={() => void finish()}
              disabled={busy || !planSelectionConfirmed || !intent}
            >
              Start building
            </Button>
          ) : null}
        </div>
      </footer>
    </div>
  )
}


function VerifyEmailBeat({
  email,
  verified,
  busy,
  onResend,
  onChecked,
}: {
  email: string
  verified: boolean
  busy: boolean
  onResend: () => void | Promise<void>
  onChecked: () => void | Promise<void>
}) {
  return (
    <BeatShell title={ONBOARDING_COPY.verifyHeading} description={ONBOARDING_COPY.verifyDescription}>
      <div className="rounded-2xl border border-border bg-card px-4 py-3 text-sm leading-6">
        <p>We sent a verification link to <span className="font-medium">{email}</span>.</p>
        <ol className="mt-3 list-decimal space-y-1 pl-5 text-muted-foreground">
          <li>Open that email on this device or another.</li>
          <li>Click the confirmation link.</li>
          <li>Come back here and tap I&apos;ve verified.</li>
        </ol>
        <p className="mt-3 text-xs text-muted-foreground">{ONBOARDING_COPY.verifySpam}</p>
        {verified ? <p className="mt-3 text-sm text-emerald-600 dark:text-emerald-400">Email verified. Continue to keep going.</p> : null}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => void onResend()} disabled={busy}>{ONBOARDING_COPY.verifyResend}</Button>
        <Button variant="ghost" onClick={() => void onChecked()} disabled={busy}>{ONBOARDING_COPY.verifyDone}</Button>
      </div>
    </BeatShell>
  )
}

function BeatShell({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <div className="flex min-h-0 flex-col gap-3 sm:gap-4">
      <div className="shrink-0">
        <h1 className="text-balance text-xl font-black tracking-tight sm:text-2xl">{title}</h1>
        <p className="mt-1 max-w-xl text-pretty text-sm leading-5 text-muted-foreground">{description}</p>
      </div>
      {children}
    </div>
  )
}

function hasBeatValue(
  beat: MissionBeat,
  values: {
    source: string
    role: string
    revenueTarget: string
    targetUsers: string
    effortScale: number | null
    intent: string
  },
) {
  if (beat === "source") return Boolean(values.source)
  if (beat === "role") return Boolean(values.role)
  if (beat === "win") return Boolean(values.revenueTarget)
  if (beat === "users") return Boolean(values.targetUsers)
  if (beat === "pace") return Boolean(values.effortScale)
  if (beat === "intent") return Boolean(values.intent)
  return false
}
