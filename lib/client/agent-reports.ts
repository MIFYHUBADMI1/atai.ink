"use client"

import useSWR from "swr"

import { jsonFetcher, useSession } from "@/lib/client/api"
import type { AgentReportsData } from "@/lib/agents/views"

/** The latest completed reports, shared by the dashboard card and the inbox. */
export function useAgentReports() {
  const { session } = useSession()
  const { data, error, isLoading } = useSWR<AgentReportsData>(
    session ? "/api/agents/reports" : null,
    jsonFetcher,
    { revalidateOnFocus: true, dedupingInterval: 60_000 },
  )
  return { data, error, isLoading }
}
