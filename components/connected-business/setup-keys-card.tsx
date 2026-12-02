"use client"

import { useState, type ReactNode } from "react"
import { toast } from "sonner"
import { Globe2, Info, KeyRound, Loader2, Server } from "lucide-react"

import { Button } from "@/components/ui/button"
import { CopyField } from "@/components/connected-business/copy-field"
import { SectionCard } from "@/components/connected-business/page-ui"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { postJson } from "@/lib/client/api"

export interface ServerCredential {
  secret: string
  markdown: string
}

type Explain = "publishable" | "server"

/**
 * The two values a finished integration reads.
 *
 * They are generated on demand and stay hidden until the founder asks for
 * them, so the setup screen is about the work first and the credentials
 * second. The explain dialog carries the "why" without pushing it into every
 * row.
 */
export function SetupKeysCard({
  businessId,
  credential,
  generatingServer,
  onGenerateServer,
  onChanged,
}: {
  businessId: string
  credential: ServerCredential | null
  generatingServer: boolean
  onGenerateServer: () => Promise<ServerCredential | null>
  onChanged?: () => void
}) {
  const [publishable, setPublishable] = useState<string | null>(null)
  const [publishableBusy, setPublishableBusy] = useState(false)
  const [revealedPublishable, setRevealedPublishable] = useState(false)
  const [revealedServer, setRevealedServer] = useState(false)
  const [explain, setExplain] = useState<Explain | null>(null)

  async function createPublishable() {
    setPublishableBusy(true)
    try {
      const created = await postJson<{ key: { secret: string } }>(
        `/api/businesses/${businessId}/analytics-key`,
        {},
      )
      setPublishable(created.key.secret)
      setRevealedPublishable(true)
      toast.success(
        publishable
          ? "New publishable key created — update the snippet when you are ready."
          : "Publishable key created — copy it now, it is shown once.",
      )
      onChanged?.()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not create the publishable key")
    } finally {
      setPublishableBusy(false)
    }
  }

  async function createServer() {
    const created = await onGenerateServer()
    if (created) setRevealedServer(true)
  }

  return (
    <>
      <SectionCard
        icon={KeyRound}
        title="After your agent or team finishes, add these keys"
        description="The brief installs the code. These are the two values the finished app reads. Generate one only when you are ready to paste it into your environment."
      >
        <div className="flex flex-col divide-y divide-border/70">
          <CredentialRow
            icon={Globe2}
            name="NEXT_PUBLIC_ATAI_PUBLISHABLE_KEY"
            role="Browser key · safe in page source"
            description="Records page views, route changes, clicks and referrals."
            generateLabel="Generate publishable key"
            generated={Boolean(publishable)}
            revealed={revealedPublishable}
            busy={publishableBusy}
            onGenerate={createPublishable}
            onToggle={() => setRevealedPublishable((value) => !value)}
            onExplain={() => setExplain("publishable")}
          >
            {publishable && revealedPublishable ? (
              <>
                <CopyField
                  label="NEXT_PUBLIC_ATAI_PUBLISHABLE_KEY"
                  value={publishable}
                  hint="Add it to your build environment (for example Vercel → Settings → Environment Variables), then redeploy. The snippet reads it as data-atai-key."
                />
                <p className="text-xs leading-5 text-muted-foreground">
                  Use it in the snippet:{" "}
                  <code className="break-all">{`<script defer src="/atai-analytics.js" data-atai-key="${publishable}"></script>`}</code>
                </p>
                <Button type="button" variant="ghost" size="xs" onClick={createPublishable} disabled={publishableBusy}>
                  Generate a new key
                </Button>
              </>
            ) : null}
          </CredentialRow>

          <CredentialRow
            icon={Server}
            name="ATAI_API_KEY"
            role="Server key · never in the browser"
            description="Sends conversions and the health check from your server."
            generateLabel="Generate server key"
            generated={Boolean(credential)}
            revealed={revealedServer}
            busy={generatingServer}
            onGenerate={createServer}
            onToggle={() => setRevealedServer((value) => !value)}
            onExplain={() => setExplain("server")}
          >
            {credential && revealedServer ? (
              <>
                <CopyField
                  label="ATAI_API_KEY"
                  value={credential.secret}
                  hint="Put it in your production secret manager (Vercel, Railway, Fly, or your host). Never put it in client-side code or a public repository."
                />
                <p className="text-xs leading-5 text-muted-foreground">
                  The SDK reads it through <code>Atai.fromEnv()</code>; keep it server-side only.
                </p>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={createServer}
                  disabled={generatingServer}
                >
                  Generate a new key
                </Button>
              </>
            ) : null}
          </CredentialRow>
        </div>
      </SectionCard>

      <ExplainDialog explain={explain} onClose={() => setExplain(null)} />
    </>
  )
}

