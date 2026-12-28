# Where does the floor go that a robot vacuum misses?

Results of the study in `study/`, full version. Everything here is simulated; no real robot has driven for it.

**Added.** Not part of the sealed plan. What it asks, and what we write for either answer, was fixed in `study/added.json` before any result of the main run was opened. It decides none of the hypotheses below.

## The question, and what became of it

|     | Hypothesis                                                                                                                                                                                                                           | Verdict | Found |            Interval | Homes | Chance, corrected |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------- | ----: | ------------------: | ----: | ----------------: |
| H8  | For a robot that takes the told position as it comes and whose map does not know how wrong it is, the errors of its own scan matcher cost more floor when their order is shuffled than in their own order, both put in from outside. | holds   |  7.80 | 6.55 to 9.79 (95 %) |   120 |                   |

The other hypotheses. The secondary ones are corrected for being several (Holm).

|     | Hypothesis                                                                                                        | Verdict                | Found |             Interval | Homes | Chance, corrected |
| --- | ----------------------------------------------------------------------------------------------------------------- | ---------------------- | ----: | -------------------: | ----: | ----------------: |
| H8h | The same in ProcTHOR houses.                                                                                      | holds                  | 13.18 | 9.52 to 18.68 (95 %) |    60 |            0.0014 |
| H1  | White noise of 3 cm for x and y costs at least 5 points more floor than finding one's place by laser.             | not tested in this run |       |                      |       |                   |
| H3  | A constant offset of 4.2 cm costs more floor when the map is true than when the map shares it.                    | not tested in this run |       |                      |       |                   |
| H4  | Finding its place by laser costs a robot less than 1 point.                                                       | does not hold          | -0.24 | -1.30 to 0.02 (90 %) |   120 |            1.0000 |
| H9  | A plain filter with the wheels removes at least half of what white noise of 3 cm costs, for each of three brains. | not tested in this run |       |                      |       |                   |
| H10 | Behind a filter, too, the order of the errors makes a difference, in one direction or the other.                  | holds                  |  1.20 |  1.05 to 1.36 (95 %) |   120 |            0.0014 |
| H7  | In MuJoCo clean floor differs by less than 2 points, and no two conditions clearly change places.                 | not tested in this run |       |                      |       |                   |

|     | Hypothesis                                                                                                               | Verdict                | Found | Interval | Homes | Chance, corrected |
| --- | ------------------------------------------------------------------------------------------------------------------------ | ---------------------- | ----: | -------: | ----: | ----------------: |
| H6  | No set of shifts opens a way unless the two largest add up to at least the width of the robot less the width of the way. | not tested in this run |       |          |       |                   |

- H8: Median 5.7, above 0 in 119 of 120 homes. Without the runs that gave up: 4.9 (4.3 to 5.7), median 4.0, 116 homes. The whole interval is above 1 point. With a map that is told how big the errors are: 4.5 (2.8 to 6.4).
- H8h: Median 5.9, above 0 in 60 of 60 homes. Without the runs that gave up: 4.1 (3.4 to 5.1), median 3.2, 46 homes.
- H4: By the protocol we then write: "Not confirmed. We say what finding its place may cost at most by the interval."
- H10: Above 0: behind a filter the errors in their own order cost more than shuffled ones.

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

A robot that finds its place by laser is always a little wrong. We recorded its errors and gave them to a second robot of the same kind that is otherwise told its place: once in the order in which they were made, once shuffled look by look. The values are the same, only what hangs together is not. In 120 homes (flatbot, generated homes) the shuffled errors cost **7.8 points more** floor than the same errors in their own order. Shuffled minus own order: 7.8 (6.6 to 9.8), median 5.7, from home to home -0.1 to 56.8.

Step by step. Each line differs from the one above in one thing; only the blocks of 20 s and of 1 s are to be held against the line two lines up. The last four are "own order" and "shuffled" twice more: with a filter behind them, and with a map that takes a wall for one wall although it jumps. Both are told how big the errors are.

