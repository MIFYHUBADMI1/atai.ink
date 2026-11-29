import { afterEach, describe, expect, it, vi } from "vitest"

vi.mock("@/lib/integrations/github/client", () => ({ getFileContent: vi.fn() }))

import { getFileContent } from "@/lib/integrations/github/client"
import { fetchGitHubSnapshot, isGitHubSnapshotCandidate, redactSnapshotSecrets, selectGitHubSnapshotPaths } from "./github-snapshot"

function file(path: string, size = 100) {
  return { path, type: "blob" as const, sha: "sha", size }
}

describe("GitHub snapshot selection", () => {
  it("keeps source, README and configuration", () => {
    const paths = selectGitHubSnapshotPaths([
      file("README.md"),
      file("package.json"),
      file("src/app/page.tsx"),
      file("tsconfig.json"),
    ])
    expect(paths).toEqual(["README.md", "package.json", "tsconfig.json", "src/app/page.tsx"])
  })

  it("never includes secrets, dependencies or build output", () => {
    const tree = [
      file(".env"),
      file(".env.local"),
      file("config/.env.production"),
      file("certs/server.pem"),
      file("keys/id_rsa"),
      file("node_modules/react/index.js"),
      file("dist/app.js"),
      file("package-lock.json"),
      file("src/index.ts"),
    ]
    expect(selectGitHubSnapshotPaths(tree)).toEqual(["src/index.ts"])
  })

  it("allows a documented environment template", () => {
    expect(isGitHubSnapshotCandidate(file(".env.example"))).toBe(true)
  })

  it("rejects binary files and files that are too large", () => {
    expect(isGitHubSnapshotCandidate(file("logo.png"))).toBe(false)
    expect(isGitHubSnapshotCandidate(file("src/huge.ts", 500_000))).toBe(false)
  })

  it("caps the snapshot at the requested number of files", () => {
    const tree = Array.from({ length: 50 }, (_, index) => file(`src/file-${index}.ts`))
    expect(selectGitHubSnapshotPaths(tree, 5)).toHaveLength(5)
  })
})

describe("GitHub snapshot redaction", () => {
  it("removes credentials that would otherwise reach the model", () => {
    const text = [
      "const a = 'sk-1234567890abcdefghijklmnop'",
      "const b = 'ghp_1234567890abcdefghijklmnopqrstuv'",
      "const c = 'AKIA1234567890ABCDEF'",
      "apiKey: 'super-secret-value'",
      "-----BEGIN RSA PRIVATE KEY-----\nsecret\n-----END RSA PRIVATE KEY-----",
    ].join("\n")
    const redacted = redactSnapshotSecrets(text)
    expect(redacted).not.toContain("sk-1234567890")
    expect(redacted).not.toContain("ghp_1234567890")
    expect(redacted).not.toContain("AKIA1234567890")
    expect(redacted).not.toContain("super-secret-value")
    expect(redacted).not.toContain("BEGIN RSA PRIVATE KEY")
    expect(redacted).toContain("[redacted]")
  })

  it("leaves ordinary code and documentation placeholders alone", () => {
    const text = "const name = 'Ada'\nAPI_KEY=your-key-here\nREADME example"
    expect(redactSnapshotSecrets(text)).toBe(text)
  })
})

describe("GitHub snapshot fetching", () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.mocked(getFileContent).mockReset()
  })

  it("uses raw URLs for public repositories without a token", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("console.log('public')", { status: 200 }),
    )

    const snapshot = await fetchGitHubSnapshot(null, "acme", "app", ["src/index.ts"], { branch: "main" })

    expect(fetchMock).toHaveBeenCalledWith(
      "https://raw.githubusercontent.com/acme/app/main/src/index.ts",
      { cache: "no-store", signal: expect.any(AbortSignal) },
    )
    expect(getFileContent).not.toHaveBeenCalled()
    expect(snapshot).toContain("console.log('public')")
  })

  it("uses the authenticated API for private repositories", async () => {
    vi.mocked(getFileContent).mockResolvedValue("console.log('private')")
    const fetchMock = vi.spyOn(globalThis, "fetch")

    const snapshot = await fetchGitHubSnapshot("tok", "acme", "app", ["src/index.ts"], { private: true })

    expect(getFileContent).toHaveBeenCalledWith("tok", "acme", "app", "src/index.ts")
    expect(fetchMock).not.toHaveBeenCalled()
    expect(snapshot).toContain("console.log('private')")
  })
})
