"use client"

import { useState, type ReactNode } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import useSWR from "swr"
import { jsonFetcher, patchJson } from "@/lib/client/api"
import type { CampaignSubjectContext } from "@/lib/marketing/ads/business-context"
import {
  AD_ACTIVITY_STATUS_LABELS,
  AD_ESTIMATE_DISCLAIMER,
  AD_PERFORMANCE_SOURCE_LABELS,
  AD_REQUEST_PRIORITY_LABELS,
  AD_REQUEST_STATUS_LABELS,
} from "@/lib/marketing/ads/request-shared"
import { AD_ACTIVITY_STATUSES, AD_PERFORMANCE_SOURCES, AD_REQUEST_PRIORITIES, AD_REQUEST_STATUSES } from "@/lib/types/ads"

type AdminPayload = {
  request: {
    id: string
    status: keyof typeof AD_REQUEST_STATUS_LABELS
    priority?: keyof typeof AD_REQUEST_PRIORITY_LABELS
    business: Record<string, unknown>
    promote: Record<string, unknown>
    audience: Record<string, unknown>
    preferences: Record<string, unknown>
    assets: { url: string; label: string; kind: string }[]
    creation: Record<string, unknown>
    confirmations?: Record<string, unknown>
    proposal?: { version: number; title: string; creditsPrice: number }
    payment?: { status: string; creditsCharged: number }
  }
  dossier: {
    founder: { name: string; email: string }
    subject: { surface: "business" | "project"; businessId: string | null; label: string; url: string }
    businessContext: CampaignSubjectContext | null
    redaction: { exclusions: string[]; note: string }
    project: Record<string, unknown>
    application: { valueProposition: string; marketingPlan: string }
    founderStrategy: Record<string, unknown> | null
    generatedAds: { id: string; title: string }[]
  }
  dossierError?: string | null
  events: { id: string; actor: string; action: string; detail?: string; visibility?: string; createdAt: number }[]
  activities: { id: string; title: string; status: string; channel: string; publicationUrl: string }[]
  performance: { id: string; metric: string; value: number; source: string; reportedAt: number }[]
  packages: { id: string; name: string; creditsPrice: number; durationDays: number; estimatedImpressionsMin: number; estimatedImpressionsMax: number; channels: string[] }[]
}

