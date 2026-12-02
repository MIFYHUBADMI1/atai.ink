import type { SeoBriefSuggestionFile } from "@/lib/connected-business/seo-fix-brief"

const CACHE_TTL_MS = 30_000
const cache = new Map<string, { at: number; files: SeoBriefSuggestionFile[] }>()

interface SuggestionListBody {
  data?: {
    suggestions?: Array<{
      id: string
      title: string
      scope: SeoBriefSuggestionFile["scope"]
      pagePath?: string
      focus?: string
      status: string
      createdAt: number
      error?: string
    }>
  }
}

interface SuggestionBody {
  data?: { suggestion?: { content?: string; error?: string } }
}

/** Reads the Suggestions step the same way the page does, so an export carries
 * every file the founder can see. Cached briefly: two exports in a row (copy
 * then download) must not double the requests. */
export async function loadSeoBriefSuggestions(businessId: string): Promise<SeoBriefSuggestionFile[]> {
  const cached = cache.get(businessId)
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.files

  const listResponse = await fetch(`/api/businesses/${businessId}/seo-suggestions`, {
    headers: { accept: "application/json" },
  })
  if (!listResponse.ok) throw new Error(`suggestion list failed (${listResponse.status})`)
  const listBody = (await listResponse.json().catch(() => null)) as SuggestionListBody | null
  const summaries = listBody?.data?.suggestions
  if (!Array.isArray(summaries)) return []

  const files = await Promise.all(
    summaries.map(async (summary): Promise<SeoBriefSuggestionFile> => {
      const base: SeoBriefSuggestionFile = {
        id: summary.id,
        title: summary.title,
        scope: summary.scope,
        pagePath: summary.pagePath ?? null,
        focus: summary.focus ?? null,
        status: summary.status,
        createdAt: summary.createdAt,
        content: null,
        error: summary.error ?? null,
      }
      if (summary.status !== "completed") return base
      try {
        const detailResponse = await fetch(`/api/businesses/${businessId}/seo-suggestions/${summary.id}`, {
          headers: { accept: "application/json" },
        })
        const body = (await detailResponse.json().catch(() => null)) as SuggestionBody | null
        return {
          ...base,
          content: body?.data?.suggestion?.content ?? null,
          error: body?.data?.suggestion?.error ?? base.error,
        }
      } catch {
        return base
      }
    }),
  )

  cache.set(businessId, { at: Date.now(), files })
  return files
}

export function clearSeoBriefSuggestionCache(): void {
  cache.clear()
}
