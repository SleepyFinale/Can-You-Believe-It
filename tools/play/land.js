/* Movement and combat for both players. Every fight is worked out in both books and the results are compared. */
(function (P) {
  "use strict";
  const E = window.CNA, { REF, sum, normHex, validHex, SUPPLIES } = E, act = P.act, M = { name: "land" }, G = (s) => P[s], other = P.other, CELL = 5;
  /* Where the front should run, by Game-Turn: roughly what happened. [Game-Turn, hex] */
  const FRONT = [[1, "C4021"], [4, "C3926"], [9, "C4131"], [11, "C4131"], [13, "C4021"], [16, "C4807"], [18, "B5504"], [21, "A1819"], [26, "A1819"], [29, "A4827"], [31, "B5925"], [34, "C4807"], [36, "C4021"], [57, "C4021"], [60, "C4807"], [63, "B5504"], [65, "A1819"], [67, "A4130"], [70, "C4801"], [84, "C4801"], [87, "C4321"], [90, "D3714"], [93, "D3622"], [102, "D3622"], [105, "C4131"], [107, "C4807"], [109, "A4827"], [111, "A1819"]];
  M.front = (gt) => { let i = FRONT.findIndex(([t]) => t > gt); if (i < 0) return P.at(FRONT[FRONT.length - 1][1]); if (!i) i = 1; const [a, x] = FRONT[i - 1], [b, y] = FRONT[i], p = P.at(x), q = P.at(y); return Math.round(p + (q - p) * (gt - a) / (b - a)); };
  const STAY = /garrison|coastal|\bCD\b|territorial|oasis|gaf\b|carabin|static|depot|\bAA\b|anti-air/i, spent = (u) => u.stage.own + u.stage.enemy, isTop = (g, u) => !u.parent || !g.units[u.parent];
  const idx = (h) => { if (P.at(h) >= 0) return P.at(h); let best = 0, d = 1e9; P.road.forEach((x, i) => { const n = P.dist(h, x); if (n < d) { d = n; best = i; } }); return best; };
  const tops = (s, h) => { const g = G(s); return Object.values(g.units).filter((u) => isTop(g, u) && normHex(u.hex) === h && u.cls !== "convoy" && u.cls !== "squad"); };
  const sp = (g, u) => E.spOf(g, u);

  /** A formation too large for the road is split into its brigades; the pages charge 1 CP each. */
  M.split = (s, u) => {
    const kids = E.childrenOf(G(s), u.id); if (!kids.length) return;
    for (const k of kids) act(s, "a unit is detached", (g) => E.detach(g, { id: k.id, pay: k === kids[0] }));
  };
  M.setup = (s) => { void s; };

  /* ---------- where everybody should stand ---------- */
  function slots(s, line) { const back = s === "cw" ? 1 : -1, out = []; for (let i = 1; i < 30; i++) { const k = line + back * i; if (k >= 0 && k < P.road.length) out.push(P.road[k]); } return out; }
  function mobile(s) { const g = G(s); return Object.values(g.units).filter((u) => isTop(g, u) && validHex(normHex(u.hex)) && !["convoy", "squad"].includes(u.cls) && !u.rp && !u.trip && !u.train && !u.flags.working && !STAY.test(u.name) && !(P.ref.hold || []).includes(`${s}${u.id}`) && !(s === "cw" && (P.ref.recall || []).includes(u.id))); }
  const legalContact = (s, h) => (P.zoc(s).zoc.has(h) ? "contact" : "none");
  M.attacker = () => { const a = M.front(P.cw.gt), b = M.front(P.cw.gt + 2); return b > a ? "ax" : b < a ? "cw" : ""; };

  /** Units the schedule wants back go to Alexandria in good time (20.83). */
  const HOME = ["E3613", "E3714"];
  function recalled() {
    for (const id of P.ref.recall || []) {
      let g = G("cw"), u = g.units[id]; if (!u || HOME.includes(normHex(E.topOf(g, u).hex)) || E.topOf(g, u).trip) continue; if (E.membersOf(g, id).some((x) => spent(x) > 2 || x.flags.working)) continue;
      if (u.parent && !(P.ref.recall || []).includes(u.parent)) { act("cw", "a unit is detached", (n) => E.detach(n, { id })); g = G("cw"); u = g.units[id]; } if (u.parent) continue;
      const from = normHex(u.hex); if (!validHex(from) || /^E(18|19|20|21)/.test(from)) continue; const r = P.march("cw", "units go back to be withdrawn", [id], HOME[id.length % 2], { quiet: true, breakOff: legalContact("cw", from) }); if (!r) P.count("a unit to be withdrawn could not move");
    }
  }
  function moves(s) {
    if (s === "cw") recalled();
    const line = M.front(G(s).gt + (M.attacker() === s ? 1 : 0)), want = slots(s, line), back = s === "cw" ? 1 : -1; P.ref.front = P.road[line]; let n = 0;
    for (const u of mobile(s)) if (sp(G(s), u) > 5 && E.childrenOf(G(s), u.id).length) M.split(s, u);
    const seat = new Map(), list = mobile(s).filter((u) => sp(G(s), u) <= 5), room = (h, u) => (seat.get(h) || 0) + sp(G(s), u) <= CELL;
    for (const h of P.camps(s).keys()) for (const u of tops(s, h)) if (!list.some((x) => x.id === u.id)) seat.set(h, (seat.get(h) || 0) + sp(G(s), u));
    const rank = (u) => { const g = G(s), all = E.membersOf(g, u.id), str = sum(all, (x) => E.toeOf(x)); return -Math.abs(idx(normHex(u.hex)) - line) * 1.5 + Math.min(30, str) - (u.coh < -10 ? 30 : 0); };
    for (const u of list.sort((a, b) => rank(b) - rank(a))) {
      const from = normHex(u.hex), g = G(s), cpa = E.workCpa(g, u.id); if (!cpa) { seat.set(from, (seat.get(from) || 0) + sp(g, u)); continue; }
      const ahead = back * (idx(from) - line), to = want.find((h) => room(h, u)); if (!to) continue; seat.set(to, (seat.get(to) || 0) + sp(g, u));
      if (n >= 36) continue; const contact = legalContact(s, from), left = Math.abs(idx(to) - idx(from)); if (from === to || (left <= 3 && ahead > 0 && P.at(from) >= 0)) continue;
      if (contact === "contact" && ahead > 0 && M.attacker() === s) continue;                      // already facing the enemy: fight instead
      const toEnemy = back * (idx(to) - idx(from)) < 0, r = P.march(s, "units move", [u.id], to, { quiet: true, breakOff: u.stage.contact === "engaged" && contact === "contact" ? "engaged" : contact, cp: Math.max(0, cpa - spent(u) - (toEnemy ? 5 : 0)) }); if (r) { n++; leaveDump(s, from); }
      else P.count(`stayed: ${why(s, u, to, contact)}`);
    }
    for (const id of Object.keys(P.ref.gone || {})) if (!G(s).units[id]) delete P.ref.gone[id];
  }
  function why(s, u, to, contact) { const way = P.way(normHex(u.hex), to); if (!way.length) return "nowhere"; const r = E.planMove(G(s), { ...E.newPlan([u.id]), breakOff: contact, steps: P.steps([way[0]], P.zoc(s)) }); const i = r && r.issues.find((x) => x.level === "illegal"); return i ? i.text.replace(/\b[A-E]\d{4}\b/g, "HEX").replace(/[\d.,]+/g, "#").replace(/for .*?\. /, "for units. ").slice(0, 70) : "way blocked or CP spent"; }
  /** What is left behind for the enemy is blown up by the last unit out, when the enemy is near. */
  function leaveDump() {}
  function demolish(s) {
    const g = G(s), z = P.zoc(s); for (const h of Object.keys(g.stocks)) { if (!z.zoc.has(h) && !P.near(h).some((x) => z.zoc.has(x))) continue; if (E.endless(g, h) || !SUPPLIES.some((k) => E.have(g, h, k) > 0) || E.placeAt(g, h).blown) continue; if (M.attacker() === s) continue;
      const u = tops(s, h).find((x) => E.isCombat(x) && !["artillery", "anti_tank", "anti_air"].includes(x.cls) && spent(x) + 4 <= (E.workCpa(g, x.id) || 0)); if (u) act(s, "blow a dump", (x) => E.blowDump(x, { id: u.id, hex: h, die: P.d6() }), { quiet: true }); }
  }
  /** Dumps the enemy left and we stand on. */
  function takeOver(s) {
    const o = other(s), gone = G(o), mine = P.fighters(s), his = P.fighters(o);
    for (const h of Object.keys(gone.stocks)) { if (!mine.has(h) || his.has(h)) continue; if (E.endless(gone, h) && E.placeAt(gone, h).kind !== "city") continue; const amounts = Object.fromEntries(SUPPLIES.map((k) => [k, Math.floor(Number(gone.stocks[h][k]) || 0)])); if (!SUPPLIES.some((k) => amounts[k] > 0)) continue;
      if (E.placeAt(gone, h).dump !== "dummy") act(s, "capture a dump", (g) => E.capture(g, { hex: h, amounts })); act(o, "a dump lost to the enemy", (g) => E.dumpLost(g, { hex: h })); }
    if (P.RAIL) { const at = [...mine.keys()].map(P.at).filter((i) => i >= 0); void at; }
  }

  /* ---------- fights ---------- */
  const rows = (g, f) => E.ours(g, { ...f, use: Object.fromEntries(Object.values(g.units).flatMap((u) => u.groups.map((x, i) => [`${u.id}.${i}`, x.toe]))) }).filter((x) => x.rate > 0 && !x.idle && !x.pin);
  const shot = (x) => (x.u.stage.shot || {})[x.i] || 0;
  const foeOf = (list) => { const m = new Map(); for (const x of list) if (x.key) m.set(x.key, (m.get(x.key) || 0) + x.used); return [...m].map(([k, toe]) => ({ k, toe })); };
  const useOf = (list) => Object.fromEntries(list.map((x) => [x.id, x.used]));
  const base = (kind, role, dir, hexes) => ({ ...E.newFight(), kind, role, dir, hexes: Object.fromEntries(hexes.map((h) => [h, true])), after: "contact" });
  /** Take losses worth `need` measured by `field` of E.removed, guns first when the result asks for guns. */
  function lose(g, f, need, field, guns = 0) {
    f = { ...f, lose: {} }; const list = E.ours(g, f).filter((x) => (f.kind === "barrage" ? x.u.id === f.unit : true) && x.g.toe > 0); const worth = () => E.removed(g, f);
    const go = (l, done) => { for (const x of l) { while ((f.lose[x.id] || 0) < Math.floor(x.g.toe) && !done()) f.lose[x.id] = (f.lose[x.id] || 0) + 1; if (done()) return; } };
    if (guns) go(list.filter((x) => ["artillery", "anti_tank"].includes(x.cat) && x.used > 0), () => worth().guns >= guns); go(list.filter((x) => (field === "armor" ? x.r && x.r.prot != null : field === "raw" ? x.used > 0 && x.rate > 0 : true)).sort((a, b) => (a.rate || 0) - (b.rate || 0)), () => worth()[field] >= need); return f.lose;
  }
  const same = (what, a, b, more) => { if (JSON.stringify(a) !== JSON.stringify(b)) P.note("check", what, `The two books differ: ${JSON.stringify(a)} against ${JSON.stringify(b)}`, more); };
  const record = (s, what, f) => act(s, what, (g) => E.recordFight(g, f));
  const ammo = (g, h) => E.have(g, h, "ammo") + sum(E.unitsIn(g, h), (u) => Number(u.cargo.ammo) || 0);
  /** Cut what is used down to what the ammunition allows. */
  function afford(g, kind, list) { const left = new Map(), out = []; for (const x of list) { if (!left.has(x.hex)) left.set(x.hex, ammo(g, x.hex)); const rate = { barrage: 4, armor: 3, assault: 2 }[kind], fixed = kind === "barrage" ? ((REF.units[x.u.ref] || {}).land || {})[x.g.w] : 0, n = Math.min(Math.floor(fixed ? Math.min(fixed, x.g.toe) : x.g.toe), Math.floor(left.get(x.hex) / rate)); if (n > 0) { left.set(x.hex, left.get(x.hex) - n * rate); out.push({ ...x, used: n }); } } return out; }

  function shell(s, from, T) {
    const o = other(s), f = base("barrage", "att", "out", from), list = afford(G(s), "barrage", rows(G(s), f).filter((x) => x.u.stage.aim !== "ship" && !E.airPinned(G(s), x.u, "own") && spent(x.u) + 5 <= (E.workCpa(G(s), E.topOf(G(s), x.u).id) || 0) * 1.5)); if (!list.length) return;
    const byHex = new Set(list.map((x) => x.hex)), italian = list.some((x) => x.u.nat === "Italian"), use = italian && byHex.size > 1 ? list.filter((x) => x.hex === list[0].hex) : list;
    const victims = E.unitsIn(G(o), T).filter((u) => E.toeOf(u) > 0 && !u.rp); if (!victims.length) return; const v = P.pick(victims), cls = E.classOf(G(o), v.id), roll = P.d66(), truckRoll = P.d66();
    Object.assign(f, { use: useOf(use), hexes: Object.fromEntries([...new Set(use.map((x) => x.hex))].map((h) => [h, true])), target: cls, at: T, roll, truckRoll }); const a = record(s, "barrage", f); if (!a) return;
    const d = { ...base("barrage", "def", "in", [T]), extra: E.beyond(G(s), f), foe: foeOf(use), unit: v.id, roll, truckRoll }, rd = E.barrage(G(o), d); same("barrage", a.r.result, rd.result, `${cls} raw ${a.r.raw} / ${rd.raw}`);
    if (rd.result) d.lose = lose(G(o), d, rd.result.toe, "toe"); record(o, "barrage suffered", d);
  }
  function tanks(s, from, T) {
    const o = other(s), has = (g, hx) => E.unitsIn(g, hx).some((u) => u.groups.some((x) => x.toe > 0 && ((E.ratingsOf(x.w || u.code || "", g.gt, g.rulings, false) || {}).prot != null)));
    const go = (who, role, hexes, foe) => { const f = base("armor", role, "out", hexes), l = rows(G(who), f).filter((x) => x.cat !== "infantry" && !(role === "att" && ["tank", "recce"].includes(x.cat) && !(x.u.fuel > 0) && !E.have(G(who), x.hex, "fuel"))); if (!l.length) return null; const list = afford(G(who), "armor", l); if (!list.length) return null; f.use = useOf(list); f.roll = P.d66(); return { f, list, foe }; };
    const A = has(G(o), T) ? go(s, "att", from, T) : null, D = from.some((h) => has(G(s), h)) ? go(o, "def", [T], from) : null;
    for (const [me, x] of [[s, A], [o, D]]) if (x) {                                                // both fire at once: work both out first
      const you = other(me); x.r = E.armor(G(me), x.f); x.d = { ...base("armor", me === s ? "def" : "att", "in", me === s ? [T] : from.filter((h) => has(G(s), h))), extra: E.beyond(G(me), x.f), foe: foeOf(x.list), roll: x.f.roll }; const rd = E.armor(G(you), x.d); same("anti-armor fire", x.r.result, rd.result, `raw ${x.r.raw} / ${rd.raw}: ${x.list.map((y) => `${y.u.name} ${y.key} ${y.used}x${y.rate}`).join(", ")}`); x.d.lose = lose(G(you), x.d, rd.result || 0, "armor");
    }
    const a1 = A && record(s, "anti-armor fire", A.f), d1 = D && record(o, "anti-armor return fire", D.f); if (a1) record(o, "anti-armor losses", A.d); if (d1) record(s, "anti-armor losses", D.d);          // fire first, then the losses
  }
  const odds = (s, from, T) => { const o = other(s), a = base("assault", "att", "out", from), d = base("assault", "def", "out", [T]); return [sum(rows(G(s), a), (x) => x.g.toe * x.rate), sum(rows(G(o), d), (x) => x.g.toe * x.rate)]; };

  function assault(s, from, T) {
    const o = other(s), f = base("assault", "att", "out", from), all = rows(G(s), f).filter((x) => { const c = E.workCpa(G(s), E.topOf(G(s), x.u).id) || 0; return spent(x.u) + 5 <= c * 1.5 && !x.u.flags.noWater && x.u.stage.flown !== "lift" && x.u.flags.release === "none" && !x.u.stage.reserve && !E.airPinned(G(s), x.u, "own") && !x.u.rp && !(x.u.stage.assaults > 0); });
    const dry = (x) => (x.cat === "tank" || x.cat === "recce" || x.rides) && !(x.u.fuel > 0) && !E.have(G(s), x.hex, "fuel"), fresh = all.filter((x) => !shot(x) && !dry(x)), list = afford(G(s), "assault", fresh); if (!list.length) return null;
    const dd = base("assault", "def", "out", [T]), dl = rows(G(o), dd).filter((x) => !shot(x)), dlist = afford(G(o), "assault", dl), held = E.unitsIn(G(o), T).filter((u) => E.toeOf(u) > 0);
    if (held.length && !ammo(G(o), T)) { P.say(`${T}: no ammunition, ${held.length} units surrender`); yieldTo(o, T, "no ammunition"); return "gone"; }
    Object.assign(f, { use: useOf(list), hexes: Object.fromEntries([...new Set(list.map((x) => x.hex))].map((h) => [h, true])), foe: foeOf(dlist) }); Object.assign(dd, { use: useOf(dlist), foe: foeOf(list) }); f.extra = E.beyond(G(o), dd); dd.extra = E.beyond(G(s), f);
    if (!dlist.length) { const bare = rows(G(o), dd).length === 0; f.noDef = bare; }
    let ra = E.assault(G(s), f), rd = E.assault(G(o), dd); if (rd.left) { record(o, "defender leaves", dd); return retreat(o, s, T, 3) ? "gone" : null; }
    f.noDef = !!rd.noDef; f.pinnedAll = !!rd.pinnedAll; dd.probe = ra.probe;
    const roll = { myMoraleRoll: P.d66(), foeMoraleRoll: P.d66(), rollA: P.d66(), rollD: P.d66(), capDie: P.d6() };
    Object.assign(f, roll, { foeSize: rd.mySize, foeMorale: rd.basicMe, foeCoh: rd.cohMe, foeRommel: E.rommelIn(G(o), dd), dry: dlist.length > 0 && dlist.every((x) => x.u.flags.noWater) }); Object.assign(dd, roll, { myMoraleRoll: roll.foeMoraleRoll, foeMoraleRoll: roll.myMoraleRoll, foeSize: ra.mySize, foeMorale: ra.basicMe, foeCoh: ra.cohMe, foeRommel: E.rommelIn(G(s), f), dry: false });
    { const l = E.ours(G(o), dd).filter((x) => x.rate > 0 && !x.idle); f.foePinned = sum(l.filter((x) => x.pin), (x) => x.g.toe * x.rate); f.foeRest = sum(l.filter((x) => !x.pin && x.used < x.g.toe), (x) => (x.g.toe - x.used) * x.rate); }       // the defender tells what was pinned or held back
    ra = E.assault(G(s), f); rd = E.assault(G(o), dd); const part = (x) => x && [x.pct, x.lost, x.guns, !!x.captured, x.prisoners, x.retreat]; same("assault column", ra.final, rd.final, `raw ${ra.me.raw}:${ra.them.raw} / ${rd.them.raw}:${rd.me.raw}, size ${ra.mySize}:${f.foeSize}, shifts ${ra.col.shifts.map((x) => `${x.why} ${x.n}`).join(", ")} / ${rd.col.shifts.map((x) => `${x.why} ${x.n}`).join(", ")}`);
    if (ra.final === rd.final) { same("assault, attacker's result", part(ra.A), part(rd.A), `column ${ra.final}`); same("assault, defender's result", part(ra.D), part(rd.D), `column ${ra.final}`); }
    if (rd.yieldA || ra.yieldD) { P.say(`${T}: the defender surrenders`); yieldTo(o, T, "morale"); return "gone"; } if (ra.yieldA) { P.say(`${T}: the attackers surrender`); const hs = Object.keys(f.hexes).filter((h) => f.hexes[h]); for (const h of hs) yieldTo(s, h, "morale"); return null; } if (ra.final == null || rd.final == null) return null;
    const A = ra.A, D = rd.D; f.lose = lose(G(s), f, A.lost, "raw", A.guns); dd.lose = lose(G(o), dd, D.lost, "raw", D.guns); f.after = A.engaged ? "engaged" : "contact"; dd.after = A.engaged ? "engaged" : "contact"; f.won = false;
    const men = (g, x) => sum(E.ours(g, x).filter((y) => y.lost && ["infantry", "engineer"].includes(y.cat)), (y) => y.lost), jail = (who, r, x, h) => { const n = r.captured ? Math.min(men(G(who), x), Math.ceil(r.prisoners || 0)) : 0; return n > 0 ? { gotMen: n, gotHex: h } : {}; };
    Object.assign(f, jail(o, D, dd, from[0])); Object.assign(dd, jail(s, A, f, T)); if (D.retreat) dd.after = "none";
    const back = D.retreat > 0; if (back) f.won = true;
    const okA = record(s, "assault", f); record(o, "defence", dd); P.say(`${T}: ${s} attacks, column ${E.assaultColumns[ra.final].label}, attacker loses ${A.lost}, defender ${D.lost}${D.retreat ? `, retreat ${D.retreat}` : ""}`); if (!okA) return null;
    if (back) return retreat(o, s, T, D.retreat) ? "gone" : null; return P.fighters(o).has(T) ? null : "gone";
  }
  /** Everything in a hex gives up. The winner gets the men as prisoners. */
  function yieldTo(o, h, why) {
    const s = other(o), ids = E.unitsIn(G(o), h).filter((u) => isTop(G(o), u)).map((u) => u.id); if (!ids.length) return; const a = act(o, `surrender: ${why}`, (g) => E.surrender(g, { ids, forced: true })); if (!a) return;
    const hex = [...P.fighters(s).keys()].sort((x, y) => P.dist(x, h) - P.dist(y, h))[0]; let n = Math.round(a.got.men); if (n > 0 && hex) { const have = (E.placeAt(G(s), hex).prisoners || 0); n = Math.min(n, Math.max(0, 25 - have)); if (n) act(s, "take prisoners", (g) => E.takePrisoners(g, { n, hex, from: [hex], reach: 3 }), { quiet: true }); }
  }
  /** The loser goes back n hexes away from the enemy. Units that cannot are captured. True when the hex is empty. */
  function retreat(o, s, T, n) {
    const back = o === "cw" ? 1 : -1, i = idx(T); let ok = true;
    for (const u of tops(o, T)) {
      let done = false; for (const k of [n, n + 1, n + 2, n + 3]) { const to = P.road[i + back * k]; if (!to) break; const r = P.march(o, "retreat", [u.id], to, { half: "enemy", quiet: true, over: true, shy: true }); if (r) { done = true; break; } }
      if (!done && G(o).units[u.id]) { const pl = E.planMove(G(o), { ...E.newPlan([u.id]), half: "enemy", steps: P.steps(P.way(T, P.road[i + back] || P.near(T)[0]).slice(0, 1), P.zoc(o)) }); P.count(`cut off: ${((pl && pl.issues.find((x) => x.level === "illegal")) || { text: "no way out" }).text.replace(/\b[A-E]\d{4}\b/g, "HEX").replace(/[\d.,]+/g, "#").slice(0, 60)}`); act(o, "surrender: cut off", (g) => E.surrender(g, { ids: [u.id], forced: true })); }
    }
    if (tops(o, T).length) ok = false; return ok;
  }
  /** Before the assault a defender who should be giving ground goes back of his own will. */
  function slipAway(o, s, T) {
    const back = o === "cw" ? 1 : -1, i = idx(T); for (const u of tops(o, T)) { if (STAY.test(u.name) || u.stage.pin) continue; for (const k of [5, 3]) { const to = P.road[i + back * k]; if (to && P.march(o, "retreat before assault", [u.id], to, { half: "enemy", quiet: true, shy: true, breakOff: u.stage.contact === "engaged" ? "engaged" : "contact" })) break; } } return !tops(o, T).some((u) => sum(E.membersOf(G(o), u.id), (x) => E.toeOf(x)) > 0);
  }
  function fights(s) {
    const o = other(s), pushing = M.attacker() === s, mine = P.fighters(s), done = new Set(); let n = 0;
    for (const T of [...P.fighters(o).keys()].sort((a, b) => (s === "cw" ? idx(b) - idx(a) : idx(a) - idx(b)))) {
      if (n >= 6) break; const from = P.near(T).filter((h) => mine.has(h) && !done.has(h)); if (!from.length) continue; const [a, d] = odds(s, from, T); if (!pushing && a < 2.5 * d) continue; if (a < 1.1 * d && P.rand() > 0.15) { P.count("attack given up: too weak"); continue; } n++;
      if (d > 0 && a > 1.5 * d && P.rand() < 0.5 && slipAway(o, s, T)) { P.count("defender slipped away"); follow(s, from, T); continue; }
      shell(s, from, T); tanks(s, from, T); if (P.fighters(o).has(T)) { if (assault(s, from, T) === "gone") follow(s, from, T); } else follow(s, from, T); from.forEach((h) => done.add(h));
    }
  }
  /** Move one of the attackers into the empty hex. */
  function follow(s, from, T) { if (P.zoc(s).hold.has(T)) return; for (const h of from) for (const u of tops(s, h)) if (sp(G(s), u) <= 5 && (E.workCpa(G(s), u.id) || 0) - spent(u) >= 2) { if (P.march(s, "move after combat", [u.id], T, { quiet: true, breakOff: "none" })) { takeOver(s); return; } } }
  /* ---------- practice battles ---------- */
  /** Real units of both games fight on copies of the books, which are thrown away afterwards. It tests far more combat than the campaign itself brings about. */
  function drill() {
    const keep = [P.cw, P.ax, JSON.stringify(P.ref), P.diary.slice(), P.stats], s = P.pick(["cw", "ax"]), o = other(s); P.stats = {};
    try {
      const busy = (h) => ["cw", "ax"].some((x) => Object.values(G(x).units).some((u) => normHex(E.topOf(G(x), u).hex) === h) || (G(x).stocks[h] && E.isDump(G(x), h))), at = P.road.map((h, i) => i).filter((i) => i > 25 && i < P.road.length - 25 && !busy(P.road[i]) && !busy(P.road[i + 1]) && !P.near(P.road[i]).some((h) => ["cw", "ax"].some((x) => P.fighters(x).has(h)))), i = P.pick(at); if (i == null) return;
      const T = P.road[i], H = P.road[i + (s === "cw" ? 1 : -1)];
      for (const [x, hex, most] of [[s, H, 5], [o, T, 4]]) {
        const n = P[x] = E.clone(P[x]), all = Object.values(n.units).filter((u) => !u.rp && E.isCombat(u) && E.toeOf(u) >= 1 && !u.trip), first = P.pick(all.filter((u) => u.cls === "infantry")), list = [first]; if (!first) return;
        for (const k of ["tank", "artillery", "anti_tank", "infantry", "recce", "anti_air"]) { const l = all.filter((u) => u.cls === k && !list.includes(u) && (x === "cw" || (u.nat === "German") === (first.nat === "German") || P.rand() < 0.3)); if (l.length && P.rand() < 0.75) list.push(P.pick(l)); }
        let sp0 = 0; for (const u of list) { if (sp0 + u.sp > most) continue; sp0 += u.sp; u.parent = null; delete u.camp; u.hex = hex; u.stage = E.emptyStage(); u.flags = E.emptyFlags(); u.dry = 0; u.fuel = E.tankCapacity(u, n.rulings); u.coh = P.pick([0, 0, 0, -3, -8, -12]); } if (P.rand() < 0.06 && x === o) n.stocks[hex] = E.noStock(); else n.stocks[hex] = { ammo: 900, fuel: 900, stores: 300, water: 300 };
      }
      if (P.rand() < 0.3) shell(s, [H], T); if (P.rand() < 0.3) shell(o, [T], H); tanks(s, [H], T); if (P.fighters(o).has(T) && P.fighters(s).has(H)) assault(s, [H], T);
    } finally { const got = P.stats; [P.cw, P.ax] = keep; P.ref = JSON.parse(keep[2]); P.diary = keep[3]; P.stats = keep[4]; for (const [k, v] of Object.entries(got)) if (/assault|defence|barrage|fire|surrender|retreat|losses/.test(k) && !/air cross/.test(k)) P.count(`practice: ${k}`, v); }
  }
  M.close = (s) => { if (s === "cw" && G(s).ops === 3) for (let i = 0; i < 3; i++) P.safe("practice battle", drill, s); };
  M.land = (s) => { demolish(other(s)); moves(s); takeOver(s); fights(s); takeOver(s); };
  M.attackerNow = M.attacker; P.land = M; P.modules.push(M);
})(window.P);
