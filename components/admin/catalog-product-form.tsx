"use client"

import { useEffect, useState } from "react"
import { Check, RefreshCw, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { CapabilityEditor } from "@/components/admin/capability-editor"
import {
  clearCatalogNewDraft,
  readCatalogNewForm,
  writeCatalogNewForm,
  writeCatalogNewType,
} from "@/lib/billing/catalog/form-draft"
import {
  capabilitiesFromEntitlementSet,
  emptyCapabilitySelections,
} from "@/lib/billing/capabilities/compile"
import type { CapabilitySelection } from "@/lib/billing/capabilities/types"
import type {
  CatalogProductType,
  CatalogProductView,
} from "@/lib/billing/catalog/types"
import { formatUSD } from "@/lib/billing/config"
import { annualPlanSaving, formatMonthsFree } from "@/lib/billing/plan-savings"

type FormState = {
  type: CatalogProductType
  slug: string
  name: string
  description: string
  tagline: string
  saleMode: "self_serve" | "free" | "contact"
  currency: string
  priceUsd: string
  annualPriceUsd: string
  monthly: boolean
  annual: boolean
  monthlyGrant: string
  oneTimeGrant: string
  annualTotalCredits: string
  annualMonths: string
  annualIssuance: "monthly" | "upfront"
  bonusCredits: string
  expiresAfterDays: string
  purchaseModel: "credit_funded" | "direct_purchase"
  durationDays: string
  renewal: "manual" | "auto" | "none"
  storageLabel: string
  storageBytes: string
  totalumCredits: string
  creditCharge: string
  capabilities: CapabilitySelection[]
  changeSummary: string
  notes: string
}

export const CATALOG_TYPE_LABEL: Record<CatalogProductType, string> = {
  subscription: "Subscription",
  credit_pack: "Credit pack",
  infrastructure: "Infrastructure",
}

function money(minor: number | null): string {
  return minor === null ? "" : (minor / 100).toFixed(2)
}

function minor(value: string): number | null {
  const trimmed = value.trim()
  if (!trimmed) return null
  const parsed = Number(trimmed)
  return Number.isFinite(parsed) ? Math.round(parsed * 100) : null
}

function integer(value: string): number | null {
  const trimmed = value.trim()
  if (!trimmed) return null
  const parsed = Number(trimmed)
  return Number.isFinite(parsed) ? Math.round(parsed) : null
}

function dollars(value: string): number | null {
  const trimmed = value.trim()
  if (!trimmed) return null
  const parsed = Number(trimmed)
  return Number.isFinite(parsed) ? parsed : null
}

function optionalText(value: string): string | undefined {
  const trimmed = value.trim()
  return trimmed ? trimmed : undefined
}

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** The server has rules the browser's `required` attributes cannot express. */
function formProblems(form: FormState, editing: boolean): string[] {
  const problems: string[] = []
  if (!form.name.trim()) problems.push("Name is required.")
  if (!form.description.trim()) problems.push("Description is required.")
  if (!form.changeSummary.trim()) problems.push("Change summary is required.")
  if (!/^[A-Z]{3}$/.test(form.currency.trim())) {
    problems.push("Currency must be a three-letter ISO code, such as USD.")
  }
  if (!editing) {
    if (!form.slug.trim()) problems.push("Slug is required.")
    else if (!SLUG_PATTERN.test(form.slug.trim())) {
      problems.push("Slug must be lowercase words separated by hyphens, for example studio-pro.")
    }
  }

  if (form.type === "subscription") {
    if (form.saleMode !== "contact" && !form.monthly) {
      problems.push("A purchasable subscription needs monthly billing.")
    }
    if (form.saleMode === "self_serve" && minor(form.priceUsd) === null) {
      problems.push("A self-serve subscription needs a monthly price.")
    }
    if (form.saleMode !== "contact" && integer(form.monthlyGrant) === null) {
      problems.push("A subscription needs a monthly credit grant.")
    }
    if (form.annual && minor(form.annualPriceUsd) === null) {
      problems.push("Annual billing needs an annual price.")
    }
  }

  if (form.type === "credit_pack") {
    if ((integer(form.oneTimeGrant) ?? 0) <= 0) {
      problems.push("A credit pack needs a positive one-time credit grant.")
    }
    if ((minor(form.priceUsd) ?? 0) <= 0) {
      problems.push("A credit pack needs a positive price.")
    }
  }

  if (form.type === "infrastructure") {
    if (!form.storageLabel.trim()) problems.push("Storage label is required.")
    if (minor(form.priceUsd) === null) {
      problems.push("Infrastructure needs an explicit price. Use 0 for credit-funded products.")
    }
    if (form.purchaseModel === "credit_funded" && integer(form.creditCharge) === null) {
      problems.push("Credit-funded infrastructure needs an Atai credit charge.")
    }
  }

  return problems
}

function formFromProduct(
  product: CatalogProductView | null,
  initialType: CatalogProductType,
): FormState {
  const source = product?.draftVersion ?? product?.currentVersion
  const credits = source?.credits
  const infrastructure = source?.infrastructure
  return {
    type: product?.type ?? initialType,
    slug: product?.slug ?? "",
    name: source?.name ?? product?.name ?? "",
    description: source?.description ?? product?.description ?? "",
    tagline: source?.tagline ?? product?.tagline ?? "",
    saleMode:
      source?.saleMode === "free" || source?.saleMode === "contact"
        ? source.saleMode
        : "self_serve",
    currency: source?.currency ?? "USD",
    priceUsd: money(source?.priceMinor ?? null),
    annualPriceUsd: money(source?.annualPriceMinor ?? null),
    monthly: source?.billingIntervals.includes("monthly") ?? true,
    annual: source?.billingIntervals.includes("annual") ?? false,
    monthlyGrant: credits?.monthlyGrant?.toString() ?? "",
    oneTimeGrant: credits?.oneTimeGrant?.toString() ?? "",
    annualTotalCredits: credits?.annualTotalCredits?.toString() ?? "",
    annualMonths: credits?.annualMonths?.toString() ?? "",
    annualIssuance: credits?.annualIssuance ?? "monthly",
    bonusCredits: credits?.bonusCredits?.toString() ?? "",
    expiresAfterDays: credits?.expiresAfterDays?.toString() ?? "",
    purchaseModel: infrastructure?.purchaseModel ?? "credit_funded",
    durationDays: infrastructure?.durationDays?.toString() ?? "30",
    renewal: infrastructure?.renewal ?? "manual",
    storageLabel: infrastructure?.storageLabel ?? "",
    storageBytes: infrastructure?.storageBytes?.toString() ?? "",
    totalumCredits: infrastructure?.totalumInfrastructureCredits?.toString() ?? "",
    creditCharge: infrastructure?.creditCharge?.toString() ?? "",
    capabilities:
      source?.capabilities && source.capabilities.length > 0
        ? source.capabilities
        : source?.entitlement?.snapshot
          ? capabilitiesFromEntitlementSet(source.entitlement.snapshot)
          : emptyCapabilitySelections(),
    changeSummary: source?.changeSummary ?? "",
    notes: "",
  }
}

const DRAFT_CONTENT_KEYS: Array<keyof FormState> = [
  "slug",
  "name",
  "description",
  "tagline",
  "priceUsd",
  "annualPriceUsd",
  "monthlyGrant",
  "oneTimeGrant",
  "annualTotalCredits",
  "annualMonths",
  "bonusCredits",
  "expiresAfterDays",
  "storageLabel",
  "storageBytes",
  "totalumCredits",
  "creditCharge",
  "changeSummary",
  "notes",
]

function hasDraftContent(form: FormState): boolean {
  return DRAFT_CONTENT_KEYS.some((key) => {
    const value = form[key]
    return typeof value === "string" && value.trim().length > 0
  })
}

function isCapabilitySelection(value: unknown): value is CapabilitySelection {
  if (!value || typeof value !== "object") return false
  const row = value as Record<string, unknown>
  return (
    typeof row.key === "string" &&
    (typeof row.value === "boolean" ||
      (typeof row.value === "number" && Number.isFinite(row.value)) ||
      (typeof row.value === "string" && row.value.trim().length > 0))
  )
}

/** Restore only fields that still have the shape the current form expects. */
function restoreCatalogForm(value: unknown, fallback: FormState): FormState | null {
  if (!value || typeof value !== "object") return null
  const raw = value as Record<string, unknown>
  if (raw.type !== fallback.type) return null
  const next: Record<string, unknown> = { ...fallback }
  for (const key of Object.keys(fallback) as Array<keyof FormState>) {
    if (key === "capabilities") {
      const capabilities = raw.capabilities
      if (Array.isArray(capabilities)) next.capabilities = capabilities.filter(isCapabilitySelection)
      continue
    }
    const candidate = raw[key]
    if (typeof candidate === typeof fallback[key]) next[key] = candidate
  }
  return next as FormState
}

async function requestJson(url: string, init?: RequestInit) {
  const response = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  })
  const json = (await response.json()) as { ok?: boolean; error?: { message?: string } }
  if (!response.ok || !json.ok) throw new Error(json.error?.message || "The request failed.")
  return json
}

