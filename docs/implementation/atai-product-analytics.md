# Product analytics — runtime, SDK and snippet

Status: implemented. Scope: measure what visitors do in an application Atai did
not build, and tell the founder what it means.

## Why this exists

Until now, a connected business was `measurement: "none"`. That was honest — we
did not host the site, so we could not count anything — but it left the founder
with an assessment of their copy and no idea what people actually did with it.
The rule that produced `none` was never "never measure"; it was "never invent a
number". This slice measures, and keeps the rule: a number appears only when a
visitor reported one.

## Shape

```
browser snippet ──┐
                  ├─→ toAnalyticsEvents ─→ analytics_events ─→ summariseProduct ─→ panel
runtime / SDK ────┘        (one normaliser)      (Mongo, 90d TTL)   (pure read model)
```

### The snippet — `public/atai-analytics.js`

One line, installed in `<head>`:

```html
<script defer src="https://atai.ink/atai-analytics.js" data-atai-key="atai_production_pk_…"></script>
```

It records a `session_start` once per 30-minute visit, a `page_view` (path +
referring host), a `page_view` for every client-side route change (it wraps
`pushState`/`replaceState` and listens for `popstate`), a `page_leave` with the
active time spent when the tab is hidden, and a `click` on a link, button or
field with the label a person would use (`aria-label` → `data-atai-label` →
`title` → text → tag). A same-origin referrer is treated as a direct visit, not
as acquisition. `window.ataiAnalytics.track(name, properties)` and
`.conversion(name, properties, revenue?)` record browser-side custom and
conversion events without a second script; revenue is sent in major units and
stored in minor units.

The snippet also carries the acquisition and interaction detail the first
version missed:

- **Attribution.** UTM parameters are read from the landing URL, the first
  touch is stored once (`atai_first_touch`), and every event carries the
  channel (`direct`, `organic`, `social`, `referral`, `paid`, `email`,
  `affiliate`, `campaign`) plus the full cleaned referrer URL. A cross-domain
  `_atai` linker parameter carries the visitor id to a second domain and is
  removed from the address bar after it is read.
- **Interaction quality.** Scroll depth at 25/50/75/90%, form start/submit,
  rage clicks (three rapid clicks on one target), dead clicks (no navigation
  or visible change), click coordinates for a heatmap, and an optional
  `beforeSend(event)` hook so the host can redact or drop an event.

It never records an input value, page content, a cookie, a user agent or an IP.
It sends nothing at all when the visitor sets Do Not Track, unless the site
owner passes `data-atai-dnt="ignore"`. Events are batched (20 or 5s) and sent
with `fetch(keepalive)`; on `pagehide` they go through `sendBeacon`, which is why
the key may travel in the body instead of an `Authorization` header. The leave
is sent once per page: a `visibilitychange` followed by `pagehide` does not
double-count the time.

### The collector — `POST /api/analytics/collect`

Public and CORS-open, because the app is on another origin. It is in
`PUBLIC_API_PREFIXES` so the session-cookie gate cannot 401 a stranger's
visitor. The trust model:

1. A **publishable** key identifies the project and nothing else. `kind:
   "publishable"` keys are issued as `atai_<env>_pk_<secret>` and their scopes
   are forced to `["analytics"]`. Scope alone cannot express the rest of the
   rule, because `analytics.summary` shares that scope, so the runtime also
   carries the key `kind` and `requireKeyKindAllows` refuses every publishable
   call except `analytics`/`track`. A key read out of page source therefore
   cannot call a provider, read a summary or spend a credit. A secret key is
   refused by the collector.
2. A publishable key may carry an origin allowlist (`allowedOrigins`). When it
   does, the collector refuses a request whose `Origin` is not an exact match
   with 403 — a key copied out of page source cannot be replayed on another
   site.
3. `projectId` and `environment` come from the key record, never from the body.
4. Coarse geography comes from the edge headers (`x-vercel-ip-country`,
   `x-vercel-ip-country-region`, `x-vercel-ip-city`). The IP is used only for
   the rate-limit bucket and is never stored.
5. A bot (crawler, monitor, link preview) is answered `accepted: 0` and stored
   as nothing — a crawler is not a customer, and counting it inflates every
   number the founder is asked to act on.
