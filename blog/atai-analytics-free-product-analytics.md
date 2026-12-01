---
title: "Atai Analytics is free: measure the why, not just the pageview"
description: "Atai Analytics records page views, clicks, funnels, retention and revenue for free — first-party, cookie-free, and built to show why visitors leave."
date: "2026-11-30"
excerpt: "Most analytics tools tell you how many people arrived. Atai Analytics shows what they did, where they stopped and what it earned — without charging per event."
category: "product-education"
tags: "atai analytics, free product analytics, first-party analytics, conversion tracking, funnel analysis, customer insights, seo audit"
image: "https://atai.ink/landing-images/atai-growth.png"
imageAlt: "Atai Growth workspace showing product analytics, conversion and retention data"
---

## The question a pageview counter cannot answer

Most analytics installations answer one question: **how many people came?**

That number is useful. It is also where most founders get stuck. You can see that 1,200 people visited, 80 signed up and 6 paid — and still have no idea what happened to the other 1,114. Which page did they leave from? Which button did they press twice? Did they start the form and abandon it? Did the campaign that brought the most visits bring the least revenue? Did anyone come back?

Those are the questions that change a product. They are also the questions most analytics setups leave for a data team, a second tool, or a spreadsheet.

**Atai Analytics is built to answer them in the same workspace where you run the business.** It records the page view, the click, the scroll, the form, the session, the campaign, the return visit and the revenue in one first-party view. And recording or reading that data does not debit Atai credits.

This article explains what it measures, why it is free, where it is more capable than a simple pageview counter, how to use it to improve sales, and what it honestly does not do.

## What Atai Analytics records

Atai Analytics is not one chart. It is a set of views that answer different questions.

| The question you ask | What Atai records |
| --- | --- |
| How much traffic did I get? | Sessions, visitors, page views, bounce rate and median visit time |
| Where did people come from? | Referrer address, channel, UTM campaign and first touch |
| Which pages matter? | Top pages, entry pages, exit pages and the five most common journeys |
| What did people do on a page? | Clicks with human-readable labels, scroll depth, form starts, form submits and form abandons |
| Where is the interface fighting them? | Rage clicks, dead clicks, click positions and a click heatmap |
| Which pages lead to money? | Conversions, revenue by currency, average order value and conversion rate |
| Which campaign actually earns? | Revenue and conversions grouped by channel, campaign and first touch |
| Do people come back? | Cohort retention and returning versus new visitors |
| What did one visit look like? | A session timeline of the events in order |
| What should I fix first? | Signals and page-level guidance, with a sample-size guard |

The snippet also records route changes in single-page apps, so a React or Next.js application does not look like one long page. It respects Do Not Track, drops bots, and never sends input values, page content or credentials.

## Why it is free

Atai prices analytics at **zero credits**. Recording events is free. Reading the summary is free. Exporting the data is free. There is no per-event meter and no separate analytics bill.

That is a deliberate product decision, not a launch promotion.

First-party analytics is telemetry we already operate. The expensive parts of Atai are the work with real provider costs: AI builds, deployments, infrastructure, specialist agents and metered crawls such as the SEO audit. Those are metered because they cost money to run. Looking at what your own visitors did should not be one of them.

Atai is not free overall, and this article is not pretending it is. You pay for the work that builds and runs the business. What you do not pay for is the act of understanding your own customers.

There is a second reason the analytics layer can be free: **it is first-party.** The browser snippet posts directly to Atai. There is no third-party analytics vendor in the middle, no separate analytics account to configure, and no vendor key to rotate. The data stays inside the Atai project that owns it.

That also changes the privacy shape:

- no cookies;
- no fingerprinting;
- no stored IP address;
- no input values or page content;
- Do Not Track is honoured;
- bots are answered and dropped;
- credential-shaped and personal-data-shaped property keys are stripped before storage.

You still need your own privacy notice and any consent your visitors require. Atai does not obtain consent on your behalf. But the default is to collect less, not more.

## More capable than a pageview counter

A pageview counter is good at counting. Atai is built to explain.

Typical pageview analytics can tell you that `/pricing` had 400 views. Atai can tell you that 400 people reached `/pricing`, 120 clicked “Start free”, 54 started the signup form, 31 submitted it, 12 created a project, 4 connected a domain and 2 paid — and that the largest drop was between “Start free” and the form, on mobile, from a paid campaign whose visitors rarely convert.

