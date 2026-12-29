# 14. Record sheets, organization forms and turn record tracks (4.5, tracks on Maps D and E)

Sources: "Land" is the Land rulebook and "A&L" the Air & Logistics rulebook
(both July 2021, integrated errata). "Scan" is the 1979 scan, cited by 0-based
page index. The blank forms and the tracks exist only in the scan (179 and 180;
190 and 191). Rulebook text wins over the scan.

Terms: GT = Game-Turn, OpS = Operations Stage, CP = Capability Point, CPA =
Capability Point Allowance, TOE = strength points, TP = Truck Point, OA =
organization-at-arrival sheet, SGSU = Squadron Ground Support Unit.

"Default" marks a choice this spec proposes where the rules are silent or
conflict.

## Data files (`data/14-record-sheets/`)

| File | Content |
| --- | --- |
| `log-sheets.json` | The 13 printed sheets: printed and rulebook names, owner, layout, use |
| `log-sheet-fields.json` | Every field: label, type, unit, whether entered, tracked or calculated, when it resets, formula, case |
| `unit-box-fields.json` | What goes in one unit box of a TOE sheet |
| `infantry-division-slots.json` | Preprinted boxes on the infantry division sheet |
| `turn-track-events.json` | Dated events on both tracks, with the rule each belongs to and whether the dates agree |
| `other-records.json` | Records the rules require under other names, or with no form |
| `bookkeeping-by-phase.json` | Which records change in each phase (derived checklist) |

The calendar and the unit reinforcement and withdrawal flags of the tracks are
in `data/01-core-sequence-capability/game-turn-record-track.json`. All 111 boxes
of both tracks were read again for this domain and match that file.

Two older files list some of the same form columns and agree with this set:
`09-logistics-fuel-ammo-stores-water/log-sheet-fields.json` and
`10-trucks-supply-ports-convoys/naval-convoy-log-sheet.json`. Load the fields
from this domain.

## Rules

- **4.5** Nearly all information is kept on paper, partly because it is secret.
  Players may copy, change or replace any sheet, so the printed box and row
  counts are not limits.

- **2.2 (Land p.4)** One log sheet per counter on the map.

- **4.51** Sheets are grouped by job: Field Commander, Rear Area Commander, Air
  Marshal, Logistics Commander. The grouping has no effect on play.

- **4.52 A** Counter identity: name, Basic Morale, current Morale
  (Commonwealth), assigned parent, garrison, engineering capability.

- **4.52 B** One box per attached unit. A unit with several weapons systems
  takes one box per system but stays one unit.

- **4.52 B, 19.28** A unit assigned to this parent but elsewhere still fills its
  place. Mark it detached; nothing else may use the place. An eliminated unit
  frees it (19.23).

- **4.52 C** Divisional units are those attached directly to the division rather
  than under a brigade HQ. Commonwealth Armored Divisions are the exception.

- **4.52 D** Augmentation holds units attached beyond the normal organization
  (19.5). They are attached here even if assigned to another parent.

- **4.52 E** First Line trucks: total and empty by type, then what the others
  carry (four supplies, infantry, guns). These trucks have no counter (53.11).

- **4.52 F** Combat Information holds Actual Points, normally the maximum the
  counter could produce.

- **11.36** Keep both Raw and Actual totals for each parent. Strengths stay
  secret until used in combat.

- **6.14** CP spent are recorded per unit, counting both players' parts of the
  OpS. **6.16** Unused CP are lost.

- **6.29** Cohesion is tracked per unit, even inside a parent.

- **19.2** New or changed assignments are made in the Reorganization Segment and
  recorded on the parent's sheet.

- **4.42** A new parent arrives: draw up its sheet from the reinforcement
  schedule, the OA sheet and the characteristics charts.

- **4.53** Vehicle repair, naval convoy (Axis convoys, either side's coastal
  shipping) and prisoner sheets.

- **4.54** One SGSU sheet covers an airfield: six squadrons, the most it can
  berth.

- **4.55** Truck, dump, supply summary and requisition sheets. The dump
  counter's number has no effect in play.

- **49.0** Record fuel changes at once. **49.15** Record how far each unit has
  moved since it last refuelled.

## Turn record tracks

- A marker shows the GT; a second shows the OpS (1 to 3). Every month has 4 GTs.
  GT 1 is September III 1940 and GT 111 is January I 1943.

- Numbers in parentheses are Operations Stages.

- `Rnf` = reinforcements by nationality. `ret` = units withdrawn earlier now
  return. `Wd` = units must be withdrawn. `Wd: Sq` = squadrons must be
  withdrawn.

- The tracks are reminders. The reinforcement schedules (4.43) and the rules
  decide the content; differences between tracks and schedules are listed in
  domain 05, ambiguity 11.

