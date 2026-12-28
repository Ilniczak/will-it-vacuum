// Small signs on thin sticks, standing in the flat wherever something is worth pointing at. They keep their size on the screen,
// and where two would cover each other one stands on a longer stick.
import * as THREE from 'three'

const FONT = 'Barlow, sans-serif',
  STICK = 1.1,
  LASER = 0xff7d33

export class Labels {
  constructor(scene) {
    this.group = new THREE.Group()
    this.signs = []
    this.list = []
    scene.add(this.group)
  }

  /** @param list  [{ at: [x, y], text, title? }] */
  show(list, sharp = 1) {
    this.list = list
    this._draw(sharp)
    const fonts = ['600', '500'].map((w) => `${w} 15px ${FONT}`)
    if (list.length && !fonts.every((f) => document.fonts.check(f)))
      Promise.all(fonts.map((f) => document.fonts.load(f)))
        .then(() => this.list === list && this._draw(sharp))
        .catch(() => {}) // then the signs stay in the browser's own font
  }

  _draw(sharp) {
    this.clear()
    const { list } = this
    if (!list.length) return
    const above = { depthTest: false, depthWrite: false, transparent: true },
      feet = new THREE.InstancedMesh(
        new THREE.CircleGeometry(0.045, 20).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: LASER, ...above }),
        list.length
      ),
      sticks = new THREE.BufferGeometry().setAttribute(
        'position',
        new THREE.Float32BufferAttribute(new Float32Array(12 * list.length), 3) // four corners each, see place()
      )
    sticks.setIndex(list.flatMap((_, i) => [0, 1, 3, 0, 3, 2].map((k) => k + 4 * i)))
    this.sticks = new THREE.Mesh(
      sticks,
      new THREE.MeshBasicMaterial({ color: LASER, side: THREE.DoubleSide, ...above })
    )
    list.forEach(({ at: [x, y], text, title }, i) => {
      feet.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 0.03, y))
      const { canvas, w, h } = paint(text, title, Math.max(2, sharp)),
        map = new THREE.CanvasTexture(canvas)
      map.colorSpace = THREE.SRGBColorSpace
      const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map, sizeAttenuation: false, ...above }))
      sign.center.set(0.5, 0)
      sign.position.set(x, STICK, y)
      sign.renderOrder = 12
      this.signs.push({ sign, w, h, i })
      this.group.add(sign)
    })
    this.sticks.renderOrder = feet.renderOrder = 11
    this.sticks.frustumCulled = feet.frustumCulled = false
    this.group.add(this.sticks, feet)
  }

  /** Called for every picture, with its size in pixels. `among`: they stand among the walls, which may hide them. */
  place(camera, wide, tall, among) {
    this.group.visible = this.signs.length > 0
    if (!this.signs.length) return
    for (const { material } of this.group.children) material.depthTest = among
    camera.updateMatrixWorld()
    const zoom = camera.projectionMatrix.elements[5],
      taken = [],
      at = this.sticks.geometry.attributes.position,
      p = new THREE.Vector3(),
      side = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0)
    // The nearest sign keeps its place; those behind it look over its head.
    for (const { sign, w, h } of this.signs) sign.scale.set((2 * w) / (tall * zoom), (2 * h) / (tall * zoom), 1)
    const spots = this.signs.map((s) => {
      const { x, z } = s.sign.position,
        seen = (y) => p.set(x, y, z).project(camera).toArray(),
        [u, v] = seen(STICK),
        up = ((seen(STICK + 0.1)[1] - v) * tall) / 2 // pixels for ten centimetres of stick
      return { ...s, x, z, left: ((u + 1) * wide) / 2 - s.w / 2, foot: ((1 - v) * tall) / 2, up: Math.max(up, 0.4) }
    })
    for (const s of spots.sort((a, b) => b.foot - a.foot)) {
      let longer = 0
      const over = (t) =>
        s.left < t.left + t.w + 4 &&
        t.left < s.left + s.w + 4 &&
        s.foot - longer * s.up > t.foot - t.h - 4 &&
        t.foot > s.foot - longer * s.up - s.h - 4
      for (let i = 0; i < 40 && taken.some(over); i++) longer++
      taken.push({ ...s, foot: s.foot - longer * s.up })
      const y = STICK + longer * 0.1
      s.sign.position.y += (y - s.sign.position.y) * 0.25
      ;[0.02, s.sign.position.y].forEach((h, k) => {
        const pixel = (2 * p.set(s.x, h, s.z).distanceTo(camera.position)) / (tall * zoom)
        for (const e of [0, 1]) {
          const off = (1.5 * e - 0.75) * pixel // lines of a graphics card are too thin on sharp screens
          at.setXYZ(4 * s.i + 2 * k + e, s.x + side.x * off, h, s.z + side.z * off)
        }
      })
    }
    at.needsUpdate = true
  }

  clear() {
    for (const o of [...this.group.children]) {
      this.group.remove(o)
      o.material.map?.dispose()
      o.material.dispose()
      if (!o.isSprite) o.geometry.dispose() // all sprites share one
      o.dispose?.()
    }
    this.signs = []
  }
}

// One sign: the text in large, a title above it in small.
function paint(text, title, sharp) {
  const canvas = document.createElement('canvas'),
    x = canvas.getContext('2d'),
    big = `600 15px ${FONT}`,
    small = `500 12px ${FONT}`,
    width = (font, s) => {
      x.font = font
      return x.measureText(s).width
    },
    w = Math.ceil(Math.max(width(big, text), title ? width(small, title) : 0)) + 18,
    h = title ? 42 : 26
  canvas.width = w * sharp
  canvas.height = h * sharp
  x.scale(sharp, sharp)
  x.fillStyle = '#0f3429'
  x.beginPath()
  x.roundRect(0, 0, w, h, 4)
  x.fill()
  x.textAlign = 'center'
  if (title) {
    x.font = small
    x.fillStyle = '#b4d0c3'
    x.fillText(title, w / 2, 16)
  }
  x.font = big
  x.fillStyle = '#eef4ee'
  x.fillText(text, w / 2, h - 8)
  return { canvas, w, h }
}
