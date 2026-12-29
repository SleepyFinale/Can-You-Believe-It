# 11. Scenarios: set-up, starting supply, special rules, victory (59-65)

Sources: the July 2021 Scenarios book (SB, cited by printed page in the data
files) and the 1979 scan (cited by 0-based index). The 2021 pages for 60-64 are
the 1979 pages with a few red edits, so most misprints are in both. Every known
edit is in `errata-differences.json`.

All tables are in `data/11-scenarios/`. This file gives the procedures and does
not repeat the tables. The abstracted set-ups (59.6, 60.9, 61.7, 62.6, 63.8,
64.6) are out of scope and were not recorded.

Terms: GT = Game-Turn, OpS = Operations Stage, TOE = strength points, SGSU =
Squadron Ground Support Unit, OA = the unit's organization sheet. "Default"
marks a proposal of this spec where the rules are silent or unclear; make each a
visible setting.

## Data files

| File | Content |
| --- | --- |
| `scenarios.json` | Eight playable scenarios: start, end, set-up group, victory case |
| `59-setup-notation.json` | Set-up abbreviations |
| `60-` to `63-land-deployment.json` | Units, hexes and First Line trucks, linked to the OA data |
| `tank-compositions.json` | Tank rosters that differ from the OA sheets; broken-down tanks |
| `convoy-trucks.json` | Second and Third Line trucks, and the Italian First Line pool of group 61 |
| `initial-supply.json` | Dumps, pools, air facility supply |
| `air-strengths.json`, `pilots-and-sgsu.json`, `air-facilities.json` | Air Game set-up |
| `malta.json`, `fleet.json` | Malta capacity and anti-aircraft; warships |
| `construction.json` | Forts, minefields, roads, rail, pipeline, ports, repair facilities |
| `scenario-restrictions.json` | Release limits, replacement cuts, planning before play |
| `63-equipment-upgrades.json` | El Alamein weapon changes |
| `64-short-campaign-production.json` | Production totals for the shorter campaign |
| `victory-points.json`, `victory-levels.json` | Points and result levels |
| `errata-differences.json` | 1979 against 2021 |

Initiative at the start is in
`data/01-core-sequence-capability/initiative-scenario-start.json`.

## 59.0 Reading a set-up

- **59.2** Units are listed by hex. A formation name brings everything assigned
  to it on its OA sheet, changed by Less, Assg, Det, Att or Consists of
  (`59-setup-notation.json`).

- **59.2** Several hexes for one group: divide the units freely, inside stacking
  limits.

- **59.2** Units in the same hex may be attached and detached freely before
  play, inside formation and stacking limits.

- **59.2** A formation listed over its limits works normally but may receive no
  new units. If one leaves, it may not be replaced beyond the limit.

- **59.32** Planes start fueled and armed at no cost. Only the refitted ones may
  fly missions (38.31); the rest may only transfer.

- **59.33-59.34** Planes and pilots are assigned freely, within squadron
  composition (35.2).

- **59.35** SGSUs at a facility may not exceed its readying capability.

- **59.36** No plane maintenance in the first OpStage of a scenario.

- **59.42** First Line trucks go to units in their listed hex, split freely.

- **59.43** Air facility trucks start at an air facility.

- **59.44** Supply trucks start with a friendly combat unit, at a dump, or in a
  major city, town or oasis. The Axis may also start them off-map.

- **59.45 (2021 note)** Any truck may start loaded with any supplies, or
  carrying men or anti-aircraft units, at no cost. These loads are extra to the
  listed supplies.

- **59.52** Every air facility has a dump. A dump placed there merges with it.
  Pooled air facility supply never goes to off-map facilities.

- **59.53** Dummy dumps may not share a hex with an air facility.

- **59.54** Axis coastal shipping starts empty.

### Calculation: expand a deployment row

- Inputs: one row, the OA units, `tank-compositions.json`, the scenario start.

- Procedure:

  1. Start from `scope`: `unit` or `hq_only` = the one counter; `formation` = the counter and all its assigned descendants; `sheet` = the whole sheet. If `consists_of` is present, use it as the entire roster below the headquarters.

  2. Remove `less` and `detached`, each with its own descendants if its scope is `formation`.

  3. Add `assigned` and `attached`, expanding them the same way.

  4. Drop units that arrive after the start or have been withdrawn by then. This step is an inference (see Ambiguities 1), and a unit named in the row itself always stays.

  5. Strength: OA value, then `tank-compositions.json`, then `toe_override`, then group rules (63.41, 63.48, 63.31).

