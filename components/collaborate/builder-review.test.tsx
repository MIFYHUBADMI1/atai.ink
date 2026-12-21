import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { coerceApplicationSpecification } from "@/lib/types/specification"
import { BuilderReviewPanel } from "./builder-review"

const spec = coerceApplicationSpecification({ title: "SkillHire" }).specification

describe("BuilderReviewPanel", () => {
  it("shows the plan and the brief without an AI-outputs section", () => {
    const html = renderToStaticMarkup(<BuilderReviewPanel spec={spec} />)

    expect(html).toContain("The brief the builder receives")
    expect(html).not.toContain("How this plan was made")
    expect(html).not.toContain("AI segments")
  })
})
