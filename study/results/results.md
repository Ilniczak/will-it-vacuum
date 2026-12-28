# Where does the floor go that a robot vacuum misses?

Results of the study in `study/`, full version. Everything here is simulated; no real robot has driven for it.

**Confirmatory.** Made on homes nobody had looked at before, by the frozen protocol.

## The question, and what became of it

|     | Hypothesis                                                                                                                                                                                                                           | Verdict | Found |             Interval | Homes | Chance, corrected |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------- | ----: | -------------------: | ----: | ----------------: |
| H8  | For a robot that takes the told position as it comes and whose map does not know how wrong it is, the errors of its own scan matcher cost more floor when their order is shuffled than in their own order, both put in from outside. | holds   |  8.35 | 6.99 to 10.40 (95 %) |   120 |                   |

The other hypotheses. The secondary ones are corrected for being several (Holm).

|     | Hypothesis                                                                                                        | Verdict       | Found |             Interval | Homes | Chance, corrected |
| --- | ----------------------------------------------------------------------------------------------------------------- | ------------- | ----: | -------------------: | ----: | ----------------: |
| H8h | The same in ProcTHOR houses.                                                                                      | holds         | 13.13 | 9.46 to 18.65 (95 %) |    60 |            0.0014 |
| H1  | White noise of 3 cm for x and y costs at least 5 points more floor than finding one's place by laser.             | holds         | 10.23 | 9.81 to 10.78 (95 %) |    60 |            0.0014 |
| H3  | A constant offset of 4.2 cm costs more floor when the map is true than when the map shares it.                    | holds         |  4.96 | 2.68 to 15.03 (95 %) |    60 |            0.0014 |
| H4  | Finding its place by laser costs a robot less than 1 point.                                                       | does not hold | -0.24 | -1.30 to 0.03 (90 %) |   120 |            0.2942 |
| H9  | A plain filter with the wheels removes at least half of what white noise of 3 cm costs, for each of three brains. | holds         |  5.33 | 3.43 to 11.10 (95 %) |    60 |            0.0014 |
| H10 | Behind a filter, too, the order of the errors makes a difference, in one direction or the other.                  | holds         |  1.54 |  1.13 to 3.12 (95 %) |   120 |            0.0014 |
| H7  | In MuJoCo clean floor differs by less than 2 points, and no two conditions clearly change places.                 | does not hold |  1.14 |  0.90 to 1.75 (90 %) |    12 |            0.2282 |

|     | Hypothesis                                                                                                               | Verdict | Found | Interval | Homes | Chance, corrected |
| --- | ------------------------------------------------------------------------------------------------------------------------ | ------- | ----: | -------: | ----: | ----------------: |
| H6  | No set of shifts opens a way unless the two largest add up to at least the width of the robot less the width of the way. | holds   |  0.00 |          |       |                   |

- H8: Median 5.9 (mean and median part by 2.5 points), above 0 in 120 of 120 homes. Without the runs that gave up: 5.0 (4.3 to 5.7), median 4.0, 117 homes. The whole interval is above 1 point. With a map that is told how big the errors are: 5.4 (3.8 to 7.4), median 2.8 (mean and median part by 2.6 points).
- H8h: Median 5.8 (mean and median part by 7.3 points), above 0 in 60 of 60 homes. Without the runs that gave up: 4.0 (3.2 to 4.9), median 3.1, 46 homes.
- H1: Median 9.9, above 0 in 60 of 60 homes. Absolute error 4.2 cm with white noise and 5.4 cm for the robot that finds its place itself. They were not made equal; that is what H8 is for.
- H3: Median 2.2 (mean and median part by 2.7 points), above 0 in 60 of 60 homes. Without the runs that gave up: 2.4 (2.1 to 2.8), median 2.2, 56 homes. Slow noise (60 s), described and not tested: 3.6 (1.3 to 13.9). Median 0.7 (mean and median part by 2.9 points), above 0 in 43 of 60 homes. Without the runs that gave up: 0.9 (0.5 to 1.5), median 0.6, 56 homes.
- H4: Median 0.0 points. By the protocol we then write: "Not confirmed. We say what finding its place may cost at most by the interval."
- H9: Median 2.5 points (mean and median part by 2.8 points). The figures are those of the brain that is nearest to failing: 0.5 x loss without the filter, less the loss with it.
- H10: Median 1.1 points. Above 0: behind a filter the errors in their own order cost more than shuffled ones.
- H7: Median 0.9 points. The largest of 3 differences (finds its place itself). From most to least clean floor: finds its place itself, told its place, white noise, 3 cm, in both simulators. By the protocol we then write: "We print the difference as the error of our simulator."
- H6: Cases under the bound, of 11256 in random rooms and 4518 in houses.

With so few homes an interval knows nothing of what is rare: something that goes wrong in one home out of ten does not happen in ten homes at all once in three times. And where one home stands out, the interval reaches far to that side.

## E0. Against known answers

A robot that turns at random in an empty room should clean 1 - exp(-d / k) of it after d metres, with k = area / brush width.

| Room  | Runs | k, in area / width |   SD |    R2 |
| ----- | ---: | -----------------: | ---: | ----: |
| 3x3 m |   20 |               1.16 | 0.12 | 0.989 |
| 4x5 m |   20 |               1.12 | 0.10 | 0.995 |
| 8x8 m |   20 |               1.07 | 0.04 | 0.998 |

Straight lanes in an empty room, a constant normal error for every lane. Share of floor missed, %.

| Overlap | Error, cm | Formula: edges | Formula: lanes | Together | Simulated |
| ------- | --------: | -------------: | -------------: | -------: | --------: |
| 0 cm    |         2 |           0.20 |           3.65 |     3.85 |      3.89 |
| 0 cm    |         3 |           0.31 |           5.33 |     5.63 |      5.69 |
| 0 cm    |         5 |           0.51 |           9.21 |     9.72 |      9.73 |
| 3 cm    |         2 |           0.20 |           0.76 |     0.97 |      0.99 |
| 3 cm    |         3 |           0.30 |           2.12 |     2.42 |      2.44 |
| 3 cm    |         5 |           0.51 |           5.72 |     6.23 |      6.25 |
| 6 cm    |         2 |           0.21 |           0.07 |     0.27 |      0.27 |
| 6 cm    |         3 |           0.31 |           0.61 |     0.91 |      0.95 |
| 6 cm    |         5 |           0.52 |           3.13 |     3.65 |      3.68 |

ProcTHOR test houses with two rooms or more (787) in which a disc gets from the front door to a room of every kind, %, against the answer that Sokienah et al. (2026) give for every single house: at 40 cm by their squares of 2 cm, else by their exact shapes. Theirs is the rule that the disc starts inside at the place nearest to the shut front door, at most 80 cm away, and that walls are 8 cm thick. We wrote it down after reading their paper and their code, so this checks our geometry and is no independent prediction. Ours is that the disc comes in through the open door. "Only here / only there" counts houses that are open by one answer and shut by the other.

| Disc    | Published | Here, their rule | only here / only there | Here, our rule | only here / only there | Here, our rule on squares of 2 cm |
| ------- | --------: | ---------------: | ---------------------: | -------------: | ---------------------: | --------------------------------: |
| 40 cm   |      99.4 |             99.4 |                  0 / 0 |           99.5 |                  1 / 0 |                              99.4 |
| 76 cm   |      87.0 |             87.0 |                  1 / 1 |           88.3 |                 17 / 7 |                              85.8 |
| 91.5 cm |      75.9 |             75.6 |                  1 / 3 |           76.1 |                  8 / 6 |                              73.2 |

By their rule, houses that come out differently for one disc or more: 5 of 787. The study stops at more than 10.

| House |    Disc | Here | There | Widest way here, cm |                                                      Why |
| ----- | ------: | ---: | ----: | ------------------: | -------------------------------------------------------: |
| 193   |   76 cm | open |  shut |          over 96.50 | the same as theirs once things are counted by their rule |
| 193   | 91.5 cm | open |  shut |          over 96.50 | the same as theirs once things are counted by their rule |
| 354   | 91.5 cm | shut |  open |               91.43 |                      its widest way is 0.7 mm too narrow |
| 506   |   76 cm | shut |  open |               75.96 |                      its widest way is 0.4 mm too narrow |
| 826   | 91.5 cm | shut |  open |               78.17 | the same as theirs once things are counted by their rule |
| 829   | 91.5 cm | shut |  open |               91.49 |                      its widest way is 0.1 mm too narrow |

All checks passed.

![](figures/e0-known.svg)

## E2. The whole robot

All of it is simulated. A point is one hundredth of the floor that the robot can get to, measured on squares of 1 cm. Floor lost: how many points a robot leaves dirty that the same robot cleans when it is told its place, in the same home, with the same faults in its wheels and its laser. Every interval is a 95 % interval over homes unless it says otherwise.

### Does the order of the errors matter?

A robot that finds its place by laser is always a little wrong. We recorded its errors and gave them to a second robot of the same kind that is otherwise told its place: once in the order in which they were made, once shuffled look by look. The values are the same, only what hangs together is not. In 120 homes (flatbot, generated homes) the shuffled errors cost **8.4 points more** floor than the same errors in their own order. Shuffled minus own order: 8.4 (7.0 to 10.4), median 5.9 (mean and median part by 2.5 points), from home to home 0.0 to 57.2.

Step by step. Each line differs from the one above in one thing; only the blocks of 20 s and of 1 s are to be held against the line two lines up. The last four are "own order" and "shuffled" twice more: with a filter behind them, and with a map that takes a wall for one wall although it jumps. Both are told how big the errors are.

| Condition                     | What is different                                                                           | Floor lost | 95 % interval | Median | Error, cm | per metre, cm |
| ----------------------------- | ------------------------------------------------------------------------------------------- | ---------: | ------------: | -----: | --------: | ------------: |
| finds its place itself        | finds its place by laser, and makes the recording                                           |       -0.2 |   -1.4 to 0.1 |    0.0 |       5.4 |           1.3 |
| its errors, by place          | the same errors put in from outside, each where it was made                                 |       -0.3 |   -1.4 to 0.0 |    0.0 |       5.4 |           1.2 |
| its errors, own order         | each when it was made: they do not belong to a place any more                               |        1.7 |    1.0 to 2.1 |    1.5 |       5.4 |           1.7 |
| own order, from the middle on | the same, begun in the middle: like the shuffled ones they are there from the first look on |        1.9 |    1.2 to 2.5 |    1.6 |       5.4 |           1.7 |
| its errors, blocks of 20 s    | their order shuffled, 20 s stay together                                                    |        2.9 |    2.4 to 3.5 |    2.5 |       5.3 |           3.2 |
| its errors, blocks of 5 s     | 5 s stay together                                                                           |        4.0 |    3.2 to 4.9 |    3.4 |       5.4 |           5.4 |
| the same, soft seams          | the same without a jump from one block to the next                                          |        4.0 |    3.1 to 5.0 |    3.0 |       5.2 |           5.1 |
| its errors, blocks of 1 s     | 1 s stays together                                                                          |        7.0 |    5.6 to 9.1 |    4.3 |       5.4 |           5.7 |
| its errors, shuffled          | every look by itself                                                                        |       10.1 |   8.4 to 12.4 |    6.8 |       5.4 |           5.8 |
| own order, with a filter      | own order, but weighed against the wheels                                                   |        1.8 |    1.2 to 2.6 |    1.5 |       5.3 |           1.4 |
| shuffled, with a filter       | shuffled, but weighed against the wheels                                                    |        0.3 |   -0.9 to 0.6 |    0.4 |       3.4 |           1.1 |
| own order, and its map knows  | own order, but the map is told how big the errors are                                       |        1.9 |    1.0 to 3.0 |    0.8 |       5.4 |           1.7 |
| shuffled, and its map knows   | shuffled, but the map is told how big the errors are                                        |        7.3 |    5.7 to 9.5 |    3.9 |       5.4 |           5.8 |

![](figures/e2-chain.svg)

What that says, taken in pairs. Two things are called equal only if the 90 % interval of their difference lies within a point of 0.

| More                        | than                         | What differs                                                                                                                | Points | 95 % interval | Median |              Reading |
| --------------------------- | ---------------------------- | --------------------------------------------------------------------------------------------------------------------------- | -----: | ------------: | -----: | -------------------: |
| its errors, shuffled        | its errors, own order        | the order of the errors (H8)                                                                                                |    8.4 |   7.0 to 10.4 |    5.9 |                 more |
| its errors, own order       | its errors, by place         | whether an error stays where it was made                                                                                    |    2.0 |    1.7 to 2.4 |    1.4 |                 more |
| its errors, by place        | finds its place itself       | what only the live robot does: it learns the habits of its wheels, refuses looks that do not fit, and reacts to its own map |    0.0 |   -0.1 to 0.0 |    0.0 | equal within a point |
| its errors, blocks of 5 s   | the same, soft seams         | the jumps between two blocks                                                                                                |    0.0 |   -0.6 to 0.6 |    0.1 | equal within a point |
| own order, with a filter    | shuffled, with a filter      | the order of the errors behind a filter (H10)                                                                               |    1.5 |    1.1 to 3.1 |    1.1 |                 more |
| shuffled, and its map knows | own order, and its map knows | the order of the errors, if the map is told how big they are                                                                |    5.4 |    3.8 to 7.4 |    2.8 |                 more |

