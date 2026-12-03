"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  Loader2,
  Save,
  Search,
  Send,
  Trash2,
} from "lucide-react"
import { toast } from "sonner"

import { AuditPanel } from "@/components/admin/blog/audit-panel"
import { MarkdownToolbar } from "@/components/admin/blog/markdown-toolbar"
import { SeoPanel } from "@/components/admin/blog/seo-panel"
import { ArticlePreview } from "@/components/blog/article-preview"
import { BlogWritingPlaybookDownload } from "@/components/connected-business/blog-writing-playbook-download"
import { Chip, type ChipTone } from "@/components/connected-business/page-ui"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { deleteJson, jsonFetcher, patchJson, postJson } from "@/lib/client/api"
import { wordCount } from "@/lib/blog/content"
import {
  CONTRIBUTION_LICENCE,
  CONTRIBUTION_STATUS_LABELS,
  MIN_CONTRIBUTION_WORDS,
  isEditableContribution,
  submissionBlockers,
  type BlogContributionView,
  type ContributionStatus,
} from "@/lib/blog/contribution-types"
import type { BlogAuditReport, BlogAuthor, BlogSeo } from "@/lib/blog/types"
import { cn } from "@/lib/utils"

/**
 * The founder's article editor.
 *
 * It mirrors the admin Content Studio — same fields, same Markdown toolbar,
 * same reader preview, same SEO panel and audit — but the only two actions are
 * "Save draft" and "Submit for review". Publishing stays an editor's decision,
 * which is what the Growth Package promises.
 */

const STATUS_TONE: Record<ContributionStatus, ChipTone> = {
  draft: "muted",
  in_review: "primary",
  approved: "success",
  rejected: "warning",
  withdrawn: "muted",
}

type EditorValue = {
  title: string
  slug: string
  description: string
  excerpt: string
  body: string
  category: string
  tags: string[]
  author: BlogAuthor
  featuredImage?: { url: string; alt: string }
  seo: BlogSeo
}

type SaveState = "idle" | "dirty" | "saving" | "saved" | "error"

function emptyValue(categories: { slug: string; name: string }[], businessName: string): EditorValue {
  return {
    title: "",
    slug: "",
    description: "",
    excerpt: "",
    body: "",
    category: categories[0]?.slug ?? "",
    tags: [],
    author: { name: businessName, role: "Founder" },
    seo: {},
  }
}

function fromContribution(
  contribution: BlogContributionView,
  categories: { slug: string; name: string }[],
  businessName: string,
): EditorValue {
  return {
    title: contribution.title,
    slug: contribution.slug,
    description: contribution.description,
    excerpt: contribution.excerpt,
    body: contribution.body,
    category: contribution.category || categories[0]?.slug || "",
    tags: contribution.tags,
    author: contribution.author ?? { name: businessName, role: "Founder" },
    featuredImage: contribution.featuredImage,
    seo: contribution.seo ?? {},
  }
}

function formatSaved(atMs: number | null): string {
  if (!atMs) return ""
  return new Date(atMs).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
}

function recoveryKeyFor(businessId: string, contributionId: string | null): string {
  return `atai:blog-contributor-draft:${businessId}:${contributionId ?? "new"}`
}

function fingerprint(value: EditorValue): string {
  return JSON.stringify([
    value.title,
    value.slug,
    value.description,
    value.excerpt,
    value.body,
    value.category,
    value.tags,
    value.author,
    value.featuredImage ?? null,
    value.seo,
  ])
}

function readRecovery(key: string): { atMs: number; value: EditorValue } | null {
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { atMs?: number; value?: Partial<EditorValue> } | null
    if (!parsed?.value || typeof parsed.value.title !== "string" || typeof parsed.value.body !== "string") {
      return null
    }
    const base: EditorValue = {
      title: "",
      slug: "",
      description: "",
      excerpt: "",
      body: "",
      category: "",
      tags: [],
      author: { name: "", role: "Founder" },
      seo: {},
    }
    return {
      atMs: parsed.atMs ?? 0,
      value: {
        ...base,
        ...parsed.value,
        tags: Array.isArray(parsed.value.tags) ? parsed.value.tags : base.tags,
        author: parsed.value.author ?? base.author,
        seo: parsed.value.seo ?? base.seo,
      },
    }
  } catch {
    return null
  }
}

