# Your own 3D model instead of a drawn flat

A drawn flat is enough for most things, and the only thing for the walking robot: this page is about the vacuum on the front page. If you have a real
3D model of a place, our robot can drive in that too: add a `model/` folder with a `load.js`, and open the page with `?flat=model`.

```js
// model/load.js
export async function load() {
  return {
    world, // where the robot can drive, see below
    dock, // { at: [x, y], heading: 90, size: [0.24, 0.1] }, metres and degrees
    build // makes the picture
  }
}
```

- **`world`** is a grid seen from above, with one square per `cell` metres (2 cm works well): `{ cell, x0, y0, nx, ny, solid, roomOf, rooms }`.
  `solid[j * nx + i]` is 1 where the robot's body would hit something, `roomOf` holds an index into `rooms`, or -1 outside, and `rooms` is `[{ name: {
en, pl }, m2 }]`. To make it from a mesh, cut the mesh between the floor and the height of the robot and mark every square the cut touches.
- **`build({ cut, onProgress })`** returns `{ group, height }`: a three.js group in metres, Y up, floor at 0, the plan's y along Z, and the
  height of the walls. Pass every material through `cut(material, low)`, so that walls in front of the robot sink to `low` metres.

`src/plan/compile.js` makes the same `world` from a drawing, and `src/view/flat.js` the same `build`. Both are short, start there.
