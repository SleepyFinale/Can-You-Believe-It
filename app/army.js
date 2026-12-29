/* The whole army at a glance: one row for each unit, supplies shared out in a hex at once, and how long everything lasts. */
(function (root) {
  "use strict";
  const E = root.CNA, { REF, sum, fmt, normHex, validHex, topOf, have, SUPPLIES } = E;
  const rulesOf = (g) => ({ ...E.defaultRulings(), ...g.rulings }), hexOf = (g, u) => normHex(topOf(g, u).hex), spent = (u) => u.stage.own + u.stage.enemy, NAMES = E.supplyNames;
  const some = (n, one) => `${fmt(n)} ${one}${n === 1 ? "" : "s"}`;

  /* ---------- the table ---------- */
  function rows(game) {
    const rules = rulesOf(game), cpa = new Map(); for (const t of Object.values(game.units).filter((u) => !u.parent || !game.units[u.parent])) for (const m of E.inPlace(game, t.id)) cpa.set(m.u.id, m.p.cpa);
    return Object.values(game.units).map((u) => {
      const top = topOf(game, u), hex = hexOf(game, u), cap = E.tankCapacity(u, rules), convoy = u.cls === "convoy", load = E.loadOf(u), used = spent(u);
      const state = [u.flags.noWater ? "no water" : "", u.short > 0 ? `${u.short} without stores` : "", u.stage.reserve ? `Reserve ${u.stage.reserve}` : "", { contact: "in contact", engaged: "Engaged" }[u.stage.contact] || "", u.stage.pin ? "pinned" : "", u.stage.train ? "training" : u.flags.working ? "at work" : "", u.flags.rail ? "by rail" : "", u.rp ? "Replacement Points" : "", u.trip ? `travelling, ${u.trip.done} of ${u.trip.need}` : ""].filter(Boolean);
      return { id: u.id, name: u.name, cls: u.cls, hq: u.hq, hex: hex || u.camp || "", on: validHex(hex), top: top.id === u.id ? "" : top.name, toe: E.toeOf(u), max: u.max > 0 ? u.max : null, pct: u.max > 0 ? E.toeOf(u) / u.max : null, cp: used, cpa: cpa.get(u.id) == null ? null : cpa.get(u.id), coh: u.coh, rests: u.coh < 0 ? E.restsNeeded(u.coh) : 0, fuel: u.fuel || 0, cap, trucks: E.truckTotal(u), load: Number.isFinite(load) ? load : 1, cargo: SUPPLIES.filter((s) => u.cargo[s] > 0).map((s) => `${fmt(u.cargo[s])} ${NAMES[s]}`).join(", "), state, convoy };
    });
  }
  const FILTERS = [["", "Everyone"], ["idle", "No CP spent"], ["left", "CP left"], ["weak", "Under full strength"], ["half", "Under half strength"], ["dry", "Tanks not full"], ["low", "Cohesion below 0"], ["trouble", "Short of stores or water"], ["trucks", "With trucks"], ["off", "Off the map"]];
  const FITS = { "": () => true, idle: (r) => !r.cp && r.on, left: (r) => r.cpa > 0 && r.cp < r.cpa && r.on, weak: (r) => r.pct != null && r.pct < 1, half: (r) => r.pct != null && r.pct < 0.5, dry: (r) => r.cap > 0 && r.fuel < r.cap - 1e-9, low: (r) => r.coh < 0, trouble: (r) => r.state.some((x) => /water|stores/.test(x)), trucks: (r) => r.trucks > 0, off: (r) => !r.on };
  const SORTS = { hex: (r) => r.hex || "~", name: (r) => r.name.toLowerCase(), pct: (r) => r.pct, cp: (r) => (r.cpa == null ? null : r.cpa - r.cp), coh: (r) => r.coh, fuel: (r) => (r.cap ? r.fuel / r.cap : null), trucks: (r) => r.trucks };
  /** Rows that fit the words, filter and map, in order. What is not known goes last either way. */
  function armyRows(game, { q = "", filter = "", map = "", sort = "hex", down = false, ids = null } = {}) {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean), key = SORTS[sort] || SORTS.hex;
    const list = rows(game).filter((r) => (!ids || ids.includes(r.id)) && (FITS[filter] || FITS[""])(r) && (!map || r.hex[0] === map && r.on) && words.every((w) => `${r.name} ${r.hex} ${r.top} ${r.cls} ${r.state.join(" ")}`.toLowerCase().includes(w)));
    return list.sort((a, b) => { const x = key(a), y = key(b); if (x == null || y == null) return (x == null) - (y == null) || a.name.localeCompare(b.name); return (x < y ? -1 : x > y ? 1 : 0) * (down ? -1 : 1) || a.name.localeCompare(b.name); });
  }

  /* ---------- supplies for a whole hex (V.C.6: 49.14, 49.16, 53.24) ---------- */
  const canLoad = (game, hex) => Object.values(game.units).filter((u) => hexOf(game, u) === hex && u.cls !== "convoy" && (E.tankCapacity(u, rulesOf(game)) > 0 || E.truckTotal(u) > 0)).sort((a, b) => a.name.localeCompare(b.name));
  /** `want` holds the cargo each unit should end up with, by unit id; `tanks` fills every tank first. Rows are served in the order of `order`. */
  function distribute(game, { hex, tanks, want = {}, order = null, keep }) {
    const [issues, add] = E.issueList(), rules = rulesOf(game), h = normHex(hex), units = canLoad(game, h), list = order ? [...order.map((id) => units.find((u) => u.id === id)).filter(Boolean), ...units.filter((u) => !order.includes(u.id))] : units, out = [];
    if (!validHex(h)) add("stop", "Choose a hex."); else if (!units.length) add("stop", "Nobody there has tanks or trucks.");
    let g = E.clone({ ...game, log: [] }); const need = {}, short = {}, drew = { fuel: 0, tanks: 0 };
    const said = new Set(), say = (i, name) => { const t = /^(The trucks of|.* has no trucks)/.test(i.text) || i.text.includes(name) ? i.text : `${name}: ${i.text}`; if (!said.has(t)) { said.add(t); add(i.level === "stop" ? "illegal" : i.level, t, i.cite); } };
    if (tanks) for (const u of list) { const x = g.units[u.id], room = Math.max(0, E.tankCapacity(x, rules) - (x.fuel || 0)); if (room <= 1e-9) continue; const got = Math.min(room, have(g, h, "fuel")); drew.tanks += room; if (got < room - 1e-9) short.fuel = (short.fuel || 0) + room - got; if (got > 0) { E.takeStock(g, h, "fuel", got); x.fuel = (x.fuel || 0) + got; drew.fuel += got; out.push(`${u.name}: ${fmt(got)} fuel into its tanks${got < room - 1e-9 ? `, ${fmt(room - got)} short` : ""}`); } }
    const step = (u, dir, amounts) => { const a = E.transfer(g, { id: u.id, hex: h, dir, amounts, free: true }); for (const i of a.issues) if (i.level !== "cost") say(i, u.name); if (a.blocked) return false; const n = E.clone(g); a.change(n); g = n; return true; };
    const targets = list.filter((u) => want[u.id]);
    for (const u of targets) { const back = Object.fromEntries(SUPPLIES.map((s) => [s, Math.max(0, (u.cargo[s] || 0) - (Number(want[u.id][s]) || 0))])); if (sum(Object.values(back), (x) => x) > 0 && step(u, "unload", back)) out.push(`${u.name}: unloaded ${SUPPLIES.filter((s) => back[s]).map((s) => `${fmt(back[s])} ${NAMES[s]}`).join(", ")}`); }
    for (const u of targets) {
      const more = Object.fromEntries(SUPPLIES.map((s) => [s, Math.max(0, (Number(want[u.id][s]) || 0) - (g.units[u.id].cargo[s] || 0))])), take = {}; for (const s of SUPPLIES) { need[s] = (need[s] || 0) + more[s]; take[s] = Math.min(more[s], have(g, h, s)); if (take[s] < more[s] - 1e-9) short[s] = (short[s] || 0) + more[s] - take[s]; }
      if (sum(Object.values(take), (x) => x) > 0 && step(u, "load", take)) out.push(`${u.name}: loaded ${SUPPLIES.filter((s) => take[s]).map((s) => `${fmt(take[s])} ${NAMES[s]}`).join(", ")}`);
    }
    const lack = SUPPLIES.filter((s) => short[s] > 1e-9); if (lack.length) add("cost", `Not enough there: ${lack.map((s) => `${fmt(short[s])} ${NAMES[s]}`).join(", ")} short. Units higher in the list are served first.`, null);
    const rode = (x) => new Set(units.flatMap((u) => { const t = topOf(x, x.units[u.id]); return E.formation(x, [t.id]).members.filter(E.rides).map((m) => m.u.name); })), before = units.length ? rode(game) : new Set(), after = units.length ? rode(g) : new Set(), walk = [...before].filter((x) => !after.has(x)); if (walk.length) add("cost", `Full trucks carry no men, so ${walk.slice(0, 3).join(", ")}${walk.length > 3 ? ` and ${walk.length - 3} more` : ""} will walk.`, "8.95, 53.11");
    if (!out.length && units.length) add("stop", "Everything is already as you want it.");
    return E.action(game, `Supplies shared out at ${h}`, issues, (n, lines) => {
      for (const u of units) n.units[u.id] = E.clone(g.units[u.id]); if (g.stocks[h]) n.stocks[h] = E.clone(g.stocks[h]); n.places = E.clone(g.places || {}); n.fresh = E.clone(g.fresh || {});
      if (keep) for (const u of targets) n.units[u.id].want = Object.fromEntries(SUPPLIES.map((s) => [s, Number(want[u.id][s]) || 0])); lines.push(...out);
    }, { units: list, short, tanks: drew });
  }

  /* ---------- how long the army lasts ---------- */
  /** Needs over the coming Game-Turns for every hex, and what is on its way. `moves` full moves a turn, `rounds` ammunition a turn. */
  function outlook(game, { turns = 4, moves = 1, wet = 1, ammo = 0 } = {}) {
    const f = E.forecast(game), rules = rulesOf(game), places = game.places || {}, convoys = Object.values(game.units).filter((u) => u.cls === "convoy"), held = (hex) => sum(Object.entries(places).filter(([h, p]) => p.prisoners && (p.feed || h) === hex), ([, p]) => Math.ceil(p.prisoners / 5));
    const list = f.filter((r) => r.units || r.stores.need || r.water.all).map((r) => {
      const guards = 2 * sum(Object.entries(places).filter(([h, p]) => p.guards && (p.feed || h) === r.hex), ([, p]) => p.guards), camp = held(r.hex), troops = (r.stores.need || 0) - (r.stores.held || 0);
      const turnNeed = { stores: troops + guards + 3 * camp, water: 3 * r.water.men + (r.water.all - r.water.men) * wet + r.water.pasta, fuel: r.fuel.full * moves, ammo: 0 }, got = { stores: r.stores.have, water: r.water.have, fuel: r.fuel.have + r.fuel.tanks, ammo: r.ammo };
      const out = { hex: r.hex, units: r.units, need: {}, have: got, short: {}, last: {} };
      for (const s of ["stores", "water", "fuel"]) {
        const each = turnNeed[s], safe0 = s === "fuel" && rules.evapTanks !== "yes" ? r.fuel.tanks : 0, rate = (gt) => (s === "stores" ? 0 : E.rateFor({ ...game, gt }, "weekly"));
        /** Whole Game-Turns the supply lasts with `extra` more in the dump. Fuel in tanks stays put unless the house rule says it evaporates. */
        const run = (extra) => { let safe = safe0, loose = got[s] - safe0 + extra, k = 0; for (; k < 60; k++) { if (loose + safe < each - 1e-9) break; const use = Math.min(loose, each); loose -= use; safe -= each - use; loose -= Math.floor(loose * rate(game.gt + k + 1) / 100 + 1e-9); } return k; };
        out.need[s] = each * turns; if (!each || got[s] === Infinity) { out.last[s] = each ? Infinity : null; out.short[s] = 0; continue; }
        out.last[s] = run(0); let lo = 0, hi = 1; if (out.last[s] < turns) { while (run(hi) < turns) hi *= 2; while (lo + 1 < hi) { const mid = Math.floor((lo + hi) / 2); if (run(mid) >= turns) hi = mid; else lo = mid; } } out.short[s] = out.last[s] >= turns ? 0 : hi;
      }
      return out;
    });
    const total = {}; for (const s of SUPPLIES) total[s] = { need: s === "ammo" ? ammo * turns : sum(list, (r) => r.need[s] || 0), have: sum(f, (r) => { const x = s === "ammo" ? r.ammo : s === "stores" ? r.stores.have : s === "water" ? r.water.have : r.fuel.have + r.fuel.tanks; return Number.isFinite(x) ? x : 0; }), free: f.some((r) => (s === "ammo" ? r.ammo : s === "stores" ? r.stores.have : s === "water" ? r.water.have : r.fuel.have) === Infinity), trucks: sum(convoys, (u) => Number(u.cargo[s]) || 0), sea: 0 };
    if (game.side === "ax") for (const c of E.sea(game).convoys || []) if (c.gt >= game.gt && c.gt < game.gt + turns && !(c.gt === game.gt && c.ops < game.ops)) for (const s of E.SEA_KINDS) total[s].sea += Number(c[s]) || 0;
    const box = game.side === "ax" ? E.sea(game).box : {}; const tp = sum(convoys, E.truckTotal), idle = sum(convoys.filter((u) => !SUPPLIES.some((s) => u.cargo[s] > 0)), E.truckTotal), down = sum(game.markers.filter((m) => m.truck && m.side === game.side), (m) => m.n);
    return { list, total, box: Object.fromEntries(E.SEA_KINDS.map((s) => [s, sum(Object.values(box), (b) => Number(b[s]) || 0)])), trucks: { all: tp, idle, loaded: tp - idle, down }, rules };
  }
  const TURN = { up_slope: "down_slope", down_slope: "up_slope", up_escarpment: "down_escarpment", down_escarpment: "up_escarpment" };
  /** The same hexes walked the other way. `turned` lists slopes and escarpments that now run the other way. */
  function wayBack({ steps, startTerrain, start = "" }) {
    const hexes = [{ terrain: startTerrain, hex: start }], cross = [], turned = new Set();
    for (const s of steps) for (let i = 0; i < (s.n || 1); i++) { hexes.push({ terrain: s.terrain, hex: i === (s.n || 1) - 1 ? s.hex || "" : "" }); cross.push(s); }
    const out = []; for (let i = cross.length - 1; i >= 0; i--) {
      const s = cross[i], sides = s.sides.map((x) => { if (TURN[x]) turned.add(x); return TURN[x] || x; }), step = { ...E.newStep(), n: 1, terrain: hexes[i].terrain, path: s.path, sides, hex: hexes[i].hex }, prev = out[out.length - 1];
      if (prev && !prev.hex && !sides.length && !prev.sides.length && prev.terrain === step.terrain && prev.path === step.path) { prev.n += 1; prev.hex = step.hex; } else out.push(step);
    }
    return { steps: out, startTerrain: hexes[hexes.length - 1].terrain, turned: [...turned] };
  }
  /* ---------- who is on the books, and under whom (4.43, 19.6, 20.1) ---------- */
  const setPlace = (x, at) => { x.hex = validHex(at) ? at : ""; if (!at || validHex(at)) delete x.camp; else x.camp = at; }, placeOf = (g, u) => { const t = topOf(g, u), h = normHex(t.hex); return validHex(h) ? h : t.camp || ""; };
  function charge(n, id, cp) { const u = n.units[id], m = E.inPlace(n, id).find((x) => x.u.id === id), dp = E.dpFor(E.workCpa(n, id), spent(u), cp); u.stage.own += cp; u.coh -= dp; if (m && E.rides(m)) u.stage.rode = (u.stage.rode || 0) + cp; }
  /** Units from the charts come on the books at `at`, a hex or a box off the map, at printed strength with full tanks. `link` puts them under their own headquarters, new or already there. */
  function arrive(game, { keys, at = "", schooled = false, link = true }) {
    const [issues, add] = E.issueList(), place = validHex(normHex(at)) ? normHex(at) : at, have = new Set(Object.values(game.units).map((u) => u.ref)), twice = keys.filter((k) => have.has(k)); if (!keys.length) add("stop", "Choose who arrives."); if (keys.some((k) => !REF.units[k])) add("stop", "The charts have no such unit.");
    if (twice.length) add("stop", `${REF.units[twice[0]].name} is already on the books.`); if (place && !validHex(place) && !(game.side === "ax" && ["Tripoli", "Tunis"].includes(place))) add("stop", "Hex numbers are a map letter A to E and four digits, such as C4807.");
    const early = keys.filter((k) => { const d = REF.units[k] && E.arrivalOf(game, k); return Array.isArray(d) && 3 * d[0] + d[1] > 3 * game.gt + game.ops; }); if (early.length) add("note", `${some(early.length, "unit")} not due yet.`, "4.43");
    return E.action(game, `Added ${some(keys.length, "unit")}${place ? ` at ${place}` : ""}`, issues, (n, lines) => {
      const ids = {}; for (const u of Object.values(n.units)) for (const k of [...(u.asRef || []), u.ref]) if (k) ids[k] = u.id;
      for (const k of keys) { const u = E.makeUnit(k, `u${++n.seq}`); setPlace(u, place); if (!schooled) E.untrain(u); else if (REF.units[k].trainedCode) E.graduate(u, []); u.fuel = E.tankCapacity(u, n.rulings); n.units[u.id] = u; ids[k] = u.id; }
      if (link) for (const k of keys) { const p = n.units[ids[E.parentRef(k, n.gt, n.ops)]], u = n.units[ids[k]]; if (p && p !== u && placeOf(n, p) === place && !topOf(n, p).trip && topOf(n, p).id !== u.id) u.parent = p.id; }
      lines.push(...keys.slice(0, 40).map((k) => REF.units[k].name));
    }, { keys });
  }
  /** 1 CP to each when the unit is assigned there, otherwise 2 (19.6). */
  function attach(game, { id, hq, pay = true, force = false }) {
    const [issues, add] = E.issueList(), u = game.units[id], h = game.units[hq], own = u && (E.parentOf ? E.parentOf(game, u) : u.ref && E.parentRef(u.ref, game.gt, game.ops)), cp = h && own && [h.ref, ...(h.asRef || [])].includes(own) ? 1 : 2; if (!u || !h || u === h || !h.hq) add("stop", "Choose a unit and a headquarters.");
    else { if (!E.samePlace(game, u, h) || !!topOf(game, u).trip !== !!topOf(game, h).trip) add("stop", "They must be in the same hex, or the same place off the map."); if (E.membersOf(game, id).some((x) => x.id === hq)) add("stop", `${h.name} is under ${u.name}.`); if (u.parent) add("stop", `${u.name} is attached already. Detach it first.`); if (cp === 2) add("note", "A unit not assigned there may join only in the Reorganization Segment.", "19.42"); if (E.fitCheck) for (const [l, t, c] of E.fitCheck(game, id, hq)) add(force && l === "illegal" ? "cost" : l, t, c);
      if (pay) for (const x of [u, h]) { const dp = E.cohLoss(x, E.workCpa(game, x.id), cp); if (dp) add("cost", `${x.name} goes over its CPA: ${fmt(dp)} Disorganization.`, "6.21"); if (x.flags.working) add("cost", `${x.name} is building. Spending CP makes this stage not count for the work.`, "24.12"); } }
    return E.action(game, u && h ? `${u.name} attached to ${h.name}` : "Attach", issues, (n, lines) => { if (pay) { charge(n, hq, cp); charge(n, id, cp); } n.units[id].parent = hq; delete n.units[id].trip; lines.push(pay ? `${fmt(cp)} CP to each` : "No CP charged"); }, { cp });
  }
  function detach(game, { id, pay = true }) {
    const [issues, add] = E.issueList(), u = game.units[id], h = u && game.units[u.parent]; if (!h) add("stop", "Choose an attached unit."); else if (pay) for (const x of [u, h]) if (x.flags.working) add("cost", `${x.name} is building. Spending CP makes this stage not count for the work.`, "24.12");
    return E.action(game, h ? `${u.name} detached from ${h.name}` : "Detach", issues, (n, lines) => { const x = n.units[id], t = topOf(game, u).trip, at = placeOf(game, u); if (pay) { charge(n, h.id, 1); charge(n, id, 1); } x.parent = null; setPlace(x, at); if (t) x.trip = { ...t }; lines.push(pay ? "1 CP to each" : "No CP charged"); });
  }
  /** Those chosen for a withdrawal, when a unit on the list goes and others stand for it (20.83). */
  function repick(n, id, by) { const picks = (n.gone || {}).picks || {}; for (const [k, l] of Object.entries(picks)) if (Array.isArray(l) && l.includes(id)) picks[k] = [...new Set(l.flatMap((x) => (x === id ? by : [x])))]; }
  /** A counter that has only just come may be swapped in anywhere. One with trucks, cargo or CP spent has to be on the spot. */
  const canReplace = (game, a, b) => E.samePlace(game, a, b) || (!E.truckTotal(b) && !SUPPLIES.some((s) => b.cargo[s] > 0) && !spent(b) && !b.stage.moved && !b.flags.working && !b.flags.pinned && ["none", undefined].includes(b.stage.contact) && b.coh >= 0);
  /** The schedule exchanges a headquarters for another: the new one takes over everything (4.43). `to` is a unit on the books or a chart key. */
  function exchangeHq(game, { from, to }) {
    const [issues, add] = E.issueList(), a = game.units[from], b = game.units[to] || null, r = b ? null : REF.units[to], name = b ? b.name : r ? r.name : ""; if (!a || !a.hq || !name || !(b ? b.hq : r.hq) || a === b) add("stop", "Choose two headquarters.");
    if (!b && r && Object.values(game.units).some((u) => u.ref === to)) add("stop", `${name} is already on the books.`); if (a && b && E.membersOf(game, b.id).length > 1) add("illegal", `${name} has units of its own.`); if (a && b && E.membersOf(game, a.id).some((u) => u.id === b.id)) add("stop", `${name} is under ${a.name}. Detach it first.`);
    if (a && b && a !== b && !canReplace(game, a, b)) add("stop", `${name} must be in the same place as ${a.name}, or have only just come.`); if (a && b && E.membersOf(game, b.id).some((u) => u.id === a.id)) add("stop", `${a.name} is under ${name}. Detach it first.`); if (b && b.flags.working) add("illegal", `${name} is building. Stop the work first.`, "24.12");
    const key = b ? b.ref : to; if (REF.units[key] && Array.isArray(E.arrivalOf(game, key))) { const d = E.arrivalOf(game, key); if (3 * d[0] + d[1] > 3 * game.gt + game.ops) add("illegal", `${name} arrives in Game-Turn ${d[0]}, stage ${d[1] || 1}.`, "4.43"); }
    return E.action(game, a && name ? `${name} replaces ${a.name}` : "Exchange a headquarters", issues, (n, lines) => {
      const x = n.units[from], y = b ? n.units[to] : E.makeUnit(to, `u${++n.seq}`); n.units[y.id] = y; if (!b) { E.untrain(y); y.fuel = 0; }
      for (const t of E.TRUCKS) y.trucks[t] += x.trucks[t]; for (const s of SUPPLIES) y.cargo[s] = (y.cargo[s] || 0) + (x.cargo[s] || 0);
      const did = y.stage, flags = y.flags, coh = b ? y.coh : 0, was = b ? [y.short || 0, y.dry || 0] : [0, 0], had = E.toeOf(y); if (!had || had + E.toeOf(x) <= (y.max || 0)) for (const g of x.groups) { const m = y.groups.find((q) => q.w === g.w && !E.inParen(y, q)); if (m) m.toe += g.toe; else y.groups.push(E.clone(g)); } else if (E.toeOf(x)) lines.push(`${name} has its own TOE points and no room for those of ${x.name}, which are lost`);
      Object.assign(y, { hex: x.hex, parent: x.parent, asRef: [...new Set([...(y.asRef || []), ...(x.asRef || []), x.ref])].filter(Boolean), carry: x.carry, coh: x.coh, short: x.short, dry: x.dry, stage: E.clone(x.stage), flags: E.clone(x.flags) }); for (const k of ["camp", "trip"]) if (x[k]) y[k] = E.clone(x[k]); else delete y[k];
      if (b) for (const k of ["own", "enemy", "bp", "bpLight", "moveCp"]) y.stage[k] = Math.max(y.stage[k] || 0, did[k] || 0); if (b) { for (const [k, v] of Object.entries(flags)) if (v === true) y.flags[k] = true; y.coh = Math.min(y.coh, coh); y.short = Math.max(y.short || 0, was[0]); y.dry = Math.max(y.dry || 0, was[1]); if (did.contact === "engaged" || (did.contact === "contact" && y.stage.contact !== "engaged")) y.stage.contact = did.contact; } if (b && (did.moved || did.boxed)) for (const k of ["moved", "boxed"]) y.stage[k] = y.stage[k] || did[k];
      repick(n, from, [y.id]); for (const u of Object.values(n.units)) if (u.forId === from) u.forId = y.id;
      for (const u of Object.values(n.units)) if (u.parent === from) u.parent = y.id; for (const j of (n.works || {}).jobs || []) if (j.crew) j.crew = j.crew.map((c) => (c === from ? y.id : c)); E.forget(n, [x]); delete n.units[from]; y.fuel = Math.min(E.tankCapacity(y, n.rulings), (y.fuel || 0) + (x.fuel || 0)); lines.push("It takes over the units, trucks, cargo and CP spent");
    });
  }
  /** A headquarters leaves the game and its units stay. */
  function disband(game, id) {
    const [issues, add] = E.issueList(), u = game.units[id]; if (!u || !u.hq) add("stop", "Choose a headquarters."); else if (E.truckTotal(u) || SUPPLIES.some((s) => u.cargo[s] > 0)) add("stop", "Hand over its trucks and cargo first."); if (u && u.flags.working) add("illegal", "It is building. Stop the work first.", "24.12");
    return E.action(game, u ? `${u.name} is disbanded` : "Disband", issues, (n, lines) => { const at = placeOf(game, u), t = topOf(game, u).trip, up = u.parent && n.units[u.parent] ? u.parent : null, kids = Object.values(n.units).filter((x) => x.parent === id); for (const x of kids) { x.parent = up; setPlace(x, at); if (t && !up) x.trip = { ...t }; } repick(n, id, kids.map((x) => x.id)); E.forget(n, [n.units[id]]); delete n.units[id]; lines.push(kids.length ? `${kids.map((x) => x.name).join(", ")} ${up ? `now under ${game.units[up].name}` : "on their own"}` : "It had no units"); });
  }

  Object.assign(E, { canReplace, arrive, attach, detach, exchangeHq, disband, wayBack, armyRows, ARMY_FILTERS: FILTERS, distribute, canLoad, outlook, suppliesShort: some });
})(typeof window !== "undefined" ? window : globalThis);
