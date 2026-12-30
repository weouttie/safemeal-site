// Writes public/data/sample-stats.json: MADE-UP numbers in the real format,
// so the site can be developed without WeOuttie's servers. "sample": true
// makes the site say so on screen. Numbers are seeded, so every run is the same.
// Also writes public/data/detail/<tile>.json, the finer cells shown when zoomed in.
// Run: npm run sample-stats
import fs from 'node:fs'

let seed = 20261230
const rand = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296)
const gauss = () => Math.sqrt(-2 * Math.log(rand() + 1e-9)) * Math.cos(2 * Math.PI * rand())

const diets = JSON.parse(fs.readFileSync(new URL('../public/data/diets.json', import.meta.url), 'utf8')).diets.filter((d) => d.status === 'active')
// Share of dishes per diet, as [confirmed, canBeMade, likely].
const RATE = {
  VEGETARIAN: [0.09, 0.03, 0.12], VEGAN: [0.05, 0.03, 0.06], GLUTEN_FREE: [0.04, 0.03, 0], DAIRY_FREE: [0.03, 0.02, 0],
  HALAL: [0.035, 0.0, 0], KOSHER: [0.01, 0.0, 0], SATTVIC: [0.004, 0.012, 0.006], JAIN: [0.002, 0.006, 0],
  PESCATARIAN: [0.02, 0.0, 0], NUT_FREE: [0.01, 0.005, 0], PEANUT_FREE: [0.012, 0.004, 0], EGG_FREE: [0.01, 0.006, 0],
  SOY_FREE: [0.005, 0.003, 0], SESAME_FREE: [0.004, 0.002, 0], SHELLFISH_FREE: [0.008, 0.002, 0], FISH_FREE: [0.006, 0.002, 0],
  KETO: [0.006, 0.006, 0], PALEO: [0.003, 0.003, 0], LOW_FODMAP: [0.001, 0.002, 0], LOW_SODIUM: [0.001, 0.004, 0],
  NO_PORK: [0.02, 0.0, 0], NO_BEEF: [0.015, 0.0, 0], ALCOHOL_FREE: [0.002, 0, 0],
}
const cities = [
  ['nyc', 'New York City', 'NY', 40.728, -73.94, 18400, 0.06], ['dc', 'Washington', 'DC', 38.905, -77.03, 7200, 0.05],
  ['bos', 'Boston', 'MA', 42.358, -71.06, 6300, 0.06], ['phl', 'Philadelphia', 'PA', 39.952, -75.165, 5900, 0.05],
  ['pit', 'Pittsburgh', 'PA', 40.44, -79.995, 2900, 0.04], ['bal', 'Baltimore', 'MD', 39.29, -76.61, 2600, 0.04],
  ['jc', 'Jersey City', 'NJ', 40.728, -74.077, 2100, 0.03], ['edi', 'Edison', 'NJ', 40.519, -74.412, 1500, 0.03],
  ['pvd', 'Providence', 'RI', 41.824, -71.412, 1450, 0.03], ['buf', 'Buffalo', 'NY', 42.886, -78.878, 1300, 0.04],
  ['nhv', 'New Haven', 'CT', 41.308, -72.927, 980, 0.03], ['hfd', 'Hartford', 'CT', 41.764, -72.685, 900, 0.03],
  ['alb', 'Albany', 'NY', 42.653, -73.756, 700, 0.03], ['por', 'Portland', 'ME', 43.661, -70.255, 650, 0.03],
  ['bur', 'Burlington', 'VT', 44.476, -73.212, 400, 0.025],
]
const DEG = 0.03
const DETAIL_DEG = 0.004
const cellMap = new Map()
const detailMap = new Map()
const cityOut = []
const dietTot = {}
for (const d of diets) dietTot[d.id] = { confirmed: 0, canBeMade: 0, likely: d.guessable ? 0 : null, places: 0 }
let menusAll = 0, dishesAll = 0
for (const [id, name, region, lat, lng, places, spread] of cities) {
  const city = { id, name, region, lat, lng, places: 0, menus: 0, contributors: null, added30: 0, diets: {} }
  for (let i = 0; i < places; i++) {
    const r0 = Math.abs(gauss()) ** 1.6 * spread * 3.2, th = rand() * Math.PI * 2; const plat = lat + r0 * Math.sin(th), plng = lng + r0 * Math.cos(th) * 1.3
    const key = `${Math.floor(plat / DEG)}:${Math.floor(plng / DEG)}`
    let c = cellMap.get(key)
    if (!c) { c = [+(Math.floor(plat / DEG) * DEG).toFixed(3), +(Math.floor(plng / DEG) * DEG).toFixed(3), 0, 0, {}]; cellMap.set(key, c) }
    const dkey = `${Math.floor(plat / DETAIL_DEG)}:${Math.floor(plng / DETAIL_DEG)}`
    let dc = detailMap.get(dkey)
    if (!dc) { dc = [+(Math.floor(plat / DETAIL_DEG) * DETAIL_DEG).toFixed(3), +(Math.floor(plng / DETAIL_DEG) * DETAIL_DEG).toFixed(3), 0, 0, {}]; detailMap.set(dkey, dc) }
    c[2]++; dc[2]++; city.places++
    if (rand() < 0.065) {
      c[3]++; dc[3]++; city.menus++; menusAll++
      const dishes = 15 + Math.floor(rand() * 50); dishesAll += dishes
      // Indian kitchens around Edison, Jersey City and Queens carry most Sattvic and Jain dishes.
      const boost = id === 'edi' || id === 'jc' ? 6 : id === 'nyc' ? 2 : 1
      for (const d of diets) {
        const r = RATE[d.id] ?? [0.002, 0.001, 0]
        const k = d.id === 'SATTVIC' || d.id === 'JAIN' ? boost : 1
        const conf = Math.round(dishes * r[0] * k * rand() * 2), can = Math.round(dishes * r[1] * k * rand() * 2)
        const lik = d.guessable ? Math.round(dishes * r[2] * k * rand() * 2) : null
        if (conf + can + (lik ?? 0) === 0) continue
        const cd = (c[4][d.id] ??= [0, 0, d.guessable ? 0 : null])
        const yd = (city.diets[d.id] ??= [0, 0, d.guessable ? 0 : null])
        const dd = (dc[4][d.id] ??= [0, 0, d.guessable ? 0 : null])
        cd[0] += conf; cd[1] += can; yd[0] += conf; yd[1] += can; dd[0] += conf; dd[1] += can
        if (lik !== null) { cd[2] += lik; yd[2] += lik; dd[2] += lik; dietTot[d.id].likely += lik }
        dietTot[d.id].confirmed += conf; dietTot[d.id].canBeMade += can; dietTot[d.id].places++
      }
    }
  }
  const people = Math.round(city.places / 65)
  city.contributors = people >= 3 ? people : null
  city.added30 = Math.round(city.places * 0.05)
  cityOut.push(city)
}
const rows = [...cellMap.values()].map((c) => (Object.keys(c[4]).length ? c : c.slice(0, 4)))
// Detail tiles: 1-degree squares named by their south-west corner, each cell in the tile holding its centre.
const tiles = new Map()
for (const c of detailMap.values()) {
  const id = `${Math.floor(c[0] + DETAIL_DEG / 2)}_${Math.floor(c[1] + DETAIL_DEG / 2)}`
  if (!tiles.has(id)) tiles.set(id, [])
  tiles.get(id).push(Object.keys(c[4]).length ? c : c.slice(0, 4))
}
const detailDir = new URL('../public/data/detail/', import.meta.url)
fs.rmSync(detailDir, { recursive: true, force: true })
fs.mkdirSync(detailDir, { recursive: true })
for (const [id, tileRows] of tiles) {
  fs.writeFileSync(new URL(`${id}.json`, detailDir), JSON.stringify({ version: 1, generatedAt: '2026-12-30T08:00:00Z', license: 'CC-BY-4.0', deg: DETAIL_DEG, tileDeg: 1, tile: id, rows: tileRows }))
}
const places = cityOut.reduce((a, c) => a + c.places, 0)
const confirmed = Object.values(dietTot).reduce((a, d) => a + d.confirmed, 0)
const contributors = cityOut.reduce((a, c) => a + (c.contributors ?? 1), 0)
const monthly = []
for (let m = 0; m < 12; m++) {
  const f = (m + 1) / 12
  monthly.push({ month: `2026-${String(m + 1).padStart(2, '0')}`, confirmed: Math.round(confirmed * 0.16 * f ** 1.6), places: Math.round(places * (0.5 + 0.5 * f)), menus: Math.round(menusAll * f ** 1.4) })
}
const stats = {
  version: 1, sample: true, generatedAt: '2026-12-30T08:00:00Z', license: 'CC-BY-4.0', minCityPlaces: 25,
  totals: { places, menus: menusAll, dishes: dishesAll, fixes: Math.round(places * 0.07), contributors,
    added30: { places: Math.round(places * 0.045), menus: Math.round(menusAll * 0.09), confirmed: monthly[11].confirmed, fixes: Math.round(places * 0.01), contributors: Math.round(contributors * 0.1) } },
  evidence: { owner: Math.round(confirmed * 0.32), menu: Math.round(confirmed * 0.52), visitors: confirmed - Math.round(confirmed * 0.32) - Math.round(confirmed * 0.52) },
  sources: [
    { id: 'overture', label: 'Overture Maps', places: Math.round(places * 0.86) },
    { id: 'people', label: 'Added by people', places: Math.round(places * 0.06) },
    { id: 'osm', label: 'OpenStreetMap', places: Math.round(places * 0.05) },
    { id: 'wikidata', label: 'Wikidata', places: places - Math.round(places * 0.86) - Math.round(places * 0.06) - Math.round(places * 0.05) },
  ],
  diets: dietTot, cities: cityOut.sort((a, b) => b.places - a.places), cells: { deg: DEG, rows },
  detail: { deg: DETAIL_DEG, tileDeg: 1, tiles: [...tiles.keys()].sort() }, monthly,
}
fs.writeFileSync(new URL('../public/data/sample-stats.json', import.meta.url), JSON.stringify(stats))
console.log(`sample-stats.json: ${places} places, ${rows.length} cells, ${cityOut.length} cities; ${tiles.size} detail tiles, ${detailMap.size} detail cells`)
