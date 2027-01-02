# Player's guide

How to use CNA Campaign Staff during a game. To get it running, see the
[README](../README.md).

- [How the app works](#how-the-app-works)

- [Starting a game](#starting-a-game)

- [Playing a stage](#playing-a-stage)

- [The pages](#the-pages)

- [Saving, backing up and moving games](#saving-backing-up-and-moving-games)

- [House rules](#house-rules)

- [What the app does not work out](#what-the-app-does-not-work-out)

- [If something goes wrong](#if-something-goes-wrong)

## How the app works

**Plan first, then record.** Most pages have the same two halves. You fill in
what you want to do, and the app shows what it takes and what stands in the way.
Nothing changes in your game until you press the button that records it.

**Messages.** A plan can carry several kinds:

| Message | Meaning |
| --- | --- |
| Not allowed (red) | Breaks a rule. You can still do it, and the log notes it. Most buttons ask for a second press. On **Plan a move** the button reads **Commit against the rules** and records at once. |
| Cost or warning (amber) | Allowed, but it costs something or puts you at risk. |
| Note (gray) | Worth knowing. |
| Needed | Something is missing or impossible. Fill it in first. |

Numbers in brackets, such as [8.17], are case numbers in the rulebook.

**Dice.** Roll your own dice and type the result, or press **Roll**. A two-dice
result is read as one number, with the physically larger die as the tens. If
your dice are the same size, agree which one is the tens before you roll. A 3 on
that die and a 5 on the other are 35, not 53.

**Undo** takes back the last entry, and can go back through the last three
stages. Everything recorded is on the **Log** page.

**Your side only.** A game holds one side's books. Where a result depends on the
enemy, you type in what they tell you, such as the size of a defending force.
When a fight ends, each player records their own losses.

## Starting a game

Press **New game** and choose a name, your side and a scenario. The app has the
eight printed scenarios with their set-ups, from Graziani's Offensive to the
full campaign.

A scenario opens on the **Set-up** page:

1. **Place everything that is fixed** puts every unit, dump and facility with a
   printed position on its hex.

2. The rest is your choice. The page lists each group with where it may go and
   how much is left: units, trucks, air facilities, supplies.

3. Planes and pilots are entered on the **Air** page.

4. Attach units to headquarters on the **Forces** page.

The Set-up page stays until you end the first Operations Stage, in case you want
to look something up.

**Joining a game already under way?** Choose **Another date** and add your units
by hand on the **Forces** page. For a scenario, **I set this game up by hand**
stops the reminders to finish its set-up.

## Playing a stage

A usual Operations Stage goes like this:

1. **This turn:** follow the sequence of play from the top. Links beside the
   steps open the right page. Steps the app records tick themselves; tick the
   others yourself.

2. Set the weather with the **Weather** button at the top. It changes movement,
   breakdown, water and flying.

3. In the first stage of a Game-Turn, issue **Weekly stores**. In every stage,
   issue **Water**.

4. Move, fight, move again, using **Map**, **Plan a move** and **Fight**.

5. Look at **Needs attention** on **This turn**. It lists what is overdue, short
   or over a limit.

6. Press **End Operations Stage**. The app lists what is still open. It then
   recovers Cohesion for units that spent no CP, and clears CP and Breakdown
   Points.

**Playing the full game?** Air and sea steps are hidden at first. Tick **Air
game** and **Ships and coastal shipping** on **This turn** to add them. In a
land-only game, leave them off.

## The pages

### This turn

The sequence of play, what needs attention, and what arrives in the next four
Game-Turns. It also has initiative odds, Reserve status and dice.

**Notes** are for plans and promises the app cannot know, such as "send the
empty convoy back to Tobruk". Give a note a Game-Turn and stage, and it comes up
under Needs attention when it is due. Give it a hex, and it shows on the map
page when you click that hex.

### Computer

Lets the computer play your side for one Operations Stage. It works beside
VASSAL or a real board. With the live link (see **VASSAL** below) its moves are
made in VASSAL for you, and it reads the enemy's counters from the board there.
Without it you make the moves from its list and enter the enemy's counters.

1. **The enemy's counters.** With the live link there is nothing to enter. The
   computer reads the open VASSAL game when it starts, and again each time you
   let it go on. It looks only at what you may see too: which of his counters and
   supply dump markers stand in which hex. It does not look at his organization
   charts or at what is written on his markers. **Read them from VASSAL now**
   does it at once. If VASSAL cannot be read, the computer does not start until you
   try again or tell it to go on with the list as it is.

   Without the link, press **Read a saved VASSAL game**, or paste lines such as
   `C4321 II/62`, lines from VASSAL's chat, or the text of its Inventory window.
   The app finds the unit from the text on the counter, and asks when several
   fit. A counter that a chat line moves off the map is taken off the list. A
   counter you leave out does not exist for the computer.

2. Press **Play our turn**. The computer goes through the sequence of play in
   its printed order, and the list on the page shows where it is:

   - **Whole Game-Turn**, in the first stage only: initiative, strategic air
     planning and Malta, the Axis convoy schedule, the convoy lanes, stores.
   - **Both sides**: who goes first, weather, water, Reorganization,
     construction, training, supply distribution, ports, arrivals, air bases,
     the fleet, air missions.
   - **Our part**: Reserve designation, movement and combat, truck convoys, the
     railroad, towing, repair, patrols.
   - **The enemy's part**, before ours or after it.
   - **End of the stage**: a last look for units without water or with too much
     aboard.

   Above the button the page says which player is phasing, which is not, and
   what the one who is not phasing may still do.

   **Only the next step** plays one step of the list and stops, or earlier when
   dice or an answer are needed. In movement and combat it also stops when the
   movement is over, and after each round of combat.

   If the scenario is not fully set up, it first places what is left: units,
   trucks, supplies, sites and planes. What you placed yourself stays. It puts
   no more in a hex than may stand there. Only a stack the scenario itself puts in
   one hex can be over the limit.

3. **When dice are needed it stops.** Roll in VASSAL or on the table, type the
   result and press **Go on**. It never rolls by itself. If you prefer, **Roll
   the dice in the app** fills them in, and one tick lets the app roll all
   breakdown dice from then on.

4. **It waits for the enemy.** The computer asks for both initiative dice, or
   takes those already entered on the **This turn** page. If we win, it takes the
   first part of each stage and says so. If the enemy wins, ask him whether he
   goes first. **This stage we go** on the This turn page changes the answer.

   When the enemy's part comes, the computer stops until you press **He is done.
   Go on**. If he goes first, nothing of our part is played before that. Record
   what he does to us on the Fight and Air pages. When he attacks, **He attacks
   one of our hexes** asks the computer whether our units there go back before
   the assault. It also waits before air missions, so that his counters are
   right. Without the live link, correct his hexes each time.

5. It asks what only the enemy knows, such as his fortifications, his Raw
   points, the planes he sends up, his Flak, where he attacks from the air,
   whether he raids Malta, or what your patrol finds. It also says what to tell
   him.

6. **To do on the board** lists every move and result in order. Tick them off as
   you do them. With the live link, moves that VASSAL has made are ticked off by
   themselves. One in which vehicles were lost stays, marked as moved, for you
   to see to the rest.

Everything goes into your books as usual. **Undo** goes back one stop at a time,
and **Take back what the computer did this stage** goes back to the start. You
can stop, do something yourself and let it go on. A fight you stop halfway goes
on from the same question.

It leaves to you: Reaction to the enemy's moves, the fire of our troops when he
attacks, the damage his planes do, landings of Layforce and the
SAS, blowing up works, what you capture, units the scenario names without
figures, and ending the stage. Whatever it could not do is under **Left to you**.
It judges the enemy by printed strengths unless you enter his TOE, and takes his
supplies to be in order.

### Plan a move

1. Tick **who moves**. A headquarters brings everything attached to it.

2. Set the route. Either type a destination under **Find the way on the map**,
   or enter the hexes in order. The route can save CP, Breakdown Points or
   hexes, and pass through places on the way if you list them with commas.

3. Read the result: CP, fuel, water, Breakdown Points, the odds of losing
   vehicles, and any rule in the way.

4. **Keep as option A to compare** holds a plan beside the next one.

5. Record the move, with your breakdown rolls.

The route finder avoids only the hexes under **Keep out of**. **Add the hexes
where he was seen** fills in the enemy units you have written down. Add the
hexes their Zones of Control cover yourself.

### Map

Maps A to E, with terrain, hexsides, roads, your units and supplies. Drag to
move and use the wheel or the buttons to zoom. Find a hex by number or a place
by name.

Click a hex for its terrain, what is there, and what lies on the way to each
neighbor: slopes, escarpments, wadis, rivers, roads. The costs are on
**Charts**, under **Terrain**. From there:

- **Plan with these units** chooses the units in the hex, and turns on **How far
  they get**.

- **Move here** plans a move there for the chosen units.

- **Measure from here** counts hexes.

**How far they get** colors every hex the chosen units can reach now: within
their CPA, over it (which costs Cohesion), or farther than their fuel lasts. For
several formations, the one with the least CP left sets the limit. It does not
count enemy Zones of Control or the limit on road traffic.

For a hex with your units, the page says whether it exerts a **Zone of
Control**, why, and into which hexes.

### Forces

All units, **By hex** or **As a table**. Click a unit to change its strength,
trucks, cargo, Cohesion or headquarters. **Add units** finds any unit in the
game by name.

**Print** makes sheets for the table: units by hex with a box to tick each off
against the board, supplies by hex, the sequence of play, and what needs
attention. Choose the maps you want. Your browser can save the sheets as a PDF.

### VASSAL

If you play with the VASSAL module, version 2.1, the app can compare your book
with the map there.

1. In VASSAL choose **File**, **Save Game**. A log will not do.

2. On the **VASSAL** page press **Choose a save** and pick that file.

3. The table lists our units that stand in another hex than in the book. Leave
   out what is wrong, then press **Update**. Attached units go with their
   headquarters. **Undo** takes it all back.

**Live link.** The app can also move the counters in a VASSAL game open on the
same computer, so that you need not look for them. Install the plugin once:

1. Close VASSAL. Press the Windows key and R, enter `%APPDATA%\VASSAL`, and open
   the folder `plugins` there. Make it if it is missing.

2. Copy `vassal/CampaignStaffLink.vmdx` from this repository into it.

3. Start VASSAL and open the module and your game. The chat says "Campaign Staff
   can link to this window".

4. Start the app as a local web page, not by opening the file. On the **VASSAL**
   page press **Link this game to VASSAL**. The header then shows the state.

5. Press **Place what is missing in VASSAL** once. It puts every unit, truck and
   marker on the map that your book has there and VASSAL has not. What stands
   somewhere already is left alone. Press **Compare with the open game** for that.

When you get a newer version of the plugin, copy it over the old one while VASSAL
is closed. The VASSAL page says when the one in use is too old.

From then on VASSAL follows your book, whether you or the computer player changed
it, and **Undo** takes the counters back too:

- **Units** move with the units attached to them, if those stand on the map. One
  that arrives, is set up or is detached is taken from its organization chart and
  put on the map. One that is attached, leaves or is lost goes back to its chart.
  Units in or between Tunis, Gabes, Tripoli and Tripolitania stand in those boxes.
- **Trucks** and Replacement Points are markers with their name on them, such as
  "Convoy 3". Do not change that text, for the app knows them by it. A truck
  marker without a text in the right hex is used and named.
- **Markers** for supply dumps, broken-down vehicles, destroyed tanks and Reserve
  I and II stand where the book has any, one of a kind in a hex. A dummy dump
  looks like a real one.
- **Squadron Ground Support Units**, Tank Delivery Squadrons, the LRDG and Rommel
  have their own counters.

Each change is one step for VASSAL's own Undo, with lines in its chat. **Find in
VASSAL**, on a unit's page and on the map, shows the place in VASSAL's window.

Not passed on: ships, air facilities, minefields, works and combat markers, and
how much a truck or a dump holds. Moves made in VASSAL do not come back by
themselves. Press **Compare with the open game** to see what differs, then change
the book or move the counters. Only the computer player reads the enemy's counters
(see **Computer** above).

Comparing only corrects hexes. It spends no Capability Points, fuel or water, so
record a move under **Plan a move** if you want it counted. Strengths, supplies
and markers are not read, and the enemy's counters are left out.

Below the table are lists to look at: attached units that stand away from their
headquarters, units in the book but not on the map in VASSAL, units on the map
but not in the book, and counters the app does not know.

### Fight

**Barrage**, **Anti-armor fire** and **Close Assault**, for the attacker or the
defender. Choose your units, enter what faces them and the ground, and the page
works out the column, the shifts and the odds of each result. Enter the dice to
record losses, Cohesion, ammunition and prisoners. **New Combat Segment** clears
what was fired and pinned, for another round.

Forward and Back guns stay with you, so choose only the guns that may fire.

### Supplies

- **Dumps and hexes:** what is where, and what each hex may hold.

- **Weekly stores** and **Water:** issue them to everyone, by hex, and see who
  goes without.

- **Trucks:** load, move and unload convoys. **What would it take?** works out
  the trucks and fuel to carry a load over a distance.

- **Railroad:** where the line is working and what it carries.

- **Prisoners:** points held, guards and stores.

- **Outlook:** what the army needs, and how long each supply lasts.

### Repair and Replacements

**Repair** lists broken-down vehicles, where each can be repaired and at what
odds, and plans towing. **Replacements** covers production, arrivals, training,
and joining Replacement Points to units.

### Ports, Construction, Patrols

- **Ports:** port levels, convoys for the Axis, coastal ships, troops by sea,
  and the Commonwealth fleet.

- **Construction:** fortifications, minefields, roads, railroads, pipelines, air
  facilities, with who works and how long it takes. **Correct a hex** changes
  the fortifications, minefields, roads, railroads and air facilities the app
  has for a hex.

- **Patrols:** patrols in both directions, what is known of the enemy, Dummy
  Tanks, raiders and commandos.

### Air

Squadrons and pilots, readying planes, planning missions, air combat, bombing
results, Malta and the convoys, air bases, and arrivals.

### Campaign

Withdrawals and returns, Rommel's journeys, units traveling off the map, and the
victory score.

### Charts

Ratings and tables to look up without the books: units, tanks and guns, planes,
terrain, breakdown and weather, trucks and dumps, Cohesion. Units, guns and
planes can be searched by name.

## Saving, backing up and moving games

Every change is saved at once **in your browser, on this computer**. This has
three consequences:

- Clearing the browser's site data deletes your games. So can private windows.

- Another browser has its own games. So does another address: `localhost:8137`,
  `127.0.0.1:8137` and the opened file are three separate places.

- Only a file you export is safe from all this.

| To do this | Use |
| --- | --- |
| Back up a game | **Export** on the first page, or tick **Download a backup file** when ending a stage. It is ticked for you at the end of each Game-Turn. |
| Restore a game, or move it to another computer | **Import a saved file** on the first page |
| Go back to an earlier stage | **Earlier copies** on the first page. The last twelve stages are kept. Opening one makes a new game and leaves the present one alone. |
| Go back a step or two | **Undo** |

## House rules

The rulebook is silent or contradicts itself on many points. The **House rules**
page lists 63 of them, each with a default answer and the reason for it. Of the
defaults, 27 follow other players' published rulings, 28 follow the wording of
the rules, and 8 are the more sensible reading where neither helped.

You need not change anything. If your table plays a point differently, choose
the other answer; it applies from then on. Agree on the answers with your
opponent if you both use the app.

A few printed charts have gaps or cannot be read. Where the app fills a value
from another source, or by judgment, it says so beside it. The full list is in
`data/16-rulings/gaps.json`.

## What the app does not work out

- **Where the enemy is.** It knows only the units you write down, and none of
  their Zones of Control. The same goes for Reaction and other things your
  opponent does in your half of the stage.

- **Forward and Back guns.** You choose which guns may fire.

- **Captured vehicles.** It cannot know when the enemy takes your broken-down
  vehicles or where his raiders are, until he tells you. Commonwealth planes the
  enemy captures are not kept.

- **Outside planes on raids against Malta.** They fly from Italy and Sicily in
  the same proportion as the planes based there.

- **Set-up limits in words.** A few, such as "not east of", are shown but not
  checked.

- **Your own copy of the map.** If it differs from the app, trust yours.

The abstract versions of the air and logistics rules are not included. The app
always uses the full ones.

## If something goes wrong

| Problem | Try |
| --- | --- |
| My games are gone | Check that you are using the same browser and the same address as before. If they really are gone, import your last backup. |
| The app says the game was changed in another tab | Close one of the tabs, and keep the game open in only one. |
| A number looks wrong | Open the unit from **Forces** and correct it, or press **Undo**. The case number beside a message says which rule it used. |
| Terrain or a hexside looks wrong | Change it in the route of each move. The route finder and **How far they get** keep using the app's map. |
| A road, railroad, fortification, minefield or air facility looks wrong | Change it on the **Construction** page, under **Correct a hex**. |
| `python` is not found | Open `app/index.html` directly, or install Python 3. On some systems the command is `python3` or `py`. |
