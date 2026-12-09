import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { FOUNDER_PLAYBOOKS, playbookForStage } from "@/lib/playbooks/catalog"
import { PlaybookLibrary } from "./playbook-library"

describe("PlaybookLibrary", () => {
  it("previews the outcome but withholds the operating steps without the plan", () => {
    const html = renderToStaticMarkup(
      <PlaybookLibrary
        playbooks={FOUNDER_PLAYBOOKS}
        selected={playbookForStage("planning")}
        full={false}
        signedIn
      />,
    )
    expect(html).toContain("What you leave with")
    expect(html).toContain("Full playbooks are part of Growth")
    expect(html).toContain("/playbooks?stage=building")
    expect(html).not.toContain("Name one customer and one painful job")
  })

  it("renders the sequence, checklist and co-founder prompt for a full plan", () => {
    const html = renderToStaticMarkup(
      <PlaybookLibrary
        playbooks={FOUNDER_PLAYBOOKS}
        selected={playbookForStage("building")}
        full
        signedIn
      />,
    )
    expect(html).toContain("The sequence")
    expect(html).toContain("Lock the one job this version must complete")
    expect(html).toContain("Done looks like")
    expect(html).toContain("/cofounder?prompt=")
  })
})
