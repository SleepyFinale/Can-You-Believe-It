/* What a full campaign adds: mandatory and voluntary withdrawals (20.8, 20.9), returns, arrivals that were missed,
 * the victory score (64.7), Rommel (31), and travel in the Tripoli and Tunisia boxes (8.8).
 * game.gone = { picks: { row: [unit ids] }, list: units off the map, skip: arrivals set aside, trucks: rows whose trucks came, vol: voluntary withdrawals }.
 * game.score = { hold: { place: "cw"|"ax" }, rp: { cw, ax }, vol }. game.rommel = { hex, at, cp }. unit.trip = { from, to, need, done }. */
(function (root) {
  "use strict";
  const E = root.CNA, { REF, sum, fmt, normHex, validHex, topOf, stageKey } = E, C = REF.campaign;
  const rulesOf = (g) => ({ ...E.defaultRulings(), ...g.rulings }), hexOf = (g, u) => normHex(topOf(g, u).hex), spent = (u) => u.stage.own + u.stage.enemy, ord = (gt, ops) => 3 * gt + (ops || 1);
  const cityOf = (name) => REF.places.find((p) => p.name === name).hexes, REAR = [...cityOf("Alexandria"), ...cityOf("Cairo")];
  const some = (n, one) => `${fmt(n)} ${one}${n === 1 ? "" : "s"}`;
  const gone = (g) => ({ picks: {}, list: [], skip: [], trucks: [], vol: [], ...(g.gone || {}) }), goneRef = (n) => (n.gone = gone(n));
  const rowKey = (s) => `${s.gt}/${s.ops}: ${s.text}`;

  /* ---------- strength and trucks of what leaves ---------- */
  const tree = (g, ids) => [...new Map(ids.flatMap((id) => (g.units[id] ? E.membersOf(g, id) : [])).map((u) => [u.id, u])).values()];
  const truckValue = (list) => sum(list, (u) => 0.5 * u.trucks.light + u.trucks.medium + 2 * u.trucks.heavy);
  /** TOE now and at most. `gap` when a printed maximum is missing, so nothing is claimed. */
  function strength(list) {
    const men = list.filter((u) => !["convoy", "squad"].includes(u.cls) && !u.rp), known = men.filter((u) => u.max > 0), toe = sum(known, (u) => Math.min(u.max, E.toeOf(u))), max = sum(known, (u) => u.max);
    return { toe, max, gap: men.some((u) => !(u.max > 0) && !u.hq), pct: max ? 100 * toe / max : null, short: Math.max(0, Math.ceil(0.75 * max - 1e-9) - toe) };
  }
  const leastTrucks = (s) => Number((/at least (\d+)/.exec(s.trucks || "") || [])[1]) || 0;
  /** "4 light, 6 medium, 1 heavy" to Truck Points. */
  const trucksIn = (text) => Object.fromEntries(E.TRUCKS.map((t) => [t, Number((new RegExp(`(\\d+) ${t}`).exec(text || "") || [])[1]) || 0]));

  /** Withdrawals still to come, soonest first, and any whose date passed with units still marked for them. */
  function withdrawals(game, ahead = 8) {
    if (game.side !== "cw") return [];
    const g = gone(game), now = ord(game.gt, game.ops);
    return REF.schedule.filter((s) => s.side === "cw" && s.what === "withdraw").map((s) => {
      const key = rowKey(s), ids = (g.picks[key] || []).filter((id) => game.units[id]), units = tree(game, ids), left = ord(s.gt, s.ops) - now;
      return { s, key, ids, units, left, done: g.list.some((x) => x.key === key), ...strength(units), trucks: truckValue(units), least: leastTrucks(s), away: units.filter((u) => !REAR.includes(hexOf(game, u))) };
    }).filter((x) => !x.done && !g.skip.includes(x.key) && x.left <= 3 * ahead && (x.left >= 0 || x.ids.length || ord(x.s.gt, x.s.ops) >= began(game))).sort((a, b) => a.left - b.left);
  }
  function setPicks(game, key, ids) {
    const [issues] = E.issueList(), names = ids.map((id) => game.units[id].name);
    return E.action(game, `Units for the withdrawal of ${key}`, issues, (n, lines) => { const g = goneRef(n); if (ids.length) g.picks[key] = ids; else delete g.picks[key]; lines.push(names.length ? names.join(", ") : "None chosen"); });
  }
  /** Take units off the map and keep them for a later return. */
  function takeOff(n, ids, entry) {
    const out = {}; for (const u of tree(n, ids)) out[u.id] = u; for (const id of Object.keys(out)) delete n.units[id];
    for (const u of Object.values(n.units)) if (u.parent && out[u.parent]) u.parent = null; for (const u of Object.values(out)) if (u.parent && !out[u.parent]) u.parent = null;
    const g = goneRef(n); g.list.push({ n: ++n.seq, gt: n.gt, ops: n.ops, ...entry, units: out }); if (entry.key) delete g.picks[entry.key]; return Object.values(out);
  }
  /** `lost`: they could not meet the terms, so they are eliminated and never return (20.83). */
  function sendAway(game, key, { lost } = {}) {
    const [issues, add] = E.issueList(), x = withdrawals(game, 111).find((y) => y.key === key); if (!x) { add("stop", "Choose the withdrawal."); return E.action(game, "Withdrawal", issues, () => {}); }
    const names = x.ids.map((id) => game.units[id].name).join(", "); if (!x.ids.length) add("stop", "Choose the units that leave.", "20.81");
    if (x.ids.length && !lost) {
      if (x.away.length) add("illegal", `${some(x.away.length, "unit")} not in Cairo or Alexandria: ${x.away.slice(0, 3).map((u) => u.name).join(", ")}${x.away.length > 3 ? " and more" : ""}.`, "20.83");
      if (x.pct != null && x.pct < 75 - 1e-9) add("illegal", `They are at ${fmt(Math.floor(x.pct))}% of their TOE and need 75%: ${some(x.short, "more point")}. If none of that type reaches 75%, send the strongest.`, "20.82, 20.85");
      if (x.gap) add("note", "A unit has no printed maximum. Check its strength by hand.", "20.82");
      if (x.trucks < x.least) add("illegal", `Their trucks are worth ${fmt(x.trucks)} points and ${fmt(x.least)} must go. Light trucks count half, heavy ones double.`, "4.43");
      if (x.left < 0) add("illegal", "Their date has passed, so they are eliminated and do not return.", "20.83");
      if (x.left > 0) add("note", `They are due in ${some(x.left, "stage")}. They may leave early only if they are not needed, since they return on a fixed date.`, "20.83");
    }
    if (lost) add("note", "They are eliminated, and may not return later.", "20.83");
    return E.action(game, `${lost ? "Eliminated instead of withdrawn" : "Withdrawn"}: ${names || "nobody"}`, issues, (n, lines) => { const out = takeOff(n, x.ids, { key, ...(lost ? { lost: true } : {}) }); lines.push(`${some(out.length, "unit")}, ${fmt(sum(out, E.toeOf))} TOE, trucks worth ${fmt(x.trucks)}`); });
  }
  /** Units that may come back. */
  const absent = (game) => gone(game).list.filter((x) => !x.lost).flatMap((x) => Object.values(x.units).map((u) => ({ u, from: x })));
  const returns = (game, ahead = 4) => (game.side === "cw" ? REF.schedule.filter((s) => s.side === "cw" && s.what === "return" && !gone(game).trucks.includes(rowKey(s)) && !gone(game).skip.includes(rowKey(s)) && ord(s.gt, s.ops) - ord(game.gt, game.ops) <= 3 * ahead && ord(s.gt, s.ops) >= Math.max(began(game), ord(game.gt, game.ops) - 9)) : []);
  function bringBack(game, { ids, hex, full, key }) {
    const [issues, add] = E.issueList(), all = absent(game), pick = all.filter((x) => ids.includes(x.u.id)), h = normHex(hex), row = key && REF.schedule.find((s) => rowKey(s) === key), vol = pick.filter((x) => x.from.vol);
    if (!pick.length) add("stop", "Choose who returns."); if (!validHex(h)) add("stop", "Enter the hex where they arrive."); else if (!REAR.includes(h)) add("illegal", "Units return at Cairo or Alexandria.", "20.14");
    if (row && ord(row.gt, row.ops) > ord(game.gt, game.ops)) add("illegal", `They are due in Game-Turn ${row.gt}, stage ${row.ops}.`, "4.43"); if (vol.length) add("cost", `Returning ${some(vol.length, "unit")} withdrawn by choice costs 2 Victory Points each.`, "20.9, 64.75");
    const kept = pick.length > 0 && pick.every((x) => x.from.due); if (row && /only|each with|training|Scorpion/i.test(row.text) && !(kept && !/training/i.test(row.text))) add("note", `The schedule gives them special strengths: ${row.text}. Set those after they arrive.`, "4.43");
    return E.action(game, `Returned: ${pick.slice(0, 4).map((x) => x.u.name).join(", ")}${pick.length > 4 ? ` and ${pick.length - 4} more` : ""} at ${h}`, issues, (n, lines) => {
      let lost = false; const g = goneRef(n), by = [], new_ = row ? trucksIn(row.trucks) : {}, swap = sum(Object.values(new_)) > 0;
      for (const { u, from } of pick) {
        const x = E.clone(u); Object.assign(x, { hex: h, coh: 0, stage: E.emptyStage(), flags: E.emptyFlags(), short: 0, dry: 0 }); if (x.parent && !pick.some((y) => y.u.id === x.parent)) x.parent = null;
        if (full && !from.due && x.max > E.toeOf(x)) { if (x.groups.length === 1) x.groups[0].toe = x.max; else by.push(x.name); } if (swap) { x.trucks = { light: 0, medium: 0, heavy: 0 }; if (Object.values(x.cargo).some((c) => c > 0)) lost = true; x.cargo = E.noStock(); } x.fuel = E.tankCapacity(x, rulesOf(n)); n.units[x.id] = x;
      }
      if (swap) { const x = n.units[(pick.find((y) => y.u.hq && !n.units[y.u.id].parent) || pick[0]).u.id]; x.trucks = new_; x.fuel = E.tankCapacity(x, rulesOf(n)); lines.push(`${x.name} has the trucks the schedule lists: ${row.trucks}`); if (lost) lines.push("What their old trucks carried is gone with those trucks"); }
      for (const e of g.list) for (const x of pick) delete e.units[x.u.id]; for (const e of g.list) for (const u of Object.values(e.units)) if (u.parent && !e.units[u.parent]) u.parent = null; g.list = g.list.filter((e) => e.lost || e.key || Object.keys(e.units).length); if (key) g.trucks.push(key);
      for (const v of g.vol) if (!v.back && vol.some((x) => x.u.id === v.id)) v.back = n.gt; if (by.length) lines.push(`Enter the strength of ${by.join(", ")} by hand: they have several types of TOE`); lines.push("Full tanks, Cohesion 0");
    });
  }

  /* ---------- voluntary withdrawals (20.9, 64.75) ---------- */
  function mayLeave(game, u) {
    if (game.side !== "cw" || u.hq || !["infantry", "tank", "recce", "artillery", "anti_tank"].includes(u.cls) || u.rp || !(u.sp >= 1) || (u.code && E.codeOf(u).company)) return "Only combat units of battalion size, other than anti-aircraft, earn points.";
    if (!REAR.includes(hexOf(game, u)) || spent(u)) return "It must start the stage in Alexandria or Cairo.";
    if (u.max > 0 && E.toeOf(u) < 0.75 * u.max - 1e-9) return "It is below 75% of its TOE."; const v = gone(game).vol.filter((x) => x.id === u.id && x.back).pop(); return v && game.gt < v.back + 24 ? `It came back in Game-Turn ${v.back} and may not leave again before Game-Turn ${v.back + 24}.` : "";
  }
  function leaveByChoice(game, ids) {
    const [issues, add] = E.issueList(), list = ids.map((id) => game.units[id]).filter(Boolean); if (!list.length) add("stop", "Choose who leaves."); for (const u of list) { const no = mayLeave(game, u); if (no) add("illegal", `${u.name}: ${no}`, "64.75"); }
    return E.action(game, `Withdrawn by choice: ${list.map((u) => u.name).join(", ") || "nobody"}`, issues, (n, lines) => { takeOff(n, ids, { vol: true }); const g = goneRef(n); for (const u of list) g.vol.push({ id: u.id, name: u.name, gt: n.gt }); lines.push("Half a Victory Point for each Game-Turn away, up to 3 for each unit"); });
  }
  const volPoints = (game) => sum(gone(game).vol, (v) => Math.min(3, 0.5 * Math.max(0, (v.back || game.gt) - v.gt)) - (v.back ? 2 : 0));

  /* ---------- arrivals ---------- */
  const began = (game) => { const e = game.log[0]; return e ? ord(e.gt, e.ops) : ord(game.gt, game.ops); };
  /** Units whose stage passed since the game began and that are neither here, withdrawn, nor set aside. */
  function missed(game) {
    const g = gone(game), have = new Set([...Object.values(game.units), ...g.list.flatMap((x) => Object.values(x.units))].map((u) => u.ref)), now = ord(game.gt, game.ops), from = Math.max(began(game), now - 9);
    return Object.entries(REF.units).map(([k, u]) => [k, u, E.arrivalOf(game, k)]).filter(([k, u, a]) => u.side === game.side && Array.isArray(a) && !have.has(k) && !g.skip.includes(k) && ord(a[0], a[1]) < now && ord(a[0], a[1]) >= from).map(([k]) => k);
  }
  const setAside = (game, keys) => { const [issues, add] = E.issueList(); if (!keys.length) add("stop", "Nothing is late."); return E.action(game, `${some(keys.length, "schedule entry").replace("entrys", "entries")} set aside`, issues, (n) => { const g = goneRef(n); g.skip = [...new Set([...g.skip, ...keys])]; }); };
  /** Units removed by hand are not arrivals that were missed. */
  const forget = (n, units) => { const refs = units.map((u) => u.ref).filter(Boolean); if (refs.length) { const g = goneRef(n); g.skip = [...new Set([...g.skip, ...refs])]; } };
  /** Trucks that the schedule brings with an arriving unit, or on their own. */
  /** An entry that lists trucks for two units is two lots, each given to its own unit. */
  const lots = (s) => { const list = String(s.trucks || "").split(";").map((t) => t.trim()).filter(Boolean); return list.length < 2 ? [s] : list.map((t, i) => ({ ...s, trucks: t, text: i ? `${s.text}, trucks ${(/for .+$/.exec(t) || [t])[0]}` : s.text })); };           // the first keeps the key that older saves know
  const truckRows = (game) => [...REF.schedule, ...((E.setupOf && E.setupOf(game) || {}).lorries || [])].filter((s) => s.side === game.side && s.what === "arrive" && ord(s.gt, s.ops) <= ord(game.gt, game.ops) && ord(s.gt, s.ops) >= Math.max(began(game), ord(game.gt, game.ops) - 9)).flatMap(lots).filter((s) => !gone(game).skip.includes(rowKey(s)) && sum(Object.values(trucksIn(s.trucks))) > 0 && !gone(game).trucks.includes(`T ${rowKey(s)}`));
  function giveTrucks(game, { key, id }) {
    const [issues, add] = E.issueList(), s = truckRows(game).find((x) => rowKey(x) === key), fresh = id === "new", u = fresh ? { ...E.makeConvoy("new", E.nextConvoy(game), {}, game.side === "ax" ? "" : REF.places.find((p) => p.name === "Cairo").hexes[0], game.side), ...(game.side === "ax" ? { camp: "Tripoli" } : {}) } : game.units[id], t = s ? trucksIn(s.trucks) : {}; if (!s) add("stop", "Those trucks have already come."); if (!u) add("stop", "Choose the unit that brings them.");
    else { const h = hexOf(game, u), ok = game.side === "ax" ? topOf(game, u).camp === "Tripoli" && !validHex(h) : REF.places.some((p) => ["Cairo", "Alexandria"].includes(p.name) && p.hexes.includes(h)); if (!ok) add("illegal", game.side === "ax" ? `They arrive at Tripoli, and ${u.name} is elsewhere. At most ten Truck Points may go on to Benghazi with a unit that lands there.` : `They arrive in Cairo or Alexandria. ${u.name} is elsewhere.`, game.side === "ax" ? "20.15" : "20.14"); }
    return E.action(game, `Trucks with ${s ? s.text : "arrivals"}`, issues, (n, lines) => { if (fresh) id = `u${++n.seq}`; if (fresh) n.units[id] = { ...E.clone(u), id }; const x = n.units[id], was = E.tankCapacity(x, rulesOf(n)); for (const k of E.TRUCKS) x.trucks[k] += t[k]; x.fuel = (x.fuel || 0) + E.tankCapacity(x, rulesOf(n)) - was; goneRef(n).trucks.push(`T ${key}`); lines.push(`${u.name}: ${E.TRUCKS.filter((k) => t[k]).map((k) => `${t[k]} ${k}`).join(", ")}, their tanks full`); });
  }
  /** 20.15: one battalion or two companies, and ten Truck Points, may land at Benghazi instead of Tripoli. */
  function toBenghazi(game, { ids, clear }) {
    const [issues, add] = E.issueList(), list = ids.map((id) => game.units[id]).filter(Boolean), all = tree(game, ids), sp = sum(list, (u) => E.spOf(game, u)), trucks = sum(all, E.truckTotal), port = E.portNow(game, "Benghazi"), small = list.filter((u) => !E.isConvoy(u) && E.spOf(game, u) === 0).length, hex = REF.sea.ports.Benghazi.hexes[0];
    if (game.side !== "ax") add("stop", "Only the Axis lands at Benghazi."); if (!list.length) add("stop", "Choose who lands there."); if (list.some((u) => u.camp !== "Tripoli" || validHex(hexOf(game, u)) || u.trip)) add("stop", "They must be arriving at Tripoli.");
    if (!clear) add("illegal", "No Commonwealth land combat unit may be west of Mersa Matruh, or in it. Tick the box if that is so.", "20.15"); if (sp > 1 || (sp === 1 && small) || small > 2) add("illegal", "At most one battalion or two companies may land there.", "20.15"); if (trucks > 10) add("illegal", `At most ten Truck Points may go with them. This is ${fmt(trucks)}.`, "20.15");
    if (port.level < 3) add("illegal", `Benghazi is at level ${fmt(port.level)} and must be at least 3.`, "20.15"); E.checkPort(game, "Benghazi", { spIn: sp, cut: sp, zero: small }, add, "20.15"); add("note", "Only units that arrive in this stage may do this.", "20.15");
    return E.action(game, `Landed at Benghazi: ${list.map((u) => u.name).join(", ") || "nobody"}`, issues, (n) => { E.usePort(n, "Benghazi", { spIn: sp, cut: sp, zero: small }); for (const u of all) { n.units[u.id].hex = hex; delete n.units[u.id].camp; } });
  }

  /* ---------- the score (64.7) ---------- */
  function score(game) {
    const s = { hold: {}, rp: {}, vol: null, ...(game.score || {}) }, own = game.side;
    const unused = sum(E.itemsOf(game).filter(([, x]) => x.cat !== "truck" && !(own === "cw" && x.cat === "infantry")), ([k]) => E.unusedPoints(game, k));
    const rp = { cw: s.rp.cw == null && own === "cw" ? unused : s.rp.cw, ax: s.rp.ax == null && own === "ax" ? unused : s.rp.ax }, vol = own === "cw" ? volPoints(game) : s.vol, held = (k) => sum(C.hold.filter((p) => s.hold[p.name] === k), (p) => p[k]);
    const cw = held("cw") + (rp.cw || 0) + (vol || 0), ax = held("ax") + (rp.ax || 0), unknown = [rp.cw == null ? "Commonwealth unused points" : "", rp.ax == null ? "Axis unused points" : "", vol == null ? "Commonwealth voluntary withdrawals" : ""].filter(Boolean);
    const result = (a, b) => { const hi = Math.max(a, b), lo = Math.min(a, b); if (hi === lo) return { level: "Draw", ratio: 1, who: "" }; const who = a > b ? "Commonwealth" : "Axis"; if (lo <= 0) return { level: "Smashing", ratio: null, who }; const ratio = hi / lo; return { ratio, who, level: C.levels.find((l) => l.max == null || ratio <= l.max + 1e-9).level }; };
    const swing = C.hold.map((p) => { const now = s.hold[p.name], c = cw - (now === "cw" ? p.cw : 0), a = ax - (now === "ax" ? p.ax : 0); return { ...p, now: now || "", cwTake: result(c + p.cw, a), axTake: result(c, a + p.ax) }; });
    return { cw, ax, vol, rp, unused, unknown, places: swing, ...result(cw, ax) };
  }
  /** The shorter scenarios (60.8, 61.8, 62.8, 63.9): the same record of who holds what, judged by each scenario's own rule. Null for the campaigns. */
  const CLAIMS = {
    graziani: { cite: "60.81", ax: [["Strategic", [["Alexandria", "Cairo"]]], ["Decisive", ["Mersa Matruh", "Siwa"]], ["Tactical", ["Sidi Barrani", "Sollum", "Fort Maddalena", "Giarabub"]]], cw: [["Strategic", ["Tobruk"]], ["Decisive", ["Bardia", "Fort Maddalena", "Sidi Omar", "Sollum", "Siwa"]], ["Tactical", ["Sollum", "Halfaya Pass", "Siwa"]]], note: "Only places a side took and still holds count, by a combat unit in supply: the Axis from Tobruk (for Alexandria or Cairo, from map D), the Commonwealth from Alexandria or Cairo." },
    "race-for-tobruk": { cite: "61.8", ax: [["Strategic", ["Benghazi", "Tobruk", "Bardia", "A place in Egypt", "A second place in Egypt"]], ["Decisive", ["Tobruk", "Bardia"]], ["", ["Tobruk"]]], cw: [["Smashing", ["Benghazi", "Tobruk", "Bardia"]]], rest: "cw", note: "If the Axis does not hold Tobruk at the end, the Commonwealth wins." },
  };
  const POINTS = {
    "italian-campaign": { cite: "60.82", level: () => "", note: "Holders must be combat units that can trace supply back to Cairo or Tripoli. If no Italian combat unit on the map can trace a Supply Line, the Commonwealth wins a Strategic Victory whatever the points." },
    crusader: { cite: "62.8", level: (d) => (d >= 10 ? "Strategic" : d >= 6 ? "Decisive" : "Tactical"), note: "The difference decides: up to 5 Tactical, 6 to 9 Decisive, 10 or more Strategic." },
    "long-retreat": { cite: "63.92", only: "ax", level: (d) => (d >= 10 ? "Strategic" : d >= 4 ? "Substantive" : "Marginal"), note: "Only the Axis scores. 1 to 3 points are Marginal, 4 to 9 Substantive, 10 or more Strategic. With none, the Commonwealth wins." },
  };
  const BRIGADE = "Alexandria, with an Axis brigade", SIDES = { cw: "Commonwealth", ax: "Axis" }, short = (g) => ({ hold: {}, toe: {}, ...(g.score || {}) });
  const scorePlaces = (id) => (CLAIMS[id] ? [...new Set([...CLAIMS[id].ax, ...CLAIMS[id].cw].flatMap((x) => x[1]).flat())] : POINTS[id] ? C.short[id].map((p) => p.name) : id === "last-chance" ? [BRIGADE] : C.hold.map((p) => p.name));
  function shortScore(game) {
    const id = game.scenario, s = short(game), win = (who, level) => ({ who: SIDES[who] || "", level, text: who ? `${SIDES[who]} ${level ? `${level} ` : ""}Victory` : "Draw" });
    if (CLAIMS[id]) {
      const c = CLAIMS[id], met = (who, list) => list.every((p) => [p].flat().some((k) => s.hold[k] === who)), best = (who) => c[who].find(([, list]) => met(who, list)), a = best("ax"), w = best("cw");
      const claims = ["ax", "cw"].flatMap((who) => c[who].map(([level, list]) => ({ side: SIDES[who], level: level || "Victory", needs: list.map((p) => [p].flat().join(" or ")).join(", "), met: met(who, list) })));
      return { kind: "claims", cite: c.cite, note: c.note, claims, places: scorePlaces(id).map((name) => ({ name, now: s.hold[name] || "" })), ...(a && w ? { who: "", level: "", text: `Both sides meet a condition: Axis ${a[0]}, Commonwealth ${w[0]}` } : a ? win("ax", a[0]) : w ? win("cw", w[0]) : c.rest ? win(c.rest, "") : { who: "", level: "", text: "No victory yet" }) };
    }
    if (POINTS[id]) {
      const p = POINTS[id], places = C.short[id].map((x) => ({ ...x, now: s.hold[x.name] || "" })), of = (k) => sum(places.filter((x) => x.now === k), (x) => x[k]), cw = of("cw"), ax = of("ax"), d = Math.abs(cw - ax);
      return { kind: "points", cite: p.cite, note: p.note, only: p.only, places, cw, ax, ...(p.only ? (ax ? win("ax", p.level(ax)) : win("cw", "")) : d ? win(cw > ax ? "cw" : "ax", p.level(d)) : win("", "")) };
    }
    if (id === "last-chance") {
      const sheet = game.side === "ax" ? "E" : "D", mine = sum(Object.values(game.units).filter((u) => hexOf(game, u)[0] === sheet && validHex(hexOf(game, u)) && !E.isConvoy(u) && !/layforce|\bSAS\b/i.test(`${u.name} ${(REF.units[u.ref] || {}).sheet || ""}`)), (u) => E.ownToe(u)), toe = { ...s.toe }; if (toe[game.side] == null) toe[game.side] = mine;
      const known = toe.cw != null && toe.ax != null, d = known ? toe.ax - toe.cw : 0;
      return { kind: "toe", cite: "63.91", mine, toe, places: [{ name: BRIGADE, now: s.hold[BRIGADE] || "" }], note: "The Axis counts its TOE points of every type on map E, the Commonwealth its TOE points on map D, without Layforce and SAS. The higher total wins. An Axis unit of at least brigade size in Alexandria wins outright, in supply or not.", ...(s.hold[BRIGADE] === "ax" ? win("ax", "Strategic") : !known ? { who: "", level: "", text: "Enter the enemy's total" } : d ? win(d > 0 ? "ax" : "cw", "Tactical") : win("", "")) };
    }
    return null;
  }
  function setScore(game, change) {
    if (change.toe) return E.action(game, "TOE points on the far map entered", E.issueList()[0], (n) => { const now = { hold: {}, rp: {}, ...(game.score || {}) }; n.score = { ...now, toe: { ...now.toe, ...change.toe } }; }); const [issues] = E.issueList(), now = { hold: {}, rp: {}, ...(game.score || {}) }; return E.action(game, change.place ? `${change.place}: ${change.who === "cw" ? "Commonwealth" : change.who === "ax" ? "Axis" : "nobody"} holds it` : "Victory Points entered", issues, (n) => { n.score = change.place ? { ...now, hold: { ...now.hold, [change.place]: change.who } } : "vol" in change ? { ...now, vol: change.vol } : { ...now, rp: { ...now.rp, ...change.rp } }; }); }

  /* ---------- Rommel (31) ---------- */
  const rommelDue = (game) => game.side === "ax" && ord(game.gt, game.ops) >= ord(20, 2), rommelHex = (game) => (game.rommel && E.guideOf(game).awayAt !== game.gt && !E.guideOf(game).away ? game.rommel.hex : ""), rommelCp = (game) => (game.rommel && game.rommel.at === stageKey(game) ? game.rommel.cp : 0);
  function moveRommel(game, { hex, cp }) {
    const [issues, add] = E.issueList(), h = normHex(hex), was = rommelCp(game), k = Number(cp) || 0; if (game.side !== "ax") add("stop", "Rommel serves the Axis."); if (E.rommelState && E.rommelState(game).gone) add("stop", "Rommel was taken in a raid. He is out of the game.", "27.92"); if (!validHex(h)) add("stop", "Enter Rommel's hex."); if (was + k > 60) add("illegal", `Rommel has 60 CP. This makes ${fmt(was + k)}.`, "31.0"); if (game.gt * 10 + game.ops < 202) add("illegal", "Rommel arrives in Game-Turn 20, stage 2.", "4.43");
    const left = Object.values(game.units).filter((u) => u.stage.rommel && hexOf(game, u) !== h); if (left.length) add("cost", `He leaves ${left.map((u) => u.name).join(", ")}, so their CPA is no longer raised. CP already spent beyond their own CPA earn Disorganization.`, "31.0");
    return E.action(game, `Rommel ${game.rommel ? "moves" : "is placed"} at ${h}`, issues, (n, lines) => { n.rommel = { hex: h, at: stageKey(n), cp: was + k }; for (const u of left) { const x = n.units[u.id], cpa = E.workCpa(game, u.id); delete x.stage.rommel; const now = E.workCpa(n, u.id), over = (c) => (c == null ? 0 : Math.max(0, spent(u) - c)), dp = u.cpaSet != null ? 0 : over(now) - over(cpa); if (dp > 0) { x.coh -= dp; lines.push(`${u.name}: ${fmt(dp)} Disorganization for CP beyond its own CPA of ${fmt(now)}`); } } });
  }
  function rommelWith(game, ids) {
    const [issues, add] = E.issueList(), list = tree(game, ids).filter((u) => !["convoy", "squad"].includes(u.cls)), at = rommelHex(game); if (!at) add("stop", "Place Rommel first."); if (!list.length) add("stop", "Choose the units he stays with.");
    if (at && list.some((u) => hexOf(game, u) !== at)) add("illegal", `They must start the stage in his hex, ${at}.`, "31.0"); if (list.some((u) => spent(u) || u.stage.moved)) add("illegal", "He must be with them from the start of the stage. Some have already spent CP.", "31.0"); if (list.some((u) => u.cpaSet != null)) add("note", "A CPA set by hand is not changed.", null);
    add("note", "He must stay with them for the whole stage and move when they move. Fuel in the tanks is not raised.", "31.0"); return E.action(game, `Rommel stays with ${ids.map((id) => (game.units[id] || {}).name).filter(Boolean).join(", ") || "nobody"}`, issues, (n, lines) => { for (const u of list) n.units[u.id].stage.rommel = true; lines.push(`CPA up by 5 this stage for ${some(list.length, "unit")}`); });
  }

  /* ---------- off the map (8.8) ---------- */
  const BOXES = ["Tunis", "Gabes", "Tripoli", "Tripolitania"], EDGE = "A2802", MAP = "the map";
  function stagesFor(from, to, cpa) { const r = C.offMap.find((x) => (x.from === from && x.to === to) || (x.from === to && x.to === from)); return r ? r.stages[cpa >= 25 ? 0 : cpa >= 15 ? 1 : 2] : null; }
  const whereOff = (game, u) => (hexOf(game, u) === EDGE ? MAP : validHex(hexOf(game, u)) ? "" : topOf(game, u).trip ? "" : topOf(game, u).camp || "");
  function tripOf(game, u) {
    const place = E.inPlace(game, u.id), list = place.filter((m) => m.p.cpa != null), cpa = list.length ? Math.min(...list.map((m) => m.p.cpa)) : null;
    return { cpa, all: E.membersOf(game, u.id) };
  }
  /** One stage of travel: set out, go on, or turn back. */
  function travel(game, { id, to, back }) {
    const [issues, add] = E.issueList(), u = game.units[id], rulings = rulesOf(game); if (!u || u.parent) { add("stop", "Choose a unit that is not attached."); return E.action(game, "Travel off the map", issues, () => {}); }
    const old = u.trip, at = whereOff(game, u), { cpa, all } = tripOf(game, u), trip = old ? (back ? { from: old.to, to: old.from, need: old.need, done: old.need - old.done } : old) : { from: at, to, need: stagesFor(at, to, cpa || 0), done: 0 };
    if (game.side !== "ax") add("stop", "Only Axis units may enter the Tripoli and Tunisia boxes.", "8.82"); if (!old && !BOXES.includes(at) && at !== MAP) add("stop", `It must be in one of the boxes, or start the stage in ${EDGE}.`, "8.85"); else if (!trip.need) add("stop", "Choose where it goes.");
    if (!cpa && u.rp) add("stop", "Say first on the Replacements page which unit these points are for. They move at its CPA.", "20.42"); else if (!cpa) add("stop", `${u.name} cannot move: its CPA is ${cpa == null ? "unknown" : 0}.`, "8.89"); if (all.some((x) => spent(x) || x.stage.moved)) add("illegal", "It already moved or spent CP this stage, and off the map a unit spends exactly its CPA.", "8.83"); if (all.some((x) => x.stage.train)) add("illegal", "Units in training may not move.", "17.33");
    if (cpa > 20 && cpa < 25) add("note", "The chart has no column for a CPA of 21 to 24. The slower one is used.", "8.89"); if (all.some((x) => x.stage.boxed)) add("illegal", "Its trucks loaded or unloaded there this stage, and may not leave before the next.", "8.88");
    const need = (x) => E.fuelFor(E.perFive(E.fuelRates(x, rulings)), cpa || 0, rulings), fuel = cpa ? all.map((x) => [x.id, need(x)]) : [], want = sum(fuel, (x) => x[1]), box = !old && (E.sea(game).box || {})[at] ? Number(E.sea(game).box[at].fuel) || 0 : !old && at === MAP ? E.have(game, EDGE, "fuel") : 0, tanks = sum(all, (x) => (Number(x.fuel) || 0) + (Number(x.cargo.fuel) || 0));
    if (want > box + tanks + 1e-9) add("illegal", `This stage takes ${fmt(want)} fuel. There ${tanks + box === 1 ? "is" : "are"} ${fmt(tanks + box)}.`, "8.83, 49.13");
    // 49.14, 49.16: tanks are filled free of charge before leaving, for the stages where there is no dump to draw on.
    const done = trip.done + 1, end = done >= trip.need, land = end && trip.to === MAP, later = Math.max(0, (trip.need || 0) - done), fill = []; let spare = Math.max(0, box - want), carried = tanks - Math.max(0, want - box);
    if (box && later) for (const [xid, per] of fuel) { const x = game.units[xid], take = Math.min(spare, Math.max(0, Math.min(E.tankCapacity(x, rulings), per * later) - (Number(x.fuel) || 0))); if (take > 1e-9) { fill.push([xid, take]); spare -= take; carried += take; } }
    if (!back && later && want * later > carried + 1e-9) add("cost", `The ${later === 1 ? "stage after this takes" : `${later} stages after this take`} ${fmt(want * later)} fuel, and it would carry ${fmt(Math.max(0, carried))}. Load ${fmt(want * later - Math.max(0, carried))} more as cargo, or it will stand still on the way.`, "8.83, 49.14"); if (land) add("note", `It enters the map in ${EDGE}. With more than five Stacking Points, put the rest in A2803 and on along the road.`, "8.85");
    return E.action(game, `${u.name}: ${old ? (back ? "turns back" : "goes on") : `leaves ${trip.from || "?"}`} to ${trip.to || "?"}, stage ${done} of ${trip.need || "?"}`, issues, (n, lines) => {
      let left = want; const first = Math.min(left, box); if (first) { if (at === MAP) E.takeStock(n, EDGE, "fuel", first); else { n.sea = E.sea(n); n.sea.box[at].fuel -= first; } left -= first; }
      for (const k of ["fuel", "cargo"]) for (const x of all) { const y = n.units[x.id], have = k === "fuel" ? y.fuel : y.cargo.fuel, take = Math.min(left, have || 0); if (take > 0) { if (k === "fuel") y.fuel -= take; else y.cargo.fuel -= take; left -= take; } }
      if (fill.length) { const f = sum(fill, (x) => x[1]); if (at === MAP) E.takeStock(n, EDGE, "fuel", f); else n.sea.box[at].fuel -= f; for (const [xid, k] of fill) n.units[xid].fuel = (Number(n.units[xid].fuel) || 0) + k; lines.push(`${fmt(f)} fuel into the tanks for the way`); }
      for (const x of all) { const y = n.units[x.id]; y.stage.own += cpa; y.stage.moved = true; y.stage.went = true; y.stage.watered = y.stage.men = true; y.hex = land ? EDGE : ""; delete y.camp; delete y.trip; if (end && !land) y.camp = trip.to; if (!end) { y.camp = `Between ${trip.from} and ${trip.to}`; if (y.id === id) y.trip = { ...trip, done }; } }
      lines.push(`${fmt(cpa)} CP, ${fmt(want)} fuel, no breakdown (8.83)`); if (end) lines.push(land ? `It is on the map at ${EDGE}` : `It has reached ${trip.to}`);
    }, { trip, cpa, want });
  }
  const travellers = (game) => (game.side === "ax" ? Object.values(game.units).filter((u) => !u.parent && !["squad"].includes(u.cls) && (u.trip || (!validHex(normHex(u.hex)) && BOXES.includes(u.camp)) || normHex(u.hex) === EDGE)) : []);

  /** Limits the scenario sets on replacements and convoys at its start (60.37, 60.47, 61.44, 63.38, 63.47). */
  function limits(game) {
    const s = game.scenario, early = ["graziani", "italian-campaign", "campaign"].includes(s), rommel = ["race-for-tobruk", "desert-fox-campaign"].includes(s), none = s === "last-chance", out = { none, from: null, share: 1, lanes: null, text: [] };
    if (early && game.side === "cw") { out.from = [7, 1]; if (game.gt < 7) out.text.push(["No Commonwealth Replacement Points before Game-Turn 7.", "60.47"]); } if (early && game.side === "ax" && game.gt <= 2) { out.lanes = [2, 3, 6]; out.text.push(["Convoys for the rest of September 1940 sail only on lanes 2, 3 and 6.", "60.37"]); }
    if (rommel && game.side === "ax" && game.gt <= 26) out.text.push(["No convoy in Game-Turn 26. Plan those for Game-Turns 27 and 28 before play.", "61.44"]); if (rommel && game.side === "cw" && game.gt <= 30) { out.text.push(["No replacements in March 1941. No unit in Cairo or Alexandria may move in Game-Turn 26, stage 3; after that one battalion may leave in each stage. In addition, the 7th Armored Division may release one tank battalion with 75% of its tanks repaired and one other battalion in each stage. The 18th Australian Brigade does not count against this.", "61.38"]); }
    if (s === "desert-fox-campaign") out.text.push(["The replacement pools are the smaller ones of the shorter campaign.", "64.53, 64.54"]);
    if (none) out.text.push(["No reinforcements or replacements for either side.", "63.38, 63.47"]);
    if (s === "long-retreat") { if (game.side === "cw") { out.from = [105, 1]; out.share = 0.1; out.text.push(["Replacement Points are cut to 10% of the listed maximum, rounded up, and none arrive before Game-Turn 105. Infantry and trucks are not cut.", "63.38"]); } else { out.share = 0.05; out.text.push(["Replacement Points are cut to 5% of the pool, rounded down, and stay in Tripoli until some are released in Game-Turns 106 and 108.", "63.47"]); } }
    return out;
  }
  const setScenario = (game, id) => { const [issues, add] = E.issueList(), s = REF.scenarios.find((x) => x.id === id); if (id && !s) add("stop", "Choose the scenario."); return E.action(game, `Scenario: ${s ? s.name : "none"}`, issues, (n) => { if (id) n.scenario = id; else delete n.scenario; }); };

  /** Lines for the "Needs attention" list: [level, text, cite, link]. */
  function campaignDue(game) {
    const out = [], when = (k) => (k < 0 ? "Overdue" : k === 0 ? "This stage" : k < 3 ? `In ${some(k, "stage")}` : `In ${some(Math.floor(k / 3), "Game-Turn")}`);
    for (const x of withdrawals(game, 6)) {
      const poor = !x.ids.length ? "Choose which units that is." : [x.away.length ? `${some(x.away.length, "unit")} still to reach Cairo or Alexandria` : "", x.pct != null && x.pct < 75 ? `${fmt(Math.floor(x.pct))}% of TOE, 75% needed` : "", x.trucks < x.least ? `trucks worth ${fmt(x.trucks)} of ${fmt(x.least)}` : ""].filter(Boolean).join(", ");
      out.push([x.left <= 0 ? "illegal" : x.left <= 6 ? "cost" : "note", `${when(x.left)}: withdraw ${x.s.text}. ${poor ? `${poor}${/\.$/.test(poor) ? "" : "."}` : "Ready to go."}`, "20.83, 4.43", "campaign"]);
    }
    if (absent(game).length) for (const s of returns(game, 0)) out.push(["note", `Due back: ${s.text}.`, "4.43", "campaign"]); const late = missed(game); if (late.length) out.push(["cost", `${some(late.length, "unit")} ${late.length === 1 ? "was" : "were"} due in an earlier stage and never added.`, "20.12", "campaign"]);
    const carts = truckRows(game), rows = carts.filter((s) => s.gt === game.gt && s.ops === game.ops), owed = carts.filter((s) => !rows.includes(s)); if (owed.length) out.push(["cost", `Trucks due in an earlier stage were never added: ${owed.map((s) => `${s.text} (${s.gt}/${s.ops})`).join("; ")}.`, "4.43", "campaign"]); if (rows.length) out.push(["note", `Trucks arrive this stage with ${rows.map((s) => s.text).join("; ")}.`, "4.43", "campaign"]);
    for (const u of travellers(game)) if (u.trip && !spent(u)) out.push(["note", `${u.name} is on the road to ${u.trip.to}, ${u.trip.done} of ${u.trip.need} stages done.`, "8.84", "campaign"]);
    const r = E.railDue(game); if (r) out.push(["cost", `No stage of ${r.month} is declared yet in which the railroad stands idle. ${r.left === 1 ? "This is the last stage for it" : `${r.left} stages are left`}.`, "54.34", "rail"]); return out;
  }
  Object.assign(E, { shortScore, scorePlaces, goneOf: gone, rowKey, withdrawals, setPicks, sendAway, absent, returns, bringBack, mayLeave, leaveByChoice, volPoints, missed, setAside, forget, truckRows, trucksIn, giveTrucks, toBenghazi, score, setScore, rommelDue, rommelHex, rommelCp, moveRommel, rommelWith, OFF_BOXES: BOXES, stagesFor, whereOff, travel, travellers, limits, setScenario, campaignDue, truckValue, strengthOf: strength });
})(typeof window !== "undefined" ? window : globalThis);
