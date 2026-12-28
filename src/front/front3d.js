// The 3D view as the front page needs it: it leaves room for the headline, gives it back later, and can change robots.
import * as THREE from 'three'
import { Scene } from '../view/scene.js'
import { Belief } from './belief.js'
import { DRAWN, upright } from './layout.js'

const ease = (k) => 1 - (1 - k) ** 3
const NEAR = 13 // metres from the camera to the robot: farther away, a halo shows where it is, and not where it believes it is
const still = matchMedia('(prefers-reduced-motion: reduce)')

export class Front extends Scene {
  /** @param inset (cover) => { left, right, top, bottom }: edges of the picture, in pixels, that belong to words and buttons */
  constructor(canvas, box, inset) {
    super(canvas, box)
    this.inset = inset
    this.cover = 'first' // what stands on the picture, see inset() in layout.js
    this.controls.addEventListener('start', () => {
      this.grabbed = true // from now on the camera belongs to the visitor
    })
    let before = null
    const touched = () =>
      (before = this.flat && this.view !== 'eye' && { ...this._now(), flight: this.flight, grabbed: this.grabbed })
    canvas.addEventListener('pointerdown', touched, true)
    // The finger was scrolling the page, and the browser took it over: the flat has not been turned after all.
    canvas.addEventListener('pointercancel', () => {
      if (!before) return
      const { controls } = this
      controls.enableDamping = false // so that update() forgets the push
      controls.update()
      controls.enableDamping = true
      this._place(before)
      this.flight = before.flight
      this.grabbed = before.grabbed
      before = null
    })
  }

  resize() {
    const mine = this.grabbed && this.flat && this._now()
    super.resize()
    this._aim()
    if (mine && this.view !== 'eye') this._place(mine)
  }

  _aim() {
    const { w, h } = this
    if (!w || !h || !this.inset) return
    const { from, k } = this.move || {},
      edge = ([side, to]) => [side, from ? from[side] + (to - from[side]) * k : to],
      { left, right, top, bottom } = (this.edges = Object.fromEntries(Object.entries(this.inset(this.cover)).map(edge)))
    this.area = { w: w - left - right, h: h - top - bottom, tall: h }
    this.camera.setViewOffset(w, h, (right - left) / 2, (bottom - top) / 2, w, h)
    this.camera.updateProjectionMatrix()
    if (this.flat && this.view === 'whole' && !this.flight && !this.grabbed) this._place(this._whole())
  }

  _side() {
    const { x0, x1, z0, z1 } = this.extent
    return upright([x0, z0, x1, z1], this.w, this.h) ? Math.PI / 2 : 0.42
  }

  // A plan may be 60 m long, and that takes a step further back than the scene allows.
  _place(at) {
    super._place(at)
    const { controls, camera } = this,
      reach = 1.25 * at.d
    if (reach <= controls.maxDistance) return
    controls.maxDistance = reach
    camera.far = 2 * reach
    camera.updateProjectionMatrix()
    camera.position.sub(controls.target).setLength(at.d).add(controls.target)
    controls.update()
  }

  /** Something else stands on the picture now: the flat makes room for it, or takes the room back. */
  widen(cover = 'later') {
    if (cover === this.cover) return
    this.cover = cover
    this.move = this.flat && !still.matches ? { from: this.edges, k: 0, t0: performance.now() } : null
    this._aim()
  }

  /** From the drawing on the mat, seen from straight above, to the model. */
  open() {
    const to = this._whole(),
      { w, h, tall } = this.area
    this.grabbed = false
    this.controls.enabled = true
    if (still.matches) return this._place(to)
    this._place(this._whole(0.02, to.azimuth > 1 ? to.azimuth : 0, { w: w * DRAWN, h: h * DRAWN, tall }))
    this._fly(to, 2600)
  }
  turn(...by) {
    this.grabbed = true
    super.turn(...by)
  }
  setView(v) {
    this.grabbed = false
    super.setView(v)
  }

