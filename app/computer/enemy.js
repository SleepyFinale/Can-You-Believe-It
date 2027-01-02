/* What the computer player knows of the enemy at a real table: the counters the player entered (game.recon.seen), and nothing else.
 * Reads pasted lists of counters, and makes the stand-in for the enemy's book that strong.js plans with. */
(function (P) {
  "use strict";
  const E = window.CNA, { REF, sum, normHex, validHex } = E, U = REF.units, HEX = /\b([A-E])[\s-]?(\d{4})\b/gi;
  const flat = (t) => String(t || "").toLowerCase().replace(/[^a-z0-9]/g, ""), here = (r, g) => !Array.isArray(r.arr) || r.arr[0] < g.gt || (r.arr[0] === g.gt && r.arr[1] <= g.ops);
  const NAT = { BR: ["British"], IN: ["Indian"], AU: ["Australian"], NZ: ["New Zealand"], SA: ["South African"], CW: [], IT: ["Italian"], GE: ["German"] };

  /* ---------- pasted lists ---------- */
  const sheets = {};
  const listOf = (side) => (sheets[side] = sheets[side] || Object.entries(U).filter(([, r]) => r.side === side).map(([k, r]) => { const ups = []; for (let p = r.parent; p && U[p] && !ups.includes(p); p = U[p].parent) ups.push(p); return { k, r, name: flat(r.name), ctr: flat(r.ctr), ups: ups.map((p) => flat(U[p].ctr)).filter(Boolean) }; }));
  /** Units a counter may be, best reading first: its long name, its label with that of its parent, its label alone. */
  function match(game, text) {
    const side = P.other(game.side), all = listOf(side);
    const read = (t) => { const q = flat(t); if (!q) return []; for (const test of [(x) => x.name === q, (x) => x.ctr && x.ups.some((p) => x.ctr + p === q), (x) => x.ctr === q, (x) => q.length >= 4 && x.name.startsWith(q)]) { const l = all.filter(test); if (l.length) return l; } return []; };
    let list = read(text); const m = /^\s*([A-Z]{2})\s+(.+)$/.exec(text);
    if (!list.length && m && NAT[m[1]]) list = read(m[2]).filter((x) => !NAT[m[1]].length || NAT[m[1]].includes(x.r.nat));
    const come = list.filter((x) => here(x.r, game)); return (come.length ? come : list).map((x) => x.k);
  }
  /** Hexes where our own counters with this text stand. */
  const ours = (game, text) => { const q = flat(text); return !q ? [] : Object.values(game.units).filter((u) => flat(u.name) === q || (U[u.ref] && flat(U[u.ref].ctr) === q)).map((u) => normHex(E.topOf(game, u).hex)); };
  /** Lines of text to counters: [{ text, name, hex, refs, toe, why }]. It takes lines such as "C4321 II/62", a chat line "* II/62 moves C4321 → C4120 *", and an indented inventory with the hex above its counters. */
  function read(game, text) {
    const out = []; let over = "", deep = -1;
    for (const line of String(text || "").split(/\r?\n/)) {
      if (!line.trim()) continue; const pad = line.length - line.trimStart().length, hexes = [...line.matchAll(HEX)].map((m) => E.map.onSheet(normHex(m[1] + m[2]))); let t = line.replace(/^\s*[*\-\u2022]+\s*/, "").replace(/\s*\*+\s*$/, "").trim(), toe = null;
      if (pad <= deep && !hexes.length) { over = ""; deep = -1; }
      t = t.replace(/^(\[\d{1,2}:\d\d(:\d\d)?\]\s*|<[^>]*>\s*[-:]?\s*|[*]\s*)+/, ""); const moved = /^(.*?)\s+(?:moves?|moved|created|goes|to)\b/i.exec(t), last = moved ? Math.max(...["\u2192", "->", "=>", " to "].map((x) => t.lastIndexOf(x))) : -1, off = last >= 0 && hexes.length > 0 && !t.slice(last).match(HEX), hex = off ? "" : hexes[hexes.length - 1] || over; t = moved && hexes.length ? moved[1] : t.replace(HEX, " ");
      t = t.replace(/\.svg$/i, "").replace(/[,;:]?\s*\(?(\d+(?:\.\d+)?)\s*TOE\b\)?/i, (_, n) => { toe = +n; return ""; }).replace(/^\s*\(\d+\)\s*/, "").replace(/\s*(\(x\s*\d+\)|x\d+)\s*$/i, "").replace(/^[\s:,;=>\u2192]+|[\s:,;=>\u2192]+$/g, "");
      if (hexes.length && !flat(t)) { over = hex; deep = pad; continue; }
      const digits = !off && !hex && /\b\d{4}\b/.test(line), bare = t.replace(/\b\d{4}\b/, " ").replace(/^[\s:,;]+|[\s:,;]+$/g, ""), from = moved && hexes.length > (off ? 0 : 1) ? hexes[0] : ""; if (digits && match(game, bare).length) t = bare;
      for (const name of (match(game, t).length ? [t] : t.split(/[,;]\s+/)).filter((x) => flat(x))) { const own = ours(game, name); out.push({ text: line.trim(), name: name.slice(0, 80), hex, toe, own: own.length > 0, from, gone: off, skip: own.includes(off ? from : hex), refs: match(game, name), why: off ? "It left the map, so it is taken off the list." : own.includes(hex) ? "This is our own counter." : digits ? "Add the letter of the map section to the hex." : !hex ? "No hex." : !validHex(hex) || !E.map.land(hex) ? `${hex} is not a land hex.` : "" }); }
    }
    return out;
  }
  /** The enemy's counters on the map of a VASSAL game: { rows for enter(), strange: [{ label, hex }] with no printed unit, twice: names in two hexes, ours: our counters on the map }. Only what lies on the map sections counts, as anybody at the table can see it. His organization charts, and what is written on his markers, are left alone (3.62). */
  function board(game, pieces) {
    const V = window.CNA_VASSAL, NAME = { cw: ["BR", "IN", "AU", "NZ", "SA", "AL"], ax: ["IT", "GE"] }[P.other(game.side)], rows = new Map(), strange = [], twice = new Set(), dumps = new Set(); let mine = 0;
    for (const p of pieces) {
      if (!p.board || !validHex(p.hex) || !E.map.land(p.hex)) continue; const ref = V.counters[p.label], hex = E.map.onSheet(normHex(p.hex));
      if (ref) { if (U[ref].side === game.side) { mine++; continue; } if (rows.has(ref) && rows.get(ref).hex !== hex) twice.add(U[ref].name); rows.set(ref, { hex, ref }); continue; }
      if (!NAME.includes(p.label.slice(0, 2)) || p.label[2] !== " " || E.vassalMarker(p.label)) { if (/^(AL|IT|GE) mSupply Dump$/.test(p.label) && NAME.includes(p.label.slice(0, 2))) dumps.add(hex); continue; } const name = p.label.slice(3).trim(); strange.push({ label: name, hex }); rows.set(`${name}|${strange.length}`, { hex, name, type: /^GE/.test(p.label) ? "mech" : "infantry", mot: /^GE/.test(p.label) });
    }
    return { rows: [...rows.values()], strange, twice: [...twice], dumps: [...dumps].sort(), mine };
  }
  /** Take over what the board shows, as the whole list. */
  function look(game, pieces) { const x = board(game, pieces), a = enter(game, x.rows, true, x.dumps); return { ...x, a: { ...a, title: `Computer: read the enemy's counters from VASSAL, ${x.rows.length}` } }; }
  /** Whether the list says already what the board shows. */
  const upToDate = (game, rows, dumps) => { if (dumps && String(dumps) !== String(E.recon(game).dumps || [])) return false; const seen = E.recon(game).seen, key = (hex, r, name) => `${E.map.onSheet(normHex(hex))} ${r || flat(name)}`, a = rows.map((x) => key(x.hex, x.ref, x.name)).sort(), b = seen.map((x) => key(x.hex, refOf(game, x), x.name)).sort(); return a.length === b.length && a.every((k, i) => k === b[i]) && seen.every((x) => x.gt === game.gt && x.ops === game.ops); };
  const longName = (k) => { const r = U[k], up = r.parent && U[r.parent]; return `${r.name}${up && !r.name.includes(up.name) ? `, ${up.name}` : ""}`; };
  const typeOf = (k) => { const u = E.makeUnit(k, "x"), foot = ["foot", "camel"].includes(u.mob); return { type: u.hq ? "hq" : u.cls === "infantry" && !foot ? "mech" : E.PATROL_TYPES.some((t) => t[0] === u.cls) ? u.cls : "other", mot: !foot }; };
  /** Put counters on the enemy's list. Each: { hex, ref } or { hex, name, type }, with toe if it is known. `whole`: the list is complete, so everything else goes. `dumps`: hexes with a dump marker of his, real or dummy. */
  function enter(game, rows, whole, dumps) {
    const [issues, add] = E.issueList(), list = rows.map((x) => ({ ...x, hex: E.map.onSheet(normHex(x.hex)) })); if (!list.length && !whole) add("stop", "There is no counter to enter.");
    for (const x of list.filter((y) => !y.gone)) { if (!validHex(x.hex) || !E.map.land(x.hex)) add("stop", `${x.name || "A counter"}: ${x.hex || "no hex"} is not a land hex.`); if (x.ref ? !U[x.ref] || U[x.ref].side === game.side : !String(x.name || "").trim()) add("stop", "A counter has no name."); }
    return E.action(game, whole ? `The enemy's counters: ${list.length}` : `Enemy counters entered: ${list.length}`, issues, (n, lines) => {
      const r = (n.recon = E.recon(n)), old = r.seen; if (whole) r.seen = []; if (dumps) r.dumps = dumps;
      for (const x of list) {
        const name = x.ref ? U[x.ref].name : String(x.name).trim().slice(0, 80), all = [...new Set([...old, ...r.seen])], alike = all.filter((y) => (x.ref ? refOf(n, y) === x.ref : !refOf(n, y) && flat(y.name) === flat(name) && (x.gone || y.type === (x.type || "infantry")))), at = alike.filter((y) => x.from && E.map.onSheet(normHex(y.hex)) === x.from), same = !x.ref && at.length ? at.slice(-1) : alike, was = x.ref || same.length === 1 ? same[same.length - 1] : null, blank = x.toe === "" || x.toe == null;      // strengths we know stay known
        if (was) r.seen = r.seen.filter((y) => !same.includes(y)); if (x.gone) { lines.push(`${x.ref ? longName(x.ref) : name}: ${was ? "taken off the list" : "was not on the list"}`); continue; }
        r.seen.push({ id: ++n.seq, hex: x.hex, name, ...(x.ref ? { ref: x.ref, ...typeOf(x.ref) } : { type: x.type || "infantry", mot: !!x.mot }), toe: !blank ? Math.max(0, Number(x.toe)) : was ? was.toe : null, gt: n.gt, ops: n.ops }); lines.push(`${x.hex}: ${x.ref ? longName(x.ref) : name}`);
      }
    });
  }

  /* ---------- the stand-in for his book ---------- */
  const single = {}; for (const [k, r] of Object.entries(U)) { const q = `${r.side}|${r.name.toLowerCase()}`; single[q] = single[q] === undefined ? k : null; }
  /** The printed unit behind a report, or "". */
  const refOf = (game, x) => (x.ref && U[x.ref] && U[x.ref].side !== game.side ? x.ref : single[`${P.other(game.side)}|${x.name.trim().toLowerCase()}`] || "");
  const PLAIN = { tank: 6, infantry: 7, mech: 7, recce: 4, artillery: 5, anti_tank: 4, anti_air: 4, engineer: 3, hq: 10, other: 3 };
  /** A counter nobody could name fights like a common unit of its type. */
  function plain(game, x, id) {
    const side = P.other(game.side), cls = { mech: "infantry", hq: "infantry", other: "infantry", engineer: "infantry" }[x.type] || x.type, l = Object.entries(U).filter(([, r]) => r.side === side && !r.hq && !r.gap && r.code && REF.codes[r.code].cls === cls && (r.groups || []).some((g) => g.toe > 0) && here(r, game)), k = (l.find(([, r]) => r.nat !== "Italian") || l[0] || Object.entries(U).find(([, r]) => r.side === side && !r.hq && (r.groups || []).length))[0];
    const u = E.makeUnit(k, id); u.ref = ""; u.name = x.name; const all = E.toeOf(u) || 1, want = x.toe == null ? PLAIN[x.type] || 3 : x.toe; u.groups = u.groups.map((g) => ({ ...g, toe: g.toe * want / all })); return u;
  }
  /** What the computer plans with in place of the enemy's own game: { game, know }. Strengths are those printed, or what the player entered; supplies are taken to be there. `met`: units seen on their own before, which are no longer under their headquarters. */
  function standIn(game, met = []) {
    const o = P.other(game.side); let g = E.newGame({ id: "enemy", name: "What we know of the enemy", side: o, gt: game.gt, ops: game.ops }); Object.assign(g, { scenario: game.scenario, weather: E.clone(game.weather), rulings: { ...g.rulings, ...game.rulings } }); g.works = { hexes: {}, jobs: [] };
    for (const [h, w] of Object.entries((game.works || {}).hexes || {})) if (w.mine === "enemy") g.works.hexes[h] = { mine: "real" };
    const last = new Map(), seen = E.recon(game).seen.filter((x) => { const h = E.map.onSheet(normHex(x.hex)); return validHex(h) && E.map.land(h) && x.toe !== 0; }); for (const x of seen) { const r = refOf(game, x); if (r) last.set(r, x.id); }
    const rows = seen.filter((x) => { const r = refOf(game, x); return !r || last.get(r) === x.id; }), refs = new Set(last.keys()), gone = new Set(met.filter((r) => !refs.has(r)));
    for (const x of rows) {
      const ref = refOf(game, x), id = `e${x.id}`, u = ref ? E.makeUnit(ref, id) : plain(game, x, id); u.hex = E.map.onSheet(normHex(x.hex)); g.units[id] = u;
      if (ref && U[ref].hq) for (const k of P.strong.under(ref, refs)) if (!gone.has(k) && here(U[k], game)) { refs.add(k); const m = E.makeUnit(k, `${id}.${Object.keys(g.units).length}`); m.parent = id; m.hex = u.hex; g.units[m.id] = m; }
    }
    for (const h of E.recon(game).dumps || []) if (validHex(h) && E.map.land(h)) g.stocks[h] = { ammo: 60, fuel: 100, stores: 60, water: 0 };      // what lies there is his secret, and it may be a dummy
    if (E.blankUnits(g).length) g = E.enact(g, E.standIn(g)); g.log = [];
    const know = {}, now = 3 * game.gt + game.ops;
    for (const x of rows) {
      const id = `e${x.id}`, all = E.membersOf(g, id), ref = refOf(game, x), has = sum(all, E.toeOf); if (x.toe != null && has > 0 && ref) for (const m of all) for (const y of m.groups) y.toe *= x.toe / has;
      if (x.toe != null || !ref || !(U[ref].groups || []).length) know[id] = { at: now, rows: all.flatMap((m) => m.groups.filter((y) => y.toe > 0 && (y.w || m.code)).map((y) => ({ k: y.w || m.code, toe: Math.max(1, Math.round(y.toe * (x.toe == null && ref ? 0.8 : 1))) }))) };
      for (const m of all) { m.cargo.ammo = Math.max(1, E.oneFire(m)); m.fuel = E.tankCapacity(m, g.rulings) || 0; }
    }
    return { game: g, know };
  }
  P.enemy = { board, look, upToDate, read, match, enter, standIn, refOf, longName, typeOf };
})(window.P);
