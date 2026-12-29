# Core rules: glossary, units, sequence, Capability Points, Cohesion, Initiative (Sections 1-7)

Scope: Sections 1.0 to 7.0, plus the full-game sequences 33.0 and 48.0. Rules
are paraphrased.

Sources:

- **A**: July 2021 rulebooks with integrated errata. Authoritative. Land pp.
  3-14, Air & Logistics pp. 3-4 and 19-20, Scenarios pp. 28-37.

- **B**: 1979 scan, used for charts 6.3 and 7.2, the Game-Turn Record Tracks and
  the stacking and truck charts.

Tables are in `data/01-core-sequence-capability/`:

| File | Contents |
| --- | --- |
| `sequence-of-play.json` | Every stage, phase, segment and step, tagged by module |
| `game-turn-record-track.json` | GT 1-111: date, arrivals, withdrawals, events |
| `capability-point-costs.json` | Chart 6.3 with rulebook overrides |
| `capability-point-costs-other-cases.json` | CP costs the chart leaves out |
| `cp-limits.json` | Limits on spending CP |
| `cpa-special-values.json` | CPAs set by rule |
| `cohesion-events.json`, `cohesion-thresholds.json` | What moves Cohesion and what each level triggers |
| `initiative-ratings.json`, `initiative-scenario-start.json` | Chart 7.2 and scenario starts |
| `unit-type-symbols.json`, `unit-target-classes.json`, `unit-ratings.json`, `organization-sizes.json` | Unit taxonomy |
| `glossary.json`, `counters-and-markers.json` | Terms, counters and markers |
| `chart-errata-section-4.json` | Errata that belong to other domains' charts |

## 1. Scale and conventions (1.0, 3.1, 4.1, 5.1)

- A hex is about 8 km. A Game-Turn (GT) is one week, split into three Operations
  Stages of 2-3 days.

- The calendar has 4 GT per month and 48 per year. GT 1 is September III 1940;
  GT 111 is January I 1943.

- Date formula: `i = GT + 33`; year `1940 + floor(i/48)`; month index `floor((i
  mod 48)/4)`, 0 = January; week `(i mod 4) + 1`.

- A "sequential" dice roll reads the larger die as tens and the smaller as units
  (3.1), giving 11-66. "Larger" and "smaller" mean the physical dice, one 5/8
  inch and one 3/8 inch (4.6), not the higher and lower result. Case 7.14 uses
  one die.

- Hex IDs are a map letter A-E plus four digits. Map A is the westernmost. Each
  map's 01xx row overlies the 39xx row of the map before it (4.1), so an overlap
  hex can have two names.

## 2. Unit model (3.2-3.5, 4.2-4.5)

**Counters hold TOE Strength Points (3.5).** A unit's abilities are those of the
TOE points in it. Counters may exist with no TOE points and then have only a
CPA.

**Mixed weapons (4.46).** A unit with several weapons systems is one unit for
all purposes. Each TOE point acts with its own ratings, and the unit normally
has the CPA of its slowest point. For targeting, a gun or anti-tank unit mixing
armored and unarmored weapons counts as two units (3.22).

**Combat units (3.23).** Infantry, Tank, Recce, Artillery, Anti-Tank and
Anti-Aircraft types. HQs, Engineers and Dummy Tank Formations count only where a
rule says so.

**Assigned and attached (3.1, 4.25).**

- *Assigned* means organizational membership, in any hex.

- *Attached* means in the same hex and represented by the parent's counter, so
  the unit's own counter is off the map.

- A unit has at most one parent of each kind, and they may differ.

- Assigned units that start a scenario in their parent's hex start attached
  unless stated otherwise.

**Headquarters (3.3).**

- An HQ counter stands for everything attached to it and fights with the
  combined strength. With combat units attached, it is a combat unit.

- CPA is the lowest CPA among attached units (3.32, 6.15).

- The printed Stacking Points assume a full complement. With no combat units
  attached, an HQ has 0 Stacking Points, may use its parenthesized ratings, is
  not a combat unit and may not attack voluntarily (3.33).

- An HQ with guns directly under command may use them. When all its gun TOE is
  lost it becomes a non-combat HQ and is not destroyed (3.34).

