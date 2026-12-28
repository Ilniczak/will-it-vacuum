// The same flat, but with a walking robot: its body, the things it handles, what it sees, and light that casts its shadow.
// The flat has its daylight baked in; what moves is lit here, from the same side.
import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { Front } from '../front/front3d.js'
import { SUN } from '../view/daylight.js'
import { LOW } from '../view/scene.js'
import { add, turn } from './body.js'
import { basket, figure, LIGHT, props } from './figure.js'
import { FOV, JET, SIGHT } from './humanoid.js'
import { ITEMS } from './items.js'

const RAYS = 72,
  DROPS = 34,
  ON_FLOOR = 0.0135, // just above rugs
  BIGGEST = 2.4, // a mug seen from across the flat is drawn this many times larger
  BEHIND = 1.9, // from here on, in radians off its face, the robot's body hides its hands
  ASIDE = [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.2, -1.2] // how far the camera may go round to see them

const still = matchMedia('(prefers-reduced-motion: reduce)'),
  turned = (a) => Math.atan2(Math.sin(a), Math.cos(a))

export class Stage extends Front {
  constructor(canvas, box, inset) {
    super(canvas, box, inset)
    this.near = 7.4
    this.tilt = 0.92
    this.chest = 0.75 // where the camera looks when it follows
    this.hands = true // through its own eyes the robot sees its hands
    const gl = this.gl,
      env = new THREE.PMREMGenerator(gl)
    this.scene.environment = env.fromScene(new RoomEnvironment(), 0.04).texture
    this.scene.environmentIntensity = 0.5
    env.dispose()
    // One steep lamp follows the robot, so its shadow stays sharp on a small map.
    this.scene.children.filter((o) => o.isLight).forEach((o) => this.scene.remove(o))
    const sun = (this.sun = new THREE.DirectionalLight(0xfff0dc, 2.1))
    sun.castShadow = true
    Object.assign(sun.shadow.camera, { left: -1.3, right: 1.3, top: 1.3, bottom: -1.3, near: 0.5, far: 8 })
    sun.shadow.mapSize.set(1024, 1024)
    sun.shadow.radius = 5
    sun.shadow.normalBias = 0.012
    this.scene.add(sun, sun.target)
    gl.shadowMap.enabled = true
    gl.shadowMap.type = THREE.PCFShadowMap
  }

  // Nothing to clean here: the whole floor shows in full colour.
  _dust({ x0, y0, nx, ny, cell }) {
    const t = new THREE.DataTexture(new Uint8Array([255, 90, 0, 255]), 1, 1)
    t.needsUpdate = true
    const g = new THREE.Vector4(x0, y0, nx * cell, ny * cell)
    this.dust = {
      uTrail: { value: t },
      uBlocked: { value: null },
      uGrid: { value: g },
      uFine: { value: g },
      uHatch: { value: 0 },
      uWhy: { value: null },
      uAsk: { value: 0 }
    }
  }

