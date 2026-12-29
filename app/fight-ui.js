/* The Fight tab. Arithmetic is in combat.js; ui.js passes in its helpers. */
window.CNAFightUI = function (h) {
  "use strict";
  const E = window.CNA, REF = E.REF, f = E.fmt, { esc, opts, cite, check, place, later, toast, setGame, edit } = h, game = () => h.game();
  const KINDS = [["barrage", "Barrage"], ["armor", "Anti-armor fire"], ["assault", "Close Assault"]], pct = (x) => (x > 0 && x < 0.005 ? "<1%" : `${Math.round(100 * x)}%`);
  const HEXES = Object.entries(REF.terrain).filter(([, t]) => t.kind === "hex").map(([k, t]) => [k, t.name]), SIDES = Object.entries(REF.terrain).filter(([, t]) => t.kind === "hexside").map(([k, t]) => [k, t.name]);
  const SIZES = [[5, "Division"], [3, "Super brigade or division shell"], [2, "Brigade"], [1, "Battalion or brigade shell"], [0, "Company or battalion shell"]];
  const LEVEL = { stop: "Needed", illegal: "Not allowed", cost: "Costs", note: "Note", unknown: "Check" };
  const AIMS = Object.entries(E.AIMS).map(([k, x]) => [k, x.name]);
  /** The enemy shells something of ours that is not a unit. */
  const shelled = () => s.kind === "barrage" && s.dir === "in" && !!s.hitOn, job = (g) => (shelled() ? E.shellUs(g, s) : E.recordFight(g, s));
  let s = E.newFight(), last = null, seen = "";
  const broken = (a) => a.issues.filter((i) => i.level === "illegal").map((i) => i.text).join("|");
  const val = (path) => path.split(".").reduce((o, k) => (o == null ? o : o[k]), s);
  const at = (path, o = "") => `data-ff="${esc(path)}" data-k="f${esc(path)}" ${o}`;
  const num = (path, label, o = "", ph = "") => `<label class="f">${label}<input type="number" ${at(path, o)} placeholder="${esc(ph)}" value="${esc(val(path))}"></label>`;
  const sel = (path, label, list) => `<label class="f">${label}<select ${at(path)}>${opts(list, val(path))}</select></label>`;
  const tick = (path, label) => check(at(path), val(path), label);
  const dice = (path, label) => `<label class="f">${label}<input type="number" min="11" max="66" ${at(path)} value="${esc(val(path))}"></label><button data-act="f-roll" data-id="${path}" aria-label="Roll: ${esc(label)}">Roll</button>`;
  const D6 = [["", "Not rolled"], 1, 2, 3, 4, 5, 6].map((d) => (Array.isArray(d) ? d : [d, d]));
  const RATING = { bar: "Barrage", at: "Anti-armor", off: "Attack", def: "Defence" };

  /* A new game starts a new form; a new stage keeps the set-up but not dice, losses or points used. */
  function sync(g) {
    const now = `${g.id} ${g.gt}/${g.ops}`; if (now === last) return;
    if (!last || last.split(" ")[0] !== g.id) s = E.newFight(); else { used(); s.use = {}; s.ships = {}; }
    last = now;
  }
  function tab() {
    const g = game(); sync(g);
    const spots = [...new Set(Object.values(g.units).filter((u) => u.cls !== "convoy").map((u) => E.normHex(E.topOf(g, u).hex)).filter(E.validHex))].sort();
    for (const x of Object.keys(s.hexes)) if (!spots.includes(x)) delete s.hexes[x];
    if (!spots.length && !E.fleet(g).length && !E.giorgio(g)) return `<section class="panel"><h2>Fight</h2><p class="empty">Place units in a hex first. Then work out barrages, anti-armor fire and assaults here.</p></section>`;
    const list = E.ours(g, s), us = s.role === "att", a = job(g), fires = s.kind === "assault" || s.dir === "out"; seen = broken(a);
    return `<div class="row views">${KINDS.map(([k, t]) => `<button data-act="f-kind" data-id="${k}" data-k="fk${k}" aria-pressed="${s.kind === k}">${t}</button>`).join("")}<span class="grow"></span><button data-act="f-segment" data-k="fseg">New Combat Segment</button><button data-act="f-clear" data-k="fclr">Clear</button></div>
      <div class="cols fight"><section class="panel">
        <div class="row">${sel("role", "Whose half", [["att", "Ours: we are phasing"], ["def", "Enemy's: they are phasing"]])}${s.kind === "assault" ? "" : sel("dir", "Who fires", [["out", "We fire"], ["in", "They fire at us"]])}</div>
        ${s.kind === "barrage" && s.dir === "in" ? `<div class="row" style="margin-top:.5rem">${sel("hitOn", "They fire at", [["", "A unit of ours"], ...AIMS.filter(([k]) => k !== "ship" || g.side === "cw")])}${shelled() ? hexBox("Its hex") : ""}${basinToo(g) ? tick("boat", "They fire at the flying boat basin") : ""}</div>` : ""}
        ${shelled() ? "" : `<h2 style="margin-top:1rem">Our units</h2><div class="chips">${spots.map((x) => check(at(`hexes.${x}`), s.hexes[x], `${esc(x)} <span class="soft small">${esc(place(x))}</span>`)).join("")}</div>
        ${ourTable(list, fires)}`}
        ${s.kind === "barrage" && s.dir === "in" && !shelled() && list.length ? targetPick(g) : ""}${s.kind === "barrage" && s.dir === "out" ? shipPick(g) : ""}
        <h2 style="margin-top:1.2rem">The enemy</h2>${foePanel(us, fires)}
        <h2 style="margin-top:1.2rem">Ground${s.kind === "assault" ? " being attacked" : s.kind === "armor" ? " of the defender" : " of the target"}</h2>${ground()}</section>
      <section class="panel stick" id="result">${{ barrage: barrageResult, armor: armorResult, assault: assaultResult }[s.kind](a)}
        <h3>Record it</h3>${s.kind === "assault" ? `<div class="row">${us ? tick("won", "The defender left the hex completely") : ""}${sel("after", "Afterwards our units are", [["", "Leave as they are"], ["none", "Not in contact"], ["contact", "In contact"], ["engaged", "Engaged"]])}</div>` : ""}
        ${a.issues.length ? `<ul class="issues">${a.issues.map((i) => `<li class="${i.level === "stop" ? "unknown" : i.level}"><b>${LEVEL[i.level]}</b>${esc(i.text)}${cite(i.cite)}</li>`).join("")}</ul>` : ""}
        ${a.lines.length ? `<ul class="small">${a.lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>` : ""}
        <button class="main" data-act="f-do" data-k="fdo"${a.blocked ? " disabled" : ""}>${a.legal || a.blocked ? "Record this" : "Record it anyway"}</button>
        ${shelled() ? "" : `<p class="soft small">CP go to every unit in the chosen hexes, once for each Combat Segment at the dearest rate.${cite("11.2")}</p>`}</section></div>`;
  }

  function ourTable(list, fires) {
    if (!list.length) return `<p class="soft small">${Object.values(s.hexes).some(Boolean) ? "No TOE points here." : "Choose one or more hexes."}</p>`;
    const key = s.kind === "barrage" ? "bar" : s.kind === "armor" ? "at" : s.role === "att" ? "off" : "def";
    return `<div class="scroll"><table><tr><th>Unit</th>${fires ? `<th class="n">${RATING[key]}</th>` : ""}<th class="n">Has</th>${fires ? "<th>Use</th>" : ""}<th>Lost</th></tr>${list.map((x) => `<tr><td>${esc(x.u.name)}${x.pin ? " <b>pinned</b>" : ""}<br><span class="soft small">${esc(x.name)}, ${esc(x.hex)}</span></td>
      ${fires ? `<td class="n">${x.rate === undefined ? "?" : x.rate == null ? "\u2013" : x.paren ? `(${f(x.rate)})` : f(x.rate)}</td>` : ""}<td class="n">${f(x.g.toe)}</td>
      ${fires ? `<td>${x.rate ? `<input type="number" min="0" max="${x.g.toe}" data-ff="use.${x.id}" data-k="fu${x.id}" aria-label="TOE points of ${esc(x.name)}, ${esc(x.u.name)}, used" value="${esc(s.use[x.id] || "")}">` : ""}</td>` : ""}
      <td><input type="number" min="0" max="${x.g.toe}" data-ff="lose.${x.id}" data-k="fl${x.id}" aria-label="TOE points of ${esc(x.name)}, ${esc(x.u.name)}, lost" value="${esc(s.lose[x.id] || "")}"></td></tr>`).join("")}</table></div>${fires ? `<div class="row" style="margin-top:.4rem"><button data-act="f-all" data-k="fall">Use everything</button><button data-act="f-none" data-k="fnone">Use none</button></div>` : ""}`;
  }
  const hexBox = (label) => `<label class="f">${label}<input class="hex" maxlength="6" ${at("at")} value="${esc(s.at)}"></label>`;
  /** Warships that can join the barrage. */
  function shipPick(g) {
    const l = E.shipFire(g, s).list; if (!l.length) return "";
    const say = (x) => (x.fired ? "has fired" : x.reach == null ? `Gun Rating ${f(x.left)}` : x.reach ? `${f(x.points)} points${x.reach < 1 ? ", halved" : ""}` : "out of reach"), near = l.filter((x) => x.reach || s.ships[x.name] || x.reach == null);
    return `<h3>Warships${cite("30.2")}</h3>${near.length ? `<div class="chips">${near.map((x) => check(at(`ships.${x.name}`), s.ships[x.name], `${esc(x.name)} <span class="soft small">${esc(E.shipPlace(x.at))}, ${say(x)}</span>`)).join("")}</div>` : `<p class="soft small">No ship of ours reaches this hex.</p>`}<p class="soft small">Gun Ratings count as Actual points. ${g.side === "cw" ? `Only battleships and heavy cruisers reach the next hex, at half strength. ` : ""}Ships cost no CP and no ammunition.</p>`;
  }
  const basinToo = (g) => { if (!shelled() || s.hitOn !== "field") return false; const x = E.shellFields(g, s.at); return x.land && x.basin; };
  function targetPick(g) {
    const units = Object.keys(s.hexes).filter((x) => s.hexes[x]).flatMap((x) => E.unitsIn(g, x)).filter((u) => E.toeOf(u) > 0);
    if (!units.some((u) => u.id === s.unit)) s.unit = units.length ? units[0].id : "";
    return units.length ? `<div class="row" style="margin-top:.6rem">${sel("unit", "Unit being shelled", units.map((u) => [u.id, u.name]))}<span class="soft small">Counts as ${{ infantry: "infantry", armor: "armor", gun: "guns" }[E.classOf(g, s.unit)]}</span></div>` : "";
  }
  function foePanel(us, fires) {
    const ships = shelled() && s.hitOn !== "ship" && game().side === "ax" ? 10 * (+s.guns || 0) : 0, foe = E.theirs(game(), s), needs = s.kind === "assault" || !fires, list = E.foeList(game().side === "cw" ? "ax" : "cw"), groups = [...new Set(list.map((x) => x.group))];
    const pick = (i, v) => `<select data-ff="foe.${i}.k" data-k="ffk${i}" aria-label="Enemy type">${groups.map((q) => `<optgroup label="${q}">${opts(list.filter((x) => x.group === q).map((x) => [x.k, x.text]), v)}</optgroup>`).join("")}</select>`;
    if (!needs) return s.kind === "barrage" ? `<div class="row">${sel("target", "The target is", [["infantry", "Infantry"], ["armor", "Armor"], ["gun", "Guns"], ...AIMS.filter(([k]) => k !== "ship" || game().side === "ax")])}${hexBox("Target hex")}</div>${s.target === "ship" ? `<p class="soft small">Guns in the same hex as the ships. Raw points are halved, except for emplaced guns and the San Giorgio.${cite("30.35, 30.39")}</p>` : ""}` : `<p class="soft small">The enemy chooses which armor to lose.</p>`;
    return `<p class="soft small">Your best estimate. Rows use the printed ratings; or type Raw points directly.</p>
      ${s.foe.map((x, i) => `<div class="row" style="margin-bottom:.35rem">${pick(i, x.k)}<input type="number" min="0" data-ff="foe.${i}.toe" data-k="fft${i}" aria-label="TOE points" value="${esc(x.toe)}"><span class="soft small">TOE at ${f((foe.rows.find((r) => r.k === x.k) || { rate: 0 }).rate)}</span><button class="link danger" data-act="f-foe-del" data-id="${i}" aria-label="Remove line ${i + 1}">Remove</button></div>`).join("")}
      <div class="row"><button data-act="f-foe" data-k="ffoe">Add a type</button>${num("extra", "Other Raw points", "")}${shelled() ? (s.hitOn === "ship" ? num("full", "Emplaced guns and San Giorgio", 'min="0"') : game().side === "ax" ? num("guns", "Gun Ratings of ships", 'min="0" step="0.5"') : "") : ""}<span class="soft small">Total ${f(foe.raw + ships)} Raw${ships ? ", each Gun Point counted as 10" : ""}${shelled() && s.hitOn === "ship" ? ", halved against ships, plus the emplaced guns in full" : ""}</span></div>${shelled() && s.hitOn !== "ship" && game().side === "ax" ? `<p class="soft small">Halve the rating of a battleship or heavy cruiser that fires from the next hex.${cite("30.22")}</p>` : ""}
      ${s.kind === "assault" ? `<div class="row" style="margin-top:.5rem">${sel("foeSize", "Largest unit", SIZES)}${num("foeMorale", "Basic Morale", 'min="-3" max="3"')}${num("foeCoh", "Cohesion", 'min="-30" max="10"')}</div>
        <div class="chips">${us ? `${tick("noDef", "Nobody there can defend")}${tick("pinnedAll", "All defenders pinned")}${tick("noFuel", "Defending tanks have no fuel")}${tick("dry", "Defenders have no water")}` : ""}${game().side === "cw" ? tick("foeRommel", "Rommel is with them") : ""}</div>
        ${us ? `<div class="row">${num("foePinned", "Raw points pinned", 'min="0"')}${num("foeRest", "Raw points held back", 'min="0"')}<span class="soft small">These count only for losses.${cite("15.83")}</span></div>` : ""}` : ""}`;
  }
  /** What the Construction record says about our own hexes in this fight. */
  function standing() {
    const g = game(), hexes = shelled() ? [s.at].filter(E.validHex) : Object.keys(s.hexes).filter((x) => s.hexes[x]), def = s.kind === "barrage" ? s.dir === "in" : s.role === "def"; if (!hexes.length) return null;
    const f0 = def && hexes.length === 1 ? E.fortAt(g, hexes[0]).level : null, mines = s.kind !== "barrage" && hexes.some((x) => E.worksAt(g, x).mine === (def ? "real" : "enemy"));
    return (f0 != null && f0 !== +s.fort) || (mines && !s.mines) ? { fort: f0, mines, text: `${hexes.join(", ")}: ${[f0 != null ? `Fortification Level ${f0}` : "", mines ? `${def ? "our own" : "an enemy"} minefield` : ""].filter(Boolean).join(", ")}` } : null;
  }
  /** The ground of the fight as the map shows it, once both hexes are known. The attacker's side of every hexside in use counts (15.33). */
  function fromMap() {
    const m = E.map, ours = Object.keys(s.hexes).filter((x) => s.hexes[x]).map(m.onSheet), foe = m.onSheet(s.foeHex || ""), bar = s.kind === "barrage", def = bar ? s.dir === "in" : s.role === "def";
    const to = shelled() || (bar && !def) ? m.onSheet(s.at || "") : def ? (ours.length === 1 ? ours[0] : "") : foe, from = bar ? [] : def ? [foe] : ours; if (!E.validHex(to) || !m.land(to)) return;
    s.terrain = m.groundAt(to); const f0 = E.fortAt(game(), to), key = `${to}|${def}|${shelled()}`; if (def || shelled() || s.terrain === "major_city" || key !== s.fortFor) s.fort = s.terrain === "major_city" && !f0.city ? 2 : f0.level || 0; s.fortFor = key;
    const pairs = from.filter((x) => E.validHex(x) && m.touch(x, to)).map((x) => m.crossing(x, to)); if (pairs.length) { s.sides = [...new Set(pairs.flatMap((x) => x.sides))]; s.road = pairs.some((x) => x.road || x.track); }
  }
  function apartNow() { const m = E.map, foe = m.onSheet(s.foeHex || ""), far = E.validHex(foe) ? Object.keys(s.hexes).filter((x) => s.hexes[x] && !m.touch(m.onSheet(x), foe)) : []; return !s.foeHex ? "" : !E.validHex(foe) || !m.land(foe) ? `${foe} is not a land hex on the map.` : far.length ? `${far.join(", ")} ${far.length > 1 ? "are" : "is"} not next to ${foe}.` : ""; }
  const known = () => { const k = standing(); return k ? `<p class="small">On record at ${esc(k.text)}. <button data-act="f-ground" data-k="fground">Use it</button></p>` : ""; };
  function ground() {
    const bar = s.kind === "barrage";
    return `${bar ? "" : `<div class="row" style="margin-bottom:.4rem"><label class="f">${s.role === "att" ? "Hex they hold" : "Hex they come from"}<input class="hex" maxlength="6" ${at("foeHex")} value="${esc(s.foeHex || "")}" placeholder="C4808"></label><span class="soft small">Fills in the ground from the map.</span></div>${apartNow() ? `<ul class="issues"><li class="cost">${esc(apartNow())}</li></ul>` : ""}`}<div class="row">${sel("terrain", "Hex", HEXES)}${sel("fort", "Fortification", [[0, "None"], [1, "Level 1"], [2, "Level 2"], [3, "Level 3"]])}${s.terrain === "major_city" ? `<span class="soft small">Major Cities are Level 2; Alexandria and Cairo are Level 3.</span>` : ""}</div>${known()}
      ${bar ? `<p class="soft small">Hexsides never matter for barrage.</p>` : `<div class="chips">${SIDES.map(([k, t]) => check(`data-fside="${k}" data-k="fs${k}"`, s.sides.includes(k), esc(t))).join("")}</div>
      <div class="chips">${tick("mines", "Minefield")}${s.kind === "armor" ? tick("road", "A road or track crosses the hexside") : tick("eng", "Engineers with the attacker, not pinned")}</div>`}`;
  }

  const big = (cells) => `<div class="big">${cells.map(([t, v]) => `<div>${t}<span class="num">${v}</span></div>`).join("")}</div>`;
  /** What to call out when units fight better, or worse, than the printed rating the enemy will use. */
  const tellMore = () => { const n = E.beyond(game(), s); return n ? `<p class="small">Tell your opponent to enter <b>${n > 0 ? f(n) : `\u2212${f(-n)}`}</b> under Other Raw points. Upgraded units differ from the printed ratings.</p>` : ""; };
  const more = (n, what) => (n > 0 ? `<p class="small">${f(n)} more Raw points reach the next ${what}.</p>` : "");
  /** What each result does, and its chance. */
  function shellResult({ r, cost }) {
    const p = r.part, aim = shelled() ? s.hitOn : r.aim, A = E.AIMS[aim], share = shelled() && r.share && r.share.want ? r.share : null;
    return `<h2>Fire at ${esc(A.name.toLowerCase())}${cite(aim === "ship" ? "30.35" : "12.5")}</h2>${p ? big([[p.act ? "Actual points" : "Bomb Points", f(p.points)], ["Column", p.col < 0 ? "none" : p.label], ...(cost == null ? [] : [["CP", f(cost)]])]) : ""}
      ${!p || p.col < 0 ? `<p>${p && p.points ? "Too weak to have any effect." : "Enter what fires."}</p>` : `<table><tr><th>Result</th><th class="n">Chance</th></tr>${p.odds.map(([v, k]) => `<tr><td>${esc(E.hitWords(A.what, v, null, "", aim))}</td><td class="n">${pct(k)}</td></tr>`).join("")}</table>`}
      ${p && p.shift ? `<p class="small">Shifted ${-p.shift} left for cover.${cite("12.33")}</p>` : ""}${p && p.next && s.dir === "out" ? `<p class="small">${f(p.next)} more ${p.act || aim !== "ship" ? "Raw points reach" : "Bomb Points reach"} the next column.</p>` : ""}
      <h3>Roll</h3><div class="row">${dice("roll", "Two dice")}</div>${share ? `<h3>Lost: ${f(share.want)} ${share.want === 1 ? r.word.replace(/s$/, "") : r.word}</h3><p class="soft small">Spread as evenly as possible. Type other numbers to change it.</p><div class="scroll"><table>${share.parts.map((x) => `<tr><td>${esc(x.name)}</td><td class="n">of ${f(x.size)}</td><td class="n"><input type="number" min="0" max="${x.size}" style="width:4rem" ${at(`lose.${x.id}`)} aria-label="${esc(x.name)}: lost" placeholder="${f(x.auto)}" value="${esc(s.lose[x.id] == null ? "" : s.lose[x.id])}"></td></tr>`).join("")}</table></div>` : ""}`;
  }
  function barrageResult(a) {
    if (shelled() || a.r.aim) return shellResult(a); const { r, cost } = a;
    const o = r.odds, t = r.trucks;
    return `<h2>Barrage</h2>${big([["Raw", f(r.raw)], ["Points", f(r.points)], ["Column", E.barrageLabel(r.col)], ["CP", f(cost)]])}
      ${r.col < 0 ? `<p>${r.raw ? "Too weak to have any effect." : "Enter the guns that fire."}</p>` : `<table><tr><th>Against ${{ infantry: "infantry", armor: "armor", gun: "guns" }[r.cls]}</th><th class="n">Chance</th></tr><tr><td>No effect</td><td class="n">${pct(o.none / 36)}</td></tr>${r.cls === "gun" ? "" : `<tr><td>Pinned, with or without loss</td><td class="n">${pct(o.pin / 36)}</td></tr>`}${[1, 2].map((n) => (o.toe[n] ? `<tr><td>${n} TOE lost</td><td class="n">${pct(o.toe[n] / 36)}</td></tr>` : "")).join("")}<tr><td>Average loss</td><td class="n">${f(o.expected)}</td></tr><tr><td>Trucks with the target: average loss</td><td class="n">${f(t.odds.expected)}</td></tr></table>`}
      ${r.shift ? `<p class="small">Shifted ${-r.shift} left for cover.${cite("12.34")}</p>` : ""}${s.dir === "out" ? more(r.next, "column") : ""}
      <h3>Roll</h3><div class="row">${dice("roll", "Two dice")}${dice("truckRoll", "Trucks, if any")}</div>
      ${r.result ? `<p><b>${r.result.toe ? `${r.result.toe} TOE lost${r.result.pin ? " and pinned" : ""}` : r.result.pin ? "Pinned" : "No effect"}.</b>${t.result ? ` Trucks lost: ${t.result.toe}.` : ""}</p>` : ""}`;
  }
  function armorResult({ r, cost }) {
    return `<h2>Anti-armor fire</h2><p class="soft small">Both sides fire at the same time. Record your own fire first, then the losses you take.</p>${big([["Raw", f(r.raw)], ["Points", f(r.points)], ["Column", r.col < 0 ? "none" : r.col === 16 ? "16+" : r.col], ["CP", f(cost)]])}
      ${r.col < 0 ? `<p>Enter what fires.</p>` : `<table><tr><th>Damage Points</th><th class="n"></th></tr><tr><td>Average</td><td class="n">${f(r.mean)}</td></tr><tr><td>Worst to best roll</td><td class="n">${r.low} to ${r.high}</td></tr></table><p class="small">The owner removes armor whose Armor Protection adds up to at least this.${cite("14.4")}${r.phasing ? " The phasing player reads one row higher up the table; that is included." : ""}</p>`}
      ${r.shift ? `<p class="small">Shifted ${-r.shift} left for terrain and cover. Slope and ridge shifts need every attacker to cross them.${cite("14.33")}</p>` : ""}${s.dir === "out" ? more(r.next, "column") : ""}
      ${s.dir === "out" ? tellMore() : ""}${s.dir === "out" ? `<p class="soft small">If the target hex has no armor at all, up to half of these points, rounded down, may join the Close Assault.${cite("14.23")}</p>` : ""}
      <h3>Roll</h3><div class="row">${dice("roll", "Two dice")}</div>${r.result != null ? `<p><b>${r.result} Damage Point${r.result === 1 ? "" : "s"}.</b></p>` : ""}`;
  }
  function assaultResult({ r, cost }) {
    const C = E.assaultColumns, o = r.odds, c = r.col, sign = (n) => (n > 0 ? `+${f(n)}` : f(n)), show = Math.max(0, Math.min(C.length - 1, c.at));
    const mor = (l) => l.map(([m, p]) => `${m === "s" ? "surrender" : sign(m)}${l.length > 1 ? ` ${pct(p)}` : ""}`).join(", "), from = Math.max(0, Math.min(C.length - 5, r.likely - 2));
    const side = (t, x, att) => (x ? `<tr><td>${t}</td><td class="n">${f(x.pct)}%</td><td class="n">${f(x.lost)} of ${f(x.base)}</td><td class="small">${[att && x.engaged ? "Engaged" : "", x.retreat ? `Retreat ${x.retreat} hex${x.retreat > 1 ? "es" : ""}` : "", x.captured ? `Captured${x.prisoners != null ? `: ${f(x.prisoners)}` : ", roll one die"}` : ""].filter(Boolean).join(". ")}</td></tr>` : ""), reach = r.mine.length ? E.reach(game(), s, r) : [];
    if (r.left) return `<h2>Close Assault</h2><p>Enter what defends to see the odds. With nobody committed, the hex is given up without a roll.</p>`;
    if (!r.me.raw && !r.them.raw && !r.noDef) return `<h2>Close Assault</h2><p class="empty">Enter what both sides commit to see the odds.</p>`;
    return `<h2>Close Assault${r.probe ? ", as a Probe" : ""}</h2>${big([["Attacker", f((r.att ? c.a : c.d) && c.a.act)], ["Defender", f(c.d.act)], ["Column", r.final != null ? C[r.final].label : C[show].label], ["CP", f(cost)]])}
      <p class="small">${f(r.att ? r.me.raw : r.them.raw)} Raw against ${f(r.att ? r.them.raw : r.me.raw)}${c.small ? ", used as they are because both are under 10" : ""}. Difference ${sign(c.basic)}${r.final == null ? ". The column shown is before morale" : ""}.</p>${tellMore()}
      <table>${c.a.cut || c.d.cut ? `<tr><td>Tanks without infantry${cite("15.4")}</td><td class="n">${c.a.cut ? `attacker \u2212${c.a.cut}` : ""} ${c.d.cut ? `defender \u2212${c.d.cut}` : ""}</td></tr>` : ""}${c.shifts.map((x) => `<tr><td>${esc(x.why)}${cite(x.cite)}</td><td class="n">${sign(x.n)}</td></tr>`).join("")}<tr><td>Morale: ours ${mor(r.myOdds)}<br>theirs ${mor(r.foeOdds)}${cite("15.6")}</td><td class="n">${r.final != null ? sign((r.att ? 1 : -1) * (r.myOdds[0][0] - r.foeOdds[0][0])) : ""}</td></tr></table>
      <div class="row" style="margin-top:.5rem">${sel("mySize", "Our largest unit", [["", `Worked out: ${(SIZES.find((x) => x[0] === Math.max(0, r.size.sp)) || SIZES[3])[1]}`], ...SIZES])}${num("myMorale", "Our Basic Morale", 'min="-3" max="3"', f(r.basicMe))}${num("myCoh", "Our Cohesion", 'min="-30" max="10"', f(r.cohMe))}</div>
      <div class="chips">${game().side === "ax" ? check(at("rommel"), E.rommelIn(game(), s), "Rommel is with us") : ""}${r.att ? tick("probe", "Play it as a Probe") : tick("probe", "The enemy is probing")}</div>${r.att ? `<div class="row">${num("elsewhere", "TOE of these units in other assaults", 'min="0"')}<span class="soft small">Under half of their TOE in all assaults this segment makes each a Probe.${cite("15.25")}</span></div>` : ""}
      <p class="soft small">${r.leads.length ? `Morale and Cohesion come from ${esc(r.leads.map((u) => u.name).join(", "))}${r.leads.length > 1 ? ", averaged" : ""}, after paying the CP.` : ""}</p>
      <h3>Odds${r.columns.length > 1 ? ", over all morale rolls" : ""}</h3><table><tr><td>Defender retreats</td><td class="n">${pct(o.retreat)}</td></tr><tr><td>Attacker Engaged</td><td class="n">${r.probe ? "not in a Probe" : pct(o.engaged)}</td></tr><tr><td>Attacker's average loss</td><td class="n">${f(o.lossA)}%</td></tr><tr><td>Defender's average loss</td><td class="n">${f(o.lossD)}%</td></tr>${r.yieldA ? `<tr><td>Attacker surrenders</td><td class="n">${pct(r.yieldA)}</td></tr>` : ""}${r.yieldD ? `<tr><td>Defender surrenders</td><td class="n">${pct(r.yieldD)}</td></tr>` : ""}</table>
      <details data-keep="columns" style="margin-top:.6rem"${h.isOpen("columns")}><summary>Neighbouring columns</summary><table><tr><th>Column</th><th class="n">Chance</th><th class="n">Retreat</th><th class="n">Att. loss</th><th class="n">Def. loss</th></tr>${C.slice(from, from + 5).map((x, j) => { const i = from + j, q = E.columnOdds(i, { ...E.defaultRulings(), ...game().rulings }), hit = r.columns.find((y) => y.i === i); return `<tr${i === r.likely ? ' class="on"' : ""}><td>${x.label}</td><td class="n">${hit ? pct(hit.p) : ""}</td><td class="n">${pct(q.retreat)}</td><td class="n">${f(q.lossA)}%</td><td class="n">${f(q.lossD)}%</td></tr>`; }).join("")}</table></details>
      ${reach.length ? `<p class="small">More of ours in the fight: ${reach.map((x) => `${f(x.extra)} Raw for ${x.k} column${x.k > 1 ? "s" : ""}`).join(", ")}.</p>` : ""}
      <h3>Roll</h3><div class="row">${dice("myMoraleRoll", "Our morale")}${dice("foeMoraleRoll", "Their morale")}</div><div class="row" style="margin-top:.3rem">${dice("rollA", "Attacker")}${dice("rollD", "Defender")}</div>
      ${r.final == null ? `<p class="soft small">${r.myOdds[0][0] === "s" && r.myOdds.length === 1 ? "Our side surrenders." : r.foeOdds[0][0] === "s" && r.foeOdds.length === 1 ? "The enemy surrenders." : "Enter both morale rolls to settle the column."}</p>` : r.A || r.D ? `<table><tr><th></th><th class="n">Loss</th><th class="n">Raw points</th><th></th></tr>${side("Attacker", r.A, true)}${side("Defender", r.D)}</table>${(r.A && r.A.captured) || (r.D && r.D.captured) ? `<div class="row">${sel("capDie", "Captured: one die", D6)}</div>${(r.att ? r.D : r.A) && (r.att ? r.D : r.A).captured ? `<div class="row" style="margin-top:.3rem">${num("gotMen", "Infantry TOE we captured", 'min="0"')}<label class="f">Hold them at<input class="hex" maxlength="6" ${at("gotHex")} value="${esc(s.gotHex)}"></label></div><p class="soft small">Up to three hexes from the fight. Captured guns, trucks and tanks: add them to a unit on the Forces page.${cite("28.12, 15.86")}</p>` : ""}${(r.att ? r.A : r.D) && (r.att ? r.A : r.D).captured ? `<div class="row" style="margin-top:.3rem">${num("tookTanks", "Of our lost tanks, captured", 'min="0"')}<span class="soft small">These leave no Destroyed Tank Marker.${cite("15.86")}</span></div>` : ""}` : ""}${r.D && r.D.retreat ? `<div class="row" style="margin-top:.3rem">${num("stay", "Hexes not retreated", `min="0" max="${r.D.retreat}"`)}<span class="soft small">Each adds 10% to the defender's loss.</span></div>` : ""}${r.overrun ? `<p class="small">An Overrun: everything in the hex counts for losses.${cite("15.77")}</p>` : ""}` : ""}`;
  }

  /** Losses typed for one shelling do not fit the next result. */
  const fresh = () => { if (shelled()) s.lose = {}; };
  const roll = () => 10 * (1 + Math.floor(Math.random() * 6)) + 1 + Math.floor(Math.random() * 6);
  const used = () => { s.lose = {}; for (const k of ["roll", "truckRoll", "rollA", "rollD", "myMoraleRoll", "foeMoraleRoll", "capDie", "gotMen", "gotHex", "tookTanks"]) s[k] = ""; s.elsewhere = ""; s.rommel = null; s.stay = 0; s.won = false; s.after = ""; };
  return {
    tab,
    show(kind) { sync(game()); if (s.kind !== kind) { s.kind = kind; used(); s.use = {}; } },
    act: {
      "f-kind": (k) => { s.kind = k; used(); s.use = {}; h.render(); }, "f-clear": () => { s = E.newFight(); h.render(); },
      "f-roll": (k) => { s[k] = roll(); fresh(); h.render(); },
      "f-ground": () => { const k = standing(); if (k) { fresh(); if (k.fort != null) { s.fort = k.fort; if (E.placeAt(game(), shelled() ? s.at : Object.keys(s.hexes).find((x) => s.hexes[x])).kind === "city") s.terrain = "major_city"; } if (k.mines) s.mines = true; } h.render(); },
      "f-foe": () => { s.foe.push({ k: E.foeList(game().side === "cw" ? "ax" : "cw").find((x) => x.group === "Infantry").k, toe: 1 }); fresh(); h.render(); }, "f-foe-del": (i) => { s.foe.splice(+i, 1); fresh(); h.render(); },
      "f-all": () => { for (const x of E.ours(game(), s)) if (x.rate && !x.idle && !x.pin) s.use[x.id] = x.g.toe; h.render(); }, "f-none": () => { s.use = {}; h.render(); },
      "f-segment": () => { if (!Object.values(game().units).some((u) => u.stage.seg || u.stage.pin || u.stage.segBy)) return toast("Nothing has fought in this Combat Segment yet."); edit("New Combat Segment", (n) => E.newSegment(n), ["Pins end. Fighting costs CP again."]); used(); s.use = {}; },
      "f-do": () => { try { const a = job(game()), bad = broken(a); if (bad && bad !== seen) { h.render(); return toast(a.issues.find((i) => i.level === "illegal").text); } const next = E.enact(game(), a); used(); s.ships = {}; setGame(next); toast("Recorded. Undo takes it back."); } catch (e) { toast(e.message); } },
    },
    change(el) {
      const d = el.dataset;
      if (d.fside) { s.sides = el.checked ? [...s.sides, d.fside] : s.sides.filter((x) => x !== d.fside); later(); return true; }
      if (!d.ff) return false;
      const dot = d.ff.indexOf("."), box = dot < 0 ? s : s[d.ff.slice(0, dot)], rest = d.ff.slice(dot + 1), limit = (n) => Math.max(el.min === "" ? -Infinity : +el.min, Math.min(el.max === "" ? Infinity : +el.max, Math.round(n) || 0));
      const v = el.type === "checkbox" ? el.checked : el.type === "number" ? (el.value === "" ? "" : d.ff === "guns" ? Math.max(0, Math.round(2 * +el.value) / 2) : limit(+el.value)) : ["fort", "foeSize"].includes(d.ff) ? +el.value : el.value;
      if (d.ff.startsWith("foe.")) { const [i, k] = rest.split("."); s.foe[+i][k] = v; fresh(); } else box[dot < 0 ? d.ff : rest] = v;
      if (d.ff === "at") s.at = E.normHex(v); if (["dir", "target", "hitOn"].includes(d.ff)) used(); if (d.ff === "dir") s.at = ""; if (["dir", "hitOn", "at"].includes(d.ff)) s.boat = false; if (shelled() && ["at", "boat", "roll", "terrain", "fort", "extra", "guns", "full"].includes(d.ff)) s.lose = {};
      if (d.ff === "foeHex") s.foeHex = E.normHex(v); if (["foeHex", "at", "role", "dir"].includes(d.ff) || d.ff.startsWith("hexes.")) fromMap();
      if (d.ff === "terrain") { if (v === "major_city" && s.fort < 2) s.fort = 2; }
      if (d.ff === "role") { s.probe = false; used(); s.use = {}; }
      later(); return true;
    },
  };
};
