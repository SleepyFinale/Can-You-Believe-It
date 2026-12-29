# 06 Engineers, construction, fortifications, minefields, raiders, prisoners, weather, fleet, Rommel (Sections 23-31)

Sources: **Land** = July 2021 Land rulebook, pp.38-45. **Airlog** = July 2021
Air & Logistics rulebook. **Scan** = 1979 scan (0-based index). Data files are
in `data/06-engineers-construction-misc/`. TOE = TOE Strength Point, CP/CPA =
Capability Point (Allowance), GT = Game-Turn, OpS = Operations Stage, ZOC = Zone
of Control, SP = Stacking Point.

## Data files

| File | Content |
| --- | --- |
| `24.17-construction-chart.json` | Units, supplies, time, terrain and ZOC limits per project, corrected to the 2021 rules |
| `24.18-demolition-chart.json` | Clearing, dismantling, destroying, unblocking |
| `27.91-desert-raider-raids.json` | Die results per raid target |
| `27.92-raid-on-rommel.json` | Printed as "27.54" on Scan 140 |
| `27.93-sas-raid.json` | Percent of planes destroyed |
| `27-special-units.json` | LRDG, DSA, Layforce, SAS, guards, prisoners, Rommel |
| `29.6-weather-table.json` | Dice ranges by season, with corrected GT ranges and chances |
| `29.7-foul-weather-location.json` | Map sections hit |
| `29-weather-effects.json` | All effects of each weather type |
| `30-commonwealth-fleet.json` | Ship ratings and arrival schedule |
| `30.46-chariot-raid.json` | Damage dice |

## 23 Engineers

- 23.11 Engineer counters are not combat units and have no ZOC. They may not
  voluntarily enter an Enemy-controlled hex unless it is Friendly-occupied.
  Correction: they use their parenthesized strength only when **not** stacked
  with a Friendly combat unit (the 1979 text said the opposite).

- 23.12 They can be replaced even after elimination, at the rates in 20.3
  (domain 05).

- 23.13 The two New Zealand Railroad Construction units (NZRRC, 10th and 13th)
  work only on railroads. The 1st South African Road Construction unit works
  only on roads.

- 23.14 An HQ marked E has engineering capability but is otherwise an ordinary
  HQ.

- 23.15 (addition) The 42nd and 44th RTR return with Scorpions. Each counts as
  an engineer unit for minefields only, while it has at least 6 Scorpion TOE.
  Those points may never be transferred.

- 23.24 An unpinned engineer battalion or E-HQ attached to the assaulters shifts
  Close Assault one column in their favor against a fortified hex that is not a
  Major City.

- 23.26 Engineers never build or destroy river or wadi crossings, nor affect
  escarpments.

- 53.32 They recover abandoned vehicles (domain 10).

**Finding engineers in the unit data.** `engineering_capability` marks E-HQs and
the 2/1 Australian Pioneer Battalion. Real engineer counters have that flag
false: recognise German ID code `gg` and Italian `bb`/`bbb` instead, the
Commonwealth railroad units and `1 SARC` (code `uu`). The Almasy unit is "DSA"
in the rules and "DSKA" on its counter. The Commonwealth has almost no engineer
battalions, so its HQs do most of the work. The 9th Australian Division HQ
counter is printed with an E (Scan 184), but `4.45-oa-units.json` has it false;
check before use.

## 24 Construction

### General rules

- 24.11 Work starts in the Construction Segment and completes at the **start**
  of a later Construction Segment. The starting OpS counts.

- 24.12 If a unit doing the work spends any CP, work halts and that OpS does not
  count. Working units do not affect road or track stacking.

- 24.13 All supplies must be in the hex at the start of the Construction
  Segment. They are spent at once and are lost if the unit is later forced to
  move or fight.

- 24.14 Normal Stores, fuel, etc. are paid as well.

- 24.15 One project per unit at a time. Stacking limits apply.

