# The brains

Nine ways to clean a flat race in the [arena](../arena.html) and on the command line. This page says what each of them is, which published
algorithm it follows and where it does not, how they are measured, and what came out. **Everything here is simulated.**

A brain of your own is a few lines in one file: see [CONTRIBUTING.md](../CONTRIBUTING.md) and the comments in
[`src/brains/pilot.js`](../src/brains/pilot.js).

## Who is who

| Name      | In the arena   | What it does                                                             | Published relative                                                   |
| --------- | -------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------- |
| `bounce`  | Bounce         | straight on, hits something, turns at random; no laser                   | random robots: Doty and Harrison 1993, Pallejà et al. 2010           |
| `spiral`  | Spiral         | spirals in the open, follows walls, bounces; feels and is short-sighted  | like the early Roombas, going by iRobot's patents                    |
| `greedy`  | Greedy         | always to the nearest dirty floor on its map                             | the textbook heuristic, no particular paper                          |
| `snake`   | Snake          | lanes, one step aside and back, then to the nearest dirty floor          | like BA\*, but without its tiles and its list of backtracking points |
| `ba`      | BA\*           | lanes on a board of tiles, A\* to the nearest place where a tile is left | **BA\***, Viet et al. 2013                                           |
| `stc`     | Spiral-STC     | grows a tree over the floor and drives once around it                    | **Spiral-STC**, Gabriely and Rimon 2002 and 2003                     |
| `first`   | (the example)  | what the code window of the arena starts with, not in the tables below   | none                                                                 |
| `flatbot` | Our robot      | explores, then room by room: along the walls, then lanes                 | frontiers after Yamauchi 1997, the rest is our own                   |
| `known`   | Knows the flat | the yardstick: our robot's lines in one round trip, planned beforehand   | lanes after Choset and Pignon 1998; nearest neighbour, 2-opt, Or-opt |

`spiral` is **not** Spiral-STC, nor any other published way to fill a floor with spirals, and `snake` is **not** BA\*. Whoever compares his
own work with a published algorithm should take `ba` and `stc`.

### Where `ba` and `stc` depart from their papers

We could not open the papers. We know them by their abstracts, by search extracts, by what later papers say, and Spiral-STC also by a public
program that follows it. The rules below are what all of these agree on; the rest is our own reading.

- **As published, BA\***: the robot draws a board of tiles as it goes. A fixed order of directions (straight out of the dock, back, right,
  left) makes lanes until it has boxed itself in. Then it takes the shortest way to the nearest cleaned tile that has a free one beside it,
  and starts again. It is done when there is none.
- **As published, Spiral-STC**: squares as wide as the tool, joined to blocks of two by two; a tree that grows from block to block
  anticlockwise; the robot keeps to the right of it, all the way round and back. For `n` squares, `m` of them on the edge, that takes at
  most `n + m` steps.
- **Different, both**: a tile is 3 cm narrower than the brush and not as wide as the robot. No flat is built in multiples of a tile, so a
  tile counts as free if the robot fits anywhere in it, and it stands as near to the middle as it can. Ways between tiles that are not
  neighbours are found by `goTo()` on the robot's own map, in squares of 5 cm.
- **Different, BA\***: of the backtracking points, those in a corner of what is left come first. And a way that turns out to be blocked when
  the robot stands right before it stays blocked, or a noisy map would call it back for a few millimetres again and again.
- **Our reading, Spiral-STC**: how a block is crossed that has something in it. The bound of `n + m` steps holds all the same; see below.

Both leave a strip along most walls. That is no fault of the program: the last whole tile seldom ends where the floor does, and both papers
count tiles, not floor. They also go from tile to tile, so they can miss a way in that is only a few centimetres wider than the robot and
does not lie in line with the tiles. With the usual robot of 34 cm that is rare. One of 60 cm leaves out whole rooms that `flatbot` gets
into.

### `flatbot`

Its lanes are as far apart as its brush covers whole squares of its map, which are 5 cm wide. Lanes that are one square further apart would
look clean on that map and leave a strip between them that only the score sees.

### The yardstick

`known` has a finished map before it starts and is told where it is, whatever the senses of the others. It draws the same lines as our robot,
but the order is worked out once for the whole flat. That is a good round, not a proven best one, so "1.20 x known" means: 1.2 times as long
as a good plan by somebody who knows the flat, not 1.2 times the shortest possible.

## How they are measured

- **Clean** is what the brush has really been over, in squares of 1 cm, as a share of what a robot of this size can reach. The robot's own
  map has squares of 5 cm and takes a square for clean as soon as the brush has touched its middle, which flatters it.
- **It thinks** is the same for the way the robot believes it has driven, laid over the flat as it is. A map that is a little stretched or
  turned costs points here even if the robot cleans well, so this can be lower than the truth.
