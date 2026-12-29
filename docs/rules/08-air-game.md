# 08. The air game (33-46)

Sources: "A&L" is the Air & Logistics rulebook, "Land" and "Scen" the other two
(all July 2021, integrated errata). "Scan" is the 1979 scan, cited by 0-based
page index. Rulebook text wins over the scan. Unless marked, page references are
to A&L. Tables are in `data/08-air-game/`.

Terms: GT = Game-Turn, OpStage = Operations Stage, CP = Capability Point, CAP =
Combat Air Patrol, SGSU = Squadron Ground Support Unit, TOE = TOE Strength
Point, CW = Commonwealth. A "sequential" roll is two dice read as tens and units
(11 to 66, 36 equally likely results). A "summed" roll adds two dice.

"Default" marks a choice this spec proposes where the rules are silent or
conflict. Make each one a visible, changeable setting. They are listed under
Ambiguities.

## Data files

| File | Content |
| --- | --- |
| `34.6-commonwealth-aircraft.json` | CW plane ratings, one row per load option |
| `../13-unit-data-axis/4.44-axis-aircraft-characteristics.json` | Italian and German plane ratings (checked against the scan here) |
| `../12-unit-data-commonwealth/34.84-airplane-reinforcement-withdrawal.json` | CW plane arrivals and squadron withdrawals |
| `34.87-axis-airplane-reinforcement.json` | Axis plane arrivals |
| `34.88-commonwealth-pilots.json`, `34.89a-italian-pilots.json`, `34.89b-german-pilots.json` | Pilot arrivals |
| `35.1-sgsu-counters.json`, `35.23-squadron-capacity.json`, `35.14-air-supply-costs.json` | SGSU roster and CPA; capacities; every supply cost |
| `36-air-facility-types.json`, `36.53-allied-off-map-facilities.json`, `44-malta-facilities.json`, `41.85-axis-off-map-boxes.json` | Air facilities and box flak |
| `37.4-air-distance.json`, `../10-trucks-supply-ports-convoys/56.18-shipping-lanes.json`, `../02-movement-stacking-zoc/37.42-land-distance-chart.json` | Distances |
| `38.38-refit-by-squadron.json`, `38.38-refit-by-plane.json`, `38.38-refit-modifiers.json` | Refit |
| `39.5-mission-summary.json` | Mission list and night limits |
| `40.4-scramble.json`, `40.8-strafing.json` | Scramble; strafing |
| `41.5-air-bombardment.json`, `41.5-column-headings.json`, `41.39-mining-harbor.json` | Bombing |
| `42.27-air-reconnaissance-land.json`, `42.53-air-reconnaissance-convoys.json` | Reconnaissance |
| `44.41-malta-commitment.json`, `44.42-malta-availability.json`, `44.5-malta-construction.json` | Malta |
| `45.4-maneuver-adjustment.json`, `45.5-tacair-kill.json`, `45.6-pilot-plane-recovery.json` | Air-to-air |
| `46.3-anti-aircraft-crt.json` | Flak |
| `46.4-flak-adjustment-superseded.json` | Known-wrong chart, kept as a record. Do not load it |

## 33.0 Sequence: where the air game acts

Full sequence: `../01-core-sequence-capability/sequence-of-play.json`.

| When | Air steps |
| --- | --- |
| II Strategic Air Planning, once per GT | Split planes between Land Support and Strategic; roll Malta availability; assign strategic missions; resolve Malta raids |
| III Naval Convoy, once per GT | Convoy recon; assign planes to lanes; air-to-air, flak suppression, flak, convoy bombing |
| IV-VI.C Organization, each OpStage | Reassign planes and pilots without flying (35.25) |
| IV-VI.D Convoy Arrival, first OpStage of the GT or month | Planes, SGSUs, pilots arrive |
| IV-VI.F Land Support Air, each OpStage | Assign missions; deploy (scramble at the end); air-to-air; flak; complete missions; return; Tactical Maintenance |
| IV-VI.J Truck Convoy | SGSUs move |
| VII Strategic Air Recovery, once per GT | Strategic planes return; Strategic Maintenance |

## 34.0 Aircraft

- **34.11** Range is hexes out, and the same limit applies separately to the
  return. Unused hexes do not carry over. A transfer may fly twice the range,
  one way.

- **34.12** A plane with several rows uses any one of them, chosen when it is
  readied (Land 4.44).

- **34.13** Parenthesized TacAir: may not initiate air-to-air.

- **34.17** A mission of any length, including emergency flight, burns the
  plane's whole fuel rating.

- **34.21** A fighter-bomber flies as a fighter or as a bomber, not both. On a
  bombing mission it only defends.

- **34.24** Planes on recon may neither initiate air-to-air nor bomb.

