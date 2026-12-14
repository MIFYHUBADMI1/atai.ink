import type { ContentItemDoc } from "@/lib/types/db"
import type { AgentFindingDoc, AgentTaskDoc, AutonomousAgentDoc } from "@/lib/types/autonomous-agents"
import type { ConnectedApplicationDoc } from "@/lib/types/business"

import { DEMO_ANALYTICS_SCALE, type DemoKind } from "./constants"

export type Brand = {
  kind: DemoKind
  slug: string
  user: { id: string; email: string; name: string }
  teammate: { id: string; email: string; name: string; role: "admin" | "marketer" | "developer" | "finance" | "viewer" }
  business: {
    id: string
    name: string
    description: string
    industry: string
    tagline: string
    team: { seoName: string; seoRole: string; analyticsName: string; analyticsRole: string }
  }
  domain: { hostname: string; submittedUrl: string; registrableDomain: string }
  project: { id: string; name: string; idea: string; appName: string; productionUrl: string; title: string; description: string; purpose: string }
  build: { id: string; name: string; idea: string; appName: string; productionUrl: string; title: string; description: string; purpose: string }
  applications: Array<{ id: string; name: string; kind: ConnectedApplicationDoc["kind"]; basePath: string }>
  paths: { home: string; shop: string; plans: string; journal: string; account: string; features: string; checkout: string; thanks: string }
  analytics: {
    /** Scaled, customer-facing totals — the demo's best-case headline. */
    sessions: number
    buildSessions: number
    /** The event sample the scaled totals are computed from. */
    sampleSessions: number
    sampleBuildSessions: number
    conversionEvery: number
    revenueMinor: number
    currency: string
  }
  plan: { commercialPlanId: string; planName: string; priceUSD: number; mirrorCredits: number; billingCycle: "monthly" | "annual"; annualCredits?: number; subscriptionCredits: number; permanentCredits: number }
  copy: {
    customer: string
    promise: string
    proof: string
    firstStep: string
    constraint: string
    channel: string
    mobileLeak: string
    formLeak: string
    seoIssue: string
    seoAction: string
    contentAngle: string
  }
  agents: Array<{ id: string; name: string; kind: AutonomousAgentDoc["kind"]; objective: string; schedule: AutonomousAgentDoc["schedule"]; intervalHours?: number }>
  findings: Array<{ id: string; title: string; detail: string; category: AgentFindingDoc["category"]; severity: AgentFindingDoc["severity"]; confidence: AgentFindingDoc["confidence"]; status: AgentFindingDoc["status"]; agentIndex: number; runIndex: number }>
  tasks: Array<{ id: string; title: string; detail: string; kind: AgentTaskDoc["kind"]; risk: AgentTaskDoc["risk"]; status: AgentTaskDoc["status"]; priority: AgentTaskDoc["priority"]; agentIndex: number; runIndex: number; findingIndexes: number[] }>
  knowledge: Array<{ id: string; source: "note" | "upload"; title: string; description: string; fileName?: string; mimeType?: string; text: string }>
  content: Array<{ id: string; title: string; template: ContentItemDoc["template"]; body: string; channel?: string; assetKind?: ContentItemDoc["assetKind"] }>
}

