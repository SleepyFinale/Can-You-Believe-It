# 10. Trucks, supply coordination, ports, Axis convoys, Commonwealth supply (53-57)

Sources: "A&L" is the Air & Logistics rulebook, "Land" the Land rulebook,
"Scenarios" the Scenarios book (all July 2021, integrated errata). "Scan" is the
1979 scan, cited by 0-based page index. Rulebook text wins over the scan. Tables
are in `data/10-trucks-supply-ports-convoys/` and are named here, not repeated.

Terms: CP = Capability Point, CPA = Capability Point Allowance, TP = Truck Point
(10 trucks), SP = Stacking Point, GT = Game-Turn, OpStage = Operations Stage,
level = port Efficiency Level.

"Default" marks a choice this spec proposes where the rules are silent or
conflict. Each default should be a visible, changeable setting. All are
collected under Ambiguities.

## 53.0 Trucks

### Truck rules

- **53.0** Trucks carry supplies or men. They use fuel and water when they move,
  and they break down.

- **53.11-53.14** Three lines: see `53.1-truck-lines.json`. Second and Third
  Line are the same in every rule. The three-tier network (port, forward dump,
  unit) is advice.

- **53.11, 8.97** Trucks attach and detach in the Organization Phase only.
  Exception: when a parent unit detaches a sub-unit during Movement and Combat,
  some of its trucks may go with it.

- **53.12** Convoy trucks may carry anything not forbidden, including men and
  Replacement Points. Trucks may also run empty (8.95).

- **53.21, 8.18** Unattached trucks move only in the Truck Convoy Movement
  Phase.

- **53.22** Convoy trucks have an extended CPA: light 40, medium and heavy 30.
  They may never choose to exceed it. First Line trucks use their basic CPA
  (light 25, medium and heavy 20; 15 when towing guns, chart 54.2) and may
  exceed it as their unit does.

- **53.23** A unit at Cohesion -5 or worse may not voluntarily detach First Line
  trucks. Convoy trucks that attach take the unit's Cohesion Level.

- **53.24** Loading and unloading cost 2 CP each (6.3), or 0 in the Supply
  Distribution Segment of the Organization Phase. One truck unit must unload
  before another may load the same supplies, even within one parent unit or
  convoy. A truck may not unload if that would take it past its extended CPA.
  Ammunition and fuel aboard trucks in the hex may be used in Movement and
  Combat with no unloading cost.

  - Convoy trucks are the exception: fuel on them must be off-loaded before a unit uses it (49.16), and so must stores (51.15).

- **53.25** No leapfrogging. Cargo is treated as having spent the CP of every
  truck that carried it this OpStage, and may never exceed the CPA of the
  *first* truck that carried it.

- **53.31** A prohibited vehicle in a salt marsh hex off road or track is
  abandoned. If an enemy combat unit is within 3 traversable hexes and no
  friendly combat unit is within those hexes at the end of the Movement Stage,
  carried infantry surrenders and guns are captured. With no enemy near, the
  infantry is on foot from the next Movement Stage and the guns are abandoned.

- **53.32** Recovery: a unit with engineering capability in an adjacent
  non-marsh hex spends 10 CP, and so does the abandoned vehicle (which has its
  full CPA). Not allowed if either is adjacent to an enemy combat unit. The
  vehicle then attaches to the recovering unit.

- **24.9** Convoy trucks may not load supplies from a hex that has no
  constructed dump.

- **8.98** Trucks starting and ending in the same hexes by the same path move as
  one group. Groups may split during the phase.

- **8.88** Trucks may not move in an OpStage in which they load or unload in an
  off-map box. Off-map travel times:
  `data/02-movement-stacking-zoc/8.89-off-map-land-movement.json`.

- **21.43, 21.45** Cargo stays with a broken-down truck unless empty trucks in
  the hex can take it, at 2 CP.

### Calculation: trucks needed for a load

- Inputs: points of each supply, TP available by type.

- Procedure: per supply, `TP = ceil(points / capacity)` from
  `54.2-truck-characteristics.json`. For a mix, fill from the types chosen until
  the load is covered. Infantry: light carries 1/2 TOE point, so two light TP
  per point.

