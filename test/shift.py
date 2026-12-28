# A second attack on the lemma in docs/smallest-shift.md, which shares nothing with src/clearance.js: things are grown by half the width
# of the robot and cut out of the floor, and what is left is one piece or several. No gates and no grid.
# Makes rooms, looks for two spots with no way between them, and moves up to five things: the two longest ways together a little less than
# the bound, all others no longer than the second.
# Needs shapely 2:  python3 test/shift.py [rooms] [seed]
import math
import random
import sys

from shapely import shortest_line
from shapely.affinity import rotate, translate
from shapely.geometry import Point, Polygon, box
from shapely.ops import unary_union

FINE = 24  # corners in a quarter of a circle
AROUND = 1 / math.cos(math.pi / (4 * FINE))  # so much larger a polygon has the circle inside. Otherwise the circle has the polygon inside


def width(things, s, p, most, outside, steps=14):
    """The widest disc that can be pushed from s to p, up to `most`: never more than it is if `outside`, never less if not."""
    low, high = 0, most
    if joined(things, s, p, most, outside):
        return most
    for _ in range(steps):
        mid = (low + high) / 2
        low, high = (mid, high) if joined(things, s, p, mid, outside) else (low, mid)
    return low if outside else high


def joined(things, s, p, d, outside=True):
    taken = unary_union([b.buffer(d / 2 * (AROUND if outside else 1), quad_segs=FINE) for b in things])
    free = box(-9, -9, 9, 9).difference(taken)
    for part in getattr(free, "geoms", [free]):
        if part.covers(Point(s)):
            return part.covers(Point(p))
    return False


def block(x, y, w, h, turn=0):
    return rotate(box(x - w / 2, y - h / 2, x + w / 2, y + h / 2), turn, origin=(x, y))


def room(rnd):
    """Walls, or none; and things, each a list of convex parts: boxes, round ones, four legs, corners, triangles, some touching."""
    half, walls, things = rnd.uniform(0.8, 1.8), [], []
    if rnd.random() < 0.6:
        walls = [block(*b) for k in (-1, 1) for b in ((0, k * (half + 0.05), 2 * half + 0.2, 0.1), (k * (half + 0.05), 0, 0.1, 2 * half + 0.2))]
    if rnd.random() < 0.5:  # a wall with a door across the room, often at an angle
        at, door, turn = rnd.uniform(-0.7, 0.7) * half, rnd.uniform(0.25, 1.1), rnd.choice([0, 0, rnd.uniform(-25, 25)])
        for a, b in ((-half, at - door / 2), (at + door / 2, half)):
            if b > a:
                walls.append(rotate(box(a, -0.05, b, 0.05), turn, origin=(0, 0)))
    for _ in range(rnd.randint(2, 9)):
        near = rnd.random() < 0.5
        x, y = [rnd.gauss(0, 0.5) if near else rnd.uniform(-half, half) for _ in "xy"]
        turn, kind = rnd.choice([0, rnd.uniform(0, 180)]), rnd.random()
        w, h = rnd.uniform(0.3, 1.5), rnd.uniform(0.3, 0.9)
        if kind < 0.35:
            parts = [block(x, y, w, h)]
        elif kind < 0.5:
            parts = [Point(x, y).buffer(rnd.uniform(0.02, 0.35))]
        elif kind < 0.7:
            parts = [Point(x + i * w / 2, y + j * h / 2).buffer(0.02) for i in (-1, 1) for j in (-1, 1)]
        elif kind < 0.85:
            t = rnd.uniform(0.1, 0.3)
            parts = [box(x, y, x + w, y + t), box(x, y, x + t, y + h)]
        elif kind < 0.93:
            parts = [Polygon([(x, y), (x + w, y + rnd.uniform(-0.2, 0.2)), (x + rnd.uniform(0, w), y + h)])]
        elif things:
            (_, y0, x1, _), turn = things[-1][0].bounds, 0
            parts = [box(x1, y0, x1 + w, y0 + h)]
        else:
            continue
        things.append([rotate(b, turn, origin=(x, y)) for b in parts])
    return half, walls, things


def far(before, after):
    """How far the point goes that goes furthest. All of them are between corners."""
    return max(math.dist(p, q) for a, b in zip(before, after) for p, q in zip(a.exterior.coords, b.exterior.coords))


