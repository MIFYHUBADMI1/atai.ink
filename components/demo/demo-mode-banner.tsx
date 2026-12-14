"use client"

import { useState } from "react"
import { LogOut, Sparkles } from "lucide-react"

import { Button } from "@/components/ui/button"
import { postJson, useSession } from "@/lib/client/api"

/**
 * The public demo keeps the real product chrome. This bar is the one place
 * that says so, and it is also the way out: exiting destroys the demo session
 * and returns the visitor to the demo landing page.
 */
export function DemoModeBanner() {
  const { session } = useSession()
  const [leaving, setLeaving] = useState(false)
  const user = session?.user
  if (!user?.isDemo) return null

  const readOnly = user.demoKind === "public"

  async function exitDemo() {
    setLeaving(true)
    try {
      await postJson("/api/auth/logout")
    } finally {
      window.location.assign(readOnly ? "/demo" : "/login")
    }
  }

  return (
    <div className="border-b border-sky-500/20 bg-sky-500/8 px-3 py-2 text-sky-900 dark:text-sky-100">
      <div className="mx-auto flex w-full max-w-[1500px] flex-wrap items-center justify-between gap-2 px-1 sm:px-3">
        <p className="flex min-w-0 items-center gap-2 text-xs font-medium sm:text-sm">
          <Sparkles className="size-4 shrink-0" aria-hidden />
          <span className="min-w-0">
            {readOnly
              ? "You are exploring the public Atai demo. The dashboard and its pages are filled in. Opening a project or business workspace asks you to create your own account."
              : "You are exploring the private Atai demo account."}
          </span>
        </p>
        <Button size="sm" variant="outline" onClick={exitDemo} disabled={leaving} className="h-7 gap-1.5 px-2.5 text-xs">
          <LogOut className="size-3.5" aria-hidden />
          {leaving ? "Leaving…" : "Exit demo"}
        </Button>
      </div>
    </div>
  )
}