- **34.34** Dive bombers may bomb and strafe the same target in one mission.

- **34.4** Flying boats use only basins and alighting areas; other planes never
  use them.

- **34.52** Transports never carry vehicles or motorized units, except
  motorcycle units. A Ju 52 carries 2 1/2 tons (20 Fuel Points) or 1 infantry
  TOE.

- **34.53** Transports never initiate and get no formation bonus.

### 34.8 Arrivals

- **34.81 CW planes**: any facility on Malta, Cairo, Alexandria or off-map
  except Ethiopia. At most 10% of a month's planes to Malta, and never above
  current squadron capacity at Malta or off-map. **Axis planes**:
  Tripoli-Tunisia boxes or Italy/Sicily/Crete, subject to 43.1.

- **34.82 SGSUs** arrive as wanted, within the limits below, in a
  Tripoli-Tunisia box (Axis) or an Alexandria/Cairo hex (CW). A destroyed SGSU
  may return after one complete GT. US SGSUs not before August 1942 (GT 91).

- **34.83 Pilots** arrive once a month in the first OpStage's Convoy Arrival
  Phase. One summed roll per nationality, read across all rating columns.
  Zero-rated pilots are unlimited. Marseille (rating 6) arrives in GT 29 without
  a roll.

- **34.84** Divide a month's planes as evenly as possible among its four GTs;
  all of a GT's planes may arrive in its first OpStage. The owner picks the mix.

- **34.85** CW withdrawals at the start of the month, from Malta or Map E
  facilities (the scan adds off-map airfields and says "anywhere on the game
  maps"). Remove the squadron's planes and pilots. The SGSU stays unless the new
  total exceeds the limit.

### Calculation: SGSU limits

- CW: `ceil(planes at on-map facilities / 12 + 2)`. Check: 438 gives 39.

- German: `ceil(German planes at on-map facilities / 10)`. Check: 286 gives 29.
  Italian: same, with Italian planes. Captured planes count for the nation whose
  SGSU holds them.

- Extra counters: CW only when off-map North African facilities hold the maximum
  planes at *printed* capacity, and never as US units. Axis only when at least
  30% of that nation's whole air force is off-map (North Africa or
  Mediterranean).

### Calculation: monthly arrival split

- Input: month's plane list. Output: four GT quotas of `floor(total / 4)`, with
  the remainder spread one per GT. Check: 59 gives 15, 15, 15, 14.

- CW Malta cap: `floor(0.10 x month total)`.

## 35.0 SGSUs and squadrons

- **35.12** SGSUs are vehicles: they move in the Truck Convoy Phase, have a CPA,
  no stacking value and no combat strength. If an enemy combat unit moves
  adjacent and no friendly combat unit is stacked with it, the SGSU reacts away
  if it can, or is eliminated.

- **35.14** Upkeep per SGSU: 1 Stores per GT; 1 Fuel and 1 Water per OpStage.
  Without its own upkeep an SGSU may not repair planes.

- **35.17** Any SGSU may refuel or rearm any plane. Refit by an SGSU other than
  the plane's own adds 1 to the die.

- **35.21** One class per squadron: bomber, fighter or transport. Recon planes
  go anywhere, fighter-bombers in either fighter or bomber squadrons. One plane
  type per squadron is only a recommendation.

- **35.22** A plane changes squadron only if its SGSU was eliminated, or to
  bring a squadron that is below 50% of ready capacity back above 50%. The move
  is a transfer mission unless both SGSUs share a hex.

- **35.23** Capacity: `35.23-squadron-capacity.json`. *(corrected)* CW is 12 + 4
  through June 1941 and 18 + 6 from July 1941 (GT 39).

- **35.26** Reserve planes may be readied and armed, but may not scramble, or
  fly while the ready quota is flying. They may use emergency flight.

- **35.27** If an SGSU is eliminated, its grounded planes are captured. The
  captor may use them one GT later or destroy them.

- **35.28** German and Italian planes may not mix in a squadron. An Italian
  squadron may be entirely German planes; the reverse is not allowed.

## 36.0 Air facilities

- **36.12-36.14** Airfield: maximum 6 levels. Each current level lets one
  squadron launch, land and be maintained. Up to 6 SGSUs may sit there whatever
  the current level. At 0 it is destroyed.

- **36.15** An enemy land combat unit in the hex may capture or destroy the
  facility. Anyone may use a captured one.

- **36.17** An airfield is also a supply dump for its SGSUs. Land units use it
  only in an "emergency", which the player defines.

- **36.18** Intrinsic 1 AA point, only against strafing and dive-bombing planes.

- **36.2** Landing strip: 1 level, removed at 0. **36.3** Basin: 3 levels,
  coastal hex. **36.4** Alighting area: 1 level, immune to artillery but not to
  bombing.

