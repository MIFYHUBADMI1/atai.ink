import "server-only"

import { getFileContent, getReadme, getRepoTree } from "@/lib/integrations/github/client"

/**
 * A small, targeted read of the connected repository. Atai does not download
 * the whole codebase and never reads secret-bearing files. The result is a
 * context block the planning prompt can cite without pretending to know files
 * it did not see.
 */
export interface RepositoryContext {
  summary: string
  files: string[]
  readmeExcerpt?: string
  packageExcerpt?: string
}

const MAX_FILES = 80
const MAX_EXCERPT = 2_500

function isSensitive(path: string): boolean {
  return /(^|\/)(\.env|\.env\.|id_rsa|id_ed25519|\.pem|\.p12|\.key|secrets?|credentials?)(\.|$|\/)/i.test(path)
}

function excerpt(value: string | null | undefined): string | undefined {
  if (!value) return undefined
  const cleaned = value.replace(/\r\n/g, "\n").trim()
  return cleaned ? cleaned.slice(0, MAX_EXCERPT) : undefined
}

function pickFiles(paths: string[]): string[] {
  const useful = paths.filter((path) => !isSensitive(path) && !path.startsWith("node_modules/"))
  const priority = [
    /^README\.md$/i,
    /^package\.json$/,
    /^(next|vite|nuxt|svelte|astro)\.config\./i,
    /^tsconfig\.json$/,
    /^(app|src|pages|components|lib|server|api)\//,
    /^(prisma|drizzle|supabase)\//,
    /\.(test|spec)\.(ts|tsx|js|jsx)$/,
  ]
  const seen = new Set<string>()
  const selected: string[] = []
  for (const pattern of priority) {
    for (const path of useful) {
      if (selected.length >= MAX_FILES) break
      if (pattern.test(path) && !seen.has(path)) {
        seen.add(path)
        selected.push(path)
      }
    }
  }
  for (const path of useful) {
    if (selected.length >= MAX_FILES) break
    if (!seen.has(path)) selected.push(path)
  }
  return selected
}

export async function readRepositoryContext(input: {
  token?: string
  owner?: string
  repo?: string
  branch?: string
}): Promise<RepositoryContext | null> {
  if (!input.token || !input.owner || !input.repo) return null
  try {
    const tree = await getRepoTree(input.token, input.owner, input.repo, input.branch || "HEAD")
    const files = pickFiles(tree.map((item) => item.path))
    const readme = await getReadme(input.token, input.owner, input.repo).catch(() => null)
    const packageJson = files.includes("package.json")
      ? await getFileContent(input.token, input.owner, input.repo, "package.json").catch(() => null)
      : null
    const lines = [
      `Repository: ${input.owner}/${input.repo}${input.branch ? ` (branch ${input.branch})` : ""}`,
      `Files observed (${files.length}${tree.length > files.length ? ` of ${tree.length}` : ""}):`,
      ...files.map((path) => `- ${path}`),
    ]
    return {
      summary: lines.join("\n"),
      files,
      ...(excerpt(readme) ? { readmeExcerpt: excerpt(readme) } : {}),
      ...(excerpt(packageJson) ? { packageExcerpt: excerpt(packageJson) } : {}),
    }
  } catch {
    return null
  }
}

export function repositoryContextText(context: RepositoryContext | null): string | undefined {
  if (!context) return undefined
  return [
    context.summary,
    context.readmeExcerpt ? `\nREADME excerpt:\n${context.readmeExcerpt}` : null,
    context.packageExcerpt ? `\npackage.json excerpt:\n${context.packageExcerpt}` : null,
  ]
    .filter((part): part is string => Boolean(part))
    .join("\n")
}
