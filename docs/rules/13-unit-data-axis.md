# 13 Axis Unit Data (Cases 4.4x, 19.x, 20.x, Axis side)

Sources: "land pNNN", "airlog pNNN" and "scen pNNN" = July 2021 errata rulebooks
(1-based). "scan pNNN" = 1979 scan (0-based). The errata books print none of the
charts, so all tables come from the scan with errata applied. Items marked
**[Q]** are ambiguous or contradictory and are collected at the end. "Suggested"
marks our reading, not a rule.

Dates: the OA sheets print Operations Stage first (1/18 = OpS 1 of GT 18). The
schedule prints GT then OpS. The JSON always uses `{gt, ops}`; `"D"` = deployed
at campaign start.

## Data files (`data/13-unit-data-axis/`)

| File | Content |
| --- | --- |
| `4.43b-axis-reinforcement-schedule.json` | Arrivals and 1st Line trucks by GT/OpS |
| `4.43b-schedule-vs-oa-conflicts.json` | Every place the schedule and the OA sheets disagree |
| `4.44-axis-aircraft-characteristics.json` | Italian and German aircraft |
| `4.45-italian-oa-sheets.json`, `4.45-german-oa-sheets.json` | Unit rosters: parent, ID Code, morale, starting TOE, arrival, stacking |
| `4.45-missing-italian-divisions.json` | Sirte, Marmarica, Cirene: unit list only, ratings null |
| `4.46b-italian-unit-characteristics.json`, `4.46c-german-unit-characteristics.json` | Ratings by ID Code |
| `4.48-italian-tank-gun-characteristics.json`, `4.49-german-tank-gun-characteristics.json` | Ratings per tank or gun TOE point |
| `19.3-axis-formation-organization.json` | Maximum assigned units per formation |
| `19.7-battle-groups.json` | Battle Group names and limits, anti-tank augmentation limits |
| `20.66-axis-replacement-pool.json` | Replacement and truck limits, dates, tonnage |
| `counter-errata-axis.json` | Counter corrections |

## 1 Building an arriving unit (4.41 to 4.46)

**Inputs:** GT, OpS. **Output:** unit records with ratings, plus Truck Points.

1. Find rows for this GT/OpS in the schedule.

2. Find the unit on its OA sheet. A named parent brings every unit beneath it,
   except units with a later date of their own, units in `arrives_without`, and
   entries marked `hq_only` (that counter alone).

3. Look up `id_code` in the nationality's Unit Characteristics Chart.

4. Starting TOE:

   - `normal`: the ID Code's `max_toe`.

   - `understrength` / `overstrength`: the printed number.

   - Weapon list: the printed points. The sheet does not say whether that is above or below maximum.

5. If the code has `assignable_weapon_toe`, take ratings from the weapon chart,
   point by point.

6. Add the trucks. They are 1st Line and must attach to any arriving unit of
   their nationality. Trucks listed alone (for 15 Panzer, 90 Light or 164 Light)
   may instead be treated as unattached 2nd/3rd Line trucks.

Rows of type `attached_cross_reference` repeat a unit whose data are on another
sheet. Never create them twice.

**Maximum TOE:** may be exceeded only by the starting strength. A unit above
maximum absorbs no replacements until it is below it. Units that start above
their code's maximum:

| Unit | Code | Start | Max |
| --- | --- | --- | --- |
| 132 Artillery Regt | kk | 9 guns + 6 Light AA | 9 + 3 |
| 21/3 Artillery Bn | kk | 3 guns + 6 Light AA | 9 + 3 (AA over) |
| 102 Anti-tank Bn | qq | 8 | 6 |
| Saharan Artillery Bty | mm | 3 guns + 2 Light AA | 4, code allows no AA |
| 382 Regt, three battalions | k | 8 each | 7 |

**Arrival place (20.1):** at the start of the Naval Convoy Arrival Phase, in
Tripoli. No CP for debarking or for the first hex; the unit may move that same
stage.

**Benghazi diversion (20.15).** Allowed only if all hold:

- No Commonwealth land combat unit is at or west of Mersa Matruh.

- Benghazi efficiency is not worse than Level 3.

- Stacking limits hold.

Limit: one battalion-equivalent or two company-equivalents, plus up to 10 Truck
Points due with that unit or its parent. It uses Benghazi port capacity (55.1).
An "Att" unit may be split off its host only for this purpose.

## 2 Ratings (3.3, 3.4, 4.46, 4.48, 4.49)

