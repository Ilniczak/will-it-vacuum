// The files for simulators, read back the way a simulator would and held against the grid the browser drives in.
// What Node cannot do (loading them in Gazebo, nav2 and MuJoCo) is written up in docs/simulators.md.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { compile } from '../src/plan/compile.js'
import { FORMATS } from '../src/plan/export.js'
import { FURNITURE } from '../src/plan/furniture.js'
import { generate } from '../src/plan/generate.js'
import { check, expand, toLink } from '../src/plan/plan.js'
import { crc32, zip } from '../src/plan/zip.js'
import { ROBOT, robotOf } from '../src/spec.js'
import { GridWorld } from '../src/world.js'
import { plan, plans } from './worlds.js'

const root = new URL('../', import.meta.url),
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'flatbot-'))
test.after(() => fs.rmSync(tmp, { recursive: true }))

const format = (id, raw, spec = ROBOT, lang) =>
  Object.fromEntries(
    FORMATS.find((f) => f.id === id)
      .files(expand(check(raw)), spec, lang)
      .map((f) => [f.path, f.data])
  )
const drawn = plans.map((id) => [id, plan(id)]),
  made = [3, 12, 40].map((seed) => [`random:${seed}`, generate(seed)])

// ---------- reading XML: enough for files we wrote ourselves, strict where they could go wrong ----------

