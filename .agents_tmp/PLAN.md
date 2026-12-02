# 1. OBJECTIVE

Add an **Analytics fix brief** to the connected-business analytics workspace, and make that brief the thing the founder acts on each week.

The workspace already measures friction, drop-off, entry/exit pages, busiest pages, most-pressed elements, retention, revenue and per-session journeys. It does not turn that evidence into a downloadable, agent-ready fix plan, and its "What this means" copy makes confident claims from tiny samples ("people are exploring, not bouncing" at 9.3 pages per visit, "direct brings the most visits (6)") that the traffic does not support. The goal is:

* a **Download fix brief** button that builds a Markdown brief in the browser from the same live analytics snapshot the page is showing;
* a **weekly prompt** on the analytics page that offers the brief whenever the founder has not downloaded it for the current week;
* a brief that carries the real evidence — rage/dead clicks by target, exit pages, the biggest funnel drop-off, busiest pages, most-pressed elements, form/scroll friction, revenue, retention and representative session traces — plus an ordered task list a founder or a coding agent can execute;
* honest "What this means" signals that state the sample size and never turn a small window into a trend.

# 2. CONTEXT SUMMARY

**Surface.** `/business/[businessId]/analytics` (`app/business/[businessId]/analytics/page.tsx`) renders `PageHero` + `BusinessAnalyticsLive` (`components/connected-business/business-analytics-live.tsx`). The live component polls `/api/businesses/[businessId]/analytics` every 15s and holds `{ summary, comparison, funnel, retention, timeline }` in state; it passes them to `BusinessAnalyticsView` (`components/connected-business/business-analytics.tsx`), which renders every card in the screenshots: At a glance ("What this means"), Busiest pages, Most pressed elements, Where they drop off, Entry/exit/referrers, Engagement detail and Recent sessions.

**Read model.** `lib/analytics/product/summary.ts` builds `ProductSummary` (including `signals`, `engagement.topRageTargets`, `engagement.topDeadTargets`, `topPages`, `topClicks`, `entryPages`, `exitPages`, `referrerUrls`, `forms`, `scroll`, `revenue`). `lib/analytics/product/insights.ts` builds `ProductFunnel`, `ProductRetention` and `ProductTimelineSession[]`. `lib/analytics/product/diagnostics.ts` (`collectorChecks`, `missingCollectorSignals`) already diagnoses a partial install.

**Existing pattern to mirror.** `lib/connected-business/seo-fix-brief.ts` + `components/connected-business/seo-brief-download.tsx` build and download a Markdown brief entirely in the browser, with no model call and no credit charge. The analytics brief should use the same shape.

**Constraints.**
* The brief must be generated from the same snapshot the page is showing, so it updates with the 15s poll; do not add a second analytics read or a model call.
* Never include `visitorId`, `userId` or `sessionId` in the brief. Label sessions by order and time only.
* The suite runs in `node`; UI assertions use `renderToStaticMarkup`. Modal copy must be testable without a DOM (extract it to a pure function, like `describeSeoBudget`).
* localStorage is the existing per-business persistence pattern (`seoPlanStorageKey`, `SeoAnalysisPanel`); `resetClientSession()` clears browser storage on account change.
* `ProductSummary` is shared by the build surface (`ProductAnalyticsPanel`), so the signal fix affects both surfaces.

# 3. APPROACH OVERVIEW

1. **Fix the honesty of `productSignals` first.** Add a median-pages-per-visit metric and a minimum sample size for interpretive claims; remove "people are exploring, not bouncing"; stop calling "direct" a channel conclusion. Add a low-sample caveat. This fixes both the analytics workspace and the build project panel.
2. **Add a pure brief generator** `lib/analytics/product/fix-brief.ts`: `buildAnalyticsFixBrief(input)` returns Markdown, and `analyticsFixBriefFilename(hostname, generatedAt)` returns the filename. It is deterministic, bounded, privacy-safe and tested with fixtures.
3. **Add a pure weekly-cadence helper** `lib/client/analytics-brief-preference.ts`: read/write `{ lastPromptedAt, lastDownloadedAt }` in localStorage per business, and a pure `shouldPromptAnalyticsBrief(state, now)`.
4. **Add the client UI**: a `Download fix brief` button and an `AnalyticsFixBriefDialog` with a pure `describeAnalyticsBriefPrompt(...)` copy function.
5. **Wire it into the page**: `BusinessAnalyticsLive` receives `businessId`, `businessName`, `hostname` and `windowDays`; it shows the dialog once a week when there is data, and passes the brief context down to `BusinessAnalyticsView` so the At a glance card renders the download button.
6. **Tests + docs.**