**Unit CPA** = lowest CPA among its TOE points, unless
`cpa_fixed_regardless_of_assigned_toe`. A parent's CPA is that of its slowest
attached unit (3.32). Mixed weapons each use their own combat ratings.

**Motorizing** changes CPA only; truck CPA is in the trucks domain. "+" codes
merely had enough trucks historically. Override: the 65th, 66th, 61st and 62nd
Regiments' `u` battalions read 10+ (OA note b on Trieste and Trento).

**Halftracks (14.48):** Italian `t` and German `j` have Armor Protection 1 only
while carried by trucks.

- If they are the only points in the hex that anti-armor fire can affect, Armor
  Protection doubles to 2.

- Each point lost also loses its Truck Points.

- At most two such TOE points are lost per Anti-Armor Segment (errata addition).

**Parenthesized ratings (3.4, chart key):** usable only if no unit in the hex
has both Ammo and an unparenthesized value for that rating. Unabsorbed
Replacement Points do not prevent use.

**Date-dependent values:**

| Item | Change |
| --- | --- |
| 75/27 Gun, 7.5cm IG18 | Anti-Armor 0 until GT 63 OpS 1, then as listed |
| All German tanks | Breakdown 1R before GT 31 OpS 1, then 0 |
| Recce `ww`, `ff` | Upgradable from GT 39 OpS 1 |
| Battle Groups and some HQs | Anti-tank augmentation, see section 5 |

**Headquarters:**

- An HQ alone has 0 Stacking Points, may use its parenthesized ratings, and may
  not voluntarily attack (3.33).

- Guns on an HQ take losses normally (3.34).

- An HQ's tank point may not fight unless no combat units are attached, cannot
  be transferred, is replaced first, and never breaks down (3.35, 21.11).

- An HQ with no combat values is captured at once for 1 Prisoner Point (3.36).

**0+ guns** ('I' Light and 'I' Heavy AA) have no transport and may move only if
given enough Truck Points. **CPA 0 guns** (code `pp`) never move.

**Emplaced coastal artillery (Tobruk, Bardia, Derna OA notes):**

- CPA 0, but CPA 10 for combat in an OpStage.

- May fire at Commonwealth ships, always counting as Forward.

- Takes no part in, and is not destroyed by, assault.

- No artillery may be added; at most one AA point per unit per OpStage.

- Tobruk only: `max_points_vs_land` caps how many points may barrage land
  targets.

**San Giorgio:** Gun Rating 2, AA 6 (counter "CL 2/6"; the OA sheet prints
none). It never moves and may not be attacked by land units. It may fire at
Commonwealth ships in adjacent hexes through sea hexsides (30.17, 30.39).
**[Q]** on land targets.

**Basic morale** is per sheet, or per row where the sheet mixes values; the JSON
gives it on every unit.

### Errata that change values

- PzIIIE row: 25, 1, -, 4, -, 3, 4/4, 3, 0 (land p011).

- 7.62cm Pak(R) CPA 15 and Marder III CPA 25; both were omitted and shifted
  their rows (land p011).

- Z.506B range 110. Bf.109E loses D. Bf.110 fighter Maneuver 32 only at night,
  else 30 (land p010).

- 10 Italian Infantry Replacement Points = 300 tons, not 350 (land p034).

- No M11/39 replacements exist; the chart says 13/39 (land p034).

- V/31, VI/31, VII/31 belong to Tobruk, not to 31 GaF. 2/8Brs belongs to the
  Ariete HQ (scen p017).

## 3 Assignment and attachment (19.2 to 19.6)

*Assigned* = belongs to the formation. *Attached* = currently in its stack.
Limits: `19.3-axis-formation-organization.json`.

| Action | When | Cost |
| --- | --- | --- |
| Attach an assigned unit (19.41) | Any time, same hex | 1 CP each |
| Attach a non-assigned unit (19.42) | Reorganization Segment, same hex | 2 CP each |
| Detach an assigned unit (19.43) | Any time | 1 CP each |
| Detach a non-assigned unit (19.44) | Reorganization or Movement Segment | 1 CP each; ends that movement unless they move on as a stack |

- New assignment: Reorganization Segment only. The unit must be independent,
  already attached, and fit an open slot (19.21).

- If the parent is eliminated, survivors become independent (19.22). An
  eliminated unit frees its slot (19.23).

- Historical shifts in the OA notes are optional and possible only during the
  month stated (19.24).

- Units marked "*" belong to formations that never reached Africa and may not be
  reassigned (19.27; the 19.26 exception is Commonwealth only). They may still
  be attached.

