// The drawing board: an SVG with the plan on a cutting mat. It knows how to show things and where they are on the screen, and nothing
// about what a click means (see hands.js).
import { FURNITURE } from '../plan/furniture.js'
import { HALF, expand } from '../plan/plan.js'
import { dockMark, maskPath, openingMark, paperPath, pathOf, wallPath } from './drawing.js'
import { overlay } from './overlay.js'
import { clamp, covers } from './shape.js'
import { symbol } from './symbols.js'
import { boxOf, joins } from './things.js'

const NS = 'http://www.w3.org/2000/svg',
  n = (v) => +v.toFixed(1),
  LAYERS = [
    'ground',
    'picture',
    'sheet',
    'rooms',
    'reach',
    'rugs',
    'things',
    'solid',
    'openings',
    'extra',
    'dock',
    'ghost'
  ],
  FLAT = LAYERS.slice(1) // drawn in metres; the rest is drawn in pixels
const ZOOM = [12, 420]

const escape = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)
const keyOf = (sel) => (sel ? `${sel.kind}:${sel.i}` : '')

export class Board {
  constructor(svg) {
    this.svg = svg
    this.view = { k: 80, x: 0, y: 0 } // pixels per metre, and where the plan's [0, 0] is on the screen
    this.layers = {}
    this.memo = {}
    for (const name of [...LAYERS, 'names', 'marks', 'hand']) {
      const g = document.createElementNS(NS, 'g')
      g.setAttribute('class', name)
      svg.append(g)
      this.layers[name] = g
    }
    this.handles = []
  }

  // ---------- where things are ----------
  get size() {
    const { width, height } = this.svg.getBoundingClientRect()
    return [width, height]
  }
  toPlan({ clientX, clientY }) {
    const r = this.svg.getBoundingClientRect()
    return [(clientX - r.left - this.view.x) / this.view.k, (clientY - r.top - this.view.y) / this.view.k]
  }
  toScreen([x, y]) {
    return [x * this.view.k + this.view.x, y * this.view.k + this.view.y]
  }
  /** Shows a stretch of the plan in the free middle of the board. */
  frame([x0, y0, x1, y1], { left, top, right, bottom }) {
    const [w, h] = this.size,
      free = [Math.max(80, w - left - right), Math.max(80, h - top - bottom)],
      k = clamp(Math.min(free[0] / (x1 - x0), free[1] / (y1 - y0)), ZOOM[0], 130)
    this.view = { k, x: left + free[0] / 2 - ((x0 + x1) / 2) * k, y: top + free[1] / 2 - ((y0 + y1) / 2) * k }
  }
  zoom(factor, client) {
    const v = this.view,
      r = this.svg.getBoundingClientRect(),
      at = client ? [client[0] - r.left, client[1] - r.top] : [r.width / 2, r.height / 2],
      k = clamp(v.k * factor, ...ZOOM)
    this.view = { k, x: at[0] - ((at[0] - v.x) * k) / v.k, y: at[1] - ((at[1] - v.y) * k) / v.k }
  }
  pan(dx, dy) {
    this.view = { ...this.view, x: this.view.x + dx, y: this.view.y + dy }
  }

  // ---------- drawing ----------
  _set(name, html) {
    if (this.memo[name] === html) return
    this.memo[name] = html
    this.layers[name].innerHTML = html
  }

  // One element per thing, kept between drawings so that the keyboard focus stays where it is.
  _list(name, items, sel) {
    const g = this.layers[name],
      have = new Map([...g.children].map((e) => [e.dataset.key, e]))
    items.forEach(({ key, html, title }, i) => {
      let e = have.get(key)
      if (!e) {
        e = document.createElementNS(NS, 'g')
        e.dataset.key = key
        e.setAttribute('tabindex', '0')
        e.setAttribute('role', 'button')
      }
      have.delete(key)
      if (e.html !== html) e.innerHTML = e.html = html
      if (e.title !== title) e.setAttribute('aria-label', (e.title = title))
      e.setAttribute('aria-pressed', String(key === sel))
      if (g.children[i] !== e) g.insertBefore(e, g.children[i] || null)
    })
    for (const e of have.values()) e.remove()
  }

