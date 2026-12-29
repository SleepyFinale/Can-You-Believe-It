# 02 Land movement, stacking and Zones of Control (Sections 8-10)

Sources: "Land" is the 2021 rulebook with errata (pages p014-p019 unless noted).
"Scan" is the 1979 book, used for charts. Land wins where they differ. Page
numbers for Land are 1-based, for the scan 0-based.

"OpStage" is an Operations Stage, "SP" a Stacking Point, "BP" a Breakdown Point,
"DP" a Disorganization Point, "TEC" the Terrain Effects Chart. Items marked
**[inferred]** are our reading, not printed text. Items marked **[open]** are
listed again under Ambiguities.

## Data files

All in `data/02-movement-stacking-zoc/`.

| File | Contents |
| --- | --- |
| `8.37-terrain-effects-chart.json` | CP, breakdown, combat shifts and stacking limit by terrain, with errata applied |
| `8.37-terrain-footnotes.json` | The 13 chart footnotes |
| `6.3-movement-cp-costs.json` | Movement-related CP costs (extract of table 6.3) |
| `8.89-off-map-land-movement.json` | OpStages between Tripoli/Tunisia boxes |
| `9.4-stacking-point-values.json` | SP by unit equivalent |
| `9.26-shell-thresholds.json` | When a unit is a shell, and its value |
| `54.2-truck-characteristics.json` | Truck CPA, capacity, breakdown adjustment |
| `29-weather-movement-effects.json` | Weather effects on movement (extract) |
| `37.42-land-distance-chart.json` | Straight-line hex distances, 190 pairs |
| `56.26-road-distance-table.json` | Road distances, 45 pairs |
| `important-locations.json` | Hex numbers of cities, ports, garrison hexes |

## Rules by case

### 8.1 Moving units

- **8.11** Voluntary movement happens only in a Movement Segment or the Retreat
  Before Assault Step. (Reaction, 8.5, is the third way to move.) All movement
  costs CP. Vehicles also accumulate BP. Units pass freely through Friendly
  units, except as limited on roads and tracks (9.33).

- **8.12** Involuntary retreats also cost CP and BP.

- **8.13** Never enter an enemy-occupied hex (exception: desert raiders, 27.4).
  Move hex to adjacent hex.

- **8.14** Stop on entering an enemy ZOC; no further movement that Movement
  Segment.

- **8.15** A unit starting a Movement Segment in an enemy ZOC may leave after
  paying 2 CP (Contact) or 4 CP (Engaged), but not directly into another enemy
  ZOC (exceptions 10.24, 10.26).

- **8.16** Units may exceed CPA, at 1 DP per CP over (6.21).

- **8.17** Non-motorized units (CPA 10 or less) may not voluntarily spend more
  than **150%** of base CPA in their own portion of the OpStage: CPA 8 stops at
  12, CPA 10 at 15. Reaction and Retreat Before Assault in the opponent's
  portion are not covered by this limit. No unit at Cohesion -26 or worse may
  move.

- **8.18** Second- and Third-Line Trucks move only in the Truck Convoy Movement
  Phase. Trucks attached to a combat unit or HQ move with it.

- **8.19** No Commonwealth land unit may ever move west of Marble Arch (A2109).

### 8.2 Continual Movement

- **8.21, 8.22** Within one Movement and Combat Phase the Phasing Player repeats
  Movement, Breakdown, Combat and Reserve Release as often as desired. All
  movement ends before any combat in each cycle.

- **8.23** A Phasing unit may move again only if it ended its Movement Segment
  within **2 hexes** of an enemy unit. Otherwise it is finished moving for that
  phase whatever CP remain, unless in Reserve (18.0).

- **8.24** Same Break Off costs as 8.15. An Engaged unit pays 4 even if no enemy
  ZOC is present.

- **8.25** Repeated attacks without moving are allowed while ammunition and CP
  allow.

- **Reserve (18.22-18.25)** Reserve I may move one hex per Movement Segment
  regardless of CP, not into an enemy ZOC. Reserve II may not move. On release,
  a unit may move in the next Movement Segment even if not within 2 hexes of an
  enemy. From Reserve II it may not voluntarily exceed half its CPA, rounded
  down.

