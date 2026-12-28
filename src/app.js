// The front page. Ties the address, the simulation (a worker), the big picture and the panel together.
import { SENSES, address, chosen, measure, openModel, positionIn, robotIn, shareable, toShare } from './flats.js'
import { standing } from './front/aim.js'
import { blueprint } from './front/drawing.js'
import { $, write } from './front/dom.js'
import { fitting } from './front/fitting.js'
import { stacked } from './front/layout.js'
import { panel } from './front/panel.js'
import { picker } from './front/picker.js'
import { Playback } from './front/playback.js'
import { result } from './front/result.js'
import { shifted } from './moves.js'
import { percent, shell } from './shell.js'
import { ROBOT, sizeOf } from './spec.js'
import { TEXT } from './text.js'
import { GridWorld } from './world.js'

const FIRST_LOOK = 9, // seconds before the headline steps back
  LUCK = 7, // the first run in every flat is the same for everybody
  DRAWING = 1000, // milliseconds the laser needs to draw the plan
  still = matchMedia('(prefers-reduced-motion: reduce)'),
  pause = (ms) => new Promise((done) => setTimeout(done, ms)),
  looking = () => new Promise((done) => document.addEventListener('visibilitychange', done, { once: true })),
  stage = $('stage'),
  ui = shell({ page: 'vacuum', text: TEXT, onChange: translate }),
  tell = (text) => write($('say'), text), // for people who listen to the page: the few things worth interrupting them
  numbers = panel({ ui, onGo: go, onPosition: setPosition }),
  flats = picker({ ui, onPick: pick }),
  size = fitting({
    ui,
    onSize: (spec) => change(now, spec),
    onShow: point,
    onVisit: visit,
    onMove: rearrange,
    onUndo: putBack
  }),
  card = result({ ui, tell, onClose: () => view.scene.widen(), onAsk: explain }),
  play = new Playback((real, own) => {
    numbers.at(real, own)
    view.scene.drive(real.x, real.y, real.th)
    view.scene.believe(own)
  }, seen)

let now = null, // the flat on the screen: what measure() made of the address
  world = null,
  roam = null, // where in it this robot can get to
  asked = null, // where somebody has just sent it
  view = null, // { scene, solid } once there is a picture to draw on
  movers = null, // moves furniture in it
  before = [], // the flat before every piece that has been moved: { choice, move, href }
  loading = Promise.resolve(), // one flat at a time is being built
  ready = false, // the picture shows the flat we are in
  worker = null,
  state = {}, // the last news from the worker that the picture has caught up with
  why = null, // what it says about the floor that stayed dirty
  position = 'own', // how the robot knows where it is: it finds out, or it is told ('perfect')
  luck = LUCK,
  verdict = null, // a promise: the worker has measured the gaps
  measured = null, // keeps it
  run = 0, // every flat, robot and restart gets a number; news about an older one is ignored
  turn = 0, // the same for what the address asks for
  settled = 0, // the run in which this robot came into this flat: what fits stays true through every restart after it
  speed = 4,
  usual = speed, // what it was before a look through the robot's eyes
  paused = false,
  waiting = true, // the robot waits for the picture
  skipping = false,
  shown = false, // the result of this run has been shown
  look = 0 // seconds the headline has been there

function translate() {
  $('map').setAttribute('aria-label', ui.t.map)
  write($('hint'), matchMedia('(pointer: coarse)').matches ? ui.t.hintTouch : ui.t.hint)
  numbers.translate()
  flats.translate()
  size.translate()
  card.translate()
  if (ready) view.scene.mark(size.marks())
  $('skip').style.minWidth = ''
  if (!skipping) write($('skipText'), ui.t.skip)
}

// ---------- which flat ----------
/** The address of a flat on this page. That the robot has to find its way goes without saying. */
const at = (choice, here) => location.pathname + address({ ...choice, position: told() }, here),
  told = () => (position === 'own' ? null : position)
