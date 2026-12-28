# Homes that were not made for our robot

A robot that is only tried in flats drawn for it proves little. So our robot can also drive in homes others have made: ProcTHOR houses, made
up by a program and furnished, and Swiss flats that were built, without furniture. And the generator has a study mode that knows nothing
about robots. This page says where all that comes from, what is done to it, how close the made-up flats come to built ones, and whether
this program says the same about a house as somebody else's.

```sh
node tools/procthor.mjs plan 4 33 --out houses    # houses as plans, for the editor and for `tools/export.mjs`
node tools/procthor.mjs flat 4 --out houses       # with the measures of the source
node tools/swiss.mjs flat 3 --out flats
```

The files are fetched on first use, from addresses that name a commit, and checked by SHA-256 (`study/homes/fetch.js`). They stay in
`study/homes/raw/` or in the folder named by `FLATBOT_HOMES` and are not part of this repository.

## Where they come from

|                 | ProcTHOR-10K                                                                                                      | Swiss Dwellings 3.0.0                                                         |
| --------------- | ----------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Made by         | Deitke et al. 2022, Allen Institute for AI                                                                        | Standfest et al. 2022, Archilyse AG                                           |
| What            | houses made by a program, with furniture                                                                          | flats that were built, from the architects' drawings, without loose furniture |
| Used here       | the 1000 test houses, less 213 that have a single room                                                            | 80 flats, all of them                                                         |
| Fetched from    | `allenai/procthor-10k` and, for the sizes of things, `allenai/procthor`                                           | the extract of 80 flats in the MIT project `alexnieves-cs/frontier-fly`       |
| Licence         | Apache 2.0                                                                                                        | CC BY 4.0                                                                     |
| Licence checked | both repositories have the text as `LICENSE`, neither has a `NOTICE`                                              | stated in the extract's own file and in the record at Zenodo                  |
| Shipped here    | three test houses as plans, in `study/homes/samples/`, and drawings of some validation houses in `study/results/` | nothing but the list of ids and the figures below                             |

A home can be used if it has two rooms or more, no hole in the outer walls, and a place for the dock. `study/homes/lists/` names every home,
those that cannot be used with the reason. The attribution, the licence and the list of changes stand under `source` in the file of every
house, and `check()` keeps them with the plan in the editor, in links and in the JSON export.

The ProcTHOR validation split is kept for the main run of the study. The code refuses to open it unless told that this is the main run, and
the rules were written without having seen it.

Swiss Dwellings is cited as: M. Standfest, M. Franzen, Y. Schröder, L. Gonzalez Medina, Y. Villanueva Hernandez, J. H. Buck, Y.-L. Tan, M.
Niedzwiecka and R. Colmegna, _Swiss Dwellings: A large dataset of apartment models including aggregated geolocation-based simulation results
covering viewshed, natural light, traffic noise, centrality and geometric analysis_, version 3.0.0, Zenodo, 2022, doi
10.5281/zenodo.7788422.

## What is done to them

Both come out as a _flat_, what `expand()` makes of a plan, but with the measures of the source: walls as thick as they are, rooms of any
shape. `worldOf()` in `study/homes/flat.js` turns one into a world to drive in.

**ProcTHOR.** Rooms, doorways and the box around every thing are taken over to the millimetre. Not in the source, and decided here:

- Walls have no thickness there. They get 1 cm.
- Nothing says how much space is under a thing. Chairs, stools, tables and desks get four legs, everything else goes down to the floor.
- A thing is the box around it. A counter that goes round a corner fills the whole corner, which costs floor.
- What hangs more than 12 cm above the floor is left out: pictures, and televisions, which stand on other furniture.
- Doors inside are open, the front door is shut.

As a **plan** such a house gets walls of 12 cm, so its rooms lose 6 cm on every side and furniture moves out of the walls. That is right for
looking at a house, editing it and exporting it; numbers about robots should come from the flat itself.