6. A malformed batch is a 422 the snippet drops. The collector never returns an
   error the host app has to handle.

### The normaliser — `lib/analytics/product/normalize.ts`

`lib/analytics/product/normalize.ts` is shared by the collector and the runtime
mapper so the two entry points cannot drift. A path is grouped by its shape
(`/orders/12345` → `/orders/:id`; uuid and long hex segments too), a click label
is collapsed and capped at 80 characters, a device is one of three coarse
classes, and an unrecognised `kind` becomes `custom` rather than being dropped.

`lib/analytics/product/attribution.ts` holds the acquisition rules: a referrer
URL is cleaned of credentials and sensitive query keys, UTM values are bounded
and source/medium are lower-cased, a channel is derived from the medium first
and the referrer host second, first touch is normalised once, geo is bounded,
revenue is stored in integer minor units, and a form/click/scroll value is
clamped. Both the snippet and the server path call the same rules; there is no
second interpretation of what "paid" or "$19.99" means.

The event body does not carry `channel`: the collector derives it from UTM and
the referrer. A browser-sent copy is accepted only for compatibility with older
snippets and is ignored, because the strict schema used to reject that copy and
silently drop every batch.

### The read model — `lib/analytics/product/summary.ts`

Pure: events in, `ProductSummary` out. Sessions (30-minute idle window from the
snippet), visitors, returning vs new, pages per visit, bounce rate, median visit
length, top pages with exit counts and median time, entry/exit pages, top
clicks, daily series, devices, referrers, direct traffic, the five most common
journeys, custom events, conversions — and `signals`.

The expanded read model adds channels (session and first touch), campaigns,
full referrer URLs, country/region/city rollups, revenue by currency with an
average order value, per-conversion counts and revenue, unique converters and
conversion rate, scroll depth, form completion and abandonment, rage/dead
clicks, a click heatmap and an intent band. Revenue is never summed across
currencies; a mixed-currency project gets one row per currency and no single
total.

`lib/analytics/product/insights.ts` adds the flow reads on top of the same
events: an ordered funnel (session or visitor scope), cohort retention by day
or week, a session timeline with an intent score, the previous-window comparison
and the filter predicate used by every read.