- Shuffled errors cost more than the same errors in their own order. At the same size the order matters, for a robot without a filter.
- The errors in their own order cost more than the same errors by place. That they no longer belong to a place costs something as well.
- Put in by place, the errors cost as much as they cost the live robot. That it reacts to its own errors adds nothing we can measure.
- Behind a filter it is the other way round: there the errors in their own order cost more. The first sentence must never be said without this one.
- With a map that is told how big the errors are, the difference is 2.9 points smaller (2.0 to 4.1), median 2.2. That much of it is the price of a map that does not know how wrong the robot is, and not of the order alone. The first sentence must never be said without this one either.

### Could something else explain it?

The same difference, shuffled minus own order, looked at more strictly.

|                                                                                   | Homes | Points | 95 % interval | Median |
| --------------------------------------------------------------------------------- | ----: | -----: | ------------: | -----: |
| All homes                                                                         |   120 |    8.4 |   7.0 to 10.4 |    5.9 |
| Without runs that gave up                                                         |   117 |    5.0 |    4.3 to 5.7 |    4.0 |
| Only homes where the two errors came out within 10 % of each other                |   120 |    8.4 |   7.0 to 10.4 |    5.9 |
| Only homes where the error in its own order had nothing left to do with the place |   120 |    8.4 |   7.0 to 10.4 |    5.9 |
| Counted on all bare floor of the home, also behind ways that count as too narrow  |   120 |    7.7 |    6.5 to 9.5 |    5.8 |
| Against own order begun in the middle: neither starts without an error            |   120 |    8.2 |   6.9 to 10.0 |    5.4 |
| Floor clean after 20 minutes                                                      |   120 |   15.8 |  14.0 to 17.7 |   17.3 |
| Floor clean after 30 minutes                                                      |   120 |   15.9 |  13.6 to 18.4 |   13.8 |

- Size: in 0 of 120 homes the two errors came out more than 10 % apart. A robot may be done before the recording ends, or after.
- Way: the robot with the errors in their own order was 10 cm away from where the recorded one had been after 2 to 21 s. From then on its errors no longer belonged to the place it was at.
- Time: it ran 0.9 to 2.1 times as long as the recording, with shuffled errors 0.3 to 3.8 times. When a recording ends it is played backwards.
- Standing: at work it stood still 13 % of the time, with shuffled errors 22 %.
- Dependence on size: over 240 runs the difference and the size of the recorded error correlate by 0.77. So any one number holds for this matcher and this laser only.

![](figures/e2-size.svg)

### Other planners, other homes

The same steps for three planners, in homes from our generator and in ProcTHOR houses, which others made. Points of floor, mean and 95 % interval. The three share one map and one laser, so they are not three independent witnesses. Where mean and median are far apart, a few robots that gave up or ran out of time make the mean.

| Robot and homes          | Homes | Shuffled minus own order | Median | Own order minus by place | Median | By place minus live | Median |     Live minus told | Median |
| ------------------------ | ----: | -----------------------: | -----: | -----------------------: | -----: | ------------------: | -----: | ------------------: | -----: |
| flatbot, generated homes |   120 |        8.4 (7.0 to 10.4) |    5.9 |         2.0 (1.7 to 2.4) |    1.4 |   0.0 (-0.1 to 0.0) |    0.0 |  -0.2 (-1.4 to 0.1) |    0.0 |
| snake, generated homes   |    60 |       13.0 (9.2 to 18.6) |    5.4 |         1.3 (0.6 to 3.8) |    0.7 |   0.1 (-0.1 to 0.4) |    0.0 | -0.5 (-1.0 to -0.2) |   -0.1 |
| BA*, generated homes     |    60 |      17.5 (12.6 to 23.5) |    5.8 |         2.2 (0.9 to 7.4) |    0.6 |    0.1 (0.0 to 0.2) |    0.0 | -0.4 (-0.8 to -0.1) |   -0.4 |
| flatbot, ProcTHOR houses |    60 |       13.1 (9.5 to 18.6) |    5.8 |         2.3 (1.6 to 3.8) |    1.2 |  -0.1 (-0.3 to 0.0) |   -0.1 |    0.4 (0.2 to 0.7) |    0.3 |
| snake, ProcTHOR houses   |    60 |      20.8 (15.1 to 28.3) |    5.9 |         1.4 (0.9 to 2.6) |    0.7 |  -0.1 (-0.2 to 0.1) |   -0.1 |  -0.9 (-5.3 to 0.3) |    0.1 |
| BA*, ProcTHOR houses     |    60 |      23.8 (17.0 to 32.1) |    4.1 |         0.7 (0.4 to 1.1) |    0.4 |  -0.2 (-0.7 to 0.1) |    0.0 |    0.3 (0.0 to 0.7) |    0.2 |

![](figures/e2-order.svg)

### White noise, and what a filter leaves of it

Noise of 3 cm for x and y each, new at every look, once taken as it comes and once behind a filter. The filter is a plain Kalman filter that weighs each position against what the wheels say. It is told how big the noise is. flatbot, generated homes: noise in 60 homes, "finds its place itself" in 120. The last two columns take only homes that have both.

| Robot and homes          |        White noise | Median |    Behind a filter | Median | Left over | Finds its place itself | Median | White noise minus that | Median |
| ------------------------ | -----------------: | -----: | -----------------: | -----: | --------: | ---------------------: | -----: | ---------------------: | -----: |
| flatbot, generated homes | 10.1 (9.7 to 10.6) |    9.8 |   0.4 (0.2 to 0.5) |    0.4 |       3 % |     -0.2 (-1.4 to 0.1) |    0.0 |     10.2 (9.8 to 10.8) |    9.9 |
| snake, generated homes   | 11.0 (8.1 to 24.0) |    7.4 | -0.2 (-0.9 to 0.0) |    0.1 |      -2 % |    -0.5 (-1.0 to -0.2) |   -0.1 |     11.4 (8.5 to 24.3) |    7.5 |
| BA*, generated homes     | 10.8 (7.0 to 21.8) |    4.9 |  0.1 (-0.1 to 0.3) |    0.0 |       1 % |    -0.4 (-0.8 to -0.1) |   -0.4 |     11.2 (7.5 to 22.5) |    6.4 |
| flatbot, ProcTHOR houses | 11.1 (9.1 to 14.3) |    7.5 |   0.8 (0.5 to 1.7) |    0.6 |       7 % |       0.4 (0.2 to 0.7) |    0.3 |     10.5 (8.7 to 13.4) |    7.1 |
| snake, ProcTHOR houses   | 10.9 (7.9 to 14.4) |    6.7 | -0.5 (-4.3 to 0.8) |    0.3 |      -5 % |     -0.9 (-5.3 to 0.3) |    0.1 |     11.7 (9.3 to 15.5) |    6.7 |
| BA*, ProcTHOR houses     | 10.3 (7.0 to 15.3) |    3.4 |   0.1 (0.0 to 0.2) |    0.1 |       1 % |       0.3 (0.0 to 0.7) |    0.2 |     10.0 (6.7 to 14.9) |    3.5 |

![](figures/e2-white.svg)

### An error that stays

In path following a lasting error did more harm than a fast one (Raghavan and Singh 2026). There the path is given in the world. A cleaning robot plans on the map it has drawn itself, and that map can be off by as much. All errors here have the same size, 4.2 cm. "True map": only the steering is wrong. Beside the lane: how far the robot really was from the line it meant to drive.

| Condition                      | Floor lost | 95 % interval | Median | Error, cm | Beside the lane, cm |
| ------------------------------ | ---------: | ------------: | -----: | --------: | ------------------: |
| constant offset, its own map   |        0.0 |   -0.2 to 0.1 |    0.0 |       4.2 |                 3.1 |
| constant offset, true map      |        4.9 |   2.7 to 14.9 |    2.3 |       4.2 |                 3.0 |
| slow noise (60 s), its own map |        1.9 |    1.7 to 2.2 |    1.8 |       4.2 |                 3.0 |
| slow noise (60 s), true map    |        5.5 |   3.3 to 15.7 |    2.5 |       4.2 |                 2.8 |
| white noise, 3 cm              |       10.1 |   9.7 to 10.6 |    9.8 |       4.2 |                 2.1 |
| white noise, true map          |        3.9 |    2.6 to 9.6 |    2.3 |       4.2 |                 1.9 |

![](figures/e2-lasting.svg)

### How much hangs on our choices

Noise that only the planner gets, while map and score are at the true position, is the way Jonnarth et al. test theirs. Their planner was trained with noise, ours was not. CARE, C* and TRACE do not say how often they draw their noise; ours comes at every look, five times a second, unless it says otherwise. The laser of the robot takes everything for up to a few hundredths longer or shorter; the even one does not. Good and poor sensors are compared with a robot that has the same laser and is told its place.

| Condition                      | Floor lost | 95 % interval | Median |  Gave up | 90 % after, min | 99 % after, min | Error, cm |
| ------------------------------ | ---------: | ------------: | -----: | -------: | --------------: | --------------: | --------: |
| planner only, 1 cm             |        0.6 |    0.2 to 2.2 |    0.3 |  1 of 60 |              25 |           never |       1.4 |
| planner only, 2 cm             |        2.5 |    1.2 to 8.4 |    0.9 |  3 of 60 |              29 |           never |       2.8 |
| planner only, 5 cm             |        9.3 |   6.6 to 14.8 |    4.7 |  9 of 60 |              46 |           never |       7.1 |
| white noise, every 0.5 s       |        7.6 |    7.2 to 8.3 |    7.3 |  1 of 60 |              67 |           never |       4.2 |
| white noise, every second      |        5.7 |    5.3 to 6.1 |    5.5 |  0 of 60 |              38 |           never |       4.2 |
| white noise, every metre       |        3.6 |    3.4 to 4.0 |    3.5 |  0 of 60 |              27 |           never |       4.3 |
| white noise, and its map knows |        5.0 |    4.7 to 5.3 |    5.0 |  0 of 60 |              36 |           never |       4.2 |
| finds its place, even laser    |        0.5 |   -0.5 to 4.0 |   -0.1 |  1 of 60 |              21 |           never |       3.7 |
| finds its place, good sensors  |        0.2 |    0.1 to 0.3 |    0.2 |  0 of 60 |              21 |           never |       3.5 |
| finds its place, poor sensors  |       -0.2 |   -0.7 to 0.4 |   -0.3 |  1 of 60 |              28 |           never |      16.6 |
| wheels only                    |       52.3 |  46.4 to 58.3 |   55.8 | 60 of 60 |           never |           never |     395.7 |

Told its place, the same robot has 90 % after 21 minutes and 99 % after never (medians over its runs in 120 homes; "never" if less than half of the runs got there).

![](figures/e2-rest.svg)

### Which measure of the error goes with the loss?

H2, a description. Rank correlation within a home over 20 conditions, mean over 60 homes. The answer depends on the conditions we picked, so nothing is tested.

| Size of the error             | Rank correlation | 95 % interval | Median |
| ----------------------------- | ---------------: | ------------: | -----: |
| absolute                      |             0.33 |  0.28 to 0.37 |   0.33 |
| after the best shift and turn |             0.68 |  0.63 to 0.72 |   0.73 |
| per metre                     |             0.88 |  0.86 to 0.89 |   0.88 |
| from pass to pass             |             0.84 |  0.82 to 0.86 |   0.86 |

![](figures/e2-error.svg)

### Where the missed floor is

![](figures/e2-causes.svg)

Where the strips along edges come from. A robot that sees the walls nearer than they are, on its own map, keeps away from them by as much. That distance times the metres of edge per square metre gives the last column. It explains the strips and does not predict them, because the robot steers by the same map. Points of floor, more than when it is told its place.

| Condition                      | Homes | Walls nearer by, cm | Strips, as measured | By arithmetic |
| ------------------------------ | ----: | ------------------: | ------------------: | ------------: |
| finds its place itself         |   120 |                 0.0 |                -0.2 |           0.0 |
| its errors, by place           |   120 |                 0.0 |                -0.1 |           0.0 |
| its errors, own order          |   120 |                 0.9 |                 1.5 |           1.8 |
| own order, from the middle on  |   120 |                 0.9 |                 1.5 |           1.8 |
| its errors, blocks of 20 s     |   120 |                 1.4 |                 2.3 |           2.6 |
| its errors, blocks of 5 s      |   120 |                 1.9 |                 2.9 |           3.6 |
| the same, soft seams           |   120 |                 1.7 |                 2.8 |           3.3 |
| its errors, blocks of 1 s      |   120 |                 3.2 |                 3.9 |           6.1 |
| its errors, shuffled           |   120 |                 3.6 |                 5.7 |           7.0 |
| own order, with a filter       |   120 |                 0.9 |                 1.4 |           1.7 |
| shuffled, with a filter        |   120 |                 0.1 |                 0.3 |           0.3 |
| white noise, 3 cm              |    60 |                 4.2 |                 8.6 |           8.4 |
| white noise, with a filter     |    60 |                 0.1 |                 0.3 |           0.2 |
| constant offset, its own map   |    60 |                 0.0 |                 0.0 |           0.0 |
| slow noise (60 s), its own map |    60 |                 1.0 |                 1.7 |           1.9 |
| white noise, every 0.5 s       |    60 |                 4.1 |                 6.5 |           8.1 |
| white noise, every second      |    60 |                 3.5 |                 5.0 |           6.9 |
| white noise, every metre       |    60 |                 1.9 |                 3.1 |           3.8 |
| finds its place, even laser    |    60 |                -0.1 |                -0.3 |          -0.2 |
| wheels only                    |    60 |                 7.6 |                 2.2 |          15.0 |

