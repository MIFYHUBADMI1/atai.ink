import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/lib/db/collections", async () => {
  const { fakeCollection } = await import("@/lib/business/testing/fake-collections")
  const businesses = fakeCollection()
  const members = fakeCollection()
  const applications = fakeCollection()
  return {
    businessesCol: async () => businesses,
    businessMembersCol: async () => members,
    connectedApplicationsCol: async () => applications,
    __fakes: { businesses, members, applications },
  }
})

import type { BusinessDoc, BusinessMemberDoc } from "@/lib/types/business"
import type { FakeCollection } from "./testing/fake-collections"
import * as db from "@/lib/db/collections"
import { userActor } from "./permissions"
import { getBusinessTeamSettings, updateBusinessTeamSettings } from "./team-settings-service"

interface Fakes {
  businesses: FakeCollection<BusinessDoc>
  members: FakeCollection<BusinessMemberDoc>
}

const fakes = (db as unknown as { __fakes: Fakes }).__fakes
const NOW = 1_700_000_000_000

function seedBusiness(overrides: Partial<BusinessDoc> = {}): BusinessDoc {
  const business: BusinessDoc = {
    id: "biz_1",
    ownerId: "u_owner",
    name: "Acme",
    status: "active",
    schemaVersion: 1,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  }
  fakes.businesses.docs.push(business)
  return business
}

function seedMember(overrides: Partial<BusinessMemberDoc> = {}): BusinessMemberDoc {
  const member: BusinessMemberDoc = {
    id: `mem_${overrides.userId ?? "u_owner"}`,
    businessId: "biz_1",
    userId: "u_owner",
    role: "owner",
    status: "active",
    scope: { kind: "all" },
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  }
  fakes.members.docs.push(member)
  return member
}

beforeEach(() => {
  fakes.businesses.docs.length = 0
  fakes.members.docs.length = 0
  seedBusiness()
  seedMember()
})

describe("getBusinessTeamSettings", () => {
  it("returns the defaults for a business that has never been customised", async () => {
    const settings = await getBusinessTeamSettings({ businessId: "biz_1", actor: userActor("u_owner") })
    expect(settings.seoSpecialist.name).toBe("SEO Specialist")
    expect(settings.analyticsTeam.name).toBe("Analytics Team")
  })

  it("refuses a stranger with the business-not-found shape", async () => {
    await expect(
      getBusinessTeamSettings({ businessId: "biz_1", actor: userActor("u_stranger") }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" })
  })
})

describe("updateBusinessTeamSettings", () => {
  it("merges one team and keeps the other untouched", async () => {
    const settings = await updateBusinessTeamSettings({
      businessId: "biz_1",
      actor: userActor("u_owner"),
      patch: {
        seoSpecialist: {
          name: "Search Growth Desk",
          role: "Local search lead",
          tone: "coaching",
          instructions: "Prioritise local pages.",
        },
      },
      now: NOW,
    })

    expect(settings.seoSpecialist).toMatchObject({
      name: "Search Growth Desk",
      role: "Local search lead",
      tone: "coaching",
      instructions: "Prioritise local pages.",
      updatedAt: NOW,
    })
    expect(settings.analyticsTeam.name).toBe("Analytics Team")
    expect(settings.updatedBy).toBe("u_owner")

    const stored = fakes.businesses.docs[0]
    expect(stored.teamSettings?.seoSpecialist.name).toBe("Search Growth Desk")
    expect(stored.teamSettings?.analyticsTeam.name).toBe("Analytics Team")
  })

  it("rejects an empty team name before writing", async () => {
    await expect(
      updateBusinessTeamSettings({
        businessId: "biz_1",
        actor: userActor("u_owner"),
        patch: { seoSpecialist: { name: "   " } },
      }),
    ).rejects.toMatchObject({ code: "VALIDATION" })
    expect(fakes.businesses.docs[0].teamSettings).toBeUndefined()
  })

  it("requires business.manage", async () => {
    fakes.members.docs[0].role = "viewer"
    await expect(
      updateBusinessTeamSettings({
        businessId: "biz_1",
        actor: userActor("u_owner"),
        patch: { analyticsTeam: { name: "Data Desk" } },
      }),
    ).rejects.toMatchObject({ code: "BUSINESS_FORBIDDEN" })
  })
})
