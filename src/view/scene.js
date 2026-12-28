// Everything you see in 3D: the flat, the cutting mat it stands on, the dust on its floor, the robot and its laser.
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { LIGHT, SUN } from './daylight.js'
import { Labels } from './labels.js'
import { DUST } from './paper.js'
import { puck } from './puck.js'

const LASER = 0xff7d33,
  STEPS = 600 // the longest way ahead we draw
export const LOW = { wall: 0.42, thing: 1.05 } // in front of the robot walls sink to knee height, furniture stays whole up to the worktops
const still = matchMedia('(prefers-reduced-motion: reduce)')
const ease = (k) => 1 - (1 - k) ** 4

export class Scene {
  constructor(canvas, stage) {
    this.canvas = canvas
    this.stage = stage
    const phone = (this.phone = matchMedia('(pointer: coarse)').matches)
    this.dpr = this.sharp = Math.min(devicePixelRatio, phone ? 1.6 : 2)
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.gl.setPixelRatio(this.dpr)
    this.gl.setClearColor(0x1d5746)
    this.scene = new THREE.Scene()
    this.camera = new THREE.PerspectiveCamera(28, 1, 0.3, 200)
    this.eye = new THREE.PerspectiveCamera(68, 1, 0.02, 60)
    const c = (this.controls = new OrbitControls(this.camera, canvas))
    Object.assign(c, {
      enableDamping: true,
      dampingFactor: 0.08,
      rotateSpeed: 0.55,
      zoomSpeed: 0.8,
      screenSpacePanning: false,
      minPolarAngle: 0.02,
      maxPolarAngle: 1.2,
      enabled: false
    })
    c.addEventListener('start', () => {
      this.flight = null
    })
    this.view = 'whole'
    this.focus = new THREE.Vector3()
    this.pose = { x: 0, y: 0, th: 0 }
    this.trail = []
    this.near = 9.5
    this.tilt = 0.6
    this.chest = 0.05
    this.hands = false
    this.cut = {
      uC: { value: new THREE.Vector2() },
      uDir: { value: new THREE.Vector2(0, 1) },
      uAll: { value: 1 }, // how much the whole flat is open, not only the place where the robot is
      uCut: { value: 1 },
      uFull: { value: 3 }, // above the walls: nothing is cut
      uSection: { value: new THREE.Color(0xe4e0d8) }
    }
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xa0a8a0, 2.2))
    const sun = new THREE.DirectionalLight(0xffffff, 2.4)
    sun.position.copy(SUN)
    this.scene.add(sun) // only the robot needs these: the flat has its light baked in
    this.labels = new Labels(this.scene)
    this.driven = [] // every stroke since the last wipe, for a card that forgets
    canvas.addEventListener('webglcontextrestored', () => this._remember())
    new ResizeObserver(() => this.resize()).observe(stage)
  }

  /**
   * Shows a flat. Called again, it puts the new flat in place of the old one.
   * @param world  a GridWorld
   * @param build  makes the flat itself: gets { cut, onProgress, gl, uniforms } and returns { group, height } and, if its light is
   *               computed here, { base, light, shadow, dispose } as well (see flat.js)
   */
  async load(world, build, onProgress = () => {}) {
    this.unload()
    const [x0, y0, x1, y1] = world.bounds,
      rim = 0.25, // the grid is a little larger than the flat
      before = new Set(this.scene.children)
    this.world = world
    this.spec = world.spec
    this.extent = { x0: x0 + rim, z0: y0 + rim, x1: x1 - rim, z1: y1 - rim }
    this.middle = new THREE.Vector3((x0 + x1) / 2, 0.2, (y0 + y1) / 2)
    this._dust(world)
    const flat = (this.built = await build({
      cut: (...a) => this._cutaway(...a),
      onProgress,
      gl: this.gl,
      uniforms: { cut: this.cut, dust: this.dust }
    }))
    const { group, height = 2.6, base = 0.36, shadow } = flat
    this.height = height
    this.light = flat.light
    this.cut.uFull.value = height + 0.3
    this._ground(world, base, shadow)
    this.scene.add(group)
    this.flat = group
    const lid = (this.lid = new THREE.Mesh(
      new THREE.PlaneGeometry(x1 - x0 - 2 * rim, y1 - y0 - 2 * rim).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xe9e8e4 })
    ))
    lid.position.set(this.middle.x, height, this.middle.z)
    lid.visible = false
    this.scene.add(lid) // a ceiling, only for the robot's own view
    this._robot()
    this._laser()
    this._frame()
    this.own = this.scene.children.filter((o) => !before.has(o))
    onProgress(1)
  }

  /** Takes the flat away and gives its memory back. */
  unload() {
    if (!this.own) return
    this.mark([])
    for (const o of [...this.own, this.dock].filter(Boolean)) {
      this.scene.remove(o)
      o.traverse((q) => {
        q.geometry?.dispose()
        for (const m of [q.material].flat().filter(Boolean)) {
          for (const v of Object.values(m)) if (v?.isTexture) v.dispose()
          m.dispose()
        }
      })
    }
    this.built.dispose?.()
    this.track?.dispose()
    this.dust.uBlocked.value?.dispose()
    this.dust.uWhy.value?.dispose()
    this.brush?.mesh.geometry.dispose()
    this.brush?.mesh.material.dispose()
    this.own = this.built = this.light = this.flat = this.dock = null
    this.routePoints = null
  }

  // Walls between the viewer and the robot sink out of the way; cut walls show a plain section, like in an architect's model.
  // `also` is one more reason, in GLSL, not to draw a point.
  _cutaway(mat, low, floor = false, also = '') {
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.cut, floor ? this.dust : {})
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vW;')
        .replace(
          '#include <project_vertex>',
          '#include <project_vertex>\nvW = (modelMatrix * vec4(transformed, 1.0)).xyz;'
        )
      sh.fragmentShader = sh.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec3 vW;
