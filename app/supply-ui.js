/* The Supplies tab. Arithmetic is in supply.js; ui.js passes in its helpers. */
window.CNASupplyUI = function (h) {
  "use strict";
  const E = window.CNA, REF = E.REF, f = E.fmt, { esc, cap, opts, cite, check, place, later, toast, setGame, edit } = h;
  const game = () => h.game();
  const VIEWS = [["hexes", "Dumps and hexes"], ["stores", "Weekly stores"], ["water", "Water"], ["trucks", "Trucks"], ["rail", "Railroad"], ["captives", "Prisoners"], ["outlook", "Outlook"]];
  const KINDS = [["", "Open"], ["village", "Village"], ["bir", "Bir"], ["oasis", "Oasis"]], DUMPS = [["real", "Dump"], ["none", "No dump"], ["dummy", "Dummy dump"]];
  const WORK = [["draw", "Draw water"], ["poison", "Poison the well"], ["sweeten", "Sweeten the well"], ["build", "Build a dump"], ["dummy", "Build a dummy dump"], ["blow", "Blow the dump"], ["capture", "Capture an enemy dump"], ["lost", "Lose the dump to the enemy"]];
  const DICE = [["", "Not rolled"], ...[1, 2, 3, 4, 5, 6].map((d) => [d, d])];
  const fresh = () => ({ view: "hexes", hex: "", work: "draw", extra: 0, dir: "load", s: "fuel", way: "west", trucks: {}, amt: {}, got: {}, plan: {}, stores: {}, pasta: {}, dry: {}, part: {}, cut: {}, line: {}, ride: {}, share: {}, seq: [], tanks: true, keep: true, cap: { way: "form", out: {}, gd: "" }, look: { turns: 4, moves: 1, wet: 1, ammo: "" } });
  let s = fresh(), last = null;                                             // what is typed in the forms, not yet done
  const seen = {};                                                          // rule breaks shown beside each button
  const clearTicks = () => { for (const k of ["free", "loadFree", "division", "far", "captured"]) s[k] = false; s.extra = 0; s.die = s.second = ""; };
  function reset(g) {
    if (!last || g.id !== last.id) s = fresh();
    else if (g.gt !== last.gt || g.ops !== last.ops) { clearTicks(); s.dry = {}; s.vehicles = false; if (g.gt !== last.gt) { s.stores = {}; s.pasta = {}; } }
    last = { id: g.id, gt: g.gt, ops: g.ops };
  }
  const broken = (a) => a.issues.filter((i) => i.level === "illegal").map((i) => i.text).join("|");

  /* ---------- form pieces: data-sf names a value in `s` ---------- */
  const at = (path) => path.split(".").reduce((o, k) => (o == null ? o : o[k]), s);
  const num = (path, label, o = "") => `<label class="f">${label}<input type="number" min="0" data-sf="${path}" data-k="s${path}" value="${esc(at(path))}" ${o}></label>`;
  const txt = (path, label, o = "") => `<label class="f">${label}<input class="hex" maxlength="6" data-sf="${path}" data-hex data-k="s${path}" value="${esc(at(path))}" ${o}></label>`;
  const sel = (path, label, list) => `<label class="f">${label}<select data-sf="${path}" data-k="s${path}">${opts(list, at(path))}</select></label>`;
  const tick = (path, label) => check(`data-sf="${path}" data-k="s${path}"`, at(path), label);
  const pickUnit = (path, label, list) => { if (!list.some((u) => u.id === at(path))) { const k = path.split("."), end = k.pop(); k.reduce((o, x) => o[x], s)[end] = list.length ? list[0].id : ""; } return list.length ? sel(path, label, list.map((u) => [u.id, u.name])) : `<span class="soft">${label}: none here</span>`; };
  const die = (path, label) => `${sel(path, label, DICE)}<button data-act="s-die" data-id="${path}">Roll</button>`;
  const LEVEL = { stop: "Needed", illegal: "Not allowed", cost: "Costs", note: "Note", unknown: "Check" };
  const issues = (a) => (a.issues.length ? `<ul class="issues">${a.issues.map((i) => `<li class="${i.level === "stop" ? "unknown" : i.level}"><b>${LEVEL[i.level]}</b>${esc(i.text)}${cite(i.cite)}</li>`).join("")}</ul>` : "");
  const doing = (a, name, label) => ((seen[name] = broken(a)), `${issues(a)}${a.lines.length ? `<ul class="small">${a.lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>` : ""}<div class="row"><button class="main" data-act="s-do" data-id="${name}"${a.blocked ? " disabled" : ""}>${a.legal || a.blocked ? label : "Do it anyway"}</button>${a.legal || a.blocked ? "" : `<span class="soft small">The log will say it broke the rules.</span>`}</div>`);
  const count = (v, one, many) => (v == null ? "" : v === Infinity ? "no limit" : `${f(v)} ${v === 1 ? one : many}`);
  const unitsAt = (hex) => Object.values(game().units).filter((u) => E.normHex(E.topOf(game(), u).hex) === hex);

  /* ---------- dumps and hexes ---------- */
  function hexesView() {
    const g = game(), list = E.forecast(g), known = new Set(list.map((r) => r.hex));
    for (const x of Object.keys(g.places || {})) if (!known.has(x)) list.push({ hex: x, units: 0, convoys: 0, stores: {}, water: {}, fuel: {} });
    list.sort((a, b) => a.hex.localeCompare(b.hex)); if (s.hex && !list.some((r) => r.hex === s.hex)) s.hex = "";
    return `<div class="cols hexes"><section class="panel"><h2>Supplies by hex</h2><p class="soft small">Points in each dump, and how long they last with nothing arriving. Cargo on the trucks of units there counts; convoy cargo does not until it is unloaded.</p>
      ${list.length ? `<div class="scroll"><table><tr><th>Hex</th>${E.SUPPLIES.map((x) => `<th>${cap(x)}</th>`).join("")}<th>Stores last</th><th>Infantry water</th><th>Fuel for full moves</th></tr>${list.map((r) => `<tr${r.hex === s.hex ? ' class="on"' : ""}><td><button class="link" data-act="s-hex" data-id="${esc(r.hex)}" data-k="h${esc(r.hex)}">${esc(r.hex)}</button> <span class="soft small">${esc(place(r.hex))}</span><br><span class="soft small">${count(r.units, "unit", "units")}${r.convoys ? `, ${count(r.convoys, "convoy", "convoys")}` : ""}</span></td>
        ${E.SUPPLIES.map((x) => `<td>${E.endless(g, r.hex) ? `<span class="soft small">no limit</span>` : `<input type="number" min="0" data-stock="${esc(r.hex)}" data-s="${x}" data-k="k${esc(r.hex)}${x}" aria-label="${cap(x)} at ${esc(r.hex)}" value="${esc((g.stocks[r.hex] || {})[x] || 0)}">`}</td>`).join("")}
        <td${r.stores.turns === 0 ? ' class="err"' : ""}>${count(r.stores.turns, "turn", "turns")}</td><td${r.water.menStages === 0 ? ' class="err"' : ""}>${count(r.water.menStages, "stage", "stages")}</td><td${r.fuel.moves === 0 ? ' class="err"' : ""}>${count(r.fuel.moves, "", "")}</td></tr>`).join("")}</table></div>` : `<p class="empty">Place units, or add a hex where you keep supplies.</p>`}
      <div class="row" style="margin-top:.7rem"><input class="hex" id="newhex" data-hold data-k="newhex" maxlength="6" placeholder="C4807" aria-label="New hex"><button data-act="stock-add">Add a hex</button></div></section>
      <section class="panel">${s.hex ? hexPanel(s.hex, list.find((r) => r.hex === s.hex)) : `<p class="empty">Choose a hex to describe it, draw water, or build or blow a dump.</p>`}</section></div>${h.markers()}`;
  }
  function hexPanel(hex, r) {
    const g = game(), p = E.placeAt(g, hex), raw = (g.places || {})[hex] || {}, limit = E.capacity(g, hex);
    const field = (k, label, list) => `<label class="f">${label}<select data-place="${k}" data-k="l${k}">${opts(list, k === "dump" ? p.dump : k === "well" ? p.well : raw[k] || "")}</select></label>`;
    const box = (k, label) => `<label class="f">${label}<input type="number" min="0" data-place="${k}" data-k="l${k}" value="${raw[k] || 0}"></label>`;
    return `<h2>${esc(hex)} <span class="soft">${esc(place(hex))}</span></h2>
      <div class="row">${p.kind === "city" ? `<span>Major City: a natural dump with unlimited water.</span>` : field("kind", "Place", KINDS) + field("dump", "Supplies kept in", DUMPS)}${p.kind === "village" || p.kind === "bir" ? field("well", "Well", [["ok", "Working"], ["depleted", "Empty"], ["poisoned", "Poisoned"]]) : ""}${field("pipe", "Water line", [["", "None"], ["pipe", "Pipeline"], ["rail", "Working railroad"]])}${field("repair", "Repair facility", [["", `As the rules: ${E.facilityRaw({ ...g, places: {} }, hex) ? "Major" : "none"}`], ["none", "None"], ["temp", "Temporary"], ["major", "Major"]])}</div>
      <p class="soft small">${limit ? `Holds ${E.SUPPLIES.map((x) => `${f(limit[x])} ${E.supplyNames[x]}`).join(", ")}.` : "No limit on what it holds."}${cite("54.13")}</p>
      ${r && (r.stores.need || r.water.all) ? `<p class="small">${r.stores.held ? "The units, guards and prisoners fed from here" : "The units here"} need ${f(r.stores.need)} stores a turn. Each stage the units need ${f(r.water.men)} water for infantry, and ${f(r.water.all)} if every vehicle moves. ${r.water.pasta ? `Pasta takes ${f(r.water.pasta)} water a turn. ` : ""}${r.fuel.full ? `A full move by everyone burns ${f(r.fuel.full)} fuel. ` : ""}${r.loss.fuel || r.loss.water ? `Next evaporation takes ${f(r.loss.fuel)} fuel and ${f(r.loss.water)} water from the dump.` : ""}</p>` : ""}
      <h3>Guards and prisoners</h3><div class="row">${box("guards", "Guard Points")}${box("prisoners", "Prisoner Points")}<label class="f">Fed from<input class="hex" maxlength="6" data-place="feed" data-k="lfeed" value="${esc(raw.feed || "")}" placeholder="${esc(hex)}"></label></div><p class="soft small">They may draw stores from the nearest dump at any distance.${cite("28.15, 51.17")}</p>
      ${shareForm(hex)}
      <h3>Do something here</h3>${workForm(hex, p)}`;
  }
  /* Share out supplies in the Supply Distribution Segment: every tank filled, every truck loaded to its target. */
  const target = (u, x) => { const v = (s.share[u.id] || {})[x]; return v != null && v !== "" ? +v : v === "" ? 0 : u.want ? u.want[x] || 0 : u.cargo[x] || 0; };
  const sharing = (hex) => { const units = E.canLoad(game(), hex), ids = s.seq.filter((id) => units.some((u) => u.id === id)); return E.distribute(game(), { hex, tanks: !!s.tanks, keep: !!s.keep, order: ids.length ? ids : null, want: Object.fromEntries(units.filter((u) => E.truckTotal(u)).map((u) => [u.id, Object.fromEntries(E.SUPPLIES.map((x) => [x, target(u, x)]))])) }); };
  function shareForm(hex) {
    const g = game(), units = E.canLoad(g, hex); if (!units.length) return "";
    const a = sharing(hex), list = a.units || units;
    return `<details data-keep="share"${h.isOpen("share")}><summary>Share out supplies here (${count(units.length, "unit", "units")})</summary><p class="soft small">For the Supply Distribution Segment, before anyone spends CP. Enter what each unit's trucks should carry afterwards. Units higher in the list are served first.${cite("49.16, 53.24")}</p>
      <div class="chips">${tick("tanks", "Fill every tank")}${tick("keep", "Remember these loads for next time")}</div><div class="scroll"><table><tr><th>Unit</th><th class="n">Tanks</th>${E.SUPPLIES.map((x) => `<th>${cap(x)}</th>`).join("")}<th></th></tr>${list.map((u, i) => `<tr><td>${esc(u.name)}<br><span class="soft small">${esc(E.TRUCKS.filter((t) => u.trucks[t]).map((t) => `${f(u.trucks[t])} ${t}`).join(", ") || "no trucks")}</span></td><td class="n">${f(Math.floor(u.fuel || 0))}/${f(Math.floor(E.tankCapacity(u, g.rulings)))}</td>${E.SUPPLIES.map((x) => `<td>${E.truckTotal(u) ? `<input type="number" min="0" style="width:3.8rem" data-sf="share.${u.id}.${x}" data-k="sh${u.id}${x}" aria-label="${esc(u.name)}: ${x}" value="${esc(target(u, x))}">` : ""}</td>`).join("")}<td>${i ? `<button class="link" data-act="s-up" data-id="${u.id}" aria-label="Serve ${esc(u.name)} earlier">Up</button>` : ""}</td></tr>`).join("")}</table></div>${doing(a, "share", "Share them out")}</details>`;
  }
  const WORKS = {
    draw: (g, hex) => E.wellAction(g, { id: s.unit, hex, what: "draw", die: +s.die, second: +s.second, free: !!s.free }),
    poison: (g, hex) => E.wellAction(g, { id: s.unit, hex, what: "poison", die: +s.die }), sweeten: (g, hex) => E.wellAction(g, { id: s.unit, hex, what: "sweeten", die: +s.die }),
    build: (g, hex) => E.buildDump(g, { id: s.unit, hex }), dummy: (g, hex) => E.buildDump(g, { id: s.unit, hex, dummy: true }),
    blow: (g, hex) => E.blowDump(g, { id: s.unit, hex, retreat: !!s.retreat, extra: +s.extra, division: !!s.division, captured: !!s.captured, far: !!s.far, die: +s.die }),
    capture: (g, hex) => E.capture(g, { hex, amounts: amounts(s.got) }), lost: (g, hex) => E.dumpLost(g, { hex }),
  };
  function workForm(hex, p) {
    const w = s.work, g = game(), head = sel("work", "Action", WORK);
    if (w === "capture") return `<div class="row">${head}</div><p class="soft small">Enter what the enemy had. Some of it cannot be used.</p><div class="row">${E.SUPPLIES.map((x) => num(`got.${x}`, cap(x))).join("")}</div>${doing(WORKS.capture(g, hex), "work", "Take it")}`;
    if (w === "lost") return `<div class="row">${head}</div>${doing(WORKS.lost(g, hex), "work", "Record it")}`;
    const unit = pickUnit("unit", "Unit", unitsAt(hex)), a = WORKS[w](g, hex);
    const table = w === "draw" && (p.kind === "village" || p.kind === "bir") ? REF.supply.wells[p.kind][+s.die] : null;
    const odds = w === "blow" && a.results && unitsAt(hex).length ? `<p class="small">Costs ${f(a.cost)} CP. ${a.mods.length ? `Modifiers: ${esc(a.mods.join(", "))}.` : "No modifiers."}</p><div class="scroll"><table><tr>${[1, 2, 3, 4, 5, 6].map((d) => `<th class="n">${d}</th>`).join("")}<th class="n">Average</th></tr><tr>${a.results.map((x) => `<td class="n">${x}%</td>`).join("")}<td class="n">${f(a.average)}%</td></tr></table></div>` : "";
    return `<div class="row">${head}${unit}</div>${w === "blow" ? `<div class="row" style="margin-top:.4rem">${sel("extra", "Extra effort", [[0, "None"], [1, "1/3 CPA more"], [2, "2/3 CPA more"]])}</div><div class="chips">${tick("retreat", "During a Retreat Before Assault")}${tick("division", "Full division")}${tick("captured", "Just captured")}${tick("far", "No enemy within 20 CP by medium truck")}</div>${odds}` : ""}
      ${w === "draw" ? `<div class="chips">${tick("free", "In the Organization Phase (free)")}</div>` : ""}${["draw", "poison", "sweeten", "blow"].includes(w) ? `<div class="row" style="margin:.4rem 0">${die("die", "Die")}${table && table[1] ? die("second", "Second die") : ""}</div>` : ""}${doing(a, "work", WORK.find((x) => x[0] === w)[1])}`;
  }

  /* ---------- weekly stores ---------- */
  const week = () => E.storesWeek(game(), { stores: s.stores, pasta: s.pasta });
  function storesView() {
    const a = week(); seen.week = broken(a); const done = (game().supply || {}).week === game().gt;
    if (done) return `<section class="panel"><h2>Stores for Game-Turn ${game().gt}</h2><p>Already issued. They are due again at the start of Game-Turn ${game().gt + 1}. Undo takes them back if you need to change something.</p></section>`;
    return `<section class="panel"><h2>Stores for Game-Turn ${game().gt}</h2><p class="soft small">Issued once a turn, before the first stage. Where stores run short, the suggestion feeds as many units as it can on half-rations, then raises some to full. Change any of it.</p>
      ${a.hexes.length ? a.hexes.map((x) => `<div class="hexhead"><span>${esc(x.hex)} <span class="soft">${esc(place(x.hex))}</span></span><span class="soft">${x.oasis ? "free in the oasis" : `${f(x.used)} of ${f(x.have)} stores`}</span></div>
        ${x.guards ? `<p class="soft small">Guards: ${f(x.guards)} stores${x.from ? ` from ${esc(x.from)}` : ""}.</p>` : ""}${x.rows.length ? `<div class="scroll"><table><tr><th>Unit</th><th class="n">Needs</th><th>Gets</th><th>Pasta</th><th>Effect</th></tr>${x.rows.map((r) => `<tr><td>${esc(r.name)}<br><span class="soft small">${esc(r.what)}</span></td><td class="n">${f(r.full)}</td><td><select data-pick="stores" data-id="${r.id}" data-k="w${r.id}" aria-label="Rations for ${esc(r.name)}">${opts([["full", `Full, ${f(r.full)}`], ...(r.half < r.full ? [["half", `Half, ${f(r.half)}`]] : []), ["none", "None"]], r.got)}</select></td>
          <td>${r.pasta ? check(`data-pick="pasta" data-id="${r.id}" data-k="v${r.id}" aria-label="Pasta Point for ${esc(r.name)}"${r.got === "none" ? " disabled" : ""}`, r.gotPasta, "") : ""}</td><td class="small${r.short ? " err" : ""}">${r.short ? `1 Disorganization, turn ${r.short} without${r.loss ? `, loses ${r.loss} TOE` : ""}` : r.got === "half" ? "May not go over CPA or enter an enemy ZOC" : ""}${r.pasta && !r.gotPasta && !r.short && r.got !== "half" ? "May not go over CPA" : ""}</td></tr>`).join("")}</table></div>` : ""}`).join("") : `<p class="empty">No units are on the map.</p>`}
      <h3>Then evaporation, ${a.pct}% of fuel and water${cite("49.3")}</h3>${issues(a)}<details style="margin:.5rem 0"><summary>What will be recorded</summary><ul class="small">${a.lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul></details>
      <button class="main" data-act="s-do" data-id="week">${a.legal ? "Issue stores and take evaporation" : "Do it anyway"}</button></section>`;
  }

  /* ---------- water ---------- */
  const waterNow = () => E.waterStage(game(), { vehicles: !!s.vehicles, skip: s.dry });
  function waterView() {
    const a = waterNow(); seen.water = broken(a); const nothing = !a.hexes.length && !a.feed.length;
    return `<section class="panel"><h2>Water for Operations Stage ${game().ops}</h2><p class="soft small">Infantry units need 1 each stage even if they stay put. Vehicles need it only if they use CP. A planned move charges them; those that spent CP some other way are listed here. ${a.hot ? "It is hot: everything is doubled." : ""}</p>
      <div class="chips">${tick("vehicles", "Also water every vehicle and truck of the units here now")}</div>${a.hexes.map((x) => `<div class="hexhead"><span>${esc(x.hex)} <span class="soft">${esc(place(x.hex))}</span></span><span class="soft">${f(x.used + x.drawn)} of ${f(x.have)} water</span></div><div class="scroll"><table>${x.rows.map((r) => `<tr><td>${esc(r.name)}${r.part === "vehicles" ? ", vehicles" : ""}</td><td class="n">${f(r.need)}</td><td>${check(`data-pick="dry" data-id="${r.id}|${r.part}" data-k="d${r.id}${r.part}" aria-label="Water for ${esc(r.name)}"`, r.ok, "Gets water")}</td><td class="small${r.ok ? "" : " err"}">${r.ok ? "" : r.part === "vehicles" ? "May not move" : `Stage ${r.dry} without. No going over CPA or close assault${r.dry > 1 && !r.again ? ", loses 1 TOE" : ""}`}</td></tr>`).join("")}</table></div>${s.vehicles && x.convoys ? `<p class="soft small">Convoys here are left out until they spend CP.</p>` : ""}`).join("")}
      ${a.feed.map((x) => `<p>Prisoners at ${esc(x.hex)}: ${f(x.need)} stores from ${esc(x.from)}.</p>`).join("")}${issues(a)}<button class="main" data-act="s-do" data-id="water"${nothing ? " disabled" : ""}>${a.legal ? "Issue water" : "Do it anyway"}</button></section>`;
  }

  /* ---------- trucks ---------- */
  const amounts = (o) => Object.fromEntries(E.SUPPLIES.map((x) => [x, Math.round(+o[x] || 0)]));
  const truckForm = (o) => Object.fromEntries(E.TRUCKS.map((x) => [x, Math.round(+o[x] || 0)]));
  const carrying = () => Object.values(game().units).filter((u) => E.truckTotal(u) && E.validHex(E.topOf(game(), u).hex)), hexOf = (id) => { const u = game().units[id]; return u ? E.normHex(E.topOf(game(), u).hex) : ""; };
  const load = () => E.transfer(game(), { id: s.truck, hex: hexOf(s.truck), dir: s.dir, amounts: amounts(s.amt), free: !!s.loadFree });
  const newC = () => E.newConvoy(game(), { name: String(s.cname || "").trim() || E.nextConvoy(game()), trucks: truckForm(s.trucks), hex: s.chex || "" });
  const both = () => { const g = game().units, a = g[s.from], b = g[s.to]; return !!a && E.isConvoy(a) && (s.to === "new" || (!!b && E.isConvoy(b))); };
  const give = () => E.reassign(game(), { from: s.from, to: s.to, trucks: truckForm(s.part), cargo: both() ? amounts(s.cut) : {} });
  function trucksView() {
    const g = game(), convoys = Object.values(g.units).filter(E.isConvoy), all = carrying(), placed = (u) => E.validHex(E.normHex(E.topOf(g, u).hex)) || !!E.topOf(g, u).camp, others = Object.values(g.units).filter(placed), givers = others.filter(E.truckTotal), p = s.plan, cp = +p.cp || 0;
    const plan = E.convoyPlan({ amounts: amounts(p), cp, hot: g.weather.kind === "hot" }), cargo = (u) => E.SUPPLIES.filter((x) => u.cargo[x] > 0).map((x) => `${f(u.cargo[x])} ${E.supplyNames[x]}`).join(", ") || "empty";
    return `<div class="cols two"><section class="panel"><h2>Convoys</h2><p class="soft small">Second and Third Line trucks. Move them on the Plan a move tab, in the Truck Convoy Phase. Medium and heavy trucks have 30 CP, light trucks 40, and never more.${cite("53.22")}</p>
      ${convoys.length ? `<div class="scroll"><table><tr><th>Convoy</th><th>Hex</th><th>Trucks</th><th>Cargo</th><th class="n">CP</th></tr>${convoys.map((u) => `<tr><td><button class="link" data-act="s-unit" data-id="${u.id}">${esc(u.name)}</button></td><td>${esc(E.topOf(g, u).hex || E.topOf(g, u).camp || "")}</td><td>${esc(E.TRUCKS.filter((t) => u.trucks[t]).map((t) => `${f(u.trucks[t])} ${t}`).join(", ") || "none")}</td><td>${esc(cargo(u))}</td><td class="n">${f(u.stage.own + u.stage.enemy)}/${f(E.profile(u).cpa)}</td></tr>`).join("")}</table></div>` : `<p class="empty">None yet.</p>`}
      <details data-keep="newconvoy"${h.isOpen("newconvoy")}><summary>New convoy</summary><div class="row"><label class="f">Name<input data-sf="cname" data-k="scname" value="${esc(s.cname)}" placeholder="${esc(E.nextConvoy(g))}"></label>${txt("chex", "Hex")}${E.TRUCKS.map((t) => num(`trucks.${t}`, `${cap(t)} TP`)).join("")}</div>${doing(newC(), "convoy", "Create convoy")}</details>
      <h3>Load or unload</h3>${all.length ? `<div class="row">${pickUnit("truck", "Trucks of", all)}${sel("dir", "Do", [["load", "Load"], ["unload", "Unload"]])}${E.SUPPLIES.map((x) => num(`amt.${x}`, cap(x))).join("")}</div><div class="chips">${tick("loadFree", "In the Supply Distribution Segment (free)")}</div>${g.units[s.truck] ? `<p class="soft small">At ${esc(hexOf(s.truck))}, carrying ${esc(cargo(g.units[s.truck]))}.</p>` : ""}${doing(load(), "load", cap(s.dir))}` : `<p class="soft small">No trucks on the map.</p>`}
      <h3>Hand over trucks</h3>${givers.length ? `<div class="row">${pickUnit("from", "From", givers)}${pickUnit("to", "To", [...others.filter((u) => u.id !== s.from && g.units[s.from] && E.samePlace(g, u, g.units[s.from])), ...(g.units[s.from] && E.isConvoy(g.units[s.from]) ? [{ id: "new", name: "A new convoy" }] : [])])}${E.TRUCKS.map((t) => num(`part.${t}`, `${cap(t)} TP`)).join("")}</div>${both() ? `<p class="soft small">Cargo that goes with them. Convoys may split and join at any time in the Truck Convoy Phase${cite("8.98")}</p><div class="row">${E.SUPPLIES.map((x) => num(`cut.${x}`, cap(x))).join("")}</div>` : ""}${doing(give(), "give", "Hand over")}` : `<p class="soft small">There are no trucks.</p>`}</section>
      <section class="panel"><h2>What would it take?</h2><p class="soft small">Enter a load and the CP cost of the route for trucks, one way.</p><div class="row">${E.SUPPLIES.map((x) => num(`plan.${x}`, cap(x))).join("")}${num("plan.cp", "Route CP")}</div>
      ${plan.length ? `<div class="scroll"><table style="margin-top:.6rem"><tr><th>If all are</th><th class="n">Truck Points</th><th class="n">Stages out</th><th class="n">Out and back</th><th class="n">Fuel out</th><th class="n">Fuel both ways</th>${plan[0].net == null ? "" : `<th class="n">Fuel gained</th>`}</tr>${plan.map((r) => `<tr><td>${cap(r.truck)}</td><td class="n">${f(r.tp)}</td><td class="n">${r.out}</td><td class="n">${r.round}</td><td class="n">${f(r.burn)}</td><td class="n">${f(r.burnBack)}</td>${r.net == null ? "" : `<td class="n">${f(r.net)}</td>`}</tr>`).join("")}</table></div><p class="soft small">Counts 2 CP to load and 2 to unload. Each Truck Point carries one kind of supply. Stages are the fewest possible; a move cannot stop part way into a hex, so check long routes on the Plan a move tab. Trucks also need ${f(plan[0].water / plan[0].tp)} water a point for each stage they move.</p>` : `<p class="empty">Enter how much to bring.</p>`}</section></div>`;
  }

  /* ---------- railroad ---------- */
  const rail = () => E.railMove(game(), { from: s.rfrom || "", to: s.rto || "", s: s.s, n: Math.round(+s.rn || 0), dir: s.way });
  function railView() {
    const g = game(), a = rail(), t = riding(), sup = g.supply || {}, month = E.monthOf(g.gt), shut = (sup.closed || {})[month], ax = g.side === "ax";
    return `<section class="panel" style="max-width:56rem"><h2>Railroad</h2><p class="soft small">${ax ? "The Axis runs 300 tons a stage for each set of rolling stock, in one direction." : "1,500 tons in each direction a stage, one kind of supply. Personnel going the same way replace the supplies."}${cite(ax ? "54.43" : "54.31 to 54.33")}</p>
      <p>${shut ? `Closed for ${esc(month)} in stage ${esc(shut)}.` : `Not yet closed in ${esc(month)}. It must stand idle one stage each month.`}${cite("54.34")} </p>${shut ? "" : doing(E.closeRail(g), "close", "Close it this stage")}
      ${ax ? `<h3>Rolling stock: ${f(sup.sets || 0)} sets</h3><div class="row">${txt("stockhex", "Supplies from")}</div>${doing(E.rollingStock(g, { hex: s.stockhex || "" }), "sets", "Buy a set")}` : ""}
      <h3>Send supplies</h3><div class="row">${txt("rfrom", "From")}${txt("rto", "To")}${sel("way", "Direction", [["west", "West"], ["east", "East"]])}${sel("s", "Supply", [["fuel", "Fuel"], ["ammo", "Ammunition"], ["stores", "Stores"]])}${num("rn", "Points")}<span class="soft small">At most ${f(a.most)}.</span></div>${doing(a, "rail", "Send")}
      <h3>Send troops${cite(ax ? "54.44" : "8.72 to 8.78")}</h3><div class="row">${txt("tfrom", "From")}${txt("tto", "To")}${sel("tway", "Direction", [["west", "West"], ["east", "East"]])}</div>${aboard().length ? `<div class="pick" style="max-height:14rem">${aboard().map((u) => `<label><input type="checkbox" data-sf="ride.${u.id}" data-k="rd${u.id}"${s.ride[u.id] ? " checked" : ""}><span class="name">${esc(u.name)}</span><span class="soft small">${f(E.spOf(g, u))} SP</span></label>`).join("")}</div>${doing(t, "ride", "Send them")}` : `<p class="soft small">${s.tfrom ? "No units there." : "Enter the hex they leave."}</p>`}</section>${lineView(g)}`;
  }
  const aboard = () => (s.tfrom ? unitsAt(s.tfrom).filter((u) => !["convoy", "squad"].includes(u.cls)) : []), riding = () => E.railTroops(game(), { ids: aboard().filter((u) => s.ride[u.id]).map((u) => u.id), to: s.tto || "", dir: s.tway || "west" });
  /** D3714 D3713 D3712 written as D3714-D3712. */
  function short(list) {
    const out = []; let i = 0; while (i < list.length) { let j = i; const way = list[i + 1] && list[i + 1].slice(0, 3) === list[i].slice(0, 3) ? Math.sign(+list[i + 1].slice(3) - +list[i].slice(3)) : 0; while (way && list[j + 1] && list[j + 1].slice(0, 3) === list[i].slice(0, 3) && +list[j + 1].slice(3) - +list[j].slice(3) === way) j++; out.push(j > i + 1 ? `${list[i]}-${list[j]}` : list.slice(i, j + 1).join(" ")); i = j + 1; } return out.join(" ");
  }
  const lineText = (i) => (s.line[i] != null ? s.line[i] : short(E.railBook(game()).line[i] || [])), setLine = (i) => E.setLine(game(), { at: +i, text: lineText(i) }), holder = () => E.setHolder(game(), { from: s.hfrom || "", to: s.hto || "", all: !!s.hall, foe: (s.hwho || "foe") === "foe" });
  function lineView(g) {
    const book = E.railBook(g).line, net = E.railNet(g), all = [...net.near.keys()], dry = all.filter((x) => !net.wet.has(x) && !net.cut.has(x) && !net.foe.has(x)), n = book.length;
    return `<section class="panel" style="max-width:56rem;margin-top:1rem"><h2>The line</h2>${n || all.length ? `<div class="big"><div>Hexes<span class="num">${f(all.length)}</span></div><div>${E.railWater(g) ? "Give water" : "Joined to a city"}<span class="num">${f(net.wet.size)}</span></div><div>Destroyed<span class="num">${f(net.cut.size)}</span></div><div>Enemy-held<span class="num">${f(net.foe.size)}</span></div></div>` : ""}
      ${n ? `${dry.length ? `<p class="small">Cut off from every Major City you hold, so no water: ${esc(short(dry))}${cite("52.25")}</p>` : ""}${net.foe.size ? `<p class="small">Held by the enemy: ${esc(short([...net.foe]))}</p>` : ""}${net.cut.size ? `<p class="small">Destroyed: ${esc([...net.cut].join(", "))}. Repair them on the Construction tab.</p>` : ""}` : `<p class="soft small">The app then knows which hexes give water and where trains can go. Until a line is recorded it trusts the hexes marked as a working railroad. Hexes you build are added by themselves.${cite("52.22 to 52.25")}</p><div class="row"><button data-act="s-printed" data-k="sprint">Use the printed line, Alexandria to Mersa Matruh</button></div>`}
      ${[...Array(n + 1).keys()].map((i) => { const open = `<label class="f" style="display:block">${i < n ? `Line ${i + 1}` : n ? "Another line" : "Hexes in order"}<textarea rows="2" style="width:100%" data-sf="line.${i}" data-k="ln${i}" placeholder="E3613 E3612-E3601 D3733">${esc(lineText(i))}</textarea></label><p class="soft small">A dash runs along one row, such as D3714-D3710. Empty the box to remove a line.</p>${s.line[i] != null ? doing(setLine(i), `line:${i}`, "Record the line") : ""}`; return i < n || !n ? open : `<details data-keep="nextline"${h.isOpen("nextline")}><summary>Add another line</summary>${open}</details>`; }).join("")}
      ${all.length ? `<h3>Who holds it${cite("8.78, 54.41")}</h3><p class="soft small">A hex belongs to the side whose land combat unit passed through it last.</p><div class="row">${txt("hfrom", "From", s.hall ? "disabled" : "")}${txt("hto", "To, if a stretch", s.hall ? "disabled" : "")}${sel("hwho", "Held by", [["foe", "The enemy"], ["us", "Us"]])}${tick("hall", "The whole line")}</div>${s.hall || s.hfrom ? doing(holder(), "holder", "Record it") : ""}` : ""}</section>`;
  }

  /* ---------- prisoners (28) ---------- */
  const infantry = () => Object.values(game().units).filter((u) => u.cls === "infantry" && !u.hq && !u.rp && E.validHex(E.topOf(game(), u).hex)), C = () => s.cap;
  const CAPTIVE = [["form", "Form guards"], ["back", "Send guards back to their unit"], ["take", "Take new prisoners"], ["gear", "Take guns, vehicles or trucks"], ["first", "Move new prisoners, free, up to 3 hexes"], ["march", "March or deliver prisoners"], ["escape", "Prisoners escaped"], ["give", "Our units surrender"]], SIX = [["", "Not tried"], ...DICE.slice(1)];
  const GEAR = () => { const cw = game().side === "cw"; return [["", "Choose"], ["truck:light", "Light trucks"], ["truck:medium", "Medium trucks"], ["truck:heavy", "Heavy trucks"], ...Object.entries(REF.weapons).filter(([k]) => k.startsWith("cw|") !== cw).map(([k, w]) => [k, w.name]).sort((a, b) => a[1].localeCompare(b[1]))]; };
  const captive = () => { const c = C(), g = game(), n = Math.round(+c.n || 0); return { form: () => E.formGuards(g, { id: c.unit, n }), back: () => E.formGuards(g, { id: c.unit, n, back: true }), take: () => E.takePrisoners(g, { n, hex: c.to || "", from: c.from || "" }), gear: () => E.takeGear(g, { hex: c.from || "", type: c.type || "", n }), first: () => E.marchPrisoners(g, { from: c.from || "", to: c.to || "", n, guards: +c.guards || 0, free: true }), march: () => E.marchPrisoners(g, { from: c.from || "", to: c.to || "", n, guards: +c.guards || 0, cp: +c.cp || 0 }), escape: () => E.escapePrisoners(g, { hex: c.from || "", n }), give: () => E.surrender(g, { ids: Object.keys(c.out).filter((id) => c.out[id] && g.units[id]), forced: !!c.forced, guns: +c.gd || 0, trucks: +c.td || 0 }) }[c.way](); };
  function captivesView() {
    const g = game(), c = C(), camps = Object.entries(g.places || {}).filter(([, p]) => p.prisoners || p.guards).sort(), sent = (g.supply || {}).sent || 0, ax = g.side === "ax";
    if (["form", "back"].includes(c.way) && !infantry().some((u) => u.id === c.unit)) c.unit = (infantry()[0] || {}).id || "";
    const here = c.way === "give" && c.from ? unitsAt(c.from) : [], a = c.way === "give" && !here.length ? null : captive();
    const fields = { form: () => pickUnit("cap.unit", "From", infantry()) + num("cap.n", "TOE points"), back: () => pickUnit("cap.unit", "To", infantry()) + num("cap.n", "Guard Points"), take: () => num("cap.n", "Infantry TOE captured") + txt("cap.from", "Hex of the fight") + txt("cap.to", "Hold them at"),
      gear: () => txt("cap.from", "Hex") + sel("cap.type", "What", GEAR()) + num("cap.n", "Points"),
      first: () => txt("cap.from", "From") + txt("cap.to", "To") + num("cap.n", "Prisoner Points") + num("cap.guards", "Guard Points"), march: () => txt("cap.from", "From") + (ax ? `<label class="f">To<input class="hex" maxlength="6" data-sf="cap.to" data-k="scap.to" value="${esc(c.to)}" placeholder="Sirte"></label>` : txt("cap.to", "To")) + num("cap.n", "Prisoner Points") + num("cap.guards", "Guard Points with them") + num("cap.cp", "CP of the route"),
      escape: () => txt("cap.from", "Hex") + num("cap.n", "Prisoner Points"), give: () => txt("cap.from", "Hex") }[c.way]();
    return `<div class="cols two"><section class="panel"><h2>Prisoners and guards</h2><p class="soft small">Prisoners eat 1 stores for every 5 points each stage, issued with water. A camp needs 1 Guard Point and holds at most 40.${cite("28.14 to 28.17")}</p>${camps.length ? `<div class="scroll"><table><tr><th>Hex</th><th class="n">Prisoners</th><th class="n">Guards</th><th>Fed from</th></tr>${camps.map(([x, p]) => `<tr><td>${esc(x)} <span class="soft small">${esc(place(x))}</span></td><td class="n${p.prisoners > 40 ? " err" : ""}">${f(p.prisoners || 0)}</td><td class="n${p.prisoners && !p.guards ? " err" : ""}">${f(p.guards || 0)}</td><td>${esc(p.feed || x)}</td></tr>`).join("")}</table></div>` : `<p class="empty">None held.</p>`}${sent ? `<p>${f(sent)} Prisoner Point${sent === 1 ? "" : "s"} delivered so far.</p>` : ""}</section>
      <section class="panel"><h2>What happens</h2><div class="row">${sel("cap.way", "Action", CAPTIVE)}${fields}</div>${c.way === "march" ? `<p class="soft small">They walk at 8 CP in your convoy movement, with 1 Guard Point for every 5. They leave the game at ${ax ? "the Sirte box: type Sirte" : "Alexandria or Cairo"}.${cite("28.13, 28.16")}</p>` : ""}
      ${c.way === "give" ? `${here.length ? `<div class="chips"><button class="link" data-act="s-all">Choose all</button></div><div class="pick" style="max-height:16rem">${here.map((u) => `<label><input type="checkbox" data-sf="cap.out.${u.id}" data-k="gv${u.id}"${c.out[u.id] ? " checked" : ""}><span class="name">${esc(u.name)}</span><span class="soft small">${f(E.toeOf(u))} TOE</span></label>`).join("")}</div>` : `<p class="soft small">Enter the hex of the units.</p>`}<div class="chips">${tick("cap.forced", "Forced: by an assault, morale, or 26 or more Disorganization")}</div>${c.forced ? "" : `<p class="soft small">You may first try to destroy equipment. One die for tanks and guns, one for trucks.${cite("17.55, 17.56")}</p><div class="row">${sel("cap.gd", "Tanks and guns", SIX)}<button data-act="s-die" data-id="cap.gd">Roll</button>${sel("cap.td", "Trucks", SIX)}<button data-act="s-die" data-id="cap.td">Roll</button></div>`}` : ""}${a ? doing(a, "captive", c.way === "give" ? "Surrender them" : "Record it") : ""}</section></div>`;
  }

  /* ---------- outlook ---------- */
  const lookArgs = () => { const L = s.look; return { turns: Math.min(20, Math.max(1, Math.round(+L.turns || 1))), moves: +L.moves || 0, wet: Math.min(3, +L.wet || 0), ammo: +L.ammo || 0 }; };
  function outlookView() {
    const g = game(), o = E.outlook(g, lookArgs()), ax = g.side === "ax", lasts = (r, x) => (r.last[x] == null ? "" : r.last[x] === Infinity ? "no limit" : r.last[x] >= 60 ? "60+" : f(r.last[x]));
    const bad = (r, x) => (r.short[x] > 0 ? ' class="n err"' : ' class="n"'), n = lookArgs().turns;
    return `<section class="panel"><h2>What the army needs</h2><p class="soft small">Counts what is in each hex, on the trucks of units there and in their tanks. Convoy cargo and planned sea convoys stand apart, because they are not where the troops are yet. It assumes normal weather. Hot weather doubles water.</p><div class="row">${num("look.turns", "Game-Turns ahead", 'max="20"')}${num("look.moves", "Full moves a turn", 'step="0.5"')}${num("look.wet", "Stages a turn vehicles run", 'max="3"')}${num("look.ammo", "Ammunition a turn, whole army")}</div>
      <div class="scroll" style="margin-top:.8rem"><table><tr><th>Whole army, ${count(n, "turn", "turns")}</th><th class="n">Needed</th><th class="n">With the troops</th><th class="n">On convoys</th>${ax ? `<th class="n">Tripoli and Tunis</th><th class="n">Planned by sea</th>` : ""}<th class="n">Short where it is needed</th></tr>${E.SUPPLIES.map((x) => { const t = o.total[x], miss = x === "ammo" ? (t.free ? 0 : Math.max(0, t.need - t.have)) : o.list.reduce((n, r) => n + (r.short[x] || 0), 0); return `<tr><td>${cap(E.supplyNames[x])}</td><td class="n">${f(Math.ceil(t.need))}</td><td class="n">${f(Math.floor(t.have))}${t.free ? "<br><span class=\"soft small\">and sources without limit</span>" : ""}</td><td class="n">${f(t.trucks)}</td>${ax ? `<td class="n">${x === "water" ? "no limit" : f(o.box[x] || 0)}</td><td class="n">${f(t.sea)}</td>` : ""}<td class="n${miss > 0 ? " err" : ""}">${miss > 0 ? f(Math.ceil(miss)) : "none"}</td></tr>`; }).join("")}</table></div>
      <p class="small">Convoy Truck Points: ${f(o.trucks.all)}. Empty ${f(o.trucks.idle)}, loaded ${f(o.trucks.loaded)}, broken down ${f(o.trucks.down)}.</p>
      <h3>Hex by hex</h3>${o.list.length ? `<div class="scroll"><table><tr><th>Hex</th><th class="n">Stores last</th><th class="n">short</th><th class="n">Water lasts</th><th class="n">short</th><th class="n">Fuel lasts</th><th class="n">short</th><th></th></tr>${o.list.map((r) => `<tr><td>${esc(r.hex)} <span class="soft small">${esc(place(r.hex))}</span></td>${["stores", "water", "fuel"].map((x) => `<td${bad(r, x)}>${lasts(r, x)}</td><td${bad(r, x)}>${r.short[x] > 0 ? f(Math.ceil(r.short[x])) : ""}</td>`).join("")}<td>${["stores", "water", "fuel"].some((x) => r.short[x] > 0) ? `<button class="link" data-act="s-bring" data-id="${esc(r.hex)}">What would it take?</button>` : ""}</td></tr>`).join("")}</table></div><p class="soft small">In Game-Turns, with nothing arriving. Weekly evaporation is counted.</p>` : `<p class="empty">Place units first.</p>`}</section>`;
  }

  const JOBS = {
    share: () => sharing(s.hex), ride: riding, holder, captive,
    work: () => WORKS[s.work](game(), s.hex), week, water: waterNow, convoy: newC, load, give, rail,
    close: () => E.closeRail(game()), sets: () => E.rollingStock(game(), { hex: s.stockhex || "" }),
  };
  const AFTER = {
    share: () => { s.share = {}; s.seq = []; }, ride: () => { s.ride = {}; }, holder: () => { s.hfrom = s.hto = ""; s.hall = false; }, captive: () => { s.cap = { ...fresh().cap, way: s.cap.way }; },
    work: () => { clearTicks(); s.got = {}; }, week: () => { s.stores = {}; s.pasta = {}; }, water: () => { s.dry = {}; }, convoy: () => { s.trucks = {}; s.cname = ""; },
    load: () => { s.amt = {}; s.loadFree = false; }, give: () => { s.part = {}; s.cut = {}; }, rail: () => { s.rn = ""; }, close: () => {}, sets: () => {},
  };
  return {
    tab() {
      reset(game()); const due = E.dueNow(game());
      return `<div class="row views">${VIEWS.map(([k, t]) => `<button data-act="s-view" data-id="${k}"${s.view === k ? ' aria-pressed="true"' : ""}>${t}${due.includes(k) ? " (due)" : ""}</button>`).join("")}</div>${{ hexes: hexesView, stores: storesView, water: waterView, trucks: trucksView, rail: railView, captives: captivesView, outlook: outlookView }[s.view]()}`;
    },
    show(hex) { s.hex = hex; },
    act: {
      "s-view": (k) => { reset(game()); s.view = k; h.render(); }, "s-up": (id) => { const units = sharing(s.hex).units.map((u) => u.id), i = units.indexOf(id); if (i > 0) { units.splice(i, 1); units.splice(i - 1, 0, id); s.seq = units; } h.render(); }, "s-all": () => { for (const u of unitsAt(s.cap.from)) s.cap.out[u.id] = true; h.render(); },
      "s-bring": (hex) => { const r = E.outlook(game(), lookArgs()).list.find((x) => x.hex === hex); s.plan = { ...s.plan, ...Object.fromEntries(["stores", "water", "fuel"].map((x) => [x, Math.ceil(r.short[x]) || ""])) }; s.view = "trucks"; h.render(); toast(`The shortage at ${hex} is filled in. Add the CP of the route.`); }, "s-hex": (x) => { s.hex = x; s.share = {}; s.seq = []; clearTicks(); h.render(); }, "s-unit": (id) => h.openUnit(id),
      "s-die": (path) => { const k = path.split("."), end = k.pop(); k.reduce((o, x) => o[x], s)[end] = 1 + Math.floor(Math.random() * 6); h.render(); },
      "s-printed": () => { s.line[0] = short(E.map.printedLine()); h.render(); },
      "s-do": (name) => { try { const line = /^line:/.test(name) ? name.slice(5) : null, a = line != null ? setLine(line) : JOBS[name](), bad = broken(a); if (bad && bad !== seen[name]) { h.render(); return toast(a.issues.find((i) => i.level === "illegal").text); } const next = E.enact(game(), a); if (line != null) s.line = {}; else AFTER[name](); setGame(next); toast(a.title); } catch (e) { toast(e.message); } },
    },
    /** Handles a change event; true when it was one of ours. */
    change(el) {
      const d = el.dataset;
      if (d.sf) {
        const k = d.sf.split("."), end = k.pop(), o = k.reduce((x, y) => (x[y] = x[y] || {}), s);
        o[end] = el.type === "checkbox" ? el.checked : el.type === "number" ? (el.value === "" ? "" : Math.max(0, +el.value || 0)) : d.hex != null ? E.normHex(el.value) : el.value;
        if (d.sf === "work") s.die = s.second = ""; later(); return true;
      }
      if (d.pick) { const v = d.pick === "stores" ? el.value : el.checked; s[d.pick][d.id] = d.pick === "dry" ? !v : v; later(); return true; }
      if (d.place) {
        const hex = s.hex, k = d.place; let v = el.type === "number" ? Math.round(Math.max(0, +el.value || 0)) : el.value;
        if (k === "feed") { v = E.normHex(v); if (v && !E.validHex(v)) { toast("Hex numbers are a map letter A to E and four digits, such as C4807."); later(); return true; } }
        const name = { kind: "place", dump: "dump", well: "well", pipe: "water line", repair: "repair facility", guards: "Guard Points", prisoners: "Prisoner Points", feed: "fed from" }[k];
        edit(`${hex}: ${name} ${k === "repair" ? { "": "as the rules", none: "none", temp: "Temporary", major: "Major" }[v] : v === "" ? "none" : v}`, (n) => { n.places = n.places || {}; n.places[hex] = { ...(n.places[hex] || {}), [k]: v }; });
        return true;
      }
      return false;
    },
  };
};