**Swiss flats.** Outlines of walls become slabs, as thick and as slanted as they are. Doors between two rooms are open; those that lead out
of the flat are shut, and so is whatever leads to a balcony. There is no plan of them: a plan has two thicknesses of wall, a building has
many.

## The study mode of the generator

`generate(seed)` is kind to robots on purpose. Furniture keeps clear of gaps that only a robot minds, a room where it gets stuck is
furnished again, and in about one flat in five a gap is planted that no robot gets through. That makes a good demo and a bad experiment.
`generate(seed, { study: true })` does none of this. Its rules are about people only: doors open, there is floor to stand on before
cupboards, beds and basins, and a person can walk to all of these from the front door. The dock comes last, wherever the furniture has left
a place for it that is in nobody's way. A draft that has no such place is thrown away, which is the one thing a robot still has a say in.

| Parameter | Usual value                    | Meaning, in centimetres                                                                        |
| --------- | ------------------------------ | ---------------------------------------------------------------------------------------------- |
| `chairs`  | `[0, 60]`                      | how far chairs stand pulled out; half of them in the first quarter of the range                |
| `off`     | `[0, 15]`                      | how far loose furniture stands off the wall it was pushed against, spread in the same way      |
| `doors`   | 80 to 97, small rooms 65 to 93 | two lists of widths, `{ room, small }`, each width as likely as the next                       |
| `person`  | `45`                           | how wide somebody is who walks round the furniture; chairs do not count, one pushes them aside |

`chairs` and `off` are guesses. We found no open measurement of either, so a study has to vary them.

## How close the made-up flats come

```sh
node study/homes/compare.mjs
```

| Middle value, and D           | Swiss flats |  study mode | default mode |    ProcTHOR |
| ----------------------------- | ----------: | ----------: | -----------: | ----------: |
| home, m²                      |        73.6 | 76.0 (0.20) |  65.6 (0.25) | 97.1 (0.37) |
| rooms per home                |        6.00 | 6.00 (0.20) |  6.00 (0.20) | 3.00 (0.67) |
| doors per home                |        5.00 | 4.00 (0.23) |  4.00 (0.30) | 2.00 (0.66) |
| door width, m                 |        0.82 | 0.86 (0.28) |  0.85 (0.28) | 1.99 (0.96) |
| living room, m²               |        26.9 | 24.3 (0.27) |  22.0 (0.31) | 39.7 (0.40) |
| living room, short side, m    |        4.10 | 4.28 (0.31) |  4.12 (0.22) | 4.36 (0.34) |
| bedroom, m²                   |        14.1 | 13.5 (0.16) |  11.9 (0.45) | 31.6 (0.89) |
| kitchen, m²                   |        7.42 | 8.84 (0.50) |  9.19 (0.52) | 29.3 (0.93) |
| bathroom or toilet, m²        |        3.93 | 3.83 (0.11) |  3.85 (0.14) | 15.6 (0.90) |
| hall, m²                      |        7.54 | 11.4 (0.34) |  10.5 (0.29) |             |
| floor under furniture, %      |             |        28.9 |         29.2 |        18.5 |
| pieces of furniture per 10 m² |             |        4.06 |         4.05 |        2.11 |
| gaps under 1.2 m per 10 m²    |             |        10.2 |         6.80 |        4.38 |

60 Swiss flats, 200 made-up flats of each mode and 200 ProcTHOR houses. In brackets D, the Kolmogorov-Smirnov distance to the Swiss flats: 0
if the two are spread alike, 1 if they do not even overlap. Up to 0.2 can be chance, for doors 0.1, for bedrooms 0.15. The command prints
all sizes, with their spread.

| Gaps per 100 pieces of furniture           | study mode | default mode | ProcTHOR |
| ------------------------------------------ | ---------: | -----------: | -------: |
| 0 to 4 cm, touching or nearly              |       29.8 |          3.8 |    103.9 |
| 4 to 16 cm                                 |       47.7 |          7.4 |     10.1 |
| 44 to 48 cm, which the default mode avoids |        5.5 |          2.5 |      3.1 |
| 48 to 52 cm, which it does not             |        5.1 |          6.7 |      3.5 |

