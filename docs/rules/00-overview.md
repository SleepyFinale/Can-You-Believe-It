# 00. Overview and build design input

This file joins the thirteen domain files into one design. It does not restate
rules or tables: the domain file and its JSON are the reference, and this file
says how they fit together.

**What we are building.** A web app that keeps the paperwork for *The Campaign
for North Africa* and does the arithmetic. A player says what they want to do,
sees what it costs and what could go wrong, and then commits it.

## Decided by the user

- Web app. Forms are the only input; there is no chat.

- Full game tracker: state persists for a whole game.

- Land game, full Logistics game, full Air game. The abstract rules (32, 47, 58,
  and set-ups 59.6, 60.9, 61.7, 62.6, 63.8, 64.6) are out.

- A companion to the physical game. No playable map and no counter art.

**Marks used here.** *Default* is a proposal where the rules are silent or
conflict, not a rule. *Judgement* is our own estimate. GT = Game-Turn, OpS =
Operations Stage, CP(A) = Capability Point (Allowance), DP = Disorganization
Point, BP = Breakdown Point, BAR = Breakdown Adjustment Rating, SP = Stacking
Point, TOE = TOE Strength Point, RP = Replacement Point.

| Domain file | Covers |
| --- | --- |
| [01](01-core-sequence-capability.md) | Units, sequence, CP, Cohesion, Initiative |
| [02](02-movement-stacking-zoc.md) | Movement, stacking, Zones of Control, trucks as transport |
| [03](03-combat.md) | Barrage, Retreat Before Assault, Anti-Armor, Close Assault |
| [04](04-patrols-morale-organization.md) | Patrols, Morale, training, Reserve, attachment |
| [05](05-reinforcement-breakdown-repair.md) | Arrivals, replacements, production, breakdown, repair |
| [06](06-engineers-construction-misc.md) | Construction, minefields, raiders, prisoners, weather, fleet, Rommel |
| [08](08-air-game.md) | Air game, Malta |
| [09](09-logistics-fuel-ammo-stores-water.md) | Fuel, ammunition, stores, water |
| [10](10-trucks-supply-ports-convoys.md) | Truck convoys, dumps, rail, ports, Axis convoys |
| [11](11-scenarios.md) | Set-ups, scenario rules, victory |
| [12](12-unit-data-commonwealth.md), [13](13-unit-data-axis.md) | Unit and weapon data |
| [14](14-record-sheets.md) | Paper forms, turn tracks |

There is no file 07.

---

## 1. Turn flow and the calculations at each step

Use the ids of `data/01-core-sequence-capability/sequence-of-play.json`. They
follow the Logistics sequence (48.0), where the three Operations Stages are V,
VI and VII and Strategic Air Recovery is VIII. File 08 quotes the Air sequence
(33.0), whose numbers are one lower from that point: its "IV-VI.F" is V.F here,
and its "VII" is VIII.

### Once per Game-Turn, before the Operations Stages

| Id | Step | What the app calculates | Domain |
| --- | --- | --- | --- |
| - | GT opens | Date; due arrivals, withdrawals and rule changes; warnings for withdrawals coming up | 14, 05, 12, 13 |
| I | Initiative | Rommel in Germany; each side's rating; win odds | 01, 06 |
| II.A-D | Strategic air | Planes kept Strategic; Malta raid force and losses | 08 |
| III.A | Convoy schedule | Tonnage for GT n+1; RPs for GT n+2 or later; Commonwealth production for the month ahead; cargo and lanes against port limits | 10, 05 |
| III.B | Convoy resolution | Location odds, air combat, flak by lane tonnage, percentage loss for each cargo type | 08, 10 |
| IV | Stores | Stores need by hex; Pasta water; shortages (DP, attrition counter); then weekly evaporation | 09 |

### Three times per Game-Turn, once for both sides

| Id | Step | What the app calculates | Domain |
| --- | --- | --- | --- |
| V.A | Declaration | Player A and B; clears CP, BP and per-stage flags | 01 |
| V.B | Weather | Season and result by map section; 5% hot-weather loss; wells refilled by rain | 06, 09 |
| V.C.1 | Water | Need by hex (doubled when hot), draws, restrictions for dry units | 09 |
| V.C.2 | Reorganization | Attach and detach CP, slot limits, truck assignment, motorization, RP absorption | 04, 05, 02 |
| V.C.3 | Attrition | TOE lost to water or stores shortage | 09 |
| V.C.4 | Construction | Completions, then new work: eligibility, supplies, finish date | 06 |
| V.C.5 | Training | Progress and completion | 04, 05 |
| V.C.6 | Supply distribution | Free loading, dump and truck capacity | 09, 10 |
| V.C.7 | Tactical shipping | Commonwealth coastal supply against port limits | 10 |
| V.D | Arrivals | Units with ratings and trucks; convoy cargo; RPs; planes and pilots | 05, 12, 13, 08, 10 |
| V.E | Fleet | Range, days at sea and in port, repairs | 06 |
| V.F | Land Support air | Range, aborts, dogfights, flak, mission results, recovery, then refuel, rearm and refit | 08 |

### Three times per Game-Turn, by Player A and then by Player B

48.0 omits the instruction to repeat for Player B; it is restored from 33.0 (01,
ambiguity 1).

| Id | Step | What the app calculates | Domain |
| --- | --- | --- | --- |
| V.G | Reserve | CP ceiling after release | 04 |
| V.H.1 | Movement | Path CP, DP, BP, fuel, road and stacking limits, ZOC stops, Reaction | 02, 01, 09 |
| V.H.2 | Breakdown | Column, loss, truck shortfall (unit no longer motorized) | 05 |
| V.H.3a-b | Position, Barrage | Raw and Actual points, column, result, ammunition | 03, 09 |
| V.H.3c | Retreat Before Assault | Break Off CP, 4 CP or one-hex limit, dump demolition | 03, 10 |
| V.H.3d-e | Assignment, Anti-Armor | Probe test, column, damage, cheapest TOE to remove | 03 |
| V.H.3f | Close Assault | CP and DP first, then Morale, differential, both rolls, losses, prisoners, retreat | 03, 04 |
| V.H.4 | Reserve release | Loop back to V.H.1 or end | 04 |
| V.J | Truck convoys | Trip CP against extended CPA, fuel, water, BP, cargo hand-off; Axis coastal ships; SGSUs; prisoners; naval troop transport | 10, 06, 08 |
| V.K | Rail | Tons or SP by direction; closed stage of the month | 10, 02 |
| V.L | Repair | Towing CP; repair supplies and odds | 05 |
| V.M | Patrol | Supply cost, survival and information odds | 04 |

### Closing

