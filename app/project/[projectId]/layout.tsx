import { notFound, redirect } from "next/navigation"

import { getCurrentUser } from "@/lib/auth/session"
import { store } from "@/lib/store/store"
import { isPublicDemo } from "@/lib/demo/constants"

/**
 * Shared auth/ownership gate for the project workspace. The build-only group
 * closes its screens to a connected business; the bridge at
 * `/project/<id>/business` stays outside it so a connected project with no
 * business row yet can create one.
 */
export default async function ProjectWorkspaceLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ projectId: string }>
}) {
  const { projectId } = await params
  const user = await getCurrentUser()
  if (!user) redirect(`/login?next=${encodeURIComponent(`/project/${projectId}`)}`)
  if (isPublicDemo(user)) redirect(`/demo/unlock?next=${encodeURIComponent(`/project/${projectId}`)}`)
  if (!user.emailVerified) redirect(`/verify-email-required?next=${encodeURIComponent(`/project/${projectId}`)}`)

  const project = await store.getProject(projectId)
  if (!project || project.userId !== user.id) notFound()

  return children
}
