import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { AssistantHistoryBody } from "./assistant-history-dialog"
import type { AssistantConversationSummary } from "@/lib/types/assistant-conversation"

const items: AssistantConversationSummary[] = [
  {
    id: "ac_1",
    title: "Why is /pricing exiting?",
    kind: "seo_specialist",
    messageCount: 4,
    preview: "The title tag is missing.",
    createdAt: 1,
    updatedAt: Date.now() - 60_000,
  },
]

function render(props: Partial<React.ComponentProps<typeof AssistantHistoryBody>> = {}) {
  return renderToStaticMarkup(
    <AssistantHistoryBody
      assistantName="SEO Specialist"
      onClose={() => {}}
      items={items}
      loading={false}
      error={null}
      activeId={null}
      onOpenChat={() => {}}
      onNewChat={() => {}}
      onRename={() => {}}
      onDelete={() => {}}
      {...props}
    />,
  )
}

describe("AssistantHistoryBody", () => {
  it("lists a saved chat with its age, size and preview", () => {
    const html = render()
    expect(html).toContain("SEO Specialist history")
    expect(html).toContain("Why is /pricing exiting?")
    expect(html).toContain("1 min ago")
    expect(html).toContain("4 messages")
    expect(html).toContain("The title tag is missing.")
  })

  it("marks the chat that is open on screen", () => {
    expect(render({ activeId: "ac_1" })).toContain("Open")
  })

  it("offers rename and delete on every row", () => {
    const html = render()
    expect(html).toContain('aria-label="Rename Why is /pricing exiting?"')
    expect(html).toContain('aria-label="Delete Why is /pricing exiting?"')
  })

  it("explains an empty history instead of showing a blank drawer", () => {
    const html = render({ items: [] })
    expect(html).toContain("No saved chats yet")
    expect(html).toContain("it is saved here the moment it is answered")
  })
})