Why this approach: it reuses the live snapshot (so the brief is always current), mirrors the proven SEO brief pattern, keeps the modal decision testable and local, and fixes the misleading copy at its single source.

# 4. IMPLEMENTATION STEPS

### Step 1 — Make `productSignals` sample-aware and honest
**Goal:** No more "people are exploring, not bouncing" or "direct brings the most visits" from a handful of visits.
**Method:**
* In `lib/analytics/product/summary.ts`:
  * Add `medianPagesPerSession: number` to `ProductSummary`; compute it from the per-session page-view counts already collected in the session loop (`views.length`), using the existing `median()` helper.
  * Add `const MIN_SESSIONS_FOR_TREND = 20`.
  * In `productSignals`, when `sessions < MIN_SESSIONS_FOR_TREND`, prepend: `Only ${sessions} visit(s) in this window — treat these findings as hints, not a trend.`
  * Replace the `pagesPerSession >= 2.5` branch: only when `sessions >= MIN_SESSIONS_FOR_TREND`, and say `Visitors open about ${medianPagesPerSession} pages per visit (median) in this window.` — no "exploring, not bouncing".
  * Keep the bounce-rate signal (it is a measured rate) as the sole branch when the sample is small.
  * Gate the channel signal on `sessions >= MIN_SESSIONS_FOR_TREND` and a meaningful share (`channel.sessions >= max(10, round(sessions * 0.25))`). Special-case `direct`: `${n} of ${sessions} visits have no recorded referrer — typed, bookmarked or untracked traffic, not a channel to optimise.` Otherwise: `${channel.channel} is the largest recorded source in this window (${n} of ${sessions} visits).`
  * Gate the referrer signal on `sessions >= MIN_SESSIONS_FOR_TREND` and `referrers[0].sessions >= 10`; phrase it as "The largest external referrer is …".
  * Keep the worst-exit, front-door, most-pressed and journey signals (they are factual and already carry their number).
  * Raise the slice cap from 5 to 6 so the caveat does not crowd out the strongest finding.
* In `components/connected-business/business-analytics.tsx` and `components/marketing/product-analytics.tsx`, add one muted line under the "What this means" heading: `Based on ${summary.sessions} visits over the last ${summary.windowDays} days.` This gives every claim its sample.
**Reference:** `lib/analytics/product/summary.ts` (`ProductSummary`, `summariseProduct`, `productSignals`), `components/connected-business/business-analytics.tsx` (AtAGlance), `components/marketing/product-analytics.tsx` (ProductAnalyticsPanel).

### Step 2 — Carry page-leave duration into the session timeline
**Goal:** The brief can say how long a visitor stayed on a page before leaving it, like the trace the founder pasted.
**Method:** Add `durationMs?: number` to `ProductTimelineEvent` in `lib/analytics/product/insights.ts` and include it in `buildTimeline`'s event mapping. It is additive and does not change existing consumers.
**Reference:** `lib/analytics/product/insights.ts` (`ProductTimelineEvent`, `buildTimeline`).

### Step 3 — Build the pure analytics fix brief
**Goal:** One deterministic Markdown document that a founder can read and a coding agent can execute.
**Method:** Add `lib/analytics/product/fix-brief.ts`:
* `AnalyticsBriefInput { businessName; siteUrl?; hostname?; windowDays; generatedAt?; summary: ProductSummary; comparison?: ProductComparison | null; funnel?: ProductFunnel | null; retention?: ProductRetention | null; timeline?: ProductTimelineSession[] }`.
* `buildAnalyticsFixBrief(input): string` with these sections, bounded (max ~10 rows/sessions per table, max 40 events per session):
  1. **Header** — business, site, window, generated time, and a data-confidence line (`sessions`, `totalEvents`, `sampled`, last event).
  2. **Data quality first** — `collectorChecks(summary)`; if any core signal is missing, say the instrument must be fixed before the rest of the brief can be trusted, and repeat each check's `detail`.
  3. **What this means** — the fixed `summary.signals`, plus the sample size.
  4. **Traffic and acquisition** — visits, visitors, new/returning, page views, median visit, bounce; channels, referrers, direct, campaigns, devices, countries.
  5. **Where visits start and end** — `entryPages` and `exitPages` tables with counts and share.
  6. **Busiest pages** — `topPages` with views, visitors, exits and exit rate; call out the page with the highest exit rate above the sample floor.
  7. **Most pressed elements** — `topClicks` with label, path and count.
  8. **Friction** — rage clicks and dead clicks grouped by target (`topRageTargets`, `topDeadTargets`) with label, path and count; then forms (started/submitted/abandoned/errors), scroll depth by page, and the heatmap summary.
  9. **Where they drop off** — the funnel steps with reached, share of first, lost and drop-off rate; name the worst step.
  10. **Retention** — cohorts and the period-1/period-2 rates.
  11. **Revenue and conversions** — by currency, conversion rate, average order value, conversion events. Never sum across currencies.
  12. **Recent session traces** — for up to 10 sessions, a compact ordered trace with time, event, path and (for page-leave) duration; no visitor/user/session ids. Add the session's channel and intent score.
  13. **What to fix, in order** — a `buildFixTasks(input)` list (instrumentation first, then friction, then drop-off, then conversion, then acquisition), each with **Why**, **Evidence**, **What to do**, **Acceptance**, **Verify**. Tasks come from:
      * missing collector signals;
      * top rage/dead targets ("make it respond or make it look non-interactive");
      * the worst exit page ("add a next step or fix the page");
      * the worst funnel drop-off ("inspect the transition");
      * the top pressed element that is not a conversion;
      * forms with abandonment/errors;
      * low scroll depth on a busy page;
      * retention ("give visitors a reason to return");
      * direct traffic with no referrers ("tag acquisition");
      * a low-sample window ("collect at least 20 visits before treating this as a trend").
  14. **Acceptance checklist** and **What to report back**, mirroring the SEO brief.
