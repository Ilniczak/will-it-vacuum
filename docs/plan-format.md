# The plan format

A flat is one JSON file: rooms, openings, furniture. `check()` in `src/plan/plan.js` reads it, [`plan.schema.json`](../plan.schema.json)
describes it for editors and other programs, and `plans/` has four flats to look at. Save this one as `flat.json` and open it with "Open a
file" on the drawing page.

```
[0,0]----> x                                            [7,0]
  +---------==== window ===-----------+-------------------+
  |                                                       |
| |........                                               E   E  front door
| |........                                  Hall         E
v |........      Living room                              E
y |..sofa..                           |                   |
  |........                           +-- door -----------+ [7,1.8]
  |........                           |                   |
  |........                           |     Bathroom      |
  |                                   |                   |
  |         .....counter......        |             ..wc..|
  |         ..................        |             ......|
  +-----------------------------------+-------------------+
[0,4]                              [4.5,4]              [7,4]
```

```json
{
  "flatbot": 1,
  "name": "Small flat",
  "rooms": [
    { "name": "Living room", "floor": "oak", "rects": [[0, 0, 4.5, 4]] },
    { "name": "Hall", "floor": "tile", "rects": [[4.5, 0, 7, 1.8]] },
    { "name": "Bathroom", "floor": "tile", "rects": [[4.5, 1.8, 7, 4]] }
  ],
  "openings": [
    { "kind": "window", "at": [2.2, 0], "w": 1.8 },
    { "kind": "passage", "at": [4.5, 0.9], "w": 1 },
    { "kind": "door", "at": [5.2, 1.8], "w": 0.8 },
    { "kind": "entry", "at": [7, 0.9] }
  ],
  "furniture": [
    { "type": "sofa", "at": [0.55, 1.8], "rot": 270 },
    { "type": "coffeeTable", "at": [1.75, 1.8], "rot": 90 },
    { "type": "counter", "at": [2.4, 3.62], "rot": 180 },
    { "type": "toilet", "at": [6.6, 3.6], "rot": 180 },
    { "type": "washbasin", "at": [6.7, 2.4], "rot": 90 }
  ]
}
```

**Metres, x to the right, y down the page.** Decimals to the millimetre.

- **Rooms** are rectangles `[x0, y0, x1, y1]`, several that touch for an L-shaped room. They run to the _middle_ of the wall between them, so
  neighbours share an edge and nobody draws a wall: walls between rooms come out 12 cm thick, outer ones 30 cm. Inside, a room is 6 cm
  smaller on every side. Floors: `oak`, `walnut`, `tile`, `stone`, `concrete`, `carpet`.
- **Openings** are `door`, `passage` (no door), `window` and `entry` (the front door). `at` is the middle of the opening, on the shared edge or
  within 40 cm of it. `w` is the width, `sill` and `head` the bottom and top above the floor. A door has its hinges on the left or upper end;
  `"hinge": "end"` moves them to the other one. It opens down or to the left; `"side": -1` turns that round.
- **Furniture** has `at`, the middle of the piece, and `rot`, degrees clockwise. At 0 its back is up the page, at 90 to the right, at 180 down,
  at 270 to the left. `size` is `[width along the back, depth]` if the usual one is wrong, `under` the free height below it (this decides
  whether a robot fits), `color` something like `"#b9664a"`.
- **Walls** are only for what is left: pillars, half walls, slanted ones. `{ "from": [x, y], "to": [x, y], "t": 0.12 }`
- **Dock**: `{ "at": [x, y], "heading": 90 }`, where `heading` is the way the robot drives out: 0 right, 90 down, 180 left, 270 up. Without it
  the dock finds its own place.
- **Source** says whose work a flat is, if it is not yours: `{ "name", "house", "url", "license", "attribution", "changes" }`, all of them texts
  and none of them needed. It stays with the plan in the editor, in links and in saved files.
- **Names** are a text, or `{ "en": "Hall", "pl": "Hol" }`. `height` is floor to ceiling, 2.6 if you say nothing.

Only `flatbot` and `rooms` have to be there. `flatbot` is the version of the format, and is called that after the project's former name.
Limits: 60 m each way, 60 rooms, 200 openings, 400 pieces of furniture.

## From a photo or a description

Paste this into any chat assistant, together with a picture of the floor plan or a few sentences about the flat. Save the answer as
`flat.json` and open it. Look it over against the picture: sizes read from a photo are guesses.

```text
Turn the flat I give you into one JSON object in the format below. Answer with the JSON only, no comments in it.

{ "flatbot": 1, "name": "...", "height": 2.6,
  "rooms": [{ "name": "Kitchen", "floor": "tile", "rects": [[x0, y0, x1, y1]] }],
  "openings": [{ "kind": "door", "at": [x, y], "w": 0.85 }],
  "furniture": [{ "type": "sofa", "at": [x, y], "rot": 0 }] }

Coordinates: metres, x to the right, y DOWN the page, [0, 0] in the top left corner of the flat. Round to 0.01.
Rooms: rectangles from the middle of one wall to the middle of the next. Neighbours share an edge exactly, with the same number on both
sides: no gaps, no overlaps. An L-shaped room is two rectangles in one "rects". If the picture gives the inside size of a room, add 0.12
to each side. Do not list walls, they make themselves.
floor: oak, walnut, tile, stone, concrete or carpet.
Openings: kind is door, passage (a gap without a door), window or entry (the front door, exactly one). "at" is the middle of the opening
and lies exactly on an edge of a room: doors and passages on an edge two rooms share, windows and the entry on an outer edge. Every room
can be reached. "w" is the width: door 0.85, passage 1.4, window 1.5, entry 0.95, unless you can see better.
Furniture: "at" is the middle of the piece. "rot" turns it: 0 = its back is towards the top of the page, 90 = right, 180 = bottom,
270 = left. Sizes in metres, width along the back x depth:
sofa 2.1x0.95, loveseat 1.5x0.82, armchair 0.8x0.8, coffeeTable 1.05x0.6, tv 1.8x0.38, bookshelf 1.8x0.32, rug 2.5x1.7, floorLamp 0.28x0.28, plant 0.36x0.36
counter 2.4x0.62, island 1.6x0.8, fridge 0.6x0.66, diningTable 1.5x0.8, chair 0.44x0.46
bed 1.6x2.06, singleBed 0.9x2.04, nightstand 0.42x0.42, dresser 1.4x0.45, wardrobe 2x0.6
desk 1.4x0.7, officeChair 0.54x0.54, shoeCabinet 1.1x0.3, doormat 0.9x0.52
bathtub 1.7x0.72, shower 0.9x0.9, toilet 0.38x0.6, washbasin 0.8x0.46, washer 0.6x0.6
If a piece is clearly another size, add "size": [width, depth]. With its back to a wall, the middle of a piece is 0.06 + depth / 2 from
the room's edge. Pieces do not overlap, do not stand in front of doors and stay inside their room. Chairs may reach under a table.

If the picture has no measurements, take a door as 0.85 wide and work from that. Before you answer, check: do the rectangles fit together,
does every "at" of an opening lie on an edge, is every piece inside its room?

The flat:
```