![](figures/e2-maps.svg)

### How long an error lasts

Share of the error that is still there after a while, and how different the errors of two visits to a place are: 0 the same again, 1 as different as any two moments. The real systems are drones, a car and a hand with cameras; their files are public (see study/real.mjs). None of them is a vacuum with a laser.

| Whose error                               | Runs | after 1 s | after 5 s | after 10 s | after 60 s | Two visits |
| ----------------------------------------- | ---: | --------: | --------: | ---------: | ---------: | ---------: |
| simulated: finds its place itself         |  240 |      0.98 |      0.89 |       0.77 |       0.33 |       0.18 |
| simulated: its errors, by place           |  240 |      0.99 |      0.90 |       0.78 |       0.33 |       0.08 |
| simulated: its errors, own order          |  240 |      0.99 |      0.90 |       0.78 |       0.33 |       0.94 |
| simulated: its errors, blocks of 20 s     |  240 |      0.94 |      0.67 |       0.38 |      -0.02 |       1.01 |
| simulated: its errors, blocks of 5 s      |  240 |      0.79 |     -0.01 |       0.00 |      -0.01 |       1.01 |
| simulated: its errors, blocks of 1 s      |  240 |      0.00 |      0.00 |       0.00 |       0.00 |       1.00 |
| simulated: its errors, shuffled           |  240 |      0.00 |      0.00 |       0.00 |       0.00 |       1.00 |
| simulated: slow noise (60 s), its own map |   60 |      0.98 |      0.90 |       0.81 |       0.27 |       0.98 |
| simulated: white noise, 3 cm              |   60 |      0.00 |      0.00 |       0.00 |       0.00 |       1.00 |
| real: camera and gyroscope                |    6 |      0.94 |      0.71 |       0.58 |      -0.35 |       1.09 |
| real: two cameras and gyroscope           |    6 |      0.95 |      0.77 |       0.56 |      -0.27 |       1.13 |
| real: camera, gyroscope and map           |   11 |      0.84 |      0.46 |       0.19 |      -0.40 |       0.99 |
| real: car, ORB-SLAM                       |    1 |      0.99 |      0.92 |       0.81 |      -0.29 |       0.43 |
| real: car, S-PTAM                         |    1 |      0.99 |      0.96 |       0.91 |       0.43 |       1.42 |
| real: handheld, ORB-SLAM                  |    1 |      0.76 |      0.50 |       0.30 |            |       0.50 |

![](figures/e2-memory.svg)

### All numbers

**flatbot, generated homes.** Gave up: did not get back to the dock, or did with more than a tenth of the floor never visited. Time ran out: still busy after 90 minutes.

| Condition                      | Homes | Runs | Clean, % | It believes, % | Floor lost | 95 % interval | Median | Gave up | Lost without them | Median | Time ran out | Clean after 20 min, % | Clean after 30 min, % | Minutes |
| ------------------------------ | ----: | ---: | -------: | -------------: | ---------: | ------------: | -----: | ------: | ----------------: | -----: | -----------: | --------------------: | --------------------: | ------: |
| told its place                 |   120 |  240 |     97.2 |           97.2 |            |               |        |       2 |                   |        |            0 |                  83.2 |                  94.3 |      25 |
| finds its place itself         |   120 |  240 |     97.4 |           95.0 |       -0.2 |   -1.4 to 0.1 |    0.0 |       0 |   0.0 (120 homes) |    0.0 |            0 |                  84.2 |                  95.3 |      24 |
| its errors, by place           |   120 |  240 |     97.5 |           95.0 |       -0.3 |   -1.4 to 0.0 |    0.0 |       1 |   0.0 (120 homes) |    0.0 |            0 |                  84.6 |                  95.5 |      25 |
| its errors, own order          |   120 |  240 |     95.5 |           95.0 |        1.7 |    1.0 to 2.1 |    1.5 |       1 |   1.9 (120 homes) |    1.5 |            0 |                  80.0 |                  90.8 |      30 |
| own order, from the middle on  |   120 |  240 |     95.3 |           95.0 |        1.9 |    1.2 to 2.5 |    1.6 |       3 |   1.8 (120 homes) |    1.6 |            0 |                  78.7 |                  90.1 |      30 |
| its errors, blocks of 20 s     |   120 |  240 |     94.3 |           94.2 |        2.9 |    2.4 to 3.5 |    2.5 |       2 |   3.0 (120 homes) |    2.5 |            0 |                  77.9 |                  88.7 |      31 |
| its errors, blocks of 5 s      |   120 |  240 |     93.2 |           93.3 |        4.0 |    3.2 to 4.9 |    3.4 |       2 |   3.9 (120 homes) |    3.4 |            0 |                  75.3 |                  86.3 |      32 |
| the same, soft seams           |   120 |  240 |     93.2 |           93.2 |        4.0 |    3.1 to 5.0 |    3.0 |       6 |   3.5 (120 homes) |    2.9 |            0 |                  76.0 |                  86.9 |      31 |
| its errors, blocks of 1 s      |   120 |  240 |     90.2 |           91.6 |        7.0 |    5.6 to 9.1 |    4.3 |      17 |   4.7 (119 homes) |    3.9 |            1 |                  69.2 |                  80.5 |      36 |
| its errors, shuffled           |   120 |  240 |     87.1 |           91.5 |       10.1 |   8.4 to 12.4 |    6.8 |      28 |   6.5 (117 homes) |    5.4 |           13 |                  64.2 |                  74.9 |      40 |
| own order, with a filter       |   120 |  240 |     95.4 |           94.9 |        1.8 |    1.2 to 2.6 |    1.5 |       1 |   1.7 (120 homes) |    1.5 |            0 |                  79.6 |                  90.6 |      30 |
| shuffled, with a filter        |   120 |  240 |     96.9 |           96.0 |        0.3 |   -0.9 to 0.6 |    0.4 |       0 |   0.5 (120 homes) |    0.4 |            0 |                  82.5 |                  94.0 |      26 |
| own order, and its map knows   |   120 |  240 |     95.3 |           94.7 |        1.9 |    1.0 to 3.0 |    0.8 |       9 |   1.1 (120 homes) |    0.7 |            0 |                  78.3 |                  90.1 |      29 |
| shuffled, and its map knows    |   120 |  240 |     89.9 |           93.5 |        7.3 |    5.7 to 9.5 |    3.9 |      21 |   4.6 (118 homes) |    2.8 |            8 |                  65.7 |                  77.5 |      39 |
| white noise, 3 cm              |    60 |   60 |     87.1 |           93.5 |       10.1 |   9.7 to 10.6 |    9.8 |       0 |   10.1 (60 homes) |    9.8 |            0 |                  59.3 |                  71.5 |      45 |
| white noise, with a filter     |    60 |   60 |     96.9 |           97.1 |        0.4 |    0.2 to 0.5 |    0.4 |       0 |    0.4 (60 homes) |    0.4 |            0 |                  81.6 |                  93.3 |      27 |
| constant offset, its own map   |    60 |   60 |     97.2 |           95.7 |        0.0 |   -0.2 to 0.1 |    0.0 |       0 |    0.0 (60 homes) |    0.0 |            0 |                  82.2 |                  94.5 |      26 |
| constant offset, true map      |    60 |   60 |     92.3 |           92.9 |        4.9 |   2.7 to 14.9 |    2.3 |       4 |    2.4 (56 homes) |    2.2 |            0 |                  74.4 |                  86.5 |      29 |
| slow noise (60 s), its own map |    60 |   60 |     95.3 |           95.8 |        1.9 |    1.7 to 2.2 |    1.8 |       0 |    1.9 (60 homes) |    1.8 |            0 |                  76.7 |                  88.9 |      32 |
| slow noise (60 s), true map    |    60 |   60 |     91.7 |           92.8 |        5.5 |   3.3 to 15.7 |    2.5 |       4 |    2.8 (56 homes) |    2.4 |            0 |                  75.9 |                  87.9 |      27 |
| white noise, true map          |    60 |   60 |     93.3 |           96.9 |        3.9 |    2.6 to 9.6 |    2.3 |       4 |    2.5 (56 homes) |    2.3 |            0 |                  65.5 |                  78.2 |      39 |
| planner only, 1 cm             |    60 |   60 |     96.6 |           97.3 |        0.6 |    0.2 to 2.2 |    0.3 |       1 |    0.3 (59 homes) |    0.3 |            0 |                  79.0 |                  91.3 |      29 |
| planner only, 2 cm             |    60 |   60 |     94.7 |           96.2 |        2.5 |    1.2 to 8.4 |    0.9 |       3 |    1.0 (57 homes) |    0.9 |            0 |                  72.6 |                  86.0 |      32 |
| planner only, 5 cm             |    60 |   60 |     87.9 |           92.3 |        9.3 |   6.6 to 14.8 |    4.7 |       9 |    4.7 (51 homes) |    4.4 |            0 |                  58.1 |                  69.4 |      43 |
| white noise, every 0.5 s       |    60 |   60 |     89.6 |           93.2 |        7.6 |    7.2 to 8.3 |    7.3 |       1 |    7.4 (59 homes) |    7.3 |            0 |                  62.7 |                  75.4 |      43 |
| white noise, every second      |    60 |   60 |     91.5 |           93.6 |        5.7 |    5.3 to 6.1 |    5.5 |       0 |    5.7 (60 homes) |    5.5 |            0 |                  66.7 |                  78.3 |      41 |
| white noise, every metre       |    60 |   60 |     93.6 |           94.2 |        3.6 |    3.4 to 4.0 |    3.5 |       0 |    3.6 (60 homes) |    3.5 |            0 |                  73.3 |                  85.4 |      34 |
| told its place, good laser     |    60 |   60 |     97.6 |           97.6 |            |               |        |       0 |                   |        |            0 |                  83.9 |                  95.2 |      25 |
| finds its place, good sensors  |    60 |   60 |     97.4 |           96.0 |        0.2 |    0.1 to 0.3 |    0.2 |       0 |    0.2 (60 homes) |    0.2 |            0 |                  83.9 |                  95.3 |      24 |
| told its place, poor laser     |    60 |   60 |     94.3 |           94.4 |            |               |        |       0 |                   |        |            0 |                  74.8 |                  87.0 |      33 |
| finds its place, poor sensors  |    60 |   60 |     94.5 |           86.4 |       -0.2 |   -0.7 to 0.4 |   -0.3 |       1 |   -0.4 (59 homes) |   -0.4 |            0 |                  75.2 |                  87.6 |      32 |
| finds its place, even laser    |    60 |   60 |     96.7 |           95.2 |        0.5 |   -0.5 to 4.0 |   -0.1 |       1 |   -0.2 (59 homes) |   -0.1 |            0 |                  82.7 |                  94.2 |      25 |
| wheels only                    |    60 |   60 |     44.9 |           37.7 |       52.3 |  46.4 to 58.3 |   55.8 |      60 |                   |        |            0 |                  36.8 |                  40.6 |      34 |
| white noise, and its map knows |    60 |   60 |     92.2 |           97.1 |        5.0 |    4.7 to 5.3 |    5.0 |       0 |    5.0 (60 homes) |    5.0 |            0 |                  64.0 |                  76.8 |      41 |

How wrong it was, cm, means over runs. The made-up errors have the size given for x and y each, and half a degree for the heading.

