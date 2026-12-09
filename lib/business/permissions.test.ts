import { describe, expect, it } from "vitest"
import { BUSINESS_ROLES, type BusinessRole } from "@/lib/types/business"
import {
  ALL_PERMISSIONS,
  READ_PERMISSIONS,
  ROLE_PERMISSIONS,
  effectivePermissionsForRole,
  isWritePermission,
  roleHasPermission,
} from "./permissions"

describe("role → permission matrix", () => {
  it("covers every role", () => {
    for (const role of BUSINESS_ROLES) expect(ROLE_PERMISSIONS[role]).toBeInstanceOf(Set)
  })

  it("grants the owner everything", () => {
    for (const permission of ALL_PERMISSIONS) expect(roleHasPermission("owner", permission)).toBe(true)
  })

  it("gives every permission to at least one role", () => {
    for (const permission of ALL_PERMISSIONS) {
      expect(BUSINESS_ROLES.some((role) => roleHasPermission(role, permission))).toBe(true)
    }
  })

  it("reserves every change for the owner", () => {
    expect(roleHasPermission("owner", "money.manage")).toBe(true)
    expect(roleHasPermission("owner", "members.manage")).toBe(true)
    expect(roleHasPermission("admin", "money.manage")).toBe(false)
    expect(roleHasPermission("admin", "members.manage")).toBe(false)
    expect(roleHasPermission("admin", "business.manage")).toBe(false)
  })

  it("keeps the viewer read-only", () => {
    for (const permission of ROLE_PERMISSIONS.viewer) {
      expect(READ_PERMISSIONS.has(permission)).toBe(true)
    }
  })

  it("does not let a marketer manage apps, keys, members or money", () => {
    expect(roleHasPermission("marketer", "apps.manage")).toBe(false)
    expect(roleHasPermission("marketer", "runtime.keys.manage")).toBe(false)
    expect(roleHasPermission("marketer", "members.manage")).toBe(false)
    expect(roleHasPermission("marketer", "members.read")).toBe(true)
    expect(roleHasPermission("marketer", "money.read")).toBe(false)
    expect(roleHasPermission("marketer", "growth.publish")).toBe(false)
    expect(roleHasPermission("marketer", "growth.read")).toBe(true)
  })

  it("does not let a developer publish marketing or read money", () => {
    expect(roleHasPermission("developer", "growth.publish")).toBe(false)
    expect(roleHasPermission("developer", "money.read")).toBe(false)
    expect(roleHasPermission("developer", "integrations.manage")).toBe(false)
    expect(roleHasPermission("developer", "runtime.keys.manage")).toBe(false)
    expect(roleHasPermission("developer", "apps.read")).toBe(true)
  })

  it("does not let finance publish growth", () => {
    expect(roleHasPermission("finance", "money.read")).toBe(true)
    expect(roleHasPermission("finance", "growth.publish")).toBe(false)
  })

  it("makes every non-owner role read-only", () => {
    for (const role of BUSINESS_ROLES.filter((value) => value !== "owner")) {
      for (const permission of effectivePermissionsForRole(role)) {
        expect(READ_PERMISSIONS.has(permission)).toBe(true)
      }
    }
  })

  it("treats an unrecognised legacy role as read-only", () => {
    const role = "legacy_auditor" as BusinessRole
    expect(effectivePermissionsForRole(role).has("business.read")).toBe(true)
    expect(effectivePermissionsForRole(role).has("members.manage")).toBe(false)
  })

  it("separates observation from change", () => {
    expect(isWritePermission("business.read")).toBe(false)
    expect(isWritePermission("analytics.read")).toBe(false)
    expect(isWritePermission("growth.publish")).toBe(true)
    expect(isWritePermission("members.manage")).toBe(true)
  })
})
