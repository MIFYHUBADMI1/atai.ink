import { beforeEach, describe, expect, it, vi } from "vitest"

const { requireBusinessAccess, deleteBusiness, getProject, deleteProject } = vi.hoisted(() => ({
  requireBusinessAccess: vi.fn(),
  deleteBusiness: vi.fn(),
  getProject: vi.fn(),
  deleteProject: vi.fn(),
}))

vi.mock("@/lib/business/access", () => ({ requireBusinessAccess }))
vi.mock("@/lib/business/service", () => ({ deleteBusiness }))
vi.mock("@/lib/store/store", () => ({ store: { getProject, deleteProject } }))

vi.mock("@/lib/db/collections", async () => {
  const { fakeCollection } = await import("@/lib/business/testing/fake-collections")
  const businesses = fakeCollection()
  const applications = fakeCollection()
  const projects = fakeCollection()
  const domains = fakeCollection()
  const conversations = fakeCollection()
  const pendingActions = fakeCollection()
  const builderConnections = fakeCollection()
  const builderTasks = fakeCollection()
  const builderEvents = fakeCollection()
  const builderJobs = fakeCollection()
  const builderStates = fakeCollection()
  const seoSuggestions = fakeCollection()
  const assistantConversations = fakeCollection()
  const knowledgeDocuments = fakeCollection()
  const knowledgeChunks = fakeCollection()
  const socialWorkspaces = fakeCollection()
  const socialAccounts = fakeCollection()
  const socialPosts = fakeCollection()
  const socialUploads = fakeCollection()
  const agentRuns = fakeCollection()
  const agentShares = fakeCollection()
  const agentFindings = fakeCollection()
  const agentSnapshots = fakeCollection()
  const agentMemory = fakeCollection()
  const agentTasks = fakeCollection()
  const agentActivity = fakeCollection()
  const agentEvents = fakeCollection()
  const autonomousAgents = fakeCollection()
  return {
    businessesCol: async () => businesses,
    connectedApplicationsCol: async () => applications,
    projectsCol: async () => projects,
    businessDomainsCol: async () => domains,
    cofounderConversationsCol: async () => conversations,
    cofounderPendingActionsCol: async () => pendingActions,
    builderConnectionsCol: async () => builderConnections,
    implementationTasksCol: async () => builderTasks,
    implementationTaskEventsCol: async () => builderEvents,
    builderDispatchJobsCol: async () => builderJobs,
    builderOAuthStatesCol: async () => builderStates,
    seoSuggestionsCol: async () => seoSuggestions,
    assistantConversationsCol: async () => assistantConversations,
    businessKnowledgeDocumentsCol: async () => knowledgeDocuments,
    businessKnowledgeChunksCol: async () => knowledgeChunks,
    socialWorkspacesCol: async () => socialWorkspaces,
    socialAccountsCol: async () => socialAccounts,
    socialPostsCol: async () => socialPosts,
    socialUploadsCol: async () => socialUploads,
    agentRunsCol: async () => agentRuns,
    agentReportSharesCol: async () => agentShares,
    agentFindingsCol: async () => agentFindings,
    agentMetricSnapshotsCol: async () => agentSnapshots,
    agentMemoryCol: async () => agentMemory,
    agentTasksCol: async () => agentTasks,
    agentActivityCol: async () => agentActivity,
    agentEventsCol: async () => agentEvents,
    autonomousAgentsCol: async () => autonomousAgents,
    __fakes: {
      businesses,
      applications,
      projects,
      domains,
      conversations,
      pendingActions,
      builderConnections,
      builderTasks,
      builderEvents,
      builderJobs,
      builderStates,
      seoSuggestions,
      assistantConversations,
      knowledgeDocuments,
      knowledgeChunks,
      socialWorkspaces,
      socialAccounts,
      socialPosts,
      socialUploads,
      agentRuns,
      agentShares,
      agentFindings,
      agentSnapshots,
      agentMemory,
      agentTasks,
      agentActivity,
      agentEvents,
      autonomousAgents,
    },
  }
})

import * as db from "@/lib/db/collections"
import { deleteConnectedBusiness } from "./deletion"

