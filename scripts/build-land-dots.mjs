// Builds public/data/land-dots.json: a grid of points over the contiguous US,
// drawn as the map's dim background dots. Shapes come from us-atlas (ISC),
// which is drawn from US Census Bureau cartographic boundaries (public domain).
// Run: npm run land-dots
import fs from 'node:fs'
import { createRequire } from 'node:module'
import { feature } from 'topojson-client'
import { geoContains } from 'd3-geo'

const require = createRequire(import.meta.url)
const topo = JSON.parse(fs.readFileSync(require.resolve('us-atlas/states-10m.json'), 'utf8'))
const skip = new Set(['Alaska', 'Hawaii', 'Puerto Rico', 'Guam', 'American Samoa', 'Commonwealth of the Northern Mariana Islands', 'United States Virgin Islands'])
const states = feature(topo, topo.objects.states).features.filter((f) => !skip.has(f.properties.name))

const STEP = 0.14 // degrees of latitude between rows
// Stored as runs per row, to keep the file small:
// rows: [lat, firstLng, lngStep, start, length, start, length, ...] (indexes along the row)
const rows = []
let count = 0
for (let lat = 49.4; lat >= 24.4; lat -= STEP) {
  const lonStep = STEP / Math.cos((lat * Math.PI) / 180)
  const lon0 = -125
  const runs = []
  let runStart = -1
  let i = 0
  for (let lon = lon0; lon <= -66.8; lon += lonStep, i++) {
    const inside = states.some((f) => geoContains(f, [lon, lat]))
    if (inside) count++
    if (inside && runStart < 0) runStart = i
    if (!inside && runStart >= 0) { runs.push(runStart, i - runStart); runStart = -1 }
  }
  if (runStart >= 0) runs.push(runStart, i - runStart)
  if (runs.length) rows.push([+lat.toFixed(3), lon0, +lonStep.toFixed(5), ...runs])
}
fs.writeFileSync(new URL('../public/data/land-dots.json', import.meta.url), JSON.stringify({ step: STEP, source: 'us-atlas (ISC), US Census Bureau boundaries', rows }))
console.log(`land-dots.json: ${count} dots in ${rows.length} rows`)
