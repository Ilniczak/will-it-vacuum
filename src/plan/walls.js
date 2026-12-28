/** Splits every wall at its doors and windows. Each piece is a box: centre, length, thickness, angle, bottom, top. */
export function wallPieces(flat) {
  const walls = [],
    glass = [],
    doors = []
  for (const w of flat.walls) {
    const [ax, ay] = w.from,
      dx = w.to[0] - ax,
      dy = w.to[1] - ay,
      len = Math.hypot(dx, dy),
      ux = dx / len,
      uy = dy / len,
      angle = Math.atan2(dy, dx)
    const at = (s0, s1, y0, y1, extra = {}) => ({
      x: ax + (ux * (s0 + s1)) / 2,
      y: ay + (uy * (s0 + s1)) / 2,
      len: s1 - s0,
      t: w.t,
      angle,
      y0,
      y1,
      ...extra
    })
    let s = 0
    for (const o of [...(w.openings || [])].sort((p, q) => p.at - q.at)) {
      const e = o.at + o.w,
        sill = o.sill || 0,
        head = Math.min(o.head, flat.height)
      if (o.at > s) walls.push(at(s, o.at, 0, flat.height))
      if (sill > 0) walls.push(at(o.at, e, 0, sill))
      if (head < flat.height) walls.push(at(o.at, e, head, flat.height))
      if (o.kind === 'window') glass.push(at(o.at, e, sill, head))
      if (o.kind === 'door' || o.kind === 'entry')
        doors.push(at(o.at, e, 0, head, { kind: o.kind, hinge: o.hinge || 'start', side: o.side || 1 }))
      s = e
    }
    if (len > s) walls.push(at(s, len, 0, flat.height))
  }
  return { walls, glass, doors }
}