- 24.16 Work may be stopped voluntarily at any time.

- 24.21 Hot weather: 10 more Water Points per site per OpS. The chart exempts
  supply dumps.

- 24.22 Sandstorm or rainstorm in the hex: the OpS does not count, but progress
  is kept. If a working unit leaves the hex during the storm, all progress is
  lost.

- 24.23 Pinned units cannot work; treated like 24.22.

### Per project (numbers are in the chart file)

- 24.3 **Minefields.** Clear, sand/gravel or rough; one per hex, real or dummy;
  not in a Major City or an Enemy-controlled hex.

- 24.4 **Fortifications.** Need an engineering unit **and** an infantry
  battalion of 3+ TOE, both spending no CP for three full segments. One level at
  a time. New ones: maximum Level 2, not in mountain, salt marsh, desert, major
  city or delta, nor in an Enemy ZOC. Rebuilding is allowed in an Enemy ZOC, up
  to the original level. No other construction in the hex. They can never be
  removed voluntarily.

- 24.5 **Roads.** Only printed "unfinished road" hexes can be built, only
  destroyed hexes rebuilt. Until then they act as tracks. Hexes per segment: 1
  for an infantry battalion of 3+ TOE, an engineer company or an E-HQ; 3 for an
  engineer battalion, or a company or E-HQ together with such an infantry
  battalion. The 3 are the unit's hex and two adjacent road hexes. Not in
  Enemy-controlled hexes.

- 24.6 **Railroads.** New track: NZRRC only, westward from the Mersa Matruh
  railhead towards Tobruk, no gaps. One unit takes 2 OpS per hex; two units in
  the same hex take 1. Repair: any engineer battalion or company, or a
  **Commonwealth** E-HQ, up to 3 hexes per segment each. The Benghazi-Barce line
  is never usable.

- 24.66 Destroying a rail hex: one full OpS in it without spending CP, by an
  engineer unit, an E-HQ, or an infantry unit of 3+ TOE.

- 24.7 **Air facilities.** Clear, rough, major city, desert or sand/gravel, not
  Enemy-controlled. Flying boat facilities: any coastal hex. Addition: at most
  one flying boat and one other facility per hex; strips can be upgraded to
  airfields and alighting areas to basins at full cost, unusable meanwhile. A
  destroyed strip, basin or alighting area is built from scratch; airfields
  regain one level at a time at the price of a strip.

- 24.8 **Repair facilities.** Temporary ones in major city or village hexes, at
  most two per player. Dismantling takes one segment, returns 120 Stores and 25
  Fuel, and is allowed in an Enemy-controlled hex. The facility is unusable
  while being dismantled. A damaged Major City facility needs the city level
  rebuilt first (24.4), then its own rebuild.

- 24.9 **Supply dumps.** Any 1 TOE: 3 CP and 20 Stores (Logistics Game). Dummy:
  3 CP. Supplies may lie in a hex without a dump, but trucks in convoy cannot
  load them, and quantity limits apply (54.1).

- 52.2 **Pipelines**, 55.2 **port blocking**: see the chart file and domains 09
  and 10.

### Calculation: can I build this, what does it cost, when is it done?

Inputs: project, hex (terrain, control, coastal, existing works), units present
with type, TOE, pinned state and current project, supplies in the hex, weather,
GT and OpS.

1. Find the row. Reject if terrain or enemy control forbids it.

2. Match one of `unit_options`. Exclude units pinned, already on a project, or
   restricted (NZRRC, 1 SARC, Scorpions). For minefields, blocking and pipelines
   an E-HQ must be Commonwealth.

3. Hexes this segment = the entry of `max_hexes_per_unit_option` for the matched
   option (roads, 24.53), otherwise `max_hexes_per_segment`. Duration = the
   entry of `construction_segments_per_unit_option` (new railroad, 24.62),
   otherwise `construction_segments`.

