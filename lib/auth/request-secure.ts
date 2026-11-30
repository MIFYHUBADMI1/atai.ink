/** Whether the browser reached this request over HTTPS. */
export function requestIsSecure(request: Request): boolean {
  const forwarded = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase()
  if (forwarded === "https") return true
  if (forwarded === "http") return false
  return new URL(request.url).protocol === "https:"
}
