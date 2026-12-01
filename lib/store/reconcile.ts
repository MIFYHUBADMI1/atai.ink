/**
 * Identity-preserving merges for client-side data.
 *
 * A poll returns freshly parsed objects every time, even when nothing changed.
 * Writing those straight into the store re-renders every subscriber and redoes
 * the workspace's whole tree for data that is identical. These helpers keep the
 * previous reference whenever a value (or a row inside an array) has not
 * changed, so an unchanged refresh costs no render at all.
 */

import type { BuilderDashboard } from "@/lib/connected-business/builders/service"

/** Deep equality for the JSON-shaped data this store holds. */
export function sameValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false
  // Dates have no enumerable keys, so without this two different instants would
  // compare equal.
  if (a instanceof Date || b instanceof Date) {
    return a instanceof Date && b instanceof Date && a.getTime() === b.getTime()
  }

  const aIsArray = Array.isArray(a)
  if (aIsArray !== Array.isArray(b)) return false

  if (aIsArray) {
    const left = a as unknown[]
    const right = b as unknown[]
    if (left.length !== right.length) return false
    for (let i = 0; i < left.length; i += 1) {
      if (!sameValue(left[i], right[i])) return false
    }
    return true
  }

  const left = a as Record<string, unknown>
  const right = b as Record<string, unknown>
  const keys = Object.keys(left)
  if (keys.length !== Object.keys(right).length) return false
  for (const key of keys) {
    if (!Object.prototype.hasOwnProperty.call(right, key)) return false
    if (!sameValue(left[key], right[key])) return false
  }
  return true
}

/**
 * Reuse the previous array — and every unchanged row inside it — when the new
 * array holds the same rows in the same order. A changed row gets the new
 * object, the others keep their identity, so memoised rows re-render one at a
 * time instead of the whole list.
 */
export function reuseRows<T>(previous: T[], next: T[], key: (row: T) => string | number): T[] {
  if (next.length === 0) return previous.length === 0 ? previous : next

  // Duplicate identities would make a row-to-row match ambiguous, so reuse
  // nothing rather than pair the wrong objects.
  const byKey = new Map<string | number, T>()
  for (const row of previous) {
    const rowKey = key(row)
    if (byKey.has(rowKey)) return next
    byKey.set(rowKey, row)
  }
  const seen = new Set<string | number>()
  for (const row of next) {
    const rowKey = key(row)
    if (seen.has(rowKey)) return next
    seen.add(rowKey)
  }

  let identical = previous.length === next.length
  const merged: T[] = new Array(next.length)
  for (let i = 0; i < next.length; i += 1) {
    const incoming = next[i]
    const existing = byKey.get(key(incoming))
    const row = existing !== undefined && sameValue(existing, incoming) ? existing : incoming
    merged[i] = row
    if (identical && row !== previous[i]) identical = false
  }
  return identical ? previous : merged
}

/**
 * Reconcile the builder dashboard: tasks, connections and priorities keep their
 * identity per row, and the dashboard itself keeps its identity when every
 * field is unchanged (including the raw prompt text).
 */
export function reuseBuilder(previous: BuilderDashboard | null, next: BuilderDashboard | null): BuilderDashboard | null {
  if (!previous || !next) return next
  const merged: BuilderDashboard = {
    ...next,
    connections: reuseRows(previous.connections, next.connections, (connection) => connection.id),
    priorities: reuseRows(previous.priorities, next.priorities, (priority) => priority.index),
    tasks: reuseRows(previous.tasks, next.tasks, (task) => task.id),
  }
  return sameValue(previous, merged) ? previous : merged
}
