# The Atai Blog Writing Playbook

> A practical guide to the article format that renders well on `atai.ink/blog`, reads well for people, and gives search engines and AI assistants the structure they need. It is written for authors using the Atai Blog Studio. Publishing is an editor's decision.

Version 1.0 · December 2026

---

## 1. Why two Atai articles can look so different

Every Atai article is rendered by the same page. The differences you see are not themes or templates. They come from the content and metadata you provide.

| What you provide | What the page does with it |
| --- | --- |
| H2/H3 headings | Builds the sticky **On this page** sidebar on desktop. No H2/H3 means the sidebar is empty. |
| A trailing `## Frequently asked questions` (or `## FAQ`) | Pulls the section out of the body, renders it as an accordion, and adds `FAQPage` structured data. |
| A featured image | Shows a figure at the top of the article and a 16:8 image on the `/blog` card. Without one the card is text-only. |
| An excerpt | Used as the card summary and the standfirst under the article title. Falls back to the meta description when empty. |
| Category and tags | Creates the category chip, category page, tag chips, tag pages and related-reading links. |
| A Markdown table | Renders a styled, scrollable table. |
| A blockquote such as `> **Key takeaway:** ...` | Renders a tinted callout block. |
| A `https://` image in the body | Renders a full-width rounded image. Non-HTTPS images are dropped. |
| The editorial comparison table | Renders a structured competitor comparison. This is an editorial format; the Blog Studio does not expose it. |
| The editorial `featured` flag | Makes the article the full-width hero card on `/blog`. This is chosen by the editorial team. |

### 1.1 The sidebar is your heading outline

The article page builds the **On this page** navigation from your `##` and `###` headings. It is not a separate widget you switch on.

- **Four to eight H2 sections** is the useful range for a normal guide.
- **H3s** are for steps and sub-points inside an H2.
- **Never add an H1 in the body.** The article title is the page's only H1. The renderer drops a leading `# Title` line and demotes other H1s to H2, but starting at `##` keeps the outline honest.
- Use a space after the hashes: `## The problem`, not `##The problem`. The renderer repairs glued headings, but the repair is a safety net, not a style.
- Do not skip levels (H2 → H4). The audit flags it.

If an article has no H2/H3, the page still reserves the sidebar column on desktop. That is why some articles look like they have a sidebar and others look like a plain column: the first has headings, the second does not.

### 1.2 The FAQ accordion is a real section

End the article with one of these headings:

```markdown
## Frequently asked questions
```

or

```markdown
## FAQ
```

Then use either `###` questions or bold questions:

```markdown
### How long does this take?
Most teams see the first result in two weeks.

### What does it cost?
The starter setup is free; paid work starts at the first campaign.
```

The renderer pulls that section out of the body, renders it as an accessible accordion, and adds `FAQPage` structured data. If the heading is `## Questions` or `## Common questions`, it stays a normal section and gets no accordion or FAQ schema.

Keep it to **three to six real questions**. Answer each in 40–80 words. Do not introduce new claims in the FAQ; it should summarise what the article already proves.

### 1.3 The featured image changes the card and the article

A featured image is used in two places:

- a large figure at the top of the article;
- a 16:8 image at the top of the `/blog` card.

Use an `https://` URL, ideally **1200 × 630 or wider**, and write **alt text that describes the image**. Without a featured image the card is a text block, which is why some posts look more "arranged" than others.

### 1.4 The excerpt is the card summary and the standfirst

The card and the article hero use `excerpt || description`. Write a **one- or two-sentence excerpt** that makes someone want to read the post. It should not repeat the title word for word.

- Weak: "This article is about onboarding."
- Strong: "A three-email sequence cut our onboarding time from 11 days to 7. Here is the exact copy and the segment we used."

### 1.5 Category and tags build the navigation

The category appears as a chip and gets a category landing page. Tags appear as chips, get tag pages, and help related reading. Use the existing vocabulary and **two to five tags**.

### 1.6 The Markdown that renders well

