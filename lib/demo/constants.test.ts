import { describe, expect, it } from "vitest"

import { demoWriteBlocked, isReadOnlyDemoCookie } from "./constants"

describe("public demo read-only guard", () => {
  it("refuses a mutating API request from a public demo browser", () => {
    expect(demoWriteBlocked({ method: "POST", pathname: "/api/agents", cookie: "public" })).toBe(true)
    expect(demoWriteBlocked({ method: "PATCH", pathname: "/api/businesses/b1", cookie: "public" })).toBe(true)
    expect(demoWriteBlocked({ method: "DELETE", pathname: "/api/projects/p1", cookie: "public" })).toBe(true)
  })

  it("keeps reads and the ways out open", () => {
    expect(demoWriteBlocked({ method: "GET", pathname: "/api/agents", cookie: "public" })).toBe(false)
    expect(demoWriteBlocked({ method: "POST", pathname: "/api/auth/logout", cookie: "public" })).toBe(false)
    expect(demoWriteBlocked({ method: "POST", pathname: "/api/demo/start", cookie: "public" })).toBe(false)
  })

  it("does not restrict the private account or a normal account", () => {
    expect(demoWriteBlocked({ method: "POST", pathname: "/api/agents", cookie: "private" })).toBe(false)
    expect(demoWriteBlocked({ method: "POST", pathname: "/api/agents", cookie: undefined })).toBe(false)
    expect(isReadOnlyDemoCookie("public")).toBe(true)
    expect(isReadOnlyDemoCookie("private")).toBe(false)
  })
})
