// What a pointer does to the plan: choosing, dragging, drawing, placing, moving the view. The page hands in a `desk` with the plan and
// the tool in hand; every drag is worked out from the plan it began with, so letting go halfway leaves nothing behind.
import { HALF, OPENINGS, OUTER, roomAt } from '../plan/plan.js'
import { piece } from '../plan/furniture.js'
import { meet, moveEdge, moveRoom, sketch, snapEdge } from './rooms.js'
import { clamp, mm, outlineOf, snapped } from './shape.js'
import { LISTS, aim, asDropped, drop, keepIn, put, seatDock, stretch, turned } from './things.js'

export const DOCKED = { kind: 'dock', i: 0 }

/** Where a drag of an extra wall may end: on the grid, and straight if it is nearly straight. */
function straight(from, to) {
  const p = to.map((v) => snapped(v))
  if (Math.abs(p[0] - from[0]) < 0.12) p[0] = from[0]
  else if (Math.abs(p[1] - from[1]) < 0.12) p[1] = from[1]
  return p
}

/** Is this point of the plan on a piece of furniture, or within `more` metres of it? */
function on(item, [x, y], more = 0) {
  const { size, rot, at } = piece(item),
    a = (rot * Math.PI) / 180,
    [dx, dy] = [x - at[0], y - at[1]]
  return (
    Math.abs(dx * Math.cos(a) + dy * Math.sin(a)) <= size[0] / 2 + more &&
    Math.abs(dy * Math.cos(a) - dx * Math.sin(a)) <= size[1] / 2 + more
  )
}

