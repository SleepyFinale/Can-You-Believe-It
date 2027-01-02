/* Ports, Axis convoys, coastal shipping, the trucks at Tripoli, the fleet, Malta and the raids on convoys, for both players. */
(function (P) {
  "use strict";
  const E = window.CNA, { REF, SUPPLIES, TRUCKS, sum, normHex, validHex } = E, S = REF.sea, T = REF.supply.tons, KINDS = ["ammo", "fuel", "stores"], act = P.act, other = P.other, M = { name: "sea", both: ["sea"] }, G = (s) => P[s];
  const LAND = Object.keys(S.ports).filter((k) => S.ports[k].hexes.length), DOWN = ["bomb", "block", "ship", "mines"], HOME = ["Alexandria", "Aboukir", "Rosetta"], hexOf = (g, u) => P.hexOf(g, u), spent = (u) => u.stage.own + u.stage.enemy, isTop = (g, u) => !u.parent || !g.units[u.parent];
  const book = () => (P.ref.sea = P.ref.sea || { ships: {}, boxed: {}, shuttle: [], raids: 0 }), held = (name) => E.portOf(G("ax"), name).held, hexIn = (name) => S.ports[name].hexes[0], any = (o) => KINDS.concat("water").some((k) => o[k] > 0), near = (a, b) => Math.abs(a - b) < 1e-6;
  const same = (what, a, b, more) => { if (JSON.stringify(a) !== JSON.stringify(b)) P.note("check", what, `should be ${JSON.stringify(a)}, is ${JSON.stringify(b)}`, more); };
  /** Without the air module there are no planes, so this one brings a few for the strategic war. */
  const alone = () => { const m = P.modules.find((x) => x.name === "air"); return !m || !(m.air || m.setup || m.organize); };
  /** An action worked out and carried out on a copy: for things a player only does to put a record right. */
  const probe = (s, what, make, g = G(s)) => P.safe(what, () => { const a = make(g); P.count(`probe ${what}`); for (const t of P.why(a)) P.note("illegal", `probe ${what}`, t); return a.blocked ? null : E.enact(g, a); }, s);

  /* ---------- before play ---------- */
  /** The island as the scenario has it: levels and guns are ours to spread (60.46, 61.34, 62.36, 63.37). */
  function island(g) {
    const m = E.maltaStart(g), top = (k) => REF.air.off[k].max, order = ["Luqa", "Takali", "Hal Far", "Kalafrana", "Luqa", "Takali", "Hal Far", "Luqa", "Takali", "Safi", "Luqa", "Hal Far", "Safi", "Valetta"], lv = Object.fromEntries(E.MALTA.map((k) => [k, m.levels === "full" ? top(k) : 0])), aa = Object.fromEntries(E.MALTA.map((k) => [k, 0]));
    if (m.levels !== "full") for (let n = m.levels, i = 0; n > 0 && i < 200; i++) { const k = order[i % order.length]; if (lv[k] < top(k)) { lv[k]++; n--; } } const f = E.MALTA.filter((k) => lv[k]).sort((a, b) => lv[b] - lv[a]).slice(0, 4), all = f.reduce((n, k) => n + lv[k], 0); let rest = m.aa; f.forEach((k, i) => { aa[k] = i === f.length - 1 ? rest : Math.floor(m.aa * lv[k] / all); rest -= aa[k]; });
    return { lv, aa };
  }
  M.setup = (s) => {
    if (s === "ax") { { const g0 = G("ax"); for (const gt of g0.ops === 3 ? [g0.gt + 1, g0.gt + 2] : [g0.gt, g0.gt + 1]) plan(gt, true); } act(s, "place a coastal ship", (g) => E.placeShip(g, "A", "Tripoli")); return; }
    act(s, "Malta at the start", (g) => E.setMalta(g, island(g)));
    act(s, "the fleet at the start", (g) => { const id = E.setupOf(g).id; return E.setFleet(g, id, { ...E.openFleet(g, id), ...(id === "63" ? {} : { Dido: "Valetta", Lance: "Valetta", Jervis: "Valetta" }) }); });
  };

  /* ---------- ports ---------- */
  function holders() {
    const at = { cw: P.fighters("cw"), ax: P.fighters("ax") };
    for (const name of LAND) {
      const has = (s) => S.ports[name].hexes.some((h) => at[s].has(h)), was = E.portOf(G("cw"), name).held, who = has("cw") && !has("ax") ? "cw" : has("ax") && !has("cw") ? "ax" : was; if (!who || (was === who && held(name) === who)) continue;
      const old = E.portOf(G(other(who)), name); for (const s of P.SIDES) act(s, "port changes hands", (g) => E.fixPort(g, name, "held", who));
      for (const k of DOWN) if (E.portOf(G(who), name)[k] !== old[k]) act(who, "take over a port as it is", (g) => E.fixPort(g, name, k, old[k])); P.say(`${name} is now held by ${who}`);
    }
    const b = E.sea(G("ax")); for (const l of S.lanes) if (held(l.to) === "cw") for (const gt of new Set(b.convoys.filter((c) => c.lane === l.id).map((c) => c.gt))) if (E.lots(G("ax"), gt, l.id).length) act("ax", "cancel a convoy", (g) => E.cancelConvoy(g, gt, l.id));
  }
  const toeNear = (s, hex, d) => { let n = 0; for (const [h, l] of P.fighters(s)) if (P.dist(h, hex) <= d) n += sum(l, E.toeOf); return n; };
  /** Engineers clear mines and blocks, and block a harbor that will be lost. */
  function works(s) {
    for (const name of LAND) {
      const p = E.portOf(G(s), name); if (p.held !== s || E.portOf(G(other(s)), name).held === other(s)) continue; const hex = S.ports[name].hexes, crew = Object.values(G(s).units).filter((u) => E.canWork(u) && hex.includes(hexOf(G(s), u)) && !u.flags.working && !spent(u) && !u.stage.moved && E.toeOf(u) >= (u.hq ? 0 : 1)).map((u) => u.id);
      if (!crew.length) { if (p.mines || p.block || p.ship) P.count(`no engineers at ${name}`); continue; }
      const foe = toeNear(other(s), hex[0], 2), threat = P.zoc(s).zoc.has(hex[0]) && foe > 2 * toeNear(s, hex[0], 1), what = p.mines ? "mines" : threat && S.ports[name].block && E.portNow(G(s), name).level ? "block" : !threat && (p.block || p.ship) ? "unblock" : ""; if (!what) continue;
      const c = E.workCost(what, name), rich = ["ammo", "stores"].every((k) => E.have(G(s), hexOf(G(s), G(s).units[crew[0]]), k) >= c[k]); if (!rich) { P.count(`too few supplies to ${what} ${name}`); continue; } if (crew.length < c.units) { P.count(`too few engineers to ${what} ${name}`); continue; }
      const was = E.portNow(G(s), name).level, mines = Array.from({ length: p.mines }, P.d6), a = act(s, `harbor: ${what}`, (g) => E.harbor(g, { name, what, ids: crew.slice(0, c.units), dice: what === "mines" ? mines : [] }));
      if (a) same(`harbor: ${what}`, what === "block" ? was - 1 : what === "unblock" ? was + 1 : Math.max(0, S.ports[name].max - sum(DOWN, (k) => p[k]) + mines.filter((d) => d <= 3).length), E.portNow(G(s), name).level, name);
      if (a) for (const k of DOWN) { const v = E.portOf(G(s), name)[k]; if (E.portOf(G(other(s)), name)[k] !== v) act(other(s), "note the state of an enemy port", (g) => E.fixPort(g, name, k, v)); }
    }
  }
  /** An engineer battalion, detached if it must be, walks to the port that needs one most. */
  function* sendCrew(s) {
    const g = G(s), b = book(), crews = (b.crew = b.crew || {}), down = LAND.filter((k) => E.portOf(g, k).held === s && !P.zoc(s).zoc.has(hexIn(k)) && DOWN.slice(1).some((d) => E.portOf(g, k)[d])), name = down[0]; if (!name) { delete crews[s]; return; }
    const able = (u) => u && E.canWork(u) && !u.hq && validHex(hexOf(g, u)) && !spent(u) && !u.stage.moved && !u.flags.working && E.toeOf(u) >= 1 && P.dist(hexOf(g, u), hexIn(name)) < 60, all = Object.values(g.units).filter(able); let u = g.units[crews[s]]; if (u && !able(u)) return;
    if (!u) { u = all.sort((x, y) => P.dist(hexOf(g, x), hexIn(name)) - P.dist(hexOf(g, y), hexIn(name)))[0]; if (!u) return; crews[s] = u.id; }
    P.ref.hold = [...new Set([...(P.ref.hold || []), s + u.id])]; if (hexOf(g, u) === hexIn(name)) return;
    if (!isTop(g, u) && !act(s, "a unit is detached", (n) => E.detach(n, { id: u.id }), { quiet: true })) return; yield* P.marching(s, "engineers go to a port", [u.id], hexIn(name), { shy: true, quiet: true });
  }
  /** Air attacks on ports, when no air module plays them: a raid every fourth Game-Turn, worked out on table 41.5. */
  function portRaids() {
    const g = P.cw; if (!alone() || g.ops !== 2 || g.gt % 4 || g.gt < 5) return; const s = g.gt % 8 ? "ax" : "cw", list = Object.keys(S.ports).filter((k) => E.portOf(G(s), k).held === s && E.portNow(G(s), k).level > 0 && !E.portNow(G(s), k).closed && !["Aboukir", "Rosetta"].includes(k)), name = P.pick(list); if (!name) return;
    const res = E.strike("bomb", "air_facility_or_port", 150, 0, P.d66()).result || 0, mines = S.ports[name].box || P.d6() > 2 ? 0 : 1; if (!res && !mines) return; const was = E.portNow(G(s), name).level; if (act(s, "port bombed or mined", (x) => E.hitPort(x, { name, levels: res, mines }))) { same("port bombed or mined", Math.max(0, Math.max(0, was - res) - mines), E.portNow(G(s), name).level, name); book().bombed = { s, name, bomb: E.portOf(G(s), name).bomb, at: E.stageKey(G(s)) }; }
  }
  /** 55.18: a level lost to bombs comes back in each stage without a new loss. */
  function mends() { const b = book().bombed; if (!b) return; const p = E.portOf(G(b.s), b.name); if (b.at !== E.stageKey(G(b.s)) && p.hitAt === b.at && p.held === b.s) { const n = E.ordOf(G(b.s)) - E.ordOf({ gt: +b.at.split("/")[0], ops: +b.at.split("/")[1] }); same("55.18 bomb damage mends", Math.max(0, b.bomb - Math.max(0, n - 1)), p.bomb, `${b.name}, ${n} stages`); } if (!p.bomb) delete book().bombed; }

  /* ---------- planning convoys ---------- */
  const GOAL = { ammo: 2400, fuel: 24000, stores: 6000 };
  const stockAt = (name) => { const g = G("ax"), R = S.ports[name]; return R.box ? { ...E.sea(g).box[R.box] } : Object.fromEntries(KINDS.map((k) => [k, Number((g.stocks[hexIn(name)] || {})[k]) || 0])); };
  /** So many tons of what a port lacks most, as a share of the goal. */
  function mix(room, have, scale = 1) {
    const out = { ammo: 0, fuel: 0, stores: 0 }, lack = Object.fromEntries(KINDS.map((k) => [k, Math.max(0, GOAL[k] * scale - (have[k] || 0)) * T[k]])), all = sum(KINDS, (k) => lack[k]), share = (k) => (all > room ? lack[k] / all : all ? lack[k] / room : 0);
    for (const k of KINDS) { out[k] = Math.max(0, Math.floor(Math.floor(room) * share(k) / T[k])); have[k] = (have[k] || 0) + out[k]; } return out;
  }
  const loaded = (gt) => sum(S.lanes, (l) => E.convoyInfo(G("ax"), gt, l.id).tons);
  function plan(gt, early = false, die = 0) {
    if (gt > 111) return; const g0 = G("ax");
    if (!E.sea(g0).turns[gt]) {
      const d = die || P.d6(), letter = S.levels[gt] ? undefined : "C"; if (!act("ax", "roll the convoy tonnage", (g) => E.rollConvoy(g, { gt, die: d, letter, early }))) return;
      const t = E.shipping(G("ax"), gt), c = S.capacity[t.letter]; same("56.5 convoy tonnage", 1000 * Math.ceil((c.fixed + c.per * d) / 1000), t.tons, `level ${t.letter}, die ${d}`); if (S.levels[gt]) same("56.4 convoy level", S.levels[gt], t.letter);
    }
    const lanes = S.lanes.filter((l) => E.laneOpen(G("ax"), l, gt) && (gt > 2 || [2, 3, 6].includes(l.id)) && held(l.to) !== "cw"), pick = (to) => { const l = lanes.filter((x) => x.to === to); return l.length ? l[gt % l.length].id : 0; }, load = (o) => act("ax", "load a convoy", (g) => E.loadConvoy(g, { gt, early, amounts: {}, rp: {}, ...o }));
    // Replacement Points first: men to Benghazi while it is safe and whole, the rest to Tripoli, no more than six Stacking Points a stage while there is room.
    const used = {}, spFor = { Tripoli: 6, Benghazi: E.portNow(G("ax"), "Benghazi").men && toeNear("cw", "A4827", 25) < 1 ? 1 : 0, Bizerta: 0 };
    for (const [p, all] of E.loose(G("ax"), gt)) {
      const x = REF.production.items[p.item], sp = x.truck ? S.sp.truck : S.sp.point; let k = all; for (const cap of [1, 10 / 6]) for (const to of x.cat === "infantry" ? ["Benghazi", "Tripoli"] : ["Tripoli"]) for (const ops of [1, 2, 3]) {
        const lane = pick(to); if (!lane || !k) continue; const key = `${to}${ops}`, room = Math.floor((spFor[to] * (to === "Tripoli" ? cap : 1) - (used[key] || 0)) / sp + 1e-9), n = Math.min(k, room, Math.floor((E.shipping(G("ax"), gt).tons - loaded(gt)) / E.tonsOf(p.item) + 1e-9)); if (n < 1) continue;
        if (load({ lane, ops, rp: { [p.id]: n } })) { k -= n; used[key] = (used[key] || 0) + n * sp; } }
      if (k) P.count("Replacement Points without room in a convoy", k);
    }
    const est = {}, need = (to) => (est[to] = est[to] || (() => { const h = stockAt(to); for (const c of E.sea(G("ax")).convoys.filter((y) => E.laneOf(y.lane).to === to)) for (const k of KINDS) h[k] += c[k]; return h; })());
    const east = held("Tobruk") === "ax" && E.portNow(G("ax"), "Tobruk").level > 0 && toeNear("cw", hexIn("Tobruk"), 4) < 1, ports = [["Tobruk", 1], ["Benghazi", east ? 0.35 : 1.5], ...(E.sea(G("ax")).open ? [["Bizerta", 0.3]] : []), ["Tripoli", 1]];
    for (const [to, scale] of ports) for (const ops of [1, 2, 3]) {
      const lane = pick(to); if (!lane || (to !== "Tripoli" && to !== "Bizerta" && toeNear("cw", hexIn(to), 3) > toeNear("ax", hexIn(to), 1))) continue; const left = E.shipping(G("ax"), gt).left; if (left < 8) break; const room = to === "Tripoli" && ops === 3 ? Math.min(left, 15000) : E.roomFor(G("ax"), { gt, lane, ops }), want = to === "Tripoli" ? Math.min(room, Math.ceil(left / (4 - ops))) : room;
      let amounts = mix(want, need(to), scale); if (to === "Tripoli" && ops === 3 && sum(KINDS, (k) => amounts[k] * T[k]) < left / 2) amounts = { ammo: Math.floor(want * 0.35 / T.ammo), fuel: Math.floor(want * 0.45 / T.fuel), stores: Math.floor(want * 0.19) };
      if (any(amounts)) load({ lane, ops, amounts });
    }
    const t = E.shipping(G("ax"), gt); if (loaded(gt) > t.tons + 1e-6) P.note("check", "56.22 convoys", `${loaded(gt)} tons in convoys of ${t.tons}`);
    if (!P.solo && gt % 9 === 4 && t.left < 8) {                                                                              // the player changes his mind before the phase ends
      const c = E.lots(G("ax"), gt).find((x) => KINDS.some((k) => x[k] > 0) && !Object.keys(x.rp).length); if (c && act("ax", "take cargo out again", (g) => E.unloadConvoy(g, c.id))) { const back = E.cargoTons(c); if (!near(E.shipping(G("ax"), gt).left, t.left + back)) P.note("check", "take cargo out again", `${E.shipping(G("ax"), gt).left} tons free, should be ${t.left + back}`); load({ lane: c.lane, ops: c.ops, amounts: { ammo: c.ammo, fuel: c.fuel, stores: c.stores } }); }
    }
  }
  /** What comes ashore this stage, and at Tripoli what a level G convoy could not land elsewhere. */
  function land() {
    for (const c0 of E.dueLots(G("ax"))) {
      const own = E.laneOf(c0.lane).to, G7 = (E.sea(G("ax")).turns[c0.gt] || {}).letter === "G";
      for (const to of own !== "Tripoli" && G7 ? [own, "Tripoli"] : [own]) {
        const c = E.sea(G("ax")).convoys.find((x) => x.id === c0.id); if (!c || held(own) === "cw") break; const x = E.landable(G("ax"), c, to); if (!KINDS.some((k) => x[k] > 0) && !Object.keys(x.rp).length) { P.count(`nothing can land at ${to}`); continue; }
        const was = stockAt(to), port = E.portNow(G("ax"), to).use; if (!act("ax", "convoy lands", (g) => E.landConvoy(g, c.id, x, to))) continue; const now = stockAt(to), after = E.portNow(G("ax"), to);
        for (const k of KINDS) if (!near(now[k], was[k] + x[k])) P.note("check", "convoy lands", `${to}: ${k} ${was[k]} and ${x[k]} landed make ${now[k]}`); if (!near(after.use.in, port.in + sum(KINDS, (k) => x[k] * T[k]))) P.note("check", "55.14 tons landed", `${port.in} to ${after.use.in}`); if (after.use.in + after.use.out > after.cap + 1e-6) P.note("check", "55.14 port over its tonnage", `${to} ${after.use.in + after.use.out} of ${after.cap}`);
        const left = E.sea(G("ax")).convoys.find((y) => y.id === c.id); if (left) for (const k of KINDS) if (!near(left[k], c[k] - x[k])) P.note("check", "convoy lands", `${k} left aboard ${left[k]}`);
      }
    }
  }

  /* ---------- the boxes off the map ---------- */
  const inBox = (u, box) => u.cls === "convoy" && !u.trip && !validHex(normHex(u.hex)) && E.campOf(G("ax"), u) === box && !u.parent;
  function* boxes() {
    const b = book(), key = E.stageKey(G("ax")), free = (id) => { const u = G("ax").units[id]; return u && !spent(u) && !u.stage.moved && b.boxed[id] !== key; }, go = (id, o) => { const a = act("ax", "trucks travel off the map", (g) => E.travel(g, { id, ...o }), { quiet: true }); if (a) delete b.boxed[id]; else P.count("trucks cannot leave the box or the edge"); return a; };
    if (!P.solo) for (const u of Object.values(G("ax").units)) if (u.cls === "convoy" && !u.parent && !validHex(normHex(u.hex)) && !u.trip && !E.campOf(G("ax"), u)) act("ax", "trucks wait in a box", (g) => E.toBox(g, u.id, "Tripoli"));
    if (!P.solo && G("ax").gt % 25 === 3 && G("ax").ops === 1) { const u = Object.values(G("ax").units).find((x) => inBox(x, "Tripoli")); if (u) probe("ax", "trucks wait in a box", (g) => E.toBox(g, u.id, "Tunis")); }
    for (const u of Object.values(G("ax").units).filter((x) => x.cls === "convoy" && x.trip && !spent(x))) { const on = go(u.id, !P.solo && G("ax").gt % 20 === 7 && u.trip.done === 1 && u.trip.to === "the map" && !b.turned ? ((b.turned = true), { back: true }) : {}); if (!on && P.solo) P.left(`${u.name} stands still on the way to ${u.trip.to}: ${P.why(E.travel(G("ax"), { id: u.id })).join(" ")} See the Campaign page.`); }
    // Loaded trucks leave in the stage after they were loaded (8.88).
    if (b.tunis && !G("ax").units[b.tunis]) b.tunis = "";
    for (const u of Object.values(G("ax").units).filter((x) => inBox(x, "Tripoli") && E.truckTotal(x) >= 1)) {
      if (!free(u.id)) continue; const g = G("ax"), full = any(u.cargo) && (!!b.boxed[u.id] || E.loadOf(u) > 0.6), dest = mapDump(); if (b.tunis === u.id && full) continue;
      if (!full) { if (!b.tunis && E.sea(g).open && sum(KINDS, (k) => E.sea(g).box.Tunis[k] * T[k]) > 300 && go(u.id, { to: "Tunis" })) b.tunis = u.id; continue; }
      if (P.solo && dest) { const a = E.travel(g, { id: u.id, to: "the map" }); if (a.issues.some((i) => i.level === "cost" && /stand still on the way/.test(i.text))) { P.left(`${u.name} waits in Tripoli: there is not enough fuel for the way to the map.`); continue; } }
      if (dest && go(u.id, { to: "the map" })) { P.ref.route = P.ref.route || {}; P.ref.route[`ax${u.id}`] = dest; if (!b.shuttle.includes(u.id) && b.shuttle.length < 10) b.shuttle.push(u.id); }
    }
    for (const u of Object.values(G("ax").units).filter((x) => inBox(x, "Tunis"))) if (free(u.id) && (b.boxed[u.id] || G("ax").gt % 4 === 0) && go(u.id, { to: "Tripoli" }) && b.tunis === u.id && !any(u.cargo)) b.tunis = "";
    // Empty stacks of the shuttle go back for more.
    b.shuttle = b.shuttle.filter((id) => G("ax").units[id] && !G("ax").units[id].parent); for (const id of b.shuttle) { const u = G("ax").units[id], h = hexOf(G("ax"), u); if (!validHex(h) || spent(u) || E.truckLoad(u.cargo, u.trucks) > 0.5) continue; const lack = Math.floor(24 * E.truckTotal(u) - (u.cargo.fuel || 0) - u.fuel), left = Math.floor(E.have(G("ax"), h, "fuel")) - 200; if (h !== "A2802" && lack > 0 && E.placeAt(G("ax"), h).dump === "real") { if (left < lack) continue; act("ax", "fuel for the way back", (g) => E.transfer(g, { id, hex: h, dir: "load", amounts: { ...E.noStock(), fuel: lack, water: Math.max(0, Math.floor(Math.min(6 * E.truckTotal(u) - (u.cargo.water || 0), E.have(G("ax"), h, "water")))) } }), { quiet: true }); } if (h === "A2802") go(id, { to: "Tripoli" }); else yield* P.marching("ax", "empty trucks go back", [id], "A2802", { convoy: true, quiet: true, cp: E.workCpa(G("ax"), id) || 0 }); }
  }
  /** The trucks left in the boxes load for the next stage, or unload what they brought from Tunis. */
  function boxLoads() {
    const b = book(); let n = 0; for (const u of Object.values(G("ax").units).filter((x) => (inBox(x, "Tripoli") || inBox(x, "Tunis")) && E.truckTotal(x) >= 1)) {
      const tunis = inBox(u, "Tunis"); if (n >= 14) break; if (spent(u) || u.stage.moved) continue; if (b.boxed[u.id] || (b.tunis === u.id && !tunis && KINDS.some((k) => u.cargo[k] >= 1))) { if (!tunis && b.tunis === u.id && move("Tripoli", u.id, "unload", Object.fromEntries(KINDS.map((k) => [k, Math.floor(u.cargo[k] || 0)])))) { b.tunis = ""; n++; } continue; }
      const stock = stockAt(tunis ? "Bizerta" : "Tripoli"), take = fill(u, tunis ? stock : { ...stock, fuel: Math.max(0, stock.fuel - 600) }, tunis ? "" : mapDump()); if (any(take) && move(tunis ? "Tunis" : "Tripoli", u.id, "load", take)) n++;
    }
  }
  /** The nearest dump of ours along the road from A2802 on that is worth filling. */
  function mapDump() { const g = G("ax"), foe = P.zoc("ax"), edge = "A2802", st = g.stocks[edge] || {}; if (!foe.zoc.has(edge) && (P.camps("ax").get(edge) || []).some((u) => u.cls !== "convoy" && E.toeOf(u) > 0) && KINDS.some((k) => (st[k] || 0) < { ammo: 300, fuel: 3000, stores: 300 }[k])) return edge; for (const h of P.road.slice(5)) { if (foe.zoc.has(h) || foe.hold.has(h)) return ""; if (E.placeAt(g, h).dump === "real" && (P.camps("ax").has(h) || h === "A4827")) return h; } return ""; }
  /** Water and fuel for the trucks themselves, then what the place they go to lacks most until they are full. */
  function fill(u, stock, dest) {
    const n = E.truckTotal(u), out = E.noStock(), have = dest ? (G("ax").stocks[dest] || {}) : {}, fits = (x) => E.truckLoad(Object.fromEntries(SUPPLIES.map((k) => [k, (u.cargo[k] || 0) + x[k]])), u.trucks) <= 1; out.water = Math.max(0, Math.floor(4 * n - (u.cargo.water || 0))); out.fuel = Math.max(0, Math.floor(Math.min(stock.fuel, 12 * n - (u.cargo.fuel || 0)))); if (!fits(out)) return E.noStock();
    for (const k of KINDS.slice().sort((a, b) => (have[a] || 0) / GOAL[a] - (have[b] || 0) / GOAL[b])) { let lo = 0, hi = Math.floor(Math.max(0, stock[k] - out[k])) + 1; while (hi - lo > 1) { const m = Math.floor((lo + hi) / 2); if (fits({ ...out, [k]: out[k] + m })) lo = m; else hi = m; } out[k] += Math.min(lo, Math.floor(GOAL[k] / 3)); } return out;
  }
  function move(box, id, dir, amounts) {
    const u0 = G("ax").units[id], b0 = { ...E.sea(G("ax")).box[box] }; const a = act("ax", dir === "load" ? "trucks load in a box" : "trucks unload in a box", (g) => E.boxTrucks(g, { box, id, dir, amounts })); if (!a) return null; book().boxed[id] = E.stageKey(G("ax"));
    const u = G("ax").units[id], b = E.sea(G("ax")).box[box], k = dir === "load" ? 1 : -1; for (const s of KINDS) if (!near(u.cargo[s], (u0.cargo[s] || 0) + k * (amounts[s] || 0)) || !near(b[s] + k * (amounts[s] || 0), b0[s])) P.note("check", "trucks in a box", `${s}: box ${b0[s]} to ${b[s]}, trucks ${u0.cargo[s]} to ${u.cargo[s]}`); return a;
  }

  /* ---------- Axis coastal ships ---------- */
  /** Sea hexes and off-map boxes between two ports, as counted on the map: a tenth more than the straight line. Tripoli is two boxes from the edge near Nofilia. */
  const EDGE = "A2703", hexesTo = (a, b) => (P.solo && E.map.seaWay(a, b)) || Math.max(1, Math.ceil(1.1 * P.dist(a, b)));
  const seaway = (a, b) => { const A = S.ports[a] && S.ports[a].box, B = S.ports[b] && S.ports[b].box; if (A && B) return { boxes: 2, hexes: 0 }; const x = A ? EDGE : hexIn(a), y = B ? EDGE : hexIn(b), box = A || B; return { boxes: box ? (box === "Tunis" ? 4 : 2) : 0, hexes: hexesTo(x, y) }; };
  const openTo = (name) => { const r = E.portNow(G("ax"), name); return r.held === "ax" && !r.closed && r.level > 0 && !(hexIn(name) && P.zoc("ax").hold.has(hexIn(name))); };
  const takes = (name, s) => { const h = hexIn(name), c = h ? E.capacity(G("ax"), h) : null; return c ? Math.max(0, c[s] - (Number((G("ax").stocks[h] || {})[s]) || 0) - E.landedOf(G("ax"), h, s)) : Infinity; };
  function ships() {
    const b = book();
    for (const k of Object.keys(S.ships)) for (let leg = 0; leg < 4; leg++) {
      const x = E.ship(G("ax"), k), left = 50 - x.cp, at = x.at; let v = b.ships[k]; if (left < 5) break;
      if (P.solo && !S.ports[at] && !v) { P.left(`Coastal ship ${k} is at sea and I do not know where to. Move it on the Ports page.`); break; }
      if (!S.ports[at] && !v) v = b.ships[k] = { to: "Tripoli", boxes: 2, hexes: 30 }; if (v && !openTo(v.to)) { const to = ["Benghazi", "Tripoli"].find(openTo); if (to === "Tripoli" && v.to !== to && !v.boxes) v = { to, boxes: 2, hexes: v.hexes + hexesTo(EDGE, hexIn(v.to) || EDGE) }; else if (P.solo && (v.boxes || !S.ports[v.to] || !S.ports[to] || S.ports[to].box || S.ports[v.to].box)) { P.left(`Coastal ship ${k} was on its way to ${v.to}, which is closed to it. Send it on yourself, on the Ports page.`); break; } else v = { to, boxes: v.boxes, hexes: v.hexes + (P.solo ? hexesTo(hexIn(v.to), hexIn(to)) : 10) }; b.ships[k] = v; }
      if (v && v.to === at) v = b.ships[k] = null;          // sent on to the port where it lies
      const fwd = ["Tobruk", "Bardia", "Sollum", "Derna", "Mersa Matruh"].filter((n) => n !== at && openTo(n) && toeNear("cw", hexIn(n), 3) < 1);
      let load = null; if (!v) {
        if (x.n) { const off = Math.floor(Math.min(x.n, E.portNow(G("ax"), at).left / T[x.s], takes(at, x.s))); if (off > 0 && openTo(at)) { if (!sail(k, { off })) break; continue; } if (openTo(at) && takes(at, x.s) > 0 && !(at === "Benghazi" && fwd.length)) break; }
        const to = at === "Tripoli" ? ["C", "D"].includes(k) && E.sea(G("ax")).open && E.sea(G("ax")).box.Tunis.fuel > 4000 && !x.n && G("ax").gt % 3 === 0 ? "Bizerta" : ["Benghazi", "Zuetina", "Ras el Ali", "Nofilia"].find(openTo) : at === "Benghazi" && (["C", "D"].includes(k) || x.n) ? fwd[0] : at === "Benghazi" || at === "Bizerta" ? "Tripoli" : openTo("Benghazi") ? "Benghazi" : "Tripoli"; if (!to) break;
        if (!x.n && openTo(at) && !(at === "Tripoli" && to === "Bizerta") && ["Tripoli", "Bizerta"].concat(fwd.length ? ["Benghazi"] : []).includes(at)) {
          const have = stockAt(to), mine = stockAt(at), s = KINDS.filter((q) => mine[q] > (S.ports[at].box ? (q === "fuel" ? 800 : 0) : GOAL[q] / 4) && takes(to, q) > 0).sort((p, q) => have[p] / GOAL[p] - have[q] / GOAL[q])[0]; if (s) { const n = Math.floor(Math.min(E.shipMost(k, s), mine[s] - (S.ports[at].box ? (s === "fuel" ? 800 : 0) : GOAL[s] / 4), E.portNow(G("ax"), at).left / T[s], takes(to, s))); if (n > 0) load = { s, n }; } if (!load) break;
        } else if (!x.n && ["Tripoli", "Benghazi"].includes(at) && !(at === "Tripoli" && to === "Bizerta") && !(at === "Benghazi" && to === "Tripoli")) break;
        v = b.ships[k] = { to, ...seaway(at, to) };
      }
      const pay = load ? 5 : 0, cargo = load || (x.n ? { s: x.s, n: x.n } : null), all = v.boxes * 12.5 + v.hexes; let cp = left - pay;
      if (all <= cp && v.boxes + x.boxes <= 4) { const off = cargo && all + 5 <= cp ? Math.floor(Math.min(cargo.n, E.portNow(G("ax"), v.to).left / T[cargo.s], takes(v.to, cargo.s))) : 0; if (!sail(k, { ...(load || {}), to: v.to, boxes: v.boxes, hexes: v.hexes, ...(off > 0 ? { off } : {}) })) break; b.ships[k] = null; if (cargo && !off) break; }
      else { const box = Math.min(v.boxes, 4 - x.boxes, Math.floor(cp / 12.5)); cp -= box * 12.5; const hexes = box < v.boxes ? 0 : Math.min(v.hexes, Math.floor(cp)); if (!box && !hexes) break; if (!sail(k, { ...(load || {}), to: "At sea", boxes: box, hexes })) break; v.boxes -= box; v.hexes -= hexes; break; }
    }
  }
  function sail(k, o) { const was = E.ship(G("ax"), k).cp, a = act("ax", "coastal ship", (g) => E.sail(g, { ship: k, ...o })), want = (o.n ? 5 : 0) + (o.off ? 5 : 0) + (o.hexes || 0) + 12.5 * (o.boxes || 0); if (a && !near(E.ship(G("ax"), k).cp - was, want)) P.note("check", "56.31 CP of a ship", `${E.ship(G("ax"), k).cp - was}, should be ${want}`); return a; }

  /* ---------- Commonwealth shipping ---------- */
  function coast() {
    const g0 = G("cw"), f = new Map(E.forecast(g0).map((r) => [r.hex, r])); if (E.portOf(g0, "Alexandria").held !== "cw") return;
    for (const name of LAND) {
      if (HOME.includes(name) && !(name === "Rosetta" && g0.gt % 20 === 1)) continue; const g = G("cw"), r = E.portNow(g, name), hex = hexIn(name); if (r.held !== "cw" || r.left < 10 || !(P.camps("cw").has(hex) || HOME.includes(name)) || P.zoc("cw").zoc.has(hex)) continue; const cap = E.endless(g, hex) ? null : E.capacity(g, hex), row = f.get(hex), have = {}, amounts = {}; let room = Math.min(r.left, E.portNow(g, "Alexandria").left);
      for (const k of SUPPLIES) { const was = Number((g.stocks[hex] || {})[k]) || 0, goal = k === "water" ? (row && row.water.have !== Infinity ? 2 * row.water.all : 0) : GOAL[k] / 2; have[k] = Math.max(0, Math.min(goal - was, cap ? cap[k] - was - E.landedOf(g, hex, k) : 1e9)); }
      const all = sum(SUPPLIES, (k) => have[k] * T[k]), part = all > room ? room / all : 1; for (const k of SUPPLIES) { amounts[k] = Math.floor(have[k] * part); } if (!any(amounts)) continue;
      const was = E.have(g, hex, "stores"); if (act("cw", "supplies by sea", (x) => E.coastal(x, { from: "Alexandria", to: name, amounts })) && !E.endless(g, hex) && !near(E.have(G("cw"), hex, "stores"), was + amounts.stores)) P.note("check", "supplies by sea", `stores ${was} and ${amounts.stores} make ${E.have(G("cw"), hex, "stores")}`);
    }
  }
  /** One transfer of troops a port each stage, and trucks that still stand at Alexandria. */
  function troops() {
    const fine = (name) => { const g = G("cw"), r = E.portNow(g, name); return r.held === "cw" && r.men && !P.zoc("cw").hold.has(hexIn(name)) && E.portOf(g, name).movedAt !== E.stageKey(g); }, dest = ["Benghazi", "Tobruk", "Mersa Matruh"].find((k) => fine(k) && P.camps("cw").has(hexIn(k)));
    const rested = (u) => { const g = G("cw"), all = E.membersOf(g, u.id); return isTop(g, u) && !u.rp && u.cls !== "squad" && !u.train && !(P.ref.hold || []).includes(`cw${u.id}`) && !all.some((m) => spent(m) || m.stage.moved || m.flags.working || m.stage.train || m.stage.reserve || m.train || m.school) && E.workCpa(g, u.id) != null; };
    const run = (what, from, to, u) => { const was = E.portNow(G("cw"), to), x = E.seaLoad(G("cw"), [u.id]); if (!act("cw", what, (g) => E.seaMove(g, { ids: [u.id], from, to }))) return; const now = E.portNow(G("cw"), to), v = G("cw").units[u.id]; same("30.55 a transfer costs the whole CPA", E.workCpa(G("cw"), u.id) || 0, v.stage.own, u.name); if (hexOf(G("cw"), v) !== hexIn(to)) P.note("check", what, "not in the port"); if (!near(now.use.spIn, was.use.spIn + x.sp)) P.note("check", what, `Stacking Points ${was.use.spIn} and ${x.sp} make ${now.use.spIn}`); };
    if (dest && fine("Alexandria")) {
      const g = G("cw"), r = E.portNow(g, dest), here = Object.values(g.units).filter((u) => S.ports.Alexandria.hexes.includes(normHex(u.hex)) && rested(u)), men = here.filter((u) => !E.isConvoy(u) && E.toeOf(u) > 0 && E.isCombat(u) && !/garrison|\bAA\b|training/i.test(u.name)).find((u) => { const x = E.seaLoad(g, [u.id]); const at = hexIn(dest), there = Object.values(g.units).filter((y) => isTop(g, y) && normHex(y.hex) === at), most = (REF.terrain[E.map.groundAt(at)] || {}).stack; return !(most != null && E.stackIn(g, at, [...there, u]) > most) && x.sp <= r.spIn && x.tons <= r.left && x.tons + r.use.in + r.use.out <= Math.floor(r.base * (1 - 0.1 * Math.floor(x.sp))) && !(r.crowded && x.sp > r.spIn); }); if (men) run("troops by sea", "Alexandria", dest, men);
      const t = Object.values(G("cw").units).find((u) => E.isConvoy(u) && u.cls === "convoy" && S.ports.Alexandria.hexes.includes(normHex(u.hex)) && rested(u) && E.truckTotal(u) >= 1 && E.seaLoad(G("cw"), [u.id]).tons <= Math.min(E.portNow(G("cw"), dest).left, E.portNow(G("cw"), "Alexandria").left)); if (t) run("trucks by sea", "Alexandria", dest, t);
    }
    if (G("cw").ops === 3 && G("cw").gt % 5 === 0) for (const from of ["Tobruk", "Mersa Matruh"]) if (fine(from) && fine("Alexandria")) { const u = Object.values(G("cw").units).find((x) => normHex(x.hex) === hexIn(from) && !E.isConvoy(x) && rested(x) && x.max > 0 && E.toeOf(x) > 0 && E.ownStrength(x) < x.max / 2 && E.seaLoad(G("cw"), [x.id]).sp <= E.portNow(G("cw"), from).spOut); if (u) { run("worn troops go back by sea", from, "Alexandria", u); break; } }
  }

  /* ---------- the fleet ---------- */
  const ledger = () => (book().ledger = book().ledger || {});
  /** 30.16 and 30.25 counted by hand, stage by stage: two stages in port for each at sea, two in Alexandria after firing. */
  function countShips() { const g = G("cw"), l = ledger(); for (const x of E.fleet(g)) { const y = l[x.name]; if (y && !x.sunk && y.at !== E.stageKey(g)) { const was = y.x, sea = validHex(was.at), want = sea ? { sea: was.sea + 1, owe: was.owe + 2 } : { sea: 0, owe: /^to:/.test(was.at) ? was.owe : Math.max(0, was.owe - 1) }; same("30.16 stages at sea and in port", want, { sea: x.sea, owe: x.owe }, x.name); } } }
  const keepShips = () => { const g = G("cw"); book().ledger = Object.fromEntries(E.fleet(g).filter((x) => !x.sunk).map((x) => [x.name, { at: E.stageKey(g), x: { at: x.at, sea: x.sea, owe: x.owe } }])); };
  function fleet() {
    countShips(); if (E.shipsDue(G("cw")).length) act("cw", "ships arrive", (g) => E.landShips(g)); const g = G("cw"), all = E.fleet(g).filter((x) => !x.sunk && !x.placed), sea = all.filter((x) => validHex(x.at)), home = sea.filter((x) => (x.alx > 0 && !x.fired) || x.sea >= 2 || x.hit > 0 || !P.fighters("ax").has(x.at)); if (E.ordOf(g) < E.fleetFree(g)) return;
    if (home.length) act("cw", "ships go home", (x) => E.assignShips(x, { ids: home.map((y) => y.name), to: "Alexandria" }));
    const ready = E.fleet(G("cw")).filter((x) => !x.sunk && !x.placed && x.at === "Alexandria" && !x.owe && !x.alx && !x.held && !x.hit && !x.fix), hex = target(); if (hex && ready.length > 2 && !["sandstorm", "rainstorm"].includes(g.weather.kind)) act("cw", "ships sail to bombard", (x) => E.assignShips(x, { ids: ready.slice(0, 8).map((y) => y.name), to: hex }));
    else if (g.gt % 12 === 5 && g.ops === 1) { const go = ready.filter((x) => x.s.type === "DD").slice(0, Math.max(0, 5 - E.fleet(G("cw")).filter((x) => !x.sunk && /Valetta/.test(x.at)).length)); if (go.length) act("cw", "ships sail to Malta", (x) => E.assignShips(x, { ids: go.map((y) => y.name), to: "Valetta" })); }
    if (g.gt % 12 === 9 && g.ops === 1) { const back = E.fleet(G("cw")).filter((x) => !x.sunk && !x.placed && !x.held && x.at === "Valetta"); if (back.length) act("cw", "ships come back from Malta", (x) => E.assignShips(x, { ids: back.map((y) => y.name), to: "Alexandria" })); }
    if (g.gt % 15 === 2 && g.ops === 1) { probe("cw", "correct a ship by hand", (x) => E.fixShip(x, "Valiant", "hit", 2)); probe("cw", "damage to ships by hand", (x) => E.hitFleet(x, { at: "Alexandria", points: E.fleetAt(x, "Alexandria").length ? 1 : 0 }), E.fleetAt(G("cw"), "Alexandria").length ? G("cw") : probe("cw", "correct a ship by hand", (x) => E.fixShip(x, E.fleet(x).find((y) => !y.sunk).name, "at", "Alexandria"))); }
  }
  /** A coastal hex with Axis troops within reach of the fleet: ports and the villages on the shore. */
  const SHORE = ["C4807", "C4321", "C4021", "C4131", "C3926", "D3714", "B5925"], target = () => { const f = P.fighters("ax"), l = SHORE.filter((h) => f.has(h)); return l.length ? l.sort((a, b) => sum(f.get(b), E.toeOf) - sum(f.get(a), E.toeOf))[P.cw.gt % Math.min(2, l.length)] : ""; };
  const ground = (hex) => ({ terrain: E.placeAt(G("ax"), hex).kind === "city" ? "major_city" : E.map.groundAt(hex) === "sea" ? "clear" : E.map.groundAt(hex), fort: E.fortAt(G("ax"), hex).level });
  /** The ships fire at troops, dumps, roads or air facilities, and both books record the same salvo. */
  function bombard() {
    const spots = new Map(); for (const x of E.fleet(G("cw"))) if (!x.sunk && validHex(x.at) && !x.fired && !x.alx) spots.set(x.at, [...(spots.get(x.at) || []), x]);
    for (const [hex, list] of spots) {
      const foes = (P.fighters("ax").get(hex) || []).filter((u) => u.cls !== "convoy"), use = Object.fromEntries(list.map((x) => [x.name, true])), base = { ...E.newFight(), kind: "barrage", at: hex, ...ground(hex), roll: P.d66() }, out = { ...base, dir: "out", ships: use }, inn = { ...base, dir: "in" }, turn = P.cw.gt % 5, stock = G("ax").stocks[hex] || {}, points = sum(list, (x) => x.left);
      const aim = turn === 1 && KINDS.some((k) => stock[k] > 50) ? "dump" : turn === 2 && E.airField(G("ax"), hex, false) && validHex(hex) && E.airField(G("ax"), hex, false).level ? "field" : turn === 3 && E.worksAt(G("ax"), hex).road !== "cut" && E.worksAt(G("cw"), hex).road !== "cut" && hex !== "C4807" ? "road" : turn === 4 && E.fortAt(G("ax"), hex).level > 0 && E.fortAt(G("ax"), hex).level === E.fortAt(G("cw"), hex).level ? "fort" : "";
      if (aim) {
        const a = act("cw", `ships shell a ${aim}`, (g) => E.recordFight(g, { ...out, target: aim })); if (!a) continue; const b = act("ax", `enemy ships shell our ${aim}`, (g) => E.shellUs(g, { ...inn, hitOn: aim, guns: points })); if (b) same(`both books: ships at a ${aim}`, a.r.part.result || 0, b.r.part.result || 0, `${points} Gun Points, roll ${base.roll}, columns ${a.r.part.col} and ${b.r.part.col}`);
        if (aim === "road") for (const s of P.SIDES) P.byHand(s, `Road at ${hex} mended`, (n) => { if (n.works && n.works.hexes[hex]) delete n.works.hexes[hex].road; }); continue;
      }
      if (!foes.length) { P.count("no target for the ships"); continue; } const u = foes.sort((a, b) => E.toeOf(b) - E.toeOf(a))[P.cw.gt % Math.min(3, foes.length)], cls = E.classOf(G("ax"), u.id), a = act("cw", "ships bombard troops", (g) => E.recordFight(g, { ...out, target: cls })); if (!a) continue;
      const hit = (a.r.result || {}).toe || 0, lose = {}; let rest = Math.min(hit, E.ownStrength(u)); u.groups.forEach((x, i) => { const k = Math.min(rest, x.toe); if (k > 0) { lose[`${u.id}.${i}`] = k; rest -= k; } });
      const b = act("ax", "enemy ships bombard us", (g) => E.recordFight(g, { ...inn, role: "def", unit: u.id, hexes: { [hex]: true }, extra: 10 * points, lose })); if (b) same("both books: ships at troops", a.r.result, b.r.result, `${cls}, ${points} Gun Points, roll ${base.roll}`);
    }
  }
  /** Emplaced guns and the San Giorgio fire at ships in their own hex. */
  function answer() {
    for (const hex of new Set(E.fleet(G("cw")).filter((x) => !x.sunk && validHex(x.at)).map((x) => x.at))) {
      if (P.cw.gt % 2) continue; const g = G("ax"), sg = E.giorgio(g), at = Object.values(g.units).filter((u) => hexOf(g, u) === hex && u.cls !== "convoy" && !u.rp && E.emplaced(u) && u.stage.aim !== "land" && !u.stage.pin), use = {}; let ammo = E.have(g, hex, "ammo"); for (const u of at) u.groups.forEach((x, i) => { const w = x.w && REF.weapons[x.w], n = Math.min(Math.floor(x.toe), Math.floor(ammo / 4), 4); if (w && w.r && w.r.bar && n > 0) { use[`${u.id}.${i}`] = n; ammo -= 4 * n; } });
      const names = sg && hex === "C4807" ? { "San Giorgio": true } : {}; if (!Object.keys(use).length && !Object.keys(names).length) continue; const f = { ...E.newFight(), kind: "barrage", role: "def", at: hex, roll: P.d66() }, a = act("ax", "guns fire at ships", (x) => E.recordFight(x, { ...f, dir: "out", target: "ship", hexes: { [hex]: true }, use, ships: names })); if (!a) continue;
      const list = E.shipTargets(G("cw"), hex), b = act("cw", "enemy guns fire at our ships", (x) => E.shellUs(x, { ...f, dir: "in", hitOn: "ship", full: a.r.raw })); if (b) { same("both books: guns at ships", a.r.part.result || 0, b.r.part.result || 0, `raw ${a.r.raw}`); const now = sum(E.shipTargets(G("cw"), hex), (x) => x.size), want = Math.max(0, sum(list, (x) => x.size) - (a.r.part.result || 0)); if (now !== want) P.note("check", "30.34 Gun Points lost", `${now} left, should be ${want}`); }
    }
  }
  /** 30.4: planned in GT 36/3, seven stages before July 1941. */
  function chariot() {
    const g = G("ax"), r = E.fleetBook(g).raid; if (g.gt === 36 && g.ops === 3 && !r) { probe("ax", "call the Chariot raid off", (x) => E.dropRaid(x), probe("ax", "plan the Chariot raid", (x) => E.planRaid(x, "camp")) || g); act("ax", "plan the Chariot raid", (x) => E.planRaid(x, "camp")); return; } if (E.raidAt(g) !== E.ordOf(g)) return;
    const die = P.d6(), n = REF.fleet.chariot[die], s = sum(P.dice(n), (x) => x), a = act("ax", "Chariot raid", (x) => E.rollRaid(x, { die, sum: n ? s : "" })), was = sum(E.shipTargets(G("cw"), "Alexandria"), (x) => x.size); if (a) { act("cw", "Chariot raid on us", (x) => E.hitFleet(x, { raid: true, die, sum: n ? s : "", lose: {} })); same("30.46 damage of the Chariot raid", Math.max(0, was - (n ? s : 0)), sum(E.shipTargets(G("cw"), "Alexandria"), (x) => x.size)); }
  }

  /* ---------- the strategic air war: convoys and Malta ---------- */
  /** Up to three planes of the week, of a kind that suits, go to a squadron of the strategic war. */
  const come = (s, name, o, ok) => { const m = E.arrivals(G(s)); if (!m || m.left < 1) return; if (!E.squads(G(s)).some((q) => q.name === name)) act(s, "raise a squadron", (g) => E.raiseSquad(g, { name, sgsu: false, ...o })); const q = E.squads(G(s)).find((x) => x.name === name), z = q && E.squadSize(G(s), q); if (!q) return; const r = m.rows.find((x) => x.n != null && x.n - x.came > 0 && ok(x.t) && E.planeFits(x.t, o.role) !== "no" && (!q.lots.length || q.lots[0].t === x.t)); const n = r ? Math.min(3, m.left, r.n - r.came, s === "cw" ? m.malta.most - m.malta.got : 99, (z ? z.all : 99) - sum(q.lots, (l) => l.n)) : 0; if (n > 0) act(s, "planes arrive", (g) => E.addPlanes(g, { sq: q.id, t: r.t, n, mode: "come" })); };
  function planes() {
    if (!alone()) return; const raise = (s, o, list) => { if (E.squads(G(s)).some((q) => q.name === o.name)) return; if (!act(s, "raise a squadron", (g) => E.raiseSquad(g, { sgsu: false, start: true, ...o }))) return; const id = E.squads(G(s)).find((q) => q.name === o.name).id; for (const x of list) act(s, "planes at the start", (g) => E.addPlanes(g, { sq: id, mode: "start", ...x })); };
    if (P.cw.gt === 1 && P.cw.ops === 1) { raise("cw", { name: "Malta fighters", nat: "cw", base: "Luqa", role: "fighter" }, [{ t: "cw|Hurricane Mk. I", n: 15, fit: 12 }]); raise("cw", { name: "Malta bombers", nat: "cw", base: "Takali", role: "bomber" }, [{ t: "cw|Swordfish Mk. I", n: 12, fit: 9, load: "torp" }]); raise("cw", { name: "Malta flying boats", nat: "cw", base: "Kalafrana", role: "bomber", boat: true }, [{ t: "cw|Sunderland", n: 8, fit: 8 }]); }
    if (P.ax.ops === 1 && P.ax.gt >= 2) {
      for (const nat of ["it", "de"]) for (const i of [1, 2]) come("ax", `${nat} Sicily ${i}`, { nat, base: "Sicily", role: "bomber" }, (t) => t.startsWith(nat) && E.planeOf(t).rows.some((r) => (r.bomb || 0) > 4 && (r.can.B || r.can.D)));
      if (E.maltaLevel(G("cw"), "Luqa") > 1) come("cw", "Malta scouts", { nat: "cw", base: "Luqa", role: "bomber" }, (t) => /Maryland/.test(t));
    }
  }
  /** With an air module: planes that can search and bomb fly to Malta, and Italian bombers to Sicily, when none are there. */
  const scout = (l) => E.planeOf(l.t).rows.findIndex((r) => r.can.R && !r.only && r.range >= 40 && !E.planeOf(l.t).pilot), ready = (g, x) => Math.min(x.l.n, (E.squadSize(g, x.s) || { ready: 99 }).ready - E.flownNow(g, x.s));
  function bases() {
    if (alone() || P.cw.ops !== 2 || P.cw.gt % 2) return; const jobs = [["cw", "Luqa", "Malta scouts", null, 9], ["cw", "Takali", "Malta bombers", /Wellington|Blenheim Mk. IV$|Swordfish/, 12], ["ax", "Sicily", "Bombers in Sicily", /S.M. 79|Cant Z. 1007|S.M. 84|B.R. 20/, 12]];
    for (const [s, base, name, type, n] of jobs) {
      if (P.solo && s !== P.solo) continue;
      if (s === "cw" && !E.maltaLevel(P.cw, base)) continue; const have = E.squads(G(s)).find((q) => q.name === name && !q.dead); if (have && have.lots.length) continue; const x = E.airReach(G(s), "transfer", base).find((y) => !y.why.length && !y.s.raid && !(validHex(y.l.at) && ["sandstorm", "rainstorm"].includes(E.weatherAt(G(s), y.l.at))) && !E.planeOf(y.l.t).boat && (type ? type.test(y.l.t) : scout(y.l) >= 0) && ready(G(s), y) >= 2 && y.l.at !== base && !(s === "cw" ? E.MALTA : ["Sicily", "Italy"]).includes(y.l.at) && y.l.n >= 2); if (!x) { P.count(`no planes to send to ${base}`); continue; }
      if (!have && !act(s, "raise a squadron", (g) => E.raiseSquad(g, { nat: E.planeOf(x.l.t).nat, name, base, role: "bomber", boat: false, sgsu: false }))) continue; const q = E.squads(G(s)).find((y) => y.name === name), was = q.lots.length, k = Math.min(ready(G(s), x), n, (E.squadSize(G(s), q) || { all: 12 }).all); act(s, "bombers change theatre", (g) => E.flyMission(g, { what: "transfer", to: base, take: { [x.key]: k }, join: q.id })); if (E.squads(G(s)).find((y) => y.name === name).lots.length === was) P.count(`the transfer to ${base} is not there yet`);
    }
  }
  const atSea = (s) => E.squads(G(s)).filter((q) => (s === "cw" ? E.MALTA : ["Sicily", "Italy"]).includes(q.base) && q.lots.length);
  /** Planes that can go now, up to what each squadron may fly. */
  function crew(s, what, to, most = 99) { const g = G(s), left = new Map(), out = {}; let n = 0; for (const x of E.airReach(g, what, to)) { if (x.why.length || (!x.s.raid && !(s === "cw" ? E.MALTA : ["Sicily", "Italy"]).includes(x.l.at))) continue; if (!left.has(x.s.id)) { const z = x.s.raid ? null : E.squadSize(g, x.s); left.set(x.s.id, z ? z.ready - E.flownNow(g, x.s) : 999); } const k = Math.min(x.l.n, left.get(x.s.id), most - n); if (k > 0) { out[x.key] = k; n += k; left.set(x.s.id, left.get(x.s.id) - k); } } return n ? { take: out, n } : null; }
  const fly = (s, what, to, take, name) => { const was = new Set(E.air(G(s)).out.map((f) => f.id)); return act(s, name, (g) => E.flyMission(g, { what, to, take })) ? E.air(G(s)).out.find((f) => !was.has(f.id)) : null; };
  /** Look for convoys and bomb what is found, before the first stage (41.6, 42.5). */
  function convoys() {
    const spies = E.squads(G("cw")).find((q) => q.name === "Malta scouts"); if (spies) spies.lots.forEach((l, i) => { if (l.load && scout(l) >= 0) act("cw", "scouts leave their bombs behind", (g) => E.fixLot(g, spies.id, i, { load: "", row: scout(l) })); });
    const gt = P.cw.gt, seen = Object.keys(E.seenLanes(G("cw"))).length, lanes = S.lanes.filter((l) => l.gt <= gt && E.convoyInfo(G("ax"), gt, l.id).tons > 0).map((l) => l.id); if (seen) return; const flown = [];
    for (const q of atSea("cw")) if (!E.dutyOf(G("cw"), q) && !((q.flew || {}).gt === gt && q.flew.t)) act("cw", "strategic duty", (g) => E.setDuty(g, q.id, "s"));
    for (const lane of [2, 3].concat(gt >= 32 && gt % 3 === 0 ? [4] : [])) { const c = crew("cw", "vRecon", `lane:${lane}`, 9); if (!c) { P.count("no planes to look for convoys"); continue; } const f = fly("cw", "vRecon", `lane:${lane}`, c.take, "look for a convoy"); if (!f) continue; flown.push(f.id);
      const roll = P.d66(), info = E.convoyInfo(G("ax"), gt, lane), there = info.tons ? P.pick(info.sizes) : "none"; act("cw", "find a convoy", (g) => E.findConvoy(g, { lane, roll, there: roll <= E.findOn(c.n) ? there : "" })); same("56.16 flak of a convoy", Math.floor(info.tons / 1000 + 1e-9), info.flak); }
    const l = lanes.find((x) => E.isFound(G("cw"), `lane:${x}`)); if (l && E.sea(G("ax")).raids[`${gt}/${l}`] == null) {
      const c = crew("cw", "vBomb", `lane:${l}`), f = c && fly("cw", "vBomb", `lane:${l}`, c.take, "bomb a convoy"); if (f) { flown.push(f.id); const roll = P.d66(), a = act("cw", "convoy attack result", (g) => E.hitThem(g, { ...E.newHit(), id: f.id, roll: { bomb: roll, torp: roll } })); if (a) lose(l, a.parts[0].points, roll, a.parts[0].result || 0); }
    } else if (l == null && alone() && gt % 6 === 0 && lanes.length) { const pct = P.pick([5, 10, 20, 25, 30, 40, 50]), was = totals(gt, lanes[0]); if (act("ax", "convoy bombed, typed in", (g) => E.raid(g, { gt, lane: lanes[0], pct }))) taken(gt, lanes[0], was, pct); }      // from planes the harness does not have
    for (const id of flown) if (E.air(G("cw")).out.some((f) => f.id === id)) act("cw", "planes come home", (g) => E.comeHome(g, { id }));
  }
  const totals = (gt, lane) => { const g = G("ax"), l = E.sea(g).convoys.filter((c) => c.gt === gt && c.lane === lane); return Object.fromEntries(KINDS.map((k) => [k, sum(l, (c) => c[k])])); };
  /** 41.67: the same share of every type of cargo, rounded up. */
  const taken = (gt, lane, was, pct) => same("41.67 cargo lost", Object.fromEntries(KINDS.map((k) => [k, was[k] - Math.min(was[k], Math.ceil(was[k] * pct / 100 - 1e-9))])), totals(gt, lane), `${pct}% of ${JSON.stringify(was)}`);
  function lose(lane, points, roll, want) {
    const gt = P.ax.gt, was = totals(gt, lane); if (!points) return; const b = act("ax", "our convoy is attacked", (g) => E.hitUs(g, { ...E.newRaid(), what: "vBomb", place: `lane:${lane}`, bomb: points, roll })); if (!b) return; same("both books: attack on a convoy", want, b.r.part.result || 0, `${points} Bomb Points, roll ${roll}`); taken(gt, lane, was, want);
  }
  const planesAt = (field) => sum(E.squads(G("cw")).flatMap((q) => q.lots.filter((l) => l.at === field && !l.out && !E.planeOf(l.t).boat)), (l) => l.n);
  /** The Axis raid on Malta (44.2). */
  function malta() {
    const g = G("ax"); if (E.raidNow(g)) return; const north = E.squads(g).some((q) => q.lots.some((l) => ["Sicily", "Italy"].includes(l.at) && l.n)); if (!north) return; if (g.gt % 30 === 3) probe("ax", "limits on raids", (x) => E.setRaids(x, { scn: "64", used: { ...E.maltaBook(x).used } }));
    for (const q of atSea("ax")) if (!E.dutyOf(G("ax"), q) && !((q.flew || {}).gt === g.gt && q.flew.t)) act("ax", "strategic duty", (x) => E.setDuty(x, q.id, "s"));
    const level = ["I", "II", "III", "IV"][g.gt % 4], lv = E.usesLeft(g, level) ? level : "I", dice = P.d6() + P.d6(), left = E.usesLeft(g, lv); if (!act("ax", "roll for a raid on Malta", (x) => E.raidRoll(x, { level: lv, dice }))) return; if (left !== Infinity) same("44.41 uses of a level", left - 1, E.usesLeft(G("ax"), lv)); if (E.raidNow(G("ax")).done) return;
    for (const x of E.raidRoom(G("ax"))) { const p = E.raidNow(G("ax")).got; same("44.25 planes for the raid", [Math.floor(x.n * p[0] / 100), Math.floor(x.n * p[1] / 100)], [x.inp, x.extra], x.name); }
    const swap = E.raiders(G("ax")).flatMap((q) => q.lots.map((l, i) => [`${q.id}.${i}`, l])).find(([, l]) => E.planeOf(l.t).rows.filter((r) => !r.only && r.bomb).length > 1); if (swap) { const rows = E.planeOf(swap[1].t).rows, d = (E.airDist(swap[1].at, "Luqa") || { n: 0 }).n, best = rows.map((r, i) => [r, i]).filter(([r]) => !r.only && r.bomb && r.range >= d).sort((a, b) => b[0].bomb - a[0].bomb)[0]; if (best && best[1] !== (swap[1].row || 0)) act("ax", "another load for the raid", (x) => E.raidLoad(x, swap[0], best[1])); }
    const to = [...E.MALTA].filter((k) => REF.air.off[k].type === "airfield").sort((a, b) => E.maltaLevel(G("cw"), b) - E.maltaLevel(G("cw"), a))[0], c = crew("ax", "mBomb", to); if (c) { const room = Object.fromEntries(E.raidRoom(G("ax")).map((x) => [x.t, x.north])); for (const key of Object.keys(c.take)) { const [id, i] = key.split("."), q = E.air(G("ax")).sq[id]; if (q.raid) continue; const t = q.lots[i].t, k = Math.min(c.take[key], room[t] || 0); room[t] = (room[t] || 0) - k; if (k > 0) c.take[key] = k; else delete c.take[key]; } }
    const f = c && Object.keys(c.take).length && g.gt % 13 ? fly("ax", "mBomb", to, c.take, "bomb Malta") : null; if (!f) { act("ax", "call the raid on Malta off", (x) => E.raidOff(x)); return; }
    const roll = P.d66(), form = { ...E.newHit(), id: f.id, roll: { bomb: roll, guns: P.d66() } }; for (const p of E.hitThem(G("ax"), form).parts) if (p.count) form.sum[p.key] = sum(P.dice(p.result), (x) => x); const a = act("ax", "result on Malta", (x) => E.hitThem(x, form)), was = E.maltaLevel(G("cw"), to), guns = a && a.parts.find((p) => p.key === "guns" && p.points); if (a && a.parts[0] && a.parts[0].points && was) { const b = act("cw", "Malta is bombed", (x) => E.hitUs(x, { ...E.newRaid(), what: "bField", place: to, bomb: a.parts[0].points, roll })); if (b) { same("both books: raid on Malta", a.parts[0].result || 0, b.r.part.result || 0, `${a.parts[0].points} Bomb Points, roll ${roll}`); same("41.36 levels lost on Malta", Math.max(0, was - (a.parts[0].result || 0)), E.maltaLevel(G("cw"), to), to); } }
    const n0 = planesAt(to); if (guns && n0) { const b = act("cw", "Malta is strafed", (x) => E.hitUs(x, { ...E.newRaid(), what: guns.what, place: to, tac: guns.points, roll: form.roll.guns, sum: form.sum.guns == null ? "" : form.sum.guns })); if (b) { same("both books: strafing Malta", guns.result, b.r.part.result, `${guns.points} points, roll ${form.roll.guns}`); same("40.63 planes hit on the ground", Math.max(0, n0 - (guns.total || 0)), planesAt(to), `${n0} planes, dice ${guns.total}`); } }
    const h = E.raidHome(G("ax"), {}), own = (h.list || [])[0], aa = E.maltaAa(G("cw"), to), lost = own && aa && P.d6() > 3 ? { [own.key]: 1 } : {}; act("ax", "home from Malta", (x) => E.raidHome(x, { lost })); if (E.raiders(G("ax")).length) P.note("check", "home from Malta", "planes from outside the game stay on the books");
  }
  function maltaWork() {
    const g = G("cw"); if (g.gt >= 3) { const t = E.toBuild(g), dice = Object.fromEntries(t.fields.map((k) => [k, P.d6()])), die = t.afar.length ? P.d6() : "", give = {}; let far = t.afar.length ? REF.air.malta.build[die] : 0; for (const k of t.afar) { const room = REF.air.off[k].max - E.maltaLevel(g, k), n = Math.min(far, room); if (n > 0) { give[k] = n; far -= n; } }
      if (t.fields.length || t.afar.length) { const was = Object.fromEntries(t.fields.map((k) => [k, E.maltaLevel(g, k)])); if (act("cw", "work on Malta", (x) => E.buildMalta(x, { dice, die, give }))) for (const k of t.fields) same("44.5 work on Malta", Math.min(REF.air.off[k].max, was[k] + [0, 0, 1, 1, 1, 1, 2][dice[k]]), E.maltaLevel(G("cw"), k), `${k}, die ${dice[k]}`); } }
    const month = Math.floor((g.gt + 1) / 4), gun = E.aaPool(G("cw"))[0], to = ["Luqa", "Takali", "Hal Far", "Safi"].sort((a, b) => E.maltaAa(G("cw"), a) - E.maltaAa(G("cw"), b))[0]; if (E.maltaBook(G("cw")).sent !== month && sum(E.MALTA, (k) => E.maltaAa(G("cw"), k)) + 4 <= 48 && g.gt >= 7) { if (gun) act("cw", "guns to Malta", (x) => E.sendAa(x, { from: gun.id, to })); else if (g.gt % 16 === 8) act("cw", "guns to Malta, not on the books", (x) => E.sendAa(x, { from: "light", to })); }
    if (g.gt % 18 === 6) { const aa = Object.fromEntries(["Luqa", "Takali", "Hal Far", "Safi"].map((k) => [k, E.maltaAa(G("cw"), k)])), all = sum(Object.values(aa), (x) => x), each = Math.floor(all / 4); if (each && (aa.Luqa !== all - 3 * each || ["Takali", "Hal Far", "Safi"].some((k) => aa[k] !== each))) act("cw", "guns move between fields", (x) => E.setMalta(x, { lv: {}, aa: { Luqa: all - 3 * each, Takali: each, "Hal Far": each, Safi: each } })); }
  }
  /** The planes of the strategic war are readied when the Game-Turn ends (38.32). */
  function readyAll(s) { if (G(s).ops !== 3) return; for (const base of new Set(atSea(s).map((q) => q.base))) { const rows = E.baseWork(G(s), base); if (rows.length) act(s, "ready planes for strategic missions", (g) => E.readyBase(g, { base, rows: rows.map((x) => ({ sq: x.q.id, die: P.d6() })) })); } }

  /* ---------- the phases ---------- */
  M.turn = (s) => {
    const g = G(s); if (g.ops !== 1) return; if (s === "cw") { maltaWork(); if (!alone() && g.gt >= 2) { if (E.maltaLevel(G("cw"), "Luqa") > 1) come("cw", "Malta scouts", { nat: "cw", base: "Luqa", role: "bomber" }, (t) => /Maryland/.test(t)); come("cw", "Malta flying boats", { nat: "cw", base: "Kalafrana", role: "bomber", boat: true }, (t) => /Sunderland/.test(t)); } return; }
    if (E.bizertaDue(g)) { const a = P.d6(), b = P.d6(); act(s, "roll for Bizerta", (x) => E.rollBizerta(x, a, b)); same("55.17 Bizerta opens on a 12", a + b === 12, E.sea(G(s)).open); } plan(g.gt + 1);
    if (g.gt % 20 === 10 && g.gt < 110) { const free = { ...G(s), rulings: { ...G(s).rulings, convoyLevel: "choose" } }, n = probe(s, "choose a convoy level", (x) => E.chooseLevel(x, g.gt + 1, "B"), free); if (n && !E.sea(n).turns[g.gt + 1]) probe(s, "roll at a chosen level", (x) => E.rollConvoy(x, { gt: g.gt + 1, die: 3 }), n); probe(s, "ports of a scenario", (x) => E.setPorts(x, "62")); }
  };
  M.sea = () => {
    holders(); mends(); if (P.cw.ops === 1) { P.safe("planes", planes); P.safe("convoy raids", convoys, "cw"); P.safe("raid on Malta", malta, "ax"); }
    P.safe("planes to the islands", bases); P.safe("fleet", fleet, "cw"); P.safe("Chariot raid", chariot, "ax"); portRaids(); for (const s of P.order()) P.safe("harbor works", () => works(s), s);
    P.safe("supplies by sea", coast, "cw"); P.safe("convoys land", land, "ax"); P.safe("boxes off the map", boxLoads, "ax");
  };
  M.move = (s) => { P.safe("engineers for the ports", () => P.run(sendCrew(s)), s); };
  M.land = (s) => { if (s === "cw") { bombard(); answer(); } };
  M.trucks = (s) => { if (s === "cw") troops(); else { P.safe("boxes off the map", () => P.run(boxes()), "ax"); ships(); } };
  M.close = (s) => { readyAll(s); if (s === "cw") keepShips(); };
  /* The parts pilot.js uses for one player's own book. */
  Object.assign(M, { island, sendCrew, toeNear, plan, landConvoys: land, boxes, boxLoads, coast, troops, ships, LAND, hexIn, book, come, bases, crew, fly, atSea, scout, ground, SHORE }); P.sea = M;
  P.modules.push(M);
})(window.P);
