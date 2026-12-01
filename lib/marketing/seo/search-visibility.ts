import "server-only"

/**
 * A bounded search-visibility sample for an audited site.
 *
 * This uses the built-in Firecrawl web search, never Google Analytics, Google
 * Search Console, Semrush, Ahrefs or a user-supplied external account. The
 * provider's result order is not a ranking position, and an empty sample is not
 * proof that a page is unindexed — both facts are carried into the report.
 */

import { isFirecrawlConfigured, searchMultiSource } from "@/lib/integrations/firecrawl/client"
import { logger } from "@/lib/logging/logger"
import type { SeoSearchVisibility, SeoSearchVisibilityResult } from "@/lib/types/db"

const SEARCH_LIMIT = 10
const SEARCH_TIMEOUT_MS = 20_000
const MAX_DESCRIPTION = 300

function normalHost(hostname: string): string {
  return hostname.toLowerCase().replace(/^www\./, "")
}

function hostOf(raw: string): string | null {
  try {
    return normalHost(new URL(raw).hostname)
  } catch {
    return null
  }
}

/** Keep only results on the audited site (including its subdomains). */
function belongsToSite(url: string, siteHost: string): boolean {
  const host = hostOf(url)
  if (!host) return false
  return host === siteHost || host.endsWith(`.${siteHost}`)
}

function unavailable(query: string, note: string): SeoSearchVisibility {
  return { status: "unavailable", query, results: [], note, checkedAt: Date.now() }
}

export async function checkSearchVisibility(url: string): Promise<SeoSearchVisibility> {
  let siteHost: string
  try {
    siteHost = normalHost(new URL(url).hostname)
  } catch {
    return unavailable("", "Search visibility could not be checked because the audited address is not valid.")
  }

  const query = `site:${siteHost}`
  if (!isFirecrawlConfigured()) {
    return unavailable(query, "Search visibility is not connected right now. The crawl findings are still valid.")
  }

  try {
    const response = await searchMultiSource(query, {
      sources: ["web"],
      limit: SEARCH_LIMIT,
      timeoutMs: SEARCH_TIMEOUT_MS,
    })
    const results: SeoSearchVisibilityResult[] = (response.data.web ?? [])
      .filter((result) => result.url && belongsToSite(result.url, siteHost))
      .slice(0, SEARCH_LIMIT)
      .map((result) => ({
        title: result.title?.trim() || result.url,
        url: result.url,
        ...(result.description?.trim()
          ? { description: result.description.trim().slice(0, MAX_DESCRIPTION) }
          : {}),
      }))

    return {
      status: "observed",
      query,
      results,
      note:
        results.length > 0
          ? `A sample of what the built-in search provider returned for ${query} at this moment. It is not Google Search Console and it does not measure ranking position.`
          : `The built-in search provider returned no pages for ${query} in this sample. That is not proof the site is missing from search.`,
      checkedAt: Date.now(),
    }
  } catch (error) {
    logger.warn("marketing.seo.searchVisibility", "search visibility check failed", {
      host: siteHost,
      message: error instanceof Error ? error.message : String(error),
    })
    return unavailable(query, "Search visibility could not be checked right now. The crawl findings are still valid.")
  }
}
