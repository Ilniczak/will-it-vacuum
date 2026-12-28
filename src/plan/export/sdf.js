// The flat as a world for Gazebo (gz sim, Harmonic and newer), and a small vacuum to put in it.
import { ROBOT } from '../../spec.js'
import { label } from '../plan.js'
import { body, inertia } from './vacuum.js'
import { esc, light, num, nums } from './xml.js'

const tag = (name, text) => `<${name}>${text}</${name}>`

const geometry = ({ size }) =>
  tag(
    'geometry',
    size.length === 3
      ? tag('box', tag('size', nums(size)))
      : tag('cylinder', tag('radius', num(size[0])) + tag('length', num(size[1])))
  )

const pose = ({ at, yaw = 0, lying }) => tag('pose', nums(at, lying ? Math.PI / 2 : 0, 0, yaw))

const material = (color) =>
  tag('material', tag('ambient', light(color)) + tag('diffuse', light(color)) + tag('specular', '0.05 0.05 0.05 1'))

const visual = (q, name) =>
  `        <visual name="${name}">
          ${pose(q)}
          ${geometry(q)}
          ${material(q.color)}${q.clear ? '\n          <transparency>0.7</transparency>' : ''}
        </visual>\n`

const collision = (q, name) =>
  `        <collision name="${name}">
          ${pose(q)}
          ${geometry(q)}
        </collision>\n`

const still = ({ name, at, yaw }, inner) =>
  `    <model name="${name}">
      <static>true</static>
      ${tag('pose', nums(at, 0, 0, 0, yaw))}
      <link name="link">
${inner}      </link>
    </model>\n`

const thing = (t) =>
  still(t, t.parts.map((q, i) => (q.look ? '' : collision(q, `touch_${i + 1}`)) + visual(q, `look_${i + 1}`)).join(''))

/** One endless ground to stand on. The floors are only for the eye: their tops lie exactly at 0, the ground is drawn just below. */
const ground = ({ rooms, bounds: [x0, y0, x1, y1] }) =>
  still(
    { name: 'ground', at: [0, 0], yaw: 0 },
    `        <collision name="touch">
          <geometry><plane><normal>0 0 1</normal><size>100 100</size></plane></geometry>
        </collision>
        <visual name="look">
          ${tag('pose', nums((x0 + x1) / 2, (y0 + y1) / 2, -0.01, 0, 0, 0))}
          <geometry><plane><normal>0 0 1</normal>${tag('size', nums(x1 - x0 + 6, y1 - y0 + 6))}</plane></geometry>
          ${material('#17493a')}
        </visual>\n` +
      rooms
        .map((r, i) =>
          r.rects
            .map((q, k) =>
              visual({ size: [...q.size, 0.004], at: [...q.at, -0.002], color: r.color }, `room_${i + 1}_${k + 1}`)
            )
            .join('')
        )
        .join('')
  )

