import { postJson } from "@/lib/client/api"
import type { Project } from "@/lib/types/project"
import type { PendingStart } from "@/lib/auth/client-intent"
import { extractGithubRepo, extractWebsiteUrl, splitLinkPrompt } from "@/lib/start/detect-input"

/** The composer sometimes stores a multi-paragraph prompt (URL + notes +
 * founder context). Prefer the explicit `url` captured at submit time; only
 * fall back to extraction, and for websites take the last plausible link so
 * prose examples don't win over the real inspiration URL. */
function resolveSourceUrl(pending: PendingStart, prompt: string): string | null {
  const explicit = pending.url?.trim()
  if (explicit) return explicit
  return extractWebsiteUrl(prompt) ?? lastWebsiteUrl(prompt)
}

const URL_GLOBAL = /(?:https?:\/\/|www\.)[^\s<>"']+/gi

function lastWebsiteUrl(text: string): string | null {
  const matches = text.match(URL_GLOBAL) ?? []
  for (let i = matches.length - 1; i >= 0; i--) {
    const url = extractWebsiteUrl(matches[i])
    if (url) return url
  }
  return null
}

export function buildCreatePayload(pending: PendingStart) {
  const prompt = pending.prompt.trim()
  const name = pending.title?.trim() || undefined
  // Mode drift guard: a scratch/idea submission whose prompt actually carries
  // a GitHub repo or website link is promoted to the matching link mode, so
  // the project is created with a sourceUrl and the crawl pipeline runs.
  let mode = pending.mode ?? "idea"
  if (mode === "idea") {
    if (extractGithubRepo(prompt)) mode = "github"
    else if (resolveSourceUrl(pending, prompt)) mode = "website"
  }
  const pipelineMode = pending.pipelineMode === "legacy" ? "legacy" : "heavy"
  const attachments = pending.files?.map((file) => ({ name: file.name, content: file.content, size: file.size }))

  if (mode === "github") {
    const repo = pending.url?.trim() || extractGithubRepo(prompt) || splitLinkPrompt("github", prompt).url || prompt
    const match = repo.match(/(?:github\.com\/)?([a-zA-Z0-9_.-]+)\/([a-zA-Z0-9_.-]+)/i)
    const words = prompt.replace(/https?:\/\/\S+/gi, " ").replace(/github\.com\/\S+/gi, " ").trim().split(/\s+/).filter(Boolean)
    const hasInstruction = words.length > 0
    return {
      mode: "github" as const,
      name,
      githubRepoOwner: match?.[1],
      githubRepoName: match?.[2],
      githubSubMode: hasInstruction ? ("extend" as const) : ("clone" as const),
      userRequest: hasInstruction ? prompt : undefined,
      idea: prompt,
      attachments,
      pipelineMode,
      idempotencyKey: pending.idempotencyKey,
    }
  }

  if (mode === "website" || mode === "url") {
    return {
      mode: "website" as const,
      name,
      url: resolveSourceUrl(pending, prompt) ?? prompt,
      idea: prompt,
      attachments,
      pipelineMode,
      idempotencyKey: pending.idempotencyKey,
    }
  }

  // Scratch fallback: even here, if the composed prompt carries a link we send
  // it as `url` so the server-side guard can promote the project to a crawl.
  const strayUrl = resolveSourceUrl(pending, prompt)

  return {
    mode: "scratch" as const,
    name,
    idea: prompt,
    ...(strayUrl ? { url: strayUrl } : {}),
    attachments,
    pipelineMode,
    idempotencyKey: pending.idempotencyKey,
  }
}

export async function createProjectFromPending(pending: PendingStart) {
  const payload = buildCreatePayload(pending)
  return postJson<{ project: Project; reused?: boolean }>("/api/projects", payload)
}
