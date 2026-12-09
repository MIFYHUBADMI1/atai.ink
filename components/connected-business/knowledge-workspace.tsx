"use client"

import { useMemo, useRef, useState, type ReactNode } from "react"
import {
  AlertCircle,
  AppWindow,
  ArrowUpRight,
  CheckCircle2,
  Database,
  FileText,
  Globe2,
  Layers3,
  LibraryBig,
  LockKeyhole,
  MessagesSquare,
  NotebookPen,
  RefreshCw,
  Search,
  SearchCheck,
  Sparkles,
  Trash2,
  UploadCloud,
} from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { relativeTime } from "@/lib/client/format"
import type {
  KnowledgeDocumentView,
  KnowledgeOverviewView,
  KnowledgeSearchHit,
  KnowledgeSearchResponse,
  KnowledgeSource,
  KnowledgeSyncResponse,
  KnowledgeUploadResponse,
  SyncableKnowledgeSource,
} from "@/lib/types/business-knowledge"
import { knowledgeSourceLabel } from "@/lib/types/business-knowledge"
import { cn } from "@/lib/utils"
import { Chip, SectionCard, StatTile } from "./page-ui"

const SOURCE_ICON: Record<KnowledgeSource, typeof Globe2> = {
  website: Globe2,
  assessment: Sparkles,
  applications: AppWindow,
  seo_audit: SearchCheck,
  conversation: MessagesSquare,
  upload: FileText,
  note: NotebookPen,
}

const SUGGESTED_QUERIES = [
  "What are our top priorities?",
  "What do customers struggle with?",
  "What did the SEO audit find?",
  "Which pages are underperforming?",
  "What have we promised customers?",
]

const TEXT_FILE_ACCEPT =
  ".txt,.md,.markdown,.csv,.json,.html,.htm,.xml,.yaml,.yml,.log,text/plain,text/markdown,text/csv,application/json,text/html"

const TEXT_FILE_EXTENSIONS = /\.(txt|md|markdown|csv|json|html?|xml|ya?ml|log)$/i