- Output: units with parent, attachment, strength and place.

- Check done: for group 60 this gives every unit the OA sheets mark as deployed
  at the start, once each, for both sides.

### Calculation: starting truck loads (59.45)

- Inputs: Truck Points by type and hex, points already used to carry men, guns
  or anti-aircraft units.

- `free load = sum over types (free Truck Points x capacity)`, from
  `54.2-truck-characteristics.json`.

- Output: the most supplies each stack may carry on top of the listed dumps, by
  supply type chosen.

- 61.36 and 63.35 repeat this for trucks not carrying men or equipment.

- Edge: the listed 2nd/3rd Line trucks may start loaded even if the hex holds no
  dump.

### Calculation: divide a supply pool

- Inputs: a `pool` or `air_pool` row, the player's split.

- For each supply type: the parts sum to the total; each active dump holds at
  least `min_share_per_active_dump x total` and `min_points_per_dump`, and at
  most `max_share_per_dump x total`; dummies hold nothing.

- Rounding is not stated. Default: round a minimum up and a maximum down.

| Pool | Dumps | Limits |
| --- | --- | --- |
| 61.36 Commonwealth | 9 active, 3 dummy, one per listed hex | max 25% each; min 50 of ammo, fuel and stores each |
| 61.44 Axis | 3 active, 2 dummy | max 50% each |
| 62.35 Commonwealth | 4 active of 6 | min 20% each, so 20% is free |
| 62.45 Axis | 3 active of 5 | min 20% each, so 40% is free |
| 63.35 Commonwealth | 10 active, 3 dummy, two pools | up to 5 near the front; three fixed hexes |
| 63.45 Axis | 7 active, 3 dummy, two pools | max 33% each; at least 5 counters on maps A-C |

- Edge, 63.45: three dumps at 33% hold only 99%. With exactly three active dumps
  in a pool, default to allowing one third. A pool cannot be placed in full in
  fewer than three.

- `per_facility` rows: multiply by the number of facilities of that type on the
  map, not off-map ones.

## 60.0 Group One: The Italians (GT 1, OpS 1)

- **60.31** Two TOE of Autoblinda 40 may go to two different units, ignoring
  composition limits, or wait in Tobruk as trained replacement points.

- **60.32** Planes may be based within facility capacity, none in Italy, Sicily
  or Crete. No refitting before GT 1 OpS 2.

- **60.35** All Axis coastal shipping starts in Tripoli.

- **60.36** Malta raids: Availability Level I only.

- **60.37** September 1940 convoys (GT 1-2) are planned before play on lanes 2,
  3 and 6.

- **60.41 plus Land p.10 errata** The 1st Buffs and 1st Hampshires start with
  the Matruh Garrison.

- **60.44** Unlimited supply in Cairo and Alexandria.

- **60.45** Fleet: 1 battleship, 3 cruisers, 7 destroyers per 30.6. No movement
  before GT 2 OpS 1. Ships may fire.

- **60.46** Malta construction may begin in October 1940 (GT 3).

- **60.47** No Commonwealth Replacement Points before November 1940 (GT 7). Some
  reinforcements need training units.

- **60.5** Whoever controls an air facility may use it.

- **60.6** Axis initiative for GT 1, then rolled.

## 61.0 Group Two: The Desert Fox (GT 26, OpS 3)

- **61.34** No Malta construction or repair until GT 27.

- **61.37** The fleet stays in Alexandria until GT 27 OpS 1.

- **61.41** German units due before GT 26 OpS 3 start within one hex of El
  Agheila, not east of it, with their scheduled trucks. Ariete is within two
  hexes, not east.

- **61.41** Sabratha: six infantry battalions lost, MG battalion and artillery
  regiment at 1 TOE each. All may be rebuilt.

- **61.42** One roll on the German Pilot Arrival Table for March 1941.

- **61.42** German planes = all arrivals in 34.87 before GT 26 OpS 3, all
  refitted. Derived: 62 Bf 110, 15 Fw 200C, 45 Ju 87B, 36 Ju 88D, 12 Hs 126
  (170). This counts all of March 1941, because GT 26's share may arrive in its
  OpS 1 (34.84).

