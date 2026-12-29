/* The Patrols tab: send a patrol, answer the enemy's, and keep what is known. Arithmetic is in patrol.js. */
window.CNAPatrolUI = function (h) {
  "use strict";
  const E = window.CNA, REF = E.REF, f = E.fmt, { esc, opts, cite, check, place, toast, setGame } = h, game = () => h.game();
  const LEVEL = { stop: "Needed", illegal: "Not allowed", cost: "Limit", note: "Note", unknown: "Check" }, pct = (x) => (x > 0 && x < 0.005 ? "<1%" : `${Math.round(100 * x)}%`);
  const row = () => ({ name: "", type: "infantry", mot: false, toe: "" }), dice = () => ({ dieS: "", dieR: "", dieO: "", lose: {}, seen: [], hold: "", men: true, skip: {}, tell: {}, hit: "" });
  const fresh = () => ({ who: "out", out: { hex: "", use: {}, bare: false, shelled: false, ...dice() }, in: { hex: "", points: 1, recce: false, shelled: false, ...dice() }, by: { hex: "", ...row() }, dummy: { hex: "", name: "" } });
  let s = fresh(), last = "", seen = {}; const raids = window.CNARaidUI ? window.CNARaidUI(h) : null;
  const at = (p) => `data-vf="${esc(p)}" data-k="v${esc(p)}"`, val = (p) => p.split(".").reduce((o, k) => (o == null ? o : o[k]), s);
  const sel = (p, label, list) => `<label class="f">${label}<select ${at(p)}>${opts(list, val(p))}</select></label>`, tick = (p, label) => check(at(p), val(p), label), hexBox = (p, label, ph = "") => `<label class="f">${label}<input class="hex" maxlength="6" ${at(p)} placeholder="${esc(ph)}" value="${esc(val(p))}"></label>`;
  const num = (p, label, o = "") => `<label class="f">${label}<input type="number" min="0" ${at(p)} ${o} value="${esc(val(p) == null ? "" : val(p))}"></label>`, name = (p, label) => `<label class="f">${label}<input list="foes" maxlength="60" ${at(p)} value="${esc(val(p))}"></label>`;
  const die = (p, label) => `<div class="row"><label class="f">${label}<select ${at(p)}>${opts([["", "Not rolled"], ...[1, 2, 3, 4, 5, 6].map((d) => [d, d])], val(p))}</select></label><button data-act="v-roll" data-id="${p}" data-k="vr${p}" aria-label="Roll: ${esc(label)}">Roll</button></div>`;
  const broken = (a) => a.issues.filter((i) => i.level === "illegal").map((i) => i.text).join("|"), say = (list) => (list.length ? `<ul class="issues">${list.map((i) => `<li class="${i.level === "stop" ? "unknown" : i.level}"><b>${LEVEL[i.level]}</b>${esc(i.text)}${cite(i.cite)}</li>`).join("")}</ul>` : "");
  function sync(g) { const k = `${g.id} ${g.gt}/${g.ops}`; if (k === last) return; if (last.split(" ")[0] !== g.id) s = fresh(); else { Object.assign(s.out, { use: {}, bare: false, shelled: false }, dice()); Object.assign(s.in, { shelled: false }, dice()); } last = k; seen = {}; }

  const jobs = { out: () => E.sendPatrol(game(), s.out), in: () => E.facePatrol(game(), s.in), by: () => E.noteEnemy(game(), s.by), dummy: () => E.placeDummy(game(), s.dummy) };
  function doing(key, label) {
    const a = jobs[key](), bad = broken(a), stop = a.issues.some((i) => i.level === "stop"); seen[key] = bad;
    return `${say(a.issues)}${bad && !stop ? `<p class="soft small">The log will say it broke the rules.</p>` : ""}<button class="main" data-act="v-do" data-id="${key}" data-k="vdo${key}"${stop ? " disabled" : ""}>${bad && !stop ? "Do it anyway" : label}</button>`;
  }
  const killed = ([k, c]) => (k + c ? [k ? `${k} killed` : "", c ? `${c} captured` : ""].filter(Boolean).join(" and ") : "Nobody lost");
  const units = (n) => (n === Infinity ? "every unit there" : `${n} unit${n === 1 ? "" : "s"}`);
  const holding = (k, r, whose) => (r.prisoners || (k === "out" ? r.hit && r.hit[1] : r.gone && r.gone[1]) ? `<div class="row">${k === "in" && game().rulings.patrolPow !== "infantry" ? "" : tick(`${k}.men`, `The captured ${whose} point is infantry`)}${r.prisoners ? hexBox(`${k}.hold`, "Prisoners held at", r.hold) : ""}</div>` : "");

  /* ---------- our patrol ---------- */
  function out(g) {
    const hex = E.normHex(s.out.hex), ok = E.validHex(hex), list = E.scouts(g).filter((x) => !ok || s.out.use[x.id] || E.hexDist(x.hex, hex) == null || E.hexDist(x.hex, hex) <= 5), a = jobs.out(), r = a.r, sent = E.sentNow(g); let was = "";
    const rows = list.map((x) => { const d = ok ? E.hexDist(x.hex, hex) : null, head = x.hex === was ? "" : `<tr><th colspan="3">${esc(x.hex)} <span class="soft">${[esc(place(x.hex)), d != null ? `${f(d)} hex${d === 1 ? "" : "es"} away` : "", sent.from[x.hex] ? `sent ${f(sent.from[x.hex])} this stage` : ""].filter(Boolean).join(", ")}</span></th></tr>`; was = x.hex; return `${head}<tr><td>${esc(x.u.name)} <span class="soft small">${esc(x.name)}</span></td><td class="n">${f(x.g.toe)}</td><td class="n"><input type="number" min="0" max="2" ${at(`out.use.${x.id}`)} data-vid="${x.id}" aria-label="Points from ${esc(x.u.name)}, ${esc(x.name)}" value="${esc(s.out.use[x.id] || "")}"></td></tr>`; }).join("");
    const o = r.odds, one = (n) => E.patrolOdds(n, r.recce, s.out.bare, { ...E.defaultRulings(), ...g.rulings });
    return `<h2>Send a patrol</h2><p class="soft small">In our Patrol Phase. Up to 2 points from a hex and 3 to a hex, at most five hexes away. The way there may not cross terrain the unit cannot enter, or hexes the enemy holds or controls, except those controlled by the unit being patrolled.${cite("16.13-16.22")}</p>
      <div class="row">${hexBox("out.hex", "Enemy hex")}<span>${ok ? esc(place(hex)) : ""}</span></div><div class="chips">${tick("out.bare", "The enemy says there are no combat units")}${tick("out.shelled", "Barraged or bombed this stage")}</div>
      <h3>Who goes</h3>${list.length ? `<table><tr><th>Unit</th><th class="n">TOE</th><th class="n">Points</th></tr>${rows}</table>` : `<p class="empty">${ok ? `No unit that may patrol is within five hexes of ${esc(hex)}.` : "No unit that may patrol is on the map."} Recce, light tanks and motorized infantry may.</p>`}
      ${r.points ? `<div class="big"><div>Points<span class="num">${f(r.points)}</span></div><div>Ammunition<span class="num">${f(r.cost.ammo)}</span></div><div>Fuel<span class="num">${f(r.cost.fuel)}</span></div><div>Lost, average<span class="num">${f(o.lost)}</span></div></div>
      <div class="scroll"><table><tr><th>Chance to learn about</th><th class="n">1 point</th><th class="n">2 points</th><th class="n">3 points</th></tr>${[[1, "1 unit or more"], [2, "2 units or more"], [3, "3 units or more"], ["all", "Every unit"]].map(([k, t]) => `<tr><td>${t}</td>${[1, 2, 3].map((n) => { const q = one(n); return `<td class="n">${n === Math.min(3, r.points) ? "<b>" : ""}${pct(k === "all" ? q.all : q.units[k])}${n === Math.min(3, r.points) ? "</b>" : ""}</td>`; }).join("")}</tr>`).join("")}</table></div>
      <p class="small">${r.recce ? "All Recce: 1 off the survival roll. " : ""}The enemy loses a point on a 5 or 6.${cite("16.33, 16.34")}</p>
      <h3>Dice</h3>${s.out.bare ? "" : die("out.dieS", "Survival")}${r.gone && !s.out.bare ? `<p><b>${killed(r.gone)}.</b></p>` : ""}${r.choose ? `<p class="small">Which points are lost?</p><div class="row">${r.used.map((x) => `<label class="f">${esc(x.u.name)}, ${esc(x.name)}<input type="number" min="0" max="${x.n}" ${at(`out.lose.${x.id}`)} data-vlose="${x.id}" value="${esc(s.out.lose[x.id] || "")}"></label>`).join("")}</div>` : ""}
      ${r.net > 0 ? `${die("out.dieR", "Information")}${r.told != null ? `<p><b>${r.told ? `The enemy tells about ${units(r.told)}.` : "Nothing learned."}</b></p>` : ""}` : ""}${r.told ? reports(r.told) : ""}
      ${r.told != null ? `${die("out.dieO", "Losses in the hex")}${r.hit ? `<p><b>${killed(r.hit)}.</b> ${r.hit[0] + r.hit[1] ? "The enemy chooses which point." : ""}</p>` : ""}` : ""}${holding("out", r, "enemy")}` : ""}${doing("out", "Record the patrol")}`;
  }
  function reports(n) {
    const want = n === Infinity ? Math.max(4, s.out.seen.length) : n; while (s.out.seen.length < want) s.out.seen.push(row()); if (n !== Infinity) s.out.seen.length = want;
    return `<h3>What the enemy tells${cite("16.51")}</h3>${s.out.seen.map((x, i) => `<div class="row">${name(`out.seen.${i}.name`, "Unit")}${sel(`out.seen.${i}.type`, "Type", E.PATROL_TYPES)}${num(`out.seen.${i}.toe`, "TOE told")}${tick(`out.seen.${i}.mot`, "Motorized")}</div>`).join("")}${n === Infinity ? `<button class="link" data-act="v-more" data-k="vmore">One more unit</button>` : ""}<p class="soft small">The true strength is within 2 of the figure told. A tank battalion may be a dummy.</p>`;
  }

  /* ---------- theirs ---------- */
  function facing(g) {
    const spots = [...new Set([...Object.values(g.units).map((u) => E.normHex(E.topOf(g, u).hex)), ...E.recon(g).dummies.map((d) => d.hex)].filter(E.validHex))].sort(), a = jobs.in(), r = a.r;
    return `<h2>The enemy patrols us</h2><p class="soft small">Works out what we must tell and what we lose.</p><div class="row">${sel("in.hex", "Our hex", [["", "Choose"], ...spots.map((x) => [x, `${x} ${place(x)}`])])}${sel("in.points", "Patrol Points", [1, 2, 3].map((n) => [n, n]))}</div><div class="chips">${tick("in.recce", "All from Recce units")}${tick("in.shelled", "They barraged or bombed it this stage")}</div>
      ${s.in.hex ? `${r.bare ? `<p><b>Tell them there are no combat units here.</b> Their patrol makes no survival roll.${cite("16.32")}</p>` : `${die("in.dieS", "Their survival")}${r.gone ? `<p><b>${killed(r.gone)}.</b></p>` : ""}`}${holding("in", r, "enemy")}
      ${r.net > 0 ? `${die("in.dieR", "Their information")}${r.told != null ? `<p><b>${r.told ? `Tell them about ${units(r.told)}.` : "Tell them nothing."}</b></p>` : ""}` : ""}
      ${r.told ? `<table><tr><th>Unit to report</th><th class="n">TOE</th><th class="n">We say</th><th>Ruled out</th></tr>${r.ruled.map((x) => { const on = s.in.tell[x.id] != null, can = r.list.some((y) => y.id === x.id); return `<tr><td>${can ? check(`data-vtell="${x.id}" data-k="vt${x.id}"`, on, esc(x.name)) : esc(x.name)} <span class="soft small">${esc(E.patrolType(x.type).toLowerCase())}${x.mot ? ", motorized" : ""}${can || s.in.skip[x.id] ? "" : ", not battalion size"}</span></td><td class="n">${x.dummy ? "dummy" : f(x.toe)}</td><td class="n">${on && can ? `<input type="number" min="0" ${at(`in.tell.${x.id}`)} aria-label="TOE we report for ${esc(x.name)}" value="${esc(s.in.tell[x.id])}">` : ""}</td><td>${check(`${at(`in.skip.${x.id}`)} aria-label="${esc(x.name)} is ruled out"`, s.in.skip[x.id], "")}</td></tr>`; }).join("")}</table>
      <p class="soft small">We choose the units. Give name, type and whether motorized, and a strength within 2 of the truth. Do not say what types the TOE points are. The enemy may rule out units it already knows.${cite("16.51-16.55")}</p>` : ""}
      ${r.told != null ? `${die("in.dieO", "Our losses")}${r.hit ? `<p><b>${killed(r.hit)}.</b></p>` : ""}${r.from ? (r.from.length > 1 ? sel("in.hit", "The point we lose", [["", "Choose"], ...r.from.map((x) => [x.id, x.text])]) : r.from.length ? `<p class="small">From ${esc(r.from[0].text)}.</p>` : `<p class="small">Nothing here can be lost.</p>`) : ""}` : ""}` : ""}${doing("in", "Record it")}`;
  }

  /* ---------- the record ---------- */
  function known(g) {
    const list = [...E.recon(g).seen].sort((a, b) => a.hex.localeCompare(b.hex) || b.gt - a.gt || b.ops - a.ops);
    return `<section class="panel"><h2>What we know of the enemy</h2>${list.length ? `<div class="scroll"><table><tr><th>Hex</th><th>Unit</th><th class="n">TOE</th><th>Seen</th><th></th></tr>${list.map((x) => `<tr><td>${esc(x.hex)}</td><td>${esc(x.name)} <span class="soft small">${esc(E.patrolType(x.type).toLowerCase())}${x.mot ? ", motorized" : ""}</span></td><td class="n">${x.toe == null ? "?" : `${f(Math.max(0, x.toe - 2))} to ${f(x.toe + 2)}`}</td><td class="small">GT ${x.gt}/${x.ops}</td><td><button class="link danger" data-act="v-forget" data-id="${x.id}" aria-label="Remove ${esc(x.name)}">Remove</button></td></tr>`).join("")}</table></div><p class="soft small">A new report of a unit from the unit lists replaces the old one. Remove others yourself when they are out of date.</p>` : `<p class="empty">Nothing yet. Reports from patrols are kept here.</p>`}
      <details data-keep="vby"${h.isOpen("vby")}><summary>Write down a unit seen another way</summary><div class="row" style="margin-top:.5rem">${hexBox("by.hex", "Hex")}${name("by.name", "Unit")}${sel("by.type", "Type", E.PATROL_TYPES)}${num("by.toe", "TOE, if known")}${tick("by.mot", "Motorized")}</div>${doing("by", "Write it down")}</details></section>`;
  }
  function dummies(g) {
    const list = E.recon(g).dummies;
    return `<section class="panel"><h2>Dummy Tanks</h2><p class="soft small">They look like a tank battalion to patrols. Barrage and air attacks treat them as armor. They cannot move, and are lost if the hex is assaulted, or fired on by anti-armor when it has no real armor left. Place them in the Construction Segment. Ten stores each, three at a time.${cite("16.4, 3.22")}</p>
      ${list.length ? `<table>${list.map((d) => `<tr><td>${esc(d.hex)}</td><td>${esc(d.name)}</td><td><button class="link danger" data-act="v-drop" data-id="${d.id}" aria-label="Remove ${esc(d.name)}">Remove</button></td></tr>`).join("")}</table>` : ""}
      <div class="row" style="margin-top:.5rem">${hexBox("dummy.hex", "Hex")}<label class="f">Pass it off as<input maxlength="60" ${at("dummy.name")} placeholder="Dummy Tank Battalion" value="${esc(s.dummy.name)}"></label></div>${s.dummy.hex ? doing("dummy", "Place them") : ""}</section>`;
  }
  let foes = null, foesFor = "";
  function tab() {
    const g = game(); sync(g); if (foesFor !== g.side) { foesFor = g.side; foes = `<datalist id="foes">${Object.values(REF.units).filter((u) => u.side !== g.side).map((u) => `<option value="${esc(u.name)}">`).join("")}</datalist>`; }
    return `${foes}<div class="row views">${[["out", "We patrol"], ["in", "The enemy patrols us"], ["raid", "Raiders and commandos"]].map(([k, t]) => `<button data-act="v-who" data-id="${k}" data-k="vw${k}" aria-pressed="${s.who === k}">${t}</button>`).join("")}</div>${s.who === "raid" ? raids.tab() : `<div class="cols two"><section class="panel">${s.who === "out" ? out(g) : facing(g)}</section><div class="stackcol">${known(g)}${dummies(g)}</div></div>`}`;
  }

  const safe = (fn) => (x) => { try { fn(x); } catch (e) { toast(e.message); } };
  return {
    tab,
    act: {
      ...(raids ? raids.act : {}),
      "v-who": (k) => { s.who = k; h.render(); }, "v-more": () => { s.out.seen.push(row()); h.render(); },
      "v-roll": (p) => { const [k, d] = p.split("."); s[k][d] = 1 + Math.floor(Math.random() * 6); h.render(); },
      "v-do": safe((k) => { const a = jobs[k](), bad = broken(a); if (bad && bad !== seen[k]) { h.render(); return toast(a.issues.find((i) => i.level === "illegal").text); } const next = E.enact(game(), a); s[k] = k === "in" ? { ...fresh().in, hex: s.in.hex } : fresh()[k]; setGame(next); toast("Recorded. Undo takes it back."); }),
      "v-forget": safe((id) => setGame(E.enact(game(), E.forgetEnemy(game(), id)))), "v-drop": safe((id) => setGame(E.enact(game(), E.dropDummy(game(), id)))),
    },
    change(el) {
      const d = el.dataset, g = game(); if (raids && raids.change(el)) return true;
      if (d.vtell) { if (el.checked) { const x = E.mayTell(g, s.in.hex, s.in.skip).ruled.find((y) => y.id === d.vtell); s.in.tell[d.vtell] = x && x.toe != null ? x.toe : 6; } else delete s.in.tell[d.vtell]; h.later(); return true; }
      if (!d.vf) return false;
      const v = el.type === "checkbox" ? el.checked : el.type === "number" ? (el.value === "" ? "" : Math.max(0, +el.value || 0)) : /\.die.$|\.points$/.test(d.vf) ? (el.value === "" ? "" : +el.value) : el.value;
      if (d.vid) { s.out.use[d.vid] = v; h.later(); return true; } if (d.vlose) { s.out.lose[d.vlose] = v; h.later(); return true; }
      const keys = d.vf.split("."), box = keys.slice(0, -1).reduce((o, k) => o[k], s), key = keys[keys.length - 1]; box[key] = v;
      if (key === "name" && box.type) { const x = E.enemyNamed(g, v); if (x) Object.assign(box, x); }
      if (d.vf === "in.hex") Object.assign(s.in, dice()); if (keys[1] === "skip" && v) delete s.in.tell[key];
      h.later(); return true;
    },
  };
};
