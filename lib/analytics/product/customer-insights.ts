/**
 * Customer and cohort insights.
 *
 * Product analytics answers what happened on the site. This module answers the
 * founder's harder question: who comes back, which early action predicts that,
 * and who is about to leave. It is pure and deterministic, so every number and
 * recommendation can be reproduced in a test.
 *
 * Identity rules: a `userId` is a person and the only identity that can cross
 * devices; without one a `visitorId` is the browser, and the report says so; an
 * event with none of user, visitor or session identity is not a person.
 */

import type { ProductEvent } from "./summary"

export const CUSTOMER_COHORT_WEEKS = [0, 1, 2, 4, 8] as const
export const CUSTOMER_MAX_COHORTS = 8
export const CUSTOMER_PEOPLE_LIMIT = 25
export const CUSTOMER_CSV_PEOPLE_LIMIT = 5_000
export const CUSTOMER_ACTIVATION_HOURS = 24
export const CUSTOMER_MIN_SAMPLE = 5
export const CUSTOMER_MIN_ACTION_ADOPTION = 0.05

export type CustomerInsightWindow = 7 | 30 | 90 | "all"

export function parseCustomerInsightWindow(raw: string | null | undefined): CustomerInsightWindow {
  const value = (raw ?? "30").trim().toLowerCase()
  if (value === "all" || value === "all-time" || value === "all_time") return "all"
  const days = Number(value)
  return days === 7 || days === 90 ? days : 30
}

export function parseCustomerInsightSegment(raw: string | null | undefined): CustomerInsightSegment {
  const value = (raw ?? "all").trim().toLowerCase()
  if (value === "new" || value === "power" || value === "at_risk" || value === "at-risk" || value === "unactivated") {
    return value === "at-risk" ? "at_risk" : value
  }
  return "all"
}
export type CustomerInsightSegment = "all" | "new" | "power" | "at_risk" | "unactivated"
export type CustomerInsightTab = "overview" | "cohorts" | "diagnostics"
export type CustomerSegmentKey = "new" | "champions" | "slipping" | "unactivated" | "casual"
export type CustomerInsightTone = "critical" | "warning" | "positive" | "info"
export type CustomerInsightActionKind = "copy_at_risk" | "export_at_risk" | "cofounder" | "open_diagnostics"

export interface CustomerInsightAction {
  kind: CustomerInsightActionKind
  label: string
  prompt?: string
}

export interface CustomerInsight {
  id: string
  tone: CustomerInsightTone
  title: string
  detail: string
  metric?: string
  action?: CustomerInsightAction
}

export interface CustomerPerson {
  /** Opaque key used to fetch this person's timeline. */
  key: string
  /** The app's own user id, or the visitor id when no user id was sent. */
  id: string
  identified: boolean
  projectId: string
  segment: CustomerSegmentKey
  firstSeenAt: number
  lastSeenAt: number
  signupAt: number
  lastSeenDaysAgo: number
  sessions: number
  activeDays: number
  coreActions: number
  paid: boolean
  revenueMinor: number
  currency: string | null
  riskScore: number
  topActions: string[]
}

export interface CustomerCohortRow {
  cohortStart: number
  cohortLabel: string
  size: number
  /** Percentage retained in each week, or null when that week is not measurable yet. */
  retention: Array<number | null>
  retained: Array<number | null>
}

export interface CustomerLifecycleStep {
  key: "signup" | "activation" | "repeat" | "paid_or_retained"
  label: string
  people: number
  conversionFromPrevious: number | null
  conversionFromSignup: number | null
  peopleLost: number | null
}

export interface CustomerSegmentSummary {
  key: CustomerSegmentKey
  label: string
  description: string
  people: number
  share: number
  revenueMinor: number
  currency: string | null
}

export interface CustomerActivationCorrelation {
  action: string
  windowHours: number
  retentionDays: number
  retainedWith: number
  retainedWithout: number
  rateWith: number
  rateWithout: number
  lift: number
  sampleWith: number
  sampleWithout: number
}

export interface CustomerFrictionItem {
  kind: "rage_click" | "dead_click"
  path: string
  count: number
  sessions: number
  rate: number
}

export interface CustomerFormFriction {
  form: string
  started: number
  submitted: number
  abandoned: number
  errors: number
  completionRate: number
}

export interface CustomerFeatureAdoption {
  name: string
  people: number
  share: number
}

export interface CustomerDeviceRetention {
  device: "mobile" | "desktop"
  people: number
  week2Retention: number | null
}

export interface CustomerRepeatAction {
  name: string
  repeatPeople: number
  otherPeople: number
  repeatAdoption: number
  otherAdoption: number
  lift: number
}

