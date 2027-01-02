/* The VASSAL tab: the live link that moves the counters in an open VASSAL game, and the comparison of the book with that game or a saved one.
 * Logic is in vassal.js. The other end of the link is the plugin in vassal/. */
window.CNAVassalUI = function (h) {
  "use strict";
  const E = window.CNA, { esc, check, place, toast, setGame } = h, game = () => h.game(), many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
  let s = { of: "", save: null, name: "", busy: false, pick: {} };
  const sync = () => { if (s.of !== game().id) s = { of: game().id, save: null, name: "", busy: false, pick: {} }; };
  const ready = (m) => m.to && !m.why, chosen = (m) => ready(m) && (m.id in s.pick ? s.pick[m.id] : m.sure), spot = (x) => `${esc(x)}${place(x) ? ` <span class="soft small">${esc(place(x))}</span>` : ""}`;

  function choose() {
    const i = document.createElement("input"); i.type = "file"; i.accept = ".vsav";
    i.onchange = () => { if (i.files[0]) load(i.files[0]); }; i.click();
  }
  async function load(file) {
    sync(); const mine = s; mine.busy = true; h.render();
    try { const save = await E.readSave(await file.arrayBuffer()); Object.assign(mine, { save, name: file.name, pick: {} }); } catch (e) { if (s === mine) toast(e.message); }
    mine.busy = false; if (game()) h.render();
  }

  /* ---------- the live link ---------- */
  const AT = "http://127.0.0.1:8147", KEY = "cna-link", TEXT = { look: "looking", ok: "linked", empty: "no game open", gone: "not found", note: "linked, see notes" };
  let L = { state: "look", version: "", last: "", notes: [] }, queue = Promise.resolve(), asked = false;
  const linked = () => { try { return !!game() && localStorage.getItem(KEY) === game().id; } catch { return false; } }, here = () => location.protocol !== "file:";
  async function call(path, body) {
    const r = await fetch(AT + path, { method: body == null ? "GET" : "POST", body, signal: AbortSignal.timeout(6000) }), v = await r.json(); if (v.error === "no game") { state("empty"); fail_("No game is open in VASSAL."); } if (v.error) fail_(`VASSAL answered: ${v.error}.`); return v;
  }
  const fail_ = (text) => { throw Object.assign(new Error(text), { told: true }); }, why = (e) => { if (e.told) return e.message; state("gone"); return "VASSAL does not answer."; };
  /** The header shows the state. It is changed in place: a redraw could swallow what is being typed. */
  function state(k) { if (L.state === k) return; L.state = k; mark(); if (document.querySelector("[data-linkbox]")) h.later(); }
  function mark() { const el = document.querySelector("[data-linkmark]"); if (el) el.textContent = label(); }
  const label = () => `VASSAL: ${TEXT[L.state === "ok" && L.notes.length ? "note" : L.state]}`;
  async function look() { if (!linked()) return; try { const v = await call("/hello"); L.version = v.version; if (L.link !== v.link) { L.link = v.link; if (document.querySelector("[data-linkbox]")) h.later(); } state(v.open ? "ok" : "empty"); } catch (e) { why(e); } }
  setInterval(() => { if (!document.hidden) look(); }, 5000);
  const live = async () => E.livePieces((await call("/pieces")).pieces);
  /** Send the orders and check where the counters ended. Returns the notes, and the names of what went wrong. auto: one of many changes by the computer, whose notes add up. */
  async function send(plan, auto = false) {
    const notes = [...plan.notes], failed = [...plan.failed]; if (plan.orders.length && L.link < 2) L.link = (await call("/hello")).link; const old = plan.orders.length > 0 && L.link < 2;
    if (old) { failed.push(...plan.orders.map((o) => o.name)); notes.push("The plugin in VASSAL is an older one, so nothing was moved. Copy the new CampaignStaffLink.vmdx to VASSAL's plugins folder and start VASSAL again."); }
    else if (plan.orders.length) { const done = new Map((await call("/do", plan.orders.map(E.linkLine).join("\n"))).done.map((r) => [r[0], r])); plan.orders.forEach((o, i) => { if (E.linkRight(o, done.get(i))) return; failed.push(o.name); notes.push(o.op === "gone" ? `${o.name}: its counter was not removed.` : `${o.name} did not get to ${o.at.replace("@", "") || "its chart"}.`); }); }
    const n = old ? 0 : plan.orders.length - (failed.length - plan.failed.length), to = [...new Set(plan.orders.map((o) => o.at.replace("@", "")).filter(Boolean))]; if (n || !auto) L.last = n ? `${many(n, "counter")} moved, placed or removed${to.length ? `: ${to.slice(0, 6).join(", ")}${to.length > 6 ? " and more" : ""}` : ""}` : "No counter was moved"; L.notes = auto ? [...new Set([...L.notes, ...notes])] : notes; L.down = false; state("ok"); mark();
    if (s.save && s.save.live) await refresh(); if (document.querySelector("[data-linkbox]")) h.later(); return { notes, failed };
  }
  async function refresh() { const mine = s, pieces = await live(); mine.save = { live: true, version: L.version, other: false, at: Date.now(), pieces }; mine.name = "The game open in VASSAL"; }
  /** The book changed: pass the moves on, one change after the other. */
  function changed(was, now) {
    if (!linked() || !here() || !E.linkWants(was, now)) return;
    const auto = E.linkAuto(was, now);
    queue = queue.then(async () => { try { const { notes, failed } = await send(E.linkPlan(was, now, await live()), auto); if (auto) h.ticked(E.linkDone(was, now, failed)); else if (notes.length) toast(`VASSAL: ${notes[0]}${notes.length > 1 ? ` And ${notes.length - 1} more, on the VASSAL page.` : ""}`); } catch (e) { const t = why(e); const again = auto && L.down, text = `${t} ${auto ? "Some of the computer's moves were" : "The last move was"} not passed on. Compare with the open game to catch up.`; L.last = ""; L.notes = auto ? [...new Set([...L.notes, text])] : [text]; L.down = true; mark(); if (!again) toast(`${t} Its counters did not move.`); if (document.querySelector("[data-linkbox]")) h.later(); } });
  }
  async function find(id) {
    try {
      const g = game(), live_ = await live(), have = E.piecesOf(g, live_), u = g.units[id], on = (x) => (have.get(x.id) || []).find((p) => p.board) || E.markerOf(g, x.id, live_), mine = on(u), top = E.topOf(g, u), p = mine || on(top), lies = (have.get(id) || [])[0];
      if (p) await call("/show", p.id); if (!mine) toast(`${u.name} is not on the map in VASSAL${lies ? `. Its counter is on "${lies.map}"` : ""}.${p ? ` This is ${top.name}.` : ""}`);
    } catch (e) { toast(why(e)); }
  }
  async function findHex(hex) { try { await call("/show", E.pointOf(hex).join(" ")); } catch (e) { toast(why(e)); } }
  function linkBox() {
    const on = linked(), txt = { look: "Looking for VASSAL.", ok: "Linked. What is recorded here, by you or by the computer player, happens in VASSAL too.", empty: "VASSAL is open, but no game is. Open your game there.", gone: "VASSAL does not answer. Start it, open the module and your game. The link needs the Campaign Staff plugin, see the guide." }[L.state];
    const body = !here() ? `<p>The link needs the app as a local web page. Start it with Python, as the guide says, and open <b>http://localhost:8137</b>. Export this game and import it there.</p>`
      : !on ? `<p>With the link on, whatever you or the computer player record in this game also happens to the counters in the VASSAL game on this computer: moves, arrivals, losses of units, attachments, trucks, supply dumps and broken-down vehicles.</p><button class="main" data-act="vl-on" data-k="vlon">Link this game to VASSAL</button>`
        : `<p aria-live="polite"><b>${esc(txt)}</b></p>${L.last ? `<p class="soft small">Last: ${esc(L.last)}.</p>` : ""}${L.notes.length ? `<ul class="issues">${L.notes.map((x) => `<li class="cost">${esc(x)}</li>`).join("")}</ul>` : ""}<div class="row">${L.state === "ok" ? `<button data-act="vl-fill" data-k="vlfill">Place what is missing in VASSAL</button>` : ""}<button data-act="vl-off" data-k="vloff">Stop the link</button>${L.notes.length ? `<button data-act="vl-read" data-k="vlread">Clear the notes</button>` : ""}</div>
      <p class="soft small">${L.link === 1 ? "<b>The plugin in VASSAL is an older one. Copy the new CampaignStaffLink.vmdx to its plugins folder and start VASSAL again.</b> " : ""}Place what is missing puts units, trucks and markers on the map that the book has there and VASSAL has not, and leaves the rest alone. Ships, air facilities, minefields and works are not passed on, nor how much a truck or dump holds. Moves you make in VASSAL do not come back here by themselves: compare below.</p>`;
    return `<section class="panel" data-linkbox><h2>Live link</h2>${body}</section>`;
  }

  const more = (key, title, hint, rows) => (rows.length ? `<details data-keep="${key}"${h.isOpen(key)}><summary>${title}: ${rows.length}</summary><p class="soft small">${hint}</p><ul class="small">${rows.map((x) => `<li>${x}</li>`).join("")}</ul></details>` : "");
  function result() {
    const r = E.compareSave(game(), s.save), can = r.moves.filter(ready), n = can.filter(chosen).length, when = s.save.at ? new Date(s.save.at).toLocaleString() : "";
    const row = (m) => `<tr><td>${ready(m) ? check(`data-vsav="${esc(m.id)}" data-k="vs${esc(m.id)}"`, chosen(m), esc(m.name)) : esc(m.name)}${m.with ? ` <span class="soft small">with ${m.with} attached</span>` : ""}</td><td>${m.from ? spot(m.from) : `<span class="soft">Not placed</span>`}</td><td>${m.to ? spot(m.to) : ""}${m.why ? ` <b class="wrong">${esc(m.why)}</b>` : m.by ? ` <span class="soft small">where its units stand; its own counter is not on the map</span>` : ""}</td></tr>`;
    return `<section class="panel"><h2>Where the hexes differ</h2><p class="soft small">${esc(s.name)}${when ? `, ${s.save.live ? "read" : "saved"} ${esc(when)}` : ""}. ${many(r.same, "unit stands", "units stand")} in the same hex in both.</p>
      ${s.save.other ? `<ul class="issues"><li class="cost"><b>Another version</b>The save is from version ${esc(s.save.version || "?")} of the module. The app knows ${esc(window.CNA_VASSAL.version)}, so check the hexes.</li></ul>` : ""}
      ${r.moves.length ? `<div class="scroll"><table><tr><th>Unit</th><th>In the book</th><th>In VASSAL</th></tr>${r.moves.map(row).join("")}</table></div>
      <div class="row"><button class="main" data-act="vs-take" data-k="vstake"${n ? "" : " disabled"}>${s.save.live ? `Change ${many(n, "hex", "hexes")} in the book` : `Update ${many(n, "hex", "hexes")}`}</button>${s.save.live && linked() ? `<button data-act="vl-put" data-k="vlput"${n ? "" : " disabled"}>Move them in VASSAL instead</button>` : ""}${can.length > 1 ? `<button data-act="vs-all" data-id="${n < can.length ? "on" : ""}" data-k="vsall">${n < can.length ? "Choose all" : "Choose none"}</button>` : ""}</div>
      <p class="soft small">This only corrects the hex. It spends no Capability Points, fuel or water and rolls no breakdown. If a move is not in the book yet, leave it out here and record it under Plan a move.</p>` : `<p class="empty">Every unit that is on the map in both stands in the same hex.</p>`}
      ${more("vsapart", "Attached units away from their headquarters", "In the book an attached unit is always with its headquarters. If it has left, detach it under Forces, then come back here.", r.apart.map((x) => `<b>${esc(x.name)}</b>, attached to ${esc(x.hq)}: ${esc(x.to)} in VASSAL${x.at ? `, headquarters at ${esc(x.at)}` : ""}`))}
      ${more("vsoff", "In the book, but not on the map in VASSAL", "The counter is on its organization chart, in a box beside the map, or gone. Nothing is changed.", r.off.map((x) => `<b>${esc(x.name)}</b>: ${esc(x.from)}`))}
      ${more("vsextra", "On the map in VASSAL, but not in the book", "Add these under Forces if they are in play.", r.extra.map((x) => `<b>${esc(x.name)}</b>: ${esc(x.hex)}`))}
      ${more("vsunknown", "Counters the app does not know", "Our counters with a label that fits no unit.", r.unknown.map((x) => `<b>${esc(x.label)}</b>: ${esc(x.hex)}`))}</section>`;
  }
  function tab() {
    sync();
    return `<div class="stackcol">${linkBox()}<section class="panel"><h2>Compare with VASSAL</h2><p>${linked() && here() ? "Compare with the game open in VASSAL, or with a saved one: in" : "In"} VASSAL choose File, Save Game. Then choose that file here. The app shows which of our units stand in another hex than in the book, and changes only what you tick.</p>
      <div class="row">${linked() && here() ? `<button class="${s.save ? "" : "main"}" data-act="vl-compare" data-k="vlcompare">Compare with the open game</button>` : ""}<button class="${s.save || (linked() && here()) ? "" : "main"}" data-act="vs-open" data-k="vsopen"${s.busy ? " disabled" : ""}>${s.busy ? "Reading the save" : s.save ? "Choose another save" : "Choose a save"}</button></div>
      <p class="soft small">It reads hexes only, not strengths, supplies or markers. The enemy's counters are left out. The file stays on this computer.</p></section>${s.save ? result() : ""}</div>`;
  }
  return {
    tab, load, changed,
    /** Every counter of the open game now. Fails with a text to show. */
    counters: async () => { try { return await live(); } catch (e) { throw new Error(why(e)); } },
    /** For the header, a unit's page and a hex of the map. Empty while this game is not linked. */
    linked: () => linked() && here(),
    mark: () => { if (L.state === "look" && !asked && linked() && here()) { asked = true; setTimeout(look); } return linked() && here() ? `<button data-act="tab" data-id="vassal" data-k="linkmark" data-linkmark>${esc(label())}</button>` : ""; },
    button: (id, hex) => (linked() && here() ? `<button data-act="${hex ? "vl-hex" : "vl-find"}" data-id="${esc(id)}" data-k="vl${esc(id)}">Find in VASSAL</button>` : ""),
    act: {
      "vl-on": () => { try { localStorage.setItem(KEY, game().id); } catch { return toast("This browser does not let the app remember the link."); } L = { state: "look", version: "", last: "", notes: [] }; h.render(); look(); },
      "vl-off": () => { localStorage.removeItem(KEY); h.render(); }, "vl-read": () => { L.notes = []; h.render(); }, "vl-find": find, "vl-hex": findHex,
      "vl-compare": async () => { sync(); try { await refresh(); s.pick = {}; } catch (e) { return toast(why(e)); } h.render(); },
      "vl-fill": async () => { try { const { notes } = await send(E.linkFill(game(), await live())); toast(notes[0] || (L.last === "No counter was moved" ? "Nothing is missing." : `${L.last}.`)); } catch (e) { toast(why(e)); } h.render(); },
      "vl-put": async () => { const ids = E.compareSave(game(), s.save).moves.filter(chosen).map((m) => m.id); try { await refresh(); const { notes } = await send(E.linkPut(game(), s.save, ids)); s.pick = {}; toast(notes[0] || `${L.last}.`); } catch (e) { toast(why(e)); } h.render(); },
      "vs-open": choose,
      "vs-all": (on) => { for (const m of E.compareSave(game(), s.save).moves.filter(ready)) s.pick[m.id] = !!on; h.render(); },
      "vs-take": () => { const ids = E.compareSave(game(), s.save).moves.filter(chosen).map((m) => m.id), a = E.takeHexes(game(), s.save, ids), bad = a.issues.find((i) => i.level === "stop"); if (bad) return toast(bad.text); s.pick = {}; setGame(E.enact(game(), a)); toast(`${many(ids.length, "hex", "hexes")} updated. Undo takes it back.`); },
    },
    change(el) { const d = el.dataset; if (d.vsav == null) return false; s.pick[d.vsav] = el.checked; h.later(); return true; },
  };
};
