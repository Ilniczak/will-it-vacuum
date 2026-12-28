// The flat as a scene for MuJoCo, with a small vacuum in its dock: two driven wheels and a ring of range finders.
import { ROBOT } from '../../spec.js'
import { label } from '../plan.js'
import { body, inertia } from './vacuum.js'
import { esc, num, nums, rgba } from './xml.js'

const RAYS = 36
const LOOK = 'contype="0" conaffinity="0"' // seen by eyes and lasers, touched by nothing

const shape = ({ size, at, yaw = 0, lying, color, clear, look }, name) =>
  `<geom${name ? ` name="${name}"` : ''} type="${size.length === 3 ? 'box' : 'cylinder'}" size="${nums(size.length === 3 ? size.map((v) => v / 2) : [size[0], size[1] / 2])}" pos="${nums(at)}"` +
  `${lying ? ` euler="${num(Math.PI / 2)} 0 0"` : num(yaw) !== '0' ? ` euler="0 0 ${num(yaw)}"` : ''} rgba="${rgba(color, clear ? 0.3 : 1)}"${look ? ' class="look"' : ''}/>`

const thing = ({ name, at, yaw, parts }) =>
  `    <body name="${name}" pos="${nums(at, 0)}"${num(yaw) !== '0' ? ` euler="0 0 ${num(yaw)}"` : ''}>
${parts.map((q) => `      ${shape(q)}`).join('\n')}
    </body>`

function vacuum(spec, start) {
  const b = body(spec),
    h = spec.height - b.clear,
    I = inertia(b.mass, spec.radius, h),
    at = nums(0, 0, spec.lidarHeight),
    wheel = (side, y) => `      <body name="${side}_wheel" pos="${nums(0, y, b.wheel.r)}">
        <joint name="${side}_wheel" axis="0 1 0" damping="0.001" armature="0.0002"/>
        <geom type="cylinder" size="${nums(b.wheel.r, b.wheel.width / 2)}" euler="${num(Math.PI / 2)} 0 0" mass="0.1" class="tyre"/>
      </body>`,
    ray = (i) => {
      const a = (i / RAYS) * 2 * Math.PI
      return `<site name="ray_${name(i)}" pos="${at}" zaxis="${nums(Math.cos(a), Math.sin(a), 0)}"/>`
    },
    name = (i) => String((i * 360) / RAYS).padStart(3, '0')
  const all = Array.from({ length: RAYS }, (_, i) => i)
  return {
    body: `    <body name="vacuum" pos="${nums(start.x, start.y, 0)}" euler="0 0 ${num(start.yaw)}">
      <freejoint name="vacuum"/>
      <inertial pos="${nums(b.lead, 0, spec.height * 0.4)}" mass="${b.mass}" diaginertia="${[I[0], I[0], I[1]].map((v) => v.toFixed(6)).join(' ')}"/>
      <geom name="shell" type="cylinder" size="${nums(spec.radius, h / 2)}" pos="${nums(0, 0, b.clear + h / 2)}" group="3" mass="0"/>
      <geom type="cylinder" size="${nums(spec.radius, (b.shell - b.clear) / 2)}" pos="${nums(0, 0, (b.shell + b.clear) / 2)}" rgba="${rgba('#e9e6df')}" class="look"/>
      <geom type="cylinder" size="${nums(b.turret, (spec.height - b.shell) / 2)}" pos="${nums(0, 0, (spec.height + b.shell) / 2)}" rgba="${rgba('#ff7d33')}" class="look"/>
      <geom name="caster" type="sphere" size="${num(b.caster.r)}" pos="${nums(b.caster.x, 0, b.caster.r)}" class="caster"/>
      <camera name="eye" pos="${nums(b.turret, 0, spec.lidarHeight + 0.03)}" xyaxes="0 -1 0 0 0 1" fovy="70"/>
      <site name="lidar" pos="${at}"/>
${all.map((i) => `      ${ray(i)}`).join('\n')}
${wheel('left', b.wheel.y)}
${wheel('right', -b.wheel.y)}
    </body>`,
    rest: `  <actuator>
    <!-- Wheel speeds in radians a second. Straight on is the same for both; ${num(b.v / b.wheel.r)} is ${b.v} m/s. -->
    <velocity name="left" joint="left_wheel" kv="0.2" ctrlrange="${nums(-1.25 * (b.v / b.wheel.r), 1.25 * (b.v / b.wheel.r))}" forcerange="-0.5 0.5"/>
    <velocity name="right" joint="right_wheel" kv="0.2" ctrlrange="${nums(-1.25 * (b.v / b.wheel.r), 1.25 * (b.v / b.wheel.r))}" forcerange="-0.5 0.5"/>
  </actuator>

  <sensor>
    <!-- Metres to the nearest surface, -1 when there is none. The number is the angle to the left of straight ahead, in degrees. -->
${all.map((i) => `    <rangefinder name="ray_${name(i)}" site="ray_${name(i)}"/>`).join('\n')}
    <framepos name="position" objtype="site" objname="lidar"/>
    <framequat name="attitude" objtype="site" objname="lidar"/>
    <jointpos name="left_turn" joint="left_wheel"/>
    <jointpos name="right_turn" joint="right_wheel"/>
  </sensor>`
  }
}

