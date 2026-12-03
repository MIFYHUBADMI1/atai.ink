"use client"

import { useState, type ReactNode } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import {
  Bot,
  Check,
  CheckCircle2,
  ChevronRight,
  Circle,
  Copy,
  Download,
  Loader2,
  Users,
} from "lucide-react"

import { GrowthOptionsDialog } from "@/components/connected-business/growth-options-dialog"
import {
  PromotionStatusChip,
  usePromotionClock,
} from "@/components/connected-business/promotion-banner"
import { SdkSetupCard } from "@/components/connected-business/sdk-setup-card"
import { SetupKeysCard, type ServerCredential } from "@/components/connected-business/setup-keys-card"
import { Chip } from "@/components/connected-business/page-ui"
import { Button, buttonVariants } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { deleteJson, postJson } from "@/lib/client/api"
import type { OnboardingRoadmap, RoadmapStep } from "@/lib/connected-business/onboarding-roadmap"
import type { GrowthPackageOverviewView } from "@/lib/types/growth-packages"
import { cn } from "@/lib/utils"

type SetupPath = "agent" | "manual"

interface GuideResponse {
  markdown: string
  keySecret?: string
  keyPrefix?: string
}

/**
 * The nine-step "Getting started" roadmap.
 *
 * Progress is shown, not hidden: a founder can see how far they have come and
 * what is next. Step 2 opens the analytics setup; step 3 opens the combined
 * SEO and conversion audit; step 4 opens the growth options in place — a
 * selector for search visibility or a wider audience, then the packages for
 * that choice. Completion is
 * re-read from the server after a key is created, a brief is downloaded, an
 * audit finishes, a post is submitted or the founder marks a step done by
 * hand.
 */
export function OnboardingRoadmapView({
  businessId,
  roadmap,
  apiBaseUrl,
  canUnmarkAnalytics,
  growth,
  businessName,
  siteUrl,
  canBuy,
}: {
  businessId: string
  roadmap: OnboardingRoadmap
  /** Public Atai origin, for the manual curl examples. */
  apiBaseUrl: string
  /** True only when step 2 is complete because the founder marked it, not because events exist. */
  canUnmarkAnalytics: boolean
  /** What the founder already owns, so the package dialog opens on content. */
  growth?: GrowthPackageOverviewView | null
  businessName?: string
  siteUrl?: string | null
  canBuy?: boolean
}) {
  const router = useRouter()
  const now = usePromotionClock()
  const [analyticsOpen, setAnalyticsOpen] = useState(false)
  const analyticsCompleted = roadmap.steps.find((step) => step.id === "analytics")?.state === "completed"

  return (
    <div className="flex flex-col gap-6">
      <ol className="flex flex-col gap-3">
        {roadmap.steps.map((step) => (
          <StepRow
            key={step.id}
            step={step}
            businessId={businessId}
            growth={growth}
            businessName={businessName}
            siteUrl={siteUrl}
            canBuy={canBuy}
            now={now}
            onOpenAnalytics={() => setAnalyticsOpen(true)}
          />
        ))}
      </ol>

      <AnalyticsDialog
        businessId={businessId}
        apiBaseUrl={apiBaseUrl}
        open={analyticsOpen}
        onOpenChange={setAnalyticsOpen}
        completed={analyticsCompleted}
        canUnmark={canUnmarkAnalytics}
        onCompleted={() => router.refresh()}
      />
    </div>
  )
}

