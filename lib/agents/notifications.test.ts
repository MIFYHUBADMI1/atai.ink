import { beforeEach, describe, expect, it, vi } from "vitest"

import type { AgentRunDoc, AutonomousAgentDoc } from "@/lib/types/autonomous-agents"

const findOne = vi.fn()

vi.mock("@/lib/db/collections", () => ({
  usersCol: async () => ({ findOne }),
}))

const { sendAgentProblemEmail, sendAgentReportEmail } = await import("./notifications")
const { agentProblemEmail, agentReportEmail } = await import("@/lib/email/templates")
const { describeRunTrigger } = await import("./labels")

function agent(overrides: Partial<AutonomousAgentDoc> = {}): AutonomousAgentDoc {
  return {
    id: "agent_1",
    userId: "user_1",
    projectId: "project_1",
    kind: "watch",
    name: "Watch",
    objective: "Watch the business",
    schedule: "daily",
    notifyByEmail: true,
    status: "active",
    nextRunAt: null,
    lastRunAt: null,
    lastError: null,
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  } as AutonomousAgentDoc
}

function run(overrides: Partial<AgentRunDoc> = {}): AgentRunDoc {
  return {
    id: "run_1",
    agentId: "agent_1",
    userId: "user_1",
    projectId: "project_1",
    kind: "watch",
    objective: "Watch the business",
    status: "completed",
    source: "schedule",
    attempt: 1,
    maxAttempts: 2,
    nextAttemptAt: 0,
    createdAt: 1,
    updatedAt: 2,
    ...overrides,
  } as AgentRunDoc
}

const report = {
  summary: "Checkout conversion fell 12%.",
  findings: [{ title: "Checkout drop", severity: "high" as const, detail: "d", evidence: "e" }],
  actions: [{ title: "Fix the checkout step", detail: "d", kind: "fix" as const }],
  sources: {},
} as never

describe("agent notification reasons", () => {
  it("names the schedule, the event or the manual trigger", () => {
    expect(describeRunTrigger("schedule")).toBe("its schedule")
    expect(describeRunTrigger("event", "deployment_completed")).toBe("an event: a deployment finished")
    expect(describeRunTrigger("event", "unknown_event")).toBe("a business event")
    expect(describeRunTrigger("manual")).toBe("a manual run")
  })

  it("puts the reason and the response into the report email", () => {
    const email = agentReportEmail("Ada", "Watch", "Marketly", {
      summary: "Checkout conversion fell 12%.",
      findings: [{ title: "Checkout drop", detail: "The payment step loses 12% of sessions.", severity: "high" }],
      actions: [{ title: "Fix the checkout step", detail: "Start with the payment form." }],
      reportUrl: "https://atai.ink/agents/agent_1?run=run_1",
      dashboardUrl: "https://atai.ink/dashboard",
      trigger: "an event: a deployment finished",
    })
    expect(email.subject).toContain("1 finding")
    expect(email.subject).toContain("1 high priority")
    expect(email.html).toContain("a deployment finished")
    expect(email.html).toContain("Checkout conversion fell 12%.")
    expect(email.html).toContain("Checkout drop")
    expect(email.html).toContain("The payment step loses 12% of sessions.")
    expect(email.html).toContain("High priority")
    expect(email.html).toContain("Open your Atai dashboard")
    expect(email.html).toContain("#ea580c")
    expect(email.html).toContain("https://atai.ink/agents/agent_1?run=run_1")
  })

  it("puts the failure reason and the refund into the problem email", () => {
    const email = agentProblemEmail("Ada", "Watch", "Marketly", {
      kind: "failed",
      reason: "The model timed out after 240s.",
      trigger: "its schedule",
      refunded: true,
      nextStep: "Run it again when you are ready.",
      actionUrl: "https://atai.ink/agents/agent_1",
      actionLabel: "Open the agent",
      dashboardUrl: "https://atai.ink/dashboard",
    })
    expect(email.html).toContain("could not finish")
    expect(email.html).toContain("The model timed out after 240s.")
    expect(email.html).toContain("refunded to your Atai Credits")
    expect(email.html).toContain("Open your Atai dashboard")
  })
})

describe("agent notification delivery", () => {
  beforeEach(() => {
    findOne.mockReset()
    findOne.mockResolvedValue({ email: "ada@example.com", name: "Ada Lovelace" })
  })

  it("emails a scheduled report and an event-triggered report", async () => {
    const send = vi.fn().mockResolvedValue(undefined)
    expect(await sendAgentReportEmail({ run: run(), agent: agent(), projectName: "Marketly", report, send })).toBe(
      "sent",
    )
    expect(await sendAgentReportEmail({
      run: run({ source: "event", trigger: "seo_audit_completed" }),
      agent: agent(),
      projectName: "Marketly",
      report,
      send,
    })).toBe("sent")
    expect(send).toHaveBeenCalledTimes(2)
  })

  it("emails a manual run too, so the report can pull the founder back", async () => {
    const send = vi.fn().mockResolvedValue(undefined)
    expect(
      await sendAgentReportEmail({ run: run({ source: "manual" }), agent: agent(), projectName: "Marketly", report, send }),
    ).toBe("sent")
    expect(send).toHaveBeenCalledTimes(1)
    expect(send.mock.calls[0][0].subject).toContain("1 finding")
  })

  it("respects the per-agent email switch", async () => {
    const send = vi.fn()
    expect(
      await sendAgentReportEmail({
        run: run(),
        agent: agent({ notifyByEmail: false }),
        projectName: "Marketly",
        report,
        send,
      }),
    ).toBe("skipped")
    expect(send).not.toHaveBeenCalled()
  })

  it("emails a final background failure with its refund state", async () => {
    const send = vi.fn().mockResolvedValue(undefined)
    expect(
      await sendAgentProblemEmail({
        agent: agent(),
        projectName: "Marketly",
        kind: "failed",
        reason: "The model timed out.",
        trigger: "its schedule",
        refunded: true,
        run: run({ status: "failed", source: "schedule" }),
        send,
      }),
    ).toBe("sent")
    expect(send).toHaveBeenCalledTimes(1)
  })

  it("emails a manual failure too", async () => {
    const send = vi.fn().mockResolvedValue(undefined)
    expect(
      await sendAgentProblemEmail({
        agent: agent(),
        projectName: "Marketly",
        kind: "failed",
        reason: "The model timed out.",
        trigger: "a manual run",
        run: run({ status: "failed", source: "manual" }),
        send,
      }),
    ).toBe("sent")
    expect(send).toHaveBeenCalledTimes(1)
  })
})
