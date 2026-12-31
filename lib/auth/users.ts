import { ObjectId, type ClientSession } from "mongodb"
import { usersCol, ensureIndexes } from "@/lib/db/collections"
import { buildUpdate } from "@/lib/db/update"
import type { UserDoc } from "@/lib/types/db"
import { cryptoId } from "@/lib/store/store"
import { grantCredits } from "@/lib/billing/credit-service"
import { getRewardSettings } from "@/lib/billing/runtime-config"
import { logger } from "@/lib/logging/logger"
import { keepAlive } from "@/lib/server/keep-alive"
import { trackAtaiSignup } from "@/lib/atai/analytics"

async function getStartingCredits(): Promise<number> {
  const { welcomeBonus } = await getRewardSettings()
  return welcomeBonus
}

/**
 * Every new account joins the Atai blog/newsletter list, and existing accounts
 * join on their next sign-in. This is best-effort: a newsletter write must
 * never fail registration or sign-in. An explicit unsubscribe is never
 * overridden, and the link in every newsletter remains the way out.
 */
async function ensureNewsletterSubscription(
  userId: string,
  email: string,
  source: string,
  name?: string,
): Promise<void> {
  try {
    const { ensureNewsletterSubscription: ensure } = await import("@/lib/blog/store")
    await ensure(email, source, name)
  } catch (error) {
    logger.error("auth.users", "newsletter subscription failed", { userId, source, error })
  }
}

async function subscribeNewUserToNewsletter(userId: string, email: string, name?: string): Promise<void> {
  await ensureNewsletterSubscription(userId, email, "account_signup", name)
}

/**
 * Record a signup conversion in Atai. Best-effort and non-blocking: a tracking
 * failure must never fail registration, and the work runs after the response.
 */
function trackNewAccount(userId: string): void {
  keepAlive(trackAtaiSignup(userId))
}

export interface PublicUser {
  id: string
  email: string
  name: string
  authProvider: "password" | "google" | "github"
  emailVerified: boolean
  imageUrl?: string
  githubUsername?: string
  /** Connection STATUS only — the access token itself never leaves the server. */
  githubConnected?: boolean
  /** Connection STATUS only — the Google subject id never leaves the server. */
  googleConnected?: boolean
  credits: number
  isAdmin?: boolean
  isDemo?: boolean
  demoKind?: "public" | "private"
  onboarding?: {
    source?: string
    role?: string
    signalType?: string
    businessDescription?: string
    destination?: string
    businessGoal?: string
    revenueTarget?: string
    targetUsers?: string
    effortScale?: number
    hoursPerDay?: string
    intent?: string
    selectedPlanId?: string
    path?: string
    completedAt?: number
    dismissedAt?: number
  }
  suspended?: boolean
  banned?: boolean
  createdAt: number
  theme?: "system" | "dark" | "light" | "light-blue" | "glass"
}

function toPublicUser(doc: UserDoc): PublicUser {
  return {
    id: doc.id,
    email: doc.email,
    name: doc.name,
    authProvider: doc.authProvider,
    emailVerified: doc.emailVerified,
    imageUrl: doc.imageUrl,
    githubUsername: doc.githubUsername,
    githubConnected: Boolean(doc.githubAccessToken),
    googleConnected: Boolean(doc.googleId),
    credits: doc.credits,
    isAdmin: doc.isAdmin,
    isDemo: doc.isDemo,
    demoKind: doc.demoKind,
    onboarding: doc.onboarding,
    suspended: doc.suspended,
    banned: doc.banned,
    createdAt: doc.createdAt,
    theme: doc.theme,
  }
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase()
}

export async function findUserByEmail(email: string): Promise<UserDoc | null> {
  await ensureIndexes()
  const col = await usersCol()
  return col.findOne({ email: normalizeEmail(email), deletedAt: { $exists: false } })
}

export async function findUserById(id: string): Promise<UserDoc | null> {
  const col = await usersCol()
  return col.findOne({ id, deletedAt: { $exists: false } })
}

export async function findUserByGoogleId(googleId: string): Promise<UserDoc | null> {
  const col = await usersCol()
  return col.findOne({ googleId, deletedAt: { $exists: false } })
}

/** Create a brand-new password-auth user. Callers must have already checked
 * for an existing email (spec section 3). */
export async function createPasswordUser(params: {
  email: string
  name: string
  passwordHash: string
}): Promise<UserDoc> {
  await ensureIndexes()
  const col = await usersCol()
  const now = Date.now()
  const doc: UserDoc = {
    _id: new ObjectId(),
    id: `user_${cryptoId()}`,
    email: normalizeEmail(params.email),
    name: params.name,
    passwordHash: params.passwordHash,
    authProvider: "password",
    emailVerified: false,
    // Password users start with 0 credits — credits are granted on email
    // verification (see markEmailVerified). Google-auth users are pre-verified
    // by Google and receive the welcome bonus immediately.
    credits: 0,
    subscriptionCredits: 0,
    permanentCredits: 0,
    createdAt: now,
    updatedAt: now,
  }
  await col.insertOne(doc)
  await subscribeNewUserToNewsletter(doc.id, doc.email, doc.name)
  trackNewAccount(doc.id)
  return doc
}

