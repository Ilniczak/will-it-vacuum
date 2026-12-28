# The study

Where does the floor go that a robot vacuum misses? It cannot get in, or it is not where it believes it is, or it never went there. The study
measures how much each of the three costs, with a score the robot cannot see. **Everything in it is simulated.** No real robot has driven for
it.

The one question it is built around: a robot that finds its place by laser is always a little wrong. Does it matter how these errors follow each
other, or only how big they are? The errors of such a robot are recorded and given to a second one that is otherwise told its place, once in their own
order and once shuffled. The errors are the same ones; only their order is not. In their own order an error lasts for a while, shuffled it is a new
one at every look. [docs/study.md](../docs/study.md) tells it for everybody, with what came out; `picture.mjs` draws the picture there from the
results of a run.

```sh
node study/run.mjs --smoke    # two minutes: does everything work?
node study/run.mjs --quick    # about two hours of one core: which way do things go?
node study/run.mjs --full     # 12 hours on four threads: how big are they?
```

What our main run gave is in [`results/`](results/README.md), with a file for every home. Yours go to `study/out/<size>/`: a folder for every stage
with a file for every home, `results.json` with every number, `results.md` to read, and the figures as SVG. The report is written anew after every
stage, in the main run only after stage 0 and at the end. How far a run is stands in `log.txt`. One that was interrupted goes on where it stopped. The
same code and the same homes give the same bytes, with any number of threads.

In the plan, the code and the results our robot is called `flatbot`. That was the first name of the project. These files were sealed or written with
it, so we left it.

| Option              |                                                                                                      |
| ------------------- | ---------------------------------------------------------------------------------------------------- |
| `--stages 1,4`      | only these. What the others have found already still goes into the report                            |
| `--workers 2`       | threads, as many as there are cores otherwise                                                        |
| `--homes gen:3-5`   | other homes, exploratory by that                                                                     |
| `--exploratory`     | the full version on the homes for development, into `study/out/full-exploratory/`                    |
| `--out some/folder` | results somewhere else                                                                               |
| `--report`          | calculates nothing and writes the report again, also from results of other code, which it then names |

## The stages

`protocol.json` has them one by one, with their homes, brains and conditions.

| Stage | Step | Asks                                                                                                                           | Needs                                                                            |
| ----- | ---- | ------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| 0     | E0   | Is the simulator right where the right answer is known? If not, a main run ends here                                           | the ProcTHOR test houses, 7 MB, fetched on first use                             |
| 1     | E2   | **Does the order of the errors matter?** From a robot that finds its place itself to the same errors all shuffled, in steps    |                                                                                  |
| 2     | E2   | The same in houses that others made                                                                                            | the ProcTHOR houses                                                              |
| 3     | E2   | The same for two other planners                                                                                                | the ProcTHOR houses, for half of it                                              |
| 4     | E2   | What white noise costs, and what a filter leaves of that                                                                       | the ProcTHOR houses, for half of it                                              |
| 5     | E2   | What a lasting error costs, shared by the map and not                                                                          |                                                                                  |
| 6     | E3   | Floor behind a gap that is too narrow: how little has to be moved, and how close is that to the least possible?                | the ProcTHOR houses                                                              |
| 7     | E4   | Does the same brain do the same with a body in MuJoCo?                                                                         | `pip install mujoco`; name the Python in `FLATBOT_PYTHON` if it is not `python3` |
| 8     | E5   | The noise protocol of three papers on cleaning paths, scored on squares of 1 cm, as wide as the brush, and of 1 m              | the ProcTHOR houses, for half of it                                              |
| 9     | E2   | Noise that only the planner gets, and noise that is drawn less often                                                           |                                                                                  |
| 10    | E2   | Better and worse sensors                                                                                                       |                                                                                  |
| 11    | E1   | A robot that knows its place drives, and the same way is cleaned again with errors put in: what does each kind cost by itself? |                                                                                  |