That is the difference between a traffic report and a diagnosis.

| Question | A pageview counter | Atai Analytics |
| --- | --- | --- |
| How many people came? | Yes | Yes |
| Which page loses them? | Often entry and exit only | Entry, exit, bounce, journeys and a session timeline |
| Which click is friction? | Rarely | Click labels, rage clicks, dead clicks and a click heatmap |
| Where does a form fail? | Usually not | Form start, submit and abandon |
| Which campaign produces revenue? | Usually needs another tool | UTM, channel, first touch and revenue together |
| Do buyers come back? | Usually a separate product | Cohort retention in the same view |
| What should I fix first? | Usually left to you | Signals and page-level guidance, with sample-size warnings |

Feature sets differ, and many analytics products are excellent at what they do. The point is not that every other tool is bad. The point is that “how many?” is the easy question. Atai is built for the next four.

## How to use it to improve sales

Analytics only improves sales when it changes a decision. A simple weekly routine is enough.

### 1. Pick one conversion that matters

Do not start with every button. Pick the event that represents value: signup, first project, first order, paid plan, booked call. Send it from your server with a revenue amount when there is one.

### 2. Build a short funnel

Three or four steps is usually enough:

1. Landing page
2. Signup
3. First meaningful action
4. Purchase

Atai shows how many sessions reached each step and where the largest drop happened. If 100 people land, 40 sign up, 8 create a project and 2 pay, the biggest problem may be signup → project, not the ad. The page to inspect is the first-run screen, not the campaign.

### 3. Inspect the drop, not the dashboard

Open the page where people stop. Look at:

- the session timeline for a few visits;
- the clicks with the labels people actually pressed;
- dead clicks and rage clicks;
- form starts versus submits versus abandons;
- scroll depth;
- device class.

A dead click on a button that looks interactive is a bug. A form abandon after a long pause is often a field or a validation message. A high exit rate on a page with low scroll depth may be a promise mismatch, not a design problem.

### 4. Compare channels by revenue, not sessions

A channel with 300 visits and no revenue is not better than a channel with 40 visits and three customers. Atai keeps UTM, channel, first touch and revenue together, so you can see which campaign produced money rather than traffic.

### 5. Fix one thing and compare the previous window

Change one page, one message or one form. Then compare the same window before and after. Atai includes a previous-period comparison so you are not guessing from a chart that only goes up.

### 6. Respect the sample size

Atai does not manufacture confidence. Signals stay quiet below three sessions. A read that hits the 20,000-event cap is marked **sampled**, so a floor is never presented as an exact number. If the numbers are too small to support a decision, the honest answer is “wait for more data,” not a confident story.

## How to use it to understand users

Sales is one outcome. Product knowledge is the other.

- **Journeys** show the paths people actually take, not the paths you drew in the plan.
- **Entry and exit pages** show where a visit begins and where it ends.
- **The session timeline** shows one visit as a sequence: page, click, page, form, leave.
- **Scroll depth** shows whether long-form content is being read or skipped.
- **Clicks and heatmaps** show which parts of a page attract attention.
- **Rage and dead clicks** show where the interface promises something it does not deliver.
- **Form events** show where a signup or checkout loses people.
- **Devices and coarse geography** show whether a layout or a message works in the context people actually use.
- **Referrers and campaigns** show which promise brought them.
- **Retention** shows whether the product is worth coming back to.

This is behavioural evidence, not a recording of a person. Atai does not capture keystrokes, input values, page content or a video of the screen. You see the event labels, paths and timing needed to improve the product.

## The live SEO and conversion audit

Analytics tells you what visitors do after they arrive. SEO tells you whether they can arrive in the first place.

Atai’s live SEO audit crawls the address Atai is allowed to audit — a deployed Atai project or a verified connected business — and returns deterministic on-page findings:

- HTTPS;
- page titles;
- meta descriptions;
- headings;
- internal links;
- indexable content;
- site breadth;
- images;
- duplicate titles and duplicate meta descriptions across pages.

It also says when it **cannot** observe a signal. Canonical tags, robots.txt and sitemaps are marked **not observed**, not failed. The audit is an internal assessment of on-page checks, not a promise of rankings or traffic.

The SEO crawl is a separate metered job because it fetches and analyses your live pages. The price is shown before it runs, and a failed crawl is refunded. The conversion audit — the funnel, retention and timeline — is part of Atai Analytics and does not debit credits.