function isTextFile(file: File): boolean {
  return file.type.startsWith("text/") || /json|xml|yaml/.test(file.type) || TEXT_FILE_EXTENSIONS.test(file.name)
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B"
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function safeExternalUrl(value: string | undefined): string | undefined {
  if (!value) return undefined
  try {
    const parsed = new URL(value)
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.toString() : undefined
  } catch {
    return undefined
  }
}

function relevanceLabel(score: number): string {
  if (score >= 0.55) return "Strong match"
  if (score >= 0.3) return "Relevant"
  return "Background"
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

function highlighted(text: string, query: string): ReactNode {
  const tokens = [...new Set(query.toLowerCase().split(/[^a-z0-9]+/i).filter((token) => token.length >= 2))]
  if (tokens.length === 0) return text
  const pattern = new RegExp(`(${tokens.map(escapeRegExp).join("|")})`, "gi")
  return text.split(pattern).map((part, index) =>
    tokens.includes(part.toLowerCase()) ? (
      <mark key={index} className="rounded bg-primary/15 px-0.5 text-foreground">
        {part}
      </mark>
    ) : (
      part
    ),
  )
}

async function requestJson<T>(url: string, init: RequestInit, timeoutMs = 120_000): Promise<T> {
  const response = await fetch(url, {
    credentials: "include",
    ...init,
    signal: AbortSignal.timeout(timeoutMs),
  })
  const body = (await response.json().catch(() => null)) as
    | { ok: true; data: T }
    | { ok: false; error?: { code?: string; message?: string } }
    | null
  if (!body || typeof body !== "object" || !("ok" in body)) {
    throw new Error(`Request failed (${response.status})`)
  }
  if (!body.ok) throw new Error(body.error?.message ?? `Request failed (${response.status})`)
  return body.data
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback
}

export function KnowledgeWorkspace({
  businessId,
  overview: initialOverview,
  canManage,
  userId,
}: {
  businessId: string
  overview: KnowledgeOverviewView
  canManage: boolean
  userId: string
}) {
  const [overview, setOverview] = useState(initialOverview)
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<KnowledgeSearchHit[] | null>(null)
  const [searchMeta, setSearchMeta] = useState<KnowledgeSearchResponse | null>(null)
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)
  const [busySource, setBusySource] = useState<string | null>(null)
  const [mode, setMode] = useState<"file" | "note">("file")
  const [file, setFile] = useState<File | null>(null)
  const [fileText, setFileText] = useState("")
  const [noteTitle, setNoteTitle] = useState("")
  const [noteText, setNoteText] = useState("")
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [confirmingDelete, setConfirmingDelete] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  const sourcesReady = useMemo(
    () => overview.sources.filter((source) => source.syncable && source.available).length,
    [overview.sources],
  )

  async function runSearch(nextQuery = query) {
    const trimmed = nextQuery.trim()
    if (trimmed.length < 2) return
    setSearching(true)
    setSearchError(null)
    try {
      const data = await requestJson<KnowledgeSearchResponse>(
        `/api/businesses/${businessId}/knowledge/search`,
        {
          method: "POST",
          headers: { "content-type": "application/json", accept: "application/json" },
          body: JSON.stringify({ query: trimmed, limit: 8 }),
        },
        60_000,
      )
      setResults(data.results)
      setSearchMeta(data)
    } catch (error) {
      setSearchError(errorMessage(error, "The knowledge base could not answer that question. Please try again."))
      setResults([])
    } finally {
      setSearching(false)
    }
  }

  async function sync(source?: SyncableKnowledgeSource) {
    const key = source ?? "all"
    setBusySource(key)
    try {
      const data = await requestJson<KnowledgeSyncResponse>(
        `/api/businesses/${businessId}/knowledge/sync`,
        {
          method: "POST",
          headers: { "content-type": "application/json", accept: "application/json" },
          body: JSON.stringify(source ? { sources: [source] } : {}),
        },
        300_000,
      )
      setOverview(data.overview)
      const failed = data.results.filter((result) => result.status === "failed")
      if (failed.length > 0) {
        toast.error(`${failed.length} source${failed.length === 1 ? "" : "s"} could not finish indexing.`)
      } else {
        const indexed = data.results.reduce((sum, result) => sum + result.documents, 0)
        toast.success(
          indexed > 0
            ? `Indexed ${indexed} document${indexed === 1 ? "" : "s"} from ${source ? "that source" : "Atai's sources"}.`
            : "Everything is already up to date.",
        )
      }
      if (results !== null && query.trim().length >= 2) void runSearch(query)
    } catch (error) {
      toast.error(errorMessage(error, "The source could not be indexed. Please try again."))
    } finally {
      setBusySource(null)
    }
  }

  async function onFileChange(next: File | null) {
    setUploadError(null)
    setFile(null)
    setFileText("")
    if (!next) return
    if (!isTextFile(next)) {
      setUploadError("Choose a text file: .txt, .md, .csv, .json, .html, .xml, .yaml or .log.")
      return
    }
    if (next.size > 512 * 1024) {
      setUploadError("Choose a file smaller than 512 KB. Larger documents should be split into focused notes.")
      return
    }
    const text = await next.text().catch(() => "")
    if (text.trim().length < 20) {
      setUploadError("That file has too little readable text.")
      return
    }
    setFile(next)
    setFileText(text)
    if (!noteTitle.trim()) setNoteTitle(next.name.replace(/\.[^.]+$/, ""))
  }

  async function uploadFile() {
    if (!file || !fileText) return
    setUploading(true)
    setUploadError(null)
    try {
      const data = await requestJson<KnowledgeUploadResponse>(
        `/api/businesses/${businessId}/knowledge/documents`,
        {
          method: "POST",
          headers: { "content-type": "application/json", accept: "application/json" },
          body: JSON.stringify({
            title: noteTitle.trim() || file.name,
            fileName: file.name,
            mimeType: file.type || "text/plain",
            sizeBytes: file.size,
            text: fileText,
          }),
        },
        300_000,
      )
      setOverview(data.overview)
      setFile(null)
      setFileText("")
      setNoteTitle("")
      if (fileInput.current) fileInput.current.value = ""
      toast.success("File indexed. It is now searchable.")
    } catch (error) {
      setUploadError(errorMessage(error, "That file could not be indexed. Please try again."))
    } finally {
      setUploading(false)
    }
  }

  async function saveNote() {
    if (noteText.trim().length < 20) {
      setUploadError("Write at least a sentence before saving.")
      return
    }
    setUploading(true)
    setUploadError(null)
    try {
      const data = await requestJson<KnowledgeUploadResponse>(
        `/api/businesses/${businessId}/knowledge/documents`,
        {
          method: "POST",
          headers: { "content-type": "application/json", accept: "application/json" },
          body: JSON.stringify({
            title: noteTitle.trim() || "Untitled note",
            text: noteText,
          }),
        },
        300_000,
      )
      setOverview(data.overview)
      setNoteTitle("")
      setNoteText("")
      toast.success("Note saved. It is now searchable.")
    } catch (error) {
      setUploadError(errorMessage(error, "That note could not be saved. Please try again."))
    } finally {
      setUploading(false)
    }
  }

  async function deleteDocument(documentId: string) {
    setDeleting(documentId)
    try {
      const next = await requestJson<KnowledgeOverviewView>(
        `/api/businesses/${businessId}/knowledge/documents/${documentId}`,
        { method: "DELETE", headers: { accept: "application/json" } },
        60_000,
      )
      setOverview(next)
      setConfirmingDelete(null)
      toast.success("Document removed from the knowledge base.")
      if (results !== null && query.trim().length >= 2) void runSearch(query)
    } catch (error) {
      toast.error(errorMessage(error, "That document could not be removed."))
    } finally {
      setDeleting(null)
    }
  }

  function canDelete(document: KnowledgeDocumentView): boolean {
    return canManage || (document.visibility === "private" && document.ownerUserId === userId)
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          label="Documents"
          value={overview.stats.documents}
          hint="Sources Atai can cite"
          icon={LibraryBig}
          tone="primary"
        />
        <StatTile
          label="Passages"
          value={overview.stats.chunks}
          hint="Searchable chunks"
          icon={Layers3}
          tone="success"
        />
        <StatTile
          label="Sources"
          value={overview.stats.sources}
          hint={`${sourcesReady} ready to sync`}
          icon={Database}
          tone="warning"
        />
        <StatTile
          label="Last indexed"
          value={overview.stats.lastIndexedAt ? relativeTime(overview.stats.lastIndexedAt) : "Not yet"}
          hint={
            overview.embedding.model
              ? `${overview.embedding.provider === "cloudflare" ? "Semantic" : "Local"} · ${overview.embedding.model}`
              : "Sync a source to begin"
          }
          icon={RefreshCw}
        />
      </div>

      {!canManage ? (
        <div className="flex items-start gap-2 rounded-xl border border-border/70 bg-muted/40 px-3 py-2.5 text-xs leading-5 text-muted-foreground">
          <LockKeyhole className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span>
            You can search and read every shared source. Only the owner can add files, sync sources or remove shared
            documents. Your own saved conversations stay private to you.
          </span>
        </div>
      ) : null}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-5">
          <SectionCard
            icon={Search}
            title="Ask your business"
            description="Search the website read, assessment, applications, audits, notes and files Atai holds. Every answer names the source it came from."
            actions={
              searchMeta ? (
                <span className="text-[11px] text-muted-foreground">
                  {searchMeta.indexedChunks.toLocaleString("en-US")} passages · {searchMeta.tookMs} ms
                </span>
              ) : null
            }
          >
            <form
              onSubmit={(event) => {
                event.preventDefault()
                void runSearch()
              }}
              className="flex flex-col gap-3"
            >
              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="relative min-w-0 flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Ask what the business knows…"
                    aria-label="Search the business knowledge base"
                    className="h-10 pl-9"
                  />
                </div>
                <Button type="submit" loading={searching} loadingLabel="Searching" className="h-10 shrink-0">
                  Search
                </Button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {SUGGESTED_QUERIES.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => {
                      setQuery(suggestion)
                      void runSearch(suggestion)
                    }}
                    className="rounded-full border border-border/70 bg-background px-2.5 py-1 text-[11px] text-muted-foreground transition-colors hover:border-primary/30 hover:bg-primary/5 hover:text-foreground"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </form>

            <div className="mt-4">
              {searching ? (
                <SearchSkeleton />
              ) : searchError ? (
                <InlineState
                  tone="danger"
                  icon={<AlertCircle className="size-4" />}
                  title="Search is unavailable"
                  description={searchError}
                />
              ) : results === null ? (
                <InlineState
                  icon={<Sparkles className="size-4" />}
                  title="Ask a question in plain language"
                  description="Try a priority, a customer problem, a page, a promise or a number. Results quote the passage and link back to its source."
                />
              ) : results.length === 0 ? (
                <InlineState
                  icon={<Search className="size-4" />}
                  title={overview.stats.chunks > 0 ? "No passage matches that question" : "Nothing indexed yet"}
                  description={
                    overview.stats.chunks > 0
                      ? "Try a broader question, or sync another source so Atai has more to search."
                      : "Sync a source or add a note, then ask again."
                  }
                />
              ) : (
                <div className="flex flex-col gap-3">
                  {searchMeta?.sampled ? (
                    <p className="text-[11px] text-muted-foreground">
                      Searching the most recent {searchMeta.indexedChunks.toLocaleString("en-US")} passages.
                    </p>
                  ) : null}
                  {results.map((result) => (
                    <SearchResult key={result.chunkId} result={result} query={query} />
                  ))}
                </div>
              )}
            </div>
          </SectionCard>

          <SectionCard
            icon={UploadCloud}
            title="Add knowledge"
            description="Upload a text document or write a note. Files are cleaned, chunked and embedded so they can be cited in search."
          >
            {canManage ? (
              <div className="flex flex-col gap-4">
                <div className="inline-flex w-fit rounded-lg border border-border/70 bg-muted/30 p-1">
                  <button
                    type="button"
                    onClick={() => setMode("file")}
                    className={cn(
                      "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                      mode === "file" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    Upload a file
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode("note")}
                    className={cn(
                      "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                      mode === "note" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    Write a note
                  </button>
                </div>

                <Input
                  value={noteTitle}
                  onChange={(event) => setNoteTitle(event.target.value)}
                  placeholder={mode === "file" ? "Title (optional — defaults to the file name)" : "Note title"}
                  aria-label="Knowledge document title"
                />

                {mode === "file" ? (
                  <div className="flex flex-col gap-3">
                    <label
                      htmlFor="knowledge-file"
                      className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-muted/20 px-4 py-7 text-center transition-colors hover:border-primary/40 hover:bg-primary/5"
                    >
                      <span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/15">
                        <UploadCloud className="size-5" aria-hidden />
                      </span>
                      <span className="text-sm font-medium">{file ? file.name : "Choose a text file"}</span>
                      <span className="text-xs text-muted-foreground">
                        {file ? `${formatBytes(file.size)} · ${fileText.length.toLocaleString("en-US")} characters` : "TXT, Markdown, CSV, JSON, HTML, XML, YAML or log — up to 512 KB"}
                      </span>
                      <input
                        ref={fileInput}
                        id="knowledge-file"
                        type="file"
                        accept={TEXT_FILE_ACCEPT}
                        className="sr-only"
                        onChange={(event) => void onFileChange(event.target.files?.[0] ?? null)}
                      />
                    </label>
                    <Button
                      type="button"
                      onClick={() => void uploadFile()}
                      loading={uploading}
                      loadingLabel="Indexing file"
                      disabled={!file || !fileText || uploading}
                      className="w-full sm:w-fit"
                    >
                      Index file
                    </Button>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    <Textarea
                      value={noteText}
                      onChange={(event) => setNoteText(event.target.value)}
                      placeholder="What should Atai remember? A decision, a customer insight, a process, a constraint or a promise."
                      rows={5}
                      aria-label="Knowledge note"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[11px] text-muted-foreground">
                        {noteText.length.toLocaleString("en-US")} / 120,000 characters
                      </p>
                      <Button
                        type="button"
                        onClick={() => void saveNote()}
                        loading={uploading}
                        loadingLabel="Saving note"
                        disabled={noteText.trim().length < 20 || uploading}
                      >
                        Save note
                      </Button>
                    </div>
                  </div>
                )}

                {uploadError ? (
                  <p className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
                    {uploadError}
                  </p>
                ) : null}
              </div>
            ) : (
              <InlineState
                icon={<LockKeyhole className="size-4" />}
                title="Adding knowledge is owner-only"
                description="You can still search everything already indexed, including your own saved conversations."
              />
            )}
          </SectionCard>
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          <SectionCard
            icon={Database}
            title="Sources Atai can index"
            description="Sync from the evidence Atai already holds. Re-syncing replaces that source; it never duplicates it."
            actions={
              canManage ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void sync()}
                  loading={busySource === "all"}
                  loadingLabel="Syncing sources"
                  disabled={Boolean(busySource)}
                >
                  <RefreshCw className="size-3.5" aria-hidden />
                  Sync all
                </Button>
              ) : null
            }
          >
            <div className="flex flex-col divide-y divide-border/70">
              {overview.sources.map((source) => {
                const Icon = SOURCE_ICON[source.source]
                const busy = busySource === source.source
                return (
                  <div key={source.source} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                    <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                      <Icon className="size-4" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-sm font-medium">{source.label}</p>
                        {source.private ? <Chip tone="muted">Private</Chip> : null}
                        {source.syncable && source.available && source.documentCount === 0 ? (
                          <Chip tone="warning">Ready</Chip>
                        ) : null}
                        {source.documentCount > 0 ? <Chip tone="success">{source.documentCount} indexed</Chip> : null}
                      </div>
                      <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{source.description}</p>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        {source.documentCount > 0
                          ? `${source.chunkCount.toLocaleString("en-US")} passages${source.lastIndexedAt ? ` · ${relativeTime(source.lastIndexedAt)}` : ""}`
                          : source.available
                            ? "Ready to index"
                            : "Nothing to index yet"}
                      </p>
                    </div>
                    {canManage && source.syncable ? (
                      <Button
                        type="button"
                        size="xs"
                        variant="ghost"
                        onClick={() => void sync(source.source as SyncableKnowledgeSource)}
                        loading={busy}
                        loadingLabel={`Syncing ${source.label}`}
                        disabled={Boolean(busySource)}
                        className="shrink-0"
                      >
                        Sync
                      </Button>
                    ) : null}
                  </div>
                )
              })}
            </div>
          </SectionCard>

          <SectionCard
            icon={LibraryBig}
            title="Library"
            description="The most recent documents in this business's knowledge base."
          >
            {overview.documents.length === 0 ? (
              <InlineState
                icon={<LibraryBig className="size-4" />}
                title="Your knowledge base is empty"
                description="Sync a source above or add a note. Atai will cite the exact document in every answer."
              />
            ) : (
              <div className="flex flex-col divide-y divide-border/70">
                {overview.documents.map((document) => {
                  const Icon = SOURCE_ICON[document.source]
                  const confirming = confirmingDelete === document.id
                  return (
                    <div key={document.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                      <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                        <Icon className="size-4" aria-hidden />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="min-w-0 truncate text-sm font-medium">{document.title}</p>
                          {document.visibility === "private" ? <Chip tone="muted">Private</Chip> : null}
                          {document.status === "failed" ? <Chip tone="danger">Failed</Chip> : null}
                        </div>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          {knowledgeSourceLabel(document.source)}
                          {" · "}
                          {document.chunkCount.toLocaleString("en-US")} passages · {relativeTime(document.updatedAt)}
                        </p>
                        {document.status === "failed" && document.error ? (
                          <p className="mt-1 text-[11px] text-destructive">{document.error}</p>
                        ) : null}
                        {confirming ? (
                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            <span className="text-[11px] text-muted-foreground">Remove this document and its passages?</span>
                            <Button
                              type="button"
                              size="xs"
                              variant="destructive"
                              loading={deleting === document.id}
                              onClick={() => void deleteDocument(document.id)}
                            >
                              Remove
                            </Button>
                            <Button type="button" size="xs" variant="ghost" onClick={() => setConfirmingDelete(null)}>
                              Cancel
                            </Button>
                          </div>
                        ) : null}
                      </div>
                      {canDelete(document) && !confirming ? (
                        <Button
                          type="button"
                          size="icon-xs"
                          variant="ghost"
                          aria-label={`Remove ${document.title}`}
                          onClick={() => setConfirmingDelete(document.id)}
                          className="shrink-0 text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="size-3.5" aria-hidden />
                        </Button>
                      ) : null}
                    </div>
                  )
                })}
              </div>
            )}
          </SectionCard>
        </div>
      </div>
    </div>
  )
}

function SearchResult({ result, query }: { result: KnowledgeSearchHit; query: string }) {
  const Icon = SOURCE_ICON[result.source]
  const href = safeExternalUrl(result.url)
  return (
    <article className="rounded-xl border border-border/70 bg-background/70 p-4">
      <div className="flex flex-wrap items-center gap-1.5">
        <Chip tone="primary">
          <Icon className="size-3" aria-hidden />
          {result.sourceLabel}
        </Chip>
        {result.visibility === "private" ? <Chip tone="muted">Private</Chip> : null}
        <span className="ml-auto font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
          {relevanceLabel(result.score)}
        </span>
      </div>
      <h3 className="mt-2 text-sm font-semibold tracking-tight">{result.title}</h3>
      <p className="mt-1 text-sm leading-6 text-muted-foreground">{highlighted(result.snippet, query)}</p>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex min-w-0 items-center gap-1.5 text-[11px] text-muted-foreground">
          <CheckCircle2 className="size-3 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
          <span className="truncate">Cited from {result.citation.title}</span>
        </span>
        {href ? (
          <a
            href={href}
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-primary hover:underline"
          >
            Open source
            <ArrowUpRight className="size-3" aria-hidden />
          </a>
        ) : null}
      </div>
    </article>
  )
}

function InlineState({
  icon,
  title,
  description,
  tone = "muted",
}: {
  icon: ReactNode
  title: string
  description: string
  tone?: "muted" | "danger"
}) {
  return (
    <div
      className={cn(
        "flex items-start gap-3 rounded-xl border border-dashed p-4",
        tone === "danger" ? "border-destructive/30 bg-destructive/5" : "border-border/70 bg-muted/20",
      )}
    >
      <span
        className={cn(
          "mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg",
          tone === "danger" ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary",
        )}
      >
        {icon}
      </span>
      <div className="min-w-0">
        <p className={cn("text-sm font-medium", tone === "danger" ? "text-destructive" : "text-foreground")}>{title}</p>
        <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{description}</p>
      </div>
    </div>
  )
}

function SearchSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-busy="true" aria-label="Searching the knowledge base">
      {[0, 1, 2].map((index) => (
        <div key={index} className="animate-pulse rounded-xl border border-border/70 bg-background/70 p-4">
          <div className="h-3 w-24 rounded bg-muted" />
          <div className="mt-3 h-4 w-2/3 rounded bg-muted" />
          <div className="mt-2 h-3 w-full rounded bg-muted" />
          <div className="mt-1.5 h-3 w-5/6 rounded bg-muted" />
        </div>
      ))}
    </div>
  )
}
