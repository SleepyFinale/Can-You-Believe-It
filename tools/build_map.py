"""Build data/15-map/map.json and app/mapdata.js: terrain and hexsides of maps A to E.

The facts come from the public-domain (CC0) data of the CNA Living Rules project,
github.com/memoriesadrift/cna, data/map. Import a fresh copy with:
    python tools/build_map.py --from PATH/TO/cna
Without --from, only app/mapdata.js is written again, after the same checks.
"""
import argparse
import json
import re
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "15-map" / "map.json"
SIZE = {"A": (56, 33), "B": (61, 33), "C": (51, 33), "D": (42, 33), "E": (44, 34)}
TERRAIN = {"clear": ".", "gravel": "g", "salt-marsh": "s", "heavy-vegetation": "v", "rough": "r", "mountain": "m",
           "delta": "d", "desert": "e", "major-city": "M", "swamp": "w", "sea": "~"}
FEATURE = {"slope": "slope", "escarpment": "escarpment", "ridge": "ridge", "wadi": "wadi", "major-river": "major_river", "minor-river": "minor_river",
           "road": "road", "track": "track", "railroad": "rail", "unfinished-road": "road_plan", "unfinished-railroad": "rail_plan", "coast": "water"}


def near(h):
    """The six neighbours. Odd rows stand half a hex west; column 33 of a map touches column 1 of the next."""
    s, r, c = "ABCDE".index(h[0]), int(h[1:3]), int(h[3:]); x = 33 * s + c; odd = r % 2
    out = []
    for dr, dx in ((0, -1), (0, 1), (-1, -1 if odd else 0), (-1, 0 if odd else 1), (1, -1 if odd else 0), (1, 0 if odd else 1)):
        y, rr = x + dx, r + dr
        if y < 1:
            continue
        i = min(4, (y - 1) // 33); out.append(f"{'ABCDE'[i]}{rr:02d}{y - 33 * i:02d}")
    return out


def fetch(src):
    src = Path(src) / "data" / "map"; read = lambda n: json.loads((src / n).read_text(encoding="utf-8"))
    hexes = {h["id"]: h for h in read("hexes.json")["hexes"] if h["sheet"] in SIZE}
    rows = {s: ["".join(TERRAIN[hexes[f"{s}{r:02d}{c:02d}"]["terrain"]] if f"{s}{r:02d}{c:02d}" in hexes else " " for c in range(1, n + 1)) for r in range(1, m + 1)] for s, (m, n) in SIZE.items()}
    sides = {v: set() for v in FEATURE.values()}

    # The source leaves these two open. The slope line they belong to (B1606, B1706, B1707) is high on the side of B1706.
    open_up = {"B1705B1706": "B1706", "B1706B1805": "B1706"}

    def put(names, a, b, up):
        up = up or open_up.get(a + b)
        for f in names:
            k = FEATURE[f]
            sides[k].add(up + (b if up == a else a) if k in ("slope", "escarpment") else min(a, b) + max(a, b))

    for x in read("hexsides.json")["hexsides"]:
        if x["b"] and x["a"][0] in SIZE:
            put(x["features"], x["a"], x["b"], x["up"])
    for seam in read("seams.json")["seams"]:
        for p in seam["pairs"]:
            put(p["features"], p["west"], p["east"], p.get("up"))
    fix = json.loads((OUT.parent / "corrections.json").read_text(encoding="utf-8"))
    norm = lambda k, x: x if k in ("slope", "escarpment") else min(x[:5], x[5:]) + max(x[:5], x[5:])
    for k, l in fix["remove"].items():
        for x in l:
            sides[k].remove(norm(k, x))
    for k, l in fix["add"].items():
        for x in l:
            assert norm(k, x) not in sides[k], f"{k} {x} is there already"
            sides[k].add(norm(k, x))
    land = lambda h: h in hexes and hexes[h]["terrain"] != "sea"
    # The source calls a hex "sea" when it is mostly water. A road, track or railroad printed in it shows that it has a strip of land (seen on the scan at A5230).
    strip = sorted({h for k in ("road", "track", "rail") for x in sides[k] for h in (x[:5], x[5:]) if not land(h)})
    print("Coastal strips with a road, track or railroad:", strip)
    for h in strip:
        r, c = int(h[1:3]) - 1, int(h[3:]) - 1; rows[h[0]][r] = rows[h[0]][r][:c] + "." + rows[h[0]][r][c + 1:]
        hexes[h] = {"id": h, "terrain": "clear", "settlement": None, "coastal": True}
    for k, l in sides.items():
        wet = {x for x in l if not (land(x[:5]) and land(x[5:]))}
        if wet:
            print(f"{k}: left out {len(wet)} on the shore, where no land unit can cross: {sorted(wet)[:4]}"); l -= wet
    names = {}
    for p in read("places.json")["places"]:
        for h in p.get("hexes") or [p["hex"]]:
            if h[0] in SIZE:
                names[h] = re.sub(r" \(.*\)$", "", p["name"])
    country = read("regions.json")["split_sheet"]
    return {"source": "CNA Living Rules, github.com/memoriesadrift/cna, data/map (CC0-1.0), commit 7806771d", "rows": rows,
            "settled": {k: sorted(h for h, x in hexes.items() if x["settlement"] == k) for k in ("village", "bir", "oasis")},
            "coast": sorted(h for h, x in hexes.items() if x["coastal"]), "sides": {k: sorted(v) for k, v in sides.items()}, "names": names,
            "egypt": [country["first_east_col"][str(r)] for r in range(1, 52)]}


def check(m):
    """Stop on anything that cannot be right."""
    at = lambda h: m["rows"][h[0]][int(h[1:3]) - 1][int(h[3:]) - 1]
    for k, l in m["sides"].items():
        for x in l:
            a, b = x[:5], x[5:]
            assert b in near(a) and a in near(b), f"{k}: {a} and {b} do not touch"
            assert at(a) not in "~ " and at(b) not in "~ " or k in ("water",), f"{k}: {a} {b} lies in the sea"
    ref = (ROOT / "app" / "reference.js").read_text(encoding="utf-8"); ref = json.loads(ref[ref.index("{"):ref.rindex("}") + 1])
    for p in ref["places"]:
        for h in p["hexes"]:
            assert at(h) not in "~ ", p
            assert (at(h) == "M") == p["city"], f"{p['name']} {h}: city or not"
    for n, h in (("Tobruk", "C4807"), ("Benghazi", "A4827"), ("Derna", "B5925"), ("Mersa Matruh", "D3714"), ("Alexandria", "E3714")):
        assert h in m["coast"], f"{n} is not on the coast"


a = argparse.ArgumentParser(); a.add_argument("--from", dest="src"); a = a.parse_args()
if a.src:
    OUT.parent.mkdir(exist_ok=True); OUT.write_text(json.dumps(fetch(a.src), indent=1), encoding="utf-8", newline="\n")
m = json.loads(OUT.read_text(encoding="utf-8")); check(m)
(ROOT / "app" / "mapdata.js").write_text("/* Built by tools/build_map.py. Do not edit. Map facts: " + m["source"] + " */\nwindow.CNA_MAP = " + json.dumps(m, separators=(",", ":")) + ";\n", encoding="utf-8", newline="\n")
print({k: len(v) for k, v in m["sides"].items()}, Counter("".join("".join(r) for r in m["rows"].values())))
