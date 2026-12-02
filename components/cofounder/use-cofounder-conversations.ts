"use client"

import { useCallback, useMemo, useRef, useState } from "react"

import type { CofounderConversationSummary, CofounderScope } from "@/lib/cofounder/workspace-types"
import type { CofounderConversationMessage } from "@/lib/cofounder/types"
import type { AssistantConversationSummary } from "@/lib/types/assistant-conversation"

function queryFor(scope: CofounderScope, includeGlobal: boolean): string {
  const params = new URLSearchParams({ scope: scope.kind })
  if (scope.kind !== "none") params.set("scopeId", scope.id)
  if (includeGlobal) params.set("includeGlobal", "1")
  return params.toString()
}

/**
 * The co-founder's saved chats for one scope.
 *
 * The store is the same collection the turns are written to, so this hook only
 * lists, opens, renames and deletes — it never invents a transcript. Items are
 * shaped like every other assistant's history row, which is what lets the one
 * `AssistantHistoryDialog` serve all three surfaces.
 */
export function useCofounderConversations({
  scope,
  includeGlobal = false,
}: {
  scope: CofounderScope
  /** The floating panel also lists the workspace-wide thread. */
  includeGlobal?: boolean
}) {
  const [items, setItems] = useState<AssistantConversationSummary[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // The newest list, readable from callbacks without re-creating them.
  const latest = useRef<AssistantConversationSummary[]>([])
  const apply = useCallback((next: AssistantConversationSummary[]) => {
    latest.current = next
    setItems(next)
  }, [])
  // A slow first load must not overwrite a list that arrived after it.
  const generation = useRef(0)

  const toItems = (rows: CofounderConversationSummary[]): AssistantConversationSummary[] =>
    rows.map((row) => ({ ...row, kind: "cofounder" as const }))

  const refresh = useCallback(async (): Promise<AssistantConversationSummary[]> => {
    const mine = ++generation.current
    setLoading(true)
    try {
      const response = await fetch(`/api/cofounder/conversations?${queryFor(scope, includeGlobal)}`, {
        cache: "no-store",
      })
      const body = (await response.json().catch(() => null)) as
        | { data?: { conversations?: CofounderConversationSummary[] }; error?: { message?: string } }
        | null
      if (!response.ok) throw new Error(body?.error?.message ?? "Your chat history could not be loaded.")
      const conversations = toItems(body?.data?.conversations ?? [])
      if (mine === generation.current) {
        apply(conversations)
        setError(null)
      }
      return conversations
    } catch (e) {
      if (mine === generation.current) {
        setError(e instanceof Error ? e.message : "Your chat history could not be loaded.")
      }
      return []
    } finally {
      if (mine === generation.current) setLoading(false)
    }
  }, [scope, includeGlobal, apply])

  const load = useCallback(async (id: string): Promise<CofounderConversationMessage[] | null> => {
    try {
      const response = await fetch(`/api/cofounder/conversations/${id}`, { cache: "no-store" })
      const body = (await response.json().catch(() => null)) as
        | { data?: { conversation?: { messages?: CofounderConversationMessage[] } }; error?: { message?: string } }
        | null
      if (!response.ok || !body?.data?.conversation) {
        throw new Error(body?.error?.message ?? "That chat could not be opened.")
      }
      return body.data.conversation.messages ?? []
    } catch (e) {
      setError(e instanceof Error ? e.message : "That chat could not be opened.")
      return null
    }
  }, [])

  const create = useCallback(async (): Promise<string | null> => {
    try {
      const response = await fetch("/api/cofounder/conversations", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          scope: scope.kind,
          ...(scope.kind !== "none" ? { scopeId: scope.id } : {}),
        }),
      })
      const body = (await response.json().catch(() => null)) as
        | { data?: { conversation?: { id?: string } }; error?: { message?: string } }
        | null
      if (!response.ok || !body?.data?.conversation?.id) {
        throw new Error(body?.error?.message ?? "A new chat could not be started.")
      }
      setError(null)
      return body.data.conversation.id
    } catch (e) {
      setError(e instanceof Error ? e.message : "A new chat could not be started.")
      return null
    }
  }, [scope])

  const rename = useCallback(
    async (id: string, title: string): Promise<boolean> => {
      const clean = title.trim()
      if (!clean) return false
      const previous = latest.current
      apply(previous.map((item) => (item.id === id ? { ...item, title: clean } : item)))
      try {
        const response = await fetch(`/api/cofounder/conversations/${id}`, {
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
    [apply],
  )

  const remove = useCallback(
    async (id: string): Promise<boolean> => {
      const previous = latest.current
      apply(previous.filter((item) => item.id !== id))
      try {
        const response = await fetch(`/api/cofounder/conversations/${id}`, { method: "DELETE" })
        if (!response.ok) throw new Error("delete failed")
        setError(null)
        return true
      } catch {
        apply(previous)
        setError("That chat could not be deleted.")
        return false
      }
    },
    [apply],
  )

  return useMemo(
    () => ({ items, loading, error, setError, refresh, load, create, rename, remove }),
    [items, loading, error, refresh, load, create, rename, remove],
  )
}
