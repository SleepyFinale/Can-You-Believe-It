/* Rules engine: pure functions, no screen code.
 * Numbers in brackets are case numbers in the July 2021 rulebooks.
 * CP can be quarters, which binary fractions hold exactly, so plain numbers are safe. */
(function (root) {
  "use strict";
  const REF = root.CNA_REF;
  const TRUCKS = ["light", "medium", "heavy"];
  const SUPPLIES = ["ammo", "fuel", "stores", "water"];
  const ROLLS = [];
  for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) ROLLS.push(10 * a + b);

  /* ---------- house rulings: where the rules are silent or disagree ---------- */
  const RULINGS = [
    { key: "cpCap", title: "150% limit for units on foot", cases: "8.17",
      why: "The rule limits CP spent \"during their portion\" of the stage. It does not say whether CP already spent in the enemy's half count.",
      options: [["own", "Count only CP spent in the unit's own half"], ["all", "Count all CP spent this stage"]] },
    { key: "fuelRound", title: "Fuel for part of 5 CP", cases: "49.13, 49.19",
      why: "The rule charges each 5 CP \"or fraction\". The 1979 chart instead prorates 1 to 4 CP.",
      options: [["up", "Round up to the next 5 CP, each Movement Segment"], ["prorate", "Prorate, as the 1979 chart does"]] },
    { key: "fuelUnrated", title: "Vehicles with no printed fuel rate", cases: "49.12, 49.13",
      why: "Engineers, some headquarters and a few motorized companies move by vehicle, but no chart gives them a fuel rate.",
      options: [["1", "1 per TOE point, like trucks and recce"], ["0", "They use no fuel"]] },
    { key: "mine", title: "Enemy minefield with Engineers", cases: "6.3, 23.21, 26.24",
      why: "Three rules give three costs. All are on top of the terrain cost.",
      options: [["chart", "+2 on foot, +4 motorized (chart 6.3)"], ["four", "+4 for everyone (26.24)"]] },
    { key: "formation", title: "Terrain cost for a mixed formation", cases: "6.15, 8.31",
      why: "The rules set a formation's CPA by its slowest unit, but not which terrain column applies when some units walk and some ride.",
      options: [["highest", "The dearer of the two costs, hex by hex"], ["foot", "The non-motorized column"]] },
    { key: "track", title: "Cost of a track hex", cases: "8.37, 8.46",
      why: "The 2021 correction halves the terrain cost. Case 8.46 still says 1 CP.",
      options: [["half", "Half the terrain cost"], ["one", "1 CP"]] },
    { key: "storm", title: "What a sandstorm doubles", cases: "29.44",
      why: "The rule doubles costs \"for hexes\" and does not mention hexsides.",
      options: [["all", "Hex and hexside costs"], ["hex", "Hex costs only"]] },
    { key: "hqWater", title: "Water for headquarters and Engineers without weapons", cases: "52.41, 52.42",
      why: "They are neither infantry battalions nor vehicle TOE points.",
      options: [["none", "None"], ["one", "1 per unit when it moves"]] },
  ];
  const defaultRulings = () => Object.fromEntries(RULINGS.map((r) => [r.key, r.options[0][0]]));

  /* ---------- small helpers ---------- */
  const sum = (list, f) => list.reduce((t, x) => t + (f ? f(x) : x), 0);
  const fmt = (n) => {
    if (n == null) return "?";
    const r = Math.round(n * 100) / 100;
    return String(Object.is(r, -0) ? 0 : r).replace("-", "\u2212");
  };
  const emptyStage = () => ({ own: 0, enemy: 0, bp: 0, bpLight: 0, cols: {}, watered: false, wateredTrucks: 0, rode: 0, rodeEnemy: 0, moved: false, contact: "none" });
  const emptyFlags = () => ({ release: "none", halfRations: false, noWater: false, noPasta: false, pinned: false, working: false, rail: false });
  const truckTotal = (u) => sum(TRUCKS, (t) => u.trucks[t] || 0);
  const normHex = (h) => String(h || "").trim().toUpperCase().replace(/\s+/g, "");
  const validHex = (h) => /^[A-E]\d{4}$/.test(normHex(h));
  // A hex where two maps overlap has two names (4.1). They are kept as typed, not merged.

  function makeUnit(key, id) {
    const r = REF.units[key];
    const code = r.code ? REF.codes[r.code] : null;
    const u = {
      id, ref: key, name: r.name, side: r.side, nat: r.nat, code: r.code, cls: code ? code.cls : r.cls || (r.hq ? "hq" : r.eng ? "engineer" : "infantry"),
      hq: r.hq, eng: r.eng || (code && code.cls === "engineer") || false, morale: r.morale, max: r.max,
      mob: code ? code.mob : r.mob || "foot", sp: r.sp == null ? 1 : r.sp, spGuess: r.spDerived || r.sp == null,
      cpaSet: null, groups: r.groups.map((g) => ({ w: g.w, toe: g.toe })), gap: !!r.gap,
      hex: "", parent: null, trucks: { light: 0, medium: 0, heavy: 0 }, cargo: { ammo: 0, fuel: 0, stores: 0, water: 0 },
      coh: 0, fuel: 0, note: "", stage: emptyStage(), flags: emptyFlags(),
    };
    return u;
  }

  /** The headquarters a unit is assigned to on a date (the 5th Light became the 21st Panzer in GT 58/2). */
  function parentRef(ref, gt, ops) {
    const r = REF.units[ref] || {};
    return r.parentEarly && (gt < 58 || (gt === 58 && ops < 2)) ? r.parentEarly : r.parent || null;
  }

  /* ---------- game-turn helpers ---------- */
  const seasonOf = (gt) => (REF.seasons.find((s) => s.gts.some(([a, b]) => gt >= a && gt <= b)) || {}).season || null;
  const dateOf = (gt) => REF.turns[gt] || `GT ${gt}`;
  function weatherAt(game, hex) {
    const w = game.weather;
    if (w.kind !== "sandstorm" && w.kind !== "rainstorm") return w.kind;      // hot and normal cover every map
    return w.maps.includes(normHex(hex)[0]) ? w.kind : "normal";
  }

  /* ---------- unit profile ---------- */
  const codeOf = (u) => (u.code ? REF.codes[u.code] : null);
  const toeOf = (u) => sum(u.groups, (g) => g.toe);
  const ownToe = (u) => sum(u.groups.filter((g) => !g.w), (g) => g.toe);
  const barOf = (w, gt) => (gt < 31 && w.barEarly != null ? w.barEarly : w.bar);

  /** Is a unit on foot (or with sited "0+" guns) fully carried by its trucks? (6.17, 8.92) */
  function motorizing(u) {
    const zero = sum(u.groups.filter((g) => g.w && REF.weapons[g.w].zeroPlus), (g) => g.toe);
    if (zero) {
      const have = (u.trucks.medium || 0) + (u.trucks.heavy || 0);
      return { applies: true, need: zero, have, ok: have >= zero, cpa: 15, what: "Medium or Heavy Truck Points" };
    }
    if (u.mob !== "foot") return { applies: false, ok: false, need: 0, have: 0 };
    const need = ownToe(u);
    const have = sum(TRUCKS, (t) => (u.trucks[t] || 0) * REF.trucks[t].inf);
    const used = TRUCKS.filter((t) => u.trucks[t] > 0);
    // With more trucks than needed, drop the slower ones first when the light trucks alone suffice.
    const lightOnly = (u.trucks.light || 0) * REF.trucks.light.inf >= need && need > 0;
    const cpa = lightOnly ? REF.trucks.light.cpaInf : used.length ? Math.min(...used.map((t) => REF.trucks[t].cpaInf)) : null;
    return { applies: true, need, have, ok: need > 0 && have >= need, cpa, what: "carrying capacity" };
  }

  function profile(u) {
    const code = codeOf(u), mot = motorizing(u), weaponGroups = u.groups.filter((g) => g.w && g.toe > 0);
    let base, why;
    if (u.cpaSet != null) { base = u.cpaSet; why = "set by hand"; }
    else if (!code && u.cls === "tank" && weaponGroups.length) {
      const w = weaponGroups.map((g) => REF.weapons[g.w]).reduce((a, b) => (b.cpa < a.cpa ? b : a));
      base = w.cpa; why = `slowest weapon, ${w.name} (4.46)`;
    }
    else if (!code) { base = null; why = "no unit code"; }
    else {
      base = code.cpa; why = `unit code ${u.code.split(":")[1]}`;
      if (weaponGroups.length && !code.fixedCpa && base !== 0) {
        const slow = weaponGroups.reduce((a, g) => (REF.weapons[g.w].cpa < REF.weapons[a.w].cpa ? g : a));
        const w = REF.weapons[slow.w];
        const lower = u.hq || u.mob === "foot" ? Math.min(base, w.cpa) : w.cpa;
        if (lower !== base) { base = lower; why = `slowest weapon, ${w.name} (4.46)`; }
      }
    }
    const motorized = mot.applies ? mot.ok : u.mob !== "foot" && u.mob !== "camel";
    let cpa = base;
    if (mot.applies && mot.ok && u.cpaSet == null) { cpa = mot.cpa; why = "carried by its trucks (8.92)"; }
    const vehicles = u.mob === "motorized" || weaponGroups.length > 0 || truckTotal(u) > 0;
    return { cpa, base, why, motorized, motorizing: mot, vehicles,
      immobile: cpa === 0, foot: !motorized, code };
  }

  /* ---------- organization ---------- */
  const childrenOf = (game, id) => Object.values(game.units).filter((u) => u.parent === id);
  function membersOf(game, id) {
    const out = [game.units[id]];
    for (const c of childrenOf(game, id)) out.push(...membersOf(game, c.id));
    return out;
  }
  const topOf = (game, u) => { while (u.parent && game.units[u.parent]) u = game.units[u.parent]; return u; };
  const isCombat = (u) => !["hq", "engineer"].includes(u.cls);
  /** Stacking Points a counter takes: a bare HQ is 0 (3.33). Shells (9.26) are not worked out. */
  const spOf = (game, u) => (u.hq && !membersOf(game, u.id).some(isCombat) ? 0 : u.sp);

  /** Is this unit an infantry-type unit now riding on trucks? */
  const rides = (m) => m.u.mob === "foot" && m.p.motorized;

  /** Trucks held by a headquarters may carry its battalions without being split up (8.95, 8.96). */
  function poolTrucks(game, members) {
    const load = (list) => sum(list, (m) => sum(TRUCKS, (t) => (m.u.trucks[t] || 0) * REF.trucks[t].inf));
    const onFoot = new Set(members.filter((m) => m.u.mob === "foot" && m.p.foot && ownToe(m.u) && !m.u.groups.some((g) => g.w && REF.weapons[g.w].zeroPlus)));
    for (const h of [...members].reverse()) {                             // lowest headquarters first
      if (!h.u.hq || !h.u.carry) continue;
      const under = new Set(membersOf(game, h.u.id).map((u) => u.id)), below = members.filter((m) => under.has(m.u.id));
      const walkers = below.filter((m) => m !== h && onFoot.has(m)), carriers = below.filter((m) => m.u.hq && m.u.carry);
      const from = [...new Set([...carriers, ...walkers])], need = sum(walkers, (m) => ownToe(m.u)), have = load(from);
      h.pool = { need, have };
      if (!need || have < need) continue;
      for (const c of carriers) if (c !== h) c.pool = null;
      const cpa = Math.min(...TRUCKS.filter((t) => from.some((m) => m.u.trucks[t] > 0)).map((t) => REF.trucks[t].cpaInf));
      for (const m of walkers) m.p = { ...m.p, cpa: m.u.cpaSet != null ? m.p.cpa : cpa, why: `carried by the trucks of ${h.u.name} (8.96)`, motorized: true, foot: false };
    }
    return members;
  }

  function formation(game, ids) {
    const members = poolTrucks(game, ids.flatMap((id) => membersOf(game, id)).map((u) => ({ u, p: profile(u) })));
    const known = members.filter((m) => m.p.cpa != null);
    const slow = known.length ? known.reduce((a, m) => (m.p.cpa < a.p.cpa ? m : a)) : null;
    return { members, cpa: slow ? slow.p.cpa : null, slow, anyFoot: members.some((m) => m.p.foot), anyMot: members.some((m) => !m.p.foot) };
  }

  /** One unit and all attached to it, where they stand: trucks of a higher headquarters still count. */
  function inPlace(game, id) {
    const own = new Set(membersOf(game, id).map((u) => u.id));
    return formation(game, [topOf(game, game.units[id]).id]).members.filter((m) => own.has(m.u.id));
  }

  /* ---------- one step of a route ---------- */
  const PASS_SALT = (m) => m.u.mob !== "motorized" || m.u.cls === "recce";

  function stepCost(step, ctx) {
    const { rulings, form, weather } = ctx;
    const T = REF.terrain[step.terrain], sides = (step.sides || []).map((s) => ({ id: s, ...REF.terrain[s] }));
    const lines = [], bad = [], unknown = [];
    const rain = weather === "rainstorm", storm = weather === "sandstorm" && step.terrain !== "delta";
    const road = step.path === "road", track = step.path === "track", rail = step.path === "rail";
    const asTrack = track || (road && rain);
    const vehicles = form.members.filter((m) => m.p.vehicles);
    const has = (id) => sides.some((s) => s.id === id);

    // Prohibitions
    if (vehicles.length) {
      if (has("up_escarpment")) bad.push(["No vehicle may move up an escarpment", "8.42"]);
      if (has("down_escarpment") && !track && !road) bad.push(["Vehicles go down an escarpment only by track", "8.42"]);
      if (has("major_river") && !road && !rail) bad.push(["Vehicles cross a major river only by road or railroad", "8.37 note 11"]);
      const offPath = !road && !track;
      if (offPath && (step.terrain === "salt_marsh" || ctx.prevTerrain === "salt_marsh")) {
        const stuck = vehicles.filter((m) => !PASS_SALT(m) || (m.u.trucks.medium || 0) + (m.u.trucks.heavy || 0) > 0
          || m.u.groups.some((g) => g.w && REF.weapons[g.w].cat !== "recce"));
        if (stuck.length) bad.push([`Only light trucks, recce and motorcycles may cross salt marsh off a road or track: ${names(stuck)}`, "8.44"]);
      }
      if (step.terrain === "desert") {
        const stuck = form.members.filter((m) => (m.u.trucks.light || 0) > 0 || m.u.mob === "motorcycle");
        if (stuck.length) bad.push([`Light trucks and motorcycles may never enter desert: ${names(stuck)}`, "8.45"]);
      }
      if (rain && !road && !rail && (step.terrain === "delta" || ctx.prevTerrain === "delta")) bad.push(["In a rainstorm vehicles cross delta only by road or railroad", "29.58"]);
    } else if (step.terrain === "desert" && form.members.some((m) => m.u.mob === "motorcycle")) {
      bad.push(["Motorcycles may never enter desert", "8.45"]);
    }
    if (rain && has("wadi") && !road && !rail) bad.push(["In a rainstorm a wadi can be crossed only by road or railroad", "8.41"]);
    if (rain && (has("minor_river") || has("major_river")) && !road && !rail) bad.push(["In a rainstorm a river can be crossed only by road or railroad", "29.57"]);
    if (step.terrain === "swamp" && !road && !rail) bad.push(["Swamp can be entered only by road or railroad", "8.37"]);

    // CP for one mobility column
    const cpFor = (col) => {
      const vehicle = col === "mot";
      let hex = T[col], side = 0, extra = 0, note = [];
      if (hex == null && !(road && !rain)) { unknown.push("The charts print no cost for swamp here. Use the extra CP field."); hex = 0; }
      for (const s of sides) {
        if (vehicle && s.id === "down_escarpment") { extra += s.mot; note.push("escarpment +8, never halved"); continue; }
        if (s.id === "major_river" && (road || rail) && (vehicle || !rain)) continue;
        if (s.id === "wadi" && rain && (road || rail)) { extra += 2; note.push("wadi in rain +2"); continue; }
        side += s[col] == null ? 0 : s[col];
      }
      let cost;
      if (road && !rain) { cost = REF_ROAD[col]; note.unshift("road"); hex = cost; side = 0; }
      else if (asTrack) {
        if (rulings.track === "one") { hex = 1; side = 0; } else { hex /= 2; side /= 2; }
        cost = hex + side; note.unshift(road ? "road in rain counts as track" : "track");
      } else cost = hex + side;
      if (storm) {
        cost = rulings.storm === "all" ? (cost + extra) * 2 : hex * 2 + side + extra; extra = 0;
        note.push("sandstorm doubles");
      }
      let mine = 0;
      if (step.mine === "friendly") mine = ctx.engineer ? 0 : vehicle ? 4 : 1;
      if (step.mine === "enemy") {
        if (ctx.engineer) mine = rulings.mine === "four" ? 4 : vehicle ? 4 : 2;
        else mine = vehicle ? form.cpa || 0 : 4;
      }
      if (mine) note.push(`minefield +${fmt(mine)}`);
      return { cost: cost + extra + mine, note };
    };
    const foot = form.anyFoot ? cpFor("foot") : null, mot = form.anyMot ? cpFor("mot") : null;
    let pick = foot || mot;
    if (foot && mot) pick = rulings.formation === "foot" ? foot : mot.cost > foot.cost ? mot : foot;

    // Breakdown Points (21.2)
    let bp = 0, bpLight = 0;
    const sideBp = sum(sides, (s) => (s.id === "down_escarpment" || (s.id === "major_river" && (road || rail)) ? 0 : s.bp || 0));
    if (road && !rain) bp = 0.5;
    else if (road && rain && has("wadi")) bp = 0.5;                       // 8.41 is the specific case
    else bp = ((T.bp || 0) + sideBp) * (asTrack ? 0.5 : 1);
    if (has("down_escarpment")) bp += 6;
    if (step.mine === "enemy") bp += 2;
    bpLight = bp + (road ? 0 : 1 + sides.length);

    lines.push(...pick.note);
    return { cp: pick.cost, bp, bpLight, notes: lines, bad, unknown: [...new Set(unknown)], storm };
  }
  const REF_ROAD = { foot: 1, mot: 0.5 };
  const names = (ms) => {
    const n = [...new Set(ms.map((m) => m.u.name))];
    return n.length > 3 ? `${n.slice(0, 3).join(", ")} and ${n.length - 3} more` : n.join(", ");
  };

  /* ---------- Cohesion ---------- */
  function dpFor(cpa, before, cost) { return cpa == null ? 0 : Math.max(0, before + cost - cpa) - Math.max(0, before - cpa); }
  function crossed(u, from, to) {
    return REF.cohesion.filter((t) => from > t.at && to <= t.at && !(t.at === -10 && u.nat !== "Italian"));
  }
  const restsNeeded = (coh) => (coh < 0 ? Math.ceil(-coh / 5) : 0);

  const pastaBroken = (u) => u.flags.noPasta && u.nat === "Italian" && u.coh <= -10 && isCombat(u);

  /** The most CP a unit may choose to spend, with the reason. null = no limit. */
  function ceilingFor(u, p, cpa, rulings) {
    const s = u.stage, spent = s.own + s.enemy, out = [], rode = Math.min(s.rode || 0, s.own), rodeEnemy = Math.min(s.rodeEnemy || 0, s.enemy);
    // 21.45: CP spent riding count against the walking allowance, but never for more than the CPA on foot.
    const walked = (all, rode) => all - rode + Math.min(rode, p.base);
    const add = (total, counted, why) => out.push({ total, left: Math.max(0, total - counted), why });
    if (u.coh <= -26) add(0, 0, "Cohesion \u221226 or worse: may not move (6.26)");
    if (p.immobile) add(0, 0, "CPA 0: cannot move (6.11)");
    if (pastaBroken(u)) add(0, 0, "No Pasta Point at Cohesion \u221210 or worse: counts as \u221226, may not move (52.6)");
    if (u.flags.working) add(0, 0, "Building or training: may not move (17.33, 24.12)");
    if (u.flags.noWater && p.vehicles) add(0, 0, "Vehicles without water may not move (52.51)");
    if (p.foot && p.base != null && p.base <= 10) {
      add(Math.floor(p.base * 1.5), rulings.cpCap === "all" ? walked(spent, rode + rodeEnemy) : walked(s.own, rode), "On foot: 150% of CPA in its own half (8.17)");
    }
    if (cpa != null) {
      if (u.flags.release === "I") add(cpa, spent, "Released from Reserve I: CPA only (18.23)");
      if (u.flags.release === "II") add(Math.floor(cpa / 2), spent, "Released from Reserve II: half CPA (18.24)");
      if (u.flags.pinned) add(Math.floor(cpa / 2), spent, "Pinned by bombing: half CPA (41.91)");
      if (u.flags.halfRations) add(cpa, spent, "Half rations: CPA only (51.23)");
      if (u.flags.noWater) add(cpa, spent, "No water: CPA only (52.52)");
      if (u.flags.noPasta) add(cpa, spent, "No Pasta Point: CPA only this Game-Turn (52.6)");
    }
    return out.length ? out.reduce((a, b) => (b.left < a.left ? b : a)) : null;
  }

  /* ---------- fuel and water ---------- */
  /** Fuel used per 5 CP by one unit, by type. */
  function fuelRates(u, rulings) {
    const out = [], code = codeOf(u), paren = u.hq && code && code.paren;
    for (const g of u.groups) {
      if (!g.toe || paren) continue;                                       // 49.12: HQ points in parentheses burn none
      if (g.w) out.push({ label: REF.weapons[g.w].name, toe: g.toe, rate: REF.weapons[g.w].fuel });
      else if (u.mob === "motorized") {
        const rated = u.cls === "recce";
        out.push({ label: rated ? "Recce" : u.name, toe: g.toe, rate: rated ? 1 : Number(rulings.fuelUnrated), assumed: !rated });
      }
    }
    for (const t of TRUCKS) if (u.trucks[t]) out.push({ label: `${t[0].toUpperCase()}${t.slice(1)} trucks`, toe: u.trucks[t], rate: REF.trucks[t].fuel, truck: true });
    return out;
  }
  const perFive = (rates) => sum(rates, (r) => r.toe * r.rate);
  const fuelFor = (rate, cp, rulings) => (rulings.fuelRound === "prorate" ? rate * cp / 5 : rate * Math.ceil(cp / 5));
  /** Fuel the unit's own tanks can hold (49.14). Truck tanks use the printed chart value. */
  function tankCapacity(u, rulings) {
    const code = codeOf(u);
    let cap = 0;
    for (const g of u.groups) {
      if (u.hq && code && code.paren) continue;
      if (g.w) cap += g.toe * REF.weapons[g.w].fuel * REF.weapons[g.w].cpa / 5;
      else if (u.mob === "motorized" && code) cap += g.toe * (u.cls === "recce" ? 1 : Number(rulings.fuelUnrated)) * code.cpa / 5;
    }
    for (const t of TRUCKS) cap += (u.trucks[t] || 0) * REF.trucks[t].tank;
    return cap;
  }

  /** Units that walk or ride animals draw water by the battalion, not by the point (52.41, 52.52). */
  const walks = (u) => u.cls === "infantry" || (u.cls === "recce" && (u.mob === "foot" || u.mob === "camel"));

  /** Water one unit still needs this stage if it now uses CP (52.4). */
  function waterFor(u, hot, rulings) {
    const out = [], k = hot ? 2 : 1;
    if (u.flags.noWater) return out;
    if (!u.stage.watered) {
      if (walks(u)) out.push({ label: "Infantry unit", n: k });
      const vehicles = sum(u.groups.filter((g) => g.w), (g) => g.toe) + (u.cls === "recce" && !walks(u) ? ownToe(u) : 0);
      if (vehicles) out.push({ label: "Vehicles and guns", n: vehicles * k });
      if (!out.length && rulings.hqWater === "one") out.push({ label: u.hq ? "Headquarters" : "Engineers", n: k });
    }
    const newTrucks = Math.max(0, truckTotal(u) - (u.stage.wateredTrucks || 0));
    if (newTrucks) out.push({ label: "Trucks", n: newTrucks * k });
    return out;
  }

  /* ---------- breakdown ---------- */
  function columnFor(bp, shift) {
    const n = Math.ceil(bp);
    if (n <= 3) return { base: 0, col: 0 };                                // 21.27
    const base = REF.breakdown.findIndex((c) => n >= c.min && (c.max == null || n <= c.max));
    return { base, col: Math.max(0, Math.min(REF.breakdown.length - 1, base + shift)) };
  }
  function percentFor(col, roll) {
    const hit = REF.breakdown[col].results.find(([a, b]) => roll >= a && roll <= b);
    return hit ? hit[2] : 0;
  }
  function lossFor(size, pct) {
    if (!pct || !size || (size === 1 && pct === 10)) return 0;             // 21.35
    return pct === 33 ? Math.ceil(size / 3) : Math.ceil(size * pct / 100);
  }
  function odds(size, col) {
    const losses = ROLLS.map((r) => lossFor(size, percentFor(col, r)));
    return { none: losses.filter((x) => !x).length, expected: sum(losses) / 36, worst: Math.max(...losses) };
  }

  /** Groups that roll together after this move (21.28, 21.29). */
  function breakdownGroups(members, add, opts) {
    const groups = new Map();
    const put = (u, cat, label, bar, bp, size, where) => {
      if (!size) return;
      const shift = bar + (opts.hot ? 1 : 0) + (opts.storm(u) ? 1 : 0), c = columnFor(bp, shift);
      const last = u.stage.cols[cat] || 0;
      const key = `${cat}|${c.col}|${c.col > last}`;
      if (!groups.has(key)) groups.set(key, { key, cat, label, bar, shift, bp: Math.ceil(bp), base: c.base, col: c.col, due: c.col > 0 && c.col > last, already: c.col > 0 && c.col <= last, size: 0, parts: [] });
      const g = groups.get(key);
      g.size += size; g.bp = Math.max(g.bp, Math.ceil(bp));
      g.parts.push({ id: u.id, unit: u.name, size, ...where });
    };
    for (const { u } of members) {
      const bp = u.stage.bp + add.bp, bpL = u.stage.bpLight + add.bpLight;
      for (const t of TRUCKS) put(u, t === "light" ? "truckLight" : "truck", t === "light" ? "Light trucks" : "Medium and heavy trucks", REF.trucks[t].bar, t === "light" ? bpL : bp, u.trucks[t] || 0, { truck: t, what: `${t} trucks` });
      if (u.hq) continue;                                                  // 21.11 addition
      u.groups.forEach((g, i) => {
        const w = g.w ? REF.weapons[g.w] : null, code = codeOf(u);
        if (w && w.cat === "recce") put(u, "recce", "Recce and armored cars", -1, bp, g.toe, { group: i, what: w.name });
        else if (w && w.sp) { const bar = barOf(w, opts.gt); put(u, `armor${bar}`, `Tanks and SP guns, rating ${ratingName(bar)}`, bar, bp, g.toe, { group: i, what: w.name }); }
        else if (!w && u.cls === "recce" && code && code.armored) put(u, "recce", "Recce and armored cars", -1, bp, g.toe, { group: i, what: "Recce" });
      });
    }
    return [...groups.values()].map((g) => ({ ...g, column: REF.breakdown[g.col].label, odds: odds(g.size, g.col) }));
  }
  const ratingName = (b) => (b === 0 ? "0" : b > 0 ? `${b}R` : `${-b}L`);

  /** Spread a loss as evenly as possible over the parts of a group (21.36). */
  function spreadLoss(parts, loss) {
    const total = sum(parts, (p) => p.size);
    if (!total || !loss) return parts.map(() => 0);
    const exact = parts.map((p) => p.size * loss / total), out = exact.map(Math.floor);
    let left = loss - sum(out);
    const order = exact.map((x, i) => [x - out[i], parts[i].size, i]).sort((a, b) => b[0] - a[0] || b[1] - a[1] || a[2] - b[2]);
    for (const [, , i] of order) if (left > 0 && out[i] < parts[i].size) { out[i]++; left--; }
    return out;
  }

  /* ---------- drawing supply ---------- */
  /** Pay `needs` ([{id, n}]) from hex stock, truck cargo and (fuel only) each unit's own tanks. */
  function draw(needs, pools, order) {
    const left = { ...pools, tanks: { ...(pools.tanks || {}) } }, used = { hex: 0, cargo: 0, tanks: {} };
    const shortBy = {};
    let short = 0;
    const pay = (n, amount, from) => {
      let want = amount;
      for (const src of from) {
        if (src === "tanks") {
          const x = Math.min(want, left.tanks[n.id] || 0);
          left.tanks[n.id] = (left.tanks[n.id] || 0) - x; used.tanks[n.id] = (used.tanks[n.id] || 0) + x; want -= x;
        } else { const x = Math.min(want, left[src] || 0); left[src] -= x; used[src] += x; want -= x; }
      }
      if (want > 0) { short += want; shortBy[n.id] = (shortBy[n.id] || 0) + want; }
    };
    // Shared fuel goes first to units whose own tanks cannot cover the move.
    const shared = order.filter((s) => s !== "tanks"), split = order.includes("tanks") && order[0] !== "tanks";
    const lack = needs.map((n) => (split ? Math.max(0, n.n - (left.tanks[n.id] || 0)) : 0));
    needs.forEach((n, i) => { if (lack[i]) pay(n, lack[i], shared); });
    needs.forEach((n, i) => { if (n.n > lack[i]) pay(n, n.n - lack[i], order); });
    return { short, shortBy, used, left };
  }

  /* ---------- the move planner ---------- */
  const newStep = () => ({ hex: "", n: 1, terrain: "clear", path: "none", sides: [], mine: "none", zoc: false, friend: false, onRoad: 0 });
  const newPlan = (ids) => ({ ids, half: "own", breakOff: "none", startTerrain: "clear", nearEnemy: false, steps: [newStep()], extraCp: 0, fuelOrder: "hex", water: true, override: "" });

  function planMove(game, plan) {
    const rulings = { ...defaultRulings(), ...game.rulings };
    const issues = [], add = (level, text, cite) => { if (!issues.some((i) => i.text === text)) issues.push({ level, text, cite }); };
    const ids = plan.ids.filter((id) => game.units[id]);
    // Moving an HQ moves everything attached, so drop ids already covered by a chosen parent.
    const tops = ids.filter((id) => { let p = game.units[id].parent; while (p) { if (ids.includes(p)) return false; p = (game.units[p] || {}).parent; } return true; });
    if (!tops.length) return null;
    const form = formation(game, tops), start = normHex(topOf(game, game.units[tops[0]]).hex);
    // A stack is one or more formations. Each pays its own terrain costs and answers to its own CPA (6.13, 6.15, 6.21).
    const parts = tops.map((id) => ({ id, name: game.units[id].name, form: formation(game, [id]), cp: 0, stormCp: 0 }));
    const partOf = new Map(parts.flatMap((x) => x.form.members.map((m) => [m.u.id, x])));
    const hot = game.weather.kind === "hot";
    // 26.24: Engineer units, and Commonwealth headquarters with Engineers. Axis headquarters do not count.
    const engineer = form.members.some((m) => m.u.cls === "engineer" || (m.u.eng && m.u.side === "cw"));

    for (const id of tops) if (game.units[id].parent) add("illegal", `${game.units[id].name} is attached to ${game.units[game.units[id].parent].name}. Detach it first (1 CP to each).`, "19.43");
    if (tops.some((id) => normHex(topOf(game, game.units[id]).hex) !== start)) add("illegal", "These units are in different hexes. A stack must start together.", "8.1");
    for (const m of form.members) {
      if (m.p.cpa == null) add("unknown", `${m.u.name} has no CPA. Enter one on its unit page.`, "4.46");
      if (m.u.gap && m.u.cpaSet == null) add("unknown", `${m.u.name}: the charts leave some ratings blank.`, "4.45");
    }

    // Route
    let bp = 0, bpLight = 0, prev = plan.startTerrain, lastHex = start;
    const breakOff = plan.breakOff === "contact" ? 2 : plan.breakOff === "engaged" || plan.breakOff === "engagedFree" ? 4 : 0;
    const steps = [];
    const active = plan.steps.filter((s) => s.n > 0);
    active.forEach((step, i) => {
      const hex = normHex(step.hex);
      if (hex && !validHex(hex)) add("unknown", `Step ${i + 1}: "${step.hex}" is not a hex number (a map letter A to E and four digits).`, "4.1");
      const section = validHex(hex) ? hex : lastHex, weather = weatherAt(game, section);
      const k = step.n - 1, by = parts.map((x) => {
        const one = (prevTerrain) => stepCost(step, { rulings, form: x.form, weather, engineer, prevTerrain });
        const first = one(prev), rest = k ? one(step.terrain) : null;
        for (const [text, cite] of [...first.bad, ...(rest ? rest.bad : [])]) add("illegal", `Step ${i + 1}: ${text}`, cite);
        for (const text of first.unknown) add("unknown", `Step ${i + 1}: ${text}`, "8.37");
        const cp = first.cp + (rest ? rest.cp * k : 0);
        x.cp += cp; if (first.storm) x.stormCp += cp;
        return { each: first.cp, cp, bp: first.bp + (rest ? rest.bp * k : 0), bpLight: first.bpLight + (rest ? rest.bpLight * k : 0), notes: first.notes };
      });
      const r = { step, n: step.n, by, bp: by[0].bp, bpLight: by[0].bpLight, weather };      // BP depend on the route, not the unit
      bp += r.bp; bpLight += r.bpLight;
      if (step.zoc && !step.friend) {
        if (step.n > 1) add("illegal", `Step ${i + 1}: a unit must stop in the first hex of an enemy Zone of Control. Give that hex its own step.`, "8.14");
        else if (i < active.length - 1) add("illegal", `Step ${i + 1}: entering an enemy Zone of Control ends the move.`, "8.14");
        if (i === 0 && (plan.breakOff === "contact" || plan.breakOff === "engaged")) add("illegal", "A unit may not move directly from one enemy Zone of Control into another, unless combat or a retreat has just emptied the hex.", "8.15, 10.24");
        if (form.members.some((m) => m.u.flags.halfRations)) add("illegal", "Units on half rations may not enter an enemy Zone of Control.", "51.23");
        if (!form.members.some((m) => isCombat(m.u))) add("illegal", "Non-combat units may not enter an enemy Zone of Control on their own.", "10.29");
      }
      if ((step.path === "road" || step.path === "track") && form.anyMot) {
        const big = Math.max(...tops.map((id) => spOf(game, game.units[id])));
        if (big + (Number(step.onRoad) || 0) > 5) add("illegal", `Step ${i + 1}: more than 5 Stacking Points on the road. Go around at the normal terrain cost.`, "9.33");
      }
      if (game.units[tops[0]].side === "cw" && /^A\d{4}$/.test(hex)) {
        const x = Number(hex.slice(3)) - (Number(hex.slice(1, 3)) % 2 ? 0.5 : 0);
        if (x < 8.5) add("illegal", `Step ${i + 1}: no Commonwealth land unit may go west of Marble Arch (A2109).`, "8.19");
      }
      steps.push(r); prev = step.terrain; if (validHex(hex)) lastHex = hex;
    });
    const extra = Number(plan.extraCp) || 0;
    for (const x of parts) {
      x.moveCp = x.cp; x.total = breakOff + x.cp + extra; x.cpa = x.form.cpa;
      x.storm = x.cp > 0 && x.stormCp / x.cp >= 0.5;
      x.dp = Math.max(...x.form.members.map((m) => dpFor(x.cpa, m.u.stage.own + m.u.stage.enemy, x.total)));
    }
    // The headline figures are those of the formation the move costs most.
    const lead = parts.reduce((a, x) => (x.dp > a.dp || (x.dp === a.dp && x.total > a.total) ? x : a)), li = parts.indexOf(lead);
    for (const r of steps) Object.assign(r, { each: r.by[li].each, cp: r.by[li].cp, notes: r.by[li].notes });
    const moveCp = lead.moveCp, total = lead.total;
    const endHex = active.length ? normHex(active[active.length - 1].hex) : start;
    if (active.length && !validHex(endHex)) add("note", "Enter the hex number of the last step so the units can be placed there.", null);

    // CP, Disorganization and Cohesion
    const units = form.members.map(({ u, p }) => {
      const x = partOf.get(u.id), before = u.stage.own + u.stage.enemy, dp = dpFor(x.cpa, before, x.total), after = u.coh - dp;
      const limit = plan.half === "own" ? ceilingFor(u, p, x.cpa, rulings) : (u.coh <= -26 || pastaBroken(u) || p.immobile || (u.flags.noWater && p.vehicles) ? ceilingFor(u, p, x.cpa, rulings) : null);
      if (limit && x.total > limit.left) add("illegal", `${u.name} may spend ${fmt(limit.left)} more CP; this move needs ${fmt(x.total)}. ${limit.why}`, null);
      return { id: u.id, name: u.name, cpa: p.cpa, why: p.why, before, cpaUsed: x.cpa, rides: rides({ u, p }), after: before + x.total, dp, coh: u.coh, cohAfter: after, limit, crossed: crossed(u, u.coh, after), rests: restsNeeded(after) };
    });
    const leadIds = new Set(lead.form.members.map((m) => m.u.id));
    const worst = units.filter((x) => leadIds.has(x.id)).reduce((a, b) => (b.dp > a.dp || (b.dp === a.dp && b.after > a.after) ? b : a));
    for (const x of parts) if (x.dp > 0) add("cost", `${parts.length > 1 ? `${x.name}: over its` : "Over the"} CPA of ${fmt(x.cpa)}, ${fmt(x.dp)} Disorganization ${x.dp === 1 ? "Point" : "Points"}.`, "6.21");
    if (plan.half === "own" && plan.breakOff === "none" && active.length && form.members.some((m) => m.u.stage.contact === "contact")) add("note", "The last move ended in an enemy Zone of Control. If the enemy is still there, choose Contact: 2 CP to break off.", "8.24, 8.62");
    if (plan.half === "enemy" && plan.breakOff === "none" && active.length && form.members.some((m) => m.u.stage.contact === "contact")) add("note", "The last move ended in an enemy Zone of Control. A Retreat Before Assault pays 2 CP to break off; a Reaction does not.", "8.52, 8.64");
    if (breakOff && !plan.nearEnemy) add("note", "If the enemy next to the start hex is larger than a battalion, tick the box for it: half of any breakdowns then stay in the start hex.", "21.41");
    for (const m of form.members) {
      if (!m.u.hq || !truckTotal(m.u)) continue;
      if (m.pool && m.pool.need > m.pool.have) add("note", `The trucks of ${m.u.name} and its battalions can carry ${fmt(m.pool.have)} of the ${fmt(m.pool.need)} TOE points on foot under it, so nobody rides.`, "8.96");
      else if (!m.u.carry && membersOf(game, m.u.id).some((u) => u.mob === "foot" && ownToe(u) && form.members.some((x) => x.u.id === u.id && !x.p.motorized))) add("note", `${m.u.name} holds trucks but its battalions walk. To have them ride, tick "Trucks carry its battalions" on its page.`, "8.95, 8.96");
    }
    for (const t of new Map(units.flatMap((x) => x.crossed.map((c) => [c.effect, c]))).values()) add("cost", `Cohesion reaches ${fmt(t.at)}: ${t.effect}`, t.case);
    if (plan.half === "enemy" && form.anyFoot) add("note", "In the enemy's half a move is a Reaction or a Retreat Before Assault. Units on foot may not React.", "8.53a");
    if (plan.half === "enemy" && breakOff) add("note", "Break Off costs apply to a Retreat Before Assault, not to a Reaction.", "8.64");
    if (plan.half === "own" && form.members.some((m) => m.u.stage.moved)) add("note", "This stack has already moved this stage. It may move again only if it stopped within 2 hexes of an enemy unit or was released from Reserve.", "8.23");
    for (const x of parts) {
      const others = x.form.members.filter((m) => m.p.cpa != null && m.p.cpa > x.cpa), slow = x.form.members.filter((m) => m.p.cpa === x.cpa);
      if (others.length && slow.length) add("note", `${parts.length > 1 ? `${x.name}: ` : ""}CPA is ${fmt(x.cpa)} because of ${names(slow)}. Without ${slow.length > 1 ? "them" : "it"} the CPA would be ${fmt(Math.min(...others.map((m) => m.p.cpa)))}.`, "6.15");
    }

    // Fuel
    const stock = game.stocks[start] || {}, movers = form.members;
    const pools = (s) => ({ hex: Number(stock[s]) || 0, cargo: sum(movers, (m) => Number(m.u.cargo[s]) || 0) });
    const fuelRows = new Map(), fuelNeeds = [];
    for (const { u } of movers) {
      const rates = fuelRates(u, rulings), mcp = partOf.get(u.id).moveCp, n = fuelFor(perFive(rates), mcp, rulings);
      if (n) fuelNeeds.push({ id: u.id, n });
      for (const r of rates) {
        const key = `${r.label}|${r.rate}|${mcp}`, row = fuelRows.get(key) || { label: r.label, rate: r.rate, cp: mcp, fives: Math.ceil(mcp / 5), toe: 0, assumed: !!r.assumed };
        row.toe += r.toe; fuelRows.set(key, row);
      }
    }
    const tanks = Object.fromEntries(movers.map((m) => [m.u.id, Number(m.u.fuel) || 0]));
    const fuelPools = { ...pools("fuel"), tanks }, order = plan.fuelOrder === "tanks" ? ["tanks", "hex", "cargo"] : ["hex", "cargo", "tanks"];
    const fuelNeed = sum(fuelNeeds, (n) => n.n), fuelDraw = draw(fuelNeeds, fuelPools, order);
    const reach = fuelNeed || movers.some((m) => perFive(fuelRates(m.u, rulings))) ? greatestCp(movers, fuelPools, order, rulings) : null;
    const fuel = { need: fuelNeed, rows: [...fuelRows.values()].map((r) => ({ ...r, n: fuelFor(r.toe * r.rate, r.cp, rulings) })), have: fuelPools.hex + fuelPools.cargo + sum(Object.values(tanks)),
      hex: fuelPools.hex, cargo: fuelPools.cargo, tanks: sum(Object.values(tanks)), draw: fuelDraw, short: fuelDraw.short, reach };
    if (fuel.short > 0) add("illegal", `${fmt(fuel.short)} Fuel Points short. This fuel pays for at most ${fmt(reach)} CP of movement.`, "49.15");
    if (fuel.rows.some((r) => r.assumed && r.n)) add("note", `No fuel rate is printed for ${fuel.rows.filter((r) => r.assumed).map((r) => r.label).join(", ")}. The house ruling is used.`, "49.13");

    // Water
    const waterNeeds = [], waterRows = new Map(), byUnit = {};
    if (plan.water && lead.total > 0) for (const { u } of movers) {
      const list = waterFor(u, hot, rulings), n = sum(list, (x) => x.n);
      const due = Math.max(0, n - (u.stage.waterPaid || 0));
      if (due) { waterNeeds.push({ id: u.id, n: due }); byUnit[u.id] = due; }
      for (const x of list) waterRows.set(x.label, (waterRows.get(x.label) || 0) + x.n);
      if (n - due) waterRows.set("Already issued", (waterRows.get("Already issued") || 0) - (n - due));
    }
    const waterPools = pools("water"), waterDraw = draw(waterNeeds, waterPools, ["hex", "cargo"]);
    const water = { need: sum(waterNeeds, (n) => n.n), rows: [...waterRows].map(([label, n]) => ({ label, n })), have: waterPools.hex + waterPools.cargo, hex: waterPools.hex, cargo: waterPools.cargo, draw: waterDraw, byUnit, short: waterDraw.short, hot, tracked: plan.water };
    const dry = { stop: [], over: [], walk: [] };
    for (const m of movers) {
      const x = partOf.get(m.u.id);
      if (!waterDraw.shortBy[m.u.id]) continue;
      if (m.p.vehicles || m.p.motorized) dry.stop.push(m);
      else if (plan.half === "own" && x.cpa != null && m.u.stage.own + m.u.stage.enemy + x.total > x.cpa) dry.over.push(m);
      else dry.walk.push(m);
    }
    const lacking = (ms) => fmt(sum(ms, (m) => waterDraw.shortBy[m.u.id]));
    if (dry.stop.length) add("illegal", `${lacking(dry.stop)} Water Points short for ${names(dry.stop)}. Vehicles without water may not move.`, "52.51");
    if (dry.over.length) add("illegal", `No water for ${names(dry.over)}. Infantry without water may not go over its CPA.`, "52.52");
    if (dry.walk.length) add("note", `No water for ${names(dry.walk)}. Infantry without water may not go over its CPA or attack.`, "52.52");

    // Breakdown
    const storm = lead.storm;
    const groups = breakdownGroups(movers, { bp, bpLight }, { hot, storm: (u) => partOf.get(u.id).storm, gt: game.gt });
    // Stacking at the end
    if (validHex(endHex) && active.length) {
      const limit = REF.terrain[active[active.length - 1].terrain].stack, moving = sum(tops, (id) => spOf(game, game.units[id]));
      const there = sum(Object.values(game.units).filter((u) => !u.parent && normHex(u.hex) === endHex && !tops.includes(u.id)), (u) => spOf(game, u));
      if (limit != null && moving + there > limit) add("illegal", `${endHex} would hold ${fmt(moving + there)} Stacking Points; its limit is ${limit}.`, "9.31");
    }
    const rank = { illegal: 0, unknown: 1, cost: 2, note: 3 };
    issues.sort((a, b) => rank[a.level] - rank[b.level]);
    return { tops, form, parts, cpa: lead.cpa, start, endHex, steps, breakOff, extra, moveCp, total, bp, bpLight, storm, units, worst, fuel, water, groups, issues, legal: !issues.some((i) => i.level === "illegal"), engineer };
  }

  /** Greatest movement CP the fuel allows, in one segment. */
  function greatestCp(movers, pools, order, rulings) {
    const cost = (cp) => draw(movers.map(({ u }) => ({ id: u.id, n: fuelFor(perFive(fuelRates(u, rulings)), cp, rulings) })), pools, order).short;
    const step = rulings.fuelRound === "prorate" ? 0.5 : 5;
    let cp = 0;
    while (cp < 200 && cost(cp + step) <= 1e-9) cp += step;
    return cp;
  }

  /* ---------- committing: every change is one undoable log entry ---------- */
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const FIELDS = ["gt", "ops", "weather", "rulings", "routes", "markers", "seq", "name", "side", "note"];
  function commit(game, title, lines, change) {
    const next = clone({ ...game, log: [] });
    change(next);
    const undo = { units: {}, stocks: {}, fields: {} };
    for (const box of ["units", "stocks"]) {
      for (const k of new Set([...Object.keys(game[box]), ...Object.keys(next[box])])) {
        if (JSON.stringify(game[box][k]) !== JSON.stringify(next[box][k])) undo[box][k] = game[box][k] === undefined ? null : clone(game[box][k]);
      }
    }
    for (const f of FIELDS) if (JSON.stringify(game[f]) !== JSON.stringify(next[f])) undo.fields[f] = game[f] === undefined ? null : clone(game[f]);
    next.log = [...game.log, { n: game.log.length + 1, gt: game.gt, ops: game.ops, title, lines, undo, at: new Date().toISOString() }];
    return next;
  }
  function undo(game) {
    if (!game.log.length) return game;
    const next = clone({ ...game, log: [] }), last = game.log[game.log.length - 1];
    for (const box of ["units", "stocks"]) for (const [k, v] of Object.entries(last.undo[box])) { if (v === null) delete next[box][k]; else next[box][k] = clone(v); }
    for (const [f, v] of Object.entries(last.undo.fields)) { if (v === null) delete next[f]; else next[f] = clone(v); }
    next.log = game.log.slice(0, -1);
    return next;
  }

  /** Commit a planned move. `rolls` maps breakdown group key to a two-dice result. */
  function commitMove(game, plan, rolls) {
    const r = planMove(game, plan);
    const lines = [], results = [];
    for (const g of r.groups.filter((x) => x.due)) {
      const roll = rolls[g.key];
      if (!ROLLS.includes(roll)) throw new Error(`Enter the breakdown roll for ${g.label} (two dice, 11 to 66).`);
      const pct = percentFor(g.col, roll), loss = lossFor(g.size, pct), split = spreadLoss(g.parts, loss);
      results.push({ g, loss, split });
      lines.push(`Breakdown, ${g.label}: column ${g.column}, roll ${roll}, ${pct}% of ${g.size} = ${loss} broken down`);
    }
    const title = `${r.tops.map((id) => game.units[id].name).join(", ")}: ${r.start || "?"} to ${r.endHex || "?"}, ${fmt(r.total)} CP`;
    const cps = r.parts.map((x) => `${r.parts.length > 1 ? `${x.name}: ` : ""}CP ${fmt(x.total)} of ${fmt(x.cpa)}. Disorganization ${fmt(x.dp)}.`).join(" ");
    lines.unshift(`${cps} Fuel ${fmt(r.fuel.need)}. Water ${fmt(r.water.need)}${r.water.short > 0 ? `, ${fmt(r.water.short)} short` : ""}. Breakdown Points ${fmt(r.bp)}.`);
    if (!r.legal) lines.push(`Played against the rules: ${r.issues.filter((i) => i.level === "illegal").map((i) => i.text).join(" ")}${plan.override ? ` Reason: ${plan.override}` : ""}`);
    const rulings = { ...defaultRulings(), ...game.rulings };
    return commit(game, title, lines, (n) => {
      const total = new Map(r.parts.flatMap((x) => x.form.members.map((m) => [m.u.id, x.total]))), broke = new Map();
      const takeCargo = (s, amount) => { for (const { u } of r.form.members) { const c = n.units[u.id].cargo, x = Math.min(amount, c[s]); c[s] -= x; amount -= x; } };
      for (const [s, d] of [["fuel", r.fuel.draw], ["water", r.water.draw]]) {
        if (d.used.hex) n.stocks[r.start][s] -= d.used.hex;
        takeCargo(s, d.used.cargo);
      }
      for (const x of r.units) {
        const u = n.units[x.id], s = u.stage;
        s[plan.half === "own" ? "own" : "enemy"] += total.get(x.id);
        if (x.rides) { const k = plan.half === "own" ? "rode" : "rodeEnemy"; s[k] = (s[k] || 0) + total.get(x.id); }
        u.coh = x.cohAfter; s.bp += r.bp; s.bpLight += r.bpLight; if (plan.half === "own") s.moved = true;
        s.contact = r.steps.length && r.steps[r.steps.length - 1].step.zoc ? "contact" : "none";
        u.fuel = Math.max(0, u.fuel - (r.fuel.draw.used.tanks[x.id] || 0));
        // A unit counts as watered only if it got all it needed; points paid towards a shortage are remembered.
        if (r.water.tracked && total.get(x.id) > 0 && !u.flags.noWater) {
          const lack = r.water.draw.shortBy[x.id] || 0;
          if (lack) s.waterPaid = (s.waterPaid || 0) + (r.water.byUnit[x.id] || 0) - lack;
          else { s.watered = true; s.wateredTrucks = truckTotal(u); s.waterPaid = 0; }
        }
        if (r.endHex) u.hex = r.endHex;
        if (r.tops.includes(x.id) && u.parent && r.endHex && r.endHex !== r.start) {
          u.parent = null; lines.push(`${u.name} was still attached, so it is now detached. No CP was charged for that (19.43).`);
        }
      }
      for (const g of r.groups) if (g.col > 0) for (const p of g.parts) n.units[p.id].stage.cols[g.cat] = Math.max(g.col, n.units[p.id].stage.cols[g.cat] || 0);
      const end = r.endHex || r.start, stay = plan.nearEnemy && r.start && end !== r.start;
      for (const { g, loss, split } of results) {
        let behind = stay ? Math.ceil(loss / 2) : 0;                       // 21.41
        g.parts.forEach((p, i) => {
          if (!split[i]) return;
          const u = n.units[p.id], back = Math.min(behind, split[i]); behind -= back;
          if (p.truck) u.trucks[p.truck] -= split[i]; else u.groups[p.group].toe -= split[i];
          for (const [hex, count] of [[r.start, back], [end, split[i] - back]]) if (count) {
            const m = { id: ++n.seq, hex, what: p.what, n: count, from: u.name, side: u.side, gt: n.gt, ops: n.ops };
            n.markers.push(m);
            if (p.truck) { if (!broke.has(u.id)) broke.set(u.id, []); broke.get(u.id).push({ m, truck: p.truck }); }
          }
        });
        if (stay && loss) lines.push(`${Math.ceil(loss / 2)} of the ${loss} ${g.label} broken down stay in ${r.start} (21.41)`);
      }
      // 21.43: cargo the remaining trucks cannot hold stays with the broken-down ones.
      for (const [id, list] of broke) {
        const u = n.units[id], load = truckLoad(u.cargo, u.trucks);
        if (load <= 1 + 1e-9) continue;
        const lost = {};
        for (const s of SUPPLIES) { const keep = Math.floor((u.cargo[s] || 0) / load + 1e-9); if (u.cargo[s] > keep) { lost[s] = u.cargo[s] - keep; u.cargo[s] = keep; } }
        const weight = (x) => x.m.n * REF.trucks[x.truck].cap.fuel, all = sum(list, weight);
        list.forEach((x, i) => {
          x.m.cargo = {};
          for (const s of Object.keys(lost)) { const share = i === list.length - 1 ? lost[s] - sum(list.slice(0, -1), (y) => y.m.cargo[s] || 0) : Math.floor(lost[s] * weight(x) / all); if (share) x.m.cargo[s] = share; }
        });
        for (const x of list) if (!Object.keys(x.m.cargo).length) delete x.m.cargo;
        lines.push(`Left with broken-down trucks of ${u.name}: ${Object.entries(lost).map(([s, v]) => `${fmt(v)} ${s}`).join(", ")} (21.43). Moving it to other trucks costs 2 CP (21.45).`);
      }
      for (const x of r.units) { const u = n.units[x.id]; u.fuel = Math.min(u.fuel, Math.max(tankCapacity(u, rulings), 0)); }
    });
  }

  /** How full a unit's trucks are: 1 is full, more is overloaded. */
  function truckLoad(cargo, trucks) {
    return sum(SUPPLIES.filter((s) => cargo[s] > 0), (s) => { const room = sum(TRUCKS, (t) => (trucks[t] || 0) * REF.trucks[t].cap[s]); return room ? cargo[s] / room : Infinity; });
  }

  /** CPA for anything but movement: CPA 0 counts as 10 (6.11). */
  function workCpa(game, id) {
    const known = inPlace(game, id).filter((m) => m.p.cpa != null).map((m) => m.p.cpa || 10);
    return known.length ? Math.min(...known) : null;
  }
  /** CP spent on anything other than movement: combat, attaching, digging in. */
  function spendCp(game, ids, cp, half, label) {
    const lines = [];
    return commit(game, `${ids.map((id) => game.units[id].name).join(", ")}: ${fmt(cp)} CP, ${label}`, lines, (n) => {
      for (const id of ids) {
        const cpa = workCpa(game, id);
        for (const { u, p } of inPlace(game, id)) {
          const x = n.units[u.id], dp = dpFor(cpa, u.stage.own + u.stage.enemy, cp);
          x.stage[half === "own" ? "own" : "enemy"] += cp; x.coh -= dp;
          if (rides({ u, p })) { const k = half === "own" ? "rode" : "rodeEnemy"; x.stage[k] = (x.stage[k] || 0) + cp; }
          if (dp) lines.push(`${u.name}: ${fmt(dp)} Disorganization, Cohesion ${fmt(u.coh)} to ${fmt(x.coh)}`);
        }
      }
    });
  }

  /** End the Operations Stage: rest recovery first, then the ledger is cleared. */
  function endStage(game) {
    const lines = [], dry = [];
    const last = game.ops === 3, gt = last ? game.gt + 1 : game.gt, ops = last ? 1 : game.ops + 1;
    const next = commit(game, `End of GT ${game.gt}, Operations Stage ${game.ops}`, lines, (n) => {
      for (const u of Object.values(n.units)) {
        const s = u.stage;
        if (s.own + s.enemy === 0 && u.coh < 0 && !u.flags.working && !u.flags.rail) {
          const to = Math.min(0, u.coh + 5);
          lines.push(`${u.name} rested: Cohesion ${fmt(u.coh)} to ${fmt(to)}`); u.coh = to;
        }
        if (walks(u) && !s.watered && u.hex) dry.push(u.name);
        const keep = { halfRations: u.flags.halfRations && !last, noPasta: u.flags.noPasta && !last };
        const contact = s.contact; u.stage = { ...emptyStage(), contact }; u.flags = { ...emptyFlags(), ...keep };
      }
      n.gt = gt; n.ops = ops; n.weather = { kind: "normal", maps: [], set: false };
    });
    if (dry.length) lines.push(`No water recorded for: ${dry.slice(0, 12).join(", ")}${dry.length > 12 ? ` and ${dry.length - 12} more` : ""}. Infantry need 1 per unit each stage (52.41).`);
    return next;
  }

  function newGame(o) {
    return { format: 1, id: o.id, name: o.name, side: o.side, gt: o.gt, ops: o.ops || 1, weather: { kind: "normal", maps: [], set: false }, rulings: defaultRulings(), units: {}, stocks: {}, markers: [], routes: [], seq: 0, log: [] };
  }

  root.CNA = { REF, RULINGS, TRUCKS, SUPPLIES, ROLLS, defaultRulings, makeUnit, profile, formation, inPlace, rides, membersOf, childrenOf, topOf, spOf, isCombat, stepCost, planMove, commitMove, commit, undo, spendCp, endStage, newGame, newStep, newPlan,
    odds, columnFor, percentFor, lossFor, spreadLoss, breakdownGroups, tankCapacity, fuelRates, waterFor, motorizing, truckLoad, parentRef, workCpa, barOf, ratingName, toeOf, dpFor, restsNeeded, seasonOf, dateOf, weatherAt, truckTotal, normHex, validHex, fmt, clone, emptyStage, emptyFlags };
})(typeof window !== "undefined" ? window : globalThis);
