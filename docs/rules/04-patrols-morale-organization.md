# 04 Patrols, Morale, Training, Reserve, Organization (Cases 16 to 19)

Sources: "land pNNN" = errata rulebook (July 2021), 1-based page files; it is
authoritative but prints none of the charts. "scan pNNN" = 1979 scan, 0-based
page files, used for the charts. **[Q]** marks a question listed at the end.
"Default" marks our suggested reading, not a rule. Abbreviations: OpS =
Operations Stage, GT = Game-Turn, CP(A) = Capability Point (Allowance), DP/RP =
Disorganization/Reorganization Point, TOE = TOE Strength Point.

## Data files (`data/04-patrols-morale-organization/`)

| File | Use |
| --- | --- |
| `16.1-patrol-limits.json` | Who may patrol, limits, supply cost, dummy tank limits |
| `16.6-patrol-survival.json` | Losses of the patrol |
| `16.7-patrol-reconnaissance.json` | Units revealed |
| `16.8-objective-loss.json` | Losses in the patrolled hex |
| `16-patrol-odds-derived.json` | Odds computed from the first two tables, for planning |
| `17.4-morale-modification.json` | Morale modifier by Cohesion Level and dice |
| `17.6-training.json` | Training times |
| `17.32-training-locations.json` | Where units and Replacement Points train |
| `17.56-surrender-destruction.json` | Equipment destroyed at voluntary surrender |
| `18-reserve-status.json` | Reserve I and II effects |
| `19.31-`, `19.32-`, `19.33-...-formation-organization.json` | Maximum assigned units, per side |
| `19.4-attachment-costs.json` | Timing and CP cost of each organization action |
| `19.5-maximum-attachment.json` | Extra attachments, all three nationalities |
| `19.7-19.9-special-formations.json` | Battle Groups and anti-tank augmentation |

Overlap: domains 05, 12 and 13 hold earlier copies of 17.6, 19.31, 19.5 (Allied
rows only) and 19.32/19.33. The contents agree. The software should load one
copy; the 04 files cover all sides and add printed Stacking Points and unit
sizes.

---

## 16 Patrols (land p027, p028)

### Eligibility

- **When:** the phasing player's Patrol Phase, only if that player made no
  Anti-Armor or Close Assault attack this OpS (16.21). A Probe is a Close
  Assault. Having barraged does not bar patrolling. **[Q1]**

- **Who (16.11, addition):** Recce types; light tanks (Italian CV 33 and L6,
  Commonwealth Mark VI and Stuart, German Panzer I); motorized infantry;
  mechanized infantry of any nationality.

- **Cohesion (16.15):** a unit at -8 or worse may not supply points.

- **Amount:** at most 2 TOE from any one origin hex, whatever the number of
  units there (16.13). At most 3 Patrol Points into one target hex; points from
  different hexes may combine (16.14). Any number of patrols (16.21). **[Q2]**

- **Range (16.22):** target must be enemy-occupied and within 5 hexes of each
  origin. The path may not use terrain impassable to the units, nor enter an
  enemy-occupied or enemy-controlled hex, except hexes in the ZOC of the unit
  being reconnoitered.

- **Barred targets:** any hex that was barraged or air-bombarded this OpS
  (16.21).

- **Weather (16.17):** neither the origin nor the target may be affected by a
  rainstorm or sandstorm.

- No counters move. CP cost is 0 (6.3).

### Calculation: supply cost (16.16)

Per Patrol Point: **1 Ammunition and 2 Fuel**, taken from the origin hex, spent
whatever happens. For a combined patrol, compute it per origin hex. If the hex
cannot pay, reduce the points sent. Normal fuel rates do not apply (49.12).

### Calculation: resolving one patrol

Inputs: points sent `P` (1 to 3) with their unit types; whether the target has
combat units.

1. The defender must say if the hex has no combat units. For this rule AA/Flak
   and Engineers are not combat units (16.32). If there are none, skip step 2
   and take no losses.