export const PUBLIC_BRAND: Brand = {
  kind: "public",
  slug: "public",
  user: { id: "user_demo_public", email: "demo.public@atai.ink", name: "Nora Bennett" },
  teammate: { id: "user_demo_public_teammate", email: "maya@brewandbloom.demo", name: "Maya Chen", role: "marketer" },
  business: {
    id: "biz_demo_public",
    name: "Brew & Bloom",
    description: "A subscription coffee studio pairing rotating single-origin beans with a guided tasting ritual.",
    industry: "Specialty coffee subscription",
    tagline: "A better morning, one origin at a time.",
    team: { seoName: "Iris", seoRole: "Search and conversion specialist", analyticsName: "Theo", analyticsRole: "Customer analytics lead" },
  },
  domain: { hostname: "brewandbloom.demo.atai.ink", submittedUrl: "https://brewandbloom.demo.atai.ink", registrableDomain: "brewandbloom.demo.atai.ink" },
  project: {
    id: "proj_demo_public_anchor",
    name: "Brew & Bloom",
    idea: "Connect the Brew & Bloom storefront to Atai so the team can see customers, search demand and the subscription funnel in one place.",
    appName: "Brew & Bloom",
    productionUrl: "https://brewandbloom.demo.atai.ink",
    title: "Brew & Bloom",
    description: "A specialty coffee subscription with a guided tasting ritual and a member shop.",
    purpose: "Turn first-time visitors into members who look forward to the next origin.",
  },
  build: {
    id: "proj_demo_public_build",
    name: "Bloom Club member portal",
    idea: "A member portal for Brew & Bloom subscribers: pause or skip a delivery, rate the current origin, and see what is coming next.",
    appName: "Bloom Club",
    productionUrl: "https://bloom-club.demo.atai.ink",
    title: "Bloom Club",
    description: "A calm member portal for managing a coffee subscription and recording tasting notes.",
    purpose: "Give subscribers a reason to stay, and give the team a clear view of retention.",
  },
  applications: [
    { id: "app_demo_public_site", name: "Brew & Bloom storefront", kind: "storefront", basePath: "" },
    { id: "app_demo_public_club", name: "Bloom Club member portal", kind: "customer_portal", basePath: "/club" },
  ],
  paths: { home: "/", shop: "/shop", plans: "/plans", journal: "/journal/brew-guide", account: "/account", features: "/how-it-works", checkout: "/checkout", thanks: "/welcome" },
  analytics: {
    sessions: 340 * DEMO_ANALYTICS_SCALE,
    buildSessions: 92 * DEMO_ANALYTICS_SCALE,
    sampleSessions: 340,
    sampleBuildSessions: 92,
    conversionEvery: 7,
    revenueMinor: 4_900,
    currency: "USD",
  },
  plan: { commercialPlanId: "scale", planName: "Scale", priceUSD: 499.99, mirrorCredits: 1_000_000, billingCycle: "monthly", subscriptionCredits: 870_250, permanentCredits: 15_000 },
  copy: {
    customer: "members who want a better morning without choosing a bag every week",
    promise: "a guided first month, not a permanent commitment",
    proof: "the farm card, the roast date and a recipe for the brew method they chose",
    firstStep: "open the first bag, read the card and try the recommended brew",
    constraint: "the plans page shows the price before it explains the ritual",
    channel: "email converts at 6.8%, more than twice the site average",
    mobileLeak: "mobile checkout completion fell 11% while checkout starts stayed flat",
    formLeak: "the budget question appears before the first-month value is clear",
    seoIssue: "the plans page has no canonical URL and three paths return the same offer",
    seoAction: "canonicalise /plans, rewrite the mobile first screen and add product structured data",
    contentAngle: "the Ethiopia origin guide is the strongest organic entry point",
  },
  agents: [
    { id: "agent_demo_public_watch", name: "Subscription watch", kind: "watch", objective: "Watch the subscription funnel and tell the team when a meaningful number moves.", schedule: "daily" },
    { id: "agent_demo_public_scout", name: "Origin scout", kind: "scout", objective: "Find search and content opportunities around the origins customers already love.", schedule: "weekly" },
    { id: "agent_demo_public_brief", name: "Monday brief", kind: "brief", objective: "Write a short Monday brief that tells the team what changed and what to do next.", schedule: "weekly" },
  ],
  findings: [
    { id: "finding_demo_public_mobile_checkout", title: "Mobile checkout completion fell 11%", detail: "Completed subscriptions dropped while checkout starts held steady, concentrated on mobile after the price block.", category: "conversion", severity: "high", confidence: "measured", status: "open", agentIndex: 0, runIndex: 0 },
    { id: "finding_demo_public_plans_exit", title: "Plans page exit rate is 54%", detail: "Most plans-page exits happen above the first price block.", category: "conversion", severity: "medium", confidence: "measured", status: "investigating", agentIndex: 0, runIndex: 0 },
    { id: "finding_demo_public_journal_links", title: "Journal posts do not link to plans", detail: "The three most-read origin guides have no path to the subscription offer.", category: "seo", severity: "medium", confidence: "measured", status: "open", agentIndex: 1, runIndex: 1 },
    { id: "finding_demo_public_gift_page", title: "No gift-subscription page", detail: "The site has gift cards but no page explaining a gift subscription.", category: "opportunity", severity: "medium", confidence: "sourced", status: "proposed", agentIndex: 1, runIndex: 1 },
    { id: "finding_demo_public_email_channel", title: "Email converts at 6.8%", detail: "Email is the strongest channel and the least used.", category: "marketing", severity: "low", confidence: "measured", status: "open", agentIndex: 0, runIndex: 0 },
    { id: "finding_demo_public_flat_subs", title: "Traffic is up, subscriptions are flat", detail: "Sessions rose 8% while subscriptions stayed flat, so the loss is on the decision page.", category: "revenue_risk", severity: "high", confidence: "measured", status: "open", agentIndex: 2, runIndex: 2 },
  ],
  tasks: [
    { id: "task_demo_public_1", title: "Rewrite the mobile plans first screen", detail: "Lead with the first-month ritual and the pause/skip promise before the price. Keep the existing plan names.", kind: "growth_task", risk: "low", status: "awaiting_approval", priority: "high", agentIndex: 0, runIndex: 0, findingIndexes: [0, 1] },
    { id: "task_demo_public_2", title: "Add plan blocks to the top three journal posts", detail: "Place the matching subscription offer after the tasting notes in each guide.", kind: "content_draft", risk: "low", status: "proposed", priority: "medium", agentIndex: 1, runIndex: 1, findingIndexes: [2] },
    { id: "task_demo_public_3", title: "Draft the gift-subscription page", detail: "Use the existing gift-card demand and the referral offer. Do not publish until reviewed.", kind: "content_draft", risk: "low", status: "approved", priority: "medium", agentIndex: 1, runIndex: 1, findingIndexes: [3] },
  ],
  knowledge: [
    { id: "kdoc_demo_public_voice", source: "note", title: "Brand voice and messaging", description: "How Brew & Bloom sounds in every surface.", text: "Brew & Bloom sounds calm, specific and a little curious. We never call coffee a product; it is an origin, a roast and a morning. Sentences are short. We use sensory language only when it is true: stone fruit, cocoa nib, brown sugar. We do not use urgency language, fake scarcity or exclamation marks. The promise is a better morning, one origin at a time. The first month should feel guided, not committed forever. Pause and skip are part of the promise." },
    { id: "kdoc_demo_public_research", source: "upload", title: "Member interviews, October", description: "Seven short interviews with subscribers who stayed past month three.", fileName: "member-interviews-october.md", mimeType: "text/markdown", text: "Seven members who stayed past month three were asked why. The strongest theme was the ritual: opening the bag, reading the card, trying the recommended brew. Price was rarely the reason to stay. The strongest reason to pause was uncertainty about what would arrive next. Four members said they would use a skip control if it existed. Two asked for a tasting history. One asked for a gift subscription for a parent. Nobody described the journal as marketing; they described it as the reason they trusted the roast." },
    { id: "kdoc_demo_public_launch", source: "note", title: "Launch decisions", description: "Decisions the team has already made.", text: "The team decided to keep the three plan names: Solo, Duo and Table. The first-month discount stays for now, but it must not be the first thing on the page. The member portal is called Bloom Club. The journal is edited by the founder and publishes one origin guide per month. Gift subscriptions are approved as a seasonal test. The referral offer is one free bag for both sides, capped at fifty redemptions." },
  ],
  content: [
    { id: "content_demo_public_hero", title: "Plans page hero", template: "landing_hero", body: "A better morning, one origin at a time.\n\nEvery month, we send one origin we are excited about, a card with the farm and the roast, and a simple brewing recipe. Pause or skip whenever you need. The first month is a guided tasting, not a commitment." },
    { id: "content_demo_public_email", title: "Welcome email, first month", template: "email_welcome", body: "Welcome to Brew & Bloom.\n\nYour first origin is on its way. Inside the box you will find the farm card, the roast date and a recipe for the brew method you chose. Start there. If you want to change your grind, pause a delivery or skip a month, Bloom Club has one button for each.\n\nWe hope the first cup is a good one." },
    { id: "content_demo_public_ad", title: "Gift subscription ad", template: "ad_headline", channel: "instagram", assetKind: "social", body: "Give a better morning.\n\nA three-month Brew & Bloom gift includes three origins, three farm cards and a guided tasting. Pause or skip is always available, even for gifts." },
  ],
}

