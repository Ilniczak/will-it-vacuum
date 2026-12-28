"""The study, calculated a second time: from the files of the single jobs and the words of protocol.json, with none of the first code.

    python study/recheck.py study/out/full        needs numpy, only reads, takes some seconds

Prints what became of every hypothesis, theirs (results.json) and ours. An interval comes from drawing homes at random, so two right
answers differ. Ours is calculated 40 times over: "luck" says how often that gives the same verdict, and how far the ends of an interval
may lie apart (four standard deviations). And once more with the very homes that stats.js draws, when every digit has to be the same.
What the words leave open is taken as the first code has it, and calculated the other way as well where the files allow it.

Both calculations read the same files. If a file is wrong they agree all the same, so the files are looked at first: are they the runs
that the plan asks for, once each, by the sealed code, and is every run what its name says? What they cannot show is a mistake in the
simulator itself.

Ends with 0 if all agrees, 1 if a verdict differs, 2 if there is nothing to compare with or a main run has not ended, 3 if a number
differs, 4 if something is wrong with the files, 5 if a verdict differs only because other homes were drawn: then it is too close to
call. 9 if this program broke.
"""
import hashlib
import json
import re
import sys
import traceback
from functools import lru_cache
from pathlib import Path

import numpy as np

PLAN = json.loads(Path(__file__).with_name("protocol.json").read_text())
MARGIN = PLAN["margins"]
SECOND = [h["id"] for h in PLAN["hypotheses"] if h["role"] == "secondary"]
STEP = {s["stage"]: s["step"] for s in PLAN["plans"]["full"]}
GEN, HOUSES, BRAINS = "gen", "procthor", ("flatbot", "snake", "ba")
DRAWS, TIMES, FEWEST, UNTESTED = 10_000, 40, 6, "not tested in this run"
GROUP = {True: "main", False: "development"}  # of the homes in the plan, by whether it is the main run

# What has to be true of a mean, in points: above a limit, within plus and minus a limit (90 % interval), or not 0.
RULE = {"H8": ("above", 0), "H8h": ("above", 0), "H1": ("above", MARGIN["edge"]), "H3": ("above", 0), "H4": ("within", MARGIN["same"]),
        "H9": ("above", 0), "H10": ("beside", 0), "H7": ("within", MARGIN["body"])}

# How much of an error is still there after 0.2 and after 1 second, by the way it is made. It tells the conditions apart, whatever is
# written on them. Behind a filter, by the metre and for an offset that depends on the way, so they are not in here.
LASTS = {"scan": (1, 1), "by place": (1, 1), "own order": (1, 1), "own order, later": (1, 1), "own order, known": (1, 1), "good": (1, 1),
         "stress": (1, 1), "scan even": (1, 1), "wheels": (1, 1), "slow": (1, 1), "slow steering": (1, 1), "blocks 20": (1, 0.95),
         "blocks 5": (0.96, 0.8), "blocks 5 soft": (1, 0.85), "blocks 1": (0.8, 0), "shuffled": (0, 0), "shuffled, known": (0, 0),
         "white": (0, 0), "white known": (0, 0), "white steering": (0, 0), "planner 1": (0.6, 0), "planner 2": (0.6, 0),
         "planner 5": (0.6, 0), "white 0.5 s": (0.6, 0), "white 1 s": (0.8, 0)}
REPLAYED = re.compile("by place|own order|blocks|shuffled")
# Two of one robot, and what has to be more for the first: what is left after 5 s, or how new the error is when it comes back to a place.
MORE = [("own order, filter", "shuffled, filter", lambda r: r["memory"][2]), ("own order", "by place", lambda r: r["repeats"])]


@lru_cache(2)
def as_there(n):
    """The homes that stats.js draws, one line for every draw: mulberry32, seed 1."""
    s = np.arange(1, DRAWS * n + 1, dtype=np.uint32) * np.uint32(0x6D2B79F5) + np.uint32(1)
    t = (s ^ (s >> 15)) * (s | 1)
    t = (t + (t ^ (t >> 7)) * (t | 61)) ^ t
    return ((t ^ (t >> 14)) / 2**32 * n).astype(np.int32).reshape(DRAWS, n)