| Condition                    | What is different                                             | Floor lost | 95 % interval | Median | Error, cm | per metre, cm |
| ---------------------------- | ------------------------------------------------------------- | ---------: | ------------: | -----: | --------: | ------------: |
| finds its place itself       | finds its place by laser, and makes the recording             |       -0.2 |   -1.4 to 0.0 |    0.0 |       5.4 |           1.3 |
| its errors, own order        | each when it was made: they do not belong to a place any more |        1.7 |    0.9 to 2.1 |    1.5 |       5.4 |           1.7 |
| its errors, shuffled         | every look by itself                                          |        9.5 |   7.9 to 11.8 |    6.8 |       5.4 |           5.8 |
| own order, with a filter     | own order, but weighed against the wheels                     |        1.5 |    0.6 to 1.8 |    1.5 |       5.3 |           1.4 |
| shuffled, with a filter      | shuffled, but weighed against the wheels                      |        0.3 |   -0.9 to 0.6 |    0.4 |       3.4 |           1.1 |
| own order, and its map knows | own order, but the map is told how big the errors are         |        2.4 |    1.4 to 3.8 |    1.0 |       5.4 |           1.7 |
| shuffled, and its map knows  | shuffled, but the map is told how big the errors are          |        6.9 |    5.3 to 9.1 |    3.4 |       5.4 |           5.8 |

![](figures/e2-chain.svg)

What that says, taken in pairs. Two things are called equal only if the 90 % interval of their difference lies within a point of 0.

| More                        | than                         | What differs                                                 | Points | 95 % interval | Reading |
| --------------------------- | ---------------------------- | ------------------------------------------------------------ | -----: | ------------: | ------: |
| its errors, shuffled        | its errors, own order        | the order of the errors (H8)                                 |    7.8 |    6.6 to 9.8 |    more |
| own order, with a filter    | shuffled, with a filter      | the order of the errors behind a filter (H10)                |    1.2 |    1.1 to 1.4 |    more |
| shuffled, and its map knows | own order, and its map knows | the order of the errors, if the map is told how big they are |    4.5 |    2.8 to 6.4 |    more |

- Shuffled errors cost more than the same errors in their own order. At the same size the order matters, for a robot without a filter.
- Behind a filter it is the other way round: there the errors in their own order cost more. The first sentence must never be said without this one.
- With a map that is told how big the errors are, the difference is 3.3 points smaller (2.4 to 4.8). That much of it is the price of a map that does not know how wrong the robot is, and not of the order alone. The first sentence must never be said without this one either.

### Could something else explain it?

The same difference, shuffled minus own order, looked at more strictly.

|                                                                                   | Homes | Points | 95 % interval | Median |
| --------------------------------------------------------------------------------- | ----: | -----: | ------------: | -----: |
| All homes                                                                         |   120 |    7.8 |    6.6 to 9.8 |    5.7 |
| Without runs that gave up                                                         |   116 |    4.9 |    4.3 to 5.7 |    4.0 |
| Only homes where the two errors came out within 10 % of each other                |   120 |    7.8 |    6.6 to 9.8 |    5.7 |
| Only homes where the error in its own order had nothing left to do with the place |   120 |    7.8 |    6.6 to 9.8 |    5.7 |
| Counted on all bare floor of the home, also behind ways that count as too narrow  |   120 |    7.2 |    6.1 to 8.9 |    5.4 |
| Floor clean after 20 minutes                                                      |   120 |   15.7 |  13.8 to 17.7 |   16.8 |
| Floor clean after 30 minutes                                                      |   120 |   16.0 |  13.7 to 18.5 |   13.4 |

- Size: in 0 of 120 homes the two errors came out more than 10 % apart. A robot may be done before the recording ends, or after.
- Way: the robot with the errors in their own order was 10 cm away from where the recorded one had been after 2 to 21 s. From then on its errors no longer belonged to the place it was at.
- Time: it ran 0.8 to 2.3 times as long as the recording, with shuffled errors 0.3 to 3.8 times. When a recording ends it is played backwards.
- Standing: at work it stood still 13 % of the time, with shuffled errors 22 %.
- Dependence on size: over 240 runs the difference and the size of the recorded error correlate by 0.80. So any one number holds for this matcher and this laser only.

![](figures/e2-size.svg)

### Other planners, other homes

The same steps for three planners, in homes from our generator and in ProcTHOR houses, which others made. Points of floor, mean and 95 % interval. The three share one map and one laser, so they are not three independent witnesses. Where mean and median are far apart, a few robots that gave up or ran out of time make the mean.

