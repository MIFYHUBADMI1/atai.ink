# Analytics fix brief — atai.ink

ATAI · generated 2027-01-01 12:20:01 UTC · last 30 days · 39 sessions · 31 visitors

## Coding Agent Guardrails

You are fixing observed UI/UX friction on a live product. Read these before you change anything.

- Fix only the interface problems listed below: layout, copy, hit targets, focus and hover states, empty states, error states and the interaction flow around them.
- Do not change authentication, sessions, sign-in, permissions or access checks.
- Do not change database schemas, migrations, or the shape of any stored record.
- Do not change billing, credits, pricing, plans or entitlement logic.
- Do not change analytics collection: keep the snippet, the SDK calls, event names, properties and the collector contract exactly as they are.
- Do not change public API contracts or environment variables.
- Do not add dependencies. Prefer the smallest diff in the existing components.
- Keep the existing tests green; add a test only where the fix cannot be observed by one.
- If a fix would require any of the above, stop and report it instead of making the change.

## Sample confidence — Directional trends (Directional sample (39 visits))

Rates hold their shape, but one session can still move a page's percentage. Severe friction and high-exit pages are worth acting on now.

## What the data says

- Sessions: 39 · visitors: 31 (24 new, 7 returning)
- Page views: 58 · 1.5 pages per session
- Leave after one page: 79%
- Conversion rate: 0% (0 unique converters)
- Median session: 11s
- Devices: desktop 77% · mobile 23%
- Channels: direct 89% · organic 5% · social 5%
- Referrers: www.facebook.com 2 · vercel.com 1 · www.google.com 1
- Countries: SG 17 · UG 6 · IN 3
- Scroll depth: 100% average over 89 samples
- Intent: 4/100 average (high 0 · medium 1 · low 30)

## How people move

- Journeys: / (13 sessions); /login (5 sessions); /dashboard → /login (3 sessions); /blog/:id (2 sessions); / → /dashboard → /business/:id (1 session)
- Entry pages: / 14 · /login 6 · /dashboard 4
- Exit pages: / 13 · /login 8 · /blog/:id 2
- Most viewed: / (17, 13s median) · /login (9, 7s median) · /dashboard (7, 2s median)

## Issues to fix

### 1. Dead clicks on “div”

- Page: `/business/:id/seo-conversion-audit`
- Evidence: 5 dead clicks on div at /business/:id/seo-conversion-audit in the last 30 days.
- What it means: A dead click is a press on something that is not a control — a styled box, an image, or a label that looks like a link.
- Fix: Either make the element act (a real link or button, with a focus state) or stop it looking interactive. Do not attach a handler to a decorative element just to satisfy the metric.

### 2. Dead clicks on “div”

- Page: `/`
- Evidence: 3 dead clicks on div at / in the last 30 days.
- What it means: A dead click is a press on something that is not a control — a styled box, an image, or a label that looks like a link.
- Fix: Either make the element act (a real link or button, with a focus state) or stop it looking interactive. Do not attach a handler to a decorative element just to satisfy the metric.

### 3. Dead clicks on “div”

- Page: `/business/:id/analytics`
- Evidence: 3 dead clicks on div at /business/:id/analytics in the last 30 days.
- What it means: A dead click is a press on something that is not a control — a styled box, an image, or a label that looks like a link.
- Fix: Either make the element act (a real link or button, with a focus state) or stop it looking interactive. Do not attach a handler to a decorative element just to satisfy the metric.

### 4. “/” ends too many visits

- Page: `/`
- Evidence: 13 sessions ended here — 76% of its 17 views.
- What it means: Visitors arrive and leave without going deeper. Usually the next step is missing, the page asks for work without a clear reward, or a submit leaves the visitor on a blank screen.
- Fix: Give the page one obvious next action above the fold. If it is a form result, confirm what happened and offer the next step instead of an empty page. If the page is a landing page, make the call to action unambiguous.

### 5. Visitors drop between “/” and “dead_click”

- Page: `/`
- Evidence: 12 sessions of 14 (86%) did not reach “dead_click”.
- What it means: The work or confusion happens at “/”, before the step that is lost.
- Fix: Reduce the work at “/”: fewer fields, clearer labels, inline validation and a visible progress cue. Check the error state when the action fails — a silent failure reads as an ignored click.

### 6. “/login” ends too many visits

- Page: `/login`
- Evidence: 8 sessions ended here — 89% of its 9 views.
- What it means: Visitors arrive and leave without going deeper. Usually the next step is missing, the page asks for work without a clear reward, or a submit leaves the visitor on a blank screen.
- Fix: Give the page one obvious next action above the fold. If it is a form result, confirm what happened and offer the next step instead of an empty page. If the page is a landing page, make the call to action unambiguous.

### 7. Few visitors come back

- Page: `/`
- Evidence: 0 of 31 visitors from the 2026-12-28 cohort returned in the next week.
- What it means: A first visit rarely turns into a second. People found what they needed once, or nothing asked them to return.
- Fix: End the first session with a reason to come back (saved work, a clear next step, an optional reminder) and make the returning state — empty states, saved items, history — worth opening.

### 8. Most visits end on the first page

- Page: `/`
- Evidence: 79% of 39 sessions left after a single page view.
- What it means: The first screen does not answer what the visitor came for, or the path forward is not visible without scrolling.
- Fix: Make the first screen name the offer, show the next action and load fast on a phone. If the entry page is a landing page, put one call to action above the fold and repeat it once further down.

## Verification

- Re-read the same window after the fix; the signal that raised the issue must fall (rage/dead clicks to zero, the page's exit rate below half, the funnel step's loss below 40%, the form's completion above half).
- Check the flow on a phone as well as a desktop.
- Confirm nothing else moved: the snippet and SDK calls are unchanged, sign-in still works, and the existing test suite passes.

## Provenance

This brief was built in the browser from this window's recorded events. No model call, no credits, and every number above was reported by the collector.
