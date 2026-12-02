"use client"

import { memo, useCallback, useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  CircleDot,
  Clipboard,
  Clock,
  GitBranch,
  KeyRound,
  LayoutGrid,
  ListChecks,
  Loader2,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { LoadingButton } from "@/components/ui/loading-button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { jsonFetcher, patchJson, postJson } from "@/lib/client/api"
import { formatLocalDate, formatLocalDateTime } from "@/lib/client/format"
import { cn } from "@/lib/utils"
import { useClientStore } from "@/lib/store/client-store"
import { reuseBuilder } from "@/lib/store/reconcile"
import type {
  BuilderConnectionView,
  BuilderDashboard,
  ImplementationTaskView,
} from "@/lib/connected-business/builders/service"
import { CAPABILITY_LABEL, PROVIDER_META } from "@/lib/connected-business/builders/provider-meta"
import type { BuilderProvider, ImplementationTaskStatus, ProviderCapability } from "@/lib/types/builder"
import { BuilderHero } from "./builder-hero"
import { BuilderInfoBanner, BuilderProCard, HowItWorks } from "./builder-sections"
import { Chip, SectionCard } from "./page-ui"
import { ProviderLogo } from "./provider-logo"

const STATUS_LABEL: Record<ImplementationTaskStatus, string> = {
  draft: "Draft",
  awaiting_review: "Awaiting your review",
  approved: "Approved",
  dispatching: "Dispatching",
  dispatched: "Dispatched",
  agent_working: "Agent working",
  awaiting_input: "Needs your input",
  awaiting_change_review: "Changes ready for review",
  completed: "Completed",
  failed: "Failed",
  cancelled: "Cancelled",
}

const STATUS_TONE: Record<ImplementationTaskStatus, "muted" | "primary" | "success" | "warning" | "danger"> = {
  draft: "muted",
  awaiting_review: "warning",
  approved: "primary",
  dispatching: "warning",
  dispatched: "primary",
  agent_working: "primary",
  awaiting_input: "warning",
  awaiting_change_review: "success",
  completed: "success",
  failed: "danger",
  cancelled: "muted",
}

const MODE_COPY = {
  direct: { label: "Direct dispatch", detail: "Atai sends the brief to the provider and can read execution status." },
  handoff: { label: "GitHub handoff", detail: "Atai opens a structured GitHub Issue; your agent picks it up from there." },
  link: { label: "Prompt link", detail: "Atai prepares the prompt and a link you can open in the provider." },
} as const

const PROVIDER_SETUP: Record<BuilderProvider, { title: string; steps: readonly string[] }> = {
  cursor: {
    title: "Connect Cursor Cloud Agents",
    steps: [
      "Choose the GitHub repository Cursor should work in.",
      "Paste a Cursor Cloud Agents API key for this connection.",
      "Atai dispatches the brief and tracks the agent run.",
    ],
  },
  github: {
    title: "Open an issue in your repository",
    steps: [
      "Connect the GitHub account that can write to the repository.",
      "Choose the repository Atai may open issues in.",
      "Atai opens a structured issue for your agent or Copilot.",
    ],
  },
  lovable: {
    title: "Connect Lovable through MCP",
    steps: [
      "Create your own Lovable OAuth client in Workspace settings.",
      "Add Atai's redirect URI and the requested scopes.",
      "Authorize Lovable, then choose the project Atai may update.",
    ],
  },
  replit: {
    title: "Hand off through GitHub",
    steps: [
      "Connect the GitHub account that can write to the repository.",
      "Choose the repository Replit is connected to.",
      "Atai opens an issue; Replit picks it up from the repository.",
    ],
  },
  bolt: {
    title: "Hand off through GitHub",
    steps: [
      "Connect the GitHub account that can write to the repository.",
      "Choose the repository behind your Bolt project.",
      "Atai opens an issue; Bolt does not run from Atai.",
    ],
  },
  v0: {
    title: "Hand off through GitHub",
    steps: [
      "Connect the GitHub account that can write to the repository.",
      "Choose the repository behind your v0 project.",
      "Atai opens an issue for your agent to implement.",
    ],
  },
  github_copilot: {
    title: "Publish an issue for Copilot",
    steps: [
      "Connect the GitHub account that can write to the repository.",
      "Choose the repository Copilot works in.",
      "Atai opens an issue Copilot can work from.",
    ],
  },
  windsurf: {
    title: "Hand off through GitHub",
    steps: [
      "Connect the GitHub account that can write to the repository.",
      "Choose the repository Windsurf works in.",
      "Atai opens an issue; Windsurf picks it up from there.",
    ],
  },
}

function CapabilityChips({ provider, capabilities }: { provider: BuilderProvider; capabilities: ProviderCapability[] }) {
  const mode = PROVIDER_META[provider].mode
  const caps: readonly ProviderCapability[] = capabilities.length > 0
    ? capabilities
    : mode === "direct"
      ? ["direct_dispatch", "execution_status", "pull_request"]
      : mode === "link"
        ? ["prompt_link", "task_handoff"]
        : ["issue_handoff", "task_handoff"]
  return (
    <div className="flex flex-wrap gap-1.5">
      {caps.map((cap) => (
        <Chip key={cap} tone="muted">{CAPABILITY_LABEL[cap]}</Chip>
      ))}
    </div>
  )
}

function CopyButton({ text, label = "Copy prompt" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={() => {
        void navigator.clipboard.writeText(text).then(() => {
          setCopied(true)
          setTimeout(() => setCopied(false), 1500)
        })
      }}
    >
      {copied ? <Check className="size-3.5" /> : <Clipboard className="size-3.5" />}
      {copied ? "Copied" : label}
    </Button>
  )
}

function SetupSteps({ steps }: { steps: readonly string[] }) {
  return (
    <ol className="grid gap-2 sm:grid-cols-3">
      {steps.map((step, index) => (
        <li key={step} className="min-w-0 rounded-xl border border-border bg-background/60 p-3">
          <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
            {String(index + 1).padStart(2, "0")}
          </span>
          <p className="mt-1 text-xs leading-5 text-foreground">{step}</p>
        </li>
      ))}
    </ol>
  )
}

function ModeBadge({ mode }: { mode: "direct" | "handoff" | "link" }) {
  const copy = MODE_COPY[mode]
  const Icon = mode === "handoff" ? GitBranch : mode === "direct" ? Send : ArrowUpRight
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-primary">
      <Icon className="size-3" aria-hidden />
      {copy.label}
    </span>
  )
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-xl border border-border bg-background/60 px-3 py-2">
      <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 break-words text-xs font-medium text-foreground" suppressHydrationWarning>
        {value}
      </dd>
    </div>
  )
}