- **36.5** Off-map facilities: unlimited supplies for plane maintenance and
  repair; may exceed the usual SGSU limit up to the listed number; reducible to
  0 but never destroyed. Rebuild CW ones with table 44.5, one roll per GT for
  all of them together.

- Building and rebuilding: `36-air-facility-types.json` (Land 24.7). At most one
  flying boat and one other facility per hex. Upgrading strip to airfield, or
  alighting area to basin, costs full price and closes the facility meanwhile.
  Each Cairo hex is an airfield (Land 24.78).

- Raids on facilities and grounded planes: desert raiders (Land 27.53-27.54) and
  SAS (Land 27.86).

## 37.0 Flight

- **37.12** Any path, up to range, from base to target. Record the path: CAP may
  intercept along it.

- **37.15** Every flight needs fuel. Every mission except a transfer also needs
  refit.

- **37.17** Planes may fly without ammunition.

- **37.22** No flight into or out of a sandstorm or rainstorm hex (Land 29.43,
  29.52). Weather never affects Malta, Italy, Sicily, Crete or Tunisia/Tripoli.
  Map E weather does affect the CW off-map airfields (Land 29.1).

- **37.23** Planes return to the base they left. Only if it can no longer hold
  them may they land elsewhere. With no facility in reach they crash-land as
  near one as possible: 1-3 plane and pilot survive, are recovered next OpStage
  and may fly in the one after. On 4-6 the plane is lost; roll again, and on 1-2
  the pilot survives and returns one GT later.

- **37.24** Planes launched may not exceed the facility's current levels in
  squadrons, nor a squadron's ready capacity.

### 37.3 Emergency flight

- Trigger: an enemy land combat unit moves adjacent to a facility holding
  readied planes. Decide before any other enemy unit moves, or all planes stay.

- Needs fuel only. Reserves may go. It counts as a transfer, so range doubles.

- One die per plane: fighters and fighter-bombers escape on 1-3; bombers, recon
  and transports on 1-2. Otherwise the plane stays.

- *(clarification)* Facilities in Major Cities are immune to adjacent enemies:
  their planes may always fly any mission. Elsewhere an adjacent enemy land
  combat unit grounds all other missions (39.11).

### Calculation: can this plane reach the target?

1. Distance: count hexes on-map. From an off-map facility add its listed
   distance to the entry hex. Between boxes, Malta and coastal cities use
   `37.4-air-distance.json`; `prohibited` pairs cannot be flown directly.

2. Convoy lanes: from Malta or an Axis box, read 56.18. From North Africa, base
   to a rally city plus that city to the lane; take the smallest total.

3. Legal if distance <= range, or <= 2 x range for a transfer or emergency
   flight. A `transfer_only_range` row serves transfers only and is still
   doubled.

4. Check the return with the base that will be used, and weather at both ends.

Hex distance (scan p070): walk one of the three hex axes from each end until the
two lines meet at 60 degrees, and add the two counts. A hex is 33 hexes from the
same number on the next map.

## 38.0 Maintenance

A plane is *ready* when fueled and refitted. Arming is optional. Strategic
planes are maintained in the Strategic Maintenance Phase, others in the Tactical
Maintenance Segment.

- **38.23** One SGSU refuels at most its ready + reserve total per OpStage, or
  per Strategic Maintenance Phase, whatever squadrons the planes come from.

- **38.24** Fuel comes from the facility's own hex. Fuel in a plane never
  expires.

- **38.26, 45.7** Drop-tank rows (`drop_tanks` true) have long range and low
  maneuver. Tanks may be dropped in air-to-air to regain the normal maneuver;
  the range then also falls to normal, for the trip home as well.

- **38.31** All planes start a scenario refitted unless noted. Scen 59.32: they
  also start fueled and armed at no cost. Scen 59.36: no maintenance in the
  first OpStage of a scenario.

- **38.36** Each squadron attempting refit spends 1 Stores, whatever the result.

- **38.37** Sandstorm in the hex: 20% (rounded up) of refitted grounded planes
  must be refitted again.

- **38.43** 1 Ammunition per squadron arms the TacAir of all its planes. Unarmed
  planes have TacAir 0 and may not fire.

- **38.44, 38.47** 1 Ammunition per plane loads its bombs, torpedoes or mines,
  whatever the tonnage.

- **38.45** A bombload is spent on any mission, aborts and emergency flight
  included.

### Calculation: cost to ready a squadron

- Inputs: planes to fuel by type and load option, planes to arm, planes to load,
  whether refit is attempted.

- Fuel = sum of `count x fuel rating`. Ammunition = `1 if TacAir is armed` +
  planes loaded. Stores = 1 if refit is attempted.

- Add SGSU upkeep separately. Costs are zero on Malta, at off-map facilities,
  and for German bombers in Italy/Sicily/Crete.

