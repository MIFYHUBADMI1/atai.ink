import type { ReactNode } from "react"
import { GitBranch, Heart, Hexagon, Sparkles, Waves } from "lucide-react"

import { cn } from "@/lib/utils"
import type { BuilderProvider } from "@/lib/types/builder"

/**
 * Provider identity marks.
 *
 * These are brand-coloured approximations, not copied official logo files.
 * A provider tile always shows the real provider name beside the mark, so the
 * mark is decoration rather than the only way to identify a platform.
 */
const MARKS: Record<BuilderProvider, { box: string; content: ReactNode }> = {
  cursor: {
    box: "bg-slate-950 text-white ring-1 ring-white/10",
    content: <Hexagon className="size-5" strokeWidth={2} />,
  },
  lovable: {
    box: "bg-gradient-to-br from-rose-500 via-pink-500 to-orange-400 text-white",
    content: <Heart className="size-5" fill="currentColor" strokeWidth={0} />,
  },
  replit: {
    box: "bg-white text-[#F26207] ring-1 ring-slate-200",
    content: <span className="font-black tracking-[-0.08em]">replit</span>,
  },
  bolt: {
    box: "bg-white text-slate-950 ring-1 ring-slate-200",
    content: <span className="font-black italic tracking-[-0.08em]">bolt</span>,
  },
  v0: {
    box: "bg-white text-slate-950 ring-1 ring-slate-200",
    content: <span className="font-black tracking-[-0.08em]">v0</span>,
  },
  github: {
    box: "bg-white text-slate-950 ring-1 ring-slate-200",
    content: <GitBranch className="size-5" />,
  },
  github_copilot: {
    box: "bg-white text-slate-950 ring-1 ring-slate-200",
    content: (
      <span className="relative inline-flex">
        <GitBranch className="size-5" />
        <Sparkles className="absolute -right-2 -top-1.5 size-2.5 text-violet-500" fill="currentColor" />
      </span>
    ),
  },
  windsurf: {
    box: "bg-white text-teal-500 ring-1 ring-slate-200",
    content: <Waves className="size-5" />,
  },
}

const SIZES = {
  sm: "size-9 rounded-xl text-[9px]",
  md: "size-11 rounded-2xl text-[10px]",
  lg: "size-14 rounded-2xl text-[11px]",
} as const

export function ProviderLogo({
  provider,
  size = "md",
  className,
}: {
  provider: BuilderProvider
  size?: keyof typeof SIZES
  className?: string
}) {
  const mark = (MARKS as Record<string, { box: string; content: ReactNode } | undefined>)[provider] ?? {
    box: "bg-muted text-muted-foreground ring-1 ring-border",
    content: <span className="font-black tracking-[-0.08em]">?</span>,
  }
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex shrink-0 items-center justify-center shadow-sm",
        SIZES[size],
        mark.box,
        className,
      )}
    >
      {mark.content}
    </span>
  )
}
