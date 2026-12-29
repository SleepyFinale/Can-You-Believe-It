# 03 Combat (Cases 11 to 15)

Sources: "land pNNN" = errata rulebook (July 2021), 1-based page files. "scan
pNNN" = 1979 scan, 0-based page files. The errata book prints none of the
charts, so tables come from the scan with errata applied. Items marked **[Q]**
are ambiguous or contradictory and are collected at the end. "Suggested" marks
our reading, not a rule.

## Data files (`data/03-combat/`)

| File | Use |
| --- | --- |
| `11.2-combat-cp-costs.json` | CP cost per Combat Segment |
| `8.37-combat-shifts.json` | Combat columns of the Terrain Effects Chart |
| `12.6-barrage-crt.json` | Barrage results by target class |
| `12.53-facility-barrage-columns.json` | Column selection on table 41.5 for facility barrage |
| `14.6-anti-armor-crt.json` | Anti-armor Damage Points |
| `15.53-organization-size.json` | Size shift |
| `15.79-close-assault-crt.json` | Close Assault results, both sides |
| `15.89-prisoners-captured.json` | Percent of losses captured |

## Sequence of a Combat Segment (11.0 Procedure, land p013, p020)

1. **Position**: both players secretly put each Gun unit Forward or Back for the
   whole segment.

2. **Barrage**: secret plot, both sides fire. Results apply after all barrages.

3. **Retreat Before Assault**: non-Phasing player only.

4. **Force assignment**: both secretly assign TOE Strength Points to Anti-Armor,
   Close Assault, or withhold. A point does one job only. The Phasing player
   also decides which assaults are Probes.

5. **Anti-Armor**: both sides fire simultaneously. Losses come off before Close
   Assault, so recompute strengths.

6. **Close Assault**: resolved hex by hex; each result applies before the next.

"Phasing" is the player whose turn it is and always the attacker in Close
Assault.

**When combat is mandatory (10.31 to 10.36, Phasing player only):** every hex
holding enemy units that exert a ZOC on the Phasing player's combat units must
be barraged (Holding Off) or Close Assaulted. Exempt: friendly units that are
only artillery, anti-tank, AA or non-combat, or that are pinned.

- Holding Off needs Actual Barrage Points >= the number of enemy non-gun
  battalion-equivalents of at least 1 Stacking Point in the hex.

- A Probe satisfies the duty only if the *basic* differential is -4 or better.

- If a unit can do neither, it retreats 3 hexes, paying all CP, and gains 3 DP
  on top of any from moving. It may not enter an enemy ZOC; if forced to, it
  surrenders.

## 11 General calculations

### Raw and Actual strength (11.3)

- Raw = sum over TOE points of (rating x TOE points used). Units with mixed
  weapons use each weapon's own rating (land p011).

- Actual = Raw / 10, rounded to nearest, .5 up. Total all Raw first, including
  units from different hexes against one target; divide once (11.34).

- Raw 0 to 4 gives Actual 0 (11.33).

- Anti-aircraft strength is not divided by 10 (11.37).

- Armor Protection and Vulnerability are never multiplied into strength; they
  are points absorbed per TOE lost (11.38).

- **Close Assault or Probe only:** if *both* sides have Raw below 10, use Raw as
  Actual (11.33, 15.28).

**Erratum trap:** 11.32 is printed "(Combat Rating x TOE) x10 (major correction:
x10 was originally +10)". Read as divide by 10. The heading text of 11.3, 11.34,
every example, and the scan's summary 11.4 all divide.

Test values: 11.4 -> 11; 11.5 -> 12; 108 raw -> 11; 65 raw -> 7; 63 raw -> 6; 38
raw -> 4.

### CP cost (11.2)

Use `11.2-combat-cp-costs.json`. Inputs: role, list of actions per hex. Output:
the maximum applicable cost, charged to every unit in the hex including those
withheld (11.25).

- Phasing maximum 5 and non-Phasing maximum 3 per Combat Segment. A second
  Combat Segment in the same OpStage costs again.

