/* The air game, part two (39.3, 40.3, 40.7, 45, 46): do the fighters get there, air-to-air combat, flak both ways, planes shot down.
 * `o` is what the player typed on the Combat page; see newWar. Enemy planes are the player's guess and are not kept in the game.
 * Every plane that fights is one entry in a roster. Ours are "u0", "u1" and so on; theirs are "<row>.<number>". */
(function (root) {
  "use strict";
  const E = root.CNA, { REF, sum, fmt, normHex, validHex, stageKey, have } = E, A = REF.air, K = E.airKit, M = E.MISSIONS, R36 = E.ROLLS;
  const some = (n, one, more = `${one}s`) => `${fmt(n)} ${n === 1 ? one : more}`, isD6 = (d) => [1, 2, 3, 4, 5, 6].includes(d), isD66 = (r) => R36.includes(r), rulesOf = (g) => ({ ...E.defaultRulings(), ...g.rulings });
  const CAP = new Set(["capO", "capD", "scramble", "vCap", "vGuard", "mCap"]), OFFENSIVE = new Set(["capO", "scramble", "vGuard"]), SAFE = new Set(["flak", "vFlak", "mFlak", "vRecon"]);           // 46.24
  const DIVE = new Set(["de|Ju. 87B", "de|Ju. 87D", "cw|Skua Mk. II"]);
  /** What enemy planes can be doing. */
  const FOE_JOBS = { capO: "Offensive CAP, or scrambled", capD: "Defensive CAP, or escort", bomb: "Bombing", strafe: "Strafing", flak: "Flak suppression", recon: "Reconnaissance", lift: "Transport" };
  const newWar = () => ({ place: "", night: false, skip: {}, foe: [], free: false, weStart: false, theyStart: false, init: "", pair: {}, aim: {}, roll: {}, second: {}, hold: {}, jet: {}, turn: {}, seek: {}, mend: {}, aa: { heavy: "", light: "", ship: "", other: "" }, fire: {}, fd: {}, fb: {}, hit: {}, back: {}, guns: {}, gunsAt: {}, sup: "", extra: "", heavy: "", ud: {}, ub: {}, uhit: {}, uback: {}, bail: {} });
  const newFoe = () => ({ t: "", row: 0, n: "", job: "capO", crew: "", dry: false, m: 1 });
  /** How many of n planes a form value stands for: true is all, blank is none. */
  const part = (v, n) => (v === true ? n : Math.max(0, Math.min(n, Math.floor(Number(v)) || 0))), teamOf = (f) => Math.max(1, Math.floor(+f.m) || 1);

  /* ---------- one plane against another (45.21, 45.4, 45.5) ---------- */
  const rate = (p) => p.tac + (p.pilot || 0) + (p.form || 0), agile = (d) => A.agile.find((x) => x[0] == null || Math.abs(d) <= x[0])[1];
  /** a fires at b: the final differential, the highest roll that kills, and the chance. No guns, no shot (45.17). */
  function shotAt(a, b) {
    const m = a.man - b.man, diff = rate(a) - rate(b) + Math.sign(m) * agile(m), max = a.guns ? A.kill.find((x) => x[0] == null || diff <= x[0])[1] : 0; return { diff, max, p: R36.filter((r) => r <= max).length / 36 };
  }
  /** Formation: 1 for 6 to 17 bombers on a mission, 2 for 18 or more. None at night or for dive bombers, transports and planes with a pilot. */
  const inForm = (t) => !(E.planeOf(t).pilot) && !DIVE.has(t), formOf = (n, night) => (night || n < 6 ? 0 : n < 18 ? 1 : 2);
  /** The chart row a plane fights on once its tanks or bombs are dropped (45.7). */
  const cleanRow = (t, i) => { const rows = E.planeOf(t).rows, r = rows[i] || {}; if (!r.tanks && !r.bomb) return i; const k = rows.findIndex((x) => x.init && !x.tanks && !x.bomb); return k < 0 ? i : k; };
  /** Fires at only one of several attackers: fighters, and dive bombers (45.21, 45.34). A fighter-bomber with its bombs aboard, or on a row in parentheses, is `soft`: it fights as a bomber does (41.16). */
  const oneShot = (p) => (p.fighter && !p.soft) || DIVE.has(p.t);

  /* ---------- who is there ---------- */
  const placeOf = (x) => { const t = String(x || "").trim(), k = Object.keys(A.off).find((y) => y.toLowerCase() === t.toLowerCase()); return k || (/^lane:/.test(t) || t === "Malta" ? t : normHex(t.split(" ")[0])); };
  const isPlace = (k) => k === "Malta" || !!A.off[k] || validHex(k) || REF.sea.lanes.some((l) => `lane:${l.id}` === k);
  /** Our missions that could be in this fight: day or night alike. `here` when it is over their target, or an adjacent hex for offensive CAP of three or more by day (40.23). */
  function flightsAt(g, o) {
    const at = placeOf(o.place), up = (f) => sum(E.crewsOf(g, f.id).filter((x) => !x.l.back), (x) => x.l.n), zone = (to) => sum(E.air(g).out.filter((f) => f.what === "capO" && !f.night && f.to === to), up);
    return E.air(g).out.filter((f) => f.what !== "vRecon" && !!f.night === !!o.night && !!at).map((f) => {
      const crew = E.crewsOf(g, f.id).filter((x) => !x.l.back), n = sum(crew, (x) => x.l.n), near = f.what === "capO" && !f.night && n > 0 && validHex(f.to) && validHex(at) && E.skyDist(f.to, at) <= 1 && zone(f.to) >= 3, here = f.to === at || near;
      return { f, crew, n, here, near: near && f.to !== at, m: M[f.what], cap: CAP.has(f.what), on: n > 0 && (here ? !o.skip[f.id] : !!o.skip[`+${f.id}`]) };
    }).filter((x) => x.n || x.here);
  }
  /** Must these fighters roll before they meet the enemy? Scrambled ones, and all CAP at night but the escort of our own night mission (40.34, 41.47). */
  const mustSeek = (g, f) => f.what === "scramble" || (!!f.night && CAP.has(f.what) && (OFFENSIVE.has(f.what) || !E.air(g).out.some((x) => x.night && x.to === f.to && !CAP.has(x.what) && E.crewsOf(g, x.id).some((y) => !y.l.back))));
  /** Those that have not rolled yet. */
  function seekers(g) {
    return E.air(g).out.filter((f) => mustSeek(g, f)).flatMap((f) => { const by = new Map(); for (const x of E.crewsOf(g, f.id)) if (!x.l.back && !x.l.met) { if (!by.has(x.l.by || x.s.id)) by.set(x.l.by || x.s.id, []); by.get(x.l.by || x.s.id).push(x); }
      return [...by].map(([sq, list]) => { const nf = list.every((x) => { const r = E.planeOf(x.l.t).rows[x.l.row || 0]; return r.can.F >= 2 || r.can.S >= 2; }), far = Math.max(...list.map((x) => (f.far || {})[x.l.home || x.l.at] == null ? (E.airDist(x.l.home || x.l.at, f.to) || { n: 99 }).n : f.far[x.l.home || x.l.at])), row = A.scramble.find((x) => far <= x[0]);
        return { f, sq, list, key: `${f.id}.${sq}`, name: (E.air(g).sq[sq] || list[0].s).name, n: sum(list, (x) => x.l.n), far, take: f.what === "scramble" ? (row ? row[1] - (f.night ? 2 : 0) : 0) : null, find: f.night ? (nf ? 3 : 1) : null }; }); });
  }
  /** o.seek: {"flight.squadron.take": die, "….find": die}. */
  function seek(game, o) {
    const [issues, add] = E.issueList(), todo = seekers(game), got = []; let open = 0; if (!todo.length) add("stop", "No fighters are waiting to find the enemy.");
    for (const x of todo) { const a = Number(o.seek[`${x.key}.take`]), b = Number(o.seek[`${x.key}.find`]); let ok = null; if (x.take != null) ok = x.take < 1 ? false : isD6(a) ? a <= x.take : null; if (ok !== false && x.find != null) ok = ok === null && x.take != null ? null : isD6(b) ? b <= x.find : null; x.ok = ok; if (ok === null) open++; else got.push(x); }
    if (todo.length && !got.length) add("stop", "Roll one die for each squadron.", "40.34"); else if (open) add("note", `${some(open, "squadron")} not rolled for yet.`);
    return E.action(game, "Do the fighters get there", issues, (n, lines) => { const a = K.airRef(n); for (const x of got) for (const y of x.list) a.sq[y.s.id].lots[y.i][x.ok ? "met" : "back"] = true; for (const x of got) lines.push(`${x.name}: ${x.ok ? "in contact" : "go home without finding the enemy"}`); for (const s of new Set(got.flatMap((x) => x.list.map((y) => y.s.id)))) K.tidy(a.sq[s]); }, { todo });
  }
  /** Every plane in the fight, one entry each. */
  function roster(g, o) {
    const night = !!o.night, us = [], them = [], flights = flightsAt(g, o), men = E.air(g).pilots;
    for (const x of flights.filter((y) => y.on)) {
      const bombs = x.m.load ? sum(x.crew.filter((y) => inForm(y.l.t)), (y) => y.l.n) : 0, form = formOf(bombs, night), left = men.filter((p) => p.out === x.f.id && !p.back), search = mustSeek(g, x.f);
      for (const y of x.crew) {
        if (search && !y.l.met) continue;
        const p = E.planeOf(y.l.t), fighter = !!p.pilot, dropping = y.l.jet ? 0 : part(o.jet[y.key], y.l.n);
        for (let k = 0; k < y.l.n; k++) { const drop = k < dropping, jet = !!y.l.jet || drop, r = p.rows[jet ? cleanRow(y.l.t, y.l.row || 0) : y.l.row || 0] || {}, at = left.findIndex((q) => fighter && q.sq === (y.l.by || y.s.id) && (!q.t || q.t === y.l.t)), man = at < 0 ? null : left.splice(at, 1)[0]; us.push({ id: `u${us.length}`, side: "us", t: y.l.t, name: p.name, unit: y.s.name, lot: y.key, sq: y.s.id, i: y.i, flight: x.f.id, what: x.f.what, cap: x.cap && !!r.init, must: OFFENSIVE.has(x.f.what), fighter, drop, soft: !fighter || !r.init || !!(x.m.load && y.l.with && !jet), tac: r.tac || 0, man: E.maneuverOf(y.l.t, r, night), pilot: man ? man.r : 0, who: man, guns: y.l.armed == null ? !!y.l.gun : !!y.l.armed, form: x.m.load && inForm(y.l.t) ? form : 0 }); }
      }
    }
    const bombs = (m) => sum(o.foe.filter((f) => f.t && f.job === "bomb" && teamOf(f) === m && inForm(f.t)), (f) => Math.max(0, Math.floor(+f.n || 0))), lane = /^lane:/.test(placeOf(o.place));
    o.foe.forEach((f, j) => { const p = E.planeOf(f.t), r = p.rows[+f.row || 0]; if (!f.t || !r || (lane && f.job === "recon")) return; const form = formOf(bombs(teamOf(f)), night), crew = String(f.crew || "").split(/[^0-9]+/).filter(Boolean).map(Number).filter((x) => x <= (rulesOf(g).aces === "yes" ? 40 : 6)); for (let k = 0; k < Math.min(200, Math.floor(+f.n || 0)); k++) them.push({ id: `${j}.${k}`, side: "them", t: f.t, name: p.name, unit: "Enemy", j, job: f.job, team: teamOf(f), cap: /^cap/.test(f.job) && !!r.init, must: f.job === "capO", fighter: !!p.pilot, soft: !p.pilot || !r.init || (f.job === "bomb" && !!r.bomb), tac: r.tac, man: E.maneuverOf(f.t, r, night), pilot: p.pilot ? crew[k] || 0 : 0, guns: !f.dry, form: f.job === "bomb" && inForm(f.t) ? form : 0 }); });
    return { us, them, flights };
  }

  /* ---------- air-to-air (45) ---------- */
  /** Work one target and its attackers through in the order of fire. Fills `steps`; `alive` holds the chance each plane is still flying. */
  function duel(wave, d, list, o, alive, first, steps) {
    const fire = (a, b) => { if (!a.guns) return; const id = `${wave}:${a.id}>${b.id}`, s = shotAt(a, b), can = alive[a.id] * alive[b.id], roll = Number(o.roll[id]), x = { id, wave, a, b, ...s, can }; if (can <= 0) x.skip = true; else if (!s.max) x.none = true; else if (isD66(roll)) { x.roll = roll; x.hit = roll <= s.max; if (x.hit) alive[b.id] = 0; } else { x.open = true; alive[b.id] -= can * s.p; } steps.push(x); };
    if (list.length === 1 && !d.soft) { const a = list[0], s = shotAt(d, a).diff, dFirst = s < 0 || (s === 0 && (d.pilot > a.pilot || (d.pilot === a.pilot && first === d.side))); if (dFirst) { fire(d, a); fire(a, d); } else { fire(a, d); fire(d, a); } return; }
    if (oneShot(d)) { const pick = list.find((a) => a.id === o.aim[`${wave}:${d.id}`]) || [...list].sort((x, y) => shotAt(d, y).p - shotAt(d, x).p)[0]; fire(d, pick); } else for (const a of list) fire(d, a);
    for (const a of list) fire(a, d);
  }
  const best = (l) => [...l].sort((x, y) => rate(y) - rate(x) || y.man - x.man);
  /** The whole fight as it stands: who attacks, both waves, and what is still to roll. */
  function dogfight(g, o) {
    const [issues, add] = E.issueList(), { us, them, flights } = roster(g, o), at = placeOf(o.place), r = { us, them, flights, at, steps: [], pairs: [], seconds: [], chases: [], open: 0, lost: { us: [], them: [] }, expect: { us: 0, them: 0 } }, alive = {}; for (const p of [...us, ...them]) alive[p.id] = 1; r.alive = alive;
    const ours = us.filter((p) => p.cap), foes = them.filter((p) => p.cap); r.ours = ours.length; r.foes = foes.length;
    if (!isPlace(at)) add("stop", "Enter where the fight is."); if (!us.length) add("stop", "None of our planes are there."); if (!them.length) add("stop", "Enter the enemy planes.");
    if (seekers(g).some((x) => flights.some((y) => y.on && y.f.id === x.f.id))) add("cost", "Some fighters have not rolled to find the enemy, and are left out.", "40.34, 41.47");
    for (const x of flights.filter((y) => y.on)) {
      const escort = x.f.what === "capD" && !x.here && flights.some((y) => y.on && !y.here && !y.cap && y.f.to === x.f.to);
      if (escort) add("note", `They escort the mission to ${E.airPlace(x.f.to)}, which is caught on the way.`, "40.22, 40.27"); else if (!x.here && x.cap) add("illegal", `${M[x.f.what].name} at ${E.airPlace(x.f.to)} may not fight here.${x.f.what === "capO" ? " It covers the hexes next to its own only by day, and with three or more fighters." : ""}`, x.f.what === "capO" ? "40.23, 40.93" : "40.26"); else if (!x.here) add("note", `The mission to ${E.airPlace(x.f.to)} is caught on the way. Its path must cross this hex.`, "40.27"); if (!x.here && !x.cap && o.night) add("illegal", "Planes on night missions may not be caught on their way.", "39.44, 41.46");
      const was = (x.f.fought || []); if (was.includes(at)) add("cost", `${M[x.f.what].name}: already fought here this stage.`, "40.27"); else if (was.length && OFFENSIVE.has(x.f.what)) add("illegal", "Fighters on offensive CAP may intercept one mission in a stage.", "40.27"); if (x.f.flak) add("cost", "Flak has already fired at some of them. Air combat comes first.", "45.13");
    }
    if (o.foe.some((f) => f.t && /^cap/.test(f.job) && !(E.planeOf(f.t).rows[+f.row || 0] || {}).init)) add("illegal", "Only planes whose TacAir is not in parentheses may fly CAP.", "45.12");
    if (/^lane:/.test(at) && o.foe.some((f) => f.t && f.job === "recon")) add("note", "Planes looking for convoys may not be attacked, and are left out.", "41.65");
    if (o.night && them.some((p) => p.cap)) add("note", "At night each enemy squadron must first roll to find ours: 1, or 1 to 3 for night fighters. Enter only those that did.", "41.47");
    if (!us.length || !them.length) return { ...r, issues };
    if (!ours.length && !foes.length) { add("stop", "Neither side has fighters on CAP, so there is no air combat.", "45.12"); return { ...r, issues }; }
    r.must = ours.some((p) => p.must) || foes.some((p) => p.must); if (!r.must && !o.weStart && !o.theyStart) add("stop", "Neither side must fight. If neither wants to, every mission in the hex is cancelled and goes home. Otherwise mark who does.", "45.14");
    /* the attacker (45.16) */
    let init = o.init; if (!init) { const gd = E.guideOf(g), d = gd.dice, t = E.initiative(g.gt, gd), c = t.cw + +d.cw, a = t.ax + +d.ax; if (d.cw && d.ax && c !== a) init = (c > a) === (g.side === "cw") ? "us" : "them"; }
    r.tie = ours.length === foes.length; r.att = ours.length > foes.length ? "us" : ours.length < foes.length ? "them" : init; if (r.tie && !init) { add("stop", "Both sides have the same number of fighters. Choose who has the initiative.", "45.16"); return { ...r, issues }; }
    const A1 = best(r.att === "us" ? ours : foes), D1 = best(r.att === "us" ? foes : ours);
    if (D1.length) {
      const on = new Map(D1.map((d) => [d.id, []])); A1.forEach((a, i) => { const k = o.pair[a.id], to = k === "-" ? null : on.has(k) ? k : D1[i % D1.length].id; r.pairs.push({ a, to }); if (to) on.get(to).push(a); });
      const bare = D1.filter((d) => !on.get(d.id).length); if (bare.length) add("illegal", `Every defending fighter must be attacked. ${some(bare.length, "is", "are")} not.`, "45.23");
      r.first = D1.map((d) => ({ d, list: on.get(d.id) })); for (const x of r.first) if (x.list.length) duel(1, x.d, x.list, o, alive, r.att, r.steps);
    }
    r.defenders = D1; r.open1 = r.steps.filter((x) => x.open).length;
    /* the second round (45.31 to 45.34). Without defensive CAP a side's other planes are not screened, and the limit of 45.32 does not protect them (45.15). */
    const mine = sum(ours, (p) => alive[p.id]), hers = sum(foes, (p) => alive[p.id]); r.left = { us: mine, them: hers };
    if (r.open1) r.later = true;
    else for (const side of ["us", "them"]) {
      const own = side === "us" ? ours : foes, other = side === "us" ? foes : ours, prey = (side === "us" ? them : us).filter((p) => !p.cap), pool = best(own.filter((p) => alive[p.id])), screened = other.some((p) => !p.must), limit = screened ? Math.max(0, side === "us" ? mine - hers : hers - mine) : pool.length;
      if (!pool.length || !prey.length || limit < 1) continue;
      const forced = pool.some((p) => p.must) && !other.length, c = { side, pool, prey, forced, limit, screened, seconds: [], next: [] }; r.chases.push(c); if (!screened && other.length) add("note", `${side === "us" ? "The enemy's" : "Our"} other planes have no defensive CAP here, so every surviving fighter may attack them.`, "45.15");
      if ((o.hold === true || (o.hold || {})[side]) && !forced) continue;
      const on = new Map(prey.map((d) => [d.id, []])), named = pool.some((x) => o.second[x.id]); let used = 0;
      pool.forEach((x, i) => { const k = o.second[x.id], to = k === "-" ? null : on.has(k) ? k : named ? null : i < limit ? prey[i % prey.length].id : null; c.seconds.push({ a: x, to }); if (to) { on.get(to).push(x); used++; } });
      if (used > limit) add("illegal", `${fmt(used)} fighters attack in the second round. Only the ${fmt(limit)} above the ${side === "us" ? "enemy's" : "other side's"} number may.`, "45.32"); if (forced && !used) add("illegal", "Fighters on offensive CAP must attack when only other planes are there.", "45.31"); if (!forced) add("note", `The second round is optional${side === "us" ? " for us" : " for the enemy"}.`, "45.31");
      c.next = prey.map((d) => ({ d, list: on.get(d.id) })).filter((x) => x.list.length); for (const x of c.next) duel(2, x.d, x.list, o, alive, side, r.steps); r.seconds.push(...c.seconds);
    }
    r.open = r.steps.filter((x) => x.open).length; r.done = !r.open && !issues.some((i) => i.level === "stop");
    for (const p of us) { r.expect.us += 1 - alive[p.id]; if (!alive[p.id]) r.lost.us.push(p); } for (const p of them) { r.expect.them += 1 - alive[p.id]; if (!alive[p.id]) r.lost.them.push(p); }
    if (us.some((p) => p.cap && !p.guns)) add("cost", "Some of our fighters have no ammunition and cannot fire.", "45.17"); return { ...r, issues };
  }

  /* ---------- losses ---------- */
  /** Take planes out of the air. `dead`: roster entries. Fighters may still turn up again (45.63), so they wait for a die roll. */
  function shootDown(n, dead, lines, why) {
    const a = K.airRef(n), lots = new Map(); a.shot = [...(a.shot || [])];
    for (const p of dead) { const l = a.sq[p.sq].lots[p.i]; if (!lots.has(l)) lots.set(l, []); lots.get(l).push(p); }
    for (const [l, list] of lots) {
      const p0 = list[0], q = a.sq[p0.sq], fl = a.out.find((x) => x.id === p0.flight), raid = E.isMaltaRaid(n, fl), by = a.sq[l.by] || q; if (l.used === stageKey(n)) by.gone = { at: stageKey(n), n: ((by.gone || {}).at === stageKey(n) ? by.gone.n : 0) + list.length, from: l.home || l.at };
      if (!raid && E.planeOf(l.t).pilot) for (const p of list) { const man = p.who && a.pilots.find((x) => x.id === p.who.id); if (man) a.pilots = a.pilots.filter((x) => x !== man); a.shot.push({ id: ++n.seq, t: l.t, row: l.row || 0, ...(l.as ? { as: l.as } : {}), sq: q.id, at: l.at, kind: fl ? fl.kind : "t", o: E.ordOf(n), ...(man ? { man: { ...man, out: null, back: undefined } } : {}) }); }
      lines.push(`${q.name}: ${fmt(list.length)} ${E.planeOf(l.t).name} ${why}${list.some((p) => p.who) ? `, with ${list.filter((p) => p.who).map((p) => E.pilotName(p.who)).join(" and ")}` : ""}`); if (raid) E.raidLoss(n, q, l, list.length, list.map((p) => p.who && a.pilots.find((x) => x.id === p.who.id))); else l.n -= list.length;
    }
  }
  const settle = (n, ids) => { const a = K.airRef(n); for (const id of new Set(ids)) if (a.sq[id]) { K.tidy(a.sq[id]); K.drop(a, a.sq[id]); } };
  const tally = (list) => { const m = new Map(); for (const p of list) m.set(p.name, (m.get(p.name) || 0) + 1); return [...m].map(([k, n]) => `${fmt(n)} ${k}`).join(", "); };
  /** Your own aces (40.18): one rating for each five planes shot down. A pilot goes on the books with his first. Returns the lost planes, with those who flew them. */
  function creditKills(n, r, lines) {
    if (rulesOf(n).aces !== "yes") return r.lost.us; const a = K.airRef(n), men = {};
    for (const x of r.steps.filter((y) => y.hit && y.a.side === "us" && y.a.fighter)) {
      const p = x.a, l = a.sq[p.sq].lots[p.i]; let man = men[p.id] || (p.who && a.pilots.find((y) => y.id === p.who.id)); if (!man) { man = { id: ++n.seq, r: 0, nat: E.planeOf(p.t).nat, sq: a.sq[l.by] ? l.by : p.sq, ready: 0, t: p.t, out: p.flight, ...(l.used ? { used: l.used } : {}), kills: 0 }; a.pilots.push(man); }
      men[p.id] = man; man.kills = (man.kills || 0) + 1; if (man.kills % 5 === 0) { man.r++; lines.push(`${E.pilotName(man)} gains a rating`); }
    }
    return r.lost.us.map((p) => (men[p.id] ? { ...p, who: men[p.id] } : p));
  }
  /** Record both waves. The returned action carries `foe`, the enemy rows with their losses taken off. */
  function fightAir(game, o) {
    const r = dogfight(game, o), [issues, add] = E.issueList(); issues.push(...r.issues); if (r.open) add("stop", `${some(r.open, "shot")} still to roll.`, "45.5");
    const foe = o.foe.map((f, j) => ({ ...f, n: Math.max(0, (Math.floor(+f.n) || 0) - r.lost.them.filter((p) => p.j === j).length), crew: crewLeft(f, r.them.filter((p) => p.j === j), r.lost.them) }));
    return E.action(game, `Air combat${isPlace(r.at) ? ` over ${E.airPlace(r.at)}` : ""}${o.night ? " at night" : ""}`, issues, (n, lines) => {
      const a = K.airRef(n), fired = new Set(r.steps.filter((x) => x.roll && x.a.side === "us").map((x) => x.a.lot)), sqs = r.us.map((p) => p.sq); lines.push(`We lost ${r.lost.us.length ? tally(r.lost.us) : "nothing"}. The enemy lost ${r.lost.them.length ? tally(r.lost.them) : "nothing"}`);
      if (rulesOf(n).airArm === "fight") for (const p of r.us) if (fired.has(p.lot)) a.sq[p.sq].lots[p.i].gun = false;                                       // before losses are taken: they may be given back (44.28)
      shootDown(n, creditKills(n, r, lines), lines, "shot down"); for (const x of r.flights.filter((y) => y.on)) { const f = a.out.find((y) => y.id === x.f.id); f.fought = [...(f.fought || []), r.at]; }
      const seen = new Set(); for (const p of r.us) { if (seen.has(p.lot)) continue; seen.add(p.lot); const l = a.sq[p.sq].lots[p.i]; const left = r.us.filter((x) => x.lot === p.lot && x.drop && !r.lost.us.includes(x)).length; if (left) dropLoad(K.split(a.sq[p.sq], p.i, left)); } settle(n, sqs);
    }, { r, foe });
  }
  const crewLeft = (f, all, lost) => (!all.length ? f.crew : all.filter((p) => p.pilot && !lost.includes(p)).map((p) => p.pilot).join(", "));
  /** Tanks or bombs are gone: the plane fights better, but reaches no farther than its short range (45.7). */
  function dropLoad(l) { const r = E.planeOf(l.t).rows[l.row || 0] || {}; if (r.bomb) l.with = ""; if (r.tanks) l.short = true; l.jet = true; }

  /** A pilot whose plane turned back is not in later fights. Cleared on landing. */
  const sendHome = (a, planes) => { for (const p of planes) { const man = p.who && a.pilots.find((x) => x.id === p.who.id); if (man) man.back = true; } };

  /* ---------- turning back (39.3, 45.14) ---------- */
  /** o.turn: {lotKey: how many, or true}. Rated pilots go home last. o.free: neither side wants to fight, so everyone goes home. */
  function turnBack(game, o) {
    const [issues, add] = E.issueList(), r = dogfight(game, { ...o, roll: {} }), at = r.at, on = r.flights.filter((x) => x.on), list = on.flatMap((x) => x.crew.map((y) => ({ ...y, f: x.f, m: x.m, cap: x.cap, go: o.free ? y.l.n : part(o.turn[y.key], y.l.n) }))).filter((y) => y.go), going = new Set(list.flatMap((y) => r.us.filter((p) => p.lot === y.key).slice(-y.go).map((p) => p.id))), foes = r.them.filter((p) => p.cap), top = foes.length ? Math.max(...foes.map((p) => p.man)) : null, screen = r.us.filter((p) => p.cap && !going.has(p.id)).length;
    if (!list.length) add("stop", "Choose who turns back."); if (o.free && r.must) add("illegal", "Fighters on offensive CAP must fight, so nobody may simply go home.", "45.14");
    if (!o.free) for (const y of list) {
      const p = E.planeOf(y.l.t), man = E.maneuverOf(y.l.t, p.rows[y.l.row || 0], !!o.night); if ((y.f.fought || []).length) add("illegal", `${y.s.name}: no mission is aborted after it has fought.`, "39.31");
      if (OFFENSIVE.has(y.f.what) && r.them.length) add("illegal", `${y.s.name}: offensive CAP may not avoid combat.`, "40.26"); else if (top == null) continue;
      else if (p.pilot) { if (man - top < -10) add("illegal", `${y.s.name}, ${p.name}: maneuver ${fmt(man)} against ${fmt(top)}. It may be at most 10 lower.`, "39.35"); }
      else if (screen < 0.25 * foes.length && man <= top) add("illegal", `${y.s.name}, ${p.name}: ${some(screen, "fighter")} to screen them, ${fmt(Math.ceil(foes.length / 4))} needed against ${fmt(foes.length)}.`, "39.36, 39.37");
    }
    return E.action(game, `Turned back${at && isPlace(at) ? ` at ${E.airPlace(at)}` : ""}`, issues, (n, lines) => { const a = K.airRef(n); sendHome(a, r.us.filter((p) => going.has(p.id))); for (const y of list) { K.split(a.sq[y.s.id], y.i, y.go).back = true; lines.push(`${y.s.name}: ${fmt(y.go)} ${E.planeOf(y.l.t).name}, ${y.m.name.toLowerCase()}`); } lines.push("Their fuel and bombs are used up (39.33)"); settle(n, list.map((y) => y.s.id)); }, { list });
  }

  /* ---------- flak (46) ---------- */
  /** Which section a plane is fired at in: "e" strafing and dive bombing, "c" CAP, "o" other missions, null when flak may not fire (46.24, 46.26). */
  const sectOf = (what, t, load) => (SAFE.has(what) ? null : CAP.has(what) || /^cap/.test(what) ? "c" : /^s[A-Z]/.test(what) || what === "strafe" || what === "mGuns" || ((load || what === "bomb") && DIVE.has(t)) ? "e" : "o");
  /** Column for so many points: base column, one right for each full 12 bombers and transports after the first 12, one left at night (41.48, note to 46.3). -1 is no effect. */
  function flakColumn(points, section, bombers, night) {
    const base = A.flak[section === "o" ? "down" : "fight"].reduce((b, c, i) => (points >= c[0] ? i : b), -1); if (base < 0) return { base, col: -1, dense: 0 }; const dense = section === "o" ? Math.max(0, Math.floor(bombers / 12) - 1) : 0; return { base, dense, col: Math.min(9, base + dense - (night ? 1 : 0)) };
  }
  const readFlak = (kind, col, roll) => A.flak[kind][col][1].find((x) => roll >= x[0] && roll <= x[1])[2];
  const meanFlak = (kind, col) => (col < 0 ? 0 : sum(R36, (r) => readFlak(kind, col, r)) / 36);
  /** Fire at one target group, given its planes, points and dice. */
  function salvo(g, planes, points, night, d, b) {
    const bombers = planes.filter((p) => !p.fighter).length, x = { ...g, planes, points, bombers, ...flakColumn(points, g.sect, bombers, night) }, two = g.sect === "o"; x.meanDown = Math.min(planes.length, meanFlak(two ? "down" : "fight", x.col)); x.meanBack = two ? meanFlak("back", x.col) : 0;
    x.need = x.col >= 0 && planes.length > 0; x.d = Number(d); x.b = Number(b); x.open = x.need && (!isD66(x.d) || (two && !isD66(x.b))); if (x.need && isD66(x.d)) x.down = Math.min(planes.length, readFlak(two ? "down" : "fight", x.col, x.d)); if (two && x.need && isD66(x.b) && x.down != null) x.turn = Math.min(planes.length - x.down, readFlak("back", x.col, x.b)); return x;
  }
  const groupsOf = (list, name) => { const m = new Map(); for (const [p, sect, key] of list) { if (!sect) continue; const k = sect === "o" ? key : sect; if (!m.has(k)) m.set(k, { key: k, sect, name: sect === "c" ? "Fighters on CAP" : sect === "e" ? "Strafing and dive-bombing planes" : name(p), planes: [] }); m.get(k).planes.push(p); } return [...m.values()]; };
  /** The enemy's flak against our planes. o.aa: Flak Points {heavy, light, ship, other}. */
  function flakOnUs(game, o) {
    const [issues, add] = E.issueList(), at = placeOf(o.place), ros = roster(game, o), on = ros.flights.filter((x) => x.on && x.f.to === at), n = (k) => Math.max(0, Math.floor(Number(o.aa[k]) || 0)), box = A.boxFlak[at] || 0; if (!isPlace(at)) add("stop", "Enter where they are.");
    const hush = Math.floor(sum(on.filter((x) => /^(flak|vFlak|mFlak)$/.test(x.f.what)), (x) => sum(x.crew, (y) => (y.l.armed ? y.l.n : 0))) / 3), light = n("light") + n("ship"), cut = Math.min(hush, light), full = n("heavy") + light - cut + box, extra = n("other");
    const ids = new Set(on.map((x) => x.f.id)), groups = groupsOf(ros.us.filter((p) => ids.has(p.flight)).map((p) => [p, sectOf(p.what, p.t, M[p.what].load), `f${p.flight}`]), (p) => M[p.what].name).map((x) => salvo(x, x.planes, full + (x.sect === "e" ? extra : 0), !!o.night, o.fd[x.key], o.fb[x.key]));
    if (!groups.length) add("stop", on.length ? "Flak may not fire at these missions." : "None of our planes are over their target here.", on.length ? "46.24" : "46.21"); else if (!full && !extra && !cut) add("stop", "Enter the enemy's Flak Points.", "46.0");
    if (on.some((x) => x.f.flak)) add("cost", "Flak has already fired at some of these missions.", "46.23"); if (hush > light && hush) add("note", `${fmt(hush)} Flak Points could be suppressed, but only light guns and ships can be.`, "40.74");
    let open = 0; const dead = [], back = []; for (const x of groups) { if (x.open) { open++; continue; } if (!x.need) { x.down = 0; x.turn = 0; continue; } const byId = new Map(x.planes.map((p) => [p.id, p])); x.hit = (o.hit[x.key] || []).filter((id) => byId.has(id)); x.sent = (o.back[x.key] || []).filter((id) => byId.has(id) && !x.hit.includes(id)); if (x.hit.length !== x.down || x.sent.length !== (x.turn || 0)) { x.pick = true; add("stop", `${x.name}: choose the planes at random.`, "46.0"); } dead.push(...x.hit.map((id) => byId.get(id))); back.push(...x.sent.map((id) => byId.get(id))); }
    if (open && groups.length) add("stop", `${some(open, "target group")} still to roll for.`, "46.3");
    return E.action(game, `Flak${isPlace(at) ? ` over ${E.airPlace(at)}` : ""}${o.night ? " at night" : ""}`, issues, (m, lines) => {
      const a = K.airRef(m); lines.push(`${fmt(full)} Flak Points${extra ? `, and ${fmt(extra)} against strafing and dive bombing` : ""}${cut ? `, after ${fmt(cut)} suppressed` : ""}`); for (const x of on) a.out.find((y) => y.id === x.f.id).flak = true; K.spendGuns(m, on.filter((x) => /^(flak|vFlak|mFlak)$/.test(x.f.what)).flatMap((x) => x.crew));
      sendHome(a, back); const cutOff = new Map(); for (const p of back) { const l = a.sq[p.sq].lots[p.i]; cutOff.set(l, [...(cutOff.get(l) || []), p]); } shootDown(m, dead, lines, "shot down by flak"); for (const [l, ps] of cutOff) { const q = a.sq[ps[0].sq], x = K.split(q, q.lots.indexOf(l), ps.length); x.back = true; lines.push(`${q.name}: ${fmt(ps.length)} ${E.planeOf(l.t).name} forced to turn back`); } if (!dead.length && !back.length) lines.push("No planes hit"); settle(m, ros.us.map((p) => p.sq));
    }, { groups, full, extra, cut, hush, box, on });
  }
  /** Our units in a hex that can fire at planes: { id, name, toe, aa, only }. `only`: at strafing and dive-bombing planes (46.16, 46.22). */
  function ourGuns(g, hex) {
    if (!validHex(hex)) return []; const rules = rulesOf(g); return E.unitsIn(g, hex).filter((u) => !u.rp).flatMap((u) => u.groups.map((x, i) => { const key = x.w || u.code, r = key ? E.ratingsOf(key, g.gt, rules, true) : null; if (!x.toe || !r || !r.aa) return null; const cls = x.w ? REF.weapons[x.w].cat : REF.codes[u.code].cls; return { id: `${u.id}.${i}`, u, name: `${u.name}${x.w ? `, ${REF.weapons[x.w].name}` : ""}`, toe: x.toe, aa: r.aa, light: cls === "anti_air" && !/heavy/i.test(x.w || ""), only: ["tank", "infantry", "recce"].includes(cls) }; })).filter(Boolean);
  }
  /** Our flak against the enemy planes typed in. o.guns {id: TOE held back}, o.gunsAt {group: false}, o.sup enemy fighters on suppression, o.extra light guns and ships, and o.heavy heavy guns, not on our books. */
  function flakOnThem(game, o) {
    const [issues, add] = E.issueList(), at = placeOf(o.place), guns = ourGuns(game, at).map((x) => ({ ...x, used: Math.max(0, Math.min(x.toe, x.toe - (Math.floor(Number(o.guns[x.id])) || 0))) })), them = roster(game, o).them, sup = Math.floor((o.sup === "" || o.sup == null ? them.filter((p) => p.job === "flak" && p.guns).length : Math.max(0, +o.sup || 0)) / 3);
    const ships = E.shipGuns(game, at), deck = sum(ships, (x) => x.aaNow), more = (k) => Math.max(0, Math.floor(+o[k] || 0)), box = game.side === "ax" ? A.boxFlak[at] || 0 : 0, post = isPlace(at) ? E.flakThere(game, at) : 0, soft = /^lane:/.test(at) || rulesOf(game).maltaAa !== "heavy", lightPts = sum(guns.filter((x) => x.light), (x) => x.used * x.aa) + deck + more("extra") + (soft ? post : 0), cut = Math.min(sup, lightPts), full = sum(guns.filter((x) => !x.only), (x) => x.used * x.aa) - cut + deck + more("extra") + more("heavy") + post + box, bases = [false, true].filter((b) => { const f = isPlace(at) && at !== "Malta" && !/^lane:/.test(at) ? E.airField(game, at, b) : null; return f && f.level > 0; }).length, only = sum(guns.filter((x) => x.only), (x) => x.used * x.aa) + bases;             // 36.18
    const groups = groupsOf(them.map((p) => [p, sectOf(p.job, p.t), `b${p.job}${p.team}`]), (p) => `${FOE_JOBS[p.job]}${them.some((q) => q.job === p.job && q.team !== p.team) ? `, mission ${p.team}` : ""}`).map((x) => ({ ...salvo(x, x.planes, full + (x.sect === "e" ? only : 0), !!o.night, o.ud[x.key], o.ub[x.key]), on: o.gunsAt[x.key] !== false })), at1 = groups.filter((x) => x.on && x.need);
    const heavyToe = sum(guns.filter((x) => !x.only), (x) => x.used), onlyToe = sum(guns.filter((x) => x.only), (x) => x.used), ammo = 2 * sum(at1, (x) => heavyToe + (x.sect === "e" ? onlyToe : 0));
    if (sup > lightPts) add("note", `${fmt(sup)} Flak Points could be suppressed, but only light guns and ships can be.`, "40.74"); if (!isPlace(at)) add("stop", "Enter the hex."); if (!them.length) add("stop", "Enter the enemy planes."); else if (!at1.length) add("stop", !full && !only ? "Nothing of ours there can fire at planes." : "Choose a target group.", "46.2");
    if (validHex(at) && ammo) { const got = have(game, at, "ammo") + sum(E.unitsIn(game, at), (u) => u.cargo.ammo || 0); if (got < ammo) add("illegal", `${E.airPlace(at)} needs ${fmt(ammo)} ammunition and has ${fmt(got)}.`, "46.14, 50.2"); }
    let open = 0; const dead = [], back = []; for (const x of at1) { if (x.open) { open++; continue; } const ids = new Set(x.planes.map((p) => p.id)); x.hit = (o.uhit[x.key] || []).filter((id) => ids.has(id)); x.sent = (o.uback[x.key] || []).filter((id) => ids.has(id) && !x.hit.includes(id)); if (x.hit.length !== x.down || x.sent.length !== (x.turn || 0)) { x.pick = true; add("stop", `${x.name}: choose the planes at random.`, "46.0"); } dead.push(...x.hit); back.push(...x.sent); } if (open) add("stop", `${some(open, "target group")} still to roll for.`, "46.3");
    const off = new Set([...dead, ...back]), gone = them.filter((p) => off.has(p.id)), foe = o.foe.map((f, j) => ({ ...f, n: Math.max(0, (Math.floor(+f.n) || 0) - gone.filter((p) => p.j === j).length), crew: crewLeft(f, them.filter((p) => p.j === j), gone) }));
    return E.action(game, `Our flak${isPlace(at) ? ` at ${E.airPlace(at)}` : ""}${o.night ? " at night" : ""}`, issues, (n, lines) => {
      if (ammo && validHex(at)) { const short = E.pay(n, at, E.unitsIn(n, at).map((u) => u.id), "ammo", ammo); lines.push(`${fmt(ammo - short)} ammunition used${short ? `, ${fmt(short)} short` : ""}`); } const D = them.filter((p) => dead.includes(p.id)), B = them.filter((p) => back.includes(p.id)); lines.push(`Shot down: ${D.length ? tally(D) : "none"}`); if (B.length) lines.push(`Turned back: ${tally(B)}`);
    }, { groups, guns, full, only, cut, ammo, foe, bases, post, ships, box });
  }

  /* ---------- planes and pilots shot down (45.6) ---------- */
  /** o.bail {id: die}. 1: plane and pilot return. 2: the pilot alone. A plane strafed on the ground can be repaired on 1 or 2 (45.62). */
  function bailOut(game, o) {
    const [issues, add] = E.issueList(), list = E.air(game).shot || [], got = list.filter((x) => isD6(Number(o.bail[x.id]))); if (!list.length) add("stop", "No planes are waiting for this roll."); else if (!got.length) add("stop", "Roll one die for each plane.", "45.6"); else if (got.length < list.length) add("note", `${some(list.length - got.length, "plane")} not rolled for yet.`);
    return E.action(game, got.every((x) => x.ground) ? `Looking over ${some(got.length, "strafed plane")}` : `Looking for ${some(got.length, "lost plane")}`, issues, (n, lines) => {
      const a = K.airRef(n); let gone = 0; a.shot = a.shot.filter((x) => !got.some((y) => y.id === x.id));
      for (const x of got) { const d = Number(o.bail[x.id]), s = a.sq[x.sq], name = E.planeOf(x.t).name, ok = d === 1 || (x.ground && d === 2); if (x.man && d <= 2) { a.pilots = [...a.pilots, { ...x.man, sq: s ? s.id : "", ready: Math.max(x.man.ready || 0, E.ordOf(n) + 3) }]; delete a.pilots[a.pilots.length - 1].out; } if (ok && s) { s.lots.push({ t: x.t, n: 1, row: x.row, at: x.at, ...(x.as ? { as: x.as } : {}), hurt: x.kind }); lines.push(x.ground ? `${s.name}: a ${name} at ${E.airPlace(x.at)} can be repaired` : `${s.name}: a ${name} limps back to ${E.airPlace(x.at)} and needs repair`); } else if (ok) lines.push(`A ${name} comes back, but its squadron is gone`); else gone++; if (x.man) lines.push(`${E.pilotName(x.man)} ${d <= 2 ? `is safe, and flies again from ${E.ordText(E.ordOf(n) + 3)}` : "is lost"}`); }
      if (gone) lines.push(`${some(gone, "plane")} lost for good`); settle(n, got.map((x) => x.sq));
    }, { list });
  }
  const limping = (g) => E.squads(g).flatMap((s) => s.lots.map((l, i) => ({ s, l, i }))).filter((x) => x.l.hurt);
  /** Repair planes that limped back to this base: 1 Fuel and 1 Stores each (45.62, 45.64). counts: {lotKey: how many}; where blank, as many as the supplies allow. */
  function mendPlanes(game, at, counts = {}) {
    const [issues, add] = E.issueList(), onMap = validHex(at), all = limping(game).filter((x) => x.l.at === at).map((x) => ({ ...x, key: K.lotKey(x.s, x.l) })), blank = (x) => counts[x.key] == null || counts[x.key] === "", set = sum(all.filter((x) => !blank(x)), (x) => part(counts[x.key], x.l.n)), can = onMap ? Math.floor(Math.min(have(game, at, "fuel"), have(game, at, "stores"))) : Infinity; let room = can - set; if (can < 1) room = Infinity;
    for (const x of all) { x.n = blank(x) ? Math.max(0, Math.min(x.l.n, room)) : part(counts[x.key], x.l.n); if (blank(x)) room -= x.n; }
    const list = all.filter((x) => x.n), n = sum(list, (x) => x.n), rest = sum(all, (x) => x.l.n) - n; if (!all.length) add("stop", "No planes there need repair."); else if (!n) add("stop", "Enter how many to repair.");
    if (n && onMap) { for (const k of ["fuel", "stores"]) if (have(game, at, k) < n) add("illegal", `${E.airPlace(at)} has ${fmt(have(game, at, k))} ${k}. ${fmt(n)} needed.`, "45.62"); } else if (n) add("note", "Bases off the map have the supplies.", "36.5"); if (n && rest) add("cost", `${some(rest, "damaged plane")} left unrepaired.`, "45.6");
    return E.action(game, `Repair ${some(n, "plane")} at ${E.airPlace(at)}`, issues, (m, lines) => { const a = K.airRef(m); for (const x of list) { const l = K.split(a.sq[x.s.id], x.i, x.n); delete l.hurt; l.wait = E.ordOf(m) + 3; } if (onMap) for (const k of ["fuel", "stores"]) E.pay(m, at, [], k, n); lines.push(`${onMap ? `${fmt(n)} Fuel and ${fmt(n)} Stores. ` : ""}They may be readied from ${E.ordText(E.ordOf(m) + 3)}`); settle(m, list.map((x) => x.s.id)); }, { list, all, n });
  }

  /* ---------- odds before the fight ---------- */
  /** One plane against another, a the attacker: who fires first, and each one's chance to shoot the other down. */
  function oneOnOne(a, b, night) {
    const make = (x, id) => { const p = E.planeOf(x.t), r = p.rows[+x.row || 0]; return r ? { id, side: id, t: x.t, name: p.name, fighter: !!p.pilot, soft: !p.pilot || !r.init, tac: r.tac, man: E.maneuverOf(x.t, r, night), pilot: p.pilot ? +x.pilot || 0 : 0, form: inForm(x.t) && !night ? +x.form || 0 : 0, guns: true } : null; }, p = make(a, "us"), q = make(b, "them"); if (!p || !q || p.soft) return null;
    const alive = { us: 1, them: 1 }, steps = []; duel(0, q, [p], { roll: {}, aim: {} }, alive, "us", steps); return { steps, us: 1 - alive.us, them: 1 - alive.them, a: p, b: q };
  }
  /** What a mission still carries: planes, Bomb Points and TacAir, after losses and those turned back. */
  function flightNow(g, f) {
    const list = E.crewsOf(g, f.id), go = list.filter((x) => !x.l.back), row = (l) => E.planeOf(l.t).rows[l.row || 0] || {}, n = sum(go, (x) => x.l.n), torps = sum(go.filter((x) => x.l.with === "torp"), (x) => x.l.n); let bomb = M[f.what].load ? sum(go, (x) => x.l.n * (x.l.with === "torp" ? row(x.l).torp || 0 : x.l.with ? row(x.l).bomb || 0 : 0)) : 0; if (f.night) bomb = Math.floor(bomb / 2); else if (f.what === "vBomb" && torps && torps * 2 >= n) bomb = Math.ceil(bomb * 1.25 - 1e-9);
    return { n, all: sum(list, (x) => x.l.n), bomb, tac: sum(go, (x) => (x.l.armed ? x.l.n * (row(x.l).tac || 0) : 0)) };
  }

  Object.assign(E, { newWar, newFoe, FOE_JOBS, warPlace: placeOf, isWarPlace: isPlace, flightsAt, seekers, seek, airRoster: roster, shotAt, dogfight, fightAir, turnBack, flakColumn, flakOnUs, flakOnThem, ourGuns, bailOut, limping, mendPlanes, oneOnOne, flightNow, cleanRow, oneShot });
})(typeof window !== "undefined" ? window : globalThis);
