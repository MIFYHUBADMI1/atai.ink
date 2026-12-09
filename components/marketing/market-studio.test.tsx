import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { MarketStudio } from "./market-studio"

describe("MarketStudio surface copy", () => {
  it("describes a project runtime on the project surface", () => {
    const html = renderToStaticMarkup(
      <MarketStudio projectId="proj_1" projectName="Project" enabled />,
    )
    expect(html).toContain("this project&#x27;s own runtime")
  })

  it("does not show project runtime identity in a connected business", () => {
    const html = renderToStaticMarkup(
      <MarketStudio projectId="proj_1" projectName="Business" enabled surface="business" />,
    )
    expect(html).toContain("your Atai workspace")
    expect(html).not.toContain("this project&#x27;s own runtime")
    expect(html).not.toContain("Workspace session")
    expect(html).not.toContain("project API key")
  })
})
