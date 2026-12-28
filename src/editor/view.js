// Which part of the plan is on the screen: all of it, closer, or the place a sentence is about. Knows what covers the board.
import { expand } from '../plan/plan.js'
import { clamp } from './shape.js'
import { boxOf } from './things.js'

const $ = (id) => document.getElementById(id),
  narrow = matchMedia('(max-width: 820px), (max-height: 520px)'),
  low = matchMedia('(max-height: 520px)')

/** The box a thing takes up in the plan. */
function boundsOf({ plan, dock }, { kind, i }) {
  const around = (list) => [0, 1, 2, 3].map((k) => Math[k < 2 ? 'min' : 'max'](...list.map((q) => q[k]))),
    near = ([x, y], r = 0.5) => [x - r, y - r, x + r, y + r]
  if (kind === 'room') return around(plan.rooms[i].rects)
  if (kind === 'furniture') return boxOf(plan.furniture[i])
  if (kind === 'wall') return around([plan.walls[i].from, plan.walls[i].to].map((p) => near(p, 0.1)))
  return near(kind === 'dock' ? dock.at : plan.openings[i].at)
}

export function view(board, desk) {
  /** The part of the board that nothing covers, as distances from its edges. */
  function margins() {
    const stage = $('stage').getBoundingClientRect(),
      tools = $('tools').getBoundingClientRect(),
      under = Math.min(tools.top, $('bench').getBoundingClientRect().top)
    return narrow.matches
      ? { left: 20, right: low.matches ? 76 : 20, top: 72, bottom: stage.bottom - under + 16 }
      : { left: tools.right - stage.left + 40, right: 40, top: 88, bottom: 96 }
  }

  function whole() {
    const { plan, picture: p } = desk
    let box = [0, 0, 7, 5]
    if (plan.rooms.length) {
      // A single small room does not fill the board: the next one has to go somewhere.
      const [a, b, c, d] = expand(plan).bounds,
        more = [Math.max(0, 8 - c + a) / 2, Math.max(0, 5.5 - d + b) / 2]
      box = [a - more[0], b - more[1], c + more[0], d + more[1]]
    } else if (p) box = [p.x, p.y, p.x + p.w * p.scale, p.y + p.h * p.scale]
    board.frame(box, margins())
    desk.redraw()
  }

  /** How far each edge of a stretch of the plan is inside the free part of the board; below zero it is hidden. */
  function inside([a, b, c, d]) {
    const [w, h] = board.size,
      m = margins(),
      [x0, y0] = board.toScreen([a, b]),
      [x1, y1] = board.toScreen([c, d])
    return { left: x0 - m.left, right: w - m.right - x1, top: y0 - m.top, bottom: h - m.bottom - y1 }
  }

  return {
    margins,
    whole,
    zoom(k) {
      board.zoom(k)
      desk.redraw()
    },
    /** Steps back when a thing has outgrown the board. */
    fit(sel) {
      if (Math.min(...Object.values(inside(boundsOf(desk, sel)))) < 0) whole()
    },
    /** Slides the board by as little as it takes to show a thing, or the place around a point. */
    reveal(sel, at) {
      const { left, right, top, bottom } = inside(
          at ? [at[0] - 1, at[1] - 1, at[0] + 1, at[1] + 1] : boundsOf(desk, sel)
        ),
        shift = (before, after) => clamp(0, Math.min(-before, after), Math.max(-before, after))
      board.pan(shift(left, right), shift(top, bottom))
      desk.redraw()
    },
    /** On a phone the answers are below the plan. Whoever chooses one wants to see the plan again. */
    face: () => narrow.matches && $('stage').scrollIntoView({ block: 'start' })
  }
}
