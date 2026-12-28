// The editor without a mouse: tools that put things down by themselves, arrows that move them, and the shortcuts.
import { roomAt } from '../plan/plan.js'
import { moveRoom, sketch } from './rooms.js'
import { mm } from './shape.js'
import { LISTS, aim, drop, keepIn, put, seatDock } from './things.js'

const $ = (id) => document.getElementById(id),
  ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

/**
 * @param step  goes one step of the history: 'undo' or 'redo'
 * @param say   what a thing is called, for screen readers
 */
export function keys({ board, desk, hand, whole, zoom, step, say }) {
  /** Enter on a tool: the thing lands in the middle of the chosen room, and the arrows take it from there. */
  function use(tool) {
    const { plan, sel } = desk,
      [clientX, clientY] = board.size.map((v) => v / 2),
      middle = board.toPlan({ clientX, clientY }),
      home = plan.rooms[sel?.kind === 'room' ? sel.i : Math.max(0, roomAt(plan.rooms, ...middle))],
      at = home ? [0, 1].map((k) => (home.rects[0][k] + home.rects[0][k + 2]) / 2) : middle
    if (tool.kind === 'room') {
      const last = plan.rooms.flatMap((r) => r.rects).reduce((a, b) => (a && a[2] >= b[2] ? a : b), null),
        from = last ? [last[2], last[1]] : middle,
        s = sketch(plan, from, [from[0] + 3.12, from[1] + 2.62])
      if (s.ok) desk.build(s)
    } else if (tool.kind === 'wall') desk.raise({ from: at, to: [mm(at[0] + 1), at[1]], t: 0.12 })
    else {
      desk.take(tool)
      desk.ghost =
        tool.kind === 'furniture'
          ? { item: drop(plan, tool.item, at).item }
          : aim(plan, { kind: tool.type }, at, { reach: 30 })
      hand.place()
    }
  }

  function nudge(dx, dy) {
    const { sel, plan } = desk
    if (!sel) {
      board.pan(-dx * board.view.k * 4, -dy * board.view.k * 4)
      return desk.redraw()
    }
    const { kind, i } = sel,
      item = plan[LISTS[kind]]?.[i],
      go = ([x, y]) => [mm(x + dx), mm(y + dy)],
      keep = (next) => desk.commit(next, `nudge ${kind} ${i}`)
    if (kind === 'room') keep(moveRoom(plan, i, [dx, dy], 0.001))
    if (kind === 'dock') keep({ ...plan, dock: seatDock(plan, go(desk.dock.at)) })
    if (kind === 'wall') keep(put(plan, kind, i, { ...item, from: go(item.from), to: go(item.to) }))
    if (kind === 'furniture' && roomAt(plan.rooms, ...go(item.at)) >= 0)
      keep(put(plan, kind, i, keepIn(plan, { ...item, at: go(item.at) })))
    if (kind === 'opening') {
      const to = aim(plan, item, go(item.at), { index: i, snap: 0 })
      if (to) keep(put(plan, kind, i, to.opening))
    }
    $('said').textContent = say[kind](i)
  }

  function escape() {
    if (hand.cancel()) return
    if ($('stage').classList.contains('open')) $('stage').classList.remove('open')
    else if (desk.tool) desk.take(null)
    else if (desk.sel) {
      desk.select(null)
      $('board').focus({ preventScroll: true })
    }
  }

  const plain = {
      escape,
      r: (e) => desk.turn(e.shiftKey ? 15 : 90),
      n: () => desk.take({ kind: 'room' }),
      delete: () => desk.remove(),
      backspace: () => desk.remove(),
      '+': () => zoom(1.25),
      '=': () => zoom(1.25),
      '-': () => zoom(0.8),
      0: whole,
      '?': () => $('keys').showModal()
    },
    withCtrl = {
      z: (e) => step(e.shiftKey ? 'redo' : 'undo'),
      y: () => step('redo'),
      d: () => desk.copy()
    }

  addEventListener('keydown', (e) => {
    if (document.querySelector('dialog[open]')) return
    if (e.target.closest('input, select')) {
      if (e.key === 'Escape') $('board').focus()
      return
    }
    const key = e.key.toLowerCase(),
      ctrl = e.ctrlKey || e.metaKey
    if (hand.dragging && key !== 'escape' && key !== 'r') return // one thing at a time
    const act = ctrl ? withCtrl[key] : e.altKey ? null : plain[key]
    if (act) act(e)
    else if (ARROWS[e.key] && !e.altKey && !ctrl) nudge(...ARROWS[e.key].map((v) => v * (e.shiftKey ? 0.25 : 0.05)))
    else if (key === ' ' && !e.target.closest('button, a')) hand.space = true
    else return
    e.preventDefault()
  })
  addEventListener('keyup', (e) => e.key === ' ' && (hand.space = false))
  addEventListener('blur', () => (hand.space = false))

  return { use }
}