| Robot and homes          | Homes | Shuffled minus own order | Median | Own order minus by place | By place minus live |    Live minus told |
| ------------------------ | ----: | -----------------------: | -----: | -----------------------: | ------------------: | -----------------: |
| flatbot, generated homes |   120 |         7.8 (6.6 to 9.8) |    5.7 |                          |                     | -0.2 (-1.4 to 0.0) |
| flatbot, ProcTHOR houses |    60 |       13.2 (9.5 to 18.7) |    5.9 |                          |                     |   0.4 (0.2 to 0.7) |

![](figures/e2-order.svg)

### Which measure of the error goes with the loss?

H2, a description. Rank correlation within a home over 5 conditions, mean over homes. The answer depends on the conditions we picked, so nothing is tested.

| Size of the error             | Rank correlation | 95 % interval |
| ----------------------------- | ---------------: | ------------: |
| absolute                      |             0.33 |  0.28 to 0.37 |
| after the best shift and turn |             0.62 |  0.58 to 0.67 |
| per metre                     |             0.78 |  0.75 to 0.81 |
| from pass to pass             |             0.88 |  0.85 to 0.90 |

![](figures/e2-error.svg)

### Where the missed floor is

![](figures/e2-causes.svg)

Where the strips along edges come from. A robot that sees the walls nearer than they are, on its own map, keeps away from them by as much. That distance times the metres of edge per square metre gives the last column. It explains the strips and does not predict them, because the robot steers by the same map. Points of floor, more than when it is told its place.

| Condition                | Walls nearer by, cm | Strips, as measured | By arithmetic |
| ------------------------ | ------------------: | ------------------: | ------------: |
| finds its place itself   |                 0.0 |                -0.2 |           0.0 |
| its errors, own order    |                 0.9 |                 1.5 |           1.8 |
| its errors, shuffled     |                 3.6 |                 5.8 |           7.0 |
| own order, with a filter |                 0.9 |                 1.4 |           1.7 |
| shuffled, with a filter  |                 0.1 |                 0.3 |           0.3 |

![](figures/e2-maps.svg)

### How long an error lasts

Share of the error that is still there after a while, and how different the errors of two visits to a place are: 0 the same again, 1 as different as any two moments. The real systems are drones, a car and a hand with cameras; their files are public (see study/real.mjs). None of them is a vacuum with a laser.

| Whose error                       | Runs | after 1 s | after 5 s | after 10 s | after 60 s | Two visits |
| --------------------------------- | ---: | --------: | --------: | ---------: | ---------: | ---------: |
| simulated: finds its place itself |  240 |      0.98 |      0.89 |       0.77 |       0.33 |       0.18 |
| simulated: its errors, own order  |  240 |      0.99 |      0.90 |       0.78 |       0.33 |       0.94 |
| simulated: its errors, shuffled   |  240 |      0.00 |      0.00 |       0.00 |       0.00 |       1.00 |
| real: camera and gyroscope        |    6 |      0.94 |      0.71 |       0.58 |      -0.35 |       1.09 |
| real: two cameras and gyroscope   |    6 |      0.95 |      0.77 |       0.56 |      -0.27 |       1.13 |
| real: camera, gyroscope and map   |   11 |      0.84 |      0.46 |       0.19 |      -0.40 |       0.99 |
| real: car, ORB-SLAM               |    1 |      0.99 |      0.92 |       0.81 |      -0.29 |       0.43 |
| real: car, S-PTAM                 |    1 |      0.99 |      0.96 |       0.91 |       0.43 |       1.42 |
| real: handheld, ORB-SLAM          |    1 |      0.76 |      0.50 |       0.30 |            |       0.50 |

![](figures/e2-memory.svg)

### All numbers

**flatbot in 120 generated homes.** Gave up: did not get back to the dock, or did with more than a tenth of the floor never visited. Time ran out: still busy after 90 minutes.

