// Where the robot believes it is: a thin ring as wide as the robot, lying over it, and in its middle how sure it is of that. Both are drawn
// as they are, without exaggeration. A few centimetres are nothing in a whole flat, so there the ring steps back.
import * as THREE from 'three'

const SURE = 3, // standard deviations: it is almost certain to be inside this ellipse, as far as it can tell
  ROOM = 1.6 // the sheet it is drawn on, in robots: enough for an ellipse that has grown large

export class Belief {
  constructor({ radius, height }) {
    this.uniforms = {
      uR: { value: radius },
      uTh: { value: 0 },
      uE: { value: new THREE.Vector3() }, // half axes and direction of the ellipse
      uShow: { value: 0 }
    }
    const half = radius * ROOM + 0.1
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2 * half, 2 * half).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({
        transparent: true,
        depthTest: false,
        depthWrite: false,
        uniforms: this.uniforms,
        vertexShader:
          'varying vec2 p; void main() { p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        // Everything is as wide as it should be in pixels, however close one looks. A dark edge keeps it readable on a pale floor.
        fragmentShader: `
varying vec2 p; uniform float uR; uniform float uTh; uniform vec3 uE; uniform float uShow;
vec2 line(float far, float half_) { return vec2(1.0 - smoothstep(half_ - 0.5, half_ + 0.5, far), 1.0 - smoothstep(half_ + 0.4, half_ + 1.8, far)); }
void main() {
  float px = max(length(dFdx(p)), length(dFdy(p))), r = length(p);
  vec2 ring = line(abs(r - uR) / px, 1.0), to = vec2(cos(uTh), sin(uTh));
  float along = clamp(dot(p, to), uR * 0.72, uR);
  vec2 nose = line(distance(p, to * along) / px, 1.0);
  vec2 e = max(uE.xy, vec2(2.2 * px)), q = vec2(dot(p, vec2(cos(uE.z), sin(uE.z))), dot(p, vec2(-sin(uE.z), cos(uE.z))));
  float k = length(q / e), inside = 1.0 - smoothstep(0.0, 1.0, (k - 1.0) / max(fwidth(k), 1e-4)), rim = 1.0 - smoothstep(0.0, 1.4, abs(k - 1.0) / max(fwidth(k), 1e-4));
  float small = smoothstep(9.0, 4.0, min(e.x, e.y) / px); // a dot is filled, a large ellipse lets the robot shine through
  float white = max(max(ring.x, nose.x), max(inside * mix(0.3, 1.0, small), rim)), dark = max(ring.y, nose.y) * 0.45;
  gl_FragColor = vec4(mix(vec3(0.004, 0.02, 0.014), vec3(0.86, 0.91, 0.86), white / max(white + dark * (1.0 - white), 1e-4)), (white + dark * (1.0 - white)) * uShow);
  #include <colorspace_fragment>
}`
      })
    )
    // Level with the rim of the robot: on the floor below it, it would seem to be somewhere else from the side.
    this.mesh.position.y = height * 0.85
    this.mesh.renderOrder = 10
    this.mesh.visible = false
  }

  /** @param at  { x, y, th } on its map, or null for a robot that is never wrong */
  stand(at) {
    this.at = at
    if (!at) return
    this.mesh.position.x = at.x
    this.mesh.position.z = at.y
    this.uniforms.uTh.value = at.th
  }

  /** @param doubt  { long, short, turn } one standard deviation, or null if the robot cannot say */
  doubt(doubt) {
    this.uniforms.uE.value.set(SURE * (doubt?.long || 0), SURE * (doubt?.short || 0), doubt?.turn || 0)
  }

  /** @param show  0 to 1 */
  show(show) {
    this.uniforms.uShow.value = show
    this.mesh.visible = !!this.at && show > 0.01
  }

  dispose() {
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}
