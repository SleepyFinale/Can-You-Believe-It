# 12 Commonwealth unit data (Cases 4.4, 3.3 to 3.5, 19, parts of 20)

Sources: "land pNNN" = errata rulebook (July 2021), 1-based page files. "scan
pNNN" = 1979 scan, 0-based page files. The errata book prints none of these
charts, so tables come from the scan with errata applied. **[Q]** = ambiguous or
contradictory, collected at the end. "Suggested" = our reading, not a rule.

Date order: the reinforcement schedule prints Game-Turn then OpStage; the OA
sheets and "Tpt: See" references print OpStage/Game-Turn. This document writes
dates as GT/OpS (28/2 = Game-Turn 28, OpStage 2). The JSON uses separate fields.

## Data files (`data/12-unit-data-commonwealth/`)

| File | Use |
| --- | --- |
| `4.43a-reinforcement-withdrawal-schedule.json` | Every arrival, return and withdrawal, with trucks |
| `4.45-oa-sheets.json` | 38 formation sheets: morale, untrained morale, notes |
| `4.45-oa-units.json` | 435 counters: parent, ID code, starting TOE and weapons, arrival |
| `4.46a-unit-characteristics.json` | Ratings and maximum TOE by ID code |
| `4.47-tank-gun-characteristics.json` | Ratings per tank or gun TOE point |
| `4.48-french-149mm.json` | The one Commonwealth-used gun found on the Italian chart |
| `21.14-breakdown-adjustment-summary.json` | BAR for trucks and recce |
| `19.31-formation-organization.json` | Assignment slots by formation and date |
| `19.5-maximum-attachment.json` | Extra attachments allowed (Allied rows) |
| `20.78A-truck-production.json`, `20.78B-infantry-production.json`, `20.78C-production-chart.json` | Commonwealth Production |
| `34.84-airplane-reinforcement-withdrawal.json` | Planes received and squadrons withdrawn by month |

Joins: `oa-units.id_code` to `unit-characteristics.id_code`;
`oa-units.weapons[].type` to `tank-gun.type`. The schedule's `units` field is
display text; find the actual counters by matching arrival date and formation on
`oa-units`.

## Rules

### Reading the charts (4.4, 3.5; land p008 to p011)

- **4.42** To bring in a unit: read the schedule for the current GT and OpS,
  find its OA sheet, take the ID code, look up ratings. A parent formation
  brings every unit on its sheet except those with a later date or listed under
  "Less".

- **4.45** TOE on arrival: `N` = the ID code maximum, `U@n` = understrength at
  n, `O@n` = overstrength at n, or a list of weapons. The number in parentheses
  after Basic Morale is the untrained rating on arrival. `D` = on the map at the
  start of 1/1.

- **4.46** Tank, artillery, anti-tank, AA and some HQ units have no ratings of
  their own: each TOE point uses its weapon's rating. A mixed unit is one unit
  but sums each weapon separately.

- **4.46** A mixed unit normally has the CPA of its slowest TOE point. ID codes
  `b` and `d` (printed `*`) keep the printed CPA whatever tank they hold.

- **4.46** `+` after a CPA = historically motorized. Any Commonwealth battalion-
  or company-equivalent may be motorized with trucks; only CPA changes. Codes
  `h` and `j` are leg units despite CPA 15.

- **Parenthesized ratings (3.4 clarification, land p009)** may be used only if
  the unit is attacked while alone, or with units that also have only
  parenthesized strengths. The chart legends add that a unit without Ammo does
  not block this, nor do Replacement Points.

- **3.34** An HQ holding guns fights with them; losing all the guns does not
  destroy it, it becomes a non-combat HQ.

- **3.35** HQ tanks (codes `b`, `d`) fight only if no combat unit is attached,
  never transfer to a combat unit, and are replaced first from available tank
  points.

- **3.36** An HQ with no combat values at all, alone in a hex, is captured at
  once when an Enemy combat unit puts it in its ZOC (1 Prisoner Point). Code `a`
  HQs are in this class.

- **21.11 addition** TOE points in a headquarters never break down.

### Arrival (20.1; land p033, chart legend scan p114)

- **20.12** Units arrive at the start of the Naval Convoy Arrival Phase, pay no
  CP to land or for the first hex, and may move that OpStage.

- **20.14** They land in any hex of Cairo. Exceptions: "A" Bn (19/2) and the
  Tiger Convoy (32/3) land at Alexandria; returning units choose Cairo or
  Alexandria.

