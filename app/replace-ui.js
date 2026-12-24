/* The Replacements tab: orders and production, arrivals, training, points joining units. Arithmetic is in replace.js. */
window.CNAReplaceUI = function (h) {
  "use strict";
  const E = window.CNA, REF = E.REF, f = E.fmt, { esc, opts, cite, check, place, later, toast, setGame } = h, game = () => h.game(), ITEMS = REF.production.items;
  const LEVEL = { stop: "Needed", illegal: "Not allowed", cost: "Costs", note: "Note", unknown: "Check" }, PER = { turn: "Game-Turn", half: "half month", month: "month" }, NAT = { de: "German", it: "Italian", ax: "Axis", cw: "" };
  const fresh = () => ({ item: "", n: "", gt: "", early: false, rgt: "", dice: {}, where: "", amt: {}, xwhere: "", type: "", an: "", awhere: "", trained: false, cfor: "", bitem: "", bn: "", school: {}, rp: "", to: "", jn: "", two: false, rate: "", gun: "", forTo: "", sn: "", up: "" });
  let s = fresh(), last = "", seen = {};
  const d6 = () => 1 + Math.floor(Math.random() * 6), val = (p) => p.split(".").reduce((o, k) => (o == null ? o : o[k]), s), n = (v) => (v === "" || v == null ? NaN : +v), signed = (v) => `${v > 0 ? "+" : v < 0 ? "\u2212" : ""}${Math.abs(v)}`;
  const at = (p, o = "") => `data-xf="${esc(p)}" data-k="x${esc(p)}" ${o}`;
  const num = (p, label, o = "", ph = "") => `<label class="f">${label}<input type="number" min="0" ${at(p, o)} placeholder="${esc(ph)}" value="${esc(val(p) == null ? "" : val(p))}"></label>`;
  const txt = (p, label, ph = "") => `<label class="f">${label}<input class="hex" maxlength="7" ${at(p, "data-hex")} placeholder="${esc(ph)}" value="${esc(val(p))}"></label>`;
  const sel = (p, label, list) => `<label class="f">${label}<select ${at(p)}>${opts(list, val(p))}</select></label>`;
  const tick = (p, label) => check(at(p), val(p), label);
  const broken = (a) => a.issues.filter((i) => i.level === "illegal").map((i) => i.text).join("|");
  const doing = (name, label) => { const a = JOBS[name](); seen[name] = broken(a); return `${a.issues.length ? `<ul class="issues">${a.issues.map((i) => `<li class="${i.level === "stop" ? "unknown" : i.level}"><b>${LEVEL[i.level]}</b>${esc(i.text)}${cite(i.cite)}</li>`).join("")}</ul>` : ""}${a.lines.length ? `<ul class="small">${a.lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>` : ""}
    <div class="row"><button class="main" data-act="x-do" data-id="${name}"${a.blocked ? " disabled" : ""}>${a.legal || a.blocked ? label : "Do it anyway"}</button>${a.legal || a.blocked ? "" : `<span class="soft small">The log will say it broke the rules.</span>`}</div>`; };
  function sync(g) {
    const now = `${g.id} ${g.gt}/${g.ops}`; if (now === last) return;
    if (!last || last.split(" ")[0] !== g.id) s = fresh(); else { s.dice = {}; s.amt = {}; s.school = {}; s.gt = s.rgt = ""; }
    last = now;
  }
  const spot = (v) => ({ TRIPOLI: "Tripoli", TUNIS: "Tunis" }[v] || v);

  /* ---------- what each button does ---------- */
  const ids = (g, on) => Object.values(g.units).filter((u) => (on ? u.stage.train : !u.stage.train && E.needsTraining(u)) && s.school[u.id]).map((u) => u.id);
  const rpOf = () => { const [id, i] = String(s.rp).split(":"); return { from: id, group: +i || 0 }; };
  const amounts = () => { const g = game(), def = E.suggestArrivals(g); return Object.fromEntries(E.arrivingPlans(g).map((p) => [p.id, s.amt[p.id] == null || s.amt[p.id] === "" ? def[p.id] || 0 : +s.amt[p.id]])); };
  const orderGt = (g) => (s.gt === "" ? (g.side === "ax" ? g.gt + (ITEMS[s.item] || { delay: 2 }).delay : E.nextMonth(g.gt)) : +s.gt);
  const firstRoll = (g) => { const b = E.replacements(g), from = E.monthStarts(g.gt) ? E.nextMonth(g.gt) : g.gt, end = E.nextMonth(from); for (let k = from; k < end; k++) if (!b.rolled[k]) return k; return from; };
  const JOBS = {
    order: () => E.planItem(game(), { item: s.item, n: n(s.n), gt: orderGt(game()), early: s.early }),
    roll: () => E.rollProduction(game(), { gt: s.rgt === "" ? firstRoll(game()) : +s.rgt, light: +s.dice.light, medium: +s.dice.medium, heavy: +s.dice.heavy, inf1: +s.dice.inf1, inf2: +s.dice.inf2, early: s.early }),
    receive: () => E.receive(game(), { where: spot(s.where), amounts: amounts() }), extra: () => E.receiveExtra(game(), { name: (E.extras(game())[0] || {}).name, where: s.xwhere }),
    add: () => E.addPoints(game(), { type: s.type, n: n(s.an), where: spot(s.awhere), trained: s.trained, forId: s.trained ? s.cfor : "" }), before: () => E.setBefore(game(), s.bitem, n(s.bn)),
    train: () => E.train(game(), ids(game(), false)), stop: () => E.stopTraining(game(), ids(game(), true)),
    join: () => E.absorb(game(), { ...rpOf(), to: s.to, two: s.two && kindOf() === "recce", rate: kindOf() === "infantry" && s.rate !== "" ? +s.rate : null, gun: s.gun, n: n(s.jn) }),
    assign: () => E.assign(game(), { from: rpOf().from, to: s.forTo }), split: () => E.splitPoints(game(), { ...rpOf(), n: n(s.sn) }), up: () => E.upgrade(game(), { ...rpOf(), to: s.up }),
  };
  const AFTER = { order: () => { s.n = ""; }, roll: () => { s.dice = {}; s.rgt = ""; }, receive: () => { s.amt = {}; }, extra: () => { s.xwhere = ""; }, add: () => { s.an = ""; }, before: () => { s.bn = ""; }, train: () => { s.school = {}; }, stop: () => { s.school = {}; }, join: () => { s.jn = ""; }, assign: () => {}, split: () => { s.sn = ""; }, up: () => { s.up = ""; } };

  function tab() {
    const g = game(); sync(g); const have = settle(g);
    return `<div class="cols two"><section class="panel">${points(g, have)}</section><div class="stackcol"><section class="panel" id="training">${training(g)}</section><section class="panel" id="landing">${arrivals(g)}</section><section class="panel" id="orders">${orders(g)}</section></div></div>`;
  }

  /* ---------- points in play ---------- */
  const nameOf = (u, x) => (x.w ? REF.weapons[x.w].name : u.cls === "infantry" ? "Infantry" : "Recce");
  const kindOf = () => { const { from, group } = rpOf(), u = game().units[from], x = u && u.groups[group]; return !x ? "" : x.w ? REF.weapons[x.w].cat : u.cls === "infantry" ? "infantry" : "recce"; };
  const pools = (g) => Object.values(g.units).filter((u) => u.rp).flatMap((u) => u.groups.map((x, i) => ({ id: `${u.id}:${i}`, u, x }))).filter((r) => r.x.toe > 0);
  const near = (g, u) => Object.values(g.units).filter((v) => !v.rp && !["convoy", "squad"].includes(v.cls) && E.validHex(E.campOf(g, u)) && E.campOf(g, v) === E.campOf(g, u));
  /** Other points: forget what was chosen for the last ones. */
  const choose = (id) => { s.rp = id; s.to = s.gun = s.up = s.forTo = s.jn = s.sn = s.rate = ""; };
  function settle(g) {
    const list = pools(g); if (!list.some((r) => r.id === s.rp)) choose(list.length ? list[0].id : "");
    const r = list.find((x) => x.id === s.rp); if (!r) return { list };
    const cat = kindOf(), here = near(g, r.u), fits = (u) => E.takes(u, cat, r.x.w, r.u.code) && (cat !== "recce" || !!(E.codeOf(u) || {}).armored) && (u.cls === cat || room(u)), most = (u) => E.mostToe(u, r.x.w), room = (u) => (cat === "anti_tank" && E.gunRoom(u) ? E.toeOf(u) - E.ownStrength(u) < E.gunRoom(u) : most(u) == null || E.ownStrength(u) < most(u));
    const to = here.sort((a, b) => (b.id === r.u.forId) - (a.id === r.u.forId) || fits(b) - fits(a) || room(b) - room(a) || a.name.localeCompare(b.name)); if (!to.some((u) => u.id === s.to)) { s.to = to.length ? to[0].id : ""; s.rate = ""; }
    const guns = list.filter((x) => x.x.w && ["artillery", "anti_tank", "anti_air"].includes(REF.weapons[x.x.w].cat) && E.campOf(g, x.u) === E.campOf(g, r.u)); if (!guns.some((x) => x.id === s.gun)) s.gun = guns.length ? guns[0].id : "";
    const ups = here.filter((u) => g.gt >= (cat === "infantry" ? 87 : 39) && (E.canUpgrade(u) === "infantry" ? cat === "infantry" : E.canUpgrade(u) === "recce" && ["tank", "recce"].includes(cat))); if (!ups.some((u) => u.id === s.up)) s.up = ups.length ? ups[0].id : "";
    const all = Object.values(g.units).filter((u) => !u.rp && !["convoy", "squad"].includes(u.cls)).sort((a, b) => fits(b) - fits(a) || a.name.localeCompare(b.name)); if (!all.some((u) => u.id === s.forTo)) s.forTo = r.u.forId && g.units[r.u.forId] ? r.u.forId : all.length ? all[0].id : "";
    return { list, r, to, guns, ups, all, cat };
  }
  const state = (g, u) => (u.train && u.train.done < u.train.need ? `${u.stage.train ? "Training" : "Untrained"}, ${f(u.train.done)} of ${f(u.train.need)} stages` : E.notReady(g, u) ? "Ready next stage" : "Trained");
  function points(g, { list, r, to, guns, ups, all, cat }) {
    const head = `<h2>Replacement Points in play</h2><p class="soft small">They move on the Plan a move tab, in the Truck Convoy Phase. Infantry points need trucks. They may only defend, at Morale \u22123, and may never go over their CPA.${cite("20.42, 20.46 to 20.48")}</p>`;
    if (!r) return `${head}<p class="empty">None. Order them, bring in arrivals or add them by hand on this page. Repaired vehicles appear here too.</p>${byHand(g)}`;
    const hexes = [...new Set(list.map((x) => E.campOf(g, x.u)))].sort(), rate = cat === "infantry" && g.units[s.to] ? E.infantryRate(g.units[s.to]) : null, wait = E.notReady(g, r.u), trainee = r.u.train && r.u.cls === "infantry" && r.u.train.done < r.u.train.need;
    return `${head}${hexes.map((hex) => `<div class="hexhead"><span>${esc(hex || "Not placed")} <span class="soft">${esc(place(hex))}</span></span></div><div class="scroll"><table>${list.filter((x) => E.campOf(g, x.u) === hex).map((x) => `<tr><td><button class="link" data-act="x-rp" data-id="${x.id}"${x.id === s.rp ? ' aria-current="true"' : ""}>${f(x.x.toe)} ${esc(nameOf(x.u, x.x))}</button></td><td class="small">${esc(x.u.name)}${x.u.forId && g.units[x.u.forId] ? `, for ${esc(g.units[x.u.forId].name)}` : ""}</td><td class="small">${state(g, x.u)}</td><td class="n"><button class="link" data-act="t-unit" data-id="${x.u.id}">Open</button></td></tr>`).join("")}</table></div>`).join("")}
      <h2 style="margin-top:1.2rem">${f(r.x.toe)} ${esc(nameOf(r.u, r.x))}</h2><h3>Join a unit</h3><p class="soft small">In the Reorganization Segment, in the same hex. 1 CP for each 2 TOE points, for the unit and its headquarters.${cite("20.4, 19.68")}</p>
      ${wait ? `<ul class="issues"><li class="note"><b>Wait</b>${esc(wait)}${cite("20.43, 20.49")}</li></ul><details data-keep="xearly"${h.isOpen("xearly")}><summary>Join before then</summary>` : ""}${to.length ? `<div class="row">${sel("to", "Unit", to.map((u) => [u.id, `${u.name}, ${f(E.ownStrength(u))}${u.max ? ` of ${f(u.max)}` : ""}${E.toeOf(u) > E.ownStrength(u) ? `, plus ${f(E.toeOf(u) - E.ownStrength(u))} anti-tank` : ""}`]))}${num("jn", "Points used", `max="${r.x.toe}"`)}${rate ? sel("rate", "Points for one TOE", [["", `${rate.n || 1} (chart)`], ...[1, 2, 3].filter((k) => k !== rate.n).map((k) => [k, k])]) : ""}${rate && rate.gun ? sel("gun", "Gun points", [["", "None"], ...guns.map((x) => [x.id, `${f(x.x.toe)} ${nameOf(x.u, x.x)}`])]) : ""}</div>${cat === "recce" ? `<div class="chips">${tick("two", "Armored Car unit: two points for one")}</div>` : ""}${doing("join", "Join the unit")}` : `<p class="soft">No unit in this hex to join.</p>`}${wait ? "</details>" : ""}
      ${ups.length ? `<h3>Upgrade a unit</h3><p class="soft small">${cat === "infantry" ? "One Infantry point for each TOE point, all at once. The unit then fights at 2 and 2." : "One light tank or armored recce point gives the unit an Anti-Armor strength of 1."}${cite(cat === "infantry" ? "20.77" : "20.5")}</p><div class="row">${sel("up", "Unit", ups.map((u) => [u.id, u.name]))}</div>${doing("up", "Upgrade it")}` : ""}
      ${r.u.camp && !E.validHex(E.normHex(r.u.hex)) ? `<p class="small">They wait off the map in ${esc(r.u.camp)}. When they enter it, open them and enter the hex. ${r.u.camp === "Tripoli" ? "" : `<button data-act="x-tripoli" data-id="${r.u.id}">Move to Tripoli</button>`}${cite("8.8")}</p>` : ""}
      <details data-keep="xsplit"${h.isOpen("xsplit")}><summary>Assign or split</summary><p class="soft small">Points are meant for one unit, and then have its CPA.${cite("20.41, 20.42")}</p>${all.length ? `<div class="row">${sel("forTo", "For", all.map((u) => [u.id, u.name]))}</div>${doing("assign", "Assign them")}` : ""}<div class="row">${num("sn", "Points that leave the group", `max="${r.x.toe}"`)}</div>${doing("split", "Split them off")}${trainee ? `<div class="row"><button data-act="x-commando" data-id="${r.u.id}">${r.u.train.need === REF.production.training.commando ? "Train as ordinary infantry" : "Train as Commandos (12 stages)"}</button></div>` : ""}</details>${byHand(g)}`;
  }
  const typeList = (g, trucks) => [["", "Choose"], ...Object.entries(ITEMS).filter(([, x]) => x.side === g.side && (trucks || !x.truck)).map(([k, x]) => [k, `${x.name}${x.nat === "cw" ? "" : ` (${NAT[x.nat]})`}`])];
  const home = (g) => (g.side === "ax" ? "Tripoli" : "E1830");
  const byHand = (g) => `<details data-keep="xadd"${h.isOpen("xadd")} style="margin-top:.6rem"><summary>Add points by hand</summary><div class="row">${sel("type", "Type", typeList(g))}${num("an", "Points")}${txt("awhere", "Hex", home(g))}</div><div class="chips">${tick("trained", "Already trained")}</div>${s.trained && /:infantry$/.test(s.type) ? commandoFor(g) : ""}${doing("add", "Add them")}</details>`;

  function commandoFor(g) {
    const list = Object.values(g.units).filter((u) => !u.rp && u.cls === "infantry" && E.infantryRate(u).why === "Commandos"); if (!list.some((u) => u.id === s.cfor)) s.cfor = "";
    return list.length ? `<div class="row">${sel("cfor", "Commando points for", [["", "No, ordinary infantry"], ...list.map((u) => [u.id, u.name])])}</div>` : "";
  }

  /* ---------- training ---------- */
  function training(g) {
    const all = Object.values(g.units).filter((u) => E.needsTraining(u) && (!u.rp || E.toeOf(u) > 0)).sort((a, b) => E.campOf(g, a).localeCompare(E.campOf(g, b)) || a.name.localeCompare(b.name)), now = all.filter((u) => u.stage.train), can = [], not = [];
    for (const u of all.filter((x) => !x.stage.train)) (E.trainProblems(g, u).some(([l]) => l !== "note") ? not : can).push(u);
    const line = (u) => `<label class="unit"><input type="checkbox" data-school="${u.id}" data-k="sch${u.id}"${s.school[u.id] ? " checked" : ""}><span class="name">${esc(u.name)}</span><span class="soft small">${esc(E.campOf(g, u) || "Not placed")}, ${u.train ? "" : `Morale ${signed(u.morale)} of ${signed(REF.units[u.ref].morale)}, `}${f(E.stagesLeft(u))} stages left</span></label>`;
    const why = new Map(); for (const u of not) { const p = E.trainProblems(g, u).find(([l]) => l !== "note"), t = p[1].replace(u.name, "").replace(/^:? /, "").replace(/^./, (c) => c.toUpperCase()); why.set(t, [...(why.get(t) || []), u]); }
    return `<h2>Training${cite("17.3, 20.43")}</h2><p class="soft small">Enter it once in each stage, in the Training Segment. ${g.side === "cw" ? "Six stages raise a unit's Basic Morale by 1." : "Axis units need no training, only new Replacement Points do."} Whoever trains may not move or spend CP.</p>
      ${now.length ? `<h3>Training this stage</h3>${now.map(line).join("")}${ids(g, true).length ? doing("stop", "Stop their training") : `<p class="soft small">Tick units to stop their training.</p>`}` : ""}
      ${can.length ? `<h3>Can train now</h3>${can.map(line).join("")}<div class="row"><button data-act="x-all">Tick all</button></div>${ids(g, false).length ? doing("train", "Train them this stage") : ""}` : all.length ? "" : `<p class="empty">Nobody needs training.</p>`}
      ${not.length ? `<details data-keep="xnot"${h.isOpen("xnot")}><summary>${not.length} untrained and not able to train here</summary>${[...why].map(([t, us]) => `<p class="small"><b>${esc(t)}</b></p>${us.map(line).join("")}`).join("")}</details>${!can.length && ids(g, false).length ? doing("train", "Train them this stage") : ""}` : ""}`;
  }

  /* ---------- arrivals ---------- */
  function arrivals(g) {
    const all = E.arrivingPlans(g), list = all.filter((p) => E.planRest(p) > E.aboard(g, p.id)), extra = E.extras(g), share = E.shareNow(g);
    const afloat = E.sum(all, (p) => Math.min(E.planRest(p), E.aboard(g, p.id)));
    return `<h2>Arrivals</h2>${afloat ? `<p class="small">${f(afloat)} point${afloat === 1 ? " is" : "s are"} in the naval convoys. <button class="link" data-act="go" data-id="sea-land">Land them on the Ports tab</button></p>` : ""}${list.length ? `<p class="soft small">${g.side === "ax" ? `They land at Tripoli in the Naval Convoy Arrival Phase. Tripoli is off the map.${list.some((p) => !ITEMS[p.item].delay) ? " The French guns wait in Tunis." : ""}` : `Spread evenly over the Game-Turn's stages: up to ${f(Math.max(0, share.max))} more may arrive now, in Cairo or Alexandria.`}${cite(g.side === "ax" ? "20.21" : "20.74, 20.76")}</p><div class="row">${list.map((p) => num(`amt.${p.id}`, `${esc(ITEMS[p.item].name)}${ITEMS[p.item].nat === "de" || ITEMS[p.item].nat === "it" ? ` (${NAT[ITEMS[p.item].nat]})` : ""}<br>${f(E.planRest(p) - E.aboard(g, p.id))} due${p.gt < g.gt ? ` since GT ${p.gt}` : ""}`, `max="${E.planRest(p) - E.aboard(g, p.id)}"`, String(amounts()[p.id]))).join("")}${txt("where", "Hex", home(g))}${g.side === "ax" ? `<button data-act="x-where" data-id="TRIPOLI">Tripoli</button>${list.some((p) => !ITEMS[p.item].delay) ? `<button data-act="x-where" data-id="TUNIS">Tunis</button>` : ""}` : `<button data-act="x-where" data-id="E1830">Cairo</button><button data-act="x-where" data-id="E3613">Alexandria</button>`}</div><p class="soft small">Empty boxes use the suggested number.</p>${doing("receive", "Bring them in")}` : afloat ? "" : `<p class="empty">Nothing you ordered is due this Game-Turn.</p>`}
      ${extra.length ? `<h3>${esc(extra[0].name)}</h3><p class="small">${extra[0].lots.map(([w, k]) => `${f(k)} ${esc(REF.weapons[w].name)}`).join(", ")}. These are extra to the pool.</p><div class="row">${txt("xwhere", "Hex", "E3613")}</div>${doing("extra", "Bring it in")}` : ""}`;
  }

  /* ---------- orders and production ---------- */
  function orders(g) {
    const ax = g.side === "ax", gt = orderGt(g), at = E.columnGt(g, gt, s.early, (ITEMS[s.item] || { delay: 2 }).delay), items = E.itemsOf(g).map(([k, x]) => ({ k, x, left: E.poolLeft(g, k, at) })), avail = items.filter((i) => i.left.open && i.left.now > 0), done = E.replacements(g).plans.filter((p) => p.gt >= g.gt || E.planRest(p) > 0).sort((a, b) => a.gt - b.gt || a.id - b.id);
    const label = (i) => `${i.x.name}${ax ? ` (${NAT[i.x.nat]})` : ""}`, per = (l) => (l.max == null ? "" : `${f(l.max)} per ${PER[l.per]}`);
    const list = [["", "Choose"], ...items.filter((i) => i.left.open || i.k === s.item).map((i) => [i.k, `${label(i)}, ${f(i.left.now)} now`])];
    const planned = [...new Set(done.map((p) => p.gt))];
    return `<h2>${ax ? "Orders" : "Production"}${cite(ax ? "20.6" : "20.7")}</h2><p class="soft small">${ax ? "Ordered in the Naval Convoy Schedule Phase, at least two Game-Turns ahead." : `Planned in the first Game-Turn of each month, for the whole of the next. ${E.monthStarts(g.gt) ? `Now: Game-Turns ${E.nextMonth(g.gt)} to ${E.nextMonth(E.nextMonth(g.gt)) - 1}.` : `Next: Game-Turn ${E.nextMonth(g.gt)}.`}`}</p>
      <div class="row">${sel("item", "Type", list)}${num("n", "Points")}${num("gt", "Arrive in Game-Turn", 'max="111"', String(gt))}</div><div class="chips">${tick("early", "Planned before this game was entered here")}</div>${s.item ? doing("order", "Order them") : ""}
      <details data-keep="xpool"${h.isOpen("xpool")}><summary>What can arrive in Game-Turn ${gt}</summary><div class="scroll"><table><tr><th>Type</th><th class="n">Now</th><th class="n">Left in all</th><th>Limit</th>${ax ? `<th class="n">Tons each</th>` : ""}</tr>${avail.map((i) => `<tr><td><button class="link" data-act="x-item" data-id="${esc(i.k)}">${esc(label(i))}</button></td><td class="n">${f(i.left.now)}</td><td class="n">${f(i.left.all)}</td><td class="small">${per(i.left)}</td>${ax ? `<td class="n">${f(i.x.tons)}</td>` : ""}</tr>`).join("")}</table></div></details>
      ${ax ? "" : `<h3>Trucks and infantry</h3><p class="soft small">Rolled for each Game-Turn: a die for each truck type and two for infantry.${cite("20.73, 20.78")}</p><div class="row">${num("rgt", "Game-Turn", 'max="111"', String(firstRoll(g)))}${[["light", "Light"], ["medium", "Medium"], ["heavy", "Heavy"], ["inf1", "Infantry"], ["inf2", "Infantry"]].map(([k, t]) => sel(`dice.${k}`, t, [["", "\u2013"], ...[1, 2, 3, 4, 5, 6].map((d) => [d, d])])).join("")}<button data-act="x-dice">Roll</button></div>${["light", "medium", "heavy", "inf1", "inf2"].every((k) => s.dice[k]) ? doing("roll", "Record production") : ""}`}
      ${planned.length ? `<h3>On the way</h3>${planned.map((k) => { const tons = E.tonsFor(g, k); return `<div class="hexhead"><span>Game-Turn ${k} <span class="soft">${esc(E.dateOf(k))}</span></span><span class="soft">${tons ? `${f(tons)} tons` : ""}</span></div><div class="scroll"><table>${done.filter((p) => p.gt === k).map((p) => `<tr><td>${f(p.n)} ${esc(ITEMS[p.item].name)}${ITEMS[p.item].nat === "de" || ITEMS[p.item].nat === "it" ? ` (${NAT[ITEMS[p.item].nat]})` : ""}</td><td class="small">${[p.got ? `${f(p.got)} arrived` : "", p.lost ? `${f(p.lost)} lost` : ""].filter(Boolean).join(", ")}</td><td class="n">${E.planRest(p) ? `${ITEMS[p.item].periods ? `<button class="link" data-act="x-drop" data-id="${p.id}">Cancel</button> ` : ""}${ax ? `<button class="link danger" data-act="x-lost" data-id="${p.id}">Lost at sea</button>` : ""}` : ""}</td></tr>`).join("")}</table></div>`; }).join("")}` : ""}
      <details data-keep="xbefore"${h.isOpen("xbefore")}><summary>Points used before this game was entered here</summary><p class="soft small">So that the pool is right if you start in the middle of a campaign.${Object.entries(E.replacements(g).before).filter(([, v]) => v).map(([k, v]) => ` ${f(v)} ${esc(ITEMS[k].name)}.`).join("")}</p><div class="row">${sel("bitem", "Type", [["", "Choose"], ...items.map((i) => [i.k, label(i)])])}${num("bn", "Points used")}</div>${doing("before", "Record them")}</details>`;
  }

  const run = (a, name) => { const bad = broken(a); if (name && bad && bad !== seen[name]) { h.render(); return toast(a.issues.find((i) => i.level === "illegal").text); } const next = E.enact(game(), a); if (name) AFTER[name](); setGame(next); toast(a.title); };
  const safe = (fn) => (x) => { try { fn(x); } catch (e) { toast(e.message); } };
  return {
    tab, show(id) { sync(game()); if (id) s.rp = id; },
    act: {
      "x-do": safe((name) => run(JOBS[name](), name)), "x-rp": (id) => { choose(id); h.render(); }, "x-item": (k) => { s.item = k; h.render(); }, "x-where": (v) => { s.where = v; h.render(); },
      "x-all": () => { const g = game(); for (const u of Object.values(g.units)) if (E.needsTraining(u) && !u.stage.train && !E.trainProblems(g, u).some(([l]) => l !== "note")) s.school[u.id] = true; h.render(); },
      "x-dice": () => { s.dice = Object.fromEntries(["light", "medium", "heavy", "inf1", "inf2"].map((k) => [k, d6()])); h.render(); },
      "x-drop": safe((id) => run(E.dropPlan(game(), +id, false))), "x-lost": safe((id) => run(E.dropPlan(game(), +id, true))),
      "x-tripoli": safe((id) => run(E.toTripoli(game(), id))), "x-commando": safe((id) => run(E.commando(game(), id, game().units[id].train.need !== REF.production.training.commando))),
    },
    change(el) {
      const d = el.dataset; if (d.school) { s.school[d.school] = el.checked; later(); return true; } if (!d.xf) return false;
      const k = d.xf.split("."), end = k.pop(), o = k.reduce((x, y) => x[y], s);
      o[end] = el.type === "checkbox" ? el.checked : el.type === "number" ? (el.value === "" ? "" : Math.round(Math.max(0, Math.min(el.max === "" ? Infinity : +el.max, +el.value || 0)))) : d.hex != null ? E.normHex(el.value) : el.value;
      if (d.xf === "to") s.rate = ""; if (d.xf === "rgt") s.dice = {};
      later(); return true;
    },
  };
};
