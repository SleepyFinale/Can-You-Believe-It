# 05 Reinforcements, replacements, production, breakdown and repair (Sections 20-22)

Sources: **Land** = July 2021 Land rulebook (page). **Scan** = 1979 scan
(0-based index). Data files are in `data/05-reinforcement-breakdown-repair/`.
TOE = TOE Strength Point, RP = Replacement Point, BP = Breakdown Point, CP/CPA =
Capability Point (Allowance), GT = Game-Turn, OpS = Operations Stage.

## Data files

| File | Content |
| --- | --- |
| `4.43a-commonwealth-reinforcements.json` | Arrivals, withdrawals, returns, with trucks |
| `4.43b-axis-reinforcements.json` | Axis arrivals, with trucks |
| `20.3-replacement-conversion.json` | RP needed per TOE |
| `17.6-training.json` | OpS of training per RP type |
| `20.66a-axis-truck-production.json`, `20.66-german-production.json`, `20.66-italian-production.json` | Axis pool: totals, rate caps, dates, tonnage |
| `20.78A-commonwealth-trucks.json`, `20.78B-commonwealth-infantry.json`, `20.78C-commonwealth-production.json` | Commonwealth production |
| `21.14-breakdown-adjustment-ratings.json`, `21.38-breakdown-table.json` | Column shifts and the table |
| `22.8-broken-down-repair.json`, `22.44-destroyed-tank-repair.json`, `22.15-repair-supply-costs.json`, `22.31-repair-facilities.json` | Repair |

Calendar: GT 1 = Sep III 1940, GT 3 = Oct I 1940; every month has 4 GTs. For GT
>= 3, month index = floor((GT-3)/4) and half-month index = floor((GT-3)/2). Use
these for "per month" and "per two weeks" caps, which follow calendar months.

## 20.1 Reinforcements

- 20.11-20.13 Whole units arrive at the start of the Naval Convoy Arrival Phase
  of the listed OpS. No CP for debarking or for the hex they are placed in. They
  may move and act normally in that OpS.

- 20.14 Commonwealth: Cairo. Exceptions: Layforce Commando (GT 19) and the Tiger
  Convoy tank RPs (GT 32) at Alexandria. Returning units: Cairo or Alexandria,
  within stacking.

- 20.15 Axis: Tripoli. Diversion to Benghazi is allowed only if no Commonwealth
  land combat unit is at or west of Mersa Matruh, Benghazi's efficiency is not
  worse than Level 3, and stacking is not exceeded. Limit: one
  battalion-equivalent or two company-equivalent combat units, plus up to 10
  Truck Points assigned to arrive with that unit or its parent. This uses
  Benghazi's port capacity for that OpS (55.1).

- 4.43 (Scan 114, 145) Truck and returning-unit rules are in the notes of the
  two schedule files.

- 56.24 Scheduled reinforcements and scheduled replacements use no convoy
  tonnage.

## 19.6, 20.2-20.4 Replacement Points

- 20.2 Classes: Infantry, Gun, Tank, Recce. RPs carry a specific type (Matilda,
  25-pounder, ...).

- 20.21 RPs arrive in the Naval Convoy Arrival Phase of the chosen OpS.

- 20.41 Each RP is assigned to a specific unit on arrival. If that unit is
  eliminated or withdrawn, reassign at once. Absorption needs both in the same
  hex, and is allowed in an Enemy ZOC.

- 20.42 Unabsorbed RPs: may not voluntarily enter an Enemy ZOC unless a Friendly
  unit is in the hex; may only defend against Close Assault; Basic Morale -3;
  may never exceed CPA (that of the unit they are assigned to), and if they do
  for any reason their Cohesion is -26.

- 20.43 Training before use, see `17.6-training.json`; the OpS of arrival may
  count. Axis: Tripoli or any major city. Commonwealth: Cairo, Alexandria,
  Helwan (1430), Amiriya, Abouqir, Deghelia (17.32). Any CP spent in an OpS
  interrupts training (17.33). 5 RPs = 1 battalion. The 2021 book drops the
  schedule table; the figures come from the 1979 rulebook and chart 17.6, which
  agree.

