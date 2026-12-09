"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Package, Repeat2, Server } from "lucide-react"
import { CatalogProductForm, CATALOG_TYPE_LABEL } from "@/components/admin/catalog-product-form"
import { Button } from "@/components/ui/button"
import {
  clearCatalogNewDraft,
  readCatalogNewType,
  writeCatalogNewType,
} from "@/lib/billing/catalog/form-draft"
import type { CatalogProductType } from "@/lib/billing/catalog/types"

const TYPE_CARDS: Array<{
  type: CatalogProductType
  title: string
  description: string
  icon: typeof Repeat2
}> = [
  {
    type: "subscription",
    title: "Subscription plan",
    description:
      "Recurring monthly or annual billing with a monthly credit grant. Use this for Starter, Growth, Scale or any plan customers keep.",
    icon: Repeat2,
  },
  {
    type: "credit_pack",
    title: "Permanent credit pack",
    description:
      "A one-time purchase that grants permanent credits. No recurring billing and no subscription record.",
    icon: Package,
  },
  {
    type: "infrastructure",
    title: "Infrastructure product",
    description:
      "A fixed-duration, credit-funded entitlement for storage, database or hosting capacity.",
    icon: Server,
  },
]

export function CatalogNewProduct() {
  const router = useRouter()
  const [type, setType] = useState<CatalogProductType | null>(null)

  useEffect(() => {
    setType(readCatalogNewType())
  }, [])

  function chooseType(next: CatalogProductType) {
    writeCatalogNewType(next)
    setType(next)
  }

  function changeType() {
    clearCatalogNewDraft()
    setType(null)
  }

  if (!type) {
    return (
      <section className="mt-6 rounded-2xl border border-border bg-card p-5">
        <h2 className="text-lg font-semibold">What are you creating?</h2>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Pick a product type first. The next step creates the stable identity and its initial draft
          version; publishing and activation stay separate.
        </p>
        <div className="mt-5 grid gap-3 md:grid-cols-3">
          {TYPE_CARDS.map((card) => {
            const Icon = card.icon
            return (
              <button
                key={card.type}
                type="button"
                onClick={() => chooseType(card.type)}
                className="rounded-xl border border-border bg-background p-4 text-left transition hover:border-primary/60 hover:bg-muted/40"
              >
                <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Icon className="size-4" />
                </span>
                <span className="mt-3 block text-sm font-semibold">{card.title}</span>
                <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                  {card.description}
                </span>
              </button>
            )
          })}
        </div>
      </section>
    )
  }

  return (
    <section className="mt-6">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          Creating a <strong className="text-foreground">{CATALOG_TYPE_LABEL[type]}</strong>.
        </p>
        <Button type="button" variant="outline" size="sm" onClick={changeType}>
          Change type
        </Button>
      </div>
      <CatalogProductForm
        key={type}
        product={null}
        initialType={type}
        lockType
        heading={`New ${CATALOG_TYPE_LABEL[type].toLowerCase()}`}
        cancelLabel="Back"
        onCancel={() => setType(null)}
        onSaved={(_message, productId) => {
          clearCatalogNewDraft()
          router.push(
            productId
              ? `/admin/billing/catalog?created=${encodeURIComponent(productId)}`
              : "/admin/billing/catalog",
          )
          router.refresh()
        }}
      />
    </section>
  )
}
