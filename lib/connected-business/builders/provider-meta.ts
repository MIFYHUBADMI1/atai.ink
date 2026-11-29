import type { BuilderProvider, ProviderCapability } from "@/lib/types/builder"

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
