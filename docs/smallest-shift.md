# The smallest shift

A robot cannot reach a corner of the flat because a gap is too narrow. Which piece of furniture has to move, which way, and how
far? And how far is certainly not enough, whatever you move?

flatbot answers both: "Move the bookshelf 12 cm to the left. Less than 9 cm cannot work." The first half is a search: it looks at
a list of moves and takes the first that works. The second half is a proof. This page explains both, says what they do not cover,
and how we tried to break them.

- The code: `src/clearance.js` (how wide is every way), `src/profile.js` (what every size of robot reaches), `src/moves.js` (what
  a piece may do), `src/advice.js` (the search and the check of the condition).
- The tests: `node --test test/clearance.test.js test/profile.test.js test/fit.test.js test/advice.test.js`, and `test/shift.py`

## What we measure

The robot is a disc. It asks for a little air on both sides, 2 cm each in flatbot, so a robot 34 cm across needs a gap of 38 cm.
Call this width **D**. Standing at a spot is possible when nothing is nearer to it than D/2.

Everything on the floor is made of convex shapes: walls and boxes are polygons, table legs and plant pots are circles. Things that
move as one, such as the four legs of a table, belong together.

The **widest way** from a spot _s_ to a spot _p_ is the largest width **w** of a disc that can be pushed from _s_ to _p_. It is
measured between the shapes themselves, not on a grid. This is possible because of the following fact.

### Fact 1: narrow places are always between two things

> If a disc of width _d_ fits at _s_ and at _p_ but cannot get from one to the other, there is a closed line that runs through the
> shapes, jumps from one to the next only where they are less than _d_ apart, along the shortest line between the two, and
> separates the two spots.

"Separates" is meant as a winding number: the number of times the line turns around _s_ is not the number of times it turns around
_p_.

The shortest lines between two things are called **gates** in the code. Three things follow:

- The widest way is limited by a gate, or by the room at _s_ and _p_. Its width is the exact distance between two shapes.
- The grid of flatbot only has to find out which spots hang together: two neighbouring squares are joined unless a shape or a gate
  runs between them, and a gate lets nobody by who is wider than it is long. How wide a way is does not depend on the size of the
  squares, as long as the ways we care about are wider than a few of them.
- One look at the flat answers for all sizes of robot. A wider robot can never seem to reach more.

