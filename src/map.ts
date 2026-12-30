// The dot map: a canvas you can zoom (wheel, pinch, buttons, keys) and drag.
// Dim dots are land; lit dots are map cells with data, brighter with more.
// It draws only aggregates from the stats file.
import { INSETS, insetRect, project, projectRaw, unproject, viewBounds, type Point } from './projection'
import { tileId } from './stats'

export interface MapCell {
  lat: number
  lng: number
  /** The value for the current layer. 0 cells are not drawn. */
  value: number
  /** Share of the value that is confirmed (0..1), drawn as the dot's colour; null = not a diet layer. */
  confirmedShare: number | null
}

export interface MapCity {
  id: string
  name: string
  lat: number
  lng: number
  value: number
  label: string
}

export interface Outline {
  us: number[][]
  states: number[][]
  /** [lat, lng, fade 1..9, ...] runs */
  neighbors: number[][]
}

export interface MapOptions {
  canvas: HTMLCanvasElement
  landDots: Array<[number, number]>
  /** public/data/outline.json: US rings, state lines, and fading Canada/Mexico runs. */
  outline?: Outline
  cellDeg: number
  onSelect: (cityId: string) => void
  onHover: (info: { lat: number; lng: number; cell: MapCell | null; x: number; y: number } | null) => void
  onView: (zoom: number) => void
  /** After each paint: the zoom and the lat/lng box in view (used to load detail tiles). */
  onViewport?: (v: { zoom: number; south: number; west: number; north: number; east: number }) => void
}

const INK = '#070A1F'
const LAND = '#28316E'
const LAND_FILL = '#121948'
const COAST = '#5560B0'
const STATE_LINE = '#2A336F'
const GRID = '#121842'
const CREAM = '#FDE19D'
const GOLD = '#B89550'
const BLUE = '#46509A'
const TEXT = '#F4F1E8'

const MIN_ZOOM = 1
const MAX_ZOOM = 200
/** From this zoom, loaded detail tiles replace the main cells in their area. */
export const DETAIL_ZOOM = 40

type Drawn = MapCell & Point & { tile: string }

export class DotMap {
  private ctx: CanvasRenderingContext2D
  private land: Point[]
  // Outline paths in world units, drawn with one transform per paint.
  private usPath: Path2D | null = null
  private statePath: Path2D | null = null
  private neighborPaths: Path2D[] = []
  private cells: Drawn[] = []
  private detailCells: Drawn[] = []
  private detailDeg = 0
  private detailTiles = new Set<string>()
  private detailMax = 1
  private cities: Array<MapCity & Point> = []
  private selected: string | null = null
  private maxValue = 1
  /** View: zoom and the projected point at the canvas centre. */
  private zoom = 1
  private cx = 0
  private cy = 0
  private base = 1
  private width = 0
  private height = 0
  private dpr = 1
  private pointers = new Map<number, { x: number; y: number }>()
  private drag: { x: number; y: number; cx: number; cy: number; moved: boolean } | null = null
  private pinch: { dist: number; zoom: number } | null = null
  private anim: number | null = null
  private frame: number | null = null
  private reduced = matchMedia('(prefers-reduced-motion: reduce)')
  private home = { lat: 41.2, lng: -74.6, zoom: 1 }

  constructor(private opts: MapOptions) {
    const ctx = opts.canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas is not available')
    this.ctx = ctx
    this.land = opts.landDots.map(([lat, lng]) => project(lat, lng))
    if (opts.outline) this.buildOutline(opts.outline)
    this.bind()
    new ResizeObserver(() => this.resize()).observe(opts.canvas)
    this.resize()
  }