The renderer uses GitHub-flavoured Markdown. These are the pieces worth using:

| You write | Readers see |
| --- | --- |
| `## Section` / `### Sub-section` | Styled headings and sidebar entries |
| `**bold**`, `*italic*` | Emphasis |
| `- item` or `1. item` | Lists |
| `[text](/blog/other-post)` | Internal link |
| `![alt](https://...)` | Full-width image |
| `| A | B |` table rows | A styled table |
| `> **Key takeaway:** ...` | A tinted callout |
| ` ``` ` fenced code | A code block |
| `---` | A divider |

Two rules that matter:

- **Images must use `https://`.** A relative path or `http://` image is not rendered.
- **Do not paste from a word processor without checking the Markdown.** Glued headings and lists are repaired, but stray characters, smart quotes and broken tables are not.

### 1.7 Comparison articles are an editorial format

A structured comparison table (the one with competitor rows, evidence and last-checked dates) is added by the editorial team. The Blog Studio does not expose that field. Founders can still write a comparison using a normal Markdown table; the editorial team can upgrade it to the structured format.

If you do write about a competitor, **cite the source and the date** for every claim. Never invent a price, a feature or a benchmark.

### 1.8 What the content audit checks

The **Audit** tab runs the same rule-based audit the editorial team uses. It is not a ranking score. It flags specific fixes:

- thin content (under 300 words);
- a missing title, author, excerpt or featured image;
- missing image alt text;
- no internal links;
- a duplicate title or meta description (when other articles are available);
- a missing or poorly sized meta description (aim for 50–160 characters);
- an H1 in the body;
- no H2/H3 headings in a long article;
- skipped heading levels;
- `noindex`;
- a missing publication date;
- no tags.

Use the audit before you submit. Fix the errors first, then the warnings, then the information notes.

---

## 2. The perfect Atai article, in one page

### 2.1 The shape

1. **Title** — a specific outcome, not a topic.
2. **Meta description** — 50–160 characters for the search snippet.
3. **Excerpt** — one or two sentences for the card and the hero.
4. **Featured image** — HTTPS, descriptive alt text.
5. **Category and 2–5 tags** — the navigation.
6. **Author** — real name, role and a short bio.
7. **Intro** — the problem, who it is for, what the reader will get.
8. **Four to seven H2 sections** — one idea each, answer first.
9. **Evidence** — numbers, before/after, screenshots, quotes, sources.
10. **A table or checklist** — scannable detail.
11. **A callout** — the one takeaway you want remembered.
12. **FAQ** — three to six real questions.
13. **Conclusion and next step** — what to do now.
14. **Internal links** — two to five related Atai pages or posts.

### 2.2 Length and rhythm

- **800–1,500 words** is the sweet spot for a guide. **300 words is the minimum** before the audit warns about thin content.
- **2–4 sentence paragraphs.** One idea per paragraph.
- **One H2 every 150–300 words.** A reader should be able to scan the sidebar and know what the article covers.
- **One table, list or callout every 300–500 words.** A wall of paragraphs reads as a wall.
- Reading time is calculated at roughly **200 words per minute**.

### 2.3 The title

A good Atai title is **specific, outcome-led and honest**. It names the audience or the constraint and avoids clickbait.

- Weak: "How to improve your business"
- Strong: "How we cut onboarding time by 38% with one email sequence"
- Weak: "SEO tips"
- Strong: "The 20-minute SEO audit a founder can run before launch"
- Weak: "Why we changed our pricing"
- Strong: "We raised prices 20% and lost fewer customers. Here is what changed"

Aim for **50–60 characters**. The title is also the page H1 and the default SEO title, so it should work on its own.

### 2.4 The meta description

The meta description is the sentence under the title in a search result. It should promise the specific value of the article.

- Weak: "Learn about onboarding."
- Strong: "A three-email sequence cut our onboarding time from 11 days to 7. The exact copy, the segment, and the numbers."

