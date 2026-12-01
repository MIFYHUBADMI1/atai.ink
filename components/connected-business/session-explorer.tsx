"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Clock,
  Copy,
  CornerDownRight,
  FileText,
  Globe2,
  LogOut,
  MousePointerClick,
  ScrollText,
  Sparkles,
} from "lucide-react"
import { toast } from "sonner"

import { Chip, type ChipTone } from "@/components/connected-business/page-ui"
import type { ProductTimelineSession } from "@/lib/analytics/product/insights"
import { cn } from "@/lib/utils"

import {
  buildTimelineItems,
  filterTimelineItems,
  formatElapsed,
  formatEventClock,
  formatSessionDuration,
  formatSessionMoment,
  sessionActivityStrip,
  sessionAvatarTone,
  sessionBreadcrumb,
  sessionInitials,
  sessionPageTrail,
  shortSessionId,
  timelineFilterCounts,
  TIMELINE_FILTERS,
  type SessionAvatarTone,
  type TimelineEventKind,
  type TimelineFilterId,
  type TimelineItem,
} from "./session-timeline"

/**
 * Session Timeline Explorer.
 *
 * A master–detail view of the latest sessions: pick one on the left and replay
 * it on the right, event by event. The data arrives already ordered and scored
 * (`buildTimeline`); everything here is presentation — grouping, colour, and the
 * local filter that decides which kinds of event are shown.
 */

const AVATAR_TONE_CLASS: Record<SessionAvatarTone, string> = {
  sky: "bg-sky-500/10 text-sky-700 ring-sky-500/25 dark:text-sky-300",
  violet: "bg-violet-500/10 text-violet-700 ring-violet-500/25 dark:text-violet-300",
  emerald: "bg-emerald-500/10 text-emerald-700 ring-emerald-500/25 dark:text-emerald-300",
  amber: "bg-amber-500/10 text-amber-700 ring-amber-500/25 dark:text-amber-300",
  rose: "bg-rose-500/10 text-rose-700 ring-rose-500/25 dark:text-rose-300",
  indigo: "bg-indigo-500/10 text-indigo-700 ring-indigo-500/25 dark:text-indigo-300",
  teal: "bg-teal-500/10 text-teal-700 ring-teal-500/25 dark:text-teal-300",
}

const ACTIVITY_DOT_TONE: Record<TimelineEventKind, string> = {
  page_view: "bg-sky-500",
  click: "bg-violet-500",
  scroll: "bg-emerald-500",
  leave: "bg-amber-500",
  custom: "bg-muted-foreground/40",
}

const TIMELINE_ICON_TONE: Record<TimelineItem["type"], string> = {
  page_view: "border-sky-500/30 bg-sky-500/10 text-sky-600 dark:text-sky-400",
  click: "border-violet-500/30 bg-violet-500/10 text-violet-600 dark:text-violet-300",
  scroll: "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  leave: "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400",
  custom: "border-border bg-muted text-muted-foreground",
}

function intentTone(score: number): ChipTone {
  if (score >= 45) return "success"
  if (score >= 20) return "warning"
  return "danger"
}

function money(minor: number, currency: string): string {
  return `${(minor / 100).toFixed(2)} ${currency}`
}

function SessionAvatar({ sessionId, size = "sm" }: { sessionId: string; size?: "sm" | "md" }) {
  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center rounded-full font-mono font-semibold ring-1",
        size === "md" ? "size-10 text-xs" : "size-8 text-[10px]",
        AVATAR_TONE_CLASS[sessionAvatarTone(sessionId)],
      )}
      aria-hidden
    >
      {sessionInitials(sessionId)}
    </span>
  )
}

function IntentBadge({ score }: { score: number }) {
  return <Chip tone={intentTone(score)}>Intent {score}</Chip>
}

function CopyIdButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false)

  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      toast.error("Could not copy — select the text and copy it manually.")
    }
  }

  return (
    <button
      type="button"
      onClick={copy}
      title={`Copy ${value}`}
      aria-label={`Copy full session ID ${value}`}
      className="pointer-events-auto grid size-6 place-items-center rounded-md text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {copied ? (
        <Check className="size-3 text-emerald-600 dark:text-emerald-400" aria-hidden />
      ) : (
        <Copy className="size-3" aria-hidden />
      )}
      <span role="status" className="sr-only">
        {copied ? "Session ID copied" : ""}
      </span>
    </button>
  )
}

