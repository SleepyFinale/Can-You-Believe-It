/* The air game, part one (34 to 39, 42.1): squadrons, air facilities, readying planes, flying missions, pilots, arrivals and withdrawals.
 * game.air.sq holds the squadrons. Planes are kept in lots: identical planes in the same state, each lot at a base.
 * On-map facilities stay in game.works, where the Construction page builds and repairs them. */
(function (root) {
  "use strict";
  const E = root.CNA, { REF, sum, fmt, normHex, validHex, weatherAt, stageKey, have } = E, A = REF.air;
  const rulesOf = (g) => ({ ...E.defaultRulings(), ...g.rulings }), D6 = [1, 2, 3, 4, 5, 6], isD6 = (d) => D6.includes(d);
  const NAT = { cw: "Commonwealth", de: "German", it: "Italian" }, ROLES = { fighter: "Fighters", bomber: "Bombers", transport: "Transports" };
  const ord = (g) => 3 * g.gt + g.ops, ordText = (o) => `GT ${Math.floor((o - 1) / 3)}/${((o - 1) % 3) + 1}`, some = (n, one, more = `${one}s`) => `${fmt(n)} ${n === 1 ? one : more}`;
  const blank = () => ({ sq: {}, out: [], off: {}, came: {}, pilots: [], rolled: {}, lost: [], left: {} });
  const air = (g) => ({ ...blank(), ...(g.air || {}) }), airRef = (n) => (n.air = air(n));
  const everyone = (g) => Object.values(air(g).sq).sort((a, b) => a.base.localeCompare(b.base) || a.name.localeCompare(b.name, undefined, { numeric: true }));
  /** Squadrons on the books. Planes that are in the game only for a raid on Malta are left out (44.22). */
  const squads = (g) => everyone(g).filter((s) => !s.raid);
  const planeOf = (t) => A.planes[t] || { nat: "", name: t, rows: [], unknown: true }, countOf = (l) => sum(l, (x) => x.n), lotName = (l) => planeOf(l.t).name;
  const CAIRO = new Set(((REF.places.find((p) => p.name === "Cairo") || {}).hexes) || []), ALEX = new Set(((REF.places.find((p) => p.name === "Alexandria") || {}).hexes) || []);

  /* ---------- the map from the air (37.12, 37.4) ---------- */
  /** Straight distance in hexes. A hex is 33 hexes from the same number on the next map. */
  function skyDist(a, b) {
    const p = [a, b].map((h) => { const r = +h.slice(1, 3); return [r, +h.slice(3) + 33 * "ABCDE".indexOf(h[0]) - (r % 2 ? 0.5 : 0)]; }), dr = Math.abs(p[0][0] - p[1][0]);
    return dr + Math.max(0, Math.abs(p[0][1] - p[1][1]) - dr / 2);
  }
  const CITY = Object.fromEntries(REF.places.filter((p) => A.chart[p.name] && !Object.values(A.off).some((x) => x.at === p.name)).map((p) => [p.name, p.hexes])), RALLY = { rally_benghazi: "Benghazi", rally_derna: "Derna", rally_tobruk: "Tobruk" };
  /** Where a place lies: `hex` with hexes to add on the way there, or `at` a name on the Air Distance Chart. */
  const spot = (x) => { const o = A.off[x]; return o ? (o.entry ? { hex: o.entry, add: o.far } : { at: o.at }) : validHex(x) ? { hex: x, add: 0 } : null; };
  /** Hexes flown between two places: { n, via }, or null where no flight is possible. `via` is set when the way leads past other places on the chart. */
  function airDist(a, b) {
    if (a === b) return { n: 0 };
    if (/^lane:/.test(b)) {
      const l = REF.sea.lanes.find((x) => `lane:${x.id}` === b), p = spot(a); if (!l || !p) return null;
      if (p.at) { const n = l.air[p.at.toLowerCase()]; return n == null ? null : { n }; }
      return Object.entries(RALLY).filter(([k]) => l.air[k] != null).map(([k, city]) => ({ n: p.add + Math.min(...CITY[city].map((h) => skyDist(p.hex, h))) + l.air[k], via: [city] })).sort((x, y) => x.n - y.n)[0] || null;       // 41.62
    }
    const p = spot(a), q = spot(b); if (!p || !q) return null;
    if (p.hex && q.hex) return { n: p.add + q.add + skyDist(p.hex, q.hex) };
    if (p.at && q.at && (p.at === q.at || (A.off[a].kind === "sea" && A.off[b].kind === "sea"))) return { n: 0 };                    // 43.14 gives a time, no distance
    /* A printed figure stands, even where a way by other places would be shorter. */
    const named = (o, x) => o.at || Object.keys(CITY).find((c) => o.add === 0 && CITY[c].includes(x)), print = (A.chart[named(p, a)] || {})[named(q, b)]; if (print != null) return { n: print };
    /* Shortest way over the legs the chart allows, by places on the map only. */
    const best = {}, from = {}, left = new Set(Object.keys(A.chart)), far = (city, s) => s.add + Math.min(...CITY[city].map((h) => skyDist(h, s.hex)));
    if (p.at) best[p.at] = 0; else for (const c of Object.keys(CITY)) best[c] = far(c, p);
    while (left.size) {
      const k = [...left].filter((x) => best[x] != null).sort((x, y) => best[x] - best[y])[0]; if (!k) break; left.delete(k); if (!CITY[k] && k !== p.at) continue;
      for (const [t, n] of [...Object.entries(A.chart[k]), ...(CITY[k] ? Object.keys(CITY).filter((c) => c !== k).map((c) => [c, Math.min(...CITY[k].flatMap((h) => CITY[c].map((i) => skyDist(h, i))))]) : [])]) if (best[t] == null || best[k] + n < best[t]) { best[t] = best[k] + n; from[t] = k; }
    }
    const ends = q.at ? [[q.at, best[q.at]]] : Object.keys(CITY).filter((c) => best[c] != null).map((c) => [c, best[c] + far(c, q)]), end = ends.filter((x) => x[1] != null).sort((x, y) => x[1] - y[1])[0]; if (!end) return null;
    const via = []; for (let k = end[0]; k; k = from[k]) via.unshift(k); const way = via.filter((k) => k !== p.at && k !== q.at && !(q.hex && CITY[k] && CITY[k].includes(b)) && !(p.hex && CITY[k] && CITY[k].includes(a)));
    return { n: end[1], ...(way.length ? { via: way } : {}) };
  }

  /* ---------- air facilities (36) ---------- */
  /** What is known of a base: its type, levels now, and whether planes there are kept up free. Null if there is none. `boat`: for flying boats. */
  function fieldAt(g, key, boat) {
    const o = A.off[key];
    if (o) {
      if (o.side !== g.side) return null; const wet = o.type !== "airfield"; if (o.kind !== "box" && o.kind !== "sea" && wet !== !!boat) return null;
      const max = o.max == null ? Infinity : o.max, cut = air(g).off[key]; return { key, name: key, type: o.type, kind: o.kind, max, level: cut == null ? max : Math.min(cut, max), sgsus: o.kind === "malta" ? 0 : max, free: true };
    }
    if (!validHex(key)) return null;
    const w = E.worksAt(g, key), x = boat ? w.boat : w.air || (CAIRO.has(key) ? { type: "airfield", level: 6 } : null); if (!x) return null;                        // 24.78
    const shut = E.jobsAt(g, key).some((j) => (boat ? ["alight", "basin"] : ["landing", "airfield"]).includes(j.kind)), max = E.AIR_SIZE[x.type], p = REF.places.find((y) => y.hexes.includes(key));
    return { key, hex: key, name: `${key}${p ? ` ${p.name}` : ""}`, type: x.type, kind: "map", max, level: shut ? 0 : x.level, sgsus: max, free: false, shut };
  }
  const inCity = (g, key) => validHex(key) && E.placeAt(g, key).kind === "city";
  const placeName = (key) => { if (!key) return "no base"; if (/^lane:/.test(key)) { const l = REF.sea.lanes.find((x) => `lane:${x.id}` === key); return l ? `the lane ${l.from} to ${l.to}` : key; } const p = REF.places.find((y) => y.hexes.includes(key)); return p ? `${key} ${p.name}` : A.off[key] && A.off[key].kind === "malta" ? `${key}, Malta` : key; };
  /** Every base our side may use, on the map or off it. */
  function bases(g, boat) {
    const keys = [...new Set([...CAIRO, ...Object.keys(E.works(g).hexes)])].filter((h) => g.side === "cw" || !CAIRO.has(h) || E.worksAt(g, h).air).sort();
    return [...keys, ...Object.keys(A.off).filter((k) => !(A.off[k].from > g.gt))].flatMap((k) => (boat == null ? [false, true] : [boat]).map((b) => [k, fieldAt(g, k, b), b])).filter((x) => x[1]).map(([, x, b]) => ({ ...x, boat: b }));
  }
  const stormAt = (g, key) => { const w = weatherAt(g, validHex(key) ? key : A.off[key] && A.off[key].kind === "off" ? "E0101" : "?"); return w === "sandstorm" || w === "rainstorm" ? w : ""; };      // 37.22, 29.1
  const isBoat = (s) => s.lots.length ? !!planeOf(s.lots[0].t).boat : !!s.boat;
  /** Lots change place in the list. This names one by what it is, which no two lots of a squadron share. */
  const lotKey = (s, l) => { const { n, ...rest } = l; return `${s.id}~${JSON.stringify(clean(rest)).replace(/[^\w|-]/g, "_")}`; };
  /** May these squadrons land there (36.13)? `ids`: squadrons that come, n: their planes. */
  function mayLand(g, key, boat, ids, n, add) {
    const f = fieldAt(g, key, boat); if (!f) return; if (!f.level) return add("illegal", `${f.name} is out of use.`, "36.14");
    if (f.kind === "malta") { if (planesAt(g, key) + n > 18 * f.level) add("illegal", `${key} holds ${fmt(18 * f.level)} planes at its present capacity.`, "44.14"); return; }
    const land = new Set([...squads(g).filter((s) => s.lots.some((l) => l.at === key && !!planeOf(l.t).boat === boat) || (s.sgsu && s.base === key && isBoat(s) === boat)).map((s) => s.id), ...ids]); if (land.size > f.level) add("illegal", `${f.name} can take ${some(f.level, "squadron")}, even in an emergency. This would make ${fmt(land.size)}.`, "36.13");
  }
  const sgsusAt = (g, key, boat) => squads(g).filter((s) => s.sgsu && s.base === key && isBoat(s) === !!boat), planesAt = (g, key) => sum(squads(g).flatMap((s) => s.lots.filter((l) => l.at === key)), (l) => l.n);

  /* ---------- squadrons (35) ---------- */
  function sizeOf(g, s) {
    const r = A.size.find((x) => x.nat === s.nat && g.gt >= x.from && (x.to == null || g.gt <= x.to));
    return A.off[s.base] && A.off[s.base].kind === "sea" ? { ready: 12, all: 12 } : r;                          // 43.22
  }
  /** May this plane serve in this kind of squadron (35.21)? yes, recon (only as a reconnaissance plane), or no. */
  function fits(t, role) {
    const p = planeOf(t), bombs = p.rows.some((r) => r.bomb || r.torp), lifts = p.rows.some((r) => r.lift);
    if (p.pilot ? role === "fighter" || (role === "bomber" && bombs) : (role === "transport" && lifts) || (role === "bomber" && (bombs || (!lifts && !p.rows.some((r) => r.can.R))))) return "yes";
    return p.rows.some((r) => r.can.R) ? "recon" : "no";
  }
  const onMap = (key) => validHex(key);
  /** Greatest number of SGSUs a nation may have in play (34.82). */
  function sgsuLimit(g, nat) {
    const n = sum(squads(g).filter((s) => s.nat === nat).flatMap((s) => s.lots.filter((l) => onMap(l.at))), (l) => l.n);
    return { planes: n, most: nat === "cw" ? Math.ceil(n / 12 + 2 - 1e-9) : Math.ceil(n / 10 - 1e-9), now: squads(g).filter((s) => s.sgsu && s.nat === nat).length };
  }
  const sgsuFree = (g, nat) => A.sgsu.filter((x) => x.nat === nat && !(x.from > g.gt) && !squads(g).some((s) => s.name === x.id && s.sgsu));
  /** Planes may be kept there without an SGSU (43.21, 44.14, house rule for the other fields off the map). */
  const bareOk = (g, key) => { const o = A.off[key]; return !!o && (o.kind === "malta" || o.kind === "sea" || rulesOf(g).airOff === "none"); };
  /** Do the crews of a field off the map serve any plane there, whichever squadron it belongs to (8.87)? */
  const fieldCrew = (g, key) => ["box", "off"].includes((A.off[key] || {}).kind) && A.off[key].side === g.side && bareOk(g, key);
  /** Problems with a squadron, or planes, being at a base. */
  function checkBase(g, key, boat, add) {
    const f = fieldAt(g, key, boat); if (!f) { add("stop", `${key ? placeName(key) : "That place"} has no ${boat ? "flying boat basin or alighting area" : "airfield or landing strip"} of ours. Record it on the Bases page.`, boat ? "34.4" : "36.0"); return null; }
    if (A.off[key] && A.off[key].from > g.gt) add("illegal", `No planes may be based at ${key} before Game-Turn ${A.off[key].from}.`, "36.53"); return f;
  }
  /** o: nat, name, base, role, boat, sgsu, start. */
  function raiseSquad(game, o) {
    const [issues, add] = E.issueList(), name = String(o.name || "").trim(), c = A.sgsu.find((x) => x.id === name && x.nat === o.nat), base = A.off[o.base] ? o.base : normHex(o.base), kind = (A.off[base] || {}).kind, all = squads(game), lim = sgsuLimit(game, o.nat);
    if (!name) add("stop", "Choose the squadron, or give it a name."); if (all.some((s) => s.name === name && !s.dead)) add("stop", `${name} is already in play.`); if (!ROLES[o.role]) add("stop", "Choose what it flies.");
    if (!["cw", "de", "it"].includes(o.nat) || (o.nat === "cw") !== (game.side === "cw")) add("stop", "Choose its nationality.");
    const f = checkBase(game, base, !!o.boat, add);
    if (f && o.sgsu) {
      const here = sgsusAt(game, base, o.boat).length; if (kind === "malta") add("illegal", "Malta uses no SGSUs.", "44.14"); else if (here >= (o.start ? f.level : f.sgsus)) add("illegal", `${f.name} holds at most ${some(o.start ? f.level : f.sgsus, "SGSU")}.`, o.start ? "59.35" : "36.12");
      if (c && c.from > game.gt) add("illegal", "United States SGSUs may not be used before Game-Turn 91.", "35.18");
      if (!o.start) {
        if (o.nat === "cw" ? !CAIRO.has(base) && !ALEX.has(base) : kind !== "box") add("illegal", o.nat === "cw" ? "New SGSUs arrive in a hex of Alexandria or Cairo." : "New SGSUs arrive in a Tripoli-Tunisia box.", "34.82");
        if (lim.now >= lim.most) add("illegal", `With ${some(lim.planes, `${NAT[o.nat]} plane`)} at on-map bases, at most ${some(lim.most, `${NAT[o.nat]} SGSU`)} may be in play.`, "34.82");
        const l = air(game).lost.filter((x) => x.name === name && x.nat === o.nat).pop(); if (l && game.gt <= l.gt + 1) add("illegal", `${name} was lost in Game-Turn ${l.gt}. It may return in Game-Turn ${l.gt + 2}.`, "34.82, 35.13");
        if (!c && name) add("note", `${name} is not one of the counters. Extra SGSUs may be made only when ${o.nat === "cw" ? "the off-map fields in Africa hold all the planes they can" : "at least 30% of that air force is based off the map"}.`, "34.82");
      }
    } else if (f && !bareOk(game, base)) add(A.off[base] ? "cost" : "illegal", `${f.name}: without an SGSU its planes can be readied only by another one there.`, "35.17");
    return E.action(game, `Squadron ${name || "?"} at ${placeName(base)}`, issues, (n, lines) => {
      const a = airRef(n), id = `s${++n.seq}`; a.sq[id] = { id, name, nat: o.nat, cpa: c ? c.cpa : { cw: 25, de: 25, it: 20 }[o.nat], sgsu: !!o.sgsu, base, role: o.role, boat: !!o.boat, lots: [], flags: { working: false } }; if (o.start && !a.begun) a.begun = stageKey(n);
      lines.push(`${NAT[o.nat]}, ${ROLES[o.role].toLowerCase()}${o.sgsu ? `, SGSU with CPA ${a.sq[id].cpa}` : ", no SGSU"}`);
    });
  }
  /** An SGSU arrives for a squadron that has none (34.82). */
  function giveSgsu(game, id, name0) {
    const [issues, add] = E.issueList(), s = air(game).sq[id], name = String(name0 || "").trim(); if (!s || s.dead || s.sgsu) { add("stop", "Choose a squadron without an SGSU."); return E.action(game, "SGSU arrives", issues, () => {}); }
    const a = raiseSquad({ ...game, air: { ...air(game), sq: Object.fromEntries(Object.entries(air(game).sq).map(([k, x]) => [k, k === id ? { ...x, name: "" } : x])) } }, { nat: s.nat, name, role: s.role, base: s.base, boat: isBoat(s), sgsu: true }), c = A.sgsu.find((x) => x.id === name && x.nat === s.nat);
    for (const i of a.issues) add(i.level, i.text, i.cite);
    return E.action(game, `${s.name}: SGSU ${name || "?"} arrives`, issues, (n) => { const q = airRef(n).sq[id]; Object.assign(q, { sgsu: true, name, cpa: c ? c.cpa : q.cpa }); });
  }
  const clean = (l) => { const o = {}; for (const k of Object.keys(l).sort()) if (l[k] !== "" && l[k] != null && l[k] !== false && l[k] !== 0) o[k] = l[k]; return o; };
  /** Join lots that have become the same, and drop empty ones. */
  function tidy(s) {
    const m = new Map(); for (const l of s.lots) { if (!(l.n > 0)) continue; const { n, ...rest } = l, k = JSON.stringify(clean(rest)); if (m.has(k)) m.get(k).n += n; else m.set(k, { ...clean(rest), n, row: l.row || 0 }); }
    s.lots = [...m.values()].sort((a, b) => a.t.localeCompare(b.t) || a.at.localeCompare(b.at) || (b.fuel && b.fit ? 1 : 0) - (a.fuel && a.fit ? 1 : 0));
  }
  /** Split `n` planes off lot i, to be changed on their own. */
  function split(s, i, n) { const l = s.lots[i]; if (n >= l.n) return l; l.n -= n; const x = { ...E.clone(l), n }; s.lots.push(x); return x; }
  function checkJoin(g, s, t, n, add, extra = 0) {
    const p = planeOf(t), z = sizeOf(g, s), now = countOf(s.lots) + extra, nats = new Set(s.lots.map((l) => planeOf(l.t).nat)); if (p.unknown) return add("stop", "Choose the plane.");
    if (!z) return; if (now + n > z.all) add("illegal", `${s.name} holds ${fmt(z.all)} planes: ${fmt(z.ready)} ready and ${fmt(z.all - z.ready)} in reserve. It would have ${fmt(now + n)}.`, "35.23");
    const fit = fits(t, s.role); if (fit === "no") add("illegal", `${p.name} may not serve in a squadron of ${ROLES[s.role].toLowerCase()}.`, "35.21"); else if (fit === "recon") add("note", `${p.name} joins as a reconnaissance plane.`, "35.21");
    if (s.lots.length && !!p.boat !== isBoat(s)) add("illegal", "Flying boats and other planes cannot share a base, so not a squadron either.", "34.4");
    if (s.nat === "de" && p.nat === "it") add("illegal", "German squadrons may not fly Italian planes.", "35.28"); if ((p.nat === "de" && nats.has("it")) || (p.nat === "it" && nats.has("de"))) add("illegal", "Italian and German planes may not be in the same squadron.", "35.28");
    if (s.lots.length && !s.lots.some((l) => l.t === t)) add("note", "The rules advise one type of plane for each squadron.", "35.21");
  }

  /* ---------- planes: start of a scenario, arrivals, corrections ---------- */
  /** This month's planes: what the schedule brings, what has come, and what may still come by this Game-Turn (34.84). */
  function arrivals(g) {
    const m = A.comes.find((x) => x.side === g.side && g.gt >= x.gt[0] && g.gt <= x.gt[1]); if (!m) return null;
    let list = m.planes.map((x) => ({ ...x })); if (g.side === "cw" && m.gt[0] === 15 && rulesOf(g).jan41 === "book") { list = list.map((x) => (x.t === "cw|Wellington Mk. I" ? { ...x, n: 2 } : x)); list.push({ t: "cw|167 Maryland", n: 1 }); }
    const came = air(g).came[m.gt[0]] || {}, weeks = m.gt[1] - m.gt[0] + 1, total = countOf(list.filter((x) => x.n != null)), due = (w) => Math.floor(total / weeks) * w + Math.min(w, total % weeks), [bg, bo] = (air(g).begun || "0/1").split("/").map(Number), missed = Math.max(0, Math.min(weeks, bg - m.gt[0] + (bo > 1 ? 1 : 0))), by = Math.max(0, due(g.gt - m.gt[0] + 1) - due(missed));      // planes of the weeks before the scenario are in its set-up
    const rows = [...new Map(list.map((x) => [x.t, x])).keys()].map((t) => { const l = list.filter((x) => x.t === t), n = l.some((x) => x.n == null) ? null : countOf(l); return { t, n, came: (came.by || {})[t] || 0, as: l[0].as, filled: (l.find((x) => x.filled) || {}).filled }; }), got = sum(Object.values(came.by || {}), (x) => x);
    return { month: m.month, key: m.gt[0], rows, total, got, by, missed: due(missed), left: Math.max(0, by - got), malta: { most: Math.floor(total / 10), got: came.malta || 0 }, leave: m.leave || [] };
  }
  const maltaPlanes = (g) => sum(Object.keys(A.off).filter((k) => A.off[k].kind === "malta"), (k) => planesAt(g, k));
  /** o: sq, t, n, mode (start, come, hand), fit, fuel, gun, load, row, as. */
  function addPlanes(game, o) {
    const [issues, add] = E.issueList(), s = air(game).sq[o.sq], p = planeOf(o.t), n = Math.floor(Number(o.n) || 0), row = Number(o.row) || 0, k = p.rows[row] || p.rows[0] || {}, okLoad = !o.load || o.load === "bomb" ? !o.load || k.bomb : o.load === "torp" ? k.torp : k.bomb;
    if (!s) add("stop", "Choose the squadron."); if (n < 1) add("stop", "Enter how many planes."); if (p.unknown) add("stop", "Choose the plane."); if (s && s.dead) add("stop", `${s.name} has lost its SGSU.`); if (!okLoad) add("stop", `${p.name} cannot carry that with this load.`);
    const fit = o.mode === "come" ? (rulesOf(game).airNew === "fit" ? n : 0) : Math.min(n, Math.max(0, Math.floor(o.fit == null || o.fit === "" ? n : Number(o.fit) || 0)));
    if (s && !p.unknown) {
      checkJoin(game, s, o.t, n, add); const f = checkBase(game, s.base, !!p.boat, add);
      if (f && f.kind === "malta" && planesAt(game, s.base) + n > 18 * f.level) add("illegal", `${s.base} holds ${fmt(18 * f.level)} planes at its present capacity.`, "44.14");
      if (o.mode === "come") {
        if (f && f.kind === "off" && f.max !== Infinity) { const n0 = new Set(squads(game).filter((x) => x.lots.some((l) => l.at === s.base)).map((x) => x.id)).add(s.id).size; if (n0 > f.level) add("illegal", `${f.name} can take ${some(f.level, "squadron")} at its present capacity. This would make ${fmt(n0)}.`, "34.81"); }
        const m = arrivals(game), r = m && m.rows.find((x) => x.t === o.t), kind = (A.off[s.base] || {}).kind;
        if (!r) add("illegal", `No ${p.name} is due this month.`, "34.84"); else { if (r.n == null) add("note", "The chart prints no number for these.", "34.87"); else if (r.came + n > r.n) add("illegal", `${some(r.n, `${p.name}`, `${p.name}`)} come this month, and ${fmt(r.came)} have come already.`, "34.84"); if (n > m.left) add("illegal", `At most ${fmt(m.left)} more planes may come by this Game-Turn. The month's ${fmt(m.total)} are spread evenly over its weeks.`, "34.84"); }
        if (game.side === "cw" ? !(kind === "malta" || (kind === "off" && s.base !== "Ethiopia") || CAIRO.has(s.base) || ALEX.has(s.base)) : !(kind === "box" || kind === "sea")) add("illegal", game.side === "cw" ? "New planes come to Malta, Cairo, Alexandria or an off-map field other than Ethiopia." : "New planes come to the Tripoli-Tunisia boxes, or to Italy, Sicily or Crete.", "34.81");
        if (kind === "malta" && m && m.malta.got + n > m.malta.most) add("illegal", `At most a tenth of the month's planes may go to Malta: ${fmt(m.malta.most)}, and ${fmt(m.malta.got)} have gone.`, "34.81");
      }
    }
    return E.action(game, `${some(n, p.name, p.name)} ${o.mode === "come" ? "arrive" : "added"}: ${s ? s.name : "?"}`, issues, (m, lines) => {
      const a = airRef(m), q = a.sq[o.sq], ready = o.mode === "start", base = { t: o.t, at: q.base, row, ...(o.as ? { as: o.as } : {}), fuel: ready || !!o.fuel, gun: ready || !!o.gun, load: o.mode === "come" ? "" : o.load || "" };
      if (o.mode === "come") Object.assign(base, { fuel: false, gun: false });
      if (fit) q.lots.push({ ...base, fit: true, n: fit }); if (n - fit) q.lots.push({ ...base, fit: false, n: n - fit }); if (o.boat != null || p.boat) q.boat = !!p.boat; tidy(q); if (ready && !a.begun) a.begun = stageKey(m);
      lines.push(`At ${placeName(q.base)}: ${fmt(fit)} refitted${base.fuel ? ", fueled" : ", not fueled"}${base.gun ? " and armed" : ""}`); if (o.as) lines.push(`Printed as ${o.as}, which has no line on the chart. Flown with the ratings of ${p.name}`);
      if (o.mode === "come" && arrivals(game)) { const w = arrivals(game), c = (a.came[w.key] = { by: {}, malta: 0, ...(a.came[w.key] || {}) }); c.by = { ...c.by, [o.t]: (c.by[o.t] || 0) + n }; if ((A.off[q.base] || {}).kind === "malta") c.malta += n; }
    });
  }
  /** Set one lot right by hand: n (0 removes it), fuel, fit, gun, load, row. `part`: how many of its planes the change is for. */
  function fixLot(game, id, i, change, part) {
    const [issues, add] = E.issueList(), s = air(game).sq[id], l = s && s.lots[i], p = l && planeOf(l.t), gone = change.n != null, to = l && { ...l, ...change }, r = l && (p.rows[to.row || 0] || {}); if (!l) add("stop", "Those planes are no longer there.");
    if (l && !gone && ((to.load === "bomb" && !r.bomb) || (to.load === "mine" && !r.bomb) || (to.load === "torp" && !r.torp))) add("stop", `${p.name} cannot carry that with this load.`);
    if (l && gone && !(Number.isInteger(change.n) && change.n >= 0)) add("stop", "Enter how many planes there are."); if (l && l.out) add("stop", "They are out on a mission.");
    return E.action(game, `${s ? s.name : ""}: ${l ? p.name : ""} ${gone ? `${fmt(l ? l.n : 0)} to ${fmt(change.n)}` : "corrected"}`, issues, (n) => { const a = airRef(n), q = a.sq[id], x = gone ? q.lots[i] : split(q, i, Math.max(1, Math.min(l.n, Math.floor(Number(part) || 0) || l.n))); Object.assign(x, change); tidy(q); drop(a, q); });
  }
  /** Planes that change squadron without flying (35.22, 35.25). */
  function assignPlanes(game, o) {
    const [issues, add] = E.issueList(), a = air(game), s = a.sq[o.sq], l = s && s.lots[o.i], to = a.sq[o.to], n = Math.min(l ? l.n : 0, Math.floor(Number(o.n) || 0));
    if (!l) add("stop", "Choose the planes."); if (!to || to === s) add("stop", "Choose the new squadron."); if (l && n < 1) add("stop", "Enter how many planes.");
    if (l && to && to !== s) { if (l.out) add("stop", "They are out on a mission."); checkJoin(game, to, l.t, n, add); mayLeave(game, s, to, n, add); if (l.at !== to.base) add("illegal", `${to.name} is at ${placeName(to.base)}. Fly the planes there on a transfer.`, "35.22"); }
    return E.action(game, `${some(n, l ? lotName(l) : "", l ? lotName(l) : "")} from ${s ? s.name : "?"} to ${to ? to.name : "?"}`, issues, (m) => { const b = airRef(m), q = b.sq[o.sq], x = split(q, o.i, n); if (x.used) x.by = x.by || q.id; q.lots = q.lots.filter((y) => y !== x); b.sq[o.to].lots.push(x); tidy(q); tidy(b.sq[o.to]); drop(b, q); });
  }
  function mayLeave(g, s, to, n, add) {
    if (s.dead) return; const z = sizeOf(g, to), now = countOf(to.lots); if (!z) return;
    if (now >= z.ready / 2) add("illegal", `Planes change squadron only when their SGSU is gone, or to help a squadron under half its ready capacity. ${to.name} has ${fmt(now)} of ${fmt(z.ready)}.`, "35.22");
    else if (now + n > Math.floor(z.ready / 2) + 1) add("cost", `${to.name} needs only ${fmt(Math.floor(z.ready / 2) + 1 - now)} to be back over half.`, "35.22");
  }
  const drop = (a, s) => { if (((a.malta || {}).now || { gone: [] }).gone.some((x) => x.sq === s.id)) return; if (s.dead && !s.lots.length) { for (const p of a.pilots) if (p.sq === s.id) p.sq = ""; delete a.sq[s.id]; } };

  /** The SGSU moves by road in the Truck Convoy Phase (35.12). o: id, to, cp. */
  function moveSquad(game, o) {
    const [issues, add] = E.issueList(), s = air(game).sq[o.id], to = A.off[o.to] ? o.to : normHex(o.to), cp = Number(o.cp) || 0; if (!s) { add("stop", "Choose the squadron."); return E.action(game, "SGSU moves", issues, () => {}); }
    const used = s.cp && s.cp.at === stageKey(game) ? s.cp.n : 0, home = s.lots.filter((l) => l.at === s.base && !l.out), f = A.off[to] || validHex(to) ? fieldAt(game, to, isBoat(s)) : null, free = !s.sgsu && A.off[to] && A.off[s.base] && A.off[to].kind === "malta" && A.off[s.base].kind === "malta";
    if (!A.off[to] && !validHex(to)) add("stop", "Enter where it goes."); else if (to === s.base) add("stop", "It is already there.");
    if (!s.sgsu && !free) add("stop", "It has no SGSU to move. Fly its planes to the new base on a transfer."); if (s.dead) add("stop", "Its SGSU is gone.");
    if (s.sgsu) {
      if (!(cp > 0)) add("stop", "Enter the CP the way costs its medium trucks."); else if (used + cp > s.cpa) add("illegal", `It has ${fmt(s.cpa)} CP${used ? ` and has used ${fmt(used)}` : ""}.`, "35.12");
      if ((A.off[to] || {}).kind === "malta" || (A.off[to] || {}).kind === "sea") add("illegal", "An SGSU does not go there.", "43.21, 44.14"); if (f && sgsusAt(game, to, isBoat(s)).length >= f.sgsus) add("illegal", `${f.name} holds at most ${some(f.sgsus, "SGSU")}.`, "36.12");
      if (!f && (validHex(to) || A.off[to])) add("cost", `There is no ${isBoat(s) ? "flying boat facility" : "air facility"} at ${placeName(to)}, so it can ready no planes there.`, "36.16"); if (home.length) add("cost", `Its ${some(countOf(home), "plane")} at ${placeName(s.base)} stay behind. Fly them after it on a transfer.`, "35.22, 42.1");
      if (s.flags.working) add("cost", "It is building. The work stops when it leaves.", "24.12"); add("note", "The rules give no fuel rate for its trucks.", "49.12");
    } else if (free && f && planesAt(game, to) + countOf(home) > 18 * f.level) add("illegal", `${to} holds ${fmt(18 * f.level)} planes at its present capacity.`, "44.14");
    return E.action(game, `${s.name}: ${placeName(s.base)} to ${placeName(to)}`, issues, (n, lines) => { const q = airRef(n).sq[s.id], old = q.base; q.base = to; if (q.sgsu) { q.cp = { at: stageKey(n), n: used + cp }; lines.push(`${fmt(used + cp)} of ${fmt(q.cpa)} CP used`); } else for (const l of q.lots) if (l.at === old && !l.out) l.at = to; });
  }
  /** The SGSU is lost: planes on the ground with it are captured, the others look for a new squadron (35.12, 35.22, 35.27). `quiet`: just take the squadron off the books. */
  function loseSquad(game, id, quiet) {
    const [issues, add] = E.issueList(), s = air(game).sq[id]; if (!s) add("stop", "It is already gone."); else if (quiet && s.lots.some((l) => l.out)) add("stop", "Some of its planes are out on a mission. Bring them home first."); else if (!quiet && !s.sgsu) add("stop", "It has no SGSU.");
    return E.action(game, `${s ? s.name : ""} ${quiet ? "removed" : "eliminated"}`, issues, (n, lines) => {
      const a = airRef(n), q = a.sq[id]; if (quiet) { for (const p of a.pilots) if (p.sq === id) p.sq = ""; delete a.sq[id]; return; }
      const taken = q.lots.filter((l) => l.at === q.base && !l.out); q.lots = q.lots.filter((l) => !taken.includes(l)); q.sgsu = false; q.dead = true; a.lost = [...a.lost, { name: q.name, nat: q.nat, gt: n.gt }];
      if (taken.length) lines.push(`Captured on the ground: ${taken.map((l) => `${fmt(l.n)} ${lotName(l)}`).join(", ")}. The enemy may use them from Game-Turn ${n.gt + 1} or destroy them (35.27)`); if (q.lots.length) lines.push(`${some(countOf(q.lots), "plane")} elsewhere may join any squadron (35.22)`); lines.push(`The counter may return in Game-Turn ${n.gt + 2} (34.82)`); drop(a, q);
    });
  }
  /** Land support or strategic missions this Game-Turn (39.16, 39.19). */
  function setDuty(game, id, kind) {
    const [issues, add] = E.issueList(), s = air(game).sq[id]; if (!s) add("stop", "Choose the squadron."); else if (flownFor(game, s, kind === "s" ? "t" : "s")) add("illegal", `${s.name} has already flown ${kind === "s" ? "land support" : "strategic"} missions this Game-Turn.`, "39.16, 39.19");
    return E.action(game, `${s ? s.name : ""}: ${kind === "s" ? "strategic" : "land support"} missions this Game-Turn`, issues, (n) => { airRef(n).sq[id].duty = { gt: n.gt, kind }; });
  }
  const dutyOf = (g, s) => (s.duty && s.duty.gt === g.gt ? s.duty.kind : ""), flownFor = (g, s, kind) => !!(s.flew && s.flew.gt === g.gt && s.flew[kind]);

  /* ---------- supplies for the SGSUs themselves (35.14) ---------- */
  const paidUp = (g, s) => !s.sgsu || !onMap(s.base) || !!(s.paid && s.paid.gt === g.gt && s.paid.at === stageKey(g));
  function upkeep(game) {
    const [issues, add] = E.issueList(), rows = [], left = {}, key = stageKey(game), get = (hex, k) => (left[hex] = left[hex] || { stores: have(game, hex, "stores"), fuel: have(game, hex, "fuel"), water: have(game, hex, "water") })[k];
    for (const s of squads(game)) {
      if (paidUp(game, s)) continue; const p = s.paid || {}, r = { id: s.id, name: s.name, hex: s.base, stores: p.gt === game.gt ? 0 : 1, fuel: p.at === key ? 0 : 1, water: p.at === key ? 0 : 1 };
      r.okS = !r.stores || get(s.base, "stores") >= 1; r.okF = !r.fuel || (get(s.base, "fuel") >= 1 && get(s.base, "water") >= 1); if (r.stores && r.okS) left[s.base].stores--; if (r.fuel && r.okF) { left[s.base].fuel--; left[s.base].water--; } rows.push(r);
    }
    if (!rows.length) add("stop", "Every SGSU on the map has its supplies for this stage."); const bad = rows.filter((r) => !r.okS || !r.okF);
    if (bad.length) add("cost", `Not enough for ${bad.map((r) => `${r.name} at ${r.hex}`).join(", ")}. An SGSU without its own supplies may not ${rulesOf(game).airUpkeep === "all" ? "ready planes" : "refit or repair planes"}.`, "35.14"); if (rows.length && !rows.some((r) => (r.stores && r.okS) || (r.fuel && r.okF))) add("stop", "None of them has supplies in its hex.");
    return E.action(game, "Supplies for the SGSUs", issues, (n, lines) => {
      const a = airRef(n), by = {}; for (const r of rows) { const q = a.sq[r.id], b = (by[r.hex] = by[r.hex] || { stores: 0, fuel: 0, water: 0 }); q.paid = { ...q.paid }; if (r.stores && r.okS) { q.paid.gt = n.gt; b.stores++; } if (r.fuel && r.okF) { q.paid.at = key; b.fuel++; b.water++; } }
      for (const [hex, b] of Object.entries(by)) { for (const [k, x] of Object.entries(b)) if (x) E.takeStock(n, hex, k, x); if (b.stores || b.fuel) lines.push(`${hex}: ${["stores", "fuel", "water"].filter((k) => b[k]).map((k) => `${fmt(b[k])} ${k}`).join(", ")}`); } for (const r of bad) lines.push(`${r.name} at ${r.hex} goes short`);
    }, { rows });
  }

  /* ---------- readying planes (38) ---------- */
  const phaseOf = (g, s) => (dutyOf(g, s) === "s" ? "s" : "t"), phaseKey = (g, k) => (k === "s" ? `${g.gt}s` : `${stageKey(g)}t`);
  const servedBy = (g, s, k) => { const x = (s.served || {})[k]; return x && x.at === phaseKey(g, k) ? x : { at: phaseKey(g, k), fuel: 0, fit: 0, load: 0, armed: 0, guns: [], rolled: [] }; };
  const usable = (g, l) => !l.out && !l.hurt && !(l.wait > ord(g));
  /** Fuel to fill one plane of this lot for a row of the chart. Fuel already in it counts. */
  const fuelNeed = (l, row) => { const p = planeOf(l.t), want = (p.rows[row] || p.rows[0] || {}).fuel || 0; return Math.max(0, want - (l.fuel ? (p.rows[l.row || 0] || {}).fuel || 0 : 0)); };
  const dieMod = (g, t, by, s) => { const nat = rulesOf(g).refitNat === "sgsu" ? by.nat : planeOf(t).nat; return ({ de: 1, it: 2 }[nat] || 0) + (by.id === s.id ? 0 : 1); };
  const refitShare = (die, mod) => A.refit[Math.min(9, die + mod)] / 100;
  /** o: sq (whose planes), by (the SGSU at work, itself if left out), jobs { lot: {row, fuel: n, fit: n, load: kind, loads: n} }, gun, die, one, good (planes refitted, when rolled plane by plane). */
  /** The work that would make every plane of a squadron at `at` ready: fuel, refit, bombs, guns. */
  function fullJob(game, q, at) {
    const out = { jobs: {}, gun: false }, key = phaseKey(game, phaseOf(game, q));
    q.lots.forEach((l, i) => { if (l.at !== at || !usable(game, l)) return; const r = planeOf(l.t).rows[l.row || 0] || {}; if (!l.gun) out.gun = true; out.jobs[i] = { row: l.row || 0, fuel: l.fuel ? 0 : l.n, fit: l.fit || l.tried === key ? 0 : l.n, load: r.bomb ? "bomb" : "torp", loads: q.role === "bomber" && !l.load && (r.bomb || r.torp) ? l.n : 0 }; });
    return out;
  }
  /** Squadrons at a base that could be readied now by their own ground crews, with what each still needs. */
  function baseWork(game, base) {
    return squads(game).filter((q) => q.base === base && !q.dead && (phaseOf(game, q) === "t" || game.ops === 3)).map((q) => { const j = fullJob(game, q, base), l = Object.values(j.jobs), a = readyPlanes(game, { sq: q.id, by: "", ...j, die: 6 }); return { q, ...j, fuel: a.r.fuel, fit: a.r.fit, load: a.r.load, cost: a.r.cost, any: l.some((x) => x.fuel || x.fit || x.loads) || j.gun }; }).filter((x) => x.any);
  }
  /** Ready several squadrons at one base, one after the other, each paid from what the one before left. */
  function readyBase(game, { base, rows }) {
    const [issues, add] = E.issueList(), out = []; let g = E.clone({ ...game, log: [] }); if (!rows.length) add("stop", "Choose at least one squadron.");
    for (const x of rows) { const q = air(g).sq[x.sq], a = readyPlanes(g, { by: "", ...fullJob(g, q, base), ...x }); for (const i of a.issues) add(i.level, `${q.name}: ${i.text}`, i.cite); if (a.blocked) continue; const n = E.clone(g); a.change(n); g = n; out.push(`${q.name}. ${a.lines.join(". ")}`); }
    return E.action(game, `Planes readied at ${placeName(base)}: ${out.length} squadron${out.length === 1 ? "" : "s"}`, issues, (n, lines) => { n.air = E.clone(g.air); for (const h of Object.keys(g.stocks)) n.stocks[h] = E.clone(g.stocks[h]); n.fresh = E.clone(g.fresh || {}); lines.push(...out); });
  }
  function readyPlanes(game, o) {
    const [issues, add] = E.issueList(), a = air(game), rules = rulesOf(game), s = a.sq[o.sq], crew = /^@/.test(o.by || "") ? o.by.slice(1) : "", by = crew ? s : a.sq[o.by || o.sq], r = { cost: { fuel: 0, ammo: 0, stores: 0 }, fit: 0, fuel: 0, load: 0, armed: 0 }; if (!s || !by) { add("stop", "Choose the squadron."); return E.action(game, "Ready planes", issues, () => {}, { r }); }
    if (crew && !fieldCrew(game, crew)) add("stop", `${placeName(crew)} has no crews of its own.`, "8.87");
    const at = crew || by.base, k = phaseOf(game, s), key = phaseKey(game, k), f = fieldAt(game, at, isBoat(s)), sv = crew ? servedBy(game, {}, k) : servedBy(game, by, k), z = crew ? null : sizeOf(game, by), what = f && f.kind === "sea" ? "group" : "SGSU", jobs = [];
    s.lots.forEach((l, i) => {
      const j = (o.jobs || {})[i] || {}, x = { i, l, row: j.row == null || j.row === "" ? l.row || 0 : Number(j.row), fuel: Math.min(l.n, Math.max(0, Math.floor(Number(j.fuel) || 0))), fit: Math.min(l.n, Math.max(0, Math.floor(Number(j.fit) || 0))), kind: j.load == null ? "bomb" : j.load, load: Math.min(l.n, Math.max(0, Math.floor(Number(j.loads) || 0))) };
      if (!x.fuel && !x.fit && !x.load) { if (o.gun && usable(game, l) && !l.gun && l.at === at) x.gun = l.n; else return; } if (o.gun && !l.gun) x.gun = l.n;
      const p = planeOf(l.t), row = p.rows[x.row] || {}; if (l.at !== at) add("stop", `${lotName(l)} at ${placeName(l.at)} cannot be served by ${crew ? "the crews" : by.name} at ${placeName(at)}.`, "38.24"); if (!usable(game, l)) add("stop", l.out ? "Those planes are out on a mission." : l.hurt ? `${lotName(l)}: repair it first, on the Combat page.` : `${lotName(l)} may be readied from ${ordText(l.wait)} on.`, "45.6");
      if (x.fuel) x.each = fuelNeed(l, x.row); if (x.fuel && l.fuel && !x.each && x.row === (l.row || 0)) { x.fuel = 0; } if (x.fuel && l.load && !(l.load === "torp" ? row.torp : row.bomb)) add("stop", `${p.name} cannot keep its load with that range.`, "34.12");
      if (x.fit && l.fit) x.fit = 0; if (x.fit && l.tried === key) add("illegal", `${lotName(l)} at ${placeName(l.at)}: a refit was already tried in this phase.`, "38.34");
      if (x.load) { const q = p.rows[x.fuel ? x.row : l.row || 0] || {}; if (l.load === x.kind) x.load = 0; else if (l.load) add("illegal", "A plane may not carry two kinds of load.", "34.6"); else if (x.kind === "torp" ? !q.torp : !q.bomb) add("stop", `${p.name} cannot carry ${{ bomb: "bombs", torp: "torpedoes", mine: "mines" }[x.kind]}${p.rows.some((y) => y.bomb || y.torp) ? " with the range it is fueled for" : ""}.`, "34.12"); if (x.load && x.fuel && x.fuel < x.load && x.row !== (l.row || 0)) add("stop", `Load no more ${lotName(l)} than you fuel for that range.`, "34.12"); }
      jobs.push(x); r.fuel += x.fuel; r.fit += x.fit; r.load += x.load; r.armed += x.gun || 0; r.cost.fuel += x.fuel * (x.each || 0); r.cost.ammo += x.load;
    });
    const did = r.fuel || r.fit || r.load || r.armed; if (!did) add("stop", "Choose what to do."); if (r.armed && !sv.guns.includes(s.id)) r.cost.ammo += 1; if (r.fit) r.cost.stores = 1;
    if (a.begun === stageKey(game)) add("illegal", "No planes are readied in the first stage of a scenario.", "59.36");
    if (!f) add("illegal", `There is no ${isBoat(s) ? "flying boat" : "air"} facility of ours at ${placeName(at)}.`, "36.16");
    else {
      const busy = squads(game).filter((x) => x.base === at && x.id !== by.id && isBoat(x) === isBoat(s) && ["t", "s"].some((q) => (x.served || {})[q] && x.served[q].at === phaseKey(game, q) && q === k)); if (f.kind !== "malta" && busy.length >= f.level) add("illegal", f.level ? `${f.name} is at capacity ${fmt(f.level)}, and ${some(busy.length, "squadron")} ${busy.length === 1 ? "has" : "have"} worked there this phase.` : `${f.name} is out of use.`, "36.14, 37.24");
      if (f.kind === "malta" && !f.level) add("illegal", `${f.name} is out of use.`, "36.14");
      if (crew) { /* the crews there need no SGSU and no supplies */ } else if (!by.sgsu && !bareOk(game, at)) add("illegal", `${by.name} has no SGSU, so it cannot ready planes.`, "35.17"); else if (by.dead) add("illegal", `${by.name} has lost its SGSU.`, "35.17");
      if (z) for (const [n, was, text] of [[r.fuel, sv.fuel, "fuel"], [r.fit, sv.fit, "refit"], [r.load, sv.load, "load"], [r.armed, sv.armed || 0, "arm"]]) if (n && n + was > z.all) add("illegal", `One ${what} can ${text} ${fmt(z.all)} planes in a phase${was ? `, and has done ${fmt(was)}` : ""}.`, "38.23, 38.33, 38.42");
      if (!crew && !paidUp(game, by) && (r.fit || rules.airUpkeep === "all") && did) add("illegal", `${by.name} has not had its own supplies this stage.`, "35.14");
      if (!f.free) for (const [x, name] of [["fuel", "fuel"], ["ammo", "ammunition"], ["stores", "stores"]]) if (r.cost[x] > have(game, at, x)) add("illegal", `This takes ${fmt(r.cost[x])} ${name}. ${f.name} has ${fmt(have(game, at, x))}.`, "38.24"); r.free = f.free;
    }
    if (k === "s" && game.ops !== 3) add("note", "Planes on strategic missions are readied at the end of the Game-Turn.", "38.32");
    const local = crew && s.crewed && s.crewed.at === key && s.crewed.places.includes(crew);
    if (r.fit && !o.one && local) add("illegal", `The crews at ${placeName(crew)} have already rolled for the planes of ${s.name} in this phase. One roll covers them all.`, "38.34"); else if (r.fit && !o.one && (sv.rolled || []).includes(s.id)) add("illegal", `${by.name} has already rolled for the planes of ${s.name} in this phase. One roll covers them all.`, "38.34");
    /* refit, rolled once for the squadron, or plane by plane */
    if (r.fit) {
      const list = jobs.filter((x) => x.fit), nats = [...new Set(list.map((x) => planeOf(x.l.t).nat))]; r.odds = 0;
      for (const nat of nats) { const g = list.filter((x) => planeOf(x.l.t).nat === nat), n = countOf(g.map((x) => ({ n: x.fit }))), mod = dieMod(game, g[0].l.t, by, s); r.mod = r.mod == null ? mod : r.mod; const want = (o.one ? Math.min(A.refitOne[rules.refitNat === "sgsu" ? by.nat : nat], 12) - (by.id === s.id ? 0 : 2) : 0), per = o.one ? sum(D6, (i) => D6.filter((j) => i + j <= want).length) / 36 : 0; r.want = want; r.odds += o.one ? n * per : sum(D6, (d) => Math.ceil(n * refitShare(d, mod) - 1e-9)) / 6; if (!o.one && isD6(o.die)) { let got = Math.ceil(n * refitShare(o.die, mod) - 1e-9); r.got = (r.got || 0) + got; for (const x of g) { x.done = Math.min(x.fit, got); got -= x.done; } } }
      if (o.one) { const n = o.good === "" || o.good == null ? NaN : Number(o.good); if (!(Number.isInteger(n) && n >= 0 && n <= r.fit)) add("stop", "Enter how many planes were refitted.", "38.39"); else { let got = n; r.got = n; for (const x of list) { x.done = Math.min(x.fit, got); got -= x.done; } } } else if (!isD6(o.die)) add("stop", "Roll for the refit.", "38.34");
    }
    return E.action(game, `${s.name}: planes readied at ${placeName(at)}`, issues, (n, lines) => {
      const b = airRef(n), q = b.sq[s.id], w = b.sq[by.id], v = E.clone(servedBy(n, w, k)); v.fuel += r.fuel; v.fit += r.fit; v.load += r.load; v.armed = (v.armed || 0) + r.armed; if (r.armed && !v.guns.includes(s.id)) v.guns.push(s.id); if (r.fit && !o.one) v.rolled = [...new Set([...(v.rolled || []), s.id])]; if (!crew) w.served = { ...w.served, [k]: v }; else if (r.fit && !o.one) q.crewed = { at: key, places: [...new Set([...(q.crewed && q.crewed.at === key ? q.crewed.places : []), crew])] };
      const add2 = []; for (const x of jobs) add2.push(...applyJob(q.lots[x.i], x, key)); q.lots = [...q.lots.filter((l) => l.n > 0), ...add2]; tidy(q);
      if (f && !f.free) for (const [c, x] of Object.entries(r.cost)) if (x) E.takeStock(n, at, c, Math.min(x, have(n, at, c)));
      const did2 = [r.fuel ? `${fmt(r.fuel)} fueled` : "", r.load ? `${fmt(r.load)} loaded` : "", r.armed ? `${fmt(r.armed)} armed` : ""].filter(Boolean); if (did2.length) lines.push(did2.join(", ")); if (r.fit) lines.push(o.one ? `Refit rolled plane by plane: ${fmt(r.got)} of ${fmt(r.fit)}` : `Refit: rolled ${o.die}${r.mod ? ` + ${r.mod}` : ""}: ${fmt(r.got)} of ${fmt(r.fit)}`);
      if (crew) lines.push("Work done by the crews there"); else if (by.id !== s.id) lines.push(`Work done by ${by.name}`); const c = Object.entries(r.cost).filter(([, x]) => x).map(([y, x]) => `${fmt(x)} ${y === "ammo" ? "ammunition" : y}`).join(", "); if (c) lines.push(f && f.free ? "No supplies are counted there" : `Used: ${c}`);
    }, { r });
  }
  /** Change part of a lot. The planes fueled, refitted, loaded and armed overlap as far as they can, so the most planes end up ready. */
  function applyJob(l, x, key) {
    const total = l.n, cuts = [...new Set([0, x.fuel, x.fit, x.done || 0, x.load, total])].filter((c) => c <= total).sort((a, b) => a - b), out = [], was = { ...l };
    for (let i = 1; i < cuts.length; i++) { const lo = cuts[i - 1], y = { ...E.clone(was), n: cuts[i] - lo }; if (lo < x.fuel) { y.fuel = true; y.row = x.row; } if (lo < (x.done || 0)) y.fit = true; if (lo < x.fit && !y.fit) y.tried = key; if (lo < x.load) y.load = x.kind; if (x.gun) y.gun = true; const tanked = (y.fuel && !was.fuel) || (y.row || 0) !== (was.row || 0); if (tanked) y.filled = key; if (tanked || (y.fit && !was.fit) || (y.load || "") !== (was.load || "") || (y.gun && !was.gun)) y.fresh = key; out.push(y); }
    l.n = 0; return out;
  }
  /** What it would take to make every plane at each base ready, against what lies there. */
  function needAll(game) {
    const by = new Map(); for (const s of squads(game)) for (const l of s.lots) {
      if (l.out) continue; const f = fieldAt(game, l.at, !!planeOf(l.t).boat); if (!by.has(l.at)) by.set(l.at, { at: l.at, name: placeName(l.at), field: f, planes: 0, ready: 0, fuel: 0, ammo: 0, stores: 0, unfit: 0, squads: new Set(), guns: new Set(), shop: new Set() });
      const b = by.get(l.at), p = planeOf(l.t), row = p.rows[l.row || 0] || {}; b.field = b.field || f; b.planes += l.n; b.squads.add(s.id); if (l.fuel && l.fit) b.ready += l.n; if (!l.fuel) b.fuel += l.n * (row.fuel || 0); if (!l.fit) { b.unfit += l.n; b.shop.add(s.id); } if (!l.load && (row.bomb || row.torp)) b.ammo += l.n; if (!l.gun) b.guns.add(s.id);
    }
    return [...by.values()].map((b) => ({ ...b, ammo: b.ammo + b.guns.size, stores: b.shop.size, squads: b.squads.size, free: !!(b.field && b.field.free), have: { fuel: b.field && b.field.free ? Infinity : have(game, b.at, "fuel"), ammo: b.field && b.field.free ? Infinity : have(game, b.at, "ammo"), stores: b.field && b.field.free ? Infinity : have(game, b.at, "stores") } })).sort((x, y) => x.name.localeCompare(y.name));
  }
  /** Bases on the map in a sandstorm whose refitted planes have not been checked yet (38.37). */
  function dusty(game) {
    const done = air(game).dust, out = {}; for (const s of squads(game)) for (const [i, l] of s.lots.entries()) if (l.fit && !l.out && validHex(l.at) && weatherAt(game, l.at) === "sandstorm" && !(done && done.at === stageKey(game) && done.hexes.includes(l.at))) (out[l.at] = out[l.at] || []).push({ s: s.id, i, n: l.n });
    return Object.entries(out).map(([hex, list]) => ({ hex, list, n: countOf(list), hit: Math.ceil(countOf(list) / 5 - 1e-9) }));
  }
  function sandstorm(game) {
    const [issues, add] = E.issueList(), list = dusty(game); if (!list.length) add("stop", "No refitted planes stand in a sandstorm.");
    return E.action(game, "Sandstorm over the airfields", issues, (n, lines) => { const a = airRef(n), key = stageKey(n), was = a.dust && a.dust.at === key ? a.dust.hexes : []; a.dust = { at: key, hexes: [...was, ...list.map((x) => x.hex)] }; const touched = []; for (const h of list) { const parts = E.spreadLoss(h.list.map((x) => ({ size: x.n })), h.hit); h.list.forEach((x, j) => { if (parts[j]) touched.push([x.s, x.i, parts[j]]); }); lines.push(`${placeName(h.hex)}: ${fmt(h.hit)} of ${fmt(h.n)} refitted planes must be refitted again (38.37)`); } const cut = touched.map(([s, i, k]) => [a.sq[s].lots[i], s, k]); for (const [l, s, k] of cut) { const x = split(a.sq[s], a.sq[s].lots.indexOf(l), k); x.fit = false; } for (const s of new Set(cut.map((c) => c[1]))) tidy(a.sq[s]); }, { list });
  }

  /* ---------- missions (39, 42.1) ---------- */
  /* can: capability letters that allow it. load: what must be carried. gun: guns needed. kind: t land support, s strategic. to: hex, lane, malta, field. */
  const BOMB = { can: "DB", load: ["bomb"], night: false, kind: "t", to: "hex", group: "Bombing" }, SHOOT = { can: "FD", gun: true, kind: "t", to: "hex", group: "Strafing" };
  const MISSIONS = {
    transfer: { name: "Transfer to another base", kind: "t", to: "field", any: true, group: "Other", cites: "42.1" }, capO: { name: "Offensive CAP", can: "F", night: true, dayOk: true, kind: "t", to: "hex", group: "Fighters", guns: true, cites: "40.2" }, capD: { name: "Defensive CAP, or escort", can: "F", night: true, kind: "t", to: "hex", group: "Fighters", guns: true, cites: "40.2" },
    scramble: { name: "Scramble", can: "S", night: true, kind: "t", to: "hex", group: "Fighters", guns: true, cites: "40.3" }, flak: { name: "Flak suppression", can: "F", kind: "t", to: "hex", gun: true, group: "Fighters", cites: "40.7" },
    sInf: { ...SHOOT, name: "Strafe infantry", cites: "40.61" }, sTrucks: { ...SHOOT, name: "Strafe trucks", cites: "40.62" }, sPlanes: { ...SHOOT, name: "Strafe planes on the ground", cites: "40.63" }, sDump: { ...SHOOT, name: "Strafe a supply dump", cites: "40.64" }, sTanks: { ...SHOOT, name: "Strafe tanks", side: "cw", armor: true, cites: "40.65" }, sPort: { ...SHOOT, name: "Strafe a port", cites: "40.66" }, sPipe: { ...SHOOT, name: "Strafe a water pipeline", cites: "40.67" },
    bUnits: { ...BOMB, name: "Bomb units", cites: "41.31" }, bTrucks: { ...BOMB, name: "Bomb trucks", cites: "41.32" }, bFlak: { ...BOMB, name: "Bomb flak", cites: "41.33" }, bShips: { ...BOMB, name: "Bomb ships", load: ["bomb", "torp"], side: "ax", cites: "41.34, 41.7" }, bDump: { ...BOMB, name: "Bomb a supply dump", cites: "41.35" }, bField: { ...BOMB, name: "Bomb an air facility", cites: "41.36" },
    bFort: { ...BOMB, name: "Bomb a fortification or Major City", night: true, nightCity: true, cites: "41.37" }, bRoad: { ...BOMB, name: "Bomb a road or railroad", night: true, cites: "41.38" }, bPort: { ...BOMB, name: "Bomb a port", load: ["bomb", "torp"], night: true, cites: "41.39B, 41.7" }, bMine: { ...BOMB, name: "Mine a harbor", load: ["mine"], cites: "41.39A" },
    recon: { name: "Reconnaissance of a hex", can: "R", kind: "t", to: "hex", empty: true, group: "Other", cites: "42.2" }, lift: { name: "Air transport, out and back", kind: "t", to: "field", lift: true, empty: true, group: "Other", cites: "42.3" }, stay: { name: "Air transport, staying there", kind: "t", to: "field", lift: true, empty: true, move: true, group: "Other", cites: "42.32" }, drop: { name: "Airdrop", kind: "t", to: "hex", lift: true, drop: true, empty: true, group: "Other", cites: "42.4" },
    vRecon: { name: "Look for Axis convoys", side: "cw", can: "R", kind: "s", to: "lane", empty: true, group: "Strategic", cites: "42.5" }, vBomb: { name: "Bomb an Axis convoy", side: "cw", can: "DB", load: ["bomb", "torp"], kind: "s", to: "lane", group: "Strategic", cites: "41.6" }, vCap: { name: "Defensive CAP over a convoy lane", side: "cw", can: "F", kind: "s", to: "lane", guns: true, group: "Strategic", cites: "41.63" }, vFlak: { name: "Flak suppression over a convoy lane", side: "cw", can: "F", gun: true, kind: "s", to: "lane", group: "Strategic", cites: "41.63" },
    vGuard: { name: "Offensive CAP over a convoy lane", side: "ax", can: "F", kind: "s", to: "lane", guns: true, group: "Strategic", cites: "41.63" }, mBomb: { name: "Bomb Malta", side: "ax", can: "DB", load: ["bomb"], kind: "s", to: "malta", group: "Strategic", cites: "44.2" }, mFlak: { name: "Flak suppression over Malta", side: "ax", can: "F", gun: true, kind: "s", to: "malta", group: "Strategic", cites: "44.2" }, mGuns: { name: "Strafe planes on Malta", side: "ax", can: "FD", gun: true, kind: "s", to: "malta", group: "Strategic", cites: "44.24, 40.63" }, mCap: { name: "CAP over Malta", can: "F", kind: "s", to: "malta", guns: true, group: "Strategic", cites: "39.5" },
  };
  /** May this mission be flown against this place off the map (36.5, 41.8, 33.0 II.D)? */
  function aimAt(side, what, key) {
    const o = A.off[key], ours = o && o.side === side; if (!o || o.kind === "sea") return false; if (ours) return /^(capO|capD|scramble)$/.test(what);
    if (o.kind === "box") return what === "bField" || what === "capD" || (what === "bPort" && (key === "Tripoli" || key === "Tunis"));
    if (o.kind === "malta") return key === "Valetta" && /^(bShips|capO|capD|flak)$/.test(what); return /^(bField|sPlanes|capO|capD|flak)$/.test(what);
  }
  const aims = (side, what) => (MISSIONS[what] && MISSIONS[what].to === "hex" ? Object.keys(A.off).filter((k) => aimAt(side, what, k)) : []);
  const missionsFor = (side) => Object.entries(MISSIONS).filter(([, m]) => !m.side || m.side === side);
  const targetOf = (m, to) => (m.to === "malta" ? ((A.off[to] || {}).kind === "malta" ? to : "") : /^lane:/.test(to || "") || A.off[to] ? to : normHex(to)), farTo = (from, m, to) => (m.to === "malta" ? airDist(from, "Luqa") : airDist(from, to)), isBomber110 = (g, t, r) => t === "de|Bf. 110" && r.as === "bomber" && rulesOf(g).bf110 === "bomb";
  /** Capability of this chart row for a mission: 0 none, 1 day, 2 both, 3 night only (34.18). */
  function able(g, t, r, m) {
    if (m.any) return 1; if (m.lift) return r.lift && !(m.drop ? r.lift.toe === 0 && !r.lift.tons : r.lift.drop && !r.lift.tons) && !r.only ? 1 : 0; if (r.only || (m.armor && !r.armor)) return 0; if (m.load && !m.load.some((k) => (k === "torp" ? r.torp : r.bomb))) return 0;
    const l = [...m.can].map((c) => r.can[c] || 0).filter(Boolean); if (m.load && isBomber110(g, t, r)) l.push(1); return !l.length ? 0 : l.includes(2) || (l.includes(1) && l.includes(3)) ? 2 : Math.min(...l);
  }
  /** Why these planes cannot fly the mission as they stand, worst first. Empty when they can. */
  function whyNot(g, s, l, m, to, night, far) {
    const out = [], p = planeOf(l.t), r = p.rows[l.row || 0] || {}, ok = able(g, l.t, r, m), key = stageKey(g);
    if (l.out) out.push("out on a mission"); if (l.hurt) out.push("needs repair"); if (m.any ? l.filled : l.fresh) out.push(`readied this ${/s$/.test(l.fresh) ? "Game-Turn" : "stage"}, flies from the next`); if (l.wait > ord(g)) out.push(`not before ${ordText(l.wait)}`);
    if (!ok) out.push(p.rows.some((x) => able(g, l.t, x, m)) ? "fueled for another load" : "cannot fly this mission"); else if (m.kind === "t" && !m.any && !m.lift && (night ? ok === 1 && !m.dayOk : ok === 3)) out.push(night ? "not at night" : "only at night");
    if (r.only && !m.any) out.push("this range is for transfers only"); const d = far == null ? farTo(l.at, m, to) : { n: far }; if (!d) out.push("no way there"); else if (d.n > (r.range || 0) * (m.any || m.move ? 2 : 1)) out.push(`${fmt(d.n)} hexes, range ${fmt((r.range || 0) * (m.any || m.move ? 2 : 1))}`);
    if (!l.fuel) out.push("no fuel"); if (!m.any && !l.fit) out.push("not refitted"); if (m.load && !m.load.includes(l.load)) out.push(`no ${m.load[0] === "mine" ? "mines" : m.load.length > 1 ? "bombs or torpedoes" : "bombs"}`); if (m.empty && l.load) out.push("carries bombs"); if (m.gun && !l.gun) out.push("guns not armed"); if (night && l.load === "torp") out.push("no torpedoes at night");
    if (m.kind === "s" ? l.usedGt === g.gt || l.used === key : l.used === key) out.push("has flown"); if (dutyOf(g, s) && dutyOf(g, s) !== m.kind) out.push(m.kind === "s" ? "on land support this Game-Turn" : "on strategic missions this Game-Turn"); else if (flownFor(g, s, m.kind === "s" ? "t" : "s")) out.push(m.kind === "s" ? "its squadron flew land support" : "its squadron flew strategic missions");
    return out;
  }
  /** Every plane on the books against a mission and target, the ones that can go first. */
  function reach(g, what, to0, night) {
    const m = MISSIONS[what], to = m && targetOf(m, to0); if (!m || !to) return []; const memo = {}, dist = (at) => (at in memo ? memo[at] : (memo[at] = farTo(at, m, to)));
    return everyone(g).filter((s) => !s.raid || m.to === "malta").flatMap((s) => s.lots.map((l, i) => { const p = planeOf(l.t), d = dist(l.at); return { s, l, i, key: `${s.id}.${i}`, d, why: whyNot(g, s, l, m, to, night, d ? d.n : null), could: p.rows.some((r) => able(g, l.t, r, m) && d && d.n <= r.range * (m.any || m.move ? 2 : 1)) }; })).filter((x) => x.could || !x.why.length).sort((a, b) => a.why.length - b.why.length || a.d.n - b.d.n);
  }
  const flownNow = (g, s) => sum(squads(g).flatMap((x) => x.lots.filter((l) => l.used === stageKey(g) && (l.by || x.id) === s.id)), (l) => l.n) + ((s.gone || {}).at === stageKey(g) ? s.gone.n : 0);
  const crete = (g) => { const m = A.comes.find((x) => x.side === "ax" && g.gt >= x.gt[0] && g.gt <= x.gt[1]) || { gt: [g.gt, g.gt] }, c = air(g).crete, most = Math.max(0, 3 * (m.gt[1] - m.gt[0] + 1) - 4); return { from: m.gt[0], most, used: c && c.from === m.gt[0] ? c.used : [] }; };
  /** o: what, to, night, take {"squad.lot": n}, near {base: true}, far {base: hexes}, crew [pilot ids], join (squadron the planes move to), coast. */
  function flyMission(game, o) {
    const [issues, add] = E.issueList(), a = air(game), rules = rulesOf(game), m = MISSIONS[o.what], key = stageKey(game), r = { n: 0, bomb: 0, tac: 0, fuel: 0, slow: null, fast: null, far: {} }; if (!m) { add("stop", "Choose the mission."); return E.action(game, "Mission", issues, () => {}, { r }); }
    const to = targetOf(m, o.to), night = !!o.night && !!m.night, take = Object.entries(o.take || {}).map(([k, n]) => { const [id, i] = k.split("."), s = a.sq[id], l = s && s.lots[+i]; return l && { s, i: +i, l, n: Math.min(l.n, Math.max(0, Math.floor(Number(n) || 0))) }; }).filter((x) => x && x.n > 0), field = m.to === "field";
    const good = m.to === "malta" ? !!to : (m.to === "lane" ? REF.sea.lanes.some((l) => `lane:${l.id}` === to) : field ? !!(A.off[to] || validHex(to)) : validHex(to) || !!A.off[to]); if (!good) add("stop", m.to === "malta" ? "Choose the field on Malta." : m.to === "lane" ? "Choose the lane." : field ? "Choose the base they fly to." : "Enter the target hex."); if (!take.length) add("stop", "Choose the planes."); if (m.side && m.side !== game.side) add("illegal", `Only the ${m.side === "cw" ? "Commonwealth" : "Axis"} flies this mission.`, m.cites);
    if (o.night && !m.night) add("illegal", "This mission may not be flown at night.", "39.4");
    if (m.kind === "s" && game.ops > 1) add("cost", "Strategic missions are flown before the first stage of the Game-Turn.", "39.13");
    if (good) {
      if (m.to === "hex" && A.off[to] && !aimAt(game.side, o.what, to)) add("illegal", `This mission may not be flown against ${to}.`, A.off[to].kind === "box" ? "41.81" : A.off[to].kind === "malta" ? "33.0" : "36.5"); if (o.what === "bPort" && to === "Tunis" && night) add("illegal", "At night only the port of Tripoli may be bombed there.", "41.86");
      if (inCity(game, to) && (o.what === "bUnits" || o.what === "bTrucks")) { const lv = E.fortAt(game, to).level, most = o.what === "bUnits" ? 1 : 0; if (lv > most) add("illegal", `${placeName(to)} has Fortification Level ${fmt(lv)} on our books. ${most ? "Units there may be bombed at level 1 or less" : "Trucks there may be bombed only at level 0"}. Correct the level on the Construction page if it has fallen.`, most ? "41.31" : "41.32"); }
      if (stormAt(game, to)) add("illegal", `There is a ${stormAt(game, to)} at ${placeName(to)}.`, "37.22"); if (m.to === "lane") { const l = REF.sea.lanes.find((x) => `lane:${x.id}` === to); if (l && l.gt > game.gt) add("illegal", `This lane opens in Game-Turn ${l.gt}.`, "56.18"); if (l && ["vBomb", "vCap", "vFlak"].includes(o.what) && !E.isFound(game, to)) add("illegal", "No convoy has been found in this lane this Game-Turn. Look for it first, and record the answer on the Malta and convoys page.", "41.64"); } if (m.to === "malta") E.raidCheck(game, take, add);
      if (SHOOT.group === m.group && inCity(game, to)) add("illegal", "Strafing may not take place in a Major City.", "40.55"); if (o.what === "recon" && inCity(game, to)) add("illegal", "Major Cities may not be scouted from the air.", "42.2"); if (o.what === "bRoad" && night && !o.coast) add("illegal", "At night only a road in a coastal hex may be bombed.", "41.38"); if (m.nightCity && night && !inCity(game, to)) add("illegal", "At night only a Major City may be bombed, not a fortification.", "41.37");
      if (m.drop) { if (inCity(game, to)) add("illegal", "No airdrop into a Major City.", "42.43"); if (E.map && E.validHex(to)) {
        const t = E.map.groundAt(to), one = E.map.near(to), two = [...new Set([to, ...one, ...one.flatMap(E.map.near)])], net = E.railNet(game).near, good = (h) => net.has(h) || ["village", "city", "oasis"].includes(E.placeAt(game, h).kind) || fieldAt(game, h) || E.map.near(h).some((q) => { const c = E.map.crossing(h, q); return c.road || c.rail || c.roadPlan; }) || E.worksAt(game, h).road === "built" || E.worksAt(game, h).rail === "built";
        if (!["clear", "gravel", "desert"].includes(t)) add("illegal", `${to} is ${t === "sea" ? "sea" : REF.terrain[t] ? REF.terrain[t].name.toLowerCase() : "off the map"}. Airdrops go into clear, gravel or desert.`, "42.43"); else if (!two.some(good)) { const ours = E.unitsIn(game, to).length > 0; add(ours ? "note" : "illegal", `The hex must be within two hexes of a road, railroad, village, oasis, city or air facility.${ours ? " That does not matter for supplies dropped to our own units beside the enemy." : ""}`, ours ? "42.43, 42.46" : "42.43, 42.44"); }
      }
      add("note", "Units may not be dropped next to the enemy. Planes start from an air facility.", "42.43, 42.44"); } if (o.what === "sPort" && night) add("illegal", "Ports are not strafed at night.", "40.66");
    }
    const from = [...new Set(take.map((x) => x.l.at))], bySq = new Map(); for (const x of take) bySq.set(x.s, (bySq.get(x.s) || 0) + x.n);
    for (const at of from) {
      const typed = (o.far || {})[at], d = typed !== "" && typed != null ? { n: Number(typed) } : good ? farTo(at, m, to) : null; r.far[at] = d; if (!good) continue;
      if (!d) add("illegal", `There is no way from ${placeName(at)} to ${placeName(to)} on the distance charts.`, "37.4"); else if (d.via && !/^lane:/.test(to)) add("note", `${placeName(at)} to ${placeName(to)}: the charts have no direct flight. ${fmt(d.n)} hexes by way of ${d.via.join(" and ")}.`, "37.4");
      if (stormAt(game, at)) add("illegal", `There is a ${stormAt(game, at)} at ${placeName(at)}.`, "37.22"); if ((o.near || {})[at] && !inCity(game, at)) add("illegal", `An enemy combat unit is next to ${placeName(at)}. Its planes may only try an emergency flight.`, "37.31, 39.11");
      const boats = take.some((x) => x.l.at === at && planeOf(x.l.t).boat), f = fieldAt(game, at, boats), up = new Set(squads(game).flatMap((s) => [...s.lots.filter((l) => l.used === key && (l.home || l.at) === at && !!planeOf(l.t).boat === boats).map((l) => l.by || s.id), ...((s.gone || {}).at === key && s.gone.from === at ? [s.id] : [])])); for (const x of take) if (x.l.at === at) up.add(x.s.id);
      if (!f) add("illegal", `There is no air facility of ours at ${placeName(at)}.`, "36.0"); else if (f.kind === "malta" ? take.length && sum(take.filter((x) => x.l.at === at), (x) => x.n) > 18 * f.level : up.size > f.level) add("illegal", f.kind === "malta" ? `${f.name} can handle ${fmt(18 * f.level)} planes.` : f.level ? `${f.name} can launch ${some(f.level, "squadron")} in a stage, and this would make ${fmt(up.size)}.` : `${f.name} is out of use.`, "37.24");
    }
    for (const x of take) {
      const { s, l, n } = x, p = planeOf(l.t), w = p.rows[l.row || 0] || {}, d = r.far[l.at], limit = w.range * (m.any || m.move ? 2 : 1); x.p = p; x.w = w;
      for (const t of whyNot(game, s, l, m, to, night, d ? d.n : -1)) { if (/hexes, range|no way there/.test(t)) continue; add(/out on a mission|not before|needs repair/.test(t) ? "stop" : "illegal", `${s.name}, ${p.name}: ${t}.`, /^readied/.test(t) ? "33.0, 38.32" : /fuel|refitted/.test(t) ? "37.15" : /guns/.test(t) ? "38.43" : /flown|flew|squadron|Game-Turn/.test(t) ? "39.16, 39.19" : /bombs|torpedoes|mines/.test(t) ? "41.0" : m.cites); }
      if (d && d.n > limit) add("illegal", `${s.name}, ${p.name}: ${fmt(d.n)} hexes from ${placeName(l.at)}. Range ${fmt(limit)}${m.any || m.move ? ", doubled for a transfer" : ""}.`, "37.21");
      r.n += n; r.fuel += n * (w.fuel || 0); if (l.gun) r.tac += n * w.tac; if (m.load) r.bomb += n * (l.load === "torp" ? w.torp || 0 : w.bomb || 0); const man = p.boat ? w.man : manOf(l.t, w, night); r.slow = r.slow == null ? man : Math.min(r.slow, man); r.fast = r.fast == null ? man : Math.max(r.fast, man);
      if (m.guns && !l.gun) add("cost", `${s.name}, ${p.name}: guns not armed, so TacAir 0. They may not fire.`, "38.43"); if ((l.at !== s.base || s.dead) && !m.any && !m.move) add("note", `${s.name}, ${p.name}: based at ${placeName(l.at)}, away from the SGSU.`, "35.11");
      if (rules.capAfrica === "none" && m.kind === "s" && /^lane:/.test(to || "") && o.what === "vCap" && game.side === "cw" && (A.off[l.at] || {}).kind !== "malta") add("illegal", "Fighters based in Africa may not fly CAP over the convoy lanes. They may suppress flak there.", "40.24"); if (o.what === "vGuard" && (A.off[l.at] || {}).kind !== "sea") add("illegal", "Axis fighters in Africa may not cover convoys.", "41.63");
      if ((A.off[l.at] || {}).kind === "malta" && /^cap|^scramble/.test(o.what) && (A.off[to] || {}).kind !== "malta") add("illegal", "Fighters on Malta fly CAP only over Malta or against Axis convoys.", "40.24");
    }
    for (const [s, n] of bySq) { if (s.raid) continue; const z = sizeOf(game, s), was = flownNow(game, s); if (z && n + was > z.ready) add("illegal", `${s.name} may fly ${fmt(z.ready)} planes in a stage. This makes ${fmt(n + was)}. The rest are its reserve.`, "35.26, 37.24"); }
    r.crowd = night && m.load ? Math.floor(r.bomb / 2) : r.bomb; const torps = sum(take.filter((x) => x.l.load === "torp"), (x) => x.n); if (o.what === "vBomb" && torps * 2 >= r.n && torps) { r.crowd = Math.ceil(r.bomb * 1.25 - 1e-9); r.torps = true; }                          // 41.45, 41.73
    if (m.load && from.includes("Crete")) { const c = crete(game); if (!c.used.includes(key) && c.used.length >= c.most) add("illegal", "Bombers on Crete must leave out four stages each month. None are left to bomb in.", "43.23"); }
    if (o.what === "scramble" && take.length) { for (const at of from) { const d = r.far[at], row = d && A.scramble.find((x) => d.n <= x[0]); if (d && !row) add("illegal", `${fmt(d.n)} hexes from ${placeName(at)}. Scrambled planes reach 15.`, "40.4"); r.need = r.need || {}; if (row) r.need[at] = row[1] - (night ? 2 : 0); } if (take.some((x) => x.l.at !== x.s.base)) add("note", "Reserves may not scramble.", "35.26"); }
    if (o.what === "sPort" && good && !a.out.some((x) => x.what === "bPort" && x.to === to && !x.night)) add("note", "Strafing a port counts only together with a bombing raid on it in the same stage. None is in the air yet.", "40.66"); if (o.what === "bMine" && r.n < 6) add("cost", "Mining a harbor takes one die for each six bombers.", "41.39A"); if (o.what === "bShips" || (o.what === "bPort" && torps)) { if (torps && torps < r.n) add("note", "Planes with torpedoes and planes with bombs make two attacks.", "41.72"); }
    if (night && o.what === "capO" && take.some((x) => x.w.can.F === 1)) add("note", "At night these fighters have no zone, and each squadron must roll 1 to find the bombers.", "41.46, 41.47");
    /* where the planes go when they do not come back to their base */
    const moving = m.any || m.move, join = moving && o.join ? a.sq[o.join] : null, boat = take.some((x) => planeOf(x.l.t).boat);
    if (field && good && take.length) {
      const f = checkBase(game, to, boat, add); if (f && !moving && !f.level) add("illegal", `${f.name} is out of use.`, "36.14"); if (take.some((x) => !!planeOf(x.l.t).boat !== boat)) add("illegal", "Flying boats and other planes need different bases.", "34.4"); if (from.includes(to)) add("stop", "They are already there.");
      if (f && moving) mayLand(game, to, boat, join ? [join.id] : [...bySq.keys()].map((x) => x.id), r.n, add);
      if (moving && ["Italy", "Sicily", "Crete"].includes(to) && from.some((x) => ["Italy", "Sicily", "Crete"].includes(x))) add("note", "Moving between Italy, Sicily and Crete takes the whole stage.", "43.14");
    }
    if (join) { if (join.base !== to) add("illegal", `${join.name} is at ${placeName(join.base)}, not ${placeName(to)}.`, "35.22"); let extra = 0; for (const x of take) if (x.s !== join) { checkJoin(game, join, x.l.t, x.n, add, extra); mayLeave(game, x.s, join, extra + x.n, add); extra += x.n; } }
    else if (moving && good && take.some((x) => x.s.base !== to && !x.s.dead)) add("note", fieldCrew(game, to) ? "They stay with their squadron, which is based elsewhere. The crews there can ready them." : "They stay with their squadron, whose SGSU is elsewhere. Another SGSU may ready them, with 1 added to the refit die.", fieldCrew(game, to) ? "8.87" : "35.17");
    /* pilots */
    const crew = (o.crew || []).map((id) => a.pilots.find((p) => p.id === +id)).filter(Boolean); r.crew = crew;
    for (const p of crew) { const mine = take.filter((x) => x.s.id === p.sq && x.p.pilot), name = pilotName(p); if (!mine.length) add("illegal", `${name} belongs to another squadron.`, "40.12"); else if (p.t && !mine.some((x) => x.l.t === p.t)) add("illegal", `${name} is trained on the ${planeOf(p.t).name}.`, "40.14"); if (p.ready > ord(game)) add("illegal", `${name} may fly from ${ordText(p.ready)} on.`, "40.13, 40.14"); if (p.out || p.used === key) add("illegal", `${name} has already flown this stage.`, "40.1"); }
    for (const [s] of bySq) { const n = sum(take.filter((x) => x.s === s && x.p.pilot), (x) => x.n); if (crew.filter((p) => p.sq === s.id).length > n) add("stop", `${s.name} sends ${some(n, "plane")}, fewer than the pilots chosen.`, "40.16"); }
    const title = `${m.name}: ${r.n} plane${r.n === 1 ? "" : "s"}${m.to === "malta" && !to ? "" : `${m.to === "malta" ? `, ${to}` : ` to ${placeName(to)}`}`}${night ? " at night" : ""}`;
    return E.action(game, title, issues, (n, lines) => {
      const b = airRef(n), id = moving ? 0 : ++n.seq, list = {}, cut = take.map((x) => ({ ...x, l: b.sq[x.s.id].lots[x.i] })); if (id) b.out = [...b.out, { id, what: o.what, to, night, gt: n.gt, ops: n.ops, kind: m.kind, ...(m.lift ? { sets: take.map((x) => ({ t: x.l.t, row: x.l.row || 0, n: x.n, at: x.l.at })) } : {}), bomb: r.crowd, tac: r.tac, far: Object.fromEntries(from.filter((x) => r.far[x] && Number.isFinite(r.far[x].n)).map((x) => [x, r.far[x].n])) }];
      for (const c of cut) {
        const q = b.sq[c.s.id], x = split(q, q.lots.indexOf(c.l), c.n), base = x.at; lines.push(`${c.s.name}: ${fmt(c.n)} ${c.p.name} from ${placeName(base)}${r.far[base] ? `, ${fmt(r.far[base].n)} hexes` : ""}`);
        if (id) { x.with = x.load || ""; x.armed = !!x.gun; } x.fuel = false; x.fit = false; x.load = ""; if (rules.airArm === "mission" && !m.any) x.gun = false; x.used = key; x.by = q.id; if (m.kind === "s") x.usedGt = n.gt; x.home = base; q.flew = { ...(q.flew && q.flew.gt === n.gt ? q.flew : { gt: n.gt }), [m.kind]: true }; if (id) x.out = id;
        if (moving) { x.at = to; if (join && join.id !== q.id) { q.lots = q.lots.filter((y) => y !== x); b.sq[join.id].lots.push(x); list[join.id] = 1; } } list[q.id] = 1;
      }
      if (m.to === "malta") E.raidSent(n, take);
      if (moving && m.lift) b.hold = [...(b.hold || []).filter((x) => x.at === key), { id: ++n.seq, to, at: key, sets: take.map((x) => ({ t: x.l.t, row: x.l.row || 0, n: x.n, at: x.l.at })) }];
      for (const p of b.pilots) if (crew.some((y) => y.id === p.id)) { p.used = key; if (id) p.out = id; if (moving && join && p.sq !== join.id) { p.sq = join.id; } } if (crew.length) lines.push(`Rated pilots: ${crew.map(pilotName).join(", ")}`);
      if (m.load) { lines.push(`Bomb Points: ${fmt(r.bomb)}${r.crowd !== r.bomb ? `, counted as ${fmt(r.crowd)}` : ""}`); if (from.includes("Crete")) { const c = crete(n); n.air.crete = { from: c.from, used: [...new Set([...c.used, key])] }; } } if (m.gun && r.tac) lines.push(`TacAir: ${fmt(r.tac)}`); if (join) lines.push(`They join ${join.name}`);
      for (const k of Object.keys(list)) { tidy(b.sq[k]); drop(b, b.sq[k]); }
    }, { r, take });
  }
  const NIGHT4 = new Set(["cw|Blenheim Mk. IVF", "de|Ju. 88C"]);
  /** Maneuver by day or by night (40.92, and the errata for the Bf. 110). */
  const manOf = (t, row, night) => (night ? row.manNight || row.man : row.man - (NIGHT4.has(t) ? 4 : 0));
  /** A plane is down: what only mattered in the air is forgotten. */
  const landed = (l) => { for (const k of ["out", "with", "armed", "met", "back", "jet", "short"]) delete l[k]; };
  /** Planes of these missions have fired: their guns need ammunition again (38.43, 50.15). crew: from crewsOf, before anything was split. */
  function spendGuns(n, crew) { if (rulesOf(n).airArm === "fight") for (const y of crew) { const l = n.air.sq[y.s.id].lots[y.i]; if (l.armed) l.gun = false; } }
  const crewsOf = (g, id) => everyone(g).flatMap((s) => s.lots.map((l, i) => ({ s, l, i, key: lotKey(s, l) })).filter((x) => x.l.out === id));
  /** Planes return (37.23). o: id, lost {"squad.lot": n}, dead [pilot ids], to {"squad.lot": base}. */
  /** Missions saved in the air before the app kept each plane's load and guns with it. They lack `far`. */
  function airUpgrade(g) {
    if (!g.air || !Array.isArray(g.air.out)) return; for (const f of g.air.out) { if (f.far) continue; const m = MISSIONS[f.what]; for (const x of crewsOf(g, f.id)) { const r = planeOf(x.l.t).rows[x.l.row || 0] || {}; if (f.tac > 0) x.l.armed = true; if (m.load && !x.l.with) x.l.with = m.load.includes("mine") ? "mine" : f.bomb > 0 && r.bomb ? "bomb" : r.torp ? "torp" : ""; } f.far = {}; }
  }
  function comeHome(game, o) {
    const [issues, add] = E.issueList(), a = air(game), fl = a.out.find((x) => x.id === +o.id), list = fl ? crewsOf(game, fl.id) : [], m = fl && MISSIONS[fl.what]; if (!fl) { add("stop", "They are already home."); return E.action(game, "Planes come home", issues, () => {}); } if (E.isMaltaRaid(game, fl)) add("stop", "Planes that raided Malta come home together, on the Malta and convoys page.", "44.28");
    for (const x of list) { x.lost = Math.floor(Number((o.lost || {})[x.key]) || 0); if (x.lost < 0 || x.lost > x.l.n) add("stop", `${x.s.name} sent ${fmt(x.l.n)} ${lotName(x.l)}.`); const to = (o.to || {})[x.key]; x.to = to && to !== x.l.at ? (A.off[to] ? to : normHex(to)) : ""; const left = x.l.n - x.lost; if (!left) x.to = "";
      if (x.to) { const boat = !!planeOf(x.l.t).boat, f = checkBase(game, x.to, boat, add), d = airDist(fl.to === "Malta" ? "Luqa" : fl.to, x.to), w = planeOf(x.l.t).rows[x.l.row || 0] || {}, was = fieldAt(game, x.l.at, boat); if (d && d.n > w.range) add("illegal", `${x.s.name}, ${lotName(x.l)}: ${fmt(d.n)} hexes to ${placeName(x.to)}, range ${fmt(w.range)}.`, "37.21"); if (was && was.level) add("note", `Planes land elsewhere only if ${placeName(x.l.at)} can no longer hold them.`, "37.23"); }
      if (left && x.l.short) { const d = airDist(fl.to === "Malta" ? "Luqa" : fl.to, x.to || x.l.at), w = planeOf(x.l.t).rows[E.cleanRow(x.l.t, x.l.row || 0)] || {}; if (d && d.n > w.range) add("illegal", `${x.s.name}, ${lotName(x.l)}: without its tanks it flies ${fmt(w.range)} hexes, and ${placeName(x.to || x.l.at)} is ${fmt(d.n)} away. If no base is in range it crashes: count it as lost.`, "45.7, 37.23"); }
      else if (left) { const f = fieldAt(game, x.l.at, !!planeOf(x.l.t).boat); if (!f || !f.level) add("illegal", `${placeName(x.l.at)} can no longer take planes. Choose another base.`, "37.23"); } }
    for (const boat of [false, true]) for (const to of new Set(list.filter((x) => x.to && !!planeOf(x.l.t).boat === boat).map((x) => x.to))) { const l = list.filter((x) => x.to === to && !!planeOf(x.l.t).boat === boat); mayLand(game, to, boat, l.map((x) => x.s.id), sum(l, (x) => x.l.n - x.lost), add); }
    if (!fl.hit && E.isRaid(fl) && fl.kind === "t" && E.flightNow(game, fl).n) add("note", "Their attack has not been worked out. Once they are home it no longer can be.", "41.0"); if (!fl.hit && m.lift && list.length) add("note", "Their cargo has not been recorded. Do that before they come home.", "42.3");
    const dead = (o.dead || []).map((id) => a.pilots.find((p) => p.id === +id && p.out === fl.id)).filter(Boolean), gone = sum(list, (x) => x.lost); for (const s of new Set(list.map((x) => x.s))) { const n = sum(list.filter((x) => x.s === s), (x) => x.lost), d = dead.filter((p) => p.sq === s.id).length; if (d > n) add("stop", `${s.name} lost ${some(n, "plane")}, fewer than the pilots marked lost.`); const aloft = a.pilots.filter((p) => p.out === fl.id && p.sq === s.id).length - d, left = sum(list.filter((x) => x.s === s && planeOf(x.l.t).pilot), (x) => x.l.n - x.lost); if (aloft > left) add("cost", `${s.name}: ${some(aloft, "rated pilot")} but ${some(left, "plane")} came back. Mark who was lost, unless they bailed out and were found.`, "45.6"); }
    return E.action(game, `Home from ${m.name.toLowerCase()}${fl.to === "Malta" ? "" : ` at ${placeName(fl.to)}`}`, issues, (n, lines) => {
      const b = airRef(n), found = new Set(); for (const x of list) { const l = b.sq[x.s.id].lots[x.i]; if (x.lost) lines.push(`${x.s.name}: ${fmt(x.lost)} ${lotName(l)} lost`); if (x.to) { l.at = x.to; lines.push(`${x.s.name}: ${fmt(l.n - x.lost)} ${lotName(l)} land at ${placeName(x.to)}`); } l.n -= x.lost; const q = b.sq[x.s.id]; if (x.lost && o.search && planeOf(l.t).pilot) { b.shot = [...(b.shot || [])]; const men = dead.filter((p) => p.sq === (l.by || q.id) && !found.has(p.id)); for (let k = 0; k < x.lost; k++) { const man = men[k]; if (man) found.add(man.id); b.shot.push({ id: ++n.seq, t: l.t, row: l.row || 0, ...(l.as ? { as: l.as } : {}), sq: q.id, at: x.l.at, kind: fl.kind, o: ord(n), ...(man ? { man: { id: man.id, r: man.r, nat: man.nat, sq: man.sq, ready: man.ready || 0, ...(man.t ? { t: man.t } : {}), ...(man.name ? { name: man.name } : {}), ...(man.kills ? { kills: man.kills } : {}) } } : {}) }); } } landed(l); if (x.lost && l.used === stageKey(n)) q.gone = { at: stageKey(n), n: ((q.gone || {}).at === stageKey(n) ? q.gone.n : 0) + x.lost, from: x.l.at }; }
      b.pilots = b.pilots.filter((p) => { if (p.out !== fl.id) return true; delete p.out; delete p.back; if (!dead.some((d) => d.id === p.id)) return true; lines.push(`${pilotName(p)} is ${o.search ? "shot down" : "lost"}`); return false; }); b.out = b.out.filter((x) => x.id !== fl.id); for (const id of new Set(list.map((x) => x.s.id))) { tidy(b.sq[id]); drop(b, b.sq[id]); } if (!gone) lines.push(fl.flak || (fl.fought || []).length ? "No further losses" : "No losses");
    }, { list, flight: fl });
  }
  /** An enemy unit has moved next to the base (37.3). o: from, to, saved {"squad.lot": planes that got away}. */
  function escape(game, o) {
    const [issues, add] = E.issueList(), from = A.off[o.from] ? o.from : normHex(o.from), to = A.off[o.to] ? o.to : normHex(o.to), list = squads(game).flatMap((s) => s.lots.map((l, i) => ({ s, l, i, key: lotKey(s, l) }))).filter((x) => x.l.at === from && x.l.fuel && usable(game, x.l)), d = from && to ? airDist(from, to) : null; let any = 0;
    if (!list.length) add("stop", from ? `No fueled planes stand at ${placeName(from)}.` : "Choose the base in danger.", "37.32"); if (!A.off[to] && !validHex(to)) add("stop", "Choose where they fly."); else if (from === to) add("stop", "Choose another base."); if (inCity(game, from)) add("note", "A base in a Major City is not in danger from units next to it.", "37.31");
    for (const x of list) { const p = planeOf(x.l.t); x.odds = p.pilot ? 3 : 2; x.typed = (o.saved || {})[x.key]; x.n = Math.floor(Number(x.typed) || 0); if (x.n < 0 || x.n > x.l.n) add("stop", `${x.s.name} has ${fmt(x.l.n)} ${p.name} there.`); any += x.n; if (x.n && d && d.n > 2 * (p.rows[x.l.row || 0] || {}).range) add("illegal", `${x.s.name}, ${p.name}: ${fmt(d.n)} hexes. Its doubled range is ${fmt(2 * p.rows[x.l.row || 0].range)}.`, "37.34"); }
    const go = list.filter((x) => x.n); for (const boat of new Set(go.map((x) => !!planeOf(x.l.t).boat))) { const l = go.filter((x) => !!planeOf(x.l.t).boat === boat); if (checkBase(game, to, boat, add)) mayLand(game, to, boat, l.map((x) => x.s.id), sum(l, (x) => x.n), add); } for (const k of [from, to]) if (k && stormAt(game, k)) add("illegal", `There is a ${stormAt(game, k)} at ${placeName(k)}.`, "37.22"); if (list.length && from !== to && !d && (A.off[to] || validHex(to))) add("illegal", "There is no way there on the distance charts.", "37.4");
    if (list.length && list.every((x) => x.typed == null || x.typed === "")) add("stop", "Roll one die for each plane, and enter how many got away.", "37.33");
    return E.action(game, `Emergency flight from ${placeName(from)}: ${some(any, "plane")} got away`, issues, (n, lines) => { const b = airRef(n), cut = go.map((x) => ({ ...x, l: b.sq[x.s.id].lots[x.i] })); for (const x of cut) { const q = b.sq[x.s.id], l = split(q, q.lots.indexOf(x.l), x.n); Object.assign(l, { fuel: false, fit: false, load: "", at: to }); lines.push(`${x.s.name}: ${fmt(x.n)} of ${fmt(list.find((y) => y.key === x.key).l.n)} ${lotName(l)} to ${placeName(to)}`); } for (const x of cut) tidy(b.sq[x.s.id]); const stay = sum(list, (x) => x.l.n - x.n); if (stay) lines.push(`${some(stay, "fueled plane")} could not get away`); }, { list, d });
  }

  /* ---------- pilots (40.1, 34.83) ---------- */
  const aces = (g) => ({ ...E.defaultRulings(), ...g.rulings }).aces === "yes";
  const pilotName = (p) => p.kills ? `${p.name || `Pilot ${p.id}`} (rating ${p.r}, ${p.kills} shot down)` : p.name || `Pilot ${p.id} (rating ${p.r})`, trainee = (g, s, t) => t || ([...s.lots].filter((l) => planeOf(l.t).pilot).sort((x, y) => y.n - x.n)[0] || {}).t || "";
  /** Rolls due this month, and Marseille. */
  function pilotsDue(g) {
    const m = A.comes.find((x) => x.side === g.side && g.gt >= x.gt[0] && g.gt <= x.gt[1]), out = [], key = m ? m.gt[0] : 0, a = air(g); if (g.gt > 102 || aces(g)) return out;
    const block = g.gt < 7 ? null : key || Math.floor((g.gt - 7) / 4) * 4 + 7; if (block) for (const nat of g.side === "cw" ? ["cw"] : ["it", "de"]) if (!(nat === "de" && g.gt < 23) && a.rolled[nat] !== monthOf(g)) out.push(nat);
    return out;
  }
  const monthOf = (g) => Math.floor((g.gt + 1) / 4);             // GT 7 opens November 1940, and each month has four Game-Turns
  const marseille = (g) => g.side === "ax" && g.gt === 29 && !aces(g) && !air(g).rolled.marseille;
  /** o: nat, dice (sum of two). */
  function pilotRoll(game, o) {
    const [issues, add] = E.issueList(), row = (A.pilots[o.nat] || {})[o.dice]; if (!pilotsDue(game).includes(o.nat)) add("illegal", "Pilots are rolled for once a month, from November 1940 to October 1942.", "34.83"); if (!row) add("stop", "Roll two dice and add them."); if (game.ops !== 1) add("note", "Pilots arrive in the first stage of the month.", "34.83");
    return E.action(game, `${NAT[o.nat] || ""} pilots: rolled ${o.dice || "?"}`, issues, (n, lines) => { const a = airRef(n); a.rolled = { ...a.rolled, [o.nat]: monthOf(n) }; row.forEach((k, i) => { for (let j = 0; j < k; j++) a.pilots = [...a.pilots, { id: ++n.seq, r: i + 1, nat: o.nat, sq: "", ready: 0 }]; }); const got = row.map((k, i) => (k ? `${fmt(k)} of rating ${i + 1}` : "")).filter(Boolean); lines.push(got.length ? got.join(", ") : "None"); }, { row });
  }
  function addPilots(game, o) {
    const [issues, add] = E.issueList(), n = Math.floor(Number(o.n) || 0), r = Number(o.r), ace = o.name === "Marseille"; if (aces(game)) add("illegal", "With your own aces, no rated pilots arrive.", "40.18"); if (!ace && ![1, 2, 3, 4, 6].includes(r)) add("stop", "Ratings are 1, 2, 3, 4 or 6."); if (!ace && (n < 1 || n > 60)) add("stop", "Enter how many."); if (ace && !marseille(game)) add("illegal", "Marseille arrives once, in Game-Turn 29.", "34.89b");
    return E.action(game, ace ? "Marseille arrives, rating 6" : `${some(n, "pilot")} of rating ${r}`, issues, (m) => { const a = airRef(m); for (let i = 0; i < (ace ? 1 : n); i++) a.pilots = [...a.pilots, { id: ++m.seq, r: ace ? 6 : r, nat: ace ? "de" : o.nat || (game.side === "cw" ? "cw" : "it"), sq: "", ready: 0, ...(ace ? { name: "Marseille" } : {}) }]; if (ace) a.rolled = { ...a.rolled, marseille: 1 }; });
  }
  /** o: ids, sq ("" takes them off a squadron, "x" removes them for good), t (type to train on). */
  function postPilots(game, o) {
    const [issues, add] = E.issueList(), a = air(game), ps = (o.ids || []).map((id) => a.pilots.find((p) => p.id === +id)).filter(Boolean), s = a.sq[o.sq], t = s && trainee(game, s, o.t); if (!ps.length) add("stop", "Choose the pilots."); if (o.sq && o.sq !== "x" && !s) add("stop", "Choose the squadron."); if (s && !t) add("stop", `${s.name} has no planes that need a pilot.`, "40.16"); if (ps.some((p) => p.out)) add("stop", "Pilots on a mission cannot be moved.");
    const wait = (p) => (!p.t || (p.t === t && p.sq === o.sq) ? 0 : p.t === t ? 1 : 3); if (s && t) for (const p of ps) { if (wait(p) === 1) add("note", `${pilotName(p)} may not fly this stage.`, "40.13"); if (wait(p) === 3) add("cost", `${pilotName(p)} trains on the ${planeOf(t).name} and may fly from ${ordText(ord(game) + 3)} on.`, "40.14"); }
    return E.action(game, `${ps.map(pilotName).join(", ")}: ${o.sq === "x" ? "removed" : s ? `to ${s.name}` : "without a squadron"}`, issues, (n) => { const b = airRef(n), on = new Set(ps.map((p) => p.id)); if (o.sq === "x") { b.pilots = b.pilots.filter((p) => !on.has(p.id)); return; } for (const p of b.pilots) if (on.has(p.id)) { const w = s ? wait(p) : 0; p.sq = o.sq || ""; if (s) { if (w) p.ready = Math.max(p.ready || 0, ord(n) + w); p.t = t; } } });
  }

  /* ---------- Commonwealth withdrawals (34.85) ---------- */
  const ROLE = { fighter: (r) => r.can.F, bomber: (r) => r.bomb || r.torp, reconnaissance: (r) => r.can.R }, QUAL = { beau: "at least 12 Beaufighters", nine: "at least 12 planes that can carry 9 Bomb Points", one: "at least 12 planes, in one squadron able to carry 9 Bomb Points" };
  /** Withdrawals not yet made, this month's and those overdue since this game began to keep an air force. */
  function toLeave(g) {
    if (g.side !== "cw") return []; const a = air(g), first = a.begun ? +a.begun.split("/")[0] : 999;
    return A.comes.filter((m) => m.side === "cw" && m.leave && m.gt[0] <= g.gt && (m.gt[1] >= first)).flatMap((m) => m.leave.map((w, i) => ({ ...w, i, month: m.month, key: `${m.gt[0]}.${i}` })).filter((w) => !a.left[w.key]));
  }
  const fitTo = (s, w, strict) => sum(s.lots.filter((l) => planeOf(l.t).rows.some((r) => ROLE[w.role](r) && (!strict || (w.q === "beau" ? /^Beaufighter/.test(planeOf(l.t).name) : (r.bomb || 0) >= 9)))), (l) => l.n);
  function withdraw(game, key, ids) {
    const [issues, add] = E.issueList(), w = toLeave(game).find((x) => x.key === key), ss = [...new Set(ids || [])].map((id) => air(game).sq[id]).filter(Boolean); if (!w) add("stop", "This is not due, or already done."); else {
      if (ss.length !== w.n) add("stop", `Choose ${some(w.n, `${w.role} squadron`)}.`, "34.85"); let sure = 0;
      for (const s of ss) { const n = fitTo(s, w, false), q = w.q ? fitTo(s, w, true) : 0; if (n < 12) add("illegal", `${s.name} has ${fmt(n)} planes that count as ${w.role}. It needs 12.`, "34.85"); if (q >= (w.q === "one" ? 1 : 12)) sure++; else if (w.q === "nine") add("illegal", `${s.name} needs ${QUAL.nine}.`, "34.85"); if (s.lots.some((l) => l.out)) add("stop", `${s.name} has planes out on a mission.`); const o = A.off[s.base]; if (rulesOf(game).airLeave === "book" && !(o ? o.kind === "malta" || o.kind === "off" : /^E/.test(s.base))) add("illegal", `${s.name} is at ${placeName(s.base)}. Squadrons leave from Malta, map E or the fields beyond it.`, "34.85"); }
      if ((w.q === "beau" || w.q === "one") && ss.length === w.n && !sure) add("illegal", `One of them needs ${w.q === "beau" ? QUAL.beau : "planes that can carry 9 Bomb Points"}.`, "34.85"); }
    return E.action(game, `Withdrawn: ${ss.map((s) => s.name).join(", ") || "?"}`, issues, (n, lines) => { const a = airRef(n); a.left = { ...a.left, [key]: 1 }; for (const s of ss) { const q = a.sq[s.id]; lines.push(`${s.name}: ${q.lots.map((l) => `${fmt(l.n)} ${lotName(l)}`).join(", ")} leave the game${a.pilots.some((p) => p.sq === s.id) ? ", with their pilots" : ""}`); a.pilots = a.pilots.filter((p) => p.sq !== s.id); q.lots = []; if (!q.sgsu) delete a.sq[s.id]; } const l = sgsuLimit(n, "cw"); if (l.now > l.most) lines.push(`${some(l.now, "SGSU")} are in play, and the limit is now ${fmt(l.most)}. Remove ${fmt(l.now - l.most)} (34.85)`); });
  }

  /* ---------- the start of a scenario, and corrections to bases ---------- */
  /** Air facilities the scenario places in named hexes, not yet recorded. */
  function openFields(game, group) {
    const list = (A.fields[group] || []).filter((x) => !x.side || x.side === game.side), sites = list.filter((x) => x.side && !x.off).flatMap((x) => x.hexes.map((hex) => ({ hex, box: x.box, type: x.type, name: x.name }))).filter((x) => !(E.worksAt(game, x.hex)[x.box]) && !(x.box === "air" && CAIRO.has(x.hex)));
    return { list, sites, choose: list.filter((x) => x.choice), doubt: list.filter((x) => !x.side), told: list.filter((x) => x.side && !x.choice && x.note && !/^Printed/.test(x.note)), low: list.filter((x) => x.off && x.type === "strip" && A.off[x.name] && air(game).off[x.name] == null) };
  }
  function setFields(game, group) {
    const [issues, add] = E.issueList(), { sites, low } = openFields(game, group); if (!sites.length && !low.length) add("stop", "These facilities are already recorded.");
    return E.action(game, "Air facilities at the start", issues, (n, lines) => { n.works = n.works || { hexes: {}, jobs: [] }; for (const x of sites) { const w = (n.works.hexes[x.hex] = n.works.hexes[x.hex] || {}); w[x.box] = { type: x.type, level: E.AIR_SIZE[x.type] }; } const a = airRef(n); a.off = { ...a.off }; for (const x of low) a.off[x.name] = 1; for (const t of ["airfield", "strip", "basin", "alighting area"]) { const l = sites.filter((x) => x.type === t); if (l.length) lines.push(`${{ airfield: "Airfields", strip: "Landing strips", basin: "Flying boat basins", "alighting area": "Alighting areas" }[t]}: ${l.map((x) => (x.name ? `${x.name} ${x.hex}` : x.hex)).join(", ")}`); } if (low.length) lines.push(`At capacity 1: ${low.map((x) => x.name).join(", ")}`); });
  }
  function setOff(game, key, level) {
    const [issues, add] = E.issueList(), o = A.off[key], f = o && (fieldAt(game, key, o.type !== "airfield")); if (!f || o.max == null) add("stop", "Its capacity cannot change."); else if (!(Number.isInteger(level) && level >= 0 && level <= o.max)) add("stop", `Enter 0 to ${o.max}.`);
    return E.action(game, `${key}: capacity ${f ? fmt(f.level) : ""} to ${fmt(level)}`, issues, (n) => { const a = airRef(n); a.off = { ...a.off }; if (level === o.max) delete a.off[key]; else a.off[key] = level; });
  }
  /** Planes and SGSUs the scenario gives our side, less those already placed. */
  function openForce(game, group) {
    const now = {}; for (const s of squads(game)) for (const l of s.lots) { const k = `${l.t}|${l.as || ""}|${(A.off[s.base] || {}).kind === "malta" ? "Malta" : ""}`; now[k] = (now[k] || 0) + l.n; }
    const rows = (A.start[group] || []).filter((x) => x.side === game.side).map((x) => { const k = `${x.t}|${x.as || ""}|${x.where === "Malta" ? "Malta" : ""}`, got = Math.min(x.n, now[k] || 0); now[k] = (now[k] || 0) - got; return { ...x, placed: got }; });
    return { rows, crews: (A.crews[group] || []).filter((x) => x.side === game.side) };
  }

  /* ---------- the SGSU as a building crew (35.16, 24.72) ---------- */
  /** An SGSU in the shape the Construction page expects of a unit. */
  function airCrew(g, id) { const s = air(g).sq[id]; if (!s || !s.sgsu || !validHex(s.base)) return undefined; const cp = s.cp && s.cp.at === stageKey(g) ? s.cp.n : 0; return { id, name: `SGSU ${s.name}`, side: g.side, nat: NAT[s.nat], cls: "sgsu", hex: s.base, parent: null, groups: [], trucks: {}, cargo: {}, flags: s.flags, stage: { own: cp, enemy: 0, went: cp > 0 }, coh: 0, sp: 0 }; }
  const airCrews = (g) => squads(g).map((s) => airCrew(g, s.id)).filter(Boolean);

  /* ---------- end of the stage, and what needs attention ---------- */
  function airEnd(n, lines) {
    if (n.ops === 3 && (n.air || {}).malta) E.settleRaid(n, {}, lines); const a = airRef(n); if (n.ops === 3) delete a.seen; for (const fl of [...a.out]) { if (fl.kind === "s" && n.ops !== 3) continue; const list = crewsOf(n, fl.id); for (const x of list) landed(x.l); for (const p of a.pilots) if (p.out === fl.id) { delete p.out; delete p.back; } a.out = a.out.filter((x) => x !== fl); lines.push(`${MISSIONS[fl.what].name}${fl.to === "Malta" ? "" : ` at ${placeName(fl.to)}`}: ${some(sum(list, (x) => x.l.n), "plane")} back at base${fl.flak || (fl.fought || []).length ? "" : ", no losses recorded"}`); }
    for (const x of a.land || []) { let st; if (validHex(x.to)) st = E.stockOf(n, x.to); else { n.sea = E.sea(n); st = { ...n.sea.box[x.to] }; n.sea.box = { ...n.sea.box, [x.to]: st }; } st[x.s] = (Number(st[x.s]) || 0) + x.n; lines.push(`${fmt(x.n)} ${E.supplyNames[x.s]} flown in ${x.n === 1 ? "is" : "are"} now ready for use at ${placeName(x.to)} (42.35)`); }
    delete a.bombed; delete a.hold; delete a.land;
    for (const s of Object.values(a.sq)) { s.flags.working = false; for (const l of s.lots) { if (l.wait <= ord(n) + 1) delete l.wait; delete l.used; delete l.home; delete l.by; for (const k of ["tried", "fresh", "filled"]) if (n.ops === 3 || !/s$/.test(l[k] || "")) delete l[k]; if (n.ops === 3) delete l.usedGt; }
      const late = rulesOf(n).airLimp === "keep" ? [] : s.lots.filter((l) => l.hurt && (l.hurt === "t" || n.ops === 3)); if (late.length) { lines.push(`${s.name}: ${some(countOf(late), "damaged plane")} not repaired in time, and lost (45.6)`); s.lots = s.lots.filter((l) => !late.includes(l)); } tidy(s); drop(a, s); }
  }
  /** German long-range bombers that must be based around the Mediterranean (43.1). */
  function seaBombers(g) {
    if (g.side !== "ax") return null; const T = ["de|He. 111", "de|Ju. 88D", "de|Fw. 200 C"], l = squads(g).flatMap((s) => s.lots.filter((x) => T.includes(x.t))), all = countOf(l); if (!all) return null; const at = (k) => countOf(l.filter((x) => k.includes(x.at)));
    return { all, sea: at(["Italy", "Sicily", "Crete"]), crete: at(["Crete"]), west: at(["Italy", "Sicily"]), ok: g.gt < 35 ? at(["Italy", "Sicily"]) >= 0.75 * all : at(["Crete"]) >= 0.5 * all && at(["Italy", "Sicily", "Crete"]) >= 0.75 * all };
  }
  function airDue(g) {
    const a = air(g), out = [], all = squads(g); if (!g.air) return out;
    if (a.out.length) out.push(["cost", `${some(a.out.length, "mission")} still in the air. Record who came home before the ${a.out.every((x) => x.kind === "s") ? "Game-Turn" : "stage"} ends.`, "37.23", "air-home"]);
    const raids = a.out.filter((x) => !x.hit && x.kind === "t" && (E.isRaid(x) || ["recon", "lift", "drop"].includes(x.what))), wait = E.haulers(g).filter((x) => x.what === "stay" && x.bases.some((b) => !x.done.includes(b))); if (raids.length) out.push(["note", `${some(raids.length, "mission")} without a result yet.`, "41.0", "air-hit"]); if (wait.length) out.push(["note", `Transports landed at ${[...new Set(wait.map((x) => placeName(x.to)))].join(", ")}. Record what they carried, if anything.`, "42.32", "air-hit"]);
    out.push(...E.strategicDue(g)); if ((a.shot || []).length) out.push(["cost", `${some(a.shot.length, "plane")} lost. Roll to see which come back or can be repaired.`, "45.6", "air-war"]); const limp = countOf(all.flatMap((s) => s.lots.filter((l) => l.hurt))); if (limp) out.push(["cost", `${some(limp, "plane")} limped home and ${limp === 1 ? "needs" : "need"} repair${rulesOf(g).airLimp === "keep" ? "" : " in this maintenance, or will be lost"}.`, "45.64", "air-war"]);
    const due = all.filter((s) => !paidUp(g, s)); if (due.length) out.push(["cost", `${some(due.length, "SGSU")} without ${due.length === 1 ? "its" : "their"} own supplies for this stage.`, "35.14", "air-ready"]);
    if (dusty(g).length) out.push(["cost", `Sandstorm over ${dusty(g).map((x) => placeName(x.hex)).join(", ")}: a fifth of the refitted planes there must be refitted again.`, "38.37", "air-ready"]);
    const m = arrivals(g), old = a.begun && a.begun.split("/")[0] === String(g.gt); if (m && m.left && all.length && !old) out.push(["note", `${some(m.left, "plane")} may arrive by this Game-Turn.`, "34.84", "air-come"]);
    if (all.length) { const p = pilotsDue(g); if (p.length && !old) out.push(["note", `Roll for new ${p.map((x) => NAT[x]).join(" and ")} pilots.`, "34.83", "air-come"]); if (marseille(g)) out.push(["note", "Marseille arrives this Game-Turn.", "34.89b", "air-come"]); }
    for (const w of toLeave(g)) out.push(["cost", `Withdraw ${some(w.n, `${w.role} squadron`)}, due ${w.month}.`, "34.85", "air-come"]);
    const lost = all.filter((s) => s.dead); if (lost.length) out.push(["note", `Planes without a squadron: ${lost.map((s) => s.name).join(", ")}.`, "35.22", "air-sq"]);
    const far = all.filter((s) => !s.dead && s.lots.some((l) => l.at !== s.base && !l.out)); if (far.length) out.push(["note", `Planes away from their SGSU: ${far.slice(0, 4).map((s) => s.name).join(", ")}${far.length > 4 ? ` and ${far.length - 4} more` : ""}.`, "35.11", "air-sq"]);
    const b = seaBombers(g); if (b && !b.ok) out.push(["illegal", g.gt < 35 ? `Of ${some(b.all, "German long-range bomber")}, ${fmt(b.west)} are in Italy or Sicily. It must be three quarters.` : `Of ${some(b.all, "German long-range bomber")}, ${fmt(b.crete)} are on Crete and ${fmt(b.sea)} in all around the Mediterranean. It must be half and three quarters.`, "43.1", "air-sq"]);
    for (const nat of g.side === "cw" ? ["cw"] : ["it", "de"]) { const l = sgsuLimit(g, nat); if (l.now > l.most && !old) out.push(["note", `${some(l.now, `${NAT[nat]} SGSU`)} are in play. The planes at on-map bases allow ${fmt(l.most)}.`, "34.82", "air-sq"]); }
    const over = all.filter((s) => { const z = sizeOf(g, s); return z && countOf(s.lots) > z.all; }); if (over.length) out.push(["illegal", `Over capacity: ${over.map((s) => s.name).join(", ")}.`, "35.23", "air-sq"]); return out;
  }

  Object.assign(E, { airKit: { spendGuns, split, tidy, drop, airRef, lotKey }, AIR_NAT: NAT, AIR_ROLES: ROLES, MISSIONS, missionsFor, air, squads, everyone, planeOf, skyDist, airDist, airField: fieldAt, airBases: bases, airPlace: placeName, squadSize: sizeOf, planeFits: fits, sgsuLimit, sgsuFree, bareOk, fieldCrew, raiseSquad, addPlanes, fixLot, assignPlanes, moveSquad, loseSquad, setDuty, dutyOf, giveSgsu, aims, airUpkeep: upkeep, paidUp, readyPlanes, fullJob, baseWork, readyBase, fuelNeed, servedBy, phaseOf, needAll, dusty, sandstorm, airReach: reach, flyMission, flownNow, crewsOf, comeHome, airUpgrade, escape, pilotName, pilotsDue, pilotRoll, addPilots, postPilots, marseille, arrivals, toLeave, withdraw, openFields, setFields, setOff, openForce, airCrew, airCrews, airEnd, airDue, seaBombers, maneuverOf: manOf, ordOf: ord, ordText, planesAt, squadBoat: isBoat, LEAVE_WORDS: QUAL });
})(typeof window !== "undefined" ? window : globalThis);
