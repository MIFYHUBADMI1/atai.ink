import { afterEach, describe, expect, it, vi } from "vitest"
import { admissionSlots, totalumAdmissionLimits } from "./admission"

afterEach(() => {
  vi.unstubAllEnvs()
})

describe("totalumAdmissionLimits", () => {
  it("defaults to six in-flight calls with two reserved for priority", () => {
    expect(totalumAdmissionLimits()).toEqual({ maxInFlight: 6, priorityReserved: 2 })
  })

  it("never reserves the whole pool", () => {
    vi.stubEnv("COMPUTE_TOTALUM_MAX_IN_FLIGHT", "3")
    vi.stubEnv("COMPUTE_PRIORITY_RESERVED_SLOTS", "99")
    expect(totalumAdmissionLimits()).toEqual({ maxInFlight: 3, priorityReserved: 2 })
  })

  it("clamps a bad max to at least one slot", () => {
    vi.stubEnv("COMPUTE_TOTALUM_MAX_IN_FLIGHT", "0")
    vi.stubEnv("COMPUTE_PRIORITY_RESERVED_SLOTS", "0")
    expect(totalumAdmissionLimits()).toEqual({ maxInFlight: 1, priorityReserved: 0 })
  })

  it("falls back for an empty or non-numeric value instead of reading it as zero", () => {
    vi.stubEnv("COMPUTE_TOTALUM_MAX_IN_FLIGHT", "")
    vi.stubEnv("COMPUTE_PRIORITY_RESERVED_SLOTS", "lots")
    expect(totalumAdmissionLimits()).toEqual({ maxInFlight: 6, priorityReserved: 2 })
  })

  it("caps a huge pool so one bad env value cannot exhaust the provider", () => {
    vi.stubEnv("COMPUTE_TOTALUM_MAX_IN_FLIGHT", "10000")
    expect(totalumAdmissionLimits()).toEqual({ maxInFlight: 64, priorityReserved: 2 })
  })

  it("reserves nothing when the pool is a single slot", () => {
    vi.stubEnv("COMPUTE_TOTALUM_MAX_IN_FLIGHT", "1")
    vi.stubEnv("COMPUTE_PRIORITY_RESERVED_SLOTS", "2")
    expect(totalumAdmissionLimits()).toEqual({ maxInFlight: 1, priorityReserved: 0 })
  })
})

describe("admissionSlots", () => {
  it("lets priority accounts use every slot", () => {
    expect(admissionSlots(true, { maxInFlight: 6, priorityReserved: 2 })).toEqual([0, 1, 2, 3, 4, 5])
  })

  it("keeps normal accounts out of the reserved slice", () => {
    expect(admissionSlots(false, { maxInFlight: 6, priorityReserved: 2 })).toEqual([2, 3, 4, 5])
  })

  it("gives normal accounts the whole pool when nothing is reserved", () => {
    expect(admissionSlots(false, { maxInFlight: 4, priorityReserved: 0 })).toEqual([0, 1, 2, 3])
  })

  it("never leaves normal traffic with zero slots", () => {
    expect(admissionSlots(false, { maxInFlight: 1, priorityReserved: 2 })).toEqual([0])
  })
})
