"""Build app/vassaldata.js from the VASSAL module: which counter is which unit, its place on the organization charts, and
where the map sections and the boxes off the map lie on the board.

    python tools/build_vassal.py PATH/CNAv2.1.0.vmod [-v]

The module's organization charts hold the same units as the app's formation sheets, so counters are paired one to one
within each chart. -v lists every pair whose label is not the same in both.
"""
import json
import re
import sys
import xml.etree.ElementTree as ET
import zipfile
from difflib import SequenceMatcher
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
NATION = {"BR": "British", "IN": "Indian", "AU": "Australian", "NZ": "New Zealand", "SA": "South African", "IT": "Italian", "GE": "German"}
SHEET = {"GE 5th Light Panzer Division": '5th Light ("Leichte") Panzer Division (later the 21st Panzer Division)',
         "BR Unassigned Air units": "Unassigned Anti-aircraft Units", "GE Unassigned Air Units": "Unassigned Anti-Air Units (German)",
         "GE Unassigned Infantry Units": "Unassigned Infantry Units (German)",
         "IT Unassigned Infantry and Recon Units": "Unassigned Infantry and Reconnaissance Units (Italian)"}
NO_SHEET = ("SGSU", "Kampfgruppe", "Battlegroups", "Misc", "MISC", "Main Map")
BY_HAND = {  # spelled too differently, or several units share the label
    "AL 1 Pol - Polish X": "1st Polish Bn", "AL 1 Pol - Polish X (MG)": "Kopanski MG Coy", "AL 1 Pol - Polish X A(T)": "1st Polish Anti-tank Coy",
    "AL 1FMtMr - none": "1st Company, Fr Mtr Marine", "BR Selby - Matruh": "Selby Force / The Matruh Garrison HQ", "GE 2-5 - 5 Le": "II/5 Panzer Bn",
    "IN 13DCL - 161 InMtr X": "13th DCO Lancers", "IT 46 - 102 (SPA)": "102nd Anti-tank Bn", "IT 46 - 102 (AA)": "102nd Anti-aircraft Bn",
    "IT V-3 Littorio": "V Articelere Bn", "IT VI-3 Littorio": "VI Articelere Bn", "IT IV - Derna": "IV Coastal Def Arty Group",
    "IT V - 31-Tbk": "5th Artiglieri Regt", "IT VI - 31-Tbk": "6th Artiglieri Regt", "IT VII - 31-Tbk": "7th Artiglieri Regt",
    "IT 2 Libyan (ART)": "2nd Libyan Artillery Regt", "IT 2 Libyan - none": "2nd Libyan Infantry HQ",
    "IT I(L) - none": "I(L) Tank Bn", "IT II(L) - none": "II(L) Tank Bn",
    "SA KafrRfl- 4-2SA": "Kaffrarian Rifles", "SA 1SA Plc - 6-2SA": "1st S. African Police", "SA 2SA - 6-2SA": "2nd S. African Police"}


def flat(text):
    return re.sub("[^a-z0-9]", "", str(text or "").lower())


def like(a, b):
    return SequenceMatcher(None, flat(a), flat(b)).ratio()


def units():
    text = (ROOT / "app" / "reference.js").read_text(encoding="utf-8")
    for m in re.finditer(r'"units":\s*\{', text):
        found = json.JSONDecoder().raw_decode(text[m.end() - 1:])[0]
        if all("name" in u and "sheet" in u for u in found.values()):
            return found
    sys.exit("No unit list in app/reference.js")


def score(label, u, all_units):
    """How well a counter's label fits a unit: its own label first, then its parent's."""
    label = label[3:] if label[2:3] == " " else label
    kind = re.search(r"\(?\b(%s)\)\s*$" % "|".join(map(re.escape, HINT)), label)
    own, up = (re.split(r"\s-\s?|\s(?=\d+-\dAus)", label[:kind.start()] if kind else label, maxsplit=1) + [""])[:2]
    up = "" if up.strip() in ("none", "star") else up
    parent = all_units[u["parent"]]["ctr"] if u["parent"] else ""
    mine = u["ctr"] or u["name"]
    s = 10 if flat(own) == flat(mine) else 6 * like(own, mine)
    s += 3 if flat(up) == flat(parent) else 2 * like(up, parent) if up and parent else 0
    return s + (1 if kind and hint(kind[1], u) else 0)


HINT = {"ACAV": "recon|aufkl|armou?red car", "ATG": "anti-?tank|panzerj", "ENG": "engineer|pioneer|genio", "SPA": "anti-?tank", "AA": "anti-?air|flak", "A(T)": "anti-?tank", "MG": "machine|(?<!mtr )mg |mitr", "ART": "\\bart", "MMG": "mtr mg", "INF": "infan"}


