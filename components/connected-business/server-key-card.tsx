"use client"

import { Download, Loader2, RefreshCw, Server } from "lucide-react"

import { Button } from "@/components/ui/button"
import { CopyField } from "@/components/connected-business/copy-field"
import { SectionCard } from "@/components/connected-business/page-ui"

export interface ServerCredential {
  secret: string
  markdown: string
}

/**
 * The server-side credential for a connected business.
 *
 * The runtime key is a secret, so it is shown once and never re-read. It is
 * scoped to analytics and belongs to the account that owns the project. The
 * brief carries the same key plus the events to record; downloading it does not
 * mint a second key, so the value in `ATAI_API_KEY` stays valid.
 */
export function ServerKeyCard({
  credential,
  generating,
  onGenerate,
  onDownload,
}: {
  credential: ServerCredential | null
  generating: boolean
  onGenerate: () => void
  onDownload: () => void
}) {
  return (
    <SectionCard
      icon={Server}
      title="Connect your server"
      description="The SDK sends conversions from your server. Generate a runtime key for this business, copy it into your secret manager as ATAI_API_KEY, then download the brief that names every event to record."
    >
      {!credential ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="max-w-xl text-sm leading-6 text-muted-foreground">
            The key is limited to analytics and shown once. Generating a new key revokes the previous one.
          </p>
          <Button type="button" onClick={onGenerate} disabled={generating} className="shrink-0">
            {generating ? (
              <>
                <Loader2 className="mr-2 size-4 animate-spin" aria-hidden />
                Generating…
              </>
            ) : (
              "Generate server key"
            )}
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <CopyField
            label="ATAI_API_KEY"
            value={credential.secret}
            secret
            hint="Put this in your production secret manager (Vercel, Railway, Fly, or your host). Never put it in client-side code or a public repository."
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onDownload} disabled={generating}>
              <Download className="mr-2 size-4" aria-hidden />
              Download the brief
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={onGenerate} disabled={generating}>
              <RefreshCw className="mr-2 size-4" aria-hidden />
              Rotate key
            </Button>
          </div>
          <p className="text-xs leading-5 text-muted-foreground">
            Rotating the key revokes the current one — update ATAI_API_KEY and redeploy after rotating. The brief
            contains the same key; downloading it again does not change it.
          </p>
        </div>
      )}
    </SectionCard>
  )
}
