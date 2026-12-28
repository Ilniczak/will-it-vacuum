// Whatever is wrong with a plan, a Polish visitor reads why in Polish.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { check, fromLink } from '../src/plan/plan.js'
import { english, polish } from '../src/reasons.js'

const good = () => ({
  flatbot: 1,
  name: 'Home',
  rooms: [{ name: 'Kuchnia: duża', rects: [[0, 0, 4, 4]] }],
  openings: [{ kind: 'door', at: [2, 0] }],
  furniture: [{ type: 'sofa', at: [2, 2] }],
  walls: [{ from: [1, 1], to: [2, 1] }],
  dock: { at: [1, 0.2], heading: 90 },
  source: { name: 'me' }
})
const why = (change) => {
  const plan = good()
  try {
    check(change(plan) ?? plan)
  } catch (e) {
    return e.message
  }
  assert.fail(`nothing is wrong: ${change}`)
}
const many = (n, v) => Array.from({ length: n }, () => v)

const BROKEN = [
  () => 5,
  (p) => void (p.flatbot = 2),
  (p) => void (p.rooms = 'all'),
  (p) => void (p.openings = {}),
  (p) => void (p.furniture = 3),
  (p) => void (p.walls = 3),
  (p) => void (p.rooms = []),
  (p) => void (p.rooms = many(61, p.rooms[0])),
  (p) => void (p.rooms = many(20, { rects: many(20, [0, 0, 1, 1]) })),
  (p) => void (p.openings = many(201, p.openings[0])),
  (p) => void (p.furniture = many(401, p.furniture[0])),
  (p) => void (p.walls = many(201, p.walls[0])),
  (p) => void (p.rooms[0] = 7),
  (p) => void (p.rooms[0].name = 7),
  (p) => void (p.rooms[0].rects = 'x'),
  (p) => void (p.rooms[0].rects = many(21, [0, 0, 1, 1])),
  (p) => void (p.rooms[0].rects = []),
  (p) => void (p.rooms[0].rects[0] = [1, 2]),
  (p) => void (p.rooms[0].rects[0][2] = 'four'),
  (p) => void (p.rooms[0].rects[0][2] = 0.1),
  (p) => void p.rooms[0].rects.push([70, 0, 75, 3]),
  (p) => void (p.openings[0].kind = 'hatch'),
  (p) => void delete p.openings[0].kind,
  (p) => void (p.openings[0].at = 3),
  (p) => void (p.openings[0].at = [1, 'z']),
  (p) => void (p.openings[0].w = 40),
  (p) => void (p.openings[0].sill = []),
  (p) => void (p.openings[0].head = {}),
  (p) => void delete p.furniture[0].type,
  (p) => void (p.furniture[0].type = 'rocket'),
  (p) => void (p.furniture[0].rot = 'left'),
  (p) => void (p.furniture[0].size = 2),
  (p) => void (p.furniture[0].size = [1, 99]),
  (p) => void (p.furniture[0].under = 9),
  (p) => void (p.furniture[0].color = 'red'),
  (p) => void delete p.walls[0].from,
  (p) => void (p.walls[0].to = null),
  (p) => void (p.walls[0].to = [1, 1]),
  (p) => void (p.walls[0].t = 9),
  (p) => void (p.dock = 4),
  (p) => void (p.dock.heading = 'up'),
  (p) => void (p.source = 'me'),
  (p) => void (p.source.house = 5),
  (p) => void (p.source.url = 'ftp://x'),
  (p) => void (p.name = 5),
  (p) => void (p.height = 9)
]

test('every reason has its words in Polish', () => {
  const english = /(?<!\p{L})(the|should|is|not|its|of|to be|has|where|with|room|opening|wall)(?!\p{L})/iu
  for (const change of BROKEN) {
    const said = why(change),
      pl = polish(said)
    assert.notEqual(pl, said, said)
    // What the file itself says is quoted, and names of fields stay.
    assert.doesNotMatch(pl.replace(/„[^”]*”|\(\w+\)|"[^"]*"|albo bed/g, ''), english, `${said} -> ${pl}`)
    assert.doesNotMatch(pl, /undefined|null|NaN/, pl)
  }
})

test('no sentence of plan.js was forgotten here', () => {
  const code = readFileSync(new URL('../src/plan/plan.js', import.meta.url), 'utf8'),
    all = (code.match(/\bfail\(\s*[`']/g) || []).length,
    met = new Set(BROKEN.map((change) => why(change).replace(/\d+|\(.*?\)|, not .*|: its \w+/g, '')))
  assert.ok(all > 20 && met.size >= all - 1, `${met.size} kinds of reasons met, ${all} in the code`)
})

test('a link that is damaged says so', async () => {
  const said = await fromLink('nonsense').catch((e) => e.message)
  assert.match(polish(said), /uszkodzony/)
  assert.equal(polish('Something new'), 'Something new')
})

test('nobody is told that a file is not a flatbot plan', () => {
  assert.equal(
    english(why((p) => void (p.flatbot = 2))),
    'This is not a plan of a flat (its "flatbot" field should be 1)'
  )
  assert.equal(english('A plan needs at least one room'), 'A plan needs at least one room')
})
