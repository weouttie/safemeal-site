import './styles.css'
import { DETAIL_ZOOM, DotMap, type Outline } from './map'
import { usFrame } from './projection'
import { BASE_LAYERS, breakdown, cellsFromRows, cityValue, dietChoices, dietsByCoverage, isDietLayer, mapCells, mapCities, rankCities, unit, type Layer } from './layers'
import { contributeUrl } from './links'
import { ago } from './time'
import { isDetailTile, isStats, type Cell, type DietInfo, type Stats } from './stats'

// Where the numbers come from: the nightly file on WeOuttie's data CDN in a
// production build (fetched from there directly: the host cannot proxy it),
// the made-up sample in development. VITE_STATS_URL overrides both
// (e.g. VITE_STATS_URL=/data/sample-stats.json npm run build).
export const LIVE_STATS_URL = 'https://d2noutd99sicw7.cloudfront.net/stats.json'
const STATS_URL = import.meta.env.VITE_STATS_URL ?? (import.meta.env.DEV ? '/data/sample-stats.json' : LIVE_STATS_URL)

const fmt = (n: number) => n.toLocaleString('en-US')
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T

/** Builds an element with text only: data never becomes HTML. */
function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, ...kids: Array<Node | string>) {
  const e = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v)
  for (const k of kids) e.append(k)
  return e
}

/** land-dots.json stores runs per row: [lat, firstLng, lngStep, start, length, ...]. */
export function expandLandDots(file: { rows: number[][] }): Array<[number, number]> {
  const out: Array<[number, number]> = []
  for (const [lat, lng0, step, ...runs] of file.rows) {
    for (let r = 0; r + 1 < runs.length; r += 2) {
      for (let i = runs[r]; i < runs[r] + runs[r + 1]; i++) out.push([lat, lng0 + i * step])
    }
  }
  return out
}

interface State {
  layer: Layer
  city: string | null
}

async function load() {
  const [statsRes, dotsRes, dietsRes, outlineRes] = await Promise.all([fetch(STATS_URL), fetch('/data/land-dots.json'), fetch('/data/diets.json'), fetch('/data/outline.json')])
  if (!statsRes.ok) throw new Error(`stats ${statsRes.status}`)
  const stats: unknown = await statsRes.json()
  if (!isStats(stats)) throw new Error('The stats file is not in the expected format')
  const dots = expandLandDots((await dotsRes.json()) as { rows: number[][] })
  const diets = ((await dietsRes.json()) as { diets: DietInfo[] }).diets
  // The outline only adds shape; the map still works without it.
  const outline = outlineRes.ok ? ((await outlineRes.json().catch(() => undefined)) as Outline | undefined) : undefined
  return { stats, dots, diets, outline }
}

