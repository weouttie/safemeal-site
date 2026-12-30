import { describe, expect, it } from 'vitest'
import { breakdown, cellsFromRows, cityValue, dietChoices, dietsByCoverage, mapCells, mapCities, rankCities } from './layers'
import { isDetailTile, tileId, type DietInfo, type Stats } from './stats'

const diet = (id: string, guessable: boolean): DietInfo => ({ id, name: id, kind: 'x', icon: 'leaf', abbr: id, guessable, status: 'active' })

const stats: Stats = {
  version: 1,
  sample: true,
  generatedAt: '2026-12-30T00:00:00Z',
  license: 'CC-BY-4.0',
  minCityPlaces: 25,
  totals: { places: 130, menus: 9, dishes: 300, fixes: 4, contributors: 5, added30: { places: 1, menus: 1, confirmed: 1, fixes: 1, contributors: 1 } },
  evidence: { owner: 1, menu: 1, visitors: 1 },
  sources: [],
  diets: {
    SATTVIC: { confirmed: 4, canBeMade: 9, likely: 2, places: 3 },
    HALAL: { confirmed: 20, canBeMade: 0, likely: null, places: 2 },
  },
  cities: [
    { id: 'a', name: 'Alpha', region: 'NY', lat: 40, lng: -74, places: 100, menus: 8, contributors: 4, added30: 2, diets: { SATTVIC: [4, 9, 2], HALAL: [20, 0, null] } },
    { id: 'b', name: 'Beta', region: 'NJ', lat: 41, lng: -75, places: 20, menus: 1, contributors: null, added30: 0, diets: { SATTVIC: [9, 9, 9] } },
    { id: 'c', name: 'Gamma', region: 'CT', lat: 42, lng: -73, places: 30, menus: 0, contributors: null, added30: 0, diets: {} },
  ],
  cells: { deg: 0.02, rows: [[40, -74, 50, 3, { SATTVIC: [1, 3, 0] }], [40.02, -74, 10, 0]] },
  monthly: [],
}

describe('layers', () => {
  it('counts dishes in all three groups for a diet layer', () => {
    expect(cityValue(stats.cities[0], 'SATTVIC')).toBe(15)
    expect(cityValue(stats.cities[0], 'HALAL')).toBe(20)
    expect(cityValue(stats.cities[0], 'places')).toBe(100)
  })

  it('lights cells by the layer, with the confirmed share for diets', () => {
    const cells = mapCells(stats, 'SATTVIC')
    expect(cells[0]).toMatchObject({ value: 4, confirmedShare: 0.25 })
    expect(cells[1]).toMatchObject({ value: 0 })
    expect(mapCells(stats, 'places')[1]).toMatchObject({ value: 10, confirmedShare: null })
  })

  it('leaves out cities under the minimum, even with dishes', () => {
    expect(mapCities(stats, 'SATTVIC', String).map((c) => c.id)).toEqual(['a', 'c'])
    expect(rankCities(stats, 'SATTVIC').map((c) => c.id)).toEqual(['a'])
  })

  it('never shows a likely count for a diet that is never guessed', () => {
    expect(breakdown([20, 0, 7], diet('HALAL', false))).toEqual({ confirmed: 20, canBeMade: 0, likely: null, total: 20 })
    expect(breakdown([4, 9, 2], diet('SATTVIC', true))).toEqual({ confirmed: 4, canBeMade: 9, likely: 2, total: 15 })
    expect(breakdown(undefined, diet('SATTVIC', true))).toEqual({ confirmed: 0, canBeMade: 0, likely: 0, total: 0 })
  })

  it('offers diets with data, most dishes first', () => {
    const list = dietChoices(stats, [diet('SATTVIC', true), diet('HALAL', false), diet('KOSHER', false)])
    expect(list.map((d) => d.id)).toEqual(['HALAL', 'SATTVIC'])
  })
})

describe('detail tiles', () => {
  it('names the 1-degree tile by its south-west corner, west of Greenwich too', () => {
    expect(tileId(40.7128, -74.006)).toBe('40_-75')
    expect(tileId(40.999, -73.001)).toBe('40_-74')
    expect(tileId(42.0, -71.0)).toBe('42_-71')
  })
  it('lights tile rows the same way as the main cells', () => {
    const rows: Stats['cells']['rows'] = [[40.716, -74.004, 3, 1, { VEGAN: [1, 1, 2] }], [40.72, -74.004, 2, 0]]
    expect(cellsFromRows(rows, 'VEGAN')).toEqual([
      { lat: 40.716, lng: -74.004, value: 4, confirmedShare: 0.25 },
      { lat: 40.72, lng: -74.004, value: 0, confirmedShare: 0 },
    ])
    expect(cellsFromRows(rows, 'places').map((c) => c.value)).toEqual([3, 2])
  })
  it('rejects a tile file in the wrong shape', () => {
    expect(isDetailTile({ version: 1, deg: 0.004, tile: '40_-75', rows: [] })).toBe(true)
    expect(isDetailTile({ version: 2, deg: 0.004, tile: '40_-75', rows: [] })).toBe(false)
    expect(isDetailTile(null)).toBe(false)
  })
})

describe('dietsByCoverage', () => {
  it('lists every active and proposed diet, most places first, empty ones last by name', () => {
    const s = { diets: { VEGAN: { confirmed: 1, canBeMade: 0, likely: 0, places: 40 }, HALAL: { confirmed: 2, canBeMade: 0, likely: null, places: 90 } } } as unknown as Stats
    const list = [diet('VEGAN', true), diet('HALAL', false), diet('KOSHER', false), { ...diet('ITAL', false), status: 'proposed' }, { ...diet('OLD', true), status: 'retired' }]
    expect(dietsByCoverage(s, list).map((r) => [r.info.id, r.places])).toEqual([['HALAL', 90], ['VEGAN', 40], ['ITAL', 0], ['KOSHER', 0]])
  })
})
