import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from "node:crypto"
import { getAuthSecret } from "@/lib/env"

const PREFIX = "v1:"
const SALT = "atai.agent-report-share"
const INFO = "agent-report-share-v1"

function key(): Buffer {
  return Buffer.from(hkdfSync("sha256", getAuthSecret(), SALT, INFO, 32))
}

/** 24 random bytes, base64url. The URL is the only place the plaintext lives. */
export function createShareToken(): string {
  return randomBytes(24).toString("base64url")
}

/** Lookup key. The database never stores the plaintext token. */
export function hashShareToken(token: string): string {
  return createHash("sha256").update(token).digest("hex")
}

/** Lets the owner copy the link again without storing a working token in the clear. */
export function encryptShareToken(token: string): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", key(), iv)
  const ciphertext = Buffer.concat([cipher.update(token, "utf8"), cipher.final()])
  return `${PREFIX}${iv.toString("base64url")}.${cipher.getAuthTag().toString("base64url")}.${ciphertext.toString("base64url")}`
}

export function decryptShareToken(stored: string): string {
  if (!stored.startsWith(PREFIX)) throw new Error("Stored share token is not encrypted.")
  const [ivPart, tagPart, dataPart] = stored.slice(PREFIX.length).split(".")
  if (!ivPart || !tagPart || !dataPart) throw new Error("Stored share token is malformed.")
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(ivPart, "base64url"))
  decipher.setAuthTag(Buffer.from(tagPart, "base64url"))
  return Buffer.concat([decipher.update(Buffer.from(dataPart, "base64url")), decipher.final()]).toString("utf8")
}
