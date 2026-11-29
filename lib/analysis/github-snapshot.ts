import { getFileContent, type GitHubTreeItem } from "@/lib/integrations/github/client"

/**
 * Extend mode must give the builder the code it is extending. A zipball URL is
 * not enough: private repositories cannot be downloaded without the user's
 * token, and a URL in a plan field is not a file the builder reliably receives.
 * This module reads a bounded snapshot of the repository's text files and
 * stores it on the project, so the same snapshot reaches the planner and the
 * build prompt.
 */

const TEXT_EXTENSIONS = new Set([
  ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".json", ".md", ".mdx",
  ".css", ".scss", ".sass", ".html", ".yml", ".yaml", ".toml", ".txt",
  ".sh", ".py", ".go", ".rb", ".java", ".php", ".vue", ".svelte", ".astro",
  ".sql", ".prisma", ".graphql", ".gql", ".xml", ".csv",
])

const ALLOWED_NAMES = new Set([
  "dockerfile", "makefile", "procfile", "gemfile", "rakefile", "cargo.toml",
  "go.mod", "requirements.txt", "pyproject.toml", "composer.json",
])

const EXCLUDED_DIRS = /(^|\/)(node_modules|\.next|\.nuxt|dist|build|out|coverage|\.git|vendor|target|\.turbo|\.cache)(\/|$)/i
const EXCLUDED_NAMES = /^(package-lock\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb|npm-shrinkwrap\.json|composer\.lock|gemfile\.lock|poetry\.lock|cargo\.lock)$/i
const SECRET_NAME = /^(\.env($|\.)|id_rsa|id_ed25519|secrets?($|\.)|credentials?($|\.)|.*\.(pem|key|p12|pfx|jks|crt|cer)$)/i

export const GITHUB_SNAPSHOT_MAX_FILES = 24
export const GITHUB_SNAPSHOT_MAX_CHARS = 60_000
const MAX_FILE_CHARS = 6_000
const MAX_FILE_BYTES = 120_000

function baseName(path: string): string {
  return path.split("/").pop() ?? path
}

const SECRET_PATTERNS: RegExp[] = [
  /\b(?:sk|rk)-[A-Za-z0-9]{16,}\b/g,
  /\bgh[pousr]_[A-Za-z0-9]{20,}\b/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
  /\b(?:api[_-]?key|secret|token|password)\s*[:=]\s*["'][^"'\n]{8,}["']/gi,
]

/** A snapshot is sent to the planning and build models. Redact obvious
 * credentials before the text leaves the server, even if they live in source. */
export function redactSnapshotSecrets(text: string): string {
  return SECRET_PATTERNS.reduce((out, pattern) => out.replace(pattern, "[redacted]"), text)
}

export function isGitHubSnapshotCandidate(file: Pick<GitHubTreeItem, "path" | "type" | "size">): boolean {
  if (file.type !== "blob") return false
  if (!file.path || EXCLUDED_DIRS.test(file.path)) return false
  if (file.size !== undefined && file.size > MAX_FILE_BYTES) return false

  const base = baseName(file.path)
  if (EXCLUDED_NAMES.test(base)) return false
  if (base === ".env.example" || base.endsWith(".env.example")) return true
  if (SECRET_NAME.test(base)) return false
  if (base.toLowerCase() === "dockerfile" || ALLOWED_NAMES.has(base.toLowerCase())) return true

  const dot = base.lastIndexOf(".")
  if (dot < 0) return false
  return TEXT_EXTENSIONS.has(base.slice(dot).toLowerCase())
}

function priority(path: string): number {
  const base = baseName(path).toLowerCase()
  if (base.startsWith("readme")) return 0
  if (base === "package.json" || base === "requirements.txt" || base === "pyproject.toml" || base === "go.mod") return 1
  if (/^(next|vite|tsconfig|tailwind|postcss|eslint|prisma|drizzle|dockerfile|makefile|compose)\.?/.test(base)) return 2
  if (/(^|\/)(app|src|pages|components|lib|server|api|routes|models|services|hooks|utils|db)\//i.test(path)) return 3
  return 4
}

/** Stable, bounded selection. Secrets, dependencies and build output never enter the snapshot. */
export function selectGitHubSnapshotPaths(tree: readonly GitHubTreeItem[], limit = GITHUB_SNAPSHOT_MAX_FILES): string[] {
  return tree
    .filter(isGitHubSnapshotCandidate)
    .slice()
    .sort((a, b) => priority(a.path) - priority(b.path) || a.path.localeCompare(b.path))
    .slice(0, limit)
    .map((file) => file.path)
}

async function fetchRawFile(owner: string, repo: string, branch: string, path: string): Promise<string | null> {
  const branchPath = branch.split("/").map(encodeURIComponent).join("/")
  const filePath = path.split("/").map(encodeURIComponent).join("/")
  const response = await fetch(
    `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${branchPath}/${filePath}`,
    { cache: "no-store", signal: AbortSignal.timeout(10_000) },
  )
  if (!response.ok) return null
  return response.text()
}

/**
 * Reads the selected files with the same token the analysis used, so private
 * repositories work too. Public repositories without a token use raw URLs,
 * which do not spend the shared GitHub API quota: a 24-file snapshot must not
 * exhaust the 60/hour anonymous limit for every other founder.
 * A failed individual read is skipped rather than failing the import; the
 * README/file tree still give the planner evidence.
 */
export async function fetchGitHubSnapshot(
  token: string | null,
  owner: string,
  repo: string,
  paths: readonly string[],
  options: { branch?: string; private?: boolean } = {},
): Promise<string> {
  const parts: string[] = []
  let total = 0

  for (const path of paths) {
    if (parts.length >= GITHUB_SNAPSHOT_MAX_FILES || total >= GITHUB_SNAPSHOT_MAX_CHARS) break
    try {
      const raw = !token && !options.private
        ? await fetchRawFile(owner, repo, options.branch ?? "main", path)
        : await getFileContent(token, owner, repo, path)
      if (raw === null) continue
      const content = redactSnapshotSecrets(raw)
      const clipped = content.slice(0, MAX_FILE_CHARS)
      const block = `--- ${path} ---\n${clipped}${content.length > clipped.length ? "\n… [truncated]" : ""}`
      if (total + block.length > GITHUB_SNAPSHOT_MAX_CHARS) break
      parts.push(block)
      total += block.length
    } catch {
      // A single unreadable file must not fail the import.
    }
  }

  return parts.join("\n\n")
}
