/* The strategic air war (41.6, 42.5, 44): finding Axis convoys, raids on Malta with planes that are otherwise not in the game, and the fields and guns of Malta.
 * game.air.seen   { gt, lanes: { laneId: "missed" | "none" | "Small" | "Medium" | "Large" } }: what Commonwealth planes found this Game-Turn.
 * game.air.malta  { scn, aa: { field: points }, sent, built: { gt, done }, used: { level: turns }, now }. `now` is the Axis raid of this Game-Turn.
 * Planes the availability table adds stand in squadrons marked `raid`. They are on no other list, and go when the raid is over. */
(function (root) {
  "use strict";
  const E = root.CNA, { REF, sum, fmt, stageKey } = E, A = REF.air, T = A.malta, K = E.airKit, M = E.MISSIONS;
  const LEVELS = ["I", "II", "III", "IV"], SEA = ["Sicily", "Italy"], FIELDS = Object.keys(A.off).filter((k) => A.off[k].kind === "malta"), AFAR = Object.keys(A.off).filter((k) => A.off[k].kind === "off" && A.off[k].max), SIZES = { Small: "up to 5,000 tons", Medium: "3,000 to 10,000 tons", Large: "7,000 tons or more" }, FLAK = { Small: "at most 5", Medium: "3 to 10", Large: "7 or more" }, MOST_AA = 48;
  const some = (n, one, more = `${one}s`) => `${fmt(n)} ${n === 1 ? one : more}`, whole = (x) => Math.max(0, Math.floor(Number(x) || 0)), isD6 = (d) => [1, 2, 3, 4, 5, 6].includes(d), typed = (x) => x !== "" && x != null;
  const book = (g) => ({ scn: "", aa: {}, used: {}, ...(E.air(g).malta || {}) }), open = (n) => (K.airRef(n).malta = E.clone(book(n))), scnOf = (g) => T.uses.find((x) => x.id === (book(g).scn || "64")) || T.uses[0];
  const lotsOf = (g) => E.squads(g).flatMap((s) => s.lots.map((l) => ({ s, l })));

  /* ---------- looking for convoys (42.5) ---------- */
  const seenNow = (g) => { const s = E.air(g).seen; return s && s.gt === g.gt ? s.lanes : {}; }, isFound = (g, to) => !!SIZES[seenNow(g)[String(to).replace("lane:", "")]];
  /** The highest roll of 11 to 66 with which so many planes make the enemy answer. */
  const findOn = (n) => (A.find.filter((x) => x[0] <= n).pop() || [0, 0])[1], findOdds = (n) => E.ROLLS.filter((r) => r <= findOn(n)).length / 36;
  const lookers = (g, lane) => E.air(g).out.filter((f) => f.what === "vRecon" && f.to === `lane:${lane}` && !f.hit);
  /** All planes over one lane make one search. o: lane, roll, there: none, Small, Medium, Large. */
  function findConvoy(game, o) {
    const [issues, add] = E.issueList(), l = E.laneOf(o.lane), fl = l ? lookers(game, l.id) : [], n = sum(fl, (f) => E.flightNow(game, f).n), roll = Number(o.roll), top = findOn(n), ok = E.ROLLS.includes(roll) ? roll <= top : null;
    if (!l) add("stop", "Choose the lane."); else if (seenNow(game)[l.id] && !fl.length) add("stop", "This lane has been searched."); else if (!n) add("stop", "No reconnaissance planes are over this lane.", "42.52"); else if (ok == null) add("stop", "Roll two dice, 11 to 66.", "42.53"); else if (ok && o.there !== "none" && !SIZES[o.there]) add("stop", "The enemy must answer. Enter what they say.", "42.53");
    if (l && seenNow(game)[l.id] && fl.length) add("note", "This lane has been searched once already this Game-Turn.", "42.53");
    return E.action(game, `Search for a convoy${l ? `, ${l.from} to ${l.to}` : ""}`, issues, (m, lines) => {
      const a = K.airRef(m), was = seenNow(m), res = ok ? o.there : "missed"; for (const f of a.out) if (fl.some((x) => x.id === f.id)) f.hit = true; a.seen = { gt: m.gt, ...((a.seen || {}).gt === m.gt && a.seen.bombed ? { bombed: a.seen.bombed } : {}), lanes: { ...was, [l.id]: ok || !was[l.id] ? res : was[l.id] } };
      lines.push(`${some(n, "plane")}, ${fmt(top)} or less needed, rolled ${roll}: ${!ok ? "nothing learned" : res === "none" ? "no convoy in this lane" : `a ${res.toLowerCase()} convoy, ${SIZES[res]}`}`); if (!ok && !SIZES[was[l.id]]) lines.push("It may not be attacked (41.64)");
    }, { n, top, ok, odds: findOdds(n) });
  }

  /* ---------- the fields and guns of Malta (44.1, 36.5) ---------- */
  const aaAt = (g, k) => (FIELDS.includes(k) ? book(g).aa[k] || 0 : 0), aaAll = (g) => sum(FIELDS, (k) => aaAt(g, k)), levelAt = (g, k) => (E.airField({ ...g, side: "cw" }, k, A.off[k].type !== "airfield") || { level: 0 }).level;
  /** What the scenario that starts nearest before now gives Malta. */
  const maltaStart = (g) => T.start.filter((x) => (REF.sea.setups.find((y) => y.id === x.group) || { gt: 999 }).gt <= g.gt).pop() || T.start[0], isFresh = (g) => !FIELDS.some((k) => E.air(g).off[k] != null) && !aaAll(g) && !book(g).built;
  /** Write down levels and guns: at the start, when guns move between fields, or to correct them. o: lv {field: n}, aa {field: n}. */
  function setMalta(game, o) {
    const [issues, add] = E.issueList(), lv = {}, aa = {}; if (game.side !== "cw") add("stop", "Only the Commonwealth keeps these.");
    for (const k of FIELDS) { const now = levelAt(game, k), x = typed((o.lv || {})[k]) ? Number(o.lv[k]) : now, y = typed((o.aa || {})[k]) ? Number(o.aa[k]) : aaAt(game, k); if (!(Number.isInteger(x) && x >= 0 && x <= A.off[k].max)) add("stop", `${k}: enter 0 to ${A.off[k].max} levels.`, "44.12"); if (!(Number.isInteger(y) && y >= 0)) add("stop", `${k}: enter its AA Points.`, "44.18"); if (x !== now) lv[k] = x; if (y !== aaAt(game, k)) aa[k] = y; }
    const all = sum(FIELDS, (k) => (k in aa ? aa[k] : aaAt(game, k))), was = aaAll(game); if (!Object.keys(lv).length && !Object.keys(aa).length) add("stop", "Nothing has changed."); if (all > MOST_AA) add("illegal", `Malta holds at most ${MOST_AA} AA Points. This makes ${fmt(all)}.`, "44.18");
    return E.action(game, "Malta: fields and guns", issues, (n, lines) => { const m = open(n), a = n.air; for (const [k, x] of Object.entries(lv)) { lines.push(`${k}: capacity ${fmt(levelAt(game, k))} to ${fmt(x)}`); a.off = { ...a.off }; if (x === A.off[k].max) delete a.off[k]; else a.off[k] = x; } for (const [k, x] of Object.entries(aa)) { lines.push(`${k}: ${fmt(aaAt(game, k))} to ${fmt(x)} AA Points`); m.aa[k] = x; } if (all !== was) lines.push(`Malta now has ${some(all, "AA Point")}, ${fmt(was)} before`); }, { all, was, levels: sum(FIELDS, (k) => (k in lv ? lv[k] : levelAt(game, k))) });
  }
  /** Fields still to be rolled for this Game-Turn, and the ones off map E, which share one roll. */
  function toBuild(g) { const b = book(g).built, done = b && b.gt === g.gt ? b.done : [], need = (k) => (E.airField(g, k, A.off[k].type !== "airfield") || { level: 99 }).level < A.off[k].max; return g.side !== "cw" ? { fields: [], afar: [], done } : { fields: FIELDS.filter((k) => need(k) && !done.includes(k)), afar: done.includes("off") ? [] : AFAR.filter(need), done }; }
  /** o: dice {field: die}, die (all fields off map E together), give {field: levels}. */
  function buildMalta(game, o) {
    const [issues, add] = E.issueList(), t = toBuild(game), up = []; for (const k of t.fields) { const d = Number((o.dice || {})[k]); if (isD6(d)) up.push({ k, d, n: Math.min(T.build[d], A.off[k].max - levelAt(game, k)) }); }
    const die = Number(o.die), far = t.afar.length && isD6(die) ? T.build[die] : 0, give = t.afar.map((k) => ({ k, n: whole((o.give || {})[k]) })).filter((x) => x.n), got = sum(give, (x) => x.n), room = sum(t.afar, (k) => A.off[k].max - levelAt(game, k)), most = Math.min(far, room);
    if (game.side !== "cw") add("stop", "Only the Commonwealth builds these."); else if (!t.fields.length && !t.afar.length) add("stop", "No field needs work, or all have been rolled for this Game-Turn.", "44.13"); else if (!up.length && !(t.afar.length && isD6(die))) add("stop", "Roll one die for each field.", "44.5");
    if (up.length && game.gt < 3) add("illegal", "Work on Malta may not begin before Game-Turn 3.", "60.46"); if (up.length && game.gt === 26) add("cost", "In the Race for Tobruk no work is done on Malta before Game-Turn 27.", "61.34");
    for (const x of give) if (x.n > A.off[x.k].max - levelAt(game, x.k)) add("illegal", `${x.k} takes ${some(A.off[x.k].max - levelAt(game, x.k), "more level")}.`, "36.5"); if (got > far) add("illegal", `The roll gives ${some(far, "level")} for all these fields together. ${fmt(got)} are shared out.`, "36.5"); else if (got < most) add("stop", `Choose which fields off map E get ${some(most, "level")}.`, "36.5");
    return E.action(game, "Malta Air Facility Construction", issues, (n, lines) => { const m = open(n), a = n.air; a.off = { ...a.off }; const raise = (k, x) => { const v = levelAt(n, k) + x; if (v >= A.off[k].max) delete a.off[k]; else a.off[k] = v; return v; }; for (const x of up) { const was = levelAt(n, x.k); lines.push(`${x.k}: rolled ${x.d}, ${x.n ? `capacity ${fmt(was)} to ${fmt(raise(x.k, x.n))}` : "no work done"}`); } if (t.afar.length && isD6(die)) { lines.push(`Fields off map E: rolled ${die}, ${some(far, "level")}`); for (const x of give) lines.push(`${x.k}: capacity ${fmt(levelAt(n, x.k))} to ${fmt(raise(x.k, x.n))}`); } m.built = { gt: n.gt, done: [...t.done, ...up.map((x) => x.k), ...(t.afar.length && isD6(die) ? ["off"] : [])] }; }, { up, far, got, most });
  }
  const monthOf = (g) => Math.floor((g.gt + 1) / 4);
  /** Anti-air Replacement Points on our books. */
  const aaPool = (g) => Object.values(g.units).filter((u) => u.rp && u.cls === "anti_air" && u.side === "cw").flatMap((u) => u.groups.map((x, i) => ({ id: `${u.id}.${i}`, u, i, toe: x.toe, heavy: /heavy/i.test(x.w || ""), name: `${u.name}, ${x.w ? REF.weapons[x.w].name : "anti-air"}` })).filter((x) => x.toe >= 1));
  /** One Replacement Point a month goes to Malta (44.18). o: from ("unit.group", or "light" / "heavy" when not on our books), to. */
  function sendAa(game, o) {
    const [issues, add] = E.issueList(), x = aaPool(game).find((y) => y.id === o.from), loose = ["light", "heavy"].includes(o.from), pts = (x ? x.heavy : o.from === "heavy") ? 4 : 1, all = aaAll(game); if (game.side !== "cw") add("stop", "Only the Commonwealth sends guns to Malta."); if (!x && !loose) add("stop", "Choose the Replacement Point.", "44.18"); if (!FIELDS.includes(o.to)) add("stop", "Choose the field that gets it.", "44.18");
    if (book(game).sent === monthOf(game)) add("illegal", "One AA Replacement Point has already gone to Malta this month.", "44.18"); if (all + pts > MOST_AA) add("illegal", `Malta holds at most ${MOST_AA} AA Points. It has ${fmt(all)}.`, "44.18"); if (loose) add("note", "Not taken off our Replacement Points.", null);
    return E.action(game, `${pts === 4 ? "Heavy" : "Light"} AA Replacement Point to Malta`, issues, (n, lines) => { const m = open(n); if (x) { E.dropToe(n, x.u.id, x.i, 1, lines, "sent to Malta"); if (!E.toeOf(n.units[x.u.id])) delete n.units[x.u.id]; } m.aa[o.to] = (m.aa[o.to] || 0) + pts; m.sent = monthOf(n); lines.push(`${o.to}: ${fmt(m.aa[o.to])} AA Points`); }, { pts });
  }

  /* ---------- the Axis raid on Malta (44.2) ---------- */
  const raidNow = (g) => { const x = book(g).now; return x && x.gt === g.gt ? x : null; }, isMaltaRaid = (g, f) => g.side === "ax" && !!f && f.kind === "s" && (M[f.what] || {}).to === "malta" && !!book(g).now && !book(g).now.done;
  const usesLeft = (g, lv) => { const n = scnOf(g)[lv]; return n === "any" ? Infinity : Math.max(0, n - (book(g).used[lv] || 0)); };
  /** Planes of each type in Italy and Sicily, in the game. */
  function northern(g) { const m = new Map(); for (const { l } of lotsOf(g)) if (SEA.includes(l.at)) { const x = m.get(l.t) || { t: l.t, n: 0, Sicily: 0, Italy: 0 }; x.n += l.n; x[l.at] += l.n; m.set(l.t, x); } return [...m.values()]; }
  const allow = (n, pair) => ({ inp: Math.floor(n * pair[0] / 100 + 1e-9), extra: Math.floor(n * pair[1] / 100 + 1e-9) });
  /** The chance of each outcome of a level, for planes of one type. */
  function raidOdds(g, lv) { const out = [], W = (d) => 6 - Math.abs(7 - d); let none = 0, i = 0, x = 0; for (let d = 2; d <= 12; d++) { const p = T.raid[d][lv]; if (!p) none += W(d); else { i += W(d) * p[0]; x += W(d) * p[1]; } out.push({ dice: d, p: W(d) / 36, got: p }); } return { list: out, none: none / 36, inp: i / 36, extra: x / 36 }; }
  const rowFor = (t) => { const rows = E.planeOf(t).rows, i = E.planeOf(t).pilot ? rows.findIndex((r) => r.init && !r.only && !r.bomb && !r.tanks) : rows.findIndex((r) => r.bomb && !r.only); return i < 0 ? Math.max(0, rows.findIndex((r) => !r.only)) : i; }, loadOf = (t, row) => ((E.planeOf(t).rows[row] || {}).bomb ? "bomb" : "");
  /** o: level, dice (2 to 12). */
  function raidRoll(game, o) {
    const [issues, add] = E.issueList(), lv = o.level, d = Number(o.dice), good = Number.isInteger(d) && d >= 2 && d <= 12, s = scnOf(game), left = LEVELS.includes(lv) ? usesLeft(game, lv) : 0, was = raidNow(game), list = northern(game); if (game.side !== "ax") add("stop", "Only the Axis raids Malta."); if (!LEVELS.includes(lv)) add("stop", "Choose the level."); else if (!left) add("illegal", s[lv] ? `Level ${lv} has been used in all its ${some(s[lv], "Game-Turn")}.` : `${s.name}: Level ${lv} is not available.`, "44.41"); if (!good) add("stop", "Roll two dice and add them.", "44.42");
    if (was) add("stop", "Malta has been rolled for this Game-Turn.", "44.24"); if (game.ops > 1) add("illegal", "Malta is raided before the first stage of the Game-Turn.", "44.24"); if (!list.length) add("note", "No planes of ours are in Italy or Sicily, so the table gives nothing.", "44.25");
    return E.action(game, `Malta: Availability Level ${LEVELS.includes(lv) ? lv : "?"}`, issues, (n, lines) => {
      const m = open(n), a = n.air, p = T.raid[d][lv], now = { gt: n.gt, level: lv, dice: d, got: p, types: {}, gone: [], lost: {} }; m.used[lv] = (m.used[lv] || 0) + 1; m.now = now; lines.push(`Rolled ${d}: ${p ? `${p[0]}% of our planes in Italy and Sicily, and planes from outside the game worth ${p[1]}% of them` : "no forces this Game-Turn"}`); if (!p) { now.done = true; return; }
      for (const x of list) {
        const { inp, extra } = allow(x.n, p), row = rowFor(x.t); now.types[x.t] = { n: x.n, inp, extra, S: 0, A: 0, G: 0 }; lines.push(`${E.planeOf(x.t).name}: ${fmt(inp)} of ${fmt(x.n)}, and ${fmt(extra)} more`); if (!extra) continue; const south = Math.min(extra, extra - Math.floor(extra * x.Italy / x.n)), id = `s${++n.seq}`;
        a.sq[id] = { id, name: `${E.planeOf(x.t).name}, for Malta only`, nat: E.planeOf(x.t).nat, role: E.planeOf(x.t).pilot ? "fighter" : "bomber", base: south ? "Sicily" : "Italy", cpa: 0, sgsu: false, raid: true, flags: {}, lots: [["Sicily", south], ["Italy", extra - south]].filter((y) => y[1]).map(([at, k]) => ({ t: x.t, n: k, at, row, fuel: true, fit: true, gun: true, load: loadOf(x.t, row) })) };
      }
      if (!list.length) now.done = true; else for (const f of a.out) if (isMaltaRaid(n, f)) raidSent(n, E.crewsOf(n, f.id).map((x) => ({ s: x.s, l: x.l, n: x.l.n })));             // sent before the roll
    }, { left });
  }
  /** Squadrons of planes that are only in the game for this raid. */
  const raiders = (g) => Object.values(E.air(g).sq).filter((s) => s.raid);
  /** Another load for planes from outside the game. key: "squadron.lot". */
  function raidLoad(game, key, row) {
    const [issues, add] = E.issueList(), [id, i] = String(key).split("."), s = E.air(game).sq[id], l = s && s.raid && s.lots[+i], r = l && E.planeOf(l.t).rows[row]; if (!l || l.out) add("stop", "Those planes cannot change their load now."); else if (!r || r.only) add("stop", "Choose the load.");
    return E.action(game, `${l ? E.planeOf(l.t).name : "Planes"} for Malta: another load`, issues, (n) => { const x = K.airRef(n).sq[id], y = x.lots[+i]; y.row = row; y.load = loadOf(y.t, row); K.tidy(x); });
  }
  /** What may still go, for each type. */
  function raidRoom(g) { const now = raidNow(g); return now ? Object.entries(now.types).map(([t, x]) => ({ t, name: E.planeOf(t).name, ...x, total: x.inp + x.extra, north: Math.max(0, x.inp - x.S), south: Math.max(0, x.inp + x.extra - x.A), left: Math.max(0, x.extra - x.G) })) : []; }
  /** Called while a mission to Malta is planned. take: [{s, l, n}]. */
  function raidCheck(game, take, add) {
    if (game.side !== "ax" || !take.length) return; const now = raidNow(game); if (!now) return add("illegal", "Roll for the planes that may raid Malta first, on the Malta page.", "44.24"); if (now.off) return add("illegal", "The raid was called off, so no planes may go.", "44.29"); if (!now.got) return add("illegal", "The table gave no forces this Game-Turn.", "44.42"); if (now.done) return add("illegal", "The raid of this Game-Turn is over.", "44.24");
    const sent = new Map(); for (const x of take) { if (x.s.raid) continue; if (x.l.at === "Crete") { add("illegal", "Planes on Crete take no part. Only those in Italy, Sicily and Africa do.", "44.21"); continue; } const y = sent.get(x.l.t) || { S: 0, A: 0 }; y[SEA.includes(x.l.at) ? "S" : "A"] += x.n; sent.set(x.l.t, y); }
    for (const [t, y] of sent) { const r = now.types[t], name = E.planeOf(t).name; if (!r || !(r.inp + r.extra)) { add("illegal", `${name}: the table gives none, so none may go.`, "44.27"); continue; } if (y.S && y.S + r.S > r.inp) add("illegal", `${name}: ${fmt(r.inp)} from Italy and Sicily may go. This makes ${fmt(y.S + r.S)}.`, "44.25"); if (y.A && y.A + r.A > r.inp + r.extra) add("illegal", `${name}: ${fmt(r.inp + r.extra)} from Africa may go, as many as the table gives. This makes ${fmt(y.A + r.A)}.`, "44.27"); }
  }
  /** The planes have left: count them by where they came from. */
  function raidSent(n, take) { const now = n.side === "ax" && raidNow(n); if (!now || now.done) return; const m = open(n); for (const x of take) { const r = (m.now.types[x.l.t] = m.now.types[x.l.t] || { n: 0, inp: 0, extra: 0, S: 0, A: 0, G: 0 }); r[x.s.raid ? "G" : SEA.includes(x.l.home || x.l.at) ? "S" : "A"] += x.n; } }
  /** Planes shot down over Malta wait here until the whole raid is counted. men: rated pilots aboard, one entry each or null. */
  function raidLoss(n, q, l, k, men = []) {
    const m = (n.air.malta = n.air.malta || open(n)), now = m.now; if (q.raid) now.lost[l.t] = (now.lost[l.t] || 0) + k; else { const lot = { ...E.clone(l), n: 1 }; for (const x of ["out", "with", "armed", "met", "back", "jet", "short"]) delete lot[x]; for (let i = 0; i < k; i++) { const man = men[i]; now.gone.push({ sq: q.id, l: { ...lot }, o: E.ordOf(n), ...(man ? { man: E.clone(man) } : {}) }); if (man) n.air.pilots = n.air.pilots.filter((x) => x.id !== man.id); } } l.n -= k;
  }
  /** What the losses so far come to for our own planes (44.28): their share of the type, rounded up. */
  function raidShare(g, more = {}) { const now = book(g).now; if (!now) return []; return Object.entries(now.types).map(([t, x]) => { const own = now.gone.filter((y) => y.l.t === t).length + ((more[t] || {}).own || 0), all = own + (now.lost[t] || 0) + ((more[t] || {}).out || 0), R = x.S + x.A, want = R ? Math.min(R, Math.ceil(all * R / (R + x.G) - 1e-9)) : 0; return { t, name: E.planeOf(t).name, all, own, real: R, sent: R + x.G, want }; }).filter((x) => x.sent); }
  /** Everyone lands and the losses are shared. Also at the end of the Game-Turn, when the player has not done it. */
  function settleRaid(n, o, lines) {
    const m = open(n), now = m.now, a = n.air; if (!now || now.done) return; const ids = a.out.filter((f) => isMaltaRaid(n, f)).map((f) => f.id), crews = ids.flatMap((id) => E.crewsOf(n, id).map((x) => ({ ...x, f: id }))), aloft = (x) => a.pilots.filter((p) => p.out === x.f && p.sq === (x.l.by || x.s.id) && (!p.t || p.t === x.l.t) && !!p.back === !!x.l.back).sort((p, q) => p.r - q.r), live = (x) => sum(crews.filter((y) => y.f === x.f && (y.l.by || y.s.id) === (x.l.by || x.s.id) && y.l.t === x.l.t && !!y.l.back === !!x.l.back), (y) => y.l.n);
    let saved = 0; const lose = (x, k) => { const men = E.planeOf(x.l.t).pilot ? aloft(x) : []; if (!x.s.raid && k && x.l.used === stageKey(n)) { const by = a.sq[x.l.by] || x.s, t = by.gone; by.gone = { at: x.l.used, n: (t && t.at === x.l.used ? t.n : 0) + k, from: x.l.home || x.l.at }; } raidLoss(n, x.s, x.l, k, men.slice(0, Math.max(0, men.length - (live(x) - k)))); }; for (const x of crews) { const k = Math.min(x.l.n, whole(((o || {}).lost || {})[x.key])); if (k) lose(x, k); }
    for (const x of raidShare(n)) {
      let short = x.want - x.own; while (short > 0) { const y = crews.filter((c) => c.l.t === x.t && !c.s.raid && c.l.n > 0).sort((p, q) => q.l.n - p.l.n)[0]; if (!y) break; lose(y, 1); short--; }
      if (short < 0) { const list = now.gone.filter((y) => y.l.t === x.t && a.sq[y.sq]).sort((p, q) => ((q.man || { r: -1 }).r) - ((p.man || { r: -1 }).r)).slice(0, -short); for (const y of list) { a.sq[y.sq].lots.push({ ...y.l, n: 1 }); const by = a.sq[y.l.by] || a.sq[y.sq]; if (by.gone && by.gone.at === y.l.used) by.gone = { ...by.gone, n: Math.max(0, by.gone.n - 1) }; if (y.man) { const p = { ...y.man }; delete p.out; delete p.back; a.pilots.push(p); } } now.gone = now.gone.filter((y) => !list.includes(y)); saved += list.length; }
      if (x.all) lines.push(`${x.name}: ${fmt(x.all)} of ${fmt(x.sent)} lost. ${fmt(x.real)} were in the game, so they lose ${fmt(now.gone.filter((y) => y.l.t === x.t).length)} (44.28)`);
    }
    a.shot = [...(a.shot || [])]; for (const y of now.gone) { if (!E.planeOf(y.l.t).pilot) continue; const { l, man } = y; a.shot.push({ id: ++n.seq, t: l.t, row: l.row || 0, ...(l.as ? { as: l.as } : {}), sq: y.sq, at: l.at, kind: "s", o: y.o, ...(man ? { man: { ...man, out: null, back: undefined } } : {}) }); }
    const names = new Map(); for (const y of now.gone) { const k = `${(a.sq[y.sq] || { name: "A squadron" }).name}: ${E.planeOf(y.l.t).name}`; names.set(k, (names.get(k) || 0) + 1); } for (const [k, c] of names) lines.push(`${k}, ${fmt(c)} lost`);
    for (const x of crews) for (const k of ["out", "with", "armed", "met", "back", "jet", "short"]) delete x.l[k]; for (const p of a.pilots) if (ids.includes(p.out)) { delete p.out; delete p.back; } a.out = a.out.filter((f) => !ids.includes(f.id));
    now.gone = []; now.lost = {}; now.done = true; for (const s of Object.values(a.sq)) if (s.raid) delete a.sq[s.id]; else { K.tidy(s); K.drop(a, s); } const back = saved + sum(crews.filter((x) => !x.s.raid), (x) => x.l.n); if (ids.length) lines.push(`${some(back, "plane")} of ours back from Malta`); else lines.push("No planes went");
  }
  /** The raid is over. o.lost: losses not recorded yet, {"squadron.lot": n}. */
  function raidHome(game, o) {
    const [issues, add] = E.issueList(), now = raidNow(game), fl = E.air(game).out.filter((f) => isMaltaRaid(game, f)), list = fl.flatMap((f) => E.crewsOf(game, f.id).map((x) => ({ ...x, f }))); if (!now || now.done) add("stop", "No raid on Malta is under way."); else if (!fl.length) add("stop", "No planes have gone. Send them, or call the raid off."); const more = {};
    for (const x of list) { const k = Number((o.lost || {})[x.key] || 0); if (!(Number.isInteger(k) && k >= 0 && k <= x.l.n)) { add("stop", `${x.s.name} has ${some(x.l.n, "plane")} there.`); continue; } const y = (more[x.l.t] = more[x.l.t] || { own: 0, out: 0 }); y[x.s.raid ? "out" : "own"] += k; } const open1 = fl.filter((f) => E.isRaid(f) && !f.hit && E.flightNow(game, f).n); if (open1.length) add("note", `${some(open1.length, "attack")} not worked out yet. Once they are home it no longer can be.`, "44.24");
    for (const x of list) if (!x.s.raid) { const f = E.airField(game, x.l.at, !!E.planeOf(x.l.t).boat); if (!f || !f.level) add("illegal", `${E.airPlace(x.l.at)} can no longer take planes. Move them once they are down.`, "37.23"); }
    return E.action(game, "Home from the raid on Malta", issues, (n, lines) => settleRaid(n, o, lines), { list, share: raidShare(game, more) });
  }
  function raidOff(game) {
    const [issues, add] = E.issueList(), now = raidNow(game); if (!now || now.done) add("stop", "No raid on Malta is under way."); else if (E.air(game).out.some((f) => isMaltaRaid(game, f))) add("stop", "Planes are already on their way."); return E.action(game, "The raid on Malta is called off", issues, (n, lines) => { const m = open(n); for (const s of raiders(n)) delete n.air.sq[s.id]; m.now.done = m.now.off = true; lines.push(`Level ${m.now.level} still counts as used (44.29)`); });
  }
  /** Which scenario's limits hold, and the turns already used. o: scn, used {level: n}. */
  function setRaids(game, o) {
    const [issues, add] = E.issueList(), s = T.uses.find((x) => x.id === (o.scn || scnOf(game).id)), used = {}; for (const k of LEVELS) { const n = typed((o.used || {})[k]) ? Number(o.used[k]) : book(game).used[k] || 0; if (!(Number.isInteger(n) && n >= 0)) add("stop", `Level ${k}: enter the Game-Turns used.`); used[k] = n; } if (!s) add("stop", "Choose the scenario.");
    return E.action(game, "Malta: limits on raids", issues, (n, lines) => { const m = open(n); m.scn = s.id; m.used = used; lines.push(`${s.name}. Used: ${LEVELS.map((k) => `${k} ${fmt(used[k])}`).join(", ")}`); });
  }

  /* ---------- flak over convoys and Malta, and what is due ---------- */
  /** Flak Points at a place that no unit provides: a convoy's own (56.16), or the guns of Malta (44.18). */
  const flakThere = (g, at) => (/^lane:/.test(at) && g.side === "ax" ? E.convoyInfo(g, g.gt, +at.slice(5)).flak : g.side === "cw" && FIELDS.includes(at) ? aaAt(g, at) : 0);
  function strategicDue(g) {
    const out = [], a = E.air(g), b = book(g); if (!g.air) return out; const looks = new Set(a.out.filter((f) => f.what === "vRecon" && !f.hit).map((f) => f.to)); if (looks.size) out.push(["note", `Roll for the planes looking for convoys in ${some(looks.size, "lane")}.`, "42.53", "air-sea"]);
    const todo = a.out.filter((f) => f.kind === "s" && E.isRaid(f) && !f.hit && E.flightNow(g, f).n); if (todo.length) out.push(["note", `${some(todo.length, "strategic attack")} without a result yet.`, "41.65, 44.24", "air-hit"]);
    if (g.side === "cw") { const t = toBuild(g), from = 3, on = E.squads(g).length || a.malta; if (on && ((t.fields.length && g.gt >= from) || t.afar.length)) out.push(["note", `Roll for work on ${[t.fields.length && g.gt >= from ? "the fields of Malta" : "", t.afar.length ? "the fields off map E" : ""].filter(Boolean).join(" and ")}.`, "44.13, 36.5", "air-sea"]); }
    else if (b.now && !b.now.done) out.push(["cost", a.out.some((f) => isMaltaRaid(g, f)) ? "The raid on Malta is under way. Bring the planes home and share the losses." : "The raid on Malta has been rolled for. Send the planes, or call it off.", "44.28", "air-sea"]); return out;
  }

  Object.assign(E, { MALTA: FIELDS, CONVOY_SIZES: SIZES, CONVOY_FLAK: FLAK, RAID_LEVELS: LEVELS, maltaBook: book, raidScenario: scnOf, seenLanes: seenNow, isFound, lookers, findOn, findOdds, findConvoy, maltaAa: aaAt, maltaLevel: levelAt, maltaStart, maltaFresh: isFresh, setMalta, toBuild, buildMalta, aaPool, sendAa, raidNow, isMaltaRaid, usesLeft, raidOdds, raidRoll, raiders, raidLoad, raidRoom, raidCheck, raidSent, raidLoss, raidShare, settleRaid, raidHome, raidOff, setRaids, flakThere, strategicDue });
})(typeof window !== "undefined" ? window : globalThis);