| Condition                    | Runs | Clean, % | It believes, % | Floor lost | 95 % interval | Median | Gave up | Lost without them | Time ran out | Clean after 20 min, % | Clean after 30 min, % | Minutes |
| ---------------------------- | ---: | -------: | -------------: | ---------: | ------------: | -----: | ------: | ----------------: | -----------: | --------------------: | --------------------: | ------: |
| told its place               |  240 |     97.2 |           97.2 |            |               |        |       1 |                   |            0 |                  83.2 |                  94.3 |      26 |
| finds its place itself       |  240 |     97.4 |           95.0 |       -0.2 |   -1.4 to 0.0 |    0.0 |       0 |   0.0 (120 homes) |            0 |                  84.2 |                  95.3 |      25 |
| its errors, own order        |  240 |     95.5 |           95.1 |        1.7 |    0.9 to 2.1 |    1.5 |       1 |   1.8 (120 homes) |            0 |                  80.0 |                  90.8 |      30 |
| its errors, shuffled         |  240 |     87.7 |           92.2 |        9.5 |   7.9 to 11.8 |    6.8 |      31 |   6.4 (116 homes) |           20 |                  64.3 |                  74.8 |      42 |
| own order, with a filter     |  240 |     95.7 |           95.2 |        1.5 |    0.6 to 1.8 |    1.5 |       1 |   1.7 (120 homes) |            0 |                  79.9 |                  91.0 |      30 |
| shuffled, with a filter      |  240 |     96.9 |           96.1 |        0.3 |   -0.9 to 0.6 |    0.4 |       2 |   0.5 (119 homes) |            0 |                  82.6 |                  94.0 |      26 |
| own order, and its map knows |  240 |     94.8 |           94.2 |        2.4 |    1.4 to 3.8 |    1.0 |      12 |   1.1 (120 homes) |            0 |                  78.1 |                  89.6 |      29 |
| shuffled, and its map knows  |  240 |     90.3 |           94.0 |        6.9 |    5.3 to 9.1 |    3.4 |      23 |   4.2 (119 homes) |           12 |                  65.8 |                  77.7 |      39 |

How wrong it was, cm, means over runs. The made-up errors have the size given for x and y each, and half a degree for the heading.

| Condition                    | Absolute | Aligned | Per metre | Pass to pass | To the wall, mean | To the wall, size | Beside the lane | Standing | Bumps | Looked again |
| ---------------------------- | -------: | ------: | --------: | -----------: | ----------------: | ----------------: | --------------: | -------: | ----: | -----------: |
| told its place               |      0.0 |     0.0 |       0.3 |          0.0 |              -0.2 |               0.7 |             0.5 |     13 % |   1.1 |          0.7 |
| finds its place itself       |      5.4 |     3.8 |       1.3 |          0.4 |              -0.2 |               0.6 |             3.8 |     13 % |   0.7 |          0.7 |
| its errors, own order        |      5.4 |     4.0 |       1.7 |          3.8 |              -1.1 |               2.2 |             3.8 |     13 % |   2.1 |          0.9 |
| its errors, shuffled         |      5.4 |     4.1 |       5.8 |          4.1 |              -3.8 |               5.1 |             3.1 |     22 % |   1.8 |          1.4 |
| own order, with a filter     |      5.3 |     3.9 |       1.4 |          3.6 |              -1.0 |               2.1 |             3.8 |     13 % |   1.5 |          0.8 |
| shuffled, with a filter      |      3.4 |     1.0 |       1.1 |          1.0 |              -0.3 |               0.9 |             2.5 |     13 % |   1.3 |          0.7 |
| own order, and its map knows |      5.4 |     4.0 |       1.7 |          3.6 |              -0.5 |               2.3 |             3.8 |     18 % |  38.5 |          1.6 |
| shuffled, and its map knows  |      5.4 |     4.1 |       5.8 |          4.1 |              -2.6 |               4.4 |             3.1 |     23 % |  14.2 |          1.6 |

**flatbot in 60 ProcTHOR houses.** Gave up: did not get back to the dock, or did with more than a tenth of the floor never visited. Time ran out: still busy after 90 minutes.