- Limits: at most ready + reserve planes per SGSU; at most `current level` SGSUs
  working at the facility; everything in stock in that hex.

### Calculation: refit

- Squadron method: one die + modifiers (German planes 1, Italian planes 2,
  foreign squadron 1; cumulative). Look up the percentage; refitted =
  `ceil(planes x percent)`. Planes from another squadron are rolled separately.

- Plane method (optional): summed roll per plane, +2 for a foreign squadron;
  refitted on 8 or less (CW), 7 (German), 6 (Italian).

- Expected percentage for planning, own squadron: CW 66.7%, German 56.7%,
  Italian 48.8%, before rounding up.

## 39.0 Missions

Resolution order: place planes; interception and scramble; fighter against
fighter; fighters against others; flak suppression; flak; missions in any order;
return.

- **39.13-39.14** Strategic missions fly once per GT, Land Support once per
  OpStage.

- **39.16, 39.19** A squadron may split between missions, but not between
  strategic and Land Support. A plane flies one mission per OpStage, and
  strategic planes fly no Land Support that GT.

- **39.2** A plane with D capability may strafe and bomb the same target as one
  mission.

- **39.3** Voluntary abort: before any action, including air-to-air. Fuel and
  bombload are still spent. Part of a group may abort.

- **39.38** Flak may force aborts.

- **39.4** Night missions resolve as a separate step after regular ones (41.44).
  Only night-capable planes take part, except offensive CAP and Scramble
  (39.43), which 40.9 and 41.46 limit. No interception and no formation bonus at
  night.

### Calculation: may I abort?

- Fighter (any plane with a pilot): yes if there is no enemy CAP, or `own
  maneuver - highest enemy CAP maneuver >= -10`. Offensive CAP may not decline
  combat (40.26).

- Other planes: yes if friendly CAP fighters in the hex are at least 25% of the
  enemy's CAP fighters, or the plane's maneuver beats the best enemy fighter's.
  Check: 12 escorts against 40 may abort, against 50 may not.

- Escorts counted for that 25% may not themselves abort. Fighters never screen
  fighters.

- If neither side wants air-to-air and there is no offensive CAP, everyone goes
  home and all missions in the hex are cancelled (45.14).

## 40.0 Fighters

### Pilots

- **40.12-40.14** Pilots belong to squadrons and may be reassigned at any time,
  but do not fly in that OpStage or Strategic Phase. A new plane type needs 3
  OpStages of training.

- **40.15** The rating adds to TacAir in air-to-air only. *(corrected)* A Bf
  109F with Marseille is 12.

- **40.18** Optional aces: all pilots start at 0 and gain 1 per five kills,
  without limit; ignore rated pilot arrivals. Not for short scenarios.

### CAP

- **40.23** Three or more fighters on offensive CAP control their hex and the
  six around it. Not at night (40.93).

- **40.24** On-map African planes may not fly CAP for or against Axis convoys,
  and Malta-based CW CAP may be flown only against them. This conflicts with
  41.63; see Ambiguities. Axis planes in Italy, Sicily and Crete may.

- **40.26, 45.11** Offensive CAP must attack enemy planes on a mission in its
  hex or zone, but only in one such hex. If its own hex has none, it must move
  to an adjacent controlled hex that does. Defensive CAP has no zone and may
  decline.

- **40.27** Offensive CAP may intercept one mission per OpStage whose path
  crosses its hex or zone. A mission may be intercepted several times, each in a
  different hex.

### Scramble

- **40.31-40.34** Land Support only, for planes with S capability assigned to
  scramble. Roll one die per squadron after deployment against the distance; a
  squadron may not split. The path may not cross a hex with other enemy
  fighters, except the target.

- Success: the planes are on offensive CAP there. Failure: they have still flown
  and need fuel and refit.

- Night fighters at night add 2 (40.91), so distance 11-15 always fails, and
  9-10 as well.

### Calculation: strafing

- Inputs: target type, sum of TacAir of the planes on that one target (no
  pilots; 0 if unarmed), fortification level, trucks in convoy or dump.

- Pick the column of `40.8-strafing.json`, apply its shifts, roll sequentially,
  apply the result by target type.

- No strafing in Major Cities (40.55). One target per plane.

- Grounded planes: result = number of dice; their sum = planes destroyed; each
  may be rolled for recovery.

- Tanks: CW-owned Hurricane IID only, on its 45-hex row. The dice sum is the
  minimum Armor Protection Points to remove. Dummy tanks strafed are removed.

- Ports: `floor(strafing TacAir / 2)` is added to Bomb Points on table 41.5
  (40.66).

- Truck losses are spread evenly over cargo types. Killed infantry take their
  carrying trucks with them.