  /**
   * @param s    the desk: what is in the plan, what is chosen, what is in hand
   * @param say  what things are called and how numbers are written, for labels and screen readers
   */
  draw(s, say) {
    const { plan, sel } = s,
      flat = expand(plan),
      doors = (this.doors = joins(plan, flat)),
      key = keyOf(sel),
      { k, x, y } = this.view
    this.svg.classList.toggle('tracing', !!s.picture?.url)
    for (const name of FLAT) this.layers[name].setAttribute('transform', `matrix(${k} 0 0 ${k} ${x} ${y})`)
    this._ground()
    const p = s.picture
    this._set(
      'picture',
      p?.url
        ? `<image href="${p.url}" x="${p.x}" y="${p.y}" width="${p.w * p.scale}" height="${p.h * p.scale}" opacity="${p.strength}"/>`
        : ''
    )
    const paper = plan.rooms.length ? paperPath(flat.walls) : ''
    this._set('sheet', `<path class="under" d="${paper}"/><path class="paper" d="${paper}"/>`)
    this._list(
      'rooms',
      plan.rooms.map((r, i) => ({
        key: `room:${i}`,
        html: `<path class="floor ${r.floor}" d="${pathOf(r.rects)}"/><path class="texture ${r.floor}" d="${pathOf(r.rects)}"/>`,
        title: say.room(i)
      })),
      key
    )
    this._set('reach', s.verdict?.hatch ? `<path class="hatch" d="${s.verdict.hatch}"/>` : '')
    const pieces = plan.furniture.map((f, i) => ({
      key: `furniture:${i}`,
      html: symbol(f),
      title: say.furniture(i),
      flat: FURNITURE[f.type].low === 'flat'
    }))
    this._list(
      'rugs',
      pieces.filter((q) => q.flat),
      key
    )
    this._list(
      'things',
      pieces.filter((q) => !q.flat),
      key
    )
    this._set(
      'solid',
      `<path class="walls" d="${wallPath(flat.walls.slice(0, flat.walls.length - (plan.walls?.length || 0)))}"/>`
    )
    const seated = new Map(doors.map((o) => [o.index, o]))
    this._list(
      'openings',
      plan.openings.map((o, i) => ({
        key: `opening:${i}`,
        html: seated.has(i)
          ? openingMark(seated.get(i))
          : `<circle class="astray" cx="${o.at[0]}" cy="${o.at[1]}" r="0.14"/>`,
        title: say.opening(i)
      })),
      key
    )
    this._list(
      'extra',
      (plan.walls || []).map((w, i) => ({
        key: `wall:${i}`,
        html: `<path class="walls" d="${wallPath([{ ...flat.walls[flat.walls.length - plan.walls.length + i] }])}"/>`,
        title: say.wall(i)
      })),
      key
    )
    this._list('dock', s.dock ? [{ key: 'dock:0', html: dockMark(s.dock, s.robot), title: say.dock() }] : [], key)
    this._set('ghost', this._ghost(s))
    this._marks(s, say)
    const over = overlay(this, s, say)
    this._set('hand', over.html)
    this.handles = over.handles
    this._names(s, over.taken, say)
  }

  // A line every metre and a finer one every ten centimetres, like on a cutting mat.
  _ground() {
    const { k, x, y } = this.view,
      [w, h] = this.size,
      lines = (step) => {
        let d = ''
        for (let v = ((x % step) + step) % step; v < w; v += step) d += `M${n(v)} 0V${n(h)}`
        for (let v = ((y % step) + step) % step; v < h; v += step) d += `M0 ${n(v)}H${n(w)}`
        return d
      },
      fine = clamp((k - 40) / 60, 0, 1)
    this._set(
      'ground',
      `${fine ? `<path class="fine" opacity="${n(fine)}" d="${lines(k / 10)}"/>` : ''}<path class="metre" d="${lines(k)}"/>`
    )
  }

  _ghost({ ghost, sketch }) {
    if (sketch) {
      const [a, b, c, d] = sketch.rect
      return `<rect class="sketch${sketch.ok ? '' : ' bad'}" x="${a}" y="${b}" width="${c - a}" height="${d - b}"/>`
    }
    if (!ghost) return ''
    if (ghost.opening) return `<g class="openings">${openingMark(ghost)}</g>`
    if (ghost.wall) return `<path class="walls" d="${wallPath([{ ...ghost.wall, openings: [] }])}"/>`
    return `<g class="things">${symbol(ghost.item)}</g>`
  }

