// The flat editor: keeps the plan, its history and the tool in hand, and ties the board, the strip, the checks and the files together.
import { shown } from '../fit.js'
import { address, chosen, robotIn, shareable } from '../flats.js'
import { FURNITURE, piece } from '../plan/furniture.js'
import { check, expand, label, roomAt } from '../plan/plan.js'
import { shell } from '../shell.js'
import { SIZES, robotOf, sizeOf } from '../spec.js'
import { bench, h, numeric } from './bench.js'
import { Board } from './board.js'
import { hands } from './hands.js'
import { History } from './history.js'
import { keys } from './keys.js'
import { report } from './report.js'
import { addRoom, apart, changeRoom, joinRooms, limit, removeRoom, sizeRoom } from './rooms.js'
import { areaOf, insideLength, outlineOf } from './shape.js'
import { shelf } from './shelf.js'
import { starter } from './start.js'
import * as store from './store.js'
import { TEXT, TILED, unnamed } from './text.js'
import { LISTS, keepIn, put, turned, twin } from './things.js'
import { view } from './view.js'

const $ = (id) => document.getElementById(id),
  EMPTY = { flatbot: 1, name: '', height: 2.6, rooms: [], openings: [], furniture: [] },
  coarse = matchMedia('(pointer: coarse)')

const ui = shell({ page: 'draw', text: TEXT, onChange: relabel }),
  board = new Board($('board'))
let steps = new History(EMPTY),
  choice = null, // what the address asked for, until the first change makes the flat the visitor's own
  own = false,
  kept = true, // the browser agreed to remember the plan
  frame = 0