| Condition                      | Absolute | Aligned | Per metre | Pass to pass | To the wall, mean | To the wall, size | Beside the lane | Standing | Bumps | Looked again |
| ------------------------------ | -------: | ------: | --------: | -----------: | ----------------: | ----------------: | --------------: | -------: | ----: | -----------: |
| told its place                 |      0.0 |     0.0 |       0.3 |          0.0 |              -0.2 |               0.7 |             0.5 |     13 % |   0.8 |          0.8 |
| finds its place itself         |      5.4 |     3.8 |       1.3 |          0.4 |              -0.2 |               0.6 |             3.8 |     13 % |   0.5 |          0.7 |
| its errors, by place           |      5.4 |     3.8 |       1.2 |          0.2 |              -0.2 |               0.6 |             3.8 |     13 % |   0.8 |          0.8 |
| its errors, own order          |      5.4 |     4.0 |       1.7 |          3.8 |              -1.1 |               2.2 |             3.8 |     13 % |   2.0 |          0.9 |
| own order, from the middle on  |      5.4 |     4.0 |       1.7 |          3.8 |              -1.1 |               2.2 |             3.9 |     13 % |   2.1 |          0.9 |
| its errors, blocks of 20 s     |      5.3 |     4.1 |       3.2 |          4.0 |              -1.5 |               2.8 |             3.8 |     14 % |   2.1 |          1.1 |
| its errors, blocks of 5 s      |      5.4 |     4.1 |       5.4 |          4.1 |              -2.1 |               3.4 |             3.8 |     14 % |   1.6 |          1.2 |
| the same, soft seams           |      5.2 |     3.9 |       5.1 |          3.9 |              -1.9 |               3.2 |             3.7 |     14 % |   3.0 |          1.0 |
| its errors, blocks of 1 s      |      5.4 |     4.1 |       5.7 |          4.0 |              -3.3 |               4.6 |             3.5 |     18 % |   2.3 |          1.7 |
| its errors, shuffled           |      5.4 |     4.1 |       5.8 |          4.1 |              -3.8 |               5.1 |             3.1 |     22 % |   1.5 |          1.5 |
| own order, with a filter       |      5.3 |     3.9 |       1.4 |          3.6 |              -1.0 |               2.1 |             3.9 |     13 % |   1.5 |          0.9 |
| shuffled, with a filter        |      3.4 |     1.0 |       1.1 |          1.0 |              -0.3 |               0.8 |             2.5 |     13 % |   1.1 |          0.7 |
| own order, and its map knows   |      5.4 |     4.0 |       1.7 |          3.6 |              -0.5 |               2.3 |             3.9 |     17 % |  37.8 |          1.4 |
| shuffled, and its map knows    |      5.4 |     4.1 |       5.8 |          4.1 |              -2.6 |               4.4 |             3.1 |     23 % |  13.9 |          1.6 |
| white noise, 3 cm              |      4.2 |     4.2 |       6.0 |          4.2 |              -4.5 |               5.7 |             2.1 |     21 % |   0.3 |          1.4 |
| white noise, with a filter     |      0.9 |     0.9 |       1.1 |          0.9 |              -0.4 |               0.8 |             0.8 |     13 % |   0.9 |          0.8 |
| constant offset, its own map   |      4.2 |     0.0 |       0.3 |          0.0 |              -0.2 |               0.7 |             3.1 |     13 % |   0.5 |          0.7 |
| constant offset, true map      |      4.2 |     0.0 |       0.3 |          0.0 |              -1.4 |               3.3 |             3.0 |     18 % | 131.2 |          1.7 |
| slow noise (60 s), its own map |      4.2 |     4.0 |       1.8 |          3.9 |              -1.2 |               2.2 |             3.0 |     13 % |   2.9 |          0.9 |
| slow noise (60 s), true map    |      4.2 |     3.9 |       1.9 |          3.6 |              -1.3 |               3.6 |             2.8 |     17 % |  92.6 |          2.3 |
| white noise, true map          |      4.2 |     4.2 |       6.0 |          4.2 |              -1.5 |               4.6 |             1.9 |     25 % | 108.3 |          1.8 |
| planner only, 1 cm             |      1.4 |     1.4 |       2.1 |          1.4 |              -0.4 |               1.3 |             0.9 |     15 % |  22.9 |          1.2 |
| planner only, 2 cm             |      2.8 |     2.8 |       4.0 |          2.8 |              -0.9 |               2.9 |             1.6 |     21 % |  84.4 |          1.7 |
| planner only, 5 cm             |      7.1 |     7.1 |       9.6 |          7.0 |              -3.4 |               7.4 |             3.4 |     32 % | 186.5 |          2.7 |
| white noise, every 0.5 s       |      4.2 |     4.2 |       5.9 |          4.2 |              -4.3 |               5.6 |             2.5 |     22 % |   0.3 |          1.1 |
| white noise, every second      |      4.2 |     4.2 |       5.9 |          4.2 |              -3.7 |               5.0 |             2.7 |     18 % |   0.7 |          1.3 |
| white noise, every metre       |      4.3 |     4.3 |       6.1 |          4.3 |              -2.2 |               3.5 |             3.0 |     14 % |   1.1 |          1.0 |
| told its place, good laser     |      0.0 |     0.0 |       0.1 |          0.0 |               0.0 |               0.4 |             0.5 |     12 % |   1.4 |          0.8 |
| finds its place, good sensors  |      3.5 |     2.6 |       0.9 |          0.4 |               0.0 |               0.4 |             2.4 |     12 % |   0.8 |          0.8 |
| told its place, poor laser     |      0.2 |     0.2 |       1.6 |          0.1 |              -0.3 |               2.3 |             0.5 |     13 % |   0.5 |          0.2 |
| finds its place, poor sensors  |     16.6 |    11.7 |       4.3 |          2.8 |              -0.6 |               2.3 |            11.4 |     13 % |   0.5 |          0.2 |
| finds its place, even laser    |      3.7 |     2.7 |       1.1 |          0.4 |              -0.2 |               0.5 |             2.6 |     13 % |   0.5 |          0.8 |
| wheels only                    |    395.7 |   250.0 |       4.6 |        163.8 |              -7.9 |              12.7 |           294.2 |     30 % |   2.9 |          9.5 |
| white noise, and its map knows |      4.2 |     4.2 |       6.0 |          4.2 |              -2.5 |               4.5 |             2.1 |     23 % |   7.5 |          1.3 |

**snake, generated homes.** Gave up: did not get back to the dock, or did with more than a tenth of the floor never visited. Time ran out: still busy after 90 minutes.

| Condition                  | Homes | Runs | Clean, % | It believes, % | Floor lost | 95 % interval | Median | Gave up | Lost without them | Median | Time ran out | Clean after 20 min, % | Clean after 30 min, % | Minutes |
| -------------------------- | ----: | ---: | -------: | -------------: | ---------: | ------------: | -----: | ------: | ----------------: | -----: | -----------: | --------------------: | --------------------: | ------: |
| told its place             |    60 |   60 |     96.1 |           96.2 |            |               |        |       0 |                   |        |            0 |                  80.0 |                  91.1 |      37 |
| finds its place itself     |    60 |   60 |     96.6 |           93.8 |       -0.5 |  -1.0 to -0.2 |   -0.1 |       0 |   -0.5 (60 homes) |   -0.1 |            0 |                  80.6 |                  91.5 |      37 |
| its errors, by place       |    60 |   60 |     96.5 |           93.7 |       -0.4 |  -0.9 to -0.2 |   -0.2 |       0 |   -0.4 (60 homes) |   -0.2 |            0 |                  80.1 |                  91.8 |      36 |
| its errors, own order      |    60 |   60 |     95.2 |           95.6 |        0.9 |    0.4 to 2.8 |    0.4 |       1 |    0.5 (59 homes) |    0.4 |            0 |                  75.9 |                  86.8 |      48 |
| its errors, shuffled       |    60 |   60 |     82.3 |           87.7 |       13.9 |   9.9 to 19.6 |    6.3 |      19 |    4.6 (41 homes) |    4.4 |           16 |                  56.5 |                  65.3 |      60 |
| white noise, 3 cm          |    60 |   60 |     85.2 |           91.7 |       11.0 |   8.1 to 24.0 |    7.4 |      14 |    7.3 (46 homes) |    7.2 |           10 |                  57.2 |                  68.6 |      58 |
| white noise, with a filter |    60 |   60 |     96.3 |           96.5 |       -0.2 |   -0.9 to 0.0 |    0.1 |       0 |   -0.2 (60 homes) |    0.1 |            0 |                  78.5 |                  90.7 |      38 |

How wrong it was, cm, means over runs. The made-up errors have the size given for x and y each, and half a degree for the heading.

| Condition                  | Absolute | Aligned | Per metre | Pass to pass | To the wall, mean | To the wall, size | Beside the lane | Standing | Bumps | Looked again |
| -------------------------- | -------: | ------: | --------: | -----------: | ----------------: | ----------------: | --------------: | -------: | ----: | -----------: |
| told its place             |      0.0 |     0.0 |       0.3 |          0.0 |              -0.3 |               0.6 |                 |          |   6.8 |          0.7 |
| finds its place itself     |      6.1 |     4.2 |       1.3 |          0.4 |              -0.3 |               0.6 |                 |          |   6.4 |          0.8 |
| its errors, by place       |      6.1 |     4.2 |       1.2 |          0.2 |              -0.3 |               0.5 |                 |          |   5.7 |          0.4 |
| its errors, own order      |      6.1 |     4.6 |       1.8 |          4.3 |              -1.2 |               2.3 |                 |          |   8.1 |          1.6 |
| its errors, shuffled       |      6.1 |     4.6 |       6.5 |          4.6 |              -4.8 |               6.1 |                 |          |   5.8 |          4.1 |
| white noise, 3 cm          |      4.2 |     4.2 |       6.0 |          4.2 |              -4.9 |               6.1 |                 |          |   3.7 |          4.5 |
| white noise, with a filter |      0.8 |     0.8 |       1.1 |          0.8 |              -0.3 |               0.8 |                 |          |   7.8 |          0.7 |

**BA*, generated homes.** Gave up: did not get back to the dock, or did with more than a tenth of the floor never visited. Time ran out: still busy after 90 minutes.

| Condition                  | Homes | Runs | Clean, % | It believes, % | Floor lost | 95 % interval | Median | Gave up | Lost without them | Median | Time ran out | Clean after 20 min, % | Clean after 30 min, % | Minutes |
| -------------------------- | ----: | ---: | -------: | -------------: | ---------: | ------------: | -----: | ------: | ----------------: | -----: | -----------: | --------------------: | --------------------: | ------: |
| told its place             |    60 |   60 |     91.4 |           91.5 |            |               |        |       0 |                   |        |            0 |                  86.0 |                  91.3 |      22 |
| finds its place itself     |    60 |   60 |     91.9 |           89.4 |       -0.4 |  -0.8 to -0.1 |   -0.4 |       0 |   -0.4 (60 homes) |   -0.4 |            0 |                  86.9 |                  91.7 |      22 |
| its errors, by place       |    60 |   60 |     91.8 |           89.3 |       -0.4 |  -0.7 to -0.1 |   -0.1 |       0 |   -0.4 (60 homes) |   -0.1 |            0 |                  86.5 |                  91.5 |      22 |
| its errors, own order      |    60 |   60 |     89.6 |           88.8 |        1.9 |    0.7 to 6.7 |    0.7 |       2 |    0.8 (58 homes) |    0.6 |            0 |                  82.7 |                  88.8 |      24 |
| its errors, shuffled       |    60 |   60 |     72.1 |           76.6 |       19.4 |  13.9 to 26.0 |    6.2 |      33 |    1.4 (27 homes) |    1.3 |           32 |                  45.2 |                  53.6 |      66 |
| white noise, 3 cm          |    60 |   60 |     80.7 |           86.4 |       10.8 |   7.0 to 21.8 |    4.9 |      24 |    4.4 (36 homes) |    4.0 |           19 |                  47.9 |                  58.5 |      63 |
| white noise, with a filter |    60 |   60 |     91.4 |           91.5 |        0.1 |   -0.1 to 0.3 |    0.0 |       0 |    0.1 (60 homes) |    0.0 |            0 |                  85.0 |                  90.9 |      22 |

How wrong it was, cm, means over runs. The made-up errors have the size given for x and y each, and half a degree for the heading.

| Condition                  | Absolute | Aligned | Per metre | Pass to pass | To the wall, mean | To the wall, size | Beside the lane | Standing | Bumps | Looked again |
| -------------------------- | -------: | ------: | --------: | -----------: | ----------------: | ----------------: | --------------: | -------: | ----: | -----------: |
| told its place             |      0.0 |     0.0 |       0.3 |          0.0 |              -0.3 |               1.1 |                 |          |   4.5 |          3.6 |
| finds its place itself     |      6.7 |     4.9 |       1.4 |          0.5 |              -0.3 |               1.0 |                 |          |   3.9 |          3.3 |
| its errors, by place       |      6.7 |     4.9 |       1.3 |          0.2 |              -0.2 |               1.0 |                 |          |   4.5 |          3.4 |
| its errors, own order      |      6.7 |     5.2 |       1.9 |          4.5 |              -1.0 |               2.4 |                 |          |   5.9 |          4.4 |
| its errors, shuffled       |      6.7 |     5.2 |       7.4 |          5.3 |              -5.6 |               7.1 |                 |          |   4.5 |          2.6 |
| white noise, 3 cm          |      4.2 |     4.2 |       6.1 |          4.2 |              -4.8 |               6.1 |                 |          |   5.6 |          4.9 |
| white noise, with a filter |      0.9 |     0.9 |       1.1 |          0.9 |              -0.3 |               1.2 |                 |          |   5.3 |          3.4 |

**flatbot, ProcTHOR houses.** Gave up: did not get back to the dock, or did with more than a tenth of the floor never visited. Time ran out: still busy after 90 minutes.

