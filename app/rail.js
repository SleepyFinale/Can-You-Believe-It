/* The railroad (8.7, 24.6, 52.2, 54.3, 54.4): where the line runs, who holds it, which hexes still join up, and troops by train.
 * game.rail = { line: lists of hexes in order along the track, foe: hexes the enemy held last }.
 * A line in two pieces, such as one that crosses to another map, may be one list: hexes on different maps are not compared.
 * Without a recorded line the app trusts the "Working railroad" marks on the Supplies page, as it always did. */
(function (root) {
  "use strict";
  const E = root.CNA, { sum, fmt, normHex, validHex, topOf, stageKey } = E, TONS = 900;
  const book = (g) => g.rail || { line: [], foe: [] }, recorded = (g) => book(g).line.length > 0;
  const hexOf = (g, u) => normHex(topOf(g, u).hex), spent = (u) => u.stage.own + u.stage.enemy;

  /** Every hex with track, what it joins, and the parts still in one piece. */
  function railNet(game) {
    const { line, foe } = book(game), near = new Map(), join = (a, b) => { near.get(a).add(b); near.get(b).add(a); }, put = (h) => { if (!near.has(h)) near.set(h, new Set()); };
    for (const l of line) l.forEach((h, i) => { put(h); if (i) join(l[i - 1], h); });
    const built = (h) => E.worksAt(game, h).rail === "built" || ((game.places || {})[h] || {}).pipe === "rail";
    const more = new Set([...Object.keys(game.places || {}), ...Object.keys(E.works(game).hexes)].filter((h) => !near.has(h) && built(h)));
    for (const h of more) { const old = [...near.keys()]; put(h); for (const k of old) if (E.touching(h, k)) join(h, k); }
    const cut = new Set([...near.keys()].filter((h) => E.worksAt(game, h).rail === "cut")), held = new Set(foe.filter((h) => near.has(h)));
    const parts = (open) => { const seen = new Set(), out = []; for (const h of near.keys()) if (open(h) && !seen.has(h)) { const part = [h]; seen.add(h); for (const x of part) for (const k of near.get(x)) if (open(k) && !seen.has(k)) { seen.add(k); part.push(k); } out.push(part); } return out; };
    const working = parts((h) => !cut.has(h) && !held.has(h));
    const city = (h) => E.placeAt(game, h).kind === "city" && !foe.includes(h), source = (h) => city(h) || E.REF.places.some((p) => p.city && p.hexes.some((c) => city(c) && E.touching(h, c)));
    const leak = (h) => !!E.worksAt(game, h).leak;                                             // a raider cut the water line, not the track (27.52)
    const wet = new Set(parts((h) => !cut.has(h) && !held.has(h) && !leak(h)).filter((p) => p.some(source)).flat());
    return { near, cut, foe: held, working, wet, run: Math.max(0, ...parts((h) => !held.has(h)).map((p) => p.length)), partOf: (h) => working.find((p) => p.includes(h)) || null };
  }
  /** Does this railroad hex give water? Only while it still joins a Major City we hold (52.21 to 52.25). */
  const railWet = (game, hex) => (recorded(game) ? railNet(game).wet.has(hex) : ((game.places || {})[hex] || {}).pipe === "rail" && !E.worksAt(game, hex).leak);

  /** "D3714-D3710 D3609" to a list of hexes. A dash runs along one row. */
  function readLine(text) {
    const out = [];
    for (const t of String(text || "").toUpperCase().split(/[\s,;]+/).filter(Boolean)) {
      const [a, b, ...rest] = t.split("-").map(normHex);
      if (rest.length || !validHex(a) || (b !== undefined && !validHex(b))) throw new Error(`"${t}" is not a hex. Write hexes such as D3714, or a run along one row such as D3714-D3710.`);
      if (b === undefined) { out.push(a); continue; }
      if (a.slice(0, 3) !== b.slice(0, 3)) throw new Error(`${t}: a run must stay on one map and in one row.`);
      const from = +a.slice(3), to = +b.slice(3), way = Math.sign(to - from); for (let i = from; ; i += way) { out.push(a.slice(0, 3) + String(i).padStart(2, "0")); if (i === to) break; }
    }
    return out;
  }
  /** Record the track of one line. `at` is its number; one past the end adds a line, and no text removes it. */
  function setLine(game, { at, text }) {
    const [issues, add] = E.issueList(), old = book(game).line; let list = [];
    try { list = readLine(text); } catch (e) { add("stop", e.message); }
    const twice = list.find((h, i) => list.indexOf(h) !== i), gap = list.findIndex((h, i) => i && E.touching(list[i - 1], h) === false);
    if (twice) add("stop", `${twice} is there twice.`);
    if (gap > 0) add("stop", `${list[gap - 1]} and ${list[gap]} do not touch. Enter every hex in order along the track.`);
    if (!list.length && !old[at] && !issues.length) add("stop", "Enter the hexes of the line, in order.");
    if (list.length === 1) add("stop", "A line has at least two hexes.");
    const off = E.map ? list.filter((h, i) => i && !E.map.crossing(E.map.onSheet(list[i - 1]), E.map.onSheet(h)).rail && E.worksAt(game, h).rail !== "built") : []; if (off.length && gap < 0) add("note", `The map prints no finished track into ${off.slice(0, 5).join(", ")}${off.length > 5 ? ` and ${off.length - 5} more` : ""}. That is right only where it was built.`, "24.6");
    const maps = E.map ? [] : list.filter((h, i) => i && h[0] !== list[i - 1][0]); if (maps.length) add("note", `The line changes map at ${maps.join(", ")}. The app cannot check that those hexes touch.`, "4.1");
    return E.action(game, list.length ? `Railroad line ${at + 1}: ${list[0]} to ${list[list.length - 1]}, ${list.length} hexes` : `Railroad line ${at + 1} removed`, issues, (n) => {
      const r = (n.rail = n.rail || { line: [], foe: [] }); if (list.length) r.line[at] = list; else r.line.splice(at, 1);
      const have = new Set(railNet(n).near.keys()); r.foe = r.foe.filter((h) => have.has(h) || E.placeAt(n, h).kind === "city" || E.worksAt(n, h).rail);
    });
  }
  /** Who last had a land combat unit pass through (54.41). One hex, the stretch between two hexes of one line, or all of it. */
  function setHolder(game, { from, to, all, foe }) {
    const [issues, add] = E.issueList(), net = railNet(game), line = book(game).line.find((l) => l.includes(from) && (!to || l.includes(to))); let list = [];
    if (all) list = [...net.near.keys()];
    else if (!validHex(from) || (to && !validHex(to))) add("stop", "Enter a hex of the line, or two for the stretch between them.");
    else if (!to || to === from) { if (!net.near.has(from) && E.placeAt(game, from).kind !== "city") add("stop", `${from} is not on a recorded line.`); else list = [from]; }
    else if (!line) add("stop", `${from} and ${to} are not on the same recorded line.`);
    else { const [a, b] = [line.indexOf(from), line.indexOf(to)].sort((x, y) => x - y); list = line.slice(a, b + 1); }
    if (all && !list.length) add("stop", "Record the line first.");
    return E.action(game, `Railroad ${all ? "line" : to && to !== from ? `${from} to ${to}` : from}: ${foe ? "held by the enemy" : "held by us"}`, issues, (n, lines) => {
      const r = (n.rail = n.rail || { line: [], foe: [] }), pick = new Set(list), dry = railNet(n).wet; r.foe = r.foe.filter((h) => !pick.has(h)); if (foe) r.foe.push(...list);
      const after = railNet(n), lost = [...dry].filter((h) => !after.wet.has(h)).length; if (lost) lines.push(`${lost} railroad hex${lost > 1 ? "es" : ""} no longer give${lost > 1 ? "" : "s"} water (52.25)`);
      if (n.side === "ax" && (n.supply || {}).sets && after.run < 5) { n.supply.sets = 0; lines.push("Fewer than five hexes in a row are left, so all rolling stock is lost (54.45)"); }
    });
  }

  /* ---------- running trains ---------- */
  const usedNow = (game) => { const r = (game.supply || {}).rail; return r && r.at === stageKey(game) ? r : { at: stageKey(game) }; };
  /** What stops any train, whatever it carries: the closed stage, the direction, the track between the two ends. */
  function trainIssues(game, from, to, dir, add) {
    const key = stageKey(game), closed = ((game.supply || {}).closed || {})[E.monthOf(game.gt)], used = usedNow(game), cw = game.side === "cw", month = E.monthOf(game.gt);
    if (closed === key) add("illegal", "The railroad is closed this stage.", "54.34");
    else if (!closed && game.ops === 3 && E.monthOf(game.gt + 1) !== month) add("illegal", `This is the last stage of ${month}, and the railroad has not been closed for a stage this month.`, "54.34");
    if (used[dir]) add("illegal", `The railroad already ran ${dir === "east" ? "east" : "west"} this stage.`, "54.31");
    if (!cw && (used.east || used.west) && !used[dir]) add("illegal", "The Axis may use one direction in a stage.", "54.43");
    if (!cw && !(game.supply || {}).sets) add("illegal", "The Axis needs rolling stock: 250 stores and 100 fuel for each 300 tons.", "54.43");
    if (!validHex(from) || !validHex(to)) return;
    for (const h of [from, to]) if (E.worksAt(game, h).rail === "cut") add("illegal", `The railroad at ${h} is destroyed.`, "24.6");
    if (!recorded(game)) {
      const cut = Object.entries(E.works(game).hexes).filter(([h, w]) => w.rail === "cut" && h !== from && h !== to).map(([h]) => h);
      if (cut.length) add("cost", `The railroad is destroyed at ${cut.join(", ")}. Trains may not pass there.`, "24.6");
      return add("note", "No line is recorded, so check the track and who holds it on your map.", "8.76, 8.78");
    }
    const net = railNet(game);
    if (!cw && net.run < 5) add("illegal", `The Axis must hold at least five railroad hexes in a row. It holds ${net.run}.`, "54.41");
    for (const h of [from, to]) if (!net.near.has(h)) add("illegal", `${h} is not on a recorded railroad line.`, "8.73"); else if (net.foe.has(h)) add("illegal", `The enemy holds the railroad at ${h}.`, "8.78, 54.41");
    if (cw) { const east = (h) => 100 * h.charCodeAt(0) + +h.slice(3), low = Math.min(east(from), east(to)), bar = [...net.foe].filter((h) => east(h) > low && h !== from && h !== to); if (bar.length) add("illegal", `The enemy holds the railroad at ${bar.join(", ")}. No hex west of that may be used.`, "8.78"); }
    if ([from, to].every((h) => net.partOf(h)) && net.partOf(from) !== net.partOf(to)) { const stop = [...net.cut, ...net.foe]; add("illegal", `The line between ${from} and ${to} is broken${stop.length ? `: ${[net.cut.size ? `destroyed at ${[...net.cut].join(", ")}` : "", net.foe.size ? `enemy-held at ${[...net.foe].join(", ")}` : ""].filter(Boolean).join("; ")}` : ""}.`, "8.76, 8.78"); }
  }
  /** One stack goes any distance in one direction, instead of supplies (8.72 to 8.78, 54.31, 54.44). */
  function railTroops(game, { ids, to, dir }) {
    const [issues, add] = E.issueList(), units = ids.map((id) => game.units[id]).filter(Boolean), from = units.length ? hexOf(game, units[0]) : "";
    const tops = units.filter((u) => { for (let p = game.units[u.parent]; p; p = game.units[p.parent]) if (ids.includes(p.id)) return false; return true; }), all = [...new Map(tops.flatMap((u) => E.membersOf(game, u.id)).map((u) => [u.id, u])).values()];
    if (!units.length) add("stop", "Choose who travels.");
    else if (units.some((u) => hexOf(game, u) !== from)) add("stop", "They must be in the same hex.");
    if (!validHex(to) || to === from) add("stop", "Enter the railroad hex they go to.");
    if (all.some((u) => ["convoy", "squad"].includes(u.cls))) add("illegal", "Only land units and their own trucks go as personnel. Send supplies as freight.", "8.72");
    const sp = sum(tops, (u) => E.spOf(game, u)), worn = all.filter((u) => spent(u) || u.stage.moved || u.stage.flown);
    if (sp > 2) add("illegal", `A train carries two Stacking Points. This is ${fmt(sp)}.`, "8.75");
    if (worn.length) add("illegal", `${worn.slice(0, 3).map((u) => u.name).join(", ")}${worn.length > 3 ? ` and ${worn.length - 3} more` : ""} already spent CP or moved this stage.`, "8.73");
    if (all.some((u) => u.flags.rail)) add("illegal", "They already went by rail this stage.", "8.77");
    if (all.some((u) => u.stage.contact && u.stage.contact !== "none")) add("illegal", "A unit in an enemy Zone of Control may not board.", "8.73");
    if (units.length) trainIssues(game, from, to, dir, add);
    const tons = 300 * ((game.supply || {}).sets || 0); if (game.side === "ax" && sp * TONS > tons) add("illegal", `Each Stacking Point needs rolling stock for ${TONS} tons. This needs ${fmt(sp * TONS)}, and there is ${fmt(tons)}.`, "54.44");
    if (units.length) add("note", "They must have started the stage on the railroad, and may not start in, enter or pass an enemy Zone of Control. They do not rest this stage.", "8.73");
    return E.action(game, `By rail ${dir}: ${tops.map((u) => u.name).join(", ") || "nobody"}, ${from || "?"} to ${to || "?"}`, issues, (n, lines) => {
      for (const u of all) { const x = n.units[u.id]; x.hex = to; x.flags.rail = true; }
      for (const u of tops) if (u.parent && !all.some((x) => x.id === u.parent)) { n.units[u.id].parent = null; lines.push(`${u.name} leaves ${game.units[u.parent].name}, which stays behind`); }
      E.supplyOf(n).rail = { ...usedNow(n), [dir]: true }; lines.push(`${fmt(sp)} Stacking Point${sp === 1 ? "" : "s"}, no CP spent. No supplies can go ${dir} this stage`);
    }, { sp, from });
  }
  /** The month runs out and the railroad has not stood idle yet (54.34). */
  function railDue(game) {
    const month = E.monthOf(game.gt), sup = game.supply || {}; if ((sup.closed || {})[month] || !(sup.rail || recorded(game))) return null;
    if (game.side === "ax" && !sup.sets) return null;
    let left = 4 - game.ops, gt = game.gt + 1; while (E.monthOf(gt) === month && gt < 112) { left += 3; gt++; }
    return left <= 3 ? { left, month } : null;
  }
  Object.assign(E, { railBook: book, railRecorded: recorded, railNet, railWet, readLine, setLine, setHolder, trainIssues, railUsed: usedNow, railTroops, railDue });
})(typeof window !== "undefined" ? window : globalThis);
