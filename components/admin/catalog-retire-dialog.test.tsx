import { describe, expect, it, vi } from "vitest"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"

const swrState = vi.hoisted(() => ({
  current: {} as { data?: unknown; error?: unknown; isLoading: boolean },
}))

vi.mock("swr", () => ({ default: () => swrState.current }))

vi.mock("@/components/ui/dialog", () => {
  const Wrap = ({ children }: { children?: React.ReactNode }) => <>{children}</>
  return {
    Dialog: Wrap,
    DialogContent: Wrap,
    DialogHeader: Wrap,
    DialogDescription: Wrap,
    DialogTitle: Wrap,
    DialogFooter: Wrap,
  }
})

import { CatalogRetireDialog } from "./catalog-retire-dialog"

const product = {
  id: "prod_subscription_testing",
  name: "Testing",
  type: "subscription",
  updatedAt: 1,
} as never

const preview = {
  productId: "prod_subscription_testing",
  name: "Testing",
  type: "subscription",
  status: "published",
  source: "db" as const,
  publication: { version: "CATALOG_V2", status: "seeded" },
  customerEffect: "stays_visible_unsellable" as const,
  removed: { plans: [], packs: [], infrastructure: [] },
  unsellable: ["Testing"],
  notes: ["Existing subscribers keep this plan and its purchased terms."],
}

function render() {
  return renderToStaticMarkup(
    createElement(CatalogRetireDialog, {
      product,
      open: true,
      busy: false,
      onOpenChange: () => {},
      onConfirm: async () => {},
    }),
  )
}

describe("CatalogRetireDialog", () => {
  it("renders the unwrapped preview returned by jsonFetcher", () => {
    swrState.current = { data: preview, error: undefined, isLoading: false }
    const html = render()
    expect(html).toContain("Stays visible, not sellable")
    expect(html).toContain("Testing")
    expect(html).not.toContain("could not be previewed")
  })

  it("renders the preview request error", () => {
    swrState.current = { data: undefined, error: new Error("Preview unavailable"), isLoading: false }
    const html = render()
    expect(html).toContain("Preview unavailable")
  })
})
