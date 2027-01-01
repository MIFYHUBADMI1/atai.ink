"use client"

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react"
import Image from "next/image"
import { Image as ImageIcon, Play } from "lucide-react"
import { cn } from "@/lib/utils"
import {
  landingShowcaseMode,
  showcaseMediaFor,
  showcaseVideos,
  type LandingShowcase,
  type LandingShowcaseMode,
} from "@/lib/landing/showcase"

interface ShowcaseMediaState {
  mode: LandingShowcaseMode
  /** A slot's demo video, or null when the screenshot must be shown. */
  videoFor: (slotId: string) => string | null
  setMode: (mode: LandingShowcaseMode) => void
  /** False when no slot has a video, so the switch would change nothing. */
  canSwitch: boolean
}

const ShowcaseMediaContext = createContext<ShowcaseMediaState>({
  mode: "images",
  videoFor: () => null,
  setMode: () => {},
  canSwitch: false,
})

export function LandingShowcaseProvider({
  showcase,
  children,
}: {
  showcase: LandingShowcase
  children: ReactNode
}) {
  const videos = useMemo(() => showcaseVideos(showcase), [showcase])
  const [mode, setMode] = useState<LandingShowcaseMode>(() => landingShowcaseMode(showcase))
  const canSwitch = Object.keys(videos).length > 0

  const videoFor = useCallback(
    (slotId: string) => (mode === "videos" ? videos[slotId] ?? null : null),
    [mode, videos],
  )

  const value = useMemo<ShowcaseMediaState>(
    () => ({ mode, videoFor, setMode, canSwitch }),
    [mode, videoFor, canSwitch],
  )

  return <ShowcaseMediaContext.Provider value={value}>{children}</ShowcaseMediaContext.Provider>
}

export function useShowcaseMedia() {
  return useContext(ShowcaseMediaContext)
}

/** The Images / Demo videos switch. Rendered only when a video exists. */
export function ShowcaseToggle({ className }: { className?: string }) {
  const { mode, setMode, canSwitch } = useShowcaseMedia()
  if (!canSwitch) return null

  const options: { id: LandingShowcaseMode; label: string; icon: typeof ImageIcon }[] = [
    { id: "images", label: "Images", icon: ImageIcon },
    { id: "videos", label: "Demo videos", icon: Play },
  ]

  return (
    <div
      role="group"
      aria-label="Choose how the product showcase is shown"
      className={cn(
        "inline-flex items-center gap-0.5 rounded-full border border-border/70 bg-card/90 p-0.5 backdrop-blur-md",
        className,
      )}
    >
      {options.map((option) => {
        const active = mode === option.id
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={active}
            onClick={() => setMode(option.id)}
            className={cn(
              "inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              active
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <option.icon className="size-3" aria-hidden />
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

/**
 * A demo video that occupies exactly its screenshot's box, so switching between
 * images and videos never moves the page. A YouTube link plays as a muted
 * looping embed; anything else plays as a file.
 */
export function ShowcaseVideo({
  src,
  poster,
  alt,
  width,
  height,
  className,
}: {
  src: string
  poster: string
  alt: string
  width: number
  height: number
  className?: string
}) {
  const media = showcaseMediaFor(src)

  return (
    <div className={cn("relative w-full", className)} style={{ aspectRatio: `${width} / ${height}` }}>
      <Image
        src={media.poster ?? poster}
        alt=""
        fill
        sizes="(min-width: 1024px) 48vw, 92vw"
        aria-hidden
        className="object-cover opacity-60"
      />
      {media.kind === "youtube" ? (
        <iframe
          src={media.src}
          title={alt}
          loading="lazy"
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          className="absolute inset-0 h-full w-full border-0 bg-black/5"
        />
      ) : (
        <video
          src={media.src}
          poster={poster}
          aria-label={alt}
          autoPlay
          muted
          loop
          playsInline
          controls
          preload="metadata"
          className="absolute inset-0 h-full w-full bg-black/5 object-cover"
        />
      )}
    </div>
  )
}
