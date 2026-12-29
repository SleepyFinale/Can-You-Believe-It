/* The Repair tab: broken-down vehicles, repair, towing. Arithmetic is in repair.js. */
window.CNARepairUI = function (h) {
  "use strict";
  const E = window.CNA, REF = E.REF, f = E.fmt, { esc, opts, cite, check, place, later, toast, setGame } = h, game = () => h.game();
  const HEXES = Object.entries(REF.terrain).filter(([, t]) => t.kind === "hex").map(([k, t]) => [k, t.name]), SIDES = Object.entries(REF.terrain).filter(([, t]) => t.kind === "hexside").map(([k, t]) => [k, t.name]);
  const PATHS = [["none", "Off road"], ["road", "Road"], ["track", "Track"], ["rail", "Railroad"]], WHERE = { field: "In the field", temp: "Temporary facility", major: "Major facility" };
  const LEVEL = { stop: "Needed", illegal: "Not allowed", cost: "Costs", note: "Note", unknown: "Check" }, SIZE = [["light", "Light first"], ["medium", "Medium first"], ["heavy", "Heavy first"]];
  const fresh = () => ({ hex: "", key: "", where: "", n: "", die: "", dice: "", pick: "medium", zoc: false, bombed: 0, alone: false, lots: {}, how: "phase", squad: "", startTerrain: "clear", steps: [E.newStep()], tzoc: false,
    addHex: "", addType: "", addN: "", addNat: "", addDead: false, sqHex: "" });
  let s = fresh(), last = "", seen = {};
  const d6 = () => 1 + Math.floor(Math.random() * 6), val = (p) => p.split(".").reduce((o, k) => (o == null ? o : o[k]), s);
  const at = (p, o = "") => `data-rf="${esc(p)}" data-k="r${esc(p)}" ${o}`;
  const num = (p, label, o = "", ph = "") => `<label class="f">${label}<input type="number" min="0" ${at(p, o)} placeholder="${esc(ph)}" value="${esc(val(p))}"></label>`;
  const txt = (p, label, ph = "") => `<label class="f">${label}<input class="hex" maxlength="6" ${at(p, "data-hex")} placeholder="${esc(ph)}" value="${esc(val(p))}"></label>`;
  const sel = (p, label, list) => `<label class="f">${label}<select ${at(p)}>${opts(list, val(p))}</select></label>`;
  const tick = (p, label) => check(at(p), val(p), label);
  const broken = (a) => a.issues.filter((i) => i.level === "illegal").map((i) => i.text).join("|");
  const doing = (a, name, label) => ((seen[name] = broken(a)), `${a.issues.length ? `<ul class="issues">${a.issues.map((i) => `<li class="${i.level === "stop" ? "unknown" : i.level}"><b>${LEVEL[i.level]}</b>${esc(i.text)}${cite(i.cite)}</li>`).join("")}</ul>` : ""}${a.lines.length ? `<ul class="small">${a.lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>` : ""}
    <div class="row"><button class="main" data-act="r-do" data-id="${name}"${a.blocked ? " disabled" : ""}>${a.legal || a.blocked ? label : "Do it anyway"}</button>${a.legal || a.blocked ? "" : `<span class="soft small">The log will say it broke the rules.</span>`}</div>`);
  /* A new game clears the form; a new stage clears dice and choices that belong to one phase. */
  function sync(g) {
    const now = `${g.id} ${g.gt}/${g.ops}`; if (now === last) return;
    if (!last || last.split(" ")[0] !== g.id) s = fresh(); else { rolled(); s.lots = {}; s.zoc = s.tzoc = false; s.bombed = 0; }
    last = now;
  }
  const rolled = () => { s.die = ""; s.dice = ""; };
  const route = () => { s.steps = [E.newStep()]; s.startTerrain = "clear"; s.how = "phase"; };
  /** A different hex: forget what was entered about the last one. */
  const pick = (hex) => { if (hex === s.hex) return; s.hex = hex; route(); s.key = s.where = s.n = ""; s.lots = {}; s.zoc = s.tzoc = s.alone = false; s.bombed = 0; rolled(); };
  const hexes = () => [...new Set(game().markers.map((m) => m.hex))].filter(E.validHex).sort(), lost = () => game().markers.filter((m) => !E.validHex(m.hex));

  function settle(g) {
    const list = hexes(); if (!list.includes(s.hex)) pick(list[0] || "");
    const groups = E.repairGroups(g, s.hex), site = E.facilityAt(g, s.hex); if (!groups.some((x) => x.key === s.key)) { s.key = groups.length ? groups[0].key : ""; s.n = ""; rolled(); }
    if (!s.where || (s.where !== "field" && s.where !== site)) s.where = site || "field";
    for (const id of Object.keys(s.lots)) if (!g.markers.some((m) => m.id === +id && m.hex === s.hex)) delete s.lots[id];
    // Dice belong to the vehicles they were rolled for.
    const r = E.repairPlan(g, order()), of = JSON.stringify([s.hex, s.key, s.where, r && r.free, site]); if (of !== s.of) { rolled(); s.of = of; }
    return { groups, site };
  }
  function tab() {
    const g = game(); sync(g); const { groups, site } = settle(g);
    return `<div class="cols two"><section class="panel">${markers(g)}${pools(g)}${byHand(g)}</section><div class="stackcol">${s.hex ? `<section class="panel">${repairPanel(g, groups, site)}</section><section class="panel">${towPanel(g)}</section>` : `<section class="panel"><h2>Repair and towing</h2><p class="empty">Vehicles that break down on a move, and tanks destroyed in a fight, are listed here. Then you can tow or repair them.</p></section>`}</div></div>`;
  }
  const site = (g, hex) => ({ major: "Major Repair Facility", temp: "Temporary Repair Facility" }[E.facilityAt(g, hex)] || "");
  function markers(g) {
    const key = `${g.gt}/${g.ops}`;
    return `<h2>Vehicles to recover</h2>${g.markers.length ? hexes().map((hex) => `<div class="hexhead"><span><button class="link" data-act="r-hex" data-id="${esc(hex)}"${hex === s.hex ? ' aria-current="true"' : ""}>${esc(hex)}</button> <span class="soft">${esc(place(hex))}</span></span><span class="soft">${site(g, hex)}</span></div><div class="scroll"><table>${g.markers.filter((m) => m.hex === hex).map((m) => { const i = E.markerInfo(m); return `<tr><td>${f(m.n)} ${esc(m.what)}${i.dead ? ", destroyed" : ""}${i.captured ? ` (${E.natNames[i.nat]})` : ""}${m.cargo ? `<br><span class="soft small">carrying ${esc(Object.entries(m.cargo).map(([x, v]) => `${f(v)} ${x}`).join(", "))}</span>` : ""}</td><td class="small">${esc(m.from)}, GT ${m.gt}/${m.ops}</td><td class="small">${m.tried === key ? "Tried this stage" : m.towed === key ? "Towed this stage" : ""}</td><td class="n"><button class="link danger" data-act="marker-del" data-id="${m.id}">Remove</button></td></tr>`; }).join("")}</table></div>`).join("") : `<p class="empty">None.</p>`}${lost().map((m) => `<div class="row"><label class="f">Hex of ${f(m.n)} ${esc(m.what)} from ${esc(m.from)}<input class="hex" maxlength="6" data-lost="${m.id}" data-k="lost${m.id}" placeholder="C4807"></label><button class="link danger" data-act="marker-del" data-id="${m.id}">Remove</button></div>`).join("")}
      <p class="soft small">Remove what the enemy captured or destroyed. An enemy battalion or larger that moves next to broken-down vehicles captures them, unless a friendly combat unit, headquarters or Engineers are there or the hex is friendly-controlled.${cite("21.52, 21.53")}</p>`;
  }

  /* ---------- repair ---------- */
  const diceList = () => (String(s.dice).match(/[0-9]/g) || []).map(Number);
  const order = () => ({ hex: s.hex, key: s.key, where: s.where, n: s.n, die: s.die === "" ? null : +s.die, dice: diceList(), pick: s.pick, zoc: s.zoc, bombed: +s.bombed, alone: s.alone });
  const repair = () => E.recordRepair(game(), order());
  function repairPanel(g, groups, here) {
    const a = repair(), r = a.r, where = [["field", WHERE.field], ...(here ? [[here, WHERE[here]]] : [])];
    return `<h2>Repair at ${esc(s.hex)}</h2><p class="soft small">In our Repair Phase, after any towing. Vehicles towed this phase wait until the next stage.</p>
      <div class="row">${sel("key", "Vehicles", groups.map((x) => [x.key, `${x.label} (${f(x.n)})`]))}${sel("where", "Where", where)}${r && !r.quick ? num("n", "Points to work on", `max="${r.free}"`, r.free) : ""}${r && r.g.cat === "truck" && new Set(r.g.lots.map((m) => E.markerInfo(m).truck)).size > 1 ? sel("pick", "Trucks", SIZE) : ""}</div>
      <div class="chips">${tick("zoc", "The hex is enemy-controlled")}${r && r.squads.length && !r.g.dead ? tick("alone", "Without the tank squadron") : r && s.alone ? tick("alone", "Without the tank squadron") : ""}</div>${s.where !== "field" ? `<div class="row">${sel("bombed", "Bombed or shelled this stage", E.placeAt(g, s.hex).kind === "city" ? [[0, "No"], [1, "City down one level"], [2, "City down two or three"]] : [[0, "No"], [1, "Enough to lose a level"]])}</div>` : ""}
      ${r && r.n ? odds(g, r) : ""}
      ${r && r.n ? `<h3>Roll</h3><div class="row">${r.g.dead ? `<label class="f">One die for each tank<input ${at("dice")} value="${esc(s.dice)}" placeholder="${esc("3 1 6".slice(0, 2 * Math.min(3, r.n) - 1))}"></label>` : sel("die", "One die", [["", "Not rolled"], ...[1, 2, 3, 4, 5, 6].map((d) => [d, d])])}<button data-act="r-roll">Roll</button></div>` : ""}${doing(a, "repair", "Record this")}`;
  }
  function odds(g, r) {
    const have = (x) => E.have(g, s.hex, x) + Object.values(g.units).filter((u) => !E.isConvoy(u) && E.normHex(E.topOf(g, u).hex) === s.hex).reduce((t, u) => t + (u.cargo[x] || 0), 0), pay = ["fuel", "stores"].filter((x) => r.cost[x]).map((x) => `${f(r.cost[x])} ${x} (${f(have(x))} here)`);
    return `<div class="big three"><div>Working on<span class="num">${f(r.n)}</span></div><div>Expect<span class="num">${f(r.expected)}</span></div><div>${r.g.dead ? "Lost for good" : "Die"}<span class="num">${r.g.dead ? f(r.junk) : r.mod ? `${r.mod > 0 ? "+" : "\u2212"}${Math.abs(r.mod)}` : "as rolled"}</span></div></div>
      <div class="scroll"><table><tr><th>Die</th>${r.rolls.map((_, i) => `<th class="n">${i + 1}</th>`).join("")}</tr><tr><td>${r.g.dead ? "Each tank" : "Repaired"}</td>${r.rolls.map((x) => `<td class="n">${r.g.dead ? (x.fixed ? "repaired" : x.junk ? "lost" : "\u2013") : `${f(x.fixed)}${x.big ? " heavy" : ""}`}</td>`).join("")}</tr></table></div>
      <p class="small">Cost, spent before rolling whatever the result: ${pay.join(" and ") || "nothing"}.${cite(r.g.dead ? "22.42" : r.where === "field" ? "22.23 to 22.26" : "22.35")}</p>`;
  }

  /* ---------- towing ---------- */
  const squads = (g) => Object.values(g.units).filter((u) => u.cls === "squad" && E.normHex(E.topOf(g, u).hex) === s.hex);
  /** Fill a towing step from the map when its hex is next to the one before. */
  function fromMap(i) {
    const M = E.map, x = s.steps[i], from = M.onSheet(i ? E.normHex(s.steps[i - 1].hex) : s.hex || ""), to = M.onSheet((x || {}).hex || ""); if (!E.validHex(from) || !M.land(from)) return; if (!i) s.startTerrain = M.groundAt(from);
    if (x && +x.n === 1 && E.validHex(to) && M.touch(from, to) && M.land(to)) { const y = M.stepOn(game(), from, to); Object.assign(x, { hex: to, terrain: y.terrain, path: y.path, sides: y.sides, mine: y.mine }); }
  }
  const towing = () => E.tow(game(), { lots: Object.fromEntries(Object.entries(s.lots).filter(([, n]) => +n > 0).map(([k, n]) => [k, +n])), steps: s.steps.map((x) => ({ ...x, n: +x.n || 0 })), startTerrain: s.startTerrain, how: s.how, squad: s.squad, zoc: s.tzoc });
  function towPanel(g) {
    const sq = squads(g); if (!sq.some((u) => u.id === s.squad)) s.squad = sq.length ? sq[0].id : ""; if (s.how === "squad" && !sq.length) s.how = "phase";
    const a = towing();
    return `<h2>Tow from ${esc(s.hex)}</h2><p class="soft small">No fuel, stores or water, and no breakdown. Medium truck costs apply.${cite("21.63, 21.65")}</p>
      <div class="row">${sel("how", "How", [["phase", "Repair Phase: 10 CP"], ...(sq.length ? [["squad", "By a tank squadron: 20 CP"]] : []), ["capture", "Just captured: 3 hexes"]])}${s.how === "squad" ? sel("squad", "Squadron", sq.map((u) => [u.id, u.name])) : ""}</div>
      <div class="row">${g.markers.filter((m) => m.hex === s.hex).map((m) => num(`lots.${m.id}`, `${esc(m.what)}${m.dead ? ", destroyed" : ""}<br>${f(m.n)} from ${esc(m.from)}`, `max="${m.n}"`, "0")).join("")}<button data-act="r-all">All</button></div>
      ${s.how === "capture" ? "" : `<div class="chips">${tick("tzoc", "The hex is enemy-controlled, with no friendly unit there")}</div>`}
      <h3>Route</h3><div class="row">${sel("startTerrain", "Starting terrain", HEXES)}</div>${s.steps.map((x, i) => step(x, i, a.costs[i])).join("")}
      <div class="row" style="margin-top:.5rem"><button data-act="r-step">Add hexes</button><span>${f(a.cp)} CP${s.how === "capture" ? " (not counted)" : ` of ${a.limit}${a.used ? `, ${f(a.used)} already used` : ""}`}</span></div>${doing(a, "tow", "Tow them")}`;
  }
  function step(x, i, cost) {
    const p = `steps.${i}`, more = [x.sides.map((k) => REF.terrain[k].name).join(", "), x.zoc ? "enemy-controlled" : "", x.mine !== "none" ? `${x.mine} minefield` : ""].filter(Boolean).join("; ");
    return `<div class="step"><div class="row">${num(`${p}.n`, "Hexes", 'max="60"')}${sel(`${p}.terrain`, "Terrain", HEXES)}${sel(`${p}.path`, "By", PATHS)}${txt(`${p}.hex`, "Last hex", i === s.steps.length - 1 ? "needed" : "optional")}<div class="cost">${cost == null ? "" : `<b>${f(cost)} CP</b>`}</div>${s.steps.length > 1 ? `<button class="link danger" data-act="r-unstep" data-id="${i}" aria-label="Remove line ${i + 1}">Remove</button>` : ""}</div>
      <details data-keep="tow${i}"${h.isOpen(`tow${i}`)}><summary class="small">${more ? esc(more) : "Hexsides, minefields, enemy"}</summary><div class="chips">${SIDES.map(([k, t]) => check(`data-rside="${i}" data-side-id="${k}" data-k="rs${i}${k}"`, x.sides.includes(k), esc(t))).join("")}</div><div class="row">${sel(`${p}.mine`, "Minefield", [["none", "None"], ["friendly", "Friendly"], ["enemy", "Enemy"]])}${tick(`${p}.zoc`, "Enemy Zone of Control")}${tick(`${p}.friend`, "Friendly unit there")}</div></details></div>`;
  }

  /* ---------- squadrons, by hand ---------- */
  function pools(g) {
    const list = Object.values(g.units).filter((u) => u.rp && !u.train), n = E.sum(list, E.toeOf);
    return n ? `<h2 style="margin-top:1.4rem">Waiting for a unit</h2><p>${f(n)} repaired or trained point${n > 1 ? "s" : ""} can join a unit. <button class="link" data-act="go" data-id="replace">Join them</button></p>` : "";
  }
  const newSquad = () => { const g = game(), have = Object.values(g.units).map((u) => u.name), name = g.side === "ax" ? "Mobile Tank Repair Squad" : ["A", "B", "C"].map((x) => `Tank Delivery Squadron ${x}`).find((x) => !have.includes(x)) || "Tank Delivery Squadron"; return E.addSquad(g, { name, hex: s.sqHex }); };
  const adding = () => E.addMarker(game(), { hex: s.addHex, type: s.addType, n: s.addN === "" ? NaN : +s.addN, dead: s.addDead, nat: s.addNat });
  function byHand(g) {
    const types = [["", "Choose"], ...E.TRUCKS.map((t) => [`truck:${t}`, `${t[0].toUpperCase()}${t.slice(1)} trucks`]), ...Object.entries(REF.weapons).filter(([, w]) => w.sp).sort(([a], [b]) => a.startsWith("cw") !== b.startsWith("cw") ? ((a.startsWith("cw") === (g.side === "cw")) ? -1 : 1) : a.localeCompare(b)).map(([k, w]) => [k, `${w.name} (${E.natNames[k.split("|")[0]]})`])];
    const n = Object.values(g.units).filter((u) => u.cls === "squad");
    return `<details data-keep="radd"${h.isOpen("radd")} style="margin-top:1rem"><summary>Add captured or older vehicles</summary><div class="row">${txt("addHex", "Hex")}${sel("addType", "Type", types)}${num("addN", "Points")}${/^truck/.test(s.addType) ? sel("addNat", "Whose", [["", "Ours"], ...Object.entries(E.natNames)]) : ""}</div><div class="chips">${tick("addDead", "Destroyed tanks")}</div>${doing(adding(), "add", "Add them")}</details>
      <details data-keep="rsq"${h.isOpen("rsq")}><summary>${g.side === "ax" ? "Mobile Tank Repair Squad" : "Tank Delivery Squadrons"}</summary><p class="small">${g.side === "ax" ? "It takes 1 off the die for field repair of German tanks, can repair destroyed German tanks in the field, and tows up to 3 tank points at 20 CP." : "Each takes 1 off the die for field repair of our tanks, can repair destroyed Commonwealth tanks in the field, and tows up to 3 tank points at 20 CP."}${cite("22.6, 22.7")}</p>${n.length ? `<p class="small">${n.map((u) => `<button class="link" data-act="t-unit" data-id="${u.id}">${esc(u.name)}</button> at ${esc(E.normHex(u.hex))}`).join(", ")}</p>` : ""}<div class="row">${txt("sqHex", "Hex")}</div>${doing(newSquad(), "squad", "Place it")}</details>`;
  }

  const JOBS = { repair, tow: towing, add: adding, squad: newSquad };
  const AFTER = { repair: () => { rolled(); s.n = ""; }, tow: () => { s.lots = {}; route(); }, add: () => { pick(s.addHex); s.addN = ""; s.addDead = false; }, squad: () => { s.sqHex = ""; } };
  return {
    tab, show(hex) { sync(game()); if (hex) pick(hex); },
    act: {
      "r-hex": (x) => { pick(x); h.render(); },
      "r-roll": () => { const r = E.repairPlan(game(), order()); if (!r) return; if (r.g.dead) s.dice = Array.from({ length: r.n }, d6).join(" "); else s.die = d6(); h.render(); },
      "r-all": () => { for (const m of game().markers) if (m.hex === s.hex) s.lots[m.id] = m.n; h.render(); },
      "r-step": () => { s.steps.push({ ...E.newStep(), path: s.steps[s.steps.length - 1].path }); h.render(); }, "r-unstep": (i) => { s.steps.splice(+i, 1); h.render(); },
      "r-do": (name) => { try { const a = JOBS[name](), bad = broken(a); if (bad && bad !== seen[name]) { h.render(); return toast(a.issues.find((i) => i.level === "illegal").text); } const next = E.enact(game(), a); AFTER[name](); setGame(next); toast(next.log[next.log.length - 1].lines.find((l) => /^Rolled/.test(l)) || a.title); } catch (e) { toast(e.message); } },
    },
    change(el) {
      const d = el.dataset;
      if (d.rside != null) { const x = s.steps[+d.rside]; x.sides = el.checked ? [...x.sides, d.sideId] : x.sides.filter((k) => k !== d.sideId); later(); return true; }
      if (d.lost) { const hex = E.normHex(el.value); if (E.validHex(hex)) h.edit(`Vehicles placed at ${hex}`, (n) => { n.markers.find((m) => m.id === +d.lost).hex = hex; }); else toast("Hex numbers are a map letter A to E and four digits, such as C4807."); return true; }
      if (!d.rf) return false;
      const k = d.rf.split("."), end = k.pop(), o = k.reduce((x, y) => x[y], s);
      o[end] = el.type === "checkbox" ? el.checked : el.type === "number" ? (el.value === "" ? "" : Math.round(Math.max(0, Math.min(el.max === "" ? Infinity : +el.max, +el.value || 0)))) : d.hex != null ? E.normHex(el.value) : el.value;
      if (d.rf === "key") { s.n = ""; rolled(); } if (["where", "n"].includes(d.rf)) rolled(); if (d.rf === "where") s.n = "";
      if (k[0] === "steps" && end === "hex" || d.rf === "where") fromMap(+k[1] || 0);
      later(); return true;
    },
  };
};
