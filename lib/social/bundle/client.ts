import "server-only"

import { bundleSocialConfig } from "@/lib/social/config"
import type { SocialPlatform } from "@/lib/types/social"
import { providerPlatform } from "@/lib/social/platforms"

export class BundleSocialError extends Error {
  status: number
  code: string
  details?: unknown
  retryAfterSeconds?: number

  constructor(input: {
    status: number
    code: string
    message: string
    details?: unknown
    retryAfterSeconds?: number
  }) {
    super(input.message)
    this.name = "BundleSocialError"
    this.status = input.status
    this.code = input.code
    this.details = input.details
    this.retryAfterSeconds = input.retryAfterSeconds
  }
}

interface RequestOptions {
  method?: "GET" | "POST" | "DELETE" | "PATCH"
  query?: Record<string, string | number | boolean | undefined>
  body?: unknown
  formData?: FormData
  timeoutMs?: number
}

const DEFAULT_TIMEOUT_MS = 15_000

function retryAfterMs(response: Response): number | undefined {
  const raw = response.headers.get("retry-after")
  if (!raw) return undefined
  const seconds = Number.parseInt(raw, 10)
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000)
  const date = Date.parse(raw)
  return Number.isFinite(date) ? Math.max(0, date - Date.now()) : undefined
}

async function oneRequest<T>(path: string, options: RequestOptions): Promise<T> {
  const config = bundleSocialConfig()
  if (!config.configured) {
    throw new BundleSocialError({
      status: 503,
      code: "NOT_CONFIGURED",
      message: "Social publishing is not configured yet.",
    })
  }

  const url = new URL(`${config.baseUrl}${path.startsWith("/") ? path : `/${path}`}`)
  for (const [key, value] of Object.entries(options.query ?? {})) {
    if (value !== undefined) url.searchParams.set(key, String(value))
  }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? DEFAULT_TIMEOUT_MS)
  try {
    const response = await fetch(url, {
      method: options.method ?? "GET",
      headers: {
        ...(options.formData ? {} : { "content-type": "application/json" }),
        "x-api-key": config.apiKey,
      },
      body: options.formData ?? (options.body === undefined ? undefined : JSON.stringify(options.body)),
      signal: controller.signal,
    })

    const text = await response.text()
    let parsed: unknown = null
    try {
      parsed = text ? JSON.parse(text) : null
    } catch {
      parsed = text
    }

    if (!response.ok) {
      const record = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {}
      const errorRecord =
        record.error && typeof record.error === "object" ? (record.error as Record<string, unknown>) : record
      const message =
        (typeof errorRecord.message === "string" && errorRecord.message) ||
        (typeof record.message === "string" && record.message) ||
        `bundle.social rejected the request (${response.status}).`
      throw new BundleSocialError({
        status: response.status,
        code: typeof errorRecord.code === "string" ? errorRecord.code : `HTTP_${response.status}`,
        message,
        details: parsed,
        retryAfterSeconds: retryAfterMs(response) ? Math.ceil((retryAfterMs(response) as number) / 1000) : undefined,
      })
    }

    return parsed as T
  } catch (error) {
    if (error instanceof BundleSocialError) throw error
    if (error instanceof Error && error.name === "AbortError") {
      throw new BundleSocialError({
        status: 0,
        code: "TIMEOUT",
        message: "bundle.social did not answer in time.",
      })
    }
    throw new BundleSocialError({
      status: 0,
      code: "NETWORK",
      message: "Could not reach bundle.social.",
      details: error instanceof Error ? error.message : String(error),
    })
  } finally {
    clearTimeout(timeout)
  }
}

/** One bounded retry on 429, honouring Retry-After. Never retry a 5xx blindly. */
export async function bundleSocialRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  try {
    return await oneRequest<T>(path, options)
  } catch (error) {
    if (error instanceof BundleSocialError && error.status === 429) {
      const wait = Math.min(5_000, Math.max(250, (error.retryAfterSeconds ?? 1) * 1000))
      await new Promise((resolve) => setTimeout(resolve, wait))
      return oneRequest<T>(path, options)
    }
    throw error
  }
}

function idFrom(value: unknown): string | undefined {
  if (!value || typeof value !== "object") return undefined
  const record = value as Record<string, unknown>
  for (const key of ["id", "teamId", "team_id", "_id"]) {
    if (typeof record[key] === "string" && record[key]) return record[key] as string
  }
  if (record.team && typeof record.team === "object") return idFrom(record.team)
  if (record.data && typeof record.data === "object") return idFrom(record.data)
  return undefined
}

export async function createTeam(name: string): Promise<{ teamId: string; organizationId?: string }> {
  const response = await bundleSocialRequest<unknown>("/team/", {
    method: "POST",
    body: { name },
  })
  const teamId = idFrom(response)
  if (!teamId) {
    throw new BundleSocialError({
      status: 502,
      code: "INVALID_RESPONSE",
      message: "bundle.social did not return a team id.",
      details: response,
    })
  }
  const record = response && typeof response === "object" ? (response as Record<string, unknown>) : {}
  const organizationId =
    typeof record.organizationId === "string"
      ? record.organizationId
      : typeof record.organization_id === "string"
        ? record.organization_id
        : undefined
  return { teamId, organizationId }
}

export async function deleteTeam(teamId: string): Promise<void> {
  await bundleSocialRequest(`/team/${encodeURIComponent(teamId)}`, { method: "DELETE" })
}

