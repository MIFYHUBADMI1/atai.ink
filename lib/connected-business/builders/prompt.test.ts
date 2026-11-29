import { describe, expect, it } from "vitest"

import type { BusinessAssessment } from "@/lib/types/business-intake"
import type { MirrorProject } from "@/lib/types/project"
import { buildImplementationPrompt, implementationPromptInput } from "./prompt"

const assessment: BusinessAssessment = {
  generatedAt: 1,
  evidence: { websiteAnalysed: true, pagesCrawled: 4, ownerDescription: true, domainVerified: true },
  understanding: "A local bakery selling custom cakes with an outdated order flow.",
  currentPosition: "Strong product, weak online ordering.",
  strengths: [],
  challenges: [],
  growthOpportunities: [],
  technicalOpportunities: [],
  marketingOpportunities: [],
  priorities: [
    {
      title: "Replace the PDF order form with a mobile checkout",
      explanation: "Customers abandon the PDF because it cannot be completed on a phone.",
      whyItMatters: "Every abandoned order is lost revenue.",
      expectedOutcome: "A customer can submit a cake order from a phone in under two minutes.",
      priority: "immediate",
      ataiSection: "Growth",
      route: "/business/biz_1/growth",
      executableNow: true,
    },
    {
      title: "Add pickup reminders",
      explanation: "Customers forget collection times.",
      whyItMatters: "Missed pickups waste stock.",
      expectedOutcome: "Reminder emails go out the day before pickup.",
      priority: "later",
      ataiSection: "Growth",
      route: "/business/biz_1/growth",
      executableNow: false,
    },
  ],
  actionPlan: [{ horizon: "immediate", items: ["Replace the form", "Add a confirmation screen"] }],
  openQuestions: [],
}

describe("buildImplementationPrompt", () => {
  it("turns the chosen priority into a specific implementation brief", () => {
    const prompt = buildImplementationPrompt({
      businessName: "Mira's Cakes",
      siteUrl: "https://mira.example",
      description: "Custom cakes",
      targetCustomers: "Local families",
      objectives: ["increase orders"],
      assessment,
    })

    expect(prompt.title).toContain("Replace the PDF order form")
    expect(prompt.body).toContain("**Replace the PDF order form with a mobile checkout**")
    expect(prompt.body).toContain("Expected outcome: A customer can submit a cake order")
    expect(prompt.body).toContain("Replace the form")
    expect(prompt.body).toContain("## Acceptance checks")
    expect(prompt.body).toContain("## Constraints")
    expect(prompt.body).toContain("Do not change authentication")
    expect(prompt.body).toContain("https://mira.example")
  })

  it("uses the selected priority and marks later work as later", () => {
    const prompt = buildImplementationPrompt({
      businessName: "Mira's Cakes",
      objectives: [],
      assessment,
      priorityIndex: 1,
    })
    expect(prompt.priorityHorizon).toBe("later")
    expect(prompt.priorityTitle).toBe("Add pickup reminders")
  })

  it("uses read-only repository evidence and labels its absence", () => {
    const withRepo = buildImplementationPrompt({
      businessName: "Mira's Cakes",
      objectives: [],
      assessment,
      repositoryContext: "Repository: mira/cakes\n- app/page.tsx\n- package.json",
    })
    expect(withRepo.body).toContain("## Repository evidence (read-only)")
    expect(withRepo.body).toContain("app/page.tsx")

    const withoutRepo = buildImplementationPrompt({ businessName: "Mira's Cakes", objectives: [], assessment })
    expect(withoutRepo.body).toContain("No repository context was available")
    expect(withoutRepo.body).toContain("State assumptions explicitly")
  })

  it("carries repository evidence through the project-facing input", () => {
    const project = {
      id: "p1",
      intake: {
        displayName: "Mira's Cakes",
        website: { url: "https://mira.example" },
        objectives: ["increase_orders"],
        assessment: { result: assessment },
      },
    } as unknown as MirrorProject
    const input = implementationPromptInput({
      project,
      businessName: "Mira's Cakes",
      repositoryContext: "Repository: mira/cakes\n- app/page.tsx",
    })
    expect(input?.repositoryContext).toContain("app/page.tsx")
    expect(buildImplementationPrompt(input!).body).toContain("app/page.tsx")
  })

  it("refuses to invent a task when the assessment has no priorities", () => {
    expect(() =>
      buildImplementationPrompt({
        businessName: "Mira's Cakes",
        objectives: [],
        assessment: { ...assessment, priorities: [] },
      }),
    ).toThrow("no priorities")
  })
})
