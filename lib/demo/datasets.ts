import { ObjectId } from "mongodb"

import type { ApplicationSpecification } from "@/lib/types/specification"
import type { AssessmentFinding, BusinessAssessment, BusinessDomainDoc, BusinessIntake } from "@/lib/types/business-intake"
import type { BusinessDoc, BusinessMemberDoc, ConnectedApplicationDoc } from "@/lib/types/business"
import type { PlanAnalysis } from "@/lib/types/plan-analysis"
import type { ProjectUnderstanding } from "@/lib/types/understanding"
import type { MirrorProject } from "@/lib/types/project"
import type {
  AgentActivityDoc,
  AgentEventDoc,
  AgentFindingDoc,
  AgentMemoryDoc,
  AgentMetricSnapshotDoc,
  AgentReport,
  AgentRunDoc,
  AgentSweepRecordDoc,
  AgentTaskDoc,
  AutonomousAgentDoc,
} from "@/lib/types/autonomous-agents"
import type { AnalyticsEventDoc, ContentItemDoc, ReferralLinkDoc, SeoAuditDoc, SeoFinding } from "@/lib/types/db"
import type { GrowthPackagePurchaseDoc } from "@/lib/types/growth-packages"
import type { BusinessKnowledgeDocumentDoc } from "@/lib/types/business-knowledge"
import type { AssistantConversationDoc } from "@/lib/types/assistant-conversation"
import type { CofounderConversationMongoDoc } from "@/lib/cofounder/types"
import type { CreditLedgerEntry, SubscriptionRecord } from "@/lib/billing/billing-types"
import type { RuntimeUsageDoc } from "@/lib/runtime/types"
import type { SeoSuggestionDoc } from "@/lib/types/seo-suggestion"

import { DEMO_SEED_VERSION, type DemoKind } from "./constants"
import { BRANDS, type Brand } from "./brands"
import type { DemoDataset, DemoEarningDoc } from "./types"

const DAY = 86_400_000

function oid() {
  return new ObjectId()
}

function at(now: number, days: number) {
  return now - Math.round(days * DAY)
}

function findingsFrom(items: string[], basis: AssessmentFinding["basis"] = "observed"): AssessmentFinding[] {
  return items.map((item) => ({ title: item, detail: item, basis }))
}

function seededRandom(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 0x1_0000_0000
  }
}

function pick<T>(rand: () => number, values: readonly T[]): T {
  return values[Math.floor(rand() * values.length)] ?? values[0]
}

function weighted<T>(rand: () => number, values: Array<{ value: T; weight: number }>): T {
  const total = values.reduce((sum, item) => sum + item.weight, 0)
  let cursor = rand() * total
  for (const item of values) {
    cursor -= item.weight
    if (cursor <= 0) return item.value
  }
  return values[values.length - 1].value
}

function makeAnalytics(
  brand: Brand,
  projectId: string,
  sessionCount: number,
  now: number,
  seed: number,
): AnalyticsEventDoc[] {
  const rand = seededRandom(seed)
  const events: AnalyticsEventDoc[] = []
  const expiresAt = new Date(now + 180 * DAY)
  const paths = [
    { value: brand.paths.home, weight: 0.34 },
    { value: brand.paths.shop, weight: 0.2 },
    { value: brand.paths.plans, weight: 0.18 },
    { value: brand.paths.journal, weight: 0.12 },
    { value: brand.paths.features, weight: 0.08 },
    { value: brand.paths.account, weight: 0.08 },
  ]
  const channels = [
    { value: { channel: "organic", referrer: "https://www.google.com/search?q=" + encodeURIComponent(brand.business.industry), referrerHost: "google.com" }, weight: 0.34 },
    { value: { channel: "direct" as const, referrer: undefined, referrerHost: undefined }, weight: 0.26 },
    { value: { channel: "social", referrer: "https://www.instagram.com/p/" + brand.slug, referrerHost: "instagram.com" }, weight: 0.14 },
    { value: { channel: "referral", referrer: "https://www.producthunt.com/posts/" + brand.slug, referrerHost: "producthunt.com" }, weight: 0.1 },
    { value: { channel: "paid", referrer: "https://www.google.com/search?q=" + encodeURIComponent(brand.business.name), referrerHost: "google.com", utm: { source: "google", medium: "cpc", campaign: "brand-search" } }, weight: 0.09 },
    { value: { channel: "email", referrer: "https://mail.google.com/", referrerHost: "mail.google.com", utm: { source: "newsletter", medium: "email", campaign: "weekly" } }, weight: 0.07 },
  ]
  const geos = [
    { country: "US", city: "Portland" },
    { country: "US", city: "Brooklyn" },
    { country: "GB", city: "London" },
    { country: "CA", city: "Toronto" },
    { country: "DE", city: "Berlin" },
    { country: "AU", city: "Melbourne" },
  ]
  const devices = [
    { value: "mobile" as const, weight: 0.62 },
    { value: "desktop" as const, weight: 0.33 },
    { value: "tablet" as const, weight: 0.05 },
  ]
  const clickLabels = ["Start now", "See plans", "Read the guide", "View pricing", "Book a call", "See the work"]

  for (let index = 0; index < sessionCount; index += 1) {
    const ageDays = (index / Math.max(sessionCount, 1)) * 60 + rand() * 1.2
    const startedAt = Math.round(at(now, ageDays) + rand() * 18 * 60 * 60 * 1000)
    const visitorId = `v${index % Math.max(1, Math.round(sessionCount * 0.8))}`
    const sessionId = `${projectId}:s${index}`
    const channel = pick(rand, channels).value
    const geo = pick(rand, geos)
    const device = weighted(rand, devices)
    const landing = weighted(rand, paths)
    const secondPath = rand() > 0.45 ? weighted(rand, paths) : undefined
    const base = {
      projectId,
      environment: "production" as const,
      visitorId,
      sessionId,
      referrer: channel.referrer,
      referrerHost: channel.referrerHost,
      utm: channel.utm,
      channel: channel.channel,
      firstTouch: {
        referrer: channel.referrer,
        referrerHost: channel.referrerHost,
        landingPath: landing,
        channel: channel.channel,
        utm: channel.utm,
        timestamp: startedAt,
      },
      geo,
      device,
      expiresAt,
    }
    const push = (event: Omit<AnalyticsEventDoc, "_id">) => {
      events.push({ _id: oid(), ...event })
    }

    push({ ...base, name: "session_start", kind: "session_start", path: landing, timestamp: startedAt, recordedAt: startedAt })
    push({ ...base, name: "page_view", kind: "page_view", path: landing, timestamp: startedAt + 1200, recordedAt: startedAt + 1200 })
    push({
      ...base,
      name: "click",
      kind: "click",
      path: landing,
      element: { role: "button", label: pick(rand, clickLabels) },
      clickPosition: { xPct: 28 + Math.round(rand() * 40), yPct: 34 + Math.round(rand() * 28) },
      timestamp: startedAt + 9_000,
      recordedAt: startedAt + 9_000,
    })
    push({
      ...base,
      name: "page_leave",
      kind: "page_leave",
      path: landing,
      durationMs: 24_000 + Math.round(rand() * 132_000),
      scrollDepth: 34 + Math.round(rand() * 62),
      timestamp: startedAt + 150_000,
      recordedAt: startedAt + 150_000,
    })

    if (secondPath && secondPath !== landing) {
      push({ ...base, name: "page_view", kind: "page_view", path: secondPath, timestamp: startedAt + 165_000, recordedAt: startedAt + 165_000 })
      push({
        ...base,
        name: "page_leave",
        kind: "page_leave",
        path: secondPath,
        durationMs: 18_000 + Math.round(rand() * 90_000),
        scrollDepth: 28 + Math.round(rand() * 68),
        timestamp: startedAt + 260_000,
        recordedAt: startedAt + 260_000,
      })
    }

    if (index % 11 === 0) {
      const formId = brand.kind === "public" ? "newsletter" : "inquiry"
      push({ ...base, name: "form_start", kind: "custom", path: brand.paths.plans, form: { id: formId, step: "email", status: "start" }, timestamp: startedAt + 270_000, recordedAt: startedAt + 270_000 })
      push({ ...base, name: "form_submit", kind: "custom", path: brand.paths.plans, form: { id: formId, step: "email", status: "submit" }, timestamp: startedAt + 300_000, recordedAt: startedAt + 300_000 })
    }

    if (index % brand.analytics.conversionEvery === 0) {
      push({ ...base, name: "page_view", kind: "page_view", path: brand.paths.checkout, timestamp: startedAt + 320_000, recordedAt: startedAt + 320_000 })
      push({ ...base, name: "page_view", kind: "page_view", path: brand.paths.thanks, timestamp: startedAt + 420_000, recordedAt: startedAt + 420_000 })
      push({
        ...base,
        name: brand.kind === "public" ? "subscription_started" : "engagement_requested",
        kind: "conversion",
        path: brand.paths.thanks,
        revenueMinor: brand.analytics.revenueMinor,
        currency: brand.analytics.currency,
        properties: { plan: brand.plan.planName, billing: brand.plan.billingCycle },
        timestamp: startedAt + 440_000,
        recordedAt: startedAt + 440_000,
      })
    }
  }

  return events.sort((a, b) => a.timestamp - b.timestamp)
}

