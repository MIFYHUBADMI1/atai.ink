# Product analytics: what your visitors do

A launch is not the finish line. Atai records the visits, paths, sources and
engagement that matter, then puts them in one readable workspace. You can see
whether the site is doing its job without stitching together a separate
analytics tool.

> These screenshots were shared by one of our first users as a way of
> appreciating the work. Thank you. The figures in these example views are
> illustrative; the point is the shape of the read, not the size of the numbers.

The surface answers four questions in the order a founder usually asks them:
is the business moving, where did the traffic come from, who is arriving and
what do they do, and where does engagement break down.

## At a glance — is the business moving?

![At a glance dashboard showing visits, visitors, page views, conversion, median visit, one-page exits, pages per visit and revenue compared with the previous 30 days](/landing-images/analytics-at-a-glance.webp)

The first screen is a comparison, not a pile of totals. Every card shows the
current window and the same-length window before it, so you can see whether
visits, visitors, page views, conversion, visit length, one-page exits, pages
per visit and revenue are improving or slipping. The small sparklines show the
direction inside the window.

Use it for a weekly check-in, or as the first screen after a launch.

## Traffic over time and where visits come from

![Traffic over time chart and a donut chart grouping sessions by direct, referral, organic search and social media](/landing-images/analytics-traffic.webp)

The traffic chart separates page views, visits and visitors per day. The latest
day is compared with the day before, so a sudden change is visible without
doing arithmetic. The source view groups sessions by channel, referrer or
device, whichever the top selector is set to, and names the top referrer.

Use it to see whether a post, campaign, search result or referral actually
changed the traffic, and which source did it.

## Audience and paths — who arrives, and where they go next

![Where they are globe map with located visitors, top countries and visitor share](/landing-images/analytics-audience-paths.webp)

The audience view starts with geography: which countries the located visitors
come from and how the share is split. Alongside it, the same read model carries
where visitors land, the routes they take and the events the application
records, so the map is not the whole story. A country is context; the path and
event detail is what tells you what to change.

Use it to find the pages, countries and steps that deserve more attention.

## Engagement detail — how far people read and where they stop

![Engagement detail with an intent score and scroll depth by page, including median and per-session scroll percentages](/landing-images/analytics-engagement.webp)

Engagement detail shows how far people read, which forms they finish, where
they get stuck and the zones they press most. The intent score summarises the
scored sessions; scroll depth by page shows whether a page is being read or
abandoned early. The same surface carries form abandonment, rage/dead clicks
and the click heatmap.

Use it to improve a page that gets traffic but not the action you wanted.

## What the numbers mean

| Number | What it counts |
| --- | --- |
| Visits | Sessions in the selected window. A session starts when someone arrives and ends after 30 minutes of inactivity. |
| Visitors | Distinct people Atai can tell apart. A returning browser is counted once in the window. |
| Page views | Every page shown, including client-side route changes in a single-page app. |
| Converted | Sessions that completed a conversion event you recorded. |
| Median visit | The middle visit length. It is less distorted by one very long visit than an average. |
| Leave after one page | Sessions that ended on the page they entered. |
| Median pages / visit | The middle number of pages a session viewed. |
| Revenue | The value of conversion events you sent, grouped by currency. Atai never adds different currencies together. |
| Channel | Where a session came from: direct, organic search, social, referral, paid, email, affiliate or campaign. |
| Intent | A score built from the actions in a session: pages read, depth of reading, clicks, forms and conversions. |

A number appears only when a visitor reported it. If nothing has been recorded,
the panel shows an install step instead of a grid of zeroes.

## How the data gets there

You have three ways to report events:

1. **Browser snippet.** Add one script to the page. It records page views, route
   changes, clicks, scroll depth, form starts and submits, and page-leave time.
   It also records attribution and, where the browser allows it, coarse
   geography.
2. **Publishable key.** The snippet uses a browser-safe publishable key. That
   key can only record analytics; it cannot read a summary, call a provider or
   spend a credit.
3. **Server SDK.** Use `@atai-group/sdk` with a secret runtime key when a
   conversion happens on the server. `track`, `identify`, `summary`, `funnel`,
   `retention`, `timeline` and `query` all read the same event model.

See the [Runtime API, SDK & API keys guide](/docs/runtime-api) for the exact
calls, key types and safety rules.

The snippet stores no cookie, no IP address, no user agent and no input value.
It honours Do Not Track by default. You remain responsible for your visitors'
privacy notice and any consent your jurisdiction requires; Atai does not obtain
or verify that consent for you.

## Read the four views in order

1. Start with **At a glance** to see whether the direction is healthy.
2. Open **Traffic over time** to explain a change by source and day.
3. Use **Audience and paths** to see which countries, pages and routes are
   involved.
4. Finish with **Engagement detail** to find the page or step that is losing
   people.

## Customer insights is a separate step

Customer insights is a Scale capability layered on the same events. It adds
cohort retention, activation correlation, health segments, at-risk people and
person timelines. A plan without it gets a plain locked card and a link to the
plans page, not a preview of the report.

## Where to find it

- **Connected business:** Analytics in the business rail.
- **Built app:** Analytics in the project workspace.
- **Portfolio:** All analytics from the main workspace, which combines every
  application you can access.

Related reading: the [Growth & marketing playbook](/docs/growth-marketing) and
the [Runtime API, SDK & API keys guide](/docs/runtime-api).
