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
  const TABS = [["plan", "Plan a move"], ["forces", "Forces"], ["supply", "Supplies"], ["log", "Log"], ["rules", "House rules"]];

  let games = [], game = null, tab = "plan", plan = E.newPlan([]), rolls = {}, optionA = null, picked = null, saveError = false, conflict = false;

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
  function setGame(g) { g.rev = (game.rev || 0) + 1; game = g; rolls = {}; save(); later(); }
  const edit = (title, change, lines = []) => setGame(E.commit(game, title, lines, change));
  function openGame(g) { game = g; conflict = false; plan = E.newPlan([]); rolls = {}; optionA = null; picked = null; tab = Object.keys(g.units).length ? "plan" : "forces"; render(); }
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
    const a = document.activeElement, d = (a && a.dataset) || {}, y = window.scrollY, box = $("#result"), top = box ? box.scrollTop : 0;
    const key = d.k ? `[data-k="${CSS.escape(d.k)}"]` : d.act ? `[data-act="${d.act}"]${d.id ? `[data-id="${CSS.escape(d.id)}"]` : ""}` : null;
    const page = game ? [game.id, tab, picked].join("|") : "", kept = page === shown ? [...document.querySelectorAll("[data-hold]")].map((x) => [x.id, x.type === "checkbox" ? x.checked : x.value]) : []; shown = page;
    $("#app").innerHTML = game ? shell() : home();
    for (const [id, v] of kept) { const x = $(`#${id}`); if (!x) continue; if (x.type === "checkbox") x.checked = v; else if (x.tagName !== "SELECT" || [...x.options].some((o) => o.value === v)) x.value = v; }
    document.title = game ? `${game.name}: Campaign Staff` : "Campaign Staff";
    if (key) { let el = $(key); if (!el || el.disabled) el = $("nav [aria-current]"); if (el) { el.focus({ preventScroll: true }); if (el.type === "number" || el.type === "text") el.select(); } }
    if ($("#result")) $("#result").scrollTop = top;
    window.scrollTo(0, y);
  }

  function home() {
    return `<div class="home"><h1>Campaign Staff</h1>
      <p>Bookkeeping and planning for a game of The Campaign for North Africa. Say where a stack is going and see what it takes: Capability Points, fuel, water and the odds of breakdown. You need the game itself; there is no map here.</p>
      <div class="row"><button class="main" data-act="new">New game</button><button data-act="import">Import a saved file</button></div>
      <h2 style="margin-top:2rem">Saved games</h2>
      ${games.length ? games.map((g) => `<div class="game"><div class="grow"><b>${esc(g.name)}</b><br><span class="soft small">${SIDE[g.side]}, ${esc(E.dateOf(g.gt))} (GT ${g.gt}), Operations Stage ${g.ops}. ${Object.keys(g.units).length} units.</span></div>
        <button class="main" data-act="open" data-id="${esc(g.id)}">Open</button><button data-act="export" data-id="${esc(g.id)}">Export</button><button class="danger" data-act="delete" data-id="${esc(g.id)}">Delete</button></div>`).join("") : `<p class="empty">None yet. Games are saved in this browser. Export one to move it or back it up.</p>`}</div>`;
  }

  function shell() {
    const w = game.weather;
    return `<header class="top"><div><h1>${esc(game.name)}</h1><span class="soft small">${SIDE[game.side]}</span></div>
      <div class="date"><b>${esc(E.dateOf(game.gt))}</b><br><span class="soft small">Game-Turn ${game.gt}, Operations Stage ${game.ops}</span></div>
      <button data-act="weather" data-k="weather">Weather: ${esc(WEATHER.find((x) => x[0] === w.kind)[1])}${w.maps.length ? ` on ${w.maps.join(", ")}` : ""}${w.set ? "" : " (not rolled)"}</button>
      <div class="grow"></div>
      <div class="row"><button data-act="undo" ${game.log.length ? `title="${esc(game.log[game.log.length - 1].title)}"` : "disabled"}>Undo</button><button data-act="end">End Operations Stage</button><button data-act="home">All games</button></div></header>
      <nav>${TABS.map(([k, t]) => `<button data-act="tab" data-id="${k}"${tab === k ? ' aria-current="page"' : ""}>${t}</button>`).join("")}</nav>
      <main>${{ plan: planTab, forces: forcesTab, supply: supplyTab, log: logTab, rules: rulesTab }[tab]()}</main>`;
  }

  /* ---------- unit lists ---------- */
  function byHex() {
    const map = new Map();
    for (const u of Object.values(game.units)) if (!u.parent) { const h = E.normHex(u.hex) || ""; if (!map.has(h)) map.set(h, []); map.get(h).push(u); }
    return [...map].sort(([a], [b]) => (a === "" ? 1 : b === "" ? -1 : a.localeCompare(b)));
  }
  const place = (h) => { const p = REF.places.find((x) => x.hexes.includes(h)); return p ? p.name : ""; };
  function unitTree(line) {
    const branch = (u) => { const kids = E.childrenOf(game, u.id); return `<li>${line(u)}${kids.length ? `<ul>${kids.map(branch).join("")}</ul>` : ""}</li>`; };
    return byHex().map(([h, us]) => `<div class="hexhead"><span>${h ? esc(h) : "Not placed"} <span class="soft">${esc(place(h))}</span></span><span class="soft" title="Stacking Points">${f(us.reduce((t, u) => t + E.spOf(game, u), 0))} SP</span></div><ul class="units">${us.map(branch).join("")}</ul>`).join("");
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
      <h3>Hexes, in order</h3><p class="soft small">One line can cover several hexes of the same kind. Read the terrain from your map.</p>
      ${plan.steps.map((s, i) => stepRow(s, i, r && r.steps.length === plan.steps.length ? r.steps[i] : null)).join("")}
      <div class="row" style="margin-top:.6rem"><button data-act="step-add" data-k="stepadd">Add hexes</button><button data-act="route-save">Save this route</button><button data-act="plan-clear">Clear</button></div>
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
          ${check(`${d} ${k("zoc")}`, s.zoc, "Enemy Zone of Control")}${check(`${d} ${k("friend")}`, s.friend, "Friendly combat unit there")}</div></details></div>`;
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
    return `${due.length ? `<p class="small">Roll two dice for each group, larger die first, or let the app roll.</p>${due.map((g) => `<div class="row" style="margin-bottom:.35rem"><span class="grow">${esc(g.label)}</span><input type="number" min="11" max="66" data-roll="${esc(g.key)}" data-k="r${esc(g.key)}" aria-label="Roll for ${esc(g.label)}" value="${rolls[g.key] || ""}"><button data-act="roll" data-id="${esc(g.key)}">Roll</button></div>`).join("")}` : ""}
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
    return `<div class="cols forces"><section class="panel"><div class="row"><h2 class="grow" style="margin:0">Units</h2><button class="main" data-act="add">Add units</button></div>
      ${Object.keys(game.units).length ? unitTree((u) => `<button class="unit${picked === u.id ? " on" : ""}" data-act="pick" data-id="${u.id}" data-k="p${u.id}"><span class="name">${esc(u.name)}</span>${cohText(u)}${cpText(u)}</button>`) : `<p class="empty">Add units one at a time, or a whole formation with its headquarters.</p>`}</section>
      <section class="panel">${picked ? unitPage(game.units[picked]) : `<p class="empty">Choose a unit to see and change its details.</p>`}</section></div>`;
  }
  const inp = (path, v, o = "") => `<input type="number" data-u="${path}" data-k="u${path}" value="${v == null ? "" : esc(v)}" ${o}>`;
  function unitPage(u) {
    const here = E.inPlace(game, u.id), p = here.find((x) => x.u.id === u.id).p, slow = lowest(here), ref = REF.units[u.ref], m = p.motorizing, hqs = Object.values(game.units).filter((h) => h.hq && h.id !== u.id && E.normHex(E.topOf(game, h).hex) === E.normHex(E.topOf(game, u).hex) && !E.membersOf(game, u.id).some((x) => x.id === h.id));
    const code = u.code ? REF.codes[u.code] : null, parent = u.parent && game.units[u.parent];
    return `<div class="row"><h2 class="grow" style="margin:0">${esc(u.name)}</h2><button class="danger" data-act="remove-unit">Remove</button></div>
      <p class="soft small">${esc(ref ? `${ref.nat}, ${ref.sheet}.` : "")} ${esc(code ? code.type : "No printed unit code")}. Morale ${ref && ref.moraleUntrained != null && ref.moraleUntrained !== ref.morale ? `${f(u.morale)} when trained, ${f(ref.moraleUntrained)} on arrival` : f(u.morale)}.</p>
      ${ref && ref.trainedCode && u.code !== ref.trainedCode ? `<ul class="issues"><li class="note"><b>Untrained</b>Counts as infantry and needs trucks to ride. <button data-act="train">Mark as trained</button></li></ul>` : ""}
      ${u.gap ? `<ul class="issues"><li class="unknown"><b>Missing</b>The game's charts leave some of this unit's ratings blank. Enter what you decide to use.</li></ul>` : ""}
      <p><b class="num">CPA ${f(p.cpa)}</b>, ${esc(p.why)}. ${slow && slow.p.cpa !== p.cpa ? `With everything attached it moves at <b class="num">${f(slow.p.cpa)}</b>, the CPA of ${esc(slow.u.name)}. ` : ""}${p.motorized ? "Pays motorized terrain costs." : "Pays non-motorized terrain costs."} ${m.applies && (m.ok || !p.motorized) ? `Trucks: ${f(m.have)} of ${f(m.need)} ${esc(m.what)} needed to carry it.` : ""}${code && code.plus ? " Historically had its own trucks." : ""}</p>
      <div class="row"><label class="f">Hex<input class="hex" maxlength="6" data-u="hex" data-k="uhex" value="${esc(u.hex)}"${parent ? " disabled" : ""}></label><label class="f">Cohesion${inp("coh", u.coh, 'max="10"')}</label>
        <label class="f">CPA by hand${inp("cpaSet", u.cpaSet, 'min="0" placeholder="chart"')}</label><label class="f">Stacking Points${u.spGuess ? " (worked out)" : ""}${inp("sp", u.sp, 'min="0" step="0.5"')}</label>
        <label class="f">Moves<select data-u="mob" data-k="umob">${opts([["foot", "On foot"], ["motorized", "Own vehicles"], ["motorcycle", "Motorcycles"], ["camel", "Camels"]], u.mob)}</select></label></div>
      <h3>TOE points</h3>${u.groups.length ? `<div class="scroll"><table><tr><th>Type</th><th class="n">CPA</th><th class="n">Fuel rate</th><th class="n">Breakdown</th><th class="n">Points</th><th></th></tr>${u.groups.map((g, i) => { const w = g.w && REF.weapons[g.w]; return `<tr><td>${esc(w ? w.name : code ? code.type.replace(/ (Bn|Battalion|Company|Coy|Bde)-Eq.*/, "") : "Own points")}</td><td class="n">${w ? f(w.cpa) : ""}</td><td class="n">${w ? w.fuel : ""}</td><td class="n">${w && w.bar != null ? E.ratingName(E.barOf(w, game.gt)) : ""}</td><td class="n">${inp(`groups.${i}.toe`, g.toe, 'min="0"')}</td><td><button class="link danger" data-act="group-del" data-id="${i}">Remove</button></td></tr>`; }).join("")}</table></div>` : `<p class="soft small">None.</p>`}
      <div class="row" style="margin-top:.4rem"><select id="weapon" data-hold data-k="weapon" aria-label="Type to add">${opts([["", "Own points (infantry, recce)"], ...Object.entries(REF.weapons).filter(([k]) => k.startsWith("cw|") === (u.side === "cw")).map(([k, w]) => [k, w.name + (k.startsWith("de|") ? " (German)" : k.startsWith("it|") ? " (Italian)" : "")])], "")}</select><button data-act="group-add">Add type</button>${u.max ? `<span class="soft small">Chart maximum ${u.max}. ${E.toeOf(u)} now.</span>` : ""}</div>
      <h3>Trucks attached, and their cargo</h3><div class="row">${E.TRUCKS.map((t) => `<label class="f">${cap(t)}${inp(`trucks.${t}`, u.trucks[t], 'min="0"')}</label>`).join("")}${E.SUPPLIES.map((s) => `<label class="f">${cap(s)}${inp(`cargo.${s}`, u.cargo[s], 'min="0"')}</label>`).join("")}</div>
      <div class="row" style="margin-top:.5rem"><label class="f">Fuel in tanks${inp("fuel", u.fuel, 'min="0"')}</label><span class="soft small">Full is ${f(E.tankCapacity(u, game.rulings))}.</span><button data-act="fill">Fill from the dump here</button></div>
      ${u.hq ? `<p style="margin-top:.6rem">${check('data-u="carry" data-k="ucarry"', u.carry, "Trucks carry its battalions")}</p>` : ""}
      ${E.truckLoad(u.cargo, u.trucks) > 1 ? `<ul class="issues"><li class="cost"><b>Overloaded</b>This cargo is more than the trucks here can hold.</li></ul>` : ""}
      <h3>This stage</h3><div class="row"><label class="f">CP, our half${inp("stage.own", u.stage.own, 'min="0" step="0.5"')}</label><label class="f">CP, enemy's half${inp("stage.enemy", u.stage.enemy, 'min="0" step="0.5"')}</label><label class="f">Breakdown Points${inp("stage.bp", u.stage.bp, 'min="0" step="0.5"')}</label>
        <label class="f">Released from Reserve<select data-u="flags.release" data-k="urel">${opts([["none", "No"], ["I", "Reserve I"], ["II", "Reserve II"]], u.flags.release)}</select></label></div>
      <div class="chips">${[["noWater", "Went without water"], ["halfRations", "On half rations"], ...(u.nat === "Italian" ? [["noPasta", "No Pasta Point"]] : []), ["pinned", "Pinned by bombing"], ["working", "Building or training"], ["rail", "Moved by rail"]].map(([k, t]) => check(`data-u="flags.${k}" data-k="u${k}"`, u.flags[k], t)).join("")}</div>
      <h3>Record other CP</h3><div class="row"><select id="cpwhat" data-hold data-k="cpwhat" aria-label="What the CP was spent on">${opts(SPEND.map((x, i) => [i, x[0]]), 0)}</select><input type="number" min="0" step="0.5" id="cpn" data-hold data-k="cpn" aria-label="CP, if different" placeholder="CP"><button data-act="spend">Record</button></div>
      <p class="soft small">Goes over CPA the same way movement does. Applies to everything attached. Leave the box empty for the usual cost.</p>
      <h3>Attachment</h3>${parent ? `<p>Attached to ${esc(parent.name)}. <button data-act="detach">Detach</button> ${check('id="charge" data-hold data-k="charge"', true, "Charge 1 CP to each")}</p>` : hqs.length ? `<div class="row"><select id="hq" data-hold data-k="hq" aria-label="Headquarters">${opts(hqs.map((h) => [h.id, h.name]), "")}</select><button data-act="attach">Attach</button>${check('id="charge" data-hold data-k="charge"', true, "Charge the CP: 1 each if assigned, 2 if not")}</div>` : `<p class="soft small">No other headquarters in this hex.</p>`}
      <p class="soft small">The app does not yet check whether an attachment fits the formation charts.</p>`;
  }
  const SPEND = [["Attack or barrage, our half", 5, "own"], ["Probe only, our half", 2, "own"], ["Barraged only, our half", 3, "own"], ["Defend or barrage, enemy's half", 3, "enemy"], ["Defend against a probe", 2, "enemy"], ["Draw water from a well", 1, "own"], ["Load or unload trucks", 2, "own"], ["Something else, our half", null, "own"], ["Something else, enemy's half", null, "enemy"]];

  function addDialog() {
    const st = { q: "", sheet: "", all: false, form: true, hex: "", ids: new Set() };
    const mine = Object.entries(REF.units).filter(([, u]) => u.side === game.side), have = new Set(Object.values(game.units).map((u) => u.ref));
    const arrived = (u) => u.arr === "D" || (Array.isArray(u.arr) && (u.arr[0] < game.gt || (u.arr[0] === game.gt && u.arr[1] <= game.ops)));
    const list = () => { const q = st.q.toLowerCase(); return mine.filter(([k, u]) => !have.has(k) && (st.all || arrived(u)) && (!st.sheet || u.sheet === st.sheet) && (!q || `${u.name} ${u.sheet}`.toLowerCase().includes(q))); };
    const under = (k) => [k, ...mine.filter(([c]) => E.parentRef(c, game.gt, game.ops) === k).flatMap(([c]) => under(c))];
    const chosen = () => [...new Set([...st.ids].flatMap((k) => (st.form ? under(k) : [k])))].filter((k) => !have.has(k) && (st.all || arrived(REF.units[k])));
    const draw = () => {
      const l = list();
      $("#picklist").innerHTML = l.slice(0, 300).map(([k, u]) => `<label><input type="checkbox" value="${esc(k)}"${st.ids.has(k) ? " checked" : ""}><span class="grow">${esc(u.name)}<br><span class="soft small">${esc(u.sheet)}</span></span><span class="soft small">${u.arr === "D" ? "Start" : u.arr ? `GT ${u.arr[0]}/${u.arr[1]}` : ""}</span></label>`).join("") + (l.length > 300 ? `<p class="soft small" style="padding:.4rem .6rem">${l.length - 300} more. Narrow the search.</p>` : l.length ? "" : `<p class="empty" style="padding:1rem">No units match.</p>`);
      const n = chosen().length; $("#addgo").disabled = !n; $("#addgo").textContent = n ? `Add ${n} unit${n > 1 ? "s" : ""}` : "Add units";
    };
    dialog(`<h2>Add units</h2><div class="row"><label class="f" style="flex:1 1 14rem">Search<input id="q" type="search" autofocus></label><label class="f">Formation<select id="sheet" style="max-width:17rem">${opts([["", "All"], ...[...new Set(mine.map(([, u]) => u.sheet))].map((s) => [s, s])], "")}</select></label><label class="f">Place in hex<input class="hex" id="addhex" maxlength="6"></label></div>
      <div class="row" style="margin-top:.5rem">${check('id="form"', true, "Bring everything assigned to a headquarters")}${check('id="all"', false, `Include units not yet arrived by GT ${game.gt}`)}</div>
      <div class="pick" id="picklist"></div><p class="soft small">Units arrive at their printed strength with full tanks and no trucks. Withdrawals and losses before this date are not applied.</p><div class="row end"><button data-close>Cancel</button><button class="main" id="addgo">Add units</button></div>`);
    $("#q").oninput = (e) => { st.q = e.target.value; draw(); };
    $("#sheet").onchange = (e) => { st.sheet = e.target.value; draw(); };
    $("#form").onchange = (e) => { st.form = e.target.checked; draw(); };
    $("#all").onchange = (e) => { st.all = e.target.checked; draw(); };
    $("#addhex").oninput = (e) => { st.hex = E.normHex(e.target.value); };
    $("#picklist").onchange = (e) => { if (e.target.checked) st.ids.add(e.target.value); else st.ids.delete(e.target.value); draw(); };
    $("#addgo").onclick = () => {
      if (st.hex && !E.validHex(st.hex)) return toast("Hex numbers are a map letter A to E and four digits, such as C4807.");
      const keys = chosen(); let first = null; closeDialog();
      edit(`Added ${keys.length} unit${keys.length > 1 ? "s" : ""}${st.hex ? ` at ${st.hex}` : ""}`, (n) => {
        const ids = {};
        for (const k of keys) { const u = E.makeUnit(k, `u${++n.seq}`); u.hex = st.hex; u.fuel = E.tankCapacity(u, n.rulings); n.units[u.id] = u; ids[k] = u.id; first = first || u.id; }
        if (st.form) for (const k of keys) { const p = E.parentRef(k, game.gt, game.ops); if (p && ids[p]) n.units[ids[k]].parent = ids[p]; }
      }, keys.slice(0, 40).map((k) => REF.units[k].name));
      picked = first; tab = "forces"; render();
    };
    draw();
  }

  /* ---------- supplies, log, rules ---------- */
  function supplyTab() {
    const hexes = [...new Set([...Object.keys(game.stocks), ...byHex().map(([h]) => h).filter(Boolean)])].sort();
    return `<section class="panel"><h2>Supplies by hex</h2><p class="soft small">Points held in dumps. Moves draw from here. Cargo on trucks and fuel in tanks are kept on each unit.</p>
      <div class="scroll"><table style="max-width:52rem"><tr><th>Hex</th>${E.SUPPLIES.map((s) => `<th>${cap(s)}</th>`).join("")}<th>Units</th></tr>${hexes.map((h) => `<tr><td><b>${esc(h)}</b> <span class="soft small">${esc(place(h))}</span></td>${E.SUPPLIES.map((s) => `<td><input type="number" min="0" data-stock="${esc(h)}" data-s="${s}" data-k="k${esc(h)}${s}" aria-label="${cap(s)} at ${esc(h)}" value="${(game.stocks[h] || {})[s] || 0}"></td>`).join("")}<td class="soft small">${Object.values(game.units).filter((u) => !u.parent && E.normHex(u.hex) === h).map((u) => esc(u.name)).join(", ")}</td></tr>`).join("")}</table></div>
      <div class="row" style="margin-top:.7rem"><input class="hex" id="newhex" data-hold data-k="newhex" maxlength="6" placeholder="C4807" aria-label="New hex"><button data-act="stock-add">Add a hex</button></div></section>
      <section class="panel" style="margin-top:1rem"><h2>Broken-down vehicles</h2>${game.markers.length ? `<table style="max-width:52rem"><tr><th>Hex</th><th>Vehicles</th><th>From</th><th>When</th><th></th></tr>${game.markers.map((m) => `<tr><td>${esc(m.hex)}</td><td>${m.n} ${esc(m.what)}${m.cargo && Object.keys(m.cargo).length ? `<br><span class="soft small">carrying ${esc(Object.entries(m.cargo).map(([s, v]) => `${f(v)} ${s}`).join(", "))}</span>` : ""}</td><td>${esc(m.from)}</td><td>GT ${m.gt}/${m.ops}</td><td><button class="link" data-act="marker-del" data-id="${m.id}">Repaired or lost</button></td></tr>`).join("")}</table>` : `<p class="empty">None.</p>`}</section>`;
  }
  const logTab = () => `<section class="panel"><h2>Log</h2>${game.log.length ? [...game.log].reverse().map((e) => `<div class="log"><b>${esc(e.title)}</b> <span class="soft small">GT ${e.gt}/${e.ops}</span>${e.lines.length ? `<ul class="small">${e.lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>` : ""}</div>`).join("") : `<p class="empty">Everything you commit or change is listed here. Undo works back through it.</p>`}</section>`;
  const rulesTab = () => `<section class="panel"><h2>House rules</h2><p>The rulebook is silent or contradicts itself on these points. Each starts at a suggested default. A change applies from now on.</p>
    ${E.RULINGS.map((r) => `<h3>${esc(r.title)}${cite(r.cases)}</h3><p class="soft small">${esc(r.why)}</p><div class="chips">${r.options.map(([k, t], i) => `<label class="c"><input type="radio" name="${r.key}" data-rule="${r.key}" data-k="q${r.key}${k}" value="${k}"${game.rulings[r.key] === k ? " checked" : ""}> ${esc(t)}${i ? "" : " (default)"}</label>`).join("")}</div>`).join("")}
    <h2 style="margin-top:1.6rem">What this version does not work out</h2><p>Combat, weekly stores, evaporation, truck convoys, repair, arrivals and the air game are not built yet. Shell units count at full Stacking Points, and hexes where two maps overlap are treated as two hexes. Check those by hand.</p></section>`;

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
      <p class="soft small">This sets the date. You place units and supplies yourself from the scenario pages. Keep one game per side, so neither player sees the other's figures.</p><div class="row end"><button data-close>Cancel</button><button class="main" id="gok">Create</button></div>`);
    const set = () => { const s = sc.find((x) => x.id === $("#gsc").value); if (s) { $("#ggt").value = s.gt; $("#gops").value = s.ops; } }; set(); $("#gsc").onchange = set;
    $("#ggt").oninput = $("#gops").oninput = () => { $("#gsc").value = ""; };
    $("#gok").onclick = () => {
      const gt = +$("#ggt").value, ops = +$("#gops").value;
      if (!(Number.isInteger(gt) && gt >= 1 && gt <= 111 && [1, 2, 3].includes(ops))) return toast("Game-Turns run from 1 to 111, with stages 1 to 3.");
      const g = E.newGame({ id: `g${Date.now().toString(36)}`, name: $("#gname").value.trim() || "Our campaign", side: $("#gside").value, gt, ops });
      closeDialog(); games.push(g); openGame(g); save();
    };
  }
  function weatherDialog() {
    const w = game.weather, season = E.seasonOf(game.gt), row = REF.seasons.find((s) => s.season === season);
    const maps = () => `<div class="chips">${"ABCDE".split("").map((m) => check(`value="${m}" class="wm"`, w.maps.includes(m), `Map ${m}`)).join("")}</div>`;
    dialog(`<h2>Weather</h2><p>${season ? `${season}.` : ""} Enter your two-dice roll, larger die first, or set the result directly.</p><div class="row"><label class="f">Roll<input id="wr" type="number" min="11" max="66"></label><button id="wroll">Roll</button><label class="f">Result<select id="wk">${opts(WEATHER, w.kind)}</select></label></div>
      <div id="wmaps"><h3>Maps with the storm</h3><p class="soft small">Roll on the location table for these.</p>${maps()}</div><div class="row end" style="margin-top:1rem"><button data-close>Cancel</button><button class="main" id="wok">Set weather</button></div>`);
    const show = () => { $("#wmaps").hidden = !$("#wk").value.endsWith("storm"); }, read = () => { const v = +$("#wr").value, hit = row && ["normal", "hot", "sandstorm", "rainstorm"].find((k) => row[k] && v >= row[k][0] && v <= row[k][1]); if (E.ROLLS.includes(v) && hit) $("#wk").value = hit; show(); };
    show(); $("#wk").onchange = show; $("#wr").oninput = read; $("#wroll").onclick = () => { $("#wr").value = roll2(); read(); };
    $("#wok").onclick = () => {
      const kind = $("#wk").value, on = kind.endsWith("storm") ? [...document.querySelectorAll(".wm:checked")].map((x) => x.value) : [];
      if (kind.endsWith("storm") && !on.length) return toast("Choose at least one map for the storm.");
      closeDialog(); rolls = {}; edit(`Weather: ${kind}${on.length ? ` on ${on.join(", ")}` : ""}`, (n) => { n.weather = { kind, maps: on, set: true }; });
    };
  }

  /* ---------- actions ---------- */
  function download(g) {
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(g)], { type: "application/json" }));
    a.download = `${g.name.replace(/[^\w -]/g, "").trim() || "game"} GT${g.gt}-${g.ops}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  /** Throws unless a file has the exact shape the app writes. Ids and numbers go into the page, so they are checked strictly. */
  function checkGame(g) {
    const need = (ok) => { if (!ok) throw new Error("bad file"); }, num = Number.isFinite, int = Number.isInteger, str = (x) => typeof x === "string", obj = (x) => !!x && typeof x === "object" && !Array.isArray(x);
    const nums = (o, keys) => { need(obj(o)); keys.forEach((k) => need(num(o[k]))); };
    const wx = (w) => need(obj(w) && WEATHER.some((x) => x[0] === w.kind) && Array.isArray(w.maps) && w.maps.every((m) => /^[A-E]$/.test(m)));
    const unit = (k, u) => {
      need(/^u\d+$/.test(k) && obj(u) && u.id === k && REF.units[u.ref] && SIDE[u.side] && str(u.name) && str(u.nat) && str(u.hex) && (u.code === null || REF.codes[u.code]) && (u.parent === null || /^u\d+$/.test(u.parent)));
      need(Array.isArray(u.groups)); u.groups.forEach((x) => need(obj(x) && num(x.toe) && (x.w === null || REF.weapons[x.w])));
      nums(u, ["coh", "fuel", "sp"]); need([u.max, u.morale, u.cpaSet].every((x) => x == null || num(x)));
      nums(u.trucks, E.TRUCKS); nums(u.cargo, E.SUPPLIES); nums(u.stage, ["own", "enemy", "bp", "bpLight"]); need(obj(u.stage.cols) && obj(u.flags));
    };
    const marks = (list) => { need(Array.isArray(list)); list.forEach((m) => { nums(m, ["id", "n", "gt", "ops"]); need(!m.cargo || (obj(m.cargo) && Object.values(m.cargo).every(num))); }); };
    need(obj(g) && g.format === 1 && str(g.name) && SIDE[g.side] && int(g.gt) && g.gt >= 1 && g.gt <= 111 && [1, 2, 3].includes(g.ops) && int(g.seq));
    wx(g.weather); marks(g.markers); need(obj(g.units) && obj(g.stocks) && obj(g.rulings) && Array.isArray(g.routes) && Array.isArray(g.log));
    Object.entries(g.units).forEach(([k, u]) => unit(k, u));
    for (const u of Object.values(g.units)) { const seen = new Set(); let x = u; while (x.parent) { need(g.units[x.parent] && !seen.has(x.id)); seen.add(x.id); x = g.units[x.parent]; } }
    Object.entries(g.stocks).forEach(([h, s]) => { need(E.validHex(h)); nums(s, E.SUPPLIES); });
    g.routes.forEach((r) => { need(obj(r) && str(r.name) && Array.isArray(r.steps)); r.steps.forEach((s) => need(obj(s) && num(s.n) && REF.terrain[s.terrain] && Array.isArray(s.sides) && s.sides.every((x) => REF.terrain[x]))); });
    g.log.forEach((e) => {
      need(obj(e) && num(e.gt) && num(e.ops) && str(e.title) && Array.isArray(e.lines) && obj(e.undo) && obj(e.undo.units) && obj(e.undo.stocks) && obj(e.undo.fields));
      Object.entries(e.undo.units).forEach(([k, u]) => { need(/^u\d+$/.test(k)); if (u) unit(k, u); });
      if (e.undo.fields.weather) wx(e.undo.fields.weather); if (e.undo.fields.markers) marks(e.undo.fields.markers);
    });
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
  const moveTree = (n, id, hex) => { for (const m of E.membersOf(n, id)) { n.units[m.id].hex = hex; n.units[m.id].stage.contact = "none"; } };
  function charge(n, id, cp) { const u = n.units[id], m = E.inPlace(n, id).find((x) => x.u.id === id), dp = E.dpFor(E.workCpa(n, id), u.stage.own + u.stage.enemy, cp); u.stage.own += cp; u.coh -= dp; if (E.rides(m)) u.stage.rode = (u.stage.rode || 0) + cp; }

  const ACT = {
    new: newDialog, import: importFile, add: addDialog, weather: weatherDialog,
    open: async (id) => { const mine = games.find((g) => g.id === id); if (!saveError) await reload(); openGame(games.find((g) => g.id === id) || mine); },
    export: async (id) => { const mine = games.find((g) => g.id === id); if (!saveError) await reload(); download(games.find((g) => g.id === id) || mine); },
    delete: (id) => confirmBox("Delete this game?", "It is removed from this browser and cannot be brought back. Export it first if you may want it.", "Delete", async () => { await CNAStore.remove(id); games = games.filter((g) => g.id !== id); render(); }),
    home: async () => { await queue; games = games.map((g) => (g.id === game.id && !conflict ? game : g)); if (!saveError) await reload(); game = null; render(); },
    tab: (id) => { tab = id; render(); },
    undo: () => { rolls = {}; toast(`Undone: ${game.log[game.log.length - 1].title}`); setGame(E.undo(game)); },
    end: () => confirmBox(`End Operations Stage ${game.ops}?`, "Units that spent no CP recover up to 5 Cohesion. Then CP, Breakdown Points and stage markers are cleared.", "End the stage", () => { rolls = {}; if (game.gt === 111 && game.ops === 3) return toast("This is the last stage of the campaign."); setGame(E.endStage(game)); }),
    "step-add": () => { const last = plan.steps[plan.steps.length - 1]; plan.steps.push({ ...E.newStep(), ...(last ? { path: last.path } : {}) }); rolls = {}; render(); },
    "step-del": (i) => { plan.steps.splice(+i, 1); if (!plan.steps.length) plan.steps.push(E.newStep()); rolls = {}; render(); },
    "plan-clear": () => { plan = E.newPlan(plan.ids); rolls = {}; render(); },
    "route-save": () => { dialog(`<h2>Save this route</h2><label class="f">Name<input id="rn" autofocus placeholder="Matruh to Sidi Barrani by road"></label><div class="row end" style="margin-top:1rem"><button data-close>Cancel</button><button class="main" id="rok">Save</button></div>`); $("#rok").onclick = () => { const name = $("#rn").value.trim(); if (!name) return toast("Give the route a name."); closeDialog(); edit(`Saved route: ${name}`, (n) => { n.routes.push({ name, startTerrain: plan.startTerrain, steps: plan.steps.map((s) => ({ ...s, zoc: false, friend: false, onRoad: 0, open: false })) }); }); }; },
    "route-use": () => { const r = game.routes[+$("#route").value]; plan.steps = E.clone(r.steps); plan.startTerrain = r.startTerrain; rolls = {}; render(); },
    "route-del": () => { const i = +$("#route").value; edit(`Removed route: ${game.routes[i].name}`, (n) => { n.routes.splice(i, 1); }); },
    compare: () => { optionA = { plan: E.clone(plan) }; toast("Kept as option A. Now change the plan."); render(); },
    swap: () => { const b = { plan: E.clone(plan) }; plan = E.clone(optionA.plan); optionA = b; rolls = {}; render(); },
    uncompare: () => { optionA = null; render(); },
    roll: (k) => { rolls[k] = roll2(); render(); },
    commit: () => {
      try {
        const next = E.commitMove(game, plan, rolls), entry = next.log[next.log.length - 1];
        plan = E.newPlan(plan.ids); rolls = {}; optionA = null; setGame(next);
        const lost = entry.lines.filter((l) => /^(Breakdown,|Left with)/.test(l)).map((l) => l.replace(/^Breakdown, /, "")).join(". "); toast(lost || `Moved. ${entry.title}`);
      } catch (e) { toast(e.message); }
    },
    train: () => { const r = REF.units[game.units[picked].ref]; edit(`${r.name} is trained`, (n) => { const u = n.units[picked], c = REF.codes[r.trainedCode]; Object.assign(u, { code: r.trainedCode, cls: c.cls, mob: c.mob, max: r.trainedMax }); }, ["Set its TOE points if they change"]); },
    pick: (id) => { picked = id; render(); },
    "remove-unit": () => { const ids = E.membersOf(game, picked).map((u) => u.id), name = game.units[picked].name; confirmBox(`Remove ${name}?`, ids.length > 1 ? `${ids.length - 1} attached units go with it. Undo brings them back.` : "Undo brings it back.", "Remove", () => edit(`Removed ${name}`, (n) => ids.forEach((i) => delete n.units[i]))); },
    "group-add": () => { const w = $("#weapon").value || null; edit(`${game.units[picked].name}: added ${w ? REF.weapons[w].name : "own points"}`, (n) => { n.units[picked].groups.push({ w, toe: 1 }); }); },
    "group-del": (i) => edit(`${game.units[picked].name}: removed a TOE type`, (n) => { n.units[picked].groups.splice(+i, 1); }),
    fill: () => { const u = game.units[picked], h = E.normHex(u.hex), x = Math.min(Math.max(0, E.tankCapacity(u, game.rulings) - u.fuel), (game.stocks[h] || {}).fuel || 0); if (x <= 0) return toast("The tanks are full, or there is no fuel in this hex."); edit(`${u.name}: took ${f(x)} fuel at ${h}`, (n) => { n.stocks[h].fuel -= x; n.units[picked].fuel += x; }); },
    spend: () => { const [label, usual, half] = SPEND[+$("#cpwhat").value], typed = $("#cpn").value, cp = typed === "" ? usual : +typed; if (!(cp > 0)) return toast("Enter the CP spent."); setGame(E.spendCp(game, [picked], cp, half, label.replace(/, (our|enemy's) half$/, "").toLowerCase())); $("#cpn").value = ""; $("#cpwhat").value = "0"; },
    attach: () => { const hq = $("#hq").value, id = picked, pay = $("#charge").checked, h = game.units[hq], u = game.units[id], cp = E.parentRef(u.ref, game.gt, game.ops) === h.ref ? 1 : 2; edit(`${u.name} attached to ${h.name}`, (n) => { if (pay) { charge(n, hq, cp); charge(n, id, cp); } n.units[id].parent = hq; }, pay ? [`${cp} CP to each`] : ["No CP charged"]); $("#charge").checked = true; },
    detach: () => { const u = game.units[picked], h = game.units[u.parent], pay = $("#charge").checked; edit(`${u.name} detached from ${h.name}`, (n) => { if (pay) { charge(n, h.id, 1); charge(n, u.id, 1); } n.units[u.id].parent = null; }, pay ? ["1 CP to each"] : ["No CP charged"]); $("#charge").checked = true; },
    "stock-add": () => { const h = E.normHex($("#newhex").value); if (!E.validHex(h)) return toast("Hex numbers are a map letter A to E and four digits, such as C4807."); if (game.stocks[h]) return toast(`${h} is already listed.`); edit(`Supply hex ${h} added`, (n) => { n.stocks[h] = { ammo: 0, fuel: 0, stores: 0, water: 0 }; }); $("#newhex").value = ""; },
    "marker-del": (id) => edit("Broken-down vehicles removed", (n) => { n.markers = n.markers.filter((m) => m.id !== +id); }),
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
    if (d.mover) { plan.ids = el.checked ? [...plan.ids, d.mover] : plan.ids.filter((x) => x !== d.mover); rolls = {}; render(); }
    else if (d.roll != null) { /* handled while typing */ }
    else if (readPlan(el)) later();                            // after focus has moved on
    else if (d.rule) edit(`House rule: ${E.RULINGS.find((r) => r.key === d.rule).title}`, (n) => { n.rulings[d.rule] = el.value; });
    else if (d.stock) { const v = numeric(el); edit(`${cap(d.s)} at ${d.stock}: ${f((game.stocks[d.stock] || {})[d.s] || 0)} to ${f(v)}`, (n) => { n.stocks[d.stock] = n.stocks[d.stock] || { ammo: 0, fuel: 0, stores: 0, water: 0 }; n.stocks[d.stock][d.s] = v; }); }
    else if (d.u) editUnit(el);
  });
  const LABEL = { coh: "Cohesion", cpaSet: "CPA by hand", sp: "Stacking Points", mob: "movement type", hex: "hex", fuel: "fuel in tanks", toe: "TOE points", own: "CP in our half", enemy: "CP in the enemy's half", bp: "Breakdown Points", release: "Reserve release", noWater: "without water", halfRations: "half rations", noPasta: "no Pasta Point", pinned: "pinned", working: "building or training", rail: "moved by rail", carry: "trucks carry its battalions" };
  function editUnit(el) {
    const path = el.dataset.u.split("."), last = path[path.length - 1], u = game.units[picked];
    let v = el.type === "checkbox" ? el.checked : el.type === "number" ? (el.value === "" && last === "cpaSet" ? null : whole(el)) : el.value;
    if (last === "hex") { v = E.normHex(v); if (v && !E.validHex(v)) { toast("Hex numbers are a map letter A to E and four digits, such as C4807."); return later(); } }
    const old = path.reduce((o, k) => o[k], u), show = (x) => (x === true ? "yes" : x === false ? "no" : typeof x === "number" ? f(x) : x || "none");
    if (old === v || (old === undefined && v === false)) return later();
    edit(`${u.name}: ${LABEL[last] || last} ${show(old)} to ${show(v)}`, (n) => {
      if (last === "hex") return moveTree(n, u.id, v);
      const t = path.slice(0, -1).reduce((o, k) => o[k], n.units[u.id]); t[last] = v;
      if (path[0] === "stage") { const s = n.units[u.id].stage; s.rode = Math.min(s.rode || 0, s.own); s.rodeEnemy = Math.min(s.rodeEnemy || 0, s.enemy); }
      if (path.join(".") === "stage.bp") n.units[u.id].stage.bpLight = v;
      if (path[0] === "trucks") n.units[u.id].stage.wateredTrucks = Math.min(n.units[u.id].stage.wateredTrucks || 0, E.truckTotal(n.units[u.id]));
    });
  }

  CNAStore.list().then((g) => { games = g; note(); render(); }, () => { render(); toast("This browser is not letting the app save. Use Export to keep a game."); });
})();