| Id | Step | What the app calculates | Domain |
| --- | --- | --- | --- |
| End of each OpS | Clean-up | Rest recovery (+5 toward 0) **before** CP is cleared; Engaged and Reserve markers off; port recovery; stacking check | 01, 02, 10 |
| VIII | Strategic Air Recovery | Return and strategic maintenance | 08 |
| IX | End of GT | Scenario end, victory test | 11 |

### Rules about order that the engine must respect

1. Rest recovery is tested before CP is reset.

2. Combat CP and the DP they cause apply before the Morale roll of that assault.

3. Anti-Armor losses come off before Close Assault strengths are totalled.
   Barrage results apply together after all barrages.

4. Add all Raw points first, divide by 10 once.

5. Water is issued before movement, so the app must ask which vehicles will act.

6. Weekly evaporation comes after stores and Pasta water are issued (*default*).

7. CP counts through both players' halves of the stage. Keep own-half and
   enemy-half totals apart, because the 150% limit reads only the first
   (*default*).

8. Convoy tonnage is known one GT ahead but RPs are scheduled two GTs ahead.
   Show such plans as provisional.

---

## 2. Unified data model

Two kinds of data, kept strictly apart:

- **Reference data**: read-only, generated from `data/`, versioned. Null stays
  null and must be handled, never treated as 0.

- **Game state**: everything that changes. It is the result of replaying an
  append-only list of events.

### 2.1 Core records

| Entity | Main fields | Defining cases |
| --- | --- | --- |
| **Game** | scenario, modules, GT, OpS, phase id, loop number, initiative holder, Player A, weather by map section, rulings, reference data version | 5.2, 33.0, 48.0, 7.1, 29.1, 59-64 |
| **Side view** | side, what the opponent may see | 3.6 |
| **Event** | id, GT, OpS, phase, actor, action type, inputs, dice, computed breakdown, state changes, note, undone-by | - (replaces pencil and eraser) |
| **Ruling** | key, chosen option, source cases, date changed | section 6 |

### 2.2 Land

| Entity | Main fields | Defining cases |
| --- | --- | --- |
| **Unit** (one per counter) | key, name, side, nationality, type, size, ID code, is-HQ, engineering, hex or box, status (not arrived, in play, withdrawn, eliminated, captured) | 3.2-3.4, 4.2, 4.45 |
| - organization | assigned parent, attached parent, slot, substitute flag, may-not-be-reassigned flag, garrison hex | 3.1, 19.1-19.6, 9.16 |
| - strength | list of **TOE groups** | 3.5, 4.46 |
| - condition | Cohesion, Basic Morale now and maximum, training progress | 6.2, 17.1, 17.3 |
| - this stage | CP own half, CP enemy half, movement CP, BP, last breakdown column, Reserve status, released from, assaults since release, Contact, Engaged, pinned by barrage (segment) or bombing (stage), working or training, gun position, rail/air/sea moved | 6.14, 8.17, 21.25-21.26, 18.2, 8.6, 12.44, 41.9, 24.12, 12.1 |
| - supply | fuel in tanks, ammunition carried, water issued, consecutive GTs without stores, consecutive OpS without water, half rations, Pasta received | 49.14, 50.17, 51.2, 52.5, 52.6 |
| **TOE group** | weapon type or "own", count, maximum, starting count, upgrade flags, added anti-tank guns | 4.46-4.49, 19.6, 19.8, 19.9, 20.5, 20.77 |
| **Truck group** | line (1, 2, 3), light/medium/heavy, attached unit or hex, loads, CP, BP, loaded off-map this stage | 53.1, 53.2, 54.2 |
| **Cargo move** | load, CP already used, cap (CPA of the first truck this stage) | 53.25 |
| **Hex stock** | hex, kind (dump, dummy, non-dump, air facility, unlimited), ammo, fuel, stores, water, owner, just captured | 54.1, 57.0, 36.17 |
| **Hex works** | fortification now and original, minefield (owner, real, revealed), road, track, rail and pipeline state, repair facility | 24-26, 52.2, 22.3 |
| **Well** | type, normal/depleted/poisoned, who knows | 52.1 |
| **Vehicle marker** | broken down, destroyed or abandoned; hex, type, nationality, points, cargo, towed, repair tried | 14.4, 21.4, 22, 53.3 |
| **RP lot** | class, type, points, assigned unit, place, training stages | 20.2-20.4 |
| **Project** | type, hex, workers, start, stages counted, supplies spent, finish | 24.1 |
| **Production plan** | item, points, planning GT, arrival GT and OpS, tonnage | 20.6, 20.7 |
| **Withdrawal** | unit, due date, required strength, trucks actually taken, return date | 20.8, 20.9 |
| **Prisoners** | hex, points by nationality, guards and their unit, camp; escapees and return date | 28 |

### 2.3 Sea, ports and special units

| Entity | Main fields | Defining cases |
| --- | --- | --- |
| **Port** | owner, bomb damage, blocks, mines, San Giorgio (four separate reductions), tons and SP used this stage | 55, 30.5 |
| **Axis convoy** | lane, sailing GT, arrival OpS, cargo, losses | 56.1-56.2, 41.6 |
| **Coastal ship** | place, cargo type and amount, CP | 56.3 |
| **Warship** | gun damage, place, stages at sea, stages owed in port, repair progress, fired | 30 |
| **Railway** | railhead, control by hex, use by direction, closed stage this month, Axis rolling stock | 8.7, 54.3-54.4 |
| **Raider** | hidden hex, CP, weekly supply and water, raids, return date | 27 |
| **Leader** (Rommel) | hex, in Germany, penalty expiry, units with him since the stage began | 31 |

### 2.4 Air

| Entity | Main fields | Defining cases |
| --- | --- | --- |
| **Air facility** | type, hex or box, printed and current level, owner, stock | 36, 44.1 |
| **Squadron** (SGSU) | id, nationality, class, facility, CP used, upkeep paid | 35 |
| **Plane group** | type, load row, count, fueled, refitted, guns armed, bombs loaded, reserve, strategic, repair until | 34, 38 |
| **Pilot** | rating, squadron, trained type, unavailable until | 40.1 |
| **Mission** | type, planes, base, target, day or night, path, state | 39 |

### 2.5 Derived, never stored as truth

Effective CPA, motorized or not, Raw and Actual strengths, effective SP, shell
status, ZOC, truck balance, port capacity, days of supply. Store them only
inside an event, as the record of what was shown when it was committed.

### 2.6 Conventions

- **OpS index** = `3 x (GT - 1) + OpS`. Use it for every delay.

- **Hex** = map letter plus four digits. Overlap rows give one hex two names
  (4.1), so normalize on input.

