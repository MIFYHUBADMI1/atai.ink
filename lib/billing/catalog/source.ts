/**
 * Catalog authority. The database catalog is authoritative by default: an
 * empty database is seeded from the code catalog on first read, then every
 * customer, checkout and runtime read follows the active publication.
 *
 * `CATALOG_AUTHORITY=code` is the explicit, reversible opt-out. The legacy
 * `CATALOG_SOURCE` and `CATALOG_DB_PUBLIC_READS` variables are still read when
 * `CATALOG_AUTHORITY` is absent, but the separate public-read gate is folded
 * into authority: either one selecting the database makes it authoritative,
 * and either one selecting code keeps the code catalog.
 */

export type CatalogSource = "code" | "db"

export const CATALOG_AUTHORITY_ENV = "CATALOG_AUTHORITY"
export const CATALOG_SOURCE_ENV = "CATALOG_SOURCE"
export const CATALOG_DB_PUBLIC_READS_ENV = "CATALOG_DB_PUBLIC_READS"

export function getCatalogSource(env: NodeJS.ProcessEnv = process.env): CatalogSource {
  const authority = env[CATALOG_AUTHORITY_ENV]?.trim().toLowerCase()
  if (authority === "db") return "db"
  if (authority === "code") return "code"
  // An unrecognised value keeps the database authoritative (the default).
  // A typo must not silently re-enable the code catalog and its withdrawn
  // products; `code` is the only explicit opt-out.
  if (authority) return "db"

  // Legacy aliases. `CATALOG_DB_PUBLIC_READS=off` was the old emergency brake,
  // so it still selects the code catalog when no authority is set.
  if (env[CATALOG_SOURCE_ENV] === "code") return "code"
  if (env[CATALOG_DB_PUBLIC_READS_ENV] === "off") return "code"
  if (env[CATALOG_SOURCE_ENV] === "db") return "db"
  if (env[CATALOG_DB_PUBLIC_READS_ENV] === "enabled") return "db"

  return "db"
}

export function isCatalogDbEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return getCatalogSource(env) === "db"
}

/**
 * Customer traffic follows the authority. There is no second rollout gate: if
 * the database is authoritative, it is authoritative for customers too.
 */
export function isCatalogDbPublicReadEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return getCatalogSource(env) === "db"
}
