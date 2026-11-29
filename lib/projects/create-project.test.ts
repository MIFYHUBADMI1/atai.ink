import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  createProject: vi.fn(),
  getProject: vi.fn(),
  listProjects: vi.fn(async () => []),
  appendEvent: vi.fn(async () => undefined),
  reserveBusinessClaim: vi.fn(),
  releaseProjectClaims: vi.fn(async () => 1),
  startBusinessIntake: vi.fn(),
  startProjectPipeline: vi.fn(),
  startPlanRegeneration: vi.fn(),
  findUser: vi.fn(),
  getRepo: vi.fn(),
  insertGitHub: vi.fn(),
  firecrawlConfigured: vi.fn(() => true),
  findCreateIdempotency: vi.fn(),
  saveCreateIdempotency: vi.fn(async () => true),
  deleteProject: vi.fn(async () => true),
}))

vi.mock("@/lib/store/store", () => ({
  cryptoId: () => `id-${Math.random().toString(36).slice(2, 10)}`,
  store: {
    createProject: mocks.createProject,
    getProject: mocks.getProject,
    listProjects: mocks.listProjects,
    appendEvent: mocks.appendEvent,
    deleteProject: mocks.deleteProject,
  },
}))
vi.mock("@/lib/start/pending-store", () => ({
  findCreateIdempotency: mocks.findCreateIdempotency,
  saveCreateIdempotency: mocks.saveCreateIdempotency,
}))
vi.mock("@/lib/domain/service", () => ({
  BUSINESS_ALREADY_CONNECTED_MESSAGE:
    "This website is already connected to another Atai account. Only that account can disconnect it. If this is the business you own, contact support to recover it.",
  reserveBusinessClaim: mocks.reserveBusinessClaim,
  releaseProjectClaims: mocks.releaseProjectClaims,
}))
vi.mock("@/lib/existing-business/intake", () => ({
  buildIntakeRecord: (input: Record<string, unknown>) => ({ collectedAt: Date.now(), objectives: [], ...input }),
  sanitizeIntakeInput: (input: Record<string, unknown>) => input,
  startBusinessIntake: mocks.startBusinessIntake,
}))
vi.mock("@/lib/auth/rate-limit", () => ({ checkRateLimit: vi.fn(async () => undefined) }))
vi.mock("@/lib/billing/entitlements/require", () => ({
  ENTITLEMENT_ENFORCEMENT_ENABLED: false,
  authorizeProjectCreation: vi.fn(async () => ({ allowed: true })),
}))
vi.mock("@/lib/projects/pipeline-recovery", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/projects/pipeline-recovery")>()
  return { ...actual, startProjectPipeline: mocks.startProjectPipeline, startPlanRegeneration: mocks.startPlanRegeneration }
})
vi.mock("@/lib/db/collections", () => ({
  usersCol: async () => ({ findOne: mocks.findUser }),
  projectGitHubCol: async () => ({ insertOne: mocks.insertGitHub }),
}))
vi.mock("@/lib/integrations/github/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/integrations/github/client")>()
  return { ...actual, getRepo: mocks.getRepo }
})
vi.mock("@/lib/projects/attachments", () => ({
  saveProjectAttachments: vi.fn(async () => []),
  clearProjectAttachments: vi.fn(async () => undefined),
}))
vi.mock("@/lib/integrations/firecrawl/service", () => ({ normalizeUrl: (url: string) => url, isFirecrawlConfigured: mocks.firecrawlConfigured }))

import { createUserProject } from "./create-project"
import { GitHubApiError } from "@/lib/integrations/github/client"

const USER = "user-1"
const BUSINESS = {
  startingPoint: "existing_business",
  name: "Corner Bakery",
  intake: { websiteUrl: "https://example.com", description: "A bakery in Lisbon" },
}

