export function CatalogSourceNotice({ source }: { source?: "db" | "code" }) {
  if (source !== "code") return null

  return (
    <p
      role="status"
      className="rounded-lg border border-amber-500/30 bg-amber-500/[0.06] px-3 py-2 text-xs leading-relaxed text-amber-700 dark:text-amber-400"
    >
      Showing Atai&rsquo;s built-in plan catalog because the published database catalog could not be read.
      Prices may be out of date until the catalog is available again.
    </p>
  )
}
