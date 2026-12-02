import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { ChatPane } from "./chat-pane"

const base = {
  name: "Atai",
  engineLabel: "Balanced",
  workspaces: [],
  scope: { kind: "none" as const },
  loadingScope: false,
  onScopeChange: vi.fn(),
  messages: [],
  draft: "",
  onDraftChange: vi.fn(),
  onSend: vi.fn(),
  onStop: vi.fn(),
  sending: false,
  steps: [],
  worklogVisible: false,
  onHideWorklog: vi.fn(),
  error: null,
  onOpenSettings: vi.fn(),
  onActionResolved: vi.fn(),
  historyCount: 0,
  onOpenHistory: vi.fn(),
}

describe("ChatPane history entry", () => {
  it("offers the saved chats with their count", () => {
    const html = renderToStaticMarkup(<ChatPane {...base} historyCount={4} />)
    expect(html).toContain("History")
    expect(html).toContain(">4<")
    expect(html).toContain('aria-label="Open saved chats"')
  })

  it("hides the count when nothing is saved yet", () => {
    const html = renderToStaticMarkup(<ChatPane {...base} />)
    expect(html).toContain("History")
    expect(html).not.toContain(">0<")
  })
})