Aim for **50–160 characters**. Do not stuff keywords; write for a person who is deciding whether to click.

### 2.5 The excerpt

The excerpt is the card summary and the standfirst under the article title. It can be warmer and more narrative than the meta description.

- Meta: "A three-email sequence cut onboarding from 11 days to 7. The copy and the numbers."
- Excerpt: "We thought we needed a new onboarding product. We needed three better emails. Here is the sequence, the segment, and what actually moved."

### 2.6 The intro

Three short paragraphs:

1. **The problem** — the situation the reader recognises.
2. **Who it is for** — the stage, role or constraint.
3. **What they will get** — the specific result or decision the article supports.

Include the focus keyword naturally in the first 100 words. Do not open with "In today's fast-paced world".

- Weak: "Onboarding is important for every business. In this article we will look at onboarding."
- Strong: "Our trial users were disappearing on day two. We assumed the product was too complex. The recordings showed something simpler: the first email asked them to do five things at once. This is how we cut the sequence to one action and reduced time-to-value from 11 days to 7."

### 2.7 The sections

Each H2 should be a **question or a benefit**, not a label like "Introduction" or "Conclusion".

- Weak: "Background"
- Strong: "Why the first email was the problem"

Start each section with the answer, then the detail. Use H3s for steps. Do not skip heading levels.

### 2.8 Evidence and examples

Atai articles are trusted because they show their work.

- Use **real numbers** from your business, with the time period and the sample.
- Show **before and after** in a table.
- Include **screenshots** with alt text when the interface matters.
- Quote **customers or teammates** with permission.
- Link to **primary sources** for external claims.
- For competitor claims, state the **source and the date checked**. Never invent a benchmark.

### 2.9 The FAQ

Use the questions people actually type or ask in support. Three to six is enough. Answer directly in the first sentence, then add one or two sentences of context. Link to the section that proves the answer.

### 2.10 Internal links

Link to **two to five** related Atai pages or posts. Good targets:

- a related blog post (`/blog/...`);
- the product page for the feature you mention (`/pricing`, `/start`, `/docs/...`);
- the resource library (`/resources/...`);
- a category page (`/blog/category/...`).

Use descriptive anchor text. "Read the validation guide" is better than "click here".

### 2.11 The SEO panel

The SEO tab is where you control the search and social preview.

| Field | What it does | How to fill it |
| --- | --- | --- |
| **SEO title** | The title in the browser tab and search result. Defaults to the article title + "| Atai Blog". | Keep it under 70 characters and specific. |
| **Meta description** | The snippet under the title. Defaults to the article description. | 50–160 characters; promise the specific value. |
| **Canonical** | The preferred URL. Defaults to `/blog/<slug>`. | Leave it alone unless the post is syndicated elsewhere. |
| **OG title** | The title shown when the link is shared. | Can be shorter and more social than the SEO title. |
| **OG description** | The description shown when the link is shared. | One or two sentences. |
| **OG image** | The image shown when the link is shared. | HTTPS, 1200 × 630. Defaults to the featured image. |
| **Focus keyword** | The phrase this article should answer for. | One phrase; use it naturally in the title, intro and one H2. |
| **Secondary keywords** | Related phrases. | A short list; do not stuff them. |
| **Noindex** | Keeps the article out of search results and the sitemap. | Leave it **off** for a normal post. |

### 2.12 The author

Use your **real name**, your **role**, and a one- or two-sentence **bio**. The byline, author page and `BlogPosting` structured data all use it. Readers and search engines use it to judge experience and trust.

---

## 3. Copy-paste template

Start at H2. The article title is already the page H1.

