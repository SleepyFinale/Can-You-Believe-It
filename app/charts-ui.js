/* The Charts tab: look up any printed unit, weapon, plane, terrain or table, for either side. It changes nothing in the game. */
window.CNAChartsUI = function (h) {
  "use strict";
  const E = window.CNA, REF = E.REF, f = E.fmt, { esc, opts, cite } = h, game = () => h.game();
  const VIEWS = [["units", "Units"], ["guns", "Tanks and guns"], ["planes", "Planes"], ["ground", "Terrain"], ["tables", "Breakdown and weather"], ["loads", "Trucks and dumps"], ["cohesion", "Cohesion"]];
  const SIDES = { cw: "Commonwealth", ax: "Axis" }, NATS = { cw: "Commonwealth", de: "German", it: "Italian" }, CATS = [["tank", "Tanks"], ["recce", "Recce vehicles"], ["artillery", "Artillery"], ["anti_tank", "Anti-tank guns"], ["anti_air", "Anti-aircraft guns"]], MOST = 60;
  let view = "units", s = { q: "", side: "" };
  const dash = "\u2013", num = (x) => (x == null ? dash : f(x)), words = () => s.q.toLowerCase().split(/\s+/).filter(Boolean), fits = (text) => { const t = text.toLowerCase(); return words().every((w) => t.includes(w)); };
  const rate = (r, k) => (r[k] == null ? dash : (r.paren || []).includes(k) ? `(${f(r[k])})` : f(r[k])), hours = (a) => (!a ? dash : a[0] === a[1] ? String(a[0]) : `${a[0]}${dash}${a[1]}`);
  const table = (heads, rows) => `<div class="scroll"><table><tr>${heads.map((t) => (t[0] === "#" ? `<th class="n">${t.slice(1)}</th>` : `<th>${t}</th>`)).join("")}</tr>${rows.map((r) => `<tr>${r.map((c, i) => `<td${heads[i][0] === "#" ? ' class="n"' : ""}>${c}</td>`).join("")}</tr>`).join("")}</table></div>`;
  const natOf = (k) => k.split("|")[0], sideOf = (k) => (natOf(k) === "cw" ? "cw" : "ax"), none = `<p class="empty">Nothing fits. Try part of a name.</p>`;

  /* ---------- units ---------- */
  const RATE = [["bar", "Barrage"], ["at", "Anti-armor"], ["off", "Assault, attacking"], ["def", "Assault, defending"], ["prot", "Armor protection"], ["vul", "Vulnerability"], ["aa", "AA"]];
  const rates = (r) => RATE.filter(([k]) => r[k] != null).map(([k, t]) => `${t} ${rate(r, k)}`).join(", ");
  /** What the charts print for one unit, whether or not it is in play. */
  function unitFacts(k) {
    const u = REF.units[k], x = E.makeUnit(k, "look"), p = E.profile(x), c = REF.codes[u.code], r = c && c.r && Object.keys(c.r).length ? E.ratingsOf(u.code, game().gt, game().rulings, true) : null;
    return { u, cpa: p.cpa, foot: E.walks(x), type: c ? c.type : u.hq ? "Headquarters" : "", men: r ? rates(r) : "", arms: u.groups.filter((g) => g.w).map((g) => `${f(g.toe)} ${REF.weapons[g.w].name}`).join(", "), when: u.arr === "D" ? "At the start" : Array.isArray(u.arr) ? `GT ${u.arr[0]}/${u.arr[1]}, ${E.dateOf(u.arr[0])}` : "No date printed", on: Object.values(game().units).find((y) => y.ref === k) };
  }
  function units() {
    const all = Object.keys(REF.units).filter((k) => { const u = REF.units[k]; return (!s.side || u.side === s.side) && fits(`${u.name} ${u.sheet} ${u.nat} ${(REF.codes[u.code] || {}).type || ""} ${u.groups.map((g) => (g.w ? REF.weapons[g.w].name : "")).join(" ")}`); });
    const rows = all.slice(0, MOST).map((k) => { const x = unitFacts(k), u = x.u, up = E.parentRef(k, game().gt, game().ops); return [`<b>${esc(u.name)}</b>${x.on ? ` <button class="link small" data-act="unit" data-id="${x.on.id}">in play${E.normHex(E.topOf(game(), x.on).hex) ? ` at ${esc(E.normHex(E.topOf(game(), x.on).hex))}` : ""}</button>` : ""}<br><span class="soft small">${esc([x.type, up ? `under ${REF.units[up].name}` : u.sheet].filter(Boolean).join(", "))}</span>`, `${num(x.cpa)}${x.foot ? " on foot" : ""}`, num(u.max), u.morale == null ? dash : `${u.morale > 0 ? "+" : ""}${f(u.morale)}`, num(u.sp), `<span class="small">${esc([x.arms, x.men].filter(Boolean).join(". ")) || dash}</span>`, `<span class="small">${esc(x.when)}</span>`]; });
    return `<h2>Units${cite("4.45")}</h2><p class="soft small">As printed, at full strength. Morale is that of a trained unit. For men the ratings are for each TOE Strength Point; the ratings of guns and tanks are on their own page.</p>${all.length ? table(["Unit", "#CPA", "#Most TOE", "#Morale", "#Stacking", "Weapons and ratings", "Arrives"], rows) : none}${all.length > MOST ? `<p class="soft small">${f(all.length - MOST)} more. Narrow the search.</p>` : ""}`;
  }

  /* ---------- weapons, planes ---------- */
  function guns() {
    const HEAD = { tank: ["at", "prot", "off", "def", "aa"], recce: ["at", "prot", "off", "def"], artillery: ["bar", "vul", "prot", "at", "off", "def", "aa"], anti_tank: ["at", "prot", "vul", "off", "def", "aa"], anti_air: ["aa", "at", "vul", "off", "def"] };
    const out = CATS.map(([cat, title]) => {
      const list = Object.entries(REF.weapons).filter(([k, w]) => w.cat === cat && (!s.side || sideOf(k) === s.side) && fits(`${w.name} ${NATS[natOf(k)]} ${title}`)); if (!list.length) return ""; const cols = HEAD[cat];
      return `<h3>${title}</h3>${table(["Name", "Used by", "#CPA", "#Fuel rate", ...(cat === "tank" ? ["#Breakdown"] : []), ...cols.map((c) => `#${RATE.find((x) => x[0] === c)[1]}`)], list.map(([k, w]) => { const r = E.ratingsOf(k, game().gt, game().rulings, true) || {}; return [esc(w.name) + (w.sp && cat !== "tank" && cat !== "recce" ? ` <span class="soft small">self-propelled</span>` : ""), NATS[natOf(k)], num(w.cpa), num(w.fuel), ...(cat === "tank" ? [w.bar == null ? dash : num(E.barOf(w, game().gt))] : []), ...cols.map((c) => rate(r, c))]; }))}`;
    }).join("");
    return `<h2>Tanks and guns${cite("4.47")}</h2><p class="soft small">Ratings for each TOE Strength Point, as they are in Game-Turn ${f(game().gt)}. Ratings in parentheses count only under limits.${cite("15.17")} Breakdown is the adjustment to the column.</p>${out || none}`;
  }
  const CAN = { F: "CAP and strafing", S: "scramble", R: "reconnaissance", D: "strafing and bombing", B: "bombing" }, WHEN = { 1: "", 2: " day or night", 3: " at night" };        // the letters of the chart
  function planes() {
    const list = Object.entries(REF.air.planes).filter(([k, p]) => (!s.side || sideOf(k) === s.side) && fits(`${p.name} ${NATS[p.nat]}`));
    const rows = list.flatMap(([, p]) => p.rows.map((r, i) => [i ? `<span class="soft small">other load</span>` : `<b>${esc(p.name)}</b>${p.boat ? ` <span class="soft small">flying boat</span>` : ""}`, i ? "" : NATS[p.nat], `${num(r.range)}${r.tanks ? ` <span class="soft small">with drop tanks</span>` : ""}${r.only ? ` <span class="soft small">transfer only</span>` : ""}`, num(r.man), num(r.tac), num(r.bomb), num(r.torp), num(r.fuel), `<span class="small">${esc(Object.entries(r.can).map(([k, n]) => `${CAN[k] || k}${WHEN[n] || ""}`).join(", ")) || dash}</span>`]));
    return `<h2>Planes${cite("34.6, 4.44")}</h2><p class="soft small">One line for each load the chart prints.</p>${list.length ? table(["Plane", "Flown by", "#Range", "#Maneuver", "#TacAir", "#Bomb Points", "#Torpedo", "#Fuel", "Missions"], rows) : none}`;
  }

  /* ---------- terrain and tables ---------- */
  function ground() {
    const T = REF.terrain, C = REF.combat.shifts, sh = (v) => (v == null ? "special" : v > 0 ? `+${f(v)}` : v ? f(v) : dash), row = ([k, t]) => { const c = C[k] || {}; return [t.name, t.foot == null ? "no" : f(t.foot), t.mot == null ? "no" : f(t.mot), t.bp == null ? dash : f(t.bp), t.kind === "hex" ? num(t.stack) : "", c.never ? "none" : sh(c.bar), c.never ? "none" : sh(c.at), sh(c.ca)]; }, list = (kind) => Object.entries(T).filter(([, t]) => t.kind === kind).map(row);
    const heads = (x) => [x, "#CP on foot", "#CP motorized", "#Breakdown", "#Stacking", "#Barrage", "#Anti-armor", "#Assault"];
    return `<h2>Terrain${cite("8.37")}</h2><p class="soft small">Movement is for each hex entered or hexside crossed. The last three columns are the shifts for the attacker in a fight. Roads, tracks and weather change the cost; Plan a move works that out.</p>${table(heads("Hex"), list("hex"))}<h3>Hexsides</h3>${table(heads("Hexside"), list("hexside"))}<h3>Fortifications and minefields</h3>${table(["", "#Barrage", "#Anti-armor", "#Assault"], Object.entries(C).filter(([, c]) => ["fortification", "minefield"].includes(c.kind)).map(([k, c]) => [esc((k[0].toUpperCase() + k.slice(1)).replace(/_/g, " ").replace(/ (\d)$/, ", level $1")), sh(c.bar), sh(c.at), sh(c.ca)]))}`;
  }
  function tables() {
    const pct = [...new Set(REF.breakdown.flatMap((c) => c.results.map((r) => r[2])))].sort((a, b) => a - b), say = (r) => hours(r), K = [["normal", "Normal"], ["hot", "Hot"], ["sandstorm", "Sandstorm"], ["rainstorm", "Rainstorm"]];
    return `<h2>Breakdown${cite("21.38")}</h2><p class="soft small">Two dice read as one number, 11 to 66. The row is the vehicles' Breakdown Points after any adjustment; the heading is the share that breaks down.</p>${table(["Points", ...pct.map((p) => `#${p}%`)], REF.breakdown.map((c) => [c.label, ...pct.map((p) => say(c.results.find((r) => r[2] === p)))]))}
      <h2 style="margin-top:1.4rem">Weather${cite("29.0")}</h2>${table(["Season", "Game-Turns", ...K.map((k) => `#${k[1]}`)], REF.seasons.map((x) => [x.season, x.gts.map((g) => g.join(dash)).join(", "), ...K.map(([k]) => say(x[k]))]))}<p class="small">A storm is on the maps given by one die: ${Object.entries(REF.campaign.storm).map(([d, m]) => `${d}: ${m.join(", ")}`).join("; ")}.</p>`;
  }
  function loads() {
    const S = REF.supply, N = [["ammo", "Ammunition"], ["fuel", "Fuel"], ["stores", "Stores"], ["water", "Water"]], cap = (x) => N.map(([k]) => (x ? f(x[k]) : "no limit")), cut = (t) => t[0].toUpperCase() + t.slice(1);
    return `<h2>What a Truck Point carries${cite("54.2")}</h2>${table(["Truck", ...N.map((n) => `#${n[1]}`), "#Infantry TOE", "#Fuel rate"], Object.entries(REF.trucks).map(([k, t]) => [cut(k), ...cap(t.cap), f(t.inf), f(t.fuel)]))}
      <h2 style="margin-top:1.4rem">What a hex may hold${cite("54.13")}</h2>${table(["Place", ...N.map((n) => `#${n[1]}`)], [["major_city", "Major City"], ["village", "Dump in a village"], ["other_terrain", "Dump elsewhere"], ["non_dump", "Without a dump"]].map(([k, t]) => [t, ...cap(S.dumpCap[k])]))}
      <h2 style="margin-top:1.4rem">Tons at sea and by rail${cite("54.5")}</h2>${table(N.map((n) => `#${n[1]}`), [N.map(([k]) => (S.tons[k] < 1 ? `${f(1 / S.tons[k])} points to the ton` : `${f(S.tons[k])} ton${S.tons[k] === 1 ? "" : "s"} a point`))])}`;
  }
  const cohesion = () => `<h2>What low Cohesion does</h2><p class="soft small">At this level or worse.</p>${table(["#Cohesion", "Effect"], REF.cohesion.map((c) => [`\u2212${Math.abs(c.at)}`, `${esc(c.effect)}${cite(c.case)}`]))}`;

  function tab() {
    const finds = ["units", "guns", "planes"].includes(view);
    return `<div class="row views">${VIEWS.map(([k, t]) => `<button data-act="chart" data-id="${k}" aria-pressed="${view === k}">${t}</button>`).join("")}</div><section class="panel">${finds ? `<div class="row" style="margin-bottom:.9rem"><label class="f grow">Find<input type="search" data-ch="q" data-k="chq" value="${esc(s.q)}" placeholder="part of a name, such as 21st Panzer or 88"></label><label class="f">Side<select data-ch="side" data-k="chside">${opts([["", "Both"], ...Object.entries(SIDES)], s.side)}</select></label></div>` : ""}${{ units, guns, planes, ground, tables, loads, cohesion }[view]()}</section>`;
  }
  document.addEventListener("input", (e) => { const k = e.target.dataset && e.target.dataset.ch; if (!k) return; s[k] = e.target.value; h.later(); });
  return { tab, facts: unitFacts, act: { chart: (id) => { view = id; h.render(); } }, show: (id) => { view = id; } };
};