- **61.42** The Axis may add one airfield and one landing strip in any hex west
  of El Agheila.

- **61.44** No convoy in GT 26. Plan GT 27 and 28 before play.

- **61.5** Axis initiative through GT 27; roll from GT 28.

### Calculation: releases from Cairo and Alexandria (61.38)

- Inputs: OpStage, units in Cairo and Alexandria, broken-down tanks per 7th
  Armored battalion.

- GT 26 OpS 3: nothing may move.

- From GT 27 OpS 1, each OpStage:

  - one battalion from the general group (22nd Guards Brigade counts as one battalion);

  - one 7th Armored tank battalion, if `operational tank TOE / total tank TOE >= 0.75`;

  - one 7th Armored non-tank battalion.

- 7th Armored headquarters move at any time.

- 18th Australian Brigade appears in Alexandria at GT 27 OpS 1, moves from OpS
  2, and does not count against the limits.

- No Commonwealth replacements in March 1941, and none pre-planned.

- Battalions kept back may be needed for training.

- See Ambiguities 5 and 6.

## 62.0 Group Three: Operation Crusader (GT 57, OpS 3)

- **62.32** 42nd RTR gains 7 Matildas in GT 58 OpS 1 if it does not move,
  otherwise in OpS 2.

- **62.32** Repair of the broken-down tanks in Alexandria may start in GT 58 OpS
  1.

- **62.34** At most 10 light, 20 medium and 10 heavy supply trucks within five
  hexes of Tobruk. No air facility trucks at Tobruk.

- **62.37** The 10th Light Flotilla is active but may not raid Alexandria until
  December (GT 59).

- **62.42** Other Italian light tanks are already inside unit strengths. Do not
  add them.

- **62.46** Coastal shipping may start at ports on maps A, B and C.

- **62.47** Axis replacements for all November OpStages are planned before play.

- **62.7** The Commonwealth has the first initiative, or both may agree to roll.
  Then roll normally.

## 63.0 Group Four: El Alamein (GT 102, OpS 1)

- **63.31 A-E, 63.48 A-F** Upgrades: `63-equipment-upgrades.json`. Commonwealth
  AT units: `count = ceil(0.40 x AT units)`.

- **63.41** Axis infantry-type units: `start TOE = ceil(2/3 x maximum TOE)`.
  Example: maximum 5 gives 4.

- **63.43** Unrefitted German planes may not be readied until OpS 2.

- **63.46** At most 10% of Axis air power in Italy or Sicily. Malta raids only
  in The Long Retreat.

- **63.5** No 10th Light Flotilla, no Raid on Rommel.

- **63.6** Axis has the first initiative, or both may agree to roll.

- **63.7** Forts, minefields, rail and ports: `construction.json`.

### Calculation: Long Retreat replacements (63.38, 63.47)

- Last Chance: none for either side.

- Commonwealth: `available = ceil(0.10 x listed maximum)` per item. Infantry and
  truck production tables are unchanged. First arrival GT 105 OpS 1. GT 105 and
  106 may be planned before play.

- Axis: `available = floor(0.05 x pool)` per item. All go to Tripoli and wait.

- First release: if the Axis holds Tobruk, Bardia or Mersa Matruh by GT 105 OpS
  3, 25% of the points in Tripoli may leave in GT 106 OpS 1. Rounding is not
  stated. Default: up, by type, as in the second release.

- Second release: `ceil(0.25 x available)` by type in GT 108 OpS 1.

## 64.0 Group Five: the campaigns

- **64.2-64.4** Full campaign: group 60 set-up, GT 1 OpS 1. Shorter campaign:
  group 61 set-up, GT 26 OpS 3. Both end after GT 111 OpS 3. Initiative as in
  the group used.

- **64.51** All normal actions are allowed.

- **64.52** Malta: use the campaign row of chart 44.41.

- **64.53-64.54** Shorter campaign: replace totals from
  `64-short-campaign-production.json`.

  - Other Italian items: `lost = ceil(0.5 x points that could be planned through GT 24)`. Exception: 60 CV L.3 and CV 33/35 stay.

  - German chart, Commonwealth trucks and infantry: no change.

## Victory calculations

Points are in `victory-points.json`, levels in `victory-levels.json`.

### Test: does a unit hold the place?