function makeRuntimeUsage(
  brand: Brand,
  projectId: string,
  now: number,
  seed: number,
): RuntimeUsageDoc[] {
  const rand = seededRandom(seed)
  const rows: RuntimeUsageDoc[] = []
  const providers = [
    { provider: "openai", model: "gpt-5.2" },
    { provider: "anthropic", model: "claude-sonnet-4.5" },
    { provider: "google", model: "gemini-3-pro" },
  ]
  const capabilities = ["generate", "chat", "extract", "summarise", "analytics"]

  for (let day = 0; day < 60; day += 1) {
    // The demo should show growth: the current 30 days carry more calls than
    // the 30 before it, so the dashboard's change figure has a real direction.
    const callsToday = day < 30 ? 18 : 11
    for (let call = 0; call < callsToday; call += 1) {
      const provider = pick(rand, providers)
      const failed = rand() < 0.02
      const createdAt = Math.round(at(now, day) - rand() * 18 * 60 * 60 * 1000)
      rows.push({
        _id: oid(),
        id: `usage_demo_${brand.slug}_${projectId}_${day}_${call}`,
        requestId: `rtreq_demo_${brand.slug}_${projectId}_${day}_${call}`,
        userId: brand.user.id,
        projectId,
        apiKeyId: `rkey_demo_${brand.slug}`,
        environment: "production",
        capability: pick(rand, capabilities),
        operation: "request",
        provider: provider.provider,
        model: provider.model,
        status: failed ? "failed" : "succeeded",
        latencyMs: 180 + Math.round(rand() * 4_800),
        usage: {
          promptTokens: 800 + Math.round(rand() * 9_000),
          completionTokens: 200 + Math.round(rand() * 3_500),
        },
        costMetadata: {
          providerCost: Number((0.08 + rand() * 1.15).toFixed(4)),
          providerCostCurrency: "USD",
          providerCostSource: "provider",
        },
        creditsCharged: 350 + Math.round(rand() * 600),
        ...(failed ? { errorCategory: "provider_error" } : {}),
        createdAt,
      })
    }
  }
  return rows
}

function makeDemoEarnings(
  brand: Brand,
  projectId: string,
  now: number,
  seed: number,
): DemoEarningDoc[] {
  const rand = seededRandom(seed)
  const amounts = [19_900, 29_900, 49_900, 99_900, 199_900]
  const rows: DemoEarningDoc[] = []
  for (let index = 0; index < 3_000; index += 1) {
    const createdAt = Math.round(at(now, rand() * 60))
    rows.push({
      _id: oid(),
      projectId,
      paymentId: `demo_payment_${brand.slug}_${index}`,
      amountMinor: pick(rand, amounts),
      currency: "USD",
      status: index % 41 === 0 ? "pending" : "succeeded",
      createdAt,
      subscriptionId: `demo_sub_${brand.slug}_${index % 6}`,
      customerEmail: `member${index}@demo.atai.ink`,
      checkoutId: `demo_checkout_${brand.slug}_${index}`,
    })
  }
  return rows
}

function seoFindings(brand: Brand): SeoFinding[] {
  const keyPage = brand.paths.plans
  const isPublic = brand.kind === "public"
  return [
    { id: "title_present", label: "Page title", status: "pass", observed: `${brand.business.name} — ${brand.business.tagline}`, severity: "info", category: "metadata" },
    { id: "meta_description_present", label: "Meta description", status: "fail", observed: "Missing on key commercial pages", severity: "medium", category: "metadata", affectedUrls: [keyPage, brand.paths.shop] },
    { id: "h1_present", label: "Single H1", status: "pass", observed: brand.business.tagline, severity: "info", category: "structure" },
    { id: "canonical_present", label: "Canonical URL", status: "fail", observed: "No canonical link on the main offer page", severity: "high", category: "crawlability", affectedUrls: [keyPage] },
    { id: "structured_data_present", label: "Structured data", status: "fail", observed: "No JSON-LD found on the main offer or case-study pages", severity: "high", category: "metadata", affectedUrls: [keyPage, brand.paths.shop] },
    { id: "sitemap_present", label: "XML sitemap", status: "pass", observed: "/sitemap.xml returns 200", severity: "info", category: "crawlability" },
    { id: "robots_present", label: "Robots file", status: "pass", observed: "/robots.txt allows the public pages", severity: "info", category: "crawlability" },
    { id: "open_graph_present", label: "Open Graph tags", status: "pass", observed: "og:title, og:description and og:image are present", severity: "info", category: "metadata" },
    { id: "image_alt_coverage", label: "Image alt coverage", status: "fail", observed: "9 of 24 product images have empty alt text", severity: "medium", category: "media", affectedUrls: [brand.paths.shop] },
    { id: "internal_links_present", label: "Internal links", status: "pass", observed: "Every crawled page has at least two internal links", severity: "info", category: "links" },
    { id: "https_enabled", label: "HTTPS", status: "pass", observed: "The site redirects to HTTPS", severity: "info", category: "security" },
    { id: "mobile_viewport", label: "Mobile viewport", status: "pass", observed: "A responsive viewport meta tag is present", severity: "info", category: "structure" },
    { id: "form_accessibility", label: "Form accessibility", status: isPublic ? "pass" : "fail", observed: isPublic ? "Labels are present on the newsletter form" : "The multi-step inquiry form does not announce the current step", severity: isPublic ? "info" : "medium", category: "structure", affectedUrls: [brand.paths.plans] },
    { id: "title_duplicate", label: "Duplicate offer URLs", status: isPublic ? "fail" : "pass", observed: isPublic ? "Three URLs return the same offer with different titles" : "One canonical offer URL found", severity: isPublic ? "high" : "info", category: "crawlability", affectedUrls: isPublic ? [brand.paths.plans, `${brand.paths.plans}?plan=monthly`] : [brand.paths.plans] },
  ]
}

function buildAssessment(brand: Brand, now: number): BusinessAssessment {
  const generatedAt = at(now, 12)
  return {
    generatedAt,
    evidence: { websiteAnalysed: true, pagesCrawled: brand.kind === "public" ? 18 : 22, ownerDescription: true, domainVerified: true },
    understanding: `${brand.business.name} sells ${brand.copy.customer}. The site explains the work well, but ${brand.copy.constraint}. The strongest proof is ${brand.copy.proof}.`,
    currentPosition: `A credible ${brand.business.industry.toLowerCase()} with a strong proof base and a clear next step. The constraint is not demand; it is the path from proof to ${brand.kind === "public" ? "subscription" : "conversation"}.`,
    strengths: findingsFrom([
      `${brand.copy.proof} is specific and easy to trust.`,
      `The first step is clear once a visitor reaches it: ${brand.copy.firstStep}.`,
      `${brand.copy.channel}.`,
    ]),
    challenges: findingsFrom([
      brand.copy.constraint,
      brand.copy.mobileLeak,
      brand.copy.formLeak,
    ], "inferred"),
    growthOpportunities: findingsFrom([
      `Lead with ${brand.copy.promise}.`,
      `Use ${brand.copy.contentAngle} as the next content bet.`,
      `Make the first step visible on the strongest entry pages.`,
    ], "inferred"),
    technicalOpportunities: findingsFrom([
      brand.copy.seoIssue,
      "Add structured data to the pages that carry the strongest proof.",
      "Reduce the mobile first-screen weight so the promise appears sooner.",
    ]),
    marketingOpportunities: findingsFrom([
      brand.copy.channel,
      "Turn the strongest entry page into a path to the main offer.",
      "Test a referral ask with the clients or members who already stay.",
    ], "inferred"),
    priorities: [
      {
        title: `Make ${brand.copy.promise} the first decision`,
        explanation: `The offer is strong, but ${brand.copy.constraint}.`,
        whyItMatters: "The decision page is where intent is lost, not the traffic sources.",
        expectedOutcome: `A clearer path to ${brand.kind === "public" ? "a first subscription" : "a qualified conversation"}.`,
        priority: "immediate",
        ataiSection: "Growth",
        route: `/business/${brand.business.id}/seo-conversion-audit`,
        executableNow: true,
      },
      {
        title: "Fix the proof-to-offer bridge",
        explanation: `Use ${brand.copy.contentAngle} and add the matching offer after the proof.`,
        whyItMatters: "The strongest proof pages do not currently continue to the offer.",
        expectedOutcome: "More qualified continuation from the pages people already read.",
        priority: "short_term",
        ataiSection: "Applications",
        route: `/business/${brand.business.id}/applications`,
        executableNow: true,
      },
      {
        title: "Measure the next step, not just the visit",
        explanation: "Track the exact action that matters and compare it week over week.",
        whyItMatters: "Traffic can rise while the real outcome stays flat.",
        expectedOutcome: "A clear weekly signal for the team.",
        priority: "later",
        ataiSection: "Analytics",
        route: `/business/${brand.business.id}/analytics`,
        executableNow: true,
      },
    ],
    actionPlan: [
      { horizon: "immediate", items: [`Rewrite the ${brand.kind === "public" ? "plans" : "engagements"} first screen around ${brand.copy.promise}.`, brand.copy.seoAction, "Move the form question that creates the most hesitation."] },
      { horizon: "short_term", items: ["Add an offer block to the strongest entry page.", "Create one welcome email that explains the first step.", "Test a referral ask with the happiest customers."] },
      { horizon: "later", items: ["Publish a second proof page around the strongest workflow.", "Build a repeatable weekly brief for the team."] },
    ],
    openQuestions: [
      `Which ${brand.kind === "public" ? "origin" : "case study"} creates the most qualified ${brand.kind === "public" ? "subscriptions" : "conversations"}?`,
      `What do ${brand.kind === "public" ? "members" : "prospects"} ask before they commit?`,
      `Which channel has the best margin, not just the most visits?`,
    ],
  }
}