function StepRow({
  step,
  businessId,
  growth,
  businessName,
  siteUrl,
  canBuy,
  now,
  onOpenAnalytics,
}: {
  step: RoadmapStep
  businessId: string
  growth?: GrowthPackageOverviewView | null
  businessName?: string
  siteUrl?: string | null
  canBuy?: boolean
  /** One clock for the whole roadmap; the chip is the only consumer. */
  now: number
  onOpenAnalytics: () => void
}) {
  const isCompleted = step.state === "completed"
  const isCurrent = step.state === "current"
  const activeGrowthPromotion =
    step.action === "growth"
      ? (growth?.promotions.find((promotion) => promotion.active && promotion.endsAt > now) ?? null)
      : null

  return (
    <li
      className={cn(
        "rounded-2xl border p-4 sm:p-5",
        isCurrent ? "border-primary/40 bg-primary/5" : "border-border/80 bg-card",
      )}
    >
      <div className="flex items-start gap-3">
        <span
          className={cn(
            "mt-0.5 grid size-8 shrink-0 place-items-center rounded-full text-xs font-semibold",
            isCompleted
              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
              : isCurrent
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-muted-foreground",
          )}
          aria-hidden
        >
          {isCompleted ? <CheckCircle2 className="size-4" /> : step.number}
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold tracking-tight">{step.title}</p>
            <StatusChip state={step.state} placeholder={step.placeholder} />
          </div>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">{step.description}</p>

          {activeGrowthPromotion ? (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <PromotionStatusChip promotion={activeGrowthPromotion} now={now} />
              <span className="text-xs text-muted-foreground">
                Your {activeGrowthPromotion.packageName} promotion is live. You can buy it again when it ends.
              </span>
            </div>
          ) : null}

          {step.action === "analytics" ? (
            <Button
              type="button"
              size="sm"
              variant={isCompleted ? "outline" : "default"}
              className="mt-3 w-full sm:w-auto"
              onClick={onOpenAnalytics}
            >
              {isCompleted ? "Review setup" : "Open setup"}
              <ChevronRight className="ml-1 size-4" aria-hidden />
            </Button>
          ) : step.action === "growth" ? (
            // Step 4 is the growth step: the modal always opens, first on the
            // selector, so the founder chooses the kind of growth before seeing
            // the packages. It never sends them to a separate page.
            <GrowthOptionsDialog
              businessId={businessId}
              growth={growth}
              businessName={businessName}
              siteUrl={siteUrl}
              canBuy={canBuy}
              initialOption={
                activeGrowthPromotion
                  ? activeGrowthPromotion.source === "ad_package"
                    ? "audience"
                    : "seo"
                  : null
              }
              triggerLabel={
                activeGrowthPromotion
                  ? "View your promotion"
                  : isCompleted
                    ? "See growth options"
                    : "Choose how to grow"
              }
              triggerVariant={isCompleted ? "outline" : "default"}
              triggerClassName="mt-3 w-full sm:w-auto"
            />
          ) : step.action === "seo" ? (
            <Link
              href={`/business/${businessId}/seo-conversion-audit`}
              className={`${buttonVariants({ size: "sm", variant: isCompleted ? "outline" : "default" })} mt-3 w-full sm:w-auto`}
            >
              {isCompleted ? "Review audit" : "Open audit"}
              <ChevronRight className="ml-1 size-4" aria-hidden />
            </Link>
          ) : null}
        </div>
      </div>
    </li>
  )
}

function StatusChip({ state, placeholder }: { state: RoadmapStep["state"]; placeholder?: boolean }) {
  if (state === "completed") return <Chip tone="success">Completed</Chip>
  if (state === "current") return <Chip tone="primary">Current step</Chip>
  return (
    <Chip tone="muted">
      <Circle className="size-2.5" aria-hidden />
      {placeholder ? "Coming soon" : "Upcoming"}
    </Chip>
  )
}

