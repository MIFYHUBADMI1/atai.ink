import "server-only"

/**
 * bundle.social is the only external dependency of social publishing. Atai
 * stores one organization API key and one webhook signing secret; social OAuth
 * tokens stay inside bundle.social and never reach this process.
 */

export interface BundleSocialConfig {
  apiKey: string
  webhookSecret: string
  baseUrl: string
  configured: boolean
}

const DEFAULT_BASE_URL = "https://api.bundle.social/api/v1"

export function bundleSocialConfig(): BundleSocialConfig {
  const apiKey = (process.env.BUNDLE_SOCIAL_API_KEY ?? "").trim()
  const webhookSecret = (process.env.BUNDLE_SOCIAL_WEBHOOK_SECRET ?? "").trim()
  const baseUrl = (process.env.BUNDLE_SOCIAL_API_BASE_URL ?? DEFAULT_BASE_URL).replace(/\/+$/, "")
  return { apiKey, webhookSecret, baseUrl, configured: Boolean(apiKey) }
}

export function isBundleSocialConfigured(): boolean {
  return bundleSocialConfig().configured
}

export function isBundleSocialWebhookConfigured(): boolean {
  return Boolean(bundleSocialConfig().webhookSecret)
}
