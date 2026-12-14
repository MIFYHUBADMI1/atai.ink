import { describe, expect, it } from "vitest"

import { DEMO_SEED_VERSION, demoWriteBlocked, isReadOnlyDemo } from "./constants"
import { buildDemoDataset } from "./datasets"

const NOW = Date.UTC(2026, 11, 14, 12, 0, 0)
const DAY = 86_400_000

describe("demo datasets", () => {
  it("seeds two visibly different businesses", () => {
    const publicDemo = buildDemoDataset("public", NOW)
    const privateDemo = buildDemoDataset("private", NOW)

    expect(publicDemo.business.name).not.toBe(privateDemo.business.name)
    expect(publicDemo.domain.hostname).not.toBe(privateDemo.domain.hostname)
    expect(publicDemo.user.id).not.toBe(privateDemo.user.id)
    expect(publicDemo.buildProject.id).not.toBe(privateDemo.buildProject.id)
    expect(publicDemo.analyticsEvents.length).toBeGreaterThan(0)
    expect(privateDemo.analyticsEvents.length).toBeGreaterThan(publicDemo.analyticsEvents.length)
  })

  it("marks both accounts as demo accounts with the current seed version", () => {
    for (const kind of ["public", "private"] as const) {
      const dataset = buildDemoDataset(kind, NOW)
      expect(dataset.version).toBe(DEMO_SEED_VERSION)
      expect(dataset.user.isDemo).toBe(true)
      expect(dataset.user.isAdmin).toBe(false)
      expect(dataset.business.ownerId).toBe(dataset.user.id)
      expect(dataset.project.userId).toBe(dataset.user.id)
      expect(dataset.buildProject.userId).toBe(dataset.user.id)
    }
  })

  it("links only one application to the anchor project", () => {
    for (const kind of ["public", "private"] as const) {
      const dataset = buildDemoDataset(kind, NOW)
      const linked = dataset.applications.filter((application) => application.legacyProjectId)
      expect(linked).toHaveLength(1)
      expect(linked[0]?.legacyProjectId).toBe(dataset.project.id)
    }
  })

  it("keeps the build project off the connected-business surface", () => {
    for (const kind of ["public", "private"] as const) {
      const dataset = buildDemoDataset(kind, NOW)
      expect(dataset.project.businessId).toBe(dataset.business.id)
      expect(dataset.buildProject.businessId).toBeUndefined()
      expect(dataset.buildProject.startingPoint).toBe("from_scratch")
    }
  })

  it("gives the demo account Scale entitlements and the fixed agent cost", () => {
    for (const kind of ["public", "private"] as const) {
      const dataset = buildDemoDataset(kind, NOW)
      expect(dataset.plan.commercialPlanId).toBe("scale")
      expect(dataset.runs.every((run) => run.creditsCharged === 250)).toBe(true)
      expect(dataset.agents.length).toBeGreaterThan(0)
      expect(dataset.tasks.length).toBeGreaterThan(0)
    }
  })

  it("leaves no agent work for a read to pick up and charge", () => {
    for (const kind of ["public", "private"] as const) {
      const dataset = buildDemoDataset(kind, NOW)
      expect(dataset.agentEvents.every((event) => event.status === "dispatched")).toBe(true)
      expect(dataset.runs.every((run) => run.status !== "queued" && run.status !== "running")).toBe(true)
      expect(dataset.agents.every((agent) => agent.nextRunAt === null || agent.nextRunAt > NOW)).toBe(true)
    }
  })

  it("keeps the ledger final balance equal to the account balance", () => {
    for (const kind of ["public", "private"] as const) {
      const dataset = buildDemoDataset(kind, NOW)
      const final = dataset.creditLedger[dataset.creditLedger.length - 1]
      expect(final.balanceAfter).toBe(dataset.plan.subscriptionCredits + dataset.plan.permanentCredits)
    }
  })

  it("writes analytics only inside the demo window and only for the demo projects", () => {
    const dataset = buildDemoDataset("public", NOW)
    const projectIds = new Set([dataset.project.id, dataset.buildProject.id])
    const oldest = NOW - 90 * DAY
    for (const event of [...dataset.analyticsEvents, ...dataset.buildAnalyticsEvents]) {
      expect(projectIds.has(event.projectId)).toBe(true)
      expect(event.timestamp).toBeGreaterThanOrEqual(oldest)
      expect(event.timestamp).toBeLessThanOrEqual(NOW + 60_000)
    }
    expect(dataset.analyticsEvents.some((event) => event.kind === "conversion")).toBe(true)
  })

  it("seeds a best-case runtime and earnings history for both demo projects", () => {
    const dataset = buildDemoDataset("public", NOW)
    const projectIds = new Set([dataset.project.id, dataset.buildProject.id])

    expect(dataset.runtimeUsage.length).toBeGreaterThan(1_000)
    expect(dataset.runtimeUsage.every((row) => projectIds.has(row.projectId))).toBe(true)
    expect(dataset.runtimeUsage.some((row) => row.status === "succeeded")).toBe(true)
    expect(dataset.runtimeUsage.every((row) => row.createdAt <= NOW)).toBe(true)

    expect(dataset.demoEarnings.length).toBeGreaterThan(1_000)
    expect(dataset.demoEarnings.every((row) => projectIds.has(row.projectId))).toBe(true)
    expect(dataset.demoEarnings.every((row) => row.amountMinor > 0 && row.currency === "USD")).toBe(true)
    expect(dataset.demoEarnings.some((row) => row.status === "succeeded")).toBe(true)
  })

  it("keeps the first read, audit and suggestion internally consistent", () => {
    const dataset = buildDemoDataset("private", NOW)
    expect(dataset.project.intake?.website.reading?.capturedAt).toBeTruthy()
    expect(dataset.project.intake?.assessment.status).toBe("completed")
    expect(dataset.seoAudit.status).toBe("completed")
    expect(dataset.seoAudit.auditScore.value).not.toBeNull()
    expect(dataset.suggestion?.evidence.verified).toBe(true)
    expect(dataset.suggestion?.evidence.hostname).toBe(dataset.domain.hostname)
    expect(dataset.knowledgeDocuments.every((document) => document.visibility === "business")).toBe(true)
    expect(dataset.assistantConversations.every((conversation) => conversation.businessId === dataset.business.id)).toBe(true)
  })

  it("keeps the public demo read-only and the private account interactive", () => {
    expect(isReadOnlyDemo("public")).toBe(true)
    expect(isReadOnlyDemo("private")).toBe(false)
    expect(demoWriteBlocked({ method: "POST", pathname: "/api/projects", cookie: "public" })).toBe(true)
    expect(demoWriteBlocked({ method: "GET", pathname: "/api/projects", cookie: "public" })).toBe(false)
    expect(demoWriteBlocked({ method: "POST", pathname: "/api/auth/logout", cookie: "public" })).toBe(false)
    expect(demoWriteBlocked({ method: "POST", pathname: "/api/projects", cookie: "private" })).toBe(false)
  })
})
