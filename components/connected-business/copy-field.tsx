"use client"

import { useState } from "react"
import { Check, Copy } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"

/**
 * A named value the founder must copy into their own environment.
 *
 * The name is shown as code because it is exactly what the build system or
 * secret manager expects; the value wraps instead of scrolling sideways, so a
 * long key stays readable on a phone.
 */
export function CopyField({
  label,
  value,
  hint,
  secret = false,
}: {
  label: string
  value: string
  hint?: string
  /** Mask the value until the founder reveals it. */
  secret?: boolean
}) {
  const [copied, setCopied] = useState(false)
  const [revealed, setRevealed] = useState(!secret)

  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
      toast.success("Copied.")
    } catch {
      toast.error("Could not copy — select the value and copy it manually.")
    }
  }

  const shown = revealed ? value : `${value.slice(0, 10)}${"•".repeat(12)}`

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <code className="break-all text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</code>
        {secret && !revealed ? (
          <button
            type="button"
            onClick={() => setRevealed(true)}
            className="text-xs font-medium text-primary underline underline-offset-2"
          >
            Reveal
          </button>
        ) : null}
      </div>
      <div className="relative min-w-0">
        <pre className="min-w-0 overflow-x-auto rounded-lg border border-border bg-background p-3 pr-12 text-xs">
          <code className="break-all whitespace-pre-wrap">{shown}</code>
        </pre>
        <Button
          type="button"
          size="xs"
          variant="outline"
          onClick={copy}
          className="absolute right-2 top-2"
          aria-label={`Copy ${label}`}
        >
          {copied ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
        </Button>
      </div>
      {hint ? <p className="text-xs leading-5 text-muted-foreground">{hint}</p> : null}
    </div>
  )
}
