// Makes the pictures of the README: the film, in which a drawing becomes a model and a robot gets to know it and cleans it, and the
// stills below it. Every frame is worked out on its own, however long that takes, so the film is smooth on every computer.
//   npm install --no-save playwright && npx playwright install chromium    (and ffmpeg has to be there)
//   node tools/film.mjs                          docs/media/flatbot.webp and .png; that takes some ten minutes
//   node tools/film.mjs --mp4 film.mp4           the same and a video, for places that want one: half an hour, as it has all 60 frames a second
//   node tools/film.mjs --stills                 the others in docs/media/, and docs/social.png; or --stills why,advice for some
//   node tools/film.mjs --sheet sheet.png        only a few frames, side by side; --from 3 --to 5 --count 12 says which
//   node tools/film.mjs --frames folder          keeps the frames there, and goes on where it stopped last time
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'

const { chromium } = createRequire(import.meta.url)('playwright')
const option = (name, usual) => process.argv[process.argv.indexOf(name) + 1 || Infinity] ?? usual,
  root = path.join(import.meta.dirname, '..'),
  media = path.join(root, 'docs/media'),
  port = 4198,
  SIZE = { width: 1280, height: 720 },
  FPS = 60,
  LIMIT = { still: 300_000, mp4: 8_000_000, webp: 4_900_000 }, // bytes
  WEBP = { width: 900, step: 3 }, // every third frame: 20 a second
  POSTER = 11.35, // the moment in the film that stands for all of it where nothing may move
  POLISH = ['arena', 'advice', 'humanoid'], // these say something, so README.pl.md has its own
  STAY = 600 // milliseconds more for that moment in the WebP: nothing moves there, so nobody sees it wait