  /** Comes closer to a place, from the side the flat is seen from now. */
  visit([x, y]) {
    const { polar, azimuth } = this._now()
    this.grabbed = true
    this._fly({ target: new THREE.Vector3(x, 0, y), polar, azimuth, d: this.near }, 1100)
  }

  /** Where a hand points, a ring as big as the robot shows how it would stand there. `at` is [x, y] or null; orange means it cannot. */
  aim(at, free = true) {
    if (!this.ghost) {
      this.ghost = new THREE.Mesh(
        new THREE.RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9, depthTest: false })
      )
      this.ghost.renderOrder = 9 // like the ring around the robot, seen even behind a table
      this.scene.add(this.ghost)
    }
    const { ghost } = this
    ghost.visible = !!at
    if (!at) return
    ghost.position.set(at[0], 0.032, at[1])
    ghost.scale.setScalar(this.spec.radius)
    ghost.material.color.set(free ? 0xffffff : 0xff7d33)
  }

  _robot() {
    super._robot()
    if (this.belief) {
      this.scene.remove(this.belief.mesh)
      this.belief.dispose()
    }
    this.belief = new Belief(this.spec)
    this.scene.add(this.belief.mesh)
  }
  /** Where the robot believes it is, { x, y, th }, or null for one that knows. `doubt` is what the worker says about it. */
  believe(at, doubt) {
    if (at !== undefined) this.belief?.stand(at)
    if (doubt !== undefined) this.belief?.doubt(doubt)
  }
  /** Is the robot seen from so close that a few centimetres matter? */
  get close() {
    return !!this.belief?.mesh.visible
  }

  /**
   * Colours the floor that stayed dirty by the reason for it, on a floor gone dark. `picture` is { data, nx, ny }: a colour (RGBA) for
   * every square, laid over the whole grid; null brings the floor back.
   */
  explain(picture) {
    const { uWhy, uAsk } = this.dust
    this.ask = picture ? 1 : 0
    if (still.matches) uAsk.value = this.ask
    if (!picture || picture === this.told) return
    this.told = picture
    uWhy.value?.dispose()
    const t = (uWhy.value = new THREE.DataTexture(picture.data, picture.nx, picture.ny))
    t.colorSpace = THREE.SRGBColorSpace
    t.magFilter = THREE.LinearFilter
    t.minFilter = THREE.LinearMipmapLinearFilter
    t.generateMipmaps = t.needsUpdate = true
    t.anisotropy = 8
  }

  /** The same flat, another robot: the model and its light stay, the robot and its brush are made again. */
  refit(world) {
    const { dust, track, brush, robot, dock } = this,
      blocked = dust.uBlocked.value,
      belief = this.belief.mesh
    this.world = world
    this.spec = world.spec
    dust.uWhy.value?.dispose()
    this.ask = 0
    this.told = null
    this._dust(world)
    for (const k in dust) dust[k].value = this.dust[k].value // the floor already looks at the old ones
    this.dust = dust
    this._robot()
    for (const o of [robot, dock]) this.scene.remove(o)
    for (const o of [robot, dock, brush.mesh])
      o.traverse((q) => {
        q.geometry?.dispose()
        q.material?.map?.dispose()
        q.material?.dispose()
      })
    track.dispose()
    blocked?.dispose()
    this.own = this.own.map((o) => (o === robot ? this.robot : o === belief ? this.belief.mesh : o))
  }

  draw(dt, now) {
    const { move } = this
    if (move) {
      if (this.flight) move.t0 = now // first the opening, then the rest
      const t = Math.min(1, Math.max(0, (now - move.t0) / 1400))
      move.k = ease(t)
      if (t === 1) this.move = null
      this._aim()
    }
    const { uAsk } = this.dust || {}
    if (uAsk) uAsk.value += Math.max(-dt * 2.5, Math.min(dt * 2.5, (this.ask || 0) - uAsk.value))
    if (this.belief) {
      const { x, y } = this.pose,
        far = this.camera.position.distanceTo(new THREE.Vector3(x, 0, y))
      this.belief.show(this.view === 'eye' ? 0 : Math.min(1, Math.max(0, (NEAR - far) / 2)))
    }
    super.draw(dt, now)
  }
}
