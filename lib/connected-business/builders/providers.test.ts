import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const { createIssue } = vi.hoisted(() => ({ createIssue: vi.fn() }))
vi.mock("@/lib/integrations/github/client", () => ({ createIssue }))

import { dispatchToBuilder, validateCursorKey } from "./providers"

const originalFetch = global.fetch

beforeEach(() => {
  createIssue.mockReset()
  process.env.CURSOR_API_BASE_URL = "https://cursor.test"
})

afterEach(() => {
  global.fetch = originalFetch
  delete process.env.CURSOR_API_BASE_URL
})

describe("builder dispatch adapters", () => {
  it("creates a GitHub issue and labels it a handoff", async () => {
    createIssue.mockResolvedValue({ number: 42, html_url: "https://github.com/acme/shop/issues/42", title: "Task" })
    const result = await dispatchToBuilder("github", {
      prompt: "Do the work",
      title: "[Atai] Do the work",
      repoOwner: "acme",
      repoName: "shop",
      githubToken: "gh-token",
    })
    expect(createIssue).toHaveBeenCalledWith("gh-token", "acme", "shop", "[Atai] Do the work", "Do the work")
    expect(result).toEqual({
      kind: "handoff",
      externalId: "42",
      externalUrl: "https://github.com/acme/shop/issues/42",
    })
  })

  it("uses Cursor's v1 agents endpoint and reports direct dispatch", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          agent: { id: "bc-agent-1", status: "ACTIVE" },
          run: { id: "run-1", status: "RUNNING" },
        }),
        {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    )
    global.fetch = fetchMock
    const result = await dispatchToBuilder("cursor", {
      prompt: "Do the work",
      title: "[Atai] Do the work",
      repoOwner: "acme",
      repoName: "shop",
      branch: "main",
      credential: "cursor-key",
      idempotencyKey: "itask_1",
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe("https://cursor.test/v1/agents")
    expect(init.method).toBe("POST")
    expect(String((init.headers as Record<string, string>).Authorization)).toMatch(/^Basic /)
    const body = JSON.parse(String(init.body)) as { repos: Array<{ url: string }>; agentId: string }
    expect(body.repos[0].url).toBe("https://github.com/acme/shop")
    expect(body.agentId).toMatch(/^bc-[0-9a-f-]{36}$/)
    expect(result.kind).toBe("direct")
    expect(result.externalId).toBe("bc-agent-1")
    expect(result.externalRunId).toBe("run-1")
    expect(result.state).toBe("RUNNING")
  })

  it("validates a Cursor key with the documented list-agents endpoint", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ agents: [] }), { status: 200 }))
    global.fetch = fetchMock
    await expect(validateCursorKey("cursor-key")).resolves.toBeUndefined()
    expect(fetchMock).toHaveBeenCalledWith(
      "https://cursor.test/v1/agents?limit=1",
      expect.objectContaining({ method: "GET" }),
    )

    global.fetch = vi.fn().mockResolvedValue(new Response("{}", { status: 401 }))
    await expect(validateCursorKey("bad-key")).rejects.toThrow("Cursor rejected")
  })

  it("gives Lovable an assisted prompt link, not a fake execution", async () => {
    const result = await dispatchToBuilder("lovable", {
      prompt: "Do the work",
      title: "[Atai] Do the work",
      projectUrl: "https://lovable.dev/projects/abc",
    })
    expect(result.kind).toBe("prompt_link")
    expect(result.externalUrl).toContain("https://lovable.dev/projects/abc")
    expect(result.externalUrl).toContain("prompt=Do+the+work")
  })
})