uniform vec2 uC; uniform vec2 uDir; uniform float uCut; uniform float uFull; uniform vec3 uSection;
float cutHeight(vec3 p, float low) { return mix(uFull, low, step(-0.2, dot(p.xz - uC, uDir)) * uCut); }
${floor ? DUST : ''}`
        )
        .replace(
          'void main() {',
          `void main() {
  float cutAt = cutHeight(vW, ${low.toFixed(2)});
  if (vW.y > cutAt${also && ' || ' + also}) discard;`
        )
        .replace(
          '#include <colorspace_fragment>',
          `${
            floor
              ? `
  vec4 tr = texture2D(uTrail, (vW.xz - uGrid.xy) / uGrid.zw);
  vec3 c = gl_FragColor.rgb; float l = dot(c, vec3(0.3, 0.59, 0.11));
  vec3 dusty = mix(vec3(l), c, 0.32) * vec3(0.6, 0.625, 0.62) + 0.012, clean = c * (0.965 + 0.11 * tr.g);
  gl_FragColor.rgb = hatched(mix(dusty, clean, tr.r), vW);`
              : `if (!gl_FrontFacing && cutAt < uFull - 0.02) gl_FragColor = vec4(uSection, gl_FragColor.a);`
          }
#include <colorspace_fragment>`
        )
    }
    mat.customProgramCacheKey = () => 'cut' + low + floor + also
    return mat
  }

  // The robot's track is painted straight into a texture on the graphics card: red = clean, green = which way it was driving.
  _dust({ x0, y0, nx, ny, cell }) {
    const W = nx * cell,
      H = ny * cell
    this.track = new THREE.WebGLRenderTarget(1536, Math.round((1536 * H) / W), {
      depthBuffer: false,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      anisotropy: 8
    })
    this.dust = {
      uTrail: { value: this.track.texture },
      uBlocked: { value: null },
      uGrid: { value: new THREE.Vector4(x0, y0, W, H) },
      uFine: { value: new THREE.Vector4(x0, y0, W, H) },
      uHatch: { value: 0 },
      uWhy: { value: null },
      uAsk: { value: 0 } // how much of uWhy is shown
    }
    const N = (this.maxQuads = 400),
      g = new THREE.BufferGeometry()
    for (const [k, n] of [
      ['position', 3],
      ['ends', 4],
      ['shade', 1]
    ])
      g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(N * 6 * n), n).setUsage(THREE.DynamicDrawUsage))
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uGrid: this.dust.uGrid },
      vertexShader:
        'attribute vec4 ends; attribute float shade; uniform vec4 uGrid; varying vec2 p; varying vec4 e; varying float s; void main() { p = position.xy; e = ends; s = shade; gl_Position = vec4((p - uGrid.xy) / uGrid.zw * 2.0 - 1.0, 0.0, 1.0); }',
      fragmentShader: `varying vec2 p; varying vec4 e; varying float s; void main() { vec2 d = e.zw - e.xy; float t = clamp(dot(p - e.xy, d) / max(dot(d, d), 1e-6), 0.0, 1.0); gl_FragColor = vec4(1.0, s, 0.0, smoothstep(${this.spec.brush.toFixed(3)} + 0.012, ${this.spec.brush.toFixed(3)} - 0.012, distance(p, e.xy + d * t))); }`
    })
    const mesh = new THREE.Mesh(g, m)
    mesh.frustumCulled = false
    this.brush = { mesh, scene: new THREE.Scene().add(mesh), camera: new THREE.Camera() }
    this.wipe()
  }

  wipe() {
    const c = this.gl.getClearColor(new THREE.Color()),
      a = this.gl.getClearAlpha()
    this.gl.setRenderTarget(this.track)
    this.gl.setClearColor(0, 1)
    this.gl.clear()
    this.gl.setRenderTarget(null)
    this.gl.setClearColor(c, a)
    this.trail = []
    this.driven = []
    this.from = null
    this.dust.uHatch.value = 0
    this.hatch = 0
  }

  // The browser may take the graphics card away from a page in the background. What was drawn there has to be drawn again.
  _remember() {
    this.light?.again()
    const { driven } = this,
      hatch = this.dust?.uHatch.value,
      { from } = this
    if (!this.track) return
    this.wipe()
    this.trail = driven
    this.from = from
    this.hatch = this.dust.uHatch.value = hatch
  }

  _paint() {
    const n = Math.min(this.trail.length, this.maxQuads)
    if (!n) return
    const g = this.brush.mesh.geometry,
      P = g.attributes.position.array,
      E = g.attributes.ends.array,
      S = g.attributes.shade.array,
      R = this.spec.brush + 0.03
    const strokes = this.trail.splice(0, n)
    this.driven.push(...strokes)
    strokes.forEach(([ax, ay, bx, by, th], q) => {
      const l = Math.hypot(bx - ax, by - ay) || 1,
        ux = ((bx - ax) / l) * R,
        uy = ((by - ay) / l) * R,
        corners = [
          [ax - ux - uy, ay - uy + ux],
          [bx + ux - uy, by + uy + ux],
          [bx + ux + uy, by + uy - ux],
          [ax - ux + uy, ay - uy - ux]
        ],
        shade = 0.5 + 0.5 * Math.sin(th + 0.6)
      ;[0, 1, 2, 0, 2, 3].forEach((k, i) => {
        const v = q * 6 + i
        P[v * 3] = corners[k][0]
        P[v * 3 + 1] = corners[k][1]
        E.set([ax, ay, bx, by], v * 4)
        S[v] = shade
      })
    })
    for (const k of ['position', 'ends', 'shade']) g.attributes[k].needsUpdate = true
    g.setDrawRange(0, n * 6)
    const auto = this.gl.autoClear
    this.gl.autoClear = false
    this.gl.setRenderTarget(this.track)
    this.gl.render(this.brush.scene, this.brush.camera)
    this.gl.setRenderTarget(null)
    this.gl.autoClear = auto
  }

  setBlocked(mask, { nx, ny }) {
    const d = new Uint8Array(mask.length)
    for (let i = 0; i < d.length; i++) d[i] = mask[i] * 255
    const t = new THREE.DataTexture(d, nx, ny, THREE.RedFormat)
    t.unpackAlignment = 1
    t.minFilter = t.magFilter = THREE.LinearFilter
    t.needsUpdate = true
    this.dust.uBlocked.value?.dispose()
    this.dust.uBlocked.value = t
  }

  // An architect's cutting mat: a line every metre, a finer one every ten centimetres, and the shadow of the model.
  _ground(world, base, baked) {
    const { x0, z0, x1, z1 } = this.extent,
      shadow = baked || this._blurred(world),
      [a, b, c, d] = shadow.on,
      m = new THREE.ShaderMaterial({
        defines: baked ? { BAKED: 1 } : {},
        uniforms: {
          uS: { value: shadow.map },
          uR: { value: new THREE.Vector4(a, b, c - a, d - b) },
          uAt: { value: new THREE.Vector4(...(shadow.at || [0, 0, 1, 1])) },
          uM: { value: new THREE.Vector3(this.middle.x, this.middle.z, Math.max(x1 - x0, z1 - z0) + 0.5) }
        },
        vertexShader:
          'varying vec3 w; void main() { w = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }',
        fragmentShader: `
varying vec3 w; uniform sampler2D uS; uniform vec4 uR; uniform vec4 uAt; uniform vec3 uM;
${LIGHT}
float grid(float size, float px) { vec2 q = w.xz / size, d = fwidth(q); vec2 a = smoothstep(d * px, vec2(0.0), abs(fract(q - 0.5) - 0.5)); return max(a.x, a.y) * smoothstep(0.5, 0.12, max(d.x, d.y)); }
void main() {
  vec3 mat = vec3(0.0122, 0.0953, 0.0612), line = vec3(0.075, 0.262, 0.185); vec2 uv = (w.xz - uR.xy) / uR.zw;
  float far = smoothstep(12.0 + uM.z, uM.z * 0.7, distance(w.xz, uM.xy));
  vec3 c = mix(mat, line, max(grid(1.0, 1.2) * 0.5, grid(0.1, 0.9) * 0.12) * far);
  vec2 rim = min(uv, 1.0 - uv);
  if (min(rim.x, rim.y) > 0.0) {
    #ifdef BAKED
    vec3 up = vec3(0.0, 1.0, 0.0), here = daylight(texture2D(uS, uAt.xy + vec2(uv.x, 1.0 - uv.y) * uAt.zw).rg, up);
    c *= mix(vec3(1.0), here / daylight(vec2(1.0), up), smoothstep(0.0, 0.12, min(rim.x, rim.y)));
    #else
    c *= 1.0 - 0.72 * smoothstep(0.0, 0.9, texture2D(uS, uv).r);
    #endif
  }
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`
      })
    const mat = new THREE.Mesh(new THREE.PlaneGeometry(160, 160).rotateX(-Math.PI / 2), m)
    mat.position.set(this.middle.x, -base, this.middle.z)
    this.mat = mat
    this.scene.add(mat)
  }

  // A soft shadow for a flat that brings none of its own: its outline, blurred.
  _blurred({ nx, ny, x0, y0, cell, solid: s, room: r }) {
    const pad = 1.6,
      step = 5,
      W = Math.ceil((nx * cell + 2 * pad) / (cell * step)),
      H = Math.ceil((ny * cell + 2 * pad) / (cell * step)),
      o = Math.round(pad / cell / step)
    let a = new Float32Array(W * H)
    for (let j = 0; j < ny; j += step)
      for (let i = 0; i < nx; i += step)
        if (s[j * nx + i] || r[j * nx + i] >= 0) a[(o + j / step) * W + o + i / step] = 1
    const blur = (src, n, m, dn, dm, R) => {
      const out = new Float32Array(src.length)
      for (let q = 0; q < m; q++) {
        let sum = 0
        for (let p = -R; p < n + R; p++) {
          if (p + R < n) sum += src[q * dm + (p + R) * dn]
          if (p - R - 1 >= 0) sum -= src[q * dm + (p - R - 1) * dn]
          if (p >= 0 && p < n) out[q * dm + p * dn] = sum / (2 * R + 1)
        }
      }
      return out
    }
    for (let k = 0; k < 3; k++) {
      a = blur(a, W, H, 1, W, 4)
      a = blur(a, H, W, W, 1, 4)
    }
    const map = new THREE.DataTexture(
        Uint8Array.from(a, (v) => Math.min(255, v * 255)),
        W,
        H,
        THREE.RedFormat
      ),
      left = x0 - pad + 0.25,
      top = y0 - pad + 0.3
    map.unpackAlignment = 1
    map.minFilter = map.magFilter = THREE.LinearFilter
    map.needsUpdate = true
    return { map, on: [left, top, left + W * cell * step, top + H * cell * step] }
  }

  _robot() {
    this.robot = puck(this.spec, LASER)
    this.scene.add(this.robot)
  }

  placeDock({ at, size, heading }) {
    const d = (this.dock = new THREE.Group()),
      a = (-heading * Math.PI) / 180
    d.add(
      new THREE.Mesh(
        new THREE.BoxGeometry(size[1], 0.15, size[0]).translate(0, 0.075, 0),
        new THREE.MeshStandardMaterial({ color: 0x232826, roughness: 0.5 })
      )
    )
    const led = new THREE.Mesh(
      new THREE.BoxGeometry(0.004, 0.012, size[0] * 0.5),
      new THREE.MeshBasicMaterial({ color: LASER })
    )
    led.position.set(size[1] / 2 + 0.002, 0.115, 0)
    d.add(led)
    d.position.set(at[0], 0, at[1])
    d.rotation.y = a
    this.scene.add(d)
  }

  _laser() {
    const N = 360,
      dots = (this.dots = new THREE.Points(
        new THREE.BufferGeometry(),
        new THREE.ShaderMaterial({
          transparent: true,
          uniforms: { c: { value: new THREE.Color(LASER) }, size: { value: 4 } },
          vertexShader:
            'uniform float size; void main() { gl_PointSize = size; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
          fragmentShader: `uniform vec3 c; uniform float size;
void main() { gl_FragColor = vec4(c, clamp((0.5 - distance(gl_PointCoord, vec2(0.5))) * size + 0.5, 0.0, 1.0));
#include <colorspace_fragment>
}`
        })
      ))
    dots.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3))
    dots.frustumCulled = false
    const g = new THREE.BufferGeometry(),
      idx = []
    for (let k = 0; k < N; k++) idx.push(0, 1 + k, 1 + ((k + 1) % N))
    g.setIndex(idx)
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((N + 1) * 3), 3))
    g.setAttribute('away', new THREE.BufferAttribute(new Float32Array(N + 1), 1))
    this.fan = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: { c: { value: new THREE.Color(LASER) }, k: { value: 1 } },
        vertexShader:
          'attribute float away; varying float a; void main() { a = away; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader:
          'varying float a; uniform vec3 c; uniform float k; void main() { gl_FragColor = vec4(c, k * (0.03 + 0.14 * exp(-a * 0.9))); \n#include <colorspace_fragment>\n}'
      })
    )
    this.fan.frustumCulled = false
    this.fan.renderOrder = 2
    this.route = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false })
    )
    this.route.geometry.setIndex(
      Array.from({ length: STEPS - 1 }, (_, i) => [0, 3, 1, 0, 2, 3].map((k) => k + 2 * i)).flat()
    )
    this.route.geometry.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(6 * STEPS), 3).setUsage(THREE.DynamicDrawUsage)
    )
    this.route.frustumCulled = false
    this.route.renderOrder = 3
    this.flag = new THREE.Mesh(
      new THREE.RingGeometry(0.17, 0.21, 40).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: LASER, transparent: true })
    )
    this.flag.position.y = 0.03
    this.flag.visible = false
    this.flag.renderOrder = 3
    this.halo = new THREE.Mesh(
      new THREE.RingGeometry(0.9, 1, 48).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: LASER, transparent: true, depthTest: false })
    )
    this.halo.position.y = 0.05
    this.halo.renderOrder = 9 // shows where the robot is even behind a table
    this.scene.add(this.fan, dots, this.route, this.flag, this.halo)
  }

  /** What the laser sees, or null for a robot that has switched it off. */
  setScan(scan) {
    this.fan.visible = this.dots.visible = !!scan
    if (!scan) return
    const { r, x, y, a } = scan,
      P = this.dots.geometry.attributes.position,
      F = this.fan.geometry.attributes.position,
      A = this.fan.geometry.attributes.away,
      H = this.spec.lidarHeight + 0.012
    F.setXYZ(0, x, 0.024, y)
    A.setX(0, 0)
    this.lastScan = { r, x, y, a }
    for (let k = 0; k < r.length; k++) {
      const t = a + (k / r.length) * 2 * Math.PI,
        d = r[k] < 0 ? 6 : r[k],
        hx = x + Math.cos(t) * d,
        hy = y + Math.sin(t) * d
      F.setXYZ(k + 1, hx, 0.024, hy)
      A.setX(k + 1, d)
      if (r[k] < 0) P.setXYZ(k, 0, -9, 0)
      else P.setXYZ(k, hx - Math.cos(t) * 0.02, H, hy - Math.sin(t) * 0.02)
    }
    P.needsUpdate = F.needsUpdate = A.needsUpdate = true
  }

  /** @param flat  the way ahead as [x, y, x, y, ...] */
  setRoute(flat) {
    this.routePoints = flat
  }

  // The way ahead as a ribbon: lines of a graphics card are one pixel wide, and on a sharp screen that is next to nothing.
  _way(half) {
    const R = this.route.geometry.attributes.position,
      p = [this.pose.x, this.pose.y, ...(this.routePoints || [])].slice(0, 2 * STEPS),
      n = p.length / 2
    for (let i = 0; i < n; i++) {
      const a = 2 * Math.max(0, i - 1),
        b = 2 * Math.min(n - 1, i + 1),
        dx = p[b] - p[a],
        dy = p[b + 1] - p[a + 1],
        k = half / (Math.hypot(dx, dy) || 1)
      R.setXYZ(2 * i, p[2 * i] - dy * k, 0.03, p[2 * i + 1] + dx * k)
      R.setXYZ(2 * i + 1, p[2 * i] + dy * k, 0.03, p[2 * i + 1] - dx * k)
    }
    R.needsUpdate = true
    this.route.visible = n > 1
    this.route.geometry.setDrawRange(0, 6 * (n - 1))
  }
  setFlag(p) {
    this.flag.visible = !!p
    if (p) this.flag.position.set(p.x, 0.03, p.y)
  }

  drive(x, y, th) {
    const f = this.from
    if (!f) this.from = [x, y]
    else if (Math.hypot(x - f[0], y - f[1]) > 0.012) {
      this.trail.push([f[0], f[1], x, y, th])
      this.from = [x, y]
    }
    this.pose.x = x
    this.pose.y = y
    this.pose.th = th
  }

  // A busy graphics card gets fewer pixels rather than a jerky picture.
  _pace(dt) {
    if (this.light && !this.light.done) return // still busy with daylight: not a fair test
    this.slow = (this.slow ?? 0.016) * 0.96 + dt * 0.04
    const way = this.slow > 0.026 && this.dpr > 1 ? -1 : this.slow < 0.0185 && this.dpr < this.sharp ? 1 : 0
    if (way !== this.way) {
      this.way = way
      this.held = 0
    } else this.held += dt
    if (!way || this.held < (way < 0 ? 1.5 : 6)) return
    if (way < 0 && this.raised) this.sharp = Math.max(1, this.dpr * 0.8) // sharper was tried and proved too much: stay here
    this.raised = way > 0
    this.held = 0
    this.slow = 0.021
    this.dpr = Math.min(this.sharp, Math.max(1, this.dpr * (way < 0 ? 0.8 : 1.25)))
    this.gl.setPixelRatio(this.dpr)
    this.resize()
  }

  // ---------- camera ----------
  _fit(dir, polar, { w, h, tall = this.h }) {
    // where to look and from how far, so that the flat just fills a w × h part of a picture `tall` pixels high
    const { x0, x1, z0, z1 } = this.extent,
      right = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize(),
      up = new THREE.Vector3().crossVectors(right, dir),
      half = Math.tan((this.camera.fov * Math.PI) / 360) / tall,
      sunk = Math.min(1, Math.max(0, (polar - 0.12) / 0.3)), // walls at the front are cut, so they need no room
      points = []
    for (const x of [x0, x1])
      for (const z of [z0, z1]) {
        const near = (x - this.middle.x) * dir.x + (z - this.middle.z) * dir.z < 0
        for (const y of [-0.1, near ? this.height + (LOW.wall - this.height) * sunk : this.height])
          points.push(new THREE.Vector3(x, y, z))
      }
    const target = this.middle.clone()
    let d = 20
    for (let i = 0; i < 12; i++) {
      const seen = points.map((q) => {
          const p = q.clone().sub(target),
            deep = d + p.dot(dir)
          return [p.dot(right) / deep, p.dot(up) / deep]
        }),
        span = [0, 1].map((k) => [Math.min(...seen.map((p) => p[k])), Math.max(...seen.map((p) => p[k]))])
      target.addScaledVector(right, ((span[0][0] + span[0][1]) / 2) * d)
      target.addScaledVector(up, ((span[1][0] + span[1][1]) / 2) * d)
      d *= Math.max((span[0][1] - span[0][0]) / (2 * half * w), (span[1][1] - span[1][0]) / (2 * half * h))
    }
    const slide = (this.middle.y - target.y) / dir.y // keep the point we turn around on the floor
    return { target: target.addScaledVector(dir, slide), d: d - slide }
  }

  resize() {
    const w = (this.w = this.stage.clientWidth),
      h = (this.h = this.stage.clientHeight)
    if (!w || !h) return
    const narrow = w < 700
    this.gl.setSize(w, h, false)
    const top = narrow ? 98 : 84,
      bottom = narrow ? 118 : 84
    this.area = { w: w - (narrow ? 20 : 80), h: h - top - bottom }
    for (const c of [this.camera, this.eye]) c.aspect = w / h
    this.camera.setViewOffset(w, h, 0, (bottom - top) / 2, w, h)
    this.eye.updateProjectionMatrix()
    this.camera.updateProjectionMatrix()
    if (this.flat && this.view === 'whole' && !this.flight) this._place(this._whole())
  }

  // On a narrow screen a long flat is seen from its short side.
  _side() {
    const { x0, x1, z0, z1 } = this.extent
    return this.w < 700 && x1 - x0 > z1 - z0 ? Math.PI / 2 : 0.42
  }

  _whole(polar = this.w < 700 ? 0.62 : 0.8, azimuth = this._side(), area = this.area) {
    const dir = new THREE.Vector3().setFromSphericalCoords(-1, polar, azimuth)
    return { polar, azimuth, ...this._fit(dir, polar, area) }
  }
  _place({ target, polar, azimuth, d }) {
    this.controls.target.copy(target)
    this.camera.position.setFromSphericalCoords(d, Math.max(polar, 0.02), azimuth).add(target)
    this.controls.minDistance = 2.5
    this.controls.maxDistance = 60
    this.controls.update()
  }
  _now() {
    const s = new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(this.controls.target))
    return { target: this.controls.target.clone(), polar: s.phi, azimuth: s.theta, d: s.radius }
  }
  _fly(to, ms) {
    if (still.matches) {
      this._place(to)
      this.flight = null
    } else {
      const from = this._now()
      to.azimuth += Math.round((from.azimuth - to.azimuth) / (2 * Math.PI)) * 2 * Math.PI
      this.flight = { from, to, t0: performance.now(), ms }
    }
  }

  _frame() {
    this.resize()
    this.focus.set(this.pose.x, 0, this.pose.y)
  }

  // The opening: the flat first lies flat like a drawing, then tips up into a model.
  open() {
    const w = this._whole()
    if (still.matches) this._place(w)
    else {
      this._place(this._whole(0.02, w.azimuth > 1 ? w.azimuth : 0))
      this._fly(w, 2600)
    }
    this.controls.enabled = true
  }

  setView(v) {
    this.view = v
    this.controls.enabled = v !== 'eye'
    this.controls.enablePan = v === 'whole'
    if (v === 'whole') this._fly(this._whole(), 1100)
    if (v === 'follow') {
      const n = this._now()
      this._fly(
        {
          target: new THREE.Vector3(this.pose.x, this.chest, this.pose.y),
          polar: this.tilt,
          azimuth: n.azimuth,
          d: this.w < 700 ? this.near * 1.16 : this.near
        },
        1100
      )
    }
    if (v === 'eye') {
      this.flight = null
      this.look = this.pose.th
    }
  }

  turn(dx, dy) {
    const n = this._now()
    this.flight = null
    n.azimuth += dx
    n.polar = Math.min(1.2, Math.max(0.02, n.polar + dy))
    this._place(n)
  }

  /** Small labels standing at places in the flat: [{ at: [x, y], text, title? }]. An empty list takes them away. */
  mark(list) {
    this.labels.show(list, this.dpr)
  }

  /** A PNG of the whole flat from the side it is seen from now, without labels and pointers. */
  async snapshot(width, height) {
    const { gl, labels, halo, flag } = this,
      ratio = gl.getPixelRatio(),
      size = gl.getSize(new THREE.Vector2()),
      now = this._now(),
      shown = [halo.visible, flag.visible],
      side = this.view === 'whole' ? [now.polar, now.azimuth] : [undefined, undefined],
      // Drawn larger and scaled down for smoother edges. A phone may not have the memory for that.
      fine = this.phone ? 1 : Math.max(1, Math.min(2, 4096 / Math.max(width, height))),
      sheet = document.createElement('canvas'),
      all = this.cut.uAll.value,
      ask = this.dust.uAsk.value
    sheet.width = width
    sheet.height = height
    this.light?.finish()
    const { target, polar, azimuth, d } = this._whole(...side, { w: width * 0.9, h: height * 0.86, tall: height })
    const camera = new THREE.PerspectiveCamera(this.camera.fov, width / height, 0.3, 200)
    camera.position.setFromSphericalCoords(d, Math.max(polar, 0.02), azimuth).add(target)
    camera.lookAt(target)
    this.cut.uAll.value = 1
    this.dust.uAsk.value = 0
    this._slice(polar, azimuth)
    labels.group.visible = halo.visible = flag.visible = this.lid.visible = false
    this.mat.visible = this.robot.visible = true
    gl.setClearColor(0x1d5746)
    gl.setPixelRatio(1)
    gl.setSize(Math.round(width * fine), Math.round(height * fine), false)
    this._fine(d, height, fine)
    gl.render(this.scene, camera)
    const x = sheet.getContext('2d')
    x.imageSmoothingQuality = 'high'
    x.drawImage(this.canvas, 0, 0, width, height)
    // Back to the page before anybody can notice.
    gl.setPixelRatio(ratio)
    gl.setSize(size.x, size.y, false)
    ;[halo.visible, flag.visible] = shown
    this.cut.uAll.value = all
    this.dust.uAsk.value = ask
    this.draw(0, performance.now())
    return new Promise((ok, no) => sheet.toBlob((b) => (b ? ok(b) : no(new Error('No picture'))), 'image/png'))
  }

  // Laser dots are about five centimetres wide, but never too small to see nor so large that they hide the flat. The way ahead is
  // two pixels wide wherever you look from. `away` is how far off the flat is.
  _fine(away, tall, dpr) {
    const metre = tall / (2 * Math.tan((this.camera.fov * Math.PI) / 360) * away) // in pixels
    if (this.dots) this.dots.material.uniforms.size.value = Math.min(4.5, Math.max(2, metre * 0.055)) * dpr
    this._way(1 / metre)
  }

  // Which walls sink, for a camera on this side of the flat.
  _slice(polar, azimuth) {
    this.cut.uDir.value.set(Math.sin(azimuth), Math.cos(azimuth))
    this.cut.uC.value.set(this.pose.x, this.pose.y)
    this.cut.uCut.value = Math.min(1, Math.max(0, (polar - 0.12) / 0.3)) // from straight above nothing is in the way
  }

  pick(clientX, clientY) {
    if (this.view === 'eye') return null
    const b = this.canvas.getBoundingClientRect(),
      ray = new THREE.Raycaster()
    ray.setFromCamera(
      new THREE.Vector2(((clientX - b.left) / b.width) * 2 - 1, 1 - ((clientY - b.top) / b.height) * 2),
      this.camera
    )
    const hit = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3())
    return hit && [hit.x, hit.z]
  }

  // What moves besides the camera. The humanoid's scene replaces this and `_gaze`.
  _actors(dt, now) {
    const { x, y, th } = this.pose
    this._paint()
    this.robot.position.set(x, 0, y)
    this.robot.rotation.y = -th
    if (this.hatch) this.dust.uHatch.value = Math.min(1, this.dust.uHatch.value + dt * 0.8)
  }
  _gaze(dt) {
    const { x, y, th } = this.pose
    let d = th - this.look
    d = Math.atan2(Math.sin(d), Math.cos(d))
    this.look += d * (1 - Math.exp(-dt * 7))
    this.eye.position.set(x + Math.cos(this.look) * 0.05, 0.13, y + Math.sin(this.look) * 0.05)
    this.eye.lookAt(x + Math.cos(this.look) * 4, 0.62, y + Math.sin(this.look) * 4)
  }

  draw(dt, now) {
    const { x, y } = this.pose,
      late = Math.min(0.5, (now - (this.before ?? now)) / 1000) // `dt` is cut short after a slow picture, but the robot is not
    this.before = now
    this.light?.step()
    this._pace(dt)
    this._actors(dt, now)
    const px = this.focus.x,
      pz = this.focus.z,
      k = 1 - Math.exp(-late * (2.2 + 2.5 * Math.hypot(x - px, y - pz))) // unhurried, unless the robot is getting away
    this.focus.x += (x - this.focus.x) * k
    this.focus.z += (y - this.focus.z) * k
    if (this.flag.visible) {
      const s = still.matches ? 1 : 1 + 0.12 * Math.sin(now / 260)
      this.flag.scale.set(s, 1, s)
    }
    const eye = this.view === 'eye'
    if (eye) this._gaze(dt)
    else {
      const f = this.flight
      if (f) {
        const t = Math.min(1, (now - f.t0) / f.ms),
          e = ease(t)
        if (this.view === 'follow') f.to.target.set(this.focus.x, this.chest, this.focus.z)
        this._place({
          target: f.from.target.clone().lerp(f.to.target, e),
          polar: f.from.polar + (f.to.polar - f.from.polar) * e,
          azimuth: f.from.azimuth + (f.to.azimuth - f.from.azimuth) * e,
          d: f.from.d + (f.to.d - f.from.d) * e
        })
        if (t === 1) this.flight = null
      } else if (this.view === 'follow') {
        const v = new THREE.Vector3(this.focus.x - px, 0, this.focus.z - pz)
        this.camera.position.add(v)
        this.controls.target.add(v)
      }
      this.controls.update(dt)
      const { azimuth, polar } = this._now(),
        all = this.cut.uAll
      all.value += ((this.view === 'whole' ? 1 : 0) - all.value) * (still.matches ? 1 : 1 - Math.exp(-dt * 4))
      this._slice(polar, azimuth)
    }
    this._fine(eye ? 2 : this.camera.position.distanceTo(this.controls.target), this.h, this.dpr)
    this.fan.material.uniforms.k.value = eye ? 0.35 : 1 // seen from the floor it would colour everything
    if (eye) this.cut.uCut.value = 0
    if (eye) this.labels.group.visible = false
    else this.labels.place(this.camera, this.w, this.h, this.view === 'follow')
    const far = this.camera.position.distanceTo(new THREE.Vector3(x, 0, y)),
      r = far * 0.0135
    this.halo.visible = !eye && far > 13 && !this.dust.uAsk.value
    this.halo.position.set(x, 0.05, y)
    this.halo.scale.set(r, 1, r)
    this.lid.visible = eye
    this.mat.visible = !eye
    this.robot.visible = !eye || !!this.hands
    this.gl.setClearColor(eye ? 0xcfdfe6 : 0x1d5746)
    this.gl.render(this.scene, eye ? this.eye : this.camera)
  }
}
