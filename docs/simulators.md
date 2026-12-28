# Your flat in Gazebo, ROS 2 and MuJoCo

Draw a flat, or take a made-up one, and use it as a world for your own robot. In the editor press "Export". Without a browser, and with
nothing but Node:

```sh
node tools/export.mjs plans/two-bedroom.json --format gazebo --out out/
node tools/export.mjs random:12 --format all --out worlds/12     # a different flat for every number
node tools/export.mjs random:12 --format ros2 --out map.zip
```

If you would rather have flatbot's own brain drive in there, see [bridge/README.md](../bridge/README.md).

`--format` is `gazebo`, `ros2`, `mujoco`, `svg` (a floor plan with dimensions, to scale on A4), `json` or `all`. The first three come with a
`README.txt` that has the commands below filled in for that flat. `--robot 32x8` sets the diameter and height of your robot in centimetres:
that moves the laser, which sits 1.5 cm below the top, and so decides what the map shows.

## Where zero is

All files made from one flat share a frame, so a pose from the map is a pose in the world:

- metres, z up, right-handed, the floor at z = 0;
- the origin is the plan's own `[0, 0]`. In most plans that is the upper left corner of the flat, 6 cm behind the inside of the wall;
- x to the right on the plan, y **up** the page. A plan has y pointing down, so its `[x, y]` is `(x, -y)` here and a turn of `rot` degrees
  is `-rot`. Most of a flat therefore has a negative y.

## Gazebo

For gz sim 8 (Harmonic) or newer, not for Gazebo Classic. `flat.sdf` is the world, `vacuum.sdf` a small robot with two driven wheels and a
laser.

```sh
gz sim flat.sdf
```

`README.txt` has the command that puts the vacuum into its dock. Then press play and

```sh
gz topic -t /cmd_vel -m gz.msgs.Twist -p 'linear: {x: 0.2}'
gz topic -e -t /scan
```

It also tells `/odom` and `/tf`. The bridge to ROS 2 is in `README.txt` too.

## ROS 2 map

`flat.pgm` and `flat.yaml`, 5 cm squares, as nav2 and AMCL read them. Black is what a laser at your robot's height meets, white is floor,
grey is outside the flat.

```sh
ros2 run nav2_map_server map_server --ros-args -p yaml_filename:=$PWD/flat.yaml
ros2 run nav2_util lifecycle_bringup map_server     # in a second terminal; it wakes the first one up
```

With AMCL, instead of those two:

```sh
ros2 launch nav2_bringup localization_launch.py map:=$PWD/flat.yaml use_sim_time:=true
```

`README.txt` has the initial pose, and names the furniture the laser sees under but the robot does not fit under. The map cannot show that
by itself.

## MuJoCo

```sh
pip install mujoco
python drive.py                             # the vacuum wanders about by its range finders; on a Mac: mjpython drive.py
python -m mujoco.viewer --mjcf=flat.xml     # or just the scene
```

`flat.xml` has the flat as fixed boxes and cylinders and a vacuum with a free joint, two wheel motors and 36 range finders, `ray_000`
(ahead) to `ray_350`, counting to the left. `brain()` in `drive.py` is the place for your own.

## What is in the world and what is not

Walls have their real openings. Doors inside the flat stand open and are left out, the front door is shut. Rugs can be seen but not touched,
and there is no ceiling. Furniture is boxes and cylinders with the clearances of `src/plan/furniture.js`: a robot low enough drives under
the bed and meets only its legs.

One thing is changed on purpose. If a piece hangs exactly at laser height, like a sofa with 8 cm under it and a laser at 8 cm, its body
reaches 2 cm lower in the files. A simulated laser is never perfectly level and would otherwise see the sofa in one scan and miss it in the
next.

## What has been checked

On Linux without a graphics card, so everything was drawn in software. These you can repeat:

|                                                                                                                     | Result                                                  | With                                                                       |
| ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | -------------------------------------------------------------------------- |
| World, scene and map against the squares the browser drives in, at laser height, four plans and three made-up flats | the same, apart from squares of the map next to an edge | `node --test test/export.test.js`                                          |
| MuJoCo 4.2.0: its laser against the drawn shapes, 360,000 rays in 14 flats                                          | 95 % of the rays within 0.01 mm                         | `node tools/drive.mjs scans`                                               |
| MuJoCo 4.2.0, and Gazebo Harmonic 8.16 with ROS 2 Jazzy: whole missions of flatbot's own brain                      | see [bridge/README.md](../bridge/README.md)             | `node tools/drive.mjs missions`, `ros2 launch bridge/ros/gazebo.launch.py` |

And these were done once by hand, on 26 December 2026, with scripts that are not in this repository:

|                                  | Checked                                                         | Result                                                                           |
| -------------------------------- | --------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| MuJoCo 4.2.0                     | `drive.py` for ten minutes in three flats, both viewer commands | still moving at the end; it brushes against a chair or a wall now and then       |
| Gazebo Harmonic 8.16, Jetty 10.8 | `gz sdf -k`, world opened in the window, vacuum added, driven   | works in both                                                                    |
| Gazebo Harmonic 8.16             | its rendered laser against the drawn shapes, 4,320 rays         | half within 1.4 mm, 93 % within 2 cm; nearly all the rest graze an edge or a leg |
| ROS 2 Jazzy, nav2 1.3            | `map_server`                                                    | the same grid, square by square, with the origin where it should be              |

Not checked: Gazebo Fortress and Ionic, ROS 2 releases other than Jazzy, MuJoCo on a Mac or Windows, rviz2, the whole nav2 stack with its
planner, and programs that import SDF or MJCF.