def pushed(rnd, thing, most, way, turns):
    """The thing moved by `most`: slid, or turned about any point near it, or both."""
    slide = lambda parts, go: [translate(b, go * math.cos(way), go * math.sin(way)) for b in parts]
    if not turns:
        return slide(thing, most)
    c = thing[0].centroid
    about = c.x + rnd.gauss(0, 0.5), c.y + rnd.gauss(0, 0.5)
    turned = lambda a: [rotate(b, a, origin=about) for b in thing]
    # A hair less than in proportion to one degree, for that is a little too far below it.
    part = turned(min(60, rnd.choice([1, rnd.random()]) * 0.9999 * most / max(1e-9, far(thing, turned(1)))) * rnd.choice([-1, 1]))
    assert far(thing, part) <= most
    low, high = 0, 2 * most
    for _ in range(25):
        mid = (low + high) / 2
        low, high = (mid, high) if far(thing, slide(part, mid)) <= most else (low, mid)
    return slide(part, low)


def main(rooms=300, seed=1):
    rnd, seen = random.Random(seed), {"rooms": 0, "tries": 0, "three": 0, "turned": 0, "opened": 0, "most": 0}
    while seen["rooms"] < rooms:
        half, walls, things = room(rnd)
        if not things:
            continue
        flat = lambda things: walls + [b for t in things for b in t]
        all_of_it = unary_union(flat(things))
        spots = [(rnd.uniform(-half - 0.3, half + 0.3), rnd.uniform(-half - 0.3, half + 0.3)) for _ in range(60)]
        spots = [(p, 2 * all_of_it.distance(Point(p))) for p in spots]
        spots = [(p, own) for p, own in spots if own > 0.14]
        if len(spots) < 2:
            continue
        for _ in range(12):
            (s, a), (p, b) = rnd.sample(spots, 2)
            most = min(a, b)
            w = width(flat(things), s, p, most, outside=False)
            if most - w > 0.004:
                break
        else:
            continue
        seen["rooms"] += 1
        need = w + (most - w) * rnd.choice([1, rnd.uniform(0.05, 1)])
        # The two sides of the gap, to pull them apart
        whose = [("wall", b) for b in walls] + [(i, b) for i, t in enumerate(things) for b in t]
        gaps = []
        for k, (i, a) in enumerate(whose):
            for j, b in whose[k + 1 :]:
                if i != j and abs(a.distance(b) - w) < 0.003:
                    (x0, y0), (x1, y1) = shortest_line(a, b).coords
                    gaps.append((i, j, math.atan2(y1 - y0, x1 - x0)))
        for n in range(15):
            left, moved = (need - w) * 0.9995, list(things)
            if gaps and rnd.random() < 0.7:
                i, j, way = rnd.choice(gaps)
                share = 0 if i == "wall" else 1 if j == "wall" else rnd.choice([0, 1, rnd.random()])
                plan = [(i, share, way + math.pi), (j, 1 - share, way)]
                plan = [(k, part, a + rnd.choice([0, rnd.gauss(0, 0.4)])) for k, part, a in plan if part]
                second = min(share, 1 - share)
            else:
                second = rnd.choice([0, 0.5, rnd.uniform(0, 0.5)])
                some = rnd.sample(range(len(things)), min(len(things), 2))
                plan = [(k, part, rnd.uniform(0, 2 * math.pi)) for k, part in zip(some, (1 - second, second)) if part]
            rest = [k for k in range(len(things)) if k not in [q[0] for q in plan]] if second else []
            for k in rnd.sample(rest, min(len(rest), rnd.randint(0, 3))):
                plan.append((k, second * rnd.choice([1, rnd.random()]), rnd.uniform(0, 2 * math.pi)))
            seen["three"] += len(plan) > 2
            for k, part, way in plan:
                turns = rnd.random() < 0.3
                seen["turned"] += turns
                moved[k] = pushed(rnd, things[k], left * part, way, turns)
            seen["tries"] += 1
            if joined(flat(moved), s, p, need):
                seen["opened"] += 1
                print(f"room {seen['rooms']} of seed {seed}: {need:.4f} m gets through, and the way was {w:.4f} m")
            if n < 3:  # how much wider is it now? That takes longer.
                room_there = 2 * min(unary_union(flat(moved)).distance(Point(q)) for q in (s, p))
                now = width(flat(moved), s, p, min(room_there, need + 0.01), outside=True) if room_there > w else 0
                seen["most"] = max(seen["most"], (now - w) / left)
    print(seen)
    return seen["opened"]


if __name__ == "__main__":
    sys.exit(1 if main(*map(int, sys.argv[1:])) else 0)
