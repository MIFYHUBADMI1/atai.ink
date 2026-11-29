"use client"

import Link from "next/link"
import useSWR from "swr"
import { useState } from "react"
import { ArrowLeft, Code2, Loader2, RefreshCw, Shield } from "lucide-react"
import { AdminNav } from "@/components/admin-nav"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { jsonFetcher } from "@/lib/client/api"

interface PromptRow {
  id: string
  businessId: string
  provider: string
  title: string
  priority: string
  status: string
  approvalStatus: string
  createdAt: number
  prompt: string
}

interface PromptPage {
  prompts: PromptRow[]
  total: number
  page: number
  limit: number
}

export default function AdminBuilderPromptsPage() {
  const [page, setPage] = useState(0)
  const { data, error, isLoading, mutate } = useSWR<PromptPage>(
    `/api/admin/builders/prompts?page=${page}&limit=50`,
    jsonFetcher,
  )

  if (error) {
    return (
      <main className="min-h-screen bg-background text-foreground">
        <AdminNav />
        <div className="mx-auto max-w-4xl px-6 py-10">
          <h1 className="text-xl font-semibold">Prompt audit unavailable</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {error instanceof Error ? error.message : "You do not have permission to read this page."}
          </p>
        </div>
      </main>
    )
  }

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1

  return (
    <main className="min-h-screen bg-background text-foreground">
      <AdminNav />
      <div className="mx-auto max-w-5xl px-6 py-10">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">Admin</p>
              <Badge variant="secondary" className="gap-1 text-xs">
                <Shield className="size-3" />
                Builder audit
              </Badge>
            </div>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight">Generated prompts</h1>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
              Every implementation brief Atai generated, with the provider, business and task state. Credentials are
              never included.
            </p>
          </div>
          <div className="flex gap-2">
            <Link
              href="/admin/billing/configuration#builders"
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-medium hover:bg-muted"
            >
              <ArrowLeft className="size-3.5" />
              Pricing
            </Link>
            <Button variant="outline" size="sm" onClick={() => mutate()}>
              <RefreshCw className="size-3.5" />
              Refresh
            </Button>
          </div>
        </header>

        <section className="mt-8">
          {isLoading ? (
            <Card><CardContent className="flex items-center gap-2 py-8 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Loading prompts…</CardContent></Card>
          ) : null}
          {data && data.prompts.length === 0 ? (
            <Card><CardContent className="py-8 text-sm text-muted-foreground">No prompts have been generated yet.</CardContent></Card>
          ) : null}
          <div className="flex flex-col gap-3">
            {data?.prompts.map((row) => (
              <Card key={row.id}>
                <CardContent className="py-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Code2 className="size-4 text-primary" />
                        <p className="break-words font-medium">{row.title}</p>
                        <Badge variant="secondary" className="text-[10px]">{row.provider}</Badge>
                        <Badge variant="outline" className="text-[10px]">{row.status}</Badge>
                      </div>
                      <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                        {row.businessId} · {row.priority} · {new Date(row.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <span className="font-mono text-[10px] text-muted-foreground">{row.id}</span>
                  </div>
                  <details className="mt-3 rounded-xl border border-border/70 p-3">
                    <summary className="cursor-pointer text-xs font-medium text-muted-foreground">Show generated prompt</summary>
                    <pre className="mt-2 max-h-96 overflow-auto whitespace-pre-wrap break-words font-mono text-[11px] leading-5">{row.prompt}</pre>
                  </details>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        {data && data.total > data.limit ? (
          <div className="mt-6 flex items-center justify-between text-xs text-muted-foreground">
            <span>{data.total.toLocaleString()} prompts · page {page + 1} of {totalPages}</span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>Previous</Button>
              <Button variant="outline" size="sm" disabled={page + 1 >= totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
            </div>
          </div>
        ) : null}
      </div>
    </main>
  )
}
