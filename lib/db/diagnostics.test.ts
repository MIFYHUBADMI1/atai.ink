import { describe, expect, it } from "vitest"
import {
  DATABASE_FAILURE_HINTS,
  describeMongoTarget,
  describeValueShape,
  redactConnectionText,
} from "@/lib/db/diagnostics"

describe("describeMongoTarget", () => {
  it("shows the cluster, database and options but never the password", () => {
    const target = describeMongoTarget(
      "mongodb+srv://app:P%40ssw0rd@cluster0.abc.mongodb.net/atai?retryWrites=true&w=majority&authSource=admin",
    )
    expect(target).toEqual({
      scheme: "mongodb+srv",
      host: "cluster0.abc.mongodb.net",
      database: "atai",
      hasCredentials: true,
      authSource: "admin",
      options: ["authSource", "retryWrites", "w"],
    })
    const serialized = JSON.stringify(target)
    expect(serialized).not.toContain("P%40ssw0rd")
    expect(serialized).not.toContain("app:")
  })

  it("survives an unencoded @ inside the password", () => {
    const target = describeMongoTarget("mongodb://app:p@ss@cluster0.example.net/atai")
    expect(target?.host).toBe("cluster0.example.net")
    expect(target?.database).toBe("atai")
    expect(JSON.stringify(target)).not.toContain("p@ss")
  })

  it("reports a missing database path and missing credentials instead of guessing", () => {
    const target = describeMongoTarget("mongodb://cluster0.example.net")
    expect(target?.database).toBe("")
    expect(target?.hasCredentials).toBe(false)
    expect(target?.authSource).toBeNull()
  })

  it("returns null for a value that is not a connection string", () => {
    expect(describeMongoTarget("not-a-uri")).toBeNull()
    expect(describeMongoTarget("mongodb+srv://user:pw@/atai")).toBeNull()
  })
})

describe("describeValueShape", () => {
  it("flags the paste mistakes without repeating the value", () => {
    expect(describeValueShape("mongodb+srv://a:b@c/d")).toEqual({
      length: 21,
      hasSurroundingWhitespace: false,
      wrappedInQuotes: false,
    })
    expect(describeValueShape(" mongodb+srv://a:b@c/d\n").hasSurroundingWhitespace).toBe(true)
    expect(describeValueShape('"mongodb+srv://a:b@c/d"').wrappedInQuotes).toBe(true)
  })
})

describe("redactConnectionText", () => {
  it("removes a URI and a password parameter from a driver message", () => {
    const redacted = redactConnectionText(
      "connect failed for mongodb://app:hunter2@cluster0/db and password=hunter2",
    )
    expect(redacted).not.toContain("hunter2")
    expect(redacted).toContain("mongodb://<redacted>")
    expect(redacted).toContain("password=<redacted>")
  })
})

describe("DATABASE_FAILURE_HINTS", () => {
  it("has an actionable hint for every classification", () => {
    for (const hint of Object.values(DATABASE_FAILURE_HINTS)) expect(hint.length).toBeGreaterThan(20)
  })
})