- **Of all floor** counts the floor it cannot get to as well: under low furniture, behind narrow gaps, in corners. The difference is due to
  the size of the robot, not to the brain.
- **After so many minutes** is the main result. A time to reach 90 % says nothing about a robot that never gets there.
- **90 % after** is the middle flat, and "never" counts as longer than any time. `Got to 90 %` is the share of runs that did.
- **Overlap** is how much floor it has driven over again: 0 % for none, 100 % if it has cleaned everything twice.
- **Turns** are places where it changed direction by more than 45 degrees within 10 cm.
- **Docked** at the end of the hour, contacts touching. A robot that knows its place only has to stand within 5 cm.
- **The flat is the unit.** Runs in one flat are averaged first, brains are compared in the same flat with the same luck, and the intervals
  are from 10,000 draws of whole flats (bootstrap-t, [`study/stats.js`](../study/stats.js)).

## Results

The four drawn flats and the first eight that the generator makes, one run each, one hour, the usual robot of 34 cm. These flats were also
used while the brains were being written, so read the tables as a description and not as a test. The study in [`study/`](../study/README.md)
keeps homes aside for that. Calculated on 27 December 2026; the commands below give the numbers of the code you have, and
[numbers.md](numbers.md) says which code that was.

In short, for these twelve flats:

- **Not knowing the flat costs time, not floor.** `flatbot` and `known` end level, but `flatbot` needs 1.17 times as long to get to 90 %,
  and after 20 minutes it is 4 points behind.
- **Tiles are quick and leave the edges.** `ba` and `stc` drive less than anybody else without a map, and for the first 10 minutes `ba`
  cannot be told from `flatbot`. Then they stop a little above 90 %. What is left lies along the walls.
- **`greedy` and `snake` get nearly everywhere and take their time**: 1.5 times as long as `known` to 90 %, and more than half as much way
  again as the tiles.
- **Luck does not get through doors.** `bounce` has three quarters of the floor after an hour, though it does what is published in an empty
  room.
- **Having to find out where it is** costs the brains that draw a map 0.3 to 1.5 points of clean floor here, `flatbot` the most.

### They know where they are

```sh
node tools/bench.mjs --flats studio,two-bedroom,family,loft,random:1-8 --luck 1 \
  --brains bounce,spiral,greedy,snake,ba,stc,flatbot,known
```

Floor really clean after so many minutes, in % of what a robot of this size can reach:

| Brain   | 5 min | 10 min | 20 min | 30 min | 60 min |
| ------- | ----: | -----: | -----: | -----: | -----: |
| bounce  |  21.6 |   34.6 |   47.9 |   58.3 |   75.3 |
| spiral  |  24.1 |   36.7 |   55.9 |   64.7 |   83.3 |
| greedy  |  37.8 |   60.9 |   83.4 |   93.6 |   96.8 |
| snake   |  35.5 |   57.9 |   82.4 |   93.2 |   96.9 |
| ba      |  38.4 |   65.1 |   88.1 |   92.0 |   92.1 |
| stc     |  35.2 |   60.5 |   87.3 |   91.4 |   91.4 |
| flatbot |  40.4 |   65.3 |   92.0 |   98.0 |   98.2 |
| known   |  41.8 |   70.3 |   96.4 |   98.3 |   98.3 |

Points ahead of flatbot in the same flats with the same luck, with 95 % intervals over flats:

| Brain  |                  5 min |                 10 min |                 20 min |                 30 min |                 60 min |
| ------ | ---------------------: | ---------------------: | ---------------------: | ---------------------: | ---------------------: |
| bounce | -18.8 (-31.2 to -13.4) | -30.7 (-38.7 to -24.0) | -44.1 (-52.4 to -34.2) | -39.6 (-53.0 to -26.3) | -22.9 (-33.7 to -13.6) |
| spiral | -16.3 (-28.8 to -11.8) | -28.6 (-35.7 to -23.9) | -36.1 (-44.3 to -26.5) | -33.3 (-45.0 to -21.1) |  -14.9 (-23.9 to -8.6) |
| greedy |    -2.6 (-5.6 to -0.9) |   -4.4 (-10.2 to -1.3) |   -8.6 (-13.3 to -4.6) |   -4.3 (-14.7 to -1.4) |    -1.4 (-1.6 to -1.2) |
| snake  |    -4.9 (-7.6 to -2.3) |   -7.4 (-11.2 to -4.1) |   -9.6 (-15.2 to -5.0) |   -4.8 (-15.6 to -2.1) |    -1.3 (-1.5 to -1.1) |
| ba     |    -2.0 (-4.2 to +1.3) |    -0.1 (-3.3 to +4.1) |    -3.9 (-5.4 to -0.5) |    -6.0 (-6.9 to -5.3) |    -6.1 (-6.9 to -5.4) |
| stc    |    -5.2 (-7.1 to -4.0) |    -4.8 (-7.2 to -1.5) |    -4.7 (-6.5 to -2.4) |    -6.5 (-7.6 to -5.3) |    -6.7 (-7.6 to -5.7) |
| known  |    +1.4 (-0.8 to +4.7) |    +5.0 (+2.6 to +8.4) |   +4.4 (+1.7 to +10.1) |    +0.3 (-0.0 to +1.1) |    +0.1 (-0.1 to +0.2) |

