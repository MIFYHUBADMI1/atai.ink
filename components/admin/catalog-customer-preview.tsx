import Link from "next/link"
import { Eye, ExternalLink } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { buttonVariants } from "@/components/ui/button"
import type { CustomerCatalogSnapshot } from "@/lib/billing/catalog/customer-catalog"

function money(value: number | null): string {
  if (value === null) return "Custom"
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value)
}

function credits(value: number): string {
  return `${value.toLocaleString()} credits`
}

/**
 * The customer view, rendered from the same snapshot pricing, billing,
 * onboarding and checkout read. It is the answer to "what did my catalog
 * change actually publish?" without leaving the admin page.
 */
export function CatalogCustomerPreview({ snapshot }: { snapshot: CustomerCatalogSnapshot }) {
  const sellablePlans = snapshot.plans.filter((plan) => plan.sellable !== false)
  const withdrawnPlans = snapshot.plans.filter((plan) => plan.sellable === false)

  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
            <Eye className="size-3.5" /> What customers see
          </p>
          <h2 className="mt-2 text-lg font-semibold">Live customer catalog</h2>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            This is the exact snapshot the pricing page, billing settings, onboarding and checkout
            read. Withdrawn plans stay visible to their subscribers but cannot be bought.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">
            {snapshot.source === "db" ? "Database catalog" : "Code catalog"}
          </Badge>
          {snapshot.publicationVersion ? (
            <Badge variant="secondary">Publication {snapshot.publicationVersion}</Badge>
          ) : null}
          <Link href="/pricing" className={buttonVariants({ variant: "outline", size: "sm" })}>
            Open pricing <ExternalLink className="ml-1 size-3.5" />
          </Link>
        </div>
      </div>

      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        <div className="rounded-xl border border-border">
          <div className="flex items-center justify-between border-b border-border px-4 py-2">
            <p className="text-xs font-medium">Plans</p>
            <p className="text-[11px] text-muted-foreground">
              {sellablePlans.length} for sale
              {withdrawnPlans.length > 0 ? ` · ${withdrawnPlans.length} withdrawn` : ""}
            </p>
          </div>
          <ul className="divide-y divide-border">
            {snapshot.plans.length === 0 ? (
              <li className="px-4 py-3 text-sm text-muted-foreground">No plans are visible.</li>
            ) : (
              snapshot.plans.map((plan) => (
                <li key={plan.id} className="flex items-start justify-between gap-3 px-4 py-3">
                  <div>
                    <p className="text-sm font-medium">{plan.name}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {plan.custom ? "Custom pricing" : `${money(plan.priceUSD)}/mo`} ·{" "}
                      {credits(plan.mirrorCredits)}
                    </p>
                  </div>
                  <Badge variant={plan.sellable === false ? "secondary" : "outline"}>
                    {plan.sellable === false ? "Not sellable" : "For sale"}
                  </Badge>
                </li>
              ))
            )}
          </ul>
        </div>

        <div className="space-y-3">
          <div className="rounded-xl border border-border">
            <div className="border-b border-border px-4 py-2">
              <p className="text-xs font-medium">Credit packs</p>
            </div>
            <ul className="divide-y divide-border">
              {snapshot.packs.length === 0 ? (
                <li className="px-4 py-3 text-sm text-muted-foreground">No packs are visible.</li>
              ) : (
                snapshot.packs.map((pack) => (
                  <li key={pack.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                    <p className="text-sm">{pack.label}</p>
                    <p className="font-mono text-xs text-muted-foreground">
                      {credits(pack.credits)} · {money(pack.priceUSD)}
                    </p>
                  </li>
                ))
              )}
            </ul>
          </div>

          <div className="rounded-xl border border-border">
            <div className="border-b border-border px-4 py-2">
              <p className="text-xs font-medium">Infrastructure</p>
            </div>
            <ul className="divide-y divide-border">
              {snapshot.infrastructure.length === 0 ? (
                <li className="px-4 py-3 text-sm text-muted-foreground">
                  No infrastructure products are visible.
                </li>
              ) : (
                snapshot.infrastructure.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                    <div>
                      <p className="text-sm">{item.name}</p>
                      <p className="text-[11px] text-muted-foreground">{item.storageLabel}</p>
                    </div>
                    <p className="font-mono text-xs text-muted-foreground">
                      {item.creditCharge === null
                        ? "Custom"
                        : `${item.creditCharge.toLocaleString()} credits`}
                    </p>
                  </li>
                ))
              )}
            </ul>
          </div>
        </div>
      </div>

      <p className="mt-3 text-[11px] text-muted-foreground">
        Snapshot generated {new Date(snapshot.resolvedAt).toLocaleString()}. Revision{" "}
        {snapshot.revision}.
      </p>
    </section>
  )
}