| Case | Unit | Supply test |
| --- | --- | --- |
| 60.81 | combat unit | convoy route to the city named in the condition |
| 60.82 | combat unit with a non-parenthesized Close Assault Rating | route of at most one Game-Turn to a dump or city that traces back to Cairo (Commonwealth) or Tripoli (Italian) |
| 61.8 | "holds", not defined | none stated |
| 62.8 | combat unit of any strength | supplies to exist for one month (4 GT) and ammo for one round in each of 3 OpStages |
| 63.91 A | at least a brigade equivalent | none |
| 63.92 | all combat units in the place | one Game-Turn of stores, ammo to fire all weapons twice, fuel for 20 CP |
| 64.73 | combat unit of at least 1 TOE | at the end of the game: stores and water for one Game-Turn, ammo to fire three times, fuel for 20 CP |

- Consumption comes from the logistics section: stores and water tables, ammo
  per round (50.2), and `fuel = rate x ceil(CP / 5)` (49).

- Output per place: held by whom, points, and which resource falls short and by
  how much.

- 62.8 does not name water. Default: include stores and water.

- 63.92 asks this of all combat units there; 64.73 excludes only the units that
  fail.

### Levels

- **60.81** Check the conditions in `priority` order for each side. If neither
  side meets one, the text gives no result. Default: show "no victory".

- **60.82** First check the Commonwealth Strategic Victory (no Italian combat
  unit can trace supply). Otherwise most points wins a plain Victory. A tie is
  not covered.

- **61.8** Whoever holds Tobruk at the end wins; further places raise the level.

- **62.8** `difference = higher total - lower total`: 10 or more Strategic, 6-9
  Decisive, 1-5 Tactical, 0 draw. Losses may be compared informally but do not
  count.

- **63.91** A: Axis in Alexandria. B: Axis TOE on map E against Commonwealth TOE
  on map D, not counting Layforce and SAS. Higher total wins a Tactical Victory.
  A tie is not covered.

- **63.92** Axis points: 10 or more Strategic, 4-9 Substantive, 1-3 Marginal, 0
  Commonwealth win. The maximum is 16.

### Campaign score (64.7)

1. **64.71** Automatic Axis win at any date: all hexes of Alexandria (2) and
   Cairo (5) occupied for one full Game-Turn, with a truck route of at most 90
   movement points to a dump that Tobruk or Tripoli can supply in any way.

2. **64.72** Automatic Commonwealth win from GT 35 OpS 1: no Axis combat unit
   can trace 60 truck movement points to such a dump. Air and coastal shipping
   units do not save the Axis.

3. Otherwise total three kinds of points:

   - **64.73** places held;

   - **64.74** 1 per unused Replacement Point on the side's production charts. Leave out planes and trucks, and for the Commonwealth infantry too. Example: 35 Crusader I allotted, 18 used, 17 points;

   - **64.75** Commonwealth voluntary withdrawals, below.

4. **64.76** `ratio = higher / lower`: 1 draw; above 1 to 1.5 Marginal; above
   1.5 to 2.5 Decisive; above 2.5 Smashing. If the lower total is 0 the ratio is
   not defined. Default: Smashing if the other side has points, draw if both are
   0.

### Calculation: withdrawal points (64.75)

- Who: a Commonwealth combat battalion or battalion-equivalent of infantry,
  armor, artillery or anti-tank guns. Not companies, not anti-aircraft, not
  withdrawals required by the Reinforcement Track.

- Conditions: at least 75% of TOE Strength, and it starts the Stage in
  Alexandria or Cairo.

- `points = min(3, 0.5 x weeks gone)`. One week is one GT, so the cap comes
  after 6 GT.

- Each time such a battalion returns: -2. It may not be withdrawn again for six
  months, which is 24 GT.

- Check: gone 6 GT and returned = 3 - 2 = 1. Gone 3 GT and returned = 1.5 - 2 =
  -0.5.

- Default: the cap of 3 is per unit for the whole game.

## State to track

- Scenario, start, end, and whether the shorter campaign totals apply.

- Set-up choices: hex picked for each unit, dump contents, dummy and real
  minefields, facilities placed.

- 61.38: units released this OpStage, per group.

- 62.32: whether 42nd RTR moved in GT 58 OpS 1.

- 63.47: Axis points held in Tripoli, releases made.

- Per production item: allotted and used (64.74).

- Per withdrawn battalion: GT out, GT back, points earned.

