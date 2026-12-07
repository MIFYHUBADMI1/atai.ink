import { describe, expect, it, vi } from "vitest"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"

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

import { CatalogDeleteDialog } from "./catalog-delete-dialog"

const product = {
  id: "prod_subscription_old",
  name: "Old plan",
  type: "subscription",
  status: "retired",
} as never

describe("CatalogDeleteDialog", () => {
  it("explains the permanent deletion and requires a reason", () => {
    const html = renderToStaticMarkup(
      createElement(CatalogDeleteDialog, {
        product,
        open: true,
        busy: false,
        onOpenChange: () => {},
        onConfirm: async () => {},
      }),
    )

    expect(html).toContain("Delete Old plan permanently?")
    expect(html).toContain("Reason for deleting (required)")
    expect(html).toContain("A plan with any live subscription is refused")
    expect(html).toContain("disabled")
  })
})