| Condition                  | Homes | Runs | Clean, % | It believes, % | Floor lost | 95 % interval | Median | Gave up | Lost without them | Median | Time ran out | Clean after 20 min, % | Clean after 30 min, % | Minutes |
| -------------------------- | ----: | ---: | -------: | -------------: | ---------: | ------------: | -----: | ------: | ----------------: | -----: | -----------: | --------------------: | --------------------: | ------: |
| told its place             |    60 |  120 |     97.3 |           97.3 |            |               |        |      11 |                   |        |           11 |                  68.3 |                  80.7 |      40 |
| finds its place itself     |    60 |  120 |     96.9 |           95.2 |        0.4 |    0.2 to 0.7 |    0.3 |      10 |    0.3 (55 homes) |    0.3 |           10 |                  68.5 |                  80.9 |      39 |
| its errors, by place       |    60 |  120 |     97.1 |           95.2 |        0.2 |    0.1 to 0.4 |    0.2 |      10 |    0.2 (55 homes) |    0.2 |           10 |                  68.3 |                  81.0 |      40 |
| its errors, own order      |    60 |  120 |     94.7 |           94.8 |        2.6 |    1.8 to 4.1 |    1.6 |      16 |    1.4 (53 homes) |    1.4 |           16 |                  64.8 |                  76.8 |      44 |
| its errors, blocks of 20 s |    60 |  120 |     92.1 |           92.8 |        5.3 |    3.5 to 8.9 |    2.6 |      17 |    2.4 (52 homes) |    2.3 |           16 |                  62.3 |                  75.1 |      45 |
| its errors, blocks of 5 s  |    60 |  120 |     89.1 |           90.2 |        8.2 |   5.4 to 13.9 |    3.7 |      20 |    3.2 (52 homes) |    3.2 |           12 |                  60.6 |                  72.4 |      43 |
| the same, soft seams       |    60 |  120 |     90.9 |           91.6 |        6.4 |   4.3 to 11.5 |    3.2 |      19 |    2.9 (53 homes) |    3.0 |           15 |                  60.9 |                  73.5 |      45 |
| its errors, blocks of 1 s  |    60 |  120 |     83.7 |           85.3 |       13.6 |   9.4 to 20.2 |    4.7 |      32 |    3.6 (48 homes) |    3.1 |           16 |                  54.5 |                  66.3 |      44 |
| its errors, shuffled       |    60 |  120 |     81.6 |           85.9 |       15.7 |  11.4 to 22.4 |    7.6 |      35 |    5.1 (46 homes) |    4.5 |           26 |                  49.7 |                  61.0 |      52 |
| own order, with a filter   |    60 |  120 |     95.1 |           95.1 |        2.2 |    1.6 to 3.6 |    1.4 |      13 |    1.3 (54 homes) |    1.3 |           13 |                  64.9 |                  77.1 |      44 |
| shuffled, with a filter    |    60 |  120 |     96.6 |           96.1 |        0.7 |    0.5 to 1.2 |    0.5 |      11 |    0.5 (55 homes) |    0.5 |           11 |                  67.6 |                  79.9 |      41 |
| white noise, 3 cm          |    60 |   60 |     86.4 |           91.2 |       11.1 |   9.1 to 14.3 |    7.5 |      14 |    7.2 (46 homes) |    7.1 |           14 |                  49.1 |                  62.1 |      55 |
| white noise, with a filter |    60 |   60 |     96.6 |           97.0 |        0.8 |    0.5 to 1.7 |    0.6 |       5 |    0.5 (54 homes) |    0.6 |            5 |                  66.9 |                  80.3 |      41 |

How wrong it was, cm, means over runs. The made-up errors have the size given for x and y each, and half a degree for the heading.

| Condition                  | Absolute | Aligned | Per metre | Pass to pass | To the wall, mean | To the wall, size | Beside the lane | Standing | Bumps | Looked again |
| -------------------------- | -------: | ------: | --------: | -----------: | ----------------: | ----------------: | --------------: | -------: | ----: | -----------: |
| told its place             |      0.0 |     0.0 |       0.3 |          0.0 |              -0.2 |               0.6 |             0.6 |     12 % |   0.4 |          0.2 |
| finds its place itself     |      7.1 |     5.0 |       1.4 |          0.7 |              -0.2 |               0.6 |             5.1 |     11 % |   0.4 |          0.2 |
| its errors, by place       |      7.1 |     4.9 |       1.3 |          0.3 |              -0.2 |               0.6 |             5.1 |     11 % |   0.4 |          0.2 |
| its errors, own order      |      7.1 |     5.2 |       1.7 |          4.4 |              -1.1 |               2.2 |             5.1 |     12 % |   2.1 |          0.2 |
| its errors, blocks of 20 s |      7.1 |     5.3 |       4.0 |          5.3 |              -1.7 |               3.2 |             5.0 |     13 % |   1.9 |          0.8 |
| its errors, blocks of 5 s  |      7.1 |     5.3 |       7.0 |          5.3 |              -2.5 |               4.1 |             5.0 |     14 % |   1.5 |          1.2 |
| the same, soft seams       |      6.9 |     5.1 |       6.6 |          5.1 |              -2.3 |               3.9 |             4.9 |     13 % |   3.0 |          0.8 |
| its errors, blocks of 1 s  |      7.1 |     5.3 |       7.4 |          5.3 |              -4.3 |               5.9 |             4.6 |     19 % |   1.4 |          1.9 |
| its errors, shuffled       |      7.1 |     5.3 |       7.6 |          5.4 |              -5.1 |               6.6 |             4.1 |     23 % |   1.0 |          1.5 |
| own order, with a filter   |      7.0 |     5.1 |       1.3 |          4.2 |              -1.0 |               2.1 |             5.1 |     12 % |   1.1 |          0.2 |
| shuffled, with a filter    |      4.6 |     1.2 |       1.1 |          1.2 |              -0.3 |               0.8 |             3.3 |     12 % |   0.9 |          0.2 |
| white noise, 3 cm          |      4.2 |     4.2 |       6.0 |          4.2 |              -4.3 |               5.6 |             2.1 |     20 % |   0.2 |          0.4 |
| white noise, with a filter |      1.0 |     1.0 |       1.2 |          0.9 |              -0.3 |               0.8 |             0.9 |     12 % |   1.2 |          0.1 |

**snake, ProcTHOR houses.** Gave up: did not get back to the dock, or did with more than a tenth of the floor never visited. Time ran out: still busy after 90 minutes.

| Condition                  | Homes | Runs | Clean, % | It believes, % | Floor lost | 95 % interval | Median | Gave up | Lost without them | Median | Time ran out | Clean after 20 min, % | Clean after 30 min, % | Minutes |
| -------------------------- | ----: | ---: | -------: | -------------: | ---------: | ------------: | -----: | ------: | ----------------: | -----: | -----------: | --------------------: | --------------------: | ------: |
| told its place             |    60 |   60 |     95.2 |           95.2 |            |               |        |      11 |                   |        |           10 |                  69.2 |                  80.9 |      48 |
| finds its place itself     |    60 |   60 |     96.0 |           94.0 |       -0.9 |   -5.3 to 0.3 |    0.1 |       8 |    0.1 (49 homes) |    0.1 |            8 |                  67.8 |                  79.6 |      48 |
| its errors, by place       |    60 |   60 |     96.1 |           94.0 |       -0.9 |   -5.2 to 0.2 |    0.0 |       9 |   -0.1 (48 homes) |   -0.1 |            9 |                  69.1 |                  80.7 |      48 |
| its errors, own order      |    60 |   60 |     94.7 |           94.8 |        0.5 |   -2.5 to 1.8 |    0.6 |      13 |    0.5 (46 homes) |    0.5 |           13 |                  66.9 |                  78.9 |      54 |
| its errors, shuffled       |    60 |   60 |     73.8 |           79.1 |       21.3 |  15.0 to 29.4 |    5.8 |      28 |    3.6 (31 homes) |    3.5 |           24 |                  45.9 |                  54.8 |      62 |
| white noise, 3 cm          |    60 |   60 |     84.3 |           89.8 |       10.9 |   7.9 to 14.4 |    6.7 |      24 |    6.2 (36 homes) |    6.2 |           23 |                  47.4 |                  60.0 |      67 |
| white noise, with a filter |    60 |   60 |     95.7 |           95.8 |       -0.5 |   -4.3 to 0.8 |    0.3 |      11 |    0.1 (47 homes) |    0.2 |           11 |                  67.8 |                  80.2 |      50 |

How wrong it was, cm, means over runs. The made-up errors have the size given for x and y each, and half a degree for the heading.

| Condition                  | Absolute | Aligned | Per metre | Pass to pass | To the wall, mean | To the wall, size | Beside the lane | Standing | Bumps | Looked again |
| -------------------------- | -------: | ------: | --------: | -----------: | ----------------: | ----------------: | --------------: | -------: | ----: | -----------: |
| told its place             |      0.0 |     0.0 |       0.3 |          0.0 |              -0.2 |               0.6 |                 |          |   4.8 |          0.1 |
| finds its place itself     |      8.0 |     5.1 |       1.3 |          0.7 |              -0.3 |               0.7 |                 |          |   3.8 |          0.1 |
| its errors, by place       |      8.1 |     5.1 |       1.3 |          0.3 |              -0.2 |               0.6 |                 |          |   4.2 |          0.1 |
| its errors, own order      |      8.1 |     5.6 |       1.8 |          5.0 |              -1.0 |               2.2 |                 |          |   4.2 |          0.1 |
| its errors, shuffled       |      8.0 |     5.7 |       8.1 |          5.7 |              -6.1 |               7.5 |                 |          |   3.5 |          2.7 |
| white noise, 3 cm          |      4.2 |     4.2 |       6.0 |          4.2 |              -4.7 |               5.9 |                 |          |   2.2 |          2.0 |
| white noise, with a filter |      0.9 |     0.9 |       1.2 |          0.8 |              -0.3 |               0.7 |                 |          |   4.5 |          0.2 |

**BA*, ProcTHOR houses.** Gave up: did not get back to the dock, or did with more than a tenth of the floor never visited. Time ran out: still busy after 90 minutes.

| Condition                  | Homes | Runs | Clean, % | It believes, % | Floor lost | 95 % interval | Median | Gave up | Lost without them | Median | Time ran out | Clean after 20 min, % | Clean after 30 min, % | Minutes |
| -------------------------- | ----: | ---: | -------: | -------------: | ---------: | ------------: | -----: | ------: | ----------------: | -----: | -----------: | --------------------: | --------------------: | ------: |
| told its place             |    60 |   60 |     94.5 |           94.5 |            |               |        |       1 |                   |        |            1 |                  73.8 |                  83.7 |      33 |
| finds its place itself     |    60 |   60 |     94.2 |           92.6 |        0.3 |    0.0 to 0.7 |    0.2 |       2 |    0.3 (58 homes) |    0.2 |            2 |                  74.1 |                  83.8 |      33 |
| its errors, by place       |    60 |   60 |     94.4 |           92.7 |        0.1 |   -0.1 to 0.3 |    0.1 |       0 |    0.1 (59 homes) |    0.1 |            0 |                  74.2 |                  84.0 |      32 |
| its errors, own order      |    60 |   60 |     93.7 |           93.3 |        0.8 |    0.5 to 1.2 |    0.6 |       5 |    0.6 (55 homes) |    0.3 |            5 |                  72.0 |                  82.2 |      37 |
| its errors, shuffled       |    60 |   60 |     69.9 |           72.6 |       24.6 |  17.7 to 33.2 |    4.5 |      36 |    0.7 (24 homes) |    0.6 |           36 |                  41.4 |                  50.3 |      67 |
| white noise, 3 cm          |    60 |   60 |     84.2 |           88.1 |       10.3 |   7.0 to 15.3 |    3.4 |      28 |    2.9 (32 homes) |    2.9 |           28 |                  42.1 |                  54.9 |      70 |
| white noise, with a filter |    60 |   60 |     94.4 |           94.5 |        0.1 |    0.0 to 0.2 |    0.1 |       2 |    0.1 (58 homes) |    0.1 |            2 |                  72.8 |                  83.2 |      34 |

How wrong it was, cm, means over runs. The made-up errors have the size given for x and y each, and half a degree for the heading.

| Condition                  | Absolute | Aligned | Per metre | Pass to pass | To the wall, mean | To the wall, size | Beside the lane | Standing | Bumps | Looked again |
| -------------------------- | -------: | ------: | --------: | -----------: | ----------------: | ----------------: | --------------: | -------: | ----: | -----------: |
| told its place             |      0.0 |     0.0 |       0.4 |          0.0 |              -0.2 |               0.9 |                 |          |   3.7 |          2.6 |
| finds its place itself     |      7.8 |     5.3 |       1.4 |          0.6 |              -0.2 |               0.9 |                 |          |   3.2 |          3.1 |
| its errors, by place       |      7.8 |     5.2 |       1.3 |          0.3 |              -0.2 |               0.9 |                 |          |   3.4 |          2.6 |
| its errors, own order      |      7.8 |     5.6 |       1.8 |          4.8 |              -0.9 |               2.2 |                 |          |   4.6 |          3.0 |
| its errors, shuffled       |      7.8 |     5.7 |       8.0 |          5.9 |              -5.6 |               7.3 |                 |          |   2.4 |          1.4 |
| white noise, 3 cm          |      4.2 |     4.2 |       6.0 |          4.2 |              -4.6 |               5.9 |                 |          |   2.3 |          2.3 |
| white noise, with a filter |      1.0 |     1.0 |       1.2 |          0.9 |              -0.3 |               1.0 |                 |          |   4.3 |          2.5 |

