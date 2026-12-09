import Link from "next/link"
import { PenLine, Share2 } from "lucide-react"

import { DashboardShell } from "@/components/dashboard/dashboard-shell"
import { EmptyPanel } from "@/components/connected-business/page-ui"
import { SocialWorkspace } from "@/components/social/social-workspace"
import { getCurrentUser } from "@/lib/auth/session"
import { isBundleSocialConfigured } from "@/lib/social/config"
import { isSocialPublishingEnabledForUser } from "@/lib/connected-business/social/flags"
import { resolveProjectSocialScope } from "@/lib/social/project-scope"
import { socialWorkspaceSnapshot } from "@/lib/social/service"
import { requireOwnedProject } from "@/lib/workspace/require-owned-project"

export const dynamic = "force-dynamic"

export default async function ProjectSocialPage({
  params,
  searchParams,
}: {
  params: Promise<{ projectId: string }>
  searchParams: Promise<{ social?: string }>
}) {
  const { projectId } = await params
  const { social } = await searchParams
  const project = await requireOwnedProject(projectId, `/project/${projectId}/social`)
  const user = await getCurrentUser()
  if (!user) return null

  const scope = await resolveProjectSocialScope({ projectId: project.id, userId: user.id })
  const configured = isBundleSocialConfigured()
  const enabled = isSocialPublishingEnabledForUser(scope.planOwnerId)

  if (configured && enabled && social === "connected") {
    try {
      const { syncSocialAccounts } = await import("@/lib/social/service")
      await syncSocialAccounts(scope)
    } catch {
      // The workspace still renders the accounts we already stored.
    }
  }

  return (
    <DashboardShell title={project.name} projectId={project.id}>
      <div className="mx-auto w-full max-w-6xl px-6 pb-16">
        <div className="mb-6">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Grow</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">Social publishing</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
            Write once, confirm the accounts and time, and let Atai hand the post to bundle.social. Atai never stores a
            social password or OAuth token.
          </p>
          <Link
            href={`/project/${project.id}/studio?tab=create`}
            className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-primary underline-offset-4 hover:underline"
          >
            <PenLine className="size-3.5" /> Create content in Studio
          </Link>
        </div>

        {!configured ? (
          <EmptyPanel
            icon={Share2}
            title="Social publishing is not configured yet"
            description="The bundle.social API key is missing on this deployment. Ask support to finish the integration."
          />
        ) : !enabled ? (
          <EmptyPanel
            icon={Share2}
            title="Social publishing is not open for this account yet"
            description="This surface is being rolled out in stages. Ask support to add this account to the rollout."
          />
        ) : (
          <SocialWorkspace
            apiBase={`/api/projects/${project.id}/social`}
            surface="project"
            projectName={project.name}
            initialSnapshot={await socialWorkspaceSnapshot(scope)}
          />
        )}
      </div>
    </DashboardShell>
  )
}