2. **Survival (16.6):** 1d6, minus 1 only if *all* points come from Recce units.
   Read killed/captured. `net = max(0, P - killed - captured)`. The patrolling
   player picks which types are lost. Losses include trucks (16.33). Captured
   points become Prisoner Points. **[Q3] [Q4]**

3. **Reconnaissance (16.7):** if `net > 0`, 1d6 against `net`. The result is the
   number of units to be revealed. If `net = 0`, no information.

4. **Objective loss (16.8):** 1d6, always rolled, even if the patrol died. 1-4
   nothing, 5 one TOE captured (killed instead if the patrol was wiped out), 6
   one TOE killed. The owner picks the point from a combat unit; if there is
   none, in this order: Truck, AA/Flak, Engineer, HQ (16.34).

Planning values are in `16-patrol-odds-derived.json`. Useful facts: a Recce-only
patrol never loses more than 1 point; a mixed or non-Recce patrol loses at least
1 point half the time; the target loses a point 1 time in 3.

### What is revealed (16.5)

- For each unit: historical designation, type, motorized or not, and a TOE
  figure within 2 of the truth, either way (16.51). Not revealed: which TOE
  types make it up (clarification), supplies, trucks (3.6).

- The defender chooses the units (16.52), subject to:

  - Battalion-size units, unless only smaller or larger ones are present (16.53).

  - No HQ or AA/Flak, unless the hex has no combat units. Engineers may be named (16.54).

  - The patrolling player may exclude listed units beforehand (16.55).

- If the number exceeds the eligible units, all eligible units are revealed.

- Software: record a sighting as `reported TOE r` and show the true range as
  `max(0, r-2)` to `r+2`, with date and hex. A tank battalion report may be a
  dummy.

### 16.4 Dummy tank battalions

- Cost 10 Stores in the hex, placed in the Construction Segment. No counter. CPA
  0, no combat value, size of a tank battalion.

- At most 3 per player and 1 per hex. Italian formations may not use them, even
  when mixed with Germans.

- May copy the name of a real tank battalion that is in play elsewhere. When the
  hex is patrolled the owner may report it with any TOE.

- Removed if its formation undergoes any Close Assault, or undergoes Anti-Armor
  fire while having no armor or losing its last armor. Fire at a target whose
  only armor is a dummy may not switch to Close Assault (16.46).

- It counts as armor for barrage and air attack (3.22).

---

## 17 Morale (land p029)

### Basic Morale (17.1)

From the OA sheet, +3 to -3. Fixed, except that Training raises an untrained
Commonwealth rating. A battalion or brigade uses its assigned parent's rating,
unless attached to another force or operating alone. **[Q5]**

### Calculation: Adjusted Morale for a Close Assault or Probe (17.2, 6.27, 15.6)

Inputs per side: units in the assault with Stacking Points, Basic Morale,
Cohesion Level; Raw Offensive and Raw Defensive strengths; Rommel's hex. Do it
after CP and DP for this combat are applied (domain 03).

1. **Largest unit rule (6.27, 15.63).** Take only the largest unit or units by
   Stacking Points. If several tie, average their Cohesion Levels, and average
   their Basic Morale. Round to the nearest whole number (-2/3 becomes -1).
   Attached units are part of their parent. A shell counts one level lower
   (9.28). **[Q6]**

2. **Row:** clamp Cohesion to -17..+8 (17.24).

3. **Roll** d66 and read the modifier from 17.4.

4. **Surrender result:**

   - Basic Morale +1 or better: treat as -4, unless (a) Cohesion is -11 or worse, or (b) the enemy's Raw Offensive strength is at least 3 times this side's Raw Defensive strength (17.26). **[Q7]**

   - Otherwise all of that side's units surrender and become prisoners (17.25; section 28).

   - Both sides surrender: ignore both; no assault takes place and both are Engaged.

5. `adjusted = clamp(basic + modifier, -3, +3)` (17.23).

6. If the units are Axis and stacked with Rommel at the moment of assault, add 1
   **after** the clamp, so +4 is possible (17.28 clarification).

