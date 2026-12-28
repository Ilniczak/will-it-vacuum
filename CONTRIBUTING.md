# Contributing

There is nothing to install and nothing to build. You need Node 20.12 or newer.

```bash
npm start
```

Open http://localhost:4173, change a file, reload the page. If that port is taken: `PORT=4174 npm start`.

```bash
npm test
```

That takes a few minutes.

## Three things that are easy to add

### A flat

1. Draw it on the [Draw a flat](draw.html) page, press "Export" and take "Plan (JSON)".
2. Put the file in `plans/` and add its name to `FLATS` in `src/flats.js`.
3. Run `npm test`. It checks that the robot can clean the flat and get home.

Please make it up, or use your own home. Do not redraw somebody else's floor plan.

### A brain

A brain is one file in `src/brains/`:

```js
// Goes straight until something is in the way, then picks a new direction.
export default function* bounce(robot) {
  while (true) {
    yield* robot.forward()
    yield* robot.turn(90 + 180 * robot.random())
  }
}
```

Try it in the arena first, or from the command line:

```bash
node tools/bench.mjs --brain my-brain.js --brains greedy,flatbot --flats studio --luck 7    # one flat, some seconds
node tools/bench.mjs --brain my-brain.js                                                    # all brains in all flats, takes minutes
```

`flatbot` is the one that the arena calls "Our robot". Everything a brain may use is in `src/brains/pilot.js`. Put the table that `bench` prints into
your pull request.

### A piece of furniture

Add it to the catalogue in `src/plan/furniture.js`: its name in both languages, its size, its height, and how it stands on the floor. That is
enough for the robot and the editor. `npm test` then names what is still missing: how it looks in the picture (`src/view/shapes.js`), what it is
made of in a simulator (`src/plan/export/shapes.js`), and its line in `plan.schema.json` and `docs/plan-format.md`. A symbol of its own on the
floor plan (`src/editor/symbols.js`) is nice to have.

## House rules

- No dependencies and no build step. That is a feature.
- The robot's brain may use only what the robot could know. It never looks at the plan, with one exception: the numbers of the rooms on its map come
  from there.
- Say what is simplified. If something is a shortcut, write it in the README.
- Small files, plain names, and comments that explain why.
- Text on the pages is short and plain, in English and in Polish. If you do not speak one of them, write the other and say so.
- Format with `npx prettier@3 --write .`
