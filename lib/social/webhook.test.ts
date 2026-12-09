import { createHmac } from "crypto"
import { describe, expect, it } from "vitest"

import {
  eventProviderPost,
  eventTeamId,
  parseBundleSocialEvent,
  verifyBundleSocialSignature,
} from "./webhook"

const SECRET = "whsec_test"

function sign(body: string): string {
  return createHmac("sha256", SECRET).update(body).digest("hex")
}

describe("bundle.social webhook", () => {
  const body = JSON.stringify({ type: "post.posted", data: { teamId: "team_1", post: { id: "post_1" } } })

  it("accepts a lowercase hex HMAC-SHA256 signature", () => {
    expect(verifyBundleSocialSignature(body, sign(body), SECRET)).toBe(true)
    expect(verifyBundleSocialSignature(body, sign(body).toUpperCase(), SECRET)).toBe(true)
  })

  it("rejects a wrong, missing or length-mismatched signature", () => {
    expect(verifyBundleSocialSignature(body, "abc", SECRET)).toBe(false)
    expect(verifyBundleSocialSignature(body, null, SECRET)).toBe(false)
    expect(verifyBundleSocialSignature(body, sign(`${body} `), SECRET)).toBe(false)
  })

  it("parses a valid event and rejects malformed payloads", () => {
    expect(parseBundleSocialEvent(body)).toMatchObject({ type: "post.posted" })
    expect(parseBundleSocialEvent("not json")).toBeNull()
    expect(parseBundleSocialEvent(JSON.stringify({ type: "post.posted", data: [] }))).toBeNull()
    expect(parseBundleSocialEvent(JSON.stringify({ data: {} }))).toBeNull()
  })

  it("extracts the team and the provider post from both event shapes", () => {
    const event = parseBundleSocialEvent(body)!
    expect(eventTeamId(event)).toBe("team_1")
    expect(eventProviderPost(event)).toMatchObject({ id: "post_1" })

    const flat = parseBundleSocialEvent(
      JSON.stringify({ type: "post.posted", data: { team_id: "team_2", id: "post_2", status: "POSTED" } }),
    )!
    expect(eventTeamId(flat)).toBe("team_2")
    expect(eventProviderPost(flat)).toMatchObject({ id: "post_2" })

    const team = parseBundleSocialEvent(JSON.stringify({ type: "team.updated", data: { id: "team_3" } }))!
    expect(eventTeamId(team)).toBe("team_3")
  })
})