### Calculation: date of a Game-Turn

- Input: GT, 1 to 111. Output: year, month, week (1 to 4).

- `n = GT + 33` (weeks after January I 1940; GT 1 gives 34).

- `year = 1940 + floor(n / 48)`, `month = floor((n mod 48) / 4) + 1`, `week = (n
  mod 4) + 1`.

- Checked against all 111 track boxes. GT 1 = September III 1940; GT 15 =
  January I 1941; GT 63 = January I 1942; GT 111 = January I 1943.

### Calculation: absolute OpS number

- `index = 3 x (GT - 1) + OpS`. The difference of two indexes is the number of
  OpS between them.

- Use it for delays: raids planned seven OpS ahead (30.42), escapee return,
  training, construction.

- Check: GT 36 OpS 3 is index 108, and 108 + 7 = 115 is GT 39 OpS 1.

### Calculation: due events

- Input: the GT and OpS just reached, side, modules in use, scenario.

- Take the rows of `turn-track-events.json` for that GT. Rows with `op_stage`
  null apply from the start of the GT; others when their OpS starts.

- Drop air events (pilots, squadrons, basing, Ethiopia) if the Air Game is off.
  Drop scenario begin and end rows for other scenarios.

- Where `rule_agrees` is not true, show the note.

- For a scenario starting late, also apply every earlier lasting change
  (initiative, armor organization, ratings, permissions, evaporation) before
  play begins. Arrivals and exchanges before the start are already in the
  set-up.

## Calculations on the sheets

Formulas per field are in `log-sheet-fields.json`. The full rules stay in the
domains named here.

| Field | Procedure | Edge cases | Domain |
| --- | --- | --- | --- |
| CPA of the counter | Lowest effective CPA among attached units (6.15) | Gun CPA 0 counts as 10 except for movement (6.11); full motorization uses the truck's CPA (6.17) | 01 |
| Barrage, Anti-Armor, Close Assault | Raw = sum of TOE x that weapon's rating. Actual = Raw / 10, .5 up. Add all Raw first, divide once | Raw 0 to 4 gives 0. In a Close Assault with both sides under 10 Raw, Raw is used | 03 |
| Anti-Aircraft | Sum of TOE x rating, not divided (11.37) | | 03 |
| Vulnerability, Armor Protection | Shown per box, never totalled (11.38) | | 03 |
| Cohesion of the counter | Level of the largest unit; if several are equally large, their average to the nearest whole (6.27, 6.28), from the bottom up | Stored per unit | 01 |
| Stores need | Weekly rates | Prisoners eat each OpS | 09 |
| Fuel need | Below | Keep fractions | 09 |

Worked check (11.3, Land): 90th Light, 42 + 9 + 14 = 65 Raw offensive points,
giving 7 Actual.

### Calculation: truck balance of a unit or convoy

- Inputs: total TP by type; for each load, TP by type and points carried;
  capacities (`10-trucks-supply-ports-convoys/54.2-truck-characteristics.json`).

- `empty[type] = total[type] - sum of loaded TP[type]`. Reject a negative
  result.

- For each load, `points <= sum(TP[type] x capacity[type])`. Reject an overload.

- A partly filled TP is not empty. Default: one TP carries one kind of load.

- Light trucks carry half an infantry point each and may not tow guns.

- The capacities in the footer of the truck sheet (scan 179) equal chart 54.2.
  The footer leaves out anti-aircraft guns, which chart 54.2 rates separately.

- Example: 10 medium TP, 3 carrying 360 fuel (3 x 120, full) and 2 carrying 5
  ammunition (of 8): 5 empty.

### Calculation: Forces Supply Summary

- Needed: stores for the week; fuel and ammunition for the air force; fuel for
  combat units, maximum and minimum; ammunition for combat units.

- Available: the four supplies on each dump page and truck page, totalled.

- Output: `available - needed` per supply, and the number of OpS the stock lasts
  (`available / need per OpS`; stores in GTs).

- Default maximum fuel: every vehicle spends its full CPA, `sum(TOE x fuel rate
  x CPA / 5)`. Default minimum: planned moves only. The rules define neither.

- The form has no line for water needed. Add one from domain 09.

- A total hides distance. Supply must be in the unit's hex to be used, so show
  the balance by hex as well.

### Calculation: prisoner sheet checks

- Prisoners in a hex at most 40 (28.14). Prisoner CP at most 8 per OpS, for
  movement only (28.13).

- Guards needed: 1 Guard Point per camp, or 1 per 5 Prisoner Points when moving
  (28.17, corrected from 1). See domain 06.

- Keep the guards' unit of origin so they can return to it.

### Calculation: SGSU sheet checks

