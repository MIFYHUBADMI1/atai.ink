import { listCapabilities } from "@/lib/runtime/router/capability-registry"
import { capabilityAvailability } from "@/lib/runtime/router/adapters/availability"
import { ok } from "@/lib/api/respond"

/**
 * GET /api/runtime/v1/capabilities
 *
 * Stable alias for the runtime's discovery document. `GET /api/runtime/v1`
 * already answers this; the alias exists because every SDK guide names the
 * `/capabilities` path, and a 404 HTML page is not a feature-detection API.
 * Registry metadata + deployment availability only — adapters still decide a
 * per-request outcome.
 */
export const dynamic = "force-dynamic"

export async function GET() {
  return ok({ capabilities: listCapabilities(), availability: capabilityAvailability() })
}