function parse(xml) {
  const top = { tag: '', attr: {}, kids: [], text: '' },
    open = [top]
  let at = 0
  for (const m of xml.matchAll(
    /<\?xml [^?]*\?>|<!--([\s\S]*?)-->|<(\/?)([\w:.-]+)((?:\s+[\w:.-]+="[^"<]*")*)\s*(\/?)>/g
  )) {
    const between = xml.slice(at, m.index),
      here = open.at(-1)
    assert.ok(!/[<>]/.test(between), `stray bracket near ${between.slice(0, 80)}`)
    assert.ok(!/&(?!(amp|lt|gt|quot|#39);)/.test(between + (m[4] || '')), `bare & near ${between.slice(0, 80)}`)
    here.text += between
    at = m.index + m[0].length
    if (m[0].startsWith('<?')) continue
    if (m[0].startsWith('<!--')) {
      assert.ok(!m[1].includes('--') && !m[1].endsWith('-'), 'a comment with -- in it')
      continue
    }
    if (m[2]) {
      assert.equal(here.tag, m[3])
      open.pop()
      continue
    }
    const attr = Object.fromEntries([...m[4].matchAll(/([\w:.-]+)="([^"]*)"/g)].map((a) => [a[1], a[2]])),
      node = { tag: m[3], attr, kids: [], text: '' }
    here.kids.push(node)
    if (!m[5]) open.push(node)
  }
  assert.equal(open.length, 1, 'every tag is closed')
  assert.equal(xml.slice(at).trim(), '')
  // eslint-disable-next-line no-control-regex
  assert.ok(!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/.test(xml) && xml.isWellFormed())
  return top.kids[0]
}
const kid = (node, ...tags) => tags.reduce((n, t) => n?.kids.find((k) => k.tag === t), node),
  all = (node, tag) => [...(node.tag === tag ? [node] : []), ...node.kids.flatMap((k) => all(k, tag))],
  list = (s) => s.trim().split(/\s+/).map(Number)

/** Boxes and standing cylinders of a file as { name, x, y, z, yaw, size }, in the file's own frame. */
function fromSdf(text, what = 'collision') {
  return all(parse(text), 'model').flatMap((model) => {
    const [mx, my, , , , yaw] = list(kid(model, 'pose').text),
      c = Math.cos(yaw),
      s = Math.sin(yaw)
    return all(model, what).flatMap((q) => {
      const box = kid(q, 'geometry', 'box', 'size'),
        tube = kid(q, 'geometry', 'cylinder')
      if (!box && !tube) return []
      const [x, y, z, roll, , own] = list(kid(q, 'pose').text)
      if (Math.abs(roll) > 0.1) return []
      const size = box ? list(box.text) : [+kid(tube, 'radius').text, +kid(tube, 'length').text]
      return [{ name: model.attr.name, x: mx + x * c - y * s, y: my + x * s + y * c, z, yaw: yaw + own, size }]
    })
  })
}
function fromMjcf(text) {
  const bodies = kid(parse(text), 'worldbody').kids.filter((k) => k.tag === 'body' && k.attr.name !== 'vacuum')
  return bodies.flatMap((b) => {
    const [bx, by] = list(b.attr.pos),
      yaw = b.attr.euler ? list(b.attr.euler)[2] : 0,
      c = Math.cos(yaw),
      s = Math.sin(yaw)
    return b.kids.flatMap(({ attr }) => {
      const [x, y, z] = list(attr.pos),
        [roll, , own] = attr.euler ? list(attr.euler) : [0, 0, 0],
        half = list(attr.size)
      if (Math.abs(roll) > 0.1) return []
      const size = attr.type === 'box' ? half.map((v) => 2 * v) : [half[0], 2 * half[1]]
      return [{ name: b.attr.name, x: bx + x * c - y * s, y: by + x * s + y * c, z, yaw: yaw + own, size }]
    })
  })
}
const covers = ({ x, y, z, yaw, size }, px, py, pz, spare = 1e-6) => {
  if (Math.abs(pz - z) > size.at(-1) / 2) return false
  const dx = px - x,
    dy = py - y
  if (size.length === 2) return Math.hypot(dx, dy) <= size[0] + spare
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  return Math.abs(dx * c + dy * s) <= size[0] / 2 + spare && Math.abs(dy * c - dx * s) <= size[1] / 2 + spare
}

/** Reads a map the way nav2_map_server does: 100 taken, 0 free, -1 unknown, rows from the bottom up. */
function fromMap({ 'flat.yaml': yaml, 'flat.pgm': pgm }) {
  const y = Object.fromEntries(
      yaml
        .trim()
        .split('\n')
        .map((l) => l.split(': '))
    ),
    [, w, h, most] = /^P5\n(\d+) (\d+)\n(\d+)\n/.exec(new TextDecoder('latin1').decode(pgm.slice(0, 40))).map(Number),
    data = pgm.slice(pgm.length - w * h),
    [x0, y0, yaw] = JSON.parse(y.origin),
    cell = +y.resolution
  assert.equal(y.image, 'flat.pgm')
  assert.equal(pgm.length - w * h, `P5\n${w} ${h}\n${most}\n`.length)
  assert.equal(yaw, 0)
  return {
    w,
    h,
    cell,
    at(px, py) {
      const i = Math.floor((px - x0) / cell),
        j = Math.floor((py - y0) / cell)
      if (i < 0 || j < 0 || i >= w || j >= h) return -1
      const taken = (most - data[(h - 1 - j) * w + i]) / most
      return taken > +y.occupied_thresh ? 100 : taken < +y.free_thresh ? 0 : -1
    }
  }
}

// ---------- tests ----------

test('every format has a name and a hint in both languages, and files with plain paths', () => {
  assert.deepEqual(
    FORMATS.map((f) => f.id),
    ['gazebo', 'ros2', 'mujoco', 'svg', 'json']
  )
  for (const f of FORMATS) {
    for (const text of [f.name, f.hint]) assert.ok(text.en && text.pl)
    for (const { path: p, data } of f.files(expand(plan('two-bedroom')), ROBOT)) {
      assert.match(p, /^[\w.-]+$/)
      assert.ok(typeof data === 'string' || data instanceof Uint8Array)
      if (typeof data === 'string') assert.doesNotMatch(data, /NaN|undefined|Infinity|\[object/)
    }
  }
})

for (const [name, raw] of [...drawn, ...made])
  for (const spec of name === 'two-bedroom' ? [ROBOT, robotOf(25, 5), robotOf(40, 30)] : [ROBOT])
    test(`${name}, robot ${spec.height * 100} cm high: Gazebo, MuJoCo and the map show the flat the browser has`, () => {
      const { world, dock } = compile(check(raw), spec),
        grid = new GridWorld(world, dock, spec),
        gazebo = format('gazebo', raw, spec),
        map = fromMap(format('ros2', raw, spec)),
        z = spec.lidarHeight,
        low = (shapes) => shapes.filter((q) => Math.abs(z - q.z) <= q.size.at(-1) / 2)
      const files = [
        ['world, touched', low(fromSdf(gazebo['flat.sdf']))],
        ['world, seen', low(fromSdf(gazebo['flat.sdf'], 'visual'))],
        ['scene', low(fromMjcf(format('mujoco', raw, spec)['flat.xml']))]
      ]
      // The grid takes a square when its middle is inside a shape or within 6 mm of it, 10 mm for the dock. Next to that rounding decides.
      const taken = (shapes, x, y, solid) =>
        shapes.some((q) => covers(q, x, y, z, solid ? (q.name === 'dock' ? 0.0125 : 0.007) : 0.005))
      const near = (c, r, want) => {
        for (let j = -r; j <= r; j++)
          for (let i = -r; i <= r; i++) if (grid.solid[c + j * grid.nx + i] !== want) return false
        return true
      }
      for (let j = 4; j < grid.ny - 4; j += 2)
        for (let i = 4 + (j % 4) / 2; i < grid.nx - 4; i += 2) {
          const c = j * grid.nx + i,
            solid = grid.solid[c],
            x = grid.x0 + (i + 0.5) * grid.cell,
            y = -(grid.y0 + (j + 0.5) * grid.cell) // the one rule: y points up
          for (const [what, shapes] of files)
            assert.ok(
              taken(shapes, x, y, solid) === !!solid,
              `${what} at ${x.toFixed(2)}, ${y.toFixed(2)}: the browser says ${solid ? 'taken' : 'free'}`
            )
          // A square of the map is 5 cm wide, so it may differ next to an edge, but only there.
          if (!near(c, 3, solid)) continue
          const want = solid ? 100 : world.roomOf[c] < 0 ? -1 : 0
          assert.equal(map.at(x, y), want, `map at ${x.toFixed(2)}, ${y.toFixed(2)}`)
        }
    })

test('a laser in the files measures what the laser in the browser does', () => {
  const raw = plan('two-bedroom'),
    { world, dock } = compile(raw),
    grid = new GridWorld(world, dock),
    shapes = fromSdf(format('gazebo', raw)['flat.sdf']).filter((q) => covers(q, q.x, q.y, ROBOT.lidarHeight))
  // Distance to a shape along a ray, in the shape's own axes.
  const hit = (q, x, y, a) => {
    const c = Math.cos(q.yaw),
      s = Math.sin(q.yaw),
      px = (x - q.x) * c + (y - q.y) * s,
      py = (y - q.y) * c - (x - q.x) * s,
      dx = Math.cos(a - q.yaw),
      dy = Math.sin(a - q.yaw)
    if (q.size.length === 2) {
      const b = px * dx + py * dy,
        h = b * b - (px * px + py * py - q.size[0] ** 2)
      return h < 0 || -b - Math.sqrt(h) < 0 ? Infinity : -b - Math.sqrt(h)
    }
    let near = -Infinity,
      far = Infinity
    for (const [p, d, half] of [
      [px, dx, q.size[0] / 2],
      [py, dy, q.size[1] / 2]
    ]) {
      const t = [(-half - p) / d, (half - p) / d].sort((m, n) => m - n)
      near = Math.max(near, t[0])
      far = Math.min(far, t[1])
    }
    return near > far || near < 0 ? Infinity : near
  }
  const errors = []
  for (const [x, y] of [
    [5.2, 4.8],
    [2.9, 3.1],
    [7.6, 3.2],
    [2.6, 5.6],
    [7.6, 5.4]
  ])
    for (let k = 0; k < 360; k += 3) {
      const a = (k * Math.PI) / 180,
        file = Math.min(12, ...shapes.map((q) => hit(q, x, -y, -a)))
      errors.push(Math.abs(file - grid.ray(x, y, a, 12)))
    }
  errors.sort((a, b) => a - b)
  assert.ok(
    errors[Math.floor(errors.length / 2)] < 0.012,
    `half of the rays agree within ${errors[errors.length / 2]} m`
  )
  assert.ok(errors[Math.floor(errors.length * 0.93)] < 0.05, 'the rest are rays that graze a leg or a corner')
})

test('nothing is mirrored: a lopsided flat comes out the right way round', () => {
  const raw = {
      flatbot: 1,
      rooms: [{ rects: [[0, 0, 5, 3]] }],
      furniture: [
        { type: 'bed', at: [4, 1], rot: 90 },
        { type: 'fridge', at: [0.5, 2.5], rot: 180 }
      ],
      dock: { at: [0.12, 1.2], heading: 0 }
    },
    { 'flat.sdf': sdf } = format('gazebo', raw),
    models = Object.fromEntries(all(parse(sdf), 'model').map((m) => [m.attr.name, list(kid(m, 'pose').text)]))
  assert.deepEqual(models.bed_1, [4, -1, 0, 0, 0, -1.5708])
  assert.deepEqual(models.fridge_1, [0.5, -2.5, 0, 0, 0, -3.1416])
  // The back of the bed is the headboard: at rot 90 it stands to the right, so the pillows are there too.
  const high = fromSdf(sdf).filter((q) => q.name === 'bed_1' && q.z + q.size[2] / 2 > 0.9)
  assert.equal(high.length, 1)
  assert.ok(high[0].x > 4.9 && Math.abs(high[0].y + 1) < 0.01)
  const map = fromMap(format('ros2', raw))
  assert.deepEqual([map.at(4, -1), map.at(0.5, -2.5), map.at(4, -2.5), map.at(0.5, -0.5)], [100, 100, 0, 0])
  const robot = kid(parse(format('mujoco', raw)['flat.xml']), 'worldbody').kids.find((k) => k.attr.name === 'vacuum')
  assert.deepEqual(list(robot.attr.pos), [0.355, -1.2, 0])
})

test('furniture keeps its clearance: a low robot drives under, a tall one does not', () => {
  for (const spec of [ROBOT, robotOf(30, 7)]) {
    const raw = { flatbot: 1, rooms: [{ rects: [[0, 0, 40, 40]] }], furniture: [] }
    Object.keys(FURNITURE).forEach((type, i) =>
      raw.furniture.push({ type, at: [3 + 6 * (i % 6), 3 + 6 * Math.floor(i / 6)] })
    )
    const shapes = fromSdf(format('gazebo', raw, spec)['flat.sdf'])
    raw.furniture.forEach(({ type, at: [x, y] }) => {
      const { low, under, size, h } = FURNITURE[type],
        mine = shapes.filter((q) => q.name === `${type}_1`),
        blocked = [0.02, 0.05, spec.height - 0.001].some((z) => mine.some((q) => covers(q, x, -y, z)))
      if (low === 'flat') return assert.equal(mine.length, 0, 'a rug stops nobody')
      assert.equal(blocked, low === 'round' || (low === 'box' && under <= spec.height), type)
      for (const q of mine) {
        assert.ok(
          q.size.every((v) => v > 0),
          type
        )
        assert.ok(
          Math.abs(q.x - x) + (q.size.length === 3 ? q.size[0] / 2 : q.size[0]) <= size[0] / 2 + 0.001,
          `${type} is too wide`
        )
        assert.ok(
          Math.abs(q.y + y) + (q.size.length === 3 ? q.size[1] / 2 : q.size[0]) <= size[1] / 2 + 0.001,
          `${type} is too deep`
        )
        assert.ok(q.z - q.size.at(-1) / 2 > -1e-4 && q.z + q.size.at(-1) / 2 <= h + 0.001, `${type} is too high`)
      }
    })
  }
})

test('names from strangers cannot break out of a file', () => {
  const evil = `"/><script>alert('1')</script>]]>--&amp;\u0000\u0008\ud800\n%RADIUS%$&`,
    raw = { ...plan('two-bedroom'), name: evil }
  raw.rooms = raw.rooms.map((r) => ({ ...r, name: { en: evil, pl: evil } }))
  for (const id of ['gazebo', 'mujoco', 'svg'])
    for (const [file, text] of Object.entries(format(id, raw))) {
      assert.ok(!text.includes('<script'), file)
      if (/\.(sdf|xml|svg)$/.test(file)) parse(text)
    }
  assert.equal(check(JSON.parse(format('json', raw)['flat.json'])).rooms.length, raw.rooms.length)
})

test('a plan that names its source still names it after an export', () => {
  const source = { name: 'Somebody else', url: 'https://example.org/flat', license: 'CC BY 4.0' },
    file = format('json', { ...plan('studio'), source })['flat.json']
  assert.deepEqual(check(JSON.parse(file)).source, source)
})

test('names in a world or a scene are unique, and sizes are never zero', () => {
  for (const [, raw] of [...drawn, ...made]) {
    const sdf = parse(format('gazebo', raw)['flat.sdf'])
    const unique = (names) => assert.equal(new Set(names).size, names.length)
    unique(all(sdf, 'model').map((m) => m.attr.name))
    for (const m of all(sdf, 'model'))
      for (const what of ['visual', 'collision']) unique(all(m, what).map((q) => q.attr.name))
    unique(all(parse(format('mujoco', raw)['flat.xml']), 'body').map((b) => b.attr.name))
    for (const q of fromSdf(format('gazebo', raw)['flat.sdf'], 'visual')) assert.ok(q.size.every((v) => v > 0))
  }
})

test('a flat without furniture and without a place for the dock can still be exported', () => {
  const raw = { flatbot: 1, rooms: [{ rects: [[2, 3, 2.6, 3.6]] }] }
  assert.equal(compile(check(raw)).dock, null)
  for (const f of FORMATS) assert.ok(format(f.id, raw))
})

test('the plan comes back from the flat it was built into', () => {
  for (const [name, raw] of [...drawn, ...made]) {
    const flat = expand(check(raw)),
      { index: _, ...again } = expand(check(JSON.parse(format('json', raw)['flat.json'])))
    const near = (a, b, at) => {
      if (typeof a === 'number') return assert.ok(Math.abs(a - b) < 0.0015, `${name}${at}: ${a} and ${b}`)
      if (a && typeof a === 'object')
        return Object.keys(a).forEach((k) => k !== 'index' && near(a[k], b[k], `${at}.${k}`))
      assert.equal(a, b, name + at)
    }
    near(flat, again, '')
    near(again, flat, '')
  }
})

test('the drawing is true to scale and names every room', () => {
  for (const [, raw] of [...drawn, ...made])
    for (const lang of ['en', 'pl']) {
      const text = format('svg', raw, ROBOT, lang)['flat.svg'],
        svg = parse(text),
        [, , w, h] = list(svg.attr.viewBox)
      assert.deepEqual([svg.attr.width, svg.attr.height], [`${w}mm`, `${h}mm`])
      const words = all(svg, 'text').map((t) => t.text),
        scale = +/1:(\d+)/.exec(words.at(-1))[1],
        first = all(kid(svg, 'g'), 'rect')[0],
        [a, b, c, d] = check(raw).rooms[0].rects[0]
      assert.ok(Math.abs(first.attr.width - ((c - a) * 1000) / scale) < 0.02)
      assert.ok(Math.abs(first.attr.height - ((d - b) * 1000) / scale) < 0.02)
      for (const r of check(raw).rooms) {
        const name = r.name[lang] || r.name
        assert.ok(
          words.some((s) => name.startsWith(s) || s === name),
          name
        )
      }
      assert.equal(
        words.some((s) => /^\d+,\d\d$/.test(s)),
        lang === 'pl'
      )
    }
})

test('zip: right sums, right names, the same bytes every time', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926)
  const files = [
      { path: 'readme.txt', data: 'hello' },
      { path: 'mapa/salon żółty.pgm', data: Uint8Array.from({ length: 70000 }, (_, i) => (i * 7) & 255) },
      { path: 'empty', data: '' }
    ],
    packed = zip(files),
    file = path.join(tmp, 'a.zip')
  assert.deepEqual(zip(files), packed)
  for (const bad of ['../x', '/x', 'a\\b', '']) assert.throws(() => zip([{ path: bad, data: '' }]), /name/)
  assert.throws(() => zip([files[0], files[0]]), /name/)
  fs.writeFileSync(file, packed)
  const have = (cmd) => !spawnSync(cmd, ['--help']).error
  if (have('unzip')) assert.equal(spawnSync('unzip', ['-t', file]).status, 0)
  if (have('python3')) {
    const code =
        'import sys,zipfile,json;z=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None;print(json.dumps([[i.filename,i.file_size,i.CRC] for i in z.infolist()]))',
      out = spawnSync('python3', ['-I', '-c', code, file], { encoding: 'utf8' })
    assert.deepEqual(
      JSON.parse(out.stdout),
      files.map(({ path: p, data }) => {
        const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data
        return [p, bytes.length, crc32(bytes)]
      })
    )
  }
})

test('the command line takes a file, a number or a link, and says plainly what is wrong', async () => {
  const run = (...args) =>
    spawnSync(process.execPath, [new URL('tools/export.mjs', root).pathname, ...args], { encoding: 'utf8', cwd: tmp })
  const file = new URL('plans/two-bedroom.json', root).pathname,
    link = `https://example.org/draw.html#plan=${await toLink(plan('two-bedroom'))}`
  assert.equal(run(file, '--format', 'json', '--out', 'a').status, 0)
  assert.equal(run(link, '-f', 'json', '-o', 'b').status, 0)
  assert.equal(
    fs.readFileSync(path.join(tmp, 'a/flat.json'), 'utf8'),
    fs.readFileSync(path.join(tmp, 'b/flat.json'), 'utf8')
  )
  const many = run('random:12', '--format', 'all', '--out', 'c')
  assert.equal(many.status, 0, many.stderr)
  for (const f of ['gazebo/flat.sdf', 'ros2/flat.pgm', 'mujoco/drive.py', 'svg/flat.svg', 'json/flat.json'])
    assert.ok(fs.existsSync(path.join(tmp, 'c', f)), f)
  assert.equal(run('random:12', '-f', 'ros2', '-o', 'd/map.zip').status, 0)
  assert.equal(new TextDecoder().decode(fs.readFileSync(path.join(tmp, 'd/map.zip')).subarray(0, 2)), 'PK')
  assert.match(run('--help').stdout, /random:12/)
  for (const [args, says] of [
    [['nothing.json', '-f', 'svg'], /no file nothing\.json/],
    [['random:12', '-f', 'stl'], /no format stl/],
    [['random:12'], /which format/],
    [['random:x', '-f', 'svg'], /whole number/],
    [['x#plan=abc', '-f', 'svg'], /link is damaged/],
    [[file, '-f', 'svg', '--robot', 'big'], /diameter x height/]
  ]) {
    const r = run(...args)
    assert.equal(r.status, 1)
    assert.match(r.stderr, says)
    assert.ok(!/\n\s+at /.test(r.stderr), 'no stack')
  }
})