- A non-assigned unit may fill a missing assigned unit's place if it is within
  that unit's own limits (19.45). Further attachments follow 19.5 and are
  additional to assigned units.

- The 7th CCNN Legion (two battalions) and 9th CCNN Legion (one battalion) may
  gain infantry battalions during their initial attachment even beyond the host
  division's limits.

**5th Light to 21st Panzer (GT 58 OpS 2):** swap the HQ counter and keep its
tank point, if any. The 104th Infantry Regiment and 155th Artillery Regiment may
then be assigned. If the 155th is, I/75 becomes II/155: one counter replaces the
other, with its TOE. II/155 can never be built from replacements.

## 4 Replacements (19.6, 20.2 to 20.6)

**Planning calculator.** Inputs: planning GT, item, points, points already
planned. Checks:

1. Planning GT is within a period in `20.66-axis-replacement-pool.json`.

2. Points per GT, per two weeks or per calendar month are within `max`.

3. The running total is within the period's `number`. Two numbers add up over
   the game, but the first period cannot exceed the first number.

4. Tonnage = points x `tonnage_per_point`, within the convoy allowance for the
   arrival GT. Replacements ship before supplies (20.64).

Arrival is at least two GTs after planning, in any OpStage (20.63 rewrite).
Tonnage limits for the arrival GT are known only one GT ahead, so flag the plan
as provisional.

Test values: 10 Italian Infantry = 300 t. 5 PzIIIH = 1,000 t. 50 Medium Trucks =
4,000 t. Light AA planned GT 2 to 24 arrives GT 4 to 26, at most 15 in all, then
45 more.

Exception: 149mm (Fr.) and 155mm Rimhailo start in the Tunis box from GT 39 with
no delay. Two of each may be called up per GT, by land or Axis Coastal Shipping.
They need no supplies until on Map A.

**In play (20.4):**

- Points train first (17.3), in Tripoli or a major city. Name the receiving unit
  on arrival.

- Unabsorbed points have Morale -3 and may only defend against Close Assault.
  They may not enter an enemy ZOC unless a friendly unit is there. CPA is that
  of the receiving unit; exceeding it makes Cohesion -26.

- 5 points = 1 battalion for stacking and training.

- Points move as a truck convoy and are absorbed in the Reorganization Segment,
  in the same hex, even in an enemy ZOC.

- Absorbing costs the unit and its parent 1 CP per 2 points (19.68). **[Q]**
  rounding of an odd point.

**Rebuilding:**

- Never above the ID Code maximum (19.61).

- A unit wiped out by combat or attrition cannot be rebuilt (19.62). An addition
  mentions recreating units with a maximum of 1 or 2 points; if their slot is
  filled they return as independent. **[Q]**

- A lost HQ returns for 2 Infantry points only if at least 50% of its assigned
  units exist and are not attached elsewhere (19.63).

- Infantry points rebuild infantry, HQ and engineers. Heavy weapons need
  infantry and gun points together. Any gun type fits any artillery unit and any
  tank any tank battalion (19.64).

**Recce upgrade (20.5):** from GT 39, add one tank point (German PzII; Italian
M11/39, L6/40 or a recce point; M11/39 cannot come from the pool) without
exceeding maximum TOE. At full strength it may be added without raising TOE. The
unit's points then have Anti-Armor 1 (was 0) and Offensive Close Assault 3.
Eligible codes: Italian `ww`, German `ff` **[Q]**.

## 5 Battle Groups and anti-tank batteries (19.7, 19.8, scan p164)

Formed only in the Organization Phase, with all units in one hex and within
stacking limits.

| Limit | German | Italian |
| --- | --- | --- |
| Battalions | 4 | 3 |
| of which tank / infantry | 1 / 2 | 1 / 2 |
| Extra companies | 2 | 1 |
| Groups at once | No limit given; may exceed the counters | 2 |
| Counter | Yes, code `b` | None |

German groups: morale is that of the attached units. At most two artillery-type
units (1st and 2nd Afrika Artillery HQs are exempt; their own sheet allows
three, ArKo five). At most three Italian units across all groups. Detaching the
last German unit disbands the group: Italians detach and anti-tank points become
replacements. Losing the last German unit in combat does not disband it.

**Anti-tank augmentation:** a brigade-level HQ with an infantry-type symbol, or
a Kampfgruppe, may hold up to 6 anti-tank points.

- First assignment at least 3. One gun type only; no captured guns.

- Allowed only if all Axis anti-tank units on the map, Tripoli and Tunisia boxes
  included, are at 67% or more of maximum TOE. **[Q]** each unit or the total.

