# Our robot's brain on a real robot

**Nobody has done this yet.** The brain is the program that steers our robot on the page; in the code it is called `flatbot`. It has driven simulated
robots, in the browser, in MuJoCo and in Gazebo through ROS 2. It has not run on a physical one. This page says what you would need, what is known to
work, and what we expect to go wrong. If you try it, please tell us how it went, above all if it went badly.

## What has been checked and what has not

|                                                                                                                         |                                                                                                                                   |
| ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `flatbot_node.py` with `/scan`, `/odom`, `/tf` and `/cmd_vel`                                                           | in Gazebo Harmonic with ROS 2 Jazzy: whole missions, see [bridge/README.md](../bridge/README.md)                                  |
| Stops without laser, odometry or brain, on a bump, when its place on the map jumps, and on Ctrl-C; speed limit; dry run | by `python3 bridge/ros/check.py`, which causes each of them. The robot there is a few lines of Python, not Gazebo and not a motor |
| Lasers off the middle, with other numbers of rays, turning while driving                                                | in tests with a made-up laser, not with a real one                                                                                |
| `hazard_detection` of a Create 3                                                                                        | the code is written from the message definition and has never received one                                                        |
| TurtleBot 4 settings                                                                                                    | copied from the robot's own packages for Jazzy, never run                                                                         |
| Any real motor, laser, floor, carpet, sunlight, pet or child                                                            | no                                                                                                                                |

## What the robot must have

- Two driven wheels, or anything else that obeys `/cmd_vel` and can turn on the spot.
- A flat laser scan all the way round, at least five times a second, as `sensor_msgs/LaserScan`.
- Odometry as `nav_msgs/Odometry`, ten times a second or more, and the transform from the base to the laser.
- A bumper, strongly advised. The brain was made for a robot that notices when it touches something.
- A base that stops by itself when `/cmd_vel` goes quiet, and that watches for steps. The brain knows nothing about stairs.
- A computer with ROS 2 and Node 20.12 or newer, on the robot. Over Wi-Fi it works until the Wi-Fi does not.

The odometry may be off by a few per cent. The brain compares every scan with its own map and corrects itself (`src/slam.js`). If you already
run AMCL or slam_toolbox and trust it more, set `map_frame:=map` and it goes by that. Such a place is right only to a few centimetres, so
where its map does not work out it looks again before it gives up. With `locate:=wheels` it believes the odometry, and a few degrees after
some minutes are enough to draw every wall twice: only for seeing how bad that is.

## Before it moves

1. Measure. `radius` is half of the widest place, `height` the highest point with everything that is mounted on it. If they are too small, it
   will drive under a table it does not fit under.
2. Check the laser. In rviz2 the walls have to be where they are, and stay there while you turn the robot by hand. If they turn with it, the
   transform is wrong or the odometry counts the other way.
3. Start the node as it is, with `dry_run` on. Push the robot through the room and watch `/flatbot/map` grow. Black has to be furniture, and
   nothing may appear where there is nothing. `/flatbot/cmd_vel` shows what it would do.
4. Put the wheels in the air. Set `dry_run:=false` and `max_speed:=0.1`. Check that ahead is ahead and left is left. Then unplug the laser: the
   wheels have to stop in less than a second. End the node: they have to stop at once.
5. On the floor, at 0.1 m/s, in one closed room, with your hand on whatever stops it. Only then faster.

## Safety

This is a program for playing and learning. It is not a safety system, and none of its authors is an engineer responsible for your robot.

- **Stay with it.** Do not leave it alone at home, however well it did yesterday.
- **Know how you stop it, and try that first.** A switch that cuts the motors is best. Lifting it is good if the base notices. Ctrl-C needs a
  computer, a network and a process that all still work.
- **Close off stairs, balconies and anything it can fall from.** The laser does not see a step down, and the brain has no idea there is such a
  thing. Cliff sensors belong to the base; do not switch them off.
- **Reversing is blind.** After a bump and on the way into its dock the robot drives backwards, up to half a metre. Many bases have no cliff
  sensor and no bumper at the back.
- **Nobody on the floor.** No small children, no pets, nothing that spills, no cables, no candles on low tables. A laser sees a slice a few
  centimetres high: a hand flat on the floor or a head above it is not there for the robot.
