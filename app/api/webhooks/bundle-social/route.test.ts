import { createHmac } from "node:crypto"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const { applyBundleSocialEvent } = vi.hoisted(() => ({ applyBundleSocialEvent: vi.fn() }))
vi.mock("@/lib/social/webhook-effects", () => ({ applyBundleSocialEvent }))

import { POST } from "./route"

const SECRET = "whsec_test"
const BODY = JSON.stringify({ type: "post.published", data: { teamId: "team_1", id: "post_1", status: "POSTED" } })
const originalSecret = process.env.BUNDLE_SOCIAL_WEBHOOK_SECRET

function sign(body: string): string {
  return createHmac("sha256", SECRET).update(body).digest("hex")
}

function request(signature?: string): Request {
  return new Request("https://atai.ink/api/webhooks/bundle-social", {
    method: "POST",
    headers: signature ? { "x-signature": signature } : {},
    body: BODY,
  })
}

describe("bundle.social webhook route", () => {
  beforeEach(() => {
    process.env.BUNDLE_SOCIAL_WEBHOOK_SECRET = SECRET
    applyBundleSocialEvent.mockReset()
    applyBundleSocialEvent.mockResolvedValue({ handled: true, postId: "post_1" })
  })
  afterEach(() => {
    if (originalSecret === undefined) delete process.env.BUNDLE_SOCIAL_WEBHOOK_SECRET
    else process.env.BUNDLE_SOCIAL_WEBHOOK_SECRET = originalSecret
  })

  it("applies a correctly signed event", async () => {
    const response = await POST(request(sign(BODY)))
    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toMatchObject({ ok: true, data: { handled: true } })
    expect(applyBundleSocialEvent).toHaveBeenCalledTimes(1)
  })

  it("refuses a wrong signature without applying anything", async () => {
    const response = await POST(request("abc"))
    expect(response.status).toBe(401)
    expect(applyBundleSocialEvent).not.toHaveBeenCalled()
  })

  it("is unavailable when the signing secret is missing", async () => {
    delete process.env.BUNDLE_SOCIAL_WEBHOOK_SECRET
    const response = await POST(request(sign(BODY)))
    expect(response.status).toBe(503)
    expect(applyBundleSocialEvent).not.toHaveBeenCalled()
  })
})