The two views belong together:

- **SEO gets the right page in front of the right searcher.**
- **Analytics shows what that visitor did next.**

One without the other leaves half the story missing.

## How to install it

For a connected business or an app Atai does not host, the browser snippet is the starting point. Put it in the shared layout or header so every page loads it — not just the home page. It records page views, route changes, clicks, scroll depth, forms and referrals.

The server side sends the events the browser cannot know: signups, purchases and other conversions. Install the SDK on your server and keep the runtime key in your secret manager:

```bash
npm install @atai-group/sdk@^1.1.1
```

Then:

1. Add the publishable browser key to the snippet.
2. Add the runtime key to the server environment as `ATAI_API_KEY`.
3. Send your conversion events from the server.
4. Open the analytics page and confirm the first event arrives.

The analytics page refreshes itself every 15 seconds while it is open. A failed check keeps the last view and shows the error rather than blanking the chart.

If you are debugging the snippet on your own site, add `?atai_debug=1` to any page. The browser console then shows the endpoint, every queued event name, each send batch, and the collector’s status and response. It is off by default.

- [Read the SDK and API reference](/sdk)
- [Follow the onboarding guide](/docs/onboarding)
- [See the plans and prices](/pricing)

## What it does not do

Honesty is part of the product.

Atai Analytics is **not** a session-replay tool. It does not record keystrokes, input values, page content or a video of the screen.

It is **not** a full advertising attribution suite. It records the referrer, UTM and first touch your visitors arrive with, and it connects those to conversions inside your product. It does not claim to see every impression or every ad platform’s internal attribution.

It does **not** guarantee more sales. It shows where the drop is. You still have to fix it.

It does **not** keep data forever. The default retention is 90 days; a deployment can extend that up to 365 days.

And it does **not** pretend a small sample is a trend. Signals stay quiet until there is enough evidence, and capped reads are labelled sampled.

## The pricing stance

The analytics industry has trained founders to expect a meter: per event, per seat, per retention window, per warehouse query. The bill grows as the product succeeds. That model makes sense for a standalone analytics company selling infrastructure. It makes less sense when analytics is one part of running the business.

Atai’s position is simple:

- **Do not charge per event to record your own product’s behaviour.**
- **Do charge for work that has a real provider cost** — builds, deployments, infrastructure, specialist agents and metered crawls.
- **Show the price before the work starts.**
- **Refund a metered job that fails.**

That is a different pricing shape, not a claim that every other analytics product is bad. Many are excellent. If all you need is a pageview counter, a pageview counter may be enough. If you need to know why traffic does not become revenue, Atai includes that in the same workspace — and it does not add a second analytics bill to find out.

## Frequently asked questions

### Is Atai Analytics really free?

Recording events and reading analytics do not debit Atai credits. Other Atai work — AI builds, deployments, infrastructure, specialist agents and the SEO crawl — is metered separately.

### Does Atai Analytics use cookies or fingerprint visitors?

No cookies and no fingerprinting. The snippet uses an anonymous first-party visitor id in browser storage, stores no IP address on the server, honours Do Not Track, and drops bots.

### Can it show revenue and conversions?

Yes. Send a conversion event with an amount and currency. Revenue is stored in the currency’s minor units, and the summary keeps a separate total for each currency instead of pretending they are one number.

### Is it a replacement for Google Analytics?

It can replace the product-behaviour questions you would use a pageview tool for. It is not a session-replay product, and it does not claim to replace every ad-platform attribution feature. You can run both if you need the other.

### How long is analytics data kept?

Ninety days by default. A deployment can extend retention up to 365 days.

### Does the SEO audit guarantee higher rankings?

No. It reports deterministic on-page findings and says when a signal could not be observed. It does not promise rankings, traffic or revenue.

### What is the difference between the SEO audit and the conversion audit?

The SEO audit checks what search engines can read on your pages. The conversion audit is the funnel, retention and timeline inside Atai Analytics, showing what visitors did after they arrived. Analytics is free; the SEO crawl is metered separately.

## Start with one question

You do not need a data team to use Atai Analytics. You need one conversion, one funnel and one page to inspect.

Start free, install the snippet, send one conversion, and ask the question your current dashboard cannot answer: **where are people stopping, and what would make them continue?**

- [Create your Atai account](/register)
- [See what is included](/pricing)
- [Read the integration guide](/docs/onboarding)
