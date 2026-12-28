# Will it vacuum?

**Draw your flat. Watch a robot vacuum figure it out.**

[<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/media/film.png"><img src="docs/media/film.webp" width="100%" alt="A drawing rises into a paper model of a flat. A robot vacuum maps it, cleans it and drives home."></picture>][demo]

[<img src="docs/media/try.png" height="44" alt="Try it in your browser">][demo]

- **It starts with an empty map** and a laser, finds its way, cleans and drives home. The film is one such run, sped up.
- **The page says whether your robot fits** and, where it does not, what to move and how far.
- **No account, nothing to install.** It is all simulated, and your flat stays in your browser.

[Will it fit](#will-your-robot-fit) · [write a brain](#race-your-own-brain) · [two legs](#a-robot-on-two-legs) · [run it yourself](#on-your-own-computer) · [Gazebo, ROS 2, MuJoCo](#in-other-simulators) · [the study](#the-study) · [po polsku](README.pl.md)

## Draw your flat

[Draw][draw] rooms, doors and furniture, or lay a picture of your floor plan underneath and trace it. "Copy link" packs the whole flat into the link itself.

![The editor with a family flat of nine rooms. Beside a bookshelf there are 28 cm, between two chairs 37, and the robot needs 38. Advice: move the bookshelf 12 cm.](docs/media/editor.png)

<!-- numbers in the picture and its description: node tools/film.mjs --stills editor -->

No time to draw? [Take a made-up flat][random].

## Will your robot fit?

Pick the size of the robot you have or want to buy. The page marks the gaps that keep it out. Here is the bookshelf from the plan above:

![The bookshelf leaves a gap of 28 cm. Moved by 12 cm, it opens 3.2 m² more floor. Less than 9 cm cannot work.](docs/media/advice.png)

<!-- numbers in the picture and its description: node tools/film.mjs --stills advice -->

- **What do I have to move?** If one thing is enough, the page says what, which way and how far. Of the moves it tried here, 12 cm is the shortest that leaves 2 cm to spare. Less than 9 cm cannot work, whichever one thing you move: that is [our proof](docs/smallest-shift.md).<!-- numbers: docs/smallest-shift.md, second paragraph and "What the pages say, and when" -->
- **Would another robot do better?** A lower one gets under the sofa. A narrower one gets between the chairs.
- **Why is there still dirt?** After the run, missed floor [gets a colour for the reason](docs/media/why.png): out of reach, along an edge, between two lanes, or never visited.

## Race your own brain

In the [arena][arena], robots with different ideas clean the same flat side by side.

![Four robots in the same flat. Cleaned: Bounce 26%, Spiral 35%, Greedy 62%, our robot 64%.](docs/media/arena.png)

<!-- numbers in the picture and its description: node tools/film.mjs --stills arena -->

_One simulated race, after ten minutes. Here all robots are told where they are._

Greedy always drives to the nearest dirty floor. These eight lines are all of it:

```js
export default function* greedy(robot) {
  let spot
  while ((spot = robot.dirty())) {
    yield* robot.goTo(spot)
    yield* robot.sweep()
  }
  yield* robot.dock()
}
```

**[Open them in the arena][brain]** and press Run: a tie with Greedy. Then change a line. A brain gets a laser, a bumper, the map it has drawn so far and the numbers of the rooms on it, but not the plan. [`pilot.js`](src/brains/pilot.js) explains every move.

What there is to beat, on average over twelve flats: after an hour Bounce, which turns at random, has cleaned 75% of the floor it can reach, Greedy 97%, our robot, the one in the film, 98%. In the middle flat Greedy needs 33.5 minutes to finish, our robot 21.<!-- numbers: docs/brains.md, "They know where they are": column 60 min, and "Minutes" in the last table --> If they have to find out where they are, Greedy comes to 96% and our robot to 97%.<!-- numbers: docs/brains.md, "They have to find out", column 60 min --> We wrote the brains with these flats, so this is no test. [All brains, all numbers](docs/brains.md). [Where each number comes from](docs/numbers.md).

## A robot on two legs

Type "set the table" and [another robot][humanoid] looks for the dishes, carries them over and puts them down.

![A green walking robot puts a bowl on a table and holds a mug in its other hand. It was told: set the table.](docs/media/humanoid.png)

It knows the flat, but not where you left things. It is an experiment: geometry, not physics, and it listens for keywords, with no language model behind it.

## On your own computer

You need git and Node 20.12<!-- number: package.json, "engines" --> or newer, nothing else. There are no dependencies and no build step: change a file, reload the page.

```sh
git clone https://github.com/ilniczak/will-it-vacuum && cd will-it-vacuum && npm start
```

Then open http://localhost:4173 (if that port is taken: `PORT=4174 npm start`). To measure a brain, save it as `my-brain.js`:

```sh
node tools/bench.mjs --brain my-brain.js --brains greedy,flatbot --flats studio --luck 7
```

`flatbot` is our robot. That was the first name of this project, and it stays in the code, in the plan files and in the sealed study.

This project is a library too: [`src/index.js`](src/index.js), with a comment on every export:

```js
import { Judge, Robot, check, generate, worldFrom } from './src/index.js'

const flat = check(generate(12)) // or a plan of your own
const robot = new Robot(worldFrom(flat), { seed: 7, sense: 'vacuum', locate: 'scan' })
const judge = new Judge(robot)
while (robot.phase !== 'done') {
  robot.step() // a twentieth of a second
  judge.look()
}
console.log((100 * judge.share).toFixed(1), '% clean')
```

## In other simulators

"Export" in the editor, or this command, turns a flat into a Gazebo world, a ROS 2 map, a MuJoCo scene, an SVG floor plan and JSON. A place on the map is [the same place in every world](docs/simulators.md).

```sh
node tools/export.mjs random:12 --format all --out worlds/12
```

Our robot's brain can drive there too, in MuJoCo and in Gazebo over ROS 2:

```sh
pip install mujoco
node tools/drive.mjs missions studio --locate scan --sense vacuum

# with ROS 2 Jazzy, Gazebo Harmonic and ros_gz
ros2 launch bridge/ros/gazebo.launch.py flat:=plans/studio.json out:=runs/studio
```

In 14 flats, with one run each, it cleaned nearly the same share of the floor in MuJoCo as here, told its place or not: 0.6 and 0.3 percentage points apart on average, never more than 1.3.<!-- numbers: bridge/README.md, "What comes of it" --> With much worse wheels and a much worse laser the two simulators part by about 3 points.<!-- number: bridge/README.md, table of senses, row "stress": 94.1 and 97.0 --> A stricter test in 12 other homes [did not pass](docs/study.md#what-came-out): there the robot in MuJoCo cleaned 0.2 to 1.1 points more on average, but a difference of more than 2 could not be ruled out.<!-- numbers: study/results/results.md, E4 --> More on [the bridges](bridge/README.md) and [what a real robot would take](docs/real-robot.md).

## The study

A robot that finds its place by laser is always a little wrong. Does only the size of these errors matter, or also their order? [The study](docs/study.md) records them and plays them back to a robot that is otherwise told its place: once in their own order, once shuffled.

In 120 simulated homes set aside for this, the shuffled errors left more floor dirty in every single one: on average 12.9% of it instead of 4.5%, in the middle home 9.7% instead of 4.1%. But it depends on what the robot does with the positions it is told:

| The robot                                                 | Shuffled errors cost more by | In the middle home |
| --------------------------------------------------------- | ---------------------------: | -----------------: |
| believes every position                                   |     8.4 points (7.0 to 10.4) |                5.9 |
| draws its map knowing how large the errors are            |      5.4 points (3.8 to 7.4) |                2.8 |
| checks each position against its wheels (a Kalman filter) |   −1.5 points (−3.1 to −1.1) |               −1.1 |

<!-- numbers: docs/study.md, "What came out"; the three belong together -->

_A point is one hundredth of the floor. Minus means that shuffled errors cost less. In brackets: where the average over many such homes plausibly lies (95% interval). The middle home has as many homes above it as below._

In 60 houses that others made, the first row was 13.1 points (9.5 to 18.6), 5.8 in the middle, and again above 0 in every one. Robots that gave up make much of these averages: without them the 8.4 points become 5.0, 4.0 in the middle, and the 13.1 become 4.0, 3.1 in the middle. Little of it is there [because our robot gives up too early](docs/study.md#how-much-hangs-on-a-few-robots): with one that keeps trying for longer the 8.4 become 7.7, 5.6 in the middle.

So here, noise that is new at every look made a robot that believes every position look worse than equally big errors that last. Whoever tests a cleaning robot with noise should say how often it is drawn.

Homes, rules and what we would say if we were wrong were [locked before the run](study/README.md#the-protocol). Two of the nine tests failed, neither of them about the order of the errors: [which ones, and why](docs/study.md#what-came-out). [All results](study/results/README.md) are here to calculate again, and there is [a paper](docs/paper/paper.pdf), which nobody outside has reviewed yet.

That errors of equal size can do unequal harm is known, for example from [path following](https://arxiv.org/abs/2609.02811). We searched arXiv and the web in December 2026 and did not find it measured for floor coverage.

## What is simulated and what is simplified

No real robot has driven with this brain yet. In the simulation:

|                   | Simulated                                                                         | Simplified                                                                                |
| ----------------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Finding its place | Wheels slip, the laser is noisy, and the robot compares what it sees with its map | How bad they are is our choice, not measured on a product                                 |
| The map           | The robot draws it itself                                                         | Your drawing tells it where rooms begin and end                                           |
| The flat          | Walls, open doors, furniture and the space under it, in squares of 2 cm           | The laser sees one flat slice. Nothing else moves: no pets, no cables                     |
| Clean floor       | Where the brush really was, in squares of 1 cm                                    | No suction, no battery. Rugs are only for show                                            |
| What to move      | Exact distances between furniture and walls                                       | It tries a list of moves, not all of them, and is only as good as your drawing            |
| The walking robot | Where it fits, what it sees and what it reaches                                   | Geometry, not physics: it always knows where it is, and cannot drop anything or fall over |

## Join in

A flat, a brain or a piece of furniture is easy to add: [CONTRIBUTING.md](CONTRIBUTING.md) says how. A plan is [a small JSON file](docs/plan-format.md), and [your own 3D model](docs/your-own-3d-model.md) works, too. If the robot does something silly, [send us the flat][stuck].

## Who made it

[Dominik Ilnicki](https://github.com/ilniczak) started this project, leads it and its study, and is responsible for both. The code, the runs and the texts were made with an AI system, Claude, on his instructions: [who did what](docs/who-did-what.md).

[MIT licence](LICENSE). Three.js, the fonts, and the homes and tables of others in the study keep [their own](THIRD_PARTY_NOTICES.md).

<!-- The address follows REPO in src/shell.js. Only the lines below and the one with "git clone" name it. -->

[demo]: https://ilniczak.github.io/will-it-vacuum/
[random]: https://ilniczak.github.io/will-it-vacuum/?flat=random&seed=12
[draw]: https://ilniczak.github.io/will-it-vacuum/draw.html
[arena]: https://ilniczak.github.io/will-it-vacuum/arena.html
[brain]: https://ilniczak.github.io/will-it-vacuum/arena.html#brain=ZcpBDoJADEbhfU_xL1sW3sBbeAGlBSdO6GQowYnh7gZ0pcuX79mzeA2oDdclB4Zl6iP51GGsZtq4-s1D8CIgW2AuHgSs95QNzHvijGM6aarRWORzAy1Z1u6Lo1_82OXf5tWs8A4b_ZB6_2Chjd4
[humanoid]: https://ilniczak.github.io/will-it-vacuum/humanoid.html
[stuck]: https://github.com/ilniczak/will-it-vacuum/issues/new?template=robot-got-stuck.yml