7. Final Adjusted Morale = attacker's minus defender's. Positive shifts the
   assault that many columns to the attacker, negative to the defender (15.61,
   15.62).

Tests (all from the book):

| Basic | Cohesion | Dice | Modifier | Adjusted |
| --- | --- | --- | --- | --- |
| +1 | -4 | 42 | -2 | -1 |
| +2 (average of +3 and +1) | -4 | 43 | -2 | 0 |
| +1 | +2 | 63 | 0 | +1 |
| +2 | -2 | 21 | 0 | +2 |
| +1 | -3 | 53 | -2 | -1 |

Row -4 of the printed table omits dice **56**. **[Q8]**

Planning: the odds of each modifier are `chances_in_36 / 36`. The tool can
combine both sides' rows to show the spread of column shifts. A surrender is
first possible at Cohesion -7 (3 in 36), and certain at -17 unless a special
case applies.

### 17.3 Training of Commonwealth units (land p029)

- Only Commonwealth units train. The Axis trains only Replacement Points (17.3
  clarification, 20.43).

- Units needing it show two ratings on the OA sheet: untrained in parentheses,
  and the maximum. The list is in domain 12 (`untrained_morale_on_arrival`,
  `untrained_morale_override`).

- **Place (17.32):** see `17.32-training-locations.json`.

- **CP (17.33):** the unit must spend no CP in the OpS. Any CP spent for any
  reason interrupts it. **[Q9]**

- **Rate (17.34):** +1 Basic Morale per 6 OpS, never above the maximum. `OpS
  needed = 6 x (maximum - current)`; 3 OpS make one GT, so 6 OpS are 2 GT.

- **Instructor (17.35):** each OpS, a combat battalion that has its designated
  Basic Morale must be in the hex.

  - TOE at least 1/3 of its assigned strength: `ceil(max / 3)`.

  - Infantry divisions and brigades may use an infantry-type battalion. Any unit with tanks needs a tank battalion.

  - One instructor serves as many units as may stack there. Instructors do not count for stacking.

- Optional: untrained units may fight and train later. Combat never raises Basic
  Morale (17.36).

- Neither trainees nor instructors earn the 5 RP for an idle OpS (6.24, whose
  reference to 18.3 should be 17.3).

- Sequence: completion, then start or continuation, in the Training Segment.
  Units in training may not move voluntarily for the rest of the OpS; Reaction
  is allowed but costs that OpS of training.

### Training of Replacement Points (17.6, 20.43)

Infantry 3 OpS, tank or recce 6, gun 1, commando 12 (by the assigned unit). The
OpS of arrival may count. 5 points equal a battalion. Details are in domain 05.

### 17.5 Voluntary surrender

Allowed if all hold (17.52): not during steps b to f of a Combat Segment;
everything in the hex surrenders together; the units are adjacent to an enemy
combat unit and could move straight into its hex. The enemy unit, of any size,
must accept and pay **2 CP**; if it cannot, no surrender (17.54). Infantry
become prisoners; tanks, guns and aircraft become replacements for the captor
(17.51).

**Calculation: destroying equipment first (17.55, 17.56).** After declaring, the
owner names how much to try to destroy.

- Tanks and guns: `floor(designated TOE x (d6 - 1) x 10%)`, so 0 to 50%.

- Trucks and Motorization Points: `floor(designated x (d6 - 1) x 20%)`, so 0 to
  100%.

- Two separate rolls. Not eligible: anything that cannot move, or that moves
  only in the Truck Convoy or Repair Phase (convoy trucks, broken-down
  vehicles).

- Test: roll 4 with 17 tank TOE: floor(17 x 0.3) = 5.

---

## 18 Reserve (land p030)

Purpose: lets a unit wait and still join Continual Movement when not within 2
hexes of the enemy.

1. **Designate** in the Reserve Designation Phase, phasing player only, any
   unit, 0 CP (18.1, 18.26). Marker: Reserve I.

2. **While held:** Reserve I may move one hex per Movement Segment, whatever its
   CP cost, but not into an enemy-controlled hex. Reserve II may not move
   (18.22). **[Q10]**

