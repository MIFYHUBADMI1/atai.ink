import { describe, expect, it } from "vitest"

import {
  SEO_SPECIALIST_CHAT_CREDITS,
  isAuditConfirmation,
  isAuditDecline,
  parseSpecialistActions,
  buildSeoSpecialistWorklogSteps,
  seoSpecialistSnapshotLabel,
  seoSpecialistStarterQuestions,
  suggestionRequestFromReply,
} from "./seo-specialist-chat"

describe("seo specialist chat helpers", () => {
  it("prices a message like the Analytics Team", () => {
    expect(SEO_SPECIALIST_CHAT_CREDITS).toBe(20)
  })

  it("tailors the chips to the clicked item", () => {
    const issue = seoSpecialistStarterQuestions({
      id: "issue-0",
      kind: "issue",
      title: "No title tag",
    })
    expect(issue.map((starter) => starter.question)).toContain("How do I fix this in Next.js? Show me the exact change.")
    expect(issue).toHaveLength(3)

    const page = seoSpecialistStarterQuestions({ id: "page---pricing", kind: "page", title: "Pricing", path: "/pricing" })
    expect(page[0].question).toContain("`/pricing`")

    const general = seoSpecialistStarterQuestions(null)
    expect(general[0].question).toBe("Where should I start with this audit?")
  })

  it("labels the drawer subtitle with the site and score", () => {
    expect(seoSpecialistSnapshotLabel("study.atai.ink", 42)).toBe("study.atai.ink · 42/100")
    expect(seoSpecialistSnapshotLabel(null, null)).toBe("this site · no score yet")
  })

  it("names the clicked item in the worklog", () => {
    const steps = buildSeoSpecialistWorklogSteps({
      message: "How do I fix this?",
      hostname: "study.atai.ink",
      context: { id: "issue-0", kind: "issue", title: "No title tag" },
    })
    expect(steps.some((step) => step.label.includes("No title tag"))).toBe(true)
    expect(steps[0].label).toBe("Opening the audit")
  })

  it("turns a reply into a Stage 05 request scoped to the item", () => {
    const page = suggestionRequestFromReply({
      reply: "Add a unique title and a canonical.",
      context: { id: "page---pricing", kind: "page", title: "Pricing", path: "/pricing" },
    })
    expect(page.scope).toBe("page")
    expect(page.pagePath).toBe("/pricing")
    expect(page.request).toContain("Write the Stage 05 file for “Pricing” (/pricing).")
    expect(page.request).toContain("Add a unique title and a canonical.")

    const site = suggestionRequestFromReply({ reply: "Fix robots.", context: null })
    expect(site.scope).toBe("site")
    expect(site.request).toContain("Write the Stage 05 file for the next fix in this audit.")
  })
})

describe("parseSpecialistActions", () => {
  it("separates what the founder reads from what the page does", () => {
    const { text, actions } = parseSpecialistActions(
      [
        "I am opening the diagnosis for you.",
        "",
        "```atai-action",
        '{"type":"open_stage","stage":"diagnose"}',
        "```",
      ].join("\n"),
    )
    expect(text).toBe("I am opening the diagnosis for you.")
    expect(actions).toEqual([{ type: "open_stage", stage: "diagnose" }])
  })

  it("accepts a suggestion and a copy action, and drops unknown ones", () => {
    const { text, actions } = parseSpecialistActions(
      [
        "Creating the file for /pricing.",
        "```atai-action",
        '{"type":"create_suggestion","scope":"page","pagePath":"/pricing","request":"Fix the title and canonical."}',
        "```",
        "```atai-action",
        '{"type":"copy_fix","text":"<title>Pricing</title>"}',
        "```",
        "```atai-action",
        '{"type":"drop_database"}',
        "```",
        "```atai-action",
        "{not json}",
        "```",
      ].join("\n"),
    )
    expect(text).toBe("Creating the file for /pricing.")
    expect(actions).toEqual([
      { type: "create_suggestion", scope: "page", pagePath: "/pricing", request: "Fix the title and canonical." },
      { type: "copy_fix", text: "<title>Pricing</title>" },
    ])
  })

  it("rejects an unknown stage and leaves plain replies untouched", () => {
    expect(parseSpecialistActions('Open it.\n```atai-action\n{"type":"open_stage","stage":"billing"}\n```').actions).toEqual([])
    expect(parseSpecialistActions("Just an answer.").text).toBe("Just an answer.")
  })
})

describe("paid audit confirmation", () => {
  it("lets the model propose a re-run but never run it", () => {
    const proposed = parseSpecialistActions(
      'A fresh crawl will cost credits — confirm below.\n```atai-action\n{"type":"propose_audit_rerun"}\n```',
    )
    expect(proposed.actions).toEqual([{ type: "propose_audit_rerun" }])

    const forced = parseSpecialistActions('```atai-action\n{"type":"run_audit"}\n```')
    expect(forced.actions).toEqual([])
  })

  it("recognises a short, explicit confirmation and a decline", () => {
    for (const yes of ["yes", "Yes!", "confirm", "confirmed", "go ahead", "run it", "ok"]) {
      expect(isAuditConfirmation(yes)).toBe(true)
    }
    for (const no of ["no", "cancel", "not now", "stop"]) {
      expect(isAuditDecline(no)).toBe(true)
    }
    // A question that starts with "yes" is still a question.
    expect(isAuditConfirmation("yes but what does the audit cost in total and why")).toBe(false)
    expect(isAuditConfirmation("confirmed?")).toBe(true)
  })
})