- **Numbers.** CP are multiples of 1/2; under a track they can be 1/4 (half of a
  half-point cost), so use exact fractions, not floats. Percent 33 on the
  breakdown table means one third.

- **Dice.** Each roll is either entered by the player or rolled by the app, and
  stored. In a "sequential" roll the tens die is the physically larger die, not
  the higher number.

- **Overrides.** Any rating or stock can be edited by hand, with a note.
  Misprints and house rules need this from day one.

- **Terrain.** There is no digital map. The player enters terrain step by step,
  and the app saves named routes ("Mersa Matruh to Sidi Barrani by road") for
  reuse.

### 2.7 Which file to load where copies exist

Several tables were transcribed twice. The checkers found the numbers equal
except where stated. The build step should load one and assert that the other
agrees.

| Table | Load | Note |
| --- | --- | --- |
| Sequence of play | 01 `sequence-of-play.json` | 09's version is a view of it |
| Truck characteristics 54.2 | 10 | Same as 02 |
| Terrain combat shifts 8.37 | 03 `8.37-combat-shifts.json` | 02's copy for movement, breakdown and stacking only |
| Weather effects | 06 `29-weather-effects.json` | 02 is an extract |
| Training 17.6 | 05 | Separates tank and recce |
| Formation and attachment 19.31-19.33, 19.5 | 04 | Covers all three nationalities |
| Commonwealth schedule 4.43a | 05 for the structured `units`; 12 for transport values and trucks meant for a named unit | They differ on 28/2 trucks: ruling DATA-1 |
| Axis schedule 4.43b | 13 | Has the schedule-against-OA conflict file beside it |
| Axis pool 20.66 | 13 | Item names match the weapon charts |
| Commonwealth production 20.78 | 05 | Item names differ from 12 |
| Breakdown ratings 21.14 | The weapon charts (12, 13) by type; 05 for trucks and recce | |
| Log sheet fields | 14 | 09 and 10 are partial |
| Flak shift 46.4 | none | `46.4-flak-adjustment-superseded.json` is known wrong. Do not load |

**Keys.** Commonwealth units use `unit_key`. Axis units have none: the scenario
files point to them as `sheet|name`. We checked that this is unique across all
556 Axis rows; use it as the key. In the Italian file, skip rows of type
`attached_cross_reference` (13) and `group_heading` (6), or units will be
created twice. Scenario references resolve except 15 deliberate nulls and the
headquarters of Cirene and Marmarica, which live in
`4.45-missing-italian-divisions.json`.

---

## 3. Calculation dependency graph

Arrows read "is needed by". Round nodes are inputs, boxes are calculations.

```mermaid
flowchart TD
  UD([Unit and weapon data]) --> PROF[Unit profile: ratings per TOE group]
  TOE([TOE groups]) --> PROF
  TR([Truck groups]) --> MOT[Motorized?]
  TOE --> MOT
  PROF --> CPA[Effective CPA]
  MOT --> CPA
  ORG([Attachment tree]) --> CPA
  ORG --> SPS[Stacking Points and shells]
  TOE --> SPS

  RTE([Route and terrain]) --> PATH[Path CP and BP]
  WX([Weather]) --> PATH
  MOT --> PATH
  SPS --> PATH
  ZOC[Zone of Control] --> PATH
  CPA --> LEDGER[CP ledger and limits]
  PATH --> LEDGER
  LEDGER --> DP[DP and Cohesion]
  PATH --> FUEL[Fuel need]
  PROF --> FUEL
  FUEL --> SUPPLY[Hex supply balance]
  STOCK([Hex stocks and loads]) --> SUPPLY
  LEDGER --> WATER[Water need]
  WX --> WATER
  WATER --> SUPPLY
  TOE --> STORES[Weekly stores]
  STORES --> SUPPLY
  SUPPLY --> SHORT[Shortage effects]
  SHORT --> LEDGER
  SHORT --> DP
  SHORT --> ZOC
  EVAP[Evaporation] --> STOCK
  WX --> EVAP

  PATH --> BRK[Breakdown]
  PROF --> BRK
  WX --> BRK
  BRK --> TOE
  BRK --> REPAIR[Repair]
  SUPPLY --> REPAIR
  REPAIR --> RPS[Replacement Points]

  PROF --> RAW[Raw and Actual strength]
  RAW --> ZOC
  SPS --> ZOC
  RAW --> BAR[Barrage]
  RAW --> AA[Anti-Armor]
  RTE --> BAR
  RTE --> AA
  AA --> CA[Close Assault]
  BAR --> CA
  RAW --> CA
  RTE --> CA
  SPS --> CA
  DP --> MOR[Morale]
  SPS --> MOR
  MOR --> CA
  LEDGER --> CA
  BAR --> AMMO[Ammunition need]
  AA --> AMMO
  CA --> AMMO
  AMMO --> SUPPLY
  CA --> LOSS[Losses, prisoners, retreat]
  LOSS --> TOE
  LOSS --> DP

  TR --> TRIP[Truck convoy trip]
  RTE --> TRIP
  TRIP --> FUEL
  TRIP --> STOCK
  PORT[Port capacity] --> CONV[Axis convoy plan]
  PROD[Replacement planning] --> CONV
  CONV --> CBOMB[Convoy attack]
  CBOMB --> STOCK
  RPS --> TOE
  PROD --> RPS

  SQ([Squadrons and planes]) --> RNG[Range and readiness]
  WX --> RNG
  SUPPLY --> RNG
  RNG --> AIR[Air combat and flak]
  RAW --> FLAK[AA points]
  FLAK --> AIR
  AIR --> BOMB[Bombing and strafing]
  BOMB --> TOE
  BOMB --> STOCK
  BOMB --> PORT
  AIR --> CBOMB
  RNG --> MAINT[Aircraft maintenance]
  MAINT --> SUPPLY
```

The loops are real (losses change strength, shortage limits movement) but each
passes through a commit. Within one what-if the graph is evaluated once, top to
bottom, on a copy of the state.

**Build order this implies:** unit profile, trucks and motorization, CPA; then
path, ledger, fuel, supply balance; then breakdown; then strengths and ZOC; then
combat. Air and convoys hang off the supply balance and can come later.

---

## 4. What to automate first

### 4.1 Ranking by effort x frequency

*Judgement*, not measured. Effort 1-5 is lookups, arithmetic and records touched
for one instance by hand. Frequency 1-5 is how often it occurs in a typical
Operations Stage of a mid-size scenario.