3. **First Reserve Release Segment** of the phase: release each Reserve I unit
   or flip it to Reserve II (18.13).

4. **Later Release Segments** of the same OpS: Reserve II units may be released.
   Otherwise the status ends with the OpS (18.14).

### Calculation: limits after release

| | From Reserve I (18.23) | From Reserve II (18.24) |
| --- | --- | --- |
| Voluntary CP limit, whole OpS | CPA | floor(CPA / 2) |
| Offensive Close Assaults, whole OpS | 1 | 1, Probes included |
| Penalty | none | 1 DP, once, if it voluntarily joins a Close Assault, Anti-Armor or Barrage |

- The limit counts all CP already spent that OpS. Examples: CPA 10 gives 5; CPA
  25 gives 12.

- "Voluntarily" excludes forced costs such as involuntary retreat.

- With a Phasing assault costing 5 CP (11.2), a leg infantry unit from Reserve
  II can assault only if it spends nothing else. The tool should warn of this.

- A released unit may move in the next Movement Segment only, even if more than
  2 hexes from the enemy (18.25). After that, 8.23 applies again.

---

## 19 Organization (land p030 to p032)

### Terms (19.1)

- **Assigned:** belongs to a Parent Formation. It fills a slot there wherever it
  is on the map.

- **Attached:** represented on the map by the parent's counter, in the same hex,
  functionally one unit.

- A unit has at most one assigned parent and at most one attached parent, and
  they may differ. A unit can itself be a parent.

- **Independent:** not assigned. Division HQs are always independent.

### Costs and timing

See `19.4-attachment-costs.json`. Each action charges **both** the unit and the
parent.

- Assigned units: attach 1 CP, detach 1 CP, any time (19.41, 19.43).

- Non-assigned: attach 2 CP, Reorganization Segment only; detach 1 CP,
  Reorganization or Movement Segment (19.42, 19.44).

- Units detached together may stay attached to each other at no extra cost
  (19.47).

- **Movement (19.44):** a stack that stops cannot move again that segment. After
  a detachment during movement, either the detached unit or the parent must
  stop, unless they move on together as a stack.

- Attaching an assigned unit does not change the parent's stacking value, unless
  the parent was a shell (9.26).

- Check the CPA first: CP above CPA earn DP.

### Assignment (19.2)

- Only in the owner's Reorganization Segment. The unit must be independent,
  already attached, and fit a free slot of the 19.3 chart (19.21, 19.28). No CP
  cost is given.

- A unit with a special structure in its OA sheet follows that, not the chart
  (19.3).

- Parent eliminated: surviving detached units become independent (19.22).
  Assigned unit eliminated or reassigned: its slot is free (19.23, 19.66).

- **19.24** Historical shifts in the OA notes are optional, and possible only in
  the month named.

- **19.25** Commonwealth armored formations change type at GT 19, 71 and 92. New
  slots may be filled; excess units must be un-assigned.

- **19.26** Commonwealth infantry and armored brigades may exchange battalions
  with other brigades or take unassigned ones. A battalion pulled out must get a
  new assignment; it cannot simply become independent. **[Q11]**

- **19.27** Units with an asterisk belong to parents that never came to Africa
  and may not be reassigned, except under 19.26.

### Calculation: is this attachment or assignment legal?

Inputs: parent type, nationality, GT; assigned units; attached units with size,
type, shell state.

1. **Slots.** Pick the 19.31, 19.32 or 19.33 row by formation and GT. Match
   every assigned unit, attached or not, to a slot. No match means it is not
   legal.

2. **Substitutes (19.45).** A non-assigned unit may fill a slot whose unit is
   missing (never in the game, eliminated or reassigned). Its own organization
   must not exceed what that slot's unit would be allowed. Such units do not use
   the 19.5 allowance, and units attached to them do not count as attached to
   the larger parent.

