import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"

/**
 * The three legacy Collaborate AI actions (section auto-complete, plan
 * analysis and plan chat) are co-founder work, so they must answer on the
 * founder's /settings/ai engine. They used to call the env-only shared MODEL,
 * which meant a founder who had switched to a working engine still watched
 * auto-complete fail on the deployment default.
 */

const read = (path: string) =>
  readFileSync(resolve(process.cwd(), path), "utf8").replace(/\s+/g, " ")

const ROUTES = {
  "app/api/projects/[id]/auto-complete/route.ts": ["model: engine.model", "modelId: engine.modelId"],
  "app/api/projects/[id]/analyze-plan/route.ts": ["model: engine.model", "modelId: engine.modelId"],
  "app/api/projects/[id]/plan-chat/route.ts": [
    "model: turnContext.model",
    "modelId: ctx.modelId",
    "modelId: turnContext.modelId",
  ],
} as const

describe("Collaborate AI actions answer on the founder's engine", () => {
  for (const [route, expected] of Object.entries(ROUTES)) {
    describe(route, () => {
      const source = read(route)

      it("resolves the co-founder engine for the signed-in founder", () => {
        expect(source).toContain("resolveCollaborateEngine(user.id)")
      })

      it("passes that engine to the model call and its raw salvage", () => {
        for (const snippet of expected) expect(source).toContain(snippet)
      })

      it("never uses the env-only shared MODEL handle", () => {
        expect(source).not.toMatch(/model:\s*MODEL\b/)
        expect(source).not.toContain('import { MODEL } from "@/lib/analysis/model"')
      })
    })
  }
})
