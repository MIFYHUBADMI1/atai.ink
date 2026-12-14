import "server-only"

import { createHmac } from "node:crypto"

import { BRANDS } from "./brands"

/**
 * The private demo is a normal password account. Its credentials are shown
 * only in the admin seeding page, never in public docs or a client bundle.
 * Deriving the password from the deployment secret keeps a working login out
 * of the repository while staying stable across reseeds.
 */
export const DEMO_PRIVATE_EMAIL = BRANDS.private.user.email

const derived = createHmac("sha256", process.env.AUTH_SECRET || "atai-demo-private")
  .update("atai-demo-private-password-v1")
  .digest("base64url")
  .slice(0, 24)

export const DEMO_PRIVATE_PASSWORD = `Atai-${derived}`