### Calculation: flak suppression

- `floor(fighters on suppression / 3)` AA points neutralized for that OpStage.
  Light AA and ship AA only, never heavy AA. No losses to either side.

- Both the fighters and the neutralized guns spend ammunition (40.75).

- **40.92** Blenheim IVF, Bf 110 and Ju 88C have maneuver 4 lower by day. For
  the Bf 110 see Ambiguities.

## 41.0 Bombing

- **41.11-41.12** Bombers do not scramble and have no zone. One target per
  mission, chosen before flight.

- **41.17, 41.7** Torpedoes only against ships and ports, by planes with a
  torpedo rating; not at night. Axis convoys are ships for this purpose.

### Calculation: bombing result

1. Sum the bombload of planes that survived air-to-air and flak and did not
   abort.

2. Night: halve the total, round down. Convoy with at least 50% of the *planes*
   carrying torpedoes: x 1.25, round up (check: 160 gives 200). Port: add half
   the strafing TacAir.

3. Against the CW Fleet, torpedo planes and bomb planes are two attacks on two
   different column rows.

4. Pick the column of `41.5-air-bombardment.json`, shift one left for units in a
   Level 2 fortification that is not a Major City *(clarification)*, roll
   sequentially, apply:

| Target | Effect of the number |
| --- | --- |
| Combat units | Battalion-equivalents pinned. Each tank or gun unit counts as two. Subtract 1 from the result against armor (scan p107). Target choice as for barrage (Land 12.2). Not in a Major City until its fortification level is 1 or less |
| Truck convoy | Truck Points and cargo, spread evenly by the defender. Not in a Major City until its level is 0. First line trucks only by planes with D capability |
| Flak | TOE with an AA rating destroyed. Resolved *after* flak fire |
| CW ships | Damage Points (Land 30.34). Not at night |
| Supply dump | Percent of each supply, rounded up, plus 1 unattached Truck Point per 10% |
| Air facility | Levels lost, and `floor(10% x levels x grounded planes)` planes lost |
| Fortification / Major City | One level, at most one per OpStage. Night only against Major Cities. A "reduced" result can instead shut a temporary repair facility outside a Major City for one OpStage |
| Road / railroad | Hex destroyed. Night only for a road in a coastal hex |
| Port | Efficiency levels lost. Night allowed |
| Axis convoy | Percent of every cargo type lost, rounded up |

- **41.39A Mining harbors**: one die per six bombers against the *average*
  bombload of the six. Success places one mine counter, which acts like a harbor
  block (55.2).

- **41.68** Convoy bombing never affects listed reinforcements. Convoy cargo
  types for even loss: trucks; Italian tanks; German tanks; Italian guns; German
  guns; each other cargo.

- **41.34** Axis coastal shipping may not be bombed.

- Artillery on facilities uses the same table (Land 12.53-12.54); see
  `../03-combat/12.53-facility-barrage-columns.json`.

### Night bombing (41.4)

- Capability N or 0 only; only night fighters may escort. Results use halved
  tonnage, and flak shifts one column left (ineffective from the lowest column).

- Interceptors, whether CAP or scrambled night fighters, must first find the
  bombers: one die per squadron, success on 1. Night fighter squadrons subtract
  2, so they succeed on 1-3. On failure they go home.

### Convoy missions (41.6)

- Order: recon; lane assignments; air-to-air; flak suppression; flak; bombing.
  Only located convoys may be attacked. If none is located, planes assigned to
  bombing never take off and need no readying.

- Convoy flak = lane tonnage / 1000 (56.16). Recon planes may not be attacked at
  all.

- Axis fighters in North Africa may not cover convoys (41.63).

### Tripoli (41.8)

- CW bombers may bomb only the port and grounded planes in the four boxes. For
  grounded planes use the air facility row for plane losses and ignore the level
  loss. Port raids may be flown at night. Flak is fixed by box. Axis CAP covers
  every target in its box.

### 41.9 Pinned by bombing

- A Player's unit, or a B Player's unit once B becomes the phasing player: at
  most half its CPA (rounded down); may not enter an enemy ZOC, or leave one if
  it was pinned there; may not barrage or use offensive close assault or
  anti-armor voluntarily.

- B Player's unit during A's part: may not move or fight voluntarily.

- The pin ends with that OpStage.

## 42.0 Non-combat missions

- **42.1 Transfer**: one way, twice the range, Land Support phase only. Needs
  fuel, not refit; but the plane must be refitted before any later mission.

- **42.2 Land recon**: not over Major Cities or a hex being bombed. One die +
  `floor(planes / 4)`. The enemy reveals type and TOE of that many
  battalion-equivalents, armor first (dummy tanks count as TOE 3), then
  infantry, then artillery, and may misstate each TOE by up to 2.

