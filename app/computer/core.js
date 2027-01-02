/* What the computer players share. They play through the app's own actions; what an action refuses, finds illegal or throws is written down in P.found.
 * tools/play uses it with one game object per player, as at a real table. pilot.js uses it for one player of a game on a real board. */
(function (root) {
  "use strict";
  const E = root.CNA, { REF, normHex, validHex } = E;
  const SIDES = ["cw", "ax"], other = (s) => (s === "cw" ? "ax" : "cw");
  const P = { cw: null, ax: null, ref: {}, found: {}, stats: {}, diary: [], modules: [], strict: true, seed: 1 };

  /* ---------- dice that can be repeated ---------- */
  let state = 1; const rand = () => { state = (state + 0x6d2b79f5) | 0; let t = Math.imul(state ^ (state >>> 15), 1 | state); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  P.reseed = (n) => { state = P.seed = n | 0; }; P.rng = () => state; P.setRng = (n) => { state = n; };
  P.rand = rand; P.d6 = () => { if (P.solo) throw new Error("a die was rolled that the player should roll"); return 1 + Math.floor(rand() * 6); }; P.d66 = () => 10 * P.d6() + P.d6(); P.pick = (l) => l[Math.floor(rand() * l.length)]; P.dice = (n) => Array.from({ length: n }, P.d6);

  /* ---------- writing down what happens ---------- */
  const plain = (t) => String(t).replace(/\b[A-E]\d{4}\b/g, "HEX").replace(/[\u2212-]?\d[\d,.]*/g, "#");
  /** kind: stop, illegal, unknown, throw, check, wish. */
  P.note = (kind, what, text, more) => {
    const g = P.now ? P[P.now] : P.cw, key = `${kind}|${what}|${plain(text)}`, x = (P.found[key] = P.found[key] || { kind, what, text: String(text), n: 0, first: g ? `${g.gt}/${g.ops}` : "", side: P.now || "", more });
    x.n++; x.last = g ? `${g.gt}/${g.ops}` : ""; return x;
  };
  P.say = (text) => { const g = P.cw; P.diary.push(`${g ? `${g.gt}/${g.ops}` : ""} ${text}`); };
  P.count = (k, n = 1) => { P.stats[k] = (P.stats[k] || 0) + n; };

  /* ---------- doing things ---------- */
  /** Run something that must not throw. */
  P.safe = (what, fn, side = P.now) => { const was = P.now; P.now = side; try { return fn(); } catch (e) { P.note("throw", what, e.message, String(e.stack || "").split("\n").slice(1, 9).join(" < ")); return undefined; } finally { P.now = was; } };
  /** What stands in the way of an action, without doing it. */
  P.why = (a, levels = ["stop", "illegal"]) => a.issues.filter((i) => levels.includes(i.level)).map((i) => i.text);
  /** Play an action for one side. `make(game)` returns it. Refused or illegal actions are written down, not played.
   *  o.quiet: a try whose refusal is part of the search, so it is not written down. */
  /** Would this leave more in a hex than may stand there, and more than stood there before (9.31, 9.25)? */
  P.crams = (g, next) => {
    const e = next.log[next.log.length - 1], hexes = new Set(); for (const [id, was] of Object.entries((e && e.undo && e.undo.units) || {})) for (const u of [was, next.units[id]]) if (u && validHex(normHex(u.hex))) hexes.add(normHex(u.hex));
    const tops = (x, h) => Object.values(x.units).filter((u) => (!u.parent || !x.units[u.parent]) && normHex(u.hex) === h);
    return [...hexes].some((h) => { const most = (REF.terrain[E.map.groundAt(h)] || {}).stack, a = tops(next, h), b = tops(g, h), n = E.stackIn(next, h, a), c = E.looseIn(next, h, a); return (most != null && n > most && n > E.stackIn(g, h, b)) || (c > 5 && c > E.looseIn(g, h, b)); });
  };
  const CROWDS = /attached|detached|points join|split points|stays behind|men by air/;
  P.act = (side, what, make, o = {}) => P.safe(what, () => {
    const g = P[side], a = make(g); if (!a) { P.note("throw", what, "returned nothing"); return null; }
    for (const i of a.issues) if (i.level === "unknown") P.note("unknown", what, i.text);
    if (a.blocked || !a.legal) { P.count(`refused ${what}`); if (!o.quiet) for (const i of a.issues) if (["stop", "illegal"].includes(i.level)) P.note(i.level, what, i.text, a.title); return null; }
    const next = E.enact(g, a); if (CROWDS.test(what) && P.crams(g, next)) { P.count(`no room: ${what}`); return null; } P[side] = next; P.count(what); P.check(side, what); return a;
  }, side) || null;
  /* Work that may need dice or an answer is a generator: it yields a question and is given the answer, or yields nothing to let the page breathe. */
  /** Who answers when both sides are played here: the seeded dice. */
  P.answer = (q) => { if (q.kind !== "breakdown") throw new Error(`Nobody answers ${q.kind}`); return Object.fromEntries(q.due.map((x) => [x.key, P.d66()])); };
  P.run = (gen) => { let x = gen.next(); while (!x.done) x = gen.next(x.value ? P.answer(x.value) : undefined); return x.value; };
  /** A move through the planner. Asks for the breakdown dice it needs. */
  P.move = (...a) => P.safe(a[1], () => P.run(P.moving(...a)), a[0]) || null;
  const parked = new WeakMap();
  /** Hexes where the road is too full for these units: with them, more than 5 Stacking Points would stand on it (9.33). Convoys count apart, half a point for 5 Truck Points. Null for men on foot. */
  P.crowded = (side, ids) => {
    const g = P[side], cart = (u) => u.cls === "convoy", size = (u) => (cart(u) ? 0.5 * Math.ceil(E.truckTotal(u) / 5) : E.spOf(g, u) || 0); if (!E.formation(g, ids).anyMot) return null;
    if (!parked.has(g)) { const m = [new Map(), new Map()]; for (const u of Object.values(g.units)) if (!u.parent || !g.units[u.parent]) { const h = normHex(u.hex), n = size(u), k = m[+cart(u)]; if (n && validHex(h)) k.set(h, (k.get(h) || 0) + n); } parked.set(g, m); }
    const sp = E.sum(ids, (id) => size(g.units[id])); if (sp > 5) return { has: () => true }; const home = normHex(E.topOf(g, g.units[ids[0]]).hex), out = new Set(); for (const [h, n] of parked.get(g)[+cart(g.units[ids[0]])]) if (h !== home && n + sp > 5) out.add(h); return out;
  };
  /** What the rules ask of every move, put into the plan: an Engaged unit pays to break off (8.24), and breakdowns near a large enemy stay behind (21.41). */
  P.proper = (side, plan) => {
    const g = P[side], all = plan.ids.flatMap((id) => E.membersOf(g, id)), from = normHex(E.topOf(g, g.units[plan.ids[0]]).hex), p = { ...plan }; if (plan.half !== "own") return p;
    if (all.some((u) => u.stage.contact === "engaged")) p.breakOff = plan.breakOff === "none" ? "engagedFree" : plan.breakOff === "contact" ? "engaged" : plan.breakOff;
    if (validHex(from)) { const foe = P[other(side)]; for (const [h, l] of P.fighters(other(side))) if (E.map.apart(h, from) <= 2 && l.some((u) => E.spOf(foe, E.topOf(foe, u)) > 1)) { p.nearEnemy = true; break; } } return p;
  };
  P.moving = function* (side, what, plan0, o = {}) {
    const plan = P.proper(side, plan0);
    const r = P.safe(what, () => planned(side, what, plan, o), side); if (!r) return null; const due = r.groups.filter((x) => x.due), rolls = due.length ? yield { kind: "breakdown", side, what, due, r } : {};
    return P.safe(what, () => { P[side] = E.commitMove(P[side], plan, rolls); if (P.heard) P.heard(side, r, plan); P.count(what); P.check(side, what); return r; }, side) || null;
  };
  function planned(side, what, plan, o) {
    const g = P[side], r = E.planMove(g, plan); if (!r) { P.note("throw", what, "no plan"); return null; }
    for (const i of r.issues) if (i.level === "unknown") P.note("unknown", what, i.text);
    if (!r.legal) { P.count(`refused ${what}`); if (!o.quiet) for (const i of r.issues) if (i.level === "illegal") P.note("illegal", what, i.text, r.tops.map((id) => g.units[id].name).join(", ")); return null; }
    return r;
  }

  /* ---------- checks after every action ---------- */
  const bad = (n) => typeof n !== "number" || !Number.isFinite(n) || n < -1e-6;
  function checkUnit(g, u, what) {
    const no = (t) => P.note("check", what, t, u.name);
    for (const t of E.TRUCKS) if (bad(u.trucks[t])) no(`trucks ${t} = ${u.trucks[t]}`); for (const s of E.SUPPLIES) if (bad(u.cargo[s])) no(`cargo ${s} = ${u.cargo[s]}`);
    if (bad(u.fuel)) no(`fuel = ${u.fuel}`); else if (u.fuel > E.tankCapacity(u, g.rulings) + 1e-6) no("more fuel than the tanks hold");
    for (const x of u.groups) if (bad(x.toe)) no(`TOE = ${x.toe}`); if (!Number.isFinite(u.coh)) no(`cohesion = ${u.coh}`);
    if (u.parent && !g.units[u.parent]) no("attached to a unit that is gone"); if (u.hex && !validHex(normHex(u.hex))) no(`hex = ${u.hex}`);
    if (E.truckTotal(u) && E.loadOf({ ...u, cargo: { ...u.cargo, ammo: Math.max(0, (u.cargo.ammo || 0) - E.oneFire(u)) } }, undefined) > 1 + 1e-6 && E.SUPPLIES.some((s) => u.cargo[s] > 0)) no("carries more than its trucks can hold");
    if (u.max > 0 && E.ownStrength(u) > Math.max(u.max, E.sum(((REF.units[u.ref] || {}).groups || []), (x) => x.toe)) + 1e-6) no("over its maximum strength");
  }
  P.check = (side, what) => {
    const g = P[side], e = g.log[g.log.length - 1]; if (!e || !e.undo) return;
    for (const id of Object.keys(e.undo.units)) if (g.units[id]) checkUnit(g, g.units[id], what);
    for (const h of Object.keys(e.undo.stocks)) for (const [s, n] of Object.entries(g.stocks[h] || {})) if (bad(n)) P.note("check", what, `stock ${s} at ${h} = ${n}`);
  };
  /** The heavier checks, once a stage: nothing lost by saving, Undo gives back what was there, every page's list can be made. */
  P.audit = (side) => P.safe("audit", () => {
    const g = P[side], text = JSON.stringify(g); for (const u of Object.values(g.units)) checkUnit(g, u, "stage check");
    if (/null/.test(JSON.stringify(g.stocks))) P.note("check", "stage check", "a stock is null (NaN)");
    const e = g.log[g.log.length - 1]; if (e && e.undo) { const back = E.undo(g), again = E.undo(JSON.parse(text)); if (JSON.stringify(back) !== JSON.stringify(again)) P.note("check", "undo", "Undo differs after saving"); }
    for (const [k, f] of Object.entries({ attention: E.attention, steps: E.steps, forecast: E.forecast, upcoming: E.upcoming, score: E.score, outlook: E.outlook, armyRows: E.armyRows })) P.safe(`page list ${k}`, () => f(g));
  }, side);

  /* ---------- the map: the coast road, the terrain and the railroad as the app has them ---------- */
  const MAP = E.map;
  P.near = (h) => MAP.near(h).filter((x) => MAP.land(x) && !MAP.crossing(h, x).water);
  P.dist = (a, b) => E.skyDist(a, b);
  /** The easiest way over land between two hexes for a motorized unit, as a list of hexes without the first. */
  const ways = new Map(), rough = { rough: 4, gravel: 2.5, mountain: 9, delta: 4, salt_marsh: 6, major_city: 1 };
  P.line = (a, b) => {
    const k = `${a}${b}`; if (ways.has(k)) return ways.get(k); if (a === b || !MAP.land(a) || !MAP.land(b)) return [];
    const best = new Map([[a, 0]]), from = new Map(), done = new Set(), heap = [[MAP.apart(a, b) / 2, a]];
    const push = (x) => { let i = heap.push(x) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; for (let i = 0; ;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[i], heap[c]] = [heap[c], heap[i]]; i = c; } } return t; };
    while (heap.length) { const [, h] = pop(); if (h === b) break; if (done.has(h)) continue; done.add(h); for (const x of P.near(h)) { const c = MAP.crossing(h, x), v = best.get(h) + (c.road ? 0.5 : c.track ? 1 : (rough[MAP.groundAt(x)] || 2) + (c.sides.some((y) => /escarpment|major_river/.test(y)) ? 40 : c.sides.length)); if (v < (best.has(x) ? best.get(x) : 1e9)) { best.set(x, v); from.set(x, h); push([v + MAP.apart(x, b) / 2, x]); } } }
    const out = []; if (from.has(b)) for (let h = b; h !== a; h = from.get(h)) out.unshift(h); ways.set(k, out); return out;
  };
  const WAY = ["A2802", "A2010", "A1816", "A2021", "A2629", "A4827", "B5504", "B5925", "C4807", "C4321", "C4021", "D3714", "E3613", "E1730"];
  P.road = [WAY[0]]; for (let i = 1; i < WAY.length; i++) for (const h of P.line(WAY[i - 1], WAY[i])) if (!P.road.includes(h)) P.road.push(h);
  P.at = (h) => P.road.indexOf(h);
  /** The railroad from Tobruk, where it is only planned, to Alexandria. */
  P.RAIL = [...MAP.printedLine()].reverse()[0] === "D3714" ? [...MAP.printedLine()].reverse() : MAP.printedLine();
  P.PLAN = MAP.along(["railPlan"], "D3615", "C4807").slice(1);
  /** Way between two hexes. Each part: [hex, on the road, the hex before]. */
  P.way = (a, b) => { let was = a; return P.line(a, b).map((h) => { const r = [h, MAP.crossing(was, h).road, was]; was = h; return r; }); };
  const top = (g, u) => normHex(E.topOf(g, u).hex); P.hexOf = top;
  P.fighters = (side) => { const g = P[side], m = new Map(); for (const u of Object.values(g.units)) if (E.isCombat(u) && !u.rp && E.toeOf(u) > 0) { const h = top(g, u); if (validHex(h)) m.set(h, [...(m.get(h) || []), u]); } return m; };
  /** Hexes the enemy controls: next to his combat units. */
  /** Hexes held only by units that are no combat units, such as engineers and headquarters without troops. */
  P.loners = (side) => { const g = P[side], mine = P.fighters(side), m = new Set(); for (const u of Object.values(g.units)) if (["engineer", "hq"].includes(u.cls) && !u.rp && E.toeOf(u) > 0) { const h = top(g, u); if (validHex(h) && !mine.has(h)) m.add(h); } return m; };
  P.zoc = (side) => { const out = new Set(), foe = P.fighters(other(side)); for (const h of foe.keys()) for (const x of P.near(h)) out.add(x); return { hold: new Set(foe.keys()), zoc: out, game: P[side] }; };
  /** The same by the rules (10.1): only a hex that does exert a Zone of Control, and only where it reaches. Kept until the enemy's game changes. */
  const zones = new WeakMap();
  /** May a patrol of this unit get there: five hexes at most, not through his hexes or Zones of Control but for those of the hex it goes to (16.22)? */
  P.scoutWay = (side, id, from, to) => {
    const g = P[side], foe = other(side), his = [...P.fighters(foe).keys()], shut = new Set(his); for (const h of his) if (h !== to && MAP.apart(h, from) <= 7) for (const x of P.zoneOf(foe, h).into) shut.add(x); for (const x of P.zoneOf(foe, to).into) if (!his.includes(x)) shut.delete(x); shut.add(to);
    const way = MAP.search(g, { ids: [id], from, avoid: [...shut], hops: 4 }); return P.near(to).some((h) => way.has(h));
  };
  P.zoneOf = (side, h) => { const g = P[side]; if (!zones.has(g)) zones.set(g, new Map()); const m = zones.get(g); if (!m.has(h)) m.set(h, MAP.zone(g, h)); return m.get(h); };
  P.trueZoc = (side) => { const foe = other(side), hold = new Set(P.fighters(foe).keys()), zoc = new Set(); for (const h of hold) for (const x of P.zoneOf(foe, h).into) zoc.add(x); return { hold, zoc, game: P[side] }; };
  const city = (h) => E.placeAt(P.cw, h).kind === "city";
  const steps = (list, z, full) => MAP.joined(list.map(([hex, , was]) => { const x = { ...MAP.stepOn((z && z.game) || P.cw, was, hex), zoc: z ? z.zoc.has(hex) : false }; return full && full.has(hex) && (x.path === "road" || x.path === "track") ? { ...x, path: "none" } : x; }));
  P.steps = steps;
  /** The farthest legal move of a stack along a way, stopping where the enemy controls. Returns the plan's result or null. */
  P.march = (...a) => P.run(P.marching(...a));
  P.marching = function* (side, what, ids, to, o = {}) {
    const g = P[side], u = g.units[ids[0]]; if (!u) return null; const from = top(g, u); if (!validHex(from) || from === to) return null;
    const z = o.convoy ? { hold: new Set(), zoc: new Set() } : P.zoc(side), all = P.way(from, to), way = []; const bar = P.zoc(side);
    for (const s of all) { if (bar.hold.has(s[0])) break; if (o.convoy && bar.zoc.has(s[0])) break; if (o.shy && bar.zoc.has(s[0])) break; way.push(s); if (bar.zoc.has(s[0])) break; } if (!way.length) return null;
    const full = P.crowded(side, ids), plan = (k) => P.proper(side, { ...E.newPlan(ids), half: o.half || "own", breakOff: o.breakOff || "none", steps: steps(way.slice(0, k), bar, full), water: o.water !== false });
    const cap = o.cp == null ? Infinity : o.cp, ok = (k) => { const r = E.planMove(g, plan(k)); return !!r && r.legal && (o.over || !(r.units.some((x) => x.dp > 0))) && r.total <= cap; };
    const near = (k) => { const r = E.planMove(g, plan(k)); return !!r && !r.issues.some((i) => i.level === "illegal" && !/Stacking Points/.test(i.text)) && (o.over || !r.units.some((x) => x.dp > 0)) && r.total <= cap; };
    let lo = 0, hi = way.length; if (ok(hi)) lo = hi; else { while (lo < hi - 1) { const m = Math.ceil((lo + hi) / 2); if (near(m)) lo = m; else hi = m; } if (!lo && ok(1)) lo = 1; for (let k = 0; lo > 0 && k < 8 && !ok(lo); k++) lo--; if (lo > 0 && !ok(lo)) lo = 0; }
    while (lo > 0 && o.stop && !o.stop(way[lo - 1][0])) lo--; if (!lo) { if (!o.quiet) { const r = E.planMove(g, plan(1)); if (r) for (const i of r.issues) if (i.level === "illegal") P.note("illegal", what, i.text, u.name); } return null; }
    const r = yield* P.moving(side, what, plan(lo), o); return r && { ...r, hex: way[lo - 1][0], left: way.length - lo };
  };

  /* ---------- running ---------- */
  P.start = (seed, scenario = "campaign") => {
    const first = REF.scenarios.find((x) => x.id === scenario);
    P.reseed(seed); P.found = {}; P.stats = {}; P.diary = []; P.ref = {}; P.ref.wins = first.group === "62" ? "cw" : first.group === "60" ? undefined : "ax";
    for (const s of SIDES) { const g = E.newGame({ id: `play-${s}`, name: `Playthrough ${s}`, side: s, gt: first.gt, ops: first.ops }); g.scenario = scenario; P[s] = g; }
    for (const m of P.modules) if (m.setup) for (const s of SIDES) P.safe(`set-up ${m.name}`, () => m.setup(s), s);
  };
  /** One Operations Stage for both players, in the order of the rules. Modules hook in by phase. */
  P.PHASES = ["turn", "weather", "organize", "sea", "air", "move", "land", "trucks", "rail", "repair", "patrol", "close"];
  P.stage = () => {
    for (const ph of P.PHASES) for (const m of P.modules) if (m[ph]) {
      if (m.both && m.both.includes(ph)) P.safe(`${m.name} ${ph}`, () => m[ph](), "cw"); else for (const s of P.order()) P.safe(`${m.name} ${ph}`, () => { const b = (P.brains || {})[s], own = b && b[`${m.name}.${ph}`]; if (own) own.call(b, () => m[ph](s, other(s))); else m[ph](s, other(s)); }, s);
    }
    for (const s of SIDES) { if (!P.fast) { P.leftover(s); if (P[s].ops === 3) P.audit(s); } if (P[s].gt === 111 && P[s].ops === 3) { P.ref.over = true; continue; } P.safe("end of stage", () => { P[s] = E.trimLog(E.endStage(P[s]), 1); const l = P[s].log; if (l.length > 400) P[s].log = l.slice(-200); }, s); }
    if (P.cw.gt !== P.ax.gt || P.cw.ops !== P.ax.ops) P.note("check", "clock", "the two games are in different stages");
  };
  P.order = () => (P.ref.first === "ax" ? ["ax", "cw"] : ["cw", "ax"]);
  /** What the app still asks for when the stage ends. */
  P.leftover = (s) => P.safe("attention", () => { for (const a of E.attention(P[s])) if (a.level !== "note") P.note("due", "left at the end of a stage", a.text.replace(/^[^:]{0,200}?: (?=[a-z])/, "")); }, s);
  P.save = () => JSON.stringify({ cw: P.cw, ax: P.ax, ref: P.ref, found: P.found, stats: P.stats, diary: P.diary, rng: P.rng(), seed: P.seed });
  P.load = (t) => { const x = JSON.parse(t); for (const k of ["cw", "ax", "ref", "found", "stats", "diary", "seed"]) P[k] = x[k]; P.setRng(x.rng); };
  P.other = other; P.SIDES = SIDES; root.P = P;
})(typeof window !== "undefined" ? window : globalThis);
