import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

const ROOT = process.cwd()
const SEO_DIRS = [
  join(ROOT, "components/connected-business"),
  join(ROOT, "app/business/[businessId]/seo-conversion-audit"),
]

function seoFiles(): string[] {
  const files: string[] = []
  for (const dir of SEO_DIRS) {
    for (const entry of readdirSync(dir)) {
      const path = join(dir, entry)
      if (!statSync(path).isFile()) continue
      if (!/\.(tsx?|ts)$/.test(entry)) continue
      if (/\.test\.tsx?$/.test(entry)) continue
      if (entry.startsWith("seo") || dir.includes("seo-conversion-audit")) files.push(path)
    }
  }
  return files
}

describe("SEO audit surfaces", () => {
  it("no longer send the founder to the co-founder for SEO questions", () => {
    const offenders = seoFiles().filter((file) =>
      /ask\s*co-?founder|askcOfounder|ask_cofounder|scope=business&scopeId=[^ ]*&prompt=/i.test(
        readFileSync(file, "utf8"),
      ),
    )
    expect(offenders).toEqual([])
  })

  it("ship the SEO specialist instead", () => {
    const sources = seoFiles().map((file) => readFileSync(file, "utf8"))
    expect(sources.some((source) => source.includes("Ask SEO specialist"))).toBe(true)
    expect(sources.some((source) => source.includes("SeoSpecialistButton"))).toBe(true)
  })
})