beforeEach(() => {
  mocks.createProject.mockReset()
  mocks.getProject.mockReset()
  mocks.listProjects.mockReset().mockResolvedValue([])
  mocks.reserveBusinessClaim.mockReset()
  mocks.releaseProjectClaims.mockReset().mockResolvedValue(1)
  mocks.startBusinessIntake.mockReset()
  mocks.startProjectPipeline.mockReset().mockResolvedValue(undefined)
  mocks.startPlanRegeneration.mockReset().mockResolvedValue({ ok: true, status: 202, message: "Planning restarted." })
  mocks.findUser.mockReset().mockResolvedValue({ id: USER, githubAccessToken: null })
  mocks.getRepo.mockReset().mockResolvedValue({ private: false, default_branch: "main" })
  mocks.insertGitHub.mockReset().mockResolvedValue(undefined)
  mocks.firecrawlConfigured.mockReset().mockReturnValue(true)
  mocks.findCreateIdempotency.mockReset()
  mocks.saveCreateIdempotency.mockReset().mockResolvedValue(true)
  mocks.deleteProject.mockReset().mockResolvedValue(true)
})

describe("createUserProject — one business, one account", () => {
  it("reserves the business before creating the project and reuses the reservation id", async () => {
    mocks.reserveBusinessClaim.mockResolvedValue({ state: "reserved", doc: {}, created: true, canonicalHostname: "example.com" })
    mocks.createProject.mockResolvedValue(undefined)

    const result = await createUserProject(USER, BUSINESS)

    expect(mocks.reserveBusinessClaim).toHaveBeenCalledWith(
      expect.objectContaining({ userId: USER, rawUrl: "https://example.com" }),
    )
    const reservedId = mocks.reserveBusinessClaim.mock.calls[0][0].projectId
    expect(mocks.createProject).toHaveBeenCalledTimes(1)
    expect(mocks.createProject.mock.calls[0][0].id).toBe(reservedId)
    expect("project" in result && result.project.id).toBe(reservedId)
    expect(mocks.startBusinessIntake).toHaveBeenCalledWith(reservedId)
  })

  it("refuses a business held by another account without creating a project", async () => {
    mocks.reserveBusinessClaim.mockResolvedValue({
      state: "refused",
      code: "BUSINESS_ALREADY_CONNECTED",
      message: "This website is already connected to another Atai account.",
      status: 409,
    })

    const result = await createUserProject(USER, BUSINESS)

    expect(mocks.createProject).not.toHaveBeenCalled()
    expect(mocks.startBusinessIntake).not.toHaveBeenCalled()
    expect(result).toHaveProperty("error")
    const error = (result as { error: Response }).error
    expect(error.status).toBe(409)
    const body = await error.json()
    expect(body.error.code).toBe("BUSINESS_ALREADY_CONNECTED")
    expect(JSON.stringify(body)).not.toContain("user-2")
  })

  it("lands a repeat attempt on the business the founder already has", async () => {
    mocks.reserveBusinessClaim.mockResolvedValue({ state: "reuse", projectId: "proj-existing" })
    mocks.getProject.mockResolvedValue({ id: "proj-existing", userId: USER, name: "Corner Bakery" })

    const result = await createUserProject(USER, BUSINESS)

    expect(result).toMatchObject({ reused: true })
    expect((result as { project: { id: string } }).project.id).toBe("proj-existing")
    expect(mocks.createProject).not.toHaveBeenCalled()
  })

  it("reclaims a claim whose project is gone and creates a fresh business", async () => {
    mocks.reserveBusinessClaim
      .mockResolvedValueOnce({ state: "reuse", projectId: "proj-deleted" })
      .mockResolvedValueOnce({ state: "reserved", doc: {}, created: true, canonicalHostname: "example.com" })
    mocks.getProject.mockResolvedValue(null)
    mocks.createProject.mockResolvedValue(undefined)

    const result = await createUserProject(USER, BUSINESS)

    expect(mocks.releaseProjectClaims).toHaveBeenCalledWith("proj-deleted", expect.any(String))
    expect(mocks.createProject).toHaveBeenCalledTimes(1)
    expect("project" in result).toBe(true)
  })

  it("frees the reservation when the project row cannot be written", async () => {
    mocks.reserveBusinessClaim.mockResolvedValue({ state: "reserved", doc: {}, created: true, canonicalHostname: "example.com" })
    mocks.createProject.mockRejectedValue(new Error("db down"))

    await expect(createUserProject(USER, BUSINESS)).rejects.toThrow("db down")
    const reservedId = mocks.reserveBusinessClaim.mock.calls[0][0].projectId
    expect(mocks.releaseProjectClaims).toHaveBeenCalledWith(reservedId, "project creation failed")
  })

  it("keeps the build-from-idea journey free of claims", async () => {
    mocks.createProject.mockResolvedValue(undefined)

    await createUserProject(USER, {
      mode: "scratch",
      name: "Clinic OS",
      idea: "Software for small clinics to schedule visits",
    })

    expect(mocks.reserveBusinessClaim).not.toHaveBeenCalled()
    expect(mocks.createProject).toHaveBeenCalledTimes(1)
  })

  it("rejects a missing or inaccessible repository before creating anything", async () => {
    mocks.getRepo.mockRejectedValue(new GitHubApiError(404, "Not Found"))

    const result = await createUserProject(USER, {
      mode: "github",
      name: "Missing repo",
      githubRepoOwner: "owner",
      githubRepoName: "missing",
    })

    expect(mocks.createProject).not.toHaveBeenCalled()
    expect(mocks.startProjectPipeline).not.toHaveBeenCalled()
    const error = (result as { error: Response }).error
    expect(error.status).toBe(422)
    const body = await error.json()
    expect(body.error.code).toBe("GITHUB_REPO_NOT_FOUND")
    expect(body.error.message).toMatch(/private or does not exist/i)
  })

  it("rejects an empty repository before creating anything", async () => {
    mocks.getRepo.mockResolvedValue({ private: false, default_branch: "main", size: 0 })

    const result = await createUserProject(USER, {
      mode: "github",
      name: "Empty",
      githubRepoOwner: "owner",
      githubRepoName: "empty",
      githubSubMode: "clone",
    })

    expect(mocks.createProject).not.toHaveBeenCalled()
    const error = (result as { error: Response }).error
    expect(error.status).toBe(422)
    const body = await error.json()
    expect(body.error.code).toBe("GITHUB_REPO_NOT_FOUND")
    expect(body.error.message).toMatch(/empty/i)
  })

  it("creates a GitHub project and awaits the pipeline start", async () => {
    mocks.createProject.mockResolvedValue(undefined)
    mocks.findUser.mockResolvedValue({ id: USER, githubAccessToken: "tok" })
    mocks.getRepo.mockResolvedValue({ private: false, language: "TypeScript", default_branch: "master", size: 10 })

    const result = await createUserProject(USER, {
      mode: "github",
      name: "Billing app",
      githubRepoOwner: "owner",
      githubRepoName: "billing",
      githubSubMode: "clone",
    })

    expect(mocks.getRepo).toHaveBeenCalledWith("tok", "owner", "billing")
    expect(mocks.createProject).toHaveBeenCalledTimes(1)
    const projectId = (result as { project: { id: string } }).project.id
    expect(mocks.insertGitHub).toHaveBeenCalledWith(expect.objectContaining({
      projectId,
      repoOwner: "owner",
      repoName: "billing",
      branch: "master",
      repoPrivate: false,
      repoLanguage: "TypeScript",
    }))
    expect(mocks.startProjectPipeline).toHaveBeenCalledWith(projectId)
  })

  it("restarts a reused project that never produced a plan", async () => {
    const existing = {
      id: "p-old",
      userId: USER,
      mode: "github",
      name: "owner/repo",
      state: "created",
      createdAt: Date.now(),
      specification: undefined,
    }
    mocks.listProjects.mockResolvedValue([existing])
    mocks.getProject.mockResolvedValue(existing)

    const result = await createUserProject(USER, {
      mode: "github",
      name: "Repo",
      githubRepoOwner: "owner",
      githubRepoName: "repo",
      githubSubMode: "clone",
    })

    expect(mocks.createProject).not.toHaveBeenCalled()
    expect(mocks.startProjectPipeline).toHaveBeenCalledWith("p-old")
    expect(result).toMatchObject({ reused: true })
  })

  it("takes over a reused project whose understanding step is stalled", async () => {
    const staleAt = Date.now() - 9 * 60 * 1000
    const existing = {
      id: "p-stalled",
      userId: USER,
      mode: "github",
      name: "owner/repo",
      state: "analyzing",
      createdAt: staleAt,
      updatedAt: staleAt,
    }
    mocks.listProjects.mockResolvedValue([existing])
    mocks.getProject.mockResolvedValue(existing)

    await createUserProject(USER, {
      mode: "github",
      name: "Repo",
      githubRepoOwner: "owner",
      githubRepoName: "repo",
      githubSubMode: "clone",
    })

    expect(mocks.startProjectPipeline).toHaveBeenCalledWith("p-stalled", "stalled", staleAt)
  })

  it("restarts planning for a reused project that already understood the source", async () => {
    const existing = {
      id: "p-analysis",
      userId: USER,
      mode: "github",
      name: "owner/repo",
      state: "analysis_complete",
      createdAt: Date.now(),
      updatedAt: 123,
      specification: undefined,
    }
    mocks.listProjects.mockResolvedValue([existing])
    mocks.getProject.mockResolvedValue(existing)

    await createUserProject(USER, {
      mode: "github",
      name: "Repo",
      githubRepoOwner: "owner",
      githubRepoName: "repo",
      githubSubMode: "clone",
    })

    expect(mocks.startPlanRegeneration).toHaveBeenCalledWith("p-analysis", ["analysis_complete"], 123)
    expect(mocks.startProjectPipeline).not.toHaveBeenCalled()
  })
})


