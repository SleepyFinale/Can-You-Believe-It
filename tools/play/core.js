/* Two-sided playthrough: one game object per player, as at a real table, and a referee that passes results between them.
 * Everything goes through the app's own actions. What an action refuses, finds illegal or throws is written down in P.found. */
(function (root) {
  "use strict";
  const E = root.CNA, { REF, normHex, validHex } = E;
  const SIDES = ["cw", "ax"], other = (s) => (s === "cw" ? "ax" : "cw");
  const P = { cw: null, ax: null, ref: {}, found: {}, stats: {}, diary: [], modules: [], strict: true, seed: 1 };

  /* ---------- dice that can be repeated ---------- */
  let state = 1; const rand = () => { state = (state + 0x6d2b79f5) | 0; let t = Math.imul(state ^ (state >>> 15), 1 | state); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  P.reseed = (n) => { state = P.seed = n | 0; }; P.rng = () => state; P.setRng = (n) => { state = n; };
  P.rand = rand; P.d6 = () => 1 + Math.floor(rand() * 6); P.d66 = () => 10 * P.d6() + P.d6(); P.pick = (l) => l[Math.floor(rand() * l.length)]; P.dice = (n) => Array.from({ length: n }, P.d6);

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
  P.safe = (what, fn, side = P.now) => { const was = P.now; P.now = side; try { return fn(); } catch (e) { P.note("throw", what, e.message, String(e.stack || "").split("\n").slice(1, 5).join(" < ")); return undefined; } finally { P.now = was; } };
  /** What stands in the way of an action, without doing it. */
  P.why = (a, levels = ["stop", "illegal"]) => a.issues.filter((i) => levels.includes(i.level)).map((i) => i.text);
  /** Play an action for one side. `make(game)` returns it. Refused or illegal actions are written down, not played.
   *  o.quiet: a try whose refusal is part of the search, so it is not written down. */
  P.act = (side, what, make, o = {}) => P.safe(what, () => {
    const g = P[side], a = make(g); if (!a) { P.note("throw", what, "returned nothing"); return null; }
    for (const i of a.issues) if (i.level === "unknown") P.note("unknown", what, i.text);
    if (a.blocked || !a.legal) { P.count(`refused ${what}`); if (!o.quiet) for (const i of a.issues) if (["stop", "illegal"].includes(i.level)) P.note(i.level, what, i.text, a.title); return null; }
    P[side] = E.enact(g, a); P.count(what); P.check(side, what); return a;
  }, side) || null;
  /** A move through the planner. Rolls the breakdown dice it asks for. */
  P.move = (side, what, plan, o = {}) => P.safe(what, () => {
    const g = P[side], r = E.planMove(g, plan); if (!r) { P.note("throw", what, "no plan"); return null; }
    for (const i of r.issues) if (i.level === "unknown") P.note("unknown", what, i.text);
    if (!r.legal) { P.count(`refused ${what}`); if (!o.quiet) for (const i of r.issues) if (i.level === "illegal") P.note("illegal", what, i.text, r.tops.map((id) => g.units[id].name).join(", ")); return null; }
    const rolls = {}; for (const x of r.groups) if (x.due) rolls[x.key] = P.d66();
    P[side] = E.commitMove(g, plan, rolls); P.count(what); P.check(side, what); return r;
  }, side) || null;

  /* ---------- checks after every action ---------- */
  const bad = (n) => typeof n !== "number" || !Number.isFinite(n) || n < -1e-6;
  function checkUnit(g, u, what) {
    const no = (t) => P.note("check", what, t, u.name);
    for (const t of E.TRUCKS) if (bad(u.trucks[t])) no(`trucks ${t} = ${u.trucks[t]}`); for (const s of E.SUPPLIES) if (bad(u.cargo[s])) no(`cargo ${s} = ${u.cargo[s]}`);
    if (bad(u.fuel)) no(`fuel = ${u.fuel}`); else if (u.fuel > E.tankCapacity(u, g.rulings) + 1e-6) no("more fuel than the tanks hold");
    for (const x of u.groups) if (bad(x.toe)) no(`TOE = ${x.toe}`); if (!Number.isFinite(u.coh)) no(`cohesion = ${u.coh}`);
    if (u.parent && !g.units[u.parent]) no("attached to a unit that is gone"); if (u.hex && !validHex(normHex(u.hex))) no(`hex = ${u.hex}`);
    if (E.truckLoad(u.cargo, u.trucks) > 1 + 1e-6 && E.SUPPLIES.some((s) => u.cargo[s] > 0)) no("carries more than its trucks can hold");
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

  /* ---------- the map: the app has none, so the coast is taken as one road over clear ground ---------- */
  const grid = (h) => { const r = +h.slice(1, 3); return [r, +h.slice(3) + 33 * "ABCDE".indexOf(h[0]) - (r % 2 ? 0.5 : 0)]; };
  const cell = (r, x) => { const c = x + (r % 2 ? 0.5 : 0), m = Math.floor((c - 1) / 33); return m < 0 || m > 4 || r < 0 || r > 99 ? null : `ABCDE`[m] + String(r).padStart(2, "0") + String(c - 33 * m).padStart(2, "0"); };
  P.near = (h) => { const [r, x] = grid(h); return [[r, x - 1], [r, x + 1], [r - 1, x - 0.5], [r - 1, x + 0.5], [r + 1, x - 0.5], [r + 1, x + 0.5]].map(([a, b]) => cell(a, b)).filter(Boolean); };
  P.dist = (a, b) => E.skyDist(a, b);
  /** Hexes from a to b, b included, a left out. */
  P.line = (a, b) => { const out = []; let h = a; while (h !== b && out.length < 400) { h = P.near(h).sort((x, y) => P.dist(x, b) - P.dist(y, b) || x.localeCompare(y))[0]; out.push(h); } return out; };
  const WAY = ["A2802", "A2703", "A2109", "A2010", "A1816", "A2021", "A2629", "A2928", "A4130", "A4827", "B5504", "B5925", "C4807", "C4321", "C4021", "C3922", "C3926", "C4131", "D3714", "E3613", "E1730"];
  P.road = [WAY[0]]; for (let i = 1; i < WAY.length; i++) for (const h of P.line(WAY[i - 1], WAY[i])) if (!P.road.includes(h)) P.road.push(h);
  P.at = (h) => P.road.indexOf(h);
  /** Way between two hexes: over open ground to the road, along it, and off again. Each part: [hex, on the road]. */
  P.way = (a, b) => {
    if (a === b) return []; const ia = P.at(a), ib = P.at(b), near = (h) => P.road.map((x, i) => [P.dist(h, x), i]).sort((x, y) => x[0] - y[0])[0], [da, na] = ia >= 0 ? [0, ia] : near(a), [db, nb] = ib >= 0 ? [0, ib] : near(b);
    if (P.dist(a, b) <= da + db + Math.abs(na - nb) / 2) return P.line(a, b).map((h) => [h, false]);
    const out = da ? P.line(a, P.road[na]).map((h) => [h, false]) : []; for (let i = na; i !== nb;) { i += Math.sign(nb - na); out.push([P.road[i], true]); } if (db) out.push(...P.line(P.road[nb], b).map((h) => [h, false])); return out;
  };
  const top = (g, u) => normHex(E.topOf(g, u).hex); P.hexOf = top;
  P.fighters = (side) => { const g = P[side], m = new Map(); for (const u of Object.values(g.units)) if (E.isCombat(u) && !u.rp && E.toeOf(u) > 0) { const h = top(g, u); if (validHex(h)) m.set(h, [...(m.get(h) || []), u]); } return m; };
  /** Hexes the enemy controls: next to his combat units. */
  P.zoc = (side) => { const out = new Set(), foe = P.fighters(other(side)); for (const h of foe.keys()) for (const x of P.near(h)) out.add(x); return { hold: new Set(foe.keys()), zoc: out }; };
  const city = (h) => E.placeAt(P.cw, h).kind === "city";
  const steps = (list, z) => { const out = []; for (const [hex, road] of list) { const zoc = z ? z.zoc.has(hex) : false, last = out[out.length - 1], path = road ? "road" : "none"; if (last && last.path === path && !zoc && !last.zoc && last.terrain === "clear" && !city(hex)) { last.n++; last.hex = hex; } else out.push({ ...E.newStep(), hex, path, terrain: city(hex) ? "major_city" : "clear", zoc }); } return out; };
  P.steps = steps;
  /** The farthest legal move of a stack along a way, stopping where the enemy controls. Returns the plan's result or null. */
  P.march = (side, what, ids, to, o = {}) => {
    const g = P[side], u = g.units[ids[0]]; if (!u) return null; const from = top(g, u); if (!validHex(from) || from === to) return null;
    const z = o.convoy ? { hold: new Set(), zoc: new Set() } : P.zoc(side), all = P.way(from, to), way = []; const bar = P.zoc(side);
    for (const s of all) { if (bar.hold.has(s[0])) break; if (o.convoy && bar.zoc.has(s[0])) break; if (o.shy && bar.zoc.has(s[0])) break; way.push(s); if (bar.zoc.has(s[0])) break; } if (!way.length) return null;
    const plan = (k) => ({ ...E.newPlan(ids), half: o.half || "own", breakOff: o.breakOff || "none", steps: steps(way.slice(0, k), bar), water: o.water !== false });
    const cap = o.cp == null ? Infinity : o.cp, ok = (k) => { const r = E.planMove(g, plan(k)); return !!r && r.legal && (o.over || !(r.units.some((x) => x.dp > 0))) && r.total <= cap; };
    const near = (k) => { const r = E.planMove(g, plan(k)); return !!r && !r.issues.some((i) => i.level === "illegal" && !/Stacking Points/.test(i.text)) && (o.over || !r.units.some((x) => x.dp > 0)) && r.total <= cap; };
    let lo = 0, hi = way.length; if (ok(hi)) lo = hi; else { while (lo < hi - 1) { const m = Math.ceil((lo + hi) / 2); if (near(m)) lo = m; else hi = m; } if (!lo && ok(1)) lo = 1; for (let k = 0; lo > 0 && k < 8 && !ok(lo); k++) lo--; if (lo > 0 && !ok(lo)) lo = 0; }
    while (lo > 0 && o.stop && !o.stop(way[lo - 1][0])) lo--; if (!lo) { if (!o.quiet) { const r = E.planMove(g, plan(1)); if (r) for (const i of r.issues) if (i.level === "illegal") P.note("illegal", what, i.text, u.name); } return null; }
    return P.safe(what, () => { const r = P.move(side, what, plan(lo), o); return r && { ...r, hex: way[lo - 1][0], left: way.length - lo }; }, side);
  };

  /* ---------- running ---------- */
  P.start = (seed) => {
    P.reseed(seed); P.found = {}; P.stats = {}; P.diary = []; P.ref = {};
    for (const s of SIDES) { const g = E.newGame({ id: `play-${s}`, name: `Playthrough ${s}`, side: s, gt: 1, ops: 1 }); g.scenario = "campaign"; P[s] = g; }
    for (const m of P.modules) if (m.setup) for (const s of SIDES) P.safe(`set-up ${m.name}`, () => m.setup(s), s);
  };
  /** One Operations Stage for both players, in the order of the rules. Modules hook in by phase. */
  P.PHASES = ["turn", "weather", "organize", "sea", "air", "land", "trucks", "rail", "repair", "patrol", "close"];
  P.stage = () => {
    for (const ph of P.PHASES) for (const m of P.modules) if (m[ph]) {
      if (m.both && m.both.includes(ph)) P.safe(`${m.name} ${ph}`, () => m[ph](), "cw"); else for (const s of P.order()) P.safe(`${m.name} ${ph}`, () => m[ph](s, other(s)), s);
    }
    for (const s of SIDES) { P.leftover(s); if (P[s].ops === 3) P.audit(s); if (P[s].gt === 111 && P[s].ops === 3) { P.ref.over = true; continue; } P.safe("end of stage", () => { P[s] = E.trimLog(E.endStage(P[s]), 1); const l = P[s].log; if (l.length > 400) P[s].log = l.slice(-200); }, s); }
    if (P.cw.gt !== P.ax.gt || P.cw.ops !== P.ax.ops) P.note("check", "clock", "the two games are in different stages");
  };
  P.order = () => (P.ref.first === "ax" ? ["ax", "cw"] : ["cw", "ax"]);
  /** What the app still asks for when the stage ends. */
  P.leftover = (s) => P.safe("attention", () => { for (const a of E.attention(P[s])) if (a.level !== "note") P.note("due", "left at the end of a stage", a.text.replace(/^[^:]{0,200}?: (?=[a-z])/, "")); }, s);
  P.save = () => JSON.stringify({ cw: P.cw, ax: P.ax, ref: P.ref, found: P.found, stats: P.stats, diary: P.diary, rng: P.rng(), seed: P.seed });
  P.load = (t) => { const x = JSON.parse(t); for (const k of ["cw", "ax", "ref", "found", "stats", "diary", "seed"]) P[k] = x[k]; P.setRng(x.rng); };
  P.other = other; P.SIDES = SIDES; root.P = P;
})(typeof window !== "undefined" ? window : globalThis);
