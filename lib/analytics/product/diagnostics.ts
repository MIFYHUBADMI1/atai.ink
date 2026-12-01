import type { ProductSummary } from "./summary"

export type CollectorCheckStatus = "ok" | "missing" | "optional"

export interface CollectorCheck {
  key: "page_views" | "route_changes" | "clicks" | "page_leave" | "scroll" | "conversions"
  label: string
  status: CollectorCheckStatus
  detail: string
}

/**
 * What the collector has and has not reported yet.
 *
 * A single page view is a working snippet, not a complete instrument. These
 * checks separate "nothing is installed" from "the snippet is installed but
 * only on one page / only recording one kind of event", so the founder gets a
 * next step instead of a wall of empty cards.
 */
export function collectorChecks(summary: ProductSummary): CollectorCheck[] {
  const countEvent = (name: string) => summary.eventCounts.find((event) => event.name === name)?.count ?? 0
  const hasEvent = (name: string) => countEvent(name) > 0
  const hasLeave = hasEvent("page_leave") || summary.medianSessionMs !== undefined
  const hasScroll = summary.scroll.samples > 0 || hasEvent("scroll_depth")
  const hasRouteChange = summary.topPages.length > 1 || summary.pageViews > summary.sessions
  const clickCount = Math.max(
    summary.topClicks.reduce((total, click) => total + click.count, 0),
    countEvent("click") + countEvent("dead_click"),
  )

  return [
    {
      key: "page_views",
      label: "Page views",
      status: summary.pageViews > 0 ? "ok" : "missing",
      detail:
        summary.pageViews > 0
          ? `${summary.pageViews} view${summary.pageViews === 1 ? "" : "s"} across ${summary.topPages.length} page${summary.topPages.length === 1 ? "" : "s"}.`
          : "No page view has reached Atai. Check the key and that the snippet is in the page.",
    },
    {
      key: "route_changes",
      label: "More than one page",
      status: hasRouteChange ? "ok" : "missing",
      detail: hasRouteChange
        ? "Route changes are being recorded."
        : "Only one page has reported. Put the snippet in a shared layout so every page loads it, or call window.ataiAnalytics.pageview() after a custom route change.",
    },
    {
      key: "clicks",
      label: "Clicks",
      status: clickCount > 0 ? "ok" : "missing",
      detail:
        clickCount > 0
          ? summary.topClicks.length > 0
            ? `${clickCount} click${clickCount === 1 ? "" : "s"} recorded.`
            : "Clicks are arriving, but none has hit a labelled link or button yet."
          : "No click has arrived. Click a link or button on the site, then reload this page.",
    },
    {
      key: "page_leave",
      label: "Time on page",
      status: hasLeave ? "ok" : "missing",
      detail: hasLeave
        ? "Page-leave time is being recorded."
        : "No time on page yet. It arrives when a visitor hides the tab or navigates away.",
    },
    {
      key: "scroll",
      label: "Scroll depth",
      status: hasScroll ? "ok" : "missing",
      detail: hasScroll
        ? `${summary.scroll.samples} scroll sample${summary.scroll.samples === 1 ? "" : "s"} recorded.`
        : "No scroll yet. Scroll the site past 25%, then reload this page.",
    },
    {
      key: "conversions",
      label: "Conversions",
      status: summary.conversions.length > 0 ? "ok" : "optional",
      detail:
        summary.conversions.length > 0
          ? `${summary.conversions.reduce((total, conversion) => total + conversion.count, 0)} conversions recorded.`
          : "Optional: send signup, purchase or booking with kind: \"conversion\" when it happens.",
    },
  ]
}

/** Core signals that should arrive from an ordinary visit. Conversions are optional. */
export function missingCollectorSignals(summary: ProductSummary): CollectorCheck[] {
  return collectorChecks(summary).filter((check) => check.status === "missing")
}