/** Everything in here runs in the browser. Returns nothing, but leaves `film` behind: { length, frame(t, rounds) }. */
async function studio({ width, height }) {
  const THREE = await import('three'),
    [
      { Scene },
      { buildFlat },
      { BASE },
      { Kit },
      { SENSES, drawn, measure },
      { GridWorld },
      { Robot },
      { truthOf },
      { RobotMap },
      { wallPieces },
      { STEP }
    ] = await Promise.all(
      [
        'view/scene.js',
        'view/flat.js',
        'view/house.js',
        'view/kit.js',
        'flats.js',
        'world.js',
        'robot.js',
        'vacuum.js',
        'front/map.js',
        'plan/walls.js',
        'vacuum.js'
      ].map((file) => import('/src/' + file))
    )

  // ---------- the clock, in seconds ----------
  const PENS = [0.25, 1.45], // the walls are drawn
    DAWN = [1.35, 3], // light sweeps over the mat, and where it arrives the walls rise
    MADE = 3.75, // the last thing has landed
    RUN = [3.65, 10.3], // the robot works
    SHINE = [10.3, 11.6],
    FOLD = [11.75, 13] // everything back into the drawing: the end is the beginning
  const clamp = (v) => Math.min(1, Math.max(0, v)),
    part = ([a, b], t) => clamp((t - a) / (b - a)),
    soft = (k) => k * k * (3 - 2 * k),
    mix = (a, b, k) => a + (b - a) * k,
    // A little too far and back, as paper does.
    spring = (k) => 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2

  // ---------- the flat ----------
  const made = measure({ id: 'two-bedroom', plan: await drawn('two-bedroom') }),
    { flat, dock, spec } = made,
    world = new GridWorld(made.data, dock, spec),
    [X0, Z0, X1, Z1] = flat.bounds

  /** The robot's whole day, worked out before the film begins. */
  function live() {
    const robot = new Robot(world, { seed: 7, ...SENSES.own }),
      day = { poses: [], scans: [], maps: [], grid: robot.g }
    let scans = -1,
      version = -1
    for (let n = 0; ; n++) {
      const { x, y, th } = truthOf(robot)
      day.poses.push(x, y, th)
      if (robot.scans !== scans) {
        scans = robot.scans
        day.scans.push({ n, ...robot.view() })
      }
      if (robot.map.version !== version && (n < 40 / STEP || n % 20 === 0 || robot.phase === 'done')) {
        version = robot.map.version
        const { known, covered } = robot
        day.maps.push({
          n,
          at: { x: robot.x, y: robot.y },
          cells: known.map((k, c) => k | (covered[c] && k !== 2 ? 4 : 0))
        })
      }
      if (robot.phase === 'done') return day
      robot.step()
    }
  }
  const day = live(),
    steps = day.poses.length / 3 - 1

  // How fast life goes: at first one can follow it, then ever faster, and at the end the robot comes home at a pace one can see.
  const [begin, end] = RUN,
    total = steps * STEP,
    TICK = 1 / 480,
    speed = (t, top) => 1 / (1 / (7 * Math.exp(1.45 * (t - begin))) + 1 / (10 * Math.exp(2.6 * (end - t))) + 1 / top),
    years = (top) => {
      const list = [0]
      for (let t = begin; t < end; t += TICK) list.push(list.at(-1) + speed(t + TICK / 2, top) * TICK)
      return list
    }
  let clock
  for (let lo = 100, hi = 5000, i = 0; i < 30; i++) {
    const top = (lo + hi) / 2
    clock = years(top)
    if (clock.at(-1) < total) lo = top
    else hi = top
  }
  /** Seconds of the robot's day gone by at a moment of the film. */
  const lived = (t) => {
    const k = clamp((t - begin) / (end - begin)) * (clock.length - 1),
      i = Math.min(clock.length - 2, Math.floor(k))
    return Math.min(total, mix(clock[i], clock[i + 1], k - i))
  }
  const pace = (t) => (lived(t + 0.01) - lived(t - 0.01)) / 0.02,
    stepAt = (t) => Math.min(steps, lived(t) / STEP),
    poseAt = (s) => {
      const i = Math.min(steps - 1, Math.floor(s)),
        f = s - i,
        [ax, ay, at, bx, by, bt] = day.poses.slice(i * 3, i * 3 + 6)
      return { x: mix(ax, bx, f), y: mix(ay, by, f), th: at + Math.atan2(Math.sin(bt - at), Math.cos(bt - at)) * f }
    },
    newest = (list, s) => list.findLast((q) => q.n <= s) || list[0]

  // ---------- the model ----------
  // The kit is asked for its parts before the model is glued together, so that they can be moved one by one.
  let parts
  const { finish } = Kit.prototype
  Kit.prototype.finish = function (size) {
    return (parts = { ...finish.call(this, size), things: this.things })
  }

  class Film extends Scene {
    resize() {
      this.w = width
      this.h = height
      this.gl.setSize(width, height, false)
      this.camera.aspect = this.eye.aspect = width / height
      this.camera.updateProjectionMatrix()
    }
    look({ target, polar, azimuth, d, right = 0, down = 0 }) {
      this.camera.position.setFromSphericalCoords(d, Math.max(polar, 0.0001), azimuth).add(target)
      this.camera.up.set(0, 1, 0)
      this.camera.lookAt(target)
      this.camera.setViewOffset(width, height, -right, -down, width, height)
      this._slice(polar, azimuth)
      this._fine(d, height, this.dpr)
    }
  }
  const canvas = document.createElement('canvas'),
    stage = document.createElement('div')
  stage.append(canvas)
  document.body.append(stage)
  canvas.getContext('webgl2', { antialias: false }) // the pictures are drawn twice as large instead
  const scene = new Film(canvas, stage)
  await scene.load(world, buildFlat(flat))
  scene.placeDock(dock)
  scene.setBlocked(new Uint8Array(world.nx * world.ny), world)

  // Light comes with a wave from the side of the sun. Before it there is only a dark drawing.
  const SOFT = 4.5, // metres from night to day
    front = (t) => mix(-5, 32, part(DAWN, t)), // how far the light has come
    reached = (x, z) => 0.92 * (x - X0) + 0.38 * (z - Z0),
    arrives = (x, z) => mix(...DAWN, (reached(x, z) + 5 + SOFT * 0.3) / 37)
  const film = {
      uDawn: { value: new THREE.Vector2() },
      uShine: { value: new THREE.Vector4(...dock.at, 0, 0) }, // a ring of light: where from, how far, how bright
      uGloss: { value: 0 }, // behind it the floor is polished, and shows
      uMirror: { value: null }, // the room upside down
      uFlip: { value: 0 },
      uCorner: { value: new THREE.Vector2(X0, Z0) }
    },
    NIGHT = `uniform vec2 uDawn; uniform vec4 uShine; uniform vec2 uCorner; uniform float uGloss; uniform sampler2D uMirror; uniform float uFlip;
float morning(vec2 p) { return uDawn.y * smoothstep(0.0, ${SOFT.toFixed(1)}, uDawn.x - dot(p - uCorner, vec2(0.92, 0.38))); }`
  const repaint = (m, change) => {
    Object.assign(m.uniforms, film)
    m.fragmentShader = change(m.fragmentShader.replace('void main() {', `${NIGHT}\nvoid main() {`))
    m.needsUpdate = true
  }
  scene.flat.traverse((o) => {
    o.frustumCulled = false
    if (!o.material) return
    if (o.material === scene.flat.children.at(-1).material) {
      o.material.vertexShader = o.material.vertexShader.replace(
        'void main() {',
        'varying vec2 vP;\nvoid main() {\n  vP = position.xz;'
      )
      return repaint(o.material, (code) => 'varying vec2 vP;\n' + code.replace('0.38);', '0.38 * morning(vP));'))
    }
    const floor = !!o.material.uniforms.uTrail
    if (!floor)
      o.material.vertexShader = o.material.vertexShader
        .replace('void main() {', 'uniform float uFlip;\nvoid main() {')
        .replace('attribute vec4 rise;', 'attribute vec4 rise; attribute float air;')
        .replace('mix(uFull, rise.w', 'mix(uFull + air, rise.w')
        .replace('viewMatrix * vec4(vW, 1.0)', 'viewMatrix * vec4(vW.x, uFlip > 0.5 ? 0.02 - vW.y : vW.y, vW.z, 1.0)')
    repaint(o.material, (code) =>
      code.replace(
        '#include <colorspace_fragment>',
        `${
          floor
            ? `float ring = distance(vW.xz, uShine.xy) - uShine.z, glint = exp(-ring * ring * (ring > 0.0 ? 9.0 : 0.9)), pale = dot(gl_FragColor.rgb, vec3(0.33));
  vec3 there = texture2D(uMirror, gl_FragCoord.xy / vec2(${(width * 2).toFixed(1)}, ${(height * 2).toFixed(1)}), 1.6).rgb;
  #ifdef MAP
  float gloss = uGloss * tr.r * smoothstep(0.3, -0.6, ring);
  gl_FragColor.rgb = gl_FragColor.rgb * (1.0 - 0.09 * gloss) + 0.2 * gloss * there;
  #endif
  gl_FragColor.rgb += uShine.w * glint * tr.r * vec3(1.0, 0.9, 0.74) * (0.08 + 0.8 * pale) * (1.0 - pale);`
            : ''
        }
  if (uFlip > 0.5 && vW.y < 0.012) discard;
  if (morning(vW.xz) <= 0.08 * fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.0058))))) discard; // still a drawing
  gl_FragColor.rgb = mix(vec3(0.0028, 0.0205, 0.0142), gl_FragColor.rgb, morning(vW.xz));
  #include <colorspace_fragment>`
      )
    )
  })
  // At night the mat has no shadow on it, only its lines.
  repaint(scene.mat.material, (code) =>
    code
      .replace('smoothstep(0.0, 0.12, min(rim.x, rim.y))', 'morning(w.xz) * smoothstep(0.0, 0.12, min(rim.x, rim.y))')
      .replace(
        '#include <colorspace_fragment>',
        'gl_FragColor.rgb *= mix(0.24 + 1.1 * smoothstep(0.095, 0.2, gl_FragColor.g), 1.0, morning(w.xz));\n#include <colorspace_fragment>'
      )
  )

  // What a polished floor shows: the model once more, standing on its head under the floor.
  const glass = new THREE.WebGLRenderTarget(width, height, {
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      type: THREE.HalfFloatType,
      samples: 4
    }),
    nothing = new THREE.DataTexture(new Uint8Array(4), 1, 1)
  nothing.needsUpdate = true
  function mirror() {
    const { gl, flat, scene: all, camera } = scene,
      own = flat.children.filter((o) => !o.material.uniforms.uTrail && !o.material.transparent),
      hidden = [...all.children, ...flat.children].filter((o) => o !== flat && !own.includes(o) && o.visible),
      turn = () => own.forEach((o) => (o.matrixWorld.elements[0] *= -1)) // or it would be seen from inside
    hidden.forEach((o) => (o.visible = false))
    turn()
    film.uMirror.value = nothing
    film.uFlip.value = 1
    gl.setClearColor(0x8fa59c)
    gl.setRenderTarget(glass)
    gl.clear()
    gl.render(all, camera)
    gl.setRenderTarget(null)
    turn()
    film.uFlip.value = 0
    film.uMirror.value = glass.texture
    hidden.forEach((o) => (o.visible = true))
  }

  // ---------- how everything comes into being ----------
  // Which corner belongs to which thing: 0 is the house itself.
  const layers = { ...parts.layers, glass: parts.glass },
    rest = Object.fromEntries(Object.entries(layers).map(([k, g]) => [k, g.attributes.position.array.slice()])),
    owner = Object.fromEntries(Object.entries(rest).map(([k, p]) => [k, new Uint16Array(p.length / 3)])),
    // where in a thing that can be cut open the cut would be, and where its foot is
    heights = Object.fromEntries(
      Object.entries(layers).map(([k, { attributes: a }]) => [
        k,
        a.rise && Float32Array.from({ length: a.rise.count * 2 }, (_, i) => a.rise.array[4 * (i >> 1) + 2 + (i % 2)])
      ])
    ),
    across = (x, z) => reached(x, z) / reached(X1, Z1)
  for (const g of Object.values(layers))
    if (g.attributes.rise)
      g.setAttribute('air', new THREE.BufferAttribute(new Float32Array(g.attributes.rise.count), 1))
  parts.things.forEach((ranges, i) => ranges.forEach(({ layer, from, to }) => owner[layer].fill(i + 1, from, to)))
  const AIR = 0.46, // seconds from nothing to the floor
    when = flat.furniture.map(({ at }, i) => arrives(...at) + 0.42 + 0.3 * across(...at) + (((i * 7) % 5) - 2) * 0.035),
    GROW = 0.55,
    boardAt = (t) => soft(part([DAWN[0] - 0.15, DAWN[0] + 0.35], t))
  let told = null,
    lit = null

  /** The house and its furniture as they are at `t`, and the light on them; `at` is the time in the film. */
  function rise(t, at, rounds) {
    const settled = t >= MADE,
      key = settled ? 'done' : t.toFixed(4)
    if (key === told) return
    told = key
    const board = boardAt(t),
      height = flat.height + 0.3,
      walls = new Map(),
      wall = (x, z) => {
        const k = x * 1000 + z
        if (!walls.has(k)) {
          const from = arrives(x, z)
          walls.set(k, height * Math.max(0, spring(part([from, from + GROW], t))))
        }
        return walls.get(k)
      },
      falls = flat.furniture.map((f, i) => {
        const k = (t - when[i]) / AIR,
          flatOne = f.low === 'flat',
          size = k <= 0 ? 0 : spring(clamp(k / 0.7)),
          h = flatOne || k >= 1 ? 0 : 1.7 * (1 - clamp(k) ** 2),
          hop = k > 1 && k < 1.45 && !flatOne ? 0.07 * Math.sin(((k - 1) / 0.45) * Math.PI) : 0
        return { x: f.at[0], z: f.at[1], size, h: h + hop }
      })
    for (const [name, g] of Object.entries(layers)) {
      if (name === 'mat') continue
      const p = g.attributes.position.array,
        q = rest[name],
        own = owner[name],
        { stand, rise: up, foot, air } = g.attributes,
        cuts = heights[name]
      for (let v = 0, i = 0; v < own.length; v++, i += 3) {
        if (own[v]) {
          const { x, z, size, h } = falls[own[v] - 1]
          p[i] = x + (q[i] - x) * size
          p[i + 1] = size ? q[i + 1] * size + h : -9
          p[i + 2] = z + (q[i + 2] - z) * size
          // A tall thing is cut open like the walls, but not while it is in the air.
          if (up) {
            up.setZ(v, cuts[2 * v] * size + h)
            up.setW(v, cuts[2 * v + 1] * size + h)
            air.setX(v, h)
          }
        } else if (stand) {
          const top = settled ? Infinity : wall(stand.getX(v), stand.getY(v)),
            low = up ? cuts[2 * v] : foot.getX(v)
          p[i + 1] = low >= top ? -9 : Math.min(q[i + 1], top)
        } else p[i + 1] = mix(-BASE - 0.02, q[i + 1], board)
      }
      g.attributes.position.needsUpdate = true
      if (up) up.needsUpdate = air.needsUpdate = true
    }
    // New daylight takes the most time by far. Twenty times a second is enough while everything moves.
    const { light } = scene,
      beat = settled ? key : Math.round(at * 20)
    if (beat === lit) return
    lit = beat
    light.again()
    if (settled) light.finish()
    else for (let k = 0; k < rounds; k++) light.step()
  }

  // ---------- the drawing ----------
  const pens = [],
    lines = (() => {
      const LIFT = 0.012,
        half = 0.016,
        at = { position: [], when: [], off: [], thin: [] },
        // One stroke: points in a row, drawn from `a` to `b` in seconds.
        stroke = (points, a, b, thin = 0, lit = true) => {
          const long = [0]
          for (let i = 1; i < points.length; i++)
            long.push(long[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]))
          const all = long.at(-1),
            time = long.map((l) => mix(a, b, l / all))
          if (lit) pens.push({ points, time, thin })
          for (let i = 1; i < points.length; i++) {
            const [ax, az] = points[i - 1],
              [bx, bz] = points[i],
              l = long[i] - long[i - 1],
              w = thin ? half * 0.55 : half,
              ux = ((bx - ax) / l) * w,
              uz = ((bz - az) / l) * w
            for (const [e, s] of [
              [0, -1],
              [1, -1],
              [1, 1],
              [0, -1],
              [1, 1],
              [0, 1]
            ]) {
              const over = e ? 1 : -1
              at.position.push((e ? bx : ax) + ux * over - uz * s, LIFT - BASE, (e ? bz : az) + uz * over + ux * s)
              at.when.push(e ? time[i] : time[i - 1])
              at.thin.push(thin)
            }
          }
        }
      // The outline of all walls together, from squares between all the lines they lie on.
      const { walls, glass, doors } = wallPieces(flat),
        boxes = walls
          .filter((w) => w.y0 < 0.1 && w.y1 > 1.2)
          .map((w) => {
            const c = Math.abs(Math.cos(w.angle)),
              s = Math.abs(Math.sin(w.angle)),
              a = (c * w.len + s * w.t) / 2,
              b = (s * w.len + c * w.t) / 2
            return [w.x - a, w.y - b, w.x + a, w.y + b]
          }),
        ticks = (a, b) =>
          boxes
            .flatMap((q) => [q[a], q[b]])
            .sort((p, q) => p - q)
            .filter((v, i, all) => !i || v - all[i - 1] > 0.002),
        xs = ticks(0, 2),
        zs = ticks(1, 3),
        full = (i, j) => {
          const x = (xs[i] + xs[i + 1]) / 2,
            z = (zs[j] + zs[j + 1]) / 2
          return boxes.some((q) => x > q[0] && x < q[2] && z > q[1] && z < q[3])
        },
        next = new Map(), // from every corner to the next one, with the wall on the right hand
        key = (i, j) => i * 1000 + j,
        edge = (i, j, k, l) => next.set(key(i, j), [...(next.get(key(i, j)) || []), [k, l]])
      for (let j = -1; j < zs.length; j++)
        for (let i = -1; i < xs.length; i++) {
          if (!full(i, j)) continue
          if (!full(i, j - 1)) edge(i, j, i + 1, j)
          if (!full(i + 1, j)) edge(i + 1, j, i + 1, j + 1)
          if (!full(i, j + 1)) edge(i + 1, j + 1, i, j + 1)
          if (!full(i - 1, j)) edge(i, j + 1, i, j)
        }
      while (next.size) {
        const [start] = next.keys(),
          loop = []
        let here = [Math.floor(start / 1000), start % 1000]
        do {
          loop.push([xs[here[0]], zs[here[1]]])
          const ways = next.get(key(...here)),
            to = ways.pop()
          if (!ways.length) next.delete(key(...here))
          here = to
        } while (key(...here) !== start)
        loop.push(loop[0])
        const from = mix(PENS[0], PENS[1] - 0.75, clamp(across(...loop[0]) + 0.1))
        stroke(loop, from, from + 0.72)
      }
      const turned = ({ x, y, angle }, u, v) => [
        x + Math.cos(angle) * u - Math.sin(angle) * v,
        y + Math.sin(angle) * u + Math.cos(angle) * v
      ]
      for (const w of glass) {
        const from = mix(PENS[0] + 0.45, PENS[1] - 0.3, clamp(across(w.x, w.y)))
        for (const v of [-w.t / 2, 0, w.t / 2])
          stroke([turned(w, -w.len / 2, v), turned(w, w.len / 2, v)], from, from + 0.28, 1, !v)
      }
      for (const w of doors.filter((d) => d.kind === 'door')) {
        const e = w.hinge === 'end' ? 1 : -1,
          h = (e * w.len) / 2,
          from = mix(PENS[0] + 0.5, PENS[1] - 0.3, clamp(across(w.x, w.y))),
          arc = Array.from({ length: 13 }, (_, k) => {
            const a = (k * Math.PI) / 24
            return turned(w, h - e * w.len * Math.cos(a), w.side * w.len * Math.sin(a))
          })
        stroke([...arc, turned(w, h, 0)], from, from + 0.3, 1)
      }
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(at.position, 3))
      g.setAttribute('when', new THREE.Float32BufferAttribute(at.when, 1))
      g.setAttribute('thin', new THREE.Float32BufferAttribute(at.thin, 1))
      const mesh = new THREE.Mesh(
        g,
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          uniforms: { uT: { value: 0 }, ...film },
          vertexShader:
            'attribute float when; attribute float thin; varying float w; varying float f; varying vec2 p; void main() { w = when; f = thin; p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
          fragmentShader: `varying float w; varying float f; varying vec2 p; uniform float uT; ${NIGHT}
void main() {
  float age = uT - w; if (age < 0.0) discard;
  float hot = exp(-age / 0.09);
  gl_FragColor = vec4(mix(vec3(0.80, 0.90, 0.82), vec3(1.0, 0.26, 0.05), hot), mix(mix(0.95, 0.6, f), 1.0, hot) * (1.0 - morning(p)));
  #include <colorspace_fragment>
}`
        })
      )
      mesh.frustumCulled = false
      mesh.renderOrder = 4
      scene.scene.add(mesh)
      return mesh
    })()

  // The tip of every pen is a spot of laser light.
  const glow = (() => {
    const n = pens.length,
      g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(3 * n), 3))
    g.setAttribute('size', new THREE.Float32BufferAttribute(new Float32Array(n), 1))
    const dots = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        depthTest: false,
        blending: THREE.AdditiveBlending,
        vertexShader:
          'attribute float size; void main() { gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); gl_PointSize = size * projectionMatrix[1][1] * RES / gl_Position.w; }'.replace(
            'RES',
            (height * scene.dpr * 0.5).toFixed(1)
          ),
        fragmentShader: `void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0, k = exp(-r * r * 9.0) * 0.55 + exp(-r * r * 160.0);
  gl_FragColor = vec4(vec3(1.0, 0.24, 0.045) * k + vec3(0.6, 0.5, 0.35) * exp(-r * r * 200.0), 1.0);
  #include <colorspace_fragment>
}`
      })
    )
    dots.frustumCulled = false
    dots.renderOrder = 6
    scene.scene.add(dots)
    return dots
  })()
  function draw(t) {
    lines.material.uniforms.uT.value = t
    lines.position.y = mix(0, BASE + 0.012, boardAt(t)) // on the mat, and then on the floor
    lines.visible = glow.visible = t > PENS[0] && t < DAWN[1]
    pens.forEach(({ points, time, thin }, i) => {
      const { position, size } = glow.geometry.attributes,
        k = time.findIndex((v) => v > t)
      size.setX(i, k > 0 ? (thin ? 0.5 : 0.9) : 0)
      if (k < 1) return
      const f = (t - time[k - 1]) / (time[k] - time[k - 1])
      position.setXYZ(i, mix(points[k - 1][0], points[k][0], f), 0.02 - BASE, mix(points[k - 1][1], points[k][1], f))
    })
    glow.geometry.attributes.position.needsUpdate = glow.geometry.attributes.size.needsUpdate = true
  }

  // ---------- the robot ----------
  // At a hundred times life the robot is everywhere at once. What stays in the eye is a trail of light, as on a long exposure.
  const KEEP = 0.45, // seconds of the film
    LONGEST = 2600,
    trail = (() => {
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(LONGEST * 6), 3))
      g.setAttribute('age', new THREE.BufferAttribute(new Float32Array(LONGEST * 2), 1))
      g.setAttribute(
        'side',
        new THREE.BufferAttribute(
          Float32Array.from({ length: LONGEST * 2 }, (_, i) => (i % 2) * 2 - 1),
          1
        )
      )
      g.setIndex(Array.from({ length: LONGEST - 1 }, (_, i) => [0, 1, 2, 2, 1, 3].map((k) => k + 2 * i)).flat())
      const mesh = new THREE.Mesh(
        g,
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          uniforms: { uK: { value: 1 } },
          vertexShader:
            'attribute float age; attribute float side; varying float a; varying float s; void main() { a = age; s = side; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
          fragmentShader: `varying float a; varying float s; uniform float uK;
void main() {
  float young = 1.0 - a, core = exp(-s * s * 14.0), halo = pow(1.0 - abs(s), 2.0);
  gl_FragColor = vec4(mix(vec3(1.0, 0.205, 0.033), vec3(1.0, 0.62, 0.32), core * young * young), uK * young * young * (0.9 * core + 0.4 * halo));
  #include <colorspace_fragment>
}`
        })
      )
      mesh.frustumCulled = false
      mesh.renderOrder = 3
      scene.scene.add(mesh)
      return mesh
    })()
  function light(t) {
    const from = stepAt(t - KEEP),
      to = stepAt(t),
      stride = Math.max(1, Math.ceil((to - from) / (LONGEST - 2))),
      { position, age } = trail.geometry.attributes,
      list = []
    for (let s = from; s < to; s += stride) list.push(s)
    list.push(to)
    // When was the robot there? The clock runs evenly enough within a third of a second.
    const ages = Array.from({ length: 12 }, (_, k) => [stepAt(t - (KEEP * k) / 11), k / 11]),
      old = (s) => {
        const k = ages.findIndex(([q]) => q <= s)
        if (k < 1) return k < 0 ? 1 : 0
        const [[b, kb], [a, ka]] = [ages[k - 1], ages[k]]
        return b === a ? kb : mix(kb, ka, (b - s) / (b - a))
      },
      at = list.map(poseAt)
    at.forEach(({ x, y }, i) => {
      const a = at[Math.max(0, i - 1)],
        b = at[Math.min(at.length - 1, i + 1)],
        dx = b.x - a.x,
        dy = b.y - a.y,
        k = 0.11 / (Math.hypot(dx, dy) || 1),
        o = old(list[i])
      position.setXYZ(2 * i, x - dy * k, 0.03, y + dx * k)
      position.setXYZ(2 * i + 1, x + dy * k, 0.03, y - dx * k)
      age.setX(2 * i, o)
      age.setX(2 * i + 1, o)
    })
    position.needsUpdate = age.needsUpdate = true
    trail.geometry.setDrawRange(0, 6 * (at.length - 1))
    trail.material.uniforms.uK.value = soft(clamp((Math.log(pace(t) || 1) - Math.log(12)) / 1.6))
    trail.visible = t > begin && t < end + KEEP
  }

  let driven = -1
  function work(t) {
    const s = stepAt(t),
      here = poseAt(s),
      { robot, dock: base, fan, dots, halo } = scene
    if (s < driven) {
      scene.wipe()
      driven = -1
    }
    for (let i = Math.max(0, Math.ceil(driven)); i <= s; i++) scene.drive(...day.poses.slice(i * 3, i * 3 + 3))
    scene.drive(here.x, here.y, here.th)
    driven = s
    while (scene.trail.length) scene._paint()
    const calm = 1 - soft(clamp((Math.log(pace(t) || 1) - Math.log(14)) / 1.3)),
      awake = soft(part([begin - 0.15, begin + 0.25], t)) * (1 - soft(part([end - 0.1, end + 0.2], t)))
    scene.setScan(calm * awake > 0.01 ? newest(day.scans, s) : null)
    fan.material.uniforms.k.value = calm * awake * 1.8
    // The dock and the robot in it come last.
    const k = (t - MADE + AIR + 0.1) / AIR,
      size = k <= 0 ? 0.0001 : spring(clamp(k / 0.7)),
      h = k >= 1 ? 0 : 1.7 * (1 - clamp(k) ** 2)
    robot.position.set(here.x, h, here.y)
    robot.rotation.y = -here.th
    for (const o of [robot, base]) o.scale.setScalar(size)
    base.position.y = h
    robot.visible = base.visible = k > 0
    dots.visible &&= calm * awake > 0.5
    halo.visible = false
    light(t)
    return s
  }

  // ---------- the camera ----------
  const middle = scene.middle.clone(),
    fit = (polar, azimuth, w, h) => {
      const { target, d } = scene._whole(polar, azimuth, { w: width * w, h: height * h, tall: height })
      return { target, polar, azimuth, d }
    },
    above = { ...fit(0.0001, 0, 0.86, 0.86), right: 0, down: 0 },
    whole = { ...fit(0.86, 0.4, 0.94, 0.91), right: 62, down: -4 },
    // Follows the robot, but lazily.
    // Where the robot is, averaged over a while: at full speed it crosses the flat many times in a second, and a camera that ran after
    // it would shake. Three plain averages, one after the other, leave no corner in the way it moves.
    course = ['x', 'y'].map((axis) => {
      const long = Math.round(0.4 / TICK),
        wait = (s) => Array(3 * long).fill(s)
      let list = [...wait(0), ...clock, ...wait(total)].map((s) => poseAt(Math.min(steps, s / STEP))[axis])
      for (let k = 0; k < 3; k++) {
        const sum = [0]
        for (const v of list) sum.push(sum.at(-1) + v)
        list = list.map((_, i) => {
          const from = Math.max(0, i - long),
            to = Math.min(list.length, i + long + 1)
          return (sum[to] - sum[from]) / (to - from)
        })
      }
      return list
    }),
    lazy = (t) => {
      const more = course[0].length - clock.length, // the wait at both ends
        k = Math.max(0, Math.min(course[0].length - 1, (t - begin) / TICK + more / 2)),
        i = Math.min(course[0].length - 2, Math.floor(k)),
        [x, y] = course.map((list) => mix(list[i], list[i + 1], k - i))
      return new THREE.Vector3(x, 0.1, y)
    },
    KEYS = [
      { t: 0, ...above, d: above.d * 1.02, rest: true },
      { t: 1.35, ...above },
      { t: 2.75, ...whole, polar: 0.7, azimuth: 0.34, d: whole.d * 0.82, right: 0, down: 0 },
      { t: 4.1, target: 'robot', polar: 0.95, azimuth: 0.6, d: 8.8, right: 0, down: 10 },
      { t: 5.7, target: 'robot', polar: 0.9, azimuth: 0.54, d: 11, right: 20, down: 0 },
      { t: 8.8, ...whole, rest: true },
      { t: FOLD[0] - 0.1, ...whole, rest: true },
      { t: FOLD[1], ...above, d: above.d * 1.02, rest: true }
    ],
    // Smooth through all of them; at rest it stands still.
    along = (values, t) => {
      const i = Math.min(
          KEYS.length - 2,
          Math.max(
            0,
            KEYS.findLastIndex((k) => k.t <= t)
          )
        ),
        slope = (j) =>
          KEYS[j].rest || j === 0 || j === KEYS.length - 1
            ? 0
            : (values[j + 1] - values[j - 1]) / (KEYS[j + 1].t - KEYS[j - 1].t),
        long = KEYS[i + 1].t - KEYS[i].t,
        u = clamp((t - KEYS[i].t) / long)
      return (
        (2 * u ** 3 - 3 * u ** 2 + 1) * values[i] +
        (u ** 3 - 2 * u ** 2 + u) * long * slope(i) +
        (3 * u ** 2 - 2 * u ** 3) * values[i + 1] +
        (u ** 3 - u ** 2) * long * slope(i + 1)
      )
    }
  function aim(t) {
    const robot = lazy(t),
      num = (f) => along(KEYS.map(f), t),
      follow = clamp(num((k) => (k.target === 'robot' ? 1 : 0))),
      still = new THREE.Vector3(
        ...['x', 'y', 'z'].map((c) => num((k) => (k.target === 'robot' ? middle : k.target)[c]))
      )
    return {
      target: still.lerp(robot, follow),
      polar: num((k) => k.polar),
      azimuth: num((k) => k.azimuth),
      d: Math.exp(num((k) => Math.log(k.d))),
      right: num((k) => k.right),
      down: num((k) => k.down)
    }
  }

  // ---------- one frame ----------
  const sheet = new OffscreenCanvas(width, height),
    x = sheet.getContext('2d'),
    map = new RobotMap(),
    mapped = document.createElement('canvas'),
    MAP = { x: 28, w: 284, h: 206, pad: 14 }
  Object.assign(mapped.style, { width: MAP.w + 'px', height: MAP.h + 'px' })
  document.body.append(mapped)
  map.reset(day.grid)

  function corner(t, s) {
    const show = soft(part([begin - 0.1, begin + 0.4], t)) * (1 - soft(part([FOLD[0] - 0.05, FOLD[0] + 0.35], t)))
    if (!show) return
    const scan = newest(day.scans, s),
      known = newest(day.maps, s),
      calm = pace(t) < 40 && t < end
    map.cells = known.cells
    map.scan = calm ? scan : null
    map.pose = poseAt(s)
    map.draw(mapped, flat.bounds, { left: MAP.pad, right: MAP.pad, top: MAP.pad, bottom: MAP.pad })
    const y = height - MAP.h - MAP.x + (1 - show) * 14
    x.globalAlpha = show
    x.fillStyle = '#0a271f'
    x.beginPath()
    x.roundRect(MAP.x, y, MAP.w, MAP.h, 6)
    x.fill()
    x.drawImage(mapped, MAP.x, y, MAP.w, MAP.h)
    x.globalAlpha = 1
  }

  window.film = {
    length: FOLD[1],
    async frame(t, rounds = 56) {
      // The end is the beginning backwards, and quicker.
      const back = part(FOLD, t),
        q = t < FOLD[0] ? t : mix(MADE, 0, back)
      rise(q, t, rounds)
      draw(q)
      film.uDawn.value.set(front(q), soft(part([DAWN[0] - 0.05, DAWN[0] + 0.3], q)))
      film.uShine.value.z = mix(0, 9.5, part([SHINE[0], SHINE[1] - 0.2], t))
      film.uGloss.value = t < SHINE[0] ? 0 : 1 - soft(part([FOLD[0], FOLD[0] + 0.3], t))
      film.uShine.value.w = soft(part([SHINE[0], SHINE[0] + 0.2], t)) * (1 - soft(part([SHINE[1] - 0.4, SHINE[1]], t)))
      const s = work(t < FOLD[0] ? t : end + 1)
      if (t >= FOLD[0]) {
        const k = clamp((MADE - q) / 0.35),
          size = Math.max(0.0001, 1 - soft(k))
        for (const o of [scene.robot, scene.dock]) {
          o.scale.setScalar(size)
          o.position.y = 1.2 * k * k
          o.visible = k < 1
        }
      }
      scene.look(aim(t))
      if (film.uGloss.value) mirror()
      scene.gl.setClearColor(0x1d5746)
      scene.lid.visible = scene.route.visible = scene.flag.visible = false
      scene.gl.render(scene.scene, scene.camera)
      x.imageSmoothingQuality = 'high'
      x.drawImage(canvas, 0, 0, width, height)
      corner(t, s)
      const blob = await sheet.convertToBlob({ type: 'image/png' }),
        bytes = new Uint8Array(await blob.arrayBuffer())
      let text = ''
      for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768))
      return btoa(text)
    }
  }
}

