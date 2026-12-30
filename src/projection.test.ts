import { describe, expect, it } from 'vitest'
import { INSETS, insetRect, project, projectRaw, unproject, viewBounds } from './projection'

describe('projection with Alaska and Hawaii insets', () => {
  const places = [
    [40.71, -74.0], [34.05, -118.24], [61.22, -149.9], [64.84, -147.72], [21.31, -157.86], [19.72, -155.08], [47.6, -122.33],
  ]
  it('round-trips every point, inset or not', () => {
    for (const [lat, lng] of places) {
      const p = project(lat, lng)
      const ll = unproject(p.x, p.y)
      expect(ll.lat).toBeCloseTo(lat, 9)
      expect(ll.lng).toBeCloseTo(lng, 9)
    }
  })
  it('leaves the lower 48 where they are and moves Anchorage and Honolulu', () => {
    expect(project(40.71, -74)).toEqual(projectRaw(40.71, -74))
    expect(project(61.22, -149.9)).not.toEqual(projectRaw(61.22, -149.9))
    expect(project(21.31, -157.86)).not.toEqual(projectRaw(21.31, -157.86))
  })
  it('keeps the insets apart, off the lower 48', () => {
    const [ak, hi] = INSETS.map(insetRect)
    const overlap = ak.x0 < hi.x1 && hi.x0 < ak.x1 && ak.y0 < hi.y1 && hi.y0 < ak.y1
    expect(overlap).toBe(false)
    const sd = projectRaw(32.7, -117.16) // San Diego
    for (const r of [ak, hi]) expect(sd.x > r.x1 || sd.y < r.y0).toBe(true)
  })
  it('reports the real area under a view over an inset', () => {
    const p = project(21.31, -157.86)
    const b = viewBounds(p.x - 0.2, p.y - 0.2, p.x + 0.2, p.y + 0.2)
    expect(b.some((q) => q.south < 21.31 && q.north > 21.31 && q.west < -157.86 && q.east > -157.86)).toBe(true)
  })
})
