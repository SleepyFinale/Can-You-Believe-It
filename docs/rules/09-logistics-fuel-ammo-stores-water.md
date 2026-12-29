# 09. Logistics sequence, fuel, ammunition, stores, water (48-52)

Sources: "A&L" is the Air & Logistics rulebook and "Land" the Land rulebook
(both July 2021, integrated errata). "Scan" is the 1979 scan, cited by 0-based
page index. Rulebook text wins over the scan. Tables are in
`data/09-logistics-fuel-ammo-stores-water/` and are named here, not repeated.

Terms: FP = Fuel Point, AP = Ammunition Point, SP = Stores Point, WP = Water
Point, CP = Capability Point, GT = Game-Turn, OpStage = Operations Stage.

"Default" marks a choice this spec proposes where the rules are silent or
conflict. Each default should be a visible, changeable setting. All of them are
listed under Ambiguities.

## 48.0 Sequence of play

Full order: `48-logistics-sequence.json`. The points where supplies change:

| When | What happens |
| --- | --- |
| III.A, once per GT | Axis plans the next GT's convoy cargo |
| IV Stores Expenditure, once per GT | Expend stores, issue Pasta Points, note unsupplied units, apply weekly fuel and water evaporation |
| V.B Weather, each OpStage | Hot weather: extra 5% fuel and water loss. Rainstorm: refills depleted wells on that map section |
| V.C Organization, each OpStage | Water distribution, attrition, construction supplies, free redistribution and loading, interport shipping. Any order |
| V.D | Arriving supplies appear in port |
| V.F | Flak ammunition; refuel, rearm and refit aircraft |
| V.H, repeatable | Fuel for each Movement Segment; ammunition for barrage, anti-armor and close assault |
| V.J, V.K | Truck convoys burn fuel; rail haulage |
| V.L, V.M | Repair supplies; patrol supplies |

- Phases G, H and J-M are played by Player A, then repeated by Player B. 48.0
  omits this repetition; it comes from the Air sequence (A&L p.4) and Land p.13.

- Without the Air Game, skip steps flagged `air_game_only`.

## 49.0 Fuel

### Fuel rules

- **49.11** All fuel is in FP (about 250 lb or 35 gallons). This equivalence
  does not hold for aircraft.

- **49.12** Every vehicle burns fuel when it moves unless a rule says otherwise.
  This includes HQs with non-parenthesized TOE Strength Points and all gun-class
  units. Excluded: motorcycles, and towing of tanks and trucks to repair. Desert
  raiders burn none beyond their weekly 2 FP (27.35, 27.38).

- **49.13** Cost is the fuel consumption rate for every 5 CP *or fraction* spent
  on movement, per TOE Strength Point. CP spent on combat or anything else that
  does not change hex cost no fuel; the clarification limits that note to land
  units. *(addition)* Trucks and Recce/Armored Car units have rate 1.

- **49.14** Fuel capacity per TOE Strength Point = CPA x 1/5 x rate.
  *(clarification)* Capacity is not a movement limit: a unit may keep drawing
  from a source in its hex and move beyond its capacity, provided it pays the
  fuel needed for that movement segment.

- **49.15** Fuel must be in the unit's hex. The unit's own tank always is.

- **49.16** Fuel is paid in the hex where the Movement Segment begins, from any
  source there except Second or Third Line trucks, whose load must first be
  off-loaded. Refuelling costs 0 CP. A later segment draws on the new hex or the
  unit's own tank.

- **49.17** Siphoning: two units in a hex, one with fuel and one without, and no
  other fuel available. Move any amount up to the receiver's capacity; 3 CP to
  *each* unit; any Movement Segment. Abandoned and broken-down enemy vehicles
  may be siphoned; destroyed vehicles may not.

- **49.18** Fuel trucks may burn their own cargo.

- **49.19** Either side may use any fuel, so captured fuel is 100% usable.

- **49.2** Fuel moves by truck, train and some aircraft; never by tanks or
  walking infantry. It may not be airdropped (42.46 clarification).

- **49.3** Evaporation: see the calculation below.

- **49.4** *(addition)* Effects of having no fuel:

