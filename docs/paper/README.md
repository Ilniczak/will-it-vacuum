# The paper

**[Read it: paper.pdf](paper.pdf)**, ten pages. The same in plainer words is in [the study](../study.md).

Does the order of a robot vacuum's position errors matter for the floor it leaves dirty, or only their size? The paper was written while the
main run of [the study](../../study/README.md) was still going. Nobody had seen more of that run than one figure: how far the main difference
spreads from home to home, which the plan lets it print after 20 homes. Everything in it is simulated.

To build it as it lies here, from [the stored results](../../study/results/README.md) and in the folder that holds `study`:

```sh
mkdir -p study/out && tar -xzf study/results/homes.tgz -C study/out && tar -xzf study/results/added/homes.tgz -C study/out
python3 study/recheck.py study/out/full > recheck.txt    # needs numpy
node docs/paper/build.mjs study/out/full --added study/out/added --recheck recheck.txt
```

That writes `docs/paper/paper.pdf` anew. The text should be the same; the file itself also holds the time at which it was made. Without `--added` or
`--recheck` it becomes another paper: it says that the runs of [study/added.json](../../study/added.json) are announced and not reported yet, or
that the verdicts have not been calculated a second time. As long as `push-limit` or `patient` is missing, the abstract says so and the claim
does not stand without a restriction. A try with the development homes has its own name, `paper-exploratory.pdf`, and says on every page what it is:

```sh
node docs/paper/build.mjs study/out/quick --exploratory
```

It takes a few seconds and needs Node 20.12 or newer, `pdflatex` with `bibtex`, and `rsvg-convert`. On Debian or Ubuntu:

```sh
apt install texlive-latex-recommended texlive-fonts-recommended texlive-publishers librsvg2-bin
```

Without `--exploratory` it takes nothing but the results of a complete main run under the seal that the paper names, and says what is wrong
otherwise. Run it where no sealed file has changed: it computes with the functions of the study, and it compares every figure it can with
`results.json`.

| File               |                                                                                                           |
| ------------------ | --------------------------------------------------------------------------------------------------------- |
| `paper.tex`        | the text, with a sentence for every way the study can come out                                            |
| `numbers.mjs`      | takes every number, table and verdict from the results and writes them to `build/`                        |
| `figures.mjs`      | draws the three figures for print                                                                         |
| `numbers.test.js`  | tries all that on invented results; part of `npm test`                                                    |
| `development.json` | the `results.json` of the ten development homes, seen before the plan was sealed: the table "Seen before" |
| `references.bib`   | what is cited; a note in square brackets says where we have read less than the work                       |

**No measured number is typed into the text.** `\val{main.long}` stands for a number, `\when{H8=holds}{…}` for a sentence that appears only if
that came out, `\rows{plan}` for the rows of a table. Which answers there are is listed at the top of `numbers.mjs`. A hypothesis that fails
gets the sentence that the plan has for it. What weakens the claim, `\riders`, stands in the abstract and in the discussion; only if nothing of
that came out (`firm=yes`) may the claim be made without a word beside it.

If the first home of the list has crashed twice, there is no picture of one home (`maps=missing`): only that home has its maps in the results. A stage
that is only half there is left out as a whole, as in the report of the run.

## The added runs

`study/added.json` says what was found while the main run was going, what the three added runs are, and what we write for either answer. The paper
keeps to that:

| If                                                                        | then                                                                                                            |
| ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `push-limit` or `patient` is not there                                    | the abstract says that the added runs which ask what our robot's limits do are not all reported (`awaited=yes`) |
| without the limit on pushes the interval does not lie above 0             | the abstract says that the main claim was seen only in a robot that gives up after 8 pushes (`limit=with`)      |
| the same with the patient robot                                           | the abstract says that shuffled errors cost more only in a robot that gives up (`patience=with`)                |
| it is gone without that limit and there again in the patient robot        | the abstract says that we cannot say what it hangs on (`riddle=yes`)                                            |
| one of the two means is more than 1 point from that of the main run       | it stands beside H8 in the abstract, the text, both tables and the figure (`limit parts=yes`)                   |
| the same in the ProcTHOR houses, without the limit on pushes              | the same is said of H8h, in the same places (`houses limit`)                                                    |
| the pairs behind the filter or with the map that knows come out otherwise | the section on the added runs names them with both numbers (`limit rest=others`)                                |
| the patient robot leaves more floor than the other, in either order       | that is said of this order (`tired own`, `tired shuffled`)                                                      |
| H8 fails, and in an added run the interval lies above 0                   | the abstract says that this does not bring the claim back (`back=yes`)                                          |
| runs that the main run has, too, came out otherwise                       | there is no paper before `unlike` in `ADDED` says why, and then the results begin with it                       |
| a run could not be finished                                               | `broken` in `ADDED` says which, and why, and the paper says it                                                  |

None of them decides a hypothesis. A folder is refused if a run in it is not marked as added, not made by the code that `ADDED` at the top of
`numbers.mjs` names (the sealed code with the changes of `added.json` and no others), not through, made in other homes than the main run, or if
a run is missing in a home. What `added.json` says is held fast there as well, by its checksum. `--added` with `--exploratory` takes
the folders that `study/added.mjs <name> --homes ...` makes.

`--recheck` takes the sentence "too close to call" from what `study/recheck.py` has printed. It draws every verdict forty times; if one of the
forty says something else, the verdict by the plan stays and the paper says beside it that it is too close to call. That is stricter than the
exit code of `recheck.py`, which looks at one other draw. Where its own verdict is another one than the plan's, the paper names the hypothesis.
If the two calculations do not agree, or are not about the same run, there is no paper.