export default function AdminAdsDetailPage() {
  const params = useParams<{ id: string }>()
  const id = params.id
  const key = `/api/admin/ads/${encodeURIComponent(id)}`
  const { data, error, isLoading, mutate } = useSWR<AdminPayload>(key, jsonFetcher)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState("")
  const [message, setMessage] = useState("")
  const [info, setInfo] = useState("")
  const [err, setErr] = useState<string | null>(null)
  const [proposal, setProposal] = useState({
    title: "",
    description: "",
    creditsPrice: 1500,
    duration: "7 days",
    estimatedImpressionsMin: 3000,
    estimatedImpressionsMax: 10000,
    platforms: "Instagram, Facebook",
    packageId: "",
  })
  const [activityTitle, setActivityTitle] = useState("")
  const [metric, setMetric] = useState({ metric: "impressions", value: 0, source: "manual" as const, note: "" })

  async function act(body: Record<string, unknown>) {
    setBusy(true)
    setErr(null)
    try {
      const next = await patchJson<AdminPayload>(key, body)
      await mutate(next, { revalidate: false })
    } catch (e) {
      setErr(e instanceof Error ? e.message : "That didn't go through.")
    } finally {
      setBusy(false)
    }
  }

  if (isLoading) return <p className="p-6 text-sm text-muted-foreground">Loading request…</p>
  if (error || !data) {
    const detail = (error as { meta?: { detail?: string } } | null)?.meta?.detail
    return (
      <div className="p-6 text-sm text-destructive">
        <p>Could not load this campaign.</p>
        {detail ? <p className="mt-2 break-all text-xs text-muted-foreground">Technical detail: {detail}</p> : null}
      </div>
    )
  }

  const { request, dossier, events, activities, performance, packages } = data
  const objective = (request.preferences as { objective?: string } | undefined)?.objective?.trim()
  const campaignTitle = objective || `Promotion for ${dossier.subject.label || "this business"}`

  function applyPackage(packageId: string) {
    const pkg = packages.find((p) => p.id === packageId)
    if (!pkg) return
    setProposal((current) => ({
      ...current,
      packageId,
      title: pkg.name,
      creditsPrice: pkg.creditsPrice,
      duration: `${pkg.durationDays} days`,
      estimatedImpressionsMin: pkg.estimatedImpressionsMin,
      estimatedImpressionsMax: pkg.estimatedImpressionsMax,
      platforms: pkg.channels.join(", "),
      description: current.description || pkg.name,
    }))
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <Link href="/admin/ads" className="text-sm text-muted-foreground hover:text-foreground">
        ← Inbox
      </Link>
      <header className="mt-3 mb-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-border bg-muted/40 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
            {dossier.subject.surface === "business" ? "Business workspace" : "Project workspace"}
          </span>
          <span className="rounded-full border border-border bg-muted/40 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
            {dossier.subject.surface === "business" ? "Business context" : "Project context"}
          </span>
        </div>
        <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
          Campaign request
        </p>
        <h2 className="mt-1 break-words text-2xl font-semibold tracking-tight">{campaignTitle}</h2>
        <p className="text-sm text-muted-foreground">
          {dossier.subject.label ? <>{dossier.subject.label} · </> : null}
          {AD_REQUEST_STATUS_LABELS[request.status]} · {dossier.founder.name} ({dossier.founder.email})
        </p>
        {dossier.subject.url ? (
          <a href={dossier.subject.url} className="text-sm text-primary hover:underline" target="_blank" rel="noopener noreferrer">
            {dossier.subject.url}
          </a>
        ) : null}
      </header>

      {dossier.businessContext === null && dossier.subject.surface === "business" ? (
        <p className="mb-4 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-300">
          Business context could not be loaded for this request. The submission and request history below are still
          available.
          {data.dossierError ? (
            <span className="mt-1 block break-all font-mono text-[11px] text-amber-700/80 dark:text-amber-300/80">
              {data.dossierError}
            </span>
          ) : null}
        </p>
      ) : null}

      {err ? <p className="mb-4 text-sm text-destructive">{err}</p> : null}

      <div className="mb-6 flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={() => act({ action: "assign" })} className="rounded-lg border border-border px-3 py-1.5 text-sm">
          Assign to me
        </button>
        <select
          disabled={busy}
          defaultValue={request.priority ?? "normal"}
          onChange={(e) => act({ action: "priority", priority: e.target.value })}
          className="rounded-lg border border-border bg-background px-2 py-1.5 text-sm"
        >
          {AD_REQUEST_PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {AD_REQUEST_PRIORITY_LABELS[p]}
            </option>
          ))}
        </select>
        <select
          disabled={busy}
          value={request.status}
          onChange={(e) => act({ action: "status", status: e.target.value })}
          className="rounded-lg border border-border bg-background px-2 py-1.5 text-sm"
        >
          {AD_REQUEST_STATUSES.map((status) => (
            <option key={status} value={status}>
              {AD_REQUEST_STATUS_LABELS[status]}
            </option>
          ))}
        </select>
        <a href={`/api/admin/ads/${id}/export?format=json`} className="rounded-lg border border-border px-3 py-1.5 text-sm">
          Download JSON
        </a>
        <a href={`/api/admin/ads/${id}/export?format=html`} className="rounded-lg border border-border px-3 py-1.5 text-sm">
          Download brief (HTML/PDF print)
        </a>
        {request.payment?.status === "paid" ? (
          <button type="button" disabled={busy} onClick={() => act({ action: "refund", reason: "Campaign could not be delivered." })} className="rounded-lg border border-border px-3 py-1.5 text-sm">
            Refund credits
          </button>
        ) : null}
      </div>

      <div className="grid gap-6">
        <SubmissionSection request={request} />
        <section className="rounded-2xl border border-border bg-card p-4">
          <h3 className="font-semibold">Application intelligence</h3>
          <p className="mt-1 text-xs italic text-muted-foreground">Saved project data — not verified facts. Secrets are never included.</p>
          <p className="mt-3 text-sm whitespace-pre-wrap">{dossier.application.valueProposition || "No value proposition on file."}</p>
          <p className="mt-3 max-h-48 overflow-auto whitespace-pre-wrap text-xs text-muted-foreground">{dossier.application.marketingPlan.slice(0, 2000)}</p>
          {dossier.generatedAds.length > 0 ? (
            <ul className="mt-3 text-sm">
              {dossier.generatedAds.map((ad) => (
                <li key={ad.id}>{ad.title}</li>
              ))}
            </ul>
          ) : null}
        </section>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <BusinessProfileSection context={dossier.businessContext} />
        <AnalyticsSection context={dossier.businessContext} />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <SeoSection context={dossier.businessContext} />
        <GrowthSection context={dossier.businessContext} />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <CampaignHistorySection context={dossier.businessContext} />
        <TeamSection context={dossier.businessContext} />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <OtherProjectsSection context={dossier.businessContext} />
        <RedactionNote redaction={dossier.redaction} />
      </div>

      <section className="mt-6 rounded-2xl border border-border bg-card p-4">
        <h3 className="font-semibold">Quotation builder</h3>
        <p className="mt-1 text-xs italic text-muted-foreground">{AD_ESTIMATE_DISCLAIMER}</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <select
            value={proposal.packageId}
            onChange={(e) => applyPackage(e.target.value)}
            className="rounded-lg border border-border bg-background px-3 py-2 text-sm sm:col-span-2"
          >
            <option value="">Custom quotation</option>
            {packages.map((pkg) => (
              <option key={pkg.id} value={pkg.id}>
                {pkg.name} · {pkg.creditsPrice} credits
              </option>
            ))}
          </select>
          <input value={proposal.title} onChange={(e) => setProposal({ ...proposal, title: e.target.value })} placeholder="Title" className="rounded-lg border border-border bg-background px-3 py-2 text-sm" />
          <input type="number" value={proposal.creditsPrice} onChange={(e) => setProposal({ ...proposal, creditsPrice: Number(e.target.value) })} className="rounded-lg border border-border bg-background px-3 py-2 text-sm" />
          <textarea value={proposal.description} onChange={(e) => setProposal({ ...proposal, description: e.target.value })} placeholder="Description" className="rounded-lg border border-border bg-background px-3 py-2 text-sm sm:col-span-2" />
          <input type="number" value={proposal.estimatedImpressionsMin} onChange={(e) => setProposal({ ...proposal, estimatedImpressionsMin: Number(e.target.value) })} className="rounded-lg border border-border bg-background px-3 py-2 text-sm" />
          <input type="number" value={proposal.estimatedImpressionsMax} onChange={(e) => setProposal({ ...proposal, estimatedImpressionsMax: Number(e.target.value) })} className="rounded-lg border border-border bg-background px-3 py-2 text-sm" />
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            act({
              action: "proposal",
              draft: {
                ...proposal,
                platforms: proposal.platforms.split(",").map((s) => s.trim()).filter(Boolean),
                estimateNote: AD_ESTIMATE_DISCLAIMER,
              },
            })
          }
          className="mt-3 rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground"
        >
          Send quotation
        </button>
      </section>

      <section className="mt-6 grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-border bg-card p-4">
          <h3 className="font-semibold">Messages</h3>
          <textarea value={message} onChange={(e) => setMessage(e.target.value)} className="mt-2 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" rows={3} placeholder="Visible to the founder" />
          <button type="button" disabled={busy || !message.trim()} onClick={() => { void act({ action: "message", body: message.trim() }); setMessage("") }} className="mt-2 rounded-lg border border-border px-3 py-1.5 text-sm">
            Send to founder
          </button>
          <textarea value={info} onChange={(e) => setInfo(e.target.value)} className="mt-4 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" rows={3} placeholder="Ask for more information" />
          <button type="button" disabled={busy || !info.trim()} onClick={() => { void act({ action: "request_info", body: info.trim() }); setInfo("") }} className="mt-2 rounded-lg border border-border px-3 py-1.5 text-sm">
            Request more information
          </button>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} className="mt-4 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" rows={3} placeholder="Internal note (hidden from founder)" />
          <button type="button" disabled={busy || !note.trim()} onClick={() => { void act({ action: "internal_note", body: note.trim() }); setNote("") }} className="mt-2 rounded-lg border border-border px-3 py-1.5 text-sm">
            Save internal note
          </button>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4">
          <h3 className="font-semibold">Manual execution</h3>
          <div className="mt-2 flex gap-2">
            <input value={activityTitle} onChange={(e) => setActivityTitle(e.target.value)} placeholder="Activity title" className="flex-1 rounded-lg border border-border bg-background px-3 py-2 text-sm" />
            <button type="button" disabled={busy || !activityTitle.trim()} onClick={() => { void act({ action: "add_activity", title: activityTitle.trim() }); setActivityTitle("") }} className="rounded-lg border border-border px-3 py-1.5 text-sm">
              Add
            </button>
          </div>
          <ul className="mt-3 space-y-2 text-sm">
            {activities.map((activity) => (
              <li key={activity.id} className="rounded-lg border border-border p-2">
                <p className="font-medium">{activity.title}</p>
                <select
                  value={activity.status}
                  onChange={(e) => act({ action: "update_activity", activityId: activity.id, status: e.target.value })}
                  className="mt-1 rounded border border-border bg-background px-2 py-1 text-xs"
                >
                  {AD_ACTIVITY_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {AD_ACTIVITY_STATUS_LABELS[status]}
                    </option>
                  ))}
                </select>
                {activity.publicationUrl ? <p className="mt-1 break-all text-xs">{activity.publicationUrl}</p> : null}
              </li>
            ))}
          </ul>
          <div className="mt-4 grid gap-2">
            <input value={metric.metric} onChange={(e) => setMetric({ ...metric, metric: e.target.value })} className="rounded-lg border border-border bg-background px-3 py-2 text-sm" />
            <input type="number" value={metric.value} onChange={(e) => setMetric({ ...metric, value: Number(e.target.value) })} className="rounded-lg border border-border bg-background px-3 py-2 text-sm" />
            <select value={metric.source} onChange={(e) => setMetric({ ...metric, source: e.target.value as typeof metric.source })} className="rounded-lg border border-border bg-background px-3 py-2 text-sm">
              {AD_PERFORMANCE_SOURCES.map((source) => (
                <option key={source} value={source}>
                  {AD_PERFORMANCE_SOURCE_LABELS[source]}
                </option>
              ))}
            </select>
            <button type="button" disabled={busy} onClick={() => act({ action: "add_performance", ...metric })} className="rounded-lg border border-border px-3 py-1.5 text-sm">
              Record result
            </button>
          </div>
        </div>
      </section>

      <ol className="mt-6 space-y-2">
        {events.map((event) => (
          <li key={event.id} className="rounded-xl border border-border bg-card px-4 py-3 text-sm">
            <p className="text-xs text-muted-foreground">
              {event.actor} · {event.visibility ?? "founder"} · {new Date(event.createdAt).toLocaleString()}
            </p>
            <p className="mt-1">{event.detail || event.action}</p>
          </li>
        ))}
      </ol>
    </div>
  )
}

