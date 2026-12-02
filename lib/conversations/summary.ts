/**
 * The naming rules every saved conversation shares.
 *
 * Pure and dependency-free so a store on the server and a test can use it
 * without pulling a database in. The SEO Specialist, the Analytics Team and
 * the co-founder all name a chat the same way: from the first question.
 */

export const CONVERSATION_TITLE_MAX = 80
export const DEFAULT_CONVERSATION_TITLE = "New chat"

export function conversationTitleFrom(text: string): string {
  const clean = text.replace(/\s+/g, " ").trim()
  if (!clean) return DEFAULT_CONVERSATION_TITLE
  if (clean.length <= 60) return clean.slice(0, CONVERSATION_TITLE_MAX)
  return `${clean.slice(0, 57).trimEnd()}…`
}

export function conversationPreviewFrom(messages: Array<{ content: string }>): string {
  const last = [...messages].reverse().find((message) => message.content.trim())
  if (!last) return ""
  const clean = last.content.replace(/[#*`>]/g, "").replace(/\s+/g, " ").trim()
  return clean.length > 120 ? `${clean.slice(0, 117).trimEnd()}…` : clean
}
