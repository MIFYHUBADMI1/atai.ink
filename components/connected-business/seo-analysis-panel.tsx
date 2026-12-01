import { ArrowRight, CircleAlert, ListChecks, ShieldAlert, Target, TriangleAlert } from "lucide-react"

import { Chip } from "@/components/connected-business/page-ui"
import type { SeoAnalysisReport, SeoAnalysisSeverity } from "@/lib/types/db"

const SEVERITY_TONE: Record<SeoAnalysisSeverity, "danger" | "warning" | "muted"> = {
  critical: "danger",
  high: "danger",
  medium: "warning",
  low: "muted",
}

/**
 * The strict assessment the founder lands on in Understand. It exists to name
 * problems, risks and the next action — never to reassure with a perfect score.
 */
export function SeoAnalysisPanel({
  analysis,
  score,
  pagesCrawled,
}: {
  analysis: SeoAnalysisReport
  score: number | null
  pagesCrawled: number
}) {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">Strict SEO assessment</p>
          <h3 className="mt-1 text-lg font-semibold tracking-tight">{analysis.headline}</h3>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">{analysis.verdict}</p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Chip tone={score === null ? "muted" : score < 50 ? "danger" : score < 80 ? "warning" : "success"}>
            {score === null ? "Score not available" : `${score}/100`}
          </Chip>
          <Chip tone={pagesCrawled < 5 ? "danger" : "muted"}>
            {pagesCrawled} page{pagesCrawled === 1 ? "" : "s"} crawled
          </Chip>
        </div>
      </div>

      <p className="rounded-xl border border-border/70 bg-muted/20 p-3 text-xs leading-5 text-muted-foreground">
        {analysis.scoreExplanation}
      </p>

      <section className="rounded-xl border border-red-500/30 bg-red-500/5 p-4">
        <div className="flex items-center gap-2">
          <TriangleAlert className="size-4 shrink-0 text-red-600 dark:text-red-400" aria-hidden />
          <h4 className="text-sm font-semibold">Most critical finding</h4>
        </div>
        <p className="mt-2 text-sm font-medium">{analysis.mostCriticalFinding.title}</p>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">{analysis.mostCriticalFinding.whyItMatters}</p>
        <p className="mt-2 text-xs leading-5 text-muted-foreground">
          <span className="font-medium text-foreground">Evidence: </span>
          {analysis.mostCriticalFinding.evidence}
        </p>
        <p className="mt-2 flex items-start gap-2 text-sm leading-6">
          <ArrowRight className="mt-1 size-3.5 shrink-0 text-primary" aria-hidden />
          <span>{analysis.mostCriticalFinding.action}</span>
        </p>
      </section>

      <section className="border-t border-border/70 pt-4">
        <div className="flex items-center gap-2">
          <CircleAlert className="size-4 text-amber-600 dark:text-amber-400" aria-hidden />
          <h4 className="text-sm font-semibold">Issues found</h4>
        </div>
        <ul className="mt-3 flex flex-col gap-3">
          {analysis.issues.map((issue, index) => (
            <li key={`${issue.title}-${index}`} className="rounded-xl border border-border/70 p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="min-w-0 break-words text-sm font-medium">{issue.title}</p>
                <Chip tone={SEVERITY_TONE[issue.severity]}>{issue.severity}</Chip>
              </div>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                <span className="font-medium text-foreground">Evidence: </span>
                {issue.evidence}
              </p>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">{issue.whyItMatters}</p>
              <p className="mt-2 flex items-start gap-2 text-sm leading-6">
                <ArrowRight className="mt-1 size-3.5 shrink-0 text-primary" aria-hidden />
                <span>{issue.action}</span>
              </p>
              {issue.pages?.length ? (
                <p className="mt-2 break-all font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                  {issue.pages.join(" · ")}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      {analysis.risks.length ? (
        <section className="border-t border-border/70 pt-4">
          <div className="flex items-center gap-2">
            <ShieldAlert className="size-4 text-amber-600 dark:text-amber-400" aria-hidden />
            <h4 className="text-sm font-semibold">Risks if nothing changes</h4>
          </div>
          <ul className="mt-2 flex list-disc flex-col gap-1 pl-5 text-sm leading-6 text-muted-foreground">
            {analysis.risks.map((risk) => (
              <li key={risk}>{risk}</li>
            ))}
          </ul>
        </section>
      ) : null}

      {analysis.whereToWork.length ? (
        <section className="border-t border-border/70 pt-4">
          <div className="flex items-center gap-2">
            <Target className="size-4 text-primary" aria-hidden />
            <h4 className="text-sm font-semibold">Where to work first</h4>
          </div>
          <ul className="mt-3 flex flex-col gap-3">
            {analysis.whereToWork.map((item) => (
              <li key={item.area} className="border-l-2 border-primary/40 pl-3">
                <p className="text-sm font-medium">{item.area}</p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">{item.why}</p>
                <p className="mt-1 text-sm leading-6">{item.action}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {analysis.nextSteps.length ? (
        <section className="border-t border-border/70 pt-4">
          <div className="flex items-center gap-2">
            <ListChecks className="size-4 text-primary" aria-hidden />
            <h4 className="text-sm font-semibold">What to do next</h4>
          </div>
          <ol className="mt-2 flex list-decimal flex-col gap-1 pl-5 text-sm leading-6">
            {analysis.nextSteps.map((step) => (
              <li key={step} className="break-words">
                {step}
              </li>
            ))}
          </ol>
        </section>
      ) : null}
    </div>
  )
}
