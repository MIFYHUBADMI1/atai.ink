import "server-only"

import { usersCol } from "@/lib/db/collections"
import type { BusinessMemberDoc, BusinessMemberView } from "@/lib/types/business"

/**
 * Member rows store the account id, which is the only stable identity. The
 * owner still needs to recognise the person they added, so reads attach the
 * current email and name. A failed lookup is never a failed member read: the
 * row falls back to the id the founder already has.
 */
export async function withMemberIdentities(
  members: readonly BusinessMemberDoc[],
): Promise<BusinessMemberView[]> {
  if (members.length === 0) return []
  const ids = [...new Set(members.map((member) => member.userId))]
  let identities = new Map<string, { email?: string; name?: string }>()
  try {
    const users = await (await usersCol())
      .find({ id: { $in: ids } }, { projection: { id: 1, email: 1, name: 1 } })
      .toArray()
    identities = new Map(users.map((user) => [user.id, { email: user.email, name: user.name }]))
  } catch {
    identities = new Map()
  }

  return members.map((member) => {
    const identity = identities.get(member.userId)
    return {
      ...member,
      ...(identity?.email ? { userEmail: identity.email } : {}),
      ...(identity?.name ? { userName: identity.name } : {}),
    }
  })
}
