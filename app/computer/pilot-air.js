/* The air war of one player at a real board: strategic missions, bases, and the missions of a stage. The planes and their supplies are handled by air.js;
 * here are the questions for what only the enemy knows (his planes, his Flak) and for the dice. */
(function (P) {
  "use strict";
  const E = window.CNA, { REF, sum, fmt, validHex } = E, A = REF.air, S = REF.sea, act = P.act, other = P.other, F = P.flyers, SEA = P.sea, { kit, parts } = P.pilot, { d66, d6, num, pick, hexAt, YES, once, rolled, tell, place, G, said, keepSaid } = kit;
  const side = () => kit.run().s, flight = (id) => F.flight(side(), id), up = (id) => F.aloft(side(), id), lane = (k) => /^lane:/.test(k), spot = (k) => (lane(k) ? `convoy lane ${k.slice(5)}` : validHex(k) ? place(k) : E.airPlace(k)), some = (n, w) => `${fmt(n)} ${w}${n === 1 ? "" : "s"}`;
  /** The planes of a flight in words. */
  const force = (id) => { const by = new Map(); for (const x of E.crewsOf(G(), id)) if (!x.l.back) by.set(x.l.t, (by.get(x.l.t) || 0) + x.l.n); return [...by].map(([t, n]) => `${fmt(n)} ${E.planeOf(t).name}`).join(", "); };
  const mission = (id) => { const f = flight(id); return `${E.MISSIONS[f.what].name}${f.night ? " by night" : ""}: ${force(id)}`; };
  /** What the last entry of the log says, for the enemy. */
  const news = (skip = /Tell the enemy|suppressed|None$/) => (G().log[G().log.length - 1] || { lines: [] }).lines.filter((l) => !skip.test(l)).join(". ");

  /* ---------- the enemy's planes ---------- */
  const TYPES = (s) => [["", "None"], ...Object.entries(A.planes).filter(([k]) => (s === "ax" ? !k.startsWith("cw") : k.startsWith("cw"))).map(([k, p]) => [k, p.name]).sort((a, b) => (a[1] < b[1] ? -1 : 1))];
  const ESCORT = [["capD", "escort or cover (defensive CAP)"], ["capO", "attack our planes (offensive CAP or scramble)"]], RAID = [["bomb", "bomb"], ["strafe", "strafe"], ["capD", "escort (defensive CAP)"], ["capO", "attack our planes (offensive CAP)"], ["flak", "suppress Flak"], ["recon", "look (reconnaissance)"], ["lift", "carry supplies or men"]];
  /** Fields for up to three kinds of planes the enemy shows. */
  const planes = (jobs, when) => { const list = TYPES(other(side())), on = (i) => (v) => when(v) && (!i || !!v[`t${i - 1}`]); return [0, 1, 2].flatMap((i) => [pick(`t${i}`, i ? "More of his planes" : "His planes", i ? list : list.slice(1), { need: !i, when: on(i), value: i ? "" : null }), num(`n${i}`, "How many", { need: true, min: 1, max: 60, when: (v) => on(i)(v) && !!v[`t${i}`] }), pick(`j${i}`, "What they do", jobs, { value: jobs[0][0], bad: (v, t) => { const k = v[`t${i}`], r = k && E.planeOf(k).rows[Math.max(0, E.cleanRow(k, 0) || 0)]; return r && /^cap/.test(t) && !r.init ? "These planes cannot fly CAP. [45.12]" : ""; }, when: (v) => on(i)(v) && !!v[`t${i}`] }), { k: `r${i}`, label: "Ratings of his rated pilots, if any, such as 3, 2", type: "text", when: (v) => on(i)(v) && !!v[`t${i}`] && !!E.planeOf(v[`t${i}`]).pilot }]); };
  const rows = (v) => [0, 1, 2].filter((i) => v[`t${i}`] && v[`n${i}`]).map((i) => ({ ...E.newFoe(), t: v[`t${i}`], row: Math.max(0, E.cleanRow(v[`t${i}`], 0) || 0), n: v[`n${i}`], job: v[`j${i}`], crew: (String(v[`r${i}`] || "").match(/\d+/g) || []).join(", "), m: i + 1 }));

  /* ---------- fights in the air ---------- */
  const war = (at, night, ids) => { const w = { ...E.newWar(), place: at, night, skip: {} }; for (const f of E.air(G()).out) if (!ids.includes(f.id)) w.skip[f.id] = true; return w; };
  /** When he attacks, he says which of our fighters each of his goes for (45.23). */
  function* hisPairs(key, name, w) {
    const r = E.dogfight(G(), w); if (r.att !== "them" || r.pairs.length < 2 || r.defenders.length < 2) return; const ours = r.defenders, label = (p) => `${ours.indexOf(p) + 1}. ${p.name}${p.pilot ? `, rated ${p.pilot}` : ""}`, at = (x) => ours.findIndex((p) => p.id === x.to) + 1;
    const v = yield* once(`${key} pairs`, { title: `Air combat over ${name}`, text: ["He has more fighters, so he attacks. Ask which of ours each of his goes for. Each of ours has to be attacked by one. [45.23]", `Ours: ${ours.map(label).join("; ")}.`], fields: [pick("how", "He attacks", [["even", "Spread evenly over ours"], ["own", "As he chooses"]], { value: "even" }), ...r.pairs.map((x, i) => num(`p${i}`, `His ${x.a.name}${x.a.pilot ? `, rated ${x.a.pilot}` : ""} number ${i + 1}: our number`, { min: 1, max: ours.length, need: true, value: String(at(x)), when: (y) => y.how === "own" }))] });
    if (v.how !== "own") return; const was = w.pair; w.pair = Object.fromEntries(r.pairs.map((x, i) => [x.a.id, ours[v[`p${i}`] - 1].id])); if (E.dogfight(G(), w).issues.some((i) => i.level === "illegal" && i.cite === "45.23")) { w.pair = was; P.left(`Each of our fighters over ${name} has to be attacked, so his were spread evenly.`); }
  }
  /** Our Flak at his planes. Returns what is left of them. */
  function* ourFlak(key, at, night, foe) {
    const s = side(), w = { ...war(at, night, []), foe, guns: {}, gunsAt: {}, ud: {}, ub: {}, uhit: {}, uback: {} }, sheet = () => E.flakOnThem(G(), w); let b = sheet(); if (!b.groups.some((x) => x.need)) return foe;
    if (validHex(at)) { const low = b.groups.filter((x) => x.need && x.sect === "e").length, n = b.groups.filter((x) => x.need).length, avail = E.have(G(), at, "ammo") + sum(E.unitsIn(G(), at), (u) => u.cargo.ammo || 0); let purse = Math.floor(avail / 3); for (const x of [...b.guns].sort((p, q) => (p.only ? 1 : 0) - (q.only ? 1 : 0) || q.aa - p.aa)) { const each = 2 * (x.only ? low : n), use = each ? Math.min(x.toe, Math.floor(purse / each)) : 0; purse -= use * each; w.guns[x.id] = x.toe - use; } b = sheet(); }
    const need = b.groups.filter((x) => x.on && x.need); if (!need.length) return foe;
    const v = yield* once(`${key} guns`, { title: `Our Flak over ${spot(at)}`, text: ["Two rolls of two dice, 11 to 66, for each group: first for planes shot down, then for planes turned back. [46.3]", ...need.map((x, i) => `${i + 1}. ${x.name}, ${some(x.planes.length, "plane")}`)], fields: [{ k: "rolls", label: `${2 * need.length} rolls, in this order`, type: "rolls", die: 66, n: 2 * need.length }] });
    need.forEach((x, i) => { w.ud[x.key] = v.rolls[2 * i]; w.ub[x.key] = v.rolls[2 * i + 1]; }); for (const x of sheet().groups) if (x.on && x.need) { const l = x.planes.map((p) => p.id), draw = (n) => Array.from({ length: n }, () => l.splice(Math.floor(P.rand() * l.length), 1)[0]); w.uhit[x.key] = draw(x.down || 0); w.uback[x.key] = draw(x.turn || 0); }
    const a = act(s, "our flak", (g) => E.flakOnThem(g, w)); if (!a) { P.left(`I could not record our Flak over ${spot(at)}: ${P.why(sheet())[0] || ""} Use the Air page.`); return foe; } tell(`our Flak over ${spot(at)}: ${news()}`); return a.foe.filter((f) => +f.n > 0);
  }
  /** Our planes against his at one place (45). */
  function* dogfight(key, at, night, ids, foe) {
    const s = side(), w = { ...war(at, night, ids), foe }; if (!E.airRoster(G(), w).us.length || !foe.length) return; const name = spot(at), caps = () => E.airRoster(G(), w).us.filter((p) => p.cap).length, his = sum(foe.filter((x) => /^cap/.test(x.job)), (x) => x.n); if (!caps() && !his) return;
    for (const x of E.flightsAt(G(), w).filter((y) => y.on && y.cap)) for (const y of x.crew) { const r = E.planeOf(y.l.t).rows; if (!y.l.jet && (r[y.l.row || 0] || {}).tanks && x.f.far && (x.f.far[y.l.at] || 99) <= r[E.cleanRow(y.l.t, y.l.row || 0)].range) w.jet[y.key] = Math.max(1, y.l.n - 1); }
    const who = P.pilot.holder(G()); if (who) w.init = who === s ? "us" : "them"; else { const v = yield* once("initiative", { title: "Who has the initiative?", text: ["It decides who attacks first in the air when both have as many fighters. [45.16]"], fields: [pick("who", "Initiative this Game-Turn", [["us", "We have it"], ["them", "The enemy has it"]])] }); w.init = v.who; }
    let r = E.dogfight(G(), w); if (!r.must) {
      w.weStart = caps() > 0 && caps() * 1.2 >= his; if (!w.weStart) { const v = his ? yield* once(`${key} start`, { title: `Air combat over ${name}`, text: ["Nobody has to fight here. [45.14]"], fields: [pick("go", "Does he attack our planes?", YES)] }) : { go: "no" }; w.theyStart = v.go === "yes"; if (!w.theyStart) { if (act(s, "everyone goes home", (g) => E.turnBack(g, { ...w, free: true }), { quiet: true })) tell(`nobody fights over ${name}, so every mission there is called off`); return; } }
    }
    yield* hisPairs(key, name, w); let asked = false;
    for (let round = 0; round < 40; round++) {
      r = E.dogfight(G(), w); const extra = asked || r.open1 ? null : r.chases.find((c) => c.side === "them" && !c.forced); if (extra) {
        asked = true; const v = yield* once(`${key} second`, { title: `Air combat over ${name}`, text: ["He has fighters to spare. They may attack our other planes in a second round. [45.31]"], fields: [pick("go", "Do they?", YES, { value: "yes" })] }); if (v.go === "no") { w.hold = { ...(typeof w.hold === "object" ? w.hold : {}), them: true }; r = E.dogfight(G(), w); }
      } const open = r.steps.filter((x) => x.open), wave = open.length ? Math.min(...open.map((x) => x.wave)) : 0, list = open.filter((x) => x.wave === wave); if (!list.length) break;
      const v = yield* once(`${key} air ${round}`, { title: `Air combat over ${name}`, text: [`${wave === 1 ? "First" : "Second"} round. Two dice, 11 to 66, for each shot. A shot at or by a plane that is already down is left out. [45.5]`, ...list.map((x, i) => `${i + 1}. ${x.a.side === "us" ? "Our" : "His"} ${x.a.name} at ${x.b.side === "us" ? "our" : "his"} ${x.b.name}`)], fields: [{ k: "rolls", label: kit.many(list.length), type: "rolls", die: 66, n: list.length }] });
      list.forEach((x, i) => { const y = E.dogfight(G(), w).steps.find((z) => z.id === x.id); if (y && y.open) w.roll[x.id] = v.rolls[i]; });
    }
    const a = act(s, "air combat", (g) => E.fightAir(g, w)); if (!a) { P.left(`I could not record the air combat over ${name}: ${P.why(E.fightAir(G(), w))[0] || ""} Use the Air page.`); return; } const lost = r.lost, words = (l) => { const m = new Map(); for (const p of l) m.set(E.planeOf(p.t).name, (m.get(E.planeOf(p.t).name) || 0) + 1); return [...m].map(([k, n]) => `${n} ${k}`).join(", ") || "none"; };
    tell(`air combat over ${name}: you lose ${words(lost.them)}, we lose ${words(lost.us)}`); foe.splice(0, foe.length, ...((a.foe || []).filter((x) => +x.n > 0)));
  }
  /** His Flak at our planes over their target (46). Planes that are hit are drawn by the app, as chance has to choose them. */
  function* flak(key, at, night, ids, aa) {
    const s = side(), w = { ...war(at, night, ids), aa }, sheet = () => E.flakOnUs(G(), w); if (!sheet().groups.length || !(sum(Object.values(aa), (x) => +x || 0) || A.boxFlak[at])) return; const need = sheet().groups.filter((x) => x.need); if (need.length) {
      const v = yield* once(`${key} flak`, { title: `Flak over ${spot(at)}`, text: ["Two rolls of two dice, 11 to 66, for each group: first for planes shot down, then for planes turned back. [46.3]", ...need.map((x, i) => `${i + 1}. ${x.name}, ${some(x.planes.length, "plane")}`)], fields: [{ k: "rolls", label: `${2 * need.length} rolls, in this order`, type: "rolls", die: 66, n: 2 * need.length }] });
      need.forEach((x, i) => { w.fd[x.key] = v.rolls[2 * i]; w.fb[x.key] = v.rolls[2 * i + 1]; });
    }
    for (const x of sheet().groups) if (x.need) { const l = x.planes.map((p) => p.id), draw = (n) => Array.from({ length: n }, () => l.splice(Math.floor(P.rand() * l.length), 1)[0]); w.hit[x.key] = draw(x.down || 0); w.back[x.key] = draw(x.turn || 0); }
    const a = act(s, "enemy flak", (g) => E.flakOnUs(g, w)); if (a) tell(`your Flak over ${spot(at)}: ${news()}`); else P.left(`I could not record his Flak over ${spot(at)}. Use the Air page.`);
  }

  /* ---------- results of our missions ---------- */
  function* look(key, id) {
    const s = side(), f = flight(id), n = up(id), v = yield* once(`${key} die`, { title: `Reconnaissance of ${place(f.to)}`, text: [`${some(n, "plane")} over the hex. [42.27]`], fields: [d6("die", "Die")] }), odds = E.scoutThem(G(), { ...E.newHit(), id, die: v.die, seen: [] }).told, most = odds === Infinity ? 20 : odds || 0; let seen = [];
    if (most) { const w = yield* once(`${key} seen`, { title: `What stands at ${place(f.to)}?`, text: [odds === Infinity ? "The enemy tells of every unit there." : `The enemy tells of ${some(most, "unit")}: tanks first, then infantry, then artillery. [42.2]`, "One unit on a line, with its TOE if he tells it, such as: 7 Pz 24 TOE."], fields: [{ k: "text", label: "Units he names", type: "text", lines: 5 }] }); seen = P.enemy.read(G(), w.text.split(/\n|;/).filter((l) => l.trim()).map((l) => `${f.to} ${l}`).join("\n")).filter((x) => x.name).slice(0, most).map((x) => { const t = x.refs.length === 1 ? P.enemy.typeOf(x.refs[0]) : { type: "other", mot: false }; return { name: x.refs.length === 1 ? P.enemy.longName(x.refs[0]) : x.name, ...t, toe: x.toe == null ? "" : x.toe }; }); }
    act(s, "reconnaissance", (g) => E.scoutThem(g, { ...E.newHit(), id, die: v.die, seen })); kit.refresh();
  }
  function* hit(key, id, o) {
    const s = side(), f = flight(id), at = f.to, hex = validHex(at), what = f.what, u = { ...E.newHit(), id, line: o.line || "road", fort: hex ? String(o.fort == null ? E.fortAt(G(), at).level : o.fort) : "", cls: o.cls || "infantry", first: !!o.first, shots: [{ tac: "", roll: "", sum: "" }] }, d2 = `${E.MISSIONS[what].name}, ${spot(at)}`;
    if (hex && what === "bFort" && +u.fort !== E.fortAt(G(), at).level) act(s, "the fortification on the map", (g) => E.setWork(g, at, "fort", +u.fort), { quiet: true });
    const a = yield* rolled(`Result over ${spot(at)}`, [`${force(id)}. [41.5]`], () => {
      const x = E.clone(u); let r = E.hitThem(G(), x); for (const m of r.mines || []) if (m.need) x.dice[m.i] = P.ask(`Mines, ${d2}`); r.parts.forEach((p, i) => { if (p.col < 0) return; const roll = P.ask(`${p.name}, ${d2}`, 66); if (/^s\d/.test(p.key)) x.shots[i].roll = roll; else x.roll[p.key] = roll; });
      r = E.hitThem(G(), x); r.parts.forEach((p, i) => { if (!p.count) return; const n = sum(Array.from({ length: p.result }, () => P.ask(`${p.name}, losses at ${spot(at)}`)), (y) => y); if (/^s\d/.test(p.key)) x.shots[i].sum = n; else x.sum[p.key] = n; }); return act(s, `result of ${what}`, (g) => E.hitThem(g, x));
    });
    if (!a) { P.left(`I could not record the attack on ${spot(at)}. Use the Air page.`); return; } tell(`${mission(id)} at ${spot(at)}${what === "bUnits" ? `, at ${{ infantry: "infantry", armor: "armor", gun: "guns" }[u.cls]}` : ""}: ${news()}`);
  }
  /** One mission with its escort from the enemy's answer to the result. */
  function* play(key, m) {
    if (said(key) === "done") return; const main = flight(m.main), ids = m.ids.filter((id) => flight(id)); if (!main) { keepSaid(key, "done"); return; } const s = side(), at = main.to, night = !!main.night, hex = validHex(at), name = spot(at);
    if (up(m.main)) {
      const probe = E.flakOnUs(G(), { ...war(at, night, ids), aa: { heavy: 20, light: 20, ship: 0, other: 20 } }), guns = probe.groups.some((x) => x.need), fort = hex && ["bUnits", "bFort"].includes(main.what), met = (v) => v.meets === "yes";
      const v = yield* once(`${key} foe`, { title: `Our planes over ${name}`, text: ["Show the enemy these planes, and ask for his answer. [40.2, 46.0]", ...(night ? ["By night each of his squadrons first has to find them: one die each, a 1 finds them, for night fighters 1 to 3. Enter only the planes that do. [41.46, 41.47]"] : []), ...ids.map((id) => mission(id))], tell: ids.map((id) => `${name}: ${mission(id)}`), fields: [...(main.what === "vRecon" ? [] : [pick("meets", "Does he meet them with planes?", YES, { value: "no" }), ...planes(ESCORT.slice().reverse(), met)]), ...(guns ? [num("heavy", "His heavy Flak Points", { value: "0" }), num("light", "His light Flak Points", { value: "0" }), num("ship", at === "Malta" || main.kind === "s" || (hex && E.map.coastal(at)) ? "Flak Points of his ships or convoy" : "Flak Points of ships", { value: "0" }), num("low", "His Flak Points that count only against low planes", { value: "0" })] : []), ...(fort ? [num("fort", "Fortification level there", { max: 3, value: String(E.fortAt(G(), at).level) })] : [])] });
      const foe = v.meets === "yes" ? rows(v) : []; if (foe.length && !(main.fought || []).length) yield* dogfight(key, at, night, ids, foe); const still = ids.filter((id) => flight(id) && flight(id).to === at && up(id));
      if (guns && still.length && !still.some((id) => flight(id).flak)) yield* flak(key, at, night, still, { heavy: v.heavy || 0, light: v.light || 0, ship: v.ship || 0, other: v.low || 0 });
      if (up(m.main) && !flight(m.main).hit) { if (main.what === "recon") yield* look(key, m.main); else if (E.isRaid(flight(m.main))) yield* hit(key, m.main, { ...m, fort: v.fort }); }
    }
    keepSaid(key, "done"); yield { kind: "save" };
  }

  /* ---------- what to fly ---------- */
  const bombs = (what, to, o) => F.send(side(), what, to, { quiet: true, ...o });
  /** Up to four missions of a stage: troops in front of ours, a port he unloads in, a dump, and a look at what we may attack. */
  function plan(b) {
    const s = side(), o = other(s), g = G(), foes = P.fighters(o), ours = [...P.fighters(s).keys()], out = [], near = (h) => Math.min(99, ...ours.map((x) => P.dist(x, h))), toe = (h) => sum(foes.get(h), (u) => E.toeOf(u)), stacks = [...foes.keys()].filter((h) => E.placeAt(g, h).kind !== "city" && near(h) <= 12);
    const add = (main, more = {}) => { out.push({ main, ids: [main], ...more }); return out[out.length - 1]; }, cover = (m, n = 4) => { const f = flight(m.main), id = F.send(s, "capD", f.to, { n, min: 2, quiet: true, night: !!f.night }); if (id && id !== true) m.ids.push(id); return m; };
    const aims = [...stacks].sort((x, y) => (near(x) <= 2 ? 0 : 1) - (near(y) <= 2 ? 0 : 1) || (x === b.goal ? -1 : y === b.goal ? 1 : 0) || toe(y) - toe(x)).slice(0, 5);
    for (const h of aims) { const k = { infantry: 0, armor: 0, gun: 0 }; for (const u of foes.get(h)) { const c = E.classOf(P[o], u.id); if (c in k) k[c] += E.toeOf(u); } const cls = Object.keys(k).sort((x, y) => k[y] - k[x])[0], id = bombs("bUnits", h, { n: 24, min: 3 }); if (id) { cover(add(id, { cls }), 6); break; } }
    const ports = [...SEA.LAND.filter((n) => E.portOf(g, n).held === o && S.ports[n].hexes.length).map((n) => S.ports[n].hexes.find(validHex)), ...(s === "cw" ? ["Tripoli"] : [])].filter((h, i, l) => h && l.indexOf(h) === i).sort((x, y) => (validHex(x) ? near(x) : 60) - (validHex(y) ? near(y) : 60));
    for (const h of ports) { const night = s === "cw" ? bombs("bPort", h, { n: 18, min: 3, night: true, coast: true }) : null, id = night || bombs("bPort", h, { n: 18, min: 3, coast: true }); if (id) { const m = add(id); if (!night) cover(m, 6); break; } }
    for (const h of F.targets(s, "bDump", false).filter((x) => near(x) <= 30).sort((x, y) => near(x) - near(y)).slice(0, 4)) { const id = bombs("bDump", h, { n: 18, min: 3 }); if (id) { cover(add(id), 4); break; } }
    const said1 = new Set(E.recon(g).seen.filter((x) => x.toe != null && x.gt === g.gt).map((x) => x.hex)); for (const h of aims.filter((x) => !said1.has(x) && !out.some((m) => flight(m.main).to === x))) { const id = bombs("recon", h, { n: 8 }); if (id) { add(id); break; } }
    if (!out.length) for (const h of aims) { const id = bombs("sInf", h, { n: 8, min: 3 }); if (id) { add(id); break; } }
    return out;
  }
  /** His missions against us: our fighters go up. The damage he does is entered on the Air page. */
  function* visitors() {
    const s = side(), also = [...new Set(["bPort", "bField"].flatMap((what) => E.aims(other(s), what)))], v = yield* once("visitors", { title: "Does the enemy fly against us?", text: ["Ask where his planes attack in this stage. Our fighters scramble to meet them. Leave the hexes empty if he flies nowhere. [40.3]"], fields: [hexAt("h0", "He attacks at", { also }), hexAt("h1", "And at", { also }), hexAt("h2", "And at", { also }), pick("night", "When", [["no", "By day"], ["yes", "By night"]], { value: "no" })] }), night = v.night === "yes", list = [...new Set([v.h0, v.h1, v.h2].filter(Boolean))]; if (!list.length) return;
    for (const [i, h] of list.entries()) {
      const key = `guest ${i}`; if (said(key) === "done") continue; let id = said(`${key} id`); if (id == null) { id = F.send(s, "scramble", h, { n: 8, night, quiet: true }) || 0; keepSaid(`${key} id`, id); }
      if (id && flight(id)) {
        if (E.seekers(G()).length) yield* rolled(`Do our fighters reach ${spot(h)}?`, ["A scramble rolls to get there in time, and at night to find him. [40.34, 41.47]"], () => { const seek = {}; for (const x of E.seekers(G())) { if (x.take != null) seek[`${x.key}.take`] = P.ask(`${x.name}: ${x.take} or less`); if (x.find != null) seek[`${x.key}.find`] = P.ask(`${x.name} looks for him: ${x.find} or less`); } return act(s, "do the fighters get there", (g) => E.seek(g, { seek })); });
      }
      const met = id && flight(id) && up(id), w = yield* once(`${key} foe`, { title: `His planes over ${spot(h)}`, text: [met ? `We meet them with ${force(id)}.` : "None of our fighters meets them."], tell: met ? [`${mission(id)} over ${spot(h)}`] : [], fields: planes(RAID, () => true) }); let foe = said(`${key} left`);
      if (!foe) { foe = rows(w); if (met && !(flight(id).fought || []).length) yield* dogfight(key, h, night, [id], foe); keepSaid(`${key} left`, foe); yield { kind: "save" }; }
      if (foe.length && said(`${key} shot`) == null) { foe = yield* ourFlak(key, h, night, foe); keepSaid(`${key} left`, foe); keepSaid(`${key} shot`, "done"); yield { kind: "save" }; } const hits = foe.filter((f) => ["bomb", "strafe"].includes(f.job));
      if (hits.length) P.left(`He attacks ${spot(h)} with ${hits.map((f) => `${fmt(f.n)} ${E.planeOf(f.t).name}`).join(" and ")}. Enter the damage under The enemy attacks us on the Air page.`); else tell(`none of your planes that attack ${spot(h)} gets through`); keepSaid(key, "done"); yield { kind: "save" };
    }
  }
  /** Men and supplies for planes that landed or drop. */
  const freight = (what) => { const s = side(); for (const h of E.haulers(G()).filter((x) => x.what === what || (what !== "stay" && x.what !== "stay"))) for (let i = 0; i < h.bases.length; i++) { const x = E.haulers(G()).find((y) => y.id === h.id); if (x && x.bases.some((y) => !x.done.includes(y))) F.cargo(s, x, h.what === "drop" ? { kinds: ["ammo", "stores"], men: 1 } : {}); } };

  /* ---------- the steps ---------- */
  parts.air = function* (b) {
    const s = side(); if (!E.squads(G()).length) return; if (said("lifts") == null) { keepSaid("lifts", F.transports(s)); yield { kind: "save" }; } for (const [i, id] of said("lifts").entries()) yield* play(`lift ${i}`, { main: id, ids: [id] }); freight("lift"); freight("stay"); yield;
    if (said("air") == null) { const list = plan(b); keepSaid("air", list); yield { kind: "save" }; }
    for (const [i, m] of said("air").entries()) yield* play(`air ${i}`, m); yield* visitors(); freight("lift");
    if (said("landed") !== "done") { F.home(s); keepSaid("landed", "done"); } for (const f of E.air(G()).out.filter((x) => x.kind === "t")) P.left(`${E.MISSIONS[f.what].name} at ${spot(f.to)} is still in the air. Bring it home on the Air page.`);
    yield* rolled("Planes that went down", ["A 1 brings the plane home damaged. The pilot is safe on 1 or 2. [45.6]"], () => F.after(s)); F.dust(s); yield; F.move(s); yield; yield* rolled("Refit of the planes", ["One die for each squadron, for how many of its planes are ready to fight again. [38.2]"], () => F.ready(s)); SEA.bases();
  };
  parts.bases = function* () {
    const s = side(); if (s === "cw" && !(G().air || {}).malta) P.left("Set the fields of Malta on the Air page."); yield* rolled("Air bases", ["Planes that flee a base the enemy stands next to, and the pilots of the month. [37.33, 34.83]"], () => F.organize(s)); yield;
    for (let i = 0; i < 6; i++) { const m = E.arrivals(G()); if (!m || m.left < 1) break; const was = G(); F.arrive(s); if (G() === was) break; yield; }
  };

  /* ---------- the war at sea from the air ---------- */
  /** Work on the fields of Malta and those off map E (44.13, 36.5), and guns for the island (44.18). */
  function* island() {
    const s = side(), due = E.toBuild(G()), fields = G().gt >= 3 && G().gt !== 26 ? due.fields : []; if (fields.length || due.afar.length) yield* rolled("Work on the airfields", ["One die for each field of Malta, and one for all the fields off map E together. [44.13, 36.5]"], () => {
      const dice = Object.fromEntries(fields.map((k) => [k, P.ask(k)])), die = due.afar.length ? P.ask("The fields off map E") : "", give = {}; let far = due.afar.length ? A.malta.build[die] : 0; for (const k of due.afar) { const n = Math.min(far, A.off[k].max - E.maltaLevel(G(), k)); if (n > 0) { give[k] = n; far -= n; } } return act(s, "work on Malta", (g) => E.buildMalta(g, { dice, die, give })); });
    const gun = E.aaPool(G())[0], to = ["Luqa", "Takali", "Hal Far", "Safi"].sort((a, b) => E.maltaAa(G(), a) - E.maltaAa(G(), b))[0]; if (gun && G().gt >= 7 && kit.okTry((g) => E.sendAa(g, { from: gun.id, to }))) act(s, "guns to Malta", (g) => E.sendAa(g, { from: gun.id, to }));
    if (E.maltaLevel(G(), "Luqa") > 1) SEA.come(s, "Malta scouts", { nat: "cw", base: "Luqa", role: "bomber" }, (t) => /Maryland/.test(t)); SEA.come(s, "Malta flying boats", { nat: "cw", base: "Kalafrana", role: "bomber", boat: true }, (t) => /Sunderland/.test(t));
  }
  const duty = () => { const s = side(); for (const q of SEA.atSea(s)) if (!E.dutyOf(G(), q) && !((q.flew || {}).gt === G().gt && q.flew.t)) act(s, "strategic duty", (g) => E.setDuty(g, q.id, "s"), { quiet: true }); };
  const back = (id) => { if (flight(id)) act(side(), "planes come home", (g) => E.comeHome(g, { id }), { quiet: true }); };
  /** Look for convoys and bomb the first that is found (42.5, 41.6). */
  function* convoys() {
    const s = side(); if (said("lanes") == null) {
      const spies = E.squads(G()).find((q) => q.name === "Malta scouts"); if (spies) spies.lots.forEach((l, i) => { if (l.load && SEA.scout(l) >= 0) act(s, "scouts leave their bombs behind", (g) => E.fixLot(g, spies.id, i, { load: "", row: SEA.scout(l) }), { quiet: true }); });
      const out = []; if (!Object.keys(E.seenLanes(G())).length) for (const l of S.lanes.filter((x) => x.gt <= G().gt).slice(0, 3)) { const c = SEA.crew(s, "vRecon", `lane:${l.id}`, 9), f = c && SEA.fly(s, "vRecon", `lane:${l.id}`, c.take, "look for a convoy"); if (f) out.push({ id: f.id, lane: l.id, n: c.n }); } keepSaid("lanes", out); yield { kind: "save" };
    }
    const list = said("lanes").filter((x) => flight(x.id) && !flight(x.id).hit), top = (x) => E.findOn(up(x.id)); if (list.length) {
      const v = yield { title: "Do we find his convoys?", text: ["Two dice, 11 to 66, for each lane. If the roll is low enough the enemy tells what sails there. [42.53]"], fields: list.flatMap((x) => { const l = S.lanes.find((y) => y.id === x.lane); return [d66(`d${x.lane}`, `${l.from} to ${l.to}, ${fmt(top(x))} or less`), pick(`s${x.lane}`, "What sails there", [["none", "Nothing"], ...Object.entries(E.CONVOY_SIZES).map(([k, t]) => [k, `${k}, ${t}`])], { when: (w) => E.ROLLS.includes(+w[`d${x.lane}`]) && +w[`d${x.lane}`] <= top(x) })]; }) };
      for (const x of list) act(s, "find a convoy", (g) => E.findConvoy(g, { lane: x.lane, roll: v[`d${x.lane}`], there: v[`s${x.lane}`] || "" })); yield { kind: "save" };
    }
    if (said("hunt") == null) { const l = S.lanes.find((x) => E.isFound(G(), `lane:${x.id}`)), c = l && SEA.crew(s, "vBomb", `lane:${l.id}`), f = c && SEA.fly(s, "vBomb", `lane:${l.id}`, c.take, "bomb a convoy"); keepSaid("hunt", f ? { main: f.id, ids: [f.id] } : { main: 0, ids: [] }); yield { kind: "save" }; }
    if (said("hunt").main) yield* play("hunted", said("hunt")); for (const id of [...said("lanes").map((x) => x.id), said("hunt").main]) back(id);
  }
  /** The enemy looks for our convoys and bombs one (42.53, 41.6, 56.16). This comes before anything of theirs lands. */
  function* hunters() {
    const s = side(), gt = G().gt, sails = (l) => E.convoyInfo(G(), gt, l.id), open = S.lanes.filter((l) => l.gt <= gt); if (said("hunters") === "done" || !open.some((l) => sails(l).tons > 0)) return;
    const v = yield* once("hunters", { title: "Does the enemy look for our convoys?", text: ["Ask him which lanes he searches, before the first stage of the Game-Turn. He rolls for each. Enter the lanes where he finds something if it is there. [42.53]"], fields: open.map((l) => pick(`l${l.id}`, `${l.from} to ${l.to}`, [["no", "Not searched, or the roll failed"], ["yes", "His roll succeeds"]], { value: "no" })) }), found = open.filter((l) => v[`l${l.id}`] === "yes");
    for (const l of found) { const x = sails(l); tell(x.tons > 0 ? `${l.from} to ${l.to}: a convoy of size ${x.sizes[0]}` : `${l.from} to ${l.to}: no convoy`); }
    for (const l of found.filter((x) => sails(x).tons > 0)) {
      const key = `hunter ${l.id}`, name = `${l.from} to ${l.to}`, at = `lane:${l.id}`; if (said(key) === "done") continue;
      const w = yield* once(`${key} foe`, { title: `Our convoy from ${name}`, text: ["He has found it. Ask whether he attacks it with planes. [41.6]"], fields: [pick("go", "Does he attack it?", YES, { value: "no" }), ...planes([["bomb", "bomb the ships"], ["flak", "suppress Flak"], ["capD", "escort (CAP)"]], (x) => x.go === "yes"), pick("torp", "Do most of his bombers carry torpedoes?", YES, { value: "no", when: (x) => x.go === "yes" })] });
      if (w.go === "yes") {
        const left = said(`${key} left`) || (yield* ourFlak(key, at, false, rows(w))), bombers = left.filter((f) => f.job === "bomb"); keepSaid(`${key} left`, left);
        if (bombers.length) { const b = yield* once(`${key} bombs`, { title: `His bombers over our convoy`, text: [`${bombers.map((f) => `${fmt(f.n)} ${E.planeOf(f.t).name}`).join(", ")} get through. Ask for their Bomb Points${w.torp === "yes" ? ", before the addition for torpedoes" : ""}. [41.6]`], fields: [num("n", "Bomb Points", { need: true }), d66("roll", "His roll for the attack, 11 to 66", { when: (x) => +x.n > 0 })] });
          if (b.n > 0) { const a = act(s, "convoy attacked", (g) => E.hitUs(g, { ...E.newRaid(), what: "vBomb", place: at, bomb: String(b.n), torp: w.torp === "yes", roll: b.roll })); if (a) tell(`your attack on the convoy from ${name}: ${news()}`); else P.left(`I could not record the attack on the convoy from ${name}. Enter it on the Air page before it lands.`); } }
      }
      keepSaid(key, "done"); yield { kind: "save" };
    }
    keepSaid("hunters", "done");
  }
  /** The Axis raid on Malta (44.2). */
  function* malta() {
    const s = side(), g = G(), north = sum(E.squads(g).flatMap((q) => q.lots.filter((l) => ["Sicily", "Italy"].includes(l.at) && l.fuel && !F.away(l))), (l) => l.n), now = E.raidNow(g); if (!now && north < 6) return;
    if (!now && !E.maltaBook(g).scn) act(s, "limits of the raids on Malta", (x) => E.setRaids(x, { scn: { graziani: "60", "race-for-tobruk": "61", crusader: "62", "last-chance": "63", "long-retreat": "63r" }[x.scenario] || "64", used: {} }), { quiet: true });
    if (!now) { const lv = [["IV", "III", "II", "I"][g.gt % 4], "II", "I"].find((k) => E.usesLeft(G(), k)); if (!lv) return; const v = yield { title: "Raid on Malta", text: [`We use Availability Level ${lv}. Roll two dice for the planes that may go. [44.42]`], fields: [{ k: "dice", label: "Sum of two dice", type: "2d6", need: true }] }; if (!act(s, "roll for a raid on Malta", (x) => E.raidRoll(x, { level: lv, dice: v.dice }))) return; yield { kind: "save" }; }
    if (E.raidNow(G()).done) return;
    if (said("malta") == null) {
      for (const [k, l] of E.raiders(G()).flatMap((q) => q.lots.map((y, i) => [`${q.id}.${i}`, y]))) { const d = (E.airDist(l.at, "Luqa") || { n: 0 }).n, best = E.planeOf(l.t).rows.map((r, i) => [r, i]).filter(([r]) => !r.only && r.bomb && r.range >= d).sort((a, b) => b[0].bomb - a[0].bomb)[0]; if (best && best[1] !== (l.row || 0)) act(s, "another load for the raid", (x) => E.raidLoad(x, k, best[1]), { quiet: true }); }
      const c = SEA.crew(s, "mBomb", "Luqa"), room = Object.fromEntries(E.raidRoom(G()).map((x) => [x.t, x.north])); if (c) for (const key of Object.keys(c.take)) { const [id, i] = key.split("."), q = E.air(G()).sq[id]; if (q.raid) continue; const t = q.lots[i].t, k = Math.min(c.take[key], room[t] || 0); room[t] = (room[t] || 0) - k; if (k > 0) c.take[key] = k; else delete c.take[key]; }
      const f = c && Object.keys(c.take).length ? SEA.fly(s, "mBomb", "Luqa", c.take, "bomb Malta") : null; if (!f) { act(s, "call the raid on Malta off", (x) => E.raidOff(x)); return; } keepSaid("malta", { main: f.id, ids: [f.id] }); yield { kind: "save" };
    }
    yield* play("maltese", said("malta")); act(s, "home from Malta", (x) => E.raidHome(x, { lost: {} }));
  }
  /** His raid on Malta: our fighters there go up (44.2). */
  function* siege() {
    const s = side(), v = yield* once("siege", { title: "Does the enemy raid Malta?", text: ["Ask him before the first stage of the Game-Turn. Our fighters on the island will meet him. [44.2]"], fields: [pick("raid", "Does he bomb Malta?", YES, { value: "no" })] }); if (v.raid !== "yes" || said("siege over") === "done") return;
    if (said("siege id") == null) { const c = SEA.crew(s, "mCap", "Luqa", 24), f = c && SEA.fly(s, "mCap", "Luqa", c.take, "fighters over Malta"); keepSaid("siege id", f ? f.id : 0); yield { kind: "save" }; } const id = said("siege id");
    if (id && flight(id)) { const w = yield* once("siege foe", { title: "His planes over Malta", text: [`We meet them with ${force(id)}.`], tell: [`Malta: ${mission(id)}`], fields: planes(RAID, () => true) }); if (!(flight(id).fought || []).length) yield* dogfight("siege", "Luqa", false, [id], rows(w)); }
    P.left("He raids Malta. Enter our Flak and the damage on the Air page."); if (id) back(id); keepSaid("siege over", "done"); yield { kind: "save" };
  }
  const noIsland = () => side() === "cw" && !(G().air || {}).malta;
  parts.planning = function* () { if (noIsland()) return; duty(); if (side() === "cw") { yield* island(); yield* siege(); } else yield* malta(); };
  parts.lanes = function* () {
    const s = side(); if (noIsland()) return; yield* (s === "cw" ? convoys() : hunters());
    yield* rolled("Planes that went down", ["A 1 brings the plane home damaged. The pilot is safe on 1 or 2. [45.6]"], () => F.after(s));
  };
})(window.P);