| Condition                    | Runs | Clean, % | It believes, % | Floor lost | 95 % interval | Median | Gave up | Lost without them | Time ran out | Clean after 20 min, % | Clean after 30 min, % | Minutes |
| ---------------------------- | ---: | -------: | -------------: | ---------: | ------------: | -----: | ------: | ----------------: | -----------: | --------------------: | --------------------: | ------: |
| told its place               |  120 |     97.3 |           97.3 |            |               |        |      11 |                   |           11 |                  68.3 |                  80.7 |      40 |
| finds its place itself       |  120 |     96.9 |           95.2 |        0.4 |    0.2 to 0.7 |    0.3 |      10 |    0.3 (55 homes) |           10 |                  68.5 |                  80.9 |      39 |
| its errors, own order        |  120 |     94.8 |           94.8 |        2.6 |    1.8 to 4.1 |    1.6 |      16 |    1.4 (53 homes) |           16 |                  64.8 |                  76.8 |      44 |
| its errors, shuffled         |  120 |     81.6 |           85.8 |       15.7 |  11.4 to 22.4 |    7.6 |      34 |    5.3 (46 homes) |           25 |                  49.8 |                  61.0 |      51 |
| own order, with a filter     |  120 |     95.1 |           95.1 |        2.2 |    1.6 to 3.6 |    1.5 |      13 |    1.3 (54 homes) |           13 |                  65.0 |                  77.1 |      44 |
| shuffled, with a filter      |  120 |     96.6 |           96.1 |        0.7 |    0.5 to 1.2 |    0.5 |      11 |    0.5 (55 homes) |           11 |                  67.6 |                  79.8 |      41 |
| own order, and its map knows |  120 |     95.1 |           95.0 |        2.2 |    1.3 to 4.3 |    1.0 |      13 |    0.9 (54 homes) |           13 |                  64.5 |                  77.1 |      43 |
| shuffled, and its map knows  |  120 |     83.3 |           86.9 |       14.1 |   9.7 to 20.9 |    4.9 |      32 |    3.7 (48 homes) |           24 |                  50.9 |                  62.7 |      50 |

How wrong it was, cm, means over runs. The made-up errors have the size given for x and y each, and half a degree for the heading.

| Condition                    | Absolute | Aligned | Per metre | Pass to pass | To the wall, mean | To the wall, size | Beside the lane | Standing | Bumps | Looked again |
| ---------------------------- | -------: | ------: | --------: | -----------: | ----------------: | ----------------: | --------------: | -------: | ----: | -----------: |
| told its place               |      0.0 |     0.0 |       0.3 |          0.0 |              -0.2 |               0.6 |             0.6 |     12 % |   0.4 |          0.2 |
| finds its place itself       |      7.1 |     5.0 |       1.4 |          0.7 |              -0.2 |               0.6 |             5.1 |     11 % |   0.4 |          0.2 |
| its errors, own order        |      7.1 |     5.2 |       1.7 |          4.4 |              -1.1 |               2.2 |             5.1 |     12 % |   2.1 |          0.2 |
| its errors, shuffled         |      7.1 |     5.3 |       7.6 |          5.4 |              -5.1 |               6.6 |             4.1 |     23 % |   1.0 |          1.5 |
| own order, with a filter     |      7.0 |     5.1 |       1.3 |          4.2 |              -1.0 |               2.1 |             5.1 |     12 % |   1.1 |          0.2 |
| shuffled, with a filter      |      4.6 |     1.2 |       1.1 |          1.2 |              -0.3 |               0.8 |             3.3 |     12 % |   0.9 |          0.2 |
| own order, and its map knows |      7.1 |     5.2 |       1.8 |          4.3 |              -0.5 |               2.5 |             5.1 |     15 % |  48.9 |          0.5 |
| shuffled, and its map knows  |      7.1 |     5.3 |       7.6 |          5.4 |              -4.1 |               6.2 |             4.0 |     24 % |  10.8 |          1.7 |

Home by home, the primary question (flatbot, generated homes). Bond with the place: 0 if the replayed error was the same again at the same place, 1 if it had nothing to do with it.

