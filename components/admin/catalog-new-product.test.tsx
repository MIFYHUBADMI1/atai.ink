import { describe, expect, it, vi } from "vitest"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}))

import { CatalogNewProduct } from "./catalog-new-product"
import { CatalogProductForm } from "./catalog-product-form"

describe("dedicated catalog creation", () => {
  it("offers subscription and permanent product types before the form", () => {
    const html = renderToStaticMarkup(createElement(CatalogNewProduct))

    expect(html).toContain("What are you creating?")
    expect(html).toContain("Subscription plan")
    expect(html).toContain("Permanent credit pack")
    expect(html).toContain("Infrastructure product")
    expect(html).not.toContain("Change summary")
  })

  it("renders the permanent-credit form without a type selector when the type is locked", () => {
    const html = renderToStaticMarkup(
      createElement(CatalogProductForm, {
        product: null,
        initialType: "credit_pack",
        lockType: true,
        heading: "New credit pack",
        cancelLabel: "Back",
        onCancel: () => {},
        onSaved: () => {},
      }),
    )

    expect(html).toContain("New credit pack")
    expect(html).toContain("Creating a <strong>Credit pack</strong>")
    expect(html).toContain("One-time credits")
    expect(html).not.toContain("Product type")
  })
})
