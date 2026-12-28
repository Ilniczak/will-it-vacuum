// The notes that travel with the files: what is what, and the commands that open it.
import { num } from './xml.js'

const FRAME = `Frame: metres, z up, x to the right on the plan, y up the page. A point [x, y] of the plan is (x, -y) here. The origin is the
plan's [0, 0], on the floor. The world, the map and the MuJoCo scene of one flat share it.`

const start = ({ x, y, yaw }) => ({
  x: num(x),
  y: num(y),
  yaw: num(yaw),
  z: num(Math.sin(yaw / 2)),
  w: num(Math.cos(yaw / 2))
})

export function gazebo(b, spec) {
  const s = start(b.start)
  return `The flat for Gazebo
===================

flat.sdf     the world: walls with their openings, floors, furniture, light. Every piece of furniture is a model of its own.
vacuum.sdf   a small robot to try it with: two driven wheels and a laser ${num(spec.lidarHeight * 100)} cm above the floor. Leave it out if you have your own.

For gz sim 8 (Harmonic) or newer.

Open the world:

    gz sim flat.sdf

Put the vacuum into its dock (another terminal, same folder):

    gz service -s /world/flat/create --reqtype gz.msgs.EntityFactory --reptype gz.msgs.Boolean --timeout 5000 \\
      --req "sdf_filename: '$PWD/vacuum.sdf', pose: {position: {x: ${s.x}, y: ${s.y}}, orientation: {z: ${s.z}, w: ${s.w}}}"

Press play in the window, then drive:

    gz topic -t /cmd_vel -m gz.msgs.Twist -p 'linear: {x: 0.2}'
    gz topic -e -t /scan

It listens to /cmd_vel and tells /scan, /odom and /tf. Without a screen: gz sim -s -r --headless-rendering flat.sdf

With ROS 2:

    ros2 run ros_gz_bridge parameter_bridge /clock@rosgraph_msgs/msg/Clock[gz.msgs.Clock \\
      /scan@sensor_msgs/msg/LaserScan[gz.msgs.LaserScan /odom@nav_msgs/msg/Odometry[gz.msgs.Odometry \\
      /tf@tf2_msgs/msg/TFMessage[gz.msgs.Pose_V /cmd_vel@geometry_msgs/msg/Twist]gz.msgs.Twist

The matching map for nav2 is the ROS 2 export of the same flat.

${FRAME}
Doors inside the flat stand open and are left out, the front door is shut. Rugs are only for the eye. There is no ceiling.
`
}

export function ros2(b, spec, low) {
  const s = start(b.start)
  return `The flat as a map for ROS 2
===========================

flat.yaml, flat.pgm   what a laser ${num(spec.lidarHeight * 100)} cm above the floor meets, in 5 cm squares. Outside the flat is unknown.

See it (three terminals, this folder; in rviz2 add a Map on /map with durability Transient Local):

    ros2 run nav2_map_server map_server --ros-args -p yaml_filename:=$PWD/flat.yaml
    ros2 run nav2_util lifecycle_bringup map_server
    rviz2

Find your robot on it with AMCL (this brings a map server of its own, so stop the one above first):

    ros2 launch nav2_bringup localization_launch.py map:=$PWD/flat.yaml use_sim_time:=true

    ros2 topic pub --once /initialpose geometry_msgs/msg/PoseWithCovarianceStamped \\
      "{header: {frame_id: map}, pose: {pose: {position: {x: ${s.x}, y: ${s.y}}, orientation: {z: ${s.z}, w: ${s.w}}}}}"

That is the dock, facing the room (yaw ${s.yaw}). Leave out use_sim_time on a real robot.

The vacuum from the Gazebo export has its laser in the frame "lidar". Tell ROS where that is:

    ros2 run tf2_ros static_transform_publisher --frame-id base_footprint --child-frame-id base_link
    ros2 run tf2_ros static_transform_publisher --z ${num(spec.lidarHeight)} --frame-id base_link --child-frame-id lidar

${FRAME}
${
  low.length
    ? `
The laser sees under these pieces, but the robot is too tall for them (${num(spec.height * 100)} cm). Mark them in a keepout zone: ${low.join(', ')}.
`
    : ''
}`
}

export function mujoco(b, spec) {
  return `The flat for MuJoCo
===================

flat.xml   the scene, with a small vacuum in its dock: two driven wheels, 36 range finders ${num(spec.lidarHeight * 100)} cm above the floor
drive.py   lets the vacuum wander about, turning away from whatever is near

    pip install mujoco
    python drive.py                             (on a Mac: mjpython drive.py)

Or open the scene and drive with the two sliders under "Control":

    python -m mujoco.viewer --mjcf=flat.xml

data.ctrl is [left, right], the wheel speeds in rad/s. data.sensor("ray_090").data is the distance to the left of the robot, -1 when
nothing is there. For more rays use mujoco.mj_multiRay.

${FRAME}
Doors inside the flat stand open and are left out, the front door is shut. Rugs are only for the eye. There is no ceiling.
`
}

export const drive = `"""Lets the vacuum wander about the flat: straight on while there is room ahead, otherwise a turn to the freer side."""
import pathlib
import time

import mujoco
import mujoco.viewer

RADIUS, WHEEL, HALF_TRACK = %RADIUS%, %WHEEL%, %TRACK%
ANGLES = range(0, 360, 10)


def brain(ranges, turning):
    """ranges: angle in degrees (0 ahead, 90 left) -> metres. Returns speed in m/s, turn in rad/s."""
    side = min(ranges[a] for a in (270, 280, 290, 300, 310, 320, 330)), min(ranges[a] for a in (30, 40, 50, 60, 70, 80, 90))
    ahead = min(ranges[a] for a in (0, 10, 20, 340, 350))
    if ahead < RADIUS + 0.12 or min(side) < RADIUS + 0.02:
        return 0.0, turning or (1.2 if side[1] > side[0] else -1.2)  # keeps turning the way it began
    return min(0.3, ahead - RADIUS), 0.0


def step(model, data, turning=0.0):
    """A twentieth of a second: look, decide, drive. Returns the turn, to be passed in again."""
    ranges = {a: data.sensor(f"ray_{a:03d}").data[0] for a in ANGLES}
    speed, turn = brain({a: 9.0 if r < 0 else r for a, r in ranges.items()}, turning)
    data.ctrl[:] = (speed - turn * HALF_TRACK) / WHEEL, (speed + turn * HALF_TRACK) / WHEEL
    mujoco.mj_step(model, data, round(0.05 / model.opt.timestep))
    return turn


if __name__ == "__main__":
    model = mujoco.MjModel.from_xml_path(str(pathlib.Path(__file__).with_name("flat.xml")))
    data = mujoco.MjData(model)
    mujoco.mj_forward(model, data)
    turn = 0.0
    with mujoco.viewer.launch_passive(model, data, show_left_ui=False, show_right_ui=False) as viewer:
        mujoco.mjv_defaultFreeCamera(model, viewer.cam)
        while viewer.is_running():
            began = time.time()
            turn = step(model, data, turn)
            viewer.sync()
            time.sleep(max(0, 0.05 - (time.time() - began)))
`