4. Cost = listed supplies x hexes or levels, plus 10 Water in hot weather. All
   must be in the unit's hex now.

5. In a storm hex nothing new can start.

6. Completion index = start OpS index + `construction_segments` + every OpS that
   did not count, where OpS index = 3 x (GT - 1) + OpS. Completion is at the
   start of that Construction Segment.

7. Warn that any CP spent by a worker costs the OpS.

Output: allowed or the reason not, supplies spent, supplies left, completion
GT/OpS, units tied up.

Examples: a minefield begun in GT 10 OpS 1 is ready at the Construction Segment
of GT 10 OpS 2. A fortification level begun in GT 10 OpS 1 is ready in GT 11 OpS
1.

### Errata and 1979 differences that change the math

| Item | Used (2021 rule) | 1979 chart |
| --- | --- | --- |
| Temporary repair facility | 250 Stores, 150 Fuel, 3 segments | 250 Stores, 50 Fuel, 1 |
| Repair facility rebuild | 50 Stores, 30 Fuel | 50 Stores, 10 Fuel |
| Supply dump | 20 Stores | 10 Stores |
| Dummy dump | 3 CP | 2 CP, and at most 50% of real dumps |
| New rail hex | 2 OpS with one unit | 1 |
| Minefield terrain | clear, sand/gravel, rough | clear, sand/gravel, salt marsh |
| Airfield terrain | includes rough | omits rough |
| New fortification | also bars mountain and desert | bars salt marsh, delta, major city |

## 25 Fortifications

- 25.12, 25.13 Major Cities are Level 2, Cairo and Alexandria Level 3. Built
  fortifications are Level 1 or 2. Villages have none.

- 25.14 Only air bombardment (41.37) and barrage (12.5) reduce them; bombing
  removes at most one level per OpS.

- 25.16 Level 0 has no effect in the Land Game except that it can be rebuilt;
  see the strafing table (40.8).

- 25.21 No effect on movement or breakdown.

- 25.22 Combat shifts: `data/03-combat/8.37-combat-shifts.json`.

- 25.23 Air bombardment and strafing of land units, trucks, flak and dumps use
  the barrage shifts. Air bombardment has **no** effect on them in a Level 3
  city until it is reduced to Level 2.

- 25.24 Units in a Level 3 city ignore all Pinned results.

- 25.15 City damage hurts repair rolls (22.34, domain 05).

## 26 Minefields

- 26.13, 23.22, 24.38 A real minefield, friendly or enemy, is removed when an
  engineering unit starts the OpS in the hex and stays all of it without
  spending CP on movement.

- 26.14, 26.23 A dummy costs the same to enter as a real one for every unit that
  enters in that Movement Segment, then it is removed.

- 26.15 The first enemy unit to enter flips the counter.

- 26.21, 26.22, 26.24 Entry costs, all on top of terrain:
  `data/02-movement-stacking-zoc/6.3-movement-cp-costs.json`. Unaided motorized
  units pay their whole CPA.

- 26.26 Anti-Armor and Close Assault shift one column for the defender if the
  attackers are in an enemy minefield, or the defender is in his own. Not for
  barrage.

**Calculation: mine losses (26.25).** For vehicles entering an enemy minefield
without an engineer battalion or Commonwealth E-HQ. Roll one die per combat unit
of battalion size or smaller, and one for all 2nd and 3rd line trucks together.
On 5-6 lose one tank or motorized infantry TOE, or one unattached Truck Point.
Expected loss = rolls / 3. Dummies cause no losses.

## 27 Desert raiders and commandos

### LRDG and DSA (27.1-27.5)

- 27.12, 27.13 Form in the Organization Phase from one Recce or Armored Car TOE
  of a unit at its maximum morale through training. No CP. Never converts back.
  DSA: German units only, one at a time.

- 27.14 CPA 50, no combat ratings, no SP, no ZOC. 27.37 A raider forced over 50
  CP is eliminated.

