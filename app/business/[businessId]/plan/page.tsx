import Link from "next/link"
import { Gauge, Globe2, SearchCheck } from "lucide-react"

import { NotConnected } from "@/components/connected-business/not-connected"
import { Chip, EmptyPanel, PageHero, SectionCard } from "@/components/connected-business/page-ui"
import { PlanChat } from "@/components/connected-business/plan-chat"
import { PlanThreadPicker } from "@/components/connected-business/plan-thread-picker"
import { buttonVariants } from "@/components/ui/button"
import { formatTimestamp } from "@/lib/client/format"
import {
  findBusinessConversation,
  getBusinessConversation,
  listBusinessConversations,
  startBusinessConversation,
} from "@/lib/connected-business/cofounder"
import { businessPageContext } from "@/lib/connected-business/page-context"
import { businessPriorities } from "@/lib/connected-business/growth"
import { resolveCofounderModel } from "@/lib/cofounder/model"
import type { CofounderConversationSummary } from "@/lib/cofounder/workspace-types"
import { getLatestSeoAudit } from "@/lib/marketing/seo/service"

export const dynamic = "force-dynamic"

/**
 * The growth plan.
 *
 * The founder plans with the co-founder, and the plan is grounded in the same
 * assessment the Overview shows — not in a build plan, which does not exist for
 * a business Atai does not build.
 */