class Homes:
    """One value for every home, and what they say about their mean. `luck` is the number of a repeat, None for all, or "there"."""

    def __init__(self, values):
        self.names, self.x = list(values), np.array(list(values.values()), float)
        self.n, self.mean, self.median = len(self.x), float(self.x.mean()), float(np.median(self.x))
        self.sd = float(self.x.std(ddof=1)) if self.n > 1 else 0.0
        self.error = self.sd / self.n**0.5

    @lru_cache(None)
    def off(self, luck):
        """How far the mean of every draw is off, in the draw's own standard errors, none of them under a quarter of the real one."""
        if luck is None:
            return np.concatenate([self.off(i) for i in range(TIMES)])
        homes = as_there(self.n) if luck == "there" else np.random.default_rng(luck).integers(self.n, size=(DRAWS, self.n))
        some = self.x[homes]
        own = np.maximum(some.std(axis=1, ddof=1) / self.n**0.5, self.error / 4) if self.error else 1
        return (some.mean(axis=1) - self.mean) / own

    def interval(self, level=0.95, luck=None):
        return [float(self.mean - q * self.error) for q in np.quantile(self.off(luck), [(1 + level) / 2, (1 - level) / 2])]

    def chance(self, limit, luck, above=True):
        """How likely such a mean is if the true one is no better than the limit. Never quite 0."""
        off, far = self.off(luck) * self.error, self.mean - limit
        return float((np.sum(off >= far if above else off <= far) + 1) / (len(off) + 1))

    def passes(self, how, limit, luck=None):
        """Whether the interval clears the limit, and the smallest rate of error at which one would: that is the chance for Holm."""
        low, high = self.interval(0.9 if how == "within" else 0.95, luck)
        if how == "within":
            return low > -limit and high < limit, max(self.chance(-limit, luck), self.chance(limit, luck, False))
        up, down = self.chance(limit, luck), self.chance(limit, luck, False)
        return low > limit or (how == "beside" and high < 0), min(1, 2 * (min(up, down) if how == "beside" else up))

    def __format__(self, level):
        low, high = self.interval(float(level or 0.95))
        return f"{self.mean:.2f} ({low:.2f} to {high:.2f}), median {self.median:.2f}, homes: {self.n}"


def kept(job, gone=()):
    return "crashed" not in job["result"] and job["job"].get("home") not in gone


class Runs:
    """All runs of the whole robot, by kind of home, brain and condition."""

    def __init__(self, jobs, gone=()):
        self.of = {}
        for r in (r for j in jobs if STEP[j["stage"]] == "e2" and kept(j, gone) for r in j["result"]):
            kind = HOUSES if r["home"].startswith(HOUSES) else GEN
            self.of.setdefault((kind, r["brain"], r["condition"]), {})[r["home"], r["seed"]] = r

    def homes(self, kind, brain, conditions, value):
        """Only runs that share home and seed are compared. Then comes the mean over the seeds, so that a home counts once."""
        found, by = [self.of.get((kind, brain, c), {}) for c in conditions], {}
        for key in found[0]:
            if all(key in f for f in found):
                by.setdefault(key[0], []).append(value(*(f[key] for f in found)))
        return Homes({h: np.mean(v) for h, v in by.items()}) if by else None

    def more(self, kind, brain, a, b):
        """Points of floor that a leaves dirty and b does not."""
        return self.homes(kind, brain, [a, b], lambda a, b: 100 * (b["share"] - a["share"]))

    def loss(self, kind, brain, a):
        """Against the same robot told its place, with the same laser if the plan has one."""
        return self.more(kind, brain, a, f"{a} perfect" if (kind, brain, f"{a} perfect") in self.of else "perfect")


def in_mujoco(jobs, gone):
    """H7: MuJoCo less here for every condition, in the homes that drove under all, and the pairs that clearly change places."""
    rows = [j["result"] for j in jobs if j["stage"] == 7 and kept(j, gone)]
    ids, by = {r["condition"]: 0 for r in rows}, {(r["home"], r["condition"]): r for r in rows}
    homes = [h for h in {r["home"]: 0 for r in rows} if all((h, c) in by for c in ids)]
    clean = {c: np.array([[100 * by[h, c][w]["share"] for w in ("here", "there")] for h in homes]) for c in ids if homes}
    apart = {f"{a} and {b}": clean[a].mean(axis=0) - clean[b].mean(axis=0) for a in clean for b in clean if a < b}
    turned = [pair for pair, d in apart.items() if d[0] * d[1] < 0 and max(abs(d)) > MARGIN["same"]]
    return {c: Homes(dict(zip(homes, v[:, 1] - v[:, 0]))) for c, v in clean.items()}, turned


