"use client"

import { useState } from "react"
import { Link2, Loader2, ShieldCheck, Unplug } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { SectionCard } from "@/components/connected-business/page-ui"
import { SOCIAL_PLATFORM_DEFINITIONS, platformLabel } from "@/lib/social/platforms"
import type { SocialAccountView, SocialPlatform } from "@/lib/types/social"

function initials(value: string): string {
  return value
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase()
}

export function SocialAccounts({
  apiBase,
  accounts,
  planIncluded,
  busy,
  onRefresh,
}: {
  apiBase: string
  accounts: SocialAccountView[]
  planIncluded: boolean
  busy: boolean
  onRefresh: () => Promise<void>
}) {
  const [connecting, setConnecting] = useState(false)
  const [disconnecting, setDisconnecting] = useState<SocialPlatform | null>(null)
  const [working, setWorking] = useState(false)

  const connected = new Map(accounts.filter((account) => account.status === "connected").map((account) => [account.platform, account]))

  async function connect() {
    if (!planIncluded) {
      toast.error("Social publishing is not included on this plan.")
      return
    }
    setConnecting(true)
    try {
      const response = await fetch(`${apiBase}/connect`, { method: "POST" })
      const json = (await response.json()) as { ok?: boolean; data?: { url?: string }; error?: { message?: string } }
      if (!response.ok || !json.ok || !json.data?.url) throw new Error(json.error?.message ?? "Could not open the connect page.")
      window.location.href = json.data.url
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not open the connect page.")
      setConnecting(false)
    }
  }

  async function disconnect(platform: SocialPlatform) {
    setWorking(true)
    try {
      const response = await fetch(`${apiBase}/accounts/${platform}`, { method: "DELETE" })
      const json = (await response.json()) as { ok?: boolean; error?: { message?: string } }
      if (!response.ok || !json.ok) throw new Error(json.error?.message ?? "Could not disconnect that account.")
      toast.success(`${platformLabel(platform)} disconnected.`)
      setDisconnecting(null)
      await onRefresh()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not disconnect that account.")
    } finally {
      setWorking(false)
    }
  }

  return (
    <SectionCard
      icon={Link2}
      title="Connected accounts"
      description="Connect each platform through bundle.social's hosted page. Atai never sees or stores your social password or OAuth token."
      actions={
        <Button size="sm" onClick={connect} loading={connecting} disabled={busy || !planIncluded}>
          Connect an account
        </Button>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {Object.values(SOCIAL_PLATFORM_DEFINITIONS).map((definition) => {
          const account = connected.get(definition.id)
          return (
            <div key={definition.id} className="flex min-w-0 items-center gap-3 rounded-2xl border border-border bg-background p-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-xs font-semibold text-primary">
                {initials(definition.label)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{definition.label}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {account ? account.handle || account.displayName || "Connected" : "Not connected"}
                </p>
              </div>
              {account ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setDisconnecting(definition.id)}
                  disabled={busy || working}
                  aria-label={`Disconnect ${definition.label}`}
                >
                  <Unplug className="size-3.5" />
                </Button>
              ) : (
                <ShieldCheck className="size-4 text-muted-foreground/50" aria-hidden />
              )}
            </div>
          )
        })}
      </div>

      <Dialog open={disconnecting !== null} onOpenChange={(open) => !open && setDisconnecting(null)}>
        <DialogContent className="overflow-x-hidden">
          <DialogHeader>
            <DialogTitle>Disconnect {disconnecting ? platformLabel(disconnecting) : "this account"}?</DialogTitle>
            <DialogDescription>
              Scheduled posts that target this account will be marked “Needs attention” and will not publish. Your
              post history stays in Atai.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDisconnecting(null)} disabled={working}>
              Keep connected
            </Button>
            <Button
              variant="destructive"
              onClick={() => disconnecting && disconnect(disconnecting)}
              loading={working}
            >
              Disconnect
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {!planIncluded ? (
        <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
          <Loader2 className="size-3.5" aria-hidden /> Existing accounts can still be disconnected after a downgrade.
        </p>
      ) : null}
    </SectionCard>
  )
}