function breadcrumbText(paths: string[], limit = 2): string {
  if (paths.length === 0) return "No page views"
  const { shown, extra } = sessionBreadcrumb(paths, limit)
  return `${shown.join(" → ")}${extra > 0 ? ` → +${extra} more` : ""}`
}

function SessionCard({
  session,
  selected,
  fresh,
  onSelect,
}: {
  session: ProductTimelineSession
  selected: boolean
  /** Arrived after this view mounted — the one honest "live" marker we can show. */
  fresh: boolean
  onSelect: (sessionId: string) => void
}) {
  const trail = sessionPageTrail(session.events)
  const activity = sessionActivityStrip(session.events)
  const duration = formatSessionDuration(session.endedAt - session.startedAt)
  const channel = session.channel ?? "direct"

  return (
    <li
      className={cn(
        "relative rounded-xl border transition-colors duration-150",
        selected
          ? "border-primary/50 bg-primary/[0.06]"
          : "border-border/70 bg-background/40 hover:border-border hover:bg-muted/30",
      )}
    >
      {selected ? (
        <span className="pointer-events-none absolute inset-y-2 left-0 z-20 w-0.5 rounded-r-full bg-primary" aria-hidden />
      ) : null}
      <button
        type="button"
        onClick={() => onSelect(session.sessionId)}
        aria-pressed={selected}
        aria-label={`Open session ${shortSessionId(session.sessionId)}, ${formatSessionMoment(session.startedAt)}`}
        title={session.sessionId}
        className="absolute inset-0 z-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
      <div className="pointer-events-none relative z-10 flex flex-col gap-2 p-3">
        <div className="flex items-start gap-2.5">
          <SessionAvatar sessionId={session.sessionId} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1">
              <span className="font-mono text-xs font-semibold">#{shortSessionId(session.sessionId)}</span>
              <CopyIdButton value={session.sessionId} />
              {fresh ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-[0.12em] text-emerald-700 dark:text-emerald-400">
                  <span className="relative flex size-1.5" aria-hidden>
                    <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-500/60" />
                    <span className="relative inline-flex size-1.5 rounded-full bg-emerald-500" />
                  </span>
                  New
                </span>
              ) : null}
            </div>
            <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
              {formatSessionMoment(session.startedAt)}
            </p>
          </div>
          <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10px] tabular-nums text-muted-foreground">
            {session.events.length} event{session.events.length === 1 ? "" : "s"}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Chip>
            <Globe2 className="size-3" aria-hidden />
            {channel}
          </Chip>
          <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[10px] tabular-nums text-muted-foreground">
            <Clock className="size-3" aria-hidden />
            {duration}
          </span>
          <IntentBadge score={session.intentScore} />
        </div>
        <p className="flex min-w-0 items-center gap-1 font-mono text-[10px] text-muted-foreground">
          <CornerDownRight className="size-3 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1 truncate">{breadcrumbText(trail)}</span>
          <span className="flex shrink-0 items-center gap-[3px]" aria-hidden>
            {activity.kinds.map((kind, index) => (
              <span key={`${kind}-${index}`} className={cn("size-1.5 rounded-full", ACTIVITY_DOT_TONE[kind])} />
            ))}
            {activity.hidden > 0 ? <span className="ml-0.5 text-[9px]">+{activity.hidden}</span> : null}
          </span>
        </p>
      </div>
    </li>
  )
}

