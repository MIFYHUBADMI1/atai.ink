/** One-time marker that a landing page may broadcast an OAuth sign-in. */
export const OAUTH_MARKER_COOKIE = "Atai_oauth_landing"
export const OAUTH_MARKER_PARAM = "oauth"

/**
 * Add the OAuth landing signal to a post-callback path. The nonce is also set
 * as a short-lived cookie by the callback, so a crafted `?auth=oauth` link
 * cannot make every other tab reset without a real sign-in having happened.
 */
export function withOAuthLanding(path: string, nonce: string): string {
  const [base, hash] = path.split("#")
  const separator = base.includes("?") ? "&" : "?"
  const params = new URLSearchParams({ auth: "oauth", [OAUTH_MARKER_PARAM]: nonce })
  return `${base}${separator}${params.toString()}${hash ? `#${hash}` : ""}`
}