interface Fakes {
  businesses: { docs: Record<string, unknown>[] }
  applications: { docs: Record<string, unknown>[] }
  projects: { docs: Record<string, unknown>[] }
  domains: { docs: Record<string, unknown>[] }
  conversations: { docs: Record<string, unknown>[] }
  pendingActions: { docs: Record<string, unknown>[] }
  builderConnections: { docs: Record<string, unknown>[] }
  builderTasks: { docs: Record<string, unknown>[] }
  builderEvents: { docs: Record<string, unknown>[] }
  builderJobs: { docs: Record<string, unknown>[] }
  builderStates: { docs: Record<string, unknown>[] }
  seoSuggestions: { docs: Record<string, unknown>[] }
  assistantConversations: { docs: Record<string, unknown>[] }
  knowledgeDocuments: { docs: Record<string, unknown>[] }
  knowledgeChunks: { docs: Record<string, unknown>[] }
  socialWorkspaces: { docs: Record<string, unknown>[] }
  socialAccounts: { docs: Record<string, unknown>[] }
  socialPosts: { docs: Record<string, unknown>[] }
  socialUploads: { docs: Record<string, unknown>[] }
  agentRuns: { docs: Record<string, unknown>[] }
  agentShares: { docs: Record<string, unknown>[] }
  agentFindings: { docs: Record<string, unknown>[] }
  agentSnapshots: { docs: Record<string, unknown>[] }
  agentMemory: { docs: Record<string, unknown>[] }
  agentTasks: { docs: Record<string, unknown>[] }
  agentActivity: { docs: Record<string, unknown>[] }
  agentEvents: { docs: Record<string, unknown>[] }
  autonomousAgents: { docs: Record<string, unknown>[] }
}

const fakes = (db as unknown as { __fakes: Fakes }).__fakes

const owner = { kind: "user" as const, id: "u1" }

beforeEach(() => {
  vi.clearAllMocks()
  fakes.businesses.docs.length = 0
  fakes.applications.docs.length = 0
  fakes.projects.docs.length = 0
  fakes.domains.docs.length = 0
  fakes.conversations.docs.length = 0
  fakes.pendingActions.docs.length = 0
  fakes.builderConnections.docs.length = 0
  fakes.builderTasks.docs.length = 0
  fakes.builderEvents.docs.length = 0
  fakes.builderJobs.docs.length = 0
  fakes.builderStates.docs.length = 0
  fakes.seoSuggestions.docs.length = 0
  fakes.assistantConversations.docs.length = 0
  fakes.knowledgeDocuments.docs.length = 0
  fakes.knowledgeChunks.docs.length = 0
  fakes.agentRuns.docs.length = 0
  fakes.agentShares.docs.length = 0
  fakes.agentFindings.docs.length = 0
  fakes.agentSnapshots.docs.length = 0
  fakes.agentMemory.docs.length = 0
  fakes.agentTasks.docs.length = 0
  fakes.agentActivity.docs.length = 0
  fakes.agentEvents.docs.length = 0
  fakes.autonomousAgents.docs.length = 0
  requireBusinessAccess.mockResolvedValue({ business: { id: "biz_1" }, role: "owner" })
  deleteBusiness.mockResolvedValue({ business: { id: "biz_1" }, releasedClaims: 1 })
  getProject.mockResolvedValue({ id: "proj_1", userId: "u1" })
  deleteProject.mockResolvedValue(true)
})