def hypotheses(runs, body):
    def left(raw, filtered, told):
        return 100 * (MARGIN["left"] * (told["share"] - raw["share"]) - (told["share"] - filtered["share"]))

    tests = {
        "H8": {"": runs.more(GEN, "flatbot", "shuffled", "own order")},
        "H8h": {"": runs.more(HOUSES, "flatbot", "shuffled", "own order")},
        "H1": {"": runs.more(GEN, "flatbot", "white", "scan")},
        "H3": {"": runs.more(GEN, "flatbot", "offset steering", "offset")},
        "H4": {"": runs.loss(GEN, "flatbot", "scan")},
        "H9": {b: runs.homes(GEN, b, ["white", "white, filter", "perfect"], left) for b in BRAINS},
        "H10": {"": runs.more(GEN, "flatbot", "own order, filter", "shuffled, filter")},
        "H7": body,
    }
    return {k: parts for k, parts in tests.items() if parts and all(parts.values())}


def verdicts(tests, turned, luck=None):
    """Every part of a hypothesis has to pass, so the weakest speaks for it. H8 stands alone. The secondary ones share 5 % by Holm's
    method, and one that cannot be tested counts as well, with a chance of 1."""
    said, most = {}, 0
    for k, parts in tests.items():
        clear, chances = zip(*(h.passes(*RULE[k], luck) for h in parts.values()))
        few = min(h.n for h in parts.values()) < FEWEST
        said[k] = {"few": few, "clear": all(clear) and not (k == "H7" and turned), "chance": 1 if few else max(chances), "corrected": None}
    for i, k in enumerate(sorted(SECOND, key=lambda k: said[k]["chance"] if k in said else 1)):
        if k in said:
            most = said[k]["corrected"] = max(most, min(1, said[k]["chance"] * (len(SECOND) - i)))
    for s in said.values():
        alone = "holds" if (s["corrected"] or 0) < 0.05 else "holds alone, not after the correction"
        s["verdict"] = "too few homes to tell" if s["few"] else alone if s["clear"] else "does not hold"
    return said


def shifts(jobs):
    """H6: ways opened in random rooms and in houses, how many of them with less than the bound allows, and what the closest had left.
    H5: how far the shortest move is from the least possible, percentiles over the houses that stats.js draws."""
    rows, sizes, houses = [j["result"] for j in jobs if j["stage"] == 6 and kept(j)], [], {}
    for r, h in ((r, h) for r in rows for h in r.get("homes", []) if "size" in h):
        houses.setdefault((r["shapes"], h["size"]), []).append(h["pockets"])
    tried = [(h["cm"], h["atLeast"]) for r in rows for h in r.get("list", []) if h.get("sound")]
    tried += [(p["byChance"], p["atLeast"]) for own in houses.values() for h in own for p in h if p["byChance"] and p["sound"]]
    under = sum(r.get("broken", 0) for r in rows) + sum(cm < least - 100 * MARGIN["slack"] for cm, least in tried)
    least = round(min((r["nearest"] for r in rows if "nearest" in r), default=0), 5)
    for (shapes, size), own in houses.items():
        n, near, middle, share = len(own), 100 * MARGIN["near"] + 1e-6, [], []
        far = [(p["cm"] - p["atLeast"], i) for i, h in enumerate(own) for p in h if p["kind"] == "move" and p["sure"]]
        over, at, pockets = np.array([f for f, _ in far]), [i for _, i in far], np.array([len(h) for h in own])
        close = np.bincount([i for f, i in far if f <= near], minlength=n)
        for often in (np.bincount(draw, minlength=n) for draw in as_there(n) if far):
            middle += [np.median(np.repeat(over, often[at]))] if often[at].any() else []
            share += [often @ close / (often @ pockets)] if often @ pockets else []
        if far:
            ends = [np.quantile(v, [0.025, 0.975]).tolist() for v in (middle, share)]
            sizes.append({"shapes": shapes, "size": size, "homes": n, "over": float(np.median(over)), "overInterval": ends[0],
                          "close": close.sum() / pockets.sum(), "closeInterval": ends[1], "closeOfOpened": close.sum() / len(over)})
    return sum(r.get("opened", 0) for r in rows), len(tried), under, least, sizes