// Gazebo opens a world from a fixed spot that shows a flat from its corner. The only way to say where to look from is to list the
// parts of the window as well; these are the usual ones.
function window({ bounds: [x0, y0, x1, y1], height }) {
  const props = (list) =>
    Object.entries(list)
      .map(
        ([k, v]) =>
          `<property type="${{ boolean: 'bool', number: 'double' }[typeof v] || 'string'}" key="${k}">${v}</property>`
      )
      .join('')
  const plugin = (file, title, look, rest = '') =>
    `      <plugin filename="${file}" name="${title}"><gz-gui><title>${title}</title>${props({ showTitleBar: false, ...look })}</gz-gui>${rest}</plugin>`
  const unseen = { resizable: false, width: 5, height: 5, state: 'floating' },
    pitch = 1.1,
    away = Math.max(x1 - x0, 1.4 * (y1 - y0)) * 0.62 + height,
    pose = nums((x0 + x1) / 2, (y0 + y1) / 2 - Math.cos(pitch) * away, Math.sin(pitch) * away, 0, pitch, Math.PI / 2)
  return `    <gui fullscreen="false">
${[
  plugin(
    'MinimalScene',
    '3D View',
    { state: 'docked' },
    `<engine>ogre2</engine><scene>scene</scene>${tag('camera_pose', pose)}`
  ),
  ...[
    ['EntityContextMenuPlugin', 'Entity context menu'],
    ['GzSceneManager', 'Scene Manager'],
    ['InteractiveViewControl', 'Interactive view control'],
    ['CameraTracking', 'Camera Tracking'],
    ['MarkerManager', 'Marker manager'],
    ['SelectEntities', 'Select Entities'],
    ['Spawn', 'Spawn Entities'],
    ['VisualizationCapabilities', 'Visualization Capabilities']
  ].map(([file, title]) => plugin(file, title, unseen)),
  plugin(
    'WorldControl',
    'World control',
    { resizable: false, width: 180, height: 72, z: 1, state: 'floating' },
    '<play_pause>true</play_pause><step>true</step><start_paused>true</start_paused><use_event>true</use_event>'
  ).replace(
    '</gz-gui>',
    '<anchors target="3D View"><line own="left" target="left"/><line own="bottom" target="bottom"/></anchors></gz-gui>'
  ),
  plugin(
    'WorldStats',
    'World stats',
    { resizable: false, width: 290, height: 110, z: 1, state: 'floating' },
    '<sim_time>true</sim_time><real_time>true</real_time><real_time_factor>true</real_time_factor><iterations>true</iterations>'
  ).replace(
    '</gz-gui>',
    '<anchors target="3D View"><line own="right" target="right"/><line own="bottom" target="bottom"/></anchors></gz-gui>'
  ),
  plugin('EntityTree', 'Entity tree', { state: 'docked' }),
  plugin('ComponentInspector', 'Component inspector', { state: 'docked' })
].join('\n')}
    </gui>`
}

export const world = ({ name, rooms, things, start, ...rest }) => `<?xml version="1.0" encoding="UTF-8"?>
<!-- ${esc(label(name)).replaceAll('-', ' ')}. Made with flatbot. Metres, z up, x to the right on the plan, y up the page. No ceiling, so you can look in. -->
<sdf version="1.9">
  <world name="flat">
    <physics name="1ms" type="ignored">
      <max_step_size>0.001</max_step_size>
      <real_time_factor>1</real_time_factor>
    </physics>
    <gravity>0 0 -9.8</gravity>
    <plugin filename="gz-sim-physics-system" name="gz::sim::systems::Physics"/>
    <plugin filename="gz-sim-user-commands-system" name="gz::sim::systems::UserCommands"/>
    <plugin filename="gz-sim-scene-broadcaster-system" name="gz::sim::systems::SceneBroadcaster"/>
    <plugin filename="gz-sim-contact-system" name="gz::sim::systems::Contact"/>
    <plugin filename="gz-sim-imu-system" name="gz::sim::systems::Imu"/>
    <plugin filename="gz-sim-sensors-system" name="gz::sim::systems::Sensors">
      <render_engine>ogre2</render_engine>
    </plugin>
${window(rest)}
    <scene>
      <ambient>0.8 0.8 0.8 1</ambient>
      <background>${light('#1d5746')}</background>
      <grid>false</grid>
      <shadows>true</shadows>
    </scene>
    <light name="sun" type="directional">
      <cast_shadows>true</cast_shadows>
      <pose>0 0 10 0 0 0</pose>
      <diffuse>0.9 0.87 0.8 1</diffuse>
      <specular>0.1 0.1 0.1 1</specular>
      <direction>0.4 0.3 -0.87</direction>
    </light>
${ground({ rooms, ...rest })}${things.map(thing).join('')}  </world>
</sdf>
`

const inertial = (m, at, [ixy, iz]) =>
  `<inertial>
        ${tag('mass', num(m))}
        ${tag('pose', nums(at, 0, 0, 0))}
        <inertia>${tag('ixx', ixy.toFixed(7))}${tag('iyy', ixy.toFixed(7))}${tag('izz', iz.toFixed(7))}<ixy>0</ixy><ixz>0</ixz><iyz>0</iyz></inertia>
      </inertial>`

