import { describe, expect, it } from "vitest"

import {
  AGENT_KINDS,
  MAX_INTERVAL_HOURS,
  MIN_INTERVAL_HOURS,
  isAgentKind,
  isAgentSchedule,
  nextRunAtFor,
  monthlyCostEstimate,
  normalizeIntervalHours,
  runsPerMonth,
  scheduleLabel,
} from "./labels"
import { AGENT_ROLES, agentRole, allowedToolNames, roleCannotDo, roleResponsibilities } from "./registry"
import {
  AGENT_FINDING_STATUSES,
  AGENT_TASK_STATUSES,
  isAgentFindingCategory,
  isAgentFindingStatus,
  isAgentTaskStatus,
} from "./validation"

const HOUR = 60 * 60 * 1000
const WRITE_TOOL = /^(request_|deploy_|publish_|create_|update_|delete_|execute_|build_|connect_|buy_|run_)/

describe("agent labels and schedules", () => {
  it("accepts only known kinds and schedules", () => {
    expect(AGENT_KINDS).toEqual(["start", "scout", "optimize", "watch", "brief"])
    expect(isAgentKind("watch")).toBe(true)
    expect(isAgentKind("auditor")).toBe(false)
    expect(isAgentSchedule("custom")).toBe(true)
    expect(isAgentSchedule("monthly")).toBe(false)
  })

  it("normalizes a custom interval to whole hours inside the allowed window", () => {
    expect(normalizeIntervalHours(24)).toBe(24)
    expect(normalizeIntervalHours("12")).toBe(12)
    expect(normalizeIntervalHours(23.6)).toBe(24)
    expect(normalizeIntervalHours(MIN_INTERVAL_HOURS - 1)).toBeNull()
    expect(normalizeIntervalHours(MAX_INTERVAL_HOURS + 1)).toBeNull()
    expect(normalizeIntervalHours("not-a-number")).toBeNull()
  })

  it("never schedules a manual agent and defaults an invalid custom interval to 24h", () => {
    const from = 1_700_000_000_000
    expect(nextRunAtFor("manual", from)).toBeNull()
    expect(nextRunAtFor("daily", from)).toBe(from + 24 * HOUR)
    expect(nextRunAtFor("hourly", from)).toBe(from + HOUR)
    expect(nextRunAtFor("custom", from, 6)).toBe(from + 6 * HOUR)
    expect(nextRunAtFor("custom", from, 0)).toBe(from + 24 * HOUR)
  })

  it("reads a custom interval back as human copy", () => {
    expect(scheduleLabel("custom", 1)).toBe("Every hour")
    expect(scheduleLabel("custom", 48)).toBe("Every 2 days")
    expect(scheduleLabel("custom", 5)).toBe("Every 5 hours")
    expect(scheduleLabel("daily")).toBe("Every day")
  })

  it("estimates monthly runs and credits from the actual schedule", () => {
    expect(runsPerMonth("manual")).toBe(0)
    expect(runsPerMonth("daily")).toBe(30)
    expect(runsPerMonth("hourly")).toBe(720)
    expect(runsPerMonth("weekly")).toBe(4)
    expect(runsPerMonth("custom", 6)).toBe(120)
    expect(runsPerMonth("custom", 0)).toBe(30)
    expect(monthlyCostEstimate("daily", 250)).toBe(7_500)
    expect(monthlyCostEstimate("manual", 250)).toBe(0)
  })
})

describe("agent roles are read-only", () => {
  it("gives every role a purpose, responsibilities, tools and a cannot-do list", () => {
    for (const kind of AGENT_KINDS) {
      const role = agentRole(kind)
      expect(role.kind).toBe(kind)
      expect(role.purpose.length).toBeGreaterThan(0)
      expect(roleResponsibilities(kind).length).toBeGreaterThan(0)
      expect(roleCannotDo(kind).length).toBeGreaterThan(0)
      expect(role.categories.length).toBeGreaterThan(0)
      expect(allowedToolNames(kind).size).toBeGreaterThan(0)
    }
  })

  it("never lists a write tool for any role", () => {
    for (const kind of AGENT_KINDS) {
      for (const tool of AGENT_ROLES[kind].tools) {
        expect(WRITE_TOOL.test(tool), `${kind} exposes ${tool}`).toBe(false)
      }
    }
  })

  it("lets every role read the team's shared findings", () => {
    for (const kind of AGENT_KINDS) {
      expect(allowedToolNames(kind).has("get_business_findings")).toBe(true)
    }
  })
})

describe("finding and task status validation", () => {
  it("accepts the statuses the routes write", () => {
    expect(isAgentFindingStatus("open")).toBe(true)
    expect(isAgentFindingStatus("resolved")).toBe(true)
    expect(isAgentFindingStatus("deleted")).toBe(false)
    expect(isAgentTaskStatus("awaiting_approval")).toBe(true)
    expect(isAgentTaskStatus("blocked")).toBe(true)
    expect(isAgentTaskStatus("expired")).toBe(true)
    expect(isAgentTaskStatus("running")).toBe(false)
    expect(isAgentFindingCategory("launch_blocker")).toBe(true)
    expect(isAgentFindingCategory("everything")).toBe(false)
  })

  it("keeps the validation lists in step with the status types", () => {
    expect(new Set(AGENT_FINDING_STATUSES).size).toBe(AGENT_FINDING_STATUSES.length)
    expect(new Set(AGENT_TASK_STATUSES).size).toBe(AGENT_TASK_STATUSES.length)
  })
})