describe("createUserProject — website", () => {
  it("does not reuse a scratch project that happens to mention the same address", async () => {
    mocks.listProjects.mockResolvedValue([
      { id: "scratch-1", userId: USER, mode: "scratch", idea: "https://example.com", sourceUrl: "https://example.com", createdAt: Date.now() },
    ])

    await createUserProject(USER, {
      mode: "website",
      name: "Reference site",
      url: "https://example.com",
    })

    expect(mocks.createProject).toHaveBeenCalledTimes(1)
  })

  it("reuses a website project for the same address", async () => {
    mocks.listProjects.mockResolvedValue([
      { id: "web-1", userId: USER, mode: "website", sourceUrl: "https://example.com", createdAt: Date.now() },
    ])
    mocks.getProject.mockResolvedValue({ id: "web-1", userId: USER, mode: "website", state: "created" })

    const result = await createUserProject(USER, {
      mode: "website",
      name: "Reference site",
      url: "https://example.com",
    })

    expect(result).toMatchObject({ reused: true })
    expect(mocks.createProject).not.toHaveBeenCalled()
  })

  it("refuses a private or loopback address before creating a project", async () => {
    const result = await createUserProject(USER, {
      mode: "website",
      name: "Local site",
      url: "http://127.0.0.1",
    })

    expect(result).toHaveProperty("error")
    expect(mocks.createProject).not.toHaveBeenCalled()
    const body = await (result as { error: Response }).error.json()
    expect(body.error.code).toBe("VALIDATION")
  })

  it("refuses before creating a project when website reading is not configured", async () => {
    mocks.firecrawlConfigured.mockReturnValue(false)

    const result = await createUserProject(USER, {
      mode: "website",
      name: "Reference site",
      url: "https://example.com",
    })

    expect(result).toHaveProperty("error")
    expect(mocks.createProject).not.toHaveBeenCalled()
    const body = await (result as { error: Response }).error.json()
    expect(body.error.code).toBe("PROVIDER_NOT_CONFIGURED")
  })
})


describe("createUserProject — duplicate submits", () => {
  it("returns the winning project and removes the orphan when a concurrent submit won the key", async () => {
    mocks.saveCreateIdempotency.mockResolvedValue(false)
    mocks.findCreateIdempotency
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ userId: USER, key: "key-1", projectId: "winner" })
    mocks.getProject.mockResolvedValue({ id: "winner", userId: USER, name: "Winner" })

    const result = await createUserProject(USER, {
      mode: "website",
      name: "Reference site",
      url: "https://example.com",
      idempotencyKey: "key-1",
    })

    expect(result).toMatchObject({ reused: true })
    expect((result as { project: { id: string } }).project.id).toBe("winner")
    expect(mocks.deleteProject).toHaveBeenCalledWith(expect.not.stringMatching(/^winner$/), USER)
  })
})
