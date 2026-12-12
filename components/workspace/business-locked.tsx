import Link from "next/link"
import { Lock, PlugZap } from "lucide-react"

import { AppHeader } from "@/components/app-header"
import { LockedFeaturePage } from "@/components/billing/locked-feature"

/**
 * Requirement covers, not plan covers.
 *
 * These pages are reachable but have nothing honest to show: the founder has
 * not built an application yet, or the business is connected and has no
 * Atai-built app behind it. They use the same concealment language as a plan
 * gate — a sealed, abstract preview, what the area is for, and the one real
 * next step — so a locked page never leaks its layout or data and never looks
 * like a broken screen on a phone.
 */

function LockedShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-svh bg-background text-foreground">
      <AppHeader />
      <div className="px-4 py-8 sm:px-6 sm:py-12">{children}</div>
    </main>
  )
}

function BackLink({ href }: { href: string }) {
  return (
    <Link href={href} className="inline-flex w-fit text-sm font-medium text-primary hover:underline">
      ← Dashboard
    </Link>
  )
}

export function BusinessLockedPage({
  section,
  primaryHref = "/new",
  primaryLabel = "Build an application",
  backHref = "/dashboard",
}: {
  section: string
  primaryHref?: string
  primaryLabel?: string
  backHref?: string
}) {
  return (
    <LockedShell>
      <LockedFeaturePage
        feature={section}
        requiredPlan="Built application"
        title={`${section} unlocks when you have a built application.`}
        description="This area works with a real business — its code, hosting, data and growth. It stays locked until one of your businesses has finished building or is live. Build one, and this section opens automatically."
        unlocks={[
          "A real application Atai builds for you",
          "Its code, hosting and data in one place",
          "Growth, analytics and finance tied to it",
          "Every plan feature stays available here",
        ]}
        plans={[]}
        icon={Lock}
        primaryHref={primaryHref}
        primaryLabel={primaryLabel}
        secondaryHref="/projects"
        secondaryLabel="View my businesses"
        note={<BackLink href={backHref} />}
        footnote="Nothing on this page is loaded until you have a built application."
      />
    </LockedShell>
  )
}

/**
 * Project-scoped variant: the founder owns the business but it has not been
 * built yet, so the primary step is to go open that business and build it.
 */
export function BusinessLockedForProject({
  section,
  projectId,
}: {
  section: string
  projectId: string
}) {
  return (
    <BusinessLockedPage
      section={section}
      primaryHref={`/project/${projectId}`}
      primaryLabel="Continue building"
    />
  )
}

/**
 * A connected business has no Atai-built application behind it, so sections
 * that inspect or deploy that application (source, editor, database,
 * environment, hosting) have nothing to show. Saying so is the honest answer;
 * rendering an empty build screen would imply an app that does not exist here.
 */
export function ConnectedBusinessNoBuildPage({
  section,
  projectId,
}: {
  section: string
  projectId: string
}) {
  return (
    <LockedShell>
      <LockedFeaturePage
        feature={section}
        requiredPlan="An Atai-built app"
        title={`${section} belongs to an application Atai builds.`}
        description="This business is connected: its application keeps running where it already is, and Atai does not build, host or edit it. Your co-founder advice, market work and integration surface are open — the build-side screens are not, because there is no Atai-built app behind them."
        unlocks={[
          "Co-founder advice for this business",
          "Market, growth and integration work",
          "Runtime keys and analytics",
          "Your connected app keeps running where it is",
        ]}
        plans={[]}
        icon={PlugZap}
        primaryHref={`/project/${projectId}/business`}
        primaryLabel="Open the business"
        secondaryHref={`/project/${projectId}/runtime`}
        secondaryLabel="Runtime keys & usage"
        note={<BackLink href="/dashboard" />}
        footnote="Nothing on this page is loaded for a connected business — there is no Atai-built app behind it."
      />
    </LockedShell>
  )
}
