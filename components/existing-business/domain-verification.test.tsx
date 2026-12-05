import { describe, expect, it, vi } from "vitest"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import type { DomainView } from "@/lib/domain/service"
import { DomainVerification, methodFor } from "./domain-verification"

vi.mock("@/lib/client/api", () => ({ jsonFetcher: vi.fn(), postJson: vi.fn(), patchJson: vi.fn(), deleteJson: vi.fn() }))

const MINUTE = 60_000

function domain(overrides: Partial<DomainView> = {}): DomainView {
  return {
    id: "dom-1",
    hostname: "bakery.example",
    registrableDomain: "bakery.example",
    submittedUrl: "https://bakery.example",
    status: "verified",
    method: "meta_tag",
    token: "token-1",
    metaSnippet: '<meta name="atai-site-verification" content="token-1" />',
    fileName: null,
    tokenExpiresAt: Date.now() + 24 * 60 * MINUTE,
    attempts: 2,
    lastAttemptAt: Date.now() - 5 * MINUTE,
    lastCheckedAt: Date.now() - 5 * MINUTE,
    verifiedAt: Date.now() - 3 * 24 * 60 * MINUTE,
    verifiedMethod: "meta_tag",
    needsAttention: false,
    lastFailure: null,
    matchesRead: null,
    history: [],
    createdAt: Date.now() - 4 * 24 * 60 * MINUTE,
    updatedAt: Date.now() - 5 * MINUTE,
    ...overrides,
  }
}

function render(records: DomainView[], defaultUrl?: string): string {
  return renderToStaticMarkup(
    createElement(DomainVerification, {
      projectId: "proj-1",
      initialDomains: records,
      ...(defaultUrl ? { defaultUrl } : {}),
    }),
  )
}

describe("DomainVerification — when the last check happened", () => {
  it("says how long ago the domain was checked", () => {
    expect(render([domain()])).toContain("Last checked 5 min ago")
  })

  it("says so plainly when no check has run yet", () => {
    const html = render([domain({ status: "pending", lastCheckedAt: null, verifiedAt: null, verifiedMethod: null })])
    expect(html).toContain("Not checked yet")
  })

  it("shows the failing re-check with its time and its reason", () => {
    const html = render([
      domain({
        needsAttention: true,
        lastFailure: {
          code: "TAG_NOT_FOUND",
          message: "We fetched https://bakery.example and could not find the verification meta tag.",
          at: Date.now() - 5 * MINUTE,
        },
      }),
    ])
    expect(html).toContain("The re-check 5 min ago could not find your tag or file")
    expect(html).toContain("could not find the verification meta tag")
    // A verified domain stays verified, so the founder is not told it is gone.
    expect(html).toContain("Your domain stays verified for now")
  })

  it("shows a failed check on a domain that never verified, with its time", () => {
    const html = render([
      domain({
        status: "failed",
        verifiedAt: null,
        verifiedMethod: null,
        lastFailure: { code: "FETCH_FAILED", message: "The page did not respond.", at: Date.now() - 5 * MINUTE },
      }),
    ])
    expect(html).toContain("The page did not respond.")
    expect(html).toContain("Checked 5 min ago")
  })
})

describe("DomainVerification — choosing how to check", () => {
  it("follows the founder's click without waiting for the server", () => {
    const pending = domain({ status: "pending", method: "meta_tag", verifiedAt: null, verifiedMethod: null })
    // The stored value is the starting point…
    expect(methodFor(pending, {})).toBe("meta_tag")
    // …and one click decides, in either direction, with no round-trip in between.
    expect(methodFor(pending, { "dom-1": "html_file" })).toBe("html_file")
    expect(methodFor({ ...pending, method: "html_file" }, { "dom-1": "meta_tag" })).toBe("meta_tag")
  })

  it("treats a challenge with no stored method as the meta tag", () => {
    expect(methodFor({ id: "dom-1", method: null }, {})).toBe("meta_tag")
  })

  it("offers the switch and the steps on every pending card", () => {
    const html = render([
      domain({
        status: "pending",
        method: "meta_tag",
        verifiedAt: null,
        verifiedMethod: null,
        fileName: "atai-verify-Ab3dEf9hIj2k.txt",
      }),
    ])
    expect(html).toContain("Check with:")
    expect(html).toContain('aria-pressed="true"')
    expect(html).toContain("Steps to follow")
    // One control per choice: the duplicate radios belong to a new challenge only.
    expect(html).not.toContain("How do you want to verify?")
  })

  it("downloads through the business API on the operate surface", () => {
    const html = renderToStaticMarkup(
      createElement(DomainVerification, {
        projectId: "proj-1",
        apiBase: "/api/businesses/biz-1",
        initialDomains: [
          domain({
            status: "pending",
            method: "html_file",
            verifiedAt: null,
            verifiedMethod: null,
            fileName: "atai-verify-Ab3dEf9hIj2k.txt",
          }),
        ],
      }),
    )

    expect(html).toContain('href="/api/businesses/biz-1/domains/dom-1/file"')
  })

  it("names the exact file address the check will open, short and clickable", () => {
    const html = render([
      domain({
        status: "pending",
        method: "html_file",
        verifiedAt: null,
        verifiedMethod: null,
        fileName: "atai-verify-Ab3dEf9hIj2k.txt",
      }),
    ])
    expect(html).toContain("https://bakery.example/atai-verify-Ab3dEf9hIj2k.txt")
    expect(html).toContain("public/")
  })

  it("shows the method radios only when there is nothing to switch yet", () => {
    const html = render([domain({ status: "revoked", verifiedAt: null, verifiedMethod: null })])
    expect(html).toContain("How do you want to verify?")
  })
})