A stage that lacks what it needs is left out, and the report says so. The files: `run.mjs` runs them, `pool.js` shares the work, `e0.js` to `e5.js`
are the steps, each with `jobs`, `work` and `summary`, `e2-*.js` are the parts of the long report of E2. `bound.js` attacks the lower bound of E3,
`repairs.js` sets the published repairs beside it, `homes/published.mjs` takes the published answers out of their archive and `homes/reach.mjs` prints
the comparison house by house. `conditions.js` lists what a robot can be told about its place, `errors.js` makes the errors, `drive.js` drives one
robot through one home, `metrics.js` measures how wrong it was, `stats.js` and `report.js` turn that into verdicts.

## The protocol

`protocol.json` says what will be tested, on which homes, by which rule and with how many runs. Homes 1001 to 1120 of the generator and the
validation houses of ProcTHOR belong to the main run. The runner does not open them until the protocol is frozen:

```sh
node study/run.mjs --freeze
```

That writes the checksum of the protocol and of every file the numbers depend on into `protocol.json`. If one of them changes afterwards, the main run
refuses to start and names the file. A seal in a file can be taken off again, so it counts only together with the commit and the tag that hold it,
made before the run. What it does not cover are the versions of Node and MuJoCo; the report names both. Only the full version is a main run. Whatever
is calculated on other homes carries the word _exploratory_, in the report and in every figure.

The plan has been sealed twice. The robots of the main run drove under the first seal (27 December 2026, commit 4980326a5298, code
`73ed3846d103d821`). The second (28 December 2026, commit 3e5ed3817007, code `2b66836180d84157`) repairs the report and nothing else. The repair was
written and checked while the run was going, and sealed after it had ended. That should have happened before anybody saw a result, but the main result
(H8, shuffled against own order) had been seen by then: a command that was to show something else printed it, too. The notes under four figures and
the heading of a table had named the number of homes of stage 1 where fewer are shown, and two tables put both side by side without a word. Beside
some means the median was missing that the plan asks for. And if H9 fails, the report did not name the brains for which it holds. The plan is the
same, and no number, interval, chance or verdict has changed. `results.md` names both codes.

What others cannot check of this is our word. The three kinds of fault have been listed in `added.json`, under `report`, since 27 December, before the
run was over, but not every place: the heading, the two tables and most of the missing medians are not in that list. The repair itself was not
committed then. So it is our word that we had found the rest by then, and that the repair did not change afterwards. So is the date of the first seal:
it is a commit in our own repository, whose history a public copy lacks, and nobody outside holds it.

One look is allowed before the end: after 20 homes of stage 1 the program prints how far the main difference spreads from home to home, not
how big it is nor its sign, and takes more homes if they differ more than planned. Nobody opens a file of a single home before the run is
through, and until then there is no report on them.

## Runs added later

`added.json` names runs that are not in the sealed plan, why they were added, what is changed in the code for them, and what we will write for
either answer. It was committed while the main run was going and before anybody had opened a result of it. One figure was known, the spread that
the one look prints (13.6 points), and it was one reason to look. They decide none of the hypotheses. The commit that `added.json` speaks of is in
our own repository, whose history is not public, so its date is our word, too.

- `push-limit`: a robot with shuffled errors can use up its 8 pushes through narrow places beside its dock and go home with most of the floor left.
  That was found on homes outside the main run. We took it for a poor choice in our robot and not for a bug, for which the plan would have stopped the
  run. That is a judgement. So the main run went on; but a few such homes can carry the mean. So the same homes are driven once more without that
  limit.
- `patient`: the same with four times as many looks around as well. In one home only both together helped.
- `houses-known`: the map that is told how big the errors are, in the ProcTHOR houses, where the sealed plan does not try it.

All three have been driven, on 28 December 2026, after the main run had ended. What they gave is in [`results/added/`](results/added/README.md): the
difference stays. It is 7.8 points without the limit (5.7 in the middle home) and 7.7 with the patient robot (5.6), where the main run gave 8.4
(5.9). Without the limit it is 4.5 (2.6) with the map that knows, where the main run gave 5.4 (2.8), and behind the filter it stays the other
way round: −1.2 (−1.0), where the main run gave −1.5 (−1.1).

```sh
node study/added.mjs push-limit
node study/added.mjs --beside study/out/full study/out/added/push-limit
```

The first command copies the sealed code, makes the changes of `added.json` in the copy, seals that, and runs it. The second sets the two results
beside each other, and refuses a run that has not ended.

