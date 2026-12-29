/* Broken-down vehicles and destroyed tanks: towing and repair (Cases 14.5, 21.4 to 22.8).
 * A marker is { id, hex, what, n, from, side, gt, ops } plus w (weapon), truck (size), code (recce with no weapon), nat (cw, de, it),
 * dead (destroyed tank), cargo, and towed / tried (the stage it last was). Actions are like those in supply.js. */
(function (root) {
  "use strict";
  const E = root.CNA, { REF, TRUCKS, SUPPLIES, sum, fmt, normHex, validHex, topOf, stageKey, have, weatherAt } = E, R = REF.repair;
  const NAT = { cw: "Commonwealth", de: "German", it: "Italian" }, MAJOR = new Set(REF.places.filter((p) => ["Tobruk", "Alexandria", "Cairo"].includes(p.name)).flatMap((p) => p.hexes)), TOBRUK = REF.places.find((p) => p.name === "Tobruk").hexes;
  const hexOf = (game, u) => normHex(topOf(game, u).hex), spent = (u) => u.stage.own + u.stage.enemy;
  const unitsAt = (game, hex) => Object.values(game.units).filter((u) => hexOf(game, u) === hex);
  const rulesOf = (game) => ({ ...E.defaultRulings(), ...game.rulings });

  /* ---------- markers ---------- */
  /** What a marker holds. Markers from older saves have only a name, so the rest is looked up. */
  function info(m) {
    const truck = m.truck || (/^(light|medium|heavy) trucks$/.exec(m.what) || [])[1] || null, own = m.side === "cw" ? ["cw"] : ["de", "it"];
    const w = m.w || (truck ? null : Object.keys(REF.weapons).find((k) => own.includes(k.split("|")[0]) && REF.weapons[k].name === m.what)) || null;
    const nat = m.nat || (w ? w.split("|")[0] : m.side === "cw" ? "cw" : ""), cat = truck ? "truck" : w ? REF.weapons[w].cat : "recce";
    return { truck, w, nat, cat, dead: !!m.dead, captured: !!nat && (nat === "cw") !== (m.side === "cw") };
  }
  /** Points that roll together: all trucks, all recce, or one type of tank or gun, by nationality (22.14, 22.33). */
  function groupsAt(game, hex) {
    const map = new Map();
    for (const m of game.markers.filter((x) => x.hex === hex)) {
      const i = info(m), type = i.cat === "truck" || i.cat === "recce" ? i.cat : i.w, key = `${i.dead ? "dead" : "down"}|${type}|${i.nat}`;
      if (!map.has(key)) map.set(key, { key, ...i, label: `${i.captured || game.side === "ax" ? `${NAT[i.nat] || "Unassigned"} ` : ""}${i.cat === "truck" ? "trucks" : i.cat === "recce" ? "recce and armored cars" : REF.weapons[i.w].name}${i.dead ? ", destroyed" : ""}`, n: 0, lots: [] });
      const g = map.get(key); g.n += m.n; g.lots.push(m);
    }
    return [...map.values()].map((g) => ({ ...g, label: g.label[0].toUpperCase() + g.label.slice(1) }));
  }
  /** Take `k` points off a marker as a new one, with its share of the cargo. The whole marker is returned if that is all of it. */
  function split(n, m, k) {
    if (k >= m.n) return m;
    const x = { ...E.clone(m), id: ++n.seq, n: k };
    if (m.cargo) { x.cargo = {}; for (const s of Object.keys(m.cargo)) { const c = Math.floor(m.cargo[s] * k / m.n + 1e-9); m.cargo[s] -= c; if (c) x.cargo[s] = c; } if (!Object.keys(x.cargo).length) delete x.cargo; }
    m.n -= k; n.markers.push(x); return x;
  }
  const drop = (n, m) => { n.markers = n.markers.filter((x) => x.id !== m.id); };
  /** Join markers that no longer differ in anything but their number. */
  function tidy(n) {
    const seen = new Map(), same = (m) => JSON.stringify([m.hex, m.what, m.from, m.side, m.gt, m.ops, m.w, m.truck, m.code, m.nat, !!m.dead, m.towed, m.tried, m.towCp, m.towBy, !!m.grabbed]);
    n.markers = n.markers.filter((m) => {
      const k = same(m), x = seen.get(k); if (!x) { seen.set(k, m); return true; }
      x.n += m.n; if (m.cargo) { x.cargo = x.cargo || {}; for (const s of Object.keys(m.cargo)) x.cargo[s] = (x.cargo[s] || 0) + m.cargo[s]; } return false;
    });
  }
  /** Add vehicles by hand: captured ones, or those from before the game was entered here. type: truck:light, a weapon, or "recce". */
  function addMarker(game, { hex, type, n: count, dead, nat }) {
    const [issues, add] = E.issueList(), truck = /^truck:/.test(type || "") ? type.slice(6) : null, w = !truck && REF.weapons[type] ? type : null, cat = w ? REF.weapons[w].cat : null;
    if (!validHex(hex)) add("stop", "Enter the hex they are in, such as C4807.");
    if (!truck && !w) add("stop", "Choose the type of vehicle.");
    if (!(Number.isInteger(count) && count > 0)) add("stop", "Enter how many points.");
    if (dead && (truck || (w && cat !== "tank"))) add("illegal", "Only tanks leave a Destroyed Tank Marker. Other vehicles are removed when destroyed.", "14.51");
    if (w && !REF.weapons[w].sp) add("illegal", "Guns that are not self-propelled do not break down.", "21.11");
    const what = truck ? `${truck} trucks` : w ? REF.weapons[w].name : "";
    return E.action(game, `${dead ? "Destroyed tanks" : "Broken-down vehicles"} added at ${hex || "?"}`, issues, (n, lines) => {
      n.markers.push({ id: ++n.seq, hex, what, n: count, from: "added by hand", side: n.side, gt: n.gt, ops: n.ops, ...(truck ? { truck, nat: nat || "" } : { w, nat: w.split("|")[0] }), ...(dead ? { dead: true } : {}) });
      lines.push(`${count} ${what}${dead ? ", destroyed" : ""}`);
    });
  }

  /* ---------- tank delivery squadrons (22.6, 22.7) ---------- */
  function addSquad(game, { name, hex }) {
    const [issues, add] = E.issueList(), ax = game.side === "ax", now = Object.values(game.units).filter((u) => u.cls === "squad").length;
    if (!validHex(hex)) add("stop", "Enter the hex it is in, such as E1830.");
    if (now >= (ax ? 1 : 3)) add("illegal", ax ? "There is one German Mobile Tank Repair Squad." : "There are three Tank Delivery Squadrons.", ax ? "22.7" : "22.61");
    if (ax ? game.gt * 10 + game.ops < 243 : game.gt * 10 + game.ops < 292) add("note", ax ? "It arrives in Game-Turn 24, stage 3." : "They arrive in Game-Turn 29, stage 2.", "4.43");
    return E.action(game, `${name} placed at ${hex || "?"}`, issues, (n, lines) => {
      const u = { ...E.makeConvoy(`u${++n.seq}`, name, {}, hex, n.side), nat: ax ? "German" : "British", cls: "squad" }; n.units[u.id] = u; lines.push("CPA 25, no Stacking Points");
    });
  }
  /** Why a squadron cannot help repairs now, or "". */
  function squadBar(game, u) {
    if (u.flags.tired) return `${u.name} went over its CPA last stage and may not repair in this one (22.66)`;
    const turn = rulesOf(game).squadRest === "turn", at = u.towedAt || "";
    return (turn ? at.startsWith(`${game.gt}/`) : at === stageKey(game)) ? `${u.name} towed this ${turn ? "Game-Turn" : "stage"} and may not repair (22.65)` : "";
  }
  /** Squadrons in the hex that work on this kind of vehicle: own tanks, and for the Axis only German ones. */
  const squadsFor = (game, hex, g) => (g.cat === "tank" && g.nat === (game.side === "cw" ? "cw" : "de") ? unitsAt(game, hex).filter((u) => u.cls === "squad") : []);

  /* ---------- repair (22) ---------- */
  /** The repair facility in a hex: major, temp or "" (22.31). What is set on the hex page wins. */
  function facilityRaw(game, hex) {
    const p = (game.places || {})[hex] || {}; if (p.repair) return p.repair === "none" ? "" : p.repair;
    return MAJOR.has(hex) && (game.side === "cw" || TOBRUK.includes(hex)) ? "major" : "";
  }
  /** The facility that can be used now: not in the stage it was neutralized, nor while being dismantled (22.34b, 24.88). */
  function facilityAt(game, hex) {
    const w = game.works; if (w && ((w.hexes[hex] || {}).hit === stageKey(game) || w.jobs.some((j) => j.kind === "strip" && j.hex === hex && j.at === stageKey(game)))) return "";
    return facilityRaw(game, hex);
  }
  /** Percent of `size` points, rounded up. A single point ignores 10% where the chart says so (22.25). */
  const share = (size, pct, lone) => (!pct || !size || (size === 1 && lone) ? 0 : pct === 33 ? Math.ceil(size / 3) : Math.ceil(size * pct / 100 - 1e-9));
  const rowFor = (die) => R.broken.find((r) => die >= r.min && die <= r.max);
  const waits = (game, m) => !!m.wait && 3 * game.gt + game.ops < 3 * m.wait[0] + m.wait[1];
  const fresh = (game, m, where) => !waits(game, m) && m.tried !== stageKey(game) && (m.towed !== stageKey(game) || (where === "field" && !!m.grabbed));
  const deadColumn = (game, g, where) => (where === "field" ? "field" : game.side === "cw" ? "cw" : { de: "de", it: "it", cw: "axcw" }[g.nat]);

  /** `o`: hex, key (group), where (field, temp, major), n, die, dice (list, for destroyed tanks), pick (truck size first), zoc, bombed (0 to 2), alone (leave the squadron out). */
  function repairPlan(game, o) {
    const g = groupsAt(game, o.hex).find((x) => x.key === o.key); if (!g) return null;
    const where = o.where, free = sum(g.lots.filter((m) => fresh(game, m, where)), (m) => m.n), quick = where === "field" && !g.dead && (g.cat === "truck" || g.cat === "recce");
    const n = quick ? free : Math.min(free, Math.max(0, Math.round(o.n === "" || o.n == null ? free : Number(o.n) || 0)));
    const each = quick ? { fuel: 0, stores: 0 } : where === "field" && !g.dead ? { fuel: 1, stores: 0 } : g.dead ? { fuel: 2, stores: 2 } : { fuel: 1, stores: 1 }, cost = { fuel: each.fuel * n, stores: each.stores * n };
    const all = where === "field" && !o.alone ? squadsFor(game, o.hex, g) : [], squads = all.filter((u) => !squadBar(game, u)).sort((a, b) => !!b.stage.helped - !!a.stage.helped).slice(0, 1), city = E.placeAt(game, o.hex).kind === "city", bombed = Math.max(Number(o.bombed) || 0, city ? E.cityLoss(game, o.hex) : 0);
    const mod = g.dead ? (where === "temp" ? 1 : 0) : where === "field" ? (squads.length ? -1 : 0) : city ? bombed : 0;
    const heavy = sum(g.lots.filter((m) => fresh(game, m, where) && info(m).truck === "heavy"), (m) => m.n), small = free - heavy;
    /** Points repaired and junked on one die. For trucks in the field the choice of size matters. */
    const result = (die) => {
      const d = die + mod;
      if (g.dead) { const x = R.destroyed[Math.min(7, d)][deadColumn(game, g, where)]; return { fixed: x === "R" ? 1 : 0, junk: x === "J" ? 1 : 0 }; }
      const row = rowFor(Math.max(0, d));
      if (where === "field" && g.cat === "truck") { const big = row.trucks === 2 && heavy > 0 && (o.pick === "heavy" || !small); return { fixed: big ? 1 : Math.min(small, row.trucks || 0), big, junk: 0 }; }
      if (where === "field" && g.cat === "recce") return { fixed: Math.min(n, row.recce || 0), junk: 0 };
      const [pct, lone] = row[where]; return { fixed: share(n, pct, lone), pct, junk: 0 };
    };
    const rolls = [1, 2, 3, 4, 5, 6].map(result), times = g.dead ? n : 1;
    return { g, free, n, cost, each, mod, where, quick, squads, idle: squads.length ? [] : all, city, rolls, result, expected: times * sum(rolls, (x) => x.fixed) / 6, junk: times * sum(rolls, (x) => x.junk) / 6 };
  }

  function recordRepair(game, o) {
    const [issues, add] = E.issueList(), r = repairPlan(game, o), key = stageKey(game), hex = o.hex, die = (d) => Number.isInteger(d) && d >= 1 && d <= 6;
    if (!r) { add("stop", "Choose the vehicles to repair."); return E.action(game, "Repair", issues, () => {}, { r }); }
    const { g, n: points, where, cost } = r, site = facilityAt(game, hex), weather = weatherAt(game, hex), here = unitsAt(game, hex), payers = here.filter((u) => !E.isConvoy(u)), dice = o.dice || [];
    if (!points) add("stop", r.free ? "Enter how many points to work on." : "None of these can be worked on: they were towed or already tried this stage.", r.free ? null : "22.13, 22.32");
    else if (!r.quick && Number(o.n) > r.free) add("stop", `Only ${fmt(r.free)} can be worked on. The rest were towed or already tried this stage.`, "22.13, 22.32");
    const once = `${hex} ${g.key}`, done = !g.dead && ((game.mend || {}).at === key ? game.mend.keys : []).includes(once);
    if (done && points) add("illegal", "The die for this type in this hex was already rolled this stage. One die covers all of them.", "22.25, 22.33");
    if (where !== "field" && site !== where) add("illegal", `There is no ${where === "major" ? "Major" : "Temporary"} Repair Facility at ${hex}. Set one on the hex page if there is.`, "22.31");
    if (where === "field") {
      if (!here.length) add("illegal", "Field Repair needs a friendly unit in the hex.", "22.22");
      if (g.dead && !r.squads.length) add("illegal", game.side === "cw" ? "Destroyed tanks are repaired in the field only by a Tank Delivery Squadron, and only Commonwealth ones." : "Destroyed tanks are repaired in the field only by the Mobile Tank Repair Squad, and only German ones.", "22.41, 22.62, 22.7");
      for (const u of r.idle) add("note", `${squadBar(game, u)}.`, null);
    }
    if (o.zoc && where !== "major" && !(where === "temp" && r.city)) add("illegal", "No repairs in an enemy-controlled hex, even with friendly units there.", "22.13a, 22.37");
    if (where !== "major" && weather !== "normal" && weather !== "hot") add("illegal", `No repairs in a ${weather}, except at a Major Repair Facility.`, "22.13d");
    if (Number(o.bombed) && where !== "field" && !r.city) add("illegal", "A facility outside a Major City that was hit hard enough to lose a level repairs nothing this stage.", "22.34b");
    if (r.city && where !== "field" && E.cityLoss(game, hex) && !g.dead) add("note", `The record shows damage to this city: +${E.cityLoss(game, hex)} on the die.`, "22.34a");
    if (Number(o.bombed) && g.dead && r.city && where !== "field") add("note", "The rules add bombing to the die only for broken-down vehicles, so it is left out here.", "22.34a");
    for (const s of ["fuel", "stores"]) { const got = have(game, hex, s) + sum(payers, (u) => u.cargo[s] || 0); if (got < cost[s]) add("illegal", `${hex} needs ${fmt(cost[s])} ${s} and has ${fmt(got)}. Only points paid for may be tried.`, g.dead ? "22.42" : "22.26, 22.35"); }
    if (points && (g.dead ? dice.length !== points || !dice.every(die) : !die(o.die))) add("stop", g.dead ? `Roll one die for each tank: ${points} in all.` : "Roll one die.", g.dead ? "22.43" : null);
    return E.action(game, `Repair at ${hex}: ${g.label}`, issues, (n, lines) => {
      for (const s of ["fuel", "stores"]) if (cost[s]) { const short = E.pay(n, hex, payers.map((u) => u.id), s, cost[s]); lines.push(`${fmt(cost[s] - short)} ${s} used${short ? `, ${fmt(short)} short` : ""}`); }
      const res = g.dead ? dice.map((d) => r.result(d)) : [r.result(o.die)], fixed = sum(res, (x) => x.fixed), junk = sum(res, (x) => x.junk), size = (m) => info(m).truck;
      const rank = (m) => (size(m) === o.pick ? 0 : 1), only = where === "field" && g.cat === "truck" ? (m) => (size(m) === "heavy") === !!res[0].big : () => true;
      // The points worked on, chosen size first; then the repaired and junked ones come out of those.
      let left = points; const work = [];
      for (const m of n.markers.filter((x) => g.lots.some((y) => y.id === x.id) && fresh(n, x, where)).sort((a, b) => rank(a) - rank(b))) { if (!left) break; const x = split(n, m, Math.min(left, m.n)); left -= x.n; work.push(x); }
      let up = fixed, lost = junk; const back = [];
      for (const m of [...work]) { if (!up) break; if (!only(m)) continue; const x = split(n, m, Math.min(up, m.n)); up -= x.n; back.push(x); if (x !== m) work.push(x); }
      for (const m of [...work]) { if (!lost) break; if (back.includes(m)) continue; const x = split(n, m, Math.min(lost, m.n)); lost -= x.n; drop(n, x); }
      for (const m of n.markers) if (work.includes(m) && !back.includes(m)) m.tried = key;
      if (!g.dead) n.mend = { at: key, keys: [...((n.mend || {}).at === key ? n.mend.keys : []), once] };
      for (const u of r.squads) { n.units[u.id].stage.helped = true; lines.push(`${u.name} helped`); }
      lines.push(`${g.dead ? `Rolled ${dice.join(", ")}` : `Rolled ${o.die}`}${r.mod ? ` (${r.mod > 0 ? "+" : "\u2212"}${Math.abs(r.mod)})` : ""}: ${fmt(fixed)} of ${fmt(points)} repaired${junk ? `, ${fmt(junk)} lost for good` : ""}`);
      const names = new Set(back.map((m) => { drop(n, m); return putBack(n, m, lines); })); if (names.size) lines.push(`Now at ${hex}: ${[...names].join(", ")}. They need fuel to move (22.5)`);
      tidy(n);
    }, { r });
  }

  /** Repaired trucks become a convoy; anything else becomes Replacement Points that need no training (22.5). */
  function putBack(n, m, lines = [], word = "Repaired") {
    const i = info(m), idle = (u) => !u.train && normHex(u.hex) === m.hex && !u.parent && !spent(u) && !u.stage.moved;
    if (i.truck) {
      let u = Object.values(n.units).find((x) => E.isConvoy(x) && x.fixed && x.name.startsWith(word) && (x.nat || "") === (i.nat === "de" ? "German" : i.nat === "it" ? "Italian" : "") && idle(x));
      if (!u) { u = { ...E.makeConvoy(`u${++n.seq}`, E.freeName(n, `${word} trucks`, 1), {}, m.hex, n.side), fixed: true, nat: i.nat === "de" ? "German" : i.nat === "it" ? "Italian" : "" }; n.units[u.id] = u; }
      u.trucks[i.truck] += m.n; for (const s of SUPPLIES) u.cargo[s] += (m.cargo || {})[s] || 0;
      // The cargo left with broken-down trucks was rounded, so it can come out a point more than they hold.
      const fits = () => E.truckLoad(u.cargo, u.trucks) <= 1 + 1e-9, cut = [];
      while (!fits()) {
        const s = SUPPLIES.filter((x) => u.cargo[x] > 0).sort((a, b) => u.cargo[b] - u.cargo[a])[0], was = u.cargo[s]; u.cargo[s] = 0;
        if (fits()) { let lo = 0, hi = Math.floor(was); while (lo < hi) { const k = Math.ceil((lo + hi) / 2); u.cargo[s] = k; if (fits()) lo = k; else hi = k - 1; } u.cargo[s] = lo; }
        cut.push(`${fmt(was - u.cargo[s])} ${s}`);
      }
      if (cut.length) lines.push(`${u.name} cannot hold ${cut.join(", ")}, which is lost`);
      return u.name;
    }
    const nat = { cw: "British", de: "German", it: "Italian" }[i.nat] || "", code = i.w ? null : m.code || null;
    let u = Object.values(n.units).find((x) => x.rp && x.name.startsWith(word) && x.cls === i.cat && x.nat === nat && x.code === code && idle(x) && !x.coh && !x.short && !x.dry && !x.flags.noWater && !x.flags.halfRations);
    if (!u) {
      u = { ...E.makeConvoy(`u${++n.seq}`, E.freeName(n, `${word} ${i.cat === "tank" ? "tanks" : i.cat === "recce" ? "recce" : word === "Repaired" ? "SP guns" : "guns"}`, 1), {}, m.hex, n.side), nat, cls: i.cat, code, rp: true, morale: -3, sp: 1, mob: code ? REF.codes[code].mob : "motorized" };
      n.units[u.id] = u;
    }
    const g = u.groups.find((x) => x.w === i.w); if (g) g.toe += m.n; else u.groups.push({ w: i.w, toe: m.n });
    return u.name;
  }

  /* ---------- towing (21.6) ---------- */
  /** `lots`: points by marker id. `how`: phase (10 CP), squad (20 CP, up to 3 tanks) or capture (3 hexes at once, 21.55). */
  function tow(game, { lots = {}, steps = [], startTerrain = "clear", how = "phase", squad = "", zoc }) {
    const [issues, add] = E.issueList(), key = stageKey(game), rulings = rulesOf(game), chosen = game.markers.filter((m) => lots[m.id] > 0), seen = new Set(), once = (l, t, c) => { if (!seen.has(t)) { seen.add(t); add(l, t, c); } };
    const start = chosen.length ? chosen[0].hex : "", sq = how === "squad" ? game.units[squad] : null, newly = sum(chosen.filter((m) => m.towed !== key || m.towBy !== squad), (m) => lots[m.id]);
    const u = E.makeConvoy("tow", "Towed", { medium: 1 }, start, game.side), form = { members: [{ u, p: E.profile(u) }], cpa: 30, anyFoot: false, anyMot: true };
    let cp = 0, prev = startTerrain, last = start, hexes = 0; const costs = [];
    steps.forEach((step, i) => {
      if (!(step.n > 0)) { costs.push(null); if (i === steps.length - 1 && normHex(step.hex)) add("stop", `Step ${i + 1}: enter how many hexes.`); return; }
      const hex = normHex(step.hex), weather = weatherAt(game, validHex(hex) ? hex : last || "C0000"), one = (p) => E.stepCost(step, { rulings, form, weather, engineer: false, prevTerrain: p }), a = one(prev), b = step.n > 1 ? one(step.terrain) : null;
      for (const [t, c] of [...a.bad, ...(b ? b.bad : [])]) once("illegal", `Step ${i + 1}: ${t}`, c);
      for (const t of a.unknown) once("unknown", `Step ${i + 1}: ${t}`, "8.37");
      if (step.zoc && !step.friend) once("illegal", `Step ${i + 1}: vehicles may not be towed into an enemy-controlled hex.`, how === "capture" ? "21.55, 14.53" : "21.64");
      if (hex && !validHex(hex)) once("unknown", `Step ${i + 1}: "${step.hex}" is not a hex number.`, "4.1");
      const c = a.cp + (b ? b.cp * (step.n - 1) : 0); costs.push(c); cp += c; hexes += step.n; prev = step.terrain; if (validHex(hex)) last = hex;
    });
    const end = steps.length ? normHex(steps[steps.length - 1].hex) : "", limit = how === "squad" ? 20 : 10, used = Math.max(0, ...chosen.map((m) => (m.towed === key ? m.towCp || 0 : 0)));
    if (!chosen.length) add("stop", "Choose the vehicles to tow.");
    else if (chosen.some((m) => m.hex !== start)) add("stop", "They must be in the same hex.");
    for (const m of chosen) if (!Number.isInteger(lots[m.id]) || lots[m.id] > m.n) once("stop", `There are ${fmt(m.n)} ${m.what} from ${m.from}.`);
    if (!hexes || !validHex(end)) add("stop", "Enter the hex they end in.");
    if (how === "capture") {
      if (hexes > 3) add("illegal", "At the moment of capture they may be moved at most three hexes.", "21.55, 14.53");
      if (chosen.some((m) => m.towed === key)) add("illegal", "They were already moved this stage. The free move is only for the moment of capture.", "21.55, 14.53");
      if (chosen.some((m) => !info(m).captured)) add("note", "This free move is only for vehicles just taken from the enemy, or taken back.", "21.55");
    } else {
      if (zoc) add("illegal", "Vehicles in an enemy-controlled hex may not be towed. A friendly unit there cancels the enemy's control.", "21.64");
      if (chosen.some((m) => m.tried === key)) add("illegal", "Vehicles that were worked on this stage may not be towed.", "21.62, 21.66");
      if (used + cp > limit) add("illegal", `This route costs ${fmt(cp)} CP. ${used ? `They have ${fmt(Math.max(0, limit - used))} of ${limit} left` : `Towing goes ${limit} CP`} in a Repair Phase.`, how === "squad" ? "22.65" : "21.63");
      if (validHex(end) && !facilityAt(game, end)) add("note", "Towing must go towards the nearest repair facility.", "21.67");
    }
    const goes = rulings.squadTow === "goes";
    if (how === "squad") {
      if (!sq || sq.cls !== "squad" || hexOf(game, sq) !== start) add("stop", "The squadron must be in the same hex.");
      else {
        if (newly + (sq.stage.towN || 0) > 3) add("illegal", "A squadron tows at most three tank points.", "22.65");
        if (chosen.some((m) => info(m).cat !== "tank")) add("illegal", "A squadron tows only tanks.", "22.65");
        if (sq.stage.helped) add("illegal", `${sq.name} already worked on repairs this stage and may not tow.`, "22.65");
        if (goes && spent(sq) + cp > 25) add("illegal", `${sq.name} goes along and has ${fmt(25 - spent(sq))} CP left.`, "22.63");
      }
    }
    return E.action(game, `Towed: ${start || "?"} to ${end || "?"}`, issues, (n, lines) => {
      for (const c of chosen) {
        const m = split(n, n.markers.find((x) => x.id === c.id), lots[c.id]), again = m.towed === key;
        m.hex = end; m.towCp = (again ? m.towCp || 0 : 0) + (how === "capture" ? 0 : cp); m.towed = key; if (!again) delete m.towBy; if (sq) m.towBy = sq.id; if (how === "capture") m.grabbed = true; else delete m.grabbed;
      }
      lines.push(`${chosen.map((m) => `${fmt(lots[m.id])} ${m.what}${m.dead ? " (destroyed)" : ""}`).join(", ")}: ${how === "capture" ? "moved when captured, no CP" : `${fmt(cp)} of ${limit} CP`}`);
      if (sq) { const x = n.units[sq.id]; x.towedAt = key; x.stage.towN = (x.stage.towN || 0) + newly; if (goes) { x.hex = end; x.stage.own += cp; lines.push(`${x.name} goes along: ${fmt(cp)} CP`); if (x.parent && end !== start) { x.parent = null; lines.push(`${x.name} was still attached, so it is now detached. No CP was charged for that (19.43).`); } } }
      tidy(n);
    }, { cp, costs, limit, used });
  }

  /** What could be worked on now, for the turn page. */
  const repairable = (game) => sum(game.markers.filter((m) => fresh(game, m, facilityAt(game, m.hex) ? "facility" : "field")), (m) => m.n);

  Object.assign(E, { putBack, markerInfo: info, repairGroups: groupsAt, addMarker, addSquad, squadBar, facilityAt, facilityRaw, repairPlan, recordRepair, tow, repairable, natNames: NAT });
})(typeof window !== "undefined" ? window : globalThis);
