/* Setting up a scenario from its printed deployment (59 to 64). The lists come from REF.setup, made by tools/build_reference.py.
 * A row's units are [organization sheet key, key of the headquarters it stands with or null, [[weapon, TOE], ...] when the scenario changes them].
 * game.setup = { land: [ids of rows placed], trucks: { pool: [{ at, n }] }, dumps: { supply row: [{ hex, ammo, fuel, stores, water, dummy }] }, did: [other steps done] }. */
(function (root) {
  "use strict";
  const E = root.CNA, { REF, TRUCKS, SUPPLIES, sum, fmt, normHex, validHex } = E, U = REF.units;
  const some = (n, one) => `${fmt(n)} ${one}${n === 1 ? "" : "s"}`, whole = (n) => Number.isInteger(n) && n >= 0, nil = (o) => !o || !Object.values(o).some((x) => typeof x === "number" && x > 0);
  const book = (g) => ({ land: [], trucks: {}, dumps: {}, did: [], ...(g.setup || {}) }), ref = (n) => (n.setup = E.clone(book(n)));
  const truckText = (n) => TRUCKS.filter((t) => n[t] > 0).map((t) => `${fmt(n[t])} ${t}`).join(", ") || "none", stockText = (n) => SUPPLIES.filter((s) => n[s] > 0).map((s) => `${fmt(n[s])} ${E.supplyNames[s]}`).join(", ") || "nothing";
  const add4 = (list) => Object.fromEntries(SUPPLIES.map((s) => [s, sum(list, (x) => Number(x[s]) || 0)])), add3 = (list) => Object.fromEntries(TRUCKS.map((t) => [t, sum(list, (x) => Number(x[t]) || 0)]));

  /** The printed set-up of this game's scenario, or null. */
  function setupOf(game) { const s = REF.scenarios.find((x) => x.id === game.scenario); return s && s.group ? { id: s.group, ...REF.setup[s.group] } : null; }
  /** Before play: the set-up is open until the first stage ends. */
  const settingUp = (game) => { const s = setupOf(game); return !!s && game.gt === s.at[0] && game.ops === s.at[1]; };
  const mine = (game, list) => list.filter((x) => x.side === game.side);
  /** When a unit comes: a scenario may give its own date (61.38). */
  const arrivalOf = (game, k) => { const s = game.scenario && setupOf(game), a = s && s.arrive; return a && a.units.includes(k) ? a.at : U[k].arr; };
  const inPlay = (game) => new Set(Object.values(game.units).map((u) => u.ref));
  const rowOf = (game, id) => { const s = setupOf(game); return s && mine(game, s.land).find((x) => x.id === id); };

  /* ---------- land units ---------- */
  /** What stands on its own in a row. `split` lists headquarters whose parts are placed one by one (59.2). */
  function partsOf(row, split = []) {
    const kids = (k) => row.units.filter((u) => u[1] === k).map((u) => u[0]), all = (k) => [k, ...kids(k).flatMap(all)], out = [];
    const walk = (k) => { if (split.includes(k) && kids(k).length) { out.push({ key: k, keys: [k], from: k }); kids(k).forEach(walk); } else out.push({ key: k, keys: all(k), can: kids(k).length > 0 }); };
    row.units.filter((u) => !u[1]).forEach((u) => walk(u[0])); return out;
  }
  /** Whether a hex is one the scenario allows, or why not. Only what a hex number can tell is checked. */
  function allowed(row, hex) {
    if (row.hexes && row.hexes.length) return row.hexes.some((h) => (h === hex) || (row.near && E.skyDist(h, hex) <= row.near)) ? "" : `${row.near ? `within ${row.near === 1 ? "one hex" : `${row.near} hexes`} of ` : "in "}${row.hexes.join(" or ")}`;
    return row.maps && !row.maps.includes(hex[0]) ? `on map ${row.maps.split("").join(", ")}` : "";
  }
  /** Headquarters a tank battalion may be attached to, when the scenario says "any Italian infantry division". */
  const hosts = (game) => Object.values(game.units).filter((u) => u.nat === "Italian" && u.hq && !u.parent && u.sp >= 4 && /Div/.test(u.name) && !/Corazzata/.test((U[u.ref] || {}).sheet || ""));
  const needsHost = (row) => /^Attached/.test(row.area || "");
  /** Units that have an untrained rating, and whether this entry says they are still in training (17.31, 60.41). */
  const raw = (row) => row.units.filter(([k]) => U[k].side === "cw" && U[k].moraleUntrained != null).map(([k]) => k), learning = (row) => (row.note || []).some((t) => /in training/i.test(t));
  const noChoice = (row) => !row.pick && !row.maybe && !needsHost(row) && (row.units.length > 0 || !!row.squads) && (!!row.box || (row.hexes.length === 1 && !row.near));
  /** Share Truck Points among the parts of a row by the men and guns in each (59.42). */
  function shareTrucks(n, list, weight) {
    const all = sum(weight), out = list.map(() => ({ light: 0, medium: 0, heavy: 0 }));
    for (const t of TRUCKS) { const want = weight.map((w) => (all ? (n[t] || 0) * w / all : 0)); want.forEach((x, i) => { out[i][t] = Math.floor(x); }); let left = (n[t] || 0) - sum(out, (x) => x[t]); const by = want.map((x, i) => [x - Math.floor(x), i]).sort((a, b) => b[0] - a[0]); for (let i = 0; left > 0; i++, left--) out[by[i % by.length][1]][t]++; }
    return out;
  }
  /** Place one row. `o.at` gives the hex of each part, o.split, o.pick (units chosen from a list), o.maybe (accept the likely reading), o.green (untrained units start untrained). */
  function placeRow(game, id, o = {}) {
    const [issues, add] = E.issueList(), row = rowOf(game, id); if (!row) { add("stop", "Choose an entry of the scenario."); return E.action(game, "Set-up", issues, () => {}); }
    const green = o.green == null ? learning(row) : o.green, now = inPlay(game), pick = (o.pick || []).filter((k) => row.pick && row.pick.from.includes(k)), extra = [...pick.map((k) => [k, null]), ...(o.maybe && row.maybe ? [[row.maybe, null, ...(row.maybeGroups ? [row.maybeGroups] : [])]] : [])], full = { ...row, units: [...row.units, ...extra] };
    const parts = partsOf(full, o.split || []).map((p) => ({ ...p, keys: p.keys.filter((k) => !now.has(k)) })).filter((p) => p.keys.length), at = (p) => (row.box ? row.box : needsHost(row) ? (o.at || {})[p.key] || "" : normHex((o.at || {})[p.key] || (row.hexes.length === 1 ? row.hexes[0] : ""))), label = row.place || row.area || row.hexes.join(", ") || (row.units[0] ? U[row.units[0][0]].name : "Set-up");
    if (book(game).land.includes(id)) add("stop", "This entry has already been placed.");
    const spent = !!row.pick && row.pick.from.filter((k) => !now.has(k)).length < row.pick.n && !pick.some((k) => now.has(k));
    if (spent && !pick.length) add("note", "Too few of these are left to choose, so they are on the books already. This marks the entry as done."); else if (row.pick && !pick.length) add("stop", `Choose ${some(row.pick.n, "unit").replace(/^1 unit$/, "one unit")}.`); else if (row.pick && !spent && pick.length !== row.pick.n) add("illegal", `The scenario gives ${some(row.pick.n, "unit")} here. Chosen: ${fmt(pick.length)}.`, row.case);
    if (row.pick && pick.some((k) => now.has(k))) add("stop", "One of these is already on the books. Choose another.");
    const been = full.units.filter(([k]) => now.has(k)), old = Object.values(game.units).filter((u) => been.some(([k]) => k === u.ref)), heads = old.filter((u) => !old.some((x) => x.id === u.parent)), rich = old.some((u) => E.truckTotal(u) > 0), bare = heads.length > 0 && !rich;
    if (!parts.length && !row.squads && !old.length && !spent) add("stop", "Nothing here is chosen."); if (!parts.length && old.length && !extra.length) add("note", "These units are already on the books. This marks the entry as done."); if (old.length && row.trucks) add("note", `${label}: ${rich ? "units entered by hand have trucks, so the listed ones are not added" : "the listed trucks are shared with the units entered by hand"}.`);
    if (been.length && parts.length) add("note", `Already on the books and left alone: ${been.slice(0, 4).map(([k]) => U[k].name).join(", ")}${been.length > 4 ? ` and ${fmt(been.length - 4)} more` : ""}.`);
    const host = (p) => (needsHost(row) ? game.units[at(p)] : null), spot = (o.at || {}).squads ? normHex(o.at.squads) : row.hexes.length ? row.hexes[0] : "";
    if (!row.box) for (const p of parts) { const h = at(p); if (needsHost(row)) { if (!host(p)) add("stop", "Place an Italian infantry division first, then choose it here."); } else if (!validHex(h)) add("stop", `${U[p.key].name}: enter a hex, such as C4807.`); else { const no = allowed(row, h); if (no) add("illegal", `${U[p.key].name} starts ${no}, not in ${h}.`, row.case); } }
    if (row.squads && !row.box && !validHex(spot)) add("stop", "Enter the hex of the squadrons."); else if (row.squads && !row.box && allowed(row, spot)) add("illegal", `They start ${allowed(row, spot)}.`, row.case);
    return E.action(game, `Set up ${label}: ${parts.length ? some(sum(parts, (p) => p.keys.length), "unit") : row.squads ? some(row.squads, "tank squadron") : "already on the books"}`, issues, (n, lines) => {
      const ids = {}, tops = [], b = ref(n); b.land.push(id); let broke = 0;
      for (const p of parts) for (const k of p.keys) {
        const [, up, groups] = full.units.find((u) => u[0] === k), u = E.makeUnit(k, `u${++n.seq}`); ids[k] = u.id;
        if (groups) { u.groups = groups.map(([w, toe]) => ({ w, toe })); if (u.max != null) u.max = Math.max(u.max, sum(groups, (g) => g[1])); } if (row.max && row.max[k]) u.max = row.max[k];
        if (green) E.untrain(u); else if (U[k].trainedCode) E.graduate(u, []);
        if (host(p)) { u.hex = host(p).hex; u.parent = p.keys.includes(up) ? ids[up] : host(p).id; } else { u.hex = row.box ? "" : at(p); if (row.box) u.camp = row.box; const boss = up && !p.keys.includes(up) && !(o.split || []).includes(up) ? old.find((x) => x.ref === up) : null; if (up && p.keys.includes(up)) u.parent = ids[up]; else if (boss && (row.box ? E.topOf(game, boss).camp === row.box : normHex(E.topOf(game, boss).hex) === u.hex)) u.parent = boss.id; }
        for (const e of (n.gone && n.gone.list) || []) if (e.due) for (const y of Object.values(e.units)) if (y.ref === k) { delete e.units[y.id]; for (const z of Object.values(e.units)) if (z.parent === y.id) z.parent = null; }
        n.units[u.id] = u; if (k === p.keys[0] && (!u.parent || host(p))) tops.push(u);
        if ((row.broken || []).includes(k)) for (const g of u.groups.filter((x) => x.w && x.toe && REF.weapons[x.w].cat === "tank")) { n.markers.push({ id: ++n.seq, hex: u.hex, what: "broken", n: g.toe, from: u.name, side: u.side, gt: n.gt, ops: n.ops, ...E.madeOf(u, null, u.groups.indexOf(g)) }); broke += g.toe; g.toe = 0; }
        u.fuel = E.tankCapacity(u, n.rulings);
      }
      for (let i = 0; i < (row.squads || 0); i++) { const ax = n.side === "ax", u = { ...E.makeConvoy(`u${++n.seq}`, E.freeName(n, ax ? "Tank Recovery Squadron" : "Tank Delivery Squadron"), {}, row.box ? "" : spot, n.side), nat: ax ? "German" : "British", cls: "squad" }; if (row.box) u.camp = row.box; n.units[u.id] = u; }
      for (const p of parts) lines.push(`${U[p.key].name}${p.keys.length > 1 ? ` and ${fmt(p.keys.length - 1)} under it` : ""}: ${host(p) ? `attached to ${host(p).name}` : row.box ? row.box : at(p)}`);
      if (bare) tops.push(...heads.map((u) => n.units[u.id]));
      if (row.trucks && tops.length && !rich) {
        const share = shareTrucks(row.trucks, tops, tops.map((u) => Math.max(1, sum(E.membersOf(n, u.id), (x) => E.toeOf(x))))); tops.forEach((u, i) => { u.trucks = share[i]; if (u.hq && !nil(share[i])) u.carry = true; u.fuel = E.tankCapacity(u, n.rulings); });
        lines.push(`First Line trucks: ${truckText(row.trucks)}${tops.length > 1 ? `. ${tops.map((u, i) => (nil(share[i]) ? "" : `${u.name} ${truckText(share[i])}`)).filter(Boolean).join("; ")}` : ""}`);
      }
      if (broke) lines.push(`${some(broke, "tank point")} broken down, waiting for repair`);
    });
  }

  /* ---------- trucks behind the front (59.43 to 59.45) ---------- */
  const poolRow = (game, id) => { const s = setupOf(game); return s && mine(game, s.trucks).find((x) => x.id === id); };
  const poolRest = (game, x) => { const used = add3((book(game).trucks[x.id] || []).map((y) => y.n)); return Object.fromEntries(TRUCKS.map((t) => [t, x.n[t] - used[t]])); };
  const isField = (game, h) => !!(E.airField(game, h) || E.airField(game, h, true));
  /** Every hex on the map with an air facility of ours. */
  const fieldList = (game) => [...new Set([...Object.keys(E.works(game).hexes), ...REF.places.flatMap((p) => p.hexes)])].filter((h) => isField(game, h)).sort();
  function handOut(game, { id, to, trucks = {} }) {
    const [issues, add] = E.issueList(), x = poolRow(game, id), unit = game.units[to], box = ["Tripoli", "Tripolitania", "Tunis"].includes(to), hex = unit || box ? "" : normHex(to), n0 = Object.fromEntries(TRUCKS.map((t) => [t, Number(trucks[t]) || 0]));
    if (!x) add("stop", "Choose which trucks."); else {
      const rest = poolRest(game, x), all = Object.values(game.units), there = unit ? normHex(E.topOf(game, unit).hex) : hex;
      if (nil(n0)) add("stop", "Enter how many Truck Points."); else if (TRUCKS.some((t) => !whole(n0[t]))) add("stop", "Enter whole Truck Points."); else for (const t of TRUCKS) if (n0[t] > rest[t]) add("stop", `Only ${fmt(rest[t])} ${t} Truck Points are left here.`);
      if (!unit && !box && !validHex(hex)) add("stop", "Enter a hex, or choose a unit.");
      else {
        if (x.use === "line" && !unit) add("illegal", "These are First Line trucks. Give them to units.", x.case); if (x.use === "line" && unit && unit.nat !== "Italian") add("illegal", "These trucks are for Italian units.", x.case);
        if (x.use === "air" && !(there && isField(game, there))) add("illegal", "These trucks start at an air facility.", "59.43");
        if (x.box && to !== x.box && !(unit && unit.camp === x.box)) add("illegal", `These trucks start in ${x.box}.`, x.case); else if (there && x.hexes && x.hexes.length && !x.hexes.includes(there)) add("illegal", `These trucks start at ${x.hexes.join(" or ")}.`, x.case); else if (there && x.maps && !x.maps.includes(there[0])) add("illegal", `These trucks start on map ${x.maps.split("").join(", ")}.`, x.case);
        if (x.box !== to && box && game.side !== "ax") add("illegal", "Only the Axis may start trucks off the map.", "59.44");
        if (["supply", "any"].includes(x.use) && hex && !all.some((u) => E.isCombat(u) && normHex(E.topOf(game, u).hex) === hex) && !E.isDump(game, hex) && !isField(game, hex) && !REF.places.some((p) => p.hexes.includes(hex))) add("illegal", "They start with one of our combat units, at a dump, or in a city, town or oasis.", "59.44");
        const near = (h) => validHex(h) && REF.places.find((p) => p.name === "Tobruk").hexes.some((t) => E.skyDist(t, h) <= 5);
        if (x.id === "62-t0" && near(there)) { const now = add3([n0, ...(book(game).trucks[id] || []).filter((y) => near(y.at)).map((y) => y.n)]), cap = { light: 10, medium: 20, heavy: 10 }; if (TRUCKS.some((t) => now[t] > cap[t])) add("illegal", `Only ${truckText(cap)} of these may start within five hexes of Tobruk. This makes ${truckText(now)}.`, "62.34"); }
        if (x.id === "62-t1" && REF.places.find((p) => p.name === "Tobruk").hexes.includes(there)) add("illegal", "No air facility trucks may start at Tobruk.", "62.34");
      }
    }
    return E.action(game, `Trucks at the start: ${truckText(n0)} ${unit ? `to ${unit.name}` : `at ${box ? to : hex}`}`, issues, (n) => {
      const b = ref(n), list = (b.trucks[id] = b.trucks[id] || []); list.push({ at: unit ? normHex(E.topOf(n, n.units[to]).hex) : box ? to : hex, n: n0 });
      if (unit) { const u = n.units[to]; for (const t of TRUCKS) u.trucks[t] += n0[t]; if (u.hq) u.carry = true; u.fuel = E.tankCapacity(u, n.rulings); return; }
      const u = E.makeConvoy(`u${++n.seq}`, E.nextConvoy(n), n0, box ? "" : hex, n.side); if (box) u.camp = to; u.fuel = E.tankCapacity(u, n.rulings); n.units[u.id] = u;
    });
  }
  /** Fill trucks before play, free of charge and on top of the listed supplies (59.45). `with` names the supply for each size of truck. */
  function loadTrucks(game, ids, what = {}) {
    const [issues, add] = E.issueList(), list = ids.map((id) => game.units[id]).filter((u) => u && E.truckTotal(u) > 0), size = TRUCKS.filter((t) => SUPPLIES.includes(what[t])), full = list.filter((u) => !nil(u.cargo));
    if (!list.length) add("stop", "Choose trucks."); else if (!size.length || !list.some((u) => size.some((t) => u.trucks[t] > 0))) add("stop", "Choose what to load."); if (!settingUp(game)) add("illegal", "Only trucks at the start of the scenario load for free.", "59.45"); if (full.length) add("stop", `Already loaded: ${full.map((u) => u.name).join(", ")}.`);
    const get = (u) => { const c = E.noStock(); for (const t of size) c[what[t]] += u.trucks[t] * REF.trucks[t].cap[what[t]]; return c; };
    const next = E.clone(game); for (const u of list) next.units[u.id].cargo = get(u); const lost = Object.values(game.units).filter((u) => u.mob === "foot" && E.inPlace(game, u.id)[0].p.motorized && !E.inPlace(next, u.id)[0].p.motorized);
    if (lost.length) add("cost", `Truck Points that carry supplies cannot carry men. These would walk: ${lost.slice(0, 4).map((u) => u.name).join(", ")}${lost.length > 4 ? ` and ${fmt(lost.length - 4)} more` : ""}.`, "8.95");
    return E.action(game, `Trucks loaded at the start: ${some(list.length, "stack")}`, issues, (n, lines) => { for (const u of list) { n.units[u.id].cargo = get(u); lines.push(`${u.name}: ${stockText(get(u))}`); } });
  }

  /* ---------- dumps and pools (59.5) ---------- */
  const supplyRow = (game, id) => { const s = setupOf(game); return s && mine(game, s.supply).find((x) => x.id === id); };
  const dumpsOf = (game, id) => book(game).dumps[id] || [];
  const supplyRest = (game, x) => { const used = add4(dumpsOf(game, x.id)); return Object.fromEntries(SUPPLIES.map((s) => [s, x.n[s] - used[s]])); };
  /** Our recorded air facilities on the map that a "per facility" line still has to supply. A facility over several hexes counts once. */
  function fieldHexes(game, x) {
    const want = covers(x), got = new Set(dumpsOf(game, x.id).map((d) => d.hex)), twin = new Set((REF.air.fields[setupOf(game).id] || []).flatMap((f) => f.hexes.slice(1)));
    return Object.entries(E.works(game).hexes).filter(([h, w]) => !got.has(h) && !twin.has(h) && !E.endless(game, h) && [w.air, w.boat].some((a) => a && want.includes(a.type))).map(([hex]) => ({ hex, ...x.n }));
  }
  /** What a line lists by itself, with no choice to make. */
  const fixedDumps = (game, x) => (x.kind === "fixed" ? (x.box || dumpsOf(game, x.id).length ? [] : [{ hex: x.hexes[0], ...x.n }]) : x.kind === "per_facility" ? fieldHexes(game, x) : []);
  /** The number of real and dummy dumps for a line. Scenario 63 counts them over both pools (63.35, 63.45). */
  function counters(game, x) { const s = setupOf(game), c = mine(game, s.supply).find((y) => y.kind === "counters"), group = c && x.kind === "pool" ? mine(game, s.supply).filter((y) => y.kind === "pool") : [x], src = c && x.kind === "pool" ? c : x; return { real: src.active || null, dummy: src.dummy || 0, ids: group.map((y) => y.id) }; }
  /** Supplies in a hex that did not come from this set-up. */
  const strange = (game, hex) => !nil(game.stocks[hex]) && !Object.values(book(game).dumps).some((l) => l.some((d) => d.hex === hex && !d.dummy && !d.have));
  /** Place supplies. With o.have they are in the hex already, and only the record is made. */
  function placeDumps(game, id, list, o = {}) {
    const [issues, add] = E.issueList(), x = supplyRow(game, id), clean = (list || []).map((d) => ({ hex: normHex(d.hex), ...Object.fromEntries(SUPPLIES.map((s) => [s, Number(d[s]) || 0])), ...(d.dummy ? { dummy: true } : {}) })).filter((d) => d.hex || !nil(d) || d.dummy);
    if (!x || x.box) { add("stop", "Choose a line of supplies."); return E.action(game, "Supplies at the start", issues, () => {}); }
    const all = [...dumpsOf(game, id), ...clean], used = add4(all), air = x.kind === "air_pool", c = counters(game, x), every = [...c.ids.flatMap((k) => dumpsOf(game, k)), ...clean], real = new Set(every.filter((d) => !d.dummy).map((d) => d.hex)), sham = every.filter((d) => d.dummy).length;
    if (!clean.length) add("stop", "Enter at least one dump."); if (x.kind === "fixed" && dumpsOf(game, id).length) add("stop", "These supplies are already placed.");
    for (const d of clean) {
      if (!validHex(d.hex)) { add("stop", "Every dump needs a hex, such as C4807."); continue; } if (SUPPLIES.some((s) => !whole(d[s]))) add("stop", `${d.hex}: enter whole numbers.`);
      if (d.dummy && !nil(d)) add("stop", `${d.hex}: a dummy dump holds nothing.`); if (!d.dummy && nil(d) && x.kind !== "per_facility") add("stop", `${d.hex}: enter what it holds.`);
      if (d.dummy && isField(game, d.hex)) add("illegal", `${d.hex}: a dummy dump may not share a hex with an air facility.`, "59.53"); if (air && !isField(game, d.hex)) add("illegal", `${d.hex} has no air facility of ours.`, x.case);
      if (["pool", "placed"].includes(x.kind)) { const m = x.hexes.length ? "" : x.text && /map ([A-E])\b(?! or)/.exec(x.text), or = x.text && /map ([A-E]) or ([A-E])/.exec(x.text), ok = id === "63-s4" ? ["A", "B", "C"] : id === "63-s1" ? ["E"] : or ? [or[1], or[2]] : m ? [m[1]] : null; if (ok && !ok.includes(d.hex[0])) add("illegal", `${d.hex} is not on map ${ok.join(" or ")}.`, x.case); if (id === "61-s2" && !x.hexes.includes(d.hex)) add("illegal", `${d.hex} is not one of the twelve hexes listed.`, x.case); }
      const spot = (game.places || {})[d.hex] || {}, twice = every.some((e) => e !== d && e.hex === d.hex && !e.dummy !== !d.dummy); if (d.dummy && (twice || spot.dump === "real" || !nil(game.stocks[d.hex]))) add("stop", `${d.hex} already has a real dump.`, x.case); if (!d.dummy && (twice || spot.dump === "dummy")) add("stop", `${d.hex} already has a dummy dump.`, x.case);
      if (!d.dummy && !o.have && strange(game, d.hex)) add("cost", `${d.hex} already holds ${stockText(game.stocks[d.hex])}, entered by hand. This adds to it.`);
    }
    for (const s of SUPPLIES) if (used[s] > x.n[s] && x.kind !== "per_facility") add("stop", `The scenario gives ${fmt(x.n[s])} ${E.supplyNames[s]}. This makes ${fmt(used[s])}.`);
    if (["pool", "placed"].includes(x.kind)) {
      if (c.real && real.size > c.real) add("illegal", `The scenario has ${some(c.real, "real dump")}. This makes ${fmt(real.size)}.`, x.case); if (sham > c.dummy) add("illegal", c.dummy ? `The scenario has ${c.dummy === 1 ? "1 dummy" : `${fmt(c.dummy)} dummies`}. This makes ${fmt(sham)}.` : "The scenario has no dummy dumps here.", x.case);
      if (["63-s0", "63-s3"].includes(id) && new Set(all.map((d) => d.hex)).size > 5) add("illegal", "At most five dumps may stand here, dummies included.", x.case);
      const each = (h) => add4(all.filter((d) => d.hex === h));
      for (const h of new Set(all.filter((d) => !d.dummy).map((d) => d.hex))) for (const s of SUPPLIES) if (x.n[s]) {
        const top = x.most ? Math.max(Math.floor(x.most * x.n[s] + 1e-9), x.most < 0.34 && x.most > 0.32 ? Math.ceil(x.n[s] / 3) : 0) : Infinity, low = Math.max(x.least ? Math.ceil(x.least * x.n[s] - 1e-9) : 0, x.floor && s !== "water" ? x.floor : 0), v = each(h)[s];
        if (v > top) add("illegal", `${h}: at most ${fmt(top)} ${E.supplyNames[s]} in one dump.`, x.case); if (v < low) add("illegal", `${h}: at least ${fmt(low)} ${E.supplyNames[s]} in each dump.`, x.case);
      }
    }
    const rest = Object.fromEntries(SUPPLIES.map((s) => [s, x.n[s] - used[s]])); if (!["fixed", "per_facility"].includes(x.kind) && !nil(rest) && !SUPPLIES.some((s) => rest[s] < 0)) add("note", `Still to place: ${stockText(rest)}.`);
    return E.action(game, `Supplies at the start: ${x.name}`, issues, (n, lines) => {
      const b = ref(n); b.dumps[id] = [...(b.dumps[id] || []), ...clean.map((d) => (o.have ? { ...d, have: true } : d))];
      if (x.held) { const p = E.placeOf(n, clean[0].hex); if (!p.prisoners) { p.prisoners = x.held.prisoners; p.guards = (p.guards || 0) + x.held.guards; lines.push(`${clean[0].hex}: ${some(x.held.prisoners, "Prisoner Point")}, a POW Camp and ${some(x.held.guards, "Guard Point")}`); } }
      if (o.have) { lines.push(`Already there: ${clean.map((d) => d.hex).join(", ")}`); return; }
      for (const d of clean) {
        const p = E.placeOf(n, d.hex), was = x.kind === "air_pool" || x.kind === "per_facility" ? E.isDump(n, d.hex) : E.placeAt(n, d.hex).dump === "real"; if (d.dummy) { p.dump = "dummy"; lines.push(`${d.hex}: a dummy dump`); continue; } if (E.endless(n, d.hex)) continue;
        const st = E.stockOf(n, d.hex); if (!was) p.dump = "real"; for (const s of SUPPLIES) st[s] = (Number(st[s]) || 0) + d[s]; lines.push(`${d.hex}: ${stockText(d)}`);
      }
    });
  }
  /** Broken-down tanks that belong to no unit, waiting for repair (60.41, 62.32, 63.42). */
  function placeHurt(game, at) {
    const [issues, add] = E.issueList(), s = setupOf(game), list = s ? mine(game, s.hurt) : [], hex = normHex(at || (list[0] ? list[0].hexes[0] : "")); if (!list.length) add("stop", "The scenario lists none."); if (book(game).did.includes("hurt")) add("stop", "They are already recorded."); if (list.length && !list[0].hexes.includes(hex)) add("stop", `They start at ${list[0].hexes.join(" or ")}.`);
    return E.action(game, `Broken-down tanks at ${hex}`, issues, (n, lines) => { ref(n).did.push("hurt"); for (const x of list) for (const [w, k] of x.lots) { n.markers.push({ id: ++n.seq, hex, what: "broken", n: k, from: "the scenario", side: n.side, gt: n.gt, ops: n.ops, w, ...(x.wait ? { wait: x.wait } : {}) }); lines.push(`${fmt(k)} ${REF.weapons[w].name}`); } for (const x of list) if (x.note) lines.push(x.note); });
  }
  /** Commonwealth units that left before the scenario begins and return later, kept with the withdrawn units. Withdrawals of units the scenario leaves out are set aside. */
  function placeAway(game) {
    const [issues, add] = E.issueList(), s = setupOf(game), now = inPlay(game); if (!s || !s.away || game.side !== "cw") add("stop", "The scenario has none."); if (book(game).did.includes("away")) add("stop", "They are already recorded.");
    return E.action(game, "Units that return later", issues, (n, lines) => {
      ref(n).did.push("away"); const g = (n.gone = E.clone(E.goneOf(n)));
      for (const e of s.away) {
        const units = {}, ids = {}; for (const [k, up, toe] of e.units) { if (now.has(k)) continue; const u = E.makeUnit(k, `u${++n.seq}`); if (U[k].trainedCode) E.graduate(u, []); if (toe != null && u.groups.length) u.groups = [{ ...u.groups[0], toe }]; ids[k] = u.id; if (up && ids[up]) u.parent = ids[up]; units[u.id] = u; }
        if (Object.keys(units).length) { g.list.push({ n: ++n.seq, gt: n.gt, ops: n.ops, due: e.due, units }); lines.push(`${e.due}: ${some(Object.keys(units).length, "unit")}`); }
      }
      g.skip = [...new Set([...g.skip, ...(s.skip || [])])]; for (const k of s.skip || []) lines.push(`Set aside, since the units are not in this scenario: withdrawal ${k}`);
    });
  }

  /* ---------- the rest, and everything at once ---------- */
  /** The other parts of a set-up that the app fills in without a choice. */
  function others(game) {
    const id = setupOf(game).id, f = E.openFields(game, id), out = [];
    out.push({ id: "ports", name: "Ports", done: Object.keys(REF.sea.ports).every((k) => game.sea && game.sea.ports[k] && game.sea.ports[k].held), run: (g) => E.setPorts(g, id), go: "sea" }, { id: "fields", name: "Air facilities", done: !f.sites.length && !f.low.length, run: (g) => E.setFields(g, id), go: "air-ready" }, { id: "repair", name: "Repair facilities", done: !E.openingWorks(game, id).sites.length, run: (g) => E.setOpening(g, id), go: "works" });
    if (game.side === "cw") out.push({ id: "fleet", name: "The fleet", done: E.fleet(game).length > 0, run: (g) => E.setFleet(g, id, E.openFleet(g, id)), go: "sea-fleet" });
    if (game.side === "cw" && setupOf(game).away) out.push({ id: "away", name: "Units that return later", done: book(game).did.includes("away"), run: (g) => placeAway(g), go: "campaign" });
    if (mine(game, setupOf(game).hurt).length) out.push({ id: "hurt", name: "Broken-down tanks", done: book(game).did.includes("hurt"), run: (g) => placeHurt(g), go: "repair" });
    return out;
  }
  /** Everything the scenario fixes, in one entry of the log. */
  function setAll(game, o = {}) {
    const [issues, add] = E.issueList(), s = setupOf(game); if (!s) { add("stop", "This game follows no scenario."); return E.action(game, "Set-up", issues, () => {}); } if (!settingUp(game)) add("illegal", "The game has already begun.");
    let g = game; const told = [], held = [], notes = [], count = { units: 0, dumps: 0 }, run = (a) => { if (a.blocked) return false; g = E.enact(g, a); return true; };
    for (const x of others(g)) if (!x.done && run(x.run(g))) told.push(x.name);
    for (const r of mine(g, s.land).filter((x) => noChoice(x) && !book(game).land.includes(x.id))) { const k = Object.keys(g.units).length, a = placeRow(g, r.id, { green: (o.green || {})[r.id] }); if (run(a) && notes.push(...a.issues.filter((i) => i.level === "note" && /listed (ones|trucks) are/.test(i.text)).map((i) => i.text)) >= 0) count.units += Object.keys(g.units).length - k; }
    for (const x of mine(g, s.supply)) { const all = fixedDumps(g, x), l = x.kind === "fixed" && all.some((d) => strange(game, d.hex)) ? [] : all.filter((d) => !strange(game, d.hex)); held.push(...all.filter((d) => !l.includes(d)).map((d) => d.hex)); if (l.length && run(placeDumps(g, x.id, l))) count.dumps += l.length; }
    for (const t of notes) add("note", t);
    if (held.length) add("note", `Supplies entered by hand are already at ${[...new Set(held)].join(", ")}, so nothing is added there. Settle those lines under Supplies.`);
    if (g === game) add("stop", "Everything without a choice is already in place.");
    const made = g; return E.action(game, `Set up what the scenario fixes: ${some(count.units, "unit")}, ${some(count.dumps, "dump")}`, issues, (n, lines) => { for (const [k, v] of Object.entries(E.clone({ ...made, log: [] }))) if (!["log", "rev"].includes(k)) n[k] = v; if (told.length) lines.push(`Also: ${told.join(", ")}`); lines.push(...notes); }, { count });
  }
  /* ---------- divisions without printed strength ---------- */
  /** The rules name three Italian divisions but give no strength for them. The Sabratha Division has the same units, so it can stand in. */
  const blankUnits = (game) => Object.values(game.units).filter((u) => u.gap && !u.groups.length && /no printed ratings/.test((U[u.ref] || {}).sheet || ""));
  function likeUnit(ref) {
    const role = (r) => (r.hq ? `hq${r.sp}` : /Infantry Bn/.test(r.name) ? "infantry" : (/Machinegun|Anti-tank|Artillery|Engineer|Bersaglieri/.exec(r.name) || [""])[0]), want = role(U[ref]);
    return Object.keys(U).find((k) => /Sabratha/.test(U[k].sheet) && role(U[k]) === want);
  }
  function standIn(game) {
    const [issues, add] = E.issueList(), list = blankUnits(game).filter((u) => likeUnit(u.ref)); if (!list.length) add("stop", "No unit here is missing its printed strength.");
    else add("note", "The rules give no strength for these divisions. This is a choice for both players to agree on, not a printed figure.");
    return E.action(game, `Sabratha figures for ${some(list.length, "unit")} without printed strength`, issues, (n, lines) => {
      const open = settingUp(game); for (const { id } of list) { const u = n.units[id], was = E.tankCapacity(u, n.rulings), x = E.makeUnit(likeUnit(u.ref), id); for (const k of ["code", "cls", "eng", "morale", "max", "mob", "groups"]) u[k] = x[k]; u.gap = false; u.fuel = open ? E.tankCapacity(u, n.rulings) : (u.fuel || 0) + Math.max(0, E.tankCapacity(u, n.rulings) - was); }
      lines.push(`Filled: ${[...new Set(list.map((u) => U[u.ref].sheet.replace(/ \(.*/, "")))].join(", ")}`);
    });
  }
  /** What is still open. */
  /** Dummy dumps a line still has to place. */
  const dummiesLeft = (game, x) => { const c = counters(game, x); return Math.max(0, c.dummy - sum(c.ids, (k) => dumpsOf(game, k).filter((d) => d.dummy).length)); };
  /** Air facilities the player sites, by type. One whose number is unclear in print stays on offer, but counts as open only until the first is recorded. */
  function sitesLeft(game) {
    const mineOnly = (REF.air.fields[setupOf(game).id] || []).filter((f) => f.side === game.side && !f.off), named = new Set(mineOnly.filter((f) => !f.choice).flatMap((f) => f.hexes.map((h) => `${f.type} ${h}`))), own = mineOnly.filter((f) => f.choice), out = [];
    for (const type of new Set(own.map((f) => f.type))) {
      const list = own.filter((f) => f.type === type), have = Object.entries(E.works(game).hexes).filter(([h, w]) => [w.air, w.boat].some((a) => a && a.type === type) && !named.has(`${type} ${h}`)).length, unclear = list.some((f) => f.choice.count == null);
      const left = sum(list, (f) => f.choice.count || 0) - have; if (left > 0 || unclear) out.push({ type, box: list[0].box, left: Math.max(0, left), unclear, have, open: left > 0 || !have, where: list.map((f) => `${f.choice.count && list.length > 1 ? `${f.choice.count}: ` : ""}${f.choice.where}`).join("; "), note: list.map((f) => f.note).filter(Boolean).join(" ") });
    }
    return out;
  }
  function placeSite(game, { type, hex }) {
    const [issues, add] = E.issueList(), h = normHex(hex), x = sitesLeft(game).find((y) => y.type === type); if (!x) add("stop", "Choose a kind of facility."); if (!validHex(h)) add("stop", "Enter a hex, such as C4807.");
    else if (x) { if (E.worksAt(game, h)[x.box]) add("stop", `${h} already has one.`); if (((game.places || {})[h] || {}).dump === "dummy") add("illegal", `${h} has a dummy dump, which may not share a hex with an air facility.`, "59.53"); }
    return E.action(game, `Air facility at the start: ${type} at ${h}`, issues, (n) => { n.works = n.works || { hexes: {}, jobs: [] }; const w = (n.works.hexes[h] = n.works.hexes[h] || {}); w[x.box] = { type, level: E.AIR_SIZE[type] }; });
  }
  const covers = (x) => (/airfield/.test(x.name) ? ["airfield"] : ["strip", "basin", "alighting area"]);
  const awaits = (game, x) => x.kind === "per_facility" && sitesLeft(game).some((y) => y.open && covers(x).includes(y.type));
  function setupLeft(game) {
    const s = setupOf(game); if (!s) return null; const b = book(game);
    return { land: mine(game, s.land).filter((r) => !b.land.includes(r.id) && (r.units.length || r.pick || r.squads || r.maybe)), hand: mine(game, s.land).filter((r) => (r.hand || []).length && !r.maybe), trucks: mine(game, s.trucks).filter((x) => !nil(poolRest(game, x))),
      supply: mine(game, s.supply).filter((x) => x.kind !== "counters" && !x.box && (["fixed", "per_facility"].includes(x.kind) ? fixedDumps(game, x).length > 0 || awaits(game, x) : !nil(supplyRest(game, x)) || dummiesLeft(game, x) > 0)), sites: sitesLeft(game), others: others(game).filter((x) => !x.done) };
  }
  function setupDue(game) {
    if (!settingUp(game) || book(game).did.includes("skip")) return []; const l = setupLeft(game), n = l.land.length, t = l.trucks.length, d = l.supply.length; if (!n && !t && !d && !l.others.length && !l.sites.some((y) => y.open)) return [];
    return [["cost", `The scenario is not fully set up: ${[n && `${some(n, "group")} of units`, t && some(t, "pool") + " of trucks", d && `${some(d, "line")} of supplies`, l.sites.some((y) => y.open) && "air facilities you site", l.others.length && l.others.map((x) => x.name.toLowerCase()).join(", ")].filter(Boolean).join("; ")}.`, "59.0", "setup"]];
  }
  const byHand = (game) => E.action(game, "Set-up done by hand", [], (n) => { ref(n).did.push("skip"); });
  /** Weapon changes the Commonwealth may make before El Alamein (63.31 A, B, E). */
  function upgradeGuns(game) {
    const [issues, add] = E.issueList(), s = setupOf(game); if (!s || s.id !== "63" || game.side !== "cw") add("stop", "Only the Commonwealth at El Alamein has these changes."); else if (book(game).did.includes("guns")) add("stop", "These changes are already made."); else if (setupLeft(game).land.some((r) => r.units.length)) add("stop", "Place every unit first.");
    const OLD = ["cw|18-pounder Gun", "cw|18/25-pounder Gun"], foot = Object.values(game.units).filter((u) => U[u.ref] && u.side === "cw" && u.cls === "infantry" && /^cw:[klmnprs]$/.test(u.code || "")), old = Object.values(game.units).filter((u) => u.cls === "artillery" && u.groups.some((g) => OLD.includes(g.w) && g.toe));
    return E.action(game, "New guns before El Alamein", issues, (n, lines) => {
      ref(n).did.push("guns"); let a = 0, b = 0; for (const { id } of foot) { const u = n.units[id], k = REF.codes[u.code].plus ? 2 : 1, g = u.groups.find((x) => x.w === "cw|6-pounder"); if (g) g.toe += k; else u.groups.unshift({ w: "cw|6-pounder", toe: k }); if (k === 2) b++; else a++; u.fuel = E.tankCapacity(u, n.rulings); }
      for (const { id } of old) for (const g of n.units[id].groups) if (OLD.includes(g.w)) g.w = "cw|25-pounder Gun";
      lines.push(`1 point of 6-pounders for each of ${some(a, "battalion")} on foot, 2 for each of ${fmt(b)} motorized (63.31)`); if (old.length) lines.push(`25-pounders for ${old.map((u) => u.name).join(", ")}`); lines.push("Still by hand: 6-pounders for 40% of the anti-tank units, and better armored cars");
    });
  }

  Object.assign(E, { blankUnits, standIn, arrivalOf, placeAway, setupOf, settingUp, setupBook: book, setupRows: mine, setupParts: partsOf, setupHosts: hosts, setupRaw: raw, setupLearning: learning, needsHost, fixedRow: noChoice, placeRow, poolRest, fieldList, handOut, loadTrucks, supplyRest, dumpsOf, dumpCounters: counters, dummiesLeft, sitesLeft, placeSite, sitesAwaited: awaits, strangeStock: strange, fixedDumps, placeDumps, placeHurt, setupOthers: others, setAll, setupLeft, setupDue, setupByHand: byHand, upgradeGuns, truckText, stockText });
})(typeof window !== "undefined" ? window : globalThis);