- 17.35 Training of units needs a trained battalion of at least 1/3 TOE as
  instructor. Whether RPs need one is not stated outright (see Ambiguities).

- 20.44-20.46 Infantry RPs normally need trucks. Tank, Gun and Recce RPs move
  themselves or go by rail. Moving to the front counts as a Truck Convoy, in the
  Truck Convoy Movement Phase only. RPs use Stores, and Fuel if vehicles.

- 20.48, 20.49, 19.68 Absorption only in the Reorganization Segment. Cost: 1 CP
  per 2 TOE added, paid by the unit and by its parent. Absorbed RPs take the
  unit's cohesion, breakdown and other levels.

- 20.65, 19.61 Never above the unit's maximum TOE. A unit that arrived below its
  paper strength may be raised to it (19.6).

- 19.62 A unit with no TOE left through combat or attrition (not breakdown) may
  not be rebuilt. An HQ that survives as cadre may get new battalions up to its
  OA number. Engineers may be replaced even if eliminated (23.12). Addition: an
  eliminated unit with maximum TOE of 1 or 2 whose slot was filled before it is
  recreated becomes independent.

- 19.63 An eliminated HQ may be revived for 2 Infantry RPs only if at least 50%
  of its assigned units still exist and are not attached elsewhere.

- 19.64 Any artillery gun may go to any artillery unit; any tank to any tank
  battalion.

- SGSUs need no RPs (20.3 correction, 34.82).

### Calculation: cost to rebuild a unit

Inputs: unit type, current TOE, maximum TOE, desired gain n, available trained
RPs in the hex.

1. n <= maximum - current. Reject if current is 0, unless an exception above
   applies.

2. RPs = n x the chosen option in `20.3-replacement-conversion.json`.

3. CP = n / 2, charged to the unit and again to its parent formation. Rounding
   for odd n is not stated; the 6.3 chart prices "2 points" at 1 CP.

4. Outputs: RPs used, new TOE, CP spent, Disorganization Points if CPA is
   exceeded.

## 20.5 Upgrading recce and armored car units

- 20.51 Eligible: units with these IDs that arrived with Anti-Armor 0: Italian
  `ww`, German (see below), Commonwealth `hh`-`tt`. Commonwealth recce assigned
  to Infantry Divisions is excluded, and the 18th Brigade of 7th Australian
  Division counts as a division for this.

- German ID: the 2021 text says `gg`, but on chart 4.46c `gg` is Engineers. The
  chart's own note gives `ff` as the upgradeable recce. Use `ff`.

- 20.52, 20.53 Add 1 TOE of Stuart (Commonwealth), PzII (German), or M11/39,
  L6/40 or an armored recce/car RP (Italian). It may fill a lost TOE. If the
  unit is already at maximum, it is absorbed without raising TOE.

- 20.54 Upgraded: Anti-Armor 1 instead of 0, Offensive Close Assault 3 instead
  of 2.

- 20.55 Earliest date GT 39, OpS 1 (July I 1941). The 2021 text "(January)
  1/1939" is a mis-expansion of "1/39" (OpS/GT); the unit charts and the Turn
  Record Track confirm GT 39.

- El Alamein scenario (63.3, initial forces, item D): armored cars, not armored
  recce, upgrade at set-up without RPs.

## 20.77 Upgrading Commonwealth infantry

From GT 87 (July I 1942) OpS 1; may be planned in June 1942. Only infantry with
Close Assault 1/2 (IDs `n`, `p`, `r`, `s`).

- Cost: 1 Infantry RP per TOE in the unit, for all TOE at once. RPs need not be
  trained. Rating becomes 2/2; TOE does not change.

- Later replacements cost 1 Infantry RP per TOE, not 2.

## 20.6 Axis planned replacements

- 20.61 Never exceed the pool total, the per-period cap, or the planning dates.

- 20.62 Any mix may arrive in one OpS. Each RP counts against shipping tonnage:
  10 Italian Infantry = 300 tons (corrected from 350).

