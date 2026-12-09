"use client"

import { useEffect, useRef, useState } from "react"

import type { MultiBusinessComparison, PortfolioApplication } from "@/lib/analytics/product/portfolio-types"
import {
  MAX_COMPARISON_BUSINESSES,
  MIN_COMPARISON_BUSINESSES,
} from "@/lib/analytics/product/multi-business"

import {
  MultiBusinessComparisonLocked,
  MultiBusinessComparisonView,
} from "./multi-business-comparison-view"

interface Envelope {
  ok?: boolean
  data?: { comparison?: MultiBusinessComparison }
  error?: { message?: string }
}

export function MultiBusinessComparisonPanel({
  applications,
  initialSelection,
  initialData,
  canCompare,
  denialMessage,
  windowDays,
}: {
  applications: PortfolioApplication[]
  initialSelection: string[]
  initialData: MultiBusinessComparison | null
  canCompare: boolean
  denialMessage?: string
  windowDays: number
}) {
  if (!canCompare) return <MultiBusinessComparisonLocked message={denialMessage} />
  return (
    <ComparisonWorkspace
      applications={applications}
      initialSelection={initialSelection}
      initialData={initialData}
      windowDays={windowDays}
    />
  )
}

function ComparisonWorkspace({
  applications,
  initialSelection,
  initialData,
  windowDays,
}: {
  applications: PortfolioApplication[]
  initialSelection: string[]
  initialData: MultiBusinessComparison | null
  windowDays: number
}) {
  const [selected, setSelected] = useState(initialSelection)
  const selectedRef = useRef(initialSelection)
  const [data, setData] = useState(initialData)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const requestId = useRef(0)
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      abortRef.current?.abort()
    }
  }, [])

  async function load(ids: string[], keepData = false) {
    if (ids.length < MIN_COMPARISON_BUSINESSES) return
    const request = ++requestId.current
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    setLoading(true)
    setError(null)
    if (!keepData) setData(null)

    try {
      const params = new URLSearchParams({
        projectIds: ids.join(","),
        windowDays: String(windowDays),
      })
      const response = await fetch(`/api/analytics/compare?${params.toString()}`, {
        cache: "no-store",
        headers: { accept: "application/json" },
        signal: controller.signal,
      })
      const body = (await response.json().catch(() => null)) as Envelope | null
      if (!response.ok || !body?.ok || !body.data?.comparison) {
        throw new Error(body?.error?.message || `Comparison request returned ${response.status}`)
      }
      if (!mounted.current || request !== requestId.current) return
      setData(body.data.comparison)
      setLoading(false)
    } catch (loadError) {
      if (controller.signal.aborted || !mounted.current || request !== requestId.current) return
      setError(loadError instanceof Error ? loadError.message : "Comparison request failed")
      setLoading(false)
    }
  }

  function syncUrl(ids: string[]) {
    if (typeof window === "undefined") return
    const url = new URL(window.location.href)
    if (ids.length >= MIN_COMPARISON_BUSINESSES) url.searchParams.set("compare", ids.join(","))
    else url.searchParams.delete("compare")
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`)
  }

  function toggle(projectId: string) {
    const current = selectedRef.current
    const next = current.includes(projectId)
      ? current.filter((id) => id !== projectId)
      : [...current, projectId]
    if (next.length > MAX_COMPARISON_BUSINESSES) {
      setNotice(`Compare up to ${MAX_COMPARISON_BUSINESSES} businesses at a time.`)
      return
    }
    selectedRef.current = next
    setNotice(null)
    setSelected(next)
    syncUrl(next)
    if (next.length >= MIN_COMPARISON_BUSINESSES) {
      void load(next)
      return
    }
    requestId.current++
    abortRef.current?.abort()
    setData(null)
    setError(null)
    setLoading(false)
  }

  const exportHref =
    selected.length >= MIN_COMPARISON_BUSINESSES && data
      ? `/api/analytics/compare?projectIds=${encodeURIComponent(selected.join(","))}&windowDays=${windowDays}&format=csv`
      : null

  return (
    <MultiBusinessComparisonView
      applications={applications}
      selectedIds={selected}
      data={data}
      windowDays={windowDays}
      loading={loading}
      error={error}
      notice={notice}
      exportHref={exportHref}
      onToggle={toggle}
      onRefresh={() => void load(selected, true)}
    />
  )
}