- 27.16 If eliminated it can be formed again 4 GTs later in the same OpS (index +
  12).

- 27.32-27.34 Movement is hidden and written down. It moves as a Recce-type
  vehicle, does not stop for ZOC, and is placed on the map when it raids or is
  spotted.

- 27.35 Each GT it must pass a friendly dump, oasis or bir and take 1 Ammo and 2
  Fuel, and may not travel without the fuel. If it has not drawn water by the
  end of the GT it is eliminated. 27.38 It uses no other fuel and never breaks
  down.

- 27.41-27.44 Spotting: one die when it enters an Enemy-controlled hex or an
  enemy combat unit enters its hex. A 6 spots and eliminates it. The moving
  enemy pays 1 CP to try, once per unit per OpS. 27.36 The raider may react
  after any spotting attempt.

- 27.59 Interception: a convoy passing within 4 movement CP can be stopped in
  the Convoy Phase. Raider and convoy each pay 5 CP, though the convoy need not
  exceed its CPA. The raider may then spend up to 5 more to leave.

**Calculation: raid.** Inputs: target, guards, raider CP used, raids already
made, convoy cargo.

1. Reject Major City targets; pipelines, airfields and planes with enemy combat
   units in the hex; landing strips; flying boats; repeats beyond the listed
   limit. SGSUs do not count as combat units.

2. CP after = used + cost to enter the hex + 5 (10 for airfield plus planes).
   Must not exceed 50.

3. Guarded dump: two dice must be **higher** than the guards' Raw Defensive
   Close Assault Strength, so guards of 12 or more always win.

4. Roll on the table. Success is 4 in 6 for a pipeline, otherwise 2 in 6.

5. Planes: at least 10%, so round up. Dump: 10% of each supply.

6. Convoy with some Replacement Points: add 1, so success needs a natural 1, and
   5 or 6 eliminates the raider. With only Replacement Points: raider
   eliminated, no roll.

7. 27.56 If a surviving raider finds a dummy dump it must be revealed. Nothing
   is destroyed; losses to guards stand.

### Raid on Rommel (27.6)

LRDG enters his hex, pays 10 CP, rolls two dice (summed). With no CP left
afterwards the LRDG is also eliminated. At most four raids in a Campaign Game,
one in shorter scenarios. Chances out of 36: Rommel wounded 1, captured 1, LRDG
eliminated 8 (if a combat or HQ unit is there), no effect 26. Not used in the
63.0 scenarios (63.5).

### Layforce, "A" Battalion (27.7)

Ordinary infantry, plus: after a full GT in Alexandria it may be landed on any
coastal hex. Cost = `5 x hexes sailed / 50` (see ambiguity 10) plus landing
terrain. No supplies needed for three OpS including the landing. No trucks on a
raid. It may re-embark, or retreat into its ship if the ship stayed; that
satisfies every required retreat, and the ship returns to Alexandria at once.

### SAS Brigade (27.8)

- CPA 15. Raids Axis air facilities only when no Axis combat unit is left in the
  hex; it may first fight them normally.

- Transport: any one ship, 5 CP per 50 ship movement points or fraction; or
  airdrop, 5 CP. Then supplied for three OpS. By land: normal supply.

- Raid: 3 CP, any Movement/Combat Segment, once per month **and** at least six
  OpS between raids. Apply the percentage to each type and make of plane. TOE
  does not matter.

- Going home: stacked with an LRDG its CPA becomes 30 and it moves hidden while
  escorted.

## 28 Prisoners

- 28.11 One surrendered infantry TOE = one Prisoner Point. Guns and tanks become
  captured equipment, usable once repaired (28.3).

- 28.12 Free move of up to 3 hexes on capture, not into enemy-controlled or
  occupied hexes or impassable terrain.

- 28.13 CPA 8, movement only, never exceeded, in the captor's Convoy Phase. They
  stand still if guards retreat or react.

