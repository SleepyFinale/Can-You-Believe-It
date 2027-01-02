/* Set-up, weather, stores, water, dumps, truck convoys and the railroad for both players. */
(function (P) {
  "use strict";
  const E = window.CNA, { REF, TRUCKS, SUPPLIES, sum, normHex, validHex } = E, act = P.act, M = { name: "base" }, G = (s) => P[s], hexOf = (g, u) => P.hexOf(g, u), spent = (u) => u.stage.own + u.stage.enemy;
  const RAIL = P.RAIL, HOME = { cw: "E3613", ax: "A4827" };
  P.HOME = HOME;
  const byHand = (s, title, change) => P.safe(title, () => { P[s] = E.commit(P[s], title, ["Entered by hand"], change); P.count("entered by hand"); }, s); P.byHand = byHand;

  /* ---------- set-up ---------- */
  /* Where the choices of the later set-ups go. Hexes with a minus are dummy dumps. */
  const PLAN = {
    "61": { land: { "61-4": ["A4830", "B5501", "A4827"], "61-7": ["E3613", "E3714"], "61-8": ["D3714"], "61-9": ["E1829", "E1830", "E1930"], "61-10": ["A1816", "A1716"], "61-11": ["A1716", "A1816"], "61-12": ["A2010", "A2109", "A2306", "A2703"] },
      pool: { "61-s2": ["B4004", "B5526", "B4921", "B5229", "A3729", "B5504", "A2021", "B5925", "-A3933", "A2629", "-B5501", "-B5407"], "61-s4": ["A1816", "A2010", "A2109", "-A2107", "-A2005"] },
      trucks: { "61-t0": ["C4807", "A4827", "B5925", "D3714"], "61-t1": ["E3613", "E1829"], "61-t3": ["Tripoli", "A1816", "A2010"] } },
    "62": { land: { "62-0": ["C4807", "C4707", "C4708"], "62-36": ["C4606", "C4706"], "62-41": ["B4432", "C4303", "C4102"], "62-42": ["C3618", "C3922"], "62-43": ["C4321"] },
      pool: { "62-s5": ["C3532", "C3419", "C3721", "D3705", "-D3710", "-C3829"], "62-s14": ["B4933", "B4432", "B5526", "-B4004", "-B4425"] },
      trucks: { "62-t0": ["C4131", "D3714", "C3029", "E3613"], "62-t2": ["A4827", "B5925", "B4921"], "62-t3": ["Tripoli"], "62-t4": ["A2703"], "62-t5": ["B5925"] } },
    "63": { land: { "63-14": ["E2403"], "63-15": ["E2403"], "63-16": ["E3002"], "63-17": ["E3002", "E3003", "E3102"], "63-24": ["D3133"], "63-33": ["D3133"], "63-41": ["D3328", "D3714", "D3320"], "63-42": ["D3714", "D3320", "C4807", "C4321", "D3328"] },
      pool: { "63-s0": ["E3003", "E2903", "E2703"], "63-s1": ["E3002", "E2805", "E2403", "E3007", "E3613", "-E3010", "-E2810", "-E3214", "-E2908", "-E2707"], "63-s3": ["D3320", "D3133", "D3032", "-D3517", "-D3411"], "63-s4": ["C4021", "B5526", "B5504", "A2629", "-C4326"] },
      trucks: { "63-t0": ["E3613", "E3002", "E2403", "E1829"], "63-t2": ["D3714", "C4807", "C4321", "A4827"] } } };
  /* A player may have placed part of it, so only what is left is handed out. */
  const some = (n) => Object.values(n).some((x) => x > 0), free = (s, x) => E.poolRest(G(s), x), left = (s, x) => E.supplyRest(G(s), x), shams = (s, x) => E.dummiesLeft(G(s), x);
  /** Part i of so many equal parts. */
  const slice = (n, keys, i, all) => Object.fromEntries(keys.map((k) => [k, Math.floor(n[k] / all) + (i < n[k] % all ? 1 : 0)]));
  /** Places for the dumps of a line: those planned, without the ones the player has filled, and no more real ones than the scenario has. */
  function spots(s, x, list) {
    const b = (G(s).setup || {}).dumps || {}, c = E.dumpCounters(G(s), x), had = c.ids.flatMap((k) => b[k] || []), used = new Set(had.map((d) => d.hex)), field = new Set(E.fieldList(G(s))); list = list.filter((h) => (h[0] !== "-" ? !E.strangeStock(G(s), h) : !field.has(h.slice(1)) && !E.strangeStock(G(s), h.slice(1)))); if (!had.length) return list;
    const room = Math.max(0, (c.real || 99) - new Set(had.filter((d) => !d.dummy).map((d) => d.hex)).size), real = list.filter((h) => h[0] !== "-" && !used.has(h)).slice(0, room), mine = [...new Set((b[x.id] || []).filter((d) => !d.dummy).map((d) => d.hex))];
    return [...(real.length ? real : mine), ...list.filter((h) => h[0] === "-" && !used.has(h.slice(1))).slice(0, shams(s, x))];
  }
  /** Where the parts of an entry go: the hexes in `want` in turn, then others near them that the scenario allows, each filled no further than its Stacking Points (59.2, 9.31, 9.25). Divisions come first and stay whole. */
  function lay(s, row, want, o = {}) {
    const g0 = G(s), parts = E.setupParts(row, o.split || []), spare = want.find((h) => !E.setupAllows(row, h)) || row.hexes[0]; if (!parts.length || !spare) return {};
    const a = E.placeRow(g0, row.id, { at: Object.fromEntries(parts.map((p) => [p.key, spare])), pick: o.pick, maybe: true, split: o.split }); if (a.blocked) return Object.fromEntries(parts.map((p) => [p.key, spare]));
    const g = E.enact(g0, a), unit = (p) => Object.values(g.units).find((u) => u.ref === p.key), now = new Map(), at = {}, whole = []; for (const u of Object.values(g0.units)) if (!u.parent && validHex(normHex(u.hex))) now.set(normHex(u.hex), [...(now.get(normHex(u.hex)) || []), u]); for (const [h, l] of now) if (l.some((u) => u.sp === 5)) whole.push(h);
    const wide = [...want]; for (const h of [...want, ...row.hexes]) { let ring = [h]; for (let k = 0; k < 4; k++) { ring = [...new Set(ring.flatMap((x) => E.map.near(x)))].filter((x) => !wide.includes(x)); wide.push(...ring); } } const open = [...new Set(wide)].filter((h) => E.map.land(h) && !E.setupAllows(row, h) && (!o.ok || o.ok(h)));
    const big = (u) => (u.hq && u.sp === 5 ? 1 : 0), list = parts.map((p) => [p, unit(p)]).filter((x) => x[1]).sort((x, y) => big(y[1]) - big(x[1]) || E.spOf(g, y[1]) - E.spOf(g, x[1]));
    for (const [p, u] of list) {
      const aa = u.cls === "anti_air" && !u.hq, sp = E.spOf(g, u), fit = (h) => { const l = now.get(h) || [], n = E.stackIn(g, h, [...l, u]); return (n <= REF.terrain[E.map.groundAt(h)].stack || n <= E.stackIn(g, h, l)) && E.looseIn(g, h, [...l, u]) <= 5 && !(o.apart && big(u) && whole.some((x) => P.dist(x, h) < o.apart)); };
      const free = aa && sp ? open.find((h) => fit(h) && E.stackIn(g, h, [...(now.get(h) || []), u]) === E.stackIn(g, h, now.get(h) || [])) : null, h = free || open.find(fit) || spare; at[p.key] = h; now.set(h, [...(now.get(h) || []), u]); if (big(u)) whole.push(h);
    }
    return at;
  }
  /** Set-up groups 61 to 63: the same steps as below, with the places from the table above. */
  function* later(s) {
    const S0 = E.setupOf(G(s)), id0 = S0.id, plan = PLAN[id0];
    yield; for (const r of E.setupLeft(G(s)).land) act(s, "set-up units", (g) => {
      const row = E.setupRows(g, S0.land).find((x) => x.id === r.id), now = new Set(Object.values(g.units).map((u) => u.ref)), pick = row.pick ? row.pick.from.filter((k) => !now.has(k)).slice(0, row.pick.n) : [];
      const where = E.needsHost(row) ? E.setupHosts(g).map((u) => u.id) : plan.land[r.id] || (row.hexes.length ? row.hexes : ["A4827"]);
      const heads = row.units.filter((u) => row.units.some((x) => x[1] === u[0])).map((u) => u[0]), split = (row.note || []).some((t) => /^Divide approximately/.test(t)) ? heads.filter((k) => /Div|div/.test(k)) : [], full = { ...row, units: [...row.units, ...pick.map((k) => [k, null]), ...(row.maybe ? [[row.maybe, null]] : [])] };
      const at = E.needsHost(row) || split.length ? Object.fromEntries(E.setupParts(full, split).map((p, i) => [p.key, where[i % where.length]])) : lay(s, full, where, { pick, apart: r.id === "61-12" ? 2 : 0 }); return E.placeRow(g, r.id, { at, pick, maybe: true, split }); });
    { const near = { "61cw": ["C4807", "D3714", "E3613"], "61ax": ["A2010"], "62cw": ["C1014", "E3613", "D3714"], "62ax": ["A4827", "B5925", "C4807"], "63cw": ["E3212", "E3613", "E1829"], "63ax": ["D3714", "C4807", "C4321", "B5925"] }[id0 + s] || [], all = [];
      for (const c of near) for (let r = [c], seen = new Set(r), k = 0; k < 5; k++) { all.push(...r); r = [...new Set(r.flatMap((h) => E.map.near(h)))].filter((h) => !seen.has(h)); r.forEach((h) => seen.add(h)); }
      /* 63.33 bases planes at Jebel Hamzi, Idku and Dekheila, and lists no field there. They are the first of those we may put anywhere. */
      const named = id0 === "63" && s === "cw" ? { airfield: ["E2024", "E3817"], strip: ["E3512"] } : {};
      for (const x of E.sitesLeft(G(s))) { yield; let left = x.left; const first = named[x.type] || [], usual = [...new Set(all)].filter((h) => !first.includes(h)), list = x.type === "airfield" && first.length ? [...usual.slice(0, 6), ...first, ...usual.slice(6)] : [...first, ...usual]; for (const h of list) { if (!left) break; const boat = x.box === "boat"; if (boat ? !E.map.coastal(h) : !P.near(h).length || !E.map.land(h)) continue; if (id0 === "63" && s === "cw" && !(h[0] === "E" && P.dist(h, "D3133") > 6)) continue; const a = E.placeSite(G(s), { type: x.type, hex: h }); if (!a.blocked && a.legal) { act(s, "set-up site", () => a); left--; } } if (left) P.note("due", "set-up sites", `${x.type}: ${left} left`); }
      for (const x of E.setupRows(G(s), S0.supply)) if (x.kind === "per_facility") { const all1 = E.fixedDumps(G(s), x), mine = (d) => E.strangeStock(G(s), d.hex), l = all1.filter((d) => !mine(d)), typed = all1.filter(mine); if (typed.length) { act(s, "supplies entered by hand", (g) => E.placeDumps(g, x.id, typed, { have: true })); if (P.solo) P.left(`These hexes already held supplies you entered, so nothing was added there: ${typed.map((d) => d.hex).join(", ")}. The scenario gives each ${E.stockText(x.n)}.`); } if (l.length) act(s, "set-up dumps", (g) => E.placeDumps(g, x.id, l)); } }
    const fields = E.fieldList(G(s)).filter((h) => !(id0 === "62" && h === "C4807"));
    for (const x of E.setupRows(G(s), S0.trucks)) {
      if (x.use === "line") { const it = Object.values(G(s).units).filter((u) => u.nat === "Italian" && E.isCombat(u) && u.cls !== "tank"), rest = free(s, x), shares = it.map((_, i) => slice(rest, TRUCKS, i, it.length)); it.forEach((u, i) => { const n = shares[i]; if (some(n)) act(s, "set-up trucks", (g) => E.handOut(g, { id: x.id, to: u.id, trucks: n })); }); continue; }
      const rest = free(s, x), places = x.use === "air" ? fields.slice(0, 4) : plan.trucks[x.id] || x.hexes, all = Math.max(places.length, Math.ceil((rest.light + rest.medium + rest.heavy) / 40)); if (!some(rest)) continue; if (!places.length) { P.note("due", "set-up trucks", `no place for ${x.id}`); continue; }
      yield; for (let i = 0; i < all; i++) if (some(slice(rest, TRUCKS, i, all))) act(s, "set-up trucks", (g) => E.handOut(g, { id: x.id, to: places[i % places.length], trucks: slice(rest, TRUCKS, i, all) }));
    }
    for (const x of E.setupLeft(G(s)).supply.filter((y) => y.kind !== "per_facility")) { const plans = x.kind === "air_pool" ? fields.slice(0, 5) : plan.pool[x.id], l = plans && spots(s, x, plans), rest = left(s, x); if (!l) { P.note("due", "set-up dumps", `no plan for ${x.id} ${x.kind}`); continue; } const real = l.filter((h) => h[0] !== "-");
      act(s, "set-up dumps", (g) => E.placeDumps(g, x.id, [...(some(rest) ? real : []).map((hex, i) => ({ hex, ...slice(rest, SUPPLIES, i, real.length) })), ...l.filter((h) => h[0] === "-").map((h) => ({ hex: h.slice(1), dummy: true }))])); }
  }
  function* placing(s) {
    const cw = s === "cw"; act(s, "set-up", (g) => E.setAll(g), { quiet: !!P.solo }); if (E.blankUnits(G(s)).length) act(s, "missing ratings", (g) => E.standIn(g));
    if (E.setupOf(G(s)).id !== "60") yield* later(s); else {
    const spot = (r) => (r.hexes.length ? (r.hexes.includes("E1829") ? ["E1829", "E1830", "E1930", "E1931", "E1730"] : r.hexes) : r.maps === "AB" ? ["B5925", "A4827"] : r.maps === "ABC" ? ["C4807"] : ["D3714", "E3613"]);
    for (const r of E.setupLeft(G(s)).land) if (r.units.length || r.pick) act(s, "set-up units", (g) => { const row = E.setupRows(g, REF.setup["60"].land).find((x) => x.id === r.id); return E.placeRow(g, r.id, { at: lay(s, row, spot(r), { ok: r.maps === "DE" ? (h) => P.dist(h, "C4218") > 5 && E.map.groundAt(h) !== "depression" : null }), pick: r.pick ? r.pick.from.filter((k) => !Object.values(g.units).some((u) => u.ref === k)).slice(0, r.pick.n) : [] }); });
    const fields = E.fieldList(G(s)), hand = (id, to, trucks) => act(s, "set-up trucks", (g) => E.handOut(g, { id, to, trucks }));
    const spread = (id, places, n) => { const rest = free(s, REF.setup["60"].trucks.find((y) => y.id === id)); for (let i = 0; i < n; i++) { const t = slice(rest, TRUCKS, i, n); if (some(t)) hand(id, places[i % places.length], t); } };
    if (cw) { spread("60-t3", ["E1829"], 2); spread("60-t4", ["E3613"], 1); spread("60-t5", ["D3714"], 3); spread("60-t6", fields.slice(0, 3), Math.min(3, fields.length)); }
    else { spread("60-t0", ["Tripoli"], 5); spread("60-t1", ["C4807", "C4321", "A4827"], 6); spread("60-t2", fields.slice(0, 3), Math.min(3, fields.length)); }
    const line = (id) => REF.setup["60"].supply.find((x) => x.id === id), taken = (h) => Object.values((G(s).setup || {}).dumps || {}).some((l) => l.some((d) => d.hex === h)), dummy = (hex) => ({ hex, dummy: true });
    const full = (id, hex) => { const had = (((G(s).setup || {}).dumps || {})[id] || []).find((d) => !d.dummy); return { hex: had ? had.hex : hex, ...left(s, line(id)) }; }, put = (id, list) => { const l = list.filter((d) => (d.dummy ? !taken(d.hex) : some(left(s, line(id))))), n = shams(s, line(id)), go = [...l.filter((d) => !d.dummy), ...l.filter((d) => d.dummy).slice(0, n)]; if (go.length) act(s, "set-up dumps", (g) => E.placeDumps(g, id, go)); };
    const pool = (id) => { const rest = left(s, line(id)), clean = fields.filter((h) => !E.strangeStock(G(s), h)), f = (clean.length ? clean : fields).slice(0, 5); put(id, f.map((hex, i) => ({ hex, ...slice(rest, SUPPLIES, i, f.length) }))); };
    if (cw) { put("60-s12", [full("60-s12", "D3705"), dummy("D3710")]); pool("60-s13"); } else { put("60-s6", [full("60-s6", "C4310")]); put("60-s7", [full("60-s7", "C4316")]); put("60-s8", [dummy("C4312"), dummy("C4314")]); pool("60-s9"); }
    }
    /* Trucks start full (59.45): units take water, ammunition and fuel, convoys mostly water and stores. Men who ride are not left walking. */
    { const g = G(s), used = (u) => P.solo && (u.stage.own > 0 || u.stage.enemy > 0 || u.stage.moved || u.stage.moveCp > 0 || u.stage.cargoCap != null || g.log.some((e) => [e.title, ...e.lines].some((l) => l.startsWith(`${u.name} unloads`) || l.startsWith(`${u.name} loads`)))), spare = (u) => E.truckTotal(u) > 0 && SUPPLIES.every((k) => !u.cargo[k]) && !used(u), own = Object.values(g.units).filter(spare), rides = (u) => E.formation(g, [E.topOf(g, u).id]).members.some(E.rides), conv = own.filter((u) => u.cls === "convoy"), rest = own.filter((u) => u.cls !== "convoy" && !rides(u));
      for (const [i, u] of conv.entries()) { act(s, "set-up loads", (x) => E.loadTrucks(x, [u.id], i % 3 === 2 ? { light: "fuel", medium: "water", heavy: "ammo" } : { light: "fuel", medium: i % 3 ? "stores" : "water", heavy: i % 3 ? "water" : "stores" })); yield; } const purse = new Map(), wants = (t) => { if (!purse.has(t.id)) { const l = E.membersOf(G(s), t.id), plain = (m) => ({ ...m, stage: E.emptyStage(), flags: E.emptyFlags() }); purse.set(t.id, { ammo: [0, 1.6 * sum(l, E.oneFire), 1.15], water: [0, 2.5 * sum(l, (m) => sum(E.waterFor(plain(m), false, G(s).rulings), (y) => y.n)), 1.05], stores: [0, 6 * sum(l, E.toeOf), 1], fuel: [0, 0.5 * sum(l, (m) => E.tankCapacity(m, G(s).rulings)), 0.6] }); } return purse.get(t.id); };
      /* Every formation shares its trucks out by what it still lacks: ammunition to fire twice, water for some days, then stores and fuel. */
      for (const u of rest.sort((x, y) => E.truckTotal(y) - E.truckTotal(x))) { yield; const w = wants(E.topOf(G(s), u)), what = {}; for (const t of [...TRUCKS].reverse()) { if (!(u.trucks[t] > 0)) continue; const k = SUPPLIES.filter((y) => w[y][1] > 0).sort((p, q) => w[q][2] * (1 - w[q][0] / w[q][1]) - w[p][2] * (1 - w[p][0] / w[p][1]))[0] || "stores"; what[t] = k; w[k][0] += u.trucks[t] * REF.trucks[t].cap[k]; } const a = E.loadTrucks(G(s), [u.id], what); if (!a.issues.some((i) => i.level === "cost")) act(s, "set-up loads", () => a); }
      for (const t of Object.values(G(s).units).filter((u) => !u.parent && u.cls !== "convoy")) { yield; const list = E.membersOf(G(s), t.id), has = (k) => sum(list, (u) => u.cargo[k]); if (has("water") >= 60) continue;      // riders: one truck size carries water, even if some men must walk
        const empty = list.filter(spare).sort((a, b) => E.truckTotal(b) - E.truckTotal(a)); for (const u of empty.slice(0, 2)) act(s, "set-up loads", (x) => E.loadTrucks(x, [u.id], u.trucks.light && u.trucks.medium ? { light: "water", medium: has("stores") >= 20 ? "" : "stores" } : { light: "water", medium: "water", heavy: "water" })); } }
    if (!P.solo || !E.railRecorded(G(s))) act(s, "record the railroad", (g) => E.setLine(g, { at: 0, text: RAIL.join(" ") })); if (!cw && (!P.solo || !E.railBook(G(s)).foe.length)) act(s, "who holds the railroad", (g) => E.setHolder(g, { all: true, foe: true }));
    P[s] = E.setGuide(P[s], { air: true, sea: true });
    if (E.setupLeft(G(s)).land.length) P.note("due", "set-up", `Not placed: ${E.setupLeft(G(s)).land.map((r) => r.id).join(", ")}`);
  }
  M.setup = (s) => { P.run(placing(s)); };

  /* ---------- stores, weather, water ---------- */
  M.both = ["weather"];
  /** Hexes with units, and what they hold. */
  P.camps = (s) => { const g = G(s), m = new Map(); for (const u of Object.values(g.units)) { const h = hexOf(g, u); if (validHex(h)) { if (!m.has(h)) m.set(h, []); m.get(h).push(u); } } return m; };
  M.turn = (s) => {
    const g = G(s); if (g.ops !== 1) return;
    feed(s); act(s, "weekly stores", (x) => E.storesWeek(x), { quiet: false });
  };
  M.weather = () => {
    const g = P.cw, season = REF.seasons.find((x) => x.gts.some(([a, b]) => g.gt >= a && g.gt <= b)), r = P.d66(), kind = ["normal", "hot", "sandstorm", "rainstorm"].find((k) => season[k] && r >= season[k][0] && r <= season[k][1]) || "normal";
    const maps = kind === "sandstorm" || kind === "rainstorm" ? REF.campaign.storm[P.d6()] : []; P.count(`weather ${kind}`);
    const ini = E.initiative(g.gt, { rommel: !!P.ax.rommel, german: Object.values(P.ax.units).some((u) => u.nat === "German") }); if (g.ops === 1) { let a, b; do { a = P.d6() + P.d6() * 0 + ini.cw; b = P.d6() + ini.ax; } while (a === b); P.ref.wins = a > b ? "cw" : "ax"; }
    P.ref.first = P.ref.wins;
    for (const s of P.SIDES) { act(s, "weather", (x) => E.setWeather(x, { kind, maps })); P[s] = E.setGuide(P[s], { firsts: { [E.stageKey(P[s])]: P.ref.first === s ? "us" : "them" } }); }
  };
  const isTop = (g, u) => !u.parent || !g.units[u.parent];
  /** Draw water at a well where our units stand. */
  function wells(s) {
    for (const [h, list] of P.camps(s)) {
      const p = E.placeAt(G(s), h); if (!["village", "bir"].includes(p.kind) || E.piped(G(s), h)) continue;
      const need = 3 * sum(list, (u) => (u.cls === "convoy" ? 0 : sum(E.waterFor(u, true, G(s).rulings), (x) => x.n))) + 100; const crew = list.filter((u) => u.cls !== "convoy" && !u.rp && isTop(G(s), u) && !spent(u) && !u.flags.working);
      if (p.well === "poisoned") { const u = crew[0]; if (u) act(s, "sweeten a well", (g) => E.wellAction(g, { id: u.id, hex: h, what: "sweeten", die: P.d6() }), { quiet: true }); continue; }
      if (p.well !== "ok") continue;
      for (const u of crew.slice(0, 3)) { if (E.have(G(s), h, "water") >= need || E.placeAt(G(s), h).well !== "ok") break; act(s, "draw water", (g) => E.wellAction(g, { id: u.id, hex: h, what: "draw", free: true, die: P.d6(), second: P.d6() })); }
    }
  }
  /** Fill tanks and First Line trucks at every dump: some ammunition, the rest water, stores and fuel. */
  function share(s) {
    for (const [h, list] of P.camps(s)) {
      const g = G(s), can = E.canLoad(g, h).filter((u) => !spent(u) && !u.rp); if (!can.length) continue; const st = (k) => E.have(g, h, k); if (!SUPPLIES.some((k) => st(k) > 0)) continue;
      const want = {}; for (const u of can) { const n = E.truckTotal(u); if (!n || u.cls === "squad") continue; const walkers = E.formation(g, [E.topOf(g, u).id]).members.some(E.rides); if (walkers || E.truckLoad(u.cargo, u.trucks) > 0.6) continue;
        const room = (k) => sum(TRUCKS, (t) => u.trucks[t] * REF.trucks[t].cap[k]); want[u.id] = Object.fromEntries(Object.entries({ ammo: 0.35, fuel: 0.15, stores: 0.15, water: 0.3 }).map(([k, x]) => [k, (u.cargo[k] || 0) + Math.min(Math.max(0, st(k)), Math.floor(room(k) * x * (1 - E.truckLoad(u.cargo, u.trucks))))])); }
      const a = E.distribute(g, { hex: h, tanks: true, want }); if (!a.blocked) act(s, "share out supplies", () => a);
    }
  }
  /** Prisoners eat first; the player names the nearest dump that has stores (28.15). */
  function feed(s) { const g = G(s), eats = (p) => Math.ceil((p.prisoners || 0) / 5) + 2 * (p.guards || 0), hungry = Object.entries(g.places).filter(([h, p]) => eats(p) > 0 && E.have(g, p.feed || h, "stores") < eats(p)); for (const [h, p] of hungry) { const n = eats(p), from = Object.keys(g.stocks).filter((x) => E.isDump(G(s), x) && E.have(G(s), x, "stores") >= n).sort((a, b) => P.dist(a, h) - P.dist(b, h))[0]; if (from) byHand(s, "Prisoners fed from another dump", (x) => { x.places[h].feed = from; }); else P.count("no stores anywhere for prisoners"); } }
  M.organize = (s) => { wells(s); share(s); feed(s); act(s, "water", (g) => E.waterStage(g)); };
  /** Last thing in the stage: vehicles that spent CP outside the planner still need water. */
  M.close = (s) => { const w = E.waterStage(G(s)); if (w.hexes.length || w.feed.length) act(s, "water, second time", (g) => E.waterStage(g)); };

  /* ---------- truck convoys ---------- */
  /** Convoys go to the road and to camps up to 9 hexes from it. */
  const far = {}, reach = (h) => P.at(h) >= 0 || (far[h] = far[h] == null ? Math.min(...P.road.map((x) => P.dist(h, x))) : far[h]) <= 9;
  /** What each forward hex lacks for the next Game-Turn: { hex: {ammo, fuel, stores, water} }. */
  function wants(s) {
    const g = G(s), out = [], place = (P.ref.front || {})[s], front = place ? P.at(place) : -1, f = E.forecast(g);
    for (const r of f) {
      if (!r.units || E.endless(g, r.hex) || !reach(r.hex)) continue; const near = (front >= 0 && P.dist(r.hex, place) < 14) || r.hex === "A2802", cap = E.capacity(g, r.hex) || { ammo: 1e6, fuel: 1e6, stores: 1e6, water: 1e6 }, k = near ? 3 : 2;
      const goal = { stores: r.stores.have === Infinity ? 0 : k * r.stores.need, water: r.water.have === Infinity ? 0 : 3 * r.water.all, fuel: (near ? 3 : 0.5) * r.fuel.full, ammo: near ? 60 * Math.min(12, r.units) : 60 }, have = { stores: r.stores.have, water: r.water.have, fuel: r.fuel.have, ammo: r.ammo }, lack = {};
      { const idle = (P.camps(s).get(r.hex) || []).filter((u) => u.cls === "convoy" && u.fuel + u.cargo.fuel < 8 * E.truckTotal(u)); goal.fuel += 12 * sum(idle, E.truckTotal); goal.water += 4 * sum(idle, E.truckTotal); } for (const x of SUPPLIES) { const held = Number((g.stocks[r.hex] || {})[x]) || 0; lack[x] = Math.max(0, Math.min(Math.ceil(goal[x] - have[x]), cap[x] - held)); }
      if (SUPPLIES.some((x) => lack[x] > 20)) out.push({ hex: r.hex, lack, near, short: Math.max(...["stores", "water", "fuel"].map((x) => (goal[x] ? lack[x] / goal[x] : 0))) + (near ? 1 : 0) });
    }
    return out.sort((a, b) => b.short - a.short);
  }
  const base = (g, h) => E.placeAt(g, h).dump === "real" || E.endless(g, h);
  /** As much of the list as the trucks still hold, water and fuel first, in shares that leave room for the rest. */
  function loadFor(g, u, hex, lack) {
    const take = E.noStock(), fits = (t) => E.truckLoad(Object.fromEntries(SUPPLIES.map((k) => [k, (u.cargo[k] || 0) + t[k]])), u.trucks) <= 1;
    for (const k of ["water", "fuel", "stores", "ammo"]) { let lo = 0, hi = Math.floor(Math.max(0, Math.min(lack[k] - (["water", "fuel"].includes(k) ? Math.min(u.cargo[k] || 0, reserve(u)[k]) : 0), E.have(g, hex, k)))); if (fits({ ...take, [k]: hi })) lo = hi; else while (hi - lo > 1) { const m = Math.floor((lo + hi) / 2); if (fits({ ...take, [k]: m })) lo = m; else hi = m; } take[k] = lo; }
    return take;
  }
  P.haulers = (s) => Object.values(G(s).units).filter((u) => u.cls === "convoy" && !u.trip && !(P.ref.carts || []).includes(u.id) && validHex(hexOf(G(s), u)) && E.truckTotal(u) >= 1);
  const reserve = (u) => ({ water: 5 * E.truckTotal(u), fuel: 20 * E.truckTotal(u) });
  function unload(s, id, hex) {
    const g = G(s), u = g.units[id], cap = E.capacity(g, hex), amounts = E.noStock(); for (const k of SUPPLIES) { const held = (Number((g.stocks[hex] || {})[k]) || 0) + E.landedOf(g, hex, k), keep = k === "water" || k === "fuel" ? reserve(u)[k] : 0; amounts[k] = Math.floor(Math.max(0, Math.min((u.cargo[k] || 0) - keep, cap ? cap[k] - held : 1e9))); }
    return SUPPLIES.some((k) => amounts[k] > 0) ? act(s, "convoy unloads", (x) => E.transfer(x, { id, hex, dir: "unload", amounts })) : null;
  }
  /** Small convoys in one hex join into one of up to 40 Truck Points. */
  function merge(s) {
    const by = new Map(); for (const c of P.haulers(s)) if (!spent(c) && !c.stage.moveCp) { const k = `${hexOf(G(s), c)}|${c.nat || ""}`; by.set(k, [...(by.get(k) || []), c.id]); } let n = 0;
    for (const ids of by.values()) for (let i = 0, to = ids[0]; i < ids.length && n < 25; i++) { const a = G(s).units[ids[i]], b = G(s).units[to]; if (!a || !b || a === b) continue; if (E.truckTotal(a) + E.truckTotal(b) > 40) { to = a.id; continue; } if (act(s, "convoys join", (g) => E.reassign(g, { from: a.id, to: b.id, trucks: { ...a.trucks }, cargo: { ...a.cargo } }))) n++; }
  }
  M.trucks = (s) => {
    merge(s);
    const list = wants(s); for (const w of list) if (!base(G(s), w.hex) && !P.zoc(s).zoc.has(w.hex) && E.have(G(s), w.hex, "stores") + sum((P.camps(s).get(w.hex) || []).filter((x) => x.cls !== "convoy"), (x) => x.cargo.stores) >= 20) { const u = (P.camps(s).get(w.hex) || []).find((x) => x.cls !== "convoy" && !x.rp && E.toeOf(x) >= 1 && spent(x) + 3 <= (E.workCpa(G(s), x.id) || 0) && E.isCombat(x) && isTop(G(s), x)); if (u) act(s, "build a dump", (g) => E.buildDump(g, { id: u.id, hex: w.hex }), { quiet: true }); }
    const bar = P.zoc(s), open = (a, b) => a === b || !P.way(a, b).some(([h]) => bar.zoc.has(h) || bar.hold.has(h)), route = (P.ref.route = P.ref.route || {});
    const todo = wants(s).map((w) => (base(G(s), w.hex) ? w : { ...w, lack: { ammo: 0, fuel: 0, water: 0, stores: Math.max(0, 40 - E.have(G(s), w.hex, "stores")) } })).filter((w) => !bar.zoc.has(w.hex) && SUPPLIES.some((k) => w.lack[k] > 10)), sources = Object.keys(G(s).stocks).concat(s === "cw" ? [HOME.cw] : []).filter((h, i, a) => a.indexOf(h) === i && reach(h) && base(G(s), h) && !bar.zoc.has(h));
    const value = (w, from) => w.short * 20 - P.dist(from, w.hex), needy = (w) => SUPPLIES.some((k) => w.lack[k] > 10), cut = (w, c) => { for (const k of SUPPLIES) w.lack[k] = Math.max(0, w.lack[k] - (c[k] || 0)); };
    for (const c of P.haulers(s)) { const w = todo.find((x) => x.hex === route[s + c.id]); if (w && SUPPLIES.some((k) => c.cargo[k] > 0)) cut(w, c.cargo); }                 // what is already on its way
    for (const c of P.haulers(s)) {
      const id = c.id, u = () => G(s).units[id], here = () => hexOf(G(s), u()), need = reserve(c); if (spent(u())) continue; const load = () => sum(SUPPLIES, (k) => Math.max(0, u().cargo[k] - (need[k] || 0)) > 0 ? 1 : 0), cp = (keep = 0) => Math.max(0, (E.workCpa(G(s), id) || 0) - spent(u()) - keep), go = (to, keep) => here() === to || (P.march(s, "convoy drives", [id], to, { convoy: true, quiet: true, cp: cp(keep) }), here() === to);
      if (!load()) {
        const list = todo.filter((w) => needy(w) && open(here(), w.hex)).sort((a, b) => value(b, here()) - value(a, here())); let w = null, src = null;
        for (const x of list.slice(0, 6)) { const spare = (h) => (E.endless(G(s), h) ? 1e6 : h === x.hex || todo.some((y) => y.hex === h && y.near) ? 0 : sum(SUPPLIES, (k) => Math.min(x.lack[k], E.have(G(s), h, k)) / REF.trucks.medium.cap[k])); src = sources.filter((h) => spare(h) >= 3 && open(here(), h) && open(h, x.hex)).sort((a, b) => P.dist(a, here()) + P.dist(a, x.hex) - P.dist(b, here()) - P.dist(b, x.hex))[0]; if (src) { w = x; break; } }
        if (!w) { P.count("convoy has nothing to fetch"); continue; } if (!go(src, 2)) continue;
        const own = { ...w.lack, water: w.lack.water + need.water, fuel: w.lack.fuel + need.fuel }, amounts = loadFor(G(s), u(), src, own); if (!SUPPLIES.some((k) => amounts[k] > 0)) continue; if (!E.transfer(G(s), { id, hex: src, dir: "load", amounts }).legal) { P.count("a convoy may not load any more this stage"); continue; } if (!act(s, "convoy loads", (g) => E.transfer(g, { id, hex: src, dir: "load", amounts }))) continue; cut(w, amounts); route[s + id] = w.hex;
      }
      let to = route[s + id]; if (!to || !open(here(), to) || !(P.camps(s).get(to) || []).some((x) => x.cls !== "convoy")) { const w = todo.filter((x) => open(here(), x.hex)).sort((a, b) => value(b, here()) - value(a, here()))[0], b = sources.filter((h) => open(here(), h)).sort((x, y) => P.dist(x, here()) - P.dist(y, here()))[0]; to = w ? w.hex : b; if (!to) { P.count("convoy is cut off"); continue; } route[s + id] = to; if (w) cut(w, u().cargo); }
      if (go(to, 2)) unload(s, id, to); else if (!u().stage.moveCp) P.count(`convoy stuck: ${stuck(s, id, to)}`);
    }
  };
  function stuck(s, id, to) { const g = G(s), w = P.way(hexOf(g, g.units[id]), to), r = w.length && E.planMove(g, { ...E.newPlan([id]), steps: P.steps([w[0]], P.zoc(s)) }), i = r && r.issues.find((x) => x.level === "illegal"); return i ? i.text.replace(/[\d.,]+/g, "#").replace(/Convoy #/g, "it").slice(0, 60) : "CP"; }
  /* ---------- the railroad ---------- */
  M.rail = (s) => {
    const g = G(s); if (s !== "cw" || !RAIL.length) return; const net = E.railNet(g); let end = ""; for (const h of [...RAIL].reverse()) { if (net.foe.has(h) || net.cut.has(h) || E.worksAt(g, h).rail === "cut") break; if (base(g, h)) end = h; } if (!end || end === HOME.cw) return;
    const due = E.railDue(g); if (due && due.left <= 2) { act(s, "close the railroad", (x) => E.closeRail(x)); return; }
    if (((g.supply || {}).closed || {})[E.monthOf(g.gt)] === E.stageKey(g)) return; const cap = E.capacity(g, end) || {}, has = (k) => E.have(g, end, k), k = ["ammo", "fuel", "stores"].map((x) => [x, has(x) / { ammo: 1500, fuel: 8000, stores: 3000 }[x]]).sort((a, b) => a[1] - b[1])[0];
    if (k[1] >= 0.95) return; const most = { ammo: 375, fuel: 12000, stores: 1500 }[k[0]], n = Math.floor(Math.min(most, (cap[k[0]] || 1e9) - has(k[0]))); if (n > 0) act(s, "supplies by rail", (x) => E.railMove(x, { from: HOME.cw, to: end, s: k[0], n, dir: "west" }));
  };
  Object.assign(M, { placing, wells, share, feed, merge, unload, loadFor, reserve, wants });
  P.base = M; P.modules.push(M);
})(window.P);