function pick(choice) {
  stepBack()
  history.pushState(null, '', at({ ...choice, spec: robotIn() }, { search: location.search }))
  upToPicture()
  follow()
}
// On a phone the picture is above the panel, and whoever asks to see something should see it.
function upToPicture() {
  if (stacked.matches) scrollTo({ top: 0, behavior: still.matches ? 'auto' : 'smooth' })
}

/** Does what the address says. */
async function follow() {
  const mine = ++turn
  now = null
  before = []
  numbers.position = position = positionIn() || 'own'
  leave()
  try {
    const choice = await chosen(),
      made = choice.plan ? measure(choice, robotIn()) : { ...choice, spec: ROBOT, flat: null, ...(await openModel()) }
    if (mine === turn && (await arrive(made, mine))) await build(made, mine)
  } catch (e) {
    console.error(e)
    if (mine !== turn) return
    const link = !now && location.hash.includes('plan=')
    lost(
      !link ? 'failed' : /damaged/.test(e.message) ? 'damaged' : 'wrong',
      [
        ['sample', './'],
        ['drawOwn', 'draw.html']
      ],
      e.message
    )
  }
}

/** The same flat with a robot of another size, or with a piece of furniture somewhere else. The model stays where it is. */
async function change(choice, spec, move) {
  if (!choice) {
    // the flat is still on its way: let it come with the new robot
    const here = new URL(location.href)
    here.searchParams.set('robot', sizeOf(spec))
    history.replaceState(null, '', here)
    return follow()
  }
  const mine = ++turn,
    stays = ready,
    { dock } = now,
    // Where nobody has said where the dock goes, it stays where it is: another one would make it another flat.
    made = measure({ ...choice, plan: choice.plan.dock || !dock ? choice.plan : { ...choice.plan, dock } }, spec),
    moving = move && stays && movers.slide(move)
  made.plan = choice.plan
  stepBack()
  if (!(await arrive(made, mine, !!move))) return
  await moving
  if (mine !== turn) return
  if (!stays) return build(made, mine)
  view.scene.refit(world)
  view.scene.placeDock(made.dock)
  brief()
  waiting = false
  hold()
}

/** Takes the advice: moves a piece and puts the changed plan into the address. `by`: { piece, dx, dy } */
async function rearrange(by) {
  const { spec, dock } = now,
    plan = shifted({ ...now.plan, dock: { at: dock.at, heading: dock.heading } }, by),
    hash = await shareable(plan),
    choice = { id: 'link', plan }
  before.push({ choice: now, move: { ...by, dx: -by.dx, dy: -by.dy }, href: location.href })
  history.pushState(null, '', at({ ...choice, spec }, { search: location.search, hash }))
  upToPicture()
  change(choice, spec, by)
}
function putBack() {
  const { choice, move, href } = before.pop()
  history.pushState(null, '', href)
  change(choice, now.spec, move)
}

// The old flat fades away.
function leave() {
  settled = ++run // the news about it is no longer news
  ready = false
  waiting = true
  hold()
  card.hide()
  stage.classList.remove('ready')
  $('bar').style.transform = ''
}

/** Everything about a flat except its picture. Returns false when the robot cannot live there or somebody wants another flat by now. */
async function arrive(made, mine, moved) {
  const link = await toShare({ ...made, position: told() })
  if (mine !== turn) return false
  now = made
  now.position = position // for the race: the same robot should do the same there
  waiting = true
  ui.mend()
  document.body.classList.remove('empty', 'homeless')
  history.replaceState(null, '', location.pathname + link)
  ui.keep(made)
  flats.set(made)
  size.wait(made, moved)
  for (const id of ['presets', 'exact', 'furnish']) $(id).hidden = !made.plan // a 3D model was cut at the height of the usual robot
  if (!made.dock) {
    ready = false
    sketch()
    lost('noDock', [
      ['editor', 'draw.html' + address(made)],
      ['sample', './']
    ])
    return false
  }
  world = new GridWorld(made.data, made.dock, made.spec)
  numbers.enter(world)
  const { data, dock, spec, flat } = made
  luck = LUCK
  begin({ world: data, dock, spec, flat, seed: luck })
  return true
}

