/* The Ports tab: ports, Axis convoys, landing, coastal shipping. Arithmetic is in port.js. */
window.CNAPortUI = function (h) {
  "use strict";
  const E = window.CNA, REF = E.REF, S = REF.sea, f = E.fmt, { esc, opts, cite, check, toast, setGame } = h, game = () => h.game(), PORTS = Object.keys(S.ports), ITEMS = REF.production.items;
  const LEVEL = { stop: "Needed", illegal: "Not allowed", cost: "Limit", note: "Note", unknown: "Check" }, SIDE = { cw: "Commonwealth", ax: "Axis" }, LOSS = { bomb: "bombs", block: "blocked", ship: "San Giorgio", mines: "mines" }, NAT = { de: "German ", it: "Italian " }, DICE = [["", "\u2013"], ...[1, 2, 3, 4, 5, 6].map((d) => [d, d])];
  const fresh = () => ({ view: "", port: "Tobruk", start: "", hl: "", hm: "", what: "unblock", crew: "", crew2: "", mines: {}, b1: "", b2: "", gt: "", die: "", letter: "", early: false, lane: "", ops: 1, amt: {}, rp: {}, rlane: "", pct: "", part: {}, over: {}, box: "Tripoli", truck: "", dir: "load", bamt: {}, wait: "", ship: "A", ss: "fuel", sn: "", sto: "", sh: "", sb: "", soff: "", splace: "", from: "Alexandria", to: "", camt: {}, move: {} });
  const fleetUI = window.CNAFleetUI(h);
  let s = fresh(), last = "", seen = {};
  const d6 = () => 1 + Math.floor(Math.random() * 6), val = (p) => p.split(".").reduce((o, k) => (o == null ? o : o[k]), s), at = (p, o = "") => `data-pf="${esc(p)}" data-k="p${esc(p)}" ${o}`, cap = (t) => t[0].toUpperCase() + t.slice(1);
  const num = (p, label, o = "", ph = "") => `<label class="f">${label}<input type="number" min="0" ${at(p, o)} placeholder="${esc(ph)}" value="${esc(val(p) == null ? "" : val(p))}"></label>`;
  const sel = (p, label, list) => `<label class="f">${label}<select ${at(p)}>${opts(list, val(p))}</select></label>`, tick = (p, label) => check(at(p), val(p), label);
  /** A list whose choice falls back to the first entry. */
  const pick = (p, label, list) => { if (!list.some(([k]) => String(k) === String(val(p)))) s[p] = list.length ? list[0][0] : ""; return list.length ? sel(p, label, list) : ""; };
  const broken = (a) => a.issues.filter((i) => i.level === "illegal").map((i) => i.text).join("|");
  const say = (list) => (list.length ? `<ul class="issues">${list.map((i) => `<li class="${i.level === "stop" ? "unknown" : i.level}"><b>${LEVEL[i.level]}</b>${esc(i.text)}${cite(i.cite)}</li>`).join("")}</ul>` : "");
  const doing = (name, label) => { const a = jobOf(name)(); seen[name] = broken(a); return `${say(a.issues)}${a.lines.length ? `<ul class="small">${a.lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>` : ""}<div class="row"><button class="main" data-act="p-do" data-id="${name}"${a.blocked ? " disabled" : ""}>${a.legal || a.blocked ? label : "Do it anyway"}</button>${a.legal || a.blocked ? "" : `<span class="soft small">The log will say it broke the rules.</span>`}</div>`; };
  const int = (v) => (v === "" || v == null ? 0 : +v), ints = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, int(v)])), ready = (g) => !!g.sea && Object.keys(g.sea.ports).length > 0;
  function sync(g) {
    const now = `${g.id} ${g.gt}/${g.ops}`; if (now === last) return;
    if (!last || last.split(" ")[0] !== g.id) s = fresh(); else Object.assign(s, { hl: "", hm: "", mines: {}, b1: "", b2: "", gt: "", die: "", amt: {}, rp: {}, pct: "", part: {}, over: {}, bamt: {}, sn: "", soff: "", sh: "", sb: "", camt: {}, move: {}, early: false, ops: 1 });
    last = now;
  }
  const VIEWS = (g) => (g.side === "ax" ? [["ports", "Ports"], ["plan", "Plan convoys"], ["land", "Arrivals and Tripoli"], ["ships", "Coastal ships"], ["fleet", "Warships"]] : [["ports", "Ports"], ["coast", "Supplies by sea"], ["move", "Troops by sea"], ["fleet", "Warships"]]);

  /* ---------- what each button does ---------- */
  const planGt = (g) => (s.gt === "" ? Math.min(111, g.gt + 1) : +s.gt), mineDice = () => { const p = E.portOf(game(), s.port); return Array.from({ length: p.mines }, (_, i) => +s.mines[i]); };
  const partOf = (g, c, port) => { const v = s.part[c.id] || {}, d = E.landable(g, c, port), num1 = (k, x) => (v[k] == null || v[k] === "" ? x : +v[k]); return { ...Object.fromEntries(E.SEA_KINDS.map((k) => [k, num1(k, d[k])])), rp: Object.fromEntries(Object.keys(E.menOf(g, c)).map((k) => [k, num1(`r${k}`, d.rp[k] || 0)])) }; };
  const goes = (c) => (s.over[c.id] ? "Tripoli" : E.laneOf(c.lane).to), crew = () => [s.crew, s.what === "unblock" && E.workCost("unblock", s.port).units > 1 ? s.crew2 : ""].filter(Boolean);
  /** Off-map boxes matter only to a ship that leaves or enters the off-map ports, or is at sea. */
  const boxed = (g) => { const at = E.ship(g, s.ship).at, off = (k) => !!S.ports[k] && !!S.ports[k].box; return !S.ports[at] || off(at) || off(s.sto); };
  const JOBS = {
    start: () => E.setPorts(game(), s.start), hit: () => E.hitPort(game(), { name: s.port, levels: int(s.hl), mines: int(s.hm) }), work: () => E.harbor(game(), { name: s.port, what: s.what, ids: crew(), dice: s.what === "mines" ? mineDice() : [] }), bizerta: () => E.rollBizerta(game(), +s.b1, +s.b2),
    letter: () => E.chooseLevel(game(), planGt(game()), s.letter), roll: () => E.rollConvoy(game(), { gt: planGt(game()), die: +s.die, letter: s.letter, early: s.early }), load: () => E.loadConvoy(game(), { gt: planGt(game()), lane: +s.lane, ops: +s.ops, amounts: ints(s.amt), rp: ints(s.rp), early: s.early }),
    raid: () => E.raid(game(), { gt: game().gt, lane: +s.rlane, pct: s.pct === "" ? NaN : +s.pct }), box: () => E.boxTrucks(game(), { box: s.box, id: s.truck, dir: s.dir, amounts: ints(s.bamt) }), wait: () => E.toBox(game(), s.wait, s.box),
    sail: () => E.sail(game(), { ship: s.ship, s: s.ss, n: int(s.sn), to: s.sto, hexes: int(s.sh), boxes: boxed(game()) ? int(s.sb) : 0, off: int(s.soff) }), place: () => E.placeShip(game(), s.ship, s.splace),
    coast: () => E.coastal(game(), { from: s.from, to: s.to, amounts: ints(s.camt) }), move: () => E.seaMove(game(), { ids: movers(game()).filter((u) => s.move[u.id]).map((u) => u.id), from: s.from, to: s.to }),
  };
  const lotOf = (id) => E.sea(game()).convoys.find((c) => c.id === id);
  const jobOf = (name) => (/^(pool|gone):/.test(name) ? () => E.leaveAboard(game(), +name.slice(5), name.startsWith("pool")) : name.startsWith("land:") ? () => { const c = lotOf(+name.slice(5)); return E.landConvoy(game(), c.id, partOf(game(), c, goes(c)), goes(c)); } : JOBS[name]);
  const AFTER = { start: () => { s.view = "ports"; }, hit: () => { s.hl = s.hm = ""; }, work: () => { s.mines = {}; }, bizerta: () => { s.b1 = s.b2 = ""; }, letter: () => {}, roll: () => { s.die = ""; }, load: () => { s.amt = {}; s.rp = {}; }, raid: () => { s.pct = ""; }, box: () => { s.bamt = {}; }, wait: () => {}, sail: () => { s.sn = s.sh = s.sb = s.soff = ""; }, place: () => {}, coast: () => { s.camt = {}; }, move: () => { s.move = {}; } };

  function tab() {
    const g = game(); sync(g); const list = VIEWS(g); if (!ready(g)) { const on = s.view === "fleet"; return `<div class="row views">${list.filter(([k]) => k === "ports" || k === "fleet").map(([k, t]) => `<button data-act="p-view" data-id="${k}" aria-pressed="${(k === "fleet") === on}">${t}</button>`).join("")}</div>${on ? fleetUI.view(g) : start(g)}`; }
    if (!list.some(([k]) => k === s.view)) s.view = "ports"; const due = E.dueLots(g).length;
    return `<div class="row views">${list.map(([k, t]) => `<button data-act="p-view" data-id="${k}"${s.view === k ? ' aria-pressed="true"' : ""}>${t}${k === "land" && due ? ` (${due} due)` : ""}</button>`).join("")}</div>${{ ports, plan, land, ships, coast, move: troops, fleet: fleetUI.view }[s.view](g)}`;
  }
  const setupFor = (g) => [...S.setups].reverse().find((x) => x.gt <= g.gt).id;
  function start(g) {
    if (!s.start) s.start = setupFor(g);
    return `<section class="panel" style="max-width:44rem"><h2>Ports</h2><p>Every port takes a limited weight of supplies and number of troops in each stage. Bombs, blocked harbors and mines lower it. ${g.side === "ax" ? "The Axis also plans its naval convoys here." : "The Commonwealth ships supplies and troops along the coast from here."}</p>
      <p class="soft small">Choose the scenario start nearest to your game. You can then correct who holds each port and its level.</p><div class="row">${sel("start", "Ports as in", S.setups.map((x) => [x.id, x.name]))}</div>${doing("start", "Set up the ports")}</section>`;
  }

  /* ---------- ports ---------- */
  const lim = (x) => (x == null ? "none" : f(x)), portList = () => PORTS;
  function ports(g) {
    const per = g.rulings.portSpan === "turn" ? "Game-Turn" : "stage";
    return `<div class="cols two"><section class="panel"><h2>Ports${cite("55.3")}</h2><p class="soft small">What each can handle in one ${per} at its level now, and what is left. Tons count supplies in and out together.</p>
      <div class="scroll"><table><tr><th>Port</th><th>Level</th><th class="n">Tons</th><th class="n">Left</th><th class="n">Troops in</th><th class="n">Troops out</th></tr>${portList().map((k) => { const r = E.portNow(g, k); return `<tr${k === s.port ? ' class="on"' : ""}><td><button class="link" data-act="p-port" data-id="${esc(k)}" data-k="port${esc(k)}">${esc(k)}</button><br><span class="soft small">${SIDE[r.held] || "holder not set"}</span></td>
        <td>${r.closed ? "not open" : `${f(r.level)} of ${f(r.max)}`}${r.down.length ? `<br><span class="soft small">${r.down.map(([d, n]) => `${LOSS[d]} ${f(n)}`).join(", ")}</span>` : ""}</td><td class="n">${f(r.closed ? 0 : r.cap)}</td><td class="n">${f(r.closed ? 0 : r.left)}</td><td class="n">${r.closed ? "0" : lim(r.spIn)}</td><td class="n">${r.closed ? "0" : lim(r.spOut)}</td></tr>`; }).join("")}</table></div><p class="soft small">Troops are in Stacking Points.</p></section>
      <section class="panel">${port(g, s.port)}</section></div>`;
  }
  const fix = (key, label, v) => `<label class="f">${label}<input type="number" min="0" data-pfix="${key}" data-k="pfix${key}" value="${v}"></label>`;
  function port(g, name) {
    const p = E.portOf(g, name), R = S.ports[name], r = E.portNow(g, name), hexes = R.hexes, here = Object.values(g.units).filter((u) => hexes.includes(E.normHex(E.topOf(g, u).hex))), eng = here.filter(E.canWork).map((u) => [u.id, u.name]), u = r.use;
    const WORK = [...(p.block + p.ship ? [["unblock", "Clear one level"]] : []), ...(R.block ? [["block", "Block one level"]] : []), ...(p.mines ? [["mines", "Clear mines"]] : [])];
    if (WORK.length && !WORK.some(([k]) => k === s.what)) s.what = WORK[0][0]; const cost = WORK.length ? E.workCost(s.what, name) : null;
    return `<h2>${esc(name)} <span class="soft">${esc(R.box ? `${R.box} box` : hexes.join(", "))}</span></h2>
      ${u.in || u.out || u.spIn || u.spOut ? `<p class="small">So far: ${f(u.in)} tons in, ${f(u.out)} tons out, ${f(u.spIn)} Stacking Points in, ${f(u.spOut)} out.</p>` : ""}${r.cap < r.base ? `<p class="small">Stacking Points landed here cut its tonnage from ${f(r.base)} to ${f(r.cap)}.${cite("30.57")}</p>` : ""}${r.crowded ? `<p class="small">Half its tonnage came in, so it lands ${f(r.spIn)} Stacking Points instead of ${f(r.full)}.${cite("30.57")}</p>` : ""}${r.men ? "" : `<p class="small">Below two thirds of its level: no troops in or out.${cite("30.58")}</p>`}
      <div class="row"><label class="f">Held by<select data-pfix="held" data-k="pfixheld">${opts([["", "Not set"], ["cw", "Commonwealth"], ["ax", "Axis"]], p.held)}</select></label>${fix("bomb", "Lost to bombs", p.bomb)}${R.block ? fix("block", "Blocked", p.block) : ""}${name === "Tobruk" ? fix("ship", "San Giorgio", p.ship) : ""}${hexes.length || p.mines ? fix("mines", "Mines", p.mines) : ""}</div><p class="soft small">Bomb damage mends by one level in each stage without a new loss. Blocks and mines stay until engineers clear them.${cite("55.18")}</p>
      ${name === "Bizerta" && g.side === "ax" && !E.sea(g).open ? `<h3>Opening Bizerta</h3><p class="soft small">From Game-Turn ${E.laneOf(1).gt} on, two dice each Game-Turn. A 12 opens it for good.${cite("55.17")}</p><div class="row">${sel("b1", "Die", DICE)}${sel("b2", "Die", DICE)}<button data-act="p-roll" data-id="b1,b2">Roll</button></div>${doing("bizerta", "Record the roll")}` : ""}
      <h3>Enemy air attack</h3><p class="soft small">Enter the result of the enemy's bombing${hexes.length ? " or mining" : ""}.</p><div class="row">${num("hl", "Levels lost")}${hexes.length ? num("hm", "Mines laid") : ""}</div>${s.hl || s.hm ? doing("hit", "Record the attack") : ""}
      ${WORK.length && p.held === g.side ? `<h3>Engineers</h3><p class="soft small">In the Construction Segment. The crew works all stage.${cite("55.2")}</p><div class="row">${sel("what", "Work", WORK)}${eng.length ? pick("crew", "Unit", eng) : `<span class="soft">No engineers in the port.</span>`}${cost.units > 1 && eng.length > 1 ? pick("crew2", "Second unit", eng.filter(([k]) => k !== s.crew)) : ""}</div>${s.what === "mines" ? `<div class="row">${Array.from({ length: p.mines }, (_, i) => sel(`mines.${i}`, `Mine ${i + 1}`, DICE)).join("")}<button data-act="p-mines">Roll</button></div>` : `<p class="small">Takes ${f(cost.ammo)} ammunition and ${f(cost.stores)} stores in the port hex${cost.units > 1 ? `, and ${cost.units} units` : ""}.</p>`}${eng.length ? doing("work", "Do the work") : ""}` : ""}`;
  }

  /* ---------- planning convoys ---------- */
  const item = (g, id) => { const p = E.replacements(g).plans.find((x) => x.id === +id), x = p && ITEMS[p.item]; return x ? `${NAT[x.nat] || ""}${x.name}` : ""; };
  const cargoText = (g, c) => [E.seaAmount(c), ...Object.entries(E.menOf(g, c)).map(([id, n]) => `${f(n)} ${item(g, id)}`)].filter(Boolean).join(", ");
  function plan(g) {
    const gt = planGt(g), t = E.shipping(g, gt), letter = E.letterOf(g, gt), choose = g.rulings.convoyLevel === "choose", lanes = S.lanes.filter((l) => E.laneOpen(g, l, gt)), loose = E.loose(g, gt), typed = E.cargoTons(ints(s.amt)), ops = [1, 2, 3].filter((k) => gt > g.gt || k >= g.ops);
    if (!ops.includes(+s.ops)) s.ops = ops[0]; const c = letter && S.capacity[letter];
    return `<div class="cols two"><section class="panel"><h2>Convoys for Game-Turn ${gt} <span class="soft">${esc(E.dateOf(gt))}</span></h2><p class="soft small">Planned in the Naval Convoy Schedule Phase, one Game-Turn ahead. Once planned, lanes and stages do not change.${cite("56.15, 56.21")}</p>
      <div class="row">${num("gt", "Game-Turn", 'max="111"', String(gt))}</div><div class="chips">${tick("early", "Planned before this game was entered here")}</div>
      <h3>Tonnage</h3>${t.known ? `<div class="big"><div><span class="num">${f(t.tons)}</span>tons, level ${t.letter}</div><div><span class="num">${f(t.rp)}</span>replacements</div><div><span class="num">${f(t.used)}</span>supplies</div><div><span class="num${t.left < 0 ? " short" : ""}">${f(t.left)}</span>left</div></div>`
        : `${choose && !letter ? `<p class="soft small">Optional rule: choose the level of ${esc(E.monthOf(gt))}. Each may be used as often as it is on the chart.${cite("56.29")}</p><div class="row">${sel("letter", "Level", [["", "Choose"], ...Object.keys(S.capacity).map((k) => [k, `${k}, ${S.budget[k]} months`])])}</div>${s.letter ? doing("letter", "Use this level") : ""}` : `<p>${letter ? `Level ${letter}: ${f(c.fixed)} tons plus ${f(c.per)} for each pip.` : "The chart has no level for this Game-Turn. Choose one."}${cite("56.4, 56.5")}</p><div class="row">${letter ? "" : sel("letter", "Level", [["", "Choose"], ...Object.keys(S.capacity).map((k) => [k, k])])}${sel("die", "Die", DICE)}<button data-act="p-roll" data-id="die">Roll</button></div>${s.die ? doing("roll", "Record the tonnage") : ""}`}`}
      ${t.known ? `<h3>Load cargo</h3><div class="row">${pick("lane", "Lane", lanes.map((l) => [l.id, `${l.id}: ${l.from} to ${l.to}`]))}${sel("ops", "Arrives in stage", ops.map((k) => [k, k]))}</div>
        <div class="row" style="margin-top:.4rem">${E.SEA_KINDS.map((k) => `${num(`amt.${k}`, `${cap(E.supplyNames[k])}, points`)}`).join("")}<span class="soft small">${f(typed)} tons</span></div><div class="row" style="margin:.4rem 0">${E.SEA_KINDS.map((k) => `<button data-act="p-fill" data-id="${k}">Fill with ${E.supplyNames[k]}</button>`).join("")}<span class="soft small">as far as the port can take it</span></div>
        ${loose.length ? `<p class="small">Replacement Points not in a convoy yet. They have priority over supplies.${cite("20.64")}</p><div class="row">${loose.map(([p, n]) => num(`rp.${p.id}`, `${esc(item(g, p.id))}, of ${f(n)}`, `max="${n}"`)).join("")}<button data-act="p-allrp">All</button></div>` : ""}${doing("load", "Load it")}` : ""}</section>
      <div class="stackcol"><section class="panel">${convoys(g, gt)}</section>${[...new Set(E.sea(g).convoys.map((c) => c.gt))].filter((k) => k !== gt && k <= g.gt && E.lots(g, k).length).sort((a, b) => b - a).map((k) => `<section class="panel">${convoys(g, k)}</section>`).join("")}<section class="panel">${lanesTable(g, gt)}</section></div></div>`;
  }
  function convoys(g, gt) {
    const list = E.lots(g, gt), lanes = [...new Set(list.map((c) => c.lane))].sort(), raids = E.sea(g).raids, turn = g.rulings.portSpan === "turn"; if (!list.length) return `<h2>Sailing in Game-Turn ${gt}</h2><p class="empty">No convoys planned.</p>`;
    const full = [...new Set(list.map((c) => `${turn ? 1 : c.ops}|${E.laneOf(c.lane).to}`))].sort().map((k) => { const [o, to] = k.split("|"); return [o, to, E.portForecast(g, gt, +o, to)]; });
    return `<h2>Sailing in Game-Turn ${gt}</h2>${lanes.map((k) => { const l = E.laneOf(k), x = E.convoyInfo(g, gt, k), hit = raids[`${gt}/${k}`]; return `<div class="hexhead"><span>Lane ${k} <span class="soft">to ${esc(l.to)}</span></span><span class="soft">${f(x.tons)} tons, ${f(x.flak)} flak</span></div>
      <div class="scroll"><table>${list.filter((c) => c.lane === k).sort((a, b) => a.ops - b.ops).map((c) => `<tr><td>Stage ${c.ops}</td><td>${esc(cargoText(g, c))}</td><td class="n">${gt > g.gt && g.ops === 1 ? `<button class="link" data-act="p-off" data-id="${c.id}">Take off</button>` : ""}</td></tr>`).join("")}</table></div><p class="soft small">If found by reconnaissance, call it ${x.sizes.join(" or ").toLowerCase()}.${hit == null ? "" : ` Bombed: ${f(hit)}% lost.`}${E.portOf(g, l.to).held === "cw" ? ` <button class="link danger" data-act="p-cancel" data-id="${gt}/${k}">Captured port: cancel this convoy</button>` : ""}</p>`; }).join("")}
      <h3>What the ports must take</h3><div class="scroll"><table><tr><th>Stage</th><th>Port</th><th class="n">Tons</th><th class="n">Can take</th><th class="n">Troops</th></tr>${full.map(([o, to, r]) => `<tr><td>${turn ? "all" : o}</td><td>${esc(to)}</td><td class="n${r.use.in > r.cap ? " err" : ""}">${f(r.use.in)}</td><td class="n">${f(r.closed ? 0 : r.cap)}</td><td class="n${r.use.spIn > (r.spIn || 0) ? " err" : ""}">${f(r.use.spIn)} of ${lim(r.spIn)}</td></tr>`).join("")}</table></div>
      ${gt === g.gt ? `<h3>Convoy bombed</h3><p class="soft small">Enter the table's result. Every type of cargo loses that share, rounded up.${cite("41.66, 41.67")}</p><div class="row">${pick("rlane", "Lane", lanes.map((k) => [k, `${k}, to ${E.laneOf(k).to}`]))}${sel("pct", "Lost", [["", "\u2013"], ...[0, 5, 10, 20, 25, 30, 40, 50].map((k) => [k, `${k}%`])])}</div>${s.pct !== "" ? doing("raid", "Record the bombing") : ""}` : ""}`;
  }
  const lanesTable = (g, gt) => `<details data-keep="plane"${h.isOpen("plane")}><summary>Lanes and air distances</summary><div class="scroll"><table><tr><th>Lane</th><th class="n">Malta</th><th class="n">Sicily</th><th class="n">Italy</th><th class="n">Crete</th><th class="n">Benghazi</th><th class="n">Derna</th><th class="n">Tobruk</th></tr>${S.lanes.map((l) => `<tr><td>${l.id}: ${l.from} to ${l.to}${E.laneOpen(g, l, gt) ? "" : `<br><span class="soft small">${gt < l.gt ? `from Game-Turn ${l.gt}` : "Bizerta is not open"}</span>`}</td>${["malta", "sicily", "italy", "crete", "rally_benghazi", "rally_derna", "rally_tobruk"].map((k) => `<td class="n">${l.air[k] == null ? "\u2013" : f(l.air[k])}</td>`).join("")}</tr>`).join("")}</table></div><p class="soft small">Hexes to the lane. Planes from North Africa first fly to one of the last three places, and that distance is added.${cite("41.62, 56.18")}</p></details>`;

  /* ---------- arrivals and the off-map boxes ---------- */
  function land(g) {
    const due = E.dueLots(g).sort((a, b) => a.gt - b.gt || a.ops - b.ops || a.lane - b.lane), b = E.sea(g).box, later = E.lots(g, g.gt).filter((c) => c.ops > g.ops);
    const inBox = Object.values(g.units).filter((u) => !u.parent && E.campOf(g, u) === s.box), trucks = Object.values(g.units).filter((u) => E.campOf(g, u) === s.box && E.truckTotal(u)).map((u) => [u.id, u.name]), nowhere = Object.values(g.units).filter((u) => !u.parent && !E.validHex(E.normHex(u.hex)) && !u.camp).map((u) => [u.id, u.name]);
    return `<div class="cols two"><section class="panel"><h2>Convoys arriving</h2><p class="soft small">Cargo lands in the Naval Convoy Arrival Phase and can be used at once.${cite("56.28")}</p>${due.length ? due.map((c) => lot(g, c)).join("") : `<p class="empty">Nothing is due this stage.</p>`}
      ${later.length ? `<h3>Later this Game-Turn</h3><ul class="small">${later.map((c) => `<li>Stage ${c.ops}, ${esc(E.laneOf(c.lane).to)}: ${esc(cargoText(g, c))}</li>`).join("")}</ul>` : ""}</section>
      <section class="panel"><h2>Off the map</h2><p class="soft small">Tripoli and Tunis hold any amount and have unlimited water.${cite("8.87, 8.88")}</p><div class="scroll"><table><tr><th>Box</th>${E.SEA_KINDS.map((k) => `<th>${cap(E.supplyNames[k])}</th>`).join("")}</tr>${Object.keys(b).map((k) => `<tr><td><button class="link" data-act="p-box" data-id="${k}"${s.box === k ? ' aria-current="true"' : ""}>${k}</button></td>${E.SEA_KINDS.map((x) => `<td><input type="number" min="0" data-pbox="${k}" data-s="${x}" data-k="pbox${k}${x}" aria-label="${cap(E.supplyNames[x])} in ${k}" value="${esc(b[k][x] || 0)}"></td>`).join("")}</tr>`).join("")}</table></div>
      <h3>In ${esc(s.box)}</h3>${inBox.length ? `<ul class="small">${inBox.map((u) => `<li><button class="link" data-act="t-unit" data-id="${u.id}">${esc(u.name)}</button>${E.seaAmount(u.cargo) ? `, carrying ${esc(E.seaAmount(u.cargo))}` : ""}</li>`).join("")}</ul>` : `<p class="soft">No units.</p>`}
      ${trucks.length ? `<h3>Load or unload trucks</h3><p class="soft small">They may not move in the same stage.${cite("8.88")}</p><div class="row">${pick("truck", "Trucks of", trucks)}${sel("dir", "Do", [["load", "Load"], ["unload", "Unload"]])}${E.SUPPLIES.map((k) => num(`bamt.${k}`, cap(k))).join("")}</div>${doing("box", s.dir === "load" ? "Load them" : "Unload them")}` : ""}
      ${nowhere.length ? `<details data-keep="pwait"${h.isOpen("pwait")}><summary>Put a unit without a hex here</summary><div class="row">${pick("wait", "Unit", nowhere)}</div>${doing("wait", `Place it in ${esc(s.box)}`)}</details>` : ""}<p class="soft small">The app does not track the days of travel off the map. When a unit enters the map, open it and enter its hex.${cite("8.8")}</p></section></div>`;
  }
  function lot(g, c) {
    const to = goes(c), r = E.portNow(g, to), p = partOf(g, c, to), g1 = (E.sea(g).turns[c.gt] || {}).letter === "G" && E.laneOf(c.lane).to !== "Tripoli", men = E.menOf(g, c);
    return `<div class="hexhead"><span>${esc(E.laneOf(c.lane).to)} <span class="soft">lane ${c.lane}, Game-Turn ${c.gt} stage ${c.ops}</span></span><span class="soft">${esc(to)} takes ${f(r.closed ? 0 : r.left)} more tons</span></div>
      <div class="row" style="margin-top:.4rem">${E.SEA_KINDS.filter((k) => c[k]).map((k) => num(`part.${c.id}.${k}`, `${cap(E.supplyNames[k])}, of ${f(c[k])}`, `max="${c[k]}"`, String(p[k]))).join("")}${Object.entries(men).map(([k, n]) => num(`part.${c.id}.r${k}`, `${esc(item(g, k))}, of ${f(n)}`, `max="${n}"`, String(p.rp[k]))).join("")}</div><p class="soft small">Empty boxes use what ${to === E.laneOf(c.lane).to ? "the port can take, Replacement Points first" : `${esc(E.laneOf(c.lane).to)} cannot take`}.</p>${g1 ? `<div class="chips">${tick(`over.${c.id}`, `Land at Tripoli what does not fit${cite("55.3")}`)}</div>` : ""}${doing(`land:${c.id}`, `Land at ${esc(to)}`)}${Object.keys(men).length && !r.men ? `<details data-keep="aboard${c.id}"${h.isOpen(`aboard${c.id}`)}><summary>Replacement Points that cannot land</summary>${doing(`pool:${c.id}`, "Send them back to the pool")}${doing(`gone:${c.id}`, "Give them up")}</details>` : ""}`;
  }

  /* ---------- coastal shipping ---------- */
  const mine = (g) => PORTS.filter((k) => E.portOf(g, k).held !== (g.side === "cw" ? "ax" : "cw"));
  /** The number of sea hexes between two ports on the map. */
  const seaHint = (from) => { const a = (S.ports[from] || {}).hexes || [], b = (S.ports[s.sto] || {}).hexes || [], n = a.length && b.length ? Math.min(...a.flatMap((x) => b.map((y) => { const k = E.map.seaWay(x, y); return k == null ? Infinity : k; }))) : Infinity; return Number.isFinite(n) ? `<p class="small">The map gives ${f(n)} sea hexes from ${esc(from)} to ${esc(s.sto)}. ${+s.sh === n ? "" : `<button data-act="p-sea" data-id="${n}" data-k="psea">Use it</button>`}</p>` : ""; };
  function ships(g) {
    const all = Object.keys(S.ships), x = E.ship(g, s.ship), here = !!S.ports[x.at], places = mine(g);
    return `<div class="cols two"><section class="panel"><h2>Coastal ships${cite("56.3")}</h2><p class="soft small">They move only in the Truck Convoy Phase, with one kind of supply each. No troops, tanks or guns.</p><div class="scroll"><table><tr><th>Ship</th><th>Where</th><th>Cargo</th><th class="n">Holds</th><th class="n">CP left</th></tr>${all.map((k) => { const y = E.ship(g, k); return `<tr${k === s.ship ? ' class="on"' : ""}><td><button class="link" data-act="p-ship" data-id="${k}">Ship ${k}</button></td><td>${esc(y.at)}</td><td>${y.n ? `${f(y.n)} ${E.supplyNames[y.s]}` : "empty"}</td><td class="n">${f(S.ships[k])} tons</td><td class="n">${f(50 - y.cp)}</td></tr>`; }).join("")}</table></div>
      <details data-keep="pplace"${h.isOpen("pplace")}><summary>Place ship ${esc(s.ship)} by hand</summary><div class="row">${pick("splace", "Where", [...PORTS, "At sea"].map((k) => [k, k]))}</div>${doing("place", "Place it")}</details></section>
      <section class="panel"><h2>Ship ${esc(s.ship)}, ${here ? `at ${esc(x.at)}` : "at sea"}</h2><p class="soft small">Fill in only the parts it does: load, sail, unload. It may do several legs in a stage. Loading and unloading ${g.rulings.shipLoad === "free" ? "do not count against its 50 CP" : "cost 5 CP each"}, and each sea hex 1.</p>
      ${here ? `<h3>Load</h3><div class="row">${sel("ss", "Supply", E.SUPPLIES.map((k) => [k, `${cap(E.supplyNames[k])}, holds ${f(E.shipMost(s.ship, k))}`]))}${num("sn", "Points")}<span class="soft small">${f(Math.min(E.haveAt(g, x.at, s.ss), 1e9)) === f(1e9) ? "no limit here" : `${f(E.haveAt(g, x.at, s.ss))} here`}</span></div>` : ""}
      <h3>Sail</h3><div class="row">${sel("sto", "To", [["", "Stay"], ...places.filter((k) => k !== x.at).map((k) => [k, k]), ["At sea", "Stop at sea"]])}${num("sh", "Sea hexes", 'max="50"')}${boxed(g) ? num("sb", "Off-map boxes", 'max="4"') : ""}</div>${seaHint(x.at)}<p class="soft small">Between Tripoli and Tunis a ship sails four boxes a stage.${cite("56.31")}</p>
      <h3>Unload</h3><div class="row">${num("soff", "Points")}</div>${doing("sail", "Do it")}</section></div>`;
  }
  const between = (g, out, into) => { const list = mine(g).filter((k) => S.ports[k].hexes.length); return `${pick("from", "From", list.filter(out).map((k) => [k, k]))}${pick("to", "To", list.filter((k) => k !== s.from && into(k)).map((k) => [k, k]))}`; };
  const brief = (g, k) => { const r = E.portNow(g, k); return S.ports[k] ? `<li>${esc(k)}: level ${f(r.level)} of ${f(r.max)}, ${f(r.left)} tons left, troops in ${lim(r.spIn)}, out ${lim(r.spOut)}</li>` : ""; };
  function coast(g) {
    return `<section class="panel" style="max-width:56rem"><h2>Supplies by sea</h2><p class="soft small">In the Tactical Shipping Segment. Only what the two ports can handle limits it. Alexandria never runs out.${cite("55.3, 57.0")}</p><div class="row">${between(g, () => true, () => true)}</div><div class="row" style="margin-top:.4rem">${E.SUPPLIES.map((k) => num(`camt.${k}`, cap(E.supplyNames[k]))).join("")}</div>${s.to ? `<ul class="small">${brief(g, s.from)}${brief(g, s.to)}</ul>` : ""}${doing("coast", "Ship them")}</section>`;
  }
  const movers = (g) => Object.values(g.units).filter((u) => !u.parent && S.ports[s.from] && S.ports[s.from].hexes.includes(E.normHex(u.hex)));
  function troops(g) {
    const pair = between(g, (k) => S.ports[k].out != null, (k) => S.ports[k].in != null), list = movers(g).sort((a, b) => a.name.localeCompare(b.name));
    return `<section class="panel" style="max-width:56rem"><h2>Troops by sea</h2><p class="soft small">In the Truck Convoy Movement Phase. The units must have spent no CP this stage, and landing costs them their whole CPA. Each port may have one transfer a stage.${cite("30.52, 30.55")}</p><div class="row">${pair}</div>${s.to ? `<ul class="small">${brief(g, s.from)}${brief(g, s.to)}</ul>` : ""}
      ${list.length ? list.map((u) => { const x = E.seaLoad(g, [u.id]); return `<label class="unit"><input type="checkbox" data-pmove="${u.id}" data-k="pm${u.id}"${s.move[u.id] ? " checked" : ""}><span class="name">${esc(u.name)}</span><span class="soft small">${E.isConvoy(u) ? "" : `${f(x.sp)} SP`}${x.tons ? `${E.isConvoy(u) ? "" : ", "}${f(x.tons)} tons of trucks` : ""}</span></label>`; }).join("") + doing("move", "Ship them") : `<p class="empty">No units of ours are in ${esc(s.from)}.</p>`}</section>`;
  }

  const run = (a, name) => { const bad = broken(a); if (name && bad && bad !== seen[name]) { h.render(); return toast(a.issues.find((i) => i.level === "illegal").text); } const next = E.enact(game(), a); if (name) { if (AFTER[name]) AFTER[name](); else delete s.part[name.slice(5)]; } setGame(next); toast(a.title); };
  const safe = (fn) => (x) => { try { fn(x); } catch (e) { toast(e.message); } };
  return {
    tab, show(v) { sync(game()); s.view = v; },
    act: {
      ...fleetUI.act, "p-do": safe((name) => run(jobOf(name)(), name)), "p-sea": (n) => { s.sh = +n; h.render(); }, "p-view": (v) => { s.view = v; h.render(); }, "p-port": (k) => { s.port = k; s.hl = s.hm = ""; s.mines = {}; h.render(); }, "p-box": (k) => { s.box = k; h.render(); }, "p-ship": (k) => { s.ship = k; s.sn = s.sh = s.sb = s.soff = s.sto = ""; h.render(); },
      "p-roll": (keys) => { for (const k of keys.split(",")) s[k] = d6(); h.render(); }, "p-mines": () => { mineDice().forEach((_, i) => { s.mines[i] = d6(); }); h.render(); },
      "p-fill": (k) => { const g = game(), room = E.roomFor(g, { gt: planGt(g), lane: +s.lane, ops: +s.ops, rp: ints(s.rp) }), other = E.cargoTons({ ...ints(s.amt), [k]: 0 }); s.amt[k] = Math.max(0, Math.floor((room - other) / REF.supply.tons[k] + 1e-6)); h.render(); },
      "p-allrp": () => { const g = game(); for (const [p, n] of E.loose(g, planGt(g))) s.rp[p.id] = n; h.render(); }, "p-off": safe((id) => run(E.unloadConvoy(game(), +id))), "p-cancel": safe((k) => { const [gt, lane] = k.split("/").map(Number); run(E.cancelConvoy(game(), gt, lane)); }),
    },
    change(el) {
      if (el.dataset.fl) return fleetUI.change(el); const d = el.dataset, whole = () => (el.value === "" ? "" : Math.round(Math.max(0, Math.min(el.max === "" ? Infinity : +el.max, +el.value || 0))));
      if (d.pmove) { s.move[d.pmove] = el.checked; h.later(); return true; }
      if (d.pfix) { const v = d.pfix === "held" ? el.value : whole() || 0; if (v !== E.portOf(game(), s.port)[d.pfix]) setGame(E.enact(game(), E.fixPort(game(), s.port, d.pfix, v))); else h.later(); return true; }
      if (d.pbox) { const v = whole() || 0, old = E.sea(game()).box[d.pbox][d.s] || 0; if (v !== old) h.edit(`${cap(d.s)} in ${d.pbox}: ${f(old)} to ${f(v)}`, (n) => { n.sea.box[d.pbox][d.s] = v; }); else h.later(); return true; }
      if (!d.pf) return false; const k = d.pf.split("."), end = k.pop(); let o = s; for (const x of k) o = o[x] = o[x] || {};
      o[end] = el.type === "checkbox" ? el.checked : el.type === "number" ? whole() : el.value; if (d.pf === "gt") { s.die = s.letter = ""; s.amt = {}; s.rp = {}; } if (d.pf === "from") s.move = {};
      h.later(); return true;
    },
  };
};
