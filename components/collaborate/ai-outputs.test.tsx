import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { coerceApplicationSpecification } from "@/lib/types/specification"
import type { AIArtifact } from "@/lib/types/ai-artifacts"
import { AIOutputsPanel } from "./ai-outputs"

const rawFailure: AIArtifact = {
  id: "raw-1",
  kind: "raw_failure",
  label: "Raw planning output",
  status: "unparsed",
  rawText: '{"title":"SkillHire","adminConsole":"cut',
  at: 1,
}

const spec = coerceApplicationSpecification({ title: "SkillHire" }).specification

describe("AIOutputsPanel", () => {
  it("never shows an unparsed raw reply beside a usable plan", () => {
    const html = renderToStaticMarkup(<AIOutputsPanel artifacts={[rawFailure]} spec={spec} />)

    expect(html).toContain("Plan stored on this project")
    expect(html).not.toContain("Unparsed raw output")
    expect(html).not.toContain("Raw planning output")
  })
})