- Probing units in a hex that also barraged pay 5 (11.26).

- Defending against a full assault whose final differential is -4 or worse costs
  1; against such a Probe, 0 (11.27, 15.96). The chart adds that this holds only
  if the units were neither barraged nor barraging.

- CP are spent, and DP for exceeding CPA are applied, **before** the Close
  Assault is resolved, so they affect the morale roll (6.22).

- If the defender leaves by Retreat Before Assault and no combat follows,
  neither side pays combat CP (1st RNF example, land p013).

### Ammunition (50.1, 50.2, scan p107; owned by the logistics domain)

Per TOE point used: Barrage 4, Anti-Armor 3, Close Assault 2 for armor, guns,
machinegun and heavy-weapons infantry, 1 for other infantry (addition, airlog
p021, 50.2). Same rate for attack and defence. Paid when fired, from ammo in the
hex, not from 2nd/3rd line convoy trucks. Firing with fewer TOE points saves
ammo.

### Supply effects on combat (other domains, needed here)

- **No fuel (49.4, addition):** motorized infantry must dismount to assault;
  mechanized, tank, armored car and recce units may not Close Assault or fire
  anti-armor offensively. All defend at normal strength, but the attacker gets
  **2 columns** if defending tank-type units have no fuel.

- **No water (52.51, 52.52):** vehicles and infantry may not assault
  offensively. Vehicles halve total Raw strength when defending, before
  converting to Actual; infantry defends at half strength.

- **No ammunition:** see 15.15.

## 12 Barrage

**Who:** any unit whose TOE points have a Barrage Rating, with ammo, against an
adjacent hex regardless of terrain and with no line of sight limits (12.31,
12.35). Both players may barrage.

### Position (12.1)

| | Forward | Back |
| --- | --- | --- |
| Combine fire with other artillery | Yes, across hexes; Italians only within one hex (12.14) | No |
| Split TOE points between targets | Yes | No |
| Join anti-armor or Close Assault | Yes, with ratings and ammo | No |
| Exposed to Close Assault vulnerability loss | Yes | Only in an Overrun |

The whole unit takes one position. A Heavy Weapons unit whose guns are Back is
out of anti-armor and Close Assault entirely (12.16).

Vulnerability in use: Phasing guns in offensive Close Assault, half, rounded up
(7 -> 4). Guns used for anti-armor, 2 (12.19, 14.14). Higher is safer.

### Targets (12.2, 3.22)

- A target is one battalion or company counter with a Stacking Point value,
  engineers included. Not targets: trucks, SGSU, and HQs with no TOE points or
  only parenthesized Close Assault points. Dummy tank battalions and
  Commonwealth warships are allowed.

- The defender reveals only the number of targets and each one's class:
  infantry, armor or gun. A specific unit may be named only if already known.

- Class (3.22): any Artillery, Anti-Tank, HQ or Recce unit whose weapons have an
  Armor Protection Rating is **armor**. A gun unit with some armored and some
  unarmored weapons counts as two targets. Infantry and HQs with barrage
  capability are **gun**.

- Each target may be barraged once per segment *from each adjacent enemy hex*;
  Forward units may combine into one barrage (12.32).

### Calculation: barrage a unit

Inputs: firing TOE by weapon, positions, nationality, target class, target
terrain and fortification, whether the hex is a Major City, trucks present.

1. Actual Barrage Points (11.32). Warships use their Gun Rating directly as
   Actual points, halved for battleships and heavy cruisers firing at the hex
   next to their coastal hex; no ammo (30.2).

2. Shift left by the single **best** barrage shift, never cumulative (12.34).
   Hexsides never matter. Armor targets get the fortification shift only in a
   Major City hex (chart note 12).

3. Roll two dice, sequentially (larger die = tens), on `12.6-barrage-crt.json`.

4. Truck roll: if trucks are attached to the target or its parent in the hex,
   roll again on the truck rows, using the points **without** terrain shift
   (12.46 clarification). Losses spread evenly by truck and cargo type,
   defender's choice.