function FormField({
  label,
  hint,
  children,
}: {
  label: string
  hint?: string
  children: React.ReactNode
}) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-medium text-foreground">{label}</span>
      {children}
      {hint ? <span className="block text-[11px] text-muted-foreground">{hint}</span> : null}
    </label>
  )
}

function PlanTermsPreview({ form }: { form: FormState }) {
  if (form.type === "infrastructure") return null

  const monthlyPrice = dollars(form.priceUsd)
  const annualPrice = form.annual ? dollars(form.annualPriceUsd) : null
  const enteredMonths = integer(form.annualMonths)
  const annualMonths = enteredMonths && enteredMonths > 0 ? enteredMonths : 12
  const baseCredits = Math.max(
    0,
    (form.type === "credit_pack"
      ? integer(form.oneTimeGrant)
      : integer(form.monthlyGrant)) ?? 0,
  )
  const annualTotal = form.type === "subscription" && form.annual
    ? integer(form.annualTotalCredits) ?? (baseCredits > 0 ? baseCredits * annualMonths : null)
    : null
  const bonusCredits = Math.max(0, integer(form.bonusCredits) ?? 0)
  const saving = monthlyPrice && annualPrice
    ? annualPlanSaving({ priceUSD: monthlyPrice, annualPriceUSD: annualPrice, annualMonths })
    : null

  if (!saving && baseCredits === 0 && bonusCredits === 0) return null

  return (
    <div className="rounded-xl border border-border bg-muted/30 p-4 text-sm">
      <p className="font-medium">What the customer will see</p>
      {saving ? (
        <p className="mt-1 text-muted-foreground">
          {formatMonthsFree(saving.monthsFree)} · save {formatUSD(saving.savingUSD)} ({saving.savingPct}%)
        </p>
      ) : null}
      {form.type === "credit_pack" && baseCredits > 0 ? (
        <p className="mt-1 text-muted-foreground">
          {baseCredits.toLocaleString()} permanent credits per pack
        </p>
      ) : null}
      {form.type === "subscription" && baseCredits > 0 ? (
        <p className="mt-1 text-muted-foreground">
          {baseCredits.toLocaleString()} credits/month
          {annualTotal !== null ? ` · ${annualTotal.toLocaleString()} across ${annualMonths} months` : ""}
        </p>
      ) : null}
      {form.type === "subscription" && annualTotal !== null ? (
        <p className="mt-1 text-muted-foreground">
          {form.annualIssuance === "upfront"
            ? `${annualTotal.toLocaleString()} credits upfront for the year`
            : `${Math.floor(annualTotal / annualMonths).toLocaleString()} credits/month for ${annualMonths} months`}
          {annualTotal > baseCredits * annualMonths
            ? ` · ${(annualTotal - baseCredits * annualMonths).toLocaleString()} extra annual credits`
            : ""}
        </p>
      ) : null}
      {bonusCredits > 0 ? (
        <p className="mt-1 font-medium text-primary">
          +{bonusCredits.toLocaleString()} bonus credits
          {form.type === "subscription" ? " once with the purchase" : " with each pack"}
        </p>
      ) : null}
    </div>
  )
}

