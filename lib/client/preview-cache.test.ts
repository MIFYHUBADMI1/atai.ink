import { describe, expect, it } from "vitest"

import { PREVIEW_CACHE_TTL_MS, clearPreviewShot, previewCacheKey, readPreviewShot, writePreviewShot } from "./preview-cache"

function fakeStore() {
  const map = new Map<string, string>()
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
    size: () => map.size,
  }
}

describe("preview cache", () => {
  it("keys a capture by endpoint and page so two businesses never mix", () => {
    expect(previewCacheKey("/api/businesses/a/site-preview", "/pricing")).not.toBe(
      previewCacheKey("/api/businesses/b/site-preview", "/pricing"),
    )
    expect(previewCacheKey("/api/businesses/a/site-preview", "/")).not.toBe(
      previewCacheKey("/api/businesses/a/site-preview", "/pricing"),
    )
  })

  it("returns the capture that was already taken", () => {
    const store = fakeStore()
    const key = previewCacheKey("/api/businesses/a/site-preview", "/pricing")

    writePreviewShot(key, "https://shots.example/a.png", store, 1_000)

    expect(readPreviewShot(key, store, 1_000 + 60_000)).toBe("https://shots.example/a.png")
  })

  it("drops a capture older than the server cache", () => {
    const store = fakeStore()
    const key = previewCacheKey("/api/businesses/a/site-preview", "/")

    writePreviewShot(key, "https://shots.example/a.png", store, 1_000)

    expect(readPreviewShot(key, store, 1_000 + PREVIEW_CACHE_TTL_MS + 1)).toBeNull()
    expect(store.size()).toBe(0)
  })

  it("ignores a malformed entry instead of throwing", () => {
    const store = fakeStore()
    store.setItem("k", "{not json")

    expect(readPreviewShot("k", store)).toBeNull()
    expect(store.size()).toBe(0)
  })

  it("clears one page without touching another", () => {
    const store = fakeStore()
    const first = previewCacheKey("/api/businesses/a/site-preview", "/")
    const second = previewCacheKey("/api/businesses/a/site-preview", "/pricing")
    writePreviewShot(first, "https://shots.example/a.png", store)
    writePreviewShot(second, "https://shots.example/b.png", store)

    clearPreviewShot(first, store)

    expect(readPreviewShot(first, store)).toBeNull()
    expect(readPreviewShot(second, store)).toBe("https://shots.example/b.png")
  })

  it("does nothing without a store", () => {
    expect(readPreviewShot("k", null)).toBeNull()
    expect(() => writePreviewShot("k", "https://x", null)).not.toThrow()
    expect(() => clearPreviewShot("k", null)).not.toThrow()
  })
})
