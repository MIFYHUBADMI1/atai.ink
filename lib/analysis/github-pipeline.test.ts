import { beforeEach, describe, expect, it, vi } from "vitest"
import { GitHubApiError } from "@/lib/integrations/github/client"

vi.mock("server-only", () => ({}))

const mocks = vi.hoisted(() => ({
  getProject: vi.fn(),
  updateProject: vi.fn(),
  appendEvent: vi.fn(),
  findUser: vi.fn(),
  findGitHub: vi.fn(),
  getReadme: vi.fn(),
  getRepoTree: vi.fn(),
  getFileContent: vi.fn(),
  getRepo: vi.fn(),
  buildFileTree: vi.fn(),
  selectGitHubSnapshotPaths: vi.fn(),
  fetchGitHubSnapshot: vi.fn(),
  chargePlanBeforeGeneration: vi.fn(),
  markPipelineFailure: vi.fn(),
  generateSpecificationFromIdea: vi.fn(),
  refundPlanCredits: vi.fn(),
  getProjectAttachmentContext: vi.fn(),
}))

vi.mock("@/lib/store/store", () => ({
  cryptoId: vi.fn(() => "event-id"),
  store: {
    getProject: mocks.getProject,
    updateProject: mocks.updateProject,
    appendEvent: mocks.appendEvent,
  },
}))
vi.mock("@/lib/logging/logger", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))
vi.mock("@/lib/db/collections", () => ({
  usersCol: vi.fn(async () => ({ findOne: mocks.findUser })),
  projectGitHubCol: vi.fn(async () => ({ findOne: mocks.findGitHub })),
}))
vi.mock("@/lib/integrations/github/client", () => ({
  GitHubApiError: class GitHubApiError extends Error {
    status: number
    constructor(status: number, message: string) {
      super(message)
      this.status = status
    }
  },
  getReadme: mocks.getReadme,
  getRepoTree: mocks.getRepoTree,
  getFileContent: mocks.getFileContent,
  getRepo: mocks.getRepo,
}))
vi.mock("@/lib/integrations/github/tree-builder", () => ({ buildFileTree: mocks.buildFileTree }))
vi.mock("@/lib/analysis/github-snapshot", () => ({
  selectGitHubSnapshotPaths: mocks.selectGitHubSnapshotPaths,
  fetchGitHubSnapshot: mocks.fetchGitHubSnapshot,
}))
vi.mock("@/lib/analysis/pipeline", () => ({
  autoLaunchBuild: vi.fn(),
  chargePlanBeforeGeneration: mocks.chargePlanBeforeGeneration,
  markPipelineFailure: mocks.markPipelineFailure,
}))
vi.mock("@/lib/analysis/specification", () => ({
  generateSpecificationFromIdea: mocks.generateSpecificationFromIdea,
}))
vi.mock("@/lib/credits/credits", () => ({ refundPlanCredits: mocks.refundPlanCredits }))
vi.mock("@/lib/projects/attachments", () => ({
  getProjectAttachmentContext: mocks.getProjectAttachmentContext,
}))

import { generateGitHubPlanOnly, runGitHubAnalysis } from "./github-pipeline"

const PROJECT = {
  id: "p1",
  userId: "u1",
  name: "Imported app",
  mode: "github" as const,
  state: "created" as const,
  pipelineMode: "legacy" as const,
}
const GH_DOC = {
  projectId: "p1",
  mode: "build-from" as const,
  githubSubMode: "extend" as const,
  userRequest: "Add invoices",
  repoOwner: "acme",
  repoName: "billing",
  branch: "main",
}

describe("generateGitHubPlanOnly", () => {
  it("reuses the stored repository evidence without calling GitHub again", async () => {
    mocks.findGitHub.mockResolvedValue({ ...GH_DOC })
    mocks.getProjectAttachmentContext.mockResolvedValue("")
    mocks.generateSpecificationFromIdea.mockResolvedValue({ title: "Billing" })
    const engine = { tierId: "spark", tierName: "Spark", modelId: "vendor/spark", creditsPerMessage: 0 }
    const project = {
      ...PROJECT,
      githubReadme: "# Billing\n\nA billing app.",
      githubFileTree: "src/\n  index.ts",
      githubSnapshot: "--- src/index.ts ---\nconsole.log('billing')",
    }

    await generateGitHubPlanOnly(project, engine)

    expect(mocks.getReadme).not.toHaveBeenCalled()
    expect(mocks.getRepoTree).not.toHaveBeenCalled()
    expect(mocks.fetchGitHubSnapshot).not.toHaveBeenCalled()
    expect(mocks.generateSpecificationFromIdea).toHaveBeenCalledWith(
      expect.stringContaining("console.log('billing')"),
      "u1",
      "p1",
      undefined,
      engine,
    )
  })
})

