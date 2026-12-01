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

  async function search(query: string, includeDomains?: string[]): Promise<SeoSearchVisibilityResult[]> {
    const response = await searchMultiSource(query, {
      sources: ["web"],
      limit: SEARCH_LIMIT,
      timeoutMs: SEARCH_TIMEOUT_MS,
      ...(includeDomains ? { includeDomains } : {}),
    })
    return (response.data.web ?? [])
      .filter((result) => result.url && belongsToSite(result.url, siteHost))
      .slice(0, SEARCH_LIMIT)
      .map((result) => ({
        title: result.title?.trim() || result.url,
        url: result.url,
        ...(result.description?.trim()
          ? { description: result.description.trim().slice(0, MAX_DESCRIPTION) }
          : {}),
      }))
  }

  let results: SeoSearchVisibilityResult[] = []
  let providerAnswered = false
  let restrictedRetry = false

  try {
    results = await search(query)
    providerAnswered = true
  } catch (error) {
    logger.warn("marketing.seo.searchVisibility", "site: search failed", {
      host: siteHost,
      message: error instanceof Error ? error.message : String(error),
    })
  }

  // A site: query can come back empty even when the site is discoverable.
  // Retry once with the provider's domain restriction, which is the second
  // documented way to keep the sample on this website.
  if (results.length === 0) {
    try {
      results = await search(siteHost, [siteHost])
      providerAnswered = true
      restrictedRetry = true
    } catch (error) {
      logger.warn("marketing.seo.searchVisibility", "domain-restricted search failed", {
        host: siteHost,
        message: error instanceof Error ? error.message : String(error),
      })
    }
  }

  if (!providerAnswered) {
    return unavailable(query, "Search visibility could not be checked right now. The crawl findings are still valid.")
  }

  return {
    status: "observed",
    query,
    results,
    note:
      results.length > 0
        ? restrictedRetry
          ? `The site: search returned nothing, but a domain-restricted search found ${results.length} page${results.length === 1 ? "" : "s"} on ${siteHost}. This is a sample, not a ranking position.`
          : `A sample of what the built-in search provider returned for ${query} at this moment. It is not Google Search Console and it does not measure ranking position.`
        : `No page from ${siteHost} was returned by the site: search or the domain-restricted retry. Treat this as a serious visibility gap until the pages are indexed and discoverable.`,
    checkedAt: Date.now(),
  }
}