5. Apply all results after every barrage.

Results: a number is TOE points lost. For infantry and armor, any number also
pins. Guns and artillery HQs are never pinned. Motorized infantry also loses one
Truck Point per TOE lost.

A shift off the left edge is treated as no effect (suggested reading of 12.34).

**Pinned** applies to that battalion only, not its division. Until the end of
the Combat Segment it may not move, Retreat Before Assault, fire anti-armor or
join Close Assault, but it still suffers casualties. Units in Level 3 cities
ignore Pinned (25.24). Air-bombardment pins differ (41.9, air domain).

### Artillery against warships (30.35)

Artillery with Vulnerability 6 or more, and emplaced guns, may fire at enemy
ships in the *same* hex, and then not at land units that Stage. Total **Raw**
points, halve them (emplaced guns are not halved), and use the result as Bomb
Points on table 41.5. Rounding of the half is not stated. The effect is lost Gun
Rating points.

### Barrage on facilities (12.5)

Targets: Major Cities, fortifications, roads, railroads, supply dumps, air
facilities. Results are on table 41.5 (air domain). Column choice is in
`12.53-facility-barrage-columns.json`: **Actual** points for most, **Raw**
points for supply dumps and air facilities (78 raw uses 41-80). Flying boat
alighting areas are immune (36.4). Fortifications and city levels are reduced
only by barrage or bombing (25.14).

## 13 Retreat Before Assault

- Any non-Phasing unit that is not pinned and whose Cohesion is better than -26
  (13.1).

- It is ordinary voluntary movement: terrain CP, fuel and breakdown all apply
  (13.21).

- Pay to break off first: 2 CP from Contact, 4 CP if Engaged (13.22, 8.65,
  8.66).

- Starting adjacent to an enemy combat unit: no CP limit. Otherwise: at most 4
  CP or one hex, whichever is greater (13.23, 13.24).

- Must stop on entering an enemy ZOC and may not go directly from one enemy ZOC
  to another (13.26). A friendly combat unit in the hex cancels the ZOC (10.26).

- May try to blow a supply dump in its hex for one-third of basic CPA, rounded
  up, and must then leave whatever the result (13.25, 54.14).

- If it ends in a hex that is then attacked, it is exposed to anti-armor fire,
  may not fire or add its Close Assault rating, may not be withheld, and counts
  in the loss base (13.28, 14.12, 15.12).

## 14 Anti-Armor

**Who fires:** units assigned to Anti-Armor with an Anti-Armor rating. Not guns
that are Back, pinned units, or units that Retreated Before Assault.
**Who can be hurt:** TOE points with an Armor Protection Rating assigned to
Anti-Armor or Close Assault. Withheld armor, Back SP guns and (from the rulebook
example) pinned armor are immune.

- A target hex is fired on once per segment, all firing hexes combined (14.22).
  The non-Phasing side fires at the Phasing armor assaulting that hex.

- A parenthesized Anti-Armor rating is usable only if no unparenthesized one is
  present (14.15, addition).

- A Phasing unit may send points to different hexes (14.27).

### Calculation: anti-armor fire

1. Actual points from Raw (11.32). Raw 1 to 4 uses column 0.

2. Shift left: the best one of the in-hex terrain or fortification effects,
   **plus** the hexside effect (14.33), plus 1 if minefields apply (26.26). See
   `8.37-combat-shifts.json`. The chart says the slope or ridge hexside shift
   needs *all* attackers to cross it.

3. A result below column 1 uses column 0 (14.35).

4. Roll two dice sequentially. If the firer is the **Phasing** player, read one
   row higher up the table (chart modifier, not in the rules text).

5. Result is Damage Points.

Prohibited (14.34): no fire by or against Phasing points assaulting through a
ridge or down a slope with no road or track, or down an escarpment with no
track. Up an escarpment: prohibited (chart).

### Applying damage (14.4)