```markdown
## The problem

Describe the situation the reader recognises. One or two short paragraphs.

## Who this is for

Name the stage, role or constraint. One paragraph.

## What we changed

Explain the change. Start with the answer, then the detail.

### Step 1 — Name the action

What you did, why, and what happened.

### Step 2 — Name the next action

What you did, why, and what happened.

> **Key takeaway:** The one sentence a reader should remember.

## The result

| Metric | Before | After |
| --- | --- | --- |
| Time to value | 11 days | 7 days |
| Activation rate | 38% | 52% |

Explain the numbers and the sample.

## What to do next

A short checklist the reader can act on this week.

- [ ] First action
- [ ] Second action
- [ ] Third action

## Frequently asked questions

### How long does this take?
Answer in 40–80 words.

### What does it cost?
Answer in 40–80 words.

### What should I do first?
Answer in 40–80 words.

## Related reading

- [A related Atai guide](/blog/related-slug)
- [The pricing page](/pricing)
```

---

## 4. A filled example

This is a compact example of the shape, not a full 1,200-word post.

**Title:** How we cut onboarding time by 38% with one email sequence

**Meta description:** A three-email sequence cut our onboarding time from 11 days to 7. Here is the exact copy, the segment and the numbers.

**Excerpt:** We thought we needed a new onboarding product. We needed three better emails. This is the sequence, the segment and what actually moved.

**Featured image:** A screenshot of the before/after onboarding dashboard, with alt text "Before and after onboarding time dashboard".

**Body:**

```markdown
## The problem

Our trial users were disappearing on day two. We assumed the product was too complex. The session recordings showed something simpler: the first email asked them to do five things at once.

## What we changed

We replaced the five-action welcome email with one action: connect a data source. Everything else moved to the second and third emails, after the first win.

### Step 1 — Cut the first email to one action

The old email had a checklist, a video, a help-centre link and a calendar link. The new email had one button: **Connect your first source**.

### Step 2 — Send the second email only after the first win

The second email fired when the source connected, not on a timer. It showed the first report and asked for one small configuration.

### Step 3 — Make the third email a human offer

The third email came from a real person and offered a 15-minute setup call. It was sent only to accounts that had connected a source but not run a report.

> **Key takeaway:** Onboarding is usually too many actions in the first email, not too little product.

## The result

| Metric | Before | After |
| --- | --- | --- |
| Time to first report | 11 days | 7 days |
| Trial activation | 38% | 52% |
| Support tickets in week one | 24 | 15 |

The sample was 412 trial accounts over eight weeks. The sequence change was the only onboarding change in that window.

## What to do next

- [ ] Open your first onboarding email and count the actions.
- [ ] Cut it to one action.
- [ ] Move the rest to event-triggered emails.
- [ ] Measure time to first value, not email opens.

## Frequently asked questions

### How long does this take?
The copy change takes an afternoon. The event triggers take one to two engineering days if your product already records the event.

### Do I need a marketing automation tool?
No. A transactional email provider and one event trigger are enough to test the sequence.

### What if the first action is not obvious?
Ask five new users what they tried first. The first action is usually the one they already attempt without help.
```

---

## 5. Six article shapes

Use the shape that matches the reader's job. Do not force every post into the same listicle.

### 5.1 The guide

**Best for:** a problem the reader knows they have and wants a path through.

**Skeleton:** problem → who it is for → the change → steps → result → what to do next → FAQ.

**Example title:** "How to validate a business idea in one week without building anything"

**Watch-out:** Do not spend half the article on background. The reader came for the path.

### 5.2 The tutorial

**Best for:** a task with a clear finish line.

**Skeleton:** what you will build → prerequisites → numbered steps → troubleshooting → FAQ.

**Example title:** "Connect Atai Analytics to a Next.js app in 15 minutes"

**Watch-out:** Test every step in a clean project. A missing prerequisite is the most common reason a tutorial fails.

### 5.3 The case study

**Best for:** proving a result and showing the messy middle.

**Skeleton:** context → the problem → what we tried → what worked → the numbers → lessons.

**Example title:** "We raised prices 20% and lost fewer customers. Here is what changed"

**Watch-out:** Show the failed attempts. A case study with no setbacks reads like an advert.

### 5.4 The listicle

**Best for:** a set of lessons, tools or examples that share a theme.

**Skeleton:** the promise → one H2 per item → a short example for each → a closing checklist.

