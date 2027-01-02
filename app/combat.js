/* Combat: barrage, anti-armor fire and Close Assault for one Combat Segment (Cases 11 to 15).
 * `f` is what the player typed on the Fight page; see newFight. The calculations change nothing.
 * recordFight returns an action like those in supply.js. */
(function (root) {
  "use strict";
  const E = root.CNA, { REF, sum, fmt, have, normHex, topOf, membersOf } = E, C = REF.combat, R36 = E.ROLLS;
  const KEY = { barrage: "bar", armor: "at" };
  const spent = (u) => u.stage.own + u.stage.enemy;
  const up = (n) => Math.ceil(n - 1e-9), down = (n) => Math.floor(n + 1e-9);
  /** Raw points divided by 10, .5 up (11.32). Below 5 gives 0. */
  const actual = (raw) => Math.floor(raw / 10 + 0.5 + 1e-9);
  const hit = (rows, roll) => rows.find((r) => roll >= r[0] && roll <= r[1]);
  const dieSum = (roll) => Math.floor(roll / 10) + (roll % 10);
  const isD66 = (r) => R36.includes(r);

  const newFight = () => ({ kind: "assault", role: "att", dir: "out", hexes: {}, use: {}, lose: {}, foe: [], extra: "", terrain: "clear", fort: 0, sides: [], road: false, mines: false, eng: false,
    probe: false, target: "infantry", unit: "", roll: "", truckRoll: "", foeSize: 1, foeMorale: 0, foeCoh: 0, foeMoraleRoll: "", foeRommel: false, mySize: "", myMorale: "", myCoh: "", myMoraleRoll: "", rommel: null, gotMen: "", gotHex: "", tookTanks: "",
    noFuel: false, dry: false, noDef: false, pinnedAll: false, foePinned: "", foeRest: "", at: "", ships: {}, hitOn: "", boat: false, guns: "", full: "", elsewhere: "", rollA: "", rollD: "", capDie: "", stay: 0, won: false, after: "" });

  /* ---------- ratings ---------- */
  /** Ratings per TOE point of a weapon ("cw|Matilda Mk.II") or of a unit code's own men or cars ("de:h"). */
  function ratingsOf(key, gt, rulings, motorized) {
    const x = key.includes("|") ? REF.weapons[key] : REF.codes[key]; if (!x || !x.r) return null;
    const r = { paren: [], ...x.r };
    if (r.atFrom && gt < r.atFrom) r.at = 0;                              // the chart gives these guns no Anti-Armor before 1942
    if (r.half && !motorized) delete r.prot;
    if (key === "de|5cm Pak 38" && rulings.pak38 === "one") r.off = r.def = 1;
    return r;
  }
  const catOf = (key) => (key.includes("|") ? REF.weapons[key].cat : REF.codes[key].cls);
  const HEAVY = /machine|\bMG\b|mitrg|heavy w|hvy|schw/i;
  /** Ammunition per TOE point used (50.2). */
  function ammoRate(kind, key, name) { return kind === "barrage" ? 4 : kind === "armor" ? 3 : catOf(key) !== "infantry" && catOf(key) !== "engineer" && catOf(key) !== "hq" ? 2 : HEAVY.test(name) ? 2 : 1; }

  /** Ammunition a combat unit needs to fire once with everything, at the dearest use it has (50.17, 50.2). */
  function oneFire(u) {
    if (!E.isCombat(u)) return 0;
    return sum(u.groups, (g) => { const key = g.w || u.code; if (!(g.toe > 0) || !key) return 0; const r = (key.includes("|") ? REF.weapons[key] : REF.codes[key] || {}).r || {}; return g.toe * (r.bar ? 4 : r.at ? 3 : ammoRate("assault", key, `${u.name} ${g.w ? REF.weapons[g.w].name : ""}`)); });
  }

  /* ---------- our side ---------- */
  /** CP and pins count only in the Combat Segment they came from; the other player's half is another segment (11.2). */
  const stale = (u, f) => !!u.stage.segBy && u.stage.segBy !== f.role;
  const segOf = (u, f) => (stale(u, f) ? 0 : u.stage.seg || 0), pinnedNow = (u, f) => !!u.stage.pin && !stale(u, f);
  const unitsIn = (game, hex) => Object.values(game.units).filter((u) => u.cls !== "convoy" && normHex(topOf(game, u).hex) === hex);
  const keyFor = (f, mine) => KEY[f.kind] || ((f.role === "att") === mine ? "off" : "def");
  const fires = (f) => f.kind === "assault" || f.dir === "out";
  /** Every TOE group in the chosen hexes, with its rating for this fight and how many points are used. */
  function ours(game, f) {
    const rulings = { ...E.defaultRulings(), ...game.rulings }, key = keyFor(f, true), out = [];
    for (const hex of Object.keys(f.hexes).filter((h) => f.hexes[h])) {
      const here = [], units = unitsIn(game, hex), riding = new Map();
      for (const t of units.filter((u) => !u.parent)) for (const m of E.inPlace(game, t.id)) riding.set(m.u.id, m.p.motorized);
      for (const u of units) u.groups.forEach((g, i) => {
        const k = g.w || u.code; if (!g.toe) return;
        const r = k ? E.upgraded(u, g, ratingsOf(k, game.gt, rulings, riding.get(u.id))) : null, id = `${u.id}.${i}`, code = E.codeOf(u);
        const x = { id, u, g, i, hex, key: k, r, pin: pinnedNow(u, f), rides: riding.get(u.id) && u.mob === "foot", name: g.w ? REF.weapons[g.w].name : code ? code.type : "Own points", rate: r ? (r[key] == null ? null : r[key]) : undefined, cat: k ? catOf(k) : u.cls };
        x.paren = !!r && (E.inParen(u, g) || r.paren.includes(key));
        x.used = fires(f) ? Math.min(g.toe, Math.max(0, Number(f.use[id]) || 0)) : 0; x.lost = Math.min(g.toe, Math.max(0, Number(f.lose[id]) || 0));
        here.push(x);
      });
      const plain = here.some((x) => x.rate > 0 && !x.paren && !x.u.rp);
      for (const x of here) { x.idle = x.paren && plain; out.push(x); }              // 3.4, 14.15, 15.17
    }
    return out;
  }
  const counts = (x) => x.used > 0 && x.rate != null && !x.idle && !x.pin;

  /* ---------- the enemy, as far as the player knows ---------- */
  function theirs(game, f) {
    const rulings = { ...E.defaultRulings(), ...game.rulings }, key = keyFor(f, false);
    const rows = f.foe.filter((x) => x.k && x.toe > 0).map((x) => { const r = ratingsOf(x.k, game.gt, rulings, true) || { paren: [] }; return { ...x, r, rate: r[key] == null ? 0 : r[key], paren: r.paren.includes(key), cat: catOf(x.k) }; });
    const plain = rows.some((x) => x.rate > 0 && !x.paren);
    return { rows, raw: sum(rows, (x) => (x.paren && plain ? 0 : x.toe * x.rate)) + (Number(f.extra) || 0), paren: rows.length > 0 && !plain && rows.some((x) => x.rate > 0) && !(Number(f.extra) > 0) };
  }
  /** Raw points that the enemy's list of printed ratings misses, such as those of upgraded units. He enters them under Other Raw points. */
  function beyond(game, f) {
    const foe = ours(game, f).filter((x) => x.used > 0 && !x.pin && x.key).map((x) => ({ k: x.key, toe: x.used })); if (!foe.length) return 0;
    const seen = theirs(game, { ...f, role: f.role === "att" ? "def" : "att", foe, extra: 0 }); return Math.round(100 * (strength(ours(game, f)) - seen.raw)) / 100;
  }
  /** What a side may choose from: weapons, then troops with their own ratings. */
  function foeList(side) {
    const nats = side === "cw" ? ["cw"] : ["it", "de"], out = [], NAT = { cw: "", it: "Italian ", de: "German " }, seen = new Set();
    const LABEL = { tank: "Tanks", artillery: "Artillery", anti_tank: "Anti-tank guns", anti_air: "Anti-air guns", recce: "Recce and armored cars", infantry: "Infantry", engineer: "Engineers", hq: "Headquarters" };
    for (const n of nats) {
      for (const [k, w] of Object.entries(REF.weapons)) if (k.startsWith(`${n}|`)) out.push({ k, group: LABEL[w.cat], text: `${NAT[n]}${w.name}` });
      for (const [k, c] of Object.entries(REF.codes)) {
        if (!k.startsWith(`${n}:`) || c.r.def == null) continue;
        const s = `${n}${c.type}|${JSON.stringify(c.r)}`; if (seen.has(s)) continue; seen.add(s);
        out.push({ k, group: LABEL[c.cls], text: `${NAT[n]}${c.type}, attack ${c.r.off || 0}, defence ${c.r.def}${c.r.at ? `, anti-armor ${c.r.at}` : ""}` });
      }
    }
    return out;
  }

  /* ---------- size, morale ---------- */
  /** The most battalions a brigade or regiment may be assigned (charts 19.3). */
  function mostUnder(h, gt) {
    if (h.side === "cw") return /support/i.test(h.name) ? (gt < 19 ? 5 : gt < 71 || gt > 91 ? 3 : 4) : /^7th motor/i.test(h.name) ? (gt > 70 && gt < 92 ? 4 : 3) : /^18th aus|^1st free french|^polish/i.test(h.name) ? 5 : /^2nd free french|greek/i.test(h.name) ? 4 : /armou?red bde/i.test(h.name) ? (gt < 19 ? 3 : gt > 70 && gt < 92 ? 5 : 4) : 3;
    return /panzer reg|361st/i.test(h.name) ? 2 : /aresca|trivioli|ramcke/i.test(h.name) ? 5 : 3;
  }
  /** Is this unit a shell (9.26, 9.27)? Then its Stacking Points and why, else null. */
  function shellOf(game, u) {
    if ({ ...E.defaultRulings(), ...game.rulings }.shells === "no" || u.rp || !(u.sp >= 1) || ["convoy", "squad"].includes(u.cls)) return null;
    const own = (x) => sum(x.groups, (g) => (x.cls === "infantry" && g.w && REF.weapons[g.w].cat === "anti_tank" ? 0 : g.toe));       // added guns never matter (19.98)
    if (!u.hq) { const part = u.max > 0 ? own(u) / u.max : 1, need = u.cls === "artillery" ? 0.25 : 0.5; return part < need - 1e-9 ? { sp: u.sp > 1 ? 1 : 0, why: `${fmt(own(u))} of ${fmt(u.max)} TOE` } : null; }
    const kids = E.childrenOf(game, u.id).filter((x) => !["convoy", "squad", "engineer"].includes(x.cls) && !x.rp), whole = kids.filter((x) => !shellOf(game, x) && !(x.hq && !membersOf(game, x.id).some(E.isCombat)));
    if (u.sp >= 5) { const bare = kids.filter((x) => x.hq && x.sp >= 2 && !membersOf(game, x.id).some(E.isCombat)).length, loose = whole.filter((x) => !x.hq && x.cls === "infantry" && x.sp >= 1).length;     // regiments whose battalions hang on the division
      const n = whole.filter((x) => x.sp >= 2 && x.sp < 5).length + Math.min(bare, Math.floor(loose / 3)); return n > 1 || (n && /5th light/i.test(u.name)) ? null : { sp: 3, why: `${n} full brigade${n === 1 ? "" : "s"} attached` }; }
    if (u.sp < 2) return null;
    const most = mostUnder(u, game.gt), here = kids.filter((x) => x.sp >= 1).length, n = whole.filter((x) => x.sp >= 1 || most > 4).length, need = Math.ceil(2 * most / 3), full = most === 2 ? here >= 2 && n >= 1 : n >= need;
    return full ? null : { sp: 1, why: `${n} full battalion${n === 1 ? "" : "s"} attached of the ${need} it needs` };
  }
  /** The largest unit equivalents among the points used, counting under-strength ones as shells (9.26, 15.53). */
  function sizeOf(game, used) {
    if (!used.length) return { sp: 0, units: [] };
    const by = new Map(), full = new Set(), all = []; for (const x of used) by.set(x.u.id, (by.get(x.u.id) || 0) + (x.u.cls === "infantry" && x.cat === "anti_tank" && x.g.w ? 0 : x.used));      // added guns never matter for shells (19.98)
    const offer = (sp, unit) => all.push({ sp, unit });
    for (const [id, n] of by) { const u = game.units[id], whole = !u.hq && n >= (u.cls === "artillery" ? 0.25 : 0.5) * (u.max || E.toeOf(u)); if (whole) full.add(id); offer(whole ? u.sp : !u.hq && u.sp > 1 ? 1 : 0, u); }
    const depth = (u) => { let d = 0; while (u.parent && game.units[u.parent]) { u = game.units[u.parent]; d++; } return d; };
    const under = (h) => membersOf(game, h.id).filter((u) => u.id !== h.id);
    for (const h of Object.values(game.units).filter((x) => x.hq && x.sp < 5).sort((x, y) => depth(y) - depth(x))) {
      const kids = E.childrenOf(game, h.id), most = mostUnder(h, game.gt), n = kids.filter((u) => full.has(u.id) && (u.sp >= 1 || most > 4)).length, here = kids.filter((u) => by.has(u.id) && u.sp >= 1).length;
      if (!n) continue;
      const whole = most === 2 ? here >= 2 : n >= Math.ceil(2 * most / 3); offer(whole ? h.sp : 1, h); if (whole) full.add(h.id);
    }
    for (const h of Object.values(game.units).filter((x) => x.hq && x.sp >= 5)) {
      // Only its own brigades count, not the regiments inside them; battalions attached directly make a shell at most (15.55).
      const kids = E.childrenOf(game, h.id).filter((u) => full.has(u.id)), n = kids.filter((u) => u.sp >= 2 && u.sp < 5).length, loose = kids.filter((u) => u.sp === 1 && ["infantry", "tank"].includes(u.cls)).length;
      if (n || loose > 1) offer(n > 1 || (n && /5th light/i.test(h.name)) ? h.sp : 3, h);
    }
    const sp = Math.max(...all.map((x) => x.sp)), tied = all.filter((x) => x.sp === sp).map((x) => x.unit);
    return { sp, units: tied.filter((u) => !u.hq || !under(u).some((k) => tied.includes(k))) };           // a shell and its own battalions are not separate
  }
  function sizeShift(a, d) {
    const row = C.size.find(([x, y]) => x === Math.max(a, d) && y === Math.min(a, d));
    return !row || a === d ? 0 : a > d ? row[2] : -row[2];
  }
  /** Adjusted morale and its chances: [[morale or "s" for surrender, chance]] (17.2). */
  function moraleOdds({ basic, coh, roll, rommel, weak }, rulings) {
    const row = C.morale[Math.max(-17, Math.min(8, Math.round(coh)))], out = new Map();
    for (const x of isD66(roll) ? [roll] : R36) {
      const r = row.find(([, lo, hi]) => x >= lo && x <= hi); let m = r ? r[0] : Number(rulings.moraleGap);
      if (m === "s" && basic >= 1 && coh > -11 && !weak) m = -4;                                  // 17.26
      const v = m === "s" ? m : Math.max(-3, Math.min(3, basic + m)) + (rommel ? 1 : 0); out.set(v, (out.get(v) || 0) + 1);
    }
    const n = sum([...out.values()], (x) => x); return [...out].map(([v, k]) => [v, k / n]).sort((a, b) => (a[0] === "s" ? 1 : b[0] === "s" ? -1 : b[0] - a[0]));
  }

  /* ---------- barrage (12) ---------- */
  function classOf(game, id) {
    const u = game.units[id]; if (!u) return "infantry";
    const rs = u.groups.filter((g) => g.toe && (g.w || u.code)).map((g) => ({ cat: catOf(g.w || u.code), r: ratingsOf(g.w || u.code, game.gt, E.defaultRulings(), false) || {} }));
    if (rs.length && u.cls !== "infantry" && rs.some((x) => x.r.prot != null)) return "armor";
    return rs.some((x) => ["artillery", "anti_tank", "anti_air"].includes(x.cat) || x.r.bar != null) ? "gun" : "infantry";
  }
  /** Against a unit on table 12.6; against facilities and ships (12.5, 30.35) on table 41.5, with `part` the attack. Our ships add their Gun Ratings as Actual points (30.22). */
  function barrage(game, f) {
    const out = f.dir === "out", aim = out && E.AIMS[f.target] ? f.target : "", ships = out ? E.shipFire(game, f) : { list: [], used: [], points: 0 }, mine = out ? ours(game, f) : [];
    const raw = !out ? theirs(game, f).raw : aim === "ship" ? E.againstShips(mine.filter(counts), ships.points) : strength(mine) + 10 * ships.points;
    if (aim) { const part = E.shelling(game, { aim, raw, terrain: f.terrain, fort: f.fort, roll: f.roll }); return { raw, points: part.points, cls: aim, aim, part, ships, shift: part.shift, col: part.col, result: part.result, trucks: { result: null }, next: part.next }; }
    const points = actual(raw), cls = out ? f.target : classOf(game, f.unit), city = f.terrain === "major_city";
    const fort = f.fort && (cls !== "armor" || city) ? C.shifts[`fortification_${f.fort}`].bar : 0, shift = Math.min(0, C.shifts[f.terrain].bar || 0, fort);
    const col = points ? Math.min(8, Math.floor((points - 1) / 2)) : -1, at = col < 0 ? -1 : col + shift, used = at < 0 ? -1 : at;
    const look = (table, c, roll) => { const r = c < 0 ? [0, 0, 0, 0] : hit(C.barrage[table][c], roll); return { toe: r[2], pin: !!r[3] && f.fort !== 3 }; };
    const odds = (table, c) => { const o = { none: 0, pin: 0, toe: [0, 0, 0, 0], expected: 0 }; for (const x of R36) { const r = look(table, c, x); o.toe[r.toe]++; if (r.pin) o.pin++; if (!r.toe && !r.pin) o.none++; o.expected += r.toe / 36; } return o; };
    return { raw, points, cls, shift, ships, col: used, columns: C.barrage[cls].length, odds: odds(cls, used), result: isD66(f.roll) ? look(cls, used, f.roll) : null,
      trucks: { odds: odds("truck", col), result: isD66(f.truckRoll) ? look("truck", col, f.truckRoll) : null }, next: points < 17 ? 10 * (2 * (col + 1) + 1) - 5 - raw : null };
  }
  const barrageLabel = (c) => (c < 0 ? "none" : c === 8 ? "17 or more" : `${2 * c + 1}\u2013${2 * c + 2}`);
  const strength = (list) => sum(list.filter(counts), (x) => x.used * x.rate);

  /* ---------- anti-armor (14) ---------- */
  function armor(game, f) {
    const rulings = { ...E.defaultRulings(), ...game.rulings }, raw = f.dir === "out" ? strength(ours(game, f)) : theirs(game, f).raw, phasing = (f.role === "att") === (f.dir === "out");
    const sides = f.sides.map((s) => C.shifts[s]), hex = phasing || rulings.outFire === "both" ? Math.min(0, C.shifts[f.terrain].at || 0, f.fort ? C.shifts[`fortification_${f.fort}`].at : 0) : 0;
    const side = phasing || rulings.outFire === "both" ? Math.min(0, ...sides.filter((s, i) => phasing || f.sides[i] !== "down_escarpment").map((s) => s.at || 0)) : 0, mine = f.mines && phasing ? -1 : 0,       // 14.6, 26.26: these two hinder only the attacker
      shift = hex + side + mine;
    const points = actual(raw), col = raw <= 0 ? -1 : raw < 5 || points + shift < 1 ? 0 : Math.min(16, points) + shift;
    const damage = (roll) => (col < 0 ? 0 : C.antiArmor[Math.max(0, R36.indexOf(roll) / 2 - (R36.indexOf(roll) % 2) / 2 - (phasing ? 1 : 0))][col]);
    const all = R36.map(damage), barred = f.sides.filter((s) => C.shifts[s].never || (["ridge", "down_slope", "down_escarpment"].includes(s) && !f.road));
    return { raw, points, phasing, shift, col, low: all[0], high: all[35], mean: sum(all, (x) => x) / 36, median: all[18], result: isD66(f.roll) ? damage(f.roll) : null, barred, next: points < 16 ? 10 * (points + 1) - 5 - raw : null };
  }

  /* ---------- Close Assault (15) ---------- */
  const colOf = (diff) => C.assault.findIndex((c) => (c.min == null || diff >= c.min) && (c.max == null || diff <= c.max));
  /** Tanks not matched by infantry in the same hex cost up to 4 Actual points (15.4). */
  function unsupported(stacks, rulings) {
    const each = stacks.map((s) => up(Math.max(0, s.tanks - s.foot) / 3));
    return rulings.combArms === "hex" ? sum(each.map((n) => Math.min(4, n)), (x) => x) : Math.min(4, sum(each, (x) => x));
  }
  /** The column before morale. A side is { raw, tankRaw, stacks }. */
  function column(a, d, f, sizes, rulings) {
    const none = !!f.noDef, pinned = !!f.pinnedAll && !none, dRaw = none || pinned ? 0 : d.raw, small = a.raw < 10 && dRaw < 10, act = small ? (x) => x : actual;
    const power = (s, raw) => { const cut = Math.min(unsupported(s.stacks, rulings), act(s.tankRaw)); return { act: Math.max(0, act(raw) - cut), cut }; };
    const A = power(a, a.raw), D = power(none || pinned ? { stacks: [], tankRaw: 0 } : d, dRaw), basic = A.act - D.act, shifts = [], add = (n, why, cite) => { if (n) shifts.push({ n, why, cite }); };
    add(C.shifts[f.terrain].ca || 0, REF.terrain[f.terrain].name, "15.35");
    if (f.fort) add(f.fort === 2 && rulings.fort2 === "two" ? -2 : C.shifts[`fortification_${f.fort}`].ca, `Fortification level ${f.fort}`, "15.35");
    const s = f.sides.map((x) => C.shifts[x].ca || 0);
    add(Math.min(0, ...s) + Math.max(0, ...s), f.sides.map((x) => REF.terrain[x].name).join(", "), "15.36");
    add(f.mines ? -1 : 0, "Minefield", "26.26");
    if (f.eng && f.fort && f.terrain !== "major_city") add(1, "Engineers against a fortified hex", "23.24");
    if (f.noFuelTanks) add(2, "Defending tanks without fuel", "49.4");
    if (none) add(3, "Nobody there can defend", "15.54"); else if (pinned) add(2, "All defenders pinned", "15.56");
    else if (a.raw >= 2 * dRaw && a.raw > 0) add(2, "Attacker has at least 2 to 1 in Raw points", "15.51"); else if (dRaw >= 2 * a.raw && dRaw > 0) add(-2, "Defender has at least 2 to 1 in Raw points", "15.51");
    add(sizeShift(sizes.a, sizes.d), "Size of the largest unit", "15.53");
    return { a: A, d: D, small, basic, base: colOf(Math.floor(basic + 1e-9)), shifts, at: colOf(Math.floor(basic + 1e-9)) + sum(shifts, (x) => x.n) };
  }
  const clamp = (i) => Math.max(0, Math.min(C.assault.length - 1, i));
  const lossAt = (part, roll, rulings) => { const p = hit(part.loss, roll)[2]; return p == null ? Number(rulings.crtGap) : p; };                    // the one hole in table 15.79
  const chance = (test) => sum(R36, (r) => (test(dieSum(r)) ? 1 : 0)) / 36;
  function columnOdds(i, rulings) {
    const { a, d } = C.assault[i], ret = d.ret.map((l) => chance((s) => l.includes(s))), any = sum(ret, (x) => x), mean = (p) => sum(R36, (r) => lossAt(p, r, rulings)) / 36;
    return { ret, retreat: any, engaged: chance((s) => a.eng.includes(s)) * (1 - any), capA: chance((s) => a.cap.includes(s)), capD: chance((s) => d.cap.includes(s)), lossA: mean(a), lossD: mean(d) };
  }

  /** Is Rommel in one of our hexes in this fight? A tick by hand wins. */
  const rommelIn = (game, f) => (f.rommel == null ? !!E.rommelHex && !!E.rommelHex(game) && !!f.hexes[E.rommelHex(game)] : f.rommel);
  function assault(game, f) {
    const rulings = { ...E.defaultRulings(), ...game.rulings }, list = ours(game, f), mine = list.filter(counts), foe = theirs(game, f), att = f.role === "att";
    const stacks = [...new Set(mine.map((x) => x.hex))].map((h) => { const at = mine.filter((x) => x.hex === h); return { tanks: sum(at.filter((x) => x.cat === "tank"), (x) => x.used), foot: sum(at.filter((x) => x.cat === "infantry"), (x) => x.used) }; });
    const full = strength(list), weak = (x) => (!att && x.u.flags.noWater ? 0.5 : 1);
    const me = { full, raw: sum(mine, (x) => x.used * x.rate * weak(x)), tankRaw: sum(mine.filter((x) => x.cat === "tank"), (x) => x.used * x.rate * weak(x)), stacks };
    const tanks = foe.rows.filter((x) => x.cat === "tank"), half = att && f.dry ? 0.5 : 1, them = { full: foe.raw, raw: foe.raw * half, tankRaw: sum(tanks, (x) => x.toe * x.rate) * half, stacks: [{ tanks: sum(tanks, (x) => x.toe), foot: sum(foe.rows.filter((x) => x.cat === "infantry"), (x) => x.toe) }] };
    // Our hex may hold only units that cannot defend (15.54), or only pinned ones (15.56).
    const held = list.filter((x) => !x.idle), bare = !att && list.length > 0 && list.every((x) => x.rate !== undefined && !(x.rate > 0)), able = held.filter((x) => x.rate > 0);
    const stuck = !att && !mine.length && able.length > 0 && able.every((x) => x.pin), left = !att && !mine.length && !bare && able.some((x) => !x.pin);
    f = { ...f, noDef: att ? f.noDef : bare, pinnedAll: att ? f.pinnedAll : stuck };
    const size = sizeOf(game, mine.length ? mine : held.map((x) => ({ ...x, used: x.g.toe }))), mySize = f.mySize === "" ? Math.max(0, size.sp) : +f.mySize, leads = size.units, mean = (of) => { const v = leads.map(of).filter((x) => x != null); return v.length ? Math.round(sum(v, (x) => x) / v.length) : 0; };
    const available = sum(list.filter((x) => mine.some((y) => y.u.id === x.u.id)), (x) => x.g.toe), used = sum(mine, (x) => x.used), committed = used + (Number(f.elsewhere) || 0), short = committed < available / 2, probe = !!f.probe || (att && used > 0 && short);
    const cost = left ? 0 : costOf(f, probe);
    const cohNow = mean((u) => u.coh - E.cohLoss(u, E.workCpa(game, topOf(game, u).id), Math.max(0, cost - segOf(u, f))));
    const basicMe = f.myMorale === "" ? mean((u) => u.morale) : +f.myMorale, cohMe = f.myCoh === "" ? cohNow : +f.myCoh, basicFoe = Number(f.foeMorale) || 0, cohFoe = Number(f.foeCoh) || 0;
    const a = att ? me : them, d = att ? them : me, sizes = att ? { a: mySize, d: +f.foeSize } : { a: +f.foeSize, d: mySize };
    const noFuelTanks = att ? f.noFuel : mine.some((x) => x.cat === "tank" && dryTanks(game, x)), g = { ...f, noFuelTanks }, col = column(a, d, g, sizes, rulings), dRaw = f.noDef || f.pinnedAll ? 0 : d.raw;
    const myOdds = moraleOdds({ basic: basicMe, coh: cohMe, roll: +f.myMoraleRoll, rommel: rommelIn(game, f), weak: !att && a.raw >= 3 * dRaw }, rulings), foeOdds = moraleOdds({ basic: basicFoe, coh: cohFoe, roll: +f.foeMoraleRoll, rommel: f.foeRommel, weak: att && a.raw >= 3 * dRaw }, rulings);
    const spread = new Map(), t = { ret: [0, 0, 0], retreat: 0, engaged: 0, capA: 0, capD: 0, lossA: 0, lossD: 0 }; let yieldA = 0, yieldD = 0, off = 0;
    for (const [m, p] of att ? myOdds : foeOdds) for (const [n, q] of att ? foeOdds : myOdds) {
      const w = p * q; if (m === "s" || n === "s") { if (m === n) off += w; else if (m === "s") yieldA += w; else yieldD += w; continue; }
      const i = clamp(col.at + m - n); spread.set(i, (spread.get(i) || 0) + w);
      const o = columnOdds(i, rulings); for (const k of Object.keys(t)) if (k === "ret") o.ret.forEach((x, j) => { t.ret[j] += w * x; }); else t[k] += w * o[k];
    }
    const columns = [...spread].sort((x, y) => x[0] - y[0]).map(([i, p]) => ({ i, p, label: C.assault[i].label })), final = columns.length === 1 && !yieldA && !yieldD && !off ? columns[0].i : null;
    if (f.noDef) t.lossA = t.capA = 0;
    const likely = columns.length ? columns.reduce((x, y) => (y.p > x.p ? y : x)).i : clamp(col.at);
    const r = { att, list, mine, me, them, col, sizes, size, mySize, leads, probe, short, left, noDef: f.noDef, pinnedAll: f.pinnedAll, used: committed, available, basicMe, cohMe, myOdds, foeOdds, columns, final, likely, odds: t, yieldA, yieldD, off, noFuelTanks, foeParen: foe.paren, cost };
    if (final != null && !left) Object.assign(r, outcome(game, f, r, rulings));
    return r;
  }
  /** What the dice did, once the column is settled and dice are entered. */
  function outcome(game, f, r, rulings) {
    const over = r.final >= 15, stay = Math.max(0, Number(f.stay) || 0), out = { overrun: over }, row = C.assault[r.final];
    const base = { a: r.att ? r.me.full : r.them.full, d: (r.att ? r.them.full : r.me.full) };
    if (r.att) base.d += (Number(f.foePinned) || 0) + (over ? Number(f.foeRest) || 0 : 0);
    else base.d += sum(r.list.filter((x) => x.rate > 0 && !x.idle && (x.pin || (over && x.used < x.g.toe))), (x) => (x.pin ? x.g.toe : x.g.toe - x.used) * x.rate);
    const recce = r.probe && (r.att ? r.mine.length && r.mine.every((x) => x.u.cls === "recce") : r.them.full && f.foe.length && f.foe.every((x) => catOf(x.k) === "recce"));
    const one = (part, roll, raw, side) => {
      let pct = side === "a" && f.noDef ? 0 : lossAt(part, roll, rulings); const s = dieSum(roll);
      if (side === "a" && recce) pct = rulings.recceProbe === "points" ? Math.max(0, pct - 10) : pct * 0.9;
      const retreat = side === "d" ? part.ret.findIndex((l) => l.includes(s)) + 1 : 0; if (side === "d") pct += 10 * Math.min(stay, retreat);
      const lost = (side === "a" || over ? up : down)(raw * pct / 100), cap = lost > 0 && !(side === "a" && f.noDef) && part.cap.includes(s);
      return { pct, base: raw, lost, guns: lost > 0 ? Math.max(1, up(lost / 2)) : 0, captured: cap, prisoners: cap && C.captured[f.capDie] ? up(lost * C.captured[f.capDie] / 100) : null, retreat };
    };
    if (isD66(+f.rollA)) out.A = { ...one(row.a, +f.rollA, base.a, "a"), engaged: row.a.eng.includes(dieSum(+f.rollA)) };
    if (isD66(+f.rollD)) out.D = one(row.d, +f.rollD, base.d, "d");
    if (out.A && (r.probe || (out.D && out.D.retreat))) out.A.engaged = false;                          // 15.74, 15.93
    out.mineResult = r.att ? out.A : out.D; return out;
  }
  /** How many more Raw points of ours move the likely result by 1 to 3 columns. */
  function reach(game, f, r) {
    const rulings = { ...E.defaultRulings(), ...game.rulings }, out = [], sign = r.att ? 1 : -1; let extra = 0;
    if (r.noDef || r.left || (r.pinnedAll && !r.att)) return out; f = { ...f, noDef: r.noDef, pinnedAll: r.pinnedAll };
    for (let k = 1; k <= 3; k++) {
      const want = r.col.at + sign * k;
      for (; extra <= 400; extra++) { const me = { ...r.me, raw: r.me.raw + extra }, c = column(r.att ? me : r.them, r.att ? r.them : me, { ...f, noFuelTanks: r.noFuelTanks }, r.sizes, rulings); if (sign * (c.at - want) >= 0) break; }
      if (extra > 400) break; out.push({ k, extra });
    }
    return out;
  }

  /* ---------- what we lose ---------- */
  const isGun = (x) => ["artillery", "anti_tank"].includes(x.cat);
  /** Points typed as lost, measured the way this fight measures them. */
  function removed(game, f, list = ours(game, f)) {
    const key = f.kind === "assault" ? keyFor(f, true) : null, vul = (x) => (x.r && x.r.vul ? (f.kind === "assault" && f.role === "att" ? up(x.r.vul / 2) : x.r.vul) : 0), bare = !list.some((x) => x.r && x.r.prot != null && !x.r.half);
    return { toe: sum(list, (x) => x.lost), raw: key ? sum(list, (x) => x.lost * ((x.r && x.r[key]) || 0)) : 0, armor: sum(list, (x) => x.lost * ((x.r && x.r.prot) || 0) * (bare && x.r && x.r.half ? 2 : 1)), guns: sum(list.filter(isGun), (x) => x.lost * vul(x)), hasGuns: list.some((x) => isGun(x) && x.used > 0 && vul(x)), hasArmor: list.some((x) => x.r && x.r.prot != null), halftracks: bare };
  }

  /* ---------- cost and recording ---------- */
  /** CP for every unit in the hex in this Combat Segment: the dearest thing it does, not the sum (11.2). */
  function costOf(f, probe, final) {
    const att = f.role === "att";
    if (f.kind === "barrage") return f.dir === "out" && att ? 5 : 3;
    if (f.kind === "armor") return att ? 5 : 3;
    if (att) return probe ? 2 : 5;
    return final != null && final <= 3 ? (probe ? 0 : 1) : probe ? 2 : 3;
  }
  const cargoAt = (units, s) => sum(units, (u) => Number(u.cargo[s]) || 0);
  const dryTanks = (game, x) => !(x.u.fuel > 0) && !have(game, x.hex, "fuel") && !cargoAt([x.u], "fuel");
  const needs = (list, f) => { const m = new Map(); for (const x of list) if (x.used > 0 && !x.u.landed) m.set(x.hex, (m.get(x.hex) || 0) + x.used * ammoRate(f.kind, x.key || "cw:h", `${x.u.name} ${x.name}`)); return m; };

  function recordFight(game, f) {
    const [issues, add] = E.issueList(), rulings = { ...E.defaultRulings(), ...game.rulings }, att = f.role === "att", list = ours(game, f), used = list.filter((x) => x.used > 0), fire = fires(f), guns = f.kind === "barrage" && f.dir === "out";
    const salvo = guns ? E.shipFire(game, f) : { used: [], at: "" }, fleet = salvo.used, hexes = fleet.length && !used.length ? [] : Object.keys(f.hexes).filter((h) => f.hexes[h]);       // when only ships fire, no unit pays for it
    const r = f.kind === "assault" ? assault(game, f) : f.kind === "armor" ? armor(game, f) : barrage(game, f), probe = f.kind === "assault" && r.probe;
    const units = hexes.flatMap((h) => unitsIn(game, h)), before = units.some((u) => segOf(u, f)), cost = r.left || (fleet.length && !used.length) ? 0 : costOf(f, probe, before ? null : r.final), over = Object.values(game.units).some((u) => stale(u, f));
    if (fleet.length && !used.length) { /* ships need no units */ } else if (!hexes.length) add("stop", "Choose the hexes our units fight from.");
    else if (fire && !used.length && !(f.kind === "assault" && !att)) add("stop", "Enter how many TOE points we use.");
    if (f.kind === "barrage" && f.dir === "in" && !units.some((u) => u.id === f.unit)) add("stop", "Choose the unit being shelled.");
    if (guns) shellRules(game, f, r, used, salvo, add);
    const seen = new Set(), once = (level, text, cite) => { if (!seen.has(text)) { seen.add(text); add(level, text, cite); } };
    for (const x of used) {
      const u = x.u;
      if (x.rate === undefined) once("unknown", `${u.name} has no printed rating here, so its points count for nothing.`, null);
      else if (x.rate == null) once("illegal", `${x.name} of ${u.name} has no ${{ bar: "Barrage", at: "Anti-Armor", off: "Close Assault", def: "Close Assault" }[keyFor(f, true)]} Rating.`, "11.3");
      else if (x.idle) once("illegal", `${u.name}: ratings in parentheses may not be used while another unit in the hex has a normal one.`, "15.17");
      if (u.rp && !(f.kind === "assault" && !att)) once("illegal", `${u.name}: Replacement Points may only defend against Close Assault.`, "20.42");
      if (att && u.stage.reserve) once("note", `${u.name} is still in Reserve ${u.stage.reserve}. The rules do not say whether such a unit may fight. Release it first if you want it to.`, "18.0");
      if (f.kind === "assault" && att && u.flags.release !== "none" && ((u.stage.assaults || 0) > 0 && !(probe && u.flags.release === "I") || (u.flags.release === "II" && u.stage.probes))) once("illegal", `${u.name} was released from Reserve ${u.flags.release} and has already made its one assault this stage.`, u.flags.release === "II" ? "18.24" : "18.23");
      if ((att || f.kind === "barrage") && E.airPinned(game, u, att ? "own" : "enemy")) once("illegal", `${u.name} is pinned by bombing and may not fight by choice.`, "41.91, 41.92");
      if (att && u.stage.flown === "lift") once("illegal", `${u.name} was flown in this stage and may not attack.`, "42.34");
      if (x.pin && f.kind !== "barrage") once("illegal", `${u.name} is pinned and may not fight in this Combat Segment.`, "12.44");
      if (f.kind === "assault" && att) {
        const thirst = u.flags.noWater || E.walks(u) ? 0 : Math.max(0, sum(E.waterFor(u, game.weather.kind === "hot", rulings).filter((y) => y.label !== "Infantry unit"), (y) => y.n) - (u.stage.waterPaid || 0)); if (thirst && !u.stage.watered && have(game, x.hex, "water") + cargoAt(unitsIn(game, x.hex), "water") < thirst) once("illegal", `${u.name} needs ${fmt(thirst)} water for its vehicles and ${x.hex} has too little. Without it they may not attack.`, "52.51");
        if (u.flags.noWater) once("illegal", `${u.name} has no water and may not attack.`, "52.51, 52.52");
        if (["salt_marsh"].includes(f.terrain) && u.mob !== "camel" && !(u.mob === "foot" && !x.rides)) once("illegal", `${u.name}: vehicles may not assault into a Salt Marsh.`, "15.34");
        if (f.sides.includes("up_escarpment") && !(u.mob === "foot" && !x.rides) && u.mob !== "camel") once("illegal", `${u.name}: motorized units may not assault up an escarpment.`, "15.34");
      }
      if (att && f.kind !== "barrage" && dryTanks(game, x)) { if (x.cat === "tank" || x.cat === "recce" && u.mob === "motorized") once("illegal", `${u.name} has no fuel and may not attack.`, "49.4"); else if (f.kind === "assault" && x.rides) once("illegal", `${u.name} has no fuel and must leave its trucks before it attacks.`, "49.4"); }
      if (att && u.flags.release === "II" && !u.stage.res2) once("cost", `${u.name} was released from Reserve II: 1 Disorganization for fighting.`, "18.24");
    }
    const wreck = fleet.find((x) => x.name === "San Giorgio"), aimed = f.kind === "barrage" ? [] : used.filter((x) => x.r && x.r.bar && x.u.stage.aim === "ship");
    if (aimed.length) add("illegal", `${[...new Set(aimed.map((x) => x.u.name))].join(", ")} already fired at ships this stage. Guns that fire at ships may not fire at land units in the same stage.`, "30.35");
    if (f.kind === "barrage" && f.dir === "out" && new Set([...used.map((x) => x.hex), ...(wreck ? [wreck.at] : [])]).size > 1 && (wreck || used.some((x) => x.u.nat === "Italian"))) add("illegal", "Italian guns may combine a barrage only with units in the same hex. Record one barrage for each hex.", "12.14");
    if (f.kind !== "barrage") for (const x of used) { const shot = stale(x.u, f) ? 0 : (x.u.stage.shot || {})[x.i] || 0; if (shot && shot + x.used > x.g.toe) once("cost", `${x.u.name} already used ${fmt(shot)} of these TOE points in this Combat Segment. A point fires anti-armor or assaults, not both, unless the target hex had no armor (up to half).`, "14.26, 14.23"); }
    if (!att && (f.kind === "assault" || (f.kind === "armor" && f.dir === "in"))) for (const h of hexes) if (unitsIn(game, h).some((u) => E.toeOf(u) > 0) && !have(game, h, "ammo") && !cargoAt(unitsIn(game, h), "ammo")) add("cost", `${h} has no ammunition. Units without ammunition surrender when they are assaulted or fired on by anti-armor. A combat unit may carry enough to fire once without trucks: load it on the Supplies page.`, "15.15, 50.12, 50.17");
    if (r.left) add("cost", "No defender is committed: every unit here retreats three hexes and takes 3 Disorganization, plus any from the move. Do not roll. Record the retreat under Plan a move. For each hex they do not retreat they lose 10% of their Raw points; units in a Major City may stay.", "15.29, 15.82");
    for (const [hex, n] of needs(list, f)) { const got = have(game, hex, "ammo") + cargoAt(unitsIn(game, hex), "ammo"); if (got < n) add("illegal", `${hex} needs ${fmt(n)} ammunition and has ${fmt(got)}.`, "50.1"); }
    if (f.kind === "armor") for (const s of r.barred) add("illegal", `No anti-armor fire across this hexside: ${REF.terrain[s].name}${C.shifts[s].never ? "" : ", unless a road or track crosses it"}.`, "14.34");
    if (att && f.kind === "assault" && r.short && used.length && !f.probe) add("cost", `Only ${fmt(r.used)} of ${fmt(r.available)} TOE points take part in assaults this segment, so this counts as a Probe.`, "15.25");
    if (f.kind === "assault" && (att ? r.foeParen : used.length && used.every((x) => x.paren)) && (att ? r.me.raw : r.them.raw) >= 3 * (att ? r.them.raw : r.me.raw)) add("note", "All defenders have ratings in parentheses and are outnumbered 3 to 1: the attacker ignores the first 20% of losses, and survivors are captured if the defender loses 20% or more. Apply this by hand.", "15.18");
    const plan = new Map();
    for (const top of units.filter((u) => !u.parent)) {
      const cpa = E.workCpa(game, top.id);
      for (const m of E.inPlace(game, top.id)) {
        if (m.u.cls === "convoy") continue;
        const cp = Math.max(0, cost - segOf(m.u, f)), dp = E.cohLoss(m.u, cpa, cp); plan.set(m.u.id, { cp, dp, rides: E.rides(m) }); if (!cp) continue;
        const limit = att && E.ceilingFor(m.u, m.p, cpa, rulings, true); if (limit && cp > limit.left) add("illegal", `${m.u.name} may spend ${fmt(limit.left)} more CP; this needs ${fmt(cp)}. ${limit.why}`, null);
        if (dp) add("cost", `${m.u.name} goes over its CPA of ${fmt(cpa)}: ${fmt(dp)} Disorganization.`, "6.21");
      }
    }
    const res = r.mineResult, gone = removed(game, f, list), heavy = f.kind === "assault" && res && res.pct >= 30;
    if (heavy) add("cost", "Losses of 30% or more: 3 Disorganization for our units involved and their headquarters.", "15.87");
    if (res && res.lost > gone.raw + 1e-9) add("note", `Remove TOE points worth at least ${fmt(res.lost)}. Entered so far: ${fmt(gone.raw)}.`, "15.83");
    if (res && gone.hasGuns && res.guns > gone.guns) add("note", `Guns in the fight lose at least ${fmt(res.guns)} Vulnerability points as well. Entered so far: ${fmt(gone.guns)}.`, "15.84");
    if (f.kind === "armor" && f.dir === "in" && r.result > gone.armor && gone.hasArmor) add("note", `Remove armor with a total Protection of at least ${fmt(r.result)}, as far as there is any. Entered so far: ${fmt(gone.armor)}.${gone.halftracks ? " Halftracks alone count double. At most 2 are lost in a segment, each with a Truck Point that carried it (14.48)." : ""}`, "14.4");
    if (f.kind === "barrage" && f.dir === "in" && r.result && r.result.toe > gone.toe) add("note", `Remove ${fmt(r.result.toe)} TOE from the target. Entered so far: ${fmt(gone.toe)}. Motorized infantry also loses a Truck Point for each.`, "12.46");
    const from = [...hexes, ...fleet.map((x) => x.name)].join(", "), title = f.kind === "assault" ? `${att ? "We attack" : "We defend"}${probe ? " (Probe)" : ""} from ${hexes.join(", ")}` : `${f.kind === "barrage" ? "Barrage" : "Anti-armor fire"} ${f.dir === "out" ? "from" : "on"} ${from}${r.aim ? ` at ${E.AIMS[r.aim].name.toLowerCase()}${salvo.at ? `, ${E.airPlace(salvo.at)}` : ""}` : ""}`;
    const foe = f.kind === "assault" ? (att ? r.D : r.A) : null, men = foe && foe.captured && Number(f.gotMen) > 0 ? E.takePrisoners(game, { n: Math.round(Number(f.gotMen)), hex: f.gotHex, from: hexes, reach: 4 }) : null; if (men) for (const i of men.issues) add(i.level, i.text, i.cite);
    return E.action(game, att || f.kind !== "assault" ? title : title.replace("from", "at"), issues, (n, lines) => {
      let taken = f.kind === "assault" && res && res.captured ? Math.max(0, Math.round(Number(f.tookTanks) || 0)) : 0;
      if (over) { newSegment(n); lines.push("A new Combat Segment: pins from the other half of the stage end"); }
      const paid = new Map();
      for (const [id, p] of plan) {
        const u = n.units[id]; if (p.cp) { u.stage[att ? "own" : "enemy"] += p.cp; u.stage.seg = (u.stage.seg || 0) + p.cp; u.stage.segBy = f.role; u.coh -= p.dp; if (p.rides) { const k = att ? "rode" : "rodeEnemy"; u.stage[k] = (u.stage[k] || 0) + p.cp; } }
        if (!p.cp) continue; const t = `${fmt(p.cp)} CP${p.dp ? `, ${fmt(p.dp)} Disorganization` : ""}`; paid.set(t, [...(paid.get(t) || []), u.name]);
      }
      for (const [t, who] of paid) lines.push(`${t}: ${who.length > 4 ? `${who.slice(0, 3).join(", ")} and ${who.length - 3} more` : who.join(", ")}`);
      for (const [hex, need] of needs(list, f)) { const short = E.pay(n, hex, unitsIn(n, hex).map((u) => u.id), "ammo", need); lines.push(`${fmt(need - short)} ammunition used at ${hex}${short ? `, ${fmt(short)} short` : ""}`); }
      const fought = new Set(used.map((x) => x.u.id));
      for (const id of fought) { const u = n.units[id]; if (att && u.flags.release === "II" && !u.stage.res2) { u.stage.res2 = true; u.coh -= 1; lines.push(`${u.name}: 1 Disorganization, released from Reserve II`); } }
      if (f.kind === "assault" && att) for (const id of fought) { const st = n.units[id].stage, k = probe ? "probes" : "assaults"; st[k] = (st[k] || 0) + 1; }
      if (f.kind !== "barrage") for (const x of used) { const st = n.units[x.u.id].stage; st.shot = { ...st.shot, [x.i]: ((st.shot || {})[x.i] || 0) + x.used }; st.segBy = f.role; if (x.r && x.r.bar && st.aim !== "ship") st.aim = "land"; }
      if (r.left) { for (const u of units) n.units[u.id].coh -= 3; lines.push("No defender committed: 3 Disorganization for every unit in the hex, and a retreat of three hexes"); }
      if (f.kind === "assault" && r.final != null && !r.left) lines.push(`Column ${C.assault[r.final].label}.${r.A ? ` Attacker rolled ${f.rollA}: ${fmt(r.A.pct)}%, ${fmt(r.A.lost)} Raw points lost.` : ""}${r.D ? ` Defender rolled ${f.rollD}: ${fmt(r.D.pct)}%, ${fmt(r.D.lost)} Raw points lost${r.D.retreat ? `, retreat ${r.D.retreat}` : ""}.` : ""}${r.A && r.A.engaged ? " Engaged." : ""}`);
      if (f.kind === "assault" && !r.left) for (const [who, x] of [["Attacker", r.A], ["Defender", r.D]]) if (x && x.captured) lines.push(`${who}: some of the losses are captured${x.prisoners != null ? `, worth ${fmt(x.prisoners)} Raw points` : ""} (15.85)`);
      if (men) { men.change(n); lines.push(...men.lines); }
      if (f.kind === "armor" && r.result != null) lines.push(`Rolled ${f.roll}: ${fmt(r.result)} Damage Points`);
      if (fleet.length) { const b = n.fleet; for (const x of fleet) if (b && b.ships[x.name]) Object.assign(b.ships[x.name], { fired: E.stageKey(n), alx: E.FLEET_LIMITS.rest }); lines.push(`Ships firing: ${fleet.map((x) => `${x.name} ${fmt(x.points)}`).join(", ")}${game.side === "cw" ? ". They must spend the next two stages in Alexandria (30.25)" : ""}`); }
      if (guns) for (const x of used) n.units[x.u.id].stage.aim = r.aim === "ship" ? "ship" : "land";
      if (r.aim) { const p = r.part, A = E.AIMS[r.aim]; lines.push(`${fmt(p.points)} ${p.act ? "Actual" : "Bomb"} Points, ${p.col < 0 ? "too few for any effect" : `column ${p.label}, rolled ${p.roll}`}: ${E.hitWords(A.what, p.result || 0, null, "", r.aim)}`); if (p.result && ["fort", "road", "rail"].includes(r.aim)) E.hitWorks(n, A.what, salvo.at, p.result, { line: r.aim }, lines); else if (p.result) lines.push("Tell the enemy, who records the losses"); }
      else if (f.kind === "barrage" && r.result) lines.push(`Rolled ${f.roll} against ${r.cls}: ${r.result.toe ? `${r.result.toe} TOE lost` : r.result.pin ? "pinned" : "no effect"}${r.result.toe && r.result.pin ? ", pinned" : ""}`);
      if (f.kind === "barrage" && f.dir === "in" && r.result && r.result.pin) Object.assign(n.units[f.unit].stage, { pin: true, wasPinned: true, segBy: f.role });
      for (const x of list) if (x.lost) { const u = n.units[x.u.id], was = oneFire(u); u.groups[x.i].toe -= x.lost; u.fuel = Math.min(u.fuel, Math.max(0, E.tankCapacity(u, rulings))); lines.push(`${u.name}: ${fmt(x.lost)} TOE of ${x.name} lost`); E.dropAmmo(u, was, lines);
        const took = x.cat === "tank" && x.g.w ? Math.min(x.lost, taken) : 0; if (took) { taken -= took; lines.push(`${fmt(took)} of the ${REF.weapons[x.g.w].name} are captured, so they leave no marker of ours (15.86)`); }
        if (x.cat === "tank" && x.g.w && x.lost > took) { n.markers.push({ id: ++n.seq, hex: x.hex, what: REF.weapons[x.g.w].name, n: x.lost - took, from: u.name, side: u.side, gt: n.gt, ops: n.ops, ...E.madeOf(u, null, x.i), dead: true }); lines.push(`Destroyed Tank Marker at ${x.hex}: ${fmt(x.lost - took)} ${REF.weapons[x.g.w].name} (14.5)`); } }
      if (heavy) { const all = new Set(), hurt = new Set([...fought, ...list.filter((x) => x.lost || (!att && (x.pin || r.noDef))).map((x) => x.u.id)]); for (const id of hurt) for (let u = n.units[id]; u; u = n.units[u.parent]) all.add(u.id); for (const id of all) n.units[id].coh -= 3; lines.push(`3 Disorganization for ${all.size} unit${all.size > 1 ? "s" : ""}: losses of 30% or more`); }
      if (f.kind === "assault" && att && f.won) { for (const id of fought) n.units[id].coh = Math.max(n.units[id].coh, Math.min(10, n.units[id].coh + 3)); lines.push("The defender left the hex: 3 Reorganization for each unit in the assault (6.24)"); }
      if (f.after) { for (const u of units) n.units[u.id].stage.contact = f.after; lines.push(f.after === "none" ? "No longer in contact" : f.after === "engaged" ? "Engaged" : "In contact"); }
      E.markFight(n, f, att);
      if (!att && f.kind === "assault") E.exposeDummies(n, hexes, lines);
      if (f.kind === "armor" && f.dir === "in") E.exposeDummies(n, hexes.filter((h) => !list.some((x) => x.hex === h && x.r && x.r.prot != null && x.g.toe > x.lost)), lines);
    }, { r, cost, gone });
  }
  /** What guns and ships may fire at (12.23, 12.31, 12.5, 30.2, 30.35). */
  function shellRules(game, f, r, used, salvo, add) {
    const at = salvo.at, fleet = salvo.used, ship = r.aim === "ship", typed = normHex(f.at), names = (l) => [...new Set(l.map((x) => x.u.name))].join(", ");
    if (!at) { if (r.aim || fleet.length || typed) add("stop", "Enter the hex they fire at."); }
    else {
      const far = [...new Set(used.map((x) => x.hex))].filter((h) => (ship ? h !== at : E.beside(h, at) === false));
      if (far.length) add("illegal", ship ? `Guns fire only at ships in their own hex, not from ${far.join(", ")}.` : `Guns fire only at an adjacent hex. ${far.join(", ")} ${far.length > 1 ? "are" : "is"} not next to ${at}.`, ship ? "30.35" : "12.31");
      if (r.aim === "fort" && (E.air(game).bombed || {})[at] === E.stageKey(game)) add("illegal", "A Fortification Level was already lost here this stage. One is the most allowed.", "41.37");
      if (["road", "rail"].includes(r.aim) && E.worksAt(game, at)[r.aim] === "cut") add("stop", `The ${r.aim === "rail" ? "railroad" : "road"} at ${at} is already destroyed.`);
    }
    if (r.aim && r.part.col >= 0 && r.part.roll == null) add("stop", "Roll two dice, 11 to 66.", "41.5");
    if (r.aim === "field") add("note", "Flying boat alighting areas cannot be hit by guns, only airfields, landing strips and basins.", "36.4"); if (r.aim && !r.part.act && !ship && fleet.length) add("note", "Ships have Actual points and this table wants Raw points: each Gun Point counts as 10.", "12.54, 30.22");
    if (ship) { const weak = used.filter((x) => !E.emplaced(x.u) && !((x.r && x.r.vul) >= 6)); if (weak.length) add("illegal", `${names(weak)}: only guns with Vulnerability 6 or more, and emplaced guns, may fire at ships.`, "30.35"); if (game.side === "cw") add("illegal", "The Axis has no ships that guns can fire at.", "30.0"); }
    const other = used.filter((x) => x.u.stage.aim === (ship ? "land" : "ship")); if (other.length) add("illegal", `${names(other)} already ${ship ? "fought land units or fired at land targets" : "fired at ships"} this stage. Guns that fire at ships may not fire at land units in the same stage.`, "30.35");
    if (!ship) for (const x of used) { const most = ((REF.units[x.u.ref] || {}).land || {})[x.g.w]; if (most && x.used > most) add("illegal", `${x.u.name}: only ${fmt(most)} of its emplaced ${x.name} can fire at land targets.`, "4.45"); }
    for (const x of fleet) {
      if (x.fired) add("illegal", `${x.name} already bombarded this stage.`, "30.24"); if (at && x.reach === 0) add("illegal", `${x.name} at ${E.shipPlace(x.at)} cannot reach ${at}. ${x.name === "San Giorgio" ? (ship ? "She fires at ships in her own hex or the next one." : "She fires at land targets only in the next hex.") : x.s.far ? "It fires at its own hex or the next one." : "Only battleships and heavy cruisers fire into the next hex."}`, "30.21"); else if (x.blind) add("unknown", `${at} and ${E.shipPlace(x.at)} are on different maps. Check that they are adjacent.`, "30.21");
      if (ship && game.side === "cw") add("illegal", "Ships do not fight ships.", "30.0"); if (x.name === "San Giorgio" && ship && at !== x.at && !(E.map && (E.map.groundAt(at) === "sea" || E.map.crossing(x.at, at).water))) add(E.map ? "illegal" : "note", "The San Giorgio fires at ships in the next hex only through a sea hexside.", "30.17");
    }
    if (fleet.some((x) => x.name === "San Giorgio")) add("note", "The San Giorgio fires like an artillery unit: once in each Barrage Step.", "30.17");
  }
  /** A new Combat Segment: pins end and the CP of the fighting start again (11.25, 12.44). */
  function newSegment(n) { for (const u of Object.values(n.units)) { delete u.stage.seg; delete u.stage.pin; delete u.stage.segBy; delete u.stage.shot; } }

  Object.assign(E, { oneFire, ammoRate, newFight, ratingsOf, ours, theirs, beyond, foeList, classOf, barrage, barrageLabel, armor, assault, reach, removed, recordFight, newSegment, columnOdds, moraleOdds, sizeOf, shellOf, rommelIn, assaultColumns: C.assault, unitsIn });
})(typeof window !== "undefined" ? window : globalThis);
