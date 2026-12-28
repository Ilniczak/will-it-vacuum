// Houses of ProcTHOR-10K (Deitke et al., NeurIPS 2022; Allen Institute for AI, Apache License 2.0) as flats for flatbot.
//
// What is taken over exactly: the floor of every room, the walls, the doorways, and every thing that stands on the floor as the box
// around it. What the houses do not say is filled in by these rules:
//   - Their walls have no thickness. Here they get 1 cm, half of it on either side.
//   - They say nothing about the space under things. Chairs, stools, tables and desks get four legs from flatbot's catalogue, everything
//     else goes down to the floor. `boxed()` takes the legs away again.
//   - Whatever hangs or lies more than 12 cm above the floor is left out: no robot vacuum meets it.
//   - Doors inside stand open, the front door is shut.
// Seen from above and not mirrored: their x goes right and their z goes up the page.
import { gunzipSync } from 'node:zlib'
import { piece } from '../../src/plan/furniture.js'
import { fetched } from './fetch.js'
import { rectsOf } from './flat.js'

export const ABOUT = {
  name: 'ProcTHOR-10K',
  license: 'Apache-2.0',
  url: 'https://github.com/allenai/procthor-10k',
  attribution:
    'Deitke, M., VanderBilt, E., Herrasti, A., Weihs, L., Salvador, J., Ehsani, K., Han, W., Kolve, E., Farhadi, A., Kembhavi, A., Mottaghi, R. (2022). ProcTHOR: Large-Scale Embodied AI Using Procedural Generation. NeurIPS 2022. Copyright Allen Institute for AI.',
  changes:
    'Turned into flatbot flats: walls 1 cm thick, furniture as boxes or on four legs, things more than 12 cm above the floor left out, materials, lights and small objects dropped, coordinates rounded to 1 mm.'
}

const WALL = 0.01,
  HANGS = 0.12
const ROOMS = {
  Bedroom: { en: 'Bedroom', pl: 'Sypialnia', floor: 'oak' },
  LivingRoom: { en: 'Living room', pl: 'Salon', floor: 'oak' },
  Kitchen: { en: 'Kitchen', pl: 'Kuchnia', floor: 'stone' },
  Bathroom: { en: 'Bathroom', pl: 'Łazienka', floor: 'tile' }
}
// Their things and the piece of flatbot's catalogue that stands on the floor in the same way.
const LEGS = ['chair', 'coffeeTable', 'diningTable', 'desk']
const THINGS = {
  ArmChair: 'armchair',
  Bed: 'bed',
  Chair: 'chair',
  CoffeeTable: 'coffeeTable',
  CounterTop: 'counter',
  Desk: 'desk',
  DiningTable: 'diningTable',
  Dresser: 'dresser',
  FloorLamp: 'floorLamp',
  Fridge: 'fridge',
  HousePlant: 'plant',
  ShelvingUnit: 'bookshelf',
  SideTable: 'coffeeTable',
  Sink: 'washbasin',
  Sofa: 'sofa',
  Stool: 'chair',
  Toilet: 'toilet',
  TVStand: 'tv'
}
const words = (s) => s.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/ [A-Z](?=[a-z])/g, (c) => c.toLowerCase())
const mm = (v) => Math.round(v * 1000) / 1000 + 0
const quarter = (deg) => ((Math.round(deg / 90) % 4) + 4) % 4

let known = null
/** All there is to say about everything that can stand in a house, by its id: its width, height and depth, and whether it is built in. */
async function assets() {
  if (!known) {
    const kinds = JSON.parse(await fetched('procthor-assets.json')),
      all = Object.values(kinds).flatMap((list) => list.filter((a) => a.boundingBox))
    known = {
      sizes: new Map(all.map(({ assetId, boundingBox: { x, y, z } }) => [assetId, [x, y, z]])),
      fixed: new Set(all.filter((a) => a.primaryProperty === 'Static').map((a) => a.assetId))
    }
  }
  return known
}

const splits = new Map()
/** The houses of a split as their makers wrote them, one line of JSON each. */
async function linesOf(split, final) {
  if (split === 'val' && !final)
    throw new Error('The validation houses are for the main run of the study only: nothing may be tuned on them')
  if (!splits.has(split)) {
    const text = gunzipSync(await fetched(`procthor-${split}.jsonl.gz`)).toString('utf8')
    splits.set(split, text.trimEnd().split('\n'))
  }
  return splits.get(split)
}

/**
 * Yields every house of a split as { id, flat, entrance, left }: `entrance` is a point on the threshold of the front door and `left`
 * what was left out and why. The houses for the final study stay shut unless one says that this is it.
 */
export async function* houses(split = 'test', { final = false } = {}) {
  const count = (await linesOf(split, final)).length
  for (let i = 0; i < count; i++) yield await houseAt(i, split, { final })
}

/** House number `i` of a split, counted from 0. */
export async function houseAt(i, split = 'test', { final = false } = {}) {
  const line = (await linesOf(split, final))[i]
  if (!line) throw new Error(`There is no house ${i} in the ${split} split of ProcTHOR-10K`)
  return house(JSON.parse(line), (await assets()).sizes, `procthor-${split}-${i}`)
}

/**
 * One house of theirs.
 * @param sizes  Map of asset id to [x, y, z]
 * @param hangs  metres: what begins higher above the floor is left out
 * @returns { id, flat, entrance, left, names }: `names` are the asset ids of the furniture, one for every piece
 */
