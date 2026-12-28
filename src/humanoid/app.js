// The humanoid's page: ties the walking robot, the 3D view and the panel together. The simulation is light enough to run here.
import { address, open } from '../flats.js'
import { $, make, write } from '../front/dom.js'
import { inset } from '../front/layout.js'
import { picker } from '../front/picker.js'
import { homeFrom } from '../plan/home.js'
import { shell } from '../shell.js'
import { GridWorld } from '../world.js'
import { byHand } from './byhand.js'
import { Home } from './home.js'
import { Humanoid, STEP } from './humanoid.js'
import { ITEMS } from './items.js'
import { HomeMap } from './map.js'
import { examples, jobs } from './offer.js'
import { understand } from './speech.js'
import { Stage } from './stage.js'
import { TEXT } from './text.js'
import { Todo } from './todo.js'

const NOWHERE = { at: [0, 0], size: [0, 0], heading: 0 } // a flat without room for a vacuum's dock may still do for a robot on legs
const stage = $('stage'),
  ui = shell({ page: 'humanoid', text: TEXT, onChange: translate }),
  flats = picker({ ui, onPick: move })

let scene,
  home,
  bot,
  map,
  todo,
  speed = 2,
  paused = false,
  owed = 0,
  shown = {}

function translate() {
  flats.translate()
  $('hint').textContent = ui.t.hint
  $('reply').textContent = ''
  shown = {}
  if (!bot) return
  offer()
  report()
}
const once = (key, value, act) => {
  if (shown[key] === value) return
  shown[key] = value
  act()
} // touch the page only when something changed

function move(choice) {
  location.assign(location.pathname + address(choice, { search: location.search, hash: '' }))
}

// ---------- jobs ----------
/** Buttons for what can be done in this flat, and sentences to try. */
function offer() {
  const list = jobs(home, ui.t),
    button = (j, cls) => {
      const b = make('button', { type: 'button', className: cls }, j.label)
      b.dataset.task = j.id
      b.addEventListener('click', () => say(j.say))
      return b
    }
  if (!list.length)
    for (const [e, key] of [
      ['title1', 'bare1'],
      ['title2', 'bare2'],
      ['lead', 'bare']
    ])
      document.querySelector(`[data-t="${e}"]`).textContent = ui.t[key]
  $('mess').hidden = $('known').hidden = !home.items.length
  $('start').replaceChildren(...list.map((j, i) => button(j, i ? 'also' : 'do')))
  $('tasks').replaceChildren(...list.map((j) => button(j, '')))
  const tries = examples(home, ui.t)
  $('try').hidden = !tries.length
  $('examples').replaceChildren(
    ...tries.map((text) => {
      const b = make('button', { type: 'button' }, text)
      b.addEventListener('click', () => {
        $('say').value = text
        say(text)
      })
      return make('li', {}, b)
    })
  )
}

/** Why a wish cannot come true, in one sentence. */
function sorry(g) {
  const { t } = ui
  if (g.kind === 'unclear') {
    const [k] = g.items
    return home.homeOf[k]
      ? t.unclear(
          k,
          home.places.find((p) => home.accepts(p, k))
        )
      : t.absent(k)
  }
  if (g.kind === 'unfit') return t.unfit(g.item, home.place(g.place))
  if (g.kind === 'absent') return t.absent(g.item)
  if (g.kind === 'nowhere') return t.nowhere(g.what)
  const other = g.what === 'wipe' && g.place && home.place(home.wiping().place)
  return other ? t.unwiped(home.place(g.place), other) : t.cannot[g.what]
}

let half = '' // a sentence that named a thing but no place: the next one may bring the rest
/** Do as told and return true, or say next to the words why not. */
function say(text) {
  const answer = (words = '') => write($('reply'), words)
  let goals = understand(text, home)
  if (!goals.length && half) goals = understand(`${half} ${text}`, home)
  half = goals.length === 1 && goals[0].kind === 'unclear' ? text : ''
  answer()
  if (!goals.length) {
    answer(ui.t.unknown)
    return false
  }
  if (goals[0].kind === 'mess') {
    mess()
    look()
    goals.shift()
    if (!goals.length) return true
  }
  const busy = bot.asked,
    bad = bot.command(goals)
  if (bad.length === goals.length) {
    answer(sorry(bad[0]))
    return false
  }
  stepBack()
  look()
  if (goals[0].kind === 'stop') {
    ui.note(ui.t.stopped)
    return true
  }
  if (bad.length) ui.note(sorry(bad[0]), 8000)
  else ui.quiet()
  todo.begin(busy)
  pause(false)
  if (scene.view === 'whole') see('follow')
  return true
}
/** On a phone the picture may be above the screen, and now there is something to see in it. */
function look() {
  if (stage.getBoundingClientRect().top > -60) return
  document.activeElement?.blur() // the keyboard would cover half of it
  stage.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
}
/** Walk to a point of the floor; false when the robot cannot get there. */
function goTo(p) {
  const s = p && home.spotNear(...p)
  if (!s || Math.hypot(s.x - p[0], s.y - p[1]) > 0.35) return false
  todo.begin(bot.asked)
  bot.command([{ kind: 'go', x: s.x, y: s.y, road: s.road }])
  scene.setFlag(s)
  stepBack()
  pause(false)
  return true
}
function mess() {
  bot.mess()
  todo.begin(bot.asked)
  ui.note(ui.t.messed)
}

