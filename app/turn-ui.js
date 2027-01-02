/* The This turn tab: checklist, warnings, initiative, arrivals, dice. Logic is in turn.js. */
window.CNATurnUI = function (h) {
  "use strict";
  const E = window.CNA, REF = E.REF, f = E.fmt, { esc, cite, check, opts, quiet } = h, game = () => h.game();
  const SIDE = { cw: "Commonwealth", ax: "Axis" }, PIP = [["", "\u2013"], ...[1, 2, 3, 4, 5, 6].map((d) => [d, d])];
  let dice = [], last = null, hold = {}, free = {}, seen = {};
  /* Where in the app a step is done: [button text, action, id]. */
  const GO = { IV: ["Weekly stores", "go", "stores"], "V.B": ["Set weather", "weather"], "V.C.1": ["Issue water", "go", "water"], "V.C.2": ["Forces", "tab", "forces"], "V.C.4a": ["See the work", "go", "works"], "V.C.4b": ["Construction", "go", "works"], "V.C.6": ["Trucks", "go", "trucks"],
    "III.A": ["Order replacements", "go", "replace"], "V.C.7": ["Ports", "go", "sea"], "V.E.1": ["Place the fleet", "go", "sea-fleet"], "V.E.2": ["See the fleet", "go", "sea-fleet"], "V.C.5a": ["See training", "go", "replace"], "V.C.5b": ["Training", "go", "replace"], "V.D": ["See arrivals", "go", "arrivals"], "V.H.1": ["Plan a move", "tab", "plan"], "V.G": ["Choose reserves", "go", "reserve"], "V.H.4": ["Release", "go", "reserve"], "V.M": ["Patrol", "go", "patrol"], "V.L.1": ["Tow", "go", "repair"], "V.L.2": ["Repair", "go", "repair"], "V.H.3b": ["Barrage", "go", "barrage"], "V.H.3c": ["Plan a retreat", "tab", "plan"], "V.H.3e": ["Anti-armor", "go", "armor"], "V.H.3f": ["Close Assault", "go", "assault"], "V.J": ["Plan a move", "tab", "plan"], "V.K": ["Railroad", "go", "rail"], "II.B": ["Raid on Malta", "go", "air-sea"], "II.C": ["Plan missions", "go", "air-fly"], "II.D": ["Malta", "go", "air-sea"], "III.B.1": ["Convoys", "go", "air-sea"], "III.B.2": ["Plan missions", "go", "air-fly"], "III.B.3": ["Results", "go", "air-hit"], "V.F.1": ["Plan missions", "go", "air-fly"], "V.F.2": ["Plan missions", "go", "air-fly"], "V.F.3": ["Air combat", "go", "air-war"], "V.F.4": ["Flak", "go", "air-war"], "V.F.5": ["Results", "go", "air-hit"], "V.F.6": ["Bring planes home", "go", "air-fly"], "V.F.7": ["Ready planes", "go", "air-ready"], "VIII.A": ["Bring planes home", "go", "air-fly"], "VIII.B": ["Ready planes", "go", "air-ready"], IX: ["End the stage", "end"] };
  /* The Axis does these in the Ports tab as well. */
  const SEA = { "III.A": ["Plan convoys", "go", "sea-plan"], "III.B.3": ["Our convoys", "go", "air-sea"], "V.D": ["Land convoys", "go", "sea-land"] };
  const button = (g) => (g ? `<button class="link" data-act="${g[1]}"${g[2] ? ` data-id="${g[2]}"` : ""}>${g[0]}</button>` : "");

  function tab() {
    const g = game(); if (g.id !== last) { last = g.id; dice = []; hold = {}; free = {}; }
    return `<div class="cols turn"><section class="panel">${checklist(g)}</section><div>${watch(g)}${notes(g)}${reserve(g)}${g.ops === 1 ? initiative(g) : ""}${dicePanel()}${coming(g)}</div></div>`;
  }
  function checklist(g) {
    const list = E.steps(g), guide = E.guideOf(g), done = list.filter((s) => s.done).length; let part = "";
    return `<h2>Sequence of play</h2><div class="row"><button class="main" data-act="go" data-id="pilot" data-k="gopilot">Let the computer play our turn</button></div><p class="soft small">${done} of ${list.length} done. Tick a step when you finish it. Steps this app records tick themselves.</p>
      <div class="row">${check('data-guide="air" data-k="gair"', guide.air, "Air game")}${check('data-guide="sea" data-k="gsea"', guide.sea, "Ships and coastal shipping")}<label class="f">This stage we go<select data-guide="first" data-k="gfirst">${opts([["", "Not settled"], ["us", "First"], ["them", "Second"]], guide.first)}</select></label></div>
      <ol class="steps">${list.map((s) => {
        const title = s.part ? `${SIDE[s.part]} part` : s.scope === "game_turn" ? "Whole Game-Turn" : `Operations Stage ${g.ops}, both sides`, head = title !== part ? `<li class="part">${title}${s.part ? ` <button class="link" data-act="t-again" data-id="${s.part}">Another round of movement and combat</button>` : ""}</li>` : ""; part = title;
        return `${head}<li class="${s.now ? "now" : s.done ? "done" : ""}">${check(`data-step-done="${esc(s.id)}" data-k="t${esc(s.id)}"${s.auto ? " disabled" : ""}`, s.done, `<span>${esc(s.name)}</span>`)}${s.part && s.part !== g.side && !["V.H.3b", "V.H.3c", "V.H.3e", "V.H.3f"].includes(s.step) ? "" : `${s.step === "III.A" && g.side === "cw" ? "" : button(GO[s.step])}${g.side === "ax" ? ` ${button(SEA[s.step])}` : ""}`}${s.now && s.text ? `<br><span class="soft small">${esc(s.text)}</span>` : ""}</li>`; }).join("")}</ol>`;
  }
  function watch(g) {
    const list = E.attention(g);
    return `<section class="panel"><h2>Needs attention</h2>${list.length ? `<ul class="issues">${list.map((x) => `<li class="${x.level}">${esc(x.text)}${cite(x.cite)} ${x.ids && x.ids.length > 1 ? button(["See them", "arm-only", x.ids.join()]) : x.unit ? button(["Open", "t-unit", x.unit]) : x.view ? button(["Do it", "go", x.view]) : x.act ? button([x.act === "add" ? "Add them" : "Set it", x.act, x.id]) : ""}</li>`).join("")}</ul>` : `<p class="empty">Nothing stands out.</p>`}${E.blankUnits(g).length ? `<div class="row"><button data-act="t-blank">Fill in the missing ratings</button></div>` : ""}</section>`;
  }
  /* ---------- the player's own notes ---------- */
  const typed = () => ({ text: document.getElementById("ntext").value, gt: document.getElementById("ngt").value, ops: document.getElementById("nops").value, hex: document.getElementById("nhex").value });
  function notes(g) {
    const list = E.notesOf(g);
    return `<section class="panel" id="notes"><h2>Notes</h2>${list.length ? `<ul class="issues">${list.map((x) => `<li class="${E.noteDue(g, x) ? "cost" : "note"}">${esc(E.noteWhen(x))}${esc(x.text)} <button class="link" data-act="t-noted" data-id="${x.id}" data-k="nd${x.id}">Done</button></li>`).join("")}</ul>` : `<p class="soft small">Plans and promises the app cannot know. A dated note comes up under Needs attention when it is due.</p>`}
      <label class="f" style="display:flex">Note<input id="ntext" data-hold data-k="ntext" maxlength="300" placeholder="Send the empty convoy back to Tobruk"></label><div class="row" style="margin-top:.4rem"><label class="f">Game-Turn<input id="ngt" data-hold data-k="ngt" type="number" min="1" max="111"></label><label class="f">Stage<select id="nops" data-hold data-k="nops">${opts([[1, 1], [2, 2], [3, 3]], 1)}</select></label><label class="f">Hex<input class="hex" id="nhex" data-hold data-k="nhex" maxlength="6"></label><button data-act="t-note" data-k="tnote">Add the note</button></div></section>`;
  }
  /* ---------- Reserve (18) ---------- */
  const LEVEL = { stop: "Needed", illegal: "Not allowed", cost: "Limit", note: "Limit" }, bad = (a) => a.issues.filter((i) => i.level === "illegal").map((i) => i.text).join("|");
  const chosen = (box) => Object.keys(box).filter((id) => box[id] && game().units[id]), JOBS = { hold: () => E.designate(game(), chosen(hold)), free: () => E.releaseReserves(game(), chosen(free)) };
  const doing = (name, label) => { const a = JOBS[name](); seen[name] = bad(a); const list = a.issues.filter((i) => i.level !== "stop"); return `${list.length ? `<ul class="issues">${list.map((i) => `<li class="${i.level}"><b>${LEVEL[i.level]}</b>${esc(i.text)}${cite(i.cite)}</li>`).join("")}</ul>` : ""}<div class="row"><button class="main" data-act="t-reserve" data-id="${name}"${a.blocked ? " disabled" : ""}>${a.legal || a.blocked ? label : "Do it anyway"}</button></div>`; };
  function reserve(g) {
    const held = Object.values(g.units).filter((u) => u.stage.reserve && !(u.parent && g.units[u.parent] && g.units[u.parent].stage.reserve === u.stage.reserve)), can = Object.values(g.units).filter((u) => E.mayHold(u) && !u.stage.reserve && E.validHex(E.normHex(u.hex))).sort((a, b) => a.hex.localeCompare(b.hex) || a.name.localeCompare(b.name));
    const line = (box, u, extra) => `<label class="unit"><input type="checkbox" data-hold-unit="${box}" data-uid="${u.id}" data-k="${box}${u.id}"${(box === "hold" ? hold : free)[u.id] ? " checked" : ""}><span class="name">${esc(u.name)}</span><span class="soft small">${extra}</span></label>`;
    return `<section class="panel" id="reserve"><h2>Reserve${cite("18.0")}</h2><p class="soft small">Units held back may join in after the first round of movement and combat, even far from the enemy. Holding and releasing cost no CP.</p>
      ${held.length ? `<h3>Held now</h3>${held.map((u) => line("free", u, `Reserve ${u.stage.reserve}${u.stage.wasI ? " from the next Movement Segment" : ""}, ${esc(E.normHex(E.topOf(g, u).hex))}`)).join("")}<p class="soft small">Tick the units to release. At the first release of the stage the rest of Reserve I becomes Reserve II.</p>${doing("free", "Record the Reserve Release")}` : ""}
      ${can.length ? `<details data-keep="hold"${h.isOpen("hold")}><summary>Hold units in Reserve</summary><p class="soft small">Everything attached is held too. Detach a unit first to hold it alone.</p>${can.map((u) => line("hold", u, esc(E.normHex(u.hex)))).join("")}${doing("hold", "Place in Reserve I")}</details>` : held.length ? "" : `<p class="empty">Place units in a hex first.</p>`}</section>`;
  }
  function initiative(g) {
    const guide = E.guideOf(g), r = E.initiative(g.gt, guide), d = guide.dice, c = r.cw + +d.cw, a = r.ax + +d.ax, ready = d.cw && d.ax;
    return `<section class="panel"><h2>Initiative${cite("7.14")}</h2><div class="chips">${check('data-guide="rommel" data-k="grom"', guide.rommel, "Rommel is on the maps")}${check('data-guide="german" data-k="gger"', guide.german, "German land combat units are on the maps")}</div>
      <p>Commonwealth ${r.cw}, Axis ${r.ax}. Each side adds one die. The Commonwealth wins ${Math.round(100 * r.odds)}% of the time.</p>${guide.rommel ? `<p class="soft small">First the Axis rolls two dice. On 12 Rommel is in Germany for this Game-Turn, and the Axis rating is 3.${cite("31.0")}</p>${guide.hurt ? `<p class="small">Rommel is wounded after a raid, so the Axis rating is 3.${cite("27.92")}</p>` : ""}<p>${check('data-guide="away" data-k="gaway"', guide.away, "Rolled 12: Rommel is in Germany")}</p>` : ""}
      <div class="row"><label class="f">Commonwealth die<select data-guide="cw" data-k="gcw">${opts(PIP, d.cw || "")}</select></label><label class="f">Axis die<select data-guide="ax" data-k="gax">${opts(PIP, d.ax || "")}</select></label><button data-act="t-init">Roll both</button>${ready ? `<b>${c === a ? "A tie: roll again" : `${c > a ? "Commonwealth" : "Axis"} has the initiative, ${Math.max(a, c)} to ${Math.min(a, c)}`}</b>` : ""}</div></section>`;
  }
  const dicePanel = () => `<section class="panel"><h2>Dice</h2><div class="row"><button data-act="t-dice" data-id="1">One die</button><button data-act="t-dice" data-id="2">Two dice, added</button><button data-act="t-dice" data-id="66">Two dice, 11 to 66</button><button data-act="t-dice" data-id="3">Three dice</button></div>${dice.length ? `<p class="roll"><b class="num">${esc(dice[0])}</b> <span class="soft small">${dice.length > 1 ? `Before: ${esc(dice.slice(1, 8).join("; "))}` : ""}</span></p>` : ""}</section>`;
  function coming(g) {
    const list = E.upcoming(g, 4), WHAT = { arrive: "Arrives", withdraw: "Withdraw", return: "Returns", replace_hq: "Exchange", replacement_points: "Replacements" };
    return `<section class="panel" id="arrivals"><h2>The next four Game-Turns</h2>${list.length ? list.map((x) => { const now = x.gt === g.gt && x.ops === g.ops; return `<h3>${esc(E.dateOf(x.gt))}, GT ${x.gt}/${x.ops}${now ? ", now" : ""}</h3>
      <ul class="small">${x.events.map((e) => `<li>${esc(e)}</li>`).join("")}${x.printed.map((s) => `<li><b>${WHAT[s.what]}:</b> ${esc(s.text)}${s.trucks ? `. ${s.what === "withdraw" ? "It must" : "Trucks:"} ${esc(s.trucks)}` : ""}${s.why ? ` <span class="soft">Not on the printed schedule. ${esc(s.why)}</span>` : ""}</li>`).join("")}</ul>
      ${x.units.length ? `<details data-keep="arr${x.gt}/${x.ops}"${h.isOpen(`arr${x.gt}/${x.ops}`)}><summary class="small">${x.units.length} unit${x.units.length > 1 ? "s" : ""} on the organization sheets</summary><p class="small">${x.units.map((k) => esc(REF.units[k].name)).join(", ")}</p></details>${now ? `<button data-act="add" data-id="${x.gt}/${x.ops}">Add them to the game</button>` : ""}` : ""}`; }).join("") : `<p class="empty">Nothing is scheduled.</p>`}</section>`;
  }
  const d6 = () => 1 + Math.floor(Math.random() * 6);
  return {
    tab,
    act: {
      "t-note": () => { const a = E.addNote(game(), typed()); if (a.blocked) return h.toast(a.issues[0].text); for (const id of ["ntext", "ngt", "nhex"]) document.getElementById(id).value = ""; h.setGame(E.enact(game(), a)); },
      "t-noted": (id) => { const a = E.endNote(game(), id); if (!a.blocked) h.setGame(E.enact(game(), a)); },
      "t-dice": (k) => { const a = d6(), b = d6(), c = d6(); dice.unshift(k === "1" ? `${a}` : k === "2" ? `${a} + ${b} = ${a + b}` : k === "66" ? `${a}${b}` : `${a} + ${b} + ${c} = ${a + b + c}`); dice.length = Math.min(dice.length, 12); h.render(); },
      "t-init": () => quiet(E.setGuide(game(), { diceAt: game().gt, heldAt: 0, rolled: 0, dice: { cw: d6(), ax: d6() } })),
      "t-reserve": (name) => { try { const a = JOBS[name](), b = bad(a); if (b && b !== seen[name]) { h.render(); return h.toast(a.issues.find((i) => i.level === "illegal").text); } const next = E.enact(game(), a); hold = {}; free = {}; h.setGame(next); h.toast(a.title); } catch (e) { h.toast(e.message); } },
      "t-again": (part) => { const g = game(); if (part === g.side && (chosen(free).length || Object.values(g.units).some((u) => u.stage.reserve === "I" || u.stage.wasI || u.stage.freed))) { const next = E.enact(g, E.releaseReserves(g, chosen(free), true)), e = next.log[next.log.length - 1]; free = {}; h.setGame(next); if (e.lines.length) h.toast([/^Released/.test(e.title) ? e.title : "", ...e.lines.filter((l) => /^Now/.test(l))].filter(Boolean).join(". ")); } if (Object.values(g.units).some((u) => u.stage.seg || u.stage.pin || u.stage.segBy)) h.edit("New Combat Segment", (n) => E.newSegment(n), ["Pins end. Fighting costs CP again."]); quiet(E.again(game(), part)); },
      "t-unit": (id) => h.openUnit(id),
      "t-blank": () => { const a = E.standIn(game()); if (a.blocked) return h.toast("No such unit is left."); h.setGame(E.enact(game(), a)); h.toast(a.title); },
    },
    change(el) {
      const d = el.dataset, g = game();
      if (d.holdUnit) { (d.holdUnit === "hold" ? hold : free)[d.uid] = el.checked; h.later(); return true; }
      if (d.stepDone) { quiet(E.tick(g, d.stepDone, el.checked)); return true; }
      if (!d.guide) return false;
      const v = el.type === "checkbox" ? el.checked : el.value, k = d.guide;
      quiet(E.setGuide(g, k === "first" ? { firsts: { ...(g.guide || {}).firsts, [`${g.gt}/${g.ops}`]: v }, asked: "" } : k === "away" ? { awayAt: v ? g.gt : 0, called: 0 } : k === "cw" || k === "ax" ? { diceAt: g.gt, heldAt: 0, rolled: 0, dice: { ...E.guideOf(g).dice, [k]: +v || "" } } : { [k]: v })); return true;
    },
  };
};