export function scene({ name, bounds, rooms, things, start }, spec = ROBOT) {
  const [x0, y0, x1, y1] = bounds,
    cx = (x0 + x1) / 2,
    cy = (y0 + y1) / 2,
    size = Math.max(x1 - x0, y1 - y0),
    robot = vacuum(spec, start)
  return `<?xml version="1.0" encoding="UTF-8"?>
<!-- Made with flatbot. Metres, z up, x to the right on the plan, y up the page. No ceiling, so you can look in. -->
<mujoco model="${esc(label(name)) || 'flat'}">
  <compiler angle="radian"/>
  <option timestep="0.002" integrator="implicitfast"/>
  <statistic center="${nums(cx, cy, 0.5)}" extent="${num(size * 0.75)}"/>
  <visual>
    <headlight ambient="0.33 0.33 0.33" diffuse="0.2 0.2 0.2" specular="0 0 0"/>
    <global azimuth="60" elevation="-55" offwidth="1920" offheight="1080"/>
    <map znear="0.005" zfar="8" shadowclip="2"/>
    <quality shadowsize="8192"/>
    <rgba rangefinder="1 0.49 0.2 0.5"/>
  </visual>

  <default>
    <geom solref="0.005 1"/>
    <default class="look"><geom ${LOOK}/></default>
    <default class="tyre"><geom rgba="0.17 0.18 0.18 1" friction="1 0.005 0.0001"/></default>
    <default class="caster"><geom condim="1" mass="0" rgba="0.17 0.18 0.18 1" priority="1"/></default>
    <site size="0.004" group="4"/>
  </default>

  <asset>
    <texture type="skybox" builtin="gradient" rgb1="0.16 0.42 0.34" rgb2="0.06 0.2 0.16" width="64" height="384"/>
  </asset>

  <worldbody>
    <light directional="true" pos="${nums(cx, cy, 6)}" dir="0.35 0.3 -0.9" diffuse="0.5 0.48 0.45" specular="0.05 0.05 0.05"/>
    <camera name="plan" pos="${nums(cx, cy, 1.35 * size + 2)}" fovy="45"/>
    <geom name="ground" type="plane" size="0 0 0.1" group="3"/>
    <geom type="box" size="${nums((x1 - x0) / 2 + 2, (y1 - y0) / 2 + 2, 0.005)}" pos="${nums(cx, cy, -0.015)}" rgba="${rgba('#1d5746')}" class="look"/>
${rooms.flatMap((r) => r.rects.map((q) => `    ${shape({ size: [...q.size, 0.004], at: [...q.at, -0.002], color: r.color, look: true })}`)).join('\n')}
${things.map(thing).join('\n')}

${robot.body}
  </worldbody>

${robot.rest}
</mujoco>
`
}
