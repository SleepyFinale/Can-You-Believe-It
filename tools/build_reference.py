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
RATED = [("aa", "anti_air"), ("bar", "barrage"), ("at", "anti_armor"), ("vul", "vulnerability"),
         ("prot", "armor_protection"), ("off", "close_assault_off"), ("def", "close_assault_def")]


def ratings(r):
    """Combat ratings per TOE point. A printed dash is left out."""
    out = {k: r[long] for k, long in RATED if r[long] is not None}
    paren = list(r.get("parenthesized") or [])
    if r.get("close_assault_def_parenthesized"):
        paren.append("close_assault_def")
    if paren:
        out["paren"] = [k for k, long in RATED if long in paren]
    if "Anti-Armor is 0 until" in (r.get("note") or ""):
        out["atFrom"] = 63
    if r.get("halftracks_when_motorized"):
        out["half"] = True
    return out


def add_weapons(nat, path):
    for r in rows(path):
        weapons[f"{nat}|{r['type']}"] = {
            "name": r["type"], "cat": r["category"], "sp": r["self_propelled"], "cpa": r["cpa"],
            "zeroPlus": str(r.get("cpa_printed") or "").endswith("+"),
            "fuel": r["fuel_rate"], "bar": r["bar_column_shift"],
            "barEarly": r.get("bar_column_shift_before_gt_31"), "r": ratings(r),
        }


add_weapons("cw", f"{CW}/4.47-tank-gun-characteristics.json")
add_weapons("cw", f"{CW}/4.48-french-149mm.json")
add_weapons("it", f"{AX}/4.48-italian-tank-gun-characteristics.json")
add_weapons("de", f"{AX}/4.49-german-tank-gun-characteristics.json")
# An Italian HQ holds one armored car point; its values are those of unit code vv.
RECCE_POINT = "Autoblinda 41 recce point (ID Code vv)"
weapons[f"it|{RECCE_POINT}"] = {"name": "Autoblinda 41", "cat": "recce", "sp": True, "cpa": 45,
                                "zeroPlus": False, "fuel": 1, "bar": -1, "barEarly": None,
                                "r": {"at": 1, "prot": 1, "off": 3, "def": 2}}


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
            "r": ratings(r),
        }
        # Weapon points a headquarters may hold, and the lower maximum of a battalion with only US tanks.
        if cls == "hq" and r.get("assignable_weapon_toe"):
            codes[key]["holds"] = sorted({{"light_aa": "anti_air", "heavy_aa": "anti_air"}.get(k, k) for k in r["assignable_weapon_toe"]})
        if r.get("max_toe_if_all_us_tanks"):
            codes[key]["maxUS"] = r["max_toe_if_all_us_tanks"]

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


# Values the print leaves out, each with its source or reasoning (data/16-rulings/gaps.json).
gaps = json.loads((ROOT / "data" / "16-rulings" / "gaps.json").read_text(encoding="utf-8"))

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
        "code": code, "ctr": r["counter"], "hq": r["headquarters"], "eng": bool(r["engineering_capability"]),
        "morale": s["basic_morale"], "moraleUntrained": raw, "max": top, "sp": sp, "spDerived": True,
        # The sheet prints 3/20 for the 22nd Armored; the schedule brings it, with its trucks, at 51/2.
        "arr": [51, 2] if r["unit_key"].startswith("22nd-armored-brigade/") else "D" if r["deployed_at_start"] else arrival(r["arrival_gt"], r["arrival_ops"]),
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
                pass  # gaps.json settles it
            armed = [(t, n) for t, n in wp if t]
            up = u["parent"]
            while up in headings:
                up = headings[up]
            parent = f"{s['sheet']}|{up}" if up else None
            units[key] = {
                "name": u["name"], "side": "ax", "nat": label, "sheet": s["sheet"], "parent": parent, "code": code, "ctr": u["counter"],
                "hq": "HQ" in u["name"], "eng": bool(u["engineering_capability"]), "morale": u["basic_morale"],
                "max": codes[code]["max"] if code else None, "sp": u["stacking_points"], "spDerived": False,
                "arr": arrival(u["arrival"]), "groups": groups_for(nat, code, toe.get("strength"), armed),
                "gap": any(t is None for t, _ in wp) or not code,
            }
            land = {weapon_key(nat, w["type"]): w["max_points_vs_land"] for w in toe.get("weapons") or [] if w.get("max_points_vs_land")}
            if land:
                units[key]["land"] = land            # emplaced guns: how many of them can bear on land targets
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
        "nat": "Italian", "sheet": r["division"],
        "parent": (f"{r['division']}|{bn[1]} Infantry Regt HQ" if (bn := re.fullmatch(r"[IVX]+/(\d+) Infantry Bn", r["name"])) else f"{r['division']}|{r['division']} Div HQ") if r["counter_parent"] else None, "code": None, "ctr": r["counter"],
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
def fill(k, why, **values):
    if k not in units:
        problems.append(f"gaps.json names an unknown unit {k}")
        return
    units[k].update(values, filled=why)


for k, x in gaps["divisions"]["units"].items():
    code = f"it:{x['code']}"
    if units[k]["groups"] or not units[k]["gap"] or codes[code]["cls"] not in (units[k].get("cls"), None) and not units[k]["hq"]:
        problems.append(f"{k}: the filled-in code {x['code']} does not fit")
    fill(k, f"Not in the rulebook. From {gaps['divisions']['source']}.", code=code, max=x["max"], morale=x["morale"], groups=groups_for("it", code, x["strength"], x["weapons"]), gap=False)
for k, x in gaps["codes"].items():
    fill(k, x["why"], code=f"it:{x['code']}", max=codes[f"it:{x['code']}"]["max"], gap=False)
for k, x in gaps["weapons"].items():
    fill(k, x["why"], groups=groups_for("de", units[k]["code"], None, x["weapons"]), gap=False)
for k, a in gaps["arrivals"]["units"].items():
    old = units[k]["arr"]
    fill(k, f"{gaps['arrivals']['why']} It says GT {old[0]}/{old[1]}.", arr=a)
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

SUP, TRK = "09-logistics-fuel-ammo-stores-water", "10-trucks-supply-ports-convoys"
dump_cap = {r["location"]: None if r["unlimited"] else {k: r[k] for k in ("ammo", "fuel", "stores", "water")}
            for r in rows(f"{TRK}/54.13-supply-dump-capacity.json")}
wells = {}
for r in rows(f"{SUP}/52.7-water-availability.json"):
    if r["die"]:
        wells.setdefault(r["source_type"], {})[r["die"]] = [r["water_points"], bool(r["depletion_check"])]
for kind in ("village", "bir"):
    if sorted(wells.get(kind, {})) != [1, 2, 3, 4, 5, 6]:
        problems.append(f"52.7: {kind} does not cover rolls 1 to 6")
evaporation = [{"trigger": r["trigger"], "side": {"axis": "ax", "commonwealth": "cw"}.get(r["side"]), "from": r["game_turn_from"],
                "to": r.get("game_turn_to"), "pct": r["percent"]} for r in rows(f"{SUP}/49.3-evaporation-rates.json")]
supply = {"dumpCap": dump_cap, "wells": wells, "evaporation": evaporation,
          "demolition": {r["modified_die"]: r["percent_destroyed"] for r in rows(f"{TRK}/54.17-supply-dump-demolition.json")},
          "tons": {r["item"]: r["tons"] for r in rows(f"{TRK}/54.5-equivalent-weights.json") if r["item"] in ("ammo", "fuel", "stores", "water")},
          "unlimited": sorted(h for r in rows(f"{TRK}/57-commonwealth-supply-sources.json") for h in r["hexes"])}

# ----------------------------------------------------------------- combat
FIGHT = "03-combat"
barrage = {}
for r in rows(f"{FIGHT}/12.6-barrage-crt.json"):
    cols = barrage.setdefault(r["targetClass"], [])
    while len(cols) <= r["columnIndex"]:
        cols.append([])
    cols[r["columnIndex"]].append([r["diceMin"], r["diceMax"], r["toeLost"], int(r["pinned"])])
for name, cols in barrage.items():
    for i, col in enumerate(cols):
        if any(sum(lo <= x <= hi for lo, hi, *_ in col) != 1 for x in ROLLS):
            problems.append(f"12.6 {name} column {i}: a roll is not covered exactly once")
anti_armor = [r["damage"] for r in sorted(rows(f"{FIGHT}/14.6-anti-armor-crt.json"), key=lambda r: r["rowIndex"])]
if len(anti_armor) != 18 or any(len(r) != 17 for r in anti_armor):
    problems.append("14.6: expected 18 rows of 17 columns")
assault = []
for r in rows(f"{FIGHT}/15.79-close-assault-crt.json"):
    a, d = r["attacker"], r["defender"]
    loss = lambda s: [[x["diceMin"], x["diceMax"], x["lossPercent"]] for x in s["losses"]]
    for s in (a, d):
        if any(sum(lo <= x <= hi for lo, hi, _ in loss(s)) != 1 for x in ROLLS):
            problems.append(f"15.79 {r['label']}: a roll is not covered exactly once")
    assault.append({"label": r["label"].replace("-", "\u2212").replace("+0", "0"), "min": r["differentialMin"], "max": r["differentialMax"],
                    "a": {"loss": loss(a), "cap": a["capturedSums"], "eng": a["engagedSums"]},
                    "d": {"loss": loss(d), "cap": d["capturedSums"], "ret": [d[f"retreat{n}Sums"] for n in (1, 2, 3)]}})