| # | Calculation | Effort | Freq. | Score | Why it hurts |
| --- | --- | --- | --- | --- | --- |
| 1 | Movement of a stack: CP, limits, DP, BP, fuel by vehicle type | 4 | 5 | 20 | Every moving stack, every segment, both halves; five records each time |
| 2 | Supply held against supply needed, by hex and by truck | 4 | 5 | 20 | Touches everything; totals hide distance |
| 3 | Effective CPA and Raw/Actual totals of mixed formations | 4 | 4 | 16 | Slowest unit rules; redo after each loss or attachment |
| 4 | Truck convoy trips: capacity, CP, own fuel, water, hand-off | 4 | 4 | 16 | 53.25 is very easy to get wrong |
| 5 | Close Assault, end to end | 5 | 3 | 15 | About ten shifts, two Morale rolls, losses by Raw then TOE, guns apart |
| 6 | Water for the stage | 3 | 4 | 12 | Every infantry unit, vehicle and truck point; doubled when hot |
| 7 | Breakdown checks by group | 3 | 4 | 12 | Separate groups, several shifts, spread losses |
| 8 | Ready, refuel, rearm, refit aircraft | 3 | 4 | 12 | Per plane and per squadron |
| 9 | Air combat and flak | 4 | 3 | 12 | Many match-ups, both sides' ratings |
| 10 | Barrage and Anti-Armor | 3 | 3 | 9 | Column and damage allocation |
| 11 | Weekly stores and evaporation | 4 | 2 | 8 | Every dump and truck load on the map |
| 12 | Attachment and assignment legality | 4 | 2 | 8 | Slots, substitutes, extras, nesting |
| 13 | Repair | 3 | 2 | 6 | |
| 14 | Arrivals and withdrawals | 5 | 1 | 5 | Five charts chained for each new formation |
| 15 | Axis convoy and replacement planning | 4 | 1 | 4 | Two horizons, three caps, tonnage and port limits |
| 16 | Patrols | 2 | 2 | 4 | |
| 17 | Construction | 3 | 1 | 3 | |
| 18 | Scenario set-up | 5 | once | - | Hours by hand, one time only |

Items 1, 2 and 3, and parts of water and breakdown, share the same inputs. That
is the MVP.

### 4.2 MVP: "Plan a move"

One sentence: *pick a stack, describe where it is going, see the full cost and
the risks, commit, and have every record updated.*

#### In

1. Create a game: scenario start date, one side, rulings at their defaults.

2. Build a roster by picking units from the OA data, or a whole formation at
   once. Ratings fill in from the characteristics charts. Every value can be
   overridden.

3. Place units and set attachments, First Line trucks, Cohesion, and hex stocks
   of the four supplies.

4. Set weather by map section.

5. **Move planner.** Choose units; enter the route as steps (terrain, hexside,
   road or track, minefield, enemy ZOC) or reuse a saved route. Output:

   - CP by step, total, CPA left, DP, projected Cohesion and any threshold crossed;

   - the applicable ceiling and why;

   - fuel by vehicle type, where it can be drawn, shortfall, and how far the fuel would go;

   - water needed and issued;

   - BP, breakdown column, odds and expected loss for each group;

   - every illegal step with its case number.

6. Compare two alternatives side by side (by road or across country; with or
   without the slow unit).

7. Commit. Resolve breakdown with entered or rolled dice. State and log update
   together. Undo works.

8. End the Operations Stage: rest recovery, then reset.

9. Every number expands into its working, with case references.

10. Save, load, export and import a game as one file.

**Out of the MVP:** combat, convoy trucks, weekly stores, air, chat, automatic
scenario set-up, organization legality (warn only), Reaction by the other side
beyond recording CP.

**First data to support:** all counters in files 12 and 13, since the MVP lets
the player add any of them. Test the flow on scenario group 61 (*default*). It
is the smallest list of set-up rows and does not need the three Italian
divisions whose sheets were never printed.

#### Acceptance tests

| Test | Expected |
| --- | --- |
| 10 TOE of Crusader Mk.I (CPA 25, fuel 3, BAR 1R), normal weather: two road hexes, a ridge into Rough, then Clear | CP 0.5 + 0.5 + 8 + 2 = 11. No DP. Fuel 10 x 3 x 3 = 90. Water 10. BP 15, column 11-20 shifted to 21-30. No loss 12 in 36, expected loss 1.19 TOE |
| Same, hot weather | Water 20. Column 31-40. No loss 9 in 36, expected loss 1.44 |
| 6.14: CPA 8, three Clear hexes in Retreat Before Assault | 6 CP, 2 left |
| 6.22: CPA 8, Cohesion -2, spends 5 then 5 | 2 DP, Cohesion -4 |
| 8.17: CPA 10 on foot plans 16 CP in its own half | Refused at 15 |
| 49.13: 1 TOE at rate 4 moves 12 CP | 12 fuel |
| 21.34: 30 trucks, 35 BP, hot, roll 33 | 3 lost |
| 21.34: 20 Crusader I, column 51-60 after shifts, roll 61 | 7 lost |
| 8.95: 4 light, 2 medium, 1 heavy truck points | Carry 6 infantry TOE |
| Commit then undo | State identical to before |

The first two rows are ours, computed from the data files; the rest are printed
examples.

### 4.3 Later milestones

Each one is usable by itself. The printed examples in each domain file are its
tests.

| # | Milestone | Adds | Domains |
| --- | --- | --- | --- |
| M2 | **Supply week** | Weekly stores, Pasta, evaporation, water draws, shortages, dumps, Second and Third Line trips, hand-off, rail, forecast by hex | 09, 10 |
| M3 | **Combat** | ZOC and must-attack list, barrage, Anti-Armor, Close Assault with full odds, ammunition, losses, prisoners, Retreat Before Assault, Reaction, Reserve, patrols | 03, 04 |
| M4 | **Claude chat** (dropped: the user does not want one) | Plain-language requests turned into the same plans the forms make. See 4.4 | all built so far |
| M5 | **Force management** | Arrivals, withdrawals, assignment legality, training, replacements, production, repair, construction, one-click set-up of groups 60-63 | 04, 05, 06, 11-13 |
| M6 | **Sea supply** | Ports, Axis convoys, coastal ships, naval transport, warships | 10, 06 |
| M7 | **Air** | Facilities, squadrons, maintenance, missions, air combat, flak, bombing, convoy attack, Malta | 08 |
| M8 | **Whole campaign** | Raiders, SAS, Layforce, Rommel raid, Chariot Raid, escapees, victory scoring, printable log sheets | 06, 11, 14 |

M6 before M7 because convoy attack needs convoys. Swap M5 and M3 if the players
are about to start a scenario rather than continue one.

### 4.4 Technical input

- **Engine first.** Pure functions: `(reference, state, rulings, plan) -> result
  plus breakdown, warnings and events`. No screen code inside. Forms and chat call
  the same functions.

- **A plan is not a commit.** What-ifs run on a copy. Only the player's click
  commits.