  private buildOutline(o: Outline) {
    const line = (path: Path2D, pts: number[], close: boolean, proj: (lat: number, lng: number) => Point) => {
      for (let i = 0; i + 1 < pts.length; i += 2) {
        const p = proj(pts[i], pts[i + 1])
        if (i === 0) path.moveTo(p.x, p.y)
        else path.lineTo(p.x, p.y)
      }
      if (close) path.closePath()
    }
    this.usPath = new Path2D()
    for (const r of o.us) line(this.usPath, r, true, project)
    this.statePath = new Path2D()
    for (const l of o.states) line(this.statePath, l, false, project)
    // Canada and Mexico use the plain projection (no insets): one path per fade step.
    this.neighborPaths = Array.from({ length: 10 }, () => new Path2D())
    for (const run of o.neighbors) {
      for (let i = 0; i + 5 < run.length; i += 3) {
        const a = projectRaw(run[i], run[i + 1]), b = projectRaw(run[i + 3], run[i + 4])
        const path = this.neighborPaths[Math.min(run[i + 2], run[i + 5])]
        path.moveTo(a.x, a.y)
        path.lineTo(b.x, b.y)
      }
    }
  }

  /** Land fill, coasts, state lines, the fading neighbors and the inset frames. */
  private paintOutline(s: number) {
    const { ctx, width: w, height: h, dpr } = this
    ctx.save()
    ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * (w / 2 - this.cx * s), dpr * (h / 2 - this.cy * s))
    ctx.lineJoin = 'round'
    ctx.strokeStyle = COAST
    ctx.lineWidth = 1 / s
    for (let a = 1; a < this.neighborPaths.length; a++) {
      ctx.globalAlpha = (a / 9) * 0.9
      ctx.stroke(this.neighborPaths[a])
    }
    ctx.globalAlpha = 1
    if (this.usPath) {
      ctx.fillStyle = LAND_FILL
      ctx.fill(this.usPath, 'evenodd')
    }
    if (this.statePath) {
      ctx.strokeStyle = STATE_LINE
      ctx.lineWidth = 1 / s
      ctx.stroke(this.statePath)
    }
    if (this.usPath) {
      ctx.strokeStyle = COAST
      ctx.lineWidth = 1.3 / s
      ctx.stroke(this.usPath)
    }
    ctx.restore()

