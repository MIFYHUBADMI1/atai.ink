import "server-only"

import { listBusinessesForUser } from "@/lib/business/service"
import { userActor } from "@/lib/business/permissions"
import { store } from "@/lib/store/store"
import type { PortfolioApplication } from "./portfolio-types"

/** One page should not render an unbounded application table. */
export const MAX_ANALYTICS_APPLICATIONS = 50

export interface AnalyticsApplicationList {
  applications: PortfolioApplication[]
  projectIds: string[]
  /** The number of applications before the cap, so the page can say what it left out. */
  total: number
  truncated: boolean
}

/**
 * The applications whose analytics this account can see.
 *
 * A connected business is one application even though its analytics live on a
 * hidden anchor project; an Atai-built project is another. The anchor is never
 * listed twice, and a business whose anchor cannot be found is skipped rather
 * than guessed at.
 *
 * This is the one resolver for the page and the API, so the CSV, the live
 * endpoint and the rendered table always describe the same set.
 */
export async function listAnalyticsApplications(userId: string): Promise<AnalyticsApplicationList> {
  const [projects, businesses] = await Promise.all([
    store.listProjects(userId),
    listBusinessesForUser({ actor: userActor(userId) }).catch(() => []),
  ])

  const projectById = new Map(projects.map((project) => [project.id, project]))
  const applications: PortfolioApplication[] = []
  const used = new Set<string>()

  for (const business of businesses) {
    const anchor =
      projects.find((project) => project.businessId === business.id) ??
      (business.legacyProjectId ? projectById.get(business.legacyProjectId) : undefined)
    if (!anchor || used.has(anchor.id)) continue
    used.add(anchor.id)
    applications.push({
      projectId: anchor.id,
      name: business.name,
      kind: "business",
      href: `/business/${business.id}/analytics`,
      keysHref: `/business/${business.id}/onboarding`,
    })
  }

  for (const project of projects) {
    if (used.has(project.id)) continue
    applications.push({
      projectId: project.id,
      name: project.name,
      kind: "project",
      href: `/project/${project.id}/market`,
      keysHref: `/project/${project.id}/runtime/keys`,
    })
  }

  const capped = applications.slice(0, MAX_ANALYTICS_APPLICATIONS)
  return {
    applications: capped,
    projectIds: capped.map((application) => application.projectId),
    total: applications.length,
    truncated: applications.length > capped.length,
  }
}
