// The run in numbers: the robot's own map, how much is clean and how fast that went, how far it is wrong about its place, and every room.
import { clock, percent } from '../shell.js'
import { Curve } from './curve.js'
import { $, make, write } from './dom.js'
import { RobotMap } from './map.js'

const PACE = 20, // seconds a square metre usually takes, all the driving around included
  CALM = 500 // milliseconds a number stays before the next one, or nobody could read it

/**
 * @param ui   what shell() returned
 * @param onGo called with { at: [x, y] } or { room } when somebody sends the robot somewhere
 * @param onPosition called with 'own' or 'perfect' when somebody chooses how it knows where it is
 */
export function panel({ ui, onGo, onPosition }) {
  const map = new RobotMap(),
    curve = new Curve($('curve'), (time, part) => `${clock(time)}: ${percent(part)}`)
  let world = null,
    rooms = [], // square metres it can clean in each
    state = {},
    back = null,
    position = 'own',
    off = 0, // metres between where it is and where it believes it is, evened out
    close = false, // the robot is seen from close by, with a ring where it believes it is
    said = 0

  $('map').addEventListener('click', (e) => back && onGo({ at: back(e.offsetX, e.offsetY) }))

  for (const b of document.querySelectorAll('[data-position]'))
    b.addEventListener('click', () => b.dataset.position !== position && onPosition(b.dataset.position))

  function place() {
    const { t } = ui,
      cm = Math.round(off * 100)
    said = performance.now()
    write($('placeText'), position === 'perfect' ? t.placePerfect : (close ? t.placeRing : t.placeOwn)(cm))
  }

  function list() {
    if (!world) return
    $('rooms').replaceChildren(
      ...world.rooms.map((r, i) => {
        const b = make('button', { type: 'button' }, make('span', {}, r.name[ui.lang]), make('small'))
        b.addEventListener('click', () => onGo({ room: i }))
        return make('li', {}, b)
      })
    )
  }

  function status() {
    const { t, lang } = ui,
      room = world?.rooms[state.room]?.name[lang]
    if (!state.phase) return t.loading
    return state.phase === 'clean' && room ? t.cleanIn(room) : t[state.phase]
  }

  function numbers() {
    const { t, number } = ui,
      p = percent(state.progress || 0)
    write($('status'), status())
    write($('now'), state.skip ? t.skipping(p) : t.now(status(), p))
    write($('cleaned'), p)
    write($('time'), clock(state.time || 0))
    write($('way'), number(state.travelled || 0) + '\u00a0m')
    write($('bumps'), number(state.bumps || 0))
    ;[...$('rooms').children].forEach((li, i) => {
      const b = li.firstChild,
        part = state.rooms?.[i] || 0,
        here = String(i === state.room && state.phase !== 'done')
      b.style.setProperty('--p', part.toFixed(3))
      write(b.lastChild, rooms[i] === 0 ? t.closed : percent(part))
      if (b.getAttribute('aria-current') !== here) b.setAttribute('aria-current', here)
    })
  }

  return {
    map,
    /** Can this robot get into a room at all? */
    reaches: (room) => rooms[room] !== 0,
    /** Another flat, or another robot in it. */
    enter(next) {
      world = next
      rooms = []
      state = {}
      map.reset(null)
      list()
      numbers()
    },
    /** The run begins. */
    start({ grid, rooms: each, all }) {
      rooms = each
      state = { phase: 'undock' }
      off = 0
      map.reset(grid)
      curve.reset(60 + all * PACE)
      numbers()
      place()
    },
    /** How the robot knows where it is: 'own' or 'perfect'. */
    set position(how) {
      position = how
      for (const b of document.querySelectorAll('[data-position]'))
        b.setAttribute('aria-pressed', String(b.dataset.position === how))
      place()
    },
    set close(is) {
      if (is === close) return
      close = is
      place()
    },
    /** Where it is and where it believes it is, both { x, y }. Its map shows only the second. */
    at(real, own) {
      map.pose = own || real
      const d = own ? Math.hypot(own.x - real.x, own.y - real.y) : 0
      off += (d - off) * 0.1
    },
    hear(m) {
      state = m
      if (m.map) map.cells = m.map
      if (m.scan) map.scan = { ...m.scan, ...m.own?.scan }
      map.route = (m.own || m).route
      if (m.phase === 'done') map.scan = null // the finished map speaks for itself
      curve.add(m.time, m.progress, m.phase === 'done')
    },
    draw() {
      if (!world) return
      numbers()
      if (position === 'own' && state.phase !== 'done' && performance.now() - said > CALM) place()
      back = map.draw($('map'), world.bounds)
    },
    translate() {
      list()
      numbers()
      place()
    }
  }
}
