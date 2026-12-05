import type { BuilderProvider, ImplementationTaskStatus, ProviderCapability } from "@/lib/types/builder"

/**
 * Brand assets are intentionally not faked. Until official provider marks are
 * supplied, each provider gets a neutral letter tile and its real name.
 */
export const PROVIDER_META: Record<
  BuilderProvider,
  { label: string; mark: string; short: string; blurb: string; mode: "direct" | "handoff" | "link" }
> = {
  cursor: {
    label: "Cursor",
    mark: "C",
    short: "AI Code Editor",
    blurb: "Cloud Agents work directly against your repository and can open a pull request.",
    mode: "direct",
  },
  github: {
    label: "GitHub",
    mark: "GH",
    short: "Code & Collaborate",
    blurb: "Create a structured GitHub Issue your agent or Copilot can pick up.",
    mode: "handoff",
  },
  lovable: {
    label: "Lovable",
    mark: "L",
    short: "Build with AI",
    blurb: "Connect through Lovable's MCP server, choose a project, and send implementation work with status tracking.",
    mode: "direct",
  },
  replit: {
    label: "Replit",
    mark: "R",
    short: "Collaborative IDE",
    blurb: "Hand the task off through a GitHub Issue in the repository Replit is connected to.",
    mode: "handoff",
  },
  bolt: {
    label: "Bolt",
    mark: "B",
    short: "AI App Builder",
    blurb: "Hand the task off through GitHub. Atai does not claim remote control of Bolt.",
    mode: "handoff",
  },
  v0: {
    label: "v0 by Vercel",
    mark: "v0",
    short: "AI UI Builder",
    blurb: "Use a GitHub Issue as the handoff to the repository behind your v0 project.",
    mode: "handoff",
  },
  github_copilot: {
    label: "GitHub Copilot",
    mark: "CP",
    short: "AI Pair Programmer",
    blurb: "Publish a structured issue Copilot can work from in the connected repository.",
    mode: "handoff",
  },
  windsurf: {
    label: "Windsurf",
    mark: "W",
    short: "AI Developer",
    blurb: "Use the connected GitHub repository as the handoff surface.",
    mode: "handoff",
  },
}

/**
 * One label and tone per task state, shared by the builder workspace and the
 * Overview summary so the same state is never called two different things.
 */
export const IMPLEMENTATION_STATUS_LABEL: Record<ImplementationTaskStatus, string> = {
  draft: "Draft",
  awaiting_review: "Awaiting your review",
  approved: "Approved",
  dispatching: "Dispatching",
  dispatched: "Dispatched",
  agent_working: "Agent working",
  awaiting_input: "Needs your input",
  awaiting_change_review: "Changes ready for review",
  completed: "Completed",
  failed: "Failed",
  cancelled: "Cancelled",
}

export const IMPLEMENTATION_STATUS_TONE: Record<
  ImplementationTaskStatus,
  "muted" | "primary" | "success" | "warning" | "danger"
> = {
  draft: "muted",
  awaiting_review: "warning",
  approved: "primary",
  dispatching: "warning",
  dispatched: "primary",
  agent_working: "primary",
  awaiting_input: "warning",
  awaiting_change_review: "success",
  completed: "success",
  failed: "danger",
  cancelled: "muted",
}

export const CAPABILITY_LABEL: Record<ProviderCapability, string> = {
  direct_dispatch: "Direct dispatch",
  follow_up: "Follow-up runs",
  execution_status: "Execution status",
  pull_request: "Pull requests",
  repository: "Repository",
  task_handoff: "Task handoff",
  issue_handoff: "GitHub issue",
  prompt_link: "Prompt link",
}