/** The pictures below the film, all in the same light. Runs in the browser too, and leaves `stills` behind: { name: (lang) => a Promise }. */
async function album() {
  const THREE = await import('three'),
    load = async (...files) => Object.assign({}, ...(await Promise.all(files.map((f) => import('/src/' + f))))),
    { drawn, measure, SENSES, GridWorld, Front } = await load('flats.js', 'world.js', 'front/front3d.js'),
    { make } = await load('front/dom.js'),
    shot = document.body.appendChild(make('main', { id: 'shot' })),
    seed = 7

  /** Clears the table for a picture this high. */
  function table(high, ...parts) {
    shot.style.height = high + 'px'
    shot.replaceChildren(...parts)
  }
  /** Puts a flat on it. The camera stands where the film ends, unless told otherwise. */
  async function model(made, high, { Kind = Front, frame = {} } = {}) {
    const canvas = make('canvas'),
      box = make('div', { className: 'model' }, canvas),
      world = new GridWorld(made.data, made.dock, made.spec),
      { buildFlat } = await load('view/flat.js')
    table(high, box)
    const scene = new Kind(canvas, box, () => ({ left: 0, right: 0, top: 0, bottom: 0, ...frame }))
    scene.dpr = scene.sharp = 2 // drawn larger, for smooth edges
    scene.gl.setPixelRatio(2)
    await scene.load(world, buildFlat(made.flat))
    scene.placeDock(made.dock)
    scene.light.finish()
    scene.setBlocked(new Uint8Array(world.nx * world.ny), world)
    return { scene, world, box }
  }
  /** Takes the picture: the large one becomes one of the right size, and the graphics card is free for the next. */
  function photo(scene, box, look) {
    scene.controls.enableDamping = false
    if (look) scene._place({ ...scene._now(), ...look })
    scene.grabbed = true
    for (let i = 0; i < 40; i++) scene.draw(0, 0) // the labels need a while to find their places
    const { clientWidth: w, clientHeight: h } = box,
      flat = make('canvas', { width: w, height: h }),
      x = flat.getContext('2d')
    x.imageSmoothingQuality = 'high'
    x.drawImage(scene.canvas, 0, 0, w, h)
    scene.canvas.replaceWith(flat)
    scene.unload()
    scene.gl.dispose()
    scene.gl.forceContextLoss()
  }
  /** The whole life of a robot, painted onto the floor. */
  async function clean(world, scene, until = Infinity) {
    const { Robot, truthOf, Judge } = await load('robot.js', 'vacuum.js', 'judge.js'),
      robot = new Robot(world, { seed, ...SENSES.own }),
      judge = new Judge(robot)
    while (robot.phase !== 'done' && robot.time < until) {
      const { x, y, th } = truthOf(robot)
      scene?.drive(x, y, th)
      robot.step()
      judge.look()
      if (scene && scene.trail.length > 300) scene._paint()
    }
    while (scene?.trail.length) scene._paint()
    return { robot, judge }
  }

  window.stills = {
    /** Four ways to clean, ten minutes after the start. */
    async arena(lang) {
      const { Race, Paper, Picture, TEXT } = await load('arena/race.js', 'arena/picture.js', 'arena/text.js'),
        made = measure({ id: 'two-bedroom', plan: await drawn('two-bedroom') }),
        paper = new Paper(made.flat, made.dock, made.spec),
        MINUTES = 10,
        DRIVERS = { bounce: '#c96bab', spiral: '#4f93ff', greedy: '#2bccb4', flatbot: '#ff7d33' },
        t = TEXT[lang],
        race = new Race(4, { onError: console.error })
      race.start({ world: made.data, dock: made.dock, spec: made.spec }, Object.keys(DRIVERS), SENSES.perfect, seed)
      race.speed = 1000
      const there = () => race.entries.size && [...race.entries.values()].every((e) => e.reach >= MINUTES * 60)
      while (!there()) {
        race.tick(0.02)
        await new Promise((r) => setTimeout(r, 20))
      }
      const cards = Object.entries(DRIVERS).map(([id, color]) => {
        const canvas = make('canvas'),
          key = make('i', { className: 'key' }),
          at = race.entries.get(id).at(MINUTES * 60)
        key.style.background = color
        return {
          id,
          color,
          canvas,
          box: make(
            'article',
            {},
            make('p', {}, key, make('h2', {}, t[id]), make('b', {}, `${Math.floor(at.progress * 100)}%`)),
            canvas
          )
        }
      })
      table(1010, make('div', { className: 'race' }, ...cards.map((c) => c.box)))
      for (const { id, color, canvas } of cards) {
        const p = new Picture(canvas, color, false)
        p.put(paper)
        p._sparks = () => {} // no bumps frozen in mid-air
        p.draw(race.entries.get(id), MINUTES * 60, 36, 0)
      }
      race.crew.forEach((w) => w.terminate())
      return cards.map((c) => c.box.querySelector('b').textContent).join(', ')
    },

    /** Why some floor is still dirty, in colours. The page answers that, list and all. */
    async why() {
      const { causes, TEXT } = await load('front/causes.js', 'text.js'),
        made = measure({ id: 'family', plan: await drawn('family') }),
        { scene, world, box } = await model(made, 800, { frame: { left: 40, right: 40, top: 24, bottom: 76 } }),
        { robot, judge } = await clean(world, scene),
        why = judge.real.causes(),
        list = make('ul', { id: 'causeList' }),
        study = make('a', { id: 'study', hidden: true })
      box.append(make('div', { id: 'causes', className: 'panel' }, make('h2', { id: 'ask' }, TEXT.en.ask), list, study))
      const ui = { t: TEXT.en, number: (v, digits) => v.toFixed(digits) }
      causes({ ui, onAsk: (picture) => scene.explain(picture) }).show(why)
      scene.drive(robot.x, robot.y, robot.th)
      scene.dust.uAsk.value = 1
      scene.setScan(null)
      photo(scene, box, scene._whole(0.86, 0.4))
      return list.textContent
    },

    /** One piece of furniture to move, how far, and what for. */
    async advice(lang) {
      const { fit, shown, consult, phrase, mover, moved, outlineOf } = await load(
          'fit.js',
          'advice.js',
          'advice.text.js',
          'front/slide.js',
          'moves.js'
        ),
        made = measure({ id: 'family', plan: await drawn('family') }),
        { flat, spec, dock } = made,
        { scene, world, box } = await model(made, 720),
        { robot } = await clean(world, null, 0),
        verdict = fit(world, robot.home, flat),
        [place] = verdict.blocked,
        advice = consult({ ...made.plan, dock: { at: dock.at, heading: dock.heading } }, spec)(place),
        { text, gain, bound } = phrase(advice, {
          type: flat.furniture[advice.piece].type,
          lang,
          number: (v, digits) =>
            v.toLocaleString(lang, { minimumFractionDigits: digits, maximumFractionDigits: digits }),
          quarter: 0
        })
      scene.drive(robot.home.x, robot.home.y, robot.home.th)
      scene.setBlocked(verdict.mask, world)
      scene.dust.uHatch.value = 1
      await document.fonts.load('600 15px Barlow')
      scene.mark([{ at: place.at, text: `${shown(place.gap)} cm` }])
      mover({ scene, solid: true }).ghost(flat, advice)
      // An arrow beside it says which way; the ghost shows how far.
      const f = flat.furniture[advice.piece],
        poly = outlineOf(f),
        l = Math.hypot(advice.dx, advice.dy),
        [ux, uy] = [advice.dx / l, advice.dy / l],
        aside = Math.min(...moved(poly, 0, 0).map(([x, y]) => (x - f.at[0]) * -uy + (y - f.at[1]) * ux)) - 0.26,
        point = (a, b) => new THREE.Vector2(f.at[0] + ux * a - uy * (aside + b), f.at[1] + uy * a + ux * (aside + b)),
        arrow = new THREE.Mesh(
          new THREE.ShapeGeometry(
            new THREE.Shape([
              point(-0.6, -0.055),
              point(0.05, -0.055),
              point(0.05, -0.16),
              point(0.35, 0),
              point(0.05, 0.16),
              point(0.05, 0.055),
              point(-0.6, 0.055)
            ])
          ).rotateX(Math.PI / 2),
          new THREE.MeshBasicMaterial({ color: 0xff7d33, side: THREE.DoubleSide, depthTest: false, transparent: true })
        )
      arrow.position.y = 0.035
      arrow.renderOrder = 9
      scene.scene.add(arrow)
      scene.setScan(null)
      photo(scene, box, {
        target: new THREE.Vector3(place.at[0] - 0.9, 0.2, place.at[1] + 0.85),
        polar: 0.86,
        azimuth: 0.42,
        d: 9
      })
      box.append(
        make(
          'div',
          { className: 'panel advice' },
          make('p', {}, make('span', {}, text), make('b', {}, gain)),
          make('small', {}, bound)
        )
      )
      return text
    },

    /** The walking robot in the middle of a job. */
    async humanoid(lang) {
      const { Stage, Home, homeFrom, Humanoid, understand } = await load(
          'humanoid/stage.js',
          'humanoid/home.js',
          'plan/home.js',
          'humanoid/humanoid.js',
          'humanoid/speech.js'
        ),
        said = lang === 'pl' ? 'nakryj do stołu' : 'set the table',
        made = measure({ id: 'two-bedroom', plan: await drawn('two-bedroom') }),
        home = new Home(...homeFrom(made.flat)),
        bot = new Humanoid(home, { seed: 3 }),
        { scene, box } = await model(made, 720, { Kind: Stage })
      scene.placeHome(home)
      // One thing is on the table already, and the next is on its way there.
      const full = () => bot.hands.filter((h) => h.item).length
      let put = 0,
        steps = 0
      bot.command(understand(said, home))
      while (!(put === 1 && full() === 1 && bot.doing?.do === 'place' && !bot.path.length) && steps++ < 60 * 600) {
        const before = full()
        bot.step()
        if (full() < before) put++
      }
      for (let i = 0; i < 45; i++, steps++) bot.step()
      scene.show(bot)
      photo(scene, box, {
        target: new THREE.Vector3(bot.x - 0.5, 0.65, bot.y - 0.1),
        polar: 1.02,
        azimuth: 0.42,
        d: 6.6
      })
      box.append(make('div', { className: 'panel' }, make('h2', {}, lang === 'pl' ? `„${said}”` : `“${said}”`)))
      return `${said}, ${Math.round(steps / 60)} s, at ${bot.x.toFixed(1)}, ${bot.y.toFixed(1)}, in hand ${full()}`
    },

    /** The card that chats and social pages show, 1280 x 640. */
    async social() {
      const made = measure({ id: 'two-bedroom', plan: await drawn('two-bedroom') }),
        { scene, world, box } = await model(made, 640, { frame: { left: 512, right: 36, top: 40, bottom: 48 } }),
        { robot } = await clean(world, scene, 915)
      scene.drive(robot.x, robot.y, robot.th)
      scene.setScan(robot.view())
      photo(scene, box, scene._whole(0.84, 0.42))
      box.append(
        make(
          'div',
          { className: 'words' },
          make('p', {}, make('img', { src: 'icon.svg' }), 'flatbot'),
          make(
            'h1',
            {},
            'Draw your flat.',
            make('br'),
            'Watch a robot',
            make('br'),
            'vacuum figure',
            make('br'),
            'it out.'
          )
        )
      )
    }
  }
}