- Default: one TP carries one supply type at a time.

- Output: TP by type, spare capacity, tonnage (54.5).

- Check: 1000 fuel on medium trucks = ceil(1000 / 120) = 9 TP.

### Calculation: convoy trip

- Inputs: truck type, path CP cost (terrain chart 8.37), when loading and
  unloading happen, weather, TP.

- `CP used = path CP + 2 if loading in the phase + 2 if unloading in the phase`.
  It must be at most 40 (light) or 30 (medium, heavy).

- Mixed groups move at the lowest CPA present (6.15).

- `fuel = TP x ceil(path CP / 5)`. Load and unload CP burn no fuel (49.13).

- `water = 1 per TP` if any CPA is used that OpStage, doubled in hot weather
  (52.42, 29.35).

- Breakdown: accumulate Breakdown Points by hex; see the breakdown section.
  Light trucks add 1 per hex and hexside when not on a road (chart 54.2).

- Net delivery = cargo minus fuel if the trucks burn their own load (49.18).

- Best cycle: load free in Organization, move, then unload free in the next
  Organization Phase. That leaves the whole CPA for movement but delays use by
  one OpStage.

### Calculation: cargo hand-off (53.25)

- Track `cargo_cp` and `cargo_cap` for each load moved this OpStage. `cargo_cap`
  is the CPA of the first truck.

- After truck A unloads, `cargo_cp` = all CP A has spent, including its 2 CP to
  unload.

- Truck B may take it only if `cargo_cp + 2 + B's move + any unloading <=
  cargo_cap`, and B's own total stays within B's CPA.

- Both counters reset at the end of the OpStage.

## 54.1 Supply dumps

### Supply dump rules

- **54.11** Any hex may hold a dump. All Major Cities are natural dumps. So are
  the four off-map boxes (8.88), all convoy arrival ports (56.28), airfields for
  their own planes (36.17) and oases for water and stores (52.3).

- **24.9** Building a real dump: any 1 TOE Strength Point spends 3 CP and 20
  stores. A dummy costs 3 CP. (The 1979 chart says 10 stores, and 2 CP for a
  dummy; the rulebook text wins.)

- **24.17 chart** Dummies in play may not exceed 50% of real dumps in play. The
  rulebook text does not repeat this.

- **54.12** A dummy is revealed and removed when an enemy unit enters the hex or
  bombs or strafes it.

- **54.13** Capacity per location: `54.13-supply-dump-capacity.json`.

- **54.15** Any player may use any dump. Counters carry ID numbers. Captured
  supply fractions:
  `data/09-logistics-fuel-ammo-stores-water/capture-fractions.json`.

- **36.17** Land units may use airfield supplies only in an emergency, which the
  player defines.

### Calculation: blowing a dump (54.14, 54.17)

- Inputs: unit basic CPA, CP already spent, SP, whether it is a full division,
  hex type, total points in the dump, just captured or not, enemy distance,
  extra thirds (0-2).

- Eligibility: non-gun unit; one Phasing unit per hex, per dump, per
  Player-Turn. Any segment.

- Cost: `ceil(CPA / 3)`. Each extra third must be announced before rolling.
  Total cost may not exceed basic CPA, nor take the unit past its CPA.

  - Default total for k thirds: `ceil(k x CPA / 3)`. CPA 10 costs 4, 7 or 10; CPA 25 costs 9, 17 or 25.

- Roll one die, add `54.17-demolition-modifiers.json`, read
  `54.17-supply-dump-demolition.json`.

- *(correction)* -1 is 0% and 7 is 100%. The scan prints 33% for both.

- Destroy that percentage of *each* supply type. Default rounding: up, as 41.35
  does for bombed dumps.

- Useful output: chance of each result and the expected loss, for 0, 1 and 2
  extra thirds.

- Retreat before combat: a unit in the dump's hex may try once at exactly
  one-third CPA (no extras) and must leave the hex whatever the result.

- Example: a 1 SP unit just captured a 400-point village dump and adds one
  third: +1 -1 +1 +1 = +2. Rolls of 1 to 6 give 33, 50, 75, 100, 100, 100%.

## 54.3-54.4 Railroad

### Railroad rules

