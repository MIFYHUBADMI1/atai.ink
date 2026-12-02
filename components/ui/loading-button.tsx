"use client"

import { useEffect, useRef, useState } from "react"
import type { ComponentProps } from "react"

import { Button } from "@/components/ui/button"

type LoadingButtonProps = ComponentProps<typeof Button> & {
  /** Force the loading state, for a caller that already tracks it. */
  loading?: boolean
}

/**
 * A `Button` that tracks its own async work. When `onClick` returns a promise
 * the button shows a spinner and disables itself until it settles, so a slow
 * request never looks like a dead button and a second click cannot fire a
 * second request. Synchronous handlers behave exactly like `Button`.
 */
export function LoadingButton({ loading: loadingProp = false, onClick, ...props }: LoadingButtonProps) {
  const [pending, setPending] = useState(false)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  const loading = loadingProp || pending

  async function handleClick(event: Parameters<NonNullable<ComponentProps<typeof Button>["onClick"]>>[0]) {
    if (loading) {
      event.preventDefault()
      return
    }
    const result = onClick?.(event) as unknown
    if (!result || typeof (result as Promise<unknown>).then !== "function") return
    setPending(true)
    try {
      await result
    } finally {
      if (mounted.current) setPending(false)
    }
  }

  return <Button {...props} loading={loading} onClick={handleClick} />
}