| Home     | Shuffled minus own order, points | Recorded error, cm | Reached in own order, cm | Reached shuffled, cm | Bond with the place |
| -------- | -------------------------------: | -----------------: | -----------------------: | -------------------: | ------------------: |
| gen:1001 |                              1.5 |                2.6 |                      2.6 |                  2.6 |                0.95 |
| gen:1002 |                              3.6 |                3.3 |                      3.2 |                  3.3 |                0.98 |
| gen:1003 |                             17.8 |               10.7 |                     10.0 |                 10.7 |                0.99 |
| gen:1004 |                              1.3 |                2.9 |                      2.9 |                  2.9 |                1.01 |
| gen:1005 |                             14.8 |                6.2 |                      6.3 |                  6.2 |                0.96 |
| gen:1006 |                              5.8 |                5.7 |                      6.0 |                  5.7 |                0.97 |
| gen:1007 |                             56.8 |               13.3 |                     13.2 |                 13.3 |                0.92 |
| gen:1008 |                             19.5 |                6.9 |                      7.0 |                  6.9 |                0.90 |
| gen:1009 |                             20.2 |               12.0 |                     12.2 |                 12.0 |                0.87 |
| gen:1010 |                             11.7 |                7.0 |                      7.3 |                  7.0 |                0.97 |
| gen:1011 |                              7.7 |                6.3 |                      6.7 |                  6.3 |                0.91 |
| gen:1012 |                              3.1 |                3.3 |                      3.3 |                  3.3 |                0.83 |
| gen:1013 |                              0.3 |                2.0 |                      2.0 |                  2.0 |                0.94 |
| gen:1014 |                              1.4 |                3.4 |                      3.4 |                  3.4 |                0.99 |
| gen:1015 |                              2.4 |                3.7 |                      3.8 |                  3.7 |                0.97 |
| gen:1016 |                             11.3 |                7.7 |                      7.6 |                  7.7 |                0.96 |
| gen:1017 |                             10.5 |                3.4 |                      3.5 |                  3.4 |                0.96 |
| gen:1018 |                              6.5 |                5.2 |                      5.1 |                  5.2 |                0.93 |
| gen:1019 |                              1.5 |                3.0 |                      2.7 |                  3.0 |                0.98 |
| gen:1020 |                              3.4 |                5.5 |                      5.5 |                  5.5 |                0.88 |
| gen:1021 |                             10.2 |                5.8 |                      5.7 |                  5.8 |                0.91 |
| gen:1022 |                              3.3 |                5.7 |                      5.8 |                  5.7 |                0.86 |
| gen:1023 |                             12.0 |               11.6 |                     11.4 |                 11.7 |                0.95 |
| gen:1024 |                              4.3 |                5.5 |                      5.5 |                  5.5 |                0.93 |
| gen:1025 |                              6.3 |                5.1 |                      5.0 |                  5.1 |                0.91 |
| gen:1026 |                              2.4 |                2.9 |                      3.0 |                  3.0 |                1.00 |
| gen:1027 |                              4.0 |                3.7 |                      3.8 |                  3.7 |                1.04 |
| gen:1028 |                              2.0 |                2.4 |                      2.4 |                  2.4 |                0.96 |
| gen:1029 |                              1.4 |                2.6 |                      2.6 |                  2.6 |                0.89 |
| gen:1030 |                              4.7 |                4.8 |                      4.8 |                  4.8 |                1.00 |
| gen:1031 |                             20.7 |                6.6 |                      6.8 |                  6.6 |                0.87 |
| gen:1032 |                              8.8 |                6.7 |                      6.8 |                  6.7 |                0.95 |
| gen:1033 |                              9.5 |                6.3 |                      6.1 |                  6.3 |                0.97 |
| gen:1034 |                              5.6 |                4.4 |                      4.5 |                  4.5 |                0.94 |
| gen:1035 |                              1.5 |                2.4 |                      2.5 |                  2.4 |                0.88 |
| gen:1036 |                             21.1 |                7.2 |                      7.7 |                  7.2 |                0.94 |
| gen:1037 |                              3.1 |                2.9 |                      2.8 |                  2.9 |                0.93 |
| gen:1038 |                              3.0 |                4.5 |                      4.5 |                  4.5 |                1.04 |
| gen:1039 |                             10.3 |                6.7 |                      6.5 |                  6.7 |                0.97 |
| gen:1040 |                              4.1 |                5.4 |                      5.3 |                  5.4 |                1.05 |
| gen:1041 |                              1.6 |                5.4 |                      5.4 |                  5.4 |                0.96 |
| gen:1042 |                              7.1 |                4.0 |                      3.9 |                  4.0 |                0.91 |
| gen:1043 |                              6.1 |                6.3 |                      6.5 |                  6.3 |                0.93 |
| gen:1044 |                              2.3 |                4.6 |                      4.6 |                  4.6 |                0.97 |
| gen:1045 |                              4.9 |                5.3 |                      5.3 |                  5.3 |                0.96 |
| gen:1046 |                             15.4 |               12.6 |                     13.1 |                 12.6 |                0.95 |
| gen:1047 |                              6.9 |                4.3 |                      4.3 |                  4.3 |                0.90 |
| gen:1048 |                              4.7 |                3.7 |                      3.8 |                  3.7 |                0.93 |
| gen:1049 |                             10.8 |                6.1 |                      6.0 |                  6.1 |                0.93 |
| gen:1050 |                              8.3 |                8.5 |                      8.2 |                  8.5 |                0.94 |
| gen:1051 |                              8.3 |                6.2 |                      6.1 |                  6.2 |                0.86 |
| gen:1052 |                              4.8 |                4.5 |                      4.6 |                  4.5 |                1.00 |
| gen:1053 |                              2.6 |                4.4 |                      4.4 |                  4.4 |                1.00 |
| gen:1054 |                             14.3 |                5.9 |                      5.8 |                  5.9 |                0.92 |
| gen:1055 |                              2.6 |                4.4 |                      4.3 |                  4.4 |                0.73 |
| gen:1056 |                              5.7 |                5.1 |                      5.4 |                  5.1 |                0.81 |
| gen:1057 |                              4.8 |                4.1 |                      4.1 |                  4.1 |                0.92 |
| gen:1058 |                              9.1 |                5.7 |                      5.7 |                  5.7 |                1.00 |
| gen:1059 |                              6.2 |                4.9 |                      4.8 |                  4.9 |                0.93 |
| gen:1060 |                             11.0 |                5.9 |                      6.2 |                  5.9 |                0.91 |
| gen:1061 |                              3.6 |                3.5 |                      3.3 |                  3.5 |                1.01 |
| gen:1062 |                             11.8 |                6.8 |                      6.7 |                  6.8 |                0.89 |
| gen:1063 |                              7.2 |                5.4 |                      5.6 |                  5.4 |                0.94 |
| gen:1064 |                              7.3 |                6.4 |                      6.5 |                  6.4 |                0.81 |
| gen:1065 |                              3.2 |                5.2 |                      5.3 |                  5.2 |                0.85 |
| gen:1066 |                              0.4 |                1.7 |                      1.7 |                  1.7 |                1.07 |
| gen:1067 |                              0.0 |                1.5 |                      1.5 |                  1.5 |                1.04 |
| gen:1068 |                              2.1 |                4.6 |                      4.6 |                  4.6 |                0.90 |
| gen:1069 |                              6.6 |                5.1 |                      5.1 |                  5.1 |                0.98 |
| gen:1070 |                              5.2 |                5.0 |                      5.2 |                  5.0 |                0.92 |
| gen:1071 |                              7.7 |                5.8 |                      5.8 |                  5.8 |                0.87 |
| gen:1072 |                              0.6 |                2.3 |                      2.4 |                  2.3 |                0.96 |
| gen:1073 |                              7.1 |                7.0 |                      6.8 |                  7.0 |                0.94 |
| gen:1074 |                              9.7 |                5.0 |                      5.0 |                  5.0 |                0.92 |
| gen:1075 |                              4.2 |                3.9 |                      3.9 |                  3.9 |                0.92 |
| gen:1076 |                              3.0 |                3.7 |                      3.7 |                  3.7 |                0.91 |
| gen:1077 |                             14.6 |                5.4 |                      5.6 |                  5.4 |                0.89 |
| gen:1078 |                             14.3 |               10.1 |                     10.4 |                 10.1 |                1.00 |
| gen:1079 |                             10.1 |                6.9 |                      6.7 |                  6.9 |                0.96 |
| gen:1080 |                             35.7 |               10.0 |                     10.4 |                 10.0 |                0.92 |
| gen:1081 |                              0.6 |                1.4 |                      1.4 |                  1.4 |                0.98 |
| gen:1082 |                              2.1 |                3.9 |                      3.9 |                  3.9 |                0.93 |
| gen:1083 |                              6.4 |                6.3 |                      6.2 |                  6.3 |                1.01 |
| gen:1084 |                              4.8 |                6.2 |                      6.2 |                  6.1 |                1.02 |
| gen:1085 |                             12.8 |                6.6 |                      6.3 |                  6.6 |                0.88 |
| gen:1086 |                             11.2 |                6.7 |                      6.6 |                  6.7 |                0.98 |
| gen:1087 |                              8.8 |                5.8 |                      6.2 |                  5.8 |                0.89 |
| gen:1088 |                              0.9 |                4.5 |                      4.5 |                  4.5 |                1.01 |
| gen:1089 |                              4.8 |                5.1 |                      5.4 |                  5.1 |                0.99 |
| gen:1090 |                              3.5 |                3.9 |                      3.9 |                  3.9 |                1.00 |
| gen:1091 |                             12.0 |                6.3 |                      6.3 |                  6.3 |                1.00 |
| gen:1092 |                             10.9 |                7.7 |                      7.7 |                  7.7 |                0.99 |
| gen:1093 |                              1.8 |                3.2 |                      3.1 |                  3.2 |                0.95 |
| gen:1094 |                              5.4 |                3.3 |                      3.3 |                  3.3 |                0.95 |
| gen:1095 |                              7.8 |                5.9 |                      5.5 |                  5.9 |                0.92 |
| gen:1096 |                              6.5 |                4.9 |                      5.2 |                  4.9 |                0.95 |
| gen:1097 |                              8.9 |                6.6 |                      6.8 |                  6.6 |                0.95 |
| gen:1098 |                              0.8 |                1.8 |                      1.9 |                  1.8 |                0.89 |
| gen:1099 |                              0.8 |                1.9 |                      1.9 |                  1.9 |                0.85 |
| gen:1100 |                              9.4 |                7.5 |                      7.5 |                  7.5 |                0.92 |
| gen:1101 |                              2.9 |                3.4 |                      3.5 |                  3.4 |                1.01 |
| gen:1102 |                             16.1 |               11.9 |                     12.1 |                 11.9 |                0.95 |
| gen:1103 |                              7.3 |                5.3 |                      5.4 |                  5.3 |                0.98 |
| gen:1104 |                              1.6 |                3.5 |                      3.4 |                  3.5 |                0.94 |
| gen:1105 |                              2.7 |                5.1 |                      5.3 |                  5.1 |                1.01 |
| gen:1106 |                              1.8 |                2.6 |                      2.5 |                  2.6 |                1.00 |
| gen:1107 |                              7.6 |                7.2 |                      7.3 |                  7.2 |                0.99 |
| gen:1108 |                              1.7 |                2.8 |                      2.8 |                  2.8 |                1.02 |
| gen:1109 |                              2.9 |                4.0 |                      3.9 |                  4.0 |                1.01 |
| gen:1110 |                             22.1 |                7.1 |                      7.2 |                  7.1 |                0.83 |
| gen:1111 |                             13.7 |                8.1 |                      7.9 |                  8.1 |                0.97 |
| gen:1112 |                              0.6 |                1.9 |                      2.0 |                  1.9 |                0.98 |
| gen:1113 |                             31.2 |               10.5 |                     10.3 |                 10.5 |                0.96 |
| gen:1114 |                              3.8 |                3.0 |                      2.9 |                  3.0 |                0.89 |
| gen:1115 |                              3.8 |                3.5 |                      3.7 |                  3.5 |                0.95 |
| gen:1116 |                             -0.1 |                3.1 |                      3.2 |                  3.1 |                0.99 |
| gen:1117 |                             46.6 |               10.2 |                     10.0 |                 10.2 |                0.97 |
| gen:1118 |                              5.5 |                3.9 |                      4.1 |                  4.0 |                0.94 |
| gen:1119 |                              4.0 |                5.4 |                      5.6 |                  5.5 |                0.92 |
| gen:1120 |                              9.0 |                6.7 |                      6.7 |                  6.7 |                0.98 |

Code db1579917e2aefba, Node v22.24.0. Made by `node study/run.mjs --full`. The protocol is in `study/protocol.json`.