async function build(made, mine) {
  let since = performance.now()
  sketch()
  const [{ mount }, { mover }, maker] = await Promise.all([
    import('./front/view.js'),
    import('./front/slide.js'),
    made.build || import('./view/flat.js').then((m) => m.buildFlat(made.flat))
  ])
  if (!view) {
    view = mount($('views'), { map: numbers.map, onPick: (at) => world.roomAt(...at) >= 0 && go({ at }), onAim: aim })
    movers = mover(view)
    stage.classList.toggle('plain', !view.solid)
    if (!view.solid) ui.note(ui.t.noWebgl, 12_000)
  }
  const { scene } = view
  await Promise.race([verdict, pause(700)]) // building keeps this thread busy, and the verdict should not wait for that
  await loading
  if (mine !== turn) return
  loading = scene.load(world, maker, (p) => ($('bar').style.transform = `scaleX(${p})`)).catch((e) => e)
  const wrong = await loading
  if (document.hidden) {
    // Opened in a tab for later: the show waits until somebody is there to see it.
    await looking()
    if (mine !== turn) return
    since = performance.now()
    sketch()
  }
  if (!still.matches) await pause(since + DRAWING - performance.now())
  if (mine !== turn) return
  if (wrong) throw wrong
  scene.placeDock(made.dock)
  if (stage.dataset.look === 'later') scene.widen()
  see('whole')
  scene.open()
  brief()
  scene.draw(0, performance.now())
  ready = true
  stage.classList.add('ready')
  setTimeout(
    () => {
      if (mine !== turn) return
      waiting = false
      hold()
      flats.gather()
    },
    view.solid ? 900 : 0
  )
}

// The plan as a drawing, until the model stands in its place.
function sketch() {
  const { clientWidth: w, clientHeight: h } = $('views')
  $('drawing').replaceChildren(now.flat ? blueprint(now.flat, w, h, stage.dataset.look) : '')
}

function lost(key, ways, why) {
  settled = ++run // whatever the worker is doing, nobody is watching
  state = {}
  card.hide()
  stage.classList.remove('ready')
  if (now) size.none()
  else flats.none()
  document.body.classList.add(now ? 'homeless' : 'empty')
  ui.fail(key, ways, why)
  tell($('loadingText').textContent)
}

/** What the picture has to know about this run, whichever came first: the picture or the news. */
function brief() {
  const { scene } = view,
    { home } = state,
    { fit } = size
  scene.setFlag(null)
  scene.setRoute([])
  if (home) scene.drive(home.x, home.y, home.th)
  scene.believe(position === 'own' ? home : null, null)
  if (fit) {
    scene.setBlocked(fit.mask, world)
    scene.hatch = 1
  }
  scene.mark(size.marks())
}

// Somebody is looking at a place in the list, or has stopped.
function point(place) {
  if (!ready) return
  movers.ghost(now.flat, place?.move || null)
  view.scene.setFlag(place && { x: place.at[0], y: place.at[1] })
  view.scene.mark(place ? [...size.marks().filter((m) => m.at !== place.at), place] : size.marks())
}

function visit(place) {
  if (!ready || !view.solid) return
  point(place)
  if (stage.dataset.view !== 'near') see('whole')
  view.scene.visit(place.at)
  frameAs('near') // none of the three views, so that "Whole flat" is there to go back
  stepBack()
  upToPicture()
}

/** Where the robot would stand there; null where there is no floor or nobody knows yet. */
const standsAt = (at) => at && roam && standing(world, roam, at)

function aim(at) {
  const place = ready ? standsAt(at) : null
  $('views').classList.toggle('aims', !!place)
  if (view) view.scene.aim(place?.at, place?.free)
}

