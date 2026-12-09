/** Pull a playable/downloadable URL out of an untrusted provider job payload. */
export function findMediaUrl(value: unknown, depth = 0): string | null {
  if (depth > 4 || value === null || value === undefined) return null
  if (typeof value === "string") {
    if (!/^https?:\/\//i.test(value)) return null
    return /\.(mp4|webm|mov|m3u8)(\?|$)/i.test(value) || /video/i.test(value) ? value : null
  }
  if (Array.isArray(value)) {
    for (const entry of value) {
      const found = findMediaUrl(entry, depth + 1)
      if (found) return found
    }
    return null
  }
  if (typeof value === "object") {
    const record = value as Record<string, unknown>
    for (const key of ["url", "video_url", "download_url", "output", "result", "data"]) {
      if (key in record) {
        const found = findMediaUrl(record[key], depth + 1)
        if (found) return found
      }
    }
  }
  return null
}