function TimelineRow({
  item,
  startedAt,
  isFirst,
  isLast,
  showPath,
}: {
  item: TimelineItem
  startedAt: number
  isFirst: boolean
  isLast: boolean
  showPath: boolean
}) {
  const event = item.type === "click" ? item.events[0] : item.event
  const depth = Math.max(0, Math.min(100, Math.round(event.scrollDepth ?? 0)))
  const conversion = item.type === "custom" && item.event.kind === "conversion"
  const iconTone = conversion ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : TIMELINE_ICON_TONE[item.type]
  const Icon =
    item.type === "page_view"
      ? FileText
      : item.type === "click"
        ? MousePointerClick
        : item.type === "scroll"
          ? ScrollText
          : item.type === "leave"
            ? LogOut
            : Sparkles

  return (
    <li className="grid grid-cols-[54px_24px_minmax(0,1fr)] items-stretch gap-x-2">
      <div className="pt-2 text-right font-mono text-[10px] leading-4 tabular-nums">
        <div className="text-foreground/80">{formatEventClock(event.timestamp)}</div>
        <div className="text-muted-foreground">{formatElapsed(event.timestamp - startedAt)}</div>
      </div>

      <div className="relative flex justify-center">
        {!isFirst ? <span className="absolute left-1/2 top-0 h-[18px] w-px -translate-x-1/2 bg-border" aria-hidden /> : null}
        {!isLast ? <span className="absolute bottom-0 left-1/2 top-[18px] w-px -translate-x-1/2 bg-border" aria-hidden /> : null}
        <span
          className={cn(
            "relative z-10 mt-1.5 grid size-6 place-items-center rounded-full border bg-card",
            iconTone,
          )}
        >
          <Icon className="size-3" aria-hidden />
        </span>
      </div>

      <div className="min-w-0 pb-3 pt-1.5">
        {item.type === "page_view" ? (
          <div className="rounded-xl border border-sky-500/25 bg-sky-500/5 px-3 py-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-sky-700 dark:text-sky-400">
                Page view
              </span>
              {item.actions > 0 ? (
                <span className="rounded-full bg-sky-500/10 px-1.5 py-0.5 text-[9px] tabular-nums text-sky-700 dark:text-sky-400">
                  {item.actions} action{item.actions === 1 ? "" : "s"}
                </span>
              ) : null}
            </div>
            <p className="mt-1 break-all font-mono text-xs text-foreground">{item.path}</p>
          </div>
        ) : item.type === "click" ? (
          item.events.length > 1 ? (
            <details className="group rounded-xl border border-violet-500/30 bg-violet-500/5">
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 rounded-xl px-2.5 py-1.5 transition-colors duration-150 hover:bg-violet-500/5">
                <code
                  className="min-w-0 max-w-full truncate rounded-md bg-violet-500/10 px-1.5 py-0.5 font-mono text-[11px] text-violet-700 dark:text-violet-300"
                  title={item.label}
                >
                  {item.label}
                </code>
                {item.role ? <span className="font-mono text-[10px] text-muted-foreground">{item.role}</span> : null}
                {showPath && item.path ? (
                  <span className="min-w-0 truncate font-mono text-[10px] text-muted-foreground">{item.path}</span>
                ) : null}
                <span className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-full bg-violet-500/10 px-2 py-0.5 text-[10px] font-medium tabular-nums text-violet-700 dark:text-violet-300">
                  {item.events.length} clicks
                  <ChevronDown className="size-3 transition-transform duration-150 group-open:rotate-180" aria-hidden />
                </span>
              </summary>
              <ul className="flex flex-col gap-1 border-t border-violet-500/15 px-2.5 py-1.5">
                {item.events.map((click, index) => (
                  <li
                    key={`${click.timestamp}-${index}`}
                    className="flex items-center gap-2 font-mono text-[10px] text-muted-foreground"
                  >
                    <span className="text-foreground/80">{formatEventClock(click.timestamp)}</span>
                    <span>{formatElapsed(click.timestamp - startedAt)}</span>
                  </li>
                ))}
              </ul>
            </details>
          ) : (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-violet-500/30 bg-violet-500/5 px-2.5 py-1.5">
              <code
                className="min-w-0 max-w-full truncate rounded-md bg-violet-500/10 px-1.5 py-0.5 font-mono text-[11px] text-violet-700 dark:text-violet-300"
                title={item.label}
              >
                {item.label}
              </code>
              {item.role ? <span className="font-mono text-[10px] text-muted-foreground">{item.role}</span> : null}
              {showPath && item.path ? (
                <span className="min-w-0 truncate font-mono text-[10px] text-muted-foreground">{item.path}</span>
              ) : null}
            </div>
          )
        ) : item.type === "scroll" ? (
          <div className="inline-flex max-w-full flex-wrap items-center gap-2 rounded-full border border-emerald-500/25 bg-emerald-500/5 px-2.5 py-1">
            <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
              Scrolled to {depth}%
            </span>
            <span className="h-1 w-14 overflow-hidden rounded-full bg-emerald-500/20" aria-hidden>
              <span className="block h-full rounded-full bg-emerald-500" style={{ width: `${depth}%` }} />
            </span>
            {showPath && item.event.path ? (
              <span className="font-mono text-[10px] text-muted-foreground">{item.event.path}</span>
            ) : null}
          </div>
        ) : item.type === "leave" ? (
          <div className="inline-flex max-w-full flex-wrap items-center gap-2 rounded-lg border border-dashed border-amber-500/30 bg-amber-500/[0.04] px-2 py-1 text-[11px] text-amber-700 dark:text-amber-400">
            <LogOut className="size-3" aria-hidden />
            <span>Left the page</span>
            {item.event.path ? <span className="font-mono text-[10px] opacity-80">{item.event.path}</span> : null}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border/70 bg-muted/30 px-2.5 py-1.5">
            <span className="min-w-0 break-all font-mono text-[11px]">{item.event.name}</span>
            {showPath && item.event.path ? (
              <span className="font-mono text-[10px] text-muted-foreground">{item.event.path}</span>
            ) : null}
            {item.event.revenueMinor !== undefined && item.event.currency ? (
              <span className="ml-auto rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
                {money(item.event.revenueMinor, item.event.currency)}
              </span>
            ) : null}
          </div>
        )}
      </div>
    </li>
  )
}

