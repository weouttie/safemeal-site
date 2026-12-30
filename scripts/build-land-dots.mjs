// Builds public/data/land-dots.json: a grid of points over the US (lower 48,
// Alaska and Hawaii; the map moves the last two into insets, see src/projection.ts),
// drawn as the map's dim background dots. Shapes come from us-atlas (ISC),
// which is drawn from US Census Bureau cartographic boundaries (public domain).
// Run: npm run land-dots
import fs from 'node:fs'
import { createRequire } from 'node:module'
import { feature } from 'topojson-client'
import { geoContains } from 'd3-geo'

const require = createRequire(import.meta.url)
const topo = JSON.parse(fs.readFileSync(require.resolve('us-atlas/states-10m.json'), 'utf8'))
const skip = new Set(['Puerto Rico', 'Guam', 'American Samoa', 'Commonwealth of the Northern Mariana Islands', 'United States Virgin Islands'])
const states = feature(topo, topo.objects.states).features.filter((f) => !skip.has(f.properties.name))

const STEP = 0.14 // degrees of latitude between rows
// Stored as runs per row, to keep the file small:
// rows: [lat, firstLng, lngStep, start, length, start, length, ...] (indexes along the row)
const rows = []
let count = 0
// Alaska is drawn at 0.35 scale, so its dots are spaced wider to look the same.
const areas = [
  { north: 49.4, south: 24.4, west: -125, east: -66.8, step: STEP },
  { north: 71.5, south: 51.2, west: -180, east: -129.5, step: STEP / 0.35 },
  { north: 22.4, south: 18.8, west: -160.6, east: -154.7, step: STEP },
]
for (const a of areas) {
  for (let lat = a.north; lat >= a.south; lat -= a.step) {
    const lonStep = a.step / Math.cos((lat * Math.PI) / 180)
    const runs = []
    let runStart = -1
    let i = 0
    for (let lon = a.west; lon <= a.east; lon += lonStep, i++) {
      const inside = states.some((f) => geoContains(f, [lon, lat]))
      if (inside) count++
      if (inside && runStart < 0) runStart = i
      if (!inside && runStart >= 0) { runs.push(runStart, i - runStart); runStart = -1 }
    }
    if (runStart >= 0) runs.push(runStart, i - runStart)
    if (runs.length) rows.push([+lat.toFixed(3), a.west, +lonStep.toFixed(5), ...runs])
  }
}
fs.writeFileSync(new URL('../public/data/land-dots.json', import.meta.url), JSON.stringify({ step: STEP, source: 'us-atlas (ISC), US Census Bureau boundaries', rows }))
console.log(`land-dots.json: ${count} dots in ${rows.length} rows`)