  // Room names stand where there is the most free floor, clear of furniture, inner walls and measures.
  _names({ plan, sel, busy }, taken, say) {
    const { k, x: x0, y: y0 } = this.view,
      boxes = [
        ...plan.furniture.map(boxOf),
        ...(plan.walls || []).map(({ from: [a, b], to: [c, d], t }) => [
          Math.min(a, c) - t / 2,
          Math.min(b, d) - t / 2,
          Math.max(a, c) + t / 2,
          Math.max(b, d) + t / 2
        ]),
        ...taken.map(([a, b, c, d]) => [(a - x0) / k, (b - y0) / k, (c - x0) / k, (d - y0) / k])
      ]
    this._set(
      'names',
      plan.rooms
        .map((r, i) => {
          const { name, area } = say.floor(i),
            wide = Math.max(name.length * 7.6, 48) / k + 2 * HALF, // rooms reach to the middle of their walls, names do not
            tall = 36 / k + 2 * HALF,
            spot = freest(r.rects, boxes, wide, tall)
          if (!spot) return ''
          const [x, y] = this.toScreen(spot),
            on = sel?.kind === 'room' && sel.i === i
          return `<g class="${on ? 'on' : ''}${busy && !on ? ' quiet' : ''}" transform="translate(${n(x)} ${n(y)})"><text y="-2">${escape(name)}</text><text class="area" y="14">${area}</text></g>`
        })
        .join('')
    )
  }

  // The gaps that are too narrow, with their width.
  _marks({ verdict, spot, busy }, say) {
    this._set(
      'marks',
      (verdict?.findings || [])
        .filter((f) => f.kind === 'gap')
        .map((f) => {
          const [x, y] = this.toScreen(f.at),
            text = say.cm(f.gap),
            w = text.length * 7.2 + 14
          return `<g class="${spot && spot[0] === f.at[0] && spot[1] === f.at[1] ? 'on' : ''}${busy ? ' quiet' : ''}" transform="translate(${n(x)} ${n(y)})"><circle class="ring" r="9"/><circle r="3.5"/><g transform="translate(0 -23)"><rect x="${n(-w / 2)}" y="-11" width="${n(w)}" height="22" rx="4"/><text y="4.5">${text}</text></g></g>`
        })
        .join('')
    )
  }

  /** The handle under a point of the screen, if there is one. */
  handleAt({ clientX, clientY }, reach) {
    const r = this.svg.getBoundingClientRect(),
      x = clientX - r.left,
      y = clientY - r.top
    let best = null
    for (const h of this.handles) {
      const d = Math.hypot(h.x - x, h.y - y)
      if (d <= reach && (!best || d < best.d)) best = { ...h, d }
    }
    return best
  }

  focus(sel) {
    ;(sel && this.svg.querySelector(`[data-key="${keyOf(sel)}"]`))?.focus({ preventScroll: true })
  }
}

/** Remembers the unreachable floor as a path, so that it is not worked out again for every frame. */
export const withHatch = (verdict) =>
  verdict.mask ? { ...verdict, hatch: maskPath(verdict.mask, verdict.grid), mask: null } : verdict

// The middle of the emptiest spot of a room that a label of this size fits into.
function freest(rects, boxes, w, h) {
  let best = null
  const big = rects.reduce((a, b) => ((b[2] - b[0]) * (b[3] - b[1]) > (a[2] - a[0]) * (a[3] - a[1]) ? b : a)),
    [cx, cy] = [(big[0] + big[2]) / 2, (big[1] + big[3]) / 2]
  for (const [a, b, c, d] of rects)
    for (let i = 0; i <= 8; i++)
      for (let j = 0; j <= 8; j++) {
        const x = a + ((c - a) * (i + 1)) / 10,
          y = b + ((d - b) * (j + 1)) / 10,
          box = [x - w / 2, y - h / 2, x + w / 2, y + h / 2]
        if (![0, 2].every((p) => [1, 3].every((q) => covers(rects, box[p], box[q])))) continue
        let cost = Math.hypot(x - cx, y - cy) * 0.015
        for (const o of boxes)
          cost +=
            Math.max(0, Math.min(o[2], box[2]) - Math.max(o[0], box[0])) *
            Math.max(0, Math.min(o[3], box[3]) - Math.max(o[1], box[1]))
        if (!best || cost < best.cost) best = { cost, at: [x, y] }
      }
  return best?.at || (big[2] - big[0] > w * 0.8 ? [cx, cy] : null)
}