## A second calculation, and a look at the big losses

`recheck.py` reads the files of the single homes and calculates every verdict once more, in another language, written from the words of the
plan. Where these leave something open it follows our first code, and tries the other reading beside it. So it checks the calculation, not the
simulator. It also looks whether the files are what they claim to be. `tail.mjs` lists every pair of runs that lies far apart
and what happened in it; that is a look at things after the result and decides nothing. Both refuse a main run that has not ended.

`recheck.py` was changed once after the run. At first it held an error under 0.5 cm for impossible unless a robot is told its true place, and
called three runs faulty. Behind a filter there are such errors: in these three it had made 1.1 to 1.3 cm into 0.4 to 0.5. The limit behind a
filter is now 0.3 cm. No verdict comes from this check, and none changed.

```sh
python3 study/recheck.py study/out/full    # needs numpy; 0 means that all agrees, the other codes are explained in the file
node study/tail.mjs study/out/full
```

## How it is measured

- **Clean floor** is counted on squares of 1 cm, along the way between two positions, by where the brush really was. The robot's own map has
  squares of 5 cm and takes a square for clean as soon as the brush touches its middle, which flatters it by some points.
- **Every missed square has one cause**: it cannot get in, a strip along an edge, a gap between two lanes, or it never went there
  (`src/score.js`).
- **Floor lost** is always against the same robot in the same home with the same faults in its wheels and its laser, except that it is told
  where it is.
- **A recording played again** goes forwards, then backwards, then forwards, if the robot takes longer than the one that made it. Shuffled,
  every such stretch holds each error exactly once, x, y and heading together. By place, a robot gets the mean of the errors that were
  recorded within a few decimetres, scaled back to the recorded size, because a mean is smaller than what it is made of.
- **Errors**: absolute, after the best shift and turn, per metre, from pass to pass at the same spot, against the walls on its own map, and
  beside the lane it meant to drive.
- **The home is the unit.** Seeds are averaged within a home first, intervals come from drawing whole homes, and the secondary hypotheses are
  corrected for being several (`stats.js`). For a mean every draw counts in its own standard errors: tried out on made-up losses, plain
  draws called a loss of one point "less than one point" 12 times in 100 with 60 homes, and 22 times with 12. This way it is 7 and 13 times,
  and 5 when the losses are not lopsided (`test/study.test.js` tries it out).
- **Equal** is said only if the 90 % interval of a difference lies within a point of 0. Otherwise it is "not decided".

`real.json` holds the same error measures for public trajectories of real systems: drones, a car, a hand-held camera. `node study/real.mjs`
fetches those files from their makers and calculates it again.

## What it cannot say

- **Both sides of the main question put errors in from outside.** A real robot does neither. What the live robot has beside its errors, above
  all that it learns and refuses, is priced by one more step (live against by place), all of it together.
- **"As it comes" is part of the claim.** The robot of the main question takes every position it is told. With a filter behind it things can be
  the other way round, so the same pair is run with one, and the two results belong together.
- **So is a map that does not know how wrong the robot is.** About half of the floor that shuffled errors cost lies along edges in our homes (4.2 of
  8.4 points; 4.0 and 5.9 in the middle home), and less than a quarter in the ProcTHOR houses (2.9 of 13.1; 2.6 and 5.8 in the middle): the wall jumps
  about on the map, seems nearer than it is, and the robot keeps away from it. A map that is told how big the errors are takes more of that for one
  wall. In the main run about a third of the difference went away with it, 2.9 of 8.4 points (2.2 and 5.9 in the middle). So the same pair is run with
  such a map as well, and whoever quotes the main result has to quote this one.
- **One matcher, one laser.** How much the order matters depends on how big the errors are, and the report draws it so.
- **Three planners are not three independent witnesses.** Our robot's own planner, the snake and BA\* share a map and a laser, and all of them were written
  here.
- **The noise protocol of the papers is not their experiment.** Their planners did not run here, and our homes are flats, not halls.
- **The homes are made up.** Those of the generator are furnished without a thought for robots (docs/homes.md), the ProcTHOR houses were made
  by others. MuJoCo (stage 7) checks the body and the laser, not the matcher and the planner.
