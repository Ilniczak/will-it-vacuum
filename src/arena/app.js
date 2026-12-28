// The arena page: puts the race on the board, keeps the numbers beside it honest, and lets the visitor send in a brain.
import { FLATS, SENSES, address, chosen, drawn, measure, mine, nameOf, positionIn, robotIn, toShare } from '../flats.js'
import { clock, kept, percent, shell } from '../shell.js'
import { ROBOT, sizeOf } from '../spec.js'
import { forgotten, pack, problemIn, unpack } from './brainfile.js'
import { Chart } from './chart.js'
import { Editor, paint } from './editor.js'
import { GOALS } from './goals.js'
import { Paper, Picture } from './picture.js'
import { Race } from './race.js'
import { TEXT } from './text.js'

const OURS = ['bounce', 'spiral', 'greedy', 'flatbot'],
  RACERS = ['bounce', 'spiral', 'greedy', 'snake', 'ba', 'stc', 'flatbot', 'known'],
  EXAMPLES = ['first', 'snake', 'greedy', 'spiral', 'bounce', 'ba', 'stc'],
  // One for every place on the board, told apart by colour-blind eyes too, on this green. Orange stays with our robot, wherever it stands.
  PLACES = ['#c96bab', '#4f93ff', '#2bccb4', '#edd35c'],
  COLORS = { flatbot: '#ff7d33', yours: '#eef4ee' },
  KEPT = 'will-it-vacuum-brain',
  LUCK = 7
const $ = (id) => document.getElementById(id),
  make = (tag, className = '', text = '') =>
    Object.assign(document.createElement(tag), { className, textContent: text }),
  calm = matchMedia('(prefers-reduced-motion: reduce)').matches

const ui = shell({ page: 'arena', text: TEXT, onChange: relabel }),
  distance = (m) => (m < 0.995 ? `${ui.number(m * 100)} cm` : `${ui.number(m, 1)} m`)
const names = {}, // of the drawn flats, once they are known
  places = [], // the cards of our four, from left to right
  cards = {} // the same and the visitor's, by the name of who drives there now
let race,
  board = OURS.slice(),
  position = 'perfect', // how robots know where they are: they are told, or they find out ('own')
  chart,
  editor,
  choice = null,
  linked = null, // the flat that came with the address
  linkHash = '',
  luck = LUCK,
  paper,
  stale = true, // something other than the clock has changed: draw again
  trouble = null

// ---------- the board ----------
/** @param place  0 to 3: there anybody can be chosen to drive. Without it, the visitor does. */
function card(id, place) {
  const box = make('article', 'card racer'),
    bar = make('div', 'bar'),
    canvas = make('canvas'),
    name = make('h2'),
    c = { box, canvas, key: make('i', 'key'), how: make('p', 'how'), share: make('b', '', '0%'), seen: true }
  canvas.setAttribute('role', 'img')
  if (place === undefined) c.name = name
  else {
    c.who = make('select', 'who')
    c.who.addEventListener('change', () => seat(place, c.who.value))
    name.append(c.who)
  }
  bar.append(c.key, name, c.how, c.share)
  box.append(bar, canvas)
  onScreen.set(canvas, c)
  watch.observe(canvas)
  drives(c, id)
  return c
}

/** Another robot takes over a card. */
function drives(c, id) {
  c.id = id
  cards[id] = c
  c.key.style.background = COLORS[id]
  c.picture = new Picture(c.canvas, COLORS[id], calm)
  if (paper) c.picture.put(paper, lost(id))
}
const lost = (id) => position === 'own' && id !== 'known'

// Puts everybody where `board` says, in the colour of the place.
function arrange() {
  board.forEach((id, k) => id !== 'flatbot' && (COLORS[id] = PLACES[k]))
  for (const id of RACERS) delete cards[id]
  board.forEach((id, k) => (places[k] ? drives(places[k], id) : (places[k] = card(id, k))))
}

/** Somebody else drives in this place. If he is on the board already, the two change places. */
function seat(place, id) {
  const from = board.indexOf(id)
  if (from >= 0) board[from] = board[place]
  board[place] = id
  arrange()
  places.forEach((c) => (c.who.value = c.id))
  begin()
  remember()
}