- 28.14 At most 40 points per hex. More than 5 standing: a camp marker may be
  placed.

- 28.16 Removed on reaching the departure point: Axis captor, the Sirte box on
  Map A; Commonwealth captor, Alexandria or Cairo.

- 28.17 Guards: one Guard Point per camp; one per 5 Prisoner Points when moving
  (corrected from 1).

- 28.18 Trucks may carry them.

- 28.22 A Guard Point is made from 1 infantry-type TOE, ratings 0/1, CPA 10, and
  may return to its unit.

**Calculation: prisoner upkeep, per hex per OpS.** Stores = points / 5, taken
before all other Stores and from the nearest dump at any distance (51.12).
Guards needed = 1 if standing in a camp, else ceil(points / 5). Prisoners beyond
the guards' capacity escape.

**Calculation: escapees (28.23-28.25).** Within 8 CP of a friendly unit,
ignoring enemy units and ZOCs: removed, and back one month (4 GTs, 12 OpS) later
as Replacement Points needing training; they cannot be assigned or attached
before that. Farther away: they move in the Convoy Phase; each OpS without water
costs ceil(10%). They stop on reaching a friendly unit or friendly major city.
They cannot be attacked; an enemy unit entering a hex with only escapees
recaptures them.

## 29 Weather

**Calculation: weather, each OpS.**

1. Season from the GT, using `29.6-weather-table.json`: GT 1-12 Fall, 13-24
   Winter, 25-36 Spring, 37-48 Summer, then repeating.

2. The initiative player rolls two dice read as tens and units. Find the range.

3. Normal or hot covers all maps. Sandstorm or rainstorm: one die on 29.7; other
   sections are normal.

4. Remove delta and sea hexes from a sandstorm. Weather never affects Malta,
   Italy, Sicily, Crete or the Tripoli/Tunisia boxes. Map E weather does affect
   the Commonwealth off-map airfields.

5. Apply `29-weather-effects.json`. In hot weather at once cut fuel and water in
   dumps and trucks by 5% (29.34).

**Erratum that changes the math (29.61).** The GT columns printed on the 1979
table are swapped (Spring with Fall, Summer with Winter). The dice ranges are
right: 29.1 gives 53 in summer as hot, which matches. The data file derives GTs
from the season dates.

## 30 Commonwealth fleet

- 30.12, 30.13 Gun Rating = Actual Barrage Points and also hit points. AA falls
  in proportion.

- 30.14 No SP and no effect on movement.

- 30.15 Placed at the start of the OpS (Fleet Assignment) in any coastal or sea
  hex within 100 sea hexes of Alexandria, not west of hexrow xx29 on Map B.

- 30.16 No supplies. Two OpS in port for each OpS out; never more than three
  consecutive OpS at sea.

- 30.18 Valletta: at most 5 ships. Moves only to and from Alexandria, 1 OpS, not
  counted as at sea. It counts as a port for recovery.

- 30.2 Bombardment: once per ship per OpS, in any one Barrage Step, no
  ammunition. The ship's own coastal hex, or for battleships and heavy cruisers
  an adjacent hex at half strength. Afterwards two OpS in Alexandria.
  Anti-aircraft fire does not trigger this.

- 30.31-30.33 Damage comes from aircraft on a ship-bombing mission in the hex
  (table 41.5, fleet row; torpedoes 41.7; never at night), guns, or the Chariot
  Raid.

- 30.36 Below 50% of face value a ship in port may not leave until repaired
  above 50%. At 0 it sinks. Addition: a commando unit aboard is lost with it.

- 30.37 Repair: 6 consecutive OpS in Alexandria per Gun point; moving loses the
  progress. No cost.

- 30.38 Ships may always fire anti-aircraft, even under repair.

- 30.17, 30.39 San Giorgio (Axis): immobile artillery at Tobruk, may fire into
  adjacent hexes, and at ships there through sea hexsides. Counter: CL 2/6.
  Against ships its Gun Rating is used as Bombardment Points as in 30.35.