- Tanks assigned to an armored division or brigade HQ fight only if the HQ has
  no combat units attached. They can never be transferred, take the first
  available tank replacements if lost, and make the HQ immune to Breakdown
  (3.35).

- An HQ with no combat values at all, not even parenthesized, is captured when
  it is in a hex without combat units and an enemy combat unit places it in its
  ZOC. The captor pays 0 CP and gains 1 Prisoner Point (3.36).

**Parenthesized ratings (3.4 clarification).** Usable only when the unit is
attacked while alone, or with other units that have only parenthesized
strengths.

**Unit types with their own rules (3.4).**

| Type | Rule |
| --- | --- |
| Motorized infantry | Truck CPA only while it has trucks |
| Motorcycle units | No Fuel, no Breakdown; barred from hexes prohibited to Light Trucks |
| Artillery | Own transport unless the OA Sheet differs; uses Fuel and Water; no Breakdown |
| Self-propelled artillery | Uses Fuel and Water; suffers Breakdown; can be destroyed by Anti-Tank fire |
| Garrison units | 0 Stacking Points in their own garrison town |
| Coastal guns | CPA 10 for combat unless a higher value is printed. CPA 15: ordinary artillery. "0+": movable with trucks. "0": emplaced, never moves, no Vulnerability Rating, lost only to Barrage, capture or air bombardment |

**Hidden information (3.6, added in A).** Opponents may learn only what a rule
reveals. The app must never show one side's data in the other side's view. Case
3.62 lists what each event reveals:

- Map: which counters are in a stack, not their contents.

- Anti-Armor fire: vehicle types only. Close Assault: unit types only.

- Patrol: no supply state and no truck count, only whether a unit is motorized.

- Prisoner, truck and Replacement Point numbers, construction items and marker
  contents: secret.

- Air combat: aircraft types are revealed; pilot ratings only at the moment of
  combat.

- Bombed or strafed land units with no anti-air points or SGSU in the hex learn
  only the mission type.

## 3. Sequence of play (5.2, 33.0, 48.0)

Use `sequence-of-play.json`; 48.0 is the sequence for Land + Air + Logistics.

Outline: Initiative, Strategic Air Planning, Naval Convoy, Stores Expenditure,
three Operations Stages, Strategic Air Recovery, End.

Within each Operations Stage:

1. Phases A-F happen once for both sides: Initiative Declaration, Weather,
   Organization, Convoy Arrival, Fleet, Land Support Air.

2. Player A performs G-M: Reserve Designation, Movement and Combat, Truck
   Convoy, Rail, Repair, Patrol.

3. Player B performs the same phases.

Movement and Combat (H) is a loop of Movement, Breakdown, Combat and Reserve
Release. The phasing player may repeat it, always with all four segments (8.2).
Combat steps run in this order: Position, Barrage, Retreat Before Assault, Force
Assignment, Anti-Armor, Close Assault.

Consequences for the app:

- The CP ledger and "spent no CP" flag cover the whole Operations Stage, across
  both players' parts (6.14).

- Track the loop iteration. The first Reserve Release Segment is special
  (18.13).

- Organization segments may be done in any order.

- Units constructing or training may not move voluntarily for the rest of the
  stage. They may React, but any CP spent voids that stage's work (17.33,
  24.12).

Planning lead times differ between sequences. The specific cases govern: one
month for Commonwealth production (20.72) and two weeks for Axis replacements
(20.63, rewritten). 48.0 V.D says two months for the Commonwealth, 33.0 one
month and 5.2 two turns.

## 4. Capability Points (6.1)

### 4.1 Effective CPA

Inputs: attached units with base CPA; weapons systems; trucks and what they
carry; Rommel; Reserve release; purpose (movement or not).

1. For each unit, take the printed CPA of its slowest TOE point (4.46). For a
   gun with CPA 0 use 10 for everything except movement, and 0 for movement
   (6.11).

2. A unit with base CPA 10 or less that is fully motorized takes its truck's CPA
   (6.17, 8.92). Chart 54.2 gives light 25 and medium or heavy 20 with infantry,
   and 15 with guns.

   "0+" guns need 1 Medium or 1 Heavy Truck Point per TOE point (6.17).
   A motorized unit keeps the motorized CPA for actions done out of its vehicles (8.94).

3. A formation's CPA is the minimum over its attached units (6.15). Example: 7th
   Armoured Division moves at 10 because 1st KRRC has no trucks.

