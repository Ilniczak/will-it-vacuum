// The flat as a drawing on A4 to a true scale: print it at 100% and a ruler works on it.
import { ROBOT } from '../../spec.js'
import { place } from '../furniture.js'
import { HALF, INNER, label, roomAt } from '../plan.js'
import { wallPieces } from '../walls.js'
import { shapes } from './shapes.js'
import { esc } from './xml.js'

const TEXT = {
  en: {
    scale: 'Scale 1:$ on A4',
    floor: 'Floor area',
    rooms: (n) => `${n} ${n === 1 ? 'room' : 'rooms'}`,
    made: 'Drawn with flatbot',
    dock: 'robot’s dock'
  },
  pl: {
    scale: 'Skala 1:$ na A4',
    floor: 'Powierzchnia podłóg',
    rooms: (n) => `Pomieszczenia: ${n}`,
    made: 'Narysowane w programie flatbot',
    dock: 'stacja robota'
  }
}
const SCALES = [20, 25, 50, 75, 100, 150, 200, 250, 300, 400, 500]
const EDGE = 10, // white margin of the sheet, mm
  DIMS = 17, // room for two rows of dimensions
  FOOT = 20 // the title
const INK = '#24302b',
  FINE = '#5f6f68',
  LASER = '#d9581f'
const TINT = {
  oak: '#f7efe3',
  walnut: '#efe4d9',
  tile: '#eef2ef',
  stone: '#efeeea',
  concrete: '#ededeb',
  carpet: '#f0f0ea'
}
const FONT = `font-family="'Barlow Semi Condensed', 'Barlow', 'Helvetica Neue', Arial, sans-serif"`
const wide = (text, size) => text.length * size * 0.56 // close enough for any of those fonts

/** The biggest usual scale at which the flat and its dimensions fit on the sheet, lying or standing. */
function sheet([x0, y0, x1, y1]) {
  for (const scale of [...SCALES, Math.ceil((Math.max(x1 - x0, y1 - y0) * 10) / 1.5) * 10])
    for (const [w, h] of [
      [297, 210],
      [210, 297]
    ]) {
      const k = 1000 / scale,
        spareX = w - 2 * (EDGE + DIMS) - (x1 - x0) * k,
        spareY = h - 2 * (EDGE + DIMS) - FOOT - (y1 - y0) * k
      if (spareX >= 0 && spareY >= 0)
        return { scale, k, w, h, left: EDGE + DIMS + spareX / 2, top: EDGE + DIMS + spareY / 2 }
    }
}

/** Clear widths of the rooms along one side of the building, as [from, to] in metres. Only rooms with nothing between them and that side. */
function along(rooms, axis, way) {
  const [a, b, near, far] = axis ? [1, 3, 0, 2] : [0, 2, 1, 3],
    rects = rooms.flatMap((r, room) => r.rects.map((q) => ({ room, q }))),
    hides = (p, q) =>
      Math.min(p[b], q[b]) - Math.max(p[a], q[a]) > 0.01 &&
      (way < 0 ? p[near] < q[near] - 0.01 : p[far] > q[far] + 0.01),
    runs = []
  for (const { room, q } of rects
    .filter(({ q }) => !rects.some((p) => hides(p.q, q)))
    .sort((p, q) => p.q[a] - q.q[a])) {
    const last = runs.at(-1)
    if (last && last.room === room && q[a] - last.to < 0.01) last.to = Math.max(last.to, q[b])
    else runs.push({ room, from: q[a], to: q[b] })
  }
  return runs.map((r) => [r.from + HALF, r.to - HALF])
}