- **Results are explained.** Each result is a list of lines: label, value,
  formula, case, ruling used.

- **Warnings have levels:** illegal (case number), allowed but costly, unknown
  data. The player can override an illegal move, and the log says so.

- **Chat.** Dropped; kept here only as the old design. Claude chooses an action
  type and fills its fields; the engine does all arithmetic. The chat shows the
  filled form for confirmation. It sees only the side in view. The app works
  fully without it. Keep the API key on the server, never in the page.

- **Hidden information (3.6).** Every query takes a side. Default to one side
  per game file.

- **Storage.** Local first: one database file per game, plus export. No account
  is needed for a table-top companion.

- **This computer** has Python 3.11 and 3.14 and the .NET 10 SDK. Node.js was
  not found, so a Node-based tool chain would need installing first. *Default*:
  a Python engine and small local server with a plain browser front end. The
  choice is open.

- **Copyright.** `data/` holds transcribed charts from a published game and is
  meant for people who own it. Keep the repository and any hosted copy private.

---

## 5. What-if queries

M = milestone that delivers it. "Uses" names the calculation in the domain file.

### Movement and fuel

| Question | Uses | M |
| --- | --- | --- |
| Can this stack get there this stage, and at what cost? | Path (02-1), CPA (01-4.1), ledger (01-4.2), limits | 1 |
| How far can it go with the fuel in this hex? | Greatest affordable CP (09, movement fuel) | 1 |
| What does the slowest unit cost me? What if I leave it behind? | CPA with and without, detach CP (19.43) | 1 |
| Road or cross-country? | Two paths compared: CP, fuel, BP | 1 |
| How many tanks will I lose on the way? | Breakdown odds (05-21) | 1 |
| If I push past CPA, what happens to Cohesion, and how long to recover? | DP, thresholds, `ceil(-level / 5)` rests | 1 |
| Can I motorize this battalion with these trucks? | Motorizing (02-4) | 1 |
| Can I still attack after moving? | Ledger plus combat CP (11.2), Reserve limits (18.2) | 1 for CP, 3 in full |
| Can my unit react to that move? | Reaction (02-10) | 3 |

### Supply

| Question | Uses | M |
| --- | --- | --- |
| Does each hex have enough for the week, and for how many stages? | Stores, water, fuel and ammunition need by hex (09, 14) | 2 |
| How many trucks do I need to bring 1000 fuel to this hex, and how much arrives? | Trucks for a load, convoy trip (10-53) | 2 |
| Can a second convoy take the load on this stage? | Cargo hand-off (53.25) | 2 |
| Who goes short if I do not resupply? | Shortage effects (51.2, 52.5, 49.4, 50.12) | 2 |
| How much will evaporate by GT n? | Evaporation, hot-weather odds (29.6) | 2 |
| What can the railway carry this stage? | Rail load (10-54.3) | 2 |
| Should I blow the dump? Is an extra third worth it? | Demolition odds (54.17) | 2 |
| Can I sustain an offensive of k stages? | Repeated fuel, ammunition, water and truck cycle | 2, 3 |

### Combat

| Question | Uses | M |
| --- | --- | --- |
| What are my odds against this hex? | Close Assault (03-15) over all dice, with both Morale rolls (17.4) | 3 |
| What if I barrage first, or commit fewer points? | Same, chained; Probe test (15.25) | 3 |
| What will it cost in CP, ammunition and expected losses? | 11.2, 50.2, 15.8 | 3 |
| Which hexes must I attack? Is a Holding Off barrage enough? | Obligation (02-9) | 3 |
| Do I exert a ZOC here? | ZOC (02-8) | 3 |
| Which tanks should I remove? | Damage allocation (14.4) | 3 |
| Stand or retreat before assault? | 13.2 path, against defending odds | 3 |
| Will they surrender? | 15.15, 15.88, 17.25, 17.26 | 3 |
| Is a patrol worth it? | Patrol odds (04-16) | 3 |

An opponent's strength is secret, so combat queries take the player's estimate
or a range.

### Forces

| Question | Uses | M |
| --- | --- | --- |
| What arrives or must leave in the next few turns, and can it get to Cairo in time? | Schedules (4.43), withdrawal readiness (05) | 5 |
| Is this attachment legal and what does it cost? | 04-19 | 5 |
| What do I need to rebuild this unit, and when could it be ready? | Conversion (20.3), planning lead, training (17.6), CP (19.68) | 5 |
| What can I plan this turn without breaking a cap? | Pool and production limits (20.66, 20.78) | 5 |
| When will this fort, minefield or road be done, and what does it need? | Construction (06-24) | 5 |
| Repair here or tow back? | Repair odds and cost (05-22) | 5 |
| When will this brigade be trained? | Training time (17.3) | 5 |

### Sea and air

| Question | Uses | M |
| --- | --- | --- |
| What should next week's convoy carry, and can the ports take it? | Convoy plan, port capacity (10-55, 10-56) | 6 |
| Can I ship this brigade into Tobruk, and what does that do to supply? | Naval transport (30.5) | 6 |
| Can these planes reach the target and come home? | Range (08-37) | 7 |
| What does it cost to ready this squadron, and how many will be ready? | Ready cost, refit odds (08-38) | 7 |
| How will this dogfight go? | Match-up (08-45) | 7 |
| What will this raid do after flak? | Flak, then bombing table (08-46, 08-41) | 7 |
| How much of the convoy survives? | Convoy missions (08-41.6), loss by cargo type | 7 |
| Is a Malta raid worth using up a level? | Raid force and losses (08-44) | 7 |
| Who is winning? | Victory (11) | 8 |

---

## 6. House rulings

Each ruling is a visible setting with a default. Changing one affects later
events only. "Ref" gives the domain file and its ambiguity number (03 has no
numbers). Wrong cross-references and settled misprints are left in the domain
files.

### 6.1 Ask the players first

These change results often, or block a milestone.

