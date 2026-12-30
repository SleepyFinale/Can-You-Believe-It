/* The fleet, the Chariot raid and the engineers in the harbors, for one player at a real board. Orders come from the same places as in sea.js;
 * what only the enemy knows and all dice are asked for. */
(function (P) {
  "use strict";
  const E = window.CNA, { REF, sum, fmt, validHex } = E, S = REF.sea, act = P.act, other = P.other, SEA = P.sea, { kit, parts } = P.pilot, { d66, num, pick, once, rolled, tell, place, G } = kit, side = () => kit.run().s;
  const free = (x) => !x.sunk && !x.placed && !x.held, stormy = (h) => /storm/.test(E.weatherAt(G(), h)), names = (l) => l.map((x) => x.name);

  /* ---------- orders ---------- */
  /** Where ships can help: the enemy on the shore, best where our own troops stand next to him. */
  function target() {
    const his = P.fighters("ax"), ours = P.fighters("cw"), help = (h) => (P.near(h).some((x) => ours.has(x)) ? 100 : 0) + sum(his.get(h), (u) => E.toeOf(u)); return SEA.SHORE.filter((h) => his.has(h) && !stormy(h)).sort((a, b) => help(b) - help(a))[0] || "";
  }
  function orders() {
    if (E.shipsDue(G()).length) act("cw", "ships arrive", (g) => E.landShips(g)); if (E.ordOf(G()) < E.fleetFree(G())) return; const all = E.fleet(G()).filter((x) => !x.sunk && !x.placed), his = P.fighters("ax");
    const home = all.filter((x) => validHex(x.at) && ((x.alx > 0 && !x.fired) || x.sea >= 2 || x.hit > 0 || !his.has(x.at))); if (home.length) act("cw", "ships go home", (g) => E.assignShips(g, { ids: names(home), to: "Alexandria" }));
    const ready = E.fleet(G()).filter((x) => free(x) && x.at === "Alexandria" && !x.owe && !x.alx && !x.hit && !x.fix), hex = target(); if (hex && ready.length > 2) act("cw", "ships sail to bombard", (g) => E.assignShips(g, { ids: names(ready.slice(0, 8)), to: hex }));
  }
  /** The ships fire before our troops attack (30.3). */
  parts.salvo = function* () {
    if (side() !== "cw") return; const spots = new Map(); for (const x of E.fleet(G())) if (!x.sunk && validHex(x.at) && !x.fired && !x.alx) spots.set(x.at, [...(spots.get(x.at) || []), x]);
    for (const [hex, list] of spots) {
      const foe = P.fighters("ax").get(hex); if (!foe) continue; const k = { infantry: 0, armor: 0, gun: 0 }; for (const u of foe) { const c = E.classOf(P.ax, u.id); if (c in k) k[c] += E.toeOf(u); } const target = Object.keys(k).sort((a, b) => k[b] - k[a])[0], g0 = SEA.ground(hex);
      const v = yield { title: `Our ships fire at ${place(hex)}`, text: [`${names(list).join(", ")} with ${fmt(sum(list, (x) => x.left))} Gun Points, at ${{ infantry: "infantry", armor: "armor", gun: "guns" }[target]}. [30.3]`, "Emplaced guns in that hex may answer. [30.34]"], tell: [`our ships fire at ${place(hex)}`], fields: [num("fort", "Fortification level there", { need: true, max: 3, value: String(g0.fort) }), d66("roll", "Our fire, two dice"), num("raw", "Raw Barrage points of his guns at the ships, if they fire", { value: "0" }), d66("back", "His fire, two dice", { when: (x) => +x.raw > 0 })] };
      const f = { ...E.newFight(), kind: "barrage", at: hex, terrain: g0.terrain, fort: v.fort || 0 }; kit.run().brain.forts[hex] = v.fort || 0;
      const a = act("cw", "ships bombard troops", (g) => E.recordFight(g, { ...f, dir: "out", ships: Object.fromEntries(list.map((x) => [x.name, true])), target, roll: v.roll })); if (a) { const l = G().log[G().log.length - 1].lines; kit.keepSaid(`shelled ${hex}`, "yes"); tell(`our ships at ${hex}: ${l.join(". ")}`); } else P.left(`I could not record the fire of our ships at ${hex}. Use the Fight page.`);
      if (v.raw && !act("cw", "enemy guns fire at our ships", (g) => E.shellUs(g, { ...f, role: "def", dir: "in", hitOn: "ship", full: v.raw, roll: v.back }))) P.left(`Enter the fire of his guns at our ships at ${hex} on the Fight page.`); yield { kind: "save" };
    }
  };
  /** 30.4: seven stages of planning, then one raid in the whole game. */
  function* chariot() {
    const g = G(), was = E.fleetBook(g).raid; const scene = ["campaign", "desert-fox-campaign"].includes(g.scenario || "campaign") ? "camp" : E.setupOf(g).id; if (!was && kit.okTry((x) => E.planRaid(x, scene))) { act("ax", "plan the Chariot raid", (x) => E.planRaid(x, scene)); return; } if (E.raidAt(g) !== E.ordOf(g)) return;
    const a = yield* rolled("Chariot raid on Alexandria", ["One die for how many dice of damage the raid does. [30.44, 30.46]"], () => { const die = P.ask("The raid"), n = REF.fleet.chariot[die], s = n ? sum(Array.from({ length: n }, () => P.ask("Damage")), (x) => x) : ""; return act("ax", "Chariot raid", (x) => E.rollRaid(x, { die, sum: s })); }); if (a) tell(`Italian Chariots raid Alexandria: ${G().log[G().log.length - 1].lines.join(". ")}`);
  }
  parts.fleet = function* () { if (side() === "cw") orders(); else yield* chariot(); };

  /* ---------- harbors ---------- */
  /** Engineers clear mines and blocks, and block a harbor that will be lost (55.2). */
  parts.harbor = function* () {
    const s = side(); if (!kit.frozen()) yield* SEA.sendCrew(s); yield;
    for (const name of SEA.LAND) {
      const p = E.portOf(G(), name), hex = S.ports[name].hexes; if (p.held !== s) continue; const crew = Object.values(G().units).filter((u) => E.canWork(u) && hex.includes(P.hexOf(G(), u)) && !u.flags.working && !kit.spent(u) && !u.stage.moved && E.toeOf(u) >= (u.hq ? 0 : 1)).map((u) => u.id); if (!crew.length) continue;
      const threat = P.zoc(s).zoc.has(hex[0]) && SEA.toeNear(other(s), hex[0], 2) > 2 * SEA.toeNear(s, hex[0], 1), what = p.mines ? "mines" : threat && S.ports[name].block && E.portNow(G(), name).level ? "block" : !threat && (p.block || p.ship) ? "unblock" : ""; if (!what) continue;
      const need = E.workCost(what, name).units, ids = crew.slice(0, need); if (crew.length < need || !kit.okTry((g) => E.harbor(g, { name, what, ids, dice: Array(p.mines || 0).fill(3) }))) continue;
      yield* rolled(`The harbor of ${name}`, ["One die for each mine. 1 to 3 clears it. [55.27]"], () => act(s, `harbor: ${what}`, (g) => E.harbor(g, { name, what, ids, dice: what === "mines" ? Array.from({ length: p.mines }, () => P.ask("Mines")) : [] })));
    }
  };
  void once; void pick;
})(window.P);
