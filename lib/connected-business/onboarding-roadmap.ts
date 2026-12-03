/**
 * The post-connection "Getting started" roadmap.
 *
 * Connecting a business proves the site and the handshake. It does not make
 * Atai useful on its own — analytics, goals and the work that follows are what
 * turn a connection into a co-founder that can advise. This module is the pure
 * model behind that journey: nine steps, their order, and which one is done.
 *
 * Completion is derived from evidence, never asserted. Step 1 is finished the
 * moment the roadmap is reachable (the connection handshake is what unlocks
 * it). Step 2 is finished when Atai has recorded an analytics event, or when
 * the founder marks it complete by hand. Step 3 is finished when a completed
 * SEO audit exists, or when the founder marks it complete by hand. Step 4 is
 * the growth step: it is finished when a growth package has been bought (the
 * founder has committed to the marketing work) or a post has been submitted for
 * review — a draft nobody finished is not a published post — or when the
 * founder marks it complete by hand. The remaining steps are placeholders
 * until each one is specified; they never mark themselves done.
 */

export type RoadmapStepState = "completed" | "current" | "upcoming"

/** The working surface a step opens, when it has one. */
export type RoadmapStepAction = "analytics" | "seo" | "growth"

export interface RoadmapStep {
  id: string
  number: number
  title: string
  description: string
  state: RoadmapStepState
  /** The working surface this step opens, when it has one. */
  action?: RoadmapStepAction
  /** A step whose logic has not been specified yet. Rendered, not clickable. */
  placeholder?: boolean
}

export interface OnboardingRoadmap {
  steps: RoadmapStep[]
  completed: number
  total: number
  /** The step the founder should act on next, or null when nothing is left. */
  currentId: string | null
}

// Placeholder titles for the steps after the first post. Replaced as each one
// is specified.
const PLACEHOLDER_STEPS: Array<{ id: string; title: string }> = [
  { id: "plan", title: "Review your co-founder's plan" },
  { id: "money", title: "Connect your money view" },
  { id: "team", title: "Invite your team" },
  { id: "automations", title: "Automate a workflow" },
  { id: "measure", title: "Measure and iterate" },
]

/** Every step id the roadmap knows. Writes validate against this so a request
 *  can never invent a step key on the business document. */
export const ROADMAP_STEP_IDS = [
  "agent",
  "analytics",
  "seo",
  "launch",
  ...PLACEHOLDER_STEPS.map((step) => step.id),
] as const

export function isRoadmapStepId(id: string): id is (typeof ROADMAP_STEP_IDS)[number] {
  return (ROADMAP_STEP_IDS as readonly string[]).includes(id)
}

const PLACEHOLDER_DESCRIPTION = "Coming soon — this step opens once the one before it is finished."

export function buildOnboardingRoadmap(input: {
  analyticsReady: boolean
  /** True when a completed SEO audit exists for the business. */
  seoReady?: boolean
  /** True when a post has been submitted for review — the founder finished one. */
  firstPostReady?: boolean
  /** True when the business has bought a growth package. */
  growthPackageReady?: boolean
  /** Steps a founder marked complete by hand, stored on the business. */
  completedStepIds?: readonly string[]
}): OnboardingRoadmap {
  const marked = new Set(input.completedStepIds ?? [])
  const analyticsDone = input.analyticsReady || marked.has("analytics")
  const seoDone = input.seoReady === true || marked.has("seo")
  const growthDone = input.growthPackageReady === true || input.firstPostReady === true || marked.has("launch")
  const steps: RoadmapStep[] = [
    {
      id: "agent",
      number: 1,
      title: "Onboard your AI agent",
      description: "Your application is connected to Atai, so your co-founder can see the business it is advising.",
      state: "completed",
    },
    {
      id: "analytics",
      number: 2,
      title: "Onboard Atai Analytics",
      description:
        "Install the browser snippet and the SDK so Atai can see which pages people reach, where they stop and what they press.",
      state: analyticsDone ? "completed" : "current",
      action: "analytics",
    },
    {
      id: "seo",
      number: 3,
      title: "Run SEO tests & optimizations",
      description:
        "Crawl the live site, sample what search returns, and combine both with Atai Analytics. Every weak page gets a plain-language reason and a fix prompt.",
      state: seoDone ? "completed" : analyticsDone ? "current" : "upcoming",
      action: "seo",
    },
    {
      // The id stays "launch": founders who marked the old campaign step by
      // hand keep that mark, and the stored value is still a known step.
      id: "launch",
      number: 4,
      title: "Grow your visibility and customers",
      description:
        "Grow the number of people who find, trust and buy from you. Choose search visibility — blog posts for the Atai blog, search-engine optimisation and, on some packages, an article from the Atai team — or a wider audience with ad packages prepared and run by Atai's team.",
      state: growthDone ? "completed" : seoDone ? "current" : "upcoming",
      action: "growth",
    },
    ...PLACEHOLDER_STEPS.map((step, index) => ({
      id: step.id,
      number: index + 5,
      title: step.title,
      description: PLACEHOLDER_DESCRIPTION,
      state: (marked.has(step.id) ? "completed" : "upcoming") as RoadmapStepState,
      placeholder: true,
    })),
  ]

  const completed = steps.filter((step) => step.state === "completed").length
  const current = steps.find((step) => step.state === "current")

  return {
    steps,
    completed,
    total: steps.length,
    currentId: current?.id ?? null,
  }
}

