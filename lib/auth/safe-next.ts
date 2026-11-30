const BLOCKED_PREFIXES = ["/api", "/_next", "/_vercel"]
const CONTROL_OR_BACKSLASH = /[\u0000-\u001F\u007F\\]/

/**
 * Return a same-origin app path, or the fallback.
 *
 * A path is never passed through blindly: `new URL("/\n//evil.com", base)`
 * resolves to another origin even though the string starts with `/`. Reject
 * control characters, backslashes, explicit schemes, protocol-relative paths
 * and internal runtime prefixes. Query strings and hashes are preserved.
 */
export function safeNextPath(value: string | null | undefined, fallback: string): string {
  if (!value) return fallback
  if (!value.startsWith("/") || value.startsWith("//")) return fallback
  if (value.includes("://") || CONTROL_OR_BACKSLASH.test(value)) return fallback

  try {
    const base = "https://atai.invalid"
    const url = new URL(value, base)
    if (url.origin !== base) return fallback
    if (BLOCKED_PREFIXES.some((prefix) => url.pathname === prefix || url.pathname.startsWith(`${prefix}/`))) {
      return fallback
    }
    const safe = `${url.pathname}${url.search}${url.hash}`
    // URL normalisation can turn an encoded `..` into a path that starts with
    // `//`, which the browser would navigate to as another origin.
    if (!safe.startsWith("/") || safe.startsWith("//")) return fallback
    return safe
  } catch {
    return fallback
  }
}