describe("deleteConnectedBusiness", () => {
  it("removes the anchor project before the business rows", async () => {
    fakes.projects.docs.push({ id: "proj_1", businessId: "biz_1" })

    const result = await deleteConnectedBusiness({ businessId: "biz_1", actor: owner })

    expect(result).toMatchObject({ businessId: "biz_1", deletedProjectIds: ["proj_1"], releasedClaims: 1 })
    expect(deleteProject).toHaveBeenCalledWith("proj_1", "u1")
    expect(deleteProject.mock.invocationCallOrder[0]).toBeLessThan(deleteBusiness.mock.invocationCallOrder[0])
    expect(deleteBusiness).toHaveBeenCalledWith({ businessId: "biz_1", actor: owner })
  })

  it("removes builder credentials, tasks, jobs and OAuth states for the business", async () => {
    fakes.builderConnections.docs.push({ id: "bc_1", businessId: "biz_1" })
    fakes.builderTasks.docs.push({ id: "itask_1", businessId: "biz_1" })
    fakes.builderEvents.docs.push({ id: "ite_1", businessId: "biz_1" })
    fakes.builderJobs.docs.push({ id: "bdj_1", businessId: "biz_1" })
    fakes.builderStates.docs.push({ id: "bos_1", businessId: "biz_1" })

    await deleteConnectedBusiness({ businessId: "biz_1", actor: owner })

    expect(fakes.builderConnections.docs).toHaveLength(0)
    expect(fakes.builderTasks.docs).toHaveLength(0)
    expect(fakes.builderEvents.docs).toHaveLength(0)
    expect(fakes.builderJobs.docs).toHaveLength(0)
    expect(fakes.builderStates.docs).toHaveLength(0)
  })

  it("removes suggestion files and their evidence snapshots with the business", async () => {
    fakes.seoSuggestions.docs.push({ id: "seos_1", businessId: "biz_1" })

    await deleteConnectedBusiness({ businessId: "biz_1", actor: owner })

    expect(fakes.seoSuggestions.docs).toHaveLength(0)
  })

  it("removes knowledge documents and passages with the business", async () => {
    fakes.knowledgeDocuments.docs.push({ id: "kdoc_1", businessId: "biz_1" })
    fakes.knowledgeChunks.docs.push({ id: "kchunk_1", businessId: "biz_1", documentId: "kdoc_1" })

    await deleteConnectedBusiness({ businessId: "biz_1", actor: owner })

    expect(fakes.knowledgeDocuments.docs).toHaveLength(0)
    expect(fakes.knowledgeChunks.docs).toHaveLength(0)
  })

  it("removes saved assistant chats with the business", async () => {
    fakes.businesses.docs.push({ id: "biz_1" })
    fakes.assistantConversations.docs.push({ id: "ac_1", businessId: "biz_1" })

    await deleteConnectedBusiness({ businessId: "biz_1", actor: owner })

    expect(fakes.assistantConversations.docs).toHaveLength(0)
  })

  it("follows the legacy project and application pointers", async () => {
    fakes.businesses.docs.push({ id: "biz_1", legacyProjectId: "proj_legacy" })
    fakes.applications.docs.push({ id: "app_1", businessId: "biz_1", legacyProjectId: "proj_app" })
    getProject.mockImplementation(async (id: string) => ({ id, userId: "u1" }))

    const result = await deleteConnectedBusiness({ businessId: "biz_1", actor: owner })

    expect(new Set(result.deletedProjectIds)).toEqual(new Set(["proj_legacy", "proj_app"]))
  })

  it("never deletes anything for an admin who is not the owner", async () => {
    requireBusinessAccess.mockResolvedValue({ business: { id: "biz_1" }, role: "admin" })

    await expect(deleteConnectedBusiness({ businessId: "biz_1", actor: owner })).rejects.toMatchObject({
      code: "BUSINESS_FORBIDDEN",
    })
    expect(deleteProject).not.toHaveBeenCalled()
    expect(deleteBusiness).not.toHaveBeenCalled()
  })

  it("removes an ownerless project and releases its claims directly", async () => {
    fakes.projects.docs.push({ id: "proj_orphan", businessId: "biz_1" })
    fakes.domains.docs.push({ id: "dom_1", projectId: "proj_orphan", status: "verified", token: "x", tokenHash: "y" })
    getProject.mockResolvedValue({ id: "proj_orphan" })

    await deleteConnectedBusiness({ businessId: "biz_1", actor: owner })

    expect(deleteProject).not.toHaveBeenCalled()
    expect(fakes.projects.docs).toHaveLength(0)
    expect(fakes.domains.docs[0]).toMatchObject({ status: "revoked" })
    expect(fakes.domains.docs[0].token).toBeUndefined()
    expect(deleteBusiness).toHaveBeenCalled()
  })

  it("is safe to retry after the project is already gone", async () => {
    fakes.projects.docs.push({ id: "proj_1", businessId: "biz_1" })
    getProject.mockResolvedValue(null)

    const result = await deleteConnectedBusiness({ businessId: "biz_1", actor: owner })

    expect(result.deletedProjectIds).toEqual([])
    expect(deleteBusiness).toHaveBeenCalled()
  })
})
