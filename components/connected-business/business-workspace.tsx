"use client"

import Link from "next/link"
import { useState } from "react"
import { Globe, Plus, RotateCcw, Trash2, Users } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { formatTimestamp } from "@/lib/client/format"
import { ROLE_DESCRIPTIONS } from "@/lib/business/permissions"
import { sendJson } from "./api-client"
import { Chip, EmptyPanel, SectionCard } from "./page-ui"
import { useClientStore } from "@/lib/store/client-store"
import {
  APPLICATION_KINDS,
  BUSINESS_ROLES,
  type ApplicationKind,
  type BusinessDoc,
  type BusinessMemberView,
  type BusinessRole,
  type ConnectedApplicationDoc,
} from "@/lib/types/business"

const TABS = ["Overview", "Applications", "People"] as const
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

const KIND_LABEL: Record<ApplicationKind, string> = {
  marketing_site: "Marketing site",
  saas_app: "SaaS app",
  customer_portal: "Customer portal",
  storefront: "Storefront",
  mobile_backend: "Mobile backend",
  other: "Other",
}

export function BusinessWorkspace({
  business,
  applications: initialApplications,
  archivedApplications: initialArchived,
  members: initialMembers,
  initialTab = "Overview",
  showTabBar = true,
  showHeader = true,
  canManageMembers = false,
  canRemoveMembers = false,
  canManageApplications = false,
  verifiedHost = null,
  parentDomain = null,
  sharedHost = false,
}: {
  business: BusinessDoc
  applications: ConnectedApplicationDoc[]
  archivedApplications: ConnectedApplicationDoc[]
  members: BusinessMemberView[]
  /** Which panel to open. The business workspace renders one section per page,
   *  so the tab bar is only used by the legacy single-page entry. */
  initialTab?: Tab
  showTabBar?: boolean
  showHeader?: boolean
  /** A viewer sees the people list but cannot add anyone. */
  canManageMembers?: boolean
  /** Removing access is allowed even when the plan no longer includes members. */
  canRemoveMembers?: boolean
  /** A viewer sees the applications but cannot add, archive or restore one. */
  canManageApplications?: boolean
  /** The business's proved host, if it has one. */
  verifiedHost?: string | null
  /** The registrable domain new subdomains are added under. */
  parentDomain?: string | null
  /** A shared host (vercel.app, etc.) has no sibling subdomains of its own. */
  sharedHost?: boolean
}) {
  const [tab, setTab] = useState<Tab>(initialTab)
  const [applications, setApplications] = useState(initialApplications)
  const [archived, setArchived] = useState(initialArchived)
  const [members, setMembers] = useState(initialMembers)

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


  const refresh = () => void useClientStore.getState().refreshBusiness()
  const persistSections = (nextApplications: ConnectedApplicationDoc[], nextArchived: ConnectedApplicationDoc[]) => {
    setApplications(nextApplications)
    setArchived(nextArchived)
    useClientStore.getState().setBusinessApplications(business.id, nextApplications, nextArchived)
  }
  const persistMembers = (nextMembers: BusinessMemberView[]) => {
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
          verifiedHost={verifiedHost}
          parentDomain={parentDomain}
          sharedHost={sharedHost}
          canManage={canManageApplications}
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
          canManage={canManageMembers}
          canRemove={canRemoveMembers}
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
  members: BusinessMemberView[]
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

function groupApplicationsByHostname(
  applications: ConnectedApplicationDoc[],
): Array<{ hostname: string; applications: ConnectedApplicationDoc[] }> {
  const groups = new Map<string, ConnectedApplicationDoc[]>()
  for (const application of applications) {
    const list = groups.get(application.hostname) ?? []
    list.push(application)
    groups.set(application.hostname, list)
  }
  return [...groups.entries()]
    .map(([hostname, apps]) => ({
      hostname,
      applications: [...apps].sort((a, b) => a.basePath.localeCompare(b.basePath)),
    }))
    .sort((a, b) => a.hostname.localeCompare(b.hostname))
}

function Applications({
  businessId,
  applications,
  archived,
  verifiedHost,
  parentDomain,
  sharedHost,
  canManage,
  onCreated,
  onArchived,
  onRestored,
}: {
  businessId: string
  applications: ConnectedApplicationDoc[]
  archived: ConnectedApplicationDoc[]
  verifiedHost: string | null
  parentDomain: string | null
  sharedHost: boolean
  canManage: boolean
  onCreated: (application: ConnectedApplicationDoc) => void
  onArchived: (application: ConnectedApplicationDoc) => void
  onRestored: (application: ConnectedApplicationDoc) => void
}) {
  const [name, setName] = useState("")
  const [kind, setKind] = useState<ApplicationKind>("marketing_site")
  const [subdomain, setSubdomain] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirming, setConfirming] = useState<string | null>(null)

  const suffix = parentDomain ? `.${parentDomain}` : ""
  const typed = subdomain.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "")
  const showSuffix = Boolean(suffix) && !typed.includes(".")
  const address = !typed ? "" : typed.includes(".") || !suffix ? typed : `${typed}${suffix}`

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!address) {
      setError("Enter the subdomain, like shop or blog.")
      return
    }
    setError(null)
    setBusy(true)
    const result = await sendJson<{ application: ConnectedApplicationDoc }>(
      `/api/businesses/${businessId}/applications`,
      "POST",
      { name, kind, url: address },
    )
    setBusy(false)
    if (!result.ok || !result.data) {
      setError(result.message ?? "Could not add the subdomain.")
      return
    }
    onCreated(result.data.application)
    setName("")
    setSubdomain("")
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

  const groups = groupApplicationsByHostname(applications)

  return (
    <div className="space-y-4">
      {canManage ? (
      <SectionCard
        icon={Plus}
        title="Add a subdomain"
        description={
          parentDomain
            ? `Add an address under ${parentDomain}. It must stay on this business's own domain.`
            : "A proved domain is what lets Atai register the subdomains this business runs."
        }
      >
        {!verifiedHost ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
              Prove the business&apos;s domain first. Atai only manages addresses on a domain you have proved, so a
              subdomain cannot be registered before then.
            </p>
            <Link
              href={`/business/${businessId}/connection`}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              Prove your domain
            </Link>
          </div>
        ) : sharedHost || !parentDomain ? (
          <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
            This business runs on a shared host{verifiedHost ? ` (${verifiedHost})` : ""}, so sibling subdomains are
            not yours to add. Connect the business on its own domain to manage subdomains here.
          </p>
        ) : (
          <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="app-name">Name</Label>
              <Input
                id="app-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Shop"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="app-kind">Kind</Label>
              <select
                id="app-kind"
                className={SELECT_CLASS}
                value={kind}
                onChange={(event) => setKind(event.target.value as ApplicationKind)}
              >
                {APPLICATION_KINDS.map((option) => (
                  <option key={option} value={option}>
                    {KIND_LABEL[option]}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="app-subdomain">Subdomain</Label>
              <div className="flex min-w-0 items-center gap-1">
                <Input
                  id="app-subdomain"
                  value={subdomain}
                  onChange={(event) => setSubdomain(event.target.value)}
                  placeholder="shop"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  className="min-w-0"
                  required
                />
                {showSuffix ? (
                  <span className="shrink-0 font-mono text-sm text-muted-foreground">{suffix}</span>
                ) : null}
              </div>
              <p className="text-xs leading-5 text-muted-foreground">
                {address ? (
                  <>
                    Will add <span className="break-all font-mono">{address}</span>.
                  </>
                ) : (
                  <>
                    Only addresses on <span className="font-mono">{parentDomain}</span> are accepted.
                  </>
                )}
              </p>
            </div>
            <div className="sm:col-span-2">
              <Button loading={busy} type="submit" disabled={busy}>
                <Plus className="mr-2 h-4 w-4" />
                Add subdomain
              </Button>
            </div>
          </form>
        )}
        {error ? <p className="mt-3 text-sm text-destructive">{error}</p> : null}
      </SectionCard>
      ) : null}

      {groups.length === 0 ? (
        <EmptyPanel
          headingLevel="h2"
          icon={Globe}
          title="No subdomains yet"
          description="Add the first address this business runs. Each one is tracked on its own, with its own verified badge."
        />
      ) : (
        <div className="flex flex-col gap-4">
          {groups.map((group) => {
            const verified = group.applications.every((application) => application.hostVerified)
            return (
              <SectionCard
                key={group.hostname}
                icon={Globe}
                title={<span className="break-all font-mono text-sm sm:text-base">{group.hostname}</span>}
                description={
                  group.applications.length > 1
                    ? `${group.applications.length} applications on this address`
                    : undefined
                }
                actions={
                  <>
                    <Chip tone={verified ? "success" : "warning"}>{verified ? "Verified" : "Unverified"}</Chip>
                    {!verified && canManage ? (
                      <Link
                        href={`/business/${businessId}/connection?address=${encodeURIComponent(group.hostname)}#addresses`}
                        className={buttonVariants({ variant: "outline", size: "sm" })}
                      >
                        Prove this address
                      </Link>
                    ) : null}
                  </>
                }
              >
                <ul className="divide-y divide-border/70">
                  {group.applications.map((application) => (
                    <li
                      key={application.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate font-medium">{application.name}</p>
                          <Badge variant="secondary">{KIND_LABEL[application.kind]}</Badge>
                          {application.basePath ? (
                            <span className="font-mono text-xs text-muted-foreground">{application.basePath}</span>
                          ) : null}
                        </div>
                        <p className="truncate text-xs text-muted-foreground">{application.primaryUrl}</p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {application.connection?.lastSeenAt
                            ? `Last call ${formatTimestamp(application.connection.lastSeenAt)}`
                            : "No call from this address yet"}
                        </p>
                      </div>
                      {canManage ? (
                        confirming === application.id ? (
                          <div className="flex items-center gap-2">
                            <Button variant="destructive" size="sm" onClick={() => archive(application)}>
                              Archive
                            </Button>
                            <Button variant="outline" size="sm" onClick={() => setConfirming(null)}>
                              Cancel
                            </Button>
                          </div>
                        ) : (
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Archive ${application.name}`}
                            onClick={() => setConfirming(application.id)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )
                      ) : null}
                    </li>
                  ))}
                </ul>
              </SectionCard>
            )
          })}
        </div>
      )}

      {archived.length > 0 ? (
        <SectionCard
          icon={RotateCcw}
          title="Archived"
          description="Archived subdomains keep their record and history. Restore one to use it again."
        >
          <ul className="divide-y divide-border/70">
            {archived.map((application) => (
              <li
                key={application.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{application.name}</p>
                  <p className="truncate text-xs text-muted-foreground">{application.primaryUrl}</p>
                </div>
                {canManage ? (
                  <Button variant="outline" size="sm" onClick={() => restore(application)}>
                    <RotateCcw className="mr-2 h-3.5 w-3.5" />
                    Restore
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        </SectionCard>
      ) : null}
    </div>
  )
}

function People({
  businessId,
  applications,
  members,
  canManage,
  canRemove,
  onAdded,
  onRemoved,
}: {
  businessId: string
  applications: ConnectedApplicationDoc[]
  members: BusinessMemberView[]
  canManage: boolean
  canRemove: boolean
  onAdded: (member: BusinessMemberView) => void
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
    const identifier = userId.trim()
    const result = await sendJson<{ member: BusinessMemberView }>(`/api/businesses/${businessId}/members`, "POST", {
      ...(identifier.includes("@") ? { email: identifier } : { userId: identifier }),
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
                    <p className="truncate text-sm font-medium">
                      {member.userName ?? member.userEmail ?? member.userId}
                    </p>
                    <p className="truncate font-mono text-xs text-muted-foreground">
                      {member.userEmail ?? member.userId}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {!member.scope || member.scope.kind === "all"
                        ? "Whole business"
                        : `${member.scope.applicationIds?.length ?? 0} application(s)`}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={member.status === "active" ? "default" : "secondary"}>{member.status}</Badge>
                    <Badge variant="secondary">{ROLE_LABEL[member.role] ?? member.role}</Badge>
                    {canRemove && member.role !== "owner" ? (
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

      {canManage ? (
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-medium">Add someone</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="mb-3 text-xs leading-5 text-muted-foreground">
            Everyone you add can view this business, never change it. Only you can make changes.
          </p>
          <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="member-id">User id or email</Label>
              <Input
                id="member-id"
                value={userId}
                onChange={(event) => setUserId(event.target.value)}
                placeholder="user_… or name@example.com"
                required
              />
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
              <p className="text-[11px] leading-4 text-muted-foreground">{ROLE_DESCRIPTIONS[role]}</p>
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
      ) : (
        <p className="text-xs leading-5 text-muted-foreground">
          {canRemove
            ? "This plan does not include adding people. You can still remove access."
            : "Only the owner can add or remove people."}
        </p>
      )}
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