function start(stats: Stats, landDots: Array<[number, number]>, diets: DietInfo[], outline?: Outline) {
  const dietById = new Map(diets.map((d) => [d.id, d]))
  const choices = dietChoices(stats, diets)
  const state: State = { layer: 'places', city: stats.cities[0]?.id ?? null }
  const params = new URLSearchParams(location.search)
  const wantDiet = params.get('diet')?.toUpperCase()
  if (wantDiet && choices.some((d) => d.id === wantDiet)) state.layer = wantDiet
  const wantCity = params.get('city')
  if (wantCity && stats.cities.some((c) => c.id === wantCity)) state.city = wantCity

  $('sample-banner').hidden = !stats.sample
  const counted = new Date(stats.generatedAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })
  $('counted').textContent = `Counted ${counted} · stewarded by WeOuttie`
  $('map-updated').textContent = `Last updated ${counted} (${ago(stats.generatedAt)}) · refreshed every night`
  ;($('stats-link') as HTMLAnchorElement).href = STATS_URL

  const layerName = (l: Layer) => (l === 'places' ? 'Places' : l === 'menus' ? 'Menus' : dietById.get(l)?.name ?? l)
  const layerTotal = (l: Layer) => {
    if (l === 'places') return `${fmt(stats.totals.places)} places`
    if (l === 'menus') return `${fmt(stats.totals.menus)} menus`
    const t = stats.diets[l]
    const b = breakdown(t ? [t.confirmed, t.canBeMade, t.likely] : undefined, dietById.get(l))
    return `${fmt(b.total)} dishes · ${fmt(b.confirmed)} confirmed`
  }

  // Detail tiles: fetched for the area in view once zoomed in, kept for the visit.
  const detail = stats.detail
  const tileRows = new Map<string, Cell[]>()
  const tilesAsked = new Set<string>()
  const knownTiles = new Set(detail?.tiles ?? [])
  function pushDetail() {
    if (!detail) return
    map.setDetail(cellsFromRows([...tileRows.values()].flat(), state.layer), detail.deg, new Set(tileRows.keys()))
  }
  function loadTiles(v: { zoom: number; south: number; west: number; north: number; east: number }) {
    // Start a little before the switch so tiles are usually there when it happens.
    if (!detail || v.zoom < DETAIL_ZOOM * 0.6) return
    for (let lat = Math.floor(v.south); lat <= Math.floor(v.north); lat++) {
      for (let lng = Math.floor(v.west); lng <= Math.floor(v.east); lng++) {
        const id = `${lat}_${lng}`
        if (!knownTiles.has(id) || tilesAsked.has(id)) continue
        tilesAsked.add(id)
        fetch(new URL(`detail/${id}.json`, new URL(STATS_URL, location.href)))
          .then((r) => (r.ok ? r.json() : null))
          .then((t: unknown) => {
            if (!isDetailTile(t)) throw new Error(`detail tile ${id} is not in the expected format`)
            tileRows.set(id, t.rows)
            pushDetail()
          })
          .catch((err) => {
            // Leave the main cells showing there; allow another try in a minute.
            console.warn(err)
            setTimeout(() => tilesAsked.delete(id), 60_000)
          })
      }
    }
  }

  const map = new DotMap({
    canvas: $('map'),
    landDots,
    outline,
    cellDeg: stats.cells.deg,
    onViewport: loadTiles,
    onSelect: (id) => setCity(id, true),
    onView: (z) => ($('zoom-level').textContent = `${z.toFixed(1)}×`),
    onHover: (h) => {
      const tip = $('tooltip')
      if (!h) {
        tip.hidden = true
        return
      }
      $('coords').textContent = `LAT ${h.lat.toFixed(2)}°${h.lat >= 0 ? 'N' : 'S'}  LON ${Math.abs(h.lng).toFixed(2)}°${h.lng < 0 ? 'W' : 'E'}`
      if (!h.cell) {
        tip.hidden = true
        return
      }
      tip.replaceChildren(el('div', { class: 'mono' }, `${fmt(h.cell.value)} ${unit(state.layer, h.cell.value)}`), el('div', { class: 'small muted' }, layerName(state.layer)))
      if (h.cell.confirmedShare !== null) tip.append(el('div', { class: 'small' }, `${Math.round(h.cell.confirmedShare * 100)}% confirmed`))
      tip.style.left = `${h.x}px`
      tip.style.top = `${h.y}px`
      tip.hidden = false
    },
  })

  $('zoom-in').addEventListener('click', () => map.zoomBy(1.6))
  $('zoom-out').addEventListener('click', () => map.zoomBy(1 / 1.6))
  $('zoom-reset').addEventListener('click', () => map.reset())

  // Layer buttons and the diet list.
  const layerBox = $('layers')
  const dietBox = $('diet-list')
  const dietRows = dietsByCoverage(stats, diets)

  function renderLayers() {
    layerBox.replaceChildren(
      ...BASE_LAYERS.map((l) => {
        const b = el('button', { type: 'button', class: 'layer-btn', 'aria-pressed': String(l === state.layer) }, el('span', {}, layerName(l)), el('span', { class: 'mono small' }, layerTotal(l).split(' ')[0]))
        b.addEventListener('click', () => setLayer(l))
        return b
      }),
    )
    dietBox.replaceChildren(
      ...dietRows.map(({ info, places }) => {
        const on = info.id === state.layer
        const attrs: Record<string, string> = { type: 'button', class: 'layer-btn', 'aria-pressed': String(on) }
        if (places === 0) {
          attrs.disabled = ''
          attrs['aria-label'] = `${info.name}: no places yet`
        }
        const b = el('button', attrs, el('span', {}, info.name), el('span', { class: 'mono small' }, places ? fmt(places) : 'none yet'))
        // Choosing the selected diet again turns it off and shows all places.
        if (places > 0) b.addEventListener('click', () => setLayer(state.layer === info.id ? 'places' : info.id))
        return b
      }),
    )
    // Keep the chosen diet in view inside the list, without scrolling the page.
    const sel = dietBox.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (sel && (sel.offsetTop < dietBox.scrollTop || sel.offsetTop + sel.offsetHeight > dietBox.scrollTop + dietBox.clientHeight)) {
      dietBox.scrollTop = sel.offsetTop - dietBox.clientHeight / 2
    }
  }

  function renderLegend() {
    const lg = $('legend')
    if (isDietLayer(state.layer)) {
      lg.replaceChildren(el('span', { class: 'cap' }, 'Mostly likely'), dotsRow(['#46509A', '#7F7A8F', '#BEAE96', '#FDE19D']), el('span', { class: 'cap' }, 'Mostly confirmed'))
    } else {
      lg.replaceChildren(el('span', { class: 'cap' }, 'Fewer'), dotsRow(['#1F275C', '#46509A', '#B89550', '#FDE19D']), el('span', { class: 'cap' }, 'More'))
    }
  }
  const dotsRow = (colors: string[]) => {
    const d = el('span', { class: 'dots' })
    for (const c of colors) {
      const s = el('span')
      s.style.background = c
      d.append(s)
    }
    return d
  }

  function renderRank() {
    const ranked = rankCities(stats, state.layer).slice(0, 7)
    const max = ranked[0] ? cityValue(ranked[0], state.layer) : 1
    $('rank-unit').textContent = isDietLayer(state.layer) ? 'dishes' : layerName(state.layer).toLowerCase()
    $('rank').replaceChildren(
      ...ranked.map((c) => {
        const v = cityValue(c, state.layer)
        const bar = el('span')
        bar.style.width = `${(v / max) * 100}%`
        const b = el('button', { type: 'button', 'aria-current': String(c.id === state.city) }, el('span', { class: 'line' }, el('span', { class: 'name' }, c.name), el('span', { class: 'mono cream' }, fmt(v))), el('span', { class: 'bar' }, bar))
        b.addEventListener('click', () => setCity(c.id, true))
        return el('li', {}, b)
      }),
    )
    if (!ranked.length) $('rank').append(el('li', { class: 'small muted' }, 'No city has dishes for this diet yet. Be the first.'))
  }

  function renderCity() {
    const panel = $('city-panel')
    const c = stats.cities.find((q) => q.id === state.city)
    if (!c) {
      panel.hidden = true
      return
    }
    const stat = (label: string, value: string) => el('div', { class: 'stat' }, el('span', { class: 'cap' }, label), el('span', { class: 'mono' }, value))
    const kids: Node[] = [el('div', { class: 'stat' }, el('span', { class: 'cap' }, c.region), el('h3', {}, c.name))]
    if (isDietLayer(state.layer)) {
      const info = dietById.get(state.layer)
      const b = breakdown(c.diets[state.layer], info)
      const split = (label: string, n: number | null, dim = false) =>
        el('div', { class: `split${dim ? ' dim' : ''}` }, el('span', { class: 'mono' }, n === null ? '—' : fmt(n)), el('span', { class: 'small' }, label))
      kids.push(
        el(
          'div',
          { class: 'diet-split' },
          split(`dishes ${info?.name ?? state.layer}`, b.confirmed),
          split('can be made on request', b.canBeMade),
          split(b.likely === null ? 'never guessed' : 'likely', b.likely, true),
        ),
      )
    } else {
      kids.push(stat('Places', fmt(c.places)), stat('Menus', fmt(c.menus)), stat('Contributors', c.contributors === null ? 'under 3' : fmt(c.contributors)), stat('Added, 30 days', `+${fmt(c.added30)}`))
    }
    const add = el('a', { class: 'pill', href: contributeUrl({ city: c.id, diet: isDietLayer(state.layer) ? state.layer : null }) }, `+ Add data in ${c.name}`)
    kids.push(el('div', { class: 'actions' }, add))
    panel.replaceChildren(...kids)
    panel.hidden = false
  }

  function renderContributeLinks() {
    const href = contributeUrl({ city: state.city, diet: isDietLayer(state.layer) ? state.layer : null })
    document.querySelectorAll<HTMLAnchorElement>('a[data-contribute]').forEach((a) => (a.href = href))
  }

  function refresh() {
    $('layer-name').textContent = layerName(state.layer)
    $('layer-total').textContent = layerTotal(state.layer)
    map.setData(mapCells(stats, state.layer), mapCities(stats, state.layer, fmt).map((c) => ({ ...c, label: `${fmt(c.value)}` })))
    if (tileRows.size) pushDetail()
    renderLayers()
    renderLegend()
    renderRank()
    renderCity()
    renderDietBars()
    renderContributeLinks()
    const q = new URLSearchParams()
    if (isDietLayer(state.layer)) q.set('diet', state.layer.toLowerCase())
    else if (state.layer !== 'places') q.set('layer', state.layer)
    if (state.city) q.set('city', state.city)
    history.replaceState(null, '', `${location.pathname}?${q}${location.hash}`)
  }

  function setLayer(l: Layer) {
    state.layer = l
    refresh()
  }

  function setCity(id: string, fly: boolean) {
    state.city = id
    map.select(id, fly)
    refresh()
  }

  // Totals strip.
  const t = stats.totals
  const total = (label: string, value: number, delta: number, cream = false) =>
    el('div', { class: 'total' }, el('span', { class: 'cap' }, label), el('span', { class: `mono big-num${cream ? ' cream' : ''}` }, fmt(value)), el('span', { class: 'mono small green' }, `▲ ${fmt(delta)} `, el('span', { class: 'muted' }, '30 days')))
  const confirmedAll = Object.values(stats.diets).reduce((a, d) => a + d.confirmed, 0)
  $('numbers').replaceChildren(
    total('Places', t.places, t.added30.places),
    total('Menus', t.menus, t.added30.menus),
    total('Dishes confirmed for a diet', confirmedAll, t.added30.confirmed, true),
    total('Fixes applied', t.fixes, t.added30.fixes),
    total('Contributors', t.contributors, t.added30.contributors),
  )

  // Dishes per diet: three-part bars; clicking one lights the map by it.
  function renderDietBars() {
    const rows = choices.slice(0, 12)
    const max = Math.max(1, ...rows.map((d) => { const x = stats.diets[d.id]; return x.confirmed + x.canBeMade + (x.likely ?? 0) }))
    $('diet-bars').replaceChildren(
      ...rows.map((d) => {
        const x = stats.diets[d.id]
        const b = breakdown([x.confirmed, x.canBeMade, x.likely], d)
        const seg = (cls: string, n: number) => {
          const s = el('span', { class: cls })
          s.style.width = `${(n / max) * 100}%`
          return s
        }
        const btn = el(
          'button',
          { type: 'button', class: 'diet-bar', 'aria-pressed': String(state.layer === d.id), 'aria-label': `${d.name}: ${fmt(b.confirmed)} confirmed, ${fmt(b.canBeMade)} can be made${b.likely === null ? '' : `, ${fmt(b.likely)} likely`}. Show on the map.` },
          el('span', { class: 'line' }, el('span', { class: 'name' }, d.name), el('span', { class: 'mono small' }, `${fmt(b.confirmed)} · ${fmt(b.canBeMade)} · ${b.likely === null ? '—' : fmt(b.likely)}`)),
          el('span', { class: 'track' }, seg('c', b.confirmed), seg('m', b.canBeMade), seg('l', b.likely ?? 0)),
        )
        btn.addEventListener('click', () => {
          setLayer(d.id)
          $('map-section').scrollIntoView()
        })
        return btn
      }),
    )
  }

  // Growth line.
  const months = stats.monthly
  if (months.length > 1) {
    const vals = months.map((m) => m.confirmed)
    const max = Math.max(1, ...vals)
    const pts = vals.map((v, i) => [8 + (i * 384) / (vals.length - 1), 148 - (v / max) * 120])
    const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ')
    const svg = $('growth')
    const ns = 'http://www.w3.org/2000/svg'
    const mk = (tag: string, attrs: Record<string, string>, text?: string) => {
      const e = document.createElementNS(ns, tag)
      for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v)
      if (text) e.textContent = text
      return e
    }
    const last = pts[pts.length - 1]
    svg.replaceChildren(
      mk('path', { d: 'M0 40H400M0 85H400M0 130H400', stroke: '#151B45' }),
      mk('path', { d: `${line} L392 148 L8 148 Z`, fill: '#FDE19D', 'fill-opacity': '0.12' }),
      mk('path', { d: line, fill: 'none', stroke: '#FDE19D', 'stroke-width': '2', 'stroke-linejoin': 'round' }),
      mk('circle', { cx: String(last[0]), cy: String(last[1]), r: '4', fill: '#FDE19D' }),
      mk('text', { x: '384', y: String(last[1] + 22), 'text-anchor': 'end', fill: '#FDE19D', 'font-size': '13', 'font-family': 'JetBrains Mono, monospace' }, fmt(vals[vals.length - 1])),
      mk('text', { x: '8', y: '166', fill: '#9C9EC4', 'font-size': '11', 'font-family': 'JetBrains Mono, monospace' }, months[0].month),
      mk('text', { x: '392', y: '166', 'text-anchor': 'end', fill: '#9C9EC4', 'font-size': '11', 'font-family': 'JetBrains Mono, monospace' }, months[months.length - 1].month),
    )
    svg.setAttribute('aria-label', `Dishes confirmed each month, ${fmt(vals[0])} in ${months[0].month} to ${fmt(vals[vals.length - 1])} in ${months[months.length - 1].month}`)
    if (vals[0] > 0) $('growth-note').textContent = `${(vals[vals.length - 1] / vals[0]).toFixed(1)}× since ${months[0].month}`
  }

  // Sources and evidence.
  const colors = ['#FDE19D', '#B89550', '#46509A', '#7FD6A4']
  const stack = el('div', { class: 'stack' })
  const src: Node[] = [stack]
  stats.sources.forEach((s, i) => {
    const seg = el('span')
    seg.style.width = `${(s.places / Math.max(1, stats.totals.places)) * 100}%`
    seg.style.background = colors[i % colors.length]
    stack.append(seg)
    const key = el('i')
    key.style.background = colors[i % colors.length]
    src.push(el('span', { class: 'key' }, key, s.label), el('span', { class: 'mono' }, fmt(s.places)))
  })
  $('sources').replaceChildren(...src)
  const ev = stats.evidence
  $('evidence').replaceChildren(
    el('span', {}, 'Owner statement'), el('span', { class: 'mono' }, fmt(ev.owner)),
    el('span', {}, 'Dated menu'), el('span', { class: 'mono' }, fmt(ev.menu)),
    el('span', {}, 'Visitors agree'), el('span', { class: 'mono' }, fmt(ev.visitors)),
  )

  // Open on all 50 states (Alaska and Hawaii in their insets).
  map.fit(usFrame())
  map.select(state.city, false)
  refresh()
}

load()
  .then(({ stats, dots, diets, outline }) => start(stats, dots, diets, outline))
  .catch((err: unknown) => {
    console.error(err)
    const box = document.querySelector('.map-box')
    box?.replaceChildren(el('div', { class: 'error' }, 'The numbers could not be loaded. Try again in a minute.'))
  })

// The (i) next to "Places" in the Diets card: a pop-up saying what the number counts.
// Hover shows it; a click (or Enter) pins it open until a click elsewhere or Escape.
const infoWrap = $('places-info-wrap')
const infoBtn = $('places-info-btn')
function setInfo(open: boolean) {
  infoWrap.classList.toggle('open', open)
  infoBtn.setAttribute('aria-expanded', String(open))
}
infoBtn.addEventListener('click', (e) => {
  e.stopPropagation()
  setInfo(!infoWrap.classList.contains('open'))
})
document.addEventListener('click', (e) => {
  if (!infoWrap.contains(e.target as Node)) setInfo(false)
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') setInfo(false)
})