4. Add 5 for units that start and stay with Rommel for the whole stage
   (31.0(4)). This is only certain at the end of the stage.

5. Apply the lowest relevant ceiling in `cp-limits.json`.

Output: CPA, and separately the ceiling on voluntary spending.

### 4.2 CP ledger

For each unit in each Operations Stage: `spent = sum of all CP costs`, over both
players' parts, including Reaction, Retreat Before Assault and forced retreats
(6.14, 8.12).

- `remaining = max(0, CPA - spent)`.

- Unused CP are lost at the end of the stage and cannot be transferred (6.16).

- Everything costs CP unless a rule says otherwise (6.12).

- Costs can be fractional: roads cost motorized units 1/2 CP (8.31). Keep
  halves; do not round each step.

Worked example (6.14): CPA 8. Retreat Before Assault of three hexes costs 6. In
its own part the unit has 2 left before it earns DP.

### 4.3 Disorganization from overspending (6.21, 6.22)

For each expenditure `c`: `newDP = max(0, spent + c - CPA) - max(0, spent -
CPA)`. Subtract `newDP` from Cohesion at once. For combat costs, do this
**before** the Close Assault is resolved, so Morale uses the new level.

Worked example (6.22): CPA 8, Cohesion -2, 5 CP spent moving, then 5 to assault.
Spent 10, 2 DP, Cohesion -4 used in that assault.

### 4.4 Combat CP costs (6.3, 11.2)

Charges apply to **every unit in the hex**, whether or not it took part (11.25).

| Side | Situation in one Combat Segment | CP |
| --- | --- | --- |
| Phasing | Any Barrage, Anti-Armor or full Close Assault | 5 |
| Phasing | Only undergoes Barrage | 3 |
| Phasing | Only Probes | 2 |
| Phasing | Probes while units in the hex Barrage | 5 |
| Non-phasing | Barrages, is barraged (including Holding Off), or is assaulted | 3 |
| Non-phasing | Only defends against a Probe | 2 |
| Non-phasing | Defends against a full Close Assault, final differential -4 or worse | 1 |

- Caps: 5 phasing, 3 non-phasing per Combat Segment (11.22, 11.24). A new round
  in a later segment costs again.

- The 1 CP case is 3 paid and 2 reacquired. The chart adds a condition that
  11.27 lacks: the defender was neither barraged nor barraging.

- A unit that Retreats Before Assault out of its hex and is not then attacked
  pays only for the movement. If the hex it enters is assaulted, it pays as a
  defender (11.21b).

### 4.5 Limits on spending

- **Motorized units:** no ceiling; each extra CP is 1 DP.

- **Non-motorized units (base CPA 10 or less):** at most 150% of base CPA
  voluntarily in their own part (8.17). So 8 becomes 12 and 10 becomes 15.

- **Erratum:** the 1979 text read "greater than 50%". A corrects it to 150%,
  which agrees with the printed examples.

- Other ceilings (Reserve, supply shortage, air movement, pins, convoy trucks,
  raiders) are in `cp-limits.json`.

### 4.6 Costs where the chart and the rulebook differ

Rulebook A wins.

| Action | Chart 6.3 (B) | Rulebook (A) | Use |
| --- | --- | --- | --- |
| Airdrop of paratroops | 0 | 5 CP counted as used (42.47 addition) | 5 |
| Transport by air | 0 | Whole CPA counts as used (42.34) | Whole CPA |
| Inter-port transfer | 0 | Cost equals CPA (30.55) | Whole CPA |
| Raids | 5 | Raid on Rommel 10 (27.63); SAS raid 3 (27.87) | By raid type |
| Enemy minefield with Engineers | 2 foot, 4 motorized, plus terrain | 3 foot, 6 motorized (23.21); 4 additional (26.24) | Unresolved |

Inference, not stated in the rules: a unit airlifted or shipped this way has
spent its CPA, so it does not earn the rest bonus.

### 4.7 Frequent formulas

- Attach or detach: charge both the parent and the unit (19.41-19.44). Assigned
  1, unassigned 2, detach 1.

- Units detached together may be attached to each other for the detachment cost
  only (19.47).

- Replacements: 1 CP to the unit and 1 to its parent for every 2 TOE points
  (19.68).