export function svg(flat, { rooms: measured }, dock, lang = 'en', spec = ROBOT) {
  const t = TEXT[lang] || TEXT.en,
    { scale, k, w, h, left, top } = sheet(flat.bounds),
    [bx0, by0, bx1, by1] = flat.bounds,
    X = (x) => +(left + (x - bx0) * k).toFixed(2),
    Y = (y) => +(top + (y - by0) * k).toFixed(2),
    mm = (v) => +(v * k).toFixed(2),
    metres = (v, digits = 2) => v.toFixed(digits).replace('.', lang === 'pl' ? ',' : '.'),
    turned = (x, y, degrees) =>
      `transform="translate(${X(x)} ${Y(y)})${degrees ? ` rotate(${+degrees.toFixed(2)})` : ''}"`,
    { walls, glass, doors } = wallPieces(flat),
    out = []
  const put = (...s) => out.push(...s)

  // ---------- floors ----------
  put(`<g id="floors">`)
  for (const r of flat.rooms)
    for (const [a, b, c, d] of r.rects) {
      const box = `x="${X(a)}" y="${Y(b)}" width="${mm(c - a)}" height="${mm(d - b)}"`
      put(`<rect ${box} fill="${TINT[r.floor]}"/>`)
      if (['oak', 'walnut', 'tile', 'stone'].includes(r.floor)) put(`<rect ${box} fill="url(#${r.floor})"/>`)
    }
  put('</g>')

  // ---------- furniture, seen from above ----------
  put(`<g id="furniture" stroke="${FINE}" stroke-width="0.13" stroke-linejoin="round">`)
  const soft = (p) => (p.low === 'flat' ? 0.35 : 0.06)
  for (const p of [...flat.furniture].sort((a, b) => (a.low === 'flat' ? 0 : 1) - (b.low === 'flat' ? 0 : 1))) {
    const parts = shapes(p, spec).sort((a, b) => a.at[2] + a.size.at(-1) / 2 - (b.at[2] + b.size.at(-1) / 2))
    put(`<g ${turned(...p.at, p.rot)}>`)
    for (const q of parts) {
      const [x, y] = q.at,
        fill = q.clear ? 'none' : p.color && q.color === p.color ? `${p.color}" fill-opacity="${soft(p)}` : '#fff'
      if (q.lying || Math.min(...q.size.slice(0, -1)) < 0.02) continue
      put(
        q.size.length === 2
          ? `<circle cx="${mm(x)}" cy="${mm(y)}" r="${mm(q.size[0])}" fill="${fill}"/>`
          : `<rect x="${mm(x - q.size[0] / 2)}" y="${mm(y - q.size[1] / 2)}" width="${mm(q.size[0])}" height="${mm(q.size[1])}" rx="${mm(Math.min(0.03, ...q.size.map((v) => v / 3)))}" fill="${fill}"/>`
      )
    }
    put('</g>')
  }
  if (dock) {
    const [a, b] = dock.size
    put(
      `<g ${turned(...dock.at, dock.heading - 90)}><rect x="${mm(-a / 2)}" y="${mm(-b / 2)}" width="${mm(a)}" height="${mm(b)}" fill="${LASER}" stroke="none"/></g>`
    )
  }
  put('</g>')

  // ---------- walls and openings ----------
  const slab = (p, more) =>
    `<g ${turned(p.x, p.y, (p.angle * 180) / Math.PI)}><rect x="${mm(-p.len / 2)}" y="${mm(-p.t / 2)}" width="${mm(p.len)}" height="${mm(p.t)}"${more}/></g>`
  put(`<g id="walls" fill="${INK}">`)
  for (const p of walls) if (p.y0 === 0 && p.y1 >= flat.height) put(slab(p, ''))
  put('</g>', `<g id="openings" fill="none" stroke="${INK}" stroke-width="0.18">`)
  for (const p of glass)
    put(
      slab(p, ' fill="#fff"'),
      `<g ${turned(p.x, p.y, (p.angle * 180) / Math.PI)}><path d="M${mm(-p.len / 2)} ${mm(-0.02)}h${mm(p.len)}M${mm(-p.len / 2)} ${mm(0.02)}h${mm(p.len)}"/></g>`
    )
  const swings = []
  for (const p of doors) {
    const end = p.hinge === 'end' ? 1 : -1,
      nx = -Math.sin(p.angle),
      ny = Math.cos(p.angle)
    let side = p.side
    // The front door opens into the flat whatever the plan says.
    if (p.kind === 'entry')
      side = roomAt(flat.rooms, p.x + nx * (p.t / 2 + 0.1), p.y + ny * (p.t / 2 + 0.1)) >= 0 ? 1 : -1
    const l = mm(p.len / 2),
      r = mm(p.len),
      face = p.kind === 'entry' ? mm((side * p.t) / 2) : 0
    if (p.kind === 'entry') put(slab(p, ' fill="#fff"'))
    put(
      `<g ${turned(p.x, p.y, (p.angle * 180) / Math.PI)}><path stroke-width="0.35" d="M${end * l} ${face}v${side * r}"/>` +
        `<path stroke="${FINE}" stroke-width="0.13" d="M${end * l} ${face + side * r}A${r} ${r} 0 0 ${end * side > 0 ? 0 : 1} ${-end * l} ${face}"/></g>`
    )
    const c = Math.cos(p.angle),
      s = Math.sin(p.angle)
    swings.push({
      x: p.x + (end * p.len * c) / 2 + (nx * side * p.t) / 2,
      y: p.y + (end * p.len * s) / 2 + (ny * side * p.t) / 2,
      r: p.len,
      u: [-end * c, -end * s],
      v: [nx * side, ny * side]
    })
  }
  put('</g>')

  // ---------- room names, where they cover the least ----------
  const things = flat.furniture.filter((p) => p.low !== 'flat')
  const covered = (x, y) =>
    things.some((p) => {
      const [u, v] = place({ at: [0, 0], rot: -p.rot }, [x - p.at[0], y - p.at[1]])
      return Math.abs(u) < p.size[0] / 2 && Math.abs(v) < p.size[1] / 2
    }) ||
    swings.some((q) => {
      const dx = x - q.x,
        dy = y - q.y
      return Math.hypot(dx, dy) < q.r && dx * q.u[0] + dy * q.u[1] > 0 && dx * q.v[0] + dy * q.v[1] > 0
    })
  // The search below asks about the same places again and again, so every 4 cm square is looked at once.
  const known = new Map()
  const busy = (x, y) => {
    const i = Math.floor(x * 25),
      j = Math.floor(y * 25),
      key = i * 1e5 + j
    let is = known.get(key)
    if (is === undefined) known.set(key, (is = covered((i + 0.5) / 25, (j + 0.5) / 25)))
    return is
  }
  put(`<g id="rooms" text-anchor="middle" fill="${INK}">`)
  flat.rooms.forEach((room, i) => {
    const [a, b, c, d] = room.rects.reduce((p, q) =>
        (p[2] - p[0]) * (p[3] - p[1]) >= (q[2] - q[0]) * (q[3] - q[1]) ? p : q
      ),
      W = (c - a - INNER) * k - 2,
      H = (d - b - INNER) * k - 2,
      name = label(room.name, lang),
      size = room.rects.length === 1 ? `${metres(c - a - INNER)} × ${metres(d - b - INNER)}` : '',
      stand = H > W * 1.6 && wide(name, 3.4) > W, // a narrow room gets its name written up the wall
      [long, short] = stand ? [H, W] : [W, H],
      words = name.split(' '),
      half = words.length > 1 && wide(name, 3.4) > long ? Math.ceil(words.length / 2) : 0,
      lines = half ? [words.slice(0, half).join(' '), words.slice(half).join(' ')] : [name],
      fit = Math.min(
        1,
        long / Math.max(...lines.map((s) => wide(s, 3.4)), wide(size, 2.5)),
        short / (lines.length * 3.8 + 7)
      ),
      rows = [
        ...lines.map((s) => [s, 3.4, 600, 3.8]),
        [`${metres(measured[i].m2, 1)} m²`, 2.9, 500, 3.6],
        ...(size && fit > 0.6 ? [[size, 2.4, 400, 3]] : [])
      ],
      mx = (a + c) / 2,
      my = (b + d) / 2
    let best = null
    for (const small of [1, 0.88, 0.76]) {
      const z = Math.max(0.45, fit) * small,
        tall = rows.reduce((s, r) => s + r[3], 0) * z,
        broad = Math.max(...rows.map(([s, f]) => wide(s, f))) * z,
        [bw, bh] = (stand ? [tall, broad] : [broad, tall]).map((v) => v / k / 2)
      for (let u = -8; u <= 8; u++)
        for (let v = -8; v <= 8; v++) {
          const x = mx + (u / 8) * Math.max(0, (c - a) / 2 - HALF - bw - 0.03),
            y = my + (v / 8) * Math.max(0, (d - b) / 2 - HALF - bh - 0.03)
          let cost = Math.hypot(x - mx, y - my) * 0.6 + (1 - small) * 8
          for (let p = -3; p <= 3 && !(cost > best?.cost); p++)
            for (let q = -3; q <= 3; q++) if (busy(x + (p / 3) * bw, y + (q / 3) * bh)) cost += 0.4
          if (!best || cost < best.cost - 1e-9) best = { cost, x, y, z, tall }
        }
    }
    const { z, tall } = best
    put(
      `<g ${turned(best.x, best.y, stand ? -90 : 0)} paint-order="stroke" stroke="${TINT[room.floor]}" stroke-width="${+(1.1 * z).toFixed(2)}" stroke-linejoin="round">`
    )
    let y = -tall / 2
    for (const [s, f, weight, step] of rows) {
      y += step * z
      put(
        `<text y="${+(y - (step - f * 0.74) * z * 0.5).toFixed(2)}" font-size="${+(f * z).toFixed(2)}" font-weight="${weight}">${esc(s)}</text>`
      )
    }
    put('</g>')
  })
  put('</g>')

  // ---------- dimensions ----------
  put(`<g id="dimensions" fill="${INK}" stroke="none" text-anchor="middle" font-size="2.5" font-weight="500">`)
  const measure = (p, q, off, upright) => {
    const [a, b] = upright ? [Y(p), Y(q)] : [X(p), X(q)],
      at = upright ? (off < 0 ? X(bx0) + off : X(bx1) + off) : off < 0 ? Y(by0) + off : Y(by1) + off,
      line = (x0, y0, x1, y1) => (upright ? `M${y0} ${x0}L${y1} ${x1}` : `M${x0} ${y0}L${x1} ${y1}`),
      away = Math.sign(off) * 1.4,
      text = metres(q - p)
    put(
      `<path fill="none" stroke="${FINE}" stroke-width="0.13" d="${line(a, at, b, at)}${line(a, at - away * 1.8, a, at + away)}${line(b, at - away * 1.8, b, at + away)}"/>`,
      `<path fill="none" stroke="${INK}" stroke-width="0.35" d="${line(a - 0.8, at + 0.8, a + 0.8, at - 0.8)}${line(b - 0.8, at + 0.8, b + 0.8, at - 0.8)}"/>`
    )
    if (wide(text, 2.5) > b - a - 1) return
    const m = +((a + b) / 2).toFixed(2)
    put(
      upright
        ? `<text transform="translate(${+(at - 0.9).toFixed(2)} ${m}) rotate(-90)">${text}</text>`
        : `<text x="${m}" y="${+(at - 0.9).toFixed(2)}">${text}</text>`
    )
  }
  for (const [axis, lo, hi] of [
    [0, bx0, bx1],
    [1, by0, by1]
  ]) {
    const first = along(flat.rooms, axis, -1),
      second = along(flat.rooms, axis, 1)
    for (const [p, q] of first) measure(p, q, -6, axis)
    if (String(second) !== String(first)) for (const [p, q] of second) measure(p, q, 7, axis)
    measure(lo, hi, -13, axis)
  }
  put('</g>')

  // ---------- title ----------
  const base = h - EDGE,
    total = measured.reduce((s, r) => s + r.m2, 0),
    title = label(flat.name, lang),
    unit = [0.5, 1, 2, 5, 10].find((v) => v * k >= 9) || 20
  put(
    `<g id="title" fill="${INK}"><path stroke="${INK}" stroke-width="0.35" d="M${EDGE} ${base - 14}H${w - EDGE}"/>`,
    `<text x="${EDGE}" y="${base - 6}" font-size="${+Math.min(6.5, ((w - 2 * EDGE) * 0.55 * 6.5) / wide(title, 6.5)).toFixed(2)}" font-weight="600">${esc(title)}</text>`,
    `<text x="${EDGE}" y="${base - 0.5}" font-size="2.9" fill="${FINE}">${t.floor} ${metres(total, 1)} m² · ${t.rooms(flat.rooms.length)} · ${t.made}</text>`,
    dock
      ? `<path fill="${LASER}" d="M${+(w - EDGE - 4 * unit * k - 34).toFixed(2)} ${base - 7}h3.2v1.6h-3.2z"/><text x="${+(w - EDGE - 4 * unit * k - 29.5).toFixed(2)}" y="${base - 5.4}" font-size="2.5">${t.dock}</text>`
      : '',
    `<g transform="translate(${+(w - EDGE - 4 * unit * k - 2).toFixed(2)} ${base - 7})" font-size="2.5" text-anchor="middle">`
  )
  for (let i = 0; i < 4; i++)
    put(
      `<rect x="${+(i * unit * k).toFixed(2)}" y="0" width="${+(unit * k).toFixed(2)}" height="1.6" fill="${i % 2 ? '#fff' : INK}" stroke="${INK}" stroke-width="0.18"/>`
    )
  for (const i of [0, 2, 4])
    put(
      `<text x="${+(i * unit * k).toFixed(2)}" y="-1.2">${metres(i * unit, unit < 1 && i % 2 ? 1 : 0)}${i === 4 ? ' m' : ''}</text>`
    )
  put(
    `<text x="${+(4 * unit * k + 2).toFixed(2)}" y="6.5" font-size="2.9" text-anchor="end" fill="${FINE}">${t.scale.replace('$', scale)}</text></g></g>`
  )

  const plank = 0.18 * k,
    tile = 0.6 * k,
    lines = (id, w, h, d) =>
      `<pattern id="${id}" width="${+w.toFixed(3)}" height="${+h.toFixed(3)}" patternUnits="userSpaceOnUse"><path d="${d}" fill="none" stroke="${INK}" stroke-opacity="0.13" stroke-width="0.1"/></pattern>`,
    boards = `M0 0H${8 * plank}M0 ${plank}H${8 * plank}M${2 * plank} 0V${plank}M${6 * plank} ${plank}V${2 * plank}`,
    squares = `M0 0H${tile}M0 0V${tile}`
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}" ${FONT}>
<title>${esc(title)}</title>
<defs>${lines('oak', 8 * plank, 2 * plank, boards)}${lines('walnut', 8 * plank, 2 * plank, boards)}${lines('tile', tile, tile, squares)}${lines('stone', 1.5 * tile, 1.5 * tile, squares)}</defs>
<rect width="${w}" height="${h}" fill="#fff"/>
${out.join('\n')}
</svg>
`
}
