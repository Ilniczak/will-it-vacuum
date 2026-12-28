# The same brain with another body

On the page a brain drives a body that the program works out itself. Here the body is somewhere else, in MuJoCo, in Gazebo or on wheels, and the
brain is still the very same file. It finds out what the other body has seen and felt, and answers with wheel speeds, twenty times a second.

```
bridge/
  far.js            puts the far body under the brains
  scan.js           turns any laser into the one our robot has: 360 rays from the middle, clockwise, as if taken just now
  picture.js        the brain's map, for rviz2
  brain.mjs         a brain at the end of a pipe
  mujoco/body.py    a body in MuJoCo at the end of a pipe
  mujoco/lab.js     starts it, and drives a mission through it
  ros/              the node for a robot with ROS 2, and a launch file with a whole mission in Gazebo
```

It has driven in MuJoCo and in Gazebo. **It has not driven a real robot.** [docs/real-robot.md](../docs/real-robot.md) says what that would
take.

## MuJoCo

```sh
pip install mujoco
node tools/drive.mjs scans         # 1,000 looks, ray by ray
node tools/drive.mjs moves         # straight lines, turns on the spot, a square
node tools/drive.mjs missions      # four drawn flats and ten made-up ones
```

`flatbot`, the default for `--brain`, is the id of our robot's brain. It was the first name of the project, and the ROS node, its topics and
`FLATBOT_PYTHON` still carry it.

If your Python with MuJoCo is not `python3`, add `--python path/to/python` or put it in `FLATBOT_PYTHON`. The scene is the one
`tools/export.mjs --format mujoco` writes. Its vacuum has two driven wheels that touch the floor and a caster, and MuJoCo works out friction
and collisions at 500 steps a second. The laser is cast with `mj_multiRay`.

## ROS 2 and Gazebo

With ROS 2 Jazzy, Gazebo Harmonic, `ros_gz` and Node:

```sh
ros2 launch bridge/ros/gazebo.launch.py flat:=plans/studio.json out:=runs/studio
node tools/drive.mjs score plans/studio.json runs/studio/truth.jsonl
```

That exports the flat, opens it in Gazebo without a window, puts the vacuum in its dock and lets our robot's brain clean until it is back there.
`gui:=true` opens the window, `photos:=20` keeps a picture from above every 20 s, `amcl:=true` takes the position from nav2's AMCL on the
exported map, and `brain:=./my-brain.js` lets your own brain drive. In rviz2 add `/flatbot/map` and `/flatbot/way`.

For a robot of your own there is only the node. It needs nothing built, and starts with its hands tied, so to speak: it thinks, and sends
nothing.

```sh
python3 bridge/ros/flatbot_node.py --ros-args --params-file bridge/ros/turtlebot4.yaml
```

Its parameters are at the top of `flatbot_node.py`. Those that keep it safe:

| Parameter              |     Default | What it does                                                                                                              |
| ---------------------- | ----------: | ------------------------------------------------------------------------------------------------------------------------- |
| `dry_run`              |        true | nothing goes to the wheels; what it would have sent is on `/flatbot/cmd_vel`                                              |
| `max_speed` `max_turn` | 0.2 and 1.5 | m/s and rad/s. Every message passes this limit last, whatever the brain asks for                                          |
| `patience`             |       0.6 s | without a new scan or odometry for that long the wheels stop until there is one again                                     |
| `bumper_topic`         |        none | `std_msgs/Bool`, `ros_gz_interfaces/Contacts` or `irobot_create_msgs/HazardDetectionVector`; a hanging wheel ends the run |
| `minutes`              |          90 | then it stops, finished or not                                                                                            |

It also stops when the brain has not answered in time, and ends the run when the brain has died, when the wheels do not turn five times in a
row although they were told to, when AMCL or whoever else tells its place moves it by more than half a metre at once, and on Ctrl-C.
`python3 bridge/ros/check.py` causes each of these with a made-up robot and says how long the wheels took to stop. Run it on the computer
that is going to drive yours.

## The language of the pipe

The brain is JavaScript and `rclpy` is Python, so there are two processes with a pipe between them. It needs no library and no port, nobody
else can listen or talk, and when one of the two dies the other reads an end of file at once.

Lines of JSON, one there and one back. The body speaks first in every pair, and the brain never speaks unasked. Everything is in the axes of
ROS and of our exports: metres, seconds, radians, x ahead or to the right on the plan, y to the left or up the page, angles to the
left.