- Blow a dump: `ceil(basic CPA / 3)`, plus one or two more thirds for a better
  roll. Never beyond CPA (54.14).

- Enter an enemy minefield unaided: motorized `CPA + terrain`, foot `4 +
  terrain`. A motorized unit will always finish over its CPA.

- Break Off: 2 from Contact, 4 from Engaged, before moving (8.65, 8.66). Not
  paid when Reacting (8.52).

## 5. Cohesion (6.2)

Level 0 is normal, negative is disorganized and positive is elated. It carries
over between stages (6.16). Events and amounts are in `cohesion-events.json`.

### 5.1 Update procedure

1. Apply DP and RP at once, in the order they occur (6.22, 6.23).

2. Clamp to a maximum of +10. There is no stated minimum; one action may pass
   -26 (6.26).

3. After each change, check `cohesion-thresholds.json`.

**Rest (6.24(1)).** At the end of an Operations Stage in which the unit spent no
CP:

- `if level < 0: level = min(0, level + 5)`. Units at 0 or above gain nothing.

- Excluded: units undergoing or conducting Training, and units that moved by
  rail (8.73 addition).

- Reserve costs 0 CP (18.26), so a unit left in Reserve that does nothing else
  qualifies.

**Victory (6.24(2)).** +3 to each participating unit when the defenders
completely leave the hex as a direct result of the Close Assault. Reaction and
Retreat Before Assault do not count.

**Heavy loss (6.21, 15.87).** -3 when a side loses 30% or more in one Close
Assault. Test: `TOE lost / TOE committed to that assault >= 0.30`, counting
losses even if taken from uncommitted units. All that player's units involved
take it; both sides may.

### 5.2 Cohesion of a mixed force (6.27, 6.28)

Inputs: units in the same Close Assault, with Cohesion and Stacking Points.

1. Find the largest unit by Stacking Points. Only units of that size count.

2. If one, use its level. If several, average them and round to the nearest
   whole number.

3. For a Parent Formation whose members differ, first work out each
   sub-formation the same way, from the bottom up (6.28).

4. Keep individual levels as they are (6.29). The result is only for that
   combat.

Worked example (6.27): three brigades at -4, -1 and +3 sum to -2; -2/3 rounds to
-1.

### 5.3 Key effects

- Cohesion adjusts Morale at the moment of assault through table 17.4 (6.25).

- At **-26 or worse** a unit cannot move, attack or defend, exerts no ZOC, and
  surrenders when any enemy combat unit moves adjacent. It may refuel and still
  consumes Stores and Water (6.26, 10.14).

- At **-17 or worse** a unit surrenders if it is assaulted, but not merely
  because an enemy moves adjacent (15.88 clarification).

Planning alerts the app should give: the projected Cohesion after the plan;
crossing -5, -8, -10 (Italian), -11, -17 or -26; and the stages of rest needed
to reach 0, `ceil(-level / 5)`.

## 6. Initiative (7.0)

**When.** Once at the start of each GT, for all three stages (7.12). In each
stage the holder chooses to be Player A or B (7.11), so choices of first, last,
first give two consecutive turns.

**Procedure (7.14).**

1. If Rommel is present, the Axis rolls two dice. On 12 he is in Germany and the
   Axis rating is 3 this GT (31.0).

2. Find each side's rating in `initiative-ratings.json`. Commonwealth: 3, then 4
   from GT 43, then 5 from GT 91. Axis: 6 with Rommel on the maps, 3 with German
   land combat units, 1 otherwise. The Tripoli/Tunisia boxes do not count as on
   the maps.

3. Each side rolls one die and adds its rating. Higher total wins; ties roll
   again.

**Scenario starts (7.15).** See `initiative-scenario-start.json`.

**Odds.** These are derived, not printed. D is the player's own rating minus the
opponent's; ties are rerolled.

| D | -5 | -4 | -3 | -2 | -1 | 0 | 1 | 2 | 3 | 4 | 5 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Win % | 0 | 2.9 | 9.1 | 18.8 | 32.3 | 50 | 67.7 | 81.2 | 90.9 | 97.1 | 100 |

## 7. State to track

- **Game:** GT, Operations Stage, phase/segment/step, loop iteration, modules in
  use, scenario, initiative holder, who is Player A this stage, weather.

