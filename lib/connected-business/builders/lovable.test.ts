import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  callMcpTool: vi.fn(),
  openMcpSession: vi.fn(async () => ({ url: "https://mcp.lovable.dev", token: "token" })),
}))

vi.mock("./mcp", () => ({
  openMcpSession: mocks.openMcpSession,
  listMcpTools: vi.fn(async () => [{ name: "send_message" }, { name: "get_message" }]),
  callMcpTool: mocks.callMcpTool,
}))
vi.mock("./secrets", () => ({
  encryptBuilderSecret: (value: string) => `enc:${value}`,
  decryptBuilderSecret: (value: string) => value.replace(/^enc:/, ""),
}))
vi.mock("@/lib/business/access", () => ({ requireBusinessAccess: vi.fn(async () => ({})) }))
vi.mock("@/lib/db/collections", () => ({
  builderConnectionsCol: vi.fn(async () => ({ updateOne: vi.fn(async () => ({ acknowledged: true })) })),
  builderOAuthStatesCol: vi.fn(async () => ({})),
}))

import type { BuilderConnectionDoc } from "@/lib/types/builder"
import { lovableCallbackUrl, lovableDispatch, lovableStatus, startLovableOAuth } from "./lovable"

const connection: BuilderConnectionDoc = {
  id: "bld_lovable",
  businessId: "biz_1",
  provider: "lovable",
  status: "connected",
  connectionType: "mcp_oauth",
  capabilities: ["direct_dispatch", "follow_up", "execution_status", "task_handoff", "prompt_link"],
  lovableProjectId: "project-1",
  lovableAccessToken: "enc:access-token",
  connectedBy: "user_1",
  createdAt: 1,
  updatedAt: 1,
}

beforeEach(() => {
  mocks.callMcpTool.mockReset()
  mocks.openMcpSession.mockClear()
})

describe("Lovable OAuth registration", () => {
  it("uses one stable callback for every business", () => {
    expect(lovableCallbackUrl()).toBe("http://localhost:3000/api/builders/lovable/callback")
  })

  it("surfaces Lovable's registration error instead of a generic message", async () => {
    delete process.env.LOVABLE_MCP_CLIENT_ID
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: "invalid_redirect_uri",
          error_description: "Open dynamic client registration is limited to loopback redirect URIs.",
        }),
        { status: 400, headers: { "content-type": "application/json" } },
      ),
    )
    await expect(
      startLovableOAuth({ businessId: "biz_1", actor: { kind: "user", id: "user_1" } }),
    ).rejects.toThrow("Open dynamic client registration is limited to loopback redirect URIs.")
    fetchMock.mockRestore()
  })
})

describe("Lovable MCP execution", () => {
  it("sends an implementation prompt to the selected project without waiting", async () => {
    mocks.callMcpTool.mockResolvedValueOnce({
      text: JSON.stringify({ message_id: "message-1", response: { status: "running" } }),
      raw: {},
    })
    const result = await lovableDispatch({ connection, prompt: "Build the order form" })
    expect(mocks.callMcpTool).toHaveBeenCalledWith(expect.anything(), "send_message", {
      project_id: "project-1",
      message: "Build the order form",
      wait: false,
    })
    expect(result.externalMessageId).toBe("message-1")
    expect(result.state).toBe("running")
    expect(result.externalTaskUrl).toContain("project-1")
  })

  it("reads the nested Lovable response status", async () => {
    mocks.callMcpTool.mockResolvedValueOnce({
      text: JSON.stringify({ response: { status: "completed", summary: "Done" } }),
      raw: {},
    })
    const result = await lovableStatus({ connection, messageId: "message-1" })
    expect(result).toEqual({ state: "completed", result: "Done" })
  })
})
