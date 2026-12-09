import { describe, expect, it } from "vitest"

import { derivePostStatus, targetStatusForProvider, viewStatusForProvider } from "./status"

describe("social post status mapping", () => {
  it("maps provider states and leaves an unknown state unknown", () => {
    expect(viewStatusForProvider("SCHEDULED")).toBe("scheduled")
    expect(viewStatusForProvider("POSTED")).toBe("posted")
    expect(viewStatusForProvider("WHAT")).toBe("unknown")
  })

  it("maps target states", () => {
    expect(targetStatusForProvider("POSTED")).toBe("posted")
    expect(targetStatusForProvider("ERROR")).toBe("failed")
    expect(targetStatusForProvider("PROCESSING")).toBe("pending")
  })

  it("turns a posted result with a failed target into partial", () => {
    expect(
      derivePostStatus({
        providerStatus: "POSTED",
        targets: [
          { platform: "x", status: "posted" },
          { platform: "linkedin", status: "failed" },
        ],
      }),
    ).toBe("partial")
  })
})
