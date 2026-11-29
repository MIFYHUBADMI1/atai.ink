import type { BuilderProvider, ProviderCapability } from "@/lib/types/builder"

/**
 * Brand assets are intentionally not faked. Until official provider marks are
 * supplied, each provider gets a neutral letter tile and its real name.
 */
export const PROVIDER_META: Record<
  BuilderProvider,
  { label: string; mark: string; blurb: string; mode: "direct" | "handoff" | "link" }
> = {
  cursor: {
    label: "Cursor",
    mark: "C",
    blurb: "Cloud Agents work directly against your repository and can open a pull request.",
    mode: "direct",
  },
  github: {
    label: "GitHub",
    mark: "GH",
    blurb: "Create a structured GitHub Issue your agent or Copilot can pick up.",
    mode: "handoff",
  },
  lovable: {
    label: "Lovable",
    mark: "L",
    blurb: "Connect through Lovable's MCP server, choose a project, and send implementation work with status tracking.",
    mode: "direct",
  },
  replit: {
    label: "Replit",
    mark: "R",
    blurb: "Hand the task off through a GitHub Issue in the repository Replit is connected to.",
    mode: "handoff",
  },
  bolt: {
    label: "Bolt",
    mark: "B",
    blurb: "Hand the task off through GitHub. Atai does not claim remote control of Bolt.",
    mode: "handoff",
  },
  v0: {
    label: "v0",
    mark: "v0",
    blurb: "Use a GitHub Issue as the handoff to the repository behind your v0 project.",
    mode: "handoff",
  },
  github_copilot: {
    label: "GitHub Copilot",
    mark: "CP",
    blurb: "Publish a structured issue Copilot can work from in the connected repository.",
    mode: "handoff",
  },
  windsurf: {
    label: "Windsurf",
    mark: "W",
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
