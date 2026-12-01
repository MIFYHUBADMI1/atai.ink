import { describe, expect, it } from "vitest"

import type { BuilderDashboard } from "@/lib/connected-business/builders/service"

import { reuseBuilder, reuseRows, sameValue } from "./reconcile"

interface Row {
  id: string
  name: string
  updatedAt: number
}

function row(id: string, name = id, updatedAt = 1): Row {
  return { id, name, updatedAt }
}

describe("sameValue", () => {
  it("treats equal primitives and references as the same", () => {
    expect(sameValue(1, 1)).toBe(true)
    expect(sameValue("a", "a")).toBe(true)
    expect(sameValue(null, null)).toBe(true)
    const shared = { a: 1 }
    expect(sameValue(shared, shared)).toBe(true)
  })

  it("compares nested objects and arrays by value", () => {
    expect(sameValue({ a: [1, { b: 2 }] }, { a: [1, { b: 2 }] })).toBe(true)
    expect(sameValue({ a: [1, { b: 2 }] }, { a: [1, { b: 3 }] })).toBe(false)
    expect(sameValue([1, 2], [1, 2, 3])).toBe(false)
  })

  it("compares dates by instant, not by shape", () => {
    expect(sameValue(new Date(1), new Date(1))).toBe(true)
    expect(sameValue(new Date(1), new Date(2))).toBe(false)
  })

  it("does not confuse a missing key with an undefined one", () => {
    expect(sameValue({ a: 1 }, { a: 1, b: 2 })).toBe(false)
    expect(sameValue({ a: 1 }, { a: 1, b: undefined })).toBe(false)
  })
})

describe("reuseRows", () => {
  it("keeps the array and every row when nothing changed", () => {
    const previous = [row("a"), row("b")]
    const next = [row("a"), row("b")]

    const merged = reuseRows(previous, next, (item) => item.id)

    expect(merged).toBe(previous)
    expect(merged[0]).toBe(previous[0])
    expect(merged[1]).toBe(previous[1])
  })

  it("replaces only the row that changed", () => {
    const previous = [row("a"), row("b")]
    const next = [row("a"), row("b", "renamed")]

    const merged = reuseRows(previous, next, (item) => item.id)

    expect(merged).not.toBe(previous)
    expect(merged[0]).toBe(previous[0])
    expect(merged[1]).toBe(next[1])
  })

  it("adds a new row without disturbing the existing ones", () => {
    const previous = [row("a")]
    const next = [row("a"), row("b")]

    const merged = reuseRows(previous, next, (item) => item.id)

    expect(merged).toHaveLength(2)
    expect(merged[0]).toBe(previous[0])
    expect(merged[1]).toBe(next[1])
  })

  it("keeps row identity but rebuilds the array when the order changed", () => {
    const previous = [row("a"), row("b")]
    const next = [row("b"), row("a")]

    const merged = reuseRows(previous, next, (item) => item.id)

    expect(merged).not.toBe(previous)
    expect(merged[0]).toBe(previous[1])
    expect(merged[1]).toBe(previous[0])
  })

  it("refuses to reuse when identities repeat", () => {
    const previous = [row("a"), row("a")]
    const next = [row("a"), row("a")]

    const merged = reuseRows(previous, next, (item) => item.id)

    expect(merged).toBe(next)
  })

  it("keeps an empty array stable and clears a non-empty one", () => {
    const empty: Row[] = []
    expect(reuseRows(empty, [], (item) => item.id)).toBe(empty)
    expect(reuseRows([row("a")], [], (item) => item.id)).toEqual([])
  })
})

function dashboard(taskName: string): BuilderDashboard {
  return {
    connections: [{ id: "bld_1", provider: "github", connectedAt: 1 } as BuilderDashboard["connections"][number]],
    priorities: [{ index: 0, title: "Ship it", priority: "immediate", explanation: "Now." }],
    prompt: { title: "t", body: "b", priorityTitle: "p", priorityHorizon: "immediate" },
    tasks: [
      {
        id: "task_1",
        connectionId: "bld_1",
        provider: "github",
        title: taskName,
        businessObjective: "o",
        expectedImpact: "i",
        priority: "immediate",
        status: "approved",
        approvalStatus: "approved",
        implementationPrompt: "Do the thing.",
        createdAt: 1,
        updatedAt: taskName === "Ship it" ? 1 : 2,
      },
    ],
    githubConnected: true,
    costs: { promptCost: 10, taskCost: 25 },
    lovableOAuth: { callbackUrl: "https://atai.ink/cb", scopes: [] },
    providers: [],
  }
}

describe("reuseBuilder", () => {
  it("keeps the dashboard and every row when nothing changed", () => {
    const previous = dashboard("Ship it")
    const merged = reuseBuilder(previous, dashboard("Ship it"))

    expect(merged).toBe(previous)
  })

  it("rebuilds only what changed", () => {
    const previous = dashboard("Ship it")
    const next = dashboard("Ship it, but mobile")
    const merged = reuseBuilder(previous, next)!

    expect(merged).not.toBe(previous)
    expect(merged.connections).toBe(previous.connections)
    expect(merged.priorities).toBe(previous.priorities)
    expect(merged.tasks[0]).toBe(next.tasks[0])
  })

  it("passes through a null on either side", () => {
    const previous = dashboard("Ship it")
    expect(reuseBuilder(null, previous)).toBe(previous)
    expect(reuseBuilder(previous, null)).toBeNull()
  })
})