Home by home, the primary question (flatbot, generated homes). Bond with the place: 0 if the replayed error was the same again at the same place, 1 if it had nothing to do with it.

| Home     | Shuffled minus own order, points | Recorded error, cm | Reached in own order, cm | Reached shuffled, cm | Bond with the place |
| -------- | -------------------------------: | -----------------: | -----------------------: | -------------------: | ------------------: |
| gen:1001 |                              1.5 |                2.6 |                      2.6 |                  2.6 |                0.95 |
| gen:1002 |                              3.6 |                3.3 |                      3.2 |                  3.3 |                0.98 |
| gen:1003 |                             17.8 |               10.7 |                     10.0 |                 10.7 |                0.99 |
| gen:1004 |                              1.3 |                2.9 |                      2.9 |                  2.9 |                1.01 |
| gen:1005 |                             15.5 |                6.2 |                      6.3 |                  6.2 |                0.96 |
| gen:1006 |                              7.4 |                5.7 |                      6.0 |                  5.7 |                0.97 |
| gen:1007 |                             57.2 |               13.3 |                     13.2 |                 13.3 |                0.92 |
| gen:1008 |                             19.4 |                6.9 |                      7.0 |                  6.9 |                0.89 |
| gen:1009 |                             32.4 |               12.0 |                     12.2 |                 11.9 |                0.87 |
| gen:1010 |                             11.7 |                7.0 |                      7.3 |                  7.0 |                0.97 |
| gen:1011 |                              7.7 |                6.3 |                      6.7 |                  6.3 |                0.91 |
| gen:1012 |                              3.1 |                3.3 |                      3.3 |                  3.3 |                0.83 |
| gen:1013 |                              0.3 |                2.0 |                      2.0 |                  2.0 |                0.94 |
| gen:1014 |                              1.4 |                3.4 |                      3.4 |                  3.4 |                0.99 |
| gen:1015 |                              2.4 |                3.7 |                      3.8 |                  3.7 |                0.97 |
| gen:1016 |                             11.4 |                7.7 |                      7.6 |                  7.7 |                0.96 |
| gen:1017 |                             10.5 |                3.4 |                      3.5 |                  3.4 |                0.96 |
| gen:1018 |                              6.5 |                5.2 |                      5.1 |                  5.2 |                0.93 |
| gen:1019 |                              1.5 |                3.0 |                      2.7 |                  3.0 |                0.98 |
| gen:1020 |                              3.4 |                5.5 |                      5.5 |                  5.5 |                0.88 |
| gen:1021 |                             10.2 |                5.8 |                      5.7 |                  5.8 |                0.91 |
| gen:1022 |                              3.3 |                5.7 |                      5.8 |                  5.7 |                0.86 |
| gen:1023 |                             12.1 |               11.7 |                     11.3 |                 11.6 |                0.96 |
| gen:1024 |                              4.3 |                5.5 |                      5.5 |                  5.5 |                0.93 |
| gen:1025 |                              6.7 |                5.1 |                      5.3 |                  5.1 |                0.94 |
| gen:1026 |                              2.7 |                2.9 |                      3.0 |                  2.9 |                0.99 |
| gen:1027 |                              4.0 |                3.7 |                      3.8 |                  3.7 |                1.04 |
| gen:1028 |                              2.0 |                2.4 |                      2.4 |                  2.4 |                0.96 |
| gen:1029 |                              1.4 |                2.6 |                      2.6 |                  2.6 |                0.89 |
| gen:1030 |                              4.7 |                4.8 |                      4.8 |                  4.8 |                1.00 |
| gen:1031 |                             20.7 |                6.6 |                      6.8 |                  6.6 |                0.87 |
| gen:1032 |                              9.6 |                6.6 |                      6.6 |                  6.6 |                0.95 |
| gen:1033 |                              9.5 |                6.3 |                      6.1 |                  6.3 |                0.97 |
| gen:1034 |                              5.6 |                4.4 |                      4.5 |                  4.5 |                0.94 |
| gen:1035 |                              1.5 |                2.4 |                      2.5 |                  2.4 |                0.88 |
| gen:1036 |                             16.2 |                7.2 |                      7.7 |                  7.2 |                0.96 |
| gen:1037 |                              3.1 |                2.9 |                      2.8 |                  2.9 |                0.93 |
| gen:1038 |                              3.0 |                4.5 |                      4.5 |                  4.5 |                1.04 |
| gen:1039 |                             10.3 |                6.7 |                      6.5 |                  6.7 |                0.97 |
| gen:1040 |                              4.1 |                5.4 |                      5.3 |                  5.4 |                1.05 |
| gen:1041 |                              1.7 |                5.4 |                      5.4 |                  5.4 |                0.96 |
| gen:1042 |                              7.1 |                4.0 |                      3.9 |                  4.0 |                0.91 |
| gen:1043 |                              6.1 |                6.3 |                      6.5 |                  6.3 |                0.93 |
| gen:1044 |                              1.9 |                4.6 |                      4.6 |                  4.6 |                0.98 |
| gen:1045 |                              4.7 |                5.3 |                      5.3 |                  5.3 |                0.98 |
| gen:1046 |                             15.4 |               12.6 |                     13.1 |                 12.6 |                0.95 |
| gen:1047 |                              6.8 |                4.3 |                      4.3 |                  4.3 |                0.90 |
| gen:1048 |                              4.7 |                3.7 |                      3.8 |                  3.7 |                0.93 |
| gen:1049 |                             10.8 |                6.1 |                      6.0 |                  6.1 |                0.93 |
| gen:1050 |                              8.4 |                8.5 |                      8.2 |                  8.5 |                0.94 |
| gen:1051 |                              8.3 |                6.2 |                      6.1 |                  6.2 |                0.86 |
| gen:1052 |                              4.8 |                4.5 |                      4.6 |                  4.5 |                1.00 |
| gen:1053 |                              1.2 |                4.2 |                      4.3 |                  4.2 |                1.01 |
| gen:1054 |                             14.3 |                5.9 |                      5.8 |                  5.9 |                0.92 |
| gen:1055 |                              2.6 |                4.4 |                      4.3 |                  4.4 |                0.73 |
| gen:1056 |                              5.7 |                5.1 |                      5.4 |                  5.1 |                0.81 |
| gen:1057 |                              4.8 |                4.1 |                      4.1 |                  4.1 |                0.92 |
| gen:1058 |                              8.7 |                5.6 |                      5.7 |                  5.6 |                0.99 |
| gen:1059 |                              6.1 |                4.9 |                      4.8 |                  4.9 |                0.92 |
| gen:1060 |                             11.0 |                5.9 |                      6.2 |                  5.9 |                0.91 |
| gen:1061 |                              3.6 |                3.5 |                      3.3 |                  3.5 |                1.01 |
| gen:1062 |                             14.1 |                6.8 |                      6.7 |                  6.8 |                0.89 |
| gen:1063 |                              7.2 |                5.4 |                      5.6 |                  5.4 |                0.94 |
| gen:1064 |                              7.3 |                6.4 |                      6.5 |                  6.4 |                0.81 |
| gen:1065 |                              3.7 |                5.3 |                      5.3 |                  5.3 |                0.85 |
| gen:1066 |                              0.4 |                1.7 |                      1.7 |                  1.7 |                1.07 |
| gen:1067 |                              0.0 |                1.5 |                      1.5 |                  1.5 |                1.04 |
| gen:1068 |                              2.1 |                4.6 |                      4.6 |                  4.6 |                0.90 |
| gen:1069 |                              7.1 |                5.1 |                      4.7 |                  5.1 |                0.94 |
| gen:1070 |                              5.2 |                5.0 |                      5.2 |                  5.0 |                0.92 |
| gen:1071 |                              9.3 |                5.8 |                      5.8 |                  5.8 |                0.87 |
| gen:1072 |                              0.8 |                2.2 |                      2.2 |                  2.2 |                0.98 |
| gen:1073 |                              7.1 |                7.0 |                      6.8 |                  7.0 |                0.94 |
| gen:1074 |                              9.7 |                5.0 |                      5.0 |                  5.0 |                0.92 |
| gen:1075 |                              4.2 |                3.9 |                      3.9 |                  3.9 |                0.92 |
| gen:1076 |                              3.0 |                3.7 |                      3.7 |                  3.7 |                0.91 |
| gen:1077 |                             26.9 |                5.4 |                      5.6 |                  5.4 |                0.89 |
| gen:1078 |                             14.2 |               10.1 |                     10.4 |                 10.1 |                0.95 |
| gen:1079 |                             10.1 |                6.9 |                      6.7 |                  6.9 |                0.96 |
| gen:1080 |                             35.7 |               10.0 |                     10.4 |                 10.0 |                0.92 |
| gen:1081 |                              0.6 |                1.4 |                      1.4 |                  1.4 |                0.98 |
| gen:1082 |                              2.3 |                3.9 |                      3.8 |                  3.9 |                0.92 |
| gen:1083 |                              7.6 |                6.3 |                      6.3 |                  6.3 |                1.00 |
| gen:1084 |                              4.8 |                6.2 |                      6.2 |                  6.1 |                1.02 |
| gen:1085 |                             12.9 |                6.6 |                      6.3 |                  6.6 |                0.88 |
| gen:1086 |                             11.2 |                6.7 |                      6.6 |                  6.7 |                0.98 |
| gen:1087 |                              8.8 |                5.8 |                      6.2 |                  5.8 |                0.89 |
| gen:1088 |                              0.9 |                4.5 |                      4.5 |                  4.5 |                1.01 |
| gen:1089 |                              4.8 |                5.1 |                      5.4 |                  5.1 |                0.99 |
| gen:1090 |                              3.5 |                3.9 |                      3.9 |                  3.9 |                1.00 |
| gen:1091 |                              8.1 |                6.3 |                      6.3 |                  6.3 |                1.00 |
| gen:1092 |                             16.3 |                7.6 |                      7.6 |                  7.6 |                0.96 |
| gen:1093 |                             17.8 |                3.2 |                      3.1 |                  3.2 |                0.95 |
| gen:1094 |                              5.4 |                3.3 |                      3.3 |                  3.3 |                0.95 |
| gen:1095 |                              7.8 |                5.9 |                      5.5 |                  5.9 |                0.92 |
| gen:1096 |                              6.5 |                4.9 |                      5.2 |                  4.9 |                0.95 |
| gen:1097 |                              8.9 |                6.6 |                      6.8 |                  6.6 |                0.95 |
| gen:1098 |                              0.8 |                1.8 |                      1.9 |                  1.8 |                0.89 |
| gen:1099 |                              0.8 |                1.9 |                      1.9 |                  1.9 |                0.85 |
| gen:1100 |                              9.4 |                7.5 |                      7.5 |                  7.5 |                0.92 |
| gen:1101 |                              2.9 |                3.4 |                      3.5 |                  3.4 |                1.01 |
| gen:1102 |                             15.0 |               11.9 |                     12.1 |                 11.9 |                0.95 |
| gen:1103 |                             20.8 |                5.3 |                      5.4 |                  5.3 |                0.98 |
| gen:1104 |                              1.6 |                3.5 |                      3.4 |                  3.5 |                0.94 |
| gen:1105 |                              2.7 |                5.1 |                      5.3 |                  5.1 |                1.01 |
| gen:1106 |                              1.8 |                2.6 |                      2.5 |                  2.6 |                1.00 |
| gen:1107 |                              7.6 |                7.2 |                      7.3 |                  7.2 |                0.99 |
| gen:1108 |                              1.7 |                2.8 |                      2.8 |                  2.8 |                1.02 |
| gen:1109 |                              2.9 |                4.0 |                      3.9 |                  4.0 |                1.01 |
| gen:1110 |                             29.4 |                7.1 |                      7.2 |                  7.1 |                0.83 |
| gen:1111 |                             13.7 |                8.1 |                      7.9 |                  8.1 |                0.97 |
| gen:1112 |                              0.6 |                1.9 |                      2.0 |                  1.9 |                0.98 |
| gen:1113 |                             31.2 |               10.5 |                     10.3 |                 10.5 |                0.96 |
| gen:1114 |                              3.8 |                3.0 |                      2.9 |                  3.0 |                0.89 |
| gen:1115 |                              3.8 |                3.5 |                      3.7 |                  3.5 |                0.95 |
| gen:1116 |                              0.5 |                3.0 |                      3.0 |                  3.0 |                0.97 |
| gen:1117 |                             46.9 |               10.2 |                     10.0 |                 10.3 |                0.97 |
| gen:1118 |                              5.5 |                3.9 |                      4.1 |                  4.0 |                0.94 |
| gen:1119 |                              4.0 |                5.4 |                      5.6 |                  5.5 |                0.92 |
| gen:1120 |                              9.0 |                6.7 |                      6.7 |                  6.7 |                0.98 |

## E5. The noise protocol of the papers

Not a test of CARE, C* or TRACE: these are our planners in 4 homes, with the noise as those papers describe it: Gaussian, on the position (levels below, for x and y each), on the heading (half a degree) and on a laser of constant noise, without a filter. The papers do not say how often they draw; we draw at every look, five times a second. Their robots clean lanes of 1 m and more in halls, ours one of 30 cm in a flat, so the last block has their levels scaled by the width of the lane. That is an argument, not a simulation of their halls. Everything is simulated.