### 8.3 Terrain

- **8.31, 8.37** Costs are in the TEC file.

- **8.33** Road or track benefit needs movement from one road/track hex to an
  adjacent connected one through a road/track hexside. Other terrain in the hex
  and hexside is then ignored, except for vehicles at escarpments. Tracks: see
  errata below; they halve cost and do not ignore it.

- **8.34** Vehicles on a road or track may be blocked by Friendly units there
  (9.33). They can go around by paying the hex's normal terrain cost.

- **8.35** Slopes and escarpments have an up and a down side. Ridges cost the
  same both ways.

### 8.4 Special terrain

- **8.41 Wadis** Road: negated, 1/2 BP. Track: CP halved and 4 BP. Rainstorm:
  impassable except by road, at +2 CP and no extra BP. Wadi Natrun is treated as
  Salt Marsh.

- **8.42 Escarpments** No vehicle ever goes up. Down only by track: +8 CP and +6
  BP, neither halved.

- **8.44 Salt Marsh** Only Light Trucks, Recce-type units and motorcycle
  infantry may enter or leave off a road or track. Any other vehicle that does
  so is Abandoned (53.3). Motorized units and AFVs may never assault units in a
  Salt Marsh hex. The Meharisti camel unit moves as infantry in non-track Salt
  Marsh hexes.

- **8.45 Desert** Light Trucks, motorcycle infantry and motorcycle Recce may
  never enter, even by track.

- **8.47** Unbuilt railroad does not exist. Unbuilt roads, and roads destroyed
  by bombing (24.52), count as tracks.

- **8.48** Oases do not affect movement.

### 8.5 Reaction

- **8.51** Triggered when an enemy combat unit moves adjacent to a Friendly
  non-Phasing combat unit.

- **8.52** No limit on the number of Reactions per OpStage. Costs movement CP,
  but not Break Off CP.

- **8.53** May not React:

  - a. non-motorized units, SGSUs, and Truck Convoys not stacked with a Friendly combat unit;

  - b. if the adjacent enemy unit's CPA is **6 or more** higher than the unit's **and** the enemy player announces a Close Assault on it;

  - c. a unit already in an enemy ZOC;

  - d. a unit in combat or Engaged.

- Each unit in the hex is tested separately. Convoy trucks use their extended
  CPA (Light 40).

- **8.54** A battalion-size enemy never pins a division; a company-size enemy
  never pins a brigade or larger. This overrides 8.53.

- **8.55** A Reacting unit may never enter an enemy ZOC. There is otherwise no
  distance limit.

- **8.56** An attached unit may React after paying 1 CP to detach (both parties
  pay, 19.43). A brigade HQ detaches from a division only with everything
  attached to it. The parent may not become pinned by turning into a shell, and
  low-CPA units may not be detached to let the parent React. Attached trucks may
  be divided freely.

- Desert raiders may React after a spotting attempt (27.36). Cohesion -26 or
  worse may not move.

### 8.6 Breaking Off

- **8.62, 8.65** Contact means being in an enemy ZOC at the start of a Movement
  Segment: **2 CP**.

- **8.63, 8.66** Engaged is a Close Assault result, with or without a ZOC: **4
  CP**. Markers come off at the end of the OpStage (15.81).

- **8.64** Also paid at the start of a Retreat Before Assault, not for Reaction.
  First Line Trucks pay it to detach from a parent in Contact or Engaged. Convoy
  trucks attaching pay nothing extra.

- **8.67, 8.68** The enemy unit is freed once all units contacting it break off.
  Markers affect only combat units present when placed.

### 8.7 Rail movement

- **8.71** Usable line: Alexandria-Mersa Matruh, extended by construction
  (24.6). The Soluch-Benghazi-Barce line is never usable. The Axis may use the
  coastal line under 54.4.

- **8.72, 8.74** Once per OpStage, in the Commonwealth Rail Movement Phase: one
  stack in each direction, any distance.

