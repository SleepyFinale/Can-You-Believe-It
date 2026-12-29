/* Construction (24, 25, 26, 52.2): minefields, fortifications, roads, railroads, pipelines, repair and air facilities.
 * game.works.hexes holds what stands in each hex, as far as it differs from the printed map; game.works.jobs the work under way.
 * Pipelines and repair facilities stay in game.places, where the supply and repair pages read them. */
(function (root) {
  "use strict";
  const E = root.CNA, { REF, sum, fmt, normHex, validHex, topOf, placeAt, stageKey, weatherAt } = E, B = REF.building, DEEP = ["Alexandria", "Cairo"];
  const rulesOf = (g) => ({ ...E.defaultRulings(), ...g.rulings }), hexOf = (g, u) => normHex(topOf(g, u).hex), worked = (u) => u.stage.own + u.stage.enemy > 0;
  const TOP3 = new Set(REF.places.filter((p) => DEEP.includes(p.name)).flatMap((p) => p.hexes)), NAMES = { ammo: "ammunition", fuel: "fuel", stores: "stores", water: "water" };

  /* What the player can choose. `id` is the row of the Construction Chart, or a function that finds it. */
  const KINDS = {
    mine: { id: "real_minefield_build", name: "Minefield" }, dummy: { id: "dummy_minefield_build", name: "Dummy minefield" }, clear: { id: "clear", name: "Clear a minefield", wreck: true, ruin: true },
    fort: { id: (g, hex) => { const f = fortAt(g, hex); return f.level < f.top ? "fortification_level_rebuild" : "fortification_level_build"; }, name: "Fortification level" },
    road: { id: "road_build", name: "Road, new or repaired", many: true }, rail: { id: "railroad_build", name: "Railroad, new" }, railfix: { id: "railroad_rebuild", name: "Railroad, repaired", many: true }, cutrail: { id: "cut_rail", name: "Destroy a railroad hex", wreck: true, ruin: true },
    pipe: { id: "water_pipeline_build", name: "Water pipeline" }, cutpipe: { id: "cut_pipe", name: "Destroy a water pipeline", wreck: true, ruin: true },
    shop: { id: "temporary_repair_facility_build", name: "Temporary repair facility" }, shopfix: { id: "repair_facility_rebuild", name: "Repair a damaged repair facility" }, strip: { id: "dismantle", name: "Dismantle a temporary repair facility", wreck: true },
    landing: { id: "air_landing_strip_build", name: "Air landing strip" }, airfield: { id: "airfield_build", name: "Airfield" }, airfix: { id: "airfield_level_rebuild", name: "Airfield, one level repaired" },
    alight: { id: "flying_boat_alighting_area_build", name: "Flying boat alighting area" }, basin: { id: "flying_boat_basin_build", name: "Flying boat basin" }, basinfix: { id: "flying_boat_basin_level_rebuild", name: "Flying boat basin, one level repaired" },
  };
  const AIR = { landing: ["air", "strip", 1], airfield: ["air", "airfield", 6], alight: ["boat", "alighting area", 1], basin: ["boat", "basin", 3] }, SIZE = { strip: 1, airfield: 6, "alighting area": 1, basin: 3 };

  /* ---------- what stands where ---------- */
  const works = (g) => g.works || { hexes: {}, jobs: [] };
  const worksRef = (n) => (n.works = n.works || { hexes: {}, jobs: [] });
  const worksAt = (g, hex) => works(g).hexes[hex] || {};
  function hexRef(n, hex) { const w = worksRef(n); return (w.hexes[hex] = w.hexes[hex] || {}); }
  function tidy(n) { const h = worksRef(n).hexes; for (const [k, w] of Object.entries(h)) { for (const x of Object.keys(w)) if (w[x] == null || w[x] === "") delete w[x]; if (!Object.keys(w).length) delete h[k]; } }
  E.workRef = hexRef;
  /** Fortification Level now and at its best (25.12, 25.13, 24.45). */
  function fortAt(g, hex) {
    const w = worksAt(g, hex), city = placeAt(g, hex).kind === "city", base = city ? (TOP3.has(hex) ? 3 : 2) : 0, level = w.fort == null ? base : w.fort;
    return { level, top: city ? base : Math.max(level, w.top || 0), city };
  }
  /** What bombing took from a city, for its repair facility: 0 to 2. A facility still to be rebuilt counts 1 (22.34a, 24.84). */
  const cityLoss = (g, hex) => { const f = fortAt(g, hex); return f.city ? Math.max(Math.min(2, f.top - f.level), worksAt(g, hex).hit ? 1 : 0) : 0; };
  const jobsAt = (g, hex) => works(g).jobs.filter((j) => j.hex === hex || j.hexes.includes(hex));
  const active = (g, j) => j.at === stageKey(g);
  const jobOf = (g, id) => works(g).jobs.find((j) => active(g, j) && j.crew.includes(id));

  /* ---------- the map: do two hexes touch? ---------- */
  /** Odd rows sit half a hex to the left. Hexes on different maps cannot be compared: null. */
  function touching(a, b) {
    if (E.map && validHex(a) && validHex(b)) return E.map.touch(a, b);
    if (a[0] !== b[0]) return null;
    const p = [a, b].map((h) => { const r = +h.slice(1, 3); return [r, +h.slice(3) - (r % 2 ? 0.5 : 0)]; }), dr = Math.abs(p[0][0] - p[1][0]), dx = Math.abs(p[0][1] - p[1][1]);
    return dr === 0 ? dx === 1 : dr === 1 && dx === 0.5;
  }

  /* ---------- who may build ---------- */
  /** A member of a building crew: a land unit, or an SGSU of the air force. */
  const crewOf = (g, id) => g.units[id] || E.airCrew(g, id);
  /** What a unit counts as on the Construction Chart. */
  function skills(g, u) {
    if (u.cls === "sgsu") return u.side === "cw" ? ["sgsu", "commonwealth_sgsu"] : ["sgsu"];                          // 24.72, 35.16
    const out = [], toe = E.toeOf(u), code = E.codeOf(u); if (E.isConvoy(u) || u.rp || u.cls === "squad") return out;
    if (toe >= 1) out.push("any_unit_1plus_toe");
    if (/RR Construction/i.test(u.name)) { if (toe >= 1) out.push("nzrrc_company"); return out; }
    if (/Road Construction/i.test(u.name)) { if (toe >= 1) out.push("road_unit"); return out; }
    const sapper = u.cls === "engineer" || (!u.hq && (u.eng || /Engineer|Pioneer/i.test(u.name)));
    if (sapper && toe >= 1) out.push(/\b(Coy|Koy|Company)\b/i.test(u.name) || (code && code.company && !/\b(Bn|Battalion)\b/i.test(u.name)) ? "engineer_company" : "engineer_battalion", "any_engineer");
    if (u.hq && u.eng) { out.push("hq_with_engineering", "any_engineer"); if (u.side === "cw") out.push("commonwealth_hq_with_engineering"); }
    if (u.cls === "infantry" && !(code && code.company) && toe >= 3) out.push("infantry_battalion_3plus_toe");
    if (sum(u.groups.filter((x) => x.w === "cw|Scorpion"), (x) => x.toe) >= 6) out.push("scorpions", "tank_battalion_6plus_scorpion_toe");
    return out;
  }
  const WHO = { any_engineer: "an engineer unit or a headquarters with engineers", engineer_battalion: "an engineer battalion", engineer_company: "an engineer company", hq_with_engineering: "a headquarters with engineers", commonwealth_hq_with_engineering: "a Commonwealth headquarters with engineers",
    infantry_battalion_3plus_toe: "an infantry battalion of 3 or more TOE points", nzrrc_company: "a New Zealand railroad construction company", any_unit_1plus_toe: "any unit with a TOE point", tank_battalion_6plus_scorpion_toe: "a battalion with 6 or more Scorpions", sgsu: "an SGSU", commonwealth_sgsu: "a Commonwealth SGSU" };
  /** May this unit fill this place on the chart, for this kind of work? */
  function fills(g, u, want, kind) {
    const s = skills(g, u);
    if (s.includes("road_unit")) return kind === "road" && want === (rulesOf(g).sarc === "one" ? "engineer_company" : "engineer_battalion");             // 23.13
    if (s.includes("nzrrc_company") && kind !== "rail" && kind !== "railfix" && kind !== "cutrail") return false;
    if (kind === "cutrail" && s.includes("nzrrc_company")) return want === "any_engineer";
    if ((kind === "mine" || kind === "dummy") && s.includes("scorpions")) return want === "engineer_battalion";                                            // 23.15
    return s.includes(want);
  }
  /** The place on the chart this crew fills: { need, hexes }, the best one if several do. */
  function match(g, row, crew, kind) {
    const fit = (want, left) => !want.length || left.some((u, i) => fills(g, u, want[0], kind) && fit(want.slice(1), left.filter((_, k) => k !== i)));
    return row.any.map((want, i) => ({ want, need: row.need[i], hexes: row.hexes[i] })).filter((o) => o.want.length === crew.length && fit(o.want, crew)).sort((a, b) => b.hexes - a.hexes || a.need - b.need)[0] || null;
  }
  /** Units in a hex that could take part in this kind of work, alone or with another. */
  function workers(g, hex, kind) {
    const row = B.jobs[idOf(g, kind, hex)], wants = [...new Set(row.any.flat())];
    return [...Object.values(g.units), ...E.airCrews(g)].filter((u) => hexOf(g, u) === hex && wants.some((w) => fills(g, u, w, kind))).sort((a, b) => a.name.localeCompare(b.name));
  }
  const idOf = (g, kind, hex) => (typeof KINDS[kind].id === "function" ? KINDS[kind].id(g, hex) : KINDS[kind].id);
  const whoText = (row) => [...new Set(row.any.map((o) => o.map((w) => WHO[w]).filter(Boolean)).filter((o) => o.length).map((o) => (o.length === 2 && o[0] === o[1] ? "both New Zealand railroad construction companies" : o.join(" together with "))))].join(", or ");

  /** What the crew of a job has to satisfy, whether it starts or goes on. */
  function checkCrew(g, crew, hex, kind, add) {
    for (const u of crew) {
      const other = jobOf(g, u.id);
      if (hexOf(g, u) !== hex) add("stop", `${u.name} is not in ${hex}.`);
      if (other) add("illegal", `${u.name} is already at work: ${KINDS[other.kind].name.toLowerCase()} at ${other.hex}. One project at a time.`, "24.15");
      else if (u.flags.working) add("illegal", `${u.name} is already training or working in a port this stage.`, "24.15");
      if (pinnedNow(u) && !hardy(g, kind)) add("illegal", `${u.name} is pinned and may not work.`, "24.23");
      if (kind === "clear" ? u.stage.went : worked(u)) add("cost", `${u.name} has already ${kind === "clear" ? "moved" : "spent CP"} this stage, so this stage will not count.`, kind === "clear" ? "26.13" : "24.12");
    }
  }
  const pinnedNow = (u) => !!(u.flags.pinned || u.stage.pin || u.stage.wasPinned);
  /** Work that storms and pins leave alone, by house rule. */
  const hardy = (g, kind) => !!KINDS[kind].ruin && rulesOf(g).wreckStorm === "free";
  const stormy = (g, hex) => ["sandstorm", "rainstorm"].includes(weatherAt(g, hex));
  function checkSky(g, hex, kind, add, begin) {
    const w = weatherAt(g, hex); if (hardy(g, kind)) return; if (w !== "sandstorm" && w !== "rainstorm") return;
    if (begin && rulesOf(g).stormStart === "no") add("illegal", `Work may not start in a ${w}.`, "24.22"); else add("cost", `This stage will not count because of the ${w}. If a unit of the crew leaves the hex, all progress is lost.`, "24.22");
  }
  /** 24.46: nothing else is built where a fortification is going up. Halted work is not taking place. */
  function besideFort(g, hexes, kind, add, self) {
    if (KINDS[kind].wreck) return;
    for (const h of hexes) {
      const list = jobsAt(g, h).filter((j) => j !== self && !KINDS[j.kind].wreck && (j.kind === "fort" || kind === "fort")), on = list.filter((j) => active(g, j));
      if (on.length) add("illegal", `Other construction is under way at ${h}, and nothing may be built beside a fortification.`, "24.46"); else if (list.length) add("note", `Halted work at ${h} cannot go on at the same time as this.`, "24.46");
    }
  }
  const payers = (g, hex) => Object.values(g.units).filter((u) => !E.isConvoy(u) && hexOf(g, u) === hex);
  const avail = (g, hex, s) => { const x = E.have(g, hex, s); return x === Infinity ? x : x + sum(payers(g, hex), (u) => Number(u.cargo[s]) || 0); };
  const payAll = (n, hex, cost) => { const ids = payers(n, hex).map((u) => u.id); for (const [s, x] of Object.entries(cost)) if (x) E.pay(n, hex, ids, s, x); };
  const costText = (cost) => Object.entries(cost).filter(([, x]) => x).map(([s, x]) => `${fmt(x)} ${NAMES[s]}`).join(", ");
  const later = (g, k) => { const i = 3 * (g.gt - 1) + g.ops - 1 + k; return `GT ${Math.floor(i / 3) + 1}/${(i % 3) + 1}`; };
  const wetCost = (g, j) => { const hot = g.weather.kind === "hot", row = B.jobs[j.id]; return !hot || !row.water || E.have(g, j.hex, "water") === Infinity ? 0 : rulesOf(g).hotWork === "once" ? (j.wet ? 0 : row.water) : j.wet === stageKey(g) ? 0 : row.water; };

  /* ---------- starting work ---------- */
  /** `o`: kind, hex, ids (the crew), more (adjacent hexes, for roads and railroads), own (work in the crew's own hex too), terrain, coast, zoc. */
  function startWork(game, o) {
    const [issues, add] = E.issueList(), hex = normHex(o.hex), K = KINDS[o.kind], ok = validHex(hex), id = K && ok ? idOf(game, o.kind, hex) : null, row = id && B.jobs[id], crew = [...new Set(o.ids || [])].map((x) => crewOf(game, x)).filter(Boolean);
    if (!K) add("stop", "Choose what to do."); if (!ok) add("stop", "Enter the hex.");
    if (!row) return E.action(game, "Construction", issues, () => {}, { row: null });
    const p = placeAt(game, hex), w = worksAt(game, hex), f = fortAt(game, hex), ground = p.kind === "city" ? "major_city" : o.terrain || "clear", others = jobsAt(game, hex), hexes = K.many ? [...new Set([...(o.own === false ? [] : [hex]), ...(o.more || []).map(normHex).filter(Boolean)])] : [hex];
    if (!REF.terrain[ground]) { add("stop", `${hex} is a sea hex.`, "24.1"); return E.action(game, "Construction", issues, () => {}, { row: null }); }
    const fit = crew.length ? match(game, row, crew, o.kind) : null;
    if (!crew.length) add("stop", `Choose who works: ${whoText(row)}.`);
    else {
      checkCrew(game, crew, hex, o.kind, add);
      if (!fit) add("illegal", `${E.names(crew.map((u) => ({ u })))} cannot do this. It takes ${whoText(row)}.`, row.cases);
    }
    checkSky(game, hex, o.kind, add, true);
    if (o.zoc && !row.zoc) add("illegal", "Not in an enemy-controlled hex.", row.cases);
    if (row.yes.length && !["unbuilt_railroad", "destroyed_railroad", "unfinished_road", "coastal", "village"].includes(row.yes[0]) && o.kind !== "shop" && !row.yes.includes(ground)) add("illegal", `Not in ${REF.terrain[ground].name}. It may stand in ${row.yes.map((t) => REF.terrain[t].name).join(", ")}.`, row.cases);
    if (row.no.includes(ground)) add("illegal", `Not in ${REF.terrain[ground].name}.`, row.cases);
    if (row.yes[0] === "coastal" && !o.coast) add("illegal", "Only in a coastal hex. Tick the box if it is one.", "24.73");
    const builds = others.filter((j) => !KINDS[j.kind].wreck); besideFort(game, hexes, o.kind, add);
    const same = works(game).jobs.find((j) => j.hexes.some((h) => hexes.includes(h)) && ((KINDS[j.kind].many && K.many && j.kind === o.kind) || j.kind === o.kind || (["mine", "dummy"].includes(j.kind) && ["mine", "dummy"].includes(o.kind)) || (AIR[j.kind] && AIR[o.kind] && AIR[j.kind][0] === AIR[o.kind][0])));
    if (same) add("illegal", active(game, same) ? `This is already being done at ${same.hex}.` : `Work on this was begun at ${same.hex} and has halted. Resume it instead: its supplies are already paid.`, "24.15");
    if ((o.kind === "mine" || o.kind === "dummy") && w.mine) add("illegal", `${hex} already has a minefield.`, "24.35");
    if (o.kind === "clear" && !w.mine) add("stop", `No minefield is recorded at ${hex}. Enter it under Correct a hex.`);
    if (o.kind === "fort") {
      if (f.level >= (f.city ? f.top : 2)) add("illegal", f.city ? `${hex} is at its full Level ${f.top}.` : "Level 2 is the most that can be built.", f.city ? "24.48" : "24.41");
    }
    if (K.many) {
      if (!hexes.length) add("stop", "Enter which hexes to work on.");
      for (const h of hexes) {
        const at = worksAt(game, h); if (!validHex(h)) { add("stop", `"${h}" is not a hex number.`); continue; }
        if (h !== hex) { const t = touching(hex, h); if (t === false) add("illegal", `${h} is not next to ${hex}.`, o.kind === "road" ? "24.53" : "24.63"); else if (t === null) add("note", `${h} is on another map. Check that it touches ${hex}.`, "24.53, 24.63"); }
        if (o.kind === "road" && E.map && at.road !== "cut" && at.road !== "built" && E.map.land(h) && !E.map.unfinished(h)) add("illegal", `${h} has no unfinished road.`, "24.51"); if (o.kind === "road" && at.road === "built") add("illegal", `The road at ${h} is already built.`, "24.51"); if (o.kind === "railfix" && at.rail !== "cut") add("note", `${h} is not recorded as destroyed. Only destroyed track can be repaired.`, "24.61");
      }
      if (fit && hexes.length > fit.hexes) add("illegal", `This crew works on ${fit.hexes === 1 ? "one hex" : `${fit.hexes} hexes`} a stage.`, o.kind === "road" ? "24.53" : "24.63"); else if (hexes.length > 3 || hexes.filter((h) => h !== hex).length > 2) add("illegal", "At most the crew's own hex and two next to it.", o.kind === "road" ? "24.53" : "24.63");
      if (o.kind === "road") add("note", "Only hexes printed as unfinished road, or roads that were destroyed.", "24.51"); else add("note", "The Benghazi to Barce line may never be used.", "24.6");
    }
    if (o.kind === "rail") {
      if (game.side !== "cw") add("illegal", "Only the New Zealand railroad companies lay new track.", "24.61"); if (w.rail === "built" || p.pipe === "rail") add("illegal", `${hex} already has a railroad.`, "24.67"); else if (w.rail === "cut") add("illegal", `The track at ${hex} was destroyed. Repair it instead.`, "24.61");
      add("note", "Only the next hex on the unbuilt line from Mersa Matruh west to Tobruk. None may be skipped.", "24.67");
    }
    if (o.kind === "cutrail" && w.rail === "cut") add("illegal", `The track at ${hex} is already destroyed.`, "24.66");
    if (o.kind === "pipe") {
      if (!w.leak && (p.kind === "city" || p.pipe === "pipe" || E.piped(game, hex))) add("illegal", `${hex} already has water from ${p.kind === "city" ? "the city" : p.pipe === "rail" ? "the railroad" : "a pipeline"}.`, "52.21");
      if (works(game).jobs.some((j) => j.kind === "pipe" && active(game, j)) || works(game).piped === stageKey(game)) add("illegal", "Only one hex of pipeline may be built in a stage.", "52.24");
      const from = Object.entries(game.places || {}).some(([h, x]) => x.pipe && E.piped(game, h) && touching(hex, h)) || (E.railRecorded(game) && E.railWater(game) && [...E.railNet(game).wet].some((h) => touching(hex, h))) || REF.places.some((x) => x.city && x.hexes.some((h) => touching(hex, h)));
      if (!from) add("note", `It must join a Major City${E.railWater(game) ? ", a working railroad" : ""} or the end of a pipeline. None is recorded next to ${hex}.`, "52.21, 52.22");
    }
    if (o.kind === "cutpipe" && p.pipe !== "pipe") add("note", `No pipeline is recorded at ${hex}.`, "52.25");
    if (o.kind === "shop") {
      if (p.kind !== "city" && p.kind !== "village") add("illegal", `Only in a Major City or a village. If ${hex} is a village, set that on its page under Supplies.`, "24.85"); if (E.facilityRaw(game, hex)) add("illegal", `${hex} already has a repair facility.`, "24.85");
      const have = Object.values(game.places || {}).filter((x) => x.repair === "temp").length + works(game).jobs.filter((j) => j.kind === "shop").length; if (have >= 2) add("illegal", "A side may never have more than two temporary repair facilities, counting any being built.", "24.85");
    }
    if (o.kind === "shopfix") { if (!f.city) add("illegal", "Only a facility in a Major City is rebuilt. Elsewhere one that is hit is out of use for that stage only.", "24.84, 22.34b"); else if (!E.facilityRaw(game, hex)) add("illegal", `There is no repair facility at ${hex}.`, "24.84"); else if (!w.hit) add("illegal", `The facility at ${hex} does not need rebuilding.`, "24.84"); if (f.city && f.level < f.top) add("illegal", `First rebuild the city to Level ${f.top}. It is at Level ${f.level}.`, "24.84"); }
    if (o.kind === "strip" && E.facilityRaw(game, hex) !== "temp") add("illegal", `There is no temporary repair facility at ${hex}.`, "24.86");
    if (AIR[o.kind]) {
      const [box, type] = AIR[o.kind], now = w[box];
      if (box === "air" && DEEP[1] === (REF.places.find((x) => x.hexes.includes(hex)) || {}).name) add("illegal", "Every hex of Cairo is already an airfield.", "24.78");
      else if (now && SIZE[now.type] >= SIZE[type]) add("illegal", `${hex} already has ${/^a/.test(now.type) ? "an" : "a"} ${now.type}.`, "24.79"); else if (now) add("cost", `The ${now.type} may not be used until the work is done.`, "24.79");
    }
    if (o.kind === "airfix" && !(w.air && w.air.type === "airfield" && w.air.level < 6)) add("illegal", `No damaged airfield is recorded at ${hex}.`, "24.76"); if (o.kind === "basinfix" && !(w.boat && w.boat.type === "basin" && w.boat.level < 3)) add("illegal", `No damaged basin is recorded at ${hex}.`, "24.76");
    if (o.kind === "airfix" && builds.some((j) => AIR[j.kind] && AIR[j.kind][0] === "air")) add("illegal", "An air facility is already being built here.", "24.79");
    const cost = Object.fromEntries(Object.entries(row.cost).map(([s, x]) => [s, x * Math.max(1, hexes.length)])), wet = wetCost(game, { id, hex, wet: "" }), all = { ...cost, water: wet };
    for (const [s, x] of Object.entries(all)) if (x > avail(game, hex, s)) add("stop", `This takes ${fmt(x)} ${NAMES[s]}. ${hex} has ${fmt(avail(game, hex, s))}, not counting convoys.`, "24.13");
    const need = fit ? fit.need : Math.max(...row.need), spoiled = issues.some((i) => i.level === "cost" && /will not count/.test(i.text));
    return E.action(game, `${E.names(crew.map((u) => ({ u })))}: ${K.name.toLowerCase()} at ${hexes.join(", ")}`, issues, (n, lines) => {
      payAll(n, hex, all); const ws = worksRef(n), at = stageKey(n);
      ws.jobs.push({ id, fit: !!fit && fit.hexes >= hexes.length, n: ++n.seq, kind: o.kind, hex, hexes, crew: crew.map((u) => u.id), need, done: 0, at, wet: wet ? at : "", from: at }); if (o.kind === "pipe") ws.piped = at;
      for (const u of crew) crewOf(n, u.id).flags.working = true;
      const paid = costText(all); if (paid) lines.push(`Used at once: ${paid}`);
      lines.push(`Done at the start of ${later(game, need + (spoiled ? 1 : 0))} if the crew stays and ${o.kind === "clear" ? "does not move" : "spends no CP"}`);
    }, { row, need, cost: all, hexes, fit });
  }

  /* ---------- stopping and going on ---------- */
  const findJob = (g, k) => works(g).jobs.find((j) => j.n === +k);
  /** Everyone who worked on a job this stage, also those relieved by another crew: what they do still counts (24.12, 24.22). */
  const hands = (g, j) => [...new Set([...j.crew, ...(j.was && j.was.at === stageKey(g) ? j.was.ids : [])])];
  const strayed = (g, j) => hands(g, j).some((id) => !crewOf(g, id) || hexOf(g, crewOf(g, id)) !== j.hex);
  const spoiledBy = (g, j) => hands(g, j).map((id) => crewOf(g, id)).filter((u) => u && (j.kind === "clear" ? u.stage.went : worked(u)));
  /** Halted this stage in a storm, and part of the crew has left since. */
  const deserted = (g, j) => !active(g, j) && j.off === stageKey(g) && !hardy(g, j.kind) && stormy(g, j.hex) && strayed(g, j);
  /** The crew was right for the job when it began, and no longer is, through losses. */
  const tooWeak = (g, j) => { if (!j.fit) return false; const m = match(g, B.jobs[j.id], j.crew.map((id) => crewOf(g, id)).filter(Boolean), j.kind); return !m || m.hexes < j.hexes.length; };
  function free(n, j) { for (const id of j.crew) if (crewOf(n, id) && !crewOf(n, id).stage.train && !works(n).jobs.some((x) => x !== j && active(n, x) && x.crew.includes(id))) crewOf(n, id).flags.working = false; }
  /** Stop for now, or give the work up for good (24.16). */
  function stopWork(game, k, drop) {
    const [issues, add] = E.issueList(), j = findJob(game, k); if (!j) { add("stop", "Choose the work."); return E.action(game, "Stop work", issues, () => {}); }
    if (!drop && !active(game, j)) add("stop", "This work has already halted."); if (drop && !KINDS[j.kind].wreck) add("cost", "Its progress and supplies are lost.", "24.13");
    if (!drop && active(game, j)) {
      if (stormy(game, j.hex) && !hardy(game, j.kind)) add("cost", "There is a storm. If a unit of the crew leaves the hex this stage, all progress is lost.", "24.22");
      if (j.kind === "fort" && j.done && rulesOf(game).fortRun === "restart") add("cost", "Unless work resumes this stage, the three stages start again.", "24.42");
    }
    return E.action(game, `${KINDS[j.kind].name} at ${j.hex}: ${drop ? "given up" : "work halted"}`, issues, (n) => { const x = findJob(n, k); if (active(n, x)) free(n, x); if (drop) n.works.jobs = n.works.jobs.filter((y) => y !== x); else { x.was = { at: x.at, ids: hands(n, x) }; x.off = x.at; x.at = ""; } });
  }
  function resumeWork(game, k, ids, zoc) {
    const [issues, add] = E.issueList(), j = findJob(game, k), crew = [...new Set(ids || [])].map((x) => crewOf(game, x)).filter(Boolean); if (!j) { add("stop", "Choose the work."); return E.action(game, "Resume work", issues, () => {}); }
    const row = B.jobs[j.id], fit = crew.length ? match(game, row, crew, j.kind) : null, wet = wetCost(game, j); if (active(game, j)) add("stop", "This work is already going on.");
    if (deserted(game, j)) add("stop", "A unit of the crew left during the storm. All progress is lost: give this up and start again.", "24.22");
    if (zoc && !row.zoc) add("illegal", "Not in an enemy-controlled hex.", row.cases);
    if (!crew.length) add("stop", `Choose who works: ${whoText(row)}.`); else { checkCrew(game, crew, j.hex, j.kind, add); if (!fit) add("illegal", `${E.names(crew.map((u) => ({ u })))} cannot do this. It takes ${whoText(row)}.`, row.cases); else if (fit.hexes < j.hexes.length) add("illegal", `This crew works on ${fit.hexes === 1 ? "one hex" : `${fit.hexes} hexes`} a stage, and ${j.hexes.length} were begun.`, row.cases); }
    checkSky(game, j.hex, j.kind, add, false); if (wet > avail(game, j.hex, "water")) add("stop", `Hot weather: the work needs ${fmt(wet)} water. ${j.hex} has ${fmt(avail(game, j.hex, "water"))}.`, "24.21");
    if (j.kind === "pipe" && (works(game).jobs.some((x) => x !== j && x.kind === "pipe" && active(game, x)) || (works(game).piped === stageKey(game) && j.from !== stageKey(game) && j.off !== stageKey(game)))) add("illegal", "Only one hex of pipeline may be built in a stage.", "52.24");
    besideFort(game, j.hexes, j.kind, add, j);
    if (j.was && j.was.at === stageKey(game)) {
      const old = j.was.ids.filter((id) => !crew.some((u) => u.id === id)), did = spoiledBy(game, j).filter((u) => old.includes(u.id));
      if (did.length) add("cost", `${E.names(did.map((u) => ({ u })))} worked here this stage and has since ${j.kind === "clear" ? "moved" : "spent CP"}, so this stage will not count.`, "24.12");
      else if (old.length) add("note", "The earlier crew worked here this stage. If it spends CP or leaves in a storm, that still counts against the work.", "24.12, 24.22");
    }
    return E.action(game, `${KINDS[j.kind].name} at ${j.hex}: work resumed`, issues, (n, lines) => {
      const x = findJob(n, k); x.at = stageKey(n); x.off = ""; x.crew = crew.map((u) => u.id); x.fit = !!fit && fit.hexes >= x.hexes.length; if (fit) x.need = Math.max(x.done + 1, fit.need); if (wet) { payAll(n, j.hex, { water: wet }); x.wet = stageKey(n); lines.push(`${fmt(wet)} water for the hot weather`); }
      if (j.kind === "pipe") n.works.piped = stageKey(n); for (const u of crew) crewOf(n, u.id).flags.working = true; lines.push(`${x.done} of ${x.need} stages done before this one`);
    });
  }
  /** Active work that still lacks its hot-weather water this stage (24.21). */
  const thirsty = (g) => works(g).jobs.filter((j) => active(g, j) && wetCost(g, j) > 0);
  function waterWork(game, k) {
    const [issues, add] = E.issueList(), list = thirsty(game).filter((j) => k == null || j.n === +k); if (!list.length) add("stop", "No work needs water now.");
    const by = {}; for (const j of list) by[j.hex] = (by[j.hex] || 0) + wetCost(game, j); for (const [hex, x] of Object.entries(by)) if (x > avail(game, hex, "water")) add("stop", `Work at ${hex} needs ${fmt(x)} water. The hex has ${fmt(avail(game, hex, "water"))}.`, "24.21");
    return E.action(game, `Hot weather water for work at ${Object.keys(by).join(", ")}`, issues, (n, lines) => { for (const j of list) { const x = wetCost(game, j); payAll(n, j.hex, { water: x }); findJob(n, j.n).wet = stageKey(n); lines.push(`${j.hex}: ${fmt(x)} water`); } });
  }

  /* ---------- the end of a stage ---------- */
  function finish(n, j, lines) {
    const w = hexRef(n, j.hex), say = (t) => lines.push(`Finished: ${t}`), rail = (h) => setRail(n, h, "built");
    if (j.kind === "mine" || j.kind === "dummy") { w.mine = j.kind === "mine" ? "real" : "dummy"; say(`${j.kind === "mine" ? "a" : "a dummy"} minefield at ${j.hex}`); }
    else if (j.kind === "clear") { delete w.mine; say(`the minefield at ${j.hex} is gone`); }
    else if (j.kind === "fort") { const f = fortAt(n, j.hex); w.fort = Math.min(f.level + 1, f.city ? f.top : 2); say(`Fortification Level ${w.fort} at ${j.hex}`); if (!f.city) w.top = Math.max(f.top, w.fort); else if (w.fort === f.top) delete w.fort; }
    else if (j.kind === "road") { for (const h of j.hexes) hexRef(n, h).road = "built"; say(`road at ${j.hexes.join(", ")}`); }
    else if (j.kind === "rail" || j.kind === "railfix") { j.hexes.forEach(rail); say(`railroad at ${j.hexes.join(", ")}`); }
    else if (j.kind === "cutrail") { setRail(n, j.hex, "cut"); say(`the railroad at ${j.hex} is destroyed`); }
    else if (j.kind === "pipe") { const p = E.placeOf(n, j.hex); if (p.pipe === "rail" && !w.rail) w.rail = "built"; if (w.leak) { delete w.leak; say(`the water line at ${j.hex} runs again`); } else { p.pipe = "pipe"; say(`water pipeline at ${j.hex}`); }; }
    else if (j.kind === "cutpipe") { const p = E.placeOf(n, j.hex); if (p.pipe === "pipe") p.pipe = w.rail === "built" ? "rail" : ""; say(`the pipeline at ${j.hex} is destroyed. Hexes beyond it give no water until it is rebuilt`); }
    else if (j.kind === "shop") { E.placeOf(n, j.hex).repair = "temp"; delete w.hit; say(`temporary repair facility at ${j.hex}`); }
    else if (j.kind === "shopfix") { delete w.hit; say(`the repair facility at ${j.hex} works again`); }
    else if (j.kind === "strip" && E.facilityRaw(n, j.hex) !== "temp") lines.push(`There is no temporary repair facility left at ${j.hex} to dismantle`);
    else if (j.kind === "strip") { E.placeOf(n, j.hex).repair = "none"; delete w.hit; const s = E.stockOf(n, j.hex); s.stores += 120; s.fuel += 25; say(`the repair facility at ${j.hex} is dismantled, leaving 120 stores and 25 fuel`); }
    else if (AIR[j.kind]) { const [box, type, level] = AIR[j.kind]; w[box] = { type, level }; say(`${type} at ${j.hex}`); }
    else if (j.kind === "airfix" && !(w.air && w.air.type === "airfield")) lines.push(`There is no airfield at ${j.hex} to repair`);
    else if (j.kind === "basinfix" && !(w.boat && w.boat.type === "basin")) lines.push(`There is no basin at ${j.hex} to repair`);
    else if (j.kind === "airfix") { w.air.level = Math.min(6, w.air.level + 1); say(`the airfield at ${j.hex} is at capacity ${w.air.level}`); }
    else if (j.kind === "basinfix") { w.boat.level = Math.min(3, w.boat.level + 1); say(`the basin at ${j.hex} is at capacity ${w.boat.level}`); }
  }
  /** Change the track of a hex and its water line with it (52.22). `line` remembers what the map had: "made" none, "was" a working line now cut. */
  function setRail(n, hex, v) {
    const w = hexRef(n, hex), p = v === "built" || (n.places || {})[hex] ? E.placeOf(n, hex) : {}; w.rail = v;
    if (v === "cut") { if (p.pipe === "rail") { p.pipe = ""; if (w.line !== "made") w.line = "was"; } }
    else if (v === "built") { if (!p.pipe) { p.pipe = "rail"; w.line = w.line === "was" ? "" : "made"; } }
    else { if (w.line === "was" && !p.pipe) p.pipe = "rail"; if (w.line === "made" && p.pipe === "rail") p.pipe = ""; w.line = ""; }
  }
  /** Called when a stage ends, before the units' ledgers are cleared. Returns the units that go on working next stage. */
  function worksEnd(n, next, lines) {
    const going = [], rules = rulesOf(n); if (!n.works) return going;
    for (const j of [...n.works.jobs]) {
      if (!active(n, j)) {
        if (deserted(n, j)) { n.works.jobs = n.works.jobs.filter((x) => x !== j); lines.push(`${KINDS[j.kind].name} at ${j.hex}: a unit left during the storm. All progress is lost, and the work must be started again (24.22)`); }
        else if (j.kind === "fort" && j.done && rules.fortRun === "restart") { j.done = 0; lines.push(`${KINDS[j.kind].name} at ${j.hex}: no work this stage, so the three stages start again`); }
        continue;
      }
      const K = KINDS[j.kind], what = `${K.name} at ${j.hex}`, crew = j.crew.map((id) => crewOf(n, id)).filter(Boolean), here = crew.filter((u) => hexOf(n, u) === j.hex), gone = here.length < j.crew.length, sky = weatherAt(n, j.hex), storm = stormy(n, j.hex) && !hardy(n, j.kind);
      const cp = spoiledBy(n, j).length > 0, pinned = !hardy(n, j.kind) && hands(n, j).some((id) => crewOf(n, id) && pinnedNow(crewOf(n, id))), weak = !gone && tooWeak(n, j), dry = wetCost(n, j) > 0;
      if (storm && strayed(n, j)) { n.works.jobs = n.works.jobs.filter((x) => x !== j); lines.push(`${what}: a unit left during the ${sky}. All progress is lost, and the work must be started again (24.22)`); continue; }
      const why = gone ? "the crew is no longer there" : weak ? "losses left the crew unable to do this work" : cp ? (j.kind === "clear" ? "the crew moved" : "the crew spent CP") : storm ? `of the ${sky}` : pinned ? "the crew was pinned" : dry ? "it had no water in the hot weather" : "";
      if (why) {
        const back = j.kind === "fort" && (cp || gone) && rules.fortRun === "restart" && j.done > 0; if (back) j.done = 0;
        lines.push(`${what}: this stage does not count, because ${why}${back ? ". The three stages must be unbroken, so they start again" : ""}`);
      } else j.done++;
      if (j.done >= j.need) { finish(n, j, lines); n.works.jobs = n.works.jobs.filter((x) => x !== j); continue; }
      if (gone || weak) { j.at = ""; continue; }
      j.at = next; going.push(...j.crew); lines.push(`${what}: ${j.done} of ${j.need} stages done. The crew goes on`);
    }
    for (const [h, w] of Object.entries(n.works.hexes)) if (w.hit && w.hit !== "yes" && placeAt(n, h).kind !== "city") delete w.hit;          // 22.34b: only for that stage
    tidy(n); return going;
  }

  /* ---------- corrections and bad news ---------- */
  const FIELDS = { fort: "Fortification Level", mine: "Minefield", road: "Road", rail: "Railroad", hit: "Repair facility", air: "Air facility", boat: "Flying boat facility" };
  const MINES = { real: "ours", dummy: "ours, dummy", enemy: "enemy" };
  const said = (k, v) => (v == null || v === "" ? (k === "hit" ? "working" : k === "road" || k === "rail" ? "as printed" : "none") : k === "mine" ? MINES[v] : k === "rail" || k === "road" ? (v === "cut" ? "destroyed" : "built") : k === "hit" ? (v === "yes" ? "needs rebuilding" : "out of use this stage") : typeof v === "object" ? `${v.type}, capacity ${v.level}` : String(v));
  /** Record what stands in a hex, or what bombs and guns did to it. */
  function setWork(game, hex, k, v) {
    const [issues, add] = E.issueList(), h = normHex(hex); if (!validHex(h)) add("stop", "Enter the hex."); if (!FIELDS[k]) add("stop", "Choose what to change.");
    const now = k === "fort" ? fortAt(game, h).level : worksAt(game, h)[k];
    if (k === "fort" && validHex(h)) { const f = fortAt(game, h), most = f.city ? f.top : 2; if (!Number.isInteger(v) || v < 0 || v > most) add("stop", `Enter a level from 0 to ${most}.`); }
    return E.action(game, `${h}: ${FIELDS[k] || ""} ${said(k, now)} to ${said(k, v)}`, issues, (n, lines) => {
      const w = hexRef(n, h), f = fortAt(n, h);
      if (k === "fort") { w.fort = v; if (!f.city) { w.top = Math.max(f.top, v); if (!w.top) { delete w.fort; delete w.top; } } else { if (v < f.level && E.facilityRaw(n, h)) { w.hit = "yes"; lines.push("Its repair facility must be rebuilt as well, once the city is back at its full level (24.84)"); } if (v === f.top) delete w.fort; } }
      else if (k === "hit") w.hit = !v ? "" : f.city ? "yes" : stageKey(n);
      else if (k === "rail" && v === "cut") { setRail(n, h, "cut"); lines.push("Trains and water stop here. If the water line beyond it is cut off, clear it on the Supplies page"); }
      else if (k === "rail") setRail(n, h, v);
      else if (v && typeof v === "object") w[k] = v.type && (v.level > 0 || v.type === "airfield") ? { type: v.type, level: Math.min(v.level, SIZE[v.type]) } : null;                       // 24.76: only airfields keep a ruin to rebuild
      else w[k] = v; tidy(n);
    });
  }
  /** Forget what was built up here, such as a fortification entered by mistake. */
  function clearWorks(game, hex) { const [issues, add] = E.issueList(); if (!works(game).hexes[hex]) add("stop", "Nothing is recorded there."); return E.action(game, `${hex}: works removed from the record`, issues, (n) => { setRail(n, hex, ""); delete worksRef(n).hexes[hex]; }); }

  /** The works the scenario lists for our side, and the facilities whose hexes it names. */
  function openingWorks(game, group) { const list = (B.start[group] || []).filter((x) => !x.side || x.side === game.side); return { list, sites: list.filter((x) => x.kind === "repair_facility" && x.hexes).map((x) => ({ hex: x.hexes[0], what: x.what === "major" ? "major" : "temp", where: x.where })).filter((x) => E.facilityRaw(game, x.hex) !== x.what), more: opened(game, group) }; }
  /** Hexes the scenario prints for minefields (63.76, 63.77). Which of our own are dummies is the owner's choice, so ours are only listed. */
  const minesOf = (game, group) => { const m = (((REF.setup || {})[group] || {}).mines) || {}, foe = game.side === "cw" ? "ax" : "cw"; return { own: m[game.side] || null, foe: (m[foe] || {}).hexes || [] }; };
  /** Roads, forts, pipeline and railroad that the map gives in hexes and that are not recorded yet. */
  function opened(game, group) {
    if (!E.map) return null; const x = E.map.startFacts(group, game.side), rail = E.railRecorded(game), left = { road: x.road.filter((h) => !worksAt(game, h).road), fort: x.fort.filter(([h]) => !fortAt(game, h).level && !worksAt(game, h).top), pipe: x.pipe.filter((h) => E.placeAt(game, h).pipe !== "pipe"), line: rail ? [] : x.line, cut: rail ? [] : x.cut, foeMines: minesOf(game, group).foe.filter((h) => !worksAt(game, h).mine), foe: rail ? [] : x.foe };
    return left.road.length || left.fort.length || left.pipe.length || left.line.length || left.foeMines.length ? left : null;
  }
  function setOpening(game, group) {
    const [issues, add] = E.issueList(), { sites, more } = openingWorks(game, group); if (!sites.length && !more) add("stop", "These works are already recorded.");
    return E.action(game, "Works at the start", issues, (n, lines) => {
      for (const x of sites) { E.placeOf(n, x.hex).repair = x.what; lines.push(`${x.where} (${x.hex}): ${x.what === "major" ? "major" : "temporary"} repair facility`); } if (!more) return;
      for (const h of more.road) hexRef(n, h).road = "built"; if (more.road.length) lines.push(`Unfinished roads that are built: ${more.road.length} hexes`);
      for (const [h, v] of more.fort) { const w = hexRef(n, h); w.fort = v; w.top = v; } for (const v of [1, 2]) { const l = more.fort.filter((x) => x[1] === v).map((x) => x[0]); if (l.length) lines.push(`Fortification Level ${v} at ${l.join(", ")}`); }
      for (const h of more.pipe) E.placeOf(n, h).pipe = "pipe"; if (more.pipe.length) lines.push(`Pipeline at ${more.pipe.join(", ")}`);
      for (const h of more.foeMines) hexRef(n, h).mine = "enemy"; if (more.foeMines.length) lines.push(`Enemy minefields, some of them dummies: ${more.foeMines.join(", ")}`);
      const own = minesOf(game, group).own; if (own) lines.push(`Our minefields: ${own.text} at ${own.hexes.join(", ")}${own.more ? `, and ${own.more} more of your choice on map ${own.map}` : ""}. Enter which are real in the works by hex`);
      if (more.line.length) { n.rail = { line: more.line, foe: more.foe }; for (const h of more.cut) setRail(n, h, "cut"); lines.push(`Railroad: ${more.line.map((l) => `${l[0]} to ${l[l.length - 1]}`).join(", ")}${more.cut.length ? `, destroyed at ${more.cut.join(", ")}` : ""}`); }
      tidy(n);
    });
  }

  /** What the turn page should point out. */
  function worksDue(game) {
    const out = [], ws = works(game), many = (l) => l.map((j) => j.hex).join(", "), dry = thirsty(game), halted = ws.jobs.filter((j) => !active(game, j)), on = ws.jobs.filter((j) => active(game, j));
    if (dry.length) out.push(["cost", `Work at ${many(dry)} needs ${fmt(sum(dry, (j) => wetCost(game, j)))} water in this heat, or the stage does not count.`, "24.21"]);
    if (halted.length) out.push(["note", `Work has halted at ${many(halted)}. Resume it or give it up.`, "24.12"]);
    const bad = on.filter((j) => j.crew.some((id) => { const u = crewOf(game, id); return !u || hexOf(game, u) !== j.hex || (j.kind === "clear" ? u.stage.went : worked(u)); }) || spoiledBy(game, j).length || tooWeak(game, j)); if (bad.length) out.push(["cost", `This stage will not count for the work at ${many(bad)}: the crew spent CP, left or lost too many points.`, "24.12"]);
    if (on.length > bad.length) out.push(["note", `Under construction at ${many(on.filter((j) => !bad.includes(j)))}.`, "24.11"]);
    return out;
  }
  /** What a move should know about a hex it ends a step in. */
  function warnStep(game, step, hex, add, i) {
    const w = worksAt(game, hex), t = `Step ${i + 1}: `;
    if ((["real", "dummy"].includes(w.mine) && step.mine !== "friendly") || (w.mine === "enemy" && step.mine !== "enemy")) add("cost", `${t}${hex} is recorded as ${w.mine === "enemy" ? "an enemy" : "our own"} minefield. Set that in the step's details.`, "26.2");
    if (w.road === "cut" && step.path === "road") add("illegal", `${t}the road at ${hex} is destroyed and counts as a track.`, "24.52");
  }
  Object.assign(E, { crewOf, KINDS, cityLoss, works, worksAt, fortAt, jobsAt, touching, skills, workers, startWork, stopWork, resumeWork, thirsty, waterWork, worksEnd, setWork, clearWorks, openingWorks, setOpening, worksDue, warnStep, workRow: (g, kind, hex) => B.jobs[idOf(g, kind, hex)], workersNeeded: (g, kind, hex) => whoText(B.jobs[idOf(g, kind, hex)]), jobActive: active, workStock: avail, workWater: wetCost, saidWork: said, AIR_SIZE: SIZE });
})(typeof window !== "undefined" ? window : globalThis);