Medians over all runs of a level, clean floor in %, counted in five ways. A wide square counts if its middle is floor the robot can reach. "Touched": the brush has been anywhere on it. "Middle clean": its middle is clean, which is no more than a coarse sample of the squares of 1 cm.

**flatbot**

| Protocol                 | Noise, cm | Laser, cm | Runs | squares of 1 cm | as wide as the brush, touched | squares of 1 m, touched | as wide as the brush, middle clean | squares of 1 m, middle clean | Time ran out | Minutes |
| ------------------------ | --------: | --------: | ---: | --------------: | ----------------------------: | ----------------------: | ---------------------------------: | ---------------------------: | -----------: | ------: |
| as C* and TRACE write it |         0 |      1.50 |   40 |            98.0 |                         100.0 |                   100.0 |                               98.7 |                         97.7 |            0 |      24 |
| as C* and TRACE write it |         2 |      1.50 |   40 |            95.6 |                         100.0 |                   100.0 |                               96.1 |                         95.5 |            0 |      34 |
| as C* and TRACE write it |         4 |      1.50 |   40 |            83.3 |                          98.6 |                   100.0 |                               85.3 |                         85.9 |            2 |      54 |
| as C* and TRACE write it |         6 |      1.50 |   40 |            68.2 |                          92.8 |                    98.0 |                               67.2 |                         71.4 |            9 |      52 |
| as C* and TRACE write it |         8 |      1.50 |   40 |            45.6 |                          59.3 |                    69.6 |                               44.8 |                         42.5 |            9 |      51 |
| as C* and TRACE write it |        10 |      1.50 |   40 |            25.9 |                          40.2 |                    52.2 |                               25.5 |                         25.2 |            2 |      28 |
| as C* and TRACE write it |        12 |      1.50 |   40 |            16.9 |                          27.9 |                    35.4 |                               17.0 |                         15.2 |            0 |      15 |
| as CARE writes it        |         5 |      1.60 |   20 |            76.7 |                          96.4 |                   100.0 |                               78.7 |                         76.2 |            5 |      51 |
| as CARE writes it        |        10 |      1.60 |   20 |            24.7 |                          35.6 |                    43.7 |                               25.7 |                         22.7 |            0 |      27 |
| as CARE writes it        |        15 |      1.60 |   20 |             5.2 |                           9.0 |                    10.5 |                                5.3 |                          3.9 |            0 |       7 |
| scaled to our brush      |         0 |      0.45 |   40 |            98.4 |                         100.0 |                   100.0 |                               98.9 |                         98.2 |            0 |      23 |
| scaled to our brush      |       0.6 |      0.45 |   40 |            97.4 |                         100.0 |                   100.0 |                               97.6 |                         95.9 |            0 |      26 |
| scaled to our brush      |       1.2 |      0.45 |   40 |            96.0 |                         100.0 |                   100.0 |                               96.3 |                         95.2 |            0 |      31 |
| scaled to our brush      |       1.8 |      0.45 |   40 |            94.2 |                         100.0 |                   100.0 |                               95.0 |                         93.9 |            0 |      34 |
| scaled to our brush      |       2.4 |      0.45 |   40 |            92.1 |                          99.8 |                   100.0 |                               92.5 |                         91.9 |            0 |      38 |
| scaled to our brush      |         3 |      0.45 |   40 |            90.3 |                          99.8 |                   100.0 |                               90.9 |                         90.9 |            0 |      41 |
| scaled to our brush      |       3.6 |      0.45 |   40 |            88.1 |                          99.8 |                   100.0 |                               89.4 |                         90.5 |            0 |      46 |

![](figures/e5-flatbot.svg)

**snake**

| Protocol                 | Noise, cm | Laser, cm | Runs | squares of 1 cm | as wide as the brush, touched | squares of 1 m, touched | as wide as the brush, middle clean | squares of 1 m, middle clean | Time ran out | Minutes |
| ------------------------ | --------: | --------: | ---: | --------------: | ----------------------------: | ----------------------: | ---------------------------------: | ---------------------------: | -----------: | ------: |
| as C* and TRACE write it |         0 |      1.50 |   40 |            96.7 |                         100.0 |                   100.0 |                               97.3 |                         95.2 |            0 |      41 |
| as C* and TRACE write it |         2 |      1.50 |   40 |            94.0 |                         100.0 |                   100.0 |                               94.5 |                         95.1 |            0 |      58 |
| as C* and TRACE write it |         4 |      1.50 |   40 |            84.8 |                          99.1 |                   100.0 |                               85.3 |                         85.7 |           11 |      57 |
| as C* and TRACE write it |         6 |      1.50 |   40 |            64.5 |                          86.1 |                    91.9 |                               65.7 |                         56.6 |           23 |      58 |
| as C* and TRACE write it |         8 |      1.50 |   40 |            38.0 |                          56.2 |                    62.1 |                               38.1 |                         37.7 |           17 |      55 |
| as C* and TRACE write it |        10 |      1.50 |   40 |            28.6 |                          43.9 |                    55.1 |                               28.8 |                         24.2 |           15 |      55 |
| as C* and TRACE write it |        12 |      1.50 |   40 |            22.2 |                          34.6 |                    47.6 |                               22.6 |                         20.2 |           20 |      61 |
| as CARE writes it        |         5 |      1.60 |   20 |            78.4 |                          97.6 |                   100.0 |                               77.9 |                         79.9 |            7 |      66 |
| as CARE writes it        |        10 |      1.60 |   20 |            30.5 |                          44.8 |                    56.6 |                               30.9 |                         25.3 |           11 |      60 |
| as CARE writes it        |        15 |      1.60 |   20 |             9.8 |                          13.9 |                    19.5 |                                9.6 |                          9.1 |            9 |      54 |
| scaled to our brush      |         0 |      0.45 |   40 |            97.3 |                         100.0 |                   100.0 |                               97.7 |                         95.8 |            0 |      38 |
| scaled to our brush      |       0.6 |      0.45 |   40 |            96.8 |                         100.0 |                   100.0 |                               97.4 |                         95.2 |            0 |      41 |
| scaled to our brush      |       1.2 |      0.45 |   40 |            95.7 |                         100.0 |                   100.0 |                               96.0 |                         95.2 |            0 |      45 |
| scaled to our brush      |       1.8 |      0.45 |   40 |            94.4 |                         100.0 |                   100.0 |                               95.3 |                         94.4 |            0 |      53 |
| scaled to our brush      |       2.4 |      0.45 |   40 |            93.0 |                         100.0 |                   100.0 |                               93.6 |                         95.2 |            0 |      56 |
| scaled to our brush      |         3 |      0.45 |   40 |            91.1 |                         100.0 |                   100.0 |                               91.6 |                         90.9 |            7 |      54 |
| scaled to our brush      |       3.6 |      0.45 |   40 |            89.1 |                         100.0 |                   100.0 |                               90.1 |                         90.5 |           10 |      62 |

![](figures/e5-snake.svg)

**BA***

| Protocol                 | Noise, cm | Laser, cm | Runs | squares of 1 cm | as wide as the brush, touched | squares of 1 m, touched | as wide as the brush, middle clean | squares of 1 m, middle clean | Time ran out | Minutes |
| ------------------------ | --------: | --------: | ---: | --------------: | ----------------------------: | ----------------------: | ---------------------------------: | ---------------------------: | -----------: | ------: |
| as C* and TRACE write it |         0 |      1.50 |   40 |            92.3 |                         100.0 |                   100.0 |                               92.7 |                         93.9 |            0 |      26 |
| as C* and TRACE write it |         2 |      1.50 |   40 |            92.2 |                         100.0 |                   100.0 |                               92.3 |                         91.9 |            1 |      49 |
| as C* and TRACE write it |         4 |      1.50 |   40 |            79.8 |                          93.4 |                    99.5 |                               81.3 |                         84.4 |           22 |      69 |
| as C* and TRACE write it |         6 |      1.50 |   40 |            53.0 |                          64.9 |                    70.2 |                               54.2 |                         51.1 |           30 |      68 |
| as C* and TRACE write it |         8 |      1.50 |   40 |            35.7 |                          45.0 |                    49.6 |                               35.6 |                         33.3 |           28 |      68 |
| as C* and TRACE write it |        10 |      1.50 |   40 |            24.9 |                          33.0 |                    36.9 |                               25.1 |                         24.2 |           28 |      65 |
| as C* and TRACE write it |        12 |      1.50 |   40 |            11.6 |                          15.9 |                    22.2 |                               11.8 |                          9.5 |           23 |      57 |
| as CARE writes it        |         5 |      1.60 |   20 |            64.4 |                          77.0 |                    81.3 |                               65.5 |                         61.6 |           14 |      64 |
| as CARE writes it        |        10 |      1.60 |   20 |            24.6 |                          32.2 |                    35.4 |                               25.2 |                         23.5 |           14 |      68 |
| as CARE writes it        |        15 |      1.60 |   20 |             6.1 |                           9.1 |                    12.3 |                                6.5 |                          6.4 |           10 |      53 |
| scaled to our brush      |         0 |      0.45 |   40 |            93.0 |                         100.0 |                   100.0 |                               93.5 |                         94.6 |            0 |      21 |
| scaled to our brush      |       0.6 |      0.45 |   40 |            93.0 |                         100.0 |                   100.0 |                               93.3 |                         93.9 |            0 |      25 |
| scaled to our brush      |       1.2 |      0.45 |   40 |            92.8 |                         100.0 |                   100.0 |                               92.8 |                         93.3 |            0 |      30 |
| scaled to our brush      |       1.8 |      0.45 |   40 |            92.2 |                         100.0 |                   100.0 |                               92.5 |                         91.9 |            0 |      41 |
| scaled to our brush      |       2.4 |      0.45 |   40 |            91.6 |                         100.0 |                   100.0 |                               92.0 |                         91.9 |            5 |      58 |
| scaled to our brush      |         3 |      0.45 |   40 |            89.7 |                          99.8 |                   100.0 |                               90.8 |                         90.5 |           16 |      66 |
| scaled to our brush      |       3.6 |      0.45 |   40 |            87.4 |                          99.1 |                   100.0 |                               87.9 |                         88.4 |           22 |      75 |

![](figures/e5-ba.svg)

## E3. The smallest shift

The bound says: for a way of width w to let a robot of width D through, the two longest shifts have to add up to D - w, however many things are moved; a single one has to be that long itself. A shift is as long as the way of the point that goes furthest. Tried on random rooms with one to five things moved at once, half of the time with the two sides of the narrowest gap pushed apart. In every case the program checks that the robot had room at both ends of its way before and has it after.

| Things       | Rooms | A wider robot got through | Under the bound | Most of the two shifts turned into width, % |
| ------------ | ----: | ------------------------: | --------------: | ------------------------------------------: |
| only slide   | 10000 |                      5909 |               0 |                                       100.0 |
| turn as well | 10000 |                      5347 |               0 |                                       100.0 |

In houses, single shifts that did not know the bound opened 4518 ways, 0 of them with less than it allows.

762 houses of ProcTHOR-10K, chairs and tables on legs. Left out: it has a single room (238). A pocket is at least 0.25 square metres of floor behind a gap that is too narrow. Shares of the pockets in %, unless it says otherwise.

| Robot | Homes | with a pocket, % | Floor lost, % | Pockets | Opened by one shift | Walls in the way | Only the dock in the way | Opened by taking a thing away |
| ----- | ----: | ---------------: | ------------: | ------: | ------------------: | ---------------: | -----------------------: | ----------------------------: |
| 35 cm |   762 |               27 |          0.33 |     337 |                  90 |                1 |                        0 |                            98 |
| 50 cm |   762 |               68 |          1.51 |    1057 |                  69 |                3 |                        0 |                            93 |
| 60 cm |   762 |               71 |          2.70 |    1118 |                  69 |                3 |                        0 |                            95 |
| 76 cm |   762 |               86 |          7.87 |    1966 |                  50 |                3 |                        0 |                            90 |

How far the shortest single shift found is from the least that can be enough (H5, a description and not a test):

| Robot | Shifts | Median, cm |  middle half | Over the least, median cm | 95 % interval | At most 3 cm over it, % of all pockets | 95 % interval | % of those opened | The robot gets through on squares of 2 cm, % |
| ----- | -----: | ---------: | -----------: | ------------------------: | ------------: | -------------------------------------: | ------------: | ----------------: | -------------------------------------------: |
| 35 cm |    302 |       17.5 | 12.1 to 21.0 |                      13.0 |  12.1 to 13.3 |                                     19 |      15 to 24 |                22 |                                           88 |
| 50 cm |    725 |       24.0 | 10.8 to 35.0 |                       8.3 |   6.5 to 12.1 |                                     24 |      22 to 27 |                35 |                                           57 |
| 60 cm |    775 |       20.8 | 11.0 to 35.0 |                       2.3 |    1.7 to 3.3 |                                     37 |      34 to 40 |                53 |                                           64 |
| 76 cm |    980 |       21.0 |  9.0 to 36.0 |                       2.5 |    1.9 to 3.3 |                                     26 |      23 to 28 |                52 |                                           67 |