// ---------- out here ----------
const STYLE = `
  * { box-sizing: border-box; margin: 0; }
  #shot { position: relative; width: ${SIZE.width}px; overflow: hidden; background: var(--mat); color: var(--ink); font: 500 24px/1.35 Barlow, sans-serif; }
  #shot h1, #shot h2 { font: 600 28px/1.2 'Barlow Semi Condensed', sans-serif; }
  .model, .model canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
  .panel { position: absolute; left: 28px; bottom: 28px; padding: 20px 26px 22px; border-radius: 6px; background: var(--well); }
  .panel ul { display: grid; gap: 7px; margin: 14px 0 0; padding: 0; list-style: none; }
  .panel li, .panel p { display: flex; align-items: center; gap: 14px; }
  .panel b { margin-left: auto; padding-left: 26px; font-weight: 600; }
  .panel small { font-size: 21px; color: var(--soft); }
  .panel.advice b { color: var(--laser); }
  .key, .panel i { flex: none; width: 20px; height: 20px; border-radius: 4px; }
  .race { position: absolute; inset: 28px; display: grid; grid-template: 1fr 1fr / 1fr 1fr; gap: 30px 32px; }
  .race article { display: flex; flex-direction: column; min-width: 0; min-height: 0; }
  .race p { display: flex; align-items: center; gap: 12px; margin-bottom: 10px; font-size: 28px; }
  .race .key { border-radius: 50%; }
  .race b { margin-left: auto; font-weight: 600; }
  .race canvas { flex: 1; width: 100%; min-height: 0; }
  .words { position: absolute; left: 56px; top: 0; bottom: 0; display: flex; flex-direction: column; justify-content: center; }
  .words p { display: flex; align-items: center; gap: 16px; margin-bottom: 26px; font: 600 48px/1 'Barlow Semi Condensed', sans-serif; }
  .words img { width: 76px; margin: 0 -6px 0 -14px; }
  #shot .words h1 { font-size: 70px; line-height: 1.04; letter-spacing: -0.01em; }
  #try { display: inline-block; padding: 0 44px; border-radius: 12px; background: var(--laser); color: var(--well); font: 600 40px/88px 'Barlow Semi Condensed', sans-serif; }`
