import { describe, expect, it } from "vitest"

import { EVENT_ROUTES, eventDedupeKey, routeEventKinds } from "./events"

describe("agent event routing", () => {
  it("wakes only the roles named by the routing table", () => {
    expect(routeEventKinds("deployment_completed")).toEqual(["start", "watch", "brief"])
    expect(routeEventKinds("seo_audit_completed")).toEqual(["optimize", "brief"])
    expect(routeEventKinds("task_completed")).toEqual(["brief", "optimize"])
  })

  it("never broadcasts every role to one event", () => {
    for (const kinds of Object.values(EVENT_ROUTES)) {
      expect(kinds.length).toBeLessThan(5)
    }
  })

  it("coalesces the same event type per project per day", () => {
    const at = Date.parse("2026-12-14T09:00:00.000Z")
    expect(eventDedupeKey("deployment_completed", "project_1", at)).toBe(
      "deployment_completed:project_1:2026-12-14",
    )
    expect(eventDedupeKey("deployment_completed", "project_1", at + 60_000)).toBe(
      eventDedupeKey("deployment_completed", "project_1", at),
    )
    expect(eventDedupeKey("deployment_completed", "project_2", at)).not.toBe(
      eventDedupeKey("deployment_completed", "project_1", at),
    )
  })
})