- **8.73** The unit must start the OpStage on a rail hex, have spent no CP that
  OpStage and not be in an enemy ZOC. It may never enter an enemy ZOC or enemy
  hex. Errata: it earns no Reorganization Points that OpStage. Rail transport
  costs 0 CP (6.3).

- **8.75** Maximum **2 SP** per stack. Larger brigades must be broken down.

- **8.76-8.78** Destroyed or unbuilt hexes block movement. Units get on or off
  anywhere. The Commonwealth may not use any rail hex west of one occupied by an
  Axis combat unit.

- **54.31-54.35** Supplies: 1500 tons per OpStage in each direction, one supply
  type at a time. A direction carries supplies or personnel, not both; the two
  directions may differ. One OpStage per calendar month, chosen by the player,
  the railroad carries nothing. Supplies may not move again in the OpStage they
  arrive.

- **54.4 Axis** Needs at least 5 contiguous controlled rail hexes (last player
  with a combat unit through the hex controls it). Every 250 Stores + 100 Fuel
  spent as Rolling Stock moves 300 tons in one direction per OpStage. One SP of
  units needs 900 tons, so 750 Stores + 300 Fuel. Rolling Stock is lost if
  control falls below 5 contiguous hexes. The Axis may repair but not build
  line.

### 8.8 Tripoli and Tunisia

- **8.82** Axis land units only.

- **8.83** Each OpStage of off-map movement spends exactly the unit's CPA.
  Motorized units burn fuel but do not check Breakdown.

- **8.84** Take the OpStages from the 8.89 file. If more than one, the unit
  advances one In Transit box per OpStage moved. It may pause or turn back.

- **8.85** Leaving the map: start the OpStage in A2802. Entering: appear on the
  road hex nearest the Tripolitania box; more than 5 SP are strung out at 5 SP
  per consecutive road hex (A2802, A2803, A2804).

- **8.86** Corrected: reinforcements **may** move in the OpStage they arrive at
  Tunis or Tripoli.

- **8.87, 8.88** No stacking limits; unlimited water and dump capacity. A truck
  may not move in the OpStage it loads or unloads there.

### 8.9 Motorization and trucks

- **8.91-8.93** Inherently motorized units keep their transport. Other units
  become motorized with enough Truck Points for the **whole** unit, and then use
  the truck's CPA. A "+" after the CPA marks units that were historically
  motorized.

- **8.94** A motorized unit keeps its CPA when doing things that need
  dismounting.

- **8.95-8.97** Truck Points attach to units with a historical designation,
  normally only in the Organization Phase, and belong to the highest parent
  formation. They detach only in the Organization Phase, or along with a
  subsidiary unit that detaches during the Movement and Combat Phase. A unit at
  Cohesion -5 or worse may not detach trucks.

- **8.98** Convoy trucks may never exceed extended CPA: Light 40, Medium and
  Heavy 30 (53.22). Truck Points that start and end in the same hexes by the
  same path move as one group. Attached trucks use basic CPA (25 or 20) and may
  exceed it with their parent.

- **53.24, 53.25** Loading or unloading costs 2 CP, or 0 in the Organization
  Phase. Cargo inherits the CP already spent by the truck that carried it and
  may not exceed the CPA of its first truck that OpStage (no leapfrogging).

### 9 Stacking

- **9.11, 9.12, 9.25** SP are printed on the counter. HQ values are in
  parentheses and count only when combat units are attached; a bare HQ is 0.

- **9.14, 9.31, 9.32** The hex limit (TEC) applies when movement ends, not while
  passing through. **9.3** says it applies at the end of a Friendly Movement
  Segment and of the OpStage.

- **9.16** Free stacking: garrison units in their assigned hex; pure AA units in
  a Major City (any number), an air landing strip (1) or an airfield (3); "0+"
  CPA guns with no trucks transporting them.

- **9.21** A division's SP covers everything attached to its HQ, not units
  merely assigned to it or stacked with it.

- **9.24** Artillery units are 1 SP, apart from some batteries.

- **9.25** At most **5** unattached 0-SP companies or batteries per hex; no
  limit in a Major City.

- **9.26-9.28** Shells: see calculation 6.

- **9.29** First Line Trucks never count. Convoy trucks count only for road
  space.