- HQ CPA becomes that of the guns. Stacking stays 0.

- **[Q]** Rule 19.82 says any time; both charts say from GT 75.

## 6 State to track

- Per unit: assigned parent, attached parent, TOE by weapon type (and the
  over-maximum flag), motorized, recce upgraded, emplaced versus added points,
  basic morale.

- Per HQ: anti-tank type and points, the tank or gun point held.

- 5 Le or 21 Pz status; I/75 or II/155 status.

- Per replacement item: total planned, planned this GT / fortnight / month,
  arrival GT/OpS, training left, receiving unit.

- Battle Groups: name, nationality, members, Italian units across German groups.

## 7 Dependencies

Stacking (02), combat (03), trucks and convoy tonnage (10), training 17.3 and
17.6, Maximum Attachment Chart 19.5, Replacement Point Conversion Chart 20.3,
ships 30.x. Scenario set-up hexes and starting trucks (60.31, 61.4) belong to
the scenario domain; the OA sheets give only garrison hexes.

Related files elsewhere:
`data/04-patrols-morale-organization/19.5-maximum-attachment.json` (Axis
attachment limits), `data/05-reinforcement-breakdown-repair/17.6-training.json`
and the 20.3 conversion file there. Domains 04 and 05 also hold separate
transcriptions of 19.32, 19.33, 4.43b and 20.66 under other field names; the
files in this folder have the counter-level detail.

## 8 Ambiguities [Q]

1. **Sirte, Marmarica, Cirene.** Land p010 says their OA sheets were omitted,
   "see below", but none follow. We have unit lists and stacking from the
   counters only. Suggested: let the owner opt in to Sabratha as a template,
   marked as a house rule.

2. **Tank battalions I(L), II(L), III(M), IV(M), V(M), XIII(M), XXI(M), LI(M),
   LII(M)** have a blank ID Code. The Italian chart has two tank codes, `k` (max
   9) and `l` (max 7).

3. **362 Artillery Battery.** The sheet already prints `x`, and the erratum
   orders `x` "not `w`", calling `w` anti-tank. On the chart `x` is the
   anti-tank battalion and `w` the artillery company, so the erratum's letters
   look swapped. The counter (scan p182) shows a company-size artillery unit
   with 0 Stacking Points, like 364 Battery. Suggested: `w`.

4. **5cm Pak 38 Close Assault** is printed "1½1". Suggested: 1/1.

5. **I/155 Artillery Bn** has "15cm Med Gun", which the chart does not list.
   Candidates: 15cm K18, sIG33, sFH18. Left null.

6. **"7.5cm Lt Gun"** (Ramcke, 613 Flak) is mapped to the 7.5cm IG18; the chart
   has no other 7.5cm gun.

7. **Schedule versus OA dates** differ for 5 Panzer Regt HQ, I/5, II/5 and 2 MG
   Bn. Suggested: schedule, since 4.42 starts there.

8. **German upgradable recce code:** rule 20.51 says `gg` (engineers), the chart
   says `ff`. Suggested: `ff`.

9. **Augmentation date:** any time (19.82) or GT 75 (charts). The errata book
   wins by our source rule, so default to any time.

10. **Tobruk 'I' AA guns:** the OA note lets them be motorized; the gun chart
    forbids it for the 1st to 5th CD Groups until their artillery points are
    gone.

11. **Benina AA** is said to be 0+ but its sheet prints plain Light AA.

12. **19.24 example** moves the 115th Regiment to 21st Panzer; the OA notes say
    the 104th. Suggested: 104th.

13. **VIII/II Engineer Bn** (Benghazi) carries code `bb`, a machinegun code; the
    counter shows engineers.

14. **San Giorgio:** its OA note bars barrage of land targets; 30.17 lets it act
    as artillery into adjacent hexes. The errata book wins.

15. **19.62 addition** speaks of recreating eliminated units that the rule says
    cannot be rebuilt.

16. **German HQ codes `c`, `d`:** the CPA dagger has no key entry. Read as
    "keeps this CPA".

17. **German `h`:** whether the one paradroppable gun is inside or on top of the
    maximum of 7. The sheets start at 7 plus 1, so read as additional.

18. **Bf.110 bomber row** has a bombload but only R capability; possibly a
    misplaced D.

19. **Chart 20.67** (Axis Replacement Point Type Limitations) is named in both
    rulebooks but was not found in the scan.

20. **164th Light** engineer battalion is 200 on the sheet, 220 in the schedule
    and on the counter; its recon battalion is 165th on the sheet, 164
    elsewhere.
