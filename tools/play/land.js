/* Movement and combat for both players. Every fight is worked out in both books and the results are compared. */
(function (P) {
  "use strict";
  const E = window.CNA, { REF, sum, normHex, validHex, SUPPLIES } = E, act = P.act, M = { name: "land" }, G = (s) => P[s], other = P.other, CELL = 5;
  /* Where the front should run, by Game-Turn: roughly what happened. [Game-Turn, hex] */
  const FRONT = [[1, "C4021"], [4, "C3427"], [9, "C3932"], [11, "C3932"], [13, "C4021"], [16, "C4807"], [18, "B5504"], [21, "A1819"], [26, "A1819"], [29, "A4827"], [31, "B5925"], [34, "C4807"], [36, "C4021"], [57, "C4021"], [60, "C4807"], [63, "B5504"], [65, "A1819"], [67, "A4127"], [70, "C4901"], [84, "C4901"], [87, "C4321"], [90, "D3714"], [93, "D3421"], [102, "D3421"], [105, "C3932"], [107, "C4807"], [109, "A4827"], [111, "A1819"]];
  M.front = (gt) => { let i = FRONT.findIndex(([t]) => t > gt); if (i < 0) return idx(FRONT[FRONT.length - 1][1]); if (!i) i = 1; const [a, x] = FRONT[i - 1], [b, y] = FRONT[i], p = idx(x), q = idx(y); return Math.round(p + (q - p) * (gt - a) / (b - a)); };
  const STAY = /garrison|coastal|\bCD\b|territorial|oasis|gaf\b|carabin|static|depot|\bAA\b|anti-air/i, spent = (u) => u.stage.own + u.stage.enemy, isTop = (g, u) => !u.parent || !g.units[u.parent];
  const idx = (h) => { if (P.at(h) >= 0) return P.at(h); let best = 0, d = 1e9; P.road.forEach((x, i) => { const n = P.dist(h, x); if (n < d) { d = n; best = i; } }); return best; };
  const tops = (s, h) => { const g = G(s); return Object.values(g.units).filter((u) => isTop(g, u) && normHex(u.hex) === h && u.cls !== "convoy" && u.cls !== "squad"); };
  const sp = (g, u) => E.spOf(g, u), brain = (s) => (P.brains || {})[s];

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
  function* recalling() {
    for (const id of P.ref.recall || []) {
      let g = G("cw"), u = g.units[id]; if (!u || HOME.includes(normHex(E.topOf(g, u).hex)) || E.topOf(g, u).trip) continue; if (E.membersOf(g, id).some((x) => spent(x) > 2 || x.flags.working)) continue;
      if (u.parent && !(P.ref.recall || []).includes(u.parent)) { act("cw", "a unit is detached", (n) => E.detach(n, { id })); g = G("cw"); u = g.units[id]; } if (u.parent) continue;
      const from = normHex(u.hex); if (!validHex(from) || /^E(18|19|20|21)/.test(from)) continue; const r = yield* P.marching("cw", "units go back to be withdrawn", [id], HOME[id.length % 2], { quiet: true, breakOff: legalContact("cw", from) }); if (!r) P.count("a unit to be withdrawn could not move");
    }
  }
  const recalled = () => P.run(recalling());
  function moves(s) {
    if (s === "cw") recalled();
    const line = M.front(G(s).gt + (M.attacker() === s ? 1 : 0)), want = slots(s, line), back = s === "cw" ? 1 : -1; P.ref.front = { ...P.ref.front, [s]: P.road[line] }; let n = 0;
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
  /** What the map and the defender's book say about the ground of a fight for T (12.6, 14.6, 15.3). */
  function ground(o, from, T) {
    const terrain = E.map.groundAt(T), f = E.fortAt(G(o), T), pairs = from.map((h) => E.map.crossing(h, T));
    return { terrain, fort: terrain === "major_city" && !f.city ? 2 : f.level || 0, sides: [...new Set(pairs.flatMap((x) => x.sides))], road: pairs.some((x) => x.road || x.track), mines: E.worksAt(G(o), T).mine === "real" };
  }
  M.ground = ground; let field = null;                                                  // the ground of the fight now being played
  const base = (kind, role, dir, hexes) => ({ ...E.newFight(), ...(field ? { terrain: field.terrain, fort: field.fort, ...(kind === "barrage" ? {} : { sides: field.sides, road: field.road, mines: field.mines }) } : {}), kind, role, dir, hexes: Object.fromEntries(hexes.map((h) => [h, true])), after: "contact" });
  /** Vehicles may not assault into a salt marsh or up an escarpment (15.34). */
  const climbs = (x) => !field || x.u.mob === "camel" || (x.u.mob === "foot" && !x.rides) || !(field.terrain === "salt_marsh" || field.sides.includes("up_escarpment"));
  /** Take losses worth `need` measured by `field` of E.removed, guns first when the result asks for guns. */
  function lose(g, f, need, field, guns = 0) {
    f = { ...f, lose: {} }; const list = E.ours(g, f).filter((x) => (f.kind === "barrage" ? x.u.id === f.unit : true) && x.g.toe > 0); const worth = () => E.removed(g, f);
    const go = (l, done) => { for (const x of l) { while ((f.lose[x.id] || 0) < Math.floor(x.g.toe) && !done()) f.lose[x.id] = (f.lose[x.id] || 0) + 1; if (done()) return; } };
    /* Guns that fired together were Forward and share the loss, though they do not assault (12.1, 15.84). One unit that fired alone was Back. */
    const gun = (x) => x.cat === "artillery" && !(x.used > 0) && shot(x) > 0, ahead = f.kind === "assault" && new Set(list.filter(gun).map((x) => x.u.id)).size > 1; if (guns) go(list.filter((x) => (["artillery", "anti_tank"].includes(x.cat) && x.used > 0) || (ahead && gun(x))), () => worth().guns >= guns); go(list.filter((x) => (field === "armor" ? x.r && x.r.prot != null : field === "raw" ? x.used > 0 && x.rate > 0 : true)).sort((a, b) => (a.rate || 0) - (b.rate || 0)), () => worth()[field] >= need); return f.lose;
  }
  const same = (what, a, b, more) => { if (JSON.stringify(a) !== JSON.stringify(b)) P.note("check", what, `The two books differ: ${JSON.stringify(a)} against ${JSON.stringify(b)}`, more); };
  const record = (s, what, f) => act(s, what, (g) => E.recordFight(g, f));
  const ammo = (g, h) => E.have(g, h, "ammo") + sum(E.unitsIn(g, h), (u) => Number(u.cargo.ammo) || 0);
  /** Cut what is used down to what the ammunition allows. */
  function afford(g, kind, list, keep) { const left = new Map(), out = []; for (const x of list) { if (!left.has(x.hex)) left.set(x.hex, Math.max(0, ammo(g, x.hex) - ((keep && keep.get(x.hex)) || 0))); const rate = E.ammoRate(kind, x.key, `${x.u.name} ${x.g.w ? REF.weapons[x.g.w].name : ""}`), fixed = kind === "barrage" ? ((REF.units[x.u.ref] || {}).land || {})[x.g.w] : 0, n = Math.min(Math.floor(fixed ? Math.min(fixed, x.g.toe) : x.g.toe), Math.floor(left.get(x.hex) / rate)); if (n > 0) { left.set(x.hex, left.get(x.hex) - n * rate); out.push({ ...x, used: n }); } } return out; }

  /** Ammunition each hex must keep back so that the troops of a planned assault can still fire in it. */
  const kept = (s, from, T, may) => { const m = new Map(); for (const x of rows(G(s), base("assault", "att", "out", from))) if (may(x) && climbs(x) && ["infantry", "engineer", "tank", "recce"].includes(x.cat)) m.set(x.hex, (m.get(x.hex) || 0) + Math.floor(x.g.toe) * E.ammoRate("assault", x.key, `${x.u.name} ${x.g.w ? REF.weapons[x.g.w].name : ""}`)); return m; };

  function shell(s, from, T, may = () => true, keep) {
    const o = other(s), f = base("barrage", "att", "out", from), list = afford(G(s), "barrage", rows(G(s), f).filter((x) => may(x) && x.u.stage.aim !== "ship" && !E.airPinned(G(s), x.u, "own") && spent(x.u) + 5 <= (E.workCpa(G(s), E.topOf(G(s), x.u).id) || 0) * 1.5), keep); if (!list.length) return;
    const byHex = new Set(list.map((x) => x.hex)), italian = list.some((x) => x.u.nat === "Italian"), use = italian && byHex.size > 1 ? list.filter((x) => x.hex === list[0].hex) : list;
    const victims = E.unitsIn(G(o), T).filter((u) => E.toeOf(u) > 0 && !u.rp); if (!victims.length) return; const v = (brain(s) && brain(s).victim ? brain(s).victim(victims.map((u) => ({ id: u.id, cls: E.classOf(G(o), u.id) })), use, T) : null) || P.pick(victims), cls = E.classOf(G(o), v.id), roll = P.d66(), truckRoll = P.d66();
    Object.assign(f, { use: useOf(use), hexes: Object.fromEntries([...new Set(use.map((x) => x.hex))].map((h) => [h, true])), target: cls, at: T, roll, truckRoll }); const a = record(s, "barrage", f); if (!a) return;
    const d = { ...base("barrage", "def", "in", [T]), extra: E.beyond(G(s), f), foe: foeOf(use), unit: v.id, roll, truckRoll }, rd = E.barrage(G(o), d); same("barrage", a.r.result, rd.result, `${cls} raw ${a.r.raw} / ${rd.raw}`);
    if (rd.result) d.lose = lose(G(o), d, rd.result.toe, "toe"); record(o, "barrage suffered", d);
  }
  function tanks(s, from, T, may = () => true, keep) {
    const o = other(s), has = (g, hx) => E.unitsIn(g, hx).some((u) => u.groups.some((x) => x.toe > 0 && ((E.ratingsOf(x.w || u.code || "", g.gt, g.rulings, false) || {}).prot != null)));
    /* Fire is barred only across the hexsides that bar it (14.34): the other hexes still fight. */
    const whole = field, open = field ? from.filter((h) => { field = ground(o, [h], T); try { return !E.armor(G(s), base("armor", "att", "out", [h])).barred.length; } finally { field = whole; } }) : from; if (!open.length) return; if (field && open.length < from.length) { field = ground(o, open, T); try { return tanks(s, open, T, may, keep); } finally { field = whole; } }
    const go = (who, role, hexes, foe) => { const f = base("armor", role, "out", hexes); if (E.armor(G(who), f).barred.length) return null; const l = rows(G(who), f).filter((x) => x.cat !== "infantry" && (who === s ? may(x) : !brain(o) || !brain(o).fires || brain(o).fires(x, T)) && !(role === "att" && ["tank", "recce"].includes(x.cat) && !(x.u.fuel > 0) && !E.have(G(who), x.hex, "fuel"))); if (!l.length) return null; const list = afford(G(who), "armor", l, who === s ? keep : null); if (!list.length) return null; f.use = useOf(list); f.roll = P.d66(); return { f, list, foe }; };
    const A = has(G(o), T) ? go(s, "att", from, T) : null, D = from.some((h) => has(G(s), h)) ? go(o, "def", [T], from) : null;
    for (const [me, x] of [[s, A], [o, D]]) if (x) {                                                // both fire at once: work both out first
      const you = other(me); x.r = E.armor(G(me), x.f); x.d = { ...base("armor", me === s ? "def" : "att", "in", me === s ? [T] : from.filter((h) => has(G(s), h))), extra: E.beyond(G(me), x.f), foe: foeOf(x.list), roll: x.f.roll }; const rd = E.armor(G(you), x.d); same("anti-armor fire", x.r.result, rd.result, `raw ${x.r.raw} / ${rd.raw}: ${x.list.map((y) => `${y.u.name} ${y.key} ${y.used}x${y.rate}`).join(", ")}`); x.d.lose = lose(G(you), x.d, rd.result || 0, "armor");
    }
    const a1 = A && record(s, "anti-armor fire", A.f), d1 = D && record(o, "anti-armor return fire", D.f); if (a1) record(o, "anti-armor losses", A.d); if (d1) record(s, "anti-armor losses", D.d);          // fire first, then the losses
  }
  const odds = (s, from, T) => { const o = other(s), a = base("assault", "att", "out", from), d = base("assault", "def", "out", [T]); return [sum(rows(G(s), a), (x) => x.g.toe * x.rate), sum(rows(G(o), d), (x) => x.g.toe * x.rate)]; };

  function assault(s, from, T, may = () => true) {
    /* Vehicles cannot attack up an escarpment (15.34). When some come another way, the hexes below it stay out of the assault. */
    if (field && from.length > 1) { const flat = from.filter((h) => !ground(other(s), [h], T).sides.includes("up_escarpment")); if (flat.length && flat.length < from.length) { const whole = field; field = ground(other(s), flat, T); const motor = rows(G(s), base("assault", "att", "out", flat)).some((x) => may(x) && !(x.u.mob === "foot" && !x.rides) && x.u.mob !== "camel"); if (motor) from = flat; else field = whole; } }
    const o = other(s), f = base("assault", "att", "out", from), all = rows(G(s), f).filter((x) => { const c = E.workCpa(G(s), E.topOf(G(s), x.u).id) || 0; return may(x) && climbs(x) && spent(x.u) + 5 <= c * 1.5 && !x.u.flags.noWater && x.u.stage.flown !== "lift" && (x.u.flags.release === "none" || !(x.u.stage.assaults > 0 || (x.u.flags.release === "II" && x.u.stage.probes))) && !x.u.stage.reserve && !E.airPinned(G(s), x.u, "own") && !x.u.rp && (!!brain(s) || !(x.u.stage.assaults > 0)); });
    const dry = (x) => (x.cat === "tank" || x.cat === "recce" || x.rides) && !(x.u.fuel > 0) && !E.have(G(s), x.hex, "fuel"), fresh = all.filter((x) => !shot(x) && !dry(x)), list = afford(G(s), "assault", fresh); if (!list.length) { P.count(`assault not possible: ${!all.length ? "nobody may" : !fresh.length ? "all have fired or are dry" : "no ammunition"}`); return null; }
    const dd = base("assault", "def", "out", [T]), dl = rows(G(o), dd).filter((x) => !shot(x)), dlist = afford(G(o), "assault", dl), held = E.unitsIn(G(o), T).filter((u) => E.toeOf(u) > 0);
    if (held.length && !ammo(G(o), T)) { P.say(`${T}: no ammunition, ${held.length} units surrender`); yieldTo(o, T, "no ammunition"); return "gone"; }
    Object.assign(f, { use: useOf(list), hexes: Object.fromEntries([...new Set(list.map((x) => x.hex))].map((h) => [h, true])), foe: foeOf(dlist) }); Object.assign(dd, { use: useOf(dlist), foe: foeOf(list) }); f.extra = E.beyond(G(o), dd); dd.extra = E.beyond(G(s), f);
    f.eng = dd.eng = field ? field.fort > 0 && field.terrain !== "major_city" && list.some((x) => x.u.cls === "engineer") : false; if (!dlist.length) { const bare = rows(G(o), dd).length === 0; f.noDef = bare; }
    let ra = E.assault(G(s), f), rd = E.assault(G(o), dd); const raw = (x, n) => sum(E.ours(G(o), dd).filter((y) => y.rate > 0 && !y.idle), n); M.shown = { T, raw: rd.left ? null : raw(rd, (y) => y.g.toe * y.rate) };      // what he commits and holds back is laid open (15.3)
    /* Nobody fights for the hex: troops at Cohesion -17 or worse give up (15.88). */
    if (rd.left && brain(s) && brain(s).clears) { const men = held.filter((u) => E.isCombat(u)); if (men.length && men.every((u) => u.coh <= -17)) { P.say(`${T}: the defender surrenders`); yieldTo(o, T, "morale"); return "gone"; } }
    if (rd.left) {                                                                             // 15.29: three hexes back, or 10% for each hex refused (15.82)
      const can = room(o, T, 3), l = E.ours(G(o), dd).filter((x) => x.rate > 0 && x.g.toe > 0), need = field && field.terrain === "major_city" ? 0 : Math.floor(sum(l, (x) => x.g.toe * x.rate) * 0.1 * (3 - can)); dd.lose = {};
      for (const x of l) while ((dd.lose[x.id] || 0) < Math.floor(x.g.toe) && E.removed(G(o), dd).raw < need) dd.lose[x.id] = (dd.lose[x.id] || 0) + 1; record(o, "defender leaves", dd); if (can) retreat(o, s, T, can); return stands(s, T) ? null : "gone";
    }
    f.noDef = !!rd.noDef; f.pinnedAll = !!rd.pinnedAll; f.noFuel = !!rd.noFuelTanks; dd.probe = ra.probe;
    const roll = { myMoraleRoll: P.d66(), foeMoraleRoll: P.d66(), rollA: P.d66(), rollD: P.d66(), capDie: P.d6() };
    Object.assign(f, roll, { foeSize: rd.mySize, foeMorale: rd.basicMe, foeCoh: rd.cohMe, foeRommel: E.rommelIn(G(o), dd), dry: dlist.length > 0 && dlist.every((x) => x.u.flags.noWater) }); Object.assign(dd, roll, { myMoraleRoll: roll.foeMoraleRoll, foeMoraleRoll: roll.myMoraleRoll, foeSize: ra.mySize, foeMorale: ra.basicMe, foeCoh: ra.cohMe, foeRommel: E.rommelIn(G(s), f), dry: false });
    { const l = E.ours(G(o), dd).filter((x) => x.rate > 0 && !x.idle); f.foePinned = sum(l.filter((x) => x.pin), (x) => x.g.toe * x.rate); f.foeRest = sum(l.filter((x) => !x.pin && x.used < x.g.toe), (x) => (x.g.toe - x.used) * x.rate); }       // the defender tells what was pinned or held back
    ra = E.assault(G(s), f); rd = E.assault(G(o), dd); const part = (x) => x && [x.pct, x.lost, x.guns, !!x.captured, x.prisoners, x.retreat]; same("assault column", ra.final, rd.final, `raw ${ra.me.raw}:${ra.them.raw} / ${rd.them.raw}:${rd.me.raw}, size ${ra.mySize}:${f.foeSize}, shifts ${ra.col.shifts.map((x) => `${x.why} ${x.n}`).join(", ")} / ${rd.col.shifts.map((x) => `${x.why} ${x.n}`).join(", ")}`);
    if (ra.final === rd.final) { same("assault, attacker's result", part(ra.A), part(rd.A), `column ${ra.final}`); same("assault, defender's result", part(ra.D), part(rd.D), `column ${ra.final}`); }
    if (rd.yieldA || ra.yieldD) { P.say(`${T}: the defender surrenders`); yieldTo(o, T, "morale"); return "gone"; } if (ra.yieldA) { P.say(`${T}: the attackers surrender`); const hs = Object.keys(f.hexes).filter((h) => f.hexes[h]); for (const h of hs) yieldTo(s, h, "morale"); return null; } if (ra.final == null || rd.final == null) { P.count("assault not possible: no column"); P.say(`${T}: no column, ${[...(ra.notes || []), ...(ra.barred || []), ...(rd.barred || [])].join(" ")} raw ${ra.me && ra.me.raw}:${ra.them && ra.them.raw} noDef ${f.noDef} pinned ${f.pinnedAll}`); return null; }
    if (rd.D.retreat) {                                                                     // 15.82: every hex refused costs 10% more
      const most = rd.D.retreat, stand = field && field.terrain === "major_city" && brain(o) && brain(o).stand ? brain(o).stand(T, most) : false, can = stand ? 0 : Math.min(most, room(o, T, most));
      if (stand) { rd.D.retreat = ra.D.retreat = 0; P.count("retreat refused in a city"); } else if (can < most) { f.stay = dd.stay = most - can; ra = E.assault(G(s), f); rd = E.assault(G(o), dd); rd.D.retreat = ra.D.retreat = can; P.count("retreat refused"); }
    }
    const A = ra.A, D = rd.D; f.lose = lose(G(s), f, A.lost, "raw", A.guns); dd.lose = lose(G(o), dd, D.lost, "raw", D.guns); f.after = A.engaged ? "engaged" : "contact"; dd.after = A.engaged ? "engaged" : "contact"; f.won = false;
    const men = (g, x) => sum(E.ours(g, x).filter((y) => y.lost && ["infantry", "engineer"].includes(y.cat)), (y) => y.lost), jail = (who, r, x, h) => { const n = r.captured ? Math.min(men(G(who), x), Math.ceil(r.prisoners || 0)) : 0; return n > 0 ? { gotMen: n, gotHex: h } : {}; };
    Object.assign(f, jail(o, D, dd, from[0])); Object.assign(dd, jail(s, A, f, T)); if (D.retreat) dd.after = "none";
    const back = D.retreat > 0; if (back) f.won = true; if (M.shown && M.shown.raw != null) M.shown.raw = Math.max(0, M.shown.raw - D.lost);
    const okA = record(s, "assault", f); if (okA) record(o, "defence", dd); if (okA) P.say(`${T}: ${s} attacks, column ${E.assaultColumns[ra.final].label}, attacker loses ${A.lost}, defender ${D.lost}${D.retreat ? `, retreat ${D.retreat}` : ""}`); if (!okA) { P.count("assault not possible: refused"); P.say(`${T}: refused: ${P.why(E.recordFight(G(s), f)).join(" ")}`); return null; }
    if (back) return retreat(o, s, T, D.retreat) && !stands(s, T) ? "gone" : null; return stands(s, T) ? null : "gone";
  }
  /** Everything in a hex gives up. The winner gets the men as prisoners. */
  function yieldTo(o, h, why) {
    const s = other(o), ids = E.unitsIn(G(o), h).filter((u) => isTop(G(o), u)).map((u) => u.id); if (!ids.length) return; const a = act(o, `surrender: ${why}`, (g) => E.surrender(g, { ids, forced: true })); if (!a) return;
    const hex = [...P.fighters(s).keys()].sort((x, y) => P.dist(x, h) - P.dist(y, h))[0]; let n = Math.round(a.got.men); if (n > 0 && hex) { const have = (E.placeAt(G(s), hex).prisoners || 0); n = Math.min(n, Math.max(0, 25 - have)); if (n) act(s, "take prisoners", (g) => E.takePrisoners(g, { n, hex, from: [hex], reach: 3 }), { quiet: true }); }
  }
  /** Hexes a unit may go back to, n hexes from T, best first: away from the enemy, towards home, with room to stand. */
  function wayOut(o, u, T, n) {
    const g = G(o), z = P.trueZoc(o), hold = z.hold, home = o === "cw" ? 1 : -1, engaged = u.stage.contact === "engaged", best = E.map.search(g, { ids: [u.id], from: T, avoid: [...hold], stops: z.zoc, held: false, hops: n + 3 }), out = [];
    for (const [h, b] of best) { const far = P.dist(h, T); if (far < n || far > n + 1 || z.zoc.has(h)) continue; const near = Math.min(9, ...[...hold].map((x) => P.dist(x, h))); out.push({ h, v: near * 2 + home * (E.map.east(h) - E.map.east(T)) * 0.7 - b.cp * 0.2 + (P.camps(o).has(h) ? 1 : 0) }); }
    return out.sort((a, b) => b.v - a.v).slice(0, 8).map((x) => { const steps = []; for (let h = x.h; h !== T; h = best.get(h).from) steps.unshift(best.get(h).step); return { ...E.newPlan([u.id]), half: "enemy", startTerrain: E.map.groundAt(T), breakOff: engaged ? "engagedFree" : "none", steps: E.map.joined(steps) }; });
  }
  const legalOut = (o, u, T, n) => wayOut(o, u, T, n).find((p) => { const r = E.planMove(G(o), p); return r && r.legal; });
  /** How many hexes everybody in T can go back. */
  function room(o, T, n) { for (let k = n; k > 0; k--) if (tops(o, T).every((u) => legalOut(o, u, T, k))) return k; return 0; }
  /** The loser goes back n hexes away from the enemy. Units that cannot stay where they are. True when the hex is empty. */
  function retreat(o, s, T, n) {
    for (const u of tops(o, T)) { const p = legalOut(o, u, T, n) || (n > 1 && legalOut(o, u, T, 1)); if (!p || !P.move(o, "retreat", p, { quiet: true })) P.count("retreat not possible"); }
    return !P.fighters(o).has(T);
  }
  /** Before the assault a defender who should be giving ground goes back of his own will. */
  function slipAway(o, s, T) {
    if (brain(o)) { for (const u of tops(o, T)) { if (u.stage.pin) continue; const p = legalOut(o, u, T, 3) || legalOut(o, u, T, 2); if (p) P.move(o, "retreat before assault", { ...p, breakOff: u.stage.contact === "engaged" ? "engaged" : "contact" }, { quiet: true }); } return !stands(s, T); }
    const back = o === "cw" ? 1 : -1, i = idx(T); for (const u of tops(o, T)) { if (STAY.test(u.name) || u.stage.pin) continue; for (const k of [5, 3]) { const to = P.road[i + back * k]; if (to && P.march(o, "retreat before assault", [u.id], to, { half: "enemy", quiet: true, shy: true, breakOff: u.stage.contact === "engaged" ? "engaged" : "contact" })) break; } } return !tops(o, T).some((u) => sum(E.membersOf(G(o), u.id), (x) => E.toeOf(x)) > 0);
  }
  /** Does the defender go back before the assault? The simple player tosses a coin when he is the weaker. */
  const wants = (o, s, from, T, weaker) => (brain(o) && brain(o).slips ? brain(o).slips(T, from) : weaker && P.rand() < 0.5);
  /** One fight for T by another player's plan: what fires, what assaults. Returns "gone" when the hex is empty. */
  /** Is anybody left in T who has to be fought? A lone engineer counter is not a combat unit, but nobody may walk over it (8.13). */
  const stands = (s, T) => P.fighters(other(s)).has(T) || !!(brain(s) && brain(s).clears && P.loners(other(s)).has(T));
  M.fight = (s, from, T, o = {}) => {
    const d = other(s); field = ground(d, from, T);
    try {
      const [mine, his] = odds(s, from, T); if (wants(d, s, from, T, his > 0 && mine > 1.5 * his) && slipAway(d, s, T)) { P.count("defender slipped away"); return "gone"; }
      const keep = o.storms && o.assault !== false ? kept(s, from, T, o.storms) : null; if (o.shell !== false) shell(s, from, T, o.guns, keep); if (o.tanks !== false) tanks(s, from, T, o.shoots, keep); if (!stands(s, T)) return "gone"; return o.assault === false ? null : assault(s, from, T, o.storms);
    } finally { field = null; }
  };
  /** Both sides may fight again in the same stage: a new Combat Segment (8.2, 11.25). */
  M.segment = () => { for (const s of P.SIDES) P[s] = E.commit(P[s], "New Combat Segment", [], (n) => E.newSegment(n)); };
  function fights(s) {
    const o = other(s), pushing = M.attacker() === s, mine = P.fighters(s), done = new Set(); let n = 0;
    for (const T of [...P.fighters(o).keys()].sort((a, b) => (s === "cw" ? idx(b) - idx(a) : idx(a) - idx(b)))) {
      if (n >= 6) break; const from = P.near(T).filter((h) => mine.has(h) && !done.has(h)); if (!from.length) continue; const [a, d] = odds(s, from, T); if (!pushing && a < 2.5 * d) continue; if (a < 1.1 * d && P.rand() > 0.15) { P.count("attack given up: too weak"); continue; } n++;
      field = ground(o, from, T);
      if (wants(o, s, from, T, d > 0 && a > 1.5 * d) && slipAway(o, s, T)) { P.count("defender slipped away"); follow(s, from, T); continue; }
      shell(s, from, T); tanks(s, from, T); if (P.fighters(o).has(T)) { if (assault(s, from, T) === "gone") follow(s, from, T); } else follow(s, from, T); from.forEach((h) => done.add(h));
    }
    field = null;
  }
  /** Move one of the attackers into the empty hex. Only the simple player does this at once; by 10.24 it waits for the next Movement Segment. */
  const follow = (s, from, T) => P.run(following(s, from, T));
  function* following(s, from, T) { if (P.zoc(s).hold.has(T)) return; for (const h of from) for (const u of tops(s, h)) if (sp(G(s), u) <= 5 && (E.workCpa(G(s), u.id) || 0) - spent(u) >= 2) { if (yield* P.marching(s, "move after combat", [u.id], T, { quiet: true, breakOff: "none" })) { if (!P.solo) takeOver(s); return; } } }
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
  M.close = (s) => { if (!P.fast && s === "cw" && G(s).ops === 3) for (let i = 0; i < 3; i++) P.safe("practice battle", drill, s); };
  M.land = (s) => { demolish(other(s)); moves(s); takeOver(s); fights(s); takeOver(s); };
  Object.assign(M, { shown: null, legalOut, follow, following, takeOver, recalled, recalling, demolish, retreat, tops, rows, afford, lose, useOf, kept, climbs, base, setField: (x) => { field = x; } });
  M.attackerNow = M.attacker; P.land = M; P.modules.push(M);
})(window.P);
