"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { LockKeyhole } from "lucide-react"

import { Button, buttonVariants } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { DEMO_READ_ONLY_EVENT, type DemoReadOnlyDetail } from "@/lib/client/demo"

/**
 * The public demo is a real account, so its pages show real controls. A write
 * is refused at the edge; this dialog is the explanation the founder sees
 * instead of a dead button.
 */
export function DemoReadOnlyDialog() {
  const [detail, setDetail] = useState<DemoReadOnlyDetail | null>(null)

  useEffect(() => {
    const onRefused = (event: Event) => {
      const custom = event as CustomEvent<DemoReadOnlyDetail>
      setDetail(custom.detail ?? {})
    }
    window.addEventListener(DEMO_READ_ONLY_EVENT, onRefused)
    return () => window.removeEventListener(DEMO_READ_ONLY_EVENT, onRefused)
  }, [])

  if (!detail) return null

  return (
    <Dialog open onOpenChange={(next) => (next ? undefined : setDetail(null))}>
      <DialogContent className="w-[calc(100%-1rem)] max-w-md gap-0 overflow-hidden rounded-2xl p-0">
        <div className="border-b border-border/70 bg-gradient-to-br from-sky-500/10 via-card to-card p-6">
          <span className="inline-flex size-10 items-center justify-center rounded-xl border border-sky-500/30 bg-sky-500/10 text-sky-600 dark:text-sky-300">
            <LockKeyhole className="size-5" aria-hidden />
          </span>
          <DialogTitle className="mt-4 text-xl font-black tracking-tight">This demo is read-only</DialogTitle>
          <DialogDescription className="mt-2 text-sm leading-6 text-muted-foreground">
            {detail.message ??
              "You can explore every page, but changes, builds and purchases are disabled so the demo stays ready for the next visitor."}
          </DialogDescription>
        </div>
        <div className="flex flex-col gap-2 p-5 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={() => setDetail(null)}>
            Keep exploring
          </Button>
          <Link href="/register" className={buttonVariants()}>
            Create your own account
          </Link>
        </div>
      </DialogContent>
    </Dialog>
  )
}
