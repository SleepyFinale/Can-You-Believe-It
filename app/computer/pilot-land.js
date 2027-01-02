/* Reserves, patrols, desert raiders, new construction and a last look at what needs attention, for one player at a real board. */
(function (P) {
  "use strict";
  const E = window.CNA, { REF, SUPPLIES, sum, fmt, validHex } = E, act = P.act, other = P.other, { base: BASE, staff: STAFF, sea: SEA, raid: RAID, land: LAND } = P, { kit, parts } = P.pilot, { d6, num, pick, hexAt, YES, once, rolled, tell, place, G, said, keepSaid } = kit, side = () => kit.run().s;
  const at = (u) => P.hexOf(G(), u), stormy = (h) => /storm/.test(E.weatherAt(G(), h)), tops = () => Object.values(G().units).filter(kit.isTop), here = (h) => E.unitsIn(G(), h), total = (h, k) => E.have(G(), h, k) + sum(here(h).filter((u) => u.cls !== "convoy"), (u) => +u.cargo[k] || 0);

  /* ---------- reserves (18) ---------- */
  /** Units too far back to join the first attack wait in Reserve I. They are released before the second Movement Segment with all their CP, when we know how the attack went. */
  function hold() {
    const s = side(), foes = [...P.fighters(other(s)).keys()]; if (!foes.length || Object.values(G().units).some((u) => u.stage.reserve || (u.stage.moved && u.cls !== "convoy"))) return; const far = (h) => Math.min(...foes.map((x) => P.dist(x, h))), men = tops().filter((u) => E.mayHold(u) && validHex(at(u)) && sum(E.membersOf(G(), u.id).filter((m) => E.isCombat(m)), (m) => E.toeOf(m)) > 0);
    if (men.filter((u) => far(at(u)) <= 2).length < 3) return; const kept = new Set(P.ref.hold || []);
    const list = men.filter((u) => { const cpa = E.workCpa(G(), u.id), d = far(at(u)); return cpa >= 20 && 2 * d > cpa && d <= 1.5 * cpa && !kit.spent(u) && !u.flags.working && !u.flags.noWater && !u.train && !u.trip && !kept.has(s + u.id); }).sort((a, b) => far(at(a)) - far(at(b))).slice(0, 2);
    if (list.length && act(s, "designate reserves", (g) => E.designate(g, list.map((u) => u.id)), { quiet: true })) P.ref.hold = [...kept, ...list.map((u) => s + u.id)];
  }
  const waiting = () => Object.values(G().units).filter((u) => u.stage.reserve && !(u.parent && (G().units[u.parent] || { stage: {} }).stage.reserve));
  parts.release = function () { const s = side(), ids = waiting().map((u) => u.id); if (ids.length && act(s, "release reserves", (g) => E.releaseReserves(g, ids, false))) P.ref.hold = (P.ref.hold || []).filter((x) => !ids.includes(x.slice(2))); };
  parts.reserve = hold;
  parts.fight = function* (b) {
    for (const u of waiting()) P.ref.hold = [...new Set([...(P.ref.hold || []), side() + u.id])]; yield* b.land(); if (!waiting().length) return; b.table.segment(side()); yield* b.table.round(); yield* b.land();
  };

  /* ---------- the enemy's part ---------- */
  /** He attacks one of our hexes. Before his assault our units may go back (13.0); the computer decides as in its own games. The fight itself goes on the Fight page. */
  parts.defend = function* (b) {
    const s = side(), o = other(s), mine = P.fighters(s), v = yield { title: "Which of our hexes does he attack?", text: ["After his barrage and before his assault, units that are not pinned may go back. The computer says whether they do. [13.0]"], fields: [hexAt("hex", "Our hex", { need: true }), pick("pin", "Did his barrage pin anyone there?", YES, { value: "no" })] };
    const T = v.hex, from = P.near(T).filter((h) => P.fighters(o).has(h)); if (!mine.has(T)) { P.left(`The book has none of our combat units at ${place(T)}.`); return; } if (!from.length) P.left(`None of his counters next to ${place(T)} is entered, so the computer judged this attack without them.`);
    P.strong.think(b); const stay = (why) => { tell(`our units at ${place(T)} stay${why}`); P.left(`Enter his attack on ${place(T)} on the Fight page: his barrage, his anti-armor fire and the assault.`); };
    if (!from.length || !b.slips(T, from)) return stay(""); let went = 0, all = LAND.tops(s, T).filter((u) => !u.stage.pin);
    if (v.pin === "yes") { if (!all.length || LAND.tops(s, T).length < 2) return stay(""); const w = yield { title: `Which units did he pin at ${place(T)}?`, text: ["Pinned units stay. The others may go back. [13.0]"], fields: all.map((u, i) => pick(`p${i}`, u.name, YES, { value: "no" })) }; all = all.filter((u, i) => w[`p${i}`] !== "yes"); }
    for (const u of all) { const p = LAND.legalOut(s, u, T, 3) || LAND.legalOut(s, u, T, 2); if (p && (yield* P.moving(s, "retreat before assault", { ...p, breakOff: u.stage.contact === "engaged" ? "engaged" : "contact" }, { quiet: true }))) went++; }
    if (!went) return stay(""); if (P.fighters(s).has(T)) return stay(", except those that go back"); tell(`our units leave ${place(T)} before the assault [13.0]`);
  };

  /* ---------- patrols (16) ---------- */
  /** Barraged or bombed this stage, by our own log. */
  const shelled = (h) => said(`shelled ${h}`) === "yes" || G().log.some((e) => e.gt === G().gt && e.ops === G().ops && [e.title, ...e.lines].some((l) => l.includes(h) && /barrage|bomb|shell|strafing/i.test(l) && !/^(For you|Tell)/.test(l)));
  function* patrols(b) {
    const s = side(), g = G(); if (E.patrolBarred(g) || said("patrols") === "done") return; const foes = P.fighters(other(s)), told = new Map(); for (const x of E.recon(g).seen) if (x.toe != null && x.gt >= g.gt - 1) told.set(x.hex, 1); const sent = E.sentNow(g), used = new Set(Object.keys(sent.from)), old = said("patrol list"), list = [];
    const mine = E.scouts(g).filter((x) => x.u.coh > -8 && !stormy(x.hex) && !x.u.flags.working && x.g.toe >= 3), want = [...foes.keys()].filter((h) => !stormy(h) && !shelled(h)).sort((x, y) => (told.get(x) || 0) - (told.get(y) || 0) || (x === b.goal ? -1 : y === b.goal ? 1 : 0) || sum(foes.get(y), E.toeOf) - sum(foes.get(x), E.toeOf));
    if (old) { for (const x of old) { const a = E.scouts(g).find((y) => y.id === x.id && y.hex === x.from); if (a && said(`patrol ${x.h} sent`) == null) list.push({ h: x.h, a, n: x.n }); } }
    else for (const h of want) { if (list.length + Object.keys(sent.to).length >= 2) break; if (sent.to[h]) continue; const near = mine.filter((x) => { const d = E.hexDist(x.hex, h); return d >= 1 && d <= 5 && !used.has(x.hex) && total(x.hex, "ammo") >= 10 && total(x.hex, "fuel") >= 10 && P.scoutWay(s, x.u.id, x.hex, h); }), a = near.find((x) => x.recce) || near[0]; if (!a) continue; if (!kit.okTry((x) => E.sendPatrol(x, { hex: h, use: { [a.id]: 2 }, bare: false, shelled: false, dieS: 3, dieR: 3, dieO: 3, lose: {}, seen: [], hold: a.hex, men: false }))) continue; used.add(a.hex); list.push({ h, a, n: 2 }); }
    if (!old) keepSaid("patrol list", list.map((x) => ({ h: x.h, id: x.a.id, from: x.a.hex, n: x.n })));
    for (const { h, a, n } of list) {
      const o = { hex: h, use: { [a.id]: n }, bare: false, shelled: false, lose: {}, seen: [], hold: a.hex, men: false }, v = yield* once(`patrol ${h}`, { title: `Patrol to ${place(h)}`, text: [`${n} points of ${a.name} from ${a.u.name} at ${place(a.hex)}. [16.0]`], tell: [`we send ${n} Patrol Points${a.recce ? " of Recce" : ""} to ${place(h)}`], fields: [pick("bare", "Is there no combat unit of his in the hex?", YES, { value: "no" }), d6("dieS", "Survival of the patrol, one die", { when: (x) => x.bare !== "yes" }), d6("dieR", "What it learns, one die"), d6("dieO", "Losses in the hex, one die")] });
      Object.assign(o, { bare: v.bare === "yes", dieS: v.dieS || "", dieR: v.dieR, dieO: v.dieO }); const r = E.sendPatrol(G(), o).r, most = r.told === Infinity ? 20 : r.told || 0, hurt = r.hit && r.hit[1] > 0;
      if (most || hurt) { const w = yield* once(`patrol ${h} told`, { title: `Report from ${place(h)}`, text: [r.told === Infinity ? "The enemy tells of every unit there." : most ? `The enemy tells of ${fmt(most)} unit${most > 1 ? "s" : ""}. [16.5]` : "The patrol learns nothing.", ...(most ? ["One unit on a line, with its TOE if he tells it, such as: 7 Pz 24 TOE."] : [])], fields: [...(most ? [{ k: "text", label: "Units he names", type: "text", lines: 5 }] : []), ...(hurt ? [pick("men", `He loses ${fmt(r.hit[1])} TOE as prisoners if it is infantry. Is it?`, YES)] : [])] });
        o.men = w.men === "yes"; o.seen = report(h, w.text, most); }
      const a2 = act(s, "send a patrol", (x) => E.sendPatrol(x, o)); keepSaid(`patrol ${h} sent`, "yes"); if (a2) { const l = G().log[G().log.length - 1].lines.filter((x) => /^(Survival|Information|Enemy losses|No combat|The patrol)/.test(x)); tell(`patrol to ${h}: ${l.join(". ")}`); kit.refresh(); } else P.left(`I could not record the patrol to ${h}. Use the Patrols page.`); yield { kind: "save" };
    }
    keepSaid("patrols", "done");
  }
  /** Lines the player typed as units of the enemy. */
  const report = (h, text, most) => P.enemy.read(G(), String(text || "").split(/\n|;/).filter((l) => l.trim()).map((l) => `${h} ${l}`).join("\n")).filter((x) => x.name).slice(0, most).map((x) => ({ name: x.refs.length === 1 ? P.enemy.longName(x.refs[0]) : x.name, ...(x.refs.length === 1 ? P.enemy.typeOf(x.refs[0]) : { type: "other", mot: false }), toe: x.toe == null ? "" : x.toe }));

  /* ---------- desert raiders (27) ---------- */
  /** Hexes on a raider's way that the enemy controls, as far as his counters are entered. Each needs a spotting die (27.41, 27.43). */
  const zones = (way) => { const z = P.zoc(side()); return (way ? way.steps : []).map((x) => x.hex).filter((h) => z.zoc.has(h) || z.hold.has(h)); };
  /** A raider drives to a hex he controls. True while it lives. */
  function* sneak(name, hex) { const seen = yield* rolled(`${name} passes enemy units`, [`It enters ${place(hex)}, which he controls. On a 6 it is seen and lost. [27.43]`], () => act(side(), "raider passes the enemy", (g) => E.moveTeam(g, { name, hex, cp: "", zoc: true, die: P.ask("Is it seen?") }))); const x = E.raidTeams(G()).find((y) => y.name === name); if (seen && !(x && x.hex)) tell(`you have found and destroyed ${name} at ${hex}`); return !!(seen && x && x.hex); }
  function* raiders() {
    const s = side(); for (const t of E.raidTeams(G())) {
      const now = () => E.raidTeams(G()).find((x) => x.name === t.name), key = `raider ${t.name}`; if (!now().hex || said(key) === "done") continue; RAID.feed(s, t.name); const late = now().fed !== G().gt, stores = Object.keys(G().stocks).filter((h) => validHex(h) && E.have(G(), h, "ammo") >= 1 && E.have(G(), h, "fuel") >= 2);
      if (late) { for (const h of RAID.near(G(), now().hex, stores)) if (!zones(E.moveTeam(G(), { name: t.name, hex: h, cp: "", zoc: false }).way).length && act(s, "raider goes for supplies", (g) => E.moveTeam(g, { name: t.name, hex: h, cp: "", zoc: false }), { quiet: true })) { RAID.feed(s, t.name); break; } }
      if (now().fed === G().gt) {
        const open = new Set([...P.fighters(other(s)).keys()]), aim = RAID.near(G(), now().hex, (E.recon(G()).dumps || []).filter((h) => !RAID.city(G(), h) && !open.has(h))).find((h) => { const x = E.raidOn(G(), { name: t.name, what: "dump", hex: h, cp: "", guarded: false, guards: "", die: 3 }); return x.legal && !zones(x.way).length && stores.some((q) => E.skyDist(h, q) <= 24); }) || "";
        const v = yield* once(key, { title: `${t.name}: a raid?`, text: [`They stand at ${place(now().hex)} and reach about ${fmt(24)} hexes over open ground. ${aim ? `The computer would raid the dump at ${place(aim)}. Keep it, or enter another target.` : "Enter a dump, airfield, truck convoy or pipeline of the enemy that you see there, or leave the hex empty."} [27.5]`], fields: [hexAt("hex", "Target", { value: aim }), pick("what", "What is there", Object.entries(E.RAID_TARGETS).map(([k, x]) => [k, x.name]), { value: aim ? "dump" : undefined, when: (x) => !!x.hex }), pick("guarded", "Does he guard the dump with a combat unit?", YES, { when: (x) => !!x.hex && x.what === "dump" }), num("guards", "Raw defensive Close Assault points of the guards", { need: true, when: (x) => !!x.hex && x.guarded === "yes" && x.what === "dump" }), pick("dummy", "Is it a dummy dump?", YES, { when: (x) => !!x.hex && x.what === "dump" }), pick("troops", "Is a combat unit of his in the hex, or with the convoy?", YES, { when: (x) => !!x.hex && !!x.what && x.what !== "dump" }), pick("rp", "Do the trucks carry Replacement Points?", [["none", "None of them"], ["some", "Some of them"], ["all", "All of them"]], { when: (x) => !!x.hex && x.what === "convoy" })] });
        if (v.hex) { const guarded = v.guarded === "yes", o = { name: t.name, what: v.what, hex: v.hex, cp: "", guarded, guards: guarded ? v.guards : "", dummy: v.dummy === "yes", troops: v.troops === "yes", rp: v.rp || "none" };
          if (!kit.okTry((g) => E.raidOn(g, { ...o, dice: guarded ? 12 : "", die: 3 }))) P.left(`${t.name} cannot raid ${v.hex}: ${P.why(E.raidOn(G(), { ...o, dice: guarded ? 12 : "", die: 3 })).join(" ")}`);
          else { let alive = true; for (const h of zones(E.raidOn(G(), { ...o, dice: guarded ? 12 : "", die: 3 }).way)) if (alive && said(`${key} past ${h}`) == null) { alive = yield* sneak(t.name, h); keepSaid(`${key} past ${h}`, "yes"); yield { kind: "save" }; } const a = alive && now().hex && (yield* rolled(`${t.name} at ${place(v.hex)}`, ["[27.91]"], () => { const dice = guarded ? P.ask("Do they get past the guards? Two dice") + P.ask("Do they get past the guards? Two dice") : "", die = o.rp === "all" ? "" : P.ask("The raid"); return act(s, `raid on ${v.what}`, (g) => E.raidOn(g, { ...o, dice, die })); })); if (a) tell(`raid at ${v.hex}: ${G().log[G().log.length - 1].lines.slice(1).join(". ")}`); } }
      }
      keepSaid(key, "done"); yield { kind: "save" };
    }
    if (G().ops === 1 && E.commandos(G()).some((u) => validHex(at(u)))) P.left("Landings of Layforce and the SAS are yours to order. Use the Patrols page.");
  }
  parts.patrol = function* (b) { yield* patrols(b); yield* raiders(); };

  /* ---------- new construction (24) ---------- */
  /** Repairs first, then forts at the places we must hold, a field and a workshop behind the front. Troops of the field force do not dig. */
  P.construct = function (z) {
    const s = side(), g = G(); if (!["normal", "hot"].includes(g.weather.kind)) return; const jobs = () => E.works(G()).jobs.length, keep = new Set(P.prizes(P.scenario).filter((p) => p[s] > 0 || p[other(s)] > 0).flatMap((p) => p.hexes)), foes = [...P.fighters(other(s)).keys()], far = (h) => Math.min(99, ...foes.map((x) => P.dist(x, h)));
    const fields = [...P.camps(s).keys()].filter((h) => (E.airField(g, h, false) || {}).level > 0 && validHex(h) && far(h) <= 40), shops = [...P.camps(s).keys()].filter((h) => E.facilityRaw(g, h) && far(h) <= 40);
    const good = { airfix: () => true, basinfix: () => true, shopfix: () => true, railfix: () => s === "cw", fort: (h) => (keep.has(h) || (far(h) <= 3 && P.at(h) >= 0)) && far(h) <= 40, landing: (h) => !fields.length && far(h) >= 5 && far(h) <= 25, airfield: (h) => fields.length < 2 && far(h) >= 6 && far(h) <= 30, shop: (h) => !shops.length && far(h) >= 5 && far(h) <= 30, pipe: (h) => far(h) >= 4 && far(h) <= 40, mine: (h) => keep.has(h) && far(h) >= 2 && far(h) <= 6 };
    for (const [kind, ok] of Object.entries(good)) for (const [hex, list] of P.camps(s)) {
      if (jobs() >= 3) return; if (z.zoc.has(hex) || z.hold.has(hex) || !ok(hex) || !STAFF.site(s, kind, hex)) continue; const row = E.workRow(G(), kind, hex); if (!row || Object.entries(row.cost).some(([k, n]) => E.have(G(), hex, k) < 3 * n)) continue; STAFF.begin(s, kind, hex, list, z);
    }
  };

  /* ---------- short trips of trucks that are still free ---------- */
  /** Ammunition, stores and water for troops who have none in their hex, from the nearest dump. */
  parts.rounds = function* () {
    const s = side(), z = P.zoc(s), route = {}, tried = new Set(), men = (h) => here(h).filter((u) => u.cls !== "convoy" && !u.rp && !u.trip), left = (id) => (E.workCpa(G(), id) || 0) - kit.spent(G().units[id]);
    const bare = (h) => { const l = men(h), toe = sum(l.filter((u) => E.isCombat(u)), E.toeOf), w = E.noStock(); if (toe > 0 && total(h, "ammo") < 1) w.ammo = Math.min(120, Math.ceil(3 * toe)); if (l.some((u) => u.short > 0) && total(h, "stores") < l.length) w.stores = 3 * l.length; if (l.some((u) => u.flags.noWater)) w.water = 6 * l.length; if (w.ammo && l.some((u) => E.tankCapacity(u, G().rulings) > 0) && total(h, "fuel") < 1) w.fuel = 30; return w; };
    const needs = [...P.camps(s).keys()].filter((h) => !z.hold.has(h) && !stormy(h)).map((h) => ({ h, w: bare(h) })).filter((x) => SUPPLIES.some((k) => x.w[k] > 0)).sort((x, y) => (y.w.water > 0) - (x.w.water > 0) || y.w.ammo - x.w.ammo).slice(0, 16);
    for (const { h, w } of needs) {
      const key = ["water", "ammo", "stores"].find((k) => w[k] > 0), cars = Object.values(G().units).filter((u) => u.cls === "convoy" && !u.rp && !u.trip && !u.parent && validHex(at(u)) && !tried.has(u.id) && !(P.ref.carts || []).includes(u.id) && left(u.id) >= 6 && P.dist(at(u), h) <= 20).sort((x, y) => P.dist(at(x), h) - P.dist(at(y), h)).slice(0, 4);
      for (const c of cars) {
        const id = c.id, now = () => G().units[id]; let from = "", amounts = null; if ((c.cargo[key] || 0) < Math.min(w[key], 20)) {
          const dumps = Object.keys(G().stocks).filter((d) => validHex(d) && d !== h && (E.placeAt(G(), d).dump === "real" || (key === "water" && E.piped(G(), d))) && E.have(G(), d, key) >= 2 * Math.min(w[key], 40) && P.dist(d, h) <= 20 && P.dist(d, at(c)) <= 20 && !z.hold.has(d)).sort((x, y) => P.dist(x, h) + P.dist(x, at(c)) - P.dist(y, h) - P.dist(y, at(c))); from = dumps[0]; if (!from) continue;
          if (at(now()) !== from) { yield* P.marching(s, "convoy drives", [id], from, { convoy: true, quiet: true, cp: Math.max(0, left(id) - 6) }); if (!now() || at(now()) !== from) { tried.add(id); continue; } }
          amounts = BASE.loadFor(G(), now(), from, w); if (!SUPPLIES.some((k) => amounts[k] > 0) || !act(s, "convoy loads", (g) => E.transfer(g, { id, hex: from, dir: "load", amounts }), { quiet: true })) { tried.add(id); continue; }
        }
        if (at(now()) !== h) yield* P.marching(s, "convoy drives", [id], h, { convoy: true, quiet: true, cp: Math.max(0, left(id) - 2) }); tried.add(id); yield; if (!now() || at(now()) !== h) continue;
        const cap = E.capacity(G(), h), down = Object.fromEntries(SUPPLIES.map((k) => [k, Math.floor(Math.max(0, Math.min(now().cargo[k] || 0, 2 * w[k], cap ? cap[k] - (Number((G().stocks[h] || {})[k]) || 0) - E.landedOf(G(), h, k) : 1e9)))])); if (SUPPLIES.some((k) => down[k] > 0)) act(s, "convoy unloads", (g) => E.transfer(g, { id, hex: h, dir: "unload", amounts: down }), { quiet: true }); break;
      }
    }
    void route;
  };

  /* ---------- what still needs attention ---------- */
  parts.sweep = function* (b) {
    const s = side(); void b;
    /* trucks that broke down leave more cargo than the rest can carry (54.2) */
    for (const u of Object.values(G().units)) { const over = () => E.loadOf(G().units[u.id]); if (!SUPPLIES.some((k) => u.cargo[k] > 0) || over() <= 1 + 1e-9) continue; const hex = at(u); if (!validHex(hex)) continue; for (const k of ["stores", "water", "fuel", "ammo"]) { const now = G().units[u.id], o = over(); if (o <= 1 + 1e-9) break; const has = now.cargo[k] || 0; if (!has) continue; let n = has; for (let x = 1; x <= has; x += Math.max(1, Math.floor(has / 40))) if (E.loadOf(now, { ...now.cargo, [k]: has - x }) <= 1 + 1e-9) { n = Math.ceil(x); break; } act(s, "a load too heavy for its trucks is left here", (g) => E.transfer(g, { id: u.id, hex, dir: "unload", amounts: { ...E.noStock(), [k]: Math.min(n, has) } }), { quiet: true }); }
      /* No trucks at all, or no CP left to unload: the excess is left on the ground all the same. */
      if (over() > 1 + 1e-9) { const now = G().units[u.id], rest = { ...now.cargo }; for (const k of ["stores", "water", "fuel", "ammo"]) { const has = rest[k] || 0; let lo = 0; while (lo < has && E.loadOf(now, { ...rest, [k]: has - lo }) > 1 + 1e-9) lo += Math.max(1, Math.ceil(has / 40)); rest[k] = Math.max(0, has - lo); if (E.loadOf(now, rest) <= 1 + 1e-9) break; }
        const gone = SUPPLIES.map((k) => [k, (now.cargo[k] || 0) - (rest[k] || 0)]).filter((x) => x[1] > 0); act(s, "a load no truck can carry", (g) => E.action(g, `${u.name} leaves what it cannot carry at ${hex}`, [], (n, lines) => { const st = E.stockOf(n, hex); for (const [k, x] of gone) { n.units[u.id].cargo[k] -= x; st[k] = (Number(st[k]) || 0) + x; } lines.push(gone.map(([k, x]) => `${fmt(x)} ${E.supplyNames[k]}`).join(", ")); }), { quiet: true }); } }
    yield; const dry = () => Object.values(G().units).filter((u) => u.flags.noWater).length; if (dry()) { BASE.feed(s); const a = E.waterStage(G()), n = a.blocked || !a.legal ? null : E.enact(G(), a); if (n && Object.values(n.units).filter((u) => u.flags.noWater).length < dry()) act(s, "water for those who had none", (g) => E.waterStage(g), { quiet: true }); }
    yield; if (E.rommelDue(G()) && s === "ax") STAFF.rommelMoves(); void REF; void SEA;
  };
})(window.P);
