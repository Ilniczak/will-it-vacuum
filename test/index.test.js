// The library as somebody else would use it, and the plan format as somebody else would check it.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as flatbot from '../src/index.js'
import { FLOORS, LIMITS, OPENINGS, SOURCE } from '../src/plan/plan.js'

const read = (p) => JSON.parse(fs.readFileSync(new URL('../' + p, import.meta.url)))
const drawn = fs
  .readdirSync(new URL('../plans', import.meta.url))
  .filter((f) => f.endsWith('.json'))
  .map((f) => `plans/${f}`)

test('a mission in ten lines', () => {
  const { Robot, check, fit, worldFrom } = flatbot

  const plan = check(read('plans/studio.json')),
    world = worldFrom(plan),
    robot = new Robot(world, { seed: 7 })
  while (robot.phase !== 'done' && robot.time < 3600) robot.step()

  const { blocked } = fit(world, robot.home)
  assert.equal(robot.phase, 'done')
  assert.ok(robot.progress > 0.9, `${(robot.progress * 100).toFixed(1)}% cleaned`)
  assert.ok(Array.isArray(blocked))
})

test('a brain of your own', () => {
  const { Contestant, generate, robotOf, worldFrom } = flatbot
  let met = false
  function* wall(robot) {
    yield* robot.untilBump()
    yield* robot.back()
    met = true
  }
  const robot = new Contestant(worldFrom(generate(12), robotOf(32, 8)), wall, { seed: 1 })
  while (robot.phase === 'run' && robot.time < 120) robot.step()
  assert.equal(robot.phase, 'done', robot.error?.message)
  assert.ok(met)
})

test('everything that is promised is there', () => {
  assert.deepEqual(Object.keys(flatbot).sort(), [
    'BRAINS',
    'Contestant',
    'FORMATS',
    'FURNITURE',
    'GridWorld',
    'Judge',
    'RACERS',
    'ROBOT',
    'Robot',
    'check',
    'compile',
    'consult',
    'expand',
    'fit',
    'fromLink',
    'generate',
    'profile',
    'racer',
    'robotOf',
    'toLink',
    'truthOf',
    'worldFrom',
    'zip'
  ])
  const flat = flatbot.expand(flatbot.generate(5)),
    files = flatbot.FORMATS.flatMap((f) => f.files(flat).map((q) => ({ ...q, path: `${f.id}/${q.path}` })))
  assert.ok(flatbot.zip(files).length > 1000)
  // src/plan/ is sealed with the project's first name in it. No file that leaves the house may carry it but for the mark of the plan format.
  for (const lang of ['en', 'pl'])
    for (const f of flatbot.FORMATS)
      for (const { path, data } of f.files(flat, undefined, lang))
        if (typeof data === 'string')
          assert.doesNotMatch(data.replace('"flatbot": 1', ''), /flatbot/i, `${f.id}/${path}`)
  for (const { name } of flatbot.FORMATS) assert.doesNotMatch(JSON.stringify(name), /flatbot/i)
  // But what people have called their own flat stays as they typed it.
  const theirs = { ...flat, name: 'Made with flatbot' }
  for (const id of ['json', 'svg']) {
    const [{ data }] = flatbot.FORMATS.find((f) => f.id === id).files(theirs)
    assert.ok(data.includes('Made with flatbot'), id)
  }
})

test('the example and the list of furniture in docs/plan-format.md are true', () => {
  const page = fs.readFileSync(new URL('../docs/plan-format.md', import.meta.url), 'utf8'),
    example = JSON.parse(/```json\n([\s\S]*?)```/.exec(page)[1])
  assert.equal(problem(example, schema), null)
  const world = flatbot.worldFrom(flatbot.check(example))
  assert.deepEqual(world.flat.problems, [])
  assert.deepEqual(flatbot.fit(world, new flatbot.Robot(world).home, world.flat).blocked, [])
  for (const [type, { size }] of Object.entries(flatbot.FURNITURE))
    assert.ok(page.includes(`${type} ${size.join('x')}`), type)
})

// ---------- plan.schema.json against check() ----------

const schema = read('plan.schema.json')

/** As much of JSON Schema as ours uses. Throws at a word it does not know, so that nothing in the schema goes unread. */
function problem(v, s, at = '') {
  const {
      $schema,
      $id,
      $defs,
      $comment,
      title,
      description,
      default: _,
      $ref,
      type,
      required = [],
      additionalProperties,
      properties,
      items,
      minItems = 0,
      maxItems = Infinity,
      minimum = -Infinity,
      maximum = Infinity,
      maxLength = Infinity,
      pattern,
      enum: any,
      const: only,
      oneOf,
      ...unknown
    } = s,
    bad = (why) => `${at || 'the plan'}: ${why}`
  assert.deepEqual(unknown, {}, 'a word the test does not read')
  if ($ref) {
    const more = problem(
      v,
      $ref
        .split('/')
        .slice(1)
        .reduce((o, k) => o[k], schema),
      at
    )
    if (more) return more
  }
  const is = v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v
  if (type && is !== type) return bad(`is ${is}, not ${type}`)
  if (only !== undefined && v !== only) return bad(`is not ${only}`)
  if (any && !any.includes(v)) return bad(`${v} is not one of ${any}`)
  if (oneOf && oneOf.filter((q) => !problem(v, q, at)).length !== 1) return bad('fits none of the choices')
  if (is === 'number' && !(v >= minimum && v <= maximum)) return bad(`${v} is out of range`)
  if (is === 'string' && ([...v].length > maxLength || (pattern && !new RegExp(pattern, 'u').test(v))))
    return bad('is a wrong text')
  if (is === 'array') {
    if (v.length < minItems || v.length > maxItems) return bad(`has ${v.length} items`)
    for (const [i, q] of v.entries()) {
      const more = items && problem(q, items, `${at}[${i}]`)
      if (more) return more
    }
  }
  if (is === 'object') {
    for (const k of required) if (!Object.hasOwn(v, k)) return bad(`has no ${k}`)
    for (const [k, q] of Object.entries(v)) {
      if (!Object.hasOwn(properties || {}, k)) {
        if (additionalProperties === false) return bad(`has an unknown ${k}`)
        continue
      }
      const more = problem(q, properties[k], `${at}.${k}`)
      if (more) return more
    }
  }
  return null
}
const accepted = (plan) => {
  try {
    return !!flatbot.check(plan)
  } catch {
    return false
  }
}

