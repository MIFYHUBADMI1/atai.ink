import { DEMO_ANALYTICS_SCALE, isDemoProjectId } from "@/lib/demo/constants"

import type { ProductFunnel, ProductRetention } from "./insights"
import type { ProductPageDiagnostic } from "./page-diagnostics"
import { productSignals, type ProductSummary } from "./summary"

function count(value: number, factor: number): number {
  return Math.round(value * factor)
}

export function demoAnalyticsScaleForProject(projectId: string): number {
  return isDemoProjectId(projectId) ? DEMO_ANALYTICS_SCALE : 1
}

/**
 * The demo seeds a readable event sample and shows best-case totals. Scaling
 * at the read boundary keeps the distribution, percentages and medians intact
 * while every count describes the same imaginary month.
 */
export function scaleProductSummary(summary: ProductSummary, factor: number = DEMO_ANALYTICS_SCALE): ProductSummary {
  if (factor <= 1) return summary

  const scaled: ProductSummary = {
    ...summary,
    totalEvents: count(summary.totalEvents, factor),
    pageViews: count(summary.pageViews, factor),
    sessions: count(summary.sessions, factor),
    visitors: count(summary.visitors, factor),
    returningVisitors: count(summary.returningVisitors, factor),
    newVisitors: count(summary.newVisitors, factor),
    directSessions: count(summary.directSessions, factor),
    topPages: summary.topPages.map((page) => ({
      ...page,
      views: count(page.views, factor),
      visitors: count(page.visitors, factor),
      exits: count(page.exits, factor),
    })),
    entryPages: summary.entryPages.map((page) => ({ ...page, sessions: count(page.sessions, factor) })),
    exitPages: summary.exitPages.map((page) => ({ ...page, sessions: count(page.sessions, factor) })),
    topClicks: summary.topClicks.map((click) => ({ ...click, count: count(click.count, factor) })),
    daily: summary.daily.map((day) => ({
      ...day,
      pageViews: count(day.pageViews, factor),
      events: count(day.events, factor),
      sessions: count(day.sessions, factor),
      visitors: count(day.visitors, factor),
    })),
    devices: summary.devices.map((device) => ({ ...device, sessions: count(device.sessions, factor) })),
    referrers: summary.referrers.map((referrer) => ({ ...referrer, sessions: count(referrer.sessions, factor) })),
    journeys: summary.journeys.map((journey) => ({ ...journey, sessions: count(journey.sessions, factor) })),
    eventCounts: summary.eventCounts.map((event) => ({ ...event, count: count(event.count, factor) })),
    customEvents: summary.customEvents.map((event) => ({ ...event, count: count(event.count, factor) })),
    conversions: summary.conversions.map((event) => ({ ...event, count: count(event.count, factor) })),
    channels: summary.channels.map((channel) => ({
      ...channel,
      sessions: count(channel.sessions, factor),
      visitors: count(channel.visitors, factor),
    })),
    firstTouchChannels: summary.firstTouchChannels.map((channel) => ({
      ...channel,
      sessions: count(channel.sessions, factor),
      visitors: count(channel.visitors, factor),
    })),
    campaigns: summary.campaigns.map((campaign) => ({
      ...campaign,
      sessions: count(campaign.sessions, factor),
      visitors: count(campaign.visitors, factor),
    })),
    referrerUrls: summary.referrerUrls.map((referrer) => ({
      ...referrer,
      sessions: count(referrer.sessions, factor),
      visitors: count(referrer.visitors, factor),
    })),
    geo: {
      countries: summary.geo.countries.map((row) => ({
        ...row,
        sessions: count(row.sessions, factor),
        visitors: count(row.visitors, factor),
      })),
      regions: summary.geo.regions.map((row) => ({
        ...row,
        sessions: count(row.sessions, factor),
        visitors: count(row.visitors, factor),
      })),
      cities: summary.geo.cities.map((row) => ({
        ...row,
        sessions: count(row.sessions, factor),
        visitors: count(row.visitors, factor),
      })),
    },
    revenue: {
      ...(summary.revenue.totalMinor !== undefined ? { totalMinor: count(summary.revenue.totalMinor, factor) } : {}),
      ...(summary.revenue.currency ? { currency: summary.revenue.currency } : {}),
      byCurrency: summary.revenue.byCurrency.map((row) => ({
        ...row,
        totalMinor: count(row.totalMinor, factor),
        conversions: count(row.conversions, factor),
      })),
      ...(summary.revenue.averageOrderValueMinor !== undefined
        ? { averageOrderValueMinor: summary.revenue.averageOrderValueMinor }
        : {}),
    },
    conversionStats: summary.conversionStats.map((row) => ({
      ...row,
      count: count(row.count, factor),
      visitors: count(row.visitors, factor),
      revenueMinor: count(row.revenueMinor, factor),
    })),
    uniqueConverters: count(summary.uniqueConverters, factor),
    scroll: {
      ...summary.scroll,
      samples: count(summary.scroll.samples, factor),
      byPage: summary.scroll.byPage.map((page) => ({ ...page, samples: count(page.samples, factor) })),
    },
    forms: summary.forms.map((form) => ({
      ...form,
      started: count(form.started, factor),
      submitted: count(form.submitted, factor),
      abandoned: count(form.abandoned, factor),
      errors: count(form.errors, factor),
    })),
    engagement: {
      rageClicks: count(summary.engagement.rageClicks, factor),
      deadClicks: count(summary.engagement.deadClicks, factor),
      topRageTargets: summary.engagement.topRageTargets.map((row) => ({
        ...row,
        count: count(row.count, factor),
      })),
      topDeadTargets: summary.engagement.topDeadTargets.map((row) => ({
        ...row,
        count: count(row.count, factor),
      })),
    },
    heatmap: summary.heatmap.map((cell) => ({ ...cell, count: count(cell.count, factor) })),
    intent: {
      averageScore: summary.intent.averageScore,
      high: count(summary.intent.high, factor),
      medium: count(summary.intent.medium, factor),
      low: count(summary.intent.low, factor),
    },
  }

  scaled.signals = productSignals(scaled)
  return scaled
}

export function scaleProductFunnel(funnel: ProductFunnel, factor: number): ProductFunnel {
  if (factor <= 1) return funnel
  return {
    ...funnel,
    steps: funnel.steps.map((step) => ({
      ...step,
      reached: count(step.reached, factor),
      dropped: count(step.dropped, factor),
    })),
  }
}

export function scaleProductRetention(retention: ProductRetention, factor: number): ProductRetention {
  if (factor <= 1) return retention
  return {
    ...retention,
    cohorts: retention.cohorts.map((cohort) => ({
      ...cohort,
      users: count(cohort.users, factor),
      retained: cohort.retained.map((value) => count(value, factor)),
    })),
  }
}

export function scalePageDiagnostics(pages: ProductPageDiagnostic[], factor: number): ProductPageDiagnostic[] {
  if (factor <= 1) return pages
  return pages.map((page) => ({
    ...page,
    views: count(page.views, factor),
    sessions: count(page.sessions, factor),
    visitors: count(page.visitors, factor),
    exits: count(page.exits, factor),
    clicks: count(page.clicks, factor),
    deadClicks: count(page.deadClicks, factor),
    rageClicks: count(page.rageClicks, factor),
    conversions: count(page.conversions, factor),
    converters: count(page.converters, factor),
    ...(page.revenueMinor !== undefined ? { revenueMinor: count(page.revenueMinor, factor) } : {}),
  }))
}
