"use client"

import { useState, type ReactNode } from "react"
import useSWR from "swr"
import { Bot, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { deleteJson, jsonFetcher, patchJson, postJson, type ApiError } from "@/lib/client/api"
import type { CofounderModelTier } from "@/lib/cofounder/models"

interface TiersResponse {
  tiers: CofounderModelTier[]
}

interface TierForm {
  name: string
  strength: string
  modelId: string
  creditsPerMessage: string
}

const EMPTY_FORM: TierForm = { name: "", strength: "", modelId: "", creditsPerMessage: "0" }

const FIELD_CLASS =
  "h-9 w-full min-w-0 rounded-lg border border-input bg-transparent px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"

function costLabel(tier: CofounderModelTier): string {
  return tier.creditsPerMessage === 0 ? "Free" : `${tier.creditsPerMessage} credits / message`
}

/** Whole-number credit cost, or null when the field isn't a valid 0–10,000
 * value. Rounding matches the server, so a "2.5" never becomes a 422. */
function parseCredits(raw: string): number | null {
  const n = Number(raw.trim())
  if (!Number.isFinite(n)) return null
  const rounded = Math.round(n)
  return rounded >= 0 && rounded <= 10000 ? rounded : null
}

/** Returns the first problem to show the admin, or null when the form can be
 * sent. Keeps obvious mistakes out of the request instead of surfacing a
 * server 422. */
function validateForm(f: TierForm): string | null {
  if (!f.name.trim()) return "Enter an engine name."
  if (f.name.trim().length > 60) return "Engine name must be 60 characters or fewer."
  if (!f.strength.trim()) return "Describe what this engine is good at."
  if (f.strength.trim().length > 300) return "Strength must be 300 characters or fewer."
  if (!f.modelId.trim()) return "Enter the OpenRouter model id."
  if (parseCredits(f.creditsPerMessage) === null) return "Credits must be a whole number between 0 and 10,000."
  return null
}

function Field({
  label,
  children,
  className,
}: {
  label: string
  children: ReactNode
  className?: string
}) {
  return (
    <label className={`flex min-w-0 flex-col gap-1.5 ${className ?? ""}`}>
      <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">{label}</span>
      {children}
    </label>
  )
}

export default function AdminCofounderModelsPage() {
  const { data, error, isLoading, mutate } = useSWR<TiersResponse>("/api/admin/cofounder-models", jsonFetcher)
  const [form, setForm] = useState<TierForm>(EMPTY_FORM)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editForm, setEditForm] = useState<TierForm>(EMPTY_FORM)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)

  const tiers = data?.tiers ?? []

  async function create() {
    setErr(null)
    setNotice(null)
    const problem = validateForm(form)
    if (problem) {
      setErr(problem)
      return
    }
    setBusy(true)
    try {
      const res = await postJson<{ tier: CofounderModelTier; notified: { sent: number; failed: number } }>(
        "/api/admin/cofounder-models",
        {
          name: form.name.trim(),
          strength: form.strength.trim(),
          modelId: form.modelId.trim(),
          creditsPerMessage: parseCredits(form.creditsPerMessage) ?? 0,
        },
      )
      setForm(EMPTY_FORM)
      setNotice(
        `"${res.tier.name}" is live. Founders were emailed (${res.notified.sent} sent${res.notified.failed ? `, ${res.notified.failed} failed` : ""}).`,
      )
      await mutate()
    } catch (e) {
      setErr((e as ApiError).message || "Couldn't add that engine.")
    } finally {
      setBusy(false)
    }
  }

  function startEdit(tier: CofounderModelTier) {
    setEditingId(tier.id)
    setEditForm({
      name: tier.name,
      strength: tier.strength,
      modelId: tier.modelId,
      creditsPerMessage: String(tier.creditsPerMessage),
    })
    setErr(null)
    setNotice(null)
  }

  async function saveEdit(id: string) {
    setErr(null)
    setNotice(null)
    const problem = validateForm(editForm)
    if (problem) {
      setErr(problem)
      return
    }
    setBusy(true)
    try {
      const res = await patchJson<{ changed: boolean; notified: { sent: number; failed: number } | null }>(
        `/api/admin/cofounder-models/${id}`,
        {
          name: editForm.name.trim(),
          strength: editForm.strength.trim(),
          modelId: editForm.modelId.trim(),
          creditsPerMessage: parseCredits(editForm.creditsPerMessage) ?? 0,
        },
      )
      setEditingId(null)
      setNotice(
        res.changed
          ? `Saved — founders were emailed about the change (${res.notified?.sent ?? 0} sent).`
          : "Saved. No founder-visible fields changed, so no email went out.",
      )
      await mutate()
    } catch (e) {
      setErr((e as ApiError).message || "Couldn't save that engine.")
    } finally {
      setBusy(false)
    }
  }

  async function remove(id: string) {
    if (!window.confirm("Delete this engine? Founders using it fall back to the default.")) return
    setBusy(true)
    setErr(null)
    try {
      await deleteJson(`/api/admin/cofounder-models/${id}`)
      setNotice("Engine deleted.")
      await mutate()
    } catch (e) {
      setErr((e as ApiError).message || "Couldn't delete that engine.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Product</p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight">Co-founder engines</h2>
          <p className="mt-1 max-w-xl text-sm text-muted-foreground">
            The named modes founders pick in Settings → AI co-founder. Rename them, change the model behind them,
            or adjust the credit cost — founders get an email whenever an engine is added or visibly changed. The
            cost is charged per co-founder message and added to the price of a founder&apos;s first read of a business,
            so it is the whole per-turn cost of that engine, not a markup.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void mutate()} className="gap-1.5 self-start">
          <RefreshCw className="size-3.5" />
          Refresh
        </Button>
      </header>

      {notice ? (
        <p className="mt-4 break-words rounded-lg border border-primary/30 bg-primary/5 px-4 py-3 text-sm text-foreground">
          {notice}
        </p>
      ) : null}
      {err ? (
        <p className="mt-4 break-words rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {err}
        </p>
      ) : null}

      {isLoading && !data ? (
        <p className="mt-6 rounded-2xl border border-border bg-card px-4 py-8 text-center text-sm text-muted-foreground">
          Loading engines…
        </p>
      ) : error ? (
        <p className="mt-6 rounded-2xl border border-border bg-card px-4 py-8 text-center text-sm text-destructive">
          Couldn&apos;t load the catalog.
        </p>
      ) : tiers.length === 0 ? (
        <p className="mt-6 rounded-2xl border border-border bg-card px-4 py-8 text-center text-sm text-muted-foreground">
          No engines yet — add the first one below.
        </p>
      ) : (
        <ul className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {tiers.map((tier) =>
            editingId === tier.id ? (
              <li key={tier.id} className="rounded-2xl border border-border bg-muted/30 p-4 sm:col-span-2">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field label="Engine name">
                    <input
                      value={editForm.name}
                      onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                      className={FIELD_CLASS}
                      placeholder="Engine name"
                    />
                  </Field>
                  <Field label="Credits per message">
                    <input
                      value={editForm.creditsPerMessage}
                      onChange={(e) => setEditForm({ ...editForm, creditsPerMessage: e.target.value })}
                      className={`${FIELD_CLASS} font-mono`}
                      inputMode="numeric"
                      placeholder="0 = free"
                    />
                  </Field>
                  <Field label="Strength (shown to founders)" className="sm:col-span-2">
                    <input
                      value={editForm.strength}
                      onChange={(e) => setEditForm({ ...editForm, strength: e.target.value })}
                      className={FIELD_CLASS}
                      placeholder="What it's good at"
                    />
                  </Field>
                  <Field label="Model id" className="sm:col-span-2">
                    <input
                      value={editForm.modelId}
                      onChange={(e) => setEditForm({ ...editForm, modelId: e.target.value })}
                      className={`${FIELD_CLASS} break-all font-mono text-xs`}
                      placeholder="provider/model-id"
                      spellCheck={false}
                    />
                  </Field>
                </div>
                <div className="mt-4 flex flex-wrap justify-end gap-2">
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => setEditingId(null)}>
                    Cancel
                  </Button>
                  <Button size="sm" disabled={busy} onClick={() => void saveEdit(tier.id)}>
                    Save changes
                  </Button>
                </div>
              </li>
            ) : (
              <li
                key={tier.id}
                className="flex flex-col rounded-2xl border border-border bg-card p-4 transition-colors hover:border-border/80"
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="min-w-0 break-words font-medium">{tier.name}</p>
                  <span className="shrink-0 rounded-full border border-border bg-muted/40 px-2.5 py-0.5 text-xs text-muted-foreground">
                    {costLabel(tier)}
                  </span>
                </div>
                <p className="mt-2 text-sm text-muted-foreground">{tier.strength}</p>
                <p className="mt-3 min-w-0 break-all rounded-md bg-muted/40 px-2 py-1 font-mono text-xs text-muted-foreground">
                  {tier.modelId}
                </p>
                <div className="mt-auto flex flex-wrap justify-end gap-2 pt-4">
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => startEdit(tier)} className="gap-1">
                    <Pencil className="size-3.5" />
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy || tiers.length <= 1}
                    onClick={() => void remove(tier.id)}
                    className="gap-1"
                  >
                    <Trash2 className="size-3.5" />
                    Delete
                  </Button>
                </div>
              </li>
            ),
          )}
        </ul>
      )}

      <section className="mt-6 rounded-2xl border border-border bg-card p-4 sm:p-5">
        <p className="flex items-center gap-2 text-sm font-medium">
          <Bot className="size-4 shrink-0 text-muted-foreground" />
          Add an engine
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Founders see the name and strength — the model id powers it behind the scenes. Setting credits to 0 makes
          it free; anything above charges that many credits per co-founder message, and the same amount is added to
          the price of a founder&apos;s first read of a business.
        </p>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Engine name">
            <input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Engine name (e.g. Nova)"
              className={FIELD_CLASS}
            />
          </Field>
          <Field label="Model id">
            <input
              value={form.modelId}
              onChange={(e) => setForm({ ...form, modelId: e.target.value })}
              placeholder="openai/gpt-5.2"
              className={`${FIELD_CLASS} break-all font-mono text-xs`}
              spellCheck={false}
            />
          </Field>
          <Field label="Strength (shown to founders)" className="sm:col-span-2">
            <input
              value={form.strength}
              onChange={(e) => setForm({ ...form, strength: e.target.value })}
              placeholder="Strength description shown to founders"
              className={FIELD_CLASS}
            />
          </Field>
          <Field label="Credits per message">
            <input
              value={form.creditsPerMessage}
              onChange={(e) => setForm({ ...form, creditsPerMessage: e.target.value })}
              placeholder="0 = free"
              inputMode="numeric"
              className={`${FIELD_CLASS} font-mono`}
            />
          </Field>
          <Button onClick={() => void create()} disabled={busy} className="h-9 gap-1.5 self-end">
            <Plus className="size-4" />
            Add engine &amp; notify founders
          </Button>
        </div>
      </section>
    </div>
  )
}
