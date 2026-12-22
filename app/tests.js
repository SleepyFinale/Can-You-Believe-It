/* Engine tests. Open tests.html, or run: python tools/run_tests.py */
(function () {
  "use strict";
  const E = window.CNA, results = [];
  const test = (name, f) => { try { f(); results.push([true, name]); } catch (e) { results.push([false, `${name}: ${e.message}`]); } };
  const is = (got, want, what = "value") => { if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${what} was ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`); };
  const near = (got, want, what) => { if (Math.abs(got - want) > 0.005) throw new Error(`${what} was ${got}, expected ${want}`); };
  const find = (f) => Object.keys(E.REF.units).find((k) => f(E.REF.units[k], k));
  const weather = (kind, maps = []) => ({ kind, maps, set: true });
  function game(...units) {
    const g = E.newGame({ id: "t", name: "Test", side: "cw", gt: 40 });
    units.forEach((u) => { g.units[u.id] = u; });
    g.stocks.C1010 = { ammo: 0, fuel: 5000, stores: 0, water: 5000 };
    return g;
  }
  const INF10 = find((u) => u.code === "cw:p"), INF8 = find((u) => u.code === "cw:u"), TANKS = find((u) => u.code === "cw:g");
  function unit(id, key, over = {}) { return Object.assign(E.makeUnit(key, id), { hex: "C1010" }, over); }
  const crusaders = (over) => unit("t", TANKS, { groups: [{ w: "cw|Crusader Mk.I", toe: 10 }], ...over });
  const step = (o) => ({ ...E.newStep(), ...o });
  const plan = (ids, steps, o = {}) => ({ ...E.newPlan(ids), steps: steps.map(step), ...o });
  const illegal = (r) => r.issues.filter((i) => i.level === "illegal").map((i) => i.text);
  const has = (r, text) => { if (!r.issues.some((i) => i.text.includes(text))) throw new Error(`no issue containing "${text}". Got: ${r.issues.map((i) => i.text).join(" | ") || "none"}`); };

  const ROUTE = [{ n: 2, terrain: "clear", path: "road" }, { terrain: "rough", sides: ["ridge"] }, { terrain: "clear", hex: "C1014" }];

  test("Acceptance 1: Crusaders by road, ridge, rough and clear", () => {
    const r = E.planMove(game(crusaders()), plan(["t"], ROUTE));
    is(r.steps.map((s) => s.cp), [1, 8, 2], "CP by step"); is(r.total, 11, "CP"); is(r.worst.dp, 0, "DP");
    is(r.fuel.need, 90, "fuel"); is(r.water.need, 10, "water"); is(r.bp, 15, "BP");
    is(r.groups.length, 1); is(r.groups[0].column, "21-30", "column"); is(r.groups[0].odds.none, 12, "no loss"); near(r.groups[0].odds.expected, 1.19, "expected loss");
    is(illegal(r), []);
  });
  test("Acceptance 2: the same in hot weather", () => {
    const g = game(crusaders()); g.weather = weather("hot");
    const r = E.planMove(g, plan(["t"], ROUTE));
    is(r.water.need, 20, "water"); is(r.groups[0].column, "31-40", "column"); is(r.groups[0].odds.none, 9, "no loss"); near(r.groups[0].odds.expected, 1.44, "expected loss");
  });
  test("6.14: CPA 8, three clear hexes in Retreat Before Assault leave 2 CP", () => {
    const r = E.planMove(game(unit("i", INF8)), plan(["i"], [{ n: 3 }], { half: "enemy" }));
    is(r.total, 6, "CP"); is(r.cpa - r.units[0].after, 2, "left"); is(illegal(r), []);
  });
  test("6.22: CPA 8, Cohesion -2, 5 then 5 CP gives 2 DP and Cohesion -4", () => {
    let g = game(unit("i", INF8, { coh: -2 }));
    g = E.spendCp(g, ["i"], 5, "own", "move"); is(g.units.i.coh, -2);
    g = E.spendCp(g, ["i"], 5, "own", "assault"); is(g.units.i.coh, -4, "Cohesion");
  });
  test("6.21: CPA 15 using 18 CP earns 3 DP", () => is(E.dpFor(15, 0, 18), 3));
  test("8.17: CPA 10 on foot stops at 15 CP in its own half", () => {
    has(E.planMove(game(unit("i", INF10)), plan(["i"], [{ n: 8 }])), "may spend 15 more CP; this move needs 16");
    is(illegal(E.planMove(game(unit("i", INF10)), plan(["i"], [{ n: 7 }]))), []);
  });
  test("8.17 ruling: CP spent in the enemy's half counts only if chosen", () => {
    const g = game(unit("i", INF10)); g.units.i.stage.enemy = 6;
    is(illegal(E.planMove(g, plan(["i"], [{ n: 5 }]))), []);
    g.rulings.cpCap = "all"; has(E.planMove(g, plan(["i"], [{ n: 5 }])), "may spend 9 more CP");
  });
  test("49.13: rate 4 for 12 CP costs 12 fuel", () => {
    const g = game(unit("t", TANKS, { groups: [{ w: "cw|Stuart M3", toe: 1 }] }));
    const r = E.planMove(g, plan(["t"], [{ n: 6 }])); is(r.total, 12); is(r.fuel.need, 12);
    g.rulings.fuelRound = "prorate"; near(E.planMove(g, plan(["t"], [{ n: 6 }])).fuel.need, 9.6, "prorated");
  });
  test("Break Off costs CP but no fuel", () => {
    const r = E.planMove(game(crusaders()), plan(["t"], [{ n: 2 }], { breakOff: "engaged" })); is(r.total, 8); is(r.fuel.need, 30);
  });
  test("21.34: 30 trucks, 35 BP, hot, roll 33 loses 3", () => {
    const c = E.columnFor(35, -2 + 1); is(E.REF.breakdown[c.col].label, "21-30"); is(E.lossFor(30, E.percentFor(c.col, 33)), 3);
  });
  test("21.34: 20 Crusaders on column 51-60, roll 61 loses 7", () => {
    const col = E.REF.breakdown.findIndex((c) => c.label === "51-60"); is(E.lossFor(20, E.percentFor(col, 61)), 7);
  });
  test("21.27, 21.35: no check at 3 BP; a single point ignores 10%", () => {
    is(E.columnFor(3, 2).col, 0); is(E.columnFor(3.5, 0).col, 1); is(E.lossFor(1, 10), 0); is(E.lossFor(1, 25), 1); is(E.lossFor(10, 10), 1);
  });
  test("21.26: no second check unless the column rises", () => {
    let g = game(crusaders());
    g = E.commitMove(g, plan(["t"], ROUTE), { "armor1|3|true": 11 });
    const r = E.planMove(g, plan(["t"], [{ terrain: "clear", path: "road", hex: "C1015" }]));
    is(r.groups[0].due, false, "due"); is(r.groups[0].already, true);
    is(E.planMove(g, plan(["t"], [{ n: 3, hex: "C1015" }])).groups[0].due, true, "due after a higher column");
  });
  test("21.36: losses are spread evenly", () => is(E.spreadLoss([{ size: 10 }, { size: 5 }, { size: 5 }], 5), [3, 1, 1]));
  test("21.11: vehicles in a headquarters do not break down", () => {
    const hq = find((u) => u.code === "cw:b"); is(E.planMove(game(unit("h", hq)), plan(["h"], [{ n: 5 }])).groups, []);
  });
  test("8.95: 4 light, 2 medium and 1 heavy truck points carry 6 infantry", () => {
    const u = unit("i", INF10, { groups: [{ w: null, toe: 6 }], trucks: { light: 4, medium: 2, heavy: 1 } });
    const m = E.motorizing(u); is([m.have, m.ok, m.cpa], [6, true, 20]);
    u.trucks.light = 3; is(E.motorizing(u).ok, false); is(E.profile(u).cpa, 10);
    u.trucks = { light: 12, medium: 0, heavy: 0 }; is(E.profile(u).cpa, 25);
  });
  test("A motorized battalion pays motorized costs; its trucks use fuel, water and break down", () => {
    const u = unit("i", INF10, { groups: [{ w: null, toe: 6 }], trucks: { light: 0, medium: 6, heavy: 0 } });
    const r = E.planMove(game(u), plan(["i"], [{ terrain: "rough" }, { n: 2, path: "road" }]));
    is(r.total, 5); is(r.fuel.need, 6); is(r.water.need, 7); is(r.groups[0].label, "Medium and heavy trucks"); is(r.groups[0].size, 6);
  });
  test("6.15: a formation has the CPA of its slowest unit", () => {
    const hq = unit("h", find((u) => u.code === "cw:a")), i = unit("i", INF10, { parent: "h" }), t = crusaders({ parent: "h" });
    const r = E.planMove(game(hq, i, t), plan(["h"], [{ terrain: "rough" }]));
    is(r.cpa, 10); is(r.total, 4, "dearer column"); is(r.units.length, 3); is(r.fuel.need, 30);
    has(r, "Without it the CPA would be 25");
  });
  test("4.46: Matildas move at 15 although the tank code prints 25", () => is(E.profile(unit("t", TANKS, { groups: [{ w: "cw|Matilda Mk.II", toe: 5 }] })).cpa, 15));

  test("Terrain: tracks halve costs, but never the drop down an escarpment", () => {
    const one = (s) => { const r = E.planMove(game(crusaders()), plan(["t"], [s])); return [r.moveCp, r.bp, illegal(r).length]; };
    is(one({ terrain: "rough", path: "track" }), [2, 4, 0]);
    is(one({ terrain: "rough", path: "track", sides: ["wadi"] }), [4, 8, 0]);
    is(one({ terrain: "clear", path: "track", sides: ["down_escarpment"] }), [9, 8, 0]);
    is(one({ terrain: "clear", sides: ["down_escarpment"] })[2], 1);
    is(one({ terrain: "clear", path: "track", sides: ["up_escarpment"] })[2], 1);
    is(one({ terrain: "clear", path: "road", sides: ["major_river"] }), [0.5, 0.5, 0]);
  });
  test("54.2: a light truck by track over a wadi into rough gains 10 BP", () => {
    const u = unit("i", INF10, { groups: [{ w: null, toe: 2 }], trucks: { light: 4, medium: 0, heavy: 0 } });
    is(E.planMove(game(u), plan(["i"], [{ terrain: "rough", path: "track", sides: ["wadi"] }])).bpLight, 10);
  });
  test("Terrain: infantry climb escarpments, light trucks stay out of desert, tanks out of salt marsh", () => {
    is(E.planMove(game(unit("i", INF10)), plan(["i"], [{ sides: ["up_escarpment"] }])).total, 8);
    const u = unit("i", INF10, { groups: [{ w: null, toe: 2 }], trucks: { light: 4, medium: 0, heavy: 0 } });
    has(E.planMove(game(u), plan(["i"], [{ terrain: "desert", path: "track" }])), "never enter desert");
    has(E.planMove(game(crusaders()), plan(["t"], [{ terrain: "salt_marsh" }])), "salt marsh");
    is(illegal(E.planMove(game(crusaders()), plan(["t"], [{ terrain: "salt_marsh", path: "track" }]))), []);
    has(E.planMove(game(crusaders()), plan(["t"], [{}], { startTerrain: "salt_marsh" })), "salt marsh");
  });
  test("Weather acts only on its own maps", () => {
    const g = game(crusaders()); g.weather = weather("rainstorm", ["D"]);
    is(E.planMove(g, plan(["t"], [{ path: "road" }])).total, 0.5);
    g.weather = weather("rainstorm", ["C"]);
    const r = E.planMove(g, plan(["t"], [{ path: "road" }])); is([r.total, r.bp], [1, 2]);
    has(E.planMove(g, plan(["t"], [{ sides: ["wadi"] }])), "wadi can be crossed only by road");
    g.weather = weather("sandstorm", ["C"]);
    const s = E.planMove(g, plan(["t"], [{ n: 4 }])); is(s.total, 16); is(s.storm, true); is(s.groups[0].shift, 2);
  });
  test("Enemy minefields: a motorized unit without Engineers pays its CPA", () => {
    is(E.planMove(game(crusaders()), plan(["t"], [{ mine: "enemy" }])).total, 27);
    is(E.planMove(game(unit("i", INF10)), plan(["i"], [{ mine: "enemy" }])).total, 6);
  });
  test("8.14: a move ends on entering an enemy Zone of Control", () => {
    has(E.planMove(game(crusaders()), plan(["t"], [{ zoc: true }, {}])), "ends the move");
    is(illegal(E.planMove(game(crusaders()), plan(["t"], [{ zoc: true, friend: true }, {}]))), []);
  });
  test("8.19: the Commonwealth stops at Marble Arch", () => {
    has(E.planMove(game(crusaders()), plan(["t"], [{ hex: "A2105" }])), "Marble Arch");
    is(illegal(E.planMove(game(crusaders()), plan(["t"], [{ hex: "A2109" }]))), []);
  });
  test("Fuel: a shortfall is illegal and shows the reach", () => {
    const g = game(crusaders()); g.stocks.C1010.fuel = 65;
    const r = E.planMove(g, plan(["t"], ROUTE)); is(r.fuel.short, 25); is(r.fuel.reach, 10); has(r, "at most 10 CP");
  });
  test("Fuel in one unit's tanks does not feed another", () => {
    const g = game(crusaders({ fuel: 100 }), crusaders({ id: "s", fuel: 0 })); g.stocks.C1010.fuel = 0;
    is(E.planMove(g, plan(["t", "s"], [{ n: 2 }])).fuel.short, 30);
  });
  test("Tank capacity covers the whole CPA (49.14)", () => is(E.tankCapacity(crusaders(), E.defaultRulings()), 150));

  test("Commit writes units, stock, cohesion and markers; undo restores everything", () => {
    const g = game(crusaders()), before = JSON.stringify(g);
    const p = plan(["t"], [{ n: 13, hex: "C1023" }]), r = E.planMove(g, p); is(r.worst.dp, 1);
    const n = E.commitMove(g, p, { [r.groups[0].key]: 66 });
    is(JSON.stringify(g), before, "original game");
    is(n.units.t.hex, "C1023"); is(n.units.t.coh, -1); is(n.stocks.C1010, { ammo: 0, fuel: 5000 - 180, stores: 0, water: 4990 });
    is(n.units.t.groups[0].toe, 10 - n.markers[0].n); is(n.log.length, 1);
    is(JSON.stringify(E.undo(n)), before, "after undo");
  });
  test("A breakdown roll is required", () => {
    let msg = ""; try { E.commitMove(game(crusaders()), plan(["t"], ROUTE), {}); } catch (e) { msg = e.message; }
    if (!msg.includes("breakdown roll")) throw new Error("no error");
  });
  test("6.24: rest is tested before the ledger clears, and never passes 0", () => {
    let g = game(unit("a", INF10, { coh: -7 }), unit("b", INF10, { coh: -3 }), unit("c", INF10, { coh: -7 }));
    g = E.spendCp(g, ["c"], 1, "enemy", "react"); g = E.endStage(g);
    is([g.units.a.coh, g.units.b.coh, g.units.c.coh], [-2, 0, -7]); is([g.gt, g.ops, g.units.c.stage.enemy], [40, 2, 0]);
    g = E.endStage(E.endStage(g)); is([g.gt, g.ops], [41, 1]);
  });
  test("Water is charged once a stage", () => {
    let g = game(crusaders()); g = E.commitMove(g, plan(["t"], [{ path: "road", hex: "C1011" }]), {});
    is(E.planMove(g, plan(["t"], [{ path: "road" }])).water.need, 0);
  });
  test("Every unit in the reference data can be created and planned", () => {
    for (const key of Object.keys(E.REF.units)) {
      const u = unit("x", key), r = E.planMove(game(u), plan(["x"], [{ n: 2 }]));
      if (!Number.isFinite(r.total) || !Number.isFinite(r.fuel.need)) throw new Error(key);
      if (r.cpa == null && !r.issues.some((i) => i.level === "unknown")) throw new Error(`${key}: missing CPA not reported`);
    }
  });

  /* ---- found in review ---- */
  const moveWith = (g, p, roll) => { const r = E.planMove(g, p); return E.commitMove(g, p, Object.fromEntries(r.groups.map((x) => [x.key, roll]))); };
  const riders = (id, toe, trucks, o = {}) => unit(id, INF10, { groups: [{ w: null, toe }], trucks: { light: 0, medium: 0, heavy: 0, ...trucks }, ...o });
  test("6.13: independent units in a stack each answer to their own CPA and terrain costs", () => {
    const g = game(crusaders(), unit("i", INF10)), by = (steps) => E.planMove(g, plan(["t", "i"], steps));
    let r = by([{ n: 7 }]); is(r.units.map((u) => u.dp), [0, 4]); is(r.cpa, 10, "headline CPA");
    r = by([{ n: 3, terrain: "rough" }]); is(r.parts.map((x) => x.total), [12, 9]); is(r.units.map((u) => u.dp), [0, 0]); is(r.fuel.need, 90);
    const n = moveWith(g, plan(["t", "i"], [{ n: 3, terrain: "rough", hex: "C1013" }]), 11);
    is([n.units.t.stage.own, n.units.i.stage.own], [12, 9]);
    const s = E.spendCp(game(crusaders(), unit("i", INF10)), ["t", "i"], 12, "own", "x"); is([s.units.t.coh, s.units.i.coh], [0, -2]);
  });
  test("8.44: light trucks may cross salt marsh, medium trucks may not", () => {
    const go = (t) => illegal(E.planMove(game(riders("i", 2, t)), plan(["i"], [{ terrain: "salt_marsh" }]))).length;
    is(go({ light: 4 }), 0); is(go({ medium: 2 }), 1);
  });
  test("52.52: infantry without water may move within its CPA", () => {
    const g = game(unit("i", INF10), crusaders()); g.stocks.C1010.water = 0;
    is(E.planMove(g, plan(["i"], [{ n: 2 }])).legal, true); has(E.planMove(g, plan(["i"], [{ n: 6 }])), "may not go over its CPA");
    has(E.planMove(g, plan(["t"], [{ n: 2 }])), "Vehicles without water may not move");
  });
  test("6.11: CPA 0 counts as 10 for anything but movement", () => {
    const gun = find((u) => u.code === "it:pp"); is(E.spendCp(game(unit("a", gun)), ["a"], 3, "enemy", "x").units.a.coh, 0);
    is(E.spendCp(game(unit("a", gun)), ["a"], 12, "enemy", "x").units.a.coh, -2);
  });
  test("8.96: a headquarters' trucks can carry its battalions", () => {
    const hq = (carry, medium) => unit("h", find((u) => u.code === "cw:a"), { carry, trucks: { light: 0, medium, heavy: 0 } });
    const go = (h) => E.planMove(game(h, riders("i", 6, {}, { parent: "h" }), riders("j", 6, {}, { parent: "h" })), plan(["h"], [{ n: 7 }]));
    let r = go(hq(true, 12)); is(r.cpa, 20); is(r.worst.dp, 0); is(r.units[1].rides, true);
    r = go(hq(false, 12)); is(r.cpa, 10); has(r, "its battalions walk"); r = go(hq(true, 11)); is(r.cpa, 10); has(r, "can carry 11 of the 12");
  });
  test("21.43: cargo stays with trucks that break down", () => {
    let g = game(riders("i", 1, { medium: 1 }, { cargo: { ammo: 0, fuel: 120, stores: 0, water: 0 } }));
    let n = moveWith(g, plan(["i"], [{ n: 3, terrain: "rough", hex: "C1013" }]), 66);
    is(n.units.i.trucks.medium, 0); is(n.units.i.cargo.fuel, 0); is(n.markers[0].cargo, { fuel: 120 }); is(JSON.stringify(E.undo(n)), JSON.stringify(g));
    g = game(riders("i", 5, { light: 10 }, { cargo: { ammo: 0, fuel: 500, stores: 0, water: 0 } }));
    n = moveWith(g, plan(["i"], [{ n: 12, hex: "C1022" }]), 66); const left = n.units.i.trucks.light;
    is(n.units.i.cargo.fuel, left * 50); is(n.markers[0].cargo.fuel, 500 - left * 50);
  });
  test("21.41: half of the breakdowns stay at the start next to a large enemy", () => {
    const p = plan(["t"], [{ n: 5, hex: "C1015" }], { breakOff: "contact", nearEnemy: true }), n = moveWith(game(crusaders()), p, 66);
    const at = (h) => n.markers.filter((m) => m.hex === h).reduce((t, m) => t + m.n, 0), lost = at("C1010") + at("C1015"); is(lost, 10 - n.units.t.groups[0].toe); is(at("C1010"), Math.ceil(lost / 2));
  });
  test("52.41: camel battalions draw 1 water each", () => {
    for (const c of ["it:zz", "it:yy"]) is(E.planMove(game(unit("a", find((u) => u.code === c))), plan(["a"], [{}])).water.need, 1, c);
  });
  test("21.45: CP spent riding count as no more than the CPA on foot", () => {
    const g = game(riders("i", 6, { medium: 5 })); Object.assign(g.units.i.stage, { own: 18, rode: 18 });
    is(illegal(E.planMove(g, plan(["i"], [{ n: 2 }]))), []); is(E.planMove(g, plan(["i"], [{ n: 3 }])).legal, false);
    g.units.i.stage.rode = 0; is(E.planMove(g, plan(["i"], [{}])).legal, false, "walked CP");
    const n = E.commitMove(game(riders("i", 6, { medium: 6 })), plan(["i"], [{ path: "road", hex: "C1011" }]), {}); is(n.units.i.stage.rode, 0.5);
  });
  test("52.6: no Pasta Point at Cohesion -10 stops an Italian battalion", () => {
    const u = unit("i", find((x) => x.nat === "Italian" && x.code && E.REF.codes[x.code].cls === "infantry"), { coh: -12 }); u.flags.noPasta = true;
    has(E.planMove(game(u), plan(["i"], [{}])), "52.6"); has(E.planMove(game(u), plan(["i"], [{}], { half: "enemy" })), "52.6"); u.coh = -9; is(E.planMove(game(u), plan(["i"], [{}])).legal, true);
  });
  test("29.41: no sandstorm over delta", () => {
    const g = game(crusaders()); g.weather = weather("sandstorm", ["C"]); const r = E.planMove(g, plan(["t"], [{ n: 4, terrain: "delta" }])); is(r.storm, false); is(r.groups[0].shift, 1);
  });
  test("8.63: an Engaged unit outside a Zone of Control may enter one", () => {
    is(E.planMove(game(crusaders()), plan(["t"], [{ zoc: true }], { breakOff: "engagedFree" })).legal, true); has(E.planMove(game(crusaders()), plan(["t"], [{ zoc: true }], { breakOff: "engaged" })), "from one enemy Zone");
  });
  test("49.16: dump fuel goes to the unit with empty tanks, whatever the order", () => {
    const g = game(crusaders({ fuel: 150 }), crusaders({ id: "s", fuel: 0 })); g.stocks.C1010.fuel = 30;
    for (const ids of [["t", "s"], ["s", "t"]]) { const r = E.planMove(g, plan(ids, [{ n: 2 }])); is([r.fuel.short, r.fuel.reach], [0, 5]); }
  });
  test("52.42: water already paid towards a shortage is not charged again", () => {
    let g = game(crusaders()); g.stocks.C1010.water = 6; g = E.commitMove(g, plan(["t"], [{ path: "road", hex: "C1010" }]), {});
    is(g.stocks.C1010.water, 0); g.stocks.C1010.water = 10; is(E.planMove(g, plan(["t"], [{ path: "road" }])).water.need, 4);
  });
  test("Contact is remembered after a move, and a reaction is not a first move", () => {
    let g = E.commitMove(game(crusaders()), plan(["t"], [{ zoc: true, path: "road", hex: "C1011" }]), {}); has(E.planMove(g, plan(["t"], [{}])), "choose Contact");
    has(E.planMove(E.endStage(g), plan(["t"], [{}])), "choose Contact");
    g = E.commitMove(game(crusaders()), plan(["t"], [{ path: "road", hex: "C1011" }], { half: "enemy" }), {}); is(g.units.t.stage.moved, false);
  });
  test("19.43: a unit moved away from its headquarters is detached", () => {
    const g = game(unit("h", find((u) => u.code === "cw:a")), unit("i", INF10, { parent: "h" })), n = E.commitMove(g, plan(["i"], [{ hex: "C1011" }]), {});
    is(n.units.i.parent, null); is(n.log[0].lines.some((l) => l.includes("now detached")), true);
  });
  test("Data: 5th Light, uncoded tank battalions, Central India Horse", () => {
    const key = (n) => find((u) => u.name === n), mg = key("8th Machinegewehr Bn");
    is(E.parentRef(mg, 26, 3).endsWith("5th Light Panzer Div HQ"), true); is(E.parentRef(mg, 58, 2).endsWith("21st Panzer Div HQ"), true);
    const u = unit("x", key("XIII(M) Tank Bn")); is([u.cls, u.mob, E.profile(u).cpa], ["tank", "motorized", 20]); is(E.planMove(game(u), plan(["x"], [{}])).water.need, 7);
    const c = unit("c", find((x) => x.name === "Central India Horse")); is([c.cls, c.mob, E.profile(c).cpa, c.max], ["infantry", "foot", 10, 6]);
  });

  /* ---- found in the second review ---- */
  const HQ = find((u) => u.code === "cw:a"), hq = (id, medium, o = {}) => unit(id, HQ, { carry: true, trucks: { light: 0, medium, heavy: 0 }, ...o });
  test("8.96: trucks are pooled up and down the formation", () => {
    const go = (...us) => { const r = E.planMove(game(...us), plan(["h"], [{ n: 7 }])); return [r.cpa, r.worst.dp, r.issues.filter((i) => /nobody rides|battalions walk/.test(i.text)).length]; };
    is(go(hq("h", 6), hq("b", 6, { parent: "h" }), riders("i", 6, {}, { parent: "h" }), riders("j", 6, {}, { parent: "b" })), [20, 0, 0], "two headquarters");
    is(go(hq("h", 3), riders("i", 6, { medium: 3 }, { parent: "h" })), [20, 0, 0], "battalion's own trucks");
    is(go(hq("h", 12), hq("b", 1, { parent: "h", carry: false }), riders("j", 6, {}, { parent: "b" })), [20, 0, 0], "false note");
    is(go(hq("h", 2), riders("i", 6, { medium: 3 }, { parent: "h" })), [10, 4, 1], "too few");
  });
  test("A battalion carried by its headquarters keeps the truck CPA in combat", () => {
    let g = game(hq("h", 6), riders("i", 6, {}, { parent: "h" })); g = moveWith(g, plan(["h"], [{ n: 7, hex: "C1017" }]), 11); g = E.spendCp(g, ["i"], 3, "enemy", "x");
    is([g.units.i.coh, g.units.i.stage.rode, g.units.i.stage.rodeEnemy], [0, 14, 3]);
  });
  test("8.17: riding CP never exceed the CP recorded", () => {
    const g = game(riders("i", 6, { medium: 5 })); Object.assign(g.units.i.stage, { own: 4, rode: 18 }); is(E.planMove(g, plan(["i"], [{ n: 9 }])).legal, false); is(E.planMove(g, plan(["i"], [{ n: 5 }])).legal, true);
  });
  test("21.43: cargo is split without rounding a point away", () => {
    const g = game(riders("i", 1, { light: 10 }, { cargo: { ammo: 0, fuel: 280, stores: 0, water: 0 } })), n = moveWith(g, plan(["i"], [{ n: 12, hex: "C1022" }]), 66);
    is([n.units.i.trucks.light, n.units.i.cargo.fuel, n.markers[0].cargo.fuel], [5, 250, 30]);
  });
  test("A unit marked as going without water draws none", () => {
    const u = riders("i", 6, { medium: 6 }); u.flags.noWater = true; const g = game(u); g.rulings.hqWater = "one"; const p = plan(["i"], [{ path: "road", hex: "C1011" }]);
    is(E.planMove(g, p).water.need, 0); is(E.planMove(g, p).legal, false); is(moveWith(g, p, 11).stocks.C1010.water, 5000);
  });

  const bad = results.filter((r) => !r[0]);
  document.getElementById("sum").textContent = `${results.length - bad.length} of ${results.length} tests passed`;
  document.title = bad.length ? "FAILED" : "PASSED";
  for (const [ok, name] of results) { const li = document.createElement("li"); li.textContent = `${ok ? "pass" : "FAIL"}  ${name}`; if (!ok) li.className = "bad"; document.getElementById("out").append(li); }
})();
