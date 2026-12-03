"use client"

import { ChevronDown, Paperclip } from "lucide-react"

import { formatTimestamp } from "@/lib/client/format"
import { contextSummary, type PromptScaffoldContext } from "@/lib/cofounder/prompt-scaffold"

/**
 * The evidence an automated prompt carried, shown as a quiet, expandable chip
 * above the founder's actual request. It deliberately never renders the raw
 * `<evidence>` JSON — a founder reading a chat does not need the payload the
 * model was given.
 */
export function PromptContextChip({ context }: { context: PromptScaffoldContext }) {
  return (
    <details className="group max-w-full rounded-xl border border-border/70 bg-muted/30 px-3 py-2 text-left">
      <summary className="flex cursor-pointer list-none items-center gap-2 text-[11px] text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
        <Paperclip className="size-3.5 shrink-0" aria-hidden />
        <span className="min-w-0 break-words">{contextSummary(context)}</span>
        <ChevronDown
          className="ml-auto size-3.5 shrink-0 transition-transform group-open:rotate-180"
          aria-hidden
        />
      </summary>
      <div className="mt-2 space-y-2 border-t border-border/60 pt-2 text-[11px] leading-5 text-muted-foreground">
        {context.title ? (
          <p className="break-words">
            <span className="font-medium text-foreground">File:</span> {context.title}
          </p>
        ) : null}
        {context.scope ? (
          <p className="break-words">
            <span className="font-medium text-foreground">Scope:</span> {context.scope}
          </p>
        ) : null}
        {context.sources.length > 0 ? (
          <ul className="space-y-1">
            {context.sources.map((source, index) => (
              <li key={`${source.label}-${index}`} className="break-words">
                <span className="font-medium text-foreground">{source.label}</span>
                {source.completeness ? ` · ${source.completeness}` : ""}
                {source.collectedAt
                  ? ` · ${formatTimestamp(source.collectedAt, { dateStyle: "medium" })}`
                  : ""}
                {source.windowDays ? ` · ${source.windowDays}-day window` : ""}
                {source.pagePath ? ` · ${source.pagePath}` : ""}
                {source.note ? ` — ${source.note}` : ""}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </details>
  )
}
