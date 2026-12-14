"use client"

import { Lightbulb, Sparkles } from "lucide-react"
import Link from "next/link"
import { Button, buttonVariants } from "@/components/ui/button"
import { CofounderPanel, useCofounderPanel } from "@/components/cofounder/cofounder-panel"
import { useSession } from "@/lib/client/api"
import { hidesCofounderForDemo } from "@/lib/demo/constants"
import { cn } from "@/lib/utils"

/**
 * Global Co-founder launcher (spec section 46): one recognizable affordance
 * in the app header — no competing AI buttons. The panel itself is mounted
 * here so it exists on every page that renders the header, and the
 * conversation persists across navigation (spec section 47).
 */
export function CofounderLauncherButton({
  mobile = false,
  withPanel = true,
}: {
  mobile?: boolean
  /** Set false when the host already mounts a single `<CofounderPanel />`. */
  withPanel?: boolean
}) {
  const { open } = useCofounderPanel()
  const { session } = useSession()
  if (hidesCofounderForDemo(session?.user)) return null

  if (mobile) {
    return (
      <>
        <Button
          variant="outline"
          size="sm"
          onClick={() => open()}
          aria-label="Ask your co-founder"
          className="gap-1 rounded-md border-border px-2 font-mono text-xs text-muted-foreground hover:text-foreground"
        >
          <Sparkles className="size-3" />
          <span className="sm:hidden">Ask</span>
        </Button>
        {withPanel ? <CofounderPanel /> : null}
      </>
    )
  }

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={() => open()}
        aria-label="Ask your co-founder"
        className={cn("mr-1 gap-1.5 border-border font-mono text-xs font-medium text-muted-foreground", "hover:border-primary/30 hover:bg-accent hover:text-foreground")}
      >
        <Sparkles className="size-3.5 text-primary" />
        Ask your co-founder
      </Button>
      {withPanel ? <CofounderPanel /> : null}
    </>
  )
}

/** Dashboard hero banner (spec sections 42, 71): replaces the old "Ask AI"
 * entry with the co-founder framing. Launches the shared panel. */
export function CofounderLauncherInline() {
  const { open } = useCofounderPanel()
  const { session } = useSession()
  if (hidesCofounderForDemo(session?.user)) return null
  return (
    <section className="flex flex-col justify-between gap-6 rounded-2xl border border-border/80 bg-card/60 p-6 backdrop-blur-sm lg:flex-row lg:items-center">
      <div className="flex min-w-0 items-start gap-3 lg:w-[65%]">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/15 text-primary">
          <Sparkles className="size-4" />
        </span>
        <div className="min-w-0">
          <p className="font-semibold tracking-tight text-foreground">Ask your co-founder</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Knows your projects, plans, and progress to help you move forward.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button onClick={() => open()} size="sm">
              <Sparkles className="size-3.5" />
              Open co-founder
            </Button>
            <Link href="/new" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "rounded-full")}>
              Start something new
            </Link>
          </div>
        </div>
      </div>

      <div className="mx-2 hidden w-px self-stretch bg-border/80 lg:block" />

      <div className="min-w-0 border-t border-border/80 pt-5 lg:w-[35%] lg:shrink-0 lg:border-t-0 lg:pt-0">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Shape Atai</p>
        <p className="mt-1 text-sm text-muted-foreground">Got an idea? Request &amp; vote on features.</p>
        <Link
          href="/feature-requests"
          className={cn(buttonVariants({ variant: "outline", size: "sm" }), "mt-4 rounded-full")}
        >
          <Lightbulb className="size-3.5" />
          Feature requests
        </Link>
      </div>
    </section>
  )
}
