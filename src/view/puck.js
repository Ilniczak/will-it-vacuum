// The vacuum itself, as wide and as tall as its owner says it is. The front is where the bumper and the arrow are: along +x.
import * as THREE from 'three'

const MATT = 0,
  LIT = 1 // glows by itself

export function puck({ radius: R, height }, laser) {
  const parts = [[], []],
    tower = Math.min(0.018, height * 0.2), // the lidar sticks out this much
    H = height - tower,
    add = (geometry, color, kind = MATT) => parts[kind].push([geometry, new THREE.Color(color)]),
    turned = (points, n = 64) =>
      new THREE.LatheGeometry(
        points.map((p) => new THREE.Vector2(...p)),
        n
      ),
    flat = (geometry, y) => geometry.rotateX(-Math.PI / 2).translate(0, y, 0)
  add(
    turned([
      [0, 0.012],
      [R - 0.012, 0.012],
      [R - 0.002, 0.022],
      [R, H * 0.4],
      [R - 0.003, H - 0.014],
      [R - 0.012, H - 0.004],
      [R - 0.022, H],
      [0, H]
    ]),
    0x262b29
  )
  add(flat(new THREE.CircleGeometry(R - 0.036, 56), H + 0.0006), 0x333a37)
  add(flat(new THREE.RingGeometry(R - 0.037, R - 0.034, 56), H + 0.0008), 0x151918)
  // The bumper goes a little less than half way round, on a gap you can see.
  add(
    new THREE.CylinderGeometry(R + 0.004, R + 0.004, H - 0.044, 48, 1, true, Math.PI / 2 - 1.35, 2.7).translate(
      0,
      0.02 + (H - 0.044) / 2,
      0
    ),
    0x414a46
  )
  // The lidar in its little tower, a lit ring at its foot.
  const T = Math.min(0.05, R * 0.32)
  add(
    turned(
      [
        [T, H],
        [T, height - 0.004],
        [T - 0.004, height],
        [0, height]
      ],
      40
    ),
    0x101312
  )
  add(new THREE.TorusGeometry(T + 0.001, 0.0045, 8, 48).rotateX(Math.PI / 2).translate(0, H + 0.003, 0), laser, LIT)
  add(flat(new THREE.CircleGeometry(0.018, 3), H + 0.0012).translate(R * 0.64, 0, 0), 0xeef4ee, LIT)
  for (const z of [-0.018, 0.018])
    add(flat(new THREE.CircleGeometry(0.0085, 20), H + 0.0012).translate(-R * 0.66, 0, z), 0x8f9a95)
  // A side brush, just showing at the front corner.
  for (let i = 0; i < 3; i++)
    add(
      new THREE.BoxGeometry(0.055, 0.002, 0.006)
        .translate(0.028, 0.0135, 0)
        .rotateY((i * 2 * Math.PI) / 3 + 0.5)
        .translate(R * 0.72, 0, R * 0.66),
      0xcfd6d0
    )
  const look = { vertexColors: true, side: THREE.DoubleSide }
  return new THREE.Group().add(
    new THREE.Mesh(glued(parts[MATT]), new THREE.MeshStandardMaterial({ ...look, roughness: 0.5, metalness: 0 })),
    new THREE.Mesh(glued(parts[LIT]), new THREE.MeshBasicMaterial(look)),
    shadow(R)
  )
}

// One geometry out of many, each part in its own colour.
function glued(parts) {
  const at = { position: [], normal: [], color: [] },
    index = []
  for (const [g, { r, g: green, b }] of parts) {
    const base = at.position.length / 3
    for (const i of g.index.array) index.push(base + i)
    for (const k of ['position', 'normal']) for (const v of g.attributes[k].array) at[k].push(v)
    for (let i = 0; i < g.attributes.position.count; i++) at.color.push(r, green, b)
  }
  const all = new THREE.BufferGeometry().setIndex(index)
  for (const k in at) all.setAttribute(k, new THREE.Float32BufferAttribute(at[k], 3))
  return all
}

function shadow(R) {
  const c = document.createElement('canvas'),
    x = c.getContext('2d'),
    g = x.createRadialGradient(32, 32, 14, 32, 32, 32)
  c.width = c.height = 64
  g.addColorStop(0, 'rgba(0,0,0,.6)')
  g.addColorStop(1, 'rgba(0,0,0,0)')
  x.fillStyle = g
  x.fillRect(0, 0, 64, 64)
  const o = new THREE.Mesh(
    new THREE.PlaneGeometry(3.06 * R, 3.06 * R).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })
  )
  o.position.y = 0.0135
  o.renderOrder = 1
  return o
}
