// The materials of the model: paper, wood and cloth in baked daylight, floors under dust, and walls that sink out of the way.
// Nothing is cut away pixel by pixel. What is in the way sinks as a whole, corner by corner of its shape, so its edges stay clean.
import * as THREE from 'three'
import { LIGHT } from './daylight.js'
import { CLOTH, EDGE, GLOW, WOOD, dice } from './kit.js'

/**
 * GLSL: how far a wall or a tall thing has sunk, from 0 to 1. `stand` is a place on it and the way it faces: 1 long for what stands
 * inside the flat, 2 long and outwards for the outer walls and what leans on them. Those stand only where you see them from inside.
 * The others sink when they are between the viewer and the robot (uC), or all of them when the whole flat should be open (uAll = 1).
 */
const SINK = `
uniform vec2 uC; uniform vec2 uDir; uniform float uAll; uniform float uCut; uniform float uFull;
float sunk(vec4 stand) {
  float l = length(stand.zw), to = dot(stand.zw, uDir) / l, beyond = smoothstep(-0.3, 0.3, dot(stand.xy - uC, stand.zw / l));
  if (l > 1.5) return uCut * smoothstep(-0.3, -0.1, to) * max(beyond, uAll);
  return uCut * max(uAll, beyond * smoothstep(0.0, 0.2, to) + (1.0 - beyond) * smoothstep(0.0, 0.2, -to));
}`

/**
 * GLSL for the floor: dust where the robot has not been, a faint nap where it has, stripes where it cannot go. And, once somebody asks why
 * some of it is still dirty, a dark floor with those places in the colours of uWhy.
 */
export const DUST = `
uniform sampler2D uTrail; uniform sampler2D uBlocked; uniform vec4 uGrid; uniform vec4 uFine; uniform float uHatch;
uniform sampler2D uWhy; uniform float uAsk;
vec3 hatched(vec3 c, vec3 p) {
  float no = texture2D(uBlocked, (p.xz - uFine.xy) / uFine.zw).r * uHatch * (1.0 - uAsk), w = fwidth(p.x + p.z) * 0.75, s = abs(fract((p.x + p.z) / 0.2) - 0.5) * 0.2;
  c = mix(c, vec3(1.0, 0.2, 0.034), smoothstep(0.35, 0.65, no) * mix(0.16, 0.9, 1.0 - smoothstep(0.014 - w * 0.5, 0.014 + w, s)));
  if (uAsk == 0.0) return c;
  vec4 why = texture2D(uWhy, (p.xz - uGrid.xy) / uGrid.zw);
  return mix(c, vec3(0.011, 0.06, 0.042) * (0.6 + dot(c, vec3(0.6, 1.0, 0.3))) * (1.0 - why.a) + why.rgb, uAsk);
}`

// `see` is read per pixel at a spot that is certainly on the sheet (centroid): next to it in the light map lies something else.
// What is above the cut comes down to it, so the top of a wall is still its top, only lower. Things that start above it are gone.
const VERTEX = `
attribute vec4 tone; attribute vec2 grain; attribute vec2 see;
varying vec3 vW; varying vec3 vN; varying vec4 vTone; varying vec2 vGrain; centroid varying vec2 vSee;
#ifdef SINKS
attribute vec4 stand; attribute vec4 rise;
${SINK}
#endif
void main() {
  vW = position; vN = normal; vGrain = grain; vSee = see;
  vTone = vec4(pow(tone.rgb, vec3(2.2)), floor(tone.a * 255.0 / 32.0 + 0.5));
  #ifdef SINKS
  float cut = mix(uFull, rise.w, sunk(stand)), over = max(0.0, vW.y - cut);
  vW.y = min(vW.y, cut); vSee -= rise.xy * over;
  if (over > 0.0 && normal.y > 0.5) vTone.a = ${EDGE.toFixed(1)};
  if (rise.z > cut) vW = vec3(0.0, -9.0, 0.0);
  #endif
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`
const HEAD = `
varying vec3 vW; varying vec3 vN; varying vec4 vTone; varying vec2 vGrain; centroid varying vec2 vSee;
uniform sampler2D uLight; uniform sampler2D uGrain;
${LIGHT}`