export const PRIVATE_BRAND: Brand = {
  kind: "private",
  slug: "private",
  user: { id: "user_demo_private", email: "demo.private@atai.ink", name: "Elliot Park" },
  teammate: { id: "user_demo_private_teammate", email: "dana@northstar-studio.demo.atai.ink", name: "Dana Okafor", role: "admin" },
  business: {
    id: "biz_demo_private",
    name: "Northstar Studio",
    description: "A product design studio that helps B2B SaaS teams turn complex workflows into calm, usable products.",
    industry: "B2B product design studio",
    tagline: "Complex products, made calm.",
    team: { seoName: "Sable", seoRole: "Search and positioning specialist", analyticsName: "Ravi", analyticsRole: "Client analytics lead" },
  },
  domain: { hostname: "northstar-studio.demo.atai.ink", submittedUrl: "https://northstar-studio.demo.atai.ink", registrableDomain: "northstar-studio.demo.atai.ink" },
  project: {
    id: "proj_demo_private_anchor",
    name: "Northstar Studio",
    idea: "Connect the Northstar Studio site to Atai so the studio can see which case studies create qualified conversations and where the inquiry flow loses momentum.",
    appName: "Northstar Studio",
    productionUrl: "https://northstar-studio.demo.atai.ink",
    title: "Northstar Studio",
    description: "A product design studio for B2B SaaS teams, with case studies, engagement models and a client portal.",
    purpose: "Turn the studio's strongest case studies into qualified conversations.",
  },
  build: {
    id: "proj_demo_private_build",
    name: "Northstar client portal",
    idea: "A client portal for Northstar engagements: a shared roadmap, weekly decision log, deliverable review and a clear next-step request.",
    appName: "Northstar Portal",
    productionUrl: "https://portal.northstar-studio.demo.atai.ink",
    title: "Northstar Portal",
    description: "A calm client portal for design engagements, with a shared roadmap and decision log.",
    purpose: "Make every engagement feel organised, visible and easy to continue.",
  },
  applications: [
    { id: "app_demo_private_site", name: "Northstar Studio website", kind: "marketing_site", basePath: "" },
    { id: "app_demo_private_portal", name: "Northstar client portal", kind: "customer_portal", basePath: "/portal" },
  ],
  paths: { home: "/", shop: "/work", plans: "/engagements", journal: "/journal/design-systems", account: "/portal", features: "/approach", checkout: "/start", thanks: "/thank-you" },
  analytics: {
    sessions: 520 * DEMO_ANALYTICS_SCALE,
    buildSessions: 140 * DEMO_ANALYTICS_SCALE,
    sampleSessions: 520,
    sampleBuildSessions: 140,
    conversionEvery: 9,
    revenueMinor: 18_000,
    currency: "USD",
  },
  plan: { commercialPlanId: "scale", planName: "Scale", priceUSD: 4_999.99, mirrorCredits: 12_000_000, billingCycle: "annual", annualCredits: 12_000_000, subscriptionCredits: 11_541_000, permanentCredits: 50_000 },
  copy: {
    customer: "B2B SaaS teams with a complex workflow and a product that feels harder than the work",
    promise: "a two-week Diagnostic that maps the work before anyone promises a redesign",
    proof: "case studies that name the workflow, the constraint and the result",
    firstStep: "map the workflow, name the constraint and agree on the smallest useful change",
    constraint: "the engagement models are buried below the case studies",
    channel: "referral calls convert at 9.4%, the strongest channel by far",
    mobileLeak: "qualified calls from organic case-study pages fell 14% week over week",
    formLeak: "the budget question appears before scope, and 31% of form starts leave there",
    seoIssue: "case studies have no canonical URL and no Article structured data",
    seoAction: "canonicalise every case study, add Article JSON-LD and move the budget question after scope",
    contentAngle: "the design-system case study is the strongest organic entry point",
  },
  agents: [
    { id: "agent_demo_private_watch", name: "Pipeline watch", kind: "watch", objective: "Watch the inquiry pipeline and tell the studio when a qualified segment moves.", schedule: "daily" },
    { id: "agent_demo_private_scout", name: "Positioning scout", kind: "scout", objective: "Find the search and proof opportunities around the studio's strongest case studies.", schedule: "weekly" },
    { id: "agent_demo_private_brief", name: "Monday brief", kind: "brief", objective: "Write a short Monday brief that tells the studio what changed and what to do next.", schedule: "weekly" },
  ],
  findings: [
    { id: "finding_demo_private_organic_calls", title: "Organic qualified calls fell 14%", detail: "Qualified calls from organic case-study pages dropped while referral stayed strong.", category: "conversion", severity: "high", confidence: "measured", status: "open", agentIndex: 0, runIndex: 0 },
    { id: "finding_demo_private_budget_step", title: "Inquiry form budget step loses 31%", detail: "Nearly a third of prospects who start the form leave at the budget question.", category: "conversion", severity: "high", confidence: "measured", status: "investigating", agentIndex: 0, runIndex: 0 },
    { id: "finding_demo_private_design_system", title: "Design-system case study is the best entry", detail: "It brings 21% of organic sessions and the highest scroll depth.", category: "seo", severity: "low", confidence: "measured", status: "open", agentIndex: 1, runIndex: 1 },
    { id: "finding_demo_private_audit_page", title: "No page targets 'design system audit'", detail: "The term appears in search referrals but has no dedicated page.", category: "opportunity", severity: "medium", confidence: "sourced", status: "proposed", agentIndex: 1, runIndex: 1 },
    { id: "finding_demo_private_case_links", title: "Case studies do not link to engagements", detail: "The top three case studies have no path to the engagement models.", category: "conversion", severity: "medium", confidence: "measured", status: "open", agentIndex: 1, runIndex: 1 },
    { id: "finding_demo_private_referral", title: "Referral calls convert at 9.4%", detail: "Referral traffic is the strongest channel and the smallest source of sessions.", category: "marketing", severity: "low", confidence: "measured", status: "open", agentIndex: 0, runIndex: 0 },
  ],
  tasks: [
    { id: "task_demo_private_1", title: "Move the budget question after scope", detail: "Ask for the engagement model first, then a range. Keep the rest of the form unchanged.", kind: "growth_task", risk: "low", status: "awaiting_approval", priority: "high", agentIndex: 0, runIndex: 0, findingIndexes: [1] },
    { id: "task_demo_private_2", title: "Add an engagement block to the design-system case study", detail: "Place the matching model after the outcome and before the next case study.", kind: "content_draft", risk: "low", status: "proposed", priority: "medium", agentIndex: 1, runIndex: 1, findingIndexes: [2, 4] },
    { id: "task_demo_private_3", title: "Draft the design-system audit page", detail: "Use the existing search demand and the studio's diagnostic method. Do not publish until reviewed.", kind: "content_draft", risk: "low", status: "approved", priority: "medium", agentIndex: 1, runIndex: 1, findingIndexes: [3] },
  ],
  knowledge: [
    { id: "kdoc_demo_private_voice", source: "note", title: "Studio voice and positioning", description: "How Northstar sounds and what it refuses to say.", text: "Northstar Studio sounds calm, precise and generous. We explain complex workflows in plain language. We do not use agency language: no bespoke solutions, no digital transformation, no we are passionate. We say what we made, what changed and what the client learned. We sell a partnership, not a deliverable. The first two weeks are a diagnosis: we map the workflow, name the constraint and agree on the smallest useful change. We never promise a redesign before we understand the work." },
    { id: "kdoc_demo_private_research", source: "upload", title: "Client buying interviews, Q4", description: "Eight interviews with clients who signed after reading a case study.", fileName: "client-buying-interviews-q4.md", mimeType: "text/markdown", text: "Eight clients who signed after reading a case study were asked what made them book. The strongest theme was recognition: the case study described a workflow they recognised, not a visual style. Six said the engagement models were hard to find. Five said the budget question felt premature. Four wanted to see how the studio works week to week. Three had already decided before the call, based on the case study and the approach page. Nobody asked for a lower price; they asked for a clearer scope." },
    { id: "kdoc_demo_private_decisions", source: "note", title: "Positioning decisions", description: "Decisions the studio has already made.", text: "The studio will keep three engagement models: Diagnostic, Build and Partner. The Diagnostic is the entry point and must be visible above the case studies. The portal is called Northstar Portal. Case studies must name the workflow, the constraint and the result. The studio will not publish a rate card; it will publish a scope-first inquiry flow. The referral one-pager is approved as a test. The design-system audit is the first new content bet." },
  ],
  content: [
    { id: "content_demo_private_hero", title: "Engagements page hero", template: "landing_hero", body: "Complex products, made calm.\n\nWe help B2B SaaS teams turn a difficult workflow into a product people can use. Start with a two-week Diagnostic: we map the work, name the constraint and agree on the smallest useful change." },
    { id: "content_demo_private_email", title: "Welcome email, new inquiry", template: "email_welcome", body: "Thanks for starting a conversation with Northstar.\n\nWe read every inquiry ourselves. If your workflow is a fit, we will send a short note with the engagement model we think fits and the first two weeks we would propose. If it is not a fit, we will say so and point you somewhere better.\n\nYou can reply to this email with anything we should know before we talk." },
    { id: "content_demo_private_ad", title: "Design-system audit post", template: "ad_headline", channel: "linkedin", assetKind: "social", body: "Your design system is not a component library.\n\nIt is the set of decisions your team makes under pressure. We published the diagnostic we use with B2B SaaS teams: the five questions, the artefacts we read and the smallest useful change." },
  ],
}

export const BRANDS: Record<DemoKind, Brand> = { public: PUBLIC_BRAND, private: PRIVATE_BRAND }
