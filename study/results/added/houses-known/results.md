# Where does the floor go that a robot vacuum misses?

Results of the study in `study/`, full version. Everything here is simulated; no real robot has driven for it.

**Added.** Not part of the sealed plan. What it asks, and what we write for either answer, was fixed in `study/added.json` before any result of the main run was opened. It decides none of the hypotheses below.

## The question, and what became of it

|     | Hypothesis                                                                                                                                                                                                                           | Verdict                | Found | Interval | Homes | Chance, corrected |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------- | ----: | -------: | ----: | ----------------: |
| H8  | For a robot that takes the told position as it comes and whose map does not know how wrong it is, the errors of its own scan matcher cost more floor when their order is shuffled than in their own order, both put in from outside. | not tested in this run |       |          |       |                   |

The other hypotheses. The secondary ones are corrected for being several (Holm).

|     | Hypothesis                                                                                                        | Verdict                | Found |             Interval | Homes | Chance, corrected |
| --- | ----------------------------------------------------------------------------------------------------------------- | ---------------------- | ----: | -------------------: | ----: | ----------------: |
| H8h | The same in ProcTHOR houses.                                                                                      | holds                  | 13.13 | 9.46 to 18.65 (95 %) |    60 |            0.0014 |
| H1  | White noise of 3 cm for x and y costs at least 5 points more floor than finding one's place by laser.             | not tested in this run |       |                      |       |                   |
| H3  | A constant offset of 4.2 cm costs more floor when the map is true than when the map shares it.                    | not tested in this run |       |                      |       |                   |
| H4  | Finding its place by laser costs a robot less than 1 point.                                                       | not tested in this run |       |                      |       |                   |
| H9  | A plain filter with the wheels removes at least half of what white noise of 3 cm costs, for each of three brains. | not tested in this run |       |                      |       |                   |
| H10 | Behind a filter, too, the order of the errors makes a difference, in one direction or the other.                  | not tested in this run |       |                      |       |                   |
| H7  | In MuJoCo clean floor differs by less than 2 points, and no two conditions clearly change places.                 | not tested in this run |       |                      |       |                   |

|     | Hypothesis                                                                                                               | Verdict                | Found | Interval | Homes | Chance, corrected |
| --- | ------------------------------------------------------------------------------------------------------------------------ | ---------------------- | ----: | -------: | ----: | ----------------: |
| H6  | No set of shifts opens a way unless the two largest add up to at least the width of the robot less the width of the way. | not tested in this run |       |          |       |                   |

- H8h: Median 5.8, above 0 in 60 of 60 homes. Without the runs that gave up: 4.0 (3.2 to 4.9), median 3.1, 46 homes.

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

### Other planners, other homes

The same steps for three planners, in homes from our generator and in ProcTHOR houses, which others made. Points of floor, mean and 95 % interval. The three share one map and one laser, so they are not three independent witnesses. Where mean and median are far apart, a few robots that gave up or ran out of time make the mean.

| Robot and homes          | Homes | Shuffled minus own order | Median | Own order minus by place | By place minus live |  Live minus told |
| ------------------------ | ----: | -----------------------: | -----: | -----------------------: | ------------------: | ---------------: |
| flatbot, ProcTHOR houses |    60 |       13.1 (9.5 to 18.6) |    5.8 |                          |                     | 0.4 (0.2 to 0.7) |

![](figures/e2-order.svg)

### All numbers

**flatbot in 60 ProcTHOR houses.** Gave up: did not get back to the dock, or did with more than a tenth of the floor never visited. Time ran out: still busy after 90 minutes.

| Condition                    | Runs | Clean, % | It believes, % | Floor lost | 95 % interval | Median | Gave up | Lost without them | Time ran out | Clean after 20 min, % | Clean after 30 min, % | Minutes |
| ---------------------------- | ---: | -------: | -------------: | ---------: | ------------: | -----: | ------: | ----------------: | -----------: | --------------------: | --------------------: | ------: |
| told its place               |  120 |     97.3 |           97.3 |            |               |        |      11 |                   |           11 |                  68.3 |                  80.7 |      40 |
| finds its place itself       |  120 |     96.9 |           95.2 |        0.4 |    0.2 to 0.7 |    0.3 |      10 |    0.3 (55 homes) |           10 |                  68.5 |                  80.9 |      39 |
| its errors, own order        |  120 |     94.7 |           94.8 |        2.6 |    1.8 to 4.1 |    1.6 |      16 |    1.4 (53 homes) |           16 |                  64.8 |                  76.8 |      44 |
| its errors, shuffled         |  120 |     81.6 |           85.9 |       15.7 |  11.4 to 22.4 |    7.6 |      35 |    5.1 (46 homes) |           26 |                  49.7 |                  61.0 |      52 |
| own order, and its map knows |  120 |     94.4 |           94.3 |        2.9 |    1.6 to 6.1 |    1.0 |      14 |    0.9 (54 homes) |           13 |                  64.6 |                  77.2 |      43 |
| shuffled, and its map knows  |  120 |     83.4 |           87.1 |       13.9 |   9.5 to 20.7 |    4.9 |      33 |    3.5 (48 homes) |           25 |                  51.0 |                  62.7 |      50 |

How wrong it was, cm, means over runs. The made-up errors have the size given for x and y each, and half a degree for the heading.

| Condition                    | Absolute | Aligned | Per metre | Pass to pass | To the wall, mean | To the wall, size | Beside the lane | Standing | Bumps | Looked again |
| ---------------------------- | -------: | ------: | --------: | -----------: | ----------------: | ----------------: | --------------: | -------: | ----: | -----------: |
| told its place               |      0.0 |     0.0 |       0.3 |          0.0 |              -0.2 |               0.6 |             0.6 |     12 % |   0.4 |          0.2 |
| finds its place itself       |      7.1 |     5.0 |       1.4 |          0.7 |              -0.2 |               0.6 |             5.1 |     11 % |   0.4 |          0.2 |
| its errors, own order        |      7.1 |     5.2 |       1.7 |          4.4 |              -1.1 |               2.2 |             5.1 |     12 % |   2.1 |          0.2 |
| its errors, shuffled         |      7.1 |     5.3 |       7.6 |          5.4 |              -5.1 |               6.6 |             4.1 |     23 % |   1.0 |          1.5 |
| own order, and its map knows |      7.1 |     5.2 |       1.8 |          4.3 |              -0.5 |               2.5 |             5.1 |     15 % |  48.0 |          0.5 |
| shuffled, and its map knows  |      7.1 |     5.3 |       7.6 |          5.4 |              -4.1 |               6.2 |             4.0 |     24 % |  10.9 |          1.7 |

Code 4d74cfc746e30b50, Node v22.24.0. Made by `node study/run.mjs --full`. The protocol is in `study/protocol.json`.
