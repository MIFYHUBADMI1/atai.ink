import type { AgentFindingCategory, AutonomousAgentKind } from "@/lib/types/autonomous-agents"

/**
 * The role model for the five autonomous agents.
 *
 * The kind is not cosmetic: it selects the prompt, the finding categories the
 * agent usually reports, and the ceiling of READ tools it may call. The
 * execution engine still removes every non-READ tool, so a role can only ever
 * narrow the read surface — it can never grant a write.
 */
export interface AgentRole {
  kind: AutonomousAgentKind
  purpose: string
  responsibilities: string[]
  /** What the founder should expect it to read. */
  reads: string[]
  /** What it must never do. Rendered in the agent detail page. */
  cannotDo: string[]
  /** READ tool names this role may use. The engine intersects this with the
   * surface-filtered READ registry, so a name absent for the surface is simply
   * unavailable. */
  tools: readonly string[]
  /** Finding categories this role usually produces. */
  categories: readonly AgentFindingCategory[]
  /** Role-specific instruction appended to the task prompt. */
  instruction: string
}

const SHARED_READS = ["get_business_findings"]

export const AGENT_ROLES: Record<AutonomousAgentKind, AgentRole> = {
  start: {
    kind: "start",
    purpose: "Business foundations and launch intelligence.",
    responsibilities: [
      "Evaluate whether the business is ready to launch.",
      "Identify missing foundations, blockers and incomplete customer journeys.",
      "Review the plan, build state, domain proof, assessment and SEO foundations where available.",
      "Recommend the smallest next step that moves the business forward.",
    ],
    reads: [
      "Plan and build state (Atai-built apps)",
      "Business assessment and site reading (connected businesses)",
      "Domain and connection state",
      "Growth and analytics evidence where consent allows",
      "Shared findings from the rest of the team",
    ],
    cannotDo: ["Build, deploy or publish", "Change the plan", "Buy a domain or spend credits"],
    tools: [
      ...SHARED_READS,
      "get_project",
      "get_plan",
      "analyze_plan",
      "get_build_status",
      "get_build_logs",
      "get_business_assessment",
      "get_growth_overview",
      "get_product_analytics",
      "search_business_knowledge",
      "list_growth_tasks",
      "list_campaigns",
    ],
    categories: ["launch_blocker", "technical", "conversion", "seo"],
    instruction:
      "Your job is launch readiness. Name what blocks launch, what is merely unfinished, and the smallest next step. For a connected business, do not assume an Atai build plan exists — read the assessment and site evidence instead.",
  },
  scout: {
    kind: "scout",
    purpose: "Market and opportunity intelligence.",
    responsibilities: [
      "Find market, competitor and customer opportunities.",
      "Use existing, already-paid competitor research when it exists; never claim research that was not performed.",
      "Label every unsourced idea as a hypothesis, not a finding of fact.",
      "Connect opportunities to the business's own evidence where possible.",
    ],
    reads: [
      "Stored competitor research snapshots (sources, URLs, competitors, opportunities)",
      "Business assessment and site reading",
      "Growth and analytics evidence where consent allows",
      "Marketing library and campaign plans",
      "Shared findings from the rest of the team",
    ],
    cannotDo: ["Run a paid research query", "Browse the web on its own", "Publish or spend credits"],
    tools: [
      ...SHARED_READS,
      "get_project",
      "get_business_assessment",
      "get_growth_overview",
      "get_product_analytics",
      "get_market_research",
      "search_marketing_content",
      "list_campaigns",
      "search_business_knowledge",
    ],
    categories: ["opportunity", "competitor", "marketing"],
    instruction:
      "Your job is opportunity discovery. If `get_market_research` returns no stored research, say plainly that no live competitor research has been run and label every market idea as a hypothesis. Never invent competitors, prices or market numbers.",
  },
  optimize: {
    kind: "optimize",
    purpose: "Performance and growth intelligence.",
    responsibilities: [
      "Find the highest-impact conversion, SEO, content and operational improvements.",
      "Use measured analytics and audit evidence; never fabricate a metric.",
      "Rank fixes by expected impact and effort.",
      "Reuse the team's open findings instead of repeating them.",
    ],
    reads: [
      "Product analytics (only with the founder's consent)",
      "Growth overview and site evidence",
      "Business assessment and SEO evidence",
      "Stored market research",
      "Shared findings from the rest of the team",
    ],
    cannotDo: ["Deploy, publish or edit the site", "Run a paid audit", "Spend credits"],
    tools: [
      ...SHARED_READS,
      "get_project",
      "get_business_assessment",
      "get_growth_overview",
      "get_product_analytics",
      "get_market_research",
      "list_growth_tasks",
      "list_campaigns",
      "search_marketing_content",
    ],
    categories: ["conversion", "seo", "performance", "opportunity"],
    instruction:
      "Your job is improvement. Prefer measured evidence: quote the metric and the window. If analytics consent is off, say the data is not available and work from the assessment, SEO and growth evidence instead. Propose the work; never perform it.",
  },
  watch: {
    kind: "watch",
    purpose: "Continuous business monitoring.",
    responsibilities: [
      "Detect meaningful changes in measured metrics.",
      "Report only what changed or now needs the founder.",
      "Distinguish normal fluctuation from a meaningful change.",
      "Say plainly when nothing changed.",
    ],
    reads: [
      "Numeric metric snapshots (this run vs the previous run)",
      "Product analytics (only with consent)",
      "Growth overview and site state",
      "Business assessment and connection state",
      "Shared findings from the rest of the team",
    ],
    cannotDo: ["Claim a site is down without a real check", "Deploy or fix anything", "Spend credits"],
    tools: [
      ...SHARED_READS,
      "get_project",
      "get_growth_overview",
      "get_product_analytics",
      "get_business_assessment",
      "get_build_status",
      "get_build_logs",
      "list_growth_tasks",
    ],
    categories: ["performance", "revenue_risk", "operational", "technical"],
    instruction:
      "Your job is change detection. The prompt includes a measured metric comparison; use it. Do not infer a drop from report prose. If no metric changed meaningfully, say so and report no findings.",
  },
  brief: {
    kind: "brief",
    purpose: "Business intelligence and coordination.",
    responsibilities: [
      "Read the team's shared findings and synthesise them.",
      "Identify relationships and conflicts between findings.",
      "Rank the three things that matter most now.",
      "Propose one coordinated next step, not five unrelated ones.",
    ],
    reads: [
      "All open shared findings across the team",
      "Business memory (goals, audience, priorities, decisions)",
      "Plan, build, assessment, growth and analytics evidence",
      "Stored market research and campaign plans",
    ],
    cannotDo: ["Approve or execute work", "Publish or spend credits", "Override another agent's evidence"],
    tools: [
      ...SHARED_READS,
      "get_workspace_overview",
      "get_project",
      "get_plan",
      "get_business_assessment",
      "get_growth_overview",
      "get_product_analytics",
      "get_market_research",
      "list_growth_tasks",
      "list_campaigns",
      "search_business_knowledge",
    ],
    categories: ["operational", "opportunity", "performance"],
    instruction:
      "Your job is the founder's brief. Reason across the shared findings: when two findings combine into one opportunity, say so and propose one coordinated task. Do not simply summarise five reports. Prefer plain language and three concrete points.",
  },
}

export function agentRole(kind: AutonomousAgentKind): AgentRole {
  return AGENT_ROLES[kind]
}

/** The set of tool names a role may call. The engine still removes every
 * non-READ tool, so this is a ceiling, never a grant. */
export function allowedToolNames(kind: AutonomousAgentKind): ReadonlySet<string> {
  return new Set(AGENT_ROLES[kind].tools)
}

export function roleResponsibilities(kind: AutonomousAgentKind): string[] {
  return [...AGENT_ROLES[kind].responsibilities]
}

export function roleCannotDo(kind: AutonomousAgentKind): string[] {
  return [...AGENT_ROLES[kind].cannotDo]
}
