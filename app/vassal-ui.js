/* The VASSAL tab: choose a saved game of the VASSAL module, see where it differs from the book, and take over the hexes that are right. Logic is in vassal.js. */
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

  const more = (key, title, hint, rows) => (rows.length ? `<details data-keep="${key}"${h.isOpen(key)}><summary>${title}: ${rows.length}</summary><p class="soft small">${hint}</p><ul class="small">${rows.map((x) => `<li>${x}</li>`).join("")}</ul></details>` : "");
  function result() {
    const r = E.compareSave(game(), s.save), can = r.moves.filter(ready), n = can.filter(chosen).length, when = s.save.at ? new Date(s.save.at).toLocaleString() : "";
    const row = (m) => `<tr><td>${ready(m) ? check(`data-vsav="${esc(m.id)}" data-k="vs${esc(m.id)}"`, chosen(m), esc(m.name)) : esc(m.name)}${m.with ? ` <span class="soft small">with ${m.with} attached</span>` : ""}</td><td>${m.from ? spot(m.from) : `<span class="soft">Not placed</span>`}</td><td>${m.to ? spot(m.to) : ""}${m.why ? ` <b class="wrong">${esc(m.why)}</b>` : m.by ? ` <span class="soft small">where its units stand; its own counter is not on the map</span>` : ""}</td></tr>`;
    return `<section class="panel"><h2>Where the hexes differ</h2><p class="soft small">${esc(s.name)}${when ? `, saved ${esc(when)}` : ""}. ${many(r.same, "unit stands", "units stand")} in the same hex in both.</p>
      ${s.save.other ? `<ul class="issues"><li class="cost"><b>Another version</b>The save is from version ${esc(s.save.version || "?")} of the module. The app knows ${esc(window.CNA_VASSAL.version)}, so check the hexes.</li></ul>` : ""}
      ${r.moves.length ? `<div class="scroll"><table><tr><th>Unit</th><th>In the book</th><th>In VASSAL</th></tr>${r.moves.map(row).join("")}</table></div>
      <div class="row"><button class="main" data-act="vs-take" data-k="vstake"${n ? "" : " disabled"}>Update ${many(n, "hex", "hexes")}</button>${can.length > 1 ? `<button data-act="vs-all" data-id="${n < can.length ? "on" : ""}" data-k="vsall">${n < can.length ? "Choose all" : "Choose none"}</button>` : ""}</div>
      <p class="soft small">This only corrects the hex. It spends no Capability Points, fuel or water and rolls no breakdown. If a move is not in the book yet, leave it out here and record it under Plan a move.</p>` : `<p class="empty">Every unit that is on the map in both stands in the same hex.</p>`}
      ${more("vsapart", "Attached units away from their headquarters", "In the book an attached unit is always with its headquarters. If it has left, detach it under Forces, then come back here.", r.apart.map((x) => `<b>${esc(x.name)}</b>, attached to ${esc(x.hq)}: ${esc(x.to)} in VASSAL${x.at ? `, headquarters at ${esc(x.at)}` : ""}`))}
      ${more("vsoff", "In the book, but not on the map in VASSAL", "The counter is on its organization chart, in a box beside the map, or gone. Nothing is changed.", r.off.map((x) => `<b>${esc(x.name)}</b>: ${esc(x.from)}`))}
      ${more("vsextra", "On the map in VASSAL, but not in the book", "Add these under Forces if they are in play.", r.extra.map((x) => `<b>${esc(x.name)}</b>: ${esc(x.hex)}`))}
      ${more("vsunknown", "Counters the app does not know", "Our counters with a label that fits no unit.", r.unknown.map((x) => `<b>${esc(x.label)}</b>: ${esc(x.hex)}`))}</section>`;
  }
  function tab() {
    sync();
    return `<div class="stackcol"><section class="panel"><h2>Compare with VASSAL</h2><p>In VASSAL choose File, Save Game. Then choose that file here. The app shows which of our units stand in another hex than in the book, and changes only what you tick.</p>
      <div class="row"><button class="${s.save ? "" : "main"}" data-act="vs-open" data-k="vsopen"${s.busy ? " disabled" : ""}>${s.busy ? "Reading the save" : s.save ? "Choose another save" : "Choose a save"}</button></div>
      <p class="soft small">It reads hexes only, not strengths, supplies or markers. The enemy's counters are left out. The file stays on this computer.</p></section>${s.save ? result() : ""}</div>`;
  }
  return {
    tab, load,
    act: {
      "vs-open": choose,
      "vs-all": (on) => { for (const m of E.compareSave(game(), s.save).moves.filter(ready)) s.pick[m.id] = !!on; h.render(); },
      "vs-take": () => { const ids = E.compareSave(game(), s.save).moves.filter(chosen).map((m) => m.id), a = E.takeHexes(game(), s.save, ids), bad = a.issues.find((i) => i.level === "stop"); if (bad) return toast(bad.text); s.pick = {}; setGame(E.enact(game(), a)); toast(`${many(ids.length, "hex", "hexes")} updated. Undo takes it back.`); },
    },
    change(el) { const d = el.dataset; if (d.vsav == null) return false; s.pick[d.vsav] = el.checked; h.later(); return true; },
  };
};