- **9.33, 9.34** See calculation 7. Units may not be split up to dodge the
  limit.

- **9.35** Stacking applies during involuntary retreats. A stack may split into
  different hexes. A unit that cannot retreat must stand and take extra losses
  (10% per hex not retreated, 15.82).

- SGSUs have no SP (35.12). At most 40 Prisoner Points per hex (28.14).

### 10 Zones of Control

- **10.1, 10.2** See calculation 8.

- **10.22** Entering an enemy ZOC costs no extra CP.

- **10.23** A unit that enters must stop and may not leave until the next
  Movement Segment. Units may not be retreated into an enemy ZOC, unless
  Friendly-occupied.

- **10.24** No move directly between enemy-controlled hexes, but a unit may move
  into an adjacent hex vacated by an enemy through combat, Retreat Before
  Assault or Reaction, at normal CP cost, in the next Movement Segment.

- **10.26** A Friendly combat unit in a hex negates enemy ZOC there for all
  movement purposes.

- **10.28** Multiple ZOCs have no added effect.

- **10.29** Convoys may enter an enemy ZOC only where a Friendly combat unit
  already is. Other non-combat units may not voluntarily enter an unoccupied hex
  in an enemy ZOC. A non-combat unit with no strength, alone in an enemy ZOC
  during the enemy phase, is captured.

- **50.12** (Logistics Game) Units without ammunition have no ZOC. Such a unit
  may not enter an enemy ZOC unless it is stacked with, or entering a hex
  occupied by, a Friendly unit with ammunition or a supply dump.

- **10.3** Phasing Player only (errata). See calculation 9.

## Calculations

### 1. Movement cost of a path

**Inputs:** ordered hexes; each hex's terrain and each hexside's features with
direction; whether the unit uses the road or track on each step; unit mobility
(non-motorized or motorized) and vehicle type; weather per map section;
minefields; Engineer present; CP already spent; Contact/Engaged status.

#### Procedure, per step

1. Reject prohibited moves: enemy-occupied hex; vehicle up an escarpment;
   vehicle down an escarpment without a track; motorized over a Major River
   without a road or railroad; swamp without a road or railroad; Salt Marsh and
   Desert vehicle limits; Rainstorm limits; Commonwealth west of A2109; vehicles
   without water (52.51); entering an enemy ZOC without ammunition (50.12,
   exceptions in the 10.x list) or on half rations (51.23).

2. Base cost:

   - off road: hex cost + sum of hexside costs;

   - **road**: 1 non-motorized, 0.5 motorized, hexsides 0;

   - **track**: 0.5 x (hex cost + hexside costs). For a vehicle going down an escarpment, 0.5 x other costs + 8.

3. Rainstorm: treat road as track (29.56); a wadi crossed by road costs +2 CP.

4. Sandstorm: double the cost for that hex (29.44).

5. Add the minefield cost from the 6.3 file. For a motorized unit without
   Engineers in an enemy minefield this is the unit's own CPA.

6. Stop the path on entering an enemy-controlled hex without a Friendly combat
   unit.

Add Break Off (2 or 4) once at the start of the segment, and detachment CP if
any.

**Outputs:** CP spent, running OpStage total, CPA left, DP = CP over CPA, fuel,
BP, and the reason if illegal.

#### Edge cases

- CP totals run across both players' portions of the OpStage (6.14).

- A parent formation uses the lowest CPA among its units (6.15). Gun units with
  CPA 0 count as CPA 10 for everything but movement (6.11) and cannot move.

- No rounding rule exists for half CP. Keep exact halves **[inferred]**.
  **[open]**

- Units with no water or on half rations have extra limits: vehicles without
  water may not move at all (52.51); infantry without water, and any unit on
  half rations, may not voluntarily exceed CPA (52.52, 51.23). See
  `cp-limits.json`.

**Checks:** three Clear hexes on foot = 6 CP (the 6.14 example). Motorized on
track through Rough = 2. Motorized on track across a wadi into Rough =
0.5 x (4 + 4) = 4.

### 2. Breakdown Points for a path

