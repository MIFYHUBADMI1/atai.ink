"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { Globe, Loader2, Plus, RotateCcw, Trash2, Upload, Users } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { formatTimestamp } from "@/lib/client/format"
import { sendJson } from "./api-client"
import { useClientStore } from "@/lib/store/client-store"
import {
  APPLICATION_KINDS,
  BUSINESS_ROLES,
  type BusinessDoc,
  type BusinessMemberDoc,
  type BusinessRole,
  type ConnectedApplicationDoc,
} from "@/lib/types/business"

const TABS = ["Overview", "Applications", "People", "Settings"] as const
type Tab = (typeof TABS)[number]

const ROLE_LABEL: Record<BusinessRole, string> = {
  owner: "Owner",
  admin: "Admin",
  marketer: "Marketer",
  developer: "Developer",
  finance: "Finance",
  viewer: "Viewer",
}

const SELECT_CLASS =
  "h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"

export function BusinessWorkspace({
  business,
  applications: initialApplications,
  archivedApplications: initialArchived,
  members: initialMembers,
  initialTab = "Overview",
  showTabBar = true,
  showHeader = true,
}: {
  business: BusinessDoc
  applications: ConnectedApplicationDoc[]
  archivedApplications: ConnectedApplicationDoc[]
  members: BusinessMemberDoc[]
  /** Which panel to open. The business workspace renders one section per page,
   *  so the tab bar is only used by the legacy single-page entry. */
  initialTab?: Tab
  showTabBar?: boolean
  showHeader?: boolean
}) {
  const router = useRouter()
  const [tab, setTab] = useState<Tab>(initialTab)
  const [applications, setApplications] = useState(initialApplications)
  const [archived, setArchived] = useState(initialArchived)
  const [members, setMembers] = useState(initialMembers)
  const [name, setName] = useState(business.name)

  // The Zustand snapshot is the shared client copy. The props remain the
  // first-paint fallback until the provider's first snapshot arrives.
  const storeBusiness = useClientStore((s) => (s.businessId === business.id ? s.business : null))
  const storeApplications = useClientStore((s) => (s.businessId === business.id ? s.businessApplications : null))
  const storeArchived = useClientStore((s) => (s.businessId === business.id ? s.businessArchivedApplications : null))
  const storeMembers = useClientStore((s) => (s.businessId === business.id ? s.businessMembers : null))
  const storeError = useClientStore((s) => (s.businessId === business.id ? s.businessError : null))

  const currentBusiness = storeBusiness ?? business
  const currentApplications = storeApplications ?? applications
  const currentArchived = storeArchived ?? archived
  const currentMembers = storeMembers ?? members

  useEffect(() => setName(currentBusiness.name), [currentBusiness.name])

  const refresh = () => void useClientStore.getState().refreshBusiness()
  const persistSections = (nextApplications: ConnectedApplicationDoc[], nextArchived: ConnectedApplicationDoc[]) => {
    setApplications(nextApplications)
    setArchived(nextArchived)
    useClientStore.getState().setBusinessApplications(business.id, nextApplications, nextArchived)
  }
  const persistMembers = (nextMembers: BusinessMemberDoc[]) => {
    setMembers(nextMembers)
    useClientStore.getState().setBusinessMembers(business.id, nextMembers)
  }

  return (
    <div className="space-y-6">
      {storeError ? (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning/30 bg-warning/5 px-4 py-3 text-sm">
          <span className="text-muted-foreground">
            Could not refresh this business. Showing the last data we have.
          </span>
          <Button type="button" size="sm" variant="outline" onClick={refresh}>
            Retry
          </Button>
        </div>
      ) : null}
      {showHeader ? (
        <header>
          <h1 className="text-2xl font-semibold tracking-tight">{currentBusiness.name}</h1>
          <div className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
            <Badge variant={currentBusiness.status === "active" ? "default" : "secondary"}>{currentBusiness.status}</Badge>
            <span>
              {currentApplications.length} application{currentApplications.length === 1 ? "" : "s"}
            </span>
            <span aria-hidden>·</span>
            <span>{currentMembers.filter((member) => member.status === "active").length} people</span>
          </div>
        </header>
      ) : null}

      {showTabBar ? (
      <nav className="flex flex-wrap gap-1 rounded-lg bg-muted p-1">
        {TABS.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setTab(item)}
            className={
              tab === item
                ? "rounded-md bg-background px-3 py-1.5 text-sm font-medium shadow-sm"
                : "rounded-md px-3 py-1.5 text-sm text-muted-foreground hover:text-foreground"
            }
          >
            {item}
          </button>
        ))}
      </nav>
      ) : null}

      {tab === "Overview" ? <Overview business={currentBusiness} applications={currentApplications} members={currentMembers} /> : null}

      {tab === "Applications" ? (
        <Applications
          businessId={business.id}
          applications={currentApplications}
          archived={currentArchived}
          onCreated={(application) => {
            persistSections([...currentApplications, application], currentArchived)
            refresh()
          }}
          onArchived={(application) => {
            persistSections(
              currentApplications.filter((item) => item.id !== application.id),
              [...currentArchived, application],
            )
            refresh()
          }}
          onRestored={(application) => {
            persistSections(
              [...currentApplications, application],
              currentArchived.filter((item) => item.id !== application.id),
            )
            refresh()
          }}
        />
      ) : null}

      {tab === "People" ? (
        <People
          businessId={business.id}
          applications={currentApplications}
          members={currentMembers}
          onAdded={(member) => {
            persistMembers([...currentMembers, member])
            refresh()
          }}
          onRemoved={(userId) => {
            persistMembers(
              currentMembers.map((member) => (member.userId === userId ? { ...member, status: "removed" } : member)),
            )
            refresh()
          }}
        />
      ) : null}

      {tab === "Settings" ? (
        <Settings
          business={currentBusiness}
          name={name}
          onNameChange={setName}
          onRenamed={() => {
            refresh()
            router.refresh()
          }}
          onLogoUpdated={() => {
            refresh()
            router.refresh()
          }}
          onArchived={() => router.push("/projects")}
          onRestored={refresh}
        />
      ) : null}
    </div>
  )
}