export function hands(board, desk) {
  const { svg } = board,
    fingers = new Map()
  let act = null, // the drag going on: { move(point, event), end(event), stay(), drop(), turn(degrees) }
    pinch = null,
    space = false,
    carried = false // a thing is being dragged in from the shelf

  const reach = () => clamp(9 / board.view.k, 0.02, 0.2),
    touching = (e) => e.pointerType !== 'mouse',
    far = (e) => Math.hypot(e.clientX - act.x, e.clientY - act.y)

  // ---------- what is under the pointer ----------
  function hit([x, y], touch) {
    const { plan } = desk,
      slack = (touch ? 13 : 4) / board.view.k
    let best = null
    for (const o of board.doors) {
      const dx = x - o.at[0],
        dy = y - o.at[1],
        v = Math.abs(dx * o.uy - dy * o.ux)
      if (Math.abs(dx * o.ux + dy * o.uy) < o.w / 2 && v < o.t / 2 + slack && (!best || v < best.v))
        best = { kind: 'opening', i: o.index, v }
    }
    if (best) return best
    const astray = plan.openings.findIndex(
      (o, i) => !board.doors.some((d) => d.index === i) && Math.hypot(o.at[0] - x, o.at[1] - y) < 0.18 + slack
    )
    if (astray >= 0) return { kind: 'opening', i: astray }
    if (desk.dock && Math.hypot(desk.dock.at[0] - x, desk.dock.at[1] - y) < 0.14 + slack) return DOCKED
    plan.furniture.forEach((f, i) => {
      const { size, low } = piece(f)
      if (!on(f, [x, y], Math.min(...size) * board.view.k < 30 ? slack : 0)) return
      const v = size[0] * size[1] + (low === 'flat' ? 100 : 0) // the smallest thing wins: a chair, not the table it is under
      if (!best || v <= best.v) best = { kind: 'furniture', i, v }
    })
    if (best) return best
    const post = (plan.walls || []).findIndex(({ from, to, t }) => {
      const ex = to[0] - from[0],
        ey = to[1] - from[1],
        s = clamp(((x - from[0]) * ex + (y - from[1]) * ey) / (ex * ex + ey * ey), 0, 1)
      return Math.hypot(from[0] + ex * s - x, from[1] + ey * s - y) < t / 2 + slack
    })
    if (post >= 0) return { kind: 'wall', i: post }
    const room = roomAt(plan.rooms, x, y)
    if (!touch)
      for (const [i, r] of plan.rooms.entries())
        for (const edge of outlineOf(r.rects)) {
          const off = ([x, y][edge.axis] - edge.at) * edge.side, // outwards from the middle of the wall
            along = [x, y][1 - edge.axis],
            thick = room < 0 ? OUTER - HALF : HALF
          if (off > -HALF - 3 / board.view.k && off < thick + 3 / board.view.k && along > edge.from && along < edge.to)
            return { kind: 'room', i, edge }
        }
    return room < 0 ? null : { kind: 'room', i: room }
  }

  // The handle for this press. On a small piece they are everywhere: a press that is not much closer to one than to the middle of the
  // piece is meant to move it.
  function handle(e, p, touch) {
    const h = board.handleAt(e, touch ? 24 : 11),
      { sel, plan } = desk,
      at = h && (sel.kind === 'furniture' || sel.kind === 'opening') && plan[LISTS[sel.kind]][sel.i].at
    return at && Math.hypot(p[0] - at[0], p[1] - at[1]) * board.view.k < 3 * h.d ? null : h
  }

  // ---------- drags ----------
  const pan = (e, tap) => {
    let last = [e.clientX, e.clientY]
    svg.classList.add('panning')
    return {
      raw: true,
      move(_, q) {
        board.pan(q.clientX - last[0], q.clientY - last[1])
        last = [q.clientX, q.clientY]
        desk.redraw()
      },
      end: () => svg.classList.remove('panning'),
      stay(q) {
        svg.classList.remove('panning')
        tap?.(q)
      }
    }
  }

  // Shows what `change` makes of the plan while the pointer moves, and keeps it when it is let go.
  const change = (make, tap) => {
    const base = desk.plan
    return {
      move(p, e) {
        const { plan = desk.plan, guides = [] } = make(base, p, e) || {}
        desk.guides = guides
        desk.show(plan)
      },
      end() {
        desk.guides = []
        desk.commit(desk.plan)
      },
      stay: tap,
      drop() {
        desk.guides = []
        desk.show(base)
      }
    }
  }

  const edgeTo = (plan, i, edge, v, e) => {
    const to = e.altKey ? mm(v) : snapEdge(plan, i, edge, v, reach()),
      next = moveEdge(plan, i, edge, to)
    return {
      plan: next,
      guides: next !== plan && Math.abs(to - snapped(v)) > 0.001 && lineOf(plan, i, edge, to) ? [[edge.axis, to]] : []
    }
  }
  const lineOf = (plan, i, { axis }, v) =>
    plan.rooms.some(
      (r, k) => k !== i && r.rects.some((q) => Math.abs(q[axis] - v) < 0.001 || Math.abs(q[axis + 2] - v) < 0.001)
    )

  function grab(h, start) {
    const { i } = desk.sel
    if (h.id === 'edge')
      return change((base, p, e) => edgeTo(base, i, h.data, h.data.at + p[h.data.axis] - start[h.data.axis], e))
    if (h.id === 'corner')
      return change((base, p, e) => {
        const a = edgeTo(base, i, h.data.v, h.data.x + p[0] - start[0], e),
          b = edgeTo(a.plan, i, h.data.h, h.data.y + p[1] - start[1], e)
        return { plan: b.plan, guides: [...a.guides, ...b.guides] }
      })
    if (h.id === 'stretch')
      return change((base, p, e) => ({
        plan: put(base, 'furniture', i, stretch(base, base.furniture[i], h.data, p, e.altKey ? 0 : reach()))
      }))
    if (h.id === 'turn')
      return change((base, p, e) => {
        const { at } = base.furniture[i],
          held = Math.atan2(start[1] - at[1], start[0] - at[0]),
          a = (base.furniture[i].rot || 0) + ((Math.atan2(p[1] - at[1], p[0] - at[0]) - held) * 180) / Math.PI
        return {
          plan: put(
            base,
            'furniture',
            i,
            keepIn(base, turned(base.furniture[i], e.shiftKey || e.altKey ? a : Math.round(a / 15) * 15))
          )
        }
      })
    if (h.id === 'width') {
      const o = board.doors.find((q) => q.index === i),
        fixed = [0, 1].map((k) => o.at[k] - ((k ? o.uy : o.ux) * o.w * h.data) / 2)
      return change((base, p, e) => {
        const along = ((p[0] - fixed[0]) * o.ux + (p[1] - fixed[1]) * o.uy) * h.data,
          w = clamp(e.altKey ? Math.round(along * 100) / 100 : snapped(along), 0.4, 6),
          at = [0, 1].map((k) => fixed[k] + ((k ? o.uy : o.ux) * w * h.data) / 2),
          to = aim(base, { ...base.openings[i], w }, at, { index: i, snap: 0 })
        return to && { plan: put(base, 'opening', i, to.opening) }
      })
    }
    if (h.id === 'end')
      return change((base, p) => {
        const w = base.walls[i],
          other = h.data === 'from' ? w.to : w.from,
          to = meet(base, straight(other, p), other)
        return Math.hypot(to[0] - other[0], to[1] - other[1]) < 0.1
          ? null
          : { plan: put(base, 'wall', i, { ...w, [h.data]: to }) }
      })
  }

  function carry(sel, start, tap) {
    const { kind, i } = sel,
      { plan } = desk
    if (kind === 'room')
      return change((base, p) => ({ plan: moveRoom(base, i, [p[0] - start[0], p[1] - start[1]], reach()) }), tap)
    if (kind === 'dock') return change((base, p) => ({ plan: { ...base, dock: seatDock(base, p) } }), tap)
    if (kind === 'wall')
      return change((base, p) => {
        const by = p.map((v, k) => snapped(v - start[k])),
          go = (q) => q.map((v, k) => mm(v + by[k])),
          w = base.walls[i]
        return { plan: put(base, kind, i, { ...w, from: go(w.from), to: go(w.to) }) }
      }, tap)
    let item = plan[LISTS[kind]][i]
    const off = [item.at[0] - start[0], item.at[1] - start[1]],
      to = (p) => [p[0] + off[0], p[1] + off[1]]
    if (kind === 'opening')
      return change((base, p) => {
        const place = aim(base, item, to(p), { index: i, reach: 0.8, snap: reach() })
        return place && { plan: put(base, kind, i, place.opening) }
      }, tap)
    let turn = asDropped(plan, item, i)
    const drag = change((base, p, e) => {
      const { item: next, guides } = drop(base, item, to(p), { index: i, reach: reach(), turn, free: e.altKey })
      return { plan: put(base, kind, i, next), guides }
    }, tap)
    return {
      ...drag,
      turn(by) {
        item = turned(item, (desk.plan.furniture[i].rot || 0) + by)
        turn = false
        drag.move(board.toPlan(act.last), act.last)
      }
    }
  }

  // ---------- tools ----------
  /** Shows where the thing in hand would land. */
  function hover(p, e) {
    const { tool, plan } = desk
    desk.ghost = null
    desk.guides = []
    if (tool?.kind === 'opening') {
      desk.ghost = aim(plan, { kind: tool.type }, p, { reach: Math.max(0.3, 24 / board.view.k) })
    }
    if (tool?.kind === 'furniture') {
      const { item, guides } = drop(plan, tool.item, p, { reach: reach(), turn: !tool.turned, free: e?.altKey })
      desk.ghost = { item }
      desk.guides = guides
    }
    desk.redraw()
  }

  /** Puts the thing in hand where its ghost is. Returns false when it cannot stand there. */
  function place(keep = false) {
    const { tool, plan, ghost } = desk,
      { kind } = tool,
      list = LISTS[kind],
      item = ghost?.opening || ghost?.item
    if (!item || (kind === 'furniture' && roomAt(plan.rooms, ...item.at) < 0)) {
      desk.note(kind === 'furniture' ? 'noRoom' : tool.type === 'passage' ? 'noWallPassage' : 'noWall')
      return false
    }
    const usual = ghost.opening && item.w === OPENINGS[item.kind].w,
      { w, ...plain } = item
    desk.ghost = null
    desk.guides = []
    const kept = desk.commit({ ...plan, [list]: [...plan[list], usual ? plain : item] })
    if (!keep || !kept) desk.take(null)
    if (!kept) return false
    desk.select({ kind, i: plan[list].length })
    return true
  }

  function use(tool, start, e) {
    if (tool.kind === 'room')
      return {
        move(p) {
          desk.sketch = sketch(desk.plan, start, p, reach())
          desk.redraw()
        },
        end(q) {
          const s = desk.sketch
          desk.sketch = null
          if (s?.ok) return desk.build(s, q.shiftKey)
          desk.redraw()
          desk.note('tooSmall')
        },
        // A click without a drag: choose the room that is there, or put down a medium one.
        stay(q) {
          const room = roomAt(desk.plan.rooms, ...start)
          desk.sketch = null
          if (room >= 0) {
            desk.take(null)
            return desk.select({ kind: 'room', i: room })
          }
          const s = sketch(desk.plan, [start[0] - 1.5, start[1] - 1.25], [start[0] + 1.62, start[1] + 1.37], reach())
          if (s.ok) desk.build(s, q.shiftKey)
        },
        drop: () => (desk.sketch = null)
      }
    if (tool.kind === 'wall') {
      const from = meet(
        desk.plan,
        start.map((v) => snapped(v))
      )
      let to = from
      return {
        move(p) {
          to = meet(desk.plan, straight(from, p), from)
          desk.ghost = Math.hypot(to[0] - from[0], to[1] - from[1]) < 0.1 ? null : { wall: { from, to, t: 0.12 } }
          desk.line = desk.ghost && { from, to, text: desk.metres(Math.hypot(to[0] - from[0], to[1] - from[1])) }
          desk.redraw()
        },
        end() {
          const { ghost } = desk
          desk.ghost = desk.line = null
          if (!ghost) return desk.redraw()
          desk.take(null)
          desk.raise(ghost.wall)
        },
        drop: () => (desk.ghost = desk.line = null)
      }
    }
    if (tool.kind === 'scale')
      return {
        move(p, q) {
          const to = q.shiftKey ? straight(start, p) : p
          desk.line = { from: start, to }
          desk.redraw()
        },
        end: () => desk.refresh(),
        drop: () => (desk.line = null)
      }
    if (tool.kind === 'picture') {
      const { x, y } = desk.picture
      return {
        move(p) {
          desk.picture = { ...desk.picture, x: x + p[0] - start[0], y: y + p[1] - start[1] }
          desk.redraw()
        },
        end: () => desk.keepPicture()
      }
    }
    hover(start, e)
    return { raw: true, move: hover, end: (q) => place(q.shiftKey), stay: (q) => place(q.shiftKey) }
  }

  // ---------- events ----------

  // Near the edge of the board the plan slides along, so that a drag never runs out of room.
  let sliding = 0
  function drift() {
    sliding = 0
    if (!act?.going || act.raw) return
    const e = act.last,
      box = svg.getBoundingClientRect(),
      { left, right, top, bottom } = desk.margins(),
      push = (over, moved) => (over > 0 && moved > 24 ? Math.min(9, over * 0.15) : 0),
      x =
        push(box.left + left - 12 - e.clientX, act.x - e.clientX) -
        push(e.clientX - box.right + right - 12, e.clientX - act.x),
      y =
        push(box.top + top - 12 - e.clientY, act.y - e.clientY) -
        push(e.clientY - box.bottom + bottom - 12, e.clientY - act.y)
    if (!x && !y) return
    board.pan(x, y)
    act.move(board.toPlan(e), e)
    sliding = requestAnimationFrame(drift)
  }

  function begin(e) {
    const p = board.toPlan(e),
      touch = touching(e)
    if (e.button === 1 || space) return pan(e)
    const h = handle(e, p, touch)
    if (h && (!desk.tool || desk.tool.kind === 'room')) {
      if (desk.tool) desk.take(null, true)
      return grab(h, p)
    }
    const tool = desk.tool || (!desk.plan.rooms.length && { kind: 'room' }) // on an empty mat there is only one thing to do
    if (tool) return use(tool, p, e)
    const under = hit(p, touch),
      same = under && desk.sel?.kind === under.kind && desk.sel.i === under.i,
      tap = () => desk.select(under && { kind: under.kind, i: under.i })
    // Fingers, and hands on a floor, move the view until the thing is chosen: a flat must not come apart by accident.
    if (!under || (!same && (touch || (under.kind === 'room' && !under.edge)))) return pan(e, tap)
    // The chosen piece stays in hand when the pointer is on it, even with something smaller on top.
    const mine = desk.sel?.kind === 'furniture' && on(desk.plan.furniture[desk.sel.i], p),
      held = mine ? desk.sel : under
    if (held === under) {
      desk.select({ kind: under.kind, i: under.i })
      if (under.edge) return grab({ id: 'edge', data: under.edge }, p)
    }
    return carry(held, p, tap)
  }
  function cancel() {
    if (!act) return false
    act.drop?.()
    svg.classList.remove('panning')
    act = null
    desk.busy = false
    desk.redraw()
    return true
  }

  svg.addEventListener('pointerdown', (e) => {
    if (e.button > 1) return
    if (e.pointerType === 'touch') fingers.set(e.pointerId, [e.clientX, e.clientY])
    if (fingers.size === 2) {
      cancel()
      const [a, b] = [...fingers.values()]
      pinch = { far: Math.hypot(a[0] - b[0], a[1] - b[1]), at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }
    }
    if (fingers.size > 1 || act) return
    svg.setPointerCapture(e.pointerId)
    const made = begin(e)
    if (made) act = { ...made, id: e.pointerId, x: e.clientX, y: e.clientY, from: board.toPlan(e), going: false }
  })
  // The plan's own parts take the focus when they are chosen; the click must not give it to the whole board first.
  svg.addEventListener('mousedown', (e) => e.preventDefault())

  svg.addEventListener('pointermove', (e) => {
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, [e.clientX, e.clientY])
    if (pinch && fingers.size === 2) {
      const [a, b] = [...fingers.values()],
        far = Math.hypot(a[0] - b[0], a[1] - b[1]),
        at = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
      board.pan(at[0] - pinch.at[0], at[1] - pinch.at[1])
      board.zoom(far / pinch.far, at)
      pinch = { far, at }
      return desk.redraw()
    }
    if (act && e.pointerId === act.id) {
      if (!act.going && far(e) < (touching(e) ? 8 : 4)) return
      if (!act.going) desk.busy = !act.raw
      act.going = true
      act.last = e
      act.move(board.toPlan(e), e)
      sliding ||= requestAnimationFrame(drift)
      return
    }
    if (touching(e)) return
    if (desk.tool) return hover(board.toPlan(e), e)
    svg.style.cursor = space ? 'grab' : cursor(e)
  })

  const release = (e) => {
    fingers.delete(e.pointerId)
    if (fingers.size < 2) pinch = null
    if (carried && !act) {
      carried = false
      if (desk.ghost) place(e.shiftKey)
      return
    }
    if (!act || e.pointerId !== act.id) return
    const done = act
    act = null
    desk.busy = false
    if (done.going) done.end(e)
    else (done.stay || done.end)(e)
    desk.redraw()
  }
  svg.addEventListener('pointerup', release)
  svg.addEventListener('pointercancel', (e) => {
    fingers.delete(e.pointerId)
    if (fingers.size < 2) pinch = null
    if (act?.id === e.pointerId) cancel()
  })
  svg.addEventListener('pointerleave', () => {
    if (act || !desk.ghost) return
    desk.ghost = null
    desk.redraw()
  })
  addEventListener('pointerup', () => queueMicrotask(() => (carried = false)))
  svg.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      const step = e.deltaMode ? e.deltaY * 16 : e.deltaY
      board.zoom(Math.exp(-step * (e.ctrlKey ? 0.01 : 0.0016)), [e.clientX, e.clientY])
      desk.redraw()
    },
    { passive: false }
  )

  function cursor(e) {
    const p = board.toPlan(e),
      h = handle(e, p, false),
      ways = ['ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize'],
      along = (deg) => ways[((Math.round(deg / 45) % 4) + 4) % 4]
    if (h?.id === 'edge') return h.data.axis ? 'ns-resize' : 'ew-resize'
    if (h?.id === 'corner') return h.data.v.side === h.data.h.side ? 'nwse-resize' : 'nesw-resize'
    if (h?.id === 'stretch') return along(h.turn + 90)
    if (h?.id === 'width') {
      const o = board.doors.find((q) => q.index === desk.sel.i)
      return Math.abs(o.ux) > 0.7 ? 'ew-resize' : 'ns-resize'
    }
    if (h) return 'grab'
    if (!desk.plan.rooms.length) return 'crosshair'
    const under = hit(p, false)
    if (under?.edge) return under.edge.axis ? 'ns-resize' : 'ew-resize'
    return !under || (under.kind === 'room' && !(desk.sel?.kind === 'room' && desk.sel.i === under.i)) ? 'grab' : 'move'
  }

  return {
    cancel,
    hover,
    place,
    /** Turns what is being dragged. Returns false when nothing is that can turn. */
    turn(by) {
      if (!act?.going || !act.turn) return false
      act.turn(by)
      return true
    },
    /** The thing in hand comes from the shelf with the button still down: letting go over the plan puts it there. */
    lift() {
      carried = true
    },
    set space(on) {
      space = on
      svg.classList.toggle('sliding', on)
    },
    get dragging() {
      return !!act?.going
    }
  }
}
