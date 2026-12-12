import { describe, expect, it } from "vitest"
import { createShareToken, decryptShareToken, encryptShareToken, hashShareToken } from "./share-token"

describe("agent report share token", () => {
  it("creates an unguessable token and a stable lookup hash", () => {
    const token = createShareToken()

    expect(token.length).toBeGreaterThan(20)
    expect(createShareToken()).not.toBe(token)
    expect(hashShareToken(token)).toBe(hashShareToken(token))
    expect(hashShareToken(token)).not.toBe(hashShareToken(`${token}x`))
  })

  it("round-trips the encrypted token without leaving it readable", () => {
    const token = createShareToken()
    const sealed = encryptShareToken(token)

    expect(sealed.startsWith("v1:")).toBe(true)
    expect(sealed).not.toContain(token)
    expect(decryptShareToken(sealed)).toBe(token)
  })

  it("rejects tampered ciphertext and plaintext", () => {
    const sealed = encryptShareToken("token")
    const [iv, tag, data] = sealed.slice(3).split(".")
    const flipped = Buffer.from(data, "base64url")
    flipped[0] ^= 0xff

    expect(() => decryptShareToken(`v1:${iv}.${tag}.${flipped.toString("base64url")}`)).toThrow()
    expect(() => decryptShareToken("plaintext")).toThrow()
  })
})
