/* The Construction tab: start work, follow it, and keep the record of what stands where. Arithmetic is in build.js. */
window.CNABuildUI = function (h) {
  "use strict";
  const E = window.CNA, REF = E.REF, f = E.fmt, { esc, opts, cite, check, place, toast, setGame } = h, game = () => h.game();
  const LEVEL = { stop: "Needed", illegal: "Not allowed", cost: "Limit", note: "Note", unknown: "Check" }, NAMES = E.supplyNames, HEXES = Object.entries(REF.terrain).filter(([, t]) => t.kind !== "hexside").map(([k, t]) => [k, t.name]);
  const GROUPS = [["Defences", ["mine", "dummy", "clear", "fort"]], ["Roads and railroads", ["road", "railfix", "rail", "cutrail"]], ["Water and repairs", ["pipe", "cutpipe", "shop", "shopfix", "strip"]], ["Air facilities", ["landing", "airfield", "airfix", "alight", "basin", "basinfix"]]];
  const fresh = () => ({ kind: "mine", hex: "", terrain: "clear", coast: false, zoc: false, own: true, m1: "", m2: "", crew: {}, again: {}, back: {}, start: "", fix: "" });
  let s = fresh(), last = "", seen = {};
  const at = (p) => `data-bf="${esc(p)}" data-k="b${esc(p)}"`, val = (p) => p.split(".").reduce((o, k) => (o == null ? o : o[k]), s);
  const sel = (p, label, list) => `<label class="f">${label}<select ${at(p)}>${opts(list, val(p))}</select></label>`, tick = (p, label) => check(at(p), val(p), label), hexBox = (p, label) => `<label class="f">${label}<input class="hex" maxlength="6" ${at(p)} value="${esc(val(p))}"></label>`;
  const broken = (a) => a.issues.filter((i) => i.level === "illegal").map((i) => i.text).join("|");
  const say = (list) => (list.length ? `<ul class="issues">${list.map((i) => `<li class="${i.level === "stop" ? "unknown" : i.level}"><b>${LEVEL[i.level]}</b>${esc(i.text)}${cite(i.cite)}</li>`).join("")}</ul>` : "");
  const doing = (name, label) => { const a = jobOf(name); seen[name] = broken(a); return `${say(a.issues)}${a.lines.length ? `<ul class="small">${a.lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>` : ""}<div class="row"><button class="main" data-act="b-do" data-id="${name}" data-k="bdo${name}"${a.blocked ? " disabled" : ""}>${a.legal || a.blocked ? label : "Do it anyway"}</button>${a.legal || a.blocked ? "" : `<span class="soft small">The log will say it broke the rules.</span>`}</div>`; };
  const hexNow = () => E.normHex(s.hex), names = (ids) => ids.map((id) => (E.crewOf(game(), id) || { name: "a unit no longer here" }).name).join(" and ");
  function sync(g) { if (g.id !== last) { last = g.id; s = fresh(); seen = {}; } }

  /* ---------- what each button does ---------- */
  const crewOf = (box, hex, kind) => (E.validHex(hex) ? E.workers(game(), hex, kind).filter((u) => box && box[u.id]).map((u) => u.id) : []);
  const start = () => E.startWork(game(), { kind: s.kind, hex: s.hex, ids: crewOf(s.crew, hexNow(), s.kind), more: [s.m1, s.m2], own: s.own, terrain: s.terrain, coast: s.coast, zoc: s.zoc });
  const resume = (j) => E.resumeWork(game(), j.n, crewOf(againOf(j), j.hex, j.kind), !!s.back[j.n]);
  /** Units ticked to go on with halted work: the old crew until the player changes it. */
  const againOf = (j) => s.again[j.n] || Object.fromEntries(j.crew.map((id) => [id, true]));
  const jobOf = (name) => { if (name === "start") return start(); if (name === "water") return E.waterWork(game()); if (name === "open") return E.setOpening(game(), groupNow()); return resume(E.works(game()).jobs.find((j) => `go${j.n}` === name)); };

  /* ---------- work under way ---------- */
  function under(g) {
    const jobs = E.works(g).jobs, dry = E.thirsty(g);
    return `<section class="panel"><h2>Under construction</h2>${jobs.length ? jobs.map((j) => {
      const on = E.jobActive(g, j), left = Math.max(0, j.need - j.done);
      return `<div class="hexhead"><span>${esc(E.KINDS[j.kind].name)} <span class="soft">${esc(j.hexes.join(", "))}${place(j.hex) ? `, ${esc(place(j.hex))}` : ""}</span></span><span class="soft">${j.done} of ${j.need} stage${j.need > 1 ? "s" : ""} done</span></div>
        ${on ? `<p class="small">At work: ${esc(names(j.crew))}. ${left} stage${left > 1 ? "s" : ""} to go, counting this one. The crew goes on by itself each stage.</p>` : `<p class="small">Halted. Tick who goes on with it.</p>${picker(`again.${j.n}`, againOf(j), j.hex, j.kind)}${E.workRow(g, j.kind, j.hex).zoc ? "" : `<div class="chips">${tick(`back.${j.n}`, "An enemy controls the hex")}</div>`}${doing(`go${j.n}`, "Resume")}`}
        <div class="row">${on ? `<button data-act="b-stop" data-id="${j.n}" data-k="bstop${j.n}">Stop for now</button>` : ""}<button class="link danger" data-act="b-drop" data-id="${j.n}" data-k="bdrop${j.n}">Give it up</button></div>`; }).join("") : `<p class="empty">Nothing is being built.</p>`}
      ${dry.length ? `<h3>Water in the heat${cite("24.21")}</h3>${doing("water", "Give the water")}` : ""}</section>`;
  }
  function picker(path, box, hex, kind) {
    const list = E.validHex(hex) ? E.workers(game(), hex, kind) : [];
    return list.length ? list.map((u) => `<label class="unit"><input type="checkbox" data-bcrew="${esc(path)}" data-uid="${u.id}" data-k="bc${esc(path)}${u.id}"${box[u.id] ? " checked" : ""}><span class="name">${esc(u.name)}</span><span class="soft small">${E.toeOf(u) ? `${f(E.toeOf(u))} TOE` : ""}${u.flags.working ? ", at work" : ""}</span></label>`).join("") : `<p class="empty">${E.validHex(hex) ? `Nobody in ${esc(hex)} can do this.` : "Enter the hex first."}</p>`;
  }

  /* ---------- starting ---------- */
  function startPanel(g) {
    const hex = hexNow(), ok = E.validHex(hex), K = E.KINDS[s.kind], row = E.workRow(g, s.kind, ok ? hex : ""), a = start(), city = ok && E.placeAt(g, hex).kind === "city", coastal = row.yes[0] === "coastal";
    const paid = Object.entries(row.cost).filter(([, x]) => x).map(([k, x]) => `${f(x)} ${NAMES[k]}${K.many ? " a hex" : ""}`).join(", "), need = [...new Set(row.need)].sort((x, y) => x - y), asks = !K.wreck && !["road", "rail", "railfix", "pipe", "shop", "shopfix"].includes(s.kind) && !coastal && !city;
    return `<section class="panel"><h2>Start work</h2><p class="soft small">In the Construction Segment, before anyone moves. The crew may not move while it works. A stage in which it spends CP does not count.${cite("24.11, 24.12")}</p>
      <div class="row"><label class="f">What<select ${at("kind")}>${GROUPS.map(([t, list]) => `<optgroup label="${t}">${opts(list.map((k) => [k, E.KINDS[k].name]), s.kind)}</optgroup>`).join("")}</select></label>${hexBox("hex", K.many ? "Hex of the crew" : "Hex")}${asks ? sel("terrain", "Terrain", HEXES) : ""}</div>
      <p class="small">Takes ${need.join(" or ")} stage${need.length > 1 || need[0] > 1 ? "s" : ""}${paid ? ` and ${paid}` : ", no supplies"}${row.water && g.weather.kind === "hot" ? `, with ${f(row.water)} water in the heat` : ""}. Done by ${esc(E.workersNeeded(g, s.kind, ok ? hex : ""))}.${cite(row.cases)}</p>
      ${K.many ? `<div class="chips">${tick("own", "Work in the crew's own hex")}</div><div class="row">${hexBox("m1", "Next hex")}${hexBox("m2", "Next hex")}</div>` : ""}
      ${coastal ? `<div class="chips">${tick("coast", "This is a coastal hex")}</div>` : ""}${row.zoc ? "" : `<div class="chips">${tick("zoc", "An enemy controls the hex")}</div>`}
      <h3>Who works</h3>${picker("crew", s.crew, hex, s.kind)}${ok ? `<p class="soft small">In ${esc(hex)}: ${E.SUPPLIES.map((x) => `${f(E.workStock(g, hex, x))} ${NAMES[x]}`).join(", ")}. Trucks of units there count, convoys do not.</p>` : ""}${doing("start", "Start")}</section>`;
  }

  /* ---------- the record ---------- */
  const TELL = { fort: "Fortification", mine: "Minefield", road: "Road", rail: "Railroad", hit: "Repair facility", air: "Air", boat: "Flying boats" };
  function told(g, hex, w) {
    const F = E.fortAt(g, hex); return [w.fort != null || w.top ? `Fortification Level ${F.level}${F.level < F.top ? ` (was ${F.top})` : ""}` : "", ...["mine", "road", "rail", "hit", "air", "boat"].filter((k) => w[k]).map((k) => `${TELL[k]}: ${E.saidWork(k, w[k])}`)].filter(Boolean).join("; ");
  }
  function record(g) {
    const list = Object.entries(E.works(g).hexes).sort(([a], [b]) => a.localeCompare(b)), more = Object.entries(g.places || {}).filter(([, p]) => p.pipe || (p.repair && p.repair !== "none")).sort(([a], [b]) => a.localeCompare(b)), all = [...new Set([...list.map(([x]) => x), ...more.map(([x]) => x)])].sort();
    return `<section class="panel"><h2>What stands where</h2><p class="soft small">Only what differs from the printed map.</p>${all.length ? `<div class="scroll"><table><tr><th>Hex</th><th>Works</th></tr>${all.map((x) => { const p = (g.places || {})[x] || {}; return `<tr${x === E.normHex(s.fix) ? ' class="on"' : ""}><td><button class="link" data-act="b-fix" data-id="${esc(x)}" data-k="bfx${esc(x)}">${esc(x)}</button> <span class="soft small">${esc(place(x))}</span></td><td class="small">${esc([told(g, x, E.worksAt(g, x)), p.pipe === "pipe" ? "Water pipeline" : p.pipe === "rail" ? "Working railroad" : "", p.repair === "temp" ? "Temporary repair facility" : p.repair === "major" ? "Major repair facility" : ""].filter(Boolean).join("; "))}</td></tr>`; }).join("")}</table></div>` : `<p class="empty">Nothing yet.</p>`}
      <h3>Correct a hex</h3><p class="soft small">For works at the start, enemy minefields, and damage from bombs and guns. Pipelines and repair facilities are set on the hex's page under Supplies.</p><div class="row">${hexBox("fix", "Hex")}</div>${fixer(g)}</section>`;
  }
  function fixer(g) {
    const hex = E.normHex(s.fix); if (!E.validHex(hex)) return "";
    const w = E.worksAt(g, hex), F = E.fortAt(g, hex), most = F.city ? F.top : 2, box = (k, label, list, v) => `<label class="f">${label}<select data-bset="${k}" data-k="bset${k}">${opts(list, v)}</select></label>`;
    const air = (k, label, types) => `${box(k, label, [["", "None"], ...types.map((t) => [t, t[0].toUpperCase() + t.slice(1)])], w[k] ? w[k].type : "")}${w[k] ? box(`${k}Level`, "Capacity", Array.from({ length: E.AIR_SIZE[w[k].type] + 1 }, (_, i) => [i, i === 0 && k === "air" && w[k].type === "airfield" ? "0, destroyed" : i === 0 ? "Destroyed" : i]), w[k].level) : ""}`;
    return `<div class="row">${box("fort", "Fortification", Array.from({ length: most + 1 }, (_, i) => [i, i ? `Level ${i}` : F.top ? "Level 0, destroyed" : "None"]), F.level)}${box("mine", "Minefield", [["", "None"], ["real", "Ours"], ["dummy", "Ours, dummy"], ["enemy", "Enemy"]], w.mine || "")}${box("road", "Road", [["", "As printed"], ["built", "Built"], ["cut", "Destroyed"]], w.road || "")}${box("rail", "Railroad", [["", "As printed"], ["built", "Built"], ["cut", "Destroyed"]], w.rail || "")}${E.facilityRaw(g, hex) ? box("hit", "Repair facility", [["", "Working"], ["yes", F.city ? "Needs rebuilding" : "Out of use this stage"]], w.hit ? "yes" : "") : ""}</div>
      <div class="row">${air("air", "Air facility", ["strip", "airfield"])}${air("boat", "Flying boats", ["alighting area", "basin"])}</div>${E.works(g).hexes[hex] ? `<button class="link danger" data-act="b-clear" data-id="${esc(hex)}">Remove all works here from the record</button>` : ""}`;
  }

  /* ---------- the start of a scenario ---------- */
  const groupNow = () => { if (s.start) return s.start; const l = REF.sea.setups.filter((x) => x.gt <= game().gt); return (l.length ? l[l.length - 1] : REF.sea.setups[0]).id; };
  function opening(g) {
    const id = groupNow(), { list, sites, more } = E.openingWorks(g, id), WHAT = { minefield: "Minefields", fortification: "Fortifications", railroad: "Railroad", pipeline: "Pipeline", road: "Roads", repair_facility: "Repair facility" };
    return `<section class="panel"><details data-keep="bopen"${h.isOpen("bopen")}><summary>Works at the start of a scenario</summary><div class="row" style="margin-top:.5rem"><label class="f">Scenario<select ${at("start")}>${opts(REF.sea.setups.map((x) => [x.id, x.name]), id)}</select></label></div>
      <ul class="small">${list.map((x) => `<li><b>${WHAT[x.kind]}:</b> ${esc(x.what)}, ${esc(x.where)}${x.note ? `. ${esc(x.note)}` : ""}${cite(x.case)}</li>`).join("")}</ul>${sites.length || more ? doing("open", "Record these works") : `<p class="soft small">All works with fixed hexes are recorded.</p>`}<p class="soft small">Fortifications and minefields that you may place where you like are left: enter them under Correct a hex.</p></details></section>`;
  }
  function tab() { const g = game(); sync(g); return `<div class="cols two"><div class="stackcol">${under(g)}${startPanel(g)}</div><div class="stackcol">${record(g)}${opening(g)}</div></div>`; }

  const run = (a, name) => { const bad = broken(a); if (name && bad && bad !== seen[name]) { h.render(); return toast(a.issues.find((i) => i.level === "illegal").text); } const next = E.enact(game(), a); if (name === "start") Object.assign(s, { crew: {}, m1: "", m2: "", own: true, zoc: false }); else if (name && /^go/.test(name)) { delete s.again[name.slice(2)]; delete s.back[name.slice(2)]; } setGame(next); toast(a.title); };
  const safe = (fn) => (x) => { try { fn(x); } catch (e) { toast(e.message); } };
  return {
    tab,
    act: {
      "b-do": safe((name) => run(jobOf(name), name)), "b-stop": safe((n) => run(E.stopWork(game(), n))), "b-drop": safe((n) => run(E.stopWork(game(), n, true))), "b-clear": safe((x) => run(E.clearWorks(game(), x))),
      "b-fix": (x) => { s.fix = x; h.render(); },
    },
    change(el) {
      const d = el.dataset, g = game();
      if (d.bcrew) { const k = d.bcrew.split("."); if (k[0] === "again") { const j = E.works(g).jobs.find((x) => x.n === +k[1]); s.again[k[1]] = { ...againOf(j), [d.uid]: el.checked }; } else s.crew[d.uid] = el.checked; h.later(); return true; }
      if (d.bset) {
        const hex = E.normHex(s.fix), w = E.worksAt(g, hex), k = d.bset.replace("Level", ""), v = d.bset === "fort" ? +el.value : d.bset === "air" || d.bset === "boat" ? (el.value ? { type: el.value, level: E.AIR_SIZE[el.value] } : null) : /Level$/.test(d.bset) ? { ...w[k], level: +el.value } : el.value;
        safe(() => run(E.setWork(g, hex, k, v)))(); return true;
      }
      if (!d.bf) return false; if (/^back\./.test(d.bf)) { s.back[d.bf.slice(5)] = el.checked; h.later(); return true; } s[d.bf] = el.type === "checkbox" ? el.checked : el.value; if (d.bf === "kind" || d.bf === "hex") s.crew = {}; if (d.bf === "hex") { const x = E.normHex(s.hex); if (E.validHex(x) && E.map.land(x)) { s.terrain = E.map.groundAt(x); s.coast = E.map.coastal(x); } } h.later(); return true;
    },
  };
};
