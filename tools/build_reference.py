"""Build app/reference.js from the transcribed charts in data/.

Loads each table once, gives every unit and weapon one uniform shape, and stops
if copies of the same table disagree or a unit points at something missing.
Run: python tools/build_reference.py
"""
import json
import re
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
problems, notes = [], []


def load(path):
    return json.loads((DATA / path).read_text(encoding="utf-8"))


def rows(path):
    return load(path)["rows"]


CW, AX = "12-unit-data-commonwealth", "13-unit-data-axis"
MOVE, CORE = "02-movement-stacking-zoc", "01-core-sequence-capability"

# ---------------------------------------------------------------- weapons
weapons = {}


def add_weapons(nat, path):
    for r in rows(path):
        weapons[f"{nat}|{r['type']}"] = {
            "name": r["type"], "cat": r["category"], "sp": r["self_propelled"], "cpa": r["cpa"],
            "zeroPlus": str(r.get("cpa_printed") or "").endswith("+"),
            "fuel": r["fuel_rate"], "bar": r["bar_column_shift"],
            "barEarly": r.get("bar_column_shift_before_gt_31"),
        }


add_weapons("cw", f"{CW}/4.47-tank-gun-characteristics.json")
add_weapons("cw", f"{CW}/4.48-french-149mm.json")
add_weapons("it", f"{AX}/4.48-italian-tank-gun-characteristics.json")
add_weapons("de", f"{AX}/4.49-german-tank-gun-characteristics.json")
# An Italian HQ holds one armored car point; its values are those of unit code vv.
RECCE_POINT = "Autoblinda 41 recce point (ID Code vv)"
weapons[f"it|{RECCE_POINT}"] = {"name": "Autoblinda 41", "cat": "recce", "sp": True, "cpa": 45,
                                "zeroPlus": False, "fuel": 1, "bar": -1, "barEarly": None}


def weapon_key(nat, name):
    for n in (nat, "it", "de", "cw"):
        if f"{n}|{name}" in weapons:
            return f"{n}|{name}"
    problems.append(f"unknown weapon {nat}|{name}")


# ------------------------------------------------------------- unit codes
# How a unit moves on its own. Not printed on the charts as such: read from the
# unit names and the notes in 3.4, 8.91 and chart 4.46. Players can override it.
MOTORCYCLE = {"de:g", "it:n", "it:aaa"}
FOOT_ABOVE_10 = {"cw:h", "cw:j", "it:p", "it:q", "it:r", "it:dd", "it:ee", "it:ff"}
CAMEL = {"it:yy"}
CLASSES = [("headquarters", "hq"), ("construction", "engineer"), ("engineer", "engineer"), ("tank", "tank"),
           ("infantry", "infantry"), ("artillery", "artillery"), ("anti-tank", "anti_tank"),
           ("anti-air", "anti_air"), ("light anti-air", "anti_air"), ("heavy anti-air", "anti_air"),
           ("reconnaissance", "recce")]
codes = {}
for nat, path in (("cw", f"{CW}/4.46a-unit-characteristics.json"),
                  ("it", f"{AX}/4.46b-italian-unit-characteristics.json"),
                  ("de", f"{AX}/4.46c-german-unit-characteristics.json")):
    for r in rows(path):
        key = f"{nat}:{r['id_code']}"
        cls = next((c for p, c in CLASSES if r["unit_type"].lower().startswith(p)), None)
        if not cls:
            problems.append(f"no class for {key} {r['unit_type']}")
        if key in MOTORCYCLE:
            mob = "motorcycle"
        elif key in CAMEL:
            mob = "camel"
        elif cls in ("infantry", "recce") and (r["cpa"] <= 10 or key in FOOT_ABOVE_10):
            mob = "foot"
        else:
            mob = "motorized"
        codes[key] = {
            "type": r["unit_type"], "cls": cls, "cpa": r["cpa"], "mob": mob,
            "fixedCpa": bool(r["cpa_fixed_regardless_of_assigned_toe"]),
            "plus": bool(r["historically_motorized"]), "max": r["max_toe"],
            "paren": bool(r["max_toe_parenthesized"]), "armored": r["armor_protection"] is not None
            and not r.get("halftracks_when_motorized"),
            "company": "company" in r["unit_type"].lower() or "coy" in r["unit_type"].lower(),
        }

# ------------------------------------------------------------------ units
units = {}


def arrival(a, ops=None):
    if a in ("D", None):
        return a
    return [a["gt"], a["ops"]] if isinstance(a, dict) else [a, ops]


def groups_for(nat, code, strength, wpns):
    """TOE groups: weapons first, then the unit's own (infantry, recce) points."""
    out = [{"w": weapon_key(nat, t), "toe": n} for t, n in wpns]
    armed = sum(n for _, n in wpns)
    own = strength or 0
    # Commonwealth sheets repeat the weapon total as the strength. A different
    # number (the Ramcke battalions' "N, 1 gun") means men in addition to the gun.
    if own and own != armed:
        out.append({"w": None, "toe": own})
    return out