function writeRecovery(key: string, value: EditorValue): void {
  try {
    window.localStorage.setItem(key, JSON.stringify({ atMs: Date.now(), value }))
  } catch {
    // Private mode or a full quota: saving still protects the post.
  }
}

function clearRecovery(key: string): void {
  try {
    window.localStorage.removeItem(key)
  } catch {
    // Nothing to clean up if storage was unreachable.
  }
}

export function BlogArticleEditor({
  businessId,
  contribution,
  categories,
  businessName,
  blogSiteUrl,
  creditRemaining,
  onSaved,
  onClose,
}: {
  businessId: string
  contribution: BlogContributionView | null
  categories: { slug: string; name: string }[]
  businessName: string
  blogSiteUrl: string
  creditRemaining: number
  onSaved: (contribution: BlogContributionView) => void
  onClose: () => void
}) {
  const [current, setCurrent] = useState<BlogContributionView | null>(contribution)
  const [value, setValue] = useState<EditorValue>(() =>
    contribution ? fromContribution(contribution, categories, businessName) : emptyValue(categories, businessName),
  )
  const [saveState, setSaveState] = useState<SaveState>("idle")
  const [savedAt, setSavedAt] = useState<number | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState<"save" | "submit" | "delete" | "audit" | null>(null)
  const [tab, setTab] = useState("preview")
  const [audit, setAudit] = useState<BlogAuditReport | null>(null)
  const [auditLoading, setAuditLoading] = useState(false)
  const [recovered, setRecovered] = useState<{ atMs: number; value: EditorValue } | null>(null)
  const bodyRef = useRef<HTMLTextAreaElement | null>(null)
  const dirtyRef = useRef(false)
  const editable = !current || isEditableContribution(current.status)
  const editableRef = useRef(editable)
  editableRef.current = editable
  const recoveryKey = recoveryKeyFor(businessId, current?.id ?? null)
  const initialValue = useRef(value)

  useEffect(() => {
    const snapshot = readRecovery(recoveryKey)
    if (!snapshot) return
    if (fingerprint(snapshot.value) === fingerprint(initialValue.current)) {
      clearRecovery(recoveryKey)
      return
    }
    setRecovered(snapshot)
  }, [recoveryKey])

  useEffect(() => {
    if (!dirtyRef.current) return
    const timer = setTimeout(() => writeRecovery(recoveryKey, value), 800)
    return () => clearTimeout(timer)
  }, [value, recoveryKey])

  useEffect(() => {
    if (!dirtyRef.current) return
    const handler = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener("beforeunload", handler)
    return () => window.removeEventListener("beforeunload", handler)
  }, [value])

  const set = useCallback(<K extends keyof EditorValue>(key: K, next: EditorValue[K]) => {
    if (!editableRef.current) return
    dirtyRef.current = true
    setValue((currentValue) => ({ ...currentValue, [key]: next }))
    setSaveState("dirty")
  }, [])

  const words = useMemo(() => wordCount(value.body), [value.body])
  const effectiveCredits = current?.creditCharged ? 1 : creditRemaining
  const blockers = submissionBlockers({
    title: value.title,
    description: value.description,
    body: value.body,
    category: value.category,
    words,
    creditRemaining: effectiveCredits,
  })

  const payload = useMemo(() => {
    const image = value.featuredImage
    return {
      title: value.title.trim(),
      slug: value.slug.trim() || undefined,
      description: value.description.trim(),
      excerpt: value.excerpt.trim() || undefined,
      body: value.body,
      category: value.category,
      tags: value.tags,
      author: value.author,
      featuredImage:
        image?.url?.trim()
          ? { url: image.url.trim(), alt: image.alt?.trim() || value.title.trim() || "Article image" }
          : undefined,
      seo: value.seo,
    }
  }, [value])

  async function persist(): Promise<BlogContributionView | null> {
    if (!editableRef.current) return null
    setSaveState("saving")
    setMessage(null)
    try {
      const response = current
        ? await patchJson<{ contribution: BlogContributionView }>(
            `/api/businesses/${businessId}/blog/${current.id}`,
            payload,
          )
        : await postJson<{ contribution: BlogContributionView }>(`/api/businesses/${businessId}/blog`, payload)
      const saved = response.contribution
      setCurrent(saved)
      setValue(fromContribution(saved, categories, businessName))
      dirtyRef.current = false
      setSaveState("saved")
      setSavedAt(Date.now())
      clearRecovery(recoveryKey)
      clearRecovery(recoveryKeyFor(businessId, saved.id))
      onSaved(saved)
      return saved
    } catch (error) {
      setSaveState("error")
      setMessage(error instanceof Error ? error.message : "The draft could not be saved.")
      return null
    }
  }

  async function save() {
    setBusy("save")
    const saved = await persist()
    if (saved) toast.success("Draft saved.")
    setBusy(null)
  }

  async function submit() {
    if (blockers.length > 0) {
      setMessage(blockers.join(" "))
      return
    }
    setBusy("submit")
    setMessage(null)
    try {
      let target = current
      if (!target || dirtyRef.current) {
        target = await persist()
        if (!target) return
      }
      const response = await postJson<{ contribution: BlogContributionView }>(
        `/api/businesses/${businessId}/blog/${target.id}/submit`,
      )
      onSaved(response.contribution)
      toast.success("Sent to an editor. You will see the decision here.")
      onClose()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The post could not be submitted.")
    } finally {
      setBusy(null)
    }
  }

  async function removeDraft() {
    if (!current || current.status !== "draft") return
    if (!window.confirm("Delete this draft? This cannot be undone.")) return
    setBusy("delete")
    setMessage(null)
    try {
      await deleteJson(`/api/businesses/${businessId}/blog/${current.id}`)
      clearRecovery(recoveryKey)
      toast.success("Draft deleted.")
      onClose()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The draft could not be deleted.")
    } finally {
      setBusy(null)
    }
  }

  async function runAudit() {
    if (!current) return
    setBusy("audit")
    setAuditLoading(true)
    setMessage(null)
    try {
      const response = await jsonFetcher<{ report: BlogAuditReport }>(
        `/api/businesses/${businessId}/blog/${current.id}/audit`,
      )
      setAudit(response.report)
      setTab("audit")
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The audit could not be run.")
    } finally {
      setAuditLoading(false)
      setBusy(null)
    }
  }

  function applyRecovered() {
    if (!recovered) return
    dirtyRef.current = true
    setValue(recovered.value)
    setSaveState("dirty")
    clearRecovery(recoveryKey)
    setRecovered(null)
    setMessage("Recovered the unsaved writing from this browser. Save the draft to keep it.")
  }

  function discardRecovered() {
    clearRecovery(recoveryKey)
    setRecovered(null)
  }

  function handleClose() {
    if (dirtyRef.current && !window.confirm("Leave without saving? Your writing is kept in this browser.")) return
    onClose()
  }

  const saveLabel =
    saveState === "saving"
      ? "Saving…"
      : saveState === "error"
        ? "Last save failed — your changes are still here."
        : saveState === "dirty"
          ? "Unsaved changes"
          : savedAt
            ? `Saved ${formatSaved(savedAt)}`
            : current
              ? "Saved"
              : "Not saved yet"

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <button
            type="button"
            onClick={handleClose}
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" aria-hidden /> All posts
          </button>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight">{current ? "Edit post" : "New post"}</h2>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <Chip tone={STATUS_TONE[current?.status ?? "draft"]}>
              {CONTRIBUTION_STATUS_LABELS[current?.status ?? "draft"]}
            </Chip>
            <span>{saveLabel}</span>
            <span aria-hidden>·</span>
            <span>Publishing is an editor&apos;s decision.</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => setTab("preview")}>
            <Eye className="size-4" aria-hidden /> Preview
          </Button>
          {editable ? (
            <>
              <Button type="button" variant="outline" size="sm" onClick={() => void save()} disabled={busy !== null}>
                {busy === "save" ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                ) : (
                  <Save className="size-4" aria-hidden />
                )}
                Save draft
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => void submit()}
                disabled={busy !== null || blockers.length > 0}
              >
                {busy === "submit" ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                ) : (
                  <Send className="size-4" aria-hidden />
                )}
                Submit for review
              </Button>
            </>
          ) : (
            <Chip tone="muted">Read only</Chip>
          )}
        </div>
      </div>

      {!editable ? (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/5 px-4 py-3 text-sm text-amber-800 dark:text-amber-300">
          {current?.status === "in_review"
            ? "This post is with an editor. It can be edited again if it comes back with changes."
            : "This post is published. It cannot be edited from the Blog Studio."}
        </div>
      ) : null}

      {recovered ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary/5 px-4 py-3">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
            <div>
              <p className="text-sm font-medium">This browser holds writing that was never saved</p>
              <p className="text-xs text-muted-foreground">
                Snapshot from {formatSaved(recovered.atMs)}. Restoring brings back the text and fields; it never
                changes the post&apos;s status.
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" onClick={discardRecovered}>
              Discard
            </Button>
            <Button type="button" size="sm" onClick={applyRecovered}>
              Restore it
            </Button>
          </div>
        </div>
      ) : null}

      {message ? (
        <p role="alert" className="rounded-lg border border-border bg-card px-3 py-2 text-sm text-muted-foreground">
          {message}
        </p>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-6">
          <section className="space-y-4 rounded-xl border border-border bg-card p-4">
            <div className="space-y-1.5">
              <Label htmlFor="post-title">Title</Label>
              <Input
                id="post-title"
                value={value.title}
                disabled={!editable}
                maxLength={200}
                onChange={(event) => set("title", event.target.value)}
                placeholder="A descriptive headline"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="post-slug">URL slug</Label>
              <Input
                id="post-slug"
                value={value.slug}
                disabled={!editable}
                onChange={(event) => set("slug", event.target.value)}
                placeholder="how-we-doubled-repeat-orders"
                className="font-mono text-sm"
              />
              <p className="text-xs text-muted-foreground">
                Leave it blank and the slug follows the title. Lowercase letters, numbers and hyphens only.
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="post-description">Meta description</Label>
              <Textarea
                id="post-description"
                rows={2}
                value={value.description}
                disabled={!editable}
                maxLength={320}
                onChange={(event) => set("description", event.target.value)}
                placeholder="50–160 characters describing the post. This is the search snippet."
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="post-excerpt">Excerpt</Label>
              <Textarea
                id="post-excerpt"
                rows={2}
                value={value.excerpt}
                disabled={!editable}
                maxLength={500}
                onChange={(event) => set("excerpt", event.target.value)}
                placeholder="Short card summary shown on listing pages"
              />
            </div>
          </section>

          <section className="overflow-hidden rounded-xl border border-border bg-card">
            <div className="border-b border-border px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label htmlFor="post-body">Post body (Markdown)</Label>
                <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                  {words} words · {MIN_CONTRIBUTION_WORDS} minimum
                </span>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Headings, lists, tables, quotes and code blocks are supported. Start at H2 — the title is the page H1.
              </p>
            </div>
            {editable ? (
              <MarkdownToolbar value={value.body} onChange={(next) => set("body", next)} textareaRef={bodyRef} />
            ) : null}
            <Textarea
              id="post-body"
              ref={bodyRef}
              value={value.body}
              disabled={!editable}
              onChange={(event) => set("body", event.target.value)}
              rows={26}
              className="min-h-[420px] max-h-[70vh] field-sizing-fixed overflow-y-auto rounded-none border-0 font-mono text-[13px] leading-6 focus-visible:ring-0"
              placeholder={"## The problem\n\nWhat was broken, and what it cost you.\n\n## What we changed\n\n..."}
            />
            <p className="border-t border-border px-4 py-2 text-xs text-muted-foreground">
              The Preview tab uses the same renderer as the live Atai blog page. A blank line separates paragraphs.
            </p>
          </section>

          <Tabs value={tab} onValueChange={setTab}>
            <TabsList className="h-auto w-full flex-wrap justify-start gap-1 group-data-horizontal/tabs:h-auto">
              <TabsTrigger value="preview">Preview</TabsTrigger>
              <TabsTrigger value="seo">SEO</TabsTrigger>
              <TabsTrigger value="audit">Audit</TabsTrigger>
              <TabsTrigger value="review">Review</TabsTrigger>
            </TabsList>
            <TabsContent value="preview" className="mt-4">
              <div className="rounded-xl border border-border bg-card p-4 sm:p-6">
                <div className="max-h-[75vh] min-h-0 overflow-y-auto pr-1">
                  <ArticlePreview
                    article={{
                      title: value.title,
                      description: value.description,
                      excerpt: value.excerpt,
                      body: value.body,
                      category: value.category,
                      tags: value.tags,
                      featuredImage: value.featuredImage,
                      seo: value.seo,
                      author: value.author,
                      updatedAt: current ? new Date(current.updatedAt).toISOString().slice(0, 10) : undefined,
                    }}
                  />
                </div>
              </div>
            </TabsContent>
            <TabsContent value="seo" className="mt-4">
              <div className="rounded-xl border border-border bg-card p-4">
                <SeoPanel
                  seo={value.seo}
                  onChange={(next) => set("seo", next)}
                  siteUrl={blogSiteUrl}
                  slug={value.slug || current?.slug || "slug"}
                  title={value.title || "Article title"}
                  description={value.description || "Article description"}
                />
              </div>
            </TabsContent>
            <TabsContent value="audit" className="mt-4">
              <div className="rounded-xl border border-border bg-card p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium">Content &amp; SEO audit</p>
                    <p className="text-xs text-muted-foreground">
                      Checks structure, metadata, evidence and freshness. It never publishes for you.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void runAudit()}
                    disabled={!current || busy !== null}
                    title={current ? undefined : "Save the draft first — the audit reads the stored post."}
                  >
                    <Search className="size-4" aria-hidden /> {auditLoading ? "Auditing…" : "Run audit"}
                  </Button>
                </div>
                {audit ? (
                  <AuditPanel findings={audit.findings} score={audit.score} wordCount={audit.wordCount} />
                ) : (
                  <p className="text-sm text-muted-foreground">
                    {current
                      ? "Run the audit to see specific findings and fixes."
                      : "The audit reads the stored post, so save the draft first."}
                  </p>
                )}
              </div>
            </TabsContent>
            <TabsContent value="review" className="mt-4">
              <div className="space-y-4 rounded-xl border border-border bg-card p-4">
                <div>
                  <p className="text-sm font-medium">Ready for an editor?</p>
                  <p className="text-xs text-muted-foreground">
                    An editor reads every post before it is published. These are the same checks the submit button
                    uses.
                  </p>
                </div>
                {blockers.length > 0 ? (
                  <ul className="space-y-1 text-sm text-amber-700 dark:text-amber-300">
                    {blockers.map((blocker) => (
                      <li key={blocker}>· {blocker}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="flex items-center gap-1.5 text-sm text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="size-4" aria-hidden /> Ready to submit.
                  </p>
                )}
                <dl className="grid gap-2 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-xs text-muted-foreground">Words</dt>
                    <dd>
                      {words} <span className="text-muted-foreground">(minimum {MIN_CONTRIBUTION_WORDS})</span>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Post credits</dt>
                    <dd>
                      {current?.creditCharged
                        ? "Already spent on this post"
                        : `${creditRemaining} left in this package`}
                    </dd>
                  </div>
                </dl>
                <p className="text-xs leading-5 text-muted-foreground">{CONTRIBUTION_LICENCE}</p>
                <p className="text-xs leading-5 text-muted-foreground">
                  Publishing is not available here. After an editor approves the post, it goes live on the Atai blog
                  with your byline.
                </p>
              </div>
            </TabsContent>
          </Tabs>
        </div>

        <aside className="space-y-4">
          <section className="space-y-3 rounded-xl border border-border bg-card p-4">
            <Label>Writing playbook</Label>
            <p className="text-xs leading-5 text-muted-foreground">
              The format, examples and indexing checks behind a strong Atai post.
            </p>
            <BlogWritingPlaybookDownload label="Download the playbook (.md)" className="w-full" />
          </section>

          <section className="space-y-3 rounded-xl border border-border bg-card p-4">
            <Label>Review</Label>
            <p className="text-sm leading-6 text-muted-foreground">
              Save drafts and send the post to an editor. Publishing happens on the Atai side after approval.
            </p>
            {current?.status === "rejected" && current.reviewNote ? (
              <p className="rounded-lg bg-amber-500/10 px-2.5 py-2 text-xs leading-5 text-amber-800 dark:text-amber-300">
                Editor: {current.reviewNote}
              </p>
            ) : null}
            {editable ? (
              <div className="space-y-2">
                <Button
                  type="button"
                  className="w-full"
                  size="sm"
                  onClick={() => void submit()}
                  disabled={busy !== null || blockers.length > 0}
                >
                  <Send className="size-4" aria-hidden /> Submit for review
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  size="sm"
                  onClick={() => void save()}
                  disabled={busy !== null}
                >
                  <Save className="size-4" aria-hidden /> Save draft
                </Button>
              </div>
            ) : null}
            <p className="text-xs leading-5 text-muted-foreground">
              A post credit is spent when you submit, not when you start.
            </p>
          </section>

          <section className="space-y-3 rounded-xl border border-border bg-card p-4">
            <Label>Classification</Label>
            <div className="space-y-1.5">
              <Label htmlFor="post-category" className="text-xs text-muted-foreground">
                Category
              </Label>
              <select
                id="post-category"
                value={value.category}
                disabled={!editable}
                onChange={(event) => set("category", event.target.value)}
                className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm"
              >
                {categories.map((category) => (
                  <option key={category.slug} value={category.slug}>
                    {category.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="post-tags" className="text-xs text-muted-foreground">
                Tags (comma separated)
              </Label>
              <Input
                id="post-tags"
                value={value.tags.join(", ")}
                disabled={!editable}
                onChange={(event) =>
                  set(
                    "tags",
                    event.target.value
                      .split(",")
                      .map((tag) => tag.trim())
                      .filter(Boolean),
                  )
                }
                placeholder="retention, email"
              />
            </div>
          </section>

          <section className="space-y-3 rounded-xl border border-border bg-card p-4">
            <Label>Author</Label>
            <div className="space-y-1.5">
              <Label htmlFor="post-author-name" className="text-xs text-muted-foreground">
                Name
              </Label>
              <Input
                id="post-author-name"
                value={value.author.name}
                disabled={!editable}
                onChange={(event) => set("author", { ...value.author, name: event.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="post-author-role" className="text-xs text-muted-foreground">
                Role
              </Label>
              <Input
                id="post-author-role"
                value={value.author.role ?? ""}
                disabled={!editable}
                onChange={(event) => set("author", { ...value.author, role: event.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="post-author-bio" className="text-xs text-muted-foreground">
                Bio
              </Label>
              <Textarea
                id="post-author-bio"
                rows={3}
                value={value.author.bio ?? ""}
                disabled={!editable}
                onChange={(event) => set("author", { ...value.author, bio: event.target.value })}
              />
            </div>
          </section>

          <section className="space-y-3 rounded-xl border border-border bg-card p-4">
            <Label>Featured image</Label>
            <div className="space-y-1.5">
              <Label htmlFor="post-image-url" className="text-xs text-muted-foreground">
                Image URL
              </Label>
              <Input
                id="post-image-url"
                value={value.featuredImage?.url ?? ""}
                disabled={!editable}
                onChange={(event) =>
                  set("featuredImage", { url: event.target.value, alt: value.featuredImage?.alt ?? "" })
                }
                placeholder="https://…"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="post-image-alt" className="text-xs text-muted-foreground">
                Alt text
              </Label>
              <Input
                id="post-image-alt"
                value={value.featuredImage?.alt ?? ""}
                disabled={!editable}
                onChange={(event) =>
                  set("featuredImage", { url: value.featuredImage?.url ?? "", alt: event.target.value })
                }
                placeholder="Describe the image"
              />
            </div>
          </section>

          {current?.status === "draft" && editable ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full text-destructive"
              onClick={() => void removeDraft()}
              disabled={busy !== null}
            >
              <Trash2 className="size-4" aria-hidden /> Delete draft
            </Button>
          ) : null}

          <p className={cn("flex items-start gap-2 text-xs text-muted-foreground")}>
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            An editor reviews every post. Publishing makes the article public and eligible for indexing; approval is
            at Atai&apos;s discretion.
          </p>
        </aside>
      </div>
    </div>
  )
}