function SessionDetail({
  session,
  sessionCount,
  onBack,
}: {
  session: ProductTimelineSession
  sessionCount: number
  onBack: () => void
}) {
  const [filter, setFilter] = useState<TimelineFilterId>("all")
  const [grouped, setGrouped] = useState(true)
  const items = useMemo(() => buildTimelineItems(session.events, { grouped }), [session.events, grouped])
  const counts = useMemo(() => timelineFilterCounts(items), [items])
  const visible = filterTimelineItems(items, filter)
  const trail = sessionPageTrail(session.events)
  const trailShown = trail.slice(0, 8)
  const trailExtra = trail.length - trailShown.length
  const activeFilter = TIMELINE_FILTERS.find((option) => option.id === filter)?.label ?? "events"
  const showPath = filter !== "all" || !grouped

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex w-fit items-center gap-1.5 rounded-lg px-1.5 py-1 text-[11px] font-medium text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden"
      >
        <ArrowLeft className="size-3.5" aria-hidden />
        All sessions
        <span className="rounded-full bg-muted px-1.5 text-[10px] tabular-nums">{sessionCount}</span>
      </button>

      <div className="rounded-xl border border-border/70 bg-background/40 p-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-2.5">
            <SessionAvatar sessionId={session.sessionId} size="md" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono text-sm font-semibold" title={session.sessionId}>
                  #{shortSessionId(session.sessionId)}
                </span>
                <CopyIdButton value={session.sessionId} />
                {session.visitorId ? (
                  <span className="font-mono text-[10px] text-muted-foreground">
                    visitor {shortSessionId(session.visitorId)}
                  </span>
                ) : null}
              </div>
              <p className="mt-1 text-[11px] text-muted-foreground">
                {formatSessionMoment(session.startedAt)} • {formatSessionDuration(session.endedAt - session.startedAt)} •{" "}
                {session.events.length} event{session.events.length === 1 ? "" : "s"}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Chip>
              <Globe2 className="size-3" aria-hidden />
              {session.channel ?? "direct"}
            </Chip>
            <IntentBadge score={session.intentScore} />
          </div>
        </div>

        {trail.length > 0 ? (
          <p className="mt-3 flex flex-wrap items-center gap-x-1.5 gap-y-1 border-t border-border/60 pt-2 font-mono text-[10px] text-muted-foreground">
            {trailShown.map((path, index) => (
              <span key={`${path}-${index}`} className="inline-flex min-w-0 items-center gap-1.5">
                {index > 0 ? <span aria-hidden>→</span> : null}
                <span className="break-all">{path}</span>
              </span>
            ))}
            {trailExtra > 0 ? <span className="text-foreground/60">+{trailExtra} more</span> : null}
          </p>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 bg-background/40 p-1.5">
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Filter events by type">
          {TIMELINE_FILTERS.map((option) => {
            const active = filter === option.id
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(option.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  active
                    ? "bg-card text-foreground shadow-sm ring-1 ring-border"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {option.label}
                <span
                  className={cn(
                    "rounded-full px-1 text-[9px] tabular-nums",
                    active ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground",
                  )}
                >
                  {counts[option.id]}
                </span>
              </button>
            )
          })}
        </div>
        <div className="flex items-center gap-0.5 rounded-lg bg-muted/60 p-0.5" role="group" aria-label="Event grouping">
          <button
            type="button"
            aria-pressed={grouped}
            onClick={() => setGrouped(true)}
            className={cn(
              "rounded-md px-2 py-1 text-[10px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              grouped ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            Grouped
          </button>
          <button
            type="button"
            aria-pressed={!grouped}
            onClick={() => setGrouped(false)}
            className={cn(
              "rounded-md px-2 py-1 text-[10px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              !grouped ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            Raw
          </button>
        </div>
      </div>

      {visible.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border/70 bg-muted/10 p-4 text-xs leading-5 text-muted-foreground">
          No {activeFilter.toLowerCase()} in this session.{" "}
          <button
            type="button"
            onClick={() => setFilter("all")}
            className="font-medium text-foreground underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Show all events
          </button>
        </p>
      ) : (
        <ol className="flex flex-col lg:max-h-[560px] lg:overflow-y-auto lg:pr-1">
          {visible.map((item, index) => (
            <TimelineRow
              key={item.key}
              item={item}
              startedAt={session.startedAt}
              isFirst={index === 0}
              isLast={index === visible.length - 1}
              showPath={showPath}
            />
          ))}
        </ol>
      )}
    </div>
  )
}

export function SessionExplorer({ sessions }: { sessions: ProductTimelineSession[] }) {
  const [selectedId, setSelectedId] = useState<string | null>(sessions[0]?.sessionId ?? null)
  const [freshIds, setFreshIds] = useState<string[]>([])
  const seenIds = useRef<Set<string> | null>(null)
  const selected =
    selectedId === null ? null : sessions.find((session) => session.sessionId === selectedId) ?? sessions[0] ?? null

  // The page re-reads every 15s. Mark only sessions that were not on screen
  // before, so the marker is a fact about the data, not decoration.
  useEffect(() => {
    const seen = seenIds.current
    if (seen === null) {
      seenIds.current = new Set(sessions.map((session) => session.sessionId))
      return
    }
    const arrived = sessions
      .filter((session) => !seen.has(session.sessionId))
      .map((session) => session.sessionId)
    for (const session of sessions) seen.add(session.sessionId)
    if (arrived.length === 0) return
    setFreshIds(arrived)
    const timer = setTimeout(() => setFreshIds([]), 8_000)
    return () => clearTimeout(timer)
  }, [sessions])

  function select(sessionId: string) {
    setSelectedId(sessionId)
    setFreshIds((ids) => ids.filter((id) => id !== sessionId))
  }

  if (sessions.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-border bg-background/40 p-4 text-sm leading-6 text-muted-foreground">
        <span className="font-medium text-foreground">No sessions yet.</span> A session appears after the snippet
        records the first page view.
      </p>
    )
  }

  return (
    <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
      <span role="status" aria-live="polite" className="sr-only">
        {freshIds.length > 0 ? `${freshIds.length} new session${freshIds.length === 1 ? "" : "s"} just arrived` : ""}
      </span>
      <div className={cn("min-w-0", selected && "hidden lg:block")}>
        <ul className="flex flex-col gap-2 lg:max-h-[620px] lg:overflow-y-auto lg:pr-1">
          {sessions.map((session) => (
            <SessionCard
              key={session.sessionId}
              session={session}
              selected={selected?.sessionId === session.sessionId}
              fresh={freshIds.includes(session.sessionId)}
              onSelect={select}
            />
          ))}
        </ul>
      </div>
      <div className={cn("min-w-0", !selected && "hidden lg:block")}>
        {selected ? (
          <SessionDetail
            key={selected.sessionId}
            session={selected}
            sessionCount={sessions.length}
            onBack={() => setSelectedId(null)}
          />
        ) : (
          <div className="grid h-full min-h-[240px] place-items-center rounded-xl border border-dashed border-border/70 bg-muted/10 p-6 text-center">
            <div>
              <p className="text-sm font-medium">Select a session</p>
              <p className="mt-1 text-xs text-muted-foreground">Its events open here, one page at a time.</p>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
