import { LESSON_STAGES, type LessonStage } from "@/lib/lessons/types"

/**
 * Stage-specific founder playbooks.
 *
 * A playbook is a short operating sequence, not another course. Each one names
 * the stage, the outcome, the steps and the evidence that says the stage is
 * done. The content is deliberately code, not AI: it is the same for every
 * founder at that stage, and it must be available even when a model is down.
 *
 * @module lib/playbooks/catalog
 */

export interface PlaybookStep {
  id: string
  title: string
  detail: string
  href?: string
  linkLabel?: string
}

export interface FounderPlaybook {
  id: LessonStage
  stage: LessonStage
  title: string
  summary: string
  outcome: string
  whenToUse: string
  estimatedMinutes: number
  steps: PlaybookStep[]
  checklist: string[]
  cofounderPrompt: string
}

export const FOUNDER_PLAYBOOKS: readonly FounderPlaybook[] = [
  {
    id: "planning",
    stage: "planning",
    title: "Prove the problem before you build",
    summary: "Turn a vague idea into one customer, one painful job, one promise and one paid test.",
    outcome: "A written customer, problem, promise and price — backed by conversations, not assumptions.",
    whenToUse: "Use this before you spend build credits, or whenever the idea still changes every week.",
    estimatedMinutes: 25,
    steps: [
      {
        id: "name-the-customer",
        title: "Name one customer and one painful job",
        detail:
          "Write a single sentence: who has the problem, what they do today, and what it costs them. If you need the word “and” to describe the customer, split the audience.",
      },
      {
        id: "write-the-promise",
        title: "Write the promise in one sentence",
        detail:
          "The promise is the outcome the customer gets, not the feature you plan to ship. Keep it concrete enough that a customer could disagree with it.",
      },
      {
        id: "talk-to-people",
        title: "Talk to 8–12 people who have the job",
        detail:
          "Ask about the last time the problem happened, what they tried, and what they paid or spent time on. Do not ask whether they like your idea.",
        href: "/resources/start/how-to-validate-a-business-idea",
        linkLabel: "Read the validation guide",
      },
      {
        id: "find-the-workaround",
        title: "Find the workaround people already use",
        detail:
          "A spreadsheet, a WhatsApp group, a manual process or a competitor is evidence. Write down what the workaround costs and why it is not good enough.",
      },
      {
        id: "choose-a-paid-test",
        title: "Choose the smallest paid test",
        detail:
          "A pre-order, a deposit, a paid pilot or a concierge version is stronger evidence than a waitlist. Decide what you will ask someone to do, and by when.",
      },
      {
        id: "write-the-build-brief",
        title: "Write the build brief",
        detail:
          "Capture the customer, the promise, the first workflow, the non-goals and the evidence you have. That brief becomes the input to the plan and the build.",
        href: "/new",
        linkLabel: "Start a business",
      },
    ],
    checklist: [
      "I can name the customer without using a category like “small businesses”.",
      "I can describe the problem in the customer's words.",
      "At least five people described the problem without being prompted.",
      "I know what people currently do instead, and what it costs them.",
      "I have one paid test that would change my mind.",
    ],
    cofounderPrompt:
      "Review my planning evidence. Ask me for the customer, the problem, the workaround and the paid test, then tell me the weakest assumption and the next conversation I should have.",
  },
  {
    id: "building",
    stage: "building",
    title: "Ship the smallest version that tests the promise",
    summary: "Lock scope, define done, instrument the first journey, and get a working version in front of real users.",
    outcome: "A working first version that one customer can complete without you in the room.",
    whenToUse: "Use this once the planning evidence is strong enough to build, and again whenever scope starts expanding.",
    estimatedMinutes: 30,
    steps: [
      {
        id: "lock-the-job",
        title: "Lock the one job this version must complete",
        detail:
          "Write the happy path from the customer's first action to the result they came for. Everything not on that path is out of scope for this version.",
        href: "/resources/build/product-requirements",
        linkLabel: "Write product requirements",
      },
      {
        id: "define-done",
        title: "Define what done means for a real user",
        detail:
          "Done is observable: they signed in, completed the job and saw the result. “Looks good” is not a definition of done.",
      },
      {
        id: "instrument-the-journey",
        title: "Instrument the first journey",
        detail:
          "Decide the one activation event and the one conversion event before launch. If you cannot measure the journey, you cannot tell whether the build worked.",
        href: "/analytics",
        linkLabel: "Open analytics",
      },
      {
        id: "prepare-the-launch",
        title: "Prepare the launch basics",
        detail:
          "A working URL, a way to sign in, a way to recover access, a clear empty state and a place for errors. These are part of the job, not polish.",
        href: "/resources/launch/launch-checklist",
        linkLabel: "Use the launch checklist",
      },
      {
        id: "build-the-core",
        title: "Build only the core workflow",
        detail:
          "Add the smallest amount of data, permissions and UI that lets the customer finish the job. Resist every request that does not unblock that path.",
        href: "/projects",
        linkLabel: "Open your projects",
      },
      {
        id: "watch-five-users",
        title: "Watch five real users try it",
        detail:
          "Do not help unless they are blocked. Write down every hesitation and every place they stop. Fix blockers before adding features.",
      },
    ],
    checklist: [
      "The happy path is written down and short.",
      "A real user can complete the job without a call with me.",
      "I can see the activation and conversion events.",
      "Sign-in, recovery and errors have a clear path.",
      "I know the first five people who will test it.",
    ],
    cofounderPrompt:
      "Review my build scope. Ask me for the happy path, the definition of done and the activation event, then cut anything that is not required for one customer to complete the job.",
  },
  {
    id: "live",
    stage: "live",
    title: "Turn first users into a repeatable first sale",
    summary: "Watch real sessions, remove blockers, charge end to end, and learn which promise actually lands.",
    outcome: "A first paying customer, a measured activation path and a list of the blockers that stop the rest.",
    whenToUse: "Use this after the first version is live and before you spend on broad acquisition.",
    estimatedMinutes: 30,
    steps: [
      {
        id: "watch-first-sessions",
        title: "Watch the first sessions",
        detail:
          "Open analytics and read the first journeys end to end. Find where people stop, not just how many arrived.",
        href: "/analytics",
        linkLabel: "Read the journey",
      },
      {
        id: "onboard-manually",
        title: "Onboard the first customers by hand",
        detail:
          "A short call or a personal message is faster than a self-serve funnel at this stage. Learn the language customers use for the problem.",
      },
      {
        id: "fix-blockers",
        title: "Fix blockers before adding features",
        detail:
          "Every person who cannot finish the job is a leak. Fix the three blockers that appear most often before you build anything new.",
      },
      {
        id: "charge-end-to-end",
        title: "Charge someone end to end",
        detail:
          "A payment link is not a payment flow. Test the full path — checkout, receipt, access and refund — before you call the business live.",
        href: "/finances",
        linkLabel: "Open finances",
      },
      {
        id: "measure-the-promise",
        title: "Measure whether the promise landed",
        detail:
          "Compare what customers did with what you promised. If they complete the job but do not return, the promise or the audience is wrong.",
      },
      {
        id: "ask-for-the-next-customer",
        title: "Ask every happy customer for the next one",
        detail:
          "A warm introduction is the cheapest acquisition channel. Ask specifically who else has the same job, not for a generic share.",
        href: "/resources/grow/find-early-customers",
        linkLabel: "Find early customers",
      },
    ],
    checklist: [
      "I have watched at least five real sessions.",
      "I know the top three places people stop.",
      "One customer has paid through the full flow.",
      "I can name the promise that made them try it.",
      "I have asked for a warm introduction.",
    ],
    cofounderPrompt:
      "Review my live evidence. Ask me what the first customers did, where they stopped and what they paid for, then name the one blocker to fix next.",
  },
  {
    id: "growing",
    stage: "growing",
    title: "Double down on the channel that works",
    summary: "Find the acquisition and retention loop that already works, then make it repeatable before adding surface area.",
    outcome: "One channel with a known cost, one retention loop, and a documented operating playbook.",
    whenToUse: "Use this when customers are coming back and you need growth without losing the thing that works.",
    estimatedMinutes: 30,
    steps: [
      {
        id: "find-the-best-channel",
        title: "Find the one channel that already works",
        detail:
          "Rank acquisition by customers and revenue, not impressions. Put 80% of effort into the channel that produced the best customers.",
        href: "/analytics",
        linkLabel: "Compare channels",
      },
      {
        id: "improve-activation",
        title: "Improve activation before acquisition",
        detail:
          "A better first journey compounds every visit. Fix the step where new customers fail before you buy more traffic.",
      },
      {
        id: "test-the-price",
        title: "Test the price with new customers",
        detail:
          "Most early products are underpriced. Test a higher price with new customers while keeping existing promises intact.",
        href: "/finances",
        linkLabel: "Review revenue",
      },
      {
        id: "build-the-return-loop",
        title: "Build the return loop",
        detail:
          "Decide what brings a customer back: a weekly job, a report, a reminder or a new result. Measure the action that predicts retention.",
      },
      {
        id: "document-the-playbook",
        title: "Write down how the business runs",
        detail:
          "Capture the channel, the first journey, the promise, the price and the support path. A playbook is how a good week becomes repeatable.",
        href: "/cofounder",
        linkLabel: "Draft it with the co-founder",
      },
      {
        id: "choose-the-next-hire",
        title: "Choose the next hire or automation",
        detail:
          "Pick the single role or workflow that would double your speed. Hire or automate that before expanding the product line.",
      },
    ],
    checklist: [
      "I know which channel produced the best customers.",
      "Activation is measured and the worst step is identified.",
      "I have tested a price with new customers.",
      "I know which action predicts retention.",
      "The operating playbook is written down.",
    ],
    cofounderPrompt:
      "Review my growth evidence. Ask me for the best channel, activation rate, price and retention signal, then recommend the one loop to double down on.",
  },
] as const

const PLAYBOOK_BY_STAGE = new Map<LessonStage, FounderPlaybook>(
  FOUNDER_PLAYBOOKS.map((playbook) => [playbook.stage, playbook]),
)

export function isPlaybookStage(value: string | undefined): value is LessonStage {
  return Boolean(value && (LESSON_STAGES as readonly string[]).includes(value))
}

export function playbookForStage(stage: LessonStage | undefined): FounderPlaybook {
  return PLAYBOOK_BY_STAGE.get(stage ?? "planning") ?? FOUNDER_PLAYBOOKS[0]!
}

export function playbookHref(stage: LessonStage): string {
  return `/playbooks?stage=${stage}`
}
