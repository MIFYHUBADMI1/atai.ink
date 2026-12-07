import { describe, expect, it } from "vitest"
import {
  getCatalogSource,
  isCatalogDbEnabled,
  isCatalogDbPublicReadEnabled,
} from "./source"

function env(values: Record<string, string>): NodeJS.ProcessEnv {
  return values as NodeJS.ProcessEnv
}

describe("catalog authority", () => {
  it("defaults to the database catalog", () => {
    expect(getCatalogSource(env({}))).toBe("db")
    expect(isCatalogDbEnabled(env({}))).toBe(true)
    expect(isCatalogDbPublicReadEnabled(env({}))).toBe(true)
  })

  it("reads CATALOG_AUTHORITY before the legacy flags", () => {
    expect(
      getCatalogSource(env({ CATALOG_AUTHORITY: "code", CATALOG_SOURCE: "db" })),
    ).toBe("code")
    expect(
      getCatalogSource(env({ CATALOG_AUTHORITY: " DB ", CATALOG_SOURCE: "code" })),
    ).toBe("db")
  })

  it("keeps database authority on an unrecognised value", () => {
    expect(getCatalogSource(env({ CATALOG_AUTHORITY: "database" }))).toBe("db")
  })

  it("folds the legacy public-read gate into authority", () => {
    expect(getCatalogSource(env({ CATALOG_SOURCE: "db" }))).toBe("db")
    expect(getCatalogSource(env({ CATALOG_DB_PUBLIC_READS: "enabled" }))).toBe("db")
    expect(
      getCatalogSource(env({ CATALOG_SOURCE: "code", CATALOG_DB_PUBLIC_READS: "enabled" })),
    ).toBe("code")
    expect(
      getCatalogSource(env({ CATALOG_SOURCE: "db", CATALOG_DB_PUBLIC_READS: "off" })),
    ).toBe("code")
  })
})
