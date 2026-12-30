// Equirectangular projection squashed to the map's middle latitude, so the
// US looks the right shape. Units are degrees of latitude.
//
// Alaska and Hawaii are drawn as insets in the Pacific below California, as on
// most US maps: everything inside an inset's box (land, data, labels) is moved
// and scaled together, and unproject() undoes it, so lat/lng stay true everywhere.
export interface Point {
  x: number
  y: number
}

const MID_LAT = 39
const K = Math.cos((MID_LAT * Math.PI) / 180)

export interface Inset {
  name: string
  /** The real area moved into the inset. */
  box: { south: number; north: number; west: number; east: number }
  scale: number
  /** The real point that lands on `to`. */
  from: { lat: number; lng: number }
  to: { lat: number; lng: number }
}

export const INSETS: Inset[] = [
  { name: 'Alaska', box: { south: 51, north: 72, west: -180, east: -129 }, scale: 0.35, from: { lat: 62, lng: -152 }, to: { lat: 27.4, lng: -127.6 } },
  { name: 'Hawaii', box: { south: 18.5, north: 22.6, west: -161, east: -154.5 }, scale: 1, from: { lat: 20.5, lng: -157.5 }, to: { lat: 21.4, lng: -116.4 } },
]

/** Plain projection, without insets: for Canada, Mexico and the graticule. */
export function projectRaw(lat: number, lng: number): Point {
  return { x: lng * K, y: -lat }
}

export function unprojectRaw(x: number, y: number): { lat: number; lng: number } {
  return { lat: -y, lng: x / K }
}

function inBox(b: Inset['box'], lat: number, lng: number) {
  return lat >= b.south && lat <= b.north && lng >= b.west && lng <= b.east
}

export function insetFor(lat: number, lng: number): Inset | null {
  return INSETS.find((i) => inBox(i.box, lat, lng)) ?? null
}

export function project(lat: number, lng: number): Point {
  const p = projectRaw(lat, lng)
  const i = insetFor(lat, lng)
  if (!i) return p
  const f = projectRaw(i.from.lat, i.from.lng), t = projectRaw(i.to.lat, i.to.lng)
  return { x: t.x + (p.x - f.x) * i.scale, y: t.y + (p.y - f.y) * i.scale }
}

/** Where an inset's box lands on the map, in projected units. */
export function insetRect(i: Inset) {
  const a = project(i.box.north, i.box.west), b = project(i.box.south, i.box.east)
  return { x0: a.x, y0: a.y, x1: b.x, y1: b.y }
}

export function unproject(x: number, y: number): { lat: number; lng: number } {
  for (const i of INSETS) {
    const f = projectRaw(i.from.lat, i.from.lng), t = projectRaw(i.to.lat, i.to.lng)
    const ll = unprojectRaw(f.x + (x - t.x) / i.scale, f.y + (y - t.y) / i.scale)
    if (inBox(i.box, ll.lat, ll.lng)) return ll
  }
  return unprojectRaw(x, y)
}

export interface Bounds { south: number; west: number; north: number; east: number }

/** The real areas a projected rectangle shows: the plain area, plus each inset it overlaps. */
export function viewBounds(x0: number, y0: number, x1: number, y1: number): Bounds[] {
  const a = unprojectRaw(x0, y0), b = unprojectRaw(x1, y1)
  const out: Bounds[] = [{ south: Math.min(a.lat, b.lat), north: Math.max(a.lat, b.lat), west: Math.min(a.lng, b.lng), east: Math.max(a.lng, b.lng) }]
  for (const i of INSETS) {
    const r = insetRect(i)
    const cx0 = Math.max(x0, r.x0), cx1 = Math.min(x1, r.x1), cy0 = Math.max(y0, r.y0), cy1 = Math.min(y1, r.y1)
    if (cx0 >= cx1 || cy0 >= cy1) continue
    const p = unproject(cx0 + 1e-9, cy0 + 1e-9), q = unproject(cx1 - 1e-9, cy1 - 1e-9)
    out.push({ south: Math.min(p.lat, q.lat), north: Math.max(p.lat, q.lat), west: Math.min(p.lng, q.lng), east: Math.max(p.lng, q.lng) })
  }
  return out
}

/** Points that frame all 50 states as drawn: the lower 48 and both insets. */
export function usFrame(): Array<{ lat: number; lng: number }> {
  const pts = [{ lat: 49.4, lng: -124.8 }, { lat: 24.5, lng: -66.9 }]
  for (const i of INSETS) {
    const r = insetRect(i)
    pts.push(unproject(r.x0, r.y0), unproject(r.x1, r.y1))
  }
  return pts
}