Applies to vehicles listed in 21.11. Per step: hex BP + hexside BP; road = 0.5
and hexsides 0; track = half of both, except +6 going down an escarpment. Light
Trucks not on a road add 1 per hex and 1 per hexside feature. Enemy minefields
add 2 BP. Accumulate through the OpStage, over both portions. Fractions round
up at the check (21.31). Combat adds none; off-map movement never checks.

**Check:** the 21.23 example, two road hexes (1) + Rough (8) + Ridge (2) + Clear
(4) = 15.
**Check:** Light Truck by track over a wadi into Rough = 4 + 4 + 1 + 1 = 10. The
chart prints 18, which does not match its own terms.

### 3. Fuel for movement

Per TOE Strength Point: consumption factor x ceil(movement CP / 5) (49.13).
Trucks use factor 1. Only CP spent actually moving count, not combat or Break
Off **[inferred for Break Off]**. The grouping is per Movement Segment, drawn in
the starting hex (49.16) **[open]**. Motorcycles use none.

### 4. Motorizing a unit

**Inputs:** unit TOE Strength, unit class, Truck Points by type.
Capacity for infantry: 0.5 x Light + 1 x Medium + 2 x Heavy. The unit is
motorized if capacity >= TOE Strength. For guns use the artillery or AA column
of the 54.2 file; Light Trucks cannot carry artillery.
**Output:** motorized or not, spare capacity, CPA. With mixed truck types use
the lowest CPA **[inferred from 6.15]**: Light 25, Medium/Heavy 20, guns 15.
**Edge case:** losing one needed Truck Point un-motorizes the whole battalion
(21.43). Infantry then dismount for 1 CP and keep the CP already spent (21.45).
**Check:** the 8.95 example, 4 Light + 2 Medium + 1 Heavy = 6 TOE points.

### 5. Hex stacking

Sum effective SP of units in the hex, counting a parent formation once and
replacements at 1 SP per 5 points or fraction. Leave out attached units, First
Line and convoy trucks, and the free stackers in 9.16. Compare with the TEC
limit (6; Mountain 3; Major City 8). Separately, count unattached 0-SP companies
and batteries (limit 5 outside Major Cities).

### 6. Effective SP and shells

Use `9.26-shell-thresholds.json`, working from the lowest level up:

1. Battalion: shell if current TOE < 50% of maximum (artillery < 25%). Shell = 0
   SP.

2. Brigade: shell if non-shell battalions attached < 2/3 of the maximum
   assignable. Shell = 1 SP. If the maximum is 2, two attached with at least one
   non-shell is enough.

3. Division: shell if non-shell brigade-equivalents attached <= 50% of the
   maximum assignable. Shell = 3 SP. Ignore independent battalions.

4. HQ with no combat units attached: 0 SP.

A shell counts one level lower wherever unit size matters (Close Assault size
shift, pinning in 8.54). Maximum assignable comes from the formation charts
(19.3).

**Checks:** division with maximum 2 and 1 brigade is a shell. Division with
maximum 3 and two shell brigades is a shell. Brigade with maximum 3 needs 2
battalions; maximum 4 needs 3.

### 7. Road and track limit

Applies when a **motorized** unit uses the road or track bonus. Moving unit's SP
plus SP of units already on the road or track in that hex must be <= **5**. Units
that arrived off-road are not counted; units that ended movement along the road
are. If over 5, the unit pays normal terrain cost for that hex, or cannot pass
where that terrain is prohibited (for example a blocked escarpment track). First
Line Trucks count 0. Convoy trucks count 0.5 SP per 5 Truck Points or fraction.
Non-motorized units are not restricted.

### 8. Does a hex exert a ZOC, and where

A hex exerts a ZOC if **all** hold:

- a combat unit of more than 1 SP is present, or units total more than 1 SP;

- total **raw** Defensive Close Assault Points (rating x TOE) are **10 or
  more**, with anti-tank units counted as Up Front;

- the units are better than Cohesion -26;

- they are not only convoys, bare HQs, Engineers, aircraft, SGSUs, warships or
  markers;

- in the Logistics Game, they have ammunition (50.12). The rule speaks of units,
  so leave units without any out of the Stacking Point and Close Assault totals
  **[inferred for mixed stacks]**.

