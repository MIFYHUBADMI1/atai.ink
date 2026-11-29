import type { FormEvent } from "react"
import {
  AlertCircle,
  CheckCircle2,
  Clock3,
  LockKeyhole,
  LogOut,
  MailCheck,
  PencilLine,
  RefreshCw,
  Send,
  ShieldCheck,
} from "lucide-react"

import { BrandLogo } from "@/components/brand-logo"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { resendUiState, type VerificationResendState } from "@/lib/auth/verification-resend"

export type EmailGateFeedback = { kind: "success" | "error" | "info"; message: string }

export interface EmailVerificationGateViewProps {
  email: string
  provider: string
  sending: boolean
  checking: boolean
  /** null until the gate has loaded the read-only resend state. */
  resend: VerificationResendState | null
  /** Passed from the container's clock so the countdown re-renders. */
  now: number
  feedback: EmailGateFeedback | null
  changeOpen: boolean
  changeBusy: boolean
  newEmail: string
  currentPassword: string
  needsPassword: boolean
  onResend: () => void
  onCheck: () => void
  onToggleChange: () => void
  onNewEmail: (value: string) => void
  onCurrentPassword: (value: string) => void
  onChangeEmail: (event: FormEvent) => void
  onSignOut: () => void
}

/**
 * Presentational half of the verification gate. Kept hook-free so the copy
 * and action set can be asserted without a DOM.
 */
export function EmailVerificationGateView({
  email,
  provider,
  sending,
  checking,
  resend,
  now,
  feedback,
  changeOpen,
  changeBusy,
  newEmail,
  currentPassword,
  needsPassword,
  onResend,
  onCheck,
  onToggleChange,
  onNewEmail,
  onCurrentPassword,
  onChangeEmail,
  onSignOut,
}: EmailVerificationGateViewProps) {
  const resendUi = resendUiState(resend, now)
  const feedbackTone =
    feedback?.kind === "success"
      ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
      : feedback?.kind === "error"
        ? "border-destructive/25 bg-destructive/10 text-destructive"
        : "border-primary/20 bg-primary/5 text-foreground"

  return (
    <main className="workspace-environment flex min-h-svh flex-col items-center justify-center px-4 py-12 sm:px-6">
      <span className="workspace-signal" aria-hidden="true" />
      <div className="relative z-10 w-full max-w-md">
        <div className="mb-8 flex justify-center">
          <BrandLogo href="/" size={40} />
        </div>

        <div className="auth-glass-card rounded-2xl p-6 sm:p-8">
          <div className="flex flex-col items-center text-center">
            <span className="grid size-14 place-items-center rounded-full border border-primary/20 bg-primary/10">
              <MailCheck className="size-7 text-primary" aria-hidden />
            </span>
            <p className="mt-5 font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
              One more step
            </p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-foreground">
              Verify your email to continue
            </h1>
            <p className="mt-3 text-sm leading-6 text-muted-foreground text-pretty">
              Your workspace is locked until we know this address is yours. We sent a verification link to
            </p>
            <p className="mt-2 max-w-full break-all rounded-lg border border-border bg-background px-3 py-2 text-sm font-medium text-foreground">
              {email}
            </p>
          </div>

          <ol className="mt-6 space-y-3 rounded-xl border border-border bg-background/60 p-4 text-left">
            {[
              "Open the email from Atai.",
              "Click the verification link inside it.",
              "Come back here — your workspace unlocks automatically.",
            ].map((step, index) => (
              <li key={step} className="flex items-start gap-3 text-sm text-muted-foreground">
                <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-primary/10 text-[11px] font-semibold text-primary">
                  {index + 1}
                </span>
                <span className="leading-6">{step}</span>
              </li>
            ))}
          </ol>

          {feedback ? (
            <div className={`mt-5 flex items-start gap-2 rounded-lg border px-3 py-2.5 text-sm ${feedbackTone}`}>
              {feedback.kind === "success" ? (
                <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
              ) : feedback.kind === "error" ? (
                <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
              ) : (
                <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
              )}
              <p className="leading-6">{feedback.message}</p>
            </div>
          ) : null}

          <div className="mt-6 flex flex-col gap-2">
            <Button
              type="button"
              size="lg"
              className="h-11 w-full"
              onClick={onResend}
              disabled={sending || resendUi.disabled}
            >
              {resendUi.disabled && resendUi.tone !== "warning" ? (
                <Clock3 className="size-4" aria-hidden />
              ) : (
                <Send className="size-4" aria-hidden />
              )}
              {sending ? "Sending…" : resendUi.label}
            </Button>
            {resendUi.detail ? (
              <div
                className={
                  resendUi.tone === "locked"
                    ? "flex items-start gap-2 rounded-lg border border-destructive/25 bg-destructive/10 px-3 py-2.5 text-sm text-destructive"
                    : resendUi.tone === "warning"
                      ? "flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-sm text-amber-700 dark:text-amber-300"
                      : "flex items-start gap-2 px-1 text-xs leading-5 text-muted-foreground"
                }
              >
                {resendUi.tone === "locked" ? (
                  <LockKeyhole className="mt-0.5 size-4 shrink-0" aria-hidden />
                ) : resendUi.tone === "warning" ? (
                  <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
                ) : null}
                <p className="leading-5">{resendUi.detail}</p>
              </div>
            ) : null}
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="h-11 w-full"
              onClick={onCheck}
              disabled={checking}
            >
              <RefreshCw className={checking ? "size-4 animate-spin" : "size-4"} aria-hidden />
              {checking ? "Checking…" : "Check again"}
            </Button>
          </div>

          <div className="mt-5 border-t border-border pt-5">
            {!changeOpen ? (
              <button
                type="button"
                onClick={onToggleChange}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline"
              >
                <PencilLine className="size-4" aria-hidden />
                Wrong address? Change your email
              </button>
            ) : (
              <form onSubmit={onChangeEmail} className="flex flex-col gap-3 text-left">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="gate-new-email">New email address</Label>
                  <Input
                    id="gate-new-email"
                    type="email"
                    autoComplete="email"
                    value={newEmail}
                    onChange={(event) => onNewEmail(event.target.value)}
                    placeholder="you@example.com"
                    required
                  />
                </div>
                {needsPassword ? (
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="gate-current-password">Current password</Label>
                    <Input
                      id="gate-current-password"
                      type="password"
                      autoComplete="current-password"
                      value={currentPassword}
                      onChange={(event) => onCurrentPassword(event.target.value)}
                      placeholder="Required to change your email"
                      required
                    />
                  </div>
                ) : (
                  <p className="text-xs leading-5 text-muted-foreground">
                    You signed in with {provider === "github" ? "GitHub" : "Google"}, so no password is needed.
                  </p>
                )}
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Button type="submit" className="h-10 flex-1" disabled={changeBusy}>
                    {changeBusy ? "Sending…" : "Send confirmation link"}
                  </Button>
                  <Button type="button" variant="ghost" className="h-10" onClick={onToggleChange} disabled={changeBusy}>
                    Cancel
                  </Button>
                </div>
              </form>
            )}
          </div>
        </div>

        <div className="mt-6 flex items-center justify-center">
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
          >
            <LogOut className="size-4" aria-hidden />
            Wrong account? Sign out
          </button>
        </div>
      </div>
    </main>
  )
}
