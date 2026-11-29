"use client"

import { useState, type FormEvent } from "react"
import { useRouter } from "next/navigation"

import { EmailVerificationGateView, type EmailGateFeedback } from "@/components/auth/email-verification-gate-view"
import { jsonFetcher, postJson, useSession, type SessionInfo } from "@/lib/client/api"

type ResendResult =
  | { sent: true }
  | { sent: false; reason: "unconfigured" | "delivery_failed" }
  | { alreadyVerified: true }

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

  async function handleResend() {
    setSending(true)
    setFeedback(null)
    try {
      const result = await postJson<ResendResult>("/api/auth/resend-verification")
      if ("alreadyVerified" in result && result.alreadyVerified) {
        await refresh()
        router.replace(next)
        return
      }
      if ("sent" in result && result.sent) {
        setFeedback({ kind: "success", message: `Verification email sent to ${email}. Open it to finish.` })
      } else if ("reason" in result && result.reason === "unconfigured") {
        setFeedback({
          kind: "error",
          message: "Email delivery isn't configured on this deployment yet. Contact hi@atai.ink for help.",
        })
      } else {
        setFeedback({ kind: "error", message: "We couldn't send the email. Please try again in a moment." })
      }
    } catch (error) {
      setFeedback({ kind: "error", message: error instanceof Error ? error.message : "We couldn't send the email." })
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
      await postJson("/api/auth/logout")
    } finally {
      router.replace("/login")
    }
  }

  return (
    <EmailVerificationGateView
      email={email}
      provider={provider}
      sending={sending}
      checking={checking}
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