// The colours and the fonts are the ones of the pages, and so is the way to three.js.
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8'),
  html = `<!doctype html><style>
${read('style.css').match(/(@font-face \{[^}]*\}\s*|:root \{[^}]*\}\s*)+/)[0]}
${STYLE}</style>
${read('index.html').match(/<script type="importmap">[\s\S]*?<\/script>/)[0]}<body>`

/** A browser with an empty page that has everything from src/ at hand. */
async function browse(sharp) {
  const server = spawn(process.execPath, [path.join(root, 'serve.mjs')], { env: { ...process.env, PORT: port } })
  await new Promise((ready, failed) => {
    server.stdout.once('data', ready)
    server.once('exit', () => failed(new Error(`Nothing can be served at port ${port}.`)))
  })
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }),
    page = await browser.newPage({ viewport: SIZE, deviceScaleFactor: sharp, locale: 'en-GB' })
  page.on('pageerror', (e) => console.error(e.message))
  await page.route('**/film', (route) => route.fulfill({ contentType: 'text/html', body: html }))
  await page.goto(`http://localhost:${port}/film`)
  return {
    page,
    async close() {
      await browser.close()
      server.kill()
    }
  }
}
const kB = (file) => `${path.relative(root, file)}: ${Math.round(fs.statSync(file).size / 1000)} kB`
function ffmpeg(...args) {
  const { status, stderr } = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args.map(String)])
  if (status) throw new Error(`ffmpeg: ${stderr}`)
}