// ---------- the desk: what the hands, the strip and the checks may see and use ----------
const desk = {
  plan: EMPTY,
  sel: null, // { kind, i }
  tool: null,
  ghost: null, // where the thing in hand would land
  sketch: null, // the room being drawn
  line: null, // the line being measured
  guides: [],
  busy: false, // something is being dragged
  picture: null,
  robot: robotIn(),
  verdict: null,
  spot: null, // the gap somebody asks about
  get t() {
    return ui.t
  },
  get lang() {
    return ui.lang
  },
  get dock() {
    return desk.plan.dock || desk.verdict?.dock || null
  },
  get touch() {
    return coarse.matches
  },
  get own() {
    return own
  },
  margins: () => margins(),
  number: ui.number,
  short: (v) => ui.number(v, v % 1 ? 1 : 0),
  metres: (v) => `${ui.number(v, 2)} m`,
  note: (key) => ui.note(ui.t[key]),

  /** Shows a plan without keeping it, while something is being dragged. */
  show(plan) {
    if (limit(plan)) return
    desk.plan = plan
    checks.ask()
    desk.redraw()
  },
  /** Keeps a plan as one step of the history. Returns false when it is more than a plan can hold. */
  commit(plan, tag) {
    const wrong = limit(plan)
    if (wrong) desk.note(wrong)
    else ui.quiet() // what the last message was about is over
    desk.plan = wrong ? steps.now : plan
    letGo()
    if (steps.put(desk.plan, tag)) changed()
    desk.refresh()
    return !wrong
  },
  redraw() {
    frame ||= requestAnimationFrame(() => {
      frame = 0
      paint()
    })
  },
  refresh(force) {
    paint()
    strip(force)
  },
  select(sel) {
    if (desk.sel?.kind === sel?.kind && desk.sel?.i === sel?.i) return
    desk.sel = sel
    desk.spot = null
    steps.rest()
    desk.refresh()
    board.focus(sel)
    if (sel && desk.touch) reveal(sel) // the strip has just come up, maybe right over it
  },
  take(tool, quiet) {
    Object.assign(desk, { tool, ghost: null, line: null, sketch: null, guides: [] })
    if (tool && !quiet) desk.sel = null
    if (tool) face()
    goods.press()
    if (!quiet) desk.refresh()
  },

  /** A freshly drawn room joins the plan and is chosen, ready to be named. */
  build(drawing, more) {
    if (!desk.commit(addRoom(desk.plan, drawing, { name: freshName() }))) return
    if (!more) desk.take(null, true)
    const i = desk.plan.rooms.length - 1
    desk.select({ kind: 'room', i })
    fit({ kind: 'room', i })
  },
  /** A new wall, for a stretch inside a room. Whoever starts with walls on an empty mat is told what to draw instead. */
  raise(wall) {
    const { walls = [], ...plan } = desk.plan,
      middle = [0, 1].map((k) => (wall.from[k] + wall.to[k]) / 2)
    if (roomAt(plan.rooms, ...middle) < 0) return desk.note('noRoomWall')
    if (desk.commit({ ...plan, walls: [...walls, wall] })) desk.select({ kind: 'wall', i: walls.length })
  },
  resize(i, axis, inside) {
    if (desk.commit(sizeRoom(desk.plan, i, axis, inside))) fit({ kind: 'room', i })
  },
  roomName: (i) => label(desk.plan.rooms[i].name, ui.lang),
  /** A room without a name gets a number. */
  name(i, name, typing) {
    const { floor } = desk.plan.rooms[i],
      tiled = TILED.has(name) && floor === 'oak'
    desk.commit(changeRoom(desk.plan, i, { name: name || freshName(i), floor: tiled ? 'tile' : floor }), `name ${i}`)
    if (!typing) steps.rest()
  },
  floor: (i, floor) => desk.commit(changeRoom(desk.plan, i, { floor })),
  join(i, k) {
    // The one that somebody has named gives its name to both.
    if (unnamed(desk.roomName(i)) && !unnamed(desk.roomName(k))) [i, k] = [k, i]
    desk.sel = null
    desk.commit(joinRooms(desk.plan, i, k))
    desk.select({ kind: 'room', i: i - (k < i ? 1 : 0) })
    desk.note('joined')
  },
  tint(i, color) {
    desk.commit(put(desk.plan, 'furniture', i, { ...desk.plan.furniture[i], color }), `tint ${i}`)
  },
  turn(by) {
    if (hand.turn(by)) return
    const { tool, ghost, sel, plan } = desk,
      go = (item) => turned(item, (item.rot || 0) + by)
    if (tool?.kind === 'furniture') {
      // From here on it stands as it was turned, and no longer turns its back to the walls by itself.
      const { rot } = go(ghost?.item || tool.item)
      desk.tool = { ...tool, turned: true, item: { ...tool.item, rot } }
      if (ghost) desk.ghost = { item: { ...ghost.item, rot } }
      desk.redraw()
    } else if (sel?.kind === 'furniture')
      desk.commit(put(plan, 'furniture', sel.i, keepIn(plan, go(plan.furniture[sel.i]))))
  },
  copy() {
    const { sel, plan } = desk
    if (sel?.kind !== 'furniture') return
    if (desk.commit({ ...plan, furniture: [...plan.furniture, twin(plan, sel.i)] }))
      desk.select({ kind: 'furniture', i: plan.furniture.length })
  },
  remove() {
    const { sel, plan } = desk
    if (!sel) return
    if (sel.kind === 'dock') return desk.freeDock()
    const name = say[sel.kind](sel.i).split(',')[0],
      list = LISTS[sel.kind]
    desk.sel = null
    desk.commit(
      sel.kind === 'room' ? removeRoom(plan, sel.i) : { ...plan, [list]: plan[list].filter((_, i) => i !== sel.i) }
    )
    $('board').focus({ preventScroll: true })
    ui.note(ui.t.removed(name))
  },
  freeDock() {
    const { dock: _, ...plan } = desk.plan
    desk.sel = null
    desk.commit(plan)
  },

  // ---------- the picture underneath ----------
  /** The line just drawn is this many metres long, so now the size of the whole picture is known. */
  scale(metres) {
    const { from, to } = desk.line,
      p = desk.picture,
      k = metres / Math.hypot(to[0] - from[0], to[1] - from[1])
    if (!Number.isFinite(k)) return
    desk.picture = { ...p, scale: p.scale * k, x: from[0] - (from[0] - p.x) * k, y: from[1] - (from[1] - p.y) * k }
    desk.keepPicture()
    desk.take(desk.plan.rooms.length ? null : { kind: 'room' })
    whole()
  },
  fade(strength) {
    desk.picture = { ...desk.picture, strength }
    desk.keepPicture()
    desk.redraw()
  },
  keepPicture: () => store.keepPicture(desk.picture),
  dropPicture() {
    desk.picture = null
    desk.keepPicture()
    desk.take(null)
  },

  /** What to do next, in one sentence. */
  hint() {
    const { tool, plan, touch } = desk,
      t = ui.t
    if (!tool) return !plan.rooms.length ? t.hintEmpty : touch ? t.hintSelectTouch : t.hintSelect
    if (tool.kind === 'furniture') return (touch ? t.hintPlaceTouch : t.hintPlace)(FURNITURE[tool.type][ui.lang])
    return t.hints[tool.type || tool.kind]
  }
}