export interface CustomerInsights {
  window: CustomerInsightWindow
  windowDays: number
  allTime: boolean
  since: number
  until: number
  sampled: boolean
  projectsWithData: number
  identity: {
    totalPeople: number
    identifiedPeople: number
    anonymousPeople: number
    unidentifiedEvents: number
    usesUserIds: boolean
    note: string
  }
  health: {
    activePeople: number
    newPeople: number
    returningPeople: number
    newSignups: number
    sessions: number
    avgSessionsPerPerson: number
    stickiness: number
    dau: number
    mau: number
    stickinessWindowDays: number
    activationRate: number
    atRiskPeople: number
    paidPeople: number
  }
  lifecycle: CustomerLifecycleStep[]
  biggestDropOff: { from: string; to: string; rate: number; peopleLost: number } | null
  cohorts: CustomerCohortRow[]
  cohortWeeks: number[]
  cohortBasis: "signup" | "first_seen"
  segments: CustomerSegmentSummary[]
  peopleBySegment: Record<CustomerSegmentKey, CustomerPerson[]>
  activation: CustomerActivationCorrelation | null
  engagement: {
    repeatPeople: number
    oneSessionPeople: number
    topRepeatActions: CustomerRepeatAction[]
  }
  friction: {
    rageClicks: CustomerFrictionItem[]
    deadClicks: CustomerFrictionItem[]
    forms: CustomerFormFriction[]
    lowAdoption: CustomerFeatureAdoption[]
    retentionByDevice: CustomerDeviceRetention[]
  }
  insights: CustomerInsight[]
}

export interface CustomerTimelineEvent {
  at: number
  name: string
  kind?: string
  path?: string
  label?: string
  properties?: Record<string, string | number | boolean>
  revenueMinor?: number
  currency?: string
}

export interface CustomerPersonTimeline {
  person: CustomerPerson
  events: CustomerTimelineEvent[]
}

const DAY_MS = 24 * 60 * 60 * 1000
const BUILT_IN_EVENTS = new Set([
  "page_view",
  "click",
  "page_leave",
  "session_start",
  "signup",
  "sign_up",
  "user_signed_up",
  "account_created",
  "identify",
  "form_start",
  "form_submit",
  "form_abandon",
  "form_error",
  "scroll",
])
const SIGNUP_EVENTS = new Set(["signup", "sign_up", "user_signed_up", "account_created"])
const CONVERSION_EVENTS = new Set(["purchase", "paid", "subscription_started", "upgrade", "checkout_completed"])

export const CUSTOMER_SEGMENT_COPY: Record<CustomerSegmentKey, { label: string; description: string }> = {
  new: {
    label: "New arrivals",
    description: "First seen in the last 7 days. Give them the shortest path to the first win.",
  },
  champions: {
    label: "VIPs / Champions",
    description: "Recent, frequent and either paying or using several core actions. Ask for a review or referral.",
  },
  slipping: {
    label: "Slipping away",
    description: "Previously active, silent for 7+ days. Highest-value group for a personal check-in.",
  },
  unactivated: {
    label: "Window shoppers",
    description: "Signed up or visited more than once, but never completed a core action.",
  },
  casual: {
    label: "Casual",
    description: "Active but not yet frequent, recent or paying enough to be a champion.",
  },
}

interface PersonAccumulator {
  key: string
  id: string
  identified: boolean
  projectId: string
  firstSeenAt: number
  lastSeenAt: number
  signupAt: number | null
  sessionIds: Set<string>
  activeDays: Set<string>
  actionCounts: Map<string, number>
  actionFirstAt: Map<string, number>
  revenueByCurrency: Map<string, number>
  paid: boolean
  derivedSessionCounter: number
  lastEventAt: number
}

type FinalPerson = CustomerPerson & { returning: boolean; hasSignup: boolean; firstCoreActionAt: number | null }

function isSignup(name: string): boolean {
  return SIGNUP_EVENTS.has(name.toLowerCase())
}

function isConversion(name: string): boolean {
  return CONVERSION_EVENTS.has(name.toLowerCase())
}

function isCoreAction(event: ProductEvent): boolean {
  const name = event.name.toLowerCase()
  if (BUILT_IN_EVENTS.has(name)) return false
  return event.kind === "custom" || event.kind === "conversion" || event.kind === undefined
}

function dayKey(timestamp: number): string {
  return new Date(timestamp).toISOString().slice(0, 10)
}

function startOfWeekUtc(timestamp: number): number {
  const date = new Date(timestamp)
  const offset = (date.getUTCDay() + 6) % 7
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() - offset)
}

function cohortLabel(timestamp: number): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric" }).format(
    new Date(timestamp),
  )
}

export function personKeyOf(projectId: string, event: ProductEvent): string | null {
  if (event.userId) return `${projectId}:u:${event.userId}`
  if (event.visitorId) return `${projectId}:v:${event.visitorId}`
  if (event.sessionId) return `${projectId}:s:${event.sessionId}`
  return null
}

function personIdOf(event: ProductEvent): string | null {
  return event.userId ?? event.visitorId ?? event.sessionId ?? null
}

