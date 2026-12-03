import { describe, expect, it, vi } from "vitest"

import { sendBusinessNotification } from "./business-email"

const template = { subject: "Subject", html: "<p>Hi</p>", text: "Hi" }
const allOn = { weeklySummary: true, lowCredits: true, connectionFailures: true, security: true }

describe("sendBusinessNotification", () => {
  it("sends when the preference is on", async () => {
    const send = vi.fn(async () => {})
    const result = await sendBusinessNotification({
      businessId: "biz_1",
      kind: "weeklySummary",
      to: "owner@example.com",
      template,
      send,
      read: async () => allOn,
    })
    expect(result).toBe("sent")
    expect(send).toHaveBeenCalledWith({ to: "owner@example.com", ...template })
  })

  it("skips a normal notice when the preference is off", async () => {
    const send = vi.fn(async () => {})
    const result = await sendBusinessNotification({
      businessId: "biz_1",
      kind: "lowCredits",
      to: "owner@example.com",
      template,
      send,
      read: async () => ({ ...allOn, lowCredits: false }),
    })
    expect(result).toBe("skipped")
    expect(send).not.toHaveBeenCalled()
  })

  it("fails closed for a normal notice when preferences cannot be read", async () => {
    const send = vi.fn(async () => {})
    const result = await sendBusinessNotification({
      businessId: "biz_1",
      kind: "weeklySummary",
      to: "owner@example.com",
      template,
      send,
      read: async () => {
        throw new Error("db down")
      },
    })
    expect(result).toBe("skipped")
    expect(send).not.toHaveBeenCalled()
  })

  it("fails open for a security notice when preferences cannot be read", async () => {
    const send = vi.fn(async () => {})
    const result = await sendBusinessNotification({
      businessId: "biz_1",
      kind: "security",
      to: "owner@example.com",
      template,
      send,
      read: async () => {
        throw new Error("db down")
      },
    })
    expect(result).toBe("sent")
    expect(send).toHaveBeenCalledTimes(1)
  })

  it("reports a delivery failure without throwing", async () => {
    const result = await sendBusinessNotification({
      businessId: "biz_1",
      kind: "security",
      to: "owner@example.com",
      template,
      send: async () => {
        throw new Error("smtp down")
      },
      read: async () => allOn,
    })
    expect(result).toBe("failed")
  })
})