// ---------- what things are called ----------
const say = {
  room(i) {
    const { rects } = desk.plan.rooms[i],
      outline = outlineOf(rects),
      long = (axis) => Math.max(...outline.filter((e) => e.axis === axis).map((e) => insideLength(rects, e)))
    return ui.t.item(desk.roomName(i), ui.number(long(1), 2), ui.number(long(0), 2))
  },
  opening(i) {
    const o = desk.plan.openings[i],
      w = o.w || board.doors.find((d) => d.index === i)?.w || 0
    return ui.t.opening(ui.t[o.kind], Math.round(w * 100))
  },
  furniture(i) {
    const p = piece(desk.plan.furniture[i])
    return ui.t.item(p[ui.lang], ...p.size.map((v) => ui.number(v, 2)))
  },
  wall: () => ui.t.wall,
  dock: () => ui.t.dock,
  floor: (i) => ({ name: desk.roomName(i), area: say.square(areaOf(desk.plan.rooms[i].rects)) }),
  metres: desk.metres,
  square: (v) => `${ui.number(v, 1)} m²`,
  cm: (v) => `${shown(v)} cm`
}
/** A numbered name for room `i`, or for the next one. */
function freshName(i = desk.plan.rooms.length) {
  const taken = desk.plan.rooms.map((_, k) => k !== i && desk.roomName(k))
  let n = i + 1
  while (taken.includes(ui.t.newRoom(n))) n++
  return ui.t.newRoom(n)
}

const { margins, whole, zoom, fit, reveal, face } = view(board, desk),
  hand = hands(board, desk),
  strip = bench($('bench'), desk),
  goods = shelf(desk, { lift: hand.lift, byKeys: keys({ board, desk, hand, whole, zoom, step, say }).use }),
  checks = report(desk, look),
  start = starter(desk, { lay, pick })

// ---------- showing ----------

function paint() {
  const { rooms } = desk.plan
  board.draw(desk, say)
  $('total').textContent = rooms.length
    ? ui.t.total(rooms.length, say.square(rooms.reduce((sum, r) => sum + areaOf(r.rects), 0)))
    : ''
}
/** Nothing stays chosen that is not in the plan any more. */
function letGo() {
  const { sel, plan } = desk
  if (sel && sel.kind !== 'dock' && !plan[LISTS[sel.kind]]?.[sel.i]) desk.sel = null
}

/** Shows what a sentence is about: chooses the thing and brings the place into view. */
function look(thing, at) {
  desk.take(null, true)
  desk.sel = null
  desk.select(thing)
  desk.spot = at || null
  reveal(thing, at)
  face()
}

// ---------- keeping and sharing ----------
let later = 0
const worth = (plan) => plan && (plan.rooms.length > 1 || plan.furniture.length > 0 || plan.openings.length > 0)

function changed() {
  if (!own) {
    const before = store.mine()
    if (worth(before) && JSON.stringify(before) !== JSON.stringify(desk.plan)) store.setAside(before)
    own = true
    choice = null
    here({ flat: 'mine' })
    desk.keepPicture()
  }
  clearTimeout(later)
  later = setTimeout(save, 400)
  checks.ask()
  buttons()
}
function save() {
  clearTimeout(later)
  if (!own || !desk.plan.rooms.length) return
  kept = store.keep(named())
  saved()
  links()
}
const saved = () =>
  ($('saved').textContent = !desk.plan.rooms.length ? '' : !own ? ui.t.sample : kept ? ui.t.saved : ui.t.unsaved)
const named = () => ({ ...desk.plan, name: desk.plan.name || ui.t.unnamed })
const packed = async () =>
  address({ id: 'link', spec: desk.robot }, { search: location.search, hash: await shareable(named()) })

async function links() {
  if (!desk.plan.rooms.length) return
  const now = { ...(own ? { id: 'mine' } : choice), spec: desk.robot }
  ui.keep(now)
  const to = own && !kept ? await packed() : address(now)
  $('watch').href = './' + to
  $('race').href = 'arena.html' + to
}

/** Writes the address without leaving the page. */
function here(change) {
  const q = new URLSearchParams(location.search)
  if (change.flat) q.delete('seed')
  for (const [k, v] of Object.entries(change)) q.set(k, v)
  history.replaceState(history.state, '', `${location.pathname}?${q}${change.flat ? '' : location.hash}`)
}

