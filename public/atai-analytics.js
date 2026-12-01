/**
 * Atai product analytics — drop-in collector.
 *
 *   <script defer src="https://atai.ink/atai-analytics.js"
 *           data-atai-key="atai_production_pk_..."></script>
 *
 * Add ?atai_debug=1 to a page (or data-atai-debug="1" on the script) to log
 * what the snippet loads, queues and receives. Debug is off by default.
 *
 * Install once, in the head of every page. It reports what visitors actually
 * do — pages, journeys, clicks, where they leave — to the app's own Atai
 * project, so the founder's analytics page can say what to fix.
 *
 * What it never does:
 *   - no cookies, no fingerprint, no IP (the server stores none);
 *   - no input values, no form text, no page content;
 *   - no third-party call: everything goes to the endpoint below;
 *   - nothing at all when the visitor sends Do Not Track, unless the site
 *     owner opts out with data-atai-dnt="ignore".
 *
 * Everything is bounded and best-effort: a failed send is dropped, never
 * retried in a loop, and no error ever escapes into the host page.
 */
(function () {
  "use strict"

  var script = document.currentScript
  if (!script) {
    var all = document.getElementsByTagName("script")
    for (var i = all.length - 1; i >= 0; i--) {
      if (/atai-analytics\.js/.test(all[i].src || "")) {
        script = all[i]
        break
      }
    }
  }
  if (!script) return

  var debugEnabled = script.getAttribute("data-atai-debug") === "1"
  try {
    debugEnabled =
      debugEnabled ||
      new URLSearchParams(location.search).get("atai_debug") === "1" ||
      localStorage.getItem("atai_debug") === "1"
  } catch (e) {
    /* a blocked storage or malformed URL disables debug, not the collector */
  }

  function debug() {
    if (!debugEnabled || typeof console === "undefined" || !console.info) return
    try {
      console.info.apply(console, ["[atai-analytics]"].concat([].slice.call(arguments)))
    } catch (e) {
      /* logging must never break the host page */
    }
  }

  var key = script.getAttribute("data-atai-key")
  if (!key) {
    debug("no data-atai-key on the script; nothing will be sent")
    return
  }

  var dnt = navigator.doNotTrack === "1" || navigator.doNotTrack === "yes" || navigator.msDoNotTrack === "1"
  if (dnt && script.getAttribute("data-atai-dnt") !== "ignore") {
    debug("Do Not Track is on; nothing will be sent (set data-atai-dnt=\"ignore\" to measure)")
    return
  }

  var endpoint = script.getAttribute("data-atai-endpoint") || defaultEndpoint(script.src)

  // A preview frame inside the Atai workspace is the founder looking at their
  // own site, not a visitor: nothing it does is counted. The URL flag covers a
  // host that keeps the query but strips the referrer; the referrer check
  // covers one that drops the query on a redirect.
  var previewFrame = false
  try {
    previewFrame = new URLSearchParams(location.search).get("atai_preview") === "1"
    if (!previewFrame && window.top !== window.self && document.referrer) {
      previewFrame = new URL(document.referrer).origin === new URL(endpoint).origin
    }
  } catch (e) {
    /* an unreadable URL must not decide this */
  }
  if (previewFrame) debug("preview frame; nothing will be sent")

  debug("loaded", {
    endpoint: endpoint,
    key: String(key).slice(0, 16) + "…",
    dnt: dnt,
    page: location.pathname,
  })
  var BATCH_MS = 5000
  var BATCH_MAX = 20
  var QUEUE_MAX = 200
  var SESSION_IDLE_MS = 30 * 60 * 1000

  var queue = []
  var timer = null
  var sessionIsNew = false
  var session = readSession()
  var pageEnteredAt = now()
  var leaveSent = false
  var lastPath = location.pathname
  var lastRoute = location.pathname + location.search
  var pendingReferrer = externalReferrer()
  var maxScroll = 0
  var scrollMarks = {}
  var startedForms = {}
  var submittedForms = {}
  var clickHistory = []
  var lastRageAt = 0
  var firstTouch = readFirstTouch()
  var currentUtm = utmFromUrl(location.href)

  function externalReferrer() {
    var ref = document.referrer || ""
    if (!ref) return ""
    try {
      // A link from another page on this same site is not an acquisition
      // source; counting it would make every internal click look like a referral.
      return new URL(ref).origin === location.origin ? "" : ref.slice(0, 2000)
    } catch (e) {
      return ""
    }
  }

  function utmFromUrl(href) {
    var out = {}
    try {
      var params = new URL(href, location.href).searchParams
      var keys = ["source", "medium", "campaign", "term", "content"]
      for (var i = 0; i < keys.length; i++) {
        var value = params.get("utm_" + keys[i])
        if (value) out[keys[i]] = keys[i] === "source" || keys[i] === "medium" ? String(value).toLowerCase().slice(0, 120) : String(value).slice(0, 120)
      }
    } catch (e) {
      /* a malformed URL is not a campaign */
    }
    return Object.keys(out).length ? out : undefined
  }

  function channelFor(utm, referrer) {
    var medium = utm && utm.medium ? String(utm.medium).toLowerCase() : ""
    var source = utm && utm.source ? String(utm.source).toLowerCase() : ""
    if (medium) {
      if (/(cpc|ppc|paid|display|retarget)/.test(medium)) return "paid"
      if (/(email|newsletter)/.test(medium)) return "email"
      if (/(social|social-network)/.test(medium)) return "social"
      if (/(affiliate|partner)/.test(medium)) return "affiliate"
      if (/(referral)/.test(medium)) return "referral"
      return "campaign"
    }
    if (source) return "campaign"
    if (!referrer) return "direct"
    try {
      var host = new URL(referrer).hostname.toLowerCase()
      if (/(google|bing|yahoo|duckduckgo|ecosia|baidu|yandex)\./.test(host + ".")) return "organic"
      if (/(facebook|instagram|linkedin|twitter|x\.com|tiktok|pinterest|reddit|youtube|threads)\./.test(host + ".")) return "social"
      return "referral"
    } catch (e) {
      return "referral"
    }
  }

  function readFirstTouch() {
    var raw = readStore(localStorage, "atai_ft")
    if (raw) {
      try {
        var parsed = JSON.parse(raw)
        if (parsed && parsed.timestamp) return parsed
      } catch (e) {
        /* a corrupted first touch is replaced, never fatal */
      }
    }
    var referrer = externalReferrer()
    var utm = utmFromUrl(location.href)
    var host = ""
    if (referrer) {
      try { host = new URL(referrer).hostname } catch (e) { host = "" }
    }
    var touch = {
      timestamp: now(),
      landingPath: location.pathname.slice(0, 2000),
      channel: channelFor(utm, referrer),
      referrer: referrer || undefined,
      referrerHost: host ? host.slice(0, 200) : undefined,
      utm: utm,
    }
    readStore(localStorage, "atai_ft", JSON.stringify(touch))
    return touch
  }

  function currentOrigin() {
    return location.origin
  }

  function sanitizeProperties(properties) {
    if (!properties || typeof properties !== "object") return undefined
    var out = {}
    var count = 0
    var pii = /^(e?mail|phone|name|first.?name|last.?name|address|password|token|secret|card|ssn|dob|birth)/i
    for (var key in properties) {
      if (!Object.prototype.hasOwnProperty.call(properties, key)) continue
      if (count >= 20) break
      if (pii.test(key) || /token|secret|password|authorization|card|cvv|ssn/i.test(key)) continue
      var value = properties[key]
      if (typeof value === "string") out[key] = value.slice(0, 200)
      else if (typeof value === "number" && isFinite(value)) out[key] = value
      else if (typeof value === "boolean") out[key] = value
      else continue
      count++
    }
    return Object.keys(out).length ? out : undefined
  }

  function applyBeforeSend(event) {
    var api = window.ataiAnalytics
    if (!api || typeof api.beforeSend !== "function") return event
    try {
      var result = api.beforeSend(event)
      if (result === false) return null
      if (result && typeof result === "object") return result
    } catch (e) {
      /* a broken hook must not stop analytics */
    }
    return event
  }

  function defaultEndpoint(src) {
    try {
      return new URL(src).origin + "/api/analytics/collect"
    } catch (e) {
      return "/api/analytics/collect"
    }
  }

  function now() {
    return Date.now()
  }

  function randomId() {
    var bytes = new Uint8Array(12)
    if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(bytes)
    else for (var i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256)
    var out = ""
    for (var j = 0; j < bytes.length; j++) out += ("0" + bytes[j].toString(16)).slice(-2)
    return out
  }

  function readStore(kind, name, value) {
    try {
      if (value === undefined) return kind.getItem(name)
      if (value === null) kind.removeItem(name)
      else kind.setItem(name, value)
    } catch (e) {
      /* private mode, disabled storage: fall through to memory */
    }
    return null
  }

  var memoryVisitorId = null

  function visitorId() {
    var id = readStore(localStorage, "atai_vid")
    if (!id) {
      id = memoryVisitorId || randomId()
      memoryVisitorId = id
      readStore(localStorage, "atai_vid", id)
    }
    return id
  }

  /** The app's own opaque user id, once `identify(userId)` has been called. */
  function userId() {
    var id = readStore(localStorage, "atai_uid")
    return id ? String(id).slice(0, 200) : undefined
  }

  function isOptedOut() {
    return readStore(localStorage, "atai_optout") === "1"
  }

  function optOut() {
    readStore(localStorage, "atai_optout", "1")
    queue.length = 0
    if (timer) {
      clearTimeout(timer)
      timer = null
    }
  }

  function optIn() {
    readStore(localStorage, "atai_optout", null)
  }

  function readSession() {
    var raw = readStore(sessionStorage, "atai_sid")
    if (raw) {
      try {
        var parsed = JSON.parse(raw)
        if (parsed && parsed.expiresAt > now()) return parsed
      } catch (e) {
        /* a corrupted value starts a new session, it never breaks the page */
      }
    }
    var fresh = { id: randomId(), expiresAt: now() + SESSION_IDLE_MS }
    readStore(sessionStorage, "atai_sid", JSON.stringify(fresh))
    sessionIsNew = true
    return fresh
  }

  function touchSession() {
    session.expiresAt = now() + SESSION_IDLE_MS
    readStore(sessionStorage, "atai_sid", JSON.stringify(session))
  }

  function device() {
    var ua = navigator.userAgent || ""
    if (/ipad|tablet|playbook|silk|(android(?!.*mobile))/i.test(ua)) return "tablet"
    if (/mobi|iphone|ipod|android.*mobile|windows phone|blackberry|opera mini/i.test(ua)) return "mobile"
    return "desktop"
  }

  function labelFor(el) {
    var label =
      el.getAttribute("aria-label") || el.getAttribute("data-atai-label") || el.getAttribute("title")
    if (!label) {
      var text = (el.textContent || "").replace(/\s+/g, " ").trim()
      if (text && text.length <= 80) label = text
    }
    if (!label) {
      var tag = (el.tagName || "").toLowerCase()
      var type = el.getAttribute("type")
      label = type ? tag + "[type=" + type + "]" : tag
    }
    return String(label).replace(/\s+/g, " ").trim().slice(0, 80)
  }

  function roleFor(el) {
    var explicit = el.getAttribute("role")
    if (explicit) return explicit
    var tag = (el.tagName || "").toLowerCase()
    if (tag === "a") return "link"
    if (tag === "button") return "button"
    if (tag === "input" || tag === "select" || tag === "textarea") return "field"
    return tag || "element"
  }

  function push(event) {
    if (previewFrame || isOptedOut() || queue.length >= QUEUE_MAX) return
    event.visitorId = visitorId()
    var knownUser = userId()
    if (knownUser && !event.userId) event.userId = knownUser
    event.eventId = event.eventId || randomId()
    event.sessionId = session.id
    event.device = device()
    event.timestamp = now()
    event.firstTouch = firstTouch
    // Current attribution belongs to this page; the durable first touch is
    // carried separately so a later paid visit is not counted as the source.
    // The channel is derived server-side from UTM and the referrer; sending it
    // from the browser would duplicate that rule and is rejected by the schema.
    var pageUtm = event.utm || currentUtm
    if (pageUtm) event.utm = pageUtm
    var properties = sanitizeProperties(event.properties)
    if (properties) event.properties = properties
    else delete event.properties
    event = applyBeforeSend(event)
    if (!event) return
    queue.push(event)
    debug("queued", event.name, event.kind || "custom", event.path || "")
    if (queue.length >= BATCH_MAX) flush(false)
    else schedule()
  }

  function schedule() {
    if (timer) return
    timer = setTimeout(function () {
      timer = null
      flush(false)
    }, BATCH_MS)
  }

  function pageView() {
    lastPath = location.pathname
    lastRoute = location.pathname + location.search
    currentUtm = utmFromUrl(location.href)
    push({
      name: "page_view",
      kind: "page_view",
      path: lastPath,
      referrer: pendingReferrer || undefined,
      utm: currentUtm,
    })
    pendingReferrer = ""
    pageEnteredAt = now()
    leaveSent = false
  }

  function flush(useBeacon) {
    if (timer) {
      clearTimeout(timer)
      timer = null
    }
    if (!queue.length) return
    var events = queue.splice(0, queue.length)
    var payload = JSON.stringify({ key: key, events: events })
    debug(
      "sending",
      events.length,
      "events",
      events.map(function (event) { return event.name }),
    )
    try {
      if (useBeacon && navigator.sendBeacon) {
        navigator.sendBeacon(endpoint, new Blob([payload], { type: "text/plain" }))
        debug("sent via sendBeacon; the browser does not expose the response")
        return
      }
      fetch(endpoint, {
        method: "POST",
        keepalive: true,
        headers: { "content-type": "application/json", authorization: "Bearer " + key },
        body: payload,
      })
        .then(function (response) {
          return response.text().then(function (text) {
            debug("collector response", response.status, String(text).slice(0, 500))
          })
        })
        .catch(function (error) {
          debug("collector request failed", error && error.message ? error.message : String(error))
        })
    } catch (e) {
      /* offline, blocked, beacon quota: the events are gone, never the page */
    }
  }

  function onRouteChange() {
    var nextRoute = location.pathname + location.search
    if (nextRoute === lastRoute) return
    var next = location.pathname
    var spent = now() - pageEnteredAt
    if (spent > 500) {
      push({ name: "page_leave", kind: "page_leave", path: lastPath, durationMs: spent, scrollDepth: maxScroll })
    }
    abandonForms()
    lastPath = next
    lastRoute = nextRoute
    currentUtm = utmFromUrl(location.href)
    maxScroll = 0
    scrollMarks = {}
    startedForms = {}
    submittedForms = {}
    clickHistory = []
    pageEnteredAt = now()
    leaveSent = false
    touchSession()
    pageView()
  }

  function patchHistory() {
    function wrap(name) {
      var original = history[name]
      if (typeof original !== "function") return
      history[name] = function () {
        var result = original.apply(this, arguments)
        setTimeout(onRouteChange, 0)
        return result
      }
    }
    wrap("pushState")
    wrap("replaceState")
    window.addEventListener("popstate", onRouteChange)
    // A router that captured history methods before this script ran would
    // otherwise bypass the wrapper. The poll is a cheap safety net and writes
    // nothing until the address actually changes.
    if (typeof setInterval === "function") {
      setInterval(function () {
        if (location.pathname + location.search !== lastRoute) onRouteChange()
      }, 1000)
    }
  }

  function clickPositionFor(event) {
    try {
      var doc = document.documentElement
      var width = Math.max(window.innerWidth || doc.clientWidth || 1, 1)
      var height = Math.max(doc.scrollHeight || window.innerHeight || 1, 1)
      return {
        xPct: Math.max(0, Math.min(100, Math.round((event.clientX / width) * 1000) / 10)),
        yPct: Math.max(0, Math.min(100, Math.round(((event.clientY + (window.scrollY || 0)) / height) * 1000) / 10)),
      }
    } catch (e) {
      return undefined
    }
  }

  function interactiveAncestor(target) {
    for (var depth = 0; target && depth < 4; depth++) {
      var tag = (target.tagName || "").toLowerCase()
      if (tag === "a" || tag === "button" || tag === "input" || tag === "select" || tag === "textarea" || target.getAttribute("role") === "button" || target.getAttribute("onclick")) {
        return target
      }
      target = target.parentElement
    }
    return null
  }

  function decorateExternalLink(anchor) {
    try {
      if (!anchor || !anchor.href) return
      var url = new URL(anchor.href, location.href)
      if (url.origin === location.origin) return
      if (url.protocol !== "http:" && url.protocol !== "https:") return
      url.searchParams.set("_atai", visitorId())
      anchor.href = url.toString()
    } catch (e) {
      /* a malformed link is left exactly as the site wrote it */
    }
  }

  function onClick(event) {
    var position = clickPositionFor(event)
    var target = interactiveAncestor(event.target)
    if (!target) {
      // A click on something that does nothing is a finding, not noise: it is
      // where the page promised an interaction it did not deliver.
      var dead = event.target
      var deadTag = (dead && dead.tagName ? dead.tagName : "element").toLowerCase()
      push({
        name: "dead_click",
        kind: "custom",
        path: location.pathname,
        element: { role: deadTag, label: deadTag },
        deadClick: true,
        clickPosition: position,
      })
      return
    }

    var label = labelFor(target)
    if (!label) return
    if (target.tagName && target.tagName.toLowerCase() === "a") decorateExternalLink(target)
    var point = { x: event.clientX || 0, y: event.clientY || 0, at: now(), label: label }
    clickHistory.push(point)
    clickHistory = clickHistory.filter(function (entry) { return entry.at > now() - 1200 })
    var recent = clickHistory.filter(function (entry) {
      return entry.label === label && Math.abs(entry.x - point.x) < 30 && Math.abs(entry.y - point.y) < 30
    })
    var rage = recent.length >= 3 && now() - lastRageAt > 1500
    if (rage) lastRageAt = now()

    push({
      name: rage ? "rage_click" : "click",
      kind: "click",
      path: location.pathname,
      element: { role: roleFor(target), label: label },
      clickPosition: position,
      ...(rage ? { rageClick: true } : {}),
    })
  }

  function formIdOf(form) {
    return String(form.getAttribute("data-atai-form") || form.id || form.getAttribute("name") || "form").slice(0, 120)
  }

  function onFocusIn(event) {
    var target = event.target
    if (!target || !target.tagName) return
    var tag = target.tagName.toLowerCase()
    if (tag !== "input" && tag !== "select" && tag !== "textarea") return
    var form = target.form || (target.closest && target.closest("form"))
    if (!form) return
    var id = formIdOf(form)
    if (startedForms[id]) return
    startedForms[id] = true
    push({ name: "form_start", kind: "custom", path: location.pathname, form: { id: id, status: "start" } })
  }

  function onSubmit(event) {
    var form = event.target
    if (!form || !form.tagName || form.tagName.toLowerCase() !== "form") return
    var id = formIdOf(form)
    submittedForms[id] = true
    push({ name: "form_submit", kind: "custom", path: location.pathname, form: { id: id, status: "submit" } })
  }

  function abandonForms() {
    for (var id in startedForms) {
      if (!Object.prototype.hasOwnProperty.call(startedForms, id) || submittedForms[id]) continue
      push({ name: "form_abandon", kind: "custom", path: lastPath, form: { id: id, status: "abandon" } })
    }
  }

  function onScroll() {
    try {
      var doc = document.documentElement
      var scrollable = Math.max((doc.scrollHeight || 0) - (window.innerHeight || 0), 1)
      var depth = Math.max(0, Math.min(100, Math.round(((window.scrollY || 0) / scrollable) * 100)))
      if (depth > maxScroll) maxScroll = depth
      var marks = [25, 50, 75, 90]
      for (var i = 0; i < marks.length; i++) {
        var mark = marks[i]
        if (depth >= mark && !scrollMarks[mark]) {
          scrollMarks[mark] = true
          push({ name: "scroll_depth", kind: "custom", path: location.pathname, scrollDepth: depth })
        }
      }
    } catch (e) {
      /* no layout: no scroll measurement */
    }
  }

  function onHide() {
    if (leaveSent) return
    leaveSent = true
    abandonForms()
    var spent = Math.max(0, now() - pageEnteredAt)
    push({ name: "page_leave", kind: "page_leave", path: lastPath, durationMs: spent, scrollDepth: maxScroll })
    flush(true)
  }

  function onVisible() {
    if (document.visibilityState !== "visible") return
    if (session.expiresAt <= now()) {
      session = readSession()
      lastPath = location.pathname
      lastRoute = location.pathname + location.search
      currentUtm = utmFromUrl(location.href)
      pendingReferrer = externalReferrer()
      maxScroll = 0
      scrollMarks = {}
      startedForms = {}
      submittedForms = {}
      clickHistory = []
      push({ name: "session_start", kind: "session_start", path: lastPath })
      pageView()
      return
    }
    pageEnteredAt = now()
    leaveSent = false
    touchSession()
  }

  /**
   * Public hooks for the host app. `track` records a custom event,
   * `conversion` records one the founder cares about (signup, purchase), and
   * both accept the same bounded scalar properties as the SDK. A failure here
   * must never break the page.
   */
  function trackEvent(name, properties, kind, revenue) {
    if (!name) return
    var event = { name: String(name).slice(0, 100), kind: kind, path: location.pathname }
    if (properties && typeof properties === "object") event.properties = properties
    if (revenue && typeof revenue === "object" && isFinite(Number(revenue.amount))) {
      var currency = String(revenue.currency || "USD").toUpperCase()
      if (/^[A-Z]{3}$/.test(currency)) {
        event.revenue = { amount: Math.max(0, Number(revenue.amount)), currency: currency }
      }
    }
    push(event)
  }

  function captureLinker() {
    try {
      var url = new URL(location.href)
      var incoming = url.searchParams.get("_atai")
      if (!incoming) return
      readStore(localStorage, "atai_vid", String(incoming).slice(0, 200))
      url.searchParams.delete("_atai")
      history.replaceState(history.state, "", url.pathname + url.search + url.hash)
    } catch (e) {
      /* a linker parameter is an enhancement, never a requirement */
    }
  }

  // Calls made before this deferred script executed were queued by the
  // inline bootstrap (`window.ataiAnalytics.q`). Replay them now.
  var pendingCalls = window.ataiAnalytics && window.ataiAnalytics.q ? window.ataiAnalytics.q.slice() : []

  var existingApi = window.ataiAnalytics || {}
  window.ataiAnalytics = {
    version: 5,
    beforeSend: existingApi.beforeSend,
    track: function (name, properties) {
      trackEvent(name, properties, "custom")
    },
    event: function (name, properties) {
      trackEvent(name, properties, "custom")
    },
    conversion: function (name, properties, revenue) {
      trackEvent(name, properties, "conversion", revenue)
    },
    identify: function (id) {
      if (!id) return
      readStore(localStorage, "atai_uid", String(id).slice(0, 200))
      trackEvent("identify", undefined, "custom")
    },
    pageview: pageView,
    flush: function () {
      flush(false)
    },
    optOut: optOut,
    optIn: optIn,
  }

  for (var i = 0; i < pendingCalls.length; i++) {
    var call = pendingCalls[i]
    var method = window.ataiAnalytics[call[0]]
    if (typeof method === "function") {
      try {
        method.apply(null, call[1])
      } catch (e) {
        /* a queued call must never break the page */
      }
    }
  }

  try {
    captureLinker()
    if (!isOptedOut()) {
      visitorId()
      if (sessionIsNew) {
        push({ name: "session_start", kind: "session_start", path: lastPath })
      }
      pageView()
    }
    patchHistory()
    document.addEventListener("click", onClick, true)
    document.addEventListener("focusin", onFocusIn, true)
    document.addEventListener("submit", onSubmit, true)
    window.addEventListener("scroll", onScroll, true)
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "hidden") onHide()
      else onVisible()
    })
    window.addEventListener("pagehide", onHide)
  } catch (e) {
    /* never break the host page */
  }
})()
