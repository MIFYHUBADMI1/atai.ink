import "server-only"

/**
 * Provider configuration is deployment data, not UI state.
 *
 * Cursor has a documented Cloud Agents API. Lovable exposes a hosted MCP
 * server with OAuth discovery and dynamic client registration, so Atai can
 * connect as a normal hosted MCP client.
 */
export interface BuilderProviderConfig {
  cursorApiBaseUrl: string
  lovablePromptBaseUrl: string
  lovableMcpUrl: string
  lovableOAuthBaseUrl: string
}

export function builderProviderConfig(): BuilderProviderConfig {
  return {
    cursorApiBaseUrl: process.env.CURSOR_API_BASE_URL?.trim() || "https://api.cursor.com",
    lovablePromptBaseUrl: process.env.LOVABLE_PROMPT_BASE_URL?.trim() || "https://lovable.dev/",
    lovableMcpUrl: process.env.LOVABLE_MCP_URL?.trim() || "https://mcp.lovable.dev",
    lovableOAuthBaseUrl: process.env.LOVABLE_OAUTH_BASE_URL?.trim() || "https://lovable.dev/oauth",
  }
}