export default async function BusinessPlanPage({
  params,
  searchParams,
}: {
  params: Promise<{ businessId: string }>
  searchParams: Promise<{ thread?: string | string[]; new?: string | string[] }>
}) {
  const { businessId } = await params
  const query = await searchParams
  const threadParam = Array.isArray(query.thread) ? query.thread[0] : query.thread
  const newParam = Array.isArray(query.new) ? query.new[0] : query.new

  const { user, business, project } = await businessPageContext(businessId, "growth.read")

  if (!project) return <NotConnected businessId={business.id} what="a plan" />

  const [threads, engine, seoAudit] = await Promise.all([
    listBusinessConversations(user.id, project.id),
    resolveCofounderModel(user.id),
    getLatestSeoAudit(project.id),
  ])

  const conversation =
    newParam === "1"
      ? await startBusinessConversation(user.id, project.id)
      : threadParam
        ? (await getBusinessConversation(user.id, project.id, threadParam)) ??
          (await findBusinessConversation(user.id, project.id))
        : await findBusinessConversation(user.id, project.id)

  const priorities = businessPriorities({ project, businessId: business.id })
  const first = priorities[0]
  const assessment = project.intake?.assessment?.result ?? null
  const assessmentAt =
    project.intake?.assessment?.generatedAt ?? assessment?.generatedAt ?? null
  const hasReading = Boolean(project.intake?.website?.reading)
  const pages =
    assessment?.evidence?.pagesCrawled ?? project.intake?.website?.reading?.pagesRead ?? 0
  const issueCount = seoAudit
    ? (seoAudit.analysis?.issues.length ??
      seoAudit.findings?.filter((finding) => finding.status === "fail").length ??
      0)
    : 0

  const isFresh = conversation ? conversation.messages.length === 0 : false
  const currentId = conversation && !isFresh ? conversation.id : null
  const threadOptions: Array<Pick<CofounderConversationSummary, "id" | "title" | "updatedAt">> =
    conversation && !isFresh && !threads.some((thread) => thread.id === conversation.id)
      ? [
          {
            id: conversation.id,
            title: conversation.title?.trim() || "Current plan",
            updatedAt: conversation.updatedAt,
          },
          ...threads,
        ]
      : threads

  const planHref = `/business/${business.id}/plan`
  const settingsHref = `/settings/ai?next=${encodeURIComponent(planHref)}`
  const seoHref = `/business/${business.id}/seo-conversion-audit`
  const readingHref = `/business/${business.id}/connection`
  const readsHref = `/business/${business.id}/reads`

  return (
    <div className="flex flex-col gap-6">
      <PageHero
        eyebrow="Plan"
        title={business.name}
        description="Plan the next move with your co-founder. It reads the site you connected and the assessment built from it, and it can propose marketing, content, campaigns and growth tasks — never a build, a deploy or a change to your code."
        meta={
          <Chip tone="primary">
            Marketing &amp; growth only — never builds, deploys, or changes code
          </Chip>
        }
        actions={
          <PlanThreadPicker
            businessId={business.id}
            threads={threadOptions}
            currentId={currentId}
          />
        }
      />

      <section className="flex flex-wrap items-center gap-2 rounded-2xl border border-border/80 bg-card px-4 py-3 text-xs">
        <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
          Co-founder sees
        </span>
        {seoAudit?.status === "failed" ? (
          <Chip tone="warning">Last SEO audit failed</Chip>
        ) : seoAudit ? (
          <Chip tone={issueCount > 0 ? "warning" : "success"}>
            Latest SEO audit · {issueCount} {issueCount === 1 ? "issue" : "issues"}
          </Chip>
        ) : (
          <Chip tone="muted">No SEO audit yet</Chip>
        )}
        {assessment ? (
          <Chip tone="success">
            Site assessment ·{" "}
            {assessmentAt
              ? formatTimestamp(assessmentAt, { dateStyle: "medium" })
              : "date not recorded"}
            {pages > 0 ? ` · ${pages} ${pages === 1 ? "page" : "pages"}` : ""}
          </Chip>
        ) : (
          <Chip tone="warning">No site assessment yet</Chip>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-4">
          {!assessment ? (
            <EmptyPanel
              icon={Globe2}
              headingLevel="h2"
              title={
                hasReading
                  ? "Atai read your site, but the assessment isn't ready"
                  : "Atai hasn't read your site yet"
              }
              description={
                hasReading
                  ? "Open the read to see what was captured, or run the assessment again. Planning is grounded once the assessment exists."
                  : "Once it has, this page will show what to fix first — and your co-founder will plan from that read instead of guessing."
              }
              action={
                <Link
                  href={hasReading ? readsHref : readingHref}
                  className={buttonVariants({ size: "sm" })}
                >
                  <SearchCheck className="mr-2 size-4" aria-hidden />
                  {hasReading ? "Open the site read" : "Read my site"}
                </Link>
              }
            />
          ) : null}

          <PlanChat
            key={conversation?.id ?? "new"}
            businessId={business.id}
            initialConversationId={conversation?.id ?? null}
            initialMessages={conversation?.messages ?? []}
            priorities={priorities}
            engineName={engine.tier.name}
            creditsPerMessage={engine.tier.creditsPerMessage}
            settingsHref={settingsHref}
            allPrioritiesHref={seoHref}
          />
        </div>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-24 lg:self-start">
          <SectionCard
            icon={Gauge}
            title="Current plan state"
            description="What the co-founder is planning from."
          >
            <div className="flex flex-col gap-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-foreground">Assessment</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {assessment
                      ? assessmentAt
                        ? `Ready · ${formatTimestamp(assessmentAt, { dateStyle: "medium" })}`
                        : "Ready"
                      : "Not read yet"}
                  </p>
                </div>
                <Link
                  href={readingHref}
                  className="shrink-0 text-xs font-medium text-primary underline-offset-4 hover:underline"
                >
                  {assessment ? "Read again" : "Read my site"}
                </Link>
              </div>

              <div className="border-t border-border/60 pt-3">
                <p className="text-xs font-medium text-foreground">SEO audit</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {seoAudit
                    ? seoAudit.status === "completed"
                      ? `Complete · ${issueCount} ${issueCount === 1 ? "issue" : "issues"}`
                      : "Failed — try again"
                    : "Not run"}
                </p>
                <Link
                  href={seoHref}
                  className="mt-1 inline-block text-xs font-medium text-primary underline-offset-4 hover:underline"
                >
                  {seoAudit
                    ? seoAudit.status === "completed"
                      ? "Open SEO & conversion"
                      : "Try the audit again"
                    : "Run the SEO audit"}
                </Link>
              </div>

              <div className="border-t border-border/60 pt-3">
                <p className="text-xs font-medium text-foreground">Suggested next step</p>
                <p className="mt-0.5 break-words text-xs text-muted-foreground">
                  {first?.title ?? "Run the SEO audit to get your first priorities."}
                </p>
                <Link
                  href={seoHref}
                  className="mt-1 inline-block text-xs font-medium text-primary underline-offset-4 hover:underline"
                >
                  Go to SEO &amp; conversion
                </Link>
              </div>
            </div>
          </SectionCard>
        </aside>
      </div>
    </div>
  )
}