export function LovableSetup({
  callbackUrl,
  scopes,
  clientId,
  clientSecret,
  onClientIdChange,
  onClientSecretChange,
  onStart,
  onCancel,
  saving,
  error,
}: {
  callbackUrl: string
  scopes: string[]
  clientId: string
  clientSecret: string
  onClientIdChange: (value: string) => void
  onClientSecretChange: (value: string) => void
  onStart: () => void
  onCancel: () => void
  saving: boolean
  error: string | null
}) {
  return (
    <div className="flex flex-col gap-5">
      <div>
        <p className="text-sm font-semibold text-foreground">Use your own Lovable workspace</p>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">
          Atai does not ship a shared Lovable OAuth client. Create one in your workspace and paste its credentials here.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)]">
        <div className="min-w-0 rounded-2xl border border-border bg-background/60 p-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Redirect URI</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <code className="min-w-0 break-all rounded-lg bg-muted px-2 py-1 text-[11px]">{callbackUrl}</code>
            <CopyButton text={callbackUrl} label="Copy URL" />
          </div>
        </div>
        <div className="min-w-0 rounded-2xl border border-border bg-background/60 p-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Scopes</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {scopes.map((scope) => (
              <code key={scope} className="rounded border border-border bg-background px-1.5 py-0.5 text-[11px]">
                {scope}
              </code>
            ))}
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-amber-500/25 bg-amber-500/5 p-4 text-xs leading-5 text-amber-700 dark:text-amber-400">
        Only a Lovable workspace owner or admin can create the client. Project and workspace scopes require a Business
        or Enterprise Lovable workspace. If you do not see OAuth clients, ask a workspace owner or admin.
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="lovable-client-id">Client ID</Label>
          <Input
            id="lovable-client-id"
            value={clientId}
            onChange={(event) => onClientIdChange(event.target.value)}
            placeholder="Paste the Client ID"
            autoComplete="off"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="lovable-client-secret">
            Client secret <span className="font-normal text-muted-foreground">(Web server)</span>
          </Label>
          <Input
            id="lovable-client-secret"
            type="password"
            value={clientSecret}
            onChange={(event) => onClientSecretChange(event.target.value)}
            placeholder="Paste the Client secret"
            autoComplete="off"
          />
        </div>
      </div>

      <p className="text-xs leading-5 text-muted-foreground">
        The secret is encrypted and never returned to the browser. Leave it blank only if you registered a
        Single-page app client. You can revoke the client in Lovable at any time.{" "}
        <a
          href="https://docs.lovable.dev/features/oauth-clients"
          target="_blank"
          rel="noreferrer"
          className="font-medium text-primary underline underline-offset-4"
        >
          Lovable OAuth client guide
        </a>
      </p>

      {error ? <p className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">{error}</p> : null}

      <div className="flex flex-wrap gap-2">
        <Button loading={saving} type="button" size="sm" onClick={onStart} disabled={saving || !clientId.trim()}>
          {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
          Continue to Lovable
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>Cancel</Button>
      </div>
    </div>
  )
}