describe("DomainVerification — the address Atai read is the one being verified", () => {
  it("offers the read address as a single click, with no typing", () => {
    const html = render([], "https://bakery.example")
    expect(html).toContain("1 · The site your co-founder read")
    expect(html).toContain("Read by your co-founder")
    expect(html).toContain("Verify this address")
    // The free-text input is behind the deliberate subdomain/other-address path.
    expect(html).toContain("Add a subdomain or another address")
    expect(html).toContain("Verify this address instead")
    expect(html).not.toContain("Tell Atai which site")
  })

  it("keeps the plain input when nothing was read", () => {
    const html = render([])
    expect(html).toContain("1 · Tell Atai which site")
    expect(html).toContain("Start verification")
    expect(html).not.toContain("Add a subdomain or another address")
  })

  it("labels a claim that is not the site the co-founder read", () => {
    const html = render(
      [domain({ hostname: "another-shop.example.net", status: "verified" })],
      "https://bakery.example",
    )
    expect(html).toContain("Not the address Atai read")
    expect(html).toContain("nothing Atai wrote describes this site yet")
  })

  it("does not label the read address itself, or a sibling subdomain of it", () => {
    expect(render([domain()], "https://bakery.example")).not.toContain("Not the address Atai read")
    expect(render([domain({ hostname: "shop.bakery.example" })], "https://bakery.example")).not.toContain(
      "Not the address Atai read",
    )
  })

  it("turns a refused redirect into the address worth verifying", () => {
    const html = render(
      [
        domain({
          status: "failed",
          verifiedAt: null,
          verifiedMethod: null,
          lastFailure: {
            code: "REDIRECT_HOST",
            message: "bakery.example redirects to shop.example.net, so a tag or file found there would prove you own shop.example.net — not bakery.example. If shop.example.net is your site, verify it instead.",
            at: Date.now() - 5 * MINUTE,
            hostname: "shop.example.net",
          },
        }),
      ],
      "https://bakery.example",
    )
    expect(html).toContain("Verify shop.example.net instead")
    expect(html).toContain("redirects to shop.example.net")
  })
})

describe("DomainVerification — a proved address does not settle the others", () => {
  const pending = (overrides: Partial<DomainView> = {}) =>
    domain({
      id: "dom-2",
      hostname: "shop.bakery.example",
      status: "pending",
      verifiedAt: null,
      verifiedMethod: null,
      ...overrides,
    })

  it("asks for a decision on every address that is still waiting", () => {
    const html = render([domain(), pending()], "https://bakery.example")
    expect(html).toContain("One address is proved — one is still waiting")
    expect(html).toContain("shop.bakery.example")
    expect(html).toContain("Prove this one")
    expect(html).toContain("Remove")
    expect(html).toContain("This step stays open until every address you added is proved or removed")
  })

  it("offers a new challenge instead of proof when the challenge expired", () => {
    const html = render([domain(), pending({ status: "expired", token: null })], "https://bakery.example")
    expect(html).toContain("New challenge")
    expect(html).not.toContain("Prove this one")
  })

  it("offers to remove all of them at once when more than one is waiting", () => {
    const html = render([domain(), pending(), pending({ id: "dom-3", hostname: "old.bakery.example" })])
    expect(html).toContain("One address is proved — 2 are still waiting")
    expect(html).toContain("Remove all 2")
  })

  it("stays quiet when nothing is waiting", () => {
    const html = render([domain()], "https://bakery.example")
    expect(html).not.toContain("still waiting")
    expect(html).not.toContain("Prove this one")
  })

  it("stays quiet while nothing is proved yet", () => {
    const html = render([pending()], "https://bakery.example")
    expect(html).not.toContain("still waiting")
    expect(html).not.toContain("This step stays open until every address")
  })
})