**Example title:** "Seven onboarding emails that actually get opened"

**Watch-out:** Each item needs a specific example. A list of headings with no evidence is filler.

### 5.5 The comparison

**Best for:** a reader choosing between options.

**Skeleton:** who each option is for → a Markdown table of the dimensions that matter → the trade-offs → a recommendation with caveats → FAQ.

**Example title:** "Atai vs Lovable for a founder who needs to launch this month"

**Watch-out:** Cite the source and date for every competitor claim. The editorial team may upgrade the post to the structured comparison format; do not invent evidence.

### 5.6 The opinion or analysis

**Best for:** a point of view backed by evidence.

**Skeleton:** the thesis → the evidence → the strongest counter-argument → why the thesis still holds → what to do.

**Example title:** "Most AI app builders are solving the wrong half of the problem"

**Watch-out:** Name the counter-argument fairly. An opinion with no counterpoint reads as a rant.

---

## 6. How Atai publishes and indexes a post

### 6.1 The journey

1. You **save a draft** in the Blog Studio. A draft is private: it is not public, not in the sitemap and not in `llms.txt`.
2. You **submit it for review**. This is when a post credit is spent. An editor reads it.
3. An editor **approves** it. Approval is at Atai's discretion. If it comes back with notes, you can fix it and resubmit **without spending another credit**.
4. Publishing flips the article to **published**, pings **IndexNow** for `/blog/<slug>` when the operator has IndexNow enabled, and sends the newsletter announcement.

### 6.2 What Atai provides automatically

- **Canonical URL** — `/blog/<slug>`.
- **Meta tags** — title, description, canonical, Open Graph, Twitter card.
- **Structured data** — `BlogPosting`, `BreadcrumbList`, and `FAQPage` when the article has an FAQ.
- **Sitemap entry** — published, non-noindex articles are listed in `https://atai.ink/seo/sitemap.xml`.
- **AI corpus** — published posts are listed in `https://atai.ink/llms.txt` and included in full in `https://atai.ink/llms-full.txt`.
- **Robots** — `/blog/` is allowed for search engines and AI crawlers in `https://atai.ink/robots.txt`.
- **IndexNow ping** — a request to participating engines when publishing, if enabled. A ping is **not** proof of indexing.

### 6.3 What Atai cannot guarantee

No one can guarantee indexing, rankings or AI citations. Search engines decide what to crawl and index. AI assistants decide what to cite. Atai gives them clean structure, a sitemap, structured data and a machine-readable corpus; the rest is earned by the article's quality, authority and freshness.

---

## 7. How to check if your post is indexed and visible

### 7.1 Before you submit

- Run the **Audit** tab. Fix errors, then warnings.
- Open **Preview** and read the article as a reader.
- Check the **SEO** tab: title, meta description, canonical, OG image, noindex **off**.
- Check the **featured image** and its alt text.
- Check the **FAQ** heading is exactly `## Frequently asked questions` or `## FAQ`.
- Check the **internal links** work.
- Check the **headings**: H2/H3, no H1, no skipped levels.

### 7.2 Google

1. **Search for the URL.** In Google, search:
   ```
   site:atai.ink/blog/your-slug
   ```
   A result means Google has indexed the page. No result does not always mean it is not indexed; it can be filtered or too new.
2. **Google Search Console → URL Inspection.** Paste the full URL. Check:
   - "URL is on Google" vs "URL is not on Google";
   - coverage status and any exclusions;
   - "Test live URL" and "Request indexing" (use once; repeated requests do not speed it up).
3. **Google Search Console → Performance.** Filter by page or query to see impressions, clicks, CTR and average position. New posts can take days or weeks to appear.
4. **Rich Results Test** (`https://search.google.com/test/rich-results`) — check `BlogPosting` and `FAQPage` are detected.
5. **Schema Markup Validator** (`https://validator.schema.org/`) — check the JSON-LD is valid.
6. **PageSpeed Insights** (`https://pagespeed.web.dev/`) — check mobile performance; large images are the usual culprit.