- **Heavy robots are another matter.** What bumps gently at 3 kg breaks a shin at 30. The bump is a normal part of how this program cleans. Do not use
  it on a robot whose touch can hurt.
- **Slow.** At 0.3 m/s a robot goes on for a few centimetres after it has noticed something, plus the way it makes while a scan, 0.1 to 0.2 s
  old, is on its way.
- **Keep other drivers off.** If nav2 or a joystick writes to the same `/cmd_vel`, the wheels get both. Put `twist_mux` in between and give your
  joystick the higher priority.
- **Your base may have its own opinion.** Its reflexes and limits override what we send. That is right. Leave them on.

The node does its share: no speed above the limit you set, wheels stopped without news from the laser, the odometry or the brain, an end when a
wheel hangs in the air, when the wheels do not turn or when its place on the map jumps. All of that runs in one Python process on a computer
that can hang. The base has to cope with silence by itself.

## TurtleBot 4

[bridge/ros/turtlebot4.yaml](../bridge/ros/turtlebot4.yaml) has the values from `turtlebot4_description` and `turtlebot4_navigation` for Jazzy:
0.189 m from the middle to the bumper, laser 4 cm behind the middle, `TwistStamped`, `hazard_detection`.

```sh
ros2 action send_goal /undock irobot_create_msgs/action/Undock "{}"
python3 bridge/ros/flatbot_node.py --ros-args --params-file bridge/ros/turtlebot4.yaml
```

After `/undock` it stands in front of its dock and looks away from it, which is how the brain likes to start. What to expect:

- **It is tall.** The laser sits well above the bumper, so shoes, a low shelf or the foot of a lamp are felt, not seen. And it fits under almost
  nothing.
- **It has no brush.** `brush` only decides how far apart the lanes are.
- **Coming home is not docking.** The robot goes back to where it started, backwards for the last bit. This dock is driven into forwards, by its
  own action: `ros2 action send_goal /dock irobot_create_msgs/action/Dock "{}"`.
- If your robot uses a namespace, add `-r __ns:=/robot1` and remap `/tf`.

## Create 3 with your own laser

The same base, so all of the above, and from its documentation:

- It reverses only a little, and only where it has just come from. After that it refuses until it has driven forward again (`BACKUP_LIMIT`).
  The brain takes that for something behind it, tries another way, and gives up if the wheels do not turn five times in a row. `safety_override:
backup_only` lifts that limit. **Then nothing stops it from backing down a step.** Only for a floor that has none.
- With its safety features on it goes 0.306 m/s at most. Set `max_speed` below that. Do not use `safety_override: full`, which also ignores
  steps in front.
- On a bump it backs off by itself for a moment, whatever we send. The node hears both the bump and the odometry, so the brain should cope. That
  is a guess.
- `ros2 service call /e_stop irobot_create_msgs/srv/EStop "{e_stop_on: true}"` stops the wheels.
- Its documentation has `Twist` on `/cmd_vel`, while the TurtleBot 4 packages for Jazzy send `TwistStamped`. `ros2 topic info /cmd_vel` tells
  you which one yours wants; then set `stamped`.

## A household robot with Valetudo

Not with what is here. Valetudo leaves the maker's program in charge, and its interface gives a finished map, the place of the robot and a
remote control meant for a person with a joystick. There is no laser scan and no odometry in it, and the brain lives on both.

People do run programs of their own on such robots after gaining root access. A bridge for one would have to read the laser and the wheels
itself, which are different on every model, and speak the [lines of the pipe](../bridge/README.md#the-language-of-the-pipe). With the maker's
program out of the way, its cliff sensors, its bumper reflex and its battery protection are out of the way too: all that would be yours to
write first. We have not tried any of this.

## Something else

Any robot will do that can speak the [lines of the pipe](../bridge/README.md#the-language-of-the-pipe): tell it what you see, drive what it
says, stop when it is silent. For a robot without ROS that is an afternoon with a serial port, and `bridge/mujoco/body.py` is an example.

## Where this is from

Read in December 2026, on GitHub: `iRobotEducation/create3_docs` (safety, reflexes, hazards, docking, ROS 2 interface), `irobot_create_msgs`,
`turtlebot/turtlebot4` and `turtlebot4_robot` (branch `jazzy`: robot description, nav2 settings, laser launch file), `Hypfer/Valetudo` (README
and the code of the capabilities for remote control and of the map). About rooting household robots we have only general knowledge.