function CredentialRow({
  icon: Icon,
  name,
  role,
  description,
  generateLabel,
  generated,
  revealed,
  busy,
  onGenerate,
  onToggle,
  onExplain,
  children,
}: {
  icon: typeof Globe2
  name: string
  role: string
  description: string
  generateLabel: string
  generated: boolean
  revealed: boolean
  busy: boolean
  onGenerate: () => void | Promise<void>
  onToggle: () => void
  onExplain: () => void
  children?: ReactNode
}) {
  return (
    <div className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/15">
            <Icon className="size-4" aria-hidden />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <code className="break-all text-xs font-semibold">{name}</code>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={onExplain}
                aria-label={`What is ${name}?`}
                title={`What is ${name}?`}
              >
                <Info className="size-3.5" aria-hidden />
              </Button>
            </div>
            <p className="mt-1 text-sm font-medium">{role}</p>
            <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{description}</p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:pl-3">
          {!generated ? (
            <Button loading={busy} type="button" size="sm" onClick={onGenerate} disabled={busy}>
              {busy ? <Loader2 className="mr-2 size-4 animate-spin" aria-hidden /> : null}
              {generateLabel}
            </Button>
          ) : (
            <Button type="button" size="sm" variant="outline" onClick={onToggle}>
              {revealed ? "Hide key" : "Show key"}
            </Button>
          )}
        </div>
      </div>
      {children ? <div className="flex min-w-0 flex-col gap-2 sm:pl-12">{children}</div> : null}
    </div>
  )
}

export const CREDENTIAL_EXPLANATIONS: Record<
  Explain,
  { name: string; summary: string; where: string; can: string; cannot: string; leaks: string }
> = {
  publishable: {
    name: "NEXT_PUBLIC_ATAI_PUBLISHABLE_KEY",
    summary: "The browser key that lets the snippet record what visitors do.",
    where:
      "It belongs in your build environment and in the page as data-atai-key. It is meant to be public: anyone can read it from the finished page.",
    can:
      "Record page views, route changes, clicks, scroll depth, form events and referral information for this business.",
    cannot:
      "Read your analytics, call a provider, change a project or spend a credit. It is forced to the analytics scope.",
    leaks:
      "Because it is public, a leaked value is not a secret leak. Generate a new key when you want to replace it and update the snippet; the old value remains a valid analytics-only key until it is revoked.",
  },
  server: {
    name: "ATAI_API_KEY",
    summary: "The secret key your server uses to send conversions and prove the connection.",
    where:
      "Put it in your production secret manager as ATAI_API_KEY. Never put it in NEXT_PUBLIC_* variables, browser code or a public repository.",
    can:
      "Send conversion and custom events from your server, run the health check, and join a server conversion to the browser visitor that led to it.",
    cannot:
      "Be used from a page, and it must never be exposed to a visitor. Anyone with the key can write analytics for this business.",
    leaks:
      "Generate a new key immediately if it leaks, update ATAI_API_KEY and redeploy. The previous key is revoked when the new one is created.",
  },
}

function ExplainDialog({ explain, onClose }: { explain: Explain | null; onClose: () => void }) {
  const copy = explain ? CREDENTIAL_EXPLANATIONS[explain] : null

  return (
    <Dialog open={explain !== null} onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-lg">
        {copy ? (
          <>
            <DialogHeader>
              <DialogTitle className="break-all text-base">{copy.name}</DialogTitle>
              <DialogDescription>{copy.summary}</DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-3 text-sm leading-6">
              <ExplainSection title="Where it goes">{copy.where}</ExplainSection>
              <ExplainSection title="What it can do">{copy.can}</ExplainSection>
              <ExplainSection title="What it cannot do">{copy.cannot}</ExplainSection>
              <ExplainSection title="If it leaks">{copy.leaks}</ExplainSection>
            </div>
            <DialogFooter>
              <DialogClose render={<Button type="button" variant="outline" />}>Got it</DialogClose>
            </DialogFooter>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function ExplainSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <p className="font-medium">{title}</p>
      <p className="text-muted-foreground">{children}</p>
    </section>
  )
}
