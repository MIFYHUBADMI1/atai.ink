import "server-only"

import { AppError } from "@/lib/errors"
import { checkProjectOwnership } from "@/lib/runtime/ownership"
import { store } from "@/lib/store/store"
import type { SocialScope } from "./scope"

export async function resolveProjectSocialScope(input: {
  projectId: string
  userId: string
}): Promise<SocialScope> {
  const ownership = await checkProjectOwnership(input.userId, input.projectId)
  if (!ownership.ok) throw new AppError("NOT_FOUND", "We couldn't find this project.", 404)

  const project = await store.getProject(input.projectId)
  if (!project || !project.userId) {
    throw new AppError("NOT_FOUND", "We couldn't find this project.", 404)
  }

  return {
    ownerType: "project",
    ownerId: project.id,
    planOwnerId: project.userId,
    creditUserId: input.userId,
    projectId: project.id,
    actorId: input.userId,
    returnPath: `/project/${project.id}/social`,
    projectName: project.name,
  }
}