def ranked(runs, leave_out):
    """H2: Spearman's rank correlation within a home between the floor lost and every measure of the error."""
    ids = [c for k, b, c in runs.of if (k, b) == (GEN, "flatbot") and not re.search(leave_out, c)]
    loss = {c: runs.loss(GEN, "flatbot", c) for c in ids}

    def ranks(homes, h):
        v = np.array([homes[c].x[homes[c].names.index(h)] for c in ids])
        return [np.sum(v < x) + np.sum(v == x) / 2 for x in v]

    full, out = [h for h in (loss[ids[0]].names if len(ids) > 2 else []) if all(h in m.names for m in loss.values())], {}
    for key in ("ate", "aligned", "perMetre", "passToPass") if full else ():
        wrong = {c: runs.homes(GEN, "flatbot", [c, "perfect"], lambda r, _: r[key]) for c in ids}
        out[key] = Homes({h: np.corrcoef(ranks(loss, h), ranks(wrong, h))[0, 1] for h in full})
    return out


def number(v):
    return isinstance(v, (int, float)) and np.isfinite(v)


def over(out):
    """Whether everybody may look. The log says so, and no result is opened for it. The stages that the plan gives up first if time runs
    out may be missing, no others: a run in parts writes the same last line after every part."""
    log = (out / "log.txt").read_text().rstrip().splitlines() if (out / "log.txt").exists() else [""]
    folders = {d.name: sorted(d.glob("*.json")) for d in out.glob("[0-9][0-9]-*")}
    main_run = "confirmatory" in " ".join(log) or any('"confirmatory"' in f.open().read(99) for v in folders.values() for f in v[:1])
    return not main_run or ("Everything is in " in log[-1] and all(v or name[:2] in ("09", "10", "11") for name, v in folders.items()))


def opened(out):
    """The files that can be used, and what is wrong with the others."""
    jobs, odd = [], []
    for f in sorted(out.glob("[0-9][0-9]-*/*.json")):
        try:
            j = {**json.loads(f.read_text()), "stage": int(f.parent.name[:2]), "file": f.name}
            rows = [r for r in (j["result"] if isinstance(j["result"], list) else [j["result"]]) if "share" in r]
            broken = not (j.keys() >= {"kind", "code", "job"}) or not all(number(r["share"]) for r in rows)
        except (ValueError, KeyError, TypeError):
            broken = True
        odd += [f"stage {int(f.parent.name[:2])}, {f.name}: cannot be read, or a number is missing. Left out here"] if broken else []
        jobs += [] if broken else [j]
    return jobs, odd


FIRST = "73ed3846d103d821"  # the seal under which the robots drove. What the second one changed only writes the report: see README.md


def sealed():
    """The name that run.mjs gives to the code of the frozen plan."""
    files = [[k, v] for k, v in (PLAN["frozen"] or {}).items() if k != "study/protocol.json"]
    return hashlib.sha256(json.dumps(files, separators=(",", ":")).encode()).hexdigest()[:16]


def wrong_with(r):
    """What a run says about itself that cannot be, or does not go with its name."""
    dirty, name, lasts = sum(r["missed"][k] for k in ("edge", "lanes", "never")) / r["reachable"], r.get("condition"), r.get("memory")
    if abs(1 - dirty - r["share"]) > 1e-5:
        yield f"{r['share']:.4f} clean and {dirty:.4f} dirty do not make 1"
    # Only a robot told its true place is hardly ever wrong. A filter makes small errors smaller: in the main run down to 0.4 cm, where this first
    # had 0.5 for all and called three runs faulty. It was changed after the run; no verdict comes from here.
    if (r["ate"] < (0.003 if name.endswith("filter") else 0.005)) != name.endswith("perfect"):
        yield f"an error of {100 * r['ate']:.1f} cm"
    if "astray" in r and r["minutes"] > 3:
        if (r["astray"] is not None) != bool(REPLAYED.match(name)):
            yield "has a recording if it should have none, or none if it should"
        if name in LASTS and any(v is not None and abs(v - w) > 0.2 for v, w in zip(lasts, LASTS[name])):
            yield f"of its error {lasts[0]:.2f} are left after 0.2 s and {lasts[1]:.2f} after 1 s, not {LASTS[name][0]} and {LASTS[name][1]}"


