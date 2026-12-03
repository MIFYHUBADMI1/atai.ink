import { describe, expect, it, vi } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"

const rows = [
  {
    id: "adreq_b40983b1-6f8e-4050-8e7b-c7045b4e9d7d",
    projectId: "proj_1",
    userId: "user_1",
    businessName: "atai",
    liveUrl: "https://study.atai.ink",
    surface: "project" as const,
    businessId: null,
    objective: "Get new users",
    channels: ["Instagram", "Facebook"],
    budgetNote: "",
    status: "submitted" as const,
    priority: "normal" as const,
    assignedAdminEmail: "",
    submittedAt: 1_764_000_000_000,
    creditsCharged: 0,
  },
  {
    id: "adreq_20a1c134-6490-4ab6-885a-b7dff009fc30",
    projectId: "proj_2",
    userId: "user_1",
    businessName: "atai",
    liveUrl: "https://atai.ink",
    surface: "project" as const,
    businessId: null,
    objective: "",
    channels: [],
    budgetNote: "",
    status: "submitted" as const,
    priority: "normal" as const,
    assignedAdminEmail: "",
    submittedAt: 1_764_000_000_000,
    creditsCharged: 0,
  },
]

vi.mock("swr", () => ({
  default: (key: string) =>
    key.includes("stats=1")
      ? { data: { stats: { submitted: 2, creditsCollected: 18_000 } }, error: null, isLoading: false }
      : { data: { items: rows, total: 2, page: 1 }, error: null, isLoading: false },
}))
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children?: unknown }) => (
    <a href={typeof href === "string" ? href : "#"}>{children as never}</a>
  ),
}))
vi.mock("@/lib/client/api", () => ({ jsonFetcher: vi.fn() }))

import AdminAdsPage from "@/app/admin/ads/page"

describe("admin promotion inbox", () => {
  it("names each campaign instead of showing its raw id", () => {
    const html = renderToStaticMarkup(<AdminAdsPage />)

    expect(html).toContain("Promotion inbox")
    expect(html).toContain("Get new users")
    expect(html).toContain("Promotion for atai")
    expect(html).toContain("Submitted")
    expect(html).toContain("Instagram, Facebook")
    expect(html).not.toContain("&quot;business&quot;:")
  })

  it("keeps the request id out of the visible copy", () => {
    const html = renderToStaticMarkup(<AdminAdsPage />)
    const visible = html.replace(/href="[^"]*"/g, "")

    expect(visible).not.toContain("adreq_")
  })
})