`node bridge/brain.mjs` first gets one line that says who should think and for what robot:

```
{"brain": "flatbot", "seed": 7, "robot": {"radius": 0.17, "height": 0.095, "brush": 0.15}, "top": {"v": 0.2, "w": 1.5}, "size": 20}
```

All of it may be left out. `brain` is a name or a file, `top` the most this body may do, `size` how many metres each way the empty map has.
`locate` is `perfect`, `scan` or `wheels`: does it believe the `pose` it is told, compare what it sees with its own map, or only count its
wheels? Left out, it is `perfect` when there is a `pose` and `scan` when there is none. If that `pose` may be a few centimetres off, as
AMCL's is, add `"careful": true`: then it looks again where its map does not work out. `"plan": "flat.json"` tells it the flat, which it
otherwise does not know. The answer is `{"ready": true}`. From then on it gets what the robot senses:

| Word    |                                                                                                                                                                                                                                                                                                                              |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `t`     | seconds, by any clock that only goes forward                                                                                                                                                                                                                                                                                 |
| `odom`  | `[x, y, yaw]` by the wheels, from wherever they began to count                                                                                                                                                                                                                                                               |
| `pose`  | `[x, y, yaw]` where it is, if somebody knows and the brain should too. Left out, it finds its place by itself                                                                                                                                                                                                                |
| `truth` | the same, if somebody knows and the brain should **not**: only the score goes by it                                                                                                                                                                                                                                          |
| `bump`  | `null`, `true`, or from where: radians to the left of straight ahead                                                                                                                                                                                                                                                         |
| `scan`  | when there is a new one: `{"t", "from", "step", "dt", "at", "r"}`. `r` are metres, −1 for a ray that met nothing, `null` for one that says nothing. `from` is the angle of the first, `step` from one to the next, `dt` the seconds between them, `t` when the first was taken, `at` `[x, y, yaw]` of the laser on the robot |
| `show`  | `true` to get the map back with the answer                                                                                                                                                                                                                                                                                   |

and says what to do next:

```
{"v": 0.3, "w": -0.52, "for": 0.05, "at": [1.2, -3.4, 0.1], "phase": "clean", "m2": 12.4}
```

Wheel speeds `v` and `w`, for so many seconds; where it thinks it is, what it is up to, and how much floor it thinks it has swept. At the
end there is `"done": true` with an `outcome`, or with an `error` in plain words. When `for` is over and there is no new answer, the wheels
should stop. A robot that is slower than ours gets a longer `for` with a lower speed, so that a turn stays the turn the brain meant.

`body.py` is the other way round. It gets `{"v", "w", "for"}` and answers with `t`, `pose`, `odom` and `bump`; with `"look": 0` in the
question there is a `scan` in the answer. `{"put": [x, y, yaw]}` puts the robot somewhere.

## How far apart they are

Everything here is simulated, with a robot 34 cm wide and seed 7, MuJoCo 4.2.0 and our robot's brain `382363b57301`. That is the checksum
`tools/drive.mjs` prints, over all files the brain is made of. If it prints another one, the brain has changed since, and so may the
numbers. 1 % of a flat of 40 m² is a square of 63 cm.

### What it sees

`node tools/drive.mjs scans`: 1,000 looks around from random places in 14 flats, 360,000 rays.

| MuJoCo against               | Half of the rays within | 95 % within |                                                                     |
| ---------------------------- | ----------------------: | ----------: | ------------------------------------------------------------------- |
| our world of 2 cm squares    |                  0.3 cm |      1.6 cm | 1.9 % are more than 5 cm off: they just pass an edge or just do not |
| the shapes as they are drawn |                0.000 cm |    0.001 cm |                                                                     |

So the two simulators have the same flat, and what is between them is our squares.

### How it moves

`node tools/drive.mjs moves`: the same wheel speeds for both, twenty a second, and nobody looks where that leads.

| Move                            | Apart at the end | Turned less in MuJoCo |
| ------------------------------- | ---------------: | --------------------: |
| 4 m ahead at 0.35 or 0.1 m/s    |           0.1 cm |                    0° |
| One turn on the spot, 2.6 rad/s |             0 cm |                   12° |
| One turn on the spot, 0.5 rad/s |             0 cm |                  2.6° |
| Square of 4 x 4 m, either way   |      45 to 48 cm |                   10° |

