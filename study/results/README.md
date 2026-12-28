# What the main run gave

Everything here is simulated. [docs/study.md](../../docs/study.md) says in plain words what came out; this folder is for looking things up.
In these files our robot is called `flatbot`, the former name of the project: they were written with it, so we left it.

| File                                 |                                                                                                                                                       |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`results.md`](results.md)           | the report: every hypothesis with its verdict, every condition, every home of the main question                                                       |
| [`results.json`](results.json)       | the same numbers for a program                                                                                                                        |
| [`recheck.txt`](recheck.txt) | the second calculation, by `study/recheck.py`, after [one change in it](../README.md#a-second-calculation-and-a-look-at-the-big-losses) |
| [`first-report.md`](first-report.md) | the report as the first seal wrote it, before [three faults in it](../README.md#the-protocol) were repaired. No number that stands in it has changed; the repaired one adds medians and says more exactly how many homes a table or a figure shows. The figures you see in it are the repaired ones |
| `homes.tgz`                          | 1322 files, one for every piece of the run: what each robot in each home did, how much it left dirty and why, and how wrong it was. 3 MB, 20 unpacked |
| `log.txt`                            | when each piece was done, and the one figure that was printed on the way. The path of the folder has been shortened in it                             |

To calculate everything again without driving a robot, from the folder that holds `study`:

```sh
mkdir -p study/out && tar -xzf study/results/homes.tgz -C study/out
python3 study/recheck.py study/out/full
node study/run.mjs --full --report
diff study/out/full/results.json study/results/results.json
```

The second line needs numpy, takes some seconds and should end with "Every verdict is the same". The third takes about a minute. It needs
MuJoCo (`pip install mujoco`; name the Python in `FLATBOT_PYTHON` if it is not `python3`) and the ProcTHOR houses, 12 MB, which it fetches on
first use. Without MuJoCo one test is left out, and the last line shows differences; then unpack `homes.tgz` again before you build
[the paper](../../docs/paper/README.md), which needs all tests. With both it should show none.

Do not leave out `--report`: without it the whole run begins again, 12 hours on four threads. If you do drive it again, unpack ours into another
folder and compare the two with `diff -r -I '"code":'`. Every file names the code that made it, and ours were made under
[the first seal](../README.md#the-protocol). Nothing else in the files of the homes should differ.

The runs that were added to the plan are in [`added/`](added/README.md).

Every figure in `results.md` has its title and a description inside the SVG.

The names of the homes: `gen:1001` to `gen:1120` are flats that `study/worlds.js` makes from that number, `procthor-val:0` and so on are houses of
[ProcTHOR-10K](https://github.com/allenai/procthor-10k) (Copyright Allen Institute for AI, [Apache 2.0](../homes/LICENSE-ProcTHOR.txt)), counted as in
its validation split. `homes.tgz` and one figure hold simplified floor plans of some of them, drawn by our program;
[what we changed](../../docs/homes.md) stands in the guide to the homes.