| Key | Question | Suggested default | M | Ref |
| --- | --- | --- | --- | --- |
| CP-1 | Is the 150% limit on foot units measured with CP spent in the enemy's half? | No, own half only (8.17) | 1 | 01-8, 02-9 |
| CP-2 | Half CP: round? | Never. Keep fractions; DP counts the exact excess | 1 | 02-8 |
| FUEL-1 | Fuel: round up to 5 CP, or prorate as the 1979 chart does? Per segment or per stage? | Round up, per Movement Segment. 49.13's example does so, and 49.16 pays when each segment starts | 1 | 02-16, 09-1 |
| MINE-1 | Entering an enemy minefield with Engineers: three rules, three costs | Motorized +4, foot +2, plus terrain. 26.24 and chart 6.3 agree on +4, and 23.21's total of 6 is +4 in Clear. On foot, 26.24's +4 would make Engineers useless, so use the chart | 1 | 01-3, 02-3, 06-1 |
| MINE-2 | Which engineers protect from mine losses? | Engineer battalions and Commonwealth HQs with engineers only | 1 | 06-2 |
| EVAP-1 | Evaporation: round the loss or the remainder? Which stock? | Loss rounded down, for each location and supply. Fuel tanks exempt | 2 | 09-2, 3, 4 |
| TRUCK-1 | Convoy trucks forced past their CPA: broken down or captured? | Broken down (53.22) | 2 | 01-12, 02-5, 10-7 |
| AMMO-1 | One unit without ammunition in an assaulted stack | It adds nothing; surrender only if *all* defenders lack ammunition (15.15) | 3 | 03-Q1, 09-9 |
| CRT-1 | Close Assault table, defender at +2, dice 34-36: no result printed | 10%. The next range starts exactly at 41, so the 10% range most likely ran to 36 | 3 | 03 |
| CRT-2 | Morale table, Cohesion -4, dice 56: no result printed | -2, like 42-55 | 3 | 04-8 |
| CA-1 | Do withheld defenders count in the loss base? | Only in an Overrun (15.83b) | 3 | 03-Q3 |
| AT-1 | Does the firer's own terrain weaken its Anti-Armor fire? | No (14.32). The printed example implies yes | 3 | 03 |
| COH-1 | An average ending in .5 | Away from zero | 3 | 01-7, 04-6 |
| PORT-1 | Tobruk's port starts at 7, but its maximum is 5 and San Giorgio takes 3 | Groups 60 and 61: 2 of 5. Group 63: 5 of 5 | 6 | 10-1, 11-4 |
| UNIT-1 | Sirte, Cirene and Marmarica have no printed ratings. Two start on the map on GT 1 | Leave blank and require entry. Offer "copy Sabratha" as a marked house rule | 5; group 60 | 13-1 |
| AIR-1 | Planes named in groups 62 and 63 but absent from the charts | No default is safe. The player picks a stand-in for each | 7 | 08-20 |

### 6.2 Movement, CP and stacking

| Key | Question | Suggested default | Ref |
| --- | --- | --- | --- |
| CP-3 | 150% of an odd CPA | Round down | 01-9 |
| CP-4 | Defender's refund when the final differential is -4 or worse | 1 CP only if neither barraged nor barraging; restore the DP; no refund against a Probe beyond 15.96, which makes it 0 | 01-4, 5 |
| CP-5 | Phasing unit that Probes and is barraged | 3, the higher cost | 01-6, 03 |
| CP-6 | Odd TOE when absorbing replacements | Round CP up | 01-10, 04-13, 05 |
| MOVE-1 | Track cost: 1 CP (8.46) or half terrain (8.37 correction) | Half terrain | 02-1 |
| MOVE-2 | Vehicles at an escarpment on a road | Never up. Down as on a track | 02-2 |
| MOVE-3 | Road over a wadi in rain | +2 CP and 1/2 BP (8.41, the specific case). Other road hexes cost as track | 02-10 |
| MOVE-4 | Sandstorm doubling | Terrain and hexside costs double; minefield and Break Off costs do not | 02-11 |
| MOVE-5 | Do convoys share the 5-point road limit? | Yes (9.29) | 02-12 |
| MOVE-6 | Off-map travel for CPA 21-24; for convoy trucks | Use the 15-20 column. Convoy trucks use extended CPA | 02-13, 10-8 |
| MOVE-7 | A unit that can neither attack nor barrage | 3 hexes and 3 DP (10.36). If terrain alone prevents it, 1 hex (15.34) | 02-7 |
| MOVE-8 | May SGSUs react? | Yes if able (35.12) | 02-6 |
| MOVE-9 | Truck points to move anti-aircraft guns | "0+" guns: 1 medium or heavy per TOE (6.17). Others: chart 54.2 | 01-16, 02-4 |
| ROM-1 | Rommel's "12" | Sum of two dice, rolled before initiative | 01-13, 06-19 |
| INIT-1 | First initiative in 62.7 and 63.6 | Holds for the whole first GT | 01-15 |
| RES-1 | Does Reserve I's free hex cost CP? Must held units attack? | Charge the CP. Warn about obligations | 04-10 |

### 6.3 Combat, morale and patrols

| Key | Question | Suggested default | Ref |
| --- | --- | --- | --- |
| CA-2 | Recce Probe losses "reduced by 10%" | Raw loss x 0.9, then round | 03-Q2 |
| CA-3 | 30% test: which losses, which base? | TOE lost in the assault, including extra loss for not retreating, over TOE committed. Anti-Armor losses excluded | 01-11, 03 |
| CA-4 | Low strengths: one side under 5 Raw, both under 10 | Use Raw for both | 03 |
| CA-5 | Does 2-to-1 apply against 0 Raw? | Yes, except under 15.54 and 15.56 | 03 |
| CA-6 | Combined Arms with several assaulting hexes | Count, round and cap per hex | 03 |
| CA-7 | Level 2 fortification in Close Assault: 3 columns (chart) or 2 (example) | 3 | 02-17, 03 |
| CA-8 | Size shift: do withheld or Anti-Armor points count? | All TOE taking part in combat in the hex; withheld do not | 03 |
| CA-9 | Attacker's rounding in an Overrun | Up | 03 |
| CA-10 | Minefield shift in Anti-Armor | Adds to terrain | 03 |
| MOR-1 | Unit attached elsewhere or alone | Its own printed Morale | 04-5 |
| MOR-2 | 3-to-1 surrender test | Defender only; current rating | 04-7 |
| PAT-1 | When are patrols barred? | If the phasing player made an Anti-Armor or Close Assault attack this stage | 01-2, 04-1 |
| PAT-2 | Scope of the 2-point and 3-point limits | Per phase, for each origin and each target | 04-2 |
| PAT-3 | "1/1" result on a single point; what a captured point yields | Killed. Otherwise a Prisoner Point; the player enters truck losses | 04-3, 4 |

### 6.4 Supply, trucks and ports

