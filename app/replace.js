/* Replacement Points: planning and production, arrival, training, joining and upgrading units (Cases 17.3, 19.6, 20.2 to 20.7).
 * Points are units with rp: true. While they still train they have train: { done, need }; `camp` names an off-map box when there is no hex.
 * game.replace = { plans: [{ id, item, n, gt, at, got, lost, alex, city }], rolled: { gt: true }, before: { item: n }, extra: [names], now: { at, n } }.
 * A plan's `gt` is the turn it arrives and `at` the turn that picks its column and limits. */
(function (root) {
  "use strict";
  const E = root.CNA, { REF, TRUCKS, SUPPLIES, sum, fmt, normHex, validHex, topOf, stageKey } = E, P = REF.production;
  const NATION = { cw: "British", de: "German", it: "Italian", ax: "" }, GUNS = ["artillery", "anti_tank", "anti_air"], hexesOf = (name) => REF.places.find((p) => p.name === name).hexes;
  const CAIRO = hexesOf("Cairo"), ALEX = hexesOf("Alexandria"), hexOf = (game, u) => normHex(topOf(game, u).hex), spent = (u) => u.stage.own + u.stage.enemy, die = (d) => Number.isInteger(d) && d >= 1 && d <= 6;
  const rulesOf = (game) => ({ ...E.defaultRulings(), ...game.rulings }), whole = (n) => Number.isInteger(n) && n > 0;
  const book = (g) => ({ plans: [], rolled: {}, before: {}, extra: [], ...(g.replace || {}) }), open = (n) => (n.replace = book(n));
  /** Where a unit is: its hex, or the off-map box it waits in. */
  const placeOf = (game, u) => (validHex(hexOf(game, u)) ? hexOf(game, u) : topOf(game, u).camp || "");

  /* ---------- planning (20.6, 20.7) ---------- */
  const label = (gt) => (REF.turns[gt] || "").split(" "), month = (gt) => { const [m, , y] = label(gt); return m ? `${m} ${y}` : `GT ${gt}`; };
  /** The turn, half month or calendar month a limit counts over. */
  const span = (gt, per) => (per === "month" ? month(gt) : per === "half" ? `${month(gt)} ${/^(I|II)$/.test(label(gt)[1]) ? 1 : 2}` : `GT ${gt}`);
  const monthStarts = (gt) => label(gt)[1] === "I";
  /** The first Game-Turn of the month after `gt`. */
  function nextMonth(gt) { let k = gt + 1; while (k < 112 && !monthStarts(k)) k++; return k; }
  /** `early`: the order was made before the game was entered here, so its planning turn is worked back from the arrival. */
  const columnGt = (game, gt, early = false, delay = 2) => (game.side === "ax" ? (early ? Math.max(1, Math.min(game.gt - 1, gt - delay)) : game.gt) : rulesOf(game).prodDate === "plan" ? gt - 4 : gt);
  const periodAt = (item, at) => item.periods.findIndex((p) => at >= p.from && (p.to == null || at <= p.to));
  const itemsOf = (game) => Object.entries(P.items).filter(([, x]) => x.side === game.side && x.periods);

  /** The periods of an item in this game. The shorter campaign starts with smaller totals (64.53, 64.54). */
  function periodsOf(game, key) {
    const x = P.items[key]; if (game.scenario !== "desert-fox-campaign" || !x.periods) return x.periods;
    const total = P.short[key]; if (total != null) return x.periods.map((p, i) => (i ? p : { ...p, n: total }));
    return x.nat === "it" || key.startsWith("it:") ? x.periods.map((p) => (p.n && p.to != null && p.to <= 24 ? { ...p, n: Math.floor(p.n / 2) } : p)) : x.periods;
  }
  /** Points allotted over the whole game and never ordered (64.74). */
  function unusedPoints(game, key) { const b = book(game); return Math.max(0, sum(periodsOf(game, key), (p) => p.n || 0) - (b.before[key] || 0) - sum(b.plans.filter((p) => p.item === key), (p) => p.n)); }
  /** What the pool still allows for an item in the column turn `at`: this period and in all. */
  function poolLeft(game, key, at) {
    const x = { ...P.items[key], periods: periodsOf(game, key) }, b = book(game), mine = b.plans.filter((p) => p.item === key), i = periodAt(x, at), before = b.before[key] || 0; if (i < 0) return { open: false, now: 0, all: 0 };
    const cap = (j) => sum(x.periods.slice(0, j + 1), (p) => p.n || 0), per = x.periods[i];
    // Two printed numbers add up, but no more than the first may be planned in the first period. Unused points carry over.
    let all = Infinity; for (let j = i; j < x.periods.length; j++) all = Math.min(all, cap(j) - before - sum(mine.filter((p) => x.periods[j].to == null || p.at <= x.periods[j].to), (p) => p.n));
    const used = sum(mine.filter((p) => span(p.at, per.per) === span(at, per.per)), (p) => p.n);
    return { open: true, now: Math.max(0, Math.min(all, per.max == null ? Infinity : per.max - used)), all: Math.max(0, all), max: per.max, per: per.per, used };
  }
  /** Timing problems of a plan made now for Game-Turn `gt`. `early`: it was planned before the game started here. */
  function timing(game, gt, delay, add, early) {
    if (!(Number.isInteger(gt) && gt >= 1 && gt <= 111)) { add("stop", "Enter the Game-Turn they arrive."); return; }
    if (gt < game.gt) add("stop", `Game-Turn ${gt} is past.`); if (early) return;
    if (game.side === "ax") { if (gt < game.gt + delay) add("illegal", `Axis replacements are planned at least ${delay} Game-Turns ahead: Game-Turn ${game.gt + delay} at the earliest.`, "20.63"); }
    else {
      if (!monthStarts(game.gt)) add("illegal", "The Commonwealth plans only in the first Game-Turn of a month.", "20.72");
      const from = nextMonth(game.gt), to = nextMonth(from) - 1; if (gt < from || gt > to) add("illegal", `Points are planned one month ahead: now for Game-Turns ${from} to ${to}.`, "20.72");
    }
  }
  /** Entered during the turn they arrive: earlier stages were not played here (20.74). */
  const since = (n, gt) => (gt === n.gt && n.ops > 1 ? { from: n.ops } : {});
  function planItem(game, { item, n: count, gt, early = false }) {
    const [issues, add] = E.issueList(), x = P.items[item];
    if (!x || !x.periods || x.side !== game.side) add("stop", "Choose what to order."); if (!whole(count)) add("stop", "Enter how many points.");
    if (x) timing(game, gt, x.delay, add, early);
    const lim = E.limits(game); if (lim.none) add("illegal", "This scenario has no replacements.", "63.38, 63.47"); if (lim.from && gt < lim.from[0]) add("illegal", `In this scenario no Replacement Points arrive before Game-Turn ${lim.from[0]}.`, lim.from[0] === 7 ? "60.47" : "63.38");
    if (lim.share < 1 && x && x.periods && whole(count)) { const all = sum(x.periods, (p) => p.n || 0), most = game.side === "cw" ? Math.ceil(all * lim.share - 1e-9) : Math.floor(all * lim.share + 1e-9), had = sum(book(game).plans.filter((p) => p.item === item), (p) => p.n); if (count + had > most) add("illegal", `This scenario cuts the pool to ${fmt(most)} of these${had ? `, and ${fmt(had)} are ordered` : ""}.`, game.side === "cw" ? "63.38" : "63.47"); }
    const at = columnGt(game, gt, early, x ? x.delay : 2);
    if (x && x.periods && whole(count) && gt >= 1) {
      const left = poolLeft(game, item, at), first = x.periods[0].from, end = x.periods[x.periods.length - 1].to;
      if (!left.open) add("illegal", `${x.name}: not available for this date. The chart allows Game-Turn ${first} ${end ? `to ${end}` : "on"}, and this counts as Game-Turn ${at}.`, game.side === "ax" ? "20.66" : "20.78");
      else {
        if (count > left.all) add("illegal", `The pool has ${fmt(left.all)} left of this type.`, game.side === "ax" ? "20.61" : "20.78");
        if (left.max != null && count + left.used > left.max) add("illegal", `At most ${fmt(left.max)} may be ordered in one ${{ turn: "Game-Turn", half: "half month", month: "calendar month" }[left.per]}${left.used ? `, and ${fmt(left.used)} already are` : ""}.`, game.side === "ax" ? "20.61" : "20.78");
      }
      if (tonsOf(item)) add("note", `They need ${fmt(count * x.tons)} tons of shipping. Game-Turn ${gt} then has ${fmt(tonsFor(game, gt) + count * x.tons)} tons of replacements, which go before supplies.`, "20.62, 20.64");
    }
    return E.action(game, `Ordered: ${fmt(count || 0)} ${x ? x.name : ""} for Game-Turn ${gt}`, issues, (n, lines) => { open(n).plans.push({ id: ++n.seq, item, n: count, gt, at, got: 0, lost: 0, ...since(n, gt) }); lines.push(`Arrives ${E.dateOf(gt)}`); });
  }
  const tonsFor = (game, gt) => sum(book(game).plans.filter((p) => p.gt === gt), (p) => p.n * tonsOf(p.item));
  /** Tons a point takes in a convoy. The French guns already wait in the Tunis box. */
  const tonsOf = (item) => (P.items[item].delay ? P.items[item].tons || 0 : 0);
  /** Commonwealth trucks and infantry are rolled, not chosen (20.73). */
  function rollProduction(game, { gt, light, medium, heavy, inf1, inf2, early = false }) {
    const [issues, add] = E.issueList(), at = columnGt(game, gt), col = (t) => t.find((c) => at >= c.from && at <= c.to) || (at > t[t.length - 1].to ? t[t.length - 1] : undefined), dice = { light, medium, heavy };
    if (game.side !== "cw") add("stop", "Only the Commonwealth rolls for production."); timing(game, gt, 4, add, early);
    const lim = E.limits(game); if (lim.none) add("illegal", "This scenario has no replacements.", "63.38"); if (lim.from && gt < lim.from[0]) add("illegal", `In this scenario no Replacement Points arrive before Game-Turn ${lim.from[0]}.`, lim.from[0] === 7 ? "60.47" : "63.38");
    if (book(game).rolled[gt]) add("illegal", `Production for Game-Turn ${gt} was already rolled.`, "20.73");
    if (![light, medium, heavy, inf1, inf2].every(die)) add("stop", "Roll one die for each truck type and two dice for infantry.");
    const trucks = col(P.trucks), men = col(P.infantry), got = [];
    if (trucks) for (const t of TRUCKS) if (die(dice[t])) got.push([`cw:${t}`, trucks.by[dice[t]][t]]);
    if (men && die(inf1) && die(inf2)) got.push(["cw:infantry", men.by[inf1 + inf2]]);
    return E.action(game, `Production rolled for Game-Turn ${gt}`, issues, (n, lines) => {
      const b = open(n); b.rolled = { ...b.rolled, [gt]: true };
      for (const [item, count] of got) if (count) b.plans.push({ id: ++n.seq, item, n: count, gt, at, got: 0, lost: 0, ...since(n, gt) });
      lines.push(`Trucks ${light}, ${medium}, ${heavy}; infantry ${inf1} + ${inf2}: ${got.filter(([, k]) => k).map(([i, k]) => `${fmt(k)} ${P.items[i].name}`).join(", ") || "nothing"}`);
    });
  }
  /** Take an order off the list. Lost at sea: the points still count against the pool. */
  function dropPlan(game, id, lost) {
    const [issues, add] = E.issueList(), p = book(game).plans.find((x) => x.id === id), rest = p ? p.n - p.got - p.lost : 0;
    if (!p || !rest) add("stop", "Nothing is left of this order.");
    else if (!lost && !P.items[p.item].periods) add("illegal", "Rolled production cannot be cancelled.", "20.73");
    return E.action(game, p ? `${lost ? "Lost at sea" : "Order cancelled"}: ${fmt(rest)} ${P.items[p.item].name}` : "Order", issues, (n) => {
      const b = open(n), x = b.plans.find((y) => y.id === id); if (lost) x.lost += rest; else { x.n -= rest; if (!x.n) b.plans = b.plans.filter((y) => y !== x); }
    });
  }
  /** Points taken from the pool before this game was entered here. */
  function setBefore(game, item, count) {
    const [issues, add] = E.issueList(); if (!P.items[item] || !P.items[item].periods) add("stop", "Choose the type."); if (!(Number.isInteger(count) && count >= 0)) add("stop", "Enter how many.");
    return E.action(game, `Used before: ${fmt(count || 0)} ${P.items[item] ? P.items[item].name : ""}`, issues, (n) => { const b = open(n); b.before = { ...b.before, [item]: count }; });
  }

  /* ---------- arrival (20.21, 20.74, 20.76) ---------- */
  const rest = (p) => p.n - p.got - p.lost;
  const arrivingPlans = (game) => book(game).plans.filter((p) => p.gt <= game.gt && rest(p) > 0);
  /** Commonwealth points of a Game-Turn are spread evenly over its stages: how many may still come in now. */
  function shareNow(game) {
    const b = book(game), here = b.now && b.now.at === stageKey(game) ? b.now.n : 0; if (game.side === "ax") return { max: Infinity, min: 0, here };
    const all = sum(b.plans.filter((p) => p.gt === game.gt), rest) + here, left = 4 - game.ops;
    return { max: Math.ceil(all / left - 1e-9) - here, min: Math.floor(all / left + 1e-9) - here, here };
  }
  /** A suggested mix for this stage, in the order the plans were made. */
  function suggest(game) {
    let room = shareNow(game).max; const out = {}, spare = {};
    const fit = (p, k) => { const t = tonsOf(p.item); if (!t || !k || !game.sea) return k; if (!(p.gt in spare)) spare[p.gt] = E.spareTons(game, p.gt); if (spare[p.gt] == null) return k; const x = Math.min(k, Math.max(0, Math.floor(spare[p.gt] / t + 1e-9))); spare[p.gt] -= x * t; return x; };      // no more than the convoys had tons for (20.62)
    for (const p of arrivingPlans(game)) { if (p.gt < game.gt) { out[p.id] = fit(p, ashore(game, p)); continue; } const k = fit(p, Math.min(ashore(game, p), Math.max(0, room))); out[p.id] = k; room -= k; }
    if (game.side !== "ax") return out; const list = arrivingPlans(game), sea = list.filter((p) => tonsOf(p.item));
    if (game.sea && Object.keys(game.sea.ports).length) { const ok = {}, legal = (id, k) => { const [issues, add] = E.issueList(); E.checkPort(game, "Tripoli", E.rpLoad(game, { ...ok, [id]: k }), add); return !issues.some((i) => i.level === "illegal"); }; for (const p of sea) { let k = out[p.id]; while (k > 0 && !legal(p.id, k)) k--; out[p.id] = ok[p.id] = k; } }      // what Tripoli can take (30.57)
    if (sea.some((p) => out[p.id] > 0)) for (const p of list) if (!P.items[p.item].delay) out[p.id] = 0;                       // the French guns come to another place, so they go apart (20.66)
    return out;
  }
  /** Points in a naval convoy land with it, on the Ports page. */
  const ashore = (game, p) => Math.max(0, rest(p) - (E.aboard ? E.aboard(game, p.id) : 0));
  const extras = (game) => P.extra.filter((x) => x.side === game.side && !book(game).extra.includes(x.name) && game.gt * 10 + game.ops >= x.gt * 10 + x.ops && game.gt <= x.gt + 1);
  /** Bring points into play. where: a hex, or "Tripoli" or "Tunis". amounts: points by plan id. */
  function receive(game, { where, amounts = {}, convoy = false }) {
    const [issues, add] = E.issueList(), hex = normHex(where), onMap = validHex(hex), list = arrivingPlans(game).map((p) => [p, Number(amounts[p.id]) || 0]).filter(([, k]) => k > 0), camp = onMap ? "" : where, sailed = !convoy && game.side === "ax" && game.sea ? list.filter(([p]) => tonsOf(p.item)) : [], port = sailed.length && Object.keys(game.sea.ports).length ? (where === "Tripoli" ? "Tripoli" : hexesOf("Benghazi").includes(hex) ? "Benghazi" : "") : "", total = sum(list.filter(([p]) => p.gt === game.gt), ([, k]) => k);
    if (!list.length) add("stop", "Enter how many points arrive."); if (!onMap && !(game.side === "ax" && ["Tripoli", "Tunis"].includes(where))) add("stop", "Enter the hex they arrive in, such as E1830.");
    for (const [p, k] of list) { const free = convoy ? rest(p) : ashore(game, p); if (!Number.isInteger(k) || k > free) add("stop", `${P.items[p.item].name}: ${fmt(free)} can arrive${free < rest(p) ? " here. The others land with their convoy, on the Ports page" : ""}.`); }
    if (game.side === "cw" && total) {
      const b = book(game), all = b.plans.filter((p) => p.gt === game.gt), here = b.now && b.now.at === stageKey(game) ? b.now.n : 0, before = sum(all, (p) => p.got) - here, want = Math.floor(sum(all, (p) => (p.n - p.lost) * (game.ops - (p.from || 1)) / (4 - (p.from || 1))) + 1e-9);
      if (before < want) add("illegal", `Points are spread evenly over the stages: ${fmt(want)} should have arrived before this one, and ${fmt(before)} did.`, "20.74");
    }
    if (list.some(([p]) => p.gt < game.gt)) add("note", "Some of these were due in an earlier Game-Turn.");
    if (game.side === "cw") {
      if (onMap && !CAIRO.includes(hex) && !ALEX.includes(hex)) add("illegal", "Replacement Points arrive in Cairo or Alexandria.", "20.76");
      const share = shareNow(game); if (total > share.max) add("illegal", `Points are spread evenly over the stages: ${fmt(Math.max(0, share.max))} more may arrive in this one.`, "20.74");
      const alex = ALEX.includes(hex);
      if (alex) for (const gt of new Set(list.filter(([p]) => P.items[p.item].truck).map(([p]) => p.gt))) {
        const trucks = book(game).plans.filter((p) => p.gt === gt && P.items[p.item].truck), most = Math.floor(sum(trucks, (p) => p.n) / 4 + 1e-9), n = sum(trucks, (p) => p.alex || 0) + sum(list.filter(([p]) => trucks.includes(p)), ([, k]) => k);
        if (n > most) add("illegal", `At most a quarter of a turn's trucks may arrive at Alexandria: ${fmt(most)} for Game-Turn ${gt}.`, "20.78");
      }
      if (list.some(([p]) => P.items[p.item].cat === "infantry" && p.city && p.city !== (alex ? "Alexandria" : "Cairo"))) add("illegal", "All infantry of one Game-Turn goes to the same city.", "20.78");
    } else if (!convoy) {
      const french = list.filter(([p]) => !P.items[p.item].delay);
      if (french.length && where !== "Tunis") add("illegal", "The French guns wait in the Tunis box.", "20.66"); if (french.length < list.length && where === "Tunis") add("illegal", "Only the French guns come from the Tunis box.", "20.66");
      if (onMap && !hexesOf("Benghazi").includes(hex)) add("illegal", "Axis arrivals land at Tripoli, or at Benghazi if the port allows it.", "20.15"); else if (onMap) add("note", "Benghazi may be used only if no Commonwealth land combat unit is at or west of Mersa Matruh, and it uses the port's capacity.", "20.15");
      if (sailed.length) {
        let free = false; for (const gt of new Set(sailed.map(([p]) => p.gt))) { const spare = E.spareTons(game, gt), need = sum(sailed.filter(([p]) => p.gt === gt), ([p, k]) => k * tonsOf(p.item)); if (spare != null && need > spare + 1e-6) add("illegal", `The convoys of Game-Turn ${gt} have ${fmt(Math.max(0, spare))} tons left. These points need ${fmt(need)}.`, "20.62, 56.22"); else if (spare != null) free = true; }
        if (free) add("note", "These points were in no convoy.", "56.24"); if (port) E.checkPort(game, port, E.rpLoad(game, Object.fromEntries(sailed.map(([p, k]) => [p.id, k]))), add, "56.15");
      }
    }
    return E.action(game, `Arrived at ${onMap ? hex : where || "?"}: ${list.map(([p, k]) => `${fmt(k)} ${P.items[p.item].name}`).join(", ")}`, issues, (n, lines) => {
      const b = open(n), made = new Map(); if (port) E.usePort(n, port, E.rpLoad(game, Object.fromEntries(sailed.map(([p, k]) => [p.id, k]))));
      for (const [q, k] of list) {
        const p = b.plans.find((x) => x.id === q.id), x = P.items[p.item]; p.got += k;
        if (x.truck && ALEX.includes(hex)) p.alex = (p.alex || 0) + k;
        if (x.cat === "infantry" && game.side === "cw") p.city = ALEX.includes(hex) ? "Alexandria" : "Cairo";
        put(n, made, x, k, onMap ? hex : "", camp);
      }
      if (total) b.now = { at: stageKey(n), n: (b.now && b.now.at === stageKey(n) ? b.now.n : 0) + total };
      settle(n, [...made.values()], lines);
    });
  }
  function receiveExtra(game, { name, where }) {
    const [issues, add] = E.issueList(), x = P.extra.find((y) => y.name === name), hex = normHex(where);
    if (!x) add("stop", "Choose what arrives."); if (!validHex(hex)) add("stop", "Enter the hex they arrive in, such as E3613."); else if (x && !hexesOf(x.place).includes(hex)) add("illegal", `The ${name} arrives at ${x.place}.`, "4.43");
    if (x && book(game).extra.includes(name)) add("illegal", `The ${name} has already arrived.`);
    return E.action(game, `${name} arrived at ${hex || "?"}`, issues, (n, lines) => {
      const b = open(n), made = new Map(); b.extra = [...b.extra, name];
      for (const [w, k] of x.lots) { put(n, made, { nat: w.split("|")[0], cat: REF.weapons[w].cat, w }, k, hex, ""); lines.push(`${fmt(k)} ${REF.weapons[w].name}`); }
      settle(n, [...made.values()], lines);
    });
  }
  /** Points that came some other way, or were already there when the game was entered. */
  function addPoints(game, { type, n: count, where, trained, forId = "" }) {
    const [issues, add] = E.issueList(), x = P.items[type] || null, hex = normHex(where), onMap = validHex(hex);
    if (!x || x.truck || x.side !== game.side) add("stop", "Choose the type."); if (!whole(count)) add("stop", "Enter how many points."); if (!onMap && !(game.side === "ax" && ["Tripoli", "Tunis"].includes(where))) add("stop", "Enter the hex they are in, such as E1830.");
    return E.action(game, `Replacement Points added: ${fmt(count || 0)} ${x ? x.name : ""}`, issues, (n, lines) => {
      const made = new Map(); put(n, made, x, count, onMap ? hex : "", onMap ? "" : where); const list = [...made.values()]; if (trained) for (const u of list) { delete u.train; if (forId && n.units[forId] && u.cls === "infantry") { setFor(u, n.units[forId]); u.commando = forId; } }
      settle(n, list, lines);
    });
  }
  const KIND = { infantry: "infantry", tank: "tanks", recce: "recce", artillery: "artillery", anti_tank: "anti-tank guns", anti_air: "anti-air guns" };
  const needOf = (cat) => (cat === "infantry" ? P.training.infantry : GUNS.includes(cat) ? P.training.gun : P.training.tank_or_recce);
  /** One new unit for each nationality and kind of point; trucks become a convoy. */
  function put(n, made, x, k, hex, camp) {
    const key = `${x.nat} ${x.cat}`;
    if (!made.has(key)) {
      const truck = x.cat === "truck", nat = NATION[x.nat], name = E.freeName(n, truck ? "New trucks" : `New ${n.side === "ax" ? `${nat} ` : ""}${KIND[x.cat]}`), u = { ...E.makeConvoy(`u${++n.seq}`, name, {}, hex, n.side), nat: truck ? "" : nat, ...(camp ? { camp } : {}) };
      if (!truck) Object.assign(u, { cls: x.cat, rp: true, morale: -3, sp: 1, mob: x.cat === "infantry" ? "foot" : "motorized", train: { done: 0, need: needOf(x.cat) } });
      n.units[u.id] = u; made.set(key, u);
    }
    const u = made.get(key); if (x.truck) { u.trucks[x.truck] += k; return; }
    const g = u.groups.find((y) => y.w === (x.w || null)); if (g) g.toe += k; else u.groups.push({ w: x.w || null, toe: k });
  }
  /** New points start training at once where that is legal: the stage of arrival may count (20.43). */
  function settle(n, list, lines) {
    const go = list.filter((u) => u.train), ok = go.filter((u) => !problems(n, u).some(([l]) => l !== "note")); for (const u of ok) enrol(n, u);
    if (ok.length) lines.push(`Training from this stage: ${E.names(ok.map((u) => ({ u })))}`);
    const not = go.filter((u) => !ok.includes(u)); if (not.length) lines.push(`Not in training yet: ${E.names(not.map((u) => ({ u })))}. ${problems(n, not[0]).find(([l]) => l !== "note")[1]}`);
  }

  /* ---------- training (17.3, 20.43) ---------- */
  const refOf = (u) => REF.units[u.ref] || {}, learning = (u) => !!u.train && u.train.done < u.train.need;
  /** Commonwealth units below their designated Basic Morale, and untrained points. */
  const needsTraining = (u) => learning(u) || (u.side === "cw" && !u.rp && refOf(u).moraleUntrained != null && u.morale != null && u.morale < refOf(u).morale);
  const stagesLeft = (u) => (u.train ? u.train.need - u.train.done : P.training.commonwealth_unit * (refOf(u).morale - u.morale) - (u.school || 0));
  /** A battalion in the hex that may instruct this unit (17.35). */
  function teacherFor(game, u) {
    const at = placeOf(game, u), tanks = u.cls === "tank" || u.groups.some((g) => g.w && g.toe > 0 && REF.weapons[g.w].cat === "tank");
    const fit = (t) => t.id !== u.id && !(t.flags.working && !t.stage.train) && E.isCombat(t) && placeOf(game, t) === at && !needsTraining(t) && (t.code ? !E.codeOf(t).company : !/\b(Coy|Company)\b/i.test(t.name)) && E.toeOf(t) > 0 && E.toeOf(t) >= Math.ceil((t.max || 0) / 3) && (tanks ? t.cls === "tank" : u.cls !== "infantry" || t.cls === "infantry");
    if (u.train && u.train.need === P.training.commando) { const t = game.units[u.forId]; return t && placeOf(game, t) === at && E.toeOf(t) > 0 ? t : null; }
    const all = Object.values(game.units).filter(fit); return all.find((t) => t.stage.teach) || all.find((t) => t.coh >= 0) || all[0] || null;
  }
  /** Why a unit cannot train this stage: [level, text, cite]. */
  function problems(game, u) {
    const out = [], at = placeOf(game, u), onMap = validHex(at), commando = u.train && u.train.need === P.training.commando, gun = GUNS.includes(u.cls) && !!u.train;
    if (!needsTraining(u)) out.push(["stop", `${u.name} needs no training.`]);
    if (game.side === "cw" ? !P.camps.includes(at) : !(at === "Tripoli" || (onMap && E.placeAt(game, at).kind === "city"))) out.push(["illegal", game.side === "cw" ? `${u.name} is not at a training area: Cairo, Helwan, Alexandria, Amiriya or Abouqir. Deghelia is one too, but its hex is not printed.` : `${u.name} is not in Tripoli or a major city.`, "17.32, 20.43"]);
    if (u.flags.working && !u.stage.train) out.push(["illegal", `${u.name} is building this stage.`, "24.15"]);
    if (spent(u) > 0) out.push(["illegal", `${u.name} has spent ${fmt(spent(u))} CP this stage, so the stage does not count.`, "17.33"]);
    if (!teacherFor(game, u) && !gun && (commando || !u.rp || rulesOf(game).rpTeacher === "units")) {
      const tank = u.cls === "tank" || u.groups.some((g) => g.w && REF.weapons[g.w].cat === "tank");
      if (at === "Tripoli") out.push(["note", `${u.name} needs a trained ${tank ? "tank " : u.cls === "infantry" ? "infantry " : ""}battalion with it in Tripoli. The app cannot see units there.`, "17.35"]);
      else out.push(["illegal", commando ? `${u.name}: Commando points are trained by the unit they are for. Set it first, and keep both in one hex.` : `${u.name} needs an instructor in the hex: ${!tank && u.cls === "infantry" ? "an" : "a"} ${tank ? "tank" : u.cls === "infantry" ? "infantry" : "combat"} battalion at its full Basic Morale with at least a third of its points.`, commando ? "17.6" : "17.35"]);
    }
    return out;
  }
  function enrol(n, u) { const t = GUNS.includes(u.cls) && u.train ? null : teacherFor(n, u); u.stage.train = t && (!u.rp || u.train.need === P.training.commando || rulesOf(n).rpTeacher === "units") ? t.id : "yes"; u.flags.working = true; if (u.stage.train !== "yes") t.stage.teach = true; return t; }
  function train(game, ids) {
    const [issues, add] = E.issueList(), list = ids.map((id) => game.units[id]).filter((u) => u && !u.stage.train); if (!list.length) add("stop", "Choose who trains.");
    const seen = new Set(); for (const u of list) for (const [l, t, c] of problems(game, u)) if (!seen.has(t)) { seen.add(t); add(l, t, c); }
    return E.action(game, `Training this stage: ${E.names(list.map((u) => ({ u })))}`, issues, (n, lines) => {
      const teach = new Set(); for (const u of list) { const x = n.units[u.id]; enrol(n, x); if (n.units[x.stage.train]) teach.add(n.units[x.stage.train].name); }
      if (teach.size) lines.push(`Instructor: ${[...teach].join(", ")}`); lines.push("They may not move this stage. Any CP spent interrupts the training (17.33)");
    });
  }
  function leave(n, x) {
    delete x.stage.train; x.flags.working = false;
    for (const t of Object.values(n.units)) if (t.stage.teach && !Object.values(n.units).some((y) => y.stage.train === t.id)) delete t.stage.teach;
  }
  function stopTraining(game, ids) {
    const [issues, add] = E.issueList(), list = ids.map((id) => game.units[id]).filter((u) => u && u.stage.train); if (!list.length) add("stop", "Choose who stops.");
    return E.action(game, `Training stopped: ${E.names(list.map((u) => ({ u })))}`, issues, (n) => { for (const u of list) leave(n, n.units[u.id]); });
  }
  /** Called for each unit when a stage ends. */
  function trainingEnds(n, u, next, lines, rulings) {
    const s = u.stage, t = u.train; if (t && t.done >= t.need) { delete u.train; return; } if (!s.train) return;
    if (!t && !needsTraining(u)) { u.school = 0; return; }                  // corrected by hand meanwhile (17.34)
    const teacher = n.units[s.train], gone = s.train !== "yes" && (!teacher || placeOf(n, teacher) !== placeOf(n, u));
    if (spent(u) > 0 || gone) {
      lines.push(`${u.name}: training interrupted, ${gone ? "its instructor left" : "it spent CP"}. This stage does not count (17.${gone ? 35 : 33})`);
      if (rulings.trainBreak === "lose") { if (t) t.done = 0; else u.school = 0; } return;
    }
    if (t) {
      t.done++; if (t.done < t.need) return;
      if (t.need === P.training.commando) u.commando = u.forId;               // trained by this unit, for this unit (17.6)
      const later = rulings.trainReady === "later"; if (later) t.ready = next; else delete u.train;
      lines.push(`${u.name}: trained. They may join a unit ${later ? "from the stage after next" : "next stage"}`); return;
    }
    u.school = (u.school || 0) + 1; if (u.school < P.training.commonwealth_unit) return;
    u.school = 0; u.morale += 1; const r = refOf(u); lines.push(`${u.name}: Basic Morale is now ${u.morale > 0 ? "+" : u.morale < 0 ? "\u2212" : ""}${Math.abs(u.morale)}${u.morale >= r.morale ? ", fully trained" : ""}`);
    if (u.morale >= r.morale && r.trainedCode && u.code !== r.trainedCode) graduate(u, lines);
  }
  /** The Central India Horse changes type when trained. */
  function graduate(u, lines) { const r = refOf(u), c = REF.codes[r.trainedCode]; Object.assign(u, { code: r.trainedCode, cls: c.cls, mob: c.mob, max: r.trainedMax }); lines.push(`${u.name} is now ${c.type}. Set its TOE points if they change`); }
  /** A unit that has just arrived starts at its untrained rating (17.31). */
  function untrain(u) { const r = refOf(u); if (r.moraleUntrained != null) u.morale = r.moraleUntrained; return u; }

  /* ---------- using the points (19.6, 20.3, 20.4) ---------- */
  const catOf = (u, g) => (g.w ? REF.weapons[g.w].cat : u.cls === "infantry" ? "infantry" : "recce");
  const HEAVY = new Set(["de:p", "de:t", "it:ff", "it:q", "it:r", "it:dd", "it:ee"]), MG = new Set(["cw:u", "cw:w", "de:n", "de:q", "it:y", "it:z", "it:aa", "it:bb", "it:cc", "it:hh"]);
  /** The most anti-tank points an infantry battalion (19.9) or an Axis headquarters (19.8) may add to its own strength, or 0. */
  function gunRoom(u) {
    if (u.side === "cw") return u.cls === "infantry" && /^cw:[klmnprs]$/.test(u.code || "") ? (E.codeOf(u).plus ? 2 : 1) : 0;
    if (u.group) return 6; return u.hq && /Regt|Regiment|\bBde|Brigade|Legion|\bGaf\b|Kampf|Sonderverband/i.test(u.name) && !/Arty|Artillery|Panzer Reg|Corazzata/i.test(u.name) && u.code !== "it:d" ? 6 : 0;
  }
  const isAt = (g) => !!g.w && REF.weapons[g.w].cat === "anti_tank";
  const printed = (u, w) => sum((refOf(u).groups || []).filter((g) => g.w === w), (g) => g.toe);
  /** Anti-tank points added under 19.8 or 19.9, beyond any the unit has printed: [{ w, toe }]. */
  const addedGuns = (u) => (gunRoom(u) ? u.groups.filter(isAt).map((g) => ({ w: g.w, toe: Math.max(0, g.toe - printed(u, g.w)) })).filter((g) => g.toe > 0) : []);
  /** TOE points that count against the printed maximum: added anti-tank guns do not. */
  const ownStrength = (u) => E.toeOf(u) - sum(addedGuns(u), (g) => g.toe);
  /** A headquarters' own points in parentheses (3.4, 49.12). Guns added to it are not. */
  const inParen = (u, g) => !!(u.hq && u.code && E.codeOf(u).paren) && !(isAt(g) && gunRoom(u) > 0);
  /** The printed maximum. A dash on a headquarters means it holds none; a battalion with only US tanks holds fewer. */
  function mostToe(u, adding) {
    const c = E.codeOf(u), US = ["cw|Grant M3", "cw|Sherman", "cw|Stuart M3"], held = [...u.groups.filter((g) => g.toe > 0).map((g) => g.w), adding];
    if (u.max == null) return u.hq && (c || u.group) ? 0 : null; return c && c.maxUS && held.every((w) => US.includes(w)) ? Math.min(u.max, c.maxUS) : u.max;
  }
  /** Can a unit hold points of this kind at all (4.46, 19.64)? */
  function takes(u, cat, w, code) {
    const c = E.codeOf(u); if (cat === "infantry") return ["infantry", "hq", "engineer"].includes(u.cls) || (u.cls === "recce" && !(c || {}).armored);
    return u.cls === cat || (cat === "anti_tank" && gunRoom(u) > 0) || (!!c && (c.holds || []).includes(cat)) || u.groups.some((x) => x.w === w && (w || u.code === code));
  }
  /** Problems with adding `toe` anti-tank points to such a unit. */
  function gunRules(game, b, w, toe, add) {
    const held = addedGuns(b), now = sum(held, (g) => g.toe), most = gunRoom(b), full = (u, part) => u.max == null || E.toeOf(u) >= part * u.max - 1e-9, guns = Object.values(game.units).filter((u) => u.cls === "anti_tank" && !u.rp && E.toeOf(u) > 0);
    if (now + toe > most) add("illegal", `${b.name} may hold at most ${fmt(most)} anti-tank point${most > 1 ? "s" : ""}; it would have ${fmt(now + toe)}.`, b.side === "cw" ? "19.94" : "19.81");
    if (b.side === "cw") {
      if (game.gt < 75) add("illegal", "Infantry battalions take anti-tank points from Game-Turn 75.", "19.91");
      const above = new Set(); for (let r = E.parentOf(game, b); r && !above.has(r);) { above.add(r); const q = Object.values(game.units).find((x) => x.hq && [x.ref, ...(x.asRef || [])].includes(r)); r = q ? E.parentOf(game, q) : E.parentRef(r, game.gt, game.ops); }
      const low = guns.filter((u) => above.has(E.parentOf(game, u)) && !full(u, 1)); if (low.length) add("illegal", `${low[0].name} must be at full strength first.`, "19.96");
    } else {
      if (w.startsWith("cw|")) add("illegal", "Captured guns cannot be used for this.", "19.86"); if (held.some((g) => g.w !== w)) add("illegal", `${b.name} may hold only one type of anti-tank gun.`, "19.86");
      if (!now && toe < 3) add("illegal", "The first assignment is at least 3 points.", "19.8");
      const low = guns.filter((u) => u.side === "ax" && placeOf(game, u) && !full(u, 0.67)); if (low.length) add("illegal", `${low[0].name}${low.length > 1 ? ` and ${low.length - 1} more` : ""}: every Axis anti-tank unit must be at 67% of its maximum or more.`, "19.82");
      if (game.gt < 75) add("note", "The printed charts allow this only from Game-Turn 75. The rulebook has no date.", "19.82");
    }
  }
  /** Infantry points for one TOE point of a unit (20.3), and whether a gun point is needed too. */
  function infantryRate(u) {
    const r = refOf(u), text = `${u.name} ${r.sheet || ""}`, company = u.code ? E.codeOf(u).company : /\b(Coy|Company)\b/i.test(u.name);
    if (u.hq) return { n: 2, why: "a headquarters" };
    if (u.cls === "engineer") return /construction|\b(road|rr|railroad)\b/i.test(u.name) || u.code === "cw:uu" ? { n: 0, why: "a construction unit" } : company && !/\b(Bn|Battalion)\b/i.test(u.name) ? { n: 1, why: "an Engineer company" } : { n: 2, why: "an Engineer battalion" };
    if (u.cls === "recce") return { n: 2, why: "camel, motorcycle or unarmored recce" };
    if (u.up) return { n: 1, why: "upgraded infantry" };
    if (u.code === "cw:q") return { n: 2, why: "an Engineer battalion" };   // the Australian Pioneers
    if (/commando|layforce|special service|special air|\bSAS\b/i.test(text)) return { n: 3, why: "Commandos" };
    if (/folgore|ramcke/i.test(text)) return { n: 2, why: "Paratroops" };
    if (/heavy w|hvy|schwere|schwinf/i.test(u.name) || HEAVY.has(u.code)) return { n: 1, gun: true, why: "Heavy Weapons" };
    if (/bersag/i.test(u.name)) return { n: 2, why: "Bersaglieri" };
    if (/machine|\bMG\b|mitrg|maschinen/i.test(u.name) || MG.has(u.code)) return { n: 2, why: "a machinegun unit" };
    return { n: 1, why: "infantry" };
  }
  const notReady = (game, u) => (learning(u) ? `${u.name} still trains: ${fmt(u.train.done)} of ${fmt(u.train.need)} stages done.` : u.train && u.train.ready === stageKey(game) ? `${u.name} finishes training this stage, after the Reorganization Segment. It may join a unit next stage.` : "");
  /** Charge a unit and its headquarters for taking points in (19.68). */
  function charge(n, y, cp, lines) {
    for (const u of [y, y.parent && n.units[y.parent]].filter(Boolean)) {
      const m = E.inPlace(n, u.id).find((z) => z.u.id === u.id), dp = E.cohLoss(u, E.workCpa(n, u.id), cp); u.coh -= dp; u.stage.own += cp; if (E.rides(m)) u.stage.rode = (u.stage.rode || 0) + cp;
      lines.push(`${u.name}: ${fmt(cp)} CP${dp ? `, ${fmt(dp)} Disorganization` : ""}`);
    }
  }
  function costs(game, b, cp, add) { for (const u of [b, b.parent && game.units[b.parent]].filter(Boolean)) { const dp = E.cohLoss(u, E.workCpa(game, u.id), cp); if (dp) add("cost", `${u.name} goes over its CPA: ${fmt(dp)} Disorganization.`, "6.21"); if (u.stage.train) add("illegal", `${u.name} trains this stage. Taking in points costs CP and interrupts that.`, "17.33"); if (cp && u.flags.working) add("cost", `${u.name} is building. Spending CP makes this stage not count for the work.`, "24.12"); } }
  /** Take points off a counter with their share of the fuel, which is returned. An empty counter hands its trucks and cargo to `y`. */
  function takeOff(n, x, group, count, y, lines) {
    const room = E.tankCapacity(x, n.rulings); x.groups[group].toe -= count;
    const fuel = room ? Math.round(x.fuel * (1 - E.tankCapacity(x, n.rulings) / room)) : 0; x.fuel -= fuel; y.fuel += fuel;
    if (x.groups.some((z) => z.toe > 0)) return;                          // empty groups stay until the counter goes, so that group numbers hold
    const cargo = SUPPLIES.filter((z) => x.cargo[z]).map((z) => `${fmt(x.cargo[z])} ${z}`), trucks = TRUCKS.filter((z) => x.trucks[z]).map((z) => `${fmt(x.trucks[z])} ${z}`);
    for (const z of TRUCKS) y.trucks[z] += x.trucks[z]; for (const z of SUPPLIES) y.cargo[z] += x.cargo[z]; y.fuel += x.fuel;
    if (trucks.length || cargo.length) lines.push(`Also passed on: ${[trucks.length ? `${trucks.join(", ")} trucks` : "", ...cargo].filter(Boolean).join(", ")}`);
    delete n.units[x.id];
  }
  const clean = (n, x) => { if (n.units[x.id]) x.groups = x.groups.filter((z) => z.toe > 0); };
  const spill = (n, y, lines) => { const over = y.fuel - E.tankCapacity(y, n.rulings); if (over > 0) { y.fuel -= over; lines.push(`${fmt(over)} fuel did not fit in the tanks`); } };

  /** Replacement Points join a unit: 1 CP for each 2 TOE points, paid by the unit and by its headquarters (20.4, 19.68).
   * `rate` is points used for one TOE point; left out, the chart decides. gun: "unit:group" of the gun points Heavy Weapons need. */
  function absorb(game, { from, to, group = 0, n: count, two = false, rate = null, gun = "" }) {
    const [issues, add] = E.issueList(), a = game.units[from], b = game.units[to], g = a && a.groups[group], cat = g ? catOf(a, g) : "", auto = b && cat === "infantry" ? infantryRate(b) : { n: two ? 2 : 1 }, k = rate || auto.n || 1, toe = count / k;
    const [gid, gi] = String(gun).split(":"), gu = game.units[gid], gg = gu && gu.groups[+gi || 0], guns = auto.gun && gg;
    if (!a || !a.rp || !g || !b || b.rp) add("stop", "Choose Replacement Points and a unit in the same hex.");
    else {
      if (!E.samePlace(game, a, b)) add("stop", "They must be in the same hex, or the same place off the map.", "20.41");
      if (!whole(count)) add("stop", "Enter how many points join."); else if (count > g.toe) add("stop", `There are ${fmt(g.toe)}.`); else if (count % k) add("stop", `Enter a multiple of ${k}: ${k} points make one TOE point.`);
      const wait = notReady(game, a); if (wait) add("illegal", wait, "20.43, 20.49");
      if (cat === "infantry") {
        if (!takes(b, cat)) add("illegal", `${b.name} is not rebuilt with Infantry points.`, "20.3");
        else if (!auto.n) add("illegal", `${b.name} is a construction unit. It takes no Replacement Points; if eliminated it returns by itself.`, "20.3");
        else add("note", `${fmt(k)} Infantry point${k > 1 ? "s" : ""}${auto.gun ? " and 1 gun point" : ""} for each TOE point: ${rate ? "as you set it" : `it counts as ${auto.why}`}.`, "20.3");
        if (auto.why === "Commandos" && a.commando !== b.id) add("illegal", `${b.name} needs Commando points, trained twelve stages by the unit itself.`, "17.6");
        if (auto.gun && whole(count)) {
          if (!gg || !gu.rp || !GUNS.includes(catOf(gu, gg)) || !E.samePlace(game, gu, b)) add("illegal", "Heavy Weapons also need one gun point in the hex for each TOE point.", "20.3, 19.64");
          else { if (gg.toe < toe) add("stop", `There are ${fmt(gg.toe)} gun points and ${fmt(toe)} are needed.`); const w = notReady(game, gu); if (w) add("illegal", w, "20.43"); }
        }
      }
      else if (!takes(b, cat, g.w, a.code)) add("illegal", `${b.name} does not use this type. Tanks go to tank battalions, guns to gun units, recce to recce units.`, "19.64");
      if (cat === "recce" && b.cls === "recce") {
        if (!(REF.codes[b.code] || {}).armored) add("illegal", `${b.name} is not shown as armored. Camel, motorcycle and unarmored recce units are rebuilt with Infantry points.`, "20.3");
        else if (k === 1) add("note", "An Armored Car unit needs two points for each TOE point; an Armored Recce unit needs one. Tick the box if this is an Armored Car unit.", "20.3");
      }
      const most = mostToe(b, g.w), own = ownStrength(b);
      const lost = cat === "anti_tank" && gunRoom(b) ? Math.max(0, printed(b, g.w) - sum(b.groups.filter((x) => x.w === g.w), (x) => x.toe)) : 0;      // its own printed guns come first
      if (cat === "anti_tank" && gunRoom(b)) { if (toe > lost) gunRules(game, b, g.w, toe - lost, add); if (lost && toe > 0 && most != null && own + Math.min(toe, lost) > most) add("illegal", `${b.name} may have at most ${fmt(most)} TOE points of its own.`, "19.61"); }
      else if (most === 0 && toe > 0) add("illegal", `${b.name} has no TOE points of its own.`, "19.61, 4.46");
      else if (most != null && toe > 0 && own + toe > most) add("illegal", `${b.name} may have at most ${fmt(most)} TOE points${b.max !== most ? " with only US tanks" : ""}; it would have ${fmt(own + toe)}.`, "19.61");
      if (!b.hq && !E.toeOf(b)) add("note", "A unit that lost all its points in combat may not be rebuilt. One that lost them to breakdown may.", "19.62");
      add("note", "Only in the Reorganization Segment.", "20.49"); if (toe > 0) costs(game, b, toe / 2, add);
    }
    return E.action(game, b ? `${fmt(count || 0)} points join ${b.name}` : "Replacement Points", issues, (n, lines) => {
      const x = n.units[from], y = n.units[to], w = x.groups[group].w; charge(n, y, toe / 2, lines);
      const t = y.groups.find((z) => z.w === w); if (t) t.toe += toe; else y.groups.push({ w, toe });
      takeOff(n, x, group, count, y, lines); if (guns) { const z = n.units[gid]; if (z) { takeOff(n, z, +gi || 0, toe, y, lines); clean(n, z); lines.push(`${fmt(toe)} ${gg.w ? REF.weapons[gg.w].name : "gun"} points used for the heavy weapons`); } }
      clean(n, x); spill(n, y, lines);
    });
  }
  function setFor(x, b) {
    const c = E.codeOf(b); x.forId = b.id; if (c || b.cpaSet != null) x.cpaFor = b.cpaSet != null ? b.cpaSet : E.profile({ ...b, trucks: { light: 0, medium: 0, heavy: 0 } }).base; else delete x.cpaFor;
    if (!x.groups.some((g) => g.w)) x.code = c && c.cls === x.cls ? b.code : null;
  }
  const isCommando = (u) => !!u.train && u.train.need === P.training.commando;
  /** The instructor or the kind of training changed: enrol again if that is legal. */
  function again(n, x, lines) { if (!x.stage.train) return; leave(n, x); if (!problems(n, x).some(([l]) => l !== "note")) enrol(n, x); else lines.push("They stop training for this stage: the instructor must change"); }
  /** Points are promised to a unit, and then have its CPA (20.41, 20.42). */
  function assign(game, { from, to }) {
    const [issues, add] = E.issueList(), a = game.units[from], b = game.units[to]; if (!a || !a.rp || !b || b.rp || E.isConvoy(b) || b.cls === "squad") add("stop", "Choose the points and the unit they are for.");
    return E.action(game, a && b ? `${a.name} are for ${b.name}` : "Replacement Points", issues, (n, lines) => {
      const x = n.units[from], moved = isCommando(x) && learning(x) && x.forId !== to; setFor(x, n.units[to]);
      if (moved) { if (x.train.done) lines.push(`Commando training starts over with ${b.name}: ${fmt(x.train.done)} stages are lost (17.6)`); x.train.done = 0; again(n, x, lines); }
      if (x.cpaFor != null) lines.push(`Their CPA is ${fmt(x.cpaFor)} (20.42)`);
    });
  }
  /** From the Tunis box to Tripoli, off the map (8.8). */
  function toTripoli(game, id) {
    const [issues, add] = E.issueList(), u = game.units[id]; if (!u || !u.camp || validHex(u.hex) || u.camp === "Tripoli") add("stop", "Only units waiting in another off-map box can do this.");
    return E.action(game, u ? `${u.name} moved to Tripoli` : "Move", issues, (n) => { leave(n, n.units[id]); n.units[id].camp = "Tripoli"; });
  }
  /** Part of a counter becomes one of its own. */
  function splitPoints(game, { from, group = 0, n: count }) {
    const [issues, add] = E.issueList(), a = game.units[from], g = a && a.groups[group]; if (!a || !a.rp || !g) add("stop", "Choose the points."); else if (!whole(count) || count >= E.toeOf(a) || count > g.toe) add("stop", `Enter how many leave, fewer than all ${fmt(E.toeOf(a))}.`);
    return E.action(game, a ? `${fmt(count || 0)} points split from ${a.name}` : "Replacement Points", issues, (n) => {
      const x = n.units[from], y = { ...E.clone(x), id: `u${++n.seq}`, name: E.freeName(n, `${x.name.replace(/, part( \d+)?$/, "")}, part`), groups: [{ w: x.groups[group].w, toe: count }], trucks: { light: 0, medium: 0, heavy: 0 }, cargo: E.noStock(), fuel: 0 };
      // Water already paid stays with the first counter.
      y.stage.waterPaid = 0; y.stage.wateredTrucks = 0; n.units[y.id] = y; takeOff(n, x, group, count, y, []); clean(n, x);
    });
  }
  /** Commando points train twelve stages with the unit they are for (17.6). */
  function commando(game, id, on) {
    const [issues, add] = E.issueList(), u = game.units[id]; if (!u || !u.train || u.cls !== "infantry") add("stop", "Only untrained Infantry points can become Commando points.");
    return E.action(game, u ? `${u.name}: ${on ? "Commando" : "ordinary infantry"} training` : "Training", issues, (n, lines) => { const x = n.units[id]; if (on && x.train.done) { lines.push(`${fmt(x.train.done)} stages of ordinary training do not count`); x.train.done = 0; } x.train.need = on ? P.training.commando : P.training.infantry; lines.push(`${fmt(x.train.need)} stages in all`);
      again(n, x, lines); });
  }

  /* ---------- upgrading (20.5, 20.77) ---------- */
  const LIGHT = { cw: ["cw|Stuart M3"], de: ["de|PzII"], it: ["it|M11/39", "it|L6/40", "it|Autoblinda 41 recce point (ID Code vv)"] };
  /** "recce", "infantry" or "": what kind of upgrade a unit can still take. */
  function canUpgrade(u) {
    const c = E.codeOf(u); if (u.up || !c || u.rp) return ""; const id = u.code.split(":")[1], sheet = refOf(u).sheet || "";
    if (u.side === "cw" && u.cls === "infantry") return ["n", "p", "r", "s"].includes(id) ? "infantry" : "";
    if (u.cls !== "recce" || c.r.at) return "";
    if (u.side === "cw") return /^(hh|jj|kk|ll|mm|nn|pp|qq|rr|ss|tt)$/.test(id) && !(/Division/.test(sheet) && !/Armou?red Div/.test(sheet)) && !/18th Australian/.test(sheet) ? "recce" : "";
    return ["it:ww", "de:ff"].includes(u.code) ? "recce" : "";
  }
  function upgrade(game, { from, group = 0, to }) {
    const [issues, add] = E.issueList(), a = game.units[from], g = a && a.groups[group], b = game.units[to], kind = b ? canUpgrade(b) : "", inf = kind === "infantry", count = inf ? ownStrength(b) : 1, cat = g ? catOf(a, g) : "";
    if (!a || !a.rp || !g || !b) add("stop", "Choose the points and the unit to upgrade."); else if (!kind) add("stop", `${b.name} cannot be upgraded.`, "20.51, 20.77");
    else {
      if (!E.samePlace(game, a, b)) add("stop", "They must be in the same hex, or the same place off the map.", "20.41");
      if (inf ? cat !== "infantry" : !(LIGHT[(b.code || "").split(":")[0]] || []).includes(g.w)) add("stop", inf ? "This upgrade takes Infantry points." : `This upgrade takes ${{ cw: "a Stuart", de: "a PzII", it: "an M11/39, L6/40 or Autoblinda 41" }[b.code.split(":")[0]]}.`, inf ? "20.77" : "20.53");
      if (count > g.toe || !count) add("stop", `It takes ${fmt(count)} points, one for each TOE point, all at once.`, "20.77");
      const first = inf ? 87 : 39; if (game.gt < first) add("illegal", `Not before Game-Turn ${first}.`, inf ? "20.77" : "20.55");
      const wait = !inf && notReady(game, a); if (wait) add("illegal", wait, "20.43"); add("note", "Only in the Reorganization Segment.", "20.49"); costs(game, b, count / 2, add);
    }
    return E.action(game, b ? `${b.name} upgraded` : "Upgrade", issues, (n, lines) => {
      const x = n.units[from], y = n.units[to]; charge(n, y, count / 2, lines); y.up = true;
      if (!inf && (y.max == null || E.toeOf(y) < y.max)) { const t = y.groups.find((z) => !z.w); if (t) t.toe += 1; else y.groups.push({ w: null, toe: 1 }); lines.push("1 TOE point added"); }
      takeOff(n, x, group, count, y, lines); clean(n, x); spill(n, y, lines);
      lines.push(inf ? "Close Assault is now 2 in attack and 2 in defence" : "Anti-Armor is now 1, and Offensive Close Assault 3");
    });
  }
  /** Ratings of a unit's own points after an upgrade (20.54, 20.77). */
  const upgraded = (u, g, r) => (!u.up || g.w || !r ? r : u.cls === "infantry" ? { ...r, off: 2, def: 2 } : { ...r, at: 1, off: Math.max(3, r.off || 0) });

  /* ---------- reminders ---------- */
  function due(game) {
    const units = Object.values(game.units), b = book(game), arrive = game.side === "ax" ? sum(Object.values(suggest(game)), (k) => k) : sum(arrivingPlans(game), (p) => (p.gt < game.gt ? ashore(game, p) : 0)) + Math.max(0, Math.min(shareNow(game).max, sum(arrivingPlans(game).filter((p) => p.gt === game.gt), (p) => ashore(game, p))));
    const from = nextMonth(game.gt), end = nextMonth(from); let k = from; while (k < end && b.rolled[k]) k++;
    const plan = game.side === "cw" && game.ops === 1 && monthStarts(game.gt) && k < end && k <= 111, some = (u) => !u.rp || E.toeOf(u) > 0;
    const idle = units.filter((u) => some(u) && needsTraining(u) && !u.stage.train && !problems(game, u).some(([l]) => l !== "note"));
    const ready = units.filter((u) => u.rp && some(u) && !notReady(game, u)), orphan = units.filter((u) => u.rp && u.forId && !game.units[u.forId]);
    const alone = units.filter((u) => some(u) && needsTraining(u) && !u.stage.train && problems(game, u).some(([l, , c]) => l === "illegal" && c === "17.35"));     // in or out of a training area, but with nobody to teach them
    return { arrive, extra: extras(game), plan: plan ? k : 0, idle, ready, orphan, alone };
  }

  Object.assign(E, { replacements: book, planItem, poolLeft, periodsOf, unusedPoints, itemsOf, columnGt, nextMonth, monthStarts, tonsFor, rollProduction, dropPlan, setBefore, arrivingPlans, shareNow, suggestArrivals: suggest, extras, receive, receiveExtra, addPoints, planRest: rest, tonsOf, campOf: placeOf,
    needsTraining, stagesLeft, trainProblems: problems, teacherFor, train, stopTraining, trainingEnds, graduate, untrain, infantryRate, notReady, absorb, assign, splitPoints, toTripoli, commando, canUpgrade, takes, mostToe, ownStrength, gunRoom, addedGuns, inParen, upgrade, upgraded, replaceDue: due });
})(typeof window !== "undefined" ? window : globalThis);