// ---------- the panel ----------
const placeOf = (slot) => home.slots[slot]?.place || home.place(home.spots[slot]?.place)

function doing() {
  const { t } = ui,
    d = bot.doing
  if (!d) return t.idle
  if (d.do === 'go') return t.walk
  if (d.do === 'rest') return t.rest
  if (d.do === 'search') return d.items.length ? t.now.search(d.items) : t.looking
  return (bot.path.length ? t.going : t.now)[d.do](d.item, placeOf(d.at))
}

/** One line of the to-do list: what, from where to where, how far. */
function line(r) {
  const { errand, done, item } = ui.t,
    lost = r.state === 'lost',
    what = { carry: () => item(r.item), find: () => errand.find(r.item), go: () => errand.go }[r.kind],
    way =
      r.kind === 'carry' ? (lost ? errand.lost(r.to) : errand.way(r.from, r.to)) : (lost && errand.needs[r.kind]) || ''
  return {
    what: r.kind === 'wipe' ? errand.wipe(r.places) : r.kind === 'water' ? errand.water(r.plants) : what(),
    way,
    state: { done: done.ready, held: r.kind === 'carry' ? done.carried : '', now: done.current }[r.state] || ''
  }
}

function report() {
  const { t } = ui
  write($('status'), doing())
  write($('caption'), doing())
  const rows = todo.update(bot),
    lines = rows.map(line)
  once('todo', JSON.stringify([rows.map((r) => r.state), lines]), () => {
    $('todo').replaceChildren(
      ...rows.map((r, i) => {
        const { what, way, state } = lines[i],
          li = make('li', { 'data-state': r.state }, make('span', { className: 'tick', 'aria-hidden': 'true' }))
        li.append(make('span', { className: 'what' }, make('b', {}, what), ...(way ? [make('small', {}, way)] : [])))
        if (state) li.append(make('span', { className: r.state === 'done' ? 'sr' : 'state' }, state))
        if (r.state === 'now') li.setAttribute('aria-current', 'step')
        return li
      })
    )
    const total = rows.length,
      ready = rows.filter((r) => r.state === 'done').length
    write($('count'), total > 1 ? `${ready}/${total}` : '')
    stage.classList.toggle('busy', bot.asked)
  })
  $('stop').disabled = !bot.asked

  const held = bot.hands.map((h) => h.item),
    where = home.items.map((k) =>
      held.includes(k) ? t.inHand : bot.belief[k] ? t.place(placeOf(bot.belief[k]), 'at') : t.unseen
    )
  once('where', where.join('|'), () =>
    $('things').replaceChildren(
      ...home.items.map((k, i) =>
        make(
          'li',
          { className: bot.belief[k] || held.includes(k) ? '' : 'unseen' },
          make('span', {}, t.item(k)),
          make('small', {}, where[i])
        )
      )
    )
  )
  for (const e of bot.events.splice(0)) hear(e)
  if (!bot.goals.some((g) => g.kind === 'go')) scene.setFlag(null)
}

let told = false // the job ended with a message of its own, which says more than "done"
function hear(e) {
  const { t } = ui,
    p = placeOf(e.slot) || home.place(e.place)
  if (e.kind === 'done') {
    if (!told && todo.rows.some((r) => r.kind !== 'go')) ui.note(t.finished(todo.finished))
    told = false
    return
  }
  const say = {
    found: () => t.found(e.item, p),
    lost: () => t.lost(e.item),
    full: () => t.full(e.item, p),
    stuck: () => t.stuck
  }[e.kind]
  if (say) {
    told = !bot.goals.length
    ui.note(say(), 7000)
  } else if (e.kind === 'gone' && bot.asked) ui.note(t.gone(e.item, p))
}

// ---------- buttons ----------
const press = (selector, on) =>
  document.querySelectorAll(selector).forEach((b) => b.setAttribute('aria-pressed', String(on(b))))