// Three textures in one small sheet that repeats. Red: fibres, long along one axis; that is wood grain, and laid crosswise, small,
// it is cloth and paper. Green: soft clouds. Blue: specks. Together those two are dust.
const N = 256
let fibres
function grainOf(sharp) {
  if (!fibres) {
    const c = (fibres = document.createElement('canvas')),
      x = c.getContext('2d', { willReadFrequently: true }),
      rnd = dice(9)
    c.width = c.height = N
    x.fillStyle = 'rgb(128 128 128)'
    x.fillRect(0, 0, N, N)
    for (let i = 0; i < 900; i++) {
      const px = rnd() * N,
        py = rnd() * N,
        l = 40 + rnd() * 150,
        v = rnd() > 0.5 ? 255 : 0,
        w = 0.6 + rnd() * 2.4
      x.fillStyle = `rgb(${v} ${v} ${v} / ${0.04 + rnd() * 0.12})`
      for (const d of [0, -N]) x.fillRect(px, py + d, w, l)
    }
    const img = x.getImageData(0, 0, N, N),
      soft = [8, 16, 32, 64].map((cells) => {
        const v = Array.from({ length: cells * cells }, rnd),
          at = (i, j) => v[(j % cells) * cells + (i % cells)],
          ease = (t) => t * t * (3 - 2 * t)
        return (px, py) => {
          const a = (px / N) * cells,
            b = (py / N) * cells,
            i = Math.floor(a),
            j = Math.floor(b),
            u = ease(a - i),
            w = ease(b - j)
          return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - w) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * w
        }
      })
    for (let k = 0; k < N * N; k++) {
      const px = k % N,
        py = Math.floor(k / N)
      img.data[k * 4 + 1] = 255 * soft.reduce((s, f, o) => s + f(px, py) * [0.4, 0.3, 0.2, 0.1][o], 0)
      img.data[k * 4 + 2] = 255 * rnd()
    }
    x.putImageData(img, 0, 0)
  }
  const t = new THREE.CanvasTexture(fibres)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = sharp
  return t
}

/**
 * @param shared  { cut, dust }: the scene's uniforms
 * @param light   the light map
 * @returns materials by what they are for: `solid()` for everything that stands, `floor(map, size)` for each floor type
 */
export function papers({ cut, dust }, light, sharp) {
  const common = { ...cut, uLight: { value: light }, uGrain: { value: grainOf(sharp) } }
  /** @param sinks  can it get out of the way,  @param both  is it seen from both sides */
  const solid = (sinks, both) =>
    new THREE.ShaderMaterial({
      uniforms: common,
      defines: sinks ? { SINKS: 1 } : {},
      side: both ? THREE.DoubleSide : THREE.FrontSide,
      vertexShader: VERTEX,
      fragmentShader: `${HEAD}
void main() {
  float kind = floor(vTone.a + 0.5);
  vec3 c = vTone.rgb;
  if (kind == ${WOOD.toFixed(1)}) c *= 0.62 + 0.76 * texture2D(uGrain, vGrain * vec2(3.2, 0.42)).r;
  else if (kind == ${CLOTH.toFixed(1)}) c *= 0.8 + 0.2 * (texture2D(uGrain, vGrain * 7.0).r + texture2D(uGrain, vGrain.yx * 7.0).r);
  else c *= 0.95 + 0.05 * (texture2D(uGrain, vGrain * 2.3).r + texture2D(uGrain, vGrain.yx * 2.3).r);
  vec3 day = daylight(kind == ${EDGE.toFixed(1)} ? vec2(0.9, 0.7 * max(vN.y, 0.0) + 0.1) : texture2D(uLight, vSee).rg, normalize(vN));
  c *= kind == ${GLOW.toFixed(1)} ? 0.72 + 0.32 * day : day;
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`
    })
  const floor = (map, size) =>
    new THREE.ShaderMaterial({
      uniforms: { ...common, ...dust, uMap: { value: map }, uSize: { value: size } },
      defines: map ? { MAP: 1 } : {},
      vertexShader: VERTEX,
      fragmentShader: `${HEAD}
${DUST}
uniform sampler2D uMap; uniform float uSize;
void main() {
  vec3 c = vTone.rgb;
  #ifdef MAP
  c *= texture2D(uMap, vW.xz / uSize).rgb;
  #else
  c *= 0.72 + 0.28 * (texture2D(uGrain, vGrain * 5.0).r + texture2D(uGrain, vGrain.yx * 5.0).r);
  #endif
  vec4 tr = texture2D(uTrail, (vW.xz - uGrid.xy) / uGrid.zw);
  float l = dot(c, vec3(0.3, 0.59, 0.11)), fluff = texture2D(uGrain, vW.xz * 0.45).g - 0.5 + 0.3 * (texture2D(uGrain, vW.xz * 1.3).b - 0.5);
  vec3 dusty = mix(mix(vec3(l), c, 0.45), vec3(0.64, 0.61, 0.56), 0.5) * (0.98 + 0.42 * fluff);
  c = mix(dusty, c * (0.97 + 0.12 * tr.g), tr.r);
  gl_FragColor = vec4(hatched(c * daylight(texture2D(uLight, vSee).rg, vec3(0.0, 1.0, 0.0)), vW), 1.0);
  #include <colorspace_fragment>
}`
    })
  const glass = new THREE.ShaderMaterial({
    uniforms: cut,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `attribute vec4 stand; attribute vec2 foot;
${SINK}
void main() {
  float top = mix(uFull, foot.y, sunk(stand));
  gl_Position = foot.x > top ? vec4(0.0, 0.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(position.x, min(position.y, top), position.z, 1.0);
}`,
    fragmentShader: `void main() {
  gl_FragColor = vec4(0.72, 0.84, 0.83, 0.38);
  #include <colorspace_fragment>
}`
  })
  return { solid, floor, glass, grain: common.uGrain.value }
}