| Unit | Attack | Defense |
| --- | --- | --- |
| Truck-motorized infantry | No close assault unless dismounted | Normal strength, but uses its non-motorized CPA |
| Mechanized, tank, AC, recce | No close assault or armor assault | Normal strength |
| Tank-type | As above | Attacker also gets a 2-column shift in his favor |

### Calculation: movement fuel

- Inputs: TOE Strength Points by vehicle type, each type's rate, planned
  movement CP for the segment, fuel sources in the starting hex.

- Procedure: for each type, `FP = TOE x rate x ceil(CP / 5)`. Sum the types. Add
  attached First Line trucks at `truck points x 1 x ceil(CP / 5)`.

- Output: FP needed, FP available by source, shortfall, and the greatest CP
  affordable (`5 x floor(available / sum(TOE x rate))`).

- Check: 1 TOE at rate 4 moving 12 CP costs 4 x 3 = 12 FP (the printed example).

- `49.19-fuel-consumption-chart.json` is the 1979 chart. It prorates 1-4 CP at
  0.2 x rate per CP, which conflicts with 49.13. Default: 49.13.

- Rates by vehicle come from the unit characteristics data. The Gladiator's
  omitted rate is 1 (Land 4.44a).

### Calculation: fuel capacity

- `capacity = TOE x rate x CPA / 5`. Keep fractions; no rounding is given.

- Convoy trucks use their extended CPA: light 40 gives 8, medium and heavy 30
  give 6. This matches the printed Truck Characteristics Chart (54.2).

### Calculation: evaporation

Rates: `49.3-evaporation-rates.json`.

- Weekly, in Stage IV: every fuel level on the map loses 6%, rounded down.
  Convoys at sea are exempt. Commonwealth fuel loses 9% on GT 1-46 (through Aug
  IV 1941).

- Hot weather, at once on determination: a further 5% (29.34). This covers dumps
  and trucks but not fuel in gas tanks or water in radiators, nor water in wells
  or oases.

- Water in dumps and trucks follows the same rates (52.44), including the 9%
  Commonwealth rate. Wells and pipelines are exempt.

- Default: for each storage location and supply, `loss = floor(level x rate)`,
  `new level = level - loss`. Example: 100 FP at 6% loses 6; 16 FP loses 0.

- A GT can bring one weekly loss and up to three hot-weather losses, each on the
  level at that moment.

## 50.0 Ammunition

### Ammunition rules

- **50.0, 50.17** A TOE Strength Point can itself carry only enough to fire
  once. Ammunition in attached trucks or a dump in the hex is always usable.

- **50.11** 1 AP is about 4 tons.

- **50.12** Barrage, anti-armor, AA and any assault strength use ammunition. A
  unit without any:

  - has no Zone of Control;

  - may not enter an enemy ZOC unless stacked with, or entering a hex holding, a friendly unit with ammunition or a supply dump;

  - surrenders if assaulted. *(important correction)* Only an anti-armor or close assault triggers this. Being in an enemy ZOC or being barraged does not.

- **15.15** Units without ammunition cannot close assault or defend, but still
  count in percentage losses if non-phasing. If *all* defending units in the hex
  lack ammunition for close assault and are assaulted, every unit in the hex
  surrenders.

- **50.13** A unit with several strengths pays the rate of the function it uses.

- **50.14** Cost is per TOE Strength Point *used*, regardless of Actual Points
  generated. A player may fire with only part of a unit.

- **50.15** Ammunition must be in the hex and is deducted the moment it is used.
  Convoy truck loads must be off-loaded first.

- **50.16** Of captured ammunition, one-third (rounded up) is usable and the
  rest is lost. Recapture applies one-third again to what remains.

- **50.17** May go by truck or aircraft, and may be airdropped.

- **50.2** Rates: `50.2-ammunition-consumption.json`. *(addition)* Infantry use
  1 AP per TOE point used; the 1979 table gives no rate for ordinary infantry.

### Calculation: combat ammunition

- Inputs: per unit, its class, TOE Strength Points committed to each function,
  number of AA target groups, AP in the hex by source.

- Procedure: `AP = sum(TOE used x rate)`. For AA, `TOE firing x 2 x target
  groups fired at`.