3. **Extras (19.5).** Remaining non-assigned attached units count against the
   19.5 row, on top of the normal organization, even if assigned units are
   elsewhere (clarification).

   - Up to 2 non-Shell company-equivalents are free for any division or brigade equivalent.

   - Other companies count one third of a battalion each: `units = battalions + companies / 3`. **[Q12]**

   - Then check infantry, tank, gun-class and recce limits, companies included.

   - German divisions choose: one brigade plus the stated extra units, or the plain unit count.

4. **Nesting (19.46).** Whatever is attached to a unit also counts as attached
   to the larger parent (except under step 2). Flatten the tree before step 3.

5. Report free slots, excess units, remaining allowance and CP for both parties.

Shell status depends on the 19.3 maximum: a division is a shell at 50% or less
of its assignable brigades attached, a brigade below 2/3 of its battalions, a
battalion below 50% of maximum TOE, artillery below 25% (9.26, domain 02).

### 19.6 Rebuilding (land p032; Replacement Points are in domain 05)

- Never above the ID code maximum TOE. A unit that arrives below paper strength
  may be raised to it (19.6, 19.61).

- **Cost (19.68):** 1 CP to the unit and 1 to its parent for every 2 TOE added,
  in the Organization Phase only. Large additions can cause DP. **[Q13]**

- Eliminated by combat or attrition, not breakdown: may not be rebuilt (19.62).
  An HQ that survives can take new battalions up to its OA number.

- 19.62 addition: a recreated unit whose maximum is 1 or 2 TOE becomes
  independent if its slot has been filled. **[Q14]**

- Eliminated HQ (19.63): revived for **2 Infantry Replacement Points** if at
  least 50% of its assigned units still exist and are not attached to other
  units. Otherwise lost for good.

- Types (19.64, 19.65): Infantry points for infantry types, HQs and Engineers;
  any artillery gun for any artillery unit; any tank for any tank battalion;
  Heavy Weapons need Infantry plus Gun points; Recce units take Recce points or
  light tanks (20.5).

### 19.7 Axis Battle Groups

Formed only in the Organization Phase from units in one hex, within stacking
limits. Limits are in `19.7-19.9-special-formations.json`:

- German: 4 battalions of any type, with at most 1 tank and 2 infantry, plus 2
  companies.

- Italian: 3 battalions, with at most 2 infantry and 1 armor, plus 1 company; at
  most 2 groups at once; no counters supplied.

- Further limits printed on the German sheet (artillery, Italian units) are in
  domain 13.

### 19.8 Axis HQ anti-tank batteries

- Any brigade-level Axis HQ with an infantry-type symbol, Battle Groups
  included, may hold up to **6** anti-tank TOE of one gun type. The first
  assignment must be at least **3**. No captured guns.

- Condition when adding: every Axis anti-tank unit on the map, Tripoli-Tunisia
  boxes included, is at 67% or more of maximum TOE. **[Q15]**

- Points train as guns (1 OpS). The HQ takes the CPA of the guns and stays at 0
  Stacking Points. If all are lost, a new type may be chosen.

### 19.9 Commonwealth infantry anti-tank

- From **GT 75**. Infantry battalions with CPA 10 or 10+ and offense/defense
  Close Assault 1/2 or 2/2.

- Maximum 2 TOE if CPA is 10+, 1 if CPA is 10.

- Barred while any anti-tank regiment assigned to a parent of the battalion is
  below maximum TOE (19.96).

- Points train as guns (1 OpS), take the infantry's CPA (10 on foot, 20 or 25
  motorized), and never affect shell status.

---

## State to track

- **Player, per OpS:** made any Anti-Armor or Close Assault attack; hexes
  barraged or bombarded; hexes under storm.

- **Patrol log:** origin hexes, points and types, target, supply spent, three
  die rolls, losses, units reported with reported TOE. Points already used per
  origin and per target.

- **Dummy tanks:** hex, claimed name; count per player.

- **Unit:** Basic Morale (maximum and current), Cohesion Level, training OpS
  completed toward the next point, instructor in use, CP spent this OpS.