In our simulation the wheels never slip in this test. In MuJoCo the tyres scrub in a turn, and the robot's count of its wheels does not notice. We
have left that as it is. How much they scrub depends on the settings of MuJoCo's contacts, so it says nothing about rubber on oak, only that the two
differ here.

It is also what a brain is for. The same square driven by one that says where to go ends **0.1 cm** apart, both ways. One that only says "4
m ahead, 90 degrees to the right", and never where it should be by now, ends 28 cm apart.

One thing is added on MuJoCo's side: the motors of the scene are springy, so `body.py` counts the wheels and makes up for what they are
behind, as the computer in a robot's base does.

### What comes of it

Clean floor in % of what the robot can reach, on squares of 1 cm along the way it has really gone (`src/score.js`). On the left the brain is told
where it is. On the right it finds out by itself, with the wheels and the laser of a cheap vacuum. "Ours" is our own simulation, the one on the page;
the brain is the same on both sides.

```sh
node tools/drive.mjs missions
node tools/drive.mjs missions --locate scan --sense vacuum
```

| Flat        | Told: ours |   MuJoCo | Finds out: ours |   MuJoCo | Minutes then: ours | MuJoCo |
| ----------- | ---------: | -------: | --------------: | -------: | -----------------: | -----: |
| studio      |       98.0 |     97.9 |            98.2 |     98.6 |                 10 |     11 |
| two-bedroom |       98.3 |     99.0 |            98.7 |     98.8 |                 23 |     21 |
| family      |       98.4 |     98.7 |            98.8 |     98.8 |                 41 |     42 |
| loft        |       98.2 |     99.0 |            98.9 |     99.2 |                 35 |     35 |
| random:1    |       98.4 |     98.8 |            98.5 |     98.7 |                 26 |     27 |
| random:2    |       98.1 |     98.8 |            98.3 |     98.9 |                 27 |     25 |
| random:3    |       98.0 |     98.6 |            98.3 |     98.8 |                 27 |     25 |
| random:4    |       98.4 |     99.0 |            98.7 |     98.8 |                 41 |     39 |
| random:5    |       98.3 |     99.0 |            98.3 |     98.8 |                 24 |     26 |
| random:6    |       98.4 |     98.8 |            98.1 |     98.6 |                 15 |     15 |
| random:7    |       97.1 |     98.5 |            98.5 |     98.6 |                 10 |     10 |
| random:8    |       98.1 |     98.5 |            98.2 |     98.8 |                 14 |     16 |
| random:9    |       98.5 |     98.8 |            98.6 |     98.7 |                 14 |     13 |
| random:10   |       98.5 |     99.1 |            98.6 |     98.8 |                 21 |     21 |
| **mean**    |   **98.2** | **98.8** |        **98.5** | **98.8** |             **23** | **23** |

