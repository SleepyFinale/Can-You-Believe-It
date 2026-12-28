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
      const top = topOf(game, u), hex = hexOf(game, u), cap = E.tankCapacity(u, rules), convoy = u.cls === "convoy", load = E.truckLoad(u.cargo, u.trucks), used = spent(u);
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
  Object.assign(E, { wayBack, armyRows, ARMY_FILTERS: FILTERS, distribute, canLoad, outlook, suppliesShort: some });
})(typeof window !== "undefined" ? window : globalThis);