- The owner removes TOE points whose Armor Protection Ratings total **at least**
  the damage. He chooses which, across all exposed armor in the hex whatever its
  assignment. Excess beyond all armor is ignored. The tool should list the
  cheapest sets.

- Tanks destroyed leave a Destroyed Tank marker; record nationality, type and
  number. Other vehicles are simply removed.

- **Halftracks (14.48):** if they are the only exposed armor, double their Armor
  Protection. Each TOE lost also loses its Truck Points. Addition: at most **2**
  halftrack-motorized TOE points lost per segment, whatever the damage.

- **SP guns (14.47, important correction):** use Armor Protection like any
  armor. The original "plus Vulnerability" is void. SP guns barraging Back are
  neither affected nor usable for losses.

- Destroying the last armor also eliminates a dummy tank battalion (16.46).

### No armor in the target hex (14.23)

If the target has no armor at all, up to half the firing points, **rounded
down**, may move to Close Assault this segment. Not allowed if the only "armor"
is a dummy tank battalion (16.46).

### Capturing destroyed tanks (14.5)

An enemy entering the marker's hex with no combat units of the owner there must
at once eliminate or capture the points. Captured points may be moved up to 3
hexes immediately, avoiding enemy units, enemy ZOC and impassable terrain. After
that they are normal repair candidates.

## 15 Close Assault

### Participation (15.1)

- Committed units add Offensive (Phasing) or Defensive (non-Phasing) ratings.
  Points assigned to Anti-Armor do not.

- **Out of ammo (15.15):** adds nothing, but defenders still count in the loss
  base. If *every* defender is out of ammo, the whole hex surrenders. 50.12
  correction: the trigger is being assaulted by **either Anti-Armor or Close
  Assault**; being barraged or merely in a ZOC does not trigger surrender. So
  check for surrender in the Anti-Armor step too. 15.88 says any out-of-ammo
  unit assaulted surrenders **[Q1]**.

- Cohesion -17 or worse: surrenders when assaulted (15.88). -26: surrenders when
  an enemy combat unit moves adjacent (6.26).

- **Parenthesized ratings (3.4, 15.17):** usable only when attacked with no
  friendly unparenthesized combat unit in the hex. When stacked with combat
  units they are left out of the loss base unless the owner wishes, and may
  absorb at most 25% of losses. Exception: when one assault covers two hexes and
  one holds only such a unit, it may use its rating.

- **15.18:** if all defenders are parenthesized and attacker Raw >= 3 x defender
  Raw, the attacker ignores the first 20% of his losses, and a defender loss of
  20% or more means all survivors are captured if any attackers survive.

- Motorized units may never assault up an escarpment, even on a track, nor into
  a Salt Marsh. Dismount infantry first (15.34).

- A combat unit in the ZOC of an enemy it cannot attack must retreat one hex
  unless another unit attacks that enemy (15.34).

- Each enemy hex is assaulted once per segment (15.23), from any number of
  hexes. One assault may cover several hexes if all are adjacent to the
  attacker's hex and to each other (15.24).

- **No defender allocated (15.29):** all units there retreat 3 hexes and gain 3
  DP plus movement DP. No attacker allocated: no assault.

### Full assault or Probe (15.25, 15.91)

Committed TOE = points the assaulting units commit to Close Assault this
segment, over all hexes. If below 50% of available TOE, every assault by them is
a Probe. Example: 7 available, 2 + 1 committed = Probes; 3 + 1 = full.

Probe differences: 2 CP; Engaged results ignored and no Contact (15.93);
revealed after resolution (15.94); if every probing unit is Recce-type, its
losses are "reduced by 10%" **[Q2]**; final differential worse than -3 costs the
defender 0 CP. Everything else is identical.

### Calculation: Close Assault

Inputs per side: committed TOE and ratings by unit and hex, tanks versus
infantry-type TOE, largest unit size, basic morale, cohesion, terrain, hexsides,
fortification, minefields, engineers, fuel, water, ammo, pinned and withheld
units.

