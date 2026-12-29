/* Printed sheets for the table: units by hex, supplies by hex, the checklist, and what is due. Only what this side knows. */
window.CNASheetUI = function (h) {
  "use strict";
  const E = window.CNA, REF = E.REF, f = E.fmt, { esc, place } = h, SIDE = { cw: "Commonwealth", ax: "Axis" };
  let want = { units: true, stocks: true, steps: false, due: false, maps: "ABCDE" };
  const hexOf = (g, u) => { const x = E.normHex(E.topOf(g, u).hex); return E.map ? E.map.onSheet(x) : x; }, onMap = (x) => !E.validHex(x) || want.maps.includes(x[0]), signed = (n) => (n < 0 ? `\u2212${f(-n)}` : f(n));
  const load = (o, names) => Object.entries(names).filter(([k]) => o[k] > 0).map(([k, t]) => `${f(Math.floor(o[k] * 10) / 10)} ${t}`).join(", ");
  function unitRow(g, u, depth) {
    const p = E.profile(u), arms = u.groups.filter((x) => x.toe > 0).map((x) => `${f(x.toe)} ${x.w ? REF.weapons[x.w].name : "TOE"}`).join(", ");
    return `<tr><td class="box"></td><td style="padding-left:${0.3 + depth}rem">${esc(u.name)}</td><td>${esc(arms)}</td><td class="n">${p.cpa == null ? "" : f(p.cpa)}</td><td class="n">${f(u.stage.own + u.stage.enemy)}</td><td class="n">${signed(u.coh)}</td><td class="n">${u.fuel ? f(u.fuel) : ""}</td><td>${esc(load(u.trucks, { light: "light", medium: "medium", heavy: "heavy" }))}</td><td>${esc(load(u.cargo, { ammo: "ammo", fuel: "fuel", stores: "stores", water: "water" }))}</td></tr>${E.childrenOf(g, u.id).map((x) => unitRow(g, x, depth + 1)).join("")}`;
  }
  function units(g) {
    const by = new Map(); for (const u of Object.values(g.units)) if (!u.parent) { const x = hexOf(g, u) || (u.trip ? `On the way to ${u.trip.to}` : u.camp || "Not placed"); by.set(x, [...(by.get(x) || []), u]); }
    const list = [...by].filter(([x]) => onMap(x)).sort(([a], [b]) => E.validHex(b) - E.validHex(a) || a.localeCompare(b));
    return `<h2>Units by hex</h2>${list.length ? `<table><thead><tr><th></th><th>Unit</th><th>Strength</th><th class="n">CPA</th><th class="n">CP spent</th><th class="n">Cohesion</th><th class="n">Fuel</th><th>Trucks</th><th>Cargo</th></tr></thead>${list.map(([x, us]) => `<tbody><tr class="hex"><td colspan="9"><b>${esc(x)}</b> ${esc(place(x))} <span>${f(us.reduce((t, u) => t + E.spOf(g, u), 0))} SP</span></td></tr>${us.sort((a, b) => a.name.localeCompare(b.name)).map((u) => unitRow(g, u, 0)).join("")}</tbody>`).join("")}</table>` : "<p>None.</p>"}`;
  }
  function stocks(g) {
    const list = Object.entries(g.stocks).filter(([x, s]) => onMap(x) && E.SUPPLIES.some((k) => s[k] > 0)).sort(([a], [b]) => a.localeCompare(b));
    return `<h2>Supplies by hex</h2>${list.length ? `<table><thead><tr><th></th><th>Hex</th><th></th><th class="n">Ammunition</th><th class="n">Fuel</th><th class="n">Stores</th><th class="n">Water</th></tr></thead><tbody>${list.map(([x, s]) => `<tr><td class="box"></td><td>${x}</td><td>${esc(place(x))}</td>${E.SUPPLIES.map((k) => `<td class="n">${s[k] > 0 ? f(Math.floor(s[k] * 10) / 10) : ""}</td>`).join("")}</tr>`).join("")}</tbody></table>` : "<p>None.</p>"}`;
  }
  const steps = (g) => `<h2>Sequence of play</h2><table><tbody>${E.steps(g).map((s) => `<tr><td class="box">${s.done ? "\u00d7" : ""}</td><td>${s.part ? `${SIDE[s.part]}: ` : ""}${esc(s.name)}</td></tr>`).join("")}</tbody></table>`;
  const due = (g) => { const list = E.attention(g), notes = E.notesOf(g); return `<h2>Needs attention</h2>${list.length ? `<ul>${list.map((x) => `<li>${esc(x.text)}</li>`).join("")}</ul>` : "<p>Nothing stands out.</p>"}${notes.length ? `<h2>Notes</h2><ul>${notes.map((x) => `<li>${esc(E.noteWhen(x))}${esc(x.text)}</li>`).join("")}</ul>` : ""}`; };
  /** The whole sheet as HTML. */
  function sheet(g, o) { want = { ...want, ...o }; const w = g.weather, sky = { normal: "Normal", hot: "Hot", sandstorm: "Sandstorm", rainstorm: "Rainstorm" }[w.kind]; return `<h1>${esc(g.name)}, ${SIDE[g.side]}</h1><p>${esc(E.dateOf(g.gt))}. Game-Turn ${g.gt}, Operations Stage ${g.ops}. Weather: ${w.set ? `${sky}${w.maps.length ? ` on maps ${w.maps.join(", ")}` : ""}` : "not rolled"}.${want.maps === "ABCDE" ? "" : ` Maps ${want.maps.split("").join(", ")} only.`}</p>${want.units ? units(g) : ""}${want.stocks ? stocks(g) : ""}${want.steps ? steps(g) : ""}${want.due ? due(g) : ""}`; }
  function ask() {
    const T = [["units", "Units by hex, with a box to tick each off against the board"], ["stocks", "Supplies by hex"], ["steps", "The sequence of play"], ["due", "What needs attention, and your notes"]];
    h.dialog(`<h2>Print sheets</h2><p class="soft small">Your browser's print window can also save them as a PDF.</p>${T.map(([k, t]) => `<p>${h.check(`class="pw" value="${k}"`, want[k], t)}</p>`).join("")}<h3>Maps</h3><div class="chips">${"ABCDE".split("").map((m) => h.check(`class="pm" value="${m}"`, want.maps.includes(m), `Map ${m}`)).join("")}</div><div class="row end" style="margin-top:1rem"><button data-close>Cancel</button><button class="main" id="pgo">Print</button></div>`);
    document.getElementById("pgo").onclick = () => {
      const on = (c) => [...document.querySelectorAll(`.${c}:checked`)].map((x) => x.value), what = on("pw"), maps = on("pm").join(""); if (!what.length || !maps) return h.toast("Choose at least one sheet and one map.");
      let box = document.getElementById("sheet"); if (!box) { box = document.createElement("div"); box.id = "sheet"; document.body.append(box); }
      box.innerHTML = sheet(h.game(), { ...Object.fromEntries(T.map(([k]) => [k, what.includes(k)])), maps }); h.closeDialog(); setTimeout(() => window.print(), 50);
    };
  }
  window.addEventListener("afterprint", () => { const box = document.getElementById("sheet"); if (box) box.remove(); });
  return { ask, sheet, act: { print: ask } };
};