- Output: AP needed, remaining level, shortfall, greatest TOE that can fire
  (`floor(AP / rate)`).

- Check: 4 TOE of 150mm guns barraging costs 4 x 4 = 16 AP.

- Edge cases:

  - Both sides pay. A defender with none faces surrender.

  - A tank that fires anti-armor and later assaults pays 3, then 2.

  - Fewer assaulting points can turn an assault into a Probe (Section 15).

  - Flak that is suppressed still expends its ammunition (40.75).

  - Naval gunfire needs none (30.16, 30.22).

### Calculation: aircraft arming

1 AP per squadron for TacAir (38.43) plus 1 AP per plane loaded with bombs,
mines or torpedoes (38.44, 38.47). A bomb load is spent on the mission whether
dropped or not (38.45). Section 38 owns the detail.

## 51.0 Stores

### Stores rules

- **51.11-51.13, 51.17** Rates: `51.1-stores-usage.json`.

- **51.12, 28.15** Prisoners are fed first, each OpStage. If the hex has no
  stores, take them from the nearest dump at any distance. Guards may do the
  same (51.17).

- **51.14** Construction uses extra stores (24.0).

- **51.15** 1 SP is 1 ton. It may go by truck or plane and may be airdropped.
  Stores must be in the hex, and convoy loads must be off-loaded.

- **51.16** 50% of captured stores are usable; the rest are lost.

- **51.21** A unit earns 1 Disorganization Point for each GT in which any of its
  TOE Strength Points goes without required stores. "Unit" includes parent
  formations.

- **51.22** For every 2 consecutive GTs without stores, units in the hex lose
  TOE Strength Points: 2% at the end of the 2nd GT, 4% at the 4th, 6% at the
  6th, and so on, rounded to the nearest whole. Only infantry-type points are
  lost, never guns or tanks. See `51.2-stores-shortage.json`.

- **51.23** Half-rations: 2 SP instead of 4. The unit may not voluntarily exceed
  its CPA or voluntarily enter an enemy ZOC. Allowed only when there is not
  enough to go round, never to save stores.

- **52.3** Units in an oasis get all non-construction stores free.

- **6.26** Disorganized units still consume stores.

- **20.45** Replacement Points need stores; 5 of them equal a battalion for all
  purposes.

### Calculation: weekly stores

1. For each hex, list consumers. Skip non-construction needs in an oasis.

2. `need = 4 x standard TOE + 1 x HQ units + 1 x engineer units + 2 x Guard
   Points + 1 x SGSUs`.

3. Compare with stores usable in the hex: dump, attached trucks, off-loaded
   supplies.

4. If short, offer full supply for some units, half-rations for others, or none.

5. Flag each unsupplied unit: +1 Disorganization Point, and add 1 to its
   consecutive-shortage counter. Supplied units reset to 0.

6. When the counter reaches an even number `n`, `loss = round(infantry TOE x n /
   100)`.

Prisoners are separate: each OpStage, `prisoners in hex / 5` SP, taken before
anything else.

Edge case: 2% of a small unit rounds to 0. A 6-point unit loses nothing until
the rate reaches 10%, if the base is that unit alone.

## 52.0 Water

### Water rules

- **52.11** Wells exist only in major cities, villages, birs and oases.
  Tripoli/Tunisia and In Transit boxes have unlimited water (8.87). See
  `52.1-water-sources.json`.

- **52.13** To draw, a unit in the hex spends 1 CP and rolls on
  `52.7-water-availability.json`. No roll in a major city or oasis. *(important
  correction)* Depletion follows the table: only on a starred result, and only
  if a second secret die shows 1. In a city or oasis, draw as much as can be
  carried.

- **6.3 (Scan 95)** Drawing during an Organization Phase costs 0 CP; at any
  other time, 1 CP.

- **52.14** Depletion is secret until an opposing unit tries to draw, spends its
  CP and is told.

- **52.15** A rainstorm at once refills all depleted wells on its map section.

- **52.16** Poisoning (villages and birs only): 1 CP, succeeds on 1. After a
  failure, no further attempt on that well that OpStage. May be kept secret.

- **52.17** Sweetening: 5 CP per try, succeeds on 1-3. Repeat freely, but not
  beyond the unit's CPA. See `52.8-poison-sweeten.json`.

