// The check beside the plan: asks the judge in its worker after every change and says what it found in plain sentences, and then what
// to move so that the robot gets there.
import { phrase } from '../advice.text.js'
import { shown } from '../fit.js'
import { shifted } from '../moves.js'
import { FURNITURE } from '../plan/furniture.js'
import { h } from './bench.js'
import { withHatch } from './board.js'
import { DOCKED } from './hands.js'

const $ = (id) => document.getElementById(id),
  REST = 250 // milliseconds without a change before anybody looks for advice: that takes longer than the check

/** @param look  called with the thing and the point a sentence is about, when somebody clicks it */
export function report(desk, look) {
  const worker = new Worker(new URL('./judge.worker.js', import.meta.url), { type: 'module' }),
    adviser = new Worker(new URL('../advice.worker.js', import.meta.url), { type: 'module' })
  let asked = 0,
    advice = new Map(), // from a finding to what helps
    later = 0,
    waiting = null,
    working = false,
    fresh = false, // the verdict is about the plan as it is now, so its indexes can be trusted
    slow = 0

  // Only the newest plan matters: while one is being checked, later ones replace each other in the queue.
  function ask() {
    waiting = { id: ++asked, plan: desk.plan, robot: desk.robot }
    fresh = false
    clearTimeout(later)
    if (!working) send()
  }
  function send() {
    working = true
    worker.postMessage(waiting)
    waiting = null
    clearTimeout(slow)
    slow = setTimeout(() => $('verdict').classList.add('checking'), 900)
  }
  function next() {
    working = false
    if (waiting) return send()
    clearTimeout(slow)
    $('verdict').classList.remove('checking')
  }
  worker.onmessage = ({ data }) => {
    next()
    desk.verdict = withHatch(data)
    fresh = data.id === asked
    advice = new Map()
    write()
    desk.redraw()
    if (fresh) later = setTimeout(help, REST)
  }
  function help() {
    const gaps = desk.verdict.findings.filter((f) => f.kind === 'gap'),
      places = gaps.map((f) => f.place),
      id = asked
    adviser.onmessage = ({ data }) => {
      if (data.id !== asked || !fresh || !data.advice) return
      advice.set(gaps[data.k], data.advice)
      write()
    }
    adviser.postMessage({ id, plan: { ...desk.plan, dock: desk.dock }, robot: desk.robot, places })
  }
  adviser.onerror = (e) => console.error(e.message)
  worker.onerror = (e) => {
    console.error(e.message)
    next() // one plan it cannot check must not stop the checks after it
  }

  const cm = (v) => desk.short(Math.round(v * 1000) / 10)
  // Findings speak of indexes; people want names.
  function sentence(f) {
    const t = desk.t.findings,
      { plan, lang } = desk,
      type = (k) => (typeof k === 'number' ? plan.furniture[k].type : k)
    if (f.kind === 'gap') {
      const { things } = f.cause
      return t.gap({
        rooms: f.rooms.map(desk.roomName),
        whole: f.whole,
        area: desk.number(f.area, 1),
        gap: shown(f.gap),
        wide: cm(f.wide),
        need: cm(f.need),
        cause: things
          ? { things: things.map(type), legs: things[0] === things[1] && typeof things[0] === 'number' }
          : f.cause
      })
    }
    if (f.kind === 'sealed') return t.sealed({ room: desk.roomName(f.room), area: desk.number(f.area, 1) })
    if (f.kind === 'closed') return t.closed({ rooms: f.rooms.map(desk.roomName) })
    if (f.kind === 'shut') return t.shut({ room: desk.roomName(f.room), things: f.things.map(type) })
    if (f.kind === 'low')
      return t.low({
        need: cm(f.need),
        list: [...new Set(f.things.map(({ index, clearance }) => `${type(index)} ${clearance}`))].map((s) => {
          const [kind, clearance] = s.split(' ')
          return [FURNITURE[kind][lang], cm(+clearance)]
        })
      })
    const name =
      'opening' in f ? desk.t[plan.openings[f.opening].kind] : 'thing' in f ? FURNITURE[type(f.thing)][lang] : ''
    return t[f.kind]({ name })
  }

  // The thing to choose when a sentence is clicked.
  function about(f) {
    if (f.kind === 'stuck') return DOCKED
    if (f.things?.length && f.kind === 'shut') return { kind: 'furniture', i: f.things[0] }
    if ('room' in f) return { kind: 'room', i: f.room }
    if ('opening' in (f.cause || f)) return { kind: 'opening', i: (f.cause || f).opening }
    const thing = 'thing' in f ? f.thing : f.cause?.things[0]
    return typeof thing === 'number' ? { kind: 'furniture', i: thing } : null
  }

  /** What helps, under the sentence it belongs to. */
  function tip(f) {
    const a = advice.get(f)
    if (!a) return []
    const move = a.kind === 'move',
      type = move && desk.plan.furniture[a.piece].type,
      { text, gain, bound } = phrase(a, { type, lang: desk.lang, number: desk.number, quarter: null })
    if (!move) return [h('p', { className: 'tip' }, text)]
    // The dock stays where it is: the advice is about this one, and it might choose another place now.
    const { at, heading } = desk.dock,
      next = shifted({ ...desk.plan, dock: { at, heading } }, a),
      ghost = (item) => () => {
        if (!fresh || desk.tool) return
        desk.ghost = item && { item }
        desk.redraw()
      },
      b = h(
        'button',
        {
          type: 'button',
          onclick: () => {
            if (!fresh) return
            ghost(null)()
            if (desk.commit(next)) desk.select({ kind: 'furniture', i: a.piece })
          }
        },
        desk.t.doIt
      ),
      box = h(
        'div',
        { className: 'tip' },
        h('span', {}, `${text}: ${gain}`, ...(bound ? [h('small', {}, bound)] : [])),
        b
      )
    box.onpointerenter = b.onfocus = ghost(next.furniture[a.piece])
    box.onpointerleave = b.onblur = ghost(null)
    return [box]
  }

  function write() {
    const { t, verdict } = desk,
      rooms = desk.plan.rooms.length
    if (!fresh) return // the next one is on its way
    const troubles = verdict.findings.filter((f) => f.kind !== 'low').length,
      line = $('verdict')
    line.textContent = !rooms ? t.nothing : troubles ? t.some(troubles) : t.all
    line.classList.toggle('good', rooms > 0 && !troubles)
    line.classList.toggle('bad', troubles > 0)
    $('cleans').textContent = verdict.open
      ? `${t.cleans(desk.number(verdict.reached, 1), desk.number(verdict.open, 1))}${troubles ? '' : ` ${t.rest}`}`
      : ''
    $('findings').replaceChildren(
      ...verdict.findings.map((f) => {
        const text = sentence(f).replace(/(\d) (?=cm|m²)/g, '$1\u00a0'), // a number stays with its unit
          thing = about(f)
        if (f.kind === 'closed') {
          const door = () => desk.take({ kind: 'opening', type: 'door' })
          return h('li', {}, h('button', { type: 'button', title: t.addDoor, onclick: door }, text))
        }
        if (!thing && !f.at) return h('li', {}, h('p', {}, text))
        const point = (at) => () => {
          desk.spot = at || null
          desk.redraw()
        }
        const b = h('button', { type: 'button', title: t.show, onclick: () => fresh && look(thing, f.at) }, text)
        b.onpointerenter = b.onfocus = point(f.at)
        b.onpointerleave = b.onblur = point(null)
        return h('li', {}, b, ...tip(f))
      })
    )
  }
  return { ask, write }
}
