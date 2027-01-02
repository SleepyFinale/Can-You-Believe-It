# Development

The app is plain JavaScript loaded by script tags. There is no framework,
package manager or build step: edit a file and reload the page.

## Layout

| Path | Contents |
| --- | --- |
| `app/` | The app. `index.html` starts it. |
| `app/reference.js`, `app/mapdata.js` | Generated from `data/`. Do not edit by hand. |
| `app/vassaldata.js` | Generated from the VASSAL module. Do not edit by hand. |
| `data/` | Charts, scenarios, units and the map as JSON, one folder for each part of the rules |
| `docs/rules/` | Working notes on each part of the rules, and the original design in `00-overview.md` |
| `docs/house-rule-check.json` | The comparison behind 60 of the 63 house rule defaults. The defaults themselves are in `RULINGS` and `BASIS` in `app/engine.js`. |
| `vassal/` | The plugin for VASSAL: its source and the built file |
| `tools/` | Generators, the test runner and the campaign player |

There is no `07` folder; the numbers follow the working notes.

## Code

**Rules** are functions on one shared object, `window.CNA`, usually called `E`.
They have no screen code. `engine.js` comes first and holds units, movement and
the log; the other rules files each add one subject, described in the comment at
its top.

An action never changes the game it is given. It returns the title, the messages
and the change, and `E.enact(game, action)` returns a new game with a log entry
that can be undone.

**Pages** are the files ending in `-ui.js`. Each is a function that takes shared
helpers and returns its page and the actions its buttons use. `ui.js` puts them
together and holds the header, movement planning, forces, log, import and
dialogs. `store.js` saves games in the browser's IndexedDB.

Things to remember:

- All rules files share one object, so check that a new function name is not
  already taken.

- A new script goes in both `app/load.js` and `app/tests.html`.

- A new field on the game goes in `FIELDS` in `engine.js`, or Undo will not
  cover it. It also needs a check in `checkGame` in `ui.js`, because imported
  files are checked strictly.

- Escape any text a player typed before it goes into the page.

- Case numbers refer to the 2021 rules.

## Tests

```console
python tools/run_tests.py
```

This runs `app/tests.html` in headless Edge or Chrome and takes about ten
seconds. The browser paths in the script are for Windows. On other systems, open
`app/tests.html` in a browser.

## Playing a whole campaign

`tools/play` plays both sides through the app's own actions, to find crashes and plans that are wrongly refused:

```console
python tools/play/run_play.py --to 12 --seed 1
```

| Option | Meaning |
| --- | --- |
| `--to N` | Last Game-Turn to play. 111 is the whole campaign and takes a long time. |
| `--seed N` | Different dice |
| `--out DIR` | Where saves go; `cna-play` in the temporary folder if left out. Every tenth Game-Turn and the last are kept. |
| `--load FILE` | Go on from a save in that folder |
| `--ui --load PATH` | Open every page of the app with that save instead of playing. Give the full path. |
| `--minutes N` | Stop after this long |

The players are simple. They exercise the rules; they do not play well.

## The computer player

`app/computer/strong.js` is a player that tries to win. `simple` is the player described above. Let them play each other:

```console
python tools/play/arena.py --cw strong --ax simple --scenario graziani --seeds 1-4
```

| Option | Meaning |
| --- | --- |
| `--cw`, `--ax` | `strong` or `simple`. Settings can follow: `strong:{"risk":0.5}` |
| `--scenario NAME` | `graziani`, `italian-campaign`, `race-for-tobruk`, `crusader`, `last-chance`, `long-retreat`, `campaign` or `desert-fox-campaign` |
| `--seeds 1-4` | One game for each number. The same number gives the same dice and the same game. |
| `--to N` | Stop after this Game-Turn |
| `--threads N` | Games at the same time. Each needs a processor core. |
| `--diary` | Print what happened and what the strong player planned |
| `--out FILE` | Add each result to this file as a line of JSON |

The margin is the Commonwealth's Victory Points less the Axis's. A place whose garrison fails the supply test counts for a quarter, so that a game cut short still says something.

Unused Replacement Points and voluntary withdrawals are left out of the margin. In the campaigns a game also ends at once when a side meets its automatic victory (64.71, 64.72), and the margin then gets 1000 more. That check is simpler than the rule: a dump within reach by road is taken to be in supply, and Axis units still in Tripoli do not count.

`tools/play/referee.js` watches these games. At the end of every Movement Segment and of every stage it looks at both books for stacking over the limit (9.31, 9.25). New units and returning ones that arrive in a full hex have until then to move on. After every action it looks for hexes that an action made too full, units that move again without being near the enemy (8.23), and hexes with troops of both sides. What it finds is listed under `faults` in the `--out` file. It does not know how the players decide, so it also finds mistakes in them.

A whole campaign took 50 to 75 minutes with 15 games at the same time.

In each Operations Stage the strong player:

1. Estimates each enemy stack from the counters on the map and their printed strength. It is told the types of unit in a hex after assaulting it (the Commonwealth in the full campaign also uses the Raw points the defender named), and a Zone of Control when it enters or stands next to one. It must not read anything else from the other side's game (`P[other]`).
2. Chooses an objective by its worth, its distance and the odds near it, and leaves garrisons. In the campaigns the Axis also wants Alexandria and Cairo.
3. Works out the expected result of possible assaults with the app's own combat tables, and picks the best ones.
4. Moves everybody else towards the objective, weighing distance against danger and thirst, and surrounds it when the odds are good.
5. Sends convoys to whoever is worth most and lacks most, and lays dumps behind the advance.