- 20.63 (rewrite) Schedule at least two GTs ahead, in the Naval Convoy Schedule
  Phase of GT t, for arrival in any OpS of GT t+2 or later. Tonnage for GT t+2
  is only rolled in GT t+1, so plans are made before capacity is known.

- 20.64 RPs have priority over supplies for shipping space.

- 41.67 RPs in bombed convoys can be lost; see the Air domain.

### Calculation: validate an Axis plan

Inputs: item, points, planning GT, points of that item already planned, tonnage
already committed for the arrival GT.

1. Find the period containing the planning GT. None: reject.

2. Points this GT, half-month or month (per `max_per`) + new <= `max`.

3. Cumulative total <= sum of `number` for periods begun so far. For Italian
   two-number items this gives "first number only" in the first period, and
   carries unused points forward. Italian infantry: 100 total through GT 24,
   1200 for the game. Trucks have one shared total.

4. Tonnage = points x `tonnage_per_point`. After the GT t+1 roll, compare the
   sum with the allowable tonnage (56.2) and port capacity in Stacking Points
   (55.3; 1 RP = 1/5, 1 truck = 1/10).

5. Arrival GT = planning GT + 2, except the French 149mm and 155mm guns, which
   wait in the Tunis box from GT 39 with no delay.

## 20.7 Commonwealth production

- 20.72 (corrected) Plan one month (4 GTs) ahead, in the first Naval Convoy
  Schedule Phase of the month: August 1942 points are planned in July I. The
  1979 text said two months.

- 20.73 Infantry and trucks are random; everything else is chosen from the chart
  like the Axis pool, without tonnage.

- 20.74 Split each GT's points between OpS as evenly as possible, counting all
  types together.

- 20.75 Reinforcement Schedule RPs are extra.

- 20.76 Arrive in any Cairo or Alexandria hex, then train. All infantry of one
  GT go to one city (chart). At most 25% of the trucks produced for a GT may
  arrive at Alexandria (chart).

### Calculation: production for one arrival GT

1. Trucks: 3 separate dice on 20.78A (Light, Medium, Heavy), in the column for
   the GT.

2. Infantry: 2 dice summed on 20.78B, in the column for the GT.

3. Chosen items: check total, cap per `max_per`, and date window in 20.78C.

4. Sum all points and divide by 3 OpS, differing by at most 1.

5. Which GT selects the column is disputed; see Ambiguities 1.

Scenario limits: Sep 1940 start, no Commonwealth RP may arrive before November
1940 (60.47). March 1941 start, no replacements in March 1941 (61.38).

## 20.8, 20.9 Commonwealth withdrawals

- 20.82 If listed by type, the unit must have at least 75% of maximum TOE; if
  none does, use the strongest of that type.

- 20.83 Units must be in Cairo or Alexandria by the listed OpS, at the required
  strength. Otherwise they are eliminated and never return.

- 20.85 A named unit under 75% must be raised to 75% with RPs, or replaced by a
  similar unit at 75% or more.

- Transport (Scan 114): the withdrawn unit takes Truck Points worth at least the
  first Tpt number: 0.5 x Light + Medium + 2 x Heavy. The second number is for
  abstract Logistics. Record the actual mix; the unit returns with it.

- 20.9 Voluntary withdrawals are allowed at any time for Victory Points (see
  campaign victory conditions); returning them costs VP.

### Calculation: withdrawal readiness

Outputs: TOE shortfall = ceil(0.75 x max) - current; truck value shortfall; OpS
remaining against movement time to Cairo or Alexandria.

## 21 Breakdown

- 21.11 Subject: Truck Points, tanks, armored recce/cars, SP guns, including
  RPs. Not subject: motorcycles, transport built into gun units, and TOE that
  make up an HQ unit (addition).

- 21.15 No checks for movement to, from or among the Tripoli/Tunisia boxes.

- 21.21-21.23 Each hex and hexside adds its BP value (8.37, in domain 02).
  Everything in a stack or parent gains the same BP. Retreat and Reaction add
  BP; combat does not. Towed vehicles gain none (21.65).