function understandingFor(brand: Brand): ProjectUnderstanding {
  return {
    sourceUrl: brand.project.productionUrl,
    title: brand.project.title,
    description: brand.project.description,
    applicationType: "marketing_site",
    websiteCategory: brand.business.industry,
    purpose: brand.project.purpose,
    targetUsers: [brand.copy.customer],
    userRoles: ["visitor", "customer", "owner"],
    pages: [
      { url: brand.paths.home, title: brand.business.tagline, role: "Home", importance: "primary" },
      { url: brand.paths.plans, title: brand.kind === "public" ? "Plans" : "Engagements", role: "Offer", importance: "primary" },
      { url: brand.paths.journal, title: "Journal", role: "Proof", importance: "secondary" },
    ],
    navigation: ["Home", brand.kind === "public" ? "Shop" : "Work", brand.kind === "public" ? "Plans" : "Engagements", "Journal"],
    components: [{ name: "Hero", confidence: "observed" }, { name: "Proof grid", confidence: "observed" }, { name: "Offer cards", confidence: "observed" }],
    designSystem: { colors: ["ink", "paper", "accent"], typography: ["display serif", "sans body"], spacing: "generous", radius: "soft", visualLanguage: "calm, editorial, specific" },
    contentStructure: ["Hero", "Proof", "Offer", "FAQ", "Footer"],
    assets: ["logo", "product photography", "case-study covers"],
    interactions: ["plan selection", "inquiry form", "newsletter"],
    userFlows: [{ name: "Proof to offer", steps: ["Read proof", "See offer", "Start"], confidence: "inferred" }],
    observedFunctionality: ["Marketing pages", "Newsletter form", "Inquiry form"],
    inferredFunctionality: ["Customer portal", "Analytics events"],
    suggestedFeatures: ["Pause/skip control", "Tasting history"],
    dataEntities: [{ name: "Customer", fields: ["email", "plan", "startedAt"], confidence: "inferred" }],
    backendRequirements: ["Customer records", "Subscription state"],
    authenticationRequirements: ["Customer login"],
    responsiveBehavior: "Mobile-first, with a single-column decision page",
    screenshots: [],
    rawEvidenceReferences: ["homepage", brand.paths.plans, brand.paths.journal],
    confidenceNotes: "The site was read directly; the portal was inferred from the navigation.",
  }
}

function specificationFor(brand: Brand): ApplicationSpecification {
  return {
    applicationType: "web_app",
    title: brand.build.title,
    description: brand.build.description,
    purpose: brand.build.purpose,
    vision: `${brand.build.title} makes the next step obvious for every ${brand.kind === "public" ? "member" : "client"}.`,
    targetUsers: [brand.copy.customer],
    userRoles: ["owner", "member"],
    coreFlows: [
      { name: "Open the workspace", description: "See the current state and the next step." },
      { name: "Take the next step", description: "Complete the one action that matters this week." },
    ],
    suggestedFeatures: [
      { key: "status", label: "Current status", description: "A calm summary of what is happening.", enabled: true },
      { key: "history", label: "History", description: "A record of what changed and why.", enabled: true },
    ],
    dataEntities: [{ name: "Workspace", description: "The customer's current engagement.", fields: ["status", "nextStep", "updatedAt"] }],
    authenticationRequirements: "Email magic link for the owner and invited teammates.",
    backendRequirements: ["Workspace records", "Activity history", "Email notifications"],
    integrations: ["Atai Analytics"],
    designDirection: "Calm, editorial, one primary action per screen. No dashboard wall.",
    additionalInstructions: "Keep the first screen useful without a tour.",
    complexity: "medium",
    planPipeline: "enhanced",
  }
}

function planAnalysisFor(brand: Brand, now: number): PlanAnalysis {
  return {
    generatedAt: at(now, 8),
    healthPercent: 84,
    summary: `The plan is coherent. The strongest section is the proof; the weakest is the bridge from proof to ${brand.kind === "public" ? "subscription" : "conversation"}.`,
    findings: [
      { section: "marketingPlan", severity: "strength", title: "Specific proof", currentState: brand.copy.proof, why: "Specific proof is what makes the offer believable.", recommendation: "Keep the proof above the offer and link the two." },
      { section: "pricingTiers", severity: "gap", title: "The first step is not priced", currentState: brand.copy.constraint, why: "A clear first step lowers commitment anxiety.", recommendation: `Lead with ${brand.copy.promise}.` },
      { section: "seoPlan", severity: "weakness", title: "Structured data is missing", currentState: brand.copy.seoIssue, why: "Search results cannot show the offer clearly.", recommendation: brand.copy.seoAction },
    ],
    proposals: [
      { id: `proposal_${brand.slug}_1`, section: "marketingPlan", currentValue: brand.copy.constraint, proposedValue: brand.copy.promise, reason: "Make the first step the promise.", source: "analysis", createdAt: new Date(at(now, 8)).toISOString() },
    ],
    nextBestAction: { section: "marketingPlan", title: "Rewrite the first screen", why: "It is the smallest change with the clearest effect." },
    creditsCharged: 250,
  }
}

