/* Ports, Axis naval convoys and coastal shipping (Cases 30.5, 55, 56, 57).
 * game.sea = { ports: { name: { held, bomb, block, ship, mines, hitAt, workAt: { block, unblock, mines }, movedAt, use } }, box: { Tripoli: stock, Tunis: stock },
 *   open, rolled, sent: { gt: tons landed or lost }, turns: { gt: { letter, die, tons } }, letters: { month: letter }, convoys: [{ id, gt, lane, ops, fuel, ammo, stores, rp: { planId: n } }],
 *   raids: { "gt/lane": pct }, ships: { A: { at, s, n, cp, on, boxes } } }.
 * What lowers a port's level is kept apart, because only bomb damage mends by itself (55.18). */
(function (root) {
  "use strict";
  const E = root.CNA, { REF, SUPPLIES, sum, fmt, stageKey, normHex, validHex, topOf } = E, S = REF.sea, T = REF.supply.tons, P = REF.production;
  const KINDS = ["fuel", "ammo", "stores"], DOWN = ["bomb", "block", "ship", "mines"], NAMES = E.supplyNames, LANES = S.lanes, whole = (n) => Number.isInteger(n) && n > 0, die = (d) => Number.isInteger(d) && d >= 1 && d <= 6;
  const up = (x) => Math.ceil(x - 1e-9), spent = (u) => u.stage.own + u.stage.enemy, hexOf = (game, u) => normHex(topOf(game, u).hex), rulesOf = (game) => ({ ...E.defaultRulings(), ...game.rulings });
  const book = (g) => ({ ports: {}, box: { Tripoli: E.noStock(), Tunis: E.noStock() }, open: false, rolled: 0, turns: {}, letters: {}, sent: {}, convoys: [], raids: {}, ships: {}, ...(g.sea || {}) }), open = (n) => (n.sea = book(n));
  const amount = (o) => KINDS.concat("water").filter((s) => o[s]).map((s) => `${fmt(o[s])} ${NAMES[s]}`).join(", ");
  const tons = (o) => sum(SUPPLIES, (s) => (Number(o[s]) || 0) * T[s]), round = (x) => Math.round(x * 1000) / 1000, itemName = (p) => P.items[p.item].name;

  /* ---------- ports (55) ---------- */
  const portOf = (game, name) => ({ held: S.ports[name].home || "", bomb: 0, block: 0, ship: 0, mines: 0, ...(book(game).ports[name] || {}) });
  const portRef = (n, name) => { const b = open(n); return (b.ports[name] = portOf(n, name)); };
  const spanKey = (game) => (rulesOf(game).portSpan === "turn" ? `${game.gt}` : stageKey(game));
  const noUse = () => ({ in: 0, out: 0, spIn: 0, spOut: 0, cut: 0, zero: 0 });
  const fullOf = (game, name) => (name === "Tobruk" && rulesOf(game).tobruk === "ten" ? 10 : S.ports[name].max);
  /** What a port can do now. `extra` is added to what it has handled already: tons in and out, Stacking Points in and out,
   *  `cut` the Stacking Points that cut its tonnage, and `zero` units of no Stacking Points. */
  function portNow(game, name, extra = {}) {
    const R = S.ports[name], p = portOf(game, name), rules = rulesOf(game), max = fullOf(game, name), level = Math.max(0, max - sum(DOWN, (k) => p[k] || 0)), part = level / max;
    const was = p.use && p.use.at === spanKey(game) ? p.use : {}, use = noUse(); for (const k of Object.keys(use)) use[k] = round((was[k] || 0) + (extra[k] || 0));
    const mix = rules.portMix === "yes", base = up(R.tons * part), cap = mix ? up(base * Math.max(0, 1 - 0.1 * Math.floor(use.cut + 1e-9))) : base;            // 55.14, 30.57
    const men = part >= 2 / 3 - 1e-9, limit = (x) => (x == null ? null : men ? up(x * part) : 0), full = limit(R.in);
    const crowded = mix && R.in > 1 && full > 0 && use.in > 0 && use.in >= cap / 2, spIn = crowded ? full - up(full / 3) : full;                              // 30.57
    return { name, max, level, held: p.held, closed: name === "Bizerta" && !book(game).open, men, base, cap, use, left: Math.max(0, cap - use.in - use.out), spIn, spOut: limit(R.out), crowded, full, down: DOWN.filter((k) => p[k] > 0).map((k) => [k, p[k]]) };
  }
  /** Say what is wrong with handling `extra` at a port on top of what it did already. */
  function checkPort(game, name, extra, add, rule = "") {
    const r = portNow(game, name, extra), R = S.ports[name], per = rulesOf(game).portSpan === "turn" ? "a Game-Turn" : "a stage", foe = game.side === "cw" ? "ax" : "cw", people = extra.spIn || extra.spOut || extra.zero || extra.zeroOut, had = portNow(game, name);
    if (r.held === foe) add("illegal", `The enemy holds ${name}.`, rule); else if (r.held !== game.side) add("unknown", `Say on the Ports page who holds ${name}.`);
    if (r.closed) { add("illegal", "Bizerta is not open to the Axis yet.", "55.17"); return r; }
    if (!r.level) { add("illegal", `${name} is closed: its Efficiency Level is 0.`, rule === "56.33" ? "55.12, 56.33" : "55.12"); return r; }
    if ((extra.in || extra.out || extra.cut) && r.use.in + r.use.out > r.cap + 1e-6) add("illegal", `${name} can handle ${fmt(r.cap)} tons ${per}${r.cap < r.base ? ` with ${fmt(Math.floor(r.use.cut + 1e-9))} Stacking Points landed` : ""}. This makes ${fmt(r.use.in + r.use.out)}.`, "55.14, 55.3");
    if (people && !r.men) add("illegal", `${name} is below two thirds of its level, so no personnel may land or leave.`, "30.58");
    else {
      for (const [way, lim, word] of [["spIn", r.spIn, "land"], ["spOut", r.spOut, "leave"]]) if (extra[way] || (way === "spIn" && extra.in && r.use.spIn && had.use.spIn <= (had.spIn || 0) + 1e-6)) {
        if (lim == null) add("illegal", `No troops may ${word} at ${name}.`, "55.3"); else if (r.use[way] > lim + 1e-6) add("illegal", `${fmt(lim)} Stacking Point${lim === 1 ? "" : "s"} may ${word} at ${name} ${per}${way === "spIn" && r.crowded ? ", a third fewer because half its tonnage comes in" : ""}. This makes ${fmt(r.use[way])}.`, way === "spIn" && r.crowded ? "30.57" : "55.3");
      }
      if (extra.zeroOut && R.out == null) add("illegal", `No troops may leave at ${name}.`, "55.3");
      if (extra.zero) { if (R.in == null) add("illegal", `No troops may land at ${name}.`, "55.3"); else if (R.in === 0 && r.use.zero > 1) add("illegal", `Only one unit of no Stacking Points may land at ${name} ${per}.`, "55.3"); }
    }
    return r;
  }
  const usePort = (n, name, extra) => { const u = portNow(n, name, extra).use; portRef(n, name).use = { ...u, at: spanKey(n) }; };

  /** Set all ports as a scenario has them (60.7, 61.6, 62.5, 63.74). */
  function setPorts(game, id) {
    const [issues, add] = E.issueList(), set = S.setups.find((x) => x.id === id); if (!set) add("stop", "Choose the start of a scenario.");
    if (set && set.box && game.side === "ax") add("note", `Tripoli starts with ${amount(set.box)}.`);
    return E.action(game, set ? `Ports as in ${set.name}` : "Ports", issues, (n, lines) => {
      const b = open(n), axis = new Set(set.ax); b.ports = {};
      for (const [name, R] of Object.entries(S.ports)) {
        const p = portRef(n, name); p.held = R.home || (axis.has(name) ? "ax" : "cw"); const at = set.levels[name]; if (at == null) continue;
        const less = name === "Tobruk" && at < R.max ? 3 : fullOf(n, name) - at; p[name === "Tobruk" && at < R.max ? "ship" : "block"] = less;
        if (less) lines.push(`${name}: level ${fmt(portNow(n, name).level)} of ${fmt(portNow(n, name).max)}${p.ship ? ", the San Giorgio blocks the harbor" : ""}`);
      }
      if (n.side === "ax") { if (set.box) b.box.Tripoli = { ...E.noStock(), ...set.box }; b.ships = Object.fromEntries(Object.keys(S.ships).map((k) => [k, ship(n, k)])); }
    });
  }
  /** Correct one value of a port by hand. */
  function fixPort(game, name, key, v) {
    const [issues, add] = E.issueList(), LABEL = { held: "held by", bomb: "levels lost to bombs", block: "levels blocked", ship: "levels lost to the San Giorgio", mines: "mines" };
    if (!S.ports[name] || !LABEL[key]) add("stop", "Choose a port."); else if (key !== "held" && !(Number.isInteger(v) && v >= 0)) add("stop", "Enter a whole number.");
    return E.action(game, `${name}: ${LABEL[key]} ${key === "held" ? { cw: "the Commonwealth", ax: "the Axis" }[v] || "nobody known" : fmt(v)}`, issues, (n) => { portRef(n, name)[key] = v; });
  }
  /** The enemy bombed a port or laid mines in it (41.39, 55.18, 55.27). */
  function hitPort(game, { name, levels = 0, mines = 0 }) {
    const [issues, add] = E.issueList(); if (!S.ports[name]) add("stop", "Choose a port."); if (!whole(levels) && !whole(mines)) add("stop", "Enter the levels lost to bombs or the mines laid.");
    if (mines && S.ports[name] && S.ports[name].box) add("stop", `No mines can be laid at ${name}. It can only be bombed.`, "41.81"); const r = S.ports[name] ? portNow(game, name) : { level: 0 }, lose = Math.min(r.level, levels || 0); if (levels > r.level) add("note", `${name} has only ${fmt(r.level)} level${r.level === 1 ? "" : "s"} to lose.`);
    return E.action(game, `${name}: ${[levels ? `${fmt(levels)} level${levels > 1 ? "s" : ""} bombed` : "", mines ? `${fmt(mines)} mine${mines > 1 ? "s" : ""} laid` : ""].filter(Boolean).join(", ")}`, issues, (n, lines) => {
      const p = portRef(n, name); if (lose) { p.bomb += lose; p.hitAt = stageKey(n); } p.mines += mines || 0; lines.push(`Efficiency Level ${fmt(r.level)} to ${fmt(portNow(n, name).level)}`);
    });
  }
  const canWork = (u) => !E.isConvoy(u) && !u.rp && (u.cls === "engineer" || (u.side === "cw" && u.hq && u.eng));
  const workCost = (what, name) => { const t = S.work[what === "mines" ? "clear_mine" : what]; return t[name] || t.other || t.any; };
  /** Block or unblock a harbor by one level, or clear mines (55.2). `dice`: one for each mine. */
  function harbor(game, { name, what, ids = [], dice = [] }) {
    const [issues, add] = E.issueList(), R = S.ports[name], p = R ? portOf(game, name) : {}, crew = ids.map((id) => game.units[id]).filter(Boolean), c = R && S.work[what === "mines" ? "clear_mine" : what] ? workCost(what, name) : null;
    if (!R || !R.hexes.length || !c) add("stop", "Choose a port on the map."); if (!crew.length) add("stop", "Choose an engineer unit in the port.");
    const here = crew.length ? hexOf(game, crew[0]) : "", payers = Object.values(game.units).filter((u) => !E.isConvoy(u) && here && hexOf(game, u) === here), KEY = what === "mines" ? "mines" : what;
    if (c && crew.length && R.hexes.length) {
      if (!crew.every((u) => R.hexes.includes(hexOf(game, u)))) add("stop", `The unit is not in ${name}.`);
      for (const u of crew) if (!canWork(u)) add("illegal", `${u.name} is not an engineer battalion or a Commonwealth headquarters with engineers.`, "55.22, 55.26");
      if (new Set(crew).size < c.units) add("illegal", `${name} needs ${c.units} engineer units.`, "55.26"); if (p.held && p.held !== game.side) add("illegal", `The enemy holds ${name}.`, "55.21");
      if (what === "block" && !R.block) add("illegal", `${name} may not be blocked.`, "55.21"); if (what === "block" && !portNow(game, name).level) add("stop", `${name} is closed already.`);
      if (what === "unblock" && !(p.block + p.ship)) add("stop", `Nothing blocks ${name}. Bomb damage mends by itself.`, "55.18"); if (what === "mines" && !p.mines) add("stop", `There are no mines in ${name}.`);
      if ((p.workAt || {})[KEY] === stageKey(game)) add("illegal", what === "mines" ? "Mines were already cleared here this stage." : `One level was already ${what === "block" ? "blocked" : "cleared"} here this stage.`, what === "block" ? "55.24" : "55.26, 55.27");
      for (const u of crew) if (u.flags.working) add("illegal", `${u.name} is already at work this stage.`, "24.15, 55.27");
      for (const u of crew) if (u.stage.moved || spent(u)) add(what === "mines" ? "illegal" : "note", `${u.name} has spent CP this stage.${what === "mines" ? " Clearing mines takes the whole stage." : " The work belongs in the Construction Segment, before movement."}`, "55.27");
      for (const s of ["ammo", "stores"]) { const got = E.have(game, here, s) + sum(payers, (u) => u.cargo[s] || 0); if (got < c[s]) add("stop", `This takes ${fmt(c[s])} ${NAMES[s]}. ${here} has ${fmt(got)}, not counting convoys.`, "55.22, 55.26"); }
      if (what === "mines" && p.mines && (dice.length !== p.mines || !dice.every(die))) add("stop", `Roll one die for each mine: ${p.mines}.`, "55.27");
    }
    return E.action(game, `${name}: ${{ block: "harbor blocked", unblock: "harbor cleared", mines: "mine clearing" }[what]}`, issues, (n, lines) => {
      const q = portRef(n, name), was = portNow(n, name).level; q.workAt = { ...q.workAt, [KEY]: stageKey(n) };
      for (const s of ["ammo", "stores"]) if (c[s]) E.pay(n, here, payers.map((u) => u.id), s, c[s]); if (c.ammo) lines.push(`${fmt(c.ammo)} ammunition and ${fmt(c.stores)} stores used`);
      if (what === "block") q.block++; else if (what === "unblock") q[q.block > 0 ? "block" : "ship"]--; else { const gone = dice.filter((d) => d <= c.die).length; q.mines -= gone; lines.push(`Rolled ${dice.join(", ")}: ${gone} of ${dice.length} cleared`); }
      for (const u of crew) n.units[u.id].flags.working = true; lines.push(`Efficiency Level ${fmt(was)} to ${fmt(portNow(n, name).level)}. ${crew.map((u) => u.name).join(" and ")} worked all stage`);
    });
  }
  /** Each Game-Turn from 35 on two dice are rolled; a 12 opens Bizerta for good (55.17). */
  const bizertaDue = (game) => game.side === "ax" && game.gt >= laneOf(1).gt && !book(game).open && book(game).rolled !== game.gt;
  function rollBizerta(game, a, b) {
    const [issues, add] = E.issueList(); if (!die(a) || !die(b)) add("stop", "Roll two dice."); if (book(game).open) add("stop", "Bizerta is open already.");
    if (game.gt < laneOf(1).gt) add("illegal", `Bizerta cannot open before Game-Turn ${laneOf(1).gt}.`, "55.17"); if (book(game).rolled === game.gt) add("illegal", "This was already rolled this Game-Turn.", "55.17");
    return E.action(game, `Bizerta: rolled ${a + b}`, issues, (n, lines) => { const s = open(n); s.rolled = n.gt; if (a + b === 12) { s.open = true; lines.push("Bizerta is open from this Game-Turn on"); } else lines.push("It stays closed. A 12 opens it"); });
  }
  /** At the end of a stage a port that lost no level to bombs gets one back (55.18). */
  function portsEnd(n, lines) {
    const shut = rulesOf(n).overPort === "lost" ? dueLots(n).filter((c) => portOf(n, laneOf(c.lane).to).held !== "cw" && !portsFor(n, c).some((p) => holds(fits(n, c, p)))).map((c) => c.id) : [];
    for (const [name, p] of Object.entries(n.sea.ports)) if (p.bomb > 0 && p.hitAt !== stageKey(n)) { p.bomb--; lines.push(`${name}: bomb damage mended by one level, now ${fmt(portNow(n, name).level)} of ${fmt(fullOf(n, name))} (55.18)`); }
    for (const c of [...n.sea.convoys]) { const x = less(n, c, { rp: {} }); if (!holds(x)) drop(n.sea, [c.id]); else if (rulesOf(n).overPort === "lost" && (c.part || shut.includes(c.id))) { lines.push(`Convoy to ${laneOf(c.lane).to}: ${restText(x)} did not land and ${restText(x).includes(" and ") ? "are" : "is"} lost (56.27)`); lose(n, c, x); } }
  }

  /* ---------- supplies at a port: in its hex or its off-map box ---------- */
  const homeHex = (game, name, amounts) => { const h = S.ports[name].hexes; return h.find((x) => amounts && SUPPLIES.every((s) => E.have(game, x, s) >= (amounts[s] || 0))) || h[0]; };
  const haveAt = (game, name, s) => { const R = S.ports[name]; return R.box ? (s === "water" ? Infinity : Number(book(game).box[R.box][s]) || 0) : Math.max(...R.hexes.map((h) => E.have(game, h, s))); };      // 8.87
  function takeAt(n, name, amounts) {
    const R = S.ports[name]; if (R.box) { const b = open(n).box[R.box]; for (const s of KINDS) b[s] -= amounts[s] || 0; return; }
    const hex = homeHex(n, name, amounts); for (const s of SUPPLIES) if (amounts[s]) E.takeStock(n, hex, s, amounts[s]);
  }
  function putAt(n, name, amounts, lines) {
    const R = S.ports[name]; if (R.box) { const b = open(n).box[R.box]; for (const s of SUPPLIES) b[s] = (Number(b[s]) || 0) + (amounts[s] || 0); return; }
    const hex = R.hexes[0]; if (E.endless(n, hex)) return; const st = E.stockOf(n, hex); for (const s of SUPPLIES) st[s] = (Number(st[s]) || 0) + (amounts[s] || 0);
    if (E.placeAt(n, hex).dump !== "real") lines.push(`${hex} has no constructed dump, so convoys cannot load there`);
  }
  function roomAt(game, name, amounts, add) {
    const R = S.ports[name], hex = R.hexes[0], cap = R.box ? null : E.capacity(game, hex); if (!cap) return;
    for (const s of SUPPLIES) if (amounts[s]) { const all = (Number((game.stocks[hex] || {})[s]) || 0) + E.landedOf(game, hex, s) + amounts[s]; if (all > cap[s]) add("illegal", `${name} may hold ${fmt(cap[s])} ${NAMES[s]}${E.isDump(game, hex) ? "" : " without a dump"}; it would have ${fmt(all)}.`, "54.13"); }
  }
  function boxCheck(game, box, id, dir, amounts, add) {
    const u = game.units[id], list = SUPPLIES.filter((s) => amounts[s] > 0); if (!u || E.campOf(game, u) !== box) add("stop", `Choose trucks that are in ${box}.`); if (!list.length) add("stop", "Enter how much to move.");
    if (!u) return list; if (!E.truckTotal(u)) add("stop", `${u.name} has no trucks.`); if (spent(u)) add("illegal", "Trucks may not move in a stage in which they load or unload off the map.", "8.88");
    if (dir === "load") {
      for (const s of list) if (s !== "water" && amounts[s] > (book(game).box[box][s] || 0)) add("stop", `${box} has ${fmt(book(game).box[box][s] || 0)} ${NAMES[s]}.`);
      if (E.truckLoad(Object.fromEntries(SUPPLIES.map((s) => [s, (u.cargo[s] || 0) + (amounts[s] || 0)])), u.trucks) > 1 + 1e-9) add("illegal", `The trucks of ${u.name} cannot hold all that.`, "54.2");
    } else for (const s of list) if (amounts[s] > (u.cargo[s] || 0)) add("stop", `${u.name} carries ${fmt(u.cargo[s] || 0)} ${NAMES[s]}.`);
    return list;
  }
  /** Trucks load or unload in Tripoli or Tunis. They stay there for the stage (8.88). */
  function boxTrucks(game, { box, id, dir, amounts }) {
    const [issues, add] = E.issueList(), list = boxCheck(game, box, id, dir, amounts, add), u = game.units[id], k = dir === "load" ? 1 : -1;
    return E.action(game, `${u ? u.name : "Trucks"} ${dir === "load" ? "load" : "unload"} in ${box}: ${amount(amounts)}`, issues, (n, lines) => {
      const b = open(n).box[box], x = n.units[id]; for (const s of list) { if (s !== "water") b[s] = (b[s] || 0) - k * amounts[s]; x.cargo[s] = (x.cargo[s] || 0) + k * amounts[s]; }
      x.stage.boxed = true; lines.push("These trucks may not move this stage (8.88)");
    });
  }
  /** A convoy not on the map yet waits in a box. */
  function toBox(game, id, box) {
    const [issues, add] = E.issueList(), u = game.units[id]; if (!u || !book(game).box[box]) add("stop", "Choose a unit."); else if (validHex(hexOf(game, u))) add("stop", `${u.name} is on the map.`);
    return E.action(game, u ? `${u.name} is in ${box}` : "Unit", issues, (n) => { n.units[id].camp = box; });
  }

  /* ---------- planning convoys (56.1, 56.2) ---------- */
  const laneOf = (id) => LANES.find((l) => l.id === id), monthOf = (gt) => E.monthOf(gt);
  const letterOf = (game, gt) => (rulesOf(game).convoyLevel === "choose" ? book(game).letters[monthOf(gt)] : S.levels[gt]) || null;
  const laneOpen = (game, l, gt) => gt >= l.gt && (l.to !== "Bizerta" || book(game).open);
  const turnTimes = (game, gt, early, add) => {
    if (game.side !== "ax") add("stop", "Only the Axis plans naval convoys."); if (!(Number.isInteger(gt) && gt >= 1 && gt <= 111)) return add("stop", "Enter the Game-Turn they sail.");
    if (gt < game.gt) return add("stop", `Game-Turn ${gt} is past.`); if (early) return;
    if (gt !== game.gt + 1) add("illegal", `Convoys are planned one Game-Turn ahead: now for Game-Turn ${game.gt + 1}.`, "56.0, 56.21"); else if (game.ops > 1) add("illegal", "Convoys are planned in the Naval Convoy Schedule Phase, before the first stage.", "56.15");
  };
  /** The letter for a month under the optional rule (56.29). */
  function chooseLevel(game, gt, letter) {
    const [issues, add] = E.issueList(), m = monthOf(gt), l = book(game).letters, before = (() => { let k = gt; while (k > 1 && monthOf(k) === m) k--; return monthOf(k); })(), after = (() => { let k = gt; while (k < 111 && monthOf(k) === m) k++; return monthOf(k); })(), used = Object.entries(l).filter(([k, v]) => k !== m && v === letter).length;
    if (!S.capacity[letter]) add("stop", "Choose a letter."); else {
      if (rulesOf(game).convoyLevel !== "choose") add("illegal", "The house rules take the level from the chart.", "56.29"); if (l[m]) add("illegal", `${m} already has level ${l[m]}.`, "56.29");
      if (used >= S.budget[letter]) add("illegal", `Level ${letter} may be used in ${S.budget[letter]} months, and already was.`, "56.29"); for (const near of new Set([before, after])) if (near !== m && letter > "B" && l[near] === letter) add("illegal", `Level ${letter} is used in ${near}. None above B may be used twice running.`, "56.29");
    }
    return E.action(game, `Convoy level for ${m}: ${letter}`, issues, (n) => { const b = open(n); b.letters = { ...b.letters, [m]: letter }; });
  }
  /** Roll the tonnage of a Game-Turn. `letter` is needed only where the chart has none. */
  function rollConvoy(game, { gt, die: d, letter, early = false }) {
    const [issues, add] = E.issueList(), at = letterOf(game, gt) || (rulesOf(game).convoyLevel === "chart" && !S.levels[gt] ? letter : null), c = S.capacity[at]; turnTimes(game, gt, early, add);
    if (!c) add("stop", rulesOf(game).convoyLevel === "choose" ? `Choose the level for ${monthOf(gt)} first.` : "The chart has no level for this Game-Turn. Choose one.", "56.4"); if (!die(d)) add("stop", "Roll one die.");
    if (book(game).turns[gt]) add("illegal", `The tonnage for Game-Turn ${gt} was already rolled.`, "56.21");
    return E.action(game, `Convoy tonnage for Game-Turn ${gt}`, issues, (n, lines) => { const b = open(n), all = c.by[d - 1]; b.turns = { ...b.turns, [gt]: { letter: at, die: d, tons: all } }; lines.push(`Level ${at}, roll ${d}: ${fmt(all)} tons`); });
  }
  const lots = (game, gt, lane) => book(game).convoys.filter((c) => c.gt === gt && (!lane || c.lane === lane) && holds({ ...c, rp: menOf(game, c) })), planOf = (game, id) => E.replacements(game).plans.find((p) => p.id === +id);
  /** Replacement Points a piece of cargo still carries: an order may have been cancelled or brought in some other way since. */
  const menOf = (game, c) => Object.fromEntries(Object.entries(c.rp).map(([id, k]) => { const p = planOf(game, id); return [id, p ? Math.min(k, E.planRest(p)) : 0]; }).filter(([, k]) => k > 0));
  const aboard = (game, id) => (game.sea ? sum(book(game).convoys, (c) => menOf(game, c)[id] || 0) : 0), rpTons = (game, c) => sum(Object.entries(menOf(game, c)), ([id, k]) => k * E.tonsOf(planOf(game, id).item));
  /** Replacement Points of a Game-Turn that no convoy carries yet: [plan, how many]. */
  const loose = (game, gt) => E.replacements(game).plans.filter((p) => p.gt === gt && E.tonsOf(p.item)).map((p) => [p, E.planRest(p) - aboard(game, p.id)]).filter(([, k]) => k > 0);
  /** Tonnage of a Game-Turn: all of it, what replacements take first (20.64), what supplies take, what is left. */
  function shipping(game, gt) { const t = book(game).turns[gt], rp = E.tonsFor(game, gt), sent = book(game).sent[gt] || 0, used = round(sent + sum(lots(game, gt), tons)); return { ...t, known: !!t, rp, used, left: t ? round(t.tons - rp - used) : 0 }; }
  /** Tons of a Game-Turn that neither supplies nor Replacement Points have used yet. Points in no convoy do not count. Null if nothing was rolled. */
  const spareTons = (game, gt) => { const t = shipping(game, gt); return t.known ? round(t.left + sum(loose(game, gt), ([p, k]) => k * E.tonsOf(p.item))) : null; };
  /** Stacking Points and tonnage cut of Replacement Points: { planId: n } (54.5, 55.3). */
  function points(game, rp) {
    const how = rulesOf(game).portPoints, out = { spIn: 0, cut: 0 };
    for (const [id, k] of Object.entries(rp)) { const p = planOf(game, id); if (!p || !k) continue; const x = P.items[p.item], sp = k * (x.truck ? S.sp.truck : S.sp.point); out.spIn += sp; if (how === "all" || (how === "men" && x.cat === "infantry")) out.cut += sp; }
    return { spIn: round(out.spIn), cut: round(out.cut) };
  }
  const load = (game, c) => ({ in: tons(c), ...points(game, menOf(game, c)) });
  /** What all planned cargo of one stage, or by house rule of the whole Game-Turn, asks of a port, against its level now. What the port already handled in that time counts too. */
  function forecast(game, gt, ops, port) {
    const turn = rulesOf(game).portSpan === "turn", now = gt === game.gt && (turn || ops === game.ops), list = lots(game, gt).filter((c) => (turn || c.ops === ops) && laneOf(c.lane).to === port), bare = now ? game : { ...game, sea: { ...book(game), ports: { ...book(game).ports, [port]: { ...portOf(game, port), use: null } } } }, x = { in: 0, spIn: 0, cut: 0 };
    for (const c of list) { const l = load(game, c); for (const k of Object.keys(x)) x[k] += l[k]; } const [issues, add] = E.issueList(); if (list.length) checkPort(bare, port, x, add);
    return { ...portNow(bare, port, x), issues: issues.filter((i) => i.level !== "unknown") };
  }
  /** Tons of supplies one more load may hold: what the Game-Turn has left, and what the port can take beside everything planned for that stage. */
  function roomFor(game, { gt, lane, ops, rp = {} }) {
    const g = { ...game, sea: { ...book(game), convoys: [...book(game).convoys, { id: 0, gt, lane, ops, fuel: 0, ammo: 0, stores: 0, rp }] } }, r = forecast(g, gt, ops, laneOf(lane).to), all = Math.max(0, shipping(game, gt).left);
    if (!r.level) return all; const low = r.full == null ? 0 : r.full - up(r.full / 3);
    const calm = rulesOf(game).portMix === "yes" && S.ports[r.name].in > 1 && !r.crowded && r.use.spIn > low && r.use.spIn <= r.full + 1e-6 ? r.cap / 2 - T.fuel - r.use.in : Infinity;                                        // stay below half, or troops no longer fit (30.57)
    return Math.max(0, Math.min(all, r.left, calm));
  }
  /** Put cargo in a lane for one stage of a Game-Turn. */
  function loadConvoy(game, { gt, lane, ops, amounts = {}, rp = {}, early = false }) {
    const [issues, add] = E.issueList(), l = laneOf(lane), cargo = Object.fromEntries(KINDS.map((s) => [s, Number(amounts[s]) || 0])), men = Object.fromEntries(Object.entries(rp).filter(([, k]) => k > 0)), t = shipping(game, gt); turnTimes(game, gt, early, add);
    if (!l) add("stop", "Choose a shipping lane."); if (![1, 2, 3].includes(ops)) add("stop", "Choose the stage of arrival."); if (gt === game.gt && ops < game.ops) add("stop", `Stage ${ops} is past.`);
    if (!KINDS.some((s) => cargo[s]) && !Object.keys(men).length) add("stop", "Enter what to load."); if (KINDS.some((s) => !Number.isInteger(cargo[s]) || cargo[s] < 0) || Object.values(men).some((k) => !Number.isInteger(k))) add("stop", "Enter whole points.");
    if (!t.known) add("stop", `Roll the tonnage for Game-Turn ${gt} first.`, "56.21");
    const lim = E.limits(game); if (l && lim.lanes && gt <= 2 && !lim.lanes.includes(l.id)) add("illegal", `In September 1940 convoys sail only on lanes ${lim.lanes.join(", ")}.`, "60.37"); if (["race-for-tobruk", "desert-fox-campaign"].includes(game.scenario) && gt === 26) add("illegal", "No convoy sails in Game-Turn 26.", "61.44"); if (lim.none) add("note", "This scenario has no replacements.", "63.47");
    if (l && gt < l.gt) add("illegal", `Lane ${lane} opens in Game-Turn ${l.gt}, ${E.dateOf(l.gt)}.`, "56.14, 55.17"); else if (l && !laneOpen(game, l, gt)) add("illegal", "Bizerta is not open to the Axis yet.", "55.17");
    if (l && l.to !== "Bizerta" && portOf(game, l.to).held === "cw") add("illegal", `The Commonwealth holds ${l.to}.`, "56.15"); if (book(game).raids[`${gt}/${lane}`] != null) add("illegal", "This convoy has already been bombed.", "56.15");
    for (const [id, k] of Object.entries(men)) { const p = planOf(game, id), free = p ? E.planRest(p) - aboard(game, id) : 0; if (!p || p.gt !== gt || !E.tonsOf(p.item)) add("stop", "Those Replacement Points are not due then."); else if (k > free) add("stop", `${itemName(p)}: ${fmt(Math.max(0, free))} are not in a convoy yet.`); }
    const need = tons(cargo), people = sum(Object.entries(men), ([id, k]) => (planOf(game, id) ? k * E.tonsOf(planOf(game, id).item) : 0)), full = t.known ? round(t.tons - spareTons(game, gt) + people + need) : 0;
    if (t.known && need && need > t.left + 1e-6) add("illegal", `${fmt(Math.max(0, t.left))} tons are left for supplies. This needs ${fmt(need)}.`, "56.22, 20.64");
    else if (t.known && full > t.tons + 1e-6) add("illegal", `The convoys of Game-Turn ${gt} have ${fmt(t.tons)} tons. With this they would carry ${fmt(full)}.`, "56.22");
    if (l && [1, 2, 3].includes(ops) && !issues.some((i) => i.level === "stop")) for (const i of forecast({ ...game, sea: { ...book(game), convoys: [...book(game).convoys, { id: 0, gt, lane, ops, ...cargo, rp: men }] } }, gt, ops, l.to).issues) if (i.level === "illegal" && !/holds|not open/.test(i.text)) add("cost", `As the port is now, not all of this can land. ${i.text}`, i.cite);
    const names = [amount(cargo), ...Object.entries(men).map(([id, k]) => `${fmt(k)} ${planOf(game, id) ? itemName(planOf(game, id)) : ""}`)].filter(Boolean).join(", ");
    return E.action(game, `Convoy to ${l ? l.to : "?"}, Game-Turn ${gt} stage ${ops}: ${names}`, issues, (n) => {
      const b = open(n), old = b.convoys.find((c) => c.gt === gt && c.lane === lane && c.ops === ops), c = old || { id: ++n.seq, gt, lane, ops, fuel: 0, ammo: 0, stores: 0, rp: {} }; if (!old) b.convoys = [...b.convoys, c];
      for (const s of KINDS) c[s] += cargo[s]; for (const [id, k] of Object.entries(men)) c.rp[id] = (c.rp[id] || 0) + k;
    }, { tons: need });
  }
  const drop = (b, ids) => { b.convoys = b.convoys.filter((c) => !ids.includes(c.id)); };
  /** Take cargo off again. Once planned, a convoy may not be changed (56.15). */
  function unloadConvoy(game, id) {
    const [issues, add] = E.issueList(), c = book(game).convoys.find((x) => x.id === id); if (!c) add("stop", "Choose the cargo.");
    else if (c.gt <= game.gt || game.ops > 1) add("illegal", "The plan may not be changed after the Naval Convoy Schedule Phase.", "56.15");
    return E.action(game, c ? `Taken out of the convoy to ${laneOf(c.lane).to}, stage ${c.ops}` : "Convoy", issues, (n) => drop(open(n), [id]));
  }
  /** The port was captured: the convoy never sails (56.15). */
  function cancelConvoy(game, gt, lane) {
    const [issues, add] = E.issueList(), list = lots(game, gt, lane), to = (laneOf(lane) || {}).to, pool = rulesOf(game).cutConvoy === "pool"; if (!list.length) add("stop", "There is no convoy in this lane."); else if (portOf(game, to).held !== "cw") add("illegal", `${to} is not marked as captured. Only then is a convoy cancelled.`, "56.15");
    return E.action(game, `Convoy to ${to} cancelled`, issues, (n, lines) => {
      const b = open(n), plans = (n.replace || { plans: [] }).plans; let rp = 0;
      for (const c of list) for (const [id, k] of Object.entries(menOf(n, c))) { const p = plans.find((x) => x.id === +id), m = Math.min(k, E.planRest(p)); rp += m; if (pool) p.n -= m; else p.lost += m; }
      if (n.replace) n.replace.plans = plans.filter((p) => p.n > 0); drop(b, list.map((c) => c.id)); lines.push("It never sails"); if (rp) lines.push(`${fmt(rp)} Replacement Points ${pool ? "go back to the pool" : "are lost"}`);
    });
  }
  /** The rules do not say what becomes of points that no port can take in for good. Both players agree: back to the pool, or lost. */
  function leaveAboard(game, id, pool) {
    const [issues, add] = E.issueList(), c = book(game).convoys.find((x) => x.id === id), men = c ? menOf(game, c) : {}, all = sum(Object.values(men), (x) => x); if (!c) add("stop", "Choose the cargo."); else if (!all) add("stop", "No Replacement Points are aboard.");
    else { if (c.gt > game.gt || (c.gt === game.gt && c.ops > game.ops)) add("illegal", `This cargo arrives in Game-Turn ${c.gt}, stage ${c.ops}.`, "56.25"); add("note", "The rules do not cover this. Agree on it with your opponent.", "56.15"); }
    return E.action(game, `${fmt(all)} Replacement Points ${pool ? "go back to the pool" : "are given up"}`, issues, (n, lines) => {
      const b = open(n), x = b.convoys.find((y) => y.id === id), plans = (n.replace || { plans: [] }).plans; for (const [pid, k] of Object.entries(menOf(n, x))) { const p = plans.find((y) => y.id === +pid), m = Math.min(k, E.planRest(p)); if (pool) p.n -= m; else p.lost += m; }
      if (n.replace) n.replace.plans = plans.filter((p) => p.n > 0); x.rp = {}; if (!KINDS.some((s) => x[s] > 0)) drop(b, [id]); lines.push(`They were aboard the convoy of Game-Turn ${c.gt} to ${laneOf(c.lane).to}`);
    });
  }
  /** Tons and flak of a lane (56.16), and the size told to a successful reconnaissance (42.53). */
  function convoyInfo(game, gt, lane) { const list = lots(game, gt, lane), t = sum(list, (c) => tons(c) + rpTons(game, c)); return { tons: t, flak: Math.floor(t / 1000 + 1e-9), sizes: [t <= 5000 ? "Small" : "", t >= 3000 && t <= 10000 ? "Medium" : "", t >= 7000 ? "Large" : ""].filter(Boolean) }; }
  /** Cargo types that lose points apart from each other (41.67). */
  const typeOf = (x) => (x.truck ? "trucks" : x.cat === "tank" ? `${x.nat} tanks` : ["artillery", "anti_tank", "anti_air"].includes(x.cat) ? `${x.nat} guns` : `${x.nat} ${x.cat}`);
  const TYPE = { trucks: "Truck Points", "it tanks": "Italian tanks", "de tanks": "German tanks", "it guns": "Italian guns", "de guns": "German guns", "it infantry": "Italian infantry", "de infantry": "German infantry", "it recce": "Italian recce", "de recce": "German recce" };
  /** Commonwealth bombers hit a convoy: a percentage of every type of cargo, rounded up (41.66, 41.67). */
  function raid(game, { gt, lane, pct }) {
    const [issues, add] = E.issueList(), list = lots(game, gt, lane), key = `${gt}/${lane}`, types = new Map(); if (!list.length) add("stop", "There is no convoy in this lane.");
    if (!(Number.isInteger(pct) && pct >= 0 && pct <= 100)) add("stop", "Enter the percentage lost."); else if (![0, 5, 10, 20, 25, 30, 40, 50].includes(pct)) add("illegal", "The table gives losses of 5, 10, 20, 25, 30, 40 or 50 percent.", "41.66");
    if (gt !== game.gt) add("illegal", "Convoys are bombed in the Game-Turn in which they arrive.", "41.66"); else if (game.ops > 1) add("illegal", "Convoys are bombed before the first stage.", "41.65"); if (book(game).raids[key] != null) add("illegal", "This convoy was already bombed this Game-Turn.", "41.66");
    const put = (type, c, k, set) => { if (k > 0) types.set(type, [...(types.get(type) || []), { c, k, set }]); };
    for (const c of list) { for (const s of KINDS) put(NAMES[s], c.id, c[s], [s]); for (const [id, k] of Object.entries(menOf(game, c))) put(typeOf(P.items[planOf(game, id).item]), c.id, k, ["rp", id]); }
    // Points of one type are lost in proportion from everything that carries it; what is left over comes from the largest shares.
    const cut = []; for (const [type, parts] of types) { const all = sum(parts, (p) => p.k), lose = Math.min(all, up(all * pct / 100)), shares = parts.map((p) => ({ ...p, x: Math.floor(p.k * lose / all + 1e-9), r: (p.k * lose / all) % 1 })); let rest = lose - sum(shares, (p) => p.x); for (const p of [...shares].sort((a, b) => b.r - a.r)) if (rest > 0 && p.x < p.k) { p.x++; rest--; } if (lose) cut.push({ type, lose, shares }); }
    return E.action(game, `Convoy to ${(laneOf(lane) || {}).to} bombed: ${pct}% lost`, issues, (n, lines) => {
      const b = open(n), plans = (n.replace || { plans: [] }).plans; b.raids = { ...b.raids, [key]: pct }; b.sent = { ...b.sent };
      for (const c of list) b.convoys.find((x) => x.id === c.id).rp = menOf(game, c);
      for (const { type, lose, shares } of cut) { for (const p of shares) { const c = b.convoys.find((x) => x.id === p.c); if (p.set[0] === "rp") { c.rp[p.set[1]] -= p.x; const q = plans.find((x) => x.id === +p.set[1]); q.lost += Math.min(p.x, E.planRest(q)); } else { c[p.set[0]] -= p.x; b.sent[gt] = (b.sent[gt] || 0) + p.x * T[p.set[0]]; } } lines.push(`${TYPE[type] || type}: ${fmt(lose)} of ${fmt(sum(shares, (p) => p.k))} lost`); }
      drop(b, b.convoys.filter((c) => !KINDS.some((s) => c[s] > 0) && !Object.values(c.rp).some((k) => k > 0)).map((c) => c.id)); if (!pct) lines.push("Nothing lost");
    });
  }

  /* ---------- arrival (56.25 to 56.28) ---------- */
  const dueLots = (game) => book(game).convoys.filter((c) => (c.gt < game.gt || (c.gt === game.gt && c.ops <= game.ops)) && holds({ ...c, rp: menOf(game, c) }));
  /** Whether a port can take this cargo on top of what it handled already. The same tests as checkPort. */
  function takes(game, port, x) {
    const l = { in: tons(x), ...points(game, x.rp) }, r = portNow(game, port, l), had = portNow(game, port); if (!r.level || r.closed || r.held === "cw") return false;
    return !((l.in || l.cut) && r.use.in + r.use.out > r.cap + 1e-6) && !((l.spIn || (l.in && r.use.spIn && had.use.spIn <= (had.spIn || 0) + 1e-6)) && r.use.spIn > (r.spIn || 0) + 1e-6);
  }
  /** The most of a cargo the port can still take now: Replacement Points first, then ammunition, fuel and stores, which must not crowd them out (30.57). */
  function fits(game, c, port = laneOf(c.lane).to) {
    const out = { fuel: 0, ammo: 0, stores: 0, rp: {} }, most = (all, make) => { let lo = 0, hi = all; while (lo < hi) { const m = Math.ceil((lo + hi) / 2); if (takes(game, port, make(m))) lo = m; else hi = m - 1; } return lo; };
    for (const [id, k] of Object.entries(menOf(game, c))) { const x = most(k, (m) => ({ ...out, rp: { ...out.rp, [id]: m } })); if (x) out.rp[id] = x; }
    for (const s of ["ammo", "fuel", "stores"]) out[s] = most(c[s], (m) => ({ ...out, [s]: m }));
    return out;
  }
  const less = (game, c, x) => ({ ...Object.fromEntries(KINDS.map((s) => [s, c[s] - (x[s] || 0)])), rp: Object.fromEntries(Object.entries(menOf(game, c)).map(([k, n]) => [k, n - (x.rp[k] || 0)]).filter(([, n]) => n > 0)) });
  const holds = (x) => KINDS.some((s) => x[s] > 0) || Object.values(x.rp).some((k) => k > 0);
  /** Ports a cargo may use: its own, and Tripoli for what does not fit if the convoy is of level G (55.3, 56.15). */
  const portsFor = (game, c) => { const own = laneOf(c.lane).to; return own !== "Tripoli" && (book(game).turns[c.gt] || {}).letter === "G" ? [own, "Tripoli"] : [own]; };
  /** What to suggest landing at a port: at Tripoli only what the convoy's own port cannot take. */
  const landable = (game, c, port) => { const own = laneOf(c.lane).to; return port === own ? fits(game, c, own) : fits(game, { ...c, ...less(game, c, fits(game, c, own)) }, port); };
  /** Count cargo as lost. */
  function lose(n, c, x) {
    const b = open(n); b.sent = { ...b.sent, [c.gt]: (b.sent[c.gt] || 0) + tons(x) }; for (const [k, m] of Object.entries(x.rp)) { const q = n.replace && n.replace.plans.find((y) => y.id === +k); if (q) q.lost += Math.min(m, E.planRest(q)); }
    drop(b, [c.id]);
  }
  const restText = (x) => [amount(x), Object.keys(x.rp).length ? `${fmt(sum(Object.values(x.rp), (k) => k))} Replacement Points` : ""].filter(Boolean).join(" and ");
  /** Cargo comes ashore. Level G convoys may land what does not fit elsewhere at Tripoli (55.3). */
  function landConvoy(game, id, part, port) {
    const [issues, add] = E.issueList(), c = book(game).convoys.find((x) => x.id === id), own = c && laneOf(c.lane).to, men0 = c ? menOf(game, c) : {}, to = port || own, rules = rulesOf(game), take = { rp: {} }; if (!c) add("stop", "Choose the cargo.");
    else {
      const p = part || landable(game, c, to); for (const s of KINDS) take[s] = Number(p[s]) || 0; for (const k of Object.keys(men0)) if ((p.rp || {})[k] > 0) take.rp[k] = +p.rp[k];
      if (KINDS.some((s) => take[s] < 0 || !Number.isInteger(take[s]) || take[s] > c[s]) || Object.entries(take.rp).some(([k, x]) => !Number.isInteger(x) || x > men0[k])) add("stop", "That is more than the convoy carries.");
      if (!tons(take) && !Object.keys(take.rp).length) add("stop", part ? "Enter what lands." : `Nothing in it can land at ${to} now.`);
      if (c.gt > game.gt || (c.gt === game.gt && c.ops > game.ops)) add("illegal", `This cargo arrives in Game-Turn ${c.gt}, stage ${c.ops}.`, "56.25"); else if (c.gt < game.gt) add("note", `This was due in Game-Turn ${c.gt}.`);
      if (!portsFor(game, c).includes(to)) add("illegal", `This convoy sails to ${own}. Only level G convoys may use Tripoli for what does not fit.`, "56.15, 55.3");
      else if (to !== own) {
        const stay = fits(game, { ...c, ...less(game, c, take) }, own), more = (x) => takes(game, own, { ...stay, ...x });
        if (portOf(game, own).held === "cw") add("illegal", `${own} is in enemy hands, so this convoy is cancelled.`, "56.15");
        else if (KINDS.some((s) => take[s] > 0 && more({ [s]: stay[s] + 1 })) || Object.keys(take.rp).some((k) => more({ rp: { ...stay.rp, [k]: (stay.rp[k] || 0) + 1 } }))) add("illegal", `${own} can still take some of this. Only what does not fit there may land at Tripoli.`, "56.15, 55.3");
      }
      checkPort(game, to, load(game, take), add, "56.15"); roomAt(game, to, take, add);
    }
    const ok = !issues.some((i) => i.level === "stop"), rest = c && ok ? less(game, c, take) : null, over = !!rest && holds(rest), lost = rules.overPort === "lost", later = over && lost && (() => { const g = use(game, to, load(game, take)); return portsFor(game, c).some((p) => holds(fits(g, { ...c, ...rest }, p))); })();
    if (over) add(lost ? "cost" : "note", `Not landed: ${restText(rest)}. ${!lost ? "It waits, and may land in a later stage." : later ? "Some of it can still land in this stage. What is left when the stage ends is lost, by house rule." : "The house rule counts it as lost."}`, "56.27");
    const R = S.ports[to] || {}, men = Object.keys(take.rp).length ? E.receive(game, { where: R.box || R.hexes[0], amounts: take.rp, convoy: true }) : null; if (men && !issues.some((i) => i.level === "stop")) for (const i of men.issues) if (i.level === "stop") add("stop", i.text, i.cite);
    return E.action(game, `Convoy landed at ${to}: ${[amount(take), ...Object.entries(take.rp).map(([k, x]) => `${fmt(x)} ${planOf(game, k) ? itemName(planOf(game, k)) : ""}`)].filter(Boolean).join(", ")}`, issues, (n, lines) => {
      usePort(n, to, load(game, take)); putAt(n, to, take, lines); if (men) { men.change(n); lines.push(...men.lines); }
      const b = open(n), x = b.convoys.find((y) => y.id === id); b.sent = { ...b.sent, [c.gt]: (b.sent[c.gt] || 0) + tons(take) };
      if (over && (!lost || later)) { for (const s of KINDS) x[s] = rest[s]; x.rp = rest.rp; if (lost) x.part = true; } else if (over) lose(n, c, rest); else drop(b, [id]);
    });
  }

  /* ---------- Axis coastal shipping (56.3) ---------- */
  function ship(game, k) { const x = book(game).ships[k] || { at: "Tripoli", s: "", n: 0 }; return x.on === stageKey(game) ? { cp: 0, boxes: 0, ...x } : { ...x, cp: 0, boxes: 0, on: stageKey(game) }; }
  const CPA = 50, BOXES = 4, shipMost = (k, s) => Math.floor(S.ships[k] / T[s] + 1e-9);
  /** One leg: load where the ship is, sail, unload. Each part may be left out. */
  function sail(game, { ship: k, s = "", n: count = 0, to = "", hexes = 0, boxes = 0, off = 0 }) {
    const [issues, add] = E.issueList(), x = S.ships[k] ? ship(game, k) : null, free = rulesOf(game).shipLoad === "free", go = !!to && x && (to !== x.at || (!S.ports[to] && (hexes > 0 || boxes > 0))), cargo = x && x.n ? x.s : s, aboardN = x ? x.n + (count || 0) : 0, end = go ? to : x && x.at;
    if (game.side !== "ax") add("stop", "The Commonwealth has no coastal ship counters. Only the ports limit it.", "56.3"); if (!x) add("stop", "Choose a ship.");
    let cp = 0; const known = (p) => !!S.ports[p];
    if (x) {
      if (!count && !go && !off) add("stop", "Enter what the ship does.");
      if (count) {
        if (!whole(count) || !SUPPLIES.includes(s)) add("stop", "Choose the supply and enter whole points."); else if (!known(x.at)) add("stop", `Ship ${k} is at sea.`);
        else { if (x.n && x.s !== s) add("stop", `Ship ${k} carries ${NAMES[x.s]}. It may hold one kind of cargo at a time.`, "56.34"); if (aboardN * T[s] > S.ships[k] + 1e-6) add("illegal", `Ship ${k} holds ${fmt(S.ships[k])} tons: ${fmt(shipMost(k, s))} ${NAMES[s]}.`, "56.31"); const got = haveAt(game, x.at, s); if (got < count) add("stop", `${x.at} has ${fmt(got)} ${NAMES[s]}.`); checkPort(game, x.at, { out: count * T[s] }, add, "56.33"); if (!free) cp += 5; }
      }
      if (go) {
        if (!(hexes >= 0) || !(boxes >= 0) || (!hexes && !boxes)) add("stop", "Enter the sea hexes it sails, or the boxes off the map."); cp += (hexes || 0) + (boxes || 0) * CPA / BOXES;
        if (x.boxes + (boxes || 0) > BOXES) add("illegal", `Off the map a ship sails ${BOXES} boxes a stage.`, "56.31");
        if (known(to)) { const r = portNow(game, to); if (r.held === "cw") add("illegal", `The enemy holds ${to}.`, "56.33"); else if (r.closed) add("illegal", "Bizerta is not open to the Axis yet.", "55.17"); else if (!r.level) add("illegal", `${to} is closed: its Efficiency Level is 0.`, "56.33"); }
      }
      if (off) { if (!whole(off) || off > aboardN) add("stop", `Ship ${k} would carry ${fmt(aboardN)}.`); else if (!known(end)) add("stop", "It can unload only in a port."); else { const out = { in: off * T[cargo] }; checkPort(count && !go ? use(game, x.at, { out: count * T[s] }) : game, end, out, add, "56.33"); roomAt(game, end, { [cargo]: off }, add); if (!free) cp += 5; } }
      if (x.cp + cp > CPA + 1e-6) add("illegal", `Ship ${k} has ${fmt(CPA - x.cp)} of its ${CPA} CP left. This takes ${fmt(cp)}.`, "56.31, 56.35");
    }
    const what = [count ? `loads ${fmt(count)} ${NAMES[s] || ""} at ${x && x.at}` : "", go ? `sails to ${to}` : "", off ? `unloads ${fmt(off)} ${NAMES[cargo] || ""}${go || count ? "" : ` at ${end}`}` : ""].filter(Boolean).join(", ");
    return E.action(game, `Ship ${k} ${what}`, issues, (n, lines) => {
      const y = { ...ship(n, k) }; if (count) { takeAt(n, x.at, { [s]: count }); usePort(n, x.at, { out: count * T[s] }); y.s = s; y.n += count; }
      if (go) { y.at = to; y.boxes += boxes || 0; } if (off) { y.n -= off; putAt(n, end, { [cargo]: off }, lines); usePort(n, end, { in: off * T[cargo] }); if (!y.n) y.s = ""; }
      y.cp += cp; open(n).ships = { ...book(n).ships, [k]: y }; lines.push(`${fmt(cp)} CP, ${fmt(CPA - y.cp)} left`);
    }, { cp });
  }
  const use = (game, name, extra) => { const n = E.clone({ ...game, log: [] }); usePort(n, name, extra); return n; };
  /** Put a ship somewhere by hand, for the start of a game. */
  function placeShip(game, k, at) { const [issues, add] = E.issueList(); if (!S.ships[k]) add("stop", "Choose a ship."); return E.action(game, `Ship ${k} placed at ${at}`, issues, (n) => { open(n).ships = { ...book(n).ships, [k]: { ...ship(n, k), at } }; }); }

  /* ---------- Commonwealth coastal shipping and sea transfer (30.5, 55, 57) ---------- */
  function coastal(game, { from, to, amounts }) {
    const [issues, add] = E.issueList(), list = SUPPLIES.filter((s) => amounts[s] > 0), t = tons(amounts);
    if (game.side !== "cw") add("stop", "The Axis moves supplies along the coast with its four ships.", "56.3"); if (!S.ports[from] || !S.ports[to] || from === to) add("stop", "Choose two different ports."); if (!list.length) add("stop", "Enter how much to send.");
    if (S.ports[from] && S.ports[to] && from !== to && list.length) { for (const s of list) { const got = haveAt(game, from, s); if (!Number.isInteger(amounts[s])) add("stop", "Enter whole points."); else if (got < amounts[s]) add("stop", `${from} has ${fmt(got)} ${NAMES[s]}.`); } checkPort(game, from, { out: t }, add); checkPort(game, to, { in: t }, add); roomAt(game, to, amounts, add); }
    return E.action(game, `By sea from ${from || "?"} to ${to || "?"}: ${amount(amounts)}`, issues, (n, lines) => { takeAt(n, from, amounts); usePort(n, from, { out: t }); usePort(n, to, { in: t }); putAt(n, to, amounts, lines); lines.push(`${fmt(t)} tons`); }, { tons: t });
  }
  /** What moving units by sea asks of the ports: Stacking Points, and 50 tons for each Truck Point beyond the TOE points (54.5). */
  function seaLoad(game, ids) {
    const x = { sp: 0, tons: 0, zero: 0 };
    for (const id of ids) { const all = E.membersOf(game, id), u = game.units[id], trucks = sum(all, E.truckTotal), toe = sum(all, (m) => E.toeOf(m)); x.tons += (E.isConvoy(u) ? trucks : Math.max(0, trucks - toe)) * S.truckTons + (E.isConvoy(u) ? tons(u.cargo) : 0); if (E.isConvoy(u)) continue; const sp = u.rp ? E.toeOf(u) * S.sp.point : E.spOf(game, u); x.sp += sp; if (!sp) x.zero++; }
    return { ...x, sp: round(x.sp) };
  }
  /** Move units from port to port in the Truck Convoy Phase (30.5). */
  function seaMove(game, { ids, from, to }) {
    const [issues, add] = E.issueList(), list = ids.map((id) => game.units[id]).filter((u) => u && !u.parent), x = seaLoad(game, list.map((u) => u.id)), people = list.some((u) => !E.isConvoy(u));
    if (game.side !== "cw") add("illegal", "Only the Commonwealth may move troops by sea.", "30.5"); if (!S.ports[from] || !S.ports[to] || from === to || !S.ports[to].hexes.length) add("stop", "Choose two different ports."); if (!list.length) add("stop", "Choose the units to move.");
    if (list.length && S.ports[from] && S.ports[to] && from !== to) {
      for (const u of list) {
        if (E.membersOf(game, u.id).some((m) => m.flags.working)) add("illegal", `${u.name} is building or training this stage and may not move.`, "24.12, 55.27");
        if (!S.ports[from].hexes.includes(normHex(u.hex))) add("stop", `${u.name} is not in ${from}.`); const cpa = E.workCpa(game, u.id), used = Math.max(...E.membersOf(game, u.id).map(spent)); if (used) add("illegal", `${u.name} has spent ${fmt(used)} CP this stage. It must have spent none.`, "30.55"); if (cpa == null) add("unknown", `The CPA of ${u.name} is not known. Enter the CP it spends by hand.`);
      }
      if (people) for (const p of [from, to]) if (portOf(game, p).movedAt === stageKey(game)) add("illegal", `${p} has already had its one transfer of troops this stage.`, "30.52");
      checkPort(game, from, { spOut: x.sp, out: x.tons, zeroOut: x.zero }, add, "30.56"); checkPort(game, to, { spIn: x.sp, cut: x.sp, in: x.tons, zero: x.zero }, add, "30.56");
    }
    return E.action(game, `By sea from ${from || "?"} to ${to || "?"}: ${E.names(list.map((u) => ({ u })))}`, issues, (n, lines) => {
      usePort(n, from, { spOut: x.sp, out: x.tons }); usePort(n, to, { spIn: x.sp, cut: x.sp, in: x.tons, zero: x.zero }); if (people) for (const p of [from, to]) portRef(n, p).movedAt = stageKey(n);
      for (const u of list) { const cpa = E.workCpa(game, u.id) || 0; for (const m of E.membersOf(n, u.id)) { m.hex = S.ports[to].hexes[0]; m.stage.own += cpa; m.stage.moved = true; m.stage.contact = "none"; } if (cpa) lines.push(`${u.name}: ${fmt(cpa)} CP, its whole allowance (30.55)`); }
      lines.push(`${fmt(x.sp)} Stacking Point${x.sp === 1 ? "" : "s"}${x.tons ? ` and ${fmt(x.tons)} tons of trucks` : ""}`);
    }, x);
  }

  /** What the turn page should point out. */
  function seaDue(game) {
    const b = book(game), out = [], add = (level, text, cite, view = "sea") => out.push([level, text, cite, view]); if (!game.sea) return out;
    if (game.side === "ax") {
      if (bizertaDue(game)) add("note", "Roll two dice: a 12 opens Bizerta.", "55.17"); const next = game.gt + 1;
      if (game.ops === 1 && next <= 111) { if (!b.turns[next]) add("cost", `Plan the convoys for Game-Turn ${next}: roll their tonnage.`, "56.21", "sea-plan"); else { const t = shipping(game, next), l = loose(game, next); if (l.length) add("cost", `${fmt(sum(l, ([, k]) => k))} Replacement Points due in Game-Turn ${next} are in no convoy.`, "56.24", "sea-plan"); if (t.left < 0) add("cost", `Replacements and supplies for Game-Turn ${next} need ${fmt(-t.left)} tons more than there are.`, "20.64", "sea-plan"); else if (t.left >= 1) add("note", `${fmt(t.left)} tons of the convoys for Game-Turn ${next} are still empty.`, "56.22", "sea-plan"); } }
      for (const l of LANES) if (portOf(game, l.to).held === "cw" && b.convoys.some((c) => c.lane === l.id && holds({ ...c, rp: menOf(game, c) }))) add("cost", `${l.to} is in enemy hands. Cancel the convoys to it.`, "56.15", "sea-plan");
      const due = dueLots(game).filter((c) => portOf(game, laneOf(c.lane).to).held !== "cw"); const can = (c) => portsFor(game, c).some((p) => holds(landable(game, c, p))), where = (l) => [...new Set(l.map((c) => laneOf(c.lane).to))].join(" and "), now = due.filter(can), stuck = due.filter((c) => !can(c));
      if (now.length) add("cost", `Convoy cargo is due at ${where(now)}.`, "56.28", "sea-land"); if (stuck.length) add("note", `Convoy cargo waits off ${where(stuck)}. The port can take none of it now.`, "56.28, 55.3", "sea-land");
    }
    for (const [name, p] of Object.entries(b.ports)) if (p.held === game.side && p.mines) add("note", `${fmt(p.mines)} mine${p.mines > 1 ? "s" : ""} in ${name}.`, "55.27");
    return out;
  }
  Object.assign(E, { sea: book, aboard, menOf, portOf, portNow, checkPort, setPorts, fixPort, hitPort, canWork, workCost, harbor, bizertaDue, rollBizerta, portsEnd, haveAt, boxTrucks, toBox, laneOf, laneOpen, letterOf, chooseLevel, rollConvoy, shipping, loose, lots, loadConvoy, unloadConvoy, cancelConvoy, leaveAboard, convoyInfo, raid, dueLots, fits, landable, spareTons, rpLoad: points, usePort, landConvoy, portForecast: forecast, roomFor, ship, shipMost, sail, placeShip, coastal, seaLoad, seaMove, seaDue, cargoTons: tons, seaAmount: amount, SEA_KINDS: KINDS });
})(typeof window !== "undefined" ? window : globalThis);
