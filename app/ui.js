/* Screens. All rules arithmetic is in engine.js; this file only shows it and collects input. */
(function () {
  "use strict";
  const E = window.CNA, REF = E.REF, f = E.fmt;
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  const opts = (list, v) => list.map(([k, t]) => `<option value="${esc(k)}"${String(k) === String(v) ? " selected" : ""}>${esc(t)}</option>`).join("");
  const cite = (c) => (c ? ` <span class="case">[${esc(c)}]</span>` : "");
  const check = (attrs, on, text) => `<label class="c"><input type="checkbox" ${attrs}${on ? " checked" : ""}> ${text}</label>`;
  const HEXES = Object.entries(REF.terrain).filter(([, t]) => t.kind === "hex").map(([k, t]) => [k, t.name]);
  const SIDES = Object.entries(REF.terrain).filter(([, t]) => t.kind === "hexside").map(([k, t]) => [k, t.name]);
  const PATHS = [["none", "Off road"], ["road", "Road"], ["track", "Track"], ["rail", "Railroad"]];
  const SIDE = { cw: "Commonwealth", ax: "Axis" };
  const WEATHER = [["normal", "Normal"], ["hot", "Hot"], ["sandstorm", "Sandstorm"], ["rainstorm", "Rainstorm"]];
  const TABS = [["setup", "Set-up"], ["turn", "This turn"], ["pilot", "Computer"], ["plan", "Plan a move"], ["map", "Map"], ["forces", "Forces"], ["vassal", "VASSAL"], ["fight", "Fight"], ["supply", "Supplies"], ["repair", "Repair"], ["replace", "Replacements"], ["sea", "Ports"], ["works", "Construction"], ["patrol", "Patrols"], ["air", "Air"], ["campaign", "Campaign"], ["log", "Log"], ["charts", "Charts"], ["rules", "House rules"]];

  let games = [], game = null, tab = "plan", plan = E.newPlan([]), rolls = {}, optionA = null, picked = null, saveError = false, conflict = false, table = false, lastRoute = null, lastStart = "", logq = "";
  const openUnit = (id) => { picked = id; tab = "forces"; table = false; render(); };

  /* ---------- state ---------- */
  function toast(t) {
    const box = $("#dialog");
    if (box.open) {                                                        // a modal covers the toast
      let p = $(".err", box);
      if (!p) { p = document.createElement("p"); p.className = "err"; p.setAttribute("role", "alert"); box.append(p); }
      p.textContent = t; p.scrollIntoView({ block: "nearest" }); return;
    }
    const el = $("#toast"); el.textContent = t; el.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove("on"), 3500);
  }
  const stored = new Map(); let queue = Promise.resolve();                    // rev of each game as this tab last read or wrote it
  function save() {
    const g = game;
    queue = queue.then(async () => {
      if (conflict) return;
      try { await CNAStore.put(g, stored.has(g.id) ? stored.get(g.id) : null); stored.set(g.id, g.rev || 0); saveError = false; }
      catch (e) { if (e && e.name === "conflict") return clash(e.gone); if (!saveError) toast("This browser would not save the game. Use Export to keep a copy."); saveError = true; }
    });
  }
  function clash(gone) {
    if (conflict || !game) return;
    conflict = true; const id = game.id;
    dialog(`<h2>This game was ${gone ? "deleted" : "changed"} in another tab</h2><p>Nothing more is saved from this tab${gone ? "" : ", so the newer copy is safe"}. Export this copy if you want to keep what you did here.</p><div class="row end"><button id="cx">Export this copy</button><button class="main" id="cl">${gone ? "Back to the list" : "Load the newer copy"}</button></div>`);
    $("#cx").onclick = () => download(game);
    $("#cl").onclick = async () => { closeDialog(); await reload(); const g = games.find((x) => x.id === id); if (g) openGame(g); else { game = null; render(); } };
  }
  const note = () => { stored.clear(); for (const g of games) stored.set(g.id, g.rev || 0); };
  async function reload() { try { games = await CNAStore.list(); note(); } catch { /* keep the list in memory */ } }
  function setGame(g) { const was = game; g.rev = (game.rev || 0) + 1; game = g; vassalUI.changed(was, g); rolls = {}; for (const p of [plan, optionA && optionA.plan]) if (p) p.ids = p.ids.filter((id) => g.units[id]); save(); later(); }
  const edit = (title, change, lines = []) => setGame(E.commit(game, title, lines, change));
  function openGame(g) { g.rulings = { ...E.defaultRulings(), ...g.rulings }; E.airUpgrade(g); game = g; conflict = false; plan = E.newPlan([]); trip = { to: "", want: "cp", avoid: "" }; mapUI.drawn(null); rolls = {}; optionA = null; lastRoute = null; logq = ""; picked = null; tab = setupUI.open(g) ? "setup" : Object.keys(g.units).length ? "turn" : "forces"; render(); }
  const roll2 = () => 10 * (1 + Math.floor(Math.random() * 6)) + 1 + Math.floor(Math.random() * 6);

  /* ---------- rendering, keeping the cursor where it was ---------- */
  /* A redraw between mouse down and mouse up would swallow the click, so it waits for the release. */
  let held = false, due = false, list = null;
  const flush = () => { if (due && !held && !(list && list === document.activeElement)) render(); };
  const later = () => { due = true; setTimeout(flush); };
  const release = () => setTimeout(() => { held = false; flush(); });
  document.addEventListener("pointerdown", (e) => { held = true; list = e.target.closest("select"); }, true);
  for (const t of ["pointerup", "pointercancel"]) document.addEventListener(t, release, true);
  document.addEventListener("pointermove", (e) => { if (held && !e.buttons) release(); }, true);

  document.addEventListener("focusout", (e) => { if (e.target === list) { list = null; setTimeout(flush); } });

  let shown = "";
  function render() {
    due = false;
    const a = document.activeElement, d = (a && a.dataset) || {}, y = window.scrollY, box = $("#result"), top = box ? box.scrollTop : 0, caret = a && a.type === "search" ? [a.selectionStart, a.selectionEnd] : null;
    const key = d.k ? `[data-k="${CSS.escape(d.k)}"]` : d.act ? `[data-act="${d.act}"]${d.id ? `[data-id="${CSS.escape(d.id)}"]` : ""}` : null;
    const page = game ? [game.id, tab, picked].join("|") : "", kept = page === shown ? [...document.querySelectorAll("[data-hold]")].map((x) => [x.id, x.type === "checkbox" ? x.checked : x.value]) : []; shown = page;
    $("#app").innerHTML = game ? shell() : home();
    for (const [id, v] of kept) { const x = $(`#${id}`); if (!x) continue; if (x.type === "checkbox") x.checked = v; else if (x.tagName !== "SELECT" || [...x.options].some((o) => o.value === v)) x.value = v; }
    document.title = game ? `${game.name}: Campaign Staff` : "Campaign Staff";
    if (key) { let el = $(key); if (!el || el.disabled) el = $("nav [aria-current]"); if (el) { el.focus({ preventScroll: true }); if (el.type === "number" || el.type === "text") el.select(); else if (caret && el.type === "search") el.setSelectionRange(...caret); } }
    if ($("#result")) $("#result").scrollTop = top;
    window.scrollTo(0, y);
  }

  function home() {
    return `<div class="home"><h1>Campaign Staff</h1>
      <p>Bookkeeping and planning for a game of The Campaign for North Africa. Say where a stack is going and see what it takes: Capability Points, fuel, water and the odds of breakdown. It works out the odds of a fight, issues stores and water, runs dumps and convoys, and keeps the turn sequence. You need the game itself: the counters, the map and the rules.</p>
      <div class="row"><button class="main" data-act="new">New game</button><button data-act="import">Import a saved file</button></div>
      <h2 style="margin-top:2rem">Saved games</h2>
      ${games.length ? games.map((g) => `<div class="game"><div class="grow"><b>${esc(g.name)}</b><br><span class="soft small">${SIDE[g.side]}, ${esc(E.dateOf(g.gt))} (GT ${g.gt}), Operations Stage ${g.ops}. ${Object.keys(g.units).length} units. ${esc(backupText(g))}</span></div>
        <button class="main" data-act="open" data-id="${esc(g.id)}">Open</button><button data-act="export" data-id="${esc(g.id)}">Export</button><button data-act="copies" data-id="${esc(g.id)}">Earlier copies</button><button class="danger" data-act="delete" data-id="${esc(g.id)}">Delete</button></div>`).join("") : `<p class="empty">None yet. Games are saved in this browser. Export one to move it or back it up.</p>`}</div>`;
  }

  function shell() {
    const w = game.weather, setting = E.settingUp(game); if (tab === "setup" && !setting) tab = "turn";
    return `<header class="top"><div><h1>${esc(game.name)}</h1><span class="soft small">${SIDE[game.side]}</span></div>
      <div class="date"><b>${esc(E.dateOf(game.gt))}</b><br><span class="soft small">Game-Turn ${esc(game.gt)}, Operations Stage ${esc(game.ops)}</span></div>
      <button data-act="weather" data-k="weather">Weather: ${esc(WEATHER.find((x) => x[0] === w.kind)[1])}${w.maps.length ? ` on ${w.maps.join(", ")}` : ""}${w.set ? "" : " (not rolled)"}</button>
      ${vassalUI.mark()}<div class="grow"></div>
      <div class="row"><button data-act="undo" ${game.log.length && game.log[game.log.length - 1].undo ? `title="${esc(game.log[game.log.length - 1].title)}"` : "disabled"}>Undo</button><button data-act="end">End Operations Stage</button><button data-act="home">All games</button></div></header>
      <nav>${TABS.filter(([k]) => k !== "setup" || setting).map(([k, t]) => `<button data-act="tab" data-id="${k}"${tab === k ? ' aria-current="page"' : ""}>${t}${k === "supply" && E.dueNow(game).length ? ` (${E.dueNow(game).length} due)` : ""}</button>`).join("")}</nav>
      <main>${{ setup: setupUI.tab, turn: turnUI.tab, pilot: pilotUI.tab, fight: fightUI.tab, plan: planTab, map: mapUI.tab, forces: forcesTab, vassal: vassalUI.tab, supply: supplyTab, repair: repairUI.tab, replace: replaceUI.tab, sea: portUI.tab, works: buildUI.tab, patrol: patrolUI.tab, air: airUI.tab, campaign: campaignUI.tab, log: logTab, charts: chartsUI.tab, rules: rulesTab }[tab]()}</main>`;
  }

  /* ---------- unit lists ---------- */
  function byHex() {
    const map = new Map();
    for (const u of Object.values(game.units)) if (!u.parent) { const h = E.normHex(u.hex) || (u.trip ? `On the way to ${u.trip.to}` : u.camp || ""); if (!map.has(h)) map.set(h, []); map.get(h).push(u); }
    return [...map].sort(([a], [b]) => (a === "" ? 1 : b === "" ? -1 : E.validHex(b) - E.validHex(a) || a.localeCompare(b)));
  }
  const place = (h) => { const p = REF.places.find((x) => x.hexes.includes(h)); return p ? p.name : ""; };
  function unitTree(line) {
    const branch = (u) => { const kids = E.childrenOf(game, u.id); return `<li>${line(u)}${kids.length ? `<ul>${kids.map(branch).join("")}</ul>` : ""}</li>`; };
    return byHex().map(([h, us]) => `<div class="hexhead"><span>${h ? esc(h) : "Not placed"} <span class="soft">${esc(place(h))}</span></span><span class="soft" title="Stacking Points">${f(E.stackIn(game, h, us))} SP</span></div><ul class="units">${us.map(branch).join("")}</ul>`).join("");
  }
  const cohText = (u) => (u.coh ? `<span class="soft small num" title="Cohesion">C ${f(u.coh)}</span>` : "");
  const lowest = (ms) => ms.filter((m) => m.p.cpa != null).reduce((a, m) => (!a || m.p.cpa < a.p.cpa ? m : a), null);
  const cpText = (u) => { const p = (lowest(E.inPlace(game, u.id)) || { p: { cpa: null } }).p; return `<span class="soft small num" title="CP spent of CPA">${f(u.stage.own + u.stage.enemy)}/${f(p.cpa)}</span>`; };

  /* ---------- plan a move ---------- */
  function planTab() {
    plan.ids = plan.ids.filter((id) => game.units[id]);
    if (!Object.keys(game.units).length) return `<div class="panel"><h2>No units yet</h2><p>Add the units you want to move, then plan here.</p><button class="main" data-act="add">Add units</button></div>`;
    const r = E.planMove(game, plan);
    return `<div class="cols plan"><section class="panel"><h2>Who moves</h2><p class="soft small">Choosing a headquarters takes everything attached to it.</p>
        ${unitTree((u) => `<label class="unit${plan.ids.includes(u.id) ? " on" : ""}"><input type="checkbox" data-mover="${u.id}" data-k="m${u.id}"${plan.ids.includes(u.id) ? " checked" : ""}><span class="name">${esc(u.name)}</span>${cohText(u)}${cpText(u)}</label>`)}</section>
      <section class="panel">${routePanel(r)}</section>
      <section class="panel stick" id="result">${resultPanel(r)}</section></div>`;
  }

  function routePanel(r) {
    const saved = game.routes;
    return `<h2>Route</h2><div class="row">
        <label class="f">Whose half of the stage<select data-plan="half" data-k="half">${opts([["own", "Ours: normal movement"], ["enemy", "Enemy's: reaction or retreat"]], plan.half)}</select></label>
        <label class="f">Leaving an enemy<select data-plan="breakOff" data-k="breakOff">${opts([["none", "Not in contact"], ["contact", "Contact: 2 CP"], ["engaged", "Engaged, in its Zone of Control: 4 CP"], ["engagedFree", "Engaged, outside any Zone of Control: 4 CP"]], plan.breakOff)}</select></label>
        <label class="f">Starting terrain<select data-plan="startTerrain" data-k="startTerrain">${opts(HEXES, plan.startTerrain)}</select></label></div>
      <p style="margin-top:.5rem">${check('data-plan="nearEnemy" data-k="nearEnemy"', plan.nearEnemy, "Starts within 2 hexes of an enemy unit larger than a battalion, with nothing friendly between")}</p>
      ${saved.length ? `<div class="row" style="margin-top:.6rem"><label class="f">Saved routes<select id="route" data-hold data-k="route">${opts(saved.map((x, i) => [i, x.name]), 0)}</select></label><button data-act="route-use">Use</button><button data-act="route-del">Remove</button></div>` : ""}
      <h3>Find the way on the map</h3><div class="row"><label class="f grow" style="min-width:11rem">To<input data-trip="to" data-k="tripto" value="${esc(trip.to)}" list="placenames" placeholder="C4807 or Tobruk; more than one with commas"></label><datalist id="placenames">${[...new Set(Object.values(E.map.M.names))].sort().map((n) => `<option value="${esc(n)}">`).join("")}</datalist>
        <label class="f">Save<select data-trip="want" data-k="tripwant">${opts([["cp", "CP"], ["bp", "Breakdown Points"], ["hexes", "Hexes"]], trip.want)}</select></label><label class="f">Keep out of<input data-trip="avoid" data-k="tripavoid" value="${esc(trip.avoid)}" placeholder="hexes, optional"></label><button class="main" data-act="way" data-k="way">Find the way</button><button data-act="go" data-id="map" data-k="tomap">Show the map</button></div>
      <p class="soft small">The app does not know where the enemy is. List hexes he holds or controls under "Keep out of".${E.recon(game).seen.length ? ` <button class="link" data-act="seen" data-k="tripseen">Add the hexes where he was seen</button>` : ""}</p>
      <h3>Hexes, in order</h3><p class="soft small">One line can cover several hexes of the same kind. Type the number of the next hex and the map fills in the rest; change anything that differs in your game.</p>
      ${plan.steps.map((s, i) => stepRow(s, i, r && r.steps.length === plan.steps.length ? r.steps[i] : null)).join("")}
      <div class="row" style="margin-top:.6rem"><button data-act="step-add" data-k="stepadd">Add hexes</button>${lastRoute ? `<button data-act="route-last">Last route again</button>` : ""}<button data-act="route-back">Turn it round</button><button data-act="route-save">Save this route</button><button data-act="plan-clear">Clear</button></div>
      <h3>Other settings</h3><div class="row">
        <label class="f">Extra CP, such as detaching<input type="number" min="0" step="0.5" data-plan="extraCp" data-k="extraCp" value="${esc(plan.extraCp)}"></label>
        <label class="f">Fuel comes from<select data-plan="fuelOrder" data-k="fuelOrder">${opts([["hex", "Dump first, then tanks"], ["tanks", "Tanks first, then dump"]], plan.fuelOrder)}</select></label>
        ${check('data-plan="water" data-k="water"', plan.water, "Issue water with this move")}</div>`;
  }

  function stepRow(s, i, r) {
    const d = `data-step="${i}"`, k = (x) => `data-field="${x}" data-k="s${i}${x}"`;
    const more = [s.sides.length ? s.sides.map((x) => REF.terrain[x].name).join(", ") : "", s.mine !== "none" ? `${s.mine} minefield` : "", s.zoc ? "enemy Zone of Control" : "", s.onRoad > 0 ? `${s.onRoad} SP on road` : ""].filter(Boolean).join("; ");
    return `<div class="step"><div class="row">
        <label class="f">Hexes<input type="number" min="1" max="60" ${d} ${k("n")} value="${esc(s.n)}"></label>
        <label class="f">Terrain<select ${d} ${k("terrain")}>${opts(HEXES, s.terrain)}</select></label>
        <label class="f">By<select ${d} ${k("path")}>${opts(PATHS, s.path)}</select></label>
        <label class="f">Last hex<input class="hex" maxlength="6" placeholder="${i === plan.steps.length - 1 ? "needed" : "optional"}" ${d} ${k("hex")} value="${esc(s.hex)}"></label>
        <div class="cost" data-cost="${i}">${stepCostText(r)}</div>
        <button class="link danger" data-act="step-del" data-id="${i}" aria-label="Remove line ${i + 1}">Remove</button></div>
      <details data-more="${i}"${s.open ? " open" : ""}><summary class="small">${more ? esc(cap(more)) : "Hexsides, minefields, enemy"}</summary>
        <div class="chips">${SIDES.map(([id, t]) => check(`${d} data-side="${id}" data-k="s${i}${id}"`, s.sides.includes(id), esc(t))).join("")}</div>
        <div class="row"><label class="f">Minefield<select ${d} ${k("mine")}>${opts([["none", "None"], ["friendly", "Friendly"], ["enemy", "Enemy"]], s.mine)}</select></label>
          <label class="f">Friendly SP parked on road<input type="number" min="0" max="20" step="0.5" ${d} ${k("onRoad")} value="${esc(s.onRoad)}"></label>
          ${check(`${d} ${k("zoc")}`, s.zoc, "Enemy Zone of Control")}${check(`${d} ${k("friend")}`, s.friend, "Friendly combat unit there")}${i === 0 && s.zoc ? check(`${d} ${k("cleared")}`, !!s.cleared, "Combat or a retreat has just emptied this hex") : ""}</div></details></div>`;
  }
  const stepCostText = (r) => (r ? `<b>${f(r.cp)} CP</b><br><span class="soft small">${r.n > 1 && r.cp !== r.each * r.n ? "" : r.n > 1 ? `${f(r.each)} each, ` : ""}${f(r.bp)} BP</span>${r.notes.length ? `<br><span class="soft small">${esc(r.notes.join(", "))}</span>` : ""}` : "");

  function resultPanel(r) {
    if (!r) return `<h2>What it takes</h2><p class="empty">Choose who moves to see the cost.</p>`;
    const w = r.worst, max = Math.max(r.cpa || 1, w.after, 1), pct = (x) => `${Math.max(0, 100 * x / max)}%`;
    const over = r.cpa == null ? 0 : Math.max(0, w.after - Math.max(r.cpa, w.before)), inCpa = Math.max(0, w.after - w.before - over);
    const limited = r.units.filter((u) => u.limit).sort((a, b) => a.limit.left - b.limit.left)[0];
    const ill = r.issues.filter((i) => i.level === "illegal").length;
    return `<h2>${esc(r.tops.map((id) => game.units[id].name).join(", "))}</h2>
      <div class="big"><div>CP<span class="num">${f(r.total)}</span></div><div>Fuel<span class="num${r.fuel.short > 0 ? " short" : ""}">${f(r.fuel.need)}</span></div><div>Water<span class="num${r.water.short > 0 ? " short" : ""}">${f(r.water.need)}</span></div><div>Breakdown<span class="num">${f(r.bp)}</span></div></div>
      <div class="bar" role="img" aria-label="${f(w.after)} of ${f(r.cpa)} CP used"><i class="was" style="width:${pct(Math.min(w.before, max))}"></i><i class="now" style="width:${pct(inCpa)}"></i><i class="over" style="width:${pct(over)}"></i></div>
      <p class="small">${f(w.after)} of ${f(r.cpa)} CP used this stage${w.before ? `, ${f(w.before)} of them before this move` : ""}. ${r.cpa == null ? "With no CPA, the limit and Disorganization are not worked out." : w.after <= r.cpa ? `${f(r.cpa - w.after)} left before Disorganization.` : `${f(w.after - r.cpa)} over.`}${limited ? ` Limit: ${f(limited.limit.left)} more for ${esc(limited.name)}. ${esc(limited.limit.why)}.` : ""}</p>
      ${r.parts.length > 1 ? `<table><tr><th>In this stack</th><th class="n">CP</th><th class="n">CPA</th><th class="n">Disorg.</th></tr>${r.parts.map((x) => `<tr><td>${esc(x.name)}</td><td class="n">${f(x.total)}</td><td class="n">${f(x.cpa)}</td><td class="n">${f(x.dp)}</td></tr>`).join("")}</table><p class="soft small">Each pays its own terrain costs. The figures above are for the one this move costs most.</p>` : ""}
      ${r.issues.length ? `<ul class="issues">${r.issues.map((i) => `<li class="${i.level}"><b>${{ illegal: "Not allowed", unknown: "Missing", cost: "Cost", note: "Note" }[i.level]}</b>${esc(i.text)}${cite(i.cite)}</li>`).join("")}</ul>` : ""}
      ${compare(r)}
      <h3>Risk of breakdown</h3>${r.groups.length ? `<table><tr><th>Group</th><th class="n">Points</th><th class="n">Column</th><th class="n">No loss</th><th class="n">Expect</th></tr>${r.groups.map((g) => `<tr><td>${esc(g.label)}<br><span class="soft small">${esc(partText(g))}</span></td><td class="n">${g.size}</td><td class="n">${g.col ? esc(g.column) : "none"}</td>${g.due ? `<td class="n">${Math.round(100 * g.odds.none / 36)}%</td><td class="n">${f(g.odds.expected)}</td>` : `<td class="n soft" colspan="2">${g.already ? "already rolled" : "no roll"}</td>`}</tr>`).join("")}</table>` : `<p class="soft small">No vehicles that can break down.</p>`}
      ${details("Fuel", fuelText(r))}${details("Water", waterText(r))}${details("CP and Cohesion by unit", unitText(r))}
      <h3>Commit</h3>${commitBox(r, ill)}`;
  }
  const details = (t, body) => `<details style="margin-top:.6rem" data-keep="${t}"${openSet.has(t) ? " open" : ""}><summary>${t}</summary>${body}</details>`;
  const openSet = new Set();
  const partText = (g) => { const m = new Map(); g.parts.forEach((p) => m.set(p.what, (m.get(p.what) || 0) + p.size)); return [...m].map(([k, n]) => `${n} ${k}`).join(", "); };
  function fuelText(r) {
    const x = r.fuel, how = (q) => (game.rulings.fuelRound === "prorate" ? `${f(q.cp)} \u00f7 5` : f(q.fives));
    return `<table>${x.rows.map((q) => `<tr><td>${esc(q.label)}</td><td class="n soft">${f(q.toe)} \u00d7 rate ${q.rate} \u00d7 ${how(q)}</td><td class="n">${f(q.n)}</td></tr>`).join("")}<tr><td><b>Needed</b>${cite("49.13")}</td><td></td><td class="n"><b>${f(x.need)}</b></td></tr></table>
      <p class="small">At ${esc(r.start || "the start hex")}: ${f(x.hex)} in the dump, ${f(x.cargo)} on trucks, ${f(x.tanks)} in tanks. ${x.reach == null ? "" : x.reach >= 200 ? "Enough for any move this stage." : `Enough for ${f(x.reach)} CP of movement.`}</p>`;
  }
  function waterText(r) {
    const x = r.water;
    if (!x.tracked) return `<p class="small">Not tracked for this move.</p>`;
    return `<table>${x.rows.map((q) => `<tr><td>${esc(q.label)}</td><td class="n">${f(q.n)}</td></tr>`).join("")}<tr><td><b>Needed</b>${x.hot ? " (doubled, hot weather)" : ""}${cite("52.4")}</td><td class="n"><b>${f(x.need)}</b></td></tr></table><p class="small">${f(x.hex)} in the dump, ${f(x.cargo)} on trucks. Units already issued water this stage pay nothing more.</p>`;
  }
  const unitText = (r) => `<div class="scroll"><table><tr><th>Unit</th><th class="n">CPA</th><th class="n">Used</th><th class="n">Disorg.</th><th class="n">Cohesion</th></tr>${r.units.map((u) => `<tr><td>${esc(u.name)}<br><span class="soft small">${esc(u.why)}</span></td><td class="n">${f(u.cpaUsed)}</td><td class="n">${f(u.before)} to ${f(u.after)}</td><td class="n">${f(u.dp)}</td><td class="n">${f(u.coh)} to ${f(u.cohAfter)}${u.rests ? `<br><span class="soft small">${u.rests} rest${u.rests > 1 ? "s" : ""} to recover</span>` : ""}</td></tr>`).join("")}</table></div>`;
  const summary = (r) => ({ name: r.tops.map((id) => game.units[id].name).join(", "), cp: r.total, dp: r.worst.dp, fuel: r.fuel.need, water: r.water.need, bp: r.bp, loss: r.groups.filter((g) => g.due).reduce((t, g) => t + g.odds.expected, 0), ok: r.legal });
  function compare(r) {
    if (!optionA) return `<p><button data-act="compare">Keep as option A to compare</button></p>`;
    const ra = E.planMove(game, optionA.plan);
    if (!ra) { optionA = null; return compare(r); }
    const a = summary(ra), b = summary(r), rows = [["CP", "cp"], ["Disorganization", "dp"], ["Fuel", "fuel"], ["Water", "water"], ["Breakdown Points", "bp"], ["Expected loss", "loss"]];
    return `<h3>Compared with option A</h3><table><tr><th></th><th class="n">A</th><th class="n">This plan</th></tr>${rows.map(([t, k]) => `<tr><td>${t}</td><td class="n">${f(a[k])}</td><td class="n">${f(b[k])}</td></tr>`).join("")}<tr><td>Allowed</td><td class="n">${a.ok ? "Yes" : "No"}</td><td class="n">${b.ok ? "Yes" : "No"}</td></tr></table><div class="row" style="margin-top:.4rem"><button data-act="swap">Switch to option A</button><button data-act="uncompare">Stop comparing</button></div>`;
  }
  function commitBox(r, ill) {
    const due = r.groups.filter((g) => g.due), ready = E.validHex(r.endHex) && r.steps.length;
    return `${due.length ? `<p class="small">Roll two dice for each group, the larger die as tens, or let the app roll.</p>${due.map((g) => `<div class="row" style="margin-bottom:.35rem"><span class="grow">${esc(g.label)}</span><input type="number" min="11" max="66" data-roll="${esc(g.key)}" data-k="r${esc(g.key)}" aria-label="Roll for ${esc(g.label)}" value="${rolls[g.key] || ""}"><button data-act="roll" data-id="${esc(g.key)}">Roll</button></div>`).join("")}` : ""}
      ${ill ? `<label class="f" style="display:flex">Why play it anyway? Kept in the log<input data-plan="override" data-k="override" value="${esc(plan.override)}"></label>` : ""}
      <p><button class="main" data-act="commit" ${ready ? "" : "disabled"}>${ill ? "Commit against the rules" : "Commit this move"}</button> ${ready ? "" : `<span class="soft small">Enter the last hex first.</span>`}</p>`;
  }
  /* While typing, refresh only the numbers so the field keeps its cursor. */
  function refreshResult() {
    const r = E.planMove(game, plan), box = $("#result"); if (!box) return;
    if (!box.contains(document.activeElement)) box.innerHTML = resultPanel(r);
    document.querySelectorAll("[data-cost]").forEach((el) => { el.innerHTML = stepCostText(r && r.steps.length === plan.steps.length ? r.steps[+el.dataset.cost] : null); });
  }

  /* ---------- forces ---------- */
  function forcesTab() {
    if (picked && !game.units[picked]) picked = null;
    const views = `<div class="row views"><button data-act="army-table" data-id="0" aria-pressed="${!table}">By hex</button><button data-act="army-table" data-id="1" aria-pressed="${table}">As a table</button></div>`; if (table) return views + armyUI.table();
    return `${views}<div class="cols forces"><section class="panel"><div class="row"><h2 class="grow" style="margin:0">Units</h2><button data-act="print" data-k="print">Print</button><button class="main" data-act="add">Add units</button></div>
      ${Object.keys(game.units).length ? unitTree((u) => `<button class="unit${picked === u.id ? " on" : ""}" data-act="pick" data-id="${u.id}" data-k="p${u.id}"><span class="name">${esc(u.name)}</span>${cohText(u)}${cpText(u)}</button>`) : `<p class="empty">Add units one at a time, or a whole formation with its headquarters.</p>`}</section>
      <section class="panel">${picked ? unitPage(game.units[picked]) : `<p class="empty">Choose a unit to see and change its details.</p>`}</section></div>`;
  }
  const inp = (path, v, o = "") => `<input type="number" data-u="${path}" data-k="u${path}" value="${v == null ? "" : esc(v)}" ${o}>`;
  function unitPage(u) {
    const here = E.inPlace(game, u.id), p = here.find((x) => x.u.id === u.id).p, slow = lowest(here), ref = REF.units[u.ref], m = p.motorizing, hqs = Object.values(game.units).filter((h) => h.hq && h.id !== u.id && E.campOf(game, h) === E.campOf(game, u) && ["done", "need"].every((k) => (E.topOf(game, h).trip || {})[k] === (E.topOf(game, u).trip || {})[k]) && !E.membersOf(game, u.id).some((x) => x.id === h.id));
    const code = u.code ? REF.codes[u.code] : null, parent = u.parent && game.units[u.parent];
    return `<div class="row"><h2 class="grow" style="margin:0">${esc(u.name)}</h2>${vassalUI.button(u.id)}<button class="danger" data-act="remove-unit">Remove</button></div>
      <p class="soft small">${esc(ref ? `${ref.nat}, ${ref.sheet}.` : "")} ${esc(code ? code.type : E.isConvoy(u) ? "Truck convoy" : u.rp ? "Replacement Points: see the Replacements tab" : u.cls === "squad" ? "Tank squadron" : "No printed unit code")}. ${E.needsTraining(u) ? `Needs training: ${f(E.stagesLeft(u))} more stages${u.rp ? "" : ` to reach Morale ${f(ref.morale)}`}. <button class="link" data-act="go" data-id="replace">Training</button>` : ""}</p>
      ${ref && ref.trainedCode && u.code !== ref.trainedCode ? `<ul class="issues"><li class="note"><b>Untrained</b>Counts as infantry and needs trucks to ride. <button data-act="train">Mark as trained</button></li></ul>` : ""}
      ${(REF.units[u.ref] || {}).filled ? `<p class="soft small">${esc(REF.units[u.ref].filled)}</p>` : ""}${u.gap ? `<ul class="issues"><li class="unknown"><b>Missing</b>The game's charts leave some of this unit's ratings blank. Enter what you decide to use.</li></ul>` : ""}
      <p><b class="num">CPA ${f(p.cpa)}</b>, ${esc(p.why)}. ${slow && slow.p.cpa !== p.cpa ? `With everything attached it moves at <b class="num">${f(slow.p.cpa)}</b>, the CPA of ${esc(slow.u.name)}. ` : ""}${p.motorized ? "Pays motorized terrain costs." : "Pays non-motorized terrain costs."} ${m.applies && (m.ok || !p.motorized) ? `Trucks: ${f(m.have)} of ${f(m.need)} ${esc(m.what)} needed to carry it.` : ""}${m.full ? " Its cargo leaves too little room for that, so it walks." : ""}${code && code.plus ? " Historically had its own trucks." : ""}</p>
      <div class="row"><label class="f">Hex<input class="hex" maxlength="6" data-u="hex" data-k="uhex" value="${esc(u.hex)}"${parent ? " disabled" : ""}></label><label class="f">Cohesion${inp("coh", u.coh, 'max="10"')}</label>
        ${E.isConvoy(u) || u.cls === "squad" || u.rp ? "" : `<label class="f">Basic Morale${inp("morale", u.morale)}</label>`}<label class="f">CPA by hand${inp("cpaSet", u.cpaSet, 'min="0" placeholder="chart"')}</label><label class="f">Stacking Points${u.spGuess ? " (worked out)" : ""}${inp("sp", u.sp, 'min="0" step="0.5"')}</label>
        <label class="f">Moves<select data-u="mob" data-k="umob">${opts([["foot", "On foot"], ["motorized", "Own vehicles"], ["motorcycle", "Motorcycles"], ["camel", "Camels"]], u.mob)}</select></label></div>
      <h3>TOE points</h3>${u.gap ? `<div class="row"><label class="f">Full strength${inp("max", u.max, 'min="0"')}</label></div>` : ""}${u.groups.length ? `<div class="scroll"><table><tr><th>Type</th><th class="n">CPA</th><th class="n">Fuel rate</th><th class="n">Breakdown</th><th class="n">Points</th><th></th></tr>${u.groups.map((g, i) => { const w = g.w && REF.weapons[g.w]; return `<tr><td>${esc(w ? w.name : code ? code.type.replace(/ (Bn|Battalion|Company|Coy|Bde)-Eq.*/, "") : "Own points")}</td><td class="n">${w ? f(w.cpa) : ""}</td><td class="n">${w ? w.fuel : ""}</td><td class="n">${w && w.bar != null ? E.ratingName(E.barOf(w, game.gt)) : ""}</td><td class="n">${inp(`groups.${i}.toe`, g.toe, 'min="0"')}</td><td><button class="link danger" data-act="group-del" data-id="${i}">Remove</button></td></tr>`; }).join("")}</table></div>` : `<p class="soft small">None.</p>`}
      <div class="row" style="margin-top:.4rem"><select id="weapon" data-hold data-k="weapon" aria-label="Type to add">${opts([["", "Own points (infantry, recce)"], ...Object.entries(REF.weapons).filter(([k]) => k.startsWith("cw|") === (u.side === "cw")).map(([k, w]) => [k, w.name + (k.startsWith("de|") ? " (German)" : k.startsWith("it|") ? " (Italian)" : "")])], "")}</select><button data-act="group-add">Add type</button>${u.max ? `<span class="soft small">Chart maximum ${u.max}. ${E.ownStrength(u)} now${E.toeOf(u) > E.ownStrength(u) ? `, plus ${E.toeOf(u) - E.ownStrength(u)} anti-tank` : ""}.</span>` : ""}</div>
      <h3>Trucks attached, and their cargo</h3><div class="row">${E.TRUCKS.map((t) => `<label class="f">${cap(t)}${inp(`trucks.${t}`, u.trucks[t], 'min="0"')}</label>`).join("")}${E.SUPPLIES.map((s) => `<label class="f">${cap(s)}${inp(`cargo.${s}`, u.cargo[s], 'min="0"')}</label>`).join("")}</div>
      <div class="row" style="margin-top:.5rem"><label class="f">Fuel in tanks${inp("fuel", u.fuel, 'min="0"')}</label><span class="soft small">Full is ${f(E.tankCapacity(u, game.rulings))}.</span><button data-act="fill">Fill from the dump here</button></div>
      ${u.hq ? `<p style="margin-top:.6rem">${check('data-u="carry" data-k="ucarry"', u.carry, "Trucks carry its battalions")}</p>` : ""}
      ${E.loadOf(u) > 1 + 1e-9 ? `<ul class="issues"><li class="cost"><b>Overloaded</b>This cargo is more than the trucks here can hold.</li></ul>` : ""}
      <h3>This stage</h3><div class="row"><label class="f">CP, our half${inp("stage.own", u.stage.own, 'min="0" step="0.5"')}</label><label class="f">CP, enemy's half${inp("stage.enemy", u.stage.enemy, 'min="0" step="0.5"')}</label><label class="f">Breakdown Points${inp("stage.bp", u.stage.bp, 'min="0" step="0.5"')}</label>
        <label class="f">Released from Reserve<select data-u="flags.release" data-k="urel">${opts([["none", "No"], ["I", "Reserve I"], ["II", "Reserve II"]], u.flags.release)}</select></label></div>
      <div class="chips">${[["noWater", "Went without water"], ["halfRations", "On half rations"], ...(u.nat === "Italian" ? [["noPasta", "No Pasta Point"]] : []), ["pinned", "Pinned by bombing"], ["working", "Building or training"], ["rail", "Moved by rail"]].map(([k, t]) => check(`data-u="flags.${k}" data-k="u${k}"`, u.flags[k], t)).join("")}</div>
      <div class="row"><label class="f">Turns without stores${inp("short", u.short || 0, 'min="0"')}</label><label class="f">Stages without water${inp("dry", u.dry || 0, 'min="0"')}</label></div>
      <h3>Record other CP</h3><div class="row"><select id="cpwhat" data-hold data-k="cpwhat" aria-label="What the CP was spent on">${opts(SPEND.map((x, i) => [i, x[0]]), 0)}</select><input type="number" min="0" step="0.5" id="cpn" data-hold data-k="cpn" aria-label="CP, if different" placeholder="CP"><button data-act="spend">Record</button></div>
      <p class="soft small">Goes over CPA the same way movement does. Applies to everything attached. Leave the box empty for the usual cost.</p>
      ${E.isConvoy(u) || u.rp ? "" : `<h3>Attachment</h3>${parent ? `<p>Attached to ${esc(parent.name)}. <button data-act="detach">Detach</button> ${u.ref && parent.ref && !E.assignedTo(game, u, parent) ? `<button data-act="assign">Assign it here</button> ` : ""}${check('id="charge" data-hold data-k="charge"', true, "Charge 1 CP to each")}</p>` : hqs.length ? `<div class="row"><select id="hq" data-hold data-k="hq" aria-label="Headquarters">${opts(hqs.map((h) => [h.id, h.name]), "")}</select><button data-act="attach">Attach</button>${check('id="charge" data-hold data-k="charge"', true, "Charge the CP: 1 each if assigned, 2 if not")}</div>` : `<p class="soft small">No other headquarters in this hex.</p>`}
      ${E.isConvoy(u) || u.rp ? "" : standing(u)}
      ${game.side === "ax" && !E.isConvoy(u) && !u.rp && !u.group && E.campOf(game, u) ? `<details data-keep="kgx"${openSet.has("kgx") ? " open" : ""}><summary>Form a battle group here</summary><div class="row"><select id="kg" data-hold data-k="kg" aria-label="Battle group">${["de", "it"].map((k) => `<optgroup label="${k === "de" ? "German" : "Italian"}">${opts(E.groupNames(game, k).map((x) => [`${k}|${x}`, x]), "")}</optgroup>`).join("")}</select><button data-act="kg-form">Form it</button></div><p class="soft small">German: four battalions, at most one of tanks, two of infantry and two of artillery, plus two companies. Italian: three battalions, at most one of tanks and two of infantry, plus one company.${cite("19.7")}</p></details>` : ""}
      ${u.hq ? `<details data-keep="hqx"${openSet.has("hqx") ? " open" : ""}><summary>Replace or disband this headquarters</summary><div class="row"><select id="hqto" data-hold data-k="hqto" aria-label="New headquarters">${opts([["", "Choose the new one"], ...freshHqs(u)], "")}</select><button data-act="hq-swap">Replace it</button><button data-act="hq-end">Disband it</button></div><p class="soft small">The new one takes over units, trucks, cargo and CP spent.</p></details>` : ""}`}`;
  }
  /** Headquarters that could take over: on the books without units of their own, or arriving by now. */
  /** What a headquarters may still take on beyond the units assigned to it (19.3, 19.5). */
  function standing(u) {
    const e = u.hq && E.establishment(game, u.id); if (!e || (!e.cap && !e.slots.length)) return ""; const free = e.slots.filter((x) => !x.by.length).length, bad = E.overCap(game, e), names = (l) => l.map((x) => esc(x.name)).join(", ");
    return `<p class="small">${e.slots.length ? `${free ? `${free} of its ${e.slots.length} places for assigned units ${free === 1 ? "is" : "are"} free` : "Its places for assigned units are full"}${e.stand.length ? `, with stand-ins: ${names(e.stand)}` : ""}. ` : ""}${e.cap ? `${u.group ? "It" : "Beyond those it"} may take on ${E.fmt(e.cap.max)} battalion-size unit${e.cap.max === 1 ? "" : "s"}${e.extra.length ? `. Now: ${names(e.extra)}` : ""}.` : ""}${cite(u.group ? "19.7" : "19.3, 19.5")}</p>${bad ? `<ul class="issues"><li class="cost"><b>Over the limit</b>${esc(bad)} A scenario may start it this way.${cite("59.2")}</li></ul>` : ""}`;
  }
  const freshHqs = (u) => { const on = new Set(Object.values(game.units).map((x) => x.ref)); return [...Object.values(game.units).filter((x) => x.hq && x.id !== u.id && E.canReplace(game, u, x) && E.membersOf(game, x.id).length === 1).map((x) => [x.id, x.name]), ...Object.entries(REF.units).filter(([k, x]) => x.hq && x.side === game.side && !on.has(k)).map(([k, x]) => [k, x, E.arrivalOf(game, k)]).filter(([, , d]) => Array.isArray(d) && 3 * (game.gt - d[0]) + game.ops - (d[1] || 1) >= 0 && 3 * (game.gt - d[0]) + game.ops - (d[1] || 1) <= 9).map(([k, x, d]) => [k, `${x.name}, arrived ${d[0]}/${d[1] || 1}`])].sort((a, b) => a[1].localeCompare(b[1])); };
  const SPEND = [["Attack or barrage, our half", 5, "own"], ["Probe only, our half", 2, "own"], ["Barraged only, our half", 3, "own"], ["Defend or barrage, enemy's half", 3, "enemy"], ["Defend against a probe", 2, "enemy"], ["Draw water from a well", 1, "own"], ["Load or unload trucks", 2, "own"], ["Something else, our half", null, "own"], ["Something else, enemy's half", null, "enemy"]];

  function addDialog(only) {
    const st = { q: "", sheet: "", all: false, form: !only, hex: "", box: "Tripoli", ids: new Set(only || []) };
    const mine = Object.entries(REF.units).filter(([, u]) => u.side === game.side), have = new Set([...Object.values(game.units), ...E.goneOf(game).list.flatMap((x) => Object.values(x.units))].map((u) => u.ref));      // units withdrawn come back on the Campaign tab
    const arrived = (u) => u.arr === "D" || (Array.isArray(u.arr) && (u.arr[0] < game.gt || (u.arr[0] === game.gt && u.arr[1] <= game.ops)));
    const list = () => { const q = st.q.toLowerCase(); return mine.filter(([k, u]) => !have.has(k) && (!only || only.includes(k)) && (st.all || arrived(u)) && (!st.sheet || u.sheet === st.sheet) && (!q || `${u.name} ${u.sheet}`.toLowerCase().includes(q))); };
    const under = (k) => [k, ...mine.filter(([c]) => E.parentRef(c, game.gt, game.ops) === k).flatMap(([c]) => under(c))];
    const chosen = () => [...new Set([...st.ids].flatMap((k) => (st.form ? under(k) : [k])))].filter((k) => !have.has(k) && (st.all || arrived(REF.units[k])));
    const draw = () => {
      const l = list();
      $("#picklist").innerHTML = l.slice(0, 300).map(([k, u]) => `<label><input type="checkbox" value="${esc(k)}"${st.ids.has(k) ? " checked" : ""}><span class="grow">${esc(u.name)}<br><span class="soft small">${esc(u.sheet)}</span></span><span class="soft small">${u.arr === "D" ? "Start" : u.arr ? `GT ${u.arr[0]}/${u.arr[1]}` : ""}</span></label>`).join("") + (l.length > 300 ? `<p class="soft small" style="padding:.4rem .6rem">${l.length - 300} more. Narrow the search.</p>` : l.length ? "" : `<p class="empty" style="padding:1rem">No units match.</p>`);
      const n = chosen().length; $("#addgo").disabled = !n; $("#addgo").textContent = n ? `Add ${n} unit${n > 1 ? "s" : ""}` : "Add units";
    };
    dialog(`<h2>Add units</h2><div class="row"><label class="f" style="flex:1 1 14rem">Search<input id="q" type="search" autofocus></label><label class="f">Formation<select id="sheet" style="max-width:17rem">${opts([["", "All"], ...[...new Set(mine.map(([, u]) => u.sheet))].map((s) => [s, s])], "")}</select></label><label class="f">Place in hex<input class="hex" id="addhex" maxlength="6"></label>${game.side === "ax" ? `<label class="f">Or off the map<select id="addbox">${opts([["Tripoli", "Tripoli"], ["Tunis", "Tunis"], ["", "Not placed"]], "Tripoli")}</select></label>` : ""}</div>
      <div class="row" style="margin-top:.5rem">${check('id="form"', !only, "Bring everything assigned to a headquarters")}${game.side === "cw" ? check('id="schooled"', false, "They have finished their training") : ""}${check('id="all"', false, `Include units not yet arrived by GT ${game.gt}`)}</div>
      <div class="pick" id="picklist"></div><p class="soft small">Units arrive at their printed strength with full tanks and no trucks. Commonwealth units that need training start untrained unless you tick the box. Withdrawals and losses before this date are not applied.</p><div class="row end"><button data-close>Cancel</button><button class="main" id="addgo">Add units</button></div>`);
    $("#q").oninput = (e) => { st.q = e.target.value; draw(); };
    $("#sheet").onchange = (e) => { st.sheet = e.target.value; draw(); };
    $("#form").onchange = (e) => { st.form = e.target.checked; draw(); };
    $("#all").onchange = (e) => { st.all = e.target.checked; draw(); };
    if ($("#addbox")) $("#addbox").onchange = (e) => { st.box = e.target.value; };
    $("#addhex").oninput = (e) => { st.hex = E.normHex(e.target.value); };
    $("#picklist").onchange = (e) => { if (e.target.checked) st.ids.add(e.target.value); else st.ids.delete(e.target.value); draw(); };
    $("#addgo").onclick = () => {
      if (st.hex && !E.validHex(st.hex)) return toast("Hex numbers are a map letter A to E and four digits, such as C4807.");
      const keys = chosen(), schooled = $("#schooled") && $("#schooled").checked; let first = null; closeDialog();
      const act = E.arrive(game, { keys, at: st.hex || ($("#addbox") ? st.box : ""), schooled: !!schooled, link: st.form || !!only }); if (act.blocked) return toast(act.issues.find((i) => i.level === "stop").text);
      const before = new Set(Object.keys(game.units)); setGame(E.enact(game, act)); first = Object.keys(game.units).find((id) => !before.has(id));
      picked = first; tab = "forces"; render();
    };
    draw();
  }

  /* ---------- supplies, log, rules ---------- */
  const markersPanel = () => (game.markers.length ? `<p style="margin-top:1rem">${f(game.markers.reduce((t, m) => t + m.n, 0))} broken-down or destroyed vehicle points are on the map. <button class="link" data-act="go" data-id="repair">Tow or repair them</button></p>` : "");
  const supplyUI = CNASupplyUI({ esc, cap, opts, cite, check, place, toast, edit, setGame, later: () => later(), render: () => render(), markers: markersPanel, game: () => game,
    isOpen: (k) => (openSet.has(k) ? " open" : ""), openUnit });
  const supplyTab = () => supplyUI.tab();
  /* Keep something that is not part of the log, such as a tick on the turn list. */
  const quiet = (g) => { g.rev = (game.rev || 0) + 1; game = g; save(); later(); };
  const shared = { esc, opts, cite, check, place, toast, edit, setGame, quiet, later: () => later(), render: () => render(), game: () => game, isOpen: (k) => (openSet.has(k) ? " open" : ""), openUnit, inVassal: (hex) => vassalUI.button(hex, true), linked: () => vassalUI.linked(), counters: () => vassalUI.counters(), ticked: (l) => pilotUI.ticked(l) };
  const fightUI = CNAFightUI(shared), pilotUI = CNAPilotUI(shared), vassalUI = CNAVassalUI(shared), turnUI = CNATurnUI(shared), repairUI = CNARepairUI(shared), replaceUI = CNAReplaceUI(shared), portUI = CNAPortUI(shared), buildUI = CNABuildUI(shared), setupUI = CNASetupUI(shared), patrolUI = CNAPatrolUI(shared), airUI = CNAAirUI(shared), campaignUI = CNACampaignUI({ ...shared, addUnits: (keys) => addDialog(keys) }), armyUI = CNAArmyUI({ ...shared, showArmy: () => { tab = "forces"; table = true; } });
  const mapUI = CNAMapUI({ ...shared, cap, moving: () => plan.ids.map((id) => game.units[id]).filter(Boolean), take: (ids) => { plan.ids = ids; rolls = {}; }, planTo: (hex) => { trip.to = hex; tab = "plan"; findWay(); } });
  const chartsUI = CNAChartsUI(shared), sheetUI = CNASheetUI({ ...shared, dialog: (x) => dialog(x), closeDialog: () => closeDialog() });
  /* The way there, taken from the map. */
  let trip = { to: "", want: "cp", avoid: "" };
  function findWay() {
    const list = (t) => String(t || "").split(/[,;]+/).map((x) => x.trim()).filter(Boolean), avoid = list(trip.avoid).map(E.map.findPlace).filter(Boolean), r = E.map.route(game, { ids: plan.ids, stops: list(trip.to), want: trip.want, avoid }); render();
    if (!r.ok) return toast(r.issues.length ? r.issues[0].text : "They are there already."); plan.steps = r.steps; plan.startTerrain = E.map.groundAt(r.from); rolls = {}; mapUI.drawn(r); render();
  }
  /** Fill one hand-typed step from the map, if its hex is next to the one before. */
  function fillStep(i) {
    const s = plan.steps[i], M = E.map, p = E.planMove(game, plan); if (!s || !p || !E.validHex(s.hex)) return; const before = i ? E.normHex(plan.steps[i - 1].hex) : p.start, a = M.onSheet(before), b = M.onSheet(s.hex);
    if (!i && E.validHex(a) && M.land(a)) plan.startTerrain = M.groundAt(a); if (s.n !== 1 || !E.validHex(a) || !M.touch(a, b) || !M.land(b)) return; const x = M.stepOn(game, a, b); Object.assign(s, { hex: b, terrain: x.terrain, path: x.path, sides: x.sides, mine: x.mine });
  }
  const startOn = () => { const u = game.units[plan.ids[0]], a = u ? E.map.onSheet(E.topOf(game, u).hex) : ""; if (E.validHex(a) && E.map.land(a)) plan.startTerrain = E.map.groundAt(a); };
  const go = (to) => {
    if (/^map/.test(to)) { mapUI.show(to.slice(4)); tab = "map"; return render(); }
    if (to === "arrivals" || to === "reserve" || to === "notes") { const box = $(`#${to}`); if (to === "reserve") { openSet.add("hold"); render(); } return ($(`#${to}`) || box).scrollIntoView(); }
    if (to === "repair" || to === "replace" || to === "works" || to === "patrol" || to === "campaign" || to === "setup" || to === "pilot") { tab = to; return render(); }
    if (/^air/.test(to)) { if (to !== "air") airUI.show(to.slice(4)); tab = "air"; return render(); }
    if (/^sea/.test(to)) { if (to !== "sea") portUI.show(to.slice(4)); tab = "sea"; return render(); }
    if (["barrage", "armor", "assault"].includes(to)) { fightUI.show(to); tab = "fight"; return render(); }
    tab = "supply"; supplyUI.act["s-view"](to);
  };
  function logTab() {
    const words = logq.toLowerCase().split(/\s+/).filter(Boolean), all = [...game.log].reverse().filter((e) => words.every((w) => `${e.title} ${e.lines.join(" ")} gt ${e.gt}/${e.ops}`.toLowerCase().includes(w))), most = 300; let at = "";
    return `<section class="panel"><div class="row"><h2 class="grow" style="margin:0">Log</h2><label class="f">Find<input type="search" data-logq data-k="logq" value="${esc(logq)}" placeholder="a unit, a hex, GT 12/2"></label></div>${all.length ? all.slice(0, most).map((e) => { const k = `${e.gt}/${e.ops}`, head = k === at ? "" : `<div class="hexhead"><span>Game-Turn ${e.gt}, stage ${e.ops}</span><span class="soft">${esc(E.dateOf(e.gt))}</span></div>`; at = k; return `${head}<div class="log"><b>${esc(e.title)}</b>${e.lines.length ? `<ul class="small">${e.lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>` : ""}</div>`; }).join("") + (all.length > most ? `<p class="soft small">${all.length - most} older entries. Search to find them.</p>` : "") : `<p class="empty">${words.length ? "Nothing in the log fits." : "Everything you commit or change is listed here. Undo works back through the last three stages."}</p>`}</section>`;
  }
  const unsettled = () => E.RULINGS.filter((r) => game.rulings[r.key] != null && game.rulings[r.key] !== r.options[0][0]);
  const rulesTab = () => `<section class="panel"><h2>House rules</h2><p>The rulebook is silent or contradicts itself on these points. Every one is settled, so you need not choose anything: the first answer is the one to play by. A change applies from now on.</p>${unsettled().length ? `<p>This game still uses another answer for ${esc(unsettled().map((r) => r.title).join("; "))}. <button data-act="settle" data-k="settle">Use the settled answers</button></p>` : ""}
    ${E.RULINGS.map((r) => `<h3>${esc(r.title)}${cite(r.cases)}</h3><p class="soft small">${esc(r.why)} ${{ players: "Settled as other players rule it.", text: "Settled by the wording of the rules.", sense: "No ruling by other players was found; this is the more sensible reading." }[E.basisOf(r.key)]}</p><div class="chips">${r.options.map(([k, t], i) => `<label class="c"><input type="radio" name="${r.key}" data-rule="${r.key}" data-k="q${r.key}${k}" value="${k}"${game.rulings[r.key] === k ? " checked" : ""}> ${esc(t)}${i ? "" : " (default)"}</label>`).join("")}</div>`).join("")}
    <h2 style="margin-top:1.6rem">What this version does not work out</h2><p>Which guns are Forward or Back in a fight stays with you. Planes that join a raid on Malta from outside the game fly from Italy and Sicily in the same proportion as the planes there. Commonwealth planes the enemy captures are not kept. The app cannot know when the enemy captures your broken-down vehicles, or where his raiders are, until he tells you. At set-up, a few limits given in words, such as "not east of", are shown but not checked. If your board differs from the map in the app, trust your board.</p>
    <h2 style="margin-top:1.6rem">Sources</h2><p class="small">Charts, scenarios and units come from the 1979 game and the rules with errata of 2021. The hex map, and which unit fills which place in a formation, and the ratings of the 61st Sirte, 62nd Marmarica and 63rd Cirene Divisions (from SPI's errata sheets), come from the <a href="https://github.com/memoriesadrift/cna" target="_blank" rel="noopener">CNA Living Rules</a> (data CC0, rulings CC BY-SA 4.0). House rules were compared with those rulings, with the <a href="https://friendorfoe.com/war/cfna/houserules/" target="_blank" rel="noopener">Friend or Foe house rules</a> and with the <a href="https://www.spigames.net/db_pages/ERR_CampaignforNorthAfrica.pdf" target="_blank" rel="noopener">SPI errata</a>.</p></section>`;

  /* ---------- dialogs ---------- */
  function dialog(html) { const d = $("#dialog"); d.innerHTML = html; if (!d.open) d.showModal(); }
  const closeDialog = () => $("#dialog").close();
  $("#dialog").addEventListener("click", (e) => { if (e.target.closest("[data-close]")) closeDialog(); });
  function confirmBox(title, text, label, go) {
    dialog(`<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="row end"><button data-close>Cancel</button><button class="main" id="yes">${esc(label)}</button></div>`);
    $("#yes").onclick = () => { closeDialog(); go(); };
  }
  function newDialog() {
    const sc = REF.scenarios;
    dialog(`<h2>New game</h2><div class="row"><label class="f grow">Name<input id="gname" value="Our campaign" autofocus></label><label class="f">You keep the books for<select id="gside">${opts([["cw", "Commonwealth"], ["ax", "Axis"]], "cw")}</select></label></div>
      <div class="row" style="margin-top:.6rem"><label class="f grow">Scenario<select id="gsc">${opts([...sc.map((s) => [s.id, `${s.name} (GT ${s.gt})`]), ["", "Another date"]], "race-for-tobruk")}</select></label><label class="f">Game-Turn<input id="ggt" type="number" min="1" max="111"></label><label class="f">Stage<input id="gops" type="number" min="1" max="3"></label></div>
      <p class="soft small">A scenario opens on its Set-up page, which places the printed units, trucks and supplies. With another date you place them yourself. Keep one game per side, so neither player sees the other's figures.</p><div class="row end"><button data-close>Cancel</button><button class="main" id="gok">Create</button></div>`);
    const set = () => { const s = sc.find((x) => x.id === $("#gsc").value); if (s) { $("#ggt").value = s.gt; $("#gops").value = s.ops; } }; set(); $("#gsc").onchange = set;
    $("#ggt").oninput = $("#gops").oninput = () => { $("#gsc").value = ""; };
    $("#gok").onclick = () => {
      const gt = +$("#ggt").value, ops = +$("#gops").value;
      if (!(Number.isInteger(gt) && gt >= 1 && gt <= 111 && [1, 2, 3].includes(ops))) return toast("Game-Turns run from 1 to 111, with stages 1 to 3.");
      const g = E.newGame({ id: `g${Date.now().toString(36)}`, name: $("#gname").value.trim() || "Our campaign", side: $("#gside").value, gt, ops }); if ($("#gsc").value) g.scenario = $("#gsc").value;
      closeDialog(); games.push(g); openGame(g); save(); CNAStore.keep();
    };
  }
  function weatherDialog() {
    const w = game.weather, season = E.seasonOf(game.gt), row = REF.seasons.find((s) => s.season === season);
    const maps = () => `<div class="chips">${"ABCDE".split("").map((m) => check(`value="${m}" class="wm"`, w.maps.includes(m), `Map ${m}`)).join("")}</div>`;
    dialog(`<h2>Weather</h2><p>${season ? `${season}.` : ""} Enter your two-dice roll, the larger die as tens, or set the result directly.</p><div class="row"><label class="f">Roll<input id="wr" type="number" min="11" max="66"></label><button id="wroll">Roll</button><label class="f">Result<select id="wk">${opts(WEATHER, w.kind)}</select></label></div>
      <div id="wmaps"><h3>Maps with the storm</h3><p class="soft small">One die gives the maps. Change them if your table says otherwise.${cite("29.0")}</p><div class="row"><label class="f">Location die<select id="ws">${opts([["", "Not rolled"], ...Object.entries(REF.campaign.storm).map(([d, m]) => [d, `${d}: maps ${m.join(", ")}`])], "")}</select></label><button id="wsroll">Roll</button></div>${maps()}</div><div class="row end" style="margin-top:1rem"><button data-close>Cancel</button><button class="main" id="wok">Set weather</button></div>`);
    const show = () => { $("#wmaps").hidden = !$("#wk").value.endsWith("storm"); }, read = () => { const v = +$("#wr").value, hit = row && ["normal", "hot", "sandstorm", "rainstorm"].find((k) => row[k] && v >= row[k][0] && v <= row[k][1]); if (E.ROLLS.includes(v) && hit) $("#wk").value = hit; show(); };
    const spot = () => { const on = REF.campaign.storm[$("#ws").value]; if (on) for (const x of document.querySelectorAll(".wm")) x.checked = on.includes(x.value); }; $("#ws").onchange = spot; $("#wsroll").onclick = () => { $("#ws").value = 1 + Math.floor(Math.random() * 6); spot(); };
    show(); $("#wk").onchange = show; $("#wr").oninput = read; $("#wroll").onclick = () => { $("#wr").value = roll2(); read(); };
    $("#wok").onclick = () => {
      const kind = $("#wk").value, on = kind.endsWith("storm") ? [...document.querySelectorAll(".wm:checked")].map((x) => x.value) : [];
      if (kind.endsWith("storm") && !on.length) return toast("Choose at least one map for the storm.");
      closeDialog(); setGame(E.enact(game, E.setWeather(game, { kind, maps: on })));
    };
  }

  /* ---------- actions ---------- */
  /** When a game was last exported, for the reminder on the first page. */
  const exported = (g) => { try { return localStorage.getItem(`cna-export:${g.id}`); } catch { return null; } };
  const backupText = (g) => { const x = exported(g); return x ? `Last exported in Game-Turn ${x.split("/").join(", stage ")}.` : "Never exported."; };
  function endDialog() {
    if (game.gt === 111 && game.ops === 3) return toast("This is the last stage of the campaign.");
    const left = E.attention(game).filter((x) => x.level !== "note"), day = game.ops === 3;
    dialog(`<h2>End Operations Stage ${game.ops}?</h2><p>Units that spent no CP recover up to 5 Cohesion. Then CP, Breakdown Points and stage markers are cleared.</p>${left.length ? `<h3>Still open</h3><ul class="issues">${left.slice(0, 10).map((x) => `<li class="${x.level}">${esc(x.text)}${cite(x.cite)}</li>`).join("")}</ul>${left.length > 10 ? `<p class="soft small">${left.length - 10} more on This turn.</p>` : ""}` : ""}
      <p>${check('id="backup"', day, "Download a backup file")}</p><p class="soft small">${esc(backupText(game))} The app also keeps the last twelve stages as copies in this browser, and Undo reaches back three stages.</p><div class="row end"><button data-close>Cancel</button><button class="main" id="yes">End the stage</button></div>`);
    $("#yes").onclick = () => { const was = game; if ($("#backup").checked) download(was); closeDialog(); rolls = {}; CNAStore.snap(was).catch(() => toast("No copy of this stage could be kept in the browser. Export the game.")); setGame(E.trimLog(E.endStage(game))); };
  }
  async function copiesDialog(id) {
    let list = []; try { list = await CNAStore.snaps(id); } catch { /* none */ } const g = games.find((x) => x.id === id);
    dialog(`<h2>Earlier copies of ${esc(g.name)}</h2>${list.length ? `<p class="soft small">One is kept at the end of each stage. Opening one makes a new game and leaves the present one alone.</p>${list.map((x, i) => `<div class="game"><div class="grow">Game-Turn ${x.gt}, stage ${x.ops}<br><span class="soft small">${esc(E.dateOf(x.gt))}, kept ${esc(new Date(x.at).toLocaleString())}</span></div><button data-copy="${i}">Open as a new game</button></div>`).join("")}` : `<p class="empty">None yet. One is kept each time you end a stage.</p>`}<div class="row end" style="margin-top:1rem"><button data-close>Close</button></div>`);
    for (const b of document.querySelectorAll("[data-copy]")) b.onclick = () => { const x = list[+b.dataset.copy], c = E.clone(x.game); c.id = `g${Date.now().toString(36)}`; c.rev = 0; c.name = `${c.name} (copy, GT ${x.gt}/${x.ops})`; closeDialog(); games.push(c); openGame(c); save(); };
  }
  function download(g) {
    try { localStorage.setItem(`cna-export:${g.id}`, `${g.gt}/${g.ops}`); } catch { /* only a reminder */ }
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(g)], { type: "application/json" }));
    a.download = `${g.name.replace(/[^\w -]/g, "").trim() || "game"} GT${g.gt}-${g.ops}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  /** Throws unless a file has the exact shape the app writes. Ids and numbers go into the page, so they are checked strictly. */
  function checkGame(g) {
    const need = (ok) => { if (!ok) throw new Error("bad file"); }, num = Number.isFinite, int = Number.isInteger, str = (x) => typeof x === "string", obj = (x) => !!x && typeof x === "object" && !Array.isArray(x);
    const nums = (o, keys) => { need(obj(o)); keys.forEach((k) => need(num(o[k]))); };
    const wx = (w) => need(obj(w) && WEATHER.some((x) => x[0] === w.kind) && Array.isArray(w.maps) && w.maps.every((m) => /^[A-E]$/.test(m)));
    const unit = (k, u) => {
      need(/^u\d+$/.test(k) && obj(u) && u.id === k && (REF.units[u.ref] || (u.ref === null && (["convoy", "squad"].includes(u.cls) || (["de", "it"].includes(u.group) && u.hq === true && u.cls === "hq") || (u.rp === true && ["infantry", "tank", "recce", "artillery", "anti_tank", "anti_air"].includes(u.cls))))) && str(u.cls) && (u.towedAt == null || str(u.towedAt)) && SIDE[u.side] && str(u.name) && str(u.nat) && str(u.hex) && (u.code === null || REF.codes[u.code]) && (u.parent === null || /^u\d+$/.test(u.parent)));
      need(Array.isArray(u.groups)); u.groups.forEach((x) => need(obj(x) && num(x.toe) && (x.w === null || REF.weapons[x.w])));
      nums(u, ["coh", "fuel", "sp"]); need((u.want == null || (obj(u.want) && Object.values(u.want).every(num))) && [undefined, true, false].includes(u.stage && u.stage.rommel) && (u.landed == null || int(u.landed)) && (u.trip == null || (obj(u.trip) && str(u.trip.from) && str(u.trip.to) && int(u.trip.need) && int(u.trip.done)))); need([u.school, u.cpaFor].every((x) => x == null || num(x)) && [u.camp, u.forId, u.commando, u.stage && u.stage.train].every((x) => x == null || str(x)) && [undefined, true].includes(u.up)); if (u.train != null) { nums(u.train, ["done", "need"]); need(u.train.ready == null || str(u.train.ready)); }
      need([u.max, u.morale, u.cpaSet].every((x) => x == null || num(x))); need(u.assigned == null || u.assigned === "" || !!(REF.units[u.assigned] || {}).hq); need(u.asRef == null || (Array.isArray(u.asRef) && u.asRef.every((x) => str(x) && REF.units[x])));
      nums(u.trucks, E.TRUCKS); nums(u.cargo, E.SUPPLIES); nums(u.stage, ["own", "enemy", "bp", "bpLight"]); need(obj(u.stage.cols) && obj(u.flags) && [undefined, "lift", "drop"].includes(u.stage.flown) && [u.dropped, u.short, u.dry, u.stage.lag, u.stage.cargoCap, u.stage.moveCp, u.stage.wateredTrucks, u.stage.waterPaid, u.stage.assaults, u.stage.probes, u.stage.towN].every((x) => x == null || num(x)) && [undefined, "I", "II"].includes(u.stage.reserve) && [undefined, "ship", "land"].includes(u.stage.aim) && [undefined, true, false, "next"].includes(u.stage.freed) && ["none", "I", "II", undefined].includes(u.flags.release) && (u.stage.legs == null || (Array.isArray(u.stage.legs) && u.stage.legs.every((g) => obj(g) && num(g.n) && num(g.cp)))) && (u.stage.seg == null || num(u.stage.seg)) && (u.stage.shot == null || (obj(u.stage.shot) && Object.values(u.stage.shot).every(num))));
    };
    const marks = (list) => { need(Array.isArray(list)); list.forEach((m) => { nums(m, ["id", "n", "gt", "ops"]); need(int(m.id) && str(m.what) && str(m.from) && str(m.hex) && SIDE[m.side] && (m.w == null || REF.weapons[m.w]) && (m.truck == null || E.TRUCKS.includes(m.truck)) && (m.code == null || REF.codes[m.code]) && ["", "cw", "de", "it", undefined].includes(m.nat) && [m.towed, m.tried, m.towBy].every((x) => x == null || str(x)) && (m.wait == null || (Array.isArray(m.wait) && m.wait.length === 2 && m.wait.every(int))) && (m.towCp == null || num(m.towCp))); need(!m.cargo || (obj(m.cargo) && Object.values(m.cargo).every(num))); }); };
    const texts = (o, keys) => keys.forEach((k) => need(o[k] == null || str(o[k]))), maybe = (o, keys) => keys.forEach((k) => need(o[k] == null || num(o[k])));
    const extra = (x) => {
      if (x.places != null) { need(obj(x.places)); Object.entries(x.places).forEach(([h, p]) => { need(E.validHex(h) && obj(p) && ["", "village", "bir", "oasis", undefined].includes(p.kind) && ["real", "none", "dummy", undefined].includes(p.dump) && ["ok", "depleted", "poisoned", undefined].includes(p.well) && ["", "pipe", "rail", undefined].includes(p.pipe) && ["", "none", "temp", "major", undefined].includes(p.repair) && (!p.feed || (str(p.feed) && E.validHex(p.feed)))); maybe(p, ["guards", "prisoners", "drawn"]); texts(p, ["tried", "blown", "walked", "drew"]); }); }
      if (x.supply != null) { const p = x.supply; need(obj(p)); maybe(p, ["week", "sets", "sent"]); texts(p, ["water", "hot", "prisoners"]); need(p.closed == null || (obj(p.closed) && Object.values(p.closed).every(str))); need(p.rail == null || (obj(p.rail) && str(p.rail.at))); }
      if (x.fresh != null) { need(obj(x.fresh)); Object.entries(x.fresh).forEach(([h, list]) => { need(E.validHex(h) && Array.isArray(list)); list.forEach((b) => { need(obj(b) && E.SUPPLIES.includes(b.s)); nums(b, ["n", "cp", "cap"]); }); }); }
    };
    // Checks whichever game-level fields are there: all of them for the game, a few for an undo entry.
    const stocks = (o, gone) => { need(obj(o)); Object.entries(o).forEach(([h, s]) => { need(E.validHex(h)); if (!(gone && s === null)) nums(s, E.SUPPLIES); }); };
    const kin = (units) => { for (const u of Object.values(units)) { const seen = new Set(); let x = u; while (x.parent) { need(units[x.parent] && !seen.has(x.id)); seen.add(x.id); x = units[x.parent]; } } };
    const TEST = {
      gt: (v) => int(v) && v >= 1 && v <= 111, ops: (v) => [1, 2, 3].includes(v), seq: int, name: str, side: (v) => str(v) && !!SIDE[v], note: str,
      weather: (v) => { wx(v); return true; }, markers: (v) => { marks(v); return true; },
      rulings: (v) => obj(v) && Object.values(v).every(str),
      notes: (v) => Array.isArray(v) && v.every((x) => obj(x) && int(x.id) && str(x.text) && x.text.length <= 300 && ((x.gt == null && x.ops == null) || (int(x.gt) && x.gt >= 1 && x.gt <= 111 && [1, 2, 3].includes(x.ops))) && (x.hex == null || E.validHex(x.hex))),
      routes: (v) => Array.isArray(v) && v.every((r) => obj(r) && str(r.name) && Array.isArray(r.steps) && r.steps.every((s) => obj(s) && num(s.n) && REF.terrain[s.terrain] && Array.isArray(s.sides) && s.sides.every((x) => REF.terrain[x]))),
      places: (v) => { extra({ places: v }); return true; }, supply: (v) => { extra({ supply: v }); return true; }, fresh: (v) => { extra({ fresh: v }); return true; }, replace: (v) => obj(v) && Array.isArray(v.plans) && v.plans.every((p) => obj(p) && ["id", "n", "gt", "at", "got", "lost"].every((k) => int(p[k])) && !!REF.production.items[p.item] && (p.alex == null || int(p.alex)) && (p.from == null || int(p.from)) && (p.city == null || str(p.city)))
        && obj(v.rolled) && obj(v.before) && Object.entries(v.before).every(([k, n]) => REF.production.items[k] && int(n)) && Array.isArray(v.extra) && v.extra.every(str) && (v.now == null || (obj(v.now) && str(v.now.at) && int(v.now.n))),
      sea: (v) => {
        const S = REF.sea, stock = (o) => nums(o, E.SUPPLIES), gt = (k) => /^\d+$/.test(k); need(obj(v) && [v.ports, v.box, v.turns, v.letters, v.sent, v.raids, v.ships].every(obj) && typeof v.open === "boolean" && int(v.rolled) && Array.isArray(v.convoys));
        Object.entries(v.ports).forEach(([k, p]) => { need(S.ports[k] && obj(p) && ["", "cw", "ax"].includes(p.held) && ["bomb", "block", "ship", "mines"].every((x) => int(p[x]) && p[x] >= 0)); texts(p, ["hitAt", "movedAt"]); need(p.workAt == null || (obj(p.workAt) && Object.values(p.workAt).every(str))); if (p.use != null) { need(str(p.use.at)); nums(p.use, ["in", "out", "spIn", "spOut", "cut", "zero"]); } });
        need(Object.keys(v.box).sort().join() === "Tripoli,Tunis"); Object.values(v.box).forEach(stock); Object.entries(v.turns).forEach(([k, t]) => { need(gt(k) && S.capacity[t && t.letter]); nums(t, ["die", "tons"]); }); need(Object.values(v.letters).every((x) => S.capacity[x]) && Object.values(v.sent).every(num) && Object.values(v.raids).every(num));
        v.convoys.forEach((c) => { nums(c, ["id", "gt", "lane", "ops", "fuel", "ammo", "stores"]); need(int(c.id) && int(c.gt) && int(c.ops) && E.laneOf(c.lane) && obj(c.rp) && Object.entries(c.rp).every(([k, n]) => gt(k) && int(n))); });
        Object.entries(v.ships).forEach(([k, x]) => { need(S.ships[k] && obj(x) && (S.ports[x.at] || x.at === "At sea") && (x.s === "" || E.SUPPLIES.includes(x.s))); nums(x, ["n"]); maybe(x, ["cp", "boxes"]); texts(x, ["on"]); }); return true;
      },
      works: (v) => {
        need(obj(v) && obj(v.hexes) && Array.isArray(v.jobs)); texts(v, ["piped"]);
        Object.entries(v.hexes).forEach(([k, w]) => { need(E.validHex(k) && obj(w) && [w.fort, w.top].every((x) => x == null || (int(x) && x >= 0 && x <= 3)) && [undefined, null, "", "real", "dummy", "enemy"].includes(w.mine) && [w.road, w.rail].every((x) => [undefined, null, "", "built", "cut"].includes(x)) && (w.hit == null || str(w.hit)) && [undefined, null, "", "made", "was"].includes(w.line)); [[w.air, ["strip", "airfield"]], [w.boat, ["alighting area", "basin"]]].forEach(([x, types]) => need(x == null || (obj(x) && types.includes(x.type) && int(x.level) && x.level >= 0 && x.level <= E.AIR_SIZE[x.type]))); });
        v.jobs.forEach((j) => { need(obj(j) && int(j.n) && Object.prototype.hasOwnProperty.call(E.KINDS, j.kind) && !!REF.building.jobs[j.id] && E.validHex(j.hex) && Array.isArray(j.hexes) && j.hexes.length > 0 && j.hexes.every((x) => str(x) && E.validHex(x)) && Array.isArray(j.crew) && j.crew.every(str) && int(j.need) && int(j.done) && j.need >= 1 && j.done >= 0 && [j.at, j.wet, j.from].every(str) && (j.off == null || str(j.off)) && [undefined, true, false].includes(j.fit) && (j.was == null || (obj(j.was) && str(j.was.at) && Array.isArray(j.was.ids) && j.was.ids.every(str)))); }); return true;
      },
      recon: (v) => {
        need(obj(v) && Array.isArray(v.seen) && Array.isArray(v.dummies)); const hexed = (x) => obj(x) && int(x.id) && str(x.name) && str(x.hex) && E.validHex(x.hex);
        need(v.seen.every((x) => hexed(x) && E.PATROL_TYPES.some((t) => t[0] === x.type) && typeof x.mot === "boolean" && (x.toe === null || num(x.toe)) && int(x.gt) && int(x.ops) && (x.ref == null || (str(x.ref) && Object.prototype.hasOwnProperty.call(REF.units, x.ref) && REF.units[x.ref].side !== g.side))) && v.dummies.every(hexed));
        need(v.sent == null || (obj(v.sent) && str(v.sent.at) && [v.sent.from, v.sent.to].every((o) => obj(o) && Object.entries(o).every(([k, n]) => E.validHex(k) && int(n))))); need(v.fights == null || (obj(v.fights) && str(v.fights.at) && [v.fights.own, v.fights.any, v.fights.all].every((x) => x == null || x === true))); return true;
      },
      air: (v) => {
        const M = E.MISSIONS, spot = (x) => str(x) && (E.validHex(x) || !!REF.air.off[x]), flag = (x) => x == null || typeof x === "boolean", stamp = (x) => x == null || (obj(x) && str(x.at) && int(x.n)), counts = (o) => obj(o) && Object.values(o).every(int), own = (o, k) => Object.prototype.hasOwnProperty.call(o, k), planes = (l) => Array.isArray(l) && l.every((y) => obj(y) && own(REF.air.planes, y.t) && int(y.row) && !!REF.air.planes[y.t].rows[y.row] && int(y.n) && spot(y.at));
        need(obj(v) && [v.sq, v.off, v.came, v.rolled, v.left].every(obj) && [v.out, v.pilots, v.lost].every(Array.isArray) && (v.begun == null || str(v.begun)));
        Object.entries(v.sq).forEach(([k, q]) => {
          need(/^s\d+$/.test(k) && obj(q) && q.id === k && str(q.name) && own(E.AIR_NAT, q.nat) && own(E.AIR_ROLES, q.role) && num(q.cpa) && spot(q.base) && [q.sgsu, q.dead, q.boat].every(flag) && obj(q.flags) && flag(q.flags.working) && Array.isArray(q.lots) && (q.cp == null || (obj(q.cp) && str(q.cp.at) && num(q.cp.n))) && stamp(q.gone) && (q.gone == null || q.gone.from == null || str(q.gone.from)));
          q.lots.forEach((l) => need(obj(l) && own(REF.air.planes, l.t) && int(l.n) && l.n > 0 && spot(l.at) && int(l.row || 0) && !!REF.air.planes[l.t].rows[l.row || 0] && [l.fuel, l.fit, l.gun, l.armed, l.met, l.back, l.jet, l.short].every(flag) && [undefined, "", "bomb", "torp", "mine"].includes(l.with) && [undefined, "t", "s"].includes(l.hurt) && [undefined, "", "bomb", "torp", "mine"].includes(l.load) && [l.out, l.wait, l.usedGt].every((x) => x == null || int(x)) && [l.used, l.tried, l.as, l.home, l.by, l.fresh, l.filled].every((x) => x == null || str(x)) && (l.out == null || v.out.some((o) => o.id === l.out))));
          need(q.duty == null || (obj(q.duty) && int(q.duty.gt) && ["", "t", "s"].includes(q.duty.kind))); need(q.crewed == null || (obj(q.crewed) && str(q.crewed.at) && Array.isArray(q.crewed.places) && q.crewed.places.every(str))); need(q.flew == null || (obj(q.flew) && int(q.flew.gt))); need(q.paid == null || (obj(q.paid) && (q.paid.gt == null || int(q.paid.gt)) && (q.paid.at == null || str(q.paid.at)))); need(q.served == null || (obj(q.served) && Object.values(q.served).every((x) => obj(x) && str(x.at) && [x.fuel, x.fit, x.load].every(int) && (x.armed == null || int(x.armed)) && Array.isArray(x.guns) && x.guns.every(str) && (x.rolled == null || (Array.isArray(x.rolled) && x.rolled.every(str))))));
        });
        need(v.out.every((o) => obj(o) && [o.id, o.gt, o.ops].every(int) && own(M, o.what) && (o.to === "Malta" || spot(o.to) || REF.sea.lanes.some((l) => `lane:${l.id}` === o.to)) && flag(o.night) && ["t", "s"].includes(o.kind) && [o.bomb, o.tac].every((x) => x == null || num(x)) && flag(o.flak) && flag(o.hit) && (o.sets == null || planes(o.sets)) && (o.haul == null || (Array.isArray(o.haul) && o.haul.every(str))) && (o.far == null || (obj(o.far) && Object.values(o.far).every(num))) && (o.fought == null || (Array.isArray(o.fought) && o.fought.every(str)))));
        need((v.bombed == null || (obj(v.bombed) && Object.entries(v.bombed).every(([k, x]) => E.validHex(k) && str(x)))) && (v.hold == null || (Array.isArray(v.hold) && v.hold.every((x) => obj(x) && int(x.id) && spot(x.to) && str(x.at) && (x.haul == null || (Array.isArray(x.haul) && x.haul.every(str))) && planes(x.sets)))) && (v.land == null || (Array.isArray(v.land) && v.land.every((x) => obj(x) && (E.validHex(x.to) || ["Tripoli", "Tunis"].includes(x.to)) && E.SUPPLIES.includes(x.s) && num(x.n) && x.n > 0))));
        need(v.shot == null || (Array.isArray(v.shot) && v.shot.every((x) => obj(x) && [x.id, x.o].every(int) && own(REF.air.planes, x.t) && !!REF.air.planes[x.t].rows[x.row || 0] && int(x.row || 0) && flag(x.ground) && str(x.sq) && spot(x.at) && ["t", "s"].includes(x.kind) && (x.as == null || str(x.as)) && (x.man == null || (obj(x.man) && int(x.man.id) && int(x.man.r) && own(E.AIR_NAT, x.man.nat) && str(x.man.sq) && [x.man.t, x.man.name].every((y) => y == null || str(y)))))));
        need(v.pilots.every((p) => obj(p) && int(p.id) && int(p.r) && own(E.AIR_NAT, p.nat) && str(p.sq) && (p.sq === "" || own(v.sq, p.sq)) && flag(p.back) && [p.ready, p.out].every((x) => x == null || int(x)) && (p.kills == null || int(p.kills)) && (p.t == null || p.t === "" || own(REF.air.planes, p.t)) && [p.name, p.used].every((x) => x == null || str(x))));
        need(v.lost.every((x) => obj(x) && str(x.name) && own(E.AIR_NAT, x.nat) && int(x.gt)) && counts(v.off) && Object.keys(v.off).every((k) => own(REF.air.off, k)) && Object.values(v.came).every((c) => obj(c) && counts(c.by) && int(c.malta)) && counts(v.rolled) && counts(v.left));
        need(v.seen == null || (obj(v.seen) && (v.seen.bombed == null || (Array.isArray(v.seen.bombed) && v.seen.bombed.every(str))) && int(v.seen.gt) && obj(v.seen.lanes) && Object.entries(v.seen.lanes).every(([k, x]) => REF.sea.lanes.some((l) => String(l.id) === k) && ["missed", "none", ...Object.keys(E.CONVOY_SIZES)].includes(x)))); need(Object.values(v.sq).every((q) => flag(q.raid)));
        if (v.malta != null) { const m = v.malta, x = m && m.now, lv = (k) => E.RAID_LEVELS.includes(k), man = (y) => obj(y) && int(y.id) && int(y.r) && own(E.AIR_NAT, y.nat) && str(y.sq) && [y.t, y.name].every((z) => z == null || str(z));
          need(obj(m) && (m.scn === "" || REF.air.malta.uses.some((y) => y.id === m.scn)) && counts(m.aa) && Object.keys(m.aa).every((k) => E.MALTA.includes(k)) && counts(m.used) && Object.keys(m.used).every(lv) && (m.sent == null || int(m.sent)) && (m.built == null || (obj(m.built) && int(m.built.gt) && Array.isArray(m.built.done) && m.built.done.every(str))));
          need(x == null || (obj(x) && int(x.gt) && lv(x.level) && int(x.dice) && (x.got == null || (Array.isArray(x.got) && x.got.length === 2 && x.got.every(int))) && [x.done, x.off].every(flag) && obj(x.types) && Object.entries(x.types).every(([t, c]) => own(REF.air.planes, t) && obj(c) && [c.n, c.inp, c.extra, c.S, c.A, c.G].every(int)) && counts(x.lost) && Object.keys(x.lost).every((t) => own(REF.air.planes, t)) && Array.isArray(x.gone) && x.gone.every((y) => obj(y) && str(y.sq) && int(y.o) && obj(y.l) && own(REF.air.planes, y.l.t) && !!REF.air.planes[y.l.t].rows[y.l.row || 0] && spot(y.l.at) && (y.man == null || man(y.man))))); }
        need((v.dust == null || (obj(v.dust) && str(v.dust.at) && Array.isArray(v.dust.hexes) && v.dust.hexes.every(str))) && (v.crete == null || (obj(v.crete) && int(v.crete.from) && Array.isArray(v.crete.used) && v.crete.used.every(str)))); return true;
      },
      fleet: (v) => {
        const spots = ["Alexandria", "Valetta", "to:Alexandria", "to:Valetta"], n0 = (x) => int(x) && x >= 0;
        need(obj(v) && ["", "60", "61", "62", "63", "camp", "other"].includes(v.grp) && obj(v.ships) && (v.from == null || int(v.from)) && (v.raid == null || (obj(v.raid) && (v.raid.at == null || n0(v.raid.at)) && (v.raid.done == null || str(v.raid.done)))));
        Object.entries(v.ships).forEach(([k, x]) => need(E.FLEET.includes(k) && obj(x) && (spots.includes(x.at) || (str(x.at) && E.validHex(x.at))) && [x.hit, x.sea, x.owe, x.alx, x.fix].every(n0) && x.hit <= REF.fleet.ships[k].gun && [undefined, true, false].includes(x.held) && [x.set, x.fired, x.hurt].every((y) => y == null || str(y)))); return true;
      },
      rail: (v) => { const hexes = (l) => Array.isArray(l) && l.every((h) => str(h) && E.validHex(h)); return obj(v) && Array.isArray(v.line) && v.line.every(hexes) && hexes(v.foe); },
      gone: (v) => {
        const strs = (l) => Array.isArray(l) && l.every(str); need(obj(v) && obj(v.picks) && Object.values(v.picks).every(strs) && strs(v.skip) && strs(v.trucks) && Array.isArray(v.list) && Array.isArray(v.vol));
        v.list.forEach((x) => { need(obj(x) && [x.n, x.gt, x.ops].every(int) && (x.key == null || str(x.key)) && (x.due == null || str(x.due)) && [x.lost, x.vol].every((y) => y == null || y === true) && obj(x.units)); Object.entries(x.units).forEach(([k, u]) => unit(k, u)); kin(x.units); });
        return v.vol.every((x) => obj(x) && /^u\d+$/.test(x.id) && str(x.name) && int(x.gt) && (x.back == null || int(x.back)));
      },
      score: (v) => obj(v) && obj(v.hold) && Object.entries(v.hold).every(([k, w]) => ["", ...REF.scenarios.map((x) => x.id)].some((id) => E.scorePlaces(id).includes(k)) && ["", "cw", "ax"].includes(w)) && (v.toe == null || (obj(v.toe) && Object.entries(v.toe).every(([k, n]) => ["cw", "ax"].includes(k) && (n == null || num(n))))) && obj(v.rp) && Object.entries(v.rp).every(([k, n]) => ["cw", "ax"].includes(k) && (n == null || num(n))) && (v.vol == null || num(v.vol)),
      rommel: (v) => obj(v) && str(v.hex) && E.validHex(v.hex) && str(v.at) && num(v.cp), scenario: (v) => REF.scenarios.some((x) => x.id === v),
      raids: (v) => obj(v) && Array.isArray(v.list) && v.list.every((r) => obj(r) && E.RAID_TEAMS[g.side].includes(r.name) && (r.hex === "" || (str(r.hex) && E.validHex(r.hex))) && [r.cp, r.fed, r.water, r.lost].every((x) => x == null || num(x)) && (r.at == null || str(r.at)) && (r.did == null || (obj(r.did) && Object.values(r.did).every(str))) && (r.with == null || str(r.with))) && [v.rommel, v.sas, v.hurt].every((x) => x == null || num(x)) && [undefined, true, false].includes(v.noRommel),
      setup: (v) => {
        const strs = (l) => Array.isArray(l) && l.every(str), n0 = (o, keys) => keys.every((k) => int(o[k]) && o[k] >= 0); need(obj(v) && strs(v.land) && strs(v.did) && obj(v.trucks) && obj(v.dumps));
        return Object.values(v.trucks).every((l) => Array.isArray(l) && l.every((x) => obj(x) && str(x.at) && obj(x.n) && n0(x.n, E.TRUCKS))) && Object.values(v.dumps).every((l) => Array.isArray(l) && l.every((x) => obj(x) && str(x.hex) && E.validHex(x.hex) && n0(x, E.SUPPLIES) && [undefined, true].includes(x.dummy) && [undefined, true].includes(x.have)));
      },
      pilot: (v) => { const strs = (l) => Array.isArray(l) && l.every(str); return obj(v) && strs(v.did) && strs(v.met) && strs(v.shuttle) && [v.at, v.goal, v.tunis].every(str) && [v.route, v.ships, v.boxed, v.forts].every(obj) && Object.values(v.route).every((h) => str(h) && E.validHex(h)) && Object.values(v.forts).every((x) => int(x) && x >= 0 && x <= 3)
        && (v.teach == null || (obj(v.teach) && Object.values(v.teach).every(str))) && (v.now == null || (obj(v.now) && str(v.now.at) && strs(v.now.hold) && (v.now.free == null || strs(v.now.free)) && (v.now.said == null || (obj(v.now.said) && Object.values(v.now.said).every((x) => obj(x) || Array.isArray(x) || str(x) || num(x))))))
        && (v.fight == null || (obj(v.fight) && str(v.fight.key) && ["start", "leave", "armor", "assault", "result"].includes(v.fight.at) && E.validHex(v.fight.T) && [v.fight.from, v.fight.ids, v.fight.told].every(strs) && v.fight.from.every(E.validHex) && typeof v.fight.tanks === "boolean" && (v.fight.v3 == null ? v.fight.at !== "result" : obj(v.fight.v3) && Object.values(v.fight.v3).every((x) => x === null || num(x) || str(x))))); },
      mend: (v) => obj(v) && str(v.at) && Array.isArray(v.keys) && v.keys.every(str),
    };
    if (g && g.guide != null) need(obj(g.guide) && (g.guide.done == null || (Array.isArray(g.guide.done) && g.guide.done.every(str))) && (g.guide.dice == null || (obj(g.guide.dice) && Object.values(g.guide.dice).every((d) => d === "" || (int(d) && d >= 1 && d <= 6)))));
    const OPTIONAL = ["note", "places", "supply", "fresh", "mend", "replace", "sea", "works", "recon", "air", "fleet", "rail", "gone", "score", "rommel", "scenario", "setup", "raids", "notes", "pilot"];
    need(obj(g) && g.format === 1 && obj(g.units) && Array.isArray(g.log));
    for (const k of Object.keys(TEST)) need(g[k] == null ? OPTIONAL.includes(k) : TEST[k](g[k]));
    Object.entries(g.units).forEach(([k, u]) => unit(k, u)); kin(g.units); stocks(g.stocks);
    g.log.forEach((e, i) => {
      need(obj(e) && num(e.gt) && num(e.ops) && str(e.title) && Array.isArray(e.lines) && e.lines.every(str)); if (e.undo === null) return need(!i || g.log[i - 1].undo === null);        // too old to undo
      need(obj(e.undo) && obj(e.undo.units) && obj(e.undo.fields)); stocks(e.undo.stocks, true);
      Object.entries(e.undo.units).forEach(([k, u]) => { need(/^u\d+$/.test(k)); if (u !== null) unit(k, u); });
      Object.entries(e.undo.fields).forEach(([k, v]) => need(Object.prototype.hasOwnProperty.call(TEST, k) && (v === null ? OPTIONAL.includes(k) : TEST[k](v))));
    });
    // Undo must lead only to games whose attachments make sense.
    const back = { ...g.units };
    for (const e of [...g.log].reverse()) { if (!e.undo) break; for (const [k, u] of Object.entries(e.undo.units)) { if (u === null) delete back[k]; else back[k] = u; } kin(back); }
    for (const r of E.RULINGS) if (!r.options.some((o) => o[0] === g.rulings[r.key])) g.rulings[r.key] = r.options[0][0];
  }
  function importFile() {
    const i = document.createElement("input"); i.type = "file"; i.accept = ".json,application/json";
    i.onchange = async () => {
      let g;
      try { g = JSON.parse(await i.files[0].text()); checkGame(g); } catch { return toast("That file is not a saved game from this app."); }
      g.id = `g${Date.now().toString(36)}`; games.push(g); openGame(g); save();
    };
    i.click();
  }
  const moveTree = E.standAt;
  /** Do what the engine allows and say why when it does not. */
  let forced = "";                                                          // an attachment over the limits, asked for once
  function army(a) { const bad = a.issues.find((i) => i.level === "stop") || a.issues.find((i) => i.level === "illegal"); if (bad) { toast(bad.text); return false; } setGame(E.enact(game, a)); return true; }

  const ACT = {
    ...supplyUI.act, ...fightUI.act, ...turnUI.act, ...pilotUI.act, ...vassalUI.act, ...repairUI.act, ...replaceUI.act, ...portUI.act, ...buildUI.act, ...setupUI.act, ...patrolUI.act, ...airUI.act, ...campaignUI.act, ...armyUI.act, ...mapUI.act, ...chartsUI.act, ...sheetUI.act, seen: () => { const hexes = [...new Set(E.recon(game).seen.map((x) => E.map.onSheet(x.hex)))], had = trip.avoid.split(/[,;]+/).map((x) => x.trim()).filter(Boolean); trip.avoid = [...new Set([...had, ...hexes])].join(", "); render(); }, way: findWay, settle: () => { const l = unsettled(); edit(`House rules settled: ${l.map((r) => r.title).join("; ")}`, (n) => { for (const r of l) n.rulings[r.key] = r.options[0][0]; }); }, go, "army-table": (x) => { table = x === "1"; render(); },
    new: newDialog, import: importFile, add: (id) => addDialog(id ? E.arriving(game, id) : null), weather: weatherDialog,
    open: async (id) => { const mine = games.find((g) => g.id === id); if (!saveError) await reload(); openGame(games.find((g) => g.id === id) || mine); },
    export: async (id) => { const mine = games.find((g) => g.id === id); if (!saveError) await reload(); download(games.find((g) => g.id === id) || mine); },
    delete: (id) => confirmBox("Delete this game?", "It is removed from this browser with its earlier copies and cannot be brought back. Export it first if you may want it.", "Delete", async () => { await CNAStore.remove(id); try { await CNAStore.dropSnaps(id); localStorage.removeItem(`cna-export:${id}`); } catch { /* copies are extra */ } games = games.filter((g) => g.id !== id); render(); }),
    home: async () => { await queue; games = games.map((g) => (g.id === game.id && !conflict ? game : g)); if (!saveError) await reload(); game = null; render(); },
    tab: (id) => { tab = id; render(); },
    undo: () => { rolls = {}; toast(`Undone: ${game.log[game.log.length - 1].title}`); setGame(E.undo(game)); },
    end: endDialog, copies: copiesDialog,
    "step-add": () => { const last = plan.steps[plan.steps.length - 1]; plan.steps.push({ ...E.newStep(), ...(last ? { path: last.path } : {}) }); rolls = {}; render(); },
    "step-del": (i) => { plan.steps.splice(+i, 1); if (!plan.steps.length) plan.steps.push(E.newStep()); rolls = {}; render(); },
    "plan-clear": () => { plan = E.newPlan(plan.ids); rolls = {}; render(); },
    "route-last": () => { Object.assign(plan, E.clone(lastRoute)); rolls = {}; render(); toast("Check enemy Zones of Control and mines again."); },
    "route-back": () => { const r = E.wayBack({ steps: plan.steps, startTerrain: plan.startTerrain, start: (lastRoute && JSON.stringify(lastRoute.steps) === JSON.stringify(plan.steps) ? lastStart : "") || (E.planMove(game, plan) || {}).start || "" }); plan.steps = r.steps; plan.startTerrain = r.startTerrain; rolls = {}; render(); toast(r.turned.length ? "Turned round. Slopes and escarpments now run the other way: check them." : "Turned round. Check enemy Zones of Control and mines again."); },
    "route-save": () => { dialog(`<h2>Save this route</h2><label class="f">Name<input id="rn" autofocus placeholder="Matruh to Sidi Barrani by road"></label><div class="row end" style="margin-top:1rem"><button data-close>Cancel</button><button class="main" id="rok">Save</button></div>`); $("#rok").onclick = () => { const name = $("#rn").value.trim(); if (!name) return toast("Give the route a name."); closeDialog(); edit(`Saved route: ${name}`, (n) => { n.routes.push({ name, startTerrain: plan.startTerrain, steps: plan.steps.map((s) => ({ ...s, zoc: false, friend: false, cleared: false, onRoad: 0, open: false })) }); }); }; },
    "route-use": () => { const r = game.routes[+$("#route").value]; plan.steps = E.clone(r.steps); plan.startTerrain = r.startTerrain; rolls = {}; render(); },
    "route-del": () => { const i = +$("#route").value; edit(`Removed route: ${game.routes[i].name}`, (n) => { n.routes.splice(i, 1); }); },
    compare: () => { optionA = { plan: E.clone(plan) }; toast("Kept as option A. Now change the plan."); render(); },
    swap: () => { const b = { plan: E.clone(plan) }; plan = E.clone(optionA.plan); optionA = b; rolls = {}; render(); },
    uncompare: () => { optionA = null; render(); },
    roll: (k) => { rolls[k] = roll2(); render(); },
    commit: () => {
      try {
        const next = E.commitMove(game, plan, rolls), entry = next.log[next.log.length - 1];
        const was = E.planMove(game, plan); lastStart = (was && was.start) || ""; lastRoute = { startTerrain: plan.startTerrain, steps: plan.steps.map((s) => ({ ...s, zoc: false, friend: false, cleared: false, onRoad: 0, open: false })) };
        plan = E.newPlan(plan.ids); rolls = {}; optionA = null; setGame(next);
        const lost = entry.lines.filter((l) => /^(Breakdown,|Left with)/.test(l)).map((l) => l.replace(/^Breakdown, /, "")).join(". "); toast(lost || `Moved. ${entry.title}`);
      } catch (e) { toast(e.message); }
    },
    train: () => { const r = REF.units[game.units[picked].ref]; edit(`${r.name} is trained`, (n) => { const u = n.units[picked], c = REF.codes[r.trainedCode]; Object.assign(u, { code: r.trainedCode, cls: c.cls, mob: c.mob, max: r.trainedMax, morale: r.morale, school: 0 }); }, ["Set its TOE points if they change"]); },
    pick: (id) => { picked = id; render(); },
    "remove-unit": () => { const ids = E.membersOf(game, picked).map((u) => u.id), name = game.units[picked].name; confirmBox(`Remove ${name}?`, ids.length > 1 ? `${ids.length - 1} attached units go with it. Undo brings them back.` : "Undo brings it back.", "Remove", () => edit(`Removed ${name}`, (n) => { E.forget(n, ids.map((i) => n.units[i])); ids.forEach((i) => delete n.units[i]); })); },
    "group-add": () => { const w = $("#weapon").value || null; edit(`${game.units[picked].name}: added ${w ? REF.weapons[w].name : "own points"}`, (n) => { n.units[picked].groups.push({ w, toe: 1 }); }); },
    "group-del": (i) => edit(`${game.units[picked].name}: removed a TOE type`, (n) => { n.units[picked].groups.splice(+i, 1); }),
    fill: () => { const u = game.units[picked], h = E.normHex(u.hex), x = Math.min(Math.max(0, E.tankCapacity(u, game.rulings) - u.fuel), E.have(game, h, "fuel")); if (x <= 0) return toast("The tanks are full, or there is no fuel in this hex."); edit(`${u.name}: took ${f(x)} fuel at ${h}`, (n) => { E.takeStock(n, h, "fuel", x); n.units[picked].fuel += x; }); },
    spend: () => { const [label, usual, half] = SPEND[+$("#cpwhat").value], typed = $("#cpn").value, cp = typed === "" ? usual : +typed; if (!(cp > 0)) return toast("Enter the CP spent."); setGame(E.spendCp(game, [picked], cp, half, label.replace(/, (our|enemy's) half$/, "").toLowerCase())); $("#cpn").value = ""; $("#cpwhat").value = "0"; },
    attach: () => {
      const o = { id: picked, hq: $("#hq").value, pay: $("#charge").checked }, key = `${picked} ${o.hq}`, a = E.attach(game, o), b = E.attach(game, { ...o, force: true });
      if (!a.legal && b.legal && forced !== key) { forced = key; return toast(`${a.issues.find((i) => i.level === "illegal").text} Press Attach again to do it anyway.`); } forced = ""; if (army(a.legal ? a : b)) $("#charge").checked = true;
    },
    assign: () => {
      const key = `assign ${picked}`, a = E.assignUnit(game, { id: picked }), b = E.assignUnit(game, { id: picked, force: true });
      if (!a.legal && b.legal && forced !== key) { forced = key; return toast(`${a.issues.find((i) => i.level === "illegal").text} Press again if it is such a shift.`); } forced = ""; army(a.legal ? a : b);
    },
    detach: () => { if (army(E.detach(game, { id: picked, pay: $("#charge").checked }))) $("#charge").checked = true; },
    "hq-swap": () => { const to = $("#hqto").value; if (!to) return toast("Choose the new headquarters."); const a = E.exchangeHq(game, { from: picked, to }); if (army(a)) { const u = Object.values(game.units).find((x) => x.ref === to || x.id === to); if (u) picked = u.id; render(); } },
    "kg-form": () => { const [nat, name] = $("#kg").value.split("|"); army(E.formGroup(game, { id: picked, nat, name })); },
    "hq-end": () => { const a = E.disband(game, picked); const no = a.issues.find((i) => ["stop", "illegal"].includes(i.level)); if (no) return toast(no.text); confirmBox(`Disband ${game.units[picked].name}?`, "Its units stay where they are. Undo brings it back.", "Disband", () => { if (army(a)) { picked = null; render(); } }); },
    "stock-add": () => { const h = E.normHex($("#newhex").value); if (!E.validHex(h)) return toast("Hex numbers are a map letter A to E and four digits, such as C4807."); if (game.stocks[h]) return toast(`${h} is already listed.`); edit(`Supply hex ${h} added`, (n) => { n.stocks[h] = E.noStock(); }); supplyUI.show(h); $("#newhex").value = ""; },
    "marker-del": (id) => edit(`Removed: ${f(game.markers.find((m) => m.id === +id).n)} ${game.markers.find((m) => m.id === +id).what}`, (n) => { n.markers = n.markers.filter((m) => m.id !== +id); }),
  };
  document.addEventListener("click", (e) => {
    const sum = e.target.closest("summary"), box = sum && sum.parentElement;
    if (box) { const d = box.dataset, on = !box.open; if (d.more != null && plan.steps[+d.more]) plan.steps[+d.more].open = on; if (d.keep) { if (on) openSet.add(d.keep); else openSet.delete(d.keep); } }
    const b = e.target.closest("[data-act]"); if (b && !b.disabled) ACT[b.dataset.act](b.dataset.id); });
  document.addEventListener("toggle", (e) => { const d = e.target.dataset || {}; if (d.more != null && plan.steps[+d.more]) plan.steps[+d.more].open = e.target.open; if (d.keep) { if (e.target.open) openSet.add(d.keep); else openSet.delete(d.keep); } }, true);

  const numeric = (el) => Math.max(el.min === "" ? -Infinity : +el.min, Math.min(el.max === "" ? Infinity : +el.max, Number(el.value) || 0));
  const whole = (el) => (el.dataset.field === "n" || /^(groups|trucks)\./.test(el.dataset.u || "") ? Math.round(numeric(el)) : numeric(el));
  function readPlan(el) {
    const d = el.dataset;
    if (d.plan) plan[d.plan] = el.type === "checkbox" ? el.checked : el.type === "number" ? numeric(el) : el.value;
    else if (d.side) { const s = plan.steps[+d.step]; s.sides = el.checked ? [...s.sides, d.side] : s.sides.filter((x) => x !== d.side); }
    else if (d.field) plan.steps[+d.step][d.field] = el.type === "checkbox" ? el.checked : el.type === "number" ? whole(el) : d.field === "hex" ? E.normHex(el.value) : el.value;
    else return false;
    if (d.plan !== "override") rolls = {};
    return true;
  }
  document.addEventListener("input", (e) => {
    if (!game) return; const el = e.target;
    if (el.dataset.roll != null) { rolls[el.dataset.roll] = +el.value; return; }
    if ((el.type === "number" || el.type === "text") && el.value !== "" && readPlan(el)) refreshResult();
  });
  document.addEventListener("change", (e) => {
    if (!game) return; const el = e.target, d = el.dataset;
    if (el.tagName === "SELECT") { held = false; list = null; }                             // its popup can swallow the release
    if (d.mover) { plan.ids = el.checked ? [...plan.ids, d.mover] : plan.ids.filter((x) => x !== d.mover); startOn(); rolls = {}; render(); }
    else if (d.trip) { trip[d.trip] = el.value; }
    else if (d.roll != null) { /* handled while typing */ }
    else if (readPlan(el)) { if (d.field === "hex") fillStep(+d.step); later(); }                            // after focus has moved on
    else if (d.logq != null) { logq = el.value; later(); }
    else if (d.rule) edit(`House rule: ${E.RULINGS.find((r) => r.key === d.rule).title}`, (n) => { n.rulings[d.rule] = el.value; });
    else if (supplyUI.change(el) || fightUI.change(el) || turnUI.change(el) || pilotUI.change(el) || vassalUI.change(el) || repairUI.change(el) || replaceUI.change(el) || portUI.change(el) || buildUI.change(el) || setupUI.change(el) || patrolUI.change(el) || airUI.change(el) || campaignUI.change(el) || armyUI.change(el) || mapUI.change(el)) { /* done */ }
    else if (d.stock) { const v = numeric(el); edit(`${cap(d.s)} at ${d.stock}: ${f((game.stocks[d.stock] || {})[d.s] || 0)} to ${f(v)}`, (n) => { n.stocks[d.stock] = n.stocks[d.stock] || { ammo: 0, fuel: 0, stores: 0, water: 0 }; n.stocks[d.stock][d.s] = v; }); }
    else if (d.u) editUnit(el);
  });
  const LABEL = { coh: "Cohesion", cpaSet: "CPA by hand", sp: "Stacking Points", mob: "movement type", hex: "hex", fuel: "fuel in tanks", toe: "TOE points", own: "CP in our half", enemy: "CP in the enemy's half", bp: "Breakdown Points", release: "Reserve release", noWater: "without water", halfRations: "half rations", noPasta: "no Pasta Point", pinned: "pinned", short: "turns without stores", dry: "stages without water", working: "building or training", rail: "moved by rail", carry: "trucks carry its battalions" };
  function editUnit(el) {
    const path = el.dataset.u.split("."), last = path[path.length - 1], u = game.units[picked];
    let v = el.type === "checkbox" ? el.checked : el.type === "number" ? (el.value === "" && last === "cpaSet" ? null : whole(el)) : el.value;
    if (last === "hex") { v = E.normHex(v); if (v && !E.validHex(v)) { toast("Hex numbers are a map letter A to E and four digits, such as C4807."); return later(); } }
    const old = path.reduce((o, k) => o[k], u), show = (x) => (x === true ? "yes" : x === false ? "no" : typeof x === "number" ? f(x) : x || "none");
    if (old === v || (old === undefined && v === false)) return later();
    edit(`${u.name}: ${LABEL[last] || last} ${show(old)} to ${show(v)}`, (n) => {
      if (last === "hex") return moveTree(n, u.id, v);
      const t = path.slice(0, -1).reduce((o, k) => o[k], n.units[u.id]); t[last] = v;
      if (path[0] === "stage") { const s = n.units[u.id].stage; s.rode = Math.min(s.rode || 0, s.own); s.rodeEnemy = Math.min(s.rodeEnemy || 0, s.enemy); if (s.moveCp) s.moveCp = Math.min(s.moveCp, s.own + s.enemy); if (s.legs) s.legs.forEach((g) => { g.cp = Math.min(g.cp, s.own + s.enemy); }); }
      if (path.join(".") === "stage.bp") n.units[u.id].stage.bpLight = v;
      if (path[0] === "trucks") n.units[u.id].stage.wateredTrucks = Math.min(n.units[u.id].stage.wateredTrucks || 0, E.truckTotal(n.units[u.id]));
    });
  }

  CNAStore.list().then((g) => { games = g; note(); render(); }, () => { render(); toast("This browser is not letting the app save. Use Export to keep a game."); });
})();