// ---------- the worker ----------
function begin(order) {
  if (stage.dataset.look === 'later') view?.scene.widen()
  if (!worker) {
    worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })
    worker.onmessage = hear
    worker.onerror = (e) => {
      console.error(e.message)
      lost('failed', [['sample', './']])
    }
    worker.postMessage({ speed })
  }
  run++
  if (order.world) {
    settled = run
    verdict = new Promise((done) => (measured = done))
  }
  state = {}
  why = null
  skipping = shown = false
  paint()
  play.clear()
  worker.postMessage({ ...order, ...SENSES[position], run })
  hold()
}

function hear({ data: m }) {
  if (m.fit ? m.run < settled : m.run !== run) return
  if (m.start) {
    state = { phase: 'undock', home: m.start.home }
    roam = world.reach(state.home.x, state.home.y)
    numbers.start(m.start)
    play.clear()
    card.hide()
    if (ready) {
      view.scene.wipe()
      brief()
    }
  } else if (m.fit) {
    size.show({ fit: m.fit, flat: now.flat, spec: now.spec, rooms: world.rooms })
    measured()
    if (ready) brief()
    tell(`${flats.name}. ${size.verdict}`)
  } else if ('answer' in m) {
    view.scene.setFlag(m.answer || null)
    if (!m.answer) ui.note(refusal())
  } else if (m.why) {
    why = m.why
    if (shown) card.learn(why)
  } else {
    if (m.skip !== skipping) {
      skipping = m.skip
      paint()
    }
    play.push(m.poses, m.own?.poses, m)
  }
}

/** News from the worker, once the robot in the picture is where it was then. */
function seen(m) {
  const { scene } = view
  if (state.phase === 'errand' && m.phase !== 'errand') scene.setFlag(null)
  if (m.phase !== state.phase && ['explore', 'return'].includes(m.phase)) tell(ui.t[m.phase])
  const change = m.phase !== state.phase
  state = { ...m, home: state.home, docked: m.home }
  if (change) paint()
  if (m.phase === 'done') scene.setScan(null)
  else if (m.scan) scene.setScan(m.scan)
  scene.setRoute(m.skip ? [] : m.route)
  if (m.own) scene.believe(undefined, m.own.doubt)
  numbers.hear(m)
}

function finish() {
  shown = true
  const waited = document.activeElement === $('skip')
  view.scene.setRoute([])
  const { fit } = size
  card.show({
    choice: now,
    name: flats.name,
    state: { ...state, home: state.docked },
    fit,
    gap: size.gap,
    scene: view.scene,
    why
  })
  stepBack()
  view.scene.widen('card')
  tell(`${$('resultTitle').textContent}. ${$('resultText').textContent}`)
  if (waited) $('resultTitle').focus({ preventScroll: !stacked.matches })
}

/** Why is some of it still dirty? The answer is on the floor. */
function explain(picture) {
  view?.scene.explain(picture)
  if (!$('result').hidden) view.scene.widen(picture ? 'why' : 'card')
  if (!picture) return
  if (stage.dataset.view !== 'whole') see('whole')
  upToPicture()
}

// ---------- buttons ----------
const press = (selector, on) =>
  document.querySelectorAll(selector).forEach((b) => b.setAttribute('aria-pressed', String(on(b))))
// Nobody is watching a hidden page, but whoever skipped to the end may well look elsewhere until it is over.
const hold = () => worker?.postMessage({ paused: paused || waiting || (document.hidden && !skipping) })

// Why the robot will not go there.
function refusal() {
  if (state.phase === 'undock') return ui.t.wait
  const { at, room } = asked,
    never = at ? !standsAt(at)?.free : !numbers.reaches(room)
  return never ? ui.t.tooTight : ui.t.noWay
}