function AnalyticsDialog({
  businessId,
  apiBaseUrl,
  open,
  onOpenChange,
  completed,
  canUnmark,
  onCompleted,
}: {
  businessId: string
  apiBaseUrl: string
  open: boolean
  onOpenChange: (open: boolean) => void
  completed: boolean
  canUnmark: boolean
  onCompleted: () => void
}) {
  const [path, setPath] = useState<SetupPath>("agent")
  const [busy, setBusy] = useState(false)
  const [server, setServer] = useState<ServerCredential | null>(null)
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function markComplete() {
    setBusy(true)
    setError(null)
    try {
      await postJson(`/api/businesses/${businessId}/onboarding`, { stepId: "analytics" })
      toast.success("Step marked complete.")
      onOpenChange(false)
      onCompleted()
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not mark this step complete. Please try again.")
    } finally {
      setBusy(false)
    }
  }

  async function unmarkComplete() {
    setBusy(true)
    setError(null)
    try {
      await deleteJson(`/api/businesses/${businessId}/onboarding`, { stepId: "analytics" })
      toast.success("Step reopened.")
      onCompleted()
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not reopen this step. Please try again.")
    } finally {
      setBusy(false)
    }
  }

  async function mintServerKey(): Promise<ServerCredential> {
    const data = await postJson<GuideResponse>(`/api/businesses/${businessId}/integration-guide`)
    if (!data.keySecret) throw new Error("The server key was not returned. Please try again.")
    const credential = { secret: data.keySecret, markdown: data.markdown }
    setServer(credential)
    onCompleted()
    return credential
  }

  async function generateServerKey(): Promise<ServerCredential | null> {
    setGenerating(true)
    setError(null)
    try {
      const credential = await mintServerKey()
      toast.success("Server key created — copy it now, it is shown once.")
      return credential
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not create the server key. Please try again.")
      return null
    } finally {
      setGenerating(false)
    }
  }

  async function downloadBrief() {
    setGenerating(true)
    setError(null)
    try {
      const credential = server ?? (await mintServerKey())
      const blob = new Blob([credential.markdown], { type: "text/markdown" })
      const url = URL.createObjectURL(blob)
      const link = document.createElement("a")
      link.href = url
      link.download = "atai-sdk-brief.md"
      link.click()
      URL.revokeObjectURL(url)
      toast.success("Brief downloaded — hand it to your coding agent or follow it yourself.")
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not build the brief. Please try again.")
    } finally {
      setGenerating(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100vw-1rem)] max-w-[calc(100vw-1rem)] gap-0 overflow-hidden p-0 sm:max-w-3xl">
        <div className="flex max-h-[92svh] flex-col">
          <div className="min-w-0 flex-1 overflow-y-auto p-4 sm:p-6">
            <DialogHeader className="pr-8">
              <DialogTitle className="text-lg sm:text-xl">Onboard Atai Analytics</DialogTitle>
              <DialogDescription>
                Install the browser snippet and send the events Atai needs to advise you. Use your AI coding agent or
                do it yourself — both end in the same place.
              </DialogDescription>
            </DialogHeader>

            <div className="mt-4 flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <p className="text-sm font-medium">How do you want to finish this?</p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2" role="tablist" aria-label="Setup path">
                  <PathButton
                    active={path === "agent"}
                    icon={<Bot className="size-4" aria-hidden />}
                    title="With your AI agent"
                    hint="Hand the brief to your coding agent"
                    onClick={() => setPath("agent")}
                  />
                  <PathButton
                    active={path === "manual"}
                    icon={<Users className="size-4" aria-hidden />}
                    title="Manually or with your team"
                    hint="Follow the steps yourself, no agent"
                    onClick={() => setPath("manual")}
                  />
                </div>
              </div>

              {path === "agent" ? (
                <div className="flex flex-col gap-3">
                  <SdkSetupCard generating={generating} onDownload={downloadBrief} />
                  <Callout title="What to do next">
                    Download the brief, hand it to your coding agent, and say <em>“follow this brief”</em>. The agent
                    installs the SDK, adds the browser snippet and sends the events. When it reports the health check
                    succeeded, generate the two keys below and add them to the finished app.
                  </Callout>
                </div>
              ) : (
                <ManualAnalyticsGuide
                  apiBaseUrl={apiBaseUrl}
                  generating={generating}
                  onDownload={downloadBrief}
                />
              )}

              <SetupKeysCard
                businessId={businessId}
                credential={server}
                generatingServer={generating}
                onGenerateServer={generateServerKey}
                onChanged={onCompleted}
              />

              {error ? <p className="text-sm text-destructive">{error}</p> : null}
            </div>
          </div>

          <DialogFooter className="mx-0 mb-0">
            {completed ? (
              canUnmark ? (
                <Button loading={busy}
                  type="button"
                  variant="outline"
                  onClick={unmarkComplete}
                  disabled={busy}
                  className="w-full sm:w-auto"
                >
                  {busy ? <Loader2 className="mr-2 size-4 animate-spin" aria-hidden /> : null}
                  Mark as not complete
                </Button>
              ) : (
                <Button type="button" disabled className="w-full sm:w-auto">
                  <Check className="mr-2 size-4" aria-hidden />
                  Step complete
                </Button>
              )
            ) : (
              <Button loading={busy} type="button" onClick={markComplete} disabled={busy} className="w-full sm:w-auto">
                {busy ? <Loader2 className="mr-2 size-4 animate-spin" aria-hidden /> : null}
                {busy ? "Marking…" : "Mark step complete"}
              </Button>
            )}
            <DialogClose render={<Button type="button" variant="outline" className="w-full sm:w-auto" />}>
              Close
            </DialogClose>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function PathButton({
  active,
  icon,
  title,
  hint,
  onClick,
}: {
  active: boolean
  icon: ReactNode
  title: string
  hint: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cn(
        "flex min-w-0 items-start gap-3 rounded-xl border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active
          ? "border-primary/50 bg-primary/5 ring-1 ring-primary/20"
          : "border-border bg-card hover:bg-accent/60",
      )}
    >
      <span
        className={cn(
          "grid size-8 shrink-0 place-items-center rounded-lg",
          active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
        )}
        aria-hidden
      >
        {icon}
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-medium">{title}</span>
        <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">{hint}</span>
      </span>
    </button>
  )
}

function ManualAnalyticsGuide({
  apiBaseUrl,
  generating,
  onDownload,
}: {
  apiBaseUrl: string
  generating: boolean
  onDownload: () => void
}) {
  const origin = apiBaseUrl.replace(/\/+$/, "")
  const browserSnippet = `<script>
  window.ataiAnalytics = window.ataiAnalytics || { q: [] };
  ["track", "event", "conversion", "identify", "pageview", "flush", "optOut", "optIn"].forEach(function (m) {
    window.ataiAnalytics[m] = window.ataiAnalytics[m] || function () {
      window.ataiAnalytics.q.push([m, arguments]);
    };
  });
</script>
<script defer src="${origin}/atai-analytics.js" data-atai-key="<your publishable key>"></script>`

  const clientCode = `// lib/atai.ts — lazy, so a build without the key does not crash
import { Atai } from "@atai-group/sdk"

export const atai = Atai.fromEnv()

// later, once at boot or in a deploy health check
const health = await atai.health.check()
console.log(health.status, health.identity.projectId, health.key.status)`

  const conversionCode = `// after login
window.ataiAnalytics.identify(user.id)

// on the server, at the conversion
await atai.analytics.track({
  events: [{ name: "signup", kind: "conversion", userId: user.id, visitorId: visitorIdFromCookie }],
})`

  const curl = `curl -s ${origin}/api/runtime/v1 \\\n  -H "Authorization: Bearer $ATAI_API_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '{"capability":"analytics","operation":"track","input":{"events":[{"name":"signup","kind":"conversion","userId":"user-42","visitorId":"visitor-123","eventId":"evt-1"}]}}'`

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4">
      <div className="flex flex-col gap-3 rounded-xl border border-primary/20 bg-primary/5 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm font-medium">Download the brief and follow it for detailed help.</p>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">
            It names every file, command and field. The short version is below if you would rather do it yourself.
          </p>
        </div>
        <Button loading={generating} type="button" variant="outline" onClick={onDownload} disabled={generating} className="shrink-0">
          {generating ? (
            <Loader2 className="mr-2 size-4 animate-spin" aria-hidden />
          ) : (
            <Download className="mr-2 size-4" aria-hidden />
          )}
          Download the brief
        </Button>
      </div>

      <div className="min-w-0">
        <p className="text-sm font-semibold">Do it yourself, or hand it to your team</p>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          Nothing here needs an AI agent. Step 1 alone starts recording visits; the rest is optional.
        </p>
      </div>

      <ManualStep index={1} title="Add the browser snippet">
        <p className="text-sm leading-6 text-muted-foreground">
          Generate the publishable key in <strong>After your agent or team finishes</strong> below. Put the queue
          bootstrap first, then the deferred script, in the <code>&lt;head&gt;</code> of every page — one layout or
          template file is usually enough. The bootstrap keeps an early conversion from being dropped before the script loads. This records page
          views, route changes, clicks, time on page and where visitors came from.
        </p>
        <CopyLine text={browserSnippet} />
        <p className="mt-2 text-xs leading-5 text-muted-foreground">
          You can render <code>data-atai-key</code> from <code>NEXT_PUBLIC_ATAI_PUBLISHABLE_KEY</code> instead of
          pasting the key. The publishable key is the only credential that belongs in a page.
        </p>
      </ManualStep>

      <ManualStep index={2} title="Send conversions from your server (optional)">
        <p className="text-sm leading-6 text-muted-foreground">
          Conversions such as signup or purchase need a server call. Generate the runtime key in{" "}
          <strong>After your agent or team finishes</strong> below, save it as <code>ATAI_API_KEY</code> in your
          production secret manager, install the SDK, and create the client lazily — never at module load, or a build
          without the key will crash.
        </p>
        <CopyLine text="npm install @atai-group/sdk@^1.1.1" />
        <CopyLine text={clientCode} />
        <CopyLine text={curl} />
        <p className="mt-2 text-xs leading-5 text-muted-foreground">
          Keep the runtime key on the server only — never in the browser. The plain HTTP example works without the
          SDK. Send both <code>userId</code> and <code>visitorId</code> so a conversion joins the page views that led
          to it, and reuse <code>eventId</code> when you retry.
        </p>
      </ManualStep>

      <ManualStep index={3} title="Link the browser to the signed-in user">
        <p className="text-sm leading-6 text-muted-foreground">
          The snippet stores an anonymous visitor id. After login, call <code>identify</code> so later browser events
          carry your user id too.
        </p>
        <CopyLine text={conversionCode} />
      </ManualStep>

      <ManualStep index={4} title="Check it arrived, then mark it done">
        <p className="text-sm leading-6 text-muted-foreground">
          Open your site and click around. Visits appear on Growth within a minute. When you can see them — or when
          your team confirms the change is live — press <strong>Mark step complete</strong> below. If someone else owns
          the site, send them this page and the two values below; they can finish it without an Atai account.
        </p>
      </ManualStep>
    </div>
  )
}

function ManualStep({ index, title, children }: { index: number; title: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 gap-3 border-t border-border/70 pt-4 first:border-t-0 first:pt-0">
      <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-muted text-xs font-semibold">
        {index}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{title}</p>
        <div className="mt-1 flex flex-col gap-2">{children}</div>
      </div>
    </div>
  )
}

function CopyLine({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
      toast.success("Copied.")
    } catch {
      toast.error("Could not copy — select the text and copy it manually.")
    }
  }

  return (
    <div className="relative min-w-0">
      <pre className="min-w-0 overflow-x-auto rounded-lg border border-border bg-background p-3 pr-12 text-xs">
        <code className="break-all whitespace-pre-wrap">{text}</code>
      </pre>
      <Button
        type="button"
        size="xs"
        variant="outline"
        onClick={copy}
        className="absolute right-2 top-2"
        aria-label="Copy"
      >
        {copied ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
      </Button>
    </div>
  )
}

function Callout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-primary/20 bg-primary/5 p-4">
      <p className="text-sm font-medium">{title}</p>
      <p className="mt-1 text-sm leading-6 text-muted-foreground">{children}</p>
    </div>
  )
}
