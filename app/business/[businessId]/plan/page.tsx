import Link from "next/link"
import { AlertCircle, ArrowUpRight, Sparkles } from "lucide-react"

import { NotConnected } from "@/components/connected-business/not-connected"
import { PlanChat } from "@/components/connected-business/plan-chat"
import { PlanThreadPicker } from "@/components/connected-business/plan-thread-picker"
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

function initialOf(name: string): string {
  const letter = name.trim().charAt(0)
  return letter ? letter.toUpperCase() : "B"
}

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

  // A transient read failure must not replace the whole planner with the error
  // boundary: the page can still render with no saved thread and a fresh one.
  const [threads, engine, seoAudit] = await Promise.all([
    listBusinessConversations(user.id, project.id).catch(() => []),
    resolveCofounderModel(user.id),
    getLatestSeoAudit(project.id).catch(() => null),
  ])

  let conversation: Awaited<ReturnType<typeof findBusinessConversation>> = null
  try {
    conversation =
      newParam === "1"
        ? await startBusinessConversation(user.id, project.id)
        : threadParam
          ? (await getBusinessConversation(user.id, project.id, threadParam)) ??
            (await findBusinessConversation(user.id, project.id))
          : await findBusinessConversation(user.id, project.id)
  } catch {
    conversation = null
  }

  const priorities = businessPriorities({ project, businessId: business.id })
  const assessment = project.intake?.assessment?.result ?? null
  const assessmentAt =
    project.intake?.assessment?.generatedAt ?? assessment?.generatedAt ?? null
  const hasReading = Boolean(project.intake?.website?.reading)
  const pages =
    assessment?.evidence?.pagesCrawled ?? project.intake?.website?.reading?.pagesRead ?? 0
  const analysisIssues = seoAudit?.analysis?.issues
  const findings = seoAudit?.findings
  const issueCount = Array.isArray(analysisIssues)
    ? analysisIssues.length
    : Array.isArray(findings)
      ? findings.filter((finding) => finding.status === "fail").length
      : 0

  const isFresh = conversation
    ? !Array.isArray(conversation.messages) || conversation.messages.length === 0
    : false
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

  const assessmentStatus = assessment
    ? `Ready${assessmentAt ? ` · ${formatTimestamp(assessmentAt, { dateStyle: "medium" })}` : ""}${pages > 0 ? ` · ${pages} ${pages === 1 ? "page" : "pages"}` : ""}`
    : "Not read yet"
  const seoState = seoAudit ? (seoAudit.status === "completed" ? "complete" : "failed") : "none"
  const seoStatus = seoAudit
    ? seoAudit.status === "completed"
      ? `${issueCount} ${issueCount === 1 ? "issue" : "issues"}`
      : "Failed — try again"
    : "Not run"
  const seoActionLabel = seoAudit
    ? seoAudit.status === "completed"
      ? "Open audit"
      : "Try again"
    : "Run audit"

  return (
    <div className="flex min-h-0 flex-col overflow-clip rounded-xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-950 lg:h-[calc(100dvh-8rem)] lg:overflow-hidden">
      <header className="flex shrink-0 flex-col gap-3 border-b border-slate-200/80 px-4 py-3 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex min-w-0 flex-wrap items-center gap-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-slate-900 text-xs font-semibold text-white dark:bg-slate-100 dark:text-slate-900">
              {initialOf(business.name)}
            </span>
            <h2 className="truncate text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              {business.name}
            </h2>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full border border-slate-200/80 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
            <Sparkles className="size-3 text-primary" aria-hidden />
            Marketing &amp; growth only
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <PlanThreadPicker
            businessId={business.id}
            threads={threadOptions}
            currentId={currentId}
          />
        </div>
      </header>

      {!assessment ? (
        <div className="flex shrink-0 flex-col gap-2 border-b border-amber-200/70 bg-amber-50/60 px-4 py-2.5 text-xs text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-200 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <p className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            <span>
              {hasReading
                ? "Atai read your site, but the assessment isn't ready. Open the read or run it again."
                : "Atai hasn't read your site yet. Once it has, the plan is grounded in what it found."}
            </span>
          </p>
          <Link
            href={hasReading ? readsHref : readingHref}
            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-amber-300/70 bg-white/70 px-2 py-1 text-[11px] font-medium text-amber-900 transition-colors hover:bg-white dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200 dark:hover:bg-amber-950"
          >
            {hasReading ? "Open the site read" : "Read my site"}
            <ArrowUpRight className="size-3" aria-hidden />
          </Link>
        </div>
      ) : null}

      <PlanChat
        key={conversation?.id ?? "new"}
        businessId={business.id}
        initialConversationId={conversation?.id ?? null}
        initialMessages={conversation?.messages ?? []}
        priorities={priorities}
        context={{
          assessmentStatus,
          assessmentActionLabel: assessment ? "Read again" : "Read my site",
          assessmentHref: readingHref,
          hasAssessment: Boolean(assessment),
          seoStatus,
          seoActionLabel,
          seoHref,
          seoState,
          seoIssueCount: issueCount,
        }}
        engineName={engine.tier.name}
        creditsPerMessage={engine.tier.creditsPerMessage}
        settingsHref={settingsHref}
        allPrioritiesHref={seoHref}
      />
    </div>
  )
}
