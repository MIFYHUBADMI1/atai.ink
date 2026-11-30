"use client"

import { useCallback, useEffect, useState, type FormEvent } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

import { EmailVerificationGateView, type EmailGateFeedback } from "@/components/auth/email-verification-gate-view"
import { jsonFetcher, postJson, useSession, type SessionInfo } from "@/lib/client/api"
import { signOutClient } from "@/lib/auth/session-reset"
import type { VerificationResendState } from "@/lib/auth/verification-resend"

type ResendResult = (
  | { sent: true }
  | { sent: false; reason: "unconfigured" | "delivery_failed" }
  | { alreadyVerified: true }
) & { resend?: VerificationResendState }

type ChangeResult = { sent: true } | { sent: false; reason: "unconfigured" | "delivery_failed" }

/**
 * The locked-out state for an account that has not verified its email.
 * Everything inside the workspace is behind `requireUser()`, which refuses an
 * unverified account; this page is the only internal surface it can reach.
 */
export function EmailVerificationGate({
  email,
  provider,
  next,
}: {
  email: string
  provider: string
  next: string
}) {
  const router = useRouter()
  const { refresh } = useSession()
  const [sending, setSending] = useState(false)
  const [checking, setChecking] = useState(false)
  const [feedback, setFeedback] = useState<EmailGateFeedback | null>(null)
  const [changeOpen, setChangeOpen] = useState(false)
  const [changeBusy, setChangeBusy] = useState(false)
  const [newEmail, setNewEmail] = useState("")
  const [currentPassword, setCurrentPassword] = useState("")
  const [resend, setResend] = useState<VerificationResendState | null>(null)
  const [now, setNow] = useState(() => Date.now())

  const refreshResendState = useCallback(async () => {
    try {
      const data = await jsonFetcher<{ resend: VerificationResendState }>("/api/auth/resend-verification")
      setResend(data.resend)
    } catch {
      // The server enforces the same policy; a read failure must not hide the
      // gate or pretend the button is available.
    }
  }, [])

  useEffect(() => {
    void refreshResendState()
  }, [refreshResendState])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  async function handleResend() {
    setSending(true)
    setFeedback(null)
    try {
      const result = await postJson<ResendResult>("/api/auth/resend-verification")
      if (result.resend) setResend(result.resend)
      if ("alreadyVerified" in result && result.alreadyVerified) {
        await refresh()
        router.replace(next)
        return
      }
      if ("sent" in result && result.sent) {
        if (!result.resend) {
          toast.success("Verification email sent. Check your inbox.")
          setFeedback({ kind: "success", message: `Verification email sent to ${email}.` })
        } else {
          const remaining = result.resend.remaining
          const locked = result.resend.reason === "locked" || Boolean(result.resend.lockedUntil)
          if (locked || remaining === 0) {
            toast.warning("No resends left — resends are locked for 24 hours.")
            setFeedback({
              kind: "success",
              message: "Verification email sent. That was your last resend for 24 hours, so resends are now locked.",
            })
          } else if (remaining === 1) {
            toast.success("Verification email sent. 1 resend left today.")
            toast.warning("This is your last resend for 24 hours. If you hit the limit, resends will be locked for 24 hours.")
            setFeedback({
              kind: "success",
              message: "Verification email sent. You have 1 resend left today — using it will lock resends for 24 hours.",
            })
          } else {
            toast.success(`Verification email sent. You have ${remaining} resends left today.`)
            setFeedback({
              kind: "success",
              message: `Verification email sent to ${email}. You have ${remaining} resends left today.`,
            })
          }
        }
      } else if ("reason" in result && result.reason === "unconfigured") {
        const message = "Email delivery isn't configured on this deployment yet. Contact hi@atai.ink for help."
        toast.error(message)
        setFeedback({ kind: "error", message })
      } else {
        const message = "We couldn't send the email. Please try again in a moment."
        toast.error(message)
        setFeedback({ kind: "error", message })
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "We couldn't send the email."
      toast.error(message)
      setFeedback({ kind: "error", message })
      await refreshResendState()
    } finally {
      setSending(false)
    }
  }

  async function handleCheck() {
    setChecking(true)
    setFeedback(null)
    try {
      const data = await jsonFetcher<SessionInfo>("/api/me")
      if (data.user.emailVerified) {
        await refresh()
        router.replace(next)
        return
      }
      setFeedback({ kind: "info", message: "Not verified yet. Open the link in your inbox, then check again." })
    } catch (error) {
      setFeedback({ kind: "error", message: error instanceof Error ? error.message : "We couldn't check your status." })
    } finally {
      setChecking(false)
    }
  }

  async function handleChangeEmail(event: FormEvent) {
    event.preventDefault()
    setChangeBusy(true)
    setFeedback(null)
    try {
      const result = await postJson<ChangeResult>("/api/auth/change-email", { newEmail, currentPassword })
      if ("sent" in result && result.sent) {
        setFeedback({
          kind: "success",
          message: `Confirmation sent to ${newEmail}. Open it to finish changing your address.`,
        })
        setChangeOpen(false)
        setNewEmail("")
        setCurrentPassword("")
        await refreshResendState()
      } else if ("reason" in result && result.reason === "unconfigured") {
        setFeedback({
          kind: "error",
          message: "Email delivery isn't configured on this deployment yet. Contact hi@atai.ink for help.",
        })
      } else {
        setFeedback({ kind: "error", message: "We couldn't send the confirmation email. Please try again." })
      }
    } catch (error) {
      setFeedback({ kind: "error", message: error instanceof Error ? error.message : "We couldn't change your email." })
    } finally {
      setChangeBusy(false)
    }
  }

  async function handleSignOut() {
    try {
      await signOutClient()
    } catch {
      setFeedback({ kind: "error", message: "We couldn't sign you out. Please try again." })
    }
  }

  return (
    <EmailVerificationGateView
      email={email}
      provider={provider}
      sending={sending}
      checking={checking}
      resend={resend}
      now={now}
      feedback={feedback}
      changeOpen={changeOpen}
      changeBusy={changeBusy}
      newEmail={newEmail}
      currentPassword={currentPassword}
      needsPassword={provider === "password"}
      onResend={handleResend}
      onCheck={handleCheck}
      onToggleChange={() => setChangeOpen((open) => !open)}
      onNewEmail={setNewEmail}
      onCurrentPassword={setCurrentPassword}
      onChangeEmail={handleChangeEmail}
      onSignOut={handleSignOut}
    />
  )
}
