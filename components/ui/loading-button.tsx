"use client"

import { Loader2 } from "lucide-react"
import type { ComponentProps } from "react"

import { Button } from "@/components/ui/button"

/**
 * A button that says it was clicked. `loading` swaps the leading icon for a
 * spinner, disables the control and marks it busy for assistive tech, so a
 * slow request never looks like a dead button.
 */
export function LoadingButton({
  loading = false,
  loadingLabel,
  children,
  disabled,
  ...props
}: ComponentProps<typeof Button> & { loading?: boolean; loadingLabel?: string }) {
  return (
    <Button
      {...props}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      data-loading={loading ? "true" : undefined}
    >
      {loading ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : null}
      {loading && loadingLabel ? loadingLabel : children}
    </Button>
  )
}