* `analyticsFixBriefFilename(hostname, generatedAt)` → `analytics-fix-brief-<safe-host>-<YYYY-MM-DD>.md`, reusing the safe-host rules from the SEO filename.
* Use the same Markdown helpers as `seo-fix-brief.ts` (`table`, `bullets`, `numbered`, `pct`, `date`, `duration`). Keep every number traceable to the input; no invented advice.
**Reference:** new `lib/analytics/product/fix-brief.ts`; pattern from `lib/connected-business/seo-fix-brief.ts`.

### Step 4 — Weekly prompt preference (pure + storage)
**Goal:** The prompt appears once a week, not on every visit, and stops nagging for a week after a download.
**Method:** Add `lib/client/analytics-brief-preference.ts`:
* `const ANALYTICS_BRIEF_WEEK_MS = 7 * 24 * 60 * 60 * 1000`.
* `analyticsBriefStorageKey(businessId)` → `atai:analytics-brief:${businessId}`.
* `readAnalyticsBriefState(businessId)` → `{ lastPromptedAt?, lastDownloadedAt? }`; tolerate blocked/corrupt storage (return `{}`).
* `markAnalyticsBriefPrompted(businessId, at)` and `markAnalyticsBriefDownloaded(businessId, at)`; swallow storage errors.
* `shouldPromptAnalyticsBrief(state, now, weekMs = ANALYTICS_BRIEF_WEEK_MS): boolean` → false if `lastDownloadedAt` or `lastPromptedAt` is within the week; true otherwise. Pure and unit-tested.
**Reference:** new file; pattern from `lib/connected-business/seo-action-plan.ts` (`seoPlanStorageKey`) and `SeoAnalysisPanel`'s effect.

### Step 5 — Download button and dialog
**Goal:** One action used by both the page and the weekly prompt, plus a prompt that names what the brief will fix.
**Method:** Add `components/connected-business/analytics-fix-brief.tsx` (`"use client"`):
* `downloadAnalyticsFixBrief(input)` — builds the brief, triggers a Blob download, calls `markAnalyticsBriefDownloaded`, and shows a `sonner` success/error toast. Returns `true` on success.
* `AnalyticsFixBriefButton({ input })` — the `Download` outline button, mirroring `SeoBriefDownloadButton`.
* `describeAnalyticsBriefPrompt(summary)` — pure copy: eyebrow, title, lead, 2–4 data bullets (rage/dead counts, worst exit page, biggest drop-off, missing signals), CTA label. Testable without a DOM.
* `AnalyticsFixBriefDialog({ open, onOpenChange, input })` — `Dialog` with the copy, a `Download fix brief` CTA and `Not now`; on download, close the dialog.
* Copy direction: "Fix what your analytics found" / "Download the fix brief and follow it — or hand it to your coding agent. It lists the friction, the pages where visits end, the biggest drop-off and the sessions behind them."
**Reference:** new `components/connected-business/analytics-fix-brief.tsx`; `components/ui/dialog` pattern from `seo-budget-dialog.tsx`; `components/ui/button` pattern from `seo-brief-download.tsx`.

