/* The Map tab: the printed map drawn afresh, with our own units, dumps and works on it. Facts and distances are in map.js. */
window.CNAMapUI = function (h) {
  "use strict";
  const E = window.CNA, REF = E.REF, m = E.map, M = m.M, f = E.fmt, { esc, cap, opts, toast } = h, game = () => h.game(), R3 = Math.sqrt(3) / 2;
  const PALETTE = { light: { sea: "#a9cfe2", clear: "#f4ecd2", gravel: "#eadfa9", salt_marsh: "#dfe3a4", heavy_vegetation: "#bccb6a", rough: "#cdb06f", mountain: "#ab8a42", delta: "#bcc687", desert: "#e6bd45", major_city: "#d9b9ae", swamp: "#c7dcc4", ink: "#2b2a26", soft: "#6d675a", grid: "rgb(60 55 40 / .22)", up: "#6e4d16", cliff: "#33302a", river: "#3f86ad", wadi: "#5f9478", road: "#8c2b1c", track: "#6b5d4a", rail: "#26538a", halo: "rgb(255 252 240 / .85)" },
    dark: { sea: "#1f3947", clear: "#3c382b", gravel: "#4a4429", salt_marsh: "#454a2b", heavy_vegetation: "#4c5a22", rough: "#5a4826", mountain: "#6d551f", delta: "#3f4c2a", desert: "#6e5719", major_city: "#65463d", swamp: "#33483f", ink: "#efe9da", soft: "#b1a994", grid: "rgb(235 225 200 / .16)", up: "#d6a95a", cliff: "#efe9da", river: "#6fb4da", wadi: "#86bfa1", road: "#f0927c", track: "#b7a78c", rail: "#8fb8ee", halo: "rgb(25 24 18 / .8)" } };
  let s = { x: 60, y: 45, z: 0, hex: "", from: "", find: "", units: true, stock: true, works: true, foe: true, grid: true, reach: false }, last = "", way = null, frame = 0, drag = null;
  const pos = (hex) => { const r = m.row(hex); return [m.east(hex) - (r % 2 ? 0.5 : 0), r * R3]; };
  /** The hex under a point of the map. */
  function under(x, y) { const r0 = Math.round(y / R3); let best = "", d = 1; for (const r of [r0 - 1, r0, r0 + 1]) { const c = Math.round(x + (r % 2 ? 0.5 : 0)); for (const k of [c - 1, c, c + 1]) { const n = m.nameAt(r, k); if (!n) continue; const [px, py] = pos(n), q = Math.hypot(px - x, py - y); if (q < d) { d = q; best = n; } } } return best; }
  const topHex = (u) => { const g = game(), x = E.normHex(E.topOf(g, u).hex); return m.onSheet(x); };
  function stacks(g) { const out = new Map(); for (const u of Object.values(g.units)) if (!u.parent) { const x = topHex(u); if (E.validHex(x)) out.set(x, [...(out.get(x) || []), u]); } return out; }
  const works = (g) => Object.keys(E.works(g).hexes).filter((x) => { const w = E.worksAt(g, x); return w.fort || w.air || w.boat || w.mine || w.hit || w.road || w.rail; });
  const center = (hex) => { [s.x, s.y] = pos(hex); };
  function sync(g) {
    if (last === g.id) return; last = g.id; way = null; s.hex = s.from = ""; const all = [...stacks(g).keys()];
    if (all.length) { const p = all.map(pos); s.x = p.reduce((t, q) => t + q[0], 0) / p.length; s.y = p.reduce((t, q) => t + q[1], 0) / p.length; } s.z = 0;
  }

  /* How far the chosen units get. Worked out once for each state of the game. */
  let far = { key: "" }; const BAND = { in: ["--accent", "within their CPA"], over: ["--warn", "over their CPA, with Disorganization"], dry: ["--bad", "beyond the fuel they have"] };
  function reach(g) { const ids = h.moving().map((u) => u.id); if (!s.reach || !ids.length) return null; const key = [g.id, g.rev, g.log.length, ...ids].join(); if (far.key !== key) far = { key, r: m.reach(g, ids) }; return far.r; }
  const costText = (x) => `${f(x.cp)} CP and ${f(Math.round(10 * x.bp) / 10)} Breakdown Points, ${BAND[x.band][1]}`;
  /* ---------- drawing ---------- */
  const canvas = () => document.getElementById("map"), later = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; draw(); }); };
  const fit = (el) => Math.max(5, el.clientWidth / 60);
  function draw() {
    const el = canvas(); if (!el || !game()) return; const g = game(), W = el.clientWidth, H = el.clientHeight, dpr = window.devicePixelRatio || 1; if (!s.z) s.z = fit(el);
    if (el.width !== Math.round(W * dpr) || el.height !== Math.round(H * dpr)) { el.width = Math.round(W * dpr); el.height = Math.round(H * dpr); }
    const c = el.getContext("2d"), P = PALETTE[window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"], z = s.z, X = (x) => W / 2 + (x - s.x) * z, Y = (y) => H / 2 - (y - s.y) * z; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.fillStyle = P.sea; c.fillRect(0, 0, W, H);
    const r1 = Math.max(1, Math.floor((s.y - H / 2 / z) / R3) - 1), r2 = Math.min(61, Math.ceil((s.y + H / 2 / z) / R3) + 1), c1 = Math.max(1, Math.floor(s.x - W / 2 / z) - 1), c2 = Math.min(166, Math.ceil(s.x + W / 2 / z) + 2), seen = [], a = z * 0.5, b = z / Math.sqrt(3);
    const CORNER = [[-a, -b / 2], [0, -b], [a, -b / 2], [a, b / 2], [0, b], [-a, b / 2]], shape = (x, y) => { c.beginPath(); CORNER.forEach(([p, q], i) => (i ? c.lineTo(x + p, y + q) : c.moveTo(x + p, y + q))); c.closePath(); };
    for (let r = r1; r <= r2; r++) for (let k = c1; k <= c2; k++) { const n = m.nameAt(r, k), t = n && m.groundAt(n); if (!t) continue; const [u, v] = pos(n), x = X(u), y = Y(v); seen.push([n, x, y, t]); if (t !== "sea") { c.fillStyle = P[t]; shape(x, y); c.fill(); c.strokeStyle = P[t]; c.lineWidth = 1; c.stroke(); } if (s.grid && z > 13) { c.strokeStyle = P.grid; c.lineWidth = 1; shape(x, y); c.stroke(); } }
    const go = reach(g); if (go) { const st = getComputedStyle(document.documentElement); for (const [n, x, y] of seen) { const k = go.hexes.get(n); if (!k) continue; c.globalAlpha = k.band === "in" ? 0.42 : 0.5; c.fillStyle = st.getPropertyValue(BAND[k.band][0]); shape(x, y); c.fill(); c.globalAlpha = 1; } }
    const inView = new Map(seen.map(([n, x, y]) => [n, [x, y]])), pair = (k, go) => { for (const q of M.sides[k]) { const i = inView.get(q.slice(0, 5)), j = inView.get(q.slice(5)); if (i && j) go(i, j); } };
    const line = (color, w, dash = []) => { c.strokeStyle = color; c.lineWidth = w; c.setLineDash(dash); c.lineCap = dash.length ? "butt" : "round"; };
    /* The side between two neighbours, moved a little towards the first. */
    const edge = (i, j, off = 0) => { const dx = j[0] - i[0], dy = j[1] - i[1], mx = (i[0] + j[0]) / 2 - dx * off, my = (i[1] + j[1]) / 2 - dy * off, t = 1 / Math.sqrt(3) / 2; c.beginPath(); c.moveTo(mx - dy * t, my + dx * t); c.lineTo(mx + dy * t, my - dx * t); c.stroke(); };
    if (z > 6) {
      line(P.wadi, Math.max(1, z * 0.08)); pair("wadi", (i, j) => edge(i, j)); line(P.river, Math.max(1, z * 0.07)); pair("minor_river", (i, j) => edge(i, j)); line(P.river, Math.max(2, z * 0.16)); pair("major_river", (i, j) => edge(i, j));
      line(P.up, Math.max(1, z * 0.07)); pair("ridge", (i, j) => edge(i, j)); const hatch = (i, j) => { const dx = j[0] - i[0], dy = j[1] - i[1], mx = (i[0] + j[0]) / 2, my = (i[1] + j[1]) / 2, t = 1 / Math.sqrt(3) / 2; edge(i, j); if (z > 16) for (const q of [-0.6, 0, 0.6]) { c.beginPath(); c.moveTo(mx - dy * t * q, my + dx * t * q); c.lineTo(mx - dy * t * q + dx * 0.13, my + dx * t * q + dy * 0.13); c.stroke(); } };
      pair("slope", hatch); line(P.cliff, Math.max(1.5, z * 0.12)); pair("escarpment", hatch);
      const run = (k) => pair(k, (i, j) => { c.beginPath(); c.moveTo(i[0], i[1]); c.lineTo(j[0], j[1]); c.stroke(); }), dash = (x) => [x * z, x * z];
      line(P.rail, Math.max(1, z * 0.09)); run("rail"); if (z > 10) { line(P.rail, Math.max(1, z * 0.06), dash(0.12)); run("rail_plan"); line(P.track, Math.max(1, z * 0.05), dash(0.16)); run("track"); line(P.road, Math.max(1, z * 0.07), dash(0.16)); run("road_plan"); }
      line(P.road, Math.max(1.2, z * 0.09)); run("road"); c.setLineDash([]);
    }
    c.textAlign = "center"; c.textBaseline = "middle"; const word = (t, x, y, size, color, bold) => { c.font = `${bold ? "600 " : ""}${size}px Bahnschrift, "Arial Narrow", sans-serif`; c.lineWidth = 3; c.lineJoin = "round"; c.strokeStyle = P.halo; c.strokeText(t, x, y); c.fillStyle = color; c.fillText(t, x, y); };
    const named = new Set(), st = stacks(g);
    for (const [n, x, y] of seen) { const k = m.kindOn(n); if (k && z > 12) { c.fillStyle = k === "village" ? P.ink : P.river; c.beginPath(); c.arc(x, y, Math.max(1.5, z * 0.08), 0, 7); c.fill(); } if (z > 44) word(n.slice(1), x, y - b * 0.68, z * 0.17, P.soft); }
    if (way) { const p = way.hexes.map((n) => { const [u, v] = pos(n); return [X(u), Y(v)]; }); line(P.halo, Math.max(5, z * 0.34)); c.beginPath(); p.forEach((q, i) => (i ? c.lineTo(...q) : c.moveTo(...q))); c.stroke(); line(getComputedStyle(document.documentElement).getPropertyValue("--accent"), Math.max(3, z * 0.2)); c.stroke(); }
    const css = getComputedStyle(document.documentElement), own = css.getPropertyValue("--accent"), onOwn = css.getPropertyValue("--accent-ink");
    if (s.works) for (const n of works(g)) { const q = inView.get(n); if (!q) continue; const w = E.worksAt(g, n); if (z > 12) { if (w.fort) { line(P.ink, Math.max(1.5, z * 0.06)); c.strokeRect(q[0] - z * 0.36, q[1] - z * 0.36, z * 0.72, z * 0.72); } if (w.mine) word("\u00d7\u00d7", q[0], q[1] + b * 0.72, Math.max(9, z * 0.24), P.road, true); if (w.air || w.boat) word("\u2708", q[0] + z * 0.3, q[1] - z * 0.14, Math.max(10, z * 0.3), P.ink); } }
    if (s.stock) for (const [n, x] of Object.entries(g.stocks)) { const q = inView.get(n); if (!q || !E.SUPPLIES.some((k) => x[k] > 0)) continue; const d = Math.max(3, z * 0.13), px = q[0] - z * 0.28, py = q[1] + z * 0.2; c.fillStyle = P.halo; c.fillRect(px - d - 1, py - d - 1, 2 * d + 2, 2 * d + 2); c.fillStyle = P.river; c.fillRect(px - d, py - d, 2 * d, 2 * d); }
    if (s.foe) for (const x of E.recon(g).seen) { const q = inView.get(m.onSheet(x.hex)); if (!q) continue; const d = Math.max(4, z * 0.2), px = q[0] + z * 0.18, py = q[1] + z * 0.24; c.fillStyle = css.getPropertyValue("--bad"); c.beginPath(); c.moveTo(px, py - d); c.lineTo(px + d, py); c.lineTo(px, py + d); c.lineTo(px - d, py); c.closePath(); c.fill(); c.strokeStyle = P.halo; c.lineWidth = 1; c.stroke(); }
    if (s.units) for (const r of E.raidTeams(g)) { const q = r.hex && inView.get(m.onSheet(r.hex)); if (!q) continue; const d = Math.max(4, z * 0.2); c.fillStyle = own; c.beginPath(); c.arc(q[0] - z * 0.24, q[1] - z * 0.26, d, 0, 7); c.fill(); c.strokeStyle = P.halo; c.lineWidth = 1; c.stroke(); }
    if (s.units) for (const [n, us] of st) { const q = inView.get(n); if (!q) continue; const w = Math.max(9, z * 0.62), t = Math.max(7, z * 0.4); c.fillStyle = own; c.fillRect(q[0] - w / 2, q[1] - t / 2, w, t); c.strokeStyle = P.halo; c.lineWidth = 1; c.strokeRect(q[0] - w / 2, q[1] - t / 2, w, t); if (z > 14) { c.fillStyle = onOwn; c.font = `600 ${Math.max(8, z * 0.28)}px Bahnschrift, "Arial Narrow", sans-serif`; c.fillText(f(Math.round(10 * us.reduce((k, u) => k + E.spOf(g, u), 0)) / 10), q[0], q[1] + 1); } }
    for (const [n, x, y] of seen) { const t = m.placeName(n); if (t && !named.has(t) && (z > 17 || ["Tobruk", "Benghazi", "Alexandria", "Cairo", "Bardia", "Derna", "Mersa Matruh", "El Agheila", "Siwa"].includes(t))) { named.add(t); word(t, x, y - Math.max(10, z * 0.38), Math.max(11, Math.min(17, z * 0.3)), P.ink, true); } }
    for (const [n, w] of [[s.from, 2], [s.hex, 3]]) { const q = n && inView.get(n); if (q) { c.strokeStyle = n === s.hex ? own : P.ink; c.lineWidth = w; shape(...q); c.stroke(); } }
  }

  /* ---------- the panel beside it ---------- */
  const SHORT = { ridge: "ridge", wadi: "wadi", major_river: "major river", minor_river: "minor river", up_slope: "up a slope", down_slope: "down a slope", up_escarpment: "up an escarpment", down_escarpment: "down an escarpment" };
  const ground = (t) => (t === "sea" ? "Sea" : t ? REF.terrain[t].name : "");
  function about(g) {
    const x = s.hex; if (!x) return `<h2>Choose a hex</h2><p class="soft">Click one on the map, or enter its number or a place above. Drag to move the map; use the wheel or the buttons to zoom.</p>`;
    const t = m.groundAt(x), kind = E.placeAt(g, x).kind, w = E.worksAt(g, x), us = stacks(g).get(x) || [], st = g.stocks[x], name = m.placeName(x), dirs = ["West", "East", "Southwest", "Southeast", "Northwest", "Northeast"], r = m.row(x), odd = r % 2;
    const list = [[0, -1], [0, 1], [-1, odd ? -1 : 0], [-1, odd ? 0 : 1], [1, odd ? -1 : 0], [1, odd ? 0 : 1]].map(([dr, dx], i) => [dirs[i], m.nameAt(r + dr, m.east(x) + dx)]).filter(([, n]) => n && m.groundAt(n));
    const rows = m.land(x) ? list.map(([d, n]) => { const c = m.crossing(x, n), way = m.land(n) ? [c.road && "road", c.track && "track", c.rail && "railroad", c.roadPlan && "unfinished road", c.railPlan && "unbuilt railroad"].filter(Boolean) : []; return `<tr><td>${d}</td><td><button class="link" data-act="m-pick" data-id="${n}" data-k="mp${n}">${n}</button></td><td>${esc(ground(m.groundAt(n)))}</td><td>${esc([...(c.water ? ["sea between"] : []), ...c.sides.map((k) => SHORT[k]), ...way].join(", "))}</td></tr>`; }).join("") : "";
    return `<h2>${x}${name ? ` <span class="soft">${esc(name)}</span>` : ""}</h2><p>${esc([ground(t), kind && kind !== "city" ? cap(kind) : "", m.coastal(x) ? "on the coast" : "", m.country(x)].filter(Boolean).join(", "))}.${t && t !== "sea" ? ` Up to ${f(REF.terrain[t].stack)} Stacking Points.` : ""}</p>
      ${us.length ? `<h3>Our units, ${f(us.reduce((k, u) => k + E.spOf(g, u), 0))} SP</h3><ul class="small">${us.map((u) => `<li><button class="link" data-act="m-unit" data-id="${u.id}" data-k="mu${u.id}">${esc(u.name)}</button></li>`).join("")}</ul>` : ""}
      ${us.length ? (() => { const q = m.zone(g, x); return `<p class="small"><b>${q.on ? "Exerts a Zone of Control" : "No Zone of Control"}.</b> ${esc(q.why)}${q.on ? ` ${q.into.length ? `It reaches ${q.into.join(", ")}.` : "It reaches no hex beside it."}` : ""} [10.1]</p>`; })() : ""}
      ${(() => { const q = reach(g), k = q && q.hexes.get(x); return k ? `<p class="small"><b>For ${esc(E.names(h.moving().map((u) => ({ u }))))}:</b> ${costText(k)}.</p>` : q && x !== q.from && m.land(x) ? `<p class="small">The chosen units do not get here this stage.</p>` : ""; })()}
      ${E.notesOf(g).filter((q) => q.hex && m.onSheet(q.hex) === x).map((q) => `<p class="small"><b>Your note:</b> ${esc(q.text)}${q.gt ? ` (GT ${q.gt}/${q.ops})` : ""}</p>`).join("")}
      ${E.raidTeams(g).filter((r) => r.hex && m.onSheet(r.hex) === x).map((r) => `<p class="small"><b>Our raider:</b> ${esc(r.name)}</p>`).join("")}
      ${st && E.SUPPLIES.some((k) => st[k] > 0) ? `<p class="small"><b>Supplies:</b> ${E.SUPPLIES.filter((k) => st[k] > 0).map((k) => `${f(Math.floor(st[k]))} ${k}`).join(", ")}</p>` : ""}
      ${[w.fort ? `Fortification Level ${w.fort}` : "", w.mine ? `${w.mine === "enemy" ? "enemy" : "own"} minefield` : "", w.air ? "air facility" : "", w.boat ? "flying boat facility" : "", w.hit ? "repair facility" : "", w.road ? `road ${w.road}` : "", w.rail ? `railroad ${w.rail}` : ""].filter(Boolean).map((k) => `<p class="small">${esc(cap(k))}.</p>`).join("")}
      ${E.recon(g).seen.filter((q) => m.onSheet(q.hex) === x).map((q) => `<p class="small"><b>Enemy seen here:</b> ${esc(q.name)}</p>`).join("")}
      ${s.from && s.from !== x ? `<p><b>${f(m.apart(s.from, x))} hexes</b> from ${s.from}${m.placeName(s.from) ? `, ${esc(m.placeName(s.from))}` : ""}, in a straight line.</p>` : ""}
      <div class="row"><button data-act="m-from" data-k="mfrom">Measure from here</button>${m.land(x) ? `<button class="main" data-act="m-go" data-k="mgo">Move here</button>` : ""}${us.length ? `<button data-act="m-take" data-k="mtake">Plan with these units</button>` : ""}${h.inVassal ? h.inVassal(x) : ""}</div>
      ${m.land(x) ? `<p class="soft small">${h.moving().length ? `Move here plans a move for ${esc(E.names(h.moving().map((u) => ({ u }))))}.` : "Choose units first, under Plan a move or here on the map."}</p>` : ""}
      ${rows ? `<h3>Going out of this hex</h3><table><tr><th>To</th><th>Hex</th><th>Terrain</th><th>Crossing</th></tr>${rows}</table>` : ""}`;
  }
  function reachLine(g) {
    const r = reach(g), who = h.moving(); if (!who.length) return `<p class="small">Choose units first: click their hex and press Plan with these units, or tick them under Plan a move.</p>`; if (!r) return `<p class="small">The chosen units are not on the map.</p>`;
    return `<p class="small" style="max-width:none"><b>${esc(E.names(who.map((u) => ({ u }))))}</b>${r.several ? `. ${esc(r.name)} limits them:` : ","} CPA ${f(r.cpa)}${r.spent ? `, ${f(r.spent)} CP spent` : ""}: ${Object.values(BAND).map(([v, t]) => `<span style="white-space:nowrap"><span class="key" style="background:var(${v})"></span>${t}</span>`).join(" \u00a0 ")}.${r.leave ? ` Includes ${r.leave} CP to break off.` : ""}${r.one ? " Units in Reserve I may move one hex." : " Up to half as much again as the CPA is shown."} Hexes where the enemy was seen are left out; his Zones of Control and the limit on road traffic are not counted.</p>${r.bad.length ? `<ul class="issues">${r.bad.slice(0, 4).map((i) => `<li class="illegal">${esc(i.text)}${h.cite(i.cite)}</li>`).join("")}</ul>` : ""}`;
  }
  function tab() {
    const g = game(); sync(g); requestAnimationFrame(draw);
    return `<div class="row mapbar"><label class="f">Find a hex or place<input data-mf="find" data-k="mfind" value="${esc(s.find)}" list="places" placeholder="C4807 or Tobruk"></label><datalist id="places">${[...new Set(Object.values(M.names))].sort().map((n) => `<option value="${esc(n)}">`).join("")}</datalist>
        <button data-act="m-zoom" data-id="1.5" data-k="mz1" aria-label="Zoom in">+</button><button data-act="m-zoom" data-id="0.667" data-k="mz2" aria-label="Zoom out">\u2212</button><button data-act="m-all" data-k="mall">Whole map</button>
        ${[["units", "Our units"], ["stock", "Supplies"], ["works", "Works"], ["foe", "Enemy seen"], ["grid", "Hexes"], ["reach", "How far they get"]].map(([k, t]) => h.check(`data-mf="${k}" data-k="mt${k}"`, s[k], t)).join("")}</div>
      ${s.reach ? reachLine(g) : ""}<div class="cols mapcols"><canvas id="map" tabindex="0" role="img" aria-label="Map of Libya and Egypt. The panel beside it describes the chosen hex."></canvas><section class="panel stick" id="hexinfo">${about(g)}</section></div>
      <p class="soft small">Terrain and hexsides follow the printed sheets. Map facts: CNA Living Rules project (public domain), corrected against the sheets. Escarpment and slope marks point downhill.</p>`;
  }
  const pick = (n, move) => { s.hex = n; if (move) center(n); h.render(); };
  document.addEventListener("pointerdown", (e) => { if (e.target.id !== "map") return; drag = { x: e.clientX, y: e.clientY, sx: s.x, sy: s.y, far: false }; e.target.setPointerCapture(e.pointerId); });
  document.addEventListener("pointermove", (e) => { if (!drag || e.target.id !== "map") return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.hypot(dx, dy) > 4) drag.far = true; if (drag.far) { s.x = drag.sx - dx / s.z; s.y = drag.sy + dy / s.z; later(); } });
  document.addEventListener("pointerup", (e) => { if (!drag || e.target.id !== "map") { drag = null; return; } const far = drag.far; drag = null; if (far) return; const b = e.target.getBoundingClientRect(), n = under(s.x + (e.clientX - b.left - b.width / 2) / s.z, s.y - (e.clientY - b.top - b.height / 2) / s.z); if (n && m.groundAt(n)) setTimeout(() => pick(n)); });
  const zoom = (k) => { const el = canvas(); s.z = Math.max(5, Math.min(110, s.z * k)); if (el) later(); };
  document.addEventListener("wheel", (e) => { if (e.target.id !== "map") return; e.preventDefault(); const b = e.target.getBoundingClientRect(), dx = e.clientX - b.left - b.width / 2, dy = e.clientY - b.top - b.height / 2, x = s.x + dx / s.z, y = s.y - dy / s.z; zoom(e.deltaY < 0 ? 1.2 : 1 / 1.2); s.x = x - dx / s.z; s.y = y + dy / s.z; }, { passive: false });
  document.addEventListener("keydown", (e) => { if (e.target.id !== "map") return; const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (step) { e.preventDefault(); s.x += (4 * step[0] * 20) / s.z; s.y += (4 * step[1] * 20) / s.z; later(); } else if (e.key === "+" || e.key === "=") zoom(1.3); else if (e.key === "-") zoom(1 / 1.3); });
  window.addEventListener("resize", later);
  return {
    tab, draw, show(n) { if (n && E.validHex(n)) { const x = m.onSheet(n); if (!m.groundAt(x)) return toast(`${x} is not on the map.`); last = game().id; s.hex = x; s.z = Math.max(s.z, 34); center(x); } }, drawn(r) { way = r && r.ok ? r : null; },
    act: {
      "m-zoom": (k) => zoom(+k), "m-all": () => { const el = canvas(); s.x = 83; s.y = 26; s.z = Math.max(5, el.clientWidth / 170); later(); }, "m-pick": (n) => pick(n, true), "m-from": () => { s.from = s.hex; h.render(); },
      "m-take": () => { h.take((stacks(game()).get(s.hex) || []).map((u) => u.id)); s.reach = true; h.render(); toast("The map shows how far they get. Choose a hex and press Move here."); },
      "m-go": () => { if (!h.moving().length) return toast("Choose units first."); h.planTo(s.hex); }, "m-unit": (id) => h.openUnit(id),
    },
    change(el) { const k = el.dataset.mf; if (!k) return false; if (k === "find") { s.find = el.value; const n = m.findPlace(el.value); if (n && !m.groundAt(n)) toast(`${n} is not on the map.`); else if (n) { s.hex = n; s.z = Math.max(s.z, 30); center(n); } else if (el.value) toast("The map names no such place."); } else s[k] = el.checked; h.later(); return true; },
  };
};