### 7.3 Bing and other search engines

1. **Bing search:**
   ```
   site:atai.ink/blog/your-slug
   ```
2. **Bing Webmaster Tools** (`https://www.bing.com/webmasters`) — use URL Submission and URL Inspection. Bing also powers DuckDuckGo and some other surfaces.
3. **IndexNow** — Atai pings participating engines on publish when enabled. A successful ping means "submitted", not "indexed". Ask your editor to check the Content Studio settings for the last status.
4. **Yandex Webmaster** (`https://webmaster.yandex.com/`) — check if Yandex is a meaningful source for your audience.
5. **Brave Search** — has its own index; check `site:atai.ink/blog/your-slug`.

### 7.4 AI assistants and AI search

AI answers are not a ranking and they vary by model, prompt, location and time. You can still check whether the article is being read and cited.

1. **Ask the question the article answers.** In ChatGPT, Perplexity, Gemini, Copilot or Claude, ask a natural question (not the title). Look for a citation or link to your post.
2. **Ask for the source.** Follow up with "Which sources did you use?" or "Show me the links."
3. **Check the machine-readable corpus.**
   - `https://atai.ink/llms.txt` lists published posts with titles and descriptions.
   - `https://atai.ink/llms-full.txt` includes the full text of published posts.
4. **Check `robots.txt`.** `https://atai.ink/robots.txt` allows the major AI crawlers (`GPTBot`, `ClaudeBot`, `PerplexityBot`, `Google-Extended`, and others) on `/blog/`. A `Disallow` there would stop the crawler.
5. **Make the article easy to quote.** Direct answers, question-shaped H2s, a short FAQ, tables, definitions, original numbers and a clear author byline all help.

### 7.5 Technical checks you can run yourself

```bash
# The page responds and is not a redirect to login
curl -I https://atai.ink/blog/your-slug

# The article is in the knowledge sitemap
curl -s https://atai.ink/seo/sitemap.xml | grep your-slug

# The site allows the blog and AI crawlers
curl -s https://atai.ink/robots.txt

# The AI index lists the post
curl -s https://atai.ink/llms.txt | grep "your title"
```

In the browser, use **View source** and search for `application/ld+json` to see the structured data. Check that the canonical points at `https://atai.ink/blog/your-slug` and that the page is not `noindex`.

### 7.6 If it is not indexed

Work through this order:

1. **Is it published?** A draft or a post in review is not public.
2. **Is `noindex` off?** A noindex post is deliberately excluded from search and the sitemap.
3. **Is it in the sitemap?** Check `https://atai.ink/seo/sitemap.xml` for the slug.
4. **Is the canonical correct?** A canonical pointing at another URL tells search engines to ignore this one.
5. **Does it have internal links?** A post with no links from other pages is harder to discover.
6. **Is it thin or duplicative?** Expand it, add original evidence, differentiate the title and meta description.
7. **Request indexing once.** In Search Console or Bing Webmaster Tools. Then wait.
8. **Ask your editor** to check the Content Studio performance panels (Google Search Console and Bing Webmaster) and the IndexNow status.

### 7.7 How long it takes

- **Bing / IndexNow:** often hours to a few days.
- **Google:** days to a few weeks for a new post; sometimes longer for a new site.
- **Rankings:** weeks to months, and they move.
- **AI citations:** unpredictable; they depend on the question, the model and the freshness of the source.

Indexing is the start, not the finish. A page can be indexed and still rank on page four. Keep improving the article and the links to it.

---

## 8. Improve visibility in search and AI answers

### 8.1 Search visibility