| Key | Question | Suggested default | Ref |
| --- | --- | --- | --- |
| AMMO-2 | Infantry's 1 ammunition: close assault only? Recce without armor? | Close assault only; Anti-Armor 3, AA 2. Such recce pay 1 | 09-6, 7 |
| AMMO-3 | How much ammunition does a unit carry itself? | Highest single rate x TOE | 09-8 |
| STORE-1 | HQ and Engineers: 1 per unit? Do trucks eat? | Per unit, plus 4 per weapon TOE assigned. Trucks do not | 09-11, 12 |
| STORE-2 | Attrition base and rounding; do half rations count as shortage? | Per unit, current TOE, .5 up. No | 09-14, 15, 16 |
| STORE-3 | Prisoners, uneven numbers | Round up per hex | 09-13 |
| WATER-1 | Does defending trigger vehicle water? | Yes, any CP | 09-23 |
| WATER-2 | Water for HQs and Engineers without vehicles | None, with a reminder | 09-19 |
| WATER-3 | Pasta in hot weather; evaporation before or after issue | Not doubled; after | 09-5, 20 |
| WATER-4 | Repeat draws; water beyond what can be carried | Allowed; store in a dump up to its limit, rest lost | 09-21, 22 |
| WATER-5 | Pipeline: one hex per stage per side or per unit? Axis use of rail water | Per side. Only in group 63 | 09-24, 25 |
| CAPT-1 | Captured stores rounding; share of captured water | Down; ask each time | 09-17, 18 |
| DUMP-1 | Demolition rounding; "total points" | CP and supplies up; all four supplies added | 10-12 |
| DUMP-2 | Off-map boxes as dumps | Yes for the four large boxes | 02-14, 10-13 |
| RAIL-1 | Axis rail | One direction per stage, with Commonwealth caps and monthly closure | 10-14 |
| PORT-2 | Port limit per GT or per stage? | Per stage | 10-2 |
| PORT-3 | Effect of troops on tonnage | -10% per whole SP landed, on the already reduced figure; SP limits and "1/3" round up | 10-3, 4, 6 |
| PORT-4 | Pool replacements and that cut | Infantry points count 1/5 SP; others use the SP limit without cutting tonnage | 10-5 |
| PORT-5 | Clearing air-laid mines | Die roll, no supplies (55.27) | 10-9 |
| CONV-1 | Cancelled convoy with RPs; flak fraction; GT 111 level | Back to the pool; round down; player enters it | 10-15, 16, 17 |
| COAST-1 | When coastal ships move; do loads count in the 50 CP? | Axis in V.J, Commonwealth in V.C.7. Yes | 10-10, 11 |
| CW-1 | Is Alexandria an unlimited source? | Yes, always | 10-18 |

### 6.5 Forces, breakdown, construction and special units

| Key | Question | Suggested default | Ref |
| --- | --- | --- | --- |
| PROD-1 | Which GT picks the production column? | Month of arrival (20.72) | 05-1, 12-8 |
| PROD-2 | Truck and infantry rolls | One set per arrival GT | 05-2 |
| ARR-1 | Schedule, OA sheet and track disagree on dates | Follow the schedule. Use the OA date only for units the schedule omits (146 Fld, 27 LAA) | 05-11, 12-2, 3, 4, 13-7 |
| ORG-1 | 67% test for anti-tank batteries: exact? each unit? from when? | Exact 67%, each unit; any time, with a warning before GT 75 | 04-15, 13-9 |
| ORG-2 | Fractions of a battalion from companies | Round up after the two free ones | 04-12 |
| ORG-3 | Recreating eliminated 1-2 TOE units | Allowed only for those; flagged | 04-14, 13-15 |
| ORG-4 | A battalion pulled out under 19.26 | Checked at the end of the segment | 04-11 |
| TRAIN-1 | Interrupted training or construction | Only that stage is lost. Fortifications need an unbroken run | 04-9, 06-5 |
| TRAIN-2 | Do training RPs need an instructor? | No | 05-4 |
| UP-1 | One tank point upgrades a recce unit or one TOE? | One TOE (12 and 13 read it so) | 05-3 |
| BRK-1 | Single-TOE rule when several units roll together | Apply to the rolling group | 05-7 |
| REP-1 | Repair percentage of what? | Points paid for | 05-6 |
| REP-2 | Single-TOE exception at a Major Facility; 22.34 on destroyed tanks | As the chart prints: not marked, not applied | 05-5, 12 |
| REP-3 | Is Tobruk a Major Facility in the 1940 start? | Follow the scenario: temporary | 05-9 |
| CON-1 | Start work in a storm; hot-weather water | Not allowed; 10 per hot stage | 06-6, 7 |
| CON-2 | Two engineer units in one hex; 1st South African Road unit | Each does its full amount; treat as a battalion, 3 hexes | 06-8, 23 |
| CON-3 | Which HQs build airfields and lay mines? | Commonwealth HQs with engineers | 06-3, 4 |
| RAID-1 | Natural 6 against an unguarded dump; pipeline limit | Raider survives; limit per raider per stage | 06-9, 20 |
| RAID-2 | Layforce sailing cost; SAS percentage | Round both up | 06-10, 11 |
| SHIP-1 | Ajax; shore fire at 2 hexes; port time after firing | Light cruiser 3/6; the adjacent hex at half; two stages in all | 06-13, 14, 15 |
| SHIP-2 | San Giorgio against ships and land | Not halved; may fire on adjacent land hexes (30.17) | 06-21, 13-14 |
| SHIP-3 | Group 60 fleet list | Use 30.6 | 06-18 |

### 6.6 Air

| Key | Question | Suggested default | Ref |
| --- | --- | --- | --- |
| AIR-2 | Kill range at +2: 11-16 (table) or 11-22 (example) | Table | 08-1 |
| AIR-3 | Refit modifier by plane or by SGSU nationality | Plane | 08-2 |
| AIR-4 | African-based CAP over convoys | Commonwealth yes, Axis no | 08-3 |
| AIR-5 | Flak against suppressing fighters | No | 08-4 |
| AIR-6 | Abort test direction | May abort if at most 10 worse | 08-5 |
| AIR-7 | Bf 110 maneuver | 30 by day, 32 by night | 08-6 |
| AIR-8 | Flak density count | Bombers and transports in the target group | 08-7 |
| AIR-9 | Bombing armor: subtract 1 and double cost? | Both | 08-8 |
| AIR-10 | Who strafes armored non-tanks? | Hurricane IID only | 08-10 |
| AIR-11 | Pilot recovery time | 3 stages | 08-12 |
| AIR-12 | Malta: 10% cap, percentages, Africa cap, loss share | Down; down; total of both parts; per type | 08-13 to 16 |
| AIR-13 | January 1941 Commonwealth planes: 59 (rulebook) or 57 (1979 schedule) | 59 | 08-24 |
| AIR-14 | Bf 110 bomber row has no bombing capability | Let it bomb by day | 08-19, 13-18 |
| AIR-15 | Intrinsic flak of strips; capacity of Axis boxes | 1 point each; unlimited | 08-17, 18 |
| AIR-16 | Chart 6.3 charges an SGSU 10 CP to ready planes; the 2021 rules in 38.0 do not mention it | Charge it, and ask. **New: file 08 does not list this** | 01 data `ready_planes` |

