import { describe, expect, it } from "vitest"

import { BUSINESS_REFRESH_INTERVAL_MS } from "./business-auto-refresh"

describe("BusinessAutoRefresh", () => {
  it("refreshes the server tree every three minutes", () => {
    expect(BUSINESS_REFRESH_INTERVAL_MS).toBe(180_000)
  })
})
