import { afterEach, describe, expect, it, vi } from "vitest"

import { callMcpTool, listMcpTools, openMcpSession } from "./mcp"

function json(body: unknown, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json", ...headers },
  })
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("MCP streamable HTTP client", () => {
  it("initializes a session, lists tools and calls one tool", async () => {
    const calls: Array<{ body: Record<string, unknown>; headers: Record<string, string> }> = []
    const fetchMock = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>
      calls.push({ body, headers: (init?.headers ?? {}) as Record<string, string> })
      if (body.method === "initialize") {
        return json(
          { jsonrpc: "2.0", id: 1, result: { protocolVersion: "2025-03-26" } },
          { "mcp-session-id": "session-1" },
        )
      }
      if (body.method === "notifications/initialized") return new Response(null, { status: 202 })
      if (body.method === "tools/list") {
        return json({ jsonrpc: "2.0", id: 2, result: { tools: [{ name: "list_projects" }] } })
      }
      return json({
        jsonrpc: "2.0",
        id: 3,
        result: { content: [{ type: "text", text: "{\"projects\":[]}" }] },
      })
    })
    vi.stubGlobal("fetch", fetchMock)

    const session = await openMcpSession({ url: "https://mcp.example", token: "token-1" })
    expect(session.sessionId).toBe("session-1")
    expect(session.protocolVersion).toBe("2025-03-26")

    expect(await listMcpTools(session)).toEqual([{ name: "list_projects" }])
    expect(await callMcpTool(session, "list_projects", {})).toEqual({
      text: "{\"projects\":[]}",
      raw: { content: [{ type: "text", text: "{\"projects\":[]}" }] },
    })

    expect(calls[0].headers.Authorization).toBe("Bearer token-1")
    expect(calls[2].headers["Mcp-Session-Id"]).toBe("session-1")
    expect(calls[2].headers["MCP-Protocol-Version"]).toBe("2025-03-26")
  })

  it("surfaces an expired authorization as a reconnectable error", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("no", { status: 401 })))
    await expect(openMcpSession({ url: "https://mcp.example", token: "expired" })).rejects.toThrow(
      "Reconnect Lovable",
    )
  })
})