- **52.2** Pipelines:

  - start from a major-city well and may be any length;

  - every operating railroad hex is a pipeline for the Commonwealth, who may branch from it. The Axis may not use the Barce-Benghazi line this way. Scenario group 63 also lets the Axis draw through rail hexes from Tobruk (63.73);

  - act as an unlimited source that cannot be poisoned or depleted;

  - cost one Construction Phase and 10 SP per hex, one hex per OpStage, by an engineer battalion or a Commonwealth HQ with engineering capability. Repair costs the same;

  - are destroyed by desert raiders (die 1-4, 27.52), an enemy unit in the hex, or strafing (result 2+, 40.67). Rail hexes fall only if the railroad is destroyed. After a break, water comes only from the farthest hex still connected;

  - may not start from an oasis (52.3).

- **52.41-52.43** Usage: `52.4-water-usage.json`. Infantry always need water;
  vehicles and trucks only if they use any CPA that OpStage. Hot weather doubles
  all units' needs (29.35).

- **52.45** Trucks carry water at the rates in 54.2 *(corrected reference)*.

- **52.51** Vehicles without water may not move or assault offensively. In
  defense against close assault, halve total raw strength *before* finding
  actual strength.

- **52.52** Infantry without water may not voluntarily exceed CPA, may not
  assault offensively, and defend at half strength.

- **52.53** For each consecutive OpStage without water after the first, each
  infantry unit loses 1 TOE point.

- **52.6** Pasta Rule: when stores are issued, each Italian battalion also needs
  1 WP. Without it, the battalion may not voluntarily exceed CPA that GT. If its
  Cohesion Level is -10 or worse, it is at once Disorganized as if at -26. The
  original level returns as soon as it gets the point.

### Calculation: OpStage water

- `need = infantry battalions and companies + vehicle TOE that will use CPA +
  Truck Points that will use CPA + SGSUs`.

- Hot weather: multiply by 2, then add 10 WP per active construction site
  (24.21).

- Output: need by hex, availability, shortfall, and the restrictions above for
  each short unit.

- Water is issued before movement, so ask which vehicles the player means to
  use. Warn if a vehicle later spends CP without water.

### Calculation: drawing water

- Inputs: source type, die rolls (entered by the player or rolled by the tool),
  carrying capacity in the hex, current well status.

- Expected draw: village 266.7 WP, bir 200 WP. Depletion chance per draw:
  village 2/6 x 1/6 = 5.6%; bir 3/6 x 1/6 = 8.3%.

- Edge cases: a depleted or poisoned well yields nothing, yet the CP is spent.

### Calculation: water attrition

Keep a count of consecutive dry OpStages per infantry unit. First dry OpStage:
restrictions only. Each later one: -1 TOE.

## Errata that change the math

| Case | Change |
| --- | --- |
| 49.13, 49.18 | Trucks and Recce/AC have fuel rate 1 |
| 49.14 | Fuel capacity does not limit movement if fuel is present and paid |
| 49.4 | New rule: effects of no fuel, including the 2-column shift |
| 50.12 | Surrender for lack of ammunition requires an assault |
| 50.2 | Ordinary infantry use 1 AP per TOE point |
| 52.13 | The table governs: a well depletes only on a 1 |
| 52.45 | Truck water capacity is in 54.2, not 40.2 |
| 42.46 | Fuel may not be airdropped |

## State to track

- Per unit: fuel in tanks, ammunition carried, First Line truck loads by supply,
  CP spent (movement CP kept separately), consecutive GTs without stores,
  consecutive OpStages without water, half-rations flag, Pasta Point flag and
  cohesion before the pasta penalty, water issued this OpStage.

- Per dump or hex: ammunition, fuel, stores, water, owner, dummy flag.

- Per truck convoy: truck points by type, load, CP spent, off-loaded or not.

- Per well: status (normal, depleted, poisoned), who knows it, whether poisoning
  failed this OpStage.

- Per pipeline hex: built, destroyed, under construction, connection to source.

- Per side: Commonwealth evaporation rate by GT; prisoners and guards by hex.

- Global: GT, OpStage, phase, weather by map section.

