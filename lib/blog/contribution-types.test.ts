import { describe, expect, it } from "vitest"

import {
  CONTRIBUTION_STATUSES,
  CONTRIBUTION_STATUS_LABELS,
  MIN_CONTRIBUTION_WORDS,
  isContributionStatus,
  isEditableContribution,
  submissionBlockers,
} from "@/lib/blog/contribution-types"

/**
 * The rules a founder meets in the Blog Studio, asserted without a server.
 * The submit button and the submit route read the same list, so a drift here
 * is a button that lies.
 */

const ready = {
  title: "How we doubled repeat orders",
  description: "One email, one segment, and a month of testing.",
  body: "word ".repeat(MIN_CONTRIBUTION_WORDS + 10),
  category: "growth",
  words: MIN_CONTRIBUTION_WORDS + 10,
  creditRemaining: 2,
}

describe("submissionBlockers", () => {
  it("clears a post that is ready for an editor", () => {
    expect(submissionBlockers(ready)).toEqual([])
  })

  it("names every problem in the order a writer would fix it", () => {
    const blockers = submissionBlockers({
      title: "Short",
      description: "Too short",
      body: "tiny",
      category: "",
      words: 1,
      creditRemaining: 0,
    })
    expect(blockers).toHaveLength(5)
    expect(blockers[0]).toContain("title")
    expect(blockers[1]).toContain("description")
    expect(blockers[2]).toContain("category")
    expect(blockers[3]).toContain(`${MIN_CONTRIBUTION_WORDS} words`)
    expect(blockers[4]).toContain("no post credits")
  })

  it("treats a whitespace-only title or category as missing", () => {
    const blockers = submissionBlockers({ ...ready, title: "        ", category: "   " })
    expect(blockers.some((blocker) => blocker.includes("title"))).toBe(true)
    expect(blockers.some((blocker) => blocker.includes("category"))).toBe(true)
  })

  it("counts the words it is given, not the body twice", () => {
    expect(submissionBlockers({ ...ready, words: MIN_CONTRIBUTION_WORDS - 1 })).toHaveLength(1)
    expect(submissionBlockers({ ...ready, words: MIN_CONTRIBUTION_WORDS })).toHaveLength(0)
  })
})

describe("contribution status", () => {
  it("labels every status the server can store", () => {
    for (const status of CONTRIBUTION_STATUSES) {
      expect(CONTRIBUTION_STATUS_LABELS[status]).toBeTruthy()
    }
  })

  it("lets a founder edit a draft or a post sent back, and nothing else", () => {
    expect(isEditableContribution("draft")).toBe(true)
    expect(isEditableContribution("rejected")).toBe(true)
    expect(isEditableContribution("in_review")).toBe(false)
    expect(isEditableContribution("approved")).toBe(false)
    expect(isEditableContribution("withdrawn")).toBe(false)
  })

  it("rejects a status it does not know", () => {
    expect(isContributionStatus("in_review")).toBe(true)
    expect(isContributionStatus("published")).toBe(false)
    expect(isContributionStatus(undefined)).toBe(false)
  })
})