## If a mistake is found in the study

The plan allows a second seal. `node study/run.mjs --freeze` makes it, and `SEALS` at the top of `numbers.mjs` gets a second entry: its commit,
day and checksums, the checksums that the changed files had before (`was`), those that `study/added.mjs` gives the added runs under it (`added`),
and half a sentence on what was wrong (`why`). The paper then names both seals, and says of the three faults in the report that they are those. The
results of the first run have to be published as well; that sentence is written by hand.

If the second seal changes only the report, the main run is told again (`study/run.mjs` does that) and the added runs stay as they are, with the
checksums in `ADDED`. If it changes the robot, the added runs run again, too, and get new ones.

`recheck.py` compares the files with the seal beside it, and knows the first seal by name (`FIRST`), because what the second one changed only writes
the report. If a second seal ever changes the robot, `FIRST` has to go: then files of the first seal no longer belong to the plan.

## Changed after the results were seen

The sentences for every outcome were written before. These were changed or added afterwards, and nothing else. No verdict and no number of the
plan changed by it.

With the results:

- Section IV-A says when the second seal was set, and that the result of H8 had been seen by a slip before that.
- Section V says that `recheck.py` first took three runs for faulty, why that was wrong, and that its limit was lowered after the run.
- Section VIII says where the results of the single homes are, which stages the paper leaves out, and how long the run took: 12 hours on four
  threads. The estimate was 30 hours of one core.

After three readers, [AI agents all of them](../who-did-what.md), had held the paper against the files of the single homes:

- The abstract and Section I say that shuffled errors are like "noise that is drawn anew at every look". Before, it was "the noise that
  simulations add"; but three of the five papers do not say how often they draw theirs. Section I also points to this list.
- Section V-B gives what the jumps between blocks cost in the ProcTHOR houses, too. It is more there.
- Section V-B has a paragraph on where the harm is done: errors in the steering alone, with a true map (stage 5), and a finished way driven again
  with errors put in (stage 11). There fast errors do not cost more than slow ones, and the paper had said nothing of it.
- Section V-C said that "most of the difference lies along edges", by a rule that asks for more than half. It is 51 %. Now the share is given, what
  it is without the robots that gave up, and what it is in the ProcTHOR houses. The explanation in Section VI is only for that part.
- Section V-D says how many robots of the two simpler planners gave up, and what is left of the difference without them. It names the tests that
  did not hold, and that each turns if one home is left out. They stood only in Table VII.
- Section VII says that the check in MuJoCo did not pass, with all three numbers.
- The note under Table VII said that H7 shows the condition nearest to failing. It shows the one with the largest difference, and that one passed.

After the added runs were in, and five more such readers, one of them in the part of a referee, had gone through it:

- The abstract says "on average", and gives all three differences and that of the ProcTHOR houses without the robots that gave up. It had given the
  first only, and said of the houses that these robots move the mean "by more than a point". They move it by nine. The same in Section VI.
- Section V-A says the same of the second and the third robot and how many of each gave up, how big the recorded errors were and from where to
  where, and what the difference is in homes with small ones. The hits of the map that knows were "more than twice" as many; now it says 19 and
  9 times.
- Section V-B says what the rows of Table V keep and count, and that two of them keep all homes and so repeat the main result. It had said that more
  than half of what fast errors cost comes by way of the map. That holds for 54 of 60 homes, and for the mean it is not decided.
- Section V-D says which houses are left without the robots that gave up, what the filter and the map that knows give without them, why H4 fails
  although its interval lies under 1 point, and what happened in the home on which it hangs. The note under Table VII says how H4 is judged.
- Section VI gives the share of the edges in the ProcTHOR houses beside that in ours.
- Section VII says that many robots gave up because the 90 minutes ran out, how many, and that this limit was not changed in the added runs.
- Section I says what the "one look" printed, Section III-C how big the homes are, Section IV-B what a pocket is, and Section IV-C what H2 asks and
  where the answers to H2 and H5 are: only in the stored results. Section V says where the first report is.
- Fig. 1 names the walls and the width of the home. A heading in Fig. 3 was shortened. Table VIII explains only the marks that it has.
- Section II says what the works on planning under error and on errors of equal size do, after nine papers were read in full. It had said that they
  all plan for the error, and had named two of them as unread. Section III-B says that the ProcTHOR houses come from a program too, and what we
  changed in them. Section III-A says what in our matcher is not from the work that it cites.
- The author's full name, a note on the first page and the section "Who Did What" were added, and the address in Section VIII is the public one. The
  project has a new name since, so that section says what `flatbot` means in the code and the results.

## Before it is submitted

- `push-limit` and `patient` are in it. If one of them could not be finished, `broken` says so.
- The spread that it gives for the one look is the one in `log.txt` of the main run.
- If a sentence of `paper.tex` is changed after somebody has seen a result, it is added to the list above, to which Section I points.
- Somebody reads the works still marked in `references.bib` and takes the notes away, or the citations. The first are Möller et al. 2013, Bretl and
  Hutchinson 2013 and Hess et al. 2014: if one of them holds this comparison, "we did not find" is wrong. Kigotho et al. 2022 and Das et al. 2011
  have been read and do not hold it.
- If the seal was given to somebody outside who dates it, "is our word" in Section IV-A becomes a link to that.
- The count of papers on arXiv is repeated, with its new date.
- The authors of the five papers that add noise to the position get to see what is said about them.