function addToPerson(people: Map<string, PersonAccumulator>, projectId: string, event: ProductEvent): boolean {
  const key = personKeyOf(projectId, event)
  const id = personIdOf(event)
  if (!key || !id) return false

  let person = people.get(key)
  if (!person) {
    person = {
      key,
      id,
      identified: Boolean(event.userId),
      projectId,
      firstSeenAt: event.timestamp,
      lastSeenAt: event.timestamp,
      signupAt: null,
      sessionIds: new Set(),
      activeDays: new Set(),
      actionCounts: new Map(),
      actionFirstAt: new Map(),
      revenueByCurrency: new Map(),
      paid: false,
      derivedSessionCounter: 0,
      lastEventAt: event.timestamp,
    }
    people.set(key, person)
  }

  if (event.timestamp < person.firstSeenAt) person.firstSeenAt = event.timestamp
  if (event.timestamp > person.lastSeenAt) person.lastSeenAt = event.timestamp

  if (event.sessionId) {
    person.sessionIds.add(event.sessionId)
  } else {
    if (event.timestamp - person.lastEventAt > 30 * 60 * 1000) person.derivedSessionCounter += 1
    person.sessionIds.add(`${key}:session:${person.derivedSessionCounter}`)
  }
  person.lastEventAt = Math.max(person.lastEventAt, event.timestamp)
  person.activeDays.add(dayKey(event.timestamp))

  if (isSignup(event.name) && (person.signupAt === null || event.timestamp < person.signupAt)) {
    person.signupAt = event.timestamp
  }

  if (isCoreAction(event)) {
    person.actionCounts.set(event.name, (person.actionCounts.get(event.name) ?? 0) + 1)
    const first = person.actionFirstAt.get(event.name)
    if (first === undefined || event.timestamp < first) person.actionFirstAt.set(event.name, event.timestamp)
  }

  if (typeof event.revenueMinor === "number" && Number.isFinite(event.revenueMinor) && event.revenueMinor > 0) {
    const currency = event.currency ?? "USD"
    person.revenueByCurrency.set(currency, (person.revenueByCurrency.get(currency) ?? 0) + event.revenueMinor)
    person.paid = true
  }
  if (isConversion(event.name) || event.kind === "conversion") person.paid = true

  return true
}

function finalizePerson(person: PersonAccumulator, now: number, previousKeys: ReadonlySet<string>): FinalPerson {
  const revenue = [...person.revenueByCurrency.entries()]
  const revenueMinor = revenue.reduce((sum, [, value]) => sum + value, 0)
  const currency = revenue.length === 1 ? revenue[0][0] : null
  const lastSeenDaysAgo = Math.max(0, Math.floor((now - person.lastSeenAt) / DAY_MS))
  const firstSeenDaysAgo = Math.max(0, Math.floor((now - person.firstSeenAt) / DAY_MS))
  const coreActions = person.actionCounts.size
  const sessions = person.sessionIds.size
  const topActions = [...person.actionCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 3)
    .map(([name]) => name)
  const firstCoreActionAt = person.actionFirstAt.size > 0 ? Math.min(...person.actionFirstAt.values()) : null

  let segment: CustomerSegmentKey
  if (firstSeenDaysAgo <= 7) segment = "new"
  else if (sessions >= 3 && lastSeenDaysAgo <= 7 && (person.paid || coreActions >= 3)) segment = "champions"
  else if (sessions >= 2 && lastSeenDaysAgo >= 7 && coreActions > 0) segment = "slipping"
  else if (coreActions === 0) segment = "unactivated"
  else segment = "casual"

  return {
    key: person.key,
    id: person.id,
    identified: person.identified,
    projectId: person.projectId,
    segment,
    firstSeenAt: person.firstSeenAt,
    lastSeenAt: person.lastSeenAt,
    signupAt: person.signupAt ?? person.firstSeenAt,
    lastSeenDaysAgo,
    sessions,
    activeDays: person.activeDays.size,
    coreActions,
    paid: person.paid,
    revenueMinor,
    currency,
    riskScore: Math.round(sessions * Math.max(1, lastSeenDaysAgo) * 100) / 100,
    topActions,
    returning: previousKeys.has(person.key),
    hasSignup: person.signupAt !== null,
    firstCoreActionAt,
  }
}

function pct(value: number, total: number): number {
  return total > 0 ? Math.round((value / total) * 10_000) / 10_000 : 0
}

function share(value: number, total: number): number {
  return total > 0 ? Math.max(0, Math.min(1, value / total)) : 0
}

function sortPeople(segment: CustomerSegmentKey, people: CustomerPerson[]): CustomerPerson[] {
  const copy = [...people]
  if (segment === "slipping") copy.sort((a, b) => b.riskScore - a.riskScore || b.lastSeenAt - a.lastSeenAt)
  else if (segment === "champions") copy.sort((a, b) => b.revenueMinor - a.revenueMinor || b.sessions - a.sessions)
  else if (segment === "new" || segment === "unactivated") copy.sort((a, b) => b.firstSeenAt - a.firstSeenAt)
  else copy.sort((a, b) => b.lastSeenAt - a.lastSeenAt)
  return copy
}