- **42.3 Transport**: OpStages only, between friendly facilities. Cargo must
  start the OpStage with the plane. Out and back uses normal range; staying
  there may use twice the range. Infantry without trucks, motorcycle and
  airborne units only. Passengers may not move voluntarily or attack that
  OpStage, but may defend, and never exceed their CPA. Supplies are usable only
  after the next Organization Phase. Refit is needed afterwards.

- **42.4 Airdrop**: airborne-capable units, from a friendly facility, into a
  clear, gravel or desert hex within 2 hexes of a Major City, road, railroad,
  village, air facility or oasis. No enemy units or enemy ZOC; no sandstorm or
  rainstorm. No losses or drift. *(addition)* The unit counts as having spent 5
  CP and may not exceed its CPA. Each unit once per 12 OpStages. Only ammunition
  and stores may be dropped, never fuel; into a friendly-occupied hex even in an
  enemy ZOC, and usable at once.

- **42.5 Convoy recon**: strategic, R capability, any number per lane. See
  `42.53-air-reconnaissance-convoys.json`.

### Calculation: airlift

- Per plane: its TOE capacity *or* its tons, never both and never with bombs.
  Convert tons with 54.5
  (`../10-trucks-supply-ports-convoys/54.5-equivalent-weights.json`). Planes
  needed = `ceil(cargo / capacity)`.

- S.M. 81 carries 1 TOE only for a paradrop. Ca 309 carries supplies only.

## 43.0 Axis Mediterranean bases

- **43.11-43.13** Of all German He 111, Ju 88D and Fw 200 (misprinted FW220), at
  least 75% must be in Mediterranean bases. Through GT 34 those must be in
  Italy/Sicily. From June I 1941 (GT 35) at least 50% must be in Crete and the
  other 25% anywhere in Italy/Sicily/Crete.

- **43.14** Moving between Italy, Sicily and Crete takes one OpStage.

- **43.2** No SGSUs, fuel or ammunition needed; refit still is, in groups of
  6-12 treated as squadrons. These bases may not be bombed (36.5).

- **43.23** Crete bombers may not bomb in four OpStages of each month
  (abstracted Suez raids).

- **43.24-43.25** Crete bombers get no CAP from Africa. Italy/Sicily bombers
  may, and may raid Malta.

## 44.0 Malta

- **44.13** Repair or build once per GT per facility on table 44.5, up to the
  printed level, at no supply cost.

- **44.14-44.16** No SGSUs, fuel or ammunition. 18 planes of any type per level.
  Refit as normal.

- **44.15** Planes may move between Malta fields at the start of an OpStage
  without flying.

- **44.18** One AA Replacement Point per month may go to Malta: light gives 1 AA
  point, heavy gives 4. Maximum 48.

- Malta may not be invaded.

### Calculation: Malta raid force (44.2)

- Inputs: scenario, uses left per level (44.41), chosen level, summed roll,
  planes by type in Italy/Sicily and in Africa.

- From 44.42 as `p / s`, for each type with N planes in Italy/Sicily:

  - in play: up to `N x p%` (rounding not stated; default down)

  - strategic, not in play: up to `floor(N x s%)`, usable however many in-play planes are used

  - from Africa: up to the total of the two above, if within range

- "na" means no forces. A type not supplied by the table may not be added from
  the map.

- The use is spent on rolling, even if the raid is cancelled. Not raiding counts
  as using Level I.

- Check: 12 S.M. 79 at `50/100` gives 6 + 12 = 18, plus up to 18 from Africa.

### Calculation: Malta losses (44.28)

- `actual share = in-game planes / all planes raiding`. In-game planes are
  Africa-based plus Italy/Sicily in-play.

- Real losses = `ceil(total losses x share)`. Strategic planes never lose
  anything. Aborts are ignored.

- Check: 12 of 36 planes real, 8 lost, gives 3.

## 45.0 Air-to-air

### Procedure

1. Offensive CAP must initiate. Otherwise both players choose secretly, and one
   yes is enough.

2. Set aside screened planes: those not on CAP that have friendly defensive CAP.

3. Attacker = the side with more fighters; on a tie the player with initiative.
   Possible aborts now.

4. The attacker covers every defending fighter with at least one of his, then
   may double up. Match-ups never change (45.19).

5. Resolve each match-up. A lone defender fires at only one of its attackers;
   each attacker may fire at it. Strengths never combine.

6. Second round: fighters in excess of the enemy's remaining fighters may attack
   screened planes, in any distribution. Check: 19 against 5 leaves 14. Attack
   is optional, unless only non-fighters were present and the attackers are on
   offensive CAP.

### Calculation: one match-up

- Rating: fighter = TacAir + pilot. Bomber = TacAir + formation: +1 if 6-17
  bombers are on the mission, +2 if 18 or more. No formation bonus for dive
  bombers, transports or at night.

