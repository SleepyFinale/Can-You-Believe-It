/* The strong computer player. It sees only what a player at the table may see: which counters stand where, printed strengths, and what fights have shown.
 * Each stage it picks a goal for its field force, moves by weighing the way to the goal against the danger, and attacks where the odds pay. */
(function (P) {
  "use strict";
  const E = window.CNA, { REF, TRUCKS, SUPPLIES, sum, normHex, validHex } = E, MAP = E.map, act = P.act, other = P.other, LAND = P.land, BASE = P.base;
  const DEF = {
    kill: 1, loss: 0.9, least: 0.6,             // what a TOE point of his and of ours is worth, and the least an attack must promise
    ground: 2.2, prize: 0.23,                     // worth of taking a hex, and of each Victory Point in it
    risk: 0.68, dare: 0.8,                       // how much danger weighs, and how much of his strength our support must match
    bold: 1.15,                                 // strength ratio at which a goal looks as good as taken
    far: 90,                                    // CP of road at which a goal is worth half
    prior: 0.8, know: 9,                        // share of his printed strength expected, and stages a sighting stays good
    carts: 120, base: 12, seize: 2.5, hold: 0.8, trust: 0.35, siege: 2, delta: 60, last: 3, over: 1, garrison: 0.35, dry: 1, patience: 1.25, back: 1, thirst: 0.92, duty: 1.5, urgent: 1, shed: 1, points: 1.5, between: 0, timely: 0.5, errand: 1,
    clear: 0, mass: 0, seen: 0, way: 0,          // see LONG
  };
  /* Only for the Commonwealth in the full campaign, where these were measured: assault lone engineers and headquarters that block the way; near the goal count on
   * friends who have yet to move; judge a garrison by the Raw points it named in an assault; take a place he holds first when it is no more than this much of a detour. The last four make him bolder: his attacks cost far less than they kill, and there were too few of them. */
  const LONG = { clear: 1, mass: 1, seen: 1, way: 1.3, risk: 0.4, dare: 0.5, least: 0.3, kill: 1.4 };
  const FOOT = { clear: 2, gravel: 2, salt_marsh: 3, heavy_vegetation: 3, rough: 3, mountain: 4, delta: 2, desert: 3, major_city: 1 }, MOT = { clear: 2, gravel: 2, salt_marsh: 2, heavy_vegetation: 3, rough: 4, mountain: 6, delta: 4, desert: 4, major_city: 0.5 };
  const SIDE = { ridge: [2, 4], up_slope: [2, 4], down_slope: [1, 2], wadi: [1, 4], minor_river: [3, 6], up_escarpment: [6, 90], down_escarpment: [4, 8], major_river: [90, 90] };
  const isTop = (g, u) => !u.parent || !g.units[u.parent], spent = (u) => u.stage.own + u.stage.enemy, hexOf = (g, u) => normHex(E.topOf(g, u).hex);

  /* ---------- the ground ---------- */
  const LANDS = []; for (const m of "ABCDE") for (let c = 1; c <= 60; c++) for (let q = 1; q <= 33; q++) { const h = `${m}${String(c).padStart(2, "0")}${String(q).padStart(2, "0")}`; if (validHex(h) && MAP.land(h)) LANDS.push(h); }
  const NO = new Map(LANDS.map((h, i) => [h, i])), WEB = [null, null];
  /** For every hex: its neighbours and the CP to come from each of them, on foot (0) or on wheels (1). */
  const web = (k) => (WEB[k] = WEB[k] || LANDS.map((a) => { const T = k ? MOT : FOOT, base = T[MAP.groundAt(a)] || 2, out = []; for (const b of P.near(a)) if (NO.has(b)) { const x = MAP.crossing(b, a); out.push(NO.get(b), x.road ? (k ? 0.5 : 1) : (x.track ? base / 2 : base) + sum(x.sides, (y) => (SIDE[y] ? SIDE[y][k] : 1))); } return out; }));
  const fields = new Map();
  /** CP from every hex to the nearest of `goals`, on foot or on wheels. Costs are halves, so a list for each half CP serves as the queue. */
  function field(goals, mot) {
    const key = `${mot ? "m" : "f"}${[...goals].sort().join()}`; if (fields.has(key)) return fields.get(key); if (fields.size > 400) fields.clear();
    const W = web(mot ? 1 : 0), best = new Float32Array(LANDS.length).fill(999), lists = [[]]; for (const h of goals) if (NO.has(h)) { best[NO.get(h)] = 0; lists[0].push(NO.get(h)); }
    for (let d = 0; d < lists.length; d++) for (const a of lists[d] || []) { const v = best[a]; if (Math.floor(v * 2) !== d) continue; const w = W[a]; for (let i = 0; i < w.length; i += 2) { const n = v + w[i + 1]; if (n < best[w[i]] - 1e-6) { best[w[i]] = n; const k = Math.floor(n * 2); (lists[k] = lists[k] || []).push(w[i]); } } }
    fields.set(key, best); return best;
  }
  const cost = (f, h) => { const i = NO.get(h); return i == null ? 999 : f[i]; };

  /* ---------- what we see of the enemy ---------- */
  const kids = {}; for (const [id, r] of Object.entries(REF.units)) if (r.parent) (kids[r.parent] = kids[r.parent] || []).push(id);
  const under = (ref, seen, out = []) => { for (const k of kids[ref] || []) if (!seen.has(k)) { out.push(k); under(k, seen, out); } return out; };
  const rate = (g, k) => E.ratingsOf(k, g.gt, g.rulings, false) || {};
  /** Weight of a list of { r, toe } in a fight: attack and defence alike, better or worse by morale. */
  const powerOf = (rows, morale) => sum(rows, (x) => x.toe * (((x.r.off || 0) + (x.r.def || 0)) / 2 + (x.r.bar || 0) * 0.12)) * (1 + 0.12 * (morale || 0));
  /** Enemy hexes: { hex: { units, rows, toe, off, def, power, sp, morale } } from the counters on the map and their printed strength. */
  function sight(b) {
    const o = other(b.s), g = P[o], me = P[b.s], now = 3 * me.gt + me.ops, tops = Object.values(g.units).filter((u) => isTop(g, u) && !["convoy", "squad"].includes(u.cls) && !u.rp && !u.trip && validHex(normHex(u.hex)) && sum(E.membersOf(g, u.id), E.toeOf) > 0), living = new Set(Object.values(g.units).map((u) => u.ref)), here = (r) => !Array.isArray(r.arr) || r.arr[0] < me.gt || (r.arr[0] === me.gt && r.arr[1] <= me.ops), seen = new Set(tops.map((u) => u.ref)), at = new Map();
    for (const u of tops) b.met.add(u.ref);                                                  // a counter that stood alone on the map and is gone has not gone back under its headquarters
    for (const u of tops) {
      const h = normHex(u.hex), p = REF.units[u.ref], k = b.know[u.id]; let rows;
      if (k && now - k.at <= b.set.know) rows = k.rows.map((x) => ({ ...x }));
      else if (p) rows = [u.ref, ...under(u.ref, seen)].filter((id) => id === u.ref || !b.met.has(id) || living.has(id)).map((id) => REF.units[id]).filter((r) => r === p || here(r)).flatMap((r) => (r.groups || []).map((x) => ({ k: x.w || r.code, toe: Math.max(1, Math.round(x.toe * b.set.prior)) }))); else rows = [{ k: (u.groups[0] || {}).w || u.code, toe: 2 }];
      rows = rows.filter((x) => x.k).map((x) => ({ ...x, r: rate(g, x.k), cat: (x.k.includes("|") ? REF.weapons[x.k].cat : REF.codes[x.k].cls) }));
      const x = at.get(h) || { hex: h, units: [], rows: [], sp: 0, morale: 0, top: 0 }; x.units.push(u.id); x.rows.push(...rows); const sp = p ? p.sp || 0 : 1; x.sp += sp; if (sp >= x.top) { x.top = sp; x.morale = p ? p.morale || 0 : 0; } at.set(h, x);
    }
    for (const x of at.values()) { x.toe = sum(x.rows, (y) => y.toe); x.def = sum(x.rows, (y) => y.toe * (y.r.def || 0)); x.off = sum(x.rows, (y) => y.toe * (y.r.off || 0)); x.power = powerOf(x.rows, x.morale); }
    for (const [h, x] of at) if (x.toe < 0.5) { if (b.set.seen) x.toe = 0.5; else at.delete(h); }
    return at;
  }
  /** Hexes he probably controls; next to our own units we are told the truth (8.14). */
  function zones(b) {
    const out = new Set(), o = other(b.s), mine = P.fighters(b.s);
    for (const [h, x] of b.foe) { const touch = P.near(h).some((y) => mine.has(y)); if (touch) { const z = P.zoneOf(o, h); x.quiet = !z.on; for (const y of z.into) out.add(y); } else if (x.sp > 1 && x.def >= 10) for (const y of P.near(h)) out.add(y); }
    return out;
  }
  /** A Close Assault shows both players what types of unit stood there (3.62), not how strong they are: that stays an estimate. */
  function learn(b, hexes) { const o = other(b.s), g = P[o], now = 3 * g.gt + g.ops; for (const h of hexes) for (const u of Object.values(g.units)) if (isTop(g, u) && normHex(u.hex) === h && u.cls !== "convoy") b.know[u.id] = { at: now, rows: E.membersOf(g, u.id).flatMap((m) => { const p = REF.units[m.ref]; return m.groups.filter((x) => x.toe > 0).map((x, i) => { const k = x.w || m.code, y = p && ((p.groups || []).find((q) => (q.w || p.code) === k) || (p.groups || [])[i]); return { k, toe: Math.max(1, Math.round((y ? y.toe : 3) * b.set.prior * 0.9)) }; }); }).filter((x) => x.k) }; }
  /** How much of his supposed Raw points are really there, now that he has named them in a Close Assault: null when nobody defended. Far more than supposed means others stood there too, and tells nothing. */
  const truth = (now, raw) => { const k = now > 0 ? (raw == null ? Math.min(now, 8) : raw) / now : 1; return k < 1.5 ? k : 1; };
  function counted(b, T, raw) {
    const g = P[other(b.s)], list = Object.values(g.units).filter((u) => isTop(g, u) && normHex(u.hex) === T && b.know[u.id]), k = truth(sum(list, (u) => sum(b.know[u.id].rows, (x) => x.toe * (rate(g, x.k).def || 0))), raw);
    for (const u of list) b.know[u.id].rows = b.know[u.id].rows.map((x) => ({ ...x, toe: x.toe * k }));
  }
  /** The same for the counters in T that the player entered: what their strengths must be multiplied by. */
  const share = (g, T, raw) => truth(sum(E.unitsIn(g, T), (u) => sum(u.groups, (x) => x.toe * (rate(g, x.w || u.code || "").def || 0))), raw);

  /* ---------- our own army ---------- */
  function army(b) {
    const s = b.s, g = P[s], out = [], hold = P.ref.hold || [], recall = s === "cw" ? P.ref.recall || [] : [];
    for (const u of Object.values(g.units)) {
      if (!isTop(g, u) || ["convoy", "squad"].includes(u.cls) || u.rp || u.trip || u.train || !validHex(normHex(u.hex))) continue; const all = E.membersOf(g, u.id), toe = sum(all, E.toeOf); if (toe <= 0) continue;
      const rows = all.flatMap((m) => m.groups.filter((x) => x.toe > 0 && (x.w || m.code)).map((x) => ({ k: x.w || m.code, toe: x.toe, r: rate(g, x.w || m.code) }))), cpa = E.workCpa(g, u.id) || 0;
      out.push({ id: u.id, u, name: u.name, hex: normHex(u.hex), toe, over: all.some((m) => m.flags.halfRations) ? 0 : b.set.over, power: powerOf(rows, u.morale) * (u.coh < -10 ? 0.6 : 1), sp: E.spOf(g, u), cpa, used: Math.max(...all.map(spent)), fire: sum(all, E.oneFire), ammo: sum(all, (m) => m.cargo.ammo || 0), bar: sum(rows, (x) => x.toe * (x.r.bar || 0)) / 10, held: all.some((m) => m.stage.contact === "engaged"), bound: all.some(bound), gone: all.some((m) => m.stage.moved), fixed: cpa <= 0 || u.flags.working || all.some((m) => m.flags.working) || hold.includes(`${s}${u.id}`) || recall.includes(u.id) || u.coh <= -26, mot: E.inPlace(g, u.id).every((m) => m.p.motorized || m.p.vehicles), coh: u.coh, wet: sum(all, (m) => sum(E.waterFor({ ...m, stage: E.emptyStage(), flags: E.emptyFlags() }, false, g.rulings), (y) => y.n)), water: sum(all, (m) => m.cargo.water || 0) });
    }
    return out;
  }
  /** Units whose presence next to the enemy obliges us to attack or to hold him off (10.3): not guns, and not those pinned. */
  const GUNS = ["artillery", "anti_tank", "anti_air"], bound = (u) => E.isCombat(u) && !u.rp && E.toeOf(u) > 0 && !GUNS.includes(u.cls) && !u.stage.pin;
  const supplied = (g, x, k = 0.35) => x.ammo + Math.min(1e4, E.have(g, x.hex, "ammo")) >= k * x.fire;

  const kinds = new Map(), kindAt = (h) => { let k = kinds.get(h); if (k == null) kinds.set(h, (k = E.placeAt({ side: "ax", places: {}, stocks: {} }, h).kind)); return k; };
  /** What a hex holds. Which railroad hexes give water is slow to find out and does not change while one phase is played, so that is worked out once (b.tap). */
  const holds = (b, h, k) => {
    const g = P[b.s]; if (E.endless(g, h)) return Infinity;
    if (k === "water") { const kind = kindAt(h); if (kind === "city" || kind === "oasis" || ((g.places || {})[h] || {}).pipe && E.have(g, h, k) === Infinity) return Infinity; if (!b.tap) b.tap = new Set(E.railWater(g) ? E.railNet(g).wet : []); if (b.tap.has(h)) return Infinity; }
    return Number((g.stocks[h] || {})[k]) || 0;
  };

  /* ---------- water: more units die of thirst than in battle ---------- */
  const DRINK = LANDS.filter((h) => ["city", "oasis", "village", "bir"].includes(E.placeAt({ side: "cw", places: {}, stocks: {} }, h).kind));
  const well = (g, h) => (kindAt(h) === "village" || kindAt(h) === "bir") && (((g.places || {})[h] || {}).well || "ok") === "ok";
  /** Water for a stay at h: what is there, what trucks bring, and what everybody drinks in a stage. */
  function springs(b) {
    b.tap = null; const g = P[b.s], bad = (h) => b.foe.has(h) || b.zoc.has(h); b.wells = new Set([...DRINK.filter((h) => E.have(g, h, "water") === Infinity || well(g, h)), ...(E.railWater(g) ? E.railNet(g).wet : []), ...Object.keys(g.stocks).filter((h) => E.have(g, h, "water") >= 250)].filter((h) => MAP.land(h) && !bad(h)));
    b.toWater = [field([...b.wells], false), field([...b.wells], true)]; b.pool = new Map();
  }
  const drink = (b, x) => { const p = b.pool.get(x.hex) || { water: 0, wet: 0 }; p.water += x.water; p.wet += x.wet; b.pool.set(x.hex, p); };
  /** Stages of thirst ahead when x goes to h: 0 is safe. */
  function thirst(b, x, h) {
    const g = P[b.s], here = holds(b, h, "water"); if (here === Infinity) return 0; const p = b.pool.get(h) || { water: 0, wet: 0 }, days = (here + (well(g, h) ? 250 : 0) + p.water + x.water - (h === x.hex ? 0 : x.wet)) / Math.max(1, p.wet + x.wet), trip = cost(b.toWater[x.mot ? 1 : 0], h) / Math.max(5, x.cpa);
    return Math.max(0, 1.5 + Math.min(2.5, trip) - Math.max(-1, days));
  }

  /* ---------- the plan ---------- */
  const closeness = (d, r) => Math.max(0, 1 - d / r);
  /** In the campaigns Alexandria and Cairo score nothing, but the Axis wins at once by holding every hex of both (64.71). */
  const delta = (s) => (/^(campaign|desert-fox-campaign)$/.test(P.scenario) ? P.DELTA.map((h) => ({ name: `Delta ${h}`, hexes: [h], hex: h, mine: s === "ax" ? DEF.delta : 0, his: s === "ax" ? 0 : DEF.delta })) : []);
  function strategy(b) {
    const s = b.s, o = other(s), g = P[s], set = b.set, prizes = P.prizes(P.scenario).map((p) => ({ ...p, mine: p[s], his: p[o], hex: p.hexes[0] })).concat(delta(b.s)), left = Math.max(1, 3 * (P.ENDS[P.scenario][0] - g.gt) + P.ENDS[P.scenario][1] - g.ops + 1), out = [];
    b.left = left; b.prizes = prizes; const force = b.army.filter((x) => !x.fixed && x.cpa > 0), held = P.fighters(s);
    const middle = (l) => l.sort((x, y) => x - y)[Math.floor(l.length / 2)] || 0, paceOf = (l) => middle(l.filter((x) => x.power > 8).map((x) => x.cpa)), mids = new Map(), midway = (f) => { if (!mids.has(f)) mids.set(f, middle(force.filter((x) => x.power > 8).map((x) => cost(f, x.hex)))); return mids.get(f); };
    const add = (hex, value, kind) => {
      const f = field([hex], true), there = sum([...b.foe.values()], (x) => x.power * closeness(MAP.apart(x.hex, hex), 9)), pace = Math.max(5, paceOf(force)), path = b.set.between ? sum([...b.foe.values()], (x) => { const c = cost(f, x.hex); return c < midway(f) ? x.power : 0; }) : 0, foe = Math.max(there, b.set.between * path), near = sum(force, (x) => x.power * Math.exp(-cost(f, x.hex) / 60)), dist = Math.min(...force.map((x) => cost(f, x.hex)), 999), ratio = near / Math.max(5, foe); out.push({ hex, value, kind, foe, there, near, dist, ratio, u: value * (1 / (1 + Math.exp(-4 * (ratio - set.bold)))) / (1 + dist / set.far) * (set.timely ? Math.min(1, (left * set.timely * pace) / Math.max(1, dist)) ** 2 : 1) * (b.goal === hex ? set.patience : 1) });
    };
    for (const p of prizes) { const mineNow = p.hexes.some((h) => held.has(h)), worth = p.mine + p.his; if (!mineNow) add(p.hex, 8 + worth, "take"); }
    /* An empty place far from his troops is an errand for one small unit, not a goal for the army. */
    const empty = (x) => set.errand && x.kind === "take" && x.there < 5 && (x.value < 60 || x.dist < 30);
    for (const x of [...b.foe.values()].sort((x, y) => y.power - x.power).slice(0, 14)) if (!prizes.some((p) => p.hex === x.hex)) add(x.hex, 6 + 0.25 * x.toe, "beat");
    out.sort((x, y) => y.u - x.u);
    /* Places of ours in danger: how strong is he near them, and how strong are we? */
    const danger = prizes.filter((p) => p.hexes.some((h) => held.has(h))).map((p) => { const foe = sum([...b.foe.values()], (x) => x.power * closeness(MAP.apart(x.hex, p.hex), 22)); return { hex: p.hex, value: p.mine + p.his, foe, kind: "guard", u: (p.mine + p.his) * Math.min(1, foe / 60) }; }).filter((p) => p.foe > 8).sort((x, y) => y.u - x.u);
    const aims = out.filter((x) => !empty(x)); b.goals = aims.length ? aims : out; b.danger = danger; const best = b.goals[0], worst = danger[0];
    b.mode = best && best.ratio >= 0.8 * set.bold && (!worst || best.u >= 0.12 * worst.u || MAP.apart(best.hex, worst.hex) < 12) ? "attack" : "defend";
    b.goal = b.mode === "attack" ? best.hex : worst ? worst.hex : best ? best.hex : (prizes.find((p) => p.mine) || prizes[0]).hex;
    /* A place he holds on the way there comes first. */
    if (set.way && b.mode === "attack") { const f = field([b.goal], true), g0 = b.goals.find((x) => x.hex === b.goal), on = b.goals.filter((x) => x.hex !== b.goal && x.kind === "take" && b.foe.has(x.hex) && x.dist < g0.dist && x.ratio >= set.bold && x.dist + cost(f, x.hex) <= set.way * g0.dist).sort((x, y) => x.dist - y.dist)[0]; if (on) b.goal = on.hex; }
    const f = field([b.goal], true), field0 = force.filter((x) => cost(f, x.hex) < 200), heavy = field0.sort((x, y) => y.power - x.power).slice(0, 8), mid = heavy.sort((x, y) => cost(f, x.hex) - cost(f, y.hex))[Math.floor(heavy.length / 3)]; b.front = roadNear(mid ? mid.hex : b.goal);
  }
  const roadNear = (h) => (P.at(h) >= 0 ? h : P.road.reduce((a, x) => (P.dist(x, h) < P.dist(a, h) ? x : a)));
  /** Who stays to hold our places, and who goes to pick up empty ones. */
  function errands(b) {
    const g = P[b.s], job = new Map(), free = () => b.army.filter((x) => !job.has(x.id) && !x.fixed && x.toe >= 1);
    for (const x of b.army) if (x.fixed) job.set(x.id, { hex: x.hex, stay: true });
    for (const p of b.prizes) {
      const here = b.army.filter((x) => p.hexes.includes(x.hex)), foe = sum([...b.foe.values()], (x) => x.power * closeness(MAP.apart(x.hex, p.hex), 14)), need = p.mine + p.his > 0 ? Math.max(2, b.set.garrison * foe * Math.min(1, (p.mine + p.his) / 40)) : 0; if (!need) continue;
      let have = 0; for (const x of here.filter((y) => y.toe >= 1).sort((x, y) => x.power - y.power)) { if (have >= need) break; job.set(x.id, { hex: x.hex, stay: true, guard: true }); have += x.power; }
      if (here.length || b.foe.has(p.hex)) continue; const f = field([p.hex], false), c = free().filter((x) => x.power < 25 && x.sp <= 2 && cost(f, x.hex) / Math.max(5, x.cpa) < Math.min(9, b.left)).sort((x, y) => cost(f, x.hex) + x.power - cost(f, y.hex) - y.power)[0]; if (c && foe < c.power * 1.5) job.set(c.id, { hex: p.hex, errand: true });
    }
    void g; return job;
  }

  /* ---------- weighing an attack ---------- */
  const climbs = (G, x) => x.u.mob === "camel" || (x.u.mob === "foot" && !x.rides) || !(G.terrain === "salt_marsh" || G.sides.includes("up_escarpment"));
  /** Expected worth of assaulting T with `parts` [{ x, hex }]. */
  function weigh(b, parts, T) {
    const s = b.s, g0 = P[s], foe = b.foe.get(T); if (!foe || !parts.length) return null; const units = { ...g0.units }; for (const p of parts) if (p.hex !== p.x.hex) units[p.x.id] = { ...units[p.x.id], hex: p.hex };
    const g = { ...g0, units }, from = [...new Set(parts.map((p) => p.hex))], land = LAND.ground(other(s), from, T), known = E.fortAt({ side: other(s), places: {}, stocks: {} }, T), G = { ...land, fort: b.forts[T] != null ? b.forts[T] : land.terrain === "major_city" && !known.city ? 2 : known.level || 0 }, ids = new Set(parts.map((p) => p.x.id));
    const f = { ...E.newFight(), kind: "assault", role: "att", dir: "out", hexes: Object.fromEntries(from.map((h) => [h, true])), terrain: G.terrain, fort: G.fort, sides: G.sides, road: G.road, mines: E.worksAt(g0, T).mine === "enemy", foe: foe.rows.filter((x) => x.r.def > 0).map((x) => ({ k: x.k, toe: x.toe })), foeSize: Math.min(5, foe.top), foeMorale: foe.morale, foeCoh: foe.coh == null ? -2 : foe.coh };
    const ammo = new Map(from.map((h) => [h, Math.min(1e5, E.have(g0, h, "ammo"))])); for (const p of parts) ammo.set(p.hex, ammo.get(p.hex) + p.x.ammo);
    const wet = new Map(), paid = new Set(), enough = (x) => { if (x.u.stage.watered || E.walks(x.u) || paid.has(x.u.id)) return true; const n = Math.max(0, sum(E.waterFor(x.u, g.weather.kind === "hot", g.rulings).filter((y) => y.label !== "Infantry unit"), (y) => y.n) - (x.u.stage.waterPaid || 0)); if (!n) return true; if (!wet.has(x.hex)) wet.set(x.hex, E.have(g0, x.hex, "water") + sum(parts.filter((p) => p.hex === x.hex), (p) => p.x.water)); if (wet.get(x.hex) < n) return false; paid.add(x.u.id); return true; };
    const use = {}; let toe = 0; for (const x of E.ours(g, { ...f, use: {} })) { if (!(x.rate > 0) || x.idle || x.pin || !climbs(G, x) || !ids.has(E.topOf(g, x.u).id) || x.u.flags.noWater || ((x.cat === "tank" || x.cat === "recce" || x.rides) && !(x.u.fuel > 0)) || !enough(x)) continue; const c = E.ammoRate("assault", x.key, `${x.u.name} ${x.g.w ? REF.weapons[x.g.w].name : ""}`), n = Math.min(Math.floor(x.g.toe), Math.floor(ammo.get(x.hex) / c)); if (n > 0) { use[x.id] = n; ammo.set(x.hex, ammo.get(x.hex) - n * c); toe += n; } }
    if (!toe) return null; f.use = use; if (!f.foe.length) f.noDef = true;
    const r = E.assault(g, f), w = b.set, prize = b.prizes.find((p) => p.hexes.includes(T)), spot = w.ground + (prize ? w.prize * (prize.mine + prize.his) : 0) + (T === b.goal ? w.ground : 0), all = sum(parts, (p) => p.x.toe), o = r.odds;
    const quiet = foe.quiet && foe.def >= 14 ? 0.45 : 0;                                        // no Zone of Control from so many: he is probably out of ammunition (50.12)
    const v = w.kill * (o.lossD / 100) * foe.toe + o.retreat * spot + r.yieldD * (foe.toe * w.kill + spot) + quiet * 0.8 * (foe.toe + spot) - w.loss * (o.lossA / 100) * toe * (1 - quiet) - (r.yieldA + r.off) * all * w.loss - 0.4 * parts.length;
    return { v, r, toe, from, at: r.col.at };
  }
  /** The best attacks of this segment: each unit takes part in one. */
  function* attacks(b, job) {
    const s = b.s, g = P[s], zoc = b.zoc, hold = new Set(b.foe.keys()), out = [], taken = new Set(), full = new Map(), near = new Set([...b.foe.keys()]);
    const men = b.army.filter((x) => { const j = job.get(x.id); return !(j && j.errand) && !(x.u.stage.assaults > 0) && x.u.stage.contact !== "engaged" && x.coh > -14 && x.cpa > 0 && supplied(g, x) && !x.u.flags.noWater; }), can = new Map();
    const tpow = new Map(); for (const x of men) {
      const j = job.get(x.id), left = x.cpa + x.over - x.used - 5; if (left < 0) continue; const opts = new Map([[x.hex, 0]]);
      if (!(j && (j.stay || j.guard)) && left >= 0.5 && ready(b, x) && [...near].some((h) => MAP.apart(h, x.hex) <= x.cpa * 1.2)) {
        for (const [h, y] of look(b, x, left)) if (y.n) opts.set(h, y.cp + toll(b, x));
      }
      for (const [h, c] of opts) for (const T of P.near(h)) if (hold.has(T) && !b.failed.has(T) && !MAP.crossing(h, T).water) { const k = can.get(T) || []; k.push({ x, hex: h, c }); can.set(T, k); tpow.set(T, 1); }
    }
    const spOf = (h, parts) => (full.get(h) || 0) + sum(parts.filter((p) => p.hex === h), (p) => p.x.sp), room = (h) => (MAP.groundAt(h) === "mountain" ? 3 : MAP.groundAt(h) === "major_city" ? 8 : 6);
    const others = (h) => sum(b.army.filter((x) => x.hex === h && (job.get(x.id) || {}).stay), (x) => x.sp);
    for (let round = 0; round < 8; round++) {
      let top = null;
      for (const [T, list0] of can) {
        if (out.some((a) => a.T === T)) continue; yield; const list = list0.filter((p) => !taken.has(p.x.id)).sort((p, q) => q.x.power - p.x.power || p.c - q.c); if (!list.length) continue;
        const foe = b.foe.get(T); if (sum([...new Set(list.map((p) => p.x))], (x) => x.power) < 0.5 * foe.power && !foe.quiet) continue;
        let parts = [], best = null; const tried = new Set();
        for (let k = 0; k < 7; k++) {
          let step = null; const opts = list.filter((p) => !parts.some((q) => q.x.id === p.x.id)), seen = new Set(); let n = 0;
          for (const p of opts) { const joins = parts.some((q) => q.hex === p.hex), key = `${p.x.id}${joins ? p.hex : MAP.crossing(p.hex, T).sides.join()}`; if (seen.has(key) || n > 7) continue; seen.add(key); if (spOf(p.hex, parts) + others(p.hex) - ((job.get(p.x.id) || {}).stay ? p.x.sp : 0) + p.x.sp > room(p.hex)) continue; const all = [...parts, p], id = all.map((q) => q.x.id + q.hex).sort().join(); if (tried.has(id)) continue; tried.add(id); n++; const w = weigh(b, all, T); if (w && (!step || w.v > step.w.v)) step = { w, parts: all }; }
          if (!step) break; if (best && step.w.v <= best.w.v + 0.15) break; parts = step.parts; if (!best || step.w.v > best.w.v) best = step;
        }
        if (best && best.w.v >= b.set.least && (!top || best.w.v > top.w.v)) top = { ...best, T };
      }
      if (!top) break; out.push(top); for (const p of top.parts) { taken.add(p.x.id); full.set(p.hex, (full.get(p.hex) || 0) + p.x.sp); }
    }
    return out;
  }

  /* ---------- moving ---------- */
  /* After a Movement Segment only those may move again who ended it within two hexes of an enemy unit, or come out of Reserve (8.23, 18.25). Who that is, and which hexes combat has emptied since (10.24), is kept for the stage. */
  const since = (s) => { const x = (P.ref.again || {})[s]; return x && x.key === E.stageKey(P[s]) ? x : null; };
  const close = (hold, h) => [...hold].some((T) => MAP.apart(T, h) <= 2);
  const ready = (b, x) => { const z = since(b.s); if (x.moved) return false; if (!z) return !x.gone; return z.ids.includes(x.id) || x.u.stage.freed === true || x.u.stage.freed === "next"; };
  function settle(b) { b.army = army(b); const hold = P.trueZoc(b.s).hold; P.ref.again = { ...P.ref.again, [b.s]: { key: E.stageKey(P[b.s]), ids: b.army.filter((x) => close(hold, x.hex)).map((x) => x.id), open: [] } }; }
  /** The enemy is gone from T: it may be entered in the next Movement Segment. */
  P.emptied = (s, T) => { const z = since(s); if (z) P.ref.again = { ...P.ref.again, [s]: { ...z, open: [...new Set([...z.open, T])] } }; };
  const toll = (b, x) => (x.held ? 4 : b.zoc.has(x.hex) ? 2 : 0), breakOff = (x, zone) => (x.held ? (zone ? "engaged" : "engagedFree") : zone ? "contact" : "none");
  /** A unit without ammunition stays out of his Zones of Control, unless friends there have some (50.12). */
  const armed = (b, h) => { const g = P[b.s]; return Number((g.stocks[h] || {}).ammo) > 0 || E.unitsIn(g, h).some((u) => u.cls !== "convoy" && u.cargo.ammo > 0); };
  /** Walk one unit to `to` by the way the search found, stopping at the first Zone of Control he turns out to have: one hex short of it on half rations (51.23). */
  function* walk(b, x, to, found, what, o = {}) {
    const s = b.s, g = P[s], steps = []; for (let h = to; h !== x.hex; h = found.get(h).from) steps.unshift({ ...found.get(h).step, zoc: false, cleared: b.open.has(h) }); const real = P.trueZoc(s), weak = E.membersOf(g, x.id).some((m) => m.flags.halfRations); let n = steps.findIndex((y) => real.zoc.has(y.hex) || real.hold.has(y.hex)); if (n >= 0 && (real.hold.has(steps[n].hex) || weak || (x.ammo <= 0 && !armed(b, steps[n].hex)) || (!n && real.zoc.has(x.hex) && !steps[n].cleared))) { if (!n--) return null; } else if (n >= 0) steps[n].zoc = true; const go = n === -1 && !steps.some((y) => real.hold.has(y.hex)) ? steps : steps.slice(0, n + 1); if (!go.length) return null;
    const plan = { ...E.newPlan([x.id]), startTerrain: MAP.groundAt(x.hex), breakOff: breakOff(x, real.zoc.has(x.hex)), steps: MAP.joined(go) };
    const r = yield* P.moving(s, what, plan, { quiet: true, ...o }); if (r) { x.held = false; x.pays = null; x.hex = go[go.length - 1].hex; x.used = Math.max(...E.membersOf(P[s], x.id).map((m) => spent(P[s].units[m.id]))); x.moved = true; } return r;
  }
  function legal(b, x, to, found) { const g = P[b.s], steps = []; for (let h = to; h !== x.hex; h = found.get(h).from) steps.unshift({ ...found.get(h).step, zoc: b.zoc.has(h), cleared: b.open.has(h) }); return E.planMove(g, { ...E.newPlan([x.id]), startTerrain: MAP.groundAt(x.hex), breakOff: breakOff(x, b.zoc.has(x.hex)), steps: MAP.joined(steps) }); }
  function look(b, x, limit) { const g = P[b.s], leave = toll(b, x); if (limit - leave <= 0 || !ready(b, x)) return new Map();
    const found = MAP.search(g, { ids: [x.id], from: x.hex, avoid: [...b.foe.keys(), ...(x.ammo > 0 ? [] : [...b.zoc].filter((h) => !armed(b, h)))], stops: b.zoc, held: b.zoc.has(x.hex), cleared: b.open, crowded: P.crowded(b.s, [x.id]), limits: [limit - leave] });
    /* Fuel and water say how far it really gets. */
    if (x.pays == null) { let end = null; for (const [h, y] of found) if (y.n && (!end || y.cp > end[1].cp)) end = [h, y]; const r = end && legal(b, x, end[0], found); x.pays = !r ? Infinity : r.water && r.water.short > 0 ? 0 : r.fuel && r.fuel.short > 0 ? r.fuel.reach || 0 : Infinity; x.parched = !!(r && r.water && r.water.short > 0); }
    if (x.pays < Infinity) for (const [h, y] of found) if (y.n && y.cp > x.pays + 1e-9) found.delete(h); return found; }
  const threat = (b, h) => { if (b.fear.has(h)) return b.fear.get(h); const l = []; for (const e of b.foe.values()) { const d = MAP.apart(e.hex, h); if (d <= 8) l.push(e.power * (e.quiet ? 0.3 : 1) * (d <= 2 ? 1 : 1 - (d - 2) / 7)); } const v = sum(l.sort((x, y) => y - x).slice(0, 5), (x) => x); b.fear.set(h, v); return v; };
  const support = (b, h, me) => { let v = 0; for (const x of b.army) if (x !== me && x.toe > 0) { const d = MAP.apart(x.hex, h); if (x.moved || x.set) { if (d <= 3) v += x.power * (d <= 1 ? 1 : d === 2 ? 0.6 : 0.3); } else if (!x.fixed && d <= 0.6 * x.cpa) v += (b.press && MAP.apart(h, b.goal) <= 14 ? Math.max(b.set.trust, b.set.mass) : b.set.trust) * x.power; } return v; };
  /* ---------- what we owe for standing next to him (10.3) ---------- */
  /** Battalions in T that a Holding Off barrage must cover: not guns, of at least 1 Stacking Point. */
  const crowd = (b, T) => { const g = P[other(b.s)]; return Math.max(1, Object.values(g.units).filter((u) => E.isCombat(u) && !GUNS.includes(u.cls) && E.toeOf(u) > 0 && (u.sp || 0) >= 1 && hexOf(g, u) === T).length); };
  /** What it costs x to end its move at h, where he would have to be attacked: 0 when our guns can hold him off or an attack is planned anyway. */
  function owes(b, x, h) {
    if (!b.set.duty || !x.bound || !b.zoc.has(h)) return 0; let c = 0;
    for (const T of P.near(h)) { if (!b.foe.has(T) || b.aims.has(T) || b.foe.get(T).quiet) continue; const by = b.army.filter((y) => y !== x && (y.set || y.moved) && !y.busy && y.hex !== T && P.near(y.hex).includes(T)); if (x.bar + sum(by, (y) => y.bar) >= crowd(b, T)) continue;
      const key = `${x.id} ${h} ${T} ${by.map((y) => y.id)}`; if (!b.owed.has(key)) { const w = weigh(b, [{ x, hex: h }, ...by.filter((y) => y.bound).slice(0, 3).map((y) => ({ x: y, hex: y.hex }))], T); b.owed.set(key, w ? Math.max(0, -w.v) : 5); } c += b.owed.get(key); }
    return (b.set.duty * c) / (10 + x.power);
  }
  /** One or two battalions whose tanks are dry hold a whole division back: they are detached and follow when they have fuel. */
  function shed(b, x) {
    const g = P[b.s], kids = E.childrenOf(g, x.id), empty = (u) => { const cap = E.tankCapacity(u, g.rulings); return cap > 0 && (u.fuel || 0) + (u.cargo.fuel || 0) < 0.35 * cap; }, dry = kids.filter((u) => E.membersOf(g, u.id).some(empty)); if (!dry.length || dry.length > 2 || dry.length * 3 > kids.length || spent(x.u) + dry.length > x.cpa || sum(dry, (u) => sum(E.membersOf(g, u.id), E.toeOf)) > 0.35 * x.toe) return false;
    { let t = g; for (const u of dry) { const a = E.detach(t, { id: u.id }); if (a.blocked || !a.legal) return false; t = E.enact(t, a); } const top = Object.values(t.units).filter((u) => isTop(t, u) && normHex(u.hex) === x.hex); if (E.stackIn(t, x.hex, top) > ((REF.terrain[MAP.groundAt(x.hex)] || {}).stack || Infinity) || E.looseIn(t, x.hex, top) > 5) return false; }
    let n = 0; for (const u of dry) if (act(b.s, "a battalion without fuel stays behind", (y) => E.detach(y, { id: u.id }), { quiet: true })) n++; if (!n) return false; const all = E.membersOf(P[b.s], x.id); x.u = P[b.s].units[x.id]; x.used = Math.max(...all.map(spent)); x.toe = sum(all, E.toeOf); x.sp = E.spOf(P[b.s], x.u); P.count("computer: dry battalion left behind"); return true;
  }
  function* march(b, job) {
    const s = b.s, g = () => P[s], room = (h) => (MAP.groundAt(h) === "mountain" ? 3 : MAP.groundAt(h) === "major_city" ? 8 : 5), full = new Map(), seat = (h, n) => full.set(h, (full.get(h) || 0) + n);
    const sure = b.mode === "attack" && b.goals.find((x) => x.hex === b.goal); b.press = !!(sure && sure.ratio >= b.set.bold);
    springs(b); const mineNow = P.fighters(s), prizeAt = new Map(b.prizes.filter((p) => p.mine + p.his > 0 && !p.hexes.some((h) => mineNow.has(h) || b.foe.has(h))).flatMap((p) => p.hexes.map((h) => [h, p.mine + p.his]))); const go = b.army.filter((x) => { const j = job.get(x.id), stay = x.fixed || !ready(b, x) || (j && j.stay) || x.busy || x.cpa <= 0; if (stay) { x.set = true; seat(x.hex, x.sp); drink(b, x); } return !stay; }).sort((x, y) => y.power - x.power);
    const depots = Object.keys(g().stocks).filter((h) => E.isDump(g(), h) && !b.zoc.has(h) && E.have(g(), h, "ammo") > 40 && E.have(g(), h, "fuel") + E.have(g(), h, "stores") > 100); if (s === "cw") depots.push("E3613");
    /* An objective we outnumber is surrounded: whoever stands next to it at the start of a stage can assault with all his CP, and from more sides. */
    const aim = b.mode === "attack" && b.goals.find((x) => x.hex === b.goal), ring = new Set(aim && aim.ratio >= b.set.bold ? [...b.foe.keys()].filter((T) => MAP.apart(T, b.goal) <= 2).flatMap((T) => P.near(T).filter((h) => !b.foe.has(h) && !MAP.crossing(h, T).water)) : []);
    for (const x of go) {
      yield;
      const j = job.get(x.id), low = !supplied(g(), x) && b.set.dry, thirsty = low && depots.length, goal = thirsty ? depots : [j ? j.hex : b.goal], f = field(goal, x.mot), keep = 0; let found = look(b, x, x.cpa - x.used - keep); if (b.set.shed && !x.parched && x.pays < 0.4 * (x.cpa - x.used) && shed(b, x)) { x.pays = null; found = look(b, x, x.cpa - x.used - keep); } const away = thirsty || j ? 0 : 1.5, pace = Math.max(5, x.cpa);
      /* What a hex promises is quick to work out; its dangers are looked at only while they can still change the choice. */
      const good = (h) => -Math.max(cost(f, h) - away, 0) / pace - ((full.get(h) || 0) + x.sp > room(h) ? 50 : 0) - (b.zoc.has(h) ? 1.2 : 0) + (E.isDump(g(), h) ? 0.15 : 0) + (prizeAt.has(h) ? b.set.seize * Math.min(1, prizeAt.get(h) / 50) : 0) + (ring.has(h) && !low && !j ? b.set.siege : 0);
      const bad = (h) => { const need = b.set.dare * threat(b, h), gap = need > x.power ? Math.max(0, need - x.power - support(b, h, x)) : 0; return b.set.risk * gap / (10 + x.power) + b.set.thirst * thirst(b, x, h) + owes(b, x, h); };
      const rest = [{ h: x.hex, v: good(x.hex) + 0.05 }]; for (const [h, y] of found) if (y.n) rest.push({ h, v: good(h) - 0.004 * y.cp }); rest.sort((p, q) => q.v - p.v); const list = []; let sure = -1e9;
      for (const y of rest) { if (y.v < sure) break; const v = y.v - bad(y.h); list.push({ h: y.h, v }); if (list.length >= 14) sure = list.map((z) => z.v).sort((p, q) => q - p)[13]; }
      if (!list.some((y) => y.h === x.hex)) list.push({ h: x.hex, v: good(x.hex) + 0.05 - bad(x.hex) }); list.sort((p, q) => q.v - p.v); let cap = Infinity, done = false, why = "";
      for (let i = 0, tries = 0; i < list.length && tries < 14; i++) { const h = list[i].h; if (h === x.hex) { done = true; break; } if (found.get(h).cp > cap) continue; tries++; const r = legal(b, x, h, found); if (!r) break; if (r.legal && r.total > x.cpa - x.used + 1e-9) continue; if (!r.legal) { if (P.tell) why = `${h} ${found.get(h).cp}cp ${(r.issues.find((i) => i.level === "illegal") || {}).text}`.slice(0, 160); if (r.fuel && r.fuel.short > 0) cap = Math.max(0.4, Math.min(found.get(h).cp - 0.5, r.fuel.reach || 0)); else if (r.water && r.water.short > 0) { P.count("computer: no water to move"); break; } continue; } if (yield* walk(b, x, h, found, "units move")) { done = true; break; } }
      if (P.tell && x.power > 12 && MAP.apart(x.hex, b.goal) <= 8) P.say(`${s} choice ${x.name.slice(0, 14)} @${x.hex} pw${x.power.toFixed(0)} low${low} job${JSON.stringify(j || 0)} used${x.used}/${x.cpa} ring ${[...ring]} : ${list.slice(0, 4).map((y) => `${y.h} ${y.v.toFixed(2)}=${good(y.h).toFixed(2)}-${bad(y.h).toFixed(2)}`).join(" ")} | ${[...ring].map((h) => `${h} ${found.has(h) ? found.get(h).cp : "x"} ${good(h).toFixed(1)}-${bad(h).toFixed(1)}`).join(" ")}`);
      if (!done) { P.count("computer: could not move"); if (P.tell) P.say(`${s} stuck ${x.name.slice(0, 20)} ${x.toe}T @${x.hex} used ${x.used}/${x.cpa} fuel ${sum(E.membersOf(g(), x.id), (m) => m.fuel).toFixed(0)} found ${found.size}: ${why}`); } x.set = true; seat(x.hex, x.sp); drink(b, x); prizeAt.delete(x.hex);
    }
  }
  /** What else happens at the table while the strong player moves and fights, when both books are here. pilot.js has its own for one book. */
  const BOOKS = {
    *open(s, o) { LAND.demolish(o); if (s === "cw") yield* LAND.recalling(); }, segment: () => LAND.segment(), takeOver: (s) => LAND.takeOver(s),
    *fight(b, from, T, o) { const fought = P.stats.assault || 0; LAND.shown = null; const end = LAND.fight(b.s, from, T, o); if ((P.stats.assault || 0) > fought || (b.set.seen && LAND.shown)) { learn(b, [T]); if (b.set.seen && LAND.shown) counted(b, T, LAND.shown.raw); b.forts[T] = LAND.ground(other(b.s), from, T).fort; } yield; return end; },
  };
  /** The attacks this unit has made so far this stage. */
  const struck = (s) => sum(Object.values(P[s].units), (u) => (u.stage.assaults || 0) + (u.stage.probes || 0));
  /** Every enemy hex that controls troops of ours and was not assaulted is held off by our guns, or assaulted as well as we can. Who can do neither goes back three hexes and takes 3 Disorganization (10.31 to 10.36). */
  function* duties(b, done, used, table) {
    const s = b.s, o = other(s), owing = () => { const mine = P.fighters(s), out = []; for (const T of P.fighters(o).keys()) { if (done.has(T)) continue; const into = new Set(P.zoneOf(o, T).into), who = new Set(); for (const h of into) for (const u of mine.get(h) || []) if (bound(u)) { const t = E.topOf(P[s], u).id; if (!used.has(t)) who.add(t); } if (who.size) out.push({ T, who: [...who] }); } return out; };
    for (const { T } of owing()) {
      if (done.has(T) || !P.fighters(o).has(T) || !b.foe.has(T)) continue; yield; b.army = army(b); const from = P.near(T).filter((h) => P.fighters(s).has(h)), foe = b.foe.get(T);
      let guns = LAND.afford(P[s], "barrage", LAND.rows(P[s], LAND.base("barrage", "att", "out", from)).filter((x) => x.u.stage.aim !== "ship" && !(x.u.stage.shot || {})[x.i] && !E.airPinned(P[s], x.u, "own") && spent(x.u) + 5 <= (E.workCpa(P[s], E.topOf(P[s], x.u).id) || 0) * 1.5)); if (guns.some((x) => x.u.nat === "Italian") && new Set(guns.map((x) => x.hex)).size > 1) guns = guns.filter((x) => x.hex === guns[0].hex);
      const need = crowd(b, T); let sumUp = 0; guns = guns.sort((x, y) => y.used * y.rate - x.used * x.rate).filter((x) => { if (sumUp / 10 >= need + 0.5) return false; sumUp += x.used * x.rate; return true; });
      if (guns.length && E.barrage(P[s], { ...LAND.base("barrage", "att", "out", from), use: LAND.useOf(guns), target: "infantry" }).points >= need) {
        const ids = new Set(guns.map((x) => x.id)), tops = [...new Set(guns.map((x) => E.topOf(P[s], x.u).id))]; P.count("computer: held off by guns"); done.add(T);
        if ((yield* table.fight(b, [...new Set(guns.map((x) => x.hex))], T, { hold: true, assault: false, tanks: false, guns: (x) => (x.id ? ids.has(x.id) : tops.includes(E.topOf(P[s], x.u).id)), shoots: () => false, storms: () => false, ids: tops })) === "gone") P.emptied(s, T); continue;
      }
      const can = b.army.filter((x) => !used.has(x.id) && x.cpa > 0 && x.used + 5 <= x.cpa * 1.5 && P.near(x.hex).includes(T) && supplied(P[s], x, 0.1)); let parts = [], best = null;
      for (let k = 0; k < 6; k++) { let step = null; for (const x of can) { if (parts.some((p) => p.x === x)) continue; const all = [...parts, { x, hex: x.hex }], w = weigh(b, all, T); if (w && !(w.r.probe && w.r.col.basic < -4) && (!step || w.v > step.w.v)) step = { w, parts: all }; } if (!step || (best && step.w.v <= best.w.v)) break; best = step; parts = step.parts; }
      if (!best) continue; const ids = new Set(best.parts.map((p) => p.x.id)), mine = (x) => ids.has(E.topOf(P[s], x.u).id), was = struck(s), armour = sum(foe.rows.filter((x) => x.r.prot != null), (x) => x.toe);
      P.count("computer: attacks it had to make"); const end = yield* table.fight(b, [...new Set(best.parts.map((p) => p.x.hex))], T, { guns: mine, shoots: (x) => mine(x) && (x.cat === "anti_tank" || (x.cat === "tank" && armour > 0.6 * foe.toe)), storms: mine, ids: [...ids], heavy: armour > 0.6 * foe.toe });
      if (struck(s) > was || end === "gone") { done.add(T); for (const id of ids) used.add(id); } if (end === "gone") P.emptied(s, T);
    }
    for (const { T, who } of owing()) for (const id of who) {
      b.foe = sight(b); b.zoc = zones(b); const x = army(b).find((y) => y.id === id), real = P.trueZoc(s); if (!x || !real.zoc.has(x.hex)) continue; yield;
      const flee = MAP.search(P[s], { ids: [id], from: x.hex, avoid: [...real.hold, ...real.zoc], crowded: P.crowded(s, [id]), hops: 5 }), way = [...flee].filter(([h, y]) => y.n >= 3 && MAP.apart(h, T) >= 3).sort((p, q) => p[1].cp + threat(b, p[0]) / 20 - q[1].cp - threat(b, q[0]) / 20).slice(0, 8); let ok = null, why = way.length ? "" : `no way, ${flee.size} hexes`;
      for (const [h] of way) { const steps = []; for (let y = h; y !== x.hex; y = flee.get(y).from) steps.unshift({ ...flee.get(y).step, zoc: false }); const plan = { ...E.newPlan([id]), startTerrain: MAP.groundAt(x.hex), breakOff: breakOff(x, true), steps: MAP.joined(steps) }, r = E.planMove(P[s], P.proper(s, plan)); if (r && r.legal) { ok = yield* P.moving(s, "units that cannot attack go back", plan, { quiet: true }); break; } else if (r) why = (r.issues.find((i) => i.level === "illegal") || {}).text; }
      if (!ok) { P.count("computer: cannot go back"); if (P.tell) P.say(`${s} owes: ${x.name} ${x.toe}T @${x.hex} against ${T}, ${x.used}/${x.cpa} CP, ammo ${x.ammo}/${x.fire} water ${x.water}/${x.wet}: ${why}`); if (P.solo) P.left(`${x.name} at ${x.hex} must attack ${T} or hold it off with a barrage, and can do neither. It should go back three hexes, but finds no way. [10.36]`); continue; }
      act(s, "3 Disorganization for going back", (g) => E.action(g, `${x.name} could not attack and goes back: 3 Disorganization [10.36]`, [], (n) => { for (const m of E.membersOf(n, id)) m.coh -= 3; }));
    }
  }
  /** The whole Movement and Combat Phase: move, fight, and once or twice more with whoever still can. */
  /** Hexes that combat emptied are entered first thing in the next Movement Segment (10.24): what lies there is ours, and the enemy behind is in reach. One strong unit goes, as the next attack starts from there. */
  function* advance(b, job) {
    for (const T of [...b.open].sort((x, y) => cost(field([b.goal], true), x) - cost(field([b.goal], true), y))) {
      const can = b.army.filter((x) => !x.busy && !x.fixed && ready(b, x) && !((job.get(x.id) || {}).stay) && !((job.get(x.id) || {}).guard) && P.near(x.hex).includes(T)).sort((x, y) => (x.sp > 5) - (y.sp > 5) || y.power - x.power);
      for (const x of can) { yield; const found = look(b, x, x.cpa - x.used), y = found.get(T); if (!y || !y.n || !(yield* walk(b, x, T, found, "units move"))) continue; P.count("computer: into the emptied hex"); break; }
    }
  }
  function* land(b) {
    const s = b.s, o = other(s), table = b.table || BOOKS, moved = !!table.moved && table.moved(); if (!moved) yield* table.open(s, o);
    const refresh = () => { const was = new Map((b.army || []).map((x) => [x.id, x])); b.foe = sight(b); b.fear = new Map(); b.zoc = zones(b); b.army = army(b); b.owed = new Map(); b.open = new Set(((since(s) || {}).open || []).filter((h) => !b.foe.has(h))); return was; };
    b.failed = new Set(); b.army = []; refresh(); strategy(b); P.ref.front = { ...P.ref.front, [s]: b.front }; const job = (b.job = errands(b));
    for (let seg = 0; seg < 3; seg++) {
      if (seg) { table.segment(s); if (table.round) yield* table.round(); refresh(); }
      const on = !seg && moved; if (on) for (const x of b.army) x.moved = true; if (seg || (table.round && !on && b.open.size)) yield* advance(b, job); const plan = yield* attacks(b, job); b.aims = new Set(plan.map((a) => a.T));
      if (!on) for (const a of plan) for (const p of a.parts) {
        p.x.busy = true; if (p.hex === p.x.hex) continue; const found = look(b, p.x, p.x.cpa + p.x.over - p.x.used - 5); if (!found.has(p.hex) || !(yield* walk(b, p.x, p.hex, found, "units move"))) { P.count("computer: attacker held up"); if (P.tell) P.say(`${s} held up: ${p.x.name} ${p.x.hex} to ${p.hex} for ${a.T}, ${found.has(p.hex) ? "refused " + ((legal(b, p.x, p.hex, found) || { issues: [] }).issues.find((i) => i.level === "illegal") || {}).text : "out of reach"}, ${p.x.used}/${p.x.cpa}`); }
      }
      if (!on) { yield* march(b, job); settle(b); } table.takeOver(s); if (table.combat) yield* table.combat(on); const past = on ? table.fought() : [], done = new Set(past.filter((x) => x.ok).map((x) => x.T)), used = new Set(past.filter((x) => x.ok).flatMap((x) => x.ids)); let any = past.length > 0;
      for (const a of plan) {
        if (done.has(a.T)) continue; if (!P.fighters(o).has(a.T) && !(b.clears && P.loners(o).has(a.T))) continue; b.army = army(b); const here = a.parts.map((p) => b.army.find((x) => x.id === p.x.id)).filter((x) => x && P.near(x.hex).includes(a.T)); if (!here.length) continue; const w = weigh(b, here.map((x) => ({ x, hex: x.hex })), a.T); if (!w || w.v < b.set.least * 0.5) { P.count("computer: attack called off"); continue; }
        const ids = new Set(here.map((x) => x.id)), mine = (x) => ids.has(E.topOf(P[s], x.u).id), foe = b.foe.get(a.T), armour = sum(foe.rows.filter((x) => x.r.prot != null), (x) => x.toe), from = [...new Set(here.map((x) => x.hex))]; any = true; P.count("computer: attacks"); const was = struck(s);
        const before = [sum(Object.values(P[s].units), E.toeOf), sum(Object.values(P[o].units), E.toeOf)], end = yield* table.fight(b, from, a.T, { guns: mine, shoots: (x) => mine(x) && (x.cat === "anti_tank" || (x.cat === "tank" && armour > 0.6 * foe.toe)), storms: mine, ids: [...ids], heavy: armour > 0.6 * foe.toe });
        if (P.tell) P.say(`${s} attack ${a.T} from ${from.join("+")} v ${w.v.toFixed(1)} col ${w.at}: ours -${(before[0] - sum(Object.values(P[s].units), E.toeOf)).toFixed(0)} his -${(before[1] - sum(Object.values(P[o].units), E.toeOf)).toFixed(0)} ${end || ""}`);
        if (struck(s) > was || end === "gone") { done.add(a.T); for (const id of ids) used.add(id); } else b.failed.add(a.T); if (end === "gone") { P.count("computer: hexes taken"); P.emptied(s, a.T); }
      }
      yield* duties(b, done, used, table); table.takeOver(s); if (!any && !since(s).open.length) break;
    }
    if (P.tell) { const f = field([b.goal], true); P.say(`${s} body: ${b.army.filter((x) => x.power > 12).sort((x, y) => cost(f, x.hex) - cost(f, y.hex)).slice(0, 9).map((x) => `${x.name.slice(0, 14)}@${x.hex} ${x.toe}T ${cost(f, x.hex).toFixed(0)}cp w${(x.water / Math.max(1, x.wet)).toFixed(1)}/${thirst(b, x, x.hex).toFixed(1)} a${(x.ammo / Math.max(1, x.fire)).toFixed(1)} c${x.coh}${(job.get(x.id) || {}).guard ? "G" : x.fixed ? "F" : ""}`).join("; ")}`); }
    if (P.tell) P.say(`${s} ${b.mode} ${b.goal} front ${b.front} goals ${b.goals.slice(0, 3).map((x) => `${x.hex} r${x.ratio.toFixed(2)} u${x.u.toFixed(1)}`).join(", ")} danger ${b.danger.slice(0, 2).map((x) => `${x.hex} ${x.foe.toFixed(0)}`).join(", ")}`);
  }

  /* ---------- supplies ---------- */
  /** Every unit takes ammunition to fire once, then the trucks of each formation share water, more ammunition, stores and fuel by need. */
  function fill(b) {
    const s = b.s;
    for (const [h, list] of P.camps(s)) {
      const have = (k) => E.have(P[s], h, k); if (!SUPPLIES.some((k) => have(k) > 0)) continue; const tops = new Map(); for (const u of list) if (u.cls !== "convoy" && u.cls !== "squad" && !u.rp && !spent(u)) { const t = E.topOf(P[s], u).id; tops.set(t, [...(tops.get(t) || []), u]); }
      const want = {}, order = []; let ammo = have("ammo");
      for (const us of [...tops.values()].sort((x, y) => sum(y, E.toeOf) - sum(x, E.toeOf))) {
        const g = P[s], cap = (k) => sum(us, (u) => sum(TRUCKS, (t) => u.trucks[t] * REF.trucks[t].cap[k])), fire = sum(us, E.oneFire), wet = 2 * sum(us, (u) => sum(E.waterFor({ ...u, stage: E.emptyStage(), flags: E.emptyFlags() }, false, g.rulings), (x) => x.n)), eat = 4 * sum(us, E.toeOf), petrol = sum(us, (u) => E.tankCapacity(u, g.rulings));
        const goal = { ammo: 2 * fire, water: wet, stores: Math.max(20, eat), fuel: petrol }, part = {}; let room = 0.98; for (const k of ["ammo", "water", "stores", "fuel"]) { part[k] = cap(k) ? Math.min(room, goal[k] / cap(k)) : 0; room -= part[k]; }
        for (const u of us) { const own = (k) => sum(TRUCKS, (t) => u.trucks[t] * REF.trucks[t].cap[k]), w = { ammo: E.oneFire(u) }; if (E.truckTotal(u)) for (const k of SUPPLIES) w[k] = Math.max(Math.floor(own(k) * part[k]) + (k === "ammo" ? E.oneFire(u) : 0), 0); if (E.truckTotal(u)) { for (const k of SUPPLIES) if ((u.cargo[k] || 0) > w[k] && have(k) <= 0) w[k] = Math.max(w[k], 0); want[u.id] = w; order.push(u.id); } else if ((u.cargo.ammo || 0) < w.ammo && ammo > 0) { const n = Math.min(ammo, w.ammo - (u.cargo.ammo || 0)); if (n >= 1 && act(s, "men take ammunition", (x) => E.transfer(x, { id: u.id, hex: h, dir: "load", amounts: { ammo: Math.floor(n) }, free: true }), { quiet: true })) ammo -= Math.floor(n); } }
      }
      /* Nothing is thrown out for which the hex has no room or no replacement. */
      for (const [id, w] of Object.entries(want)) { const u = P[s].units[id]; for (const k of SUPPLIES) if (have(k) <= 0 && (u.cargo[k] || 0) > 0) w[k] = Math.max(w[k] || 0, Math.min(u.cargo[k], w[k] || 0)); const cap = E.capacity(P[s], h); if (cap) for (const k of SUPPLIES) if ((u.cargo[k] || 0) > w[k] && cap[k] - (Number((P[s].stocks[h] || {})[k]) || 0) < 200) w[k] = u.cargo[k]; let load = E.loadOf(u, { ...E.noStock(), ...w }); while (load > 1) { for (const k of SUPPLIES) if ((u.cargo[k] || 0) < w[k]) w[k] = Math.max(u.cargo[k] || 0, Math.floor(w[k] * 0.85) - 1); const n = E.loadOf(u, { ...E.noStock(), ...w }); if (n >= load) break; load = n; } if (load > 1) delete want[id]; }
      const a = E.distribute(P[s], { hex: h, tanks: true, want, order }); if (!a.blocked) { if (!a.legal) { P.count("computer: loading refused"); const x = E.distribute(P[s], { hex: h, tanks: true, want: {} }); if (!x.blocked) act(s, "fill tanks", () => x, { quiet: true }); } else act(s, "share out supplies", () => a); }
    }
  }
  /* ---------- convoys ---------- */
  const kept = new WeakMap(), sized = (u) => { let v = kept.get(u); if (!v) { const n = E.truckTotal(u); kept.set(u, (v = { room: Object.fromEntries(SUPPLIES.map((k) => [k, sum(TRUCKS, (t) => u.trucks[t] * REF.trucks[t].cap[k])])), res: { water: 4 * n, fuel: 18 * n, stores: 0, ammo: 0 } })); } return v; };       // a unit never changes: a changed one is a new object
  const truckRoom = (u, k) => sized(u).room[k], reserve = (u) => sized(u).res;
  /** What the troops in each hex should have within reach: enough for the next moves and fights if they are in the field, enough to sit tight if not. */
  function needs(b) {
    const s = b.s, g = P[s], out = new Map(), f = field([b.goal], true);
    for (const x of b.army) {
      const members = E.membersOf(g, x.id), n = out.get(x.hex) || { hex: x.hex, toe: 0, goal: E.noStock(), cargo: E.noStock(), near: 0, worth: 0, build: 0 }, fieldForce = !(b.job.get(x.id) || {}).guard && x.cpa > 0 && x.power > 3, eat = 4 * x.toe;
      n.toe += x.toe; n.goal.ammo += (fieldForce ? 2.5 : 1.2) * x.fire; n.goal.stores += (fieldForce ? 1.2 : 1.5) * eat; n.goal.water += (fieldForce ? 6 : 4) * x.wet; n.goal.fuel += (fieldForce ? 2.2 : 0.3) * sum(members, (m) => E.tankCapacity(m, g.rulings)); for (const m of members) { for (const k of SUPPLIES) n.cargo[k] += m.cargo[k] || 0; n.cargo.fuel += m.fuel || 0; }
      n.worth += x.power * (fieldForce ? 0.4 + 1.6 * Math.exp(-cost(f, x.hex) / 40) : 0.5); out.set(x.hex, n);
    }
    /* Points on the way to their units need fuel and water to get there: a repaired tank stands where it broke down. */
    for (const u of Object.values(g.units)) {
      if (!u.rp || u.train || !u.groups.some((y) => y.w) || !validHex(hexOf(g, u))) continue; const h = hexOf(g, u), toe = E.toeOf(u), wet = sum(E.waterFor({ ...u, stage: E.emptyStage(), flags: E.emptyFlags() }, false, g.rulings), (y) => y.n); if (toe <= 0) continue;
      const n = out.get(h) || { hex: h, toe: 0, goal: E.noStock(), cargo: E.noStock(), near: 0, worth: 0, build: 0 }; n.toe += toe; n.goal.water += 3 * wet; n.goal.fuel += E.tankCapacity(u, g.rulings); n.cargo.water += u.cargo.water || 0; n.cargo.fuel += (u.fuel || 0) + (u.cargo.fuel || 0); n.worth += b.set.points * toe; out.set(h, n);
    }
    for (const p of b.prizes) for (const h of p.hexes) if (out.has(h)) { const n = out.get(h), poor = P.kept(s, h) < 1, men = E.unitsIn(g, h).filter((u) => E.isCombat(u) && !u.rp && E.toeOf(u) >= 1); n.worth += (poor ? b.set.hold * (b.left <= 15 ? b.set.last : 1) : 0.25) * (p.mine + p.his); if (men.length) { n.goal.ammo = Math.max(n.goal.ammo, 4 * Math.min(...men.map(E.oneFire))); n.goal.stores = Math.max(n.goal.stores, 8 * Math.min(...men.map(E.toeOf))); } }                                     // a garrison that cannot be supplied does not count (64.73)
    for (const n of out.values()) { n.lack = E.noStock(); n.short = 0; const cap = E.capacity(g, n.hex); for (const k of SUPPLIES) { const have = E.have(g, n.hex, k); if (have === Infinity) continue; n.lack[k] = Math.max(0, Math.ceil(n.goal[k] - n.cargo[k] - have)); if (cap && E.isDump(g, n.hex)) n.lack[k] = Math.min(n.lack[k], cap[k] - have); n.short += { water: 1.3, fuel: 1, stores: 0.8, ammo: 1 }[k] * Math.min(1, n.lack[k] / Math.max(1, n.goal[k])); if (b.set.urgent && n.lack[k] > 0 && n.cargo[k] + have < { water: 0.2, fuel: 0.1, stores: 0.15, ammo: 0.15 }[k] * n.goal[k]) { n.short += { water: 1, fuel: 0.5, stores: 0.3, ammo: 0.5 }[k] * b.set.urgent; n.worth += 3 * b.set.urgent; } } n.dump = E.isDump(g, n.hex); if (!n.dump) n.lack.stores = Math.max(n.lack.stores, 45 - Math.min(45, E.have(g, n.hex, "stores"))); }
    return out;
  }
  /** Troops in the hex lay out a dump if it holds 20 stores: whoever has the CP, or a small unit that can afford the Disorganization. */
  function layDump(b, h) {
    const s = b.s, g = P[s]; if (E.isDump(g, h)) return true; const men = E.unitsIn(g, h).filter((u) => E.isCombat(u) && !u.rp && E.toeOf(u) >= 1 && !u.stage.reserve), left = (u) => (E.workCpa(g, u.id) || 0) - spent(u); if (E.have(g, h, "stores") + sum(E.unitsIn(g, h), (u) => u.cargo.stores || 0) < 20) return false;
    for (const u of men.sort((x, y) => Math.min(3, left(y)) - Math.min(3, left(x)) || E.toeOf(x) - E.toeOf(y)).slice(0, 4)) if ((left(u) >= 3 || u.coh > -3) && act(s, "build a dump", (x) => E.buildDump(x, { id: u.id, hex: h }), { quiet: true })) return true; return false;
  }
  /** Convoys may load only at a constructed dump or an endless source (24.9); an air facility alone is not enough. */
  const stockpile = (g, h) => E.placeAt(g, h).dump === "real" || E.endless(g, h);
  function* haul(b) {
    b.tap = null; const hold = (h, k) => holds(b, h, k);
    const s = b.s, G = () => P[s]; BASE.merge(s); b.foe = sight(b); b.zoc = zones(b); b.army = army(b); const real = P.trueZoc(s), mine = P.fighters(s), closed = new Set([...b.zoc].filter((h) => !mine.has(h)).concat([...real.hold]));
    for (const n of needs(b).values()) if (n.toe >= 2 || n.worth > 5) layDump(b, n.hex);
    const want = needs(b), carts = P.haulers(s).map((u) => u.id), unit = (id) => G().units[id], at = (id) => hexOf(G(), unit(id)), left = (id) => Math.max(0, (E.workCpa(G(), id) || 0) - spent(unit(id))); b.route = b.route || {};
    /* A forward base: the dump nearest the front, kept full so that the next bound can start from it. */
    { const fr = field([b.goal], true), dumps = Object.keys(G().stocks).filter((h) => E.isDump(G(), h) && !closed.has(h) && !E.endless(G(), h)); const h = dumps.sort((x, y) => cost(fr, x) - cost(fr, y))[0]; if (h && cost(fr, h) < 150) { const n = want.get(h) || { hex: h, toe: 1, worth: 0, lack: E.noStock(), goal: E.noStock(), cargo: E.noStock(), dump: true, short: 0 }, cap = E.capacity(G(), h) || { ammo: 3000, fuel: 9000, stores: 3000, water: 1000 }, more = { ammo: 700, fuel: 3000, stores: 900, water: 600 }; for (const k of SUPPLIES) { const have = hold(h, k); if (have !== Infinity) n.lack[k] = Math.max(n.lack[k], Math.min(cap[k] - have, more[k] - have)); } n.worth += b.set.base; n.short = Math.max(n.short, 1.5 * Math.max(...SUPPLIES.map((k) => n.lack[k] / more[k]))); want.set(h, n); } }
    const todo = [...want.values()].filter((n) => !closed.has(n.hex) && n.toe > 0), open = (n) => SUPPLIES.some((k) => n.lack[k] > (k === "ammo" ? 4 : 15)), wheels = new Map(), wheel = (h) => { let f = wheels.get(h); if (!f) wheels.set(h, (f = field([h], true))); return f; }, cut = (n, c, sign = 1) => { for (const k of SUPPLIES) n.lack[k] = Math.max(0, n.lack[k] - sign * (c[k] || 0)); };
    const spare = (h) => { const g = G(); if (closed.has(h) || !stockpile(g, h)) return null; const n = want.get(h), all = {}, o = { all }; for (const k of SUPPLIES) { const v = hold(h, k); all[k] = v === Infinity ? 1e9 : v; o[k] = v === Infinity ? 1e9 : Math.max(0, v - (n ? Math.max(0, n.goal[k] - n.cargo[k]) : 0)); } return o; };
    const sources = () => [...new Set([...Object.keys(G().stocks), ...(s === "cw" ? ["E3613", "E1829"] : [])])].map((h) => ({ h, has: spare(h) })).filter((x) => x.has && (x.has.stores > 60 || x.has.fuel > 300 || x.has.ammo > 40));
    /** How well one load from `has` fills the lack, 0 to 1, and what it would be. */
    const mix = (u, lack, has, trip = 0) => { const load = {}, res = { ...reserve(u) }, room0 = 1; if (trip && b.set.back) { const n = E.truckTotal(u), days = trip / 30; res.water = Math.max(res.water, Math.min(n * (days + 1.5), 0.3 * truckRoom(u, "water"))); res.fuel = Math.max(res.fuel, Math.min(E.perFive(E.fuelRates(u, G().rulings)) * (trip / 5) * b.set.back - (u.fuel || 0), 0.35 * truckRoom(u, "fuel"))); } let room = room0; for (const k of ["water", "fuel"]) { const w = Math.min(res[k], Math.max(has[k], (has.all || has)[k], u.cargo[k] || 0)); load[k] = w; room -= w / Math.max(1, truckRoom(u, k)); } const share = SUPPLIES.map((k) => [k, Math.min(lack[k], has[k]) / Math.max(1, truckRoom(u, k))]), all = sum(share, (x) => x[1]), f = all > room ? room / all : 1; for (const [k, x] of share) load[k] = Math.floor((load[k] || 0) + Math.max(0, x * f) * truckRoom(u, k) * 0.98); return { load, use: Math.min(room0, all) }; };
    const drive = function* (id, to) {                                                            // as near to `to` as its CP, fuel and water allow
      for (let k = 0; k < 2 && at(id) !== to; k++) {
        const from = at(id), cp = left(id) - 2; if (cp < 0.5 || closed.has(from) && real.hold.has(from)) return false; const f = wheel(to), found = MAP.search(G(), { ids: [id], from, avoid: [...closed], crowded: P.crowded(s, [id]), limits: [cp] }), list = [...found.keys()].filter((h) => cost(f, h) < cost(f, from) - 0.4).sort((x, y) => cost(f, x) - cost(f, y) || found.get(x).cp - found.get(y).cp); let cap = Infinity, ok = false;
        for (let i = 0, n = 0; i < list.length && n < 7; i++) { const h = list[i]; if (found.get(h).cp > cap) continue; n++; const steps = []; for (let y = h; y !== from; y = found.get(y).from) steps.unshift({ ...found.get(y).step, zoc: false }); const stop = steps.findIndex((y) => real.zoc.has(y.hex) && !mine.has(y.hex)); if (stop >= 0) { closed.add(steps[stop].hex); steps.length = stop; if (!stop) continue; }                 /* a convoy may not enter his Zone of Control where no friends stand (10.29) */ const plan = { ...E.newPlan([id]), startTerrain: MAP.groundAt(from), steps: MAP.joined(steps) }, r = E.planMove(G(), plan); if (r && r.legal && (yield* P.moving(s, "convoy drives", plan, { quiet: true }))) { ok = true; break; } if (r && r.fuel && r.fuel.short > 0) cap = Math.min(cap, Math.max(0.4, Math.min(found.get(h).cp - 0.5, r.fuel.reach || 0))); else if (r && r.water && r.water.short > 0) { P.count("computer: convoy without water"); return false; } }
        if (!ok) { P.count("computer: convoy stuck"); return false; } if (at(id) !== to) return false;
      }
      return at(id) === to;
    };
    const drop = (id, n) => {
      if (n.rescue) { const a = unit(n.rescue); if (a && at(n.rescue) === n.hex && act(s, "convoys join", (x) => E.reassign(x, { from: n.rescue, to: id, trucks: { ...a.trucks }, cargo: { ...a.cargo } }), { quiet: true })) P.count("computer: convoy rescued"); n.lack = E.noStock(); return; }
      const h = n.hex, load = (k) => (unit(id).cargo[k] || 0) - (reserve(unit(id))[k] || 0), give = (amounts) => (SUPPLIES.some((k) => amounts[k] > 0) ? act(s, "convoy unloads", (x) => E.transfer(x, { id, hex: h, dir: "unload", amounts }), { quiet: true }) : null), fit = () => { const cap = E.capacity(G(), h), a = E.noStock(); for (const k of SUPPLIES) { if (hold(h, k) === Infinity) continue; const held = (Number((G().stocks[h] || {})[k]) || 0) + E.landedOf(G(), h, k); a[k] = Math.floor(Math.max(0, Math.min(load(k), cap ? cap[k] - held : 1e9))); } return a; };
      if (!E.isDump(G(), h) && !E.endless(G(), h)) { give(fit()); if (!layDump(b, h)) { P.count("computer: no dump could be laid"); return; } if (left(id) < 2) return; } give(fit());
    };
    const list = (o) => SUPPLIES.map((k) => Math.round(o[k] || 0)).join("/");
    if (P.tell) P.say(`${s} needs: ${todo.filter((n) => n.worth > 6).sort((x, y) => y.worth * y.short - x.worth * x.short).slice(0, 6).map((n) => `${n.hex}${n.dump ? "D" : ""} v${n.worth.toFixed(0)} s${n.short.toFixed(1)} lack ${list(n.lack)}`).join("; ")} | shut ${[...want.values()].filter((n) => closed.has(n.hex)).map((n) => n.hex).join(",")} | carts ${carts.map((id) => `${at(id)}:${E.truckTotal(unit(id))}(${list(unit(id).cargo)})f${Math.round(unit(id).fuel)}`).join(" ")}`);
    /* Loaded convoys first, on the way they had; then empty ones, the most useful trip first. */
    const laden = (id) => sum(["ammo", "stores", "water", "fuel"], (k) => Math.max(0, (unit(id).cargo[k] || 0) - reserve(unit(id))[k] * 1.2) / Math.max(1, truckRoom(unit(id), k))) > 0.12;
    const fitness = (id, n) => { const u = unit(id); let v = 0; for (const k of SUPPLIES) if (n.lack[k] > 0) v += Math.min(1, Math.max(0, (u.cargo[k] || 0) - reserve(u)[k]) / n.lack[k]) * (n.goal[k] ? Math.min(1, n.lack[k] / n.goal[k]) : 0.5); return v; };
    const idle = new Set(carts.filter((id) => !spent(unit(id)))), route = b.route;
    for (const id of idle) if (laden(id)) { const n = todo.find((x) => x.hex === route[id]); if (n) cut(n, unit(id).cargo); else delete route[id]; } else delete route[id];
    /* A convoy looks after itself first: one that is short of fuel or water makes for the nearest place that has them, and one that is stranded is fetched by another. */
    const petrol = (u) => (u.fuel || 0) + (u.cargo.fuel || 0), poor = (u) => petrol(u) < 10 * E.truckTotal(u) || (u.cargo.water || 0) < 1.5 * E.truckTotal(u);
    const refill = (id) => { const h = at(id), u = unit(id), res = reserve(u), g = G(); if (!stockpile(g, h)) return false; const amounts = E.noStock(); for (const k of ["fuel", "water"]) amounts[k] = Math.floor(Math.max(0, Math.min(hold(h, k), res[k] - (u.cargo[k] || 0)))); while (E.loadOf(u, Object.fromEntries(SUPPLIES.map((y) => [y, (u.cargo[y] || 0) + amounts[y]]))) > 1 && amounts.fuel + amounts.water > 0) { amounts.fuel = Math.floor(amounts.fuel * 0.8); amounts.water = Math.floor(amounts.water * 0.8); } return amounts.fuel + amounts.water > 0 && !!act(s, "convoy loads", (x) => E.transfer(x, { id, hex: h, dir: "load", amounts }), { quiet: true }); };
    for (const id of idle) if (poor(unit(id))) {
      yield;
      if (refill(id) && !poor(unit(id))) continue; const u = unit(id), n = E.truckTotal(u), dryFuel = petrol(u) < 10 * n, dryWet = (u.cargo.water || 0) < 1.5 * n, taps = Object.keys(G().stocks).concat(s === "cw" ? ["E3613", "E1829"] : [], [...DRINK].filter((h) => E.placeAt(G(), h).kind === "city" && P.fighters(s).has(h))).filter((h) => !closed.has(h) && stockpile(G(), h) && (!dryFuel || hold(h, "fuel") >= 10 * n) && (!dryWet || hold(h, "water") >= 3 * n)); if (!taps.length) continue;
      const f = field(taps, true), h = taps.sort((x, y) => cost(wheel(x), at(id)) - cost(wheel(y), at(id)))[0]; if (petrol(u) < 1.5 * n || cost(f, at(id)) > 300) { P.count("computer: convoy stranded"); if (n >= 5) todo.push({ hex: at(id), rescue: id, dump: true, toe: 1, worth: 6 + n, short: 1.5, lack: { ammo: 0, stores: 0, fuel: 14 * n, water: 4 * n }, goal: { ammo: 0, stores: 0, fuel: 14 * n, water: 4 * n }, cargo: E.noStock() }); idle.delete(id); continue; }
      delete route[id]; if (yield* drive(id, h)) refill(id); if (left(id) < 6) idle.delete(id);
    }
    const go = function* (id, n) { route[id] = n.hex; if (yield* drive(id, n.hex)) { drop(id, n); delete route[id]; return true; } return false; };
    for (const id of idle) if (route[id]) { const n = todo.find((x) => x.hex === route[id]); if (!(yield* go(id, n))) idle.delete(id); }
    for (let k = 0; k < 90 && idle.size; k++) {
      let top = null; const src = sources(); yield;
      for (const id of idle) {
        const here = at(id), cpa = Math.max(10, E.workCpa(G(), id) || 30), u = unit(id), full = laden(id); if (left(id) < 4) { idle.delete(id); continue; }
        for (const n of todo) {
          if (!open(n)) continue; const f = wheel(n.hex), worth = (n.worth + 2) * Math.min(2.5, n.short + 0.1); if (cost(f, here) > 900) continue;
          if (full) { const v = worth * Math.min(1, fitness(id, n)) / (1 + cost(f, here) / cpa); if (v > 0 && (!top || v > top.v)) top = { v, id, n }; if (v > 0.05) continue; }
          for (const x of src) { if (x.h === n.hex) continue; const d1 = cost(wheel(x.h), here), d2 = cost(f, x.h); if (d1 > 900 || d2 > 900) continue; const m = mix(u, n.lack, x.has, 2 * d2); if (m.use < 0.08) continue; const v = worth * (0.3 + 0.7 * m.use) / (1 + (d1 + d2 + 4) / cpa); if (!top || v > top.v) top = { v, id, n, x, load: m.load }; }
        }
      }
      if (!top) break; const { id, n, x } = top; if (P.tell) P.say(`${s} cart ${id} ${at(id)} ${x ? `via ${x.h}` : ""} to ${n.hex} v${top.v.toFixed(1)} ${x ? list(top.load) : "full"}`);
      if (!x) { cut(n, unit(id).cargo); if (!(yield* go(id, n)) || left(id) < 6) idle.delete(id); continue; }
      cut(n, top.load); if (!(yield* drive(id, x.h))) { idle.delete(id); continue; }
      const u = unit(id), has = spare(x.h) || { ...E.noStock(), all: E.noStock() }, want2 = {}, res = reserve(u); for (const y of SUPPLIES) want2[y] = Math.floor(Math.max(0, Math.min(Math.max(has[y], Math.min(has.all[y], Math.max(0, res[y] - (u.cargo[y] || 0)))), top.load[y] - (u.cargo[y] || 0)))); while (E.loadOf(u, Object.fromEntries(SUPPLIES.map((y) => [y, (u.cargo[y] || 0) + want2[y]]))) > 1 && SUPPLIES.some((y) => want2[y] > 0)) for (const y of SUPPLIES) want2[y] = Math.floor(want2[y] * 0.9);
      if (SUPPLIES.some((y) => want2[y] > 0) && !act(s, "convoy loads", (g) => E.transfer(g, { id, hex: x.h, dir: "load", amounts: want2 }), { quiet: true })) { P.count("computer: convoy could not load"); if (P.tell) P.say(`${s} cannot load ${JSON.stringify(want2)} at ${x.h}: ${P.why(E.transfer(G(), { id, hex: x.h, dir: "load", amounts: want2 })).join(" ")}`); idle.delete(id); continue; }
      if (!laden(id)) { idle.delete(id); continue; }
      if (!(yield* go(id, n)) || left(id) < 6) idle.delete(id);
    }
  }
  /** Trucks of convoys go to units that have none, so that they can carry their own water and food. */
  function equip(b) {
    const s = b.s, g0 = P[s], carts = Object.values(g0.units).filter((u) => u.cls === "convoy" && !u.trip && !spent(u) && E.truckTotal(u) >= 1 && !(P.ref.carts || []).includes(u.id)); if (!carts.length) return; let pool = sum(carts, E.truckTotal), n = 0;
    for (const u of Object.values(g0.units)) {
      if (n > 40 || pool < b.set.carts) return; if (["convoy", "squad"].includes(u.cls) || u.rp || !E.isCombat(u) || spent(u) || E.toeOf(u) < 2 || E.membersOf(g0, E.topOf(g0, u).id).reduce((a, m) => a + E.truckTotal(m), 0) >= 1) continue; const h = hexOf(g0, u), c = carts.find((x) => hexOf(P[s], P[s].units[x.id] || x) === h && P[s].units[x.id] && E.truckTotal(P[s].units[x.id]) >= 4); if (!c) continue;
      const now = P[s].units[c.id], free = TRUCKS.map((t) => [t, now.trucks[t]]).sort((x, y) => y[1] - x[1])[0]; const k = Math.min(free[1], Math.ceil(E.toeOf(u) / 2.5)); if (k < 1) continue; if (act(s, "trucks for a unit", (x) => E.reassign(x, { from: c.id, to: u.id, trucks: { [free[0]]: k } }), { quiet: true })) { n++; pool -= k; }
    }
  }
  P.makers.strong = (s, set) => {
    const b = { s, set: { ...DEF, ...(s === "cw" && P.scenario === "campaign" ? LONG : {}), ...set }, know: {}, met: new Set(), forts: {}, goal: "", front: "" };
    b.clears = b.set.clear; b.land = () => land(b); b.haul = () => haul(b); b["land.land"] = () => P.run(land(b));
    b["base.organize"] = () => { BASE.wells(s); equip(b); fill(b); BASE.feed(s); act(s, "water", (g) => E.waterStage(g)); };
    b["base.trucks"] = () => P.run(haul(b));
    /** Troops of the field force do not dig or build. */
    b.busy = (u) => { const g = P[s]; if (!g.units[u.id]) return false; const t = E.topOf(g, u), j = b.job && b.job.get(t.id); const toe = sum(E.membersOf(g, t.id), E.toeOf); return toe > 5 && !(j && j.guard && toe <= 20); };
    b.fires = (x, T) => x.cat === "anti_tank" || (x.cat === "tank" && E.unitsIn(P[s], T).some((u) => u.cls === "infantry" && E.toeOf(u) >= 3));
    b.stand = (T) => P.prizes(P.scenario).some((p) => p.hexes.includes(T) && p.cw + p.ax > 0);
    b.victim = (list) => { const l = ["infantry", "armor", "gun"].map((c) => list.filter((x) => x.cls === c)).find((x) => x.length) || list; const u = P.pick(l); return P[other(s)].units[u.id]; };
    /** Go back before the assault when standing would cost far more than the ground is worth. */
    b.slips = (T, from) => {
      const g = P[s], o = other(s), prize = P.prizes(P.scenario).find((p) => p.hexes.includes(T)); if (prize && prize[s] + prize[o] >= 20) return false; b.foe = sight(b); const me = powerOf(E.unitsIn(g, T).flatMap((m) => m.groups.filter((x) => x.toe > 0 && (x.w || m.code)).map((x) => ({ toe: x.toe, r: rate(g, x.w || m.code) }))), 0), his = sum(from.map((h) => b.foe.get(h)).filter(Boolean), (x) => x.power); return his > 1.8 * me; };
    return b;
  };
  /** Work out the plan of a stage without moving anybody: the convoys need it when the army has already moved. */
  const think = (b) => { b.foe = sight(b); b.fear = new Map(); b.zoc = zones(b); b.army = army(b); strategy(b); P.ref.front = { ...P.ref.front, [b.s]: b.front }; b.job = errands(b); };
  P.strong = { field, cost, sight, weigh, think, equip, fill, under, share, struck, DEF };
})(window.P);