/** Puts another flat on the board. The one before is one undo away, and waits in the start dialog too. */
function lay({ plan: laid, ...from }, { fresh = false } = {}) {
  const plan = apart(laid)
  if (own && worth(desk.plan)) {
    save()
    store.setAside(named())
  }
  if (steps.now === EMPTY)
    steps = new History(plan) // nothing to go back to
  else steps.put(plan)
  steps.rest()
  own = fresh || from.id === 'mine'
  choice = from
  // The picture underneath belongs to the visitor's own flat: it goes when another one comes, and returns with it.
  desk.picture = null
  if (fresh) desk.keepPicture()
  else if (own) showPicture()
  Object.assign(desk, { plan, sel: null, verdict: null })
  desk.take(null, true)
  if (from.id !== 'link') here({ flat: from.id, ...(from.seed && { seed: from.seed }) })
  ui.quiet()
  if (fresh) save()
  title()
  saved()
  buttons()
  links()
  checks.ask()
  desk.refresh(true)
  whole()
  if (fresh && plan.rooms.length === 1) desk.select({ kind: 'room', i: 0 })
}

async function showPicture() {
  desk.picture = await store.keptPicture()
  desk.redraw()
}

async function copyLink() {
  const url = new URL('./' + (await packed()), location.href).href
  try {
    await navigator.clipboard.writeText(url)
    desk.note('copied')
  } catch {
    $('linkText').value = url
    $('linkbox').showModal()
    $('linkText').select()
  }
}

function pick(id) {
  $(id).value = ''
  $(id).click()
}
async function openFile(file) {
  if (!file) return
  if (file.type.startsWith('image/')) return trace(file)
  let raw
  try {
    raw = JSON.parse(await file.text())
  } catch {
    return complain(ui.t.badFile(ui.t.notJson))
  }
  try {
    lay({ id: 'mine', plan: check(raw) }, { fresh: true })
    $('start').close()
  } catch (e) {
    complain(ui.t.badFile(ui.t.wrongPlan(e.message)))
  }
}
/** Says what went wrong where it can be read: in the first dialog while that is open, over the plan otherwise. */
function complain(text) {
  if (!$('start').open) return ui.note(text, 8000)
  $('startLead').textContent = text
  $('startLead').classList.add('bad')
}
async function trace(file) {
  try {
    const p = await store.openPicture(file)
    desk.picture = { ...p, scale: 10 / Math.max(p.w, p.h), x: 0, y: 0, strength: 0.7 } // most flats are about this long; the next step sets it right
    desk.keepPicture()
    $('start').close()
    desk.take({ kind: 'scale' })
    whole()
  } catch {
    complain(ui.t.badPicture)
  }
}

let formats = null
async function listFormats() {
  formats ||= import('../plan/export.js').then(
    (m) => m.FORMATS || [],
    () => []
  )
  const all = await formats
  $('export').hidden = !all.length
  $('formats').replaceChildren(
    ...all.map((f) =>
      h(
        'li',
        {},
        h(
          'button',
          { type: 'button', onclick: () => handOver(f) },
          h('b', {}, label(f.name, ui.lang)),
          h('small', {}, label(f.hint, ui.lang))
        )
      )
    )
  )
}
async function handOver(format) {
  const plan = check(named()),
    file = store.fileName(label(plan.name, ui.lang))
  try {
    await store.exported(format, expand(plan), desk.robot, file, ui.lang)
  } catch (e) {
    console.error(e)
    desk.note('exportFailed')
  }
}

function step(way) {
  if (hand.dragging || !steps[way]()) return
  desk.plan = steps.now
  letGo()
  title()
  changed()
  desk.refresh(true)
}

// ---------- words, robot, buttons ----------
const title = () => document.activeElement === $('name') || ($('name').value = label(desk.plan.name, ui.lang))

function relabel() {
  const t = ui.t
  goods.fill()
  $('sizes').replaceChildren(
    ...SIZES.map(({ size: [d, high], name }) => {
      const b = h(
        'button',
        { type: 'button', onclick: () => setRobot(d, high) },
        name[ui.lang],
        h('small', {}, `${d} × ${desk.short(high)}`)
      )
      b.dataset.size = `${d}x${high}`
      return b
    })
  )
  $('shortcuts').replaceChildren(
    ...t.shortcuts.map(([keys, what]) =>
      h('div', {}, h('dt', {}, ...keys.split(/ +/).map((k) => h('kbd', {}, k))), h('dd', {}, what))
    )
  )
  $('name').placeholder = t.unnamed
  title()
  saved()
  showRobot()
  listFormats()
  checks.write()
  desk.refresh(true)
  if ($('start').open) start()
}

