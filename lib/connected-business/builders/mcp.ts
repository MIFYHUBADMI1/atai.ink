import "server-only"

/**
 * Minimal MCP Streamable HTTP client. Atai uses it only for Lovable's hosted
 * MCP server: initialize a session, discover tools, call one tool. No package
 * dependency and no long-lived browser session.
 */
export interface McpSession {
  url: string
  token: string
  sessionId?: string
  protocolVersion?: string
}

export class McpError extends Error {
  constructor(
    message: string,
    readonly status = 502,
  ) {
    super(message)
  }
}

function headers(session: McpSession): Record<string, string> {
  return {
    Authorization: `Bearer ${session.token}`,
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
    ...(session.sessionId ? { "Mcp-Session-Id": session.sessionId } : {}),
    ...(session.protocolVersion ? { "MCP-Protocol-Version": session.protocolVersion } : {}),
  }
}

async function parseBody(response: Response): Promise<Record<string, unknown>> {
  const contentType = response.headers.get("content-type") ?? ""
  if (contentType.includes("text/event-stream")) {
    const text = await response.text()
    const messages = text
      .split("\n")
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trim())
      .filter(Boolean)
    for (let index = messages.length - 1; index >= 0; index -= 1) {
      try {
        const parsed = JSON.parse(messages[index]) as Record<string, unknown>
        if ("result" in parsed || "error" in parsed) return parsed
      } catch {
        // keep looking; a stream can include non-JSON keepalives
      }
    }
    throw new McpError("Lovable returned an unreadable MCP stream.")
  }
  if (contentType.includes("application/json")) {
    return (await response.json()) as Record<string, unknown>
  }
  const text = await response.text()
  try {
    return JSON.parse(text) as Record<string, unknown>
  } catch {
    throw new McpError("Lovable returned an unreadable MCP response.")
  }
}

function unwrap(payload: Record<string, unknown>) {
  const error = payload.error as { message?: string; code?: number } | undefined
  if (error) throw new McpError(error.message ?? `MCP error ${error.code ?? "unknown"}`, 502)
  return payload.result
}

async function post(session: McpSession, payload: Record<string, unknown>): Promise<Response> {
  const response = await fetch(session.url, {
    method: "POST",
    headers: headers(session),
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(45_000),
  })
  if (response.status === 401 || response.status === 403) {
    throw new McpError("Lovable authorization expired. Reconnect Lovable.", 401)
  }
  if (!response.ok) throw new McpError(`Lovable MCP request failed (${response.status}).`, 502)
  return response
}

export async function openMcpSession(input: { url: string; token: string }): Promise<McpSession> {
  const session: McpSession = { ...input, protocolVersion: "2025-03-26" }
  const response = await post(session, {
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: {
      protocolVersion: session.protocolVersion,
      capabilities: {},
      clientInfo: { name: "Atai", version: "1.0" },
    },
  })
  const sessionId = response.headers.get("mcp-session-id")
  if (sessionId) session.sessionId = sessionId
  const body = await parseBody(response)
  const result = unwrap(body) as { protocolVersion?: string } | undefined
  if (result?.protocolVersion) session.protocolVersion = result.protocolVersion
  await post(session, { jsonrpc: "2.0", method: "notifications/initialized" })
  return session
}

export async function listMcpTools(session: McpSession): Promise<Array<{ name: string; description?: string }>> {
  const response = await post(session, { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} })
  const result = unwrap(await parseBody(response)) as { tools?: Array<{ name: string; description?: string }> } | undefined
  return result?.tools ?? []
}

export async function callMcpTool(
  session: McpSession,
  name: string,
  args: Record<string, unknown>,
): Promise<{ text: string; raw: unknown }> {
  const response = await post(session, {
    jsonrpc: "2.0",
    id: 3,
    method: "tools/call",
    params: { name, arguments: args },
  })
  const result = (unwrap(await parseBody(response)) as {
    content?: Array<{ type?: string; text?: string }>
    isError?: boolean
    structuredContent?: unknown
  } | undefined) ?? {}
  const text = (result.content ?? [])
    .filter((item) => item.type === "text" && item.text)
    .map((item) => item.text)
    .join("\n")
  if (result.isError) throw new McpError(text || `Lovable tool ${name} failed.`, 502)
  return { text, raw: result.structuredContent ?? result }
}