def hq_sp(name):
    if re.search(r"\bDiv|Division", name):
        return 5
    return 2


sheets = {s["sheet_id"]: s for s in rows(f"{CW}/4.45-oa-sheets.json")}
for r in rows(f"{CW}/4.45-oa-units.json"):
    s = sheets[r["sheet_id"]]
    # Central India Horse counts as motorized infantry until it is trained (sheet note c).
    untrained = r.get("id_code_until_trained")
    code = f"cw:{untrained or r['id_code']}"
    c = codes[code]
    strength, top = r["toe_on_arrival"], r["max_toe"] or c["max"]
    if untrained:
        strength, top = min(strength or c["max"], c["max"]), c["max"]
    raw = r.get("untrained_morale_override")
    raw = s.get("untrained_morale_on_arrival") if raw is None else raw
    sp = hq_sp(r["name"]) if r["headquarters"] else (1 if c["cls"] == "artillery" else 0 if c["company"] else 1)
    units[r["unit_key"]] = {
        "name": r["name"], "side": "cw", "nat": s["nationality"], "sheet": s["name"], "parent": r["parent_key"],
        "code": code, "hq": r["headquarters"], "eng": bool(r["engineering_capability"]),
        "morale": s["basic_morale"], "moraleUntrained": raw, "max": top, "sp": sp, "spDerived": True,
        "arr": "D" if r["deployed_at_start"] else arrival(r["arrival_gt"], r["arrival_ops"]),
        "groups": groups_for("cw", code, strength, [(w["type"], w["toe"]) for w in r["weapons"] or []]),
    }
    if untrained:
        units[r["unit_key"]].update(trainedCode=f"cw:{r['id_code']}", trainedMax=r["max_toe"] or codes[f"cw:{r['id_code']}"]["max"])

for nat, label, f in (("de", "German", "german"), ("it", "Italian", "italian")):
    for s in rows(f"{AX}/4.45-{f}-oa-sheets.json"):
        # Headings print a name but have no counter: their units belong one level up.
        headings = {u["name"]: u["parent"] for u in s["units"] if u["row_type"] == "group_heading"}
        for u in s["units"]:
            if u["row_type"] in ("attached_cross_reference", "group_heading", "special"):
                continue
            key = f"{s['sheet']}|{u['name']}"
            if key in units:
                problems.append(f"duplicate unit {key}")
            code = f"{nat}:{u['id_code']}" if u["id_code"] else None
            toe = u["toe"] or {}
            wp = [(w["type"], w["count"]) for w in toe.get("weapons") or []]
            if any(t is None for t, _ in wp):
                notes.append(f"{key}: weapon not readable, left for the player")
            armed = [(t, n) for t, n in wp if t]
            up = u["parent"]
            while up in headings:
                up = headings[up]
            parent = f"{s['sheet']}|{up}" if up else None
            units[key] = {
                "name": u["name"], "side": "ax", "nat": label, "sheet": s["sheet"], "parent": parent, "code": code,
                "hq": "HQ" in u["name"], "eng": bool(u["engineering_capability"]), "morale": u["basic_morale"],
                "max": codes[code]["max"] if code else None, "sp": u["stacking_points"], "spDerived": False,
                "arr": arrival(u["arrival"]), "groups": groups_for(nat, code, toe.get("strength"), armed),
                "gap": any(t is None for t, _ in wp) or not code,
            }
            if not code:
                if "Tank" not in u["name"]:
                    problems.append(f"{key}: no unit code, and not a tank battalion")
                units[key].update(cls="tank", mob="motorized")
            # The 21st Panzer HQ replaces the 5th Light HQ in GT 58, stage 2 (sheet note a).
            if up == "21st Panzer Div HQ":
                units[key]["parentEarly"] = f"{s['sheet']}|5th Light Panzer Div HQ"
SYMBOLS = {"infantry battalion": ("infantry", "foot"), "machinegun battalion": ("infantry", "foot"),
           "anti-tank company": ("anti_tank", "motorized"), "artillery regiment": ("artillery", "motorized"),
           "engineer battalion": ("engineer", "motorized"), "motorcycle reconnaissance company": ("recce", "motorcycle")}
for r in rows(f"{AX}/4.45-missing-italian-divisions.json"):
    key = f"{r['division']}|{r['name']}"
    symbol = r["unit_type_from_symbol"] or ""
    units[key] = {
        "name": f"{r['name']}" if "Div" in r["name"] else f"{r['name']} ({r['division']})", "side": "ax",
        "nat": "Italian", "sheet": f"{r['division']} (no printed ratings)",
        "parent": f"{r['division']}|{r['division']} Div HQ" if r["counter_parent"] else None, "code": None,
        "hq": "HQ" in symbol, "eng": "engineer" in symbol.lower(), "morale": None, "max": None,
        "sp": r["stacking_points"], "spDerived": False,
        "arr": arrival(r["arrival"]), "groups": [], "gap": True,
    }
    if "HQ" not in symbol:
        if symbol not in SYMBOLS:
            problems.append(f"{key}: unknown symbol {symbol}")
        else:
            units[key]["cls"], units[key]["mob"] = SYMBOLS[symbol]
    else:
        units[key]["mob"] = "motorized"
