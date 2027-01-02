/* The air game, part three (39.2, 40.5 to 40.8, 41, 42): what bombing, strafing and mining do, reconnaissance of a hex, and cargo carried by air.
 * hitThem works out one of our missions. The enemy's losses are his to record, so only what is on our books changes: works, ports, water lines.
 * hitUs works out an enemy attack and takes the losses from our books. `o` is what the player typed; see newHit. */
(function (root) {
  "use strict";
  const E = root.CNA, { REF, SUPPLIES, TRUCKS, sum, fmt, normHex, validHex, topOf, placeAt, have, stageKey } = E, A = REF.air, S = REF.sea, SHIFT = REF.combat.shifts, K = E.airKit, M = E.MISSIONS, R36 = E.ROLLS, NAMES = E.supplyNames, TONS = REF.supply.tons;
  const some = (n, one, more = `${one}s`) => `${fmt(n)} ${n === 1 ? one : more}`, isD6 = (d) => [1, 2, 3, 4, 5, 6].includes(d), isD66 = (r) => R36.includes(r), rulesOf = (g) => ({ ...E.defaultRulings(), ...g.rulings }), whole = (x) => Math.max(0, Math.floor(Number(x) || 0));
  const hexOf = (g, u) => normHex(topOf(g, u).hex), up = (x) => Math.ceil(x - 1e-9), inCity = (g, h) => validHex(h) && placeAt(g, h).kind === "city", foeSide = (g) => (g.side === "cw" ? "ax" : "cw");
  const newHit = () => ({ id: "", line: "road", cls: "infantry", first: false, fort: "", shots: [{ tac: "", roll: "", sum: "" }], roll: {}, sum: {}, dice: {}, die: "", seen: [] });
  const newRaid = () => ({ what: "bUnits", place: "", night: false, coast: false, bomb: "", tac: "", planes: "", avg: "", avgs: {}, line: "road", cls: "infantry", first: false, boat: false, torp: false, unit: "", roll: "", sum: "", dice: {}, die: "", pin: {}, lose: {} });
  const newCargo = () => ({ id: "", from: "", amt: {}, units: {}, zoc: false });

  /* ---------- the tables (40.8, 41.5) ---------- */
  const ROW = { bUnits: "trucks_flak_units_fleet", bTrucks: "trucks_flak_units_fleet", bFlak: "trucks_flak_units_fleet", bShips: "trucks_flak_units_fleet", bDump: "supply_dump", bField: "air_facility_or_port", bPort: "air_facility_or_port", bFort: "fortification", vBomb: "axis_naval_convoy", mBomb: "air_facility_or_port" }, rowOf = (what, line) => (what === "bRoad" ? (line === "rail" ? "railroad" : "road") : ROW[what]);
  /** The strafing a plane may add to its bombing of the same target (39.2). */
  const MATE = { bUnits: "sInf", bTrucks: "sTrucks", bDump: "sDump", bField: "sPlanes" };
  /** Attacks on Malta are worked out like the same attack on any air facility (44.24). */
  const ALIAS = { mBomb: "bField", mGuns: "sPlanes" }, asOf = (what) => ALIAS[what] || what, plain = (f) => (f && ALIAS[f.what] ? { ...f, what: ALIAS[f.what], real: f.what } : f);
  const headsOf = (kind) => (kind === "strafe" ? A.strafe.map((c) => c[0]) : A.heads[kind]), cells = (kind, row, col) => (kind === "strafe" ? A.strafe[col][1] : A.bomb[row][col]);
  const readHit = (kind, row, col, roll) => (col < 0 ? 0 : cells(kind, row, col).find((x) => roll >= x[0] && roll <= x[1])[2]);
  /** A fortification destroyed down to Level 0 still gives infantry some cover (25.16). */
  const ruinAt = (g, hex) => { const f = E.fortAt(g, hex); return !f.city && !f.level && f.top > 0; };
  /** Columns to move for fortifications and for trucks and dumps. `fort`: the level of the target hex (25.23, 41.31, chart 40.8). */
  function shiftFor(g, what, { fort = 0, ruin = false, cls = "infantry", first = false, city = false }) {
    const rules = rulesOf(g), bar = fort ? SHIFT[`fortification_${fort}`].bar : 0, armor = cls === "armor";
    if (what === "sInf") return fort >= 2 ? -2 : fort === 1 || ruin || rules.strafeOpen === "all" ? -1 : 0;
    if (what === "sTanks") return fort >= 2 ? -1 : 0;
    if (what === "sTrucks") return bar + (first ? 0 : 1); if (what === "sDump") return bar + 1;
    if (what === "bUnits") return fort >= 2 && !city && rules.bombFort === "note" ? -1 : armor && !city ? 0 : bar;
    return ["bTrucks", "bFlak", "bDump"].includes(what) ? bar : 0;
  }
  /** One attack: its column, the chances, and the result once rolled. `minus` comes off every result. */
  function strike(kind, row, points, shift = 0, roll = "", minus = 0) {
    const heads = headsOf(kind), raw = heads.filter((x) => x <= points).length - 1, at = raw < 0 ? -1 : raw + shift, col = at < 0 ? -1 : Math.min(heads.length - 1, at), m = new Map(), val = (x) => Math.max(0, readHit(kind, row, col, x) - minus); for (const x of R36) m.set(val(x), (m.get(val(x)) || 0) + 1);
    const label = col < 0 ? "" : `${heads[col]}${heads[col + 1] ? ` to ${heads[col + 1] - 1}` : " or more"}`, r = Number(roll);
    return { kind, row, points, shift, col, label, minus, odds: [...m].map(([v, k]) => [v, k / 36]).sort((a, b) => a[0] - b[0]), mean: sum(R36, val) / 36, next: raw + 1 < heads.length && at < heads.length - 1 ? heads[Math.max(raw + 1, -shift)] - points : null, roll: isD66(r) ? r : null, result: isD66(r) ? val(r) : null };
  }
  /** Before a mission is flown: what these points would do at this place. */
  function hitOdds(g, what0, to, bomb, tac, o = {}) {
    const what = asOf(what0);
    const hex = validHex(to) ? to : "", fort = hex ? E.fortAt(g, hex).level : 0, ctx = { fort, ruin: !!hex && ruinAt(g, hex), cls: o.cls, first: o.first, city: inCity(g, hex) }; if (ROW[what] || what === "bRoad") return what === "bShips" ? null : strike("bomb", rowOf(what, o.line), bomb, shiftFor(g, what, ctx), "", what === "bUnits" && o.cls === "armor" ? 1 : 0);
    return isStrafe(what) && what !== "sPort" ? strike("strafe", null, tac, shiftFor(g, what, ctx)) : null;
  }
  const isStrafe = (k) => !!M[k] && M[k].group === "Strafing";
  const mineTop = (avg) => { const r = A.mining.filter((x) => x[0] <= avg).pop(); return r ? r[1] : 0; };
  /** Six bombers lay a mine on one die; the best loads are put together (41.39A). */
  function mineSets(loads, dice) { const l = [...loads].sort((a, b) => b - a), out = []; for (let i = 0; i + 6 <= l.length; i += 6) { const avg = sum(l.slice(i, i + 6)) / 6, need = mineTop(avg), d = Number(dice[i / 6]); out.push({ i: i / 6, avg, need, die: isD6(d) ? d : null, hit: isD6(d) && d <= need }); } return out; }

  /* ---------- places ---------- */
  const portAt = (key) => (S.ports[key] ? key : Object.keys(S.ports).find((k) => S.ports[k].hexes.includes(key) || (!!key && S.ports[k].box === key)) || "");
  /** Rules about the target that hold for either side. */
  function checkTarget(g, what, at, o, add) {
    const hex = validHex(at), city = hex && inCity(g, at), lv = o.fort, m = M[what], w = hex ? E.weatherAt(g, at) : "", name = E.airPlace(at);
    if (["sandstorm", "rainstorm"].includes(w) && !o.shell) add("illegal", `There is a ${w} at ${name}.`, "37.22"); if (o.night && !m.night) add("illegal", "This attack may not be made at night.", "41.4, 39.4");
    if (m.group === "Strafing" && city) add("illegal", "Strafing may not take place in a Major City.", "40.55");
    if (city && what === "bUnits" && lv > 1) add("illegal", `Units in a Major City may be bombed only when its level is 1 or less. ${name} is at ${fmt(lv)}.`, "41.31"); if (city && what === "bTrucks" && lv > 0) add("illegal", `Trucks in a Major City may be bombed only when its level is 0. ${name} is at ${fmt(lv)}.`, "41.32");
    if (city && lv >= 3 && ["bFlak", "bDump"].includes(what) && !o.shell) add("illegal", "Bombs do nothing to flak or dumps in a Level 3 city. Bomb the city down to Level 2 first.", "25.23");
    if (what === "bFort" && o.night && !city) add("illegal", "At night only a Major City may be bombed, not a fortification.", "41.37"); if (what === "bFort" && (E.air(g).bombed || {})[at] === stageKey(g)) add("illegal", "One level was already bombed away here this stage. That is the most allowed.", "41.37");
    if (what === "bRoad" && o.night && o.line === "rail") add("illegal", "Railroads may not be bombed at night, only a road in a coastal hex.", "41.38"); else if (what === "bRoad" && o.night && !o.coast) add("illegal", "At night only a road in a coastal hex may be bombed.", "41.38");
    if (["bPort", "bMine"].includes(what) && !portAt(at)) add("stop", `${name} is not a port on the charts.`, "55.3"); if (what === "bMine" && !hex) add("illegal", `No mines can be laid at ${name}.`, "41.81"); if (what === "bPort" && at === "Tunis" && o.night) add("illegal", "At night only the port of Tripoli may be bombed there.", "41.86");
  }
  /** Damage that is on our books whichever side did it. */
  function wreck(n, what, at, r, o, lines) {
    const use = (a) => { if (a.blocked) return; a.change(n); lines.push(a.title, ...a.lines); };
    if (what === "bFort" && r) {
      const f = E.fortAt(n, at), shop = !f.city && E.facilityRaw(n, at); const b = K.airRef(n); b.bombed = { ...(b.bombed || {}), [at]: stageKey(n) }; if (f.level) use(E.setWork(n, at, "fort", f.level - 1)); else lines.push(`${at}: the fortification loses a level. None is on our books`);
      if (shop) use(E.setWork(n, at, "hit", "yes"));
    }
    if (what === "bRoad" && r) use(E.setWork(n, at, o.line === "rail" ? "rail" : "road", "cut"));
    if (what === "bPort" && r) use(E.hitPort(n, { name: portAt(at), levels: r }));
    if (what === "bMine" && r) use(E.hitPort(n, { name: portAt(at), mines: r }));
    if (what === "sPipe" && r >= 2) { const p = E.placeOf(n, at), had = p.pipe === "pipe"; if (had) p.pipe = E.worksAt(n, at).rail === "built" ? "rail" : ""; lines.push(`The pipeline at ${at} is destroyed${had ? ". Hexes beyond it are cut off: clear their water line on the Supplies page" : ""}`); }
  }

  /* ---------- our attacks ---------- */
  const rowNow = (l) => E.planeOf(l.t).rows[l.row || 0] || {}, dualOf = (g, f) => E.crewsOf(g, f.id).filter((x) => !x.l.back && x.l.armed && rowNow(x.l).can.D), gunsOf = (list) => sum(list, (x) => x.l.n * (rowNow(x.l).tac || 0));
  /** Missions whose attack can be worked out here. Planes that strafe a port only add to its bombing (40.66). */
  const isRaid = (f) => !!f && (!!ROW[f.what] || ["bRoad", "bMine"].includes(f.what) || (isStrafe(f.what) && f.what !== "sPort") || f.what === "mGuns");
  /** Port strafing by separate planes counts with the bombing of that port (40.66). */
  const withGuns = (g, f) => (f.what === "vBomb" ? E.air(g).out.filter((x) => x.what === "vBomb" && x.id !== f.id && x.to === f.to && !x.hit && E.flightNow(g, x).n) : f.what === "bPort" && !f.night ? E.air(g).out.filter((x) => x.what === "sPort" && x.to === f.to && !x.hit && E.flightNow(g, x).n) : []);
  function partsOf(g, f, o) {
    const now = E.flightNow(g, f), hex = validHex(f.to) ? f.to : "", fort = o.fort === "ruin" ? 0 : o.fort !== "" && o.fort != null ? +o.fort : hex ? E.fortAt(g, hex).level : 0, ctx = { fort, ruin: o.fort === "ruin" || ((o.fort === "" || o.fort == null) && !!hex && ruinAt(g, hex)), cls: o.cls, first: o.first, city: inCity(g, hex) }, out = [], dual = dualOf(g, f), tac = gunsOf(dual), mates = withGuns(g, f), go = E.crewsOf(g, f.id).filter((x) => !x.l.back);
    const add = (key, what, kind, points, name, extra) => out.push({ key, what, name, ...strike(kind, kind === "strafe" ? null : rowOf(what, o.line), points, kind === "torpedo" ? 0 : shiftFor(g, what, ctx), o.roll[key], what === "bUnits" && o.cls === "armor" ? 1 : 0), ...extra });
    let halves = 0;
    if (f.what === "bShips") { const by = (k) => sum(go.filter((x) => x.l.with === k), (x) => x.l.n * (rowNow(x.l)[k] || 0)); if (by("bomb")) add("bomb", "bShips", "bomb", by("bomb"), "Bombs"); if (by("torp")) add("torp", "bShips", "torpedo", by("torp"), "Torpedoes"); }
    else if (f.what === "bPort") { halves = Math.floor(((f.night ? 0 : tac) + sum(mates, (x) => E.flightNow(g, x).tac)) / 2); add("bomb", "bPort", "bomb", now.bomb + halves, halves ? `Bombs, with ${fmt(halves)} for strafing` : "Bombs"); }
    else if (f.what === "vBomb") { const all = [f, ...mates].flatMap((x) => E.crewsOf(g, x.id).filter((y) => !y.l.back)), n = sum(all, (x) => x.l.n), torps = sum(all.filter((x) => x.l.with === "torp"), (x) => x.l.n), raw = sum(all, (x) => (x.l.with ? x.l.n * (rowNow(x.l)[x.l.with] || 0) : 0)); add("bomb", "vBomb", "bomb", torps && torps * 2 >= n ? up(raw * 1.25) : raw, "Bombs"); }
    else if (ROW[f.what] || f.what === "bRoad") { add("bomb", f.what, "bomb", now.bomb, "Bombs"); if (MATE[f.what] && tac && !f.night && !ctx.city && !(f.what === "bUnits" && o.cls !== "infantry")) add("guns", MATE[f.what], "strafe", tac, "Strafing on the same run"); }
    else if (isStrafe(f.what)) { const shots = f.what === "sInf" || f.what === "sTrucks" || f.what === "sTanks" ? o.shots : o.shots.slice(0, 1), typed = sum(shots, (x) => whole(x.tac)); shots.forEach((x, i) => { const pts = x.tac === "" || x.tac == null ? (shots.findIndex((y) => y.tac === "" || y.tac == null) === i ? Math.max(0, now.tac - typed) : 0) : whole(x.tac); out.push({ key: `s${i}`, what: f.what, name: shots.length > 1 ? `Target ${i + 1}` : "Strafing", ...strike("strafe", null, pts, shiftFor(g, f.what, ctx), x.roll), sum: x.sum }); }); }
    for (const p of out) { if (p.sum == null) p.sum = o.sum[p.key]; p.count = ["sPlanes", "sTanks"].includes(p.what) && p.result > 0; p.total = p.count && Number.isInteger(+p.sum) && +p.sum >= p.result && +p.sum <= 6 * p.result ? +p.sum : null; }
    const mines = f.what === "bMine" ? mineSets(go.filter((x) => x.l.with === "mine").flatMap((x) => Array(x.l.n).fill(rowNow(x.l).bomb || 0)), o.dice) : []; return { now, parts: out, mines, fort, city: ctx.city, tac, halves, mates };
  }
  /** What a result means, for the player to tell the enemy. */
  function meaning(what, r, total, cls, line) {
    if (what === "bUnits") return r ? `${some(r, "battalion")} pinned for the rest of the stage${cls === "infantry" ? "" : ". Each tank or gun unit counts as two"}` : "nobody pinned"; if (what === "bTrucks" || what === "sTrucks") return r ? `${some(r, "Truck Point")} lost, with cargo` : "no trucks lost";
    if (what === "bFlak") return r ? `${fmt(r)} TOE of flak destroyed` : "no flak destroyed"; if (what === "bShips") return r ? some(r, "Damage Point") : "no damage"; if (what === "bDump") return r ? `${r}% of every supply in the dump lost, and ${some(Math.ceil(r / 10), "Truck Point")} of convoys there` : "the dump is not hit"; if (what === "sDump") return r ? `${10 * r}% of every supply in the dump lost` : "the dump is not hit";
    if (what === "bField") return r ? `${some(r, "capacity level")} lost, and ${10 * r}% of the planes on the ground` : "the air facility is not hit"; if (what === "bPort") return r ? `${some(r, "Efficiency Level")} lost` : "the port is not hit"; if (what === "bFort") return r ? "one Fortification Level lost" : "the fortification holds"; if (what === "bRoad") return `the ${line === "rail" ? "railroad" : "road"} is ${r ? "destroyed" : "not hit"}`;
    if (what === "vBomb") return r ? `${r}% of every type of cargo lost` : "no cargo lost"; if (what === "sInf") return r ? `${fmt(r)} TOE of infantry lost, with the trucks that carry them` : "no losses"; if (what === "sPipe") return r >= 2 ? "the pipeline is destroyed" : "the pipeline is not cut";
    if (what === "sPlanes") return !r ? "no planes hit" : total == null ? `roll ${some(r, "die", "dice")} for the planes hit` : `${some(total, "plane")} destroyed on the ground`; if (what === "sTanks") return !r ? "no tanks hit" : total == null ? `roll ${some(r, "die", "dice")} for the Armor Protection lost` : `tanks with ${fmt(total)} Armor Protection Points lost`; return String(r);
  }
  const rolled = (p) => `${p.name}: ${fmt(p.points)} points, ${p.col < 0 ? "below the first column" : `column ${p.label}`}${p.shift ? ` (${fmt(Math.abs(p.shift))} ${p.shift < 0 ? "left" : "right"})` : ""}${p.col < 0 ? "" : `, rolled ${p.roll}`}`;
  function needRolls(parts, add) { for (const p of parts) { if (p.col >= 0 && p.roll == null) add("stop", `${p.name}: roll two dice, 11 to 66.`, p.kind === "strafe" ? "40.8" : "41.5"); if (p.count && p.total == null) add("stop", `${p.name}: roll ${some(p.result, "die", "dice")} and enter the sum.`, p.what === "sPlanes" ? "40.63" : "40.65"); } }
  function hitThem(game, o) {
    const [issues, add] = E.issueList(), f = plain(E.air(game).out.find((x) => x.id === +o.id)); if (!isRaid(f)) { add("stop", "Choose a mission in the air that attacks something."); return E.action(game, "Attack", issues, () => {}, { parts: [], mines: [] }); }
    const r = partsOf(game, f, o), m = M[f.real || f.what], place = f.to === "Malta" || f.real ? f.to : E.airPlace(f.to), first = !!o.first && f.what === "bTrucks";
    if (f.hit) add("illegal", "This attack has already been worked out.", null); if (!r.now.n) add("stop", "No planes are left on this mission."); checkTarget(game, f.what, f.to, { fort: r.fort, night: f.night, line: o.line, coast: true }, add);
    if (f.what === "vBomb") { if (!E.isFound(game, f.to)) add("illegal", "No convoy has been found in this lane this Game-Turn.", "41.64"); const s = E.air(game).seen; if (!f.hit && s && s.gt === game.gt && (s.bombed || []).includes(f.to)) add("illegal", "This convoy was already bombed this Game-Turn.", "41.66"); if (r.mates.length) add("note", `All ${fmt(r.now.n + sum(r.mates, (x) => E.flightNow(game, x).n))} planes over this lane attack together.`, "41.66"); } else if (r.mates.length) add("note", `${some(sum(r.mates, (x) => E.flightNow(game, x).n), "plane")} strafing the port ${sum(r.mates, (x) => E.flightNow(game, x).n) === 1 ? "is" : "are"} counted too.`, "40.66");
    if (first && E.crewsOf(game, f.id).some((x) => !x.l.back && x.l.with && !rowNow(x.l).can.D)) add("illegal", "Trucks attached to units may be bombed only by planes with D capability.", "41.32");
    if (["sInf", "sTrucks", "sTanks"].includes(f.what) && sum(o.shots, (x) => whole(x.tac)) > r.now.tac) add("illegal", `The planes have TacAir ${fmt(r.now.tac)} in all. Each plane may strafe one target.`, "40.61"); if (isStrafe(f.what) && !r.now.tac && r.now.n) add("stop", "None of these planes has its guns armed.", "38.43");
    if (f.what === "bMine") { if (!r.mines.length) add("stop", "Mining takes one die for each six bombers, and fewer than six are left.", "41.39A"); else if (r.mines.some((x) => x.need && x.die == null)) add("stop", "Roll one die for each six bombers.", "41.39A"); }
    else if (!r.parts.length && r.now.n) add("stop", "These planes carry nothing to attack with."); else needRolls(r.parts, add);
    if (r.parts.some((p) => p.what === "bTrucks") && r.parts.length > 1) add("note", "Bombs and guns hit the same trucks: one combined mission.", "39.2");
    return E.action(game, `${m.name}${f.what[0] === "v" ? "" : ` at ${place}`}: result`, issues, (n, lines) => {
      for (const id of [f.id, ...r.mates.map((x) => x.id)]) { const x = n.air.out.find((y) => y.id === id); if (x) x.hit = true; } const mated = r.mates.filter((x) => x.what === "sPort"), guns = isStrafe(f.what) ? E.crewsOf(game, f.id).filter((x) => !x.l.back) : []; E.airKit.spendGuns(n, [...guns, ...mated.flatMap((x) => E.crewsOf(game, x.id).filter((y) => !y.l.back)), ...(r.parts.some((p) => p.key === "guns") || (f.what === "bPort" && !f.night) ? dualOf(game, f) : [])]); if (f.what === "vBomb") { const s = n.air.seen && n.air.seen.gt === n.gt ? n.air.seen : { gt: n.gt, lanes: {} }; n.air.seen = { ...s, bombed: [...(s.bombed || []), f.to] }; }
      for (const p of r.parts) { lines.push(`${rolled(p)}: ${p.what === "bField" && p.result && (A.off[f.to] || {}).kind === "box" ? `${10 * p.result}% of the planes on the ground. The capacity does not change (41.84)` : meaning(p.what, p.result || 0, p.total, o.cls, o.line)}`); wreck(n, p.what, f.to, p.result || 0, o, lines); }
      if (r.mines.length) { const k = r.mines.filter((x) => x.hit).length; if (new Set(r.mines.map((x) => x.avg)).size > 1) lines.push(`Average load of each six, for the other side: ${r.mines.map((x) => fmt(Math.round(100 * x.avg) / 100)).join(", ")}`); lines.push(`Dice ${r.mines.map((x) => (x.need ? `${x.die} (${fmt(x.need)} or less)` : "no chance")).join(", ")}: ${k ? `${some(k, "mine")} laid` : "no mines laid"}`); wreck(n, "bMine", f.to, k, o, lines); }
      if (r.parts.some((p) => p.result) && !["bPort", "bMine", "bRoad", "bFort", "sPipe"].includes(f.what)) lines.push("Tell the enemy, who records the losses");
    }, { ...r, flight: f });
  }

  /* ---------- the enemy attacks us ---------- */
  /** Share a loss out over parts [{id, size}]. Where the player typed numbers, those count and must add up. */
  function share(parts, loss, lose = {}) {
    const own = parts.some((p) => lose[p.id] !== "" && lose[p.id] != null), auto = E.spreadLoss(parts, Math.min(loss, sum(parts, (p) => p.size))); parts.forEach((p, i) => { p.auto = auto[i]; p.lost = own ? Math.min(p.size, whole(lose[p.id])) : auto[i]; }); const got = sum(parts, (p) => p.lost), want = Math.min(loss, sum(parts, (p) => p.size)); return { parts, own, got, want, ok: got === want };
  }
  const fighting = (g, hex) => E.unitsIn(g, hex).filter((u) => E.toeOf(u) > 0 && !u.rp), weightOf = (g, u) => (E.classOf(g, u.id) === "infantry" ? 1 : 2);
  const truckParts = (list) => list.flatMap((u) => TRUCKS.filter((t) => u.trucks[t] >= 1).map((t) => ({ id: `${u.id}.${t}`, u, t, name: `${u.name}, ${t} trucks`, size: Math.floor(u.trucks[t]) })));
  const grounded = (g, at, boat) => E.squads(g).flatMap((s) => s.lots.map((l, i) => ({ id: `${s.id}.${i}`, s, l, i, name: `${s.name}, ${E.planeOf(l.t).name}${l.fuel && l.fit ? ", ready" : ""}`, size: l.n }))).filter((x) => x.l.at === at && !x.l.out && !!E.planeOf(x.l.t).boat === !!boat);
  /** Convoys whose trucks are not attached to a unit, and units with trucks of their own. */
  const truckTargets = (g, hex) => Object.values(g.units).filter((u) => hexOf(g, u) === hex && TRUCKS.some((t) => u.trucks[t] >= 1));
  /** What of ours an attack of this kind can be aimed at. */
  function targetsFor(g, what, hex) {
    if (!validHex(hex)) return []; if (what === "sInf") return fighting(g, hex).filter((u) => E.classOf(g, u.id) === "infantry"); if (what === "sTanks") return [...fighting(g, hex).filter((u) => armorParts(g, u).length), ...E.recon(g).dummies.filter((d) => d.hex === hex).map((d) => ({ id: `d:${d.id}`, name: d.name }))];
    if (what === "sTrucks" || what === "bTrucks") return truckTargets(g, hex).sort((a, b) => (E.isConvoy(b) ? 1 : 0) - (E.isConvoy(a) ? 1 : 0)); return [];
  }
  function armorParts(g, u) { const rules = rulesOf(g); return u.groups.map((x, i) => { const k = x.w || u.code, r = k && x.toe ? E.upgraded(u, x, E.ratingsOf(k, g.gt, rules, true)) : null; return r && r.prot ? { id: `${u.id}.${i}`, u, i, name: x.w ? REF.weapons[x.w].name : u.name, size: x.toe, prot: r.prot } : null; }).filter(Boolean); }
  /** The fewest points of armor that make up a sum of Protection. */
  function shareArmor(parts, need, lose = {}) {
    const all = sum(parts, (p) => p.size * p.prot), want = Math.min(need, all), own = parts.some((p) => lose[p.id] !== "" && lose[p.id] != null); for (const p of parts) p.lost = p.auto = 0; let left = want;
    while (left > 1e-9) { const can = parts.filter((p) => p.auto < p.size), big = can.filter((p) => p.prot >= left - 1e-9).sort((a, b) => a.prot - b.prot)[0] || can.sort((a, b) => b.prot - a.prot)[0]; if (!big) break; big.auto++; left -= big.prot; }
    for (const p of parts) p.lost = own ? Math.min(p.size, whole(lose[p.id])) : p.auto; const got = sum(parts, (p) => p.lost * p.prot); return { parts, own, got, want, ok: got >= want - 1e-9 };
  }
  /** Trucks are lost with what they carry, evenly over every kind of cargo (40.62, 41.32). What men and guns carry themselves stays (50.17). */
  function loseTrucks(n, parts, lines) {
    for (const id of new Set(parts.filter((p) => p.lost).map((p) => p.u.id))) {
      const u = n.units[id], room = (s) => sum(TRUCKS, (t) => (u.trucks[t] || 0) * REF.trucks[t].cap[s]), was = Object.fromEntries(SUPPLIES.map((s) => [s, room(s)])), gone = {}, mine = parts.filter((p) => p.u.id === id && p.lost); for (const p of mine) u.trucks[p.t] -= p.lost;
      for (const s of SUPPLIES) { const all = Number(u.cargo[s]) || 0, c = s === "ammo" ? Math.max(0, all - E.oneFire(u)) : all, x = c && was[s] ? Math.min(c, up(c * (1 - room(s) / was[s]))) : 0; if (x) { u.cargo[s] = all - x; gone[s] = x; } }
      for (const [s, x] of Object.entries(E.dropCargo(u))) gone[s] = (gone[s] || 0) + x;
      E.trimTrucks(n, u); lines.push(`${u.name}: ${mine.map((p) => `${fmt(p.lost)} ${p.t}`).join(", ")} Truck Point${sum(mine, (p) => p.lost) === 1 ? "" : "s"} lost${Object.keys(gone).length ? `, with ${E.SUPPLIES.filter((s) => gone[s]).map((s) => `${fmt(gone[s])} ${NAMES[s]}`).join(", ")}` : ""}`);
      if (E.isConvoy(u) && !E.truckTotal(u)) { delete n.units[id]; lines.push(`${u.name} is gone`); }
    }
  }
  /** The trucks that carried infantry are lost with it: light ones carry half a point, heavy ones two (40.61). */
  function loseRides(n, id, toe, lines) {
    for (let u = n.units[id]; u && toe > 1e-9; u = n.units[u.parent]) { if (u.id !== id && !u.carry) continue; for (const t of TRUCKS) { const inf = REF.trucks[t].inf, x = toe > 1e-9 ? Math.min(Math.floor(u.trucks[t] || 0), up(toe / inf)) : 0; if (x > 0) { u.trucks[t] -= x; toe -= x * inf; lines.push(`${u.name}: ${fmt(x)} ${t} Truck Point${x > 1 ? "s" : ""} lost with them`); } } E.trimTrucks(n, u); const gone = E.dropCargo(u); if (Object.keys(gone).length) lines.push(`${u.name}: ${E.SUPPLIES.filter((s) => gone[s]).map((s) => `${fmt(gone[s])} ${NAMES[s]}`).join(", ")} lost with the trucks`); }
  }
  /** Supplies flown in this stage: they wait for the next Organization Phase (42.35). */
  const landedAt = (g, hex) => (E.air(g).land || []).filter((x) => !hex || x.to === hex);
  const landedOf = (g, hex, s) => sum(landedAt(g, hex).filter((x) => x.s === s), (x) => x.n);
  function loseLanded(n, hex, pct, lines) {
    if (!pct || !landedAt(n, hex).length) return; const a = K.airRef(n), out = []; a.land = a.land.map((x) => { if (x.to !== hex) return x; const k = Math.min(x.n, up(x.n * pct / 100)); out.push(`${fmt(k)} ${NAMES[x.s]}`); return { ...x, n: x.n - k }; }).filter((x) => x.n > 0); lines.push(`Lost of what was flown in: ${out.join(", ")}`);
  }
  /** Take landed supplies off the books, as when the hex is lost. */
  function dropLanded(game, to) { const [issues, add] = E.issueList(); if (!landedAt(game, to).length || !to) add("stop", "Nothing flown in is waiting there."); return E.action(game, `Supplies flown in to ${E.airPlace(to)} are lost`, issues, (n, lines) => loseLanded(n, to, 100, lines)); }
  /** Planes lost on the ground. Any strafed plane may still be repaired (40.63, 45.62). */
  function loseGrounded(n, parts, strafed, lines) {
    const a = K.airRef(n), ids = new Set(); for (const p of parts.filter((x) => x.lost)) {
      const q = a.sq[p.s.id], l = q.lots[p.i], by = a.sq[l.by] || q; l.n -= p.lost; ids.add(q.id); lines.push(`${q.name}: ${fmt(p.lost)} ${E.planeOf(l.t).name} destroyed on the ground`); if (l.used === stageKey(n)) by.gone = { at: stageKey(n), n: ((by.gone || {}).at === stageKey(n) ? by.gone.n : 0) + p.lost, from: l.home || l.at };
      if (strafed) { a.shot = [...(a.shot || [])]; for (let k = 0; k < p.lost; k++) a.shot.push({ id: ++n.seq, t: l.t, row: l.row || 0, ...(l.as ? { as: l.as } : {}), sq: q.id, at: l.at, kind: "t", ground: true, o: E.ordOf(n) }); }
    }
    for (const id of ids) { K.tidy(a.sq[id]); K.drop(a, a.sq[id]); }
  }
  /** Whom the enemy flies against us: every mission aimed at something of ours. */
  const raidKinds = (side) => Object.entries(M).filter(([k, m]) => (ROW[k] || ["bRoad", "bMine"].includes(k) || (isStrafe(k) && k !== "sPort")) && !ALIAS[k] && (!m.side || m.side !== side));
  function hitUs(game, o) {
    const [issues, add] = E.issueList(), what = o.what, m = M[what], at = E.warPlace(o.place), hex = validHex(at) ? at : "", lane = what === "vBomb" && /^lane:/.test(at) ? E.laneOf(+at.slice(5)) : null, ok = what === "vBomb" ? !!lane : !!hex || !!A.off[at], strafe = isStrafe(what), dummy = !!hex && ["bDump", "sDump"].includes(what) && placeAt(game, hex).dump === "dummy" && !SUPPLIES.some((s) => (game.stocks[hex] || {})[s] > 0), fort = hex ? E.fortAt(game, hex).level : 0, city = inCity(game, hex), r = { at, fort, city, share: null, share2: null, picks: [], mines: [] };
    if (!ok) add("stop", what === "vBomb" ? "Choose the lane." : "Enter the hex they attack, or the place off the map."); else checkTarget(game, what, at, { fort, night: o.night, line: o.line, coast: o.coast, shell: !!o.shell }, add); if (ok && !hex && o.shell) add("stop", "Guns fire only at a hex on the map.", "12.31"); else if (ok && !hex && !lane && !["bPort", "bField", "sPlanes"].includes(what) && !(what === "bShips" && at === "Valetta" && !o.shell)) add("stop", "Off the map only ports and air facilities are attacked.", "41.81"); if (what === "sPlanes" && (A.off[at] || {}).kind === "box") add("illegal", `Planes at ${E.airPlace(at)} may be bombed, but not strafed.`, "41.81, 41.84");
    if (dummy) { add("note", "This is a dummy dump. The attack reveals it, and it is removed.", "54.12"); return E.action(game, `Enemy attack at ${hex}: dummy dump revealed`, issues, (n, lines) => { E.placeOf(n, hex).dump = "none"; lines.push(`The dummy supply dump at ${hex} is revealed and removed`); }, { r: { ...r, part: null }, targets: [], unit: null }); }
    const targets = ok ? targetsFor(game, what, at) : [], unit = targets.find((u) => String(u.id) === String(o.unit)), isTruck = what === "sTrucks" || what === "bTrucks", first = isTruck && !!unit && !E.isConvoy(unit); if (first && what === "bTrucks" && !o.first) add("note", "Trucks attached to a unit may be bombed only by planes with D capability.", "41.32");
    const shells = o.shell ? { key: "in", what, name: "Guns", ...E.shelling(game, { ...o.shell, roll: o.roll }) } : null, tac = whole(o.tac), load = o.night ? Math.floor(whole(o.bomb) / 2) : whole(o.bomb), points = o.shell ? whole(o.shell.raw) : strafe ? tac : lane && o.torp ? up(load * 1.25) : load + (what === "bPort" && !o.night ? Math.floor(tac / 2) : 0), p = what === "bMine" ? null : shells || { key: "in", what, name: strafe ? "Strafing" : o.torp && what === "bShips" ? "Torpedoes" : "Bombs", ...strike(strafe ? "strafe" : o.torp && what === "bShips" ? "torpedo" : "bomb", strafe ? null : rowOf(what, o.line), points, shiftFor(game, what, { fort, ruin: !!hex && ruinAt(game, hex), cls: o.cls, first, city }), o.roll, what === "bUnits" && o.cls === "armor" ? 1 : 0) }; r.part = p;
    if (p) { if (!points) add("stop", o.shell ? "Enter what they fire with." : strafe ? "Enter the TacAir of the planes that strafe, without pilot ratings." : "Enter the Bomb Points of the planes that got through.", strafe ? "40.61" : "41.0"); p.count = ["sPlanes", "sTanks"].includes(what) && p.result > 0; p.total = p.count && Number.isInteger(+o.sum) && +o.sum >= p.result && +o.sum <= 6 * p.result ? +o.sum : null; if (points) needRolls([p], add); }
    const res = p ? p.result || 0 : 0, rolledIt = p && (p.roll != null || p.col < 0) && points > 0, boat = (A.off[at] || {}).kind === "malta" ? A.off[at].type !== "airfield" : !!o.boat;
    const sunk = lane && rolledIt ? E.raid(game, { gt: game.gt, lane: lane.id, pct: res }) : null; if (sunk) for (const i of sunk.issues) add(i.level, i.text, i.cite); else if (lane && !E.lots(game, game.gt, lane.id).length) add("stop", "We have no convoy in this lane this Game-Turn.", "41.64");
    if (what === "bMine") { const n = Math.floor(whole(o.planes) / 6), avgOf = (i) => Number((o.avgs || {})[i]) || Number(o.avg) || 0; if (!n) add("stop", "Enter how many bombers lay mines. It takes six for one die.", "41.39A"); r.mines = Array.from({ length: Math.min(20, n) }, (_, i) => { const avg = avgOf(i), need = mineTop(avg), d = Number((o.dice || {})[i]); return { i, avg, need, die: isD6(d) ? d : null, hit: isD6(d) && d <= need }; }); if (r.mines.some((x) => !x.avg)) add("stop", "Enter their average bomb load.", "41.39A"); else if (r.mines.some((x) => x.need && x.die == null)) add("stop", "Roll one die for each six bombers.", "41.39A"); }
    if (["sInf", "sTanks"].includes(what) && ok) { if (!targets.length) add("stop", `No ${what === "sInf" ? "infantry" : "armor"} of ours is at ${E.airPlace(at)}.`); else if (!unit) add("stop", "Choose the unit they strafe.", "40.61"); } if (isTruck && ok) { if (!targets.length) add("stop", `No trucks of ours are at ${E.airPlace(at)}.`); else if (!unit && !targets.some(E.isConvoy)) add("stop", "Choose the unit whose trucks they attack.", "41.32"); }
    if (what === "bUnits" && hex) {
      r.units = fighting(game, hex).map((u) => ({ u, cls: E.classOf(game, u.id), cost: weightOf(game, u) })); r.picks = r.units.filter((x) => o.pin[x.u.id]); r.used = sum(r.picks, (x) => x.cost); if (!r.units.length) add("stop", `No combat units of ours are at ${hex}.`);
      if (rolledIt) { if (r.used > res) add("illegal", `The result pins ${fmt(res)}. These count as ${fmt(r.used)}: a tank or gun unit counts as two.`, "41.31"); const more = r.units.some((x) => !o.pin[x.u.id] && x.cls === o.cls && x.cost <= res - r.used); if (more) add("note", `${fmt(res - r.used)} more may be pinned. The enemy chooses among the ${{ infantry: "infantry", armor: "tank", gun: "gun" }[o.cls]} units, as for a barrage.`, "41.31, 12.2"); }
      if (o.cls === "armor") add("note", "One is taken off the result against armor.", "41.5"); if (city && fort >= 3) add("illegal", "Units in a Level 3 city ignore pins.", "25.24");
    }
    if (what === "sTanks" && game.side === "cw") add("illegal", "Only the Commonwealth Hurricane IID strafes tanks.", "40.65");
    const afloat = what === "bShips" && ok ? E.fleetAt(game, at) : [], known = what === "bShips" && game.side === "cw" && Object.keys(E.fleetBook(game).ships).length > 0; if (known && ok && !afloat.length) add("stop", `No ship of ours is at ${E.airPlace(at)}.`);
    if (rolledIt) {
      if (afloat.length) { r.share = share(E.shipTargets(game, at), res, o.lose); r.word = "Damage Points"; }
      if (isTruck) { r.share = share(truckParts(unit ? [unit] : targets.filter(E.isConvoy)), res, o.lose); r.word = "Truck Points"; } if (what === "sInf" && unit) { r.share = share(unit.groups.map((x, i) => ({ id: `${unit.id}.${i}`, u: unit, i, name: x.w ? REF.weapons[x.w].name : "Infantry", size: x.toe })).filter((x) => x.size > 0), res, o.lose); r.word = "TOE"; }
      if (what === "sTanks" && unit && !/^d:/.test(unit.id) && (p.total != null || !res)) { r.share = shareArmor(armorParts(game, unit), p.total || 0, o.lose); r.word = "Armor Protection Points"; }
      if (what === "bFlak" && hex) { r.share = share(E.ourGuns(game, hex).filter((x) => !x.only).map((x) => ({ id: x.id, u: x.u, i: +x.id.split(".").pop(), name: x.name, size: x.toe })), res, o.lose); r.word = "TOE"; if (!r.share.parts.length) add("stop", `No flak of ours is at ${hex}.`); }
      if (what === "bDump") { r.pct = res; r.share = share(truckParts(truckTargets(game, at).filter(E.isConvoy)), Math.ceil(res / 10), o.lose); r.word = "Truck Points"; } if (what === "sDump") r.pct = 10 * res;
      if (what === "bField" || what === "sPlanes") { const g = grounded(game, at, boat), all = sum(g, (x) => x.size), fl = E.airField(game, at, boat); r.field = fl; r.levels = what === "bField" && fl && Number.isFinite(fl.level) ? Math.min(res, fl.level) : 0; r.keep = !!fl && ["box", "sea"].includes(fl.kind); const lost = what === "bField" ? Math.floor(0.1 * (r.levels || (fl && fl.level ? res : 0)) * all + 1e-9) : p.total || 0; r.share = share(g, lost, o.lose); r.word = "planes"; }
      if (r.share && !r.share.ok) add("stop", r.word === "Armor Protection Points" ? `These have ${fmt(r.share.got)} Armor Protection Points. At least ${fmt(r.share.want)} must be lost.` : `The losses must add up to ${fmt(r.share.want)} ${r.word}. Now they make ${fmt(r.share.got)}.`);
    }
    if (what === "bField" || what === "sPlanes") { const fl = ok ? E.airField(game, at, boat) : null; if (ok && !fl && o.shell && o.shell.water) add("stop", "Only a flying boat alighting area is here. Guns cannot hit it.", "36.4"); else if (ok && !fl) add("stop", `We have no ${boat ? "flying boat facility" : "airfield or landing strip"} at ${E.airPlace(at)}.`, "36.0"); else if (what === "sPlanes" && !grounded(game, at, boat).length) add("stop", `No planes of ours are on the ground at ${E.airPlace(at)}.`); }
    if (what === "bDump" || what === "sDump") { const st = hex && game.stocks[hex]; if (hex && E.endless(game, hex)) add("note", "This is an unlimited source. Nothing is taken off.", "54.11"); else if (hex && !SUPPLIES.some((s) => (st || {})[s] > 0) && !landedAt(game, hex).length) add("stop", `We have no supplies lying at ${hex}.`); }
    if (what === "bFort" && hex && !fort && !(E.facilityRaw(game, hex) && !city)) add("stop", `${hex} has no Fortification Level left, and no temporary repair facility.`, "41.37"); if (what === "sPipe" && hex && placeAt(game, hex).pipe !== "pipe") add("note", `No pipeline is recorded at ${hex}.`, "40.67"); if (what === "bShips" && ok && !known) add("note", game.side === "cw" ? "No fleet is on your books. Set it up under Ports, Warships, or take the Damage Points off yourself." : "Take the Damage Points off the Gun Rating yourself.", "30.34"); if (what === "bRoad" && hex && E.worksAt(game, hex)[o.line === "rail" ? "rail" : "road"] === "cut") add("stop", `The ${o.line === "rail" ? "railroad" : "road"} at ${hex} is already destroyed.`);
    return E.action(game, o.shell ? `Enemy guns at ${ok ? E.airPlace(at) : "?"}: ${E.AIMS[o.shell.aim].name.toLowerCase()}` : `Enemy attack${ok ? ` at ${E.airPlace(at)}` : ""}${o.night ? " at night" : ""}: ${m.name.toLowerCase()}`, issues, (n, lines) => {
      if (what === "bMine") { const k = r.mines.filter((x) => x.hit).length; lines.push(k ? `${some(k, "mine")} laid` : "No mines laid"); return wreck(n, what, at, k, o, lines); }
      if (sunk) { lines.push(rolled(p)); sunk.change(n); lines.push(sunk.title, ...sunk.lines); return; }
      const list = r.share ? r.share.parts.filter((x) => x.lost) : []; const endless = r.pct && E.endless(n, hex); lines.push(`${rolled(p)}: ${endless ? `${what === "bDump" && r.share.got ? `${some(r.share.got, "Truck Point")} of convoys there lost. ` : ""}Nothing is taken off an unlimited source` : what === "bField" && res ? `${r.keep ? "the capacity does not change (41.84)" : `${some(r.levels, "capacity level")} lost`}, and ${some(r.share.got, "plane")} of those on the ground` : meaning(what, res, p.total, o.cls, o.line)}`);
      if (what === "bUnits") for (const x of r.picks) { n.units[x.u.id].flags.pinned = true; lines.push(`${x.u.name} is pinned for the rest of the stage (41.9)`); }
      if (afloat.length) E.hurtShips(n, list, lines);
      if (isTruck) loseTrucks(n, list, lines);
      if (what === "sInf") { const rides = E.inPlace(game, topOf(game, unit).id).some((x) => x.u.id === unit.id && E.rides(x)); for (const x of list) E.dropToe(n, x.u.id, x.i, x.lost, lines, "lost"); const k = sum(list, (x) => x.lost); if (rides && k) loseRides(n, unit.id, k, lines); }
      if (what === "sTanks") { for (const x of list) E.dropToe(n, x.u.id, x.i, x.lost, lines, "lost", true); if (/^d:/.test(unit.id)) E.exposeDummies(n, [hex], lines); }
      if (what === "bFlak") for (const x of list) E.dropToe(n, x.u.id, x.i, x.lost, lines, "destroyed");
      if (r.pct && !endless) { const st = E.stockOf(n, hex), gone = []; for (const s of SUPPLIES) if (have(n, hex, s) !== Infinity) { const x = Math.min(Number(st[s]) || 0, up((Number(st[s]) || 0) * r.pct / 100)); if (x) { E.takeStock(n, hex, s, x); gone.push(`${fmt(x)} ${NAMES[s]}`); } } if (gone.length) lines.push(`Lost at ${hex}: ${gone.join(", ")}`); loseLanded(n, hex, r.pct, lines); }
      if (what === "bDump") loseTrucks(n, list, lines);
      if (what === "bField" && r.levels) { const left = r.field.level - r.levels; if (hex) { const a = E.setWork(n, hex, boat ? "boat" : "air", { type: r.field.type, level: Math.max(0, Math.min(r.field.max, (E.worksAt(n, hex)[boat ? "boat" : "air"] || { level: r.field.max }).level - r.levels)) }); a.change(n); lines.push(a.title); } else { const b = K.airRef(n); b.off = { ...b.off, [at]: left }; lines.push(`${r.field.name}: capacity ${fmt(r.field.level)} to ${fmt(left)}`); } }
      if (what === "bField" || what === "sPlanes") loseGrounded(n, list, what === "sPlanes", lines);
      wreck(n, what, at, res, o, lines);
    }, { r, targets, unit });
  }

  /* ---------- reconnaissance of a hex (42.2) ---------- */
  const learned = (n) => { const r = A.scout.filter((x) => x[0] <= n).pop(); return r[1] == null ? Infinity : r[1]; }, planesAdd = (n) => Math.floor(n / 4);
  const scoutOdds = (planes) => { const l = [1, 2, 3, 4, 5, 6].map((d) => learned(d + planesAdd(planes))), m = new Map(); for (const x of l) m.set(x, (m.get(x) || 0) + 1); return [...m].map(([v, k]) => [v, k / 6]); };
  function scoutThem(game, o) {
    const [issues, add] = E.issueList(), f = E.air(game).out.find((x) => x.id === +o.id), now = f ? E.flightNow(game, f) : { n: 0 }; if (!f || f.what !== "recon") { add("stop", "Choose a reconnaissance mission."); return E.action(game, "Reconnaissance", issues, () => {}, {}); }
    if (!now.n) add("stop", "No planes are left on this mission."); if (f.hit) add("illegal", "This mission has already reported.", null); const die = Number(o.die), told = isD6(die) ? learned(die + planesAdd(now.n)) : null, list = o.seen.filter((x) => String(x.name || "").trim() || x.type); if (told == null) add("stop", "Roll one die.", "42.27");
    if (E.air(game).out.some((x) => x.to === f.to && !!x.night === !!f.night && M[x.what].group === "Bombing")) add("illegal", "A hex that is being bombed may not be scouted.", "42.25"); if (inCity(game, f.to)) add("illegal", "Major Cities may not be scouted from the air.", "42.22"); if (told != null && list.length > told) add("illegal", `The enemy tells you of ${told ? some(told, "unit") : "no unit"}.`, "42.27");
    if (list.some((x) => x.toe !== "" && x.toe != null)) add("note", "The TOE they tell may be wrong by up to 2 either way.", "42.24"); const typeText = (t) => (E.PATROL_TYPES.find((x) => x[0] === t) || ["", "Unknown"])[1];
    return E.action(game, `Reconnaissance of ${E.airPlace(f.to)}`, issues, (n, lines) => {
      n.air.out.find((x) => x.id === f.id).hit = true; lines.push(`${some(now.n, "plane")}, rolled ${die}${planesAdd(now.n) ? ` +${planesAdd(now.n)}` : ""}: ${told === Infinity ? "every unit in the hex" : told ? `${some(told, "unit")}, tanks first, then infantry, then artillery` : "nothing learned"}`);
      for (const x of list) { const a = E.noteEnemy(n, { hex: f.to, name: String(x.name || "").trim() || typeText(x.type), type: x.type || "other", mot: !!x.mot, toe: x.toe === "" || x.toe == null ? null : Number(x.toe) }); if (!a.blocked) { a.change(n); lines.push(`${a.title}. ${a.lines.join(". ")}`); } }
    }, { told, planes: now.n, flight: f, odds: scoutOdds(now.n) });
  }
  /** The enemy scouts one of our hexes: how many units we must name, and which. */
  function scoutUs(game, o) {
    const [issues, add] = E.issueList(), hex = E.warPlace(o.place), n0 = whole(o.planes), die = Number(o.die), told = isD6(die) && n0 ? learned(die + planesAdd(n0)) : null, ORDER = { armor: 0, infantry: 1, gun: 2 }; if (!validHex(hex)) add("stop", "Enter the hex they scout."); if (!n0) add("stop", "Enter how many planes got through."); else if (told == null) add("stop", "Roll one die.", "42.27"); if (inCity(game, hex)) add("illegal", "Major Cities may not be scouted from the air.", "42.22"); if (validHex(hex) && ["sandstorm", "rainstorm"].includes(E.weatherAt(game, hex))) add("illegal", `There is a ${E.weatherAt(game, hex)} at ${E.airPlace(hex)}.`, "37.22");
    const all = validHex(hex) ? [...E.recon(game).dummies.filter((d) => d.hex === hex).map((d) => ({ name: d.name, cls: "armor", toe: 3, dummy: true })), ...fighting(game, hex).map((u) => ({ name: u.name, cls: E.classOf(game, u.id), toe: E.toeOf(u) }))].sort((a, b) => ORDER[a.cls] - ORDER[b.cls] || (a.dummy ? 1 : 0) - (b.dummy ? 1 : 0)) : [], tell = told == null ? [] : all.slice(0, told);
    return E.action(game, `Enemy planes scout ${validHex(hex) ? E.airPlace(hex) : "us"}`, issues, (n, lines) => { lines.push(`${some(n0, "plane")}, rolled ${die}: ${told === Infinity ? "every unit" : told ? some(told, "unit") : "nothing"}`); for (const x of tell) lines.push(`Told: ${x.name}, ${{ armor: "tanks", infantry: "infantry", gun: "guns" }[x.cls]}, ${fmt(x.toe)} TOE${x.dummy ? " (Dummy Tanks)" : ""}`); }, { told, tell, all });
  }

  /* ---------- cargo by air (42.3, 42.4) ---------- */
  const LIFTS = new Set(["lift", "drop"]);
  /** Transports with room to fill: missions in the air, and planes that stayed at the other end. */
  function haulers(g) {
    const a = E.air(g), out = a.out.filter((f) => LIFTS.has(f.what)).map((f) => { const all = E.crewsOf(g, f.id), now = E.flightNow(g, f); return { id: `f${f.id}`, what: f.what, to: f.to, done: f.haul || [], go: now.n, sets: f.sets || all.map((x) => ({ t: x.l.t, row: x.l.row || 0, n: x.l.n, at: x.l.at })), left: (b) => sum(all.filter((x) => x.l.at === b), (x) => x.l.n), on: (b) => sum(all.filter((x) => x.l.at === b && !x.l.back), (x) => x.l.n), bases: Object.keys(f.far || {}) }; });
    return [...out, ...(a.hold || []).filter((h) => h.at === stageKey(g)).map((h) => { const n = sum(h.sets, (x) => x.n); return { id: `h${h.id}`, what: "stay", to: h.to, done: h.haul || [], go: n, sets: h.sets, left: (b) => sum(h.sets.filter((x) => x.at === b), (x) => x.n), on: (b) => sum(h.sets.filter((x) => x.at === b), (x) => x.n), bases: [...new Set(h.sets.map((x) => x.at))] }; })];
  }
  /** Tons left once these TOE points have planes, or null if they do not fit. A plane carries points or tons, not both (42.31). */
  function roomFor(sets, toe) {
    const list = sets.map((x) => ({ ...(E.planeOf(x.t).rows[x.row].lift || { toe: 0, tons: 0 }), n: x.n })).sort((a, b) => (b.toe ? b.toe / (b.tons || 0.001) : -1) - (a.toe ? a.toe / (a.tons || 0.001) : -1)); let left = toe; for (const x of list) if (left > 1e-9 && x.toe) { const k = Math.min(x.n, up(left / x.toe)); x.n -= k; left -= k * x.toe; } return left > 1e-9 ? null : sum(list, (x) => x.n * (x.tons || 0));
  }
  const AIRBORNE = /Ramcke|Folgore|Airborne|Parachut|Fallsch|Special Air Service/i, isAirborne = (u) => AIRBORNE.test(`${u.ref || ""} ${u.name}`);
  /** May this unit fly (42.37)? */
  function mayFly(g, u) { if (u.rp || u.hq || E.isConvoy(u) || u.cls === "squad") return false; return isAirborne(u) || (["infantry", "recce"].includes(u.cls) && ["foot", "motorcycle"].includes(u.mob) && !u.groups.some((x) => x.w && x.toe && REF.weapons[x.w].cat === "tank")); }
  const boxAt = (n, key) => (validHex(key) ? null : ["Tripoli", "Tunis"].includes(key) && E.sea(n).box[key] ? key : ""), liftable = (g, from) => (validHex(from) ? Object.values(g.units).filter((u) => hexOf(g, u) === from && E.toeOf(u) > 0 && mayFly(g, u)) : []);
  function airCargo(game, o) {
    const [issues, add] = E.issueList(), h = haulers(game).find((x) => x.id === o.id); if (!h) { add("stop", "Choose the transports."); return E.action(game, "Cargo by air", issues, () => {}, { units: [], bases: [] }); }
    const bases = h.bases.filter((b) => !h.done.includes(b)), from = bases.includes(o.from) ? o.from : bases[0] || "", sets = h.sets.filter((x) => x.at === from), drop = h.what === "drop", amt = Object.fromEntries(SUPPLIES.map((s) => [s, whole(o.amt[s])])), units = liftable(game, from), men = units.filter((u) => o.units[u.id]), toe = sum(men, (u) => E.toeOf(u)), tons = sum(SUPPLIES, (s) => amt[s] * TONS[s]), room = roomFor(sets, toe), sent = sum(sets, (x) => x.n), go = h.on(from), back = h.left(from) - go, lost = Math.max(0, sent - go - back);
    const r = { h, bases, from, units, men, toe, tons, most: { toe: sum(sets, (x) => x.n * (E.planeOf(x.t).rows[x.row].lift || { toe: 0 }).toe), tons: roomFor(sets, 0) }, room, lost, back }; if (!bases.length) add("stop", "The cargo of these planes is already recorded."); else if (!toe && !tons) add("stop", "Choose what they carry.");
    if (room == null) add("illegal", `${fmt(toe)} TOE points do not fit. These planes carry at most ${fmt(r.most.toe)}.`, "42.31"); else if (tons > room + 1e-6) add("illegal", `These planes have room for ${fmt(Math.round(room * 10) / 10)} tons${toe ? " beside the men" : ""}. This is ${fmt(Math.round(tons * 10) / 10)}.`, "42.31");
    const onMap = validHex(from), box = boxAt(game, from), got = (s) => (onMap ? have(game, from, s) : box && s !== "water" ? Number(E.sea(game).box[box][s]) || 0 : Infinity); for (const s of SUPPLIES) if (amt[s]) { if (got(s) < amt[s]) add("stop", `${E.airPlace(from)} has ${fmt(got(s))} ${NAMES[s]}.`); else if (onMap && got(s) !== Infinity) { const fresh = sum(((game.fresh || {})[from] || []).filter((b) => b.s === s), (b) => b.n); if (got(s) - fresh < amt[s]) add("illegal", `Cargo must start the stage with the planes. ${fmt(fresh)} ${NAMES[s]} at ${from} came this stage.`, "42.32"); } }
    if (onMap === false && !box && tons) add("note", `Supplies at ${E.airPlace(from)} are not on the app's books.`, "36.5");
    for (const u of men) { if (u.stage.moved || u.stage.went || u.stage.flown) add("illegal", `${u.name} has already moved. It must start the stage with the planes.`, "42.32"); if (E.truckTotal(u)) add("illegal", `${u.name} still has trucks. Only infantry without trucks may fly.`, "42.37"); if (drop) { if (!isAirborne(u)) add("illegal", `${u.name} is not an airborne unit.`, "42.41"); if (u.dropped != null && E.ordOf(game) - u.dropped < 12) add("illegal", `${u.name} was dropped less than 12 stages ago.`, "42.48"); } if (u.flags.pinned) add("illegal", `${u.name} is pinned.`, "41.91"); if (u.flags.working || u.stage.train) add("illegal", `${u.name} is building or training and may not leave.`, "17.33, 24.12"); }
    const to = h.to, ours = validHex(to) && Object.values(game.units).some((u) => hexOf(game, u) === to); if (drop) { if (amt.fuel) add("illegal", "Fuel may not be dropped.", "42.46"); if (amt.water) add("illegal", "Only ammunition and stores may be dropped.", "42.46"); if (o.zoc && men.length) add("illegal", "Units may not be dropped into an enemy Zone of Control.", "42.43"); if (o.zoc && tons && !ours) add("illegal", "Beside the enemy, supplies may be dropped only into a hex we occupy.", "42.46"); }
    else if (men.length) add("note", "They may not move or attack by choice for the rest of the stage.", "42.34");
    if (validHex(to) && tons) { const cap = E.capacity(game, to); if (cap) for (const s of SUPPLIES) if (amt[s] && (Number((game.stocks[to] || {})[s]) || 0) + landedOf(game, to, s) + amt[s] > cap[s]) add("illegal", `${to} may hold ${fmt(cap[s])} ${NAMES[s]}${E.isDump(game, to) ? "" : " without a dump"}.`, "54.13"); }
    if (lost && (toe || tons)) add("cost", `${some(lost, "plane")} of ${fmt(sent)} from ${E.airPlace(from)} shot down: that share of the cargo is lost with ${lost === 1 ? "it" : "them"}.`, "42.3"); if (back && men.length) add("cost", `${some(back, "plane")} turned back. The app keeps a unit in one hex, so move the points those planes carried back by hand.`, null);
    const split = (x) => E.spreadLoss([{ size: go }, { size: back }, { size: lost }].map((y) => ({ size: y.size * 1e6 })), x);
    return E.action(game, `${drop ? "Airdrop at" : "Flown to"} ${E.airPlace(to)}: ${[toe ? `${fmt(toe)} TOE` : "", tons ? `${fmt(Math.round(tons * 10) / 10)} tons` : ""].filter(Boolean).join(" and ") || "nothing"}`, issues, (n, lines) => {
      const a = K.airRef(n), x = h.id[0] === "f" ? a.out.find((y) => `f${y.id}` === h.id) : (a.hold = a.hold.map((y) => ({ ...y }))).find((y) => `h${y.id}` === h.id); x.haul = [...(x.haul || []), from]; if (h.id[0] === "f" && h.bases.every((b) => x.haul.includes(b))) x.hit = true;
      for (const s of SUPPLIES) if (amt[s]) { const [there, , gone] = split(amt[s]); const out = there + gone; if (onMap) E.takeStock(n, from, s, out); else if (box && s !== "water") { n.sea = E.sea(n); n.sea.box = { ...n.sea.box, [box]: { ...n.sea.box[box] } }; n.sea.box[box][s] -= out; }
        if (there) { if (!drop && (validHex(to) || (boxAt(n, to) && s !== "water"))) { const old = a.land || [], same = old.find((y) => y.to === to && y.s === s); a.land = same ? old.map((y) => (y === same ? { ...y, n: y.n + there } : y)) : [...old, { to, s, n: there }]; } else if (validHex(to)) { const st = E.stockOf(n, to); st[s] = (Number(st[s]) || 0) + there; } } lines.push(`${fmt(there)} ${NAMES[s]} ${drop ? "dropped at" : "landed at"} ${E.airPlace(to)}${gone ? `, ${fmt(gone)} lost on the way` : ""}`); }
      if (tons && !drop) lines.push("They are added at the end of the stage, and may be used from the next Organization Phase (42.35)");
      for (const u0 of men) { const u = n.units[u0.id], gone = split(E.toeOf(u0))[2]; if (gone) { const parts = u.groups.map((y, i) => ({ i, size: y.toe })), cut = E.spreadLoss(parts, gone); cut.forEach((k, i) => { if (k) E.dropToe(n, u.id, i, k, lines, "lost with their planes"); }); }
        u.hex = validHex(to) ? to : ""; E.partSas(n, u); if (u.parent) { u.parent = null; } u.stage.contact = "none"; u.stage.went = true; u.stage.flown = drop ? "drop" : "lift"; if (drop) { u.stage.own += 5; u.dropped = E.ordOf(n); if (E.commandoKind && E.commandoKind(u) === "sas") { u.landed = 3; u.flags.noWater = false; lines.push(`${u.name} is in supply for three stages, this one included (27.84)`); } } lines.push(`${u.name} ${drop ? "drops at" : "lands at"} ${E.airPlace(to)}${drop ? " and counts 5 CP spent" : ""}`); }
    }, r);
  }

  Object.assign(E, { grounded, loseGrounded, loseTrucks, hitWorks: wreck, hitWords: meaning, shareLoss: share, hitAs: asOf, newHit, newRaid, newCargo, strike, shiftFor, hitOdds, mineSets, isRaid, hitThem, hitUs, hitTargets: targetsFor, raidKinds, scoutThem, scoutUs, scoutOdds, haulers, airCargo, landedAt, landedOf, loseLanded, dropLanded, mayFly });
})(typeof window !== "undefined" ? window : globalThis);