- Light Trucks off a Road add +1 BP per hex entered and per hexside crossed
  (Scan 108), so they can be in a different column from other trucks.

- 21.24, 21.25 Check whenever movement stops. BP are not reset by a check; they
  build up through both players' halves and clear at the end of the OpS.

- 21.26 After a first check, check again only if the adjusted column is higher
  than at the last check.

- 21.27 No check at 3 BP or fewer, whatever the BAR.

- 21.28, 21.29 Roll separately for trucks, recce, and tanks/SP guns; within
  tanks/SP guns by BAR; and for any group in a different BP column.

- 21.37 Weather. Hot: +1 column. Rainstorm: roads use Track BP values.
  Sandstorm: +1 column if at least 50% of the CP spent in that movement was on a
  map in sandstorm. The table's printed note says 50% of the BP; the rule wins.

- 53.22 Trucks forced beyond their extended convoy CPA (30 Medium/Heavy, 40
  Light) are broken down at once.

### Calculation: breakdown check

Inputs: BP this OpS, group type and size, BAR, weather, column at last check,
date.

1. BP = ceil(BP). If BP <= 3, stop.

2. Base column from `21.38-breakdown-table.json`.

3. Shift = BAR + 1 if Hot + 1 if the sandstorm test is met. German tanks use
   BAR +1 before GT 31.

4. Column = base + shift, capped at 71+. Below 4-10: no breakdown.

5. If already checked this OpS and the column is not higher, stop.

6. Roll two dice read in order; look up the percent. The General Rule says to
   add the dice; 21.31 and 21.34 govern.

7. Broken down = ceil(group size x percent), using 1/3 for 33. If the unit has a
   single TOE, 10% = 0.

8. Spread losses as evenly as possible over vehicle types and units (21.36).

Checks: 30 trucks, 35 BP, 2L, Hot, roll 33: 21-30 column, 10%, 3 lost. 20
Crusader I, 1R, Hot, roll 61: 51-60 column, 33%, 7 lost.
Expected loss = sum of percent x results / 36 for the column.

### 21.4 Placing and effects

- 21.41 They stay where movement stopped. If the unit started within two hexes
  of an Enemy combat unit larger than one battalion, with no Friendly unit,
  Friendly ZOC or impassable terrain between, at least 50% go in the starting
  hex.

- 21.43 Cargo stays on the broken truck unless empty trucks can take it. An
  infantry battalion short of even one needed Truck Point is no longer
  motorized.

- 21.45 Moving supplies to working trucks in the hex at the time: 2 CP. Infantry
  dismount: 1 CP. CP already spent count against the foot CPA of 10 or 8, but
  never as more than 10 or 8.

- 21.44 Broken vehicles have no CPA and cannot fight.

### 21.5, 14.5 Capture

- 21.52, 21.53 An Enemy combat unit of battalion size or larger moving adjacent
  captures them, unless they are stacked with a Friendly combat unit, HQ or
  Engineer, or are in a Friendly-controlled hex.

- 21.54 The adjacent hexside must be passable for the capturer.

- 21.55, 14.53 On capture they may be moved up to 3 hexes at no CP, not through
  Enemy units, Enemy ZOC or impassable terrain.

- 14.52 Destroyed tanks: the Enemy must enter the hex, with no defending combat
  unit there, and at once either eliminates or captures them. Only tanks leave a
  destroyed marker (14.51).

### 21.6 Towing

- 10 CP per Repair Phase at Medium Truck costs, in the Towing Segment. No Fuel,
  Stores, Water or breakdown. Tow toward the nearest repair facility (21.67).

- Not from an Enemy-controlled hex; Friendly units negate the ZOC. Part of a
  marker may be towed, creating a second marker.

- Not in the same phase as any repair attempt (21.62, 21.66).

## 22 Repair

- 22.12 Phasing Player only, in the Maintenance Segment of the Repair Phase.

- 22.13 Not allowed if: the hex is Enemy-controlled, even with Friendly units
  there (Major Facilities exempt); supplies are missing; the vehicles were towed
  in that Repair Phase; or there is a Rainstorm or Sandstorm in the hex (Major
  Facilities exempt).