describe("runGitHubAnalysis", () => {
  beforeEach(() => {
    for (const fn of Object.values(mocks)) fn.mockReset()
    mocks.getProject.mockResolvedValue({ ...PROJECT })
    mocks.updateProject.mockResolvedValue(undefined)
    mocks.appendEvent.mockResolvedValue(undefined)
    mocks.findUser.mockResolvedValue({ id: "u1", githubAccessToken: "tok" })
    mocks.findGitHub.mockResolvedValue({ ...GH_DOC })
    mocks.getReadme.mockResolvedValue("# Billing\n\nA billing app.")
    mocks.getRepo.mockResolvedValue({ private: false })
    mocks.getRepoTree.mockResolvedValue([{ path: "src/index.ts", type: "blob", sha: "x", size: 20 }])
    mocks.buildFileTree.mockReturnValue("src/\n  index.ts")
    mocks.selectGitHubSnapshotPaths.mockReturnValue(["src/index.ts"])
    mocks.fetchGitHubSnapshot.mockResolvedValue("--- src/index.ts ---\nconsole.log('billing')")
    mocks.chargePlanBeforeGeneration.mockResolvedValue({ ok: true, charge: { amount: 5, idempotencyKey: "plan_p1_1" } })
    mocks.generateSpecificationFromIdea.mockResolvedValue({ title: "Billing" })
    mocks.refundPlanCredits.mockResolvedValue(undefined)
    mocks.getProjectAttachmentContext.mockResolvedValue("")
    mocks.markPipelineFailure.mockResolvedValue(undefined)
  })

  it("charges the plan before generating it and stores the code snapshot", async () => {
    await runGitHubAnalysis("p1")

    expect(mocks.chargePlanBeforeGeneration).toHaveBeenCalledWith(
      "p1",
      "u1",
      "legacy",
      expect.objectContaining({ tierId: expect.any(String), modelId: expect.any(String) }),
    )
    expect(mocks.fetchGitHubSnapshot).toHaveBeenCalledWith("tok", "acme", "billing", ["src/index.ts"], { branch: "main", private: false })
    expect(mocks.updateProject).toHaveBeenCalledWith("p1", { githubSnapshot: "--- src/index.ts ---\nconsole.log('billing')" })
    expect(mocks.generateSpecificationFromIdea).toHaveBeenCalledWith(
      expect.stringContaining("console.log('billing')"),
      "u1",
      "p1",
      undefined,
      expect.objectContaining({ tierId: expect.any(String) }),
    )
    expect(mocks.refundPlanCredits).not.toHaveBeenCalled()
  })

  it("does not generate a plan the account cannot afford", async () => {
    mocks.chargePlanBeforeGeneration.mockResolvedValue({ ok: false })

    await runGitHubAnalysis("p1")

    expect(mocks.generateSpecificationFromIdea).not.toHaveBeenCalled()
    expect(mocks.updateProject).not.toHaveBeenCalledWith("p1", expect.objectContaining({ state: "plan_ready" }))
  })

  it("refunds the plan charge when generation fails", async () => {
    mocks.generateSpecificationFromIdea.mockRejectedValue(new Error("model down"))

    await runGitHubAnalysis("p1")

    expect(mocks.refundPlanCredits).toHaveBeenCalledWith("u1", "p1", { amount: 5, idempotencyKey: "plan_p1_1" })
    expect(mocks.markPipelineFailure).toHaveBeenCalledWith(
      "p1",
      "plan",
      expect.any(String),
      expect.any(String),
      null,
    )
  })

  it("does not publish a private repository's zipball as the source", async () => {
    mocks.getRepo.mockResolvedValue({ private: true })

    await runGitHubAnalysis("p1")

    expect(mocks.updateProject).not.toHaveBeenCalledWith("p1", expect.objectContaining({ githubZipUrl: expect.any(String) }))
    expect(mocks.generateSpecificationFromIdea).toHaveBeenCalledWith(
      expect.stringContaining("repository is private"),
      "u1",
      "p1",
      undefined,
      expect.objectContaining({ tierId: expect.any(String) }),
    )
  })

  it("stores the repository language so a non-JS repo is treated as reference", async () => {
    mocks.getRepo.mockResolvedValue({ private: false, language: "Python" })

    await runGitHubAnalysis("p1")

    expect(mocks.updateProject).toHaveBeenCalledWith("p1", expect.objectContaining({ githubLanguage: "Python" }))
    expect(mocks.generateSpecificationFromIdea).toHaveBeenCalledWith(
      expect.stringContaining("primarily Python"),
      "u1",
      "p1",
      undefined,
      expect.objectContaining({ tierId: expect.any(String) }),
    )
  })

  it("explains a private or missing repository before reading a README", async () => {
    mocks.findUser.mockResolvedValue({ id: "u1", githubAccessToken: null })
    mocks.getRepo.mockRejectedValue(new GitHubApiError(404, "Not Found"))

    await runGitHubAnalysis("p1")

    expect(mocks.markPipelineFailure).toHaveBeenCalledWith(
      "p1",
      "understand",
      expect.stringContaining("private or does not exist"),
      expect.any(String),
    )
    expect(mocks.getReadme).not.toHaveBeenCalled()
  })
})