- **Match the search intent.** A "how to" query needs steps; a "vs" query needs a comparison; a "best" query needs a reasoned list.
- **Answer first.** Put the direct answer in the first 100 words and at the top of each section.
- **Use question-shaped H2s.** They match how people search and how assistants summarise.
- **Add a real FAQ.** It gives you FAQ structured data and a compact answer for AI systems.
- **Use tables for comparisons and before/after.** Tables are easy to scan and easy to quote.
- **Show original evidence.** Your numbers, screenshots and customer quotes are what make the article different from a generic summary.
- **Cite primary sources.** Link to the vendor page, the study or the documentation you relied on.
- **Keep it fresh.** Update the article when the facts change. The updated date is shown in the byline and in structured data.
- **Use descriptive internal links.** They help readers and crawlers find the next page.
- **Write alt text.** It helps accessibility and image search.
- **Keep the page fast.** Compress images and avoid unnecessary embeds.

### 8.2 AI answer visibility

- **Write direct, quotable answers.** "The short answer is..." followed by the detail.
- **Define terms.** "What is X?" sections are easy for assistants to lift.
- **Use clear entities.** Name the product, the company, the person and the category consistently.
- **Use lists and tables.** They survive summarisation better than long prose.
- **Include the author's experience.** A real byline, role and bio support trust.
- **Publish original data.** A unique number or experiment is more citable than a paraphrase.
- **Keep `llms.txt` and `llms-full.txt` available.** Atai publishes both automatically for published posts.
- **Do not block AI crawlers** in `robots.txt` if you want to be cited.
- **Ask the assistants.** Check whether the article is cited for the questions it answers. If not, improve the direct answer and the evidence.

### 8.3 Distribution

- Link the new post from a related older post.
- Include it in the newsletter (Atai sends the announcement on publish).
- Share the specific insight, not just the link.
- Add it to the relevant category and tag pages.
- Use it as the answer to a real customer question.

### 8.4 Do not

- Stuff keywords into the title, headings and meta description.
- Duplicate another article's title or meta description.
- Publish AI-generated filler with no experience or evidence.
- Invent numbers, benchmarks or competitor claims.
- Use a misleading title the article does not pay off.
- Buy links or spam comments.
- Add an H1 in the body.
- Use images without alt text or with non-HTTPS URLs.
- Publish without review.

---

## 9. Common problems and fixes

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| The article has no **On this page** sidebar | No H2/H3 headings | Add four to eight H2 sections and use H3s for sub-points |
| The FAQ is a normal section, not an accordion | The heading is not exactly `## Frequently asked questions` or `## FAQ`, or there are no `###` questions | Rename the heading and use `###` questions |
| The featured image is missing | The URL is empty, relative or `http://` | Use an `https://` URL and add alt text |
| The `/blog` card looks flat | No featured image or excerpt | Add both |
| The audit says **thin content** | Under 300 words | Expand with a real example, steps or evidence |
| The audit says **no internal links** | The body has no links | Add two to five related Atai links |
| The audit says **short meta description** | Under 50 characters | Write a 50–160 character description |
| The audit says **no headings** | A long article with no H2/H3 | Add descriptive sections |
| The audit says **duplicate H1** | The body starts with `#` | Start at `##` |
| The audit says **noindex** | The SEO toggle is on | Turn it off for a normal post |
| The post is not in the sitemap | It is a draft or marked noindex | Publish it and clear noindex |
| The post is not indexed | New, unlinked, thin or canonicalised elsewhere | Check status, noindex, canonical, sitemap and internal links; request indexing once; improve the article |
| The post is indexed but ranks poorly | Weak intent match, thin evidence or low authority | Improve the answer, add evidence, internal links and freshness |
| An AI assistant does not cite it | No direct answer, no FAQ, no citations, or the crawler is blocked | Add direct answers, FAQ and sources; check `robots.txt` and `llms.txt` |

---

## 10. Pre-submit checklist