/** Create a Google-auth user (already verified — Google verified the email). */
export async function createGoogleUser(params: {
  email: string
  name: string
  googleId: string
  imageUrl?: string
}): Promise<UserDoc> {
  await ensureIndexes()
  const col = await usersCol()
  const now = Date.now()
  const userId = `user_${cryptoId()}`
  const doc: UserDoc = {
    _id: new ObjectId(),
    id: userId,
    email: normalizeEmail(params.email),
    name: params.name,
    authProvider: "google",
    googleId: params.googleId,
    emailVerified: true,
    imageUrl: params.imageUrl,
    credits: 0, // Credits granted via credit-service below
    subscriptionCredits: 0,
    permanentCredits: 0,
    createdAt: now,
    updatedAt: now,
  }
  await col.insertOne(doc)
  await subscribeNewUserToNewsletter(userId, doc.email, doc.name)
  trackNewAccount(userId)

  // Grant welcome credits via credit-service
  await grantCredits({
    userId,
    creditType: "permanent",
    amount: await getStartingCredits(),
    transactionType: "signup_bonus",
    idempotencyKey: `signup_${userId}_google`,
    metadata: {
      reason: "Google signup — welcome credits",
      authProvider: "google",
    },
  })

  // Fetch updated user with new balance
  const updatedUser = await col.findOne({ id: userId })
  return updatedUser!
}

/** Link a Google identity onto an existing password-auth account with the
 * same email (spec's account-linking-by-email algorithm).
 *
 * Google already verified the email as part of OAuth, so we also mark it
 * verified and grant welcome credits if this is the first time. */
export async function linkGoogleToUser(userId: string, googleId: string, imageUrl?: string): Promise<void> {
  const col = await usersCol()
  const user = await col.findOne({ id: userId, deletedAt: { $exists: false } })
  const wasVerified = user?.emailVerified ?? false

  if (!wasVerified) {
    // Google verified the email — mark it verified
    await col.updateOne(
      { id: userId },
      buildUpdate({ googleId, imageUrl, emailVerified: true, updatedAt: Date.now() }),
    )
    // Grant welcome credits via credit-service
    await grantCredits({
      userId,
      creditType: "permanent",
      amount: await getStartingCredits(),
      transactionType: "signup_bonus",
      idempotencyKey: `signup_${userId}_google_link`,
      metadata: {
        reason: "Google account linked — welcome credits",
        authProvider: "google",
      },
    })
  } else {
    await col.updateOne(
      { id: userId },
      buildUpdate({ googleId, imageUrl, updatedAt: Date.now() }),
    )
  }
}

/** Bind a Google identity onto the CURRENTLY AUTHENTICATED account (explicit
 * "Connect Google" flow). Unlike linkGoogleToUser this never touches
 * emailVerified or grants credits — the Google profile's email may belong to
 * a different address than the account's, so it proves nothing about it. */
export async function linkGoogleIdentity(userId: string, googleId: string, imageUrl?: string): Promise<void> {
  const col = await usersCol()
  await col.updateOne(
    { id: userId, deletedAt: { $exists: false } },
    buildUpdate({ googleId, imageUrl, updatedAt: Date.now() }),
  )
}

export async function markEmailVerified(userId: string): Promise<void> {
  const col = await usersCol()
  const user = await col.findOne({ id: userId, deletedAt: { $exists: false } })
  const wasVerified = user?.emailVerified ?? false

  if (!wasVerified) {
    // Grant starting credits on first email verification for password-auth users.
    // Google-auth users are pre-verified and already receive credits at creation.
    await col.updateOne(
      { id: userId },
      { $set: { emailVerified: true, updatedAt: Date.now() } },
    )
    // Grant welcome credits via credit-service
    await grantCredits({
      userId,
      creditType: "permanent",
      amount: await getStartingCredits(),
      transactionType: "signup_bonus",
      idempotencyKey: `signup_${userId}_email_verified`,
      metadata: {
        reason: "Email verified — welcome credits",
        authProvider: "password",
      },
    })
  } else {
    await col.updateOne({ id: userId }, { $set: { emailVerified: true, updatedAt: Date.now() } })
  }
}

export async function setPasswordHash(
  userId: string,
  passwordHash: string,
  session?: ClientSession,
  expectedPasswordHash?: string,
): Promise<boolean> {
  const col = await usersCol()
  const result = await col.updateOne(
    {
      id: userId,
      deletedAt: { $exists: false },
      ...(expectedPasswordHash !== undefined ? { passwordHash: expectedPasswordHash } : {}),
    },
    { $set: { passwordHash, updatedAt: Date.now() } },
    { session },
  )
  return result.matchedCount > 0
}