function retentionFor(
  people: FinalPerson[],
  now: number,
  days: number,
): { retained: number; sample: number } {
  const sample = people.filter((person) => person.firstSeenAt + days * DAY_MS <= now)
  const retained = sample.filter((person) => person.lastSeenAt >= person.firstSeenAt + days * DAY_MS)
  return { retained: retained.length, sample: sample.length }
}

function findActivation(
  people: FinalPerson[],
  actionFirstAt: Map<string, Map<string, number>>,
  now: number,
  windowDays: number,
): CustomerActivationCorrelation | null {
  const adoption = new Map<string, number>()
  for (const actions of actionFirstAt.values()) {
    for (const action of actions.keys()) adoption.set(action, (adoption.get(action) ?? 0) + 1)
  }
  const candidates = [...adoption.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 25)
    .map(([action]) => action)
  if (candidates.length === 0) return null

  for (const retentionDays of windowDays >= 30 ? [30, 7] : [7]) {
    let best: CustomerActivationCorrelation | null = null
    for (const action of candidates) {
      const withPeople: FinalPerson[] = []
      const withoutPeople: FinalPerson[] = []
      for (const person of people) {
        const first = actionFirstAt.get(person.key)?.get(action)
        const inWindow = first !== undefined && first - person.firstSeenAt <= CUSTOMER_ACTIVATION_HOURS * 60 * 60 * 1000
        if (inWindow) withPeople.push(person)
        else withoutPeople.push(person)
      }
      if (withPeople.length < CUSTOMER_MIN_SAMPLE || withoutPeople.length < CUSTOMER_MIN_SAMPLE) continue
      const withStats = retentionFor(withPeople, now, retentionDays)
      const withoutStats = retentionFor(withoutPeople, now, retentionDays)
      if (withStats.sample < CUSTOMER_MIN_SAMPLE || withoutStats.sample < CUSTOMER_MIN_SAMPLE) continue
      const rateWith = pct(withStats.retained, withStats.sample)
      const rateWithout = pct(withoutStats.retained, withoutStats.sample)
      const candidate: CustomerActivationCorrelation = {
        action,
        windowHours: CUSTOMER_ACTIVATION_HOURS,
        retentionDays,
        retainedWith: withStats.retained,
        retainedWithout: withoutStats.retained,
        rateWith,
        rateWithout,
        lift: Math.round((rateWith - rateWithout) * 10_000) / 10_000,
        sampleWith: withStats.sample,
        sampleWithout: withoutStats.sample,
      }
      if (!best || candidate.lift > best.lift || (candidate.lift === best.lift && candidate.rateWith > best.rateWith)) {
        best = candidate
      }
    }
    if (best) return best
  }
  return null
}

function churnInsight(
  people: FinalPerson[],
  actionFirstAt: Map<string, Map<string, number>>,
  activation: CustomerActivationCorrelation | null,
  now: number,
): CustomerInsight | null {
  const action = activation?.action
  if (!action) return null
  const eligible = people.filter((person) => person.firstSeenAt + 14 * DAY_MS <= now)
  if (eligible.length < CUSTOMER_MIN_SAMPLE * 2) return null
  const did: FinalPerson[] = []
  const didNot: FinalPerson[] = []
  for (const person of eligible) {
    const first = actionFirstAt.get(person.key)?.get(action)
    const within48 = first !== undefined && first - person.firstSeenAt <= 48 * 60 * 60 * 1000
    if (within48) did.push(person)
    else didNot.push(person)
  }
  if (did.length < CUSTOMER_MIN_SAMPLE || didNot.length < CUSTOMER_MIN_SAMPLE) return null
  const retained = (group: FinalPerson[]) =>
    group.filter((person) => person.lastSeenAt >= person.firstSeenAt + 14 * DAY_MS).length
  const rateDid = pct(retained(did), did.length)
  const rateDidNot = pct(retained(didNot), didNot.length)
  if (rateDid - rateDidNot < 0.05) return null
  return {
    id: "churn-diagnosis",
    tone: "critical",
    title: "Why users leave",
    detail: `People who do not ${action} within 48 hours retain at ${Math.round(rateDidNot * 100)}% by week 2, versus ${Math.round(rateDid * 100)}% for people who do.`,
    metric: `${Math.round((rateDid - rateDidNot) * 100)} pts`,
    action: {
      kind: "cofounder",
      label: "Fix this drop-off",
      prompt: `Design the first-run onboarding change that gets more users to ${action} within 48 hours, then draft the message that explains why it matters.`,
    },
  }
}

function deviceRetention(
  people: FinalPerson[],
  eventsByPerson: Map<string, ProductEvent[]>,
  now: number,
): CustomerDeviceRetention[] {
  const result: CustomerDeviceRetention[] = []
  for (const device of ["mobile", "desktop"] as const) {
    const group = people.filter((person) =>
      (eventsByPerson.get(person.key) ?? []).some((event) => event.device === device),
    )
    if (group.length < CUSTOMER_MIN_SAMPLE) continue
    const eligible = group.filter((person) => person.firstSeenAt + 14 * DAY_MS <= now)
    if (eligible.length < CUSTOMER_MIN_SAMPLE) {
      result.push({ device, people: group.length, week2Retention: null })
      continue
    }
    const retained = eligible.filter((person) => person.lastSeenAt >= person.firstSeenAt + 14 * DAY_MS).length
    result.push({ device, people: group.length, week2Retention: pct(retained, eligible.length) })
  }
  return result
}

