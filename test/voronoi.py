# A second opinion for src/clearance.js, by the textbook way: the widest path between two points runs along the edges of the Voronoi
# diagram of what stands around it. Writes random rooms and the answers to voronoi.json, which clearance.test.js compares with.
# Needs numpy and scipy:  python3 test/voronoi.py [rooms] [seed]
import json
import math
import sys
from pathlib import Path

import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import breadth_first_order, minimum_spanning_tree
from scipy.spatial import Voronoi, cKDTree

STEP = 0.005  # metres between two points of an outline
HALF = 2.0  # half a room


def box(x, y, w, h, a):
    c, s = math.cos(a), math.sin(a)
    return [[x + u * c - v * s, y + u * s + v * c] for u, v in ((-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2))]


def along(poly):
    out = []
    for (ax, ay), (bx, by) in zip(poly, poly[1:] + poly[:1]):
        n = int(math.hypot(bx - ax, by - ay) / STEP) + 1
        out.append(np.c_[np.linspace(ax, bx, n, endpoint=False), np.linspace(ay, by, n, endpoint=False)])
    return np.concatenate(out)


def around(x, y, r):
    a = np.linspace(0, 2 * math.pi, max(12, int(2 * math.pi * r / STEP)), endpoint=False)
    return np.c_[x + r * np.cos(a), y + r * np.sin(a)]


def spread(p, a, b):  # from points to the lines between a and b
    d = b - a
    t = np.clip(((p - a) * d).sum(1) / np.maximum((d * d).sum(1), 1e-18), 0, 1)
    return np.linalg.norm(a + d * t[:, None] - p, axis=1)


def widths(points, pairs):
    """The diameter of the widest disc that can be pushed from one point to the other, for each pair."""
    v = Voronoi(points)
    ends = np.array([r if len(r) == 2 else [-1, -1] for r in v.ridge_vertices])
    here = (np.abs(v.vertices) < HALF).all(1)
    ok = (ends >= 0).all(1)
    ok &= here[ends[:, 0]] & here[ends[:, 1]]
    edges, caps = [ends[ok]], [spread(points[v.ridge_points[ok, 0]], v.vertices[ends[ok, 0]], v.vertices[ends[ok, 1]])]
    n, tree, own = len(v.vertices), cKDTree(points), []
    for k, p in enumerate(p for pair in pairs for p in pair):
        d, i = tree.query(p)
        own.append(d)
        # From the point straight away from what is nearest, until something else is as near: that is an edge of the diagram.
        way = np.array(p) - points[i]
        for a, b in ends[(ends >= 0).all(1) & (v.ridge_points == i).any(1)]:
            va, vb = v.vertices[a] - points[i], v.vertices[b] - points[i]
            side = way[0] * va[1] - way[1] * va[0], way[0] * vb[1] - way[1] * vb[0]
            if side[0] * side[1] > 0 or side[0] == side[1]:
                continue
            hit = va + (vb - va) * side[0] / (side[0] - side[1])
            if hit @ way < 0:
                continue
            for q, end in ((a, va), (b, vb)):
                if here[q]:
                    edges.append(np.array([[n + k, q]]))
                    caps.append(spread(np.zeros((1, 2)), np.array([hit]), np.array([end])))
    e, c, m = np.concatenate(edges), np.concatenate(caps), n + 2 * len(pairs)
    span = minimum_spanning_tree(coo_matrix((10 - c, (e[:, 0], e[:, 1])), shape=(m, m)).tocsr())
    both, out = span + span.T, []
    for k in range(len(pairs)):
        s, q = n + 2 * k, n + 2 * k + 1
        _, before = breadth_first_order(both, s, directed=False)
        best = min(own[2 * k], own[2 * k + 1])
        while q != s:
            if before[q] < 0:
                best = 0
                break
            best = min(best, 10 - both[q, before[q]])
            q = before[q]
        out.append(2 * best)
    return out


def main(rooms=60, seed=1):
    rng, out = np.random.default_rng(seed), []
    while len(out) < rooms:
        polys, circles = [], []
        w = 0.1  # the walls stand outside the room
        for x, y, l, h in ((0, -HALF - w / 2, 2 * HALF + 2 * w, w), (0, HALF + w / 2, 2 * HALF + 2 * w, w), (-HALF - w / 2, 0, w, 2 * HALF), (HALF + w / 2, 0, w, 2 * HALF)):
            polys.append(box(x, y, l, h, 0))
        gap, at = rng.uniform(0.2, 1), rng.uniform(-1.2, 1.2)
        if rng.random() < 0.7:  # a wall with a door across the room
            polys.append(box((at - gap / 2 - HALF) / 2, 0, at - gap / 2 + HALF, w, 0))
            polys.append(box((at + gap / 2 + HALF) / 2, 0, HALF - at - gap / 2, w, 0))
        for _ in range(rng.integers(4, 11)):
            x, y, a = rng.uniform(-1.8, 1.8), rng.uniform(-1.8, 1.8), rng.choice([0, rng.uniform(0, math.pi)])
            kind = rng.random()
            if kind < 0.5:
                polys.append(box(x, y, rng.uniform(0.3, 1.4), rng.uniform(0.3, 0.9), a))
            elif kind < 0.75:
                circles.append([x, y, rng.uniform(0.05, 0.3)])
            else:  # four legs
                l, d = rng.uniform(0.4, 1.4), rng.uniform(0.4, 0.8)
                circles += [[*p, 0.02] for p in box(x, y, l, d, a)]
        points = np.concatenate([along(p) for p in polys] + [around(*c) for c in circles])
        tree = cKDTree(points)
        inside = lambda p: any(math.dist(p, c[:2]) < c[2] for c in circles) or any(
            all((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) >= 0 for a, b in zip(q, q[1:] + q[:1])) for q in polys
        )
        spots = [p for p in rng.uniform(-HALF, HALF, (400, 2)) if tree.query(p)[0] > 0.12 and not inside(p)]
        if len(spots) < 10:
            continue
        pairs = [[list(map(float, spots[2 * k])), list(map(float, spots[2 * k + 1]))] for k in range(5)]
        near = lambda v: json.loads(json.dumps(v), parse_float=lambda s: round(float(s), 5))
        polys, circles, pairs = near(polys), near([[float(v) for v in c] for c in circles]), near(pairs)
        points = np.concatenate([along(p) for p in polys] + [around(*c) for c in circles])
        out.append({"polys": polys, "circles": circles, "pairs": pairs, "widths": [round(float(v), 4) for v in widths(points, pairs)]})
    (Path(__file__).parent / "voronoi.json").write_text("[\n" + ",\n".join(json.dumps(o, separators=(",", ":")) for o in out) + "\n]\n")


if __name__ == "__main__":
    main(*map(int, sys.argv[1:]))