1. **Raw** per side, after anti-armor losses.

2. **Actual** per side. If both Raw < 10, use Raw. Otherwise Raw < 5 is 0.

3. **Combined Arms (15.4)**, each side: unsupported = tank TOE - (infantry +
   machinegun + heavy weapons TOE) assaulting from the same hex, minimum 0.
   Tanks only, not recce or SP. Reduce Actual by ceil(unsupported / 3), maximum
   4, and never below zero for the tanks.

   The erratum fixes the example: 4 unsupported tanks of rating 7 give 28 raw, Actual 3, less 2 = **1** (originally printed 2).

4. **Basic differential** = attacker Actual - defender Actual. Convert to a
   `columnIndex`.

5. **Column shifts**, all cumulative; positive favours the attacker:

   | Shift | Amount | Case |
   | --- | --- | --- |
   | Terrain in hex, fortification, hexside | table 8.37; in-hex, fortification and hexside add together | 15.35 |
   | Raw superiority of at least 2 to 1 | 2 for the superior side | 15.51 |
   | Largest unit size | table 15.53 | 15.53 |
   | Morale | attacker adjusted - defender adjusted | 15.6 |
   | Unpinned Engineer battalion, or HQ with engineer capability, attached to the assaulters, against a fortified hex that is not a Major City | +1 | 23.24 |
   | Attackers in an enemy minefield, or defender in own minefield | -1, once | 26.26, chart note 13 |
   | Defending tank-type units without fuel | +2 | 49.4 |
   | Hex holds only a unit with no Defensive rating | +3; attacker takes no casualties; 15.51 does not apply, 15.53 does | 15.54 |
   | All defenders pinned: defend at strength 0 | +2, replacing 15.51 | 15.56 (addition) |

   Hexsides: if any unit attacks through a hexside, the shift applies as if all did (15.33). Only one hexside type counts, unless one hexside carries two types. Exception: a downhill bonus and a defender's hexside bonus offset, for example +1 - 3 = -2 (15.36).

6. **Clamp** `columnIndex` to 0..17. The shift counts *columns*, so from the "+5
   to +6" column one step right is "+7 to +8". Indexes 15 to 17 are **Overrun**
   (15.77), never voluntary.

