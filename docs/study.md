# Does the order of a robot's errors matter?

<!-- The numbers of the main run are in study/results/results.md. Dirty floor is 100 less "Clean, %"; the columns "Own order" and "Shuffled" are
     "Floor lost", condition by condition, and the differences are those "taken in pairs". What stands under "What we had seen before the plan
     was fixed" comes from the ten homes for development and stays as it is. The added runs are in study/results/added/. -->

A robot vacuum that finds its place by laser is always a few centimetres wrong. Does only the size of these errors matter, or also the order
in which they come? To find out, we record the errors of one robot and give them to another, once in their own order and once shuffled.

**The answer: the order matters.** In every one of the 120 simulated homes of the main run, the shuffled errors left more floor dirty. On
average it was 12.9 % instead of 4.5 %. A few homes push this average up: in the middle home, with as many homes above it as below, it was 9.7
instead of 4.1 %. In 60 houses that others had made it went the same way, again in every one.

**But it depends on the robot.** This one believes every position it is told, and shuffled errors cost it 8.4 _points_ more, 5.9 in the
middle home. A point is one hundredth of the floor. When it drew its map knowing how big the errors are, the difference was 5.4 points, 2.8 in
the middle. And when it checked every position against what its wheels had counted, it was the other way round: shuffled errors cost 1.5 points
_less_, 1.1 in the middle.

**Why?** With shuffled errors the walls jump about on the robot's map and seem nearer than they are, so it keeps away from them. We think that
this makes about half of the difference. Most of the rest is floor it never went to, because some robots gave up. Without those, 8.4 becomes
5.0 points. Little of it is there because our robot gives up too early: with one that keeps trying for longer the difference was 7.7 points, 5.6
in the middle.

**What to take from it.** The errors of our robot that finds its place by laser last for a while. Noise that is drawn anew at every look does
not. A robot that believes every position looked worse with errors of the second kind than with equally big ones of the first. So whoever tests
a cleaning robot with noise should say how often it is drawn. We know this for robots of our own making, in simulation.

**Everything here is simulated.** No real robot has driven for it.

**Who did it.** Dominik Ilnicki leads the study. The work was done with an AI system on his instructions: [who did what](who-did-what.md).

<img src="media/study/order.svg" width="680" alt="Two floor plans of the same home, and above each a curve of how far off the robot is over 14 minutes, never more than 6 cm. With the errors in their own order the curve swells and sinks slowly, and 2.4 % of the floor stays dirty. With the same errors shuffled it is a dense band of noise, and 3.4 % stays dirty, in small strips along walls and furniture and between lanes.">

_One robot in one home, twice: the first of the 120 homes, not a chosen one. Its errors were small, 2.4 cm against 5.4 on average, and
shuffling cost only 1 point, much less than on average. Floor marked "out of reach" is not counted: a round robot does not fit there, or only
now and then._

## What we compare

Three robots of one kind, one home:

1. **One finds its place itself.** Five times a second it compares what its laser sees with the map it has drawn so far. We record how wrong
   it is each time: 5.4 cm on average over the homes, as a root mean square, in which big errors count more.
2. **One is told its place, plus those errors,** in the order in which they were made. There, an error lasts for a while.
3. **One gets the same errors shuffled.** They are the same ones, but at every look it is another.

Floor counts as clean where the brush really was, in squares of 1 cm, not where the robot believes it was. All floor counts that a robot of its
size can get to. What errors cost is counted against a robot told its exact place.

## What came out

