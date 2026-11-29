"use client"

import { useState } from "react"
import Link from "next/link"
import { CheckCircle2, Loader2, MailCheck, XCircle } from "lucide-react"
import { Button, buttonVariants } from "@/components/ui/button"
import { postJson } from "@/lib/client/api"
import { initialVerifyEmailStatus, type VerifyEmailStatus } from "@/lib/auth/verify-email-status"
import { cn } from "@/lib/utils"

/**
 * A verification link opens `ready` and waits for a click. Auto-submitting on
 * mount let an email scanner burn the one-time token before the founder ever
 * opened the message.
 */
export function VerifyEmailClient({ token }: { token?: string }) {
  const [status, setStatus] = useState<VerifyEmailStatus>(() => initialVerifyEmailStatus(token))
  const [message, setMessage] = useState<string | null>(null)

  async function confirm() {
    if (!token) return
    setStatus("verifying")
    setMessage(null)
    try {
      await postJson("/api/auth/verify-email", { token })
      setStatus("success")
    } catch (err) {
      setStatus("error")
      setMessage(err instanceof Error ? err.message : "This verification link is invalid.")
    }
  }

  return (
    <div className="flex flex-col items-center gap-4 text-center">
      {status === "ready" && (
        <>
          <span className="grid size-12 place-items-center rounded-full border border-primary/20 bg-primary/10">
            <MailCheck className="size-6 text-primary" />
          </span>
          <div>
            <p className="text-sm font-semibold text-foreground">Confirm your email</p>
            <p className="mt-1 text-sm leading-6 text-muted-foreground text-pretty">
              Click the button below to confirm this address and unlock your workspace. This link can only be used once.
            </p>
          </div>
          <Button type="button" size="lg" className="mt-2 h-11 w-full" onClick={confirm}>
            Confirm my email
          </Button>
        </>
      )}

      {status === "verifying" && (
        <>
          <span className="grid size-12 place-items-center rounded-full border border-primary/20 bg-primary/10">
            <Loader2 className="size-5 animate-spin text-primary" />
          </span>
          <div>
            <p className="text-sm font-semibold text-foreground">Confirming your email…</p>
            <p className="mt-1 text-sm text-muted-foreground">This only takes a moment.</p>
          </div>
        </>
      )}

      {status === "success" && (
        <>
          <span className="grid size-12 place-items-center rounded-full border border-emerald-500/25 bg-emerald-500/10">
            <CheckCircle2 className="size-6 text-emerald-500" />
          </span>
          <div>
            <p className="text-sm font-semibold text-foreground">Email verified</p>
            <p className="mt-1 text-sm leading-6 text-muted-foreground text-pretty">
              Your email address has been confirmed. You&apos;re all set to keep building with Atai.
            </p>
          </div>
          <Link href="/dashboard?mission=1" className={cn(buttonVariants({ size: "lg" }), "mt-2 h-11 w-full")}>
            Continue onboarding
          </Link>
          <Link
            href="/dashboard"
            className="text-sm font-medium text-primary underline-offset-4 transition-colors hover:underline"
          >
            Skip to dashboard
          </Link>
        </>
      )}

      {(status === "error" || status === "missing") && (
        <>
          <span className="grid size-12 place-items-center rounded-full border border-destructive/25 bg-destructive/10">
            <XCircle className="size-6 text-destructive" />
          </span>
          <div>
            <p className="text-sm font-semibold text-foreground">Verification failed</p>
            <p className="mt-1 text-sm leading-6 text-muted-foreground text-pretty">
              {status === "missing"
                ? "This link is missing a verification token."
                : message ?? "This verification link is invalid or has expired."}
            </p>
          </div>
          <div className="mt-2 flex w-full flex-col gap-2">
            <Link href="/dashboard" className={cn(buttonVariants({ size: "lg" }), "h-11 w-full")}>
              Go to dashboard
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center justify-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <MailCheck className="size-4" />
              Sign in to request a new link
            </Link>
          </div>
        </>
      )}
    </div>
  )
}
