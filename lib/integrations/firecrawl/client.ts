import "server-only"
import { logger } from "@/lib/logging/logger"
import { aiSignal } from "@/lib/api/ai-context"

/** Thin server-side Firecrawl HTTP client. The API key is read from the server
 * environment and never exposed to the browser (spec section 26). */
const FIRECRAWL_BASE = "https://api.firecrawl.dev"

export class ProviderNotConfiguredError extends Error {
  code = "PROVIDER_NOT_CONFIGURED" as const
  constructor(public provider: string) {
    super(`${provider} is not configured`)
  }
}

export function isFirecrawlConfigured() {
  return Boolean(process.env.FIRECRAWL_API_KEY)
}

/** Transient provider failures worth one quick retry: rate limits, gateway
 * hiccups, and network/abort errors. A 4xx that means "the site refused us"
 * (404, 403…) is not transient — retrying it just burns the budget. */
const RETRY_STATUSES = new Set([429, 500, 502, 503, 504])
const MAX_ATTEMPTS = 2

function isTransientError(e: unknown): boolean {
  const msg = e instanceof Error ? e.message : String(e)
  if (/abort|timeout|network|ECONNRESET|fetch failed/i.test(msg)) return true
  const m = msg.match(/\((\d{3})\)$/)
  return m ? RETRY_STATUSES.has(Number(m[1])) : false
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function firecrawlFetchOnce<T>(path: string, body: unknown, timeoutMs: number, method: "POST" | "GET"): Promise<T> {
  const key = process.env.FIRECRAWL_API_KEY
  if (!key) throw new ProviderNotConfiguredError("Website crawling service")

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const opts: RequestInit = {
      method,
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${key}`,
      },
      signal: aiSignal(controller.signal),
    }
    if (method === "POST") opts.body = JSON.stringify(body)
    const res = await fetch(`${FIRECRAWL_BASE}${path}`, opts)
    if (!res.ok) {
      logger.error("firecrawl.http", "request failed", { path, status: res.status })
      throw new Error(`Website crawl request failed (${res.status})`)
    }
    return (await res.json()) as T
  } finally {
    clearTimeout(timer)
  }
}

async function firecrawlFetch<T>(path: string, body: unknown, timeoutMs: number, method: "POST" | "GET" = "POST"): Promise<T> {
  let lastError: unknown
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    // Each attempt gets its own slice of the caller's budget so a slow first
    // attempt cannot make the second one outlive the route deadline.
    const perAttemptMs = Math.max(5_000, Math.floor(timeoutMs / MAX_ATTEMPTS))
    try {
      return await firecrawlFetchOnce<T>(path, body, perAttemptMs, method)
    } catch (e) {
      lastError = e
      if (e instanceof ProviderNotConfiguredError) throw e
      if (attempt < MAX_ATTEMPTS && isTransientError(e)) {
        logger.warn("firecrawl.http", "transient failure, retrying", {
          path,
          attempt,
          message: e instanceof Error ? e.message : String(e),
        })
        await sleep(attempt * 1500)
        continue
      }
      throw e
    }
  }
  throw lastError
}

/** Firecrawl web search result */
export interface FirecrawlSearchResult {
  title: string
  description: string
  url: string
  markdown?: string
  html?: string
  links?: string[]
  screenshot?: string
  metadata?: {
    title?: string
    description?: string
    sourceURL?: string
  }
}

export interface FirecrawlSearchResponse {
  success: boolean
  data: {
    web?: FirecrawlSearchResult[]
    images?: Array<{
      title: string
      imageUrl: string
      url: string
    }>
    news?: FirecrawlSearchResult[]
  }
  creditsUsed?: number
}

export interface FirecrawlNewsResult {
  title: string
  url: string
  snippet?: string
  date?: string
  position?: number
}

/** Alexandria data-provider/tool discovery result (Firecrawl search source "alexandria"). */
export interface FirecrawlAlexandriaTool {
  provider?: string
  capability?: string
  description?: string
  url?: string
  [key: string]: unknown
}

export interface FirecrawlMultiSearchResponse {
  success: boolean
  data: {
    /** Web results; entries may carry `category: "research"` when `categories` is used. */
    web?: Array<FirecrawlSearchResult & { category?: string }>
    news?: FirecrawlNewsResult[]
    tools?: FirecrawlAlexandriaTool[]
  }
  creditsUsed?: number
}

export type FirecrawlSearchSource = "web" | "news" | "alexandria"

/**
 * POST /v2/search across multiple sources in one request — web, news, and the
 * Alexandria data-provider/tool discovery, optionally with the "research"
 * category filter (research results come back inside `data.web` with a
 * `category` field). `limit` applies PER SOURCE. Use `scrapeWeb` to pull page
 * markdown for web results (costs extra provider credits and time).
 */
export async function searchMultiSource(
  query: string,
  options: {
    sources?: readonly FirecrawlSearchSource[]
    categories?: readonly string[]
    limit?: number
    scrapeWeb?: boolean
    /** Restrict the provider to these domains. */
    includeDomains?: readonly string[]
    /** Time filter for web results, e.g. "qdr:y" for the past year. */
    tbs?: string
    timeoutMs?: number
  } = {},
): Promise<FirecrawlMultiSearchResponse> {
  const sources = options.sources?.length ? options.sources : (["web"] as FirecrawlSearchSource[])
  const body: Record<string, unknown> = {
    query,
    sources,
    limit: options.limit ?? 5,
  }
  if (options.categories?.length) body.categories = options.categories
  if (options.includeDomains?.length) body.includeDomains = [...options.includeDomains]
  if (options.tbs) body.tbs = options.tbs
  if (options.scrapeWeb) body.scrapeOptions = { formats: ["markdown"] }

  logger.info("firecrawl.search", "multi-source search", {
    query,
    sources,
    limit: body.limit,
    categories: options.categories,
    scrapeWeb: Boolean(options.scrapeWeb),
  })

  const result = await firecrawlFetch<FirecrawlMultiSearchResponse>(
    "/v2/search",
    body,
    options.timeoutMs ?? 45_000,
  )

  logger.info("firecrawl.search", "multi-source search complete", {
    query,
    web: result.data.web?.length ?? 0,
    news: result.data.news?.length ?? 0,
    tools: result.data.tools?.length ?? 0,
    creditsUsed: result.creditsUsed,
  })
  return result
}

/** POST /v2/search — web search with optional page scraping */
export async function searchWeb(
  query: string,
  options: {
    limit?: number
    scrapeOptions?: {
      formats?: string[]
      includeTags?: string[]
      excludeTags?: string[]
    }
  } = {}
): Promise<FirecrawlSearchResponse> {
  logger.info("firecrawl.search", "searching web", { query, limit: options.limit })

  const body = {
    query,
    limit: options.limit ?? 5,
    scrapeOptions: options.scrapeOptions ?? {
      formats: ["markdown", "links"],
    },
  }

  const result = await firecrawlFetch<FirecrawlSearchResponse>(
    "/v2/search",
    body,
    30_000, // 30 second timeout per search
    "POST"
  )

  logger.info("firecrawl.search", "search complete", {
    query,
    webResults: result.data.web?.length ?? 0,
    creditsUsed: result.creditsUsed
  })

  return result
}

/** POST /v2/scrape — single page with rich formats. */
export function scrapeUrl(
  url: string,
  screenshot: boolean,
  timeoutMs: number,
  options: { onlyMainContent?: boolean } = {},
) {
  const formats: unknown[] = ["markdown", "links"]
  if (screenshot) formats.push({ type: "screenshot", fullPage: false })
  return firecrawlFetch<{ data?: Record<string, unknown> }>(
    "/v2/scrape",
    { url, formats, onlyMainContent: options.onlyMainContent === true },
    timeoutMs,
  )
}

/**
 * POST /v2/scrape — a single screenshot and nothing else. A preview only needs
 * the picture, so it must not pay for markdown and links it will throw away.
 */
export function scrapeScreenshot(url: string, timeoutMs: number) {
  return firecrawlFetch<{ data?: Record<string, unknown> }>(
    "/v2/scrape",
    { url, formats: [{ type: "screenshot", fullPage: false }] },
    timeoutMs,
  )
}

/** POST /v2/map — discover the site's URLs cheaply before deciding what to scrape. */
export function mapUrl(url: string, limit: number, timeoutMs: number) {
  return firecrawlFetch<{ links?: Array<string | { url: string }> }>("/v2/map", { url, limit }, timeoutMs)
}

interface FirecrawlCrawlResponse {
  id?: string
  data?: Record<string, unknown>[]
  completed?: boolean
  status?: string
  total?: number
  creditsUsed?: number
  expiresAt?: string
  next?: string
}

/** POST /v2/crawl — recursively crawl an entire site. Returns all discovered pages. */
export async function crawlSiteUrl(url: string, limit: number, timeoutMs: number): Promise<{ pages: Record<string, unknown>[] }> {
  // Start the crawl job - this should be quick, just initiating the crawl
  logger.info("firecrawl.crawlSiteUrl", "starting crawl job", { url, limit })
  const startedAt = Date.now()

  const startRes = await firecrawlFetch<{ id?: string }>("/v2/crawl", {
    url,
    limit,
    scrapeOptions: {
      formats: ["markdown", "links"],
      onlyMainContent: false,
    },
  }, 60_000) // 60 second timeout for starting the job

  const crawlId = startRes.id
  if (!crawlId) throw new Error("Website crawl: no job ID returned")

  logger.info("firecrawl.crawlSiteUrl", "crawl job started", { url, crawlId })

  // Poll for completion using the remaining time, including the time spent
  // starting the job. The caller's budget is for the whole operation.
  const pollInterval = 3000
  const maxPolls = Math.floor(Math.max(0, timeoutMs - (Date.now() - startedAt)) / pollInterval)
  logger.info("firecrawl.crawlSiteUrl", "starting poll loop", { crawlId, maxPolls, timeoutMs })

  for (let i = 0; i < maxPolls; i++) {
    await new Promise((r) => setTimeout(r, pollInterval))

    try {
      const status = await firecrawlFetch<FirecrawlCrawlResponse>(
        `/v2/crawl/${crawlId}`,
        {},
        10_000,
        "GET",
      )

      logger.info("firecrawl.crawlSiteUrl", "poll response", {
        crawlId,
        poll: i + 1,
        completed: status.completed,
        status: status.status,
        total: status.total,
        dataLength: Array.isArray(status.data) ? status.data.length : 0,
        creditsUsed: status.creditsUsed
      })

      // The GET endpoint returns data differently — try both shapes
      if (status.completed || (Array.isArray(status.data) && status.data.length > 0)) {
        logger.info("firecrawl.crawlSiteUrl", "crawl completed", { crawlId, pages: status.data?.length ?? 0 })
        return { pages: (status.data as Record<string, unknown>[]) ?? [] }
      }
    } catch (pollError) {
      logger.warn("firecrawl.crawlSiteUrl", "poll error", {
        crawlId,
        poll: i + 1,
        error: pollError instanceof Error ? pollError.message : String(pollError)
      })
      // Continue polling even if one poll fails
    }
  }

  // Fallback: try to get whatever data we have
  logger.warn("firecrawl.crawlSiteUrl", "max polls reached, fetching final data", { crawlId })

  try {
    const finalRes = await firecrawlFetch<FirecrawlCrawlResponse>(
      `/v2/crawl/${crawlId}`,
      {},
      10_000,
      "GET",
    )

    const pages = (finalRes.data as Record<string, unknown>[]) ?? []

    if (pages.length === 0) {
      logger.error("firecrawl.crawlSiteUrl", "crawl timeout with no data", {
        crawlId,
        url,
        timeoutMs,
        pollsCompleted: maxPolls,
        finalStatus: finalRes.status
      })

      const minutes = Math.floor(timeoutMs / 60000)
      throw new Error(`Deep crawl timed out after ${minutes} minutes with no pages collected. 

This usually means:
• The site is blocking automated crawlers (common for Netflix, streaming services, banking sites)
• The site requires JavaScript/authentication to load content
• Our crawling service is experiencing issues processing this site

Recommendations:
1. Try using Smart Crawl mode instead (faster, works for most sites)
2. Test with a simpler website first (e.g., a blog or documentation site)
3. Check if the site allows automated crawling in their robots.txt`)
    }

    logger.info("firecrawl.crawlSiteUrl", "returning partial data", { crawlId, pages: pages.length })
    return { pages }
  } catch (fetchError) {
    logger.error("firecrawl.crawlSiteUrl", "final fetch failed", {
      crawlId,
      error: fetchError instanceof Error ? fetchError.message : String(fetchError)
    })
    throw fetchError
  }
}