async function shoot() {
  const keep = option('--frames'),
    sheet = option('--sheet'),
    folder = keep || fs.mkdtempSync(path.join(os.tmpdir(), 'flatbot-')),
    name = (i) => path.join(folder, `${String(i).padStart(4, '0')}.png`),
    video = option('--mp4'),
    every = video ? 1 : WEBP.step,
    rounds = +option('--rounds', 8) // of daylight, while everything moves
  fs.mkdirSync(folder, { recursive: true })
  const { page, close } = await browse(2)
  try {
    await page.evaluate(studio, SIZE)
    const length = await page.evaluate(() => window.film.length),
      frame = async (t) =>
        Buffer.from(await page.evaluate(([t, rounds]) => window.film.frame(t, rounds), [t, rounds]), 'base64')
    if (sheet) {
      const from = +option('--from', 0),
        to = +option('--to', length),
        n = +option('--count', 24)
      for (let i = 0; i < n; i++) fs.writeFileSync(name(i), await frame(from + ((to - from) * i) / n))
      ffmpeg('-i', name('%04d'), '-vf', `scale=480:-1,tile=4x${Math.ceil(n / 4)}`, '-frames:v', 1, sheet)
    } else {
      for (let i = 0; i < Math.round(length * FPS); i += every) {
        if (i % FPS === 0) console.log(`${i / FPS} of ${length} s`)
        if (fs.existsSync(name(i))) continue
        fs.writeFileSync(name(i) + '.part', await frame(i / FPS))
        fs.renameSync(name(i) + '.part', name(i)) // a frame is there or it is not, also when somebody stops this
      }
      if (video) mp4(folder, video)
      webp(Array.from({ length: Math.round((length * FPS) / WEBP.step) }, (_, i) => path.resolve(name(i * WEBP.step))))
      squeeze(fs.readFileSync(name(Math.round(POSTER * FPS))), path.join(media, 'flatbot.png'))
    }
  } finally {
    await close()
    if (!keep) fs.rmSync(folder, { recursive: true })
  }
}