- Unarmed planes do not fire, but keep their ratings against enemy fire (45.17).

- Differential = own rating - enemy rating, then plus the 45.4 adjustment for
  the higher maneuver or minus it for the lower. The two final numbers are
  always opposite.

- Kill if the sequential roll <= `kill_max` from 45.5.

- Order: fighters - lower differential first; at 0 the better pilot, then the
  attacker. One against several: the lone fighter first. Non-fighters always
  fire first, and at every fighter attacking them (a dive bomber at only one).

- A plane shot down before it fires does not fire. If first shot chance is `a`
  and second `b`: second plane lost `a`, first plane lost `(1 - a) x b`.

- Check: -3 and +3 with a 16-point maneuver edge for the first gives +1 and -1.

- Check: three Hurricane IIB with 2-pilots against a Ju 88D in a formation of
  12: 8 - 6 = 2, maneuver 36 - 25 = 11 gives +3, so +5 (11-26) against -5 (11
  only).

### Recovery (45.6)

- Shot-down fighters and fighter-bombers, by planes or flak: one die. 1 plane
  and pilot return; 2 pilot only; 3-6 both lost.

- Strafed planes: one die, 1-2 repaired. Supplies are spent only on success, but
  must be available.

- **45.64** A shot-down fighter that returns is repaired by paying the supplies,
  with no further roll.

- Repair: 1 Fuel + 1 Stores per plane; available one full GT later. Pilots
  return after 3 OpStages.

- Recovered planes are not kills for 40.18.

- **45.7** Drop-tank planes use the lower maneuver unless they drop the tanks.
  Beyond normal range of any base they then crash-land. Fighter-bombers may drop
  bombs to raise maneuver.

## 46.0 Flak

- AA points = TOE x AA rating, *not* divided by 10. Ships use their AA rating,
  reduced in ratio to lost Gun Rating (Land 30.13).

- **46.12** A flak unit with a parenthesized defense rating defends against an
  assault only if alone in the hex.

- **46.13** Flak units have their own transport unless stated otherwise. Each AA
  Point without it may be towed by one medium or heavy Truck Point.

- **46.16, 46.22** Tanks, infantry and recce fire only at strafing and
  dive-bombing planes, and so does the facility's intrinsic point.

- **46.17** Pure AA units stack free: any number in a Major City, three in an
  airfield, one on a strip.

- **46.27** AA may fire at any number of target groups, paying ammunition for
  each: 2 per TOE per group (scan p107).

- **46.28** Replacement Points have no AA.

### Calculation: flak against a hex

1. Sort enemy planes into groups: (a) other missions by day, one group per
   mission; (b) other missions by night, one per mission; (c) CAP, scramble and
   interception by day; (d) the same by night; (e) strafing and/or dive bombing.

2. Total the AA points allowed against that group, less suppression.

3. Pick the column. For groups (a) and (b), shift right by `max(0, floor(bombers
   and transports in the group / 12) - 1)`. *(correction)* Use this note, not
   chart 46.4. Night: one column left.

4. Groups (a) and (b): roll once for destroyed, once for aborted, same column.
   Take destroyed planes first. Groups (c), (d), (e): one roll on the fighter
   section.

5. Choose the lost planes at random by any agreed method. Lost fighters roll for
   recovery.

## Errata that change the math

1. 35.23: CW squadrons 12 + 4 through June 1941, then 18 + 6. The scan's chart
   splits at 1941/1942.

2. 40.15: Marseille in a Bf 109F is 12, not 14.

3. 41.5: Barrage Points headings re-spaced to 11 columns; last is 21+. Label
   "Flak Suppression" is Flak Destruction. Applied in the JSON.

4. 41.31: units in Level 2 fortifications may be bombed, one column left.

5. 41.35: round all dump losses up.

6. 41.67: the percentage applies to each cargo type.

7. 42.46-42.47: no fuel by airdrop; airdropped units start with 5 CP spent.

8. 44.42 losses: strategic planes are outside the game and never counted.

9. 46.4: chart is wrong; the notes under 46.3 rule.

10. 40.93: offensive CAP has no zone at night.

11. 37.31: Major City facilities ignore adjacent enemies.

12. Land 4.44: Gladiator fuel 1; Z.506 range 110; Bf 109E has no D capability;
    Bf 110 fighter maneuver 32 at night, 30 otherwise.

13. Land 24.72: CW SGSUs and HQs with Engineer capability may build airfields
    and basins.

## State to track

- Per plane, or per group of identical planes: type, load option, squadron,
  fueled, refitted, TacAir armed, load (bombs, torpedoes, mines, cargo),
  mission, strategic or Land Support this GT, under repair until.