### Step 6 — Wire the button and the weekly prompt into the page
**Goal:** The button is visible at the top of the analytics workspace, and the prompt opens at most once a week when there is data.
**Method:**
* `app/business/[businessId]/analytics/page.tsx`: pass `businessId={business.id}`, `businessName={business.name}`, `hostname={hostname}` and `windowDays={summary.windowDays}` to `BusinessAnalyticsLive`.
* `components/connected-business/business-analytics-live.tsx`: accept those props; build the `AnalyticsBriefInput` from `data` + context; render `<AnalyticsFixBriefDialog>` and manage `open`. On mount (once), if `data.summary.sessions > 0`, read the preference and call `shouldPromptAnalyticsBrief`; when true, `markAnalyticsBriefPrompted` and open the dialog. Do not re-check on every poll.
* `components/connected-business/business-analytics.tsx`: add optional `brief` context props (`businessId`, `businessName`, `hostname`) and render `<AnalyticsFixBriefButton input={...}>` in the At a glance `actions` row next to `Export CSV`. Build the input from the current `summary`, `comparison`, `funnel`, `retention`, `timeline`.
* Keep the build surface unchanged for now; `ProductAnalyticsPanel` only benefits from the signal fix.
**Reference:** `app/business/[businessId]/analytics/page.tsx`, `components/connected-business/business-analytics-live.tsx`, `components/connected-business/business-analytics.tsx`.

### Step 7 — Tests
**Goal:** The honest signals, the brief, the cadence and the UI are pinned.
**Method:**
* `lib/analytics/product/summary.test.ts` (extend): low-sample window produces the caveat and no "exploring" / "direct brings the most" claim; a 20+ visit window produces the median-pages signal; a direct-heavy window says "no recorded referrer"; `medianPagesPerSession` is correct when one session is much longer.
* `lib/analytics/product/fix-brief.test.ts` (new): the brief contains the friction targets, exit pages, funnel drop-off, busiest pages, most-pressed elements, revenue, a session trace with a page-leave duration, and the ordered tasks; it never contains `visitorId`/`userId`/`sessionId`; the filename is safe.
* `lib/client/analytics-brief-preference.test.ts` (new): `shouldPromptAnalyticsBrief` — never prompted → true; prompted 3 days ago → false; prompted 8 days ago → true; downloaded 3 days ago → false; downloaded 8 days ago → true.
* `components/connected-business/business-analytics.test.tsx` (extend): the At a glance card renders "Download fix brief" when there are sessions; `describeAnalyticsBriefPrompt` returns the rage/dead/drop-off copy.
* `components/connected-business/business-analytics-live.test.tsx` (extend): the static render still has no `/project/` link and still shows the live bar.
**Reference:** the listed test files.

### Step 8 — Docs
**Goal:** The new surface is discoverable.
**Method:** Add a short section to `docs/implementation/atai-product-analytics.md` describing the fix brief, the weekly prompt and the sample-size rule. Do not add a new top-level doc.
**Reference:** `docs/implementation/atai-product-analytics.md`.

# 5. TESTING AND VALIDATION

**Automated**
* `npx tsc --noEmit`
* `npx vitest run`
* `npm run lint` (zero errors; existing warnings acceptable)

**What success looks like**
* With fewer than 20 visits, "What this means" starts with "Only N visits… treat these as hints", and never says "people are exploring, not bouncing" or "direct brings the most visits".
* With a large window, the signal uses the median pages per visit and names the largest source honestly.
* The analytics page shows a **Download fix brief** button in the At a glance card; clicking it downloads `analytics-fix-brief-<host>-<date>.md` with no model call and no credit charge.
* Opening the analytics page for the first time (with visits) opens the weekly prompt; dismissing or downloading suppresses it for 7 days; after 7 days it returns.
* The downloaded brief contains: data-quality checks, the honest signals, traffic/acquisition, entry/exit pages, busiest pages, most-pressed elements, rage/dead targets, forms/scroll, the funnel drop-off, retention, revenue, and up to 10 session traces — and no visitor/user/session identifiers.
* The brief's task list starts with instrumentation when a core signal is missing, then names the friction, the exit page and the drop-off step with the number behind each.
* The build project analytics panel (`ProductAnalyticsPanel`) shows the same corrected "What this means" copy.
* Existing tests pass; no `/project/` link is introduced on the business surface.

**Manual**
1. Open `/business/<id>/analytics` with a window that has visits and rage/dead clicks → the prompt appears once; download the brief; reload → no prompt.
2. Change the window to 7/30/90 days → the brief content changes with the window and the live poll.
3. Open with no visits → no prompt; the install instructions remain.
4. Hand the brief to a coding agent → it has the evidence, the ordered tasks and the acceptance criteria.
