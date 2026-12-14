"use client"

/**
 * One announcement channel for a refused write on the public demo.
 *
 * `unwrap` in `lib/client/api.ts` emits this for any `DEMO_READ_ONLY` reply.
 * `DemoReadOnlyDialog` listens once in the root layout, so an attempted save
 * explains why it did nothing instead of leaving a bare error toast.
 */
export const DEMO_READ_ONLY_EVENT = "atai:demo-read-only"

export interface DemoReadOnlyDetail {
  message?: string
}

export function notifyDemoReadOnly(detail: DemoReadOnlyDetail = {}) {
  if (typeof window === "undefined") return
  window.dispatchEvent(new CustomEvent<DemoReadOnlyDetail>(DEMO_READ_ONLY_EVENT, { detail }))
}