At the end, on average, but the middle flat for the times:

| Brain   | Clean, % | It thinks, % | Of all floor, % | 90 % after | Got to 90 % | x known | Minutes | Metres | Overlap, % | Turns | Bumps | Docked |
| ------- | -------: | -----------: | --------------: | ---------: | ----------: | ------: | ------: | -----: | ---------: | ----: | ----: | -----: |
| bounce  |     75.3 |         75.3 |            67.1 |      never |        17 % |   never |   never |    760 |        625 |   700 |   707 |    0 % |
| spiral  |     83.3 |         83.3 |            75.1 |      never |        25 % |   never |   never |    660 |        463 |   319 |  1034 |    0 % |
| greedy  |     96.8 |         96.8 |            84.8 |       21.6 |       100 % |    1.50 |    33.5 |    389 |        154 |   370 |     1 |  100 % |
| snake   |     96.9 |         96.9 |            84.8 |       21.9 |       100 % |    1.51 |    33.3 |    388 |        152 |   402 |     0 |  100 % |
| ba      |     92.1 |         92.1 |            80.9 |       17.8 |        92 % |    1.17 |    19.6 |    251 |         69 |   263 |     2 |  100 % |
| stc     |     91.4 |         91.4 |            80.2 |       21.3 |        75 % |    1.26 |    19.9 |    216 |         47 |   315 |     2 |  100 % |
| flatbot |     98.2 |         98.2 |            86.7 |       18.7 |       100 % |    1.17 |    21.0 |    263 |         63 |   215 |     0 |  100 % |
| known   |     98.3 |         98.3 |            86.7 |       15.5 |       100 % |    1.00 |    18.0 |    226 |         43 |   182 |     0 |  100 % |

### They have to find out

The same with `--sense vacuum --locate scan`: wheels that slip, a noisy laser, and a robot that works out its place by comparing what it
sees with its own map. `bounce` has no laser and can only count the turns of its wheels, which it makes no use of anyway. How bad the senses
are is our choice ([`src/noise.js`](../src/noise.js)), not a measurement of a product.

**This is one cheap robot in twelve flats, not twelve robots.** The luck also decides how far off its wheels and its laser are, and with
`--luck 1` the laser measures 1.8 % short everywhere. The intervals do not cover that. With six such robots, `--luck 1-6`, `flatbot` comes
to between 96.7 and 97.9 % after an hour and `greedy` to between 96.0 and 97.0 %; with each of the six `flatbot` is ahead, by 0.6 to 1.0
points.

The command also prints the differences from `flatbot` with their intervals, as above.

Floor really clean after so many minutes, in % of what a robot of this size can reach:

| Brain   | 5 min | 10 min | 20 min | 30 min | 60 min |
| ------- | ----: | -----: | -----: | -----: | -----: |
| bounce  |  20.9 |   30.4 |   48.3 |   57.9 |   76.5 |
| spiral  |  22.6 |   40.3 |   57.5 |   65.7 |   85.6 |
| greedy  |  35.1 |   58.9 |   82.7 |   92.4 |   96.0 |
| snake   |  32.3 |   55.1 |   81.6 |   90.3 |   96.1 |
| ba      |  36.6 |   63.3 |   87.0 |   91.1 |   91.1 |
| stc     |  32.3 |   58.2 |   86.2 |   91.0 |   91.1 |
| flatbot |  37.5 |   60.7 |   86.3 |   95.4 |   96.7 |
| known   |  41.8 |   70.3 |   96.4 |   98.3 |   98.3 |

At the end, on average, but the middle flat for the times:

