import "server-only"

import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto"
import { getAuthSecret } from "@/lib/env"

/**
 * Builder credentials are personal API keys. A database dump must not hand
 * someone the ability to spend a founder's Cursor credits or post to their
 * Lovable workspace, so only ciphertext is stored.
 */
const PREFIX = "v1:"
const SALT = "atai.builder-secret"
const INFO = "builder-secret-v1"

function key(): Buffer {
  const explicit = process.env.BUILDER_SECRET_KEY?.trim()
  if (explicit) {
    const bytes = /^[0-9a-f]{64}$/i.test(explicit) ? Buffer.from(explicit, "hex") : Buffer.from(explicit, "base64")
    if (bytes.length !== 32) throw new Error("BUILDER_SECRET_KEY must be 32 bytes (64 hex chars or base64).")
    return bytes
  }
  return Buffer.from(hkdfSync("sha256", getAuthSecret(), SALT, INFO, 32))
}

export function encryptBuilderSecret(secret: string): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", key(), iv)
  const ciphertext = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()])
  return `${PREFIX}${iv.toString("base64url")}.${cipher.getAuthTag().toString("base64url")}.${ciphertext.toString("base64url")}`
}

export function decryptBuilderSecret(stored: string): string {
  if (!stored.startsWith(PREFIX)) return stored
  const [ivPart, tagPart, dataPart] = stored.slice(PREFIX.length).split(".")
  if (!ivPart || !tagPart || !dataPart) throw new Error("Stored builder secret is malformed.")
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(ivPart, "base64url"))
  decipher.setAuthTag(Buffer.from(tagPart, "base64url"))
  return Buffer.concat([decipher.update(Buffer.from(dataPart, "base64url")), decipher.final()]).toString("utf8")
}