It reaches each adjacent hex except through all-sea, lake, Major River or
escarpment hexsides, or into a hex the unit could not enter from where it is
(for example tanks into a Salt Marsh with no road or track). The non-Phasing
Player must tell the opponent whether a ZOC applies when a unit enters or starts
in the hex.

### 9. Attack obligation and Holding Off (Phasing Player)

1. List enemy hexes whose ZOC covers Friendly combat units. Each must be Close
   Assaulted or barraged. A Probe counts only if the basic differential is -4 or
   better.

2. Exempt: Friendly forces there that are only artillery, anti-tank, AA or
   non-combat, or where all other units are pinned.

3. **Holding Off Barrage** is enough if Actual Barrage Points >= number of enemy
   battalion-equivalent, non-gun combat units in the hex (each at least 1 SP).
   Actual = sum of (rating x TOE) / 10, rounded to nearest, 0.5 up. Count the
   battalions inside a division, not its counter.

4. Otherwise the hex must be Close Assaulted; no minimum strength.

5. A unit that can do neither retreats 3 hexes, away and with no enemy ZOC on
   the way, pays the CP and takes 3 DP on top of any others. If forced into an
   enemy ZOC it surrenders.

### 10. Reaction eligibility

For each unit in the hex: false if at Cohesion -26 or worse, in combat, Engaged,
already in an enemy ZOC, non-motorized, or an unescorted convoy. Then true if
the 8.54 size rule protects it. Otherwise false when enemy CPA - own CPA >= 6
and a Close Assault is announced. If true, compute the path with calculation 1,
no Break Off cost, no enemy ZOC hexes.
**Checks:** motorized infantry (20) against tanks (25): may React. Against Recce
(45): may not, if assault is announced. Light Trucks in convoy (40) against
Recce (45): may.
The order of the 8.54 test is **[inferred]**: it says "notwithstanding 8.53",
but it concerns pinning only.

### 11. Continued movement

After each cycle, a Phasing unit may move again if it is within 2 hexes of an
enemy unit, or was just released from Reserve. Show the non-motorized cap: base
CPA x 1.5 less CP spent voluntarily in the player's own portion.

### 12. Off-map movement

Pick the CPA bracket (25+, 15-20, under 15) and read the OpStages. Each stage
costs exactly the CPA; motorized fuel = TOE x factor x CPA / 5 per stage. No
voluntary excess.

### 13. Straight-line distance

The chart covers 20 places. For any two hexes this formula reproduces it
**[derived by us, not printed]**: for hex `Srrcc`, x = 33 x (section A=0 to E=4) +
cc - (0.5 if rr is odd). With dr and dx the absolute differences, distance =
dr + max(0, dx - dr/2). It matches 179 of the 190 printed pairs, and the A2629
to Ismailia worked example. The other 11 differ by 1, or by 2 for Barce to
Bir-el-Qatrani. Prefer the printed value where one exists. It ignores terrain,
so it is not a movement cost.

## Errata that change the math

| Case | 1979 | 2021 |
| --- | --- | --- |
| 8.17 | cap of 50% of CPA | cap of 150% of CPA |
| 8.37 Track | 1 CP per hex | half the cost of the terrain |
| 8.37 footnote 4 | on Swamp | on Major City (fortification levels) |
| 8.23 | cross-reference to 8.22 | reserve is an exception to 8.23 |
| 8.71 | says Commonwealth only, though 54.4 already existed | clarified: Axis may use it under 54.4 |
| 8.73 | silent | no Reorganization Points in the OpStage of rail travel |
| 8.86 | arrivals in Tunis/Tripoli may not move | they may move |
| 8.97 | line dropped | trucks may leave with units that detach |
| 10.3 | silent | Holding Off rules bind the Phasing Player only |
| 49.13 | case text silent (the 54.2 chart already gave 1 for trucks) | Trucks and Recce/AC use fuel factor 1 |

## State to track

- Per unit: hex; CPA and motorization; CP spent this OpStage, split by own and
  enemy portion; Cohesion; BP this OpStage; fuel aboard; Contact/Engaged;
  Reserve status; whether it ended within 2 hexes of an enemy; on or off road;
  current and maximum TOE; attached parent and children.

