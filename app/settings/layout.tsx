import type { ReactNode } from "react"

import { requireVerifiedPage } from "@/lib/auth/page-guard"

/** Settings server pages fetch balances and sessions before they render, so
 * the guard belongs here rather than only in the client shell. */
export default async function SettingsLayout({ children }: { children: ReactNode }) {
  await requireVerifiedPage("/settings")
  return children
}