| Brain   | Clean, % | It thinks, % | Of all floor, % | 90 % after | Got to 90 % | x known | Minutes | Metres | Overlap, % | Turns | Bumps | Docked |
| ------- | -------: | -----------: | --------------: | ---------: | ----------: | ------: | ------: | -----: | ---------: | ----: | ----: | -----: |
| bounce  |     76.5 |         36.3 |            68.2 |      never |        25 % |   never |   never |    740 |        610 |   722 |   740 |    0 % |
| spiral  |     85.6 |         80.6 |            77.0 |      never |        33 % |   never |   never |    660 |        448 |   344 |  1025 |    0 % |
| greedy  |     96.0 |         89.9 |            84.1 |       23.0 |       100 % |    1.57 |    33.8 |    397 |        163 |   375 |     3 |  100 % |
| snake   |     96.1 |         90.0 |            84.1 |       24.8 |       100 % |    1.74 |    35.6 |    411 |        166 |   413 |     3 |   92 % |
| ba      |     91.1 |         85.8 |            79.9 |       20.1 |        83 % |    1.30 |    21.3 |    274 |         87 |   273 |     2 |  100 % |
| stc     |     91.1 |         85.8 |            79.8 |       19.9 |        92 % |    1.31 |    20.5 |    218 |         50 |   330 |     2 |  100 % |
| flatbot |     96.7 |         90.9 |            85.2 |       20.2 |       100 % |    1.34 |    23.4 |    317 |         99 |   252 |     0 |  100 % |
| known   |     98.3 |         98.3 |            86.7 |       15.5 |       100 % |    1.00 |    18.0 |    226 |         43 |   182 |     0 |  100 % |

### What the free place in a tile is worth

A tile of `ba` is free if the robot fits anywhere in it. How much hangs on that shows a copy of `ba.js` in which `stand` asks for the exact
middle, `robot.stand(middle(name))`. In eight flats it stops at 71.4 % where `ba` comes to 92.4 %, 21 points less (17 to 25, 95 % interval
over flats):

```sh
node tools/bench.mjs --flats studio,two-bedroom,family,loft,random:1-4 --luck 1 \
  --brains ba --brain ba-strict.js --against ba
```

## What is checked

`node --test test/baselines.test.js` runs these every time:

- **The random robot obeys the published law.** In empty rooms of 3 x 3, 4 x 5 and 8 x 8 m the clean share grows like `1 - exp(-d / k)` with
  the distance `d`; R² is above 0.98, and `k` is 0.9 to 1.3 times area / brush width, where a robot without any memory would have 1. For 98
  % it takes 4 to 6 times as long as `known`. A patent of iRobot says "approximately five times". This checks the wheels, the walls and the
  luck. It says nothing about furniture or about how a robot finds its place.
- **Spiral-STC keeps its bound.** On 1,000 random boards it gets to every square, comes back to where it started, and never takes more than
  `n + m` steps.
- **BA\* leaves out no tile.** Afterwards the middle of every tile it could have driven to, tile by tile and with 1.5 cm to spare, is clean.
- **Nobody is faster than the yardstick** in two of the drawn flats, and it leaves less than 4 % of the floor.

## What this does not say

- Which brain is best in real homes. The flats are drawn or generated, the furniture stands still, there are no cables, carpets, cats or
  doors that move.
- Which published algorithm is best. Both were made for boards of squares and are measured here on floor, by a robot that drives at 0.35 m/s
  and turns on the spot in a second. With a slower turn, whoever turns less would gain.
- Anything about energy or suction. Nobody has measured a robot for that here.

## Sources

"Extract" means that we have seen the source only as a search result shows it.

- H. H. Viet, V.-H. Dang, M. N. U. Laskar, T. Chung: BA\*: an online complete coverage algorithm for cleaning robots. _Applied Intelligence_
  39 (2013), 217-235. [doi 10.1007/s10489-012-0406-4](https://doi.org/10.1007/s10489-012-0406-4). Extract, with the abstract.
- Y. Gabriely, E. Rimon: Spiral-STC: an on-line coverage algorithm of grid environments by a mobile robot. _ICRA_ 2002, 954-960.
  [doi 10.1109/ROBOT.2002.1013479](https://doi.org/10.1109/ROBOT.2002.1013479). Extract.
- Y. Gabriely, E. Rimon: Competitive on-line coverage of grid environments by a mobile robot. _Computational Geometry_ 24 (2003), 197-224.
  [doi 10.1016/S0925-7721(02)00110-4](<https://doi.org/10.1016/S0925-7721(02)00110-4>). Extract; the bound is in the abstract.
- H. Choset, P. Pignon: Coverage path planning: the boustrophedon cellular decomposition. _Field and Service Robotics_ 1998. Extract. Our
  lanes run room by room; we do not cut rooms into cells as they do.
- B. Yamauchi: A frontier-based approach for autonomous exploration. _CIRA_ 1997. Extract.
- K. L. Doty, R. R. Harrison: Sweep strategies for a sensory-driven, behavior-based vacuum cleaning agent. _AAAI Fall Symposium_ 1993.
  Extract.
- T. Pallejà, M. Tresanchez, M. Teixidó, J. Palacín: Modeling floor-cleaning coverage performances of some domestic mobile robots in a
  reduced scenario. _Robotics and Autonomous Systems_ 58 (2010), 37-45. Seen only through papers that cite it: they report one exponential
  over the distance.
- iRobot, EP 2386924 A1 (Mobile robot): "approximately five times as long". Extract. A statement in a patent, not a measurement.
