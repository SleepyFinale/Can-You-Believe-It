/* The Set-up tab: place a scenario's printed units, trucks and supplies before play. Arithmetic is in setup.js. */
window.CNASetupUI = function (h) {
  "use strict";
  const E = window.CNA, REF = E.REF, f = E.fmt, { esc, opts, cite, check, toast, setGame } = h, game = () => h.game(), U = REF.units, SIZE = { light: "Light", medium: "Medium", heavy: "Heavy" };
  const LEVEL = { stop: "Needed", illegal: "Not allowed", cost: "Limit", note: "Note" }, NAMES = E.supplyNames, BOXES = ["Tripoli", "Tripolitania", "Tunis"], none = (o) => !Object.values(o).some((x) => x > 0);
  const fresh = () => ({ at: {}, split: {}, pick: {}, maybe: {}, green: {}, site: { type: "", hex: "" }, pool: {}, load: { ids: {}, light: "", medium: "", heavy: "" }, dump: {} });
  let s = fresh(), last = "", seen = {};
  const sync = (g) => { if (last !== g.id) { last = g.id; s = fresh(); seen = {}; } };
  /* Every field names the path of its value in `s`. */
  const val = (p) => p.reduce((o, k) => (o == null ? o : o[k]), s), bind = (p) => { const k = esc(JSON.stringify(p)); return `data-zf="${k}" data-k="z${k}"`; };
  const put = (p, v) => { let o = s; for (const k of p.slice(0, -1)) o = o[k] = o[k] || {}; o[p[p.length - 1]] = v; };
  const box = (p, label, hint = "") => `<label class="f">${label}<input class="hex" maxlength="6" ${bind(p)} value="${esc(val(p) || "")}" placeholder="${esc(hint)}"></label>`, num = (p, label) => `<label class="f">${label}<input class="n" type="number" min="0" ${bind(p)} value="${esc(val(p) == null ? "" : val(p))}"></label>`;
  const sel = (p, label, list, now) => `<label class="f">${label}<select ${bind(p)}>${opts(list, now == null ? val(p) || "" : now)}</select></label>`, tick = (p, label, now) => check(bind(p), now == null ? !!val(p) : now, label);
  const say = (list) => (list.length ? `<ul class="issues">${list.map((i) => `<li class="${i.level === "stop" ? "unknown" : i.level}"><b>${LEVEL[i.level] || "Check"}</b>${esc(i.text)}${cite(i.cite)}</li>`).join("")}</ul>` : "");
  const button = (a, name, id, label) => `${say(a.issues)}<div class="row"><button class="main" data-act="z-do" data-id="${esc(name + ":" + id)}"${a.blocked ? " disabled" : ""}>${label}</button></div>`;
  const keep = (id, head, body) => `<details data-keep="z${esc(id)}"${h.isOpen(`z${id}`)}><summary>${head}</summary>${body}</details>`;
  const spots = (r) => (r.place ? `${r.place}${r.hexes && r.hexes.length ? ` (${r.hexes.join(", ")})` : ""}` : r.area || (r.hexes || []).join(", ") || (r.units[0] ? U[r.units[0][0]].name : "Other")), title = (r) => `${r.near ? `Within ${r.near === 1 ? "one hex" : `${f(r.near)} hexes`} of ` : ""}${spots(r)}`;

  /* ---------- what each button would do ---------- */
  const greenOf = (r) => (s.green[r.id] == null ? E.setupLearning(r) : s.green[r.id]);
  const picks = (g, r) => { const now = new Set(Object.values(g.units).map((u) => u.ref)); return Object.keys(s.pick[r.id] || {}).filter((k) => s.pick[r.id][k] && !now.has(k)); };
  const rowAct = (g, r) => E.placeRow(g, r.id, { at: s.at[r.id], split: s.split[r.id], pick: picks(g, r), maybe: s.maybe[r.id], green: greenOf(r) });
  const poolAct = (g, x) => { const p = s.pool[x.id] || {}; return E.handOut(g, { id: x.id, to: p.to === "hex" || !p.to ? p.hex || "" : p.to, trucks: p }); };
  const loadIds = (g) => Object.keys(s.load.ids).filter((k) => s.load.ids[k] && g.units[k]);
  const dumpAct = (g, x) => E.placeDumps(g, x.id, draft(x).map((d) => (d.dummy ? { hex: d.hex, dummy: true } : d))), allAct = (g) => E.setAll(g, { green: s.green });
  /** The lines being filled in for a pool. The hexes the scenario names come first. */
  function draft(x) { const sham = E.dummiesLeft(game(), x); if (!s.dump[x.id]) s.dump[x.id] = none(E.supplyRest(game(), x)) ? Array.from({ length: sham }, () => ({ hex: "", dummy: true })) : [...((x.hexes || []).length && !E.dumpsOf(game(), x.id).length ? x.hexes : [""]).map((hex) => ({ hex })), ...(["pool"].includes(x.kind) && !(x.hexes || []).length ? [{ hex: "" }, { hex: "" }] : [])]; return s.dump[x.id]; }

  /* ---------- units ---------- */
  const unitLine = (r) => { const top = r.units.filter((u) => !u[1]); return top.map(([k]) => { const n = E.setupParts(r).find((p) => p.key === k).keys.length - 1; return `${esc(U[k].name)}${n ? ` <span class="soft">+ ${f(n)}</span>` : ""}`; }).join(", "); };
  function where(g, r) {
    if (r.box) return `<p class="small">Starts in ${esc(r.box)}, off the map.</p>`;
    const picked = picks(g, r), row = { ...r, units: [...r.units, ...picked.map((k) => [k, null]), ...(s.maybe[r.id] && r.maybe ? [[r.maybe, null]] : [])] };
    const parts = E.setupParts(row, s.split[r.id] || []).map((p) => ({ key: p.key, n: p.keys.length, can: p.can, from: p.from })); if (r.squads && r.hexes.length > 1) parts.push({ key: "squads", n: r.squads });
    if (!parts.length) return ""; if (r.hexes.length === 1 && !r.near) return `<p class="small">All start in ${esc(r.hexes[0])}.</p>`;
    const choose = (p) => { const path = ["at", r.id, p.key]; if (E.needsHost(r)) return sel(path, "With", [["", "Choose a division"], ...E.setupHosts(g).map((u) => [u.id, u.name])]); if (r.hexes.length > 1 && !r.near) return sel(path, "Hex", p.key === "squads" ? r.hexes.map((x) => [x, x]) : [["", "Choose"], ...r.hexes.map((x) => [x, x])], p.key === "squads" ? val(path) || r.hexes[0] : null); return box(path, "Hex", r.hexes[0] || "C4807"); };
    return `${parts.length > 1 && !E.needsHost(r) ? `<div class="row">${box(["same", r.id], "One hex for all", r.hexes[0] || "C4807")}<button data-act="z-same" data-id="${esc(r.id)}">Fill in</button></div>` : ""}<div class="scroll"><table>${parts.map((p) => `<tr><td>${esc(p.key === "squads" ? `${f(r.squads)} tank squadron${r.squads > 1 ? "s" : ""}` : U[p.key].name)}${p.n > 1 && p.key !== "squads" ? ` <span class="soft small">and ${f(p.n - 1)} under it</span>` : ""}</td><td>${choose(p)}</td><td>${p.can ? `<button class="link" data-act="z-split" data-id="${esc(JSON.stringify([r.id, p.key]))}">Place its parts separately</button>` : p.from ? `<button class="link" data-act="z-split" data-id="${esc(JSON.stringify([r.id, p.from]))}">Keep together</button>` : ""}</td></tr>`).join("")}</table></div>`;
  }
  function rowCard(g, r) {
    const raw = E.setupRaw(r), now = new Set(Object.values(g.units).map((u) => u.ref)), pick = r.pick;
    return keep(r.id, `<b>${esc(title(r))}</b>${cite(r.case)}`, `<p class="small">${unitLine(r)}${r.trucks && !none(r.trucks) ? `. First Line trucks: ${esc(E.truckText(r.trucks))}` : ""}</p>${(r.note || []).map((t) => `<p class="soft small">${esc(t)}</p>`).join("")}
      ${pick ? `<p class="small">Choose ${pick.n === 1 ? "one" : f(pick.n)}:</p><div class="chips">${pick.from.filter((k) => !now.has(k)).map((k) => tick(["pick", r.id, k], esc(U[k].name))).join("")}</div>` : ""}
      ${r.maybe ? `<div class="chips">${tick(["maybe", r.id], `Use ${esc(U[r.maybe].name)}, the likely unit`)}</div>` : ""}${raw.length ? `<div class="chips">${tick(["green", r.id], `Units with an untrained rating start untrained (${f(raw.length)})`, greenOf(r))}</div>` : ""}
      ${where(g, r)}${button(rowAct(g, r), "row", r.id, "Place these")}`);
  }

  /* ---------- trucks ---------- */
  function poolCard(g, x) {
    const p = s.pool[x.id] || {}, hexes = x.use === "air" ? E.fieldList(g) : x.hexes || [], units = Object.values(g.units).filter((u) => !u.parent && u.cls !== "convoy" && u.cls !== "squad" && (u.hex || u.camp) && (x.use !== "line" || u.nat === "Italian")).sort((a, b) => a.name.localeCompare(b.name)), boxes = g.side === "ax" ? BOXES.filter((b) => !x.box || b === x.box) : [];
    const list = [...(x.box || x.use === "line" ? [] : [["hex", "A hex, as a convoy"]]), ...boxes.filter(() => x.use === "any" || x.box).map((b) => [b, `${b}, off the map`]), ...(x.use === "air" ? [] : units.map((u) => [u.id, `${u.name}, ${u.hex || u.camp}`]))], to = list.some((y) => y[0] === p.to) ? p.to : (list[0] || [""])[0]; if (to !== (p.to || "")) put(["pool", x.id, "to"], to);
    return keep(x.id, `<b>${esc(x.where)}</b>${x.use === "air" ? " (for air facilities)" : ""}: ${esc(E.truckText(E.poolRest(g, x)))} left${cite(x.case)}`, `${x.note ? `<p class="soft small">${esc(x.note)}</p>` : ""}<div class="row">${sel(["pool", x.id, "to"], "To", list.length ? list : [["", "Place units first"]], to)}${to === "hex" ? hexes.length ? sel(["pool", x.id, "hex"], "Hex", [["", "Choose"], ...hexes.map((y) => [y, h.place(y) ? `${y}, ${h.place(y)}` : y])]) : box(["pool", x.id, "hex"], "Hex") : ""}${E.TRUCKS.map((t) => num(["pool", x.id, t], SIZE[t])).join("")}<button data-act="z-rest" data-id="${esc(x.id)}">All that is left</button></div>${button(poolAct(g, x), "pool", x.id, "Place trucks")}`);
  }
  function loading(g) {
    const list = Object.values(g.units).filter((u) => E.truckTotal(u) > 0 && !E.SUPPLIES.some((x) => u.cargo[x] > 0)).sort((a, b) => (b.cls === "convoy") - (a.cls === "convoy") || a.name.localeCompare(b.name)); if (!list.length) return "";
    const pick = [["", "Leave empty"], ...E.SUPPLIES.map((x) => [x, NAMES[x][0].toUpperCase() + NAMES[x].slice(1)])];
    return keep("load", "<b>Load trucks for free</b>", `<p class="soft small">Trucks may start full of anything, on top of the supplies the scenario lists.${cite("59.45")}</p><div class="chips">${list.map((u) => tick(["load", "ids", u.id], `${esc(u.name)}, ${esc(E.campOf(g, u) || "not placed")} <span class="soft">(${esc(E.truckText(u.trucks))})</span>`)).join("")}</div><div class="row">${E.TRUCKS.map((t) => sel(["load", t], `${SIZE[t]} trucks`, pick)).join("")}</div>${button(E.loadTrucks(g, loadIds(g), s.load), "load", "", "Load them")}`);
  }

  /* ---------- supplies ---------- */
  function dumpCard(g, x) {
    const done = E.dumpsOf(g, x.id), used = E.SUPPLIES.filter((k) => x.n[k] > 0), c = E.dumpCounters(g, x), fixed = ["fixed", "per_facility"].includes(x.kind);
    if (fixed) return keep(x.id, `<b>${esc(x.name)}</b>: ${esc(E.stockText(x.n))}${x.kind === "per_facility" ? " each" : ""}${cite(x.case)}`, `<p class="small">${esc(E.fixedDumps(g, x).map((d) => d.hex).join(", "))}</p>${x.note ? `<p class="soft small">${esc(x.note)}</p>` : ""}${E.sitesAwaited(g, x) ? `<p class="small">Record the air facilities you site first. Each then gets its supplies here.</p>` : ""}${E.fixedDumps(g, x).some((d) => E.strangeStock(g, d.hex)) ? `<div class="row"><button data-act="z-do" data-id="have:${esc(x.id)}">These are already there</button></div>` : ""}${!E.fixedDumps(g, x).length ? "" : button(E.placeDumps(g, x.id, E.fixedDumps(g, x)), "fixed", x.id, "Place these")}`);
    const rows = draft(x), path = (i, k) => ["dump", x.id, i, k];
    return keep(x.id, `<b>${esc(x.name)}</b>: ${esc(E.stockText(E.supplyRest(g, x)))} left${E.dummiesLeft(g, x) ? `, and ${E.dummiesLeft(g, x)} ${E.dummiesLeft(g, x) > 1 ? "dummies" : "dummy"}` : ""}${cite(x.case)}`, `${x.text ? `<p class="small">${esc(x.text)}.</p>` : ""}${x.note ? `<p class="soft small">${esc(x.note)}</p>` : ""}${c.real && x.kind === "pool" ? `<p class="small">${f(c.real)} real dump${c.real > 1 ? "s" : ""}${c.dummy ? ` and ${f(c.dummy)} ${c.dummy > 1 ? "dummies" : "dummy"}` : ""}${c.ids.length > 1 ? " over both groups of dumps" : ""}.</p>` : ""}
      ${x.kind === "air_pool" ? `<p class="small">Our air facilities: ${esc(E.fieldList(g).map((y) => (h.place(y) ? `${y} ${h.place(y)}` : y)).join(", ") || "none recorded yet")}.</p>` : ""}${done.length ? `<p class="small">Placed: ${esc(done.map((d) => `${d.hex} (${d.dummy ? "dummy" : E.stockText(d)})`).join("; "))}.</p>` : ""}
      ${rows.map((_, i) => `<div class="row">${box(path(i, "hex"), "Hex")}${val(path(i, "dummy")) ? "" : used.map((k) => num(path(i, k), NAMES[k][0].toUpperCase() + NAMES[k].slice(1))).join("")}${c.dummy ? tick(path(i, "dummy"), "Dummy") : ""}</div>`).join("")}<div class="row"><button data-act="z-more" data-id="${esc(x.id)}">Add a line</button>${used.length ? `<button data-act="z-even" data-id="${esc(x.id)}">Share out evenly</button>` : ""}</div>${button(dumpAct(g, x), "dump", x.id, "Place these")}`);
  }

  const siteType = (left) => (left.sites.some((y) => y.type === s.site.type) ? s.site.type : (left.sites[0] || { type: "" }).type);

  /* ---------- the page ---------- */
  function tab() {
    const g = game(); sync(g); const x = E.setupOf(g), left = E.setupLeft(g), a = allAct(g), b = E.setupBook(g), auto = left.land.filter(E.fixedRow).length, notes = E.setupRows(g, x.rules), up = E.setupRows(g, x.upgrades || []), rows = E.setupRows(g, x.land), wait = left.supply.filter((y) => !E.fixedDumps(g, y).length), done = !left.land.length && !left.trucks.length && !left.supply.length && !left.others.length && !left.sites.some((y) => y.open), guns = up.length && g.side === "cw" && !b.did.includes("guns");
    const told = rows.flatMap((r) => (r.note || []).map((t) => [r, t]));
    const later = left.land.filter((r) => !E.fixedRow(r)), now = left.land.filter(E.fixedRow);
    return `<div class="cols two"><div class="stackcol"><section class="panel"><h2>Set-up</h2>${done ? `<p>Everything the scenario lists is in place.</p>` : `<p>The scenario fixes most positions. Place those in one step, then settle the ones left to you.</p>`}
        ${a.blocked ? "" : `<p class="small">In this step: ${[auto && `${f(auto)} group${auto > 1 ? "s" : ""} of units`, left.supply.length > wait.length && "supplies at named places", ...left.others.map((o) => o.name.toLowerCase())].filter(Boolean).join(", ")}.</p>${button(a, "all", "", "Place everything that is fixed")}`}
        <p class="soft small">Units start with full fuel tanks, which the rules leave open. Planes and pilots are set on the Air page.${b.did.includes("skip") || done ? "" : ` <button class="link" data-act="z-do" data-id="skip:">I set this game up by hand</button>`}</p></section>
      ${E.blankUnits(g).length ? `<section class="panel"><h2>Divisions without printed strength</h2><p class="small">The rules leave out the strength of ${f(E.blankUnits(g).length)} units here, in ${esc([...new Set(E.blankUnits(g).map((u) => E.REF.units[u.ref].sheet.replace(/ \(.*/, "")))].join(" and "))}. You can enter it by hand on the Forces page, or let the similar Sabratha Division stand in. Agree on it with your opponent.</p>${button(E.standIn(g), "blank", "", "Use the Sabratha Division's figures")}</section>` : ""}
      <section class="panel"><h2>Units to place</h2>${later.length ? later.map((r) => rowCard(g, r)).join("") : `<p class="empty">None are left to you.</p>`}${now.length ? keep("fixedrows", `Fixed positions, one by one (${f(now.length)})`, now.map((r) => rowCard(g, r)).join("")) : ""}<p class="soft small">${f(rows.length - left.land.length)} of ${f(rows.length)} entries are done. Units in the same hex may be attached to each other as you like, on the Forces page.${cite("59.2")}</p>
        ${left.hand.length ? `<h3>Enter by hand</h3><ul class="small">${left.hand.map((r) => `<li>${esc(title(r))}: ${esc(r.hand.join(", "))}</li>`).join("")}</ul>` : ""}${told.length ? keep("notes", `Notes on the printed lists (${f(told.length)})`, `<ul class="small">${told.map(([r, t]) => `<li>${esc(title(r))}: ${esc(t)}</li>`).join("")}</ul>`) : ""}</section></div>
      <div class="stackcol"><section class="panel"><h2>Trucks to place</h2>${left.trucks.length ? left.trucks.map((y) => poolCard(g, y)).join("") : `<p class="empty">All are placed.</p>`}${loading(g)}</section>
      ${left.sites.length ? `<section class="panel"><h2>Air facilities to site</h2><ul class="small">${left.sites.map((y) => `<li><b>${esc(y.type[0].toUpperCase() + y.type.slice(1))}:</b> ${y.left ? `${f(y.left)} to place` : `number unclear in print${y.have ? `, ${f(y.have)} recorded` : ""}`}. ${esc(y.where)}.${y.note ? ` ${esc(y.note)}` : ""}</li>`).join("")}</ul><div class="row">${sel(["site", "type"], "Kind", left.sites.map((y) => [y.type, y.type]), siteType(left))}${box(["site", "hex"], "Hex")}</div>${button(E.placeSite(g, { type: siteType(left), hex: s.site.hex }), "site", "", "Record it")}</section>` : ""}
      <section class="panel"><h2>Supplies to place</h2>${left.supply.length ? left.supply.map((y) => dumpCard(g, y)).join("") : `<p class="empty">All are placed.</p>`}</section>
      ${notes.length || up.length ? `<section class="panel"><h2>Rules of this scenario</h2><ul class="small">${notes.map((r) => `<li>${esc(r.text)}${cite(r.case)}</li>`).join("")}</ul>${up.length ? `<h3>Changes you may make first</h3><ul class="small">${up.map((r) => `<li>${esc(r.text)}${cite(r.case)}</li>`).join("")}</ul>${guns ? button(E.upgradeGuns(g), "guns", "", "Add the 6-pounders to infantry and change old guns") : ""}` : ""}</section>` : ""}</div></div>`;
  }
  const find = (g, k, id) => E.setupRows(g, E.setupOf(g)[k]).find((x) => x.id === id);
  function doIt(id) {
    const g = game(), [what, key] = [id.slice(0, id.indexOf(":")), id.slice(id.indexOf(":") + 1)];
    const a = { all: () => allAct(g), blank: () => E.standIn(g), row: () => rowAct(g, find(g, "land", key)), pool: () => poolAct(g, find(g, "trucks", key)), load: () => E.loadTrucks(g, loadIds(g), s.load), dump: () => dumpAct(g, find(g, "supply", key)), fixed: () => { const x = find(g, "supply", key); return E.placeDumps(g, key, E.fixedDumps(g, x)); }, have: () => E.placeDumps(g, key, E.fixedDumps(g, find(g, "supply", key)), { have: true }), site: () => E.placeSite(g, { type: siteType(E.setupLeft(g)), hex: s.site.hex }), guns: () => E.upgradeGuns(g), skip: () => E.setupByHand(g) }[what]();
    const bad = a.issues.filter((i) => i.level === "illegal").map((i) => i.text).join("|"); if (bad && seen[id] !== bad) { seen[id] = bad; return toast(`${a.issues.find((i) => i.level === "illegal").text} Press again to do it anyway.`); }
    const next = E.enact(g, a); delete seen[id]; if (what === "pool") { const p = s.pool[key]; for (const t of E.TRUCKS) p[t] = ""; } if (what === "dump") s.dump[key] = null; if (what === "load") s.load.ids = {}; if (what === "site") s.site.hex = ""; setGame(next); toast(a.title);
  }
  const safe = (fn) => (x) => { try { fn(x); } catch (e) { toast(e.message); } };
  return {
    tab, open: (g) => E.settingUp(g) && !E.setupBook(g).did.includes("skip") && E.setupDue(g).length > 0,
    act: {
      "z-do": safe(doIt),
      "z-split": (x) => { const [r, k] = JSON.parse(x), l = s.split[r] || []; s.split[r] = l.includes(k) ? l.filter((y) => y !== k) : [...l, k]; h.render(); },
      "z-same": (id) => { const g = game(), r = find(g, "land", id), hex = E.normHex(val(["same", id]) || ""); if (!E.validHex(hex)) return toast("Enter a hex, such as C4807."); const keys = [...E.setupParts(r, s.split[id] || []).map((p) => p.key), ...picks(g, r), ...(r.maybe ? [r.maybe] : [])]; for (const k of keys) put(["at", id, k], hex); h.render(); },
      "z-rest": (id) => { const g = game(), n = E.poolRest(g, find(g, "trucks", id)); for (const t of E.TRUCKS) put(["pool", id, t], n[t]); h.render(); },
      "z-more": (id) => { draft(find(game(), "supply", id)).push({ hex: "" }); h.render(); },
      "z-even": (id) => { const g = game(), x = find(g, "supply", id), n = E.supplyRest(g, x), l = draft(x).filter((d) => d.hex && !d.dummy); if (!l.length) return toast("Enter the hexes first."); for (const k of E.SUPPLIES) l.forEach((d, i) => { d[k] = Math.floor(n[k] / l.length) + (i < n[k] % l.length ? 1 : 0); }); h.render(); },
    },
    change(el) { if (!el.dataset.zf) return false; const p = JSON.parse(el.dataset.zf), v = el.type === "checkbox" ? el.checked : el.classList.contains("hex") ? E.normHex(el.value) || el.value.trim() : el.value; put(p, v); if (p[0] === "pool" && p[2] === "to") delete s.pool[p[1]].hex; h.later(); return true; },
  };
};
