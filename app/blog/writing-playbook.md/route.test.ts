import { describe, expect, it } from "vitest"

import { GET } from "./route"

/**
 * The playbook is a real Markdown file, served as a download. The test reads
 * the shipped file so a broken path or an empty guide fails here, not in the
 * founder's browser.
 */
describe("GET /blog/writing-playbook.md", () => {
  it("serves the Markdown playbook as an attachment", async () => {
    const response = await GET()

    expect(response.status).toBe(200)
    expect(response.headers.get("content-type")).toContain("text/markdown")
    expect(response.headers.get("content-disposition")).toContain("atai-blog-writing-playbook.md")

    const text = await response.text()
    expect(text).toContain("# The Atai Blog Writing Playbook")
    expect(text).toContain("Why two Atai articles can look so different")
    expect(text).toContain("The sidebar is your heading outline")
    expect(text).toContain("How to check if your post is indexed and visible")
    expect(text).toContain("Pre-submit checklist")
    expect(text).toContain("llms-full.txt")
    expect(text).not.toContain("TODO")
  })
})