- [ ] Title is specific, 50–60 characters, and not clickbait.
- [ ] Meta description is 50–160 characters and promises the value.
- [ ] Excerpt is one or two sentences and differs from the meta description.
- [ ] Featured image is HTTPS with descriptive alt text.
- [ ] Category is set; two to five tags are set.
- [ ] Author name, role and bio are set.
- [ ] The body starts at H2; there is no H1.
- [ ] The intro states the problem, the audience and the promise.
- [ ] There are four to eight H2 sections; H3s are used for steps.
- [ ] Heading levels do not skip.
- [ ] The article is 800–1,500 words (300 minimum).
- [ ] There is at least one table, list or callout.
- [ ] There is at least one real example or number.
- [ ] There are two to five internal links.
- [ ] The FAQ has three to six real questions.
- [ ] The SEO title and description are set; noindex is off.
- [ ] Preview looks right.
- [ ] The audit has no errors; warnings are fixed or understood.
- [ ] The draft is submitted for review.

---

## 11. Editorial rules

- **Save a draft** while you work. Nothing is public until an editor approves it.
- **Submit for review** when it is ready. A post credit is spent on submission, not on starting.
- **A rejected post can be fixed and resubmitted without another credit.** Read the editor's note in the studio.
- **Publishing is an editor's decision.** Approval is at Atai's discretion.
- **The byline and the link are yours.** Use a real name and a real role.
- **Do not plagiarise.** Quote and link to sources.
- **Do not invent evidence.** If you do not have the number, say what you observed and how.
- **Disclose AI assistance** where it matters and follow Atai's editorial guidance.
- **One business belongs to one Atai account.** The studio is scoped to your business.

---

## 12. Quick Markdown reference

```markdown
## A main section

### A sub-section

A paragraph with **bold**, *italic* and a [link](/blog/another-post).

- A bullet
- Another bullet

1. A numbered step
2. Another step

> **Key takeaway:** The sentence to remember.

| Metric | Before | After |
| --- | --- | --- |
| Time to value | 11 days | 7 days |

![Alt text](https://example.com/image.png)

---

## Frequently asked questions

### Is this a question?
Yes. Answer it directly.
```

---

## 13. Glossary

- **SEO** — search engine optimisation: helping a page be found and understood by search engines.
- **SERP** — search engine results page.
- **Crawling** — a search engine fetching a page.
- **Indexing** — a search engine storing a page so it can appear in results.
- **Canonical** — the preferred URL for a page when duplicates exist.
- **JSON-LD** — structured data in a script tag that describes the page to machines.
- **`BlogPosting`** — the schema type for a blog article.
- **`FAQPage`** — the schema type for a question-and-answer section.
- **`BreadcrumbList`** — the schema type for the page's position in the site hierarchy.
- **IndexNow** — a protocol for telling participating search engines that a URL changed.
- **Sitemap** — a file that lists URLs for crawlers.
- **`robots.txt`** — the file that tells crawlers what they may fetch.
- **`llms.txt`** — a machine-readable index for AI assistants.
- **AEO / GEO** — answer engine optimisation / generative engine optimisation: writing so assistants can answer with and cite your content.
- **E-E-A-T** — experience, expertise, authoritativeness and trustworthiness.

---

## 14. Official checks and further reading

- Google Search Console — <https://search.google.com/search-console>
- Google Search Central — <https://developers.google.com/search/docs>
- Bing Webmaster Tools — <https://www.bing.com/webmasters>
- IndexNow — <https://www.indexnow.org/>
- Rich Results Test — <https://search.google.com/test/rich-results>
- Schema Markup Validator — <https://validator.schema.org/>
- PageSpeed Insights — <https://pagespeed.web.dev/>
- `llms.txt` specification — <https://llmstxt.org/>

Atai's own machine-readable surfaces:

- Sitemaps — <https://atai.ink/sitemap.xml>, <https://atai.ink/seo/sitemap.xml>, <https://atai.ink/resources/sitemap.xml>
- Robots — <https://atai.ink/robots.txt>
- AI index — <https://atai.ink/llms.txt>, <https://atai.ink/llms-full.txt>

---

*This playbook describes the Atai Blog Studio as it exists today. Publishing, comparison tables and the featured flag are editorial decisions; the studio gives you the draft, the preview, the audit and the review submission.*