- Planes per squadron at most `total`, and ready planes at most `ready`, in
  `08-air-game/35.23-squadron-capacity.json`.

- 24 lines fit the largest squadron (Commonwealth from GT 39, 18 + 6). The three
  18-line panels fit every other squadron (16 or 12) but not that one.

- Two boxes per plane, fueled and ready. A plane stays fueled until it flies
  (38.25). Its bomb load is used by any mission, even one aborted (38.45).

## Errata and differences that matter

1. **20.55** "(January) 1/1939" is OpS 1 of GT 39. Both tracks confirm GT 39 for
   upgrading recon units.

2. **19.82** allows ad hoc anti-tank batteries "at any point"; the Axis track
   and the 1979 charts say from GT 75. The rulebook wins. Default: allow, with a
   warning before GT 75.

3. **34.84** has no squadron withdrawal for December II 1940, but the
   Commonwealth track prints `Wd: Sq` at GT 12 as well as GT 11. All other 17
   dates agree. Default: follow the chart.

4. **4.43a** (omission) adds a reinforcement at GT 28 OpS 2 and a withdrawal at
   GT 64 OpS 2. Neither is on the track.

5. **43.12, 43.13** The 2021 text is garbled ("1/35", "J5", "500/o"). The track
   confirms that bombers must be based on Crete from GT 35.

6. **Names differ.** The rulebook's General Supply Net Sheet is printed as
   Forces Supply Summary, and its Air Mission Log Sheet as Air Mission Control
   Sheet. The Squadron Composition Sheet of the air rules has no form of that
   name; the SGSU sheet holds the same data.

7. **"Three TOE Log Sheets"** in the introduction means three designs: brigade,
   infantry division, armored or German division.

## State to track

Fields marked `state` in `log-sheet-fields.json` are the minimum. The paper
forms lack places for things the rules need. Add:

- Per unit: maximum TOE; attached and assigned parent separately; hex; CP split
  by own and enemy part (8.17); movement since refuelling (49.15); fuel in tanks
  apart from fuel on trucks; gun position and patrol assignments, for the
  segment.

- Per vehicle marker: number, cargo, nationality, tow and repair attempts this
  phase.

- Per squadron: aircraft type for each plane, nationality, reserve planes,
  upkeep paid.

- Per truck group: Breakdown Points, and CP already used by its cargo (53.25).

- Per dump: owner, real or dummy, constructed or only supplies lying in the hex
  (24.9).

- Records with no form at all: Replacement Points, ships, raiders, Chariot Raid,
  air facility levels, construction projects, ports.

- A change log: GT, OpS, phase, field, old and new value, cause. Pencil and
  eraser have no undo; the tool should.

- Visibility: strengths, mission plots, gun positions, barrage plots, raiders
  and dummy dumps are secret. If both players share a tracker, each needs a
  private view.

## Dependencies

Sequence, CP, Cohesion (01); strengths (03); assignment and attachment limits
(04); replacements, breakdown, repair (05); ships, raids, prisoners (06); air
(08); supply use (09); trucks, dumps, convoys (10); scenario dates (11); unit
data and OA sheets (12, 13).

## Ambiguities and proposed defaults

1. **Reset time of CP and Breakdown Points.** They count for one OpS. Default:
   test rest recovery (6.24) at the end of the OpS, then clear both.

2. **Undated track events** (such as Initiative and Armor organization) print no
   OpS. Default: from the start of the GT.

3. **Chariot Raid.** The track gives GT 39 as the earliest date for the raid.
   30.41 lets the Axis attempt one from July 1941 but 30.42 needs planning seven
   OpS ahead. Default: earliest raid GT 39 OpS 1, planned in GT 36 OpS 3.

4. **Matruh Garrison to Selby Force.** The track and OA sheet say GT 12 OpS 2;
   the attachment chart says GT 13. Default: GT 12 OpS 2.

5. **Front Line and Other stores boxes** on the Field Commander sheet are
   undefined. Default: let the player tag units.

6. **Total Trucks (Convoy Pts.)** on the supply summary is unexplained. Default:
   all Second and Third Line TP.

7. **Vehicle sheet, number of vehicles.** The rules count TOE Strength Points
   and Truck Points (10 trucks). Default: points.

8. **Prisoners on trucks.** 28.18 lets trucks carry prisoners and the truck
   sheet has a column for them, but neither the footer nor chart 54.2 prints a
   capacity. Default: treat a Prisoner Point as an infantry point, shown as an
   assumption.

9. **CW (GT 29) and Cw (GT 32)** on the Commonwealth track are not in its
   legend. Take the units from the schedule.

10. **Brigade sheet.** Its two box areas and truck rows are unlabelled. They are
    read as Maneuver Elements (8), Augmentation (4), Total and Empty, from 4.52
    and the division sheets.