test('the schema knows the same words and limits as the code', () => {
  const { properties: top, $defs: d } = schema
  assert.deepEqual(d.furniture.properties.type.enum, Object.keys(flatbot.FURNITURE))
  assert.deepEqual(d.room.properties.floor.enum, FLOORS)
  assert.deepEqual(d.opening.properties.kind.enum, Object.keys(OPENINGS))
  assert.deepEqual(
    [top.rooms, top.openings, top.furniture, top.walls, d.room.properties.rects].map((s) => s.maxItems),
    [LIMITS.rooms, LIMITS.openings, LIMITS.furniture, LIMITS.walls, LIMITS.rects]
  )
  assert.deepEqual([d.coordinate.minimum, d.coordinate.maximum], [-LIMITS.size, 2 * LIMITS.size])
  assert.deepEqual(Object.keys(top.source.properties), SOURCE)
  assert.deepEqual([d.line.maxLength, top.source.properties.url.maxLength], [LIMITS.source, LIMITS.source])
})

test('drawn, generated and exported plans all fit the schema, before and after check()', () => {
  for (const p of [...drawn.map(read), ...Array.from({ length: 25 }, (_, i) => flatbot.generate(i + 1))]) {
    assert.equal(problem(p, schema), null)
    assert.equal(problem(flatbot.check(p), schema), null)
    const [{ data }] = flatbot.FORMATS.find((f) => f.id === 'json').files(flatbot.expand(flatbot.check(p)))
    assert.equal(problem(JSON.parse(data), schema), null)
  }
})

test('what the schema accepts check() accepts, and what check() refuses the schema refuses', () => {
  const base = {
    flatbot: 1,
    name: 'x',
    height: 2.6,
    rooms: [
      {
        name: { en: 'a', pl: 'b' },
        floor: 'tile',
        rects: [
          [0, 0, 5, 4],
          [5, 0, 7, 2]
        ]
      }
    ],
    openings: [{ kind: 'window', at: [2, 0], w: 1, sill: 0.8, head: 2, hinge: 'end', side: -1 }],
    walls: [{ from: [1, 1], to: [2, 2], t: 0.1 }],
    furniture: [{ type: 'sofa', at: [2, 2], rot: 90, size: [2, 1], under: 0.1, color: '#Ab09ff' }],
    dock: { at: [0.1, 2], heading: 0 },
    source: { name: 'x', house: 'x', url: 'http://x', license: 'x', attribution: 'x', changes: 'x' }
  }
  assert.ok(problem(base, schema) === null && accepted(base))
  const values = [
      null,
      undefined,
      true,
      '',
      'x',
      'sofa',
      0,
      1,
      -1,
      2,
      0.3,
      7,
      61,
      121,
      -61,
      4000,
      1e999,
      [],
      [1],
      [1, 2],
      {},
      { at: [1, 1] },
      '#12345g'
    ],
    // Where check() is kinder on purpose. It takes null for "not given", drops fields it does not know and mends these four.
    kinder = (path, v, why) =>
      v === null || /unknown/.test(why) || path.some((k) => ['name', 'floor', 'hinge', 'side'].includes(k)),
    limits = /thinner|shorter|more than 60 m/
  let both = 0,
    refused = 0
  const visit = (node, path) => {
    for (const k of Object.keys(node)) {
      for (const v of values) {
        const plan = structuredClone(base),
          parent = path.reduce((o, q) => o[q], plan)
        if (v === undefined) Array.isArray(parent) ? parent.splice(k, 1) : delete parent[k]
        else parent[k] = v
        const why = problem(plan, schema)
        let no = null
        try {
          flatbot.check(plan)
        } catch (e) {
          no = e.message
        }
        const what = `${[...path, k].join('.')} = ${JSON.stringify(v)}: schema says ${why}, check() says ${no}`
        if (!why) assert.ok(!no || limits.test(no), what)
        else assert.ok(no || kinder([...path, k], v, why), what)
        if (why) refused++
        else both++
      }
      if (node[k] && typeof node[k] === 'object') visit(node[k], [...path, k])
    }
  }
  visit(base, [])
  assert.ok(both > 60 && refused > 300, `${both} accepted, ${refused} refused`)
})