function setSpeed(v) {
  speed = v
  press('[data-speed]', (b) => +b.dataset.speed === v)
}
function pause(v) {
  paused = v
  $('pause').setAttribute('aria-pressed', String(v))
}
function see(v) {
  scene.setView(v)
  press('[data-view]', (b) => b.dataset.view === v)
  stage.dataset.view = v
}
// The headline has said its piece: the flat gets the whole stage.
function stepBack() {
  if (stage.dataset.look === 'later') return
  stage.dataset.look = 'later'
  scene.widen()
}

function wire() {
  for (const b of document.querySelectorAll('button[data-view]')) b.addEventListener('click', () => see(b.dataset.view))
  for (const b of document.querySelectorAll('[data-speed]'))
    b.addEventListener('click', () => setSpeed(+b.dataset.speed))
  $('controls').addEventListener('click', stepBack)
  $('pause').addEventListener('click', () => pause(!paused))
  $('mess').addEventListener('click', mess)
  $('send').disabled = false // until now there was nobody to listen
  $('stop').addEventListener('click', () => say('stop'))
  $('command').addEventListener('submit', (e) => {
    e.preventDefault()
    const field = $('say'),
      text = field.value.trim()
    if (!text) return
    if (say(text)) field.value = ''
    else field.select() // the next words take its place
  })
  const c = $('scene')
  let down = null
  c.addEventListener('pointerdown', (e) => {
    down = e.isPrimary ? [e.clientX, e.clientY] : null
  })
  c.addEventListener('pointerup', (e) => {
    if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 6 && scene.view !== 'eye') {
      const k = scene.thingAt(e.clientX, e.clientY)
      if (k) {
        // A click on a thing begins a sentence about it.
        $('say').value = `${ui.lang === 'pl' ? ITEMS[k].pl[1] + ' na' : ITEMS[k].en + ' to the'} `
        $('say').focus()
      } else if (!goTo(scene.pick(e.clientX, e.clientY))) ui.note(ui.t.noWay)
    }
    down = null
  })
  c.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, -0.08], ArrowDown: [0, 0.08] }[e.key]
    if (d && scene.view !== 'eye') {
      e.preventDefault()
      scene.turn(...d)
    }
  })
  $('map').addEventListener('click', (e) => {
    $('hint').textContent = goTo(map.at(e.offsetX, e.offsetY)) ? ui.t.hint : ui.t.noWay
  })
}

let last = 0,
  since = 0
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000 || 0)
  last = now
  if (!paused) {
    owed = Math.min(owed + dt * speed, 0.1 * speed)
    while (owed >= STEP) {
      bot.step()
      owed -= STEP
    }
  }
  scene.show(bot)
  scene.draw(dt, now)
  if ((since += dt) > 0.08) {
    since = 0
    report()
    map.draw(bot, scene.sight)
  }
}

/** The flat, with a list of its places: made from the plan, or brought along by a 3D model. */
async function settle() {
  let flat
  try {
    flat = await open()
  } catch (e) {
    console.error(e)
    const link = location.hash.includes('plan=')
    return ui.fail(
      !link ? 'failed' : /damaged/.test(e.message) ? 'damaged' : 'wrong',
      [
        ['sample', 'humanoid.html'],
        ['drawOwn', 'draw.html']
      ],
      e.message
    )
  }
  ui.keep(flat)
  flats.set(flat)
  const known = flat.home ? byHand(await flat.home()) : homeFrom(flat.flat)
  if (!known)
    return ui.fail('noFloor', [
      ['editor', 'draw.html' + address(flat)],
      ['sample', 'humanoid.html']
    ])
  home = new Home(...known)
  return flat
}

async function main() {
  try {
    scene = new Stage($('scene'), $('views'), inset)
  } catch (e) {
    console.error(e)
    return ui.fail('noWebgl', [['vacuum', './']])
  }
  const flat = await settle()
  if (!flat) return
  const world = new GridWorld(flat.data, flat.dock || NOWHERE)
  bot = new Humanoid(home, { seed: 3 })
  todo = new Todo(home)
  map = new HomeMap($('map'), home, world.bounds, (x, y) => world.roomAt(x, y) >= 0)
  await scene.load(world, flat.build, (p) => ($('bar').style.transform = `scaleX(${p})`))
  scene.placeHome(home)
  wire()
  translate()
  scene.show(bot)
  scene.focus.set(bot.x, 0, bot.y)
  scene.open()
  stage.classList.remove('waiting')
  stage.classList.add('ready')
  scene.gl.setAnimationLoop(frame)
  flats.gather()
}
main().catch((e) => {
  console.error(e)
  ui.fail('failed', [['sample', 'humanoid.html']])
})

addEventListener('hashchange', () => location.reload()) // another flat was pasted into the address

if (new URLSearchParams(location.search).has('debug'))
  window.flatbot = {
    get scene() {
      return scene
    },
    get home() {
      return home
    },
    get bot() {
      return bot
    },
    say,
    setSpeed
  }