function go(where) {
  asked = where
  if (ready && state.phase) worker.postMessage({ go: where })
  if (paused) rest(false)
  if ('room' in where) upToPicture()
}
/** 'own': the robot finds out where it is, or 'perfect': it is told. The same run starts again, so that both can be compared. */
function setPosition(how) {
  numbers.position = position = how
  if (!now) return
  now.position = how
  ui.keep(now)
  history.replaceState(null, '', at(now))
  if (now.dock) begin({ restart: luck })
}
function setSpeed(v) {
  speed = v
  worker?.postMessage({ speed: v })
  press('[data-speed]', (b) => +b.dataset.speed === v)
}
function rest(v) {
  paused = v
  hold()
  $('pause').setAttribute('aria-pressed', String(v))
}
function frameAs(v) {
  stage.dataset.view = v
  press('button[data-view]', (b) => b.dataset.view === v)
}
function see(v) {
  const was = stage.dataset.view
  view?.scene.setView(v)
  frameAs(v)
  if (v === was) return
  if (was === 'near') point(null)
  if (v === 'eye') {
    usual = speed
    setSpeed(1) // at floor level anything faster is dizzying
  } else if (was === 'eye' && speed === 1) setSpeed(usual)
}
/** What the skip button says and whether there is anything left to skip or pause. */
function paint() {
  const over = state.phase === 'done',
    b = $('skip')
  if (skipping && !b.style.minWidth) b.style.minWidth = b.offsetWidth + 'px'
  b.setAttribute('aria-pressed', String(skipping))
  b.style.setProperty('--p', skipping ? (state.progress || 0).toFixed(3) : 0)
  write($('skipText'), skipping ? ui.t.skipping(percent(state.progress || 0)) : ui.t.skip)
  for (const id of ['skip', 'pause']) if ($(id).disabled !== (over && shown)) $(id).disabled = over && shown
}

// The headline has said its piece: the flat gets the whole stage.
function stepBack() {
  if (stage.dataset.look === 'later') return
  stage.dataset.look = 'later'
  view?.scene.widen()
}

addEventListener('keydown', (e) => {
  if (e.key !== ' ' || ![document.body, $('scene')].includes(e.target) || $('pause').disabled) return
  e.preventDefault()
  if (!e.repeat) rest(!paused)
})
$('controls').addEventListener('click', stepBack)
$('views').addEventListener('pointerdown', stepBack)
document.querySelectorAll('button[data-view]').forEach((b) => b.addEventListener('click', () => see(b.dataset.view)))
document.querySelectorAll('[data-speed]').forEach((b) => b.addEventListener('click', () => setSpeed(+b.dataset.speed)))
$('pause').addEventListener('click', () => rest(!paused))
$('skip').addEventListener('click', () => {
  if (paused) rest(false)
  if (!skipping && stage.dataset.view !== 'whole') see('whole')
  worker?.postMessage({ skip: !skipping })
})
$('again').addEventListener('click', () => {
  rest(false)
  luck = 1 + Math.floor(Math.random() * 1e6)
  begin({ restart: luck })
})
document.addEventListener('visibilitychange', hold)
addEventListener('popstate', follow)

// ---------- every picture ----------
let last = 0,
  since = 0
function frame(t) {
  requestAnimationFrame(frame)
  const gap = (t - last) / 1000 || 0,
    dt = Math.min(0.1, gap)
  last = t
  if (ready) {
    if (!paused && !waiting) play.advance(gap, speed, skipping || state.phase === 'done')
    view.scene.draw(dt, t)
    numbers.close = view.scene.close
    const busy = document.querySelector('.start:hover, .start:focus-within')
    if (stage.dataset.look !== 'later' && !waiting && !busy && (look += Math.min(1, gap)) > FIRST_LOOK) stepBack()
  }
  if ((since += dt) < 0.08) return
  since = 0
  numbers.draw()
  // "To the left" is what it looks like from here.
  if (ready && view.solid && view.scene.view !== 'eye') size.turn(Math.round(view.scene._now().azimuth / (Math.PI / 2)))
  if (skipping || $('pause').disabled) paint()
  if (state.phase === 'done' && !shown && play.idle && why) {
    finish()
    paint()
  }
}

follow()
requestAnimationFrame(frame)
if (new URLSearchParams(location.search).has('debug'))
  window.flatbot = {
    get scene() {
      return view?.scene
    },
    get state() {
      return state
    },
    get lag() {
      return play.steps.length
    },
    worker: () => worker,
    setSpeed
  }