for k, u in units.items():
    if u.get("parentEarly") and u["parentEarly"] not in units:
        problems.append(f"{k}: early parent {u['parentEarly']} not found")
    if u["parent"] and u["parent"] not in units:
        problems.append(f"{k}: parent {u['parent']} not found")
    if u["sp"] is None:
        notes.append(f"{k}: no Stacking Points printed")

# ----------------------------------------------------------------- charts
terrain = {}
for r in rows(f"{MOVE}/8.37-terrain-effects-chart.json"):
    if r["kind"] in ("hex", "hexside") and not r["same_as_hex_terrain"]:
        terrain[r["id"]] = {"name": r["terrain"], "kind": r["kind"], "foot": r["cp_non_motorized"],
                            "mot": r["cp_motorized"], "bp": r["breakdown_points"], "stack": r["stacking_limit"]}

trucks = {}
b = {str(r.get("type") or r.get("truck") or r.get("truck_type") or r.get("id")).lower().split()[0]: r for r in rows(f"{MOVE}/54.2-truck-characteristics.json")}
for r in rows("10-trucks-supply-ports-convoys/54.2-truck-characteristics.json"):
    trucks[r["type"]] = {"cpaInf": r["cpa_infantry"], "cpaGuns": r["cpa_guns"], "inf": r["cap_infantry_toe"],
                         "tank": r["fuel_capacity"], "bar": r["breakdown_adjustment_columns"],
                         "fuel": r["fuel_consumption_factor"],
                         "cap": {k: r[f"cap_{k}"] for k in ("ammo", "fuel", "stores", "water")}}
    twin = b.get(r["type"])
    if not twin:
        problems.append(f"54.2: no {r['type']} row in domain 02")

breakdown = [{"label": r["label"], "min": r["bp_min"], "max": r["bp_max"],
              "results": [[x["from"], x["to"], x["percent"]] for x in r["results"]]}
             for r in sorted(rows("05-reinforcement-breakdown-repair/21.38-breakdown-table.json"),
                             key=lambda r: r["column_index"])]
ROLLS = [10 * a + d for a in range(1, 7) for d in range(1, 7)]
for col in breakdown:
    for roll in ROLLS:
        if sum(lo <= roll <= hi for lo, hi, _ in col["results"]) != 1:
            problems.append(f"21.38 column {col['label']}: roll {roll} not covered exactly once")

# The breakdown ratings exist twice; the numbers must agree (names are spelled differently).
bars = Counter((r["category"], r["bar"]) for r in rows("05-reinforcement-breakdown-repair/21.14-breakdown-adjustment-ratings.json")
               if r["category"] in ("tank", "sp_gun"))
mine = Counter(("tank" if w["cat"] == "tank" else "sp_gun", w["bar"]) for w in weapons.values()
               if w["bar"] is not None and w["cat"] != "recce")
if bars != mine:
    problems.append(f"breakdown ratings differ: 21.14 {dict(bars)} / weapon charts {dict(mine)}")

seasons = [{"season": r["season"], "gts": r["game_turns"],
            **{k: r[k] for k in ("normal", "hot", "sandstorm", "rainstorm")}}
           for r in rows("06-engineers-construction-misc/29.6-weather-table.json")]
places = [{"name": r["place"], "hexes": r["hexes"], "city": r["major_city"]}
          for r in rows(f"{MOVE}/important-locations.json")]
cohesion = [{"at": r["at_or_below"], "case": r["case"], "effect": r["effect"]}
            for r in rows(f"{CORE}/cohesion-thresholds.json")]
turns = {r["game_turn"]: r["label"] for r in rows(f"{CORE}/game-turn-record-track.json")}

scenarios = [{"id": r["id"], "name": r["name"], "gt": r["start"]["gt"], "ops": r["start"]["ops"]} for r in rows("11-scenarios/scenarios.json")]

ref = {"version": 1, "scenarios": scenarios, "units": units, "codes": codes, "weapons": weapons, "terrain": terrain, "trucks": trucks,
       "breakdown": breakdown, "seasons": seasons, "places": places, "cohesion": cohesion, "turns": turns}

print(f"{len(units)} units, {len(weapons)} weapons, {len(codes)} unit codes, {len(turns)} game-turns")
for n in notes:
    print("note:", n)
if problems:
    raise SystemExit("PROBLEMS\n" + "\n".join(problems))
out = ROOT / "app" / "reference.js"
out.write_text("// Generated by tools/build_reference.py. Do not edit.\nwindow.CNA_REF = "
               + json.dumps(ref, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
print(f"wrote {out.relative_to(ROOT)} ({out.stat().st_size // 1024} KB)")