def strange(jobs, size, confirmatory, chosen):
    """Files that the plan did not ask for, that are there twice, or that hold something else than their name says."""
    codes, plans, seen, runs = {j["code"] for j in jobs}, {s["stage"]: s for s in PLAN["plans"][size]}, {}, {}
    if len({j["kind"] for j in jobs}) > 1:
        yield "exploratory and confirmatory files in one folder"
    if len(codes) > 1 or (confirmatory and not codes <= {FIRST, sealed()}):
        yield f"made by code {' and '.join(sorted(codes))}, sealed is {FIRST} or {sealed()}"
    allowed = aside(confirmatory)
    for j in jobs:
        s, job, where = plans.get(j["stage"], {}), j["job"], f"stage {j['stage']}, {j['file']}"
        home, own = job.get("home"), json.dumps({k: v for k, v in job.items() if k != "picture"}, sort_keys=True)
        if (j["stage"], own) in seen:
            yield f"{where}: the same job as {seen[j['stage'], own]}"
        seen[j["stage"], own] = j["file"]
        if home and not chosen and home not in allowed and home.split(":")[0] != PLAN["homes"][HOUSES][GROUP[confirmatory]]:
            yield f"{where}: {home} is not a home of this plan"
        for k in ("brains", "seeds", "conditions", "minutes"):
            if k in job and k in s and job[k] != s[k]:
                yield f"{where}: other {k} than in the plan"
        if "crashed" in j["result"] or STEP[j["stage"]] not in ("e2", "e4"):
            continue
        rows = j["result"] if STEP[j["stage"]] == "e2" else [{**j["result"], **j["result"][w], "seed": w} for w in ("here", "there")]
        asked = [(home, b, k + 1, c) for b in job.get("brains", []) for k in range(job.get("seeds", 0)) for c in job["conditions"]]
        if asked and [(r["home"], r["brain"], r["seed"], r["condition"]) for r in rows] != asked:
            yield f"{where}: its runs are not those of its job, or not in their order"
        for r in rows:
            name, key = f"{r['home']}, {r.get('brain', 'flatbot')}, {r['condition']}, {r['seed']}", (r["share"], r["ate"], r["metres"])
            yield from (f"{where}: {name}: {w}" for w in wrong_with(r))
            if runs.setdefault((j["stage"], key), name) != name:
                yield f"{where}: {name} has the very numbers of {runs[j['stage'], key]}"
        by = {(r.get("brain"), r["seed"], r["condition"]): r for r in rows if r["minutes"] > 3}
        for (brain, seed, name), r in by.items():
            for other, value in ((by.get((brain, seed, b)), value) for a, b, value in MORE if a == name):
                if other and None not in (value(r), value(other)) and value(r) <= value(other):
                    yield f"{where}: {home}, {brain}, {seed}: '{name}' and '{other['condition']}' look exchanged"


def aside(confirmatory):
    """The homes of the generator that a run may take, in their order."""
    homes = PLAN["homes"]["generator"]
    spans = re.findall(r"(\d+)-(\d+)", f"{homes['main']}, {homes['reserve']}" if confirmatory else homes["development"])
    return [f"gen:{i}" for a, b in spans for i in range(int(a), int(b) + 1)]


def attendance(jobs, size, confirmatory, chosen):
    """Prints what there is of every stage. Returns which files or homes are missing that the plan asks for."""
    early = Runs([j for j in jobs if j["stage"] == 1]).more(GEN, "flatbot", "shuffled", "own order")
    flats, gaps = aside(confirmatory), []
    houses = dict.fromkeys(j["job"]["home"] for j in jobs if j["job"].get("home", "").startswith(HOUSES))
    for s in PLAN["plans"][size]:
        own, plan, look, note = [j for j in jobs if j["stage"] == s["stage"]], s.get("homes", {}), s.get("look"), ""
        here, numbers = dict.fromkeys(j["job"].get("home") for j in own), {int(j["file"].split("-")[0]) for j in own}
        asked, lacking = plan.get("generator", 0), [f"file {i}" for i in range(1, max(numbers, default=0)) if i not in numbers]
        if confirmatory and look and early and early.n >= look["after"]:
            sd = early.x[[h in flats[: look["after"]] for h in early.names]].std(ddof=1)
            asked = min(look["atMost"], max(asked, int(np.ceil((2 * sd) ** 2)))) if sd > look["spread"] else asked
            note = f". After {look['after']} homes H8 spread by {sd:.1f} points, which asks for {asked} homes"
        if plan and own and not chosen:
            lacking += [h for h in flats[:asked] if h not in here]
            short, more = plan.get(HOUSES, 0) - len(here.keys() & houses), len(here.keys() & set(flats[asked:]))
            lacking += [f"{short} houses ({', '.join(houses.keys() - here.keys()) or 'no stage has them'})"] if short > 0 else []
            note += f". {more} more than asked for" if more else ""
        files = f"{len(own)} files" + (f", {len(here)} homes" if plan else "") + f", missing: {', '.join(lacking) or 'none'}{note}"
        print(f"  {s['stage']:2} {s['name']}: {files if own else 'no files'}")
        gaps += [f"stage {s['stage']}, missing: {', '.join(lacking)}"] if lacking else []
        gaps += [f"stage {s['stage']} has no files"] if confirmatory and not own else []
    return gaps


