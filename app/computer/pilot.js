/* The strong computer plays one player's turn of a game on a real board, on that player's own book.
 * It never makes up dice or facts about the enemy: it stops with a question, and goes on when the player has typed the answer.
 * What it keeps between stops is game.pilot = { at: "gt/ops", did: [steps done], goal, route, forts, met, boxed, shuttle, tunis, ships }. */
(function (P) {
  "use strict";
  const E = window.CNA, { REF, sum, fmt, normHex, validHex } = E, act = P.act, other = P.other, { base: BASE, staff: STAFF, sea: SEA, land: LAND, strong: STRONG } = P;
  const spent = (u) => u.stage.own + u.stage.enemy, okay = (a) => !!a && !a.blocked && a.legal, D66 = (x) => E.ROLLS.includes(x), D6 = (x) => Number.isInteger(x) && x >= 1 && x <= 6;
  let run = null; const G = () => P[run.s];
  /** Something the computer leaves to the player. */
  P.left = (text) => { if (!run || run.left.has(text)) return; run.left.add(text); run.notes.push(`For you: ${text}`); };
  const tell = (text) => { run.tell.push(text); run.notes.push(`Tell the enemy: ${text}`); };
  const place = (h) => { const n = E.map.placeName ? E.map.placeName(h) : ""; return n ? `${h} (${n})` : h; };

  /* ---------- questions ---------- */
  /* A question: { title, text: [lines], tell: [lines], fields, take(values) }. A field: { k, label, type, options, min, max, need, when(values), n, die }. */
  const d66 = (k, label, o) => ({ k, label, type: "d66", need: true, ...o }), d6 = (k, label, o) => ({ k, label, type: "d6", need: true, ...o }), num = (k, label, o) => ({ k, label, type: "num", min: 0, max: 9999, ...o }), pick = (k, label, options, o) => ({ k, label, type: "choice", need: true, options, ...o }), hexAt = (k, label, o) => ({ k, label, type: "hex", ...o }), YES = [["no", "No"], ["yes", "Yes"]], many = (n) => (n > 1 ? `${n} dice, in this order` : "Die");
  const DICE = ["d6", "d66", "2d6", "rolls"], shown = (f, v) => !f.when || !!f.when(v);
  /** Read what was typed. { ok, wrong: { field: text }, v }. */
  function check(q, raw) {
    const v = {}, wrong = {};
    for (const f of q.fields) {
      if (!shown(f, raw)) continue; const t = String(raw[f.k] == null ? "" : raw[f.k]).trim(), x = Number(t);
      if (f.type === "rolls") { const l = (t.match(/\d+/g) || []).map(Number), good = f.die === 66 ? D66 : D6; if (l.some((y) => !good(y))) wrong[f.k] = f.die === 66 ? "Each roll is two dice, 11 to 66." : "Each roll is one die, 1 to 6."; else if (l.length < f.n) wrong[f.k] = `Enter ${f.n - l.length} more.`; else if (l.length > f.n && !f.more) wrong[f.k] = `Only ${f.n} needed.`; v[f.k] = l; continue; }
      if (f.type === "text") { if (!t && f.need) wrong[f.k] = "Needed."; v[f.k] = t.slice(0, 2000); continue; }
      if (!t) { if (f.need) wrong[f.k] = f.type === "choice" ? "Choose one." : "Needed."; v[f.k] = f.type === "num" ? null : ""; continue; }
      if (f.type === "d66") { if (!D66(x)) wrong[f.k] = "Two dice, 11 to 66."; v[f.k] = x; } else if (f.type === "d6") { if (!D6(x)) wrong[f.k] = "One die, 1 to 6."; v[f.k] = x; } else if (f.type === "2d6") { if (!Number.isInteger(x) || x < 2 || x > 12) wrong[f.k] = "The sum of two dice, 2 to 12."; v[f.k] = x; }
      else if (f.type === "num") { if (!Number.isFinite(x) || x < f.min || x > f.max) wrong[f.k] = `A number from ${f.min} to ${f.max}.`; v[f.k] = x; } else if (f.type === "hex") { const also = (f.also || []).find((k) => k.toLowerCase() === t.toLowerCase()); if (also) { v[f.k] = also; continue; } const h = E.map.onSheet(normHex(t)); if (!validHex(h) || !E.map.land(h)) wrong[f.k] = `A land hex, such as C4321${(f.also || []).length ? `, or ${f.also.join(", ")}` : ""}.`; v[f.k] = h; }
      else { if (!f.options.some((o) => o[0] === t)) wrong[f.k] = "Choose one."; else if (f.bad && f.bad(v, t)) wrong[f.k] = f.bad(v, t); v[f.k] = t; }
    }
    return { ok: !Object.keys(wrong).length, wrong, v };
  }
  /** Dice from the app, for the empty fields that take dice. A roll may show another field, which is rolled too. */
  function roll(q, raw, die = () => 1 + Math.floor(Math.random() * 6)) { const out = {}, now = (k) => (out[k] != null ? out[k] : raw[k]); for (const f of q.fields.concat(q.fields)) if (DICE.includes(f.type) && (now(f.k) == null || now(f.k) === "") && shown(f, { ...raw, ...out })) out[f.k] = f.type === "d6" ? die() : f.type === "d66" ? 10 * die() + die() : f.type === "2d6" ? die() + die() : Array.from({ length: f.n }, () => (f.die === 66 ? 10 * die() + die() : die())).join(" "); return out; }
  /** Breakdown dice of a move, as the planner asks for them. */
  function breakdown(q) {
    const g = G(), r = q.r; return { kind: "breakdown", title: "Breakdown rolls", text: [`Move ${r.tops.map((id) => g.units[id].name).join(", ")} from ${place(r.start)} to ${place(r.endHex)} (${fmt(r.total)} CP). Roll two dice for each group, the larger die as tens.`, ...q.due.map((x, i) => `${i + 1}. ${x.label}: ${fmt(x.size)}, column ${x.column}`)],
      fields: [{ k: "rolls", label: q.due.length > 1 ? `${q.due.length} rolls, in this order` : "Roll", type: "rolls", die: 66, n: q.due.length, more: true }], take: (v) => { run.pool = v.rolls.slice(q.due.length); return Object.fromEntries(q.due.map((x, i) => [x.key, v.rolls[i]])); } };
  }

  /** Do something that needs dice in the middle, when how many depends on what is done. It is tried first to see which dice are due, then they are asked for together.
   *  In fn, P.ask(label) gives one die and P.ask(label, 66) two dice. A roll that shows that more are due is followed by a second question. */
  function* rolled(title, text, fn) {
    const s = run.s, was = P[s], notes = run.notes.length, told = run.tell.length, left = new Set(run.left), got = { 6: [], 66: [] };
    try {
      for (let round = 0; round < 6; round++) {
        const at = { 6: 0, 66: 0 }, due = { 6: [], 66: [] }; P.ask = (label, die = 6) => { const i = at[die]++; if (i < got[die].length) return got[die][i]; due[die].push(label); return die === 66 ? 34 : 3; };
        const out = fn(); if (!due[6].length && !due[66].length) return out; P[s] = was; run.notes.length = notes; run.tell.length = told; run.left = new Set(left);
        const lines = (list) => { const l = []; for (const x of list) if (l.length && l[l.length - 1].t === x) l[l.length - 1].n++; else l.push({ t: x, n: 1 }); return l.map((x, i) => `${i + 1}. ${x.t}${x.n > 1 ? ` (${x.n} dice)` : ""}`); };
        const v = yield { title, text: [...(round ? ["These dice are due now."] : text), ...(due[66].length ? ["Two dice, 11 to 66, for each:", ...lines(due[66])] : []), ...(due[6].length ? ["Single dice:", ...lines(due[6])] : [])], fields: [...(due[66].length ? [{ k: "pairs", label: due[66].length > 1 ? `${due[66].length} rolls of two dice, in this order` : "Two dice", type: "rolls", die: 66, n: due[66].length }] : []), ...(due[6].length ? [{ k: "rolls", label: many(due[6].length), type: "rolls", die: 6, n: due[6].length }] : [])] };
        got[66].push(...(v.pairs || [])); got[6].push(...(v.rolls || []));
      }
      throw new Error("The dice never ended");
    } finally { P.ask = null; }
  }

  /* ---------- the steps of a turn ---------- */
  /** An answer the book has no place for yet. It is kept for this stage, so that a stop does not make the player roll again. */
  function* once(key, q) { const had = (today(G()).said || {})[key]; if (had) return had; const v = yield q; P[run.s] = { ...G(), pilot: { ...mem(G()), now: { ...today(G()), at: E.stageKey(G()), said: { ...today(G()).said, [key]: v } } } }; return v; }
  const okTry = (make) => { const a = P.safe("a look ahead", () => make(G())); return okay(a); };
  /** Everything the scenario leaves to us, on top of what the player has placed already. */
  function* setup() {
    const s = run.s, left = () => { const l = E.setupLeft(G()); return l.land.length + l.trucks.length + l.supply.length + l.others.length + l.sites.filter((x) => x.open).length; }, had = left(); if (had && said("late") == null) keepSaid("late", "yes"); if (had || !E.squads(G()).length) { yield* BASE.placing(s); }
    if (s === "cw" && E.setupOf(G()).id === "63" && !(E.setupBook(G()).did || []).includes("guns")) act(s, "new guns", (g) => E.upgradeGuns(g), { quiet: true });
    if (s === "cw" && !(G().air || {}).malta) {      // the island as the scenario has it: levels and guns are ours to spread (60.46, 61.34, 62.36, 63.37)
      const m = E.maltaStart(G()), top = (k) => REF.air.off[k].max, order = ["Luqa", "Takali", "Hal Far", "Kalafrana", "Luqa", "Takali", "Hal Far", "Luqa", "Takali", "Safi", "Luqa", "Hal Far", "Safi", "Valetta"], lv = Object.fromEntries(E.MALTA.map((k) => [k, m.levels === "full" ? top(k) : 0])), aa = Object.fromEntries(E.MALTA.map((k) => [k, 0]));
      if (m.levels !== "full") for (let n = m.levels, i = 0; n > 0 && i < 200; i++) { const k = order[i % order.length]; if (lv[k] < top(k)) { lv[k]++; n--; } } const f = E.MALTA.filter((k) => lv[k]).sort((a, b) => lv[b] - lv[a]).slice(0, 4), all = f.reduce((n, k) => n + lv[k], 0); let rest = m.aa; f.forEach((k, i) => { aa[k] = i === f.length - 1 ? rest : Math.floor(m.aa * lv[k] / all); rest -= aa[k]; });
      act(s, "Malta at the start", (g) => E.setMalta(g, { lv, aa }), { quiet: true });
    }
    /* Once planes have flown, those that are missing were lost and not left out. */
    if (!E.air(G()).out.length && !G().log.some((e) => /^(Air combat|Flak over|Home from|Bomb |Offensive CAP|Defensive CAP|Scramble|Reconnaissance of)/.test(e.title) || e.lines.some((l) => /^(Air combat over|Flak over|Home from) /.test(l)))) P.flyers.setup(s);
    /* What was done before these were here has to be done again for them. Stores and movement are over. This stands before any question, so that a stop does not lose it. */
    if (said("late") === "yes") { const again = doneIn(G()).filter((k) => !["organize", "water", "regroup", "build", "train", "supply", "ports", "arrive", "bases", "convoys", "close"].includes(k)); if (again.length < doneIn(G()).length) { P[s] = { ...G(), pilot: { ...mem(G()), did: again } }; if (doneIn(G()).includes("stores")) P.left("Stores were issued before these units were placed. To give them stores too, take back the stage and let the computer play it from the start."); } keepSaid("late", "done"); }
    yield; { const l = E.openForce(G(), E.setupOf(G()).id).rows.filter((r) => r.placed < r.n); if (l.length) P.left(`Planes without a base: ${l.map((r) => `${r.n - r.placed} ${E.planeOf(r.t).name}`).join(", ")}. Place them on the Air page.`); }
    if (s === "ax") {
      if (!(E.sea(G()).ships || {}).A && okTry((g) => E.placeShip(g, "A", "Tripoli"))) act(s, "place a coastal ship", (g) => E.placeShip(g, "A", "Tripoli"));
      const gts = (G().ops === 3 ? [1, 2] : [0, 1]).map((k) => G().gt + k).filter((gt) => gt <= 111 && !E.sea(G()).turns[gt] && okTry((g) => E.rollConvoy(g, { gt, die: 1, letter: REF.sea.levels[gt] ? undefined : "C", early: true })));
      if (gts.length) { const v = yield { title: "The first convoys", text: ["One die for the tonnage of each Game-Turn. [56.21]", `Game-Turn${gts.length > 1 ? "s" : ""} ${gts.join(" and ")}.`], fields: [{ k: "rolls", label: many(gts.length), type: "rolls", die: 6, n: gts.length }] }; gts.forEach((gt, i) => SEA.plan(gt, true, v.rolls[i])); }
    }
    const l = E.setupLeft(G()); for (const r of l.land) P.left(`Place these units yourself: ${r.area || r.name || r.id}. See the Set-up page.`); for (const x of [...l.trucks, ...l.supply]) P.left(`Part of ${x.name || x.where} is not placed. See the Set-up page.`); for (const r of l.hand) P.left(`The scenario also has ${r.hand.map((x) => x.name || x).join(", ")}. Add them by hand on the Forces page.`);
  }
  /* ---------- initiative (7.0) ---------- */
  /** Who has the initiative before anyone rolls: the scenario says so for its first Game-Turn or two (60.6, 61.5, 62.7, 63.6, 64.4). */
  function given(g) { const id = (E.setupOf(g) || {}).id, { gt } = g; if (id === "60") return gt === 1 ? "ax" : ""; if (id === "61") return gt <= 27 ? "ax" : ""; if (id === "62") return gt === 57 ? "cw" : ""; return id === "63" && gt === 102 ? "ax" : ""; }
  /** Who has it this Game-Turn, as far as the book knows: as it was settled, for it holds all Game-Turn (7.12), or else by the dice on the This turn page. "" when nobody knows. */
  function holder(g) { const d = E.guideOf(g), t = d.dice; if (d.heldAt === g.gt && d.held) return d.held; if (t.cw && t.ax) { const r = E.initiative(g.gt, d), c = r.cw + +t.cw, a = r.ax + +t.ax; if (c !== a) return c > a ? "cw" : "ax"; } return given(g); }
  const WHO = { cw: "The Commonwealth", ax: "The Axis" }, guide = (x) => { P[run.s] = E.setGuide(G(), x); };
  /** Is Rommel away, and who wins the roll for the whole Game-Turn (7.12, 7.14, 31.0)?
   * Undo does not reach the guide. So it also says what this page asked itself (`rolled`, `asked`), and a step that has to be played again asks again. */
  function* initiative() {
    const s = run.s, gt = G().gt; if ((G().guide || {}).rolled === gt) guide({ rolled: 0, diceAt: 0, dice: {}, heldAt: 0, held: "" }); if ((G().guide || {}).called === gt && said("rommel") == null) guide({ called: 0, awayAt: 0 });
    if (s === "ax" && E.rommelDue(G()) && E.guideOf(G()).awayAt !== gt) { const v = yield* once("rommel", { title: "Is Rommel called to Germany?", text: ["Roll two dice. On a 12 he is away this Game-Turn. [31.0]"], fields: [{ k: "two", label: "Sum of two dice", type: "2d6", need: true }] }); if (v.two === 12) { P[s] = E.setGuide(G(), { awayAt: gt, called: gt }); run.notes.push("Rommel is in Germany this Game-Turn"); tell("Rommel is in Germany this Game-Turn"); } }
    if (given(G())) { guide({ heldAt: gt, held: given(G()) }); run.notes.push(`${WHO[given(G())]} has the initiative by the scenario`); return; }
    if (s === "ax") guide({ rommel: !!E.rommelHex({ ...G(), guide: { ...G().guide, awayAt: 0 } }), german: Object.values(G().units).some((u) => u.nat === "German" && E.isCombat(u) && E.toeOf(u) > 0 && validHex(P.hexOf(G(), u))) });
    else if (gt >= 20 && said("initiative facts") == null) {
      const d = E.guideOf(G()), v = yield { title: "The Axis at the start of the Game-Turn", text: ["This sets his rating for the initiative. [7.14]"], fields: [pick("german", "Are German land combat units on the maps?", YES, { value: d.german || Object.values(P.ax.units).some((u) => u.nat === "German") ? "yes" : "no" }), pick("rommel", "Rommel", [["no", "Is not in the game yet, or is out of it"], ["yes", "Is on the maps"], ["away", "Rolled a 12: in Germany this Game-Turn"]], { value: d.away ? "away" : d.rommel ? "yes" : "no" })] };
      guide({ german: v.german === "yes", rommel: v.rommel !== "no", awayAt: v.rommel === "away" ? gt : 0 }); keepSaid("initiative facts", "yes"); yield { kind: "save" };
    }
    for (let n = 0; n < 99 && !holder(G()); n++) {
      const r = E.initiative(gt, E.guideOf(G())), v = yield { title: "Initiative", text: [...(n ? ["A tie. Both roll again."] : []), `Each side rolls one die for the whole Game-Turn and adds its rating: the Commonwealth ${r.cw}, the Axis ${r.ax}. The higher total has the initiative. [7.14]`], fields: [d6("cw", "Commonwealth die"), d6("ax", "Axis die")] };
      guide({ diceAt: gt, rolled: gt, dice: { cw: v.cw, ax: v.ax } }); if (holder(G())) run.notes.push(`Initiative: Commonwealth ${r.cw + v.cw}, Axis ${r.ax + v.ax}`);
    }
    if (holder(G())) { guide({ heldAt: gt, held: holder(G()) }); run.notes.push(`${WHO[holder(G())]} has the initiative this Game-Turn`); }
  }
  /** Who plays first in this stage. The side with the initiative says so each time (7.11). We take the first part. */
  function* declare() {
    const s = run.s, who = holder(G()), put = (x) => guide({ firsts: { ...(G().guide || {}).firsts, [E.stageKey(G())]: x }, asked: E.stageKey(G()) }); if (E.guideOf(G()).first && (G().guide || {}).asked !== E.stageKey(G())) return;
    if (who === s) { put("us"); tell("we have the initiative and go first in this stage [7.11]"); return; }
    const v = yield { title: "Who goes first in this stage?", text: [who ? "The enemy has the initiative. Ask him whether he takes the first or the second part. [7.11]" : "The side with the initiative chooses. [7.11]"], fields: [pick("first", "First part", [["them", "The enemy"], ["us", "We"]])] }; put(v.first);
  }
  /** The plans the Axis makes two Game-Turns ahead, and his convoys of the next (III.A). */
  function* plans() {
    const s = run.s, gt = G().gt;
    {
      if (gt + 2 <= 111 && said("orders") !== "done") { STAFF.buy(s, gt + 2, E.itemsOf(G()), 7); keepSaid("orders", "done"); }
      if (E.bizertaDue(G())) { const v = yield { title: "Does Bizerta open?", text: ["Roll two dice, one after the other. It opens on a 12. [55.17]"], fields: [d6("a", "First die"), d6("b", "Second die")] }; act(s, "roll for Bizerta", (g) => E.rollBizerta(g, v.a, v.b)); }
      const next = gt + 1; if (next <= 111 && !E.sea(G()).convoys.some((c) => c.gt === next)) { let die = 0; if (!E.sea(G()).turns[next]) { if (okTry((g) => E.rollConvoy(g, { gt: next, die: 1, letter: REF.sea.levels[next] ? undefined : "C" }))) die = (yield { title: "Convoy tonnage", text: [`One die for the convoys of Game-Turn ${next}. [56.21]`], fields: [d6("die", "Die")] }).die; else P.left(`Choose the level and roll the tonnage of the convoys for Game-Turn ${next} on the Ports page.`); } if (die || E.sea(G()).turns[next]) SEA.plan(next, false, die); }
    }
  }
  function* stores() { const s = run.s; if ((G().supply || {}).week !== G().gt) { BASE.feed(s); act(s, "weekly stores", (g) => E.storesWeek(g)); } yield; }
  /** The Commonwealth plans its production of the next month in the first arrivals of each month (20.7). */
  function* production() {
    const s = run.s, gt = G().gt; if (s !== "cw" || G().ops !== 1) return; {
      if (E.monthStarts(gt)) { const from = E.nextMonth(gt), to = Math.min(111, E.nextMonth(from) - 1), all = []; for (let k = Math.max(7, from); k <= to; k++) if (okTry((g) => E.rollProduction(g, { gt: k, light: 1, medium: 1, heavy: 1, inf1: 1, inf2: 1 }))) all.push(k);
        if (all.length) { const v = yield { title: "Production of next month", text: ["Five dice for each Game-Turn, in this order: light, medium and heavy trucks, then two for infantry. [20.73]", `Game-Turns ${all.join(", ")}.`], fields: [{ k: "rolls", label: `${5 * all.length} dice`, type: "rolls", die: 6, n: 5 * all.length }] }; all.forEach((k, i) => { const [light, medium, heavy, inf1, inf2] = v.rolls.slice(5 * i); if (act(s, "roll production", (g) => E.rollProduction(g, { gt: k, light, medium, heavy, inf1, inf2 }))) STAFF.buy(s, k, E.itemsOf(G()), 6); }); } }
    }
  }
  function* weather() {
    if (G().weather.set) return; const season = E.seasonOf(G().gt), row = REF.seasons.find((x) => x.season === season), kindOf = (r) => ["normal", "hot", "sandstorm", "rainstorm"].find((k) => row && row[k] && r >= row[k][0] && r <= row[k][1]) || "normal", storm = (v) => /storm/.test(kindOf(+v.roll)) && D66(+v.roll);
    const v = yield { title: "Weather", text: [`${season || "This season"}. One roll serves both players: type the one that was made. [29.0]`], fields: [d66("roll", "Two dice, 11 to 66"), d6("maps", "One die for the maps with the storm", { when: storm })] };
    act(run.s, "weather", (g) => E.setWeather(g, { kind: kindOf(v.roll), maps: storm(v) ? REF.campaign.storm[v.maps] : [] }));
  }
  /** Water from wells where our units run short. All hexes are asked for at once. */
  function* wells() {
    const s = run.s; for (let round = 0; round < 2; round++) {
      const g = G(), list = [], bad = []; for (const [h, us] of P.camps(s)) {
        const p = E.placeAt(g, h); if (!["village", "bir"].includes(p.kind) || E.piped(g, h)) continue; const need = 3 * sum(us, (u) => (u.cls === "convoy" ? 0 : sum(E.waterFor(u, true, g.rulings), (x) => x.n))), have = E.have(g, h, "water") + sum(us, (u) => u.cargo.water || 0), crew = us.filter((u) => u.cls !== "convoy" && !u.rp && (!u.parent || !g.units[u.parent]) && !spent(u) && !u.flags.working); if (!crew.length || !need) continue;
        if (p.well === "poisoned" && !round && okTry((x) => E.wellAction(x, { id: crew[0].id, hex: h, what: "sweeten", die: 1 }))) bad.push({ h, u: crew[0] }); if (p.well !== "ok" || have >= need) continue; const u = crew[round]; if (u && okTry((x) => E.wellAction(x, { id: u.id, hex: h, what: "draw", free: true, die: 1, second: 6 }))) list.push({ h, u, lack: need - have, kind: p.kind });
      }
      list.sort((a, b) => b.lack - a.lack); list.length = Math.min(8, list.length);
      if (list.length) {
        const v = yield* once(`wells ${round} ${list.map((x) => x.h).join(" ")}`, { title: "Water from wells", text: ["One die for each well. [52.13]", ...list.map((x, i) => `${i + 1}. ${place(x.h)}: ${x.u.name}`)], fields: [{ k: "rolls", label: many(list.length), type: "rolls", die: 6, n: list.length }] });
        const more = list.map((x, i) => ({ ...x, die: v.rolls[i] })).filter((x) => REF.supply.wells[x.kind][x.die][1]); if (more.length) { const w = yield { title: "Do the wells hold?", text: ["A second die for each of these wells. A 1 empties it. [52.13]", ...more.map((x, i) => `${i + 1}. ${place(x.h)}`)], fields: [{ k: "rolls", label: many(more.length), type: "rolls", die: 6, n: more.length }] }; more.forEach((x, i) => { x.second = w.rolls[i]; }); }
        list.forEach((x, i) => { const y = more.find((z) => z.h === x.h); act(s, "draw water", (n) => E.wellAction(n, { id: x.u.id, hex: x.h, what: "draw", free: true, die: v.rolls[i], second: y ? y.second : "" })); });
      }
      if (bad.length) { const v = yield { title: "Poisoned wells", text: ["One die for each. 1 to 3 makes the water good again. [52.17]", ...bad.map((x, i) => `${i + 1}. ${place(x.h)}: ${x.u.name}`)], fields: [{ k: "rolls", label: many(bad.length), type: "rolls", die: 6, n: bad.length }] }; bad.forEach((x, i) => act(s, "sweeten a well", (n) => E.wellAction(n, { id: x.u.id, hex: x.h, what: "sweeten", die: v.rolls[i] }))); }
      if (!list.length) return;
    }
  }
  /* The segments of the Organization Phase in the order of the sequence of play, then what arrives (V.C, V.D).
   * Units that leave get their trucks before anyone else does. */
  function* water() { const s = run.s; yield* wells(); BASE.feed(s); if ((G().supply || {}).water !== E.stageKey(G())) act(s, "water", (g) => E.waterStage(g)); yield; }
  function* regroup(b) {
    const s = run.s; if (s === "ax") { STAFF.rommelStage(); STAFF.outfit(); } STAFF.events(s); if (s === "cw") STAFF.withdraw(false); P.raid.organize(s); STRONG.equip(b); yield; STAFF.setHold(); STAFF.join(s); yield; STAFF.upgrade(s); STAFF.attachLoose(s); }
  function* build() { STAFF.build(run.s); STAFF.setHold(); yield; }
  function* train() { STAFF.train(run.s); STAFF.setHold(); yield; }
  function* supply(b) { STRONG.fill(b); yield; BASE.feed(run.s); }
  /** What arrives comes after the work of the Organization Phase, so it joins in that from the next stage on. Points may train at once (20.43). */
  function* arrivals() {
    const s = run.s; yield* production(); if (s === "ax") { SEA.landConvoys(); yield; } else STAFF.comeBack(); yield; STAFF.arrive(s);
    for (const u of Object.values(G().units)) if (u.gap && !u.groups.length) P.left(`${u.name} has no printed strength. Enter it on the Forces page.`);
    STAFF.receive(s); STAFF.train(s); STAFF.setHold(); yield; if (s === "ax") SEA.boxLoads();
  }
  /** Ports change hands with the troops in them, as far as we can see. */
  function* holders() { const mine = P.fighters(run.s), his = P.fighters(other(run.s)); for (const name of SEA.LAND) { const hexes = REF.sea.ports[name].hexes, us = hexes.some((h) => mine.has(h)), him = hexes.some((h) => his.has(h)), who = us && !him ? run.s : him && !us ? other(run.s) : ""; const was = E.portOf(G(), name).held; if (!who || was === who) continue; const take = () => act(run.s, "port changes hands", (g) => E.fixPort(g, name, "held", who)); if (who !== run.s || was !== other(run.s)) { take(); continue; }
      const p = E.portOf(G(), name), v = yield { title: `${name} is ours`, text: ["Ask the enemy in what state he left the port."], fields: [["bomb", "Levels lost to bombs"], ["block", "Levels blocked"], ["mines", "Mines"]].map(([k, t]) => num(k, t, { need: true, max: 20, value: String(p[k] || 0) })) }; take(); for (const k of ["bomb", "block", "mines"]) if (v[k] !== p[k]) act(run.s, "state of a port", (g) => E.fixPort(g, name, k, v[k])); } }
  function* ports() { yield* holders(); yield* PARTS.harbor(); if (run.s === "cw") SEA.coast(); }
  const TOWNS = ["E1829", "E1830", "E1930", "E1931", "E1730", "E3613", "E3714"], limited = () => run.s === "cw" && ["race-for-tobruk", "desert-fox-campaign"].includes(G().scenario) && G().gt <= 30, frozen = () => limited() && G().gt === 26;
  /** 61.38: who may leave Cairo and Alexandria. One battalion in a stage, one tank battalion of the 7th Armored with 75% of its tanks and one other of its battalions. The rest stay. */
  function release() {
    if (!limited()) return; const g = () => G(), town = (u) => TOWNS.includes(P.hexOf(g(), u)), desert = (u) => /^7th-armored-division/.test(u.ref), exempt = (u) => /^18th-australian-brigade/.test(E.topOf(g(), u).ref) && 3 * g().gt + g().ops >= 82;
    let free = run.free; if (!free) {
      free = []; const men = Object.values(g().units).filter((u) => town(u) && !u.hq && E.isCombat(u) && !u.rp && !u.train && E.toeOf(u) > 0 && !exempt(u) && !u.flags.working && !(P.ref.recall || []).includes(u.id)).sort((a, x) => E.toeOf(x) - E.toeOf(a)), take = (f) => { const u = men.find((x) => !free.includes(x.id) && f(x)); if (!u) return; if (u.parent && !act(run.s, "a unit is released", (n) => E.detach(n, { id: u.id }), { quiet: true })) return; free.push(u.id); };
      if (!frozen()) { take((u) => !desert(u)); take((u) => desert(u) && u.cls === "tank" && E.ownStrength(u) >= 0.75 * u.max); take((u) => desert(u) && u.cls !== "tank"); } run.free = free;
      P.left(frozen() ? "No unit in Cairo or Alexandria may move in this stage. [61.38]" : `From Cairo and Alexandria only these may leave this stage: ${free.map((id) => g().units[id].name).join(", ") || "nobody"}. Headquarters and the 18th Australian Brigade are extra. [61.38]`);
    }
    P.ref.hold = [...new Set([...(P.ref.hold || []), ...Object.values(g().units).filter((u) => isTop(u) && u.cls !== "convoy" && town(u) && !free.includes(u.id) && !exempt(u)).map((u) => `cw${u.id}`)])];
  }
  const isTop = (u) => !u.parent || !G().units[u.parent];
  function* reserve() { STAFF.setHold(); release(); PARTS.reserve(); yield; }
  function* move(b) { const s = run.s; STAFF.setHold(); release(); if (!TABLE.moved()) { if (!frozen()) yield* SEA.sendCrew(s); if (!limited()) { yield* STAFF.tutors(s); STAFF.setHold(); yield* STAFF.spread(s, false); } } yield* resume(b); yield* PARTS.fight(b); if (s === "cw") { if (!frozen()) yield* STAFF.railway(); } else { STAFF.leaveTripoli(); yield; STAFF.rommelMoves(); } }
  function* convoys(b) {
    const s = run.s; if (s === "cw") { STAFF.setHold(); release(); if (frozen()) P.ref.carts = Object.values(G().units).filter((u) => u.cls === "convoy" && TOWNS.includes(P.hexOf(G(), u))).map((u) => u.id); else STAFF.carts(E.withdrawals(G(), 9)); }
    STAFF.prisoners(s); if (s === "ax") yield* SEA.boxes(); STRONG.think(b); yield; yield* b.haul(); yield* PARTS.rounds(); if (!frozen()) yield* P.flyers.driving(s); if (s === "cw" && !frozen()) yield* STAFF.cartsMove(); if (!frozen()) { yield* STAFF.forward(s); yield* STAFF.spread(s, true); } if (s === "cw") { if (!frozen()) SEA.troops(); } else SEA.ships();
  }
  function tow() {
    const s = run.s, z = P.zoc(s), key = E.stageKey(G()), held = P.camps(s), shops = [...new Set([...REF.places.flatMap((p) => p.hexes), ...Object.keys(G().places)])].filter((h) => E.facilityAt(G(), h) && !z.hold.has(h)); let k = 0;
    for (const h of [...new Set(G().markers.map((m) => m.hex))].filter(validHex)) {
      const near = shops.filter((x) => x !== h).sort((a, b) => P.dist(a, h) - P.dist(b, h))[0]; if (k >= 14 || z.hold.has(h) || E.facilityAt(G(), h) || !near || P.dist(h, near) >= 90 || (z.zoc.has(h) && !(held.get(h) || []).some(E.isCombat))) continue;
      const lots = Object.fromEntries(G().markers.filter((m) => m.hex === h && m.tried !== key && m.towed !== key).map((m) => [m.id, m.n])), way = P.way(h, near); for (let i = Math.min(way.length, 20); i > 0 && Object.keys(lots).length; i = Math.floor(i / 2)) { const a = E.tow(G(), { lots, steps: P.steps(way.slice(0, i), z), how: "phase", zoc: false }); if (okay(a)) { act(s, "tow", () => a); k++; break; } }
    }
  }
  /** Every repair we can afford is tried first on a copy, so that all dice can be rolled together. */
  function* repair() {
    const s = run.s, z = P.zoc(s), held = P.camps(s), key = E.stageKey(G()), jobs = [], keep = P[s], total = (h, x) => E.have(G(), h, x) + sum((held.get(h) || []).filter((u) => u.cls !== "convoy"), (u) => Number(G().units[u.id].cargo[x]) || 0);
    for (const h of [...new Set(G().markers.map((m) => m.hex))].filter((x) => validHex(x) && !z.hold.has(x))) {
      const shop = E.facilityAt(G(), h), where = shop || "field", zoc = z.zoc.has(h); if ((!(held.get(h) || []).length && where === "field") || (zoc && where !== "major") || (where !== "major" && /storm/.test(E.weatherAt(G(), h)))) continue;
      for (const x of E.repairGroups(G(), h)) {
        const o = { hex: h, key: x.key, where, zoc }, p = E.repairPlan(G(), o); if (jobs.length >= 14 || !p || !p.free || (where === "field" && x.dead && !p.squads.length) || (!x.dead && ((G().mend || {}).at === key ? G().mend.keys : []).includes(`${h} ${x.key}`))) continue; const n = p.quick ? p.free : Math.min(p.free, ...["fuel", "stores"].map((y) => (p.each[y] ? Math.floor(total(h, y) / p.each[y]) : Infinity))); if (n < 1 || !STAFF.mendRoom(s, h, x, n)) continue;
        const a = P.safe("a look ahead", () => E.recordRepair(G(), { ...o, n, die: 1, dice: Array(n).fill(1), pick: "medium" })); if (okay(a)) { P[s] = E.enact(G(), a); jobs.push({ o, n, dead: !!x.dead, dice: x.dead ? n : 1, text: `${place(h)}: ${n} ${x.label || x.name || x.key.split("|").pop()}${x.dead ? ", destroyed" : ""}${x.dead && n > 1 ? `, ${n} dice` : ""}` }); }
      }
    }
    P[s] = keep; if (!jobs.length) return; const all = sum(jobs, (j) => j.dice);
    const v = yield { title: "Repair", text: [`One die for each line, unless it says more. [22.25, 22.43]`, ...jobs.map((j, i) => `${i + 1}. ${j.text}`)], fields: [{ k: "rolls", label: many(all), type: "rolls", die: 6, n: all }] }; let at = 0;
    for (const j of jobs) { const dice = v.rolls.slice(at, (at += j.dice)); act(s, "repair", (g) => E.recordRepair(g, { ...j.o, n: j.n, die: dice[0], dice, pick: "medium" })); }
  }
  function* track() { BASE.rail("cw"); yield; }
  function* towing() { tow(); yield; }
  function* close(b) {
    const s = run.s; BASE.close(s); if (s === "cw") { STAFF.withdraw(true); for (const x of E.withdrawals(G(), 0)) P.left(`Due to leave this stage: ${x.text || x.key}. See the Campaign page.`); } STAFF.matildas(s);
    for (const j of E.thirsty(G())) if (!act(s, "water for work", (g) => E.waterWork(g, j.n), { quiet: true })) act(s, "halt work, no water", (g) => E.stopWork(g, j.n));
    yield* PARTS.sweep(b); }
  /* ---------- fights ---------- */
  /** CP a unit may still go to in a fight: half as much again as its CPA, but not without its Pasta Point (52.6). */
  const most = (x) => (E.workCpa(G(), E.topOf(G(), x.u).id) || 0) * (x.u.flags.noPasta || E.topOf(G(), x.u).flags.noPasta ? 1 : 1.5);
  /** Losses the enemy's fire causes count even when the book finds something wrong with the fight. */
  const suffer = (what, f) => { const a = P.safe(what, () => E.recordFight(G(), f)); if (a && !a.blocked) P[run.s] = E.enact(G(), a); else P.left(`I could not record our losses from ${what}: ${f.extra} Raw points, roll ${f.roll}. Enter it on the Fight page.`); };
  /** Would the book take this fight? Asked before the player rolls anything. */
  const takes = (f) => { const a = P.safe("a look ahead", () => E.recordFight(G(), f)); return !!a && !a.issues.some((i) => i.level === "illegal"); };
  const SIZE = [["0", "Company or less, 0"], ["1", "Battalion, 1"], ["2", "Brigade or regiment, 2"], ["3", "Division shell, 3"], ["5", "Division, 5"]];
  const gunName = (x) => `${x.u.name}${x.g.w ? ` (${x.name})` : ""}, ${fmt(x.used)} TOE`;
  /** The enemy in a hex is gone: from our list, and from what the computer plans with. */
  function foeLeaves(T, to, why) {
    const s = run.s, o = other(s), units = {}; for (const [id, u] of Object.entries(P[o].units)) { const at = P.hexOf(P[o], u) === T; if (!at) units[id] = u; else if (to) units[id] = { ...u, hex: to }; } P[o] = { ...P[o], units };
    P[s] = E.commit(G(), `The enemy ${why} ${T}${to ? ` for ${to}` : ""}`, [], (n) => { if (!n.recon) return; if (to) for (const x of n.recon.seen) { if (E.map.onSheet(normHex(x.hex)) === T) x.hex = to; } else n.recon.seen = n.recon.seen.filter((x) => E.map.onSheet(normHex(x.hex)) !== T); });
    if (!to && why === "leaves") P.left(`The enemy's counters from ${place(T)} are off the list. Enter where they went. With the live link, move them in VASSAL and the computer finds them there.`); P.left(`If the enemy left a dump at ${place(T)}, enter what we captured on the Supplies page.`);
  }
  /** Losses the fight showed make the counters in our list weaker. named: the Raw points he told us in a Close Assault, 0 when nobody defended; they say how strong he was. They are set against his printed strength, so that a place once found weak can be found strong again. */
  function foeLoses(b, T, pct, named = null) {
    const s = run.s, told = b.set.seen && named > 0, seen = E.recon(G()).seen, full = (x) => (E.map.onSheet(normHex(x.hex)) === T && P.enemy.refOf(G(), x) ? { ...x, toe: null } : x);
    const foe = told ? P.enemy.standIn({ ...G(), recon: { ...E.recon(G()), seen: seen.map(full) } }, [...b.met]).game : P[other(s)], share = b.set.seen && named != null ? STRONG.share(foe, T, named || null) : 1; if (!(pct > 0) && share === 1 && !told) return; const left = new Map(), now = 3 * G().gt + G().ops; for (const u of Object.values(foe.units)) if (!u.parent && P.hexOf(foe, u) === T) { const row = b.foe.get(T), all = sum(E.membersOf(foe, u.id), E.toeOf), had = told || share !== 1 ? all * share : row && row.units.length === 1 ? row.toe : all; left.set(+u.id.slice(1), Math.max(1, Math.round(had * (1 - pct / 100)))); }
    if (!left.size) return; P[s] = E.commit(G(), `The enemy at ${T} is weaker`, [], (n) => { for (const x of (n.recon || { seen: [] }).seen) if (left.has(x.id)) x.toe = left.get(x.id); });
    const x = P.enemy.standIn(G(), [...b.met]); P[other(s)] = x.game; b.know = x.know; void now;
  }
  const armoured = (g, h) => E.unitsIn(g, h).some((u) => u.groups.some((x) => x.toe > 0 && ((E.ratingsOf(x.w || u.code || "", g.gt, g.rulings, false) || {}).prot != null)));
  function* prisoners(T, from, words) { const v = yield { tell: [words], title: `Prisoners at ${place(T)}`, text: ["Ask the enemy how many of the TOE points we captured are infantry or engineers. Leave 0 if there are none. [15.85]"], fields: [num("men", "TOE points of men", { need: true, max: 99 })] }; if (v.men > 0 && !act(run.s, "take prisoners", (g) => E.takePrisoners(g, { n: Math.round(v.men), hex: from[0], from: [from[0]], reach: 3 }), { quiet: true })) P.left(`Enter ${v.men} prisoners taken at ${T} on the Campaign page.`); }
  const PHASES = ["start", "leave", "armor", "assault", "result"];
  const gear = (T) => P.left(`Guns, tanks and trucks captured at ${T} become our Replacement Points. Enter them on the Supplies page, Captured equipment. [15.86, 28.3]`);
  /** The fight broken off by a stop, if it can still go on. */
  function* resume(b) {
    const w = mem(G()).fight, s = run.s; if (!w) return; const drop = (why) => { P[s] = { ...G(), pilot: { ...mem(G()), fight: undefined } }; delete P[s].pilot.fight; if (w.at !== "start" && w.key === E.stageKey(G())) P.left(`The attack on ${w.T} was broken off after our barrage or anti-armor fire: ${why}.${w.v3 ? ` The dice typed for the assault were ${["myMoraleRoll", "foeMoraleRoll", "rollA", "rollD", "capDie"].map((k) => w.v3[k]).filter(Boolean).join(", ")}.` : ""} Finish it on the Fight page if you wish.`); };
    if (w.key !== E.stageKey(G())) return drop(""); STRONG.think(b); const from = w.from.filter((h) => P.near(h).includes(w.T) && w.ids.some((id) => G().units[id] && P.hexOf(G(), G().units[id]) === h)); if (!(P.fighters(other(s)).has(w.T) || (b.clears && P.loners(other(s)).has(w.T))) || !b.foe.has(w.T)) return drop("the enemy is no longer entered there"); if (!from.length) return drop("our units are no longer next to it");
    const mine = (x) => w.ids.includes(E.topOf(G(), x.u).id), end = yield* TABLE.fight(b, from, w.T, { ids: w.ids, heavy: w.tanks, guns: mine, storms: mine, shoots: (x) => !w.hold && mine(x) && (x.cat === "anti_tank" || (x.cat === "tank" && w.tanks)), hold: w.hold, assault: !w.hold, back: w }); if (end === "gone") P.emptied(s, w.T); if (!TABLE.moved()) TABLE.segment(s);
  }
  function* fight(b, from, T, o) {
    const s = run.s, foe = other(s), g = G, may = o.storms, seen = b.foe.get(T); let ground = LAND.ground(foe, from, T); const known = b.forts[T] != null, mined = () => (E.worksAt(g(), T).mine || "") === "enemy"; if (known) Object.assign(ground, { fort: b.forts[T], mines: mined() }); const set = (x) => { ground = x; LAND.setField(x); };
    const troops = [...new Set(E.unitsIn(g(), from[0]).concat(from.slice(1).flatMap((h) => E.unitsIn(g(), h))).filter((u) => E.toeOf(u) > 0 && o.guns({ u, cat: u.cls })))];
    try {
      set(ground); const keep = LAND.kept(s, from, T, may), w = o.back || {}, at = o.back ? PHASES.indexOf(w.at) : 0, told = [...(w.told || [])], gone = [pick("empty", "Is the hex empty now?", [["no", "No"], ["yes", "Yes"]]), hexAt("to", "Hex he goes to, if you know it", { when: (v) => v.empty === "yes" })];
      /** Keep in the book how far this fight has come, so that it goes on from there after a stop. */
      const mark = (phase, more) => { P[s] = { ...g(), pilot: { ...mem(g()), fight: { key: E.stageKey(g()), at: phase, T, from: [...from], ids: o.ids, tanks: !!o.heavy, hold: !!o.hold, told: [...told], ...more } } }; };
      /* Barrage, his and ours, and what stands there. */
      let guns = LAND.afford(g(), "barrage", LAND.rows(g(), LAND.base("barrage", "att", "out", from)).filter((x) => o.guns(x) && x.u.stage.aim !== "ship" && !E.airPinned(g(), x.u, "own") && spent(x.u) + 5 <= most(x)), keep); if (guns.some((x) => x.u.nat === "Italian") && new Set(guns.map((x) => x.hex)).size > 1) guns = guns.filter((x) => x.hex === guns[0].hex);
      if (guns.length && !takes({ ...LAND.base("barrage", "att", "out", [...new Set(guns.map((x) => x.hex))]), use: LAND.useOf(guns), target: "infantry", at: T, roll: 33, truckRoll: 33 })) guns = [];
      const names = [...new Set([].concat(...(seen ? seen.units : []).map((id) => (P[foe].units[id] ? [P[foe].units[id].name] : []))))], cls = { tank: "armor", recce: "armor", artillery: "gun", anti_tank: "gun", anti_air: "gun" }, spots = (seen ? seen.rows : []).map((x) => cls[x.cat] || "infantry"), aim = ["infantry", "armor", "gun"].find((c) => spots.includes(c)) || "infantry", WORD = { infantry: "infantry", armor: "armor", gun: "guns" };
      const facts = [pick("fort", `Fortification level there${known ? ", as last told" : ""}`, [["0", "None"], ["1", "1"], ["2", "2"], ["3", "3"]], known ? { value: String(b.forts[T]) } : {}), pick("mines", "A minefield there?", YES, known || mined() ? { value: mined() ? "yes" : "no" } : {})], leave = [pick("leaves", "Does he retreat before the assault?", [["no", "He stands"], ["yes", "He leaves the hex"], ["none", "Nobody is left in the hex"]]), hexAt("to", "Hex he goes to, if you know it", { when: (v) => v.leaves === "yes" })];
      mark("start"); const v1 = at > 0 ? null : yield { kind: "fight", title: o.hold ? `We hold off ${place(T)} with our guns` : `We attack ${place(T)}`, text: [...(o.hold ? ["Our troops stand in his Zone of Control there, so we must assault him or barrage him. We only barrage. [10.33]"] : []), `From ${from.map(place).join(" and ")} with ${troops.map((u) => `${u.name} ${fmt(E.toeOf(u))}`).join(", ")}.`, `The enemy there, as entered: ${names.join(", ") || "unknown"}. Ask him what you cannot see.`, ...(guns.length ? [`Our barrage: ${guns.map(gunName).join("; ")}, at ${WORD[aim]}.`] : [])],
        fields: [...facts, ...(guns.length ? [pick("aim", "What do our guns hit?", [["infantry", "Infantry"], ["armor", "Armor"], ["gun", "Guns"]], { value: aim }), d66("roll", "Our barrage, two dice"), d66("truckRoll", "Trucks with the target, two dice")] : []), num("raw", "Raw points of his barrage, if he fires"), pick("unit", "Which of our units does he hit?", troops.map((u) => [u.id, `${u.name}, ${P.hexOf(g(), u)}`]), { when: (v) => +v.raw > 0 }), d66("his", "His barrage, two dice", { when: (v) => +v.raw > 0 }), ...(guns.length ? [] : leave.map((f) => (f.k === "to" ? f : { ...f, when: (v) => !(+v.raw > 0) })))] };
      if (v1) { b.forts[T] = +v1.fort; set({ ...ground, fort: +v1.fort, mines: v1.mines === "yes" }); if (mined() !== (v1.mines === "yes")) P[s] = E.enact(g(), E.setWork(g(), T, "mine", v1.mines === "yes" ? "enemy" : "")); }
      if (v1 && guns.length) { const f = { ...LAND.base("barrage", "att", "out", [...new Set(guns.map((x) => x.hex))]), use: LAND.useOf(guns), target: v1.aim, at: T, roll: v1.roll, truckRoll: v1.truckRoll }, a = act(s, "barrage", (x) => E.recordFight(x, f)); if (a) { const r = a.r.result, t = a.r.trucks.result; keepSaid(`shelled ${T}`, "yes"); told.push(`our barrage on your ${WORD[v1.aim]} at ${T}: ${r.toe ? `${r.toe} TOE lost` : "no loss"}${r.pin ? ", pinned" : ""}${t && t.toe ? `. If it has trucks: ${t.toe} Truck Point${t.toe > 1 ? "s" : ""} lost` : ""}`); tell(told[0]); } else P.left(`I could not record the barrage on ${T}. Your roll was ${v1.roll}. Enter it on the Fight page.`); }
      if (v1 && v1.raw > 0) { const f = { ...LAND.base("barrage", "att", "in", [P.hexOf(g(), g().units[v1.unit])]), fort: 0, terrain: E.map.groundAt(P.hexOf(g(), g().units[v1.unit])), extra: v1.raw, unit: v1.unit, roll: v1.his }; f.fort = E.fortAt(g(), P.hexOf(g(), g().units[v1.unit])).level || 0; const r = E.barrage(g(), f).result; if (r) f.lose = LAND.lose(g(), f, r.toe, "toe"); suffer("the barrage", f); }
      if (o.hold) return null; let v2 = v1 || {}; if (at < 2 && !v2.leaves) { mark("leave"); v2 = yield { kind: "fight", title: `Retreat before the assault at ${place(T)}`, text: ["He may leave now, before the assault. [13.0]"], tell: told, fields: leave }; }
      if (v2.leaves === "yes") { foeLeaves(T, v2.to, "leaves"); return "gone"; } if (v2.leaves === "none") { foeLeaves(T, "", "is gone from"); return "gone"; }

      /* Anti-armor fire: both sides at once, so both are worked out before either loses anything. */
      const open = from.filter((h) => { const whole = ground; LAND.setField({ ...LAND.ground(foe, [h], T), fort: whole.fort, mines: whole.mines }); try { return !E.armor(g(), LAND.base("armor", "att", "out", [h])).barred.length; } finally { LAND.setField(whole); } }), dry = (x) => !(x.u.fuel > 0) && !E.have(g(), x.hex, "fuel"), sides = (l) => ({ ...LAND.ground(foe, l, T), fort: ground.fort, mines: ground.mines });
      if (open.length && at < 3) {
        const whole = ground; set(sides(open)); let shooters = LAND.afford(g(), "armor", LAND.rows(g(), LAND.base("armor", "att", "out", open)).filter((x) => x.cat !== "infantry" && o.shoots(x) && !(["tank", "recce"].includes(x.cat) && dry(x))), keep), ours = open.filter((h) => armoured(g(), h));
        if (shooters.length && !takes({ ...LAND.base("armor", "att", "out", open), use: LAND.useOf(shooters), roll: 33 })) shooters = [];
        if (shooters.length || ours.length) {
          mark("armor"); const v = yield { kind: "fight", title: `Anti-armor fire at ${place(T)}`, text: [...(shooters.length ? [`If he has vehicles with a Protection Rating there, we fire: ${shooters.map(gunName).join("; ")}.`] : []), ...(ours.length ? [`He may fire at our armor in ${ours.join(" and ")}.`] : []), "Both sides fire at the same time. [14.0]"], tell: told,
            fields: [...(shooters.length ? [pick("armor", "Has he armor there?", YES), d66("roll", "Our fire, two dice", { when: (x) => x.armor === "yes" })] : []), ...(ours.length ? [num("raw", "Raw points of his fire, if he fires"), d66("his", "His fire, two dice", { when: (x) => +x.raw > 0 })] : [])] };
          const A = shooters.length && v.armor === "yes" ? { ...LAND.base("armor", "att", "out", open), use: LAND.useOf(shooters), roll: v.roll } : null, D = v.raw > 0 ? { ...LAND.base("armor", "att", "in", ours), extra: v.raw, roll: v.his } : null; if (D) D.lose = LAND.lose(g(), D, E.armor(g(), D).result || 0, "armor");
          if (A) { const a = act(s, "anti-armor fire", (x) => E.recordFight(x, A)); if (a) { told.push(`our anti-armor fire at ${T}: ${fmt(a.r.result)} Damage Points`); tell(told[told.length - 1]); } else P.left(`I could not record our anti-armor fire at ${T}. Your roll was ${v.roll}. Enter it on the Fight page.`); } if (D) suffer("the anti-armor fire", D);
        } set(whole);
      }

      /* The assault. Vehicles cannot climb an escarpment (15.34): when some come another way, the hexes below it stay out. */
      let hexes = from; if (from.length > 1) { const flat = from.filter((h) => !LAND.ground(foe, [h], T).sides.includes("up_escarpment")); if (flat.length && flat.length < from.length) { const whole = ground; set(sides(flat)); if (LAND.rows(g(), LAND.base("assault", "att", "out", flat)).some((x) => may(x) && !(x.u.mob === "foot" && !x.rides) && x.u.mob !== "camel")) hexes = flat; else set(whole); } }
      const fit = (x) => may(x) && LAND.climbs(x) && spent(x.u) + 5 - (x.u.stage.seg || 0) <= most(x) && !x.u.flags.noWater && x.u.stage.flown !== "lift" && (x.u.flags.release === "none" || !(x.u.stage.assaults > 0 || (x.u.flags.release === "II" && x.u.stage.probes))) && !x.u.stage.reserve && !E.airPinned(g(), x.u, "own") && !x.u.rp && !(x.u.stage.shot || {})[x.i] && !((x.cat === "tank" || x.cat === "recce" || x.rides) && dry(x));
      const list = LAND.afford(g(), "assault", LAND.rows(g(), LAND.base("assault", "att", "out", hexes)).filter(fit)); if (!list.length) { P.count("assault not possible"); return null; }
      const f = { ...LAND.base("assault", "att", "out", [...new Set(list.map((x) => x.hex))]), use: LAND.useOf(list) }; f.eng = ground.fort > 0 && ground.terrain !== "major_city" && list.some((x) => x.u.cls === "engineer");
      const ax = foe === "ax", rep = (cat) => { const x = (seen ? seen.rows : []).find((y) => y.cat === cat && y.r.def > 0) || null; if (x) return x.k; const l = cat === "tank" ? Object.keys(REF.weapons).filter((k) => REF.weapons[k].cat === "tank") : Object.keys(REF.codes).filter((k) => REF.codes[k].cls === "infantry"), n = ax ? /^(it|de)[|:]/ : /^cw[|:]/; return l.find((k) => n.test(k) && ((E.ratingsOf(k, g().gt, g().rulings, true) || {}).def > 0)); }, stands = (v) => v.how === "fights";
      const mine = E.assault(g(), f), test = { ...f, foe: [], extra: Math.max(1, mine.me.raw), foeSize: 1, foeMorale: 0, foeCoh: 0, myMoraleRoll: 33, foeMoraleRoll: 33, rollA: 33, rollD: 33, capDie: 3 }, seenA = E.assault(g(), test); if (seenA.A) { test.lose = LAND.lose(g(), test, seenA.A.lost, "raw", seenA.A.guns); test.after = "contact"; if (!takes(test)) { P.count("assault not possible"); return null; } }
      if (at < 4) mark("assault"); const v3 = at > 3 ? w.v3 : yield { kind: "fight", title: `Close Assault on ${place(T)}`, text: [`We assault with ${list.map(gunName).join("; ")}: ${fmt(mine.me.raw)} Raw points. Ask the enemy what defends. If he uses this app too, its Fight page shows the numbers. If his units lack water it shows Raw points already halved: ask for twice that.`], tell: told,
        fields: [pick("how", "What does he do?", [["fights", "He defends"], ["bare", "Nobody there can defend"], ["pinned", "All his defenders are pinned"], ["back", "He commits nobody and goes back"], ["none", "Nobody is left in the hex"], ["dry", "He has no ammunition and surrenders"]]),
          num("raw", "His Raw Close Assault points, before halving for lack of water", { need: true, when: stands }), num("tanks", "TOE of tanks among them", { when: stands }), num("foot", "TOE of infantry among them", { when: stands }), pick("size", "His largest unit", SIZE, { when: (v) => ["fights", "pinned", "bare"].includes(v.how) }), num("morale", "His Basic Morale", { min: -3, max: 3, need: true, when: (v) => stands(v) || v.how === "pinned" }), num("coh", "His Cohesion, after the CP of this fight", { min: -30, max: 10, need: true, when: (v) => stands(v) || v.how === "pinned" }), ...(ax ? [pick("rommel", "Is Rommel there?", YES, { value: "no", when: stands })] : []),
          num("held", "Raw points of his pinned units", { when: (v) => stands(v) || v.how === "pinned" }), num("rest", "Raw points he holds back", { when: stands }), pick("fuel", "Do his tanks lack fuel?", YES, { value: "no", when: (v) => +v.tanks > 0 }), pick("thirst", "Do his defenders lack water?", YES, { value: "no", when: stands }),
          ...[["myMoraleRoll", "Our morale"], ["foeMoraleRoll", "His morale"], ["rollA", "Attacker's assault"], ["rollD", "Defender's assault"]].map(([k, t]) => d66(k, `${t}, two dice`, { when: (v) => ["fights", "bare", "pinned"].includes(v.how) })), d6("capDie", "One die for captures, used only if some are", { when: (v) => ["fights", "bare", "pinned"].includes(v.how) })] };
      mark("result", { v3 }); const city = ground.terrain === "major_city"; if (v3.how === "none") { foeLeaves(T, "", "is gone from"); return "gone"; }
      if (v3.how === "back") {
        const words = `you committed nobody at ${T}: go back three hexes and take 3 Disorganization${city ? ". In a Major City you may stay" : ", and lose 10% of the Raw points for each hex you do not go"} [15.29, 15.82]`, v = yield { kind: "fight", title: `Does he leave ${place(T)}?`, text: ["He committed nobody to the assault, so he must go back."], tell: told.concat(words), fields: gone };
        tell(words); if (v.empty !== "yes") { foeLoses(b, T, 0, 0); return null; } foeLeaves(T, v.to, "leaves"); return "gone";
      }
      if (v3.how === "dry") { const words = `everything at ${T} surrenders for lack of ammunition [15.15]`; yield* prisoners(T, f.hexes ? Object.keys(f.hexes) : from, words); tell(words); gear(T); foeLeaves(T, "", "surrenders"); return "gone"; }
      const rows = [["tanks", rep("tank")], ["foot", rep("infantry")]].filter(([k, r]) => v3[k] > 0 && r).map(([k, r]) => ({ k: r, toe: v3[k] })), plainSum = E.theirs(g(), { ...f, foe: rows, extra: 0 }).raw;
      Object.assign(f, { foe: rows, extra: (v3.raw || 0) - plainSum, noDef: v3.how === "bare", pinnedAll: v3.how === "pinned", foeSize: +v3.size, foeMorale: v3.morale || 0, foeCoh: v3.coh || 0, foeRommel: v3.rommel === "yes", foePinned: v3.held || 0, foeRest: v3.rest || 0, noFuel: v3.fuel === "yes", dry: v3.thirst === "yes", myMoraleRoll: v3.myMoraleRoll, foeMoraleRoll: v3.foeMoraleRoll, rollA: v3.rollA, rollD: v3.rollD, capDie: v3.capDie });
      let r = E.assault(g(), f); const dice = `morale ${f.myMoraleRoll} and ${f.foeMoraleRoll}, assault ${f.rollA} and ${f.rollD}, captures ${f.capDie}`;
      if (r.yieldA) { for (const h of Object.keys(f.hexes)) { const ids = E.unitsIn(g(), h).filter((u) => !u.parent || !g().units[u.parent]).map((u) => u.id); if (ids.length) act(s, "surrender: morale", (x) => E.surrender(x, { ids, forced: true })); } tell(`our attackers at ${T} lose their nerve and surrender [17.25]`); return null; }
      if (r.yieldD) { const words = `your units at ${T} surrender after the morale roll [17.25]`; yield* prisoners(T, Object.keys(f.hexes), words); tell(words); gear(T); foeLeaves(T, "", "surrenders"); return "gone"; }
      if (r.final == null || !r.A || !r.D) { P.left(`I could not work out the assault on ${T}. The rolls were: ${dice}. Use the Fight page.`); return null; }
      const D0 = r.D, hint = `Defender: ${fmt(D0.pct)}% lost, ${fmt(D0.lost)} Raw points${D0.guns ? `, of them guns with ${fmt(D0.guns)} Vulnerability` : ""}${D0.captured ? `, ${fmt(D0.prisoners || 0)} of them captured` : ""}.`; let empty = false, to = "", men = 0, back = D0.retreat || 0;
      if (D0.retreat || D0.captured || D0.lost > 0) {
        const v = yield { kind: "fight", title: `Result at ${place(T)}`, text: [`Column ${E.assaultColumns[r.final].label}. Attacker: ${fmt(r.A.pct)}% lost, ${fmt(r.A.lost)} Raw points. ${hint}`, ...(D0.retreat ? [`He must go back ${D0.retreat} hex${D0.retreat > 1 ? "es" : ""}. ${city ? "In a Major City he may stay without more loss." : "Each hex he refuses costs 10% more."} [15.82]`] : [])], tell: told,
          fields: [...(D0.retreat ? [num("stay", "Hexes he refuses to go back", { need: true, max: D0.retreat })] : []), ...gone, ...(D0.captured ? [num("men", "TOE of men we captured, 0 if none", { need: true, max: 99 })] : [])] };
        if (v.stay) { back -= v.stay; if (!city) { f.stay = v.stay; r = E.assault(g(), f); } } empty = v.empty === "yes"; to = v.to || ""; men = v.men || 0; if (D0.captured) gear(T);
      }
      f.lose = LAND.lose(g(), f, r.A.lost, "raw", r.A.guns); const ourMen = r.A.captured ? Math.min(sum(E.ours(g(), f).filter((x) => x.lost && ["infantry", "engineer"].includes(x.cat)), (x) => x.lost), Math.ceil(r.A.prisoners || 0)) : 0; f.after = r.A.engaged && !empty ? "engaged" : "contact"; f.won = empty; let done = null; if (men) done = act(s, "assault", (x) => E.recordFight(x, { ...f, gotMen: men, gotHex: Object.keys(f.hexes)[0] }), { quiet: true }); if (!done) { done = act(s, "assault", (x) => E.recordFight(x, f)); if (done && men) P.left(`Enter ${men} prisoners taken at ${T} on the Campaign page.`); }
      if (!done) { P.left(`I could not record the assault on ${T}: ${P.why(E.recordFight(g(), f)).join(" ")} The rolls were: ${dice}. Use the Fight page.`); return null; }
      tell(`assault on ${T}: you lose ${fmt(r.D.lost)} Raw points (${fmt(r.D.pct)}%)${r.D.guns ? `, of them guns with ${fmt(r.D.guns)} Vulnerability` : ""}${r.D.captured ? `; ${fmt(r.D.prisoners || 0)} Raw points are captured` : ""}${back > 0 ? `; retreat ${back}` : ""}${ourMen ? `; you capture ${ourMen} TOE of our infantry and engineers` : r.A.captured ? "; some of our losses are captured" : ""}${r.A.engaged && !empty ? "; both sides are Engaged" : ""}`);
      foeLoses(b, T, r.D.pct, v3.how === "pinned" && !(v3.held > 0) ? null : (v3.raw || 0) + (v3.held || 0) + (v3.rest || 0)); if (empty) { foeLeaves(T, to, "leaves"); return "gone"; } return null;
    } finally { LAND.setField(null); }
  }
  /** The table: what strong.js asks for while it moves and fights with one book. */
  const TABLE = {
    *open(s) { if (s === "cw") yield* LAND.recalling(); }, segment(s) { PARTS.release(); P[s] = E.commit(P[s], "New Combat Segment", [], (n) => E.newSegment(n)); if (said("half")) keepSaid("half", ""); if (said("fought")) keepSaid("fought", null); }, takeOver() {},
    /** What a fight came to is saved at once: it cannot be rolled again. */
    *fight(b, from, T, o) { const was = STRONG.struck(run.s), end = yield* fight(b, from, T, o); const { fight: done, ...rest } = mem(G()); void done; P[run.s] = { ...G(), pilot: rest }; keepSaid("fought", [...(said("fought") || []), { T, ids: o.ids || [], ok: !!o.hold || end === "gone" || STRONG.struck(run.s) > was }]); yield { kind: "save" }; return end; },
    /** The Movement Segment is over and the Combat Segment begins. Ships fire now, with the other barrage (30.3). */
    *combat(again) { if (!again) { keepSaid("half", "combat"); yield { kind: "save", end: "Movement" }; } run.step = "Combat"; yield* PARTS.salvo(); },
    /** Was the run stopped after the Movement Segment and before the next one? Then nobody moves again first. */
    moved: () => said("half") === "combat",
    /** The enemy hexes dealt with in this Combat Segment, and by whom. They are not fought again after a stop. */
    fought: () => said("fought") || [],
    /** A round of movement and combat is over, and another comes. */
    *round() { yield { kind: "save", end: "Combat" }; run.step = "Movement"; },
  };

  /* ---------- playing ---------- */
  const flies = (g) => E.squads(g).length > 0, PARTS = {}, part = (k) => function* (b) { yield* PARTS[k](b); };
  const week = (g) => g.ops === 1, fresh = (g) => week(g) || (!!given(g) && E.settingUp(g));
  /** The sequence of play from our chair. at: its number in the sequence of play. part: whose time it is. ticks: the lines of the checklist a step does. gate: the computer waits for the player before it. */
  const WHOLE = "Whole Game-Turn", BOTH = "Both sides", OURS = "Our part", HIS = "The enemy's part", END = "End of the stage";
  const STEPS = [
    { k: "setup", name: "Set-up", part: "Before play", go: setup, when: (g) => E.settingUp(g) && !E.setupBook(g).did.includes("skip") },
    { k: "initiative", at: "I", name: "Initiative", part: WHOLE, go: initiative, when: fresh, ticks: /^I$/ }, { k: "planning", at: "II", name: "Strategic air planning and Malta", part: WHOLE, go: part("planning"), when: (g) => week(g) && flies(g), ticks: /^II\./ },
    { k: "orders", at: "III.A", name: "Naval convoy schedule", part: WHOLE, go: plans, when: (g) => week(g) && g.side === "ax", ticks: /^III\.A$/ }, { k: "lanes", at: "III.B", name: "Convoy lanes", part: WHOLE, go: part("lanes"), when: (g) => week(g) && flies(g), ticks: /^III\.B/ }, { k: "stores", at: "IV", name: "Stores", part: WHOLE, go: stores, when: week, ticks: /^(II\.|III\.|IV)/ },
    { k: "first", at: "V.A", name: "Who goes first", part: BOTH, go: declare, ticks: /^V\.A$/ }, { k: "weather", at: "V.B", name: "Weather", part: BOTH, go: weather, ticks: /^V\.B$/ }, { k: "water", at: "V.C.1, 3", name: "Water and attrition", part: BOTH, go: water, ticks: /^V\.C\.(1|3)$/ }, { k: "regroup", at: "V.C.2", name: "Reorganization", part: BOTH, go: regroup, ticks: /^V\.C\.2$/ },
    { k: "build", at: "V.C.4", name: "Construction", part: BOTH, go: build, ticks: /^V\.C\.4/ }, { k: "train", at: "V.C.5", name: "Training", part: BOTH, go: train, ticks: /^V\.C\.5/ }, { k: "supply", at: "V.C.6", name: "Supply distribution", part: BOTH, go: supply, ticks: /^V\.C\.6$/ }, { k: "ports", at: "V.C.7", name: "Ports and tactical shipping", part: BOTH, go: ports, ticks: /^V\.C\.7$/ },
    { k: "arrive", at: "V.D", name: "Arrivals", part: BOTH, go: arrivals, ticks: /^V\.D$/ }, { k: "bases", at: "V.D", name: "Air bases and new planes", part: BOTH, go: part("bases"), when: flies }, { k: "fleet", at: "V.E", name: "The fleet", part: BOTH, go: part("fleet"), when: (g) => g.side === "cw" || g.gt >= 36, ticks: /^V\.E/ }, { k: "air", at: "V.F", name: "Air missions", part: BOTH, go: part("air"), when: flies, gate: true, ticks: /^V\.F/ },
    { k: "reserve", at: "V.G", name: "Reserve designation", part: OURS, go: reserve, ticks: /^V\.G$/ }, { k: "move", at: "V.H", name: "Movement and combat", part: OURS, go: move, ticks: /^V\.H/ }, { k: "convoys", at: "V.J", name: "Truck convoys", part: OURS, go: convoys, ticks: /^V\.J$/ }, { k: "track", at: "V.K", name: "Railroad", part: OURS, go: track, when: (g) => g.side === "cw", ticks: /^V\.K$/ }, { k: "tow", at: "V.L.1", name: "Towing", part: OURS, go: towing, ticks: /^V\.L\.1$/ }, { k: "repair", at: "V.L.2", name: "Repair", part: OURS, go: repair, ticks: /^V\.L\.2$/ }, { k: "patrol", at: "V.M", name: "Patrols and raiders", part: OURS, go: part("patrol"), ticks: /^V\.M$/ },
    { k: "his", at: "V.G to V.M", name: "The enemy moves and fights", part: HIS, go: function* () { yield; }, gate: true, theirs: true, ticks: /^V\.[GHJKLM]/ }, { k: "close", name: "Loose ends", part: END, go: close, ticks: /^VIII/ }];
  /** The steps of this stage in the order in which they are played: the enemy's part comes before ours when he goes first (7.11). Until that is known, we take it that he does. */
  function order(g) { const all = STEPS.filter((x) => !x.when || x.when(g)); if (E.guideOf(g).first === "us") return all; const his = all.find((x) => x.k === "his"), rest = all.filter((x) => x !== his), i = rest.findIndex((x) => x.k === "reserve"); return [...rest.slice(0, i), his, ...rest.slice(i)]; }
  /** What one step of an earlier version of this page did. Such a game goes on where it was. */
  const OLD = { strategic: ["planning", "lanes"], week: ["initiative", "orders", "stores"], organize: ["water", "regroup", "build", "train", "supply"], rail: ["track", "tow", "repair"] };
  function doneIn(game) { const m = mem(game); if (m.at !== E.stageKey(game)) return []; const out = new Set(m.did.flatMap((k) => OLD[k] || [k])); if (m.did.includes("organize") && m.did.includes("ports")) out.add("arrive"); if (out.has("move")) { out.add("reserve"); if (E.guideOf(game).first !== "us") out.add("his"); } else if (!E.guideOf(game).first) out.delete("first"); return [...out]; }
  const blank = () => ({ at: "", did: [], goal: "", route: {}, forts: {}, met: [], boxed: {}, shuttle: [], tunis: "", ships: {}, teach: {}, now: { at: "", hold: [], free: null } }), mem = (game) => ({ ...blank(), ...(game.pilot || {}) });
  /** The steps of this stage with what is done. */
  const steps = (game) => { const did = doneIn(game); return order(game).map((x) => ({ k: x.k, at: x.at || "", name: x.name, part: x.part, gate: !!x.gate, done: did.includes(x.k) })); };
  /** What the computer has to know again after a stop. It goes into the book at every stop, not only at the end of a step. */
  function memory(did) {
    const b = run.brain, m = mem(G()), sea = P.ref.sea || {}, g = G();
    return { at: E.stageKey(g), did, goal: b.goal || "", route: { ...(b.route || {}) }, forts: { ...b.forts }, met: [...b.met].filter(Boolean), boxed: { ...(sea.boxed || m.boxed) }, shuttle: [...(sea.shuttle || m.shuttle)], tunis: sea.tunis || "", ships: Object.fromEntries(Object.entries(sea.ships || {}).filter(([, v]) => v)), fled: P.ref.fled || m.fled || {}, again: (P.ref.again || {})[run.s] || null, teach: Object.fromEntries(Object.entries(P.ref.teach || {}).filter(([, id]) => typeof id === "string")), now: { at: E.stageKey(g), hold: [...(P.ref.hold || [])], free: run.free || null, said: { ...today(g).said } }, ...(m.fight ? { fight: m.fight } : {}) };
  }
  function remember(k) {
    const step = STEPS.find((x) => x.k === k), { fight: on, ...rest } = memory([...new Set([...doneIn(G()), k])]); P[run.s] = { ...G(), pilot: on && k !== "move" ? { ...rest, fight: on } : rest }; if (k === "move" && said("half")) { keepSaid("half", ""); keepSaid("fought", null); }
    if (step.ticks) for (const x of E.steps(G())) if (step.ticks.test(x.step) && !x.done && (!x.part || (x.part === run.s) === !step.theirs)) P[run.s] = E.tick(G(), x.id, true);
  }
  const today = (game) => { const x = mem(game).now || {}; return x.at === E.stageKey(game) ? x : { hold: [], free: null }; };
  function* play() {
    if (run.hit) { run.step = "The enemy attacks"; yield* PARTS.defend(run.brain); yield { kind: "save" }; }
    for (let n = 0, step; n < 99; n++) {
      step = order(G()).find((x) => !doneIn(G()).includes(x.k)); if (!step) return; if (step.gate && !run.go) { yield { kind: "gate" }; } run.go = false;
      run.step = step.name; yield; try { yield* step.go(run.brain); } catch (e) { P.note("throw", step.name, e.message, String(e.stack || "")); }
      for (const [key, x] of Object.entries(P.found)) if (x.kind === "throw" && !run.told.has(key)) { run.told.add(key); P.left(`Something went wrong in "${x.what}" (${x.text}). Check that part yourself.`); }
      remember(step.k); yield { kind: "save", end: step.theirs ? "" : step.name };
    }
  }
  /** Start, or go on with, the turn of the player who owns this game. o.go: the enemy's counters are right and it is our part. */
  function open(game, o = {}) {
    const s = game.side, m = mem(game), x = P.enemy.standIn(game, m.met); P.solo = s; P.fast = true; P.tell = false; P[s] = game; P[other(s)] = x.game; P.reseed(100 * game.gt + game.ops); Object.assign(P, { ref: {}, found: {}, stats: {}, diary: [] });
    P.scenario = P.ENDS[game.scenario] ? game.scenario : "campaign"; P.setPlayer(s, { name: "strong" }); const b = P.brains[s]; P.brains[other(s)] = null; Object.assign(b, { goal: m.goal, route: { ...m.route }, forts: { ...m.forts }, met: new Set(m.met), know: x.know, table: TABLE });
    P.ref.teach = { ...m.teach }; P.ref.fled = E.clone(m.fled || {}); P.ref.again = m.again ? { [s]: E.clone(m.again) } : {}; P.ref.hold = [...today(game).hold]; P.ref.sea = { ships: E.clone(m.ships), boxed: { ...m.boxed }, shuttle: [...m.shuttle], tunis: m.tunis, raids: 0 }; if (s === "cw") { STAFF.ref().recall = E.withdrawals(game, 9).flatMap((y) => y.ids); P.ref.recall = STAFF.ref().recall; }
    run = { s, free: today(game).free, base: game, brain: b, go: !!o.go, hit: !!o.hit, end: "", auto: o.auto || {}, pool: o.pool || [], gen: null, v: undefined, q: null, step: "", left: new Set(game.log.filter((e) => e.gt === game.gt && e.ops === game.ops && e.title.startsWith("Computer: ")).flatMap((e) => e.lines).filter((l) => l.startsWith("For you: ")).map((l) => l.slice(9))), told: new Set(), notes: [], tell: [], via: new Map(), state: "busy" }; run.gen = play(); return run;
  }
  P.heard = (side, r, plan) => { if (!run || side !== run.s || !P.solo) return; run.via.set(P[side].log.length - 1, `Move ${r.tops.map((id) => P[side].units[id].name).join(", ")}: ${r.start} to ${r.endHex}${plan.steps.length > 1 ? ` by ${plan.steps.slice(0, -1).map((x) => normHex(x.hex)).filter(Boolean).join(", ")}` : ""} (${fmt(r.total)} CP)`); };
  /** One log entry for all that was done since the last stop, so that Undo goes back from stop to stop. Returns the game to keep. */
  function book() {
    const s = run.s, was = run.base; if (G() === was && !run.notes.length) return was; P[s] = { ...G(), pilot: memory(doneIn(G())) }; const now = G();
    const lines = now.log.slice(was.log.length).map((e, i) => { const m = run.via.get(was.log.length + i), rest = e.lines.filter((l) => !m || /^Breakdown|broke|detached|lost|left behind/i.test(l)).join(". ").replace(/\.\./g, "."); return `${m || e.title}${rest ? `. ${rest}` : ""}`.slice(0, 700); }).concat(run.notes);
    const all = E.commit(was, `Computer: ${run.step}`, lines, (n) => { for (const k of Object.keys(n)) if (k !== "log") delete n[k]; Object.assign(n, E.clone({ ...now, log: [] })); });
    P[s] = run.base = all; run.notes = []; run.via = new Map(); return all;
  }
  /** Play on for about `ms` milliseconds. Returns "busy", "save" (keep book(); run.end names the step or segment that is over, if one is), "ask" (run.q waits for answer()), "gate" or "done". */
  function tick(ms = 40) {
    if (run.q) return "ask"; const until = performance.now() + ms;
    do {
      const v = run.v; run.v = undefined; const x = run.gen.next(v), y = x.value; if (x.done) return (run.state = "done"); if (!y) continue; if (y.kind === "save") { run.end = y.end || ""; return "save"; } if (y.kind === "gate") return (run.state = "gate");
      const q = y.kind === "breakdown" ? breakdown(y) : y;
      if (q.kind === "breakdown" && (run.auto.breakdown || run.pool.length >= q.fields[0].n)) { const raw = run.pool.length >= q.fields[0].n ? { rolls: run.pool.join(" ") } : roll(q, {}); run.v = q.take(check(q, raw).v); continue; }
      run.q = q; return (run.state = "ask");
    } while (performance.now() < until);
    return "busy";
  }
  /** Give the answer to the question. Returns what check() found; the play goes on only if it is ok. */
  function answer(raw) { const q = run.q, c = check(q, raw); if (!c.ok) return c; run.q = null; run.tell = []; run.state = "busy"; run.v = q.take ? q.take(c.v) : c.v; return c; }
  /** The player ticked something off: the same game but for its ticks. */
  function touch(game) { run.base = game; P[run.s] = { ...G(), guide: game.guide, rev: game.rev }; }
  /** Tick lines off while the computer may be in the middle of something. Returns the game to keep. */
  function tickOff(ids) { const on = (g) => ids.reduce((x, id) => E.tick(x, id, true), g), same = G() === run.base; run.base = on(run.base); P[run.s] = same ? run.base : on(G()); return run.base; }
  /** What pilot-air.js, pilot-sea.js and pilot-land.js build on. They fill PARTS, one generator for each step. */
  function refresh() { const b = run.brain, x = P.enemy.standIn(G(), [...b.met]); P[other(run.s)] = x.game; Object.assign(b.know, x.know); }
  const keepSaid = (key, v) => { P[run.s] = { ...G(), pilot: { ...mem(G()), now: { ...today(G()), at: E.stageKey(G()), said: { ...today(G()).said, [key]: v } } } }; }, said = (key) => (today(G()).said || {})[key];
  const kit = { d66, d6, num, pick, hexAt, YES, many, once, rolled, tell, place, okTry, okay, spent, G, refresh, said, keepSaid, frozen, isTop, run: () => run };
  P.pilot = { kit, parts: PARTS, open, touch, tickOff, tick, answer, book, steps, check, roll, shown, mem, run: () => run, close: () => { run = null; P.solo = ""; }, foeLoses, holder };
})(window.P);
