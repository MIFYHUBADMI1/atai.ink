import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import type { PlanPriority } from "@/lib/connected-business/plan-view"
import { PlanChat } from "./plan-chat"

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}))

const scaffold = [
  "You are the Atai SEO Specialist. Produce a detailed suggestion file, not a short chat reply.",
  "File title: Fix the pricing page",
  "Scope: page · page /pricing · focus conversion",
  "Founder request: Make the pricing page easier to compare.",
  "Evidence sources:",
  "- SEO audit (complete) — five failing checks",
  "<evidence>",
  JSON.stringify({ sources: [{ label: "SEO audit", completeness: "complete" }] }),
  "</evidence>",
  "Return only the suggestion file in Markdown.",
].join("\n")

const priority: PlanPriority = {
  title: "Rewrite the hero",
  explanation: "The hero states what you sell but not who it is for.",
  whyItMatters: "",
  expectedOutcome: "",
  priority: "immediate",
  ataiSection: "Growth",
  href: "/business/biz_1/seo-conversion-audit",
  executableNow: true,
}

const baseProps = {
  businessId: "biz_1",
  initialConversationId: "cc_1",
  priorities: [] as PlanPriority[],
  engineName: "Atai Balanced",
  creditsPerMessage: 15,
  settingsHref: "/settings/ai?next=%2Fbusiness%2Fbiz_1%2Fplan",
  allPrioritiesHref: "/business/biz_1/seo-conversion-audit",
}

describe("PlanChat", () => {
  it("shows the founder's request, not the automated prompt scaffolding", () => {
    const html = renderToStaticMarkup(
      <PlanChat
        {...baseProps}
        initialMessages={[{ id: "m1", role: "user", content: scaffold, at: 1 }]}
      />,
    )

    expect(html).toContain("Make the pricing page easier to compare.")
    expect(html).toContain("Context attached")
    expect(html).not.toContain("You are the Atai SEO Specialist")
    expect(html).not.toContain("Evidence snapshot")
    expect(html).not.toContain("Return only the suggestion file")
  })

  it("renders a persisted pending action as a card, not as a chat line", () => {
    const html = renderToStaticMarkup(
      <PlanChat
        {...baseProps}
        initialMessages={[
          {
            id: "m2",
            role: "assistant",
            content: "",
            at: 2,
            action: {
              kind: "pending_action",
              actionId: "pa_1",
              toolName: "run_business_seo_audit",
              risk: "CONFIRM",
              description: "Run a fresh SEO audit",
              expiresAt: Date.now() + 60_000,
            },
          },
        ]}
      />,
    )

    expect(html).toContain("Run a fresh SEO audit")
    expect(html).toContain("Approve")
    expect(html).toContain("Reject")
  })

  it("offers a Plan this action for a starting point", () => {
    const html = renderToStaticMarkup(
      <PlanChat {...baseProps} priorities={[priority]} initialMessages={[]} />,
    )

    expect(html).toContain("Starting points")
    expect(html).toContain("Rewrite the hero")
    expect(html).toContain("Plan this")
    expect(html).toContain("Now")
  })

  it("states the engine and the price per message", () => {
    const html = renderToStaticMarkup(<PlanChat {...baseProps} initialMessages={[]} />)

    expect(html).toContain("Atai Balanced")
    expect(html).toContain("15 credits per message")
  })

  it("turns a raw project state id into a human label", () => {
    const html = renderToStaticMarkup(
      <PlanChat
        {...baseProps}
        initialMessages={[
          {
            id: "m3",
            role: "assistant",
            content: "Your project is specification_ready.",
            at: 3,
          },
        ]}
      />,
    )

    expect(html).toContain("Specification Ready")
    expect(html).not.toContain("specification_ready")
  })

  it("shows the assessment and audit state in the context rail", () => {
    const html = renderToStaticMarkup(
      <PlanChat
        {...baseProps}
        initialMessages={[]}
        context={{
          assessmentStatus: "Ready · Dec 1, 2026",
          assessmentActionLabel: "Read again",
          assessmentHref: "/business/biz_1/connection",
          hasAssessment: true,
          seoStatus: "6 issues",
          seoActionLabel: "Open audit",
          seoHref: "/business/biz_1/seo-conversion-audit",
          seoState: "complete",
          seoIssueCount: 6,
        }}
      />,
    )

    expect(html).toContain("Ready · Dec 1, 2026")
    expect(html).toContain("6 issues")
    expect(html).toContain("Open audit")
    expect(html).toContain("Read again")
  })
})
