import { describe, expect, it } from "vitest"

import {
  angularDistanceDegrees,
  arcLift,
  arcStrength,
  clampLatitude,
  clampSpin,
  clampZoom,
  inertiaStep,
  isFrontFacing,
  nearestMarker,
  pulseOpacity,
  pulseProgress,
  pulseRadius,
  spikeHeight,
  wrapLongitude,
} from "./globe-physics"

describe("rotation limits", () => {
  it("keeps the poles out of view", () => {
    expect(clampLatitude(85)).toBe(70)
    expect(clampLatitude(-85)).toBe(-70)
    expect(clampLatitude(12)).toBe(12)
  })

  it("wraps longitude instead of letting it grow", () => {
    expect(wrapLongitude(190)).toBe(-170)
    expect(wrapLongitude(-190)).toBe(170)
    expect(wrapLongitude(540)).toBe(180)
    expect(wrapLongitude(-30)).toBe(-30)
  })

  it("bounds the zoom to a usable range", () => {
    expect(clampZoom(0.2)).toBe(1)
    expect(clampZoom(9)).toBe(2.6)
  })
})

describe("spin", () => {
  it("caps a thrown flick without changing an ordinary drag", () => {
    expect(clampSpin(5000)).toBe(540)
    expect(clampSpin(-5000)).toBe(-540)
    expect(clampSpin(120)).toBe(120)
  })
})

describe("inertia", () => {
  it("decays with time and stops rather than crawling forever", () => {
    const short = inertiaStep(1000, 16)
    const long = inertiaStep(1000, 48)
    expect(short).toBeGreaterThan(0)
    expect(short).toBeLessThan(1000)
    expect(long).toBeLessThan(short)
    expect(inertiaStep(0.4, 16)).toBe(0)
  })
})

describe("data height", () => {
  it("keeps the small countries visible while the top one stands up", () => {
    expect(spikeHeight(0, 10, 1)).toBe(0)
    expect(spikeHeight(5, 10, 1)).toBeGreaterThan(8)
    expect(spikeHeight(10, 10, 1)).toBeGreaterThan(spikeHeight(5, 10, 1))
    expect(spikeHeight(10, 10, 2)).toBeGreaterThan(spikeHeight(10, 10, 1))
  })
})

describe("pulse rings", () => {
  it("repeats a circle and fades out as it grows", () => {
    expect(pulseProgress(0)).toBe(0)
    expect(pulseProgress(2400)).toBe(0)
    expect(pulseProgress(1200)).toBeCloseTo(0.5)
    expect(pulseRadius(0)).toBe(3)
    expect(pulseRadius(1)).toBe(21)
    expect(pulseOpacity(0)).toBeCloseTo(0.6)
    expect(pulseOpacity(1)).toBe(0)
  })
})

describe("visibility", () => {
  it("measures the great-circle distance", () => {
    expect(angularDistanceDegrees([0, 0], [0, 0])).toBeCloseTo(0)
    expect(angularDistanceDegrees([0, 0], [180, 0])).toBeCloseTo(180)
    expect(angularDistanceDegrees([0, 0], [0, 90])).toBeCloseTo(90)
  })

  it("only marks the hemisphere facing the viewer", () => {
    expect(isFrontFacing([0, 0], 0, 0)).toBe(true)
    expect(isFrontFacing([180, 0], 0, 0)).toBe(false)
    expect(isFrontFacing([180, 0], 180, 0)).toBe(true)
  })
})

describe("nearestMarker", () => {
  const markers = [
    { code: "US", x: 100, y: 100 },
    { code: "GB", x: 200, y: 100 },
  ]

  it("picks the marker under the pointer", () => {
    expect(nearestMarker(markers, 104, 103)).toBe("US")
    expect(nearestMarker(markers, 198, 100)).toBe("GB")
  })

  it("returns nothing when the pointer is clear", () => {
    expect(nearestMarker(markers, 150, 100)).toBeNull()
    expect(nearestMarker(markers, 400, 400)).toBeNull()
  })
})

describe("traffic arcs", () => {
  it("lifts the middle of the arc off the surface and pins both ends to it", () => {
    expect(arcLift(0)).toBe(1)
    expect(arcLift(1)).toBe(1)
    expect(arcLift(0.5)).toBeCloseTo(1.16, 5)
    expect(arcLift(0.25)).toBeGreaterThan(1)
    expect(arcLift(0.25)).toBeLessThan(arcLift(0.5))
  })

  it("stays on the surface outside the 0..1 range", () => {
    expect(arcLift(-1)).toBe(1)
    expect(arcLift(2)).toBe(1)
  })

  it("is bright only when both markets carry traffic", () => {
    expect(arcStrength(0, 50)).toBe(0)
    expect(arcStrength(50, 0)).toBe(0)
    expect(arcStrength(100, 100)).toBeCloseTo(1, 6)
    expect(arcStrength(25, 25)).toBeCloseTo(0.25, 6)
    expect(arcStrength(50, 25)).toBeCloseTo(arcStrength(25, 50), 6)
  })

  it("clamps a share that is out of range", () => {
    expect(arcStrength(-10, 100)).toBe(0)
    expect(arcStrength(140, 100)).toBeCloseTo(1, 6)
  })
})
