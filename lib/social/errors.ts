export class SocialError extends Error {
  code: string
  status: number
  details?: Record<string, unknown>

  constructor(code: string, message: string, status = 400, details?: Record<string, unknown>) {
    super(message)
    this.name = "SocialError"
    this.code = code
    this.status = status
    this.details = details
  }
}

export class SocialValidationError extends SocialError {
  errors: string[]

  constructor(errors: string[]) {
    super("SOCIAL_POST_INVALID", errors[0] ?? "Check the post and try again.", 422, { errors })
    this.name = "SocialValidationError"
    this.errors = errors
  }
}

export class SocialInsufficientCreditsError extends SocialError {
  required: number
  available: number

  constructor(required: number, available: number) {
    super(
      "INSUFFICIENT_CREDITS",
      `This post costs ${required.toLocaleString()} credits and you have ${available.toLocaleString()} available.`,
      402,
    )
    this.name = "SocialInsufficientCreditsError"
    this.required = required
    this.available = available
  }
}

export class SocialPlanDeniedError extends SocialError {
  constructor(code: string, message: string) {
    super(code, message, 402)
    this.name = "SocialPlanDeniedError"
  }
}
