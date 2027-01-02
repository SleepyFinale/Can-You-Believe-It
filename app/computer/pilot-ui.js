/* The Computer tab: the strong computer plays our turn, stops for dice and answers, and lists what to do on the board. Logic is in pilot.js and enemy.js. */
window.CNAPilotUI = function (h) {
  "use strict";
  const P = window.P, E = window.CNA, f = E.fmt, { esc, opts, cite, check, place, toast, setGame } = h, game = () => h.game(), PI = P.pilot, FOE = P.enemy;
  const TITLE = "Computer: ", key = (g) => `${g.id} ${g.gt}/${g.ops}`, KIND = { ...Object.fromEntries(E.PATROL_TYPES) };
  /** Lines of the log that ask for something to be done with the counters. */
  const BOARD = /^(Move |Tell the enemy:|Towed: |Ship \w+ (sails|loads)|Rommel )| attached to |detached|: supply dump at|^Arrived at| leaves (Tripoli|Tunis)| arrives? (at|in|by) |^Added \d+ units? at|It is on the map at |Now at [A-E]\d{4}: |withdrawn| delivered to |^By sea from .*(Stacking Point|\d CP)|^Surrendered at |Destroyed Tank Marker at |^(Set up|Trucks at the start|Supplies at the start|Reserve I:|Released from Reserve)|^Squadron .* at [A-E]\d{4}.*, SGSU|: [a-z ]+ at [A-E]\d{4}\. Used at once|^(LRDG|Sonderkommando).* (moves|stands)|^[^:]*(sail|return)s? .*(to|for) (Alexandria|[A-E]\d{4})/, BOOKED = /^(Ordered|Units for|Training|Production)/;
  const fresh = () => ({ raw: {}, wrong: {}, text: "", rows: null, whole: false, sure: false, all: false });
  let s = { ...fresh(), auto: false, one: false }, last = "", timer = 0, wait = false, halt = false, fault = "";
  const run = () => PI.run(), ours = () => run() && run().base === game(), busy = () => ours() && run().state === "busy" && !!timer;
  const cited = (t) => { const m = /^(.*?)\s*\[([\d., -]+)\]$/.exec(t); return m ? `${esc(m[1])}${cite(m[2])}` : esc(t); };
  function sync(g) { if (key(g) === last) return; if (last) { stop(); PI.close(); } s = { ...fresh(), auto: s.auto, one: false }; last = key(g); fault = ""; }
  const stop = () => { clearTimeout(timer); timer = 0; };

  /* ---------- running ---------- */
  function begin(o = {}) { stop(); halt = false; fault = ""; s.raw = {}; s.wrong = {}; s.sure = false; PI.open(game(), { auto: { breakdown: s.auto }, pool: ours() ? run().pool : [], ...o }); later(); h.render(); }
  /* ---------- the enemy's counters from VASSAL ---------- */
  /** Put what a VASSAL game shows on the list. Returns whether the list can be used. */
  function take(pieces, from) {
    const g = game(), x = FOE.look(g, pieces), had = E.recon(g).seen.length, bad = x.a.issues.find((i) => i.level === "stop"); if (bad) { s.unread = bad.text; return false; }
    if (!x.rows.length && (had || !x.mine)) { s.unread = `${from} shows none of the enemy's counters on the map${x.mine ? "" : ", and none of ours"}. Is it the right game?`; return false; }
    s.unread = ""; s.board = { n: x.rows.length, from, strange: x.strange, twice: x.twice }; s.rows = null; if (!FOE.upToDate(g, x.rows, x.dumps)) setGame(E.enact(g, x.a)); return true;
  }
  /** Look at the open game. While the link is on, every start of the computer begins with this. */
  async function look() { const g = game(); let pieces; try { pieces = await h.counters(); } catch (e) { s.unread = e.message; return false; } return game() === g ? take(pieces, "The open game") : (s.unread = "The book changed meanwhile.", false); }
  async function play(o) {
    if (wait) return; if (h.linked() && !o.asis) { wait = true; h.render(); const ok = await look(); wait = false; if (!game()) return; if (!ok) { s.want = o; toast(`The enemy's counters were not read. ${s.unread}`); return h.render(); } } s.unread = ""; s.want = null; s.one = !!o.one;
    if (paused() && !o.hit && !o.go) { run().state = "busy"; halt = false; later(); return h.render(); } begin({ go: !!o.go, hit: !!o.hit });
  }
  function file() {
    const i = document.createElement("input"); i.type = "file"; i.accept = ".vsav"; i.onchange = async () => { const g = game(), x = i.files[0]; if (!x) return; try { const save = await E.readSave(await x.arrayBuffer()); if (game() !== g) return; if (!take(save.pieces, x.name)) toast(s.unread); else if (save.other) toast("The save is from another version of the module, so check the hexes."); s.unread = ""; } catch (e) { toast(e.message); } h.render(); }; i.click();
  }
  /** Between two steps, or between movement and combat: the computer stopped because it was asked for one step only. */
  const paused = () => !!ours() && run().state === "pause";
  const later = () => { timer = setTimeout(slice); };
  function keep() { const g = PI.book(); if (g !== game()) setGame(g); }
  function slice() {
    timer = 0; if (!game() || key(game()) !== last) return; if (!ours()) { PI.close(); toast("The book changed, so the computer stopped. What it had not saved yet is not done."); return h.render(); } if (!document.getElementById("ai-now")) halt = true; let how;      // halt: the player went to another page
    try { how = PI.tick(40); } catch (e) { fault = e.message; how = "stop"; }
    if (how === "busy" && !halt) { const el = document.getElementById("ai-now"); if (el) el.textContent = run().step; return later(); }
    if (how === "save" && !halt) { keep(); if (!s.one || !run().end) return later(); run().state = "pause"; return h.render(); }
    keep(); if (how === "ask") { s.raw = Object.fromEntries(run().q.fields.filter((x) => x.value != null).map((x) => [x.k, x.value])); s.wrong = {}; } if (halt || how === "stop") PI.close(); halt = false; h.render();
  }
  function reply() { const c = PI.answer(s.raw); s.wrong = c.wrong; if (!c.ok) { toast(Object.values(c.wrong)[0]); return h.render(); } s.raw = {}; later(); h.render(); }

  /* ---------- what the computer has done this stage ---------- */
  const mine = (g) => g.log.filter((e) => e.gt === g.gt && e.ops === g.ops && e.title.startsWith(TITLE));
  /** Entries at the end of the log that can be taken back together. */
  function tail(g) { let n = 0; for (let i = g.log.length - 1; i >= 0; i--, n++) { const e = g.log[i]; if (!e.undo || !e.title.startsWith(TITLE) || e.gt !== g.gt || e.ops !== g.ops) break; } return n; }
  const lineId = (e, i) => `${e.gt}/${e.ops}|board|${e.at}.${e.n}.${i}`;
  /** Lines that VASSAL has carried out: [entry, number, is more left to do]. One with more to do stays in the list, as moved. Those of an entry that is gone by now are left alone. */
  function tickLines(lines) {
    const g = game(); if (!g) return; const has = new Set(mine(g).map((e) => lineId(e, 0))), ids = lines.filter(([e]) => has.has(lineId(e, 0))).map(([e, i, more]) => lineId(e, i) + (more ? ".moved" : "")); if (!ids.length) return;
    if (!ours()) return h.quiet(ids.reduce((x, id) => E.tick(x, id, true), g)); h.quiet(PI.tickOff(ids));
  }
  function orders(g) {
    const list = mine(g), todo = [], notes = [], rest = [], ticked = E.guideOf(g).done;
    for (const e of list) e.lines.forEach((l, i) => { const id = lineId(e, i), m = /^For you: (.*)$/.exec(l); if (m) notes.push(m[1]); else if (BOARD.test(l) && !BOOKED.test(l)) todo.push({ id, text: l.replace(/ Breakdown, [^:]*: [^=]*= 0 broken down\.?/g, "").trim().replace(/^Move /, ticked.includes(`${id}.moved`) ? "Moved in VASSAL, see to the rest: " : "Move "), done: ticked.includes(id), step: e.title.slice(TITLE.length) }); else rest.push(l); });
    const open = todo.filter((x) => !x.done), show = s.all ? todo : open; let was = "";
    return `<section class="panel"><h2>To do on the board</h2><p class="soft small">${h.linked && h.linked() ? "VASSAL follows by itself, and what it has done is ticked off here. The rest is for you: what to tell the enemy, ships, air facilities and vehicles lost." : "Do these in VASSAL or on your map, from top to bottom, and tick them off."}</p>${show.length ? show.map((x) => { const head = x.step === was ? "" : `<h3>${esc(x.step)}</h3>`; was = x.step; return `${head}<div class="ordered">${check(`data-ai-tick="${x.id}" data-k="ait${x.id}"`, x.done, esc(x.text))}</div>`; }).join("") : `<p class="empty">${todo.length ? "All done." : "Nothing yet."}</p>`}
      ${todo.length > open.length ? `<button class="link" data-act="ai-all" data-k="aiall">${s.all ? "Hide" : "Show"} the ${todo.length - open.length} done</button>` : ""}
      ${notes.length ? `<h3>Left to you</h3><ul class="small">${[...new Set(notes)].map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
      ${rest.length ? `<details data-keep="aibook"${h.isOpen("aibook")}><summary>Written in the book: ${rest.length}</summary><ul class="small">${rest.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></details>` : ""}</section>`;
  }

  /* ---------- questions ---------- */
  function field(q, x) {
    if (!PI.shown(x, s.raw)) return ""; const at = `data-ai="${x.k}" data-k="ai${x.k}"`, v = s.raw[x.k] == null ? "" : s.raw[x.k], bad = s.wrong[x.k] ? ` <b class="wrong">${esc(s.wrong[x.k])}</b>` : "";
    const box = x.type === "text" ? (x.lines ? `<textarea rows="${x.lines}" ${at}>${esc(v)}</textarea>` : `<input ${at} value="${esc(v)}">`) : x.type === "choice" ? `<select ${at}>${opts([...(x.value == null ? [["", "Choose"]] : []), ...x.options], v)}</select>` : x.type === "hex" ? `<input${x.also ? "" : ` class="hex" maxlength="6"`} ${at} value="${esc(v)}">` : x.type === "rolls" ? `<input inputmode="numeric" autocomplete="off" ${at} value="${esc(v)}" placeholder="${x.die === 66 ? "35 12 64" : "3 5 1"}">` : `<input type="number" ${at} min="${{ d6: 1, d66: 11, "2d6": 2 }[x.type] || x.min || 0}" max="${{ d6: 6, d66: 66, "2d6": 12 }[x.type] || x.max || ""}" value="${esc(v)}">`;
    return `<label class="f"${x.lines ? ` style="width:100%"` : ""}>${esc(x.label)}${bad}${box}</label>`;
  }
  function question() {
    const q = run().q, dice = q.fields.some((x) => ["d6", "d66", "2d6", "rolls"].includes(x.type) && PI.shown(x, s.raw));
    return `<section class="panel" id="ai-ask"><h2>${esc(q.title)}</h2>${(q.tell || []).length ? `<ul class="issues">${q.tell.map((t) => `<li class="note"><b>Tell the enemy</b>${esc(t)}</li>`).join("")}</ul>` : ""}${q.text.map((t) => `<p>${cited(t)}</p>`).join("")}
      <div class="row ask">${q.fields.map((x) => field(q, x)).join("")}</div>${q.kind === "breakdown" ? `<div class="chips">${check(`data-ai-auto data-k="aiauto"`, s.auto, "Let the app roll all breakdown dice from now on")}</div>` : ""}
      <div class="row" style="margin-top:.8rem"><button class="main" data-act="ai-reply" data-k="aireply">Go on</button>${dice ? `<button data-act="ai-roll" data-k="airoll">Roll the dice in the app</button>` : ""}<button data-act="ai-leave" data-k="aileave">Stop here</button></div></section>`;
  }

  /* ---------- the enemy's counters ---------- */
  function enemy(g) {
    const seen = E.recon(g).seen, old = seen.filter((x) => x.gt !== g.gt || x.ops !== g.ops).length;
    const rows = seen.slice().sort((a, b) => a.hex.localeCompare(b.hex) || a.name.localeCompare(b.name)).map((x) => `<tr><td><input class="hex" maxlength="6" data-ai-seen="${x.id}.hex" data-k="aish${x.id}" aria-label="Hex of ${esc(x.name)}" value="${esc(x.hex)}"></td><td>${esc(x.name)} <span class="soft small">${esc(KIND[x.type] || "")}${x.gt !== g.gt || x.ops !== g.ops ? `, GT ${x.gt}/${x.ops}` : ""}</span></td><td class="n"><input type="number" min="0" data-ai-seen="${x.id}.toe" data-k="aist${x.id}" aria-label="TOE of ${esc(x.name)}" value="${x.toe == null ? "" : esc(x.toe)}"></td><td><button class="link" data-act="ai-gone" data-id="${x.id}" data-k="aig${x.id}" aria-label="Remove ${esc(x.name)}">Remove</button></td></tr>`).join("");
    const lock = busy() || (ours() && run().q);
    return `<section class="panel"><h2>The enemy's counters</h2>${lock ? `<p><b>Answer or stop first to change these.</b></p>` : ""}<fieldset${lock ? " disabled" : ""}>${fromBoard()}
      ${s.rows ? preview() : `<details data-keep="aitype"${h.isOpen("aitype")}><summary>Type or paste them instead</summary><label class="f">Paste or type counters, one on a line<textarea rows="5" id="aibox" data-hold data-ai-text data-k="aitext" placeholder="C4321 II/62&#10;C4120 XX/7 Pz 24 TOE">${esc(s.text)}</textarea></label><p class="soft small">Each line has a hex and the text on the counter or its long name. Lines copied from VASSAL's chat or its Inventory window work too.</p><div class="row"><button class="main" data-act="ai-read" data-k="airead">Read the list</button></div></details>`}
      ${seen.length ? `<h3>${seen.length} entered${old ? `, ${old} of them in an earlier stage` : ""}</h3><div class="scroll"><table><tr><th>Hex</th><th>Counter</th><th class="n">TOE, if known</th><th></th></tr>${rows}</table></div>` : `<p class="empty">No enemy counter is entered.</p>`}</fieldset></section>`;
  }
  /** Where the list comes from: the open VASSAL game, a saved one, or what is typed. */
  function fromBoard() {
    const on = h.linked(), b = s.board; return `<p>${on ? "The computer reads these from the open VASSAL game each time you let it play. It sees what you see: which of his counters and dumps stand in which hex. It does not look at his charts or at what is written on his markers." : "The computer sees only what is listed here. A counter that is missing does not exist for it. With the live link on the VASSAL page it reads them from the board by itself."}</p>
      <div class="row">${on ? `<button class="main" data-act="ai-look" data-k="ailook"${wait ? " disabled" : ""}>${wait ? "Reading VASSAL" : "Read them from VASSAL now"}</button>` : ""}<button data-act="ai-file" data-k="aifile">Read a saved VASSAL game</button></div>
      ${s.unread ? `<ul class="issues"><li class="cost"><b>Not read</b>${esc(s.unread)}</li></ul>` : ""}${b && (b.strange.length || b.twice.length) ? `<ul class="issues">${b.strange.length ? `<li class="note"><b>Not in the book</b>${esc(b.strange.slice(0, 8).map((x) => `${x.label} at ${x.hex}`).join(", "))}${b.strange.length > 8 ? " and more" : ""}: taken for infantry of common strength. Enter the TOE if you know it.</li>` : ""}${b.twice.length ? `<li class="cost"><b>In two hexes</b>${esc(b.twice.slice(0, 8).join(", "))}: only one of them counts.</li>` : ""}</ul>` : ""}`;
  }
  function preview() {
    const line = (x, i) => { const at = (k) => `data-ai-row="${i}.${k}" data-k="air${i}${k}"`; return `<tr><td>${x.gone ? "Off the map" : `<input class="hex" maxlength="6" ${at("hex")} aria-label="Hex" value="${esc(x.hex)}">`}</td><td>${x.refs.length === 1 ? esc(FOE.longName(x.refs[0])) : x.refs.length ? `<select ${at("ref")} aria-label="Which ${esc(x.name)}">${opts([["", `Which ${x.name}?`], ...x.refs.map((k) => [k, FOE.longName(k)])], x.ref)}</select>` : x.gone ? esc(x.name) : `${esc(x.name)} <select ${at("type")} aria-label="Type of ${esc(x.name)}">${opts([["", "Not known. What type?"], ...E.PATROL_TYPES], x.type)}</select>`}${x.why && !x.fixed ? ` <b class="wrong">${esc(x.why)}</b>` : x.own ? ` <b class="wrong">We have a counter with this text too. Is it his?</b>` : ""}</td><td>${check(at("skip"), x.skip, "Leave out")}</td></tr>`; };
    const wait = s.rows.filter((x) => !x.skip && !ready(x)).length;
    return `<h3>Is this right?</h3>${s.rows.length ? `<div class="scroll"><table><tr><th>Hex</th><th>Counter</th><th></th></tr>${s.rows.map(line).join("")}</table></div>` : `<p class="empty">No counter was found in the text.</p>`}<div class="chips">${check(`data-ai-whole data-k="aiwhole"`, s.whole, "This is the whole list. Remove every other counter")}</div>
      <div class="row"><button class="main" data-act="ai-enter" data-k="aienter"${wait || !s.rows.length ? " disabled" : ""}>Enter these</button><button data-act="ai-back" data-k="aiback">Back to the text</button>${wait ? `<span class="soft small">${wait} still need${wait === 1 ? "s" : ""} an answer.</span>` : ""}</div>`;
  }
  const ready = (x) => { if (x.gone) return x.refs.length < 2 || !!x.ref; const at = E.map.onSheet(E.normHex(x.hex)); return E.validHex(at) && E.map.land(at) && !!(x.ref || (x.refs.length === 1 && x.refs[0]) || (!x.refs.length && x.type)); };

  /* ---------- the page ---------- */
  const single = (name, go, off) => `<button data-act="ai-play" data-id="${go ? "go-" : ""}one" data-k="aione"${off || wait ? " disabled" : ""}>Only the next step: ${esc(name)}</button>`;
  /** Where we are in the sequence of play, and who is the phasing player. The phasing player moves and attacks; the other one answers (V.H). */
  function where(g, x) {
    const us = g.side === "cw" ? "Commonwealth" : "Axis", them = g.side === "cw" ? "Axis" : "Commonwealth", at = `<p><b>Game-Turn ${g.gt}, Operations Stage ${g.ops}</b>${x.at ? `, step ${x.at} of the sequence of play` : ""}: ${esc(x.part)}</p>`, line = (who, how) => `<li class="note"><b>${who}</b>${how}</li>`;
    if (x.part === "Our part") return `${at}<ul class="issues">${line("Phasing: we", ` (${us}). We move, attack, drive the truck convoys, repair and patrol.`)}${line("Non-phasing: the enemy", ` (${them}). He may react to our moves, answers our barrage and anti-armor fire, and may go back before our assault.`)}</ul>`;
    if (x.part === "The enemy's part") return `${at}<ul class="issues">${line("Phasing: the enemy", ` (${them}). He designates Reserves, moves and fights, drives his truck convoys, repairs and patrols.`)}${line("Non-phasing: we", ` (${us}). We may react to his moves, answer his barrage and anti-armor fire, and go back before his assault with units that are not pinned.`)}</ul>`;
    return x.part === "Both sides" || x.part === "Whole Game-Turn" ? `${at}<ul class="issues">${line("No phasing player", ". Both sides do this before either has his part.")}</ul>` : at;
  }
  const again = (his) => `<button class="main" data-act="ai-play" data-id="go" data-k="aigo"${wait ? " disabled" : ""}>${wait ? "Reading VASSAL" : his ? "He is done. Go on" : "Go on"}</button>${s.unread ? ` <button data-act="ai-play" data-id="goasis" data-k="aigoasis">${s.want && s.want.hit ? "Ask with the list as it is" : "Go on with the list as it is"}</button>` : ""}`;
  function control(g) {
    const steps = PI.steps(g), left = steps.filter((x) => !x.done), next = left[0], n = tail(g), us = g.side, first = E.guideOf(g).first;
    let head = ""; const list = `<ol class="steps">${steps.map((x) => `${x.part === head ? "" : `<li class="part">${esc((head = x.part))}</li>`}<li class="${x === next ? "now" : x.done ? "done" : ""}"><span>${x.done ? "✓ " : ""}${esc(x.name)}${x.at ? ` <span class="soft small">${x.at}</span>` : ""}</span></li>`).join("")}</ol>`;
    if (busy()) return `<section class="panel"><h2>The computer is playing</h2><p aria-live="polite">Now: <b id="ai-now">${esc(run().step)}</b></p>${next ? where(g, next) : ""}<button data-act="ai-stop" data-k="aistop">Stop</button>${list}</section>`;
    const seen = E.recon(g).seen, old = seen.filter((x) => x.gt !== g.gt || x.ops !== g.ops).length, gate = next && next.gate, start = !steps.some((x) => x.done);
    const warn = !Object.keys(g.units).length && !E.settingUp(g) ? "There are no units in this game yet." : "", open = E.setupDue(g).length > 0, early = !warn && open && !start ? "The set-up is not finished. Go on, and the computer places what is left." : open ? "The computer first places what the scenario still lacks. Place anything you want elsewhere yourself before you start." : "";
    const his = gate && next.k === "his", half = paused() && run().end === "Movement", name = half ? "Combat" : next ? next.name : "", after = his ? (left[1] || { name: "" }).name : name;
    const counters = h.linked() ? "The computer first reads his counters from VASSAL." : `Check his counters first: ${seen.length ? `${seen.length} entered${old ? `, <b>${old} not looked at this stage</b>` : ""}` : "<b>none is entered, so the computer would play as if nobody were there</b>"}.`, off = warn ? " disabled" : "";
    const go = h.linked() ? again(his) : `<button class="main" data-act="ai-play" data-id="go" data-k="aigo"${off}>${his ? "He is done, and his counters are right. Go on" : "His counters are right. Go on"}</button>`;
    const body = !next ? `<p>${first === "us" ? "Our part and the enemy's are over." : "Our part is over, and the enemy has had his."} Finish what is left to you, then end the Operations Stage.</p>`
      : his ? `<p><b>It is the enemy's part now.</b> ${first === "us" ? "We went first and our part is played." : "He goes first, and nothing of our part is played before he is done."} The computer waits while he moves, fights and brings up his trucks.</p><p>Record what he does to us on the Fight and Air pages. If he attacks, the computer can say whether our units go back before the assault.</p><p>When he is done, go on. ${counters}</p><div class="row">${go}<button data-act="ai-play" data-id="hit" data-k="aihit"${off || (wait ? " disabled" : "")}>He attacks one of our hexes</button>${after ? single(after, true, warn) : ""}</div>`
        : gate ? `<p>The planes of both sides fly next, before anyone moves. ${counters}</p><div class="row">${go}${single(name, true, warn)}</div>`
          : `<p>${start ? `The computer plays the ${us === "cw" ? "Commonwealth" : "Axis"} for this Operations Stage, in the order of the sequence of play. It stops when you must roll dice or ask the enemy something, and waits while the enemy has his part. It never rolls unless you let it. Undo goes back one stop at a time.` : `${half ? "Our movement is over. Do the moves on the board, then go on." : `Next: <b>${esc(name)}</b>.`}`}</p><div class="row"><button class="main" data-act="ai-play" data-k="aiplay"${off}>${start ? "Play our turn" : "Go on with our turn"}</button>${single(name, false, warn)}${s.unread && h.linked() ? ` <button data-act="ai-play" data-id="asis" data-k="aiasis">Go on with the list as it is</button>` : ""}</div><p class="soft small">The first button plays on until dice, an answer or the enemy is needed. The second also stops when that step is over.</p>`;
    return `<section class="panel"><h2>${start ? "Let the computer play" : !next ? "Our turn is played" : "Our turn"}</h2>${warn || early ? `<p><b>${warn || early}</b></p>` : ""}${fault ? `<ul class="issues"><li class="illegal"><b>Stopped</b>Something went wrong: ${esc(fault)}. What was done before is in the log.</li></ul>` : ""}${next ? where(g, next) : ""}${body}
      ${n ? `<div class="row" style="margin-top:.8rem">${s.sure ? `<span>Take back ${n} log entr${n === 1 ? "y" : "ies"}? This cannot be redone.</span><button class="danger" data-act="ai-undo" data-k="aiundo2">Take back</button><button data-act="ai-sure" data-k="aikeep">Keep</button>` : `<button class="danger" data-act="ai-sure" data-k="aiundo">Take back what the computer did this stage</button>`}</div>` : ""}${list}</section>`;
  }
  function tab() { const g = game(); sync(g); const ask = ours() && run().q; return `<div class="cols two"><div class="stackcol">${ask ? question() : control(g)}${orders(g)}</div><div class="stackcol">${enemy(g)}</div></div>`; }

  const seenEdit = (id, k, v) => { const g = game(), x = E.recon(g).seen.find((y) => y.id === +id); if (!x) return; if (k === "hex") { v = E.map.onSheet(E.normHex(v)); if (!E.validHex(v) || !E.map.land(v)) { toast("Enter a land hex, such as C4321."); return h.render(); } } else v = v === "" ? null : Math.max(0, Number(v) || 0); h.edit(`${x.name}: ${k === "hex" ? `seen at ${v}` : `about ${v == null ? "?" : f(v)} TOE`}`, (n) => { const y = n.recon.seen.find((z) => z.id === +id); y[k] = v; y.gt = n.gt; y.ops = n.ops; }); };
  return {
    tab, ticked: tickLines,
    act: {
      "ai-play": (id) => play(/asis$/.test(id || "") && s.want ? { ...s.want, asis: true, hit: id !== "asis" && !!s.want.hit } : { go: /^go/.test(id || ""), asis: /asis$/.test(id || ""), one: /one$/.test(id || ""), hit: id === "hit" }), "ai-file": file,
      "ai-look": async () => { if (wait) return; wait = true; h.render(); const ok = await look(); wait = false; if (!game()) return; toast(ok ? `${s.board.n} of the enemy's counters read from VASSAL.` : s.unread); h.render(); }, "ai-stop": () => { halt = true; }, "ai-reply": reply, "ai-leave": () => { stop(); PI.close(); h.render(); }, "ai-all": () => { s.all = !s.all; h.render(); }, "ai-sure": () => { s.sure = !s.sure; h.render(); },
      "ai-roll": () => { Object.assign(s.raw, PI.roll(run().q, s.raw)); s.wrong = {}; h.render(); },
      "ai-undo": () => { stop(); PI.close(); let g = game(); for (let n = tail(g); n > 0; n--) g = E.undo(g); s.sure = false; setGame(g); },
      "ai-read": () => { s.rows = FOE.read(game(), s.text).map((x) => ({ ...x, ref: "", type: "" })); h.render(); }, "ai-back": () => { s.rows = null; h.render(); },
      "ai-enter": () => { const a = FOE.enter(game(), s.rows.filter((x) => !x.skip).map((x) => { const ref = x.refs.length === 1 ? x.refs[0] : x.ref; const how = { hex: x.hex, toe: x.toe, from: x.from, gone: x.gone }; return ref ? { ...how, ref } : { ...how, name: x.name, type: x.type, mot: ["tank", "recce", "mech"].includes(x.type) }; }), s.whole), bad = a.issues.find((i) => i.level === "stop"); if (bad) return toast(bad.text); s.rows = null; s.text = ""; s.whole = false; setGame(E.enact(game(), a)); },
      "ai-gone": (id) => { const x = E.recon(game()).seen.find((y) => y.id === +id); if (x) h.edit(`${x.name} removed from the enemy's counters`, (n) => { n.recon.seen = n.recon.seen.filter((y) => y.id !== +id); }); },
    },
    change(el) {
      const d = el.dataset; if (d.ai != null) { s.raw[d.ai] = el.value; delete s.wrong[d.ai]; h.later(); return true; }
      if (d.aiAuto != null) { s.auto = el.checked; if (run()) run().auto.breakdown = s.auto; return true; } if (d.aiText != null) { s.text = el.value; return true; } if (d.aiWhole != null) { s.whole = el.checked; return true; }
      if (d.aiRow) { const [i, k] = d.aiRow.split("."), x = s.rows[+i]; if (x) { x[k] = k === "skip" ? el.checked : el.value; if (k === "hex") x.fixed = true; } h.later(); return true; }
      if (d.aiSeen) { const [id, k] = d.aiSeen.split("."); seenEdit(id, k, el.value); return true; }
      if (d.aiTick) { const same = ours(), g = E.tick(game(), d.aiTick, el.checked); h.quiet(g); if (same) PI.touch(game()); return true; }
      return false;
    },
  };
};