- Per unit: rail used this OpStage; off-map box and OpStages remaining.

- Per Truck Point group: line (first, second, third), type, cargo, cargo CP
  already used.

- Per hex: terrain and hexsides, road/track/rail state (built, unbuilt,
  destroyed), minefields, fortification level, air facility, Prisoner Points.

- Global: weather by map section; phasing player; rail use by direction; the
  month's no-rail OpStage; Axis Rolling Stock.

The hex map itself is not in any source here. Players must enter terrain per
step, or the app needs a digitised map.

## Dependencies

CP and Cohesion (6), combat costs and strengths (11, 12, 15), Retreat Before
Assault (13), Reserve (18), organisation charts (19), Breakdown table (21),
Engineers and construction (23, 24), minefields (26), raiders (27), prisoners
(28), Weather (29), SGSUs (35), fuel (49), ammunition (50), Stores (51), water
(52), trucks (53), rail supply (54).

Retreat Before Assault (13.2) uses calculation 1 with limits: Break Off is paid;
a unit not starting adjacent to an enemy combat unit may spend at most 4 CP or
move one hex, whichever is greater; pinned units may not.

## Ambiguities and conflicts

1. **Track cost.** 8.46 still says 1 CP per hex. The correction at 8.37 is
   explicit, so halve the terrain cost.

2. **Vehicles up an escarpment by road.** 8.42 forbids it always; footnote 6
   says roads negate hexside costs. 8.33 excepts vehicles at escarpments. Going
   down by road is also only described for tracks.

3. **Enemy minefield with Engineers.** Table 6.3: +2 non-motorized, +4
   motorized. 26.24: +4 for both. 23.21: "reduced to" 3 and 6. The data file
   follows 6.3.

4. **AA guns on trucks.** 6.17 wants one Medium or Heavy Truck Point per TOE
   point. The 54.2 chart lets Medium carry 2 and Heavy 4 (and Light 1). 6.17 is
   in the authoritative book.

5. **Convoy forced past extended CPA.** 8.98 says captured; 53.22 says broken
   down.

6. **SGSU Reaction.** 8.53a says never; 35.12 says it may if possible.

7. **Unit that cannot attack in a ZOC.** 10.36 retreats it 3 hexes with 3 DP;
   15.34 retreats it 1 hex when terrain prevents the attack.

8. **Fractions.** No rule for half CP when counting DP over CPA, nor for 150% of
   an odd CPA.

9. **150% cap.** Unclear whether CP spent earlier in the enemy portion count
   toward it.

10. **Rain and roads.** 8.41 says a wadi crossed by road in rain has only 1/2
    BP; 29.56 and 21.37c give roads track breakdown (half terrain, so 4 for the
    wadi).

11. **Sandstorm doubling.** Costs "for hexes" are doubled; hexsides and
    minefields are not mentioned.

12. **Convoys on roads.** 9.33 says they are "treated separately", 9.29 says
    they count for road space. It may mean a separate 5-point limit.

13. **Off-map brackets.** CPA 21-24 is not covered. The chart says Nofilia
    (A2703 elsewhere), the text A2802.

14. **Off-map dumps.** 8.88 calls the boxes unlimited dumps; a note on the
    scanned 54.12 chart says they may not be used as dumps.

15. **Actual Points formula.** 10.34 prints "+10" and 11.32 prints "x10" after
    correction. 11.3, 11.34 and table 11.4 divide by 10, which is what the
    examples use.

16. **Fuel grouping.** 49.13 rounds up per 5 CP; it does not say whether
    rounding is per segment or per OpStage.

17. **15.35 example** gives a Level Two fortification 2 columns; the TEC gives
    3. Belongs to the combat domain.

18. **Wrong cross-references in Land:** 10.6 should be 10.16, 10.23 cites 8.7
    for 8.6, 8.75 cites 49.3 for 54.32, 8.44 cites 5.33 for 53.3.

19. **56.26** prints Alexandria-Cairo as 31, but every other row implies 26.