def hint(kind, u):
    return bool(re.search(HINT.get(kind, "$^"), u["name"], re.I))


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    all_units = units()
    with zipfile.ZipFile(sys.argv[1]) as z:
        root = ET.fromstring(z.read("buildFile.xml"))
    charts = {}
    for m in root.iter():
        if m.tag.endswith(("WidgetMap", "module.Map")):
            for p in m.iter("VASSAL.build.widget.PieceSlot"):
                charts.setdefault(m.get("mapName"), []).append(p.get("entryName"))
    sheets = sorted({u["sheet"] for u in all_units.values()})
    pairs, doubt, left, over = {}, [], [], []
    for label, name in BY_HAND.items():
        found = [k for k, u in all_units.items() if u["name"] == name]
        if len(found) != 1 or not any(label in v for v in charts.values()):
            sys.exit(f"By hand: {label} = {name}: {len(found)} units have that name, or the counter is not in the module")
        pairs[label] = found[0]
    for chart, labels in sorted(charts.items()):
        if any(x in chart for x in NO_SHEET):
            left += [x for x in labels if not re.search("SGSU|Navy", x) and x[:1] != "m"]
            continue
        clean = lambda t: re.sub("Divisione|Division|Fanteria|Infantry", "", t)
        sheet = SHEET.get(chart) or max(sheets, key=lambda s: like(clean(chart[3:]), clean(s)))
        pool = [k for k, u in all_units.items() if u["sheet"] == sheet]
        ranked = sorted(((score(x, all_units[k], all_units), x, k) for x in dict.fromkeys(labels) for k in pool), key=lambda r: (-r[0], r[1], r[2]))
        for s, x, k in ranked:
            if x in pairs or k in pairs.values() or s < 5:
                continue
            tie = [r for r in ranked if r[1] == x and r[2] != k and r[2] not in pairs.values() and abs(r[0] - s) < 0.01] \
                or [r for r in ranked if r[2] == k and r[1] != x and r[1] not in pairs and abs(r[0] - s) < 0.01]
            pairs[x] = k
            if s < 10 or tie:
                doubt.append((round(s, 1), chart, x, all_units[k]["ctr"], all_units[k]["name"], ("TIE with " + "; ".join(f"{r[1]} = {all_units[r[2]]['name']}" for r in tie)) if tie else ""))
        left += [x for x in labels if x not in pairs]
        over += [(sheet, all_units[k]["ctr"], all_units[k]["name"]) for k in pool if k not in pairs.values()]
    pairs["BR 200 Gds - none"] = next(k for k, u in all_units.items() if u["name"].startswith("22nd Guards"))      # the same brigade, renamed
    left.remove("BR 200 Gds - none")
    board = next(m for m in root.iter("VASSAL.build.module.Map") if m.get("mapName") == "Main Map")
    zones = {z.get("name")[4:]: [int(n) for n in re.findall(r"-?\d+", z.get("path"))]
             for z in board.iter("VASSAL.build.module.map.boardPicker.board.mapgrid.Zone") if re.fullmatch("Map [A-E]", z.get("name"))}
    if sorted(zones) != list("ABCDE"):
        sys.exit(f"Map sections found: {sorted(zones)}")
    boxes = {z.get("name"): [int(n) for n in re.findall(r"-?\d+", z.get("path"))]
             for z in board.iter("VASSAL.build.module.map.boardPicker.board.mapgrid.Zone") if re.match("(Tunis|Gabes|Tripoli)", z.get("name"))}
    maps, homes = [], {}
    for m in root.iter():
        if m.tag.endswith("WidgetMap"):
            for s in m.iter("VASSAL.build.module.map.SetupStack"):
                for p in s.iter("VASSAL.build.widget.PieceSlot"):
                    if m.get("mapName") not in maps:
                        maps.append(m.get("mapName"))
                    homes[p.get("entryName")] = [maps.index(m.get("mapName")), int(s.get("x")), int(s.get("y"))]
    out = {"module": root.get("name"), "version": root.get("version"), "zones": zones, "boxes": boxes, "maps": maps, "homes": homes, "counters": dict(sorted(pairs.items()))}
    (ROOT / "app" / "vassaldata.js").write_text(
        "/* Built by tools/build_vassal.py from the VASSAL module. Do not edit. Labels of counters with the unit each is, the outlines of maps A to E and of the boxes in pixels, and the place of every counter on the charts: [map, x, y]. */\n"
        "window.CNA_VASSAL = " + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8", newline="\n")
    if "-v" in sys.argv:
        for d in doubt:
            print(*d, sep=" | ")
        print("COUNTERS LEFT", *left, sep="\n  ")
        print("UNITS LEFT", *over, sep="\n  ")
    print(f"{len(pairs)} counters paired, {len(doubt)} by likeness, {len(left)} counters and {len(over)} units left")


main()
