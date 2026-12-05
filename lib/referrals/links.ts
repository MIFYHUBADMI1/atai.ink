import { ObjectId } from "mongodb"

import { ensureIndexes, referralLinksCol, usersCol } from "@/lib/db/collections"
import { logger } from "@/lib/logging/logger"
import { cryptoId } from "@/lib/store/id"
import type { ReferralLinkDoc, UserDoc } from "@/lib/types/db"

/** An account may hold two active links. Deleting one frees its slot. */
export const REFERRAL_LINK_LIMIT = 2
/** A code can be changed for this long after the link is created. */
export const REFERRAL_CODE_EDIT_WINDOW_MS = 30 * 24 * 60 * 60 * 1000

const REFERRAL_CODE_PREFIX = "ATAI"
const REFERRAL_CODE_LENGTH = 6
const CUSTOM_REFERRAL_CODE_PATTERN = /^ATAI-[A-Z0-9](?:[A-Z0-9-]{1,28}[A-Z0-9])$/

export interface ReferralLinkView {
  id: string
  code: string
  createdAt: number
  updatedAt: number
  canEdit: boolean
  locked: boolean
  editableUntil: number
  legacy: boolean
}

export class ReferralLinkNotFoundError extends Error {
  readonly code = "REFERRAL_LINK_NOT_FOUND"
  constructor() {
    super("That referral link was not found.")
    this.name = "ReferralLinkNotFoundError"
  }
}

export class ReferralLinkLimitError extends Error {
  readonly code = "REFERRAL_LINK_LIMIT"
  constructor() {
    super(
      "This account already has two referral links. Delete one before creating another.",
    )
    this.name = "ReferralLinkLimitError"
  }
}

export class ReferralLinkLockedError extends Error {
  readonly code = "REFERRAL_LINK_LOCKED"
  constructor() {
    super(
      "This referral code is locked. A code can be changed for 30 days after the link is created. Delete the link and create a new one if you need a different code.",
    )
    this.name = "ReferralLinkLockedError"
  }
}

export class ReferralCodeTakenError extends Error {
  readonly code = "REFERRAL_CODE_TAKEN"
  constructor() {
    super("That referral code is already taken.")
    this.name = "ReferralCodeTakenError"
  }
}

/** Normalize and validate a user-chosen referral code. Returns null when invalid. */
export function normalizeCustomReferralCode(input: string): string | null {
  const code = input.trim().toUpperCase()
  return CUSTOM_REFERRAL_CODE_PATTERN.test(code) ? code : null
}

function generateReferralCode(): string {
  const chars = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
  let code = ""
  for (let i = 0; i < REFERRAL_CODE_LENGTH; i++) {
    code += chars[Math.floor(Math.random() * chars.length)]
  }
  return `${REFERRAL_CODE_PREFIX}-${code}`
}

export function toReferralLinkView(doc: ReferralLinkDoc, now = Date.now()): ReferralLinkView {
  const editableUntil = doc.createdAt + REFERRAL_CODE_EDIT_WINDOW_MS
  const canEdit = now <= editableUntil
  return {
    id: doc.id,
    code: doc.code,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    canEdit,
    locked: !canEdit,
    editableUntil,
    legacy: doc.legacy === true,
  }
}

async function findUser(userId: string): Promise<UserDoc> {
  const user = await (await usersCol()).findOne({ id: userId, deletedAt: { $exists: false } })
  if (!user) throw new Error("User not found")
  return user
}

async function activeLinks(userId: string): Promise<ReferralLinkDoc[]> {
  return (await referralLinksCol())
    .find({ userId, deletedAt: null })
    .sort({ slot: 1 })
    .toArray()
}

/**
 * A code created before referral links became a collection lives on the user
 * document. Move it into slot 1 on first read so it can be edited, deleted and
 * counted toward the two-link limit. Existing shared URLs keep working through
 * `resolveReferralLinkOwner` in the meantime.
 */
async function ensureLegacyLink(user: UserDoc): Promise<void> {
  const legacyCode = typeof user.referralCode === "string" ? user.referralCode.trim() : ""
  if (!legacyCode) return

  const col = await referralLinksCol()
  const alreadyTracked = await col.findOne({ userId: user.id, code: legacyCode })
  if (alreadyTracked) return

  const active = await activeLinks(user.id)
  if (active.length >= REFERRAL_LINK_LIMIT) return
  const usedSlots = new Set(active.map((link) => link.slot))
  const slot = ([1, 2] as const).find((candidate) => !usedSlots.has(candidate))
  if (!slot) return

  const now = Date.now()
  try {
    await col.insertOne({
      _id: new ObjectId(),
      id: cryptoId(),
      userId: user.id,
      code: legacyCode,
      slot,
      legacy: true,
      createdAt: user.referralCodeCreatedAt ?? user.createdAt ?? now,
      updatedAt: now,
      deletedAt: null,
    })
  } catch (error) {
    // A concurrent read migrated it first, or the code is held by a newer
    // link. The legacy fallback still resolves the old code.
    logger.warn("referral.links", "legacy referral code was not migrated", { userId: user.id, error })
  }
}

/** Every active link for the account, oldest slot first. */
export async function listReferralLinks(userId: string): Promise<ReferralLinkView[]> {
  await ensureIndexes()
  const user = await findUser(userId)
  await ensureLegacyLink(user)
  return (await activeLinks(userId)).map((link) => toReferralLinkView(link))
}