- **Reserve:** none, I, II; released from I or II; offensive assaults made
  since; DP penalty applied; loop number of the phase.

- **Organization:** assigned parent, attached parent, asterisk flag, substitute
  flag, free company flag, slot filled, formation type by GT.

- **HQ and infantry:** anti-tank TOE held and gun type.

## Dependencies

- 01: CP, Cohesion, sequence, largest-unit rule (6.27). 02: ZOC, terrain, shells
  (9.26 to 9.28), Continual Movement (8.23). 03: Raw strengths, assault
  procedure, anti-armor. 05: Replacement Points. 09: ammunition and fuel in the
  hex, Stores for dummies. 12 and 13: units, morale ratings, OA notes. Section
  28: prisoners. Section 29: storms.

## Errata that change results

- 16.11: L6, Stuart and mechanized infantry may patrol.

- 16.51: TOE types are not revealed.

- 17.28: +4 is possible with Rommel.

- 19.5: attachments are additional to the assigned organization, even when
  assigned units are absent.

- 19.62: 1 or 2 TOE units, see above.

- 17.3 (clarification only): Axis training centers serve Replacement Points
  only.

- Book difference: the 2021 text drops the 20.43 training schedule. The 1979
  text and chart 17.6 supply it.

## Ambiguities and defaults

1. **When patrols are barred.** 16.0 says no Anti-Armor or Close Assault took
   place in the OpS; 16.21 says the phasing player made none; 48.0 says no
   combat at all. Default: 16.21, the specific case.

2. **Scope of the 2 and 3 point limits.** Per patrol, or per Patrol Phase?
   Default: per phase, for each origin hex and each target hex.

3. **1/1 result against a single point.** Killed or captured is not stated.
   Default: killed; let the players change it.

4. **What a captured point yields.** 16.33 makes all captured points Prisoner
   Points, while 28.11 limits prisoners to infantry TOE. How many trucks a lost
   motorized point takes with it is also not stated. Default: Prisoner Points as
   in 16.33; the player enters truck losses.

5. **Morale of a unit attached elsewhere or alone (17.1).** The rule names the
   exception but not the alternative. Default: the unit's own OA sheet value;
   inside a larger parent, the largest-unit rule decides.

6. **Averages ending in .5.** "Nearest" is given without a tie rule, and 15.63
   does not mention rounding for Basic Morale. Default: away from zero, as an
   option.

7. **3 to 1 test (17.26b).** It is worded for a defender only. Default: apply it
   only to the defending side. It is also unclear whether an untrained unit
   tests its current or its maximum rating. Default: current.

8. **Cohesion -4, dice 56.** Missing from the printed table. Default: -2,
   extending 42 to 55; the data leaves it unassigned.

9. **Interrupted training (17.33).** Not stated whether earlier OpS are lost.
   Default: only the current OpS does not count; progress is kept.

10. **Reserve and other actions.** Not stated whether the free hex of Reserve I
    uses CP, or whether held units may barrage or must meet mandatory combat
    (10.3). Default: charge the CP, and warn.

11. **19.26 exchange.** Not stated whether a pulled battalion can wait
    unassigned within the segment. Default: check only at the end of the
    segment.

12. **Company arithmetic.** Three companies equal one battalion, but fractions
    are not covered. Default: round the total up to whole units after the two
    free companies.

13. **Odd Replacement Points.** 1 CP per 2 TOE; one point left over is not
    covered. Default: round up.

14. **19.62.** The text bars rebuilding eliminated units while the addition
    assumes 1 or 2 TOE units can be recreated. Default: allow recreation only
    for those units, and flag it.

15. **67% test (19.82).** 2 of 3 TOE is 66.7%, below 67% if read literally.
    Also, 19.82 says "at any point" but the 1979 chart notes say from GT 75.
    Default: literal 67%, with a warning before GT 75.

16. **Italian motorized division artillery** is drawn as a battalion, others as
    a regiment. Default: as printed.

17. **Chart dates.** 19.31 changes at GT 71 and 19.5 at GT 68. Both are used as
    printed.
