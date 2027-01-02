/* The turn page: sequence of play, what needs attention, arrivals and events, initiative odds.
 * Ticks are kept in game.guide, outside the log, so they do not fill it and Undo leaves them alone. */
(function (root) {
  "use strict";
  const E = root.CNA, { REF, fmt, sum, normHex, topOf } = E;
  const key = (g) => `${g.gt}/${g.ops}`;
  /** Ticks and choices for the current stage. Ticks of the Game-Turn's own steps last the whole turn. */
  function guideOf(game) {
    const g = game.guide || {}, keep = (g.done || []).filter((k) => k.startsWith(`${game.gt}|`) || k.startsWith(`${key(game)}|`));
    const raid = E.rommelState ? E.rommelState(game) : {};
    return { air: false, sea: false, ...g, rommel: !!g.rommel && !raid.gone, hurt: !!raid.hurt, first: (g.firsts || {})[key(game)] || "", away: g.awayAt === game.gt, dice: g.diceAt === game.gt ? g.dice || {} : {}, done: keep };
  }
  /** The steps still to come and those done, in order, for this Operations Stage. */
  function steps(game) {
    const g = guideOf(game), us = game.side, out = [], first = g.first || "";
    const own = game.supply || {}, auto = { IV: own.week === game.gt, "V.B": game.weather.set, "V.C.1": own.water === key(game) };
    const push = (s, part) => {
      if (s.module === "air" && !g.air) return;
      if (/^(III\.B\.3|V\.E|V\.C\.7)/.test(s.id) && !g.sea && !(s.id === "III.B.3" && us === "ax" && game.sea) && !(/^V\.E/.test(s.id) && us === "cw" && game.fleet)) return;
      if (s.id === "V.K" && part && part !== "cw") return;
      const id = `${s.scope === "game_turn" ? game.gt : key(game)}|${part ? `${part}|` : ""}${s.id}`;
      out.push({ ...s, part, id, step: s.id, done: g.done.includes(id) || !!auto[s.id], auto: !!auto[s.id] });
    };
    for (const s of REF.sequence) if (s.scope === "game_turn" && !/^(VIII|IX)/.test(s.id) && game.ops === 1) push(s, null);
    for (const s of REF.sequence) if (s.scope === "operations_stage") push(s, null);
    const order = first === "them" ? [us === "cw" ? "ax" : "cw", us] : [us, us === "cw" ? "ax" : "cw"];
    for (const p of order) for (const s of REF.sequence) if (s.scope === "player_part") push(s, p);
    if (game.ops === 3) for (const s of REF.sequence) if (/^(VIII|IX)/.test(s.id)) push(s, null);
    const now = out.find((s) => !s.done); if (now) now.now = true;
    return out;
  }
  function tick(game, id, on) {
    const g = game.guide || {}, done = (g.done || []).filter((x) => x !== id); if (on) done.push(id);
    return { ...game, guide: { ...g, done } };                             // other stages stay, in case of Undo
  }
  const setGuide = (game, change) => ({ ...game, guide: { ...game.guide, ...change } });
  /** Movement and combat may be repeated (8.1): clear its ticks for one player's part. */
  function again(game, part) { const g = game.guide || {}; return { ...game, guide: { ...g, done: (g.done || []).filter((x) => !x.startsWith(`${key(game)}|${part}|V.H.`)) } }; }

  /* ---------- Reserve (18) ---------- */
  const mayHold = (u) => !u.parent && !u.rp && !["convoy", "squad"].includes(u.cls);
  /** Place whole formations in Reserve I. */
  function designate(game, ids) {
    const [issues, add] = E.issueList(), tops = ids.map((id) => game.units[id]).filter((u) => u && mayHold(u));
    if (!tops.length) add("stop", "Choose the units to hold.");
    if (Object.values(game.units).some((u) => u.stage.moved && u.cls !== "convoy")) add("illegal", "Units go into Reserve only in the Reserve Designation Phase, before anyone moves.", "18.12, 18.15");
    return E.action(game, `Reserve I: ${tops.map((u) => u.name).join(", ")}`, issues, (n, lines) => {
      for (const t of tops) for (const m of E.membersOf(n, t.id)) if (!m.stage.reserve) m.stage.reserve = "I";
      lines.push("No CP (18.26)");
    });
  }
  /** One Reserve Release Segment: those chosen are released, and the rest of Reserve I becomes Reserve II (18.13).
   * More may be released in the same segment, still as Reserve I, until our next Movement Segment starts. `next`: it starts now. */
  function releaseReserves(game, ids, next = false) {
    const [issues, add] = E.issueList(), all = Object.values(game.units).filter((u) => u.stage.reserve), out = new Set(ids.filter((id) => game.units[id]).flatMap((id) => E.membersOf(game, id).map((u) => u.id)).filter((id) => game.units[id].stage.reserve));
    const tops = [...out].map((id) => game.units[id]).filter((u) => !out.has(u.parent)), flip = all.filter((u) => u.stage.reserve === "I" && !out.has(u.id));
    if (next) { /* nothing has to be released */ } else if (!all.length) add("stop", "No units are in Reserve.");
    else if (!out.size && !flip.length) add("stop", "Choose the units to release.");
    for (const u of tops) {
      const cpa = E.workCpa(game, u.id), used = u.stage.own + u.stage.enemy; if (cpa == null) continue;
      const two = u.stage.reserve === "II" && !u.stage.wasI, most = two ? Math.floor(cpa / 2) : cpa;
      add(two ? "cost" : "note", `${u.name} may spend ${fmt(most)} CP by choice in the whole stage${used ? `, ${fmt(Math.max(0, most - used))} of them still left` : ""}, and make one assault${two ? " or Probe. Fighting by choice costs it 1 Disorganization" : ""}.${two && most - used < 5 ? " That is too little for a full assault, which costs 5 CP." : ""}`, two ? "18.24" : "18.23");
    }
    return E.action(game, tops.length ? `Released from Reserve: ${tops.map((u) => u.name).join(", ")}` : flip.length ? "Reserve Release: none released" : "Next Movement Segment", issues, (n, lines) => {
      for (const u of Object.values(n.units)) {
        if (out.has(u.id)) { u.flags.release = u.stage.wasI ? "I" : u.stage.reserve; delete u.stage.reserve; delete u.stage.wasI; u.stage.freed = "next"; }
        else { if (u.stage.reserve === "I") { u.stage.reserve = "II"; u.stage.wasI = true; } if (u.stage.freed === true) u.stage.freed = false; }
      }
      if (next) E.segmentBegins(n);
      if (out.size) lines.push("They may move in the next Movement Segment wherever the enemy is (18.25)");
      if (flip.length) lines.push(`Now in Reserve II: ${flip.length > 4 ? `${flip.slice(0, 3).map((u) => u.name).join(", ")} and ${flip.length - 3} more` : flip.map((u) => u.name).join(", ")}`);
    });
  }

  /* ---------- initiative (7.14) ---------- */
  function initiative(gt, { rommel, german, away, hurt } = {}) {
    const cw = REF.initiative.find((r) => r.side === "cw" && gt >= r.from && gt <= r.to).rating;
    const ax = rommel && (away || hurt) ? 3 : REF.initiative.find((r) => r.side === "ax" && r.rommel === !!rommel && (r.rommel || r.german === !!german)).rating;
    let c = 0, a = 0; for (let i = 1; i <= 6; i++) for (let j = 1; j <= 6; j++) { if (cw + i > ax + j) c++; else if (cw + i < ax + j) a++; }
    return { cw, ax, odds: c / (c + a) };
  }

  /* ---------- arrivals and events ---------- */
  const at = (r) => r.gt * 10 + (r.ops || 1);
  function upcoming(game, turns = 4) {
    const from = game.gt * 10 + game.ops, to = (game.gt + turns) * 10 + 3, have = new Set(Object.values(game.units).map((u) => u.ref)), groups = new Map(), slot = (gt, ops) => { const k = `${gt}/${ops}`; if (!groups.has(k)) groups.set(k, { gt, ops, units: [], printed: [], events: [] }); return groups.get(k); };
    for (const [k, u] of Object.entries(REF.units)) if (u.side === game.side && !have.has(k) && Array.isArray(E.arrivalOf(game, k))) { const [gt, ops] = E.arrivalOf(game, k), n = gt * 10 + (ops || 1); if (n >= from && n <= to) slot(gt, ops || 1).units.push(k); }
    for (const s of REF.schedule) if (s.side === game.side && at(s) >= from && at(s) <= to) slot(s.gt, s.ops).printed.push(s);
    for (const e of REF.events) if ((e.side === game.side || e.side === "both") && (e.ops ? at(e) >= from : e.gt >= game.gt) && e.gt <= game.gt + turns) slot(e.gt, e.gt === game.gt ? Math.max(e.ops || 1, game.ops) : e.ops || 1).events.push(e.text);
    return [...groups.values()].sort((a, b) => at(a) - at(b));
  }
  const arriving = (game, k) => { const g = upcoming(game, 4).find((x) => `${x.gt}/${x.ops}` === k); return g ? g.units : []; };

  /* ---------- the player's own notes ---------- */
  const notesOf = (game) => [...(game.notes || [])].sort((a, b) => (a.gt || 999) - (b.gt || 999) || (a.ops || 0) - (b.ops || 0) || a.id - b.id);
  const noteWhen = (x) => `${x.gt ? `GT ${x.gt}/${x.ops}` : ""}${x.gt && x.hex ? ", " : ""}${x.hex || ""}${x.gt || x.hex ? ": " : ""}`;
  const noteDue = (game, x) => !!x.gt && (x.gt < game.gt || (x.gt === game.gt && x.ops <= game.ops));
  /** Write a note, with or without a date and a hex. */
  function addNote(game, { text, gt, ops, hex }) {
    const [issues, add] = E.issueList(), t = String(text || "").trim().slice(0, 300), date = gt === "" || gt == null ? null : +gt, at = normHex(hex || ""), stage = +(ops || 1);
    if (!t) add("stop", "Write the note first."); if (date != null && !(Number.isInteger(date) && date >= 1 && date <= 111 && [1, 2, 3].includes(stage))) add("stop", "Game-Turns run from 1 to 111, with stages 1 to 3."); if (at && !E.validHex(at)) add("stop", "Enter a hex, such as C4807, or leave it empty.");
    return E.action(game, `Note: ${t.length > 60 ? `${t.slice(0, 57)}...` : t}`, issues, (n) => { n.notes = [...(n.notes || []), { id: ++n.seq, text: t, ...(date != null ? { gt: date, ops: stage } : {}), ...(at ? { hex: at } : {}) }]; });
  }
  function endNote(game, id) { const [issues, add] = E.issueList(), x = (game.notes || []).find((y) => y.id === +id); if (!x) add("stop", "That note is gone."); return E.action(game, `Note done: ${x ? x.text.slice(0, 60) : ""}`, issues, (n) => { n.notes = n.notes.filter((y) => y.id !== +id); }); }

  /* ---------- what needs attention ---------- */
  function attention(game) {
    const out = [], add = (level, text, cite, go) => out.push({ level, text, cite, ...go }), units = Object.values(game.units), rulings = { ...E.defaultRulings(), ...game.rulings };
    const many = (list) => (list.length > 4 ? `${list.slice(0, 3).map((u) => u.name).join(", ")} and ${list.length - 3} more` : list.map((u) => u.name).join(", "));
    const group = (list, level, text, cite) => { if (list.length) add(level, `${many(list)}: ${text}`, cite, { unit: list[0].id, ids: list.map((u) => u.id) }); };
    const hexOf = (u) => normHex(topOf(game, u).hex);
    for (const x of notesOf(game).filter((y) => noteDue(game, y))) add("cost", `Your note, ${noteWhen(x)}${x.text}`, null, { view: "notes" });
    if (!game.weather.set) add("cost", "The weather for this stage is not set.", "29.0", { act: "weather" });
    for (const k of E.dueNow(game)) add("cost", k === "stores" ? "Weekly stores and evaporation are not recorded for this Game-Turn." : "Water, or stores for prisoners, is not issued for this stage.", k === "stores" ? "51.1" : "52.4", { view: k });
    const now = upcoming(game, 0).filter((g) => g.gt === game.gt && g.ops === game.ops); const due = sum(now, (g) => g.units.length);
    if (due) add("note", `${due} unit${due > 1 ? "s" : ""} arrive${due > 1 ? "" : "s"} this stage.`, null, { act: "add", id: `${game.gt}/${game.ops}` });
    for (const [level, text, cite, go] of E.setupDue(game)) add(level, text, cite, { view: go });
    for (const [level, text, cite, go] of E.campaignDue(game)) add(level, text, cite, { view: go });
    for (const [level, text, cite] of E.raidsDue ? E.raidsDue(game) : []) add(level, text, cite, { view: "patrol" });
    for (const [level, text, cite, go] of E.captiveDue(game)) add(level, text, cite, { view: go });
    if (E.map) {
      const stack = new Map(); for (const u of units) if (topOf(game, u).id === u.id && E.validHex(hexOf(u))) stack.set(hexOf(u), [...(stack.get(hexOf(u)) || []), u]);
      const crowd = [...stack].filter(([h, l]) => E.looseIn(game, h, l) > 5); if (crowd.length) add("cost", `More than five companies and batteries that are attached to nothing at ${crowd.slice(0, 4).map(([h]) => h).join(", ")}. Only a stack the scenario itself placed there may stay.`, "9.25", { view: "map" });
      const over = [...stack].map(([h, l]) => [h, E.stackIn(game, h, l), (REF.terrain[E.map.groundAt(h)] || {}).stack]).filter(([, n, most]) => most != null && n > most);
      if (over.length) add("cost", `Too many Stacking Points at ${over.slice(0, 4).map(([h, n, most]) => `${h} (${fmt(n)}, limit ${most})`).join(", ")}${over.length > 4 ? ` and ${over.length - 4} more` : ""}. Only a stack the scenario itself placed there may stay, and it may not grow.`, "9.31, 9.14", { view: "map" });
    }
    group(units.filter((u) => u.coh <= -26), "illegal", "Cohesion \u221226 or worse. Surrenders if an enemy combat unit moves adjacent, and may not spend CP by choice.", "6.26");
    group(units.filter((u) => u.coh <= -17 && u.coh > -26), "illegal", "Cohesion \u221217 or worse. Surrenders if assaulted.", "15.88");
    group(units.filter((u) => u.coh <= -7 && u.coh > -17 && E.isCombat(u)), "cost", "Cohesion \u22127 or worse. A bad morale roll can make it surrender when it fights.", "17.4");
    group(units.filter((u) => u.flags.noWater), "cost", "without water. Vehicles may not move, nobody may attack, and defence is halved.", "52.5");
    group(units.filter((u) => (u.short || 0) > 0), "cost", "went without stores.", "51.2");
    group(units.filter((u) => u.stage.pin), "note", "pinned for this Combat Segment.", "12.44");
    group(units.filter((u) => u.stage.contact === "engaged"), "note", "Engaged. Leaving costs 4 CP.", "8.66");
    group(units.filter((u) => SUPPLIES.some((s) => u.cargo[s] > 0) && E.loadOf(u) > 1 + 1e-9), "illegal", "carries more than its trucks can hold.", "54.2");
    group(units.filter((u) => !u.parent && u.cls !== "convoy" && !hexOf(u) && !u.camp), "note", "not placed in a hex.", null);
    const blank = new Set(E.blankUnits(game).map((u) => u.id)), bare = units.filter((u) => u.gap && !u.groups.length);
    group(bare.filter((u) => !blank.has(u.id)), "note", "no printed strength. Enter it by hand.", null);
    group(bare.filter((u) => blank.has(u.id)), "note", "without strength in this game. The app knows it now and can fill it in.", null);
    const tanks = units.filter((u) => u.cls !== "convoy" && hexOf(u) && E.tankCapacity(u, rulings) > 0 && !(u.fuel > 0) && !E.have(game, hexOf(u), "fuel") && !(u.cargo.fuel > 0));
    group(tanks, "cost", "no fuel in its tanks or its hex.", "49.4");
    const guns = units.filter((u) => E.isCombat(u) && E.toeOf(u) > 0 && hexOf(u) && !E.have(game, hexOf(u), "ammo") && !Object.values(game.units).some((x) => x.cls !== "convoy" && hexOf(x) === hexOf(u) && x.cargo.ammo > 0));
    group(guns, "cost", "no ammunition in the hex. Surrenders if assaulted.", "50.12, 15.15");
    const inRes = (k) => units.filter((u) => u.stage.reserve === k && !(u.parent && (game.units[u.parent] || { stage: {} }).stage.reserve === k)), one = inRes("I"), two = inRes("II");
    if (one.length) add("note", `In Reserve I: ${many(one)}. Release them in the first Reserve Release Segment, or they go to Reserve II.`, "18.13", { view: "reserve" });
    if (two.length) add("note", `In Reserve II: ${many(two)}. They leave it when released or when the stage ends.`, "18.14", { view: "reserve" });
    const fix = E.repairable(game); if (fix) add("note", `${fmt(fix)} broken-down or destroyed vehicle point${fix > 1 ? "s" : ""} can be towed or worked on in our Repair Phase.`, "22.12", { view: "repair" });
    const rp = E.replaceDue(game), view = { view: "replace" }, points = (n) => `${fmt(n)} Replacement Point${n === 1 ? "" : "s"}`;
    if (rp.arrive) add("note", `${points(rp.arrive)} may arrive this stage.`, "20.21, 20.74", view); for (const x of rp.extra) add("note", `The ${x.name} brings ${points(sum(x.lots, (l) => l[1]))} to ${x.place}.`, "4.43", view);
    for (const [level, text, cite, go] of E.seaDue(game)) add(level, text, cite, { view: go });
    for (const [level, text, cite, go] of E.fleetDue(game)) add(level, text, cite, { view: go });
    for (const [level, text, cite] of E.worksDue(game)) add(level, text, cite, { view: "works" });
    for (const [level, text, cite, go] of E.airDue(game)) add(level, text, cite, { view: go });
    const alone = E.recon(game).dummies.filter((d) => !units.some((u) => E.isCombat(u) && hexOf(u) === d.hex)); if (alone.length) add("note", `Dummy Tanks stand alone at ${alone.map((d) => d.hex).join(", ")}. They fool nobody there.`, "16.45", { view: "patrol" });
    if (rp.plan) add("note", `Plan next month's production now, from Game-Turn ${rp.plan} on.`, "20.72", view);
    if (rp.alone.length) add("cost", `Not training for want of an instructor in the hex: ${many(rp.alone)}.`, "17.35", view); if (rp.idle.length) add("note", `Could train this stage: ${many(rp.idle)}.`, "17.3, 20.43", view); if (rp.ready.length) add("note", `Ready to join a unit: ${many(rp.ready)}.`, "20.41", view);
    const rank = { illegal: 0, cost: 1, note: 2 }; return out.sort((a, b) => rank[a.level] - rank[b.level]);
  }
  const SUPPLIES = E.SUPPLIES;
  Object.assign(E, { guideOf, steps, tick, setGuide, again, mayHold, designate, releaseReserves, initiative, upcoming, arriving, attention, notesOf, noteWhen, noteDue, addNote, endNote });
})(typeof window !== "undefined" ? window : globalThis);
