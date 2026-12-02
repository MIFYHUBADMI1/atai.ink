"use client"

import type { ReactNode } from "react"
import Link from "next/link"
import { BookOpen, Download, Loader2, Terminal } from "lucide-react"

import { Button } from "@/components/ui/button"
import { SectionCard } from "@/components/connected-business/page-ui"

/**
 * Handing the integration to a coding agent.
 *
 * The credentials themselves live in the key handoff below
 * (`After your agent or team finishes`), so this card never mints a key. It
 * explains what the agent should do with the brief and where the two
 * environment values go.
 */
export function SdkSetupCard({
  generating,
  onDownload,
}: {
  generating: boolean
  onDownload: () => void
}) {
  return (
    <SectionCard
      icon={Terminal}
      title="Install the SDK with your coding agent"
      description="One file, written for an AI coding agent, that installs the Atai SDK in your application and wires the tracking Atai needs to advise you. Add the two keys after the agent finishes."
      actions={
        <Button loading={generating} type="button" onClick={onDownload} disabled={generating}>
          {generating ? (
            <Loader2 className="mr-2 size-4 animate-spin" aria-hidden />
          ) : (
            <Download className="mr-2 size-4" aria-hidden />
          )}
          {generating ? "Building the brief…" : "Download the brief"}
        </Button>
      }
    >
      <ol className="flex flex-col gap-4">
        <Step index={1} title="Install the package">
          <p className="text-sm leading-6 text-muted-foreground">
            On your server, <code className="break-all">npm install @atai-group/sdk@^1.1.1</code> — Node 18 or newer.
            Types ship with the package; 1.1.0 is the first version with <code>atai.analytics</code>, and 1.1.1 fixes
            the health response shape plus lazy construction, retries and timeouts.
          </p>
        </Step>
        <Step index={2} title="Give the brief to your agent">
          <p className="text-sm leading-6 text-muted-foreground">
            Download the brief and follow it for detailed help. Say <em>“follow this brief”</em>; it names every file,
            command and field, gives the install location for your stack, a 60-second test, and what to track for
            better results, so the agent does not invent an integration of its own.
          </p>
        </Step>
        <Step index={3} title="Add the two keys when it finishes">
          <p className="text-sm leading-6 text-muted-foreground">
            Generate <code>NEXT_PUBLIC_ATAI_PUBLISHABLE_KEY</code> for the build environment and{" "}
            <code>ATAI_API_KEY</code> for your server&apos;s secret manager in{" "}
            <strong>After your agent or team finishes</strong> below. Redeploy after either value changes.
          </p>
        </Step>
        <Step index={4} title="Add the page measurement">
          <p className="text-sm leading-6 text-muted-foreground">
            Put the browser snippet in the shared layout or header so <strong>every page</strong> loads it — not one
            page. It covers page views, route changes, clicks, time on page and referral vs direct traffic. The brief
            names the per-framework file and the event checklist, and covers the conversions your server should send.
            Only add it once your privacy notice and any required end-user consent are in place — Atai does not obtain
            consent for your visitors.
          </p>
        </Step>
        <Step index={5} title="Check it arrived">
          <p className="text-sm leading-6 text-muted-foreground">
            The first authenticated call proves the connection; events appear on the analytics page within a minute,
            and the page now refreshes itself every 15 seconds. Add <code>?atai_debug=1</code> to your site URL to see
            <code>[atai-analytics]</code> in the browser console: the endpoint, each queued event and the collector
            response. If only one page view arrives, the snippet is on one page rather than the shared layout.
          </p>
        </Step>
      </ol>
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border/70 pt-4 text-xs text-muted-foreground">
        <Link
          href="/sdk"
          className="inline-flex items-center gap-1.5 font-medium text-primary underline underline-offset-2"
        >
          <BookOpen className="size-3.5" aria-hidden />
          SDK & API reference
        </Link>
        <span>The brief never carries the runtime key. Copy it from the key handoff below, and rotate it there if it leaks.</span>
      </div>
    </SectionCard>
  )
}

function Step({ index, title, children }: { index: number; title: string; children: ReactNode }) {
  return (
    <li className="flex min-w-0 gap-3">
      <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-muted text-xs font-semibold">
        {index}
      </span>
      <div className="min-w-0">
        <p className="text-sm font-medium">{title}</p>
        <div className="mt-1">{children}</div>
      </div>
    </li>
  )
}