export function CatalogProductForm({
  product,
  initialType = "subscription",
  lockType = false,
  heading,
  cancelLabel = "Cancel",
  onCancel,
  onSaved,
}: {
  product: CatalogProductView | null
  initialType?: CatalogProductType
  lockType?: boolean
  heading?: string
  cancelLabel?: string
  onCancel: () => void
  onSaved: (message: string, productId?: string) => void
}) {
  const [initialDraft] = useState(() => (product ? null : readCatalogNewForm()))
  const [form, setForm] = useState<FormState>(() => {
    const fallback = formFromProduct(product, initialType)
    if (product || !initialDraft) return fallback
    return restoreCatalogForm(initialDraft.value, fallback) ?? fallback
  })
  const [restoredAt, setRestoredAt] = useState<number | null>(initialDraft?.atMs ?? null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const editing = Boolean(product)

  useEffect(() => {
    if (!editing) writeCatalogNewForm(form)
  }, [editing, form])

  function startOver() {
    clearCatalogNewDraft()
    writeCatalogNewType(initialType)
    setForm(formFromProduct(null, initialType))
    setRestoredAt(null)
    setError(null)
  }

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const problems = formProblems(form, editing)
      if (problems.length > 0) {
        setError(problems.join(" "))
        return
      }
      const intervals =
        form.type === "subscription"
          ? [form.monthly ? "monthly" : null, form.annual ? "annual" : null].filter(
              (value): value is "monthly" | "annual" => value !== null,
            )
          : []
      const credits =
        form.type === "infrastructure"
          ? null
          : {
              creditType: form.type === "subscription" ? "subscription" : "permanent",
              monthlyGrant: integer(form.monthlyGrant),
              oneTimeGrant: integer(form.oneTimeGrant),
              annualTotalCredits: integer(form.annualTotalCredits),
              annualMonths: integer(form.annualMonths),
              annualIssuance: form.annual ? form.annualIssuance : null,
              expiresAfterDays: integer(form.expiresAfterDays),
              bonusCredits: integer(form.bonusCredits),
            }
      const body: Record<string, unknown> = {
        name: form.name.trim(),
        description: form.description.trim(),
        tagline: optionalText(form.tagline),
        saleMode: form.saleMode,
        currency: form.currency.trim().toUpperCase(),
        priceMinor: minor(form.priceUsd),
        annualPriceMinor: form.annual ? minor(form.annualPriceUsd) : null,
        billingIntervals: intervals,
        credits,
        capabilities: form.type === "subscription" ? form.capabilities : [],
        changeSummary: form.changeSummary.trim(),
        notes: optionalText(form.notes),
      }
      if (form.type === "infrastructure") {
        body.infrastructure = {
          purchaseModel: form.purchaseModel,
          durationDays: integer(form.durationDays) ?? 30,
          renewal: form.renewal,
          storageLabel: form.storageLabel.trim(),
          storageBytes: integer(form.storageBytes),
          totalumInfrastructureCredits: integer(form.totalumCredits),
          creditCharge: integer(form.creditCharge),
        }
      }
      if (!editing) {
        body.type = form.type
        body.slug = form.slug.trim()
        body.entitlement = null
      }

      if (editing && product) {
        body.expectedUpdatedAt = product.updatedAt
        await requestJson(`/api/admin/billing/catalog/${encodeURIComponent(product.id)}`, {
          method: "PATCH",
          body: JSON.stringify(body),
        })
        onSaved("Draft version saved.", product.id)
      } else {
        const json = (await requestJson("/api/admin/billing/catalog/products", {
          method: "POST",
          body: JSON.stringify(body),
        })) as { data?: { productId?: string } }
        clearCatalogNewDraft()
        onSaved("Product created with an initial draft.", json.data?.productId)
      }
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Could not save the product.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="rounded-2xl border border-border bg-card p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">
            {heading ?? (editing ? "Edit draft version" : "Create product")}
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Saving creates a new immutable draft version. Published versions are never edited in place.
          </p>
        </div>
        <Button type="button" variant="ghost" size="sm" onClick={onCancel} className="gap-1">
          <X className="size-4" /> {cancelLabel}
        </Button>
      </div>

      {error ? (
        <p className="mt-4 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      {!editing && restoredAt && hasDraftContent(form) ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-xs text-muted-foreground">
          <p>Unsaved draft restored from this browser. It stays here until you create the product.</p>
          <Button type="button" variant="ghost" size="sm" onClick={startOver}>
            Start over
          </Button>
        </div>
      ) : null}

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        {!editing ? (
          <>
            {lockType ? (
              <div className="sm:col-span-2 rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                Creating a <strong>{CATALOG_TYPE_LABEL[form.type]}</strong>. Change the type only by
                going back to the product type step.
              </div>
            ) : (
              <FormField label="Product type">
                <select
                  value={form.type}
                  onChange={(event) => {
                    const type = event.target.value as CatalogProductType
                    setForm((current) => ({
                      ...current,
                      type,
                      priceUsd:
                        type === "infrastructure" && !current.priceUsd.trim()
                          ? "0.00"
                          : current.priceUsd,
                    }))
                  }}
                  className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
                >
                  {(["subscription", "credit_pack", "infrastructure"] as const).map((type) => (
                    <option key={type} value={type}>
                      {CATALOG_TYPE_LABEL[type]}
                    </option>
                  ))}
                </select>
              </FormField>
            )}
            <FormField
              label="Slug"
              hint="Lowercase words separated by hyphens. Cannot be reused after archive."
            >
              <Input
                value={form.slug}
                onChange={(event) => set("slug", event.target.value)}
                placeholder="studio-pro"
                pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                title="Lowercase words separated by hyphens, for example studio-pro"
                required
              />
            </FormField>
          </>
        ) : (
          <div className="sm:col-span-2 rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
            Identity is stable: <span className="font-mono">{product?.id}</span> · slug{" "}
            <span className="font-mono">{product?.slug}</span>. Editing creates a new draft version.
          </div>
        )}

        <FormField label="Name">
          <Input value={form.name} onChange={(event) => set("name", event.target.value)} required />
        </FormField>
        <FormField label="Sale mode">
          <select
            value={form.saleMode}
            onChange={(event) => set("saleMode", event.target.value as FormState["saleMode"])}
            className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
          >
            <option value="self_serve">Self-serve</option>
            <option value="free">Free</option>
            <option value="contact">Contact</option>
          </select>
        </FormField>
        <FormField label="Description">
          <Textarea
            value={form.description}
            onChange={(event) => set("description", event.target.value)}
            rows={3}
            required
          />
        </FormField>
        <FormField label="Tagline">
          <Input value={form.tagline} onChange={(event) => set("tagline", event.target.value)} />
        </FormField>

        <FormField label="Currency">
          <Input
            value={form.currency}
            onChange={(event) => set("currency", event.target.value.toUpperCase())}
            maxLength={3}
            required
          />
        </FormField>
        <FormField
          label="Monthly price (USD)"
          hint={
            form.type === "credit_pack"
              ? "Required for a credit pack."
              : form.type === "subscription" && form.saleMode === "self_serve"
                ? "Required for a self-serve subscription."
                : "Use 0 for a free or credit-funded product."
          }
        >
          <Input
            value={form.priceUsd}
            onChange={(event) => set("priceUsd", event.target.value)}
            inputMode="decimal"
            placeholder="125.00"
            required={
              form.type === "credit_pack" ||
              form.type === "infrastructure" ||
              (form.type === "subscription" && form.saleMode === "self_serve")
            }
          />
        </FormField>

        {form.type === "subscription" ? (
          <>
            <div className="space-y-2">
              <span className="text-xs font-medium">Billing intervals</span>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.monthly}
                  onChange={(event) => set("monthly", event.target.checked)}
                />
                Monthly
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.annual}
                  onChange={(event) => set("annual", event.target.checked)}
                />
                Annual
              </label>
            </div>
            <FormField label="Annual price (USD)">
              <Input
                value={form.annualPriceUsd}
                onChange={(event) => set("annualPriceUsd", event.target.value)}
                inputMode="decimal"
                disabled={!form.annual}
                placeholder="1200.00"
                required={form.annual}
              />
            </FormField>
            <FormField label="Monthly credit grant">
              <Input
                value={form.monthlyGrant}
                onChange={(event) => set("monthlyGrant", event.target.value)}
                inputMode="numeric"
                required={form.saleMode !== "contact"}
              />
            </FormField>
            <FormField
              label="Annual total credits"
              hint="Leave blank to deliver the monthly grant × annual months."
            >
              <Input
                value={form.annualTotalCredits}
                onChange={(event) => set("annualTotalCredits", event.target.value)}
                inputMode="numeric"
              />
            </FormField>
            <FormField label="Annual months" hint="Defaults to 12.">
              <Input
                value={form.annualMonths}
                onChange={(event) => set("annualMonths", event.target.value)}
                inputMode="numeric"
              />
            </FormField>
            <FormField label="Annual issuance">
              <select
                value={form.annualIssuance}
                onChange={(event) =>
                  set("annualIssuance", event.target.value as FormState["annualIssuance"])
                }
                className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
                disabled={!form.annual}
              >
                <option value="monthly">Monthly during the year</option>
                <option value="upfront">Upfront for the year</option>
              </select>
            </FormField>
          </>
        ) : null}

        {form.type === "credit_pack" ? (
          <FormField label="One-time credits">
            <Input
              value={form.oneTimeGrant}
              onChange={(event) => set("oneTimeGrant", event.target.value)}
              inputMode="numeric"
              required
            />
          </FormField>
        ) : null}

        {form.type !== "infrastructure" ? (
          <>
            <FormField
              label="Bonus credits"
              hint="One-time credits added to the first purchase. Not renewed."
            >
              <Input
                value={form.bonusCredits}
                onChange={(event) => set("bonusCredits", event.target.value)}
                inputMode="numeric"
              />
            </FormField>
            <FormField label="Credit expiry (days)" hint="Leave blank for subscription-period credits.">
              <Input
                value={form.expiresAfterDays}
                onChange={(event) => set("expiresAfterDays", event.target.value)}
                inputMode="numeric"
              />
            </FormField>
          </>
        ) : null}

        <PlanTermsPreview form={form} />

        {form.type === "infrastructure" ? (
          <>
            <FormField label="Purchase model">
              <select
                value={form.purchaseModel}
                onChange={(event) =>
                  set("purchaseModel", event.target.value as FormState["purchaseModel"])
                }
                className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
              >
                <option value="credit_funded">Credit-funded</option>
                <option value="direct_purchase">Direct purchase</option>
              </select>
            </FormField>
            <FormField label="Duration (days)">
              <Input
                value={form.durationDays}
                onChange={(event) => set("durationDays", event.target.value)}
                inputMode="numeric"
              />
            </FormField>
            <FormField label="Renewal">
              <select
                value={form.renewal}
                onChange={(event) => set("renewal", event.target.value as FormState["renewal"])}
                className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
              >
                <option value="manual">Manual</option>
                <option value="auto">Automatic</option>
                <option value="none">None</option>
              </select>
            </FormField>
            <FormField label="Storage label">
              <Input
                value={form.storageLabel}
                onChange={(event) => set("storageLabel", event.target.value)}
                required
              />
            </FormField>
            <FormField label="Storage bytes">
              <Input
                value={form.storageBytes}
                onChange={(event) => set("storageBytes", event.target.value)}
                inputMode="numeric"
              />
            </FormField>
            <FormField label="Totalum infrastructure credits">
              <Input
                value={form.totalumCredits}
                onChange={(event) => set("totalumCredits", event.target.value)}
                inputMode="numeric"
              />
            </FormField>
            <FormField label="Atai credit charge">
              <Input
                value={form.creditCharge}
                onChange={(event) => set("creditCharge", event.target.value)}
                inputMode="numeric"
                required={form.purchaseModel === "credit_funded"}
              />
            </FormField>
          </>
        ) : null}

        {form.type === "subscription" ? (
          <div className="sm:col-span-2">
            <CapabilityEditor
              planId={product?.id}
              value={form.capabilities}
              onChange={(capabilities) => set("capabilities", capabilities)}
            />
          </div>
        ) : null}

        <FormField label="Change summary" hint="Required. Explains this version to the next admin.">
          <Input
            value={form.changeSummary}
            onChange={(event) => set("changeSummary", event.target.value)}
            required
          />
        </FormField>
        <FormField label="Notes">
          <Input value={form.notes} onChange={(event) => set("notes", event.target.value)} />
        </FormField>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-border pt-4">
        <Button type="submit" disabled={busy} className="gap-1.5">
          {busy ? <RefreshCw className="size-4 animate-spin" /> : <Check className="size-4" />}
          {editing ? "Save draft version" : "Create product"}
        </Button>
        <p className="text-xs text-muted-foreground">
          Dodo product ids, prices and existing subscriptions are not changed by this form.
        </p>
        {!editing ? (
          <p className="text-xs text-muted-foreground">
            Progress is saved in this browser until the product is created.
          </p>
        ) : null}
      </div>
    </form>
  )
}
