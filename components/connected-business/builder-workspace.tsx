"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { toast } from "sonner"
import {
  ArrowUpRight,
  Check,
  Clipboard,
  Code2,
  Loader2,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { jsonFetcher, patchJson, postJson } from "@/lib/client/api"
import { cn } from "@/lib/utils"
import type {
  BuilderConnectionView,
  BuilderDashboard,
  ImplementationTaskView,
} from "@/lib/connected-business/builders/service"
import { CAPABILITY_LABEL, PROVIDER_META } from "@/lib/connected-business/builders/provider-meta"
import type { BuilderProvider, ImplementationTaskStatus, ProviderCapability } from "@/lib/types/builder"
import { Chip, SectionCard } from "./page-ui"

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

function ProviderMark({ provider }: { provider: BuilderProvider }) {
  return (
    <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-border bg-background font-mono text-[11px] font-semibold tracking-tight text-foreground">
      {PROVIDER_META[provider].mark}
    </span>
  )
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
    <div className="flex flex-col gap-3 rounded-xl border border-primary/20 bg-primary/5 p-3">
      <div>
        <p className="text-sm font-semibold">Use your own Lovable workspace</p>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">
          Atai does not ship a shared Lovable OAuth client. Create one in your workspace and paste its credentials here.
          They are stored encrypted for this connection only.
        </p>
      </div>

      <ol className="list-decimal space-y-1 pl-4 text-xs leading-5 text-muted-foreground">
        <li>
          Open Lovable → <span className="font-medium text-foreground">Workspace settings → API keys &amp; OAuth → OAuth clients</span>.
        </li>
        <li>
          Click <span className="font-medium text-foreground">New OAuth client</span> and choose{" "}
          <span className="font-medium text-foreground">Web server</span>.
        </li>
        <li>Add the exact redirect URI below.</li>
        <li>Select the scopes below.</li>
        <li>Register the client, then copy its Client ID and Client secret into this form.</li>
      </ol>

      <div className="rounded-lg border border-border bg-background p-2">
        <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Redirect URI</p>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <code className="min-w-0 break-all rounded bg-muted px-2 py-1 text-[11px]">{callbackUrl}</code>
          <CopyButton text={callbackUrl} label="Copy URL" />
        </div>
      </div>

      <div>
        <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Scopes</p>
        <div className="mt-1 flex flex-wrap gap-1.5">
          {scopes.map((scope) => (
            <code key={scope} className="rounded border border-border bg-background px-1.5 py-0.5 text-[11px]">
              {scope}
            </code>
          ))}
        </div>
      </div>

      <div className="rounded-lg border border-amber-500/25 bg-amber-500/5 p-2 text-xs leading-5 text-amber-700 dark:text-amber-400">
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
          className="font-medium underline underline-offset-4"
        >
          Lovable OAuth client guide
        </a>
      </p>

      {error ? <p className="rounded-lg border border-destructive/30 bg-destructive/5 p-2 text-xs text-destructive">{error}</p> : null}

      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" onClick={onStart} disabled={saving || !clientId.trim()}>
          {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
          Continue to Lovable
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>Cancel</Button>
      </div>
    </div>
  )
}

function ConnectionCard({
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
  const [open, setOpen] = useState(false)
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
    if (provider === "lovable" && lovableError) {
      setError(lovableError)
      setOpen(true)
    }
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
      setOpen(false)
      setApiKey("")
      await onChanged()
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
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not disconnect this builder.")
    } finally {
      setSaving(false)
    }
  }

  const lovableSetup = (
    <LovableSetup
      callbackUrl={lovableOAuth.callbackUrl}
      scopes={lovableOAuth.scopes}
      clientId={lovableClientId}
      clientSecret={lovableClientSecret}
      onClientIdChange={setLovableClientId}
      onClientSecretChange={setLovableClientSecret}
      onStart={() => void startLovable()}
      onCancel={() => {
        setOpen(false)
        setError(null)
      }}
      saving={saving}
      error={error}
    />
  )

  const needsGithub = meta.mode === "handoff" && !githubConnected
  const needsLovableProject = provider === "lovable" && Boolean(connection) && !connection?.lovableProjectId

  return (
    <div className="flex min-w-0 flex-col gap-4 rounded-2xl border border-border/80 bg-card p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <ProviderMark provider={provider} />
          <div className="min-w-0">
            <p className="font-medium">{meta.label}</p>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">{meta.blurb}</p>
          </div>
        </div>
        {connection ? <Chip tone="success">Connected</Chip> : <Chip tone="muted">Not connected</Chip>}
      </div>

      {connection ? (
        <div className="flex flex-col gap-3 border-t border-border/60 pt-3">
          <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
            {connection.repoOwner && connection.repoName ? (
              <span className="rounded-lg border border-border px-2 py-1 font-mono">
                {connection.repoOwner}/{connection.repoName}
                {connection.branch ? ` · ${connection.branch}` : ""}
              </span>
            ) : null}
            {connection.projectUrl ? <span className="break-all rounded-lg border border-border px-2 py-1">{connection.projectUrl}</span> : null}
            {connection.lovableProjectId ? (
              <span className="rounded-lg border border-border px-2 py-1 font-mono">
                {connection.lovableProjectName ?? connection.lovableProjectId}
              </span>
            ) : null}
            {connection.isDefault ? <Chip tone="primary">Default target</Chip> : null}
            {connection.autopilot ? <Chip tone="primary">Autopilot</Chip> : null}
            <span className="rounded-lg border border-border px-2 py-1">
              Connected {new Date(connection.connectedAt).toLocaleDateString()}
            </span>
          </div>
          <CapabilityChips provider={provider} capabilities={capabilities} />
          {provider === "lovable" ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => void loadLovableProjects()} disabled={loadingLovable}>
                {loadingLovable ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
                {connection.lovableProjectId ? "Change Lovable project" : "Choose Lovable project"}
              </Button>
              {lovableProjects.length > 0 ? (
                <select
                  className="min-w-0 rounded-lg border border-border bg-background px-2 py-1.5 text-xs"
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
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void updateSetting({ isDefault: !connection.isDefault })}
              disabled={saving}
            >
              {connection.isDefault ? "Default target" : "Make default"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void updateSetting({ autopilot: !connection.autopilot })}
              disabled={saving}
            >
              Autopilot {connection.autopilot ? "on" : "off"}
            </Button>
          </div>
          {connection.lastError ? (
            <p className="rounded-xl border border-destructive/30 bg-destructive/5 p-2 text-xs text-destructive">{connection.lastError}</p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" onClick={() => void onCreateTask(connection.id)} disabled={busy || needsLovableProject}>
              {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />}
              {needsLovableProject ? "Choose a Lovable project first" : "Create implementation task"}
              {!needsLovableProject ? <span className="ml-1 font-mono text-[10px] opacity-70">{costs.promptCost} cr</span> : null}
            </Button>
            {provider === "lovable" ? (
              <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)} disabled={saving}>
                {saving ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
                Reconnect Lovable
              </Button>
            ) : null}
            <Button type="button" variant="outline" size="sm" onClick={() => void disconnect()} disabled={saving}>
              {saving ? <Loader2 className="size-3.5 animate-spin" /> : <X className="size-3.5" />}
              Disconnect
            </Button>
          </div>
          {provider === "lovable" && open ? lovableSetup : null}
        </div>
      ) : (
        <div className="flex flex-col gap-3 border-t border-border/60 pt-3">
          <CapabilityChips provider={provider} capabilities={capabilities} />
          {needsGithub ? (
            <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-3 text-xs leading-5 text-amber-700 dark:text-amber-400">
              Connect GitHub to this account first. Atai uses GitHub Issues as the handoff for {meta.label}.
              <Link href={`/api/auth/github?next=/business/${businessId}/builder`} className="ml-1 font-medium underline underline-offset-4">
                Connect GitHub
              </Link>
            </div>
          ) : null}
          {open ? (
            provider === "lovable" ? lovableSetup : (
              <div className="flex flex-col gap-3">
                {repositories.length > 0 ? (
                  <div className="flex flex-col gap-1.5">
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
                ) : (
                  <Button type="button" variant="outline" size="sm" onClick={() => void loadRepositories()} disabled={loadingRepos}>
                    {loadingRepos ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
                    Load my repositories
                  </Button>
                )}
                <div className="grid gap-3 sm:grid-cols-2">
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
                {provider === "cursor" ? (
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="cursor-key">Cursor Cloud Agents API key</Label>
                    <Input id="cursor-key" type="password" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder="Paste the key" autoComplete="off" />
                    <p className="text-xs leading-5 text-muted-foreground">Stored encrypted. Atai never sends it to the browser again.</p>
                  </div>
                ) : null}
                {error ? <p className="text-xs text-destructive">{error}</p> : null}
                <div className="flex flex-wrap gap-2">
                  <Button type="button" size="sm" onClick={() => void connect()} disabled={saving || needsGithub}>
                    {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
                    Connect {meta.label}
                  </Button>
                  <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>Cancel</Button>
                </div>
              </div>
            )
          ) : (
            <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)} disabled={needsGithub}>
              Connect {meta.label}
            </Button>
          )}
        </div>
      )}
    </div>
  )
}

export function BuilderWorkspace({ businessId, initial }: { businessId: string; initial: BuilderDashboard }) {
  const [data, setData] = useState(initial)
  const [priorityIndex, setPriorityIndex] = useState(
    () => initial.priorities.find((priority) => priority.priority === "immediate")?.index ?? 0,
  )
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [lovableError, setLovableError] = useState<string | null>(null)
  const api = `/api/businesses/${businessId}/builders`

  async function refresh() {
    try {
      setData(await jsonFetcher<BuilderDashboard>(`${api}?priority=${priorityIndex}`))
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not refresh the builder workspace.")
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get("lovable") === "connected") toast.success("Lovable connected through MCP.")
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
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refresh closes over the current API path
  }, [data.tasks, api, priorityIndex])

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

  async function taskAction(taskId: string, action: "approve" | "dispatch" | "cancel" | "retry" | "complete") {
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
  }

  async function followUpTask(taskId: string, prompt: string) {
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
  }

  async function refreshTask(taskId: string) {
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
  }

  return (
    <div className="flex flex-col gap-6">
      <SectionCard
        icon={Sparkles}
        title="The next move"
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
                    : "border-border text-muted-foreground hover:bg-muted/50",
                )}
              >
                {priority.priority.replace("_", " ")} · {priority.title}
              </button>
            ))}
          </div>
        ) : null}
        {data.prompt ? (
          <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-xl border border-border bg-muted/30 p-4 font-mono text-[11px] leading-5 text-foreground">
            {data.prompt.body}
          </pre>
        ) : (
          <div className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
            {data.promptUnavailableReason ?? "Finish your co-founder's first read first."}
          </div>
        )}
      </SectionCard>

      <SectionCard
        icon={Code2}
        title="Connect your coding agent"
        description="Atai plans the work. Your builder implements it. GitHub Issues are a handoff, not remote execution."
      >
        {error ? <p className="mb-3 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p> : null}
        <div className="grid gap-3 lg:grid-cols-2">
          {data.providers.map((provider) => {
            const connection = data.connections.find((item) => item.provider === provider.id)
            return (
              <ConnectionCard
                key={provider.id}
                businessId={businessId}
                provider={provider.id}
                capabilities={provider.capabilities}
                connection={connection}
                githubConnected={data.githubConnected}
                busy={Boolean(connection && busy === `create:${connection.id}`)}
                costs={data.costs}
                lovableOAuth={data.lovableOAuth}
                lovableError={provider.id === "lovable" ? lovableError : null}
                onChanged={refresh}
                onCreateTask={createTask}
              />
            )
          })}
        </div>
      </SectionCard>

      <SectionCard
        icon={ShieldCheck}
        title="Implementation tasks"
        description="Nothing is sent until you approve it. A handoff to GitHub is labelled as a handoff; it is not reported as agent execution."
      >
        {data.tasks.length === 0 ? (
          <p className="text-sm text-muted-foreground">No tasks yet. Create one from a connected builder above.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {data.tasks.map((task) => (
              <TaskRow
                key={task.id}
                task={task}
                businessId={businessId}
                taskCost={data.costs.taskCost}
                busy={busy}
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

function TaskRow({
  task,
  businessId,
  taskCost,
  busy,
  onAction,
  onRefresh,
  onFollowUp,
}: {
  task: ImplementationTaskView
  businessId: string
  taskCost: number
  busy: string | null
  onAction: (taskId: string, action: "approve" | "dispatch" | "cancel" | "retry" | "complete") => Promise<void>
  onRefresh: (taskId: string) => Promise<void>
  onFollowUp: (taskId: string, prompt: string) => Promise<void>
}) {
  const meta = PROVIDER_META[task.provider]
  const working = busy?.endsWith(`:${task.id}`)
  const [followUp, setFollowUp] = useState("")
  const [followUpOpen, setFollowUpOpen] = useState(false)
  const [history, setHistory] = useState<Array<{ id: string; eventType: string; newStatus: string; createdAt: number; actorId: string }> | null>(null)
  const [historyLoading, setHistoryLoading] = useState(false)

  async function loadHistory() {
    if (history) return
    setHistoryLoading(true)
    try {
      const result = await jsonFetcher<{ events: Array<{ id: string; eventType: string; newStatus: string; createdAt: number; actorId: string }> }>(
        `/api/businesses/${businessId}/builders/tasks/${task.id}/events`,
      )
      setHistory(result.events)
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
      <details className="rounded-xl border border-border/70 p-3">
        <summary className="cursor-pointer text-xs font-medium text-muted-foreground">Review implementation brief</summary>
        <pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap break-words font-mono text-[11px] leading-5 text-foreground">
          {task.implementationPrompt}
        </pre>
      </details>
      <details
        className="rounded-xl border border-border/70 p-3"
        onToggle={(event) => {
          if ((event.target as HTMLDetailsElement).open) void loadHistory()
        }}
      >
        <summary className="cursor-pointer text-xs font-medium text-muted-foreground">Task history</summary>
        {historyLoading ? <p className="mt-2 text-xs text-muted-foreground">Loading history…</p> : null}
        {history ? (
          <ol className="mt-2 flex flex-col gap-1.5">
            {history.map((event) => (
              <li key={event.id} className="flex flex-wrap items-baseline gap-2 text-[11px] text-muted-foreground">
                <span className="font-mono">{new Date(event.createdAt).toLocaleString()}</span>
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
          <Button type="button" size="sm" onClick={() => void onAction(task.id, "approve")} disabled={working}>
            {working ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
            Approve
          </Button>
        ) : null}
        {task.status === "approved" ? (
          <Button type="button" size="sm" onClick={() => void onAction(task.id, "dispatch")} disabled={working}>
            {working ? <Loader2 className="size-3.5 animate-spin" /> : <Send className="size-3.5" />}
            Dispatch
            <span className="ml-1 font-mono text-[10px] opacity-70">{taskCost} cr</span>
          </Button>
        ) : null}
        {["dispatched", "agent_working", "awaiting_input", "awaiting_change_review"].includes(task.status) ? (
          <Button type="button" variant="outline" size="sm" onClick={() => void onRefresh(task.id)} disabled={working}>
            {working ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
            Refresh status
          </Button>
        ) : null}
        {["cursor", "lovable"].includes(task.provider) && ["dispatched", "agent_working", "awaiting_input", "awaiting_change_review"].includes(task.status) ? (
          <Button type="button" variant="outline" size="sm" onClick={() => setFollowUpOpen((open) => !open)} disabled={working}>
            Follow up
          </Button>
        ) : null}
        {task.status === "awaiting_change_review" || (task.status === "dispatched" && task.dispatchKind !== "direct") ? (
          <Button type="button" size="sm" onClick={() => void onAction(task.id, "complete")} disabled={working}>
            {working ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
            Mark complete
          </Button>
        ) : null}
        {task.status === "failed" ? (
          <Button type="button" size="sm" onClick={() => void onAction(task.id, "retry")} disabled={working}>
            {working ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
            Prepare retry
          </Button>
        ) : null}
        {["awaiting_review", "approved"].includes(task.status) ? (
          <Button type="button" variant="ghost" size="sm" onClick={() => void onAction(task.id, "cancel")} disabled={working}>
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
}