- 22.14 The Axis repairs German and Italian vehicles separately. Captured
  vehicles are always separate.

- 22.32 For a facility, the vehicle must start the segment in the hex and not
  have been towed during that OpS. This is stricter than 22.13c.

- 22.5 Repaired vehicles come back as RPs (trucks as Truck Points). They need
  fuel to move but no training.

- 22.36, 22.37 Temporary facilities are affected by weather and unusable in an
  Enemy ZOC, unless in a Major City.

- 24.8 Building a temporary facility: 1 Engineer unit, 3 Construction Segments,
  250 Stores and 150 Fuel spent at the start.

### Calculation: field repair of broken-down vehicles

Requires a Friendly unit of any kind in the hex (22.22).

| Group | Dice | Cost | Result |
| --- | --- | --- | --- |
| Trucks | 1 for all in the hex | none | 1: two Light/Medium or one Heavy. 2: one Light/Medium |
| Armored car, recce | 1 for all | none | 1: one TOE |
| Tanks, SP guns, tank destroyers | 1 per vehicle type | 1 Fuel per TOE attempted | percent from 22.8, rounded up |

-1 to the die for tanks stacked with a Tank Delivery Squadron or, for German
tanks, the Mobile Tank Repair Squad. A single TOE ignores 10%.

### Calculation: facility repair of broken-down vehicles

1. Pay 1 Stores and 1 Fuel per point attempted, before rolling.

2. One die per vehicle type (22.33), plus the 22.34 modifier: in a Major City +1
   if its Fortification Level is down by one, +2 if down by two or three.

3. Read Temporary or Major in 22.8. Repaired = ceil(points paid for x percent).

4. A temporary facility outside a Major City is neutralized for the OpS by a
   bombing or barrage result that would reduce a Fortification one Level
   (22.34b).

The printed table explanation (level now 2 = +1; 1 or 0 = +2) is declared wrong.
It differs at Tobruk, which starts at Level 2.

### Calculation: destroyed tanks

1. Pay 2 Stores and 2 Fuel per TOE, all attempts chosen and paid first.

2. One die per TOE on 22.44, +1 at a temporary facility. Column by facility
   owner and tank nationality.

3. R repaired, J lost for good, otherwise try again in a later OpS.

4. In the field only by a Tank Delivery Squadron (Commonwealth tanks) or the
   Mobile Tank Repair Squad (German tanks): repaired on 1, never junked.

Success chance per attempt: Axis major, German 3/6, others 2/6; Axis temporary,
German 2/6, others 1/6; Commonwealth major 2/6, temporary 1/6; field 1/6. Junk
chance: major 1/6 (Italian tanks 2/6); temporary 2/6 (Italian tanks 3/6).

### 22.6, 22.7 Tank Delivery Squadrons and the German Mobile Tank Repair Squad