function Overview({
  business,
  applications,
  members,
}: {
  business: BusinessDoc
  applications: ConnectedApplicationDoc[]
  members: BusinessMemberDoc[]
}) {
  const active = members.filter((member) => member.status === "active")
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">Applications</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-3xl font-semibold">{applications.length}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {applications.map((application) => application.name).join(", ") || "None connected yet"}
          </p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">People</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-3xl font-semibold">{active.length}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {active
              .map((member) => ROLE_LABEL[member.role])
              .filter((role, index, all) => all.indexOf(role) === index)
              .join(", ")}
          </p>
        </CardContent>
      </Card>
      <Card className="sm:col-span-2">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">Business</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2 text-sm sm:grid-cols-2">
          <Row label="Business id" value={business.id} />
          <Row label="Owner" value={business.ownerId} />
          <Row label="Created" value={formatTimestamp(business.createdAt)} />
          <Row label="Updated" value={formatTimestamp(business.updatedAt)} />
        </CardContent>
      </Card>
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="truncate font-mono text-xs">{value}</p>
    </div>
  )
}

function Applications({
  businessId,
  applications,
  archived,
  onCreated,
  onArchived,
  onRestored,
}: {
  businessId: string
  applications: ConnectedApplicationDoc[]
  archived: ConnectedApplicationDoc[]
  onCreated: (application: ConnectedApplicationDoc) => void
  onArchived: (application: ConnectedApplicationDoc) => void
  onRestored: (application: ConnectedApplicationDoc) => void
}) {
  const [name, setName] = useState("")
  const [kind, setKind] = useState<string>("marketing_site")
  const [url, setUrl] = useState("")
  const [basePath, setBasePath] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirming, setConfirming] = useState<string | null>(null)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setError(null)
    setBusy(true)
    const result = await sendJson<{ application: ConnectedApplicationDoc }>(
      `/api/businesses/${businessId}/applications`,
      "POST",
      { name, kind, url, ...(basePath.trim() ? { basePath: basePath.trim() } : {}) },
    )
    setBusy(false)
    if (!result.ok || !result.data) {
      setError(result.message ?? "Could not add the application.")
      return
    }
    onCreated(result.data.application)
    setName("")
    setUrl("")
    setBasePath("")
  }

  async function archive(application: ConnectedApplicationDoc) {
    setConfirming(null)
    setError(null)
    const result = await sendJson<{ application: ConnectedApplicationDoc }>(
      `/api/businesses/${businessId}/applications/${application.id}`,
      "DELETE",
    )
    if (!result.ok || !result.data) setError(result.message ?? "Could not archive the application.")
    else onArchived(result.data.application)
  }

  async function restore(application: ConnectedApplicationDoc) {
    setError(null)
    const result = await sendJson<{ application: ConnectedApplicationDoc }>(
      `/api/businesses/${businessId}/applications/${application.id}/restore`,
      "POST",
    )
    if (!result.ok || !result.data) setError(result.message ?? "Could not restore the application.")
    else onRestored(result.data.application)
  }

  return (
    <div className="space-y-4">
      {applications.length === 0 ? (
        <Empty icon={<Globe className="h-6 w-6" />} text="No applications connected yet." />
      ) : (
        <ul className="space-y-2">
          {applications.map((application) => (
            <li key={application.id}>
              <Card>
                <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{application.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{application.primaryUrl}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary">{application.kind}</Badge>
                    <Badge variant={application.hostVerified ? "default" : "outline"}>
                      {application.hostVerified ? "verified" : "unverified"}
                    </Badge>
                    {confirming === application.id ? (
                      <>
                        <Button variant="destructive" size="sm" onClick={() => archive(application)}>
                          Archive
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => setConfirming(null)}>
                          Cancel
                        </Button>
                      </>
                    ) : (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Archive ${application.name}`}
                        onClick={() => setConfirming(application.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}

      {archived.length > 0 ? (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium">Archived</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <p className="text-xs text-muted-foreground">
              Archived applications keep their record and their history. Restore one to use it again.
            </p>
            <ul className="space-y-2">
              {archived.map((application) => (
                <li
                  key={application.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed p-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{application.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{application.primaryUrl}</p>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => restore(application)}>
                    <RotateCcw className="mr-2 h-3.5 w-3.5" />
                    Restore
                  </Button>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-medium">Connect an application</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="app-name">Name</Label>
              <Input id="app-name" value={name} onChange={(event) => setName(event.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="app-kind">Kind</Label>
              <select id="app-kind" className={SELECT_CLASS} value={kind} onChange={(event) => setKind(event.target.value)}>
                {APPLICATION_KINDS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="app-url">Address</Label>
              <Input
                id="app-url"
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                placeholder="https://example.com/shop"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="app-path">Path (optional)</Label>
              <Input id="app-path" value={basePath} onChange={(event) => setBasePath(event.target.value)} placeholder="/shop" />
            </div>
            <div className="sm:col-span-2">
              <Button loading={busy} type="submit" disabled={busy}>
                <Plus className="mr-2 h-4 w-4" />
                Connect application
              </Button>
            </div>
          </form>
          {error ? <p className="mt-3 text-sm text-destructive">{error}</p> : null}
        </CardContent>
      </Card>
    </div>
  )
}

function People({
  businessId,
  applications,
  members,
  onAdded,
  onRemoved,
}: {
  businessId: string
  applications: ConnectedApplicationDoc[]
  members: BusinessMemberDoc[]
  onAdded: (member: BusinessMemberDoc) => void
  onRemoved: (userId: string) => void
}) {
  const [userId, setUserId] = useState("")
  const [role, setRole] = useState<BusinessRole>("viewer")
  const [scopeKind, setScopeKind] = useState<"all" | "applications">("all")
  const [selected, setSelected] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setError(null)
    setBusy(true)
    const result = await sendJson<{ member: BusinessMemberDoc }>(`/api/businesses/${businessId}/members`, "POST", {
      userId,
      role,
      ...(scopeKind === "applications" ? { scope: { kind: "applications", applicationIds: selected } } : {}),
    })
    setBusy(false)
    if (!result.ok || !result.data) {
      setError(result.message ?? "Could not add that person.")
      return
    }
    onAdded(result.data.member)
    setUserId("")
    setSelected([])
  }

  async function remove(memberUserId: string) {
    const result = await sendJson(`/api/businesses/${businessId}/members/${memberUserId}`, "DELETE")
    if (!result.ok) setError(result.message ?? "Could not remove that person.")
    else onRemoved(memberUserId)
  }

  return (
    <div className="space-y-4">
      {members.length === 0 ? (
        <Empty icon={<Users className="h-6 w-6" />} text="Nobody has been added yet." />
      ) : (
        <ul className="space-y-2">
          {members.map((member) => (
            <li key={member.id}>
              <Card>
                <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <p className="truncate font-mono text-sm">{member.userId}</p>
                    <p className="text-xs text-muted-foreground">
                      {!member.scope || member.scope.kind === "all"
                        ? "Whole business"
                        : `${member.scope.applicationIds?.length ?? 0} application(s)`}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={member.status === "active" ? "default" : "secondary"}>{member.status}</Badge>
                    <Badge variant="secondary">{ROLE_LABEL[member.role]}</Badge>
                    {member.role !== "owner" ? (
                      <Button variant="ghost" size="icon" aria-label="Remove person" onClick={() => remove(member.userId)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    ) : null}
                  </div>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-medium">Add someone</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="member-id">User id</Label>
              <Input id="member-id" value={userId} onChange={(event) => setUserId(event.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="member-role">Role</Label>
              <select
                id="member-role"
                className={SELECT_CLASS}
                value={role}
                onChange={(event) => setRole(event.target.value as BusinessRole)}
              >
                {BUSINESS_ROLES.filter((option) => option !== "owner").map((option) => (
                  <option key={option} value={option}>
                    {ROLE_LABEL[option]}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="member-scope">Scope</Label>
              <select
                id="member-scope"
                className={SELECT_CLASS}
                value={scopeKind}
                onChange={(event) => setScopeKind(event.target.value as "all" | "applications")}
              >
                <option value="all">Whole business</option>
                <option value="applications">Selected applications</option>
              </select>
            </div>
            {scopeKind === "applications" ? (
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Applications</Label>
                <div className="flex flex-wrap gap-3">
                  {applications.map((application) => (
                    <label key={application.id} className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={selected.includes(application.id)}
                        onChange={(event) =>
                          setSelected((current) =>
                            event.target.checked
                              ? [...current, application.id]
                              : current.filter((id) => id !== application.id),
                          )
                        }
                      />
                      {application.name}
                    </label>
                  ))}
                </div>
              </div>
            ) : null}
            <div className="sm:col-span-2">
              <Button loading={busy} type="submit" disabled={busy}>
                <Plus className="mr-2 h-4 w-4" />
                Add person
              </Button>
            </div>
          </form>
          {error ? <p className="mt-3 text-sm text-destructive">{error}</p> : null}
        </CardContent>
      </Card>
    </div>
  )
}

function Settings({
  business,
  name,
  onNameChange,
  onRenamed,
  onLogoUpdated,
  onArchived,
  onRestored,
}: {
  business: BusinessDoc
  name: string
  onNameChange: (value: string) => void
  onRenamed: () => void
  onLogoUpdated: () => void
  onArchived: () => void
  onRestored: () => void
}) {
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [logoUrl, setLogoUrl] = useState<string | null>(business.logo?.url ?? null)
  const [logoBusy, setLogoBusy] = useState(false)
  const [logoError, setLogoError] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const archived = business.status === "archived"
  const initial = business.name.trim().charAt(0).toUpperCase() || "B"

  useEffect(() => {
    setLogoUrl(business.logo?.url ?? null)
  }, [business.logo?.url])

  async function rename(event: React.FormEvent) {
    event.preventDefault()
    setError(null)
    setBusy(true)
    const result = await sendJson(`/api/businesses/${business.id}`, "PATCH", { name })
    setBusy(false)
    if (!result.ok) setError(result.message ?? "Could not rename the business.")
    else {
      onRenamed()
      void useClientStore.getState().invalidateBusinesses()
    }
  }

  async function uploadLogo(file: File) {
    if (!["image/png", "image/jpeg", "image/webp", "image/gif"].includes(file.type)) {
      setLogoError("Choose a PNG, JPEG, WEBP or GIF image.")
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setLogoError("Choose an image no larger than 5 MB.")
      return
    }

    setLogoError(null)
    setLogoBusy(true)
    try {
      const form = new FormData()
      form.append("file", file)
      const response = await fetch(`/api/businesses/${business.id}/logo`, { method: "POST", body: form })
      const payload = (await response.json().catch(() => null)) as
        | { ok?: boolean; data?: { business?: { logo?: { url?: string } } }; error?: { message?: string } }
        | null
      if (!response.ok || !payload?.ok) {
        throw new Error(payload?.error?.message ?? "Could not upload the logo.")
      }
      setLogoUrl(payload.data?.business?.logo?.url ?? null)
      onLogoUpdated()
    } catch (cause) {
      setLogoError(cause instanceof Error ? cause.message : "Could not upload the logo.")
    } finally {
      setLogoBusy(false)
    }
  }

  async function removeLogo() {
    setLogoError(null)
    setLogoBusy(true)
    try {
      const response = await fetch(`/api/businesses/${business.id}/logo`, { method: "DELETE" })
      const payload = (await response.json().catch(() => null)) as
        | { ok?: boolean; error?: { message?: string } }
        | null
      if (!response.ok || !payload?.ok) {
        throw new Error(payload?.error?.message ?? "Could not remove the logo.")
      }
      setLogoUrl(null)
      onLogoUpdated()
    } catch (cause) {
      setLogoError(cause instanceof Error ? cause.message : "Could not remove the logo.")
    } finally {
      setLogoBusy(false)
    }
  }

  async function archive() {
    setError(null)
    const result = await sendJson(`/api/businesses/${business.id}`, "DELETE")
    if (!result.ok) setError(result.message ?? "Could not archive the business.")
    else {
      onArchived()
      void useClientStore.getState().invalidateBusinesses()
    }
  }

  async function restore() {
    setError(null)
    setBusy(true)
    const result = await sendJson(`/api/businesses/${business.id}/restore`, "POST")
    setBusy(false)
    if (!result.ok) setError(result.message ?? "Could not restore the business.")
    else {
      onRestored()
      void useClientStore.getState().invalidateBusinesses()
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-medium">Business profile</CardTitle>
          <p className="text-sm text-muted-foreground">
            The logo and name your team sees across this workspace.
          </p>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              disabled={logoBusy || archived}
              onDragOver={(event) => {
                event.preventDefault()
                if (!archived) setDragging(true)
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(event) => {
                event.preventDefault()
                setDragging(false)
                if (archived) return
                const file = event.dataTransfer.files[0]
                if (file) void uploadLogo(file)
              }}
              aria-label={logoUrl ? "Change business logo" : "Upload business logo"}
              className={`group relative grid size-20 shrink-0 place-items-center overflow-hidden rounded-2xl border border-border bg-muted transition-shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-70 ${
                dragging ? "ring-2 ring-primary" : ""
              }`}
            >
              {logoUrl ? (
                <img
                  src={logoUrl}
                  alt={`${business.name} logo`}
                  loading="lazy"
                  decoding="async"
                  className="size-full bg-card object-contain"
                />
              ) : (
                <span className="text-2xl font-semibold text-muted-foreground">{initial}</span>
              )}
              <span className="absolute inset-0 grid place-items-center bg-black/50 text-white opacity-0 transition-opacity group-hover:opacity-100">
                {logoBusy ? <Loader2 className="size-5 animate-spin" /> : <Upload className="size-5" />}
              </span>
              {logoBusy ? (
                <span className="absolute inset-0 grid place-items-center bg-black/50 text-white">
                  <Loader2 className="size-5 animate-spin" />
                </span>
              ) : null}
            </button>
            <input
              ref={fileInput}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="hidden"
              disabled={logoBusy || archived}
              onChange={(event) => {
                const file = event.target.files?.[0]
                if (file) void uploadLogo(file)
                event.target.value = ""
              }}
            />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">Logo</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Square images look best. PNG, JPG, WEBP or GIF, up to 5 MB.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  loading={logoBusy}
                  disabled={logoBusy || archived}
                  onClick={() => fileInput.current?.click()}
                >
                  <Upload className="size-3.5" aria-hidden />
                  {logoUrl ? "Change logo" : "Upload logo"}
                </Button>
                {logoUrl ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={logoBusy || archived}
                    onClick={removeLogo}
                  >
                    <Trash2 className="size-3.5" aria-hidden />
                    Remove
                  </Button>
                ) : null}
              </div>
              {logoError ? <p className="mt-2 text-sm text-destructive">{logoError}</p> : null}
            </div>
          </div>

          <Separator />

          <form onSubmit={rename} className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1 space-y-1.5">
              <Label htmlFor="rename">Business name</Label>
              <Input
                id="rename"
                value={name}
                onChange={(event) => onNameChange(event.target.value)}
                disabled={archived}
                required
              />
            </div>
            <Button loading={busy} type="submit" disabled={busy || archived || name.trim() === business.name}>
              Save
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-medium">{archived ? "Archived" : "Archive"}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            {archived
              ? "This business is read-only until you restore it. Its applications, people and records are all still here."
              : "Archiving stops every write to this business. Its applications, people and records are kept, and you can restore it later."}
          </p>
          <Separator />
          {archived ? (
            <Button loading={busy} variant="outline" onClick={restore} disabled={busy}>
              Restore business
            </Button>
          ) : confirming ? (
            <div className="flex flex-wrap gap-2">
              <Button variant="destructive" onClick={archive}>
                Yes, archive
              </Button>
              <Button variant="outline" onClick={() => setConfirming(false)}>
                Cancel
              </Button>
            </div>
          ) : (
            <Button variant="outline" onClick={() => setConfirming(true)}>
              Archive business
            </Button>
          )}
        </CardContent>
      </Card>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </div>
  )
}

function Empty({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <div className="rounded-xl border border-dashed p-10 text-center text-muted-foreground">
      <div className="mx-auto w-fit">{icon}</div>
      <p className="mt-3 text-sm">{text}</p>
    </div>
  )
}