- Per squadron: SGSU id, nationality, CPA used, class, facility, upkeep paid,
  reserve count, truck attachments, pilots.

- Per pilot: rating, squadron, trained type, unavailable until; kills if 40.18
  is used.

- Per facility: type, hex, owner, current level, stock, planes by squadron,
  planned rebuilds. For Malta: AA points per base and AA diverted this month.

- Per mission: target hex, target, path, day or night, planes by base,
  interceptions suffered. Per offensive CAP group: interception used.

- Per GT and month: Malta levels used; Crete no-bombing OpStages; plane, pilot
  and withdrawal quotas; eliminated SGSUs and return GT; month's airborne drops.

- Per unit: pinned by bombing.

## Dependencies

Sequence and initiative (01, 7.0); hex distance and weather (02, 29); barrage
target choice and fortifications (03, 25); engineers and construction (24);
raiders and SAS (27); ships (30); supply points, dumps and evaporation (09);
weights, truck attachment, ports, convoys and lanes (10); AA ratings (12, 13);
starting planes, pilots and facilities (scenario book 60-64).

## Ambiguities

1. **45.21 example a** says a +2 differential kills on 11-22; table 45.5 gives
   11-16 at +2. Example b agrees with the table. Default: table.

2. **Refit nationality** (38.35): the rulebook modifies by the *planes'*
   nationality, the scan's chart by the SGSU's. This matters for German planes
   in Italian squadrons and captured planes. Default: planes.

3. **40.24 against 41.63**: 40.24 bars African CAP over convoys; 41.63 allows CW
   fighters from anywhere in range. Default: 41.63 for the CW, as the more
   specific case. Both bar Axis fighters in Africa.

4. **40.72 against 46.24**: may unsuppressed flak fire at suppression fighters?
   Default: no (46.24, in the flak restrictions).

5. **39.35** says to subtract the aborting plane's maneuver from the enemy's,
   which would reverse the test. Default: may abort if no more than 10 worse.

6. **40.92 and the Bf 110**: errata already lower it from 32 to 30 by day.
   Default: use 30 by day, not a further -4.

7. **46.3 density**: the note counts bombers and transports in the *target
   group*; the 46.0 text counts all non-fighters in the *hex*. Default: target
   group.

8. **41.31 armor**: the double cost of tank units and the scan's "subtract one
   against armor" may both apply. Default: apply both, subtracting before
   choosing units.

9. **45.24 order**: with several attackers on one fighter, which of them it
   shoots at is its owner's choice (45.24), while the figure text has the
   attacker fix the firing order.

10. **40.65**: may any plane strafe armored cars and other armored non-tanks?
    Default: Hurricane IID only.

11. **41.38** against the scan: destroyed road becomes a track (scan). Default:
    treat as a track.

12. **Recovery timing**: 45.66 gives pilots 3 OpStages, the scan's chart "one
    Game-Turn after the roll". Same length in most cases. Default: 3 OpStages.

13. **34.81** Malta 10%: rounding not stated. Default down.

14. **44.27** Africa planes: the cap is the total from the table for that type.
    The rule's text could also be read as the in-play part alone. Default:
    total, as in the example.

15. **44.28**: apply the loss share to the whole raid or per type? The example
    has one type. Default: per type.

16. **44.42** in-play percentage rounding: not stated. Default down.

17. **36.2, 36.4** intrinsic AA for strips and alighting areas is inferred from
    "treated exactly as".

18. **Axis off-map boxes** have no printed squadron capacity. Default:
    unlimited.

19. **Bf 110 bomber row** is printed with R only although it carries 5 Bomb
    Points; German bombers use D where others use B. Default: let it bomb by
    day.

20. **Scenario plane names** absent from the charts. Section 62: Wellington IC
    and Beaufighter IC. Section 63: Hurricane IIE, Baltimore II and III,
    Wellington IC, II and V, and Beaufighter IC. Printed without a mark:
    Beaufighter and Boston (62), Baltimore and Ju 88 (63). Sections 60 and 61
    have none. Needs a player choice of stand-in ratings.

21. **35.23** says a reserve of "1/2" of 12 is 4; the printed capacities (one
    third) are used.

22. **Convoy flak rounding** below 1,000 tons is not stated.

23. **34.85 sources** differ on where a withdrawn squadron may stand: rulebook,
    Malta or Map E; scan, anywhere on the maps, Malta or off-map.

24. **34.84 example against the schedule**: the rulebook's January 1941 example
    has 59 planes (44 Hurricanes, 12 Blenheims, 2 Wellingtons, 1 Maryland). The
    schedule, printed only in the scan, has 57 (44, 12, 1 Wellington, no
    Maryland). The 2021 rulebook is the higher authority. Default: 59 for that
    month; the data file still holds the scan's 57.