Pushing a thing that helps around at random, 100 times for each pocket and by the same rules as the advice: at 35 cm it found a way for 99 % of the pockets that the advice opens, in the median 1.2 cm longer; at 50 cm it found a way for 99 % of the pockets that the advice opens, in the median 1.4 cm longer; at 60 cm it found a way for 99 % of the pockets that the advice opens, in the median 1.2 cm longer; at 76 cm it found a way for 97 % of the pockets that the advice opens, in the median 0.5 cm longer.

The same houses on squares of 2 cm instead of exact shapes: at 35 cm 307 pockets instead of 337, 250.5 square metres instead of 232.1; at 50 cm 1038 pockets instead of 1057, 873.1 square metres instead of 859.0; at 60 cm 1063 pockets instead of 1118, 1702.4 square metres instead of 1626.5; at 76 cm 1912 pockets instead of 1966, 6373.9 square metres instead of 6027.5.

762 houses of ProcTHOR-10K, chairs and tables as solid boxes. Left out: it has a single room (238). A pocket is at least 0.25 square metres of floor behind a gap that is too narrow. Shares of the pockets in %, unless it says otherwise.

| Robot | Homes | with a pocket, % | Floor lost, % | Pockets | Opened by one shift | Walls in the way | Only the dock in the way | Opened by taking a thing away |
| ----- | ----: | ---------------: | ------------: | ------: | ------------------: | ---------------: | -----------------------: | ----------------------------: |
| 35 cm |   762 |               11 |          0.26 |      88 |                  66 |                6 |                        0 |                            94 |
| 50 cm |   762 |               19 |          0.85 |     181 |                  64 |                7 |                        0 |                            92 |
| 60 cm |   762 |               32 |          2.53 |     357 |                  60 |                8 |                        0 |                            90 |
| 76 cm |   762 |               45 |          8.00 |     707 |                  62 |                7 |                        0 |                            90 |

How far the shortest single shift found is from the least that can be enough (H5, a description and not a test):

| Robot | Shifts | Median, cm | middle half | Over the least, median cm | 95 % interval | At most 3 cm over it, % of all pockets | 95 % interval | % of those opened | The robot gets through on squares of 2 cm, % |
| ----- | -----: | ---------: | ----------: | ------------------------: | ------------: | -------------------------------------: | ------------: | ----------------: | -------------------------------------------: |
| 35 cm |     58 |       13.0 | 5.0 to 24.8 |                       1.1 |    0.7 to 1.7 |                                     49 |      39 to 59 |                74 |                                           78 |
| 50 cm |    116 |       14.0 | 6.0 to 34.3 |                       1.7 |    1.0 to 2.6 |                                     40 |      33 to 48 |                63 |                                           74 |
| 60 cm |    215 |       12.0 | 4.5 to 23.0 |                       1.6 |    1.0 to 3.0 |                                     35 |      29 to 42 |                59 |                                           73 |
| 76 cm |    435 |       12.0 | 5.0 to 23.0 |                       1.1 |    0.9 to 1.5 |                                     44 |      38 to 49 |                71 |                                           71 |

Pushing a thing that helps around at random, 100 times for each pocket and by the same rules as the advice: at 35 cm it found a way for 97 % of the pockets that the advice opens, in the median 1.2 cm longer; at 50 cm it found a way for 88 % of the pockets that the advice opens, in the median 0.7 cm longer; at 60 cm it found a way for 89 % of the pockets that the advice opens, in the median 0.7 cm longer; at 76 cm it found a way for 91 % of the pockets that the advice opens, in the median 0.4 cm longer.

The same houses on squares of 2 cm instead of exact shapes: at 35 cm 87 pockets instead of 88, 108.3 square metres instead of 109.0; at 50 cm 198 pockets instead of 181, 439.0 square metres instead of 338.8; at 60 cm 356 pockets instead of 357, 1474.0 square metres instead of 1378.6; at 76 cm 738 pockets instead of 707, 6127.9 square metres instead of 5895.6.

H5 used to be a test: at 50 and at 76 cm half of the pockets were to open with a shift at most 3 cm longer than the least. It was made a description after 22 % (10 to 33) had been seen at 50 cm in houses for development.

Sokienah et al. (2026) moved one thing in each of 47 ProcTHOR test houses until a disc of 76 cm got into every kind of room, on squares of 2 cm. The same houses, disc and rules for where a thing may stand, measured between the shapes: 1 of them is open without any shift, and in 4 the disc has no place to start from, so that the bound says nothing. The other 42, in cm:

| One shift                                        | Houses | Median | 95 % interval | At most 3 cm over the least, % |
| ------------------------------------------------ | -----: | -----: | ------------: | -----------------------------: |
| the least that can be enough                     |     42 |    8.0 |   5.7 to 11.5 |                                |
| the shortest single shift found here             |     38 |   28.0 |  22.0 to 55.0 |                             31 |
| the shortest of 100 random ones, none over 60 cm |     28 |   29.6 |  22.3 to 55.0 |                             24 |
| published: a place that works                    |     42 |   37.0 |  28.5 to 60.0 |                              2 |

Theirs is a feasibility search, in their words limited to selected objects, grid positions and orientations (sections 2.6 and 4.3): it takes the things nearest to a door first and stops at the first place that works on a grid of 10 cm. It never aimed at the shortest shift, so the distance to it is not a fault. Their length is the way of the middle of the thing; whether it was turned by 90 degrees as well is not recorded. Here things only slide, by whole centimetres and never further than the longest of theirs, so a house that theirs opened with a turn may have no answer. A median counts a house without an answer as endless.

![](figures/e3-shifts.svg)

![](figures/e3-example.svg)

## E4. The second simulator

flatbot's own brain in 12 homes, once with the body and the laser of this repository and once with those of MuJoCo 4.2.0. Same errors, same luck. Clean floor in % on squares of 1 cm.

| How it knows its place | Here, mean | in MuJoCo | Here, median | in MuJoCo |
| ---------------------- | ---------: | --------: | -----------: | --------: |
| told its place         |       96.8 |      97.0 |         96.9 |      97.5 |
| white noise, 3 cm      |       86.5 |      87.3 |         87.7 |      88.1 |
| finds its place itself |       96.9 |      98.1 |         97.2 |      98.0 |

MuJoCo less here, in points of clean floor. The last columns leave out every home in which the robot gave up in one of the two: did not get back to the dock, or did with more than a tenth of the floor never visited.

| How it knows its place | Homes | Mean | 90 % interval | Median | Homes without giving up | Mean | 90 % interval | Median |
| ---------------------- | ----: | ---: | ------------: | -----: | ----------------------: | ---: | ------------: | -----: |
| told its place         |    12 |  0.2 |   -2.3 to 0.9 |    0.7 |                      12 |  0.2 |   -2.3 to 0.9 |    0.7 |
| white noise, 3 cm      |    12 |  0.8 |    0.3 to 1.2 |    0.8 |                      12 |  0.8 |    0.3 to 1.2 |    0.8 |
| finds its place itself |    12 |  1.1 |    0.9 to 1.7 |    0.9 |                      12 |  1.1 |    0.9 to 1.7 |    0.9 |

How wrong the robots were about their place, in cm, and how the runs ended:

| How it knows its place | Where     | Absolute | Aligned | Per metre | Pass to pass | Minutes | Bumps | Gave up | of these at the time limit |
| ---------------------- | --------- | -------: | ------: | --------: | -----------: | ------: | ----: | ------: | -------------------------: |
| told its place         | here      |      0.0 |     0.0 |       0.3 |          0.0 |      28 |   0.0 | 0 of 12 |                          0 |
| told its place         | in MuJoCo |      0.1 |     0.1 |       0.4 |          0.0 |      28 |   0.1 | 0 of 12 |                          0 |
| white noise, 3 cm      | here      |      4.2 |     4.2 |       6.1 |          4.2 |      47 |   0.3 | 0 of 12 |                          0 |
| white noise, 3 cm      | in MuJoCo |      4.2 |     4.2 |       6.0 |          4.2 |      45 |   0.0 | 0 of 12 |                          0 |
| finds its place itself | here      |      7.6 |     5.7 |       1.7 |          0.4 |      26 |   0.9 | 0 of 12 |                          0 |
| finds its place itself | in MuJoCo |      8.4 |     6.3 |       1.8 |          0.7 |      29 |   0.1 | 0 of 12 |                          0 |

H7 alone does not hold: a 90 % interval reaches beyond 2 points, or two conditions that lie more than 1 point apart come the other way round. By the protocol the differences above are the error of our simulator, and wherever it is used they have to be said with its results.

How single looks and single moves compare is measured by tools/drive.mjs (scans, moves).

![](figures/e4-bodies.svg)

![](figures/e4-apart.svg)

## E1. What an offset costs, by arithmetic

Floor that a perfect run cleans and the same way leaves out when it is off, %. Means of 60 homes. The error has exactly the size given, for x and y each.

| Error               | flatbot, 3 cm, true map | flatbot, 3 cm, own map | flatbot, 5 cm, true map | flatbot, 5 cm, own map | snake, 3 cm, true map | snake, 3 cm, own map | snake, 5 cm, true map | snake, 5 cm, own map |
| ------------------- | ----------------------: | ---------------------: | ----------------------: | ---------------------: | --------------------: | -------------------: | --------------------: | -------------------: |
| new at every look   |                     0.8 |                    0.9 |                     1.2 |                    1.3 |                   0.5 |                  0.5 |                   0.6 |                  0.7 |
| slow, 1 s           |                     2.1 |                    2.4 |                     3.1 |                    3.5 |                   1.3 |                  1.6 |                   1.8 |                  2.2 |
| slow, 10 s          |                     2.5 |                    3.2 |                     3.8 |                    5.1 |                   1.6 |                  2.4 |                   2.3 |                  3.3 |
| slow, 60 s          |                     2.7 |                    3.4 |                     4.1 |                    5.5 |                   1.9 |                  2.6 |                   2.8 |                  3.8 |
| slow, 300 s         |                     2.7 |                    3.3 |                     4.3 |                    5.2 |                   2.1 |                  2.6 |                   3.3 |                  3.9 |
| random walk         |                     2.8 |                    2.7 |                     4.4 |                    4.3 |                   2.3 |                  2.1 |                   3.5 |                  3.2 |
| of the place, 0.5 m |                     2.8 |                    0.0 |                     4.6 |                    0.0 |                   2.6 |                  0.0 |                   4.0 |                  0.0 |
| of the place, 2 m   |                     2.7 |                    0.0 |                     4.3 |                    0.0 |                   2.6 |                  0.0 |                   4.3 |                  0.0 |
| of the place, 5 m   |                     2.9 |                    0.0 |                     4.6 |                    0.0 |                   2.7 |                  0.0 |                   4.5 |                  0.0 |

Does the loss rank like the error? Spearman within a home over all errors above, mean over homes and 95 % interval.

| Robot   | Map                    | Floor missed  | like the absolute error | like the error from pass to pass |
| ------- | ---------------------- | ------------- | ----------------------: | -------------------------------: |
| flatbot | steers by the true map | all of it     |     0.65 (0.63 to 0.67) |           -0.13 (-0.16 to -0.10) |
| flatbot | steers by the true map | between lanes |     0.35 (0.32 to 0.38) |              0.42 (0.38 to 0.46) |
| flatbot | steers by its own map  | all of it     |     0.23 (0.21 to 0.24) |              0.74 (0.73 to 0.75) |
| flatbot | steers by its own map  | between lanes |     0.16 (0.14 to 0.18) |              0.79 (0.77 to 0.80) |
| snake   | steers by the true map | all of it     |     0.45 (0.43 to 0.48) |           -0.48 (-0.50 to -0.45) |
| snake   | steers by the true map | between lanes |     0.36 (0.31 to 0.40) |              0.13 (0.06 to 0.18) |
| snake   | steers by its own map  | all of it     |     0.19 (0.17 to 0.20) |              0.71 (0.70 to 0.73) |
| snake   | steers by its own map  | between lanes |     0.16 (0.14 to 0.18) |              0.77 (0.75 to 0.78) |

The same with a brush that is wider than the robot thinks, so that lanes overlap more, %. Errors of 3 cm, true map.

| Error             | flatbot, +0 cm | flatbot, +2 cm | flatbot, +5 cm | snake, +0 cm | snake, +2 cm | snake, +5 cm |
| ----------------- | -------------: | -------------: | -------------: | -----------: | -----------: | -----------: |
| new at every look |            0.8 |            0.6 |            0.5 |          0.5 |          0.4 |          0.4 |
| slow, 10 s        |            2.5 |            2.1 |            1.7 |          1.6 |          1.5 |          1.3 |
| of the place, 2 m |            2.7 |            2.4 |            2.2 |          2.6 |          2.5 |          2.4 |

![](figures/e1-loss.svg)

![](figures/e1-edges.svg)

Code 73ed3846d103d821, this report by code 2b66836180d84157, Node v22.24.0. Made by `node study/run.mjs --full`. The protocol is in `study/protocol.json`.