function frictionFor(
  rows: Array<{ projectId: string; event: ProductEvent }>,
  flag: "rageClick" | "deadClick",
): CustomerFrictionItem[] {
  const byPath = new Map<string, { count: number; sessions: Set<string> }>()
  const pathSessions = new Map<string, Set<string>>()
  for (const { event } of rows) {
    if (!event.path) continue
    const session = event.sessionId ?? event.visitorId ?? `${event.timestamp}`
    const set = pathSessions.get(event.path) ?? new Set<string>()
    set.add(session)
    pathSessions.set(event.path, set)
    if (event[flag]) {
      const entry = byPath.get(event.path) ?? { count: 0, sessions: new Set<string>() }
      entry.count += 1
      entry.sessions.add(session)
      byPath.set(event.path, entry)
    }
  }
  return [...byPath.entries()]
    .map(([path, entry]) => ({
      kind: flag === "rageClick" ? ("rage_click" as const) : ("dead_click" as const),
      path,
      count: entry.count,
      sessions: entry.sessions.size,
      rate: pct(entry.count, pathSessions.get(path)?.size ?? 0),
    }))
    .sort((a, b) => b.count - a.count || a.path.localeCompare(b.path))
    .slice(0, 5)
}

function formFriction(rows: Array<{ projectId: string; event: ProductEvent }>): CustomerFormFriction[] {
  const forms = new Map<string, { started: number; submitted: number; abandoned: number; errors: number }>()
  for (const { event } of rows) {
    if (!event.form) continue
    const id = event.form.id || event.form.step || "unnamed"
    const form = forms.get(id) ?? { started: 0, submitted: 0, abandoned: 0, errors: 0 }
    if (event.form.status === "start") form.started += 1
    else if (event.form.status === "submit") form.submitted += 1
    else if (event.form.status === "abandon") form.abandoned += 1
    else if (event.form.status === "error") form.errors += 1
    forms.set(id, form)
  }
  return [...forms.entries()]
    .map(([form, value]) => ({
      form,
      ...value,
      completionRate: pct(value.submitted, Math.max(value.started, value.submitted + value.abandoned + value.errors)),
    }))
    .sort((a, b) => b.abandoned + b.errors - (a.abandoned + a.errors) || a.form.localeCompare(b.form))
    .slice(0, 5)
}

