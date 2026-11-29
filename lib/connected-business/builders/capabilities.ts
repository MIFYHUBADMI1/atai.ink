import type { BuilderProvider, ProviderCapability } from "@/lib/types/builder"

/**
 * What each provider can actually do. The UI derives buttons from this map;
 * adding a provider never grants a capability by accident.
 */
export const CAPABILITIES: Record<BuilderProvider, readonly ProviderCapability[]> = {
  cursor: ["direct_dispatch", "follow_up", "execution_status", "pull_request", "repository"],
  github: ["task_handoff", "issue_handoff", "repository"],
  lovable: ["direct_dispatch", "follow_up", "execution_status", "task_handoff", "prompt_link"],
  replit: ["task_handoff", "issue_handoff", "repository"],
  bolt: ["task_handoff", "issue_handoff", "repository"],
  v0: ["task_handoff", "issue_handoff", "repository"],
  github_copilot: ["task_handoff", "issue_handoff", "repository"],
  windsurf: ["task_handoff", "issue_handoff", "repository"],
}

export function capabilitiesFor(provider: BuilderProvider): ProviderCapability[] {
  return [...CAPABILITIES[provider]]
}

export function providerSupports(provider: BuilderProvider, capability: ProviderCapability): boolean {
  return CAPABILITIES[provider].includes(capability)
}

/** Providers that receive a prompt through GitHub rather than a direct API. */
export const GITHUB_HANDOFF_PROVIDERS: readonly BuilderProvider[] = [
  "github",
  "replit",
  "bolt",
  "v0",
  "github_copilot",
  "windsurf",
]
