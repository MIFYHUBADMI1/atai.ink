"use client"

import { useCallback, useMemo, useRef, useState } from "react"

import type {
  AssistantConversationDoc,
  AssistantConversationKind,
  AssistantConversationSummary,
} from "@/lib/types/assistant-conversation"

/**
 * The history behind one in-page assistant.
 *
 * The chat routes own the transcript, so the panel asks this hook for the list,
 * opens one chat, renames it or deletes it. Nothing is cached across
 * businesses: the business id is part of every request, so switching
 * workspaces can never show another business's history.
 */
export function useAssistantConversations({
  businessId,
  kind,
}: {
  businessId: string
  kind: AssistantConversationKind
}) {
  const [items, setItems] = useState<AssistantConversationSummary[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // The newest list, readable from callbacks without re-creating them: an
  // optimistic rename must roll back to what was on screen, not to the list
  // captured when the row was first rendered.
  const latest = useRef<AssistantConversationSummary[]>([])
  const apply = useCallback((next: AssistantConversationSummary[]) => {
    latest.current = next
    setItems(next)
  }, [])
  // A slow first load must not overwrite a list that arrived after it.
  const generation = useRef(0)

  const refresh = useCallback(async (): Promise<AssistantConversationSummary[]> => {
    const mine = ++generation.current
    setLoading(true)
    try {
      const response = await fetch(`/api/businesses/${businessId}/assistant-conversations?kind=${kind}`, {
        cache: "no-store",
      })
      const body = (await response.json().catch(() => null)) as
        | { data?: { conversations?: AssistantConversationSummary[] }; error?: { message?: string } }
        | null
      if (!response.ok) throw new Error(body?.error?.message ?? "The chat history could not be loaded.")
      const conversations = body?.data?.conversations ?? []
      if (mine === generation.current) {
        apply(conversations)
        setError(null)
      }
      return conversations
    } catch (e) {
      if (mine === generation.current) {
        setError(e instanceof Error ? e.message : "The chat history could not be loaded.")
      }
      return []
    } finally {
      if (mine === generation.current) setLoading(false)
    }
  }, [businessId, kind, apply])

  const load = useCallback(
    async (id: string): Promise<AssistantConversationDoc | null> => {
      try {
        const response = await fetch(
          `/api/businesses/${businessId}/assistant-conversations/${id}?kind=${kind}`,
          { cache: "no-store" },
        )
        const body = (await response.json().catch(() => null)) as
          | { data?: { conversation?: AssistantConversationDoc }; error?: { message?: string } }
          | null
        if (!response.ok || !body?.data?.conversation) {
          throw new Error(body?.error?.message ?? "That chat could not be opened.")
        }
        return body.data.conversation
      } catch (e) {
        setError(e instanceof Error ? e.message : "That chat could not be opened.")
        return null
      }
    },
    [businessId, kind],
  )

  const rename = useCallback(
    async (id: string, title: string): Promise<boolean> => {
      const clean = title.trim()
      if (!clean) return false
      // Optimistic: the row updates now, and a failure puts the old title back.
      const previous = latest.current
      apply(previous.map((item) => (item.id === id ? { ...item, title: clean } : item)))
      try {
        const response = await fetch(`/api/businesses/${businessId}/assistant-conversations/${id}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ title: clean }),
        })
        if (!response.ok) throw new Error("rename failed")
        setError(null)
        return true
      } catch {
        apply(previous)
        setError("That chat could not be renamed.")
        return false
      }
    },
    [businessId, apply],
  )

  const remove = useCallback(
    async (id: string): Promise<boolean> => {
      const previous = latest.current
      apply(previous.filter((item) => item.id !== id))
      try {
        const response = await fetch(`/api/businesses/${businessId}/assistant-conversations/${id}`, {
          method: "DELETE",
        })
        if (!response.ok) throw new Error("delete failed")
        setError(null)
        return true
      } catch {
        apply(previous)
        setError("That chat could not be deleted.")
        return false
      }
    },
    [businessId, apply],
  )

  return useMemo(
    () => ({ items, loading, error, setError, refresh, load, rename, remove }),
    [items, loading, error, refresh, load, rename, remove],
  )
}