export async function createPortalLink(input: {
  teamId: string
  redirectUrl: string
  socialAccountTypes: SocialPlatform[]
}): Promise<{ url: string }> {
  const response = await bundleSocialRequest<unknown>("/social-account/create-portal-link", {
    method: "POST",
    body: {
      teamId: input.teamId,
      redirectUrl: input.redirectUrl,
      socialAccountTypes: input.socialAccountTypes.map(providerPlatform),
    },
  })
  const record = response && typeof response === "object" ? (response as Record<string, unknown>) : {}
  const url =
    (typeof record.url === "string" && record.url) ||
    (typeof record.portalUrl === "string" && record.portalUrl) ||
    (typeof record.link === "string" && record.link) ||
    (record.data && typeof record.data === "object" && typeof (record.data as Record<string, unknown>).url === "string"
      ? ((record.data as Record<string, unknown>).url as string)
      : undefined)
  if (!url) {
    throw new BundleSocialError({
      status: 502,
      code: "INVALID_RESPONSE",
      message: "bundle.social did not return a connect link.",
      details: response,
    })
  }
  return { url }
}

export async function listSocialAccounts(teamId: string): Promise<unknown> {
  return bundleSocialRequest<unknown>(`/team/${encodeURIComponent(teamId)}`)
}

export async function disconnectSocialAccount(input: { teamId: string; type: SocialPlatform }): Promise<void> {
  await bundleSocialRequest("/social-account/disconnect", {
    method: "DELETE",
    body: { teamId: input.teamId, type: providerPlatform(input.type) },
  })
}

export async function uploadFromUrl(input: {
  teamId: string
  url: string
  timeoutMs?: number
}): Promise<{ uploadId: string }> {
  const response = await bundleSocialRequest<unknown>("/upload/from-url", {
    method: "POST",
    body: { teamId: input.teamId, url: input.url },
    timeoutMs: input.timeoutMs,
  })
  const record = response && typeof response === "object" ? (response as Record<string, unknown>) : {}
  const uploadId =
    (typeof record.id === "string" && record.id) ||
    (typeof record.uploadId === "string" && record.uploadId) ||
    (typeof record.upload_id === "string" && record.upload_id) ||
    idFrom(response)
  if (!uploadId) {
    throw new BundleSocialError({
      status: 502,
      code: "INVALID_RESPONSE",
      message: "bundle.social did not return an upload id.",
      details: response,
    })
  }
  return { uploadId }
}

function mediaFileName(mimeType: string): string {
  const extension = mimeType.split("/")[1]?.split("+")[0] || "bin"
  return `atai-social.${extension}`
}

/** Upload an inline data URL (generated image/video) through the multipart endpoint. */
export async function uploadFromDataUrl(input: {
  teamId: string
  dataUrl: string
  timeoutMs?: number
}): Promise<{ uploadId: string; url?: string }> {
  const match = /^data:([^;,]+)?(;base64)?,(.*)$/is.exec(input.dataUrl)
  if (!match) {
    throw new BundleSocialError({ status: 400, code: "INVALID_MEDIA", message: "That media is not a valid data URL." })
  }
  const mimeType = match[1] || "application/octet-stream"
  const bytes = match[2]
    ? Buffer.from(match[3], "base64")
    : Buffer.from(decodeURIComponent(match[3]), "utf8")
  const formData = new FormData()
  formData.set("teamId", input.teamId)
  formData.set("file", new Blob([bytes], { type: mimeType }), mediaFileName(mimeType))
  const response = await bundleSocialRequest<unknown>("/upload/", {
    method: "POST",
    formData,
    timeoutMs: input.timeoutMs,
  })
  const record = response && typeof response === "object" ? (response as Record<string, unknown>) : {}
  const uploadId = idFrom(response)
  if (!uploadId) {
    throw new BundleSocialError({
      status: 502,
      code: "INVALID_RESPONSE",
      message: "bundle.social did not return an upload id.",
      details: response,
    })
  }
  const nested = record.data && typeof record.data === "object" ? (record.data as Record<string, unknown>) : {}
  const url =
    (typeof record.url === "string" && record.url) ||
    (typeof nested.url === "string" && nested.url) ||
    undefined
  return { uploadId, ...(url ? { url } : {}) }
}

export interface ProviderPostData {
  text?: string
  uploadIds?: string[]
  type?: string
  title?: string
  description?: string
  privacy?: string
  boardName?: string
  sr?: string
  channelId?: string
  topicType?: string
}

export async function createPost(input: {
  teamId: string
  title: string
  status: "SCHEDULED"
  postDate: string
  socialAccountTypes: SocialPlatform[]
  data: Partial<Record<SocialPlatform, ProviderPostData>>
  referenceKey: string
}): Promise<unknown> {
  return bundleSocialRequest<unknown>("/post/", {
    method: "POST",
    body: {
      ...input,
      socialAccountTypes: (input.socialAccountTypes ?? []).map(providerPlatform),
      data: Object.fromEntries(
        Object.entries(input.data ?? {}).map(([platform, value]) => [
          providerPlatform(platform as SocialPlatform),
          value,
        ]),
      ),
    },
  })
}

export async function getPost(postId: string): Promise<unknown> {
  return bundleSocialRequest<unknown>(`/post/${encodeURIComponent(postId)}`)
}

export async function getPostByReferenceKey(referenceKey: string): Promise<unknown> {
  return bundleSocialRequest<unknown>(`/post/reference-key/${encodeURIComponent(referenceKey)}`)
}

export async function deletePost(postId: string): Promise<unknown> {
  return bundleSocialRequest<unknown>(`/post/${encodeURIComponent(postId)}`, { method: "DELETE" })
}

export async function retryPost(postId: string): Promise<unknown> {
  return bundleSocialRequest<unknown>(`/post/${encodeURIComponent(postId)}/retry`, { method: "POST" })
}