- **54.31, 8.72** One use per direction per OpStage, for supplies *or*
  personnel. Personnel may go one way and supplies the other.

- **54.32, 8.75** 1500 tons, or 2 SP, per direction.

- **54.33** One supply type at a time: fuel, ammunition or stores. Water needs
  no transport, because working rail hexes are pipelines.

- **54.34** One OpStage per calendar month the railroad may not be used at all.
  The player declares which.

- **54.35** Supplies go from any one hex to any one other. They are unloaded on
  arrival and may not move again that OpStage.

- **8.76-8.78** Destroyed or unbuilt hexes cannot be used. The Commonwealth may
  not use hexes west of a rail hex occupied by an Axis combat unit.

- **54.41-54.45** Axis use: at least 5 contiguous rail hexes controlled (last
  player to pass a land combat unit through). No new track, but repairs at the
  Commonwealth rate. Never the Barce line.

- **54.43** Each rolling stock set costs 250 stores + 100 fuel, shipped from
  Europe and brought to a controlled, working rail hex. Each set hauls 300 tons
  in one direction per OpStage.

- **54.44** One SP needs 900 tons of capacity.

- **54.45** The supplies are spent. If fewer than 5 contiguous hexes remain, all
  rolling stock is destroyed. Neither side may use the other's.

- **54.46** All Commonwealth rail rules apply to the Axis. Default: this
  includes the 1500-ton and 2-SP caps and the monthly closure.

### Calculation: rail load

- `capacity tons = 1500` (Commonwealth) or `min(1500, 300 x sets)` (Axis
  default).

- `points = floor(tons x points per ton)`. 1500 tons = 375 ammunition, 12,000
  fuel or 1500 stores.

- Axis sets for n SP: `3 x n` (750 stores and 300 fuel per SP).

- One set weighs 250 + 12.5 = 262.5 convoy tons.

- Trucks, Replacement Points and SGSUs by rail use
  `54.5-equivalent-stacking-points.json`.

## 54.5 Equivalent weights

- `tons = points x tons per point`, from `54.5-equivalent-weights.json`:
  ammunition 4, fuel 1/8, stores 1, water 1/6.

- Replacement Points by Axis convoy use the tonnages in the Axis Replacement
  Pool (20.66). Infantry is 30 tons. The older 350-ton example in 20.62 is
  corrected to 300.

- Interport: an unattached TP weighs 50 tons. So does an attached TP beyond the
  parent unit's total TOE Strength Points.

- By air: 2 tons per infantry-class Replacement Point; trucks prohibited.

## 55.0 Ports

### Port rules

- **55.11** *(deletion and correction)* The old major/minor port distinction is
  gone. Use only `55.3-port-capacity.json`.

- **55.14** Capacity scales with level: `ceil(listed tonnage x current level /
  maximum level)`. Reductions round up to the next ton. Benghazi at 1 of 3
  handles 834 tons.

- **55.3 chart** Max tonnage is supplies in plus out in one OpStage. SP in and
  SP out are separate limits. Reinforcements are never affected by capacity or
  level. Replacement Points arriving by Axis convoy use the SP limit, not the
  tonnage limit.

- **55.15** Scheduled reinforcements do not use capacity. Planned troop arrivals
  do.

  - Exception: Axis reinforcements diverted to Benghazi (20.15) do use its capacity. That needs level 3 or better and no Commonwealth land combat unit from Mersa Matruh westward.

- **55.17** Bizerta is closed until GT 35 (June I 1941). From then the Axis
  rolls two dice each GT; a 12 opens it from that turn on.

- **55.18** Each OpStage in which a port loses no level to bombs, it regains
  one, up to its maximum. Blocking and mines do not recover this way.

- **55.21-55.26** Blocking and unblocking: `55.2-harbor-blocking.json`. At most
  one level per OpStage each way. Bizerta, Tripoli, Alexandria, Aboukir and
  Rosetta may not be blocked.

- **55.25, 30.17** The San Giorgio cuts Tobruk by three levels until engineers
  remove it.

- **55.27** Each air-laid mine (41.39) cuts one level. An engineer unit in the
  hex rolls one die per mine in the Construction Segment; 1-3 removes it. It may
  not move, voluntarily spend CP or do other work that Stage.

