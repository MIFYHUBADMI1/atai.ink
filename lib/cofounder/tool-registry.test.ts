import { describe, expect, it, vi } from "vitest"

// The repo runs Vitest outside the Next server bundle — mock the server-only
// guard the same way other suites do.
vi.mock("server-only", () => ({}))

import { listTools, getTool, immediateTools, confirmationTools, riskOf } from "./tool-registry"

/**
 * Closed tool-registry tests (spec sections 10, 51, 69). The registry is the
 * explicit allow-list of everything the Co-founder can do; these tests pin
 * its invariants and make sure dangerous capabilities never slip in.
 */

const FORBIDDEN_TOOL_NAMES = [
  "manage_runtime_keys",
  "create_api_key",
  "revoke_api_key",
  "invoke_runtime",
  "manage_secrets",
  "checkout",
  "top_up_credits",
  "change_subscription",
  "grant_credits",
  "reconcile_ledger",
  "admin_stats",
  "admin_users",
  "change_password",
  "manage_sessions",
  "verify_email",
  "delete_all_projects",
]

describe("tool registry — allow-list invariants", () => {
  it("exposes a closed, non-empty registry", () => {
    expect(listTools().length).toBeGreaterThan(0)
    // Registry entries are unique by name.
    const names = listTools().map((t) => t.name)
    expect(new Set(names).size).toBe(names.length)
  })

  it("does not expose any forbidden v1 capability (spec section 51)", () => {
    const names = new Set(listTools().map((t) => t.name))
    for (const forbidden of FORBIDDEN_TOOL_NAMES) {
      expect(names.has(forbidden)).toBe(false)
    }
    // Unregistered lookups can never execute.
    for (const forbidden of FORBIDDEN_TOOL_NAMES) {
      expect(getTool(forbidden)).toBeUndefined()
    }
  })

  it("only knows the exact v1 tool set", () => {
    const expected = new Set([
      "get_workspace_overview",
      "list_projects",
      "get_project",
      "get_project_activity",
      "get_plan",
      "analyze_plan",
      "get_build_status",
      "get_build_logs",
      "get_build_conversation",
      "navigate",
      "get_account_summary",
      "get_credit_costs",
      "get_growth_overview",
      "get_product_analytics",
      "get_business_assessment",
      "get_business_findings",
      "get_market_research",
      "search_business_knowledge",
      "stop_build",
      "propose_plan_update",
      "apply_plan_update",
      "autocomplete_plan",
      "create_project",
      "run_seo_audit",
      "run_business_seo_audit",
      "generate_marketing_copy",
      "search_marketing_content",
      "refine_marketing_content",
      "propose_growth_task",
      "list_growth_tasks",
      "propose_campaign",
      "list_campaigns",
      "request_build",
      "request_followup_edit",
      "request_deploy",
      "delete_project",
    ])
    const actual = new Set(listTools().map((t) => t.name))
    expect(actual).toEqual(expected)
  })
})

describe("tool registry — risk and confirmation invariants", () => {
  it("requires confirmation exactly for CONFIRM and HARD_CONFIRM tools", () => {
    for (const tool of listTools()) {
      const shouldConfirm = tool.risk === "CONFIRM" || tool.risk === "HARD_CONFIRM"
      expect(tool.requiresConfirmation, `${tool.name} risk=${tool.risk}`).toBe(shouldConfirm)
    }
  })

  it("gives every confirmation tool a prepare and executeApproved phase", () => {
    for (const tool of confirmationTools()) {
      expect(typeof tool.prepare, `${tool.name} prepare`).toBe("function")
      expect(typeof tool.executeApproved, `${tool.name} executeApproved`).toBe("function")
      expect(tool.execute, `${tool.name} must not have an immediate execute`).toBeUndefined()
    }
  })

  it("gives every immediate tool an execute phase and no approved execution path", () => {
    for (const tool of immediateTools()) {
      expect(typeof tool.execute, `${tool.name} execute`).toBe("function")
      expect(tool.prepare, `${tool.name} must not have prepare`).toBeUndefined()
      expect(tool.executeApproved, `${tool.name} must not have executeApproved`).toBeUndefined()
    }
  })

  it("keeps destructive/destructive-adjacent tools on HARD_CONFIRM", () => {
    expect(riskOf("delete_project")).toBe("HARD_CONFIRM")
    expect(riskOf("request_build")).toBe("HARD_CONFIRM")
    expect(riskOf("request_followup_edit")).toBe("HARD_CONFIRM")
    expect(riskOf("request_deploy")).toBe("HARD_CONFIRM")
  })

  it("keeps mutation-adjacent but reversible tools at CONFIRM or below", () => {
    expect(riskOf("create_project")).toBe("CONFIRM")
    expect(riskOf("propose_plan_update")).toBe("CONFIRM")
    expect(riskOf("apply_plan_update")).toBe("CONFIRM")
    expect(riskOf("autocomplete_plan")).toBe("CONFIRM")
    expect(riskOf("stop_build")).toBe("LOW_RISK_WRITE")
    expect(riskOf("propose_growth_task")).toBe("CONFIRM")
    expect(riskOf("propose_campaign")).toBe("CONFIRM")
  })

  it("keeps all read tools at READ with no confirmation", () => {
    for (const name of [
      "get_workspace_overview",
      "list_projects",
      "get_project",
      "get_project_activity",
      "get_plan",
      "analyze_plan",
      "get_build_status",
      "get_build_logs",
      "get_build_conversation",
      "navigate",
      "get_account_summary",
      "get_credit_costs",
      "get_growth_overview",
      "get_product_analytics",
      "get_business_assessment",
      "search_business_knowledge",
      "list_growth_tasks",
      "list_campaigns",
    ]) {
      expect(riskOf(name)).toBe("READ")
      expect(getTool(name)?.requiresConfirmation).toBe(false)
    }
  })
})

describe("tool registry — schema hygiene", () => {
  it("gives every tool a zod object schema with descriptions for the model", () => {
    for (const tool of listTools()) {
      expect(tool.description.length, `${tool.name} description`).toBeGreaterThan(20)
      expect(tool.inputSchema, `${tool.name} inputSchema`).toBeTruthy()
      // Stripped schemas — no pass-through of unknown keys. `.partial()` keeps
      // the parse valid for every tool while still exercising the strip.
      const parsed = tool.inputSchema.partial().parse({ rogue: "key" })
      expect(parsed, `${tool.name} strips unknown keys`).not.toHaveProperty("rogue")
    }
  })
})

describe("tool registry — surfaces", () => {
  it("offers exactly one SEO audit tool per surface", () => {
    const build = new Set([...immediateTools("build"), ...confirmationTools("build")].map((t) => t.name))
    const operate = new Set([...immediateTools("operate"), ...confirmationTools("operate")].map((t) => t.name))

    expect(build.has("run_seo_audit")).toBe(true)
    expect(build.has("run_business_seo_audit")).toBe(false)
    expect(operate.has("run_business_seo_audit")).toBe(true)
    expect(operate.has("run_seo_audit")).toBe(false)
    expect(build.has("search_business_knowledge")).toBe(false)
    expect(operate.has("search_business_knowledge")).toBe(true)
  })

  it("hides every build-only tool from the operate surface", () => {
    const operate = new Set([...immediateTools("operate"), ...confirmationTools("operate")].map((t) => t.name))

    for (const name of ["request_build", "request_deploy", "request_followup_edit", "create_project", "delete_project", "get_plan", "propose_plan_update"]) {
      expect(operate.has(name), `${name} must not be offered on the operate surface`).toBe(false)
    }
  })
})
