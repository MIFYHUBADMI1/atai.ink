import { readFileSync, readdirSync, statSync } from "fs"
import { join, relative } from "path"
import { describe, expect, it } from "vitest"

function filesUnder(dir: string): string[] {
  const root = join(process.cwd(), dir)
  const out: string[] = []
  const walk = (path: string) => {
    for (const entry of readdirSync(path)) {
      const full = join(path, entry)
      if (statSync(full).isDirectory()) walk(full)
      else if (/\.(ts|tsx)$/.test(entry) && !entry.endsWith(".test.ts") && !entry.endsWith(".test.tsx")) out.push(full)
    }
  }
  walk(root)
  return out
}

/**
 * A social surface is addressed by its own base. A component shared by both
 * surfaces must never hardcode the other one's route.
 */
describe("social surface isolation", () => {
  it("keeps the shared social components free of project and business routes", () => {
    for (const file of filesUnder("components/social")) {
      const source = readFileSync(file, "utf8")
      expect(source, relative(process.cwd(), file)).not.toMatch(/\/project\//)
      expect(source, relative(process.cwd(), file)).not.toMatch(/\/business\//)
    }
  })

  it("addresses each page only through its own API base", () => {
    const business = readFileSync(join(process.cwd(), "app/business/[businessId]/social/page.tsx"), "utf8")
    const project = readFileSync(join(process.cwd(), "app/project/[projectId]/(build)/social/page.tsx"), "utf8")
    expect(business).toContain("/api/businesses/${business.id}/social")
    expect(business).not.toContain("/api/projects/")
    expect(project).toContain("/api/projects/${project.id}/social")
    expect(project).not.toContain("/api/businesses/")
  })
})