### 6.7 Unit data and scenarios

| Key | Question | Suggested default | Ref |
| --- | --- | --- | --- |
| DATA-1 | 28/2 trucks for 42 RTR, printed "4M 64 2" | 4 medium. File 05 stores this, file 12 stores null | 05-10, 12-1 |
| DATA-2 | 5cm Pak 38 Close Assault, printed "1½1" | 1/1 | 13-4 |
| DATA-3 | 362 Artillery Battery: code x or w | w | 13-3 |
| DATA-4 | Nine Italian tank battalions with no ID code; I/155's gun | Player chooses when the unit enters play | 13-2, 5 |
| DATA-5 | Upgradable German recce code: gg or ff | ff | 05, 13-8 |
| DATA-6 | Artillery codes print CPA 20 but the guns are 15 | Slowest weapon | 12-7 |
| DATA-7 | Central India Horse code; which codes take anti-tank guns | ll; those with 1/2 or 2/2 | 12-5, 6 |
| DATA-8 | 9th Australian HQ: engineers? | No (counter erratum) | 06, 12 |
| SCEN-1 | Units in play by the OA sheets but missing from groups 62 and 63 | Absent, with manual add | 11-1 |
| SCEN-2 | Misprinted hexes: 12th Bersaglieri, 200th Rifle, Amiriya | D3133; player places it; E3212 | 11-3, 15 |
| SCEN-3 | 61.38 releases | Three separate limits; "released" means leaving the city hexes | 11-5, 6 |
| SCEN-4 | II/8 Panzer's two unknown tank models; number of Axis strips | Player picks; 8 | 11-11, 12 |
| SCEN-5 | Ties and zero scores in victory | No victory on a tie; zero against points is Smashing | 11 |
| SCEN-6 | Garrison becomes Selby Force | GT 12 OpS 2 | 12-10, 14-4 |

The domain files hold a few narrower items that need no setting before their
milestone.

---

## 7. Data status

**Overall:** 198 JSON files, all of which parse. Each domain was read once by an
author and once by a checker. No page of either source was physically illegible:
the gaps are misprints, omissions in the game itself, or material not yet
transcribed.

### 7.1 Not in any source we have

| Item | Effect | Blocks |
| --- | --- | --- |
| OA sheets for Sirte, Cirene, Marmarica | 41 units with no ID code, Morale or TOE. The 2021 Land book (p.10) says "See below" but nothing follows. It adds that they are gone by February 1941 | Group 60 scenarios and the full campaign |
| Chart 20.67, Axis Replacement Point Type Limitations | Any limits it held are unknown. The Max columns of 20.66 may cover it | Axis planning, slightly |
| Ratings for planes named in 62 and 63 | See AIR-1 | Air set-up for those groups |
| Air facility supply for the Commonwealth in 63 | Not printed | Air set-up for 63 |
| Raider's weekly water amount (27.35) | Not printed | Nothing much |
| Hex map | Terrain, roads, hexsides. By design the player enters them | - |

For the first two we also looked at every page image of the three 2021 books and
at scan pages 145-178 (the Axis charts) as thumbnails, because earlier checks
were text searches. Neither is there. A reader with the original boxed charts,
or the publisher's later errata, may be able to supply them.

### 7.2 Null or doubtful cells

| Item | File | State |
| --- | --- | --- |
| 15.79 defender +2, dice 34-36 | 03 | null; CRT-1 |
| 15.79 retreat cells in the -11 column | 03 | Hidden by labels; stored as no retreat |
| 17.4 Cohesion -4, dice 56 | 04 | Unassigned; CRT-2 |
| 5cm Pak 38 Close Assault | 13 | null |
| Nine Italian tank battalions' ID codes; I/155 weapon | 13 | null |
| Marder III BAR 0 | 13, 05 | Derived from the corrected row, not read directly |
| 42 RTR trucks, 28/2 | 05 and 12 | The two files differ |
| January 1942 Italian BR20 count, printed "B" | 08 | null |
| January 1941 Commonwealth planes | 12 | File has 57; AIR-13 says 59. Needs an override at load |
| II/8 Panzer models, Axis landing strips, 200th Rifle hex, one truck group's maps, second III/220 | 11 | null |
| Convoy level for GT 111 | 10 | No chart entry |
| 54.5 last Stacking Point row | 10 | Number missing in print |
| Deghelia training hex | 04 | null; may be Dekheila E3512 |
| 4.43a, 4/3, 3rd Hussars' parent | 05 | Read as 7th; could be another character |
| 4.43b, 68/2, I/722 battery | 05, 13 | Counter says I/772 |

Some units start over their maximum TOE exactly as printed. Accept them; do not
"correct" them.

### 7.3 Transcribed but checked by one reading only

- By eye only, with no second transcription: 6.3, 7.2, 8.37, 8.89, 9.4, 12.6,
  15.53, 15.89, 54.2, important locations.

- About 150 of 169 rows of 4.43a in file 05 were checked by agreement with file
  12 rather than against the page. The checker of file 12 did read all 169 rows.

- Commonwealth counters (sections 5-8) were not compared with the roster. The
  unit file holds no Commonwealth Stacking Points; derive them from 9.4 and
  19.31.

- Blackshirt headquarters Stacking Points are hard to read.

- Scenario unit links resolve, but not every link was reopened to confirm it
  names the right counter.

- `turn-track-events.json`: some `rule_agrees` flags were not traced.

- `16-patrol-odds-derived.json` was spot-checked. Recompute it in the engine.

- Map-based hexes were not checked against the map.

- Text differences between the 1979 rules and the 2021 books were recorded where
  found, not by a line-by-line comparison. The 2021 text is the one used, so
  this affects history, not results.

### 7.4 Work needed before use

| Task | For |
| --- | --- |
| Build step: load once, normalize field names, assert duplicates agree, fail on unknown null | M1 |
| Link the schedule's display names to unit keys (05 and 12 to the rosters) | M5 |
| Expand "all German units due before GT 26 OpS 3" for group 61 from the schedule | M5 |
| Derive Commonwealth Stacking Points | M1 for road limits, M3 for combat |
| Decide AIR-16 (10 CP to ready planes) and add it to file 08 | M7 |

### 7.5 Printed examples that contradict the printed tables

Do not use these as tests. The tables and rule text win.

- Land p.27 combat example: barrage pins, one Anti-Armor result, and 33%
  prisoners.

- 15.35: Level 2 fortification at 2 columns.

- 45.21 example a.

- 15.64e: Commonwealth Morale +2 (the result given is right for +1).

- Chart 54.2 light truck note: prints 18 where its own terms give 10.

- 56.26: Alexandria to Cairo printed as 31; the other rows imply 26.
