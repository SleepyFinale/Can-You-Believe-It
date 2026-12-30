/* Matches between computer players: who plays which side, when a game ends, and what it is worth. */
(function (P) {
  "use strict";
  const E = window.CNA, { REF, sum, normHex, validHex, SUPPLIES } = E, G = (s) => P[s], C = REF.campaign, hexOf = (g, u) => normHex(E.topOf(g, u).hex);
  P.brains = { cw: null, ax: null };                     // null: the simple player of land.js and base.js
  P.makers = {};                                          // name -> (side, settings) => player

  /** Last stage of each scenario. */
  P.ENDS = { graziani: [6, 3], "italian-campaign": [20, 3], "race-for-tobruk": [38, 3], crusader: [65, 1], "last-chance": [102, 3], "long-retreat": [111, 1], campaign: [111, 3], "desert-fox-campaign": [111, 3] };
  /** Places that score, with what they are worth to each side. */
  P.prizes = (scenario) => {
    if (scenario === "graziani") return [["Alexandria", ["E3613", "E3714"], 60, 0], ["Mersa Matruh", ["D3714"], 40, 0], ["Siwa", ["C0127"], 15, 10], ["Sidi Barrani", ["C4131"], 20, 0], ["Sollum", ["C4021"], 5, 15], ["Fort Maddalena", ["C3019"], 5, 10], ["Giarabub", ["C1014"], 5, 0], ["Bardia", ["C4321"], 0, 30], ["Tobruk", ["C4807"], 0, 60]].map(([name, hexes, ax, cw]) => ({ name, hexes, ax, cw }));
    const l = C.short[scenario]; return l ? l.map((p) => ({ ...p, cw: p.cw || 0, ax: p.ax || 0 })) : C.hold.map((p) => ({ name: p.name, hexes: [p.hex], ax: p.ax, cw: p.cw }));
  };
  /** The supply test of 64.73 at one place: stores and water for a Game-Turn, ammunition to fire three times. The fuel for 20 CP that it also asks of vehicles is left out. */
  P.kept = (s, hex) => {
    const g = G(s), here = Object.values(g.units).filter((u) => u.cls !== "convoy" && hexOf(g, u) === hex), men = here.filter((u) => E.isCombat(u) && !u.rp && E.toeOf(u) >= 1); if (!men.length) return 0;
    const has = (k) => E.have(g, hex, k) + sum(here, (u) => Number(u.cargo[k]) || 0), eat = E.placeAt(g, hex).kind === "oasis" ? 0 : 4 * Math.min(...men.map((u) => E.toeOf(u))), fire = 3 * Math.min(...men.map((u) => E.oneFire(u))), wet = 3 * Math.min(...men.map((u) => sum(E.waterFor({ ...u, stage: E.emptyStage(), flags: E.emptyFlags() }, false, g.rulings), (x) => x.n)));
    return has("stores") >= eat && has("ammo") >= fire && has("water") >= wet ? 1 : 0.5;                                    // a hungry garrison holds the place, but it would not count
  };
  P.holder = (hexes) => { const at = (s) => hexes.some((h) => (P.fighters(s).get(h) || []).some((u) => E.toeOf(u) >= 1)), a = at("ax"), c = at("cw"); return a && !c ? "ax" : c && !a ? "cw" : ""; };
  /** Victory Points of both sides now. `strict` counts only what passes the supply test. */
  P.points = (scenario, strict = true) => {
    const out = { cw: 0, ax: 0, at: {} };
    for (const p of P.prizes(scenario)) { const who = P.holder(p.hexes); if (!who) continue; const k = strict ? Math.max(...p.hexes.map((h) => P.kept(who, h))) : 1; out[who] += p[who] * (k === 1 ? 1 : 0.25); out.at[p.name] = who + (k === 1 ? "" : "?"); }
    return out;
  };
  /** The two sudden wins of the campaigns (64.71, 64.72), looked at after every stage. "Supply" here means a dump within reach by road; whether that dump itself can still be filled from Tobruk or Tripoli is not followed up, and Axis units still in Tripoli do not count.
   *  Axis: every hex of Alexandria and Cairo for a Game-Turn. Commonwealth, from Game-Turn 35: no Axis combat unit on the map within 60 CP of a dump. */
  P.DELTA = ["E3613", "E3714", "E1730", "E1829", "E1830", "E1930", "E1931"];
  P.sudden = () => {
    if (!/campaign$/.test(P.scenario) || P.scenario === "italian-campaign") return ""; const dumps = Object.keys(G("ax").stocks).filter((h) => validHex(h) && E.placeAt(G("ax"), h).dump === "real"), reach = P.strong.field(dumps, true), near = (h, n) => P.strong.cost(reach, h) <= n, men = P.fighters("ax");
    const held = (h) => (men.get(h) || []).some((u) => E.toeOf(u) >= 1); P.ref.delta = P.DELTA.every((h) => held(h) && near(h, 90)) ? (P.ref.delta || 0) + 1 : 0; if (P.ref.delta >= 3) return "ax";
    if (P.cw.gt >= 35 && ![...men.entries()].some(([h, l]) => validHex(h) && l.some((u) => E.isCombat(u) && E.toeOf(u) >= 1) && near(h, 60))) return "cw"; return "";
  };
  P.army = (s) => sum(Object.values(G(s).units).filter((u) => E.isCombat(u) && !u.rp && validHex(hexOf(G(s), u))), E.toeOf);
  /** For finding out where an army goes: TOE points lost by each side, by what was being done. */
  P.ledger = () => {
    const safe = P.safe, book = { cw: {}, ax: {} }, count = (s) => sum(Object.values(P[s].units), (u) => (E.isCombat(u) ? E.toeOf(u) : 0)); let inner = { cw: 0, ax: 0 };
    P.safe = (what, fn, side) => { if (!P.cw || !P.ax) return safe(what, fn, side); const was = { cw: count("cw"), ax: count("ax") }, outer = inner; inner = { cw: 0, ax: 0 }; try { return safe(what, fn, side); } finally { for (const s of P.SIDES) { const all = count(s) - was[s], own = all - inner[s]; if (Math.abs(own) > 1e-9) book[s][what] = Math.round((book[s][what] || 0) + own); outer[s] += all; } inner = outer; } };
    P.book = book;
  };
  /** Milliseconds by what was being done, without what was done inside it. P.watch(object, names) adds plain functions. */
  P.clock = () => { const safe = P.safe, book = (P.times = {}); let inner = 0; const time = (what, fn) => { const t = performance.now(), outer = inner; inner = 0; try { return fn(); } finally { const all = performance.now() - t; book[what] = (book[what] || 0) + all - inner; inner = outer + all; } }; P.safe = (what, fn, side) => time(what, () => safe(what, fn, side)); P.watch = (o, names) => { for (const n of names) { const f = o[n]; o[n] = (...a) => time(`fn ${n}`, () => f(...a)); } }; };
  P.setPlayer = (s, o) => { const make = P.makers[o.name]; if (!make && o.name !== "simple") throw new Error(`No player called ${o.name}`); P.brains[s] = make ? make(s, o.set || {}) : null; };
  /** One whole game. job: { cw, ax: {name, set}, seed, scenario, to, diary }. */
  P.match = async (job, say) => {
    const t0 = performance.now(), end = P.ENDS[job.scenario], to = job.to ? [job.to, 3] : end; if (job.losses) P.ledger(); if (job.clock) { P.clock(); P.watch(E, ["assault", "planMove", "ours", "distribute", "transfer", "forecast", "commitMove", "clone", "formation"]); P.watch(E.map, ["search", "zone"]); } P.fast = true; P.tell = !!job.diary; P.scenario = job.scenario; P.start(job.seed, job.scenario); for (const s of P.SIDES) P.setPlayer(s, job[s]);
    const line = []; let sudden = ""; while (!P.ref.over && (P.cw.gt < to[0] || (P.cw.gt === to[0] && P.cw.ops <= to[1]))) { P.stage(); sudden = P.sudden(); if (sudden) break; if (P.cw.ops === 1) { const v = P.points(job.scenario); line.push([P.cw.gt, v.cw, v.ax, Math.round(P.army("cw")), Math.round(P.army("ax"))]); if (say && job.say) say(`seed ${job.seed} GT ${P.cw.gt}: ${JSON.stringify(line[line.length - 1])}`); } }
    const v = P.points(job.scenario), faults = Object.values(P.found).filter((f) => ["throw", "check"].includes(f.kind)), pick = (re) => Object.fromEntries(Object.entries(P.stats).filter(([k]) => re.test(k)));
    return { cw: v.cw, ax: v.ax, sudden, ended: [P.cw.gt, P.cw.ops], margin: v.cw - v.ax + (sudden ? (sudden === "cw" ? 1000 : -1000) : 0), verdict: sudden ? (sudden === "cw" ? "Commonwealth, at once" : "Axis, at once") : v.cw === v.ax ? "draw" : v.cw > v.ax ? "Commonwealth" : "Axis", note: Object.entries(v.at).map(([k, x]) => `${k} ${x}`).join(", "), toe: { cw: P.army("cw"), ax: P.army("ax") }, line, seconds: (performance.now() - t0) / 1000,
      faults: faults.map((f) => `${f.kind} ${f.what}: ${f.text} x${f.n} ${f.more || ""}`.slice(0, 400)), stats: pick(/^(assault|barrage|surrender|retreat|computer|anti-armor|units move|convoy)/), ...(job.diary ? { diary: P.diary } : {}), ...(job.clock ? { times: Object.fromEntries(Object.entries(P.times).sort((a, b) => b[1] - a[1]).slice(0, 28).map(([k, v]) => [k, Math.round(v)])) } : {}), ...(job.losses ? { book: P.book } : {}), ...(job.eval ? { value: (0, eval)(job.eval) } : {}) };
  };
})(window.P);
