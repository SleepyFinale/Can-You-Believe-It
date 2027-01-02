/* The printed map (maps A to E): terrain, hexsides, coast, villages, distances and routes.
 * The facts are in mapdata.js, built by tools/build_map.py from the public-domain data of the CNA Living Rules project and checked against the printed sheets. */
(function (root) {
  "use strict";
  const E = root.CNA, M = root.CNA_MAP, { REF, normHex, validHex } = E;
  const GROUND = { ".": "clear", g: "gravel", s: "salt_marsh", v: "heavy_vegetation", r: "rough", m: "mountain", d: "delta", e: "desert", M: "major_city", w: "swamp", "~": "sea" }, SHEETS = "ABCDE", WIDE = 33;
  const lies = (h) => ({ s: SHEETS.indexOf(h[0]), r: +h.slice(1, 3), c: +h.slice(3) }), pad = (n) => String(n).padStart(2, "0");
  /** Column counted from the west edge of map A. */
  const east = (h) => { const p = lies(h); return WIDE * p.s + p.c; };
  const nameAt = (r, x) => { if (r < 1 || x < 1) return ""; const i = Math.min(SHEETS.length - 1, Math.floor((x - 1) / WIDE)), row = M.rows[SHEETS[i]][r - 1], c = x - WIDE * i; return row && c <= row.length ? SHEETS[i] + pad(r) + pad(c) : ""; };
  /** The last printed column of maps A to D is the first of the next map: A4834 is B4801. */
  function onSheet(text) { const h = normHex(text); if (!validHex(h)) return h; const p = lies(h); return p.c === 34 && h[0] !== "E" ? nameAt(p.r, east(h)) || h : h; }

  /** The same without the check, for numbers already known to be hexes. */
  const one = (h) => (h && h[0] !== "E" && h.slice(3) === "34" && validHex(h) ? nameAt(+h.slice(1, 3), east(h)) || h : h);

  const letter = (h) => { if (!validHex(h)) return " "; const p = lies(h), row = M.rows[h[0]][p.r - 1]; return (row && row[p.c - 1]) || " "; };
  /** Terrain of a hex, "sea", or null for a number that is not on the map. North of the printed coast everything is sea. */
  function groundAt(hex) { const h = one(hex), x = letter(h); if (x !== " ") return GROUND[x]; if (!validHex(h)) return null; const p = lies(h); return p.r <= M.rows[h[0]].length && p.r > 0 && p.c > 0 && p.c <= WIDE ? "sea" : null; }
  const land = (h) => { const t = groundAt(h); return !!t && t !== "sea"; };
  const COAST = new Set(M.coast), KIND = new Map(Object.entries(M.settled).flatMap(([k, l]) => l.map((h) => [h, k])));
  const coastal = (h) => COAST.has(one(h)), kindOn = (h) => KIND.get(one(h)) || "";
  function near(h) {
    const p = lies(h), x = east(h), w = p.r % 2 ? 1 : 0;                 // odd rows stand half a hex west
    return [[0, -1], [0, 1], [-1, -w], [-1, 1 - w], [1, -w], [1, 1 - w]].map(([dr, dx]) => nameAt(p.r + dr, x + dx)).filter(Boolean);
  }
  const touch = (a, b) => near(a).includes(one(b));
  function apart(a, b) { const p = [a, b].map((h) => [lies(h).r, 2 * east(h) - (lies(h).r % 2)]), dr = Math.abs(p[0][0] - p[1][0]); return dr + Math.max(0, (Math.abs(p[0][1] - p[1][1]) - dr) / 2); }
  /** Libya or Egypt: the border runs over map C. */
  function country(h) { const p = lies(h); return h[0] === "C" ? (M.egypt[p.r - 1] != null && p.c >= M.egypt[p.r - 1] ? "Egypt" : "Libya") : h[0] < "C" ? "Libya" : "Egypt"; }

  const SIDE = {}; for (const [k, l] of Object.entries(M.sides)) for (const x of l) (SIDE[x] = SIDE[x] || []).push(k);
  const NONE = [];
  /** What is printed on the hexside between two neighbours, seen by a unit going from a to b. */
  function crossing(from, to) {
    const a = one(from), b = one(to);
    const there = SIDE[a + b] || NONE, back = SIDE[b + a] || NONE, all = [...there, ...back], has = (k) => all.includes(k), sides = [];
    for (const k of ["ridge", "wadi", "major_river", "minor_river"]) if (has(k)) sides.push(k);
    for (const k of ["slope", "escarpment"]) { if (there.includes(k)) sides.push(`down_${k}`); if (back.includes(k)) sides.push(`up_${k}`); }     // written from the higher hex
    return { sides, road: has("road"), track: has("track"), rail: has("rail"), roadPlan: has("road_plan"), railPlan: has("rail_plan"), water: has("water") };
  }
  /** A road is printed in this hex. */
  const paved = (h) => near(h).some((q) => crossing(h, q).road), unfinished = (h) => near(h).some((q) => crossing(h, q).roadPlan);
  const NEVER = new Set();
  /** Ways along which a unit can go from a to b now, with roads built or bombed in this game (8.47, 24.5). */
  function pathsOf(game, a, b, net = null) {
    const x = crossing(a, b), w = [a, b].map((h) => E.worksAt(game, h)), cut = w.some((y) => y.road === "cut"), built = x.roadPlan && w.some((y) => y.road === "built") && w.every((y, i) => y.road === "built" || (y.road !== "cut" && paved(i ? b : a))), out = [];
    if ((x.road || built) && !cut) out.push("road"); if (x.track || x.roadPlan || (x.road && cut)) out.push("track"); if (x.rail || (x.railPlan && (w.every((y) => y.rail === "built") || ((net || E.railNet(game).near).get(a) || NEVER).has(b)))) out.push("rail");
    return [...out, "none"];
  }
  /** One step of a plan, as the map shows it. */
  function stepOn(game, a, b, path, net) {
    const w = E.worksAt(game, b), ways = pathsOf(game, a, b, net);
    return { ...E.newStep(), hex: b, terrain: groundAt(b), path: path || ways[0], sides: crossing(a, b).sides, mine: ["real", "dummy"].includes(w.mine) ? "friendly" : w.mine === "enemy" ? "enemy" : "none" };
  }

  /* ---------- the best way (8.1, 8.3) ---------- */
  /** Searches outward from a hex, as far as `to` if it is given, else to every hex within `limits` (CP for each of `ids`) and `hops` hexes. Returns hex -> { cp, cps, bp, n, from, step }: cps is the total of each formation, cp the highest.
   * `stops`: a Set of hexes that end the move, such as an enemy Zone of Control (8.14); `held`: they start in one, so they may not go straight into another (8.15), but for `cleared` hexes, which combat has just emptied (10.24). `crowded`: hexes where too many units stand on the road (9.33). */
  function search(game, { ids, from, to, want = "cp", avoid = [], limits = [], hops = Infinity, stops = null, held = false, cleared = null, crowded = null }) {
    const rulings = { ...E.defaultRulings(), ...game.rulings }, tops = ids.filter((id) => game.units[id]), forms = tops.map((id) => E.formation(game, [id])), closed = new Set(avoid.filter((h) => h !== from));
    const engineer = forms.some((f) => f.members.some((m) => m.u.cls === "engineer" || (m.u.eng && m.u.side === "cw"))), kept = new Map(), wx = new Map(), net = E.railNet(game).near;
    const west = tops.some((id) => game.units[id].side === "cw"), barred = (h) => h[0] === "A" && west && east(h) - (lies(h).r % 2 ? 0.5 : 0) < 8.5;                                     // 8.19
    const cost = (step, prev) => {
      const s = step.hex[0]; if (!wx.has(s)) wx.set(s, E.weatherAt(game, step.hex)); const weather = wx.get(s), key = [step.terrain, step.path, step.sides, step.mine, prev === "salt_marsh" || prev === "delta" ? prev : "", weather].join();
      if (!kept.has(key)) { const all = (forms.length ? forms : [null]).map((form) => (form ? E.stepCost(step, { rulings, form, weather, engineer, prevTerrain: prev }) : { cp: 1, bp: 1, bad: [], unknown: [] })); kept.set(key, all.some((x) => x.bad.length || x.unknown.length) ? null : { cp: Math.max(...all.map((x) => x.cp)), cps: all.map((x) => x.cp), bp: all[0].bp }); }
      return kept.get(key);
    };
    const best = new Map([[from, { v: 0, cp: 0, cps: forms.map(() => 0), bp: 0, n: 0 }]]), done = new Set(), heap = [[0, from]];
    const push = (x) => { let i = heap.push(x) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; for (let i = 0; ;) { let k = 2 * i + 1; if (k >= heap.length) break; if (k + 1 < heap.length && heap[k + 1][0] < heap[k][0]) k++; if (heap[i][0] <= heap[k][0]) break; [heap[i], heap[k]] = [heap[k], heap[i]]; i = k; } } return top; };
    while (heap.length) {
      const [, a] = pop(); if (done.has(a)) continue; done.add(a); if (to && a === to) break; const at = best.get(a), prev = groundAt(a); if (at.n >= hops || (stops && at.n && stops.has(a))) continue;
      for (const b of near(a)) {
        if (done.has(b) || closed.has(b) || !land(b) || barred(b) || crossing(a, b).water || (held && !at.n && stops && stops.has(b) && !(cleared && cleared.has(b)))) continue;
        for (const path of pathsOf(game, a, b, net)) {
          if (crowded && (path === "road" || path === "track") && crowded.has(b)) continue;
          const step = stepOn(game, a, b, path, net), c = cost(step, prev); if (!c) continue; const cps = c.cps.map((x, i) => (at.cps[i] || 0) + x); if (cps.some((x, i) => x > (limits[i] == null ? Infinity : limits[i]) + 1e-9)) continue;
          const add = want === "bp" ? c.bp + c.cp / 1e3 : want === "hexes" ? 1 + c.cp / 1e3 : c.cp + c.bp / 1e3, v = at.v + add, old = best.get(b); if (!old || v < old.v - 1e-9) { best.set(b, { v, cp: Math.max(...cps), cps, bp: at.bp + c.bp, n: at.n + 1, from: a, step }); push([v, b]); }
        }
      }
    }
    return best;
  }
  /** Shortest way over land for these units. `want`: "cp" fewest Capability Points, "bp" fewest Breakdown Points, "hexes" fewest hexes. `avoid`: hexes to keep out of. */
  function way(game, o) {
    const { from, to } = o; if (!land(from) || !land(to)) return null; const best = search(game, o), end = best.get(to); if (!end) return null; const steps = []; for (let h = to; h !== from; h = best.get(h).from) steps.unshift(best.get(h).step); return { cp: end.cp, bp: end.bp, n: end.n, steps };
  }
  /** Every hex these units can reach now in our own half, by the cheapest way in CP. Each has a band: "in" their CPA, "over" it (Disorganization), or "dry" (more fuel than they have).
   * Hexes where the enemy was seen are left out. His Zones of Control are not known here. */
  function reach(game, ids) {
    const first = game.units[ids[0]], from = first ? onSheet(E.topOf(game, first).hex) : ""; if (!first || !land(from)) return null;
    const base = E.planMove(game, { ...E.newPlan(ids), startTerrain: groundAt(from), steps: [], extraCp: 0.5 }); if (!base) return null; const rulings = { ...E.defaultRulings(), ...game.rulings };
    const held = (m) => m.u.stage.reserve === "I", used = (m) => m.u.stage.own + m.u.stage.enemy, all = base.parts.flatMap((x) => x.form.members), state = all.map((m) => m.u.stage.contact), leave = state.includes("engaged") ? 4 : state.includes("contact") ? 2 : 0;
    // Each formation pays its own costs and answers to its own limits, as in planMove. A unit in Reserve I moves its one hex whatever the CP (18.22).
    const parts = base.parts.map((x) => {
      const free = rulings.reserveHex === "free" && x.form.members.every(held), cpa = x.form.cpa, caps = x.form.members.flatMap((m) => {
        const stop = E.ceilingFor(m.u, m.p, cpa, rulings), out = cpa == null ? [0] : []; if (stop && (!held(m) || !stop.total)) out.push(stop.left); if (!stop && !held(m) && cpa != null) out.push(cpa * 1.5 - used(m));
        if (base.water.draw.shortBy[m.u.id] && !m.p.vehicles && !m.p.motorized && cpa != null) out.push(cpa - used(m)); return out;                                                       // 52.52
      });
      return { x, free, cpa, spent: Math.max(...x.form.members.map(used)), cap: Math.max(0, Math.min(...caps) - (free ? 0 : leave)) };
    });
    const best = search(game, { ids: base.tops, from, limits: parts.map((p) => p.cap), hops: all.some(held) ? 1 : Infinity, avoid: E.recon(game).seen.map((x) => onSheet(x.hex)) }), hexes = new Map(), known = new Map();
    const dry = (cps) => { const k = cps.join(); if (!known.has(k)) known.set(k, E.fuelShort(game, base.parts.map((x, i) => ({ members: x.form.members, cp: cps[i] })), base.start) > 1e-9); return known.get(k); };
    for (const [h, b] of best) if (b.n) {
      const lead = parts.map((p, i) => { const cp = p.free ? 0 : leave + b.cps[i]; return { cp, dp: Math.max(...p.x.form.members.map((m) => E.cohLoss(m.u, p.cpa, cp))) }; }).reduce((a, y) => (y.dp > a.dp || (y.dp === a.dp && y.cp > a.cp) ? y : a));
      hexes.set(h, { cp: lead.cp, bp: b.bp, n: b.n, band: dry(b.cps) ? "dry" : lead.dp > 0 ? "over" : "in" });
    }
    const tight = parts.reduce((a, p) => (p.cap < a.cap ? p : a));
    return { from, hexes, leave, name: tight.x.name, cpa: tight.cpa, spent: tight.spent, several: parts.length > 1, one: all.some(held), bad: base.issues.filter((i) => i.level === "illegal") };
  }
  /** Does this hex exert a Zone of Control for us, and into which hexes (10.1, 10.21, 50.12)? */
  function zone(game, hex) {
    const h = one(hex), here = Object.values(game.units).filter((u) => u.cls !== "convoy" && onSheet(E.topOf(game, u).hex) === h), troops = here.filter((u) => E.isCombat(u) && E.toeOf(u) > 0); if (!troops.length) return { on: false, why: "No combat units are here.", into: [] };
    const spots = [...new Set(here.map((u) => normHex(E.topOf(game, u).hex)))], armed = [...new Set([h, normHex(hex), ...spots])].some((x) => E.have(game, x, "ammo") > 0) || here.some((u) => u.cargo.ammo > 0), fit = troops.filter((u) => u.coh > -26 && !(u.flags.noPasta && u.nat === "Italian" && u.coh <= -10));
    const rows = E.ours(game, { ...E.newFight(), kind: "assault", role: "def", hexes: Object.fromEntries(spots.map((x) => [x, true])) }).filter((x) => fit.includes(x.u) && x.rate > 0);
    const test = (list) => { const ids = new Set(list.map((u) => u.id)), plain = rows.some((x) => ids.has(x.u.id) && !x.paren), raw = rows.filter((x) => ids.has(x.u.id) && !(x.paren && plain)).reduce((t, x) => t + x.g.toe * x.rate, 0), sp = [...new Set(list.map((u) => E.topOf(game, u)))].reduce((t, u) => t + E.spOf(game, u), 0); return { raw, sp, ok: sp > 1 && raw >= 10 }; };
    const t = test(fit), n = E.fmt(Math.round(100 * t.raw) / 100), why = !fit.length ? "Their Cohesion is \u221226 or worse." : !armed ? "They have no ammunition." : t.sp <= 1 ? "It takes more than 1 Stacking Point." : t.raw < 10 ? `They have ${n} raw Defensive Close Assault Points; it takes 10.` : `${n} raw Defensive Close Assault Points and ${E.fmt(t.sp)} Stacking Points.`;
    if (!armed || !t.ok) return { on: false, why, raw: t.raw, sp: t.sp, into: [] }; const rulings = { ...E.defaultRulings(), ...game.rulings }, forms = new Map(fit.map((u) => [u.id, E.formation(game, [u.id])])), prev = groundAt(h);
    const enters = (u, b) => pathsOf(game, h, b).some((p) => { const c = E.stepCost(stepOn(game, h, b, p), { rulings, form: forms.get(u.id), weather: E.weatherAt(game, b), engineer: false, prevTerrain: prev }); return !c.bad.length && !c.unknown.length; });
    const into = near(h).filter((b) => { const x = crossing(h, b); return land(b) && !x.water && !x.sides.some((k) => k === "major_river" || /escarpment/.test(k)) && test(fit.filter((u) => enters(u, b))).ok; });
    return { on: true, why, raw: t.raw, sp: t.sp, into };
  }
  /** Join steps alike in everything but the hex, so that one line can stand for several. */
  function joined(steps) { const out = [], like = (a, b) => a.hex[0] === b.hex[0] && ["terrain", "path", "mine"].every((k) => a[k] === b[k]) && a.sides.join() === b.sides.join() && !a.zoc && !b.zoc; for (const s of steps) { const l = out[out.length - 1]; if (l && like(l, s)) { l.n += s.n; l.hex = s.hex; } else out.push({ ...s, sides: [...s.sides] }); } return out; }
  /** A hex number, or a place by its name. */
  function findPlace(text) {
    const h = onSheet(text); if (validHex(h)) return h; const t = String(text || "").trim().toLowerCase(); if (!t) return "";
    const all = [...REF.places.filter((p) => p.hexes.length).map((p) => [p.name.toLowerCase(), p.hexes[0]]), ...Object.entries(M.names).map(([k, n]) => [n.toLowerCase(), k])]; return (all.find(([n]) => n === t) || all.find(([n]) => n.startsWith(t)) || all.find(([n]) => n.includes(t)) || ["", ""])[1];
  }
  /** From where the units stand, past each stop in turn. */
  function route(game, { ids, stops, want, avoid }) {
    const [issues, add] = E.issueList(), first = game.units[ids[0]], from = first ? onSheet(E.topOf(game, first).hex) : ""; let at = from, steps = [], cp = 0, bp = 0;
    if (!first) add("stop", "Choose who moves."); else if (!validHex(from)) add("stop", `${first.name} is not on the map.`);
    const goals = stops.map((s) => [s, findPlace(s)]); if (!goals.length) add("stop", "Enter where they go: a hex number or a place.");
    for (const [s, h] of goals) if (!h) add("stop", `"${s}" is not a hex or a place the map names.`); else if (!land(h)) add("stop", `${h} is ${groundAt(h) === "sea" ? "sea" : "not on the map"}.`);
    if (!issues.length) for (const [, h] of goals) { if (h === at) continue; const r = way(game, { ids, from: at, to: h, want, avoid }); if (!r) { add("stop", `These units have no way from ${at} to ${h} in this weather.`); break; } steps.push(...r.steps); cp += r.cp; bp += r.bp; at = h; }
    return { ok: !issues.length && !!steps.length, issues, from, to: at, cp, bp, n: steps.length, hexes: [from, ...steps.map((s) => s.hex)], steps: joined(steps) };
  }

  /** What is wrong with a step the player typed. Called for each step whose first and last hex are known. */
  function checkStep(game, step, a, b, add, i) {
    const t = `Step ${i + 1}: `, g = groundAt(b), d = apart(a, b);
    if (!land(b)) return add("illegal", `${t}${b} is ${g === "sea" ? "a sea hex" : "not on the map"}.`, "8.1"); if (!land(a)) return;
    if (a === b) { if (step.n === 1) add("note", `${t}the units are in ${b} already.`); return; }
    if (d > step.n) return add("illegal", `${t}${b} is ${d} hexes from ${a}, and this line covers ${step.n}.`, "8.1"); if (d !== 1 || step.n !== 1) return;
    const x = crossing(a, b), ways = pathsOf(game, a, b), said = [], name = (k) => REF.terrain[k].name.toLowerCase(), list = (l) => l.map(name).join(", ") || "no hexside";
    if (x.water) return add("illegal", `${t}there is only sea between ${a} and ${b}.`, "8.1");
    if (g !== step.terrain) said.push(`${name(g)}, not ${name(step.terrain)}`); if ([...x.sides].sort().join() !== [...step.sides].sort().join()) said.push(`${list(x.sides)} on the way in, not ${list(step.sides)}`);
    if (step.path !== "none" && !ways.includes(step.path)) said.push(`no ${step.path === "rail" ? "railroad" : step.path} from ${a}`); if (said.length) add("note", `${t}the map shows for ${b}: ${said.join("; ")}.`, "8.37");
  }
  /** The printed railroad from Alexandria to Mersa Matruh, hex by hex. */
  function printedLine() {
    const [from, to] = ["E3613", "D3714"], back = new Map([[from, ""]]), q = [from]; for (const a of q) for (const b of near(a)) if (!back.has(b) && crossing(a, b).rail) { back.set(b, a); q.push(b); }
    const out = []; for (let h = to; h; h = back.get(h)) out.unshift(h); return out;
  }
  /** The chain of hexes joined by one kind of link, from one end. */
  function along(kinds, from, to) {
    const back = new Map([[from, ""]]), q = [from]; let last = from; for (const a of q) for (const b of near(a)) if (!back.has(b) && kinds.some((k) => crossing(a, b)[k])) { back.set(b, a); q.push(b); last = b; }
    const out = []; for (let h = to || last; h; h = back.get(h)) out.unshift(h); return out[0] === from ? out : [];
  }
  const SIWA = () => along(["roadPlan"], "D3612", "C0127"), planned = () => [...new Set(M.sides.road_plan.flatMap((x) => [x.slice(0, 5), x.slice(5)]))];
  /** What a scenario group has standing at its start, in hexes (60.7, 61.6, 62.5, 63.7). `foe`: railroad hexes the enemy holds. */
  function startFacts(group, side) {
    const round = (h) => near(h).filter(land), out = { fort: [], pipe: [], road: [], line: [printedLine()], cut: [], foe: [] };
    if (group === "61") out.road = [...along(["roadPlan"], "C4021"), ...along(["roadPlan"], "C4807", "C4904"), ...along(["roadPlan"], "C4807", "C4610")];
    if (group === "62") {
      const siwa = SIWA(), open = siwa.slice(siwa.indexOf("D2001") + 1); out.road = planned().filter((h) => !open.includes(h)); out.line.push(along(["railPlan"], "D3615", "C3430")); out.pipe = ["C3330", "C3229", "C3130", "C3029"];
      out.fort = [...round("C4807").map((h) => [h, 2]), ...round("C4321").map((h) => [h, 1])];
    }
    if (group === "63") {
      out.road = planned(); out.line.push(along(["railPlan"], "D3615", "C4807")); out.fort = round("C4807").map((h) => [h, 1]);
      const main = along(["rail"], "D3615", "E3613"), at = main.indexOf("E3002"); if (at > 2) out.cut = main.slice(at - 3, at);
      const west = new Set([...main.slice(0, Math.max(0, at - 3)), ...out.line[1], ...out.line[0].slice(out.line[0].indexOf("D3615"))]), all = [...new Set(out.line.flat())].filter((h) => !out.cut.includes(h)); out.foe = all.filter((h) => west.has(h) === (side === "cw"));
    } else if (side === "ax") out.foe = [...new Set(out.line.flat())];
    out.road = [...new Set(out.road)]; return out;
  }
  const placeName = (h) => M.names[h] || (REF.places.find((p) => p.hexes.includes(h)) || {}).name || "";
  E.touching = (a, b) => touch(a, b);
  /** Sea hexes a ship crosses between two ports on the map, or null when the way leaves the map. */
  function seaWay(from, to) {
    const seen = new Map([[from, 0]]), todo = [from]; for (let i = 0; i < todo.length; i++) { const h = todo[i], n = seen.get(h); if (h === to) return n; for (const x of near(h)) if (!seen.has(x) && (x === to || groundAt(x) === "sea")) { seen.set(x, n + 1); todo.push(x); } } return null;
  }
  E.map = { seaWay, paved, unfinished, startFacts, along, M, onSheet, groundAt, land, coastal, kindOn, near, touch, apart, country, crossing, pathsOf, stepOn, search, way, reach, zone, route, joined, findPlace, checkStep, printedLine, placeName, east, row: (h) => lies(h).r, nameAt, sail: (h) => groundAt(h) === "sea" || coastal(h) };
})(typeof window !== "undefined" ? window : globalThis);