/** A robot to try the flat with: two driven wheels, a caster, a laser. Listens to /cmd_vel and tells /scan, /odom and /tf. */
export function robot(spec = ROBOT) {
  const b = body(spec),
    h = spec.height - b.clear,
    wheel = (side, y) => `    <link name="${side}_wheel">
      ${tag('pose', nums(0, y, b.wheel.r, -Math.PI / 2, 0, 0))}
      ${inertial(0.1, [0, 0, 0], inertia(0.1, b.wheel.r, b.wheel.width))}
      <collision name="touch">
        ${geometry({ size: [b.wheel.r, b.wheel.width] })}
        <surface><friction><ode><mu>1</mu><mu2>1</mu2></ode></friction></surface>
      </collision>
      <visual name="look">
        ${geometry({ size: [b.wheel.r, b.wheel.width] })}
        ${material('#2b2f2e')}
      </visual>
    </link>
    <joint name="${side}_wheel_joint" type="revolute">
      <parent>base_link</parent>
      <child>${side}_wheel</child>
      <axis><xyz>0 0 1</xyz><limit><effort>1</effort></limit></axis>
    </joint>\n`
  const shell = (r, z0, z1, color, name) => `      <visual name="${name}">
        ${tag('pose', nums(0, 0, (z0 + z1) / 2, 0, 0, 0))}
        ${geometry({ size: [r, z1 - z0] })}
        ${material(color)}
      </visual>\n`
  return `<?xml version="1.0" encoding="UTF-8"?>
<sdf version="1.9">
  <model name="vacuum" canonical_link="base_link">
    <link name="base_link">
      ${inertial(b.mass, [b.lead, 0, spec.height * 0.4], inertia(b.mass, spec.radius, h))}
      <collision name="shell">
        ${tag('pose', nums(0, 0, b.clear + h / 2, 0, 0, 0))}
        ${geometry({ size: [spec.radius, h] })}
      </collision>
      <collision name="caster">
        ${tag('pose', nums(b.caster.x, 0, b.caster.r, 0, 0, 0))}
        <geometry><sphere>${tag('radius', num(b.caster.r))}</sphere></geometry>
        <surface><friction><ode><mu>0</mu><mu2>0</mu2></ode></friction></surface>
      </collision>
${shell(spec.radius, b.clear, b.shell, '#e9e6df', 'body')}${shell(b.turret, b.shell, spec.height, '#ff7d33', 'turret')}      <sensor name="lidar" type="gpu_lidar">
        ${tag('pose', nums(0, 0, spec.lidarHeight, 0, 0, 0))}
        <topic>scan</topic>
        <gz_frame_id>lidar</gz_frame_id>
        ${tag('update_rate', b.hz)}
        <lidar>
          <scan>
            <horizontal><samples>360</samples><resolution>1</resolution><min_angle>0</min_angle><max_angle>6.265732</max_angle></horizontal>
          </scan>
          <range>${tag('min', num(b.turret + 0.005))}${tag('max', b.range)}</range>
          <noise><type>gaussian</type><mean>0</mean><stddev>0.005</stddev></noise>
        </lidar>
      </sensor>
    </link>
${wheel('left', b.wheel.y)}${wheel('right', -b.wheel.y)}    <plugin filename="gz-sim-diff-drive-system" name="gz::sim::systems::DiffDrive">
      <left_joint>left_wheel_joint</left_joint>
      <right_joint>right_wheel_joint</right_joint>
      ${tag('wheel_separation', num(b.track))}
      ${tag('wheel_radius', num(b.wheel.r))}
      ${tag('max_linear_velocity', b.v)}
      ${tag('min_linear_velocity', -b.v)}
      ${tag('max_angular_velocity', b.w)}
      ${tag('min_angular_velocity', -b.w)}
      <max_linear_acceleration>0.8</max_linear_acceleration>
      <min_linear_acceleration>-1.2</min_linear_acceleration>
      <topic>cmd_vel</topic>
      <odom_topic>odom</odom_topic>
      <tf_topic>tf</tf_topic>
      <frame_id>odom</frame_id>
      <child_frame_id>base_footprint</child_frame_id>
      <odom_publish_frequency>30</odom_publish_frequency>
    </plugin>
  </model>
</sdf>
`
}