- Units of one parent formation may land in one hex, attached as the player
  likes. Units of different parents must use separate hexes if stacking allows.

- Trucks listed are 1st Line trucks and may be split freely unless a recipient
  is named.

- Returning units come back at maximum TOE unless the entry says otherwise,
  already upgraded if eligible, at no cost to Production. A returning tank or
  gun unit (not an HQ) may refit with any eligible weapon that existed when it
  was withdrawn.

### Mandatory withdrawal (20.8; land p034)

- **20.83** Units must be in Cairo or Alexandria on or before the listed stage.
  Otherwise, or if below required strength, they are eliminated and never
  return.

- **20.82, 20.85** Each unit must be at 75% of maximum TOE or more. If short,
  build it up with Replacement Points or send a similar unit that is at 75%. If
  the entry names only a type and none qualifies, send the strongest of that
  type.

- **Tpt a/b**: trucks worth at least `a` Truck Value Points go with the unit.
  `b` (Motorization Points) is only for the abstract logistics game.

- **20.9** Voluntary withdrawals are allowed at any time for Victory Points; see
  the scenario rules.

### Assignment and attachment (19; land p030 to p032)

- **Assigned** = belongs to the formation and holds a slot wherever it is.
  **Attached** = in the same hex and represented by the parent's counter. A unit
  has at most one of each.

- **19.21, 19.28** Only independent units may be assigned, only in the
  Reorganization Segment, only to a free slot, and only if already attached.

- **19.23, 19.66** Eliminated or reassigned units free their slot.

- **19.24** Historical shifts in the OA notes are optional but must happen in
  the month named or not at all.

- **19.25** When the armored organization changes (GT 19, 71, 92), new slots may
  be filled and excess units must be un-assigned.

- **19.26** Commonwealth battalions may be shuffled between brigades or swapped
  with unassigned ones. They may not simply be made independent.

- **19.27** Units marked `*` (18th Australian Brigade) may be reassigned only
  under 19.26.

- **19.45** An unassigned unit may stand in for a missing one, if its own
  organization is within the limits for that slot. It does not use up the 19.5
  allowance.

- **19.46** Anything attached to a unit counts as attached to that unit's parent
  too, except 19.45 substitutes.

- **19.5** The attachment chart is on top of the assigned organization, even
  when assigned units are elsewhere. A division or brigade may also attach two
  non-Shell companies free; three companies count as one battalion.

| Action | When | CP, each of the two units |
| --- | --- | --- |
| Attach an assigned unit (19.41) | Any time, same hex | 1 |
| Attach a non-assigned unit (19.42) | Reorganization Segment only | 2 |
| Detach an assigned unit (19.43) | Any time | 1 |
| Detach a non-assigned unit (19.44) | Reorganization or Movement Segment | 1 |

19.47: units detached together may end up attached to each other at no further
cost.

### Rebuilding limits (19.6; land p032)

- **19.6, 19.61** Never above the ID code maximum. An `O` unit keeps its extra
  points but may absorb replacements only up to the maximum.

- **19.62** A unit with no TOE left because of combat or attrition (not
  breakdown) cannot be rebuilt.

- **19.62 addition** An eliminated unit whose maximum is 1 or 2 is recreated as
  independent if its slot was taken.

- **19.63** An eliminated HQ returns for 2 Infantry Replacement Points only if
  at least 50% of its assigned units exist and are not attached elsewhere.

- **19.68** Organization Phase only: 1 CP to the unit and its parent for every 2
  points absorbed.

### Upgrades that change ratings

- **Anti-tank in infantry (19.9), from GT 75.** Infantry battalions with CPA 10
  or 10+ and Close Assault 1/2 or 2/2: codes `k l m n p r s`. Up to 2 AT points
  if `10+`, else 1. Barred while any AT regiment assigned to a parent of the
  battalion is below maximum. Absorbed AT points move at the infantry's CPA and
  do not count for shell status.

- **Recce (20.5), from GT 39.** Add 1 Stuart per TOE point, as a new point if
  there is room or absorbed if the unit is full. That point becomes Anti-Armor 1
  and Offensive Close Assault 3. Eligible: codes `hh` to `tt` arriving with
  Anti-Armor zero (`jj kk ll nn pp qq rr ss`). Units assigned to infantry
  divisions, including the 18th Australian Brigade, are barred.