This is not new. It is the widest path problem, and those who solved it are named [at the end](#who-did-this-before).

`test/clearance.test.js` compares the widths with doors of known size at 20 offsets from the grid, and with a second program:
`test/voronoi.py` finds the widest way between two spots along the edges of a Voronoi diagram, the textbook way, in 60 random
rooms with round and turned things. [homes.md](homes.md#against-published-answers) compares flatbot with a published study, house
by house.

## The bound

Something is moved: any number of things, by sliding, turning, or both. Let **t** be how far a thing goes, measured where it goes
furthest. For a slide that is simply its length.

> **Lemma.** Let the widest way from _s_ to _p_ be w, and let D be larger than w. Before anything is moved, a disc of width D has
> room to stand at _s_ and at _p_. Now things are moved, t₁ is the longest of their ways and t₂ the second longest, 0 if only one
> thing is moved. If **t₁ + t₂ is less than D − w**, a disc of width D still cannot get from _s_ to _p_.

So D − w, what the gap lacks, is a lower bound for every way of opening it, straight or slanted. One thing alone has to go that
far. Of many things two have to go that far together, and a third one does not make it easier.

The [proofs](#the-proofs) are further down. We have checked them and attacked the bound with numbers, but no outside mathematician
has looked at them yet.

Only where things stand before and after counts. They may touch, stand in one another, or be carried across each other on the way:
the proof never asks. It does ask for shapes that keep their size, and for the same two spots before and after.

![Two plans: a closed line through bed, gap, bookshelf and walls runs around the spot p, before and after the bookshelf has moved](smallest-shift.svg)

### Is it the best possible bound?

As a rule for all flats, yes. Two boxes 30 cm apart and a robot that needs 34: moving one of them by 4 cm opens the gap, or both
by 2 cm, and 4 cm is what the lemma says. In a particular flat the true answer can be much larger, because the piece bumps into
something, or because behind the first gap there is a second one. In the loft, a robot 34 cm across needs a chair moved by 11 cm
(13 on the page, which leaves 2 to spare) where the bound says 2.

## What the pages say, and when

**The bound is shown only when its condition holds.** Two spots need room to stand _before_ the move:

- _p_, the spot behind the gap. flatbot takes the roomiest one there. By definition of "behind the gap" the robot has room to
  stand there.
- _s_, in front of the dock. In its dock the robot is nearer to things than D/2, so there it drives straight out under a milder
  rule, up to 67 cm, until it has all its room. Where that happens may be different after a move. So the code asks for a little
  more: none of the things that can be moved may be nearer than D/2 to any spot on this line. Walls, built-in things and the dock
  do not move, so whatever spot the robot leaves the line at afterwards has had its room before, and could have been left from
  before. If the condition fails, the page gives the advice without the bound.

**w is the widest way there is**, from any spot where the robot may leave that line to any part of the floor in question. This
matters where two gaps lie next to each other and the page counts them as one place: in the loft two chairs leave 34.8 cm, and
beside them there are 36 cm for a part of the floor. The page shows the gap with more floor behind it, but the bound goes by the
wider one.

**What the bound is about.** It says that no spot behind the gap where the robot had room to stand comes within reach. Walls, the
dock and built-in things (kitchen counters, the bathtub and so on) stay where they are. It says nothing about taking a thing away,
lifting it or cutting it shorter. A thing that is turned counts by the point that goes furthest, so a long shelf turned by a few
degrees uses up a lot.

**It is rounded down** to whole centimetres, so that it stays true. Below one centimetre it is not worth a line.

**The advice leaves 2 cm to spare.** Nobody moves a bookshelf to the millimetre. That is why the advice is longer than the bound
even where the bound can be reached. The robot of the pages also drives on squares of 2 cm, and on those a gap can be a little
narrower than it is. If there is no such move, the page looks for one that leaves 1 cm, and then for the shortest one that opens
the gap at all.

## The search

The search moves **one** piece, by whole centimetres up to 60, in 32 directions, along its own sides, and straight across the gap.
Moves along the walls of the flat come first: a slanted one counts as 3 cm longer than it is. A move must not push the piece
further into a wall or another thing than it stands already. It must leave doors room to swing, and 45 cm free in front of doors,
of the dock and of whatever somebody stands in front of, such as a wardrobe or a desk. What stands with its back to a wall stays
there. Kitchen counters, bathtubs, showers, toilets, washbasins and kitchen islands are not moved. The first move that opens the
way, wins at least half of the floor behind the gap (and at least 0.25 m²), and does not cut off floor elsewhere is the answer.

It is a search over this list and nothing more. There may be a shorter move at an angle it has not tried, and moving two things
can be easier than moving one. When it finds nothing it says why, as far as it knows: the gap is between walls or built-in things,
it is between the legs of one thing, the dock itself is in the way, or no move on the list was both enough and allowed.

## How we tried to break it

`test/advice.test.js` makes random rooms with three to eight things (boxes, slanted boxes, round ones, things on four legs), often
with a wall and a door across them. It takes two spots the robot cannot get between, and moves up to three things by less than the
bound altogether, many of them straight away from the gap and by 99.9% of what is allowed, some of them turning as well. Then it
measures the widest way again.

|                                                     |         |
| --------------------------------------------------- | ------- |
| tries in the test, every time it runs               | 10,000  |
| tries in one long run                               | 200,000 |
| things that were turned as well, in that run        | 89,350  |
| tries after which the way was wider than before     | 124,414 |
| tries after which the way was open                  | 0       |
| most that a way grew, divided by all that was moved | 1.000   |

The long run is `CASES=200000 SEED=1 node --test test/advice.test.js`. The last line shows that the bound cannot be better: some
ways grow by all that was moved.

That test is about all ways together. The sharper form is attacked by `study/bound.js`, which the study runs as part of E3: rooms
with four to nine things, up to five of them moved, half of the time the two sides of the narrowest gap straight apart and the
others no further than the second. It checks that there is room at both spots before and after, and measures a suspect again on
finer squares.

|                                                       | only slide | turn as well |
| ----------------------------------------------------- | ---------- | ------------ |
| rooms                                                 | 100,000    | 100,000      |
| rooms in which a wider robot got through afterwards   | 58,741     | 53,112       |
| of these with less than the bound                     | 0          | 0            |
| most that a way grew, divided by the two longest ways | 1.000      | 1.000        |

To run it again, and once more with `turning: true`:

```sh
node -e "import('./study/bound.js').then((b) => console.log(b.tryBound({ cases: 100000, seed: 1, turning: false })))"
```

Both measure with the code they are meant to check. So `test/shift.py` does it all again without that code, without gates and
without a grid: it grows every thing by half the width of the robot, cuts it out of the floor, and looks whether the two spots are
in one piece of what is left. It also has corner shapes, triangles, things that touch or stand in one another, and rooms without
walls. It moves up to five things, the two longest ways together a little less than the bound. In `python3 test/shift.py 1000 1`
and `python3 test/shift.py 1000 2`, 30,000 tries altogether, 6,365 of them with three things or more, 15,621 things were turned as
well, no way was open afterwards, and the most that a way grew was 0.9994 of the two longest ways. It needs Python with shapely 2.

What the tries cannot show: the code measures in floating point numbers and finds connections on a grid. Gaps below about 3 cm
fall through the 5 cm grid of `test/advice.test.js`, and it leaves them out.

## The proofs

### Of Fact 1

Grow every shape by d/2, without the edge of what this gives. The grown shapes are open and convex. Let F be everything outside of
all of them: there the middle of the disc may be. _s_ and _p_ are in F, but in different pieces of it. At most one piece of F is
without end, so one of the two, say _s_, lies in a piece K of finite size. F has finitely many pieces, so K keeps some distance η
to all the others.

Lay a fine square grid over the plan, its squares less than η/2 wide, and colour all squares that touch K. The edge of the
coloured area consists of sides that each lie between a coloured and an uncoloured square. Such a side does not touch K, or its
other square would be coloured as well, and it is too near to K to touch another piece of F. So it runs through the grown shapes
only. All these sides together form closed lines. Walked with the coloured side on the left, they turn once around _s_, which lies
inside the coloured area, and not at all around _p_, which lies outside. So one of these lines, call it J, turns around _s_ and
_p_ a different number of times.

Cut J into short straight pieces, so that each lies in one grown shape. Where one piece ends and the next begins, the point lies
in two grown shapes V and W, and so the shapes themselves are less than d apart. Take the shortest line between those two. Its
middle lies in V and in W too. Slide the cut point there in a straight line: V and W are convex, and so is what they share, so
while the point slides the two pieces of J that end there stay in V and in W. No grown shape contains _s_ or _p_, so neither spot
is ever crossed, and the winding numbers stay as they are. Now every piece of the line begins and ends in the middle of a shortest
line and lies in one grown shape V. Replace it by the way along the first shortest line to the shape itself, straight on through
the shape, and out along the second. That way lies in V as well, so again nothing is crossed. ∎

### Of the lemma

**The line before.** There are only finitely many distances between two shapes, so there is a width _d_ slightly above w, and not
above D, such that no two shapes are between w and d apart (d itself excluded). A disc of width _d_ fits at _s_ and at _p_,
because one of width D does, and it does not get from one to the other. By Fact 1 there is a closed line C through the shapes and
along gates that are at most w long, with different winding numbers around _s_ and _p_.

**The line afterwards.** Every point _x_ of C that lies in a shape goes where its shape goes; call that place _x′_. A gate from
_u_ in one shape to _v_ in another becomes the straight line from _u′_ to _v′_. This gives a new closed line C′. How long are its
gates now?

- Between two parts of the same thing: as long as before, at most w. A thing does not change its shape.
- Between two things that went a and b: at most w + a + b. The two longest ways are t₁ and t₂, so that is at most w + t₁ + t₂, and
  less than w + (D − w) = D. However many things were moved, a gate joins only two of them.

So every gate of C′ is shorter than D. The middle of a disc of width D cannot be on C′. In a shape that is clear. On a gate
shorter than D, every point is less than D/2 away from one of its ends, and both ends are in shapes.

Suppose now that the disc _can_ get from _s_ to _p_ after the move. Its middle draws a line from _s_ to _p_ that never touches C′.
Along such a line the winding number of C′ does not change, so it is the same around _s_ and around _p_. We show that this is
impossible, because C′ still has the winding numbers of C.

**From one to the other.** Let every point go in a straight line from _x_ to _x′_: at time λ, from 0 to 1, it is at _x_(λ) = (1 −
λ)·_x_ + λ·_x′_, and the gates stay straight lines between their ends. (No furniture has to move like this. It is only a way to
compare two lines.) If the line never runs over _s_ or _p_ on its way, the winding numbers stay the same, and we are done. Suppose
it does run over one of them, say over _s_, at time λ. We know two things about _s_: before the move nothing is nearer to it than
D/2, by assumption, and after the move nothing is either, because the disc can stand there.

_It is a point of a shape_, so _s_ = _x_(λ). Then _s_ lies on the straight line from _x_ to _x′_, and this line is at least D/2 +
D/2 = D long. But it is as long as the way of _x_, at most t₁, and that is less than D. Impossible.

_It is a point on a gate_ between _u_(λ) and _v_(λ), whose things go a and b. Then |_s_ − _u_(λ)| + |_s_ − _v_(λ)| = |_u_(λ) −
_v_(λ)|. Look at both sides.

The left side is large. _u_(λ) is (1 − λ)·a from _u′_ at most, and _u′_ is at least D/2 from _s_. The same holds for _v_. So the
left side is at least D − (1 − λ)·(a + b).

- _Two things._ The right side is at most w + λ·(a + b). So D − (1 − λ)·(a + b) ≤ w + λ·(a + b), which means D − w ≤ a + b. That
  is at most t₁ + t₂, and so less than D − w. Impossible.
- _One thing_, which goes t. The right side is at most w: it is a mean of two lines that are both as long as the gate. The left
  side is at least D − 2(1 − λ)·t. Going back to _u_ and _v_ instead of _u′_ and _v′_ shows in the same way that it is at least D
  − 2λ·t. One of λ and 1 − λ is at most ½, so the left side is at least D − t. So D − t ≤ w, and again t is at least D − w.
  Impossible. ∎

Walls are in this proof as things with t = 0.

### A shorter proof for things that only slide

It needs no gates and no Fact 1, and the shapes need not be convex.

Let the slides be v₁, v₂ and so on, as arrows, v₁ the longest. Take the arrow c = v₁·(t₁ − t₂)/(2·t₁) and the length r = (t₁ +
t₂)/2. Then **every slide is within r of c**: for v₁ itself |v₁ − c| = t₁ − (t₁ − t₂)/2 = r. Every other one is at most t₂ long
and c is (t₁ − t₂)/2 long, which makes r together. That goes for the walls too, which slide by 0.

Suppose that afterwards a disc of width D gets from _s_ to _p_. Let q be any point of the way of its middle, and take a thing that
has slid by v. It is at least D/2 from q now, so where it stood before it was at least D/2 from q − v. From there to q − c it is
|v − c|, at most r. So the whole way, moved by −c, keeps D/2 − r from everything in the old plan. It now begins at _s_ − c and
ends at _p_ − c. Join these to _s_ and _p_ by straight lines. The lines are |c| long, which is at most r, and at _s_ and _p_ there
was room D/2, so they keep D/2 − r as well. So before anything was moved a disc of width D − 2r got from _s_ to _p_. The widest
one that did was w wide, so w is at least D − 2r = D − (t₁ + t₂). If D − 2r is not above 0 there is nothing to prove. ∎

For things that turn there is no single c. The same argument with c = 0 still says that the longest way is at least (D − w)/2. The
sharper form rests on the first proof alone there.

## Who did this before

The idea that one pass gives the widest way for every size is old, and we only use it. Suggesting furniture moves for a robot is
not new either, nor is moving obstacles as little as possible, nor counting by how much the shapes around a gap have to give way.
How much of each work we have read stands behind it.

**Ways for bodies of many sizes**

- M. Pollack, _The Maximum Capacity Through a Network_, Operations Research 8(5), 1960, and T. C. Hu, _The Maximum Capacity Route
  Problem_, Operations Research 9(6), 1961: the widest path problem. (of the first only the title and the record seen, of the
  second an extract)
- C. Ó'Dúnlaing and C. K. Yap, _A "Retraction" Method for Planning the Motion of a Disc_, Journal of Algorithms 6, 1985: planning
  for a disc by keeping as far from everything as possible. (title and record seen)
- D. Harabor and A. Botea, _Hierarchical Path Planning for Multi-Size Agents in Heterogeneous Environments_, IEEE CIG 2008:
  clearance on grids for agents of many sizes. (seen as an extract)
- J. T. Gostick and others, _PoreSpy_, Journal of Open Source Software 4(37), 2019: the same picture for pores, the largest ball
  that gets to every spot. (seen as an extract)
- Y. Sokienah, T. A. K. Bouzir and D. Berkouk, _Wheelchair-Scale Reachability in Synthetic and Digitized Homes_, Buildings 16(23),
  4842, 2026, doi 10.3390/buildings16234842: a critical diameter for each home, and a search for places where one moved thing
  opens it. The closest to what flatbot measures. (read in full, with its code; [homes.md](homes.md) compares the answers)

**Homes changed for a robot**

- M. A. Viraj J. Muthugala, S. M. Bhagya P. Samarakoon and M. R. Elara, _Design by Robot: A Human-Robot Collaborative Framework
  for Improving Productivity of a Floor Cleaning Robot_, ICRA 2022: a cleaning robot proposes other places for things. (abstract)
- S. M. Bhagya P. Samarakoon, M. A. Viraj J. Muthugala, W. K. R. Sachinthana and M. R. Elara, _Human–Robot Co-design for Cleaning:
  Leveraging Vision Language Model and Multi-Objective Optimization for Adaptive Layouts_, Social Robotics + AI, 2026, doi
  10.1007/978-981-95-2379-5_18: layouts that let a robot clean more. (not read in full)
- W. Wang and others, _Rearrange Indoor Scenes for Human-Robot Co-Activity_, ICRA 2023, arXiv 2303.05676: whole rooms rearranged
  so that a robot has more space. (read in full)
- Q. Liu and M. Brandão, _Generating Environment-based Explanations of Motion Planner Failure: Evolutionary and Joint-Optimization
  Algorithms_, ICRA 2024, doi 10.1109/ICRA57147.2024.10611577: where things should stand instead so that a planner finds a way.
  (abstract)
- N. Pfaff, T. Cohn, S. Zakharov, R. Cory and R. Tedrake, _SceneSmith: Agentic Generation of Simulation-Ready Indoor Scenes_, ICML
  2026, arXiv 2602.09153: names the furniture that cuts a room in two. (appendix D.3 read)

**Moving as little as possible, and how much a gap lacks**

- K. Hauser, _Minimum Constraint Displacement Motion Planning_, RSS 2013, doi 10.15607/RSS.2013.IX.017: the general problem of
  moving obstacles as little as possible. (seen as an extract)
- A. Thomas, G. Ferro, F. Mastrogiovanni and M. Robba, _Computational Tradeoff in Minimum Obstacle Displacement Planning for Robot
  Navigation_, ICRA 2023, arXiv 2302.07114, and with M. Baglietto _A horizon-slicing approach to minimum obstacle displacement
  planning for robot navigation_, Intelligent Service Robotics 19(6), 2026, arXiv 2609.22974: the least displacement is
  calculated, and the problem is NP-hard. (both read in full)
- S. Cabello, K. Jain, A. Lubiw and D. Mondal, _Minimum shared-power edge cut_, Networks 75(3), 2020, doi 10.1002/net.21928, arXiv
  1806.04742: how much discs have to shrink until somebody gets through between them. Things that give way there shrink, here they
  move. (read in full)
- A. Varava, J. F. Carvalho, D. Kragic and F. T. Pokorny, _Free space of rigid objects: caging, path non-existence, and narrow
  passage detection_, IJRR 40(10-11), 2021, doi 10.1177/0278364920932996, arXiv 2002.02715: proofs that no way with some room to
  spare exists. (page 4 of the preprint read)
- D. Cohen-Steiner, H. Edelsbrunner and J. Harer, _Stability of Persistence Diagrams_, Discrete & Computational Geometry 37(1),
  2007, doi 10.1007/s00454-006-1276-5: the general reason why a width cannot change by more than twice what the distances change
  by. (read as B. T. Fasy and others restate it, _Confidence sets for persistence diagrams_, Annals of Statistics 42(6), 2014,
  pages 7 and 8)

What flatbot adds is small and practical: for a gap you can point at, the smallest move of one piece on a stated list, next to a
bound for every set of moves. The bound follows from elementary geometry. We did not find it stated for furniture or for obstacles
that are moved. That does not mean that nobody has stated it.
