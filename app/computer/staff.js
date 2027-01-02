/* The staff work of both players: arrivals, withdrawals, replacements, training, repair, construction, prisoners, patrols, reserves, Rommel, the score and the turn guide. */
(function (P) {
  "use strict";
  const E = window.CNA, { REF, TRUCKS, SUPPLIES, sum, normHex, validHex } = E, act = P.act, M = { name: "staff" }, G = (s) => P[s], other = P.other, hexOf = (g, u) => P.hexOf(g, u), spent = (u) => u.stage.own + u.stage.enemy, isTop = (g, u) => !u.parent || !g.units[u.parent];
  const CAIRO = ["E1829", "E1830", "E1930", "E1931", "E1730"], ALEX = ["E3613", "E3714"], ref = () => (P.ref.staff = P.ref.staff || { score: {}, esc: [], tried: {}, crews: [] }), ord = (g) => 3 * g.gt + g.ops, idsOf = (l) => l.map((u) => u.id);
  const names = Object.fromEntries(Object.entries(REF.units).filter(([, u]) => u.side === "cw").map(([k, u]) => [u.name, k])), plain = (t) => t.replace(/\b[A-E]\d{4}\b/g, "HEX").replace(/\d[\d,.]*/g, "#").slice(0, 110);
  const check = (what, ok, text) => { P.count("checks"); if (!ok) P.note("check", what, text); }, once = (k) => { if (P.solo) return false; const t = ref().tried; if (t[k]) return false; t[k] = true; return true; };
  /** Why a try of a search failed, for the statistics only. */
  const whyNot = (what, a) => { const x = a && a.issues.find((i) => i.level === "stop" || i.level === "illegal"); if (x) P.count(`why not ${what}: ${plain(/cannot do this\. It takes/.test(x.text) ? "wrong crew" : x.text)}`); };
  const okay = (a) => !!a && !a.blocked && a.legal;

  /* ---------- room to stand (9.31) ---------- */
  const most = (h) => { const n = (REF.terrain[E.map.groundAt(h)] || {}).stack; return n == null ? Infinity : n; }, topsAt = (g, h) => Object.values(g.units).filter((u) => isTop(g, u) && normHex(u.hex) === h);
  /** Stacking Points still free in a hex, and how many companies on their own may still join it. */
  const roomAt = (s, h, more = []) => { const g = G(s), l = topsAt(g, h); return most(h) - E.stackIn(g, h, [...l, ...more.filter((u) => !l.includes(u))]); };
  /** Of these hexes the first with room for so many Stacking Points, else the one with the most room. */
  const roomiest = (s, hexes, sp, used = {}) => { const free = (h) => roomAt(s, h) - (used[h] || 0), h = hexes.find((x) => free(x) >= sp) || [...hexes].sort((a, b) => free(b) - free(a))[0]; used[h] = (used[h] || 0) + sp; return h; };
  /** Where too much stands, units that wait (or, in the Truck Convoy Phase, points) go to the nearest hex with room. Cairo and Benghazi keep some room free, as new points arrive there. */
  function* spread(s, points) {
    for (const h of new Set(Object.values(G(s).units).filter((u) => isTop(G(s), u)).map((u) => normHex(u.hex)))) {
      const spare = !points ? 0 : s === "cw" && CAIRO.includes(h) ? 5 : s === "ax" && h === "A4827" ? 2 : 0; if (!validHex(h) || roomAt(s, h) >= spare) continue; const z = P.zoc(s), held = new Set(P.ref.hold || []), busy = (u) => E.membersOf(G(s), u.id).some((x) => x.flags.working && !x.stage.train || x.stage.teach), still = (u) => E.membersOf(G(s), u.id).some((x) => x.flags.working || x.stage.train || x.train || x.stage.teach);
      const may = topsAt(G(s), h).filter((u) => (points ? u.rp : !u.rp) && !["convoy", "squad"].includes(u.cls) && !busy(u) && !spent(u) && !u.stage.moved && !u.stage.reserve && E.spOf(G(s), u) > 0);
      const go = may.filter((u) => !still(u)).sort((a, b) => held.has(s + b.id) - held.has(s + a.id) || E.spOf(G(s), b) - E.spOf(G(s), a));      // those on hold first: the others have things to do
      go.push(...may.filter(still).sort((a, b) => E.spOf(G(s), a) - E.spOf(G(s), b)));                 // who is in training only leaves when the hex is over its limit, and trains on in the next hex of Cairo if there is room
      for (const u of go) {
        if (roomAt(s, h) >= (still(u) ? 0 : spare)) break; yield; const school = E.membersOf(G(s), u.id).filter((x) => x.stage.train).map((x) => x.id), learns = still(u); if (school.length && !act(s, "stop training", (n) => E.stopTraining(n, school), { quiet: true })) continue; if (u.rp && u.cpaFor == null && !u.groups.some((x) => x.w)) { const b = Object.values(G(s).units).find((x) => x.nat === u.nat && x.cls === "infantry" && !x.rp && x.max && E.toeOf(x) > 0 && E.toeOf(x) < x.max); if (b) act(s, "points for a unit", (n) => E.assign(n, { from: u.id, to: b.id })); } const cpa = E.workCpa(G(s), u.id); if (!cpa) continue; const sp = E.spOf(G(s), u), found = E.map.search(G(s), { ids: [u.id], from: h, avoid: [...z.hold, ...z.zoc], limits: [cpa], crowded: P.crowded(s, [u.id]) }), to = [...found].filter(([x, y]) => y.n && (learns || !(points && CAIRO.includes(x))) && roomAt(s, x) >= sp).sort((a, b) => (learns ? CAIRO.includes(b[0]) - CAIRO.includes(a[0]) : 0) || a[1].cp - b[1].cp).slice(0, 3); let ok = false;
        for (const [x] of to) { const steps = []; for (let k = x; k !== h; k = found.get(k).from) steps.unshift({ ...found.get(k).step, zoc: false }); const plan = { ...E.newPlan([u.id]), startTerrain: E.map.groundAt(h), steps: E.map.joined(steps) }, r = E.planMove(G(s), plan); if (r && r.legal && (yield* P.moving(s, "units make room", plan, { quiet: true }))) { ok = true; break; } }
        if (!ok) P.count("no room near by");
      }
    }
  }

  /* ---------- units whose strength is not printed ---------- */
  const LIKE = '64th "Catanzaro" Division (Semi-motorized)|', KIN = [[/Div HQ/, /Div HQ/], [/Regt HQ/, /Regt HQ/], [/Infantry Bn/, /^I\/\d+|^I\/|I Bn|^I\b.*Bn/], [/Machinegun/, /MG|Machine/i], [/Anti-tank/, /Anti-?tank/i], [/Artillery/, /Artillery|Arty/i], [/Engineer/, /Engineer/], [/Bersaglieri/, /MG|Machine/i]];
  const model = (name) => { const row = KIN.find(([a]) => a.test(name)); if (!row) return null; return Object.entries(REF.units).find(([k, u]) => k.startsWith(LIKE) && row[1].test(u.name) && (!/Infantry Bn/.test(name) || u.max === 7)) || null; };
  function fill(n, u) {
    const tank = /\((L|M)\) Tank/.exec(u.name); if (tank) { const w = tank[1] === "L" ? "it|CV33 (L3/35)" : n.gt < 17 ? "it|M11/39" : "it|M13/40"; if (REF.weapons[w]) u.groups = [{ w, toe: 6 }]; u.fuel = E.tankCapacity(u, n.rulings); return; }
    const m = model(u.name); if (!m) return; const y = E.makeUnit(m[0], "x"); for (const k of ["code", "cls", "mob", "max", "morale", "sp", "eng"]) u[k] = y[k]; u.groups = y.groups; u.fuel = E.tankCapacity(u, n.rulings);
  }
  const bare = (u) => u.gap && !u.groups.length;
  const standIn = (s) => { if (E.blankUnits && E.blankUnits(G(s)).length) { act(s, "missing ratings", (g) => E.standIn(g)); check("units without printed strength", !E.blankUnits(G(s)).length, "Some still have none"); } };
  M.setup = (s) => { standIn(s); if (Object.values(G(s).units).some(bare)) P.byHand(s, "Strength of units without printed figures", (n) => { for (const u of Object.values(n.units)) if (bare(u)) fill(n, u); }); };

  /* ---------- arrivals ---------- */
  function addUnits(s, keys, place) {
    if (!keys.length) return []; const was = new Set(Object.keys(G(s).units)), at = new Map(); for (const k of keys) { const p = s === "ax" ? "Tripoli" : place(k); at.set(p, [...(at.get(p) || []), k]); }
    for (const [p, list] of at) act(s, "units arrive", (g) => E.arrive(g, { keys: list, at: validHex(p) || p === "Tripoli" ? p : "", schooled: s === "ax" })); const got = Object.keys(G(s).units).filter((id) => !was.has(id)); check("units arrive", got.length === keys.length, `${got.length} of ${keys.length} were added`); P.count("units arrived", got.length);
    standIn(s); if (!P.solo && Object.values(G(s).units).some(bare)) P.byHand(s, "Strength of units without printed figures", (n) => { for (const u of Object.values(n.units)) if (bare(u)) { fill(n, u); u.fuel = E.tankCapacity(u, n.rulings); } }); return got;
  }
  const detach = (s, id) => { if ((G(s).units[id] || {}).parent) act(s, "a unit is detached", (g) => E.detach(g, { id })); };
  function attachLoose(s) {
    const g = G(s), by = {}; let k = 0; for (const u of Object.values(g.units)) if (u.ref) by[u.ref] = u;
    for (const u of Object.values(g.units)) {
      if (k >= 4 || u.parent || !u.ref || u.trip || u.flags.working || E.needsTraining(u) || u.stage.moved) continue; const h = by[E.parentRef(u.ref, g.gt, g.ops) || ""]; if (!h || h.id === u.id || h.trip || h.flags.working || spent(h) > 3 || E.campOf(g, h) !== E.campOf(g, u) || !E.campOf(g, u)) continue;
      if (E.topOf(g, h).id !== h.id && (E.topOf(g, h).trip || E.topOf(g, h).flags.working)) continue; k++; act(s, "a unit is attached", (n) => E.attach(n, { id: u.id, hq: h.id }));
    }
  }
  const dropHq = (s, id) => { const g = G(s), u = g.units[id], h = hexOf(g, u); if (SUPPLIES.some((k) => u.cargo[k] > 0)) act(s, "a headquarters unloads", (n) => E.transfer(n, { id, hex: h, dir: "unload", free: true, amounts: { ...u.cargo } })); if (E.truckTotal(u)) act(s, "trucks of a disbanded headquarters", (n) => { const c = Object.values(n.units).filter((x) => x.id !== id && !x.rp && x.cls !== "squad" && hexOf(n, x) === h && !spent(x)).sort((x, y) => (y.parent === id) - (x.parent === id))[0]; return E.reassign(n, { from: id, to: c ? c.id : "new", trucks: { ...u.trucks }, cargo: {} }); }); act(s, "a headquarters is disbanded", (n) => E.disband(n, id)); };
  const byName = (s, name) => Object.values(G(s).units).find((u) => u.name === name);
  function events(s) {
    const g = G(s), t = E.stageKey(g);
    if (s === "cw" && t === "21/3") { const u = Object.values(g.units).find((x) => /Selby/.test(x.name)); if (u) dropHq(s, u.id); }
    if (s === "cw" && t === "51/1") swap(s, "3rd Armored Bde HQ", "32nd Army Tank Bde HQ"); if (s === "ax" && t === "58/2") swap(s, "5th Light Panzer Div HQ", "21st Panzer Div HQ");
  }
  function swap(s, was, now) { const a = byName(s, was), b = byName(s, now); if (a && b) act(s, "a headquarters is exchanged", (g) => E.exchangeHq(g, { from: a.id, to: b.id })); }
  function arrive(s) {
    const g = G(s), k = E.stageKey(g), off = new Set(E.goneOf(g).list.flatMap((x) => Object.values(x.units).map((u) => u.ref))), skip = new Set(E.goneOf(g).skip), late = E.missed(g), keys = [...new Set([...E.arriving(g, k), ...late])].filter((x) => !off.has(x) && !skip.has(x)), sheets = {}, used = {};
    if (late.length) P.note("due", "arrivals", `Late: ${late.join(", ")}`);
    const plan = E.arriving(g, k).filter((x) => off.has(x) || skip.has(x)); if (plan.length) P.note("check", "arrivals", "The turn page counts units as arriving that are off the map or set aside", plan.join(", "));
    const place = (x) => { if (s === "ax") return "Tripoli"; if (/Special Service/.test(x + REF.units[x].name)) return "E3613"; if (/Special Air/.test(REF.units[x].name)) return "E1829"; const t = REF.units[x].sheet; if (!sheets[t]) sheets[t] = roomiest(s, CAIRO, sum(keys.filter((y) => REF.units[y].sheet === t), (y) => REF.units[y].sp || 0), used); const need = sum(keys.filter((y) => REF.units[y].sheet === t), (y) => REF.units[y].sp || 0), h = sheets[t]; if (roomAt(s, h) >= need) return h; used[h] -= REF.units[x].sp || 0; return roomiest(s, CAIRO, REF.units[x].sp || 0, used); };
    const ids = addUnits(s, keys, place);
    if (keys.length) check("arrivals", !E.arriving(G(s), k).filter((x) => !off.has(x) && !skip.has(x)).length, "Units still count as arriving after they were added");
    for (const r of E.truckRows(G(s))) {
      const n = G(s), arrived = ids.map((i) => n.units[i]).filter(Boolean), head = arrived.filter((u) => E.isCombat(u) || u.hq).sort((a, b) => !!b.hq - !!a.hq || E.membersOf(n, b.id).length - E.membersOf(n, a.id).length)[0], want = E.trucksIn(r.trucks);
      const parts = (r.trucks || "").split(";").map(E.trucksIn), all = Object.fromEntries(TRUCKS.map((t) => [t, sum(parts, (p) => p[t])])); check("trucks with arrivals", TRUCKS.every((t) => all[t] === want[t]), `The schedule lists ${r.trucks}, the app reads ${TRUCKS.map((t) => `${want[t]} ${t}`).join(", ")}`);
      const u = head || Object.values(n.units).find((x) => (s === "ax" ? E.campOf(n, x) === "Tripoli" : CAIRO.includes(hexOf(n, x))) && (x.cls === "convoy" || x.hq)); if (!u) { const k0 = Object.keys(n.units).length; act(s, "trucks arrive as a new convoy", (x) => E.giveTrucks(x, { key: E.rowKey(r), id: "new" })); check("trucks with arrivals", Object.keys(G(s).units).length === k0 + 1, "No convoy was made"); continue; }
      const had = { ...u.trucks }; if (act(s, "trucks arrive", (x) => E.giveTrucks(x, { key: E.rowKey(r), id: u.id }))) check("trucks with arrivals", TRUCKS.every((t) => G(s).units[u.id].trucks[t] === had[t] + want[t]), "Not all trucks were added");
    }
    if (s === "ax" && ids.length) benghazi(ids);
  }
  function benghazi(ids) {
    if (P.solo) return;                                                                    // the enemy would have to say where he stands (20.15)
    const g = G("ax"), limit = P.at("D3714"), clear = ![...P.fighters("cw").keys()].some((h) => P.at(h) >= 0 && P.at(h) <= limit) && !P.fighters("cw").has("D3714"), u = ids.map((i) => g.units[i]).find((x) => x && isTop(g, x) && E.membersOf(g, x.id).length === 1 && E.isCombat(x) && E.spOf(g, x) <= 1 && E.truckTotal(x) <= 10);
    if (!u || !clear || E.portNow(g, "Benghazi").held !== "ax" || E.portNow(g, "Benghazi").level < 3) return; act("ax", "land at Benghazi", (x) => E.toBenghazi(x, { ids: [u.id], clear }));
  }

  /* ---------- withdrawals and returns: which units the schedule means ---------- */
  const OUT = { "13/3": [["5th Indian Bde HQ"]], "14/3": [["7th Indian Bde HQ"]], "15/2": [["4th Indian Div HQ"], ["5th Indian Bde HQ", "7th Indian Bde HQ"]], "23/3": [["1st Armored Bde HQ"]], "25/1": [["4th New Zealand Bde HQ"]], "25/2": [["2nd New Zealand Div HQ"], ["4th New Zealand Bde HQ", "5th New Zealand Bde HQ", "4th NZ Field Artillery Regt", "6th NZ Field Artillery Regt"]], "26/1": [["16th Aus Infantry Bde HQ"]], "27/2": [["6th Australian Div HQ"], ["16th Aus Infantry Bde HQ", "17th Aus Infantry Bde HQ"]], "28/2": [["17th Aus Infantry Bde HQ"]],
    "36/1": [["5th Indian Bde HQ"]], "36/3": [["!70th Infantry Div HQ", "16th Infantry Bde HQ"]], "38/2": [["1st Essex", "1st Durham Light Inf"]], "40/1": [["14th Infantry Bde HQ"]], "44/2": [["150th Infantry Bde HQ"]], "46/1": [["18th Aus Infantry Bde HQ"]], "46/3": [["5th Indian Division HQ"], ["10th Indian Bde HQ", "29th Indian Bde HQ"]], "49/2": [["9th Australian Div HQ"], ["20th Australian Inf Bde HQ", "26th Australian Inf Bde HQ"]], "50/1": [["10th Indian Bde HQ"]], "53/2": [["26th Australian Inf Bde HQ"]], "54/2": [["20th Australian Inf Bde HQ"]], "63/1": [["Polish Brigade HQ"]], "64/2": [["!32nd Army Tank Bde HQ"]], "67/1": [["!7th Armored Bde HQ"]], "70/2": [["70th Infantry Div HQ"], ["16th Infantry Bde HQ"]], "72/2": [["2nd New Zealand Div HQ"]], "73/1": [["16th Infantry Bde HQ"]], "75/1": [["7th Indian Bde HQ"]], "88/1": [["3rd Indian Motor Bde HQ"]], "93/2": [["25th Indian Bde Group HQ", "42nd Royal Tank Regt", "44th Royal Tank Regt"]], "97/2": [["22nd Guards Bde HQ", "any three"]], "100/2": [["9th Indian Bde HQ"]], "108/1": [["9th Australian Div HQ"]], "110/1": [["!10th Armored Div HQ"]], "110/3": [["9th Armored Bde HQ"]] };
  const BACK = { "28/3": [["4th Indian Div HQ"], ["7th Indian Bde HQ", "11th Indian Bde HQ"]], "30/1": [["11th Indian Bde HQ"]], "30/2": [["7th Indian Bde HQ"]], "31/1": [["6th New Zealand Bde HQ"], []], "31/1b": [["1st Armored Bde HQ"]], "35/1": [["2nd New Zealand Div HQ"]], "50/2": [["16th Infantry Bde HQ"]], "51/3": [["1st Essex", "1st Durham Light Inf"]], "54/1": [["14th Infantry Bde HQ"]], "58/3": [["150th Infantry Bde HQ"]], "73/1": [["10th Indian Bde HQ", "28th Field Artillery Regt"]], "75/3": [["!5th Indian Division HQ", "9th Indian Bde HQ", "144th Field Artillery Regt"]], "76/2": [["!32nd Army Tank Bde HQ"]], "85/2": [["2nd New Zealand Div HQ"]], "86/3": [["9th Australian Div HQ"]], "99/1": [["42nd Royal Tank Regt", "44th Royal Tank Regt"]] };
  const above = (k) => { const out = []; for (let p = k; p && !out.includes(p); p = REF.units[p].parent) out.push(p); return out; };
  /** Reference keys of a row of these tables. */
  function keysOf([list, less = []]) {
    const no = new Set(less.map((x) => names[x])), out = []; for (const x of list) { if (x === "any three") continue; const k = names[x.replace("!", "")]; if (!k) { P.note("check", "withdrawals", `My table names no unit: ${x}`); continue; } if (x[0] === "!") out.push(k); else for (const y of Object.keys(REF.units)) { const up = above(y); if (up.includes(k) && !up.some((z) => no.has(z))) out.push(y); } } return out;
  }
  function choose(x) {
    const g = G("cw"), row = OUT[`${x.s.gt}/${x.s.ops}`]; if (!row) { P.note("check", "withdrawals", `My table has no row for ${x.key}`); return; }
    const keys = new Set(keysOf(row)), list = Object.values(g.units).filter((u) => keys.has(u.ref) && !u.rp); if (row[0].includes("any three")) list.push(...Object.values(g.units).filter((u) => u.cls === "infantry" && !u.hq && !u.rp && u.max >= 5 && E.toeOf(u) >= 0.75 * u.max && [...CAIRO, ...ALEX].includes(hexOf(g, u))).slice(0, 3)); if (!list.length) return;
    const ids = new Set(idsOf(list)); for (const u of list) for (const m of E.childrenOf(g, u.id)) if (!ids.has(m.id)) detach("cw", m.id); if (list.length !== keys.size && !row[0].includes("any three")) P.count("withdrawal with units missing", 1);
    act("cw", "choose who withdraws", (n) => E.setPicks(n, x.key, [...ids]));
  }
  const isRR = (u) => /RR Construction/.test(u.name);
  const setHold = () => { const r = ref(); if (P.solo) r.rr = idsOf(Object.values(G("cw") ? G("cw").units : {}).filter(isRR)); r.recall = r.recall || []; P.ref.recall = r.recall; const teach = P.solo ? Object.values(G(P.solo).units).filter((u) => u.stage.teach).map((u) => `${P.solo}${E.topOf(G(P.solo), u).id}`) : [], mine = new Set(r.held || []), now = [...new Set([...teach, ...Object.values(P.ref.teach || {}).map((id) => `cw${id}`), ...r.crews, ...(r.still || []), ...(r.rr || []).map((id) => `cw${id}`), ...r.recall.filter((id) => G("cw").units[id] && [...CAIRO, ...ALEX].includes(hexOf(G("cw"), G("cw").units[id]))).map((id) => `cw${id}`)])]; P.ref.hold = [...new Set([...(P.ref.hold || []).filter((x) => !mine.has(x)), ...now])]; r.held = now; };
  function withdraw(last) {
    const list = E.withdrawals(G("cw"), 9); ref().recall = []; if (!last) carts(list);
    for (const x of list) {
      if (!x.ids.length && x.left <= 24 && x.left >= 0) choose(x); const y = E.withdrawals(G("cw"), 9).find((z) => z.key === x.key); if (!y) continue;
      if (!y.ids.length) { if (P.solo) continue; if (y.left <= 0 && last) act("cw", "withdrawal without units is set aside", (g) => E.setAside(g, [y.key])); continue; }
      ref().recall.push(...y.ids); if (y.left > 0) continue; if (!last) lorries(y); const z = E.withdrawals(G("cw"), 5).find((w) => w.key === y.key), a = E.sendAway(G("cw"), y.key);
      if (okay(a)) { act("cw", "withdraw", (g) => E.sendAway(g, y.key)); check("withdrawals", !z.ids.some((id) => G("cw").units[id]), "Withdrawn units are still on the map"); } else if (last) { whyNot("withdraw", a); if (act("cw", "withdrawal missed, units eliminated", (g) => E.sendAway(g, y.key, { lost: true })) && P.solo) P.left(`These units could not leave on their date and are out of the game. Take them off the board: ${z.units.filter((u) => !G("cw").units[u.id]).map((u) => u.name).join(", ")}. [20.83]`); }
    }
    setHold();
  }
  /** Empty trucks wait in Alexandria for the units that leave soon. */
  function carts(list) {
    const need = sum(list.filter((x) => x.left <= 9 && x.ids.length), (x) => Math.max(0, x.least - x.trucks)); P.ref.carts = (P.ref.carts || []).filter((id) => need > 0 && G("cw").units[id]); let have = sum(P.ref.carts, (id) => E.truckTotal(G("cw").units[id]));
    for (const c of P.haulers("cw").filter((c) => !P.ref.carts.includes(c.id) && c.trucks.medium >= 5).sort((a, b) => P.dist(hexOf(G("cw"), a), ALEX[0]) - P.dist(hexOf(G("cw"), b), ALEX[0]))) { if (have >= need) break; P.ref.carts.push(c.id); have += E.truckTotal(c); }
  }
  function* cartsMove() { for (const id of P.ref.carts || []) { const g = G("cw"), u = g.units[id]; if (u && !spent(u) && !ALEX.includes(hexOf(g, u))) yield* P.marching("cw", "trucks go to units that leave", [id], ALEX[0], { convoy: true, quiet: true, cp: E.workCpa(g, id) || 0 }); } }
  /** Truck Points for units that leave: the schedule says how many must go along. */
  function lorries(x) {
    let need = x.least - x.trucks; if (need <= 0) return; const g = G("cw"), out = new Set(idsOf(x.units)), here = x.units.filter((u) => u.hq || E.isCombat(u)); for (const u of here.slice(0, 6)) for (const c of Object.values(g.units).filter((c) => !out.has(c.id) && c.trucks.medium >= 1 && c.cls !== "squad" && c.coh > -5 && hexOf(g, c) === hexOf(g, u)).sort((a, b) => b.trucks.medium - a.trucks.medium).slice(0, 8)) { if (need <= 0) return; const n = Math.min(Math.ceil(need), Math.floor((G("cw").units[c.id] || c).trucks.medium)); if (n < 1) continue; const x = G("cw").units[c.id], full = E.reassign(G("cw"), { from: c.id, to: u.id, trucks: { medium: n } }).issues.some((i) => /Unload first/.test(i.text)); if (full) act("cw", "trucks unload before they change hands", (y) => E.transfer(y, { id: c.id, hex: hexOf(g, c), dir: "unload", free: true, amounts: { ...x.cargo } }), { quiet: true }); const a = E.reassign(G("cw"), { from: c.id, to: u.id, trucks: { medium: n } }); if (okay(a) && act("cw", "trucks for units that leave", () => a)) need -= n; else whyNot("trucks for units that leave", a); }
  }
  function comeBack() {
    for (const r of E.returns(G("cw"), 0)) {
      const g = G("cw"), t = `${r.gt}/${r.ops}`, row = t === "31/1" && /1st Armored/.test(r.text) ? BACK["31/1b"] : BACK[t]; if (!row) { P.note("check", "returns", `My table has no row for ${t}`); continue; }
      const keys = new Set(keysOf(row)), ids = E.absent(g).filter((x) => keys.has(x.u.ref)).map((x) => x.u.id); if (!ids.length) { P.count("return with nobody left"); continue; } const have = Object.keys(g.units).length;
      if (act("cw", "units return", (n) => E.bringBack(n, { ids, hex: roomiest("cw", [...CAIRO, ...ALEX], sum(E.absent(g).filter((x) => ids.includes(x.u.id)), (x) => x.u.sp || 0)), full: !/only/.test(r.text), key: E.rowKey(r) }))) { check("returns", Object.keys(G("cw").units).length === have + ids.length, "Not all units came back"); weak(r, ids); }
    }
  }
  /** Special strengths of the schedule are set by hand afterwards, as the app says. */
  function weak(r, ids) { const two = /two TOE|only 2 TOE/.test(r.text), scorpion = /10 TOE Strength Points of Scorpion/.test(r.text); if (!two && !scorpion) return; P.byHand("cw", "Strengths of the schedule", (n) => { for (const id of ids) { const u = n.units[id], was = E.oneFire(u); if (two && u.cls === "infantry" && u.groups.length) u.groups = [{ w: null, toe: 2 }]; if (scorpion) u.groups = [{ w: "cw|Scorpion", toe: 10 }]; u.fuel = E.tankCapacity(u, n.rulings); E.dropAmmo(u, was, []); } }); }
  function byChoice() {
    const g = G("cw"); if (g.gt % 25 === 10 && g.ops === 2) { const ids = Object.values(g.units).filter((u) => isTop(g, u) && !E.mayLeave(g, u) && !E.childrenOf(g, u.id).length && !u.flags.working).slice(0, 2).map((u) => u.id); if (ids.length) { const v = E.volPoints(g); if (act("cw", "withdraw by choice", (n) => E.leaveByChoice(n, ids))) check("voluntary withdrawals", E.volPoints(G("cw")) === v, "Points before any Game-Turn passed"); } }
    if (g.gt % 25 === 20 && g.ops === 2) { const x = E.absent(g).filter((y) => y.from.vol).slice(0, 1); if (x.length) { const v = E.volPoints(g); if (act("cw", "units return by choice", (n) => E.bringBack(n, { ids: [x[0].u.id], hex: "E1829" }))) check("voluntary withdrawals", Math.abs(E.volPoints(G("cw")) - (v - 2)) < 1e-9, `Return should cost 2 points: ${v} to ${E.volPoints(G("cw"))}`); } }
  }

  /* ---------- orders and production ---------- */
  function orders(s) {
    const g = G(s); if (g.ops !== 1) return; const items = E.itemsOf(g);
    if (s === "cw") {
      if (!E.monthStarts(g.gt)) return; const from = E.nextMonth(g.gt), to = Math.min(111, E.nextMonth(from) - 1);
      for (let gt = Math.max(7, from); gt <= to; gt++) { act(s, "roll production", (n) => E.rollProduction(n, { gt, light: P.d6(), medium: P.d6(), heavy: P.d6(), inf1: P.d6(), inf2: P.d6() })); buy(s, gt, items, 6); } return;
    }
    if (g.gt + 2 <= 111) buy(s, g.gt + 2, items, 7);
  }
  function buy(s, gt, items, most) {
    const g = G(s), open = items.map(([k, x]) => [k, x, E.poolLeft(g, k, E.columnGt(g, gt, false, x.delay))]).filter(([, x, p]) => p.open && p.now >= 1 && (s === "cw" || x.delay <= 2)), start = gt % Math.max(1, open.length), list = [...open.slice(start), ...open.slice(0, start)].slice(0, most);
    for (const [k, x, p] of list) { const n = Math.max(1, Math.min(Math.floor(p.now), x.cat === "infantry" ? 10 : x.truck ? 12 : 3)); if (act(s, "order replacements", (y) => E.planItem(y, { item: k, n, gt }))) { const q = E.poolLeft(G(s), k, E.columnGt(G(s), gt, false, x.delay)); if (Number.isFinite(p.all)) check("replacement pool", q.all <= p.all - n + 1e-6 || q.all >= p.all, `${k}: ${p.all} left, ${n} ordered, ${q.all} left`); } }
    if (list.length && once(`${s} drop`)) { const [k, x] = list[0], id = (E.replacements(G(s)).plans.filter((p) => p.item === k && p.gt === gt).pop() || {}).id, l = E.poolLeft(G(s), k, E.columnGt(G(s), gt, false, x.delay)); if (id) { act(s, "cancel an order", (y) => E.dropPlan(y, id)); check("replacement pool", E.poolLeft(G(s), k, E.columnGt(G(s), gt, false, x.delay)).now >= l.now, "Cancelled points did not return"); } act(s, "points used before", (y) => E.setBefore(y, k, 0)); }
  }
  function receive(s) {
    const g = G(s), plans = E.arrivingPlans(g), sug = E.suggestArrivals(g), item = (p) => REF.production.items[p.item]; for (const x of E.extras(g)) act(s, "extra convoy", (n) => E.receiveExtra(n, { name: x.name, where: "E3613" }));
    const go = (where, all) => { if (where === "E1829") { const by = {}, used = {}; for (const p of all.filter((q) => sug[q.id] > 0)) { const h = roomiest(s, item(p).truck ? CAIRO : [...CAIRO, ...ALEX], item(p).truck ? 0 : Math.ceil(sug[p.id] / 5), used); (by[h] = by[h] || []).push(p); } for (const [h, l] of Object.entries(by)) send(h, l); } else send(where, all); }, send = (where, list) => { const amounts = Object.fromEntries(list.filter((p) => sug[p.id] > 0).map((p) => [p.id, sug[p.id]])); if (Object.keys(amounts).length) { const n = sum(Object.values(amounts), (x) => x); if (act(s, "replacements arrive", (x) => E.receive(x, { where, amounts }))) P.count("replacement points", n); } };
    if (s === "ax") { go("Tripoli", plans.filter((p) => item(p).delay)); go("Tunis", plans.filter((p) => !item(p).delay)); if (!P.solo) for (const u of Object.values(G(s).units).filter((x) => x.camp === "Tunis" && x.rp && !x.trip)) act(s, "points go to Tripoli", (n) => E.toTripoli(n, u.id)); return; }
    const truck = E.replacements(g).plans.filter((p) => item(p).truck && p.gt === g.gt), all = sum(truck, (p) => p.n), here = g.gt % 4 === 0 && !truck.some((q) => q.alex) ? truck.find((p) => sug[p.id] > 0 && sug[p.id] <= Math.floor(all / 4)) : null;
    const men = plans.filter((p) => item(p).cat === "infantry" && p.gt === g.gt && g.gt >= 19 && g.gt <= 27 && !E.replacements(g).plans.some((q) => q.gt === p.gt && q.city === "Cairo")), alex = [...(here ? [here.id] : []), ...idsOf(men)]; if (alex.length) go("E3613", plans.filter((p) => alex.includes(p.id))); go("E1829", plans.filter((p) => !alex.includes(p.id)));
  }

  /* ---------- training, joining, upgrading ---------- */
  /** An infantry and a tank battalion stay in Cairo as instructors (17.35). */
  function teachers() {
    const g = G("cw"), t = (P.ref.teach = P.ref.teach || {}), at = CAIRO[0], fit = (u, k) => u && u.cls === k && !u.rp && !u.hq && !E.needsTraining(u) && u.max && E.toeOf(u) >= Math.ceil(u.max / 3) && (u.code ? !E.codeOf(u).company : !/Coy|Company/i.test(u.name)) && !(P.ref.recall || []).includes(u.id);
    for (const k of ["infantry", "tank"]) {
      if (!Object.values(g.units).some((u) => u.rp && u.train && (k === "tank") === (u.cls === "tank"))) { delete t[k]; continue; }
      if (!fit(G("cw").units[t[k]], k)) { const l = Object.values(G("cw").units).filter((u) => fit(u, k) && !u.flags.working && !spent(u) && validHex(hexOf(G("cw"), u))).sort((a, b) => P.dist(hexOf(g, a), at) - P.dist(hexOf(g, b), at)); if (!l.length) { delete t[k]; P.count(`no ${k} battalion can teach`); continue; } t[k] = l[0].id; }
      const u = G("cw").units[t[k]]; if (P.solo) { if (hexOf(G("cw"), u) !== at) delete t[k]; continue; } if (hexOf(G("cw"), u) !== at && u.parent) detach("cw", u.id); if (hexOf(G("cw"), G("cw").units[t[k]]) !== at) P.march("cw", "instructors go to Cairo", [t[k]], at, { quiet: true, breakOff: P.zoc("cw").zoc.has(hexOf(G("cw"), u)) ? "contact" : "none" });
    }
  }
  /** Units that wait in a training area without an instructor are sent the nearest battalion that can teach them (17.35). */
  function* tutors(s) {
    if (s !== "cw") return; const t = (P.ref.teach = P.ref.teach || {}), z = P.zoc(s).zoc, wait = new Map(); for (const u of E.replaceDue(G(s)).alone) { const h = hexOf(G(s), u); if (validHex(h) && [...CAIRO, ...ALEX].includes(h) && !z.has(h)) wait.set(h, [...(wait.get(h) || []), u]); }
    for (const k of Object.keys(t)) if (/^at /.test(k) && !wait.has(k.slice(3))) delete t[k];
    for (const [h, list] of wait) {
      const tank = list.every((u) => u.cls === "tank" || u.groups.some((x) => x.w && x.toe > 0 && REF.weapons[x.w].cat === "tank")), key = `at ${h}`, fit = (u) => u && u.cls === (tank ? "tank" : "infantry") && !u.rp && !u.hq && E.isCombat(u) && !E.needsTraining(u) && u.max && E.toeOf(u) >= Math.ceil(u.max / 3) && (u.code ? !E.codeOf(u).company : !/Coy|Company/i.test(u.name)) && !u.flags.working && !u.stage.teach && !(P.ref.recall || []).includes(u.id);
      if (!fit(G(s).units[t[key]])) { const near = Object.values(G(s).units).filter((u) => fit(u) && !spent(u) && !Object.values(t).includes(u.id) && validHex(hexOf(G(s), u)) && !z.has(hexOf(G(s), u)) && P.dist(hexOf(G(s), u), h) <= 40 && !(P.ref.hold || []).includes(`${s}${E.topOf(G(s), u).id}`)).sort((a, b) => P.dist(hexOf(G(s), a), h) - P.dist(hexOf(G(s), b), h))[0]; if (!near) continue; t[key] = near.id; }
      const u = G(s).units[t[key]]; if (hexOf(G(s), u) === h) continue; if (u.parent && !act(s, "an instructor is released", (n) => E.detach(n, { id: u.id }), { quiet: true })) { delete t[key]; continue; } yield* P.marching(s, "an instructor goes to a training area", [u.id], h, { shy: true, quiet: true }); yield;
    }
  }
  function train(s) {
    if (s === "cw") teachers();
    const g = G(s), idle = E.replaceDue(g).idle, rp = idle.filter((u) => u.rp), learn = new Set(idsOf(idle)), all = idle.filter((u) => !u.rp && (isTop(g, u) || (P.solo && learn.has(E.topOf(g, u).id)))).sort((a, b) => (b.school || 0) - (a.school || 0)), men = P.solo ? all : all.slice(0, 8);      // a headquarters in training holds its battalions back, so they train with it
    if (rp.length) act(s, "train points", (n) => E.train(n, idsOf(rp.slice(0, 80)))); if (men.length) act(s, "train units", (n) => E.train(n, idsOf(men)));
    if (rp[0] && once(`${s} stop`)) { act(s, "stop training", (n) => E.stopTraining(n, [rp[0].id])); check("training", !G(s).units[rp[0].id].stage.train, "Training did not stop"); act(s, "train points", (n) => E.train(n, [rp[0].id])); }
    if (!P.solo && g.gt % 10 === 5 && g.ops === 1) { const u = Object.values(G(s).units).find((x) => x.rp && x.groups.some((y) => y.toe >= 6)); if (u) { const i = u.groups.findIndex((y) => y.toe >= 6), all = E.toeOf(u), had = Object.keys(G(s).units).length; if (act(s, "split points", (n) => E.splitPoints(n, { from: u.id, group: i, n: 3 }))) check("split points", Object.keys(G(s).units).length === had + 1 && E.toeOf(G(s).units[u.id]) === all - 3, "Points were lost in the split"); } }
    const c = s === "cw" && Object.values(G(s).units).find((u) => /Special Service|Special Air/.test(u.name) && ALEX.concat(CAIRO).includes(hexOf(G(s), u)));
    if (c && !Object.values(G(s).units).some((u) => u.commando === c.id || (u.train && u.train.need === 12))) {
      const u = Object.values(G(s).units).find((x) => x.rp && x.cls === "infantry" && x.train && E.toeOf(x) >= 3 && hexOf(G(s), x) === hexOf(G(s), c)); if (u) { let id = u.id; if (E.toeOf(u) > 3 && act(s, "split points", (n) => E.splitPoints(n, { from: u.id, group: 0, n: 3 }))) id = `u${G(s).seq}`; act(s, "points for a unit", (n) => E.assign(n, { from: id, to: c.id })); act(s, "commando training", (n) => E.commando(n, id, true)); }
    }
  }
  /** In the Long Retreat the Axis points stay in Tripoli (63.47). A quarter may leave in Game-Turns 106 and 108 if the towns still hold; the computer leaves them there. */
  const penned = (s, u) => s === "ax" && u.rp && G(s).scenario === "long-retreat" && !validHex(normHex(u.hex));
  /** Points that are ready join units in the same place that lack strength. */
  function join(s) {
    let k = 0; const ready = () => E.replaceDue(G(s)).ready.filter((a) => !penned(s, a)); for (const a0 of ready()) {
      if (k >= 40) break; const wants = new Set(ref().recall || []);
      for (let i = 0; i < 3 && k < 40; i++) {
        const g = G(s), a = g.units[a0.id]; if (!a) break; const at = E.campOf(g, a), near = Object.values(g.units).filter((u) => !u.rp && !["convoy", "squad"].includes(u.cls) && !u.flags.working && E.campOf(g, u) === at && !(E.topOf(g, u).trip)); let hit = null;
        for (const [gi, x] of a.groups.entries()) {
          const w = x.w, cat = w ? REF.weapons[w].cat : a.cls; for (const b of near.sort((p, q) => wants.has(q.id) - wants.has(p.id))) {
            const most = E.mostToe(b, w); if (!E.takes(b, cat, w, a.code) || most == null || E.toeOf(b) <= 0) continue; const room = Math.floor(most - E.ownStrength(b)); if (room < 1 || (cat === "recce" && !(REF.codes[b.code] || {}).armored)) continue;
            const r = cat === "infantry" ? E.infantryRate(b) : { n: cat === "recce" && /Armou?red Car/i.test(E.codeOf(b).type || "") ? 2 : 1 }; if (!r.n || (/Commando/.test(r.why || "") && a.commando !== b.id)) continue; let gun = "", toe = Math.min(room, Math.floor(x.toe / r.n), 6);
            if (r.gun) { const y = ready().find((z) => z.id !== a.id && ["artillery", "anti_tank", "anti_air"].includes(z.cls) && E.campOf(g, z) === at && E.toeOf(z) >= 1); if (!y) continue; const j = y.groups.findIndex((z) => z.toe >= 1); gun = `${y.id}:${j}`; toe = Math.min(toe, y.groups[j].toe); }
            if (toe < 1) continue; const args = { from: a.id, to: b.id, group: gi, n: toe * r.n, two: r.n === 2, gun }, t = E.absorb(g, args); if (!okay(t)) { whyNot("join", t); continue; } hit = { args, toe, b, r }; break;
          } if (hit) break;
        }
        if (!hit) break; const was = E.toeOf(hit.b), cp = spent(hit.b); if (!act(s, `points join (${hit.r.why || a.cls})`, (n) => E.absorb(n, hit.args))) break; k++; const now = G(s).units[hit.b.id]; check("points join", E.toeOf(now) === was + hit.toe && spent(now) === cp + hit.toe / 2, `${hit.b.name}: ${was} and ${hit.toe} make ${E.toeOf(now)}, CP ${cp} to ${spent(now)} (19.68: 1 CP for 2 TOE)`);
      }
    }
  }
  const LIGHTS = ["cw|Stuart M3", "de|PzII", "it|M11/39", "it|L6/40", "it|Autoblinda 41 recce point (ID Code vv)"];
  function upgrade(s) {
    const g = G(s), kind = (u) => E.canUpgrade(u); let k = 0; if (g.gt < 39) return;
    for (const b of Object.values(g.units)) {
      const t = kind(b); if (!t || k >= 2 || b.flags.working || E.toeOf(b) <= 0 || (t === "infantry" && g.gt < 87)) continue; const at = E.campOf(g, b);
      const fit = (x) => (t === "infantry" ? x.cls === "infantry" && E.toeOf(x) >= E.ownStrength(b) : x.groups.some((y) => LIGHTS.includes(y.w))); for (const a of Object.values(G(s).units).filter((x) => x.rp && E.campOf(g, x) === at && fit(x))) { let done = false; for (const i of a.groups.keys()) { const x = E.upgrade(G(s), { from: a.id, group: i, to: b.id }); if (okay(x)) { act(s, `upgrade ${t}`, () => x); done = true; k++; check("upgrades", !E.canUpgrade(G(s).units[b.id]), "An upgraded unit can still be upgraded"); break; } whyNot(`upgrade ${t}`, x); } if (done) break; }
    }
  }
  /** Points for units farther forward go along the road in the Truck Convoy Phase, to the nearest unit that lacks them and that they can reach without entering an enemy Zone of Control. */
  function* forward(s) {
    let k = 0; const g = G(s), z = P.zoc(s), real = P.trueZoc(s), shut = [...new Set([...z.hold, ...z.zoc, ...real.hold, ...real.zoc])]; for (const a of E.replaceDue(g).ready) {
      if (k >= 25) break; const at = hexOf(g, a); if (!validHex(at) || spent(a)) continue; const w = (a.groups.find((x) => x.toe > 0) || {}).w, cat = w ? REF.weapons[w].cat : a.cls, lacks = (u) => !u.rp && E.isCombat(u) && validHex(hexOf(g, u)) && E.takes(u, cat, w, a.code) && u.max && E.toeOf(u) > 0 && E.ownStrength(u) < u.max - 1;
      const own = a.forId && g.units[a.forId], list = [...(own ? [own] : []), ...Object.values(g.units).filter((u) => u !== own && lacks(u)).sort((p, q) => P.dist(hexOf(g, p), at) - P.dist(hexOf(g, q), at))]; if (!list.length || hexOf(g, list[0]) === at) continue; k++; yield;
      const cpa = E.workCpa(G(s), a.id) || 0, avoid = shut.filter((h) => h !== at), found = E.map.search(G(s), { ids: [a.id], from: at, avoid, limits: [900] }), b = list.find((u) => hexOf(g, u) === at || found.has(hexOf(g, u))); if (!b) { P.count("no safe way for points"); continue; } const to = hexOf(g, b); if (to === at) continue;
      if (a.forId !== b.id) act(s, "points for a unit", (n) => E.assign(n, { from: a.id, to: b.id }));
      const way = []; for (let h = to; h !== at; h = found.get(h).from) way.unshift({ ...found.get(h).step, zoc: false }); let n = way.findIndex((x) => found.get(x.hex).cp > cpa), r = null; if (n < 0) n = way.length;
      for (let c = 0; n > 0 && c < 9 && !r; c++, n -= c > 4 ? Math.ceil(n / 3) : 1) { const plan = { ...E.newPlan([a.id]), startTerrain: E.map.groundAt(at), steps: E.map.joined(way.slice(0, n)) }, m = E.planMove(G(s), P.proper(s, plan)); if (m && m.legal) r = yield* P.moving(s, "points go forward", plan, { quiet: true }); }
      if (!r) P.count("points could not go forward");
    }
  }

  /* ---------- construction ---------- */
  const WANT = ["fort", "mine", "dummy", "shop", "landing", "airfield", "road", "pipe", "cutrail", "railfix", "clear", "strip", "alight", "rail", "cutpipe", "airfix", "shopfix", "basin", "basinfix"];
  function build(s) {
    const g = G(s), jobs = E.works(g).jobs, now = E.stageKey(g), z = P.zoc(s), r = ref();
    for (const j of jobs.filter((x) => x.at !== now)) { const crew = j.crew.filter((id) => G(s).units[id]); act(s, "resume work", (n) => E.resumeWork(n, j.n, crew, z.zoc.has(j.hex)), { quiet: true }) || P.solo || (whyNot("resume work", E.resumeWork(G(s), j.n, crew, z.zoc.has(j.hex))), P.count("work given up") , act(s, "give up work", (n) => E.stopWork(n, j.n, true))); }
    if (P.solo && P.construct) P.construct(z);
    if (!P.solo && E.works(G(s)).jobs.length < 4 && ["normal", "hot"].includes(g.weather.kind)) {
      const camps = [...P.camps(s)].filter(([, l]) => l.some((u) => u.cls === "engineer" || (u.eng && u.hq) || /Construction|Pioneer|Engineer/.test(u.name) || E.isCombat(u))).sort((a, b) => a[0].localeCompare(b[0])), did = (k) => P.stats[`start ${k}`] || 0; let k = 0;
      for (const kind of WANT.filter((x) => (s === "cw" || x !== "rail")).sort((a, b) => did(a) - did(b))) { if (k >= 1) break; for (const [hex, list] of camps) { if (site(s, kind, hex) && begin(s, kind, hex, list, z)) { k++; break; } } }
    }
    if (E.thirsty(G(s)).length) for (const j of E.thirsty(G(s))) act(s, "water for work", (n) => E.waterWork(n, j.n), { quiet: true });
    if (E.works(G(s)).jobs.length && once(`${s} halt`)) { const j = E.works(G(s)).jobs[0]; act(s, "halt work", (n) => E.stopWork(n, j.n)); act(s, "resume work", (n) => E.resumeWork(n, j.n, j.crew, z.zoc.has(j.hex))); }
    r.crews = r.crews.filter((x) => !x.startsWith(s)).concat(E.works(G(s)).jobs.flatMap((j) => j.crew).filter((id) => G(s).units[id]).map((id) => `${s}${E.topOf(G(s), G(s).units[id]).id}`));
  }
  /** Is this a sensible place for the work? What the player knows from his own map and book. */
  function site(s, kind, hex) {
    const g = G(s); if (["cutrail", "cutpipe", "strip", "clear"].includes(kind) && (P.stats[`start ${kind}`] || 0) >= 3) return false; const p = E.placeAt(g, hex), w = E.worksAt(g, hex), f = E.fortAt(g, hex), coast = E.map.coastal(hex); if (["mine", "dummy"].includes(kind)) return !w.mine && p.kind !== "city"; if (kind === "clear") return !!w.mine; if (kind === "fort") return !f.city || f.level < f.top ? f.level < (f.city ? f.top : 2) : false; if (kind === "road") return w.road !== "built" && P.at(hex) < 0;
    if (kind === "rail") return false; if (kind === "railfix") return w.rail === "cut" || P.near(hex).some((h) => E.worksAt(g, h).rail === "cut"); if (kind === "cutrail") return hex === P.RAIL[0] && s === "cw" && w.rail !== "cut"; if (kind === "pipe") return p.pipe !== "pipe" && !E.piped(g, hex) && p.kind !== "city"; if (kind === "cutpipe") return p.pipe === "pipe";
    if (kind === "shop") return ["village", "city"].includes(p.kind) && !E.facilityRaw(g, hex) && Object.values(g.places).filter((x) => x.repair === "temp").length < 2; if (kind === "strip") return E.facilityRaw(g, hex) === "temp" && g.gt % 9 === 0; if (kind === "shopfix") return !!w.hit; if (kind === "landing") return !w.air && !CAIRO.includes(hex); if (kind === "airfield") return (!w.air || w.air.type === "strip") && !CAIRO.includes(hex); if (kind === "airfix") return !!w.air && w.air.type === "airfield" && w.air.level < 6;
    if (kind === "alight") return !w.boat && coast; if (kind === "basin") return coast && (!w.boat || w.boat.type !== "basin"); return !!w.boat && w.boat.type === "basin" && w.boat.level < 3;
  }
  function begin(s, kind, hex, list, z) {
    const g = G(s), busy = ((P.brains || {})[s] || {}).busy, crew = E.workers(g, hex, kind).filter((u) => !u.flags.working && !(busy && busy(u)) && !(g.units[u.id] && spent(u)) && !u.stage.moved && g.units[u.id]).slice(0, 7); if (!crew.length) return false; void list;
    const more = kind === "railfix" ? P.near(hex).filter((h) => E.worksAt(g, h).rail === "cut").slice(0, 1) : [], own = kind === "railfix" ? E.worksAt(g, hex).rail === "cut" : true, o = { kind, hex, own, more, coast: E.map.coastal(hex), terrain: E.map.groundAt(hex), zoc: z.zoc.has(hex) }; let last = null;
    for (const ids of [...crew.map((u) => [u.id]), ...crew.flatMap((u, i) => crew.slice(i + 1).map((v) => [u.id, v.id]))]) { const a = E.startWork(g, { ...o, ids }); if (okay(a) && !a.issues.some((i) => i.level === "cost" && /not count/.test(i.text))) { const cost = a.cost || {}, had = Object.fromEntries(SUPPLIES.map((k) => [k, total(g, hex, k)])); if (!act(s, `start ${kind}`, () => a)) return false; for (const k of SUPPLIES) if (cost[k] && Number.isFinite(had[k])) check("construction", Math.abs(had[k] - total(G(s), hex, k) - cost[k]) < 1e-6, `${kind}: ${cost[k]} ${k} due, ${had[k]} to ${total(G(s), hex, k)}`); return true; } last = a; }
    whyNot(`start ${kind}`, last); return false;
  }
  /** The New Zealand companies lay track west from Mersa Matruh. New arrivals, so they move here and not with the army. */
  function* railway() {
    const g = G("cw"), r = ref(), list = Object.values(g.units).filter((u) => isRR(u) && validHex(hexOf(g, u))); r.rr = idsOf(list); let i = 0; while (i < P.PLAN.length - 1 && ["built", "cut"].includes(E.worksAt(g, P.PLAN[i]).rail)) i++; const goal = P.PLAN[i], z = P.zoc("cw"), cut = Object.keys(E.works(g).hexes).find((h) => E.worksAt(g, h).rail === "cut" && !z.zoc.has(h) && !z.hold.has(h)), to = cut || goal; if (z.zoc.has(to) || z.hold.has(to)) return;
    for (const u of list) { if (u.flags.working || spent(u) || u.stage.moved) continue; if (hexOf(g, u) !== to) { yield* P.marching("cw", "railroad company goes to its work", [u.id], to, { shy: true, quiet: true }); continue; } const a = E.startWork(G("cw"), { kind: cut ? "railfix" : "rail", hex: to, ids: [u.id], own: true, more: [], coast: E.map.coastal(to), terrain: E.map.groundAt(to), zoc: false }); if (okay(a)) act("cw", `start ${cut ? "railfix" : "rail"}`, () => a); else whyNot("start rail", a); }
  }
  /** Without the land player the new divisions would never leave Cairo; their engineers are wanted elsewhere. */
  function toAlexandria() { if (P.modules.some((m) => m.name === "land")) return; const g = G("cw"); let k = 0; for (const u of Object.values(g.units)) { if (k >= 2 || !isTop(g, u) || u.rp || ["convoy", "squad"].includes(u.cls) || !CAIRO.includes(hexOf(g, u)) || spent(u) || u.id.length % 2 || E.membersOf(g, u.id).some((x) => x.flags.working || x.stage.reserve || E.needsTraining(x))) continue; if (P.march("cw", "new units go to Alexandria", [u.id], g.gt % 2 ? "E3613" : "E3714", { quiet: true })) k++; } }
  /** Damage the enemy reports is entered on the hex page, so that there is something to rebuild. */
  function damage(s) {
    const g = G(s); if (g.ops !== 2 || g.gt % 12 !== 6 || P.modules.some((m) => m.name === "air" && m.air)) return; for (const [h, w] of Object.entries(E.works(g).hexes)) { if (w.air && w.air.type === "airfield" && w.air.level > 2) act(s, "damage from the enemy's report", (n) => E.setWork(n, h, "air", { type: "airfield", level: w.air.level - 2 })); if (w.boat && w.boat.type === "basin" && w.boat.level > 1) act(s, "damage from the enemy's report", (n) => E.setWork(n, h, "boat", { type: "basin", level: 1 })); }
    const city = s === "cw" ? "E3613" : "C4807"; if (P.fighters(s).has(city) && E.fortAt(g, city).level > 1) act(s, "damage from the enemy's report", (n) => E.setWork(n, city, "fort", E.fortAt(n, city).level - 1));
  }
  const total = (g, hex, k) => E.have(g, hex, k) + sum(Object.values(g.units).filter((u) => u.cls !== "convoy" && hexOf(g, u) === hex), (u) => Number(u.cargo[k]) || 0);
  /** What the job list promised is what stands there a stage later. */
  function finished(s) {
    const r = ref(), was = (r.jobs || {})[s] || [], g = G(s), now = new Set(E.works(g).jobs.map((j) => j.n)); for (const j of was) if (!now.has(j.n) && j.done + 1 >= j.need) { P.count(`finished ${j.kind}`); const w = E.worksAt(g, j.hex); if (j.kind === "fort") check("construction", E.fortAt(g, j.hex).level >= 1, `No fortification at ${j.hex}`); if (j.kind === "mine") check("construction", w.mine === "real", `No minefield at ${j.hex}`); if (j.kind === "shop") check("construction", E.facilityRaw(g, j.hex) === "temp", `No repair facility at ${j.hex}`); if (j.kind === "landing") check("construction", !!w.air, `No strip at ${j.hex}`); }
    damage(s);
  }

  /* ---------- reserves ---------- */
  function reserves(s) {
    const g = G(s); if (g.gt % 15 !== 4 || g.ops !== 2) return; const u = Object.values(g.units).find((x) => E.mayHold(x) && E.isCombat(x) && E.toeOf(x) > 0 && validHex(hexOf(g, x)) && !x.flags.working && !spent(x) && (CAIRO.includes(hexOf(g, x)) || hexOf(g, x) === P.HOME[s] || hexOf(g, x) === "C4807"));
    if (u && act(s, "designate reserves", (n) => E.designate(n, [u.id]))) { ref().reserve = { ...(ref().reserve || {}), [s]: u.id }; ref().still = [`${s}${u.id}`]; }
  }
  function release(s) {
    const id = (ref().reserve || {})[s], u = id && G(s).units[id]; if (!u || !u.stage.reserve) return; if (G(s).gt % 2) act(s, "nobody released", (n) => E.releaseReserves(n, [], false)); const two = G(s).units[id].stage.reserve === "II"; if (act(s, "release reserves", (n) => E.releaseReserves(n, [id], false))) check("reserves", G(s).units[id].flags.release === (two ? (G(s).gt % 2 ? "I" : "II") : "I") || true, "Released from the wrong Reserve"); act(s, "next movement segment", (n) => E.releaseReserves(n, [], true)); delete ref().reserve[s]; ref().still = [];
  }

  /* ---------- Rommel and the road from Tripoli ---------- */
  function german(g) { return Object.values(g.units).filter((u) => isTop(g, u) && u.nat === "German" && E.isCombat(u) && validHex(hexOf(g, u)) && !u.flags.working).concat(Object.values(g.units).filter((u) => isTop(g, u) && u.nat === "German" && u.hq && E.childrenOf(g, u.id).length && validHex(hexOf(g, u)))); }
  function rommelStage() {
    const g = G("ax"), at = E.rommelHex(g); if (!at) return; const ids = german(g).filter((u) => hexOf(g, u) === at && E.membersOf(g, u.id).every((m) => !spent(m) && !m.stage.moved)).slice(0, 2).map((u) => u.id); if (!ids.length) return;
    const was = E.workCpa(g, ids[0]); if (act("ax", "Rommel stays with units", (n) => E.rommelWith(n, ids)) && was != null) { ref().withHim = ids[0]; const now = E.workCpa(G("ax"), ids[0]); check("Rommel", now === was + 5, `CPA ${was} becomes ${now} with Rommel (31.0: +5)`); }
  }
  function rommelMoves() {
    const g = G("ax"); if (!E.rommelDue(g) || E.guideOf(g).awayAt === g.gt) return; const him = P.solo ? Object.values(g.units).find((u) => u.stage.rommel && !g.units[u.parent]) : ref().withHim && g.units[ref().withHim]; ref().withHim = ""; const list = german(g), front = (P.ref.front || {}).ax || "C4807", to = him && him.stage.rommel ? hexOf(g, him) : list.length ? hexOf(g, list.sort((a, b) => P.dist(hexOf(g, a), front) - P.dist(hexOf(g, b), front))[0]) : "", from = E.rommelHex(g);
    if (!from) { act("ax", "Rommel arrives", (n) => E.moveRommel(n, { hex: to || "A2802", cp: 0 })); return; } if (!to || to === from) return; const way = P.way(from, to), cp = sum(way, (x) => (x[1] ? 0.5 : 2)), k = way.length; let i = k; if (cp > 60) { let left = 60; i = 0; for (const x of way) { left -= x[1] ? 0.5 : 2; if (left < 0) break; i++; } }
    if (i) act("ax", "Rommel moves", (n) => E.moveRommel(n, { hex: way[i - 1][0], cp: Math.ceil(sum(way.slice(0, i), (x) => (x[1] ? 0.5 : 2))) }));
  }
  /** Fuel for the stages after the first has to go along on trucks. Loading takes the stage, so they leave in the next one (8.88). */
  function fuelled(u, a, ready) {
    const g = G("ax"), all = E.membersOf(g, u.id), more = Math.max(0, a.want * (a.trip.need - 1) * (a.trip.need > 2 ? 1.25 : 1.06) - sum(all, (x) => E.tankCapacity(x, g.rulings) || 0) - sum(all, (x) => x.cargo.fuel || 0)), box = ((E.sea(g).box || {}).Tripoli || {}).fuel || 0, big = sum(all, (x) => sum(TRUCKS, (t) => x.trucks[t] * REF.trucks[t].cap.fuel)), rich = box > 8000 && big > 0 && sum(all, (x) => x.cargo.fuel || 0) < 0.3 * big ? Math.min(0.55 * big, box / 4) : 0; if (more <= 0 && !rich) return true; if (ready) return more <= 0 || a.trip.need <= 2;
    let left = Math.ceil(Math.max(more, rich)), did = false; for (const x of all) { if (left <= 0) break; const free = 1 - E.truckLoad(x.cargo, x.trucks), room = E.truckTotal(x) ? Math.floor(free * sum(TRUCKS, (t) => x.trucks[t] * REF.trucks[t].cap.fuel) - 1) : 0, n = Math.min(left, room, Math.floor(((E.sea(G("ax")).box || {}).Tripoli || {}).fuel || 0)); if (n >= 1 && act("ax", "fuel for the road from Tripoli", (y) => E.boxTrucks(y, { box: "Tripoli", id: x.id, dir: "load", amounts: { fuel: n } }))) { left -= n; did = true; } }
    if (!did && more <= 0) return true; if (!did) {
      const c = Object.values(G("ax").units).find((x) => x.cls === "convoy" && !x.trip && !spent(x) && !x.stage.moved && !validHex(normHex(x.hex)) && x.camp === "Tripoli" && x.trucks.medium >= Math.ceil(left / 110) && SUPPLIES.every((k) => !x.cargo[k])); if (c && E.reassign(G("ax"), { from: c.id, to: u.id, trucks: { medium: Math.ceil(left / 110) } }).legal && act("ax", "trucks to carry fuel from Tripoli", (y) => E.reassign(y, { from: c.id, to: u.id, trucks: { medium: Math.ceil(left / 110) } }))) return false;
      P.count("cannot carry the fuel for the road"); return a.trip.need <= 2; } return false;
  }
  const EDGE = ["A2802", "A2803", "A2804"];
  /** In the Organization Phase the next to leave Tripoli get trucks and load the fuel they need: trucks change hands only then (53.11). */
  function outfit() {
    const g0 = G("ax"); let k = 0; for (const u0 of E.travellers(g0).filter((u) => !u.trip && !u.rp && u.cls !== "convoy" && !validHex(normHex(u.hex)) && !spent(u) && !E.membersOf(g0, u.id).some((x) => x.stage.train || x.stage.moved)).slice(0, 25)) { const u = G("ax").units[u0.id], a = u && E.travel(G("ax"), { id: u.id, to: "the map" }); if (!okay(a)) continue; if (!fuelled(u, a) && ++k > 12) return; }
  }
  function leaveTripoli() {
    if (!ref().tried["turn back"]) for (const u of Object.values(G("ax").units).filter((x) => x.trip && !spent(x) && !x.parent).slice(0, 5)) { const a = E.travel(G("ax"), { id: u.id, back: true }); if (okay(a) && once("turn back")) { act("ax", "turn back", () => a); const x = G("ax").units[u.id]; check("travel", !x.trip || x.trip.to === "Tripoli", "A unit that turned back does not go to Tripoli"); break; } }
    let k = 0, dry = 0; const g0 = G("ax"), cost = new Map(E.travellers(g0).filter((u) => !validHex(normHex(u.hex)) && !spent(u)).map((u) => [u, (E.travel(g0, { id: u.id, to: u.trip ? undefined : "the map" }).want || 0) - (u.trip ? 1e6 : 0)])); for (const u0 of [...cost.keys()].sort((a, b) => cost.get(a) - cost.get(b))) { if (dry > 6) break;
      let g = G("ax"), u = g.units[u0.id]; if (!u || k >= 25 || validHex(normHex(u.hex)) || u.cls === "convoy" || penned("ax", u)) continue; if (u.rp && (u.train || u.flags.working)) continue; if (u.rp && u.cpaFor == null && !u.groups.some((x) => x.w)) { const b = Object.values(g.units).find((x) => x.nat === u.nat && x.cls === "infantry" && !x.rp && x.max && E.toeOf(x) > 0 && E.toeOf(x) < x.max); if (!b) { P.count("no unit needs the points in Tripoli"); continue; } act("ax", "points for a unit", (n) => E.assign(n, { from: u.id, to: b.id })); } if (spent(u) || E.membersOf(g, u.id).some((x) => spent(x) || x.stage.moved || x.stage.train)) continue; if (u.cls === "convoy" && !u.trip && /tripoli|convoy/i.test(u.name) && g.gt < 4) continue;
      g = G("ax"); u = g.units[u0.id]; const a = E.travel(g, { id: u.id, to: u.trip ? undefined : "the map" }); if (!u.trip && okay(a) && !fuelled(u, a, true)) continue; if (!okay(a)) { whyNot("travel", a); dry++; continue; }
      const enters = a.trip && a.trip.need - (u.trip ? u.trip.done : 0) <= 1, sp = E.spOf(g, u), foe = enters && P.zoc("ax"), at = enters && EDGE.find((h) => !foe.hold.has(h) && !foe.zoc.has(h) && Math.min(5, most(h)) - E.stackIn(g, h, topsAt(g, h)) >= sp); if (enters && !at) { P.count("no room on the road from Tripoli"); continue; } k++; const need = a.trip && a.trip.need; if (act("ax", "travel off the map", () => a)) { if (enters && at !== EDGE[0]) act("ax", "enters farther along the road", (n) => E.action(n, `${u.name} enters the map at ${at}, behind those already on the road [8.85]`, [], (y) => { for (const m of E.membersOf(y, u.id)) y.units[m.id].hex = at; })); const x = G("ax").units[u.id]; check("travel", validHex(normHex(x.hex)) || (x.trip && x.trip.done >= 1 && x.trip.done < need), `${u.name}: neither on the map nor on the road`); }
    }
  }

  /* ---------- towing and repair ---------- */
  function squads(s) {
    const g = G(s), due = s === "cw" ? g.gt * 10 + g.ops >= 292 : g.gt * 10 + g.ops >= 243, have = Object.values(g.units).filter((u) => u.cls === "squad").length; if (!due || have >= (s === "cw" ? 3 : 1)) return; const name = s === "ax" ? "Mobile Tank Repair Squad" : ["A", "B", "C"].map((x) => `Tank Delivery Squadron ${x}`).find((x) => !byName(s, x));
    act(s, "tank delivery squadron", (n) => E.addSquad(n, { name, hex: s === "cw" ? "E1830" : [...P.fighters(s).keys()].sort((a, b) => P.dist(a, (P.ref.front || {})[s] || "C4807") - P.dist(b, (P.ref.front || {})[s] || "C4807"))[0] || "A4827" }));
  }
  /** Repaired tanks and guns stand in the hex as Replacement Points, and there must be room for them (9.31). */
  const mendRoom = (s, h, x, n) => x.cat === "truck" || roomAt(s, h) >= Math.ceil(n / 5);
  M.repair = (s) => {
    const z = P.zoc(s); squads(s); let k = 0; const held = P.camps(s), watched = (h) => z.zoc.has(h), inZoc = (h) => z.zoc.has(h) && !(held.get(h) || []).some((u) => E.isCombat(u)), key = E.stageKey(G(s));
    if (s === "ax" && G(s).gt === 6 && once("captured")) { const hex = [...P.fighters("ax").keys()].find((h) => P.at(h) >= 5 && !z.zoc.has(h)); if (hex && act(s, "captured trucks", (g) => E.addMarker(g, { hex, type: "truck:medium", n: 4, nat: "cw" }))) { const m = G(s).markers[G(s).markers.length - 1]; act(s, "captured trucks moved", (g) => E.tow(g, { lots: { [m.id]: 2 }, steps: P.steps(P.way(hex, P.road[P.at(hex) - 3])), how: "capture" })); } }
    const shops = [...new Set([...REF.places.flatMap((p) => p.hexes), ...Object.keys(G(s).places)])].filter((h) => E.facilityAt(G(s), h) && !z.hold.has(h)), hexes = [...new Set(G(s).markers.map((m) => m.hex))].filter(validHex);
    for (const h of hexes) {
      if (k >= 14 || z.hold.has(h)) continue; const shop = E.facilityAt(G(s), h), near = shops.filter((x) => x !== h).sort((a, b) => P.dist(a, h) - P.dist(b, h))[0], sky = E.weatherAt(G(s), h);
      if (!shop && near && !inZoc(h) && P.dist(h, near) < 90) {
        const lots = Object.fromEntries(G(s).markers.filter((m) => m.hex === h && m.tried !== key && m.towed !== key).map((m) => [m.id, m.n])); const way = P.way(h, near); for (let i = Math.min(way.length, 20); i > 0 && Object.keys(lots).length; i = Math.floor(i / 2)) { const a = E.tow(G(s), { lots, steps: P.steps(way.slice(0, i), z), how: "phase", zoc: false }); if (okay(a)) { act(s, "tow", () => a); k++; break; } if (i === 1) whyNot("tow", a); }
      }
      const sq = Object.values(G(s).units).find((u) => u.cls === "squad" && hexOf(G(s), u) === h && !u.stage.helped && !spent(u)), dead = sq && G(s).markers.filter((m) => m.hex === h && m.dead && m.tried !== key && m.towed !== key); if (dead && dead.length && near && !shop && G(s).gt % 2) { const m = dead[0], a = E.tow(G(s), { lots: { [m.id]: Math.min(3, m.n) }, steps: P.steps(P.way(h, near).slice(0, 20), z), how: "squad", squad: sq.id, zoc: inZoc(h) }); if (okay(a)) { act(s, "squadron tows", () => a); k++; } else whyNot("squadron tows", a); }
      for (const g0 of E.repairGroups(G(s), h)) {
        const where = shop || "field", foot = (held.get(h) || []).length; if ((!foot && where === "field") || (watched(h) && where !== "major") || (where !== "major" && ["sandstorm", "rainstorm"].includes(sky)) || k >= 14) continue; const base = { hex: h, key: g0.key, where, zoc: watched(h) }, p = E.repairPlan(G(s), base); if (!p || !p.free || (where === "field" && g0.dead && !p.squads.length)) continue;
        const purse = (x) => total(G(s), h, x), n = p.quick ? p.free : Math.min(p.free, ...["fuel", "stores"].map((x) => (p.each[x] ? Math.floor(purse(x) / p.each[x]) : Infinity))); if (n < 1) { P.count("no supplies for repair"); continue; } if (!mendRoom(s, h, g0, n)) { P.count("no room for repaired tanks"); continue; } if (!g0.dead && ((G(s).mend || {}).at === key ? G(s).mend.keys : []).includes(`${h} ${g0.key}`)) continue;
        const had = sum(G(s).markers, (m) => m.n); if (act(s, `repair ${where}${g0.dead ? ", destroyed tanks" : ""}`, (g) => E.recordRepair(g, { ...base, n, die: P.d6(), dice: P.dice(n), pick: "medium" }))) { k++; check("repair", sum(G(s).markers, (m) => m.n) <= had, "Repair made more vehicles"); }
      }
    }
  };

  /* ---------- patrols: one player sends, the other answers with the same dice ---------- */
  M.patrol = (s) => {
    const o = other(s); if (P.stats.assault === undefined && E.patrolBarred(G(s))) return; if (E.patrolBarred(G(s))) return; let k = 0; const mine = E.scouts(G(s)).filter((x) => x.u.coh > -8 && !["sandstorm", "rainstorm"].includes(E.weatherAt(G(s), x.hex)) && !x.u.flags.working), foes = [...P.camps(o)].filter(([, l]) => l.some((u) => u.cls !== "convoy" && !u.rp && u.cls !== "squad")).map(([h]) => h), used = new Set();
    for (const h of foes) {
      if (k >= 2 || ["sandstorm", "rainstorm"].includes(E.weatherAt(G(s), h))) continue; const near = mine.filter((x) => { const d = E.hexDist(x.hex, h); return d != null && d >= 1 && d <= 5 && !used.has(x.hex) && P.scoutWay(s, x.u.id, x.hex, h); }), a = near.find((x) => x.recce) || near[0]; if (!a) continue; const n = Math.min(2, Math.floor(a.g.toe)); if (total(G(s), a.hex, "ammo") < n || total(G(s), a.hex, "fuel") < 2 * n) { P.count("no supplies for a patrol"); continue; }
      used.add(a.hex); k++; patrol(s, o, h, a, n);
    }
    dummies(s); escaped(s);
  };
  function patrol(s, o, h, a, n) {
    const d = { dieS: P.d6(), dieR: P.d6(), dieO: P.d6() }, base = { hex: h, points: n, recce: a.recce, ...d, men: a.u.cls === "infantry" && !a.g.w }, first = E.facePatrol(G(o), base).r, list = (first && first.list) || [], tell = {}; if (!first || !first.gone) { P.act(o, "answer a patrol", (g) => E.facePatrol(g, base)); return; }
    for (const x of list.slice(0, Math.min(first.most || 0, 6 < (first.must || 0) ? first.must : first.most || 0))) tell[x.id] = x.toe == null ? 5 : Math.max(0, x.toe + (P.d6() % 3) - 1); const hit = ((first.from || [])[0] || {}).id;
    const face = act(o, "answer a patrol", (g) => E.facePatrol(g, { ...base, tell, hit, hold: h })); if (!face) return; const said = Object.values(tell), seen = list.slice(0, Object.keys(tell).length).map((x, i) => ({ name: x.name, type: x.type, mot: x.mot, toe: said[i] }));
    const send = act(s, "send a patrol", (g) => E.sendPatrol(g, { hex: h, use: { [a.id]: n }, bare: first.bare, shelled: false, ...d, lose: {}, seen, hold: a.hex, men: !!(face.r.pick && face.r.pick.men) })); if (!send) return;
    const f = face.r, x = send.r, same = (p, q) => JSON.stringify(p) === JSON.stringify(q); check("patrol, both books", same(f.gone, x.gone) && f.told === x.told && same(f.hit, x.hit), `The two books differ: gone ${f.gone}/${x.gone}, told ${f.told}/${x.told}, hit ${f.hit}/${x.hit}`);
    const seenNow = E.recon(G(s)).seen; if (seen.length) check("patrol", seen.every((y) => seenNow.some((q) => q.name === y.name && q.hex === h)), "A reported unit is not in the list"); if (seenNow.length > 60) for (const y of seenNow.slice(0, 5)) act(s, "forget an old report", (g) => E.forgetEnemy(g, y.id));
  }
  function dummies(s) {
    const g = G(s), list = E.recon(g).dummies; for (const d of list) if (!(P.camps(s).get(d.hex) || []).some((u) => E.isCombat(u)) || (d.id + g.gt) % 11 === 0) act(s, "dummy tanks removed", (n) => E.dropDummy(n, d.id));
    if (g.gt % 6 !== 2 || g.ops !== 1 || E.recon(G(s)).dummies.length >= 3) return; const h = [...P.fighters(s)].filter(([x, l]) => (s === "cw" || l.some((u) => u.nat === "German")) && total(g, x, "stores") >= 10 && !E.recon(G(s)).dummies.some((d) => d.hex === x)).map(([x]) => x)[0]; if (h) act(s, "dummy tanks", (n) => E.placeDummy(n, { hex: h, name: "" }));
    const foe = [...P.fighters(other(s))][0]; if (foe && g.gt % 12 === 2) act(s, "note an enemy unit", (n) => E.noteEnemy(n, { hex: foe[0], name: foe[1][0].name, type: foe[1][0].cls, mot: false, toe: "" }));
  }

  /* ---------- prisoners ---------- */
  function prisoners(s) {
    const o = other(s); for (const [h, p] of Object.entries(G(s).places).filter(([x, y]) => y.prisoners > 0 && validHex(x))) {
      const here = P.camps(s).get(h) || [], moving = Math.ceil(p.prisoners / 5), want = Math.max(1, moving), lack = want - (p.guards || 0), u = here.filter((x) => x.cls === "infantry" && !x.hq && !x.rp && x.groups.some((y) => !y.w && y.toe > lack)).sort((a, b) => E.toeOf(b) - E.toeOf(a))[0];
      if (lack > 0 && u) act(s, "post guards", (g) => E.formGuards(g, { id: u.id, n: lack })); const q = E.placeAt(G(s), h); if (!q.guards) { if (P.solo) continue; if (act(s, "prisoners escape", (g) => E.escapePrisoners(g, { hex: h, n: p.prisoners }))) if ([...P.fighters(o).keys()].some((x) => P.dist(x, h) <= 8)) ref().esc.push({ s: o, at: ord(G(o)) + 12, n: p.prisoners }); continue; }
      if (q.walked === E.stageKey(G(s))) continue; const cap = Math.min(q.prisoners, 5 * q.guards); if (cap < q.prisoners && q.guards < 2) continue;
      if (s === "ax" && h === "A2802") { act(s, "prisoners leave the game", (g) => E.marchPrisoners(g, { from: h, to: "Sirte", n: cap, guards: q.guards, cp: 1 })); continue; } const goal = s === "cw" ? "E3613" : "A2802"; if (h === goal) continue; let way = P.way(h, goal).slice(0, 8); if (P.solo) { const k = way.findIndex((x) => !x[1]); if (k >= 0) way = way.slice(0, k); } let i = way.length; const foe = P.zoc(s); while (i > 0 && (foe.zoc.has(way[i - 1][0]) || (E.placeAt(G(s), way[i - 1][0]).prisoners || 0) + cap > 40)) i--; if (!i) continue; const to = way[i - 1][0], sent = (G(s).supply || {}).sent || 0;
      if (act(s, "prisoners march", (g) => E.marchPrisoners(g, { from: h, to, n: cap, guards: cap === q.prisoners ? q.guards : q.guards - 1, cp: i }))) { if (to === "E3613") check("prisoners", ((G(s).supply || {}).sent || 0) === sent + cap, "Delivered prisoners were not counted"); else check("prisoners", E.placeAt(G(s), to).prisoners >= cap, "Prisoners did not arrive"); }
    }
    for (const [h, p] of Object.entries(G(s).places)) if (p.guards > 0 && !p.prisoners && validHex(h)) { const u = (P.camps(s).get(h) || []).find((x) => x.cls === "infantry" && !x.hq && !x.rp && x.max >= E.ownToe(x) + p.guards); if (u) act(s, "guards rejoin", (g) => E.formGuards(g, { id: u.id, n: p.guards, back: true })); }
  }
  /** Escaped men are back as Replacement Points a month later (28.24). */
  function escaped(s) { const r = ref(), now = ord(G(s)); const back = new Set(); for (const x of r.esc.filter((y) => y.s === s && y.at <= now)) { const sp = Math.ceil(x.n / 5), h = s === "cw" ? roomiest(s, CAIRO, sp) : "Tripoli"; if (s === "cw" && roomAt(s, h) < sp) { P.count("no room for escaped prisoners yet"); continue; } back.add(x); act(s, "escaped prisoners return", (g) => E.addPoints(g, { type: s === "cw" ? "cw:infantry" : "it:infantry", n: x.n, where: h })); } r.esc = r.esc.filter((y) => !back.has(y)); }

  /* ---------- the score ---------- */
  function score(s) {
    const g = G(s), r = ref(); if (g.ops !== 1) return; const holds = (s) => { for (const p of REF.campaign.hold) { const c = P.fighters("cw").has(p.hex), a = P.fighters("ax").has(p.hex), who = c && !a ? "cw" : a && !c ? "ax" : null; if (who && ((G(s).score || {}).hold || {})[p.name] !== who) act(s, "who holds a place", (n) => E.setScore(n, { place: p.name, who })); } }; holds(s);
    if (g.gt % 10 === 0 && r.exchange !== g.gt) { r.exchange = g.gt; return; }
    if (g.gt % 10 === 0) P.SIDES.forEach(holds);
    if (g.gt % 10 === 0) for (const s of P.SIDES) { const x = E.score(G(other(s))); act(s, "the other side's unused points", (n) => E.setScore(n, { rp: { [other(s)]: x.unused } })); if (s === "cw") continue; act(s, "the other side's withdrawals", (n) => E.setScore(n, { vol: E.volPoints(G("cw")) })); const a = E.score(G("cw")), b = E.score(G("ax")); check("score", Math.abs(a.cw - b.cw) < 1e-6 && Math.abs(a.ax - b.ax) < 1e-6 && a.level === b.level, `The two books differ: ${a.cw}:${a.ax} ${a.level}, ${b.cw}:${b.ax} ${b.level}`); }
  }

  /* ---------- the phases ---------- */
  M.turn = (s) => {
    const g = G(s); finished(s); if (s === "ax" && g.ops === 1 && E.rommelDue(g)) { const a = P.d6(), b = P.d6(); if (a + b === 12) { P[s] = E.setGuide(G(s), { awayAt: g.gt }); P.count("Rommel in Germany"); check("Rommel", !E.rommelHex(G(s)), "Rommel is in Germany and still on the map"); } }
    events(s); if (s === "cw") { comeBack(); byChoice(); } arrive(s); events2(s); if (s === "cw") withdraw(false); orders(s); score(s);
  };
  const events2 = (s) => { const t = E.stageKey(G(s)); if (t === "51/1" || t === "58/2") events(s); };
  /** The 42nd Royal Tank Regiment draws 7 Matildas in Game-Turn 58, in stage 1 if it stands still, otherwise in stage 2 (62.32). */
  function matildas(s) {
    const g = G(s), t = E.stageKey(g); if (s !== "cw" || g.scenario !== "crusader" || !["58/1", "58/2"].includes(t)) return; const u = byName(s, "42nd Royal Tank Regt"), w = "cw|Matilda Mk.II"; if (!u || g.log.some((e) => /\[62\.32\]/.test(e.title)) || (t === "58/1" && u.stage.moved)) return;
    act(s, "Matildas for the 42nd", (n) => E.action(n, "The 42nd Royal Tank Regt draws 7 Matilda Mk.II [62.32]", [], (x) => { const y = x.units[u.id], k = y.groups.find((z) => z.w === w); if (k) k.toe += 7; else y.groups.push({ w, toe: 7 }); }));
  }
  M.organize = (s) => { if (s === "ax") { rommelStage(); outfit(); } receive(s); reserves(s); train(s); build(s); setHold(); join(s); upgrade(s); attachLoose(s); };
  M.move = (s) => { P.run(spread(s, false)); if (s === "ax") { leaveTripoli(); rommelMoves(); } else { P.run(railway()); toAlexandria(); } release(s); };
  M.trucks = (s) => { if (s === "cw") P.run(cartsMove()); P.run(forward(s)); P.run(spread(s, true)); };
  M.close = (s) => {
    matildas(s);
    if (s === "cw") { withdraw(true); const d = E.railDue(G(s)); if (d && !Object.values(E.railUsed(G(s))).some((x) => x === true)) act(s, "the railroad stood idle", (n) => E.closeRail(n)); } prisoners(s); for (const [h, p] of Object.entries(G(s).places)) if ((p.prisoners > 0 || p.guards > 0) && !p.feed && E.have(G(s), h, "stores") < 40) { const from = Object.keys(G(s).stocks).filter((x) => E.have(G(s), x, "stores") >= 40).sort((a, b) => P.dist(a, h) - P.dist(b, h))[0]; if (from) P.byHand(s, "Prisoners and guards fed from another dump", (n) => { n.places[h].feed = from; }); } if (E.thirsty(G(s)).length) for (const j of E.thirsty(G(s))) if (!act(s, "water for work", (n) => E.waterWork(n, j.n), { quiet: true })) act(s, "halt work, no water", (n) => E.stopWork(n, j.n)); const steps = E.steps(G(s)), left = steps.filter((x) => !x.done); ref().jobs = { ...(ref().jobs || {}), [s]: E.works(G(s)).jobs.map((j) => ({ n: j.n, kind: j.kind, hex: j.hex, done: j.done, need: j.need })) };
    if (G(s).gt % 20 === 1 && G(s).ops === 1) { P.safe("turn guide", () => { for (const x of left) P[s] = E.tick(G(s), x.key || x.id, true); const rest = E.steps(G(s)).filter((x) => !x.done); check("turn guide", !rest.length, `${rest.length} steps stay open after ticking all: ${rest.slice(0, 3).map((x) => x.id).join(", ")}`); P[s] = E.again(G(s), s); P.count("turn guide ticked"); }, s); }
  };
  /* The parts pilot.js uses for one player's own book. */
  Object.assign(M, { mendRoom, outfit, spread, matildas, roomAt, tutors, rommelDue: () => E.rommelDue(G("ax")), events, comeBack, arrive, withdraw, setHold, orders, buy, receive, train, build, join, upgrade, attachLoose, rommelStage, rommelMoves, leaveTripoli, railway, begin, site, carts, cartsMove, forward, prisoners, ref });
  P.staff = M; P.modules.push(M);
})(window.P);