- **Infantry (20.77), from GT 87, plannable in June 1942.** Codes `n p r s`: 1
  Infantry Replacement Point per TOE point, whole unit at once, raises 1/2 to
  2/2. These points need no training. Later replacements cost 1 each, not 2.

- **Bishops (OA note, scan p122).** One RHA regiment assigned to an armored
  division spends 4 continuous Game-Turns in Cairo; its 25-pounders, counted at
  the start, become SP 25-pounders. Earliest finish 92/3 for 11 RHA, 94/3 for
  any other.

- **Deacons (OA note, scan p120).** Only the 102nd Anti-tank may swap guns for
  trained SP 6-pounders, after 2 continuous Game-Turns together in Cairo. Others
  may take them only into free TOE space.

- **Scorpions (23.15).** 42 and 44 RTR return at 99/1 with 10 Scorpions each.
  Each counts as an engineer for minefields only, while it holds at least 6. The
  points can never move to another unit.

### Special units

- **1st Armored Brigade** returns at 31/1 without tanks as a battalion-size
  training unit; it cannot act as a brigade HQ before 72/1.

- **32 Army** replaces the 3rd Armored Brigade counter at 51/1; **7 Mtr**
  replaces 7 Spt in February 1942. Counter swaps only.

- **Matruh Garrison**: cannot be moved voluntarily until 12/2, or the OpStage it
  is Close Assaulted. No assigned units; up to 6 attached. Becomes Selby Force
  at 12/2 and is disbanded in the Organization Phase of 21/3.

- **22nd Guards Brigade** has no battalions of its own. Attached to an armored
  division it may use the support group organization of the period.

- **1st Free French Brigade** starts one unit over its organization, so it may
  attach nothing until it conforms.

- **10th Indian Division**: artillery assigned to its brigades fills the
  division's three artillery slots, not attachment limits.

- **Central India Horse** uses code `l` until trained, then becomes recce.

- **NZ railroad units** only build and repair railroads; **1 SARC** only roads
  (23.13).

- **Desert Tank Delivery Squadrons A, B, C** arrive 29/2 and have no OA sheet:
  CPA 25, no combat ratings, no Stacking Points, hold up to 3 reserve tank
  points, eliminated if alone in an Enemy ZOC, return 8 Game-Turns later (22.6).

## Calculations

**1. Unit profile.** Inputs: ID code, weapon TOE list, motorized flag and truck
type, upgrades.

1. If the code lists `assignable_weapon_toe`, take ratings from 4.47 per point,
   otherwise from 4.46a.

2. Raw strength for a rating = sum of (rating x TOE points used). Example from
   4.46: 2 x 18-pounder and 4 x 25-pounder barrage = 2x7 + 4x8 = 46 raw. The
   combat rules then divide by 10.

3. CPA = lowest weapon CPA, unless `cpa_fixed_regardless_of_assigned_toe`.
   Motorized infantry uses the truck CPA from 54.2 (25 Light, 20 Medium or
   Heavy).

4. Fuel rate and BAR come from 4.47 per weapon. Recce BAR is 1 Left, trucks 2
   Left, towed guns none.

**2. Maximum TOE.** `max_toe` from 4.46a. Tank battalions: 9 instead of 10 if
every point is Grant, Sherman or Stuart (one other tank point restores 10).
Codes `z` and `bb` also have per-type caps. Free space = max(0, maximum -
current).

**3. Arrivals and withdrawals due.** Filter the schedule by GT and OpS; warn
ahead for withdrawals, since units need travel time to Cairo or Alexandria. For
returns with `tpt_ref_ops_gt`, bring back the trucks recorded at those
withdrawals, summed. So the tool must store the truck mix at each withdrawal.

**4. Withdrawal check.** For each unit: current TOE / maximum >= 0.75, so the
minimum is ceil(0.75 x maximum): 8 of 10, 7 of 9, 5 of 6, 6 of 8, 4 of 5. Truck
value = Light x 0.5 + Medium x 1 + Heavy x 2, at least `tpt_truck_value`.
Example: 4 Light + 6 Medium + 4 Heavy = 16.

**5. Organization check.** Pick the `19.31` row by formation and GT. Match
assigned units to slots, then check attached non-assigned units, less 19.45
substitutes, against `19.5`. Outputs: free slots, excess units, allowed
attachments.

**6. Training time (17.3).** OpStages = 6 x (Basic Morale - current rating),
with no CP spent; any CP spent interrupts it. Longest cases: 6th Australian 24,
1st South African 18, 10th Armored and Polish 12.