shifts = {r["terrain"]: {"kind": r["kind"], "bar": r["barrageShift"], "at": r["antiArmorShift"], "ca": r["closeAssaultShift"],
                         "never": r["antiArmorProhibited"]} for r in rows(f"{FIGHT}/8.37-combat-shifts.json")}
morale = {r["cohesion"]: [["s" if x["result"] == "surrender" else x["result"], x["dice_from"], x["dice_to"]] for x in r["results"]]
          for r in rows("04-patrols-morale-organization/17.4-morale-modification.json")}
if sorted(morale) != list(range(-17, 9)):
    problems.append("17.4: Cohesion rows are not -17 to 8")
combat = {"barrage": barrage, "antiArmor": anti_armor, "assault": assault, "shifts": shifts, "morale": morale,
          "size": [[r["largerSP"], r["smallerSP"], r["shift"]] for r in rows(f"{FIGHT}/15.53-organization-size.json")],
          "captured": {r["die"]: r["percentCaptured"] for r in rows(f"{FIGHT}/15.89-prisoners-captured.json")}}

# ------------------------------------------------- turn sequence and schedule
sequence = [{"id": r["id"], "name": r["name"], "who": r["actor"], "module": r["module"], "scope": r["scope"], "text": r["summary"] or ""}
            for r in sorted(rows(f"{CORE}/sequence-of-play.json"), key=lambda r: r["order"]) if r["level"] != "instruction"]
ids = [r["id"] for r in sequence]
sequence = [r for r in sequence if not any(o != r["id"] and o.startswith(r["id"] + ".") for o in ids)
            and not (r["id"] == "V")]
initiative = [{"side": "cw" if r["side"] == "Commonwealth" else "ax", "from": r["gt_from"], "to": r["gt_to"], "rommel": r["rommel_on_map"],
               "german": r["german_combat_units_on_map"], "rating": r["rating"]} for r in rows(f"{CORE}/initiative-ratings.json")]


def truck_text(t):
    if not t:
        return ""
    return "; ".join(", ".join(f"{x[k]} {k}" for k in ("light", "medium", "heavy") if x.get(k))
                     + (f" for {x['for']}" if x.get("for") else "") for x in (t if isinstance(t, list) else [t]))


schedule = []
for r in rows(f"{CW}/4.43a-reinforcement-withdrawal-schedule.json"):
    t = truck_text(r["trucks"])
    if r["event"] == "withdraw" and r["tpt_truck_value"]:
        t = f"take at least {r['tpt_truck_value']} Truck Value Points"
    schedule.append({"side": "cw", "gt": r["gt"], "ops": r["ops"], "what": r["event"], "text": r["units"], "trucks": t})
for r in rows(f"{AX}/4.43b-axis-reinforcement-schedule.json"):
    names = []
    for u in r["units"] or []:
        n = f"{u['unit']}{' HQ only' if u['hq_only'] else ''}"
        if u["arrives_attached"]:
            n += f" with {', '.join(map(str, u['arrives_attached']))}"
        if u["arrives_without"]:
            n += f" without {', '.join(map(str, u['arrives_without']))}"
        names.append(n)
    schedule.append({"side": "ax", "gt": r["gt"], "ops": r["ops"], "what": "arrive", "trucks": truck_text(r["trucks"]),
                     "text": "; ".join(names) or f"Trucks for {r['trucks_alone_for'] or 'any unit'}"})
schedule += gaps["schedule"]
schedule.sort(key=lambda r: (r["side"] != "cw", r["gt"], r["ops"]))
PLAIN = {"squadron_withdrawal": "Withdraw the air squadrons listed on chart 34.84", "fleet_reinforcement": "Ships arrive (30.0)"}
events = []
for r in rows("14-record-sheets/turn-track-events.json"):
    text = PLAIN.get(r["type"], r["action"])
    if "data/" in (r["note"] or "") or "docs/" in text:
        text = "The 21st Panzer HQ replaces the 5th Light HQ"
    if r["type"] == "squadron_withdrawal" and r["rule_agrees"] is False:
        continue  # the chart has none for that turn
    events.append({"side": {"Axis": "ax", "Commonwealth": "cw"}.get(r["side"], "both"), "gt": r["game_turn"], "ops": r["op_stage"], "text": text})
if any("data/" in e["text"] or "docs/" in e["text"] for e in events):
    problems.append("a turn-track event names a project file")

FIX = "05-reinforcement-breakdown-repair"
repair = {"broken": [{"min": r["die_min"], "max": r["die_max"], "trucks": r["field_truck_units"], "recce": r["field_recce"],
                      "field": [r["field_tank_percent"], r["field_tank_ignore_if_single"]], "temp": [r["temporary_percent"], r["temporary_ignore_if_single"]],
                      "major": [r["major_percent"], r["major_ignore_if_single"]]} for r in rows(f"{FIX}/22.8-broken-down-repair.json")],
          "destroyed": {r["die"]: {"field": r["field"], "de": r["axis_german"], "it": r["axis_italian"], "axcw": r["axis_commonwealth"], "cw": r["cw_facility"]}
                        for r in rows(f"{FIX}/22.44-destroyed-tank-repair.json")}}
# ------------------------------------------------- Replacement Points (20.6, 20.7)
PER = {"game_turn": "turn", "calendar_month": "month", "month": "month", "two_weeks": "half", None: None}
RENAME = {("cw", "Light AA"): "Light AA (Bofors 40mm)", ("cw", "Heavy AA"): 'Heavy AA (3.7")'}
items = {}


def pool_item(nat, r, periods, tons=None, delay=2):
    name, truck, w, cat = r["item"], None, None, None
    if name.endswith(" Truck"):
        nat, truck, cat = "ax", name.split()[0].lower(), "truck"
    elif name == "Infantry":
        cat = "infantry"
    elif re.match(r"(Armou?red|Armed) Rec", name):
        cat, name = "recce", "Armored recce and armored cars"
        w = f"it|{RECCE_POINT}" if nat == "it" else None
    else:
        w = f"{nat}|{RENAME.get((nat, name), name)}"
        if w not in weapons:
            problems.append(f"replacement pool: unknown weapon {w}")
            return
        name, cat = weapons[w]["name"], weapons[w]["cat"]
    items[f"{nat}:{truck or w and w.split('|')[1] or cat}"] = {
        "side": "cw" if nat == "cw" else "ax", "nat": nat, "name": f"{name}s" if truck else name, "cat": cat, "w": w, "truck": truck, "tons": tons, "delay": delay, "periods": periods}


for r in rows(f"{CW}/20.78C-production-chart.json"):
    pool_item("cw", r, [{"n": r["total"], "max": r["max_per_period"], "per": PER[r["period"]], "from": r["first_gt"], "to": r["last_gt"]}])
for r in rows(f"{AX}/20.66-axis-replacement-pool.json"):
    pool_item({"German": "de", "Italian": "it"}.get(r["chart"].split()[-1], "ax"), r,
              [{"n": p["number"], "max": p["max"], "per": PER[p["max_per"]], "from": p["first_planning_gt"], "to": p["last_planning_gt"]} for p in r["periods"]],
              r["tonnage_per_point"], 0 if "no two-turn delay" in (r["note"] or "") else 2)
    if sum(p["number"] or 0 for p in r["periods"]) != r["total_number"]:
        problems.append(f"replacement pool: {r['item']} numbers do not add up")
items.update({f"cw:{k}": {"side": "cw", "nat": "cw", "name": n, "cat": c, "w": None, "truck": k if c == "truck" else None, "tons": None, "delay": 4, "periods": None}
              for k, n, c in [("light", "Light Trucks", "truck"), ("medium", "Medium Trucks", "truck"), ("heavy", "Heavy Trucks", "truck"), ("infantry", "Infantry", "infantry")]})


def dated(path, key):
    """Tables with one column per range of Game-Turns: [{from, to, by roll}]."""
    table = rows(path)
    return [{"from": int(c.split("_")[1]), "to": int(c.split("_")[2]), "by": {r[key]: r[c] for r in table}} for c in table[0] if c.startswith("gt_")]


tiger = [r for r in rows(f"{CW}/4.43a-reinforcement-withdrawal-schedule.json") if r["event"] == "replacement_points"]
if len(tiger) != 1 or not all(t in tiger[0]["units"] for t in ("4 x Mk VI Light", "13 x Crusader I", "27 x Matilda", "3 x A13")):
    problems.append("the scheduled Replacement Points are not the Tiger Convoy as expected")
# The shorter campaign (64.53, 64.54): totals that replace those above. Other Italian items lose half of what could be planned through GT 24.
SHORT = {"Armored Recce/Armored Car": "cw:recce", "Light AA": "cw:Light AA (Bofors 40mm)", "25-pounders": "cw:25-pounder Gun", "2-pounders": "cw:2-pounder", "Mark VI Light": "cw:Mark VI Light", "A9 Cruiser": "cw:A9 Cruiser",
         "A10 Cruiser": "cw:A10 Cruiser", "A13 Cruiser": "cw:A13 Cruiser", "Matilda": "cw:Matilda Mk.II", "Light trucks": "ax:light", "Medium trucks": "ax:medium", "Heavy trucks": "ax:heavy", "CV L.3 and CV 33/35 tanks": "it:CV33 (L3/35)"}
