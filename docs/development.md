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

`tools/play` plays both sides through the app's own actions, to find crashes and plans that are wrongly refused. Nothing here sets `P.solo`, `P.brains` and the other hooks for the computer player of the `computer-player` branch, where `pilot.js` is too:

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

## Data

After changing anything in `data/`, build the reference file again:

```console
python tools/build_reference.py
```

It stops if two copies of a table disagree, or if a unit points at something missing.

`python tools/build_map.py` rebuilds the map file from `data/15-map`. With `--from PATH`, it first imports a fresh copy of the map from the [CNA Living Rules](https://github.com/memoriesadrift/cna) project.

`python tools/build_vassal.py PATH/TO/MODULE.vmod` rebuilds `app/vassaldata.js`: which counter of the VASSAL module is which unit, and the outlines of maps A to E. Run it with `-v` for a new version of the module, or after changing a unit, and read the pairs it was unsure of. The pixel measures of the hexes are at `WEST` in `app/vassal.js`.

`python tools/build_vassal_link.py` builds `vassal/CampaignStaffLink.vmdx`, the plugin at VASSAL's end of the live link, from `vassal/campaignstaff/Link.java`. It needs VASSAL, but no Java kit. The plugin listens on port 8147 of this computer, answers only pages served from this computer, and knows nothing of the rules: `linkPlan` in `app/vassal.js` compares what has a counter before and after (`boardOf`) and decides which are put, made or taken off, and `changed` in `app/vassal-ui.js` passes each change of the book on.

Values that the printed charts leave out, and where each came from, are in
`data/16-rulings/gaps.json`.