function buildProjectDocs(brand: Brand, now: number): { anchor: MirrorProject; build: MirrorProject } {
  const assessment = buildAssessment(brand, now)
  const createdAt = at(now, 86)
  const updatedAt = at(now, 1)
  const intake: BusinessIntake = {
    collectedAt: at(now, 12),
    run: { status: "completed", at: at(now, 12) },
    displayName: brand.business.name,
    description: brand.business.description,
    targetCustomers: brand.copy.customer,
    additionalContext: `${brand.business.tagline} The team wants a clear weekly signal, not another dashboard.`,
    objectives: brand.kind === "public" ? ["acquire_customers", "increase_revenue", "improve_website"] : ["acquire_customers", "improve_marketing", "improve_website"],
    website: {
      status: "completed",
      url: brand.project.productionUrl,
      pagesCrawled: brand.kind === "public" ? 18 : 22,
      fromCache: false,
      attemptedAt: at(now, 12),
      completedAt: at(now, 12) + 90_000,
      reading: {
        capturedAt: at(now, 12),
        digest: `Website read for ${brand.business.name}. ${brand.copy.proof}. ${brand.copy.constraint}.`,
        finalUrl: brand.project.productionUrl,
        pages: [
          { url: brand.paths.home, title: brand.business.tagline, headings: [brand.business.tagline, "What we do", "How it works"], excerpt: brand.business.description, chars: 4200 },
          { url: brand.paths.plans, title: brand.kind === "public" ? "Plans" : "Engagements", headings: [brand.kind === "public" ? "Choose your plan" : "Ways to work together"], excerpt: brand.copy.promise, chars: 3100 },
          { url: brand.paths.journal, title: "Journal", headings: ["Latest notes"], excerpt: brand.copy.contentAngle, chars: 2600 },
        ],
        pagesRead: brand.kind === "public" ? 18 : 22,
        charsRead: 42_000,
      },
    },
    assessment: {
      status: "completed",
      attemptedAt: at(now, 12) + 95_000,
      completedAt: at(now, 12) + 180_000,
      generatedAt: assessment.generatedAt,
      result: assessment,
      engine: { tierId: "balanced", tierName: "Balanced", modelId: "anthropic/claude-sonnet-4.5", creditsPerMessage: 0 },
    },
    claim: { hostname: brand.domain.hostname, state: "yours", at: at(now, 12) },
    domain: { hostname: brand.domain.hostname, verificationStatus: "verified", method: "html_file", verifiedAt: at(now, 10) },
  }

  const base = {
    userId: brand.user.id,
    businessId: brand.business.id,
    state: "deployed" as const,
    deploymentHistory: [
      { id: `deploy_${brand.slug}_1`, startedAt: at(now, 30), completedAt: at(now, 30) + 120_000, status: "success" as const, productionUrl: brand.project.productionUrl, creditsCharged: 1_000 },
      { id: `deploy_${brand.slug}_2`, startedAt: at(now, 2), completedAt: at(now, 2) + 90_000, status: "success" as const, productionUrl: brand.project.productionUrl, creditsCharged: 1_000 },
    ],
    createdAt,
    updatedAt,
    visibility: "public" as const,
    analyticsConsent: { enabled: true, updatedAt: at(now, 40) },
    infrastructure: {
      planId: "enterprise",
      planName: "Enterprise",
      storageLimitBytes: 10 * 1024 * 1024 * 1024,
      totalumInfrastructureCreditLimit: 500_000,
      status: "active" as const,
      startedAt: at(now, 60),
      expiresAt: now + 30 * DAY,
      autoRenew: true,
      renewedAt: at(now, 30),
      renewalCount: 1,
      lastUsageSyncAt: at(now, 1),
      totalumCreditsUsed: 42_000,
      storageUsedBytes: 480 * 1024 * 1024,
      overQuota: false,
      syncStatus: "synced" as const,
    },
    preferences: { appName: brand.project.appName, stackType: "fullstack" as const, databaseChoice: "builtin" as const, authProviders: "both" as const },
    planAnalysis: planAnalysisFor(brand, now),
  }

  const anchor: MirrorProject = {
    ...base,
    id: brand.project.id,
    mode: "website",
    startingPoint: "existing_business",
    intake,
    connection: {
      status: "verified",
      guideIssuedAt: at(now, 11),
      guideVersion: "1.6",
      keyId: `rkey_demo_${brand.slug}`,
      firstSeenAt: at(now, 9),
      lastSeenAt: at(now, 0.02),
      seenCalls: 12_480,
      verifiedAt: at(now, 10),
    },
    name: brand.project.name,
    sourceUrl: brand.project.productionUrl,
    crawlMode: "deep",
    pipelineMode: "heavy",
    idea: brand.project.idea,
    understanding: understandingFor(brand),
    events: [
      { id: `evt_${brand.slug}_1`, at: at(now, 12), level: "info", stage: "website", message: `Read ${brand.kind === "public" ? 18 : 22} pages from ${brand.domain.hostname}.` },
      { id: `evt_${brand.slug}_2`, at: at(now, 12) + 180_000, level: "info", stage: "assessment", message: "Assessment completed and saved." },
      { id: `evt_${brand.slug}_3`, at: at(now, 11), level: "info", stage: "connection", message: "Integration guide issued." },
      { id: `evt_${brand.slug}_4`, at: at(now, 10), level: "info", stage: "domain", message: `${brand.domain.hostname} verified.` },
      { id: `evt_${brand.slug}_5`, at: at(now, 9), level: "info", stage: "connection", message: "First authenticated call received." },
      { id: `evt_${brand.slug}_6`, at: at(now, 6), level: "info", stage: "seo", message: "SEO and conversion audit completed." },
    ],
    conversation: [
      { id: `msg_${brand.slug}_1`, role: "user", content: `What does ${brand.business.name} need first?`, at: at(now, 12) + 200_000 },
      { id: `msg_${brand.slug}_2`, role: "assistant", content: `${brand.copy.constraint}. Start with ${brand.copy.promise}.`, at: at(now, 12) + 210_000 },
    ],
    deployment: {
      id: `deployment_${brand.slug}`,
      status: "success",
      productionUrl: brand.project.productionUrl,
      customDomain: brand.domain.hostname,
      customDomainStatus: "active",
      updatedAt: at(now, 2),
    },
    buildSummary: {
      message: `${brand.business.name} is connected. The first read is saved, the domain is verified, and ${brand.analytics.sessions} sessions are visible in analytics.`,
      createdAt: at(now, 9),
      versionId: `v_${brand.slug}_1`,
    },
  }

  const build: MirrorProject = {
    ...base,
    id: brand.build.id,
    mode: "scratch",
    startingPoint: "from_scratch",
    name: brand.build.name,
    deploymentHistory: base.deploymentHistory.map((entry) => ({ ...entry, productionUrl: brand.build.productionUrl })),
    preferences: { ...base.preferences, appName: brand.build.appName },
    idea: brand.build.idea,
    understanding: understandingFor(brand),
    specification: specificationFor(brand),
    events: [
      { id: `evt_${brand.slug}_b1`, at: at(now, 34), level: "info", stage: "plan", message: "Plan generated and approved." },
      { id: `evt_${brand.slug}_b2`, at: at(now, 30), level: "info", stage: "build", message: "Application built." },
      { id: `evt_${brand.slug}_b3`, at: at(now, 30) + 120_000, level: "info", stage: "deploy", message: "Application deployed." },
      { id: `evt_${brand.slug}_b4`, at: at(now, 2), level: "info", stage: "deploy", message: "Redeployed after the latest follow-up." },
    ],
    conversation: [
      { id: `msg_${brand.slug}_b1`, role: "user", content: `Build ${brand.build.name}.`, at: at(now, 35) },
      { id: `msg_${brand.slug}_b2`, role: "assistant", content: `${brand.build.title} is ready. ${brand.build.purpose}`, at: at(now, 30) },
    ],
    deployment: { id: `deployment_${brand.slug}_build`, status: "success", productionUrl: brand.build.productionUrl, updatedAt: at(now, 2) },
    buildSummary: {
      message: `${brand.build.title} is live at ${brand.build.productionUrl}. The first screen shows the current state and one next action.`,
      createdAt: at(now, 30) + 130_000,
      versionId: `v_${brand.slug}_build`,
    },
  }

  return { anchor, build }
}


