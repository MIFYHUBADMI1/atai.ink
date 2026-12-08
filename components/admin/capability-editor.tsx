"use client"

import { useMemo } from "react"
import { AlertTriangle, Check, Info, Lock } from "lucide-react"
import { CAPABILITY_DEFINITIONS } from "@/lib/billing/capabilities/registry"
import {
  CAPABILITY_GROUP_ORDER,
  type CapabilityDefinition,
  type CapabilityGroup,
  type CapabilitySelection,
  type CapabilityValue,
} from "@/lib/billing/capabilities/types"
import {
  capabilityIncluded,
  compileCapabilities,
  emptyCapabilitySelections,
  validateCapabilitySelections,
} from "@/lib/billing/capabilities/compile"

function valueFor(
  definition: CapabilityDefinition,
  values: ReadonlyMap<string, CapabilityValue>,
  defaults: ReadonlyMap<string, CapabilityValue>,
): CapabilityValue {
  return values.get(definition.key) ?? defaults.get(definition.key) ?? false
}

function withValue(
  selections: readonly CapabilitySelection[],
  key: string,
  value: CapabilityValue,
): CapabilitySelection[] {
  const next = selections.map((selection) => ({ ...selection }))
  const index = next.findIndex((selection) => selection.key === key)
  if (index >= 0) next[index] = { key, value }
  else next.push({ key, value })
  return next
}

function Badge({ children, tone }: { children: React.ReactNode; tone: "muted" | "warning" | "success" }) {
  const classes =
    tone === "warning"
      ? "bg-amber-500/10 text-amber-700 dark:text-amber-400"
      : tone === "success"
        ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
        : "bg-muted text-muted-foreground"
  return (
    <span className={`rounded-full px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider ${classes}`}>
      {children}
    </span>
  )
}

function Control({
  definition,
  value,
  onChange,
}: {
  definition: CapabilityDefinition
  value: CapabilityValue
  onChange: (value: CapabilityValue) => void
}) {
  if (definition.kind === "baseline" || definition.kind === "role") {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
        <Lock className="size-3.5" /> Always included
      </span>
    )
  }

  if (definition.kind === "toggle" || definition.kind === "addon") {
    return (
      <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={value === true}
          onChange={(event) => onChange(event.target.checked)}
          className="size-4 rounded border-input"
        />
        {definition.kind === "addon" ? "Offer with plan" : "Included"}
      </label>
    )
  }

  if (definition.kind === "limit") {
    const unlimited = value === "unlimited"
    return (
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="number"
          min={definition.ui?.min ?? 0}
          max={definition.ui?.max}
          value={unlimited ? "" : Number(value)}
          disabled={unlimited}
          onChange={(event) => onChange(Math.max(0, Math.round(Number(event.target.value) || 0)))}
          className="h-8 w-24 rounded-lg border border-input bg-transparent px-2.5 text-sm disabled:opacity-50"
        />
        {definition.ui?.unlimited ? (
          <label className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={unlimited}
              onChange={(event) => onChange(event.target.checked ? "unlimited" : 0)}
              className="size-3.5 rounded border-input"
            />
            Unlimited
          </label>
        ) : null}
        <span className="text-xs text-muted-foreground">{definition.ui?.unit}</span>
      </div>
    )
  }

  if (definition.kind === "tier") {
    return (
      <select
        value={String(value)}
        onChange={(event) => onChange(event.target.value)}
        className="h-8 w-full max-w-48 rounded-lg border border-input bg-transparent px-2.5 text-sm"
      >
        {(definition.ui?.options ?? []).map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    )
  }

  return (
    <div className="flex items-center gap-2">
      <input
        type="number"
        min={definition.ui?.min ?? 0}
        max={definition.ui?.max}
        value={Number(value)}
        onChange={(event) => onChange(Math.max(0, Math.round(Number(event.target.value) || 0)))}
        className="h-8 w-36 rounded-lg border border-input bg-transparent px-2.5 text-sm"
      />
      <span className="text-xs text-muted-foreground">{definition.ui?.unit}</span>
    </div>
  )
}

