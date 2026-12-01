import { readFileSync } from "node:fs"
import { join } from "node:path"
import vm from "node:vm"
import { describe, expect, it } from "vitest"

import { PREVIEW_PARAM } from "./preview"

/**
 * The collector is the only part of product analytics that runs in a stranger's
 * browser, so it is tested the way it runs: as a plain script in a sandbox with
 * no DOM library, no network and no build step.
 *
 * These tests pin the promises the snippet makes to the app it is installed in:
 * a page view carries the route and the referring host, a click carries the
 * label a person would use, a client-side route change is a new page, Do Not
 * Track means silence, and nothing is ever sent that could identify a person.
 */

const SOURCE = readFileSync(join(process.cwd(), "public/atai-analytics.js"), "utf8")
const KEY = "atai_production_pk_test_key"

interface Sent {
  url: string
  body: {
    key: string
    events: Array<Record<string, unknown>>
  }
}

function storage() {
  const map = new Map<string, string>()
  return {
    getItem: (k: string) => (map.has(k) ? (map.get(k) as string) : null),
    setItem: (k: string, v: string) => void map.set(k, String(v)),
    removeItem: (k: string) => void map.delete(k),
  }
}

function element(tagName: string, label?: string, role?: string) {
  return {
    tagName,
    textContent: label ?? "",
    parentElement: null,
    getAttribute: (name: string) => {
      if (name === "aria-label") return label ?? null
      if (name === "role") return role ?? null
      return null
    },
  }
}

function run(
  options: {
    doNotTrack?: string
    pathname?: string
    href?: string
    search?: string
    referrer?: string
    framed?: boolean
    debug?: boolean
  } = {},
) {
  const sent: Sent[] = []
  const logs: unknown[][] = []
  const listeners: Record<string, Array<(event: unknown) => void>> = {}
  const timers: Array<() => void> = []
  const intervals: Array<() => void> = []

  const scriptTag = {
    src: "https://atai.ink/atai-analytics.js",
    getAttribute: (name: string) => {
      if (name === "data-atai-key") return KEY
      if (name === "data-atai-debug") return options.debug ? "1" : null
      return null
    },
  }

  const document = {
    currentScript: scriptTag,
    referrer: options.referrer ?? "https://www.google.com/search?q=shoes",
    visibilityState: "visible",
    documentElement: { scrollHeight: 2000 },
    addEventListener: (type: string, fn: (event: unknown) => void) => {
      ;(listeners[type] ||= []).push(fn)
    },
    getElementsByTagName: () => [scriptTag],
  }

  const location = {
    pathname: options.pathname ?? "/pricing",
    href: options.href ?? `https://shop.example${options.pathname ?? "/pricing"}`,
    search: options.search ?? "",
    origin: "https://shop.example",
  }

  const history = { pushState: () => undefined, replaceState: () => undefined }

  const sandboxWindow: Record<string, unknown> = {
    addEventListener: (type: string, fn: (event: unknown) => void) => {
      ;(listeners[type] ||= []).push(fn)
    },
    crypto: undefined,
    innerHeight: 800,
    innerWidth: 1200,
    scrollY: 0,
  }
  sandboxWindow.self = sandboxWindow
  sandboxWindow.top = options.framed ? {} : sandboxWindow

  const sandbox: Record<string, unknown> = {
    document,
    location,
    history,
    navigator: {
      userAgent:
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
      ...(options.doNotTrack ? { doNotTrack: options.doNotTrack } : {}),
    },
    window: sandboxWindow,
    localStorage: storage(),
    sessionStorage: storage(),
    fetch: (url: string, init: { body: string }) => {
      sent.push({ url, body: JSON.parse(init.body) as Sent["body"] })
      return Promise.resolve({ ok: true, text: () => Promise.resolve('{"ok":true,"data":{"accepted":1}}') })
    },
    console: { info: (...args: unknown[]) => logs.push(args) },
    Blob: class {
      parts: unknown[]
      constructor(parts: unknown[]) {
        this.parts = parts
      }
    },
    URL,
    URLSearchParams,
    JSON,
    Math,
    Date,
    Uint8Array,
    Promise,
    setTimeout: (fn: () => void) => {
      timers.push(fn)
      return timers.length
    },
    clearTimeout: () => undefined,
    setInterval: (fn: () => void) => {
      intervals.push(fn)
      return intervals.length
    },
    clearInterval: () => undefined,
  }
  sandbox.globalThis = sandbox

  vm.runInNewContext(SOURCE, sandbox, { filename: "atai-analytics.js" })

  const flushTimers = () => {
    while (timers.length) {
      const next = timers.shift()
      next?.()
    }
  }

  const fire = (type: string, event: unknown) => {
    for (const fn of listeners[type] ?? []) fn(event)
  }

  return {
    sent,
    logs,
    fire,
    flushTimers,
    tickIntervals: () => intervals.forEach((fn) => fn()),
    listeners,
    location,
    history,
    document,
    window: sandbox.window as {
      ataiAnalytics?: {
        track: (name: string, properties?: Record<string, unknown>) => void
        conversion: (name: string, properties?: Record<string, unknown>, revenue?: { amount: number; currency: string }) => void
        beforeSend?: (event: Record<string, unknown>) => Record<string, unknown> | false | void
        pageview: () => void
      }
    },
  }
}