**7. Production (20.7).** Trucks: three dice. Infantry: two dice summed. Guns,
tanks and recce: chosen within `total`, the period maximum and the date window.
All arrive four Game-Turns after planning, split as evenly as possible across
the three OpStages. At most 25% of trucks may land at Alexandria.

## Errata applied

| Source | Change |
| --- | --- |
| land p010, 4.43a | Added 28/2 arrival of 42 RTR with trucks, and 64/2 withdrawal of 32nd Army Tank Brigade, Tpt 20/15 |
| land p010, 4.43a | The 76/2 return refers to 64/2, not 68/2 |
| land p010, item 2 | 1 Buffs and 1 Hamp start in the Matruh Garrison |
| land p010, item 3 | French Motor Marine Company arrives D, not 65/3 |
| land p011, 4.47 | A9 Armor Protection is 1 (missing in the Axis booklet copy) |
| land p009, 3.4 | Parenthesized strengths clarified |
| land p035, 21.11 | HQ TOE points do not break down |
| scen p017 | Counter art only: 9 Aus HQ has no engineers; 13 DCL is attached, not assigned, to 18 In; 65 AT, 14 (14/70) and 2 NZ Cav symbols; 61 HAA stacking value 1 |

The Commonwealth unit chart in the Axis booklet (scan p166 and p167) matches the
Commonwealth copy.

## State to track

Per counter: location, current parent (assigned and attached), TOE by weapon
type, broken-down points, motorization and truck mix, Cohesion Level, CP spent
this OpStage, current morale and training OpStages done, upgrade flags (recce
points, 2/2 infantry, AT points held), refit start, status (not arrived, on map,
withdrawn, eliminated). Per withdrawal: units and exact truck mix. Per game:
production totals used by item, points planned with arrival date, optional
reassignments taken.

## Dependencies

Raw and Actual strength and combat use (03); CPA, motorization and stacking (01,
02); trucks 54.2 and supply (09, 10); breakdown and repair 21, 22; engineers and
minefields 23, 24, 26; training chart 17.6; Replacement Point conversion 20.3
and training 20.43; aircraft characteristics 4.44 (Commonwealth:
`data/08-air-game/34.6-commonwealth-aircraft.json`); initial deployment
(scenario book), which overrides OA strengths and assignments.

## Ambiguities [Q]

1. **28/2 trucks for 42 RTR** print as "T: 4M 64 2". The "64 2" looks like a
   stray copy of the next row. JSON has null; suggested: 4 Medium.

2. **22nd Armored Brigade**: OA sheet 20/3, schedule 51/2. Suggested: 51/2,
   which has its trucks and a more plausible date.

3. **Smaller date conflicts** are in `schedule_conflict`: 102 AT, 78 Fld, 1
   Marine, 14 and 16 Brigade AT companies. Suggested: follow the schedule where
   it names the unit.

4. **146 Fld and 27 LAA** (28/3) appear only on the OA sheets. Suggested: bring
   them in at 28/3.

5. **Central India Horse** is listed as `ll`, but its note says it becomes "kk
   as listed". The codes differ in Armor Protection (1 or 2). JSON has `ll`.

6. **Which codes take AT guns**: the chart note says `k` to `t`; 19.92 requires
   1/2 or 2/2, excluding `q` and `t`. 19.92 is followed.

7. **Artillery CPA**: codes `x` and `y` print 20, but every towed gun is 15. By
   4.46 the unit moves at 15. For tanks, it is unclear whether code `g` at 25
   caps a unit of faster tanks (Mark VI, Stuart 35, A13 30). Suggested: use the
   slowest weapon and ignore the code value.

8. **Infantry production column**: the table says the Game-Turn of planning;
   20.72 as corrected says the month of arrival.

9. **Chart date breaks differ**: organization changes at GT 71, attachments at
   GT 68. After GT 91 there is no support group organization.

10. **Matruh Garrison to Selby Force**: OA sheet 12/2, attachment chart GT 13.

11. **Recce upgrade of code `ss`** (Polish Cavalry): 20.54 describes going from
    2 to 3 in offence, but `ss` starts at 1.

12. **3rd Indian Motor Brigade**: its note mentions a withdrawal and return in
    1941-42 that the schedule lacks. Suggested: follow the schedule.

13. **2nd S. African Police** prints the same counter abbreviation as the 1st.

14. **51/1 counter swap**: the schedule calls the 3rd Armored Brigade's
    successor "32nd Armored Brigade"; the counter is 32 Army.
