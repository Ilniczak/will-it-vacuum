// What lies over the plan while somebody works on it: the outline of the chosen thing, its handles, its measures, and the lines things click
// onto. All of it is in pixels, so that a handle is as big on a small screen as on a large one.
import { outline, piece } from '../plan/furniture.js'
import { DOCK, HALF } from '../plan/plan.js'
import { MARGIN } from '../world.js'
import { pathOf } from './drawing.js'
import { areaOf, cornersOf, insideLength, outlineOf } from './shape.js'
import { clearances, sizable } from './things.js'

const n = (v) => +v.toFixed(1),
  middle = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]

/** Returns { html, handles, taken }: `handles` is what a hand can take hold of, `taken` the boxes where no room name should stand. */
export function overlay(board, desk, say) {
  const { plan, sel, sketch, line, touch } = desk,
    { k } = board.view,
    out = [],
    handles = [],
    taken = []

  // ---------- the pens ----------
  const at = (p) => board.toScreen(p).map(n),
    path = (kind, points, end = '') =>
      out.push(`<path class="${kind}" d="M${points.map((p) => at(p).join(' ')).join('L')}${end}"/>`),
    ring = (points) => path('chosen', points, 'Z')
  function pill([x, y], text, kind = '') {
    const w = text.length * 6.9 + 12
    taken.push([x - w / 2, y - 10, x + w / 2, y + 10])
    out.push(
      `<g class="pill ${kind}" transform="translate(${n(x)} ${n(y)})"><rect x="${n(-w / 2)}" y="-10" width="${n(w)}" height="20" rx="4"/><text y="4.5">${text}</text></g>`
    )
  }
  const keep = (id, [x, y], data, turn = 0) => handles.push({ id, x, y, data, turn })
  function dot(id, p, data, kind = 'grip') {
    const [x, y] = at(p)
    keep(id, [x, y], data)
    out.push(`<circle class="${kind}" cx="${x}" cy="${y}" r="${touch ? 9 : 6}"/>`)
  }
  function bar(id, p, data, turn) {
    const [x, y] = at(p)
    keep(id, [x, y], data, turn)
    out.push(
      `<rect class="grip" x="-10" y="-4" width="20" height="8" rx="4" transform="translate(${x} ${y}) rotate(${turn})"/>`
    )
  }

  // ---------- one for each kind of thing ----------
  const chosen = {
    room(i) {
      const { rects } = plan.rooms[i],
        edges = outlineOf(rects)
      out.push(
        `<path class="chosen" d="${pathOf(rects.map(([a, b, c, d]) => [...board.toScreen([a, b]), ...board.toScreen([c, d])]))}"/>`
      )
      // Measures go inside, or behind the wall when the name needs the little room there is.
      const span = (axis) => (Math.max(...rects.map((r) => r[2 + axis])) - Math.min(...rects.map((r) => r[axis]))) * k,
        cramped = span(0) < 150 || span(1) < 100,
        off = (px) => (cramped ? -(0.3 * k + px / 2) : px)
      const measured = edges.length === 4 ? edges.filter((e) => e.side < 0) : edges // opposite walls of a plain room are equally long
      for (const e of measured) {
        const long = insideLength(rects, e)
        if (long * k < 54) continue
        const m = (e.from + e.to) / 2,
          [x, y] = board.toScreen(e.axis ? [m, e.at] : [e.at, m])
        pill(e.axis ? [x, y - e.side * off(26)] : [x - e.side * off(cramped ? 60 : 38), y], say.metres(long))
      }
      for (const e of edges) {
        if ((e.to - e.from) * k < 44) continue
        const m = (e.from + e.to) / 2
        bar('edge', e.axis ? [m, e.at] : [e.at, m], e, e.axis ? 0 : 90)
      }
      for (const c of cornersOf(edges)) dot('corner', [c.x, c.y], c)
    },

    furniture(i) {
      const { type } = plan.furniture[i],
        p = piece(plan.furniture[i]),
        corners = outline(p)
      ring(corners)
      spaces(i)
      if (sizable(type) && Math.min(...p.size) * k > 18)
        [
          [0, -1],
          [1, 0],
          [0, 1],
          [-1, 0]
        ].forEach((side, q) =>
          bar('stretch', middle(corners[q], corners[(q + 1) % 4]), side, p.rot + (side[0] ? 90 : 0))
        )
      if (p.low === 'round') return
      // The turning handle stands off a corner, so that it covers neither the sides nor the measures.
      const far = (touch ? 34 : 22) * Math.SQRT1_2,
        a = (p.rot * Math.PI) / 180,
        [x, y] = board.toScreen(corners[2]),
        [hx, hy] = [x + (Math.cos(a) - Math.sin(a)) * far, y + (Math.sin(a) + Math.cos(a)) * far].map(n)
      taken.push([hx - 12, hy - 12, hx + 12, hy + 12])
      out.push(`<path class="stem" d="M${n(x)} ${n(y)}L${hx} ${hy}"/>`)
      keep('turn', [hx, hy])
      out.push(`<circle class="grip turn" cx="${hx}" cy="${hy}" r="${touch ? 9 : 6}"/>`)
    },

    opening(i) {
      const o = board.doors.find((q) => q.index === i)
      if (!o) {
        const [x, y] = at(plan.openings[i].at)
        return out.push(`<circle class="chosen" cx="${x}" cy="${y}" r="${n(0.2 * k)}"/>`)
      }
      const h = o.w / 2,
        v = o.t / 2,
        to = (a, b) => [o.at[0] + o.ux * a - o.uy * b, o.at[1] + o.uy * a + o.ux * b],
        [x, y] = board.toScreen(o.at),
        far = v * k + 18
      ring([to(-h, -v), to(h, -v), to(h, v), to(-h, v)])
      pill([x + o.uy * far * (o.uy ? 1.4 : 1), y - Math.abs(o.ux) * far], say.cm(o.w))
      for (const end of [-1, 1]) dot('width', to(end * h, 0), end)
    },

    wall(i) {
      const { from, to } = plan.walls[i],
        [x, y] = board.toScreen(middle(from, to))
      path('chosen', [from, to])
      pill([x, y - 20], say.metres(Math.hypot(to[0] - from[0], to[1] - from[1])))
      dot('end', from, 'from')
      dot('end', to, 'to')
    },

    dock() {
      const { dock } = desk
      if (dock) ring(outline({ at: dock.at, size: DOCK.map((v) => v + 0.06), rot: dock.heading - 90 }))
    }
  }

  /** How much room there is on each side of a piece. */
  function spaces(i) {
    // The mark of a finding says the same already.
    const marks = desk.busy ? [] : (desk.verdict?.findings || []).filter((f) => f.at).map((f) => at(f.at)),
      said = (x, y) => marks.some((m) => Math.abs(m[0] - x) < 62 && m[1] - y < 24 && y - m[1] < 14)
    for (const c of clearances(plan, i)) {
      const long = c.gap * k,
        tight = c.gap < 2 * (desk.robot.radius + MARGIN) // too narrow for the check beside the plan as well
      if (long < 26) continue
      const ends = [c.from, c.to].map((v) => (c.axis ? [c.across, v] : [v, c.across])),
        [x, y] = middle(...ends.map(at)),
        fits = c.axis || long > 60
      path(`gap${tight ? ' tight' : ''}`, ends)
      if ((fits || tight) && !said(x, y)) pill([x, fits ? y : y - 16], say.cm(c.gap), tight ? 'tight' : 'faint')
    }
  }

  // ---------- what the hand is doing right now ----------
  function guides() {
    const [w, h] = board.size
    for (const [axis, v] of desk.guides) {
      const [x, y] = at([v, v])
      out.push(`<path class="guide" d="${axis ? `M0 ${y}H${n(w)}` : `M${x} 0V${n(h)}`}"/>`)
    }
  }
  function newRoom() {
    const [a, b, c, d] = sketch.rect,
      [x0, y0] = board.toScreen([a, b]),
      [x1, y1] = board.toScreen([c, d]),
      [x, y] = [(x0 + x1) / 2, (y0 + y1) / 2],
      [wide, deep] = [c - a - 2 * HALF, d - b - 2 * HALF]
    if (wide <= 0 || deep <= 0) return
    pill([x, y0 - 16], say.metres(wide))
    pill([x0 - 30, y], say.metres(deep))
    if (x1 - x0 > 60 && y1 - y0 > 40) pill([x, y], say.square(areaOf([sketch.rect])))
  }
  function ruler() {
    const ends = [line.from, line.to].map(at),
      [x, y] = middle(...ends)
    path('ruler', [line.from, line.to])
    for (const [cx, cy] of ends) out.push(`<circle class="end" cx="${cx}" cy="${cy}" r="5"/>`)
    if (line.text) pill([x, y - 18], line.text)
  }

  guides()
  if (sketch) newRoom()
  if (line) ruler()
  if (sel) chosen[sel.kind](sel.i)
  return { html: out.join(''), handles, taken }
}