function ProviderConnectionDialog({
  open,
  onOpenChange,
  businessId,
  provider,
  capabilities,
  connection,
  githubConnected,
  busy,
  costs,
  lovableOAuth,
  lovableError,
  onChanged,
  onCreateTask,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  businessId: string
  provider: BuilderProvider
  capabilities: ProviderCapability[]
  connection?: BuilderConnectionView
  githubConnected: boolean
  busy: boolean
  costs: { promptCost: number; taskCost: number }
  lovableOAuth: BuilderDashboard["lovableOAuth"]
  lovableError?: string | null
  onChanged: () => Promise<void>
  onCreateTask: (connectionId: string) => Promise<void>
}) {
  const meta = PROVIDER_META[provider]
  const setup = PROVIDER_SETUP[provider]
  const headerRef = useRef<HTMLDivElement>(null)
  const [repoOwner, setRepoOwner] = useState(connection?.repoOwner ?? "")
  const [repoName, setRepoName] = useState(connection?.repoName ?? "")
  const [branch, setBranch] = useState(connection?.branch ?? "")
  const [apiKey, setApiKey] = useState("")
  const [lovableClientId, setLovableClientId] = useState("")
  const [lovableClientSecret, setLovableClientSecret] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [repositories, setRepositories] = useState<Array<{ fullName: string; owner: string; name: string; defaultBranch: string }>>([])
  const [loadingRepos, setLoadingRepos] = useState(false)
  const [lovableProjects, setLovableProjects] = useState<Array<{ id: string; name: string; url?: string }>>([])
  const [loadingLovable, setLoadingLovable] = useState(false)

  useEffect(() => {
    if (provider === "lovable" && lovableError) setError(lovableError)
  }, [provider, lovableError])

  async function connect() {
    setSaving(true)
    setError(null)
    try {
      await postJson(`/api/businesses/${businessId}/builders`, {
        provider,
        ...(repoOwner.trim() ? { repoOwner: repoOwner.trim() } : {}),
        ...(repoName.trim() ? { repoName: repoName.trim() } : {}),
        ...(branch.trim() ? { branch: branch.trim() } : {}),
        ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
      })
      setApiKey("")
      await onChanged()
      onOpenChange(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not connect this builder.")
    } finally {
      setSaving(false)
    }
  }

  async function startLovable() {
    if (!lovableClientId.trim()) {
      setError("Enter the Client ID from your own Lovable OAuth client.")
      return
    }
    setSaving(true)
    setError(null)
    try {
      const result = await postJson<{ url: string }>(`/api/businesses/${businessId}/builders/lovable/start`, {
        clientId: lovableClientId.trim(),
        ...(lovableClientSecret.trim() ? { clientSecret: lovableClientSecret.trim() } : {}),
      })
      window.location.href = result.url
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not start Lovable MCP authorization.")
      setSaving(false)
    }
  }

  async function loadRepositories() {
    setLoadingRepos(true)
    setError(null)
    try {
      const result = await jsonFetcher<{ repositories: Array<{ fullName: string; owner: string; name: string; defaultBranch: string }> }>(
        `/api/businesses/${businessId}/builders/repositories`,
      )
      setRepositories(result.repositories)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load repositories.")
    } finally {
      setLoadingRepos(false)
    }
  }

  async function loadLovableProjects() {
    setLoadingLovable(true)
    setError(null)
    try {
      const result = await jsonFetcher<{ projects: Array<{ id: string; name: string; url?: string }> }>(
        `/api/businesses/${businessId}/builders/lovable/projects`,
      )
      setLovableProjects(result.projects)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load Lovable projects.")
    } finally {
      setLoadingLovable(false)
    }
  }

  async function selectLovable(projectId: string) {
    const project = lovableProjects.find((item) => item.id === projectId)
    setSaving(true)
    setError(null)
    try {
      await patchJson(`/api/businesses/${businessId}/builders/lovable/projects`, {
        projectId,
        ...(project?.name ? { projectName: project.name } : {}),
      })
      await onChanged()
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not select that Lovable project.")
    } finally {
      setSaving(false)
    }
  }

  async function updateSetting(patch: { autopilot?: boolean; isDefault?: boolean }) {
    if (!connection) return
    setSaving(true)
    setError(null)
    try {
      await patchJson(`/api/businesses/${businessId}/builders/${connection.id}`, patch)
      await onChanged()
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update the builder setting.")
    } finally {
      setSaving(false)
    }
  }

  async function disconnect() {
    if (!connection) return
    if (!window.confirm(`Disconnect ${meta.label}? Tasks already sent are kept in your history.`)) return
    setSaving(true)
    setError(null)
    try {
      const response = await fetch(`/api/businesses/${businessId}/builders/${connection.id}`, { method: "DELETE" })
      const body = await response.json().catch(() => null)
      if (!response.ok) throw new Error(body?.error?.message ?? "Could not disconnect this builder.")
      await onChanged()
      onOpenChange(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not disconnect this builder.")
    } finally {
      setSaving(false)
    }
  }

  const needsGithub = meta.mode === "handoff" && !githubConnected
  const needsLovableProject = provider === "lovable" && Boolean(connection) && !connection?.lovableProjectId
  const githubHref = `/api/auth/github?connect=1&next=${encodeURIComponent(`/business/${businessId}/builder?connect=${provider}&github=connected`)}`
  const canConnect = provider === "lovable"
    ? false
    : Boolean(repoOwner.trim() && repoName.trim()) && (provider !== "cursor" || Boolean(apiKey.trim()))
  const mode = MODE_COPY[meta.mode]

  const repoFields = (
    <div className="rounded-2xl border border-border bg-background/60 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">Repository</p>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            Atai needs the GitHub repository this provider should work in.
          </p>
        </div>
        {githubConnected ? (
          <Button loading={loadingRepos} type="button" variant="outline" size="sm" onClick={() => void loadRepositories()} disabled={loadingRepos}>
            {loadingRepos ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
            Load my repositories
          </Button>
        ) : null}
      </div>

      {repositories.length > 0 ? (
        <div className="mt-3 flex flex-col gap-1.5">
          <Label htmlFor={`${provider}-repo-picker`}>Choose a repository</Label>
          <select
            id={`${provider}-repo-picker`}
            className="rounded-lg border border-border bg-background px-2.5 py-2 text-sm"
            defaultValue=""
            onChange={(e) => {
              const repo = repositories.find((item) => item.fullName === e.target.value)
              if (!repo) return
              setRepoOwner(repo.owner)
              setRepoName(repo.name)
              setBranch(repo.defaultBranch)
            }}
          >
            <option value="">Select a repository…</option>
            {repositories.map((repo) => (
              <option key={repo.fullName} value={repo.fullName}>{repo.fullName}</option>
            ))}
          </select>
        </div>
      ) : githubConnected ? (
        <p className="mt-3 text-xs leading-5 text-muted-foreground">
          Load your repositories, or type the owner and name below.
        </p>
      ) : (
        <p className="mt-3 text-xs leading-5 text-muted-foreground">
          Type the repository owner and name, or connect GitHub to load your repositories.
        </p>
      )}

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${provider}-owner`}>Repository owner</Label>
          <Input id={`${provider}-owner`} value={repoOwner} onChange={(e) => setRepoOwner(e.target.value)} placeholder="acme" />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${provider}-repo`}>Repository</Label>
          <Input id={`${provider}-repo`} value={repoName} onChange={(e) => setRepoName(e.target.value)} placeholder="storefront" />
        </div>
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <Label htmlFor={`${provider}-branch`}>Branch <span className="font-normal text-muted-foreground">(optional)</span></Label>
          <Input id={`${provider}-branch`} value={branch} onChange={(e) => setBranch(e.target.value)} placeholder="main" />
        </div>
      </div>
    </div>
  )

  const connectedBody = connection ? (
    <div className="flex flex-col gap-5">
      <div className="rounded-2xl border border-success/25 bg-success/5 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <CheckCircle2 className="size-4 text-success" aria-hidden />
            {meta.label} is connected
          </p>
          <Chip tone="success">Connected</Chip>
        </div>
        <dl className="mt-3 grid gap-2 sm:grid-cols-2">
          {connection.repoOwner && connection.repoName ? (
            <Detail label="Repository" value={`${connection.repoOwner}/${connection.repoName}`} />
          ) : null}
          {connection.branch ? <Detail label="Branch" value={connection.branch} /> : null}
          {connection.accountLabel ? <Detail label="Account" value={connection.accountLabel} /> : null}
          {connection.projectUrl ? <Detail label="Project" value={connection.projectUrl} /> : null}
          {connection.lovableProjectId ? (
            <Detail label="Lovable project" value={connection.lovableProjectName ?? connection.lovableProjectId} />
          ) : null}
          <Detail label="Connected" value={formatLocalDate(connection.connectedAt)} />
        </dl>
      </div>

      {provider === "lovable" ? (
        <div className="rounded-2xl border border-border bg-background/60 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-foreground">Lovable project</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                {connection.lovableProjectId
                  ? `Atai sends work to ${connection.lovableProjectName ?? connection.lovableProjectId}.`
                  : "Choose the project Atai may send implementation work to."}
              </p>
            </div>
            <Button loading={loadingLovable} type="button" variant="outline" size="sm" onClick={() => void loadLovableProjects()} disabled={loadingLovable}>
              {loadingLovable ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
              {connection.lovableProjectId ? "Change project" : "Choose project"}
            </Button>
          </div>
          {lovableProjects.length > 0 ? (
            <select
              className="mt-3 w-full rounded-lg border border-border bg-background px-2.5 py-2 text-sm"
              value={connection.lovableProjectId ?? ""}
              onChange={(e) => void selectLovable(e.target.value)}
              disabled={saving}
            >
              <option value="">Choose a project…</option>
              {lovableProjects.map((project) => (
                <option key={project.id} value={project.id}>{project.name}</option>
              ))}
            </select>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <LoadingButton type="button" variant="outline" size="sm" onClick={() => updateSetting({ isDefault: !connection.isDefault })} disabled={saving}>
          {connection.isDefault ? "Default target" : "Make default"}
        </LoadingButton>
        <LoadingButton type="button" variant="outline" size="sm" onClick={() => updateSetting({ autopilot: !connection.autopilot })} disabled={saving}>
          Autopilot {connection.autopilot ? "on" : "off"}
        </LoadingButton>
      </div>

      {connection.lastError ? (
        <p className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-xs leading-5 text-destructive">{connection.lastError}</p>
      ) : null}

      <div className="rounded-2xl border border-border bg-background/60 p-4">
        <p className="text-sm font-semibold text-foreground">Create the next implementation task</p>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">
          Atai writes the brief first. You review and approve it before anything leaves Atai.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button loading={busy} type="button" size="sm" onClick={() => void onCreateTask(connection.id)} disabled={busy || needsLovableProject}>
            {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />}
            {needsLovableProject ? "Choose a Lovable project first" : "Create implementation task"}
            {!needsLovableProject ? <span className="ml-1 font-mono text-[10px] opacity-70">{costs.promptCost} cr</span> : null}
          </Button>
          {provider === "lovable" ? (
            <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)} disabled={saving}>
              <RefreshCw className="size-3.5" />
              Reconnect Lovable
            </Button>
          ) : null}
        </div>
      </div>

      <div className="flex justify-end">
        <LoadingButton type="button" variant="outline" size="sm" onClick={() => disconnect()} disabled={saving}>
          <X className="size-3.5" />
          Disconnect {meta.label}
        </LoadingButton>
      </div>
    </div>
  ) : null

  const githubGate = (
    <div className="rounded-2xl border border-amber-500/25 bg-amber-500/5 p-4">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
          <GitBranch className="size-4" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">Connect GitHub first</p>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            Atai uses the connected GitHub account to validate the repository and open the issue for {meta.label}.
          </p>
        </div>
      </div>
      <a
        href={githubHref}
        className="mt-3 inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
      >
        Connect GitHub
        <ArrowUpRight className="size-3.5" aria-hidden />
      </a>
      <p className="mt-2 text-[11px] leading-5 text-muted-foreground">
        You will return to this builder with {meta.label} open, ready to choose a repository.
      </p>
    </div>
  )

  const unconnectedBody = (
    <div className="flex flex-col gap-5">
      <div className="rounded-2xl border border-border bg-muted/30 p-4">
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">How this connection works</p>
        <p className="mt-1 text-sm font-semibold text-foreground">{setup.title}</p>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">{mode.detail}</p>
        <div className="mt-3">
          <SetupSteps steps={setup.steps} />
        </div>
      </div>

      {provider === "lovable" ? (
        <LovableSetup
          callbackUrl={lovableOAuth.callbackUrl}
          scopes={lovableOAuth.scopes}
          clientId={lovableClientId}
          clientSecret={lovableClientSecret}
          onClientIdChange={setLovableClientId}
          onClientSecretChange={setLovableClientSecret}
          onStart={() => void startLovable()}
          onCancel={() => onOpenChange(false)}
          saving={saving}
          error={error}
        />
      ) : needsGithub ? (
        githubGate
      ) : (
        <div className="flex flex-col gap-4">
          {repoFields}
          {provider === "cursor" ? (
            <div className="rounded-2xl border border-border bg-background/60 p-4">
              <div className="flex items-center gap-2">
                <KeyRound className="size-4 text-primary" aria-hidden />
                <p className="text-sm font-semibold text-foreground">Cursor Cloud Agents API key</p>
              </div>
              <Input
                className="mt-3"
                id="cursor-key"
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="Paste the key"
                autoComplete="off"
              />
              <p className="mt-2 text-xs leading-5 text-muted-foreground">Stored encrypted. Atai never sends it to the browser again.</p>
            </div>
          ) : null}
          {error ? <p className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-xs leading-5 text-destructive">{error}</p> : null}
          <div className="flex flex-wrap gap-2">
            <Button loading={saving} type="button" size="sm" onClick={() => void connect()} disabled={saving || !canConnect}>
              {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
              Connect {meta.label}
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => onOpenChange(false)}>Cancel</Button>
          </div>
        </div>
      )}
    </div>
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        initialFocus={headerRef}
        className="flex max-h-[min(92svh,820px)] w-[calc(100%-1.5rem)] max-w-2xl flex-col gap-0 overflow-hidden border-border bg-card p-0 sm:max-w-2xl"
      >
        <div ref={headerRef} tabIndex={-1} className="shrink-0 border-b border-border bg-muted/30 p-5 pr-12 outline-none sm:p-6 sm:pr-14">
          <div className="flex items-start gap-4">
            <ProviderLogo provider={provider} size="lg" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <DialogTitle className="text-lg font-semibold tracking-tight text-foreground">{meta.label}</DialogTitle>
                <Chip tone={connection?.status === "connected" ? "success" : connection?.status === "needs_attention" ? "warning" : "muted"}>
                  {connection?.status === "connected" ? "Connected" : connection?.status === "needs_attention" ? "Needs attention" : "Not connected"}
                </Chip>
              </div>
              <DialogDescription className="mt-1 max-w-xl text-sm leading-6 text-muted-foreground">{meta.blurb}</DialogDescription>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <ModeBadge mode={meta.mode} />
                <CapabilityChips provider={provider} capabilities={capabilities} />
              </div>
            </div>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-6">
          {connectedBody ?? unconnectedBody}
        </div>

        <div className="shrink-0 border-t border-border bg-muted/20 px-5 py-3 sm:px-6">
          <p className="flex items-start gap-2 text-[11px] leading-5 text-muted-foreground">
            <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
            Atai sends the implementation brief, not your source code. {mode.detail}
          </p>
        </div>
      </DialogContent>
    </Dialog>
  )
}

export function BuilderWorkspace({
  businessId,
  initial,
  businessActive,
  domainVerified,
}: {
  businessId: string
  initial: BuilderDashboard
  businessActive: boolean
  domainVerified: boolean
}) {
  const [localData, setLocalData] = useState(initial)
  const storeBuilder = useClientStore((s) => (s.businessId === businessId ? s.businessBuilder : null))
  const data = storeBuilder ?? localData
  const setData = useCallback(
    (next: BuilderDashboard) => {
      // Keep the local copy's identity too: a poll that found nothing new must
      // not re-render the page through local state.
      setLocalData((current) => reuseBuilder(current, next) ?? next)
      useClientStore.getState().setBusinessBuilder(businessId, next)
    },
    [businessId],
  )
  // A server refresh or the shared snapshot is adopted instead of leaving the
  // first render's dashboard on screen.
  useEffect(() => {
    setData(initial)
  }, [initial, setData])
  const [selectedProvider, setSelectedProvider] = useState<BuilderProvider | null>(null)
  const [priorityIndex, setPriorityIndex] = useState(
    () => initial.priorities.find((priority) => priority.priority === "immediate")?.index ?? 0,
  )
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [lovableError, setLovableError] = useState<string | null>(null)
  const api = `/api/businesses/${businessId}/builders`

  const refresh = useCallback(async () => {
    try {
      setData(await jsonFetcher<BuilderDashboard>(`${api}?priority=${priorityIndex}`))
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not refresh the builder workspace.")
    }
  }, [api, priorityIndex, setData])

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const connect = params.get("connect")
    if (connect && Object.prototype.hasOwnProperty.call(PROVIDER_META, connect)) {
      setSelectedProvider(connect as BuilderProvider)
      const github = params.get("github")
      if (github === "connected") {
        toast.success("GitHub connected. Choose a repository.")
      } else if (github === "already_linked") {
        toast.error("That GitHub account is already connected to another Atai account.")
      } else if (github === "account_mismatch") {
        toast.error("This Atai account is already linked to a different GitHub account. Disconnect it first.")
      } else if (github) {
        toast.error("GitHub could not be connected. Try again.")
      }
    }
    if (params.get("lovable") === "connected") {
      setSelectedProvider("lovable")
      toast.success("Lovable connected through MCP.")
    }
    if (params.get("lovable") === "error") {
      const message = params.get("message") ?? "Lovable authorization failed. Try connecting again."
      setError(message)
      setLovableError(message)
    }
  }, [])

  useEffect(() => {
    const active = data.tasks.some((task) =>
      ["dispatching", "dispatched", "agent_working", "awaiting_input"].includes(task.status),
    )
    if (!active) return
    const timer = setInterval(() => void refresh(), 15_000)
    return () => clearInterval(timer)
  }, [data.tasks, refresh])

  async function selectPriority(index: number) {
    setPriorityIndex(index)
    try {
      setData(await jsonFetcher<BuilderDashboard>(`${api}?priority=${index}`))
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load that priority.")
    }
  }

  async function createTask(connectionId: string) {
    setBusy(`create:${connectionId}`)
    setError(null)
    try {
      await postJson(`${api}/${connectionId}/tasks`, { priorityIndex })
      await refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not create the task.")
    } finally {
      setBusy(null)
    }
  }

  const taskAction = useCallback(
    async (taskId: string, action: "approve" | "dispatch" | "cancel" | "retry" | "complete") => {
      setBusy(`${action}:${taskId}`)
      setError(null)
      try {
        await postJson(`${api}/tasks/${taskId}/${action}`)
        await refresh()
      } catch (e) {
        setError(e instanceof Error ? e.message : "That task action failed.")
      } finally {
        setBusy(null)
      }
    },
    [api, refresh],
  )

  const followUpTask = useCallback(
    async (taskId: string, prompt: string) => {
      setBusy(`follow-up:${taskId}`)
      setError(null)
      try {
        await postJson(`${api}/tasks/${taskId}/follow-up`, { prompt })
        await refresh()
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not send the follow-up.")
      } finally {
        setBusy(null)
      }
    },
    [api, refresh],
  )

  const refreshTask = useCallback(
    async (taskId: string) => {
      setBusy(`refresh:${taskId}`)
      setError(null)
      try {
        await jsonFetcher(`${api}/tasks/${taskId}`)
        await refresh()
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not refresh the task.")
      } finally {
        setBusy(null)
      }
    },
    [api, refresh],
  )

  function scrollToId(id: string) {
    requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }))
  }

  function openProvider(provider: BuilderProvider) {
    setSelectedProvider(provider)
  }

  const firstUnconnected =
    data.providers.find(
      (provider) => !data.connections.some((connection) => connection.provider === provider.id && connection.status === "connected"),
    )?.id ?? data.providers[0]?.id

  const selectedConfig = selectedProvider
    ? data.providers.find((provider) => provider.id === selectedProvider)
    : undefined
  const selectedConnection = selectedProvider
    ? data.connections.find((connection) => connection.provider === selectedProvider)
    : undefined

  const activeTasks = data.tasks.filter((task) =>
    ["approved", "dispatching", "dispatched", "agent_working", "awaiting_input", "awaiting_change_review"].includes(task.status),
  ).length
  const pendingTasks = data.tasks.filter((task) => task.status === "awaiting_review").length
  const completedTasks = data.tasks.filter((task) => task.status === "completed").length

  useEffect(() => {
    if (lovableError) setSelectedProvider("lovable")
  }, [lovableError])

  return (
    <div className="flex flex-col gap-5 sm:gap-6">
      <BuilderHero
        businessActive={businessActive}
        domainVerified={domainVerified}
        onConnect={() => {
          if (firstUnconnected) openProvider(firstUnconnected)
          else scrollToId("coding-platforms")
        }}
        onLearn={() => scrollToId("how-it-works")}
      />

      {error ? (
        <p className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>
      ) : null}

      <section
        id="coding-platforms"
        className="scroll-mt-24 rounded-2xl border border-border/80 bg-card p-4 shadow-sm sm:p-5"
      >
        <div className="grid gap-5 xl:grid-cols-[320px_minmax(0,1fr)] xl:items-start">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/20">
              <LayoutGrid className="size-5" aria-hidden />
            </span>
            <div className="min-w-0">
              <h2 className="text-lg font-semibold tracking-tight text-foreground">Supported Coding Platforms</h2>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">
                Connect with your preferred coding agent from the most popular platforms.
              </p>
              <p className="mt-2 text-xs font-medium text-muted-foreground/80">
                {data.connections.filter((connection) => connection.status === "connected").length} connected
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-4 2xl:grid-cols-8">
            {data.providers.map((provider) => {
              const meta = PROVIDER_META[provider.id]
              const connection = data.connections.find((item) => item.provider === provider.id)
              const connected = connection?.status === "connected"
              const needsAttention = connection?.status === "needs_attention"
              const disconnected = connection?.status === "disconnected"
              const selected = selectedProvider === provider.id
              return (
                <button
                  key={provider.id}
                  type="button"
                  onClick={() => openProvider(provider.id)}
                  aria-pressed={selected}
                  className={cn(
                    "group flex min-h-[132px] min-w-0 flex-col items-center justify-center gap-1.5 rounded-2xl border bg-card p-3 text-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    connected
                      ? "border-success/30 bg-success/10"
                      : needsAttention
                        ? "border-amber-500/30 bg-amber-500/10"
                        : "border-border hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-sm",
                    selected && "border-primary/50 ring-2 ring-primary/20",
                  )}
                >
                  <ProviderLogo provider={provider.id} size="md" />
                  <span className="mt-1 max-w-full truncate text-xs font-semibold text-foreground">{meta.label}</span>
                  <span className="max-w-full truncate text-[10px] leading-4 text-muted-foreground">{meta.short}</span>
                  <span className={cn("mt-auto inline-flex items-center gap-1 text-[10px] font-medium", connected ? "text-success" : needsAttention ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground")}>
                    {connected ? <CheckCircle2 className="size-3" aria-hidden /> : <CircleDot className="size-3" aria-hidden />}
                    {connected ? "Connected" : needsAttention ? "Needs attention" : disconnected ? "Reconnect" : "Connect"}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border/70 pt-3">
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Capabilities</span>
          {Array.from(new Set(data.providers.flatMap((provider) => provider.capabilities))).map((capability) => (
            <Chip key={capability} tone="muted">{CAPABILITY_LABEL[capability]}</Chip>
          ))}
        </div>

        {data.connections.filter((connection) => connection.status === "connected").length > 0 ? (
          <div className="mt-4 border-t border-border/70 pt-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Connected builders</p>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {data.connections
                .filter((connection) => connection.status === "connected")
                .map((connection) => {
                  const meta = PROVIDER_META[connection.provider]
                  const target = connection.repoOwner && connection.repoName
                    ? `${connection.repoOwner}/${connection.repoName}`
                    : connection.lovableProjectName ?? connection.projectUrl ?? connection.accountLabel ?? "Connected"
                  return (
                    <button
                      key={connection.id}
                      type="button"
                      onClick={() => openProvider(connection.provider)}
                      className="flex min-w-0 items-center gap-3 rounded-xl border border-border bg-muted/40 p-2.5 text-left transition-colors hover:border-primary/30 hover:bg-card"
                    >
                      <ProviderLogo provider={connection.provider} size="sm" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-semibold text-foreground">{meta.label}</span>
                        <span className="block truncate text-[11px] text-muted-foreground">{target}</span>
                      </span>
                      <span className="shrink-0 text-[11px] font-semibold text-primary">Manage</span>
                    </button>
                  )
                })}
            </div>
          </div>
        ) : null}

        <p className="mt-5 rounded-xl border border-dashed border-border px-4 py-3 text-sm text-muted-foreground">
          Choose a platform above to connect it or manage an existing connection.
        </p>
      </section>

      {selectedConfig ? (
        <ProviderConnectionDialog
          key={selectedConfig.id}
          open={Boolean(selectedProvider)}
          onOpenChange={(next) => {
            if (!next) setSelectedProvider(null)
          }}
          businessId={businessId}
          provider={selectedConfig.id}
          capabilities={selectedConfig.capabilities}
          connection={selectedConnection}
          githubConnected={data.githubConnected}
          busy={Boolean(selectedConnection && busy === `create:${selectedConnection.id}`)}
          costs={data.costs}
          lovableOAuth={data.lovableOAuth}
          lovableError={selectedConfig.id === "lovable" ? lovableError : null}
          onChanged={refresh}
          onCreateTask={createTask}
        />
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px] xl:items-stretch">
        <HowItWorks />
        <BuilderProCard />
      </div>

      <BuilderInfoBanner />

      <SectionCard
        icon={Sparkles}
        title="Next implementation brief"
        description="Atai turns its assessment into a precise implementation brief. Review it before anything leaves Atai."
        actions={data.prompt ? <CopyButton text={data.prompt.body} /> : null}
      >
        {data.priorities.length > 0 ? (
          <div className="mb-4 flex flex-wrap gap-2">
            {data.priorities.map((priority) => (
              <button
                key={priority.index}
                type="button"
                onClick={() => void selectPriority(priority.index)}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                  priorityIndex === priority.index
                    ? "border-primary/40 bg-primary/10 text-primary"
                    : "border-border text-muted-foreground hover:bg-muted",
                )}
              >
                {priority.priority.replace("_", " ")} · {priority.title}
              </button>
            ))}
          </div>
        ) : null}
        {data.prompt ? (
          <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-xl border border-border bg-muted/40 p-4 font-mono text-[11px] leading-5 text-foreground">
            {data.prompt.body}
          </pre>
        ) : (
          <div className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
            {data.promptUnavailableReason ?? "Finish your co-founder's first read first."}
          </div>
        )}
      </SectionCard>

      <SectionCard
        icon={ListChecks}
        title="Implementation activity"
        description="Approved tasks, handoffs and execution status. A GitHub handoff is not reported as agent execution."
      >
        <div className="mb-4 grid grid-cols-3 gap-2">
          <div className="rounded-xl border border-primary/20 bg-primary/5 p-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-primary">Active</p>
            <p className="mt-1 text-xl font-semibold tabular-nums text-foreground">{activeTasks}</p>
          </div>
          <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-amber-600 dark:text-amber-400">Awaiting review</p>
            <p className="mt-1 text-xl font-semibold tabular-nums text-foreground">{pendingTasks}</p>
          </div>
          <div className="rounded-xl border border-success/20 bg-success/5 p-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-success">Completed</p>
            <p className="mt-1 text-xl font-semibold tabular-nums text-foreground">{completedTasks}</p>
          </div>
        </div>
        {data.tasks.length === 0 ? (
          <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed border-border p-4">
            <span className="grid size-9 place-items-center rounded-xl bg-muted text-muted-foreground">
              <Clock className="size-4" aria-hidden />
            </span>
            <div>
              <p className="text-sm font-medium text-foreground">No implementation tasks yet</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Connect a builder, create an implementation task, then approve it before anything leaves Atai.
              </p>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={() => scrollToId("coding-platforms")}>
              Choose a builder
              <ArrowRight className="size-3.5" aria-hidden />
            </Button>
          </div>
        ) : (
          <ul className="flex flex-col gap-3">
            {data.tasks.map((task) => (
              <TaskRow
                key={task.id}
                task={task}
                businessId={businessId}
                taskCost={data.costs.taskCost}
                working={busy ? busy.endsWith(`:${task.id}`) : false}
                onAction={taskAction}
                onRefresh={refreshTask}
                onFollowUp={followUpTask}
              />
            ))}
          </ul>
        )}
      </SectionCard>
    </div>
  )
}

const TaskRow = memo(function TaskRow({
  task,
  businessId,
  taskCost,
  working,
  onAction,
  onRefresh,
  onFollowUp,
}: {
  task: ImplementationTaskView
  businessId: string
  taskCost: number
  working: boolean
  onAction: (taskId: string, action: "approve" | "dispatch" | "cancel" | "retry" | "complete") => Promise<void>
  onRefresh: (taskId: string) => Promise<void>
  onFollowUp: (taskId: string, prompt: string) => Promise<void>
}) {
  const meta = PROVIDER_META[task.provider]
  const [followUp, setFollowUp] = useState("")
  const [pendingAction, setPendingAction] = useState<string | null>(null)
  const [followUpOpen, setFollowUpOpen] = useState(false)
  const [briefOpen, setBriefOpen] = useState(false)
  const [history, setHistory] = useState<Array<{ id: string; eventType: string; newStatus: string; createdAt: number; actorId: string }> | null>(null)

  // Only the button that was clicked spins; the others stay readable.
  function run(action: "approve" | "dispatch" | "complete" | "retry" | "cancel" | "refresh") {
    setPendingAction(action)
    const work =
      action === "refresh" ? onRefresh(task.id) : onAction(task.id, action)
    return work.finally(() => setPendingAction(null))
  }
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyError, setHistoryError] = useState(false)

  async function loadHistory() {
    if (history) return
    setHistoryLoading(true)
    setHistoryError(false)
    try {
      const result = await jsonFetcher<{ events: Array<{ id: string; eventType: string; newStatus: string; createdAt: number; actorId: string }> }>(
        `/api/businesses/${businessId}/builders/tasks/${task.id}/events`,
      )
      setHistory(result.events)
    } catch {
      setHistoryError(true)
    } finally {
      setHistoryLoading(false)
    }
  }
  return (
    <li className="flex min-w-0 flex-col gap-3 rounded-2xl border border-border/70 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Chip tone={STATUS_TONE[task.status]}>{STATUS_LABEL[task.status]}</Chip>
            <span className="text-xs text-muted-foreground">{meta.label}</span>
          </div>
          <p className="mt-2 break-words font-medium">{task.title}</p>
          <p className="mt-1 break-words text-sm leading-6 text-muted-foreground">{task.businessObjective}</p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          {task.externalTaskUrl ? (
            <a
              href={task.externalTaskUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-medium text-primary underline-offset-4 hover:underline"
            >
              Open {task.dispatchKind === "handoff" ? "issue" : "task"} <ArrowUpRight className="size-3" />
            </a>
          ) : null}
          {task.externalPullRequestUrl ? (
            <a
              href={task.externalPullRequestUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-medium text-primary underline-offset-4 hover:underline"
            >
              Open pull request <ArrowUpRight className="size-3" />
            </a>
          ) : null}
        </div>
      </div>
      {task.dispatchKind === "handoff" ? (
        <p className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-2 text-xs leading-5 text-amber-700 dark:text-amber-400">
          Handed off to GitHub. Atai has not executed this task; your builder or Copilot still has to pick it up.
        </p>
      ) : task.dispatchKind === "prompt_link" ? (
        <p className="rounded-xl border border-primary/20 bg-primary/5 p-2 text-xs leading-5 text-primary">
          Prompt link prepared. Open it in Lovable to hand the brief over.
        </p>
      ) : null}
      {task.status === "awaiting_input" ? (
        <p className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-2 text-xs leading-5 text-amber-700 dark:text-amber-400">
          Lovable paused this turn for your approval or a credit check-in. Open the project, answer it there, then refresh the status.
        </p>
      ) : null}
      {task.failureReason ? <p className="text-xs text-destructive">{task.failureReason}</p> : null}
      <details
        className="rounded-xl border border-border/70 p-3"
        onToggle={(event) => setBriefOpen(event.currentTarget.open)}
      >
        <summary className="cursor-pointer text-xs font-medium text-muted-foreground">Review implementation brief</summary>
        {briefOpen ? (
          <pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap break-words font-mono text-[11px] leading-5 text-foreground">
            {task.implementationPrompt}
          </pre>
        ) : null}
      </details>
      <details
        className="rounded-xl border border-border/70 p-3"
        onToggle={(event) => {
          if ((event.target as HTMLDetailsElement).open) void loadHistory()
        }}
      >
        <summary className="cursor-pointer text-xs font-medium text-muted-foreground">Task history</summary>
        {historyLoading ? <p className="mt-2 text-xs text-muted-foreground">Loading history…</p> : null}
        {historyError ? (
          <p className="mt-2 text-xs text-destructive">History is unavailable right now. Reopen this panel to try again.</p>
        ) : null}
        {history ? (
          <ol className="mt-2 flex flex-col gap-1.5">
            {history.map((event) => (
              <li key={event.id} className="flex flex-wrap items-baseline gap-2 text-[11px] text-muted-foreground">
                <span className="font-mono" suppressHydrationWarning>
                  {formatLocalDateTime(event.createdAt)}
                </span>
                <span className="font-medium text-foreground">{event.eventType}</span>
                <span>→ {event.newStatus}</span>
                <span className="font-mono">{event.actorId}</span>
              </li>
            ))}
          </ol>
        ) : null}
      </details>
      <div className="flex flex-wrap gap-2">
        {task.status === "awaiting_review" ? (
          <Button loading={pendingAction === "approve"} type="button" size="sm" onClick={() => void run("approve")} disabled={working}>
            <Check className="size-3.5" />
            Approve
          </Button>
        ) : null}
        {task.status === "approved" ? (
          <Button loading={pendingAction === "dispatch"} type="button" size="sm" onClick={() => void run("dispatch")} disabled={working}>
            <Send className="size-3.5" />
            Dispatch
            <span className="ml-1 font-mono text-[10px] opacity-70">{taskCost} cr</span>
          </Button>
        ) : null}
        {["dispatched", "agent_working", "awaiting_input", "awaiting_change_review"].includes(task.status) ? (
          <Button loading={pendingAction === "refresh"} type="button" variant="outline" size="sm" onClick={() => void run("refresh")} disabled={working}>
            <RefreshCw className="size-3.5" />
            Refresh status
          </Button>
        ) : null}
        {["cursor", "lovable"].includes(task.provider) && ["dispatched", "agent_working", "awaiting_input", "awaiting_change_review"].includes(task.status) ? (
          <Button type="button" variant="outline" size="sm" onClick={() => setFollowUpOpen((open) => !open)} disabled={working}>
            Follow up
          </Button>
        ) : null}
        {task.status === "awaiting_change_review" || (task.status === "dispatched" && task.dispatchKind !== "direct") ? (
          <Button loading={pendingAction === "complete"} type="button" size="sm" onClick={() => void run("complete")} disabled={working}>
            <Check className="size-3.5" />
            Mark complete
          </Button>
        ) : null}
        {task.status === "failed" ? (
          <Button loading={pendingAction === "retry"} type="button" size="sm" onClick={() => void run("retry")} disabled={working}>
            <RefreshCw className="size-3.5" />
            Prepare retry
          </Button>
        ) : null}
        {["awaiting_review", "approved"].includes(task.status) ? (
          <Button loading={pendingAction === "cancel"} type="button" variant="ghost" size="sm" onClick={() => void run("cancel")} disabled={working}>
            Cancel
          </Button>
        ) : null}
      </div>
      {followUpOpen ? (
        <div className="flex flex-col gap-2 rounded-xl border border-border/70 p-3">
          <Label htmlFor={`follow-up-${task.id}`}>Follow-up instruction</Label>
          <Textarea
            id={`follow-up-${task.id}`}
            value={followUp}
            onChange={(e) => setFollowUp(e.target.value)}
            placeholder="Tell the agent what to adjust, in the same repository."
            rows={3}
          />
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              disabled={working || !followUp.trim()}
              onClick={() => {
                void onFollowUp(task.id, followUp.trim()).then(() => {
                  setFollowUp("")
                  setFollowUpOpen(false)
                })
              }}
            >
              {working ? <Loader2 className="size-3.5 animate-spin" /> : <Send className="size-3.5" />}
              Send follow-up
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setFollowUpOpen(false)}>Cancel</Button>
          </div>
        </div>
      ) : null}
    </li>
  )
})