function buildInsights(input: {
  activation: CustomerActivationCorrelation | null
  churn: CustomerInsight | null
  atRiskPeople: number
  biggestDropOff: CustomerInsights["biggestDropOff"]
  rageClicks: CustomerFrictionItem[]
  deadClicks: CustomerFrictionItem[]
  lowAdoption: CustomerFeatureAdoption[]
  retentionByDevice: CustomerDeviceRetention[]
}): CustomerInsight[] {
  const insights: CustomerInsight[] = []
  if (input.churn) insights.push(input.churn)
  if (input.activation && input.activation.lift > 0.05) {
    insights.push({
      id: "activation-correlation",
      tone: "positive",
      title: "The action that predicts retention",
      detail: `People who ${input.activation.action} within ${input.activation.windowHours} hours retain at ${Math.round(input.activation.rateWith * 100)}% at day ${input.activation.retentionDays}, versus ${Math.round(input.activation.rateWithout * 100)}% for people who do not.`,
      metric: `+${Math.round(input.activation.lift * 100)} pts`,
      action: {
        kind: "cofounder",
        label: "Make this the first win",
        prompt: `Design a first-run onboarding flow that gets every new user to ${input.activation.action} within 24 hours. Show the smallest set of steps and the message to send.`,
      },
    })
  }
  if (input.atRiskPeople > 0) {
    insights.push({
      id: "slipping-users",
      tone: "warning",
      title: `${input.atRiskPeople} previously active ${input.atRiskPeople === 1 ? "person is" : "people are"} slipping away`,
      detail: "They used the product at least twice but have been silent for 7 or more days. This is the group where a personal check-in is most likely to work.",
      action: { kind: "copy_at_risk", label: "Copy slipping user IDs" },
    })
  }
  const mobile = input.retentionByDevice.find((row) => row.device === "mobile")
  const desktop = input.retentionByDevice.find((row) => row.device === "desktop")
  if (mobile?.week2Retention != null && desktop?.week2Retention != null) {
    const gap = desktop.week2Retention - mobile.week2Retention
    if (gap >= 0.15) {
      insights.push({
        id: "mobile-retention-gap",
        tone: "warning",
        title: "Week 2 retention is lower on mobile",
        detail: `Mobile users retain at ${Math.round(mobile.week2Retention * 100)}% by week 2, versus ${Math.round(desktop.week2Retention * 100)}% on desktop.`,
        metric: `${Math.round(gap * 100)} pts`,
        action: {
          kind: "cofounder",
          label: "Fix the mobile drop-off",
          prompt: "Audit the mobile first-run experience. Find the most likely reason week-2 retention is lower on mobile and propose the smallest change that fixes it.",
        },
      })
    }
  }
  if (input.biggestDropOff && input.biggestDropOff.rate > 0.3) {
    insights.push({
      id: "lifecycle-dropoff",
      tone: "warning",
      title: `Biggest drop-off: ${input.biggestDropOff.from} → ${input.biggestDropOff.to}`,
      detail: `${Math.round(input.biggestDropOff.rate * 100)}% of people leave at this step. Fixing it has more leverage than adding another top-of-funnel channel.`,
      metric: `${input.biggestDropOff.peopleLost} people`,
      action: {
        kind: "cofounder",
        label: "Fix this drop-off",
        prompt: `Diagnose why people drop off between ${input.biggestDropOff.from} and ${input.biggestDropOff.to}. Propose three concrete changes and the first one to ship.`,
      },
    })
  }
  const friction = input.rageClicks[0] ?? input.deadClicks[0]
  if (friction && friction.count >= CUSTOMER_MIN_SAMPLE) {
    insights.push({
      id: "friction",
      tone: "warning",
      title: `Friction on ${friction.path}`,
      detail: `${friction.count} ${friction.kind === "rage_click" ? "rage clicks" : "dead clicks"} across ${friction.sessions} sessions. That is ${Math.round(friction.rate * 100)}% of sessions on this page.`,
      action: {
        kind: "cofounder",
        label: "Fix this friction",
        prompt: `Inspect ${friction.path}. Users are producing ${friction.kind === "rage_click" ? "rage clicks" : "dead clicks"} there. Propose the most likely cause and the smallest fix.`,
      },
    })
  }
  const low = input.lowAdoption[0]
  if (low) {
    insights.push({
      id: "low-adoption",
      tone: "info",
      title: `Low adoption: ${low.name}`,
      detail: `Only ${low.people} ${low.people === 1 ? "person uses" : "people use"} this action (${Math.round(low.share * 100)}% of active people). Consider simplifying it, teaching it earlier, or cutting it.`,
      action: {
        kind: "cofounder",
        label: "Decide what to do",
        prompt: `The ${low.name} action is used by ${Math.round(low.share * 100)}% of active people. Decide whether to simplify it, teach it earlier, or remove it, and explain the trade-off.`,
      },
    })
  }
  const order: Record<CustomerInsightTone, number> = { critical: 0, warning: 1, positive: 2, info: 3 }
  return insights.sort((a, b) => order[a.tone] - order[b.tone]).slice(0, 6)
}