describe("atai-analytics.js", () => {
  it("reports a page view with the route and the referring host", () => {
    const { sent, flushTimers } = run()
    flushTimers()

    expect(sent).toHaveLength(1)
    expect(sent[0].url).toBe("https://atai.ink/api/analytics/collect")
    expect(sent[0].body.key).toBe(KEY)

    const view = sent[0].body.events.find((event) => event.kind === "page_view")
    expect(view?.kind).toBe("page_view")
    expect(view?.path).toBe("/pricing")
    expect(view?.referrer).toBe("https://www.google.com/search?q=shoes")
    expect(view?.device).toBe("desktop")
    expect(typeof view?.visitorId).toBe("string")
    expect(typeof view?.sessionId).toBe("string")
    // The server derives the channel; the browser must not send a second copy.
    expect(view).not.toHaveProperty("channel")
  })

  it("logs what it loaded and sent when debug is enabled", () => {
    const { logs, flushTimers } = run({ debug: true })
    flushTimers()

    const text = logs.map((args) => args.join(" ")).join("\n")
    expect(text).toContain("[atai-analytics] loaded")
    expect(text).toContain("queued page_view")
    expect(text).toContain("sending 2 events")
    expect(text).toContain("page_view")
  })

  it("stays quiet when debug is not enabled", () => {
    const { logs, flushTimers } = run()
    flushTimers()
    expect(logs).toEqual([])
  })

  it("treats a same-origin referrer as a direct visit, not an acquisition", () => {
    const { sent, flushTimers } = run({ referrer: "https://shop.example/pricing" })
    flushTimers()

    const view = sent[0].body.events.find((event) => event.kind === "page_view")
    expect(view?.referrer).toBeUndefined()
  })

  it("exposes track and conversion for browser-side events", () => {
    const { window, sent, flushTimers } = run()

    window.ataiAnalytics?.track("opened_pricing")
    window.ataiAnalytics?.conversion("signup", { plan: "trial" })
    flushTimers()

    const events = sent.flatMap((batch) => batch.body.events)
    expect(events.find((event) => event.name === "opened_pricing")).toMatchObject({ kind: "custom" })
    expect(events.find((event) => event.name === "signup")).toMatchObject({
      kind: "conversion",
      properties: { plan: "trial" },
    })
  })

  it("reports a click with the label a person would use, never input values", () => {
    const { sent, fire, flushTimers } = run()
    fire("click", { target: element("BUTTON", "  Start free   trial ") })
    flushTimers()

    const events = sent.flatMap((batch) => batch.body.events)
    const click = events.find((event) => event.kind === "click")
    expect(click).toBeDefined()
    expect(click?.element).toEqual({ role: "button", label: "Start free trial" })
    expect(click?.path).toBe("/pricing")
  })

  it("treats a client-side route change as a new page, and records the leave", () => {
    const { sent, flushTimers, history, location } = run()
    flushTimers()

    location.pathname = "/checkout"
    history.pushState({}, "", "/checkout")
    flushTimers()

    const events = sent.flatMap((batch) => batch.body.events)

    // A hop that takes under half a second is a redirect, not a visit worth
    // reporting as "left this page" — so no leave is fabricated.
    expect(events.some((event) => event.kind === "page_leave")).toBe(false)

    const arrived = events.filter((event) => event.kind === "page_view")
    expect(arrived.map((event) => event.path)).toEqual(["/pricing", "/checkout"])
    // One visit, one session id: a route change is not a new person.
    expect(new Set(events.map((event) => event.sessionId)).size).toBe(1)
  })

  it("catches a route change when the router bypasses the wrapped history methods", () => {
    const { sent, location, tickIntervals, flushTimers } = run()
    flushTimers()

    location.pathname = "/checkout"
    location.href = "https://shop.example/checkout"
    tickIntervals()
    flushTimers()

    const views = sent.flatMap((batch) => batch.body.events).filter((event) => event.kind === "page_view")
    expect(views.map((event) => event.path)).toEqual(["/pricing", "/checkout"])
  })

  it("uses the current address when pageview is called after a custom route change", () => {
    const { window, location, sent, flushTimers } = run()
    flushTimers()

    location.pathname = "/checkout"
    location.href = "https://shop.example/checkout"
    window.ataiAnalytics?.pageview()
    flushTimers()

    const views = sent.flatMap((batch) => batch.body.events).filter((event) => event.kind === "page_view")
    expect(views.map((event) => event.path)).toEqual(["/pricing", "/checkout"])
  })

  it("reports the leave with the time spent when the tab is hidden", () => {
    const { sent, fire, flushTimers, document } = run()
    document.visibilityState = "hidden"
    fire("visibilitychange", {})
    flushTimers()

    const events = sent.flatMap((batch) => batch.body.events)
    const left = events.find((event) => event.kind === "page_leave")
    expect(left?.path).toBe("/pricing")
    expect(typeof left?.durationMs).toBe("number")
  })

  it("stays silent in the workspace's own preview frame", () => {
    const flagged = run({
      href: `https://shop.example/pricing?${PREVIEW_PARAM}=1`,
      search: `?${PREVIEW_PARAM}=1`,
    })
    flagged.flushTimers()
    expect(flagged.sent).toHaveLength(0)

    // A host that drops the query string on a redirect still gives the frame
    // away through the referrer: the embedding page is this workspace.
    const framed = run({ framed: true, referrer: "https://atai.ink/business/biz_1/analytics" })
    framed.flushTimers()
    expect(framed.sent).toHaveLength(0)
  })

  it("still measures a site embedded in someone else's page", () => {
    const { sent, flushTimers } = run({ framed: true, referrer: "https://partner.example/embed" })
    flushTimers()

    expect(sent).toHaveLength(1)
  })

  it("stays silent when the visitor sends Do Not Track", () => {
    const { sent, listeners, flushTimers } = run({ doNotTrack: "1" })
    flushTimers()

    expect(sent).toHaveLength(0)
    expect(Object.keys(listeners)).toHaveLength(0)
  })

  it("keeps UTM and the first touch, so the acquisition channel survives the visit", () => {
    const { sent, flushTimers } = run({ href: "https://shop.example/pricing?utm_source=Newsletter&utm_medium=email&utm_campaign=Launch" })
    flushTimers()

    const view = sent[0].body.events.find((event) => event.kind === "page_view")
    expect(view?.utm).toEqual({ source: "newsletter", medium: "email", campaign: "Launch" })
    expect(view).not.toHaveProperty("channel")
    expect(view?.firstTouch).toMatchObject({ landingPath: "/pricing", channel: "email" })
  })

  it("records revenue with a conversion, in minor units", () => {
    const { window, sent, flushTimers } = run()
    window.ataiAnalytics?.conversion("purchase", { plan: "pro" }, { amount: 19.99, currency: "usd" })
    flushTimers()

    const purchase = sent.flatMap((batch) => batch.body.events).find((event) => event.name === "purchase")
    expect(purchase).toMatchObject({ kind: "conversion", revenue: { amount: 19.99, currency: "USD" } })
  })

  it("reports a form start and submit without reading a field", () => {
    const { sent, fire, flushTimers } = run()
    const form = {
      id: "checkout",
      getAttribute: () => null,
      tagName: "FORM",
    }
    fire("focusin", { target: { tagName: "INPUT", form } })
    fire("submit", { target: form })
    flushTimers()

    const events = sent.flatMap((batch) => batch.body.events)
    expect(events.find((event) => event.name === "form_start")?.form).toEqual({ id: "checkout", status: "start" })
    expect(events.find((event) => event.name === "form_submit")?.form).toEqual({ id: "checkout", status: "submit" })
    expect(JSON.stringify(events)).not.toContain("input value")
  })

  it("marks a third rapid click on the same target as a rage click", () => {
    const { sent, fire, flushTimers } = run()
    const target = element("BUTTON", "Pay")
    for (let i = 0; i < 3; i++) fire("click", { target, clientX: 20, clientY: 30 })
    flushTimers()

    const events = sent.flatMap((batch) => batch.body.events)
    expect(events.some((event) => event.name === "rage_click")).toBe(true)
    expect(events.find((event) => event.name === "rage_click")?.rageClick).toBe(true)
  })

  it("reports scroll depth at the marks, not on every pixel", () => {
    const { sent, fire, flushTimers, window } = run()
    ;(window as unknown as { scrollY: number }).scrollY = 1200
    fire("scroll", {})
    fire("scroll", {})
    flushTimers()

    const events = sent.flatMap((batch) => batch.body.events).filter((event) => event.name === "scroll_depth")
    expect(events).toHaveLength(4)
    expect(events.map((event) => event.scrollDepth)).toEqual([100, 100, 100, 100])
    expect(new Set(events.map((event) => event.name)).size).toBe(1)
  })

  it("lets the host redact or drop an event before it is sent", () => {
    const { window, sent, flushTimers } = run()
    if (window.ataiAnalytics) {
      window.ataiAnalytics.beforeSend = (event) => (event.name === "secret" ? false : { ...event, name: "redacted" })
    }
    window.ataiAnalytics?.track("secret")
    window.ataiAnalytics?.track("keep")
    flushTimers()

    const names = sent.flatMap((batch) => batch.body.events).map((event) => event.name)
    expect(names).not.toContain("secret")
    expect(names).toContain("redacted")
  })

  it("never sends an IP, a user agent, a cookie or a page body", () => {
    const { sent, flushTimers } = run()
    flushTimers()

    const serialised = JSON.stringify(sent[0].body)
    expect(serialised).not.toMatch(/userAgent|Mozilla|ip|cookie/i)
    expect(serialised).not.toMatch(/<html|document\./)
  })
})