async function codeIsTaken(code: string, except?: { linkId?: string; userId?: string }): Promise<boolean> {
  const links = await referralLinksCol()
  const link = await links.findOne({
    code,
    deletedAt: null,
    ...(except?.linkId ? { id: { $ne: except.linkId } } : {}),
  })
  if (link) return true

  const user = await (await usersCol()).findOne({
    referralCode: code,
    deletedAt: { $exists: false },
    ...(except?.userId ? { id: { $ne: except.userId } } : {}),
  })
  return Boolean(user)
}

async function nextCode(customCode?: string): Promise<string> {
  if (customCode !== undefined) {
    const normalized = normalizeCustomReferralCode(customCode)
    if (!normalized) {
      throw new Error("Referral code must start with ATAI- and use 3–30 letters, numbers, or dashes after it.")
    }
    if (await codeIsTaken(normalized)) throw new ReferralCodeTakenError()
    return normalized
  }

  for (let attempt = 0; attempt < 10; attempt++) {
    const candidate = generateReferralCode()
    if (!(await codeIsTaken(candidate))) return candidate
  }
  throw new Error("Failed to generate a unique referral code after multiple attempts.")
}

/** Create one link in a free slot. A third active link is refused. */
export async function createReferralLink(userId: string, customCode?: string): Promise<ReferralLinkDoc> {
  await ensureIndexes()
  const user = await findUser(userId)
  await ensureLegacyLink(user)

  const active = await activeLinks(userId)
  if (active.length >= REFERRAL_LINK_LIMIT) throw new ReferralLinkLimitError()
  const usedSlots = new Set(active.map((link) => link.slot))
  const freeSlots = ([1, 2] as const).filter((slot) => !usedSlots.has(slot))
  if (freeSlots.length === 0) throw new ReferralLinkLimitError()

  const code = await nextCode(customCode)
  const now = Date.now()
  const col = await referralLinksCol()

  for (const slot of freeSlots) {
    const doc: ReferralLinkDoc = {
      _id: new ObjectId(),
      id: cryptoId(),
      userId,
      code,
      slot,
      legacy: false,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    }
    try {
      await col.insertOne(doc)
      return doc
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      if (/code_1|referral_links_code_unique|E11000.*code/i.test(message)) {
        throw new ReferralCodeTakenError()
      }
      // Another request took this slot. Try the other free slot.
      if (!/slot|E11000/i.test(message)) throw error
    }
  }

  throw new ReferralLinkLimitError()
}

/** Change a link's code while it is inside the 30-day edit window. */
export async function updateReferralLink(
  userId: string,
  linkId: string,
  customCode: string,
): Promise<ReferralLinkDoc> {
  const user = await findUser(userId)
  const col = await referralLinksCol()
  const link = await col.findOne({ id: linkId, userId, deletedAt: null })
  if (!link) throw new ReferralLinkNotFoundError()

  if (Date.now() > link.createdAt + REFERRAL_CODE_EDIT_WINDOW_MS) {
    throw new ReferralLinkLockedError()
  }

  const normalized = normalizeCustomReferralCode(customCode)
  if (!normalized) {
    throw new Error("Referral code must start with ATAI- and use 3–30 letters, numbers, or dashes after it.")
  }
  if (normalized === link.code) return link
  if (await codeIsTaken(normalized, { linkId, userId })) throw new ReferralCodeTakenError()

  const now = Date.now()
  try {
    const updated = await col.findOneAndUpdate(
      { id: linkId, userId, deletedAt: null },
      { $set: { code: normalized, updatedAt: now } },
      { returnDocument: "after" },
    )
    if (!updated) throw new ReferralLinkNotFoundError()

    // Keep the legacy field pointing at this link while it is the account's
    // only representation of that code, so the old code stops resolving.
    if (user.referralCode === link.code) {
      await (await usersCol()).updateOne(
        { id: userId },
        { $set: { referralCode: normalized, updatedAt: now } },
      )
    }
    return updated
  } catch (error) {
    if (error instanceof ReferralLinkNotFoundError) throw error
    const message = error instanceof Error ? error.message : String(error)
    if (/code_1|referral_links_code_unique|E11000.*code/i.test(message)) {
      throw new ReferralCodeTakenError()
    }
    throw error
  }
}

/** Soft-delete a link. Deleting always frees its slot, even after the edit window. */
export async function deleteReferralLink(userId: string, linkId: string): Promise<ReferralLinkDoc> {
  const user = await findUser(userId)
  const col = await referralLinksCol()
  const link = await col.findOne({ id: linkId, userId, deletedAt: null })
  if (!link) throw new ReferralLinkNotFoundError()

  const now = Date.now()
  const deleted = await col.findOneAndUpdate(
    { id: linkId, userId, deletedAt: null },
    { $set: { deletedAt: now, updatedAt: now } },
    { returnDocument: "after" },
  )
  if (!deleted) throw new ReferralLinkNotFoundError()

  if (user.referralCode === link.code) {
    await (await usersCol()).updateOne(
      { id: userId },
      { $unset: { referralCode: "", referralCodeCreatedAt: "" }, $set: { updatedAt: now } },
    )
  }
  return deleted
}

/**
 * Resolve a shared code to its owner. Active collection links win; a deleted
 * collection link is a tombstone (the URL stops working); only an untracked
 * legacy code falls back to the user document.
 */
export async function resolveReferralLinkOwner(code: string): Promise<UserDoc | null> {
  const normalized = code.trim().toUpperCase()
  const col = await referralLinksCol()

  const active = await col.findOne({ code: normalized, deletedAt: null })
  if (active) {
    return (await usersCol()).findOne({ id: active.userId, deletedAt: { $exists: false } })
  }

  const deleted = await col.findOne({ code: normalized })
  if (deleted) return null

  return (await usersCol()).findOne({ referralCode: normalized, deletedAt: { $exists: false } })
}
