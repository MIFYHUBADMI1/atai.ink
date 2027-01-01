import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { AuthPanel } from "./auth-panel"

function render(view: "login" | "signup") {
  return renderToStaticMarkup(
    createElement(AuthPanel, {
      view,
      onViewChange: () => {},
      next: "/dashboard",
      onAuthenticated: () => {},
    }),
  )
}

describe("AuthPanel entry points", () => {
  it.each(["login", "signup"] as const)("offers only real sign-in paths on the %s view", (view) => {
    const html = render(view)
    expect(html).toContain("Continue with Google")
    expect(html).toContain("Continue with GitHub")
    expect(html).toContain("Continue with email")
  })

  it.each(["login", "signup"] as const)("does not offer a demo account on the %s view", (view) => {
    const html = render(view)
    // The public demo account is retired: a demo button dead-ended on /login,
    // so no form may point at the demo route again.
    expect(html.toLowerCase()).not.toContain("demo")
    expect(html).not.toContain("/api/demo/start")
  })
})