export async function touchLastLogin(userId: string): Promise<void> {
  const col = await usersCol()
  const user = await col.findOne({ id: userId, deletedAt: { $exists: false } })
  await col.updateOne({ id: userId }, { $set: { lastLoginAt: Date.now() } })
  // Existing accounts join the list on their next sign-in, but an explicit
  // unsubscribe is never overridden.
  if (user?.email) await ensureNewsletterSubscription(user.id, user.email, "account_signin", user.name)
}

export async function setUserImage(userId: string, imageUrl: string, imageFileId: string): Promise<void> {
  const col = await usersCol()
  await col.updateOne({ id: userId }, { $set: { imageUrl, imageFileId, updatedAt: Date.now() } })
}

/** Soft-delete: keeps historical projects/build runs intact but removes the
 * account from login and strips PII (spec's account deletion flow). */
export async function softDeleteUser(userId: string): Promise<void> {
  const col = await usersCol()
  await col.updateOne(
    { id: userId },
    buildUpdate({
      deletedAt: Date.now(),
      email: `deleted_${userId}@deleted.Atai.invalid`,
      name: "Deleted user",
      // Credentials and profile references must be REMOVED, not blanked —
      // a surviving password hash or OAuth token would keep the account
      // usable. `buildUpdate` routes every undefined value to `$unset`.
      passwordHash: undefined,
      googleId: undefined,
      githubId: undefined,
      githubUsername: undefined,
      githubAccessToken: undefined,
      imageUrl: undefined,
      imageFileId: undefined,
      // Onboarding/consent/preferences are user-authored state and can carry
      // personal context — remove them with the rest of the profile.
      onboarding: undefined,
      feedbackPrivacy: undefined,
      featurePreferences: undefined,
      cofounderModelTier: undefined,
      theme: undefined,
      isAdmin: undefined,
      subscriptionPeriodStart: undefined,
      subscriptionPeriodEnd: undefined,
      creditBuckets: [],
      credits: 0,
      subscriptionCredits: 0,
      permanentCredits: 0,
    }),
  )
}

export { toPublicUser }
export type { UserDoc }

// ─── GitHub auth helpers ──────────────────────────────────────────────────────

export async function findUserByGitHubId(githubId: string): Promise<UserDoc | null> {
  const col = await usersCol()
  return col.findOne({ githubId, deletedAt: { $exists: false } })
}

export async function createGitHubUser(params: {
  email: string
  name: string
  githubId: string
  githubUsername: string
  githubAccessToken: string
  imageUrl?: string
}): Promise<UserDoc> {
  await ensureIndexes()
  const col = await usersCol()
  const now = Date.now()
  const userId = `user_${cryptoId()}`
  const doc: UserDoc = {
    _id: new ObjectId(),
    id: userId,
    email: normalizeEmail(params.email),
    name: params.name,
    authProvider: "github",
    githubId: params.githubId,
    githubUsername: params.githubUsername,
    githubAccessToken: params.githubAccessToken,
    emailVerified: true,
    imageUrl: params.imageUrl,
    credits: 0,
    subscriptionCredits: 0,
    permanentCredits: 0,
    createdAt: now,
    updatedAt: now,
  }
  await col.insertOne(doc)
  await subscribeNewUserToNewsletter(userId, doc.email, doc.name)
  trackNewAccount(userId)
  await grantCredits({
    userId,
    creditType: "permanent",
    amount: await getStartingCredits(),
    transactionType: "signup_bonus",
    idempotencyKey: `signup_${userId}_github`,
    metadata: { reason: "GitHub signup — welcome credits", authProvider: "github" },
  })
  const updated = await col.findOne({ id: userId })
  return updated!
}

export async function linkGitHubToUser(
  userId: string,
  githubId: string,
  githubUsername: string,
  githubAccessToken: string,
  imageUrl?: string,
): Promise<void> {
  const col = await usersCol()
  await col.updateOne(
    { id: userId },
    buildUpdate({ githubId, githubUsername, githubAccessToken, imageUrl, emailVerified: true, updatedAt: Date.now() }),
  )
}

/** Bind a GitHub identity onto the CURRENTLY AUTHENTICATED account (explicit
 * "Connect GitHub" flow). Unlike linkGitHubToUser this never marks the account
 * email as verified or resolves by email — the GitHub address may belong to a
 * different person, so it proves nothing about the Atai account. */
export async function linkGitHubIdentity(
  userId: string,
  githubId: string,
  githubUsername: string,
  githubAccessToken: string,
  imageUrl?: string,
): Promise<void> {
  const col = await usersCol()
  await col.updateOne(
    { id: userId, deletedAt: { $exists: false } },
    buildUpdate({ githubId, githubUsername, githubAccessToken, imageUrl, updatedAt: Date.now() }),
  )
}

export async function updateGitHubToken(userId: string, githubAccessToken: string): Promise<void> {
  const col = await usersCol()
  await col.updateOne({ id: userId }, { $set: { githubAccessToken, updatedAt: Date.now() } })
}
