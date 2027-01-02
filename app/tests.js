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
    const g = game(crusaders({ hex: "A2110" })); g.stocks.A2110 = g.stocks.C1010; is(illegal(E.planMove(g, plan(["t"], [{ hex: "A2109" }]))), []);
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
    is(E.planMove(game(crusaders({ cargo: { ...E.noStock(), ammo: 50 } })), plan(["t"], [{ zoc: true }], { breakOff: "engagedFree" })).legal, true); has(E.planMove(game(crusaders()), plan(["t"], [{ zoc: true }], { breakOff: "engaged" })), "from one enemy Zone");
  });
  test("8.24, 8.63: an Engaged unit may not move on without paying to break off", () => {
    const g = game(crusaders()); g.units.t.stage.contact = "engaged"; has(E.planMove(g, plan(["t"], [{}])), "pays 4 CP"); is(E.planMove(g, plan(["t"], [{}], { breakOff: "engagedFree" })).legal, true); is(E.planMove(g, plan(["t"], [{}], { half: "enemy" })).issues.some((i) => /pays 4 CP/.test(i.text)), false);
  });
  test("50.12: without ammunition no unit enters an enemy Zone of Control", () => {
    const dry = game(crusaders()), wet = game(crusaders({ cargo: { ...E.noStock(), ammo: 50 } })); is(E.planMove(dry, plan(["t"], [{ zoc: true }])).issues.some((i) => i.level === "illegal" && /50\.12/.test(i.cite)), true); is(E.planMove(wet, plan(["t"], [{ zoc: true }])).legal, true);
  });
  test("8.15, 10.24: from one Zone of Control into a hex that combat has just emptied", () => {
    const g = game(crusaders({ cargo: { ...E.noStock(), ammo: 50 } })); has(E.planMove(g, plan(["t"], [{ zoc: true }], { breakOff: "contact" })), "from one enemy Zone"); is(E.planMove(g, plan(["t"], [{ zoc: true, cleared: true }], { breakOff: "contact" })).legal, true);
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

  /* ---- weekly supply ---- */
  const stocked = (o, ...us) => { const g = game(...us); g.stocks.C1010 = { ammo: 0, fuel: 0, stores: 0, water: 0, ...o }; g.weather = weather("normal"); return g; };
  const rows = (r) => r.hexes[0].rows, stop = (r) => r.issues.filter((i) => i.level === "stop").map((i) => i.text);
  const convoy = (trucks, o = {}) => ({ ...E.makeConvoy("k", "Convoy", trucks, "C1010", "cw"), fuel: 999, ...o });
  const foot = (id, toe, o) => riders(id, toe, {}, o), ital = (id, o) => { const k = find((u) => u.nat === "Italian" && !u.hq && u.code && E.REF.codes[u.code].cls === "infantry" && !E.REF.codes[u.code].company); return Object.assign(E.makeUnit(k, id), { hex: "C1010", groups: [{ w: null, toe: 6 }] }, o); };

  test("51.11, 51.13: 4 stores a TOE point, 1 a headquarters", () => {
    const r = E.storesWeek(stocked({ stores: 100 }, foot("i", 6), crusaders(), hq("h", 5)));
    is([r.hexes[0].total, r.hexes[0].used, r.hexes[0].left], [24 + 40 + 1, 65, 35]); is(r.legal, true);
  });
  test("51.13: a headquarters eats 1, and its weapons only by house rule", () => {
    const g = stocked({ stores: 100 }, hq("h", 0, { groups: [{ w: "cw|Crusader Mk.I", toe: 2 }] })); is(E.storesWeek(g).hexes[0].total, 1);
    g.rulings.hqStores = "plus"; is(E.storesWeek(g).hexes[0].total, 9);
  });
  test("51.22: hunger costs infantry 2% on the second turn and 4% on the fourth, half rounds up", () => {
    let g = stocked({}, foot("i", 25), crusaders());
    const week = () => { g = E.enact(g, E.storesWeek(g)); g.gt++; return [g.units.i.short, g.units.i.coh, g.units.i.groups[0].toe]; };
    is(week(), [1, -1, 25]); is(week(), [2, -2, 24]); is(week(), [3, -3, 24]); is(week(), [4, -4, 23]); is(g.units.t.groups[0].toe, 10, "tanks");
    g.stocks.C1010.stores = 1000; is(week()[0], 0, "fed");
  });
  test("51.22 ruling: the whole hex together", () => {
    const g = stocked({}, ...["a", "b", "c", "d", "e"].map((i) => foot(i, 6, { short: 1 }))); const lost = () => rows(E.storesWeek(g)).reduce((t, r) => t + r.loss, 0);
    is(lost(), 1, "together"); g.rulings.attrition = "unit"; is(lost(), 0, "each");
  });
  test("51.23: half-rations only when stores do not go round", () => {
    const g = stocked({ stores: 24 }, foot("i", 6), foot("j", 6)), r = E.storesWeek(g); is(rows(r).map((x) => x.got), ["half", "half"]);
    const n = E.enact(g, r); is([n.units.i.flags.halfRations, n.units.i.short, n.stocks.C1010.stores], [true, 0, 0]);
    g.stocks.C1010.stores = 48; is(rows(E.storesWeek(g)).map((x) => x.got), ["full", "full"]); has(E.storesWeek(g, { stores: { i: "half" } }), "half-rations are only");
  });
  test("Choosing who goes short", () => {
    const g = stocked({ stores: 24 }, foot("i", 6), foot("j", 6)), r = E.storesWeek(g, { stores: { i: "none" } }); is(rows(r).map((x) => x.got), ["none", "full"]); is(r.hexes[0].used, 24);
  });
  test("52.3: an oasis feeds everyone free", () => {
    const g = stocked({}, foot("i", 6)); g.places.C1010 = { kind: "oasis" }; const n = E.enact(g, E.storesWeek(g)); is([n.units.i.short, n.stocks.C1010.stores], [0, 0]); is(E.have(g, "C1010", "water"), Infinity);
  });
  test("51.17: guards draw from another dump, 2 each", () => {
    const g = stocked({ stores: 50 }, foot("i", 6)); g.places.C2020 = { guards: 3, feed: "C1010" }; is(E.enact(g, E.storesWeek(g)).stocks.C1010.stores, 50 - 24 - 6);
  });
  test("52.6: each Italian battalion needs 1 water with its stores", () => {
    const g = stocked({ stores: 100, water: 1 }, ital("a"), ital("b", { coh: -12 })); g.side = "ax"; const n = E.enact(g, E.storesWeek(g));
    is([n.units.a.flags.noPasta, n.units.b.flags.noPasta, n.stocks.C1010.water], [false, true, 0]); is(E.planMove(n, plan(["b"], [{ n: 1 }])).legal, false);
  });
  test("49.3: weekly loss is 9% for the Commonwealth to GT 46, then 6%, rounded down", () => {
    const at = (gt, side) => { const g = stocked({ fuel: 1010, water: 99 }); g.gt = gt; g.side = side; const n = E.enact(g, E.storesWeek(g)); return [n.stocks.C1010.fuel, n.stocks.C1010.water]; };
    is(at(46, "cw"), [920, 91]); is(at(47, "cw"), [950, 94]); is(at(10, "ax"), [950, 94]);
  });
  test("49.3, 29.1: fuel in Tripoli evaporates weekly, not in hot weather", () => {
    let g = { ...game(), side: "ax", gt: 50 }; g = E.enact(g, E.setPorts(g, "61")); g.sea.box = { Tripoli: { ammo: 0, fuel: 5000, stores: 0, water: 0 } }; const left = (n) => n.sea.box.Tripoli.fuel; is(left(E.enact(g, E.setWeather(g, { kind: "hot", maps: [] }))), 5000); is(left(E.enact(g, E.storesWeek(g))), 4700); is(E.dueNow({ ...g, ops: 1, supply: {}, stocks: {} }).includes("stores"), true); g.rulings.evapBox = "none"; is(left(E.enact(g, E.storesWeek(g))), 5000); is(E.dueNow({ ...g, ops: 1, supply: {}, stocks: {} }).includes("stores"), false);
    g.rulings.evapBox = "yes"; const t = E.makeConvoy("u9", "T", { medium: 10 }, "", "ax"); t.camp = "Tripoli"; t.cargo.fuel = 1000; g.units.u9 = t; const load = (n) => n.units.u9.cargo.fuel; is(load(E.enact(g, E.setWeather(g, { kind: "hot", maps: [] }))), 1000); is(load(E.enact(g, E.storesWeek(g))), 940); delete g.sea; is(load(E.enact(g, E.setWeather(g, { kind: "hot", maps: [] }))), 1000);
  });
  test("49.3: trucks and tanks lose fuel too, tanks unless the house rule spares them", () => {
    const g = stocked({}, foot("i", 6, { trucks: { light: 0, medium: 1, heavy: 0 }, cargo: { ammo: 5, fuel: 100, stores: 24, water: 0 }, fuel: 50 })); const go = () => { const n = E.enact(g, E.storesWeek(g)); return [n.units.i.cargo.fuel, n.units.i.fuel, n.units.i.cargo.ammo, n.units.i.cargo.stores]; };
    is(go(), [91, 46, 5, 0]); g.rulings.evapTanks = "no"; is(go(), [91, 50, 5, 0]);
  });
  test("29.34: hot weather takes 5% once", () => {
    let g = stocked({ fuel: 1000, water: 1000 }); g = E.enact(g, E.setWeather(g, weather("hot"))); is([g.stocks.C1010.fuel, g.stocks.C1010.water], [950, 950]); g = E.enact(g, E.setWeather(g, weather("hot"))); is(g.stocks.C1010.fuel, 950, "again");
  });
  test("52.41, 52.43: infantry draw 1 a unit, 2 in heat", () => {
    const g = stocked({ water: 10 }, foot("i", 6), foot("j", 3), crusaders()); is(E.waterStage(g).hexes[0].used, 2); g.weather = weather("hot"); is(E.waterStage(g).hexes[0].used, 4); is(E.waterStage(g, { vehicles: true }).hexes[0].used, 4, "tanks need 20 of 6");
    const n = E.enact(g, E.waterStage(g)); is([n.stocks.C1010.water, n.units.i.stage.men], [6, true]);
  });
  test("52.53: the second dry stage in a row costs 1 TOE", () => {
    let g = stocked({}, foot("i", 6)); const go = () => { g = E.enact(g, E.waterStage(g)); return [g.units.i.dry, g.units.i.groups[0].toe]; };
    is(go(), [1, 6]); is(go(), [1, 6], "issued twice in a stage"); g = E.endStage(g); is(go(), [2, 5]); g = E.endStage(g); g.stocks.C1010.water = 5; is(go(), [0, 5]);
  });
  test("49.14, 52.53: fuel goes with the TOE lost to thirst", () => {
    const k = find((u) => u.side === "ax" && /Santamaria/.test(u.name)); let g = stocked({}, unit("i", k, { dry: 1 })); g.side = "ax"; g.units.i.groups[0].toe = 1; g.units.i.fuel = E.tankCapacity(g.units.i, g.rulings); if (!g.units.i.fuel) throw new Error("no tanks"); g = E.enact(g, E.waterStage(g)); is([E.toeOf(g.units.i), g.units.i.fuel], [0, 0]);
  });
  test("20.41, 53.11: off the map, only those in the same box can hand anything over", () => {
    const g = game(); for (const [id, camp] of [["a", "Tripoli"], ["b", "Tunis"], ["c", "Tripoli"]]) { g.units[id] = E.makeConvoy(id, id, { medium: 4 }, "", "ax"); g.units[id].camp = camp; } g.side = "ax"; const go = (to) => E.reassign(g, { from: "a", to, trucks: { medium: 2 }, cargo: {} });
    is([go("b").blocked, go("c").blocked], [true, false]); is([E.samePlace(g, g.units.a, g.units.b), E.samePlace(g, g.units.a, g.units.c)], [false, true]);
  });
  test("8.88: trucks that loaded in a box stay for the stage", () => {
    let g = game(); g.side = "ax"; g.gt = 40; g.units.a = E.makeConvoy("a", "a", { medium: 4 }, "", "ax"); g.units.a.camp = "Tripoli"; g.units.a.fuel = 500; g.sea = E.sea(g); g.sea.box.Tripoli.fuel = 5000; const go = (n) => E.travel(n, { id: "a", to: "the map" }); is(go(g).legal, true);
    g = E.enact(g, E.boxTrucks(g, { box: "Tripoli", id: "a", dir: "load", amounts: { fuel: 50 } })); is([go(g).blocked, go(g).legal], [false, false]); is(go(E.endStage(g)).legal, true);
  });
  test("19.6, 20.1: arriving, attaching, detaching, exchanging and disbanding", () => {
    const H = (n) => find((u) => u.name === n), a3 = H("3rd Armored Bde HQ"), a32 = H("32nd Army Tank Bde HQ"), kid = Object.keys(E.REF.units).find((k) => E.parentRef(k, 50, 1) === a3 && !E.REF.units[k].hq); let g = game(); g.gt = 50; const by = (n, ref) => Object.values(n.units).find((u) => u.ref === ref);
    g = E.enact(g, E.arrive(g, { keys: [a3], at: "C1010" })); is(E.arrive(g, { keys: [a3], at: "C1010" }).blocked, true); g = E.enact(g, E.arrive(g, { keys: [kid], at: "C1010" })); const h = by(g, a3).id, k = by(g, kid).id; is(g.units[k].parent, h); is(E.arrive(g, { keys: [a32], at: "Tripoli" }).blocked, true);
    g.units[h].trucks.medium = 7; g.units[h].cargo.stores = 9; g = E.enact(g, E.detach(g, { id: k })); is([g.units[k].parent, g.units[k].hex, g.units[k].stage.own, g.units[h].stage.own], [null, "C1010", 1, 1]); g.units[k].hex = "C1011"; is(E.attach(g, { id: k, hq: h }).blocked, true); g.units[k].hex = "C1010"; is(E.attach(g, { id: h, hq: k }).blocked, true);
    g = E.enact(g, E.attach(g, { id: k, hq: h, pay: false })); is(E.disband(g, h).blocked, true); g = E.enact(g, E.exchangeHq(g, { from: h, to: a32 })); const y = by(g, a32); is([g.units[h], g.units[k].parent, y.trucks.medium, y.cargo.stores, y.hex, y.stage.own], [undefined, y.id, 7, 9, "C1010", 1]);
    g.units[y.id].trucks.medium = 0; g.units[y.id].cargo.stores = 0; g = E.enact(g, E.disband(g, y.id)); is([g.units[y.id], g.units[k].parent, g.units[k].hex], [undefined, null, "C1010"]); is(E.missed(g).includes(a32), false);
  });
  test("4.43: the new headquarters keeps the tank point, the choices made and the ties of the old one", () => {
    const at = (n, side) => find((u) => u.name === n && u.side === side), old = at("5th Light Panzer Div HQ", "ax"), neu = at("21st Panzer Div HQ", "ax"); let g = game(); g.side = "ax"; g.gt = 56; g = E.enact(g, E.arrive(g, { keys: [old], at: "C1010" })); const h = Object.keys(g.units)[0]; is(E.toeOf(g.units[h]), 1); g.units[h].fuel = E.tankCapacity(g.units[h], g.rulings); const fuel = g.units[h].fuel;
    is(E.exchangeHq(g, { from: h, to: neu }).legal, false); g.gt = 58; g.ops = 2; g.gone = { ...(g.gone || { skip: [], trucks: [] }), picks: { k: [h, "z"] } }; const n = E.enact(g, E.exchangeHq(g, { from: h, to: neu })), y = Object.values(n.units)[0]; is([y.ref, E.toeOf(y), y.fuel, n.gone.picks.k], [neu, 1, fuel, [y.id, "z"]]);
    const kid = Object.keys(E.REF.units).find((k) => E.parentRef(k, 57, 3) === old && !E.REF.units[k].hq); const m = E.enact(n, E.arrive(n, { keys: [kid], at: "C1010" })), u = Object.values(m.units).find((x) => x.ref === kid); is(u.parent, y.id); const d = E.enact(m, E.detach(m, { id: u.id, pay: false })); if (E.parentRef(kid, 58, 2) === old) is(E.attach(d, { id: u.id, hq: y.id }).cp, 1);
    const far = E.enact(g, E.arrive(g, { keys: [neu], at: "C1011" })), b = Object.values(far.units).find((x) => x.ref === neu); is(E.exchangeHq(far, { from: h, to: b.id }).legal, true); far.units[b.id].coh = -4; is(E.exchangeHq(far, { from: h, to: b.id }).blocked, true); far.units[b.id].stage.own = 9; is(E.exchangeHq(far, { from: h, to: b.id }).blocked, true); far.units[b.id].hex = "C1010"; is(E.exchangeHq(far, { from: h, to: b.id }).legal, true); const q = E.enact(far, E.exchangeHq(far, { from: h, to: b.id })); is([q.units[b.id].stage.own, E.toeOf(q.units[b.id]), q.units[b.id].coh], [9, 1, -4]);
    far.units[b.id].flags.working = true; is(E.exchangeHq(far, { from: h, to: b.id }).legal, false); far.units[b.id].flags.working = false; far.gt = 50; is(E.exchangeHq(far, { from: h, to: b.id }).legal, false); far.gt = 58; far.units[h].parent = b.id; is(E.exchangeHq(far, { from: h, to: b.id }).blocked, true);
    const k2 = { ...g, units: { ...g.units, c: { ...unit("c", find((x) => x.side === "ax" && x.cls === "infantry")), parent: h } } }; is(E.enact(k2, E.disband(k2, h)).gone.picks.k, ["c", "z"]);
  });
  test("4.43, 20.15: trucks that arrive bring their own fuel only, and at the right place", () => {
    const row = E.REF.schedule.find((s) => s.what === "arrive" && s.side === "ax" && s.trucks && s.gt === 18); let g = game(); g.side = "ax"; g.gt = row.gt; g.ops = row.ops; g.units.a = E.makeConvoy("a", "a", { medium: 10 }, "C1010", "ax"); const x = E.truckRows(g)[0], go = (n) => E.giveTrucks(n, { key: E.rowKey(x), id: "a" }); is(go(g).legal, false); g.units.a.hex = ""; g.units.a.camp = "Tripoli"; g.units.a.fuel = 0; is(go(g).legal, true);
    const was = E.tankCapacity(g.units.a, g.rulings), n = E.enact(g, go(g)); is(n.units.a.fuel, E.tankCapacity(n.units.a, n.rulings) - was);
    const mk = E.giveTrucks(g, { key: E.rowKey(x), id: "new" }), m = E.enact(g, mk), c = Object.values(m.units).find((u) => u.id !== "a"); is([mk.legal, c.camp, c.cls, E.truckTotal(c) > 0, c.fuel === E.tankCapacity(c, m.rulings)], [true, "Tripoli", "convoy", true, true]); g.units.a.hex = "A4827"; delete g.units.a.camp; is(go(g).legal, false);
  });
  test("Units saved with blanks get the known values, and no fuel for trucks that were dry", () => {
    const k = "62 Marmarica|44 Artillery Regt", old = { code: null, morale: null, max: null, groups: [], gap: true, fuel: 0, hex: "C1010" }; let g = game(); g.side = "ax"; g.gt = 5; g.units.a = { ...E.makeUnit(k, "a"), ...old }; g.units.a.trucks.medium = 20; const dry = E.tankCapacity(g.units.a, g.rulings);
    is(E.blankUnits(g).length, 1); g = E.enact(g, E.standIn(g)); is(g.units.a.fuel, E.tankCapacity(g.units.a, g.rulings) - dry); is([E.toeOf(g.units.a), g.units.a.max, g.units.a.morale, g.units.a.gap, E.blankUnits(g).length, E.standIn(g).blocked], [12, 12, -1, false, 0, true]);
  });
  test("A dump under our own tanks is not lost", () => { let g = stocked({ ammo: 10 }, unit("t", find((u) => u.side === "cw" && (u.groups || []).some((x) => x.w && /Crusader|A9|A10/.test(x.w)) && !u.hq))); if (E.ownToe(g.units.t)) throw new Error("not a tank unit"); is(E.dumpLost(g, { hex: "C1010" }).legal, false); g.units.t.hex = "C1011"; is(E.dumpLost(g, { hex: "C1010" }).legal, true); g.places = { ...g.places, C1010: { ...(g.places || {}).C1010, guards: 3, prisoners: 2 } }; g = E.enact(g, E.dumpLost(g, { hex: "C1010" })); is([g.places.C1010.guards, g.places.C1010.prisoners], [0, 0]); });
  test("8.98, 8.88: a convoy splits in Tripoli, and what loaded there stays", () => {
    let g = game(); g.side = "ax"; g.units.a = E.makeConvoy("a", "a", { medium: 10 }, "", "ax"); g.units.a.camp = "Tripoli"; const go = (n) => E.reassign(n, { from: "a", to: "new", trucks: { medium: 4 } }); let n = E.enact(g, go(g)), b = Object.values(n.units).find((u) => u.id !== "a"); is([go(g).legal, b.camp, b.trucks.medium, !!b.stage.boxed], [true, "Tripoli", 4, false]); g.units.a.stage.boxed = true; n = E.enact(g, go(g)); b = Object.values(n.units).find((u) => u.id !== "a"); is(E.travel(n, { id: b.id, to: "the map" }).legal, false);
    g.units.a.camp = "Between Tripoli and the map"; g.units.a.trip = { from: "Tripoli", to: "the map", need: 2, done: 1 }; g.units.c = E.makeConvoy("c", "c", { medium: 1 }, "", "ax"); g.units.c.camp = g.units.a.camp; g.units.c.trip = { ...g.units.a.trip, done: 0 }; is(E.samePlace(g, g.units.a, g.units.c), false);
  });
  test("4.43: trucks and returns that were passed over stay listed until set aside", () => {
    const row = E.REF.schedule.find((s) => s.what === "arrive" && s.side === "cw" && s.gt === 36 && /;/.test(s.trucks)); let g = game(); g.gt = row.gt; g.ops = row.ops; g = E.commit(g, "x", [], () => {}); g = E.endStage(g); const list = E.truckRows(g); is(list.length >= 2, true); if (!E.attention(g).some((x) => /earlier stage were never added/.test(x.text))) throw new Error("not listed");
    is(E.truckRows(E.enact(g, E.setAside(g, list.map(E.rowKey)))).length, 0); g = game(); g.gt = 30; const back = E.returns(g, 0); is(back.length > 0, true); is(E.returns(E.enact(g, E.setAside(g, back.map(E.rowKey))), 0).length, 0);
  });
  test("Water found later in the stage ends the shortage", () => {
    let g = stocked({}, foot("i", 6, { dry: 1 })); g = E.enact(g, E.waterStage(g)); g.stocks.C1010.water = 1; g = E.enact(g, E.waterStage(g)); is([g.units.i.dry, g.units.i.flags.noWater, g.stocks.C1010.water], [0, false, 0]);
  });
  test("Water given at the start is not charged again by a move", () => {
    let g = stocked({ water: 5 }, foot("i", 6)); g = E.enact(g, E.waterStage(g)); is(E.planMove(g, plan(["i"], [{ n: 1 }])).water.need, 0);
  });
  test("28.15: 1 store for every five prisoners, rounded up, once a stage", () => {
    let g = stocked({ stores: 10 }); g.places.C2020 = { prisoners: 11, feed: "C1010" }; g = E.enact(g, E.waterStage(g)); is(g.stocks.C1010.stores, 7); g = E.enact(g, E.waterStage(g)); is(g.stocks.C1010.stores, 7);
  });
  test("52.13: wells give the printed water and empty on a second die of 1", () => {
    let g = stocked({}, foot("i", 6)); g.places.C1010 = { kind: "village" }; is(stop(E.wellAction(g, { id: "i", hex: "C1010", what: "draw", die: 5 })).length, 1);
    g = E.enact(g, E.wellAction(g, { id: "i", hex: "C1010", what: "draw", die: 5, second: 1 })); is([g.stocks.C1010.water, g.places.C1010.well, g.units.i.stage.own], [350, "depleted", 1]);
    g = E.enact(g, E.wellAction(g, { id: "i", hex: "C1010", what: "draw", die: 6, second: 2 })); is(g.stocks.C1010.water, 350, "dry well");
    g = E.enact(g, E.setWeather(g, weather("rainstorm", ["C"]))); is(g.places.C1010.well, "ok", "rain");
  });
  test("52.16, 52.17: poison on a 1, sweeten on 1 to 3 for 5 CP", () => {
    let g = stocked({}, foot("i", 6)); g.places.C1010 = { kind: "bir" }; const go = (what, die) => { g = E.enact(g, E.wellAction(g, { id: "i", hex: "C1010", what, die })); };
    go("poison", 1); is(g.places.C1010.well, "poisoned"); go("sweeten", 3); is([g.places.C1010.well, g.units.i.stage.own], ["ok", 6]);
  });
  test("54.17: the printed demolition example", () => {
    const g = stocked({ fuel: 400 }, foot("i", 6)); g.places.C1010 = { kind: "village" }; const r = E.blowDump(g, { id: "i", hex: "C1010", extra: 1, captured: true, die: 1 });
    is([r.results, r.cost], [[33, 50, 75, 100, 100, 100], 7]); is(E.enact(g, r).stocks.C1010.fuel, 268);
  });
  test("24.9: building a dump takes 3 CP and 20 stores", () => {
    const g = stocked({ stores: 30 }, foot("i", 6)); g.places.C1010 = { dump: "none" }; const n = E.enact(g, E.buildDump(g, { id: "i", hex: "C1010" })); is([n.stocks.C1010.stores, n.units.i.stage.own, E.placeAt(n, "C1010").dump], [10, 3, "real"]);
  });
  test("54.2: 1,000 fuel takes 9 medium Truck Points", () => is(E.trucksFor({ fuel: 1000 }), { light: 20, medium: 9, heavy: 4 }));
  test("53.22: convoy trucks have CPA 30 and may never pass it", () => {
    const g = stocked({ fuel: 100, water: 100 }, convoy({ medium: 5 })); g.units.k.stage.own = 10; const go = (n) => E.planMove(g, plan(["k"], [{ n, path: "road" }]));
    is(go(40).legal, true); is(go(41).legal, false); is(go(40).cpa, 30);
  });
  test("53.24: loading costs 2 CP, or none in the Supply Distribution Segment", () => {
    let g = stocked({ fuel: 1000 }, convoy({ medium: 5 })); const load = (free, fuel) => E.transfer(g, { id: "k", hex: "C1010", dir: "load", amounts: { fuel }, free });
    is(E.enact(g, load(true, 600)).units.k.stage.own, 0); has(load(false, 601), "cannot hold"); g = E.enact(g, load(false, 600)); is([g.units.k.stage.own, g.units.k.cargo.fuel, g.stocks.C1010.fuel], [2, 600, 400]);
  });
  test("53.25: a second truck may carry a load only as far as the first could have", () => {
    let g = stocked({}, convoy({ medium: 5 }, { cargo: { ammo: 0, fuel: 600, stores: 0, water: 50 } })); g.units.k.stage.own = 18;
    g.units.m = { ...convoy({ medium: 5 }), id: "m", cargo: { ammo: 0, fuel: 0, stores: 0, water: 50 } };
    g = E.enact(g, E.transfer(g, { id: "k", hex: "C1010", dir: "unload", amounts: { fuel: 600 } })); g = E.enact(g, E.transfer(g, { id: "m", hex: "C1010", dir: "load", amounts: { fuel: 600 } }));
    const go = (n) => E.planMove(g, plan(["m"], [{ n, path: "road" }])).legal; is([go(16), go(17)], [true, false]);
  });
  test("24.9: convoys cannot load where there is no dump", () => {
    const g = stocked({ ammo: 20 }, convoy({ medium: 5 })); g.places.C1010 = { dump: "none" }; has(E.transfer(g, { id: "k", hex: "C1010", dir: "load", amounts: { ammo: 4 } }), "constructed dump");
  });
  test("54.13: a dump holds only so much, a hex without one 50", () => {
    const g = stocked({ fuel: 4900 }, convoy({ medium: 5 }, { cargo: { ammo: 0, fuel: 200, stores: 60, water: 0 } })); has(E.transfer(g, { id: "k", hex: "C1010", dir: "unload", amounts: { fuel: 101 } }), "may hold 5000");
    delete g.stocks.C1010; has(E.transfer(g, { id: "k", hex: "C1010", dir: "unload", amounts: { stores: 51 } }), "without a dump");
  });
  test("54.32, 54.5: the railroad carries 1,500 tons, 12,000 fuel, one kind each way", () => {
    let g = stocked({}); const go = (o) => E.railMove(g, { from: "E1830", to: "E3613", s: "fuel", n: 12000, dir: "west", ...o }); is(go({}).legal, true); is(go({ n: 12001 }).legal, false); is(go({ s: "ammo", n: 375 }).legal, true); is(go({ s: "ammo", n: 376 }).legal, false);
    g = E.enact(g, go({ to: "D3714", n: 4000 })); is(g.stocks.D3714.fuel, 4000); is(go({}).legal, false, "second run");
  });
  test("54.43: the Axis needs rolling stock, 300 tons a set", () => {
    let g = stocked({ stores: 600, fuel: 300 }); g.side = "ax"; g.places.C1020 = { dump: "real" }; const go = (n) => E.railMove(g, { from: "C1010", to: "C1020", s: "stores", n, dir: "east" }).legal; is(go(10), false); g = E.enact(g, E.rollingStock(g, { hex: "C1010" })); is(g.stocks.C1010.stores, 350); is([go(300), go(301)], [true, false]);
  });
  test("A dump lost to the enemy is emptied, and says what they find", () => {
    const g = stocked({ ammo: 30, fuel: 20 }); for (const u of Object.values(g.units)) u.hex = "C1011"; const a = E.dumpLost(g, { hex: "C1010" }); is([a.had.ammo, a.had.fuel], [30, 20]); const n = E.enact(g, a); is([E.have(n, "C1010", "ammo"), E.isDump(n, "C1010")], [0, false]); is(E.dumpLost(n, { hex: "C1010" }).blocked, true);
    const f = stocked({ ammo: 5 }); f.units = {}; f.air = { ...E.air(f), land: [{ to: "C1010", s: "fuel", n: 40 }] }; const m = E.enact(f, E.dumpLost(f, { hex: "C1010" })); is([E.landedOf(m, "C1010", "fuel"), E.have(E.endStage(m), "C1010", "fuel")], [0, 0]);
  });
  test("50.16, 51.16: captured ammunition a third up, stores half, fuel all", () => is(E.capture(stocked({}), { hex: "C1010", amounts: { ammo: 100, stores: 101, fuel: 70 } }).got, { ammo: 34, fuel: 70, stores: 51, water: 0 }));
  test("Forecast: turns of stores and stages of water left", () => {
    const g = stocked({ stores: 50, water: 7 }, foot("i", 6)); g.gt = 50; const r = E.forecast(g)[0]; is([r.stores.turns, r.water.menStages], [2, 7]);
  });
  test("Supply actions can be undone, with places and counters", () => {
    const g = stocked({ stores: 5, water: 5 }, foot("i", 6)), n = E.undo(E.enact(g, E.storesWeek(g))); is([n.units, n.stocks, n.supply, n.places], [g.units, g.stocks, g.supply, g.places]);
  });

  /* ---- found in the supply review ---- */
  const doit = (g, a) => E.enact(g, a), roads = (id, n, hex) => plan([id], [{ n, path: "road", ...(hex ? { hex } : {}) }]);
  test("8.98, 49.13: a convoy's legs in one stage are rounded together", () => {
    let g = stocked({ water: 50 }, convoy({ medium: 5 }, { fuel: 30 })); const start = g.stocks.C1010; g.stocks.C1012 = { ...start };
    g = E.commitMove(g, roads("k", 12, "C1012"), { }); is(g.units.k.fuel, 20); g = E.commitMove(g, roads("k", 12, "C1010"), { [Object.keys(E.planMove(g, roads("k", 12, "C1010")).groups.filter((x) => x.due).reduce((o, x) => ({ ...o, [x.key]: 1 }), {}))[0]]: 11 }); is(g.units.k.fuel, 15);
  });
  test("51.23, 52.52, 8.17: CP limits also bind work on dumps", () => {
    const go = (own, flags) => { const u = foot("i", 6); u.stage.own = own; Object.assign(u.flags, flags); const g = stocked({ stores: 100 }, u); g.places.C1010 = { dump: "none" }; return E.buildDump(g, { id: "i", hex: "C1010" }).legal; };
    is([go(10, {}), go(10, { halfRations: true }), go(10, { noWater: true }), go(13, {}), go(7, { halfRations: true })], [true, false, false, false, true]);
  });
  test("8.98: convoys split mid-phase and keep the CP spent", () => {
    let g = stocked({}, convoy({ medium: 50 }, { cargo: { ammo: 0, fuel: 6000, stores: 0, water: 0 } })); Object.assign(g.units.k.stage, { own: 20, bp: 9, moveCp: 20 });
    const a = E.reassign(g, { from: "k", to: "new", trucks: { medium: 20 }, cargo: { fuel: 2400 } }); is(a.legal, true); g = doit(g, a); const m = Object.values(g.units).find((u) => u.id !== "k");
    is([m.trucks.medium, m.cargo.fuel, m.stage.own, m.stage.bp, g.units.k.trucks.medium, g.units.k.cargo.fuel, m.fuel + g.units.k.fuel], [20, 2400, 20, 9, 30, 3600, 999]);
    is(E.reassign(g, { from: "k", to: "new", trucks: { medium: 20 }, cargo: {} }).legal, false, "cargo too big for the rest");
    is([E.planMove(g, roads(m.id, 16)).issues.some((i) => /may spend/.test(i.text)), E.planMove(g, roads(m.id, 21)).issues.some((i) => /may spend/.test(i.text))], [false, true]);
  });
  test("8.95, 53.11: a truck carries men or supplies, not both", () => {
    let g = stocked({ fuel: 720 }, riders("i", 6, { medium: 6 })); is(E.profile(g.units.i).cpa, 20); const a = E.transfer(g, { id: "i", hex: "C1010", dir: "load", amounts: { fuel: 720 } });
    has(a, "will walk"); is(a.legal, true); g = doit(g, a); is([E.profile(g.units.i).motorized, E.profile(g.units.i).cpa], [false, 10]);
    is(E.profile(riders("i", 6, { medium: 7 }, { cargo: { ammo: 0, fuel: 120, stores: 0, water: 0 } })).motorized, true);
  });
  test("54.14, 6.15: a formation blows a dump at its slowest CPA, and all pay", () => {
    const g = stocked({ fuel: 1000 }, hq("h", 0), foot("a", 6, { parent: "h" }), foot("b", 6, { parent: "h" })), a = E.blowDump(g, { id: "h", hex: "C1010", die: 3 }); is(a.cost, 4); const n = doit(g, a); is(["h", "a", "b"].map((i) => n.units[i].stage.own), [4, 4, 4]);
  });
  test("51.13: a headquarters' own points do not eat", () => {
    for (const [k, u] of Object.entries(E.REF.units)) if (u.hq && !u.groups.some((x) => x.w)) is(E.storesNeed(E.makeUnit(k, "h"), E.defaultRulings()).full, 1, u.name);
  });
  test("52.13, 52.23: convoys load at a railroad hex and water they drew", () => {
    let g = stocked({}, convoy({ medium: 5 })); g.places.C1010 = { dump: "none", pipe: "rail" }; const load = (water) => E.transfer(g, { id: "k", hex: "C1010", dir: "load", amounts: { water } }); is(load(100).legal, true);
    g.places.C1010 = { dump: "none", kind: "bir" }; is(load(100).blocked, true); g = doit(g, E.wellAction(g, { id: "k", hex: "C1010", what: "draw", die: 3 })); is(load(150).legal, true); g = doit(g, load(100)); is(g.places.C1010.drawn, 50); is(E.endStage(g).stocks.C1010.water, 0);
  });
  test("House rule on headquarters water does not charge infantry twice", () => {
    let g = stocked({ water: 5 }, foot("i", 6)); g.rulings.hqWater = "one"; g = doit(g, E.waterStage(g)); is(E.planMove(g, plan(["i"], [{ n: 1 }])).water.need, 0);
  });
  test("51.17: guards fed from a short dump are flagged", () => {
    const g = stocked({ stores: 24 }, foot("i", 6, { trucks: { light: 0, medium: 9, heavy: 0 }, cargo: { ammo: 0, fuel: 0, stores: 24, water: 0 } })); g.places.C2020 = { guards: 3, feed: "C1010" };
    const n = doit(g, E.storesWeek(g)); is(E.storesWeek(g).legal, true); is([n.stocks.C1010.stores, n.units.i.cargo.stores], [0, 18]); g.places.C2020.feed = "C3030"; has(E.storesWeek(g), "can give 0");
  });
  test("53.25: a spent cargo leaves no limit behind", () => {
    let g = stocked({ ammo: 20 }, convoy({ medium: 5 })); Object.assign(g.units.k.stage, { own: 5, lag: 10, cargoCap: 30 }); g = doit(g, E.transfer(g, { id: "k", hex: "C1010", dir: "load", amounts: { ammo: 4 } })); is(g.units.k.stage.lag, undefined);
  });
  test("52.42: vehicles that spend CP without moving are asked for water", () => {
    let g = stocked({ fuel: 100, water: 20 }, convoy({ medium: 5 }), crusaders()); is(E.waterStage(g).hexes.length, 0); g = doit(g, E.transfer(g, { id: "k", hex: "C1010", dir: "load", amounts: { fuel: 50 } })); g = E.spendCp(g, ["t"], 3, "own", "x");
    is(rows(E.waterStage(g)).map((r) => r.need), [10, 5]); g = doit(g, E.waterStage(g)); is(g.stocks.C1010.water, 5); is(E.planMove(g, roads("k", 2)).water.need, 0);
  });
  test("Going without water for vehicles leaves the infantry theirs", () => {
    const g = stocked({ water: 50 }, riders("i", 6, { medium: 6 }, { dry: 1 })), n = doit(g, E.waterStage(g, { vehicles: true, skip: { "i|vehicles": true } })); is([n.units.i.stage.men, n.units.i.dry, n.units.i.groups[0].toe, n.stocks.C1010.water], [true, 0, 6, 49]);
  });
  test("A ration that cannot be paid does not starve the others", () => {
    const g = stocked({ stores: 30 }, foot("i", 10), foot("j", 6)); is(rows(E.storesWeek(g, { stores: { i: "full" } })).map((r) => r.got), ["none", "full"]);
  });
  test("Water is due only when someone needs it", () => { const g = stocked({}, crusaders()); is(E.dueNow(g), ["stores"]); g.units.i = foot("i", 6); is(E.dueNow(g), ["stores", "water"]); });
  test("52.42: trucks handed over keep their water", () => {
    let g = stocked({ water: 20 }, riders("i", 6, { medium: 5 }), convoy({ medium: 1 })); g = doit(g, E.waterStage(g, { vehicles: true })); g = doit(g, E.reassign(g, { from: "i", to: "k", trucks: { medium: 5 } })); is([g.units.i.stage.wateredTrucks, E.planMove(g, roads("k", 2)).water.need], [0, 1]);
  });
  test("54.12: water drawn at a dummy dump is lost", () => { let g = stocked({}, foot("i", 6)); g.places.C1010 = { kind: "village", dump: "dummy" }; g = doit(g, E.wellAction(g, { id: "i", hex: "C1010", what: "draw", die: 4 })); is(E.endStage(g).stocks.C1010.water, 0); });
  test("28.15: the log gives what prisoners really got", () => { const g = stocked({ stores: 1 }); g.places.C1010 = { prisoners: 11 }; is(E.waterStage(g).lines[0], "Prisoners at C1010: 1 stores from C1010, 2 short"); });
  test("53.22: recorded CP never disorganize a convoy", () => { const n = E.spendCp(stocked({}, convoy({ medium: 5 })), ["k"], 40, "own", "x"); is(n.units.k.coh, 0); is(/53\.22/.test(n.log[0].lines[0]), true); });
  test("4.43: an entry with trucks for two brigades gives each its own", () => {
    const row = E.REF.schedule.find((s) => s.what === "arrive" && /;/.test(s.trucks || "")), hq = find((u) => u.side === row.side && u.hq); let g = game(unit("u1", hq), unit("u2", hq)); Object.assign(g, { side: row.side, gt: row.gt, ops: row.ops });
    const list = E.truckRows(g).filter((s) => s.text.startsWith(row.text)); is(list.length, 2); g = E.enact(g, E.giveTrucks(g, { key: E.rowKey(list[0]), id: "u1" })); g = E.enact(g, E.giveTrucks(g, { key: E.rowKey(list[1]), id: "u2" }));
    is([g.units.u1.trucks, g.units.u2.trucks], [{ light: 10, medium: 34, heavy: 5 }, { light: 8, medium: 30, heavy: 2 }]); is(E.truckRows(g).filter((s) => s.text.startsWith(row.text)).length, 0); g.gone.trucks = [`T ${E.rowKey(row)}`]; is(E.truckRows(g).map((s) => s.trucks), [row.trucks.split(";")[1].trim()]);          // a save from before the split
  });
  test("28.15, 51.17: a shortage breaks a rule only while another dump could cover it", () => {
    const g = stocked({ stores: 0 }); g.places.C1010 = { guards: 2, prisoners: 10, dump: "real" }; const level = (a) => a.issues.filter((i) => /guards need|Prisoners at/.test(i.text)).map((i) => i.level);
    g.side = "ax"; is([level(E.storesWeek(g)), level(E.waterStage(g))], [["cost"], ["cost"]]); is(E.storesWeek(g).legal && E.waterStage(g).legal, true);
    g.stocks.C1212 = { ammo: 0, fuel: 0, stores: 50, water: 0 }; g.places.C1212 = { dump: "real" }; is([level(E.storesWeek(g)), level(E.waterStage(g))], [["illegal"], ["illegal"]]);
    delete g.stocks.C1212; delete g.places.C1212; g.side = "cw"; is([level(E.storesWeek(g)), level(E.waterStage(g))], [["illegal"], ["illegal"]]);        // the unlimited sources can always feed them
  });
  test("28.15, 51.17: stores that other camps draw do not count as free", () => {
    const g = stocked({ stores: 0 }); g.side = "ax"; for (const h of ["C1212", "C1213"]) { g.stocks[h] = { ammo: 0, fuel: 0, stores: 2, water: 0 }; g.places[h] = { dump: "real" }; }
    const camps = (o, from) => { ["C2020", "C2021", "C2022"].forEach((h, i) => { g.places[h] = { ...o, feed: from[i] }; }); }, level = (a) => a.issues.filter((i) => /Guards at|guards need|Prisoners at/.test(i.text)).map((i) => i.level);
    for (const third of ["C1212", "C1213"]) { camps({ prisoners: 10 }, ["C1212", "C1213", third]); is(level(E.waterStage(g)), ["cost"]); camps({ guards: 1 }, ["C1212", "C1213", third]); is(level(E.storesWeek(g)), ["cost"]); }
    g.stocks.C1214 = { ammo: 0, fuel: 0, stores: 2, water: 0 }; g.places.C1214 = { dump: "real" }; is(level(E.storesWeek(g)), ["illegal"]); camps({ prisoners: 10 }, ["C1212", "C1213", "C1212"]); is(level(E.waterStage(g)), ["illegal"]);
  });
  test("22.0, 54.2: repaired trucks never hold more than they can, and what is lost is written down", () => {
    const g = game(); g.markers.push({ id: ++g.seq, hex: "C1010", what: "medium trucks", truck: "medium", nat: "", n: 1, from: "T", side: "cw", gt: g.gt, ops: 1, cargo: { ammo: 1, fuel: 0, stores: 0, water: 98 } });
    const n = E.enact(g, E.recordRepair(g, { hex: "C1010", key: E.repairGroups(g, "C1010")[0].key, where: "field", die: 1 })), u = Object.values(n.units).find((x) => x.fixed); is([u.cargo.ammo, u.cargo.water, E.truckLoad(u.cargo, u.trucks) <= 1 + 1e-9], [1, 75, true]); is(n.log[n.log.length - 1].lines.some((l) => /cannot hold 23 water/.test(l)), true);
  });
  test("Forecast counts guards and prisoners", () => { const g = stocked({ stores: 100 }, hq("h", 0)); g.places.C2020 = { guards: 20, prisoners: 6, feed: "C1010" }; const r = E.forecast(g).find((x) => x.hex === "C1010"); is([r.stores.need, r.stores.turns], [47, 2]); });

  /* ---- found in the second supply review ---- */
  test("54.14: an attached unit may not go over its CPA to blow a dump", () => { const a = foot("a", 6, { parent: "h" }); a.stage.own = 10; is(E.blowDump(stocked({ fuel: 1000 }, hq("h", 0), a), { id: "h", hex: "C1010", die: 3 }).legal, false); });
  test("49.13: trucks that join a convoy still pay for their own first five CP", () => {
    let g = stocked({ fuel: 500, water: 500 }, convoy({ medium: 100 }), { ...convoy({ medium: 1 }), id: "m" }); Object.assign(g.units.m.stage, { own: 1, moveCp: 1 }); g = doit(g, E.reassign(g, { from: "m", to: "k", trucks: { medium: 1 } }));
    is(E.planMove(g, roads("k", 8)).fuel.need, 100); is(E.planMove(g, roads("k", 8)).fuel.rows.reduce((t, r) => t + r.n, 0), 100, "rows"); is(E.legsOf(g.units.k), [{ n: 100, cp: 0 }, { n: 1, cp: 1 }]);
  });
  test("Reach is right for convoys with different earlier legs", () => {
    const g = stocked({ water: 50 }, convoy({ medium: 5 }, { fuel: 0 }), { ...convoy({ medium: 5 }, { fuel: 0 }), id: "m" }); Object.assign(g.units.k.stage, { own: 11, moveCp: 11 }); is(E.planMove(g, plan(["k", "m"], [{ n: 8, path: "road" }])).fuel.reach, 0); is(E.planMove(g, roads("k", 8)).fuel.reach, 4);
  });
  test("The log gives what guards on the spot really got", () => {
    const g = stocked({ stores: 3 }, foot("i", 6)); g.places.C1010 = { guards: 4 }; const l = E.storesWeek(g).lines; is(l.includes("Guards at C1010: 3 stores, 5 short"), true); is(l.some((x) => x.includes("3 stores used of 3")), true);
    const e = stocked({ stores: 30 }); e.places.C1010 = { guards: 4 }; is(E.storesWeek(e).lines[0], "Guards at C1010: 8 stores");
  });
  test("52.42: trucks joining after a breakdown pay their water", () => {
    let g = stocked({ water: 50 }, convoy({ medium: 5 }), { ...convoy({ medium: 5 }), id: "m" }); g.units.k.stage.wateredTrucks = 10; g.units.k.stage.watered = true; g = doit(g, E.reassign(g, { from: "m", to: "k", trucks: { medium: 5 } })); is(E.planMove(g, roads("k", 1)).water.need, 5);
  });
  test("54.13: well water is used first, so water brought in is kept", () => {
    let g = stocked({ water: 50 }, foot("i", 6)); g.places.C1010 = { kind: "bir", dump: "none" }; g = doit(g, E.wellAction(g, { id: "i", hex: "C1010", what: "draw", die: 1 })); g = doit(g, E.waterStage(g)); is(E.endStage(g).stocks.C1010.water, 50);
  });
  test("53.25: used-up supplies leave no limit in the hex", () => {
    let g = stocked({}, convoy({ medium: 5 }, { cargo: { ammo: 0, fuel: 90, stores: 0, water: 0 } }), { ...convoy({ medium: 5 }), id: "m" }); g.units.k.stage.own = 26; g = doit(g, E.transfer(g, { id: "k", hex: "C1010", dir: "unload", amounts: { fuel: 90 } }));
    g = E.commit(g, "x", [], (n) => E.takeStock(n, "C1010", "fuel", 90)); g = doit(g, E.capture(g, { hex: "C1010", amounts: { fuel: 90 } })); g = doit(g, E.transfer(g, { id: "m", hex: "C1010", dir: "load", amounts: { fuel: 90 } })); is(g.units.m.stage.lag, undefined);
  });
  test("Infantry refused water while its trucks drink can still be given some", () => {
    let g = stocked({ water: 50 }, riders("i", 6, { medium: 6 })); g = doit(g, E.waterStage(g, { vehicles: true, skip: { "i|men": true } })); is(rows(E.waterStage(g)).map((r) => [r.part, r.need]), [["men", 1]]); g = doit(g, E.waterStage(g)); is(g.units.i.flags.noWater, false);
  });
  test("Water part-paid on a move is credited on the Water page", () => { const u = foot("i", 6); u.stage.waterPaid = 1; const g = stocked({ water: 9 }, u); g.weather = weather("hot"); is(rows(E.waterStage(g))[0].need, 1); is(doit(g, E.waterStage(g)).units.i.stage.waterPaid, 0); });
  test("Convoys never share a name", () => {
    let g = stocked({}, convoy({ medium: 5 }, { name: "Big" })); for (let i = 0; i < 2; i++) g = doit(g, E.reassign(g, { from: "k", to: "new", trucks: { medium: 1 } })); is(Object.values(g.units).map((u) => u.name), ["Big", "Big, part", "Big, part 2"]);
  });
  test("Water page total counts what convoys take from the dump", () => { const u = convoy({ medium: 5 }); u.stage.own = 2; const h = E.waterStage(stocked({ water: 20 }, u)).hexes[0]; is([h.used, h.drawn], [0, 5]); });

  /* ---- combat (rulebook cases and examples) ---- */
  const fight = (o = {}) => ({ ...E.newFight(), hexes: { C1010: true }, ...o });
  const armed = (...u) => { const g = game(...u); g.stocks.C1010.ammo = 500; return g; };
  const TWO5 = find((u) => u.groups.length === 1 && u.groups[0].w === "cw|25-pounder Gun" && u.groups[0].toe >= 4);
  const guns = (o) => unit("a", TWO5, { groups: [{ w: "cw|25-pounder Gun", toe: 15 }], ...o });
  test("11.32: Raw points are divided by 10, .5 up", () => { const g = armed(guns()); is([1, 5, 14, 15].map((n) => E.barrage(g, fight({ kind: "barrage", use: { "a.0": n } })).points), [1, 4, 11, 12]); });
  test("14.6: the worked example: a defender in Rough with 2 points rolls 55 for 3", () => {
    const g = armed(guns({ groups: [{ w: "cw|2-pounder AT Gun", toe: 1 }] })), a = (o, r) => { const n = E.clone(g); Object.assign(n.rulings, r); return E.armor(n, fight({ kind: "armor", dir: "in", role: "att", foe: [], extra: 20, roll: 55, ...o })); };
    const x = a({ terrain: "rough" }); is([x.phasing, x.points, x.shift, x.result], [false, 2, -1, 3]); is(a({ terrain: "rough" }, { outFire: "in" }).result, 5); is([a({ mines: true }).shift, a({ sides: ["down_escarpment"] }).shift, a({ sides: ["ridge"] }).shift], [0, 0, -2]);
    is([a({ role: "def", mines: true }).shift, a({ role: "def", sides: ["down_escarpment"] }).shift], [-1, -2]);
  });
  test("12.33: 12 barrage points on guns in Level 2 use the 7-8 column", () => { const r = E.barrage(armed(guns()), fight({ kind: "barrage", target: "gun", fort: 2, use: { "a.0": 15 } })); is([r.points, E.barrageLabel(r.col)], [12, "7\u20138"]); });
  test("12.34: armor gets the fortification shift only in a Major City", () => { const g = armed(guns()), b = (t) => E.barrage(g, fight({ kind: "barrage", target: "armor", fort: 2, terrain: t, use: { "a.0": 15 } })).shift; is([b("clear"), b("major_city")], [0, -2]); });
  test("14.43: 5 anti-armor points, roll 35, give 7 damage; the phasing side reads a row higher", () => { const f = { kind: "armor", dir: "in", extra: 50, roll: 35 }; is([E.armor(armed(guns()), fight({ ...f, role: "att" })).result, E.armor(armed(guns()), fight({ ...f, role: "def" })).result], [7, 7]); is(E.armor(armed(guns()), fight({ ...f, extra: 60, role: "def" })).result, 8); });
  test("14.35: weak or heavily shifted fire uses column 0", () => { const g = armed(guns()); is([E.armor(g, fight({ kind: "armor", dir: "in", role: "def", extra: 3 })).col, E.armor(g, fight({ kind: "armor", dir: "in", role: "def", extra: 10, terrain: "mountain" })).col, E.armor(g, fight({ kind: "armor", dir: "in", extra: 0 })).col], [0, 0, -1]); });
  test("15.4: tanks without infantry", () => { const g = armed(crusaders({ groups: [{ w: "cw|Grant M3", toe: 4 }] })), r = E.assault(g, fight({ use: { "t.0": 4 }, extra: 50 })); is([r.me.raw, r.col.a.cut, r.col.a.act], [24, 2, 0]); });
  test("15.79: rulebook example, 6 against 3 with morale +2 and \u22121 in Rough", () => {
    const g = armed(foot("i", 21), crusaders({ groups: [{ w: "cw|Crusader Mk.I", toe: 7 }] })), f = fight({ use: { "i.0": 21, "t.0": 7 }, extra: 26, terrain: "rough", foeSize: 1, mySize: 1, foeMorale: -1, myMorale: 2, myCoh: 0, foeMoraleRoll: 33, myMoraleRoll: 33, rollA: 32, rollD: 21 });
    g.units.i.groups[0].toe = 21; const r = E.assault(g, f); is([r.me.raw, r.col.a.act, r.col.d.act, r.col.basic], [r.me.raw, Math.floor(r.me.raw / 10 + 0.5), 3, r.col.a.act - 3]); is(r.col.shifts.map((x) => x.n).slice(0, 1), [-2]); is(r.final, r.col.at + 3);
  });
  test("15.51 and 15.28: small forces use Raw points, and 2 to 1 gives 2 columns", () => { const g = armed(foot("i", 6)), r = E.assault(g, fight({ use: { "i.0": 3 }, extra: 2, foeSize: 0, mySize: 0, probe: true })); is(r.col.small, true); is(r.col.shifts.map((x) => x.n), r.me.raw >= 4 ? [2] : []); });
  test("15.53: size of the largest unit", () => { const g = armed(foot("i", 6)), s = (mine, foe) => (E.assault(g, fight({ use: { "i.0": 6 }, extra: 6, mySize: mine, foeSize: foe })).col.shifts.find((x) => x.cite === "15.53") || { n: 0 }).n; is([s(5, 0), s(1, 5), s(3, 2), s(2, 1)], [8, -4, 0, 2]); });
  test("15.54 and 15.56: undefended, and all pinned", () => { const g = armed(foot("i", 6)), c = (o) => E.assault(g, fight({ use: { "i.0": 6 }, extra: 9, foeSize: 1, mySize: 1, ...o })).col.shifts.map((x) => x.n); is([c({ noDef: true }), c({ pinnedAll: true })], [[3], [2]]); });
  test("17.26: morale +1 or better turns a surrender into \u22124", () => { is([E.moraleOdds({ basic: 1, coh: -7, roll: 66 }, E.defaultRulings()), E.moraleOdds({ basic: 0, coh: -7, roll: 66 }, E.defaultRulings()), E.moraleOdds({ basic: 1, coh: -11, roll: 66 }, E.defaultRulings())], [[[-3, 1]], [["s", 1]], [["s", 1]]]); });
  test("Odds add up over every morale roll", () => { const r = E.assault(armed(foot("i", 6, { coh: -8, morale: 0 })), fight({ use: { "i.0": 6 }, extra: 9 })); near(r.columns.reduce((t, x) => t + x.p, 0) + r.yieldA + r.yieldD + r.off, 1, "total"); });
  test("11.2: a Combat Segment charges the dearest action once, with ammunition", () => {
    let g = armed(guns(), foot("i", 6)); g = doit(g, E.recordFight(g, fight({ kind: "barrage", use: { "a.0": 5 } }))); is([g.units.a.stage.own, g.units.i.stage.own, g.stocks.C1010.ammo], [5, 5, 480]);
    g = doit(g, E.recordFight(g, fight({ use: { "i.0": 6 }, extra: 5 }))); is([g.units.i.stage.own, g.stocks.C1010.ammo], [5, 474]);
    g = E.commit(g, "x", [], (n) => E.newSegment(n)); g = doit(g, E.recordFight(g, fight({ use: { "i.0": 6 }, extra: 5 }))); is(g.units.i.stage.own, 10);
  });
  test("11.23: a Probe costs 2, and defending costs 3 in the enemy's half", () => { const g = armed(foot("i", 6)); is(doit(g, E.recordFight(g, fight({ use: { "i.0": 6 }, probe: true, extra: 5 }))).units.i.stage.own, 2); const d = doit(g, E.recordFight(g, fight({ role: "def", use: { "i.0": 6 }, extra: 5 }))); is([d.units.i.stage.own, d.units.i.stage.enemy], [0, 3]); });
  test("15.25: under half of the TOE is a Probe", () => { const r = E.assault(armed(foot("i", 6)), fight({ use: { "i.0": 2 }, extra: 5 })); is(r.probe, true); });
  test("52.52, 49.4, 50.1: no attack without water, fuel or ammunition", () => {
    const i = foot("i", 6); i.flags.noWater = true; const g = armed(i, crusaders({ fuel: 0 })); g.stocks.C1010 = { ammo: 1, fuel: 0, stores: 0, water: 0 };
    const a = E.recordFight(g, fight({ use: { "i.0": 6, "t.0": 10 }, extra: 5 })); has(a, "no water and may not attack"); has(a, "no fuel and may not attack"); has(a, "needs 26 ammunition and has 1");
  });
  test("12.44: a pinned unit may not assault or retreat, until the next segment", () => {
    let g = armed(foot("i", 6)); g = doit(g, E.recordFight(g, fight({ kind: "barrage", dir: "in", role: "def", unit: "i", extra: 200, roll: 11 }))); is(g.units.i.stage.pin, true);
    is(E.recordFight(g, fight({ role: "def", use: { "i.0": 6 }, extra: 5 })).legal, false); is(E.planMove(g, plan(["i"], [{ n: 1 }], { half: "enemy" })).legal, false); is(E.commit(g, "x", [], (n) => E.newSegment(n)).units.i.stage.pin, undefined);
  });
  test("15.87: losses of 30% cost 3 Disorganization", () => { const g = armed(foot("i", 6)), f = fight({ use: { "i.0": 6 }, extra: 400, foeSize: 5, myMoraleRoll: 33, foeMoraleRoll: 33, myCoh: 0, rollA: 11, rollD: 66, lose: { "i.0": 3 } }), n = doit(g, E.recordFight(g, f)); is([n.units.i.coh, n.units.i.groups[0].toe], [-3, 3]); });
  test("15.17: ratings in parentheses give way to a normal one", () => { const h1 = hq("h", 1), i = foot("i", 6), l = E.ours(armed(h1, i), fight()); is(l.filter((x) => x.paren).every((x) => x.idle), true); });

  /* ---- the turn page ---- */
  test("Steps this app records tick themselves", () => { const g = game(foot("i", 6)); g.ops = 1; const s = (x, id) => E.steps(x).find((y) => y.step === id).done; is([s(g, "V.B"), s(g, "V.C.1")], [false, false]); const n = doit(doit(g, E.setWeather(g, { kind: "normal", maps: [] })), E.waterStage(g)); is([s(n, "V.B"), s(n, "V.C.1")], [true, true]); });
  test("Ticks last their stage, and the turn's own steps the turn", () => { let g = game(foot("i", 6)); const id = (x, s) => E.steps(x).find((y) => y.step === s).id; g = E.tick(E.tick(g, id(g, "I"), true), id(g, "V.A"), true); is(E.guideOf(g).done.length, 2); g = E.endStage(g); is(E.guideOf(g).done.length, 1); });
  test("7.14: initiative odds", () => { is([E.initiative(40, { rommel: false, german: false }).cw, E.initiative(40, { rommel: true }).ax, E.initiative(95, {}).cw], [3, 6, 5]); near(E.initiative(40, { german: true }).odds, 0.5, "even odds"); });
  test("Arrivals list this stage's units until they are in the game", () => { const g = game(); const k = Object.keys(E.REF.units).find((x) => E.REF.units[x].side === "cw" && Array.isArray(E.REF.units[x].arr)), [gt, ops] = E.REF.units[k].arr; Object.assign(g, { gt, ops }); is(E.arriving(g, `${gt}/${ops}`).includes(k), true); g.units.u = unit("u", k); is(E.arriving(g, `${gt}/${ops}`).includes(k), false); });
  test("50.12: a city with endless supplies has ammunition in it", () => {
    is(illegal(E.planMove(game(crusaders()), plan(["t"], [{ hex: "E1829", terrain: "major_city", zoc: true }]))).filter((x) => /without ammunition/i.test(x)), []);
  });
  test("8.24, 8.63: an Engaged unit may not leave for the 2 CP of a unit in Contact", () => {
    const u = crusaders({ cargo: { ...E.noStock(), ammo: 50 } }); u.stage.contact = "engaged"; const go = (breakOff) => E.planMove(game(u), plan(["t"], [{}], { breakOff }));
    has(go("contact"), "pays 4 CP"); is([go("engaged").legal, go("engagedFree").legal], [true, true]);
  });
  test("9.16: a garrison takes no stacking room in its own hex", () => {
    const keys = Object.keys(E.REF.units).filter((k) => E.REF.units[k].sheet === "The Tobruk Garrison" && E.makeUnit(k, "x").sp > 0 && !E.REF.units[k].hq), one = E.makeUnit(INF10, "x").sp, n = Math.floor(E.REF.terrain.major_city.stack / one), ids = Array.from({ length: n }, (_, i) => `n${i}`);
    const g = (hex, from) => ({ ...game(...keys.map((k, i) => unit(`g${i}`, k, { hex, parent: null })), ...ids.map((id) => unit(id, INF10, { hex: from }))), side: "ax" }), full = (r) => r.filter((x) => /Stacking Points/.test(x)).length;
    const go = (hex) => full(illegal(E.planMove(g(hex, "C1010"), plan(ids, [{ hex, terrain: "major_city" }])))), see = (hex) => full(E.attention(g(hex, hex)).map((x) => x.text)); is([keys.length > 0, n > 0], [true, true]);
    is([go("C4807"), go("C4321")], [0, 1], "moving in"); is([see("C4807"), see("C4321")], [0, 1], "attention");
  });
  test("9.25: at most five companies and batteries that stand alone in a hex, but any number in a Major City", () => {
    const CO = find((r, k) => { const u = E.makeUnit(k, "x"); return r.side === "cw" && !r.hq && u.sp === 0 && E.isCombat(u) && E.toeOf(u) > 0 && !["convoy", "squad"].includes(u.cls); }), men = (n, hex) => Array.from({ length: n }, (_, i) => unit(`c${i}`, CO, { hex, parent: null }));
    const r = (n, hex) => illegal(E.planMove(game(...men(n, hex), unit("x", CO)), plan(["x"], [{ hex, terrain: E.map.groundAt(hex) }]))).filter((x) => /companies/.test(x)).length;
    const AA = find((x, k) => { const u = E.makeUnit(k, "x"); return !x.hq && u.sp === 0 && E.toeOf(u) > 0 && !["convoy", "squad"].includes(u.cls) && u.groups.every((g) => g.w && E.REF.weapons[g.w].cat === "anti_air"); });
    is([r(4, "C3016"), r(5, "C3016"), r(5, "E1829")], [0, 1, 0]); has({ issues: E.attention(game(...men(6, "C3016"))) }, "five companies");
    const g = game(), l = [...men(5, "C3016"), unit("a", AA, { hex: "C3016", parent: null }), unit("b", AA, { hex: "C3016", parent: null })]; is(E.looseIn(g, "C3016", l), 7); g.works = { hexes: { C3016: { air: { type: "strip", level: 1 } } }, jobs: [] }; is(E.looseIn(g, "C3016", l), 6, "one is free at a landing strip");
  });
  test("46.17: anti-aircraft units are free in a Major City, but not in the open", () => {
    const AA = find((u) => u.side === "cw" && !u.hq && u.sp > 0 && u.groups.length && u.groups.every((g) => g.w && E.REF.weapons[g.w].cat === "anti_air")); const r = (hex) => E.stackIn(game(), hex, [unit("q", AA, { hex })]); is([r("E1829"), r("C3016") > 0], [0, true]); is(E.stackIn(game(), "", [unit("q", INF10)]) > 0, true, "not placed");
  });
  /* A unit with its trucks full and its men and guns carrying ammunition to fire once. */
  const laden = (o = {}) => { const u = unit("i", INF10, { groups: [{ w: null, toe: 6 }], trucks: { light: 0, medium: 2, heavy: 0 }, ...o }); u.cargo = { ...E.noStock(), ammo: E.oneFire(u) + 2 * E.REF.trucks.medium.cap.ammo }; return u; }, rate = E.oneFire(laden()) / 6, loaded = (g) => E.loadOf(g.units.i) <= 1 + 1e-9;
  test("50.17: points lost in combat take the ammunition they carried, and no more", () => {
    const g = game(laden()), was = g.units.i.cargo.ammo; is(E.loadOf(g.units.i), 1, "full"); const n = E.commit(g, "x", [], (y) => E.dropToe(y, "i", 0, 2, y.lines = [], "lost")); is([loaded(n), was - n.units.i.cargo.ammo], [true, 2 * rate]);
    const half = game(laden()); half.units.i.cargo.ammo = 6 * rate; is(E.commit(half, "x", [], (y) => E.dropToe(y, "i", 0, 2, [], "lost")).units.i.cargo.ammo, 6 * rate, "the trucks have room for it");
    const foot = game(laden({ trucks: { light: 0, medium: 0, heavy: 0 } })); foot.units.i.cargo.ammo = 6 * rate; is(E.commit(foot, "x", [], (y) => E.dropToe(y, "i", 0, 6, [], "lost")).units.i.cargo.ammo, 0, "nobody is left to carry it");
  });
  test("50.17: the same after an assault", () => {
    const g = game(laden()); g.stocks.C1010.ammo = 100; const a = E.recordFight(g, { ...E.newFight(), hexes: { C1010: true }, role: "def", use: { "i.0": 6 }, lose: { "i.0": 2 }, extra: 5 }); if (a.blocked) throw new Error(illegal(a).join()); const n = E.enact(g, a); is([n.units.i.groups[0].toe, loaded(n)], [4, true]);
  });
  test("40.62, 50.17: lost trucks take their load, not what the men carry", () => {
    const go = (u, t) => E.commit(game(u), "x", [], (y) => E.loseTrucks(y, [{ u: y.units.i, t, lost: 1 }], [])), u = laden({ trucks: { light: 0, medium: 0, heavy: 1 } }); u.cargo = { ...E.noStock(), ammo: E.oneFire(u) }; is(go(u, "heavy").units.i.cargo.ammo, E.oneFire(u));
    for (const t of ["light", "heavy"]) { const m = laden({ trucks: { light: 2, medium: 0, heavy: 2 } }), cap = E.REF.trucks; m.cargo = { ...E.noStock(), ammo: E.oneFire(m) + 2 * cap.light.cap.ammo, fuel: 2 * cap.heavy.cap.fuel }; is(loaded(go(m, t)), true, t); }
  });
  test("50.17: guards take along the ammunition they carry", () => {
    const g = game({ ...laden({ trucks: { light: 0, medium: 0, heavy: 0 } }), hex: "C1010" }); g.units.i.cargo.ammo = 6 * rate; const n = E.enact(g, E.formGuards(g, { id: "i", n: 2 })); is([n.units.i.cargo.ammo, n.log[n.log.length - 1].lines.some((l) => /guards carried/.test(l))], [4 * rate, true]);
  });
  test("27.4: a raid on a convoy with a mixed load leaves no overloaded trucks", () => {
    const g = game(E.makeConvoy("i", "Convoy", { light: 0, medium: 2, heavy: 0 }, "C1010", "cw")), cap = E.REF.trucks.medium.cap; g.units.i.cargo = { ...E.noStock(), ammo: cap.ammo / 2, fuel: 1.5 * cap.fuel }; is(E.loadOf(g.units.i), 1, "full"); const n = E.enact(g, E.raidedBy(g, { what: "convoy", hex: "C1010", die: 1, truck: "medium", cargo: "" })); is([n.units.i.trucks.medium, loaded(n)], [1, true]);
  });
  test("50.17, 21.43: guns that break down leave no overloaded trucks", () => {
    const T = crusaders({ groups: [{ w: "cw|Crusader Mk.I", toe: 10 }], trucks: { light: 0, medium: 1, heavy: 0 } }); T.cargo = { ...E.noStock(), ammo: E.oneFire(T) + E.REF.trucks.medium.cap.ammo }; const g = game(T), p = plan(["t"], [{ n: 12, terrain: "rough" }, { hex: "C1014" }]), r = E.planMove(g, p), due = r.groups.filter((x) => x.due); is(due.length > 0, true);
    const n = E.commitMove(g, p, Object.fromEntries(due.map((x) => [x.key, x.parts[0].truck ? 11 : 66]))); is(n.units.t.groups[0].toe < 10, true, "some broke down"); is(E.loadOf(n.units.t) <= 1 + 1e-9, true);
    const B = crusaders({ groups: [{ w: "cw|Crusader Mk.I", toe: 10 }], trucks: { light: 0, medium: 2, heavy: 0 } }), cap = E.REF.trucks.medium.cap.fuel; B.cargo = { ...E.noStock(), ammo: E.oneFire(B), fuel: 2 * cap }; const g2 = game(B), m = E.commitMove(g2, p, Object.fromEntries(E.planMove(g2, p).groups.filter((x) => x.due).map((x) => [x.key, 66]))), k = m.units.t;
    is([k.trucks.medium < 2, k.groups[0].toe < 10, k.cargo.fuel], [true, true, k.trucks.medium * cap], "fuel stays as far as the trucks reach");
  });
  test("Attention finds broken and empty units", () => { const g = game(foot("i", 6, { coh: -26 })); has({ issues: E.attention(g) }, "\u221226 or worse"); has({ issues: E.attention(g) }, "no ammunition"); });

  /* ---- found in the combat review ---- */
  test("11.2: the enemy's half is another Combat Segment", () => { let g = armed(foot("i", 6)); g = doit(g, E.recordFight(g, fight({ use: { "i.0": 6 }, extra: 5 }))); g = doit(g, E.recordFight(g, fight({ role: "def", use: { "i.0": 6 }, extra: 5 }))); is([g.units.i.stage.own, g.units.i.stage.enemy, g.units.i.stage.seg], [5, 3, 3]); });
  test("15.56: a pinned defender keeps its size, morale and Cohesion, and takes the 3 DP", () => {
    const i = foot("i", 6, { coh: -6, morale: 2 }); i.stage.pin = true; i.stage.segBy = "def"; const g = armed(i), f = fight({ role: "def", extra: 300, foeSize: 1, myMoraleRoll: 33, foeMoraleRoll: 33, rollA: 66, rollD: 11 }), r = E.assault(g, f);
    is([r.mySize, r.basicMe, r.cohMe], [1, 2, -6]); is(r.col.shifts.map((x) => x.cite), ["15.56"]); is(r.D.pct >= 30, true); is(doit(g, E.recordFight(g, f)).units.i.coh, -9);
  });
  test("15.63: equally large units are averaged", () => { const r = E.assault(armed(foot("i", 6, { morale: 3, coh: -4 }), foot("j", 6, { morale: 1, coh: 0 })), fight({ use: { "i.0": 6, "j.0": 6 }, extra: 9 })); is([r.basicMe, r.cohMe], [2, -2]); });
  test("15.25: points in another assault count toward the half", () => { const g = armed(foot("i", 7)), p = (o) => E.assault(g, fight({ use: { "i.0": 3 }, extra: 5, ...o })).probe; is([p({}), p({ elsewhere: 1 })], [true, false]); });
  test("15.54: our guns that cannot defend", () => { const g = armed(guns({ groups: [{ w: 'cw|5.5" Gun/Howitzer', toe: 4 }] })), r = E.assault(g, fight({ role: "def", extra: 30, foeSize: 1, myMoraleRoll: 33, foeMoraleRoll: 33, rollA: 11 })); is(r.col.shifts.map((x) => x.cite), ["15.54"]); is(r.A.lost, 0); });
  test("15.15 and 15.29: no ammunition, and nobody committed", () => { const g = armed(foot("i", 6)), a = E.recordFight(g, fight({ role: "def", extra: 30 })); has(a, "retreats three hexes"); const n = doit(g, a); is([n.units.i.coh, n.units.i.stage.enemy], [-3, 0]); g.stocks.C1010.ammo = 0; has(E.recordFight(g, fight({ role: "def", use: { "i.0": 6 }, extra: 30 })), "surrender"); });
  test("15.55: a regiment printed as one counter is a brigade", () => { const k = find((u) => u.code === "it:m"), u = unit("m", k, { groups: [{ w: null, toe: 10 }] }); is(E.sizeOf(armed(u), [{ u, used: 10 }]).sp, 2); is(E.sizeOf(armed(u), [{ u, used: 3 }]).sp, 1); });
  test("9.26: a two-battalion regiment, and the 5th Light with its only regiment", () => {
    const by = (t, f = () => true) => find((u) => u.name.includes(t) && f(u)), div = by("5th Light Panzer Div HQ"), reg = by("5th Panzer Regt HQ"), bn = Object.keys(E.REF.units).filter((k) => E.REF.units[k].parent === reg);
    const g = armed(unit("d", div), unit("r", reg, { parent: "d" }), unit("x", bn[0], { parent: "r" }), unit("y", bn[1], { parent: "r" })), n = (id) => g.units[id].max || E.toeOf(g.units[id]);
    is(E.sizeOf(g, [{ u: g.units.x, used: n("x") }, { u: g.units.y, used: 1 }]).sp, 5); g.units.r.parent = null; is(E.sizeOf(g, [{ u: g.units.x, used: n("x") }, { u: g.units.y, used: 1 }]).sp, 2); is(E.sizeOf(g, [{ u: g.units.x, used: n("x") }]).sp, 1);
  });
  test("15.93: a Probe is never Engaged", () => { const c = E.assaultColumns.findIndex((x) => x.a.eng.includes(10)); is(c >= 0, true); for (let e = 0; e < 60; e += 3) { const r = E.assault(armed(foot("i", 6)), fight({ use: { "i.0": 6 }, probe: true, extra: e, myMoraleRoll: 33, foeMoraleRoll: 33, rollA: 55 })); is(r.A.engaged, false); } });
  test("12.33: heavy barrages shift from the last column", () => { const g = armed(guns({ groups: [{ w: "cw|25-pounder Gun", toe: 40 }] })); is(E.barrageLabel(E.barrage(g, fight({ kind: "barrage", fort: 2, use: { "a.0": 27 } })).col), "13\u201314"); });
  test("12.14: Italian guns in two hexes may not combine", () => { const o = (hex) => ({ nat: "Italian", side: "ax", hex, groups: [{ w: "it|75/27 Gun", toe: 9 }] }), g = armed(guns(o("C1010")), unit("b", TWO5, o("C1011"))); g.stocks.C1011 = { ammo: 99, fuel: 0, stores: 0, water: 0 }; has(E.recordFight(g, fight({ kind: "barrage", hexes: { C1010: true, C1011: true }, use: { "a.0": 9, "b.0": 9 } })), "same hex"); });
  test("14.26: points that fired anti-armor may not also assault", () => { let g = armed(crusaders()); g = doit(g, E.recordFight(g, fight({ kind: "armor", use: { "t.0": 10 } }))); has(E.recordFight(g, fight({ use: { "t.0": 10 }, extra: 5 })), "already used 10"); });
  test("53.25: a rail shipment leaves the rest of a carried load marked", () => { let g = stocked({ fuel: 100 }); g.places.C1012 = { dump: "real" }; g.fresh = { C1010: [{ s: "fuel", n: 100, cp: 22, cap: 30 }] }; g = doit(g, E.railMove(g, { from: "C1010", to: "C1012", s: "fuel", n: 50, dir: "east" })); is([g.stocks.C1010.fuel, g.fresh.C1010.filter((x) => x.n > 0).map((x) => x.n)], [50, [50]]); });
  test("49.14: half-full tanks split evenly", () => { let g = stocked({}, convoy({ medium: 10 }, { fuel: 30 })); g = doit(g, E.reassign(g, { from: "k", to: "new", trucks: { medium: 5 } })); is(Object.values(g.units).map((u) => u.fuel), [15, 15]); });
  test("31.0: with Rommel in Germany the Axis rating is 3", () => { is(E.initiative(21, { rommel: true, away: true }).ax, 3); });
  test("Undo of a stage end brings its ticks back", () => { let g = game(foot("i", 6)); const id = (x) => E.steps(x).find((y) => y.step === "V.A").id; g = E.tick(g, id(g), true); g = E.endStage(g); g = E.tick(g, id(g), true); g = E.undo(g); is(E.steps(g).find((y) => y.step === "V.A").done, true); });

  /* ---- found when the combat fixes were reviewed ---- */
  const ref = (t) => find((u) => u.name.includes(t)), under = (hq) => Object.keys(E.REF.units).filter((k) => E.REF.units[k].parent === hq);
  const sized = (g, ids) => E.sizeOf(g, ids.map((i) => ({ u: g.units[i], used: g.units[i].max || E.toeOf(g.units[i]) })));
  test("14.26: points used at no CP cost do not carry into the other half", () => {
    let g = armed(foot("i", 6)); g.units.i.stage.shot = { 0: 6 }; g.units.i.stage.segBy = "def";
    g = doit(g, E.recordFight(g, fight({ use: { "i.0": 3 }, extra: 5 }))); is(g.units.i.stage.shot, { 0: 3 });
    is(E.recordFight(g, fight({ use: { "i.0": 3 }, extra: 5 })).issues.some((x) => x.text.includes("already used")), false);
  });
  test("9.26: one brigade of a division is a shell, whatever is inside it", () => {
    const div = ref("15th Panzer Div HQ"), bde = ref("15th Schutzen Bde HQ"), us = [unit("d", div), unit("b", bde, { parent: "d" })], ids = [];
    for (const [i, r] of under(bde).entries()) { us.push(unit(`r${i}`, r, { parent: "b" })); for (const [j, k] of under(r).entries()) { us.push(unit(`x${i}${j}`, k, { parent: `r${i}` })); ids.push(`x${i}${j}`); } }
    is(ids.length, 4); is(sized(armed(...us), ids).sp, 3);
  });
  test("19.31: Support Groups, the Motor Brigade Group and battle groups", () => {
    const make = (hq, names, gt) => { const g = armed(unit("h", ref(hq)), ...names.map((n, i) => unit(`x${i}`, ref(n), { parent: "h" }))); g.gt = gt; return sized(g, names.map((_, i) => `x${i}`)).sp; }, seven = ["1st KRRC", "2nd Rifle Brigade", "3rd Ryl Horse Arty"];
    is([make("7th Support Group HQ", seven, 5), make("7th Support Group HQ", [...seven, "4th Ryl Horse Arty"], 5), make("7th Support Group HQ", seven, 40)], [1, 2, 2]);
    is([make("18th Aus Infantry Bde HQ", ["2/9 Aus", "2/10 Aus"], 40), make("7th Motor Bde HQ", seven.slice(0, 2), 80), make("7th Motor Bde HQ", seven, 80)], [1, 1, 2]);
  });
  test("15.55: a division of battalions without brigades is a shell", () => { const us = [0, 1, 2].map((i) => foot(`x${i}`, 6, { parent: "d" })); is(sized(armed(unit("d", ref("51st Infantry Div HQ")), ...us), ["x0", "x1", "x2"]).sp, 3); });
  test("9.12: a headquarters alone is no battalion", () => { const g = armed(unit("d", ref("17th Pavia Div HQ")), foot("i", 6)); is(sized(g, ["d"]).sp, 0); is(sized(g, ["d", "i"]).units.map((u) => u.id), ["i"]); });
  test("49.14: moving every truck moves all the fuel", () => { for (let f = 1; f <= 78; f++) { const all = { light: 3, medium: 4, heavy: 5 }; let g = stocked({}, convoy(all, { fuel: f }), Object.assign(convoy({ light: 1 }, { fuel: 0 }), { id: "z", name: "Z" })); g = doit(g, E.reassign(g, { from: "k", to: "z", trucks: all })); is([g.units.k ? g.units.k.fuel : 0, g.units.z.fuel], [0, f]); } });
  test("15.87: guns that cannot defend still take the Disorganization", () => { let g = armed(guns({ groups: [{ w: 'cw|5.5" Gun/Howitzer', toe: 4 }] })); g = doit(g, E.recordFight(g, fight({ role: "def", extra: 300, foeSize: 1, myMoraleRoll: 33, foeMoraleRoll: 33, rollA: 11, rollD: 11 }))); is(g.units.a.coh, -3); });

  /* ---- repair, towing and Reserve ---- */
  const mark = (g, o) => { g.markers.push({ id: ++g.seq, hex: "C1010", what: "Crusader Mk.I", w: "cw|Crusader Mk.I", nat: "cw", n: 10, from: "T", side: "cw", gt: 39, ops: 1, ...o }); return g; };
  const lot = (t, o) => ({ what: `${t} trucks`, truck: t, w: undefined, ...o });
  const depot = (kind, o, ...us) => { const g = mark(stocked({ fuel: 100, stores: 100 }, ...(us.length ? us : [foot("i", 6)])), o); if (kind) g.places.C1010 = { repair: kind }; return g; };
  const fix = (g, o) => E.recordRepair(g, { hex: "C1010", key: E.repairGroups(g, "C1010")[0].key, where: "field", ...o });
  const left = (g) => g.markers.reduce((t, m) => t + m.n, 0), rps = (g) => Object.values(g.units).filter((u) => u.rp);
  test("22.26: field repair of ten tanks by die roll", () => { const r = E.repairPlan(depot(), { hex: "C1010", key: "down|cw|Crusader Mk.I|cw", where: "field" }); is(r.rolls.map((x) => x.fixed), [3, 1, 1, 1, 0, 0]); is(r.cost, { fuel: 10, stores: 0 }); near(r.expected, 1); });
  test("22.25: a single point ignores 10%", () => { is(E.repairPlan(depot("", { n: 1 }), { hex: "C1010", key: "down|cw|Crusader Mk.I|cw", where: "field" }).rolls.map((x) => x.fixed), [1, 0, 0, 0, 0, 0]); });
  test("22.35: temporary and major facilities", () => {
    const roll = (kind, o) => E.repairPlan(depot(kind), { hex: "C1010", key: "down|cw|Crusader Mk.I|cw", where: kind, ...o });
    is(roll("temp").rolls.map((x) => x.fixed), [5, 4, 3, 3, 1, 1]); is(roll("major").rolls.map((x) => x.fixed), [8, 5, 5, 5, 4, 4]); is(roll("major", { n: 4 }).cost, { fuel: 4, stores: 4 });
  });
  test("Recording a repair pays, returns points and bars a second try", () => {
    let g = depot(); g = doit(g, fix(g, { die: 1 })); is([g.stocks.C1010.fuel, left(g), rps(g).map((u) => [u.cls, u.groups[0].toe, u.morale])], [90, 7, [["tank", 3, -3]]]);
    is(fix(g, { die: 1 }).blocked, true); g = E.endStage(g); is(fix(g, { die: 1 }).blocked, false); is(left(E.undo(E.undo(g))), 10);
  });
  test("22.23: trucks in the field, by size", () => {
    const g = depot("", lot("light", { n: 3, cargo: { fuel: 30 } })); mark(g, lot("heavy", { n: 2 })); const a = fix(g, { die: 1, pick: "light" }), b = fix(g, { die: 1, pick: "heavy" }), c = fix(g, { die: 2, pick: "medium" });
    const k = (x) => { const u = Object.values(doit(g, x).units).find((y) => y.fixed); return [u.trucks, u.cargo.fuel]; };
    is(k(a), [{ light: 2, medium: 0, heavy: 0 }, 20]); is(k(b)[0], { light: 0, medium: 0, heavy: 1 }); is(k(c)[0], { light: 1, medium: 0, heavy: 0 }); is(g.stocks.C1010.fuel - doit(g, a).stocks.C1010.fuel, 0);
  });
  test("22.13: no field repair in a sandstorm or an enemy-controlled hex", () => { const g = depot(); has(fix(g, { die: 1, zoc: true }), "enemy-controlled"); g.weather = weather("sandstorm", ["C"]); has(fix(g, { die: 1 }), "sandstorm"); const m = depot("major"); m.weather = weather("sandstorm", ["C"]); is(fix(m, { die: 1, where: "major", zoc: true }).legal, true); });
  test("22.44: destroyed tanks, one die each", () => {
    let g = depot("major", { n: 3, dead: true }); is(fix(g, { where: "major", dice: [1, 6] }).blocked, true);
    g = doit(g, fix(g, { where: "major", dice: [1, 4, 6] })); is([left(g), rps(g)[0].groups[0].toe, g.stocks.C1010.fuel, g.stocks.C1010.stores], [1, 1, 94, 94]);
    const t = depot("temp", { n: 1, dead: true }); is(E.repairPlan(t, { hex: "C1010", key: E.repairGroups(t, "C1010")[0].key, where: "temp" }).rolls.map((x) => [x.fixed, x.junk]), [[1, 0], [0, 0], [0, 0], [0, 0], [0, 1], [0, 1]]);
  });
  test("22.6: a squadron helps in the field, unless it towed", () => {
    let g = depot("", { dead: true, n: 1 }); is(fix(g, { dice: [1] }).legal, false); g = doit(g, E.addSquad(g, { name: "TDS", hex: "C1010" })); is(fix(g, { dice: [1] }).legal, true);
    const h = doit(depot(), E.addSquad(depot(), { name: "TDS", hex: "C1010" })); is(E.repairPlan(h, { hex: "C1010", key: E.repairGroups(h, "C1010")[0].key, where: "field" }).rolls.map((x) => x.fixed), [3, 3, 1, 1, 1, 0]);
    const s = Object.values(h.units).find((u) => u.cls === "squad"), m = h.markers[0], t = doit(h, E.tow(h, { lots: { [m.id]: 3 }, how: "squad", squad: s.id, steps: [step({ n: 2, hex: "C1012" })] }));
    is([t.units[s.id].hex, left(t), t.markers.map((x) => [x.hex, x.n])], ["C1012", 10, [["C1010", 7], ["C1012", 3]]]); has(E.tow(h, { lots: { [m.id]: 4 }, how: "squad", squad: s.id, steps: [step({ hex: "C1011" })] }), "at most three");
    is(E.squadBar(t, t.units[s.id]).length > 0, true); is(E.profile(s).cpa, 25);
  });
  test("21.63: towing goes 10 CP at medium truck costs", () => {
    const g = depot("", { n: 4 }), id = g.markers[0].id, go = (n, o = {}) => E.tow(g, { lots: { [id]: 4 }, steps: [step({ n, hex: "C1015" })], ...o }), one = go(1).cp; is(go(Math.floor(10 / one)).legal, true); is(go(Math.floor(10 / one) + 1).legal, false);
    const t = doit(g, go(1)); is(t.markers[0].towed, "40/1"); is(fix({ ...t, markers: t.markers.map((m) => ({ ...m, hex: "C1010" })) }, { die: 1 }).blocked, true); is(go(4, { how: "capture" }).legal, false); is(E.tow(g, { lots: { [id]: 5 }, steps: [step({ hex: "C1011" })] }).blocked, true);
  });
  test("21.66: vehicles worked on may not be towed", () => { let g = depot(); g = doit(g, fix(g, { die: 6 })); has(E.tow(g, { lots: { [g.markers[0].id]: 1 }, steps: [step({ hex: "C1011" })] }), "worked on"); });
  test("20.48: repaired points join a unit", () => {
    let g = depot("", {}, crusaders({ hex: "C1010", max: 13 })); g.units.t.groups[0].toe = 10; g = doit(g, fix(g, { die: 1 })); const from = rps(g)[0].id;
    has(E.absorb(g, { from, to: "t", n: 4 }), "There are 3"); g = doit(g, E.absorb(g, { from, to: "t", n: 3 })); is([E.toeOf(g.units.t), g.units.t.stage.own, rps(g).length], [13, 1.5, 0]);
  });
  test("14.5: our tanks lost in a fight leave a destroyed marker", () => { let g = armed(crusaders()); g = doit(g, E.recordFight(g, fight({ kind: "armor", role: "def", use: { "t.0": 10 }, lose: { "t.0": 2 } }))); is(g.markers.map((m) => [m.what, m.n, !!m.dead, m.w]), [["Crusader Mk.I", 2, true, "cw|Crusader Mk.I"]]); });
  test("18.22: Reserve I moves one hex, Reserve II none", () => {
    let g = game(foot("i", 6), foot("j", 6)); g = doit(g, E.designate(g, ["i", "j"])); is([g.units.i.stage.reserve, g.units.i.stage.own], ["I", 0]);
    is(illegal(E.planMove(g, plan(["i"], [{ n: 1 }]))), []); has(E.planMove(g, plan(["i"], [{ n: 2 }])), "only one hex");
    g = doit(g, E.releaseReserves(g, ["i"])); is([g.units.i.flags.release, g.units.j.stage.reserve], ["I", "II"]); has(E.planMove(g, plan(["j"], [{ n: 1 }])), "may not move until released");
    has(E.planMove(g, plan(["i"], [{ n: 4 }])), "Released from Reserve"); is(E.planMove(g, plan(["i"], [{ n: 6 }])).legal, false);
    g = doit(g, E.releaseReserves(g, [], true)); is(g.units.i.stage.freed, true); g = doit(g, E.releaseReserves(g, ["j"])); is(g.units.j.flags.release, "II"); is(g.units.i.stage.freed, false); is(illegal(E.planMove(g, plan(["j"], [{ n: 2 }]))).length, 0); is(illegal(E.planMove(g, plan(["j"], [{ n: 3 }]))).length > 0, true);
    g = E.endStage(g); is([g.units.j.flags.release, g.units.j.stage.reserve == null], ["none", true]);
  });
  test("18.23: a released unit makes one assault", () => { let g = armed(foot("i", 6)); g.units.i.flags.release = "I"; const f = () => fight({ use: { "i.0": 3 }, extra: 5 }); g = doit(g, E.recordFight(g, f())); is(g.units.i.stage.assaults, 1); has(E.recordFight(g, f()), "one assault"); });
  test("Old markers are still understood", () => { is([{ what: "medium trucks", side: "ax" }, { what: "Crusader Mk.I", side: "cw" }, { what: "Recce", side: "cw" }].map((m) => { const i = E.markerInfo(m); return [i.cat, i.nat, i.dead]; }), [["truck", "", false], ["tank", "cw", false], ["recce", "cw", false]]); });

  /* ---- found when repair and Reserve were reviewed ---- */
  test("22.25: one die covers a type in a hex", () => { let g = depot("major"); g = doit(g, fix(g, { where: "major", n: 1, die: 6 })); has(fix(g, { where: "major", n: 1, die: 6 }), "already rolled"); g = E.endStage(g); is(fix(g, { where: "major", die: 6 }).legal, true); is(E.undo(E.undo(g)).mend === undefined, true); });
  test("22.65: tanks towed by others still count for a squadron, and an attached one is detached", () => {
    let g = depot("", {}, unit("d", ref("51st Infantry Div HQ"))); g = doit(g, E.addSquad(g, { name: "TDS", hex: "C1010" })); const id = Object.values(g.units).find((u) => u.cls === "squad").id; g.units[id].parent = "d"; g.markers[0].towed = "40/1"; g.markers[0].towCp = 2;
    const go = (n) => E.tow(g, { lots: { [g.markers[0].id]: n }, how: "squad", squad: id, steps: [step({ hex: "C1011" })] }); has(go(10), "at most three"); g = doit(g, go(3)); is([g.units[id].parent, E.topOf(g, g.units[id]).hex, g.units[id].stage.towN], [null, "C1011", 3]);
    const m = g.markers.find((x) => x.hex === "C1011"); is(E.tow(g, { lots: { [m.id]: 3 }, how: "squad", squad: id, steps: [step({ hex: "C1012" })] }).legal, true);
  });
  test("22.62: one squadron helps, the other may tow", () => { let g = depot(); for (const name of ["A", "B"]) g = doit(g, E.addSquad(g, { name, hex: "C1010" })); g = doit(g, fix(g, { n: 5, die: 6 })); is(Object.values(g.units).filter((u) => u.cls === "squad").map((u) => !!u.stage.helped), [true, false]); });
  test("20.42: Replacement Points over their CPA count as Cohesion -26", () => { let g = depot(); g = doit(g, fix(g, { die: 1 })); const id = rps(g)[0].id; is(E.spendCp(g, [id], 25, "enemy", "x").units[id].coh, 0); g = E.spendCp(g, [id], 30, "enemy", "x"); is(g.units[id].coh, -26); is(E.spendCp(g, [id], 3, "enemy", "x").units[id].coh, -26); });
  test("Joining a unit passes on trucks, cargo and fuel", () => {
    let g = depot("", {}, crusaders()); g.units.t.groups[0].toe = 5; g.units.t.fuel = 0; g = doit(g, fix(g, { die: 1 })); const u = rps(g)[0]; u.trucks.medium = 2; u.cargo.fuel = 40; u.fuel = 7; const n = g.units.t.trucks.medium;
    g = doit(g, E.absorb(g, { from: u.id, to: "t", n: 3 })); is([g.units.t.trucks.medium - n, g.units.t.cargo.fuel, g.units.t.fuel], [2, 40, 7]);
  });
  test("20.3: armored recce points and Armored Car units", () => {
    const k = (c) => find((u) => u.code === c), car = unit("c", k("cw:hh")); car.groups[0].toe = 3; let g = depot("", { what: "Recce", w: undefined, code: "cw:hh", n: 10 }, car); g.places.C1010 = { repair: "major" }; g = doit(g, fix(g, { where: "major", die: 1 }));
    const from = rps(g)[0].id; is(E.absorb(g, { from, to: "c", n: 3, two: true }).blocked, true); g = doit(g, E.absorb(g, { from, to: "c", n: 4, two: true })); is([E.toeOf(g.units.c), E.toeOf(g.units[from]), g.units.c.stage.own], [5, 4, 1]);
  });
  test("18.22: the free-hex house rule", () => { let g = game(foot("i", 6)); g = doit(g, E.designate(g, ["i"])); const cp = () => E.planMove(g, plan(["i"], [{ n: 1 }])).total; is(cp(), 2); g.rulings.reserveHex = "free"; is(cp(), 0); });
  test("18.13: two releases in one segment, and the end of the free move", () => {
    let g = game(foot("i", 6), foot("j", 6), foot("k", 6)); g = doit(g, E.designate(g, ["i", "j", "k"])); g = doit(g, E.releaseReserves(g, ["i"])); g = doit(g, E.releaseReserves(g, ["j"])); is([g.units.i.stage.freed, g.units.j.flags.release, g.units.k.stage.reserve], ["next", "I", "II"]);
    g = doit(g, E.releaseReserves(g, [], true)); is([g.units.i.stage.freed, g.units.k.stage.wasI == null], [true, true]); g = doit(g, E.releaseReserves(g, ["k"], true)); is([g.units.i.stage.freed, g.units.k.flags.release, g.units.k.stage.freed], [false, "II", true]);
  });
  test("14.51: only tanks leave destroyed markers, and those still need towing", () => { const g = stocked({}); has(E.addMarker(g, { hex: "C1010", type: "truck:medium", n: 2, dead: true }), "Only tanks"); is(E.repairable(depot("", { n: 3, dead: true })), 3); });
  test("An old Autoblinda marker keeps its type", () => { is(E.markerInfo({ what: "Autoblinda 41", side: "ax" }).nat, "it"); });
  test("A tow line without hexes keeps the costs in place", () => { const g = depot(), id = g.markers[0].id; is(E.tow(g, { lots: { [id]: 1 }, steps: [step({ n: 0 }), step({ n: 2, hex: "C1012" })] }).costs, [null, 4]); is(E.tow(g, { lots: { [id]: 1 }, steps: [step({ n: 1 }), step({ n: 0, hex: "C1012" })] }).blocked, true); });

  test("20.42: fresh points stay apart from a pool that went over its CPA", () => { let g = depot("major"); g = doit(g, fix(g, { where: "major", n: 4, die: 1 })); g = E.spendCp(g, [rps(g)[0].id], 30, "enemy", "x"); g = E.endStage(g); g = doit(g, fix(g, { where: "major", n: 4, die: 1 })); is(rps(g).map((u) => u.coh), [-26, 0]); });
  test("49.14: two-for-one joining keeps only the fuel that fits", () => {
    const car = unit("c", find((u) => u.code === "cw:hh")); car.groups[0].toe = 1; let g = depot("major", { what: "Recce", w: undefined, code: "cw:hh", n: 8 }, car); g = doit(g, fix(g, { where: "major", die: 1 })); const u = rps(g)[0]; u.fuel = E.tankCapacity(u, g.rulings); g.units.c.fuel = E.tankCapacity(g.units.c, g.rulings);
    g = doit(g, E.absorb(g, { from: u.id, to: "c", n: 4, two: true })); is(g.units.c.fuel, E.tankCapacity(g.units.c, g.rulings));
  });
  test("A number left over from a facility does not block field repair", () => { is(fix(depot("", lot("light", { n: 3 })), { n: 5, die: 1 }).blocked, false); });

  /* ---- Replacement Points and training ---- */
  const CAIRO = "E1830", P = E.REF.production, at = (gt, ops = 1, side = "cw") => { const g = game(); g.gt = gt; g.ops = ops; g.side = side; return g; };
  const order = (g, item, n, gt) => E.planItem(g, { item, n, gt }), no = (a, t) => { is(a.legal, false, "legal"); if (t) has(a, t); };
  const put = (g, type, n, where = CAIRO, trained = false) => doit(g, E.addPoints(g, { type, n, where, trained }));
  test("20.72: the Commonwealth plans one month ahead", () => {
    const start = [30, 31, 32, 33, 34, 35].find(E.monthStarts), from = E.nextMonth(start);
    is(from - start, 4); is(order(at(start), "cw:25-pounder Gun", 1, from).legal, true); no(order(at(start), "cw:25-pounder Gun", 1, start + 1), "one month ahead"); no(order(at(start + 1), "cw:25-pounder Gun", 1, from), "first Game-Turn");
  });
  test("20.63: the Axis plans two turns ahead, French guns excepted", () => { const g = at(45, 1, "ax"); no(order(g, "de:PzIIIH", 1, 46), "at least 2"); is(order(g, "it:149mm Vichy French", 1, 45).issues.some((i) => i.cite === "20.63"), false); });
  test("20.61: the pool holds its limit for each period and in all", () => {
    const k = Object.keys(P.items).find((x) => P.items[x].periods && P.items[x].periods[0].per === "turn" && P.items[x].side === "ax" && P.items[x].periods[0].max < 50), x = P.items[k], per = x.periods[0], g = at(Math.max(1, per.from), 1, "ax");
    is(order(g, k, per.max, g.gt + 2).legal, true, "at the limit"); no(order(g, k, per.max + 1, g.gt + 2), "At most"); const h = doit(g, order(g, k, per.max, g.gt + 2)); no(order(h, k, 1, h.gt + 3), "already are");
    is(E.poolLeft(h, k, h.gt).now, 0); is(E.replacements(E.undo(h)).plans.length, 0);
    const b = doit(g, E.setBefore(g, k, per.n - 1)); is(E.poolLeft(b, k, b.gt).now, 1);
  });
  test("20.66: Italian infantry, 100 through GT 24 and 1200 in all", () => {
    const g = at(20, 1, "ax"), h = doit(g, E.setBefore(g, "it:infantry", 90)); is(E.poolLeft(h, "it:infantry", 20).all, 10); is(E.poolLeft(h, "it:infantry", 30).all, P.items["it:infantry"].periods.reduce((t, p) => t + (p.n || 0), 0) - 90);
  });
  test("20.73: production dice", () => {
    const s = [40, 41, 42, 43].find(E.monthStarts), gt = E.nextMonth(s), g = at(s), dice = { gt, light: 1, medium: 6, heavy: 3, inf1: 3, inf2: 4 }, a = E.rollProduction(g, dice), h = doit(g, a), col = (t) => t.find((c) => gt >= c.from && gt <= c.to).by;
    const want = [["cw:light", col(P.trucks)[1].light], ["cw:medium", col(P.trucks)[6].medium], ["cw:heavy", col(P.trucks)[3].heavy], ["cw:infantry", col(P.infantry)[7]]].filter((x) => x[1]);
    is(E.replacements(h).plans.map((p) => [p.item, p.n]), want); no(E.rollProduction(h, dice), "already rolled"); no(E.dropPlan(h, E.replacements(h).plans[0].id, false), "cannot be cancelled");
  });
  const landing = (list, gt = 50) => { const g = at(gt); g.replace = { plans: list.map(([item, n], i) => ({ id: 900 + i, item, n, gt, at: gt, got: 0, lost: 0 })), rolled: {}, before: {}, extra: [] }; return g; };
  test("20.74: a turn's points spread evenly over three stages", () => {
    let g = landing([["cw:infantry", 10]]), got = [];
    for (let i = 0; i < 3; i++) { const m = E.shareNow(g).max; got.push(m); no(E.receive(g, { where: CAIRO, amounts: { 900: m + 1 } })); g = doit(g, E.receive(g, { where: CAIRO, amounts: { 900: m } })); is(E.shareNow(g).max, 0, "more now"); g = E.endStage(g); }
    is(got, [4, 3, 3]);
  });
  test("20.76, 20.78: where Commonwealth points land", () => {
    const g = landing([["cw:light", 12], ["cw:infantry", 9]]); no(E.receive(g, { where: "C4807", amounts: { 900: 1 } }), "Cairo or Alexandria"); no(E.receive(g, { where: "E3613", amounts: { 900: 4 } }), "quarter"); is(E.receive(g, { where: "E3613", amounts: { 900: 3 } }).legal, true);
    const h = doit(g, E.receive(g, { where: CAIRO, amounts: { 901: 1 } })); no(E.receive(h, { where: "E3613", amounts: { 901: 1 } }), "same city");
  });
  test("4.43: the Tiger Convoy", () => { let g = at(32, 3); is(E.extras(g).length, 1); g = doit(g, E.receiveExtra(g, { name: "Tiger Convoy", where: "E3613" })); is(rps(g).map((u) => [u.cls, E.toeOf(u), u.train]), [["tank", 47, { done: 0, need: 6 }]]); is(E.extras(g).length, 0); is(E.extras(at(32, 2)).length, 0); });
  test("20.43: infantry points train three stages, the arrival stage included", () => {
    let g = at(50); g.rulings.trainReady = "later"; g.units.i = unit("i", INF8, { hex: CAIRO, morale: E.REF.units[INF8].morale }); g = put(g, "cw:infantry", 6); const id = rps(g)[0].id;
    is(!!g.units[id].stage.train, true, "starts at once"); is(g.units.i.stage.teach, true); g = E.endStage(g); is(g.units[id].train.done, 1);
    for (let i = 0; i < 2; i++) { g = doit(g, E.train(g, [id])); g = E.endStage(g); } is(g.units[id].train.done, 3); no(E.absorb(g, { from: id, to: "i", n: 2 }), "finishes training"); g = E.endStage(g); is(g.units[id].train, undefined); is(E.notReady(g, g.units[id]), "");
  });
  test("5.2, 20.49: trained points join in the very next stage", () => {
    let g = at(50); g.units.i = unit("i", INF8, { hex: CAIRO, morale: E.REF.units[INF8].morale }); g = put(g, "cw:infantry", 6); const id = rps(g)[0].id; g = E.endStage(g); g = E.endStage(doit(g, E.train(g, [id]))); is(!!E.notReady(g, g.units[id]), true); g = E.endStage(doit(g, E.train(g, [id]))); is([g.gt, g.ops, E.notReady(g, g.units[id])], [51, 1, ""]);
  });
  test("17.33: spent CP and a missing instructor stop training", () => {
    let g = at(50); g = put(g, "cw:infantry", 5); const id = rps(g)[0].id; is(g.units[id].stage.train, undefined); no(E.train(g, [id]), "instructor");
    g.units.i = unit("i", INF8, { hex: CAIRO }); is(E.train(g, [id]).legal, true); g = doit(g, E.train(g, [id])); g.units[id].stage.enemy = 1; is(E.endStage(g).units[id].train.done, 0);
    g.units[id].stage.enemy = 0; g.units.i.hex = "C1010"; is(E.endStage(g).units[id].train.done, 0); g.units.i.hex = CAIRO; is(E.endStage(g).units[id].train.done, 1);
    const far = put(at(50), "cw:infantry", 5, "C4807"); no(E.train(far, [rps(far)[0].id]), "training area");
    is(illegal(E.planMove(g, plan([id], [{ hex: "E1831" }]))).length > 0, true, "may not move");
  });
  test("20.43: guns need one stage and no instructor", () => { let g = put(at(50), "cw:25-pounder Gun", 3); const id = rps(g)[0].id; is(!!g.units[id].stage.train, true); const l = E.clone(g); l.rulings.trainReady = "later"; is(E.endStage(l).units[id].train.done, 1); is(E.notReady(E.endStage(g), E.endStage(g).units[id]), ""); });
  test("17.3: six stages raise Basic Morale by one", () => {
    const key = find((u) => u.moraleUntrained === -1 && u.morale === 1 && u.code && E.REF.codes[u.code].cls === "infantry"), teacher = find((u) => u.moraleUntrained == null && u.code && E.REF.codes[u.code].cls === "infantry" && u.side === "cw" && u.max >= 5);
    let g = at(50); g.units.a = E.untrain(unit("a", key, { hex: CAIRO, coh: -10 })); g.units.b = unit("b", teacher, { hex: CAIRO, coh: -10 }); is(g.units.a.morale, -1); is(E.stagesLeft(g.units.a), 12);
    for (let i = 0; i < 6; i++) { g = doit(g, E.train(g, ["a"])); g = E.endStage(g); } is([g.units.a.morale, g.units.a.coh, g.units.b.coh, E.stagesLeft(g.units.a)], [0, -10, -10, 6]);
    g.units.b.groups[0].toe = 1; no(E.train(g, ["a"]), "instructor");
    const ax = Object.assign(unit("x", find((u) => u.side === "ax" && u.code)), { side: "ax" }); is(E.needsTraining(ax), false);
  });
  test("20.3: Infantry points for one TOE point", () => {
    const r = (name) => { const x = E.infantryRate(unit("u", find((u) => u.name.includes(name)))); return [x.n, !!x.gun]; };
    is([r("2nd Cheshire MG"), r("7th Bersaglieri Regt HQ"), r("8th Bersaglieri Mitrg"), r("40th Heavy Wpns"), r("2nd Machinegewehr")], [[2, false], [2, false], [2, false], [1, true], [2, false]]);
  });
  test("20.3: two points make one machinegun TOE point", () => {
    let g = put(at(50), "cw:infantry", 5, "C1010", true); g.units.m = unit("m", INF8, { groups: [{ w: null, toe: 1 }] }); const id = rps(g)[0].id; is(E.absorb(g, { from: id, to: "m", n: 3 }).blocked, true); no(E.absorb(g, { from: id, to: "m", n: 2, rate: null, group: 0 }).legal ? { legal: false, issues: [] } : { legal: true });
    g = doit(g, E.absorb(g, { from: id, to: "m", n: 4 })); is([E.toeOf(g.units.m), E.toeOf(g.units[id]), g.units.m.stage.own], [3, 1, 1]);
  });
  test("20.3: Heavy Weapons use a gun point too", () => {
    let g = at(50, 1, "ax"); g.units.h = Object.assign(unit("h", find((u) => u.name.includes("40th Heavy Wpns")), { groups: [{ w: null, toe: 1 }] }), { side: "ax" }); g = put(g, "it:infantry", 4, "C1010", true); const i = rps(g)[0].id; no(E.absorb(g, { from: i, to: "h", n: 2 }), "gun point");
    g = put(g, "it:65/17 Gun", 3, "C1010", true); const k = rps(g).find((u) => u.cls !== "infantry").id; g = doit(g, E.absorb(g, { from: i, to: "h", n: 2, gun: `${k}:0` })); is([E.toeOf(g.units.h), E.toeOf(g.units[i]), E.toeOf(g.units[k])], [3, 2, 1]);
  });
  test("20.77: infantry upgrades all at once from GT 87", () => {
    let g = put(at(86), "cw:infantry", 6, "C1010"); g.units.i = unit("i", INF10); const id = rps(g)[0].id, up = (x) => E.upgrade(x, { from: id, to: "i" }); no(up(g), "Not before"); g.gt = 87; is(up(g).legal, true); g = doit(g, up(g)); is([g.units.i.up, E.toeOf(g.units.i), g.units[id], E.canUpgrade(g.units.i)], [true, 6, undefined, ""]);
    is(E.upgraded(g.units.i, g.units.i.groups[0], { off: 1, def: 2 }), { off: 2, def: 2 });
  });
  test("Both books agree on upgraded units once the difference is called out", () => {
    const g = at(40); g.units.r = { ...unit("r", find((u) => u.code === "cw:rr")), hex: "C1010", up: true }; const n = Math.floor(E.toeOf(g.units.r)), f = { ...E.newFight(), kind: "armor", role: "att", dir: "out", hexes: { C1010: true }, use: { "r.0": n } }, extra = E.beyond(g, f), foe = at(40, 1, "ax"); is(extra > 0, true);
    const d = { ...E.newFight(), kind: "armor", role: "def", dir: "in", hexes: { C1011: true }, foe: [{ k: "cw:rr", toe: n }] }; is([E.armor(foe, d).raw === E.armor(g, f).raw, E.armor(foe, { ...d, extra }).raw === E.armor(g, f).raw], [false, true]); g.units.r.up = false; is(E.beyond(g, f), 0);
  });
  test("20.5: a light tank gives a recce unit Anti-Armor", () => {
    let g = put(at(40), "cw:Stuart M3", 2, "C1010", true); g.units.r = unit("r", find((u) => u.code === "cw:rr")); const id = rps(g)[0].id, was = E.toeOf(g.units.r); g = doit(g, E.upgrade(g, { from: id, to: "r" })); is([g.units.r.up, E.toeOf(g.units[id]), E.toeOf(g.units.r) >= was], [true, 1, true]);
    is(E.canUpgrade(unit("q", find((u) => u.name === "44th Recce Regt"))), ""); is(E.canUpgrade(unit("q", find((u) => u.name === "11th Hussars"))), "recce");
  });
  test("17.35: points without an instructor are called out", () => {
    let g = put(at(50), "cw:infantry", 6, "E1829"); const see = (n) => /want of an instructor/.test(JSON.stringify(E.attention(n))); is([see(g), E.replaceDue(g).idle.length], [true, 0]); const r = { ...g, rulings: { ...g.rulings, rpTeacher: "none" } }; is([see(r), E.replaceDue(r).idle.length], [false, 1]);
  });
  test("20.42: points take the CPA of their unit", () => { let g = put(at(50), "cw:infantry", 6, "C1010", true); g.units.m = unit("m", INF8); const id = rps(g)[0].id; g = doit(g, E.assign(g, { from: id, to: "m" })); is(E.profile(g.units[id]).cpa, 8); g = doit(g, E.splitPoints(g, { from: id, n: 2 })); is(rps(g).map((u) => [E.toeOf(u), u.forId]), [[4, "m"], [2, "m"]]); });
  test("Axis points wait in Tripoli", () => { let g = at(45, 1, "ax"); g = put(g, "de:infantry", 5, "Tripoli"); const u = rps(g)[0]; is([u.hex, E.campOf(g, u), !!u.stage.train], ["", "Tripoli", true]); is(E.endStage(g).units[u.id].train.done, 1); });
  test("20.78: the last production column also serves the turns after it", () => {
    const s = [101, 102, 103, 104].find(E.monthStarts), g = at(s), dice = { light: 6, medium: 6, heavy: 6, inf1: 4, inf2: 4 }, made = (gt) => E.replacements(doit(g, E.rollProduction(g, { gt, ...dice, early: true }))).plans.map((p) => p.n);
    is(made(107).length, 4); is(made(108), made(107)); is(made(111), made(107));
  });
  test("20.3: units whose name hides their type", () => {
    const r = (name) => { const x = E.infantryRate(unit("u", find((u) => u.name.includes(name)))); return [x.n, !!x.gun]; };
    is(["Special Service Bde", "707", "IV/66", "Mechili", "2/1 Pioneer", "6th Rajputana Rifles", "VIII/II Engineer"].map(r), [[3, false], [1, true], [1, true], [1, true], [2, false], [2, false], [2, false]]);
  });
  test("19.61: headquarters without strength of their own take no points", () => {
    const g = put(at(50), "cw:infantry", 4, "C1010", true); g.units.h = unit("h", find((u) => u.code === "cw:a")); no(E.absorb(g, { from: rps(g)[0].id, to: "h", n: 2 }), "no TOE points");
    const t = put(at(50), "cw:Crusader Mk.I", 2, "C1010", true); t.units.h = unit("h", find((u) => u.code === "cw:b"), { groups: [] }); is(E.absorb(t, { from: rps(t)[0].id, to: "h", n: 1 }).legal, true); no(E.absorb(t, { from: rps(t)[0].id, to: "h", n: 2 }), "at most 1");
  });
  test("19.9: anti-tank guns for Commonwealth infantry from GT 75", () => {
    const go = (gt, n, code) => { const g = put(at(gt), "cw:2-pounder", 3, "C1010", true); g.units.i = unit("i", find((u) => u.code === code && u.max >= 6)); return [g, E.absorb(g, { from: rps(g)[0].id, to: "i", n })]; };
    const [g, a] = go(80, 1, "cw:p"); is(a.legal, true); no(go(74, 1, "cw:p")[1], "Game-Turn 75"); no(go(80, 2, "cw:p")[1], "at most 1"); is(go(80, 2, "cw:n")[1].legal, true); no(go(80, 1, "cw:q")[1] || {}, "does not use") ;
    let h = doit(g, a); const own = E.ownStrength(h.units.i); is(own, E.ownStrength(g.units.i)); is(E.profile(h.units.i).cpa, 10); h.units.i.groups[0].toe -= 1; h = put(h, "cw:infantry", 1, "C1010", true); is(E.absorb(h, { from: rps(h).find((u) => u.cls === "infantry").id, to: "i", n: 1 }).legal, true, "back to full");
  });
  test("19.96: a brigade given to another division answers for that division's anti-tank guns", () => {
    const U = E.REF.units, ORG = E.REF.org.units, K = Object.keys(U), div = K.find((k) => k.endsWith("44th-infantry-division/44#hq-div")), at2 = K.find((k) => k.endsWith("44th-infantry-division/57")), bn = K.find((k) => { const b = U[k].parent; return ["cw:p", "cw:n"].includes(U[k].code) && U[k].max >= 6 && b && ORG[b].org === "infantry-brigade" && U[b].parent !== div; }), bde = U[bn].parent;
    const g = put(at(80), "cw:2-pounder", 3, "C1010", true), mk = (id, k, parent) => ({ ...E.makeUnit(k, id), hex: "C1010", parent }); Object.assign(g.units, { d: mk("d", div, null), b: mk("b", bde, "d"), i: mk("i", bn, "b"), a: mk("a", at2, "d") }); g.units.a.groups[0].toe = 1;
    const hit = (x) => E.absorb(x, { from: rps(x)[0].id, to: "i", n: 1 }).issues.some((y) => y.cite === "19.96"); is(hit(g), false); g.units.b.assigned = div; is(hit(g), true);
  });
  test("19.8: anti-tank batteries for Axis headquarters", () => {
    const go = (n, more = {}) => { let g = at(80, 1, "ax"); g = put(g, "de:5cm Pak 38", 7, "C1010", true); g.units.h = unit("h", find((u) => u.name === "200th Schutzen Regt HQ"), more); return E.absorb(g, { from: rps(g)[0].id, to: "h", n }); };
    is(go(3).legal, true); no(go(2), "at least 3"); no(go(7), "at most 6"); no(go(3, { groups: [{ w: "de|Marder III (SP)", toe: 3 }] }), "only one type");
  });
  test("4.46: nine points for a battalion with only US tanks", () => {
    const g = put(at(92), "cw:Sherman", 2, "C1010", true), id = rps(g)[0].id; g.units.t = unit("t", TANKS, { groups: [{ w: "cw|Grant M3", toe: 8 }] }); no(E.absorb(g, { from: id, to: "t", n: 2 }), "only US tanks"); is(E.absorb(g, { from: id, to: "t", n: 1 }).legal, true); g.units.t.groups[0].w = "cw|Crusader Mk.I"; is(E.absorb(g, { from: id, to: "t", n: 2 }).legal, true);
  });
  test("20.61: orders made before the game was entered use their own turn", () => {
    let g = at(45, 1, "ax"); const early = (n, gt) => E.planItem(g, { item: "de:PzII", n, gt, early: true }); is(early(1, 45).legal, true); g = doit(g, early(1, 45)); g = doit(g, early(1, 46)); is(E.replacements(g).plans.map((p) => p.at), [43, 44]); is(order(g, "de:PzII", 1, 47).legal, true);
    no(E.planItem(at(25, 1, "ax"), { item: "it:infantry", n: 20, gt: 26, early: true }));
  });
  test("17.6: Commando units need Commando points", () => {
    let g = at(60); g.units.s = unit("s", find((u) => /Special Air Service/.test(u.name)), { hex: CAIRO, groups: [{ w: null, toe: 2 }] }); g = put(g, "cw:infantry", 3); const id = rps(g)[0].id;
    g = doit(g, E.assign(g, { from: id, to: "s" })); g = doit(g, E.commando(g, id, true)); is(g.units[id].stage.train, "s");
    for (let i = 0; i < 12; i++) { if (!g.units[id].stage.train) g = doit(g, E.train(g, [id])); g = E.endStage(g); } g = E.endStage(g); is(E.absorb(g, { from: id, to: "s", n: 3 }).legal, true);
    const h = put(g, "cw:infantry", 3, CAIRO, true); no(E.absorb(h, { from: rps(h).find((u) => u.id !== id).id, to: "s", n: 3 }), "Commando points");
    let k = at(60); k.units.i = unit("i", INF8, { hex: CAIRO }); k = put(k, "cw:infantry", 6); const p = rps(k)[0].id; k = doit(k, E.commando(k, p, true)); is([k.units[p].stage.train, k.units.i.stage.teach], [undefined, undefined]);
  });
  test("20.74: points held back to the last stage are flagged", () => { let g = landing([["cw:infantry", 10]]); g.ops = 3; no(E.receive(g, { where: CAIRO, amounts: { 900: 10 } }), "should have arrived"); });
  test("21.11: recce points break down and hold fuel by the CPA of their unit", () => {
    let g = put(at(50), "cw:recce", 10, "C1010", true); const id = rps(g)[0].id; has(E.planMove(g, plan([id], [{ n: 2 }])), "Assign them"); g.units.r = unit("r", find((u) => u.code === "cw:ll")); g = doit(g, E.assign(g, { from: id, to: "r" })); g.units[id].fuel = 90;
    is(E.planMove(g, plan([id], [{ n: 10, terrain: "rough" }])).groups.length, 1); is(E.tankCapacity(g.units[id], g.rulings) > 0, true);
  });
  test("20.72: the reminder stays until every turn of the month is rolled", () => {
    const s = [47, 48, 49, 50, 51].find(E.monthStarts); let g = at(s); const from = E.nextMonth(s), dice = { light: 1, medium: 1, heavy: 1, inf1: 1, inf2: 1 }; is(E.replaceDue(g).plan, from); g = doit(g, E.rollProduction(g, { gt: from, ...dice })); is(E.replaceDue(g).plan, from + 1);
    for (let k = from + 1; k < E.nextMonth(from); k++) g = doit(g, E.rollProduction(g, { gt: k, ...dice })); is(E.replaceDue(g).plan, 0);
  });
  test("Training edge cases: hand-set Morale, instructors left alone, empty counters", () => {
    const key = find((u) => u.moraleUntrained === 0 && u.morale === 1 && u.code && E.REF.codes[u.code].cls === "infantry"); let g = at(50); g.units.a = unit("a", key, { hex: CAIRO, morale: 1, school: 5 }); g.units.a.stage.train = "yes"; is(E.endStage(g).units.a.morale, 1);
    let h = at(88); h.units.i = unit("i", INF8, { hex: CAIRO, coh: -5 }); h = put(h, "cw:infantry", 3); is(h.units.i.stage.teach, true); delete h.units[rps(h)[0].id]; is(E.endStage(h).units.i.coh, 0);
    let k = put(at(50), "cw:Crusader Mk.I", 1, "C1010", true); is(E.replaceDue(k).ready.length, 1); rps(k)[0].groups[0].toe = 0; is(E.replaceDue(k).ready.length, 0);
    let w = put(at(50), "cw:infantry", 10, "C1010", true); const id = rps(w)[0].id; w.units[id].stage.waterPaid = 2; w = doit(w, E.splitPoints(w, { from: id, n: 5 })); is(rps(w).map((u) => u.stage.waterPaid || 0), [2, 0]);
  });
  test("19.85: guns added to a headquarters give it their CPA, burn fuel and fire", () => {
    const hq = (name, w, n) => { const g = at(80, 1, "ax"); g.units.h = unit("h", find((u) => u.name === name)); g.units.h.groups.push({ w, toe: n }); return g; }, cpa = (...x) => E.profile(hq(...x).units.h).cpa;
    is([cpa("8th Bersaglieri Regt HQ", "de|5cm Pak 38", 3), cpa("35th Fanteria Regt HQ", "de|5cm Pak 38", 3), cpa("35th Fanteria Regt HQ", "de|Marder III (SP)", 3)], [15, 15, 25]); is(E.profile(unit("h", find((u) => u.name === "8th Bersaglieri Regt HQ"))).cpa, 30); is(E.profile(unit("h", find((u) => u.name === "186th Airborne Regt HQ"))).cpa, 20);
    const g = hq("8th Bersaglieri Regt HQ", "de|5cm Pak 38", 3); is(E.fuelRates(g.units.h, g.rulings).map((x) => x.toe), [3]); is(E.tankCapacity(g.units.h, g.rulings), 9);
    g.units.p = unit("p", find((u) => u.side === "ax" && u.code && E.REF.codes[u.code].cls === "anti_tank")); is(E.ours(g, fight({ kind: "armor" })).filter((x) => x.u.id === "h" && x.g.w).map((x) => x.idle), [false]);
  });
  test("19.8: a printed gun is not part of the battery", () => {
    const go = (type, n, lost, more = []) => { let g = put(at(80, 1, "ax"), type, 6, "C1010", true); g.units.h = unit("h", find((u) => u.name === "186th Airborne Regt HQ")); if (lost) g.units.h.groups.forEach((x) => { x.toe = 0; }); g.units.h.groups.push(...more); return E.absorb(g, { from: rps(g)[0].id, to: "h", n }); };
    is(go("it:47/32 Mod. 37", 1, true).legal, true); no(go("it:47/32 Mod. 37", 2, false), "at least 3"); is(go("de:5cm Pak 38", 3, false).legal, true); no(go("it:infantry", 2, false), "at most 1"); is(go("de:5cm Pak 38", 1, false, [{ w: "de|5cm Pak 38", toe: 1 }]).legal, true);
    is(E.gunRoom(unit("h", find((u) => u.name.startsWith("31st Gaf")))), 6);
    const g = put(at(80, 1, "ax"), "de:5cm Pak 38", 3, "C1010", true); g.units.h = unit("h", find((u) => u.name === "200th Schutzen Regt HQ")); g.units.p = unit("p", find((u) => u.side === "ax" && u.code && E.REF.codes[u.code].cls === "anti_tank" && u.max)); g.units.p.groups.forEach((x) => { x.toe = 0; }); is(E.absorb(g, { from: rps(g)[0].id, to: "h", n: 3 }).legal, true);
  });
  test("19.98: a battalion left with only its added guns keeps its Morale and Cohesion", () => {
    const g = armed(unit("a", INF10, { coh: -8, groups: [{ w: null, toe: 0 }, { w: "cw|2-pounder", toe: 1 }] })), r = E.assault(g, fight({ role: "def", extra: 300, foeSize: 1, myMoraleRoll: 33, foeMoraleRoll: 33, rollA: 11, rollD: 11 })); is([r.basicMe, r.cohMe], [E.REF.units[INF10].morale, -8]);
  });
  test("20.74: a game entered in stage 3 is not blamed for the stages before", () => { let g = at(50, 3); g = doit(g, E.planItem(g, { item: "cw:25-pounder Gun", n: 3, gt: 50, early: true })); is(E.receive(g, { where: CAIRO, amounts: E.suggestArrivals(g) }).legal, true); });
  test("17.6: Commando training starts over with another unit", () => {
    let g = put(at(60), "cw:infantry", 3); const id = rps(g)[0].id, name = (t) => unit(t, find((u) => (t === "s" ? /Special Air Service/ : /Special Service Bde/).test(u.name)), { hex: CAIRO }); g.units.s = name("s"); g.units.q = name("q");
    g = doit(g, E.assign(g, { from: id, to: "s" })); g = doit(g, E.commando(g, id, true)); g = doit(g, E.train(g, [id])); g = E.endStage(g); is(g.units[id].train.done, 1); g = doit(g, E.train(g, [id])); g = doit(g, E.assign(g, { from: id, to: "q" })); is([g.units[id].train.done, g.units[id].stage.train], [0, "q"]);
    const h = doit(g, E.addPoints(g, { type: "cw:infantry", n: 3, where: CAIRO, trained: true, forId: "s" })), u = rps(h).find((x) => x.commando); is([u.commando, E.profile(u).cpa != null], ["s", true]);
  });

  /* ---------- ports, convoys, coastal shipping ---------- */
  const sea = (g, id) => doit(g, E.setPorts(g, id)), axis = (gt, ops = 1, id = "62") => sea(at(gt, ops, "ax"), id), port = (g, k, x) => E.portNow(g, k, x), touch = (g, k, o) => { g = E.clone(g); Object.assign(g.sea.ports[k], o); return g; };
  const cargo = (o) => ({ lane: 2, ops: 1, amounts: {}, rp: {}, ...o }), ROLL = (g, d = 4, gt = g.gt + 1) => doit(g, E.rollConvoy(g, { gt, die: d })), engineer = find((u) => u.side === "cw" && u.cls === "engineer") || find((u) => u.side === "cw" && u.eng);
  test("55.14: Benghazi at 1 of 3 handles 834 tons and no troops", () => { const g = touch(axis(50), "Benghazi", { block: 2 }), r = port(g, "Benghazi"); is([r.level, r.base, r.spIn, r.men], [1, 834, 0, false]); });
  test("55.25: the San Giorgio leaves Tobruk 2 of 5, or 7 of 10 by house rule", () => {
    const g = sea(at(1), "60"); is([port(g, "Tobruk").level, port(g, "Tobruk").cap, port(g, "Tobruk").held], [2, 680, "ax"]);
    const h = at(1); h.rulings.tobruk = "ten"; const r = port(sea(h, "60"), "Tobruk"); is([r.level, r.max, r.cap, r.spIn], [7, 10, 1190, 1]);
  });
  test("30.57: a Stacking Point takes 10% of the tonnage", () => { const g = axis(50); is(port(g, "Tobruk", { spIn: 1, cut: 1 }).cap, 1530); is(port(g, "Tripoli", { spIn: 10, cut: 10 }).cap, 0); });
  test("30.57: half the tonnage takes a third of the troops, but not from ports that land one", () => { const g = axis(50); is([port(g, "Tripoli", { in: 7499 }).spIn, port(g, "Tripoli", { in: 7500 }).spIn, port(g, "Tobruk", { in: 1700 }).spIn], [10, 6, 1]); g.rulings.portMix = "no"; is(port(g, "Tripoli", { in: 15000, cut: 5 }).spIn, 10); });
  test("55.18: bomb damage mends by one level a stage without a new loss, blocks do not", () => {
    let g = touch(axis(50), "Benghazi", { block: 1 }); g = doit(g, E.hitPort(g, { name: "Benghazi", levels: 5 })); is([g.sea.ports.Benghazi.bomb, port(g, "Benghazi").level], [2, 0]);
    g = E.endStage(g); is(g.sea.ports.Benghazi.bomb, 2); g = E.endStage(g); is(g.sea.ports.Benghazi.bomb, 1); g = E.endStage(E.endStage(g)); is([g.sea.ports.Benghazi.bomb, g.sea.ports.Benghazi.block], [0, 1]);
  });
  test("55.22 to 55.27: engineers block, clear and sweep", () => {
    let g = sea(at(60), "62"); g.units.e = unit("e", engineer, { hex: "C4807" }); g.stocks.C4807 = { ammo: 200, fuel: 0, stores: 100, water: 0 };
    g = doit(g, E.harbor(g, { name: "Tobruk", what: "block", ids: ["e"] })); is([g.stocks.C4807.ammo, g.stocks.C4807.stores, port(g, "Tobruk").level, g.units.e.flags.working], [150, 75, 4, true]);
    no(E.harbor(g, { name: "Tobruk", what: "block", ids: ["e"] }), "already"); g = doit(g, E.harbor(g, { name: "Tobruk", what: "unblock", ids: ["e"] })); is([g.stocks.C4807.ammo, port(g, "Tobruk").level], [125, 5]);
    g = doit(g, E.hitPort(g, { name: "Tobruk", mines: 2 })); is(port(g, "Tobruk").level, 3); g = doit(g, E.harbor(g, { name: "Tobruk", what: "mines", ids: ["e"], dice: [3, 4] })); is(port(g, "Tobruk").level, 4);
    const h = sea(at(60), "62"); h.units.e = unit("e", engineer, { hex: "E3613" }); no(E.harbor(h, { name: "Alexandria", what: "block", ids: ["e"] }), "may not be blocked");
    const b = touch(sea(at(60), "62"), "Benghazi", { block: 1, held: "cw" }); b.units.e = unit("e", engineer, { hex: "A4827" }); b.stocks.A4827 = { ammo: 200, fuel: 0, stores: 100, water: 0 }; no(E.harbor(b, { name: "Benghazi", what: "unblock", ids: ["e"] }), "2 engineer units");
  });
  test("55.17: Bizerta opens on a 12 from Game-Turn 35", () => {
    no(E.rollBizerta(axis(34), 6, 6), "before Game-Turn 35"); let g = axis(35); is(E.bizertaDue(g), true); g = doit(g, E.rollBizerta(g, 6, 5)); is([g.sea.open, E.bizertaDue(g)], [false, false]); no(E.rollBizerta(g, 6, 6), "already rolled");
    g = E.endStage(E.endStage(E.endStage(g))); g = doit(g, E.rollBizerta(g, 6, 6)); is([g.sea.open, port(g, "Bizerta").closed], [true, false]);
  });
  test("56.21: November 1941, level E, a 4 gives 21,000 tons", () => { const g = ROLL(axis(54)); is(g.sea.turns[55], { letter: "E", die: 4, tons: 21000 }); no(E.rollConvoy(g, { gt: 55, die: 3 }), "already rolled"); no(E.rollConvoy(g, { gt: 56, die: 3 }), "one Game-Turn ahead"); });
  test("56.24: ten infantry points take 300 tons before any supplies", () => {
    let g = axis(53); g = doit(g, E.planItem(g, { item: "it:infantry", n: 10, gt: 55 })); g = { ...g, gt: 54 }; g = ROLL(g); is([E.shipping(g, 55).rp, E.shipping(g, 55).left], [300, 20700]); const id = E.loose(g, 55)[0][0].id;
    g = doit(g, E.loadConvoy(g, cargo({ gt: 55, amounts: { fuel: 80000 }, rp: { [id]: 10 } }))); is([E.shipping(g, 55).left, E.loose(g, 55).length, E.convoyInfo(g, 55, 2)], [10700, 0, { tons: 10300, flak: 10, sizes: ["Large"] }]);
    no(E.loadConvoy(g, cargo({ gt: 55, amounts: { ammo: 2676 } })), "tons are left"); is(E.loadConvoy(g, cargo({ gt: 55, amounts: { ammo: 2675 } })).legal, true);
    g = { ...g, gt: 55 }; is(E.suggestArrivals(g)[id], 0); g = doit(g, E.landConvoy(g, g.sea.convoys[0].id)); is([g.sea.box.Tripoli.fuel, g.sea.convoys.length, Object.values(g.units).map((u) => [u.camp, E.toeOf(u)]), port(g, "Tripoli").use.spIn, port(g, "Tripoli").cap], [81300, 0, [["Tripoli", 10]], 2, 12000]);
  });
  test("56.14, 55.17: lanes open on their dates", () => { let g = ROLL(axis(30)); no(E.loadConvoy(g, cargo({ gt: 31, lane: 4, amounts: { fuel: 8 } })), "Lane 4 opens"); g = ROLL(axis(31)); is(E.loadConvoy(g, cargo({ gt: 32, lane: 4, amounts: { fuel: 8 } })).legal, true); g = ROLL(axis(40)); no(E.loadConvoy(g, cargo({ gt: 41, lane: 1, amounts: { fuel: 8 } })), "Bizerta"); });
  test("56.27: a port takes only its tonnage, and the rest waits or is lost", () => {
    const make = () => { let g = ROLL(axis(54)); g = doit(g, E.loadConvoy(g, cargo({ gt: 55, lane: 3, amounts: { ammo: 1000 } }))); return { ...g, gt: 55 }; }; let g = make(); const id = g.sea.convoys[0].id;
    no(E.landConvoy(g, id, { ammo: 1000 }), "2500 tons"); is(E.fits(g, g.sea.convoys[0]).ammo, 625); g = doit(g, E.landConvoy(g, id)); is([g.stocks.A4827.ammo, g.sea.convoys[0].ammo, E.shipping(g, 55).used], [625, 375, 4000]); has(E.landConvoy(g, id), "can land"); g = E.endStage(g); g = doit(g, E.landConvoy(g, id)); is([g.stocks.A4827.ammo, g.sea.convoys.length], [1000, 0]);
    let h = make(); h.rulings.overPort = "lost"; h = doit(h, E.landConvoy(h, h.sea.convoys[0].id)); is([h.stocks.A4827.ammo, h.sea.convoys.length], [625, 0]);
  });
  test("56.15, 55.3: points that no port can take go back to the pool or are given up", () => {
    for (const pool of [true, false]) {
      let g = axis(53); g = doit(g, E.planItem(g, { item: "it:infantry", n: 10, gt: 55 })); g = ROLL({ ...g, gt: 54 }); g = doit(g, E.loadConvoy(g, cargo({ gt: 55, lane: 3, amounts: { ammo: 8 }, rp: { [E.loose(g, 55)[0][0].id]: 10 } }))); const id = g.sea.convoys[0].id;
      is(E.leaveAboard(g, id, pool).legal, false); g = { ...g, gt: 55 }; const was = E.poolLeft(g, "it:infantry", 55).all; g = doit(g, E.leaveAboard(g, id, pool)); is([E.menOf(g, g.sea.convoys[0]), g.sea.convoys[0].ammo], [{}, 8]); is(E.poolLeft(g, "it:infantry", 55).all - was, pool ? 10 : 0);
    }
  });
  test("56.28: cargo that fits its port is due, and only what cannot land waits", () => {
    let g = ROLL(axis(54)); g = doit(g, E.loadConvoy(g, cargo({ gt: 55, amounts: { fuel: 800 } }))); g = { ...g, gt: 55 }; const see = (n) => JSON.stringify(E.attention(n)); is([/Convoy cargo is due at Tripoli/.test(see(g)), /can take none/.test(see(g))], [true, false]);
    g = ROLL(axis(77)); g = doit(g, E.loadConvoy(g, cargo({ gt: 78, lane: 3, amounts: { ammo: 100 } }))); g = { ...g, gt: 78 }; g = E.enact(g, E.fixPort(g, "Benghazi", "held", "cw")); is([/Cancel the convoys/.test(see(g)), /cargo is due at Benghazi/.test(see(g))], [true, false]);
  });
  test("55.3: only level G convoys may use Tripoli for the overflow", () => { for (const [gt, ok] of [[77, true], [54, false]]) { let g = ROLL(axis(gt)); g = doit(g, E.loadConvoy(g, cargo({ gt: gt + 1, lane: 3, amounts: { ammo: 1000 } }))); g = { ...g, gt: gt + 1 }; is(E.landConvoy(g, g.sea.convoys[0].id, { ammo: 10 }, "Tripoli").legal, ok); } });
  test("41.67: bombing takes the same share of every type, rounded up", () => {
    let g = axis(53); for (const [item, n] of [["ax:light", 5], ["ax:medium", 7], ["it:infantry", 4]]) g = doit(g, E.planItem(g, { item, n, gt: 55, early: true })); g = ROLL({ ...g, gt: 54 }); const rp = Object.fromEntries(E.loose(g, 55).map(([p, n]) => [p.id, n]));
    g = doit(g, E.loadConvoy(g, cargo({ gt: 55, amounts: { fuel: 101 }, rp }))); g = doit(g, E.loadConvoy(g, cargo({ gt: 55, ops: 2, amounts: { fuel: 100, ammo: 1 } }))); no(E.raid(g, { gt: 55, lane: 2, pct: 20 }), "in which they arrive"); g = { ...g, gt: 55 }; const a = E.raid(g, { gt: 55, lane: 2, pct: 20 });
    is(a.lines, ["fuel: 41 of 201 lost", "Truck Points: 3 of 12 lost", "Italian infantry: 1 of 4 lost", "ammunition: 1 of 1 lost"]); g = doit(g, a); is([E.sum(g.sea.convoys, (c) => c.fuel), E.sum(g.replace.plans, (p) => p.lost)], [160, 4]); no(E.raid(g, { gt: 55, lane: 2, pct: 10 }), "already bombed");
  });
  test("56.15: a convoy to a captured port never sails, and its points return to the pool", () => {
    let g = axis(53); g = doit(g, E.planItem(g, { item: "it:infantry", n: 4, gt: 55 })); g = ROLL({ ...g, gt: 54 }); g = doit(g, E.loadConvoy(g, cargo({ gt: 55, lane: 3, rp: { [E.loose(g, 55)[0][0].id]: 4 } }))); g = { ...g, gt: 55 }; no(E.unloadConvoy(g, g.sea.convoys[0].id), "may not be changed"); no(E.cancelConvoy(g, 55, 3), "not marked as captured");
    g = touch(g, "Benghazi", { held: "cw" }); no(E.landConvoy(g, g.sea.convoys[0].id, { rp: { [g.replace.plans[0].id]: 4 } }), "enemy holds"); g = doit(g, E.cancelConvoy(g, 55, 3)); is([g.sea.convoys.length, g.replace.plans.length], [0, 0]);
  });
  test("56.29: chosen levels keep to the budget and never repeat above B", () => {
    let g = axis(54); g.rulings.convoyLevel = "choose"; has(E.rollConvoy(g, { gt: 55, die: 1 }), "Choose the level"); g = doit(g, E.chooseLevel(g, 55, "G")); is(ROLL(g, 1).sea.turns[55].tons, 35000); no(E.chooseLevel(g, 59, "G"), "twice running"); is(E.chooseLevel(g, 59, "A").legal, true); g.sea.letters = { x: "D", y: "D", z: "D" }; no(E.chooseLevel(g, 59, "D"), "3 months");
  });
  test("56.4: Game-Turn 111 has no level, so the player gives one", () => { const g = axis(110); has(E.rollConvoy(g, { gt: 111, die: 1 }), "no level"); is(doit(g, E.rollConvoy(g, { gt: 111, die: 1, letter: "C" })).sea.turns[111].tons, 12000); });
  test("56.3: a coastal ship loads, sails and unloads within 50 CP", () => {
    let g = axis(60); g = doit(g, E.sail(g, { ship: "A", s: "fuel", n: 1000, to: "Benghazi", hexes: 40, off: 600 })); is([g.sea.ships.A.cp, g.sea.ships.A.n, g.sea.ships.A.at, g.sea.box.Tripoli.fuel, g.stocks.A4827.fuel], [50, 400, "Benghazi", 300, 600]); is([port(g, "Tripoli").use.out, port(g, "Benghazi").use.in], [125, 75]);
    no(E.sail(g, { ship: "A", to: "Derna", hexes: 1 }), "has 0 of its 50"); g = E.endStage(g); no(E.sail(g, { ship: "A", s: "ammo", n: 1, to: "" }), "one kind"); no(E.sail(axis(60), { ship: "A", s: "fuel", n: 1300, to: "Benghazi", hexes: 41, off: 5 }), "takes 51"); no(E.sail(axis(60), { ship: "A", to: "Tobruk", hexes: 5 }), "enemy holds"); no(E.sail(touch(axis(60), "Derna", { bomb: 1 }), { ship: "A", to: "Derna", hexes: 5 }), "is closed");
  });
  test("56.31: a 1,000-ton ship holds 8,000 fuel or 250 ammunition", () => is([E.shipMost("A", "fuel"), E.shipMost("D", "ammo")], [8000, 500]));
  test("57.0: Commonwealth supplies go by sea from Alexandria as far as the ports allow", () => {
    let g = sea(at(60), "62"); no(E.coastal(g, { from: "Alexandria", to: "Tobruk", amounts: { ammo: 426 } }), "1700 tons"); g = doit(g, E.coastal(g, { from: "Alexandria", to: "Tobruk", amounts: { ammo: 425 } })); is([g.stocks.C4807.ammo, port(g, "Tobruk").left], [425, 0]); no(E.coastal(g, { from: "Tobruk", to: "Mersa Matruh", amounts: { ammo: 1 } }), "1700 tons"); no(E.coastal(g, { from: "Alexandria", to: "Mersa Matruh", amounts: { fuel: 8 } }), "0 fuel");
  });
  test("30.5: troops by sea need all their CP, one transfer for each port", () => {
    let g = sea(at(60), "62"); g.units.i = unit("i", INF10, { hex: "E3613", sp: 1 }); g.units.j = unit("j", INF10, { hex: "E3613", sp: 1 }); const a = E.seaMove(g, { ids: ["i"], from: "Alexandria", to: "Tobruk" }); g = doit(g, a); is([g.units.i.hex, g.units.i.stage.own, g.units.i.coh, port(g, "Tobruk").cap], ["C4807", 10, 0, 1530]);
    no(E.seaMove(g, { ids: ["j"], from: "Alexandria", to: "Mersa Matruh" }), "one transfer"); const h = sea(at(60), "62"); h.units.i = unit("i", INF10, { hex: "E3613", sp: 1 }); h.units.i.stage.own = 1; no(E.seaMove(h, { ids: ["i"], from: "Alexandria", to: "Tobruk" }), "has spent 1 CP"); h.units.i.stage.own = 0; h.sea.ports.Bardia.held = "cw"; no(E.seaMove(h, { ids: ["i"], from: "Alexandria", to: "Bardia" }), "0 Stacking Points may land"); no(E.seaMove(touch(h, "Tobruk", { mines: 2 }), { ids: ["i"], from: "Alexandria", to: "Tobruk" }), "two thirds");
  });
  test("54.5: a truck convoy goes by sea at 50 tons a point, cargo extra", () => { const g = sea(at(60), "62"); g.units.c = { ...E.makeConvoy("c", "C", { medium: 10 }, "E3613", "cw"), cargo: { ammo: 100, fuel: 0, stores: 0, water: 0 } }; is(E.seaLoad(g, ["c"]).tons, 900); });
  test("8.88: trucks loading in Tripoli stay there", () => {
    let g = axis(60); g.units.c = { ...E.makeConvoy("c", "C", { medium: 2 }, "", "ax"), camp: "Tripoli" }; g = doit(g, E.boxTrucks(g, { box: "Tripoli", id: "c", dir: "load", amounts: { fuel: 200, water: 0 } })); is([g.sea.box.Tripoli.fuel, g.units.c.cargo.fuel], [1100, 200]); no(E.boxTrucks(g, { box: "Tripoli", id: "c", dir: "load", amounts: { fuel: 100 } }), "cannot hold"); g = doit(g, E.boxTrucks(g, { box: "Tripoli", id: "c", dir: "unload", amounts: { fuel: 50 } })); is(g.sea.box.Tripoli.fuel, 1150);
  });
  test("55.16: the house rule can spread a port's capacity over the Game-Turn", () => { let g = sea(at(60), "62"); g.rulings.portSpan = "turn"; g = doit(g, E.coastal(g, { from: "Alexandria", to: "Tobruk", amounts: { ammo: 425 } })); g = E.endStage(g); is(port(g, "Tobruk").left, 0); g.rulings.portSpan = "stage"; is(port(g, "Tobruk").left, 1700); });
  test("Undo takes a convoy's landing back", () => { let g = ROLL(axis(54)); g = doit(g, E.loadConvoy(g, cargo({ gt: 55, amounts: { ammo: 5 } }))); g = { ...g, gt: 55 }; const n = doit(g, E.landConvoy(g, g.sea.convoys[0].id)); is(JSON.stringify(E.undo(n).sea), JSON.stringify(g.sea)); });
  test("The turn page points out convoys", () => { const g = axis(54), t = (x) => E.attention(x).filter((a) => /^sea/.test(a.view || "")).map((a) => a.text).join(" "); if (!/roll their tonnage/.test(t(g))) throw new Error(t(g)); if (!/21000 tons of the convoys/.test(t(ROLL(g)))) throw new Error(t(ROLL(g))); is(t(at(54)), ""); });

  const shipped = (gt, o, rulings = {}) => { const g = axis(gt); Object.assign(g.rulings, rulings); const { men = {}, ...c } = o, ids = Object.entries(men); g.sea.turns[gt] = { letter: E.letterOf(g, gt), die: 6, tons: 99999 }; g.sea.convoys = [{ id: 900, gt, lane: 3, ops: 1, fuel: 0, ammo: 0, stores: 0, rp: Object.fromEntries(ids.map(([k, n], i) => [800 + i, n])), ...c }]; g.replace = { plans: ids.map(([item, n], i) => ({ id: 800 + i, item, n, gt, at: 1, got: 0, lost: 0 })), rolled: {}, before: {}, extra: [] }; return g; };
  const clean = (a) => is(a.issues.filter((i) => i.level === "illegal" || i.level === "stop").map((i) => i.text), []);
  test("30.57: the suggested landing counts what the troops and tonnage do to each other", () => {
    let g = shipped(55, { ammo: 275, men: { "it:infantry": 10 } }); is(E.fits(g, g.sea.convoys[0]), { fuel: 0, ammo: 249, stores: 0, rp: { 800: 10 } }); clean(E.landConvoy(g, 900));
    g = shipped(55, { lane: 2, stores: 6000, men: { "it:infantry": 40 } }); clean(E.landConvoy(g, 900));
    g = shipped(55, { men: { "it:infantry": 10 } }); g.sea.ports.Benghazi.use = { at: "55/1", in: 2500, out: 0, spIn: 0, spOut: 0, cut: 0, zero: 0 }; is(E.fits(g, g.sea.convoys[0]).rp, { 800: 4 }); clean(E.landConvoy(g, 900));
  });
  test("The suggested landing is always legal and always as much as fits", () => {
    let r = 7; const R = (n) => (r = (r * 1103515245 + 12345) % 2147483648) % (n + 1), one = (x, k, rp) => (rp ? { ...x, rp: { ...x.rp, [k]: (x.rp[k] || 0) + 1 } } : { ...x, [k]: x[k] + 1 });
    for (let i = 0; i < 400; i++) {
      const lane = 2 + R(1), name = lane === 2 ? "Tripoli" : "Benghazi", g = shipped(55, { lane, fuel: R(9) * R(9000), ammo: R(3) * R(900), stores: R(2) * R(4000), men: { "it:infantry": R(3) * R(25), "ax:medium": R(30), "it:M13/40": R(8) } }, { portMix: R(4) ? "yes" : "no", portPoints: ["men", "all", "none"][R(2)] }), p = g.sea.ports[name];
      p.bomb = R(1) * R(name === "Tripoli" ? 9 : 2); p.use = { at: "55/1", in: 0, out: R(2) ? 0 : R(900), spIn: 0, spOut: 0, cut: 0, zero: 0 }; const c = g.sea.convoys[0], f = E.fits(g, c), ok = (x) => !E.landConvoy(g, 900, x).issues.some((q) => q.level === "illegal" || q.level === "stop");
      if (!E.SEA_KINDS.some((k) => f[k]) && !Object.keys(f.rp).length) continue; if (!ok(f)) throw new Error(`${i} ${JSON.stringify([f, p, c])}`);
      for (const k of E.SEA_KINDS) if (f[k] < c[k] && ok(one(f, k))) throw new Error(`${i} more ${k} fits ${JSON.stringify([f, p, c])}`);
    }
  });
  test("55.3, 56.15: Tripoli takes only what a level G convoy cannot land at its own port", () => {
    let g = shipped(78, { ammo: 1000 }); no(E.landConvoy(g, 900, { ammo: 1000 }, "Tripoli"), "can still take some"); no(E.landConvoy(g, 900, { ammo: 376 }, "Tripoli"), "can still take some"); clean(E.landConvoy(g, 900, { ammo: 375 }, "Tripoli")); is(E.landable(g, g.sea.convoys[0], "Tripoli").ammo, 375);
    g = doit(g, E.landConvoy(g, 900)); clean(E.landConvoy(g, 900, null, "Tripoli")); g = doit(g, E.landConvoy(g, 900, null, "Tripoli")); is([g.stocks.A4827.ammo, g.sea.box.Tripoli.ammo, g.sea.convoys.length], [625, 575, 0]);
    no(E.landConvoy(touch(shipped(78, { ammo: 9 }), "Benghazi", { held: "cw" }), 900, { ammo: 9 }, "Tripoli"), "cancelled"); clean(E.landConvoy(touch(shipped(78, { ammo: 9 }), "Benghazi", { bomb: 3 }), 900, { ammo: 9 }, "Tripoli"));
  });
  test("56.27: with the house rule that it is lost, cargo is lost only when no port can take it, or when the stage ends", () => {
    for (const [first, second] of [[["Benghazi", 625], ["Tripoli", 375]], [["Tripoli", 375], ["Benghazi", 625]]]) { let g = shipped(78, { ammo: 1000 }, { overPort: "lost" }); g = doit(g, E.landConvoy(g, 900, { ammo: first[1] }, first[0])); is(g.sea.convoys[0].ammo, second[1]); g = doit(g, E.landConvoy(g, 900, { ammo: second[1] }, second[0])); is([g.stocks.A4827.ammo, g.sea.box.Tripoli.ammo, g.sea.convoys.length, E.shipping(g, 78).used], [625, 575, 0, 4000]); }
    let h = shipped(78, { ammo: 1000, men: { "it:infantry": 4 } }, { overPort: "lost" }); h = doit(h, E.landConvoy(h, 900, { ammo: 100 })); is([h.sea.convoys[0].ammo, h.sea.convoys[0].part], [900, true]); const e = E.endStage(h); is([e.sea.convoys.length, E.shipping(e, 78).used, e.replace.plans[0].lost], [0, 4000, 4]); if (!e.log.some((x) => /are lost/.test(JSON.stringify(x.lines)))) throw new Error("the log does not say so");
    let w = shipped(78, { ammo: 1000 }); w = E.endStage(doit(w, E.landConvoy(w, 900))); is(w.sea.convoys[0].ammo, 375);
  });
  test("20.64: Replacement Points may sail as far as the tons go, though not all of them fit", () => {
    let g = axis(54); g.sea.turns[55] = { letter: "A", die: 1, tons: 7000 }; g.replace = { plans: [{ id: 800, item: "ax:medium", n: 95, gt: 55, at: 1, got: 0, lost: 0 }], rolled: {}, before: {}, extra: [] };
    clean(E.loadConvoy(g, cargo({ gt: 55, rp: { 800: 50 } }))); no(E.loadConvoy(g, cargo({ gt: 55, rp: { 800: 95 } })), "would carry 7600"); no(E.loadConvoy(g, cargo({ gt: 55, amounts: { stores: 1 }, rp: { 800: 50 } })), "0 tons are left"); g = doit(g, E.loadConvoy(g, cargo({ gt: 55, rp: { 800: 50 } }))); no(E.loadConvoy(g, cargo({ gt: 55, ops: 2, rp: { 800: 45 } })), "would carry 7600"); clean(E.loadConvoy(g, cargo({ gt: 55, ops: 2, rp: { 800: 37 } })));
  });
  test("55.16: by house rule the convoy plan shares one capacity over the Game-Turn", () => {
    let g = ROLL(axis(54)); g.rulings.portSpan = "turn"; const at = (o) => ({ gt: 55, lane: 3, ops: o }); is(E.roomFor(g, at(2)), 2500); g = doit(g, E.loadConvoy(g, cargo({ gt: 55, lane: 3, amounts: { ammo: 625 } }))); is(E.roomFor(g, at(2)), 0); has(E.loadConvoy(g, cargo({ gt: 55, lane: 3, ops: 2, amounts: { ammo: 1 } })), "not all of this can land");
    g = { ...g, gt: 55 }; g = doit(g, E.landConvoy(g, g.sea.convoys[0].id)); is(E.roomFor(g, at(2)), 0); g.rulings.portSpan = "stage"; is(E.roomFor(g, at(2)), 2500);
  });
  test("24.15, 55.27: engineers do one job a stage", () => { let g = touch(sea(at(60), "62"), "Tobruk", { mines: 1 }); g.units.e = unit("e", engineer, { hex: "C4807" }); g.stocks.C4807 = { ammo: 200, fuel: 0, stores: 100, water: 0 }; g = doit(g, E.harbor(g, { name: "Tobruk", what: "mines", ids: ["e"], dice: [6] })); no(E.harbor(g, { name: "Tobruk", what: "block", ids: ["e"] }), "already at work"); clean(E.harbor(E.endStage(g), { name: "Tobruk", what: "block", ids: ["e"] })); });
  test("Cancelling an order empties its place in a convoy", () => { for (const gone of [true, false]) { let g = shipped(55, { lane: 2, men: { "it:infantry": 10 } }); is(E.dueLots(g).length, 1); g = doit(g, E.dropPlan(g, 800, gone)); is([E.dueLots(g).length, E.lots(g, 55).length, /due at/.test(E.seaDue(g).join())], [0, 0, false]); is(E.endStage(g).sea.convoys.length, 0); } });
  test("Points in a convoy cannot also arrive on the Replacements page", () => { const g = shipped(55, { lane: 2, men: { "it:infantry": 10 } }); g.replace.plans[0].n = 12; const a = E.receive(g, { where: "Tripoli", amounts: { 800: 8 } }); is(a.blocked, true); has(a, "2 can arrive here"); is(E.receive(g, { where: "Tripoli", amounts: { 800: 2 } }).legal, true); });
  test("56.34: a ship's cargo cannot turn into another kind", () => { let g = axis(60); g = doit(g, E.sail(g, { ship: "A", s: "fuel", n: 400 })); is(E.sail(g, { ship: "A", s: "ammo", n: 1 }).blocked, true); });

  test("30.58, 55.14: troops already ashore do not stop supplies when the port loses levels", () => {
    let g = shipped(55, { men: { "it:infantry": 10 } }); g = doit(g, E.landConvoy(g, 900)); g = doit(g, E.hitPort(g, { name: "Benghazi", levels: 2 })); g.sea.convoys = [{ id: 901, gt: 55, lane: 3, ops: 1, fuel: 0, ammo: 0, stores: 900, rp: {} }]; is(E.fits(g, g.sea.convoys[0]).stores, 668); clean(E.landConvoy(g, 901));
    let h = shipped(55, { lane: 2, stores: 9000 }); h.sea.ports.Tripoli.use = { at: "55/1", in: 0, out: 0, spIn: 8, spOut: 0, cut: 0, zero: 0 }; is(E.fits(h, h.sea.convoys[0]).stores, 7499); no(E.landConvoy(h, 900, { stores: 7500 }), "a third fewer");
  });
  test("56.27: cargo a closed or full port cannot take is lost by house rule, untouched cargo with room waits", () => {
    let g = shipped(55, { ammo: 625 }, { overPort: "lost" }); is(E.endStage(g).sea.convoys.length, 1); is(E.endStage(touch(g, "Benghazi", { bomb: 3 })).sea.convoys.length, 0); is(E.endStage(touch(g, "Benghazi", { held: "cw" })).sea.convoys.length, 1);
    g.sea.convoys.push({ ...g.sea.convoys[0], id: 901, lane: 4 }); g = E.endStage(doit(g, E.landConvoy(g, 900))); is([g.sea.convoys.length, E.shipping(g, 55).used, g.stocks.A4827.ammo], [0, 5000, 625]);
  });
  test("20.62: points beyond the convoys' tonnage do not arrive free, and the others use the port", () => {
    let g = shipped(55, { lane: 2, men: { "ax:medium": 95 } }); g.sea.turns[55].tons = 7000; g.sea.convoys = []; is(E.suggestArrivals(g), { 800: 87 }); no(E.receive(g, { where: "Tripoli", amounts: { 800: 88 } }), "7000 tons left"); const a = E.receive(g, { where: "Tripoli", amounts: { 800: 87 } }); clean(a); has(a, "in no convoy"); g = doit(g, a); is([port(g, "Tripoli").use.spIn, E.suggestArrivals(g), E.spareTons(g, 55)], [8.7, { 800: 0 }, 40]);
    g.sea.turns = {}; is(E.suggestArrivals(g), { 800: 8 });
  });
  test("30.57: filling a convoy leaves room for the troops in it", () => { let g = shipped(55, { men: { "it:infantry": 10 } }); g.sea.convoys = []; is(Math.floor(E.roomFor(g, { gt: 55, lane: 3, ops: 1, rp: { 800: 10 } }) / 4), 249); const f = (n) => E.loadConvoy({ ...g, gt: 54 }, cargo({ gt: 55, lane: 3, amounts: { ammo: n }, rp: { 800: 10 } })).issues.length; is([f(249), f(250)], [0, 1]); });
  test("55.3: the overflow to Tripoli cannot be split to dodge the rule", () => { for (const portMix of ["yes", "no"]) { const g = shipped(78, { ammo: 1000, men: { "it:infantry": 10 } }, { portMix }); no(E.landConvoy(g, 900, { rp: { 800: 10 } }, "Tripoli"), "can still take some"); clean(E.landConvoy(g, 900, null, "Tripoli")); } });
  test("30.55, 30.58, 55.27: headquarters and working units by sea", () => {
    const hq = find((u) => u.side === "cw" && u.hq && u.eng), g = sea(at(60), "62"); g.units.h = unit("h", hq, { hex: "C4807", sp: 0 }); const go = (x) => E.seaMove(x, { ids: ["h"], from: "Tobruk", to: "Alexandria" }); clean(go(g)); no(go(touch(g, "Tobruk", { bomb: 3 })), "below two thirds"); g.units.h.flags.working = true; no(go(g), "may not move");
  });
  test("41.81: no mines off the map", () => { const a = E.hitPort(axis(60), { name: "Tripoli", mines: 1 }); is(a.blocked, true); is(E.hitPort(axis(60), { name: "Tripoli", levels: 1 }).legal, true); });
  test("56.31: a ship may spend a whole further stage at sea", () => { let g = axis(60); g = doit(g, E.sail(g, { ship: "A", to: "At sea", hexes: 45 })); no(E.sail(g, { ship: "A", to: "At sea", hexes: 6 }), "takes 6"); g = E.endStage(g); g = doit(g, E.sail(g, { ship: "A", to: "At sea", hexes: 50 })); is([g.sea.ships.A.at, g.sea.ships.A.cp], ["At sea", 50]); is(E.sail(g, { ship: "A", to: "At sea" }).blocked, true); });
  test("56.29: levels chosen out of order still never repeat", () => { let g = axis(54); g.rulings.convoyLevel = "choose"; g = doit(g, E.chooseLevel(g, 59, "G")); no(E.chooseLevel(g, 55, "G"), "twice running"); is(E.chooseLevel(g, 55, "F").legal, true); });

  test("20.15, 20.62, 30.57: suggested Axis arrivals are always legal at Tripoli", () => {
    const due = (men, use) => { const g = shipped(55, { lane: 2, men }); g.sea.convoys = []; if (use) g.sea.ports.Tripoli.use = { at: "55/1", in: use, out: 0, spIn: 0, spOut: 0, cut: 0, zero: 0 }; const s = E.suggestArrivals(g); clean(E.receive(g, { where: "Tripoli", amounts: s })); return Object.values(s); };
    is(due({ "ax:medium": 50, "de:infantry": 12, "it:infantry": 25 }), [50, 12, 13]); is(due({ "it:infantry": 5 }, 15000), [4]); is(due({ "ax:medium": 50, "it:infantry": 20 }, 8000), [49, 0]); is(due({ "it:infantry": 5, "it:149mm Vichy French": 2 }), [5, 0]); 
    const g = shipped(55, { lane: 2, men: { "it:149mm Vichy French": 2 } }); g.sea.convoys = []; is(E.suggestArrivals(g), { 800: 2 }); clean(E.receive(g, { where: "Tunis", amounts: { 800: 2 } }));
  });
  test("The turn page does not offer points that had no tonnage", () => { const g = shipped(55, { lane: 2, men: { "ax:medium": 10 } }); g.sea.convoys = []; const t = () => E.attention(g).map((a) => a.text).join(); is(/10 Replacement Points may arrive/.test(t()), true, t()); g.sea.turns[55].tons = 0; is(/may arrive/.test(t()), false, t()); });

  /* ---------- construction (24 to 26, 52.2) ---------- */
  {
    const HQE = find((u) => u.side === "cw" && u.hq && u.eng && u.code === "cw:a"), NZ = find((u) => /^10th NZ RR/.test(u.name)), NZ2 = find((u) => /^13th NZ RR/.test(u.name)), SA = find((u) => /Road Construction/.test(u.name)), GER = find((u) => u.name === "200th Pioneer Bn"), GCO = find((u) => u.name === "288 Pioneer Coy"), ITHQ = find((u) => u.side === "ax" && u.hq && u.eng);
    const field = (units, over = {}, gt = 40) => { const g = E.newGame({ id: "w", name: "W", side: units[0] && units[0].side === "ax" ? "ax" : "cw", gt }); units.forEach((u) => { g.units[u.id] = u; }); g.stocks.C1010 = { ammo: 500, fuel: 500, stores: 1000, water: 500 }; g.places.C1010 = { dump: "real" }; return Object.assign(g, over); };
    const hq = (o) => unit("h", HQE, o), inf = (o) => unit("i", INF10, { groups: [{ w: null, toe: 6 }], ...o }), begin = (g, kind, ids, o = {}) => E.startWork(g, { kind, hex: "C1010", ids, terrain: "clear", ...o }), run = (g, k) => { for (let i = 0; i < k; i++) g = E.endStage(g); return g; };
    const sky = (g, kind, maps = []) => ({ ...g, weather: { kind, maps, set: true } }), left = (g) => E.works(g).jobs.length;

    test("24.31-24.36: a minefield takes one stage, 15 stores and 15 ammunition", () => {
      let g = field([hq()]); const a = begin(g, "mine", ["h"]); clean(a); g = doit(g, a); is([g.stocks.C1010.ammo, g.stocks.C1010.stores, g.units.h.flags.working], [485, 985, true]);
      no(E.planMove(g, plan(["h"], [{ hex: "C1011" }])), "Building or training"); is(E.worksAt(g, "C1010").mine, undefined); g = run(g, 1); is([E.worksAt(g, "C1010").mine, left(g), g.units.h.flags.working], ["real", 0, false]);
      no(begin(g, "dummy", ["h"]), "already has a minefield"); no(begin(field([hq()]), "mine", ["h"], { terrain: "salt_marsh" }), "Salt Marsh"); no(begin(field([hq()]), "mine", ["h"], { zoc: true }), "enemy-controlled");
      g = doit(g, begin(g, "clear", ["h"])); is(E.worksAt(run(g, 1), "C1010").mine, undefined);
      const d = doit(field([hq()]), begin(field([hq()]), "dummy", ["h"])); is([d.stocks.C1010.ammo, d.stocks.C1010.stores], [500, 997]);
    });
    const paving = (f) => { const was = E.map.unfinished; E.map.unfinished = () => true; try { f(); } finally { E.map.unfinished = was; } };          // these tests are about crews, not about which hexes the map prints
    test("24.31, 24.61: Axis headquarters lay no mines and mend no track, but build roads and facilities", () => {
      const g = field([unit("x", ITHQ)]); no(begin(g, "mine", ["x"]), "cannot do this"); no(begin(g, "railfix", ["x"]), "cannot do this"); no(begin(g, "pipe", ["x"]), "cannot do this"); is(begin(g, "road", ["x"]).issues.filter((i) => i.level === "illegal").map((i) => i.cite), ["24.51"]); clean(begin({ ...g, places: { C1010: { dump: "real", kind: "village" } } }, "shop", ["x"])); clean(begin({ ...g, works: { hexes: { C1010: { mine: "enemy" } }, jobs: [] } }, "clear", ["x"]));
    });
    test("24.42: a fortification needs Engineers and infantry for three full stages", () => {
      let g = field([hq(), inf()]); no(begin(g, "fort", ["h"]), "cannot do this"); no(begin(g, "fort", ["i"]), "cannot do this"); no(begin(field([hq(), inf({ groups: [{ w: null, toe: 2 }] })]), "fort", ["h", "i"]), "cannot do this");
      const a = begin(g, "fort", ["h", "i"]); clean(a); is(a.lines.some((l) => l.includes("GT 41/1")), true, a.lines.join()); g = doit(g, a); is(g.stocks.C1010.stores, 970); no(begin(g, "mine", ["h"]), "already at work"); g = run(g, 2); is([E.fortAt(g, "C1010").level, g.units.i.flags.working], [0, true]); g = run(g, 1); is([E.fortAt(g, "C1010").level, left(g), g.gt, g.ops], [1, 0, 41, 1]);
      g = run(doit(g, begin(g, "fort", ["h", "i"])), 3); is(E.fortAt(g, "C1010").level, 2); no(begin(g, "fort", ["h", "i"]), "most that can be built"); no(begin(field([hq(), inf()]), "fort", ["h", "i"], { terrain: "desert" }), "Desert"); no(begin(field([hq(), inf()]), "fort", ["h", "i"], { zoc: true }), "enemy-controlled");
      g = doit(g, E.setWork(g, "C1010", "fort", 1)); is(E.fortAt(g, "C1010"), { level: 1, top: 2, city: false }); clean(begin(g, "fort", ["h", "i"], { zoc: true, terrain: "desert" }));
    });
    test("24.48: cities are rebuilt up to their own level, even in an enemy Zone of Control", () => {
      const T = "C4807", A = "E3613", at2 = (hex, o) => field([hq({ hex }), inf({ hex })], { stocks: { [hex]: { ammo: 100, fuel: 100, stores: 900, water: 0 } }, ...o }); is([E.fortAt(at2(T), T).level, E.fortAt(at2(A), A).level], [2, 3]);
      const go = (g, hex, o) => E.startWork(g, { kind: "fort", hex, ids: ["h", "i"], ...o }); no(go(at2(T), T), "full Level 2"); let g = doit(at2(T), E.setWork(at2(T), T, "fort", 1)); clean(go(g, T, { zoc: true })); g = run(doit(g, go(g, T)), 3); is([E.fortAt(g, T).level, E.works(g).hexes], [2, { [T]: { hit: "yes" } }]); is(E.setWork(g, T, "fort", 3).blocked, true);
    });
    test("24.12: a stage in which the crew spends CP does not count", () => {
      let g = doit(field([hq(), inf()]), begin(field([hq(), inf()]), "fort", ["h", "i"])); g = run(g, 1); g = E.spendCp(g, ["i"], 3, "enemy", "defence"); is(E.worksDue(g).some((x) => /will not count/.test(x[1])), true); g = run(g, 1); is([g.works.jobs[0].done, g.units.i.flags.working], [1, true]); g = run(g, 2); is([left(g), E.fortAt(g, "C1010").level], [0, 1]);
      let r = field([hq(), inf()]); r.rulings.fortRun = "restart"; r = run(doit(r, begin(r, "fort", ["h", "i"])), 1); r = run(E.spendCp(r, ["i"], 3, "enemy", "defence"), 1); is(r.works.jobs[0].done, 0);
      const m = E.spendCp(field([hq()]), ["h"], 2, "own", "x"), a = begin(m, "mine", ["h"]); has(a, "will not count"); is([a.legal, a.lines.some((l) => l.includes("GT 40/3"))], [true, true]); is(E.worksAt(run(doit(m, a), 1), "C1010").mine, undefined);
    });
    test("26.13: clearing mines asks only that the Engineers do not move", () => {
      const base = () => field([hq()], { works: { hexes: { C1010: { mine: "enemy" } }, jobs: [] } }); let g = doit(base(), begin(base(), "clear", ["h"])); g = run(E.spendCp(g, ["h"], 3, "enemy", "defence"), 1); is(E.worksAt(g, "C1010").mine, undefined);
      g = base(); g.units.h.stage.went = true; g = run(doit(g, begin(g, "clear", ["h"])), 1); is([E.worksAt(g, "C1010").mine, left(g)], ["enemy", 1]); is(begin(field([hq()]), "clear", ["h"]).blocked, true);
    });
    test("24.22: a storm stops the count, and leaving in one loses the work", () => {
      let g = doit(field([hq(), inf()]), begin(field([hq(), inf()]), "fort", ["h", "i"])); g = run(g, 1); let s1 = run(sky(g, "sandstorm", ["C"]), 1); is(s1.works.jobs[0].done, 1); s1 = run(sky(g, "sandstorm", ["A"]), 1); is(s1.works.jobs[0].done, 2);
      const away = E.clone(g); away.units.i.hex = "C1012"; is(left(run(sky(away, "rainstorm", ["C"]), 1)), 0); const calm = run(away, 1); is([left(calm), calm.works.jobs[0].at, calm.works.jobs[0].done, calm.units.h.flags.working], [1, "", 1, false]);
      const st = sky(field([hq()]), "sandstorm", ["C"]); no(begin(st, "mine", ["h"]), "may not start"); st.rulings.stormStart = "yes"; const a = begin(st, "mine", ["h"]); is(a.legal, true); is([left(run(doit(st, a), 1)), left(run(doit(st, a), 2))], [1, 0]);
    });
    test("24.16: work stops and goes on without paying twice", () => {
      let g = run(doit(field([hq(), inf()]), begin(field([hq(), inf()]), "fort", ["h", "i"])), 1); const k = g.works.jobs[0].n; g = doit(g, E.stopWork(g, k)); is([g.units.h.flags.working, g.stocks.C1010.stores], [false, 970]); no(begin(g, "fort", ["h", "i"]), "Resume it"); is(run(g, 1).works.jobs[0].done, 1);
      const a = E.resumeWork(g, k, ["h", "i"]); clean(a); no(E.resumeWork(g, k, ["h"]), "cannot do this"); g = run(doit(g, a), 2); is([left(g), g.stocks.C1010.stores], [0, 970]); 
      g = doit(field([hq()]), begin(field([hq()]), "mine", ["h"])); g = doit(g, E.stopWork(g, g.works.jobs[0].n, true)); is([left(g), g.units.h.flags.working], [0, false]);
    });
    test("24.21: 10 water a stage in the heat", () => {
      const hot = sky(field([hq(), inf()]), "hot"); let g = doit(hot, begin(hot, "fort", ["h", "i"])); is(g.stocks.C1010.water, 490); is(E.thirsty(g).length, 0); g = sky(run(g, 1), "hot"); is([g.works.jobs[0].done, E.thirsty(g).length], [1, 1]); is(run(g, 1).works.jobs[0].done, 1);
      const w = E.waterWork(g); clean(w); g = run(doit(g, w), 1); is([g.works.jobs[0].done, g.stocks.C1010.water], [2, 480]); const once = E.clone(hot); once.rulings.hotWork = "once"; g = sky(run(doit(once, begin(once, "fort", ["h", "i"])), 1), "hot"); is(E.thirsty(g).length, 0);
      const poor = E.clone(hot); poor.stocks.C1010.water = 9; is(begin(poor, "fort", ["h", "i"]).blocked, true); const cl = E.clone(hot); cl.works = { hexes: { C1010: { mine: "real" } }, jobs: [] }; is(doit(cl, begin(cl, "clear", ["h"])).stocks.C1010.water, 500);
    });
    test("24.13: supplies come from the dump and the trucks there, not from convoys", () => {
      const g = field([hq({ trucks: { light: 0, medium: 5, heavy: 0 }, cargo: { ammo: 10, fuel: 0, stores: 0, water: 0 } })]); g.stocks.C1010 = { ammo: 5, fuel: 0, stores: 15, water: 0 }; const n = doit(g, begin(g, "mine", ["h"])); is([n.stocks.C1010.ammo, n.units.h.cargo.ammo, n.stocks.C1010.stores], [0, 0, 0]); g.stocks.C1010.stores = 14; is(begin(g, "mine", ["h"]).blocked, true);
    });
    test("24.53: how many road hexes a crew builds", () => paving(() => {
      const road = (units, ids, more, o) => begin(field(units), "road", ids, { more, ...o }); clean(road([hq()], ["h"], [])); no(road([hq()], ["h"], ["C1011"]), "one hex a stage"); no(road([inf()], ["i"], ["C1011"]), "one hex a stage"); const three = road([hq(), inf()], ["h", "i"], ["C1011", "C1009"]); clean(three); is(three.cost.stores, 6);
      clean(road([unit("g", GER)], ["g"], ["C1011", "C0910"])); no(road([unit("g", GCO)], ["g"], ["C1011"]), "one hex a stage"); no(road([unit("g", GER)], ["g"], ["C1012"]), "not next to"); clean(road([unit("s", SA)], ["s"], ["C1011", "C1009"])); const one = field([unit("s", SA)]); one.rulings.sarc = "one"; no(begin(one, "road", ["s"], { more: ["C1011"] }), "one hex a stage"); no(begin(field([unit("s", SA)]), "mine", ["s"]), "cannot do this");
      const g = run(doit(field([hq(), inf()]), begin(field([hq(), inf()]), "road", ["h", "i"], { more: ["C1011", "C1009"] })), 1); is(["C1009", "C1010", "C1011"].map((x) => E.worksAt(g, x).road), ["built", "built", "built"]); no(begin(g, "road", ["h"]), "already built");
    }));
    test("The map: which hexes touch", () => { is(["C1009", "C1011", "C0910", "C0911", "C1110", "C1111"].map((x) => E.touching("C1010", x)), [true, true, true, true, true, true]); is(["C1012", "C0909", "C1109", "C1210", "C1010"].map((x) => E.touching("C1010", x)), [false, false, false, false, false]); is([E.touching("E3613", "E3714"), E.touching("E1730", "E1829"), E.touching("C1010", "D1010"), E.touching("C1033", "D1001")], [true, true, false, true]); });
    test("24.61-24.67: railroads", () => {
      const nz = (o) => unit("n", NZ, o), nz2 = (o) => unit("m", NZ2, o); const a = begin(field([nz()]), "rail", ["n"]); clean(a); is([a.need, a.cost.stores], [2, 1]); is(begin(field([nz(), nz2()]), "rail", ["n", "m"]).need, 1); no(begin(field([hq()]), "rail", ["h"]), "cannot do this"); no(begin(field([nz()]), "road", ["n"]), "cannot do this");
      let g = run(doit(field([nz(), nz2()]), begin(field([nz(), nz2()]), "rail", ["n", "m"])), 1); is([E.worksAt(g, "C1010").rail, E.have(g, "C1010", "water")], ["built", Infinity]); g = run(doit(g, begin(g, "cutrail", ["n"])), 1); is([E.worksAt(g, "C1010").rail, E.have(g, "C1010", "water")], ["cut", 500]);
      no(E.railMove(g, { from: "C1010", to: "E3613", s: "stores", n: 10, dir: "east" }), "destroyed"); const f3 = begin(g, "railfix", ["n"], { more: ["C1011", "C1009"] }); clean(f3); is(f3.cost.stores, 3); g = run(doit(g, f3), 1); is([E.worksAt(g, "C1010").rail, E.piped(g, "C1010")], ["built", true]); clean(begin(field([inf()]), "cutrail", ["i"]));
    });
    test("52.2: water pipelines, one hex a stage", () => {
      const g = field([hq({ hex: "C4808" }), unit("k", HQE, { hex: "C4809" })], { stocks: { C4808: { ammo: 0, fuel: 0, stores: 50, water: 0 }, C4809: { ammo: 0, fuel: 0, stores: 50, water: 0 } } }), a = E.startWork(g, { kind: "pipe", hex: "C4808", ids: ["h"] }); clean(a); is(a.issues.length, 0); has(E.startWork(g, { kind: "pipe", hex: "C4809", ids: ["k"] }), "must join");
      let n = doit(g, a); is(n.stocks.C4808.stores, 40); no(E.startWork(n, { kind: "pipe", hex: "C4809", ids: ["k"] }), "Only one hex"); n = run(n, 1); is(E.have(n, "C4808", "water"), Infinity); const b = E.startWork(n, { kind: "pipe", hex: "C4809", ids: ["k"] }); clean(b); is(b.issues.length, 0); no(E.startWork(n, { kind: "pipe", hex: "C4808", ids: ["h"] }), "already has water");
    });
    test("24.8: repair facilities", () => {
      const v = (o = {}) => field([hq()], { places: { C1010: { dump: "real", kind: "village" }, ...o } }); no(begin(field([hq()]), "shop", ["h"]), "Major City or a village"); no(begin(v({ C2020: { repair: "temp" }, C2021: { repair: "temp" } }), "shop", ["h"]), "more than two");
      const a = begin(v(), "shop", ["h"]); clean(a); is([a.need, a.cost.stores, a.cost.fuel], [3, 250, 150]); let g = run(doit(v(), a), 3); is(E.facilityAt(g, "C1010"), "temp"); g = doit(g, E.setWork(g, "C1010", "hit", "yes")); is(E.facilityAt(g, "C1010"), ""); no(begin(g, "shopfix", ["h"]), "Only a facility in a Major City"); g = run(g, 1); is(E.facilityAt(g, "C1010"), "temp");
      const was = E.clone(g.stocks.C1010); g = doit(g, begin(g, "strip", ["h"], { zoc: true })); is(E.facilityAt(g, "C1010"), ""); g = run(g, 1); is([E.facilityAt(g, "C1010"), g.stocks.C1010.stores - was.stores, g.stocks.C1010.fuel - was.fuel], ["", 120, 25]);
      let t = field([hq({ hex: "C4807" })], { stocks: { C4807: { ammo: 0, fuel: 100, stores: 100, water: 0 } } }); t = doit(t, E.setWork(t, "C4807", "fort", 1)); const fix = (x) => E.startWork(x, { kind: "shopfix", hex: "C4807", ids: ["h"], zoc: true }); is([E.facilityAt(t, "C4807"), E.cityLoss(t, "C4807")], ["major", 1]); no(fix(t), "First rebuild the city"); t = doit(t, E.setWork(t, "C4807", "fort", 0)); is(E.cityLoss(t, "C4807"), 2); t = doit(t, E.setWork(t, "C4807", "fort", 2)); is(E.cityLoss(t, "C4807"), 1); const f1 = fix(t); clean(f1); is([f1.cost.stores, f1.cost.fuel], [50, 30]); t = run(doit(t, f1), 1); is([E.cityLoss(t, "C4807"), E.works(t).hexes], [0, {}]);
    });
    test("24.7: air facilities", () => {
      const a = begin(field([hq()]), "airfield", ["h"]); clean(a); is([a.need, a.cost.stores, a.cost.fuel], [3, 100, 50]); no(begin(field([hq()]), "landing", ["h"]), "cannot do this"); no(begin(field([hq()]), "basin", ["h"]), "coastal"); clean(begin(field([hq()]), "basin", ["h"], { coast: true })); no(begin(field([unit("g", GCO)]), "airfield", ["g"]), "cannot do this"); clean(begin(field([unit("g", GCO)]), "landing", ["g"]));
      let g = run(doit(field([hq()]), a), 3); is(E.worksAt(g, "C1010").air, { type: "airfield", level: 6 }); no(begin(g, "airfield", ["h"]), "already has an airfield"); g = field([unit("g", GER)], { works: { hexes: { C1010: { air: { type: "airfield", level: 0 } } }, jobs: [] } }); g = run(doit(g, begin(g, "airfix", ["g"])), 1); is(E.worksAt(g, "C1010").air.level, 1);
      g = doit(g, E.setWork(g, "C1010", "boat", { type: "basin", level: 0 })); is(E.worksAt(g, "C1010").boat, undefined);
    });
    test("Moves know about recorded minefields and broken roads", () => {
      const g = field([inf()], { works: { hexes: { C1011: { mine: "enemy", road: "cut" } }, jobs: [] } }); const r = E.planMove(g, plan(["i"], [{ hex: "C1011", path: "road" }])); has(r, "an enemy minefield"); has(r, "counts as a track"); is(E.planMove(g, plan(["i"], [{ hex: "C1011", mine: "enemy" }])).issues.some((i) => /minefield\. Set/.test(i.text)), false);
    });
    test("Construction can be undone, and the start of a scenario recorded", () => {
      const g = field([hq()]), n = doit(g, begin(g, "mine", ["h"])), e = run(n, 1); is(E.undo(E.undo(e)).works, undefined); is(E.undo(e).works.jobs.length, 1); is(E.undo(e).units.h.flags.working, true);
      const s = doit(g, E.setOpening(g, "60")); is(E.facilityAt(s, "D3714"), "temp"); is(E.setOpening(s, "60").blocked, true); is(Object.keys(E.REF.building.start), ["60", "61", "62", "63"]);
    });
    const half = (rule) => { const g = field([hq(), inf()]); Object.assign(g.rulings, rule); return run(doit(g, begin(g, "fort", ["h", "i"])), 1); }, stop = (g) => doit(g, E.stopWork(g, g.works.jobs[0].n));
    test("24.22, 24.42: stopping first dodges neither the storm nor the unbroken run", () => {
      let g = sky(half(), "sandstorm", ["C"]); has(E.stopWork(g, g.works.jobs[0].n), "There is a storm"); g = stop(g); is(run(g, 1).works.jobs[0].done, 1); g.units.i.hex = "C1011"; is(E.resumeWork(g, g.works.jobs[0].n, ["h"]).blocked, true); is(left(run(g, 1)), 0);
      g = half({ fortRun: "restart" }); has(E.stopWork(g, g.works.jobs[0].n), "start again"); g = stop(g); is(run(g, 1).works.jobs[0].done, 0); g = doit(g, E.resumeWork(g, g.works.jobs[0].n, ["h", "i"])); is(run(g, 1).works.jobs[0].done, 2);
    });
    test("24.12, 24.22, 24.42: relief crews and losses do not rescue a spoiled stage", () => {
      const two = (rule) => { const g = half(rule); g.units.k = unit("k", HQE); g.units.j = unit("j", INF10, { groups: [{ w: null, toe: 6 }] }); return g; }, relieve = (g) => E.resumeWork(g, g.works.jobs[0].n, ["k", "j"]);
      let g = stop(E.spendCp(two(), ["i"], 3, "enemy", "x")); has(relieve(g), "will not count"); g = doit(g, relieve(g)); is(E.worksDue(g).some((x) => /will not count/.test(x[1])), true); is(run(g, 1).works.jobs[0].done, 1); is(run(g, 2).works.jobs[0].done, 2);
      g = stop(E.spendCp(two({ fortRun: "restart" }), ["i"], 3, "enemy", "x")); is(run(doit(g, relieve(g)), 1).works.jobs[0].done, 0); g = stop(two()); has(relieve(g), "earlier crew"); is(run(doit(g, relieve(g)), 1).works.jobs[0].done, 2);
      g = stop(sky(two(), "sandstorm", ["C"])); g = doit(g, relieve(g)); g.units.i.hex = "C1011"; is(left(run(g, 1)), 0);
      g = half(); g.units.i.groups[0].toe = 0; is(E.worksDue(g).some((x) => /will not count/.test(x[1])), true); g = run(g, 1); is([g.works.jobs[0].done, g.works.jobs[0].at, g.units.h.flags.working], [1, "", false]);
      g = field([hq()]); g.units.h.name = "x"; g = run(doit(g, begin(g, "fort", ["h"])), 3); is(E.fortAt(g, "C1010").level, 1, "forced crew");
    });
    test("52.24, 24.86: the same pipeline resumed twice, and a facility gone before it is dismantled", () => {
      let g = run(stop(doit(field([hq()]), begin(field([hq()]), "pipe", ["h"]))), 1); const go = (x) => E.resumeWork(x, x.works.jobs[0].n, ["h"]); g = stop(doit(g, go(g))); clean(go(g));
      let s = field([hq()], { places: { C1010: { dump: "real", kind: "village", repair: "temp" } } }); s = doit(s, begin(s, "strip", ["h"])); s.places.C1010.repair = "none"; is(run(s, 1).stocks.C1010.stores, 1000);
    });
    test("24.23: a pin spoils the stage even after its Combat Segment", () => { const g = half(); g.units.i.stage.pin = g.units.i.stage.wasPinned = true; const n = E.commit(g, "x", [], (x) => E.newSegment(x)); is([n.units.i.stage.pin, run(n, 1).works.jobs[0].done], [undefined, 1]); });
    test("24.46: nothing beside a fortification, in any of the hexes, nor a dump", () => paving(() => {
      let g = field([hq(), inf(), unit("k", HQE, { hex: "C1011" }), unit("d", INF10)]); g.stocks.C1011 = { ammo: 0, fuel: 0, stores: 50, water: 0 }; g.places.C1010.dump = "none"; const road = (x) => E.startWork(x, { kind: "road", hex: "C1011", ids: ["k"], own: false, more: ["C1010"] }); clean(road(g)); const f0 = doit(g, begin(g, "fort", ["h", "i"])); no(road(f0), "nothing may be built beside"); no(E.buildDump(f0, { id: "d", hex: "C1010" }), "nothing else may be built");
      g = stop(doit(g, road(g))); const a = begin(g, "fort", ["h", "i"]); clean(a); has(a, "Halted work"); no(E.resumeWork(doit(g, a), g.works.jobs[0].n, ["k"]), "beside a fortification"); no(E.resumeWork(g, g.works.jobs[0].n, ["k"], true), "enemy-controlled");
    }));
    test("26.13, 24.66: storms and pins leave demolition alone, unless the house rule says otherwise", () => { const g = sky(field([hq()], { works: { hexes: { C1010: { mine: "enemy" } }, jobs: [] } }), "sandstorm", ["C"]); clean(begin(g, "clear", ["h"])); is(E.worksAt(run(doit(g, begin(g, "clear", ["h"])), 1), "C1010").mine, undefined); g.rulings.wreckStorm = "stop"; no(begin(g, "clear", ["h"]), "may not start"); });
    test("52.22: the water line follows the track, there and back", () => {
      const water = (g) => E.piped(g, "C1010"), set = (g, v) => doit(g, E.setWork(g, "C1010", "rail", v)); let g = set(field([hq()]), "built"); is(water(g), true); is(water(set(g, "")), false); is(water(set(set(g, "cut"), "")), false); is(water(set(set(g, "cut"), "built")), true); is(water(doit(g, E.clearWorks(g, "C1010"))), false);
      g = field([hq()]); g.places.C1010.pipe = "rail"; g = set(g, "cut"); is(water(g), false); is(water(set(g, "")), true); is(water(set(set(g, "built"), "")), true); is(water(doit(g, E.clearWorks(g, "C1010"))), true);
      const a = field([unit("g", GER)], {}, 90); is(E.piped({ ...a, places: { C1010: { pipe: "rail" } } }, "C1010"), true); a.rulings.axisRail = "cw"; a.places.C1010.pipe = "rail"; const p = begin(a, "pipe", ["g"]); clean(p); is([water(a), run(doit(a, p), 1).places.C1010.pipe, E.worksAt(run(doit(a, p), 1), "C1010").rail], [false, "pipe", "built"]);
    });
    test("Forced or outdated work never writes an impossible value", () => {
      let g = field([unit("g", GER)], { works: { hexes: { C1010: { air: { type: "airfield", level: 3 } } }, jobs: [] } }); g = doit(g, begin(g, "airfix", ["g"])); g = run(doit(g, E.setWork(g, "C1010", "air", { type: "strip", level: 1 })), 1); is(E.worksAt(g, "C1010").air, { type: "strip", level: 1 });
      const A = "E3613"; g = field([hq({ hex: A }), inf({ hex: A })]); g = run(doit(g, E.startWork(g, { kind: "fort", hex: A, ids: ["h", "i"] })), 3); is(E.fortAt(g, A).level, 3);
    });
    test("Small construction slips: own hex typed twice, two pipelines, two jobs for one unit, own dummies", () => {
      is(begin(field([unit("g", GER)]), "road", ["g"], { more: ["C1010"] }).cost.stores, 2);
      let g = field([hq(), unit("k", HQE, { hex: "C1011" })]); g.stocks.C1011 = { ammo: 0, fuel: 0, stores: 50, water: 0 }; g = run(stop(doit(g, begin(g, "pipe", ["h"]))), 1); const first = g.works.jobs[0].n; g = doit(g, E.startWork(g, { kind: "pipe", hex: "C1011", ids: ["k"] })); g = run(E.spendCp(g, ["k"], 2, "enemy", "x"), 1); no(E.resumeWork(g, first, ["h"]), "Only one hex");
      g = field([hq()]); g = doit(g, begin(g, "mine", ["h"])); g = doit(g, begin(g, "road", ["h"])); g = doit(g, E.stopWork(g, g.works.jobs[1].n, true)); is(g.units.h.flags.working, true); g = doit(g, E.stopWork(g, g.works.jobs[0].n, true)); is(g.units.h.flags.working, false);
      has(E.planMove(field([inf()], { works: { hexes: { C1011: { mine: "dummy" } }, jobs: [] } }), plan(["i"], [{ hex: "C1011" }])), "our own minefield");
      let s = field([hq()], { places: { C1010: { dump: "real", kind: "village", repair: "temp" } } }); s = doit(s, begin(s, "strip", ["h"])); is(E.facilityAt(s, "C1010"), ""); is(E.facilityAt(stop(s), "C1010"), "temp");
    });
    test("23.15: tanks with Scorpions count as Engineers for mines only", () => { const s = unit("t", TANKS, { groups: [{ w: "cw|Scorpion", toe: 6 }] }), g = field([s], { works: { hexes: { C1010: { mine: "real" } }, jobs: [] } }); clean(begin(g, "clear", ["t"])); clean(begin(field([s]), "mine", ["t"])); no(begin(field([s]), "road", ["t"]), "cannot do this"); s.groups[0].toe = 5; no(begin(g, "clear", ["t"]), "cannot do this"); });
  }

  {
    const RECCE = find((u) => u.code === "cw:hh"), T = "C1013", HQ = find((u) => u.side === "cw" && u.hq);
    const field = (list, o = {}) => { const g = E.newGame({ id: "p", name: "P", side: "cw", gt: 40 }); list.forEach((u) => { g.units[u.id] = u; }); g.stocks.C1010 = { ammo: 10, fuel: 20, stores: 50, water: 0 }; g.seq = 50; return Object.assign(g, o); };
    const rec = (o) => unit("r", RECCE, { groups: [{ w: null, toe: 5 }], ...o }), foot = (o) => unit("i", INF10, { groups: [{ w: null, toe: 6 }], ...o }), go = (g, o = {}) => E.sendPatrol(g, { hex: T, use: { "r.0": 2 }, dieS: 1, dieR: 1, dieO: 1, ...o });
    test("16.11: who may patrol", () => {
      const ids = (g) => E.scouts(g).map((x) => x.id); is(ids(field([rec(), foot(), crusaders()])), ["r.0"]); is(ids(field([unit("t", TANKS, { groups: [{ w: "cw|Crusader Mk.I", toe: 3 }, { w: "cw|Stuart M3", toe: 2 }] })])), ["t.1"]);
      is(ids(field([foot({ trucks: { light: 0, medium: 20, heavy: 0 } })])), ["i.0"]); is(ids(field([rec({ rp: true })])), []);
    });
    test("16.22: distance on the hex grid", () => { is([E.hexDist("C1010", "C1013"), E.hexDist("C1010", "C1110"), E.hexDist("C1010", "C1111"), E.hexDist("C1010", "C1109"), E.hexDist("C1010", "C1410"), E.hexDist("C1010", "C1412"), E.hexDist("C1010", "D1010")], [3, 1, 1, 2, 4, 4, 33]); });
    test("16.6, 16.7: chances agree with the derived table", () => {
      const R = E.defaultRulings(), o = E.patrolOdds(3, false, false, R); near(o.lost, 4 / 6, "lost"); near(o.units[1], 32 / 36, "one"); near(o.units[2], 20 / 36, "two"); near(o.all, 3 / 36, "all"); const a = E.patrolOdds(1, true, false, R); near(a.lost, 2 / 6, "recce"); near(a.units[1], 16 / 36, "recce one"); near(E.patrolOdds(2, null, true, R).units[1], 30 / 36, "bare"); near(E.patrolOdds(1, false, false, R).dead, 0.5, "dead");
    });
    test("16.16, 16.33: a patrol pays, loses and learns", () => {
      const g = field([rec()]), a = go(g, { dieS: 5, dieR: 6, seen: [{ name: "I/8 Panzer Bn", type: "tank", mot: true, toe: 6 }], dieO: 5 }); clean(a); is([a.r.gone, a.r.net, a.r.told, a.r.hit], [[0, 1], 1, 3, [0, 1]]);
      const n = doit(g, a); is([n.stocks.C1010.ammo, n.stocks.C1010.fuel, E.toeOf(n.units.r), n.places.C1010.prisoners, n.units.r.stage.own], [8, 16, 4, 1, 0]); is(E.recon(n).seen.map((x) => [x.hex, x.name, x.toe]), [[T, "I/8 Panzer Bn", 6]]); is(E.undo(n).recon, undefined);
      is(E.recon(doit(n, E.noteEnemy(n, { hex: "C2020", name: "i/8 panzer bn", type: "tank", toe: "" }))).seen.map((x) => [x.hex, x.toe]), [["C2020", null]]);
    });
    test("16.34: a patrol wiped out learns nothing, and its captive is killed instead", () => { const g = field([rec()]), a = go(g, { use: { "r.0": 1 }, dieS: 6, dieR: "", dieO: 5 }); clean(a); is([a.r.dead, a.r.told, a.r.hit, a.r.prisoners], [true, 0, [1, 0], 0]); });
    test("16.32: no survival roll against a hex without combat units", () => { const a = go(field([rec()]), { bare: true, dieS: "" }); clean(a); is(a.r.gone, [0, 0]); });
    test("16.6: one point facing two losses follows the house rule", () => { const g = field([unit("t", TANKS, { groups: [{ w: "cw|Stuart M3", toe: 2 }] })]), o = { use: { "t.0": 1 }, dieS: 6 }; is(go(g, o).r.gone, [1, 0]); g.rulings.patrolOne = "captured"; is(go(g, o).r.gone, [0, 1]); });
    test("16.13 to 16.22: limits", () => {
      const g = field([rec(), unit("q", RECCE, { hex: "C1011", groups: [{ w: null, toe: 5 }] })]); no(go(g, { use: { "r.0": 3 } }), "At most 2 points"); no(go(g, { use: { "r.0": 2, "q.0": 2 } }), "At most 3 Patrol"); no(go(g, { hex: "C1016" }), "6 hexes from"); no(go(g, { shelled: true }), "barraged or bombed"); no(go(field([rec({ coh: -8 })])), "may not patrol"); clean(go(field([rec({ coh: -7 })])));
      no(go(field([rec()], { weather: weather("rainstorm", ["C"]) })), "storm"); no(go(field([rec()], { stocks: {} })), "needs 2 ammunition"); const n = doit(g, go(g)); no(go(n, { use: { "r.0": 1 } }), "sent 2 earlier"); n.rulings.patrolLimit = "each"; clean(go(n)); n.rulings.patrolLimit = "phase"; clean(go(E.endStage(n)));
    });
    test("16.33: motorized infantry loses its trucks too, and the player picks the loss", () => {
      const g = field([rec(), foot({ trucks: { light: 0, medium: 20, heavy: 0 } })]), use = { "r.0": 1, "i.0": 1 }; is(go(g, { use, dieS: 4 }).blocked, true); const a = go(g, { use, dieS: 4, lose: { "i.0": 1 } }); clean(a); const n = doit(g, a); is([E.toeOf(n.units.i), n.units.i.trucks.medium, E.toeOf(n.units.r)], [5, 19, 5]); g.rulings.patrolTruck = "none"; is(doit(g, a).units.i.trucks.medium, 19); is(doit(g, go(g, { use, dieS: 4, lose: { "i.0": 1 } })).units.i.trucks.medium, 20);
    });
    test("16.21: which combat bars patrols", () => {
      const g = field([rec(), foot()]), shoot = (role, dir, kind) => { const x = { ...E.newFight(), kind, role, dir }; const n = E.clone(g); E.markFight(n, x, role === "att"); return n; }, bar = (n, k) => { n.rulings.patrolBar = k; return E.patrolBarred(n); };
      const own = shoot("att", "out", "armor"), foe = shoot("def", "out", "assault"), gun = shoot("att", "out", "barrage"), back = shoot("att", "in", "armor"); is(["own", "any", "all"].map((k) => [own, foe, gun, back].map((n) => bar(n, k))), [[true, false, false, false], [true, true, false, true], [true, true, true, true]]); is(E.patrolBarred(E.endStage(own)), false);
    });
    const face = (g, o = {}) => E.facePatrol(g, { hex: "C1010", points: 2, dieS: 1, dieR: 1, dieO: 1, ...o });
    test("16.5: what we must tell", () => {
      const g = field([foot(), rec(), unit("h", HQ), unit("k", find((u) => u.code && /Company/.test(E.REF.codes[u.code].type) && u.side === "cw"), { groups: [{ w: null, toe: 1 }] })]); is(E.mayTell(g, "C1010").list.map((x) => x.id), ["i", "r"]); is(face(g, { dieR: 4 }).blocked, true); no(face(g, { dieR: 2, tell: { i: 9 } }), "within 2"); const a = face(g, { dieR: 6, tell: { i: 8, r: 3 } }); clean(a); is([a.r.told, a.r.must], [4, 2]);
      is(E.mayTell(g, "C1010", { i: true }).list.map((x) => x.id), ["r"]); is(E.mayTell(g, "C1010", { i: true, r: true }).list.map((x) => x.id), ["k"]); is(E.mayTell(field([unit("h", HQ)]), "C1010").list.map((x) => x.id), ["h"]);
    });
    test("16.33, 16.34: what we lose and capture", () => {
      const g = field([foot(), crusaders(), unit("h", HQ, { trucks: { light: 2, medium: 0, heavy: 0 } })]); is(E.mayLose(g, "C1010").map((x) => x.id), ["i.0", "t.0"]); is(face(g, { dieO: 6 }).blocked, true); const n = doit(g, face(g, { dieS: 4, dieO: 6, hit: "t.0" })); is([E.toeOf(n.units.t), n.places.C1010.prisoners, n.markers.map((m) => [m.n, m.dead])], [9, 1, [[1, true]]]); is(doit(g, face(g, { dieO: 5, hit: "t.0" })).markers.length, 0);
      const b = field([unit("h", HQ, { trucks: { light: 2, medium: 0, heavy: 0 } })]); const x = face(b, { dieS: "", dieO: 6 }); clean(x); is(x.r.bare, true); is(doit(b, x).units.h.trucks.light, 1);
    });
    test("16.34, 54.2: a lost truck takes its share of the cargo", () => {
      const b = field([unit("h", HQ, { trucks: { light: 0, medium: 2, heavy: 0 }, cargo: { ammo: 0, fuel: 0, stores: 30, water: 0 } })]), n = doit(b, face(b, { dieS: "", dieO: 6 })), h = n.units.h; is([h.trucks.medium, h.cargo.stores], [1, 15]);
    });
    test("16.4: Dummy Tanks", () => {
      let g = field([foot()]); const put = (x, o = {}) => E.placeDummy(x, { hex: "C1010", ...o }); clean(put(g)); g = doit(g, put(g)); is(g.stocks.C1010.stores, 40); no(put(g), "already one"); is(E.mayTell(g, "C1010").list.map((x) => !!x.dummy), [false, true]); const id = E.recon(g).dummies[0].id; clean(face(g, { dieR: 2, tell: { [`d${id}`]: 14 } })); clean(face(g, { dieR: 5, points: 3, tell: { i: 6 } })); for (const dieR of [4, 5, 6]) is(face(g, { dieR, points: 3, tell: { [`d${id}`]: 9 } }).blocked, true); clean(face(g, { dieR: 2, tell: { [`d${id}`]: 9 } })); clean(face(g, { dieR: 5, points: 3, tell: { i: 6, [`d${id}`]: 3 } })); no(put(field([foot()], { stocks: {} })), "10 stores");
      const it = field([unit("a", find((u) => u.nat === "Italian" && u.cls !== "hq"))], { side: "ax" }); no(put(it), "Only German"); let m = field([foot()]); for (const h of ["C1010", "C1011", "C1012"]) { m.stocks[h] = { ammo: 0, fuel: 0, stores: 10, water: 0 }; m = doit(m, put(m, { hex: h })); } m.stocks.C1014 = { ammo: 0, fuel: 0, stores: 10, water: 0 }; no(put(m, { hex: "C1014" }), "At most three");
      const lines = [], n = E.clone(g); E.exposeDummies(n, ["C1010"], lines); is([E.recon(n).dummies, lines.length], [[], 1]);
    });
    test("16.45, 16.53: a dummy does not hide the companies beside it", () => {
      const coy = find((u) => u.code && /Company/.test(E.REF.codes[u.code].type) && u.side === "cw"), g = field([unit("k", coy, { groups: [{ w: null, toe: 1 }] })], { recon: { seen: [], dummies: [{ id: 9, hex: "C1010", name: "D" }] } }); is(E.mayTell(g, "C1010").list.map((x) => x.id), ["k", "d9"]); is(face(g, { points: 3, dieR: 6 }).blocked, true); clean(face(g, { points: 3, dieR: 6, tell: { k: 1 } })); clean(face(g, { points: 3, dieR: 6, tell: { k: 1, d9: 10 } }));
    });
    test("28.11: tanks and trucks taken in the enemy hex are not prisoners", () => { const g = field([rec()]); is([go(g, { dieO: 5 }).r.prisoners, go(g, { dieO: 5, men: false }).r.prisoners], [1, 0]); is(face(g, { dieS: 4, men: false }).r.prisoners, 1); g.rulings.patrolPow = "infantry"; is(face(g, { dieS: 4, men: false }).r.prisoners, 0); });
    test("16.51: mechanized infantry by name and by halftracks", () => { const g = field([]); is(["I/125 PnzrGrndr Bn", "I/104 Schutzen Bn", "I/155 Schutzen Bn"].map((x) => E.enemyNamed(g, x).type), ["mech", "mech", "infantry"]); });
    test("Trucks lost on patrol take their fuel and water along", () => {
      const g = field([foot({ trucks: { light: 0, medium: 20, heavy: 0 }, fuel: 120 })]); g.units.i.stage.wateredTrucks = 20; const n = doit(g, go(g, { use: { "i.0": 2 }, dieS: 6, dieO: 1 })).units.i; is([n.trucks.medium, n.fuel, n.stage.wateredTrucks], [18, 108, 18]);
      const b = field([unit("h", HQ, { trucks: { light: 1, medium: 0, heavy: 0 }, fuel: 4 })]); is(doit(b, face(b, { dieS: "", dieO: 6 })).units.h.fuel, 0);
    });
    test("Reports with the same description are kept apart", () => {
      const row = (toe) => ({ name: "Tank battalion", type: "tank", mot: true, toe }), g = field([rec()]); let n = doit(g, go(g, { dieR: 5, seen: [row(8), row(3)] })); is(E.recon(n).seen.map((x) => x.toe), [8, 3]); n = doit(n, E.noteEnemy(n, { ...row(5), hex: "C2020" })); is(E.recon(n).seen.length, 3); is(new Set(E.recon(n).seen.map((x) => x.id)).size, 3);
      const a = (hex) => ({ name: "I/125 PnzrGrndr Bn", type: "mech", mot: true, toe: 5, hex }); n = doit(n, E.noteEnemy(n, a("C2020"))); n = doit(n, E.noteEnemy(n, a("C2021"))); is(E.recon(n).seen.length, 4); is(n.log[n.log.length - 1].lines.some((l) => /^Replaces the report/.test(l)), true);
    });
    test("16.46: a recorded assault ends the pretence, a barrage does not", () => {
      let g = field([foot()]); g = doit(g, E.placeDummy(g, { hex: "C1010" })); const f0 = (o) => ({ ...E.newFight(), role: "def", hexes: { C1010: true }, use: { "i.0": 6 }, foe: [{ k: E.foeList("ax").find((x) => x.group === "Infantry").k, toe: 3 }], ...o }), left = (o) => E.recon(doit(g, E.recordFight(g, f0(o)))).dummies.length;
      is([left({ kind: "assault" }), left({ kind: "armor", dir: "in" }), left({ kind: "barrage", dir: "in", unit: "i" })], [0, 0, 1]); g.units.t = crusaders(); is(left({ kind: "armor", dir: "in" }), 1);
    });
  }

  /* ---------- the air game ---------- */
  {
    const SPIT = "cw|Hurricane Mk. IIB", BLEN = "cw|Blenheim Mk. IV", HUR = "cw|Hurricane Mk. I", B = "D3010", lot = (t, n, o = {}) => ({ t, n, row: 0, at: B, fuel: true, fit: true, gun: true, ...o });
    const sq = (id, lots, o = {}) => ({ id, name: id, nat: "cw", cpa: 25, sgsu: true, base: B, role: "fighter", lots, flags: { working: false }, paid: { gt: 40, at: "40/2" }, ...o });
    const sky = (list, o = {}) => { const g = { ...game(), ops: 2, seq: 100, ...o }; g.works = { hexes: { [B]: { air: { type: "airfield", level: 6 } }, D3015: { air: { type: "strip", level: 1 } }, ...(o.fields || {}) }, jobs: [] }; delete g.fields; g.stocks[B] = { ammo: 100, fuel: 100, stores: 20, water: 20 }; g.air = { ...E.air({}), sq: Object.fromEntries(list.map((s) => [s.id, s])), begun: "1/1", left: Object.fromEntries(E.REF.air.comes.filter((m) => m.leave).flatMap((m) => m.leave.map((w, i) => [`${m.gt[0]}.${i}`, 1]))) }; return g; };
    const lots = (g, id = "a") => E.air(g).sq[id].lots.map((l) => [l.n, !!l.fuel, !!l.fit, !!l.gun, l.load || ""]);
    const clean2 = (a) => { const l = a.issues.filter((i) => i.level === "stop" || i.level === "illegal"); if (l.length) throw new Error(l.map((i) => i.text).join(" | ")); };
    test("37.4: air distances", () => {
      is(E.REF.sea.lanes.length, 6); is(E.airDist("A4827", "B5504").n, 13); is(E.airDist("Crete", "Tobruk") === null, true); is(E.airDist("Crete", "C4807").n, 48); is(E.airDist("Kabrit", "E1833").n, 13); is(E.airDist("Crete", "Luqa").n, 105); is(E.airDist("Luqa", "Hal Far").n, 0);
      const x = E.airDist("Crete", "C4810"); is(x.n >= 48 && x.n <= 51, true); is(E.airDist("Luqa", "lane:2").n, 35); is(E.airDist("A4827", "lane:3"), { n: 51, via: ["Benghazi"] });
    });
    test("34.82: limits on SGSUs", () => {
      is(E.sgsuLimit(sky([sq("a", [lot(HUR, 438)])]), "cw").most, 39); const g = sky([sq("a", [lot("de|Ju. 87B", 286)], { nat: "de" })], { side: "ax" }); is(E.sgsuLimit(g, "de").most, 29); is(E.sgsuLimit(g, "it").most, 0);
      const h = sky([sq("a", [lot(HUR, 12)])]), name = E.sgsuFree(h, "cw")[0].id, up = (o) => E.raiseSquad(h, { nat: "cw", name, base: "E1830", role: "fighter", sgsu: true, ...o }); clean2(up()); no(up({ base: B }), "Alexandria or Cairo"); const n = doit(h, up()); is(E.squads(n).length, 2); no(E.raiseSquad(n, { nat: "cw", name, base: "E1830", role: "fighter", sgsu: true }), "already in play"); is(E.air(E.undo(n)).sq, E.air(h).sq);
    });
    test("35.21 to 35.28: who joins which squadron", () => {
      const g = sky([sq("a", [lot(HUR, 14)])], { gt: 38 }), put = (t, n, x = g) => E.addPlanes(x, { sq: "a", t, n, mode: "hand", fit: n }); clean2(put(HUR, 2)); no(put(HUR, 3), "16 planes"); no(put("cw|Wellington Mk. I", 1), "may not serve"); no(put("cw|Sunderland", 1), "Flying boats"); g.gt = 39; clean2(put(HUR, 10)); no(put(HUR, 11), "24 planes");
      const it = sky([sq("a", [lot("it|C 200 Saetta", 5)], { nat: "it" })], { side: "ax" }); no(put("de|Bf. 109E", 1, it), "may not be in the same squadron"); const de = sky([sq("a", [], { nat: "de" })], { side: "ax" }); no(put("it|C 200 Saetta", 1, de), "may not fly Italian");
    });
    test("35.23: squadron capacity", () => { const s = sq("a", []); is([38, 39].map((gt) => { const z = E.squadSize({ ...sky([s]), gt }, s); return [z.ready, z.all]; }), [[12, 16], [18, 24]]); const i = { ...s, nat: "it" }; is(E.squadSize(sky([i]), i).all, 12); });
    test("38.2 to 38.4: readying a squadron", () => {
      const raw = { fuel: false, fit: false, gun: false }, g = sky([sq("a", [lot(BLEN, 12, raw)], { role: "bomber" })]), F = E.planeOf(BLEN).rows[0].fuel, all = { jobs: { 0: { fuel: 12, fit: 12, loads: 12 } }, gun: true, die: 3 }, a = E.readyPlanes(g, { sq: "a", ...all }); clean2(a);
      is(a.r.cost, { fuel: 12 * F, ammo: 13, stores: 1 }); is(a.r.got, Math.ceil(12 * 0.7)); const n = doit(g, a); is(lots(n), [[9, true, true, true, "bomb"], [3, true, false, true, "bomb"]]); is(n.stocks[B], { ammo: 87, fuel: 100 - 12 * F, stores: 19, water: 20 }); is(E.undo(n).stocks[B], g.stocks[B]);
      no(E.readyPlanes(n, { sq: "a", jobs: { 1: { fit: 3 } }, die: 1 }), "already tried"); no(E.readyPlanes(n, { sq: "a", jobs: { 1: { fit: 3 } }, die: 1 }), "already tried"); no(E.readyPlanes({ ...g, stocks: {} }, { sq: "a", ...all }), "This takes"); const h = E.clone(g); h.air.begun = "40/2"; no(E.readyPlanes(h, { sq: "a", ...all }), "first stage"); delete h.air.sq.a.paid; h.air.begun = "1/1"; no(E.readyPlanes(h, { sq: "a", ...all }), "its own supplies"); clean2(E.readyPlanes(h, { sq: "a", jobs: { 0: { fuel: 12 } } }));
    });
    test("38.35: refit adds for Italian and German planes and for another squadron", () => {
      const raw = { fit: false }, g = sky([sq("a", [lot("it|C 200 Saetta", 9, raw)], { nat: "it" }), sq("b", [], { nat: "de" })], { side: "ax" }), go = (o) => E.readyPlanes(g, { sq: "a", jobs: { 0: { fit: 9 } }, ...o }).r; is([go({ die: 1 }).mod, go({ die: 1 }).got], [2, Math.ceil(9 * 0.7)]); is(go({ die: 6, by: "b" }).mod, 3); is(go({ die: 6, by: "b" }).got, 3);
      is(go({ one: true, good: 4 }).want, 6); is(go({ one: true, good: 4, by: "b" }).want, 4); near(go({ one: true, good: 4 }).odds, 9 * 15 / 36, "odds"); g.rulings.refitNat = "sgsu"; is(go({ die: 1, by: "b" }).mod, 2); const c = sky([sq("a", [lot(HUR, 12, raw)])]); is(E.readyPlanes(c, { sq: "a", jobs: { 0: { fit: 12 } }, die: 1 }).r.got, 12);
    });
    test("38.23, 36.14: what one SGSU and one field can do", () => {
      const raw = { fuel: false }, one = { D3010: { air: { type: "airfield", level: 1 } } }, g = sky([sq("a", [lot(HUR, 16, raw)]), sq("b", [lot(HUR, 16, raw)])], { gt: 38, fields: one }); for (const s of Object.values(g.air.sq)) s.paid = { gt: 38, at: "38/2" }; g.air.begun = "1/1"; const n = doit(g, E.readyPlanes(g, { sq: "a", jobs: { 0: { fuel: 16 } } }));
      no(E.readyPlanes(n, { sq: "b", by: "a", jobs: { 0: { fuel: 1 } } }), "has done 16"); no(E.readyPlanes(n, { sq: "b", jobs: { 0: { fuel: 1 } } }), "capacity 1"); g.works.hexes[B].air.level = 0; no(E.readyPlanes(g, { sq: "a", jobs: { 0: { fuel: 1 } } }), "out of use");
    });
    test("35.14: supplies for the SGSUs", () => { const g = sky([sq("a", [lot(HUR, 12)]), sq("b", [])]); for (const s of Object.values(g.air.sq)) delete s.paid; const n = doit(g, E.airUpkeep(g)); is(n.stocks[B], { ammo: 100, fuel: 98, stores: 18, water: 18 }); is(E.airUpkeep(n).blocked, true); n.ops = 3; is(E.airUpkeep(n).rows.map((r) => [r.stores, r.fuel]), [[0, 1], [0, 1]]); });
    const sum2 = (l) => l.reduce((a, x) => a + x[0], 0);
    const fly = (g, o) => E.flyMission(g, { what: "bUnits", to: "D3020", take: { "a.0": 6 }, ...o });
    test("39, 41: a bombing mission goes out and comes home", () => {
      const g = sky([sq("a", [lot(BLEN, 12, { load: "bomb" })], { role: "bomber" })]), a = fly(g), w = E.planeOf(BLEN).rows[0]; clean2(a); is([a.r.n, a.r.bomb, a.r.tac], [6, 6 * w.bomb, 6 * w.tac]); const n = doit(g, a), id = E.air(n).out[0].id; is(lots(n).map((l) => l[0]), [6, 6]); is(E.crewsOf(n, id).length, 1);
      const back = E.comeHome(n, { id, lost: { [E.crewsOf(n, id)[0].key]: 2 } }); clean2(back); const m = doit(n, back); is(lots(m), [[6, true, true, true, "bomb"], [4, false, false, true, ""]]); const old = E.clone(g); old.rulings.airArm = "mission"; is(lots(doit(old, fly(old))).some((l) => l[3] === false), true); is(E.air(m).out, []); no(fly(m, { take: { "a.1": 1 } }), "has flown"); is(E.flownNow(m, E.air(m).sq.a), 6);
      const e = E.endStage(n); is(E.air(e).out, []); is(sum2(lots(e)), 12);
    });
    test("37, 39: what keeps planes on the ground", () => {
      const g = sky([sq("a", [lot(BLEN, 24, { load: "bomb" })], { role: "bomber" })]); no(fly(g, { take: { "a.0": 19 } }), "may fly 18"); no(fly(g, { to: "A3010", far: { [B]: 400 } }), "Range"); no(fly(g, { near: { [B]: true } }), "next to"); no(fly({ ...g, weather: weather("sandstorm", ["D"]) }), "sandstorm"); no(fly(g, { what: "bMine" }), "no mines"); no(fly(g, { what: "sTanks" }), "cannot fly"); no(fly(g, { what: "bUnits", night: true }), "at night"); no(fly(g, { what: "vBomb", to: "lane:1", take: { "a.0": 1 }, far: { [B]: 400 } }), "Range");
      for (const [k, t] of [["fuel", "no fuel"], ["fit", "not refitted"], ["load", "no bombs"]]) { const x = E.clone(g); x.air.sq.a.lots[0][k] = false; no(fly(x), t); } const n = doit(g, fly(g)); n.air.sq.a.duty = null; no(fly(n, { what: "vRecon", to: "lane:2" }), "land support");
    });
    test("36.14: a strip launches one squadron", () => { const at = { at: "D3015" }, g = sky([sq("a", [lot(HUR, 5, at)], { base: "D3015" }), sq("b", [lot(HUR, 5, at)], { base: "D3015" })]), o = { what: "capD", to: "D3017" }; clean2(E.flyMission(g, { ...o, take: { "a.0": 3 } })); no(E.flyMission(g, { ...o, take: { "a.0": 3, "b.0": 1 } }), "1 squadron"); const n = doit(g, E.flyMission(g, { ...o, take: { "a.0": 3 } })); no(E.flyMission(n, { ...o, take: { "b.0": 1 } }), "1 squadron"); });
    test("42.1: a transfer doubles the range and needs no refit", () => {
      const g = sky([sq("a", [lot(HUR, 12, { fit: false })])]), t = { what: "transfer", to: "D3015", take: { "a.0": 12 } }, n = doit(g, E.flyMission(g, t)); is(E.air(n).sq.a.lots.map((l) => [l.n, l.at, !!l.fuel, !!l.gun]), [[12, "D3015", false, true]]); is(E.air(n).out, []); no(E.flyMission(g, { ...t, to: "D3012" }), "airfield or landing strip"); const r = E.planeOf(HUR).rows[0].range; clean2(E.flyMission(g, { ...t, far: { [B]: 2 * r } })); no(E.flyMission(g, { ...t, far: { [B]: 2 * r + 1 } }), "Range");
    });
    test("35.22: planes change squadron only to help a weak one", () => { const g = sky([sq("a", [lot(HUR, 18)]), sq("b", [lot(HUR, 8)]), sq("c", [lot(HUR, 9)])]), go = (to, n) => E.assignPlanes(g, { sq: "a", i: 0, to, n }); clean2(go("b", 2)); no(go("c", 2), "under half"); has(go("b", 5), "only 2"); is(sum2(lots(doit(g, go("b", 2)), "b")), 10); });
    test("35.12, 35.27: an SGSU moves, and is lost", () => {
      const g = sky([sq("a", [lot(HUR, 12), lot(HUR, 3, { at: "D3015" })])]), go = (cp) => E.moveSquad(g, { id: "a", to: "D3015", cp }); no(go(26), "25 CP"); has(go(5), "stay behind"); const n = doit(g, go(5)); is(E.air(n).sq.a.base, "D3015"); is(E.air(n).sq.a.lots.map((l) => l.at), [B, "D3015"]); no(E.moveSquad(n, { id: "a", to: B, cp: 21 }), "has used 5");
      const l = doit(g, E.loseSquad(g, "a")); is(sum2(lots(l)), 3); is(E.air(l).lost, [{ name: "a", nat: "cw", gt: 40 }]); const l2 = E.clone(l); l2.air.sq.b = sq("b", [lot(HUR, 12, { at: "D3015" })], { base: "D3015" }); const m = doit(l2, E.assignPlanes(l2, { sq: "a", i: 0, to: "b", n: 3 })); is([sum2(lots(m, "b")), E.air(m).sq.a], [15, undefined]);
      no(E.raiseSquad({ ...l, gt: 41 }, { nat: "cw", name: "a", base: "E1830", role: "fighter", sgsu: true }), "Game-Turn 42");
    });
    test("38.37: a sandstorm spoils a fifth of the refitted planes", () => { const g = sky([sq("a", [lot(HUR, 12)]), sq("b", [lot(HUR, 9)])], { weather: weather("sandstorm", ["D"]) }); is(E.dusty(g).map((x) => [x.n, x.hit]), [[21, 5]]); const n = doit(g, E.sandstorm(g)); is([lots(n), lots(n, "b")].flat().filter((l) => !l[2]).reduce((a, x) => a + x[0], 0), 5); is(E.dusty(n), []); });
    test("37.3: emergency flight", () => { const g = sky([sq("a", [lot(HUR, 12), lot(HUR, 2, { fuel: false })])]), key = E.escape(g, { from: B, to: "D3015" }).list[0].key, a = E.escape(g, { from: B, to: "D3015", saved: { [key]: 5 } }); clean2(a); is(a.list.map((x) => x.odds), [3]); is(E.air(doit(g, a)).sq.a.lots.filter((l) => l.at === "D3015").map((l) => [l.n, !!l.fuel, !!l.fit]), [[5, false, false]]); no(E.escape(g, { from: B, to: "D3015", saved: {} }), "Roll one die"); });
    test("34.84: a month's planes come evenly", () => {
      const g = sky([sq("a", [], { base: "E1830" })], { gt: 15 }), m = (gt) => E.arrivals({ ...g, gt }); is(m(15).total, 59); is([15, 16, 17, 18].map((gt) => m(gt).by), [15, 30, 45, 59]); is(m(15).malta.most, 5); g.rulings.jan41 = "scan"; is(m(15).total, 57); const put = (n, o = {}) => E.addPlanes(g, { sq: "a", t: HUR, n, mode: "come", ...o });
      clean2(put(15)); no(put(16), "At most 15"); no(put(1, { t: SPIT }), "is due this month"); const n = doit(g, put(15)); is([E.arrivals(n).left, lots(n)], [0, [[15, false, true, false, ""]]]); is(E.arrivals({ ...n, gt: 16 }).left, 14); const late = sky([], { gt: 58, ops: 1 }); late.air.begun = "57/3"; is([E.arrivals(late).left, E.arrivals(late).missed], [47, 144]);
    });
    test("34.83, 34.88: pilots", () => {
      const g = sky([sq("a", [lot(HUR, 12)]), sq("b", [lot(SPIT, 12)])], { ops: 1 }), dice = 2, a = E.pilotRoll(g, { nat: "cw", dice }), want = E.REF.air.pilots.cw[dice]; clean2(a); let n = doit(g, a); is([1, 2, 3, 4].map((r) => E.air(n).pilots.filter((p) => p.r === r).length), want); is(E.pilotsDue(n), []); is(E.pilotsDue({ ...n, gt: 43 }), ["cw"]); is(E.pilotsDue({ ...g, gt: 6 }), []); is(E.pilotsDue({ ...g, gt: 103 }), []);
      n = doit(g, E.addPilots(g, { n: 1, r: 3 })); const id = E.air(n).pilots[0].id; n = doit(n, E.postPilots(n, { ids: [id], sq: "a" })); const f = (x, sq0) => E.flyMission(x, { what: "capD", to: "D3012", take: { [`${sq0}.0`]: 4 }, crew: [id] }); clean2(f(n, "a")); no(f(n, "b"), "another squadron"); n = doit(n, E.postPilots(n, { ids: [id], sq: "b" })); no(f(n, "b"), "GT 41/1"); n.gt = 41; n.ops = 1; clean2(f(n, "b"));
      const x = doit(n, f(n, "b")), o = E.air(x).out[0], k = E.crewsOf(x, o.id)[0].key; no(E.comeHome(x, { id: o.id, dead: [id] }), "fewer than the pilots"); is(E.air(doit(x, E.comeHome(x, { id: o.id, dead: [id], lost: { [k]: 1 } }))).pilots, []); is(E.marseille({ ...g, side: "ax", gt: 29 }), true);
    });
    test("34.85: Commonwealth withdrawals", () => {
      const g = sky([sq("a", [lot(HUR, 12, { at: "E1830" })], { base: "E1830" }), sq("b", [lot(HUR, 11, { at: "E1830" })], { base: "E1830" }), sq("c", [lot(HUR, 12)])], { gt: 15 }); g.air.left = {}; g.air.begun = "15/1"; const w = E.toLeave(g); is(w.map((x) => [x.n, x.role]), [[1, "fighter"], [2, "bomber"]]); const go = (id) => E.withdraw(g, w[0].key, [id]); clean2(go("a")); no(go("b"), "needs 12"); no(go("c"), "map E"); const n = doit(g, go("a")); is([lots(n), E.toLeave(n).length], [[], 1]);
    });
    test("35.16, 24.72: an SGSU builds a landing strip", () => {
      let g = sky([sq("a", [], { base: "D2020" })]); g.stocks.D2020 = { ammo: 0, fuel: 50, stores: 50, water: 50 }; is(E.workers(g, "D2020", "landing").map((u) => u.id), ["a"]); const a = E.startWork(g, { kind: "landing", hex: "D2020", ids: ["a"], terrain: "clear" }); clean2(a); g = doit(g, a); is(E.air(g).sq.a.flags.working, true); const n = E.endStage(g); is(E.worksAt(n, "D2020").air, { type: "strip", level: 1 });
      const m = E.endStage(doit(g, E.moveSquad(g, { id: "a", to: "D2022", cp: 4 }))); is(E.worksAt(m, "D2020").air, undefined); const it = sky([sq("a", [], { base: "D2020", nat: "it" })], { side: "ax" }); is([E.workers(it, "D2020", "landing").length, E.workers(it, "D2020", "airfield").length, E.workers(g, "D2020", "airfield").length], [1, 0, 1]);
    });
    test("43.1, 43.23: German bombers around the Mediterranean", () => {
      const T = "de|Ju. 88D", at = (x) => sq(x, [lot(T, 6, { at: x, load: "bomb" })], { base: x, nat: "de", sgsu: false, role: "bomber" }), g = sky([at("Italy"), at("Crete")], { side: "ax", gt: 30 }); is(E.seaBombers(g).ok, false); g.gt = 40; is(E.seaBombers(g).ok, true); const f = (x) => E.flyMission(x, { what: "bPort", to: "C4807", take: { "Crete.0": 6 } }); clean2(f(g)); g.air.crete = { from: 39, used: ["39/1", "39/2", "39/3", "40/1", "41/1", "41/2", "41/3", "42/1"] }; no(f(g), "leave out four");
    });
    /* found by the review */
    const by1 = (g, o) => E.readyPlanes(g, { sq: "a", ...o }), raw = { fuel: false, fit: false };
    test("41.46: day fighters may fly offensive CAP at night, but not escort or scramble", () => { const g = sky([sq("a", [lot(HUR, 6)])]), go = (what) => E.flyMission(g, { what, to: "D3012", night: true, take: { "a.0": 6 } }); clean2(go("capO")); has(go("capO"), "roll 1"); no(go("capD"), "not at night"); no(go("scramble"), "not at night"); });
    test("38.34: one refit roll for a squadron", () => { const g = sky([sq("a", [lot(HUR, 12, { fit: false })])]), n = doit(g, by1(g, { jobs: { 0: { fit: 1 } }, die: 6 })), i = E.air(n).sq.a.lots.findIndex((l) => !l.fit); no(by1(n, { jobs: { [i]: { fit: 1 } }, die: 6 }), "One roll"); clean2(by1(n, { jobs: { [i]: { fit: 1 } }, one: true, good: 1 })); });
    test("38.32: planes readied now fly from the next stage", () => { const g = sky([sq("a", [lot(HUR, 12, raw)])]), cap = (x) => E.flyMission(x, { what: "capO", to: "D3012", take: { "a.0": 12 } }), n = doit(g, by1(g, { jobs: { 0: { fuel: 12, fit: 12 } }, die: 1 })); no(cap(n), "flies from the next"); no(E.flyMission(n, { what: "transfer", to: "D3015", take: { "a.0": 12 } }), "flies from the next"); const e = E.endStage(n); clean2(cap(e)); is(lots(e), [[12, true, true, true, ""]]); });
    test("36.5, 41.8: targets off the map", () => {
      const W = "cw|Wellington Mk. I", g = sky([sq("a", [lot(W, 6, { at: "Luqa", load: "bomb" })], { base: "Luqa", sgsu: false, role: "bomber" })]), go = (to, o = {}) => E.flyMission(g, { what: "bPort", to, take: { "a.0": 6 }, ...o }); clean2(go("Tripoli")); clean2(go("Tripoli", { night: true })); no(go("Tunis", { night: true }), "only the port of Tripoli"); no(go("Gabes"), "may not be flown"); no(go("Tripoli", { what: "bUnits" }), "may not be flown"); no(go("Crete"), "may not be flown");
      const n = doit(g, go("Tripoli")); is(E.air(n).out[0].to, "Tripoli"); is(E.air(E.endStage(n)).out, []); const x = sky([sq("a", [lot("de|Ju. 88D", 6, { at: "Sicily", load: "bomb" })], { base: "Sicily", nat: "de", sgsu: false, role: "bomber" })], { side: "ax" }); clean2(E.flyMission(x, { what: "bShips", to: "Valetta", take: { "a.0": 6 } })); is(E.aims("ax", "bUnits"), []);
      no(E.flyMission(x, { what: "bUnits", to: "C4807", take: { "a.0": 6 }, far: { Sicily: 50 } }), "Fortification Level 2"); is(E.airDist("Sicily", "Crete"), { n: 0 });
    });
    test("40.55: no strafing in a Major City, its port included", () => { const t = "de|Bf. 110", g = sky([sq("a", [lot(t, 6)], { nat: "de" })], { side: "ax" }); no(E.flyMission(g, { what: "sPort", to: "C4807", take: { "a.0": 6 }, far: { [B]: 20 } }), "Major City"); });
    test("36.13: landing room counts in an emergency and for diverted planes", () => {
      const g = sky([sq("a", [lot(HUR, 5)]), sq("b", [lot(HUR, 12, { at: "D3015" })], { base: "D3015" })]), key = E.escape(g, { from: B, to: "D3015" }).list[0].key; no(E.escape(g, { from: B, to: "D3015", saved: { [key]: 5 } }), "even in an emergency");
      const n = doit(g, E.flyMission(g, { what: "capD", to: "D3012", take: { "a.0": 5 } })), id = E.air(n).out[0].id, k = E.crewsOf(n, id)[0].key; n.works.hexes[B].air.level = 0; no(E.comeHome(n, { id }), "can no longer take"); no(E.comeHome(n, { id, to: { [k]: "D3015" } }), "even in an emergency");
    });
    test("27.85, 36.0: the SAS may raid a flying boat basin", () => {
      const S = "cw|Sunderland", g = sky([sq("w", [lot(S, 8, { at: "D3015", ...raw })], { base: "D3015", role: "bomber", boat: true })], { fields: { D3015: { boat: { type: "basin", level: 3 } } } }), best = Object.entries(E.REF.patrol.sas).sort((a, b) => b[1] - a[1])[0][0], a = E.raidedBy(g, { what: "sas", hex: "D3015", die: +best }); is(a.issues.some((i) => /air facility/.test(i.text)), false); is(a.share.parts.length > 0 && E.sum(a.share.parts, (x) => x.lost) > 0, true);
      is(E.raidedBy(g, { what: "field", hex: "D3015", die: 6 }).issues.some((i) => /air facility/.test(i.text)), true);
    });
    test("36.2, 24.79: a basin and a strip in one hex are separate", () => { const S = "cw|Sunderland", at = { at: "D3015", ...raw }, g = sky([sq("a", [lot(HUR, 3, at)], { base: "D3015" }), sq("w", [lot(S, 3, at)], { base: "D3015", role: "bomber", boat: true })], { fields: { D3015: { air: { type: "strip", level: 1 }, boat: { type: "basin", level: 3 } } } }); g.stocks.D3015 = { ammo: 9, fuel: 90, stores: 9, water: 9 }; const n = doit(g, E.readyPlanes(g, { sq: "w", jobs: { 0: { fuel: 3 } } })); clean2(by1(n, { jobs: { 0: { fuel: 3 } } })); });
    test("34.81, 34.82: arrivals at reduced fields, in the boxes, and out of season", () => {
      const g = sky([sq("a", [], { base: "Kabrit" })], { gt: 39 }), put = (x) => E.addPlanes(x, { sq: "a", t: HUR, n: 1, mode: "come" }); g.air.off = { Kabrit: 0 }; no(put(g), "present capacity"); const e = sky([sq("a", [], { base: "E1830" })], { gt: 5 }); no(put(e), "is due this month"); is(sum2(lots(doit(e, put(e)))), 1);
      const x = sky([sq("m", [lot("de|Bf. 109E", 30)], { nat: "it" })], { side: "ax", gt: 19 }), a = E.raiseSquad(x, { nat: "de", name: "JG 1", base: "Tripoli", role: "fighter", sgsu: false }); clean2(a); let n = doit(x, a); const id = E.squads(n).find((s) => s.name === "JG 1").id, nm = E.sgsuFree(n, "de")[0].id; no(E.giveSgsu(n, id, nm), "at most 0"); n.air.sq[id].lots = [lot("de|Bf. 109E", 4)]; clean2(E.giveSgsu(n, id, nm)); n = doit(n, E.giveSgsu(n, id, nm)); is([E.air(n).sq[id].sgsu, E.air(n).sq[id].name], [true, nm]);
    });
    test("37.24: planes that join another squadron count for the one that sent them", () => { const g = sky([sq("a", [lot(HUR, 12, { at: "D3015" })], { base: "D3015" }), sq("b", [lot(HUR, 5)])]), n = doit(g, E.flyMission(g, { what: "transfer", to: B, take: { "a.0": 4 }, join: "b" })); is([E.flownNow(n, n.air.sq.a), E.flownNow(n, n.air.sq.b)], [4, 0]); clean2(E.flyMission(n, { what: "capD", to: "D3014", take: { "a.0": 4 } })); });
    test("38.34: strategic planes get one try in a Game-Turn", () => { const g = sky([sq("a", [lot(BLEN, 6, raw)], { role: "bomber", duty: { gt: 40, kind: "s" } })], { ops: 1 }); g.air.sq.a.paid = { gt: 40, at: "40/1" }; const n = E.endStage(doit(g, by1(g, { jobs: { 0: { fit: 6 } }, die: 6 }))), i = E.air(n).sq.a.lots.findIndex((l) => !l.fit); no(by1(n, { jobs: { [i]: { fit: 3 } }, die: 1 }), "already tried"); });
    test("35.27: a lost SGSU's counter can come back", () => { const g = sky([sq("11RAF", [lot(HUR, 12), lot(HUR, 3, { at: "D3015" })]), sq("z", [lot(HUR, 12)])]); let n = doit(g, E.loseSquad(g, "11RAF")); n.gt = 43; clean2(E.raiseSquad(n, { nat: "cw", name: "11RAF", base: "E1830", role: "fighter", sgsu: true })); n = doit(n, E.fixLot(n, "11RAF", 0, { n: 0 })); is(E.air(n).sq["11RAF"], undefined); is(E.fixLot(g, "z", 0, { n: 2.5 }).blocked, true); });
    test("The losses typed for one flight stay with it when another comes home", () => { const g = sky([sq("a", [lot(HUR, 12)])]), go = (x, what) => doit(x, E.flyMission(x, { what, to: "D3012", take: { "a.0": 2 } })), n = go(go(g, "capD"), "capO"), [p, q] = E.air(n).out, k = E.crewsOf(n, q.id)[0].key; is(E.crewsOf(doit(n, E.comeHome(n, { id: p.id, lost: { [E.crewsOf(n, p.id)[0].key]: 2 } })), q.id)[0].key, k); });
    test("38.39: refitted planes are whole planes", () => { const g = sky([sq("a", [lot(HUR, 6, { fit: false })])]), go = (good) => by1(g, { jobs: { 0: { fit: 6 } }, one: true, good }); is([go("2.5").blocked, go("").blocked, go("2").blocked], [true, true, false]); });
    test("38.24: fuel for a longer range counts from the next stage", () => { const g = sky([sq("a", [lot("cw|Hurricane Mk. IIB", 12, { row: 1 })])]), cap = (x) => E.flyMission(x, { what: "capO", to: "D3012", take: { "a.0": 12 } }), n = doit(g, by1(g, { jobs: { 0: { row: 0, fuel: 12 } } })); clean2(cap(g)); no(cap(n), "flies from the next"); clean2(cap(E.endStage(n))); });
    /* air combat and flak */
    const F109 = "de|Bf. 109F", F109E = "de|Bf. 109E", WELL = "cw|Wellington Mk. I", up = (l, what, o = {}) => { const n = 9000 + (o.id || 1); return { out: { id: n, what, to: "D3012", night: false, gt: 40, ops: 2, kind: "t", ...o, id: n }, lots: l.map((x) => ({ ...x, out: n, fuel: false, fit: false, gun: false, armed: true, used: "40/2", home: x.at, load: "", with: x.load || "" })) }; };
    const aloft = (flights, o = {}) => { const g = sky(flights.map((x, i) => sq("abcdef"[i], x.lots, x.sq || {})), o); g.air.out = flights.map((x) => x.out); return g; };
    const foes = (...l) => l.map(([t, n, job, crew = "", o = {}]) => ({ ...E.newFoe(), t, n, job, crew, ...o })), war = (foe, o = {}) => ({ ...E.newWar(), place: "D3012", foe, ...o });
    const rollAll = (g, o, r) => { const w2 = { ...o, roll: { ...o.roll } }; for (let i = 0; i < 300; i++) { const x = E.dogfight(g, w2).steps.find((y) => y.open); if (!x) break; w2.roll[x.id] = typeof r === "function" ? r(x) : r; } return w2; };
    test("45.21: worked examples of the differential", () => {
      const cr = { tac: 3, pilot: 3, man: 28, guns: true }, hur = { tac: 4, pilot: 2, man: 32, guns: true }; is([E.shotAt(cr, hur).diff, E.shotAt(cr, hur).max, E.shotAt(hur, cr).diff, E.shotAt(hur, cr).max], [-2, 12, 2, 16]);
      const iib = { tac: 6, pilot: 2, man: 36, guns: true }, ju = { tac: 5, form: 1, man: 25, guns: true }; is([E.shotAt(iib, ju).diff, E.shotAt(iib, ju).max, E.shotAt(ju, iib).diff, E.shotAt(ju, iib).max], [5, 26, -5, 11]); is(E.shotAt({ ...hur, guns: false }, cr).max, 0); is([E.shotAt({ tac: 0, man: 0, guns: true }, { tac: 13, man: 0 }).max, E.shotAt({ tac: 13, man: 0, guns: true }, { tac: 0, man: 0 }).max], [0, 56]);
    });
    test("45.21: the lower differential fires first, then the better pilot, then the attacker", () => {
      const o = E.oneOnOne({ t: HUR, row: 0, pilot: 2 }, { t: "it|C.R. 42 Falco", row: 0, pilot: 3 }); is(o.steps.map((x) => [x.a.id, x.max]), [["them", 12], ["us", 16]]); near(o.us, 2 / 36, "we are lost"); near(o.them, (1 - 2 / 36) * 6 / 36, "they are lost");
      is(E.oneOnOne({ t: HUR, pilot: 1 }, { t: HUR, pilot: 1 }).steps[0].a.id, "us"); is(E.oneOnOne({ t: HUR, pilot: 6 }, { t: "de|Ju. 88D", form: 1 }).steps[0].a.id, "them");
    });
    test("45.16, 45.22, 45.23: attacker, match-ups and cover", () => {
      const g = aloft([up([lot(HUR, 3)], "capD")]), r = (o) => E.dogfight(g, o); const a = r(war(foes([F109, 4, "capO"]))); is([a.att, a.pairs.length, a.steps.length], ["them", 4, 7]); is(r(war(foes([F109, 4, "capO"]), { pair: Object.fromEntries(a.pairs.map((x) => [x.a.id, a.defenders[0].id])) })).issues.some((i) => /2 are not/.test(i.text)), true);
    });
    test("45.16: with equal numbers the side with the initiative attacks", () => { const g = aloft([up([lot(HUR, 2)], "capO")]), o = war(foes([F109, 2, "capD"])); has(E.dogfight(g, o), "who has the initiative"); is(E.dogfight(g, { ...o, init: "us" }).att, "us"); });
    test("45.32: only the excess attacks screened planes", () => {
      const g = aloft([up([lot(HUR, 12)], "capO")]), o = war(foes([F109, 5, "capD"], ["de|He. 111", 12, "bomb"])); let r = E.dogfight(g, o); is(r.later, true); const w2 = { ...o, roll: {} }; for (const x of r.steps) w2.roll[x.id] = 66; r = E.dogfight(g, w2); is([r.chases[0].limit, r.chases[0].side, r.seconds.filter((x) => x.to).length, r.chases[0].prey[0].form], [7, "us", 7, 1]); const all = Object.fromEntries(r.chases[0].pool.map((p) => [p.id, r.chases[0].prey[0].id])); has(E.dogfight(g, { ...w2, second: all }), "Only the 7");
      const s = r.steps.filter((x) => x.wave === 2); is([s.length, s[0].a.side], [14, "them"]); const hold = E.dogfight(g, { ...w2, hold: true }); is(hold.done, true);
    });
    test("45.34: a bomber fires at each attacker, a dive bomber at one", () => { const g = aloft([up([lot(HUR, 3)], "capO")]), n = (t) => E.dogfight(g, war(foes([t, 1, "bomb"]))).steps.filter((x) => x.a.side === "them").length; is([n("de|He. 111"), n("de|Ju. 87B")], [3, 1]); });
    test("40.22, 40.27: an escort fights where its bombers are caught on the way", () => {
      const o = war(foes([F109, 3, "capO"]), { skip: { "+9001": true, "+9002": true } }), raid2 = up([lot(BLEN, 6, { load: "bomb" })], "bUnits", { to: "D3020" }), esc2 = (to) => up([lot(HUR, 3)], "capD", { id: 2, to }), bad = (g) => E.dogfight(g, o).issues.filter((i) => i.level === "illegal").length;
      is([bad(aloft([raid2, esc2("D3020")])), bad(aloft([esc2("D3020")])), bad(aloft([raid2, esc2("D3022")]))], [0, 1, 1]);
    });
    test("45.14, 45.12: who may start a fight", () => { const g = aloft([up([lot(HUR, 3)], "capD")]), o = war(foes([F109, 4, "capD"])); has(E.dogfight(g, o), "Neither side must"); is(E.dogfight(g, { ...o, theyStart: true }).issues.filter((i) => i.level === "stop"), []); const b = aloft([up([lot(BLEN, 3, { load: "bomb" })], "bUnits")]); has(E.dogfight(b, war(foes(["de|He. 111", 4, "bomb"]))), "no air combat"); });
    test("45: losses leave the squadron, and fighters wait for a roll", () => {
      const g = aloft([up([lot(HUR, 4)], "capO")]), o = rollAll(g, war(foes([F109, 4, "capD", "3"]), { init: "them" }), (x) => (x.a.side === "them" ? 11 : 66)), a = E.fightAir(g, o); clean2(a); const n = doit(g, a); is([E.air(n).sq.a, E.air(n).shot.length, a.foe[0].n, a.foe[0].crew], [undefined, 4, 4, "3"].map((x, i) => (i ? x : E.air(n).sq.a))); is(sum2(lots(n)), 0); is(E.air(n).out[0].fought, ["D3012"]); { const w = E.clone(g); for (const l of w.air.sq.a.lots) l.gun = true; const x = E.fightAir(w, rollAll(w, war(foes([F109, 4, "capD", "3"]), { init: "us" }), 11)); is(lots(doit(w, x)).every((l) => !l[3]), true, "guns fired"); } is(E.flownNow(n, E.air(n).sq.a), 4);
      has(E.fightAir(g, war(foes([F109, 4, "capD"]), { init: "us" })), "still to roll"); const ids = E.air(n).shot.map((x) => x.id), b = E.bailOut(n, { ...E.newWar(), bail: { [ids[0]]: 1, [ids[1]]: 2, [ids[2]]: 3, [ids[3]]: 6 } }); clean2(b); const m = doit(n, b); is([E.air(m).shot.length, sum2(lots(m)), E.air(m).sq.a.lots[0].hurt], [0, 1, "t"]);
      no(by1(m, { jobs: { 0: { fuel: 1 } } }), "repair it first"); const c = E.mendPlanes(m, B); clean2(c); const z = doit(m, c); is([z.stocks[B].fuel, z.stocks[B].stores, z.air.sq.a.lots[0].wait], [99, 19, E.ordOf(m) + 3]); is(sum2(lots(E.endStage(m))), 0); is(sum2(lots(E.endStage(z))), 1); m.rulings = { ...m.rulings, airLimp: "keep" }; is(sum2(lots(E.endStage(m))), 1);
    });
    test("45.66: a rated pilot is found again and rests three stages", () => {
      const g = aloft([up([lot(HUR, 1)], "capO")]); g.air.pilots = [{ id: 5, r: 3, nat: "cw", sq: "a", ready: 0, t: HUR, out: 9001, used: "40/2" }]; is(E.dogfight(g, war(foes([F109, 1, "capD"]), { init: "us" })).ours, 1); is(E.airRoster(g, war([])).us[0].pilot, 3);
      const n = doit(g, E.fightAir(g, rollAll(g, war(foes([F109, 1, "capD"]), { init: "us" }), (x) => (x.a.side === "them" ? 11 : 66)))); is(E.air(n).pilots, []); const s = E.air(n).shot[0], back = (d) => E.air(doit(n, E.bailOut(n, { ...E.newWar(), bail: { [s.id]: d } }))).pilots.map((p) => [p.id, p.ready, p.out]); is(back(2), [[5, E.ordOf(n) + 3, undefined]]); is(back(3), []);
    });
    test("39.35 to 39.37: who may turn back", () => {
      const g = aloft([up([lot(BLEN, 12, { load: "bomb" })], "bUnits"), up([lot(HUR, 12)], "capD", { id: 2 })]), k = E.crewsOf(g, 9001)[0].key, h = E.crewsOf(g, 9002)[0].key, go = (n, turn, o = {}) => E.turnBack(g, war(foes([F109, n, "capO"]), { turn, ...o })); clean2(go(40, { [k]: true })); clean2(go(48, { [k]: true })); no(go(50, { [k]: true }), "13 needed"); clean2(go(50, { [h]: true })); no(go(40, { [k]: true, [h]: true }), "0 fighters to screen");
      const n = doit(g, go(40, { [k]: true })); is([E.flightNow(n, E.air(n).out[0]).bomb, E.flightNow(g, E.air(g).out[0]).bomb], [0, 72]); is(E.dogfight(n, war(foes([F109, 1, "capO"]))).us.length, 12); const slow = aloft([up([lot("cw|Skua Mk. II", 3)], "capD")]); no(E.turnBack(slow, war(foes([F109, 1, "capD"]), { turn: { [E.crewsOf(slow, 9001)[0].key]: true } })), "at most 10 lower"); const off = aloft([up([lot(HUR, 3)], "capO")]); no(E.turnBack(off, war(foes([F109, 1, "capD"]), { turn: { [E.crewsOf(off, 9001)[0].key]: true } })), "may not avoid");
    });
    test("40.34, 41.47: scrambled fighters and night searches", () => {
      const g = aloft([up([lot(HUR, 6)], "scramble", { far: { [B]: 5 } })]), x = E.seekers(g); is([x.length, x[0].take, x[0].find], [1, 4, null]); const o = war(foes([F109, 1, "capD"])); is(E.dogfight(g, o).us.length, 0); const yes = doit(g, E.seek(g, { ...o, seek: { [`${x[0].key}.take`]: 4 } })); is(E.dogfight(yes, o).us.length, 6); const nope = doit(g, E.seek(g, { ...o, seek: { [`${x[0].key}.take`]: 5 } })); is([E.dogfight(nope, o).us.length, E.seekers(nope).length], [0, 0]);
      const n = aloft([up([lot(HUR, 6)], "capO", { night: true })]), nf = aloft([up([lot("cw|Beaufighter Mk. IF", 6)], "capO", { night: true })]); is([E.seekers(n)[0].find, E.seekers(nf)[0].find], [1, 3]);
    });
    test("40.23: offensive CAP covers the next hexes by day with three planes", () => { const at = (n, o = {}) => E.dogfight(aloft([up([lot(HUR, n)], "capO", o)]), war(foes([F109, 1, "capD"]), { place: "D3013", ...(o.night ? { night: true } : {}) })).us.length; is([at(3), at(2)], [3, 0]); });
    test("46.3: columns, density and night", () => { const c = (p, n, night) => E.flakColumn(p, "o", n, night).col; is([c(0, 0), c(1, 12), c(4, 23), c(5, 24), c(5, 36), c(5, 48), c(40, 48), c(4, 12, true), c(5, 24, true)], [-1, 0, 0, 2, 3, 4, 9, -1, 1]); is(E.flakColumn(8, "c", 48).col, 1); });
    test("46: enemy flak at our planes", () => {
      const g = aloft([up([lot(BLEN, 24, { load: "bomb" })], "bUnits"), up([lot(HUR, 7)], "flak", { id: 2 }), up([lot(HUR, 3)], "capD", { id: 3 })]), o = war([], { aa: { heavy: 10, light: 1, ship: 0, other: 5 } }), a = E.flakOnUs(g, o); is([a.hush, a.cut, a.full, a.groups.map((x) => [x.sect, x.points, x.col])], [2, 1, 10, [["o", 10, 3], ["c", 10, 2]]]); has(a, "still to roll");
      const w2 = { ...o, fd: { f9001: 64, c: 53 }, fb: { f9001: 56 } }; has(E.flakOnUs(g, w2), "at random"); const u = E.airRoster(g, w2).us.map((p) => p.id), hit = { f9001: u.slice(0, 2), c: [u[u.length - 1]] }, b = E.flakOnUs(g, { ...w2, hit, back: { f9001: u.slice(2, 4) } }); clean2(b); const n = doit(g, b); is([E.flightNow(n, n.air.out[0]).n, E.flightNow(n, n.air.out[0]).all, E.air(n).shot.length], [20, 22, 1]); is(E.flightNow(n, n.air.out[0]).bomb, 120);
    });
    test("46.26: strafing and dive bombing are one group, and light weapons count", () => { const g = aloft([up([lot("de|Ju. 87B", 6, { load: "bomb" })], "bUnits"), up([lot("de|Bf. 110", 6)], "sInf", { id: 2 })], { side: "ax" }), a = E.flakOnUs(g, war([], { aa: { heavy: 4, light: 0, ship: 0, other: 5 } })); is(a.groups.map((x) => [x.sect, x.planes.length, x.points]), [["e", 12, 9]]); });
    test("41.85: flak printed for Tripoli", () => { const g = aloft([up([lot(WELL, 6, { at: "Luqa", load: "bomb" })], "bPort", { to: "Tripoli" })]); is(E.flakOnUs(g, war([], { place: "Tripoli" })).full, 26); });
    test("46.27, 50.2: our flak pays ammunition for each target group", () => {
      const key = find((u) => u.side === "cw" && (u.groups || []).some((x) => x.w === "cw|Heavy AA (3.7\")")), g = sky([]); g.units.h = unit("h", key, { hex: "D3012", groups: [{ w: "cw|Heavy AA (3.7\")", toe: 4 }, { w: "cw|Light AA (Bofors 40mm)", toe: 3 }] }); g.stocks.D3012 = { ammo: 30, fuel: 0, stores: 0, water: 0 };
      const o = war(foes(["de|He. 111", 12, "bomb"], [F109, 6, "capD"], [F109, 6, "flak"])), a = E.flakOnThem(g, o); is([a.full, a.cut, a.ammo, a.groups.length], [17, 2, 28, 2]); const w2 = { ...o, ud: { bbomb1: 11, c: 32 }, ub: { bbomb1: 11 }, uhit: { c: ["1.0"] } }, b = E.flakOnThem(g, w2); clean2(b); is(b.foe.map((x) => x.n), [12, 5, 6]); is(doit(g, b).stocks.D3012.ammo, 2); no(E.flakOnThem({ ...g, stocks: { ...g.stocks, D3012: { ammo: 3, fuel: 0, stores: 0, water: 0 } } }, w2), "ammunition");
    });
    test("40.18: your own aces gain a rating for each five planes", () => {
      const g = aloft([up([lot(HUR, 6)], "capO")]); g.rulings = { ...g.rulings, aces: "yes" }; is(E.pilotsDue({ ...g, gt: 11 }), []); has(E.addPilots(g, { n: 1, r: 2, nat: "cw" }), "no rated pilots");
      const shoot = (x) => rollAll(x, war(foes([F109, 1, "capD"]), { init: "us" }), (y) => (y.a.side === "us" ? 11 : 66)), a = doit(g, E.fightAir(g, shoot(g))), men = E.air(a).pilots; is(men.map((p) => [p.r, p.kills, p.nat]), [[0, 1, "cw"]]);
      const b = E.clone(g); b.air.pilots = [{ ...men[0], kills: 4, back: undefined }]; is(E.air(doit(b, E.fightAir(b, shoot(b)))).pilots.map((p) => [p.r, p.kills]), [[1, 5]]);
    });
    test("45.7: without its tanks a fighter fights better and reaches less far", () => { const T = "cw|P-40 Tomahawk", g = aloft([up([lot(T, 3)], "capO")]), k = E.crewsOf(g, 9001)[0].key, m = (o) => E.airRoster(g, war([], o)).us[0].man; is([m({}), m({ jet: { [k]: true } })], [27, 32]); const o = war(foes([F109, 3, "capD"]), { jet: { [k]: true }, init: "us" }), n = doit(g, E.fightAir(g, rollAll(g, o, 66))); is(E.crewsOf(n, 9001)[0].l.short, true); });
    test("37.23: fighters entered as lost may still be looked for", () => { const g = aloft([up([lot(HUR, 6)], "capD")]), key = E.crewsOf(g, 9001)[0].key, n = doit(g, E.comeHome(g, { id: 9001, lost: { [key]: 2 }, search: true })); is([E.air(n).shot.length, sum2(lots(n)), Object.keys(E.air(n).sq.a.lots[0]).includes("armed")], [2, 4, false]); is((E.air(doit(g, E.comeHome(g, { id: 9001, lost: { [key]: 2 } }))).shot || []).length, 0); });
    test("The screens load", () => is(["Supply", "Fight", "Repair", "Replace", "Port", "Build", "Patrol", "AirWar", "AirHit", "Air", "Turn", "Pilot"].filter((k) => typeof window[`CNA${k}UI`] !== "function"), []));
    const settled = (g, o) => { const w2 = { ...o, roll: {} }; for (const x of E.dogfight(g, o).steps) w2.roll[x.id] = 66; return E.dogfight(g, w2); };
    test("41.16: a fighter-bomber with its bombs fights as a bomber", () => {
      const g = aloft([up([lot(HUR, 3)], "capO")]), n = (f) => E.dogfight(g, war([f])).steps, one = foes(["de|Bf. 110", 1, "bomb"])[0], row = E.planeOf("de|Bf. 110").rows.findIndex((r) => r.bomb), steps = n({ ...one, row }); is(steps.map((x) => x.a.side), ["them", "them", "them", "us", "us", "us"]);
      const HB = "cw|Hurricane Mk. IIB", k = E.planeOf(HB).rows.findIndex((r) => r.bomb && !r.only), h = aloft([up([lot(HB, 1, { row: k, load: "bomb" })], "bUnits")]), key = E.crewsOf(h, 9001)[0].key, shots = (o) => E.dogfight(h, war(foes([F109, 3, "capO"]), o)).steps.filter((x) => x.a.side === "us").length; is([shots({}), shots({ jet: { [key]: 1 } })], [3, 1]);
    });
    test("41.65: planes looking for convoys are never attacked", () => { const lane = `lane:${E.REF.sea.lanes[0].id}`, g = aloft([up([lot("cw|Sunderland Mk. I", 3)], "vRecon", { to: lane, kind: "s" })]); is(E.flightsAt(g, war([], { place: lane })), []); is(E.airRoster(g, war(foes(["de|Ju. 88D", 2, "recon"]), { place: lane })).them, []); is(E.airRoster(g, war(foes(["de|Ju. 88D", 2, "recon"]))).them.length, 2); });
    test("45.21, 46.26: each enemy mission has its own formation and target group", () => { const two = (m) => war(foes(["it|S.M. 79 Sparviero", 12, "bomb"], ["it|B.R. 20 Cicogna", 12, "bomb", "", { m }]), { extra: 9 }), see = (m) => [E.airRoster(sky([]), two(m)).them[0].form, E.flakOnThem(sky([]), two(m)).groups.map((x) => [x.key, x.dense])]; is(see(1), [2, [["bbomb1", 1]]]); is(see(2), [1, [["bbomb1", 0], ["bbomb2", 0]]]); });
    test("40.77: ships and light guns off our books can be suppressed, heavy guns not", () => { const r = (o) => { const a = E.flakOnThem(sky([]), war(foes(["de|He. 111", 6, "bomb"]), { place: "Malta", sup: 9, ...o })); return [a.cut, a.full]; }; is([r({ extra: 12 }), r({ heavy: 12 })], [[3, 9], [0, 12]]); });
    test("41.47: defensive CAP searches at night unless it escorts our own mission", () => { const BF = "cw|Beaufighter Mk. IF", cap = up([lot(BF, 4)], "capD", { night: true }), o = war(foes(["de|He. 111", 4, "bomb"]), { night: true, weStart: true }), g = aloft([cap]), x = E.seekers(g); is([x.length, x[0].take, x[0].find, E.dogfight(g, o).us.length], [1, null, 3, 0]); is(E.dogfight(doit(g, E.seek(g, { ...o, seek: { [`${x[0].key}.find`]: 3 } })), o).us.length, 4); is(E.seekers(aloft([cap, up([lot(WELL, 4, { load: "bomb" })], "bPort", { id: 2, night: true })])), []); });
    test("45.15: planes without defensive CAP are not screened", () => {
      const made = (what) => aloft([up([lot(HUR, 8)], what), up([lot(BLEN, 6, { load: "bomb" })], "bUnits", { id: 2 })]), o = war(foes([F109, 6, "capO"])), r = settled(made("capO"), o); is(r.chases.map((c) => [c.side, c.limit, c.screened]), [["them", 6, false]]); has(r, "no defensive CAP"); is(settled(made("capD"), o).chases, []); is(settled(made("capO"), { ...o, hold: { them: true } }).done, true);
    });
    test("39.31: no mission turns back once it has fought anywhere", () => { const g = aloft([up([lot(BLEN, 6, { load: "bomb" })], "bUnits", { fought: ["D3010"] })]); no(E.turnBack(g, war([], { turn: { [E.crewsOf(g, 9001)[0].key]: 6 } })), "after it has fought"); });
    test("39.34, 45.7: part of a group may turn back or drop its tanks", () => {
      const g = aloft([up([lot(BLEN, 12, { load: "bomb" })], "bUnits")]), a = E.turnBack(g, war([], { turn: { [E.crewsOf(g, 9001)[0].key]: 5 } })); clean2(a); const n = doit(g, a), now = E.flightNow(n, n.air.out[0]); is([now.n, now.all, now.bomb], [7, 12, 42]);
      const T = "cw|P-40 Tomahawk", h = aloft([up([lot(T, 6)], "capO")]), o = war(foes([F109, 1, "capD"]), { jet: { [E.crewsOf(h, 9001)[0].key]: 2 } }); is(E.airRoster(h, o).us.map((p) => p.man), [32, 32, 27, 27, 27, 27]); const m = doit(h, E.fightAir(h, rollAll(h, o, 66))); is(E.crewsOf(m, 9001).map((x) => [x.l.n, !!x.l.short]).sort(), [[2, true], [4, false]]);
    });
    test("45.62: repair as many as the supplies allow, or fewer", () => {
      const g = sky([sq("a", [lot(HUR, 3, { hurt: "t", fuel: false, fit: false, gun: false })])]); g.stocks[B] = { ammo: 0, fuel: 50, stores: 2, water: 0 }; const key = E.mendPlanes(g, B).all[0].key, a = E.mendPlanes(g, B), n = doit(g, a), l = E.air(n).sq.a.lots; clean2(a); is([a.n, l.filter((x) => x.hurt)[0].n, l.filter((x) => x.wait)[0].n, n.stocks[B].stores], [2, 1, 2, 0]); is(E.mendPlanes(g, B, { [key]: 1 }).n, 1); no(E.mendPlanes(g, B, { [key]: 3 }), "3 needed");
      let z = n; for (let i = 0; i < 4; i++) z = E.endStage(z); is(E.air(z).sq.a.lots.some((x) => x.wait != null), false);
    });
    test("40.23: the CAP zone counts every fighter over the hex", () => { const g = aloft([up([lot(HUR, 2)], "capO"), up([lot(HUR, 2)], "capO", { id: 2 })]); is(E.dogfight(g, war(foes([F109, 1, "capD"]), { place: "D3013" })).us.length, 4); });
    test("39.44: night missions are not caught on their way", () => { const g = aloft([up([lot(WELL, 6, { load: "bomb" })], "bPort", { night: true })]); has(E.dogfight(g, war(foes([F109, 2, "capO"]), { place: "D3011", night: true, skip: { "+9001": true } })), "may not be caught"); });
    test("45.6: a rated pilot marked shot down at landing is looked for, and nothing else changes", () => {
      const g = aloft([up([lot(HUR, 2)], "capD")]); g.air.pilots = [{ id: 5, r: 3, nat: "cw", sq: "a", ready: 0, t: HUR, out: 9001, used: "40/2" }]; const was = JSON.stringify(g), n = doit(g, E.comeHome(g, { id: 9001, lost: { [E.crewsOf(g, 9001)[0].key]: 1 }, dead: [5], search: true })); is([JSON.stringify(g) === was, n.air.shot[0].man.id, n.air.pilots.length], [true, 5, 0]);
    });
    test("46: a rated pilot turned back by flak is out of later fights", () => {
      const g = aloft([up([lot(HUR, 6)], "sInf")]); g.air.pilots = [{ id: 5, r: 4, nat: "cw", sq: "a", ready: 0, t: HUR, out: 9001, used: "40/2" }]; const key = E.crewsOf(g, 9001)[0].key, few = doit(g, E.turnBack(g, war([], { turn: { [key]: 2 } }))), all = doit(g, E.turnBack(g, war([], { turn: { [key]: 6 } }))); is([E.airRoster(few, war([])).us[0].pilot, few.air.pilots[0].back, all.air.pilots[0].back], [4, undefined, true]); is(doit(all, E.comeHome(all, { id: 9001 })).air.pilots[0].back, undefined);
    });
    test("Missions saved in the air by an earlier version keep guns and bombs", () => { const g = aloft([up([lot(BLEN, 6)], "bUnits", { bomb: 36, tac: 18 })]); for (const l of g.air.sq.a.lots) { delete l.armed; delete l.with; } is(E.flightNow(g, g.air.out[0]).bomb, 0); E.airUpgrade(g); const now = E.flightNow(g, g.air.out[0]); is([now.bomb, now.tac], [36, 18]); g.air.sq.a.lots[0].with = ""; E.airUpgrade(g); is(E.flightNow(g, g.air.out[0]).bomb, 0); });
    /* results of attacks */
    const HB2 = E.planeOf(SPIT).rows.findIndex((r) => r.bomb), bombers = (n, what, o = {}, t = BLEN, l = {}) => aloft([up([lot(t, n, { load: "bomb", ...l })], what, o)]), hit = (o) => ({ ...E.newHit(), id: 9001, ...o }), raid = (what, o) => ({ ...E.newRaid(), what, place: "C1010", ...o }), last = (g) => g.log[g.log.length - 1].lines.join(" | "), odd = (s) => s.odds.map(([v, p]) => [v, Math.round(p * 36)]);
    test("41.5, 40.8: columns, shifts and chances", () => {
      const s = (pts, sh = 0, r = "") => E.strike("bomb", "air_facility_or_port", pts, sh, r); is([s(0).col, s(1).col, s(20).col, s(21).col, s(471).col, s(9999).col], [-1, 0, 0, 1, 10, 10]); is([s(20, -1).col, s(20, -1).mean, s(9999, 2).col], [-1, 0, 10]); is(odd(s(130)), [[0, 18], [1, 14], [2, 4]]); is([s(130, 0, 36).result, s(130, 0, 41).result, s(130, 0, 63).result, s(130, 0, 37).result], [0, 1, 2, null]); is([s(15).next, s(100).next, s(500).next, s(15, -2).next], [6, 21, null, 26]);
      const g = (tac, sh, r) => E.strike("strafe", null, tac, sh, r); is([g(5, 0, 64).result, g(5, 0, 63).result, g(46, 0, 65).result, g(5, 1, 61).result, g(5, -1, 66).result], [1, 0, 3, 1, 0]); is([E.strike("torpedo", "trucks_flak_units_fleet", 13).col, E.strike("bomb", "trucks_flak_units_fleet", 13).col], [2, 0]);
    });
    test("38.43, 50.15: guns need ammunition again once they have fired", () => {
      const load = (g) => { for (const l of g.air.sq.a.lots) l.gun = l.armed = true; return g; }, gun = (g) => g.air.sq.a.lots.map((l) => l.gun), s = load(aloft([up([lot(HUR, 6)], "sInf")])), o = hit({ shots: [{ tac: "", roll: 11, sum: "" }] }); is(gun(s), [true]); is(gun(doit(s, E.hitThem(s, o))), [false]);
      const q = aloft([up([lot(BLEN, 6, { load: "bomb" })], "bUnits"), up([lot(HUR, 6)], "flak", { id: 2 })]); for (const x of "ab") q.air.sq[x].lots[0].gun = true; const z = E.flakOnUs(q, war([], { aa: { heavy: 0, light: 2, ship: 0, other: 0 } })); is([z.cut, z.full], [2, 0]); const m = doit(q, z); is([!!m.air.sq.a.lots[0].gun, !!m.air.sq.b.lots[0].gun], [true, false]);
      const b = load(bombers(6, "bRoad")); is(gun(doit(b, E.hitThem(b, hit({ roll: { bomb: 11 } })))), [true]); const p = load(bombers(6, "bPort", { to: "C4807" }, SPIT, { row: HB2 })), r = E.hitThem(p, hit({ roll: { bomb: 11 } })); is([r.halves, gun(doit(p, r))], [18, [false]]);
    });
    test("25.16: a destroyed fortification still covers infantry against strafing", () => {
      const g = game(); is(E.shiftFor(g, "sInf", { ruin: true }), -1); const s = aloft([up([lot(HUR, 6)], "sInf", { to: "D3020" })]); s.works.hexes.D3020 = { fort: 0, top: 1 }; const sh = (o) => E.hitThem(s, hit(o)).parts[0].shift; is([sh({}), sh({ fort: "0" }), sh({ fort: "ruin" })], [-1, 0, -1]);
    });
    test("8.87: the crews in Tripoli ready any plane there", () => {
      const F = "de|Bf. 109E", g = sky([sq("a", [lot(F, 6, { at: "Tripoli", fuel: false, fit: false, gun: false })], { nat: "de" })], { side: "ax" }), o = { sq: "a", by: "@Tripoli", jobs: { 0: { fuel: 6, fit: 6 } }, gun: true, die: 1 }, a = E.readyPlanes(g, o); clean2(a); is(a.r.mod, 1); const l = doit(g, a).air.sq.a.lots; is([l.every((x) => x.fuel && x.gun), l.some((x) => x.fit)], [true, true]);
      no(E.readyPlanes(g, { ...o, by: "a" }), "cannot be served"); g.rulings.airOff = "sgsu"; no(E.readyPlanes(g, o), "no crews of its own"); g.rulings.airOff = "none"; no(E.readyPlanes(g, { ...o, by: "@D3010" }), "no crews of its own"); is(E.fieldCrew(g, "Kabrit"), false);
      g.air.sq.a.lots = [lot(F, 6, { at: "Tripoli", fit: false })]; const one = { sq: "a", by: "@Tripoli", jobs: { 0: { fit: 1 } }, die: 6 }, n = doit(g, E.readyPlanes(g, one)), i = n.air.sq.a.lots.findIndex((l) => !l.fit); no(E.readyPlanes(n, { ...one, jobs: { [i]: { fit: 1 } } }), "already rolled"); const d = E.clone(g); Object.assign(d.air.sq.a, { base: "Tripoli", dead: true, sgsu: false }); clean2(E.readyPlanes(d, one));
    });
    test("8.87: planes in Tripoli need no SGSU", () => { const g = { side: "ax", rulings: E.defaultRulings() }; is([E.bareOk(g, "Tripoli"), E.bareOk({ ...g, rulings: { airOff: "sgsu" } }, "Tripoli"), E.bareOk(g, "D3010")], [true, false, false]); });
    test("25.23, 41.31, 40.8: fortification shifts and their house rules", () => {
      const g = game(), sh = (w, o) => E.shiftFor(g, w, o); is([sh("bUnits", { fort: 2 }), sh("bUnits", { fort: 1 }), sh("bUnits", { fort: 2, cls: "armor" }), sh("bTrucks", { fort: 2 }), sh("bField", { fort: 2 }), sh("bFort", { fort: 2 })], [-1, -1, -1, -2, 0, 0]); is([sh("sInf", {}), sh("sInf", { fort: 1 }), sh("sInf", { fort: 2 }), sh("sTanks", { fort: 1 }), sh("sTanks", { fort: 2 }), sh("sTrucks", {}), sh("sTrucks", { first: true }), sh("sDump", {}), sh("sDump", { fort: 1 })], [0, -1, -2, 0, -1, 1, 0, 1, 0]);
      g.rulings = { ...g.rulings, bombFort: "barrage", strafeOpen: "all" }; is([sh("bUnits", { fort: 2 }), sh("bUnits", { fort: 2, cls: "armor" }), sh("sInf", {})], [-2, 0, -1]);
    });
    test("41.3: a bombing mission of ours is worked out once, with what is left of it", () => {
      const g = bombers(10, "bUnits"); has(E.hitThem(g, hit()), "roll two dice"); const a = E.hitThem(g, hit({ roll: { bomb: 66 } })); clean2(a); is([a.parts[0].points, a.parts[0].col], [60, 2]); const n = doit(g, a); is(n.air.out[0].hit, true); no(E.hitThem(n, hit({ roll: { bomb: 11 } })), "already been worked out"); is(E.hitThem(g, hit({ cls: "armor", roll: { bomb: 66 } })).parts[0].result, a.parts[0].result - 1);
      const night = bombers(10, "bPort", { night: true, to: "C4807" }); is(E.hitThem(night, hit()).parts[0].points, 30); g.air.sq.a.lots[0].back = true; is(E.hitThem(g, hit()).blocked, true);
      is(E.comeHome(n, { id: 9001 }).issues.length, 0); has(E.comeHome(bombers(3, "bDump"), { id: 9001 }), "not been worked out");
    });
    test("39.2, 40.66: planes with D capability strafe the target they bomb, and ports add half the TacAir", () => {
      const f = (what, o) => bombers(10, what, o, SPIT, { row: HB2 }), p = (g, o) => E.hitThem(g, hit(o)).parts.map((x) => [x.what, x.points]); is(p(f("bDump")), [["bDump", 40], ["sDump", 60]]); is(p(f("bUnits"), { cls: "armor" }), [["bUnits", 40]]); is(p(bombers(10, "bDump")), [["bDump", 60]]); is(p(f("bPort", { to: "C4807" })), [["bPort", 70]]);
      const g = aloft([up([lot(BLEN, 10, { load: "bomb" })], "bPort", { to: "C4807" }), up([lot(HUR, 5)], "sPort", { id: 2, to: "C4807" })]), tac = E.planeOf(HUR).rows[0].tac * 5; is(p(g), [["bPort", 60 + Math.floor(tac / 2)]]); has(E.hitThem(g, hit({ id: 9002 })), "Choose a mission"); const n = doit(g, E.hitThem(g, hit({ roll: { bomb: 66 } }))); is(n.air.out.map((x) => x.hit), [true, true]); is([E.portNow(g, "Tobruk").level - E.portNow(n, "Tobruk").level, E.portOf(n, "Tobruk").bomb], [1, 1]);
    });
    test("40.61: strafing planes are shared among targets, and planes and tanks need a second roll", () => {
      const g = aloft([up([lot(HUR, 10)], "sInf")]), tac = E.flightNow(g, g.air.out[0]).tac, two = (x, y) => hit({ shots: [{ tac: x, roll: 11, sum: "" }, { tac: y, roll: 11, sum: "" }] }); is(E.hitThem(g, two(10, "")).parts.map((p) => p.points), [10, tac - 10]); no(E.hitThem(g, two(tac, 5)), "TacAir"); clean2(E.hitThem(g, two(10, "")));
      const h = aloft([up([lot(HUR, 10)], "sPlanes")]), one = (sum) => hit({ shots: [{ tac: "", roll: 66, sum }] }), r = E.hitThem(h, one("")).parts[0].result; has(E.hitThem(h, one("")), "enter the sum"); is([E.hitThem(h, one(6 * r + 1)).blocked, E.hitThem(h, one(r)).blocked], [true, false]); g.weather = { kind: "sandstorm", maps: ["D"], set: true }; no(E.hitThem(g, two(10, "")), "sandstorm");
    });
    test("41.37 to 41.39: works, roads, ports and pipelines on our books change", () => {
      const at = (what, o, more = {}) => bombers(40, what, { to: "C4807", ...o }, WELL, more), roll = hit({ roll: { bomb: 66 } }); const n = doit(at("bFort"), E.hitThem(at("bFort"), roll)); is([E.fortAt(n, "C4807").level, n.air.bombed.C4807], [1, "40/2"]); n.air.out.push({ ...n.air.out[0], hit: false, id: 9001 }); n.air.out.shift(); no(E.hitThem(n, roll), "One level was already bombed");
      const road = at("bRoad", { to: "D3012" }), w = (line) => E.worksAt(doit(road, E.hitThem(road, { ...roll, line })), "D3012"); is([w("road").road, w("rail").rail], ["cut", "cut"]); has(E.hitThem(at("bPort", { to: "D3012" }), roll), "is not a port");
      const pipe = aloft([up([lot(HUR, 20)], "sPipe")]); pipe.places = { D3012: { pipe: "pipe" } }; const s = (r) => doit(pipe, E.hitThem(pipe, hit({ shots: [{ tac: "", roll: r, sum: "" }] }))).places.D3012.pipe; is([s(11), s(66)], ["pipe", ""]);
    });
    test("41.39A: one die for each six bombers against their average load", () => {
      is(E.mineSets(Array(13).fill(6), [1, 2]).map((x) => [x.need, x.hit]), [[1, true], [1, false]]); is(E.mineSets([5, 5, 5, 5, 5, 5], [1])[0].need, 0); is(E.mineSets(Array(6).fill(31), [6])[0].hit, true); is(E.mineSets([31, 1, 31, 31, 31, 31, 31], [])[0].avg, 31);
      const g = bombers(12, "bMine", { to: "C4807" }, BLEN, { load: "mine" }); has(E.hitThem(g, hit()), "one die for each six"); const n = doit(g, E.hitThem(g, hit({ dice: { 0: 1, 1: 5 } }))); is(E.portOf(n, "Tobruk").mines, 1); has(E.hitThem(bombers(5, "bMine", { to: "C4807" }, BLEN, { load: "mine" }), hit()), "fewer than six");
    });
    test("41.31, 41.9: the enemy pins units, which then lose half their CPA and may not fight by choice", () => {
      const g = game(unit("i", INF10, { groups: [{ w: null, toe: 6 }] }), crusaders()), o = raid("bUnits", { bomb: 200, roll: 66 }), res = E.hitUs(g, o).r.part.result; is(res > 1, true); const a = E.hitUs(g, { ...o, pin: { i: true } }); clean2(a); const n = doit(g, a); is([n.units.i.flags.pinned, n.units.t.flags.pinned], [true, false]);
      no(E.hitUs(g, { ...o, bomb: 20, roll: 11, pin: { i: true, t: true } }), "a tank or gun unit counts as two"); is(E.hitUs(g, { ...o, cls: "armor" }).r.part.result, res - 1);
      const zoc = (x, p = {}) => E.planMove(x, plan(["i"], [{ terrain: "clear", hex: "C1011", zoc: true }], p)); is(illegal(zoc(n)).some((t) => t.includes("may not enter an enemy Zone")), true); is(illegal(zoc(g)).some((t) => t.includes("pinned")), false); is(illegal(E.planMove(n, plan(["i"], [{ terrain: "clear", hex: "C1011" }], { breakOff: "contact" }))).some((t) => t.includes("may not leave it")), true);
      const half = (first) => { const x = { ...n, guide: { firsts: { "40/1": first } } }; return E.planMove(x, plan(["i"], [{ terrain: "clear", hex: "C1011" }], { half: "enemy" })).issues.some((i) => i.level === "illegal" && i.cite === "41.92"); }; is([half("them"), half("us"), half("")], [true, false, false]);
      const f = { ...E.newFight(), kind: "assault", role: "att", hexes: { C1010: true }, use: { "i.0": 6 } }; no(E.recordFight(n, f), "pinned by bombing"); is(E.endStage(n).units.i.flags.pinned, false);
    });
    test("40.62, 41.32: trucks are lost with their cargo, evenly", () => {
      const v = E.makeConvoy("v", "Convoy 1", { medium: 10 }, "C1010", "cw"); v.cargo = { ammo: 10, fuel: 300, stores: 45, water: 0 }; const i = unit("i", INF10, { trucks: { light: 0, medium: 4, heavy: 0 } }), g = game(v, i), a = E.hitUs(g, raid("sTrucks", { unit: "v", tac: 50, roll: 66 })); clean2(a); is(a.r.part.result, 3); const n = doit(g, a); is([n.units.v.trucks.medium, n.units.v.cargo.ammo, n.units.v.cargo.fuel, n.units.v.cargo.stores], [7, 7, 210, 31]);
      const b = E.hitUs(g, raid("bTrucks", { bomb: 500, roll: 66, lose: { "v.medium": 5 } })); has(b, "must add up to 7"); has(E.hitUs(g, raid("bTrucks", { unit: "i", bomb: 5, roll: 66 })), "only by planes with D"); const all = E.clone(g); all.units.v.trucks.medium = 2; is(doit(all, E.hitUs(all, raid("bTrucks", { bomb: 500, roll: 66 }))).units.v, undefined);
    });
    test("40.61: infantry lost to strafing takes the trucks it rides on", () => {
      const i = unit("i", INF10, { groups: [{ w: null, toe: 6 }], trucks: { light: 0, medium: 8, heavy: 0 } }), g = game(i), a = E.hitUs(g, raid("sInf", { unit: "i", tac: 50, roll: 66 })); clean2(a); const n = doit(g, a); is([n.units.i.groups[0].toe, n.units.i.trucks.medium], [3, 5]); const full = E.clone(g), own = E.oneFire(i); full.units.i.cargo = { ...E.noStock(), ammo: own + 8 * E.REF.trucks.medium.cap.ammo }; is(E.loadOf(full.units.i), 1); is(E.loadOf(doit(full, E.hitUs(full, raid("sInf", { unit: "i", tac: 50, roll: 66 }))).units.i) <= 1 + 1e-9, true, "load after the strafing"); const f = E.clone(g); f.units.i.trucks.medium = 0; is(doit(f, E.hitUs(f, raid("sInf", { unit: "i", tac: 50, roll: 66 }))).units.i.groups[0].toe, 3); has(E.hitUs(g, raid("sInf", { place: "C4807", tac: 9 })), "Major City");
    });
    test("40.64, 41.35: dumps lose a share of everything, rounded up", () => {
      const g = game(E.makeConvoy("v", "Convoy 1", { light: 9 }, "C1010", "cw")); g.stocks.C1010 = { ammo: 101, fuel: 1000, stores: 3, water: 0 }; const a = E.hitUs(g, raid("bDump", { bomb: 500, roll: 66 })); clean2(a); is(a.r.pct, 75); const n = doit(g, a); is([n.stocks.C1010, n.units.v.trucks.light], [{ ammo: 25, fuel: 250, stores: 0, water: 0 }, 1]);
      const s = doit(g, E.hitUs(g, raid("sDump", { tac: 50, roll: 66 }))); is([s.stocks.C1010.fuel, s.units.v.trucks.light], [700, 9]); has(E.hitUs(g, raid("bDump", { place: "C1012", bomb: 9 })), "no supplies");
    });
    test("40.63, 41.36: air facilities and planes on the ground", () => {
      const g = sky([sq("a", [lot(HUR, 12), lot(BLEN, 13)])]), o = (w, x) => raid(w, { place: B, ...x }), a = E.hitUs(g, o("bField", { bomb: 500, roll: 66 })); clean2(a); is([a.r.levels, a.r.share.want], [4, 10]); const n = doit(g, a); is([E.airField(n, B).level, sum2(lots(n)), (n.air.shot || []).length], [2, 15, 0]);
      const s = E.hitUs(g, o("sPlanes", { tac: 50, roll: 66, sum: 9 })); clean2(s); const m = doit(g, s); is([sum2(lots(m)), E.airField(m, B).level], [16, 6]); is(m.air.shot.length, 9); const strip = sky([sq("a", [lot(HUR, 5, { at: "D3015" })], { base: "D3015" })]), z = doit(strip, E.hitUs(strip, raid("bField", { place: "D3015", bomb: 500, roll: 66 }))); is([E.airField(z, "D3015"), sum2(lots(z))], [null, 5]);
      const up2 = aloft([up([lot(HUR, 5)], "capO")]); has(E.hitUs(up2, o("sPlanes", { tac: 50 })), "No planes of ours are on the ground");
    });
    test("40.65: strafed tanks lose at least the Protection rolled, and dummies are exposed", () => {
      const k = find((u) => u.code && E.REF.codes[u.code].cls === "tank" && u.side === "ax" && u.groups.length), w = Object.keys(E.REF.weapons).find((x) => x.startsWith("de|") && E.REF.weapons[x].cat === "tank" && E.ratingsOf(x, 60, E.defaultRulings(), true).prot === 3) || Object.keys(E.REF.weapons).find((x) => x.startsWith("de|") && E.REF.weapons[x].cat === "tank" && E.ratingsOf(x, 60, E.defaultRulings(), true).prot > 1), g = { ...game(unit("t", k, { groups: [{ w, toe: 10 }] })), side: "ax" }, prot = E.ratingsOf(w, 60, E.defaultRulings(), true).prot, a = E.hitUs(g, raid("sTanks", { unit: "t", tac: 50, roll: 66, sum: 10 })); clean2(a); const n = doit(g, a); is(10 - n.units.t.groups[0].toe, Math.ceil(10 / prot)); is(n.markers.length, 1); has(E.hitUs(g, raid("sTanks", { unit: "t", tac: 50, roll: 66, sum: 10, lose: { "t.0": 1 } })), "At least 10");
      g.recon = { seen: [], dummies: [{ id: 5, hex: "C1010", name: "Dummy" }] }; is(E.recon(doit(g, E.hitUs(g, raid("sTanks", { unit: "d:5", tac: 5, roll: 11 })))).dummies, []);
    });
    test("41.33: flak destroyed comes off units with an AA rating", () => { const k = find((u) => u.side === "cw" && !u.hq && u.code && E.REF.codes[u.code].cls === "anti_air" && u.groups.some((x) => x.w)), g = game(unit("f", k)), was = E.toeOf(g.units.f), a = E.hitUs(g, raid("bFlak", { bomb: 500, roll: 11 })); clean2(a); is(was - E.toeOf(doit(g, a).units.f), Math.min(was, 4)); has(E.hitUs(game(unit("i", INF10)), raid("bFlak", { bomb: 500, roll: 11 })), "No flak of ours"); });
    test("41.37, 55.27: enemy raids on our cities, ports and roads", () => {
      const g = game(), n = doit(g, E.hitUs(g, raid("bFort", { place: "C4807", bomb: 500, roll: 66 }))); is(E.fortAt(n, "C4807").level, 1); no(E.hitUs(n, raid("bFort", { place: "C4807", bomb: 500, roll: 66 })), "One level was already"); no(E.hitUs(g, raid("bUnits", { place: "C4807", bomb: 9 })), "level is 1 or less"); const m = doit(g, E.hitUs(g, raid("bMine", { place: "C4807", planes: 12, avg: 33, dice: { 0: 6, 1: 1 } }))); is(E.portOf(m, "Tobruk").mines, 2); no(E.hitUs(g, raid("bRoad", { bomb: 99, night: true })), "coastal hex"); is(E.hitUs(g, raid("bPort", { place: "C4807", bomb: 101, tac: 11, night: true })).r.part.points, 50); is(E.hitUs(g, raid("bPort", { place: "C4807", bomb: 101, tac: 11 })).r.part.points, 106);
      const t = game(); t.places = { C1010: { repair: "temp" } }; const z = doit(t, E.hitUs(t, raid("bFort", { bomb: 500, roll: 66 }))); is(z.works.hexes.C1010.hit, "40/1");
    });
    test("42.2: reconnaissance of land units, both ways", () => {
      const g = aloft([up([lot("cw|Lysander Mk. I", 8)], "recon")]), a = (die, seen = []) => E.scoutThem(g, hit({ die, seen })); is([1, 3, 6].map((d) => a(d).told), [1, 2, 4]); is(E.scoutOdds(48), [[Infinity, 1]]); const n = doit(g, a(3, [{ name: "15th Panzer", type: "tank", mot: true, toe: 5 }])); is(E.recon(n).seen.map((x) => [x.hex, x.name, x.toe]), [["D3012", "15th Panzer", 5]]); no(a(1, [{ name: "x", type: "tank", toe: "" }, { name: "y", type: "tank", toe: "" }]), "tells you of 1 unit"); g.air.out.push({ ...g.air.out[0], id: 9002, what: "bUnits" }); no(a(3), "being bombed");
      const h = game(unit("i", INF10), crusaders()); h.recon = { seen: [], dummies: [{ id: 5, hex: "C1010", name: "Dummy" }] }; is(E.scoutUs(h, { place: "C1010", planes: 1, die: 5 }).tell.map((x) => x.name), [h.units.t.name, "Dummy"]);
    });
    test("42.3: air transport moves supplies and foot units, less what was shot down", () => {
      const BOM = "cw|Bombay Mk. I", mk = (n, sent) => { const g = aloft([up([lot(BOM, n, { row: 1 })], "lift", { to: "D3015", sets: [{ t: BOM, row: 1, n: sent, at: B }], far: { [B]: 5 } })]); g.units.i = unit("i", INF10, { hex: B, groups: [{ w: null, toe: 4 }] }); return g; }, load = (o) => ({ ...E.newCargo(), id: "f9001", ...o }), g = mk(10, 10); is([E.airCargo(g, load()).most.toe, E.airCargo(g, load()).most.tons], [10, 100]);
      const a = E.airCargo(g, load({ units: { i: true }, amt: { ammo: 15 } })); clean2(a); const n = doit(g, a); is([n.units.i.hex, n.units.i.stage.flown, E.landedAt(n, "D3015"), (n.stocks.D3015 || {}).ammo || 0, n.stocks[B].ammo, n.air.out[0].hit], ["D3015", "lift", [{ to: "D3015", s: "ammo", n: 15 }], 0, 85, true]); is([E.endStage(n).stocks.D3015.ammo, E.landedAt(E.endStage(n))], [15, []]); no(E.airCargo(g, load({ units: { i: true }, amt: { ammo: 16 } })), "room for 60 tons"); is(illegal(E.planMove(n, plan(["i"], [{ terrain: "clear", hex: "D3014" }]))).some((t) => t.includes("flown in")), true); is(E.airCargo(n, load({ amt: { ammo: 1 } })).blocked, true);
      const l = mk(8, 10), z = doit(l, E.airCargo(l, load({ amt: { ammo: 20 } }))); is([E.landedAt(z)[0].n, z.stocks[B].ammo], [16, 80]); const t = E.clone(g); t.units.i.trucks.light = 2; no(E.airCargo(t, load({ units: { i: true } })), "still has trucks"); t.fresh = { [B]: [{ s: "ammo", n: 95, cp: 0, cap: 0 }] }; no(E.airCargo(t, load({ amt: { ammo: 10 } })), "came this stage");
    });
    test("42.32: transports that stay at the other end still deliver", () => {
      const g = sky([sq("a", [lot("cw|Bombay Mk. I", 4, { row: 1 })], { role: "transport" })]), a = E.flyMission(g, { what: "stay", to: "D3015", take: { "a.0": 4 } }), n = doit(g, a), h = E.haulers(n); is(h.map((x) => [x.what, x.to, x.go, x.bases]), [["stay", "D3015", 4, [B]]]); const z = doit(n, E.airCargo(n, { ...E.newCargo(), id: h[0].id, amt: { stores: 10 } })); is([E.landedAt(z)[0].n, z.stocks[B].stores], [10, 10]); is(E.airCargo(z, { ...E.newCargo(), id: h[0].id, amt: { stores: 1 } }).blocked, true); is(E.haulers(E.endStage(n)), []);
    });
    test("42.4: airdrops take airborne units, ammunition and stores", () => {
      const g = aloft([up([lot("it|S.M. 81 Pipistrello", 10)], "drop", { sent: 10, far: { [B]: 5 } })]), P = find((u) => /1st Libyan Parachute/.test(u.name)); g.side = "ax"; g.units.p = unit("p", P, { hex: B }); g.units.i = unit("i", find((u) => u.nat === "Italian" && u.code && !u.hq && E.REF.codes[u.code].cls === "infantry" && E.REF.codes[u.code].mob === "foot" && !/Parach/.test(u.name)), { hex: B }); const o = (x) => ({ ...E.newCargo(), id: "f9001", ...x }), a = E.airCargo(g, o({ units: { p: true }, amt: { ammo: 1 } })); clean2(a); const n = doit(g, a); is([n.units.p.hex, n.units.p.stage.own, n.units.p.stage.flown, n.stocks.D3012.ammo], ["D3012", 5, "drop", 1]);
      no(E.airCargo(g, o({ units: { i: true } })), "not an airborne unit"); no(E.airCargo(g, o({ amt: { fuel: 5 } })), "Fuel may not be dropped"); no(E.airCargo(g, o({ units: { p: true }, zoc: true })), "Zone of Control"); g.units.p.dropped = E.ordOf(g) - 11; no(E.airCargo(g, o({ units: { p: true } })), "12 stages"); g.units.p.dropped--; clean2(E.airCargo(g, o({ units: { p: true } })));
    });
    test("45.62: any plane strafed on the ground is repaired on 1 or 2", () => {
      const g = sky([sq("a", [lot(HUR, 1), lot(BLEN, 1)])]), m = doit(g, E.hitUs(g, raid("sPlanes", { place: B, tac: 50, roll: 66, sum: 9 }))), ids = m.air.shot.map((x) => x.id); is([m.air.shot.map((x) => x.t).sort(), sum2(lots(m))], [[BLEN, HUR].sort(), 0]); const n = doit(m, E.bailOut(m, { ...E.newWar(), bail: { [ids[0]]: 2, [ids[1]]: 3 } })); is([n.air.sq.a.lots.length, n.air.sq.a.lots[0].hurt, n.air.shot], [1, "t", []]);
      const air = sky([sq("a", [])]); air.air.shot = [{ id: 7, t: HUR, row: 0, sq: "a", at: B, kind: "t", o: 1 }]; is(doit(air, E.bailOut(air, { ...E.newWar(), bail: { 7: 2 } })).air.sq.a.lots.length, 0);
    });
    test("41.39A: each six bombers has its own average", () => {
      const g = game(), go = (avgs) => E.hitUs(g, raid("bMine", { place: "C4807", planes: 12, avg: 33, avgs, dice: { 0: 6, 1: 1 } })).r.mines.map((x) => x.avg); is([go({}), go({ 1: 5 })], [[33, 33], [33, 5]]);
    });
    test("41.85: the flak printed in a box is ours to fire", () => { const w2 = { ...E.newWar(), place: "Tripoli", foe: [{ ...E.newFoe(), t: Object.keys(E.REF.air.planes).find((k) => /Wellington/.test(k)), n: 6, job: "bomb" }] }, g = { ...game(), side: "ax" }; is(E.flakOnThem(g, w2).full, E.REF.air.boxFlak.Tripoli); });
    test("41.83, 41.81: Tunis is bombed as the port of Bizerta, and planes there are not strafed", () => { const g = { ...game(), side: "ax" }; g.sea = E.sea(g); const a = E.hitUs(g, raid("bPort", { place: "Tunis", bomb: 500, roll: 66 })); is(a.issues.some((i) => /not a port/.test(i.text)), false); clean2(a); is(E.portOf(doit(g, a), "Bizerta").bomb > 0, true); has(E.hitUs(g, raid("sPlanes", { place: "Tripoli", tac: 9 })), "may be bombed, but not strafed"); });
    test("54.12, 54.11, 41.35: dummy dumps, unlimited sources and city water", () => {
      const g = game(); delete g.stocks.C1010; g.places = { C1010: { dump: "dummy" } }; const a = E.hitUs(g, raid("sDump", { tac: 5 })); clean2(a); is(E.placeAt(doit(g, a), "C1010").dump, "none"); const v = E.makeConvoy("v", "Convoy 1", { light: 10 }, "E1730", "cw"), c = game(v), big = E.hitUs(c, raid("bDump", { place: "E1730", bomb: 500, roll: 66 })), n = doit(c, big); is(big.r.pct > 0, true); is([n.units.v.trucks.light, last(n).includes("unlimited source")], [10 - Math.ceil(big.r.pct / 10), true]);
      const t = game(); t.stocks.C4807 = { ammo: 100, fuel: 0, stores: 0, water: 200 }; const z = doit(t, E.hitUs(t, raid("bDump", { place: "C4807", bomb: 500, roll: 66 }))); is([z.stocks.C4807.water, last(z).includes("water")], [200, false]);
    });
    test("40.61: light trucks carry half a point of infantry, heavy ones two", () => { const f = (t) => { const i = unit("i", INF10, { groups: [{ w: null, toe: 6 }], trucks: { light: 0, medium: 0, heavy: 0, ...t } }), g = game(i); return doit(g, E.hitUs(g, raid("sInf", { unit: "i", tac: 50, roll: 66 }))).units.i.trucks; }; is([f({ light: 12 }).light, f({ heavy: 3 }).heavy], [6, 1]); });
    test("42.34, 6.24: a unit flown in does not rest, and is held to its CPA when the enemy moves", () => {
      const i = unit("i", INF10); i.coh = -8; i.stage.flown = "lift"; const g = game(i); is(E.endStage(g).units.i.coh, -8); const h = E.clone(g); h.units.i.stage.flown = undefined; is(E.endStage(h).units.i.coh, -3); const a = E.planMove(g, plan(["i"], Array(12).fill({ terrain: "clear" }), { half: "enemy" })), b = E.planMove(h, plan(["i"], Array(12).fill({ terrain: "clear" }), { half: "enemy" })); is([a, b].map((x) => illegal(x).some((t) => t.includes("may spend"))), [true, false]);
    });
    test("36.17: an air facility stores supplies as a dump does", () => { const g = sky([]); is([E.capacity(g, "D3015").fuel > 0, E.capacity(g, "D3016").fuel], [true, 0]); });
    test("42.32: transports shot down lose the cargo of their own base", () => {
      const BOM = "cw|Bombay Mk. I", s = sky([sq("a", [lot(BOM, 4, { row: 1 })], { role: "transport" }), sq("b", [lot(BOM, 4, { row: 1, at: "D3015" })], { role: "transport", base: "D3015" })]); s.works.hexes.D3012 = { air: { type: "airfield", level: 6 } }; s.stocks.D3015 = { ammo: 100, fuel: 0, stores: 0, water: 0 }; const g = doit(s, E.flyMission(s, { what: "lift", to: "D3012", take: { "a.0": 4, "b.0": 4 } })); is(g.air.out[0].sets.map((x) => [x.at, x.n]), [[B, 4], ["D3015", 4]]); g.air.sq.b.lots = []; const id = `f${g.air.out[0].id}`, c = (from) => E.airCargo(g, { ...E.newCargo(), id, from, amt: { ammo: 5 } }); is([c(B).most.tons, c(B).lost, c("D3015").most.tons, c("D3015").lost], [40, 0, 40, 4]); is(E.landedAt(doit(g, c("D3015"))), []); is(doit(g, c("D3015")).stocks.D3015.ammo, 95); is(E.landedAt(doit(g, c(B)))[0].n, 5);
    });
    test("Transports show no strafing odds, and enemy scouts keep out of storms", () => { const g = game(); is([E.hitOdds(g, "stay", "C1010", 0, 9), !!E.hitOdds(g, "sInf", "C1010", 0, 9)], [null, true]); g.weather = { kind: "sandstorm", maps: ["C"], set: true }; has(E.scoutUs(g, { place: "C1010", planes: 1, die: 1 }), "sandstorm"); });
    test("42.35: supplies flown in are blown up with the dump, count toward its limit and can be written off", () => {
      const g = sky([]); g.units.i = unit("i", INF10, { hex: "D3015" }); g.air.land = [{ to: "D3015", s: "ammo", n: 300 }]; const a = E.blowDump(g, { id: "i", hex: "D3015", die: 6 }); is(a.issues.some((i) => /holds no supplies/.test(i.text)), false); is(E.landedOf(doit(g, a), "D3015", "ammo") < 300, true); is(E.landedAt(doit(g, E.dropLanded(g, "D3015"))), []);
      const v = E.makeConvoy("v", "Convoy 1", { heavy: 60 }, "D3015", "cw"); v.cargo.ammo = 200; g.units.v = v; g.air.land = [{ to: "D3015", s: "ammo", n: E.capacity(g, "D3015").ammo - 100 }]; has(E.transfer(g, { id: "v", hex: "D3015", dir: "unload", amounts: { ammo: 101 } }), "may hold");
      const t = { ...sky([]), side: "ax" }; t.sea = E.sea(t); t.air.land = [{ to: "Tripoli", s: "fuel", n: 50 }]; is(E.sea(E.endStage(t)).box.Tripoli.fuel - t.sea.box.Tripoli.fuel, 50);
    });
    test("42.32, 17.33: a unit that is building or training stays, and Tripoli has all the water needed", () => {
      const BOM = "cw|Bombay Mk. I", g = aloft([up([lot(BOM, 4, { row: 1 })], "lift", { to: "D3015", far: { [B]: 5 } })]); g.units.i = unit("i", INF10, { hex: B, groups: [{ w: null, toe: 2 }] }); g.units.i.flags.working = true; has(E.airCargo(g, { ...E.newCargo(), id: "f9001", units: { i: true } }), "building or training");
      const h = aloft([up([lot("de|Ju. 52/3m", 10, { at: "Tripoli" })], "lift", { to: "D3015", far: { Tripoli: 5 } })]); h.side = "ax"; h.sea = E.sea(h); const a = E.airCargo(h, { ...E.newCargo(), id: "f9001", amt: { water: 5 } }); is(a.issues.some((i) => /Tripoli has/.test(i.text)), false); is(E.landedOf(doit(h, a), "D3015", "water"), 5);
    });
    test("41.84: planes at Tripoli are bombed, and its capacity stays", () => { const g = sky([sq("a", [lot("de|Ju. 52/3m", 20, { at: "Tripoli" })], { nat: "de", base: "Tripoli", role: "transport" })]); g.side = "ax"; const n = doit(g, E.hitUs(g, raid("bField", { place: "Tripoli", bomb: 500, roll: 66 }))); is([sum2(lots(n)), last(n).includes("does not change"), last(n).includes("levels lost")], [12, true, false]); });
    test("41.66: convoy losses follow the printed results", () => { const c = (pct) => E.raid({ ...game(), side: "ax" }, { gt: 40, lane: E.REF.sea.lanes[0].id, pct }).issues.some((i) => i.cite === "41.66" && /table gives/.test(i.text)); is([5, 25, 50, 15, 60].map(c), [false, false, false, true, true]); });
    /* ---------- Malta and the convoys ---------- */
    const S79 = "it|S.M. 79 Sparviero", J88 = "de|Ju. 88D", sea = (list, o = {}) => { const g = sky(list, { side: "ax", ops: 1, ...o }); for (const s of Object.values(g.air.sq)) { s.sgsu = false; s.paid = { gt: g.gt, at: `${g.gt}/1` }; } return g; }, bombs = (t, n, at, o = {}) => lot(t, n, { at, load: "bomb", ...o });
    test("42.53: the chance to find a convoy", () => { is([0, 1, 2, 3, 7, 8, 30].map(E.findOn), [0, 12, 14, 22, 62, 66, 66]); near(E.findOdds(8), 1); near(E.findOdds(2), 4 / 36); });
    test("41.64: bombers go only to a lane where a convoy was found", () => {
      const T = Object.keys(E.REF.air.planes).find((k) => k.startsWith("cw|") && E.REF.air.planes[k].rows[0].can.R && E.REF.air.planes[k].rows[0].range >= 35 && !E.REF.air.planes[k].boat); let g = sky([sq("a", [lot(T, 4, { at: "Luqa" })], { base: "Luqa", role: "bomber" }), sq("b", [bombs(WELL, 12, "Luqa")], { base: "Luqa", role: "bomber" })], { ops: 1 });
      const go = (x) => E.flyMission(x, { what: "vBomb", to: "lane:2", take: { "b.0": 12 } }); no(go(g), "No convoy has been found"); g = doit(g, E.flyMission(g, { what: "vRecon", to: "lane:2", take: { "a.0": 4 } })); no(go(g), "No convoy");
      has(E.findConvoy(g, { lane: 2, roll: 32 }), "enemy must answer"); has(E.findConvoy(g, { lane: 3, roll: 32 }), "No reconnaissance planes"); has(E.findConvoy(g, { lane: 2, roll: 17 }), "Roll two dice");
      no(go(doit(g, E.findConvoy(g, { lane: 2, roll: 33 }))), "No convoy"); no(go(doit(g, E.findConvoy(g, { lane: 2, roll: 32, there: "none" }))), "No convoy"); g = doit(g, E.findConvoy(g, { lane: 2, roll: 32, there: "Medium" })); is(E.seenLanes(g), { 2: "Medium" }); clean2(go(g)); is(E.seenLanes({ ...g, gt: g.gt + 1 }), {});
      let n = doit(g, go(g)); const out = E.air(n).out.find((x) => x.what === "vBomb"), a = E.hitThem(n, { ...E.newHit(), id: out.id, roll: { bomb: 66 } }); is(a.parts[0].points, 12 * E.REF.air.planes[WELL].rows[0].bomb); is(doit(n, a).air.out.find((x) => x.id === out.id).hit, true); is(doit(n, E.action(n, "end", [], (m, l) => { m.ops = 3; E.airEnd(m, l); })).air.seen, undefined);
    });
    test("41.66: every bomber over a lane counts in one attack, torpedoes a quarter more from half the planes on", () => {
      const T = "cw|Swordfish Mk. I", tor = E.REF.air.planes[T].rows.findIndex((r) => r.torp), g = aloft([up([lot(T, 12, { row: tor, load: "torp" })], "vBomb", { to: "lane:2", kind: "s" }), up([lot(WELL, 6, { load: "bomb" })], "vBomb", { to: "lane:2", kind: "s", id: 2 })], { ops: 1 }); g.air.seen = { gt: 40, lanes: { 2: "Large" } }; const raw = 12 * E.REF.air.planes[T].rows[tor].torp + 6 * E.REF.air.planes[WELL].rows[0].bomb;
      const a = E.hitThem(g, { ...E.newHit(), id: E.air(g).out[0].id, roll: { bomb: 11 } }); is(a.parts[0].points, Math.ceil(raw * 1.25)); const done = doit(g, a); is(done.air.out.map((x) => x.hit), [true, true]); const again = E.clone(done); again.air.out[1].hit = false; no(E.hitThem(again, { ...E.newHit(), id: again.air.out[1].id, roll: { bomb: 11 } }), "already bombed"); const search = E.clone(again); search.air.out[0] = { ...search.air.out[0], what: "vRecon", hit: false }; is(doit(search, E.findConvoy(search, { lane: 2, roll: 11, there: "Large" })).air.seen.bombed, ["lane:2"]);
    });
    test("44.13, 44.5: building up the fields of Malta", () => {
      const g = sky([], { gt: 40 }); g.air.off = { Luqa: 2, Takali: 5, Fayid: 8 }; is([E.toBuild(g).fields, E.toBuild(g).afar], [["Takali", "Luqa"], ["Fayid"]]); no(E.buildMalta({ ...g, gt: 2 }, { dice: { Luqa: 3 } }), "Game-Turn 3"); let n = doit(g, E.buildMalta(g, { dice: { Luqa: 6, Takali: 6 } })); is(n.air.off, { Luqa: 4, Fayid: 8 }); is(E.toBuild(n).fields, []);
      has(E.buildMalta(n, { dice: {}, die: 6 }), "get 1 level"); no(E.buildMalta(n, { dice: {}, die: 1, give: { Fayid: 1 } }), "gives 0 levels"); n = doit(n, E.buildMalta(n, { dice: {}, die: 6, give: { Fayid: 1 } })); is(n.air.off, { Luqa: 4 }); has(E.buildMalta(n, { dice: { Luqa: 6 } }), "No field needs work"); is(E.toBuild({ ...n, gt: 41 }).fields, ["Luqa"]); is(doit(g, E.buildMalta(g, { dice: { Luqa: 1 } })).air.off.Luqa, 2);
    });
    test("44.18: guns on Malta", () => {
      const g = sky([], { gt: 40 }); let n = doit(g, E.setMalta(g, { lv: { Luqa: 3 }, aa: { Luqa: 30, Safi: 17 } })); is([n.air.off.Luqa, E.maltaAa(n, "Luqa"), E.maltaAa(n, "Safi")], [3, 30, 17]); no(E.setMalta(n, { aa: { Safi: 19 } }), "at most 48"); no(E.sendAa(n, { from: "heavy", to: "Safi" }), "at most 48"); n = doit(n, E.sendAa(n, { from: "light", to: "Safi" })); is(E.maltaAa(n, "Safi"), 18); no(E.sendAa(n, { from: "light", to: "Safi" }), "this month");
      const w = war(foes(["de|He. 111", 6, "bomb"]), { place: "Safi" }), z = E.flakOnThem(n, w); is([z.post, z.full], [18, 18]); is(E.flakOnThem(n, { ...w, sup: 9 }).full, 15); is(E.flakOnThem({ ...n, rulings: { ...n.rulings, maltaAa: "heavy" } }, { ...w, sup: 9 }).full, 18); is(E.flakOnThem(n, { ...w, place: "Takali" }).full, 0);
      const h = sky([], { gt: 40 }); h.units.rp1 = { ...unit("rp1", INF10), cls: "anti_air", rp: true, side: "cw", hex: B, code: null, groups: [{ w: "cw|Heavy AA (3.7\")", toe: 1 }] }; const from = E.aaPool(h)[0].id, m = doit(h, E.sendAa(h, { from, to: "Luqa" })); is([E.maltaAa(m, "Luqa"), !!m.units.rp1], [4, false]);
    });
    test("44.41: how often each level may be used", () => { const g = sea([sq("a", [bombs(S79, 12, "Sicily")], { nat: "it", role: "bomber", base: "Sicily" })]); is(["I", "II", "III", "IV"].map((k) => E.usesLeft(g, k)), [Infinity, 25, 12, 12]); const n = doit(g, E.setRaids(g, { scn: "61", used: { IV: 1 } })); is(["I", "II", "III", "IV"].map((k) => E.usesLeft(n, k)), [Infinity, 6, 3, 0]); no(E.raidRoll(n, { level: "IV", dice: 7 }), "has been used"); no(E.raidRoll(doit(g, E.setRaids(g, { scn: "60" })), { level: "II", dice: 7 }), "not available"); });
    test("44.25: 12 SM 79s on a roll of 6 at Level III give 6 and 12 more, and 18 from Africa", () => {
      let g = sea([sq("a", [bombs(S79, 12, "Sicily")], { nat: "it", role: "bomber", base: "Sicily" }), sq("b", [bombs(S79, 12, "Tripoli")], { nat: "it", role: "bomber", base: "Tripoli" }), sq("c", [bombs(J88, 12, "Tripoli")], { nat: "de", role: "bomber", base: "Tripoli" })]); const go = (x, take, what = "mBomb") => E.flyMission(x, { what, to: "Luqa", take }); no(go(g, { "a.0": 1 }), "Roll for the planes"); no(E.raidRoll({ ...g, ops: 2 }, { level: "III", dice: 6 }), "before the first stage");
      g = doit(g, E.raidRoll(g, { level: "III", dice: 6 })); const r = E.raidRoom(g)[0]; is([r.inp, r.extra, r.total], [6, 12, 18]); has(E.raidRoll(g, { level: "I", dice: 6 }), "has been rolled"); is(E.squads(g).length, 3); const x = E.raiders(g)[0].id; is(E.raiders(g)[0].lots[0].n, 12); is(E.airReach(g, "bField", "Luqa").some((y) => y.s.raid), false); is(E.airReach(g, "mBomb", "Luqa").some((y) => y.s.raid), true);
      clean2(go(g, { "a.0": 6, [`${x}.0`]: 12 })); no(go(g, { "a.0": 7 }), "This makes 7"); clean2(go(g, { "b.0": 9 })); no(go(g, { "c.0": 1 }), "table gives none"); g = doit(g, go(g, { "a.0": 6 })); no(go(g, { "a.0": 1 }), "This makes 7"); has(E.flyMission(g, { what: "mBomb", to: "", take: { "b.0": 1 } }), "field on Malta");
      const none = doit(sea([]), E.raidRoll(sea([]), { level: "I", dice: 4 })); is(E.raidNow(none).done, true);
    });
    test("44.28: 8 of 36 lost, 12 of them ours, cost us 3", () => {
      const make = () => { let g = sea([sq("a", [bombs(S79, 12, "Sicily")], { nat: "it", role: "bomber", base: "Sicily" })]); g = doit(g, E.raidRoll(g, { level: "II", dice: 2 })); const x = E.raiders(g)[0].id; return [doit(g, E.flyMission(g, { what: "mBomb", to: "Luqa", take: { "a.0": 12, [`${x}.0`]: 24 } })), x]; };
      const run = (own, out) => { const [g, x] = make(), key = (id) => E.crewsOf(g, E.air(g).out[0].id).find((y) => y.s.id === id).key, n = doit(g, E.raidHome(g, { lost: { [key("a")]: own, [key(x)]: out } })); return [E.squads(n).reduce((s, q) => s + q.lots.reduce((k, l) => k + l.n, 0), 0), E.raiders(n).length, E.air(n).out.length, E.raidNow(n).done]; };
      is([run(8, 0), run(0, 8), run(2, 6), run(0, 0), run(12, 24)], [[9, 0, 0, true], [9, 0, 0, true], [9, 0, 0, true], [12, 0, 0, true], [0, 0, 0, true]].map((x) => x)); const [g] = make(); has(E.comeHome(g, { id: E.air(g).out[0].id }), "come home together"); const n = E.endStage({ ...g, ops: 3 }); is(E.raiders(n).length, 0);
    });
    test("44.28: planes lost in combat over Malta are shared in the same way, rated pilots saved first", () => {
      const M109 = F109, g0 = sea([sq("a", [lot(M109, 6, { at: "Sicily" })], { nat: "de", base: "Sicily" })]); g0.air.pilots = [{ id: 5, r: 4, nat: "de", sq: "a" }]; let g = doit(g0, E.raidRoll(g0, { level: "II", dice: 11 })); const x = E.raiders(g)[0].id; g = doit(g, E.flyMission(g, { what: "mCap", to: "Luqa", take: { "a.0": 6, [`${x}.0`]: 6 }, crew: [5] }));
      const o = { ...war(foes(["cw|Hurricane Mk. IIB", 12, "capD"]), { place: "Luqa", init: "them" }), init: "them" }, a = E.flakOnUs(g, { ...o, aa: { heavy: 40, light: 0, ship: 0, other: 0 } }), k = a.groups[0].key, all = a.groups[0].planes.map((p) => p.id), roll = E.ROLLS.find((r) => { const y = E.flakOnUs(g, { ...o, aa: { heavy: 40 }, fd: { [k]: r } }).groups[0]; return y.down >= 2; }), down = E.flakOnUs(g, { ...o, aa: { heavy: 40 }, fd: { [k]: roll } }).groups[0].down, n = doit(g, E.flakOnUs(g, { ...o, aa: { heavy: 40 }, fd: { [k]: roll }, hit: { [k]: all.slice(0, down) } }));
      is([E.air(n).malta.now.gone.length, E.air(n).pilots.length, (E.air(n).shot || []).length], [down, 0, 0]); const m = doit(n, E.raidHome(n, {})), want = Math.ceil(down / 2); is([E.squads(m)[0].lots.reduce((s, l) => s + l.n, 0), E.air(m).pilots.map((p) => [p.id, p.out]), E.air(m).shot.length], [6 - want, [[5, undefined]], want]);
    });
    test("44.28, 35.26: planes given back count once as flown, typed losses count too", () => {
      const send = (dead) => { let g = sea([sq("a", [bombs(S79, 8, "Sicily")], { nat: "it", role: "bomber", base: "Sicily", ...(dead ? { dead: true } : {}) })]); g = doit(g, E.raidRoll(g, { level: "II", dice: 2 })); const x = E.raiders(g)[0].id; return doit(g, E.flyMission(g, { what: "mBomb", to: "Luqa", take: { "a.0": 8, [`${x}.0`]: 16 } })); };
      const flak = (g, k) => { const o = { ...war(foes(["cw|Hurricane Mk. IIB", 1, "capD"]), { place: "Luqa" }), aa: { heavy: 90 } }, grp = E.flakOnUs(g, o).groups[0], r = E.ROLLS.find((d) => E.flakOnUs(g, { ...o, fd: { [grp.key]: d } }).groups[0].down === k), b = E.ROLLS.find((d) => { const y = E.flakOnUs(g, { ...o, fd: { [grp.key]: r }, fb: { [grp.key]: d } }).groups[0]; return y.turn === 0; }) || 11, y = E.flakOnUs(g, { ...o, fd: { [grp.key]: r }, fb: { [grp.key]: b } }).groups[0], own = grp.planes.filter((p) => p.sq === "a").map((p) => p.id), rest = grp.planes.map((p) => p.id).filter((id) => !own.slice(0, k).includes(id)); return doit(g, E.flakOnUs(g, { ...o, fd: { [grp.key]: r }, fb: { [grp.key]: b }, hit: { [grp.key]: own.slice(0, k) }, back: { [grp.key]: rest.slice(-(y.turn || 0) || rest.length) } })); };
      const can = [4, 3, 2].find((k) => { try { return E.air(flak(send(), k)).malta.now.gone.length === k; } catch (e) { return false; } }); is(can > 1, true); const m = doit(flak(send(), can), E.raidHome(flak(send(), can), {})), left = (g) => (E.air(g).sq.a ? E.air(g).sq.a.lots.reduce((s, l) => s + l.n, 0) : 0); is([left(m), E.flownNow(m, E.air(m).sq.a)], [8 - Math.ceil(can / 3), 8]);
      const g = send(), key = E.crewsOf(g, E.air(g).out[0].id).find((y) => y.s.id === "a").key, t = doit(g, E.raidHome(g, { lost: { [key]: 6 } })); is([left(t), E.flownNow(t, E.air(t).sq.a)], [6, 8]);
      let d = send(true); d = E.clone(d); const a = d.air, l = a.sq.a.lots[0]; E.raidLoss(d, a.sq.a, l, 8); a.sq.a.lots = []; E.airKit.drop(a, a.sq.a); is(!!a.sq.a, true); d = doit(d, E.raidHome(d, {})); is(left(d), 5);
    });
    test("44.28: planes sent before the roll count, and a pilot who turned back is safe", () => {
      let g = sea([sq("a", [bombs(S79, 12, "Sicily")], { nat: "it", role: "bomber", base: "Sicily" })]); g = doit(g, E.flyMission(g, { what: "mBomb", to: "Luqa", take: { "a.0": 6 } })); g = doit(g, E.raidRoll(g, { level: "II", dice: 2 })); is(E.raidRoom(g)[0].S, 6); const x = E.raiders(g)[0].id; g = doit(g, E.flyMission(g, { what: "mBomb", to: "Luqa", take: { [`${x}.0`]: 24 } })); const own = E.air(g).out.flatMap((f) => E.crewsOf(g, f.id)).find((y) => y.s.id === "a").key, n = doit(g, E.raidHome(g, { lost: { [own]: 6 } })); is(E.air(n).sq.a.lots.reduce((s, l) => s + l.n, 0), 10);
      let p = sea([sq("a", [lot(F109, 2, { at: "Sicily" })], { nat: "de", base: "Sicily" })]); p.air.pilots = [{ id: 4, r: 4, nat: "de", sq: "a" }, { id: 1, r: 1, nat: "de", sq: "a" }]; p = doit(p, E.raidRoll(p, { level: "II", dice: 2 })); p = doit(p, E.flyMission(p, { what: "mCap", to: "Luqa", take: { "a.0": 2 }, crew: [4, 1] })); const id = E.air(p).out[0].id; p = E.clone(p); const l = p.air.sq.a.lots[0]; l.n = 1; p.air.sq.a.lots.push({ ...l, back: true }); p.air.pilots.find((y) => y.id === 1).back = true;
      const up1 = E.crewsOf(p, id).find((y) => !y.l.back).key, m = doit(p, E.raidHome(p, { lost: { [up1]: 1 } })); is([E.air(m).pilots.map((y) => y.id), E.air(m).shot[0].man.id], [[1], 4]);
    });
    test("44.18: the month of a gun sent to Malta", () => { const g = sky([], { gt: 11 }), n = doit(g, E.sendAa(g, { from: "heavy", to: "Luqa" })); no(E.sendAa({ ...n, gt: 14 }, { from: "heavy", to: "Luqa" }), "this month"); is(E.sendAa({ ...n, gt: 15 }, { from: "heavy", to: "Luqa" }).legal, true); });
    test("44.29: a raid called off still uses the level", () => { let g = sea([sq("a", [bombs(S79, 12, "Sicily")], { nat: "it", role: "bomber", base: "Sicily" })]); g = doit(g, E.raidRoll(g, { level: "II", dice: 2 })); g = doit(g, E.raidOff(g)); is([E.usesLeft(g, "II"), E.raiders(g).length], [24, 0]); no(E.flyMission(g, { what: "mBomb", to: "Luqa", take: { "a.0": 1 } }), "called off"); });
    test("44.24: bombing a field on Malta, seen from both sides", () => {
      let g = sea([sq("a", [bombs(S79, 12, "Sicily")], { nat: "it", role: "bomber", base: "Sicily" })]); g = doit(g, E.raidRoll(g, { level: "II", dice: 2 })); g = doit(g, E.flyMission(g, { what: "mBomb", to: "Luqa", take: { "a.0": 12 } })); const a = E.hitThem(g, { ...E.newHit(), id: E.air(g).out[0].id, roll: { bomb: 66 } }); is([a.parts[0].what, a.parts[0].row], ["bField", "air_facility_or_port"]); doit(g, a);
      const c = sky([sq("a", [lot(HUR, 20, { at: "Luqa" })], { base: "Luqa" })], { ops: 1 }), roll = E.ROLLS.find((r) => E.hitUs(c, { ...E.newRaid(), what: "bField", place: "Luqa", bomb: 200, roll: r }).r.part.result === 2) || 66, z = E.hitUs(c, { ...E.newRaid(), what: "bField", place: "Luqa", bomb: 200, roll }), n = doit(c, z), res = z.r.part.result; is([E.maltaLevel(n, "Luqa"), E.air(n).sq.a.lots[0].n], [6 - res, 20 - 2 * res]);
    });
    test("41.66: an attack on our convoy takes its cargo", () => {
      const c = { ...sea([]), gt: 55 }; c.sea = { ...E.sea(c), convoys: [{ id: 1, gt: 55, lane: 2, ops: 1, ammo: 1000, fuel: 0, stores: 0, rp: {} }] }; const info = E.convoyInfo(c, 55, 2); is(E.flakThere(c, "lane:2"), info.flak); is(E.flakOnThem(c, war(foes([WELL, 6, "bomb"]), { place: "lane:2" })).full, info.flak);
      const t = (o) => E.hitUs(c, { ...E.newRaid(), what: "vBomb", place: "lane:2", bomb: 100, roll: 66, ...o }); is([t({}).r.part.points, t({ torp: true }).r.part.points], [100, 125]); const a = t({}), n = doit(c, a), pct = a.r.part.result; is([n.sea.raids["55/2"], (n.sea.convoys[0] || { ammo: 0 }).ammo], [pct, 1000 - Math.ceil(10 * pct)]); no(E.hitUs(n, { ...E.newRaid(), what: "vBomb", place: "lane:2", bomb: 100, roll: 66 }), "already bombed"); has(t({ place: "lane:3" }), "no convoy in this lane");
    });
    test("60 to 63: scenario forces and fields", () => { for (const gid of ["60", "61", "62", "63"]) for (const side of ["cw", "ax"]) { const g = { ...game(), side }; const o = E.openFields(g, gid); if (o.sites.length) { const n = doit(g, E.setFields(g, gid)); is(E.openFields(n, gid).sites, []); } is(E.openForce(g, gid).rows.every((x) => x.t && x.n >= x.fit), true, `${gid} ${side}`); } });
    test("Every plane fits some squadron and flies some mission", () => { const g = sky([]); for (const [t, p] of Object.entries(E.REF.air.planes)) { if (!["fighter", "bomber", "transport"].some((r) => E.planeFits(t, r) !== "no")) throw new Error(`${t} fits none`); if (!p.rows.length) throw new Error(t); } void g; });
    test("The air force never stops the rest of the app", () => { for (const side of ["cw", "ax"]) for (let gt = 1; gt <= 111; gt++) { const g = { ...game(), side, gt, air: E.air({}) }; E.airDue(g); E.arrivals(g); E.pilotsDue(g); E.airBases(g); E.needAll(g); E.toLeave(g); } });
  }

  /* ---- the fleet, and guns against facilities (30, 12.5) ---- */
  {
    const enact = (g, a) => E.enact(g, a), fleetOf = (list, o = {}, grp = "62") => { const g = { ...game(), gt: 60, ops: 1, ...o }; return enact(g, E.setFleet(g, grp, list)); }, A = "Alexandria", at = (g, o) => { g = E.clone(g); for (const [k, x] of Object.entries(o)) Object.assign(g.fleet.ships[k], x); return g; }, end = (g, n = 1) => { for (let i = 0; i < n; i++) g = E.endStage(g); return g; };
    const bars = (r, t) => { if (!r.issues.some((i) => ["illegal", "stop"].includes(i.level) && i.text.includes(t))) throw new Error(`"${t}" missing. Got: ${r.issues.map((i) => i.text).join(" | ")}`); }, clean = (r) => is(r.issues.filter((i) => ["illegal", "stop"].includes(i.level)).map((i) => i.text), []);
    const shot = (o) => ({ ...E.newFight(), kind: "barrage", dir: "out", ...o }), B25 = { groups: [{ w: "cw|25-pounder Gun", toe: 15 }] }, ax = (o = {}) => { let g = { ...game(), side: "ax", gt: 5, ...o }; g = enact(g, E.setPorts(g, "60")); return E.portOf(g, "Tobruk").ship ? g : E.clone({ ...g, sea: { ...g.sea, ports: { ...g.sea.ports, Tobruk: { ...g.sea.ports.Tobruk, ship: 3 } } } }); };
    test("30.6: the ships of each scenario", () => { const n = (g, k) => Object.values(E.openFleet(g, k)).filter(Boolean).length, g = { ...game(), ops: 1 }; is([n({ ...g, gt: 1 }, "60"), n({ ...g, gt: 8, ops: 3 }, "60"), n({ ...g, gt: 33 }, "60"), n(g, "61"), n(g, "62"), n(g, "63")], [11, 16, 19, 19, 19, 9]); for (const [k, gt] of [["60", 1], ["61", 26], ["62", 57], ["63", 102]]) clean(E.setFleet({ ...g, gt }, k, E.openFleet({ ...g, gt }, k))); });
    test("30.6: one light cruiser and two destroyers may start at Valetta", () => { const g = { ...game(), gt: 1, ops: 1 }, l = { ...E.openFleet(g, "60"), Dido: "Valetta", Lance: "Valetta", Jervis: "Valetta" }; clean(E.setFleet(g, "60", l)); bars(E.setFleet(g, "60", { ...l, Mohawk: "Valetta" }), "two of the destroyers"); bars(E.setFleet(g, "60", { ...l, Lance: A, Valiant: "Valetta" }), "Only one of"); bars(E.setFleet({ ...g, side: "ax" }, "60", l), "Only the Commonwealth"); });
    test("30.6: ships arrive on schedule, once", () => { let g = { ...game(), gt: 1, ops: 1 }; g = enact(g, E.setFleet(g, "60", E.openFleet(g, "60"))); is(E.shipsDue(g).length, 0); g = { ...g, gt: 8, ops: 3 }; is(E.shipsDue(g).sort(), ["Ajax", "Barham", "Marne", "Partridge", "York"]); g = enact(g, E.landShips(g)); is([E.fleet(g).length, E.shipsDue(g).length], [16, 0]); });
    test("60.45 and 61.37: the fleet waits before it moves", () => { let g = fleetOf({ Valiant: A }, { gt: 1 }, "60"); bars(E.assignShips(g, { ids: ["Valiant"], to: "C4807" }), "GT 2/1"); clean(E.assignShips({ ...g, gt: 2 }, { ids: ["Valiant"], to: "C4807" })); });
    test("30.15: how far west ships go", () => { const g = fleetOf({ Valiant: A }), go = (to, r) => E.assignShips({ ...g, rulings: { ...g.rulings, fleetRange: r || "derna" } }, { ids: ["Valiant"], to }); clean(go("B5925")); bars(go("B5925", "row"), "column 29"); clean(go("B5929", "row")); bars(go("B5924"), "column 25"); bars(go("A1020"), "100 sea hexes"); });
    test("30.16: two stages in port for each at sea, three at sea at most", () => {
      let g = fleetOf({ Ajax: A }); g = enact(g, E.assignShips(g, { ids: ["Ajax"], to: "C4807" })); bars(E.assignShips(g, { ids: ["Ajax"], to: A }), "already placed"); g = end(g); let x = E.shipNow(g, "Ajax"); is([x.sea, x.owe, x.at], [1, 2, "C4807"]); g = end(g, 2); x = E.shipNow(g, "Ajax"); is([x.sea, x.owe], [3, 6]); is(E.fleetDue(g).length, 1); bars(E.assignShips(g, { ids: ["Ajax"], to: "C4900" }), "Three in a row");
      g = enact(g, E.assignShips(g, { ids: ["Ajax"], to: "E3714" })); is(E.shipNow(g, "Ajax").at, A); g = end(g, 5); bars(E.assignShips(g, { ids: ["Ajax"], to: "C4807" }), "owes 1 more stage"); g = end(g); clean(E.assignShips(g, { ids: ["Ajax"], to: "C4807" })); is(E.shipNow(g, "Ajax").sea, 0);
    });
    test("30.18: Valetta takes five ships, only from Alexandria, and a stage on the way", () => {
      let g = fleetOf(Object.fromEntries(E.FLEET.slice(0, 6).map((k) => [k, A]))); bars(E.assignShips(g, { ids: E.FLEET.slice(0, 6), to: "Valetta" }), "Only 5 ships"); g = enact(g, E.assignShips(g, { ids: ["Valiant"], to: "Valetta" })); is(E.fleetAt(g, "Valetta").length, 0); g = end(g); const x = E.shipNow(g, "Valiant"); is([x.at, x.owe, x.sea], ["Valetta", 0, 0]); bars(E.assignShips(g, { ids: ["Valiant"], to: "C4807" }), "only to Alexandria"); clean(E.assignShips(g, { ids: ["Valiant"], to: A }));
    });
    test("30.34 and 30.13: damage lowers guns and AA", () => { let g = fleetOf({ York: A, Marne: A }); g = enact(g, E.hitFleet(g, { at: A, points: 2, lose: { York: 2 } })); const x = E.shipNow(g, "York"); is([x.left, x.aaNow, !!x.held], [2, 4, false]); g = enact(g, E.hitFleet(g, { at: A, points: 2, lose: { York: 1, Marne: 1 } })); is([E.shipNow(g, "York").aaNow, E.shipNow(g, "Marne").sunk, E.fleetAt(g, A).length], [2, true, 1]); bars(E.assignShips(g, { ids: ["York"], to: "C4807" }), "may not leave port"); bars(E.hitFleet(g, { at: A, points: 1, lose: { York: 0 } }), "must add up"); });
    test("30.37: a Gun Point takes six stages, and moving starts again", () => {
      let g = at(fleetOf({ Valiant: A }), { Valiant: { hit: 4, held: true } }); g = end(g, 5); is(E.shipNow(g, "Valiant").hit, 4); g = end(g); is([E.shipNow(g, "Valiant").hit, E.shipNow(g, "Valiant").held], [3, true]); g = end(g, 6); is([E.shipNow(g, "Valiant").hit, E.shipNow(g, "Valiant").held], [2, undefined]);
      g = end(g, 3); is(E.shipNow(g, "Valiant").fix, 3); g = enact(g, E.assignShips(g, { ids: ["Valiant"], to: "C4807" })); is(E.shipNow(g, "Valiant").fix, 0);
    });
    test("30.2: ships shell their own hex, and big ones the next at half strength", () => {
      const g = at(fleetOf({ Valiant: A, Ajax: A }), { Valiant: { at: "C4807" }, Ajax: { at: "C4807" } }), r = (o) => E.recordFight(g, shot({ ships: { Valiant: true, Ajax: true }, ...o })); is(E.barrage(g, shot({ at: "C4807", ships: { Valiant: true, Ajax: true } })).points, 9); clean(r({ at: "C4807" })); is(E.shipFire(g, shot({ at: "C4808" })).list.map((x) => x.reach), [0.5, 0]); bars(r({ at: "C4808" }), "Ajax at C4807"); bars(r({}), "Enter the hex they fire at");
      const n = enact(g, r({ at: "C4807", roll: 11 })); is([n.fleet.ships.Valiant.alx, n.fleet.ships.Valiant.owe], [2, 0]); bars(E.recordFight(n, shot({ at: "C4807", ships: { Valiant: true } })), "already bombarded"); const m = end(n); bars(E.assignShips(m, { ids: ["Valiant"], to: "C4900" }), "2 more stages in Alexandria"); is(E.fleetDue(m).length, 1); const k = enact(m, E.assignShips(m, { ids: ["Valiant"], to: A })); is([E.shipNow(end(k), "Valiant").alx, E.shipNow(end(k, 2), "Valiant").alx, E.shipNow(end(k, 2), "Valiant").owe], [1, 0, 0]);
    });
    test("30.22: ships join a barrage of guns, and cost no CP", () => { let g = fleetOf({ Valiant: A }); g.units.a = guns(); g.units.a.hex = "C4808"; g.stocks.C4808 = { ammo: 100, fuel: 0, stores: 0, water: 0 }; g = at(g, { Valiant: { at: "C4807" } }); const f = shot({ at: "C4807", hexes: { C4808: true }, use: { "a.0": 5 }, ships: { Valiant: true } }), r = E.barrage(g, f); is(r.raw, E.barrage(g, { ...f, ships: {} }).raw + 60); const n = enact(g, E.recordFight(g, f)); is([n.units.a.stage.own, n.units.a.stage.aim, n.stocks.C4808.ammo], [5, "land", 80]); is(enact(g, E.recordFight(g, { ...f, use: {} })).units.a.stage.own, 0); });
    test("12.53 and 12.54: columns for facilities", () => {
      const g = game(), s = (aim, raw, o = {}) => E.shelling(g, { aim, raw, roll: 11, ...o }); is([4, 5, 24, 25, 204, 205].map((r) => s("road", r).col), [-1, 0, 0, 1, 9, 10]); is([s("dump", 78).col, s("dump", 78).label, s("field", 78).points], [2, "41 to 80", 78]); is([s("road", 204).next, s("road", 205).next, s("road", 4).next], [1, null, 1]);
      is([s("fort", 100, { fort: 2 }).shift, s("dump", 100, { fort: 2 }).shift, s("road", 100, { terrain: "mountain", fort: 1 }).shift], [0, -2, -2]); const b = { ...g, rulings: { ...g.rulings, shellShift: "bombs" } }; is([E.shellShift(b, "road", "mountain", 0), E.shellShift(b, "dump", "clear", 2), E.shellShift({ ...g, rulings: { ...g.rulings, shellShift: "all" } }, "fort", "clear", 2)], [0, -2, -2]);
    });
    test("12.5: shelling a road or a fortification changes our records", () => {
      const g = fleetOf({ Valiant: A }), h = at(g, { Valiant: { at: "C4807" } }), hit = (aim, res) => E.ROLLS.find((r) => (E.shelling(h, { aim, raw: 60, fort: 2, roll: r }).result > 0) === res), f = (t, roll) => shot({ target: t, at: "C4807", fort: 2, terrain: "major_city", ships: { Valiant: true }, roll });
      bars(E.recordFight(h, f("fort", "")), "Roll two dice"); const was = E.fortAt(h, "C4807").level, n = enact(h, E.recordFight(h, f("fort", hit("fort", true)))); is(E.fortAt(n, "C4807").level, was - 1); bars(E.recordFight(n, f("fort", 11)), "One is the most"); const q = E.ROLLS.find((r) => E.barrage(h, f("road", r)).result); if (q) is(E.worksAt(enact(h, E.recordFight(h, f("road", q))), "C4807").road, "cut");
    });
    test("30.35: guns against ships, halved, only heavy ones, and not at land units too", () => {
      const heavy = Object.keys(E.REF.weapons).find((k) => k.startsWith("it|") && E.REF.weapons[k].cat === "artillery" && E.REF.weapons[k].r.vul >= 6), light = Object.keys(E.REF.weapons).find((k) => k.startsWith("it|") && E.REF.weapons[k].cat === "artillery" && E.REF.weapons[k].r.vul < 6 && E.REF.weapons[k].r.bar), art = find((u) => u.side === "ax" && u.groups.length === 1 && u.groups[0].w === heavy && !E.emplaced(E.makeUnit(find((v) => v === u), "z")));
      const g = ax(); g.units.b = E.makeUnit(art || find((u) => u.code === "it:q"), "b"); g.units.b.hex = "C1010"; g.units.b.groups = [{ w: heavy, toe: 4 }]; g.stocks.C1010.ammo = 500; const f = shot({ target: "ship", at: "C1010", hexes: { C1010: true }, use: { "b.0": 4 }, roll: 11 }), bar = E.REF.weapons[heavy].r.bar; is(E.barrage(g, f).raw, 2 * bar); clean(E.recordFight(g, f)); const n = enact(g, E.recordFight(g, f)); is(n.units.b.stage.aim, "ship"); bars(E.recordFight(n, { ...f, target: "infantry", at: "C1011" }), "already fired at ships"); bars(E.recordFight(g, { ...f, at: "C1011" }), "their own hex");
      if (light) { const l = E.clone(g); l.units.b.groups[0].w = light; bars(E.recordFight(l, f), "Vulnerability 6"); }
      const T2 = "The Tobruk Garrison|2nd Tobruk CD Arty Group", u = E.makeUnit(T2, "c"); u.hex = "C1010"; g.units = { c: u }; is(E.emplaced(u), true); const e = { ...f, use: { "c.0": 6 } }; clean(E.recordFight(g, e)); is(E.barrage(g, e).raw, 6 * E.REF.weapons["it|100/17 Howitzer"].r.bar); bars(E.recordFight(g, { ...e, target: "infantry", at: "C1011" }), "only 4 of its emplaced");
    });
    test("30.17: the San Giorgio", () => { const g = ax(); is(E.giorgio(g).left, 2); is(E.barrage(g, shot({ target: "ship", at: "C4808", ships: { "San Giorgio": true } })).raw, 2); is(E.barrage(g, shot({ at: "C4808", ships: { "San Giorgio": true } })).points, 2); is(E.shipGuns(g, "C4807").map((x) => x.aaNow), [6]); const c = E.clone(g); c.sea.ports.Tobruk.ship = 0; is(E.giorgio(c), null); is(E.giorgio({ ...g, side: "cw" }), null); });
    test("30.21: ships far away on another map do not reach the target", () => { const g = fleetOf({ Valiant: A }), l = (hex) => E.shipFire(g, shot({ at: hex })).list[0]; is(l("C4807").reach, 0); is(l("E3613").reach, 1); is(l("E3612").reach, 0.5); is([E.beside("C4833", "D4801"), E.beside("C4830", "D4801"), E.beside("C1010", "C1012")], [false, false, false]); });
    test("30.38: ships fire at planes without ammunition", () => { const g = at(fleetOf({ Valiant: A, Marne: A }), { Valiant: { hit: 3 } }), w = { ...E.newWar(), place: "E3613", foe: [{ ...E.newFoe(), t: "de|Ju. 88D", n: 6, job: "bomb" }] }, r = E.flakOnThem(g, w); is([r.full - r.bases * 0, r.ammo, r.ships.length], [9, 0, 2]); is(E.flakOnThem(g, { ...w, sup: 12 }).full, 5); });
    test("41.34: bombs on ships take Gun Points", () => {
      const g = at(fleetOf({ Valiant: A, Marne: A }), { Valiant: { at: "C4807" }, Marne: { at: "C4807" } }), o = { ...E.newRaid(), what: "bShips", place: "C4807", bomb: 150 }, roll = E.ROLLS.find((r) => E.hitUs(g, { ...o, roll: r }).r.part.result === 2); if (!roll) throw new Error("no roll gives 2"); const n = enact(g, E.hitUs(g, { ...o, roll, lose: { Valiant: 1, Marne: 1 } })); is([E.shipNow(n, "Valiant").left, E.shipNow(n, "Marne").sunk], [5, true]); bars(E.hitUs(g, { ...o, place: "C4900", roll }), "No ship of ours"); bars(E.hitUs(g, { ...o, night: true, roll }), "at night"); const v = at(g, { Valiant: { at: "Valetta" } }); clean(E.hitUs(v, { ...o, place: "Valetta", roll }));
    });
    test("12.54 and 30.35: enemy guns at our dump and our ships", () => {
      const g = game(); g.stocks.C1010 = { ammo: 1000, fuel: 0, stores: 0, water: 0 }; const f = { ...E.newFight(), kind: "barrage", dir: "in", hitOn: "dump", at: "C1010", extra: 300 }, roll = E.ROLLS.find((r) => E.shellUs(g, { ...f, roll: r }).r.part.result > 0), a = E.shellUs(g, { ...f, roll }), p = a.r.part.result; clean(a); is(enact(g, a).stocks.C1010.ammo, 1000 - 10 * p); is(E.shellUs(g, { ...f, guns: 3 }).r.part.points, 330);
      const s = at(fleetOf({ Valiant: A }), { Valiant: { at: "C4807" } }), x = E.shellUs(s, { ...f, hitOn: "ship", at: "C4807", extra: 100, full: 30, roll: 66 }); is(x.r.part.points, 80); clean(x); is(E.shellUs(g, { ...f, hitOn: "road", extra: 100, roll: 11 }).r.part.points, 10);
    });
    test("30.41 to 30.46: the Chariot raid, planned seven stages ahead and tried once", () => {
      const g = { ...game(), side: "ax", gt: 36, ops: 2 }; bars(E.planRaid(g, "camp"), "GT 36/3"); let n = { ...g, ops: 3 }; bars(E.planRaid(n, "other"), "Campaign Game"); n = enact(n, E.planRaid(n, "camp")); is(E.ordText(E.raidAt(n)), "GT 39/1"); bars(E.rollRaid(n, { die: 1, sum: 9 }), "planned for GT 39/1"); n = end(n, 7); is([n.gt, n.ops, E.fleetDue(n).length], [39, 1, 1]); bars(E.rollRaid(n, { die: 1, sum: 19 }), "3 dice"); const d = enact(n, E.rollRaid(n, { die: 1, sum: 9 })); bars(E.planRaid(d, "camp"), "only once"); clean(E.rollRaid(n, { die: 6, sum: "" })); bars(E.planRaid({ ...game(), side: "ax", gt: 56, ops: 1 }, "62"), "Game-Turn 59");
      const c = fleetOf({ Valiant: A, Marne: A }), r = enact(c, E.hitFleet(c, { raid: true, die: 4, sum: 4, lose: { Valiant: 4 } })); is([E.shipNow(r, "Valiant").left, E.shipNow(r, "Valiant").held], [2, true]); bars(E.hitFleet(r, { raid: true, die: 6, sum: "" }), "only once");
    });
    test("30.37: the stage of the hit is no stage of repair", () => { let g = fleetOf({ Valiant: A }); g = enact(g, E.hitFleet(g, { at: A, points: 1, lose: {} })); g = end(g, 6); is([E.shipNow(g, "Valiant").hit, E.shipNow(g, "Valiant").fix], [1, 5]); g = enact(g, E.hitFleet(g, { at: A, points: 1, lose: {} })); is(E.shipNow(end(g), "Valiant").hit, 1); });
    test("30.6: a ship left out at set-up does not arrive later", () => { let g = { ...game(), gt: 20, ops: 1 }; g = enact(g, E.setFleet(g, "60", { ...E.openFleet(g, "60"), Valiant: "" })); is(E.shipsDue(g).length, 0); const l = E.shipsDue({ ...g, gt: 60 }); is([l.length > 0, l.includes("Valiant")], [true, false]); });
    test("30.45 and 64.2: the raid in the shorter Campaign Game", () => { const g = fleetOf({ Valiant: A }, { gt: 40 }, "61"); clean(E.hitFleet(g, { raid: true, die: 6, sum: "" })); const s = fleetOf({ Valiant: A }, { gt: 61 }, "63"); bars(E.hitFleet(s, { raid: true, die: 6, sum: "" }), "Campaign Game"); });
    test("30.36: at exactly half a ship stays held", () => { const g = at(fleetOf({ Valiant: A }), { Valiant: { hit: 4, held: true } }), left = (v) => E.shipNow(enact(g, E.fixShip(g, "Valiant", "hit", v)), "Valiant").held; is([left(3), left(2)], [true, undefined]); });
    test("30.39: the San Giorgio against ships in Tobruk harbor", () => { const g = ax(), f = shot({ target: "ship", at: "C4807", ships: { "San Giorgio": true }, roll: 11 }), a = E.recordFight(g, f); clean(a); is(E.barrage(g, f).raw, 2); is(a.issues.some((i) => i.text.includes("sea hexside")), false); bars(E.recordFight(g, { ...f, target: "infantry" }), "only in the next hex"); });
    test("12.14: the San Giorgio joins no guns in another hex", () => {
      const g = ax(), w = "it|100/17 Howitzer"; g.units.b = E.makeUnit("The Tobruk Garrison|2nd Tobruk CD Arty Group", "b"); g.units.b.groups = [{ w, toe: 4 }]; const f = (hex) => { g.units.b.hex = hex; g.stocks[hex] = { ammo: 500, fuel: 0, stores: 0, water: 0 }; return E.recordFight(g, shot({ at: "C4808", hexes: { [hex]: true }, use: { "b.0": 1 }, ships: { "San Giorgio": true }, roll: 11 })); }, says = (a) => a.issues.some((i) => i.cite === "12.14" && i.level === "illegal");
      is([says(f("C4809")), says(f("C4807"))], [true, false]);
    });
    test("30.35: guns that fired at ships do not fight land units, nor the reverse", () => {
      const w = Object.keys(E.REF.weapons).find((k) => k.startsWith("de|") && E.REF.weapons[k].r.vul >= 6 && E.REF.weapons[k].r.bar && E.REF.weapons[k].r.at), g = ax(); g.units.b = E.makeUnit(find((u) => u.side === "ax" && u.groups.length === 1 && E.REF.weapons[u.groups[0].w] && E.REF.weapons[u.groups[0].w].cat === "artillery"), "b"); g.units.b.hex = "C1010"; g.units.b.groups = [{ w, toe: 4 }]; g.stocks.C1010 = { ammo: 500, fuel: 0, stores: 0, water: 0 };
      const sea = shot({ target: "ship", at: "C1010", hexes: { C1010: true }, use: { "b.0": 2 }, roll: 11 }), at2 = { ...sea, kind: "armor", target: "infantry", at: "", roll: 11 }, says = (a) => a.issues.some((i) => i.cite === "30.35" && i.level === "illegal");
      is([says(E.recordFight(g, sea)), says(E.recordFight(g, at2))], [false, false]); const s = enact(g, E.recordFight(g, sea)), l = enact(g, E.recordFight(g, at2)); is([says(E.recordFight(s, at2)), says(E.recordFight(s, { ...at2, kind: "assault", rollA: 11, rollD: 11 })), l.units.b.stage.aim, says(E.recordFight(l, sea))], [true, true, "land", true]);
    });
    test("36.3 and 36.4: guns hit a flying boat basin, not an alighting area", () => {
      const at = "D3015", g = (o) => { let n = game(); for (const [k, v] of Object.entries(o)) n = enact(n, E.setWork(n, at, k, v)); return n; }, f = { ...E.newFight(), kind: "barrage", dir: "in", hitOn: "field", at, extra: 300 }, B = { type: "basin", level: 3 }, S = { type: "strip", level: 1 };
      const hit = (n, o = {}) => { const roll = E.ROLLS.find((r) => E.shellUs(n, { ...f, ...o, roll: r }).r.part.result > 0), a = E.shellUs(n, { ...f, ...o, roll }); clean(a); const w = E.worksAt(enact(n, a), at); return [w.air ? w.air.level : 0, w.boat ? w.boat.level : 0]; };
      const one = hit(g({ boat: B })); is(one[1] < 3, true); const both = g({ air: S, boat: B }); is(hit(both), [0, 3]); const wet = hit(both, { boat: true }); is([wet[0], wet[1] < 3], [1, true]);
      const alight = Object.keys(E.AIR_SIZE).find((k) => k.startsWith("alight")); bars(E.shellUs(g({ boat: { type: alight, level: 1 } }), { ...f, roll: 66 }), "alighting area");
    });
    test("12.31: guns cannot shell places off the map", () => { const f = { ...E.newFight(), kind: "barrage", dir: "in", hitOn: "field", extra: 300, roll: 66 }; bars(E.shellUs(game(), { ...f, at: "LUQA" }), "hex on the map"); bars(E.shellUs({ ...game(), side: "ax" }, { ...f, at: "Tunis" }), "hex on the map"); });
    test("A fleet corrected by hand, and undone", () => { const g = fleetOf({ Valiant: A }), n = enact(g, E.fixShip(g, "Valiant", "hit", 4)); is([E.shipNow(n, "Valiant").left, E.shipNow(n, "Valiant").held], [2, true]); is(E.shipNow(E.undo(n), "Valiant").hit, 0); bars(E.fixShip(g, "Valiant", "at", "nowhere"), "Enter a hex"); is(E.shipNow(enact(g, E.fixShip(g, "Valiant", "at", "c4807")), "Valiant").at, "C4807"); });
  }

  /* ---------- the railroad line, comings and goings, prisoners, the army at a glance ---------- */
  {
    const ALEX = "E3613", stop = (a, text) => { const l = a.issues.filter((i) => i.level === "stop" || i.level === "illegal"); if (!l.some((i) => i.text.includes(text))) throw new Error(`no refusal with "${text}": ${a.issues.map((i) => i.text).join(" | ") || "none"}`); };
    const fine = (a) => { const l = a.issues.filter((i) => i.level === "stop" || i.level === "illegal"); if (l.length) throw new Error(l.map((i) => i.text).join(" | ")); return a; }, go = (g, a) => E.enact(g, fine(a));
    const foot = (id, o = {}) => unit(id, INF8, o), line = (g) => go(g, E.setLine(g, { at: 0, text: "E3613-E3605" }));
    test("52.25: a recorded railroad gives water only while joined to a city", () => {
      let g = line(game()); is(g.rail.line[0].length, 9); is(E.railWet(g, "E3605"), true); is(E.railWet(g, "D3714"), false);
      g = go(g, E.setHolder(g, { from: "E3608", foe: true })); is([E.railWet(g, "E3609"), E.railWet(g, "E3608"), E.railWet(g, "E3605")], [true, false, false]);
      g = go(g, E.setHolder(g, { from: "E3608", foe: false })); is(E.railWet(g, "E3605"), true); g.works = { hexes: { E3607: { rail: "cut" } }, jobs: [] }; is([E.railWet(g, "E3608"), E.railWet(g, "E3606")], [true, false]);
    });
    test("Railroad lines must be read off in order", () => { stop(E.setLine(game(), { at: 0, text: "E3613 E3601" }), "do not touch"); stop(E.setLine(game(), { at: 0, text: "E3613-D3601" }), "one map and in one row"); stop(E.setLine(game(), { at: 0, text: "rubbish" }), "not a hex"); });
    test("8.75: trains carry two Stacking Points and stop at a break", () => {
      const g = line(game(foot("u1", { hex: "E3610" }), foot("u2", { hex: "E3610" }), foot("u3", { hex: "E3610" }))); const n = go(g, E.railTroops(g, { ids: ["u1", "u2"], to: "E3605", dir: "west" })); is([n.units.u1.hex, n.units.u1.stage.own, n.units.u3.hex], ["E3605", 0, "E3610"]);
      stop(E.railTroops(g, { ids: ["u1", "u2", "u3"], to: "E3605", dir: "west" }), "two Stacking Points"); stop(E.railTroops(n, { ids: ["u3"], to: "E3605", dir: "west" }), "already ran west"); const cut = go(g, E.setHolder(g, { from: "E3607", foe: true })); stop(E.railTroops(cut, { ids: ["u1"], to: "E3605", dir: "west" }), "is broken");
    });

    const due = (g) => { const x = E.withdrawals(g, 111)[0]; return x; };
    test("20.83: withdrawals need the place, the strength and the trucks", () => {
      const g = game(foot("u1", { hex: "C1010" })), x = due(g); if (!x) throw new Error("no withdrawal in the schedule after GT 40"); g.gone = { picks: { [x.key]: ["u1"] } }; const a = E.sendAway(g, x.key); stop(a, "not in Cairo or Alexandria"); g.units.u1.hex = ALEX; g.units.u1.groups[0].toe = 1; stop(E.sendAway(g, x.key), "need 75%");
      g.units.u1.groups[0].toe = g.units.u1.max; g.units.u1.trucks.medium = 60; const n = go(g, E.sendAway(g, x.key)); is([!!n.units.u1, E.absent(n).length, E.withdrawals(n, 111).some((y) => y.key === x.key)], [false, 1, false]); is(!!E.undo(n).units.u1, true);
      const b = go(n, E.bringBack(n, { ids: ["u1"], hex: ALEX, full: true })); is([b.units.u1.hex, E.absent(b).length], [ALEX, 0]); stop(E.bringBack(n, { ids: ["u1"], hex: "C1010" }), "Cairo or Alexandria");
    });
    test("20.8: a unit that could not meet the terms never returns", () => { const g = game(foot("u1", { hex: ALEX })), x = due(g); g.gone = { picks: { [x.key]: ["u1"] } }; const n = go(g, E.sendAway(g, x.key, { lost: true })); is([!!n.units.u1, E.absent(n).length], [false, 0]); });
    test("64.75: leaving by choice earns half a point a Game-Turn, at most three", () => { const g = game(foot("u1", { hex: ALEX })), n = go(g, E.leaveByChoice(g, ["u1"])); is(E.volPoints(n), 0); n.gt = 43; is(E.volPoints(n), 1.5); n.gt = 60; is(E.volPoints(n), 3); const b = go(n, E.bringBack(n, { ids: ["u1"], hex: ALEX, full: true })); is(E.volPoints(b), 1); if (!/may not leave again/.test(E.mayLeave(b, b.units.u1))) throw new Error("left again"); });
    test("Arrivals that were missed are listed until set aside", () => { const g = game(), k = find((u) => u.side === "cw" && Array.isArray(u.arr) && u.arr[0] >= 10), [gt, ops] = E.REF.units[k].arr; g.gt = gt; g.ops = ops; const n = E.commit(g, "x", [], () => {}); n.gt += 1; is(E.missed(n).includes(k), true); const m = go(n, E.setAside(n, E.missed(n))); is(E.missed(m), []); });
    test("64.7: the score and what one more place would do", () => { let g = game(); g = E.enact(g, E.setScore(g, { place: "Tobruk", who: "cw" })); g = E.enact(g, E.setScore(g, { rp: { cw: 0, ax: 50 } })); const s = E.score(g); is([s.cw, s.ax, s.who, s.level], [100, 50, "Commonwealth", "Decisive"]); is(s.places.find((p) => p.name === "Tobruk").axTake, { level: "Smashing", ratio: null, who: "Axis" }); });
    const dak = () => find((u) => u.side === "ax" && u.nat === "German" && !["hq", "convoy"].includes(u.cls) && u.toe !== 0), axis = (o = {}) => { const g = game(Object.assign(E.makeUnit(dak(), "u1"), { hex: "", camp: "Tripoli" }, o)); g.side = "ax"; g.gt = 40; g.units.u1.fuel = 500; return g; };
    test("8.8: off the map a unit pays its whole CPA and its fuel for each stage", () => { const g = axis(), a = fine(E.travel(g, { id: "u1", to: "the map" })), n = E.enact(g, a); is([n.units.u1.stage.own, n.units.u1.trip.done, n.units.u1.trip.to], [a.cpa, 1, "the map"]); stop(E.travel(n, { id: "u1" }), "already moved"); let m = E.endStage(n); m.units.u1.fuel = 500; while (m.units.u1.trip) { m = go(m, E.travel(m, { id: "u1" })); if (m.units.u1.trip) { m = E.endStage(m); m.units.u1.fuel = 500; } } is(m.units.u1.hex, "A2802"); });
    test("8.83, 49.14: tanks are filled on leaving a box, and a trip that cannot be paid for is announced", () => {
      const tanks = find((u) => u.side === "ax" && u.cls === "tank" && u.toe !== 0), ready = () => { const g = axis(); g.units.u1 = Object.assign(E.makeUnit(tanks, "u1"), { hex: "", camp: "Tripoli" }); return g; };
      const g = ready(); g.units.u1.fuel = 0; g.units.u1.cargo.fuel = 0; g.sea = E.sea(g); g.sea.box.Tripoli.fuel = 5000; const a = fine(E.travel(g, { id: "u1", to: "the map" })), n = E.enact(g, a), got = n.units.u1.fuel; if (!a.want || a.trip.need < 2) throw new Error("not a trip that burns fuel twice");
      is([got, n.sea.box.Tripoli.fuel], [Math.min(E.tankCapacity(g.units.u1, g.rulings), a.want * (a.trip.need - 1)), 5000 - a.want - got]); const m = E.endStage(n); fine(E.travel(m, { id: "u1" }));
      const p = ready(); p.units.u1.fuel = 0; p.sea = E.sea(p); p.sea.box.Tripoli.fuel = a.want; if (!E.travel(p, { id: "u1", to: "the map" }).issues.some((i) => i.level === "cost" && /stand still/.test(i.text))) throw new Error("no warning");
    });
    test("Convoys without trucks go at the end of the stage, and nothing else does", () => {
      const g = game(foot("u1", { hex: ALEX })), put = (id, trucks, cargo) => { g.units[id] = E.makeConvoy(id, id, trucks, ALEX, "cw"); Object.assign(g.units[id].cargo, cargo); }; put("e1", {}); put("e2", { medium: 1 }); put("e3", {}, { stores: 2 }); put("e4", {}); g.units.u1.parent = null; g.units.e5 = { ...E.makeConvoy("e5", "e5", { light: 1 }, ALEX, "cw"), parent: "e4" }; g.units.u1.groups.forEach((x) => { x.toe = 0; });
      const n = E.endStage(g); is(Object.keys(n.units).sort(), ["e2", "e3", "e4", "e5", "u1"]); is(Object.keys(E.undo(n).units).sort(), ["e1", "e2", "e3", "e4", "e5", "u1"]);
    });
    test("31.0: Rommel adds 5 CPA for the stage and leads fights in his hex", () => { let g = axis({ hex: "C1010", camp: undefined }); g.units.u1.trucks.medium = 0; g = go(g, E.moveRommel(g, { hex: "C1010", cp: 0 })); const was = E.profile(g.units.u1, g.rulings).cpa, n = go(g, E.rommelWith(g, ["u1"])); is(E.profile(n.units.u1, n.rulings).cpa, was + 5); is(E.rommelIn(n, { ...E.newFight(), hexes: { C1010: true } }), true); is(E.rommelIn(n, { ...E.newFight(), hexes: { C1010: true }, rommel: false }), false); stop(E.moveRommel(g, { hex: "C1011", cp: 61 }), "60 CP"); is(E.profile(E.endStage(n).units.u1, n.rulings).cpa, was); });
    test("63.38, 60.47: scenario limits on replacements and convoys", () => { const g = game(); is(E.limits(g).text, []); g.scenario = "last-chance"; is(E.limits(g).none, true); g.scenario = "long-retreat"; is(E.limits(g).share, 0.1); const a = axis(); a.scenario = "campaign"; a.gt = 2; is(E.limits(a).lanes, [2, 3, 6]); a.gt = 3; is(E.limits(a).lanes, null); });

    test("28.17: prisoners need guards, and march at 8 CP", () => {
      let g = game(foot("u1", { hex: ALEX })); const toe = g.units.u1.groups[0].toe; g = go(g, E.formGuards(g, { id: "u1", n: 2 })); is([g.units.u1.groups[0].toe, g.places[ALEX].guards], [toe - 2, 2]); g = go(g, E.takePrisoners(g, { n: 10, hex: ALEX, from: "E3612" })); is(g.places[ALEX].prisoners, 10); is(E.captiveDue(g), []);
      stop(E.marchPrisoners(g, { from: ALEX, to: "E3612", n: 10, guards: 1, cp: 4 }), "need 2 Guard Points"); stop(E.marchPrisoners(g, { from: ALEX, to: "E3612", n: 10, guards: 2, cp: 9 }), "8 CP"); stop(E.marchPrisoners(g, { from: ALEX, to: "E3612", n: 5, guards: 2, cp: 4 }), "without a guard");
      const n = go(g, E.marchPrisoners(g, { from: ALEX, to: "E3612", n: 10, guards: 2, cp: 4 })); is([n.places[ALEX].prisoners, n.places.E3612.prisoners, n.places.E3612.guards], [0, 10, 2]); const out = go(n, E.marchPrisoners(n, { from: "E3612", to: ALEX, n: 10, guards: 2, cp: 4 })); is([out.supply.sent, out.places[ALEX].guards, out.places[ALEX].prisoners], [10, 2, 0]);
    });
    test("17.55: some equipment may be destroyed before a surrender", () => {
      const g = game(foot("u1"), crusaders({ id: "u2" })); g.units.u1.trucks.medium = 10; stop(E.surrender(g, { ids: ["u1"] }), "surrenders together"); const a = fine(E.surrender(g, { ids: ["u1", "u2"], guns: 6, trucks: 4 })); is([a.wreck.gear, a.wreck.trucks], [5, 6]); if (!/5 Crusader/.test(a.tell) || !/4 medium Truck Points/.test(a.tell)) throw new Error(a.tell); const n = E.enact(g, a); is(Object.keys(n.units), []); is(Object.keys(E.undo(n).units).length, 2);
      const r = fine(E.surrender(g, { ids: ["u1"], forced: true })); is(r.got.men, g.units.u1.groups[0].toe); stop(E.surrender(g, { ids: ["u1"], forced: true, guns: 3 }), "voluntary");
    });
    test("9.26: a battalion under half its TOE is a shell", () => { const g = game(foot("u1")); is(E.spOf(g, g.units.u1), 1); g.units.u1.groups[0].toe = Math.ceil(g.units.u1.max / 2) - 1; is(E.spOf(g, g.units.u1), 0); g.rulings.shells = "no"; is(E.spOf(g, g.units.u1), 1); });

    test("49.16: supplies are shared out in order, and shortages named", () => {
      const g = game(crusaders({ id: "u1", fuel: 0 }), foot("u2")); g.units.u2.trucks.medium = 10; g.units.u2.fuel = E.tankCapacity(g.units.u2, g.rulings); g.stocks.C1010 = { ammo: 5, fuel: 20, stores: 0, water: 0 }; const cap = E.tankCapacity(g.units.u1, g.rulings), a = E.distribute(g, { hex: "C1010", tanks: true, want: { u2: { ammo: 8 } }, keep: true }); is([a.short.ammo, a.short.fuel], [3, cap - 20]); const n = E.enact(g, a); is([n.units.u1.fuel, n.units.u2.cargo.ammo, n.stocks.C1010.fuel, n.stocks.C1010.ammo, n.units.u2.want.ammo], [20, 5, 0, 0, 8]); is(E.undo(n).units.u1.fuel, 0);
      const back = E.enact(n, E.distribute(n, { hex: "C1010", want: { u2: { ammo: 1 } } })); is([back.units.u2.cargo.ammo, back.stocks.C1010.ammo], [1, 4]);
    });
    test("The army table filters and sorts", () => { const g = game(foot("u1", { name: "Alpha", coh: -6 }), foot("u2", { name: "Bravo", hex: "D3714" })), names = (o) => E.armyRows(g, o).map((r) => r.name); is(names({}), ["Alpha", "Bravo"]); is(names({ q: "d37" }), ["Bravo"]); is(names({ filter: "low" }), ["Alpha"]); is(names({ map: "D" }), ["Bravo"]); is(names({ sort: "name", down: true }), ["Bravo", "Alpha"]); is(E.armyRows(g, { q: "alpha" })[0].rests, 2); });
    test("The outlook counts how long a hex lasts", () => { const g = game(foot("u1")), need = E.outlook(g, { turns: 4 }).list[0].need.stores / 4; if (!(need > 0)) throw new Error("no need"); g.stocks.C1010.stores = need * 3; const r = E.outlook(g, { turns: 4 }).list[0]; is([r.last.stores, r.short.stores], [3, need]); });
    test("A route turned round ends where it began", () => { const r = E.wayBack({ startTerrain: "clear", start: "C1010", steps: [step({ n: 2, path: "road" }), step({ terrain: "rough", sides: ["up_slope"] }), step({ hex: "C1014" })] }); is(r.steps.map((s) => [s.n, s.terrain, s.sides, s.hex]), [[1, "rough", [], ""], [1, "clear", ["down_slope"], ""], [2, "clear", [], "C1010"]]); is([r.startTerrain, r.turned.length], ["clear", 1]); });
    test("Old entries keep their text but not their undo", () => { let g = game(foot("u1")); for (let i = 0; i < 6; i++) g = E.endStage(g); g = E.trimLog(g); is(g.log.length, 6); is(g.log[0].undo, null); is(!!g.log[5].undo, true); let n = g; for (let i = 0; i < 10; i++) n = E.undo(n); is(n.log.length > 0 && n.log[n.log.length - 1].undo, null); });
    test("38.2: a whole base is readied one squadron after the other", () => {
      const B = "D3714", lot = { t: "cw|Blenheim IV", n: 6, at: B, row: 0, fuel: false, fit: true, gun: false }, t = Object.keys(E.REF.air.planes).find((k) => k.startsWith("cw|") && k.includes("Blenheim")), sq = (id) => ({ id, name: id, nat: "cw", cpa: 25, sgsu: true, base: B, role: "fighter", lots: [{ ...lot, t }], flags: { working: false }, paid: { gt: 40, at: "40/2" } });
      const g = game(); g.ops = 2; g.works = { hexes: { [B]: { air: { type: "airfield", level: 6 } } }, jobs: [] }; const each = E.planeOf(t).rows[0].fuel; g.stocks[B] = { ammo: 10, fuel: 9 * each, stores: 10, water: 10 }; g.air = { ...E.clone(E.air(g)), sq: { s1: sq("s1"), s2: sq("s2") } }; is(E.baseWork(g, B).length, 2); stop(E.readyBase(g, { base: B, rows: [{ sq: "s1" }, { sq: "s2" }] }), "s2: This takes"); const n = go({ ...g, stocks: { ...g.stocks, [B]: { ...g.stocks[B], fuel: 12 * each } } }, E.readyBase({ ...g, stocks: { ...g.stocks, [B]: { ...g.stocks[B], fuel: 12 * each } } }, { base: B, rows: [{ sq: "s1" }, { sq: "s2" }] })); is([n.stocks[B].fuel, n.air.sq.s2.lots.every((l) => l.fuel)], [0, true]);
    });
    test("20.83: a withdrawal that was missed stays on the list as overdue", () => { let g = game(foot("u1", { hex: ALEX })), x = due(g); g.gt = x.s.gt; g.ops = x.s.ops; g = E.endStage(g); const y = E.withdrawals(g, 0).find((z) => z.key === x.key); if (!y || y.left !== -1) throw new Error("gone"); g.gone = { picks: { [x.key]: ["u1"] } }; stop(E.sendAway(g, x.key), "date has passed"); is(E.withdrawals(go(g, E.setAside(g, [x.key])), 0).some((z) => z.key === x.key), false); });
    test("A partial return leaves no broken attachments and no cargo without trucks", () => {
      const hq = find((u) => u.side === "cw" && u.hq), g = game(unit("u1", hq, { hex: ALEX }), foot("u2", { hex: ALEX, parent: "u1" })); g.units.u1.cargo.fuel = 50; g.units.u1.trucks.medium = 90; const x = due(g); g.gone = { picks: { [x.key]: ["u1"] } }; const n = E.enact(g, E.sendAway(g, x.key)), row = E.REF.schedule.find((s) => s.side === "cw" && s.what === "return" && Object.values(E.trucksIn(s.trucks)).some((v) => v)); n.gt = row.gt; n.ops = row.ops;
      const b = E.enact(n, E.bringBack(n, { ids: ["u1"], hex: ALEX, full: true, key: E.rowKey(row) })); is([b.units.u1.cargo.fuel, b.units.u1.trucks], [0, E.trucksIn(row.trucks)]); is(b.gone.list.flatMap((e) => Object.values(e.units)).map((u) => [u.id, u.parent]), [["u2", null]]);
    });
    test("8.78: no train west of a hex the enemy holds", () => { let g = line(game(foot("u1", { hex: "E3607" }))); g = go(g, E.setHolder(g, { from: "E3610", foe: true })); stop(E.railTroops(g, { ids: ["u1"], to: "E3605", dir: "west" }), "No hex west of that"); });
    test("Enemy control of other track survives a new line", () => { let g = game(); g.places = { D2010: { pipe: "rail" } }; g = go(g, E.setHolder(g, { from: "D2010", foe: true })); g = line(g); is(g.rail.foe, ["D2010"]); is(E.railWet(g, "D2010"), false); });
    test("64.74: points of types no longer built still count as unused", () => { const g = game(); g.gt = 111; is(E.unusedPoints(g, "cw:Crusader Mk.I"), 35); g.replace = { before: { "cw:Crusader Mk.I": 18 } }; is(E.unusedPoints(g, "cw:Crusader Mk.I"), 17); });
    test("64.53: the shorter campaign has smaller pools", () => { const g = game(); g.gt = 40; g.scenario = "desert-fox-campaign"; is([E.unusedPoints(g, "cw:Matilda Mk.II"), E.unusedPoints(g, "cw:Sherman"), E.poolLeft(g, "cw:25-pounder Gun", 40).all], [20, 62, 230]); g.side = "ax"; is([E.unusedPoints(g, "it:Light AA"), E.unusedPoints(g, "it:CV33 (L3/35)"), E.unusedPoints(g, "de:PzIIIE")], [52, 60, 38]); });
    test("63.38, 60.47: scenario limits also hold for rolled production", () => { const g = game(); g.scenario = "last-chance"; stop(E.rollProduction(g, { gt: 44, light: 1, medium: 1, heavy: 1, inf1: 1, inf2: 1 }), "no replacements"); g.scenario = "campaign"; g.gt = 1; stop(E.rollProduction(g, { gt: 5, light: 1, medium: 1, heavy: 1, inf1: 1, inf2: 1, early: true }), "before Game-Turn 7"); });
    test("9.27: the Sirte Division at full strength is a full division", () => {
      const keys = Object.keys(E.REF.units).filter((k) => k.startsWith("61 Sirte|")), ids = Object.fromEntries(keys.map((k, i) => [k, `u${i + 1}`])), put = (flat) => { const g = game(...keys.map((k) => Object.assign(E.makeUnit(k, ids[k]), { hex: "C1010", parent: E.REF.units[k].parent ? ids[flat ? "61 Sirte|61 Sirte Div HQ" : E.REF.units[k].parent] : null }))); g.side = "ax"; return E.spOf(g, g.units[ids["61 Sirte|61 Sirte Div HQ"]]); }; is(E.REF.units["61 Sirte|II/70 Infantry Bn"].parent, "61 Sirte|70 Infantry Regt HQ"); is([put(false), put(true)], [5, 5]);
    });
    test("28.12: prisoners of an attack are measured from where they surrendered", () => { const g = game(); is(fine(E.takePrisoners(g, { n: 2, hex: "C1014", from: ["C1010"], reach: 4 })).blocked, false); stop(E.takePrisoners(g, { n: 2, hex: "C1015", from: ["C1010"], reach: 4 }), "three hexes"); });
    test("The outlook allows for evaporation, but not in tanks", () => {
      const g = game(crusaders({ id: "u1", fuel: 0 })); const need = E.outlook(g, { turns: 1 }).list[0].need.fuel, pct = E.rateFor({ ...g, gt: 41 }, "weekly"); if (!(pct > 0 && need > 0)) throw new Error(`no evaporation: ${pct} ${need}`); g.stocks.C1010.fuel = 4 * need; const r = E.outlook(g, { turns: 4 }).list[0]; is(r.last.fuel, 3); if (!(r.short.fuel > 0)) throw new Error("no shortage shown"); g.stocks.C1010.fuel += r.short.fuel; is(E.outlook(g, { turns: 4 }).list[0].last.fuel, 4); g.stocks.C1010.fuel -= 1; is(E.outlook(g, { turns: 4 }).list[0].last.fuel, 3);
      g.stocks.C1010.fuel = 0; g.units.u1.fuel = E.tankCapacity(g.units.u1, g.rulings); const t = E.outlook(g, { turns: 1 }).list[0]; is(t.last.fuel, Math.floor(g.units.u1.fuel / need + 1e-9));
    });
    test("15.86: own tanks that were captured leave no marker", () => {
      const g = game(crusaders({ id: "u1" })); g.stocks.C1010.ammo = 50; const f = { ...E.newFight(), role: "def", hexes: { C1010: true }, use: { "u1:0": 10 }, foe: [{ k: E.foeList("ax").find((x) => x.group === "Infantry").k, toe: 60 }] }, k = E.ours(g, f)[0].id; f.use = { [k]: 10 }; f.lose = { [k]: 4 }; let hit = null; for (const a of E.R36 || [11, 12, 13, 14, 15, 16, 21, 22, 23, 24, 25, 26, 31, 32, 33, 34, 35, 36, 41, 42, 43, 44, 45, 46, 51, 52, 53, 54, 55, 56, 61, 62, 63, 64, 65, 66]) { const t = { ...f, myMoraleRoll: 33, foeMoraleRoll: 33, rollA: 33, rollD: a }, r = E.assault(g, t); if (r.D && r.D.captured) { hit = t; break; } } if (!hit) throw new Error("no capture found"); const n = E.enact(g, E.recordFight(g, { ...hit, tookTanks: 3 })); is(n.markers.reduce((s, m) => s + m.n, 0), 1);
    });
  }

  // Scenario set-up (59 to 63).
  {
    const start = (grp, side) => { const s = E.REF.scenarios.find((x) => x.group === grp), g = E.newGame({ id: "t", name: "T", side, gt: s.gt, ops: s.ops }); g.scenario = s.id; return g; }, go = (g, a) => { if (a.blocked) throw new Error(a.issues.map((i) => i.text).join(" | ")); return E.enact(g, a); };
    const named = (g, x) => Object.values(g.units).find((u) => u.name === x), stop = (a, text) => { if (!a.issues.some((i) => i.text.includes(text))) throw new Error(`no issue containing "${text}". Got: ${a.issues.map((i) => i.text).join(" | ") || "none"}`); };
    for (const grp of ["60", "61", "62", "63"]) for (const side of ["cw", "ax"]) test(`${grp}: the fixed part of the ${side} set-up goes in at once, and undoes`, () => {
      const g = start(grp, side), n = go(g, E.setAll(g)), left = E.setupLeft(n), row = (u) => E.REF.setup[grp].land.find((r) => r.units.some((x) => x[0] === u.ref));
      is(left.others.map((o) => o.id), []); is(left.land.filter(E.fixedRow).length, 0); is(left.supply.filter((x) => E.fixedDumps(n, x).length).length, 0); stop(E.setAll(n), "already in place");
      for (const u of Object.values(n.units)) { if (u.parent && !n.units[u.parent]) throw new Error(`${u.name} has no headquarters`); if (!u.parent && !u.camp && !E.validHex(u.hex)) throw new Error(`${u.name} is nowhere`); if (u.fuel !== E.tankCapacity(u, n.rulings)) throw new Error(`${u.name} is not full`); if (u.ref && row(u).side !== side) throw new Error(`${u.name} is on the wrong side`); }
      for (const r of E.REF.setup[grp].land.filter((x) => x.side === side && x.trucks && E.fixedRow(x))) for (const t of E.TRUCKS) is(E.sum(Object.values(n.units).filter((u) => u.ref && row(u) === r), (u) => u.trucks[t]), r.trucks[t], `${r.id} ${t}`);
      const back = E.undo(n); is([Object.keys(back.units).length, Object.keys(back.stocks).length, back.setup == null], [0, 0, true]);
    });
    test("59.2: scenarios assign units as they print them; attached units keep their own headquarters", () => {
      const all = (grp, side) => { let g = start(grp, side); g = go(g, E.setAll(g)); for (const r of E.REF.setup[grp].land.filter((x) => x.side === side && !E.setupBook(g).land.includes(x.id) && x.units.length && !x.pick && !E.needsHost(x))) { const a = E.placeRow(g, r.id, { at: Object.fromEntries(E.setupParts(r).map((p) => [p.key, r.hexes[0] || "C4807"])) }); if (!a.blocked) g = E.enact(g, a); } return g; };
      const up = (g, end) => { const u = Object.values(g.units).find((x) => x.ref && x.ref.endsWith(end)); if (!u) throw new Error(`${end} is not there`); return E.parentOf(g, u); }, c = all("62", "cw"), a = all("63", "cw");
      is([up(c, "22nd-armored-brigade/22"), up(c, "7th-armored-division/4"), up(c, "/2/13 Aus"), up(c, "/1 RNF")], ["7th-armored-division/7#hq-div", null, up(start("62", "cw") && { ...c, units: { q: E.makeUnit(Object.keys(E.REF.units).find((k) => k.endsWith("/2/13 Aus")), "q") } }, "/2/13 Aus"), "70th-infantry-division/70"]);
      is([up(a, "22nd-armored-brigade/22"), up(a, "8th-armored-division/24"), up(a, "/1 Greek#hq-bde"), up(a, "unassigned-armor-class-units/3 Hus")], ["7th-armored-division/7#hq-div", "10th-armored-division/10", "50th-infantry-division/50#hq-div", null]);
      for (const [grp, side] of [["60", "cw"], ["60", "ax"], ["61", "cw"], ["61", "ax"], ["62", "ax"], ["63", "ax"]]) for (const g of [all(grp, side)]) for (const u of Object.values(g.units)) if (u.parent) E.fitCheck(g, u.id, u.parent);
    });
    test("59.2: a formation can be split over the hexes of its entry", () => {
      let g = start("62", "ax"); const r = E.REF.setup["62"].land.find((x) => x.id === "62-41"), top = r.units[0][0], split = [top], parts = E.setupParts(r, split); if (parts.length < 4) throw new Error("not split");
      const at = Object.fromEntries(parts.map((p, i) => [p.key, r.hexes[i % 3]])); g = go(g, E.placeRow(g, r.id, { at, split })); is(new Set(Object.values(g.units).filter((u) => !u.parent).map((u) => u.hex)).size, 3); is(E.sum(Object.values(g.units), (u) => u.trucks.medium), r.trucks.medium);
      stop(E.placeRow(start("62", "ax"), r.id, { at: Object.fromEntries(parts.map((p) => [p.key, "C1010"])), split }), "starts in");
    });
    test("60.41: the 6th Australian Division starts in training, the 4th Indian does not", () => {
      let g = start("60", "cw"); g = go(g, E.setAll(g)); g = go(g, E.placeRow(g, "60-39", { at: Object.fromEntries(E.setupParts(E.REF.setup["60"].land.find((x) => x.id === "60-39")).map((p) => [p.key, "E1829"])) }));
      is([E.needsTraining(named(g, "2/1 Aus Infantry Bn")), E.needsTraining(named(g, "3/1 Punjab Regt"))], [true, false]);
    });
    test("61.38: the tanks of the 7th Armored Division start broken down", () => {
      let g = start("61", "cw"); const r = E.REF.setup["61"].land.find((x) => x.id === "61-7"); g = go(g, E.placeRow(g, r.id, { at: Object.fromEntries(E.setupParts(r).map((p) => [p.key, "E3613"])) }));
      const u = named(g, "8th Hussars"); is(E.toeOf(u), 0); is(g.markers.filter((m) => m.from === u.name && m.hex === "E3613").length > 0, true);
    });
    test("59.44, 62.34: truck pools run down and keep to their limits", () => {
      let g = start("62", "cw"); g = go(g, E.setAll(g)); const x = E.REF.setup["62"].trucks[0]; stop(E.handOut(g, { id: x.id, to: "C4807", trucks: { light: 11 } }), "Tobruk"); stop(E.handOut(g, { id: x.id, to: "B4432", trucks: { light: 1 } }), "map C"); stop(E.handOut(g, { id: x.id, to: "C4807", trucks: { light: 999 } }), "Only 150");
      g = go(g, E.handOut(g, { id: x.id, to: "C4807", trucks: { light: 10, medium: 20 } })); is(E.poolRest(g, x), { light: 140, medium: 380, heavy: 150 });
      const c = named(g, "Convoy 1"); g = go(g, E.loadTrucks(g, [c.id], { light: "ammo", medium: "fuel" })); is(g.units[c.id].cargo, { ammo: 20, fuel: 2400, stores: 0, water: 0 }); stop(E.loadTrucks(g, [c.id], { light: "ammo" }), "Already loaded");
    });
    test("9.31: a convoy takes no stacking room, so a full hex does not keep it out", () => {
const key = Object.keys(E.REF.units).find((k) => { const u = E.REF.units[k]; return u.side === "cw" && u.sp === 1 && !u.hq && u.code && E.REF.codes[u.code].mob === "foot"; });
      let g = E.commit(E.newGame({ id: "t", name: "t", side: "cw", gt: 1, ops: 1 }), "", [], (n) => { for (let i = 0; i < 7; i++) { const u = E.makeUnit(key, `u${++n.seq}`); u.hex = i ? "C2002" : "C2001"; n.units[u.id] = u; } });
      const plan = (id) => ({ ...E.newPlan([id]), steps: [{ ...E.newStep(), hex: "C2002" }], water: false }), over = (r) => r.issues.some((i) => i.level === "illegal" && /Stacking/.test(i.text)), foot = Object.values(g.units).find((u) => u.hex === "C2001");
      is(over(E.planMove(g, plan(foot.id))), true); g = go(g, E.newConvoy(g, { name: "Trucks", trucks: { light: 0, medium: 5, heavy: 0 }, hex: "C2001" })); is(over(E.planMove(g, plan(Object.values(g.units).find((u) => u.cls === "convoy").id))), false);
    });
    test("54.2: a mixed load fits when some way of sharing it among the trucks fits", () => {
      const t = { light: 10, medium: 10, heavy: 0 }, load = (c) => Math.round(E.truckLoad({ ammo: 0, fuel: 0, stores: 0, water: 0, ...c }, t) * 1000) / 1000;
      is(load({ ammo: 20, stores: 150 }), 1); is(load({ water: 1400 }), 1); is(load({ water: 700 }), 0.5); is(load({ ammo: 40, water: 500 }), 1); is(load({ ammo: 41, water: 500 }) > 1, true); is(load({}), 0);
      is(E.truckLoad({ ammo: 1, fuel: 0, stores: 0, water: 0 }, { light: 0, medium: 0, heavy: 0 }), Infinity);
    });
    test("60.44, 59.45: supplies the scenario names make a dump, and full trucks are not overloaded", () => {
      let g = start("60", "cw"); g = go(g, E.setAll(g)); is(E.placeAt(g, "D3714").dump, "real"); is(g.stocks.D3714.stores, 4000);
      const x = E.REF.setup["60"].trucks.find((y) => y.id === "60-t5"); g = go(g, E.handOut(g, { id: x.id, to: "D3714", trucks: { light: 5, medium: 10, heavy: 5 } }));
      const c = Object.values(g.units).filter((u) => u.cls === "convoy").pop(); g = go(g, E.loadTrucks(g, [c.id], { light: "ammo", medium: "stores", heavy: "water" })); is(E.truckLoad(g.units[c.id].cargo, g.units[c.id].trucks) <= 1 + 1e-9, true);
    });
    test("No unit in the lists is without a strength, a code or a maximum, and inferred values say so", () => {
      const U = Object.entries(E.REF.units); is(U.filter(([, u]) => u.gap || (u.side === "ax" && (!u.code || u.morale == null))).map(([k]) => k), []); is(U.filter(([, u]) => u.filled).length, 58); is(U.filter(([, u]) => /^Inferred/.test(u.filled || "")).length, 11);
      let g = start("60", "ax"); g = go(g, E.setAll(g)); const u = named(g, "I/157 Infantry Bn (63 Cirene)"); is([E.toeOf(u), u.max, u.morale], [7, 7, -1]); is(E.REF.units["unassigned-artillery-units/78 Fld"].arr, [56, 2]);
    });
    test("61.36: dumps keep to the pool, the largest share, the smallest amount and the count", () => {
      const g = start("61", "cw"), x = E.REF.setup["61"].supply.find((y) => y.id === "61-s2"), put = (l) => E.placeDumps(g, x.id, l), d = (hex, o) => ({ hex, ammo: 100, fuel: 100, stores: 100, ...o });
      stop(put([d("B4004", { ammo: 426 })]), "at most 425 ammunition"); stop(put([d("B4004", { ammo: 49 })]), "at least 50"); stop(put([d("C1010")]), "twelve hexes"); stop(put([d("B4004"), { hex: "B4004", dummy: true }]), "already has a real dump"); stop(put([d("B4004", { ammo: 1701 })]), "gives 1700");
      const n = go(g, put([d("B4004"), { hex: "B5407", dummy: true }])); is([E.isDump(n, "B4004"), n.places.B5407.dump, n.stocks.B4004.fuel], [true, "dummy", 100]); is(E.supplyRest(n, x).ammo, 1600);
    });
    const RO = (g, id, o = {}) => { const r = E.REF.setup[E.setupOf(g).id].land.find((x) => x.id === id); return go(g, E.placeRow(g, id, { at: Object.fromEntries(E.setupParts(r).map((p) => [p.key, r.hexes[0] || o.hex])), ...o })); }, line = (g, id) => E.setupLeft(g).supply.some((x) => x.id === id);
    test("61.38, 61.32: every tank of the 7th Armored is broken down, at full strength, and 4 RTR is in the 4th Brigade", () => {
      const g = RO(start("61", "cw"), "61-7"), lost = (n) => E.sum(g.markers.filter((m) => m.from === n), (m) => m.n); is(["1st Royal Tank Regt", "8th Hussars", "7th Queens Own Hussars", "4th Royal Tank Regt", "7th Armored Div HQ", "7th Armored Bde HQ"].map(lost), [10, 10, 10, 10, 1, 1]); is(g.units[named(g, "4th Royal Tank Regt").parent].name, "4th Armored Bde HQ");
    });
    test("61.41: the Blackshirt units stand with their divisions, and three Oasis companies are placed", () => {
      let g = RO(start("61", "ax"), "61-12", { hex: "A2505" }); is(["9th CCNN Legion HQ", "32nd CCNN Bn", "33rd CCNN Bn", "7th CCNN Legion HQ"].map((x) => g.units[named(g, x).parent].name), ["17th Pavia Div HQ", "25th Bologna Div HQ", "27 Brescia Div HQ", "55th Savona Div HQ"]); is(g.units[named(g, "60th CCNN Bn").parent].name, "9th CCNN Legion HQ");
      const [a, b, c] = E.REF.setup["61"].land.find((x) => x.id === "61-15").pick.from; for (const [id, k] of [["61-15", c], ["61-16", a], ["61-17", b]]) g = go(g, E.placeRow(g, id, { pick: [k] })); is([a, b, c].map((k) => Object.values(g.units).find((u) => u.ref === k).hex), ["A0817", "A1816", "A1318"]);
    });
    test("62.41, 63.31: the 155th Artillery has its second battalion, and the combined armored cars may reach 8", () => {
      const g = go(start("62", "ax"), E.setAll(start("62", "ax"))), u = named(g, "I/75 Artillery Bn"); is([g.units[u.parent].name, u.hex], ["155th Artillery Regt HQ", "C4216"]);
      const c = go(start("63", "cw"), E.setAll(start("63", "cw"))), v = named(c, "4th SA Armored Car Regt"); is([v.max, E.toeOf(v)], [8, 7]);
    });
    test("63.31: 1 point of 6-pounders on foot, 2 when motorized, none for machine-gun or anti-tank units", () => {
      let g = start("63", "cw"); g = go(g, E.setAll(g)); for (const r of E.setupLeft(g).land.filter((x) => x.units.length)) g = RO(g, r.id); const six = (x) => E.sum(named(g, x).groups.filter((y) => y.w === "cw|6-pounder"), (y) => y.toe), was = JSON.stringify(named(g, "73rd Anti-tank Regt").groups), mg = JSON.stringify(named(g, "1st RNF MG Bn").groups), b4 = [six("2nd Rifle Brigade"), six("5th Black Watch")];
      g = go(g, E.upgradeGuns(g)); is([six("2nd Rifle Brigade") - b4[0], six("5th Black Watch") - b4[1]], [2, 1]); is(JSON.stringify(named(g, "73rd Anti-tank Regt").groups), was); is(JSON.stringify(named(g, "1st RNF MG Bn").groups), mg);
    });
    test("59.53: dummies stay open after the supplies run out, and never replace a real dump", () => {
      let g = start("60", "ax"); is(line(g, "60-s8"), true); g = go(g, E.placeDumps(g, "60-s6", [{ hex: "C4010", ammo: 1000, fuel: 1500, stores: 1500, water: 200 }])); is(line(g, "60-s6"), false); stop(E.placeDumps(g, "60-s8", [{ hex: "C4010", dummy: true }]), "already has a real dump");
      g = go(g, E.placeDumps(g, "60-s8", [{ hex: "C4011", dummy: true }])); is(line(g, "60-s8"), true); stop(E.placeDumps(g, "60-s7", [{ hex: "C4011", ammo: 1 }]), "already has a dummy"); g = go(g, E.placeDumps(g, "60-s8", [{ hex: "C4012", dummy: true }])); is(line(g, "60-s8"), false);
      g = start("61", "cw"); const x = E.REF.setup["61"].supply.find((y) => y.id === "61-s2"), n = (k, i) => Math.floor(x.n[k] / 9) + (i < x.n[k] % 9 ? 1 : 0); g = go(g, E.placeDumps(g, x.id, x.hexes.slice(0, 9).map((hex, i) => ({ hex, ammo: n("ammo", i), fuel: n("fuel", i), stores: n("stores", i) })))); is([E.stockText(E.supplyRest(g, x)), line(g, x.id), E.dummiesLeft(g, x)], ["nothing", true, 3]);
    });
    test("63.45: facilities the player sites stay open work, and each gets its supplies", () => {
      let g = start("63", "ax"); g = go(g, E.setAll(g)); is(E.setupLeft(g).sites.map((x) => [x.type, x.left]), [["airfield", 9], ["strip", 8], ["basin", 1], ["alighting area", 1]]); is(line(g, "63-s14"), true); if (!E.setupDue(g).some((x) => x[1].includes("air facilities you site"))) throw new Error("not mentioned");
      g = go(g, E.placeSite(g, { type: "airfield", hex: "C4507" })); stop(E.placeSite(g, { type: "airfield", hex: "C4507" }), "already has one"); is(E.setupLeft(g).sites[0].left, 8); const x = E.REF.setup["63"].supply.find((y) => y.id === "63-s14"); g = go(g, E.placeDumps(g, x.id, E.fixedDumps(g, x))); is(g.stocks.C4507, { ammo: 150, fuel: 350, stores: 25, water: 50 }); is(E.fixedDumps(g, x), []); is(line(g, x.id), true);
    });
    test("Supplies and units entered by hand are neither doubled nor left open", () => {
      let g = start("60", "ax"); g.stocks.C4807 = { ammo: 200, fuel: 2000, stores: 500, water: 0 }; const a = E.setAll(g); stop(a, "already at C4807"); g = go(g, a); is([g.stocks.C4807.fuel, line(g, "60-s0"), g.stocks.C4321.fuel], [2000, true, 1000]); const x = E.REF.setup["60"].supply[0]; stop(E.placeDumps(g, x.id, E.fixedDumps(g, x)), "adds to it"); g = go(g, E.placeDumps(g, x.id, E.fixedDumps(g, x), { have: true })); is([g.stocks.C4807.fuel, line(g, "60-s0")], [2000, false]);
      let c = start("60", "cw"); const r = E.REF.setup["60"].land.find((y) => y.id === "60-31"); r.units.forEach(([k, up], i) => { c.units[`u${i + 1}`] = Object.assign(E.makeUnit(k, `u${i + 1}`), { hex: "C3520" }); }); c.seq = r.units.length; const k = Object.keys(c.units).length; c = go(c, E.placeRow(c, r.id)); is([Object.keys(c.units).length, E.setupBook(c).land, E.sum(Object.values(c.units), (u) => u.trucks.medium)], [k, [r.id], r.trucks.medium]);
    });
    const hand = (g, id, hex, keep = () => true) => { const r = E.REF.setup[E.setupOf(g).id].land.find((y) => y.id === id); r.units.filter(keep).forEach(([k]) => { const u = E.makeUnit(k, `u${++g.seq}`); u.hex = hex; g.units[u.id] = u; }); return r; };
    test("An entry partly on the books: the rest joins its headquarters, and trucks are not given twice", () => {
      for (const rich of [true, false]) {
        const g = start("60", "cw"), all = E.REF.setup["60"].land.find((y) => y.id === "60-36"), last = all.units.at(-1)[0], hex = all.hexes[0] || "C3520", r = hand(g, "60-36", hex, ([k]) => k !== last); if (rich) Object.values(g.units)[0].trucks = { light: 5, medium: 20, heavy: 2 };
        const a = E.setAll(g), n = go(g, a), u = Object.values(n.units).find((x) => x.ref === last), mine = Object.values(n.units).filter((x) => r.units.some(([k]) => k === x.ref)); is(n.units[u.parent].ref, r.units.at(-1)[1]); is(E.sum(mine, (x) => x.trucks.medium), rich ? 20 : r.trucks.medium); if (rich) stop(a, "listed ones are not added");
      }
    });
    test("Two supply lines in one hex: settling one by hand still protects the other", () => {
      let g = start("62", "cw"); g.stocks.C4807 = { ammo: 950, fuel: 1850, stores: 575, water: 50 }; const x = E.REF.setup["62"].supply.find((y) => y.id === "62-s0"); g = go(g, E.placeDumps(g, x.id, E.fixedDumps(g, x), { have: true })); const a = E.setAll(g); stop(a, "already at C4807"); is(go(g, a).stocks.C4807.fuel, 1850);
    });
    test("The Oasis entries close when the companies were entered by hand", () => {
      let g = start("61", "ax"); hand(g, "61-15", "A0817", () => false); for (const k of E.REF.setup["61"].land.find((x) => x.id === "61-15").pick.from) { const u = E.makeUnit(k, `u${++g.seq}`); u.hex = "A0817"; g.units[u.id] = u; } const n = Object.keys(g.units).length;
      for (const id of ["61-15", "61-16", "61-17"]) g = go(g, E.placeRow(g, id)); is([Object.keys(g.units).length, E.setupLeft(g).land.some((r) => r.pick)], [n, false]);
    });
    test("61.36: Benghazi holds 10 Prisoner Points under one guard", () => { const g = start("61", "cw"), n = go(g, E.setAll(g)); is([n.places.A4827.prisoners, n.places.A4827.guards], [10, 1]); });
    test("62.32: the tanks in Alexandria wait until GT 58 before repair", () => { const g = start("62", "cw"), n = go(g, E.setAll(g)); is(E.repairable(n), 0); n.gt = 58; n.ops = 1; is(E.repairable(n), 51); });
    test("61.31, 4.43: units that left before the scenario come back on their date, with their trucks and strength", () => {
      let g = start("61", "cw"); g = go(g, E.setAll(g)); is(E.withdrawals(g, 20).some((x) => /Aus Div \[Less: 16th|17 Aus/.test(x.s.text)), false); is(E.withdrawals(g, 111).some((x) => x.s.gt === 36 && x.s.ops === 3), true);
      const key = E.returns(g, 111).map(E.rowKey).find((k) => k.includes("6th NZ")), ids = E.absent(g).filter((x) => x.from.due === key).map((x) => x.u.id); is(ids.length, 4); g.gt = 31; g.ops = 1; const a = E.bringBack(g, { ids, hex: "E3613", full: true, key }); is(a.issues.filter((i) => i.level !== "note").length, 0); g = go(g, a);
      const at = (k) => Object.values(g.units).find((u) => u.ref === `2nd-new-zealand-division/${k}`), hq = at("6 NZ"), b = at("24 NZ"); is([E.toeOf(b), g.units[b.parent].hq, E.sum(Object.values(g.units).filter((u) => ids.includes(u.id)), (u) => u.trucks.medium)], [2, true, 6]); is(E.returns(g, 1).some((s) => E.rowKey(s) === key), false); if (!hq) throw new Error("no headquarters");
      const c = go(start("62", "cw"), E.setAll(start("62", "cw"))); is(E.absent(c).filter((x) => x.from.due.startsWith("58/3")).length, 4);
    });
    test("Every return the schedule lists after a set-up names units that are away or still in play", () => { for (const id of ["61", "62"]) for (const e of E.REF.setup[id].away) { if (!E.REF.schedule.some((s) => E.rowKey(s) === e.due)) throw new Error(e.due); is(e.units.length > 0, true); } });
    test("61.38: the 18th Australian Brigade arrives in GT 27; the 22nd Armored in GT 51", () => {
      let g = start("61", "cw"); g = go(g, E.setAll(g)); const key = "18th-australian-brigade/18 Aus"; is([E.arrivalOf(g, key), E.arrivalOf(start("60", "cw"), key)], [[27, 1], [14, 3]]); g.gt = 27; g.ops = 1; is(JSON.stringify(E.upcoming(g)).includes(key), true); g.ops = 2; is(E.missed(g).filter((k) => k.startsWith("18th-aus")).length, 8);
      is(Object.entries(E.REF.units).filter(([k, u]) => k.startsWith("22nd-armored-brigade/") && String(u.arr) === "51,2").length, 4);
    });
    test("A game not at the start of a scenario has nothing to set up", () => { const g = start("60", "cw"); g.ops = 2; is([E.settingUp(g), E.setupDue(g).length], [false, 0]); is(E.setupOf(game()), null); });
  }

  /* ---------- rulings and corrections taken from other players' work ---------- */
  test("The first answer of every house rule is the default, and each says what it rests on", () => { const g = game(); is(E.RULINGS.filter((r) => g.rulings[r.key] !== r.options[0][0]).map((r) => r.key), []); is(E.RULINGS.filter((r) => !["players", "text", "sense"].includes(E.basisOf(r.key))).length, 0); is([g.rulings.evapTanks, g.rulings.capAfrica, g.rulings.wellDraw], ["yes", "none", "once"]); });
  test("52.51: a tank unit left without water may neither move nor attack", () => {
    let g = game(crusaders()); g.stocks.C1010.water = 0; const at = (n) => E.recordFight(n, { ...E.newFight("assault", "att"), hexes: { C1010: true }, use: { "t.0": 10 } }); has(at(g), "Without it they may not attack");
    g = E.enact(g, E.waterStage(g, { vehicles: true })); is(g.units.t.flags.noWater, true); has(at(g), "has no water and may not attack"); has(E.planMove(g, plan(["t"], [{ n: 1 }])), "Vehicles without water may not move");
  });
  test("8.53: convoy trucks may React only beside a combat unit", () => {
    const g = game(unit("c", INF10, {})), k = Object.assign(E.makeConvoy("k", "Convoy", { medium: 5 }, "C1010", "cw")); g.units.k = k;
    is(illegal(E.planMove(g, plan(["k"], [{ n: 1 }], { half: "enemy" }))), []); delete g.units.c; has(E.planMove(g, plan(["k"], [{ n: 1 }], { half: "enemy" })), "only when stacked with a combat unit");
  });
  test("49.14: a tank with CPA 24 holds fuel for its whole CPA", () => { const u = unit("p", TANKS, { groups: [{ w: "de|PzI", toe: 1 }] }), w = E.REF.weapons["de|PzI"] ? "de|PzI" : Object.keys(E.REF.weapons).find((k) => E.REF.weapons[k].cpa === 24); u.groups[0].w = w; const x = E.REF.weapons[w]; is(E.tankCapacity(u, game().rulings), Math.ceil(x.cpa / 5) * x.fuel); });
  test("52.13: a well gives water once a stage", () => { let g = stocked({}, foot("i", 6)); g.places.C1010 = { kind: "village" }; g = E.enact(g, E.wellAction(g, { id: "i", hex: "C1010", what: "draw", die: 2, second: 4 })); has(E.wellAction(g, { id: "i", hex: "C1010", what: "draw", die: 2, second: 4 }), "already drawn"); g = E.endStage(g); is(E.wellAction(g, { id: "i", hex: "C1010", what: "draw", die: 2, second: 4 }).issues.some((i) => /already drawn/.test(i.text)), false); });
  test("54.14: a unit that retreats may blow the dump at one third of its CPA, in the enemy's half", () => {
    let g = stocked({ fuel: 600 }, foot("i", 6)); has(E.blowDump(g, { id: "i", hex: "C1010", retreat: true, extra: 1, die: 3 }), "only one third"); g = E.enact(g, E.blowDump(g, { id: "i", hex: "C1010", die: 1 })); const own = g.units.i.stage.own; const a = E.blowDump(g, { id: "i", hex: "C1010", retreat: true, die: 1 }); is(illegal(a).some((t) => /already made/.test(t)), false); g = E.enact(g, a); is([g.units.i.stage.own, g.units.i.stage.enemy > 0], [own, true]); has(E.blowDump(g, { id: "i", hex: "C1010", retreat: true, die: 1 }), "already made");
  });
  test("24.17: at most half as many dummy dumps as real ones", () => { const g = stocked({}, foot("i", 6)), at = () => E.buildDump(g, { id: "i", hex: "C1010", dummy: true }); g.places.C1010 = { dump: "none" }; has(at(), "at most half as many"); g.places.C1020 = { dump: "real" }; g.places.C1021 = { dump: "real" }; is(illegal(at()).some((t) => /at most half/.test(t)), false); });
  test("37.4: a printed air distance stands, though a way by other places would be shorter", () => { is(E.airDist("Tripoli", "B4827") === null, false); const b = E.REF.places.find((p) => p.name === "Benghazi").hexes[0]; is(E.airDist("Tripoli", b).n, E.REF.air.chart.Tripoli.Benghazi); });

  /* ---------- the printed map ---------- */
  {
    const m = E.map, chart = [["A2703","A1816",18],["A2703","A4827",35],["A1816","A4827",30],["A2703","A2629",27],["A1816","A2629",17],["A4827","A2629",22],["A2703","A4130",34],["A1816","A4130",25],["A4827","A4130",7],["A2629","A4130",15],["A2703","B5504",48],["A1816","B5504",39],["A4827","B5504",13],["A2629","B5504",29],["A4130","B5504",14],["A2703","B3715",50],["A1816","B3715",41],["A4827","B3715",26],["A2629","B3715",24],["A4130","B3715",20],["B5504","B3715",20],["A2703","B4921",62],["A1816","B4921",53],["A4827","B4921",27],["A2629","B4921",36],["A4130","B4921",28],["B5504","B4921",20],["B3715","B4921",12],["A2703","B5925",71],["A1816","B5925",61],["A4827","B5925",36],["A2629","B5925",45],["A4130","B5925",37],["B5504","B5925",23],["B3715","B5925",22],["B4921","B5925",10],["A2703","C2803",67],["A1816","C2803",57],["A4827","C2803",52],["A2629","C2803",41],["A4130","C2803",46],["B5504","C2803",46],["B3715","C2803",26],["B4921","C2803",26],["B5925","C2803",31],["A2703","C4807",81],["A1816","C4807",71],["A4827","C4807",46],["A2629","C4807",55],["A4130","C4807",47],["B5504","C4807",40],["B3715","C4807",31],["B4921","C4807",20],["B5925","C4807",21],["C2803","C4807",20],["A2703","C1014",86],["A1816","C1014",68],["A4827","C1014",72],["A2629","C1014",59],["A4130","C1014",66],["B5504","C1014",66],["B3715","C1014",46],["B4921","C1014",46],["B5925","C1014",49],["C2803","C1014",20],["C4807","C1014",38],["A2703","C3019",84],["A1816","C3019",75],["A4827","C3019",67],["A2629","C3019",58],["A4130","C3019",61],["B5504","C3019",61],["B3715","C3019",41],["B4921","C3019",41],["B5925","C3019",42],["C2803","C3019",17],["C4807","C3019",21],["C1014","C3019",20],["A2703","C4321",92],["A1816","C4321",83],["A4827","C4321",62],["A2629","C4321",67],["A4130","C4321",59],["B5504","C4321",56],["B3715","C4321",42],["B4921","C4321",36],["B5925","C4321",37],["C2803","C4321",25],["C4807","C4321",16],["C1014","C4321",33],["C3019","C4321",13],["A2703","D2903",100],["A1816","D2903",91],["A4827","D2903",84],["A2629","D2903",74],["A4130","D2903",77],["B5504","D2903",80],["B3715","D2903",58],["B4921","D2903",58],["B5925","D2903",59],["C2803","D2903",33],["C4807","D2903",38],["C1014","D2903",31],["C3019","D2903",17],["C4321","D2903",22],["A2703","D3714",115],["A1816","D3714",106],["A4827","D3714",91],["A2629","D3714",89],["A4130","D3714",85],["B5504","D3714",85],["B3715","D3714",65],["B4921","D3714",65],["B5925","D3714",66],["C2803","D3714",48],["C4807","D3714",45],["C1014","D3714",46],["C3019","D3714",31],["C4321","D3714",29],["D2903","D3714",15],["A2703","D3516",116],["A1816","D3516",107],["A4827","D3516",94],["A2629","D3516",90],["A4130","D3516",88],["B5504","D3516",88],["B3715","D3516",68],["B4921","D3516",68],["B5925","D3516",69],["C2803","D3516",49],["C4807","D3516",48],["C1014","D3516",47],["C3019","D3516",32],["C4321","D3516",32],["D2903","D3516",16],["D3714","D3516",3],["A2703","E3613",147],["A1816","E3613",138],["A4827","E3613",124],["A2629","E3613",121],["A4130","E3613",118],["B5504","E3613",118],["B3715","E3613",98],["B4921","E3613",98],["B5925","E3613",99],["C2803","E3613",79],["C4807","E3613",78],["C1014","E3613",78],["C3019","E3613",63],["C4321","E3613",62],["D2903","E3613",47],["D3714","E3613",33],["D3516","E3613",31],["A2703","E2418",149],["A1816","E2418",137],["A4827","E2418",135],["A2629","E2418",122],["A4130","E2418",130],["B5504","E2418",129],["B3715","E2418",109],["B4921","E2418",109],["B5925","E2418",110],["C2803","E2418",83],["C4807","E2418",89],["C1014","E2418",76],["C3019","E2418",68],["C4321","E2418",73],["D2903","E2418",51],["D3714","E2418",44],["D3516","E2418",41],["E3613","E2418",12],["A2703","E1829",163],["A1816","E1829",145],["A4827","E1829",149],["A2629","E1829",136],["A4130","E1829",143],["B5504","E1829",143],["B3715","E1829",123],["B4921","E1829",123],["B5925","E1829",124],["C2803","E1829",98],["C4807","E1829",103],["C1014","E1829",85],["C3019","E1829",82],["C4321","E1829",87],["D2903","E1829",65],["D3714","E1829",58],["D3516","E1829",55],["E3613","E1829",25],["E2418","E1829",14]], tank = (hex, over) => { const g = game(crusaders({ hex, ...over })); return g; };
    test("37.42: the Land Distance Chart agrees with the map (11 of its 190 figures are one or two off)", () => { const off = chart.filter(([a, b, n]) => m.apart(a, b) !== n); is([chart.length, off.length, Math.max(...off.map(([a, b, n]) => Math.abs(n - m.apart(a, b))))], [190, 11, 2]); });
    test("The map: terrain, sea, coast and settlements", () => { is(["C4807", "A4928", "B5514", "E3512", "C5133", "F1010", "E4501"].map(m.groundAt), ["major_city", "sea", "mountain", "clear", "sea", null, null]); is([m.coastal("B5925"), m.coastal("C1010"), m.kindOn("C0127"), m.kindOn("C4108"), m.kindOn("C1010"), m.country("C4020"), m.country("C4021")], [true, false, "oasis", "bir", "", "Libya", "Egypt"]); });
    test("The map: every hexside joins two neighbours on land", () => { const wrong = Object.entries(m.M.sides).flatMap(([k, l]) => l.filter((x) => !m.touch(x.slice(0, 5), x.slice(5)) || !m.land(x.slice(0, 5)) || !m.land(x.slice(5))).map((x) => k + x)); is(wrong, []); });
    test("The map: up one way is down the other", () => { const [a, b] = [m.M.sides.escarpment[0].slice(0, 5), m.M.sides.escarpment[0].slice(5)]; is([m.crossing(a, b).sides, m.crossing(b, a).sides], [["down_escarpment"], ["up_escarpment"]]); });
    test("The map: column 34 of a map is column 1 of the next", () => is([m.onSheet("A4834"), m.onSheet("c1010"), m.onSheet("E1734")], ["B4801", "C1010", "E1734"]));
    test("The map: the coast road runs from El Agheila to Sollum", () => {
      const g = tank("A1816"), r = m.route(g, { ids: ["t"], stops: ["Benghazi", "Derna", "Tobruk", "Sollum"] }); is([r.ok, r.to, r.steps.filter((s) => s.path !== "road").length], [true, "C4021", 0]);
      const n = game(crusaders({ hex: "C4021" })), w = m.route(n, { ids: ["t"], stops: ["Bardia"] }), p = E.planMove(n, { ...E.newPlan(["t"]), startTerrain: m.groundAt(w.from), steps: w.steps, water: false }); is(p.total, w.cp); is(p.bp, w.bp); is(p.issues.filter((i) => /map shows|hexes from/.test(i.text)), []);
    });
    test("The map: a route never climbs an escarpment or enters the sea, whatever it is asked to save", () => { for (const want of ["cp", "bp", "hexes"]) { const g = tank("C3930"), r = m.route(g, { ids: ["t"], stops: ["C4414"], want }); is(r.ok, true); is(r.steps.some((s) => s.sides.includes("up_escarpment")), false); is(r.hexes.every((h) => m.land(h)), true); } });
    test("The map: places by name, and what is not one", () => { is([m.findPlace("tobruk"), m.findPlace("Mechili"), m.findPlace("c1010"), m.findPlace("nowhere")], ["C4807", "B4921", "C1010", ""]); has(m.route(tank("C1010"), { ids: ["t"], stops: ["C5133"] }), "is sea"); });
    test("8.1: a move that jumps, or goes into the sea, is not allowed", () => { has(E.planMove(tank("C1010"), plan(["t"], [{ hex: "C1012" }])), "is 2 hexes from"); has(E.planMove(tank("C4807"), plan(["t"], [{ hex: "C4908" }])), "sea hex"); });
    test("8.37: a step that differs from the map is pointed out", () => { const a = m.M.sides.ridge[0].slice(0, 5), b = m.M.sides.ridge[0].slice(5), r = E.planMove(tank(a), plan(["t"], [{ hex: b, terrain: "swamp" }])); has(r, "the map shows for " + b); });
    test("The map: villages, birs and oases are known without marking them", () => { const g = game(); is([E.placeAt(g, "C4108").kind, E.placeAt(g, "C0127").kind, E.placeAt(g, "C1010").kind], ["bir", "oasis", ""]); g.places.C4108 = { kind: "village" }; is(E.placeAt(g, "C4108").kind, "village"); });
    test("8.71: the printed railroad from Alexandria to Mersa Matruh is one unbroken line", () => { const l = m.printedLine(); is([l[0], l[l.length - 1], l.every((h, i) => !i || m.touch(l[i - 1], h))], ["E3613", "D3714", true]); });
  }

  {
    const m = E.map, fresh = (side) => ({ ...game(), side, rail: undefined });
    test("60.7 to 63.7: works at the start of each scenario group, in hexes", () => {
      const n = E.enact(fresh("cw"), E.setOpening(fresh("cw"), "62")); is([E.fortAt(n, "C4707").level, E.fortAt(n, "C4320").level, E.placeAt(n, "C3130").pipe, E.worksAt(n, "D3612").road], [2, 1, "pipe", "built"]); is(E.setOpening(n, "62").blocked, true); is([E.railNet(n).wet.has("C3430"), E.railNet(n).foe.size], [true, 0]);
      const x = E.enact(fresh("ax"), E.setOpening(fresh("ax"), "63")), net = E.railNet(x); is(m.startFacts("63", "ax").cut.length, 3); is([net.foe.has("E3613"), net.foe.has("C4707"), net.wet.has("C4807") || net.wet.has(m.near("C4807").find((h) => net.near.has(h)))], [true, false, true]);
      const siwa = m.startFacts("62", "cw").road; is([siwa.includes("D2001"), siwa.includes("C0127")], [true, false]);
    });
  }

  {
    const G = (sc, side = "cw", hold = {}) => ({ ...game(), side, scenario: sc, score: { hold, rp: {}, vol: null } }), all = (who, ...l) => Object.fromEntries(l.map((k) => [k, who]));
    test("60.81, 61.8: scenarios won by holding places", () => {
      is([E.shortScore(G("graziani")).text, E.shortScore(G("graziani", "ax", all("ax", "Cairo"))).text, E.shortScore(G("graziani", "ax", all("cw", "Sollum", "Halfaya Pass", "Siwa"))).text], ["No victory yet", "Axis Strategic Victory", "Commonwealth Tactical Victory"]);
      is([E.shortScore(G("race-for-tobruk")).text, E.shortScore(G("race-for-tobruk", "ax", all("ax", "Tobruk"))).text, E.shortScore(G("race-for-tobruk", "ax", all("ax", "Tobruk", "Bardia"))).level, E.shortScore(G("race-for-tobruk", "ax", all("ax", "Tobruk", "Bardia", "Benghazi", "A place in Egypt", "A second place in Egypt"))).level, E.shortScore(G("race-for-tobruk", "cw", all("cw", "Tobruk", "Bardia", "Benghazi"))).level], ["Commonwealth Victory", "Axis Victory", "Decisive", "Strategic", "Smashing"]);
    });
    test("60.82, 62.8, 63.92: scenarios won on points", () => {
      is([E.shortScore(G("crusader", "cw", { Tobruk: "ax", Bardia: "cw" })).text, E.shortScore(G("crusader", "cw", all("cw", "Tobruk", "Bardia", "Sollum"))).level, E.shortScore(G("crusader")).text], ["Axis Tactical Victory", "Decisive", "Draw"]); is([E.shortScore(G("italian-campaign", "cw", { "Mersa Matruh": "ax", Tobruk: "cw" })).ax, E.shortScore(G("italian-campaign", "cw", { "Mersa Matruh": "cw" })).text], [100, "Draw"]);
      is([E.shortScore(G("long-retreat")).text, E.shortScore(G("long-retreat", "ax", all("ax", "Tobruk", "Bardia"))).text, E.shortScore(G("long-retreat", "ax", all("ax", "Tobruk", "Bardia", "Derna"))).level], ["Commonwealth Victory", "Axis Substantive Victory", "Strategic"]); is([E.shortScore(G("campaign")), E.shortScore(G("desert-fox-campaign"))], [null, null]);
    });
    test("63.91: Last Chance counts TOE points on the far maps", () => { const g = G("last-chance", "ax"); g.units.i = { ...unit("i", INF10), hex: "E2505" }; const a = E.shortScore(g); is([a.toe.ax, a.text], [E.ownToe(g.units.i), "Enter the enemy's total"]); const n = E.enact(g, E.setScore(g, { toe: { cw: 1 } })); is(E.shortScore(n).text, "Axis Tactical Victory"); });
    test("31.0: units Rommel leaves lose the 5 CPA, and pay for CP beyond their own", () => { const g = { ...game(crusaders({ hex: "C1010" })), side: "ax", gt: 40, rommel: { hex: "C1010", at: "", cp: 0 } }, own = E.workCpa(g, "t"); Object.assign(g.units.t.stage, { rommel: true, own: own + 4 }); const n = E.enact(g, E.moveRommel(g, { hex: "C1012", cp: 4 })); is([n.units.t.coh, n.units.t.stage.rommel], [-4, undefined]); });
    test("28.3: captured guns and trucks become our Replacement Points at once", () => {
      const g = game(), type = Object.keys(E.REF.weapons).find((k) => k.startsWith("it|") && E.REF.weapons[k].cat === "anti_tank"), one = E.enact(g, E.takeGear(g, { hex: "C4021", type, n: 3 })), v = Object.values(one.units).find((x) => /^Captured/.test(x.name)), two = E.enact(g, E.takeGear(g, { hex: "C4021", type: "truck:medium", n: 2 }));
      is([v.rp, v.groups, v.hex, !!v.train, Object.values(two.units).some((x) => x.trucks.medium === 2)], [true, [{ w: type, toe: 3 }], "C4021", false, true]); is(E.takeGear(g, { hex: "C4021", type: "cw|Matilda Mk.II", n: 1 }).blocked, true);
    });
    test("52.25: a pipeline gives water only while it joins a city or railroad", () => {
      const g = game(), city = (h) => E.REF.places.some((p) => p.city && p.hexes.includes(h)), a = E.map.near("C4807").find((h) => E.map.land(h) && !city(h)), b = E.map.near(a).find((h) => E.map.land(h) && !city(h) && !E.map.near(h).some(city)); g.places = { [a]: { pipe: "pipe" }, [b]: { pipe: "pipe" } };
      is([E.piped(g, a), E.piped(g, b)], [true, true]); delete g.places[a].pipe; is([E.piped(g, a), E.piped(g, b)], [false, false]);
    });
    test("50.17: a combat unit's men carry ammunition to fire once", () => { const g = game({ ...unit("i", INF10), hex: "C4021", trucks: { light: 0, medium: 0, heavy: 0 } }), u = g.units.i; u.cargo = { ...u.cargo, ammo: E.oneFire(u) }; is([E.oneFire(u) > 0, E.loadOf(u)], [true, 0]); u.cargo.ammo += 1; is(E.loadOf(u) > 1, true); });
    test("61.38: the 18th Australian Brigade's trucks come with it in Race for Tobruk", () => { const g = E.newGame({ id: "r", name: "r", side: "cw", gt: 27, ops: 1 }); g.scenario = "race-for-tobruk"; is(E.truckRows(g).some((s) => /18 Aus/.test(s.text) && /12 light, 30 medium, 10 heavy/.test(s.trucks)), true); });
  }

  {
    const REC = find((u) => u.side === "cw" && u.code && (E.REF.codes[u.code] || {}).armored && u.cls === "recce" && !u.hq && u.groups.length && u.moraleUntrained == null) || find((u) => u.side === "cw" && (E.REF.codes[u.code] || {}).armored && E.REF.codes[u.code].cls === "recce" && u.groups.length && u.moraleUntrained == null), OUT = "C1014", start = () => { const g = game({ ...unit("r", REC), hex: OUT }); return E.enact(g, E.formTeam(g, { name: "LRDG 1", id: "r" })); };
    const no = (a, t) => is(a.issues.some((i) => ["illegal", "stop"].includes(i.level) && i.text.includes(t)), true), one = (g) => E.raidTeams(g).find((r) => r.name === "LRDG 1");
    test("27.1: an LRDG takes one TOE point, needs supplies weekly and may not pass 50 CP", () => {
      let g = start(); is([one(g).hex, E.toeOf(g.units.r)], [OUT, E.toeOf(unit("r", REC)) - 1]); no(E.formTeam(g, { name: "LRDG 1", id: "r" }), "already in play");
      no(E.moveTeam(g, { name: "LRDG 1", hex: "C1020", cp: 51 }), "50 CP"); const m = E.enact(g, E.moveTeam(g, { name: "LRDG 1", hex: "C1020", cp: 20 })); is([one(m).hex, one(m).spent], ["C1020", 20]); is(E.moveTeam(g, { name: "LRDG 1", hex: "C1016", cp: "" }).cost > 0, true);
      g.stocks[OUT] = { ammo: 3, fuel: 5, stores: 0, water: 5 }; const f = E.enact(g, E.feedTeam(g, { name: "LRDG 1" })); is([f.stocks[OUT].ammo, f.stocks[OUT].fuel, one(f).fed, one(f).water], [2, 3, g.gt, g.gt]); no(E.moveTeam({ ...f, gt: f.gt + 2 }, { name: "LRDG 1", hex: "C1016", cp: 5 }), "no fuel last");
    });
    test("27.35: a raider without water by the end of the Game-Turn is lost", () => { const g = { ...start(), ops: 3 }; is(one(E.endStage(g)).hex, ""); g.stocks[OUT] = { ammo: 3, fuel: 5, stores: 0, water: 5 }; is(one(E.endStage(E.enact(g, E.feedTeam(g, { name: "LRDG 1" })))).hex, OUT); is(one(E.endStage({ ...start(), ops: 2 })).hex, OUT); });
    test("27.4: a 6 spots the raider, and it returns after thirteen stages", () => { const g = start(), n = E.enact(g, E.moveTeam(g, { name: "LRDG 1", hex: "C1016", cp: 5, zoc: true, die: 6 })); is([one(n).hex, one(n).back], ["", E.ordOf(g) + 13]); no(E.formTeam(n, { name: "LRDG 1", id: "r" }), "may be formed again"); is(one(E.enact(g, E.moveTeam(g, { name: "LRDG 1", hex: "C1016", cp: 5, zoc: true, die: 5 }))).hex, "C1016"); });
    test("27.5: what a raid does, and its chances", () => {
      is([E.raidResult("pipe", 4).hit, E.raidResult("pipe", 5).hit, E.raidResult("planes", 6).dead, E.raidResult("dump", 6).dead, E.raidResult("dump", 6, { guarded: true }).dead, E.raidResult("convoy", 2, { rp: "some" }), E.raidResult("convoy", 5, { rp: "some" }).dead, E.raidResult("convoy", 1, { rp: "all" })], [true, false, true, false, true, { hit: false, dead: false }, true, { hit: false, dead: true }]);
      near(E.raidChance("dump", { guarded: true, guards: 6 }).hit, 21 / 36 / 3); is(E.raidChance("dump", { guarded: true, guards: 12 }).dead, 1); const g = start(), a = E.raidOn(g, { name: "LRDG 1", what: "dump", hex: "C1016", cp: 6, die: 1 }), n = E.enact(g, a); is([one(n).spent, one(n).hex], [11, "C1016"]); no(E.raidOn(n, { name: "LRDG 1", what: "dump", hex: "C1016", cp: 0, die: 1 }), "only once a stage"); no(E.raidOn(g, { name: "LRDG 1", what: "dump", hex: "C4807", cp: 6, die: 1 }), "Major City");
    });
    test("27.5: enemy raids take from our books", () => {
      const g = game(); g.stocks.C1010 = { ammo: 11, fuel: 100, stores: 0, water: 0 }; const n = E.enact(g, E.raidedBy(g, { what: "dump", hex: "C1010", die: 2 })); is([n.stocks.C1010.ammo, n.stocks.C1010.fuel], [9, 90]); is(E.enact(g, E.raidedBy(g, { what: "dump", hex: "C1010", die: 3 })).stocks.C1010.fuel, 100);
      const t = game(E.makeConvoy("c", "Convoy", { light: 0, medium: 2, heavy: 0 }, "C1010", "cw")); t.units.c.cargo = { ...E.noStock(), fuel: 200 }; const c = E.enact(t, E.raidedBy(t, { what: "convoy", hex: "C1010", die: 1, truck: "medium", cargo: "fuel" })); is([c.units.c.trucks.medium, c.units.c.cargo.fuel], [1, 200 - Math.min(200, E.REF.trucks.medium.cap.fuel)]);
      const w = game(unit("i", INF10)); w.stocks.C1010 = { ammo: 10, fuel: 10, stores: 0, water: 0 }; no(E.raidedBy(w, { what: "dump", hex: "C1010", die: 1 }), "Your guards have"); is(E.enact(w, E.raidedBy(w, { what: "dump", hex: "C1010", dice: 2, die: 1 })).stocks.C1010.fuel, 10);
    });
    test("27.52: a raid on a railroad cuts the water, not the track", () => { const g = game(); g.rail = { line: [E.map.printedLine()], foe: [] }; const h = g.rail.line[0][8]; is(E.piped(g, h), true); const n = E.enact(g, E.raidedBy(g, { what: "pipe", hex: h, die: 1 })); is([E.piped(n, h), E.piped(n, g.rail.line[0][3]), E.piped(n, g.rail.line[0][12]), E.railNet(n).cut.size], [false, true, false, 0]); });
    test("24.1: no work in a sea hex", () => { const g = game({ ...unit("i", INF10), hex: "D3622" }); no(E.startWork(g, { kind: "fort", hex: "D3622", ids: ["i"], terrain: E.map.groundAt("D3622"), coast: true }), "sea hex"); });
    test("27.53 to 27.59: one raid on an airfield a Game-Turn, no escorted convoys, and a halted convoy pays CP", () => {
      let g = { ...start(), ops: 1 }; g = E.enact(g, E.setTeam(g, { name: "LRDG 2", hex: OUT })); const n = E.enact(g, E.raidOn(g, { name: "LRDG 1", what: "field", hex: "C1016", cp: 6, die: 3 })); no(E.raidOn(n, { name: "LRDG 2", what: "field", hex: "C1016", cp: 6, die: 3 }), "already raided this Game-Turn");
      no(E.raidOn(g, { name: "LRDG 1", what: "convoy", hex: "C1016", cp: 6, die: 3, troops: true }), "without an escort"); is(E.raidOn(g, { name: "LRDG 1", what: "dump", hex: "C1016", cp: 30, die: 3, halt: true }).go, 30);
      const c = game(E.makeConvoy("c", "Convoy", { light: 0, medium: 2, heavy: 0 }, "C1010", "cw")), x = E.enact(c, E.raidedBy(c, { what: "convoy", hex: "C1010", die: 6, halt: true })); is(x.units.c.stage.own, 5); const w = game(E.makeConvoy("c", "Convoy", { light: 0, medium: 2, heavy: 0 }, "C1010", "cw"), unit("i", INF10)); no(E.raidedBy(w, { what: "convoy", hex: "C1010", die: 1 }), "not allowed");
    });
    test("27.83, 27.88: the SAS sails from any coastal hex, and an escort that raids elsewhere leaves it behind", () => {
      const S = Object.keys(E.REF.units).find((k) => k.endsWith("/SAS")), g = { ...game({ ...unit("s", S), hex: "B5925" }), gt: 50 }, a = E.landParty(g, { id: "s", hex: "C4807" }); is([a.legal, a.hexes > 0], [true, true], JSON.stringify(a.issues));
      let r = start(); r.units.s = { ...unit("s", S), hex: OUT }; r = E.enact(r, E.escortSas(r, { id: "s", name: "LRDG 1" })); is(r.units.s.cpaSet, 30); r = E.enact(r, E.raidOn(r, { name: "LRDG 1", what: "dump", hex: "C1016", cp: 6, die: 1 })); is([one(r).with, r.units.s.cpaSet, r.units.s.hex], [undefined, null, OUT]);
    });
    test("27.88: the SAS leaving by itself ends its escort", () => {
      const S = Object.keys(E.REF.units).find((k) => k.endsWith("/SAS")); let g = { ...start(), gt: 50 }; g = E.enact(g, E.setTeam(g, { name: "LRDG 1", hex: "B5925" })); g.units.s = { ...unit("s", S), hex: "B5925" }; g = E.enact(g, E.escortSas(g, { id: "s", name: "LRDG 1" })); g = E.enact(g, E.landParty(g, { id: "s", hex: "C4807" })); is([one(g).with, g.units.s.cpaSet], [undefined, null]);
      let h = { ...g, units: { s: { ...g.units.s, hex: "C4807", cpaSet: 30 } } }; h.raids = E.clone(g.raids); h.raids.list.find((x) => x.name === "LRDG 1").with = "s"; h.ops = 3; h = E.enact(h, E.moveTeam(h, { name: "LRDG 1", hex: "B5924", cp: 5 })); is([h.units.s.hex, h.units.s.cpaSet, one(h).with], ["C4807", null, undefined]);
    });
    test("42.44: the recorded railroad is a landmark for airdrops and a way for trains", () => {
      let g = E.newGame({ id: "r", name: "r", side: "cw", gt: 57, ops: 3 }); g = E.enact(g, E.setOpening(g, "62")); const near = E.railNet(g).near, [a, b] = [...near].flatMap(([h, s]) => [...s].map((k) => [h, k])).find(([h, k]) => h[0] === "D" && !E.map.pathsOf(game(), h, k).includes("rail")) || []; if (!a) throw new Error("no extension"); is(E.map.pathsOf(g, a, b).includes("rail"), true);
    });
    test("The map: column 34 is the next sheet, and a finished road joins the printed one", () => {
      is([E.map.groundAt("A4834"), E.map.touch("A4833", "A4834"), E.map.groundAt("C6001")], [E.map.groundAt("B4801"), true, null]); const g = game(); g.works = { hexes: { C4029: { road: "built" } }, jobs: [] }; is([E.map.pathsOf(g, "C4029", "C4130")[0], E.map.pathsOf(game(), "C4029", "C4130")[0]], ["road", "track"]);
    });
    test("27.6: the raid on Rommel", () => { const g = { ...game(), side: "ax", gt: 40, scenario: "campaign", rommel: { hex: "C1010", at: "", cp: 0 } }, a = E.enact(g, E.raidRommel(g, { dice: 2 })), b = E.enact(g, E.raidRommel(g, { dice: 12 })); is([E.rommelState(a).hurt, E.rommelState({ ...a, gt: 41 }).hurt, E.rommelState({ ...a, gt: 43 }).hurt, b.rommel, E.rommelState(b).gone], [false, true, false, undefined, true]); no(E.moveRommel(b, { hex: "C1010", cp: 0 }), "out of the game"); });
    test("27.7, 27.8: commandos land with their own supplies; the SAS raids once in six stages", () => {
      const L = Object.keys(E.REF.units).find((k) => k.endsWith('/"A"')), S = Object.keys(E.REF.units).find((k) => k.endsWith("/SAS")), g = { ...game({ ...unit("l", L), hex: "E3613" }, { ...unit("s", S), hex: "E3613" }), gt: 50 }, a = E.landParty(g, { id: "l", hex: "B5925" }), n = E.enact(g, a); is([a.hexes > 50, n.units.l.hex, n.units.l.landed, n.units.l.stage.own >= 10], [true, "B5925", 3, true]); is(E.waterFor(n.units.l, false, n.rulings).length, 0); no(E.landParty(g, { id: "l", hex: "C1010" }), "coastal hex");
      const r = { ...g, units: { ...g.units, s: { ...g.units.s, hex: "C1010" } } }, x = E.enact(r, E.sasRaid(r, { id: "s", die: 6 })); is(x.units.s.stage.own, 3); no(E.sasRaid({ ...x, gt: 52 }, { id: "s", die: 6 }), "six stages");
    });
  }

  {
    const K = (end) => Object.keys(E.REF.units).find((k) => k.endsWith(end)), put = (id, ref, parent = null) => ({ ...E.makeUnit(ref, id), hex: "C1010", parent }), KEYS = Object.keys(E.REF.units), ORG = E.REF.org.units;
    const loose = (side, slot, no = "") => KEYS.filter((k) => E.REF.units[k].side === side && ORG[k].fills.includes(slot) && !E.REF.units[k].parent && !E.REF.units[k].hq && !(no && k.includes(no))), fit = (g, id, hq) => E.fitCheck(g, id, hq).map(([l, , c]) => `${l} ${c}`);
    test("19.3: assigned units always fit, and every unit has its slots", () => { is(KEYS.filter((k) => !ORG[k]), []); const bn = KEYS.find((k) => E.REF.units[k].parent && !E.REF.units[k].hq), g = game(put("a", bn), put("h", E.REF.units[bn].parent)); is(fit(g, "a", "h"), []); });
    const tankish = (k) => !E.REF.units[k].hq && (E.REF.codes[E.REF.units[k].code] || {}).cls === "tank";
    test("19.2: reassigning frees the old place, and dead units give theirs up", () => {
      const bde = KEYS.filter((k) => ORG[k].org === "armoured-brigade" && E.REF.units[k].side === "cw").find((k) => KEYS.filter((x) => E.REF.units[x].parent === k && tankish(x)).length >= 3), kids = KEYS.filter((x) => E.REF.units[x].parent === bde && tankish(x)), other = KEYS.find((k) => E.REF.units[k].side === "cw" && tankish(k) && E.REF.units[k].parent !== bde && !E.REF.units[k].hq && ORG[k].fills.some((f) => ORG[kids[0]].fills.includes(f)));
      const g = { ...game(put("h", bde), ...kids.map((k, i) => ({ ...put(`k${i}`, k), groups: [{ w: "cw|Crusader Mk.I", toe: 3 }] })), { ...put("o", other), groups: [{ w: "cw|Crusader Mk.I", toe: 3 }] }), gt: 62 }; is(fit(g, "o", "h"), ["illegal 19.5"]); is(E.attach(g, { id: "o", hq: "h", pay: false, force: true }).legal, true);
      const d = E.clone(g); d.units.k0.groups[0].toe = 0; is(fit(d, "o", "h"), ["note 19.45"]); d.units.o.parent = "h"; const n = E.enact(d, E.assignUnit(d, { id: "o" })); is([n.units.o.assigned, fit(n, "o", "h")], [bde, []]);
    });
    const men = (id, ref, parent, toe = 5) => ({ ...put(id, ref, parent), groups: [{ w: null, toe }] });
    test("19.45: a headquarters stands in only if its units fit the missing one's places", () => {
      const div = KEYS.find((k) => ORG[k].org === "infantry-division" && E.REF.units[k].side === "cw"), gds = K("/22 Gds"), inf = loose("cw", "infantry-battalion"), g = (n) => ({ ...game(put("d", div), put("g", gds), ...inf.slice(0, n).map((k, i) => men(`i${i}`, k, "g"))), gt: 60 });
      is([fit(g(3), "g", "d")[0], fit(g(6), "g", "d").includes("note 19.45")], ["note 19.45", false]);
    });
    test("19.23, 19.21, 19.24: dead extras, free places and historical shifts", () => {
      const bde = KEYS.find((k) => ORG[k].org === "infantry-brigade" && E.REF.units[k].side === "cw" && KEYS.filter((x) => E.REF.units[x].parent === k).length >= 3), kids = KEYS.filter((x) => E.REF.units[x].parent === bde).slice(0, 3), inf = loose("cw", "infantry-battalion"), g = { ...game(put("h", bde), ...kids.map((k, i) => men(`k${i}`, k, "h")), men("x", inf[0], "h"), men("y", inf[1])), gt: 30 };
      is(fit(g, "y", "h"), ["illegal 19.5"]); g.units.x.groups[0].toe = 0; is(fit(g, "y", "h"), ["note 19.5"]);
      const f = E.clone(g); delete f.units.k2; f.units.x.groups[0].toe = 5; f.units.y.parent = "h"; is([E.assignUnit(f, { id: "x" }).legal, E.assignUnit(f, { id: "y" }).legal], [true, true]);
      const r = KEYS.find((k) => /\|115th Schutzen Regt HQ/.test(k)), b = KEYS.find((k) => /\|15th Schutzen Bde HQ/.test(k)), p = KEYS.find((k) => /\|21st Panzer Div HQ/.test(k)), a = { ...game(put("b", b), put("p", p), put("r", r, "p")), side: "ax", gt: 60 };
      is([E.assignUnit(a, { id: "r" }).legal, E.assignUnit(a, { id: "r", force: true }).legal], [false, true]); is(E.enact(a, E.assignUnit(a, { id: "r", force: true })).units.r.assigned, p);
    });
    test("19.46, 19.72: battalions under a regiment count for the battle group", () => {
      const R = KEYS.find((k) => /\|5th Panzer Regt HQ/.test(k)), T = KEYS.filter((k) => E.REF.units[k].parent === R && tankish(k)), g = game(put("r", R), ...T.slice(0, 2).map((k, i) => put(`t${i}`, k))); g.side = "ax"; g.gt = 40; const n = E.enact(g, E.formGroup(g, { id: "r", nat: "de", name: E.groupNames(g, "de")[0] })), k = Object.values(n.units).find((u) => u.group).id;
      n.units.r.parent = k; n.units.t0.parent = "r"; is(fit(n, "t1", "r"), ["illegal 19.46"]);
    });
    test("19.45, 19.5: a stand-in fills a free slot, the next one counts as extra", () => {
      const bde = KEYS.find((k) => ORG[k].org === "infantry-brigade" && E.REF.units[k].side === "cw"), inf = loose("cw", "infantry-battalion"), g = { ...game(put("h", bde), put("a", inf[0], "h"), put("b", inf[1], "h"), put("c", inf[2]), put("d", inf[3]), put("e", inf[4])), gt: 30 };
      is(fit(g, "c", "h"), ["note 19.45"]); g.units.c.parent = "h"; is(fit(g, "d", "h"), ["note 19.5"]); g.units.d.parent = "h"; is(fit(g, "e", "h"), ["illegal 19.5"]);
    });
    test("19.5: no tanks as extras in an infantry division, two companies free", () => {
      const div = KEYS.find((k) => ORG[k].org === "infantry-division"), tk = KEYS.find((k) => ORG[k].fills.includes("tank-battalion") && E.REF.units[k].side === "cw" && E.REF.units[k].groups.length), g = { ...game(put("h", div), put("t", tk)), gt: 30 }; is(fit(g, "t", "h"), ["illegal 19.5"]);
      const it = KEYS.find((k) => ORG[k].org === "infantry-regiment" && E.REF.units[k].side === "ax" && E.REF.units[k].nat !== "German"), co = KEYS.filter((k) => ORG[k].fills.includes("anti-tank-company")).slice(0, 5), x = { ...game(put("h", it), ...co.map((k, n) => put(`c${n}`, k, n < 4 ? "h" : null))), gt: 30, side: "ax" }; is(fit(x, "c4", "h"), ["note 19.5"]);
    });
    test("19.7: battle groups form with their own limits", () => {
      const de = (slot) => KEYS.filter((k) => E.REF.units[k].nat === "German" && !E.REF.units[k].hq && ORG[k].fills.includes(slot)), tk = de("tank-battalion"), inf = de("infantry-battalion").filter((k) => !/machine|heavy|schwinf/i.test(k)); let g = { ...game(put("a", tk[0]), put("b", tk[1]), put("i", inf[0]), put("j", inf[1]), put("k", inf[2])), side: "ax", gt: 40 };
      g = E.enact(g, E.formGroup(g, { id: "a", nat: "de", name: "Marcks" })); const h = Object.values(g.units).find((u) => u.group).id; is([g.units[h].name, g.units[h].hex, E.groupNames(g, "de").includes("Marcks")], ["Kampfgruppe Marcks", "C1010", false]); for (const x of ["a", "i", "j"]) g = E.enact(g, E.attach(g, { id: x, hq: h })); is([g.units.a.parent, g.units[h].stage.own], [h, 6]); is([fit(g, "b", h), fit(g, "k", h)], [["illegal 19.72"], ["illegal 19.72"]]);
      for (const name of ["Piana", "Moech"]) g = E.enact(g, E.formGroup(g, { id: "k", nat: "it", name })); is(E.formGroup(g, { id: "k", nat: "it", name: "Fabrizi" }).issues.some((x) => x.level === "illegal"), true); is(E.formation(g, [h]).cpa > 0, true);
    });
    test("19.46: a unit taken on by a brigade counts for its division as well", () => {
      const div = KEYS.find((k) => ORG[k].org === "infantry-division" && KEYS.some((b) => E.REF.units[b].parent === k && ORG[b].org === "infantry-brigade")), bs = KEYS.filter((b) => E.REF.units[b].parent === div && ORG[b].org === "infantry-brigade").slice(0, 2), inf = loose("cw", "infantry-battalion");
      const own = bs.map((b) => KEYS.filter((k) => E.REF.units[k].parent === b)), g = { ...game(put("d", div), ...bs.map((b, n) => put(`b${n}`, b, "d")), ...own.flatMap((l, n) => l.map((k, m) => put(`o${n}${m}`, k, `b${n}`))), put("x", inf[0]), put("y", inf[1])), gt: 90 }; g.units.x.parent = "b0"; is(fit(g, "y", "b1").includes("illegal 19.46"), true);
    });
  }
  /* ---------- player aids: reach, our Zone of Control, notes, sheets, charts ---------- */
  {
    const armed = (g, h = "C1010") => { g.stocks[h] = { ammo: 100, fuel: 5000, stores: 0, water: 5000 }; return g; };
    test("How far they get: every hex costs what the planner charges, and the bands agree with it", () => {
      const slow = game({ ...unit("i", INF10) }, { ...crusaders(), stage: { ...crusaders().stage, own: 6 } }), poor = game(crusaders({ fuel: 0 })); poor.stocks.C1010.fuel = 60;
      for (const [g, ids] of [[slow, ["i"]], [slow, ["t"]], [slow, ["i", "t"]], [poor, ["t"]]]) {
        const r = E.map.reach(g, ids), list = [...r.hexes]; if (list.length < 10) throw new Error(`only ${list.length} hexes`);
        for (const [h, x] of list.filter((y, i) => i % Math.ceil(list.length / 12) === 0)) {
          const w = E.map.way(g, { ids, from: "C1010", to: h }), p = E.planMove(g, { ...E.newPlan(ids), startTerrain: E.map.groundAt("C1010"), steps: w.steps }); if (ids.length === 1) near(x.cp, w.cp, `${h} by the way`); near(x.cp, p.total, `${h} by the planner`);
          is(x.band, p.fuel.short > 0 ? "dry" : p.parts.some((q) => q.dp > 0) ? "over" : "in", `${h} band`);
        }
      }
      is(new Set([...E.map.reach(poor, ["t"]).hexes.values()].map((x) => x.band)).has("dry"), true);
    });
    test("How far they get: Reserve I, water, and stacks whose units have spent different CP", () => {
      const at = (o, c = {}) => ({ ...c, stage: { ...crusaders().stage, ...o } }), R = (g, ids) => E.map.reach(g, ids), legal = (g, ids, h) => E.planMove(g, { ...E.newPlan(ids), startTerrain: E.map.groundAt(E.topOf(g, g.units[ids[0]]).hex), steps: E.map.way(g, { ids, from: E.topOf(g, g.units[ids[0]]).hex, to: h }).steps });
      const mix = game(unit("i", INF10), crusaders(at({ own: 14 }))), m = R(mix, ["i", "t"]); is(m.hexes.has("C1011"), true); is(m.hexes.size > 15, true, "hexes for the stack");
      const edge = game(crusaders(at({ reserve: "I" }, { hex: "E2031" }))); edge.stocks.E2031 = { ammo: 0, fuel: 5000, stores: 0, water: 5000 }; const e = R(edge, ["t"]).hexes; is([e.has("E2030"), e.has("E2131")], [true, true]);
      const tired = game(crusaders(at({ reserve: "I", own: 37 }))); is(R(tired, ["t"]).hexes.size > 0, true); tired.rulings.reserveHex = "free"; is([...R(tired, ["t"]).hexes.values()].every((x) => x.cp === 0 && x.n === 1), true);
      const thirsty = game(unit("i", INF10)); thirsty.stocks.C1010.water = 0; const d = [...R(thirsty, ["i"]).hexes]; is(d.length > 5 && d.every(([, x]) => x.band === "in"), true); for (const [h] of d.filter((x, i) => i % 9 === 0)) is(illegal(legal(thirsty, ["i"], h)), [], h);
    });
    test("How far they get: no hex where the enemy was seen, none for units that may not move", () => {
      const g = game(crusaders()), all = E.map.reach(g, ["t"]).hexes, h = [...all].find(([, x]) => x.n === 1)[0]; is(E.map.reach({ ...g, recon: { ...E.recon(g), seen: [{ hex: h, name: "x", gt: 40, ops: 1 }] } }, ["t"]).hexes.has(h), false);
      const c = game(crusaders({ coh: -26 })); is(E.map.reach(c, ["t"]).hexes.size, 0); const b = game({ ...crusaders(), stage: { ...crusaders().stage, contact: "engaged" } }); is(E.map.reach(b, ["t"]).leave, 4); is(E.map.reach(g, ["nobody"]), null);
      const res = game({ ...crusaders(), stage: { ...crusaders().stage, reserve: "I" } }); is([...E.map.reach(res, ["t"]).hexes.values()].every((x) => x.n === 1), true);
    });
    test("10.11 to 10.21, 50.12: when our hex exerts a Zone of Control", () => {
      const two = () => [unit("a", INF10), unit("b", INF10)], z = (g, h = "C1010") => E.map.zone(g, h), g = armed(game(...two())); is([z(g).on, z(g).into.length > 0], [true, true], z(g).why); is(z(game(...two())).on, false); is(z(armed(game(unit("a", INF10)))).on, false);
      const weak = armed(game(...two())); weak.rulings.shells = "no"; for (const u of Object.values(weak.units)) u.groups[0].toe = 1; is([z(weak).on, /it takes 10/.test(z(weak).why)], [false, true]); const low = armed(game(...two())); for (const u of Object.values(low.units)) u.coh = -26; is(z(low).on, false); is(z(g, "C1012").on, false); const seam = armed(game(...two().map((u) => ({ ...u, hex: "C1034" }))), "C1034"); is([z(seam, "D1001").on, z(seam, "C1034").on], [true, true]);
      const cliff = E.map.M.sides.escarpment.map((x) => [x.slice(0, 5), x.slice(5)]).find(([a, b]) => E.map.land(a) && E.map.land(b)), on = armed(game(...two().map((u) => ({ ...u, hex: cliff[0] }))), cliff[0]); is(z(on, cliff[0]).into.includes(cliff[1]), false);
      const river = E.map.M.sides.major_river.map((x) => [x.slice(0, 5), x.slice(5)]).find(([a, b]) => E.map.land(a) && E.map.land(b)), by = armed(game(...two().map((u) => ({ ...u, hex: river[0] }))), river[0]); is(z(by, river[0]).into.includes(river[1]), false);
    });
    test("Notes come up when due, can be undone, and need sense", () => {
      let g = game(); is(E.addNote(g, { text: " " }).blocked, true); is(E.addNote(g, { text: "x", gt: 112 }).blocked, true); is(E.addNote(g, { text: "x", hex: "Z9" }).blocked, true); g = E.enact(g, E.addNote(g, { text: "Fetch the convoy", gt: "41", ops: "2", hex: "c4807" })); g = E.enact(g, E.addNote(g, { text: "Any time" }));
      is(E.notesOf(g).map((x) => [x.text, x.gt, x.ops, x.hex]), [["Fetch the convoy", 41, 2, "C4807"], ["Any time", undefined, undefined, undefined]]); const due = (x) => E.attention(x).filter((i) => /Your note/.test(i.text)).length; is([due(g), due({ ...g, gt: 41, ops: 1 }), due({ ...g, gt: 41, ops: 2 }), due({ ...g, gt: 42, ops: 1 })], [0, 0, 1, 1]);
      const n = E.enact(g, E.endNote(g, E.notesOf(g)[0].id)); is(E.notesOf(n).length, 1); is(E.notesOf(E.undo(n)).length, 2); is(E.notesOf(E.undo(E.undo(E.undo(n)))).length, 0);
    });
    const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    test("The printed sheet lists every unit and dump once, and only the maps chosen", () => {
      const g = game(unit("h", TANKS, { name: "<b>Odd</b>" }), unit("i", INF10, { hex: "D3714" })), S = window.CNASheetUI({ esc, place: () => "", game: () => g }), t = S.sheet(g, { units: true, stocks: true, steps: true, due: true, maps: "ABCDE" }), c = S.sheet(g, { maps: "C" });
      is([t.includes("<b>Odd</b>"), t.includes("&lt;b&gt;Odd"), t.includes("D3714"), c.includes("D3714"), c.includes("C1010")], [false, true, true, false, true]); is(/undefined|NaN|\[object/.test(t), false);
    });
    test("Charts: every page and every printed unit can be looked up", () => {
      const g = game(unit("i", INF10)), C = window.CNAChartsUI({ esc, opts: () => "", cite: (x) => `[${x}]`, game: () => g, render: () => {}, later: () => {} }); for (const v of ["units", "guns", "planes", "ground", "tables", "loads", "cohesion"]) { C.show(v); const t = C.tab(); if (/undefined|NaN|\[object/.test(t)) throw new Error(`${v}: ${t.match(/.{60}(undefined|NaN|\[object).{40}/)}`); }
      for (const k of Object.keys(E.REF.units)) { const x = C.facts(k); if (/undefined|NaN/.test(JSON.stringify([x.type, x.men, x.arms, x.when]))) throw new Error(k); }
    });
    /* ---------- the computer plays our turn ---------- */
    const PL = window.P, PI = PL.pilot, FOE = PL.enemy, counter = (side, f) => Object.keys(E.REF.units).find((k) => E.REF.units[k].side === side && f(E.REF.units[k]));
    const book2 = (() => { PL.start(3, "graziani"); const g = { cw: PL.cw, ax: PL.ax }; for (const s of ["cw", "ax"]) { g[s].log = []; g[s].rev = 1; } const rows = Object.values(g.ax.units).filter((u) => !u.parent && u.ref && E.validHex(E.normHex(u.hex)) && u.cls !== "convoy").map((u) => ({ hex: E.normHex(u.hex), ref: u.ref })); g.cw = E.enact(g.cw, FOE.enter(g.cw, rows, true)); return { g: g.cw, rows }; })();
    const byKey = (o) => JSON.stringify(o, (k, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v)), bare = (g) => { const n = { ...g }; delete n.guide; delete n.rev; return byKey(n); };
    /** An answer to any question: what is suggested, else the first choice, no number, and dice of 3. */
    const reply = (q) => {
      const raw = Object.fromEntries(q.fields.filter((x) => x.value != null).map((x) => [x.k, x.value])); for (let k = 0; k < 3; k++) for (const x of q.fields) if (PI.shown(x, raw) && raw[x.k] == null) { if (x.type === "choice") raw[x.k] = x.options[0][0]; else if (x.type === "num") raw[x.k] = x.k === "raw" && /^Close/.test(q.title) ? "20" : "0"; } Object.assign(raw, PI.roll(q, raw, () => 3)); return raw;
    };
    /** Play until the first question for which `at` holds, or to the end. Dice are always 3 or 33. */
    function pilot(g, at = () => false, o = {}, each = () => {}) {
      const asked = []; PI.open(g, o); for (let i = 0; i < 5000; i++) {
        const how = PI.tick(1000); if (how !== "busy") { const n = PI.book(); if (n !== g) each(n); g = n; } if (how === "gate") { asked.push("gate"); PI.open(g, { ...o, go: true }); } if (how === "done") break; if (how !== "ask") continue; const q = PI.run().q; asked.push(q.title); if (at(q)) break;
        const raw = reply(q); const c = PI.answer(raw); if (!c.ok) throw new Error(`${q.title}: ${JSON.stringify(c.wrong)}`);
      }
      const faults = Object.values(PL.found).filter((x) => x.kind === "throw").map((x) => `${x.what}: ${x.text}`), left = [...PI.run().left]; return { g, asked, faults, left };
    }
    /** Hexes with more Stacking Points than may stand there, or more than five companies. */
    const crammed = (g) => [...new Set(Object.values(g.units).filter((u) => !u.parent && E.validHex(E.normHex(u.hex))).map((u) => E.normHex(u.hex)))].filter((h) => { const l = Object.values(g.units).filter((u) => !u.parent && E.normHex(u.hex) === h), most = (E.REF.terrain[E.map.groundAt(h)] || {}).stack; return (most != null && E.stackIn(g, h, l) > most) || E.looseIn(g, h, l) > 5; });
    const shut = (f) => () => { try { f(); } finally { PI.close(); } };
    test("The computer stops for dice and rolls none itself", shut(() => {
      const r = pilot(book2.g, (q) => q.title === "Weather"); is(r.asked, ["Does the enemy raid Malta?", "Who goes first in this stage?", "Weather"]); is([PI.tick(), r.g.weather.set, PI.answer({}).ok, PI.answer({ roll: "17" }).ok], ["ask", false, false, false]); is(PI.answer({ roll: "33" }).ok, true);
      let threw = ""; try { PL.d66(); } catch (e) { threw = e.message; } is(/player should roll/.test(threw), true); PI.close(); is(PL.d66() > 10, true);
    }));
    test("The computer plays a whole stage, asks about the enemy first, and Undo gives everything back", shut(() => {
      const r = pilot(book2.g); is(r.faults, []); is(PI.steps(r.g).every((x) => x.done), true); is(r.asked.filter((x) => x === "gate").length, 2); is(r.asked.includes("Breakdown rolls"), true); is(r.g.log.length > book2.g.log.length + 4, true);
      let u = r.g; while (u.log.length > book2.g.log.length) u = E.undo(u); is(bare(u) === bare(book2.g), true, "Undo gives the same book"); is(r.g.log.some((e) => /undefined|NaN/.test(e.title + e.lines.join())), false); is(r.g.log.filter((e) => e.title.startsWith("Computer: ")).length, r.g.log.length - book2.g.log.length);
    }));
    /** The same book in Game-Turn 2, with the steps given already done. */
    const turn2 = (first = "", did = [], over = {}) => ({ ...book2.g, gt: 2, ops: 1, guide: { firsts: first ? { "2/1": first } : {} }, pilot: { ...PI.mem({}), at: "2/1", did }, ...over }), whole = ["initiative", "planning", "lanes", "stores"], both = ["first", "weather", "water", "regroup", "build", "train", "supply", "ports", "arrive", "bases", "fleet", "air"];
    const answerWith = (raw) => { is(PI.answer(raw).ok, true); let how = "busy"; for (let i = 0; i < 4000 && (how === "busy" || how === "save"); i++) { how = PI.tick(1000); if (how !== "busy") PI.book(); } return how; }, upTo = () => { let how = "busy"; for (let i = 0; i < 4000 && (how === "busy" || how === "save"); i++) { how = PI.tick(1000); if (how !== "busy") PI.book(); } return how; };
    test("48.0: the computer plays the steps in the printed order, and the enemy's part stands where the initiative puts it", () => {
      const rank = (id) => E.REF.sequence.findIndex((x) => x.id.startsWith(id)), ks = (f) => PI.steps(turn2(f)).map((x) => x.k); for (const first of ["us", "them", ""]) { const l = PI.steps(turn2(first)).filter((x) => x.at && x.k !== "his").map((x) => rank(x.at.split(/[ ,]/)[0])); is(l.includes(-1), false); is(l, [...l].sort((a, b) => a - b), first); }
      is([ks("them").indexOf("his") + 1 === ks("them").indexOf("reserve"), ks("us").indexOf("his") - 1 === ks("us").indexOf("patrol"), ks("").join() === ks("them").join()], [true, true, true]);
    });
    test("7.14: the computer asks for both initiative dice, a tie is rolled again, and the winner declares", shut(() => {
      PI.open(turn2()); is([upTo(), PI.run().q.title], ["ask", "Initiative"]); is([answerWith({ cw: 1, ax: 3 }), PI.run().q.title, /tie/.test(PI.run().q.text[0])], ["ask", "Initiative", true]); answerWith({ cw: 5, ax: 1 }); let g = PI.book(); is([PI.holder(g), g.guide.held], ["cw", "cw"]); PI.close();
      const at = (held) => { PI.open({ ...turn2("", whole), guide: { heldAt: 2, held, firsts: {} } }); upTo(); const q = PI.run().q.title, n = PI.book(); PI.close(); return [q, E.guideOf(n).first, n.log[n.log.length - 1].lines.some((l) => /Tell the enemy: we have the initiative and go first/.test(l))]; }; is(at("cw"), ["Weather", "us", true]); is(at("ax"), ["Who goes first in this stage?", "", false]);
      is([PI.holder(book2.g), PI.holder(turn2())], ["ax", ""], "60.6: the Axis has it in Game-Turn 1");
    }));
    test("The computer plays nothing of our part before the enemy has had his, when he goes first", shut(() => {
      const r = pilot(book2.g, () => false, {}, (g) => { if (!PI.steps(g).find((x) => x.k === "his").done) is(Object.values(g.units).filter((u) => u.stage.moved && u.cls !== "convoy").length, 0, "moved too early"); }); is(E.guideOf(r.g).first, "them"); is(r.faults, []);
      const g0 = turn2("them", [...whole, ...both]); PI.open(g0); is([upTo(), PI.run().base === g0], ["gate", true]); PI.close(); PI.open(turn2("us", [...whole, ...both])); let how = "busy"; for (let i = 0; i < 900 && !(how === "save" && PI.run().end); i++) { how = PI.tick(1000); if (how !== "busy") PI.book(); } is([how, PI.run().end], ["save", "Reserve designation"]);
    }));
    test("7.12: the initiative stays as it was settled, and a step taken back by Undo asks its question again", shut(() => {
      const g1 = { ...turn2("", whole), guide: { heldAt: 2, held: "ax", diceAt: 2, dice: { cw: 6, ax: 1 }, firsts: {} } }; is(PI.holder(g1), "ax"); is([1, 2, 3].map((ops) => PI.holder({ ...book2.g, scenario: book2.g.scenario, gt: 1, ops })), ["ax", "ax", "ax"]);
      PI.open(g1); upTo(); is(PI.run().q.title, "Who goes first in this stage?"); answerWith({ first: "us" }); const g2 = PI.book(); PI.close(); is([E.guideOf(g2).first, PI.steps(g2).find((x) => x.k === "first").done], ["us", true]);
      let u = g2; while (u.log.length > g1.log.length) u = E.undo(u); PI.open(u); upTo(); is(PI.run().q.title, "Who goes first in this stage?"); PI.close();
      PI.open(turn2()); upTo(); answerWith({ cw: 6, ax: 1 }); let d = PI.book(); PI.close(); while (d.log.length > book2.g.log.length) d = E.undo(d); PI.open(d); upTo(); is(PI.run().q.title, "Initiative"); PI.close();
    }));
    test("7.14: dice the player entered stay after Undo", shut(() => {
      const mine = { ...turn2(), guide: { firsts: {}, diceAt: 2, dice: { cw: 5, ax: 2 } } }; PI.open(mine); upTo(); let g = PI.book(); PI.close(); is(PI.holder(g), "cw"); while (g.log.length > mine.log.length) g = E.undo(g); PI.open(g); upTo(); is([PI.holder(PI.book()), PI.run().q.title === "Initiative"], ["cw", false]); PI.close();
    }));
    test("10.31: an enemy hex fought before a stop is not fought again in the same Combat Segment", shut(() => {
      const fights = {}; let g = turn2("us", [...whole, ...both, "reserve"]), hexes = [], seg = 0; PI.open(g);
      for (let i = 0; i < 9000; i++) {
        const how = PI.tick(1000); if (how === "ask") { PI.answer(reply(PI.run().q)); continue; } if (how === "busy") continue; g = PI.book(); const end = PI.run().end; if (how !== "save" || (end && !["Movement", "Combat"].includes(end))) break; if (end === "Combat") seg++;
        const l = ((g.pilot.now || {}).said || {}).fought || []; if (l.length > hexes.length) { const T = `${seg} ${l[l.length - 1].T}`; fights[T] = (fights[T] || 0) + (l[l.length - 1].ok ? 1 : 0); PI.close(); g = { ...g, rev: g.rev + 1 }; PI.open(g); } hexes = l;
      }
      is(Object.values(fights).filter((x) => x > 1), []); is(Object.values(PL.found).filter((x) => x.kind === "throw").length, 0);
    }));
    test("8.1: a run opened again between movement and combat does not move twice", shut(() => {
      const where = (g) => JSON.stringify(Object.values(g.units).filter((u) => !u.parent && u.cls !== "convoy").map((u) => [u.id, E.normHex(u.hex)])), ends = []; let g = turn2("us", [...whole, ...both, "reserve"]), eve = ""; PI.open(g);
      for (let i = 0; i < 9000; i++) {
        const how = PI.tick(1000); if (how === "ask") { PI.answer(reply(PI.run().q)); continue; } if (how === "busy") continue; g = PI.book(); const end = PI.run().end; if (eve) { is(where(g) === eve, true, "moved again without a Combat Segment"); eve = ""; } if (how !== "save" || !["Movement", "Combat"].includes(end)) { if (how !== "save" || end) break; continue; }
        ends.push(end); if (end === "Movement") { eve = where(g); is(Object.values(g.units).some((u) => u.stage.moved), true); } else is(Object.values(g.units).some((u) => u.stage.shot), false, "a new segment is in the book at the stop"); PI.close(); g = { ...g, rev: g.rev + 1 }; PI.open(g);
      }
      is(ends[0], "Movement"); is(ends.every((x, i) => x === (i % 2 ? "Combat" : "Movement")), true, ends.join()); is(Object.values(PL.found).filter((x) => x.kind === "throw").length, 0);
    }));
    test("A book from before the steps were split goes on where it was", () => {
      const done = (did, first) => PI.steps(turn2(first, did)).filter((x) => x.done).map((x) => x.k); is(done(["strategic", "week", "weather", "organize", "bases", "ports"], ""), ["initiative", "planning", "lanes", "stores", "weather", "water", "regroup", "build", "train", "supply", "ports", "arrive", "bases"]); is(done(["move", "rail"], ""), ["his", "reserve", "move", "track", "tow", "repair"]); is(done(["move"], "us"), ["reserve", "move"]);
    });
    test("13.0: during the enemy's part the computer says whether our units stay or go back", shut(() => {
      const g0 = turn2("them", [...whole, ...both]), mine = Object.values(g0.units).find((u) => !u.parent && u.cls === "infantry" && E.toeOf(u) > 3 && E.map.land(E.normHex(u.hex)) && /^C/.test(E.normHex(u.hex))), T = E.normHex(mine.hex), his = PL.near(T).find((h) => E.map.land(h)), k = counter("ax", (u) => u.ctr === "II/62");
      const say = (toe, pin) => { const g = E.enact(g0, FOE.enter(g0, [{ hex: his, ref: k, toe }], true)); PI.open(g, { hit: true }); is([upTo(), PI.run().q.title], ["ask", "Which of our hexes does he attack?"]); const how = answerWith({ hex: T, pin }); const n = PI.book(), text = n.log[n.log.length - 1].lines.join("|"); PI.close(); return [how, /Tell the enemy: our units at .* stay/.test(text), /Fight page/.test(text), PI.steps(n).find((x) => x.k === "his").done]; }; is(say(1, "no"), ["gate", true, true, false]); is(say(1, "yes"), ["gate", true, true, false]);
    }));
    for (const [id, side] of [["graziani", "cw"], ["graziani", "ax"], ["campaign", "cw"], ["campaign", "ax"], ["crusader", "cw"], ["crusader", "ax"], ["desert-fox-campaign", "cw"], ["desert-fox-campaign", "ax"], ["last-chance", "ax"]]) test(`The computer places the whole set-up: ${id}, ${side}`, shut(() => {
      const sc = E.REF.scenarios.find((x) => x.id === id), g = E.newGame({ id: "t", side, name: "t", gt: sc.gt, ops: sc.ops }); g.scenario = id; const r = pilot(g, () => true), l = E.setupLeft(r.g); is(r.faults, []); is([l.land.length, l.trucks.length, l.supply.length, l.sites.length], [0, 0, 0, 0]); is(E.openForce(r.g, E.setupOf(r.g).id).rows.filter((x) => x.placed < x.n).map((x) => x.t), []); is(Object.keys(r.g.units).length > 20, true); is(crammed(r.g).filter((h) => !["C4507", "E2701"].includes(h)), [], "9.31: only what the scenario itself puts there may be too much");
    }));
    test("The enemy's counters are read from the board: only which stand in which hex", () => {
      const V = window.CNA_VASSAL, of = (side, n) => Object.entries(V.counters).filter(([, k]) => E.REF.units[k] && E.REF.units[k].side === side).slice(0, n).map(([label]) => label), [a, b, c] = of("ax", 3), own = of("cw", 1)[0], p = (label, hex, o = {}) => ({ id: label + hex, label, board: true, map: "Main Map", hex, at: hex, text: "24 TOE", ...o });
      const r = FOE.board(book2.g, [p(a, "C4321"), p(b, "C4120"), p(b, "C4121"), p(c, "", { board: false, at: "" }), p(own, "D3714"), p("GE Odd Group", "C4020"), p("IT mSupply Dump", "C4220")]);
      is(r.rows.map((x) => [x.hex, x.ref || x.name]).sort(), [["C4321", V.counters[a]], ["C4121", V.counters[b]], ["C4020", "Odd Group"]].sort()); is([r.twice.length, r.dumps, r.mine, r.rows.some((x) => x.toe != null)], [1, ["C4220"], 1, false]);
      const g = E.enact(book2.g, FOE.look(book2.g, [p(a, "C4321")]).a); is(E.recon(g).seen.map((x) => x.hex), ["C4321"]); is([FOE.upToDate(g, r.rows, r.dumps), FOE.upToDate(g, [{ hex: "C4321", ref: V.counters[a] }], [])], [false, true]);
    });
    test("9.31, 9.33: the computer knows when a hex or a road is too full", () => {
      const g = armed(game(unit("a", INF10), unit("b", INF10), unit("c", INF10))), keep = PL.cw; for (const u of Object.values(g.units)) u.hex = "C1010"; const l = Object.values(g.units), one = E.stackIn(g, "C1010", [l[0]]); is(E.stackIn(g, "C1010", l), 3 * one); const far = E.enact(g, E.action(g, "one goes", [], (n) => { n.units.c.hex = "C1012"; }));
      const many = game(...Array.from({ length: 8 }, (x, i) => unit(`m${i}`, INF10, { hex: i < 7 ? "C1010" : "C1012" }))), cram = E.enact(many, E.action(many, "the last joins", [], (n) => { n.units.m7.hex = "C1010"; })), away = E.enact(many, E.action(many, "one goes", [], (n) => { n.units.m0.hex = "C1012"; })); is([PL.crams(g, far), PL.crams(many, cram), PL.crams(many, away)], [false, true, false]); is(PL.cw === keep, true);
    });
    test("The computer keeps what the player placed, and places the rest", shut(() => {
      const g0 = E.newGame({ id: "t", side: "cw", name: "t", gt: 1, ops: 1 }); g0.scenario = "campaign"; let g = E.enact(g0, E.setAll(g0)); const x = E.setupRows(g, E.setupOf(g).trucks).find((y) => y.id === "60-t5"), all = E.poolRest(g, x), some = { light: 1, medium: 2, heavy: 0 }; g = E.enact(g, E.handOut(g, { id: "60-t5", to: "D3714", trucks: some })); const mine = Object.keys(g.units), r = pilot(g, () => true); is(r.faults, []); is(mine.filter((id) => !r.g.units[id]), []); is(E.poolRest(r.g, x), { light: 0, medium: 0, heavy: 0 }); is(all.medium > 2, true);
    }));
    test("44.14, 59.35: squadrons the player based count when the computer places the rest", shut(() => {
      const g0 = E.newGame({ id: "t", side: "cw", name: "t", gt: 57, ops: 3 }); g0.scenario = "crusader"; let g = E.enact(g0, E.setAll(g0)); g = E.enact(g, E.setMalta(g, PL.sea.island(g))); is(E.sum(E.MALTA, (k) => E.maltaLevel(g, k)), 14);
      const raise = (o) => { g = E.enact(g, E.raiseSquad(g, { nat: "cw", role: "fighter", start: true, ...o })); }; raise({ name: "mine", base: "Luqa" }); for (const x of E.sgsuFree(g, "cw").slice(0, 3)) raise({ name: x.id, base: "D3520", sgsu: true });
      const r = pilot(g, () => true); is(r.faults, []); is(E.openForce(r.g, E.setupOf(r.g).id).rows.filter((x) => x.placed < x.n).map((x) => x.t), []); is(E.MALTA.filter((k) => E.planesAt(r.g, k) > 18 * E.maltaLevel(r.g, k)), []);
    }));
    test("61.3, 63.3: planes the player placed count for the base the scenario names, and squadrons are filled up", shut(() => {
      const begin = (id, side = "cw") => { const sc = E.REF.scenarios.find((x) => x.id === id), g = E.newGame({ id: "t", side, name: "t", gt: sc.gt, ops: sc.ops }); g.scenario = id; return E.enact(g, E.setAll(g)); }, put = (g, base, t, n, role) => { const x = E.enact(g, E.raiseSquad(g, { nat: "cw", role, start: true, base, sgsu: true, name: E.sgsuFree(g, "cw")[0].id })); return E.enact(x, E.addPlanes(x, { sq: E.squads(x).pop().id, t, n, fit: n, mode: "start" })); };
      const short = (g) => E.openForce(g, E.setupOf(g).id).rows.filter((x) => x.placed < x.n).map((x) => x.t), at = (g, k, t) => E.sum(E.squads(g).filter((q) => q.base === k).flatMap((q) => q.lots), (l) => (l.t === t ? l.n : 0));
      const a = pilot(put(begin("desert-fox-campaign"), "C4807", "cw|Hurricane Mk. I", 16, "fighter"), () => true); is([a.faults, short(a.g), at(a.g, "C4807", "cw|Hurricane Mk. I"), at(a.g, "A4829", "cw|Hurricane Mk. I")], [[], [], 16, 15]);
      let g = begin("last-chance"); g = E.enact(g, E.placeSite(g, { type: "strip", hex: "E3512" })); const b = pilot(put(g, "E3512", "cw|Albacore", 12, "bomber"), () => true); is([b.faults, short(b.g), at(b.g, "E3512", "cw|Albacore")], [[], [], 24]); const l = E.setupLeft(b.g); is([l.land.length, l.trucks.length, l.supply.length, l.sites.length], [0, 0, 0, 0]); is(crammed(b.g).filter((h) => !["C4507", "E2701"].includes(h)), []);
    }));
    test("43.1, 43.2: two computer players start with the German bombers where they belong, and no SGSUs there", shut(() => {
      const keep = { ax: PL.ax, solo: PL.solo, ref: PL.ref }; try { PL.solo = ""; for (const id of ["desert-fox-campaign", "crusader", "last-chance"]) { const sc = E.REF.scenarios.find((x) => x.id === id), g = E.newGame({ id: "t", side: "ax", name: "t", gt: sc.gt, ops: sc.ops }); g.scenario = id; PL.ax = g; PL.ref = {}; PL.flyers.setup("ax"); is(E.seaBombers(PL.ax).ok, true, id); is(E.squads(PL.ax).filter((q) => q.sgsu && ["Sicily", "Italy", "Crete"].includes(q.base)).length, 0, id); is(E.openForce(PL.ax, E.setupOf(PL.ax).id).rows.filter((x) => x.placed < x.n).map((x) => x.t), [], id); } } finally { Object.assign(PL, keep); }
    }));
    test("The computer goes on from the book after a stop", shut(() => { const r = pilot(book2.g, (q) => q.kind === "breakdown"), done = PI.steps(r.g).filter((x) => x.done).map((x) => x.k); PI.close(); is(done.includes("weather"), true); const next = pilot(JSON.parse(JSON.stringify(r.g))); is([next.faults, next.asked.includes("Weather"), PI.steps(next.g).every((x) => x.done)], [[], false, true]); }));
    test("Breakdown dice typed in advance are used in order", shut(() => { const r = pilot(book2.g, (q) => q.kind === "breakdown"), n = PI.run().q.fields[0].n; is(PI.answer({ rolls: `${"11 ".repeat(n)}66 65` }).ok, true); is(PI.run().pool, [66, 65]); is(r.faults, []); }));
    test("Counters nobody entered do not exist for the computer, and it holds no more than what was entered", () => {
      const none = E.enact(book2.g, FOE.enter(book2.g, [], true)); is(Object.keys(FOE.standIn(none).game.units).length, 0); const x = FOE.standIn(book2.g).game, tops = Object.values(x.units).filter((u) => !u.parent); is(tops.length, E.recon(book2.g).seen.length); is(x.side, "ax"); is(Object.values(x.units).every((u) => E.toeOf(u) >= 0), true);
      const k = counter("ax", (u) => u.code && !u.hq && (u.groups || []).length), g = E.enact(none, FOE.enter(none, [{ hex: "C4014", ref: k, toe: 2 }], true)); is(Math.round(E.sum(Object.values(FOE.standIn(g).game.units), E.toeOf)), 2); const odd = E.enact(none, FOE.enter(none, [{ hex: "C4014", name: "Nobody knows", type: "tank", mot: true, toe: 4 }], true)); is(Object.values(FOE.standIn(odd).game.units).map((u) => [u.name, u.cls, Math.round(E.toeOf(u))]), [["Nobody knows", "tank", 4]]);
    });
    test("Lists of counters are read: plain lines, chat lines, an inventory", () => {
      const g = book2.g, one = (t) => FOE.read(g, t).map((x) => [x.hex, x.refs.length ? E.REF.units[x.refs[0]].name : x.name]), k = counter("ax", (u) => u.ctr && u.ctr === "II/62"), name = E.REF.units[k].name;
      is(one("C4321 II/62"), [["C4321", name]]); is(one("* II/62 moves C4321 \u2192 C4120 *"), [["C4120", name]]); is(one("C4120\n    II/62\n    II/62"), [["C4120", name], ["C4120", name]]); is(one("C4120 Some other thing"), [["C4120", "Some other thing"]]); is(FOE.read(g, "II/62 at 4321")[0].why, "Add the letter of the map section to the hex."); is(FOE.read(g, "C4120 II/62 7 TOE")[0].toe, 7); is(FOE.enter(g, [{ hex: "Z1", ref: k }]).blocked, true); is(FOE.enter(g, [{ hex: "C4120", ref: counter("cw", (u) => u.code) }]).blocked, true);
    });
    test("A fight broken off by a stop goes on where it was", shut(() => {
      PL.start(1, "crusader"); const his = Object.values(PL.ax.units).filter((u) => !u.parent && u.ref && E.validHex(E.normHex(u.hex)) && u.cls !== "convoy").map((u) => ({ hex: E.normHex(u.hex), ref: u.ref })), war = { ...PL.cw, log: [], rev: 1 }, at = (q) => /^Close Assault/.test(q.title), r = pilot(E.enact(war, FOE.enter(war, his, true)), at, { auto: { breakdown: true } }); if (!at(PI.run().q || { title: "" })) throw new Error("no assault in this game"); const title = PI.run().q.title, saved = JSON.parse(JSON.stringify(r.g)); PI.close(); is(saved.pilot.fight.at, "assault"); is(Object.keys(saved.pilot.forts).includes(saved.pilot.fight.T), true);
      PI.open(saved, { go: true }); let how = "busy", g = saved; while (how === "busy" || how === "save") { how = PI.tick(1000); if (how !== "busy") g = PI.book(); } is([how, PI.run().q.title], ["ask", title]); PI.close(); const end = pilot(g, () => false, { go: true }); is([end.faults, end.g.pilot.fight === undefined], [[], true]);
    }));
    test("The Commonwealth's own settings hold in the full campaign only", shut(() => {
      const was = PL.scenario, set = (s, id) => { PL.scenario = id; PL.setPlayer(s, { name: "strong" }); const b = PL.brains[s]; PL.setPlayer(s, { name: "simple" }); return [b.set.clear, b.set.mass, b.set.seen, b.set.way, b.clears]; };
      is([set("cw", "campaign"), set("ax", "campaign"), set("cw", "crusader"), set("cw", "desert-fox-campaign")], [[1, 1, 1, 1.3, 1], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0]]); PL.scenario = was;
    }));
    test("8.13: a lone engineer in the way is assaulted, by the Commonwealth in the full campaign", shut(() => {
      const meet = (set) => {
        PL.start(5, "campaign"); PL.scenario = "campaign"; PL.setPlayer("cw", { name: "strong", set }); const T = "C3822", H = "C3722", top = (g, f) => Object.values(g.units).find((u) => !u.parent && f(u)), eng = top(PL.ax, (u) => u.cls === "engineer" && E.toeOf(u) > 0), foot = top(PL.cw, (u) => u.cls === "infantry" && E.toeOf(u) >= 5);
        const put = (s, id, hex) => { PL[s] = { ...PL[s], units: Object.fromEntries(Object.entries(PL[s].units).map(([k, u]) => [k, k === id || u.parent === id ? { ...u, hex, flags: { ...u.flags, noWater: false }, cargo: { ...u.cargo, ammo: 30, water: 30 } } : E.normHex(u.hex) === hex ? { ...u, hex: "" } : u])) }; };
        put("ax", eng.id, T); put("cw", foot.id, H); is([PL.near(T).includes(H), PL.fighters("ax").has(T), PL.loners("ax").has(T)], [true, false, true]); const n = PL.stats.assault || 0, yes = () => true; PL.land.fight("cw", [H], T, { guns: yes, shoots: yes, storms: yes }); return (PL.stats.assault || 0) - n;
      };
      is([meet({}), meet({ clear: 0 })], [1, 0]);
    }));
    test("The Raw points named in an assault correct what the counters suggest", () => {
      const k = counter("ax", (u) => u.code && !u.hq && (u.groups || []).length), none = E.enact(book2.g, FOE.enter(book2.g, [], true)), g = FOE.standIn(E.enact(none, FOE.enter(none, [{ hex: "C4014", ref: k, toe: 6 }], true))).game, full = E.sum(E.unitsIn(g, "C4014"), (u) => E.sum(u.groups, (x) => x.toe * E.ratingsOf(x.w || u.code, g.gt, g.rulings, false).def)), share = (raw) => PL.strong.share(g, "C4014", raw);
      is(full > 8, true); is([share(full / 2), share(full), share(full * 3), share(null) === 8 / full, PL.strong.share(g, "C4015", 5)], [0.5, 1, 1, true, 1]); is(share(0), 0);
    });
    test("A place once found weak is found strong again when the enemy names more", shut(() => {
      PL.start(5, "campaign"); const k = counter("ax", (u) => u.code && !u.hq && (u.groups || []).length), g0 = { ...PL.cw, log: [], rev: 1 }, g = E.enact(g0, FOE.enter(g0, [{ hex: "C4014", ref: k }], true)), full = (x) => E.sum(E.unitsIn(x, "C4014"), (u) => E.sum(u.groups, (y) => y.toe * E.ratingsOf(y.w || u.code, x.gt, x.rulings, false).def)), all = full(FOE.standIn(g).game), toe = () => E.recon(PL.cw).seen.find((x) => x.hex === "C4014").toe; PI.open(g); const b = PI.run().brain; b.foe = PL.strong.sight(b);
      const printed = Math.round(E.sum(E.unitsIn(FOE.standIn(g).game, "C4014"), E.toeOf)); is(all > 16, true); PI.foeLoses(b, "C4014", 0, 0); const weak = toe(); is(weak < printed * 0.7, true); PI.foeLoses(b, "C4014", 0, null); is(toe(), weak); PI.foeLoses(b, "C4014", 0, all); is(toe(), printed);
    }));
    test("61.38: the computer keeps the garrison of Cairo and Alexandria where it is", shut(() => {
      PL.start(2, "race-for-tobruk"); const g = PL.cw; g.log = []; g.rev = 1; const towns = ["E1829", "E1830", "E1930", "E1931", "E1730", "E3613", "E3714"], at = (x) => Object.values(x.units).filter((u) => !u.parent && u.cls !== "squad" && towns.includes(E.normHex(u.hex))).map((u) => u.id), r = pilot(g); is(r.faults, []); is([g.gt, g.ops], [26, 3]); is(at(g).length > 3, true); is(at(g).filter((id) => r.g.units[id] && !r.g.units[id].parent && !towns.includes(E.normHex(r.g.units[id].hex))), []);
    }));
    test("Lists of counters: units off the map, several on a line, our own, and strengths already known", () => {
      const g = book2.g, name = (x) => x.refs.map((k) => E.REF.units[k].ctr); is(FOE.read(g, "* II/62 moves C4321 -> Eliminated *").map((x) => [x.hex, x.gone, x.skip]), [["", true, false]]); is(FOE.read(g, "4321 II/62").map((x) => [x.hex, name(x)[0]]), [["", "II/62"]]); is(FOE.read(g, "C4321: II/62, III/62").map((x) => [x.hex, name(x)[0]]), [["C4321", "II/62"], ["C4321", "III/62"]]); is(FOE.read(g, "[10:32] * II/62 moves C4321 -> C4120 *").map((x) => [x.hex, name(x)[0]]), [["C4120", "II/62"]]); is(FOE.read(g, "II/62 C4321 (2.5 TOE)").map((x) => [x.toe, name(x)[0]]), [[2.5, "II/62"]]);
      const own = Object.values(g.units).find((u) => !u.parent && E.validHex(E.normHex(u.hex)) && u.ref); is(FOE.read(g, `${E.normHex(own.hex)} ${own.name}`)[0].skip, true);
      const k = counter("ax", (u) => u.ctr === "II/62"), one = E.enact(g, FOE.enter(g, [{ hex: "C4120", ref: k, toe: 4 }, { hex: "C4120", name: "Blip", type: "tank" }], true)), two = E.enact(one, FOE.enter(one, [{ hex: "C4121", ref: k, toe: null }, { hex: "C4121", name: "Blip", type: "tank" }])); is(E.recon(two).seen.map((x) => [x.hex, x.toe]), [["C4121", 4], ["C4121", null]]);
      const put = (g1, text) => E.enact(g1, FOE.enter(g1, FOE.read(g1, text).map((x) => (x.refs.length ? { ...x, ref: x.refs[0] } : { ...x, type: "infantry" })))), hops = put(two, "* II/62 moves C4121 -> C4120 *\n* II/62 moves C4120 -> C4122 *\n* KG Foo moves C4121 -> C4120 *\n* KG Foo moves C4120 -> C4122 *"); is(E.recon(hops).seen.map((x) => [x.name === "Blip" || x.name === "KG Foo" ? x.name : "II/62", x.hex]), [["Blip", "C4121"], ["II/62", "C4122"], ["KG Foo", "C4122"]]);
      is(E.recon(put(hops, "* II/62 moves C4122 -> Off Map *\n* KG Foo moves C4122 -> Eliminated *")).seen.map((x) => x.name), ["Blip"]);
    });
    test("The Computer page shows a question, orders and the enemy's counters", shut(() => {
      let g = book2.g; const page = window.CNAPilotUI({ esc, opts: (l, v) => l.map(([k, t]) => `<option${k === v ? " selected" : ""}>${t}</option>`).join(""), cite: (x) => `[${x}]`, check: (a, on, t) => `<input ${a}>${t}`, place: () => "", toast: () => {}, edit: () => {}, setGame: (x) => { g = x; }, quiet: (x) => { g = x; }, later: () => {}, render: () => {}, game: () => g, isOpen: () => "", linked: () => false });
      const clean = (t) => { if (/undefined|NaN|\[object/.test(t)) throw new Error(t.match(/.{40}(undefined|NaN|\[object).{40}/s)[0]); return t; }; is(/Play our turn/.test(clean(page.tab())), true); is(/Only the next step: Set-up/.test(page.tab()), true); g = turn2("", whole); is([/No phasing player/.test(clean(page.tab())), /step V\.A of the sequence of play/.test(page.tab())], [true, true]); g = turn2("them", [...whole, ...both]); const wait = clean(page.tab()); is([/It is the enemy's part now/.test(wait), /Phasing: the enemy<\/b> \(Axis\)/.test(wait), /Non-phasing: we/.test(wait), /He attacks one of our hexes/.test(wait)], [true, true, true, true]); g = turn2("us", [...whole, ...both]); is(/Phasing: we<\/b> \(Commonwealth\)/.test(clean(page.tab())), true); g = book2.g; const r = pilot(g, (q) => /^We attack/.test(q.title)); g = r.g; const t = clean(page.tab()); is([/To do on the board/.test(t), /Move /.test(t), /The enemy's counters/.test(t)], [true, true, true]);
    }));
    test("VASSAL link: a whole stage played by the computer leaves the board as the book has it, and taking it back too", shut(() => {
      const V = window.CNA_VASSAL, label = Object.fromEntries(Object.entries(V.counters).map(([l, k]) => [k, l])); let seq = 0, board = Object.values(book2.g.units).filter((u) => u.ref).map((u) => ({ id: `p${++seq}`, label: label[u.ref], board: false, map: "chart", hex: "", at: "", text: "" }));
      const pass = (plan) => { for (const o of plan.orders) { if (o.op === "gone") { board = board.filter((p) => p.id !== o.id); continue; } const p = { at: o.at, hex: o.at[0] === "@" ? "" : o.at, map: o.map, board: !!o.at }; if (o.op === "new") board.push({ id: `p${++seq}`, label: o.label, ...p, text: o.text }); else { const x = board.find((y) => y.id === o.id); Object.assign(x, p); if (o.text) x.text = o.text; } } return plan; };
      const look = () => board.filter((p) => p.board).map((p) => `${p.label}|${p.at}|${p.text}`).sort(), check = (g, t) => { is(E.compareSave(g, { pieces: board }).moves.map((m) => m.name), [], t); is(E.linkFill(g, board).orders.map((o) => `${o.op} ${o.name} ${o.at}`), [], t); };
      pass(E.linkFill(book2.g, board)); check(book2.g, "at the start"); const first = look(); let was = book2.g, done = 0, ticked = 0; is(first.some((x) => x.startsWith("AL mTruck|")), true);
      const r = pilot(was, () => false, {}, (now) => { if (E.linkWants(was, now)) { const q = pass(E.linkPlan(was, now, board)); done += q.orders.length; ticked += E.linkDone(was, now, q.failed).length; check(now, now.log[now.log.length - 1].title); } was = now; }).g; is([done > 10, ticked > 5], [true, true], `${done} done, ${ticked} ticked`); check(r, "at the end");
      let fresh = board; board = []; pass(E.linkFill(r, board)); const clean = look(); board = fresh; is(look(), clean, "no marker too many");
      let back = r; while (back.log.length > book2.g.log.length) back = E.undo(back); pass(E.linkPlan(r, back, board)); check(back, "taken back"); is(look(), first);
    }));
    test("A tick that comes while the computer plays is kept by its next entry", shut(() => {
      PI.open(book2.g); const kept = (k) => { let how = PI.tick(0); PI.tickOff([k]); for (let i = 0; i < 5000 && how !== "ask"; i++) how = PI.tick(20); is(how, "ask"); return E.guideOf(PI.book()).done.includes(k); }; is(kept(`${E.stageKey(book2.g)}|board|x1`), true, "between slices");
      PI.tickOff([`${E.stageKey(book2.g)}|board|x2`]); const q = PI.run().q, raw = {}; for (let k = 0; k < 3; k++) for (const x of q.fields) if (PI.shown(x, raw) && x.type === "choice") raw[x.k] = x.options[0][0]; Object.assign(raw, PI.roll(q, raw, () => 3)); is(PI.answer(raw).ok, true); is(kept(`${E.stageKey(book2.g)}|board|x3`), true, "after an answer"); is(E.guideOf(PI.book()).done.filter((x) => x.includes("|board|x")).length, 3);
    }));
  }
  {
    const XZ = "/Td6WFoAAATm1rRGAgAhARwAAAAQz1jM4AlDAq1dADEZSSpCqrEFGdCQhTVCtQSn8DGoo0DuElJxIc5R0BGkA9lDhrv8aE5vPbkVPAggkYX4WcZ+aS1PubY42g1u7QLGISMFROzc86WZVnIz3VvOCc1IAeRhBypFbIxiuc6Kv3+WdqXrrI8gWKZ15BeYzshVImAofiFEhTjBhRf6lVlbX3kttt9/BLcpLGUboAhg4XOLVIK4l2Do8moEgRXglMliSDAGsJssuBUeGCLFfiTSa3OmbaLJEkVjR31UsJQPx+1osmhjWzgbkuEySObWBg+YLwprCHzNpisgv14rVAmsQFnvWCIo0HJK4hsvimD90QCB0+WghRGG0aw+wt+baLuwfe9mzrAznyReK26PZO2c/mDSRp47AIC3B7HxzGM38skYEbI3IfrMWQ7UbOChwzJlg34rTKD6NdJyuq1vbVOHg7DQdKDQt9kiU7PwCSnRsqMMxW2ywhsw3haLg+A8M+YVi9qubwgbQgvfySzBwx9R7RR4ekUZqr5+KYdY2GfGtjpb0kE1INLomIy1ZAF19kvwBgp2eKMTS4kquuCvWtOwIA2TRDVHjaKwJzp071Lq9jOK/UV9gjgPyZaqdd+cMlNuRDvUkietuaIWQrB2M/Qv8CCjwjm8CGOQdkc8lK1a+Ti8eORM75EInshMmSFxSDaFTmqt1ndCtVNry8dR51dd2K6b6JaPHRK7isWRNdMtvjn9LanW7Tv/6cYe2zI/S8B84ixnJrJBGQxvD0oGJz6xs4aHdjsM327gimcZR344vp0ftgU+F4Dwm2vqXDbObTjxLeqXYUzqjGULds9+NGleyJFPiDVwSWG6xBJ/TDg837vbGw/4CsSFb/NXRgSKgVLkhI5Op6oYbgUfSRHQwIUV1SAOMSoh+VUMruHzmMH50ht7l5VD2zGhxSFwQgUAAAAA/IWv0wE90E4AAckFxBIAAJ4a39uxxGf7AgAAAAAEWVo=";
    const bytes = Uint8Array.from(atob(XZ), (c) => c.charCodeAt(0)), text = new TextDecoder().decode(E.unxz(bytes)), V = window.CNA_VASSAL.counters, ref = (label) => V[label];
    test("VASSAL saves: the packed and the older form give the same counters", () => {
      const want = [["GE 33 - 15 (ACAV)", "Main Map", 6872, 1661], ["BR 22 Gds - none", "Main Map", 6872, 3850], ["IT 27 -27 Bre (ENG)", "IT 27th Brescia DIvision", 71, 40]], list = (b) => E.readCommands(b).map((c) => [c.label, c.map, c.x, c.y]);
      is(list(bytes), want); is(text.endsWith("end_save"), true); const key = 0xa7, old = "!VCSKa7" + [...new TextEncoder().encode(text)].map((c) => (c ^ key).toString(16).padStart(2, "0")).join(""); is(list(new TextEncoder().encode(old)), want);
      const cut = bytes.slice(0, 300); let said = ""; try { E.readCommands(cut); } catch (e) { said = e.message; } is(said !== "", true, "a file cut short is refused");
    });
    test("VASSAL saves: pixels to hexes on every map, and places beside it", () => { is([[2306, 1003], [2349, 1076], [3331, 1588], [6786, 3850], [9606, 1807], [13616, 3119]].map((p) => E.hexAt(...p)), ["A4927", "A4827", "B4106", "C1013", "D3813", "E2027"].map(E.map.onSheet)); is([E.hexAt(10614, 635), E.hexAt(300, 300)], ["", ""]); });
    test("VASSAL saves: every unit has a counter, of its own nation", () => { const U = E.REF.units, had = new Set(Object.values(V)); is(Object.keys(U).filter((k) => !had.has(k)), []); is(Object.values(V).filter((k) => !U[k]), []); const N = { BR: "British", IN: "Indian", AU: "Australian", NZ: "New Zealand", SA: "South African", IT: "Italian", GE: "German" }; is(Object.entries(V).filter(([l, k]) => N[l.slice(0, 2)] && N[l.slice(0, 2)] !== U[k].nat), []); is(U[ref("IT 27 -27 Bre (SPA)")].name, "27th Anti-tank Coy"); });
    const save = (...l) => ({ pieces: l.map(([label, hex]) => ({ label, board: true, hex })) }), A = "BR 22 Gds - none", B = "BR 7 - none", HQ = "SA 1 SA - 1 SA", AT = "SA 1 SA - 1 SA (SPA)", put = (id, label, over) => unit(id, ref(label), over);
    test("VASSAL saves: what differs from the book, and nothing about the enemy", () => {
      const g = game(put("a", A, { hex: "C3015" }), put("h", HQ, { hex: "C3427" }), put("t", AT, { hex: "C3427", parent: "h" })), r = (...l) => E.compareSave(g, save(...l));
      let x = r([A, "C3015"], [HQ, "C3427"], [AT, "C3427"], ["GE 33 - 15 (ACAV)", "C3015"], ["GE Voss - none", "C3015"], ["AL Airfield", "C4807"]); is([x.same, x.moves.length, x.apart.length, x.off.length, x.extra.length, x.unknown.length], [2, 0, 0, 0, 0, 0]);
      x = r([A, "C3016"], [HQ, "C3427"], [AT, "C3428"]); is(x.moves.map((m) => [m.id, m.from, m.to, m.sure]), [["a", "C3015", "C3016", true]]); is(x.apart.map((m) => [m.id, m.at, m.to]), [["t", "C3427", "C3428"]]);
      x = r([A, ""], [AT, "C3428"]); is(x.off.map((m) => m.id), ["a"]); is(x.moves.map((m) => [m.id, m.to, m.by]), [["h", "C3428", "units"]]); is(x.apart, []);
      x = r([A, "C3015"], [A, "C3016"]); is(x.moves.map((m) => [m.to, /Two counters/.test(m.why)]), [["", true]]);
    });
    test("VASSAL saves: chosen hexes go into the book with one entry, and Undo takes them back", () => {
      const g = game(put("a", A, { hex: "C3015" }), put("h", HQ, { hex: "C3427" }), put("t", AT, { hex: "C3427", parent: "h" })), s = save([A, "C3016"], [HQ, "C3428"], [AT, "C3428"]), n = E.enact(g, E.takeHexes(g, s, ["h"]));
      is(["a", "h", "t"].map((k) => n.units[k].hex), ["C3015", "C3428", "C3428"]); is([n.units.h.stage.own, n.log.length], [0, 1]); is(E.compareSave(n, s).moves.map((m) => m.id), ["a"]); const u = E.undo(n); is(["a", "h", "t"].map((k) => u.units[k].hex), ["C3015", "C3427", "C3427"]); is(E.takeHexes(g, s, []).blocked, true);
    });
    test("VASSAL link: every land hex and its point on the module's map lead to each other", () => { let n = 0; const off = []; for (const [s, rows] of Object.entries(window.CNA_MAP.rows)) rows.forEach((row, r) => { for (let c = 1; c <= row.length; c++) { const hex = E.map.onSheet(s + String(r + 1).padStart(2, "0") + String(c).padStart(2, "0")); if (!E.map.land(hex)) continue; n++; if (E.hexAt(...E.pointOf(hex)) !== hex) off.push(hex); } }); is(off, []); is(n > 5000, true); });
    const piece = (id, label, hex, board = true) => ({ id, label, board, hex: board ? hex : "", at: board ? hex : "", map: board ? "Main Map" : "A chart", text: "" }), orders = (r) => r.orders.map((o) => [o.id, o.at]);
    test("VASSAL link: a headquarters takes along what is with it, and nothing else", () => {
      const g = game(put("a", A, { hex: "C3015" }), put("h", HQ, { hex: "C3427" }), put("t", AT, { hex: "C3427", parent: "h" })), n = E.commit(g, "Moved", [], (x) => { E.standAt(x, "h", "C3429"); }), go = (...p) => E.linkPlan(g, n, [piece("9", "GE 33 - 15 (ACAV)", "C3427"), piece("1", A, "C3015"), ...p]);
      is(E.linkWants(g, n), true); let r = go(piece("2", HQ, "C3427"), piece("3", AT, "C3427")); is(orders(r), [["2", "C3429"], ["3", "C3429"]]); is(r.notes, []); is([r.orders[0].x, r.orders[0].y], E.pointOf("C3429"));
      r = go(piece("2", HQ, "C3427"), piece("3", AT, "", false)); is(orders(r), [["2", "C3429"]], "one on its chart stays there"); is(r.notes, []);
      r = go(piece("2", HQ, "C3427"), piece("3", AT, "C3100")); is(orders(r), [["2", "C3429"]]); is(r.notes.length, 1, "one elsewhere is reported");
      r = go(piece("2", HQ, "C3500"), piece("3", AT, "C3500")); is(orders(r), [["2", "C3429"], ["3", "C3429"]], "a stack that stood elsewhere still comes");
      r = go(piece("2", HQ, "C3429"), piece("3", AT, "C3429")); is([orders(r), r.notes], [[], []], "already there");
      r = go(piece("2", HQ, "", false)); is([orders(r), r.notes.length, r.orders[0].op], [[["2", "C3429"]], 0, "put"], "one on its chart is put on the map"); r = go(); is([orders(r), r.orders[0].op, r.orders[0].label === HQ], [[["", "C3429"]], "new", true], "one that is nowhere is made"); r = go(piece("2", HQ, "C3427"), piece("4", HQ, "C3428")); is([orders(r), r.notes.length], [[], 1], "two counters");
      is(orders(E.linkPlan(n, E.undo(n), [piece("2", HQ, "C3429"), piece("3", AT, "C3429")])), [["2", "C3427"], ["3", "C3427"]], "Undo");
    });
    test("VASSAL link: what is not passed on, and bringing counters to the book", () => {
      const g = game(put("a", A, { hex: "C3015" }), put("h", HQ, { hex: "" })), to = (title, id, hex) => E.commit(g, title, [], (x) => { E.standAt(x, id, hex); });
      is([to("Moved", "a", "C3016"), to("Computer: Movement", "a", "C3016"), to("Hexes taken from VASSAL: 1 unit", "a", "C3016"), to("Placed", "h", "C3016"), to("Off", "a", "")].map((n) => E.linkWants(g, n)), [true, true, false, true, true]);
      const c = to("Computer: Movement", "a", "C3016"); is([E.linkWants(c, E.undo(c)), E.linkAuto(g, c), E.linkAuto(c, E.undo(c)), E.linkAuto(g, to("Moved", "a", "C3016"))], [true, true, false, false]); const s = { pieces: [piece("1", A, "C3018")] }; is(orders(E.linkPut(g, s, ["a"])), [["1", "C3015"]]); is(orders(E.linkPut(g, s, [])), []);
      is(E.livePieces([["7", A, "Main Map", 6957, 2391], ["8", HQ, "A chart", 54, 60]]).map((p) => [p.id, p.hex, p.board]), [["7", "C3015", true], ["8", "", false]]);
    });
    test("VASSAL link: lines of the computer's list that VASSAL carried out are ticked off, the others stay", () => {
      const zero = "Breakdown, Light trucks: column 4-10, roll 41, 0% of 5 = 0 broken down", some = "Breakdown, Light trucks: column 4-10, roll 65, 25% of 5 = 1 broken down", g = game(put("h", HQ, { hex: "C3427", name: "HQ" }));
      const lines = ["Move HQ: C3427 to C3429 (2 CP)", "Move HQ, 1st, Odd: C3427 to C3429 by C3428 (2.5 CP)", `Move HQ: C3427 to C3429 (2 CP). ${zero}. ${some}`, "Move HQ: C3427 to C3429 (2 CP). 2 guns lost", "Odd attached to HQ. 1 CP to each", "Tell the enemy: nothing", "HQ: supply dump at C3429. 20 stores used", "Squadron 11RAF at D3520. Commonwealth"];
      const n = E.commit(g, "Computer: Movement and combat", lines, (x) => { E.standAt(x, "h", "C3429"); }), of = (...bad) => E.linkDone(g, n, bad).map(([e, k, more]) => { is(e === n.log[n.log.length - 1], true); return more ? `${k} more` : k; });
      is(of(), [0, 1, 2, "3 more", 4, 6, 7]); is(of("1st, Odd", "Supply Dump at C3430"), [0, 2, "3 more", 4, 6, 7]); is(of("Supply Dump at C3429", "Squadron 11RAF"), [4]); is(E.linkDone(n, E.undo(n), []), []);
    });
    const plan1 = (r) => r.orders.map((o) => [o.op, o.id || o.label, o.at || o.map.replace("Main Map", ""), o.text].join("|")), homeOf = (l) => window.CNA_VASSAL.maps[window.CNA_VASSAL.homes[l][0]];
    test("VASSAL link: arriving, leaving, attaching and detaching, and Undo of each", () => {
      const g = game(put("h", HQ, { hex: "C3427" }), put("t", AT, { hex: "" })), step = (a, f) => E.commit(a, "x", [], f), chart = homeOf(AT), off = piece("3", AT, "", false), h = piece("2", HQ, "C3427");
      const a = step(g, (n) => E.standAt(n, "t", "C3427")), b = step(a, (n) => { n.units.t.parent = "h"; }), c = step(b, (n) => E.standAt(n, "h", "C3429")), d = step(c, (n) => { n.units.t.parent = null; }), e = step(d, (n) => { delete n.units.t; }), on = (x) => piece("3", AT, x);
      is(plan1(E.linkPlan(g, a, [h, off])), ["put|3|C3427|"], "arrives"); is(plan1(E.linkPlan(a, b, [h, on("C3427")])), [`put|3|${chart}|`], "attached"); is(plan1(E.linkPlan(b, c, [h, off])), ["put|2|C3429|"]); is(plan1(E.linkPlan(c, d, [h, off])), ["put|3|C3429|"], "detached"); is(plan1(E.linkPlan(d, e, [h, on("C3429")])), [`put|3|${chart}|`], "gone");
      is(plan1(E.linkPlan(d, c, [h, on("C3429")])), [`put|3|${chart}|`]); is(plan1(E.linkPlan(b, a, [h, off])), ["put|3|C3427|"]); is(plan1(E.linkPlan(e, d, [h, off])), ["put|3|C3429|"]); is(plan1(E.linkPlan(a, b, [h, off])), [], "it lies there already");
      const t = step(a, (n) => { n.units.t.hex = ""; n.units.t.camp = "Tripoli"; }), w = step(t, (n) => { n.units.t.camp = "Between Tripolitania and the map"; }); is(plan1(E.linkPlan(a, t, [h, on("C3427")])), ["put|3|@Tripoli|"]); is(plan1(E.linkPlan(t, w, [h, { ...on(""), at: "@Tripoli" }])), ["put|3|@Tripolitania-Nofilia|"]);
      for (const k of Object.keys(window.CNA_VASSAL.boxes)) { const r = E.linkPlan(a, step(a, (n) => { n.units.t.hex = ""; n.units.t.camp = k; }), [on("C3427")]).orders[0]; if (r) is(E.livePieces([["1", AT, "Main Map", r.x, r.y, ""]])[0].at, `@${k}`); }
    });
    test("VASSAL link: trucks keep their name, and markers of a hex follow the book", () => {
      const truck = (id, hex, name = `Convoy ${id}`) => ({ ...E.makeConvoy(id, name, { light: 1 }, hex, "cw") }), g = game(truck("1", "C3015"), truck("2", "C3015", "Big <b>|\t2")), step = (a, f) => E.commit(a, "x", [], f), T = "AL mTruck", B = "AL mBreakdown", p = (id, hex, text, label = T) => ({ ...piece(id, label, hex), text });
      g.stocks = {}; g.places = {}; is(plan1(E.linkFill(g, [])), [`new|${T}|C3015|Convoy 1`, `new|${T}|C3015|Big b2`]); is(plan1(E.linkFill(g, [p("7", "C3015", "??"), p("8", "C3016", "Big b2")])), ["put|7|C3015|Convoy 1"], "an unnamed one there gets the name, one elsewhere is left");
      const m = step(g, (n) => { n.units["1"].hex = "C3016"; }); is(plan1(E.linkPlan(g, m, [p("7", "C3015", "Big b2"), p("8", "C3015", "Convoy 1")])), ["put|8|C3016|Convoy 1"]); is(plan1(E.linkPlan(g, m, [p("7", "C3015", "")])), ["put|7|C3016|Convoy 1"]); is(plan1(E.linkPlan(g, m, [p("7", "C3015", "my own")])), [`new|${T}|C3016|Convoy 1`]);
      const x = step(g, (n) => { delete n.units["1"]; }); is(plan1(E.linkPlan(g, x, [p("8", "C3015", "Convoy 1")])), ["gone|8||"]); is(plan1(E.linkPlan(x, g, [])), [`new|${T}|C3015|Convoy 1`]);
      const wreck = (hex, dead) => ({ id: 9, hex, what: "light trucks", n: 1, from: "a", side: "cw", gt: 1, ops: 1, ...(dead ? { dead } : {}) }), w = step(g, (n) => { n.markers = [wreck("C3015")]; }), tow = step(w, (n) => { n.markers = [wreck("C3017")]; }), dead = step(w, (n) => { n.markers = [wreck("C3015", true)]; });
      is(plan1(E.linkPlan(g, w, [])), [`new|${B}|C3015|`]); is(plan1(E.linkPlan(g, w, [p("5", "C3015", "??", B)])), [], "there already"); is(plan1(E.linkPlan(w, tow, [p("5", "C3015", "", B)])), ["put|5|C3017|"]); is(plan1(E.linkPlan(w, dead, [p("5", "C3015", "", B)])), ["new|AL mDestroyed Tank|C3015|", "gone|5||"]);
      const d = step(g, (n) => { n.places = { ...n.places, C3018: { dump: "dummy" } }; }), d2 = step(g, (n) => { n.places = { ...n.places, C3018: { dump: "real" } }; }); is(plan1(E.linkPlan(g, d, [])), ["new|AL mSupply Dump|C3018|"]); is(JSON.stringify(E.linkPlan(g, d, [])) === JSON.stringify(E.linkPlan(g, d2, [])), true, "a dummy looks like a real one"); is([[g, d], [d, g]].map(([a, b]) => plan1(E.linkPlan(a, b, [p("6", "C3018", "Oxford", "AL mSupply Dump")]))), [[], []], "Undo leaves a named one"); const lost = step(d2, (n) => { delete n.places.C3018; }); is(plan1(E.linkPlan(d2, lost, [p("6", "C3018", "Oxford", "AL mSupply Dump")])), ["gone|6||"], "one that is lost goes");
      const both = step(g, (n) => { n.units["1"].hex = "C3018"; n.places = { ...n.places, C3018: { dump: "real" } }; }); is(E.linkPlan(g, both, []).orders.map((o) => o.label), ["AL mSupply Dump", T], "the dump lies below");
      const o = E.linkPlan(g, m, [p("8", "C3015", "Convoy 1")]).orders[0], [X, Y] = E.pointOf("C3016"); is([E.linkLine(o), E.linkRight(o, [0, "8", "Main Map", X + 2, Y]), E.linkRight(o, [0, "8", "Main Map", 1, 1]), E.linkRight(o, undefined)], [`put\t8\tMain Map\t${X}\t${Y}\tConvoy 1`, true, false, false]);
    });
  }
  const bad = results.filter((r) => !r[0]);
  document.getElementById("sum").textContent = `${results.length - bad.length} of ${results.length} tests passed`;
  document.title = bad.length ? "FAILED" : "PASSED";
  for (const [ok, name] of results) { const li = document.createElement("li"); li.textContent = `${ok ? "pass" : "FAIL"}  ${name}`; if (!ok) li.className = "bad"; document.getElementById("out").append(li); }
})();