- Three Commonwealth squadrons arrive GT 29 OpS 2; the German squad ("Tank
  Recovery Squadron") arrives GT 24 OpS 3.

- CPA 25 as vehicles; may never voluntarily exceed it or enter an Enemy ZOC. No
  combat ratings, 0 Stacking Points.

- Alone in a hex and placed in an Enemy combat unit's ZOC: eliminated, may
  return 8 GTs later.

- May hold up to 3 TOE of tanks in reserve (treated as Tank RPs) and tow up to 3
  more at 20 CP. No field repair in a turn in which it tows.

- If it exceeded CPA in an OpS, no repairs in the next OpS; it may still tow.

- German squad: German tanks only.

- Set-up omissions fixed in 2021: in scenario groups 62 and 63 the German squad
  starts in Benghazi and the three Commonwealth squadrons in Cairo (62.31,
  62.41, 63.31, 63.41).

## Errata that change the math

| Case | 1979 | 2021 |
| --- | --- | --- |
| 4.43a | - | GT 28/2 add 42 RTR with 4 Medium Trucks; GT 64/2 add withdrawal of 32nd Army Tank Bde, Tpt 20/15; GT 76/2 return refers to 64/2 |
| 4.49 | shifted rows | PzIII E corrected, BAR 0; Marder CPA 25; 7.62cm Pak(R) CPA 15 |
| 20.3 | SGSU costs 1 Inf | no RPs |
| 20.62 | 350 tons | 300 tons |
| 20.66 | no M 13/39 replacements | no M 11/39 replacements |
| 20.72 | two months ahead | one month ahead |
| 21.11 | - | HQ TOE do not break down |
| 21.12 | M 13/40 is 2R | 1R |
| 21.64 | labelled 21.63 in the 1979 addenda | partial towing allowed |
| 22.34, 22.8 | modifiers from the table note | modifiers from 22.34 |

## State to track

- Per unit: TOE by type, maximum TOE, upgraded flag, BP this OpS, adjusted
  column at last check, start hex of the current move, CP spent.

- Per RP lot: type, points, nationality, assigned unit, location, OpS trained,
  trained flag, CP spent.

- Production: points planned and used per item, per GT, half-month and month;
  planned arrivals by GT and OpS; convoy tonnage committed.

- Withdrawals: units gone, date, exact trucks taken, eliminated or may return.

- Per broken-down or destroyed marker: number, hex, vehicle type, nationality,
  points, state, cargo, towed this phase/OpS, repair attempted this phase.

- Repair facilities: hex, kind, controller, neutralized this OpS, Fortification
  Level now and originally.

- Delivery/repair squads: reserves, towed tanks, CPA exceeded last OpS,
  elimination GT.

The game's own form (Scan 180) is Vehicle Repair Control Sheet: Vehicle
Location, Vehicle Type, Number of Vehicles, State. The Field Commander Control
Sheet has a Breakdown Points column.

## Dependencies

- 02: terrain BP values (8.37), movement, ZOC, stacking. 01: phases, CP costs
  (6.3), turn track.

- 17: training and morale. 19: assignment and unit limits. 24: construction. 29:
  weather.

- 41, 44: convoy losses; AA points sent to Malta come from Commonwealth
  production (at most 1 per month, 44.18).

- 53, 54.2: truck lines and capacity. 55, 56: port capacity and convoy tonnage.
  60-63: scenario set-up and exceptions.

## Ambiguities and source conflicts

1. **Which GT picks the 20.78 column.** Rule 20.72 says the month of arrival.
   The charts say the GT of planning. They differ only for plans within 4 GTs of
   a column change. 60.47 (nothing before November 1940) fits planning from GT 3
   with arrival GT 7. By source priority the rule wins; make it a setting.

2. **Truck and infantry rolls:** 20.73 says "per turn", so one set of rolls per
   arrival GT, planned monthly. The chart says results arrive "four Game-Turns
   hence".

3. **Does one tank TOE upgrade a whole recce unit?** 20.52 and 20.54 can be read
   as per unit or per TOE.

4. **Do training RPs need an instructor battalion?** 20.43 points to all of
   17.3, including 17.35.

5. **Single-TOE exception at a Major Facility:** 22.34 refers to 22.25, which
   ignores 10% for one TOE, but the chart does not mark the Major die-8 result.

6. **Percent base in repair:** the text says a percentage of tanks in the hex;
   supplies limit it to points paid for. The calculation uses points paid for.

7. **"Unit with one TOE" (21.35)** when several units roll together: apply to
   the rolling group, or to each unit?

8. **21.41 "at least 50%"** rounding is not stated; ceil satisfies it.

9. **22.31 against 60.33:** Tobruk is a Major Facility in the rules but listed
   as temporary in the September 1940 scenario.

10. **28/2 trucks** are printed "4M 64 2"; "64 2" looks like the next row's date
    and is ignored.

11. **Schedule against Turn Record Track.** The schedule is used. In the
    schedule only: Commonwealth 65/3, 73/1 as a return, 86/3; German 20/2, 21/3,
    32/3. On the track only: Commonwealth 10/1, 64/3, 68/2, 86/2, withdrawal
    66/2; German 20/1, 32/2, 58/2.

12. **22.34 modifier on destroyed tanks:** stated only for broken-down vehicles,
    and table 22.44 stops at 7, so it is not applied.