const robotSize = () => sizeOf(desk.robot).split('x').map(Number),
  robotFields = [0, 1].map((k) =>
    numeric(
      $(['across', 'high'][k]),
      [
        [20, 60, 0.5],
        [4, 30, 0.5]
      ][k],
      () => desk.short(robotSize()[k]),
      (v) => setRobot(...robotSize().with(k, v))
    )
  )
function showRobot() {
  robotFields.forEach((show) => show())
  for (const b of $('sizes').children) b.ariaPressed = String(b.dataset.size === sizeOf(desk.robot))
}
function setRobot(d, high) {
  desk.robot = robotOf(d, high)
  here({ robot: sizeOf(desk.robot) })
  showRobot()
  links()
  checks.ask()
}

function buttons() {
  const empty = !desk.plan.rooms.length
  $('undo').disabled = !steps.past.length
  $('redo').disabled = !steps.future.length
  $('link').disabled = $('export').disabled = empty
  for (const id of ['watch', 'race']) {
    $(id).ariaDisabled = String(empty)
    if (empty) $(id).removeAttribute('href')
  }
}

function wire() {
  const on = (id, act) => ($(id).onclick = act)
  on('undo', () => step('undo'))
  on('redo', () => step('redo'))
  on('zoomIn', () => zoom(1.25))
  on('zoomOut', () => zoom(0.8))
  on('whole', whole)
  on('help', () => $('keys').showModal())
  on('more', () => $('stage').classList.toggle('open'))
  on('shelfClose', () => $('stage').classList.remove('open'))
  on('trace', () =>
    desk.picture ? desk.take(desk.tool?.kind === 'picture' ? null : { kind: 'picture' }) : pick('photo')
  )
  on('open', () => pick('file'))
  on('fresh', start)
  on('link', copyLink)
  on('watch', save) // the page behind the link reads what is kept
  on('race', save)
  const unfold = (open) => {
    $('formats').hidden = !open
    $('export').ariaExpanded = String(open)
    if (open) $('formats').scrollIntoView({ block: 'end' })
  }
  on('export', () => unfold($('formats').hidden))
  for (const id of ['photo', 'file']) $(id).onchange = () => openFile($(id).files[0])
  $('name').oninput = () => desk.commit({ ...desk.plan, name: $('name').value }, 'name')
  $('name').onblur = () => steps.rest()
  for (const box of document.querySelectorAll('dialog')) {
    box.querySelector('.shut').onclick = () => box.close()
    box.onclick = (e) => e.target === box && box.close()
  }
  $('board').addEventListener('focusin', (e) => {
    const [kind, i] = (e.target.dataset.key || '').split(':')
    if (kind && !desk.tool) desk.select({ kind, i: +i })
  })
  // A number typed into a field counts as soon as something else is touched, before that changes what the strip is about.
  addEventListener(
    'pointerdown',
    (e) => {
      const field = document.activeElement
      if (field.matches('input') && field !== e.target) field.blur()
      if (!e.target.closest('.actions')) unfold(false) // the list of formats lies over the findings
    },
    true
  )
  addEventListener('dragover', (e) => e.preventDefault())
  addEventListener('drop', (e) => {
    e.preventDefault()
    openFile(e.dataTransfer.files[0])
  })
  addEventListener('pagehide', save)
  document.addEventListener('visibilitychange', () => document.hidden && save())
  let wide = 0
  new ResizeObserver(([{ contentRect }]) => {
    if (Math.abs(contentRect.width - wide) > 1) whole()
    wide = contentRect.width
    desk.redraw()
  }).observe($('stage'))
}

async function main() {
  wire()
  const flat = new URLSearchParams(location.search).get('flat'),
    linked = location.hash.includes('plan='),
    mine = store.mine()
  let first = !linked && mine ? { id: 'mine', plan: mine } : null,
    broken = '' // why the link did not work
  if (linked || (flat && flat !== 'mine' && flat !== 'model'))
    try {
      first = await chosen()
    } catch (e) {
      broken = e.message
    }
  $('stage').classList.add('ready')
  if (first) return lay(first)
  await showPicture()
  desk.refresh(true)
  whole()
  buttons()
  checks.ask()
  start()
  if (broken) complain(/damaged/.test(broken) ? ui.t.badLink : ui.t.badPlan(broken))
}
main()
if (new URLSearchParams(location.search).has('debug')) window.desk = { desk, board }
