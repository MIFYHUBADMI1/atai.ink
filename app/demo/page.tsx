import { permanentRedirect } from "next/navigation"

export const dynamic = "force-dynamic"

/**
 * The public demo account is retired, so this address no longer starts a demo
 * session. It stays as a permanent redirect because older links (docs, the
 * landing page, search results) still point here, and a dead end is exactly
 * what the demo entry point used to be.
 */
export default function DemoPage(): never {
  permanentRedirect("/register")
}
