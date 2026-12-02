/**
 * A saved conversation with one of the in-page assistants (the SEO Specialist
 * or the Analytics Team). It is business-addressed and owner-scoped: the same
 * founder can keep a separate transcript per business and per assistant.
 */
export type AssistantConversationKind = "seo_specialist" | "analytics_team"

/** Every assistant with a history drawer; the co-founder has its own store. */
export type ConversationKind = AssistantConversationKind | "cofounder"

export interface AssistantConversationMessage {
  id: string
  role: "user" | "assistant"
  content: string
  at: number
}

export interface AssistantConversationDoc {
  id: string
  userId: string
  businessId: string
  kind: AssistantConversationKind
  title: string
  messages: AssistantConversationMessage[]
  /** Written with the turn so a list never has to ship the transcript. */
  preview?: string
  messageCount?: number
  createdAt: number
  updatedAt: number
}

export interface AssistantConversationMongoDoc extends AssistantConversationDoc {
  _id?: unknown
}

/** What the history drawer lists — never the whole transcript. */
export interface AssistantConversationSummary {
  id: string
  title: string
  kind: ConversationKind
  messageCount: number
  preview: string
  createdAt: number
  updatedAt: number
}
