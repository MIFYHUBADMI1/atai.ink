"use client"

import { useState, type FormEvent } from "react"
import { AlertCircle, Clock3, Eye, EyeOff, Loader2, LockKeyhole, Mail, ShieldCheck } from "lucide-react"

import type { EmailChangeUiState } from "@/lib/settings/email-change-ui"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

export interface ChangeEmailDialogViewProps {
  currentEmail: string
  providerLabel: string
  needsPassword: boolean
  newEmail: string
  currentPassword: string
  busy: boolean
  error: string | null
  limit: EmailChangeUiState | null
  onNewEmail: (value: string) => void
  onCurrentPassword: (value: string) => void
  onSubmit: () => void
  onCancel: () => void
}

/**
 * The visible half of the change-email dialog. It is a plain form so the
 * password field, disabled submit and error state can be asserted without a
 * portal or a browser.
 */
export function ChangeEmailDialogView({
  currentEmail,
  providerLabel,
  needsPassword,
  newEmail,
  currentPassword,
  busy,
  error,
  limit,
  onNewEmail,
  onCurrentPassword,
  onSubmit,
  onCancel,
}: ChangeEmailDialogViewProps) {
  const [showPassword, setShowPassword] = useState(false)

  function submit(event: FormEvent) {
    event.preventDefault()
    onSubmit()
  }

  return (
    <div className="p-6">
      <div className="flex items-start gap-3 pr-8">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-primary/20 bg-primary/10 text-primary">
          <Mail className="size-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <h2 id="change-email-title" className="text-lg font-semibold tracking-tight text-foreground">
            Change your email address
          </h2>
          <p className="mt-1 text-sm leading-6 text-muted-foreground text-pretty">
            We&apos;ll send a confirmation link to the new address. Nothing changes until you open that link.
          </p>
        </div>
      </div>

      <div className="mt-5 rounded-lg border border-border bg-muted/30 px-3 py-2.5">
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">Current address</p>
        <p className="mt-1 break-all text-sm font-medium text-foreground">{currentEmail || "—"}</p>
      </div>

      <form onSubmit={submit} className="mt-5 flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="change-email-new">New email address</Label>
          <Input
            id="change-email-new"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoFocus
            value={newEmail}
            onChange={(event) => onNewEmail(event.target.value)}
            placeholder="new@example.com"
            className="h-11"
            required
          />
          <p className="text-xs leading-5 text-muted-foreground">The confirmation link goes here, and expires in 1 hour.</p>
        </div>

        {needsPassword ? (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="change-email-password">Current password</Label>
            <div className="relative">
              <Input
                id="change-email-password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                value={currentPassword}
                onChange={(event) => onCurrentPassword(event.target.value)}
                placeholder="Enter your current password"
                className="h-11 pr-11"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1.5 text-muted-foreground transition-colors hover:text-foreground"
                aria-label={showPassword ? "Hide current password" : "Show current password"}
              >
                {showPassword ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
              </button>
            </div>
            <p className="flex items-center gap-1.5 text-xs leading-5 text-muted-foreground">
              <LockKeyhole className="size-3.5 shrink-0" aria-hidden />
              Required so a stolen session cannot move your account to another inbox.
            </p>
          </div>
        ) : (
          <p className="rounded-lg border border-border bg-background px-3 py-2.5 text-xs leading-5 text-muted-foreground">
            You sign in with {providerLabel}, so there is no Atai password to confirm.
          </p>
        )}

        <div className="flex items-start gap-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2.5 text-xs leading-5 text-muted-foreground">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
          <span>
            When you confirm the link, every device is signed out. You&apos;ll sign in again with the new address.
          </span>
        </div>

        {limit?.detail ? (
          <div
            className={
              limit.tone === "locked"
                ? "flex items-start gap-2 rounded-lg border border-destructive/25 bg-destructive/10 px-3 py-2.5 text-sm text-destructive"
                : limit.tone === "warning"
                  ? "flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-sm text-amber-700 dark:text-amber-300"
                  : "flex items-start gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2.5 text-sm text-muted-foreground"
            }
          >
            {limit.tone === "locked" ? (
              <LockKeyhole className="mt-0.5 size-4 shrink-0" aria-hidden />
            ) : limit.tone === "warning" ? (
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
            ) : (
              <Clock3 className="mt-0.5 size-4 shrink-0" aria-hidden />
            )}
            <p className="leading-5">{limit.detail}</p>
          </div>
        ) : null}

        {error ? (
          <div role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/25 bg-destructive/10 px-3 py-2.5 text-sm text-destructive">
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
            <p className="leading-5">{error}</p>
          </div>
        ) : null}

        <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
          <Button type="button" variant="ghost" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={busy || !newEmail.trim() || (needsPassword && !currentPassword) || Boolean(limit && !limit.enabled)}
          >
            {busy ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden />
                Sending…
              </>
            ) : limit && !limit.enabled ? (
              limit.label
            ) : (
              "Send confirmation link"
            )}
          </Button>
        </div>
      </form>
    </div>
  )
}
