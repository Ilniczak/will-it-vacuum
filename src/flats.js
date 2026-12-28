// Which flat are we in? Every page asks here, and every link between pages keeps the answer.
//   ?flat=two-bedroom     one of the drawn flats in plans/
//   ?flat=random&seed=12  a made-up one, the same for everybody who opens the same number
//   ?flat=mine            the one drawn in the editor, kept in this browser
//   ?flat=model           a flat from a 3D file in model/, if you have added one (see docs/your-own-3d-model.md)
//   #plan=...             a flat packed into the link itself
//   ?robot=32x8           another robot: diameter and height in centimetres
//   ?position=perfect     robots that always know where they are; ?position=own: they have to find out, as real ones do
//   ?lang=pl              the language, once somebody has chosen one
import { compile } from './plan/compile.js'
import { check, fromLink, label, toLink } from './plan/plan.js'
import { ROBOT, robotOf, sizeOf } from './spec.js'

export const FLATS = ['two-bedroom', 'studio', 'family', 'loft']
const MINE = 'will-it-vacuum-plan',
  root = new URL('../', import.meta.url)

const read = async (path) => {
  const r = await fetch(new URL(path, root))
  if (!r.ok) throw new Error(`${path}: ${r.status}`)
  return r.json()
}
export const drawn = async (id) => check(await read(`plans/${id}.json`))
export const mine = () => {
  try {
    return check(JSON.parse(localStorage.getItem(MINE)))
  } catch {
    return null
  }
}
export const keepMine = (plan) => localStorage.setItem(MINE, JSON.stringify(check(plan)))

/** Reads the address. Returns { id, plan, seed? }; for a 3D model the plan is null. Throws when a link is damaged. */
export async function chosen({ search, hash } = location) {
  const q = new URLSearchParams(search),
    code = new URLSearchParams(hash.slice(1)).get('plan'),
    id = q.get('flat')
  if (code) {
    const plan = await fromLink(code),
      own = JSON.stringify(plan) === JSON.stringify(mine()) // your own flat, opened from the link you copied
    return { id: own ? 'mine' : 'link', plan }
  }
  if (id === 'model') return { id, plan: null }
  if (id === 'mine') {
    const plan = mine()
    if (plan) return { id, plan }
  }
  if (id === 'random') {
    const seed = Math.abs(Math.trunc(+q.get('seed'))) || 1,
      { generate } = await import('./plan/generate.js')
    return { id, seed, plan: check(generate(seed)) }
  }
  const known = FLATS.includes(id) ? id : FLATS[0]
  return { id: known, plan: await drawn(known) }
}

/** The robot named in the address; anything unreadable means the usual one. */
export function robotIn({ search } = location) {
  const [d, h] = (new URLSearchParams(search).get('robot') || '').split('x').map(Number)
  return d >= 20 && d <= 60 && h >= 4 && h <= 30 ? robotOf(d, h) : ROBOT
}

/** What robots have to go by, for each way of knowing where they are: see noise.js and slam.js. */
export const SENSES = { own: { sense: 'vacuum', locate: 'scan' }, perfect: { sense: 'ideal', locate: 'perfect' } }
/** Which of them the address asks for, or null. */
export function positionIn({ search } = location) {
  const how = new URLSearchParams(search).get('position')
  return Object.hasOwn(SENSES, how) ? how : null
}

/** What a choice becomes for a robot of this size: { id, seed?, plan, spec, flat, data, dock }. Quick, and needs no 3D code. */
export function measure(choice, spec = robotIn()) {
  const { flat, world: data, dock } = compile(choice.plan, spec)
  data.rooms.forEach(({ name }, i) => {
    name.en ||= `Room ${i + 1}` // an empty name is allowed, but nobody could find such a room in a list
    name.pl ||= `Pokój ${i + 1}`
  })
  return { ...choice, spec, flat, data, dock }
}

/**
 * Everything a page needs to put a robot into the chosen flat:
 * { id, seed?, spec, plan, flat, data, dock, build, home } where `data` goes into a GridWorld and `build` into Scene.load.
 */
export async function open(where = location, spec = robotIn(where)) {
  const choice = await chosen(where)
  if (!choice.plan) return { ...choice, spec: ROBOT, flat: null, ...(await openModel()) }
  const made = measure(choice, spec),
    { buildFlat } = await import('./view/flat.js')
  return { ...made, build: buildFlat(made.flat) }
}

export async function openModel() {
  const { load } = await import(new URL('model/load.js', root)),
    { world, ...rest } = await load()
  return { data: world, ...rest }
}

/** The part of an address that says which flat and which robot it is, for links to other pages. */
export const address = ({ id, seed, spec, position }, { search, hash } = location) => {
  const q = new URLSearchParams(),
    size = sizeOf(spec || ROBOT),
    lang = new URLSearchParams(search).get('lang')
  if (id !== 'link' && id !== FLATS[0]) q.set('flat', id)
  if (id === 'random') q.set('seed', seed)
  if (size !== sizeOf(ROBOT)) q.set('robot', size)
  if (position) q.set('position', position)
  if (lang) q.set('lang', lang) // only somebody who chose a language has it in the address
  return (q.size ? `?${q}` : '') + (id === 'link' ? hash : '')
}
/** The same for copying: your own flat lives in this browser only, so here it travels inside the link. */
export const toShare = async (choice, { search, hash } = location) =>
  choice.id === 'mine'
    ? address({ ...choice, id: 'link' }, { search, hash: await shareable(choice.plan) })
    : address(choice, { search, hash })
export const shareable = async (plan) => `#plan=${await toLink(plan)}`
export const nameOf = (plan, lang) => label(plan?.name, lang)