- **55.28** Commonwealth ships in an Axis port hex do not affect convoy
  arrivals.

- **30.52** The Commonwealth may make one personnel transfer per port per
  OpStage.

- **30.58** A port below 2/3 (67%) of capacity may not receive or send
  personnel.

- **30.57** *(important correction)* Each SP shipped *in* cuts that Stage's
  maximum tonnage by 10%; SP shipped out do not. A port with an SP-in limit
  above 1 that brings in at least 50% of its maximum tonnage loses at least 1/3
  of its SP level. Ports with an SP-in limit of 1 are not affected by supplies.

### Calculation: port capacity this OpStage

- Inputs: port, bomb damage, block levels, mines, San Giorgio levels, SP in and
  out, tons in and out.

- `level = max(0, maximum - bomb damage - blocks - mines - San Giorgio)`. Keep
  these separate because they recover differently.

- `base = ceil(listed tonnage x level / maximum)`.

- `tonnage cap = ceil(base x max(0, 1 - 0.10 x SP in))`. Tobruk at full level
  with 1 SP in: 1530 tons. Default: count whole SP only.

- SP caps: `ceil(listed SP x level / maximum)` in and out (default rounding).
  Set both to 0 if `level / maximum < 2/3`.

- If the SP-in limit is above 1 and tons in are at least 50% of the cap, SP-in
  cap falls by `ceil(SP / 3)` (default). Tripoli goes from 10 to 6.

- Personnel transfers between two ports take the smaller of the two limits
  (30.54). Default: the same for supplies.

- Level 0 closes the port. Edge case: 10 SP into Tripoli leaves no supply
  tonnage.

- Bardia and Sollum may take in one unit of zero SP. "na" means none.

- Recovery at the end of the OpStage: if no level was lost to bombs, bomb damage
  falls by 1.

## 56.0 Axis naval convoys

### Axis naval convoy rules

- **56.12** A convoy is all tonnage in one lane in one GT. One to six convoys
  per GT.

- **56.11, 56.18** Lanes, ports and air distances: `56.18-shipping-lanes.json`.
  No other routes.

- **56.14** Lanes 4 and 5 (from Greece) open in GT 32 (May II 1941). Lane 1 also
  needs Bizerta open. In scenario group 60 the pre-game September 1940 convoys
  may use only lanes 2, 3 and 6 (60.37).

- **56.15** Lanes are fixed once planned. A convoy bound for a port the
  Commonwealth has captured is cancelled and never sails.

- **56.16** Convoy flak = lane tonnage / 1000. Unattacked lanes deliver
  everything.

- **56.17** No tonnage limit per lane beyond the GT total.

- **56.22** Europe has unlimited fuel, ammunition and stores.

- **56.24** Replacement Points from the Axis pool use tonnage. Scheduled
  reinforcements and replacements do not.

- **56.25** *(clarification)* The player may assign arriving tonnage to any
  OpStage of the GT.

- **56.27** Port capacities still apply.

- **55.3** *(clarification)* On level G turns, tonnage above what the ports can
  handle may come in at Tripoli.

- **56.28** Supplies and men unload on arrival and may be used at once. *(Land
  8.86 correction)* Arrivals in Tripoli or Tunis may also move in that OpStage.

- **56.29** *(addition, optional)* The player may choose the letter each month
  from a fixed budget: `56.29-optional-level-budget.json`. No letter above B
  twice running. Suggested: all Bs until 1941.

- **20.63** Replacement Points must be scheduled two GT ahead; convoys are
  planned one GT ahead. Replacements have priority over supplies (20.64).

### Calculation: convoy plan

1. In the Naval Convoy Schedule Phase of GT n, take the level for the month of
   GT n+1 from `56.4-axis-convoy-level.json`.

2. Roll one die. Tonnage = fixed + variable x die, rounded up to 1,000:
   `56.5-axis-convoy-capacity.json`. November 1941 (E) with a 4 gives 21,000.

3. Subtract Replacement Points already scheduled for GT n+1 at 20.66 tonnage.

4. Spend the rest on fuel, ammunition and stores by weight. 10,000 tons = 80,000
   fuel or 2,500 ammunition.