const frames = (folder) => ['-framerate', FPS, '-pattern_type', 'glob', '-i', path.join(folder, '*.png')]
/** The film for all other places, as good as fits. */
function mp4(folder, to) {
  const tv = ['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-pix_fmt', 'yuv420p']
  let crf = 19
  do {
    const how = ['-c:v', 'libx264', '-preset', 'slow', '-crf', crf++, '-movflags', '+faststart']
    ffmpeg(...frames(folder), '-vf', 'scale=out_color_matrix=bt709:out_range=tv', ...tv, ...how, to)
  } while (fs.statSync(to).size > LIMIT.mp4)
  console.log(kB(to))
}
/**
 * The film for the README. An encoder for moving WebP saves by leaving out what has hardly changed, and pale walls get blocks from
 * that. So every frame is a whole picture here, and they are only put one behind the other. It begins with the finished flat: some
 * see only the first frame, and the film itself begins with an empty mat.
 */
function webp(names) {
  const to = path.join(media, 'flatbot.webp'),
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'flatbot-')), // only the frames it needs, whatever else lies beside them
    parts = fs.mkdtempSync(path.join(os.tmpdir(), 'flatbot-')),
    look = `scale=${WEBP.width}:-2:flags=lanczos`,
    pack = (quality) => {
      const how = ['-fps_mode', 'passthrough', '-c:v', 'libwebp', '-compression_level', 6, '-preset', 'picture']
      ffmpeg(...frames(folder), '-vf', look, ...how, '-quality', quality, path.join(parts, '%04d.webp'))
      const list = fs.readdirSync(parts).sort(),
        first = Math.round((POSTER * FPS) / WEBP.step)
      return strip(
        [...list.slice(first), ...list.slice(0, first)].map((file) => fs.readFileSync(path.join(parts, file))),
        (1000 * WEBP.step) / FPS,
        STAY
      )
    }
  names.forEach((name, i) => fs.symlinkSync(name, path.join(folder, `${String(i).padStart(4, '0')}.png`)))
  let good = 25,
    bad = 65 // between them lies the best that fits
  while (bad - good > 1) {
    const quality = (good + bad) >> 1
    if (pack(quality).length > LIMIT.webp) bad = quality
    else good = quality
  }
  fs.writeFileSync(to, pack(good))
  for (const f of [folder, parts]) fs.rmSync(f, { recursive: true })
  console.log(kB(to), `at quality ${good}`)
}
/** Puts WebP pictures of one size into one file that shows them in turn, for ever. Each stays for `ms`, the first for `more` on top. */
function strip(pictures, ms, more) {
  const number = (v, bytes) => {
      const b = Buffer.alloc(bytes)
      b.writeUIntLE(v, 0, bytes)
      return b
    },
    chunk = (id, ...data) => {
      const body = Buffer.concat(data)
      return Buffer.concat([Buffer.from(id), number(body.length, 4), body, Buffer.alloc(body.length % 2)])
    },
    // The picture itself, without its file around it. A key frame begins with six bytes, and then come its width and height.
    bare = (file) => {
      let at = 12
      while (file.toString('latin1', at, at + 4) !== 'VP8 ')
        at += 8 + file.readUInt32LE(at + 4) + (file.readUInt32LE(at + 4) % 2)
      return file.subarray(at, at + 8 + file.readUInt32LE(at + 4) + (file.readUInt32LE(at + 4) % 2))
    },
    shown = []
  for (const data of pictures.map(bare)) {
    const last = shown.at(-1)
    if (last?.data.equals(data)) last.ms += ms
    else shown.push({ data, ms })
  }
  shown[0].ms += more
  const [{ data }] = shown,
    size = [data.readUInt16LE(14) & 0x3fff, data.readUInt16LE(16) & 0x3fff].map((v) => number(v - 1, 3)),
    corner = number(0, 6)
  return chunk(
    'RIFF',
    Buffer.from('WEBP'),
    chunk('VP8X', number(2, 4), ...size),
    chunk('ANIM', number(0, 4), number(0, 2)),
    ...shown.map((f) => chunk('ANMF', corner, ...size, number(Math.round(f.ms), 3), number(2, 1), f.data))
  )
}

