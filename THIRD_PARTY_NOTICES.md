# Third-party notices

There are no dependencies to install. Everything here, the flats in `plans/` and the shapes of the furniture included, was made for this
project and is under the [MIT licence](LICENSE), except what this page lists.

## In this repository

The pages use two things made by others. three.js is unchanged, the fonts are cut down to the letters of European languages (WOFF2):

| What                                                                        | Where           | Licence                                        |
| --------------------------------------------------------------------------- | --------------- | ---------------------------------------------- |
| [three.js](https://github.com/mrdoob/three.js) r183 and some of its add-ons | `vendor/three/` | MIT, see `vendor/three/LICENSE`                |
| [Barlow and Barlow Semi Condensed](https://github.com/jpt/barlow)           | `fonts/`        | SIL Open Font License 1.1, see `fonts/OFL.txt` |

The study, which the pages do not use, has some homes and tables of others, changed by us:

| What                                                                                                                                                                                                                                        | Where                                                                                                                                                                                                                                                                            | Licence                                                                    |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| three houses of [ProcTHOR-10K](https://github.com/allenai/procthor-10k), with the sizes of their furniture from the asset database of [ProcTHOR](https://github.com/allenai/procthor). Deitke et al. 2022. Copyright Allen Institute for AI | `study/homes/samples/`, turned into plans. Every file says what was changed. Also simplified floor plans of validation houses, drawn by this program, in `study/results/homes.tgz` and `study/results/figures/e3-example.svg`; the changes are in [docs/homes.md](docs/homes.md) | Apache License 2.0, the full text is in `study/homes/LICENSE-ProcTHOR.txt` |
| three tables from the deposit of [Sokienah, Bouzir and Berkouk 2026](https://doi.org/10.5281/zenodo.24377545)                                                                                                                               | `study/homes/lists/published.json`, cut down to a few columns                                                                                                                                                                                                                    | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)                  |

Neither of the two ProcTHOR repositories has a `NOTICE` file.

## Not in this repository, but measured

The tools fetch these from where their makers put them. What is here are lists of ids in `study/homes/lists/` and figures in `docs/` and
`study/`:

| What                                                                                                                                                                                                                                                       | Licence                                                                        |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| the other houses of ProcTHOR-10K                                                                                                                                                                                                                           | Apache License 2.0                                                             |
| [Swiss Dwellings 3.0.0](https://doi.org/10.5281/zenodo.7788422), Standfest et al. 2022, Archilyse AG. The full citation is in [docs/homes.md](docs/homes.md)                                                                                               | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)                      |
| the extract of 80 of those flats in [frontier-fly](https://github.com/alexnieves-cs/frontier-fly) by alexnieves-cs                                                                                                                                         | MIT for the project, CC BY 4.0 for the flats                                   |
| trajectories of drones, a car and a hand-held camera, from [rpg_trajectory_evaluation](https://github.com/uzh-rpg/rpg_trajectory_evaluation) and [evo](https://github.com/MichaelGrupp/evo). `study/real.json` names the data sets they were recorded with | those of the two projects and of the data sets; only our measurements are here |
| speeds of wheeled robots under motion capture, UTIAS MR.CLAM, Leung et al. 2011                                                                                                                                                                            | those of the data set; only one fitted number is here, in `src/noise.js`       |

Names of products and companies belong to their owners. This project is not connected with any of them.
