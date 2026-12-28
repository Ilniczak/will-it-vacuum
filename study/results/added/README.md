# What the added runs gave

Everything here is simulated. These three runs are not part of the sealed plan and decide none of its tests. While the main run was going and
before anybody had opened a result of it, [`study/added.json`](../../added.json) said why they were added, what is changed in the robot for them,
and what we would write for either answer. [The study's guide](../../README.md#runs-added-later) has it in plain words.

Points of floor that shuffled errors cost more than the same errors in their own order, for the robot that believes every position. In brackets the
95 % interval, then the middle home:

| Run                             | What is different                                                | 120 generated homes | Middle | 60 ProcTHOR houses | Middle |
| ------------------------------- | ---------------------------------------------------------------- | ------------------: | -----: | -----------------: | -----: |
| the main run                    | goes home after 8 pushes through narrow places, or 10 looks around |   8.4 (7.0 to 10.4) |    5.9 | 13.1 (9.5 to 18.6) |    5.8 |
| [`push-limit`](push-limit/)     | no limit on pushes                                               |    7.8 (6.6 to 9.8) |    5.7 | 13.2 (9.5 to 18.7) |    5.9 |
| [`patient`](patient/)           | no limit on pushes, and up to 40 looks around                    |    7.7 (6.5 to 9.5) |    5.6 |         not driven |      – |

`push-limit` also drove the other two robots. In our homes shuffled errors cost 4.5 points more there with the map that knows (2.6 in the middle),
where the main run gave 5.4 (2.8), and behind the filter it stays the other way round: −1.2 (−1.0), where the main run gave −1.5 (−1.1).

[`houses-known`](houses-known/) asks something else: does it help in the ProcTHOR houses, too, if the map knows how big the errors are? The robot is
the one of the main run. With that map shuffled errors cost 11.0 points more there (7.1 to 16.6), 3.9 in the middle house, against 13.1 and 5.8
without it. Its other 480 runs were in the main run as well, and every one came out the same to the last digit.

In each folder:

| File                    |                                                                                                           |
| ----------------------- | --------------------------------------------------------------------------------------------------------- |
| `beside.md`             | the added run beside the main one, their difference taken home by home, and how many robots gave up       |
| `results.md`, `figures` | the report of this run alone. It was written under the first seal and has the [three faults](../../README.md#the-protocol) that were later repaired; none of them touches a number |
| `results.json`          | the same numbers for a program                                                                            |
| `log.txt`               | when each piece was done. The path of the folder has been shortened in it                                 |

What each robot did in each home is in `homes.tgz`. To calculate the first file again without driving a robot, unpack it beside
[the main run](../README.md), from the folder that holds `study`:

```sh
mkdir -p study/out && tar -xzf study/results/homes.tgz -C study/out && tar -xzf study/results/added/homes.tgz -C study/out
node study/added.mjs --beside study/out/full study/out/added/push-limit | diff - study/results/added/push-limit/beside.md
```

No answer means no difference. To drive such a run again: `node study/added.mjs push-limit`. On four threads they took 113, 35 and 38 minutes. The
files then name another code, see [the main run](../README.md), but `beside.md` should come out the same.