    // A thin frame and a name show that Alaska and Hawaii were moved.
    ctx.save()
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.strokeStyle = STATE_LINE
    ctx.setLineDash([3, 4])
    ctx.lineWidth = 1
    ctx.font = '10px "JetBrains Mono", ui-monospace, monospace'
    ctx.fillStyle = '#6F74A8'
    for (const i of INSETS) {
      const r = insetRect(i)
      const pad = 0.5
      const a = this.toScreen({ x: r.x0 - pad, y: r.y0 - pad }), b = this.toScreen({ x: r.x1 + pad, y: r.y1 + pad })
      if (b.x < 0 || b.y < 0 || a.x > w || a.y > h) continue
      ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y)
      ctx.fillText(i.name.toUpperCase(), a.x + 6, a.y + 14)
    }
    ctx.restore()
  }

  setData(cells: MapCell[], cities: MapCity[]) {
    this.cells = placeCells(cells, this.opts.cellDeg)
    this.cities = cities.map((c) => ({ ...c, ...project(c.lat, c.lng) }))
    this.maxValue = brightnessScale(this.cells)
    this.draw()
  }

  /** Finer cells for the tiles loaded so far; shown from DETAIL_ZOOM in place of the main cells there. */
  setDetail(cells: MapCell[], deg: number, tiles: Set<string>) {
    this.detailCells = placeCells(cells, deg)
    this.detailDeg = deg
    this.detailTiles = tiles
    this.detailMax = brightnessScale(this.detailCells)
    this.draw()
  }

  private get showDetail() {
    return this.zoom >= DETAIL_ZOOM && this.detailTiles.size > 0
  }

  /** Frames the given points (or keeps the current view when there are none). */
  fit(points: Array<{ lat: number; lng: number }>, animate = false) {
    if (!points.length) return
    const p = points.map((q) => project(q.lat, q.lng))
    const xs = p.map((q) => q.x), ys = p.map((q) => q.y)
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys)
    const spanX = Math.max(0.5, maxX - minX) * 1.15, spanY = Math.max(0.5, maxY - minY) * 1.25
    const zoom = Math.min(this.width / (spanX * this.base), this.height / (spanY * this.base))
    const c = unproject((minX + maxX) / 2, (minY + maxY) / 2)
    this.home = { lat: c.lat, lng: c.lng, zoom: clamp(zoom, MIN_ZOOM, MAX_ZOOM) }
    this.flyTo(c.lat, c.lng, this.home.zoom, animate)
  }

  reset() {
    this.flyTo(this.home.lat, this.home.lng, this.home.zoom, true)
  }

  select(cityId: string | null, fly: boolean) {
    this.selected = cityId
    const c = this.cities.find((q) => q.id === cityId)
    if (c && fly) this.flyTo(c.lat, c.lng, Math.max(this.zoom, this.home.zoom * 4.5), true)
    else this.draw()
  }

  zoomBy(f: number) {
    this.zoomAround(this.width / 2, this.height / 2, f, true)
  }

  panBy(dx: number, dy: number) {
    this.cx -= dx / (this.base * this.zoom)
    this.cy -= dy / (this.base * this.zoom)
    this.draw()
  }

  private resize() {
    const r = this.opts.canvas.getBoundingClientRect()
    this.dpr = Math.min(2, window.devicePixelRatio || 1)
    const firstSize = this.width === 0
    this.width = r.width
    this.height = r.height
    this.opts.canvas.width = Math.round(r.width * this.dpr)
    this.opts.canvas.height = Math.round(r.height * this.dpr)
    // One degree of latitude is `base` px at zoom 1: the whole contiguous US fits.
    this.base = Math.min(r.width / 62, r.height / 28)
    if (firstSize) {
      const c = project(this.home.lat, this.home.lng)
      this.cx = c.x
      this.cy = c.y
    }
    this.draw()
  }

  private toScreen(p: Point) {
    const s = this.base * this.zoom
    return { x: (p.x - this.cx) * s + this.width / 2, y: (p.y - this.cy) * s + this.height / 2 }
  }

  private toWorld(x: number, y: number): Point {
    const s = this.base * this.zoom
    return { x: (x - this.width / 2) / s + this.cx, y: (y - this.height / 2) / s + this.cy }
  }

  private zoomAround(x: number, y: number, f: number, animate: boolean) {
    const z = clamp(this.zoom * f, MIN_ZOOM, MAX_ZOOM)
    const before = this.toWorld(x, y)
    const s = this.base * z
    const cx = before.x - (x - this.width / 2) / s
    const cy = before.y - (y - this.height / 2) / s
    const c = unproject(cx, cy)
    this.flyTo(c.lat, c.lng, z, animate)
  }

  private flyTo(lat: number, lng: number, zoom: number, animate: boolean) {
    const target = project(lat, lng)
    if (this.anim) cancelAnimationFrame(this.anim)
    if (!animate || this.reduced.matches) {
      this.cx = target.x
      this.cy = target.y
      this.zoom = zoom
      this.opts.onView(this.zoom)
      this.draw()
      return
    }
    const from = { cx: this.cx, cy: this.cy, z: this.zoom }
    const start = performance.now()
    const dur = 650
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / dur)
      const e = 1 - Math.pow(1 - k, 3)
      // Zoom moves in log space so it feels even at every scale.
      this.zoom = Math.exp(Math.log(from.z) + (Math.log(zoom) - Math.log(from.z)) * e)
      this.cx = from.cx + (target.x - from.cx) * e
      this.cy = from.cy + (target.y - from.cy) * e
      this.opts.onView(this.zoom)
      this.draw()
      this.anim = k < 1 ? requestAnimationFrame(step) : null
    }
    this.anim = requestAnimationFrame(step)
  }

  private bind() {
    const cv = this.opts.canvas
    cv.addEventListener('wheel', (e) => {
      e.preventDefault()
      const r = cv.getBoundingClientRect()
      this.zoomAround(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * 0.0018), false)
    }, { passive: false })
    cv.addEventListener('dblclick', (e) => {
      const r = cv.getBoundingClientRect()
      this.zoomAround(e.clientX - r.left, e.clientY - r.top, 2, true)
    })
    cv.addEventListener('pointerdown', (e) => {
      cv.setPointerCapture(e.pointerId)
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (this.pointers.size === 1) this.drag = { x: e.clientX, y: e.clientY, cx: this.cx, cy: this.cy, moved: false }
      if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()]
        this.pinch = { dist: Math.hypot(a.x - b.x, a.y - b.y), zoom: this.zoom }
        this.drag = null
      }
    })
    cv.addEventListener('pointermove', (e) => {
      const r = cv.getBoundingClientRect()
      const x = e.clientX - r.left, y = e.clientY - r.top
      if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (this.pinch && this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()]
        const f = (this.pinch.zoom * Math.hypot(a.x - b.x, a.y - b.y) / this.pinch.dist) / this.zoom
        this.zoomAround((a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top, f, false)
        return
      }
      if (this.drag) {
        const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y
        if (!this.drag.moved && Math.hypot(dx, dy) > 4) {
          this.drag.moved = true
          cv.style.cursor = 'grabbing'
        }
        if (this.drag.moved) {
          const s = this.base * this.zoom
          this.cx = this.drag.cx - dx / s
          this.cy = this.drag.cy - dy / s
          this.draw()
          return
        }
      }
      const w = this.toWorld(x, y)
      const ll = unproject(w.x, w.y)
      this.opts.onHover({ ...ll, cell: this.cellAt(x, y), x, y })
    })
    const end = (e: PointerEvent) => {
      this.pointers.delete(e.pointerId)
      if (this.pointers.size < 2) this.pinch = null
      if (this.drag && !this.drag.moved && e.type === 'pointerup') {
        const r = cv.getBoundingClientRect()
        const hit = this.cityAt(e.clientX - r.left, e.clientY - r.top)
        if (hit) this.opts.onSelect(hit.id)
      }
      this.drag = null
      cv.style.cursor = 'grab'
    }
    cv.addEventListener('pointerup', end)
    cv.addEventListener('pointercancel', end)
    cv.addEventListener('pointerleave', () => this.opts.onHover(null))
    cv.addEventListener('keydown', (e) => {
      const step = 80
      const keys: Record<string, () => void> = {
        '+': () => this.zoomBy(1.6), '=': () => this.zoomBy(1.6), '-': () => this.zoomBy(1 / 1.6),
        ArrowLeft: () => this.panBy(step, 0), ArrowRight: () => this.panBy(-step, 0),
        ArrowUp: () => this.panBy(0, step), ArrowDown: () => this.panBy(0, -step), '0': () => this.reset(),
      }
      const fn = keys[e.key]
      if (fn) {
        e.preventDefault()
        fn()
      }
    })
  }

  private cityAt(x: number, y: number) {
    let best: (MapCity & Point) | null = null
    let bestD = 22
    for (const c of this.cities) {
      const p = this.toScreen(c)
      const d = Math.hypot(p.x - x, p.y - y)
      if (d < bestD) {
        bestD = d
        best = c
      }
    }
    return best
  }

  private cellAt(x: number, y: number): MapCell | null {
    const w = this.toWorld(x, y)
    const ll = unproject(w.x, w.y)
    const detail = this.showDetail && this.detailTiles.has(tileId(ll.lat, ll.lng))
    const d = detail ? this.detailDeg : this.opts.cellDeg
    const lat = Math.floor(ll.lat / d) * d, lng = Math.floor(ll.lng / d) * d
    return (detail ? this.detailCells : this.cells).find((c) => Math.abs(c.lat - lat) < d / 4 && Math.abs(c.lng - lng) < d / 4) ?? null
  }

  private draw() {
    if (this.frame !== null) return
    this.frame = requestAnimationFrame(() => {
      this.frame = null
      this.paint()
    })
  }

  private paint() {
    const { ctx, width: w, height: h } = this
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    ctx.fillStyle = INK
    ctx.fillRect(0, 0, w, h)
    const s = this.base * this.zoom

    // Graticule every degree (every 0.1 degree once zoomed far in).
    const g = this.zoom > 12 ? 0.1 : this.zoom > 4 ? 0.5 : 1
    ctx.strokeStyle = GRID
    ctx.lineWidth = 1
    ctx.beginPath()
    const tl = this.toWorld(0, 0), br = this.toWorld(w, h)
    for (let x = Math.floor(tl.x / g) * g; x <= br.x; x += g) {
      const sx = (x - this.cx) * s + w / 2
      ctx.moveTo(sx, 0)
      ctx.lineTo(sx, h)
    }
    for (let y = Math.floor(tl.y / g) * g; y <= br.y; y += g) {
      const sy = (y - this.cy) * s + h / 2
      ctx.moveTo(0, sy)
      ctx.lineTo(w, sy)
    }
    ctx.stroke()

    this.paintOutline(s)

    // Land dots stay a few px wide at any zoom so the map reads as dots.
    const landR = clamp(0.035 * s, 0.8, 2.6)
    ctx.fillStyle = LAND
    ctx.beginPath()
    for (const p of this.land) {
      const x = (p.x - this.cx) * s + w / 2, y = (p.y - this.cy) * s + h / 2
      if (x < -4 || y < -4 || x > w + 4 || y > h + 4) continue
      ctx.moveTo(x + landR, y)
      ctx.arc(x, y, landR, 0, Math.PI * 2)
    }
    ctx.fill()

    // Data cells. Zoomed in, the detail tiles in view replace the main cells over their area.
    if (this.showDetail) {
      this.paintCells(this.cells.filter((c) => !this.detailTiles.has(c.tile)), this.opts.cellDeg, this.maxValue, s)
      this.paintCells(this.detailCells, this.detailDeg, this.detailMax, s)
    } else {
      this.paintCells(this.cells, this.opts.cellDeg, this.maxValue, s)
    }

    // Cities: no marker of their own (the data dots show where they are); labels for the biggest, or all once zoomed in.
    const ranked = [...this.cities].sort((a, b) => b.value - a.value)
    const labelled = new Set(ranked.slice(0, this.zoom > this.home.zoom * 2 ? 99 : 5).map((c) => c.id))
    ctx.font = '600 13px "Plus Jakarta Sans", system-ui, sans-serif'
    // Labels never overlap: the selected city claims its spot first, then the biggest.
    const taken: Array<{ x: number; y: number; w: number; h: number }> = []
    const order = [...ranked].sort((a, b) => Number(b.id === this.selected) - Number(a.id === this.selected))
    const showLabel = new Set<string>()
    for (const c of order) {
      if (c.id !== this.selected && !labelled.has(c.id)) continue
      const p = this.toScreen(c)
      const box = { x: p.x + LABEL_GAP - 2, y: p.y - 16, w: Math.max(ctx.measureText(c.name).width, c.label.length * 7.5) + 4, h: 34 }
      if (taken.some((t) => box.x < t.x + t.w && t.x < box.x + box.w && box.y < t.y + t.h && t.y < box.y + box.h)) continue
      taken.push(box)
      showLabel.add(c.id)
    }
    for (const c of ranked) {
      const p = this.toScreen(c)
      if (p.x < -40 || p.y < -40 || p.x > w + 40 || p.y > h + 40) continue
      const on = c.id === this.selected
      if (showLabel.has(c.id)) {
        const lx = p.x + LABEL_GAP
        ctx.lineWidth = 4
        ctx.strokeStyle = INK
        ctx.font = '600 13px "Plus Jakarta Sans", system-ui, sans-serif'
        ctx.strokeText(c.name, lx, p.y - 2)
        ctx.fillStyle = on ? CREAM : TEXT
        ctx.fillText(c.name, lx, p.y - 2)
        ctx.font = '500 12px "JetBrains Mono", ui-monospace, monospace'
        ctx.strokeText(c.label, lx, p.y + 14)
        ctx.fillStyle = CREAM
        ctx.fillText(c.label, lx, p.y + 14)
      }
    }

    if (this.opts.onViewport) {
      for (const b of viewBounds(tl.x, tl.y, br.x, br.y)) this.opts.onViewport({ zoom: this.zoom, ...b })
    }
  }

  /** Glow first (additive), then the dot; brighter and bigger with more. */
  private paintCells(cells: Drawn[], deg: number, max: number, s: number) {
    const { ctx, width: w, height: h } = this
    // Dots keep a gap between them at any zoom; the glow fades once dots are far
    // enough apart to read on their own, so zooming in never turns into a haze.
    const spacing = deg * s
    const cellR = clamp(spacing * 0.42, 1.6, Math.max(1.6, spacing * 0.3))
    const glow = clamp(1 - (spacing - 4) / 6, 0, 1)
    ctx.globalCompositeOperation = 'lighter'
    for (const c of glow > 0 ? cells : []) {
      const x = (c.x - this.cx) * s + w / 2, y = (c.y - this.cy) * s + h / 2
      if (x < -30 || y < -30 || x > w + 30 || y > h + 30) continue
      const k = Math.min(1, Math.sqrt(c.value / max))
      if (k < 0.35) continue
      ctx.globalAlpha = 0.16 * k * glow
      ctx.fillStyle = CREAM
      ctx.beginPath()
      ctx.arc(x, y, cellR * (2 + 3 * k), 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalCompositeOperation = 'source-over'
    for (const c of cells) {
      const x = (c.x - this.cx) * s + w / 2, y = (c.y - this.cy) * s + h / 2
      if (x < -10 || y < -10 || x > w + 10 || y > h + 10) continue
      const k = Math.min(1, Math.sqrt(c.value / max))
      ctx.globalAlpha = 0.45 + 0.55 * k
      ctx.fillStyle = c.confirmedShare === null ? (k > 0.66 ? CREAM : k > 0.33 ? GOLD : BLUE) : mix(BLUE, CREAM, c.confirmedShare)
      ctx.beginPath()
      ctx.arc(x, y, cellR * (0.55 + 0.6 * k), 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1
  }
}

/** Cells with a value, placed at their centre and tagged with their tile. */
function placeCells(cells: MapCell[], deg: number): Drawn[] {
  return cells
    .filter((c) => c.value > 0)
    .map((c) => ({ ...c, ...project(c.lat + deg / 2, c.lng + deg / 2), tile: tileId(c.lat + deg / 2, c.lng + deg / 2) }))
}

/** Brightness scale: the 98th percentile, so one huge cell doesn't dim the rest. */
function brightnessScale(cells: MapCell[]): number {
  const sorted = cells.map((c) => c.value).sort((a, b) => a - b)
  return Math.max(1, sorted[Math.floor(sorted.length * 0.98)] ?? 1)
}

// Labels sit just right of the city's point.
const LABEL_GAP = 10

function clamp(v: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, v))
}

/** Blends two #rrggbb colours: t=0 gives a, t=1 gives b. */
export function mix(a: string, b: string, t: number): string {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16))
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16))
  const k = clamp(t, 0, 1)
  return '#' + pa.map((v, i) => Math.round(v + (pb[i] - v) * k).toString(16).padStart(2, '0')).join('')
}