5. Assign cargo to lanes and arrival OpStages. Warn when an OpStage's port
   tonnage or SP limit is exceeded, or a lane is closed.

6. In GT n+1, resolve reconnaissance and bombing before the OpStages.

7. Surviving cargo appears in the Naval Convoy Arrival Phase of its OpStage.

### Calculation: bombing losses (41.66-41.67)

- Percent lost comes from the Air Bombardment table, in tens of percent. Apply
  it to *each* cargo type and round the loss up.

- Separate cargo types: fuel, ammunition, stores, all trucks together, Italian
  tanks, German tanks, Italian guns, German guns. Default: other Replacement
  Points are one type for each class and nationality.

- Example: 20% on 12 truck points loses 3.

- Bombing never affects scheduled reinforcements (41.68).

### 56.3 Axis coastal shipping

- Four ships: `56.3-axis-coastal-ships.json` (A, B, C 1000 tons; D 2000 tons).
  All start empty (59.54); starting places are in the file's notes.

- CPA 50, 1 CP per sea hex, 5 CP to load, 5 CP per unloading. No fuel.
  *(addition)* Off-map: four Tripoli-Tunis boxes per OpStage.

- They move only in the Truck Convoy Phase. One cargo type per ship at a time.
  No personnel, tanks or guns.

- They may stop at several ports. They may not enter an enemy-occupied port or
  one at level 0. They cannot be attacked.

- `CP = 5 x loadings + 5 x unloadings + sea hexes <= 50`. One load and one
  unload leaves 40 hexes.

- Tonnage counts against each port's limit, both out and in.

- Commonwealth coastal shipping has no counters; only port capacities limit it.

## 57.0 Commonwealth supply

- Unlimited fuel, ammunition, water and stores in Cairo at all times
  (`57-commonwealth-supply-sources.json`). Scenarios 60.44, 61.36 and 63.35 add
  Alexandria.

- Warships need no supplies.

- The planning problem is transport only: rail, trucks and coastal shipping. Do
  not track stock at Cairo; treat it as an endless source.

## Errata that change the math

| Case | Change |
| --- | --- |
| 54.17 | Demolition result -1 is 0%, 7 is 100% (scan: 33% and 33%) |
| 55.11 | Major/minor port rule deleted; the chart governs |
| 30.57 | 10% tonnage loss per SP in, replacing the old percentage listed by port |
| 30.59 | No such chart; use 55.3 |
| 55.3 | Level G overflow may use Tripoli |
| 56.25 | Arrival OpStage is the Axis player's choice |
| 56.29 | Optional convoy level budget |
| 56.31 | Off-map coastal movement: four boxes per OpStage |
| 20.62 | 10 infantry points = 300 tons |
| 20.63 | Replacements scheduled at least two GT ahead, for any OpStage |
| 8.86 | Off-map arrivals may move at once |

## State to track

- Truck groups: ID, line, location or parent unit, light/medium/heavy TP, cargo
  by type, CP spent, Breakdown Points, Cohesion (First Line), loaded or unloaded
  off-map this OpStage.

- Cargo moved this OpStage: `cargo_cp`, `cargo_cap`.

- Dumps: ID, hex, real, dummy or non-dump, four supply totals, owner, just
  captured, demolition attempts this Player-Turn.

- Ports: owner, bomb damage, block levels, mines, San Giorgio, tons and SP moved
  this OpStage, bombed this OpStage.

- Bizerta: open or not. Lanes: open or not.

- Convoys: lane, sailing GT, arrival OpStage, cargo, level and die roll, result.
  Printed form: `naval-convoy-log-sheet.json`.

- Axis pool replacements scheduled by GT. Optional 56.29 letter budget and last
  letter used.

- Coastal ships: location, cargo type and amount, CP spent.

- Railroad: railhead, destroyed hexes, control by hex, use per direction this
  OpStage, closure OpStage this month, Axis rolling stock sets.

## Dependencies

- 6.3 costs and sequence: `data/01-core-sequence-capability/`. Terrain, road
  distances (chart 56.26) and off-map times: `data/02-movement-stacking-zoc/`.

