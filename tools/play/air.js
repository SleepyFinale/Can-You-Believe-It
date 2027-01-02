/* The air game for both players: squadrons, arrivals, maintenance, missions, and every fight, flak burst and bomb worked out in both books. */
(function (P) {
  "use strict";
  const E = window.CNA, { REF, TRUCKS, SUPPLIES, sum, validHex } = E, A = REF.air, S = REF.sea, act = P.act, { d6, d66, pick } = P, M = { name: "air", both: ["air"] }, G = (s) => P[s], foe = P.other;
  const plane = E.planeOf, kindOf = (k) => (A.off[k] || {}).kind, count = (l) => sum(l, (x) => x.n), ref = () => (P.ref.air = P.ref.air || { turn: { cw: 0, ax: 0 }, fix: [], did: {} }), nats = (s) => (s === "cw" ? ["cw"] : ["it", "de"]);
  /** Commonwealth squadrons of heavy bombers are kept together, as some have to go home (34.85). */
  const nine = (t) => t.startsWith("cw") && plane(t).rows.some((r) => (r.bomb || 0) >= 9);
  const storm = (g, h) => ["sandstorm", "rainstorm"].includes(E.weatherAt(g, validHex(h) ? h : kindOf(h) === "off" ? "E0101" : "?")), city = (g, h) => validHex(h) && E.placeAt(g, h).kind === "city", hash = (t) => [...String(t)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7);
  const CAIRO = REF.places.find((p) => p.name === "Cairo").hexes, ALEX = REF.places.find((p) => p.name === "Alexandria").hexes, HOME = { cw: [...ALEX, ...CAIRO], ax: ["Tripolitania", "Tripoli", "Gabes", "Tunis"] }, OFF = ["Ismailia", "Fayid", "Abu Seier", "Deversoir", "Kabrit"];
  const FRONT = { cw: ["C4507", "D3714", "E3512"], ax: ["D3714", "C4507", "A4829"] }, SEA = ["Sicily", "Crete", "Italy"], LONG = ["de|He. 111", "de|Ju. 88D", "de|Fw. 200 C"], CAPS = ["capO", "capD", "scramble"], check = (what, ok, text, more) => { P.count("air cross-checks"); if (!ok) P.note("check", what, text, more); return ok; };
  const roleOf = (t) => { const p = plane(t); return p.pilot ? "fighter" : ["cw|Bombay Mk. I", "cw|Valentia", "cw|A-28 Hudson", "de|Ju. 52/3m"].includes(t) ? "transport" : "bomber"; }, spies = (t) => /Lysander|Potez|Maryland|Tiger|Ro 37|Ca 309|Ca 311|Hs. 126|Anson/.test(t);
  /** One die. For a player at a real board the pilot collects these and asks for them (see rolled() in pilot.js). */
  const six = (label) => (P.solo ? P.ask(label) : d6());
  const free = (g, k) => !!A.off[k] || E.endless(g, k), away = (l) => l.out || l.hurt || l.wait;

  /* ---------- set-up (59.3, 60.3) ---------- */
  function newSquad(s, o) {
    const g = G(s), n = E.sgsuFree(g, o.nat)[0], sgsu = o.sgsu && !!n; if (o.sgsu && !n && !A.off[o.base]) return null; const a = act(s, "raise a squadron", (x) => E.raiseSquad(x, { ...o, name: sgsu ? n.id : `${o.nat} ${o.role} ${g.seq + 1}`, sgsu }));
    return a && E.squads(G(s)).pop() && Object.values(E.air(G(s)).sq).sort((x, y) => +y.id.slice(1) - +x.id.slice(1))[0].id;
  }
  const sizeFor = (g, nat, base) => E.squadSize(g, { nat, base }).all;
  M.setup = (s) => {
    const g = G(s), rows = E.openForce(g, E.setupOf(g).id).rows.map((x) => ({ ...x, n: x.n - x.placed, full: x.fit, fit: Math.min(x.fit, x.n - x.placed) })), men = new Set(E.air(g).pilots.map((p) => p.nat)), crews = E.openForce(g, E.setupOf(g).id).crews.filter((c) => !men.has(c.nat)), list = [];      // the player may have placed some
    /* A line may name its base (61.3, 63.3). */
    for (const r of rows) { const w = r.where || "", hex = /\(([A-E]\d{4})\)/.exec(w), off = /^(.*) \(off-map\)$/.exec(w); r.spots = hex ? [hex[1]] : off ? [off[1]] : /^Amiriya/.test(w) ? E.fieldList(g).filter((k) => P.dist(k, "E3212") <= 2).sort((a, b) => (E.airField(g, b, false) || { level: 0 }).level - (E.airField(g, a, false) || { level: 0 }).level) : w === "Crete" ? ["Crete"] : null; if (r.spots) r.to = w; }
    /* Planes the player has placed count for the line that names their base, and only then for others of the same type. */
    const based = (r, at) => sum(E.squads(g).filter((q) => at.includes(q.base)).flatMap((q) => q.lots), (l) => (l.t === r.t && (l.as || "") === (r.as || "") ? l.n : 0)), same = (a, b) => a.t === b.t && (a.as || "") === (b.as || "") && (a.where === "Malta") === (b.where === "Malta");
    for (const r of rows) if (r.placed && !r.sorted) {
      const l = rows.filter((x) => same(x, r)), got = new Map(); let rest = sum(l, (x) => x.placed), put = (x, n) => { got.set(x, (got.get(x) || 0) + n); rest -= n; }; for (const x of l) { const at = x.spots || [], twin = sum(l.filter((y) => got.has(y) && y.to === x.to), (y) => got.get(y)); put(x, at.length ? Math.max(0, Math.min(rest, x.n + x.placed, based(x, at) - twin)) : 0); }
      for (const x of l) put(x, Math.min(rest, x.n + x.placed - got.get(x))); for (const x of l) { const all = x.n + x.placed; x.placed = got.get(x); x.n = all - x.placed; x.fit = Math.min(x.full, x.n); x.sorted = true; }
    }
    /* German long-range bombers belong around the Mediterranean (43.1): three quarters in the north, and from June 1941 half on Crete. */
    { const all = rows.filter((r) => LONG.includes(r.t) && !r.spots), late = g.gt >= 35, want = late ? [["Crete", 0.65], ["Sicily", 0.25]] : [["Sicily", 0.8]]; for (const r of all) { const whole = r.n + r.placed; for (const [to, part] of want) { const n = Math.min(r.n, Math.ceil(part * whole - 1e-9) - based(r, to === "Crete" ? ["Crete"] : ["Sicily", "Italy"])); if (n < 1 || (to === "Crete" && /Fw/.test(r.t))) continue; const fit = Math.min(r.fit, n); r.n -= n; r.fit -= fit; rows.push({ ...r, n, fit, to }); } } for (let i = rows.length; i--;) if (!rows[i].n) rows.splice(i, 1); }
    /* Commonwealth squadrons of twelve fight better here, but only while there are SGSU counters for so many (35.1). A base that the scenario names takes whole ones, as a strip holds only one. */
    const small = s === "cw" && !P.solo && sum(rows.filter((r) => r.where !== "Malta" && !plane(r.t).boat), (r) => Math.ceil(r.n / 12)) <= E.sgsuFree(g, "cw").length;
    for (const r of rows.sort((a, b) => b.n - a.n)) {
      const nat = plane(r.t).nat, role = roleOf(r.t), boat = !!plane(r.t).boat, malta = r.where === "Malta", most = small && !boat && !r.spots ? 12 : sizeFor(g, nat, (r.spots || [r.to])[0] || (nat === "cw" ? "E3613" : "C4807"));
      for (let n = r.n, fit = r.fit; n > 0;) { const part = Math.min(n, most), ok = Math.min(fit, part), q = list.find((x) => x.role === role && x.boat === boat && x.malta === malta && x.nat === nat && x.to === r.to && !boat && part < most && x.n + part <= most) || list[list.push({ role, boat, malta, nat, to: r.to, spots: r.spots, n: 0, rows: [] }) - 1]; q.n += part; q.rows.push({ t: r.t, n: part, fit: ok, as: r.as || "" }); n -= part; fit -= ok; }
    }
    /* A field takes a squadron for each level (59.35). Malta takes 18 planes for each, however many squadrons they are (44.14): that is the second choice there, for the last few. */
    const left = {}, room = (k, q, tight) => {
      const id = `${k}${q.boat}`, malta = kindOf(k) === "malta", lv = (E.airField(G(s), k, q.boat) || { level: 0 }).level, x = (left[id] = left[id] || { sq: lv - E.squads(G(s)).filter((y) => y.base === k && !!y.boat === q.boat).length, planes: malta ? 18 * lv - E.planesAt(G(s), k) : Infinity });
      if (x.planes < q.n || (x.sq < 1 && !(tight && malta))) return false; x.sq--; x.planes -= q.n; return true;
    }, has = (q, re) => q.rows.some((r) => re.test(r.t));
    /* More bases than the usual ones: large fields behind the front first, then those off the map. */
    const more = s === "cw" ? [...E.fieldList(g).filter((k) => k[0] !== "C" && (E.airField(g, k, false) || {}).level >= 3).sort((a, b) => P.dist(a, "D3714") - P.dist(b, "D3714")), ...OFF, "Abu Seier", "Fayid"] : ["Tripolitania", "Sicily", "Italy"], wide = (q) => (q.spots && q.spots.some((k) => A.off[k] || E.airField(g, k, false)) ? [] : q.malta && !q.boat ? ["Luqa", "Hal Far", "Safi"] : q.malta || (q.boat && s === "cw") ? [] : more.filter((k) => E.airField(g, k, q.boat) || SEA.includes(k)));
    /* With no room for another squadron, planes join one that has places left. */
    const join = (q, at) => { for (const r of q.rows) for (const x of E.squads(G(s)).filter((y) => at.includes(y.base) && y.nat === q.nat && y.role === q.role && !!y.boat === q.boat && !y.dead)) {
      const n = Math.min(r.n, sizeFor(g, q.nat, x.base) - count(E.air(G(s)).sq[x.id].lots)); if (n < 1) continue; const fit = Math.min(r.fit, n), w = wish(x, r.t), make = (y) => E.addPlanes(y, { sq: x.id, t: r.t, n, fit, mode: "start", row: w.row, load: q.role === "bomber" ? w.load : "", as: r.as }), a = make(G(s)); if (!a.blocked && a.legal && act(s, "planes at the start", make)) { r.n -= n; r.fit -= fit; }
    } q.rows = q.rows.filter((r) => r.n); return !q.rows.length; };
    for (const q of list) {
      const want = q.spots ? q.spots : q.to ? [q.to, "Sicily", "Tripolitania"] : q.malta && q.boat ? ["Kalafrana"] : q.malta ? [has(q, /Swordfish/) ? "Hal Far" : "Luqa", "Takali"] : q.boat ? (s === "cw" ? ["Port Said"] : ["B5331"]) : s === "cw" ? (has(q, /Hurricane|Lysander|Blenheim Mk. IV/) ? ["D3714", "E3613"] : ["E3613", "E3714"]) : has(q, /C.R. 42|Ba 65|Ro 37/) ? ["C4507", "A4829", "Tripolitania"] : ["Tripolitania"];
      const all = [...want, ...wide(q)], base = all.find((k) => room(k, q)) || all.find((k) => room(k, q, true)); if (P.solo && base && q.spots && !q.spots.includes(base)) P.left(`${q.to} has no airfield in the book, so ${q.rows.map((r) => `${r.n} ${plane(r.t).name}`).join(", ")} start at ${E.airPlace(base)}. Move them if you add the field.`); if (!base && join(q, all)) continue; if (!base) { P.note("due", "set-up air", `No base for ${q.rows.map((r) => r.t).join(", ")}`); continue; }
      const id = newSquad(s, { nat: q.nat, role: q.role, base, boat: q.boat, sgsu: !["malta", "sea"].includes(kindOf(base)), start: true }); if (!id) continue;
      for (const r of q.rows) act(s, "planes at the start", (x) => { const w = wish(E.air(x).sq[id], r.t); return E.addPlanes(x, { sq: id, t: r.t, n: r.n, fit: r.fit, mode: "start", row: w.row, load: q.role === "bomber" ? w.load : "", as: r.as }); });
    }
    for (const r of E.openForce(G(s), E.setupOf(G(s)).id).rows) check("set-up air", r.placed === r.n, `${r.t}: ${r.placed} of ${r.n} placed`);
    for (const c of crews) for (const [r, n] of Object.entries(c.pilots)) if (n) act(s, "pilots at the start", (x) => E.addPilots(x, { n, r: +r, nat: c.nat })); post(s);
  };
  /** Which line of the chart a plane is readied on, and what it carries. */
  function wish(q, t) {
    const p = plane(t), rows = p.rows, k = hash(q.id), at = (f) => { const i = rows.findIndex(f); return i < 0 ? 0 : i; };
    if (q.role === "transport") return { row: at((r) => r.lift && !r.only), load: "" };
    if (p.pilot && q.role === "fighter") { const tank = rows.findIndex((r) => r.tanks), bomb = rows.findIndex((r) => r.bomb); return k % 4 === 1 && tank >= 0 ? { row: tank, load: "" } : k % 4 === 2 && bomb >= 0 ? { row: bomb, load: "bomb" } : { row: E.cleanRow(t, at((r) => !r.only)), load: "" }; }
    if (spies(t) || (p.boat && k % 2)) return { row: at((r) => r.can.R), load: "" }; const torp = rows.findIndex((r) => r.torp); if (torp >= 0 && (k % 3 === 0 || !rows.some((r) => r.bomb))) return { row: torp, load: "torp" };
    let row = 0; rows.forEach((r, i) => { if (!r.only && r.range >= 60 && (r.bomb || 0) > (rows[row].only ? 0 : rows[row].bomb || 0)) row = i; }); return { row, load: !rows[row].bomb ? "" : ref().mine === q.id && rows[row].bomb >= 6 ? "mine" : "bomb" };
  }

  /* ---------- organization: upkeep, arrivals, pilots, withdrawals ---------- */
  M.organize = (s) => {
    let g = G(s); if (!g.air) return; dust(s); const up = E.airUpkeep(g); if (!up.blocked) act(s, "SGSU supplies", (x) => E.airUpkeep(x)); fields(s); danger(s); react(s); if (E.arrivals(G(s))) arrive(s); men(s); leave(s); tidy(s); corrections(s);
    const south = E.seaBombers(G(s)), crowd = G(s).gt >= 35 && south && south.crete < south.all / 2; if (g.ops === 1 && crowd) { const q = E.squads(G(s)).filter((x) => x.base === "Sicily" && x.lots.some((l) => LONG.includes(l.t)) && !((x.flew || {}).gt === g.gt && x.flew.s)).sort((a, b) => count(b.lots) - count(a.lots))[0]; if (q && E.dutyOf(G(s), q) !== "t") act(s, "duty for the Game-Turn", (x) => E.setDuty(x, q.id, "t")); }
    if (g.ops === 1) for (const q of E.squads(G(s))) if ((kindOf(q.base) === "malta" || (q.base === "Sicily" && !crowd)) && count(q.lots) && !E.dutyOf(G(s), q)) act(s, "duty for the Game-Turn", (x) => E.setDuty(x, q.id, "s"));
  };
  /** The parts of upkeep without dice or the enemy's book, for pilot-air.js. */
  const dust = (s) => { const l = E.dusty(G(s)); if (!l.length) return; for (const x of l) check("sandstorm", x.hit === Math.ceil(x.n / 5 - 1e-9), `${x.hit} of ${x.n}`); act(s, "sandstorm over the fields", (g) => E.sandstorm(g)); };
  /** A field with the enemy in it and none of ours is his (36.15). */
  function fields(s) {
    /* without the module for engineers the fields mend by themselves, a level a week */
    if (G(s).ops === 1 && !P.modules.some((m) => m.name === "staff")) for (const h of new Set(E.squads(G(s)).map((q) => q.base))) { const w = validHex(h) && E.worksAt(G(s), h).air; if (w && w.level < E.AIR_SIZE[w.type]) act(s, "a field is mended by hand", (g) => E.setWork(g, h, "air", { ...w, level: w.level + 1 })); }
    const o = foe(s), held = P.fighters(o), ours = P.fighters(s); for (const [h, w] of Object.entries(E.works(G(s)).hexes)) for (const k of ["air", "boat"]) if (w[k] && held.has(h) && !ours.has(h) && !CAIRO.includes(h)) {
      const was = { ...w[k] }; for (const q of E.squads(G(s)).filter((x) => x.base === h && x.sgsu)) { const got = q.lots.filter((l) => l.at === h && !l.out); act(s, "an SGSU is lost", (g) => E.loseSquad(g, q.id)); for (const l of got) ref().fix.push({ s: o, t: l.t, n: l.n, gt: G(s).gt + 1 }); }
      if (E.landedAt(G(s), h).length) act(s, "supplies flown in are lost", (g) => E.dropLanded(g, h)); act(s, "the enemy takes a field", (g) => E.setWork(g, h, k, null)); if (!P.solo && !E.worksAt(G(o), h)[k]) act(o, "we take a field", (g) => E.setWork(g, h, k, was));
    }
    for (const x of ref().fix.filter((y) => y.s === s && y.gt <= G(s).gt)) { ref().fix.splice(ref().fix.indexOf(x), 1); const q = E.squads(G(s)).find((y) => y.nat !== "de" && y.role === roleOf(x.t) && !y.dead && y.lots.length && E.squadBoat(y) === !!plane(x.t).boat && E.squadSize(G(s), y).all - count(y.lots) >= 1); if (q) act(s, "captured planes", (g) => E.addPlanes(g, { sq: q.id, t: x.t, n: Math.min(x.n, E.squadSize(g, q).all - count(q.lots)), fit: 0, mode: "hand", row: 0 })); }
  }
  /** The enemy stands next to a base: the planes try to get away (37.3), and the SGSU goes with the next convoy phase. */
  function danger(s) {
    const z = P.zoc(s).zoc, foes = P.fighters(foe(s)), beside = (h) => P.near(h).concat(h).flatMap((x) => (foes.get(x) || []).map((u) => u.ref || u.name)), had = (P.ref.fled = P.ref.fled || {}); for (const k of Object.keys(had)) if (k.startsWith(`${s} `)) { const now = beside(k.slice(3)); had[k] = had[k].filter((x) => now.includes(x)); if (!had[k].length) delete had[k]; }
    for (const h of new Set(E.squads(G(s)).flatMap((q) => q.lots.filter((l) => validHex(l.at) && l.fuel && !away(l)).map((l) => l.at)))) if (z.has(h) && !city(G(s), h) && !storm(G(s), h) && beside(h).some((x) => !(had[`${s} ${h}`] || []).includes(x))) {      // one try for each unit that comes up; who fails has to stay (37.33)
      had[`${s} ${h}`] = beside(h);
      const to = refuge(s, h, new Set(E.squads(G(s)).filter((q) => q.lots.some((l) => l.at === h)).map((q) => q.id)).size); if (!to) continue; act(s, "emergency flight", (g) => { const list = E.escape(g, { from: h, to, saved: {} }).list, saved = {}; for (const x of list) saved[x.key] = E.airDist(h, to).n > 2 * plane(x.l.t).rows[x.l.row || 0].range || !!plane(x.l.t).boat ? 0 : (P.solo ? Array.from({ length: x.l.n }, () => six(`${x.s.name}, ${plane(x.l.t).name}, flees ${E.airPlace(h)}: one die for each plane, ${x.odds} or less gets away`)) : P.dice(x.l.n)).filter((d) => d <= x.odds).length; return E.escape(g, { from: h, to, saved }); });
    }
  }
  const landing = (g, k, ids, boat) => { const f = E.airField(g, k, !!boat); if (!f || !f.level) return false; return new Set([...E.squads(g).filter((q) => (q.sgsu && q.base === k && E.squadBoat(q) === !!boat) || q.lots.some((l) => l.at === k && !!plane(l.t).boat === !!boat)).map((q) => q.id), ...ids]).size <= f.level; };
  const refuge = (s, h, n) => { const g = G(s), z = P.zoc(s).zoc; return [...FRONT[s], ...HOME[s]].filter((k) => k !== h && !z.has(k) && !storm(g, k) && landing(g, k, Array.from({ length: n }, (_, i) => `?${i}`))).sort((a, b) => E.airDist(h, a).n - E.airDist(h, b).n)[0]; };
  const CAP = 30;
  /** The planes of the week, first to squadrons with room, then in new ones (34.8). */
  function arrive(s) {
    const g0 = G(s), m = E.arrivals(g0); if (!m || m.left < 1) return; const weeks = REF.air.comes.find((x) => x.side === s && x.gt[0] === m.key).gt, w = weeks[1] - weeks[0] + 1, i = g0.gt - weeks[0] + 1; if (m.missed === 0) check("planes due", m.by === Math.floor(m.total / w) * i + Math.min(i, m.total % w), `${m.by} of ${m.total} by week ${i}`);
    for (const r of m.rows.filter((x) => x.n == null || x.came < x.n).sort((a, b) => (/IID/.test(b.t) ? 1 : 0) - (/IID/.test(a.t) ? 1 : 0) || a.came / (a.n || 1) - b.came / (b.n || 1) || (b.n || 6) - (a.n || 6)).slice(0, 7)) {
      let g = G(s); const now = E.arrivals(g), p = plane(r.t), role = roleOf(r.t), boat = !!p.boat; let n = Math.min(now.left, (r.n == null ? 6 : r.n) - r.came); if (n < 1) continue;
      const places = s === "cw" ? (boat ? ["Port Said"] : [...HOME.cw, ...OFF]) : LONG.includes(r.t) ? [g.gt >= 35 && r.t !== "de|Fw. 200 C" && (E.seaBombers(g) || { crete: 0, all: 1 }).crete < 0.6 * (E.seaBombers(g) || { all: 1 }).all ? "Crete" : "Sicily"] : boat ? ["Tripoli", "Sicily"] : ["Tripolitania", "Tripoli"];
      const ok = (q) => places.includes(q.base) && !q.dead && q.role === role && (!q.lots.length || E.squadBoat(q) === boat) && (q.nat === p.nat || (q.nat === "it" && p.nat === "de" && !q.sgsu && !q.lots.some((l) => plane(l.t).nat === "it") && q.lots.length)) && q.lots.every((l) => l.t === r.t || (spies(l.t) === spies(r.t) && nine(l.t) === nine(r.t) && /Beauf/.test(l.t) === /Beauf/.test(r.t))), gap = (q) => E.squadSize(g, q).all - count(q.lots);
      const swap = p.nat === "it" || p.nat === "de" ? (q) => q.lots.every((l) => plane(l.t).nat === p.nat) : () => true; let q = E.squads(g).filter((x) => ok(x) && swap(x) && gap(x) > 0 && landing(g, x.base, [x.id], boat)).sort((a, b) => (b.lots.some((l) => l.t === r.t) ? 1 : 0) - (a.lots.some((l) => l.t === r.t) ? 1 : 0) || gap(b) - gap(a))[0], id = q && q.id;
      if (!id && E.squads(g).filter((x) => x.role === role && x.nat === p.nat).length < (role === "transport" ? 3 : CAP / 2) && E.squads(g).length < CAP + 14) {
        const lim = E.sgsuLimit(g, p.nat), sgsu = s === "cw" && !boat && lim.now < lim.most, base = places.find((k) => !(p.boat && !E.airField(g, k, true)) && (sgsu ? HOME.cw.includes(k) && landing(g, k, ["?"]) : !!A.off[k] && landing(g, k, ["?"], boat))); if (base) { id = newSquad(s, { nat: p.nat, role, base, boat, sgsu }); g = G(s); q = E.air(g).sq[id]; }
      }
      if (!id) continue; n = Math.min(n, gap(E.air(G(s)).sq[id])); if (n > 0) act(s, "planes arrive", (x) => E.addPlanes(x, { sq: id, t: r.t, n, mode: "come", row: wish(q, r.t).row, load: "", ...(r.as ? { as: r.as } : {}) }));
    }
    const k = E.arrivals(G(s)); if (s === "cw" && k.malta.got < k.malta.most && k.left > 0) { const q = E.squads(G(s)).find((x) => kindOf(x.base) === "malta" && x.role === "fighter" && E.squadSize(G(s), x).all > count(x.lots)), r = k.rows.find((x) => x.n > x.came && plane(x.t).pilot), f = q && E.airField(G(s), q.base, false); if (q && r && f && E.planesAt(G(s), q.base) < 18 * f.level) act(s, "planes for Malta", (x) => E.addPlanes(x, { sq: q.id, t: r.t, n: 1, mode: "come", row: 0, load: "" })); }
  }
  /** Rated pilots: the monthly rolls, Marseille, and a squadron for each (40.1, 34.83). */
  function men(s) {
    if (G(s).ops === 1) for (const nat of E.pilotsDue(G(s))) { const n = E.air(G(s)).pilots.length, who = `New ${{ cw: "Commonwealth", it: "Italian", de: "German" }[nat]} pilots: two dice`, dice = six(who) + six(who), a = act(s, "roll for pilots", (g) => E.pilotRoll(g, { nat, dice })); if (a) check("pilots", E.air(G(s)).pilots.length - n === sum(A.pilots[nat][dice], (x) => x), `rolled ${dice}`); }
    if (E.marseille(G(s))) act(s, "Marseille arrives", (g) => E.addPilots(g, { name: "Marseille" })); post(s);
  }
  function post(s) {
    const g = G(s), a = E.air(g), idle = a.pilots.filter((p) => !p.sq && !p.out), by = new Map(); if (!idle.length) return;
    const good = E.squads(g).filter((q) => q.role === "fighter" && !q.dead && count(q.lots.filter((l) => plane(l.t).pilot)) > a.pilots.filter((p) => p.sq === q.id).length);
    for (const p of idle.slice(0, 12)) { const q = good.filter((x) => (x.nat === p.nat || p.nat === "cw") && !(p.nat === "it" && x.lots.some((l) => plane(l.t).nat === "de")) && a.pilots.filter((y) => y.sq === x.id).length + (by.get(x.id) || []).length < Math.min(4, count(x.lots))).sort((x, y) => (validHex(y.base) ? 1 : 0) - (validHex(x.base) ? 1 : 0) || (by.get(x.id) || []).length - (by.get(y.id) || []).length)[0]; if (q) by.set(q.id, [...(by.get(q.id) || []), p.id]); }
    for (const [sq, ids] of by) act(s, "post pilots", (x) => E.postPilots(x, { ids, sq }));
  }
  /** Commonwealth squadrons that go home (34.85): the poorest that will do. */
  function leave(s) {
    for (const w of E.toLeave(G(s))) {
      const g = G(s), can = { fighter: (r) => r.can.F, bomber: (r) => r.bomb || r.torp, reconnaissance: (r) => r.can.R }[w.role], n = (q, strict) => count(q.lots.filter((l) => plane(l.t).rows.some((r) => can(r) && (!strict || (w.q === "beau" ? /^Beaufighter/.test(plane(l.t).name) : (r.bomb || 0) >= 9)))));
      const all = E.squads(g).filter((q) => n(q) >= 12 && !q.lots.some((l) => l.out) && (["malta", "off"].includes(kindOf(q.base)) || /^E/.test(q.base))).sort((a, b) => n(a) - n(b)), sure = all.filter((q) => n(q, true) >= (w.q === "one" ? 1 : 12)); let ids = w.q === "nine" ? sure.slice(0, w.n) : w.q ? [...sure.slice(0, 1), ...all.filter((q) => q !== sure[0])].slice(0, w.n) : all.slice(0, w.n); if (w.q && w.q !== "nine" && !sure.length) ids = [];
      if (ids.length === w.n) act(s, "withdraw squadrons", (x) => E.withdraw(x, w.key, ids.map((q) => q.id))); else P.count("withdrawal not possible yet");
    }
  }
  /** Empty squadrons without a crew leave the books, and planes without a squadron find one (35.22). */
  function tidy(s) {
    for (const q of E.squads(G(s))) if (!q.lots.length && (!q.sgsu || (kindOf(q.base) === "box" && G(s).gt > 6)) && !(q.gone && q.gone.at === E.stageKey(G(s))) && !(E.air(G(s)).shot || []).some((x) => x.sq === q.id) && !E.air(G(s)).pilots.some((p) => p.out && p.sq === q.id)) act(s, "take an empty squadron off the books", (g) => E.loseSquad(g, q.id, true));
    let n = 0; for (const q of E.squads(G(s))) { if (n > 2) break; if (!q.lots.length || q.lots.some(away) || !(q.dead || (count(q.lots) <= 3 && !q.sgsu && kindOf(q.base) !== "malta"))) continue;
      const g = G(s), l = q.lots[0], to = E.squads(g).find((x) => x.id !== q.id && !x.dead && x.base === l.at && x.role === q.role && x.nat === q.nat && x.lots.every((y) => plane(y.t).nat === plane(l.t).nat && !!plane(y.t).boat === !!plane(l.t).boat) && count(x.lots) < E.squadSize(g, x).ready / 2); if (to && count(to.lots) + l.n <= E.squadSize(g, to).all) { n++; act(s, "planes change squadron", (x) => E.assignPlanes(x, { sq: q.id, i: 0, to: to.id, n: l.n })); } }
    /* German long-range bombers around the Mediterranean (43.1) */
    const b = E.seaBombers(G(s)); if (b) check("German long-range bombers", b.all === count(E.squads(G(s)).flatMap((q) => q.lots.filter((l) => LONG.includes(l.t)))), "count differs");
  }

  /** Rarely needed forms: a mistake in the books put right and back again, and a field off the map that changes. */
  function corrections(s) {
    const g = G(s); if (P.solo || g.ops !== 2 || g.gt % 20 !== 10) return; const q = E.squads(g).find((x) => x.lots.some((l) => l.n > 2 && !away(l))); if (!q) return; const i = q.lots.findIndex((l) => l.n > 2 && !away(l)), n = q.lots[i].n;
    if (act(s, "correct a line of planes", (x) => E.fixLot(x, q.id, i, { n: n - 1 }))) { check("correct a line of planes", count(E.air(G(s)).sq[q.id].lots) === count(q.lots) - 1, "the number is not what was entered"); act(s, "correct a line of planes", (x) => E.fixLot(x, q.id, i, { n })); }
    const k = Object.keys(A.off).find((x) => A.off[x].side === s && A.off[x].max > 1 && kindOf(x) === "off" && E.airField(g, x, A.off[x].type !== "airfield").level === A.off[x].max); if (k) { const m = A.off[k].max; if (act(s, "a field off the map is damaged", (x) => E.setOff(x, k, m - 1))) { check("a field off the map is damaged", E.airField(G(s), k, A.off[k].type !== "airfield").level === m - 1, k); act(s, "a field off the map is mended", (x) => E.setOff(x, k, m)); } }
  }

  /* ---------- truck convoy phase: the SGSUs drive, and trucks bring what the forward field needs ---------- */
  const forward = (s) => { const g = G(s), z = P.zoc(s), held = P.fighters(foe(s)); return FRONT[s].find((h) => { const f = E.airField(g, h, false); return f && f.level > 1 && !held.has(h) && !z.zoc.has(h) && ["fuel", "water"].every((k) => E.have(g, h, k) >= 6); }); };
  /** As far as an SGSU gets towards a hex with these CP, at what the way costs its medium trucks in this weather, clear of the enemy. { hex, cp } or null. */
  function trek(s, from, to, left, ok = () => true) {
    const g = G(s), z = P.zoc(s), bad = new Set([...z.zoc, ...z.hold]); bad.delete(from); const u = { ...E.makeConvoy("sgsu", "sgsu", { medium: 1 }, from, s), hex: from }; u.fuel = E.tankCapacity(u, g.rulings); const g2 = { ...g, units: { ...g.units, sgsu: u } }, r = E.map.reach(g2, ["sgsu"]); if (!r) return null;
    const list = [...r.hexes].filter(([h, x]) => x.cp <= left && !bad.has(h) && ok(h)).sort((a, b) => P.dist(a[0], to) - P.dist(b[0], to) || a[1].cp - b[1].cp); if (!list.length || P.dist(list[0][0], to) >= P.dist(from, to) + (bad.size && z.zoc.has(from) ? 99 : 0)) return null;
    for (const [h] of list.slice(0, 12)) { const w = E.map.way(g2, { ids: ["sgsu"], from, to: h, want: "cp", avoid: [...bad] }); if (w && w.cp <= left) return { hex: h, cp: w.cp }; } return null;
  }
  /** An enemy combat unit next to an SGSU that has no combat unit of ours with it: it gets away, or is lost (35.12). */
  function react(s) {
    const z = P.zoc(s), ours = P.fighters(s); for (const q of E.squads(G(s))) {
      if (!q.sgsu || q.dead || !validHex(q.base) || !z.zoc.has(q.base) || ours.has(q.base) || city(G(s), q.base)) continue; const used = q.cp && q.cp.at === E.stageKey(G(s)) ? q.cp.n : 0, home = forward(s) || HOME[s].find((k) => validHex(k)) || (s === "cw" ? "E3613" : "A2802"), x = trek(s, q.base, home, q.cpa - used, (h) => E.airField(G(s), h, false) && room(s, h)) || trek(s, q.base, home, q.cpa - used);
      if (x && act(s, "an SGSU gets away", (g) => E.moveSquad(g, { id: q.id, to: x.hex, cp: Math.max(1, Math.ceil(x.cp)) }), { quiet: true })) continue; act(s, "an SGSU is lost", (g) => E.loseSquad(g, q.id));
    }
  }
  M.trucks = (s) => P.run(driving(s));
  function* driving(s) {
    const g = G(s); if (!g.air) return; const z = P.zoc(s).zoc, to = forward(s); let n = 0;
    for (const q of E.squads(g)) {
      if (!q.sgsu || q.dead || q.flags.working || n >= 2 || E.squadBoat(q)) continue; const danger = validHex(q.base) && z.has(q.base) && !city(g, q.base), lost = validHex(q.base) && !E.airField(g, q.base, false), idle = validHex(q.base) && !E.endless(g, q.base) && q.base !== to && !E.paidUp(g, q); let goal = null;
      if (q.goal && 0) goal = q.goal; if (danger || lost || idle) goal = to && to !== q.base && room(s, to) ? to : HOME[s].find((k) => room(s, k)); else if (to && q.role === "fighter" && q.base !== to && !FRONT[s].includes(q.base) && count(q.lots) >= 6 && room(s, to) && (validHex(q.base) || g.gt % 4 === 0)) goal = to; if (!goal || goal === q.base) continue;
      const enter = "A2802", start = validHex(q.base) ? q.base : enter, end = validHex(goal) ? goal : enter, used = q.cp && q.cp.at === E.stageKey(g) ? q.cp.n : 0, left = q.cpa - used - (validHex(q.base) && validHex(goal) ? 0 : 8); let cp = 0, at = null; if (start === end) at = end; else { const x = trek(s, start, end, left); if (x) { at = x.hex; cp = x.cp; } }
      if (at === end && !validHex(goal)) at = goal; if (!at || at === q.base) continue; n++; act(s, "an SGSU drives", (x) => E.moveSquad(x, { id: q.id, to: at, cp: Math.max(1, Math.ceil(cp + (validHex(q.base) && validHex(goal) ? 0 : 8))) }));
    }
    yield* haul(s, to);
  }
  const room = (s, k) => { const g = G(s), f = E.airField(g, k, false); if (!f || !f.level) return false; return E.squads(g).filter((q) => q.sgsu && q.base === k && !E.squadBoat(q)).length < f.sgsus && landing(g, k, ["?"]); };
  const WANT = { ammo: 80, fuel: 400, stores: 60, water: 60 };
  function* haul(s, to) {
    const g = G(s), at = FRONT[s].find((h) => E.airField(g, h, false) && E.squads(g).some((q) => q.base === h && q.sgsu)); if (!at || P.zoc(s).zoc.has(at)) return; const lack = Object.fromEntries(SUPPLIES.map((k) => [k, Math.max(0, WANT[k] - E.have(g, at, k))])); if (!SUPPLIES.some((k) => lack[k] >= WANT[k] / 2)) return;
    for (const c of P.haulers(s)) {
      const id = c.id, u = () => G(s).units[id], here = () => P.hexOf(G(s), u()), used = () => u().stage.own + u().stage.enemy; if (used() || SUPPLIES.some((k) => u().cargo[k] > 0)) continue;
      const src = Object.keys(G(s).stocks).concat(s === "cw" ? ["E3613"] : []).filter((h) => h !== at && (E.placeAt(G(s), h).dump === "real" || E.endless(G(s), h)) && P.dist(h, at) <= 24 && P.dist(h, here()) <= 24 && SUPPLIES.some((k) => lack[k] >= 20 && E.have(G(s), h, k) >= 3 * Math.min(lack[k], 60))).sort((a, b) => P.dist(a, at) + P.dist(a, here()) - P.dist(b, at) - P.dist(b, here()))[0]; if (!src) return;
      if (here() !== src) { yield* P.marching(s, "air supplies: convoy drives", [id], src, { convoy: true, cp: 14, quiet: true }); if (!u() || here() !== src) continue; }
      const spare = { ...u().trucks }, amounts = E.noStock(); for (const k of ["water", "stores", "ammo", "fuel"]) { let need = Math.floor(Math.min(lack[k], E.have(G(s), src, k) / 3)); for (const t of TRUCKS) while (spare[t] >= 1 && need > 0) { const x = Math.min(need, REF.trucks[t].cap[k]); amounts[k] += x; need -= x; spare[t]--; } amounts[k] = Math.floor(amounts[k]); } if (!SUPPLIES.some((k) => amounts[k] > 0)) return;
      if (!act(s, "air supplies: convoy loads", (x) => E.transfer(x, { id, hex: src, dir: "load", amounts }))) return; yield* P.marching(s, "air supplies: convoy drives", [id], at, { convoy: true, quiet: true, cp: Math.max(0, (E.workCpa(G(s), id) || 0) - used() - 2) }); if (!u() || here() !== at) { (P.ref.route = P.ref.route || {})[`${s}${id}`] = at; return; }
      const cap = E.capacity(G(s), at), down = Object.fromEntries(SUPPLIES.map((k) => [k, Math.max(0, Math.min(u().cargo[k] || 0, cap ? cap[k] - (Number((G(s).stocks[at] || {})[k]) || 0) - E.landedOf(G(s), at, k) : 1e9))])); if (SUPPLIES.some((k) => down[k] > 0)) act(s, "air supplies: convoy unloads", (x) => E.transfer(x, { id, hex: at, dir: "unload", amounts: down })); return;
    }
  }

  /* ---------- sending planes ---------- */
  const flight = (s, id) => E.air(G(s)).out.find((f) => f.id === id), aloft = (s, id) => { const f = flight(s, id); return f ? E.flightNow(G(s), f).n : 0; }, keep = (x) => !["malta"].includes(kindOf(x.l.at)) && !["Sicily", "Italy"].includes(x.l.at);
  /** Squadrons that have used each base this stage. */
  function busy(g) { const key = E.stageKey(g), m = {}, put = (k, id) => (m[k] = m[k] || new Set()).add(id); for (const q of E.squads(g)) { for (const l of q.lots) if (l.used === key) put(`${l.home || l.at}|${!!plane(l.t).boat}`, l.by || q.id); if (q.gone && q.gone.at === key) for (const b of [true, false]) put(`${q.gone.from}|${b}`, q.id); } return m; }
  /** Choose up to n planes for a mission and send them. Returns the id of the flight, true for a transfer, or null. */
  function send(s, what, to, o = {}) {
    const g = G(s), m = E.MISSIONS[what], key = E.stageKey(g), near = P.zoc(s).zoc, up = busy(g), take = {}, mine = {}, types = {}; let left = o.n || 6; if (to && !/^lane/.test(to) && storm(g, to)) return null;
    for (const x of E.airReach(g, what, to, !!o.night)) {
      const whole = what === "scramble"; if (left < 1 && !(whole && mine[x.s.id])) { if (whole) continue; break; } if (whole && !mine[x.s.id] && E.air(g).out.some((y) => y.what === "scramble" && E.crewsOf(g, y.id).some((c) => c.s.id === x.s.id))) continue; const at = x.l.at, boat = !!plane(x.l.t).boat, f = E.airField(g, at, boat), k = `${at}|${boat}`; if (x.why.length || !(o.pool || keep)(x) || !f || !f.level || storm(g, at) || (validHex(at) && near.has(at) && !city(g, at)) || (what === "scramble" && x.d.n > 15)) continue; if (at === "Crete" && m.load && G(s).gt >= 0) { const c = E.air(g).crete, a = A.comes.find((y) => y.side === "ax" && g.gt >= y.gt[0] && g.gt <= y.gt[1]); if (c && a && c.from === a.gt[0] && !c.used.includes(key) && c.used.length >= 3 * (a.gt[1] - a.gt[0] + 1) - 4) continue; if (!a) continue; }
      const set = (up[k] = up[k] || new Set()); if (!set.has(x.s.id) && set.size >= f.level) continue; const z = E.squadSize(g, x.s), n = Math.min(whole ? 99 : left, x.l.n, z.ready - E.flownNow(g, x.s) - (mine[x.s.id] || 0)); if (n < 1) continue;
      set.add(x.s.id); take[x.key] = n; mine[x.s.id] = (mine[x.s.id] || 0) + n; (types[x.s.id] = types[x.s.id] || {})[x.l.t] = (types[x.s.id][x.l.t] || 0) + n; left -= n; if (o.one) break;
    }
    if ((o.n || 6) - left < (o.min || 1)) return null; const crew = []; for (const p of E.air(g).pilots) { const t = types[p.sq]; if (!t || p.out || p.used === key || p.ready > E.ordOf(g) || !plane(p.t || Object.keys(t)[0]).pilot || !(t[p.t || Object.keys(t)[0]] > 0)) continue; t[p.t || Object.keys(t)[0]]--; crew.push(p.id); }
    if (!act(s, `fly ${what}`, (x) => E.flyMission(x, { what, to, night: !!o.night, coast: !!o.coast, take, crew, join: o.join || "", near: {}, far: {} }), { quiet: !!o.quiet })) return null; return m.any || m.move ? true : E.air(G(s)).out.slice(-1)[0].id;
  }

  /* ---------- targets ---------- */
  const portHex = (g, side) => Object.entries(S.ports).map(([name, p]) => ({ name, hex: p.hexes.find(validHex), box: p.box })).filter((p) => p.hex && (P.fighters(side).has(p.hex) || (E.portOf(g, p.name) || {}).held === true));
  /** Places of the enemy an attack of this kind can be aimed at, as a player sees them on the map. */
  function targets(s, what, night) {
    const o = foe(s), g = G(s), h = G(o), stacks = [...P.fighters(o).keys()], lv = (x) => Math.max(E.fortAt(g, x).level, E.fortAt(h, x).level), town = (x) => city(g, x);
    if (what === "recon") return stacks.filter((x) => !town(x)); if (what === "bUnits") return stacks.filter((x) => !town(x) || lv(x) <= 1); if (["sInf", "sTanks"].includes(what)) return stacks.filter((x) => !town(x) && E.hitTargets(h, what, x).length); if (what === "bFlak") return stacks.filter((x) => E.ourGuns(h, x).some((y) => !y.only) && !(town(x) && lv(x) >= 3));
    if (what === "bTrucks" || what === "sTrucks") return [...P.camps(o).keys()].filter((x) => (town(x) ? what[0] === "b" && !lv(x) : true) && E.hitTargets(h, what, x).some(E.isConvoy)); if (what === "bDump" || what === "sDump") return Object.keys(h.stocks).concat(Object.keys(h.places || {}).filter((x) => h.places[x].dump === "dummy")).filter((x) => validHex(x) && !E.endless(h, x) && !(town(x) && (what[0] === "s" || lv(x) >= 3)) && (E.placeAt(h, x).dump === "dummy" || (E.isDump(h, x) && SUPPLIES.some((k) => (h.stocks[x] || {})[k] > 20))));
    if (what === "bField" || what === "sPlanes") return [...new Set(E.squads(h).flatMap((q) => q.lots.filter((l) => !l.out && !plane(l.t).boat).map((l) => l.at)))].filter((x) => (validHex(x) ? E.airField(h, x, false) && !(town(x) && what[0] === "s") : what === "bField" && s === "cw" && kindOf(x) === "box"));
    if (what === "bFort") return stacks.filter((x) => E.fortAt(h, x).level > 0 && (!night || town(x)) && (E.air(g).bombed || {})[x] !== E.stageKey(g)); if (what === "bRoad") { const i = P.at((P.ref.front || {})[s] || "C4021"), d = s === "cw" ? -1 : 1; return i < 0 ? [] : [4, 7, 10].map((n) => P.road[i + d * n]).filter((x) => x && !P.fighters(s).has(x) && E.worksAt(h, x).road !== "cut" && !E.airField(h, x, false)); }
    if (what === "bPort" || what === "bMine") return [...portHex(h, o).map((p) => p.hex), ...(what === "bPort" && s === "cw" ? ["Tripoli", ...(night ? [] : ["Tunis"])] : [])]; if (what === "sPort") return portHex(h, o).map((p) => p.hex).filter((x) => !town(x)); if (what === "bShips") return s === "ax" ? [...new Set(ALEX.concat("Valetta").filter((x) => E.fleetAt(h, x).length))] : [];
    if (what === "sPipe") return Object.entries(h.places || {}).filter(([, p]) => p.pipe === "pipe").map(([x]) => x); return [];
  }

  /* ---------- both books side by side ---------- */
  const JOB = (w) => (w === "capO" || w === "scramble" ? "capO" : w === "capD" ? "capD" : w === "flak" ? "flak" : w === "recon" ? "recon" : ["lift", "drop"].includes(w) ? "lift" : /^b/.test(w) ? "bomb" : "strafe");
  /** The form of one player for a place: his flights in this fight, everything else left out. `via`: flights on their way elsewhere. */
  function form(s, place, night, ids, via) {
    const w = { ...E.newWar(), place, night, init: P.ref.wins === s ? "us" : "them", skip: {} }; for (const f of E.air(G(s)).out) if (ids.includes(f.id)) { if (via && !CAPS.includes(f.what)) w.skip[`+${f.id}`] = true; } else w.skip[f.id] = true; return w;
  }
  /** What the other player shows: his planes, one line for each lot. */
  function shown(s, w) {
    const g = G(s), rows = [], ros = E.airRoster(g, w).us, fl = [...new Set(ros.map((p) => p.flight))]; let last = "";
    for (const p of ros) { const k = `${p.flight}|${p.lot}|${p.drop}`, l = E.air(g).sq[p.sq].lots[p.i], jet = p.drop || l.jet; if (k !== last) rows.push({ ...E.newFoe(), t: p.t, row: jet ? E.cleanRow(p.t, l.row || 0) : l.row || 0, n: 0, job: JOB(p.what), crew: [], dry: !p.guns, m: 1 + fl.indexOf(p.flight) }); last = k; const r = rows[rows.length - 1]; r.n++; if (p.fighter) r.crew.push(p.pilot); }
    return rows.map((r) => ({ ...r, crew: r.crew.join(", ") }));
  }
  const pairUp = (ws) => { ws.cw.foe = shown("ax", ws.ax); ws.ax.foe = shown("cw", ws.cw); };
  /** Name of a plane in the other book: the n-th of ours is the n-th of theirs. */
  const across = (r, q) => { const m = new Map(); r.us.forEach((p, i) => m.set(p.id, (q.them[i] || {}).id)); r.them.forEach((p, i) => m.set(p.id, (q.us[i] || {}).id)); return m; };
  /** Fighters that have to find the enemy first (40.34, 41.47). */
  function seekers(s) {
    const list = E.seekers(G(s)); if (!list.length) return; const o = { seek: {} }, want = new Map(); for (const x of list) { if (x.take != null) { const row = A.scramble.find((y) => x.far <= y[0]); check("scramble", x.take === (row ? row[1] - (x.f.night ? 2 : 0) : 0), `${x.far} hexes, ${x.take} or less`); o.seek[`${x.key}.take`] = d6(); } if (x.find != null) o.seek[`${x.key}.find`] = d6(); want.set(x, (x.take == null || o.seek[`${x.key}.take`] <= x.take) && (x.find == null || o.seek[`${x.key}.find`] <= x.find)); }
    if (act(s, "do the fighters get there", (g) => E.seek(g, o))) for (const [x, ok] of want) check("do the fighters get there", ok === E.crewsOf(G(s), x.f.id).filter((y) => (y.l.by || y.s.id) === x.sq).some((y) => y.l.met), "a squadron is on the wrong side of its roll");
  }
  /** Air combat at a place, rolled once and entered in both books. */
  function dogfight(place, night, ids, o = {}) {
    const ws = {}; for (const s of P.SIDES) ws[s] = form(s, place, night, ids[s], o.via === s); const ros = {}; for (const s of P.SIDES) ros[s] = E.airRoster(G(s), ws[s]).us; if (!ros.cw.length || !ros.ax.length) return; const caps = P.SIDES.map((s) => ros[s].filter((p) => p.cap)); if (!caps[0].length && !caps[1].length) return;
    /* drop tanks before the fight (45.7) */
    for (const s of P.SIDES) for (const x of E.flightsAt(G(s), ws[s]).filter((y) => y.on && y.cap)) for (const y of x.crew) if (!y.l.jet && (plane(y.l.t).rows[y.l.row || 0] || {}).tanks && x.f.far && (x.f.far[y.l.at] || 99) <= plane(y.l.t).rows[E.cleanRow(y.l.t, y.l.row || 0)].range) ws[s].jet[y.key] = Math.max(1, y.l.n - 1);
    pairUp(ws); let r = P.safe("air combat", () => ({ cw: E.dogfight(G("cw"), ws.cw), ax: E.dogfight(G("ax"), ws.ax) })); if (!r) return; check("air combat, the two books", r.cw.must === r.ax.must, "one book says there must be a fight, the other does not");
    if (!r.cw.must) { const eager = [ros.cw, ros.ax].map((l, i) => l.some((p) => p.cap) && caps[i].length * 1.2 >= caps[1 - i].length); if (!eager[0] && !eager[1]) { for (const s of P.SIDES) if (ros[s].length) act(s, "everyone goes home", (g) => E.turnBack(g, { ...ws[s], free: true })); return; } ws.cw.weStart = ws.ax.theyStart = eager[0]; ws.cw.theyStart = ws.ax.weStart = eager[1]; } else turning(place, night, ids, ws, o);
    if (P.SIDES.some((s) => !E.airRoster(G(s), ws[s]).us.length)) return; pairUp(ws);
    for (let wave = 1; wave < 3; wave++) for (let i = 0; i < 300; i++) {
      r = { cw: E.dogfight(G("cw"), ws.cw), ax: E.dogfight(G("ax"), ws.ax) }; const m = across(r.cw, r.ax), x = r.cw.steps.find((y) => y.open && y.wave === wave), other = new Map(r.ax.steps.map((y) => [y.id, y]));
      if (!i) { check("air combat, the two books", r.cw.steps.length === r.ax.steps.length, `${r.cw.steps.length} shots in one book, ${r.ax.steps.length} in the other`, place); for (const y of r.cw.steps) { const z = other.get(`${y.wave}:${m.get(y.a.id)}>${m.get(y.b.id)}`); if (!check("air combat, the two books", !!z, "a shot of one book is not in the other", `${place} ${y.a.name} at ${y.b.name}`)) continue; check("air combat, the two books", z.diff === y.diff && z.max === y.max, `differential ${y.diff} and ${z.diff}`, `${place} ${y.a.name} at ${y.b.name}`); byHand(y, night); } }
      if (!x) break; const roll = d66(); ws.cw.roll[x.id] = roll; ws.ax.roll[`${x.wave}:${m.get(x.a.id)}>${m.get(x.b.id)}`] = roll;
    }
    check("air combat, the two books", r.cw.open === 0 && r.ax.open === 0, "one book still waits for shots", `${r.cw.open} ${r.ax.open}`); const m = across(r.cw, r.ax), same = (a, b) => JSON.stringify(a.map((p) => m.get(p.id)).sort()) === JSON.stringify(b.map((p) => p.id).sort());
    if (!check("air combat, the two books", same(r.cw.lost.us, r.ax.lost.them) && same(r.cw.lost.them, r.ax.lost.us), "different planes are shot down", place)) return; const n = Object.fromEntries(P.SIDES.map((s) => [s, r[s].us.length - r[s].lost.us.length])), res = {};
    for (const s of P.SIDES) res[s] = act(s, "air combat", (g) => E.fightAir(g, ws[s])); P.count("planes shot down in air combat", r.cw.lost.us.length + r.cw.lost.them.length);
    for (const s of P.SIDES) if (res[s] && !r[s].flights.some((x) => x.near)) check("air combat, planes left", E.airRoster(G(s), { ...ws[s], jet: {}, roll: {} }).us.length === n[s], `${n[s]} should be left`); for (const s of P.SIDES) if (res[s]) check("air combat, planes left", sum(res[s].foe, (f) => +f.n || 0) === n[foe(s)], "the enemy's lines do not add up");
  }
  /** The differential of 45.21 worked out from the charts, apart from the app. */
  function byHand(x, night) {
    const man = (p) => { const l = plane(p.t), t = p.man; return l && t; }, gap = Math.abs(man(x.a) - man(x.b)), k = [[0, 0], [3, 1], [7, 2], [14, 3], [20, 4], [99, 5]].find((y) => gap <= y[0])[1] * Math.sign(man(x.a) - man(x.b)), val = (p) => p.tac + p.pilot + (p.form || 0), d = val(x.a) - val(x.b) + k; check("air combat by hand", d === x.diff, `differential ${x.diff}, by hand ${d}`, `${x.a.name} at ${x.b.name}`); void night;
  }
  /** Bombers caught without enough cover may go home (39.36), now and then. */
  function turning(place, night, ids, ws, o) {
    for (const s of P.SIDES) {
      if (o.via === s || P.rand() > 0.2) continue; const g = G(s), fl = E.flightsAt(g, ws[s]).filter((x) => x.on && !["capO", "scramble"].includes(x.f.what) && !(x.f.fought || []).length), x = fl.find((y) => !y.cap); if (!x) continue; const y = x.crew[0], caps = E.airRoster(G(foe(s)), ws[foe(s)]).us.filter((p) => p.cap), ours = E.airRoster(g, ws[s]).us.filter((p) => p.cap).length, p = plane(y.l.t); if (!caps.length) continue;
      const top = Math.max(...caps.map((q) => q.man)), own = E.maneuverOf(y.l.t, p.rows[y.l.row || 0], night), may = p.pilot ? own - top >= -10 : ours >= caps.length / 4 || own > top, go = { ...ws[s], turn: { [y.key]: y.l.n } }, a = E.turnBack(g, go); check("may they turn back", a.legal === may, `the app says ${a.legal}, 39.35 to 39.37 say ${may}`, `${ours} against ${caps.length}`); if (may) act(s, "turn back", (z) => E.turnBack(z, go));
    }
    pairUp(ws);
  }
  /** Flak of side d at the planes of side s over a hex, in both books. */
  function flak(s, place, night, ids) {
    const d = foe(s), on = ids[s].filter((id) => flight(s, id) && flight(s, id).to === place && aloft(s, id)); if (!on.length) return; const w = form(s, place, night, on), v = { ...form(d, place, night, []), foe: [] }; v.foe = shown(s, w); if (!v.foe.length) return;
    let b = E.flakOnThem(G(d), v); const fire = b.groups.filter((x) => x.need), low = fire.filter((x) => x.sect === "e").length, avail = validHex(place) ? E.have(G(d), place, "ammo") + sum(E.unitsIn(G(d), place), (u) => u.cargo.ammo || 0) : 0; let purse = Math.min(60, Math.floor(avail / 3));
    for (const x of [...b.guns].sort((p, q) => (p.only ? 1 : 0) - (q.only ? 1 : 0) || q.aa - p.aa)) { const each = 2 * (x.only ? low : Math.max(1, fire.length)), use = each ? Math.min(x.toe, Math.floor(purse / each)) : 0; purse -= use * each; v.guns[x.id] = x.toe - use; } b = E.flakOnThem(G(d), v);
    const part = (f) => sum(b.guns.filter(f), (x) => x.used * x.aa); w.aa = { heavy: part((x) => !x.only && !x.light), light: part((x) => x.light), ship: sum(b.ships, (x) => x.aaNow) + (kindOf(place) === "malta" ? b.post : 0), other: part((x) => x.only) + b.bases }; const box = A.boxFlak[place] || 0; if (!w.aa.heavy && !w.aa.light && !w.aa.ship && !w.aa.other && !box) return;
    let a = E.flakOnUs(G(s), w); if (!a.groups.length) return; const sect = (x) => (x.sect === "o" ? x.key : x.sect), us = E.airRoster(G(s), w).us, them = E.airRoster(G(d), v).them, twin = (x) => b.groups.find((y) => y.planes.length && y.planes[0].id === (them[us.findIndex((p) => p.id === x.planes[0].id)] || {}).id);
    check("flak, the two books", a.full === b.full && a.cut === b.cut, `${a.full} and ${b.full} points, ${a.cut} and ${b.cut} suppressed`, place); check("flak, the two books", a.groups.length === b.groups.length, `${a.groups.length} and ${b.groups.length} groups`, place);
    for (const x of a.groups) { const y = twin(x); if (!check("flak, the two books", !!y, "a group is missing in the other book", sect(x))) return; check("flak, the two books", x.col === y.col && x.points === y.points && x.planes.length === y.planes.length, `column ${x.col} and ${y.col} for ${x.points} and ${y.points} points`, place); if (x.need) { w.fd[x.key] = v.ud[y.key] = d66(); w.fb[x.key] = v.ub[y.key] = d66(); } }
    a = E.flakOnUs(G(s), w); b = E.flakOnThem(G(d), v); const name = (id) => them[us.findIndex((p) => p.id === id)].id;
    for (const x of a.groups) { const y = twin(x); if (!x.need) continue; check("flak, the two books", x.down === y.down && (x.turn || 0) === (y.turn || 0), `${x.down} and ${y.down} shot down, ${x.turn} and ${y.turn} turned back`, place); const l = x.planes.map((p) => p.id), draw = (n) => Array.from({ length: n }, () => l.splice(Math.floor(P.rand() * l.length), 1)[0]); w.hit[x.key] = draw(x.down || 0); w.back[x.key] = draw(x.turn || 0); v.uhit[y.key] = w.hit[x.key].map(name); v.uback[y.key] = w.back[x.key].map(name); }
    const gone = sum(a.groups, (x) => (x.need ? x.down + (x.turn || 0) : 0)), n = us.length; if (act(s, "enemy flak", (g) => E.flakOnUs(g, w))) check("flak, planes left", sum(on, (id) => aloft(s, id)) === n - gone, `${n - gone} should be left`);
    if (b.groups.some((x) => x.need)) { const was = avail, c = act(d, "our flak", (g) => E.flakOnThem(g, v)); if (c && c.ammo && validHex(place) && !E.endless(G(d), place)) check("flak ammunition", Math.abs(was - c.ammo - (E.have(G(d), place, "ammo") + sum(E.unitsIn(G(d), place), (u) => u.cargo.ammo || 0))) < 1e-6, `${c.ammo} should be used of ${was}`); if (c) check("flak, planes left", sum(c.foe, (f) => +f.n || 0) === n - gone, "the enemy's lines do not add up"); }
  }

  /* ---------- bombs and guns ---------- */
  const rowNow = (l) => plane(l.t).rows[l.row || 0] || {}, going = (s, id) => { const f = flight(s, id); return f ? E.crewsOf(G(s), id).filter((x) => !x.l.back) : []; }, dice = (n) => sum(P.dice(n), (x) => x);
  /** Work out one attack in the attacker's book and in the defender's, with the same dice. */
  function hit(s, id, o = {}) {
    const f = flight(s, id), d = foe(s); if (!f || f.hit || !aloft(s, id) || !E.isRaid(f)) return; const place = f.to, hex = validHex(place), what = f.what, h = G(d), u = { ...E.newHit(), id, line: o.line || "road", shots: [{ tac: "", roll: "", sum: "" }] }, crews = going(s, id), fort = hex ? E.fortAt(h, place) : { level: 0, top: 0, city: false };
    const tg = E.hitTargets(h, what, place), foot = (c) => (hex ? E.unitsIn(h, place).filter((x) => E.toeOf(x) > 0 && !x.rp && E.classOf(h, x.id) === c).length : 0); u.fort = !hex ? "" : !fort.city && !fort.level && fort.top > 0 ? "ruin" : String(fort.level); if (what === "bUnits") u.cls = ["infantry", "armor", "gun"].sort((a, b) => foot(b) - foot(a) || 0)[P.rand() < 0.3 && foot("armor") ? 1 : 0]; if (what === "bUnits" && !foot(u.cls)) u.cls = ["infantry", "armor", "gun"].find(foot) || "infantry";
    let aim = [null]; if (["sInf", "sTanks", "sTrucks"].includes(what)) { const n = E.flightNow(G(s), f).tac, l = tg.filter((x) => what !== "sTrucks" || E.isConvoy(x)).slice(0, n > 24 ? 2 : 1); if (!l.length && tg.length) l.push(tg[0]); if (!l.length) return; aim = l; if (l.length > 1) u.shots = [{ tac: Math.floor(n / 2), roll: "", sum: "" }, { tac: "", roll: "", sum: "" }]; if (what === "sTrucks") { const c = l.filter(E.isConvoy); if (!c.length) u.first = true; } }
    if (what === "bMine" && sum(crews.filter((x) => x.l.with === "mine"), (x) => x.l.n) < 6) { P.count("too few bombers left to lay mines"); return; }
    if (what === "bTrucks") { const c = tg.find(E.isConvoy); if (!c) return; aim = [null]; }
    if (hex && fort.level !== E.fortAt(G(s), place).level) act(s, "the fortification on the map", (g) => E.setWork(g, place, "fort", fort.level));
    let a = E.hitThem(G(s), u); for (const m of a.mines || []) if (m.need) u.dice[m.i] = d6(); a.parts.forEach((p, i) => { if (p.col < 0) return; if (p.kind === "strafe" && /^s\d/.test(p.key)) u.shots[i].roll = d66(); else u.roll[p.key] = d66(); }); a = E.hitThem(G(s), u); a.parts.forEach((p, i) => { if (!p.count) return; if (/^s\d/.test(p.key)) u.shots[i].sum = dice(p.result); else u.sum[p.key] = dice(p.result); });
    a = act(s, `result of ${what}`, (g) => E.hitThem(g, u)); if (!a) return; P.count("attacks worked out");
    const raw = (k) => sum(crews.filter((x) => x.l.with === k), (x) => x.l.n * (rowNow(x.l)[k === "torp" ? "torp" : "bomb"] || 0)), gun = sum(crews.filter((x) => x.l.armed && rowNow(x.l).can.D), (x) => x.l.n * rowNow(x.l).tac), base = { ...E.newRaid(), place, night: !!f.night, coast: !!o.coast, line: u.line, cls: u.cls };
    const list = a.mines.length ? [{ p: null, mines: a.mines, r: { ...base, what, planes: 6 * a.mines.length, avgs: Object.fromEntries(a.mines.map((m) => [m.i, m.avg])), dice: u.dice } }] : a.parts.map((p, i) => { const guns = p.kind === "strafe"; return { p, r: { ...base, what: p.what, unit: ["sInf", "sTanks", "sTrucks"].includes(p.what) ? (aim[i] || E.hitTargets(h, p.what, place).find((x) => p.what !== "sTrucks" || u.first || E.isConvoy(x)) || {}).id || "" : "", bomb: guns ? "" : p.key === "torp" ? raw("torp") : raw("bomb") + (what === "bPort" ? raw("torp") : 0), tac: guns ? p.points : what === "bPort" ? (f.night ? 0 : gun) + (o.guns || 0) : "", torp: p.key === "torp", first: !!u.first, roll: /^s\d/.test(p.key) ? u.shots[i].roll : u.roll[p.key], sum: /^s\d/.test(p.key) ? u.shots[i].sum : u.sum[p.key] } }; });
    for (const x of list) suffer(d, x.p, x.r, { ...a, mines: x.mines || [] }); if (["bPort", "bMine", "bFort", "bRoad"].includes(what)) mirror(s, what, place, u.line);
  }
  /** Damage both books hold must be the same in both. */
  function mirror(s, what, place, line) {
    const [a, b] = [G(s), G(foe(s))], name = Object.keys(S.ports).find((k) => k === place || S.ports[k].hexes.includes(place) || S.ports[k].box === place), see = (g) => (what === "bFort" ? E.fortAt(g, place).level : what === "bRoad" ? E.worksAt(g, place)[line === "rail" ? "rail" : "road"] === "cut" : [(E.portOf(g, name) || {}).mines || 0, E.portNow(g, name).level]), x = JSON.stringify(see(a)), y = JSON.stringify(see(b)); check(`damage in both books, ${what}`, x === y, `${x} in the attacker's book, ${y} in the defender's`, place);
    if (what === "bRoad" && see(a) === true) ref().fix.push({ road: place, line, gt: a.gt + 1 });
  }
  /** The defender's side of one attack. */
  function suffer(d, p, r, a) {
    const g = G(d), what = r.what, hex = r.place; let t = E.hitUs(g, r); const q = t.r.part;
    if (/dummy dump/.test(t.title)) { act(d, "a dummy dump is revealed", () => t); return; } if (p && q) { check(`${what} in both books`, q.col === p.col && q.result === p.result && q.points === p.points, `${p.points} points, column ${p.col}, result ${p.result}; defender ${q.points}, ${q.col}, ${q.result}`, hex); check(`${what} in both books`, (q.total || 0) === (p.total || 0), "the sum of the dice differs"); }
    if (!p) check("bMine in both books", t.r.mines.filter((x) => x.hit).length === a.mines.filter((x) => x.hit).length && t.r.mines.length === a.mines.length, `${a.mines.filter((x) => x.hit).length} of ${a.mines.length} and ${t.r.mines.filter((x) => x.hit).length} of ${t.r.mines.length}`, hex);
    if (what === "bUnits" && p && p.result) { let left = p.result; for (const x of [...t.r.units].sort((x1, y1) => (y1.cls === r.cls ? 1 : 0) - (x1.cls === r.cls ? 1 : 0))) if (x.cost <= left && x.cls === r.cls) { r.pin[x.u.id] = true; left -= x.cost; } }
    const gone = p && t.blocked && t.issues.filter((i) => i.level === "stop").every((i) => /^No |^We have no|is already destroyed|^Choose the unit/.test(i.text)); if (gone) { P.count("nothing there to hit"); return; }
    const was = { ...(g.stocks[hex] || {}) }, planes = sum(E.squads(g).flatMap((s) => s.lots.filter((l) => l.at === hex && !l.out && !plane(l.t).boat)), (l) => l.n), field = E.airField(g, hex, false); t = act(d, `the enemy's ${what}`, (x) => E.hitUs(x, r)); if (!t) return; const n = G(d);
    if (t.r.pct && validHex(hex) && !E.endless(n, hex)) for (const k of SUPPLIES) if (E.have(n, hex, k) !== Infinity) { const x = Number(was[k]) || 0, y = Number((n.stocks[hex] || {})[k]) || 0; check(`${what} by hand`, Math.abs(x - Math.min(x, Math.ceil(x * t.r.pct / 100 - 1e-9)) - y) < 1e-6, `${t.r.pct}% of ${x} ${k} leaves ${y}`, hex); }
    if (what === "bField" && p && field) { const lv = Number.isFinite(field.level) ? Math.min(p.result, field.level) : p.result, left = sum(E.squads(n).flatMap((s) => s.lots.filter((l) => l.at === hex && !l.out && !plane(l.t).boat)), (l) => l.n), now = E.airField(n, hex, false); check("bField by hand", planes - left === Math.floor(0.1 * lv * planes + 1e-9), `${planes - left} of ${planes} planes lost at ${lv} levels`, hex); if (Number.isFinite(field.level)) check("bField by hand", (now ? now.level : 0) === field.level - lv, `level ${field.level} less ${lv} is ${now && now.level}`, hex); }
    if (what === "sPlanes" && p) { const left = sum(E.squads(n).flatMap((s) => s.lots.filter((l) => l.at === hex && !l.out && !plane(l.t).boat)), (l) => l.n); check("sPlanes by hand", planes - left === Math.min(planes, p.total || 0), `${planes - left} of ${planes} lost, dice ${p.total}`, hex); }
  }
  /** Reconnaissance of a hex, asked and answered (42.2). */
  function spy(s, id) {
    const f = flight(s, id), d = foe(s), n = aloft(s, id); if (!f || !n || f.hit) return; const die = d6(), t = act(d, "the enemy scouts us", (g) => E.scoutUs(g, { place: f.to, planes: n, die })); if (!t) return;
    const hand = [0, 0, 0, 1, 1, 2, 2, 3, 4, 5, 6, 7, 8, Infinity][Math.min(13, die + Math.floor(n / 4))]; check("reconnaissance by hand", (t.told || 0) === hand, `die ${die}, ${n} planes: ${t.told}, by hand ${hand}`); const TYPE = { armor: "tank", infantry: "infantry", gun: "gun" }, known = new Set(E.PATROL_TYPES.map((x) => x[0]));
    const a = act(s, "reconnaissance", (g) => E.scoutThem(g, { ...E.newHit(), id, die, seen: t.tell.map((x) => ({ name: x.name, type: known.has(TYPE[x.cls]) ? TYPE[x.cls] : "other", mot: false, toe: Math.max(0, Math.floor(x.toe) + Math.floor(P.rand() * 5) - 2) })) })); if (a) check("reconnaissance, the two books", a.told === t.told, `${a.told} and ${t.told}`);
  }

  /* ---------- cargo (42.3, 42.4) ---------- */
  const TON = REF.supply.tons;
  function cargo(s, h, o = {}) {
    const g = G(s), n = E.newCargo(), a = E.airCargo(g, { ...n, id: h.id }); if (!a.bases.length || !a.from) return; let tons = a.most.tons; const from = a.from, to = h.to, cap = validHex(to) ? E.capacity(g, to) : null, amt = {}, stock = (k) => (validHex(from) ? E.have(g, from, k) - (E.endless(g, from) ? 0 : sum(((g.fresh || {})[from] || []).filter((b) => b.s === k), (b) => b.n)) : k === "water" || !["Tripoli", "Tunis"].includes(from) ? 1e6 : Number((E.sea(g).box[from] || {})[k]) || 0);
    const units = {}; if (o.men) { let toe = a.most.toe; for (const u of a.units) if (E.toeOf(u) <= toe && (h.what !== "drop" || /Ramcke|Folgore|Airborne|Parachut|Special Air/.test(`${u.ref || ""} ${u.name}`) && !(E.ordOf(g) - u.dropped < 12)) && !E.truckTotal(u) && !u.stage.moved && !u.stage.went && !(u.stage.own + u.stage.enemy) && !u.flags.working && !u.stage.train && !u.flags.pinned) { units[u.id] = true; toe -= E.toeOf(u); if (toe < 1) break; } if (Object.keys(units).length) tons = 0; }
    for (const k of o.kinds || ["fuel", "ammo", "stores"]) { const x = Math.floor(Math.min(tons / 2 / TON[k], stock(k), cap ? cap[k] - (Number((g.stocks[to] || {})[k]) || 0) - E.landedOf(g, to, k) : 1e6)); if (x > 0) { amt[k] = x; tons -= x * TON[k]; } }
    if (!Object.keys(units).length && !Object.keys(amt).length) return; const was = Object.fromEntries(SUPPLIES.map((k) => [k, validHex(to) ? Number((g.stocks[to] || {})[k]) || 0 : 0])), landed = (k) => E.landedOf(G(s), to, k), b4 = Object.fromEntries(SUPPLIES.map((k) => [k, landed(k)])), r = act(s, h.what === "drop" ? "airdrop" : Object.keys(units).length ? "men by air" : "cargo by air", (x) => E.airCargo(x, { ...n, id: h.id, from, amt, units, zoc: P.zoc(s).zoc.has(to) }));
    if (r && !r.lost && !r.back && validHex(to)) for (const k of Object.keys(amt)) check("cargo by air", h.what === "drop" ? Math.abs((Number(G(s).stocks[to][k]) || 0) - was[k] - amt[k]) < 1e-6 : Math.abs(landed(k) - b4[k] - amt[k]) < 1e-6, `${amt[k]} ${k} did not arrive`);
  }
  function transports(s) {
    const g = G(s), to = forward(s), k = E.stageKey(g), home = s === "cw" ? "E3613" : "Tripoli", turn = 3 * g.gt + g.ops;
    if (to && to !== home && E.have(g, to, "fuel") < 300) { const id = send(s, "lift", to, { n: 12, min: 1, pool: (x) => keep(x) && (free(G(s), x.l.at) || x.l.at === home) }); if (id) return [id]; }
    if (turn % 11 === 3) { const near = [...P.fighters(s).keys()].filter((h) => !city(g, h) && !P.zoc(s).zoc.has(h) && P.at(h) >= 0 && !E.airField(g, h, false)).slice(0, 4), h = near.find((x) => E.airReach(g, "drop", x).some((y) => !y.why.length)); if (h) { const id = send(s, "drop", h, { n: 6 }); if (id) return [id]; } }
    let at = 0; if (turn % 13 === 5) for (const h of (P.solo ? [to] : [to, ...HOME[s]]).filter(Boolean)) { const q = E.squads(g).find((x) => x.role === "transport" && x.base !== h && x.lots.some((l) => l.fuel && l.fit && l.at === x.base)); if (q && landing(g, h, [q.id]) && validHex(h) && (at = send(s, "stay", h, { n: 3, pool: (x) => x.s === q }))) { if (P.solo) return [at]; for (const x of E.haulers(G(s)).filter((y) => y.what === "stay" && !y.done.length)) cargo(s, x, { men: turn % 2 }); break; } } void k; return [];
  }

  /* ---------- a stage in the air ---------- */
  const PLAN = { cw: ["bUnits", "bDump", "sInf", "bField", "recon", "bPort", "bTrucks", "sTrucks", "nPort", "bFlak", "sDump", "bFort", "sPlanes", "nFort", "bRoad", "bMine", "sTanks", "nRoad", "sPort", "sPipe", "malta"], ax: ["bUnits", "bPort", "bDump", "recon", "sTrucks", "bField", "sInf", "bTrucks", "nPort", "sPlanes", "bFlak", "bRoad", "bShips", "sDump", "bFort", "bMine", "sPort", "rail", "sPipe", "off"] }, REAL = { nPort: "bPort", nFort: "bFort", nRoad: "bRoad", rail: "bRoad", malta: "bPort", off: "bField" };
  /** One raid with its cover, or null when nothing can fly it. */
  function raid(s, name, used) {
    const g = G(s), what = REAL[name] || name, night = /^n[A-Z]/.test(name) || (name === "malta" && g.gt % 2 === 0), pool = name === "malta" ? (x) => kindOf(x.l.at) === "malta" && !x.s.lots.some((l) => l.usedGt === g.gt) : keep, line = name === "rail" ? "rail" : "road"; let list = name === "malta" ? ["Tripoli"] : name === "off" ? OFF.filter((k) => E.planesAt(G("cw"), k)) : name === "rail" ? (g.gt % 3 ? [] : P.RAIL.slice(2, 5)) : targets(s, what, night);
    list = list.filter((h) => !used.has(h) && !storm(g, h) && !(what === "recon" && storm(G(foe(s)), h))); const front = (P.ref.front || {})[s] || (s === "cw" ? "C4321" : "D3714"), near = (h) => (validHex(h) ? P.dist(h, front) : 60); list = list.sort((a, b) => near(a) - near(b)).slice(0, 6); for (let i = list.length; i > 1; i--) { const j = Math.floor(P.rand() * i); [list[i - 1], list[j]] = [list[j], list[i - 1]]; }
    for (const to of list.slice(0, 4)) {
      const n = what === "recon" ? 1 + Math.floor(P.rand() * 8) : what === "bMine" ? 12 : 6 + 3 * Math.floor(P.rand() * 5), id = send(s, what, to, { n, min: what === "bMine" ? 6 : 1, night, coast: true, pool }); if (!id) continue; used.add(to); const pkg = { s, to, night, what, line, main: id, ids: [id], guns: [] };
      if (what === "bPort" && !night && validHex(to) && !city(g, to)) { const x = send(s, "sPort", to, { n: 4 }); if (x) { pkg.ids.push(x); pkg.guns.push(x); } } if (what !== "recon" && !night && P.rand() < 0.35) { const x = send(s, "flak", to, { n: 6, min: 3 }); if (x) pkg.ids.push(x); } if (P.rand() < 0.65) { const x = send(s, "capD", to, { n: 3 + Math.floor(P.rand() * 5), night }); if (x) pkg.ids.push(x); } return pkg;
    }
    return null;
  }
  /** What the other player puts up against it. */
  function meet(p) {
    const d = foe(p.s), r = P.rand(), n = 3 + Math.floor(P.rand() * 6), out = [], pool = (x) => (kindOf(p.to) === "box" || kindOf(p.to) === "malta" ? true : keep(x)); if (r < 0.2) return out; const o = { n, night: p.night, pool };
    if (r < 0.5 && validHex(p.to)) { const id = send(d, "scramble", p.to, o); if (id) out.push(id); } if (!out.length && r < 0.8) { const near = validHex(p.to) && !p.night && P.rand() < 0.4 ? pick(P.near(p.to)) : p.to, id = send(d, "capO", near, { ...o, min: 3 }); if (id) out.push(id); } if (!out.length) { const id = send(d, "capD", p.to, o); if (id) out.push(id); }
    /* a patrol on the way there (40.27) */
    const f = flight(p.s, p.main), at = f && Object.keys(f.far)[0]; if (!p.night && validHex(at) && validHex(p.to) && P.dist(at, p.to) > 8 && P.rand() < 0.15) { const way = P.line(at, p.to)[Math.floor(P.dist(at, p.to) / 2)], id = way && send(d, "capO", way, { n: 4, min: 3 }); if (id) p.way = { hex: way, id }; } return out;
  }
  const home = (s) => { for (const f of [...E.air(G(s)).out]) if (f.kind === "t") {
    const crews = E.crewsOf(G(s), f.id), lost = {}, dead = [], to = {}; for (const x of crews) { const boat = !!plane(x.l.t).boat, fl = E.airField(G(s), x.l.at, boat), full = !fl || !fl.level, d = E.airDist(f.to, x.l.at), short = x.l.short && d && d.n > plane(x.l.t).rows[E.cleanRow(x.l.t, x.l.row || 0)].range; if (!full && !short) continue; const reach = plane(x.l.t).rows[x.l.short ? E.cleanRow(x.l.t, x.l.row || 0) : x.l.row || 0].range, k = [...FRONT[s], ...HOME[s]].find((h) => h !== x.l.at && !boat && landing(G(s), h, [x.s.id]) && (E.airDist(f.to, h) || { n: 999 }).n <= reach); if (k && !Object.values(to).includes(k)) to[x.key] = k; else lost[x.key] = x.l.n; }
    if (Object.keys(lost).length) for (const p of E.air(G(s)).pilots) if (p.out === f.id && crews.some((x) => lost[x.key] && x.s.id === p.sq && plane(x.l.t).pilot)) dead.push(p.id); act(s, "planes come home", (g) => E.comeHome(g, { id: f.id, lost, dead, search: true, to }));
  } };
  M.air = () => {
    if (!P.cw.air || !P.ax.air) return; for (const x of ref().fix.filter((y) => y.road && y.gt <= P.cw.gt)) { ref().fix.splice(ref().fix.indexOf(x), 1); for (const s of P.SIDES) if (E.worksAt(G(s), x.road)[x.line === "rail" ? "rail" : "road"] === "cut") act(s, "the road is mended", (g) => E.setWork(g, x.road, x.line === "rail" ? "rail" : "road", x.line === "rail" ? "built" : "")); }
    const used = new Set(), raids = [], lifts = {}, key = E.stageKey(P.cw); if (ref().begun == null) ref().begun = key;
    for (const s of P.order()) { P.now = s; lifts[s] = P.safe("transports", () => transports(s), s) || []; let made = 0; const laid = E.squads(G(s)).some((q) => sum(q.lots.filter((l) => l.load === "mine" && l.fuel && l.fit && !away(l)), (l) => l.n) >= 6) && G(s).ops === 2; for (let i = laid ? -1 : 0; i < 9 && made < 2; i++) { const name = i < 0 ? "bMine" : PLAN[s][ref().turn[s]++ % PLAN[s].length], p = P.safe(`plan ${name}`, () => raid(s, name, used), s); if (p) { raids.push(p); made++; P.count(`raid ${name}${p.night ? " by night" : ""}`); } else P.count(`no planes or target for ${name}`); } }
    for (const p of raids) p.meet = P.safe("meet a raid", () => meet(p), foe(p.s)) || []; for (const s of P.SIDES) P.safe("seekers", () => seekers(s), s);
    raids.sort((a, b) => (a.night ? 1 : 0) - (b.night ? 1 : 0));
    for (const p of raids) {
      const ids = { [p.s]: p.ids, [foe(p.s)]: p.meet }; P.now = p.s; if (p.way) P.safe("fight on the way", () => dogfight(p.way.hex, false, { [p.s]: p.ids, [foe(p.s)]: [p.way.id] }, { via: p.s }), p.s); P.safe("fight over the target", () => dogfight(p.to, p.night, ids), p.s); P.safe("flak", () => flak(p.s, p.to, p.night, ids), p.s);
      P.safe(`result ${p.what}`, () => (p.what === "recon" ? spy(p.s, p.main) : hit(p.s, p.main, { line: p.line, coast: p.night && p.what === "bRoad", guns: sum(p.guns, (id) => (aloft(p.s, id) ? E.flightNow(G(p.s), flight(p.s, id)).tac : 0)) })), p.s);
    }
    for (const s of P.order()) P.safe("after the raids", () => {
      for (const id of lifts[s]) for (const h of E.haulers(G(s)).filter((x) => x.id === `f${id}`)) for (const b of h.bases) { const x = E.haulers(G(s)).find((y) => y.id === h.id); if (x && x.bases.some((y) => !x.done.includes(y))) cargo(s, x, h.what === "drop" ? { kinds: ["ammo", "stores"], men: 1 } : {}); void b; }
      home(s); after(s); dust(s); move(s); ready(s);
    }, s);
  };
  /** Planes that went down: who comes back, and repairs (45.6). */
  function after(s) {
    const shot = E.air(G(s)).shot || []; if (shot.length) { const bail = Object.fromEntries(shot.map((x) => [x.id, six(`${plane(x.t).name}${x.man ? ` of ${E.pilotName(x.man)}` : ""} went down`)])), n = count(E.squads(G(s)).flatMap((q) => q.lots)), men0 = E.air(G(s)).pilots.length, sq = E.air(G(s)).sq; if (act(s, "who comes back", (g) => E.bailOut(g, { ...E.newWar(), bail }))) { check("who comes back", count(E.squads(G(s)).flatMap((q) => q.lots)) - n === shot.filter((x) => sq[x.sq] && (bail[x.id] === 1 || (x.ground && bail[x.id] === 2))).length, "wrong number of planes"); check("who comes back", E.air(G(s)).pilots.length - men0 === shot.filter((x) => x.man && bail[x.id] <= 2).length, "wrong number of pilots"); } }
    for (const at of new Set(E.limping(G(s)).map((x) => x.l.at))) { const g = G(s), n = sum(E.limping(g).filter((x) => x.l.at === at), (x) => x.l.n); if (validHex(at) && Math.min(E.have(g, at, "fuel"), E.have(g, at, "stores")) < 1) { P.count("no supplies for repairs"); continue; } const was = validHex(at) && !E.endless(g, at) ? E.have(g, at, "fuel") : null, a = act(s, "repair planes", (x) => E.mendPlanes(x, at)); if (a && was != null) check("repair planes", Math.abs(was - a.n - E.have(G(s), at, "fuel")) < 1e-6 && a.n <= n, `${a.n} planes cost ${was - E.have(G(s), at, "fuel")} fuel`); }
  }
  /** Half of the German long-range bombers go to Crete in June 1941 (43.1). */
  function crete(s) {
    const g = G(s), b = E.seaBombers(g); if (!b || g.gt < 35 || b.crete >= b.all / 2) return; const q = E.squads(g).filter((x) => x.base === "Sicily" && x.lots.some((l) => LONG.includes(l.t) && l.fuel && !away(l) && l.used !== E.stageKey(g))).sort((x, y) => count(y.lots) - count(x.lots))[0]; if (!q) return;
    const id = (E.squads(g).find((x) => x.base === "Crete" && x.nat === "de" && !count(x.lots)) || {}).id || newSquad(s, { nat: "de", role: "bomber", base: "Crete", boat: false, sgsu: false }); if (!id) return; if (E.dutyOf(G(s), q) === "s" && !((q.flew || {}).gt === g.gt && q.flew.s)) act(s, "duty for the Game-Turn", (x) => E.setDuty(x, q.id, "t")); send(s, "transfer", "Crete", { n: 12, join: id, pool: (x) => x.s.id === q.id && LONG.includes(x.l.t) });
  }
  /** The tank-busting Hurricanes join a squadron at the front that has room (42.1, 35.22). */
  function tankers(s) {
    const g = G(s), q = E.squads(g).find((x) => !x.dead && x.lots.some((l) => /IID/.test(l.t) && l.fuel && !away(l) && A.off[l.at])); if (!q) return; const to = E.squads(g).find((x) => x.sgsu && !x.dead && x.role === "fighter" && FRONT[s].slice(0, 2).includes(x.base) && count(x.lots) < E.squadSize(g, x).ready / 2 && landing(g, x.base, []) && !P.zoc(s).zoc.has(x.base)); if (!to) { P.count("no room at the front for the Hurricane IID"); return; }
    const z = E.squadSize(g, to); send(s, "transfer", to.base, { n: Math.min(16, z.all - count(to.lots)), join: to.id, pool: (x) => x.s.id === q.id && /IID/.test(x.l.t) });
  }
  /** Transfers: planes away from their SGSU fly to it, and forward squadrons are filled from behind (42.1). */
  function move(s) {
    crete(s); tankers(s); let n = 0; for (const q0 of E.squads(G(s))) {
      if (n > 3) break; const g = G(s), q = E.air(g).sq[q0.id]; if (!q || q.dead || !E.airField(g, q.base, E.squadBoat(q)) || storm(g, q.base)) continue; const far = q.lots.filter((l) => l.at !== q.base && l.fuel && !away(l));
      if (far.length && landing(g, q.base, [q.id], E.squadBoat(q)) && send(s, "transfer", q.base, { n: 24, pool: (x) => x.s === q && x.l.at !== q.base })) { n++; continue; }
      if (far.length || !validHex(q.base) || E.endless(g, q.base) || q.role === "transport" || q.base !== forward(s)) continue; const z = E.squadSize(g, q), have = count(q.lots); if (have >= z.ready / 2) continue; const need = Math.floor(z.ready / 2) + 1 - have, nat = q.lots.length ? plane(q.lots[0].t).nat : q.nat;
      const from = E.squads(g).find((x) => x !== q && !x.dead && x.role === q.role && !validHex(x.base) === (s === "ax") && x.base !== q.base && kindOf(x.base) !== "malta" && !SEA.includes(x.base) && E.squadBoat(x) === E.squadBoat(q) && x.lots.some((l) => l.at !== q.base && l.fuel && l.n >= 2 && plane(l.t).nat === nat && !away(l) && !storm(g, l.at) && E.planeFits(l.t, q.role) !== "no")); if (from && landing(g, q.base, [q.id]) && send(s, "transfer", q.base, { n: need, join: q.id, pool: (x) => x.s.id === from.id && x.l.at !== q.base && plane(x.l.t).nat === nat && E.planeFits(x.l.t, q.role) !== "no" })) n++;
    }
    /* German squadrons that came without a crew get one once their planes are on the map (34.82) */
    if (s === "ax") { const g = G(s), lim = E.sgsuLimit(g, "de"), q = E.squads(g).find((x) => x.nat === "de" && !x.sgsu && !x.dead && kindOf(x.base) === "box" && x.role !== "transport" && count(x.lots) >= 4), fw = forward(s);
      if (q && lim.now < lim.most && E.sgsuFree(g, "de").length) act(s, "an SGSU arrives", (x) => E.giveSgsu(x, q.id, E.sgsuFree(x, "de")[0].id)); else if (q && fw && !lim.planes && landing(g, fw, [q.id])) send(s, "transfer", fw, { n: 6, pool: (x) => x.s.id === q.id }); }
  }

  /* ---------- maintenance (38) ---------- */
  /** One squadron at a time gets ready to lay mines. */
  const miners = (s) => { const g = G(s), q = ref().mine && E.air(g).sq[ref().mine]; if (ref().mine && q && (g.gt % 12 >= 3 && s === "cw" || s === "ax" && (g.gt % 12 < 6 || g.gt % 12 > 8))) ref().mine = null; if ((s === "cw" ? g.gt % 12 >= 3 : g.gt % 12 < 6 || g.gt % 12 > 8) || g.ops !== 1 || (q && count(q.lots) >= 6)) return; const x = E.squads(g).find((y) => y.role === "bomber" && keep({ l: { at: y.base } }) && !y.dead && sum(y.lots.filter((l) => l.at === y.base && !l.load && !away(l) && !spies(l.t) && plane(l.t).rows.some((z) => z.bomb >= 6) && !plane(l.t).boat), (l) => l.n) >= 6); if (x) ref().mine = x.id; };
  const PCT = [1, 0.8, 0.7, 0.6, 0.5, 0.4, 0.4, 1 / 3, 1 / 3];
  function ready(s) {
    if (E.air(G(s)).begun === E.stageKey(G(s))) return; if (!P.solo) miners(s); const bases = [...new Set(E.squads(G(s)).filter((q) => !q.dead).map((q) => q.base))]; let few = 6;
    for (const base of bases) {
      const list = E.baseWork(G(s), base).filter((x) => E.phaseOf(G(s), x.q) === "t" || G(s).ops === 3); if (!list.length) continue; const pays = !free(G(s), base), f = E.airField(G(s), base, E.squadBoat(list[0].q)); if (!f || !f.level) continue; let slots = f.kind === "malta" ? 99 : f.level; const rows = [];
      let purse = pays ? { fuel: E.have(G(s), base, "fuel") - 12, ammo: E.have(G(s), base, "ammo") - 10, stores: E.have(G(s), base, "stores") - 6 } : { fuel: 1e9, ammo: 1e9, stores: 1e9 };
      for (const x of list.sort((a, b) => (b.q.role === "fighter" ? 1 : 0) - (a.q.role === "fighter" ? 1 : 0))) {
        const g = G(s), q = E.air(g).sq[x.q.id]; if (slots < 1 || !q || (!q.sgsu && !E.bareOk(g, base)) || (!E.paidUp(g, q) && x.fit)) continue; const jobs = {}, odd = q.lots.some((l) => { const w = wish(q, l.t); return l.at === base && !l.out && ((w.row !== (l.row || 0) && !l.fuel) || (w.load && w.load !== "bomb" && !l.load) || (!w.load && q.role === "bomber" && !l.load && plane(l.t).rows[w.row].bomb) || (w.load && q.role === "fighter" && !l.load)); });
        if (!odd || few < 1) { if (pays && Object.keys(purse).some((k) => x.cost[k] > purse[k])) continue; for (const k of Object.keys(purse)) purse[k] -= x.cost[k]; slots--; rows.push({ sq: q.id, die: x.fit ? six(`${q.name} at ${E.airPlace(base)}`) : "" }); continue; }
        const key = E.phaseOf(g, q) === "s" ? `${g.gt}s` : `${E.stageKey(g)}t`; q.lots.forEach((l, i) => { if (l.at !== base || away(l)) return; const w = wish(q, l.t), row = l.fuel || l.load ? l.row || 0 : w.row, r = plane(l.t).rows[row], load = !l.load && w.load && r[w.load === "torp" ? "torp" : "bomb"]; jobs[i] = { row, fuel: l.fuel ? 0 : l.n, fit: l.fit || l.tried === key ? 0 : l.n, load: w.load || "bomb", loads: load ? l.n : 0 }; });
        const one = P.rand() < 0.15 && !P.solo, o = { sq: q.id, by: q.id, jobs, gun: true, die: P.solo ? 1 : d6(), one, good: "" }, a = E.readyPlanes(g, o); if (!a.r.fuel && !a.r.fit && !a.r.load && !a.r.armed) continue; if (pays && Object.keys(purse).some((k) => a.r.cost[k] > purse[k])) continue; if (one && a.r.fit) o.good = Array.from({ length: a.r.fit }, () => d6() + d6()).filter((d) => d <= a.r.want).length; if (P.solo) o.die = a.r.fit ? six(`${q.name} at ${E.airPlace(base)}`) : ""; few--; slots--; fuelUp(s, base, o, pays); for (const k of Object.keys(purse)) purse[k] -= a.r.cost[k];
      }
      if (rows.length) act(s, "ready a base", (g) => E.readyBase(g, { base, rows }));
    }
    /* planes at another base: its crews, or another SGSU */
    for (const q of E.squads(G(s))) { if (few < 1) break; const g = G(s), l = q.lots.find((x) => (q.dead || x.at !== q.base) && !away(x) && !x.fuel); if (!l || (E.phaseOf(g, q) === "s" && g.ops !== 3)) continue; const crew = E.fieldCrew(g, l.at), f = E.airField(g, l.at, !!plane(l.t).boat), by = crew ? `@${l.at}` : (E.squads(g).find((x) => x.base === l.at && x.sgsu && !x.dead && x !== q && E.paidUp(g, x)) || {}).id; if (!by || !f || !f.level) continue; const o = { sq: q.id, by, jobs: { [q.lots.indexOf(l)]: { row: l.row || 0, fuel: l.n, fit: 0, loads: 0 } }, gun: false, die: "" }, a = E.readyPlanes(g, o); if (!a.legal) { P.count("others could not ready them"); continue; } few--; fuelUp(s, l.at, o, !free(g, l.at)); }
  }
  /** Ready one squadron and check the bill and the refit by hand (38.2 to 38.4). */
  function fuelUp(s, base, o, pays) {
    const g = G(s), q = E.air(g).sq[o.sq], by = o.by[0] === "@" ? q : E.air(g).sq[o.by], was = Object.fromEntries(["fuel", "ammo", "stores"].map((k) => [k, E.have(g, base, k)])), a = act(s, "ready a squadron", (x) => E.readyPlanes(x, o)); if (!a) return;
    if (pays) for (const k of Object.keys(was)) check("ready, supplies", Math.abs(was[k] - a.r.cost[k] - E.have(G(s), base, k)) < 1e-6, `${a.r.cost[k]} ${k} due, ${was[k] - E.have(G(s), base, k)} taken`); check("ready, fuel", a.r.cost.fuel === sum(Object.entries(o.jobs), ([i, j]) => (q.lots[i].fuel ? 0 : j.fuel * plane(q.lots[i].t).rows[j.row].fuel)), `${a.r.cost.fuel} fuel`);
    if (a.r.fit && !o.one) { const by2 = new Map(); Object.entries(o.jobs).forEach(([i, j]) => { if (j.fit) by2.set(plane(q.lots[i].t).nat, (by2.get(plane(q.lots[i].t).nat) || 0) + j.fit); }); const hand = sum([...by2], ([nat, n]) => Math.ceil(n * PCT[Math.min(8, o.die - 1 + ({ de: 1, it: 2 }[nat] || 0) + (by.id === q.id ? 0 : 1))] - 1e-6)); check("ready, refit", hand === a.r.got, `${a.r.got} of ${a.r.fit} refitted, by hand ${hand}`, `die ${o.die}`); }
  }
  /* The parts pilot-air.js uses for one player's own book. */
  P.flyers = Object.assign({}, M, { driving, targets, after, ready, six, plane, kindOf, count, away, storm, city, wish, dust, arrive, post, leave, tidy, forward, transports, cargo, send, flight, aloft, home, move, refuge, keep, free, spies, roleOf, landing, HOME, FRONT, OFF, SEA });
  P.modules.push(M);
})(window.P);