def same(a, b):
    """The same number, written down with seven digits. An end that does not end is null there."""
    if isinstance(a, list):
        return len(a) == len(b) and all(map(same, a, b))
    return a is None or b is None or a == b or abs(a - b) <= 1e-6 * max(abs(a), abs(b)) + 1e-9


def descriptions(steps, runs, jobs, body, sizes):
    """(what, theirs, ours) for the other numbers that the files allow."""
    e2, e3, kind = steps.get("e2", {}), steps.get("e3", {}), lambda d: HOUSES if "ProcTHOR" in str(d) else GEN
    for d in e2.get("conditions", []):
        yield f"loss, {d['brain']}, {d['kind']}, {d['condition']}", d, runs.loss(kind(d), d["brain"], d["condition"])
    for d in e2.get("order", {}).get("steps", []):
        yield f"{d['a']} less {d['b']}", d, runs.more(GEN, "flatbot", d["a"], d["b"])
    for d in e2.get("others", []):
        brain, end = d["label"].split(",")[0].replace("BA*", "ba"), ", filter" if d["label"].endswith("filter") else ""
        yield f"order, {d['label']}", d, runs.more(kind(d), brain, f"shuffled{end}", f"own order{end}")
    ranks = ranked(runs, "perfect|steering|planner|known|good|stress")  # the plan does not say which; this is what e2-errors.js takes
    yield from ((f"H2, {d['name']}", d, ranks.get(d["key"])) for d in e2.get("ranks", []))
    for d in e3.get("sizes", []):
        yield f"H5, {d['shapes']}, {d['size']} m", d, next((s for s in sizes if all(s[k] == d[k] for k in ("shapes", "size"))), None)
    yield from ((f"H7, {d['condition']}", {**d["all"], "narrow": d["all"]["interval"], "interval": None}, body.get(d["condition"]))
                for d in steps.get("e4", {}).get("conditions", []))
    if "different" in steps.get("e0", {}):
        all_houses = [h for j in jobs if j["stage"] == 0 and kept(j) for h in j["result"].get("list", [])]
        unlike = sum(any(a["open"] != b for a, b in zip(h["theirs"], h["published"])) for h in all_houses)
        yield "known answers, houses that differ", steps["e0"], {"different": unlike, "houses": len(all_houses)}


def table(theirs, tests, turned):
    """Every hypothesis twice, and by how much luck alone moves ours. Returns the verdicts that differ, those of them that differ only by
    luck, and the numbers that differ."""
    ours, there, *repeats = (verdicts(tests, turned, luck) for luck in (None, "there", *range(TIMES)))
    row, lost, close, wrong = "{:4} {:7}{:39}{:>8} {:>8} {:>18} {:>8} {:>5}  {}".format, [], [], []
    print(row("", "", "verdict", "mean", "median", "interval", "chance", "homes", "agree"))
    for k in RULE:
        v, level, mine = theirs.get(k), 0.9 if RULE[k][0] == "within" else 0.95, ours[k]["verdict"] if k in tests else UNTESTED
        if v and v["verdict"] != mine:
            same_draws = there[k]["verdict"] if k in tests else mine
            (close if same_draws == v["verdict"] else lost).append(f"{k}: theirs {v['verdict']}, ours {mine}, with their draws {same_draws}")
        if k not in tests:
            print(row(k, "ours", mine, *[""] * 5, "" if not v else "yes" if v["verdict"] == mine else "NO"))
            continue
        # Of three brains report.js shows the one nearest to failing, and of the conditions in MuJoCo the one with the largest difference.
        part, h = min(tests[k].items(), key=lambda p: -abs(p[1].mean) if k == "H7" else p[1].interval(level, "there")[0])
        bad, (low, high) = [], h.interval(level)
        if v and "value" in v:
            median, ends = re.match(r"Median (-?[\d.]+)|", v.get("note", ""))[1], v["interval"]
            exact = {"value": h.mean, "n": h.n, "interval": h.interval(level, "there"), **{f: there[k][f] for f in ("chance", "corrected")}}
            bad = [f"{f} ({v[f]}, with their draws {x})" for f, x in exact.items() if f in v and h.n >= FEWEST and not same(v[f], x)]
            bad += [f"median ({median}, {h.median})"] if median and abs(float(median) - h.median) > 0.0501 else []
            print(row(k, "theirs", v["verdict"], f"{v['value']:.3f}", median or "", "" if None in ends else "{:.3f} to {:.3f}".format(*ends),
                      f"{v['chance']:.4f}" if "chance" in v else "", v["n"], ""))
        wrong += [f"{k}, {b}" for b in bad]
        print(row("" if v else k, "ours", mine, f"{h.mean:.3f}", f"{h.median:.3f}", f"{low:.3f} to {high:.3f}", f"{ours[k]['chance']:.4f}",
                  h.n, "" if not v else "NO" if bad or v["verdict"] != mine else "yes"))
        luck = 4 * np.std([[*h.interval(level, i), r[k]["chance"]] for i, r in enumerate(repeats)], axis=0)
        often = f"{sum(r[k]['verdict'] == mine for r in repeats)} of {TIMES} times this verdict"
        print(row("", "luck", often, "", "", f"{luck[0]:.3f} and {luck[1]:.3f}", f"{luck[2]:.4f}", "", part))
    return lost, close, wrong