- Fuel, water, evaporation, capture: `09-logistics-fuel-ammo-stores-water.md`.
  Evaporation applies to dumps and trucks, not convoys at sea.

- Breakdown (21), construction and track repair (24), reinforcements and the
  Axis pool with its tonnages (20.6).

- Air rules: convoy reconnaissance (42.5), convoy bombing (41.6), bombing truck
  convoys, dumps and ports (41.32, 41.35, 41.39), harbor mining table (41.52).

- Starting trucks, dumps and port levels: scenarios. Ports that start below full
  level are in `55-port-starting-efficiency.json`.

## Ambiguities and defaults

1. **Tobruk's starting level.** Its maximum is 5 (55.12, 55.3) and San Giorgio
   removes 3 (55.25), which gives 2. Scenarios 60.7 and 61.6 say 7, and 63.74
   lists Tobruk at 5 as an *exception* to full level, which suggests the
   scenarios assumed a maximum of 10. Default: 2 of 5 (680 tons). Alternative: 7
   of 10 (1190 tons).

2. **Port limit period.** 55.16 says capacity covers all shipments in a GT. The
   chart and the Benghazi example are per OpStage. Default: per OpStage.

3. **Tonnage and SP interaction.** The chart says they do not affect each other;
   the corrected 30.57 says they do. Default: 30.57.

4. **Order and rounding in 30.57.** Default: apply 10% per whole SP to the
   already reduced capacity. "At least 1/3" is taken as 1/3 rounded up.

5. **Pool replacements and 30.57.** The rule speaks of troops. Default: infantry
   Replacement Points count at 1/5 SP each; trucks, tanks and guns use the SP
   limit but do not cut tonnage.

6. **Rounding of reduced SP limits.** Only tons are said to round up. Default:
   SP round up too.

7. **Convoy trucks forced past their CPA.** 53.22 says they break down at once;
   8.98 says they are captured. Default: 53.22.

8. **Convoy trucks off-map.** Chart 8.89 is by CPA and forbids exceeding basic
   CPA. Default: use the extended CPA, so all convoy trucks use the "25 or more"
   column.

9. **Clearing mines.** 55.27 needs a die roll and no supplies. Chart 24.18
   charges the unblocking supplies and is automatic. Default: 55.27.

10. **When coastal ships move.** The sequence of play lists tactical shipping in
    the Organization Phase; 56.32 says Truck Convoy Phase only. Default: 56.32
    for Axis ships, the Organization Phase for Commonwealth shipping.

11. **Coastal ship CPA.** 56.31 calls 50 CP "for movement only", yet loading
    costs 5 CP. Default: loading counts against the 50.

12. **Demolition.** No rounding is given for thirds beyond the first or for
    destroyed points. "Total points" is taken as all four supplies added
    together.

13. **Off-map boxes as dumps.** The 54.13 chart note forbids it; the same chart
    and 8.88 allow it. Default: allowed in the four large boxes, not in the In
    Transit boxes.

14. **Axis rail caps.** See 54.46 above. "Any one direction" may also mean the
    Axis gets one direction only per OpStage; default: one direction.

15. **Cancelled convoys.** 56.15 does not say what happens to Replacement Points
    aboard. Default: they return to the pool.

16. **GT 111 (January 1943).** The level chart has no entry. Leave the level to
    the player.

17. **Flak fraction (56.16).** No rounding given for tonnage / 1000. Default:
    round down.

18. **Alexandria as an unlimited source.** 57.0 names only Cairo, but the
    set-ups of groups 60, 61 and 63 (60.44, 61.36, 63.35) name both, and 61.36
    adds "as per the rules". Only group 62 is silent. Default: on everywhere.

19. **Chart 54.5, last row.** Printed "Unit of Stacking Points = 1/2",
    apparently with a number missing. Probably means a unit of zero SP.

20. **First convoys.** 60.37 has the Italian player plan convoys for the rest of
    September 1940 (GT 1-2) before play, using lanes 2, 3 and 6 only. 61.44
    gives the Axis no convoy on that scenario's first turn; convoys for its
    second and third turns are planned in advance. 62.47 has the Axis plan
    replacements for all November OpStages before play. 63.47 limits
    replacements in the Long Retreat and sends them to Tripoli. See domain 11.