short = {SHORT.get(r["item"], r["item"]): r["new_total"] for r in rows("11-scenarios/64-short-campaign-production.json")}
if len(short) != 13 or any(k not in items for k in short):
    problems.append(f"64.53: an item of the shorter campaign is not in the production charts: {[k for k in short if k not in items]}")
production = {"short": short, "items": items, "trucks": dated(f"{CW}/20.78A-truck-production.json", "die"), "infantry": dated(f"{CW}/20.78B-infantry-production.json", "dice"),
              "extra": [{"name": "Tiger Convoy", "side": "cw", "gt": 32, "ops": 3, "place": "Alexandria",
                         "lots": [["cw|Mark VI Light", 4], ["cw|Crusader Mk.I", 13], ["cw|Matilda Mk.II", 27], ["cw|A13 Cruiser", 3]]}],
              "training": {r["id"]: r["ops_stages"] for r in rows("04-patrols-morale-organization/17.6-training.json")},
              "camps": sorted(h for r in rows("04-patrols-morale-organization/17.32-training-locations.json") if r["side"] == "Commonwealth" for h in r["hexes"] or [])}
# ---------------------------------------------------------------- ports and convoys (55, 56)
PORT = "10-trucks-supply-ports-convoys"
NATURAL = {"Tripoli": "ax", "Bizerta": "ax", "Alexandria": "cw", "Aboukir": "cw", "Rosetta": "cw"}
ports = {r["port"]: {"hexes": r["hexes"] or [], "box": {"Tripoli": "Tripoli", "Bizerta": "Tunis"}.get(r["port"]), "max": r["max_efficiency"],
                     "in": r["stacking_points_in"], "out": r["stacking_points_out"], "tons": r["max_tonnage"], "block": r["blockable"], "home": NATURAL.get(r["port"])}
         for r in rows(f"{PORT}/55.3-port-capacity.json")}
known = {p["name"]: p["hexes"] for p in places}
for name, p in ports.items():
    if p["hexes"] and p["hexes"] != known.get(name, p["hexes"]):
        problems.append(f"{name}: port hexes {p['hexes']} are not those of the place list {known.get(name)}")
    if not p["hexes"] and not p["box"]:
        problems.append(f"{name}: a port with no hex and no box")
work = {}
for r in rows(f"{PORT}/55.2-harbor-blocking.json"):
    work.setdefault(r["action"], {})[r["port"]] = {"ammo": r["ammo"], "stores": r["stores"], "units": r["engineer_units"], "die": r["die_success_max"]}
