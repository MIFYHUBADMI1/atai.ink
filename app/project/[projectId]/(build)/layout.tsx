import { notFound, redirect } from "next/navigation"

import { getCurrentUser } from "@/lib/auth/session"
import { store } from "@/lib/store/store"
import { workspaceModeOf } from "@/lib/connected-business/surface"

/**
 * Build-only screens. The bridge at `/project/<id>/business` stays outside this
 * group so a connected project with no business row yet can create one; every
 * other project page redirects into the operate workspace.
 */
export default async function BuildWorkspaceLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ projectId: string }>
}) {
  const { projectId } = await params
  const user = await getCurrentUser()
  if (!user) redirect(`/login?next=${encodeURIComponent(`/project/${projectId}`)}`)

  const project = await store.getProject(projectId)
  if (!project || project.userId !== user.id) notFound()

  if (workspaceModeOf(project) === "operate") {
    redirect(project.businessId ? `/business/${project.businessId}` : `/project/${projectId}/business`)
  }

  return children
}