**Calculation: ship state.** `gun = face gun - damage`; `aa = face aa x gun /
face gun` (Ajax example: rating 4 and AA 8, two hits, gives 2 and AA 4).
`may_leave_port = gun >= face / 2`. `sunk = gun <= 0`.

**Calculation: port rest.** Track consecutive OpS at sea (maximum 3) and OpS
owed in port (+2 for each at sea). A ship may leave when nothing is owed.

**Calculation: guns firing at ships (30.35).** Units with Vulnerability 6 or
more, and emplaced guns (CPA 0), in the ship's hex. Points = floor(Raw Barrage /
2), but emplaced guns count in full. Use as Bomb Points on table 41.5. They may
not fire at land units that OpS.

**Chariot Raid (30.4).** Axis, once per Campaign Game, from July 1941 (GT 39).
Plan it in OpS index n; it happens at n + 7, in the Air Mission Completion
Segment. One die on 30.46, then distribute the damage among ships in Alexandria.
Scenario 62.0 also allows it, from December (62.37). Not used in 63.0.

**Calculation: naval transport of troops (30.5), Commonwealth only.** Truck
Convoy Phase, one transfer per port per OpS.

1. The unit starts the OpS in the departure port and has spent no CP. Having
   been barraged or bombed is allowed (clarification).

2. Both ports are Friendly-controlled, not incapacitated by bombing, and at 2/3
   capacity or better.

3. SP moved must not exceed the lower of departure outgoing and arrival incoming
   capacity (`data/10-trucks-supply-ports-convoys/55.3-port-capacity.json`).

4. The unit pays its full CPA on landing.

5. Correction to 30.57: maximum supply tonnage at the **arrival** port drops 10%
   per SP landed. Example: 1 SP into Tobruk, 1700 to 1530. SP shipped out cost
   nothing.

6. If a port with incoming capacity above 1 SP takes in at least 50% of its
   supply maximum, cut its SP capacity by at least 1/3. No effect on 1 SP ports.

## 31 Rommel

- Arrives GT 20 OpS 2. CPA 60, moves as a 4-wheel-drive medium truck with no
  combat ratings.

- May react and retreat before assault from anything but an LRDG, and may
  retreat through enemy ZOC freely.

- Combat in his hex: the stack's morale is +1, applied after other modifiers, so
  an additional +4 modifier is possible (17.28).

- Units that start and stay with him the whole OpS have +5 CPA.

- Start of each GT while present: two dice. On 12 he is in Germany, the Axis
  Initiative Rating is 3 for that GT, and he returns next GT unless another 12
  is rolled.

- After raid result "AI temp 3": Axis rating 3 for the next two GTs.

## State to track

- Per project: type, hex, units, start OpS, OpS credited, supplies spent, hexes
  chosen.

- Per hex: fortification level now and original; minefield (owner, real or
  dummy, revealed); road and rail state; railhead; air facility type and level;
  repair facility and damage; pipeline; mines and blocking levels.

- Count of temporary repair facilities per player.

- Per raider: hidden hex, CP, last weekly supply and water, elimination date,
  raids this OpS and GT. Layforce and SAS: free-supply OpS left, last SAS raid.
  Number of raids on Rommel.

- Per hex: Prisoner Points by nationality, Guard Points and their parent unit,
  camp marker; escapees and their return date.

- Weather this OpS by map section.

- Per ship: gun damage, location, OpS at sea, OpS owed, fired this OpS, repair
  progress. Chariot Raid planned and used.

- Rommel: hex, in Germany, temporary penalty expiry, removed; units with him
  since the start of the OpS.

## Dependencies