All 56 missions ended in the dock. MuJoCo's floor is a little cleaner nearly every time: by 0.6 points on average and 1.3 at most when the
brain is told where it is, by 0.3 and 0.6 when it finds out. Most of that is the strip along walls and furniture, of which 1.1 % of the
floor stays dirty in our simulation and 0.6 to 0.7 % in MuJoCo. The likely reason is that our squares are 2 cm wide and stand a little into
the room along an edge. A stricter test in 12 other homes [did not pass](../docs/study.md#what-failed-and-what-held): in one of them the two were 5.5
points apart.

**Where it finds out, that is one robot in 14 flats, not 14 robots.** A seed also decides how far off the wheels and the laser are, and every flat got
seed 7: a laser that measures 2 % too long. In the loft we tried five more robots, `--seed 1` to `5`. In our simulation they clean 97.1 to 98.4 %
there, in MuJoCo 98.1 to 98.9 %, and all ten come home. But in MuJoCo they take 40 to 49 minutes and in our simulation 34 to 38. We have not looked
into why.

A second simulator is for such things. With an older brain, two of these five missions in MuJoCo left out the bathroom, and none in our simulation:
between the chairs of the dining table there are ways in with a few millimetres to spare, and our squares round them to open or shut.

Better senses than those of a cheap vacuum gain nothing here. Worse ones cost some floor, and a robot that does not look around at all is
lost. The four drawn flats on average, seed 7:

| Its senses                                 | `--locate`, `--sense` | Ours, % | MuJoCo, % | Docked: ours | MuJoCo |
| ------------------------------------------ | --------------------- | ------: | --------: | -----------: | -----: |
| exact wheels, and the laser of the pages   | `scan`, `ideal`       |    98.1 |      98.7 |       4 of 4 | 4 of 4 |
| a good robot                               | `scan`, `good`        |    98.1 |      98.8 |       4 of 4 | 4 of 4 |
| a cheap vacuum                             | `scan`, `vacuum`      |    98.6 |      98.8 |       4 of 4 | 4 of 4 |
| worse than that                            | `scan`, `stress`      |    94.1 |      97.0 |       4 of 4 | 4 of 4 |
| a cheap vacuum that only counts its wheels | `wheels`, `vacuum`    |    68.4 |      32.1 |       0 of 4 | 0 of 4 |

Under stress the two part: in our simulation the robot leaves out 2.2 m² of the two-bedroom flat and 1.5 m² of the loft, in MuJoCo next to nothing.
With one run per flat that may be luck. Counting wheels alone goes wrong sooner in MuJoCo, where the tyres slip on top of it.

### In Gazebo

The studio, over ROS 2, with everything a real robot has in between: topics, a clock, transforms, messages that come late.

![Left, the studio in Gazebo from above with the way of the robot in orange. Right, the map the robot has drawn meanwhile, with the same way](ros/gazebo.jpg)

_Left: the studio in Gazebo, seen by a camera above it, and the way the robot has really gone. Right: what the brain knew at the end. Nobody
had told it anything about the flat. The white areas are floor it has seen but does not fit into: under the sofa, the armchair and the bed.
Simulated. The picture is of an earlier mission than the table._

| Who says where the robot is                      |  Clean | Minutes | Metres | Back in the dock |
| ------------------------------------------------ | -----: | ------: | -----: | ---------------: |
| it finds out by itself, from `/scan` and `/odom` | 98.7 % |    11.5 |    143 |       0.2 cm off |
| the same once more                               | 98.4 % |    11.1 |    136 |       0.4 cm off |
| nav2's AMCL, on the exported map                 | 95.9 % |    16.3 |    199 |       2.9 cm off |
| the same once more                               | 95.4 % |    15.3 |    191 |       2.7 cm off |

Gazebo runs against the clock, so no two missions there are alike. In our own simulation the same flat comes to 98.2 % in 10 minutes, in
MuJoCo to 98.6 % in 11.

By itself the robot was 0.6 and 0.7 cm off on its own map in the median and never more than 2.7 cm. The wheels alone would have been off by
59 and 210 cm at the end. AMCL was 3.2 cm off in the median both times, and that shows along the walls: 0.8 to 0.9 m² of edges stay dirty
instead of 0.2 to 0.3.

**AMCL has also lost the robot.** In a mission of an older brain it held it for ten minutes and then took it, in the small bathroom and
within half a second, for somewhere 1.3 m away. No scan was missing. Since then the node ends the run when that happens. AMCL runs with
nav2's own settings but for one, `likelihood_field_prob`: with the default it was a metre off after 72 m of a recorded drive.

On four cores shared with other work, without a graphics card, a minute in Gazebo took 1.2 to 1.8 on the clock. When it is too slow to send
scans in time, the node stands still and waits.

## What to know about it

- **A brain sees no difference, and that is checked.** `far.js` slides its body between `Vacuum` and the brains that extend it. A robot
  without a far body runs to the last digit as before.
- **Rays are moved, not trusted.** A laser that sits off the middle, turns while the robot drives, or has 640 rays is turned into our robot's
  360 with the odometry of that tenth of a second. A ray without an answer stays without one: it makes neither a wall nor free floor.
- **Whoever writes a body of his own:** a heading that jumps from 180 to −180 degrees, as every heading in ROS does, is fine. Time that goes
  back is not.
- **An infinite reading is not free floor.** On real lasers it can also be a black sofa or a mirror. `inf_is_free` is for simulators.
- **The dock does not shine.** On the pages the brain recognises its dock from a metre away by two reflecting strips. MuJoCo's rays know
  nothing of reflections, so there `far.js` works out from the true place whether it would see them. Over ROS nobody knows the true place,
  and it goes home by its map alone.
- **No height.** The laser sees one slice. Whatever is lower or higher than that is felt or not noticed at all, in every one of these
  worlds.