`signals` is the advising half. Each sentence carries the number that justifies
it ("/checkout is where people stop: 80% of the visits that reached it ended
there"), is offered only above three sessions, and is omitted rather than
guessed when the sample is thin.

`getProductAnalytics` reads newest-first with a 20,000-event cap and marks the
result `sampled: true` when the cap is hit, so a capped read is never presented
as exact.

### The surfaces

- `components/marketing/product-analytics.tsx` — the summary panel, rendered on
  `/business/<id>/growth` and on `/project/<id>/market`. With no sessions it
  shows how to install the collector, not a grid of zeroes.
- `/business/<id>/analytics` — the dedicated operate analytics workspace. It
  leads with the previous-window comparison, the plain-language signals, the
  funnel and cohort retention, then the full summary panel, entry/exit pages,
  referrer addresses, recent session timelines and the CSV export. The funnel
  follows the busiest entry page and the most common conversion until a
  `?funnel=page:/,event:signup` override is supplied; `?windowDays=7|30|90`,
  `?retention=day:7|week:6`, `?timeline=12` and `?scope=visitor` tune the rest.
- `/project/<id>/runtime/keys` — "Create browser key" issues the publishable key
  and shows the snippet.
- `lib/analytics/product/diagnostics.ts` — `collectorChecks()` turns the same
  summary into the analytics page's setup check. It separates "no page views"
  from "one page only", missing clicks, missing page-leave time, missing scroll
  and optional conversions, and `BusinessAnalyticsView` shows the card only
  when a core signal is missing. That is how a founder sees that one visit is
  a working snippet installed on one page, not a finished measurement.
- `lib/connected-business/guide.ts` — the downloaded brief (v1.6) is written
  for a coding agent. It maps every analytics method (`track`, `identify`,
  `summary`, `funnel`, `retention`, `timeline`, `query`, `health.check`) and
  every browser call (`track`, `conversion`, `identify`, `pageview`, `flush`,
  `optOut`, `optIn`), says what each is for, and tells the agent to build the
  read side behind the server key rather than stopping at page views.
- `/business/<id>/onboarding` — `SetupKeysCard` does the same for a connected
  business through `POST /api/businesses/[businessId]/analytics-key`
  (`runtime.keys.manage`), because the operate surface has no project settings
  page and the anchor project id must not reach the browser. The publishable
  key and the runtime key stay hidden behind Generate/Show, each with an
  explain dialog, and sit below the downloadable integration brief.
- `GET /api/projects/[id]/analytics` — owner-scoped summary, with
  `compare=1`, `funnel=page:/,event:signup`, `retention=week:6`,
  `timeline=25` and the shared filters. `format=csv` is the raw export, capped
  at 5,000 rows.
- `GET /api/businesses/[businessId]/analytics` — the same read through the
  anchor project, authorised by `growth.read`, so the anchor id never reaches
  the browser.
- The SDK (`packages/atai-sdk` 1.1.1) exposes `atai.analytics.track({ events })`,
  `.identify()`, `.summary({ windowDays })`, `.funnel()`, `.retention()`,
  `.timeline()` and `.query()` over the same event shape and read model, so
  server code and the browser report into the same numbers. The summary result
  includes conversions, custom events, direct sessions, median session length,
  channels, campaigns, geo, revenue and the full journey/click/page detail the
  panel uses.

## What the founder sees

These screenshots were shared by one of our first users as a way of
appreciating the work. Thank you. The figures in these example views are
illustrative; the point is the shape of the read, not the size of the numbers.
The public version of this guide is at `/docs/analytics`.

The surface answers four questions in the order a founder usually asks them:
is the business moving, where did the traffic come from, who is arriving and
what do they do, and where does engagement break down.

### 1. At a glance — is the business moving?

![At a glance dashboard showing visits, visitors, page views, conversion, median visit, one-page exits, pages per visit and revenue compared with the previous 30 days](../../public/landing-images/analytics-at-a-glance.webp)

The first screen is a comparison, not a pile of totals. Every card shows the
current window and the same-length window before it, so a founder can see
whether visits, visitors, page views, conversion, visit length, one-page exits,
pages per visit and revenue are improving or slipping. The small sparklines
show the direction inside the window.

Use it for a weekly check-in, or as the first screen after a launch.

### 2. Traffic over time and where visits come from

![Traffic over time chart and a donut chart grouping sessions by direct, referral, organic search and social media](../../public/landing-images/analytics-traffic.webp)

The traffic chart separates page views, visits and visitors per day. The
latest day is compared with the day before, so a sudden change is visible
without doing arithmetic. The source view groups sessions by channel,
referrer or device, whichever the top selector is set to, and names the top
referrer.

Use it to see whether a post, campaign, search result or referral actually
changed the traffic, and which source did it.

### 3. Audience and paths — who arrives, and where they go next

![Where they are globe map with located visitors, top countries and visitor share](../../public/landing-images/analytics-audience-paths.webp)

The audience view starts with geography: which countries the located visitors
come from and how the share is split. Alongside it, the same read model carries
where visitors land, the routes they take and the events the application
records, so the map is not the whole story. A country is context; the path and
event detail is what tells a founder what to change.

Use it to find the pages, countries and steps that deserve more attention.

### 4. Engagement detail — how far people read and where they stop

![Engagement detail with an intent score and scroll depth by page, including median and per-session scroll percentages](../../public/landing-images/analytics-engagement.webp)

Engagement detail shows how far people read, which forms they finish, where
they get stuck and the zones they press most. The intent score summarises the
scored sessions; scroll depth by page shows whether a page is being read or
abandoned early. The same surface carries form abandonment, rage/dead clicks
and the click heatmap.

Use it to improve a page that gets traffic but not the action the founder
wanted.

### How to read them in order

1. Start with **At a glance** to see whether the direction is healthy.
2. Open **Traffic over time** to explain a change by source and day.
3. Use **Audience and paths** to see which countries, pages and routes are
   involved.
4. Finish with **Engagement detail** to find the page or step that is losing
   people.

Customer insights is a separate Scale capability layered on the same events:
cohort retention, activation correlation, health segments, at-risk people and
timelines. A plan without it gets a plain locked card, not a preview of the
report.

## What is deliberately not here

- **No automatic per-person identity.** A `visitorId` is a random id in
  `localStorage`; nothing links it to an Atai account, and no IP, user agent or
  cookie is stored. An application may send its own opaque `userId` to join a
  browser visitor to a server conversion, but Atai never derives one. Per-user
  funnels are not built yet.
- **Consent belongs to the application owner.** The snippet and SDK are
  collection tools, not a consent manager. Before either collects anything, the
  founder must have the privacy notice and any end-user consent or other lawful
  basis their jurisdiction requires; installing the snippet is their
  representation that they do. Atai does not obtain or verify that consent. The
  snippet exposes `optOut()`/`optIn()` and respects DNT, and server-side sends
  must stop when consent is withdrawn.
- **No third-party analytics.** Events stay in `analytics_events`; there is no
  external key to configure and nothing to leak.
- **No chat/message conversation analytics.** Chat transcripts are not product
  events and are not read by this pipeline.
- **No GPC / consent-manager integration.** The snippet exposes `optOut()` /
  `optIn()` and honours DNT, but Atai does not integrate with a consent
  management platform or read Global Privacy Control signals. Consent remains
  the application owner's responsibility.
- **No data-deletion API.** Events expire with the 90-day TTL; there is no
  per-person deletion endpoint.
- **No real-time streaming.** Reads are pull-based. There is no websocket or
  server-sent event feed.
- **The rate limit is in-process.** `checkRateLimit` is a per-instance bucket,
  so the collector's 240 req/min is a best-effort brake, not a distributed
  quota. A real abuse defence belongs at the edge.
- **Retention is the existing 90-day TTL** on `analytics_events`. Nothing reads
  further back, and the read window is capped at 90 days.
- **A business browser key cannot be revoked from the business surface yet.**
  `GET /api/businesses/[businessId]/analytics-key` lists them; revocation runs
  through the project surface's key management.

## Verification

- `lib/analytics/product/normalize.test.ts` — grouping, bot detection, device,
  referrer host.
- `lib/analytics/product/attribution.test.ts` — referrer cleaning, UTM,
  channel, first touch, geo, revenue, PII keys and origin allowlists.
- `lib/analytics/product/collector-script.test.ts` — the snippet runs in a
  sandbox: session start, page view, same-origin referrer as direct, UTM and
  first touch, browser `track`/`conversion` with revenue, click label, forms,
  rage clicks, scroll marks, `beforeSend`, SPA route change, hidden tab, Do Not
  Track, and no identifying data in the payload.
- `lib/analytics/product/summary.test.ts` and
  `summary.insights.test.ts` — sessions, bounce, stop page, journeys, clicks,
  devices, referrers, direct traffic, median visit, returning visitors,
  conversions, channels, campaigns, geo, revenue, forms, friction, intent,
  window filtering, sampled flag.
- `lib/analytics/product/insights.test.ts` — ordered funnels (session and
  visitor scope), retention cohorts, timeline order and intent, filters and
  comparison nulls.
- `lib/runtime/auth/authorize.test.ts` — publishable keys may call only
  `analytics`/`track`, even when their scopes would otherwise allow the call.
- `lib/runtime/router/router.test.ts` — the router refuses a publishable key for
  every other capability/operation.
- `app/api/analytics/collect/route.test.ts` — CORS, publishable-only, origin
  allowlist, edge geography, project scoping, bot drop, 429, 422.
- `app/api/projects/[id]/analytics/route.test.ts` — ownership, filters,
  comparison, funnel and CSV.
- `app/api/businesses/[businessId]/analytics/route.test.ts` — member
  authorisation, anchor resolution, 404 and business-named CSV.
- `app/api/businesses/[businessId]/analytics-key/route.test.ts` — permission and
  publishable-only issuance.
- `components/marketing/product-analytics.test.tsx` — empty state vs measured
  state vs sampled, with time, direct traffic and conversions.
- `packages/atai-sdk/tests/analytics.test.ts` — the SDK wire body, batch
  validation, full summary parsing and malformed-response rejection.