8.37 terrain; 12.5 barrage of facilities; 15 and 17 combat and morale; 20.3
replacement; 21.37 breakdown; 22 repair; 35-42 air facilities, bombing,
airdrops; 41.5 bombardment table; 49.3 evaporation; 51-52 Stores and water;
54-55 dumps and ports; 59-64 starting works and fleets per scenario.

## Ambiguities

1. **Enemy minefield with engineers.** 23.21: total 3 on foot, 6 motorized.
   26.24: 4 extra for all. Chart 6.3: 2 or 4 extra. Domain 02 uses 6.3; make it
   a setting.

2. 23.21 and 23.22 count any engineer unit or E-HQ. 26.24 and 26.25 count only
   engineer battalions and Commonwealth E-HQs. Whether an engineer company or an
   Italian E-HQ protects against mine losses is open. Suggested: no.

3. 24.72 addition: "Commonwealth SGSU's and HQs" may build airfields. Read here
   as Commonwealth HQs only. HQs are not listed for strips or alighting areas,
   which is odd.

4. 24.31 and the chart limit minefield laying by HQs to the Commonwealth, though
   the general text of 24.31 also says "any Engineering unit".

5. 24.12 says an OpS with CP spent does not count; the 24.0 general rule only
   says work is halted. Read as paused, except for fortifications, where 24.42
   may require an unbroken run.

6. 24.22 in a storm, whether a one-segment project may be started. Suggested:
   no.

7. 24.21 hot weather water: charged for each hot OpS, or once. Suggested: each
   OpS.

8. 24.63, 24.53: whether two units in one hex can rebuild six hexes. The text
   ("each Engineer Unit") suggests yes, limited by adjacency.

9. 27.55a: a natural 6 against an unguarded dump. Rule and chart both spare the
   raider; 27.54 (planes) does not.

10. 27.73 lacks "or fraction", unlike the SAS rule 27.83. Suggested: round up.

11. Rounding is not stated for: 5% hot weather loss, 28.15 Stores for uneven
    numbers, SAS percentage, ship AA, 10% of a dump, the "at least 1/3" SP cut
    in 30.57. Suggested: SAS as for raiders, up; ship AA down; others as domains
    09 and 10.

12. **29.1 against 29.61.** The season dates differ by a week (Spring from March
    week 3 or week 4). The data follows 29.1, which matches the 12-GT blocks of
    the table.

13. **Ajax** is a 4-point heavy cruiser in 30.23 and 30.34 but CL 3/6 on its
    counter and in 30.6. The counter is used, so Ajax cannot fire into adjacent
    hexes.

14. 30.21 says "adjacent", 30.22 says "2 hexes distant". Read as the same thing:
    the adjacent hex, halved.

15. 30.16 and 30.25: whether bombardment adds two OpS to the port time or is the
    same two. Suggested: the same, but in Alexandria.

16. 30.36: exactly 50% may leave, but a damaged ship is held until "better than
    50%". A 1-gun destroyer sinks on any hit.

17. 30.55 swaps "embarkation" and "debarkation". Read by sense.

18. 60.45 lists a different fleet from 30.6. Its opening sentence (1 battleship,
    3 cruisers, 7 destroyers) matches 30.6; its unit list does not. 30.6 is
    used.

19. 31.0: the two dice are taken as summed (1 in 36).

20. 27.91 chart notes limit a pipeline raid per raider; 27.52 limits it per OpS
    without saying per raider or per hex.

21. San Giorgio: whether its rating of 2 is halved, as raw artillery is in
    30.35, or kept as an emplaced gun. Suggested: not halved.

22. 27.16's example still uses GT 59 for an elimination in GT 55, which agrees
    with "four Game-Turns later".

23. 23.13 names the 1st South African Road Construction unit without a size, so
    24.53 does not settle whether it builds one or three hexes per segment. The
    4.43a schedule calls it a battalion ("1 SA Road Construction Bn"), which
    suggests three.

## Unreadable or missing

- No table cell in this domain was unreadable.

- Water quantity a raider draws (27.35) is not stated.