What it says:

- **Closer than the default** in the size of flats, living rooms and above all bedrooms.
- **Still off.** Halls are half as big again as they should be. Kitchens are too big. There is a door too few, and doors are 4 cm too wide:
  the 20 flats they were set by happened to have wider ones than the other 60, and what was set stays set. The short side of living rooms
  fits worse than in the default mode, not better.
- **ProcTHOR houses are no flats.** Their bedrooms are more than twice as big, their inner doors 1 or 2 m wide, and there are no halls. They
  are good for comparing robots, not for saying how much of a home a robot reaches.
- **Furniture cannot be checked** against the Swiss flats, which have none. Between the two sets that have some, the study mode puts twice
  as many things on the same floor as ProcTHOR, and many more 4 to 16 cm apart, which is what `off` does. In ProcTHOR things that are close
  mostly touch.
- **The step at 48 cm is gone.** The default mode puts things at least 48 cm apart or close together, so that a robot gets through or has
  nothing to look for. The study mode does not, and has about as many gaps just below 48 cm as just above, like ProcTHOR.

Room sizes and door widths of the study mode were set by hand on the 20 flats that the extract calls "dev" and on seeds 1 to 300. The table
is about the other 60 and seeds 2001 to 2200, which had no part in it. The 60 are not quite untouched: a pilot had measured all 80 before.

## Against published answers

Sokienah, Bouzir and Berkouk (Buildings 16(23), 4842, 2026) asked in how many of the same 787 houses a wheelchair gets from the front door
to a room of every kind. Their deposit (doi 10.5281/zenodo.24377545, CC BY 4.0) has the answer for every single house, once on squares of 2
cm and for the two larger sizes also between the exact shapes. `study/homes/lists/published.json` is what we took from it. This asks our
program the same, with every thing as a solid box unless it says otherwise:

```sh
node study/homes/reach.mjs --ways --squares 0.01
```

| Houses in which a disc reaches every kind of room, % | 0.4 m | 0.76 m | 0.915 m |
| ---------------------------------------------------- | ----: | -----: | ------: |
| published, exact shapes                              |       |   87.0 |    75.9 |
| published, squares of 2 cm                           |  99.4 |   87.0 |    74.7 |
| ours, the disc starts where theirs does              |  99.4 |   87.0 |    75.6 |
| ours, the disc comes in through the open door        |  99.5 |   88.3 |    76.1 |
| the same on squares of 1 cm                          |  99.5 |   87.4 |    74.7 |
| through the open door, chairs and tables on legs     |  99.9 |   90.9 |    79.4 |
| through the open door, walls and doors only          | 100.0 |  100.0 |   100.0 |

- **Like goes with like.** Our program measures between the shapes, so its rows belong beside the exact row, and the row on squares beside the
  one on squares, though there the disc starts elsewhere.
- **House by house, 782 of 787 come out the same** at all three sizes when the disc starts where theirs does: inside, at the place nearest
  to the shut front door, no more than 80 cm away, between walls 8 cm thick. Of the other five, two are about a baseball bat: their rule
  counts one that lies on a table as standing on the floor (house 193), and takes one that has fallen over as if it stood (826). In the
  other three our widest way is less than a millimetre too narrow for the disc (354, 506, 829).
- **We wrote that rule down after reading their paper and their code.** So this is a check of our geometry, not an answer given
  without knowing theirs. `study/e0.js` repeats it before the study runs, and with more than ten different houses nothing else runs.
- **Where the disc starts decides some houses.** Our program lets it come in through the open front door, so that a thing right behind the door
  is in its way. That is another question, and it has another answer in 35 houses. The start was put there with the published shares known,
  after a second program had disagreed with our first count (99.5, 89.3 and 78.4).
- Squares of 1 cm can take a gap for a centimetre or two narrower than it is, seldom for wider.
