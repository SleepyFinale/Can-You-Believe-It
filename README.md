# CNA Campaign Staff

A planning and bookkeeping assistant for the board game *The Campaign for North
Africa* (SPI, 1979).

You say what you want to do. The app shows what it takes: Capability Points,
fuel, water, the odds of breakdown, the odds of a fight, and any rule in the
way. If you go ahead, it writes the result into the books. It covers the land
game, the full Logistics Game and the full Air Game, from single scenarios to
the whole campaign of 111 Game-Turns.

![Planning a move: the route, its cost, and what is short](docs/images/plan.png)

It can also play a turn for you: press a button and the computer plans and books
your side's Operations Stage, stops whenever you must roll dice, and lists what
to do on the board or in VASSAL.

**You still need the game.** This is a companion, not a computer version. It
does not replace the counters, the board or the rulebook. It is unofficial and
has no connection with the publisher.

## Run it

There is nothing to install or build. Download or clone this repository, then do
one of these:

- **Simplest:** open `app/index.html` in your browser.

- **As a local web page:** with Python 3 installed, run this in the repository
  folder, then open <http://localhost:8137>.

  ``` py
  python -m http.server 8137 --bind 127.0.0.1 --directory app
  ```

Use a current version of Edge, Chrome or Firefox. The app works without an
internet connection and sends nothing anywhere.

Choose one way and keep to it: **your browser saves games separately for each
address**, so a game started one way does not appear in the other. Export and
import move a game across.

## First game

1. Press **New game**. Name it, choose the side you keep the books for, and
   choose a scenario.

2. On **Set-up**, place everything the scenario fixes, then the units, trucks
   and supplies left to you.

3. Open **This turn**. It lists the sequence of play, and what needs attention.

4. Open **Map**, click a hex with your units and press **Plan with these
   units**. The map colors how far they get. Click where they should go and
   press **Move here**.

5. Read what the move takes, then record it. **Undo** takes it back.

6. When the stage is over, press **End Operations Stage**.

The [player's guide](docs/guide.md) explains every page.

![The map, with how far 11th Hussars can go](docs/images/map.png)

## What it does

| Page | For |
| ---- | --- |
| Set-up | Placing a scenario's units, trucks, dumps and air facilities |
| This turn | Sequence of play, what needs attention, your own dated notes, initiative, Reserve, dice, arrivals |
| Plan a move | Route finding, CP, fuel, water, breakdown odds, rule checks, comparing two plans |
| Map | Terrain and hexsides, your units and supplies, how far units get, whether a hex exerts a Zone of Control |
| Forces | Every unit, its strength, attachments and trucks; sheets to print |
| VASSAL | Comparing your units with a saved game of the VASSAL module, and taking over their hexes; a live link that moves, places and removes the counters and markers in an open VASSAL game |
| Fight | Barrage, Anti-armor fire and Close Assault, with odds and results |
| Supplies | Dumps, weekly stores, water, trucks and convoys, railroad, prisoners, how long supplies last |
| Repair, Replacements | Broken-down vehicles, towing, Replacement Points, training, production |
| Ports, Construction, Patrols | Convoys, coastal ships, the fleet; engineers' work; patrols and raiders |
| Air | Squadrons, pilots, readying, missions, air combat, bombing, Malta |
| Campaign | Withdrawals, returns, Rommel, victory |
| Log, Charts, House rules | What happened; ratings and tables to look up; how unclear rules are settled |

## Worth knowing

- **Back up your games.** They are kept only in your browser, and clearing its
  site data deletes them. Press **Export** on the first page, or tick the backup
  box when you end a stage.

- **One game for each side.** If both players use the app, each keeps their own
  game, so neither sees the other's figures.

- **The app does not know where the enemy is**, except where you tell it. It
  cannot warn you of Zones of Control it has not been told about.

- **It advises; you decide.** When something breaks a rule, the app says so and
  names the rule. You can still go ahead, and the log notes it.

- **Your board wins.** If the map in the app differs from yours, trust yours and
  change the terrain in the route of your move.

- **Unclear rules are settled.** The rulebook is silent or contradicts itself in
  many places. The app plays 63 such points by a default answer, following other
  players' published rulings where there are any. You can change each one on the
  House rules page.

The guide lists [what the app does not work
out](docs/guide.md#what-the-app-does-not-work-out).

## For developers

Plain JavaScript, no framework, no build step. To run the tests, which need
Python 3 and Edge or Chrome:

``` py
python tools/run_tests.py
```

[docs/development.md](docs/development.md) covers the layout of the code, the
data and the tools.

## Sources and credits

- Charts, scenarios and units were transcribed from the 1979 game and from the
  rules with errata of 2021. *The Campaign for North Africa* was designed by
  Richard Berg and published by SPI. The game belongs to its owners. The
  rulebook, the printed maps and the counters are not in this repository.

- The hex map, and which unit fills which place in a formation, come from the
  [CNA Living Rules](https://github.com/memoriesadrift/cna) project. So do the
  ratings of three Italian divisions (61st Sirte, 62nd Marmarica, 63rd Cirene),
  taken there from SPI's errata sheets. Its data is CC0, and its rulings are [CC
  BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The house rules
  here were compared with those rulings; `docs/house-rule-check.json` records
  that comparison for 60 of the 63.

- They were also compared with the [Friend or Foe house
  rules](https://friendorfoe.com/war/cfna/houserules/) and the [SPI
  errata](https://www.spigames.net/db_pages/ERR_CampaignforNorthAfrica.pdf).

This repository has no license of its own yet.
