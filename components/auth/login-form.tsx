"use client"

import { useSearchParams } from "next/navigation"
import { AuthPageAdapter } from "@/components/auth/auth-panel"

const OAUTH_ERROR_MESSAGE = "We couldn't sign you in. Please try again."

export function LoginForm() {
  const searchParams = useSearchParams()
  const error = searchParams.get("error")
  const next = searchParams.get("next") || undefined

  let initialError: string | undefined
  if (error === "google_auth_failed" || error === "github_auth_failed") initialError = OAUTH_ERROR_MESSAGE
  if (error === "github_no_email") {
    initialError = "Your GitHub account has no verified email. Please verify an email in GitHub settings and try again."
  }
  if (error === "github_already_linked") {
    initialError = "That email is already linked to a different GitHub account. Sign in with your password instead."
  }
  if (error === "google_email_unverified") {
    initialError = "Google hasn't verified that email address, so we can't link it to an existing Atai account. Sign in with your password instead."
  }
  if (error === "account_banned") initialError = "This account has been banned. Please contact support."
  if (error === "account_suspended") initialError = "This account has been suspended. Please contact support."
  if (error === "session_verify_email_failed") initialError = "We couldn't send the sign-in verification code. Please try again."

  return <AuthPageAdapter initialView="login" next={next} initialError={initialError} />
}
