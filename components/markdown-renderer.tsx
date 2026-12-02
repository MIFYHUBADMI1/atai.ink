"use client"

import { isValidElement, useMemo, type ReactNode } from "react"
import Markdown from "react-markdown"
import remarkGfm from "remark-gfm"
import type { Components } from "react-markdown"

import { normalizeMarkdown } from "@/lib/client/speech-text"
import { cn } from "@/lib/utils"

const STATUS_ICONS: Array<{ pattern: RegExp; tone: "success" | "danger" | "warning"; label: string }> = [
  { pattern: /^✅\s*/, tone: "success", label: "Pass" },
  { pattern: /^❌\s*/, tone: "danger", label: "Fail" },
  { pattern: /^⚠️?\s*/, tone: "warning", label: "Check" },
]

/**
 * Models write status as an emoji in a table cell. A coloured badge reads at a
 * glance and keeps the document from looking like a chat message.
 */
function withStatusBadge(children: ReactNode): ReactNode {
  const first = Array.isArray(children) ? children[0] : children
  if (typeof first !== "string") return children
  const trimmed = first.replace(/^\s+/, "")
  const match = STATUS_ICONS.find((item) => item.pattern.test(trimmed))
  if (!match) return children
  const rest = trimmed.replace(match.pattern, "")
  const tail = Array.isArray(children) ? children.slice(1) : []
  return (
    <>
      <span
        className={cn(
          "mr-1.5 inline-flex items-center rounded-full px-1.5 py-0.5 align-middle text-[9px] font-semibold uppercase tracking-[0.08em]",
          match.tone === "success" && "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
          match.tone === "danger" && "bg-rose-500/10 text-rose-700 dark:text-rose-300",
          match.tone === "warning" && "bg-amber-500/10 text-amber-700 dark:text-amber-300",
        )}
      >
        {match.label}
      </span>
      {rest}
      {tail}
    </>
  )
}

function isStatusCell(children: ReactNode): boolean {
  const first = Array.isArray(children) ? children[0] : children
  if (typeof first === "string") return STATUS_ICONS.some((item) => item.pattern.test(first.replace(/^\s+/, "")))
  if (isValidElement<{ children?: ReactNode }>(first)) return isStatusCell(first.props.children)
  return false
}

function componentsFor(variant: "chat" | "document"): Components {
  const document = variant === "document"
  const heading = document ? "text-base" : "text-[15px]"
  return {
    h1: ({ children }) => (
      <h2 className={cn("mt-5 mb-2 border-b border-border pb-1.5 font-semibold tracking-tight first:mt-0", heading, "text-[17px]")}>
        {children}
      </h2>
    ),
    h2: ({ children }) => (
      <h2 className="mt-5 mb-2 border-b border-border pb-1.5 text-[15px] font-semibold tracking-tight first:mt-0">
        {children}
      </h2>
    ),
    h3: ({ children }) => (
      <h3
        className={cn(
          "mt-4 mb-1.5 font-semibold first:mt-0",
          document ? "text-sm tracking-tight" : "text-[11px] uppercase tracking-[0.14em] text-primary",
        )}
      >
        {children}
      </h3>
    ),
    h4: ({ children }) => <h4 className="mt-3 mb-1 text-[13px] font-semibold first:mt-0">{children}</h4>,
    p: ({ children }) => (
      <p className={cn("my-2 leading-6 first:mt-0 last:mb-0", document ? "text-[13.5px] text-foreground/90" : "text-sm text-foreground/90")}>
        {children}
      </p>
    ),
    strong: ({ children }) => <strong className="font-semibold text-foreground">{children}</strong>,
    em: ({ children }) => <em className="italic text-foreground/85">{children}</em>,
    ul: ({ children }) => (
      <ul className="my-2 list-disc space-y-1.5 pl-4 text-[13.5px] leading-6 marker:text-primary first:mt-0 last:mb-0">
        {children}
      </ul>
    ),
    ol: ({ children }) => (
      <ol className="my-2 list-decimal space-y-1.5 pl-5 text-[13.5px] leading-6 marker:font-medium marker:text-primary first:mt-0 last:mb-0">
        {children}
      </ol>
    ),
    li: ({ children }) => <li className="pl-0.5">{children}</li>,
    a: ({ href, children }) => (
      <a href={href} className="font-medium text-primary underline-offset-2 hover:underline" target="_blank" rel="noreferrer">
        {children}
      </a>
    ),
    blockquote: ({ children }) => (
      <blockquote className="my-3 rounded-r-lg border-l-2 border-primary/50 bg-primary/5 px-3 py-2 text-[13px] leading-6 text-foreground/90 first:mt-0 last:mb-0">
        {children}
      </blockquote>
    ),
    hr: () => <hr className="my-4 border-border" />,
    code: ({ children, className }) =>
      className ? (
        <code className={className}>{children}</code>
      ) : (
        <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-primary">{children}</code>
      ),
    pre: ({ children }) => (
      <pre className="my-3 overflow-x-auto rounded-lg border border-border bg-muted/40 p-3 text-[12px] leading-5">{children}</pre>
    ),
    table: ({ children }) => (
      <div className="my-3 w-full overflow-x-auto rounded-lg border border-border first:mt-0 last:mb-0">
        <table className="w-full min-w-[30rem] border-collapse text-left text-[13px]">{children}</table>
      </div>
    ),
    thead: ({ children }) => <thead className="bg-muted/60">{children}</thead>,
    tbody: ({ children }) => <tbody className="divide-y divide-border">{children}</tbody>,
    tr: ({ children }) => <tr className="align-top transition-colors even:bg-muted/20 hover:bg-muted/30">{children}</tr>,
    th: ({ children }) => (
      <th className="whitespace-nowrap px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
        {children}
      </th>
    ),
    td: ({ children }) => (
      <td
        className={cn(
          "px-3 py-2.5 text-[13px] leading-6 text-foreground/90",
          isStatusCell(children) && "whitespace-nowrap",
        )}
      >
        {withStatusBadge(children)}
      </td>
    ),
  }
}

export function MarkdownRenderer({
  children,
  variant = "chat",
  className,
}: {
  children: string
  variant?: "chat" | "document"
  className?: string
}) {
  // Models emit `##Title` and `### Plan ###`; normalizing keeps headings as
  // headings instead of leaking hash marks into the document.
  const markdown = useMemo(() => normalizeMarkdown(children), [children])
  const components = useMemo(() => componentsFor(variant), [variant])
  // A 6,000-token file is expensive to parse; a copy spinner or a scroll must
  // not re-parse it. The element only changes when the text does.
  const body = useMemo(
    () => (
      <Markdown remarkPlugins={[remarkGfm]} components={components}>
        {markdown}
      </Markdown>
    ),
    [markdown, components],
  )
  return <div className={cn("min-w-0 break-words", className)}>{body}</div>
}
