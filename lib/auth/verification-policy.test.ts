import { describe, expect, it } from "vitest"

import { AppError } from "@/lib/errors"
import { assertEmailVerified } from "./verification-policy"

describe("assertEmailVerified", () => {
  it("refuses an unverified account with the 403 code the client understands", () => {
    try {
      assertEmailVerified({ emailVerified: false })
    } catch (error) {
      expect(error).toBeInstanceOf(AppError)
      expect((error as AppError).code).toBe("EMAIL_NOT_VERIFIED")
      expect((error as AppError).status).toBe(403)
      return
    }
    throw new Error("expected assertEmailVerified to throw")
  })

  it("allows a verified account", () => {
    expect(() => assertEmailVerified({ emailVerified: true })).not.toThrow()
  })
})
