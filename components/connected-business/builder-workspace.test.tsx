import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import type { BuilderDashboard } from "@/lib/connected-business/builders/service"
import { BuilderWorkspace, LovableSetup } from "./builder-workspace"

const dashboard: BuilderDashboard = {
  connections: [
    {
      id: "bld_1",
      provider: "github",
      status: "connected",
      connectionType: "github_oauth",
      capabilities: ["task_handoff", "issue_handoff", "repository"],
      accountLabel: "@mira",
      repoOwner: "mira",
      repoName: "cakes",
      branch: "main",
      autopilot: false,
      isDefault: false,
      hasCredential: false,
      connectedBy: "user_1",
      connectedAt: 1,
    },
  ],
  priorities: [
    { index: 0, title: "Replace the PDF order form", priority: "immediate", explanation: "Mobile ordering is broken." },
  ],
  prompt: {
    title: "[Atai] Replace the PDF order form",
    body: "Implement a mobile order form.",
    priorityTitle: "Replace the PDF order form",
    priorityHorizon: "immediate",
  },
  tasks: [
    {
      id: "itask_1",
      connectionId: "bld_1",
      provider: "github",
      title: "[Atai] Replace the PDF order form",
      businessObjective: "Recover abandoned orders.",
      expectedImpact: "More completed orders.",
      priority: "immediate",
      status: "dispatched",
      approvalStatus: "approved",
      dispatchKind: "handoff",
      implementationPrompt: "Implement a mobile order form.",
      externalTaskUrl: "https://github.com/mira/cakes/issues/42",
      createdAt: 1,
      updatedAt: 1,
    },
  ],
  githubConnected: true,
  githubUsername: "mira",
  costs: { promptCost: 10, taskCost: 25 },
  lovableOAuth: {
    callbackUrl: "https://atai.ink/api/builders/lovable/callback",
    scopes: ["offline", "projects:read", "projects:write", "workspaces:read", "workspaces:write"],
  },
  providers: [
    { id: "cursor", capabilities: ["direct_dispatch", "execution_status", "pull_request", "repository"] },
    { id: "github", capabilities: ["task_handoff", "issue_handoff", "repository"] },
    { id: "lovable", capabilities: ["direct_dispatch", "follow_up", "execution_status", "task_handoff", "prompt_link"] },
  ],
}

describe("BuilderWorkspace", () => {
  it("explains how a member registers their own Lovable OAuth client", () => {
    const html = renderToStaticMarkup(
      createElement(LovableSetup, {
        callbackUrl: "https://atai.ink/api/builders/lovable/callback",
        scopes: ["offline", "projects:read", "projects:write", "workspaces:read", "workspaces:write"],
        clientId: "",
        clientSecret: "",
        onClientIdChange: () => {},
        onClientSecretChange: () => {},
        onStart: () => {},
        onCancel: () => {},
        saving: false,
        error: null,
      }),
    )

    expect(html).toContain("Use your own Lovable workspace")
    expect(html).toContain("https://atai.ink/api/builders/lovable/callback")
    expect(html).toContain("projects:write")
    expect(html).toContain("Business or Enterprise")
    expect(html).toContain("Client ID")
    expect(html).toContain("Client secret")
  })


  it("renders a task brief only once the reviewer opens it", () => {
    const html = renderToStaticMarkup(
      createElement(BuilderWorkspace, {
        businessId: "biz_1",
        initial: {
          ...dashboard,
          prompt: null,
          tasks: [{ ...dashboard.tasks[0], implementationPrompt: "Reorder the form fields, then ship." }],
        },
        businessActive: true,
        domainVerified: true,
      }),
    )

    expect(html).toContain("Review implementation brief")
    expect(html).not.toContain("Reorder the form fields, then ship.")
  })

  it("renders an honest unconnected state with no fake activity", () => {
    const html = renderToStaticMarkup(
      createElement(BuilderWorkspace, {
        businessId: "biz_1",
        initial: {
          ...dashboard,
          connections: [],
          tasks: [],
          prompt: null,
          priorities: [],
        },
        businessActive: false,
        domainVerified: true,
      }),
    )

    expect(html).toContain("Domain Verified")
    expect(html).not.toContain("Business Connected")
    expect(html).toContain("Choose a platform above")
    expect(html).toContain("No implementation tasks yet")
    expect(html).toContain("Connect Your Builder")
  })

  it("shows direct dispatch only where it is real, and labels GitHub as a handoff", () => {
    const html = renderToStaticMarkup(
      createElement(BuilderWorkspace, {
        businessId: "biz_1",
        initial: dashboard,
        businessActive: true,
        domainVerified: true,
      }),
    )

    expect(html).toContain("Connect Your")
    expect(html).toContain("Business Connected")
    expect(html).toContain("Domain Verified")
    expect(html).toContain("Supported Coding Platforms")
    expect(html).toContain("Connected builders")
    expect(html).toContain("How It Works")
    expect(html).toContain("Supercharge Your Development")
    expect(html).toContain("Cursor")
    expect(html).toContain("Direct dispatch")
    expect(html).toContain("Lovable")
    expect(html).toContain("Direct dispatch")
    expect(html).toContain("mira/cakes")
    expect(html).toContain("Handed off to GitHub")
    expect(html).toContain("Atai has not executed this task")
    expect(html).not.toContain("gh-token")
    expect(html).not.toContain("cursor-key")
  })
})
