/* Patrols and reconnaissance, what is known of the enemy, and Dummy Tanks (case 16). Uses engine.js and supply.js. */
(function (root) {
  "use strict";
  const E = root.CNA, { REF, sum, fmt, normHex, validHex, topOf, have, weatherAt, stageKey, placeAt } = E, P = REF.patrol;
  const LIGHT = new Set(["it|CV33 (L3/35)", "it|L6/40", "cw|Mark VI Light", "cw|Stuart M3", "de|PzI"]);                        // 16.11
  const TYPES = [["tank", "Tanks"], ["infantry", "Infantry"], ["mech", "Mechanized infantry"], ["recce", "Recce or armored cars"], ["artillery", "Artillery"], ["anti_tank", "Anti-tank"], ["anti_air", "Anti-air"], ["engineer", "Engineers"], ["hq", "Headquarters"], ["other", "Other"]];
  const D6 = [1, 2, 3, 4, 5, 6], isD6 = (d) => D6.includes(d);
  const rulesOf = (g) => ({ ...E.defaultRulings(), ...g.rulings }), blank = () => ({ seen: [], dummies: [] });
  const recon = (g) => ({ ...blank(), ...(g.recon || {}) }), reconRef = (n) => (n.recon = recon(n));
  const hexOf = (g, u) => normHex(topOf(g, u).hex), unitsAt = (g, hex) => Object.values(g.units).filter((u) => hexOf(g, u) === hex), noConvoy = (l) => l.filter((u) => u.cls !== "convoy");
  const stormy = (g, hex) => ["sandstorm", "rainstorm"].includes(weatherAt(g, hex));

  /** Hexes between two places, or null when they are on different maps. Odd rows sit half a hex to the left. */
  function hexDist(a, b) {
    if (E.map && validHex(a) && validHex(b)) return E.map.apart(E.map.onSheet(a), E.map.onSheet(b));
    if (a[0] !== b[0]) return null;
    const p = [a, b].map((h) => { const r = +h.slice(1, 3); return [r, +h.slice(3) - (r % 2 ? 0.5 : 0)]; }), dr = Math.abs(p[0][0] - p[1][0]);
    return dr + Math.max(0, Math.abs(p[0][1] - p[1][1]) - dr / 2);
  }

  /* ---------- who may patrol (16.1) ---------- */
  function scouts(game) {
    const out = [], riding = new Set();
    for (const t of Object.values(game.units).filter((u) => !u.parent || !game.units[u.parent])) for (const m of E.inPlace(game, t.id)) if (E.rides(m)) riding.add(m.u.id);
    for (const u of Object.values(game.units)) {
      const hex = hexOf(game, u); if (!validHex(hex) || u.rp || ["convoy", "squad", "hq", "engineer"].includes(u.cls)) continue;
      u.groups.forEach((g, i) => {
        const cat = g.w ? REF.weapons[g.w].cat : u.cls; if (g.toe < 1) return;
        const recce = u.cls === "recce" && ["recce", "tank"].includes(cat), rides = riding.has(u.id), men = u.cls === "infantry" && !g.w && (rides || !["foot", "camel"].includes(u.mob));
        if (recce || cat === "recce" || LIGHT.has(g.w) || men) out.push({ id: `${u.id}.${i}`, u, g, i, hex, recce: recce || cat === "recce", rides: men && rides, name: g.w ? REF.weapons[g.w].name : men ? "Motorized infantry" : "Recce" });
      });
    }
    return out.sort((a, b) => a.hex.localeCompare(b.hex));
  }

  /* ---------- the tables (16.6 to 16.8) ---------- */
  /** Points killed and captured out of P for a die roll. */
  function survive(P0, recce, die, rulings) {
    let [k, c] = P.survival[die - (recce ? 1 : 0)]; if (k + c > P0) { if (rulings.patrolOne === "captured") k = 0; else c = 0; } return [k, c];
  }
  /** Units to be reported for the points left: a number, or Infinity for all. */
  const told = (net, die) => (net > 0 ? (P.recon[die][net - 1] === "all" ? Infinity : P.recon[die][net - 1]) : 0);
  const objective = (die, dead) => { const [k, c] = P.objective[die]; return dead ? [k + c, 0] : [k, c]; };
  /** Chances for a patrol of P points: at least 1, 2, 3 units reported, every unit, and the points it loses on average. */
  function patrolOdds(P0, recce, bare, rulings) {
    const o = { units: [0, 0, 0, 0], all: 0, lost: 0, dead: 0 };
    for (const a of D6) {
      const gone = bare ? 0 : sum(survive(P0, recce, a, rulings), (x) => x), net = P0 - gone; o.lost += gone / 6; if (!net) o.dead += 1 / 6;
      for (const b of D6) { const n = told(net, b); for (let i = 1; i <= 3; i++) if (n >= i) o.units[i] += 1 / 36; if (n === Infinity) o.all += 1 / 36; }
    }
    return o;
  }

  /* ---------- what a hex must own up to (16.32, 16.34, 16.5) ---------- */
  const fights = (u) => E.isCombat(u) && u.cls !== "anti_air" && E.toeOf(u) > 0;
  const bareHex = (game, hex) => !unitsAt(game, hex).some(fights);
  const sizeOfUnit = (u) => { const t = (E.codeOf(u) || {}).type || ""; return /coy|company/i.test(t) && !/bn/i.test(t) || u.sp < 1 ? 0 : /bde/i.test(t) || u.sp > 1 ? 2 : 1; };
  const typeOf = (u) => (u.cls === "infantry" && (/pnzrgrndr|panzergren|mechani/i.test(u.name) || ((E.codeOf(u) || {}).r || {}).half) ? "mech" : TYPES.some(([k]) => k === u.cls) ? u.cls : "other");
  /** Units that may be reported, and the Dummy Tanks that may stand in for one. `skip` holds those the enemy ruled out. */
  function mayTell(game, hex, skip = {}) {
    const all = noConvoy(unitsAt(game, hex)).filter((u) => !u.rp && u.cls !== "squad" && (u.hq || E.toeOf(u) > 0)), bare = bareHex(game, hex), ok = all.filter((u) => bare || !(u.cls === "hq" || u.hq || u.cls === "anti_air"));
    const riding = new Set(); for (const t of all.filter((u) => !u.parent || !game.units[u.parent])) for (const m of E.inPlace(game, t.id)) if (m.p.motorized) riding.add(m.u.id);
    const list = ok.map((u) => ({ id: u.id, name: u.name, type: typeOf(u), mot: riding.has(u.id) || !["foot", "camel"].includes(u.mob), toe: E.toeOf(u), size: sizeOfUnit(u) }));
    for (const d of recon(game).dummies.filter((x) => x.hex === hex)) list.push({ id: `d${d.id}`, name: d.name, type: "tank", mot: true, toe: null, size: 1, dummy: true });
    const free = list.filter((x) => !skip[x.id]), real = free.filter((x) => !x.dummy), bn = real.filter((x) => x.size === 1);
    return { ruled: list, list: [...(bn.length ? bn : real), ...free.filter((x) => x.dummy)] };              // a dummy may be told, never instead of having to (16.45)
  }
  /** TOE and Truck Points one of which the owner gives up: from combat units, else trucks, anti-air, Engineers, headquarters, in that order. */
  function mayLose(game, hex) {
    const units = unitsAt(game, hex), toe = (l) => l.flatMap((u) => u.groups.map((g, i) => ({ id: `${u.id}.${i}`, u, i, text: `${u.name}: ${g.w ? REF.weapons[g.w].name : "own points"}, ${fmt(g.toe)}` , men: u.cls === "infantry" && !g.w, n: g.toe })).filter((x) => x.n >= 1));
    const trucks = units.flatMap((u) => E.TRUCKS.filter((t) => u.trucks[t] >= 1).map((t) => ({ id: `${u.id}:${t}`, u, truck: t, text: `${u.name}: ${t} trucks, ${fmt(u.trucks[t])}`, men: false })));
    const steps = [toe(units.filter(fights)), trucks, toe(units.filter((u) => u.cls === "anti_air")), toe(units.filter((u) => u.cls === "engineer")), toe(units.filter((u) => u.hq || u.cls === "hq")), toe(units.filter((u) => u.rp))];
    return steps.find((l) => l.length) || [];
  }

  /* ---------- recording ---------- */
  /** Combat of this stage that can bar patrols (16.21). Called by recordFight. */
  function markFight(n, f, att) {
    const r = reconRef(n), now = stageKey(n), x = r.fights && r.fights.at === now ? r.fights : { at: now }; x.all = true; if (f.kind !== "barrage") { x.any = true; if (att && !(f.kind === "armor" && f.dir === "in")) x.own = true; } r.fights = x;
  }
  function barred(game) {
    const x = recon(game).fights, f = x && x.at === stageKey(game) ? x : {}, rule = rulesOf(game).patrolBar, own = f.own || Object.values(game.units).some((u) => u.stage.assaults || u.stage.probes);
    return rule === "own" ? !!own : rule === "any" ? !!(own || f.any) : !!(own || f.all);
  }
  const sentNow = (g) => { const x = recon(g).sent; return x && x.at === stageKey(g) ? x : { at: stageKey(g), from: {}, to: {} }; };
  const count = (k, c) => [k ? `${fmt(k)} killed` : "", c ? `${fmt(c)} captured` : ""].filter(Boolean).join(", ") || "none lost";
  function dropToe(n, id, i, k, lines, why, marker) {
    const u = n.units[id], w = u.groups[i].w, was = E.oneFire(u); u.groups[i].toe -= k; u.fuel = Math.min(u.fuel, Math.max(0, E.tankCapacity(u, rulesOf(n)))); lines.push(`${u.name}: ${fmt(k)} TOE of ${w ? REF.weapons[w].name : "own points"} ${why}`); E.dropAmmo(u, was, lines);
    if (marker && w && REF.weapons[w].cat === "tank") { n.markers.push({ id: ++n.seq, hex: hexOf(n, u), what: REF.weapons[w].name, n: k, from: u.name, side: u.side, gt: n.gt, ops: n.ops, ...E.madeOf(u, null, i), dead: true }); lines.push(`Destroyed Tank Marker at ${hexOf(n, u)}: ${fmt(k)} ${REF.weapons[w].name} (14.5)`); }
  }
  /** Trucks gone take the fuel in their tanks and their water with them. */
  function trimTrucks(n, u) { u.fuel = Math.min(u.fuel, Math.max(0, E.tankCapacity(u, rulesOf(n)))); u.stage.wateredTrucks = Math.min(u.stage.wateredTrucks || 0, E.truckTotal(u)); }
  /** The trucks a lost point of motorized infantry rode on: its own, or those of the headquarters that carries it. */
  function dropTruck(n, id, k, lines) {
    for (let u = n.units[id]; u && k > 0; u = n.units[u.parent]) { if (u.id !== id && !u.carry) continue; const parts = []; for (const t of E.TRUCKS) { const x = Math.min(k, Math.floor(u.trucks[t])); if (x > 0) { parts.push({ u, t, lost: x }); k -= x; } } if (parts.length) E.loseTrucks(n, parts, lines); }
  }
  const holds = (n, hex, k, lines) => { const p = E.placeOf(n, hex); p.prisoners = (p.prisoners || 0) + k; lines.push(`${fmt(k)} Prisoner Point${k > 1 ? "s" : ""} held at ${hex} (28.1)`); };
  function checkHold(game, hex, from, add, most = 3) {
    if (!validHex(hex)) return add("stop", "Enter the hex where the prisoners are held.");
    const far = Math.min(...from.map((h) => { const d = hexDist(h, hex); return d == null ? 0 : d; })); if (far > most) add("illegal", "New prisoners may be moved up to three hexes.", "28.12");
    if ((placeAt(game, hex).prisoners || 0) >= 40) add("illegal", `${hex} already holds 40 Prisoner Points, the most allowed.`, "28.14");
  }
  const jail = (game, k, men) => (k && (men || rulesOf(game).patrolPow === "all") ? k : 0);
  /** Keep a report. It replaces an older one only for a name that belongs to a single enemy unit; `keep` holds the ids just added. */
  function addSeen(n, x, lines, keep = new Set()) {
    const r = reconRef(n), name = x.name.trim(), same = (s) => s.toLowerCase() === name.toLowerCase(); let old = "";
    if (Object.values(REF.units).filter((u) => u.side !== n.side && same(u.name)).length === 1) r.seen = r.seen.filter((y) => { if (!same(y.name) || keep.has(y.id)) return true; if (y.ref) old = y.ref; lines.push(`Replaces the report of ${y.name} at ${y.hex}, GT ${y.gt}/${y.ops}`); return false; });
    keep.add(n.seq + 1);
    r.seen.push({ id: ++n.seq, hex: x.hex, name, type: x.type, mot: !!x.mot, toe: x.toe === "" || x.toe == null ? null : Number(x.toe), gt: n.gt, ops: n.ops, ...(old ? { ref: old } : {}) });
  }
  const typeName = (k) => (TYPES.find((t) => t[0] === k) || ["", "Other"])[1], seenText = (x) => `${x.name.trim()}: ${typeName(x.type).toLowerCase()}${x.mot ? ", motorized" : ""}${x.toe === "" || x.toe == null ? "" : `, about ${fmt(Number(x.toe))} TOE (${fmt(Math.max(0, x.toe - 2))} to ${fmt(Number(x.toe) + 2)})`}`;

  /* ---------- our patrol ---------- */
  /** o: hex, use{id: points}, bare, shelled, dieS, dieR, dieO, lose{id: points}, seen[], hold, men. */
  function sendPatrol(game, o) {
    const [issues, add] = E.issueList(), rulings = rulesOf(game), hex = normHex(o.hex), list = scouts(game), sent = sentNow(game), each = rulings.patrolLimit === "each";
    const used = list.map((x) => ({ ...x, n: Math.max(0, Math.floor(Number((o.use || {})[x.id]) || 0)) })).filter((x) => x.n > 0), points = sum(used, (x) => x.n), from = {}; for (const x of used) from[x.hex] = (from[x.hex] || 0) + x.n;
    const recce = points > 0 && used.every((x) => x.recce), r = { points, recce, used, from, cost: { ammo: points, fuel: 2 * points } }, P0 = Math.min(3, points);
    if (!validHex(hex)) add("stop", "Enter the enemy hex to patrol.");
    if (!points) add("stop", "Choose who sends Patrol Points.");
    if (barred(game)) add("illegal", { own: "We made an anti-armor or Close Assault attack this stage, so we may not patrol.", any: "There was anti-armor fire or Close Assault this stage, so we may not patrol.", all: "There was combat this stage, so we may not patrol." }[rulings.patrolBar], "16.21");
    if (o.shelled) add("illegal", "A hex that was barraged or bombed this stage may not be patrolled.", "16.21");
    for (const x of used) {
      if (x.n > x.g.toe) add("illegal", `${x.u.name} has only ${fmt(x.g.toe)} TOE of ${x.name}.`, "16.12");
      if (x.u.coh <= -8) add("illegal", `${x.u.name} has Cohesion ${fmt(x.u.coh)}. At \u22128 or worse a unit may not patrol.`, "16.15");
    }
    if (validHex(hex)) {
      if (stormy(game, hex)) add("illegal", `There is a storm at ${hex}.`, "16.17");
      if (noConvoy(unitsAt(game, hex)).length) add("note", `Our own units are recorded at ${hex}. A patrol goes to an enemy-occupied hex.`, "16.22");
      const before = each ? 0 : sent.to[hex] || 0; if (points + before > 3) add("illegal", `At most 3 Patrol Points may go to one hex${before ? `, and ${fmt(before)} went to ${hex} earlier this stage` : ""}.`, "16.14");
    } else if (points > 3) add("illegal", "At most 3 Patrol Points may go to one hex.", "16.14");
    for (const [h, n] of Object.entries(from)) {
      const before = each ? 0 : sent.from[h] || 0, ids = noConvoy(unitsAt(game, h)); if (n + before > 2) add("illegal", `At most 2 points may come from one hex${before ? `, and ${h} sent ${fmt(before)} earlier this stage` : ""}.`, "16.13");
      if (stormy(game, h)) add("illegal", `There is a storm at ${h}.`, "16.17");
      if (validHex(hex)) { const d = hexDist(h, hex); if (d == null) add("note", `${h} is on another map. Check that ${hex} is within five hexes.`, "16.22"); else if (d > 5) add("illegal", `${hex} is ${fmt(d)} hexes from ${h}. Patrols reach five.`, "16.22"); }
      for (const [s, need] of [["ammo", n], ["fuel", 2 * n]]) { const got = have(game, h, s) + sum(ids, (u) => Number(u.cargo[s]) || 0); if (got < need) add("illegal", `${h} needs ${fmt(need)} ${s === "ammo" ? "ammunition" : "fuel"} and has ${fmt(got)}.`, "16.16"); }
    }
    /* the dice, in their order */
    if (points) {
      r.odds = patrolOdds(P0, recce, !!o.bare, rulings);
      if (o.bare) r.gone = [0, 0]; else if (isD6(o.dieS)) r.gone = survive(points, recce, o.dieS, rulings); else add("stop", "Roll for the survival of the patrol.", "16.33");
      if (r.gone) {
        r.lost = r.gone[0] + r.gone[1]; r.net = points - r.lost; r.dead = r.net === 0;
        const pick = Object.fromEntries(used.map((x) => [x.id, Math.min(x.n, Math.max(0, Math.floor(Number((o.lose || {})[x.id]) || 0)))])); r.choose = r.lost > 0 && used.length > 1 && r.lost < points;
        r.lose = r.choose ? pick : Object.fromEntries(used.map((x) => [x.id, r.lost === points ? x.n : r.lost]));
        if (sum(Object.values(r.lose)) !== r.lost) add("stop", `Choose the ${fmt(r.lost)} point${r.lost > 1 ? "s" : ""} the patrol loses.`, "16.33");
        if (r.net > 0) { if (isD6(o.dieR)) r.told = told(Math.min(3, r.net), o.dieR); else add("stop", "Roll for what the patrol learns.", "16.5"); }
        else r.told = 0;
        if (r.told != null) { if (isD6(o.dieO)) r.hit = objective(o.dieO, r.dead); else add("stop", "Roll for losses in the patrolled hex.", "16.34"); }
      }
    }
    r.prisoners = r.hit && o.men !== false ? r.hit[1] : 0;             // from the hex, only infantry (28.11)
    r.hold = normHex(o.hold) || Object.keys(from)[0] || ""; if (r.prisoners) checkHold(game, r.hold, [hex, ...Object.keys(from)].filter(validHex), add);
    const seen = r.told ? (o.seen || []).filter((x) => String(x.name || "").trim()) : [];
    if (r.told && !seen.length) add("note", "Nothing is written down about the units reported.", null);
    if (r.told && r.told !== Infinity && seen.length > r.told) add("cost", `The roll gives ${fmt(r.told)} unit${r.told > 1 ? "s" : ""}, and ${fmt(seen.length)} are written down.`, "16.5");
    return E.action(game, `Patrol to ${hex || "?"}`, issues, (n, lines) => {
      const x = sentNow(n), rec = reconRef(n); rec.sent = { at: x.at, from: { ...x.from }, to: { ...x.to } }; rec.sent.to[hex] = (rec.sent.to[hex] || 0) + points;
      for (const [h, k] of Object.entries(from)) {
        rec.sent.from[h] = (rec.sent.from[h] || 0) + k; const ids = noConvoy(unitsAt(n, h)).map((u) => u.id), a = E.pay(n, h, ids, "ammo", k), f = E.pay(n, h, ids, "fuel", 2 * k);
        lines.push(`${h}: ${fmt(k)} point${k > 1 ? "s" : ""} (${used.filter((y) => y.hex === h).map((y) => `${fmt(y.n)} ${y.name} of ${y.u.name}`).join(", ")}). ${fmt(k - a)} ammunition and ${fmt(2 * k - f)} fuel used${a || f ? `, ${[a ? `${fmt(a)} ammunition` : "", f ? `${fmt(f)} fuel` : ""].filter(Boolean).join(" and ")} short` : ""}`);
      }
      lines.push(o.bare ? "No combat units there, so no survival roll (16.32)" : `Survival: rolled ${o.dieS}${recce ? ", less 1 for Recce" : ""}: ${count(...r.gone)}`);
      for (const y of used) { const k = Math.min(r.lose[y.id] || 0, n.units[y.u.id].groups[y.i].toe); if (!k) continue; dropToe(n, y.u.id, y.i, k, lines, "lost"); if (y.rides && rulings.patrolTruck === "one") dropTruck(n, y.u.id, k, lines); }
      if (r.net > 0) lines.push(`Information: rolled ${o.dieR} with ${fmt(r.net)} point${r.net > 1 ? "s" : ""}: ${r.told === Infinity ? "every unit" : r.told ? `${fmt(r.told)} unit${r.told > 1 ? "s" : ""}` : "nothing"}`); else lines.push("The patrol is wiped out and learns nothing");
      const added = new Set(); for (const y of seen) { lines.push(`Reported: ${seenText(y)}`); addSeen(n, { ...y, hex }, lines, added); }
      lines.push(`Enemy losses: rolled ${o.dieO}: ${count(...r.hit)}`); if (r.prisoners) holds(n, r.hold, r.prisoners, lines);
    }, { r });
  }

  /* ---------- the enemy patrols one of our hexes ---------- */
  /** o: hex, points, recce, shelled, dieS, dieR, dieO, skip{id}, tell{id: reported TOE}, hit, hold, men. */
  function facePatrol(game, o) {
    const [issues, add] = E.issueList(), rulings = rulesOf(game), hex = normHex(o.hex), points = Math.floor(Number(o.points) || 0), r = { points, bare: validHex(hex) && bareHex(game, hex) };
    if (!validHex(hex)) add("stop", "Choose the hex the enemy patrols."); else if (!unitsAt(game, hex).length && !recon(game).dummies.some((d) => d.hex === hex)) add("stop", `Nothing of ours is recorded at ${hex}.`, "16.22");
    if (points < 1) add("stop", "Enter the enemy's Patrol Points."); if (points > 3) add("illegal", "At most 3 Patrol Points may come to one hex.", "16.14");
    if (validHex(hex) && stormy(game, hex)) add("illegal", `There is a storm at ${hex}.`, "16.17"); if (o.shelled) add("illegal", "The enemy barraged or bombed this hex this stage and may not patrol it.", "16.21");
    if (validHex(hex) && points > 0) {
      if (r.bare) r.gone = [0, 0]; else if (isD6(o.dieS)) r.gone = survive(points, !!o.recce, o.dieS, rulings); else add("stop", "Enter the enemy's survival roll.", "16.33");
      if (r.gone) {
        r.net = points - r.gone[0] - r.gone[1]; r.dead = r.net === 0; const { ruled, list } = mayTell(game, hex, o.skip); r.ruled = ruled; r.list = list;
        if (r.net > 0) { if (isD6(o.dieR)) r.told = told(Math.min(3, r.net), o.dieR); else add("stop", "Enter the enemy's roll for information.", "16.5"); } else r.told = 0;
        if (r.told != null) {
          r.most = Math.min(r.told, list.length); r.must = Math.min(r.told, list.filter((x) => !x.dummy).length); r.tell = list.filter((x) => (o.tell || {})[x.id] != null).map((x) => ({ ...x, say: o.tell[x.id] === "" ? NaN : Number(o.tell[x.id]) }));
          if (r.tell.length < r.must || r.tell.length > r.most) add("stop", `Choose ${fmt(r.must)}${r.most > r.must ? ` or, with the Dummy Tanks, ${fmt(r.most)}` : ""} unit${r.most === 1 ? "" : "s"} to report. Chosen: ${fmt(r.tell.length)}.`, "16.52");
          else { const real = r.tell.filter((x) => !x.dummy).length, owed = Math.min(list.filter((x) => !x.dummy).length, r.told - (r.tell.length - real)) - real; if (owed > 0) add("stop", `The roll covers more than the Dummy Tanks. Report ${fmt(owed)} more real unit${owed > 1 ? "s" : ""}.`, "16.5, 16.52"); }
          for (const x of r.tell) if (!(x.say >= 0)) add("stop", `Enter the TOE to report for ${x.name}.`, "16.51"); else if (!x.dummy && Math.abs(x.say - x.toe) > 2) add("illegal", `${x.name} has ${fmt(x.toe)} TOE. Report a figure within 2 of that.`, "16.51");
          if (isD6(o.dieO)) r.hit = objective(o.dieO, r.dead); else add("stop", "Enter the enemy's roll for our losses.", "16.34");
          if (r.hit && r.hit[0] + r.hit[1]) { r.from = mayLose(game, hex); r.pick = r.from.length === 1 ? r.from[0] : r.from.find((x) => x.id === o.hit); if (r.from.length && !r.pick) add("stop", "Choose the point we lose.", "16.34"); }
        }
      }
    }
    r.prisoners = r.gone ? jail(game, r.gone[1], o.men !== false) : 0; r.hold = normHex(o.hold) || hex; if (r.prisoners) checkHold(game, r.hold, [hex].filter(validHex), add);
    return E.action(game, `Enemy patrol at ${hex || "?"}`, issues, (n, lines) => {
      lines.push(`${fmt(points)} Patrol Point${points > 1 ? "s" : ""}${o.recce ? ", all Recce" : ""}. ${r.bare ? "We have no combat units there, so no survival roll (16.32)" : `Survival: rolled ${o.dieS}: ${count(...r.gone)}`}`);
      if (r.prisoners) holds(n, r.hold, r.prisoners, lines);
      if (r.net > 0) lines.push(`Information: rolled ${o.dieR}: ${r.told === Infinity ? "every unit" : r.told ? `${fmt(r.told)} unit${r.told > 1 ? "s" : ""}` : "nothing"}`); else lines.push("The patrol was wiped out and learned nothing");
      for (const x of r.tell) lines.push(`We reported ${x.name}: ${typeName(x.type).toLowerCase()}${x.mot ? ", motorized" : ""}, ${fmt(x.say)} TOE${x.dummy ? " (Dummy Tanks)" : ` (true: ${fmt(x.toe)})`}`);
      lines.push(`Our losses: rolled ${o.dieO}: ${count(...r.hit)}`); if (!r.pick) return;
      if (r.pick.truck) { const u = n.units[r.pick.u.id]; E.loseTrucks(n, [{ u, t: r.pick.truck, lost: 1 }], lines); } else dropToe(n, r.pick.u.id, r.pick.i, 1, lines, "lost", r.hit[0] > 0);
    }, { r });
  }

  /* ---------- what is known of the enemy ---------- */
  function noteEnemy(game, x) {
    const [issues, add] = E.issueList(), hex = normHex(x.hex), name = String(x.name || "").trim(); if (!validHex(hex)) add("stop", "Enter the hex where it was seen."); if (!name) add("stop", "Enter the name of the unit, or what it looks like.");
    return E.action(game, `Seen at ${hex}: ${name}`, issues, (n, lines) => { lines.push(seenText({ ...x, name })); addSeen(n, { ...x, hex }, lines); });
  }
  function forget(game, id) { const x = recon(game).seen.find((y) => y.id === Number(id)), [issues, add] = E.issueList(); if (!x) add("stop", "That report is already gone."); return E.action(game, `Report removed: ${x ? x.name : ""}`, issues, (n) => { const r = reconRef(n); r.seen = r.seen.filter((y) => y.id !== Number(id)); }); }
  /** The enemy unit with this name in the unit lists, for its type. */
  const enemyNamed = (game, name) => { const s = String(name || "").trim().toLowerCase(), u = s && Object.values(REF.units).find((v) => v.side !== game.side && v.name.toLowerCase() === s); if (!u) return null; const m = E.makeUnit(Object.keys(REF.units).find((k) => REF.units[k] === u), "x"); return { type: typeOf(m), mot: !["foot", "camel"].includes(m.mob) }; };

  /* ---------- Dummy Tanks (16.4) ---------- */
  function placeDummy(game, o) {
    const [issues, add] = E.issueList(), hex = normHex(o.hex), d = recon(game).dummies, name = String(o.name || "").trim() || `Dummy Tank Battalion ${[1, 2, 3, 4].find((i) => !d.some((x) => x.name === `Dummy Tank Battalion ${i}`)) || d.length + 1}`;
    if (!validHex(hex)) add("stop", "Enter the hex.");
    else {
      const units = noConvoy(unitsAt(game, hex)), got = have(game, hex, "stores") + sum(units, (u) => Number(u.cargo.stores) || 0);
      if (got < 10) add("illegal", `Dummy Tanks take 10 stores in the hex. ${hex} has ${fmt(got)}.`, "16.42");
      if (d.some((x) => x.hex === hex)) add("illegal", "There is already one in this hex.", "16.43");
      if (game.side === "ax" && !units.some((u) => u.nat === "German")) add("illegal", "Only German formations may use Dummy Tanks.", "16.43"); else if (!units.some((u) => E.isCombat(u))) add("note", "Dummy Tanks alone in a hex are worthless.", "16.45");
    }
    if (d.length >= 3) add("illegal", "At most three may exist at a time.", "16.43");
    return E.action(game, `Dummy Tanks at ${hex}`, issues, (n, lines) => { const short = E.pay(n, hex, noConvoy(unitsAt(n, hex)).map((u) => u.id), "stores", 10); reconRef(n).dummies.push({ id: ++n.seq, hex, name }); lines.push(`${name}. ${fmt(10 - short)} stores used`); });
  }
  function dropDummy(game, id) { const x = recon(game).dummies.find((d) => d.id === Number(id)), [issues, add] = E.issueList(); if (!x) add("stop", "It is already gone."); return E.action(game, `Dummy Tanks removed${x ? ` at ${x.hex}` : ""}`, issues, (n) => { const r = reconRef(n); r.dummies = r.dummies.filter((d) => d.id !== Number(id)); }); }
  /** A fight in these hexes ends the pretence (16.46). */
  function exposeDummies(n, hexes, lines) { if (!recon(n).dummies.length) return; const r = reconRef(n); r.dummies = r.dummies.filter((d) => { if (!hexes.includes(d.hex)) return true; lines.push(`${d.name} at ${d.hex} is eliminated (16.46)`); return false; }); }

  Object.assign(E, { checkHold, holdPrisoners: holds, dropToe, dropTruck, trimTrucks, PATROL_TYPES: TYPES, recon, hexDist, scouts, patrolOdds, sendPatrol, facePatrol, mayTell, mayLose, bareHex, markFight, patrolBarred: barred, sentNow, noteEnemy, forgetEnemy: forget, enemyNamed, patrolType: typeName, placeDummy, dropDummy, exposeDummies });
})(typeof window !== "undefined" ? window : globalThis);
