// Daylight for a model that stands still. Instead of lighting it in every frame, the graphics card looks at it once from many
// points of the sky, notes what each spot can see, and keeps the average in a light map: soft shadows that cost nothing later.
// The map holds two numbers: red is how much sky a spot sees, green how much of the sun.
import * as THREE from 'three'

const ROUNDS = 56, // each round takes in three pieces of the sky and one of the sun
  WIDE = 0.07, // the sun's radius seen from here, much larger than the real one: a hazy day
  SKYLINE = [0.8, 1.8] // only what is lower than this throws shadows: rooms between full walls would be dark as wells
export const SUN = new THREE.Vector3(-0.72, 1.2, 0.3).normalize()

/** GLSL: the colour of the light on a spot, from its two numbers and the way it faces. */
export const LIGHT = `
vec3 daylight(vec2 see, vec3 n) {
  float sky = see.r / mix(1.0, see.r, 0.35), up = max(n.y, 0.0);
  return see.g * vec3(0.46, 0.41, 0.33) + sky * vec3(0.34, 0.365, 0.39) + vec3(0.36, 0.35, 0.33) * mix(0.76, 0.3, up) * (1.0 + 0.8 * sqrt(sky));
}`

export class Daylight {
  /**
   * @param casters    geometries that throw shadows
   * @param receivers  geometries with a `fill` attribute (see Kit.finish)
   * @param box        [x0, y0, z0, x1, y1, z1] around everything that throws shadows
   * @param size       [width, height] of the light map
   */
  constructor(gl, { casters, receivers, box, size }) {
    this.gl = gl
    this.box = box
    this.round = 0
    this.map = new THREE.WebGLRenderTarget(...size, {
      format: THREE.RGFormat,
      // Some old phones cannot draw into fine numbers. There the shadows show faint steps.
      type: ['EXT_color_buffer_float', 'EXT_color_buffer_half_float'].some((e) => gl.extensions.has(e))
        ? THREE.HalfFloatType
        : THREE.UnsignedByteType,
      depthBuffer: false
    })
    this.eyes = [0, 1, 2, 3].map(() => new THREE.OrthographicCamera())
    this.uniforms = {
      uDepth: { value: null },
      uFrom: { value: [0, 1, 2, 3].map(() => new THREE.Matrix4()) },
      uDir: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) },
      uShare: { value: 1 }
    }
    const shape = new THREE.ShaderMaterial({
        uniforms: { uTop: (this.top = { value: 0 }) },
        colorWrite: false,
        side: THREE.DoubleSide,
        vertexShader: `varying float h;
#ifdef SINKS
attribute vec4 stand;
#endif
void main() {
  h = position.y;
  #ifdef SINKS
  if (length(stand.zw) < 1.5) h *= 2.5; // inner walls are mostly seen sunk, and so is their shadow
  #endif
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}`,
        fragmentShader:
          'varying float h; uniform float uTop; void main() { if (h > uTop) discard; gl_FragColor = vec4(1.0); }'
      }),
      paint = new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        side: THREE.DoubleSide,
        vertexShader: `attribute vec2 fill; varying vec3 p; varying vec3 n;
void main() { p = position; n = normal; gl_Position = vec4(fill * 2.0 - 1.0, 0.0, 1.0); }`,
        // uDir.xyz points at the light, uDir.w is the size of a shadow pixel in metres.
        fragmentShader: `varying vec3 p; varying vec3 n; uniform highp sampler2D uDepth; uniform mat4 uFrom[4]; uniform vec4 uDir[4]; uniform float uShare;
float seen(mat4 from, vec4 dir, vec2 tile, vec3 m) {
  vec3 q = (from * vec4(p + m * (dir.w * 1.1 + 0.002), 1.0)).xyz * 0.5 + 0.5;
  return step(q.z, texture2D(uDepth, (clamp(q.xy, 0.0, 1.0) + tile) * 0.5).r) * max(0.0, dot(m, dir.xyz));
}
void main() {
  vec3 m = normalize(n); float sky = 0.0;
  sky += seen(uFrom[0], uDir[0], vec2(0.0, 0.0), m);
  sky += seen(uFrom[1], uDir[1], vec2(1.0, 0.0), m);
  sky += seen(uFrom[2], uDir[2], vec2(0.0, 1.0), m);
  gl_FragColor = vec4(sky / 1.5, seen(uFrom[3], uDir[3], vec2(1.0, 1.0), m) / ${SUN.y.toFixed(4)}, 0.0, uShare);
}`
      })
    const sinks = shape.clone()
    sinks.uniforms = shape.uniforms
    sinks.defines = { SINKS: 1 }
    const scene = (geometries, look) => {
      const s = new THREE.Scene()
      for (const g of geometries) {
        const o = new THREE.Mesh(g, look(g))
        o.frustumCulled = false
        s.add(o)
      }
      s.matrixWorldAutoUpdate = false
      return s
    }
    this.casters = scene(casters, (g) => (g.attributes.stand ? sinks : shape))
    // The same geometries again, but with what they leave out when they are drawn (see Kit.finish).
    const all = receivers.map(({ attributes, index }) =>
      Object.assign(new THREE.BufferGeometry(), { attributes, index })
    )
    this.receivers = scene(all, () => paint)
    this.still = new THREE.Camera()
  }

  get done() {
    return this.round >= ROUNDS
  }

  /** One round more. The picture is good after a few and only gets smoother. */
  step() {
    if (this.done) return
    const { gl, uniforms: U } = this,
      auto = gl.autoClear,
      target = gl.getRenderTarget()
    this.shade ??= this._shade()
    this.top.value = SKYLINE[0] + (SKYLINE[1] - SKYLINE[0]) * ((this.round * 0.618) % 1) // a different one each time leaves no line on walls
    gl.autoClear = false
    gl.setRenderTarget(this.shade)
    gl.clear()
    this.eyes.forEach((eye, k) => {
      const dir = k < 3 ? skyward(this.round * 3 + k) : sunward(this.round)
      U.uDir.value[k].set(...dir, this._aim(eye, dir))
      U.uFrom.value[k].multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse)
      const s = this.shade.width / 2
      this.shade.viewport.set((k % 2) * s, k > 1 ? s : 0, s, s)
      gl.setRenderTarget(this.shade)
      gl.render(this.casters, eye)
    })
    U.uDepth.value = this.shade.depthTexture
    U.uShare.value = 1 / ++this.round // a running average
    gl.setRenderTarget(this.map)
    gl.render(this.receivers, this.still)
    gl.setRenderTarget(target)
    gl.autoClear = auto
    if (this.done) this._tidy()
  }

  finish() {
    while (!this.done) this.step()
  }

  /** After the browser took the graphics card away and gave it back, the map is empty. */
  again() {
    this.round = 0
  }

  // Puts a camera far out in the sky, looking at the whole model. Returns how many metres one of its pixels covers.
  _aim(eye, dir) {
    const [x0, y0, z0, x1, y1, z1] = this.box,
      d = new THREE.Vector3(...dir),
      r = Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + 0.1
    eye.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
    eye.up.set(0, Math.abs(d.y) > 0.99 ? 0 : 1, Math.abs(d.y) > 0.99 ? 1 : 0)
    eye.lookAt(eye.position.clone().sub(d))
    eye.position.addScaledVector(d, r)
    eye.updateMatrixWorld()
    let w = 0,
      h = 0
    const p = new THREE.Vector3()
    for (const x of [x0, x1])
      for (const y of [y0, y1])
        for (const z of [z0, z1]) {
          p.set(x, y, z).applyMatrix4(eye.matrixWorldInverse)
          w = Math.max(w, Math.abs(p.x))
          h = Math.max(h, Math.abs(p.y))
        }
    Object.assign(eye, { left: -w - 0.05, right: w + 0.05, bottom: -h - 0.05, top: h + 0.05, near: 0, far: 2 * r })
    eye.updateProjectionMatrix()
    return (2 * Math.max(w, h) + 0.1) / (this.shade.width / 2)
  }

  _shade() {
    const size = Math.min(this.gl.capabilities.maxTextureSize, this.map.width > 1600 ? 3072 : 2048),
      depth = new THREE.DepthTexture(size, size, THREE.UnsignedIntType)
    return new THREE.WebGLRenderTarget(size, size, {
      format: THREE.RedFormat,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      generateMipmaps: false,
      depthTexture: depth
    })
  }

  _tidy() {
    this.shade?.depthTexture.dispose()
    this.shade?.dispose()
    this.shade = null
    this.uniforms.uDepth.value = null
  }

  dispose() {
    this._tidy()
    this.map.dispose()
    for (const s of [this.casters, this.receivers]) for (const o of s.children) o.material.dispose()
    for (const o of this.receivers.children) o.geometry.dispose()
  }
}

// Points spread evenly over the sky, taken in a jumping order so that any few of them already cover all of it.
function skyward(i) {
  const n = ROUNDS * 3,
    k = (i * 73) % n,
    y = 1 - (k + 0.5) / n,
    a = k * 2.39996,
    r = Math.sqrt(1 - y * y)
  return [Math.cos(a) * r, y, Math.sin(a) * r]
}
function sunward(i) {
  const k = (i * 17) % ROUNDS,
    r = WIDE * Math.sqrt((k + 0.5) / ROUNDS),
    a = k * 2.39996,
    side = new THREE.Vector3(0, 1, 0).cross(SUN).normalize(),
    up = SUN.clone().cross(side)
  return SUN.clone()
    .addScaledVector(side, Math.cos(a) * r)
    .addScaledVector(up, Math.sin(a) * r)
    .normalize()
    .toArray()
}
