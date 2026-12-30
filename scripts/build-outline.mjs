// Builds public/data/outline.json: the US coastline and borders (lower 48,
// Alaska and Hawaii), state lines, and the Canada and Mexico borders near the
// US with a fade value per point. Shapes: us-atlas (ISC; US Census Bureau
// boundaries, public domain) and world-atlas (ISC; Natural Earth, public domain).
// Run: npm run outline
import fs from 'node:fs'
import { createRequire } from 'node:module'
import { feature, mesh } from 'topojson-client'

const require = createRequire(import.meta.url)
const us = JSON.parse(fs.readFileSync(require.resolve('us-atlas/states-10m.json'), 'utf8'))
const world = JSON.parse(fs.readFileSync(require.resolve('world-atlas/countries-50m.json'), 'utf8'))

const FADE_DEG = 5 // Canada and Mexico fade to nothing this far from the US
const r3 = (v) => Math.round(v * 1000) / 1000

// Same boxes as src/projection.ts INSETS.
const AK = { south: 51, north: 72, west: -180, east: -129 }
const HI = { south: 18.5, north: 22.6, west: -161, east: -154.5 }
const inBox = (b, [lng, lat]) => lat >= b.south && lat <= b.north && lng >= b.west && lng <= b.east
const lower48 = ([lng, lat]) => lat >= 24 && lat <= 50 && lng >= -125 && lng <= -66.5

/** Drops points closer than `tol` degrees to the last kept one. */
function thin(ring, tol) {
  const out = [ring[0]]
  for (let i = 1; i < ring.length - 1; i++) {
    const [x, y] = ring[i], [px, py] = out[out.length - 1]
    if (Math.hypot(x - px, y - py) >= tol) out.push(ring[i])
  }
  out.push(ring[ring.length - 1])
  return out
}
const flat = (ring) => ring.flatMap(([lng, lat]) => [r3(lat), r3(lng)])
const centroid = (ring) => [ring.reduce((a, p) => a + p[0], 0) / ring.length, ring.reduce((a, p) => a + p[1], 0) / ring.length]

// US land: every polygon of the nation, sorted into lower 48, Alaska and Hawaii.
const usRings = []
const nationFc = feature(us, us.objects.nation)
const nation = nationFc.type === "FeatureCollection" ? nationFc.features[0] : nationFc
for (const poly of nation.geometry.coordinates) {
  const outer = poly[0]
  const c = centroid(outer)
  const tol = inBox(AK, c) ? 0.06 : inBox(HI, c) ? 0.01 : lower48(c) ? 0.02 : null
  if (tol === null) continue // territories, and Aleutians west of 180
  if (outer.length < 4 || (tol > 0.02 && outer.length < 12)) continue
  for (const ring of poly) {
    const t = thin(ring, tol)
    if (t.length >= 4) usRings.push(flat(t))
  }
}

// State lines (borders between two states only; coasts come from the rings).
const stateLines = mesh(us, us.objects.states, (a, b) => a !== b).coordinates
  .map((l) => thin(l, 0.03))
  .filter((l) => l.length >= 2 && l.every(lower48))
  .map(flat)

// Distance to the lower 48, from a 1-degree bucket grid of its border points.
const grid = new Map()
for (const ring of usRings) {
  for (let i = 0; i < ring.length; i += 2) {
    const lat = ring[i], lng = ring[i + 1]
    if (!lower48([lng, lat])) continue
    const k = `${Math.floor(lat)}_${Math.floor(lng)}`
    if (!grid.has(k)) grid.set(k, [])
    grid.get(k).push([lat, lng])
  }
}
function distToUs(lat, lng) {
  let best = Infinity
  const R = Math.ceil(FADE_DEG) + 1
  for (let a = Math.floor(lat) - R; a <= Math.floor(lat) + R; a++) {
    for (let b = Math.floor(lng) - R; b <= Math.floor(lng) + R; b++) {
      for (const [y, x] of grid.get(`${a}_${b}`) ?? []) {
        const d = Math.hypot(lat - y, (lng - x) * Math.cos((lat * Math.PI) / 180))
        if (d < best) best = d
      }
    }
  }
  return best
}

// Canada and Mexico: runs of points within FADE_DEG of the US, each point with a fade 1..9.
const neighbors = []
for (const id of ['124', '484']) {
  const f = feature(world, world.objects.countries.geometries.find((g) => g.id === id))
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates
  for (const poly of polys) {
    for (const ring of poly) {
      let run = []
      const flush = () => { if (run.length >= 6) neighbors.push(run); run = [] }
      for (const [lng, lat] of thin(ring, 0.03)) {
        const k = Math.max(0, 1 - distToUs(lat, lng) / FADE_DEG)
        const a = Math.round(Math.pow(k, 1.3) * 9)
        if (a > 0) run.push(r3(lat), r3(lng), a)
        else flush()
      }
      flush()
    }
  }
}

const out = { source: 'us-atlas and world-atlas (ISC): US Census Bureau and Natural Earth boundaries', fadeDeg: FADE_DEG, us: usRings, states: stateLines, neighbors }
fs.writeFileSync(new URL('../public/data/outline.json', import.meta.url), JSON.stringify(out))
const pts = (a, n) => a.reduce((s, l) => s + l.length / n, 0)
console.log(`outline.json: ${usRings.length} US rings (${pts(usRings, 2)} pts), ${stateLines.length} state lines (${pts(stateLines, 2)} pts), ${neighbors.length} neighbor runs (${pts(neighbors, 3)} pts)`)
