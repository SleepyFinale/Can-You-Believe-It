/* The Warships page of the Ports tab: the Mediterranean Fleet for the Commonwealth, the San Giorgio and the Chariot raid for the Axis. Arithmetic is in fleet.js. */
window.CNAFleetUI = function (h) {
  "use strict";
  const E = window.CNA, REF = E.REF, f = E.fmt, { esc, opts, cite, check, toast, setGame } = h, game = () => h.game(), D6 = () => 1 + Math.floor(Math.random() * 6), dice = (n) => Array.from({ length: n }, D6).reduce((a, b) => a + b, 0);
  const LEVEL = { stop: "Needed", illegal: "Not allowed", cost: "Limit", note: "Note", unknown: "Check" }, some = (n, one, more = `${one}s`) => `${f(n)} ${n === 1 ? one : more}`, DIE = [["", "Not rolled"], ...[1, 2, 3, 4, 5, 6].map((d) => [d, d])], T = E.SHIP_TYPES, L = E.FLEET_LIMITS;
  const SCENES = [["camp", "Campaign Game"], ["62", "Crusader"], ["other", "Another scenario"]], setups = REF.sea.setups;
  let s = null, id = "", mark = "", seen = {};
  const fresh = (g) => { const grp = (setups.filter((x) => x.gt <= g.gt).pop() || setups[0]).id; return { grp, list: E.openFleet(g, grp), pick: {}, to: "", hit: { raid: false, at: "Alexandria", points: "", die: "", sum: "", lose: {} }, fix: { name: "", k: "hit", v: "" }, scene: "camp", die: "", sum: "" }; };
  const val = (p) => p.split(".").reduce((o, k) => (o == null ? o : o[k]), s), at = (p) => `data-fl="${esc(p)}" data-k="fl${esc(p)}"`, atk = (p, k) => `data-fl="${esc(p)}" data-flkey="${esc(k)}" data-k="fl${esc(p)}:${esc(k)}"`;
  const sel = (p, label, list) => `<label class="f">${label}<select ${at(p)}>${opts(list, val(p) == null ? "" : val(p))}</select></label>`, num = (p, label, o = "") => `<label class="f">${label}<input type="number" min="0" style="width:5rem" ${at(p)} ${o} value="${esc(val(p) == null ? "" : val(p))}"></label>`;
  const place = (p, label) => `<label class="f">${label}<input list="fleetplaces" maxlength="12" style="width:8.5rem" ${at(p)} value="${esc(val(p))}"></label>`;
  const broken = (a) => a.issues.filter((i) => i.level === "illegal").map((i) => i.text).join("|"), say = (l) => (l.length ? `<ul class="issues">${l.map((i) => `<li class="${i.level === "stop" ? "unknown" : i.level}"><b>${LEVEL[i.level]}</b>${esc(i.text)}${cite(i.cite)}</li>`).join("")}</ul>` : "");
  const picked = () => Object.keys(s.pick).filter((k) => s.pick[k]);
  const JOBS = {
    set: () => E.setFleet(game(), s.grp, s.list), come: () => E.landShips(game()), go: () => E.assignShips(game(), { ids: picked(), to: s.to }), hit: () => E.hitFleet(game(), s.hit), fix: () => E.fixShip(game(), s.fix.name, s.fix.k, s.fix.v),
    plan: () => E.planRaid(game(), s.scene), drop: () => E.dropRaid(game()), raid: () => E.rollRaid(game(), { die: s.die, sum: s.sum }),
  };
  function doing(k, label, o = {}) { const a = o.a || JOBS[k](), bad = broken(a), stop = a.blocked; seen[k] = bad; return `${o.quiet && stop ? "" : say(a.issues)}${!stop && a.lines.length && !o.brief ? `<ul class="small">${a.lines.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}${bad && !stop ? `<p class="soft small">The log will say it broke the rules.</p>` : ""}<div class="row"><button class="${o.plain ? "" : "main"}" data-act="fl-do" data-id="${k}" data-k="fldo${k}"${stop ? " disabled" : ""}>${bad && !stop ? "Do it anyway" : label}</button></div>`; }
  function sync(g) {
    if (id !== g.id) { id = g.id; s = fresh(g); mark = ""; }
    const e = g.log[g.log.length - 1], m = `${E.stageKey(g)} ${g.log.length} ${e ? e.at : ""}`; if (m !== mark) { mark = m; const n = fresh(g); if (!E.fleet(g).length) s.list = E.openFleet(g, s.grp); Object.assign(s, { pick: {}, die: "", sum: "", hit: { ...n.hit, at: s.hit.at, raid: s.hit.raid }, fix: { ...s.fix, v: "" } }); }
    const names = E.fleet(g).map((x) => x.name); if (!names.includes(s.fix.name)) s.fix.name = names[0] || "";
  }

  /* ---------- the Commonwealth ---------- */
  function setup(again) {
    return `<p class="soft small">${again ? "This starts the fleet afresh." : "Choose the scenario your game began with. Check where each ship is."} At the start in September 1940, one light cruiser and two destroyers may be at Valetta.${cite("30.6, 60.45, 61.37, 62.37, 63.36")}</p><div class="row">${sel("grp", "Scenario", setups.map((x) => [x.id, x.name]))}</div>
      <div class="scroll"><table><tr><th>Ship</th><th class="n">Guns</th><th class="n">AA</th><th>Where</th></tr>${E.FLEET.map((k) => { const x = REF.fleet.ships[k]; return `<tr><td>${esc(k)}<br><span class="soft small">${T[x.type]}</span></td><td class="n">${f(x.gun)}</td><td class="n">${f(x.aa)}</td><td><select ${atk("list", k)} aria-label="${esc(k)}: where">${opts([["", "Not in play"], ["Alexandria", "Alexandria"], ["Valetta", "Valetta"]], s.list[k] || "")}</select></td></tr>`; }).join("")}</table></div>${doing("set", again ? "Replace the fleet" : "Set up the fleet", { brief: true })}`;
  }
  /** What a ship may or must do, in a few words. */
  function state(x) {
    const at = E.validHex(x.at), out = [at ? `${some(x.sea, "stage")} at sea so far` : "", x.owe ? `owes ${some(x.owe, "stage")} in port` : "", x.alx ? (at ? "must go to Alexandria next" : `${some(x.alx, "more stage")} in Alexandria`) : "", x.held ? "too damaged to leave port" : "", x.hit && x.at === "Alexandria" ? `repair: ${f(x.fix)} of ${f(L.mend)} stages` : "", x.fired ? "has bombarded" : "", x.placed ? "placed this stage" : ""].filter(Boolean);
    return out.join(", ") || "ready";
  }
  function fleetPanel(g) {
    const l = E.fleet(g), up = l.filter((x) => !x.sunk), down = l.filter((x) => x.sunk);
    return `<section class="panel"><h2>The fleet${cite("30.1")}</h2><div class="scroll"><table><tr><th>Ship</th><th class="n">Guns</th><th class="n">AA</th><th>Where</th></tr>${up.map((x) => `<tr><td>${check(atk("pick", x.name), s.pick[x.name], `${esc(x.name)} <span class="soft small">${T[x.s.type]}</span>`)}</td><td class="n">${f(x.left)}${x.hit ? ` of ${f(x.s.gun)}` : ""}</td><td class="n">${f(x.aaNow)}</td><td>${esc(E.shipPlace(x.at))}<br><span class="soft small">${esc(state(x))}</span></td></tr>`).join("")}</table></div>${down.length ? `<p class="small">Sunk: ${esc(down.map((x) => x.name).join(", "))}.</p>` : ""}</section>`;
  }
  function placePanel() {
    const a = JOBS.go(), n = picked().length;
    return `<section class="panel"><h2>Place the chosen ships${cite("30.15")}</h2><p>${n ? esc(picked().join(", ")) : "Tick ships in the list."}</p><p class="soft small">Once at the start of a stage, in the Fleet Assignment Segment. A stage at sea costs two in port, and three in a row is the most. Ships need no supplies.${cite("30.16")}</p><div class="row">${place("to", "Hex, Alexandria or Valetta")}<button data-act="fl-pick" data-id="all">Choose all</button><button data-act="fl-pick" data-id="">Choose none</button></div>${doing("go", "Place them", { a, quiet: !n || !s.to })}
      <p class="soft small">Ships in or next to a target join a barrage on the <button class="link" data-act="go" data-id="barrage">Fight page</button>, once a stage. Then they spend two stages in Alexandria.${cite("30.2")}</p></section>`;
  }
  function sharing(a) { const l = a.share.parts; return a.points && l.length ? `<div class="scroll"><table><tr><th>Ship</th><th class="n">Guns left</th><th class="n">Damage</th></tr>${l.map((x) => `<tr><td>${esc(x.name)}</td><td class="n">${f(x.size)}</td><td class="n"><input type="number" min="0" max="${x.size}" style="width:4rem" ${atk("hit.lose", x.id)} aria-label="Damage to ${esc(x.name)}" placeholder="${f(x.auto)}" value="${esc(s.hit.lose[x.id] == null ? "" : s.hit.lose[x.id])}"></td></tr>`).join("")}</table></div>` : ""; }
  function damagePanel() {
    const o = s.hit, a = JOBS.hit();
    return `<section class="panel"><h2>Damage to ships${cite("30.34")}</h2><p class="soft small">Air attacks on ships are on the <button class="link" data-act="go" data-id="air-hit">Results page</button> of the Air tab, and enemy guns on the <button class="link" data-act="go" data-id="barrage">Fight page</button>. Use this for a Chariot raid, or to enter damage directly.</p><div class="chips">${check(at("hit.raid"), o.raid, "An Italian Chariot raid on Alexandria")}</div>
      ${o.raid ? `<div class="row">${sel("hit.die", "One die", DIE)}${a.dice ? num("hit.sum", `Sum of ${some(a.dice, "die", "dice")}`, `max="${6 * a.dice}"`) : ""}<button data-act="fl-roll" data-id="hit">Roll the dice</button></div><p class="soft small">The Axis chooses which ships are hit.${cite("30.46")}</p>` : `<div class="row">${place("hit.at", "Where")}${num("hit.points", "Damage Points")}</div>`}${sharing(a)}${doing("hit", "Record the damage", { a, quiet: !o.raid && !o.points })}</section>`;
  }
  function fixPanel(g) {
    return `<section class="panel"><details data-keep="flfix"${h.isOpen("flfix")}><summary>Correct a ship by hand</summary><div class="row" style="margin-top:.5rem">${sel("fix.name", "Ship", E.fleet(g).map((x) => [x.name, x.name]))}${sel("fix.k", "What", Object.entries(E.SHIP_PARTS).map(([k, t]) => [k, t[0].toUpperCase() + t.slice(1)]))}${s.fix.k === "at" ? place("fix.v", "New place") : num("fix.v", "New number")}</div>${doing("fix", "Correct it", { plain: true, quiet: s.fix.v === "" })}</details><details data-keep="flset"${h.isOpen("flset")}><summary>Set up the fleet again</summary>${setup(true)}</details></section>`;
  }
  /* ---------- the Axis ---------- */
  function axis(g) {
    const sg = E.giorgio(g), r = E.fleetBook(g).raid, due = E.raidAt(g);
    return `<div class="cols two"><section class="panel"><h2>Chariot raid on Alexandria${cite("30.4")}</h2><p class="soft small">Once in a game, from July 1941. It is planned seven Operations Stages ahead and costs nothing. Afterwards you share out the damage among the ships there.</p>${r && r.done ? `<p>The raid took place in GT ${esc(r.done)}.</p>` : due != null ? `<p><b>Planned for ${esc(E.ordText(due))}.</b></p><div class="row">${sel("die", "One die", DIE)}${s.die !== "" && REF.fleet.chariot[s.die] ? num("sum", `Sum of ${some(REF.fleet.chariot[s.die], "die", "dice")}`) : ""}<button data-act="fl-roll" data-id="raid">Roll the dice</button></div>${doing("raid", "Record the raid", { quiet: due > E.ordOf(g) && s.die === "" })}<h3>Change of plan</h3>${doing("drop", "Call it off", { plain: true, brief: true })}` : `<div class="row">${sel("scene", "Our game is", SCENES)}</div>${doing("plan", "Plan the raid")}`}
      <h3>Chances</h3><table><tr><th>Die</th><th>Damage Points</th></tr>${Object.entries(REF.fleet.chariot).map(([d, n]) => `<tr><td>${d}</td><td>${n ? `${n} to ${6 * n}, ${f(3.5 * n)} on average` : "none"}</td></tr>`).join("")}</table></section>
      <section class="panel"><h2>The San Giorgio${cite("30.17")}</h2>${sg ? `<p>She lies half sunk in Tobruk, ${esc(E.airPlace(sg.at))}, with Gun Rating ${f(sg.left)} and AA ${f(sg.aaNow)}. She fires at planes over Tobruk, and joins barrages into the next hexes on the Fight page. She cannot move, and is gone once engineers have cleared the harbor.</p>` : `<p class="empty">She is not in play. The app shows her while the port of Tobruk has levels lost to the San Giorgio and the Commonwealth does not hold it.</p>`}<h3>Enemy warships</h3><p class="soft small">Bomb them on a mission of the Air tab. Guns with Vulnerability 6 or more, and emplaced guns, may fire at ships in their own hex on the Fight page.${cite("30.35")}</p></section></div>`;
  }
  function view(g) {
    sync(g); const list = `<datalist id="fleetplaces"><option value="Alexandria"><option value="Valetta">${[...new Set(E.fleet(g).map((x) => x.at).filter(E.validHex))].map((x) => `<option value="${x}">`).join("")}</datalist>`; if (g.side === "ax") return axis(g);
    if (!E.fleet(g).length) return `${list}<section class="panel" style="max-width:44rem"><h2>The Mediterranean Fleet${cite("30.0")}</h2><p>Warships shell coastal hexes and fire at planes. The app keeps their damage, their stages at sea and in port, and their repairs.</p>${setup(false)}</section>`;
    const due = E.shipsDue(g); return `${list}<div class="cols two"><div class="stackcol">${fleetPanel(g)}</div><div class="stackcol">${due.length ? `<section class="panel"><h2>Ships arrive${cite("30.6")}</h2>${doing("come", "Add them at Alexandria")}</section>` : ""}${placePanel()}${damagePanel()}${fixPanel(g)}</div></div>`;
  }

  const safe = (fn) => (x) => { try { fn(x); } catch (e) { toast(e.message); } }, setAt = (p, v) => { const k = p.split("."); k.slice(0, -1).reduce((o, x) => (o[x] = o[x] || {}), s)[k[k.length - 1]] = v; };
  return {
    view,
    act: {
      "fl-do": safe((k) => { const a = JOBS[k](), bad = broken(a); if (bad && bad !== seen[k]) { seen[k] = bad; h.render(); return toast(a.issues.find((i) => i.level === "illegal").text); } const next = E.enact(game(), a); if (k === "go") s.to = ""; setGame(next); toast("Recorded. Undo takes it back."); }),
      "fl-pick": (k) => { s.pick = k ? Object.fromEntries(E.fleet(game()).filter((x) => !x.sunk).map((x) => [x.name, true])) : {}; h.render(); },
      "fl-roll": (k) => { const o = k === "hit" ? s.hit : s; o.die = D6(); const n = REF.fleet.chariot[o.die]; o.sum = n ? dice(n) : ""; if (k === "hit") o.lose = {}; h.render(); },
    },
    change(el) {
      const d = el.dataset; if (!d.fl) return false; const v = el.type === "checkbox" ? el.checked : el.type === "number" ? (el.value === "" ? "" : Math.max(0, Math.floor(+el.value || 0))) : el.value;
      if (d.flkey) { const o = val(d.fl); if (v === "" && d.fl === "hit.lose") delete o[d.flkey]; else o[d.flkey] = v; h.later(); return true; }
      setAt(d.fl, /(^|\.)die$/.test(d.fl) && v !== "" ? +v : ["to", "hit.at"].includes(d.fl) || (d.fl === "fix.v" && s.fix.k === "at") ? E.harborOf(v) || v : v);
      if (d.fl === "grp") s.list = E.openFleet(game(), v); if (d.fl === "fix.k") s.fix.v = ""; if (/^hit\.(raid|at|points|die|sum)$/.test(d.fl)) { s.hit.lose = {}; if (/raid|die/.test(d.fl)) s.hit.sum = ""; } if (d.fl === "die") s.sum = "";
      h.later(); return true;
    },
  };
};