As the Commonwealth in the full campaign, and nowhere else, it also:

- assaults lone engineers and headquarters that block the way. They are not combat units, but nobody may enter their hex (8.13);
- counts on friends who have yet to move when it closes in on an objective, so that somebody goes first;
- takes a place the enemy holds on the way to the objective first.

These are the settings in `LONG`. Against the simple Axis, up to Game-Turn 20, they raised the average margin over the turns by 64, 99 and 67 points in three sets of 16, 16 and 12 games that were not used to find them (standard error about 30 each). Against the strong Axis 12 games showed no difference. The last four (`risk`, `dare`, `least`, `kill`) came later, for the games against the strong Axis. The Commonwealth lost few TOE in its attacks there but made too few of them. Up to Game-Turn 36 they raised the final margin from -330 to -269 in 8 games and from -363 to -200 in 12 others that were not used to find them (standard error 53 and 58). Up to Game-Turn 20 the margin hardly changes, and against the simple Axis 10 games showed no difference. More trucks for units, freeing large garrisons, and more weight on urgent supply did not help.

It does not look ahead by playing the game forward, and it leaves the air, the sea, repairs and patrols to the simple player's routines.

The numbers it weighs things by are in `DEF` at the top of the file. `python tools/play/tune.py` looks for better ones by self-play and takes hours. Measure a change on seeds that were not used to find it, from both seats.

### In the app

The **Computer** page lets the strong player play one side of a game on a real board:

| File in `app/computer` | What it does |
| --- | --- |
| `core.js`, `land.js`, `base.js`, `staff.js`, `sea.js`, `air.js`, `raid.js`, `computer.js`, `strong.js` | Shared with `tools/play` |
| `enemy.js` | Reads lists of enemy counters, and builds a stand-in for the enemy's game from them |
| `pilot.js` | The steps of a stage, the questions, and fights from one player's side |
| `pilot-air.js`, `pilot-sea.js`, `pilot-land.js` | Further steps: the air war; the fleet and harbors; Reserves, patrols, raiders, construction and what still needs attention |
| `pilot-ui.js` | The page |

Work that may need dice is a generator. It yields a question and is resumed with the answer, or yields nothing so that the page can redraw. `P.run` answers with seeded dice in `tools/play`; `pilot.js` asks the player. While `P.solo` is set, `P.d6` throws, so that no die can be rolled behind the player's back, and code that needs both players' games is skipped.

`STEPS` in `pilot.js` follows `REF.sequence`. Each step has its number there (`at`) and the player's part it belongs to. `order()` puts the enemy's part (`his`, a step with a `gate`) before or after ours by `guide.firsts`. `given()` and `holder()` say who has the initiative. A step that ends yields `{ kind: "save", end }`, and so do the Movement Segment and each round of combat, by way of `combat` and `round` of the table that `pilot.js` gives to `strong.js`. That is where **Only the next step** stops. `said("half")` in the book tells that the movement is over, so a run opened again there goes on with the combat (`moved` in the same table). The answers on initiative and the first part are in `game.guide`, which Undo leaves alone: `guide.rolled` and `guide.asked` mark what the page asked itself, and a step that Undo took back asks again. `OLD` maps the steps of earlier versions, so that a saved game goes on where it was. In `tools/play` the phases run in the order of `P.PHASES`, for both players together.

At each stop everything since the last one becomes a single log entry, so Undo goes from stop to stop. `game.pilot` keeps the steps done, the plans that have to outlive a stop, and how far a fight has come (`memory()` in `pilot.js` writes it at every stop). Answers already given in a step are kept in `game.pilot.now.said` (`once()`), so they are not asked again. `rolled()` runs a routine that throws dice: it works out which dice are due, asks for them all together, and runs it again with the answers. After a reload or an Undo a fight goes on from its last question, and the rest of the step is planned afresh from the book.

## Data

After changing anything in `data/`, build the reference file again:

```console
python tools/build_reference.py
```

It stops if two copies of a table disagree, or if a unit points at something missing.

`python tools/build_map.py` rebuilds the map file from `data/15-map`. With `--from PATH`, it first imports a fresh copy of the map from the [CNA Living Rules](https://github.com/memoriesadrift/cna) project.

`python tools/build_vassal.py PATH/TO/MODULE.vmod` rebuilds `app/vassaldata.js`: which counter of the VASSAL module is which unit, and the outlines of maps A to E. Run it with `-v` for a new version of the module, or after changing a unit, and read the pairs it was unsure of. The pixel measures of the hexes are at `WEST` in `app/vassal.js`.

`python tools/build_vassal_link.py` builds `vassal/CampaignStaffLink.vmdx`, the plugin at VASSAL's end of the live link, from `vassal/campaignstaff/Link.java`. It needs VASSAL, but no Java kit. The plugin listens on port 8147 of this computer, answers only pages served from this computer, and knows nothing of the rules: `linkPlan` in `app/vassal.js` compares what has a counter before and after (`boardOf`) and decides which are put, made or taken off, and `changed` in `app/vassal-ui.js` passes each change of the book on, the computer player's included. `linkDone` says which lines of the computer's list are done by that.

Values that the printed charts leave out, and where each came from, are in
`data/16-rulings/gaps.json`.