async function stills(only) {
  const { page, close } = await browse(1),
    wanted = (name) => only === 'all' || only.split(',').includes(name)
  try {
    await page.evaluate(album)
    const all = await page.evaluate(() => Object.keys(window.stills))
    for (const name of [...all, ...POLISH.map((name) => `${name}.pl`)]) {
      if (!wanted(name)) continue
      const said = await page.evaluate(([still, lang = 'en']) => window.stills[still](lang), name.split('.'))
      console.log(name, said)
      await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode())]))
      const to = name === 'social' ? path.join(root, 'docs/social.png') : path.join(media, `${name}.png`)
      squeeze(await page.locator('#shot').screenshot(), to)
    }
    if (wanted('try')) await buttons(page)
    if (wanted('editor')) await editor(page, 'editor.png', 'en', 'Do it', 'Bookshelf')
    if (wanted('editor.pl')) await editor(page, 'editor.pl.png', 'pl', 'Przesuń', 'Regał')
  } finally {
    await close()
  }
}
/** The way from the README into the demo: a button like those on the pages, twice as large as it is shown. */
async function buttons(page) {
  for (const [file, words] of [
    ['try.png', 'Try it in your browser'],
    ['try.pl.png', 'Wypróbuj w przeglądarce']
  ]) {
    await page.evaluate(async (words) => {
      const button = Object.assign(document.createElement('b'), { id: 'try', textContent: words })
      document.body.replaceChildren(button)
      await document.fonts.load("600 40px 'Barlow Semi Condensed'", words)
    }, words)
    fs.writeFileSync(path.join(media, file), await page.locator('#try').screenshot({ omitBackground: true }))
  }
}
/** The editor is a page of its own, and the picture is that page: the flat of the picture `advice`, with the same bookshelf in hand. */
async function editor(page, file, lang, move, shelf) {
  await page.setViewportSize({ width: SIZE.width, height: 900 })
  await page.goto(`http://localhost:${port}/draw.html?lang=${lang}&flat=family`)
  const thought = () => page.getByRole('button', { name: move, exact: true }).nth(1).waitFor() // it knows what to move in both places
  await thought()
  const { x, y, width, height } = await page.locator(`#board [aria-label^="${shelf}"]`).last().boundingBox()
  await page.mouse.click(x + width / 2, y + height * 0.7) // the label with the width of the gap covers its upper end
  await page.mouse.move(0, 0)
  await page.waitForTimeout(1500)
  await thought()
  squeeze(await page.screenshot(), path.join(media, file))
}
/** As many colours as fit into the size that a README should ask for. */
function squeeze(png, to) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'flatbot-')),
    from = path.join(folder, 'whole.png')
  fs.writeFileSync(from, png)
  for (let colours = 256; colours >= 128; colours -= 16) {
    const few = `[0]split[a][b];[a]palettegen=max_colors=${colours}:stats_mode=full[p];[b][p]paletteuse=dither=none`
    ffmpeg('-i', from, '-filter_complex', few, '-compression_level', 9, '-pred', 'none', to)
    if (fs.statSync(to).size <= LIMIT.still) break
  }
  fs.rmSync(folder, { recursive: true })
  console.log(kB(to))
}

fs.mkdirSync(media, { recursive: true })
if (process.argv.includes('--stills')) await stills(option('--stills', 'all'))
else await shoot()