- Who holds each victory place, and the supply test at the end.

- Consecutive OpStages in which the Axis occupies all of Alexandria and Cairo (3
  needed).

## Dependencies

- OA and weapon data: sections 12 and 13. Reinforcements, production, repair,
  training: section 5. Trucks, dumps, ports, convoys: section 10. Consumption:
  section 9. Initiative and calendar: section 1.

- Air rules: 34.89 pilot tables, 35.2 squadrons, 43.1 Mediterranean basing,
  44.41 Malta commitment (scan 177). Fleet: 30.0 and 30.6.

- Axis Airplane Reinforcement Chart:
  `data/08-air-game/34.87-axis-airplane-reinforcement.json`, already applied to
  the German planes of 61.42.

- Ship names and arrival for the 60.45 fleet:
  `data/06-engineers-construction-misc/30-commonwealth-fleet.json`. Its GT 1
  ships match 60.45: 1 battleship, 3 cruisers, 7 destroyers.

- Several plane names in 62 and 63 have no row on the aircraft charts: see
  section 8, ambiguity 20.

## Ambiguities

1. **Units not in a set-up.** Many units the OA sheets have in play by then are
   not listed in groups 62 and 63, including the Rommel counter and, in 62, the
   605th, I/75, I/33 Flak and 606 Flak of the 21st Panzer. The text does not say
   whether they are lost, elsewhere or forgotten. Default: absent, with a manual
   add. In 61, Rommel is among the German units already arrived.

2. **63.2** The end of The Last Chance and The Long Retreat is garbled. The
   Game-Turn Record Track settles it: GT 102 OpS 3 and GT 111 OpS 1. 63.2 also
   says "December 3/IV" for The Long Retreat, which is GT 110 OpS 3.

3. **63.41** 12th Bersaglieri is printed in E3133, deep in Commonwealth ground.
   D3133 fits. The 200th Rifle Regiment has no hex at all. "XXIV Corps"
   artillery has no counter.

4. **60.7, 61.6, 63.74** Tobruk's port at efficiency 7 (or "reduced" to 5) does
   not fit the chart maximum of 5. See section 10.

5. **61.38** "Released" is not defined for the general group: moving out of
   Cairo and Alexandria, or any movement. Default: leaving the city hexes.

6. **61.38** 7th Armored's non-tank battalions are "in addition", so three
   separate limits are used here. The other reading is one shared limit. "All
   starting in April" is read as GT 27 OpS 1.

7. **61.31, 61.38** The 2021 text puts 4 RTR in 7th Armored at GT 26, while its
   OA sheet has it arriving at GT 29. The set-up is used. Do not bring it in
   twice.

8. **62.31** "12/15 Aus In Bn" with 4 TOE matches no counter; 2/15 Australian is
   likely.

9. **62.32** 7th Hussars add up to 11 TOE against a maximum of 10. **63.32** The
   9th Australian cavalry line is unclear and adds up to 10 against 8.

10. **62.41** 708th Heavy Weapons Company is present at GT 57 but arrives at GT
    76 on its sheet. Do not bring it in twice.

11. **63.42** II/8 Panzer has "1PzIII6" and "1PzIV6" in both editions. The
    models are unknown, and the German tank chart (4.49) has no PzIII or PzIV
    with a similar letter.

12. **63.43** The number of Axis landing strips is garbled ("nine Airfields,
    eight one Flying Boat Basin"). Eight is likely.

13. **63.48 F** Two artillery battalions of the 164th are both printed III/220.

14. **63.35** No Commonwealth air facility supply is given for El Alamein.

15. **60.5** Amiriya is E2212, but E3212 in 61.33 and 62.33. **60.31** Benghazi
    is printed B4827; A4827 is used.

16. **60.43** One truck group is "Anywhere, maps" with no letters. Default: any
    map.

17. **62.37 against 30.45** 30.45 allows the frogman raid only in a campaign
    game. 62.37 allows it in Crusader. The specific case is used.

18. **61.8** "Villages/cities in Egypt" is not listed. Default: the player picks
    from places in `important-locations.json` that lie in Egypt.

19. **64.71** The dump only has to be suppliable from Tobruk or Tripoli "in any
    way", so no distance limit is applied past the dump.

20. **64.74** Whether unused Axis infantry points count: only the Commonwealth
    exclusion is printed, so they count.
