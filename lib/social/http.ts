import "server-only"

import type { NextResponse } from "next/server"
import { fail, failInsufficientCredits } from "@/lib/api/respond"
import { BundleSocialError } from "./bundle/client"
import {
  SocialError,
  SocialInsufficientCreditsError,
  SocialPlanDeniedError,
  SocialValidationError,
} from "./errors"

/** Map the social layer's typed errors to the API's uniform refusal shape. */
export function socialErrorResponse(error: unknown): NextResponse | null {
  if (error instanceof SocialInsufficientCreditsError) {
    return failInsufficientCredits({
      required: error.required,
      available: error.available,
      message: error.message,
    })
  }
  if (error instanceof SocialValidationError) {
    return fail("SOCIAL_POST_INVALID", error.message, 422, undefined, { errors: error.errors })
  }
  if (error instanceof SocialPlanDeniedError) {
    return fail(error.code, error.message, 402)
  }
  if (error instanceof BundleSocialError) {
    if (error.status === 429) return fail("SOCIAL_RATE_LIMITED", error.message, 429)
    if (error.status === 409) return fail("SOCIAL_ACCOUNT_NOT_CONNECTED", error.message, 409)
    if (error.status === 400 || error.status === 422) return fail("SOCIAL_POST_INVALID", error.message, 422)
    return fail("SOCIAL_PROVIDER_ERROR", error.message, 502)
  }
  if (error instanceof SocialError) {
    return fail(error.code, error.message, error.status, undefined, error.details)
  }
  return null
}