- **Rommel:** location, in Germany this GT, units with him since the start of
  the stage.

- **Each unit:** ID, side, nationality, type, organization size, hex, assigned
  parent, attached parent, garrison town, engineering capability, TOE points by
  weapons system with ratings, attached trucks by type and load, base CPA,
  effective CPA, Basic Morale, current Morale (Commonwealth).

- **Each unit, each stage:** CP spent (own part and opponent's part separately,
  for 8.17), DP earned, whether any CP was spent, rail/air/sea movement used,
  Reserve status and release, assaults made since release, construction,
  training, pins, Contact or Engaged.

- **Each unit, lasting:** Cohesion Level.

- **Log:** each CP and Cohesion change with its cause, so it can be explained
  and undone.

## 8. Dependencies

| Topic | Cases |
| --- | --- |
| Terrain CP costs, Reaction, Break Off, trucks | 8.0, chart 8.37 |
| Stacking Points, shells, unit equivalents | 9.0 |
| ZOC, Holding Off | 10.0 |
| Combat costs and differential, Close Assault losses | 11.0-15.0 |
| Morale table, Training | 17.0 |
| Reserve, attachment, replacements | 18.0-20.0 |
| Breakdown, repair, construction | 21.0-24.0 |
| Fuel per CP, Stores, Water, dumps | 49.0-54.0 |
| Weather | 29.0 |

## 9. Ambiguities and proposed defaults

These defaults are suggestions, not rules. The app should make them switchable.

1. **Player B's part in 48.0.** The instruction to repeat for Player B is
   missing. Default: repeat G-M, as in 33.0.

2. **Patrol condition.** 5.2 and 33.0 bar patrols if the phasing player
   assaulted; 48.0 if there was any combat in the stage. Default: the 5.2 and
   33.0 wording.

3. **Engineers in enemy minefields.** Three different costs (section 4.6). No
   safe default; ask the players.

4. **Defender's refund.** It is not stated whether the barrage condition on the
   chart survives 11.27, or whether DP already taken for the refunded 2 CP are
   restored. Default: keep the condition and restore the DP.

5. **Refund for a Probe.** The chart's asterisk covers it; 11.27 excludes it.
   Default: no refund.

6. **Phasing unit that Probes and is barraged.** 2 + 3 or only 3. Default: 3,
   treating the costs as alternatives.

7. **Average Cohesion ending in .5.** Rounding direction is not stated. Default:
   away from zero, flagged.

8. **150% limit.** It is unclear whether CP spent in the opponent's part count
   toward it. Default: count only the unit's own part, following the words of
   8.17.

9. **Rounding 150% of an odd CPA.** Not stated. Default: down.

10. **Replacements with an odd TOE point.** Not stated. Default: round up.

11. **30% loss base.** 6.21 speaks of the unit's losses; 15.87 of all TOE
    committed by that player. Default: 15.87, the more specific case.

12. **Convoy trucks forced over CPA.** Captured (8.98) or broken down (53.22).
    Default: ask; 53.22 is the logistics rule.

13. **Rommel's "12".** Two dice, not stated whether summed. Default: sum of 12
    (1 in 36). The roll is timed "at the beginning" of the GT, taken here as
    before the initiative roll.

14. **6.24 cites 18.3 for Training.** The Training rules are in 17.3.

15. **First-stage initiative in 62.7 and 63.6.** Written per OpStage, although
    7.12 works per GT. Default: apply it to the whole first GT.

16. **Truck need for anti-air guns.** 6.17 asks 1 truck per TOE point "of
    Artillery"; chart 54.2 lets a Medium carry 2 and a Heavy 4 anti-air points.
    Default: 6.17 for "0+" anti-air guns, as rulebook text.

## 10. Differences between A and B

- 8.17: 50% in B, 150% in A.

- 3.1: A clarifies Parent Unit and Pinned. 3.4: A clarifies parenthesized
  strengths and the three coastal gun types.

- 3.6 (hidden information) is new in A.

- 8.73, 42.47, 15.88 and 20.63: additions, clarifications or a rewrite in A that
  change Cohesion, CP or planning, noted above.

- Section 4 chart errata are in `chart-errata-section-4.json`.

- Sections 6 and 7 are otherwise the same in both, checked against the scan's
  text. Section 5.2 also matches.