function setPosition(how) {
  position = how
  for (const b of document.querySelectorAll('[data-position]'))
    b.setAttribute('aria-pressed', String(b.dataset.position === how))
  for (const e of document.querySelectorAll('.guess')) e.hidden = how !== 'own'
}
const onScreen = new Map(),
  watch = new IntersectionObserver((list) => {
    for (const e of list) onScreen.get(e.target).seen = e.isIntersecting
    stale = true
  })
new ResizeObserver(() => (stale = true)).observe($('board'))
const live = { seen: false }
onScreen.set($('live'), live)
watch.observe($('live'))

function words(id) {
  const e = race.entries.get(id),
    end = e?.end(race.time) ?? null
  if (end === null) {
    const own = lost(id) && race.time ? e?.at(race.time)?.own : null
    return own ? ui.t.believes(percent(own.progress), distance(own.off)) : ui.t.how[id]
  }
  const { why, docked } = e.over
  if (why === 'failed') return ui.t.broken(clock(end))
  return why === 'limit' ? ui.t.limit : ui.t.done(clock(end), docked)
}

function numbers() {
  for (const c of Object.values(cards)) {
    const now = race.entries.get(c.id)?.at(race.time),
      share = percent(now?.progress ?? 0)
    if (c.name) c.name.textContent = ui.t[c.id]
    c.share.textContent = share
    c.how.textContent = c.how.title = words(c.id)
    c.canvas.setAttribute('aria-label', ui.t.picture(ui.t[c.id], share))
  }
  $('clock').textContent = clock(race.time)
  $('liveShare').textContent = cards.yours ? cards.yours.share.textContent : ''
  $('liveHow').textContent = cards.yours ? words('yours') : ''
  $('skip').disabled = race.finished || race.hurry
  $('pause').disabled = race.finished
  $('pause').textContent = race.paused ? (race.time ? ui.t.play : ui.t.start) : ui.t.pause
  chart.show(race.entries, race.time)
  table()
  goals()
}

function table() {
  $('rows').replaceChildren(
    ...[...race.entries].map(([id, e]) => {
      const now = e.at(race.time) || { progress: 0, way: 0, bumps: 0, own: { progress: 0, off: 0 } },
        end = e.end(race.time),
        row = make('tr'),
        head = make('th'),
        key = make('i', 'key')
      head.scope = 'row'
      key.style.background = COLORS[id]
      head.append(key, ui.t[id])
      row.append(
        head,
        ...[
          percent(now.progress),
          ...(position === 'own' ? [percent(now.own.progress), distance(now.own.off)] : []),
          clock(end ?? race.time),
          `${ui.number(now.way)} m`,
          ui.number(now.bumps),
          end === null ? ui.t.running : e.over.docked ? ui.t.yes : ui.t.no
        ].map((text) => make('td', '', text))
      )
      return row
    })
  )
}

function goals() {
  const list = $('goals')
  if (list.children.length !== GOALS.length)
    list.replaceChildren(
      ...GOALS.map(() => {
        const li = make('li')
        li.append(make('i', 'tick'), make('span'), make('small'))
        return li
      })
    )
  GOALS.forEach(({ id, rival, test }, k) => {
    const li = list.children[k],
      here = !rival || race.entries.has(rival),
      met = here && race.entries.has('yours') && test(race.entries, race.time)
    li.classList.toggle('met', met)
    li.children[1].textContent = ui.t.goal[id]
    li.children[2].textContent = met ? ui.t.met : here ? '' : ui.t.absent
  })
}

// ---------- every frame ----------
let last = 0,
  told = 0
function frame(now) {
  requestAnimationFrame(frame)
  const dt = Math.min(0.1, (now - last) / 1000)
  last = now
  const before = race.time
  race.tick(dt)
  if (race.time === before && !stale && !Object.values(cards).some((c) => c.picture.sparks.length)) return
  const tail = race.hurry ? 60 : Math.min(60, race.speed * 1.2)
  for (const c of Object.values(cards))
    if (c.seen || (c.id === 'yours' && live.seen)) c.picture.draw(race.entries.get(c.id), race.time, tail, dt)
  if (live.seen) mirror()
  if (now - told > 110 || stale || race.finished) {
    told = now
    numbers()
  }
  stale = false
}