export function house(raw, sizes, id, hangs = HANGS) {
  const all = raw.rooms.flatMap((r) => r.floorPolygon),
    left = Math.min(...all.map((p) => p.x)),
    top = Math.max(...all.map((p) => p.z)),
    at = ({ x, z }) => [mm(x - left), mm(top - z)],
    skipped = []

  const count = {},
    rooms = raw.rooms.map((r) => {
      const { floor, ...name } = ROOMS[r.roomType],
        n = (count[r.roomType] = (count[r.roomType] || 0) + 1),
        poly = r.floorPolygon.map(at)
      return {
        name: n > 1 ? { en: `${name.en} ${n}`, pl: `${name.pl} ${n}` } : name,
        kind: r.roomType,
        floor,
        poly,
        rects: rectsOf(poly)
      }
    })

  // Every wall is listed twice, once from either side. An `empty` one is no wall at all, only the place where two rooms meet.
  const walls = new Map(),
    byId = new Map()
  for (const w of raw.walls) {
    const ends = w.polygon.map(at).filter((p, i, list) => list.findIndex((q) => q[0] === p[0] && q[1] === p[1]) === i),
      [from, to] = ends,
      [a, b] = from[0] - to[0] || from[1] - to[1] ? [from, to].sort((p, q) => p[0] - q[0] || p[1] - q[1]) : ends
    if (!b) continue
    const key = `${a} ${b}`
    if (!w.empty && !walls.has(key)) walls.set(key, { from: a, to: b, t: WALL, openings: [] })
    byId.set(w.id, { wall: walls.get(key), from })
  }

  let entrance = null
  const cut = (hole, more) => {
    const { wall, from } = byId.get(hole.wall0),
      length = Math.hypot(wall.to[0] - wall.from[0], wall.to[1] - wall.from[1]),
      xs = hole.holePolygon.map((p) => p.x),
      ys = hole.holePolygon.map((p) => p.y),
      w = Math.max(...xs) - Math.min(...xs),
      start =
        from === wall.from || (from[0] === wall.from[0] && from[1] === wall.from[1])
          ? Math.min(...xs)
          : length - Math.max(...xs)
    wall.openings.push({ at: mm(start), w: mm(w), sill: mm(Math.min(...ys)), head: mm(Math.max(...ys)), ...more })
    const k = (start + w / 2) / length
    return [0, 1].map((d) => wall.from[d] + (wall.to[d] - wall.from[d]) * k)
  }
  for (const d of raw.doors) {
    const front = d.room0 === d.room1,
      middle = cut(d, { kind: front ? 'entry' : d.openable ? 'door' : 'passage' })
    if (front) entrance = middle
  }
  for (const w of raw.windows) cut(w, { kind: 'window' })

  const furniture = [],
    names = []
  for (const o of raw.objects) {
    const what = o.id.split('|')[0],
      size = sizes.get(o.assetId)
    if (!size) {
      skipped.push({ what, why: 'its size is not known' })
      continue
    }
    // A few loose things have fallen over: a quarter turn about a level axis swaps their sides.
    const [x, y, z] = size,
      box = quarter(o.rotation.x) % 2 ? [x, z, y] : quarter(o.rotation.z) % 2 ? [y, x, z] : [x, y, z],
      bottom = o.position.y - box[1] / 2
    if (bottom > hangs) {
      skipped.push({ what, why: 'it is above the floor' })
      continue
    }
    const type = what === 'Bed' && box[0] < 1.2 ? 'singleBed' : THINGS[what] || 'nightstand',
      legs = LEGS.includes(type)
    names.push(o.assetId)
    furniture.push({
      ...piece({
        type,
        at: at(o.position),
        rot: mm((((o.rotation.y + 180) % 360) + 360) % 360), // their things look up the page at 0, ours down
        size: [mm(box[0]), mm(box[2])]
      }),
      en: words(what),
      what,
      h: mm(box[1]),
      under: legs ? mm(Math.max(0.2, box[1] - 0.05)) : 0
    })
  }

  const lines = [...walls.values()],
    ends = lines.flatMap((w) => [w.from, w.to]),
    edge = (k, pick) => pick(...ends.map((p) => p[k])),
    flat = {
      name: `ProcTHOR house ${id}`,
      height: mm(Math.max(...raw.walls[0].polygon.map((p) => p.y))),
      rooms,
      walls: lines,
      furniture,
      dock: null,
      bounds: [
        edge(0, Math.min) - WALL / 2,
        edge(1, Math.min) - WALL / 2,
        edge(0, Math.max) + WALL / 2,
        edge(1, Math.max) + WALL / 2
      ],
      problems: []
    }
  return { id, flat, entrance, left: skipped, names }
}

/**
 * A house of the test split with what stands on its floor by the rule of Sokienah et al., read in the code of their deposit: every thing,
 * also those that lie on other things, whose box reaches down to 25 cm above the floor, and all boxes upright. So a bat that lies on a
 * table stands in the room, and what has fallen over takes the floor it took before it fell.
 * @returns { flat, entrance, things }: `things` says for every piece what it is called and whether it is `loose`, that is, not built in
 */
export async function countedByThem(i) {
  const raw = JSON.parse((await linesOf('test'))[i]),
    { sizes, fixed } = await assets(),
    objects = raw.objects
      .flatMap((o) => [o, ...(o.children ?? [])])
      .map((o) => ({ ...o, rotation: { x: 0, y: o.rotation?.y ?? 0, z: 0 } })),
    { flat, entrance, names } = house({ ...raw, objects }, sizes, `procthor-test-${i}`, 0.25)
  return { flat: boxed(flat), entrance, things: names.map((name) => ({ name, loose: !fixed.has(name) })) }
}

/** The same flat with every piece as a solid box, the way the published reachability numbers count it. */
export const boxed = (flat) => ({
  ...flat,
  furniture: flat.furniture.map((f) => (f.low === 'flat' ? f : { ...f, low: 'box', under: 0 }))
})