Before the run we wrote down the homes, the rules, and what we would say if we were wrong. Then we locked the plan and the code with checksums,
so that a later change would show ([how](../study/README.md#the-protocol)). No robot of ours had driven in these homes.

| The robot that gets the errors                       | Own order |   Shuffled | Shuffled cost more by | In the middle home |
| ---------------------------------------------------- | --------: | ---------: | --------------------: | -----------------: |
| believes every position                              | 1.7 (1.5) | 10.1 (6.8) |     8.4 (7.0 to 10.4) |                5.9 |
| draws its map knowing how big they are               | 1.9 (0.8) |  7.3 (3.9) |      5.4 (3.8 to 7.4) |                2.8 |
| weighs each position against its wheels (the filter) | 1.8 (1.5) |  0.3 (0.4) |   −1.5 (−3.1 to −1.1) |               −1.1 |

_Points of floor lost, averages over 120 homes. A robot told its exact place leaves 2.8 % dirty itself, and only what comes on top is counted
here: that is why the first row says 1.7 and 10.1, not 4.5 and 12.9. In the first two columns the middle home stands in brackets; where it is
more than a point below the average, a few homes push that up. In the third, the 95 % interval: where the average over many such homes
plausibly lies. The plan had a rule to pass or fail for the first and the last row. The middle row is a description._

In the next three parts, only the first number for the houses made by others was a test, too. The rest describes what we saw and proves nothing by
itself.

### How much hangs on a few robots

- **A few robots make much of the average.** Two robots, with other faults in wheels and laser, drove in each home, and a home counts with their
  average. With shuffled errors 28 of these 240 gave up: they ran out of time, did not get back, or left out whole areas. In their own order
  it was 1. Without the robots that gave up the difference is 5.0 points (4.3 to 5.7), 4.0 in the middle.
- **Little of it comes from our robot giving up too early.** After eight tries to squeeze through narrow places it goes home, however much floor is
  left. We noticed that in other homes while the main run was going. So the 120 homes were driven twice more, and
  [`study/added.json`](../study/added.json) said what we would write for either answer before anybody had opened a result. It was no blind guess: we
  had tried both in twenty other homes, the second only in the five worst runs, and there, too, shuffled errors cost more on average. Without that
  limit shuffled errors cost 7.8 points more (6.6 to 9.8), 5.7 in the middle. With a robot that may also look around 40 times instead of 10 before it
  goes home, it was 7.7 (6.5 to 9.5), 5.6 in the middle. So on average the limits make 0.6 and 0.7 of the 8.4 points (0.2 to 1.3 and 0.2 to 1.4), and
  in most homes they change nothing at all (82 and 74 of 120). No fewer robots gave up, 31 and 32 of 240 instead of 28: now it was mostly the 90
  minutes that ran out. Longer runs we have not tried.
- **Houses made by others.** The difference was 13.1 points (9.5 to 18.6), 5.8 in the middle. Here, 35 of 120 robots gave up with shuffled errors, 16
  in their own order and 11 even when told their exact place, 53 of these 62 because 90 minutes were over. The homes are twice as big as ours and the
  errors were bigger, too, 7.1 cm on average instead of 5.4. So most of the 13.1 is floor they never went to (9.9, but only 1.0 in the middle house).
  Without the robots that gave up it is 4.0 (3.2 to 4.9), 3.1 in the middle, and most of that lies along edges. Without the limit of eight tries it
  was 13.2, 5.9 in the middle. Behind the filter shuffled errors cost 1.5 points less there, too (1.0 to 2.6), 0.9 in the middle. The map that knows
  was tried there in an added run only: 11.0 points (7.1 to 16.6), 3.9 in the middle, and without the robots that gave up 2.8 (2.1 to 3.7), 1.8 in the
  middle.
- **Two simpler ways of cleaning,** called snake and BA\*, were tried in 60 of the homes and went the same way on average: by 13.0 points and 17.5,
  5.4 and 5.8 in the middle (snake in all 60 homes, BA\* in 56). But 19 and 33 of the 60 robots gave up with shuffled errors. Without them it is 4.2
  and 1.6 points, 4.1 and 1.3 in the middle. They share our map and our laser, so they are no independent witnesses.

### Where the difference comes from

- **Where the dirt is.** Half of the 8.4 points are strips beside walls and furniture (4.2). We read it like this: with shuffled errors the walls
  jump about on the map and seem 3.6 cm nearer than to a robot told its exact place, and the robot keeps away from them. Most of the rest is floor
  it never went to (3.8, but only 0.5 in the middle home).
- **Most of the harm seems to come through the map.** In 60 homes, noise of 3 cm in each direction cost 10.1 points when it was new at every look and
  1.9 when it changed slowly, over a minute (9.8 and 1.8 in the middle home). When only the steering was wrong and the map was drawn from true
  positions, the fast noise cost no more than the slow one: 3.9 and 5.5 points on average, 2.3 and 2.5 in the middle. In 54 of the 60 homes more than
  half of what the fast noise cost came through the map; for the average we cannot say so, because a few homes stand far out.
- **The shorter the pieces, the more it cost.** Shuffled in blocks of 1, 5 and 20 seconds, the same errors cost 7.0, 4.0 and 2.9 points, 4.3, 3.4
  and 2.5 in the middle home.
- **How often noise is drawn matters, too,** not only how big it is. The noise of 3 cm that cost 10.1 points at every look, five times a second, cost
  5.7 when it was new once a second and 3.6 once a metre, 5.5 and 3.5 in the middle.
- **It depends on the size, too.** Where the recorded errors were bigger, shuffling cost more. In the 19 homes where they were under 3 cm on average
  it was only 1.4 points (1.0 to 2.0), 1.4 in the middle. With another laser the numbers will be others.

### The map that knows, and the filter

- **The map that knows is not the better robot.** It dares closer to the walls and ran into things 38 times per run with the errors in their own
  order and 14 times with them shuffled, against 2 without it. In their own order it lost no less floor on average, though less in the middle home
  (0.8 points against 1.5), and 9 of 240 robots gave up instead of 1. Without the robots that gave up shuffled errors cost 3.7 points more (3.1 to
  4.5), 2.4 in the middle.
- **The filter also shrinks** shuffled errors, from 5.4 to 3.4 cm, so its row does not compare equal sizes. One robot that gave up makes a part of
  the 1.5 points; without it they are 1.2. And the robot that found its place itself lost still less: 0.5 points less than this one, 0.4 in the
  middle.

### What failed, and what held

**Two of the nine tests failed,** neither of them about the order of the errors. Each hangs on a single home. We found that out afterwards, and it
changes neither verdict.

- We had expected that finding its place by laser changes what our robot loses by less than a point, up or down. On average it cost nothing (−0.2
  points, 0.0 in the middle home), but the 90 % interval reaches from −1.3 to 0.03. In one home, one of the two robots that were _told_ their place
  did not get back and left 56 % of the floor. With the robot that keeps trying for longer that does not happen, and the interval is −0.08 to
  0.04. The test has failed all the same.
- We had expected that our simulator and a second one, [MuJoCo](../bridge/README.md), agree within 2 points. On average the robot in MuJoCo cleaned
  0.2, 0.8 and 1.1 points more, for three ways of knowing one's place (0.7, 0.8 and 0.9 in the middle). But in one of twelve homes it missed an area,
  and so the interval of the first reaches down to 2.3 points less. As the plan asks, we take these differences as the error of our simulator.

_For "no more than" the plan uses the 90 % interval, for "more than" the 95 % interval._

**The other seven held.** Three are about the order: in our homes, in those of others, and behind the filter. Noise of 3 cm at every look cost at
least 5 points more than finding one's place by laser (10.2, 9.9 in the middle). A plain filter took away at least half of what such noise costs,
for all three ways of cleaning. An error that never changes cost more if the map does not share it (5.0, 2.2 in the middle). And the seventh is a
count, about [gaps that are too narrow](smallest-shift.md).

### To check it

A second program, in another language and written from the words of the plan, came to the same verdicts. It checks the
calculation, not the simulator. At first it called three runs faulty, because one of its own limits was too strict for robots behind a filter. We
corrected that limit after the run, and no verdict depends on it.

[All results](../study/results/README.md) are there to look at, home by home, those of the added runs as well, and to calculate again, which takes
some minutes and no robot. [The study's guide](../study/README.md) explains every run and rule, and [the paper](paper/paper.pdf) has it all in the
usual form, on ten pages. Nobody outside has reviewed it yet.

To drive everything again, you need Node 20.12 or newer. The main run took 12 hours on four threads, the small one takes about two hours of one core:

```sh
node study/run.mjs --full                  # the numbers above; MuJoCo is needed for one of them
node study/run.mjs --quick --stages 1,2    # the ten homes below, fetches 7 MB
node study/picture.mjs study/out/full      # the picture above
```

## What we had seen before the plan was fixed

The question comes from ten other homes, the ones in which we had built and tuned the robot. There the same three things came out, smaller:
4.0 points, 2.2 with the map that knows, and −0.6 behind the filter. That is where the question comes from, and not a test. The plan lists what
else we had seen, under `seenBefore`, a little about the houses made by others among it.

<details>
<summary>The table of those ten homes</summary>

| The robot that gets the errors                       | Own order | Shuffled | Shuffled cost more by |
| ---------------------------------------------------- | --------: | -------: | --------------------: |
| believes every position                              |       1.1 |      5.1 |      4.0 (2.3 to 5.8) |
| draws its map knowing how big they are               |       0.4 |      2.6 |      2.2 (1.1 to 4.1) |
| weighs each position against its wheels (the filter) |       1.1 |      0.5 |   −0.6 (−0.8 to −0.3) |

_Points of floor lost, averages over ten homes. In brackets the 95 % interval: where the average over many such homes plausibly lies. The
filter knows how big the errors are, too._

- **All ten homes** went the same way in the first row, by 0.6 to 7.5 points. The bigger the errors, the bigger the gap.
- **Most of it lies along edges:** strips beside walls and furniture make 3.4 of the 4.0 points.
- **The map that knows** let the robot closer to the walls there, too: it ran into things 44 times per run with the errors in their own order
  and 17 times with them shuffled, against about 2.5 without it.
- **The filter also shrinks** shuffled errors, from 4.0 to 2.4 cm, so the last row does not compare equal sizes.
- **The robot that finds its place itself** lost only 0.2 points (−0.1 to 0.4). Its errors come back at the same place, and we
  think that its map is off by as much there. Tied to a place, they cost the second robot 0.1.
- **In ten ProcTHOR houses,** made by others, shuffling cost more in nine, but the amount varied: 1.6 points in the middle, 6.0 (1.5 to
  21.8) on average, driven up by two robots that ran out of time.

</details>

While the main run was going, one figure of it was known: how far the homes differ from each other, 13.6 points where it had been 2.3 in the ten
homes. That was one reason to look for robots that lose very much, and to add the runs named above. Nobody had opened a result by then.

## What would have proved us wrong

- **The main question.** If the 95 % interval of "shuffled minus own order" over the homes of the main run, sixty at least, reaches down to 0,
  we withdraw the claim everywhere and print the number, whichever way it points. It did not: 7.0 to 10.4.
- **Its reach.** If houses made by others do not show it, we say so wherever we make the claim. They do. The first row of the table never stands
  without the other two.
- **The simulator.** It has to give known answers first, for one whether a body as wide as a wheelchair gets into every kind of room in 787
  houses. For 782 it gives [the published answer](homes.md#against-published-answers). With more than ten wrong, nothing else would run until
  each was explained.
- **A real robot.** If errors in both orders cost it the same, none of this is of use beyond the simulator. Nobody has tried.
- **You.** If you know a study that has compared this, or find a mistake, please open an issue.

## What is known from others

Studies of cleaning paths seldom test a wrong position. On 27 December 2026 arXiv listed 115 papers with "coverage path planning" in the
abstract. By keyword we found five that add errors to the robot's position in simulation: [CARE](https://arxiv.org/abs/1905.12191),
[C\*](https://arxiv.org/abs/2505.13782), [TRACE](https://arxiv.org/abs/2609.21777) and
[two](https://arxiv.org/abs/2306.16978) [papers](https://doi.org/10.1109/access.2025.3581035) by Jonnarth et al. All draw them from a bell
curve; none says that real errors look like that. C\* and TRACE also drove a real robot that located itself by laser.

That errors of equal size can do unequal harm is known from other tasks:

- A simulated robot following a path strayed 0.25 m with fast errors and 0.64 m with a lasting one, both of 0.30 m
  ([Raghavan and Singh](https://arxiv.org/abs/2609.02811)).
- Two trained driving programs lost about ten points more when the disturbances of their steering and speed were correlated than when they were
  independent, at the same nominal strength ([Canevaro et al.](https://arxiv.org/abs/2607.07844)).
- A program that predicts traffic suffered more from independent errors ([Feng et al.](https://arxiv.org/abs/2612.02303)).
- Under water, it mattered how errors in the measured current were spread and whether they lasted ([Jin et al.](https://arxiv.org/abs/2609.26753)).

So the direction depends on the task. Also known: a map that takes in how uncertain the positions are shows "vague obstacles" ([Ghaffari Jadidi et
al.](https://arxiv.org/abs/1701.00925)), and a small error along the way does not make a map consistent ([Gupta et
al.](https://doi.org/10.1109/lra.2026.3762828)).

Other work plans with the error in mind: so that little dirt is left ([Hess et al.](https://doi.org/10.1109/icra.2014.6907682)), by how well a mower
can find its place ([Schirmer et al.](https://doi.org/10.1109/icra.2019.8793969)), or by what it has probably covered ([Rottmann et
al.](https://doi.org/10.1109/ecmr50962.2021.9568847)). Two works come nearest to ours, because they keep the way of driving, add errors and measure
the floor that is covered: [Das et al.](https://doi.org/10.1109/iros.2011.6094695), with robots in parallel lanes, and Rottmann et al. But they change
the _size_ of the errors. We keep the size and change the order. [Kigotho et al.](https://doi.org/10.33012/2022.18219) let the errors of a car that
keeps its lane hang together over 10 seconds, but tried no other time.

We did not find a study that keeps the size of the position errors, changes their order and measures the floor left dirty. We searched arXiv,
Crossref, Semantic Scholar and the web in December 2026. Journals on farming, other languages and most of IEEE's library beyond abstracts are
not covered. Two works that may hold more we could not read in full, besides that of Hess et al.: [Möller et
al.](https://doi.org/10.1016/j.robot.2013.07.011) on cleaning in parallel lanes with large errors of the wheels, and [Bretl and
Hutchinson](https://doi.org/10.1109/icra.2013.6631228) on covering a floor for certain while errors stay bounded.

## Limits

- **Simulated.** The second simulator, [MuJoCo](../bridge/README.md), checks only the body and the laser, and it did not pass the test above.
- **Errors come from outside.** Those of a real robot depend on what it does.
- **One laser, one way of finding one's place,** and planners that we wrote and that share one map. Others will get other numbers.
- **How bad wheels and laser are is our choice,** not measured on a product.
- **Made-up homes,** in which nothing moves.
- **A slip.** We had meant to repair three faults in the report, found during the run, before anybody saw a result. The repair was ready, but
  a command that should have shown something else also printed the main one. No number has changed by it. [More](../study/README.md#the-protocol).
- **Our word.** That the plan is older than the results nobody outside can check: the lock is a commit in our own repository.

## Sources

Read in full unless it says otherwise. "Abstract" means that we have read no more than that, "Extract" that we know the abstract only as a
search result shows it.

### On position errors

- J. Song, S. Gupta: CARE: Cooperative autonomy for resilience and efficiency of robot teams for complete coverage of unknown environments
  under robot failures. _Autonomous Robots_ 44 (2020), 647-671. [doi 10.1007/s10514-019-09870-3](https://doi.org/10.1007/s10514-019-09870-3),
  read as [arXiv:1905.12191](https://arxiv.org/abs/1905.12191).
- Z. Shen, J. P. Wilson, S. Gupta: C\*: A coverage path planning algorithm for unknown environments using rapidly covering graphs. _IEEE
  Transactions on Robotics_ 42 (2026), 1233-1253. [doi 10.1109/tro.2026.3661719](https://doi.org/10.1109/tro.2026.3661719),
  [arXiv:2505.13782](https://arxiv.org/abs/2505.13782).
- Z. Shen et al.: TRACE: Coverage path planning for unknown environments using hierarchical coverage tree. Preprint, 2026.
  [arXiv:2609.21777](https://arxiv.org/abs/2609.21777).
- A. Jonnarth, J. Zhao, M. Felsberg: Learning coverage paths in unknown environments with deep reinforcement learning. _ICML_ 2024.
  [arXiv:2306.16978](https://arxiv.org/abs/2306.16978).
- A. Jonnarth, O. Johansson, J. Zhao, M. Felsberg: Sim-to-real transfer of deep reinforcement learning agents for online coverage path
  planning. _IEEE Access_ 13 (2025), 106883-106905. [doi 10.1109/access.2025.3581035](https://doi.org/10.1109/access.2025.3581035).
- D. Raghavan, A. Singh: Do better imagined rollouts mean better robot control? A controlled study of world-model evaluation under feedback.
  Preprint, 2026. [arXiv:2609.02811](https://arxiv.org/abs/2609.02811).
- A. Canevaro et al.: Shift & Drift: A zero-shot benchmark for generalizable and robust autonomous driving motion planning. Preprint, 2026.
  [arXiv:2607.07844](https://arxiv.org/abs/2607.07844).
- S. Feng, M. Wang, X. Chen, H. Cai: Velocity re-estimation amplifies motion forecasting errors under tracking noise. Preprint, 2026.
  [arXiv:2612.02303](https://arxiv.org/abs/2612.02303).
- L. Jin, Q. Feng, P. Gunnarson, Q. Zhong: Underwater navigation in unsteady flows using measurement histories from a single sensing unit.
  Preprint, 2026. [arXiv:2609.26753](https://arxiv.org/abs/2609.26753). Only the parts on errors.
- M. Ghaffari Jadidi, J. Valls Miro, G. Dissanayake: Warped Gaussian processes occupancy mapping with uncertain inputs. Preprint, 2017.
  [arXiv:1701.00925](https://arxiv.org/abs/1701.00925).
- O. N. Kigotho, J. H. Rife, H. Wassaf: Lane-keeping safety and time correlation of navigation errors. _ION ITM_ 2022, 1329-1342. [doi
  10.33012/2022.18219](https://doi.org/10.33012/2022.18219).
- S. Gupta, N. Trekel, L. Bonerath, C. Stachniss: Improving map consistency in graph-based LiDAR SLAM through information-aware odometry and
  retroactive loop closure. _IEEE Robotics and Automation Letters_ 12(2) (2027), 2129-2136. [doi
  10.1109/lra.2026.3762828](https://doi.org/10.1109/lra.2026.3762828). Abstract.

### On planning for them

- C. Das, A. Becker, T. Bretl: Probably approximately correct coverage for robots with uncertainty. _IROS_ 2011, 1160-1166. [doi
  10.1109/iros.2011.6094695](https://doi.org/10.1109/iros.2011.6094695).
- T. Bretl, S. Hutchinson: Robust coverage by a mobile robot of a planar workspace. _ICRA_ 2013, 4582-4587. [doi
  10.1109/icra.2013.6631228](https://doi.org/10.1109/icra.2013.6631228). Extract.
- R. Möller et al.: Cleaning robot navigation using panoramic views and particle clouds as landmarks. _Robotics and Autonomous Systems_ 61(12) (2013),
  1415-1439. [doi 10.1016/j.robot.2013.07.011](https://doi.org/10.1016/j.robot.2013.07.011). Extract.

- J. Hess, M. Beinhofer, W. Burgard: A probabilistic approach to high-confidence cleaning guarantees for low-cost cleaning robots. _ICRA_
  2014, 5600-5605. [doi 10.1109/icra.2014.6907682](https://doi.org/10.1109/icra.2014.6907682). Extract.
- R. Schirmer, P. Biber, C. Stachniss: Coverage path planning in belief space. _ICRA_ 2019, 7604-7610. [doi
  10.1109/icra.2019.8793969](https://doi.org/10.1109/icra.2019.8793969).
- N. Rottmann, R. Denz, R. Bruder, E. Rueckert: A probabilistic approach for complete coverage path planning with low-cost systems. _ECMR_
  2021, 1-8. [doi 10.1109/ecmr50962.2021.9568847](https://doi.org/10.1109/ecmr50962.2021.9568847).

### Homes and known answers

- M. Deitke et al.: ProcTHOR: Large-scale embodied AI using procedural generation. _NeurIPS_ 2022.
  [arXiv:2206.06994](https://arxiv.org/abs/2206.06994). We use the houses.
- Y. Sokienah, T. A. K. Bouzir, D. Berkouk: Wheelchair-scale reachability in synthetic and digitized homes: A critical-diameter audit of
  residential floor plans. _Buildings_ 16(23) (2026), 4842. [doi 10.3390/buildings16234842](https://doi.org/10.3390/buildings16234842).
