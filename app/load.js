/* Loads the app's scripts, in this order. A web server such as Python's does not say how long a file may be kept, so browsers go on using old ones
 * after an update. A new address on every visit makes them fetch the current files. index.html loads this file the same way, and so seldom has to change. */
(function () {
  "use strict";
  const FILES = `
  reference
  engine
  supply
  repair
  replace
  port
  build rail
  patrol
  air
  combat
  campaign captives army organize turn
  airwar
  airhit
  malta
  fleet setup mapdata map raid
  supply-ui
  fight-ui
  repair-ui
  replace-ui
  fleet-ui
  port-ui
  build-ui
  setup-ui
  raid-ui patrol-ui
  airwar-ui
  airhit-ui
  malta-ui
  air-ui
  turn-ui
  campaign-ui map-ui charts-ui sheet-ui
  computer/core computer/land computer/base computer/staff computer/sea computer/air computer/raid computer/computer computer/strong computer/enemy computer/pilot computer/pilot-air computer/pilot-sea computer/pilot-land computer/pilot-ui
  vassaldata vassal vassal-ui
  store
  ui
`;
  const now = Date.now(); document.write(FILES.trim().split(/\s+/).map((f) => `<script src="${f}.js?${now}"><\/script>`).join(""));
})();
