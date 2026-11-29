import { describe, expect, it } from "vitest"

import { activationForStart } from "./activate"
import type { PendingStart } from "@/lib/auth/client-intent"

const base: PendingStart = {
  prompt: "Build my tutoring business",
  href: "/start",
}

describe("activationForStart", () => {
  it("maps a GitHub pending start to the import path", () => {
    expect(
      activationForStart({
        pending: { ...base, mode: "github", signalType: "url" },
        projectId: "proj_1",
      }),
    ).toEqual({
      businessDescription: "Build my tutoring business",
      source: undefined,
      signalType: "url",
      path: "import",
      destination: "/project/proj_1/collaborate",
    })
  })

  it("maps an idea pending start to build + idea signal", () => {
    expect(
      activationForStart({
        pending: { ...base, mode: "idea" },
        projectId: "proj_2",
      }),
    ).toMatchObject({ signalType: "idea", path: "build", destination: "/project/proj_2/collaborate" })
  })

  it("carries the plan the checkout actually activated", () => {
    expect(
      activationForStart({
        pending: { ...base, mode: "website", signalType: "url" },
        projectId: "proj_3",
        planId: "growth",
      }),
    ).toMatchObject({ selectedPlanId: "growth", path: "build" })
  })

  it("does not claim a paid plan when checkout returned none", () => {
    const activation = activationForStart({
      pending: { ...base, mode: "idea" },
      projectId: "proj_4",
      planId: null,
    })
    expect(activation).not.toHaveProperty("selectedPlanId")
  })
})
