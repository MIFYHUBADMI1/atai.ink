"use client"

import { useEffect, useState } from "react"
import { ExternalLink, Loader2, PlayCircle, ShieldCheck } from "lucide-react"

import { Button, buttonVariants } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

type SeedResult = {
  ok?: boolean
  kind?: string
  email?: string
  seeded?: boolean
  error?: string | { message?: string }
}

type PrivateCredentials = { email: string; password: string }

export default function AdminDemoPage() {
  const [busy, setBusy] = useState<string | null>(null)
  const [result, setResult] = useState<SeedResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [credentials, setCredentials] = useState<PrivateCredentials | null>(null)

  useEffect(() => {
    let active = true
    fetch("/api/admin/demo/credentials")
      .then((response) => (response.ok ? response.json() : null))
      .then((payload: { credentials?: PrivateCredentials } | null) => {
        if (active && payload?.credentials) setCredentials(payload.credentials)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [])

  async function seed(kind: "public" | "private", force = false) {
    setBusy(kind)
    setError(null)
    setResult(null)
    try {
      const response = await fetch("/api/admin/demo/seed", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind, force }),
      })
      const payload = await response.json().catch(() => ({})) as SeedResult
      if (!response.ok) {
        const message = typeof payload.error === "string" ? payload.error : payload.error?.message
        throw new Error(message || "The demo account could not be prepared.")
      }
      setResult(payload)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The demo account could not be prepared.")
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-6">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Demo accounts</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">Curated demo workspaces</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
          The public demo is read-only and safe to share. The private account is a normal interactive account for
          marketing and support walkthroughs. Both are marked as demo accounts and own separate rows, so neither
          appears in a customer workspace.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <PlayCircle className="size-4" /> Public demo
          </CardTitle>
          <CardDescription>
            One click creates the read-only public workspace and signs the visitor in. Reseeding refreshes the curated
            rows without changing the account identity.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button onClick={() => seed("public")} disabled={busy !== null}>
            {busy === "public" ? <Loader2 className="size-4 animate-spin" /> : <PlayCircle className="size-4" />}
            Seed public demo
          </Button>
          <Button variant="outline" onClick={() => seed("public", true)} disabled={busy !== null}>
            Force reseed
          </Button>
          <a
            href="/api/demo/start"
            target="_blank"
            rel="noreferrer"
            className={buttonVariants({ variant: "ghost" })}
          >
            Open demo <ExternalLink className="size-4" />
          </a>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="size-4" /> Private account
          </CardTitle>
          <CardDescription>
            A second, differently branded workspace on the Scale plan. It is interactive, so use it for a live
            walkthrough rather than a public link. Opening it switches that tab to the demo account; sign back in
            afterwards.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button onClick={() => seed("private")} disabled={busy !== null}>
            {busy === "private" ? <Loader2 className="size-4 animate-spin" /> : <ShieldCheck className="size-4" />}
            Seed private account
          </Button>
          <Button variant="outline" onClick={() => seed("private", true)} disabled={busy !== null}>
            Force reseed
          </Button>
          <a
            href="/api/admin/demo/start"
            target="_blank"
            rel="noreferrer"
            className={buttonVariants({ variant: "ghost" })}
          >
            Open private account <ExternalLink className="size-4" />
          </a>
          {credentials ? (
            <div className="mt-4 w-full rounded-lg border border-border bg-muted/40 p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                Sign in with these details
              </p>
              <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-[72px_minmax(0,1fr)]">
                <dt className="text-muted-foreground">Email</dt>
                <dd className="min-w-0 break-all font-mono">{credentials.email}</dd>
                <dt className="text-muted-foreground">Password</dt>
                <dd className="min-w-0 break-all font-mono">{credentials.password}</dd>
              </dl>
              <p className="mt-3 text-xs leading-5 text-muted-foreground">
                Seed the private account first, then use these details at <span className="font-mono">/login</span>.
                This password is never shown in public docs.
              </p>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {result?.ok ? (
        <p className="text-sm text-muted-foreground">
          {result.seeded ? "Seeded" : "Already current"}: <span className="font-mono">{result.email}</span>
        </p>
      ) : null}
    </div>
  )
}