type SubmissionBusiness = {
  name?: string
  liveUrl?: string
  description?: string
  industry?: string
  targetAudience?: string
  mainProduct?: string
  location?: string
  contact?: string
  socialLinks?: string[]
  pricingInfo?: string
  stage?: string
}

type SubmissionPromote = { goals?: string[]; pitch?: string; context?: string }

type SubmissionAudience = {
  who?: string
  ageRange?: string
  countries?: string
  regions?: string
  interests?: string
  customerType?: string
  problems?: string
  profile?: string
}

type SubmissionPreferences = {
  objective?: string
  channels?: string[]
  duration?: string
  startDate?: string
  frequency?: string
  contentFormat?: string
  brandVoice?: string
  callToAction?: string
  budgetNote?: string
  instructions?: string
}

type SubmissionCreation = { mode?: string; vision?: string }

type SubmissionConfirmations = {
  urlCorrect?: boolean
  infoAccurate?: boolean
  assetsAuthorized?: boolean
  manualExecutionUnderstood?: boolean
  noGuarantees?: boolean
  noAutoApproval?: boolean
}

function Panel({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-card p-4">
      <h3 className="font-semibold">{title}</h3>
      {description ? <p className="mt-1 text-xs italic text-muted-foreground">{description}</p> : null}
      <div className="mt-3 space-y-4 text-sm">{children}</div>
    </section>
  )
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-xl border border-border bg-background p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-lg font-semibold tabular-nums">{value}</p>
    </div>
  )
}

