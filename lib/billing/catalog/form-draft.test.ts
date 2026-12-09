import { beforeEach, describe, expect, it, vi } from "vitest"

import {
  CATALOG_NEW_FORM_KEY,
  CATALOG_NEW_TYPE_KEY,
  clearCatalogNewDraft,
  readCatalogNewForm,
  readCatalogNewType,
  writeCatalogNewForm,
  writeCatalogNewType,
} from "./form-draft"

function memoryStorage(): Storage {
  const values = new Map<string, string>()
  return {
    get length() {
      return values.size
    },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => values.delete(key),
    setItem: (key, value) => values.set(key, value),
  }
}

beforeEach(() => {
  vi.stubGlobal("window", { localStorage: memoryStorage() })
})

describe("catalog new product draft", () => {
  it("remembers the selected type and form", () => {
    writeCatalogNewType("subscription")
    writeCatalogNewForm({ type: "subscription", name: "Studio" })

    expect(readCatalogNewType()).toBe("subscription")
    expect(readCatalogNewForm()?.value).toMatchObject({ type: "subscription", name: "Studio" })
  })

  it("ignores an invalid stored type", () => {
    window.localStorage.setItem(CATALOG_NEW_TYPE_KEY, "not-a-product-type")
    expect(readCatalogNewType()).toBeNull()
  })

  it("clears both keys together", () => {
    writeCatalogNewType("credit_pack")
    writeCatalogNewForm({ name: "Pack" })
    clearCatalogNewDraft()

    expect(window.localStorage.getItem(CATALOG_NEW_TYPE_KEY)).toBeNull()
    expect(window.localStorage.getItem(CATALOG_NEW_FORM_KEY)).toBeNull()
    expect(readCatalogNewForm()).toBeNull()
  })
})