- The printed log sheet columns are in `log-sheet-fields.json`.

Well and dummy-dump secrecy means a tracker shared by both players needs
per-side visibility.

## Dependencies

- CPA, cohesion, Disorganization Points: Section 6. CP costs used here:
  `water-and-fuel-cp-costs.json`.

- Unit classes: 3.2. Fuel rates and AA ratings: unit and aircraft
  characteristics.

- Combat commitments and surrender: 11-15. Patrol: 16. Weather: 29.
  Construction: 24. Repair: 22. Desert raiders: 27. Prisoners: 28.

- Aircraft supply: 35-38. Trucks and leapfrogging: 53. Dump capacity, dump
  demolition, truck capacity, weights, rail: 54. Ports and convoys: 55-56.

- Supply costs stated in those sections: `other-supply-costs.json`. The owning
  section's data governs. Capture fractions: `capture-fractions.json`.

## Source differences

- The 1979 Fuel Consumption Chart prorates below 5 CP; 49.13 does not.

- 52.13 charges 1 CP to draw water with no exception; the 6.3 table makes it
  free in an Organization Phase.

- The 1979 Construction Chart (Scan 103) differs from the rule text on four
  costs, listed in the notes of `other-supply-costs.json`.

- The 1979 Demolition Chart (Scan 104) adds ways to destroy a pipeline that
  52.25 does not list: barrage, or 1 OpStage by an engineer HQ or any units with
  1+ TOE.

## Ambiguities

| # | Question | Default |
| --- | --- | --- |
| 1 | Fuel: round each segment up to 5 CP, or prorate by the chart? | Round up, per Movement Segment |
| 2 | "6%, rounded down": is the loss or the remainder rounded? Per location or side total? | Floor the loss, per location |
| 3 | Rounding of the 5% hot-weather loss | Same as weekly |
| 4 | Does weekly evaporation touch fuel in gas tanks? 49.3 says "regardless of where it is kept"; only the hot-weather rule exempts tanks | Exempt tanks in both |
| 5 | In Stage IV, does evaporation come before or after Pasta water is issued? | After |
| 6 | Does the infantry rate of 1 AP cover infantry anti-armor fire or AA, which the table puts at 3 and 2? | 1 for close assault only |
| 7 | Close-assault rate for recce without armor protection | 1, as Infantry-class |
| 8 | "Enough ammo to fire once": which function sets the carried amount? | The unit's highest single rate x TOE |
| 9 | 50.12 has any unit without ammunition surrender when assaulted; 15.15 requires all defenders in the hex to lack it | 15.15 for mixed stacks |
| 10 | The "TacAir / Bombload" entry in 50.2 is not a number | Loaded armament is used up, no extra AP |
| 11 | HQ and engineers at 1 SP: per unit, or per TOE point where an HQ has tanks or guns assigned? | Per unit; assigned weapons at 4 each |
| 12 | Do Truck Points consume stores? They are not called TOE Strength Points | No |
| 13 | Fewer than 5 prisoners, or an uneven number | Round up per hex |
| 14 | 51.22: is the loss taken per unit or across the hex, and from current or original strength? | Per unit, current strength |
| 15 | Rounding exactly half in 51.22 | Up |
| 16 | Do half-rations count as "without stores" for 51.21 and 51.22? | No |
| 17 | Rounding of the 50% of captured stores | Down |
| 18 | Usable share of captured water | Not stated; ask the player |
| 19 | Water for HQs and engineers without vehicles | Not stated; ask the player |
| 20 | Is the Pasta Point doubled in hot weather? Weather is rolled after it is issued | No |
| 21 | Repeat draws from one well in an OpStage: no limit is stated | Allow |
| 22 | Water drawn from a village or bir beyond carrying capacity | May be stored in a dump there, up to 54.12 limits; the rest is lost |
| 23 | Does CP spent only in defense trigger vehicle water? 52.42 says "any of its CPA" | Yes |
| 24 | "One pipeline hex per OpStage": per side or per building unit? | Per side |
| 25 | May the Axis draw water through captured, working rail hexes outside scenario group 63? 52.22 names only the Commonwealth; 63.73 allows the Axis | No outside group 63 |
