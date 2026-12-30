// Turns the stats file into what the map and the side panel draw for one layer.
// Pure functions, tested in layers.test.ts.
import { dishTotal, type Cell, type City, type DietInfo, type DishCounts, type Stats } from './stats'
import type { MapCell, MapCity } from './map'

/** 'places', 'menus', or a diet id such as 'SATTVIC'. */
export type Layer = string

export const BASE_LAYERS = ['places', 'menus'] as const

export const isDietLayer = (layer: Layer) => !(BASE_LAYERS as readonly string[]).includes(layer)

export function mapCells(stats: Stats, layer: Layer): MapCell[] {
  return cellsFromRows(stats.cells.rows, layer)
}

/** Cell rows (from stats.json or a detail tile) as map cells for one layer. */
export function cellsFromRows(rows: Cell[], layer: Layer): MapCell[] {
  return rows.map(([lat, lng, places, menus, diets]) => {
    if (layer === 'places') return { lat, lng, value: places, confirmedShare: null }
    if (layer === 'menus') return { lat, lng, value: menus, confirmedShare: null }
    const d = diets?.[layer]
    const total = dishTotal(d)
    return { lat, lng, value: total, confirmedShare: d && total > 0 ? d[0] / total : 0 }
  })
}

export function cityValue(city: City, layer: Layer): number {
  if (layer === 'places') return city.places
  if (layer === 'menus') return city.menus
  return dishTotal(city.diets[layer])
}

export function mapCities(stats: Stats, layer: Layer, fmt: (n: number) => string): MapCity[] {
  return stats.cities
    .filter((c) => c.places >= stats.minCityPlaces)
    .map((c) => {
      const value = cityValue(c, layer)
      return { id: c.id, name: c.name, lat: c.lat, lng: c.lng, value, label: `${fmt(value)} ${unit(layer, value)}` }
    })
}

export function unit(layer: Layer, n: number): string {
  if (layer === 'places') return n === 1 ? 'place' : 'places'
  if (layer === 'menus') return n === 1 ? 'menu' : 'menus'
  return n === 1 ? 'dish' : 'dishes'
}

/** Cities ranked for a layer, biggest first, leaving out cities with nothing. */
export function rankCities(stats: Stats, layer: Layer): City[] {
  return stats.cities
    .filter((c) => c.places >= stats.minCityPlaces && cityValue(c, layer) > 0)
    .sort((a, b) => cityValue(b, layer) - cityValue(a, layer) || a.name.localeCompare(b.name))
}

export interface DietBreakdown {
  confirmed: number
  canBeMade: number
  /** null: this diet is never guessed, so there is no likely count. */
  likely: number | null
  total: number
}

export function breakdown(d: DishCounts | undefined, info: DietInfo | undefined): DietBreakdown {
  const guessable = info?.guessable ?? false
  const confirmed = d?.[0] ?? 0
  const canBeMade = d?.[1] ?? 0
  // A likely count for a never-guessed diet would be a bug upstream: drop it.
  const likely = guessable ? d?.[2] ?? 0 : null
  return { confirmed, canBeMade, likely, total: confirmed + canBeMade + (likely ?? 0) }
}

export interface DietRow {
  info: DietInfo
  /** Places with at least one dish for this diet (0 when none yet). */
  places: number
}

/** Every diet on the list (active or proposed), most places covered first; diets with none yet come last, by name. */
export function dietsByCoverage(stats: Stats, diets: DietInfo[]): DietRow[] {
  return diets
    .filter((d) => d.status === 'active' || d.status === 'proposed')
    .map((info) => ({ info, places: stats.diets[info.id]?.places ?? 0 }))
    .sort((a, b) => b.places - a.places || a.info.name.localeCompare(b.info.name))
}

/** Diets to offer in the filter: active ones with any dish, most dishes first. */
export function dietChoices(stats: Stats, diets: DietInfo[]): DietInfo[] {
  return diets
    .filter((d) => d.status === 'active' && stats.diets[d.id])
    .sort((a, b) => {
      const ta = stats.diets[a.id], tb = stats.diets[b.id]
      const na = ta.confirmed + ta.canBeMade + (ta.likely ?? 0)
      const nb = tb.confirmed + tb.canBeMade + (tb.likely ?? 0)
      return nb - na || a.name.localeCompare(b.name)
    })
}
