// The public stats file (version 1). docs/stats-format.md describes it.
// Everything here is an aggregate (counts per city, per map cell and per diet),
// except `leaders`: the top contributors whose WeOuttie profiles are public.
// No account id, email, place or single contribution appears in it.

/** Dish counts for one diet: [confirmed, canBeMade, likely]. likely is null
 *  for diets that are never guessed (allergens, halal, kosher, Jain...). */
export type DishCounts = [number, number, number | null]

export interface DietTotal {
  confirmed: number
  canBeMade: number
  likely: number | null
  /** Places with at least one dish in any of the three groups. */
  places: number
}

export interface City {
  id: string
  name: string
  region: string
  lat: number
  lng: number
  places: number
  menus: number
  /** null when fewer than 3 people contributed there (never shown). */
  contributors: number | null
  added30: number
  diets: Record<string, DishCounts>
}

/** A contributor with a public profile at weouttie.com/c/<handle>. */
export interface Leader {
  handle: string
  /** First name and last initial. */
  name: string
  /** Menu 20, fix 10, photo 5, rating 5: the same weights as the app's board. */
  score: number
  totals: { menus: number; fixes: number; photos: number; reviews: number }
  /** Up to 3 neighbourhood names. */
  areas: string[]
}

/** One map cell: [lat, lng, places, menus, diets?]. lat/lng is the cell's south-west corner. */
export type Cell = [number, number, number, number, Record<string, DishCounts>?]

export interface Stats {
  version: 1
  /** true for the made-up file this repo ships for development. */
  sample: boolean
  generatedAt: string
  license: string
  minCityPlaces: number
  totals: {
    places: number
    menus: number
    dishes: number
    fixes: number
    contributors: number
    added30: { places: number; menus: number; confirmed: number; fixes: number; contributors: number }
  }
  /** Confirmed dishes by where the confirmation came from. */
  evidence: { owner: number; menu: number; visitors: number }
  sources: Array<{ id: string; label: string; places: number }>
  diets: Record<string, DietTotal>
  cities: City[]
  cells: { deg: number; rows: Cell[] }
  /** Top contributors with public profiles, best first. Optional (absent in older files). */
  leaders?: Leader[]
  /** Finer cells for zoomed-in maps, one file per 1-degree tile at detail/<tile>.json next to stats.json. Optional. */
  detail?: { deg: number; tileDeg: number; tiles: string[] }
  monthly: Array<{ month: string; confirmed: number; places: number; menus: number }>
}

/** detail/<tile>.json: the same cell rows as stats.json, on a finer grid, for one tile. */
export interface DetailTile {
  version: 1
  generatedAt: string
  license: string
  deg: number
  tileDeg: number
  /** "<south lat>_<west lng>", e.g. "40_-74". */
  tile: string
  rows: Cell[]
}

export function isDetailTile(x: unknown): x is DetailTile {
  const t = x as DetailTile
  return !!t && t.version === 1 && typeof t.deg === 'number' && typeof t.tile === 'string' && Array.isArray(t.rows)
}

/** The 1-degree tile id that holds a point. */
export const tileId = (lat: number, lng: number) => `${Math.floor(lat)}_${Math.floor(lng)}`

export interface DietInfo {
  id: string
  name: string
  kind: string
  icon: string
  abbr: string
  guessable: boolean
  status: string
}

/** Checks the shape we rely on, so a broken file shows an error instead of a blank map. */
export function isStats(x: unknown): x is Stats {
  const s = x as Stats
  return (
    !!s &&
    s.version === 1 &&
    typeof s.totals?.places === 'number' &&
    Array.isArray(s.cities) &&
    Array.isArray(s.cells?.rows) &&
    typeof s.diets === 'object' &&
    Array.isArray(s.monthly)
  )
}

/** Sum of a diet's three groups, treating a missing likely as 0. */
export const dishTotal = (d: DishCounts | undefined): number => (d ? d[0] + d[1] + (d[2] ?? 0) : 0)
