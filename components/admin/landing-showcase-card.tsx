"use client"

import { useEffect, useState } from "react"
import useSWR from "swr"
import { Check, Film, Image as ImageIcon, Loader2, RotateCcw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { jsonFetcher } from "@/lib/client/api"
import { cn } from "@/lib/utils"
import {
  LANDING_SHOWCASE_SLOTS,
  normaliseLandingShowcase,
  showcaseMediaFor,
  type LandingShowcase,
  type LandingShowcaseMode,
} from "@/lib/landing/showcase"

function mediaKindLabel(videoUrl: string | undefined) {
  if (!videoUrl?.trim()) return "none"
  return showcaseMediaFor(videoUrl).kind === "youtube" ? "YouTube" : "file"
}

interface SiteSettingsResponse {
  settings: { onboardingVideoUrl?: string; landingShowcase?: LandingShowcase }
  effectiveVideoUrl: string | null
  landingShowcase: LandingShowcase
}

/**
 * Admin control for the landing-page showcase: which view `/` opens in, and the
 * demo video (if any) that replaces each screenshot slot.
 *
 * A slot with no video keeps its screenshot in both views, so saving a half
 * filled form is safe.
 */
export function LandingShowcaseCard() {
  const { data, error, isLoading, mutate } = useSWR<SiteSettingsResponse>(
    "/api/admin/site-settings",
    jsonFetcher,
  )
  const [draft, setDraft] = useState<LandingShowcase | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null)

  useEffect(() => {
    if (data?.landingShowcase && !busy) {
      setDraft(normaliseLandingShowcase(data.landingShowcase))
    }
  }, [data, busy])

  const saved = data?.landingShowcase ? normaliseLandingShowcase(data.landingShowcase) : null
  const current = draft ?? saved
  const withVideo = current?.items.filter((item) => item.videoUrl && item.isActive).length ?? 0
  const dirty = Boolean(draft && saved && JSON.stringify(draft) !== JSON.stringify(saved))

  function patchSlot(slotId: string, patch: Partial<{ videoUrl: string; isActive: boolean }>) {
    if (!current) return
    setDraft({
      ...current,
      items: current.items.map((item) =>
        item.sectionSlot === slotId ? { ...item, ...patch } : item,
      ),
    })
  }

  async function save(next: LandingShowcase | null) {
    setBusy(true)
    setMessage(null)
    try {
      const res = await fetch("/api/admin/site-settings", {
        method: "PATCH",
        credentials: "include",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ landingShowcase: next }),
      })
      const body = await res.json().catch(() => null)
      if (!res.ok || body?.ok === false) {
        throw new Error(body?.error?.message ?? "Couldn't save the showcase.")
      }
      setMessage({
        kind: "ok",
        text: next ? "Landing showcase saved." : "Landing showcase reset to screenshots.",
      })
      setDraft(null)
      await mutate()
    } catch (e) {
      setMessage({ kind: "error", text: e instanceof Error ? e.message : "Couldn't save the showcase." })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      <div className="flex items-center gap-2">
        <Film className="size-4 text-muted-foreground" />
        <p className="text-sm font-medium">Landing page showcase</p>
      </div>
      <p className="mt-1 text-xs leading-5 text-muted-foreground">
        The screenshots on atai.ink can each be replaced by a demo video. Visitors get an
        Images / Demo videos switch above the hero showcase, and a slot with no video always falls
        back to its screenshot. Paste a YouTube link (watch, share, Shorts or youtu.be) and it plays
        as a muted looping embed, or a direct https video file (MP4/WebM) and it plays inline. Record
        in 16:9: the frame keeps the screenshot's box, so a video of another shape letterboxes inside
        it rather than moving the page.
      </p>

      {isLoading || !current ? (
        <div className="mt-4 h-24 animate-pulse rounded-lg bg-muted" />
      ) : error ? (
        <p className="mt-4 text-sm text-destructive">Couldn&apos;t load site settings.</p>
      ) : (
        <div className="mt-4 flex flex-col gap-4">
          <div>
            <p className="text-xs font-medium">Default view for new visitors</p>
            <div className="mt-2 inline-flex items-center gap-0.5 rounded-full border border-border bg-background p-0.5">
              {(
                [
                  { id: "images", label: "Images", icon: ImageIcon },
                  { id: "videos", label: "Demo videos", icon: Film },
                ] as { id: LandingShowcaseMode; label: string; icon: typeof ImageIcon }[]
              ).map((option) => {
                const active = current.defaultMode === option.id
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setDraft({ ...current, defaultMode: option.id })}
                    className={cn(
                      "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold",
                      active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <option.icon className="size-3.5" aria-hidden />
                    {option.label}
                  </button>
                )
              })}
            </div>
            <p className="mt-1.5 text-[11px] text-muted-foreground">
              {withVideo === 0
                ? "No slot has an active video yet, so the page opens on images whatever is selected here."
                : `${withVideo} slot${withVideo === 1 ? "" : "s"} will show a video.`}
            </p>
          </div>

          <ul className="flex flex-col divide-y divide-border rounded-xl border border-border">
            {current.items.map((item) => {
              const slot = LANDING_SHOWCASE_SLOTS.find((entry) => entry.id === item.sectionSlot)
              return (
                <li key={item.id} className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.imageUrl}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="h-12 w-20 shrink-0 rounded-md border border-border object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium">{item.label}</p>
                      <p className="truncate font-mono text-[10px] text-muted-foreground">{item.sectionSlot}</p>
                      <p className="mt-0.5 truncate text-[10px] text-muted-foreground" title={slot?.imageUrl}>
                        replaces {item.imageUrl.split("/").pop()}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-col gap-2 sm:w-[62%] sm:flex-row sm:items-center">
                    <input
                      value={item.videoUrl ?? ""}
                      onChange={(e) => patchSlot(item.sectionSlot, { videoUrl: e.target.value })}
                      placeholder="YouTube link or https://…/demo.mp4"
                      inputMode="url"
                      aria-label={`Demo video URL for ${item.label}`}
                      className="h-9 min-w-0 flex-1 rounded-lg border border-input bg-transparent px-3 font-mono text-[11px]"
                    />
                    <span className="shrink-0 rounded-full border border-border px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">
                      {mediaKindLabel(item.videoUrl)}
                    </span>
                    <label className="inline-flex shrink-0 items-center gap-1.5 text-[11px] text-muted-foreground">
                      <input
                        type="checkbox"
                        checked={item.isActive}
                        onChange={(e) => patchSlot(item.sectionSlot, { isActive: e.target.checked })}
                        className="size-3.5 rounded border-input"
                      />
                      Show
                    </label>
                  </div>
                </li>
              )
            })}
          </ul>

          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={() => void save(current)} disabled={busy || !dirty} className="gap-1.5">
              {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
              Save showcase
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => void save(null)}
              disabled={busy}
              className="gap-1.5"
            >
              <RotateCcw className="size-3.5" />
              Reset to screenshots
            </Button>
            {message ? (
              <p
                role="status"
                className={cn(
                  "text-xs",
                  message.kind === "ok" ? "text-emerald-600 dark:text-emerald-400" : "text-destructive",
                )}
              >
                {message.text}
              </p>
            ) : null}
          </div>
        </div>
      )}
    </section>
  )
}