// The visitor's robot once more, next to the code, so that nobody has to scroll to see what a change did.
function mirror() {
  const to = $('live'),
    from = cards.yours?.canvas,
    c = to.getContext('2d')
  if (!from?.width) {
    if (paper?.floor) {
      to.width = paper.w
      to.height = paper.h
      c.drawImage(paper.floor, 0, 0)
      c.drawImage(paper.top, 0, 0)
    }
    return
  }
  if (to.width !== from.width || to.height !== from.height)
    Object.assign(to, { width: from.width, height: from.height })
  c.clearRect(0, 0, to.width, to.height)
  c.drawImage(from, 0, 0)
}

// ---------- which flat ----------
function listFlats() {
  const options = [
    ...FLATS.map((id) => [id, names[id] ? nameOf(names[id], ui.lang) : id]),
    ['random', ui.t.random],
    ...(mine() ? [['mine', ui.t.mine]] : []),
    ...(linked?.id === 'link' ? [['link', ui.t.linked]] : [])
  ]
  $('flat').replaceChildren(...options.map(([value, text]) => Object.assign(make('option', '', text), { value })))
  if (choice) $('flat').value = choice.id
  $('number').hidden = choice?.id !== 'random'
}

/** Puts everybody at the start in this flat. Returns false when a robot cannot start there. */
function enter(next) {
  const made = measure(next, robotIn())
  if (!made.dock) return false
  choice = made
  paper = new Paper(made.flat, made.dock, made.spec)
  const [x0, y0, x1, y1] = made.flat.bounds
  $('stage').style.setProperty('--shape', Math.max(0.8, Math.min(1.8, (x1 - x0) / (y1 - y0))).toFixed(3))
  begin()
  ui.keep(made)
  if (made.seed) $('number').value = made.seed
  listFlats()
  stale = true
  return true
}

function begin() {
  const { id, seed, data: world, dock, spec } = choice,
    size = sizeOf(spec)
  for (const c of Object.values(cards)) c.picture.put(paper, lost(c.id))
  race.start({ world, dock, spec }, board, SENSES[position], luck)
  stale = true
  // How anybody can check the numbers. A flat of your own is not in the repository, so there it cannot be done.
  $('proof').parentElement.hidden = id === 'mine' || id === 'link'
  $('proof').textContent =
    `node tools/bench.mjs --flats ${id}${seed ? `:${seed}` : ''} --luck ${luck}` +
    (position === 'own' ? ` --sense ${SENSES.own.sense} --locate ${SENSES.own.locate}` : '') +
    (size === sizeOf(ROBOT) ? '' : ` --robot ${size}`)
}

async function choose(id, seed) {
  try {
    const q = new URLSearchParams({ flat: id, ...(id === 'random' ? { seed } : {}) }),
      next = id === 'link' ? linked : await chosen({ search: `?${q}`, hash: '' })
    if (!enter(next)) ui.note(ui.t.noDock)
    else remember()
  } catch (e) {
    console.error(e)
    ui.note(ui.t.noFlat)
  }
  listFlats()
}