export function buildDemoDataset(kind: DemoKind, now = Date.now()): DemoDataset {
  const brand = BRANDS[kind]
  const { anchor, build } = buildProjectDocs(brand, now)
  const { businessId: _anchorBusinessId, ...buildBase } = build
  const buildProject = buildBase as MirrorProject
  const assessment = buildAssessment(brand, now)
  const seo = seoFindings(brand)
  const pass = seo.filter((finding) => finding.status === "pass").length
  const fail = seo.filter((finding) => finding.status === "fail").length
  const notObserved = seo.filter((finding) => finding.status === "not_observed").length
  const scoreValue = pass + fail > 0 ? Math.round((pass / (pass + fail)) * 100) : null
  const analyticsEvents = makeAnalytics(brand, anchor.id, brand.analytics.sampleSessions, now, 11 + (kind === "private" ? 7 : 0))
  const buildAnalyticsEvents = makeAnalytics(brand, buildProject.id, brand.analytics.sampleBuildSessions, now, 31 + (kind === "private" ? 7 : 0))
  const runtimeUsage = [
    ...makeRuntimeUsage(brand, anchor.id, now, 51 + (kind === "private" ? 7 : 0)),
    ...makeRuntimeUsage(brand, buildProject.id, now, 71 + (kind === "private" ? 7 : 0)),
  ]
  const demoEarnings = [
    ...makeDemoEarnings(brand, anchor.id, now, 91 + (kind === "private" ? 7 : 0)),
    ...makeDemoEarnings(brand, buildProject.id, now, 111 + (kind === "private" ? 7 : 0)),
  ]

  const findings: AgentFindingDoc[] = brand.findings.map((finding, index) => {
    const agent = brand.agents[finding.agentIndex]
    const runId = `run_demo_${brand.slug}_${finding.runIndex}`
    const relatedTaskIds = brand.tasks
      .filter((task) => task.findingIndexes.includes(index))
      .map((task) => task.id)
    return {
      _id: oid(),
      id: finding.id,
      userId: brand.user.id,
      projectId: anchor.id,
      businessId: brand.business.id,
      key: finding.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
      title: finding.title,
      detail: finding.detail,
      category: finding.category,
      severity: finding.severity,
      confidence: finding.confidence,
      evidence: [
        {
          source: finding.category === "seo" || finding.category === "opportunity" ? "site" : "analytics",
          label: "Demo evidence",
          value: finding.category === "seo" ? brand.copy.contentAngle : brand.copy.channel,
          url: brand.project.productionUrl,
          observedAt: at(now, 1 + index * 0.2),
        },
      ],
      sourceAgentId: agent.id,
      sourceAgentKind: agent.kind,
      sourceRunId: runId,
      status: finding.status,
      firstSeenAt: at(now, 4 + index * 0.3),
      lastSeenAt: at(now, 0.3 + index * 0.1),
      lastVerifiedAt: at(now, 0.3 + index * 0.1),
      resolvedAt: null,
      relatedTaskIds,
      resolution: null,
      createdAt: at(now, 4 + index * 0.3),
      updatedAt: at(now, 0.3 + index * 0.1),
    }
  })

  const reportFor = (agentIndex: number): AgentReport => {
    const agent = brand.agents[agentIndex]
    const agentFindings = brand.findings.filter((finding) => finding.agentIndex === agentIndex)
    return {
      summary: `${agent.name} read the latest ${agent.kind === "watch" ? "analytics and pipeline" : agent.kind === "scout" ? "search and content" : "business evidence"} and found ${agentFindings.length} items worth acting on. ${brand.copy.channel}.`,
      findings: agentFindings.map((finding) => ({
        title: finding.title,
        detail: finding.detail,
        evidence: finding.category === "seo" ? brand.copy.contentAngle : brand.copy.channel,
        severity: finding.severity,
      })),
      actions: agentFindings.slice(0, 2).map((finding) => ({
        title: finding.title,
        detail: finding.detail,
        kind: finding.severity === "high" ? "do" : "review",
      })),
      generatedAt: at(now, 0.2 + agentIndex * 0.7),
      engine: "anthropic/claude-sonnet-4.5",
      parsed: true,
    }
  }

  const runs: AgentRunDoc[] = brand.agents.map((agent, index) => {
    const runAt = at(now, 0.2 + index * 0.7)
    const agentFindings = findings.filter((finding) => finding.sourceAgentId === agent.id)
    return {
      _id: oid(),
      id: `run_demo_${brand.slug}_${index}`,
      agentId: agent.id,
      userId: brand.user.id,
      projectId: anchor.id,
      businessId: brand.business.id,
      kind: agent.kind,
      objective: agent.objective,
      status: "completed",
      source: "schedule",
      attempt: 1,
      maxAttempts: 3,
      nextAttemptAt: runAt,
      active: false,
      chargeKey: `demo_agent_run_${brand.slug}_${index}`,
      charge: { subscriptionConsumed: 250, permanentConsumed: 0 },
      report: reportFor(index),
      engine: "anthropic/claude-sonnet-4.5",
      startedAt: runAt,
      completedAt: runAt + 84_000,
      snapshotId: agent.kind === "watch" ? `snapshot_demo_${brand.slug}_${index}` : undefined,
      findingIds: agentFindings.map((finding) => finding.id),
      trigger: "schedule",
      creditsCharged: 250,
      trace: {
        engine: "anthropic/claude-sonnet-4.5",
        startedAt: runAt,
        completedAt: runAt + 84_000,
        steps: [
          { name: "read_analytics", at: runAt + 2_000, ok: true, summary: `${brand.analytics.sessions} sessions in the last 30 days` },
          { name: "read_business_context", at: runAt + 5_000, ok: true, summary: "Assessment and knowledge notes" },
          { name: "write_report", at: runAt + 70_000, ok: true, summary: `${agentFindings.length} findings` },
        ],
        toolCalls: 3,
        usage: { inputTokens: 18_400, outputTokens: 2_100, totalTokens: 20_500 },
        creditsCharged: 250,
      },
      createdAt: runAt,
      updatedAt: runAt + 84_000,
    }
  })

  const snapshots: AgentMetricSnapshotDoc[] = [0, 2].map((agentIndex) => ({
    _id: oid(),
    id: `snapshot_demo_${brand.slug}_${agentIndex}`,
    userId: brand.user.id,
    projectId: anchor.id,
    businessId: brand.business.id,
    runId: `run_demo_${brand.slug}_${agentIndex}`,
    agentId: brand.agents[agentIndex].id,
    capturedAt: at(now, 0.2 + agentIndex * 0.7),
    windowDays: 30,
    metrics: {
      sessions: brand.analytics.sessions,
      pageViews: Math.round(brand.analytics.sessions * 2.4),
      conversions: Math.round(brand.analytics.sessions / brand.analytics.conversionEvery),
      conversionRate: Number(((1 / brand.analytics.conversionEvery) * 100).toFixed(1)),
      revenueMinor: Math.round((brand.analytics.sessions / brand.analytics.conversionEvery) * brand.analytics.revenueMinor),
    },
    sources: { sessions: "analytics", pageViews: "analytics", conversions: "analytics", conversionRate: "analytics", revenueMinor: "analytics" },
    createdAt: at(now, 0.2 + agentIndex * 0.7),
  }))

  const tasks: AgentTaskDoc[] = brand.tasks.map((task) => {
    const agent = brand.agents[task.agentIndex]
    const findingIds = task.findingIndexes.map((index) => brand.findings[index]?.id).filter(Boolean) as string[]
    return {
      _id: oid(),
      id: task.id,
      userId: brand.user.id,
      projectId: anchor.id,
      businessId: brand.business.id,
      title: task.title,
      detail: task.detail,
      kind: task.kind,
      risk: task.risk,
      requiresApproval: true,
      status: task.status,
      priority: task.priority,
      expectedOutcome: `A measurable improvement in ${brand.kind === "public" ? "subscription decisions" : "qualified conversations"}.`,
      assignedTo: "agent",
      sourceAgentId: agent.id,
      sourceAgentKind: agent.kind,
      sourceRunId: `run_demo_${brand.slug}_${task.runIndex}`,
      findingIds,
      dedupeKey: task.id,
      approval: task.status === "awaiting_approval" || task.status === "approved" ? { requestedAt: at(now, 0.2), decidedAt: task.status === "approved" ? at(now, 0.1) : undefined, decidedBy: task.status === "approved" ? brand.user.id : undefined, expiresAt: now + 7 * DAY } : undefined,
      execution: task.status === "approved" ? { status: "idle", idempotencyKey: `demo_task_${task.id}` } : undefined,
      createdAt: at(now, 1.2),
      updatedAt: at(now, 0.2),
    }
  })

  const activity: AgentActivityDoc[] = [
    { _id: oid(), id: `activity_${brand.slug}_1`, userId: brand.user.id, projectId: anchor.id, businessId: brand.business.id, agentId: brand.agents[0].id, kind: "run_completed", title: `${brand.agents[0].name} completed a run`, detail: "3 findings, 1 high severity.", href: `/business/${brand.business.id}`, at: at(now, 0.2), expiresAt: now + 30 * DAY },
    { _id: oid(), id: `activity_${brand.slug}_2`, userId: brand.user.id, projectId: anchor.id, businessId: brand.business.id, agentId: brand.agents[0].id, kind: "finding_created", title: brand.findings[0].title, detail: brand.findings[0].detail, href: `/business/${brand.business.id}`, at: at(now, 0.2), expiresAt: now + 30 * DAY },
    { _id: oid(), id: `activity_${brand.slug}_3`, userId: brand.user.id, projectId: anchor.id, businessId: brand.business.id, agentId: brand.agents[1].id, kind: "run_completed", title: `${brand.agents[1].name} completed a run`, detail: "3 findings, 1 opportunity.", href: `/business/${brand.business.id}`, at: at(now, 0.9), expiresAt: now + 30 * DAY },
    { _id: oid(), id: `activity_${brand.slug}_4`, userId: brand.user.id, projectId: anchor.id, businessId: brand.business.id, agentId: brand.agents[1].id, kind: "finding_created", title: brand.findings[2].title, detail: brand.findings[2].detail, href: `/business/${brand.business.id}`, at: at(now, 0.9), expiresAt: now + 30 * DAY },
    { _id: oid(), id: `activity_${brand.slug}_5`, userId: brand.user.id, projectId: anchor.id, businessId: brand.business.id, agentId: brand.agents[0].id, kind: "task_proposed", title: brand.tasks[0].title, detail: brand.tasks[0].detail, href: `/business/${brand.business.id}`, at: at(now, 1.1), expiresAt: now + 30 * DAY },
    { _id: oid(), id: `activity_${brand.slug}_6`, userId: brand.user.id, projectId: anchor.id, businessId: brand.business.id, agentId: brand.agents[1].id, kind: "task_approved", title: brand.tasks[2].title, detail: "Approved and ready to execute.", href: `/business/${brand.business.id}`, at: at(now, 1.0), expiresAt: now + 30 * DAY },
    { _id: oid(), id: `activity_${brand.slug}_7`, userId: brand.user.id, projectId: anchor.id, businessId: brand.business.id, agentId: brand.agents[2].id, kind: "run_completed", title: `${brand.agents[2].name} completed a run`, detail: "2 findings, 2 actions.", href: `/business/${brand.business.id}`, at: at(now, 1.6), expiresAt: now + 30 * DAY },
    { _id: oid(), id: `activity_${brand.slug}_8`, userId: brand.user.id, projectId: anchor.id, businessId: brand.business.id, agentId: brand.agents[0].id, kind: "snapshot_captured", title: "Metric snapshot captured", detail: `${brand.analytics.sessions} sessions in the last 30 days.`, href: `/business/${brand.business.id}`, at: at(now, 0.2), expiresAt: now + 30 * DAY },
  ]

  const agentEvents: AgentEventDoc[] = [
    { _id: oid(), id: `event_${brand.slug}_seo`, userId: brand.user.id, projectId: anchor.id, businessId: brand.business.id, type: "seo_audit_completed", dedupeKey: `seo_${brand.slug}`, payload: { auditId: `seo_demo_${brand.slug}`, score: scoreValue }, status: "dispatched", createdAt: at(now, 6), dispatchedAt: at(now, 6) + 10_000, expiresAt: now + 7 * DAY },
    { _id: oid(), id: `event_${brand.slug}_analytics`, userId: brand.user.id, projectId: anchor.id, businessId: brand.business.id, type: "analytics_period_ready", dedupeKey: `analytics_${brand.slug}_${new Date(now).toISOString().slice(0, 10)}`, payload: { windowDays: 30, sessions: brand.analytics.sessions }, status: "dispatched", createdAt: at(now, 0.1), dispatchedAt: at(now, 0.1) + 10_000, expiresAt: now + 7 * DAY },
  ]

  const sweep: AgentSweepRecordDoc = {
    _id: oid(),
    id: `sweep_demo_${brand.slug}`,
    startedAt: at(now, 0.1),
    finishedAt: at(now, 0.1) + 42_000,
    enqueued: 2,
    paused: 0,
    processed: 2,
    completed: 2,
    failed: 0,
    eventsDispatched: 1,
    expiresAt: now + 7 * DAY,
  }

  const knowledgeDocuments: BusinessKnowledgeDocumentDoc[] = brand.knowledge.map((document) => ({
    _id: oid(),
    id: document.id,
    businessId: brand.business.id,
    source: document.source,
    sourceKey: `${document.source}:${document.id}`,
    title: document.title,
    description: document.description,
    fileName: document.fileName,
    mimeType: document.mimeType,
    sizeBytes: document.text.length,
    text: document.text,
    textChars: document.text.length,
    chunkCount: 0,
    status: "ready",
    visibility: "business",
    createdBy: brand.user.id,
    createdAt: at(now, 20),
    updatedAt: at(now, 2),
    indexedAt: at(now, 2),
  }))

  const contentItems: ContentItemDoc[] = brand.content.map((item) => ({
    _id: oid(),
    id: item.id,
    userId: brand.user.id,
    projectId: anchor.id,
    kind: item.assetKind ? "marketing_asset" : "marketing_copy",
    template: item.template,
    status: "draft",
    title: item.title,
    body: item.body,
    version: 1,
    origin: "ai_generated_marketing_content",
    model: "anthropic/claude-sonnet-4.5",
    assetKind: item.assetKind,
    brief: item.assetKind ? { brief: item.title, channel: item.channel, tone: "calm, specific" } : undefined,
    creditsCharged: 120,
    channel: item.channel,
    tags: ["demo", brand.kind],
    createdAt: at(now, 3),
    updatedAt: at(now, 1),
  }))

  const subscriptionPeriodStart = brand.plan.billingCycle === "annual" ? at(now, 120) : at(now, 20)
  const subscriptionPeriodEnd = brand.plan.billingCycle === "annual" ? now + 245 * DAY : now + 10 * DAY
  const subscription: SubscriptionRecord = {
    _id: oid(),
    id: `sub_demo_${brand.slug}`,
    userId: brand.user.id,
    dodoSubscriptionId: `demo_sub_${brand.slug}`,
    dodoCustomerId: `demo_customer_${brand.slug}`,
    planId: brand.plan.commercialPlanId,
    planName: brand.plan.planName,
    priceUSD: brand.plan.priceUSD,
    mirrorCredits: brand.plan.mirrorCredits,
    status: "active",
    currentPeriodStart: subscriptionPeriodStart,
    currentPeriodEnd: subscriptionPeriodEnd,
    nextBillingDate: subscriptionPeriodEnd,
    cancelAtPeriodEnd: false,
    commercialPlanId: brand.plan.commercialPlanId,
    billingCycle: brand.plan.billingCycle,
    metadata: { demo: true, annualTotalCredits: brand.plan.annualCredits ?? null, annualMonths: 12, annualIssuance: "upfront" },
    createdAt: subscriptionPeriodStart,
    updatedAt: at(now, 1),
  }

  const planCost = 2_500
  const buildCost = brand.kind === "public" ? 120_000 : 420_000
  const growthCost = brand.kind === "public" ? 6_000 : 18_000
  const aiCost = brand.kind === "public" ? 1_250 : 12_000
  const infraCost = brand.kind === "public" ? 0 : 6_500
  let balance = 0
  const ledgerEntry = (input: {
    id: string
    creditType: "subscription" | "permanent"
    amount: number
    direction: "credit" | "debit"
    transactionType: CreditLedgerEntry["transactionType"]
    referenceType: string
    referenceId: string
    createdAt: number
    metadata?: Record<string, unknown>
  }): CreditLedgerEntry => {
    const before = balance
    balance += input.direction === "credit" ? input.amount : -input.amount
    return {
      _id: oid(),
      id: input.id,
      userId: brand.user.id,
      projectId: input.referenceType === "project" ? anchor.id : undefined,
      creditType: input.creditType,
      amount: input.amount,
      direction: input.direction,
      transactionType: input.transactionType,
      referenceType: input.referenceType,
      referenceId: input.referenceId,
      balanceBefore: before,
      balanceAfter: balance,
      idempotencyKey: `demo_${brand.slug}_${input.id}`,
      pricingModelVersion: "demo-v1",
      costModelVersion: "demo-v1",
      metadata: input.metadata,
      createdAt: input.createdAt,
    }
  }

  const creditLedger: CreditLedgerEntry[] = [
    ledgerEntry({ id: "signup_bonus", creditType: "permanent", amount: brand.plan.permanentCredits, direction: "credit", transactionType: "signup_bonus", referenceType: "account", referenceId: brand.user.id, createdAt: at(now, 90) }),
    ledgerEntry({ id: "subscription_grant", creditType: "subscription", amount: brand.plan.mirrorCredits, direction: "credit", transactionType: "subscription_grant", referenceType: "subscription", referenceId: subscription.id, createdAt: subscriptionPeriodStart }),
    ledgerEntry({ id: "plan_generation", creditType: "subscription", amount: planCost, direction: "debit", transactionType: "plan_generation", referenceType: "project", referenceId: anchor.id, createdAt: at(now, 35), metadata: { stage: "planning" } }),
    ledgerEntry({ id: "build_finalization", creditType: "subscription", amount: buildCost, direction: "debit", transactionType: "build_finalization", referenceType: "project", referenceId: buildProject.id, createdAt: at(now, 30), metadata: { build: "initial" } }),
    ledgerEntry({ id: "growth_package", creditType: "subscription", amount: growthCost, direction: "debit", transactionType: "growth_package_purchase", referenceType: "business", referenceId: brand.business.id, createdAt: at(now, 20), metadata: { package: "seo_visibility" } }),
    ledgerEntry({ id: "ai_collaboration", creditType: "subscription", amount: aiCost, direction: "debit", transactionType: "ai_collaboration", referenceType: "project", referenceId: anchor.id, createdAt: at(now, 5), metadata: { turns: 12 } }),
    ...(infraCost > 0 ? [ledgerEntry({ id: "infrastructure", creditType: "subscription", amount: infraCost, direction: "debit", transactionType: "infrastructure_purchase", referenceType: "project", referenceId: buildProject.id, createdAt: at(now, 2), metadata: { plan: "enterprise" } })] : []),
  ]

  const referralLink: ReferralLinkDoc = {
    _id: oid(),
    id: `ref_link_demo_${brand.slug}`,
    userId: brand.user.id,
    code: `DEMO-${brand.slug.toUpperCase()}`,
    slot: 1,
    legacy: false,
    createdAt: at(now, 80),
    updatedAt: at(now, 80),
    deletedAt: null,
  }

  const seoAudit: SeoAuditDoc = {
    _id: oid(),
    id: `seo_demo_${brand.slug}`,
    userId: brand.user.id,
    projectId: anchor.id,
    url: brand.project.productionUrl,
    status: "completed",
    findings: seo,
    score: { pass, fail, notObserved },
    auditScore: { value: scoreValue, version: "v1.1", passedWeight: pass, failedWeight: fail, notApplicable: notObserved },
    recommendations: [
      { title: "Make the offer page canonical", whyItMatters: "A single URL gives search engines one page to rank.", action: "Choose the main offer URL, add a canonical tag and redirect the duplicates.", findingIds: ["canonical_present", "title_duplicate"], priority: "high", requiresDeveloper: false, origin: "ai_generated_from_observed_findings" },
      { title: "Add structured data to the proof pages", whyItMatters: "Search results can then show the offer or the article clearly.", action: "Add Product or Article JSON-LD to the pages that carry the strongest proof.", findingIds: ["structured_data_present"], priority: "high", requiresDeveloper: true, origin: "ai_generated_from_observed_findings" },
      { title: "Write the missing descriptions", whyItMatters: "Snippets should describe the outcome, not repeat page text.", action: "Write one outcome-led meta description per commercial page.", findingIds: ["meta_description_present"], priority: "medium", requiresDeveloper: false, origin: "ai_generated_from_observed_findings" },
      { title: "Fix the mobile form step", whyItMatters: "A form that does not say where it is loses people who are nearly finished.", action: brand.kind === "public" ? "Keep the newsletter labels visible and test the submit state." : "Add a step count and a progress bar to the inquiry form.", findingIds: ["form_accessibility"], priority: "medium", requiresDeveloper: false, origin: "ai_generated_from_observed_findings" },
    ],
    recommendationsMeta: { status: "generated", model: "anthropic/claude-sonnet-4.5", generatedAt: at(now, 6) + 120_000 },
    analysis: {
      headline: brand.copy.seoIssue,
      verdict: `The crawl found a clear, credible ${brand.business.industry.toLowerCase()}. The biggest loss is not traffic: ${brand.copy.constraint}.`,
      scoreExplanation: `${pass} of ${pass + fail} evaluated checks passed. The score is a starting point, not a ranking prediction.`,
      mostCriticalFinding: {
        title: brand.copy.seoIssue,
        whyItMatters: "The strongest proof and the offer are not giving search engines or visitors one clear signal.",
        evidence: brand.copy.contentAngle,
        action: brand.copy.seoAction,
        findingIds: ["canonical_present", "structured_data_present"],
      },
      issues: [
        { title: "The offer page is not canonical", severity: "high", evidence: brand.copy.seoIssue, whyItMatters: "Split authority and an unclear landing page.", action: "Canonicalise the main offer URL and redirect duplicates.", findingIds: ["canonical_present", "title_duplicate"] },
        { title: "Structured data is missing", severity: "high", evidence: "No JSON-LD found on the main offer or proof pages.", whyItMatters: "Search results cannot show the offer or the article clearly.", action: "Add Product or Article JSON-LD.", findingIds: ["structured_data_present"] },
        { title: "The mobile decision path is heavy", severity: "medium", evidence: brand.copy.mobileLeak, whyItMatters: "The promise appears after the price on a phone.", action: "Rewrite the mobile first screen around the promise.", findingIds: ["mobile_viewport"] },
        { title: "The form asks too much too early", severity: "medium", evidence: brand.copy.formLeak, whyItMatters: "The question creates hesitation before value is clear.", action: "Move the budget question after scope.", findingIds: ["form_accessibility"] },
      ],
      risks: [
        "A price-led decision page trains visitors to compare on price alone.",
        "The strongest proof pages do not continue to the offer.",
        "A missing structured-data pass leaves the best pages under-described in search.",
      ],
      whereToWork: [
        { area: "The main offer page", why: "It is the decision page and the duplicate source.", action: brand.copy.seoAction, findingIds: ["canonical_present", "structured_data_present"] },
        { area: "The strongest proof page", why: brand.copy.contentAngle, action: "Add an offer block after the proof and link the two.", findingIds: ["internal_links_present"] },
        { area: "The form", why: "It is the last step before the outcome.", action: brand.copy.formLeak, findingIds: ["form_accessibility"] },
      ],
      nextSteps: [
        "Canonicalise the main offer page and redirect the duplicates.",
        "Add structured data to the offer and proof pages.",
        "Rewrite the mobile first screen around the promise.",
        "Move the form question that creates the most hesitation.",
      ],
    },
    searchVisibility: {
      status: "observed",
      query: `site:${brand.domain.hostname}`,
      results: [
        { title: `${brand.business.name} — ${brand.business.tagline}`, url: brand.project.productionUrl, description: brand.business.description },
        { title: brand.kind === "public" ? "Plans" : "Engagements", url: `${brand.project.productionUrl}${brand.paths.plans}`, description: brand.copy.promise },
        { title: "Journal", url: `${brand.project.productionUrl}${brand.paths.journal}`, description: brand.copy.contentAngle },
      ],
      note: "A small sample from the built-in search provider. It is not a ranking position or an index-status API.",
      checkedAt: at(now, 6),
    },
    pagesCrawled: brand.kind === "public" ? 18 : 22,
    creditsCharged: 1_500,
    fromCache: false,
    startedAt: at(now, 6),
    completedAt: at(now, 6) + 150_000,
    createdAt: at(now, 6),
  }

  const assistantConversations: AssistantConversationDoc[] = [
    {
      id: `assistant_demo_${brand.slug}_seo`,
      userId: brand.user.id,
      businessId: brand.business.id,
      kind: "seo_specialist",
      title: `Why is ${brand.paths.plans} losing people?`,
      messages: [
        { id: `assistant_msg_${brand.slug}_seo_1`, role: "user", content: `Why is ${brand.paths.plans} losing people?`, at: at(now, 4) },
        { id: `assistant_msg_${brand.slug}_seo_2`, role: "assistant", content: `The evidence points to the decision page, not the traffic. ${brand.copy.constraint}. The audit also found ${brand.copy.seoIssue}. Start with ${brand.copy.seoAction}.`, at: at(now, 4) + 20_000 },
      ],
      preview: `The evidence points to the decision page, not the traffic.`,
      messageCount: 2,
      createdAt: at(now, 4),
      updatedAt: at(now, 4) + 20_000,
    },
    {
      id: `assistant_demo_${brand.slug}_analytics`,
      userId: brand.user.id,
      businessId: brand.business.id,
      kind: "analytics_team",
      title: `Which channel brings ${brand.kind === "public" ? "subscribers" : "qualified calls"}?`,
      messages: [
        { id: `assistant_msg_${brand.slug}_analytics_1`, role: "user", content: `Which channel actually brings ${brand.kind === "public" ? "subscribers" : "qualified calls"}, not just visits?`, at: at(now, 3) },
        { id: `assistant_msg_${brand.slug}_analytics_2`, role: "assistant", content: `${brand.copy.channel}. The strongest next move is to use that channel deliberately and add an offer block to ${brand.copy.contentAngle}.`, at: at(now, 3) + 18_000 },
      ],
      preview: brand.copy.channel,
      messageCount: 2,
      createdAt: at(now, 3),
      updatedAt: at(now, 3) + 18_000,
    },
  ]

  const cofounderConversations: CofounderConversationMongoDoc[] = [
    {
      id: `cofounder_demo_${brand.slug}_anchor`,
      userId: brand.user.id,
      activeProjectId: anchor.id,
      title: `Grow ${brand.business.name} ${brand.kind === "public" ? "subscriptions" : "qualified calls"}`,
      messages: [
        { id: `cofounder_msg_${brand.slug}_a1`, role: "user", content: `What should we do next to grow ${brand.kind === "public" ? "subscriptions" : "qualified calls"} without discounting?`, at: at(now, 2) },
        { id: `cofounder_msg_${brand.slug}_a2`, role: "assistant", content: `Fix the decision page before adding traffic. ${brand.copy.constraint}. ${brand.copy.mobileLeak}. I would start with ${brand.copy.promise}, then use ${brand.copy.contentAngle}.`, at: at(now, 2) + 25_000 },
      ],
      projectContextReferences: [],
      preview: `Fix the decision page before adding traffic.`,
      messageCount: 2,
      createdAt: at(now, 2),
      updatedAt: at(now, 2) + 25_000,
    },
    {
      id: `cofounder_demo_${brand.slug}_build`,
      userId: brand.user.id,
      activeProjectId: buildProject.id,
      title: `${brand.build.name} scope`,
      messages: [
        { id: `cofounder_msg_${brand.slug}_b1`, role: "user", content: `What should ${brand.build.name} do first?`, at: at(now, 1) },
        { id: `cofounder_msg_${brand.slug}_b2`, role: "assistant", content: `Ship the one action that answers the current hesitation. ${brand.copy.formLeak}. Keep the first screen calm and one-purpose; do not turn it into a second ${brand.kind === "public" ? "shop" : "portfolio"}.`, at: at(now, 1) + 22_000 },
      ],
      projectContextReferences: [],
      preview: `Ship the one action that answers the current hesitation.`,
      messageCount: 2,
      createdAt: at(now, 1),
      updatedAt: at(now, 1) + 22_000,
    },
  ]

  const suggestion: SeoSuggestionDoc = {
    _id: oid(),
    id: `suggestion_demo_${brand.slug}`,
    businessId: brand.business.id,
    projectId: anchor.id,
    userId: brand.user.id,
    scope: "site",
    request: `Fix ${brand.paths.plans} so more visitors take the next step.`,
    requestKey: `demo_suggestion_${brand.slug}`,
    title: brand.copy.promise,
    status: "completed",
    implementationStatus: "proposed",
    attempts: 1,
    evidence: {
      capturedAt: at(now, 5),
      hostname: brand.domain.hostname,
      verified: true,
      sources: [
        { type: "website_reading", label: "Website read", sourceId: anchor.id, collectedAt: at(now, 12), completeness: "complete" },
        { type: "seo_audit", label: "SEO audit", sourceId: seoAudit.id, collectedAt: seoAudit.createdAt, completeness: "complete" },
        { type: "analytics", label: "Product analytics", sourceId: anchor.id, collectedAt: at(now, 1), windowDays: 30, completeness: "complete" },
        { type: "assessment", label: "Business assessment", sourceId: anchor.id, collectedAt: assessment.generatedAt, completeness: "complete" },
      ],
      opportunities: [
        { id: `opportunity_${brand.slug}_1`, title: brand.copy.constraint, category: "conversion", priority: "high", discovered: new Date(at(now, 5)).toISOString(), evidence: [brand.copy.mobileLeak, brand.copy.formLeak], whyItMatters: "The decision page is where intent is lost.", whatToImprove: brand.copy.promise, pages: [brand.paths.plans], scope: "page" },
        { id: `opportunity_${brand.slug}_2`, title: brand.copy.contentAngle, category: "seo", priority: "medium", discovered: new Date(at(now, 5)).toISOString(), evidence: [brand.copy.seoIssue], whyItMatters: "The strongest proof page does not continue to the offer.", whatToImprove: "Add the matching offer after the proof.", pages: [brand.paths.journal], scope: "page" },
      ],
      analytics: {
        since: at(now, 30),
        lastEventAt: at(now, 0.1),
        windowDays: 30,
        sampled: false,
        sessions: brand.analytics.sessions,
        pageViews: Math.round(brand.analytics.sessions * 2.4),
        visitors: Math.round(brand.analytics.sessions * 0.58),
        conversionRate: Number(((1 / brand.analytics.conversionEvery) * 100).toFixed(1)),
        pages: [
          { path: brand.paths.home, views: Math.round(brand.analytics.sessions * 0.8), visitors: Math.round(brand.analytics.sessions * 0.4), exits: Math.round(brand.analytics.sessions * 0.2), exitRate: 25, conversions: 2, converters: 2, conversionRate: 0.5 },
          { path: brand.paths.plans, views: Math.round(brand.analytics.sessions * 0.42), visitors: Math.round(brand.analytics.sessions * 0.28), exits: Math.round(brand.analytics.sessions * 0.18), exitRate: 54, conversions: 4, converters: 4, conversionRate: 1.4 },
          { path: brand.paths.journal, views: Math.round(brand.analytics.sessions * 0.3), visitors: Math.round(brand.analytics.sessions * 0.18), exits: Math.round(brand.analytics.sessions * 0.08), exitRate: 44, conversions: 1, converters: 1, conversionRate: 0.6 },
        ],
      },
    },
    content: `# ${brand.copy.promise}\n\n## What the evidence says\n- ${brand.copy.constraint}.\n- ${brand.copy.mobileLeak}.\n- ${brand.copy.formLeak}.\n\n## Change the first screen\n1. Lead with ${brand.copy.promise}.\n2. Show ${brand.copy.proof}.\n3. Move the price and the form question below the promise.\n\n## Keep the proof\n- ${brand.copy.contentAngle}.\n- One specific outcome from a real customer.\n\n## Measure\n- The decision-page exit rate.\n- The next-step completion rate.\n- The channel that brings the best outcome, not the most visits.`,
    createdAt: at(now, 5),
    updatedAt: at(now, 4),
    startedAt: at(now, 5),
    completedAt: at(now, 4),
  }

  return {
    kind,
    version: DEMO_SEED_VERSION,
    user: { ...brand.user, isAdmin: false, isDemo: true },
    teammate: { ...brand.teammate, isAdmin: false, isDemo: true },
    plan: { commercialPlanId: brand.plan.commercialPlanId, subscriptionCredits: brand.plan.subscriptionCredits, permanentCredits: brand.plan.permanentCredits },
    business: {
      _id: oid(),
      id: brand.business.id,
      ownerId: brand.user.id,
      name: brand.business.name,
      description: brand.business.description,
      industry: brand.business.industry,
      status: "active",
      legacyProjectId: anchor.id,
      schemaVersion: 1,
      createdAt: at(now, 86),
      updatedAt: at(now, 1),
      teamSettings: {
        seoSpecialist: { name: brand.business.team.seoName, role: brand.business.team.seoRole, tone: "direct", instructions: `Use the ${brand.business.name} evidence. Be specific and calm.`, updatedAt: at(now, 14) },
        analyticsTeam: { name: brand.business.team.analyticsName, role: brand.business.team.analyticsRole, tone: "analytical", instructions: "Lead with the number, then the decision it implies.", updatedAt: at(now, 14) },
        updatedAt: at(now, 14),
        updatedBy: brand.user.id,
      },
      onboarding: { steps: { agent: { completedAt: at(now, 10), completedBy: brand.user.id, source: "manual" }, analytics: { completedAt: at(now, 9), completedBy: brand.user.id, source: "manual" }, seo: { completedAt: at(now, 6), completedBy: brand.user.id, source: "manual" }, launch: { completedAt: at(now, 3), completedBy: brand.user.id, source: "manual" } }, updatedAt: at(now, 3) },
    },
    members: [
      { _id: oid(), id: `member_demo_${brand.slug}_owner`, businessId: brand.business.id, userId: brand.user.id, role: "owner", status: "active", scope: { kind: "all" }, createdAt: at(now, 86), updatedAt: at(now, 86) },
      { _id: oid(), id: `member_demo_${brand.slug}_teammate`, businessId: brand.business.id, userId: brand.teammate.id, role: brand.teammate.role, status: "active", scope: { kind: "all" }, invitedBy: brand.user.id, createdAt: at(now, 30), updatedAt: at(now, 30) },
    ],
    applications: brand.applications.map((application, index) => ({
      _id: oid(),
      id: application.id,
      businessId: brand.business.id,
      name: application.name,
      kind: application.kind,
      primaryUrl: `${brand.project.productionUrl}${application.basePath}`,
      hostname: brand.domain.hostname,
      basePath: application.basePath,
      trustDomain: brand.domain.hostname,
      hostVerified: true,
      connection: { firstSeenAt: at(now, 9), lastSeenAt: at(now, 0.02 + index * 0.01), seenCalls: 8_400 - index * 2_100 },
      ...(index === 0 ? { legacyProjectId: anchor.id } : {}),
      createdAt: at(now, 86),
      updatedAt: at(now, 1),
      archivedAt: null,
    })) as ConnectedApplicationDoc[],
    domain: {
      _id: oid(),
      id: `domain_demo_${brand.slug}`,
      projectId: anchor.id,
      userId: brand.user.id,
      businessId: brand.business.id,
      hostname: brand.domain.hostname,
      canonicalHostname: brand.domain.registrableDomain,
      registrableDomain: brand.domain.registrableDomain,
      submittedUrl: brand.domain.submittedUrl,
      status: "verified",
      method: "html_file",
      fileName: `atai-verify-${brand.slug}.html`,
      tokenGeneration: 1,
      tokenCreatedAt: at(now, 11),
      tokenExpiresAt: now + 30 * DAY,
      verifiedAt: at(now, 10),
      verifiedMethod: "html_file",
      matchesRead: true,
      history: [
        { status: "pending", at: at(now, 11), detail: "Challenge created." },
        { status: "verified", at: at(now, 10), detail: "Verification file found." },
      ],
      createdAt: at(now, 11),
      updatedAt: at(now, 10),
    } as BusinessDomainDoc,
    project: anchor,
    buildProject,
    analyticsEvents,
    buildAnalyticsEvents,
    runtimeUsage,
    demoEarnings,
    seoAudit,
    agents: brand.agents.map((agent, index) => ({
      _id: oid(),
      id: agent.id,
      userId: brand.user.id,
      projectId: anchor.id,
      businessId: brand.business.id,
      kind: agent.kind,
      name: agent.name,
      objective: agent.objective,
      schedule: agent.schedule,
      intervalHours: agent.intervalHours,
      notifyByEmail: true,
      status: "active",
      nextRunAt: now + (index + 1) * 6 * 60 * 60 * 1000,
      lastRunAt: at(now, 0.2 + index * 0.7),
      lastError: null,
      activeRunId: null,
      budget: { maxRunsPerDay: 4, maxCreditsPerDay: 1_200 },
      createdAt: at(now, 60),
      updatedAt: at(now, 0.2 + index * 0.7),
    })) as AutonomousAgentDoc[],
    runs,
    findings,
    snapshots,
    memory: {
      _id: oid(),
      id: `memory_demo_${brand.slug}`,
      userId: brand.user.id,
      projectId: anchor.id,
      businessId: brand.business.id,
      description: `${brand.business.name} — ${brand.business.description}`,
      goals: [`Grow ${brand.kind === "public" ? "subscriptions" : "qualified conversations"} without discounting.`, "Make the first step obvious.", "Keep the team focused on one weekly action."],
      targetAudience: brand.copy.customer,
      products: brand.kind === "public" ? ["Solo plan", "Duo plan", "Table plan"] : ["Diagnostic", "Build", "Partner"],
      priorities: [brand.copy.promise, brand.copy.contentAngle, "Protect the proof."],
      decisions: [
        { at: at(now, 20), text: `Lead with ${brand.copy.promise}.`, source: "founder" },
        { at: at(now, 10), text: "Keep the existing names and do not add a discount.", source: "founder" },
      ],
      constraints: [brand.copy.constraint, "Do not publish a rate card before scope."],
      milestones: [
        { at: at(now, 86), text: "Business connected." },
        { at: at(now, 10), text: "Domain verified." },
        { at: at(now, 6), text: "First SEO audit completed." },
      ],
      createdAt: at(now, 86),
      updatedAt: at(now, 1),
    } as AgentMemoryDoc,
    tasks,
    activity,
    agentEvents,
    sweep,
    growthPurchase: {
      _id: oid(),
      id: `growth_purchase_demo_${brand.slug}`,
      packageId: `growth_package_demo_${brand.slug}`,
      kind: "seo_visibility",
      packageName: "SEO Visibility — 30 days",
      businessId: brand.business.id,
      projectId: anchor.id,
      paidByUserId: brand.user.id,
      creditsPrice: growthCost,
      blogPostCredits: 4,
      seoOptimisations: 3,
      visibilityLiftPercent: 18,
      durationDays: 30,
      promotionEndsAt: now + 18 * DAY,
      blogPostCreditsUsed: 1,
      blogPostCreditsRemaining: 3,
      expertPostIncluded: true,
      expertPostState: "in_progress",
      expertPostDueAt: now + 5 * DAY,
      expertPostDeliveredAt: null,
      status: "paid",
      idempotencyKey: `demo_growth_${brand.slug}`,
      ledgerIdempotencyKey: `demo_growth_ledger_${brand.slug}`,
      chargedAt: at(now, 20),
      createdAt: at(now, 20),
      updatedAt: at(now, 2),
      refundedAt: null,
    } as GrowthPackagePurchaseDoc,
    knowledgeDocuments,
    contentItems,
    subscription,
    creditLedger,
    referralLink,
    assistantConversations,
    cofounderConversations,
    suggestion,
  }
}

export function demoDataset(kind: DemoKind, now = Date.now()): DemoDataset {
  return buildDemoDataset(kind, now)
}