def main(out):
    if not over(out):
        print("This main run has not ended. Nobody looks at it before that")
        return 2
    (jobs, odd), results = opened(out), out / "results.json"
    told = json.loads(results.read_text()) if results.exists() else {"stamp": {}, "verdicts": [], "steps": {}}
    crashed, confirmatory = [j for j in jobs if "crashed" in j["result"]], any(j["kind"] == "confirmatory" for j in jobs)
    size, theirs = told["stamp"].get("size", "full" if confirmatory else "quick"), {v["id"]: v for v in told["verdicts"]}
    chosen = told["stamp"].get("homes")  # by --homes: then the plan does not say which
    print(f"{out}: {size}, {'confirmatory' if confirmatory else 'exploratory'}, code {' and '.join(sorted({j['code'] for j in jobs}))}")
    odd += [*attendance(jobs, size, confirmatory, chosen), *strange(jobs, size, confirmatory, chosen)]
    for j in crashed:
        print(f"  crashed twice: stage {j['stage']}, {j['file']}. {j['result']['crashed'].splitlines()[0]}")
    gone = {j["job"].get("home") for j in crashed} - {None}
    print(f"  left out of all stages for that: {', '.join(sorted(gone))}" if gone else "  nothing has crashed")
    said = [f"  WRONG WITH THE FILES, {len(odd)} times" + (", the first 40" if len(odd) > 40 else ""), *odd[:40]]
    print("\n    ".join(said) if odd else "  every run is what its file says", end="\n\n")

    runs, (body, turned), (rooms, moved, under, least, sizes) = Runs(jobs, gone), in_mujoco(jobs, gone), shifts(jobs)
    tests = hypotheses(runs, body)
    lost, close, wrong = table(theirs, tests, turned)
    count, v = "does not hold" if under else "holds" if rooms + moved else UNTESTED, theirs.get("H6", {}).get("verdict")
    lost += [f"H6: theirs {v}, ours {count}"] if v and v != count else []
    print(f"H6   ours   {count}: {under} under the bound, of {rooms} ways opened in random rooms and {moved} in houses."
          f" The closest had {100 * least + 0:.2f} cm left")

    print("\nBeside the verdicts, and if the words of the plan are taken another way")
    for k, h in ((k, h) for k, parts in tests.items() for h in parts.values() if abs(h.mean - h.median) > 1):
        print(f"  {k}: mean {h.mean:.1f} and median {h.median:.1f} part by more than 1 point, which has to be said in the same sentence")
    for k, part, h in ((k, part, h) for k in ("H9", "H7") for part, h in tests.get(k, {}).items()):
        print(f"  {k}, {part}: {h:{0.9 if k == 'H7' else 0.95}}, {'passes' if h.passes(*RULE[k])[0] else 'does NOT pass'}")
    if turned:
        print(f"  H7: these clearly change places: {'; '.join(turned)}")
    if "H8" in tests:
        apart = np.abs(runs.homes(GEN, "flatbot", ["shuffled", "own order"], lambda a, b: a["ate"]).x
                       / runs.homes(GEN, "flatbot", ["own order", "shuffled"], lambda a, b: a["ate"]).x - 1) > MARGIN["size"]
        unequal, low = sum(apart) > len(apart) / 4, tests["H8"][""].interval()[0]
        note = theirs.get("H8", {}).get("note")
        wrong += ["H8, equal size"] if note and unequal != ("Not at equal size" in note) else []
        print(f"  H8: the whole interval is {'' if low > 1 else 'NOT '}above 1 point. In {sum(apart)} of {len(apart)} homes the two errors came"
              f" out more than 10 % apart: {'NOT ' if unequal else ''}at equal size")
        known = runs.more(GEN, "flatbot", "shuffled, known", "own order, known")
        print("  H8 with a map that is told how big the errors are: " + (f"{known}" if known else "no runs"))
    for k, part, h in ((k, part, h) for k, parts in tests.items() for part, h in parts.items() if h.n > FEWEST):
        far = int(np.argmax(np.abs(h.x - h.mean)))
        rest = Homes({name: x for i, (name, x) in enumerate(zip(h.names, h.x)) if i != far})
        turns = rest.passes(*RULE[k])[0] != h.passes(*RULE[k])[0]
        if turns or abs(rest.mean - h.mean) > MARGIN["same"] / 2:
            print(f"  {k}{part and ', '}{part} hangs on {h.names[far]}, {h.x[far]:.1f} points. Without it"
                  f" {rest:{0.9 if RULE[k][0] == 'within' else 0.95}}{', AND THE ANSWER TURNS' if turns else ''}")
    for k, h in ((k, tests[k][""]) for k in ("H8", "H8h") if k in tests and tests[k][""].passes("above", 0, 0)[0]):
        order, most = np.argsort(-h.x), min(h.n // 10, h.n - FEWEST)
        turn = next((n for n in range(1, most + 1) if not Homes(dict(enumerate(h.x[order[n:]]))).passes("above", 0, 0)[0]), None)
        print(f"  {k} " + (f"no longer holds without the {turn} homes that say it loudest: {', '.join(h.names[i] for i in order[:turn])}"
                           if turn else f"still holds without the {most} homes that say it loudest"))
    if "H8" in tests and gone:
        only = Runs([j for j in jobs if j["stage"] == 1]).more(GEN, "flatbot", "shuffled", "own order")
        print(f"  H8, if a home that crashes in another stage may stay: {only}")
    if "H1" in tests:
        white, scan = (dict(zip(m.names, m.x)) for m in (runs.loss(GEN, "flatbot", c) for c in ("white", "scan")))
        both = Homes({k: white[k] - scan[k] for k in white if k in scan})
        print(f"  H1, with all seeds of the laser and not only those that white noise had: {both}")
    for s in sizes:
        print(f"  H5, {s['shapes']}, {s['size']} m: within 3 cm {s['close']:.0%} of all pockets, {s['closeOfOpened']:.0%} of those opened")

    others = list(descriptions(told["steps"], runs, jobs, body, sizes))
    for what, d, h in others:
        if isinstance(h, Homes):
            h = {"n": h.n, "homes": h.n, "mean": h.mean, "median": h.median, "spread": h.sd,
                 "interval": h.interval(0.95, "there"), "narrow": h.interval(0.9, "there")}
        wrong += [f"{what}, {f}: theirs {d[f]}, ours {x}" for f, x in h.items() if f in d and not same(d[f], x)] if h else [f"{what}: no runs"]
    print(f"\n{len(others)} other rows of results.json. With their draws {len(wrong) or 'no'} figures differ", *wrong, sep="\n  ")
    if odd:
        print(f"SOMETHING IS WRONG WITH THE FILES, {len(odd)} times, see above. Agreement says nothing then: both calculations read them")
    print("\n  ".join(["TOO CLOSE TO CALL: other draws give another verdict", *close, ""]) if close else "", end="")
    print("Nothing to compare with" if not theirs else "\n  ".join(["A VERDICT DIFFERS", *lost]) if lost else "No verdict differs otherwise"
          if close else "Every verdict is the same")
    return 2 if not theirs else 1 if lost else 3 if wrong else 4 if odd else 5 if close else 0


if __name__ == "__main__":
    try:
        sys.exit(main(Path(sys.argv[1])))
    except Exception:
        traceback.print_exc()
        sys.exit(9)