capacity = {r["level"]: {"fixed": r["fixed_tons"], "per": r["variable_tons_per_pip"], "by": r["tons_by_die"]} for r in rows(f"{PORT}/56.5-axis-convoy-capacity.json")}
for k, c in capacity.items():
    if c["by"] != [-(-(c["fixed"] + c["per"] * d) // 1000) * 1000 for d in range(1, 7)]:
        problems.append(f"convoy level {k}: tons by die do not match the formula")
levels = {str(gt): r["level"] for r in rows(f"{PORT}/56.4-axis-convoy-level.json") for gt in r["game_turns"]}
if sorted(map(int, levels)) != list(range(1, 111)) or not all(v in capacity for v in levels.values()):
    problems.append("convoy levels do not cover Game-Turns 1 to 110")
equal = {r["item"]: r["stacking_points"] for r in rows(f"{PORT}/54.5-equivalent-stacking-points.json")}
start = {str(r["scenario_group"]): {} for r in rows(f"{PORT}/55-port-starting-efficiency.json")}
for r in rows(f"{PORT}/55-port-starting-efficiency.json"):
    start[str(r["scenario_group"])][r["port"]] = r["efficiency_by_rule"]
stock = {str(r["scenario_group"]): {s: r[s] for s in ("ammo", "fuel", "stores", "water")}
         for r in rows("11-scenarios/initial-supply.json") if r["name"] == "Tripoli box" and r["kind"] == "fixed"}
# Who holds the ports between the lines follows the land set-ups (60.31, 60.41, 61.31, 61.41, 62.31, 62.41, 63.41).
COAST = ["Nofilia", "Ras el Ali", "Zuetina", "Benghazi", "Derna", "Tobruk", "Bardia", "Sollum", "Mersa Matruh"]
SETUP = [("60", "September 1940", 1, 7, []), ("61", "March 1941, the Race for Tobruk", 26, 2, []), ("62", "November 1941, Crusader", 57, 8, ["Tobruk"]), ("63", "October 1942, El Alamein", 102, 9, [])]
setups = [{"id": g, "name": name, "gt": gt, "ax": [p for i, p in enumerate(COAST) if i < n and p not in less], "levels": start.get(g, {}), "box": stock.get(g)} for g, name, gt, n, less in SETUP]
sea = {"ports": ports, "work": work, "capacity": capacity, "levels": levels, "setups": setups,
       "sp": {"truck": equal["truck_or_motorization_point"], "point": equal["replacement_point"]}, "truckTons": 50,
       "budget": {r["level"]: r["months_available"] for r in rows(f"{PORT}/56.29-optional-level-budget.json")},
       "lanes": [{"id": r["lane"], "from": r["origin"], "to": r["destination"], "gt": r["first_game_turn"] or 1,
                  "air": {k: r[k] for k in ("sicily", "italy", "crete", "malta", "rally_benghazi", "rally_derna", "rally_tobruk")}} for r in rows(f"{PORT}/56.18-shipping-lanes.json")],
       "ships": {r["ship"]: r["capacity_tons"] for r in rows(f"{PORT}/56.3-axis-coastal-ships.json")}}
if not all(l["to"] in ports for l in sea["lanes"]):
    problems.append("a shipping lane leads to an unknown port")
# ---------------------------------------------------------------- construction (24, 52.2)
ENG = "06-engineers-construction-misc"
def ground(names):
    return [{"sand_gravel": "gravel"}.get(t, t) for t in names or []]
jobs = {}
for r in rows(f"{ENG}/24.17-construction-chart.json"):
    if r["item"].startswith("Port") or "dump" in r["item"].lower():
        continue
    t = r["terrain"]
    jobs[r["id"]] = {"any": r["unit_options"], "need": r["construction_segments_per_unit_option"] if r.get("construction_segments_per_unit_option") else [r["construction_segments"]] * len(r["unit_options"]),
                     "hexes": r.get("max_hexes_per_unit_option") or [r["max_hexes_per_segment"]] * len(r["unit_options"]),
                     "cost": {s: r[s] for s in ("ammo", "fuel", "stores")}, "water": r["hot_weather_water"], "yes": ground(t["allowed"]), "no": ground(t["prohibited"]),
                     "zoc": bool(r["allowed_in_enemy_controlled_hex"]), "cases": r["cases"]}
WRECK = {("real minefield", "clear"): "clear", ("railroad hex", "destroy"): "cut_rail", ("temporary repair facility", "dismantle"): "dismantle", ("water pipeline", "destroy"): "cut_pipe"}
for r in rows(f"{ENG}/24.18-demolition-chart.json"):
    k = WRECK.get((r["item"], r["action"]))
    if k:
        n = len(r["unit_options"])
        jobs[k] = {"any": r["unit_options"], "need": [r["operations_stages"]] * n, "hexes": [1] * n, "cost": {"ammo": 0, "fuel": 0, "stores": 0}, "water": 0, "yes": [], "no": [], "zoc": True,
                   "cases": {"clear": "24.38, 26.13", "cut_rail": "24.66", "dismantle": "24.86", "cut_pipe": "52.25, 24.18"}[k]}
if len(jobs) != 22:
    problems.append(f"{len(jobs)} construction projects, not 22")
hexes_of = {p["name"]: p["hexes"] for p in places}
begin = {}
for r in rows("11-scenarios/construction.json"):
    if r["kind"] == "port":
        continue
    name = re.sub(r" \(.*", "", r["where"])
    begin.setdefault(str(r["scenario_group"]), []).append({"side": {"Axis": "ax", "Commonwealth": "cw"}.get(r["side"], ""), "kind": r["kind"], "what": r["what"], "where": r["where"], "note": r["note"], "case": r["case"],
                                                       **({"hexes": hexes_of[name]} if r["kind"] == "repair_facility" and hexes_of.get(name) else {})})
building = {"jobs": jobs, "start": begin}

# ---------------------------------------------------------------- patrols
PAT = "04-patrols-morale-organization"
patrol = {"survival": {r["modified_die"]: [r["killed"], r["captured"]] for r in rows(f"{PAT}/16.6-patrol-survival.json")},
          "recon": {r["die"]: [r[f"net_points_{n}"] for n in (1, 2, 3)] for r in rows(f"{PAT}/16.7-patrol-reconnaissance.json")},
          "objective": {d: [r["killed"], r["captured"]] for r in rows(f"{PAT}/16.8-objective-loss.json") for d in range(r["die_min"], r["die_max"] + 1)}}
patrol["sas"] = {r["die"]: r["percent_planes_destroyed"] for r in rows("06-engineers-construction-misc/27.93-sas-raid.json")}
if [len(patrol[k]) for k in ("survival", "recon", "objective")] != [7, 6, 6]:
    problems.append("16.6 to 16.8: a die roll is missing")
# ---------------------------------------------------------------- the air game (33 to 46)
AIR = "08-air-game"
CAN = {"day": 1, "day_and_night": 2, "night_only": 3}            # by day, by both, by night only
planes = {}
for nat, path in (("cw", f"{AIR}/34.6-commonwealth-aircraft.json"), ("", f"{AX}/4.44-axis-aircraft-characteristics.json")):
    for r in rows(path):
        who = nat or {"Italian": "it", "German": "de"}[r["nationality"]]
        name = re.sub(r" \((fighter|bomber)\)$", "", r["type"])     # the two Bf. 110 lines are one plane
        p = planes.setdefault(f"{who}|{name}", {"nat": who, "name": name, "pilot": bool(r["requires_pilot"]), "rows": []})
        t = r.get("transport")
        p["rows"].append({"range": r["range"], "tac": r["tac_air"], "init": bool(r["may_initiate_air_combat"]), "man": r["maneuver"], "fuel": r["fuel"],
                          "can": {k: CAN[v] for k, v in r["mission_capability"].items() if v},
                          **({"manNight": r["maneuver_night"]} if r.get("maneuver_night") else {}), **({"bomb": r["bombload"]} if r["bombload"] else {}), **({"torp": r["torpedo_capacity"]} if r.get("torpedo_capacity") else {}),
                          **({"tanks": True} if r.get("drop_tanks") else {}), **({"only": True} if r.get("transfer_only_range") else {}), **({"armor": True} if r.get("strafes_armor") else {}),
                          **({"lift": {"toe": t["toe_or_replacement_points"], "tons": t["supply_tons"], **({"drop": True} if t.get("paradrop_only") else {})}} if t else {}),
                          **({"as": m.group(1)} if (m := re.search(r"\((fighter|bomber)\)$", r["type"])) else {})})
        if "lying boat" in (r.get("note") or ""):
            p["boat"] = True
if not any(x.get("armor") for x in planes["cw|Hurricane Mk. IID"]["rows"]):
    planes["cw|Hurricane Mk. IID"]["rows"][1]["armor"] = True
for k, p in planes.items():
    if any(x["range"] is None or x["fuel"] is None or x["man"] is None or x["tac"] is None for x in p["rows"]):
        problems.append(f"{k}: a plane rating is missing")
# The charts and scenarios spell plane names their own way.
SPELL = {"Fulmar": "Fulmar Mk. II", "Skua II": "Skua Mk. II", "Gladiator II": "Gladiator Mk. II", "Gladiator": "Gladiator Mk. II", "Sea Gladiator": "Sea Gladiator", "B17D": "B-17/D Flying Fortress", "B24": "B-24/PB4y Liberator III", "B25": "B-25 Mitchell II",
         "Mitchell II": "B-25 Mitchell II", "B26": "B-26 Marauder", "Baltimore I": "A-30 Baltimore I", "Beaufort I": "Beaufort Mk. I", "Bombay": "Bombay Mk. I", "Boston III": "Boston Mk. III", "Halifax II": "Halifax Mk. II", "Hudson": "A-28 Hudson", "Lysander": "Lysander Mk. I",
         "Lysander I": "Lysander Mk. I", "Maryland": "167 Maryland", "Potez": "63.11 (Potez)", "Potez 63/11": "63.11 (Potez)", "Tiger Moth II": "Tiger Moth Mk. II", "Tomahawk": "P-40 Tomahawk", "Wildcat": "F4F Wildcat (Marlet I)", "Caudron": "C.714", "Dewoitine": "D.520", "Morane 406": "MS406",
         "Swordfish": "Swordfish Mk. I", "Anson I": "Anson Mk. I", "Beaufighter VI": "Beaufighter Mk. VIF", "Albacore": "Albacore", "Sunderland": "Sunderland", "Valentia": "Valentia",
         "CR 42": "C.R. 42 Falco", "CR 32": "C.R. 32", "Ba 65": "Ba 65", "Ba 88": "Ba 88 Lince", "SM 79": "S.M. 79 Sparviero", "SM 81": "S.M. 81 Pipistrello", "Ca 309": "Ca 309 Ghibli", "Ro 37bis": "Ro 37bis", "Z 501": "Cant Z. 501 Gabbiano", "G 50": "G. 50 Freccia", "BR 20": "B.R. 20 Cicogna",
         "Z 1007bis": "Cant Z. 1007bis Alcione", "Z 1007": "Cant Z. 1007bis Alcione", "MC 200": "C 200 Saetta", "MC 202": "C 202 Folgore", "Ju 87D": "Ju. 87D", "Ju 88D": "Ju. 88D", "He 111": "He. 111", "Bf 109E": "Bf. 109E", "Bf 109F": "Bf. 109F", "Bf 109G": "Bf. 109G", "Bf 110C": "Bf. 110"}
# Printed names with no line on the charts, and the nearest plane that has one. The player may choose another.
STAND_IN = {"Wellington": "Wellington Mk. I", "Wellington IC": "Wellington Mk. I", "Wellington II": "Wellington Mk. IV", "Wellington V": "Wellington Mk. IV", "Beaufighter": "Beaufighter Mk. IF", "Beaufighter IC": "Beaufighter Mk. IF", "Boston": "Boston Mk. III",
            "Hurricane IIE": "Hurricane Mk. IID", "Baltimore": "A-30 Baltimore I", "Baltimore II": "A-30 Baltimore I", "Baltimore III": "A-30 Baltimore I", "Ju 88": "Ju. 88D"}


def plane_of(printed, side):
    """The plane a printed name means, and whether that is a stand-in."""
    guess = printed in STAND_IN
    name = STAND_IN.get(printed) or SPELL.get(printed, printed)
    for who in (["cw"] if side == "cw" else ["it", "de"]):
        for n in (name, re.sub(r"^(\w+) ([IV]+[A-F]?)$", r"\1 Mk. \2", name), re.sub(r"^(\w+) ([IV]+[A-F]?)$", r"P-40 \1 \2", name)):
            if f"{who}|{n}" in planes:
                return f"{who}|{n}", guess
    problems.append(f"no plane called {printed!r}")
    return None, guess


def lot(printed, n, owner, **more):
    t, guess = plane_of(printed, owner)
    return {"t": t, "n": n, **({"as": printed} if guess else {}), **more}


comes = []
for r in rows(f"{CW}/34.84-airplane-reinforcement-withdrawal.json"):
    comes.append({"side": "cw", "month": r["month"], "gt": [r["gt_from"], r["gt_to"]], "planes": [lot(p["type"], p["number"], "cw") for p in r["planes"]],
                  **({"leave": [{"n": w["squadrons"], "role": w["role"], **({"q": {"*": "beau", "**": "nine"}.get(w["qualifier"], "one")} if w["qualifier"] else {})} for w in r["squadron_withdrawals"]]} if r["squadron_withdrawals"] else {})})
for r in rows(f"{AIR}/34.87-axis-airplane-reinforcement.json"):
    comes.append({"side": "ax", "month": r["month"], "gt": [r["gt_from"], r["gt_to"]], "planes": [lot(p["type"], p["number"], "ax", **({"torp": p["operated_as_torpedo_bombers"]} if p["operated_as_torpedo_bombers"] else {})) for p in r["german"] + r["italian"]]})
for x in gaps["planes"]:
    hit = [p for m in comes if m["side"] == "ax" and m["month"] == x["month"] for p in m["planes"] if p["n"] is None and p["t"].endswith(x["type"])]
    if len(hit) != 1:
        problems.append(f"gaps.json: no blank number for {x['type']} in {x['month']}")
    for p in hit:
        p.update(n=x["n"], filled=x["why"])
based = {}
for r in rows("11-scenarios/air-strengths.json"):
    side = "cw" if r["side"] == "Commonwealth" else "ax"
    based.setdefault(str(r["scenario_group"]), []).append(lot(r["plane"], r["available"], side, side=side, fit=r["refitted"], where=r["based"]))
crews = {}
for r in rows("11-scenarios/pilots-and-sgsu.json"):
    crews.setdefault(str(r["scenario_group"]), []).append({"side": "cw" if r["side"] == "Commonwealth" else "ax", "nat": {"Axis (German)": "de", "Axis (Italian)": "it"}.get(r["side"], "cw"), "where": r["based"], "sgsu": r["sgsu"], "pilots": r["pilots"], "note": r["note"]})
FIELD = {"airfield": ["air", "airfield"], "landing_strip": ["air", "strip"], "flying_boat_basin": ["boat", "basin"], "flying_boat_alighting_area": ["boat", "alighting area"]}
fields = {}
for r in rows("11-scenarios/air-facilities.json"):
    fields.setdefault(str(r["scenario_group"]), []).append({"side": {"Axis": "ax", "Commonwealth": "cw"}.get(r["side"], ""), "box": FIELD[r["type"]][0], "type": FIELD[r["type"]][1], "name": r["name"], "hexes": r["hexes"], "off": r["off_map"],
                                                            **({"choice": r["choice"]} if r["choice"] else {}), **({"note": r["note"]} if r["note"] else {})})
for x in gaps["facilities"]:
    for f in fields[str(x["group"])]:
        if f["side"] == "ax" and [f["box"], f["type"]] == FIELD[x["type"]] and f.get("choice", {}).get("count", 0) is None:
            f["choice"] = {**f["choice"], "count": x["n"]}
            f["note"] = x["why"]
off = {r["facility"]: {"side": "cw", "kind": "off", "type": "basin" if "basin" in r["type"] else "airfield", "entry": r["entry_hex"], "far": r["distance"], "max": r["max_squadrons"], **({"from": 35} if r["facility"] == "Ethiopia" else {})} for r in rows(f"{AIR}/36.53-allied-off-map-facilities.json")}
for r in rows(f"{AIR}/44-malta-facilities.json"):
    off[r["facility"]] = {"side": "cw", "kind": "malta", "type": {"airfield": "airfield", "flying boat basin": "basin"}.get(r["type"], "alighting area"), "at": "Malta", "max": r["printed_level"]}
for r in rows(f"{AIR}/41.85-axis-off-map-boxes.json"):
    off[r["box"]] = {"side": "ax", "kind": "box", "type": "airfield", "at": r["box"], "max": None}
for name in ("Italy", "Sicily", "Crete"):
    off[name] = {"side": "ax", "kind": "sea", "type": "airfield", "at": name, "max": None}
chart = {}
for r in rows(f"{AIR}/37.4-air-distance.json"):
    if not r["prohibited"]:
        for a, b in ((r["from"], r["to"]), (r["to"], r["from"])):
            chart.setdefault(a, {})[b] = r["hexes"]
for t in {b for a in chart.values() for b in a} - {x.get("at") for x in off.values()}:
    if t not in {p["name"] for p in places}:
        problems.append(f"air distance: {t} is not a known place")
pilots = {k: {r["dice"]: [r[w] for w in ("one", "two", "three", "four")] for r in rows(f"{AIR}/{f}")}
          for k, f in (("cw", "34.88-commonwealth-pilots.json"), ("it", "34.89a-italian-pilots.json"), ("de", "34.89b-german-pilots.json"))}
NATS = {"Commonwealth": "cw", "German": "de", "Italian": "it"}
air = {"planes": planes, "comes": comes, "start": based, "crews": crews, "fields": fields, "off": off, "chart": chart, "pilots": pilots,
       "sgsu": [{"id": r["id"], "nat": NATS[r["nationality"]], "cpa": r["cpa"], **({"from": r["available_from_gt"]} if r["available_from_gt"] else {})} for r in rows(f"{AIR}/35.1-sgsu-counters.json")],
       "size": [{"nat": NATS[r["nationality"]], "from": r["gt_from"] or 1, "to": r["gt_to"], "ready": r["ready"], "all": r["total"]} for r in rows(f"{AIR}/35.23-squadron-capacity.json")],
       "refit": {d: r["percent_refitted"] for r in rows(f"{AIR}/38.38-refit-by-squadron.json") for d in range(r["modified_die_min"], r["modified_die_max"] + 1)},
       "refitOne": {NATS[r["nationality"]]: r["success_max"] for r in rows(f"{AIR}/38.38-refit-by-plane.json")},
       "scramble": [[r["distance_max"], r["success_max"]] for r in rows(f"{AIR}/40.4-scramble.json")],
       "agile": [[r["diff_max"], r["adjustment"]] for r in rows(f"{AIR}/45.4-maneuver-adjustment.json")],
       "kill": [[r["differential_max"], r["kill_max"] or 0] for r in rows(f"{AIR}/45.5-tacair-kill.json")],
       "flak": {k: [[c["min"], [[o["dice_min"], o["dice_max"], o["result"]] for o in c["outcomes"]]] for c in r["columns"]] for r in rows(f"{AIR}/46.3-anti-aircraft-crt.json")
                for k in [{"other_missions destroyed": "down", "other_missions aborted": "back"}.get(f'{r["section"]} {r.get("roll")}', "fight")]},
       "boxFlak": {r["box"]: r["aa_points"] for r in rows(f"{AIR}/41.85-axis-off-map-boxes.json")}}
def outs(c):
    return [[o["dice_min"], o["dice_max"], o["result"]] for o in c["outcomes"]]
air["strafe"] = [[c["min"], outs(c)] for c in rows(f"{AIR}/40.8-strafing.json")]
air["bomb"] = {r["target"]: [outs(c) for c in r["columns"]] for r in rows(f"{AIR}/41.5-air-bombardment.json")}
air["heads"] = {k: [r[f"{k}_min"] for r in rows(f"{AIR}/41.5-column-headings.json")] for k in ("bomb", "torpedo")}
air["mining"] = [[r["average_bombload_min"], r["mined_max"]] for r in rows(f"{AIR}/41.39-mining-harbor.json")]
air["scout"] = [[r["modified_die_min"], None if r["revealed"] == "all" else r["revealed"]] for r in rows(f"{AIR}/42.27-air-reconnaissance-land.json")]
air["find"] = [[r["planes_min"], r["respond_max"]] for r in rows(f"{AIR}/42.53-air-reconnaissance-convoys.json")]
SCN = {"Campaign Game (either)": "64", "Graziani's Offensive": "60", "Race for Tobruk": "61", "Crusader": "62", "Last Chance": "63", "Long Retreat": "63r"}
LEVELS = ("I", "II", "III", "IV")
air["malta"] = {
    "uses": [{"id": SCN[r["scenario"]], "name": r["scenario"], **{k: "any" if r[k] == "unlimited" else r[k] or 0 for k in LEVELS}} for r in rows(f"{AIR}/44.41-malta-commitment.json")],
    "raid": {r["dice"]: {k: r[k] and [r[k]["in_play_percent"], r[k]["strategic_percent"]] for k in LEVELS} for r in rows(f"{AIR}/44.42-malta-availability.json")},
    "build": {r["die"]: r["levels"] for r in rows(f"{AIR}/44.5-malta-construction.json")},
    "start": [{"group": str(r["scenario_group"]), "levels": r["capacity"], "aa": r["aa_points"], "from": (r["construction_from"] or {}).get("gt")} for r in rows("11-scenarios/malta.json")]}
if sorted(air["malta"]["raid"]) != list(range(2, 13)) or sorted(air["malta"]["build"]) != list(range(1, 7)) or len(air["malta"]["uses"]) != 6:
    problems.append("air: a Malta table is missing a roll")
for k, cols in [("strafing", [c[1] for c in air["strafe"]]), *air["bomb"].items()]:
    if len(cols) != (10 if k == "strafing" else 11) or any(sum(1 for a in range(1, 7) for b in range(1, 7) for x in c if x[0] <= 10 * a + b <= x[1]) != 36 for c in cols):
        problems.append(f"air: the attack table {k} does not cover every roll once")
for k, tops in (("bomb", None), ("torpedo", None)):
    hs = rows(f"{AIR}/41.5-column-headings.json")
    if any(hs[i][f"{k}_max"] + 1 != hs[i + 1][f"{k}_min"] for i in range(10)):
        problems.append(f"air: the {k} column headings have a gap")
for k, cols in air["flak"].items():
    if len(cols) != 10 or any(sum(1 for a in range(1, 7) for b in range(1, 7) for x in c[1] if x[0] <= 10 * a + b <= x[1]) != 36 for c in cols):
        problems.append(f"air: the flak table {k} does not cover every roll once")
if len(air["refit"]) != 9 or any(len(p) != 11 for p in pilots.values()):
    problems.append("air: a die roll is missing from the refit or pilot tables")
# ------------------------------------------------------------------ the fleet
ENG = "06-engineers-construction-misc"
warships = {r["name"]: {"type": r["type"], "gun": r["gun"], "aa": r["aa"], "far": bool(r["can_fire_adjacent"]), "side": "cw" if r["side"] == "Commonwealth" else "ax",
                        "gt": r["arrives_gt"], "ops": r["arrives_ops"], **({"malta": r["valletta_group"]} if r["valletta_group"] else {})} for r in rows(f"{ENG}/30-commonwealth-fleet.json")}
fleet = {"ships": warships, "chariot": {r["die"]: r["damage_dice"] for r in rows(f"{ENG}/30.46-chariot-raid.json")},
         "setups": [{"id": str(r["scenario_group"]), "ships": "all" if isinstance(r["ships"], str) else r["ships"], "from": r["may_move_from"] and [r["may_move_from"]["gt"], r["may_move_from"]["ops"]]} for r in rows("11-scenarios/fleet.json")],
         "facility": [[r["actualBarrageMin"], r["rawBarrageMin"]] for r in rows("03-combat/12.53-facility-barrage-columns.json")]}
if len(fleet["ships"]) != 20 or sorted(fleet["chariot"]) != list(range(1, 7)) or [x["id"] for x in fleet["setups"]] != ["60", "61", "62", "63"]:
    problems.append("fleet: a ship, die roll or scenario is missing")
if [r[1] for r in fleet["facility"]] != air["heads"]["bomb"] or [r[0] for r in fleet["facility"]] != list(range(1, 22, 2)):
    problems.append("fleet: the facility barrage columns do not match table 41.5")
# ------------------------------------------------------------------ the campaign: storms, off-map travel, victory
SCN = "11-scenarios"
campaign = {"storm": {r["die"]: r["map_sections"] for r in rows(f"{ENG}/29.7-foul-weather-location.json")},
            "offMap": [{"from": r["from"], "to": "the map" if r["to"] == "Nofilia" else r["to"], "stages": [r["opstages_cpa_25_plus"], r["opstages_cpa_15_to_20"], r["opstages_cpa_under_15"]]}
                       for r in rows(f"{MOVE}/8.89-off-map-land-movement.json")],
            "hold": [{"name": r["place"], "hex": r["hexes"][0], "ax": r["axis_points"], "cw": r["commonwealth_points"]} for r in rows(f"{SCN}/victory-points.json") if r["scenario"] == "campaign"],
            "levels": [{"level": r["level"], "max": r["test"]["max"]} for r in rows(f"{SCN}/victory-levels.json") if r["scenario"] == "campaign" and r["test"]]}
short = {}
for r in rows(f"{SCN}/victory-points.json"):
    if r["scenario"] != "campaign":
        short.setdefault(r["scenario"], []).append({"name": r["place"], "hexes": r["hexes"], "ax": r["axis_points"] or 0, "cw": r["commonwealth_points"] or 0})
campaign["short"] = short
if sorted(campaign["storm"]) != list(range(1, 7)) or len(campaign["offMap"]) != 10 or len(campaign["hold"]) != 10 or [x["level"] for x in campaign["levels"]] != ["Draw", "Marginal", "Decisive", "Smashing"]:
    problems.append("campaign: a storm roll, off-map distance or victory row is missing")
# ---------------------------------------------------------------- the printed set-ups (59 to 64)
SCN = "11-scenarios"
STARTS = {60: [1, 1], 61: [26, 3], 62: [57, 3], 63: [102, 1]}
ALIAS = {"25-pounder": "25-pounder Gun", "Stuart": "Stuart M3", "105/28": "105/28 Gun", "90mm Flak (heavy AA)": "Heavy AA (90/53)"}
NAT = {"German": "de", "Italian": "it"}
SPLIT = {"62-land": {"12/15 Aus Inf Bn [0/9]": "9th-australian-division/2/15 Aus"}, "63-land": {"XXIV Cp Arty": "Unassigned Gun Units (Italian)|XXI Corps Artillery Regt"}}
unsure, remarks, most = [], [], {}
CCNN = {"17th Pavia Div HQ": "the 9th CCNN Legion", "25th Bologna Div HQ": "the 32nd CCNN Battalion", "27 Brescia Div HQ": "the 33rd and 56th CCNN Battalions", "55th Savona Div HQ": "the 7th CCNN Legion"}
OASIS = [k for k in units if k.startswith("300th Oasis Battalion|")]


def unit_ref(ref):
    if ref and ref.startswith("4.45-missing-italian-divisions|"):
        name = ref.split("|")[1]
        ref = next((k for k in units if k.endswith("|" + name) and k in gaps["divisions"]["units"]), ref)
    if ref and ref not in units:
        problems.append(f"set-up: no unit {ref}")
    return ref


def here(k, now):
    a = units[k]["arr"]
    return a == "D" or (isinstance(a, list) and a <= now)


def up_of(k, now):
    return units[k].get("parentEarly") if units[k].get("parentEarly") and now < [58, 2] else units[k]["parent"]


def own_groups(k):
    return [dict(g) for g in units[k]["groups"]]


def of_total(k, n):
    g = own_groups(k)
    if len(g) > 1:
        unsure.append(k)                             # the rule gives only a total: take the commonest gun and say so
    return [{"w": max(g, key=lambda x: x["toe"])["w"] if g else None, "toe": n}]


def by_weapon(k, box):
    nat = "cw" if units[k]["side"] == "cw" else NAT[units[k]["nat"]]
    return [{"w": None if w == "recce" else weapon_key(nat, ALIAS.get(w, w)), "toe": n} for w, n in box.items()]


belongs = {}


def expand(x, now, over, up=None):
    """One printed entry as {unit: headquarters it stands with, or None}."""
    out, key = {}, unit_ref(x.get("ref"))
    # Who is assigned where, if not as on the sheet (59.2). Attached units keep the headquarters of their sheet (19.13).
    if key:
        for y in x.get("less") or []:
            belongs.setdefault(unit_ref(y["ref"]), "")
        if x.get("consists_of"):
            for k in units:
                if up_of(k, now) == key:
                    belongs.setdefault(k, "")
        for y in (x.get("consists_of") or []) + (x.get("assigned") or []):
            if unit_ref(y.get("ref")):
                belongs[unit_ref(y["ref"])] = y.get("under") or key
        said = x.get("note") or ""
        if said.startswith("Now an independent brigade"):
            belongs[key] = ""
        if m := re.match(r"Now assigned to (7th Armored|21st Panzer)", said):
            belongs[key] = next(k for k, u in units.items() if u["hq"] and u["name"].startswith(m[1] + " Div"))
    if key:
        out[key] = up
        kids = {}
        for k in units:
            kids.setdefault(up_of(k, now), []).append(k)
        def under(k, to):
            for c in kids.get(k, []):
                if here(c, now):
                    out[c] = to
                under(c, c if here(c, now) else to)
        if not x.get("consists_of") and x["scope"] == "formation":
            under(key, key)
        if not x.get("consists_of") and x["scope"] == "sheet":
            mine = [k for k in units if units[k]["sheet"] == units[key]["sheet"] and here(k, now)]
            for k in mine:
                out[k] = up_of(k, now) if up_of(k, now) in mine else up
    for y in [] if x.get("consists_of") else (x.get("less") or []) + (x.get("detached") or []):
        gone = {unit_ref(y["ref"])}
        if y["scope"] == "formation":
            while more := {k for k, p in out.items() if p in gone} - gone:
                gone |= more
        if not gone & set(out):
            notes.append(f"set-up: {y['name']} is taken from {x['name']}, which does not have it")
        for k in gone:
            out.pop(k, None)
        for k, p in out.items():
            if p in gone:
                out[k] = key
    for y in (x.get("consists_of") or []) + (x.get("assigned") or []) + (x.get("attached") or []):
        for k, p in expand(y, now, over, key or up).items():
            if k in out:
                problems.append(f"set-up: {k} is in {x['name']} twice")
            out[k] = p
        if y.get("under"):
            out[unit_ref(y["ref"])] = y["under"]
        if y.get("note"):
            remarks.append(f"{re.sub(r' .[0-9/A-Za-z ;]*.$', '', y['name']) if '[' in y['name'] else y['name']}: {y['note']}")
    if x.get("max_toe"):
        most[key] = x["max_toe"]
    t = x.get("toe_override") or {}
    if "total" in t and key:
        over[key] = of_total(key, t["total"])
    elif t and all(w == "recce" or w in ALIAS for w in t):
        over[key] = by_weapon(key, t)
    elif "total" not in t:
        for name, v in t.items():
            k = next((k for k in out if units[k]["name"].startswith(name)), None)
            if not k:
                problems.append(f"set-up: no {name} in {x['name']}")
            else:
                over[k] = of_total(k, v) if isinstance(v, int) else by_weapon(k, v)
    return out


def truck_sum(now):
    """Trucks printed with the German units that came before the start (61.43)."""
    got = {"light": 0, "medium": 0, "heavy": 0}
    for r in rows(f"{AX}/4.43b-axis-reinforcement-schedule.json"):
        if [r["gt"], r["ops"]] < now and r["nationality"] == "German" and r["trucks"]:
            for t in got:
                got[t] += r["trucks"].get(t) or 0
    return got


def maps_in(text):
    """Map letters a printed place allows, or all."""
    if not text:
        return ""
    if m := re.search(r"[Mm]aps? ([A-E]) through ([A-E])", text):
        return "".join(c for c in "ABCDE" if m[1] <= c <= m[2])
    if m := re.search(r"[Mm]aps? ([A-E])(?:, ([A-E]))?(?: (?:or|and) ([A-E]))?(?![a-z])", text):
        return "".join(c for c in m.groups() if c)
    return "ABC" if "Libya" in text else ""


setup, done63, sheets_ax = {}, set(), sorted({u["sheet"] for u in units.values() if u["side"] == "ax"})
for grp, now in STARTS.items():
    belongs.clear()
    over, out, placed, land = {}, [], {}, rows(f"{SCN}/{grp}-land-deployment.json")
    side_of = lambda r: "cw" if r["side"] == "Commonwealth" else "ax"
    # Units named by a row stay with that row, whatever a formation elsewhere would bring.
    for i, r in enumerate(land):
        where = r.get("area") or ""
        row = {"id": f"{grp}-{i}", "side": side_of(r), "case": r["case"], "place": r["place"] or "", "hexes": r["hexes"], "near": r["within_hexes"] or 0, "area": where, "maps": maps_in(where), "units": [], "note": [r["note"]] if r["note"] else []}
        if "box" in where:
            row["box"] = where.replace(" box", "")
        for x in r["units"]:
            name = x["name"]
            if "Tank Delivery" in name or "Tank Recovery" in name:
                row["squads"] = 3 if "Three" in name else 1
            elif name.startswith("All German land units"):
                mine = [k for k in units if units[k]["nat"] == "German" and here(k, [26, 2]) and k not in OASIS]
                row["units"] += [[k, up_of(k, now) if up_of(k, now) in mine else None] for k in mine]
                row["trucks"] = truck_sum(now)
            elif name.startswith("All remaining"):
                row["rest"] = True
            elif name.startswith("One German Oasis"):
                row["pick"] = {"n": 1, "from": [k for k in OASIS if here(k, now)]}
            elif name.startswith("Any four Oasis"):
                row["pick"] = {"n": 4, "from": [k for k in OASIS if here(k, now)]}
            elif x["ref"] is None and not x.get("consists_of"):
                maybe = SPLIT.get(f"{grp}-land", {}).get(name)
                if maybe:
                    row["maybe"] = unit_ref(maybe)
                    if (x.get("toe_override") or {}).get("total"):
                        over[maybe] = of_total(maybe, x["toe_override"]["total"])
                row.setdefault("hand", []).append(name)
            else:
                remarks.clear()
                row["units"] += [[k, p] for k, p in expand(x, now, over).items()]
                row["note"] += remarks
            if x.get("note"):
                row["note"].append(f"{re.sub(r' .[0-9/A-Za-z ;]*.$', '', name) if '[' in name else name}: {x['note']}")
        t = r["first_line_trucks"]
        if t and any(t.values()):
            row["trucks"] = t
        for k, _ in row["units"]:
            if k in unsure:
                row["note"].append(f"{units[k]['name']}: the scenario gives only its total. The app takes its commonest gun; change it if you like.")
            if k in placed:
                problems.append(f"set-up {grp}: {k} is placed by rows {placed[k]} and {i}")
            placed[k] = i
            if k in most:
                row.setdefault("max", {})[k] = most.pop(k)
            if grp > 61 and (extra := CCNN.get(units[k]["name"])):
                row["note"].append(f"{units[k]['name']}: its organization sheet also shows {extra} attached. This scenario does not name it, so it is left out. Add it by hand if you read the list that way.")
        out.append(row)
    if grp == 61:                                                                                   # three companies had come by then; two are in the oases
        out.append({"id": f"{grp}-{len(out)}", "side": "ax", "case": "61.41", "place": "El Agheila", "hexes": ["A1816"], "near": 1, "units": [], "pick": {"n": 1, "from": [k for k in OASIS if here(k, now)]}, "note": ["The third German Oasis Company, left over from Maaten Groter and Magadah. Not east of El Agheila."]})
    for row in out:
        if row.pop("rest", None):
            mine = [k for k in units if units[k]["sheet"] in ("Non-Divisional Artillery Units (German)", "Unassigned Anti-Air Units (German)") and here(k, now) and k not in placed]
            row["units"] += [[k, up_of(k, now) if up_of(k, now) in mine else None] for k in mine]
            placed.update({k: row["id"] for k in mine})
    hurt = []
    for r in rows(f"{SCN}/tank-compositions.json"):
        if r["scenario_group"] != grp:
            continue
        tanks = r.get("tanks") or []
        if r["status"] == "broken_down" and not r.get("ref"):
            if tanks:
                hurt.append({"side": side_of(r), "case": r["case"], "where": r["location"], "hexes": hexes_of["Alexandria" if r["location"] == "Alexandria" else "Tobruk"], "lots": [[weapon_key("cw" if side_of(r) == "cw" else "de", t["type"]), t["toe"]] for t in tanks], **({"note": r["note"]} if r.get("note") else {})})
            else:                                                                                   # 61.32: every tank of the 7th Armored
                for row in out:
                    if row["place"] == "Alexandria":
                        row["broken"] = [k for k, _ in row["units"] if (units[k]["sheet"] == "7th Armored Division" or k.endswith("/4 RTR")) and any(g["w"] and weapons[g["w"]]["cat"] == "tank" for g in units[k]["groups"])]
                        for k in row["broken"]:                                                     # at maximum strength
                            g = own_groups(k)
                            if len(g) != 1:
                                problems.append(f"set-up 61: {k} has several kinds of tank")
                            over[k] = [{**g[0], "toe": units[k]["max"]}]
            continue
        k = unit_ref(r["ref"])
        if k not in placed:
            problems.append(f"set-up {grp}: tanks for {k}, which is not placed")
        nat = "cw" if units[k]["side"] == "cw" else NAT[units[k]["nat"]]
        keep = [g for g in own_groups(k) if units[k]["hq"] and g["w"] and weapons[g["w"]]["cat"] != "tank"]
        over[k] = keep + [{"w": None if t["type"].startswith("ID Code") else weapon_key(nat, t["type"]), "toe": t["toe"]} for t in tanks if t["type"]]
        lost = [t["toe"] for t in tanks if not t["type"]]
        if r.get("note") or lost:
            for row in out:
                if k in [u[0] for u in row["units"]]:
                    row["note"].append(f"{units[k]['name']}: {r['note']}" + (f" Add those {sum(lost)} TOE points by hand." if lost else ""))
    if grp == 63:
        for row in out:
            names = [units[u[0]]["name"] for u in row["units"]]
            if "III/220 Artillery Bn" in names:
                row["note"].append("164th Light Div: 63.48 F names the III/220 Artillery Bn twice, so a second battalion of the regiment should have the same guns (3 TOE of 15cm K18 and 3 of 15cm sFH18). The print does not say which. The app changes only the III/220; change the other by hand.")
            if "I/75 Artillery Bn" in names:
                row["note"].append("I/75 Artillery Bn: it may be shown as the II/155 Artillery Bn, which it became when the 155th Artillery Regiment joined the division. Use only one of the two counters.")
            if "200th Schutzen Regt HQ" in names and not row["hexes"]:
                row["area"] = "200th Schutzen Regt, no hex printed"
            if row["hexes"] == ["E3133"]:                                                           # almost surely a misprint, so the player chooses
                row["hexes"] = ["D3133", "E3133"]
        three = [s for s in sheets_ax if s.startswith(("5th Light", "15th Panzer", "90th Light"))]
        for k in placed:
            u = units[k]
            if u["side"] != "ax":
                continue
            g, nat = over.get(k) or own_groups(k), NAT[u["nat"]]
            if u["code"] and codes[u["code"]]["cls"] == "infantry" and u["max"]:                    # 63.41
                g = [{**x, "toe": -(-2 * u["max"] // 3)} if x["w"] is None else x for x in g]
            if u["sheet"] in three:                                                                  # 63.48 C: guns that were 3.7cm, then guns that were 5cm
                step = {} if u["sheet"].startswith("90th") else {"de|3.7cm Pak 35/36": "de|5cm Pak 38"}
                step["de|5cm Pak 38"] = "de|7.62cm Pak(R)"
                g = [{**x, "w": step.get(x["w"], x["w"])} for x in g]
            if u["nat"] == "Italian" and "Division" in u["sheet"] or u["sheet"].startswith("132nd") or u["sheet"].startswith("133rd"):
                g = [{**x, "w": "it|75/27 Gun" if x["w"] == "it|75/18 Gun-Howitzer" else x["w"]} for x in g]       # 63.48 E
            special = {"V Articelere Bn": [["it|Semovente 75/18 SP Gun", 4]], "VI Articelere Bn": [["it|Semovente 75/18 SP Gun", 4]], "DLIV Articelere Bn": [["it|Semovente 75/18 SP Gun", 4]], "DLVI Articelere Bn": [["it|Semovente 75/18 SP Gun", 4]],
                       "III/220 Artillery Bn": [["de|15cm (K18) Gun", 3], ["de|15cm (sFH18) Medium Field Howitzer", 3]], "149 Coastal Def Arty Bn": [["de|15cm (sIG33) Medium Infantry Gun", 3]], "526 Coastal Def Arty Bn": [["de|17cm (K18) Gun", 3]], "533 Coastal Def Arty Bn": [["de|21cm (mrs18) Howitzer", 3]],
                       "605th SP Panzerjaeger Bn": [["MARDER", 6]]}.get(u["name"])
            if special:
                g = [{"w": next(w for w in weapons if w.startswith("de|") and "arder" in w) if w == "MARDER" else w, "toe": n} for w, n in special]
                done63.add(u["name"])
            if g != own_groups(k):
                over[k] = g
    for row in out:
        if differs := {k: belongs[k] for k, _ in row["units"] if k in belongs and belongs[k] != (up_of(k, now) or "")}:
            row["assg"] = differs
        row["units"] = [[k, p, *([[[g["w"], g["toe"]] for g in over[k]]] if k in over and over[k] != own_groups(k) else [])] for k, p in row["units"]]
        if row.get("maybe") in over:
            row["maybeGroups"] = [[g["w"], g["toe"]] for g in over[row["maybe"]]]
        # Remarks meant for whoever wrote the data files say nothing to a player.
        row["note"] = [t.replace("the OA sheet", "its organization sheet").replace("The OA sheet", "Its organization sheet").replace("OA name", "On its sheet").replace("OA parent", "On its sheet the parent").replace("the OA sheets", "the organization sheets").replace("the OA", "the printed").replace("its organization sheets", "the organization sheets").replace(" (null)", "").replace("D3133 is almost surely meant: confirm", "D3133 is almost surely meant") for t in row["note"] if not re.search(r"\.json|OA row|4\.43b|300th Oasis|not placed elsewhere|What is left|Not on an OA", t)]
        for k in [k for k, v in row.items() if v in (None, [], "", 0) and k not in ("units", "hexes")]:
            del row[k]
    pools = []
    for i, r in enumerate(r for r in rows(f"{SCN}/convoy-trucks.json") if r["scenario_group"] == grp):
        w = r["where"]
        pools.append({"id": f"{grp}-t{i}", "side": side_of(r), "case": r["case"], "use": {"supply": "supply", "air_facility": "air", "any": "any", "first_line_pool": "line"}[r["use"]], "where": w, "n": {t: r[t] for t in ("light", "medium", "heavy")}, "maps": maps_in(w),
                      **({"hexes": sorted(h for n, hs in hexes_of.items() if re.search(rf"\b{re.escape(n)}\b", w) and "except" not in w for h in hs)}), **({"box": "Tripoli"} if w == "Tripoli" else {}), **({"note": r["note"]} if r.get("note") else {})})
    stocks = []
    for i, r in enumerate(r for r in rows(f"{SCN}/initial-supply.json") if r["scenario_group"] == grp):
        stocks.append({"id": f"{grp}-s{i}", "side": side_of(r), "case": r["case"], "kind": r["kind"], "name": r["name"], "hexes": r.get("hexes") or [], "n": {s: r[s] for s in ("ammo", "fuel", "stores", "water")},
                       **{b: r[a] for a, b in (("active_dumps", "active"), ("dummy_dumps", "dummy"), ("placement", "text"), ("max_share_per_dump", "most"), ("min_share_per_active_dump", "least"), ("min_points_per_dump", "floor"), ("note", "note")) if r.get(a)},
                       **({"box": "Tripoli"} if r["name"] == "Tripoli box" else {})})
    side = lambda r: "cw" if r["side"] == "Commonwealth" else "ax"
    setup[str(grp)] = {"at": now, "land": out, "hurt": hurt, "trucks": pools, "supply": stocks,
                       "rules": [{"side": side(r), "case": r["case"], "text": r["rule"], **({"only": r["scenario"]} if r.get("scenario") else {})} for r in rows(f"{SCN}/scenario-restrictions.json") if r["scenario_group"] == grp]}
# Units that had left before a set-up begins and come back later: {schedule date: [headquarters with everything under it, or "=unit"]}.
RETURNS = {
    61: {(28, 3, "4 In Div"): ["=4th-indian-division/4 In", "4th-indian-division/5 In", "=4th-indian-division/1 CIH", "=4th-indian-division/1 Fld", "=4th-indian-division/25 Fld", "=4th-indian-division/31 Fld"], (30, 1, "11 In"): ["4th-indian-division/11 In"], (30, 2, "7 In"): ["4th-indian-division/7 In"],
         (31, 1, "6th NZ"): ["2nd-new-zealand-division/6 NZ"], (31, 1, "1st Armored"): ["2nd-armored-division/1"], (35, 1, "the remainder"): ["2nd-new-zealand-division/2 NZ"], (50, 2, "16 Inf"): ["70th-infantry-division/16#hq-bde"], (51, 3, "1st Essex"): ["=70th-infantry-division/1 Dur Lt"]},
    62: {(58, 3, "150"): ["50th-infantry-division/150"], (73, 1, "10 In"): ["5th-indian-division/10 In", "=5th-indian-division/28 Fld"], (75, 3, "HQ 5 In"): ["=5th-indian-division/5 In", "5th-indian-division/9 In", "=5th-indian-division/144 Fld"], (86, 3, "9 Aus"): ["9th-australian-division/9 Aus"]},
}
for grp, back in RETURNS.items():
    now, here_now, used, away = STARTS[grp], {u[0] for r in setup[str(grp)]["land"] for u in r["units"]}, set(), []
    for (gt, ops, text), refs in back.items():
        s = [x for x in schedule if x["side"] == "cw" and x["what"] == "return" and [x["gt"], x["ops"]] == [gt, ops] and x["text"].startswith(text)]
        if len(s) != 1:
            problems.append(f"set-up {grp}: no return {gt}/{ops} {text}")
            continue
        named, list_ = {q.lstrip("=") for l in back.values() for q in l}, []
        def take(k, whole, first):
            if k not in units:
                return problems.append(f"set-up {grp}: no unit {k}")
            if not first and k in named:
                return
            if here(k, now) and k not in here_now and k not in used:
                used.add(k)
                list_.append(k)
            if whole:
                for c in [c for c in units if up_of(c, now) == k]:
                    take(c, True, False)
        for q in refs:
            take(q.lstrip("="), q[0] != "=", True)
        weak = "2 TOE" in s[0]["text"] or "two TOE" in s[0]["text"]
        away.append({"due": f"{gt}/{ops}: {s[0]['text']}", "units": [[k, up_of(k, now) if up_of(k, now) in list_ else None, *([2] if weak and units[k]["code"] and codes[units[k]["code"]]["cls"] == "infantry" else [])] for k in list_]})
    setup[str(grp)]["away"] = away
# 61.31: the 6th Australian Division is not in this set-up, so its withdrawals fall away.
setup["61"]["lorries"] = [{"side": "cw", "gt": 27, "ops": 1, "what": "arrive", "text": "18 Aus Bde", "trucks": truck_text(next(r["trucks"] for r in rows(f"{CW}/4.43a-reinforcement-withdrawal-schedule.json") if r["units"].startswith("18 Aus Bde") and [r["gt"], r["ops"]] == [14, 3]))}]
setup["61"]["skip"] = [f"{s['gt']}/{s['ops']}: {s['text']}" for s in schedule if s["side"] == "cw" and s["what"] == "withdraw" and [s["gt"], s["ops"]] in ([27, 2], [28, 2])]
setup["61"]["arrive"] = {"at": [27, 1], "units": [k for k in units if units[k]["sheet"] == "18th Australian Brigade"]}          # 61.38
setup["61"]["rules"].append({"side": "cw", "case": "61.31", "text": "Several units then in Egypt are left out, since they saw no action and went to Crete or Syria: 7 RTR, 1st Hampshires, 1st Welch, 1st Durham and the 16th Brigade of the 70th Division. So the withdrawal of GT 36/3 takes only the 70th Division headquarters, and that of GT 38/2 only the 1st Essex."})
next(x for x in setup["61"]["supply"] if x["id"] == "61-s0")["held"] = {"prisoners": 10, "guards": 1}                            # 61.36
for x in setup["62"]["hurt"]:                                                                                                    # 62.32
    x["wait"] = [58, 1]
setup["62"]["rules"].append({"side": "cw", "case": "62.32", "text": "Repair of the broken-down tanks in Alexandria may not start before GT 58 OpStage 1."})
next(r for r in setup["61"]["land"] if r["id"] == "61-7")["note"].append("4 RTR is due in GT 29/2 on the schedule, but the scenario has it here already. Only the Tank Delivery Squadrons arrive then.")
setup["63"]["upgrades"] = [{"side": "cw" if r["side"] == "Commonwealth" else "ax", "case": r["case"], "text": f"{r['units']}: {r['change']}."} for r in rows(f"{SCN}/63-equipment-upgrades.json") if r["optional"]]
mines63 = [r for r in rows(f"{SCN}/construction.json") if r["scenario_group"] == 63 and r["kind"] == "minefield" and r.get("hexes")]
setup["63"]["mines"] = {"cw" if r["side"] == "Commonwealth" else "ax": {"hexes": r["hexes"], "text": r["what"], "more": r["free_choice"], "map": "E"} for r in mines63}
if len(done63) != 9:
    problems.append(f"63.48: changed guns found for {sorted(done63)} only")
for r in rows(f"{SCN}/scenarios.json"):
    next(s for s in scenarios if s["id"] == r["id"])["group"] = str(r["setup_group"])
orgs = json.loads((ROOT / "data" / "04-patrols-morale-organization" / "19.3-slots-by-unit.json").read_text(encoding="utf-8"))
if set(orgs["units"]) != set(units):
    problems.append(f"19.3: slots and units differ: {sorted(set(orgs['units']) ^ set(units))[:5]}")
org = {k: orgs[k] for k in ("parts", "rows", "caps", "units")}
org["groups"] = {n: [r["name"] for r in rows("13-unit-data-axis/19.7-battle-groups.json") if r["nationality"] == full] for n, full in (("de", "German"), ("it", "Italian"))}
ref = {"version": 1, "org": org, "setup": setup, "campaign": campaign, "fleet": fleet, "air": air, "patrol": patrol, "building": building, "sea": sea, "combat": combat, "production": production, "repair": repair, "sequence": sequence, "initiative": initiative, "schedule": schedule, "events": events, "supply": supply, "scenarios": scenarios, "units": units, "codes": codes, "weapons": weapons, "terrain": terrain, "trucks": trucks,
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