function Field({ label, value, link }: { label: string; value?: string; link?: boolean }) {
  if (!value) return null
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="break-words">
        {link ? (
          <a href={value} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
            {value}
          </a>
        ) : (
          value
        )}
      </dd>
    </div>
  )
}

function GroupTitle({ children }: { children: ReactNode }) {
  return <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{children}</h4>
}

function SubmissionSection({ request }: { request: AdminPayload["request"] }) {
  const b = (request.business ?? {}) as SubmissionBusiness
  const p = (request.promote ?? {}) as SubmissionPromote
  const a = (request.audience ?? {}) as SubmissionAudience
  const prefs = (request.preferences ?? {}) as SubmissionPreferences
  const c = (request.creation ?? {}) as SubmissionCreation
  const assets = request.assets ?? []
  const conf = (request.confirmations ?? {}) as SubmissionConfirmations
  const confirmations: Array<[string, boolean | undefined]> = [
    ["Live URL is correct", conf.urlCorrect],
    ["Information is accurate", conf.infoAccurate],
    ["Assets are authorised", conf.assetsAuthorized],
    ["Manual execution understood", conf.manualExecutionUnderstood],
    ["No guarantees understood", conf.noGuarantees],
    ["No auto-approval understood", conf.noAutoApproval],
  ]

  return (
    <Panel title="Founder submission" description="What the founder told us — not verified facts.">
      <div>
        <GroupTitle>Business</GroupTitle>
        <dl className="mt-2 grid gap-2 sm:grid-cols-2">
          <Field label="Name" value={b.name} />
          <Field label="Live URL" value={b.liveUrl} link />
          <Field label="Industry" value={b.industry} />
          <Field label="Stage" value={b.stage} />
          <Field label="Target audience" value={b.targetAudience} />
          <Field label="Main product" value={b.mainProduct} />
          <Field label="Location" value={b.location} />
          <Field label="Contact" value={b.contact} />
          <Field label="Pricing" value={b.pricingInfo} />
          <Field label="Social links" value={(b.socialLinks ?? []).join(", ")} />
        </dl>
        {b.description ? <p className="mt-2 whitespace-pre-wrap">{b.description}</p> : null}
      </div>

      <div>
        <GroupTitle>Goals &amp; pitch</GroupTitle>
        {p.goals?.length ? (
          <p className="mt-1">
            <span className="text-muted-foreground">Goals:</span> {p.goals.join(", ")}
          </p>
        ) : null}
        {p.pitch ? <p className="mt-1 whitespace-pre-wrap">{p.pitch}</p> : null}
        {p.context ? <p className="mt-1 whitespace-pre-wrap text-muted-foreground">{p.context}</p> : null}
        {!p.goals?.length && !p.pitch && !p.context ? <Empty>No goals or pitch recorded.</Empty> : null}
      </div>

      <div>
        <GroupTitle>Audience</GroupTitle>
        <dl className="mt-2 grid gap-2 sm:grid-cols-2">
          <Field label="Who" value={a.who} />
          <Field label="Age range" value={a.ageRange} />
          <Field label="Countries" value={a.countries} />
          <Field label="Regions" value={a.regions} />
          <Field label="Interests" value={a.interests} />
          <Field label="Customer type" value={a.customerType} />
          <Field label="Problems" value={a.problems} />
          <Field label="Profile" value={a.profile} />
        </dl>
      </div>

      <div>
        <GroupTitle>Preferences</GroupTitle>
        <dl className="mt-2 grid gap-2 sm:grid-cols-2">
          <Field label="Objective" value={prefs.objective} />
          <Field label="Channels" value={(prefs.channels ?? []).join(", ")} />
          <Field label="Duration" value={prefs.duration} />
          <Field label="Start date" value={prefs.startDate} />
          <Field label="Frequency" value={prefs.frequency} />
          <Field label="Content format" value={prefs.contentFormat} />
          <Field label="Brand voice" value={prefs.brandVoice} />
          <Field label="Call to action" value={prefs.callToAction} />
          <Field label="Budget note" value={prefs.budgetNote} />
          <Field label="Instructions" value={prefs.instructions} />
        </dl>
      </div>

      <div>
        <GroupTitle>Assets</GroupTitle>
        {assets.length === 0 ? (
          <Empty>No assets attached.</Empty>
        ) : (
          <ul className="mt-2 space-y-1">
            {assets.map((asset) => (
              <li key={`${asset.kind}:${asset.url}`} className="min-w-0">
                <span className="font-medium">{asset.label || asset.kind}</span>{" "}
                <a
                  href={asset.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="break-all text-primary hover:underline"
                >
                  {asset.url}
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <GroupTitle>Creation</GroupTitle>
        <p className="mt-1">
          <span className="text-muted-foreground">Mode:</span> {c.mode || "—"}
        </p>
        {c.vision ? <p className="mt-1 whitespace-pre-wrap">{c.vision}</p> : null}
      </div>

      <div>
        <GroupTitle>Confirmations</GroupTitle>
        <ul className="mt-2 space-y-1">
          {confirmations.map(([label, ok]) => (
            <li key={label} className={ok ? "text-foreground" : "text-muted-foreground"}>
              <span aria-hidden>{ok ? "✓" : "✗"}</span> {label}
            </li>
          ))}
        </ul>
      </div>
    </Panel>
  )
}

function BusinessProfileSection({ context }: { context: CampaignSubjectContext | null }) {
  const profile = context?.profile
  const assessment = profile?.assessment
  return (
    <Panel title="Business profile" description="Read from the connected business and its first assessment.">
      {context?.business ? (
        <p className="text-xs text-muted-foreground">
          {context.business.name} · {context.business.status} · connected{" "}
          {new Date(context.business.createdAt).toLocaleDateString()}
        </p>
      ) : null}
      {!profile ? (
        <Empty>No business profile on file.</Empty>
      ) : (
        <>
          <div>
            <GroupTitle>Profile</GroupTitle>
            <p className="mt-1 font-medium">{profile.displayName}</p>
            {profile.description ? <p className="mt-1 whitespace-pre-wrap">{profile.description}</p> : null}
            {profile.targetCustomers ? (
              <p className="mt-1">
                <span className="text-muted-foreground">Target customers:</span> {profile.targetCustomers}
              </p>
            ) : null}
            {profile.objectives.length ? (
              <p className="mt-1">
                <span className="text-muted-foreground">Objectives:</span> {profile.objectives.join(", ")}
              </p>
            ) : null}
          </div>

          <div>
            <GroupTitle>Website read</GroupTitle>
            {!profile.website ? (
              <Empty>No website read on file.</Empty>
            ) : (
              <>
                <p className="mt-1">
                  <span className="text-muted-foreground">Address:</span>{" "}
                  <a
                    href={profile.website.finalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="break-all text-primary hover:underline"
                  >
                    {profile.website.finalUrl || "—"}
                  </a>
                </p>
                {profile.website.redirectedFrom ? (
                  <p className="mt-1">
                    <span className="text-muted-foreground">Redirected from:</span>{" "}
                    {profile.website.redirectedFrom}
                  </p>
                ) : null}
                <p className="mt-1 text-xs text-muted-foreground">
                  {profile.website.pagesRead} pages · {profile.website.charsRead.toLocaleString()} characters read
                </p>
                {profile.website.pages.length ? (
                  <ul className="mt-2 space-y-2">
                    {profile.website.pages.map((page) => (
                      <li key={page.url} className="min-w-0 rounded-lg border border-border p-2">
                        <p className="break-all text-xs font-medium">{page.url}</p>
                        {page.title ? <p className="text-xs text-muted-foreground">{page.title}</p> : null}
                        {page.excerpt ? (
                          <p className="mt-1 whitespace-pre-wrap text-xs text-muted-foreground">{page.excerpt}</p>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </>
            )}
          </div>

          <div>
            <GroupTitle>Assessment</GroupTitle>
            {!assessment ? (
              <Empty>No assessment on file.</Empty>
            ) : (
              <>
                {assessment.understanding ? (
                  <p className="mt-1 whitespace-pre-wrap">{assessment.understanding}</p>
                ) : null}
                {assessment.currentPosition ? (
                  <p className="mt-1 whitespace-pre-wrap text-muted-foreground">{assessment.currentPosition}</p>
                ) : null}
                <FindingList title="Strengths" items={assessment.strengths} />
                <FindingList title="Challenges" items={assessment.challenges} />
                <FindingList title="Growth opportunities" items={assessment.growthOpportunities} />
                <FindingList title="Technical opportunities" items={assessment.technicalOpportunities} />
                <FindingList title="Marketing opportunities" items={assessment.marketingOpportunities} />
                {assessment.priorities.length ? (
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Priorities
                    </p>
                    <ul className="mt-1 space-y-1">
                      {assessment.priorities.map((priority) => (
                        <li key={priority.title}>
                          <span className="font-medium">{priority.title}</span> — {priority.whyItMatters}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {assessment.actionPlan.length ? (
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Action plan
                    </p>
                    {assessment.actionPlan.map((group) => (
                      <div key={group.horizon} className="mt-1">
                        <p className="text-xs italic text-muted-foreground">{group.horizon}</p>
                        <ul className="list-disc pl-5">
                          {group.items.map((item) => (
                            <li key={item}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                ) : null}
                {assessment.openQuestions.length ? (
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Open questions
                    </p>
                    <ul className="mt-1 list-disc pl-5">
                      {assessment.openQuestions.map((question) => (
                        <li key={question}>{question}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </>
            )}
          </div>
        </>
      )}
    </Panel>
  )
}

function FindingList({ title, items }: { title: string; items: Array<{ title: string; detail: string }> }) {
  if (items.length === 0) return null
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</p>
      <ul className="mt-1 space-y-1">
        {items.map((item, index) => (
          <li key={`${item.title}:${index}`}>
            <span className="font-medium">{item.title}</span> — {item.detail}
          </li>
        ))}
      </ul>
    </div>
  )
}

function AnalyticsSection({ context }: { context: CampaignSubjectContext | null }) {
  const analytics = context?.analytics
  return (
    <Panel
      title="Analytics"
      description="Aggregates from the analytics Atai recorded — never individual visitor rows."
    >
      {!analytics ? (
        <Empty>No analytics recorded for this site.</Empty>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <Stat label="Sessions" value={analytics.sessions.toLocaleString()} />
            <Stat label="Visitors" value={analytics.visitors.toLocaleString()} />
            <Stat label="Page views" value={analytics.pageViews.toLocaleString()} />
            <Stat label="Bounce rate" value={`${Math.round(analytics.bounceRate * 100)}%`} />
            <Stat
              label="Median session"
              value={analytics.medianSessionMs !== null ? `${Math.round(analytics.medianSessionMs / 1000)}s` : "—"}
            />
            <Stat label="Window" value={`${analytics.windowDays}d`} />
          </div>
          {analytics.sampled ? (
            <p className="text-xs italic text-muted-foreground">
              Sampled: the window held more events than the read cap, so numbers are a floor.
            </p>
          ) : null}
          <RankedList title="Top pages" rows={analytics.topPages.map((page) => ({ label: page.path, value: page.views }))} />
          <RankedList
            title="Entry pages"
            rows={analytics.entryPages.map((page) => ({ label: page.path, value: page.sessions }))}
          />
          <RankedList
            title="Exit pages"
            rows={analytics.exitPages.map((page) => ({ label: page.path, value: page.sessions }))}
          />
          <RankedList
            title="Channels"
            rows={analytics.channels.map((channel) => ({ label: channel.channel, value: channel.sessions }))}
          />
          <RankedList
            title="Campaigns"
            rows={analytics.campaigns.map((campaign) => ({
              label: campaign.campaign || campaign.channel,
              value: campaign.sessions,
            }))}
          />
          <RankedList
            title="Conversions"
            rows={analytics.conversions.map((conversion) => ({ label: conversion.name, value: conversion.count }))}
          />
          {analytics.revenue.totalMinor !== null ? (
            <p>
              <span className="text-muted-foreground">Revenue:</span>{" "}
              {(analytics.revenue.totalMinor / 100).toFixed(2)} {analytics.revenue.currency ?? ""}
            </p>
          ) : null}
          {analytics.signals.length ? (
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Signals</p>
              <ul className="mt-1 list-disc pl-5">
                {analytics.signals.map((signal) => (
                  <li key={signal}>{signal}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </>
      )}
    </Panel>
  )
}

function RankedList({ title, rows }: { title: string; rows: Array<{ label: string; value: number }> }) {
  if (rows.length === 0) return null
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</p>
      <ul className="mt-1 space-y-1">
        {rows.map((row, index) => (
          <li key={`${title}:${row.label}:${index}`} className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 break-all">{row.label}</span>
            <span className="tabular-nums text-muted-foreground">{row.value.toLocaleString()}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function SeoSection({ context }: { context: CampaignSubjectContext | null }) {
  const seo = context?.seo
  return (
    <Panel title="SEO" description="The latest stored audit — a crawl and a grounded report, not a ranking.">
      {!seo ? (
        <Empty>No SEO audit on file.</Empty>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat label="Pass" value={seo.score.pass} />
            <Stat label="Fail" value={seo.score.fail} />
            <Stat label="Not observed" value={seo.score.notObserved} />
            <Stat label="Pages crawled" value={seo.pagesCrawled} />
          </div>
          {seo.completedAt ? (
            <p className="text-xs text-muted-foreground">Completed {new Date(seo.completedAt).toLocaleString()}</p>
          ) : null}
          {seo.findings.length ? (
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Failing findings
              </p>
              <ul className="mt-1 space-y-1">
                {seo.findings.map((finding, index) => (
                  <li key={`${finding.title}:${index}`}>
                    <span className="font-medium">{finding.title}</span>
                    {finding.severity ? ` (${finding.severity})` : ""}
                    {finding.detail ? ` — ${finding.detail}` : ""}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {seo.report ? (
            <>
              <p className="whitespace-pre-wrap">{seo.report.summary}</p>
              {seo.report.issues.length ? (
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Issues</p>
                  <ul className="mt-1 space-y-1">
                    {seo.report.issues.map((issue) => (
                      <li key={issue.title}>
                        <span className="font-medium">{issue.title}</span> ({issue.severity}) — {issue.evidence}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {seo.report.opportunities.length ? (
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Opportunities
                  </p>
                  <ul className="mt-1 list-disc pl-5">
                    {seo.report.opportunities.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {seo.report.nextSteps.length ? (
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Next steps
                  </p>
                  <ul className="mt-1 list-disc pl-5">
                    {seo.report.nextSteps.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </>
          ) : null}
        </>
      )}
    </Panel>
  )
}

function GrowthSection({ context }: { context: CampaignSubjectContext | null }) {
  const packages = context?.growth.packages ?? []
  const blog = context?.growth.blog ?? []
  return (
    <Panel title="Growth & blog" description="Packages the business bought and posts it submitted.">
      {packages.length === 0 ? (
        <Empty>No growth packages on file.</Empty>
      ) : (
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Packages</p>
          <ul className="mt-1 space-y-1">
            {packages.map((pkg) => (
              <li key={pkg.id}>
                <span className="font-medium">{pkg.packageName}</span> — {pkg.status} ·{" "}
                {pkg.creditsPrice.toLocaleString()} credits · expert post: {pkg.expertPostState} ·{" "}
                {pkg.blogPostCreditsRemaining}/{pkg.blogPostCredits} post credits left
              </li>
            ))}
          </ul>
        </div>
      )}
      {blog.length === 0 ? (
        <Empty>No blog posts on file.</Empty>
      ) : (
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Blog posts</p>
          <ul className="mt-1 space-y-1">
            {blog.map((post) => (
              <li key={post.id}>
                <span className="font-medium">{post.title}</span> — {post.status}
                {post.submittedAt ? ` · submitted ${new Date(post.submittedAt).toLocaleDateString()}` : ""}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Panel>
  )
}

function CampaignHistorySection({ context }: { context: CampaignSubjectContext | null }) {
  const campaigns = context?.campaignHistory ?? []
  return (
    <Panel title="Campaign history" description="Previous requests for this business or project.">
      {campaigns.length === 0 ? (
        <Empty>No previous campaigns.</Empty>
      ) : (
        <ul className="space-y-2">
          {campaigns.map((campaign) => (
            <li key={campaign.id} className="rounded-lg border border-border p-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Link href={`/admin/ads/${campaign.id}`} className="font-mono text-xs text-primary hover:underline">
                  {campaign.id}
                </Link>
                <span className="text-xs text-muted-foreground">
                  {new Date(campaign.submittedAt).toLocaleDateString()}
                </span>
              </div>
              <p className="mt-1">
                {campaign.status} · {campaign.objective || "No objective"} ·{" "}
                {campaign.creditsCharged.toLocaleString()} credits
              </p>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}

function TeamSection({ context }: { context: CampaignSubjectContext | null }) {
  const members = context?.members ?? []
  const applications = context?.applications ?? []
  const domains = context?.verifiedDomains ?? []
  return (
    <Panel title="Team & applications" description="Members, connected applications and proved domains.">
      {members.length === 0 ? (
        <Empty>No members on file.</Empty>
      ) : (
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Members</p>
          <ul className="mt-1 space-y-1">
            {members.map((member, index) => (
              <li key={`${member.email}:${index}`} className="min-w-0">
                <span className="font-medium">{member.name || member.email || "Member"}</span>{" "}
                <span className="break-all text-muted-foreground">({member.email})</span> — {member.role}
              </li>
            ))}
          </ul>
        </div>
      )}
      {applications.length === 0 ? (
        <Empty>No applications on file.</Empty>
      ) : (
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Applications</p>
          <ul className="mt-1 space-y-1">
            {applications.map((application) => (
              <li key={application.id} className="min-w-0">
                <span className="font-medium">{application.name}</span> — {application.kind} ·{" "}
                <span className="break-all">{application.primaryUrl}</span> ·{" "}
                {application.hostVerified ? "verified" : "unverified"}
              </li>
            ))}
          </ul>
        </div>
      )}
      {domains.length === 0 ? (
        <Empty>No verified domains on file.</Empty>
      ) : (
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Verified domains</p>
          <ul className="mt-1 space-y-1">
            {domains.map((domain) => (
              <li key={domain.hostname} className="break-all">
                {domain.hostname}
                {domain.verifiedAt ? ` · ${new Date(domain.verifiedAt).toLocaleDateString()}` : ""}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Panel>
  )
}

function OtherProjectsSection({ context }: { context: CampaignSubjectContext | null }) {
  const projects = context?.otherProjects ?? []
  return (
    <Panel title="Founder's other projects" description="Other projects on the same account.">
      {projects.length === 0 ? (
        <Empty>No other projects.</Empty>
      ) : (
        <ul className="space-y-2">
          {projects.map((project) => (
            <li key={project.id} className="rounded-lg border border-border p-2">
              <p className="font-medium">{project.name}</p>
              <p className="text-xs text-muted-foreground">{project.stateLabel}</p>
              {project.idea ? <p className="mt-1 text-xs">{project.idea}</p> : null}
              {project.liveUrl ? (
                <a
                  href={project.liveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1 block break-all text-xs text-primary hover:underline"
                >
                  {project.liveUrl}
                </a>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}

function RedactionNote({ redaction }: { redaction: { exclusions: string[]; note: string } }) {
  return (
    <Panel title="What Atai never shares" description={redaction.note || undefined}>
      {redaction.exclusions.length === 0 ? (
        <Empty>No redaction manifest.</Empty>
      ) : (
        <ul className="list-disc space-y-1 pl-5">
          {redaction.exclusions.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )}
    </Panel>
  )
}