export function buildCustomerInsights(
  rows: Array<{ projectId: string; event: ProductEvent }>,
  options: {
    window: CustomerInsightWindow
    windowDays: number
    since: number
    until: number
    sampled?: boolean
    previousPersonKeys?: ReadonlySet<string>
    personLimit?: number
  },
): CustomerInsights {
  const peopleMap = new Map<string, PersonAccumulator>()
  const eventsByPerson = new Map<string, ProductEvent[]>()
  let unidentifiedEvents = 0
  const projectIdsWithData = new Set<string>()

  const sorted = [...rows].sort((a, b) => a.event.timestamp - b.event.timestamp)
  for (const row of sorted) {
    projectIdsWithData.add(row.projectId)
    if (!addToPerson(peopleMap, row.projectId, row.event)) {
      unidentifiedEvents += 1
      continue
    }
    const key = personKeyOf(row.projectId, row.event)
    if (!key) continue
    const list = eventsByPerson.get(key)
    if (list) list.push(row.event)
    else eventsByPerson.set(key, [row.event])
  }

  const previousKeys = options.previousPersonKeys ?? new Set<string>()
  const people = [...peopleMap.values()].map((person) => finalizePerson(person, options.until, previousKeys))
  const activePeople = people.length
  const identifiedPeople = people.filter((person) => person.identified).length
  const anonymousPeople = activePeople - identifiedPeople
  const usesUserIds = identifiedPeople > 0
  const newPeople = people.filter((person) => !person.returning).length
  const returningPeople = activePeople - newPeople
  const newSignups = people.filter((person) => person.hasSignup && person.signupAt >= options.since).length
  const sessions = people.reduce((sum, person) => sum + person.sessions, 0)
  const paidPeople = people.filter((person) => person.paid).length
  const atRiskPeople = people.filter((person) => person.segment === "slipping").length

  const stickyDays = Math.max(1, Math.min(30, options.windowDays))
  const stickySince = options.until - stickyDays * DAY_MS
  let stickyMau = 0
  let stickyPersonDays = 0
  for (const [key] of peopleMap) {
    const days = new Set(
      (eventsByPerson.get(key) ?? [])
        .filter((event) => event.timestamp >= stickySince)
        .map((event) => dayKey(event.timestamp)),
    )
    if (days.size > 0) {
      stickyMau += 1
      stickyPersonDays += days.size
    }
  }
  const dau = stickyDays > 0 ? stickyPersonDays / stickyDays : 0
  const stickiness = stickyMau > 0 ? dau / stickyMau : 0

  const actionFirstAt = new Map<string, Map<string, number>>()
  for (const person of peopleMap.values()) actionFirstAt.set(person.key, person.actionFirstAt)
  const activation = findActivation(people, actionFirstAt, options.until, options.windowDays)

  const signupPeople = people.filter((person) => person.hasSignup)
  const funnelSignup = signupPeople.length > 0 ? signupPeople : people
  const activatedPeople = funnelSignup.filter((person) => {
    if (person.firstCoreActionAt === null) return false
    const start = person.hasSignup ? person.signupAt : person.firstSeenAt
    return person.firstCoreActionAt - start <= CUSTOMER_ACTIVATION_HOURS * 60 * 60 * 1000
  })
  const repeatPeople = activatedPeople.filter((person) => person.sessions >= 2 || person.activeDays >= 2)
  const retainedPeople = repeatPeople.filter((person) => person.paid || person.lastSeenDaysAgo <= 7)
  const lifecycle: CustomerLifecycleStep[] = [
    {
      key: "signup",
      label: signupPeople.length > 0 ? "Signup" : "First seen",
      people: funnelSignup.length,
      conversionFromPrevious: null,
      conversionFromSignup: 1,
      peopleLost: null,
    },
    {
      key: "activation",
      label: "First key action",
      people: activatedPeople.length,
      conversionFromPrevious: pct(activatedPeople.length, funnelSignup.length),
      conversionFromSignup: pct(activatedPeople.length, funnelSignup.length),
      peopleLost: funnelSignup.length - activatedPeople.length,
    },
    {
      key: "repeat",
      label: "Repeat user",
      people: repeatPeople.length,
      conversionFromPrevious: pct(repeatPeople.length, activatedPeople.length),
      conversionFromSignup: pct(repeatPeople.length, funnelSignup.length),
      peopleLost: activatedPeople.length - repeatPeople.length,
    },
    {
      key: "paid_or_retained",
      label: "Paid or retained",
      people: retainedPeople.length,
      conversionFromPrevious: pct(retainedPeople.length, repeatPeople.length),
      conversionFromSignup: pct(retainedPeople.length, funnelSignup.length),
      peopleLost: repeatPeople.length - retainedPeople.length,
    },
  ]
  const dropOffs = lifecycle
    .slice(1)
    .filter((step) => step.conversionFromPrevious !== null)
    .map((step, index) => ({
      from: lifecycle[index].label,
      to: step.label,
      rate: 1 - (step.conversionFromPrevious ?? 0),
      peopleLost: step.peopleLost ?? 0,
    }))
    .sort((a, b) => b.rate - a.rate || b.peopleLost - a.peopleLost)
  const biggestDropOff = dropOffs[0] && dropOffs[0].rate > 0 && dropOffs[0].peopleLost > 0 ? dropOffs[0] : null

  const basis: "signup" | "first_seen" = signupPeople.length > 0 ? "signup" : "first_seen"
  const cohortGroups = new Map<number, FinalPerson[]>()
  for (const person of people) {
    const start = startOfWeekUtc(basis === "signup" ? person.signupAt : person.firstSeenAt)
    const group = cohortGroups.get(start)
    if (group) group.push(person)
    else cohortGroups.set(start, [person])
  }
  const cohorts: CustomerCohortRow[] = [...cohortGroups.entries()]
    .sort((a, b) => b[0] - a[0])
    .slice(0, CUSTOMER_MAX_COHORTS)
    .map(([start, group]) => {
      const retained = CUSTOMER_COHORT_WEEKS.map((week) => {
        if (week === 0) return group.length
        const periodStart = start + week * 7 * DAY_MS
        const periodEnd = periodStart + 7 * DAY_MS
        if (periodStart > options.until || periodEnd > options.until) return null
        return group.filter((person) =>
          (eventsByPerson.get(person.key) ?? []).some(
            (event) => event.timestamp >= periodStart && event.timestamp < periodEnd,
          ),
        ).length
      })
      return {
        cohortStart: start,
        cohortLabel: cohortLabel(start),
        size: group.length,
        retention: retained.map((value) => (value === null ? null : pct(value, group.length))),
        retained,
      }
    })

  const segmentPeople: Record<CustomerSegmentKey, CustomerPerson[]> = {
    new: [],
    champions: [],
    slipping: [],
    unactivated: [],
    casual: [],
  }
  for (const person of people) segmentPeople[person.segment].push(person)
  const limit = Math.max(1, options.personLimit ?? CUSTOMER_PEOPLE_LIMIT)
  const peopleBySegment = Object.fromEntries(
    (Object.keys(segmentPeople) as CustomerSegmentKey[]).map((key) => [
      key,
      sortPeople(key, segmentPeople[key]).slice(0, limit),
    ]),
  ) as Record<CustomerSegmentKey, CustomerPerson[]>

  const segments: CustomerSegmentSummary[] = (Object.keys(CUSTOMER_SEGMENT_COPY) as CustomerSegmentKey[]).map((key) => {
    const group = segmentPeople[key]
    const revenue = group.reduce((sum, person) => sum + person.revenueMinor, 0)
    const currencies = new Set(group.filter((person) => person.currency).map((person) => person.currency))
    return {
      key,
      ...CUSTOMER_SEGMENT_COPY[key],
      people: group.length,
      share: share(group.length, activePeople),
      revenueMinor: revenue,
      currency: currencies.size === 1 ? [...currencies][0] ?? null : null,
    }
  })

  const repeatGroup = people.filter((person) => person.sessions >= 2)
  const otherGroup = people.filter((person) => person.sessions < 2)
  const repeatKeys = new Set(repeatGroup.map((person) => person.key))
  const actionPeople = new Map<string, { repeat: number; other: number }>()
  for (const person of peopleMap.values()) {
    const bucket = repeatKeys.has(person.key) ? "repeat" : "other"
    for (const name of person.actionCounts.keys()) {
      const entry = actionPeople.get(name) ?? { repeat: 0, other: 0 }
      entry[bucket] += 1
      actionPeople.set(name, entry)
    }
  }
  const repeatActions: CustomerRepeatAction[] = [...actionPeople.entries()]
    .map(([name, counts]) => {
      const repeatAdoption = share(counts.repeat, repeatGroup.length)
      const otherAdoption = share(counts.other, otherGroup.length)
      return {
        name,
        repeatPeople: counts.repeat,
        otherPeople: counts.other,
        repeatAdoption,
        otherAdoption,
        lift: Math.round((repeatAdoption - otherAdoption) * 10_000) / 10_000,
      }
    })
    .sort((a, b) => b.repeatPeople - a.repeatPeople || b.lift - a.lift || a.name.localeCompare(b.name))
    .slice(0, 5)

  const rageClicks = frictionFor(rows, "rageClick")
  const deadClicks = frictionFor(rows, "deadClick")
  const forms = formFriction(rows)
  const lowAdoptionMap = new Map<string, Set<string>>()
  for (const person of peopleMap.values()) {
    for (const name of person.actionCounts.keys()) {
      const set = lowAdoptionMap.get(name) ?? new Set<string>()
      set.add(person.key)
      lowAdoptionMap.set(name, set)
    }
  }
  const lowAdoption = [...lowAdoptionMap.entries()]
    .map(([name, set]) => ({ name, people: set.size, share: share(set.size, activePeople) }))
    .filter((item) => item.people > 0 && item.share < CUSTOMER_MIN_ACTION_ADOPTION)
    .sort((a, b) => a.people - b.people || a.name.localeCompare(b.name))
    .slice(0, 5)
  const retentionByDevice = deviceRetention(people, eventsByPerson, options.until)

  const insights = buildInsights({
    activation,
    churn: churnInsight(people, actionFirstAt, activation, options.until),
    atRiskPeople,
    biggestDropOff,
    rageClicks,
    deadClicks,
    lowAdoption,
    retentionByDevice,
  })

  return {
    window: options.window,
    windowDays: options.windowDays,
    allTime: options.window === "all",
    since: options.since,
    until: options.until,
    sampled: options.sampled ?? false,
    projectsWithData: projectIdsWithData.size,
    identity: {
      totalPeople: activePeople,
      identifiedPeople,
      anonymousPeople,
      unidentifiedEvents,
      usesUserIds,
      note: `${usesUserIds
        ? `${identifiedPeople} of ${activePeople} people sent a user ID. Anonymous visitors are counted by visitor ID and cannot be followed across devices.`
        : "No user IDs were sent. This report uses visitor IDs, so it cannot follow the same person across devices. Send userId with track() for person-level retention."}${projectIdsWithData.size > 1 ? " Each application's user IDs are counted separately." : ""}`,
    },
    health: {
      activePeople,
      newPeople,
      returningPeople,
      newSignups,
      sessions,
      avgSessionsPerPerson: activePeople > 0 ? Math.round((sessions / activePeople) * 100) / 100 : 0,
      stickiness: Math.round(stickiness * 10_000) / 10_000,
      dau: Math.round(dau * 100) / 100,
      mau: stickyMau,
      stickinessWindowDays: stickyDays,
      activationRate: pct(activatedPeople.length, funnelSignup.length),
      atRiskPeople,
      paidPeople,
    },
    lifecycle,
    biggestDropOff,
    cohorts,
    cohortWeeks: [...CUSTOMER_COHORT_WEEKS],
    cohortBasis: basis,
    segments,
    peopleBySegment,
    activation,
    engagement: {
      repeatPeople: repeatGroup.length,
      oneSessionPeople: otherGroup.length,
      topRepeatActions: repeatActions,
    },
    friction: { rageClicks, deadClicks, forms, lowAdoption, retentionByDevice },
    insights,
  }
}
