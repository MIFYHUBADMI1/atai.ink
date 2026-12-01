/**
 * Atai SDK — Calendar capability.
 *
 * Provider-neutral calendar/scheduling (`calendar`/`listBookings`, `calendar`/`createBooking`). The application
 * never learns which calendar provider Atai operates behind the runtime.
 *
 * @module capabilities/calendar
 */

import { AtaiError } from "../errors.js"
import { execute } from "../transport.js"
import type { ResolvedConfig } from "../config.js"
import type {
  AtaiRequestOptions,
  CalendarListBookingsInput,
  CalendarListBookingsResult,
  CalendarCreateBookingInput,
  CalendarCreateBookingResult,
} from "../types.js"

/** Client-side validation (developer experience only; the server is authoritative). */
function validateListBookingsInput(input: CalendarListBookingsInput): void {
  if (input === null || typeof input !== "object") {
    throw new AtaiError("atai_invalid_request", "List bookings input must be an object.")
  }
  if (input.limit !== undefined && (typeof input.limit !== "number" || !Number.isInteger(input.limit) || input.limit < 1 || input.limit > 50)) {
    throw new AtaiError("atai_invalid_request", "`limit` must be an integer between 1 and 50 when provided.")
  }
  if (input.status !== undefined && !["upcoming", "past", "cancelled"].includes(input.status)) {
    throw new AtaiError("atai_invalid_request", "`status` must be upcoming, past or cancelled when provided.")
  }
}

function validateCreateBookingInput(input: CalendarCreateBookingInput): void {
  if (input === null || typeof input !== "object") {
    throw new AtaiError("atai_invalid_request", "Create booking input must be an object with required fields.")
  }
  if (typeof input.start !== "string" || Number.isNaN(Date.parse(input.start))) {
    throw new AtaiError("atai_invalid_request", "Create booking requires a parseable `start` (ISO 8601).")
  }
  if (input.eventTypeId !== undefined && (!Number.isInteger(input.eventTypeId) || input.eventTypeId < 1)) {
    throw new AtaiError("atai_invalid_request", "`eventTypeId` must be a positive integer when provided.")
  }
  if (!input.attendee || typeof input.attendee !== "object") {
    throw new AtaiError("atai_invalid_request", "Create booking requires an `attendee` object.")
  }
  if (typeof input.attendee.name !== "string" || input.attendee.name.length === 0) {
    throw new AtaiError("atai_invalid_request", "The attendee requires a non-empty `name`.")
  }
  if (typeof input.attendee.email !== "string" || !input.attendee.email.includes("@")) {
    throw new AtaiError("atai_invalid_request", "The attendee requires a valid `email`.")
  }
}

/** The Atai calendar capability. Exposed as `atai.calendar` on the client. */
export class CalendarCapability {
  constructor(private readonly config: ResolvedConfig) {}

  /** List bookings (`calendar`/`listBookings`). */
  async listBookings(input: CalendarListBookingsInput, options?: AtaiRequestOptions): Promise<CalendarListBookingsResult> {
    validateListBookingsInput(input)

    const body = {
      capability: "calendar",
      operation: "listBookings",
      input: {
        ...(input.limit !== undefined ? { limit: input.limit } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
      },
    }

    const { envelope } = await execute<typeof body, CalendarListBookingsResult>(this.config, {
      path: "",
      method: "POST",
      body,
      options,
    })

    return assertListBookingsResult(envelope.data.data)
  }

  /** Create a booking (`calendar`/`createBooking`). */
  async createBooking(input: CalendarCreateBookingInput, options?: AtaiRequestOptions): Promise<CalendarCreateBookingResult> {
    validateCreateBookingInput(input)

    const body = {
      capability: "calendar",
      operation: "createBooking",
      input: {
        start: input.start,
        ...(input.eventTypeId !== undefined ? { eventTypeId: input.eventTypeId } : {}),
        attendee: {
          name: input.attendee.name,
          email: input.attendee.email,
          ...(input.attendee.timeZone !== undefined ? { timeZone: input.attendee.timeZone } : {}),
          ...(input.attendee.phoneNumber !== undefined ? { phoneNumber: input.attendee.phoneNumber } : {}),
          ...(input.attendee.language !== undefined ? { language: input.attendee.language } : {}),
        },
        ...(input.metadata !== undefined ? { metadata: input.metadata } : {}),
      },
    }

    const { envelope } = await execute<typeof body, CalendarCreateBookingResult>(this.config, {
      path: "",
      method: "POST",
      body,
      options,
    })

    return assertCreateBookingResult(envelope.data.data)
  }
}

/** Narrow runtime check on the returned payload (server responses are never trusted blindly). */
function assertListBookingsResult(payload: unknown): CalendarListBookingsResult {
  if (typeof payload !== "object" || payload === null || !Array.isArray((payload as Record<string, unknown>).bookings)) {
    throw new AtaiError("atai_invalid_response", "The Atai Runtime API returned an unexpected response shape.")
  }
  return payload as unknown as CalendarListBookingsResult
}

function assertCreateBookingResult(payload: unknown): CalendarCreateBookingResult {
  if (typeof payload !== "object" || payload === null) {
    throw new AtaiError("atai_invalid_response", "The Atai Runtime API returned an unexpected response shape.")
  }
  const p = payload as Record<string, unknown>
  if (typeof p.id !== "string" || typeof p.uid !== "string" || typeof p.start !== "string") {
    throw new AtaiError("atai_invalid_response", "The Atai Runtime API returned an unexpected response shape.")
  }
  return payload as unknown as CalendarCreateBookingResult
}
