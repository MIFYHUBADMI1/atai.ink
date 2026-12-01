import "server-only"

import type { MirrorProject } from "@/lib/types/project"
import { verifiedHostnameForBusiness } from "./anchor"

/**
 * The one address Atai is allowed to audit for a project.
 *
 * A build project is audited at its recorded production URL, and only after a
 * successful deployment — the same rule the SEO tool has always used.
 *
 * A connected business has no deployment at all: it runs somewhere Atai does
 * not host. Its auditable address is the hostname the founder *proved*, never
 * a typed URL, so the audit cannot be pointed at a site the founder does not
 * own.
 */
export interface AuditableSite {
  url: string
  source: "deployment" | "business-domain"
}

export async function auditableSiteUrl(
  project: MirrorProject | null,
  /** The authorised business, for an anchor project whose own stamp is missing. */
  businessId?: string,
): Promise<AuditableSite | null> {
  if (!project) return null
  const deployment = project.deployment
  if (deployment?.status === "success" && deployment.productionUrl) {
    return { url: deployment.productionUrl, source: "deployment" }
  }
  const owningBusinessId = businessId ?? project.businessId
  if (!owningBusinessId) return null
  const hostname = await verifiedHostnameForBusiness(owningBusinessId)
  return hostname ? { url: `https://${hostname}`, source: "business-domain" } : null
}

/**
 * The origin to *preview* a connected site on. The audited address is always
 * https, but a site that actually serves http (or on a non-standard port) is
 * previewed on the address it was read at — only when the host is the same one
 * that was proved, so the preview can never point at a different site.
 */
export function previewSiteUrl(site: AuditableSite, readUrl?: string | null): string {
  if (site.source !== "business-domain" || !readUrl) return site.url
  try {
    const read = new URL(readUrl)
    const audited = new URL(site.url)
    if (read.hostname !== audited.hostname) return site.url
    if (read.protocol !== "http:" && read.protocol !== "https:") return site.url
    return read.origin
  } catch {
    return site.url
  }
}