/** The address of this race. `way` says which flat and which robot, as flats.js puts it. */
function raceAt(way, brain) {
  const url = new URL(way, location.href.replace(/[?#].*/, ''))
  for (const [key, value, usual] of [
    ['luck', String(luck), String(LUCK)],
    ['position', position, 'perfect'],
    ['racers', board.join('.'), OURS.join('.')]
  ])
    if (value === usual) url.searchParams.delete(key)
    else url.searchParams.set(key, value)
  if (brain) url.hash += `${url.hash ? '&' : ''}brain=${brain}`
  return url
}
const here = () => ({ search: location.search, hash: linkHash })

/** Keeps the address in step with the board, so that a reload or a copied address shows the same race. */
const remember = () => history.replaceState(null, '', raceAt(address(choice, here()), foreign))

// ---------- the visitor's brain ----------
const example = async (id) => (await (await fetch(new URL(`../brains/${id}.js`, import.meta.url))).text()).trimEnd()
let foreign = null // the packed text of a brain that came with a link, while it is the one in the editor

const save = (code) => (foreign ? kept.set(`${KEPT}-link`, JSON.stringify({ foreign, code })) : kept.set(KEPT, code))

async function openEditor() {
  editor = new Editor($('editor'), { change: save, run })
  const code = new URLSearchParams(location.hash.slice(1)).get('brain'),
    text = code && (await unpack(code))
  if (code && text === null) ui.note(ui.t.badBrain)
  if (!text) return (editor.code = kept.get(KEPT) ?? (await example('first')))
  let draft = null
  try {
    draft = JSON.parse(kept.get(`${KEPT}-link`))
  } catch {
    // nothing usable was kept
  }
  foreign = code
  editor.code = draft?.foreign === code ? draft.code : text
  $('foreign').hidden = false
  $('brain').scrollIntoView()
}

function complain(what) {
  trouble = what
  const t = ui.t,
    box = $('trouble')
  box.hidden = !what
  editor.mark(what?.line ?? null)
  if (!what) return
  const { error, reason, line, move } = what,
    own = t[reason]
  box.textContent = reason ? (line ? own(line, move) : own) : line ? t.line(line, error) : error
}

let busy = false,
  pressed = false // Run was, and the race has not answered yet
async function run() {
  if (busy || !choice) return
  busy = true
  complain(null)
  const code = editor.code,
    problem = await problemIn(code)
  busy = false
  complain(problem || forgotten(code)) // the second is only a hint: it may still run
  if (problem) return
  pressed = true
  race.paused = false
  race.enter(code)
}

// The race tells how the brain is doing: it has started, or it has broken down and why.
function heard({ loaded, ...what }) {
  stale = true
  if (what.reason === 'stuck') what = forgotten(editor.code) || what // most often it is that
  if (!loaded) {
    if (!race.entries.has('yours')) leave() // it never got as far as the starting line
    return complain(what)
  }
  if (!cards.yours) $('invite').replaceWith(card('yours').box)
  $('leave').hidden = false
  if (!pressed) return // only the flat has changed, or the luck
  pressed = false
  numbers() // the table above gets its new row now, or the page would grow while it scrolls
  $('live').scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' })
  ui.note(ui.t.joined, 2500)
}

function leave() {
  race.drop()
  if (cards.yours) {
    watch.unobserve(cards.yours.canvas)
    onScreen.delete(cards.yours.canvas)
    cards.yours.box.replaceWith(invite)
    delete cards.yours
  }
  $('leave').hidden = true
  stale = true
}
const invite = $('invite')

async function copyLink() {
  const link = raceAt(await toShare(choice, here()), await pack(editor.code))
  try {
    await navigator.clipboard.writeText(link.href)
    ui.note(ui.t.copied)
  } catch {
    history.replaceState(null, '', link)
    ui.note(ui.t.notCopied)
  }
}

// ---------- the page ----------
function relabel() {
  $('api').replaceChildren(
    ...ui.t.sheet.flatMap(([how, what]) => {
      const dt = make('dt'),
        code = make('code')
      code.append(paint(how))
      dt.append(code)
      return [dt, make('dd', '', what)]
    })
  )
  $('examples').replaceChildren(
    Object.assign(make('option', '', ui.t.pick), { value: '' }),
    ...EXAMPLES.map((id) => Object.assign(make('option', '', ui.t[id] ?? ui.t.simple), { value: id }))
  )
  $('lead').textContent = position === 'own' ? ui.t.leadOwn : ui.t.lead
  places.forEach(({ who, id }, k) => {
    who.setAttribute('aria-label', ui.t.place(k + 1))
    who.replaceChildren(...RACERS.map((id) => Object.assign(make('option', '', ui.t[id]), { value: id })))
    who.value = id
  })
  listFlats()
  if (trouble) complain(trouble)
  if (race?.entries.size) numbers()
}

function setSpeed(v) {
  race.speed = v
  race.hurry = false
  for (const b of document.querySelectorAll('[data-speed]'))
    b.setAttribute('aria-pressed', String(+b.dataset.speed === v))
}

function wire() {
  for (const b of document.querySelectorAll('[data-speed]'))
    b.addEventListener('click', () => {
      setSpeed(+b.dataset.speed)
      race.paused = false
      stale = true
    })
  for (const b of document.querySelectorAll('[data-position]'))
    b.addEventListener('click', () => {
      if (b.dataset.position === position) return
      setPosition(b.dataset.position)
      relabel()
      begin()
      remember()
    })
  $('controls').addEventListener('submit', (e) => e.preventDefault())
  $('pause').addEventListener('click', () => {
    race.paused = !race.paused
    stale = true
  })
  $('again').addEventListener('click', () => {
    race.rewind()
    race.paused = false
    stale = true
  })
  $('skip').addEventListener('click', () => {
    race.hurry = true
    race.paused = false
    stale = true
  })
  $('flat').addEventListener('change', () =>
    choose($('flat').value, +$('number').value || 1 + Math.floor(Math.random() * 999))
  )
  $('number').addEventListener('change', () => choose('random', +$('number').value || 1))
  $('luck').addEventListener('change', () => {
    luck = Math.max(1, Math.min(9999, Math.trunc(+$('luck').value) || LUCK))
    $('luck').value = luck
    begin()
    remember()
  })
  $('write').addEventListener('click', (e) => {
    e.preventDefault()
    $('brain').scrollIntoView({ behavior: calm ? 'auto' : 'smooth' })
    $('code').focus({ preventScroll: true })
  })
  $('run').addEventListener('click', run)
  $('leave').addEventListener('click', leave)
  $('link').addEventListener('click', copyLink)
  $('mine').addEventListener('click', async () => {
    foreign = null
    $('foreign').hidden = true
    complain(null)
    editor.code = kept.get(KEPT) ?? (await example('first'))
    remember()
  })
  $('examples').addEventListener('change', async (e) => {
    const code = await example(e.target.value)
    e.target.value = ''
    editor.replace(code)
    complain(null)
    ui.note(ui.t.replaced)
  })
  addEventListener('hashchange', () => location.reload()) // another link opened in the same tab
}

async function main() {
  const q = new URLSearchParams(location.search)
  luck = Math.max(1, Math.min(9999, Math.trunc(+q.get('luck')) || LUCK))
  $('luck').value = luck
  setPosition(positionIn() || 'perfect')
  const asked = (q.get('racers') ?? '').split('.').filter((id, k, all) => RACERS.includes(id) && all.indexOf(id) === k)
  if (asked.length === board.length) board = asked
  race = new Race(board.length, {
    onBrain: heard,
    onError: (message) => {
      console.error(message)
      ui.fail('failed')
    }
  })
  race.paused = calm
  chart = new Chart($('plot'), COLORS, {
    name: (id) => ui.t[id],
    percent,
    clock,
    get minutes() {
      return ui.t.minutes
    }
  })
  arrange()
  invite.before(...places.map((c) => c.box))
  example('greedy').then((code) => $('sample').replaceChildren(paint(code.replace(/^\/\/.*\n| \/\/.*/gm, ''))))
  for (const id of FLATS)
    drawn(id).then(
      (plan) => {
        names[id] = plan
        listFlats()
      },
      () => {} // then it goes by its short name
    )
  const usual = () => chosen({ search: '', hash: '' })
  let first
  try {
    first = await chosen()
  } catch (e) {
    console.error(e)
    ui.note(/damaged/.test(e.message) ? ui.t.badLink : ui.t.badPlan(e.message), 8000)
    first = await usual()
  }
  if (!first.plan) {
    ui.note(ui.t.noModel)
    first = await usual()
  }
  linked = first
  if (first.id === 'link') linkHash = `#plan=${new URLSearchParams(location.hash.slice(1)).get('plan')}`
  if (!enter(first)) {
    ui.note(ui.t.noDock)
    enter(await usual())
  }
  $('loadingText').hidden = true
  $('stage').classList.add('ready')
  wire()
  requestAnimationFrame(frame)
  await openEditor()
}
main().catch((e) => {
  console.error(e)
  ui.fail('failed')
})
