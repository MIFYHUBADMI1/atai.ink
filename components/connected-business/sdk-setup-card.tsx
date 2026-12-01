"use client"

import type { ReactNode } from "react"
import Link from "next/link"
import { BookOpen, Download, Loader2, Terminal } from "lucide-react"

import { Button } from "@/components/ui/button"
import { SectionCard } from "@/components/connected-business/page-ui"

/**
 * Handing the integration to a coding agent.
 *
 * The credentials themselves live in the cards above (`Measure your site` and
 * `Connect your server`), so this card never mints a key. It explains what the
 * agent should do with the brief and where the two environment values go.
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
      description="One file, written for an AI coding agent, that installs the Atai SDK in your application and wires the tracking Atai needs to advise you. It uses the server key from Connect your server above."
      actions={
        <Button type="button" onClick={onDownload} disabled={generating}>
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
        <Step index={2} title="Set the two credentials">
          <p className="text-sm leading-6 text-muted-foreground">
            Generate <code>ATAI_API_KEY</code> in <strong>Connect your server</strong> above and add it to your server&apos;s
            secret manager. Create <code>NEXT_PUBLIC_ATAI_PUBLISHABLE_KEY</code> in{" "}
            <strong>Measure your site</strong> above and add it to your build environment. Redeploy after either value
            changes.
          </p>
        </Step>
        <Step index={3} title="Give the brief to your agent">
          <p className="text-sm leading-6 text-muted-foreground">
            Download it, then say <em>“follow this brief”</em>. It names every file, command and field, so the agent
            does not invent an integration of its own.
          </p>
        </Step>
        <Step index={4} title="Add the page measurement">
          <p className="text-sm leading-6 text-muted-foreground">
            The browser snippet from <strong>Measure your site</strong> above covers page views, route changes, clicks,
            time on page and referral vs direct traffic. The brief covers the events and conversions your server should
            send. Only add it once your privacy notice and any required end-user consent are in place — Atai does not
            obtain consent for your visitors.
          </p>
        </Step>
        <Step index={5} title="Check it arrived">
          <p className="text-sm leading-6 text-muted-foreground">
            The first authenticated call proves the connection; events appear on Growth within a minute.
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
        <span>The brief never carries the runtime key. Copy it from Connect your server, and rotate it there if it leaks.</span>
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