7. **Each side rolls two dice once** on its own part of
   `15.79-close-assault-crt.json`. The sequential reading gives the loss
   percentage. The sum gives Captured, Engaged (attacker's roll) and Retreat
   (defender's roll). A 0% loss can still bring Engaged or Retreat (15.76).

8. If Captured, roll one die on `15.89-prisoners-captured.json`.

9. Apply losses, retreat, engaged, DP and RP.

### Morale input (15.6, 17.2; morale domain owns table 17.4)

Each side: Basic Morale of its largest unit, averaged if several are equally
largest (6.27, 15.63); modified by table 17.4 using Cohesion after this combat's
CP; clamp to -3..+3; then +1 if Axis units are stacked with Rommel, so +4 is
possible. A Surrender result ends the combat, subject to 17.25 and 17.26.

### Losses (15.8)

**Loss base (Raw points):** committed Raw. The defender adds Raw of pinned units
and units that retreated into the hex; units without ammo also count. In an
Overrun he adds everything withheld and all guns, Forward or Back **[Q3]**.

**Raw lost** = base x (table % + 10% per retreat hex not taken).

- Attacker rounds **up**. Defender rounds **down**, but **up** in an Overrun
  (15.77).

- Remove TOE points worth at least Raw lost, using Offensive ratings for the
  attacker and Defensive for the defender.

- Losses across several hexes are split in proportion to each hex's Raw
  (15.83e).

**Guns (15.84):** Forward guns (all guns in an Overrun) take an *additional*
loss: Vulnerability points >= 50% of Raw lost, at least 1 if any Raw was lost.
Remove whole TOE points until covered. Use the modified Vulnerability above.
AA/Flak units are exempt. In the rulebook example this also applies to the
attacker's Forward guns. Emplaced guns (CPA 0) have no Vulnerability Rating
(3.4).

**Captured (15.85, 15.86):** captured = ceil(% x Raw lost), taken out of the
losses, not extra. The loser chooses the types. One infantry TOE = one Prisoner
Point; guns and tanks go to the captor, usable once repaired (28.3).

**30% rule (15.87, 6.21):** a side losing 30% or more in one assault gains 3 DP
on all units involved, including the parent formation. Both sides can suffer it.

### Retreat, Engaged, Contact

- Retreat: all units in the hex, including pinned and withheld, go at least that
  many hexes from the enemy, towards the nearest supply dump or city, paying CP.
  Stacking limits apply, and a stack may split (9.35). No retreat into an enemy
  ZOC unless a friendly combat unit is there (10.23, 10.26).

- Each hex not retreated adds 10% to the loss. The player may choose this.

- Units in or reaching a Major City may ignore the retreat, or the rest of it,
  free (15.82).

- Retreat overrides Engaged (15.74). Engaged marks all involved units until the
  end of the OpStage. If neither occurs, units still adjacent are in Contact.

- **3 RP** to each unit in an assault that makes the defender vacate its hex
  completely (6.24). Retreats Before Assault do not count.

- There is no advance after combat; entering the hex costs CP in the next
  Movement Segment (10.24).

## Errata that change the math

1. 11.32: divide by 10 (see trap above).

2. 14.47: SP guns use Armor Protection only.

3. 14.48: at most 2 halftrack-motorized TOE lost per segment.

4. 14.15: when parenthesized anti-armor ratings may be used.

5. 12.46: trucks get no terrain benefit.

6. 12.44: Pinned affects a battalion, not its division.

7. 15.56: all-pinned defenders, strength 0 and +2 columns.

8. 15.4: example corrected, confirming rounding up of thirds.

9. 15.53: brigade rows corrected; now agrees with the scan's chart.

10. 15.79: defender, +4, 10% row is 34-45. Applied in the JSON.

11. 41.5: Barrage Points headings corrected. Applied in the JSON.

12. 50.2: ordinary infantry uses 1 ammo per TOE in combat. 50.12: a unit without
    ammo surrenders only when assaulted, by Anti-Armor or Close Assault.

13. 15.27: the same dice are also summed for retreat, captured and engaged.

14. 49.4: fuel effects, including the +2 columns.

## State to track

- Per TOE group: weapon type, strength, assignment (anti-armor, close assault to
  hex X, withheld).

- Per unit, for the segment: gun position, pinned, retreated before assault,
  target classes known, ammo spent.

- Per unit, for the OpStage: CP spent, Engaged, Contact, reserve-release limits
  (18.23, 18.24: one offensive assault).

- Per unit, lasting: Cohesion, Basic Morale, TOE, first-line trucks, ammo, fuel,
  water status, parent.

- Per hex: fortification level and damage, minefield owner and type, Destroyed
  Tank markers with contents, targets already barraged from each hex, already
  fired on, already assaulted. Warships: fired this OpStage.

- Per side: prisoners, captured equipment.

## Dependencies

3.22 classes and weapon ratings (unit data domain); 6.x CP and cohesion; 8.37
movement columns, 8.6 breaking off; 9.2 unit equivalents and shells; 10.x ZOC;
16.4 dummy tanks; 17.x morale and table 17.4; 18.2 reserve; 21/22 breakdown and
repair; 23 to 26 engineers, fortifications, minefields; 28 prisoners; 30.2
ships; 41.5, 41.9 air; 49 to 52 supply; 54.14 dumps.

## Test cases

| Case | Input | Expected |
| --- | --- | --- |
| 12.33 | 12 barrage points, Level 2, clear, gun target | column 7-8 |
| 14.43 | 5 anti-armor points, roll 35 | 7 damage; M/13 (3) + 2 x M/11 (2 each) covers it |
| 15.32 | basic +4, Mountain | +1 column |
| 15.51 | 24 raw against 12 raw | +1 basic, +3 column |
| 15.73a | attacker at +3, roll 34 | 5%, not Engaged |
| 15.73d | defender at +3, dice 1 and 2 | 20%, Captured |
| 15.4 | 2 unsupported tanks, rating 7 | Actual 1 - 1 = 0 |
| 15.64 | attacker +2 basic, cohesion -4, roll 43; defender +1, cohesion +2, roll 63 | 0 against +1 = 1 column left |
| Example p027 | attacker 42 infantry + 21 tank raw; defender 10 + 28 with 2 unsupported tanks; morale +2 against -1; Rough | 6 against 3, basic +3, shifts +3 and -2, column +4 |
| same | attacker rolls 32 on 63 raw | 5%, 3.15 -> 4 raw; 2 Vulnerability -> 1 gun TOE |
| same | defender rolls 21 on 70 raw (32 pinned) | 15%, 10.5 -> 10 raw, Captured, retreat 1 |

## Ambiguities and contradictions

Printed conflicts:

- **15.79 gap:** defender at +2 has no result for dice 34, 35 or 36 (10% ends at
  33, 5% starts at 41). No erratum. Stored as null; the tool must ask.

- **Level 2 fortification in Close Assault:** the chart gives 3 columns; the
  example in 15.35 uses 2 (still so in the errata book). 25.22 and 15.31 defer
  to the chart, so the JSON has 3.

- **Barrage example (land p027)** treats *low* rolls as pinning (25 pins a tank
  battalion on 7-8; 61 misses infantry on 5-6), the reverse of the printed
  table. The table is internally consistent and is used.

- **Anti-armor example (land p027):** the non-Phasing fire of 2 points at
  Phasing tanks in Clear, roll 55, is given as 3, which is column 1; column 2
  gives 5. That implies the defender's terrain also shifted his own fire. 14.32
  and 14.34 speak only of the defending armor's terrain. Decide whether defender
  terrain shifts his outgoing fire.

- **15.89:** the example uses 33% for a die of 4; table and 15.73d say 50%.

- **15.64e** says Commonwealth morale is +2; it is +1. The result of -1 is
  right.

- **Ridge and down slope:** 14.34 forbids fire without a road or track, while
  the chart gives shifts. Read: shifts apply where a road or track crosses. The
  chart's "his forces may not be harmed" for down escarpment is a further
  variant.

Unclear rules:

- **[Q1]** 15.15 (surrender only if all defenders lack ammo) against 15.88 and
  50.12 (each such unit surrenders).

- **[Q2]** 15.95 "reduced by 10%": 10 percentage points or one tenth.

- **[Q3]** 15.16 and 15.83d count withheld defenders in losses; 15.83b adds them
  to the base only in an Overrun. Defender anti-armor points are not addressed
  either; the example leaves out the anti-tank guns.

- 15.83c rounding in an Overrun for the attacker is unstated; suggested still
  up.

- Combined Arms with several assaulting hexes: whether the cap of 4 and the
  rounding are per hex or per assault, and whether it applies when Raw is used
  as Actual.

- 15.28: one side below 5 Raw with both below 10. Suggested: use Raw for both.

- 15.28 and 15.51: whether 2 to 1 applies against 0 Raw. Suggested: yes, except
  15.54 and 15.56.

- 15.87: "30% of the TOE Strength Points committed" is a TOE measure, while
  losses are computed in Raw. It is also unclear if the 10% per hex not
  retreated, or anti-armor losses, count.

- 26.26: whether the minefield shift adds to in-hex terrain for anti-armor,
  where 14.33 allows only the best. Suggested: adds.

- 11.24 and 11.26: a Phasing unit that both undergoes barrage and probes.
  Suggested: maximum, 3.

- 12.32: "once from each adjacent enemy-occupied hex", so a target may be hit
  several times from different hexes.

- Large unit size: whether withheld or anti-armor points count. The chart says
  all TOE taking part in combat in that hex, not only Close Assault.