export function CapabilityEditor({
  planId,
  value,
  onChange,
}: {
  planId?: string
  value: readonly CapabilitySelection[]
  onChange: (next: CapabilitySelection[]) => void
}) {
  const defaults = useMemo(
    () => new Map(emptyCapabilitySelections().map((selection) => [selection.key, selection.value])),
    [],
  )
  const values = useMemo(() => new Map(value.map((selection) => [selection.key, selection.value])), [value])
  const validation = useMemo(() => validateCapabilitySelections(value), [value])
  const compiled = useMemo(
    () => compileCapabilities({ planId: planId || "catalog_plan", selections: value }),
    [planId, value],
  )

  const grouped = useMemo(() => {
    const groups = new Map<CapabilityGroup, CapabilityDefinition[]>()
    for (const definition of CAPABILITY_DEFINITIONS) {
      const list = groups.get(definition.group) ?? []
      list.push(definition)
      groups.set(definition.group, list)
    }
    return groups
  }, [])

  const selectedCount = value.filter((selection) => capabilityIncluded(selection.value)).length

  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold">Capabilities and benefits</h3>
          <p className="mt-1 max-w-2xl text-xs leading-5 text-muted-foreground">
            Select what this plan grants. The server compiles these selections into the plan&apos;s
            entitlement snapshot. Baseline items are always included and cannot be removed.
          </p>
        </div>
        <Badge tone="success">{selectedCount} selected</Badge>
      </div>

      {validation.errors.length > 0 ? (
        <div className="mt-4 rounded-xl border border-destructive/30 bg-destructive/5 p-3">
          {validation.errors.map((error) => (
            <p key={`${error.key}-${error.message}`} className="flex items-start gap-2 text-xs text-destructive">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" /> {error.message}
            </p>
          ))}
        </div>
      ) : null}

      <div className="mt-5 space-y-6">
        {CAPABILITY_GROUP_ORDER.map((group) => {
          const definitions = grouped.get(group)
          if (!definitions?.length) return null
          return (
            <div key={group}>
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">{group}</p>
              <div className="mt-2 divide-y divide-border rounded-xl border border-border">
                {definitions.map((definition) => {
                  const current = valueFor(definition, values, defaults)
                  return (
                    <div key={definition.key} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-medium">{definition.label}</span>
                          {definition.availability === "not_launched" ? <Badge tone="warning">Not launched</Badge> : null}
                          {definition.copyOnly ? <Badge tone="warning">Needs wiring</Badge> : null}
                          {definition.kind === "baseline" || definition.kind === "role" ? (
                            <Badge tone="muted">Baseline</Badge>
                          ) : null}
                        </div>
                        <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{definition.description}</p>
                      </div>
                      <div className="shrink-0 sm:pl-4">
                        <Control
                          definition={definition}
                          value={current}
                          onChange={(nextValue) => onChange(withValue(value, definition.key, nextValue))}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>

      <div className="mt-5 rounded-xl border border-primary/25 bg-primary/5 p-4">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
          <Check className="size-3.5 text-primary" /> This plan grants
        </p>
        {compiled.customerFeatures.length > 0 ? (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {compiled.customerFeatures.map((feature) => (
              <span key={feature} className="rounded-full bg-background px-2.5 py-1 text-xs text-foreground">
                {feature}
              </span>
            ))}
          </div>
        ) : (
          <p className="mt-1 text-xs text-muted-foreground">No paid capability is selected yet.</p>
        )}
      </div>

      {compiled.warnings.length > 0 || validation.warnings.length > 0 ? (
        <div className="mt-3 space-y-1.5">
          {[...validation.warnings, ...compiled.warnings]
            .filter((warning, index, all) => all.findIndex((candidate) => candidate.message === warning.message) === index)
            .map((warning) => (
              <p key={`${warning.key}-${warning.message}`} className="flex items-start gap-2 text-xs text-amber-700 dark:text-amber-400">
                <Info className="mt-0.5 size-3.5 shrink-0" /> {warning.message}
              </p>
            ))}
        </div>
      ) : null}
    </section>
  )
}