  _robot() {
    this.figure = figure()
    this.robot = this.figure.root
    this.scene.add(this.robot)
    this.things = props()
    const c = document.createElement('canvas')
    c.width = c.height = 64
    const x = c.getContext('2d'),
      gr = x.createRadialGradient(32, 32, 4, 32, 32, 32)
    gr.addColorStop(0, 'rgba(0,0,0,.62)')
    gr.addColorStop(0.45, 'rgba(0,0,0,.3)')
    gr.addColorStop(1, 'rgba(0,0,0,0)')
    x.fillStyle = gr
    x.fillRect(0, 0, 64, 64)
    const soft = new THREE.CanvasTexture(c),
      blob = (w, d = w) => {
        const m = new THREE.Mesh(
          new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2),
          new THREE.MeshBasicMaterial({ map: soft, transparent: true, depthWrite: false })
        )
        m.renderOrder = 1
        this.scene.add(m)
        return m
      }
    this.blobs = {}
    this.marks = {}
    for (const [k, o] of Object.entries(this.things)) {
      o.matrixAutoUpdate = false
      this.scene.add(o)
      const w = { can: 0.24, book: 0.26, cloth: 0.24, ball: 0.15 }[k] || 0.17
      this.blobs[k] = blob(k === 'remote' ? 0.09 : w, k === 'remote' ? 0.22 : w)
      this.blobs[k].visible = false
      const m = (this.marks[k] = new THREE.Mesh(
        new THREE.RingGeometry(0.112, 0.124, 48).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: LIGHT, transparent: true, depthWrite: false })
      ))
      m.renderOrder = 4
      m.visible = false
      this.scene.add(m) // "I think it is here"
    }
    this.soles = [blob(0.34, 0.17), blob(0.34, 0.17)]
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(4, 4).rotateX(-Math.PI / 2),
      new THREE.ShadowMaterial({ opacity: 0.3 })
    )
    floor.receiveShadow = true
    floor.position.y = 0.0125
    floor.renderOrder = 1
    this.shade = floor
    this.scene.add(floor)
    this.crumbs = new THREE.InstancedMesh(
      new THREE.DodecahedronGeometry(0.0055, 0),
      new THREE.MeshStandardMaterial({ color: 0x8a5a2c, roughness: 0.9 }),
      60
    )
    this.crumbs.frustumCulled = false
    this.scene.add(this.crumbs)
    this.drops = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.0062, 10, 8),
      new THREE.MeshPhysicalMaterial({ color: 0xbfe3ee, roughness: 0.05, transparent: true, opacity: 0.85 }),
      DROPS
    )
    this.drops.frustumCulled = false
    this.drops.visible = false
    this.scene.add(this.drops)
  }

  placeHome(home) {
    this.home = home
    this.sizes = {} // how large each thing is drawn now
    for (const k of Object.keys(this.things))
      if (!home.items.includes(k)) {
        for (const o of [this.things[k], this.blobs[k], this.marks[k]]) this.scene.remove(o)
        delete this.things[k]
      }
    const b = home.slots['basket:0']
    if (!b) return
    const g = basket(),
      s = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62).rotateX(-Math.PI / 2), this.blobs.mug.material)
    g.position.set(b.x, 0, b.y)
    s.position.set(b.x, ON_FLOOR, b.y)
    s.renderOrder = 1
    this.scene.add(g, s)
  }

  // From far away the things are drawn larger, or nobody would see them; near the hands and near the eye they have their true size.
  _size(k, pos, held, dt) {
    const near = Math.min(...this.bot.pose.palms.map((p) => Math.hypot(...p.pos.map((v, i) => v - pos[i])))),
      far = this.view === 'eye' ? 0 : this.camera.position.distanceTo(new THREE.Vector3(...pos)) / 9,
      want = held || near < 0.45 ? 1 : Math.min(BIGGEST, Math.max(1, far)),
      now = this.sizes[k] ?? want
    return (this.sizes[k] = now + (want - now) * (held ? 1 : 1 - Math.exp(-dt * 7)))
  }

  _laser() {
    super._laser()
    this.scene.remove(this.dots)
    this.dots = null
    const N = RAYS,
      g = new THREE.BufferGeometry(),
      idx = []
    for (let k = 0; k < N; k++) idx.push(0, 1 + k, 2 + k)
    g.setIndex(idx)
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((N + 2) * 3), 3))
    g.setAttribute('away', new THREE.BufferAttribute(new Float32Array(N + 2), 1))
    this.fan.geometry.dispose()
    this.fan.geometry = g
  }

  /** Take over everything from the simulation. */
  show(bot) {
    this.bot = bot
    this.pose.x = bot.x
    this.pose.y = bot.y
    this.pose.th = bot.th
    this.setRoute(bot.path.flat())
  }

  _actors(dt, now) {
    const b = this.bot,
      H = this.home,
      { eye, look, links } = b.pose
    this.figure.set(
      links,
      b.hands.map((h) => h.fist)
    )
    const m = new THREE.Matrix4(),
      v = (a) => new THREE.Vector3(...a),
      surface = (k) => H.slots[b.where[k]]
    for (const [k, o] of Object.entries(this.things)) {
      const p = b.poses[k],
        s = surface(k),
        B = this.blobs[k],
        size = this._size(k, p.pos, !s, dt)
      o.matrix.copy(m.makeBasis(...p.axes.map((a) => v(a).multiplyScalar(size))).setPosition(...p.pos))
      o.matrixWorldNeedsUpdate = true
      // The lamp's shadow falls on floors only, so what lies on a table has a soft spot under it instead.
      if (B.visible !== !!s) for (const part of o.children) part.castShadow = !s
      B.visible = !!s
      if (s) {
        B.position.set(p.pos[0], Math.max(s.h, 0.012) + 0.0015, p.pos[2])
        B.scale.setScalar(size)
        B.rotation.y = Math.atan2(-p.axes[0][2], p.axes[0][0])
      }
      const q = H.slots[b.belief[k]],
        M = this.marks[k]
      M.visible = !!q && this.view !== 'eye'
      if (q) {
        const near = 1 + Math.max(0, 1 - (now - (this.seen?.[k] ?? -9e9)) / 500) * 0.9
        M.position.set(q.x, Math.max(q.h, 0.012) + 0.006 + (q.place.id === 'basket' ? 0.13 : 0), q.y)
        M.scale.setScalar(near * (q.place.id === 'basket' ? 1.75 : 1) * (b.belief[k] === b.where[k] ? size : 1.2))
        if (this.last?.[k] !== q.id) (this.seen ??= {})[k] = now
      }
      ;(this.last ??= {})[k] = b.belief[k]
    }
    b.feet.forEach((f, i) => {
      const o = this.soles[i],
        l = links['foot' + i].pos
      o.position.set(l[0] + Math.cos(f.th) * 0.045, ON_FLOOR + 0.001, l[2] + Math.sin(f.th) * 0.045)
      o.rotation.y = -f.th
      o.material.opacity = Math.max(0, 1 - f.h * 9)
    })
    this.shade.position.set(b.x, ON_FLOOR - 0.001, b.y)
    this.sun.target.position.set(b.x, 0.7, b.y)
    this.sun.position.copy(this.sun.target.position).addScaledVector(SUN, 5)
    // What it can see right now, laid out on the floor.
    const F = this.fan.geometry.attributes.position,
      A = this.fan.geometry.attributes.away
    F.setXYZ(0, eye[0], 0.022, eye[2])
    A.setX(0, 0)
    this.sight = [[eye[0], eye[2]]]
    for (let k = 0; k <= RAYS; k++) {
      const t = look - FOV + (k / RAYS) * 2 * FOV,
        d = H.view(eye[0], eye[2], t, SIGHT),
        x = eye[0] + Math.cos(t) * d,
        y = eye[2] + Math.sin(t) * d
      F.setXYZ(k + 1, x, 0.022, y)
      A.setX(k + 1, d)
      this.sight.push([x, y])
    }
    F.needsUpdate = A.needsUpdate = true
    this.fan.visible = this.view !== 'eye'
    let n = 0
    const q = new THREE.Matrix4()
    b.crumbs.forEach((c, i) => {
      if (!c.gone)
        this.crumbs.setMatrixAt(
          n++,
          q
            .makeRotationY(i)
            .scale(new THREE.Vector3(1, 0.55, 0.8 + (i % 3) * 0.2))
            .setPosition(c.x, c.h + 0.0028, c.y)
        )
    })
    this.crumbs.count = n
    this.crumbs.instanceMatrix.needsUpdate = true
    this._water(now)
  }

  _water(now) {
    const b = this.bot,
      on = (this.drops.visible = !!b.stream)
    if (!on) return
    const p = b.poses.can,
      tap = b.stream === 'tap',
      tip = add(p.pos, turn(p.axes, ITEMS.can.tip)),
      { spots } = this.home,
      from = tap ? [spots.tap.x, spots.tap.from, spots.tap.y] : tip,
      ahead = turn(p.axes, [1, 0, 0]),
      soil = spots[b.doing?.at]?.h ?? 0,
      to = tap ? [from[0], p.pos[1] + 0.03, from[2]] : [tip[0] + ahead[0] * JET, soil, tip[2] + ahead[2] * JET],
      m = new THREE.Matrix4(),
      fall = tap ? 0 : 0.03
    for (let k = 0; k < DROPS; k++) {
      const u = (k / DROPS + now / 420) % 1,
        w = tap ? 0 : (((k * 7) % 5) - 2) * 0.006
      this.drops.setMatrixAt(
        k,
        m
          .makeScale(1, 1.9, 1)
          .setPosition(
            from[0] + (to[0] - from[0]) * u + w * u,
            from[1] + (to[1] - from[1]) * u * u + fall * u * (1 - u),
            from[2] + (to[2] - from[2]) * u + w * u
          )
      )
    }
    this.drops.instanceMatrix.needsUpdate = true
  }

  _gaze() {
    const { eye, links } = this.bot.pose,
      A = links.head.axes,
      at = add(eye, A[0], 0.04)
    this.eye.position.set(...at)
    this.eye.lookAt(...add(at, A[0]))
    this.figure.links.head.visible = false
  }

  setView(v) {
    super.setView(v)
    Object.assign(this, { side: this._now().azimuth, aside: null, swing: 0 }) // where it looked from, where it should go, how fast
  }

  // Following the robot, the camera steps aside when something would hide what the hands do, but never so far that the flat looks
  // like another one. Once the visitor has turned the picture, it stays as it is.
  _stepAside(dt) {
    const { doing, path } = this.bot
    if (this.view !== 'follow' || this.flight || this.grabbed || still.matches) return
    const now = this._now()
    if (doing?.at && doing.do !== 'search' && doing !== this.watched && path.length < 2) {
      this.watched = doing
      const spot = this.home.at(doing.at),
        cost = (a) => this._hidden(spot, a, now.polar) + Math.abs(turned(a - now.azimuth)) * 0.25
      this.aside = [now.azimuth, ...ASIDE.map((a) => this.side + a)].reduce((a, b) => (cost(b) < cost(a) ? b : a))
    }
    if (this.aside === null) return
    const push = turned(this.aside - now.azimuth) * 2.2 - this.swing * 3 // a spring that does not swing back
    this.swing += push * dt
    if (Math.abs(this.swing) > 1e-4) this._place({ ...now, azimuth: now.azimuth + this.swing * dt })
  }

  /** From this side, how many things hide the hands at work: the robot's own back, furniture in front? */
  _hidden({ x, y, h, stand }, azimuth, polar) {
    const back = Math.abs(turned(azimuth - Math.PI / 2 + stand.th)) > BEHIND
    let thing = false
    for (let l = 0.2; !thing && h + l / Math.tan(polar) < LOW.thing; l += 0.05)
      thing =
        Math.min(LOW.thing, this.home.height(x + Math.sin(azimuth) * l, y + Math.cos(azimuth) * l)) >
        h + 0.1 + l / Math.tan(polar)
    return back + thing
  }

  draw(dt, now) {
    this.figure.links.head.visible = true
    this._stepAside(dt)
    super.draw(dt, now)
  }

  /** Which thing was clicked, if any. */
  thingAt(clientX, clientY) {
    if (this.view === 'eye') return null
    const b = this.canvas.getBoundingClientRect(),
      ray = new THREE.Raycaster()
    ray.setFromCamera(
      new THREE.Vector2(((clientX - b.left) / b.width) * 2 - 1, 1 - ((clientY - b.top) / b.height) * 2),
      this.camera
    )
    let best = null
    for (const k of Object.keys(this.things)) {
      const p = this.bot.poses[k].pos,
        size = this.sizes[k] || 1,
        d = ray.ray.distanceToPoint(new THREE.Vector3(p[0], p[1] + 0.05 * size, p[2])) / size
      if (d < 0.14 && (!best || d < best.d)) best = { d, k }
    }
    return best?.k ?? null
  }
}
