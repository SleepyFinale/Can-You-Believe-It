/* Reads a saved game of the VASSAL module and compares where our counters stand there with the book.
 * Which counter is which unit, and where the map sections lie on the board, is in vassaldata.js, built by tools/build_vassal.py. */
(function (root) {
  "use strict";
  const E = root.CNA, V = root.CNA_VASSAL, { REF, normHex, validHex } = E, U = REF.units, pad = (n) => String(n).padStart(2, "0"), flat = (t) => String(t || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const fail = (text) => { throw new Error(text); }, MOST = 1 << 28;                                                       // 256 MB: far above any real save

  /* ---------- LZMA2 in an .xz file, which browsers cannot open themselves ---------- */
  function unxz(b) {
    if (b[0] !== 0xfd || b[1] !== 0x37 || b[2] !== 0x7a || b[3] !== 0x58 || b[4] !== 0x5a) fail("not xz");
    const check = [0, 4, 4, 4, 8, 8, 8, 16, 16, 16, 32, 32, 32, 64, 64, 64][b[7] & 15]; let p = 12, out = new Uint8Array(Math.max(1 << 16, b.length * 8)), n = 0;
    const varint = () => { let v = 0, m = 1, x; do { x = b[p++]; v += (x & 127) * m; m *= 128; } while (x & 128); return v; };
    const room = (k) => { if (n + k > MOST) fail("The save is too large."); if (n + k > out.length) { const o = new Uint8Array(Math.max(n + k, out.length * 2)); o.set(out.subarray(0, n)); out = o; } };
    const probs = (k) => new Uint16Array(k).fill(1024); let lc = 0, lp = 0, pb = 0, start = 0, M, state = 0, r0 = 0, r1 = 0, r2 = 0, r3 = 0;
    const lens = () => ({ c: probs(2), lo: probs(128), mid: probs(128), hi: probs(256) });
    const reset = () => { state = r0 = r1 = r2 = r3 = 0; M = { lit: probs(0x300 << (lc + lp)), match: probs(192), rep: probs(12), g0: probs(12), g1: probs(12), g2: probs(12), long: probs(192), slot: [0, 1, 2, 3].map(() => probs(64)), spec: probs(128), align: probs(16), len: lens(), again: lens() }; };
    let range = 0, code = 0;
    const norm = () => { if (range < 0x1000000) { range = (range << 8) >>> 0; code = ((code << 8) | b[p++]) >>> 0; } };
    const bit = (a, i) => { norm(); const at = (range >>> 11) * a[i]; if (code < at) { range = at; a[i] += (2048 - a[i]) >> 5; return 0; } range -= at; code -= at; a[i] -= a[i] >> 5; return 1; };
    const tree = (a, o, bits) => { let m = 1; for (let i = 0; i < bits; i++) m = (m << 1) | bit(a, o + m); return m - (1 << bits); };
    const back = (a, o, bits) => { let m = 1, v = 0; for (let i = 0; i < bits; i++) { const x = bit(a, o + m); m = (m << 1) | x; v |= x << i; } return v; };
    const direct = (bits) => { let v = 0; while (bits--) { norm(); range >>>= 1; if (code >= range) { code -= range; v = v * 2 + 1; } else v *= 2; } return v; };
    const length = (l, ps) => (!bit(l.c, 0) ? 2 + tree(l.lo, ps << 3, 3) : !bit(l.c, 1) ? 10 + tree(l.mid, ps << 3, 3) : 18 + tree(l.hi, 0, 8));
    function chunk(size) {
      const end = n + size; range = 0xffffffff; p++; code = ((b[p] << 24) | (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3]) >>> 0; p += 4;
      while (n < end) {
        const at = n - start, ps = at & ((1 << pb) - 1), i = (state << 4) + ps; let len;
        if (!bit(M.match, i)) {
          const o = 0x300 * (((at & ((1 << lp) - 1)) << lc) + ((at ? out[n - 1] : 0) >> (8 - lc))); let m = 1;
          if (state >= 7) { let w = out[n - r0 - 1], same = 1; while (m < 256 && same) { const x = w >> 7; w = (w << 1) & 255; const y = bit(M.lit, o + ((1 + x) << 8) + m); m = (m << 1) | y; same = x === y; } }
          while (m < 256) m = (m << 1) | bit(M.lit, o + m);
          out[n++] = m & 255; state = state < 4 ? 0 : state < 10 ? state - 3 : state - 6; continue;
        }
        if (!bit(M.rep, state)) {
          r3 = r2; r2 = r1; r1 = r0; len = length(M.len, ps); state = state < 7 ? 7 : 10; const slot = tree(M.slot[Math.min(len - 2, 3)], 0, 6);
          if (slot < 4) r0 = slot; else { const k = (slot >> 1) - 1, base = (2 | (slot & 1)) * 2 ** k; r0 = slot < 14 ? base + back(M.spec, base - slot, k) : base + direct(k - 4) * 16 + back(M.align, 0, 4); }
        } else {
          if (!bit(M.g0, state)) { if (!bit(M.long, i)) { if (r0 >= at) fail("damaged"); out[n] = out[n - r0 - 1]; n++; state = state < 7 ? 9 : 11; continue; } }
          else { let d; if (!bit(M.g1, state)) d = r1; else { if (!bit(M.g2, state)) d = r2; else { d = r3; r3 = r2; } r2 = r1; } r1 = r0; r0 = d; }
          len = length(M.again, ps); state = state < 7 ? 8 : 11;
        }
        if (r0 >= at || n + len > end) fail("damaged"); for (const d = r0 + 1; len > 0; len--, n++) out[n] = out[n - d];
      }
    }
    while (p < b.length && b[p] !== 0) {                                                                                  // a zero here starts the index: no more blocks
      const head = p, size = (b[p++] + 1) * 4, flags = b[p++]; if (flags & 0x40) varint(); if (flags & 0x80) varint(); if (flags & 3 || varint() !== 0x21) fail("unknown filter"); p = head + size; const from = p;
      for (;;) {
        if (p >= b.length) fail("cut short"); const c = b[p++]; if (!c) break;
        if (c < 0x80) { if (c > 2) fail("damaged"); const k = ((b[p] << 8) | b[p + 1]) + 1; p += 2; if (c === 1) start = n; room(k); out.set(b.subarray(p, p + k), n); n += k; p += k; continue; }
        const k = (((c & 31) << 16) | (b[p] << 8) | b[p + 1]) + 1, packed = ((b[p + 2] << 8) | b[p + 3]) + 1, how = (c >> 5) & 3; p += 4; if (how === 3) start = n;
        if (how >= 2) { let d = b[p++]; if (d >= 225) fail("damaged"); lc = d % 9; d = Math.floor(d / 9); lp = d % 5; pb = Math.floor(d / 5); } if (how) reset(); if (!M) fail("damaged");
        const next = p + packed; room(k); chunk(k); if (p > next) fail("damaged"); p = next;
      }
      p += (4 - ((p - from) % 4)) % 4 + check;
    }
    return out.subarray(0, n);
  }

  /* ---------- the file: a zip with the commands that rebuild the game ---------- */
  async function unzip(buffer) {
    const b = new Uint8Array(buffer), v = new DataView(buffer), files = {}; let e = b.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) fail("not a zip");
    for (let i = v.getUint16(e + 10, true), p = v.getUint32(e + 16, true); i > 0; i--) {
      const how = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), k = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true), name = new TextDecoder().decode(b.subarray(p + 46, p + 46 + k)); p += 46 + k + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
      if (!["savedGame", "moduledata", "savedata"].includes(name)) continue; const from = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), data = b.subarray(from, from + size);
      files[name] = how === 0 ? data : how === 8 ? new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer()) : fail("unknown zip method");
    }
    return files;
  }
  /** The commands as text. VASSAL 3.8 packs them with xz; older versions write them as hex digits, each byte changed by the same key. */
  function plain(b) {
    if (b[0] === 0xfd) b = unxz(b); const start = String.fromCharCode(...b.subarray(0, 10)); if (start === "begin_save") return new TextDecoder().decode(b); if (start.slice(0, 5) !== "!VCSK") fail("unknown form");
    const digit = (c) => (c < 58 ? c - 48 : (c | 32) - 87), key = digit(b[5]) * 16 + digit(b[6]), out = new Uint8Array((b.length - 7) >> 1); for (let i = 0; i < out.length; i++) out[i] = ((digit(b[7 + 2 * i]) << 4) | digit(b[8 + 2 * i])) ^ key;
    const text = new TextDecoder().decode(out); return text.startsWith("begin_save") ? text : fail("unknown form");
  }
  /** VASSAL's way to put lists in lists: a separator inside a part has a backslash before it. */
  function parts(s, sep) {
    const out = []; let had = "", from = 0; for (let i = s.indexOf(sep); i >= 0; i = s.indexOf(sep, i + 1)) { if (i > from && s[i - 1] === "\\") { had += s.slice(from, i - 1); from = i; } else { out.push(had + s.slice(from, i)); had = ""; from = i + 1; } }
    out.push(had + s.slice(from)); return out.map((x) => (x.length > 1 && x[0] === "'" && x[x.length - 1] === "'" ? x.slice(1, -1) : x));
  }
  /** The counters in the commands: [{ label, map, x, y }]. Each is wrapped in its traits, the counter itself innermost. */
  function counters(text) {
    const out = [];
    for (const c of text.split("\x1b")) {
      if (!c.startsWith("+/")) continue; let [, , type, state] = parts(c, "/"); if (type == null || state == null || type === "stack") continue;
      for (;;) { const t = parts(type, "\t"); if (t.length < 2) break; type = t[1]; state = parts(state, "\t")[1] || ""; }
      const t = parts(type, ";"), s = parts(state, ";"); if (t[0] === "piece" && t[4]) out.push({ label: t[4], map: s[0], x: Number(s[1]), y: Number(s[2]) });
    }
    return out;
  }

  /* ---------- pixels to hexes ---------- */
  const WEST = { A: 4.75, B: 2819.4, C: 5635.9, D: 8455.25, E: 11271.75 }, SOUTH = 4579, WIDE = 85.25, HIGH = 72.95;
  const inside = (z, x, y) => { let on = false; for (let i = 0, j = z.length - 2; i < z.length; j = i, i += 2) if (z[i + 1] > y !== z[j + 1] > y && x < ((z[j] - z[i]) * (y - z[i + 1])) / (z[j + 1] - z[i + 1]) + z[i]) on = !on; return on; };
  /** The hex at a point of the module's main map, or "" for a place outside maps A to E, such as a holding box. */
  function hexAt(x, y) {
    let s = ""; for (const [dx, dy] of [[0, 0], [12, 0], [-12, 0], [0, 12], [0, -12]]) { s = "ABCDE".split("").find((k) => inside(V.zones[k], x + dx, y + dy)) || ""; if (s) break; } if (!s) return "";
    const r = Math.round((SOUTH - y) / HIGH); let c = Math.round((x - WEST[s]) / WIDE - (r % 2 ? 0 : 0.5)); if (c < 1 && s !== "A") { s = String.fromCharCode(s.charCodeAt(0) - 1); c += 33; }
    return r < 1 || c < 1 ? "" : E.map.onSheet(s + pad(r) + pad(c));
  }

  const short = (v) => String(v).replace(/(\.0)+$/, "");                                                                    // 2.1 is 2.1.0
  /** The middle of a hex in the module's pixels. */
  function pointOf(hex) { const h = E.map.onSheet(normHex(hex)), r = +h.slice(1, 3); return [Math.round(WEST[h[0]] + WIDE * (+h.slice(3) + (r % 2 ? 0 : 0.5))), Math.round(SOUTH - HIGH * r)]; }
  /** Read a file. Throws an error with a text for the player. */
  async function readSave(buffer) {
    let files, text; try { files = await unzip(buffer); } catch { fail("That is not a VASSAL save. Choose a file that ends in .vsav."); } if (!files.savedGame) fail("That is not a VASSAL save. Choose a file that ends in .vsav.");
    const tag = (file, name) => { const m = files[file] && new RegExp(`<${name}>([^<]*)</${name}>`).exec(new TextDecoder().decode(files[file])); return m ? m[1] : ""; }, module = tag("moduledata", "name"), version = tag("moduledata", "version");
    if (module && module !== V.module) fail(`That save is from another VASSAL module: ${module}.`);
    try { text = plain(files.savedGame); } catch { fail("This save is damaged, or from a VASSAL version the app does not know."); }
    if (/\x1bLOG\t/.test(text)) fail("That is a VASSAL log, and its counters stand where they stood when it began. In VASSAL use File, Save Game, and choose that file.");
    const all = counters(text); if (!all.length) fail("There are no counters in that save.");
    return { version, other: !!version && short(version) !== short(V.version), at: Number(tag("savedata", "dateSaved")) || 0, pieces: all.map((c) => ({ label: c.label, board: c.map === "Main Map", hex: c.map === "Main Map" ? hexAt(c.x, c.y) : "" })) };
  }

  /* ---------- against the book ---------- */
  /** Labels of markers and facilities, as against units. */
  const vassalMarker = (label) => /^.. (- |m[A-Z ]|SGSU|TnkDel|LRDG|Air|Alight|off map|Minefield|Boat)/.test(label);
  const NATION = { cw: ["BR", "IN", "AU", "NZ", "SA", "AL"], ax: ["IT", "GE"] };
  /** The battle group a counter is, if any: those have no printed unit. */
  const groupOf = (groups, label) => { const q = flat(label.slice(3).replace(/^KG /, "").replace(/ - .*$/, "")); return q && groups.find((u) => flat(u.name).endsWith(q)); };
  const spot = (u) => { const h = normHex(u && u.hex); return validHex(h) ? E.map.onSheet(h) : ""; };
  /** Where our counters differ from the book. Nothing about the other side's counters is given.
   *  moves: { id, name, from, to, with, by, why, sure } can be put right; apart: attached units away from their headquarters; off, extra, unknown: only to look at. */
  function compareSave(game, save) {
    const at = {}, unknown = [], units = Object.values(game.units), groups = units.filter((u) => u.group);
    for (const p of save.pieces) {
      const ref = V.counters[p.label], nat = p.label.slice(0, 2); if (ref) { if (U[ref].side === game.side) { const x = (at[ref] = at[ref] || { hexes: [] }); if (p.hex && !x.hexes.includes(p.hex)) x.hexes.push(p.hex); } continue; }
      if (!p.hex || !NATION[game.side].includes(nat) || p.label[2] !== " " || vassalMarker(p.label)) continue;
      const g = groupOf(groups, p.label); if (g) at[g.id] = { hexes: [p.hex] }; else unknown.push({ label: p.label, hex: p.hex });
    }
    const seen = (u) => at[u.ref || u.id] || { hexes: [] }, moves = [], apart = [], off = []; let same = 0;
    for (const u of units.filter((x) => !x.parent)) {
      const kids = E.membersOf(game, u.id).slice(1), own = seen(u).hexes, from = spot(u); let to = own, by = ""; if (!to.length) { to = [...new Set(kids.flatMap((k) => seen(k).hexes))]; if (to.length === 1) by = "units"; else if (to.length) to = []; }
      const end = to.length === 1 ? to[0] : from;
      if (to.length > 1) moves.push({ id: u.id, name: u.name, from, to: "", why: `Two counters: ${to.join(" and ")}` });
      else if (!to.length) { if (from && (u.ref || u.group)) off.push({ id: u.id, name: u.name, from }); }
      else if (end === from) same++;
      else moves.push({ id: u.id, name: u.name, from: from || (u.trip ? `On the way to ${u.trip.to}` : u.camp || ""), to: end, with: kids.length, by, why: E.map.land(end) ? "" : `${end} is not a land hex`, sure: !!from || !(u.trip || u.camp) });
      for (const k of kids) { const h = seen(k).hexes; if (h.length && !h.includes(end)) apart.push({ id: k.id, name: k.name, hq: game.units[k.parent].name, at: end, to: h[0] }); }
    }
    const have = new Set(units.map((u) => u.ref)), extra = Object.entries(at).filter(([k, x]) => U[k] && x.hexes.length && !have.has(k)).map(([k, x]) => ({ name: U[k].name, hex: x.hexes[0] })), order = (a, b) => (a.to || a.hex || a.from).localeCompare(b.to || b.hex || b.from) || String(a.name || a.label).localeCompare(b.name || b.label);
    return { moves: moves.sort(order), apart: apart.sort(order), off: off.sort(order), extra: extra.sort(order), unknown: unknown.sort(order), same };
  }
  /** Put a unit and everything attached to it in a hex of the book, without a march. */
  function standAt(n, id, hex) { for (const m of E.membersOf(n, id)) { const u = n.units[m.id]; u.hex = hex; u.stage.contact = "none"; if (hex) { delete u.trip; delete u.camp; } } }
  /** Set the hexes of the chosen units as VASSAL has them. No Capability Points, fuel or water are booked. */
  function takeHexes(game, save, ids) {
    const [issues, add] = E.issueList(), list = compareSave(game, save).moves.filter((m) => ids.includes(m.id) && m.to && !m.why); if (!list.length) add("stop", "Choose at least one unit.");
    return E.action(game, `Hexes taken from VASSAL: ${list.length} unit${list.length === 1 ? "" : "s"}`, issues, (n, lines) => { for (const m of list) { standAt(n, m.id, m.to); lines.push(`${m.name}: ${m.from || "not placed"} to ${m.to}${m.with ? `, with ${m.with} attached` : ""}`); } });
  }

  /* ---------- the live link: which counters go where ---------- */
  /* A place is a hex, "@" and a box beside the map such as "@Tripoli", or "" for none. */
  const BLANK = ["", "??"], MARKS = { cw: { truck: "AL mTruck", dump: "AL mSupply Dump", down: "AL mBreakdown", dead: "AL mDestroyed Tank", tanks: ["AL TnkDel A", "AL TnkDel B", "AL TnkDel C"] }, ax: { truck: "GE mTruck", dump: "GE mSupply Dump", down: "GE mBroken Down Vehicle", dead: "GE mDestroyed Tank", tanks: ["GE mTankRecovery"] } };
  const boxAt = (x, y) => { const b = Object.keys(V.boxes).find((k) => inside(V.boxes[k], x, y)); return b ? `@${b}` : ""; };
  /** The middle of a place in pixels. The boxes are L-shaped, so it is that of their left part. */
  const middle = (at) => { if (at[0] !== "@") return pointOf(at); const z = V.boxes[at.slice(1)], xs = z.filter((_, i) => !(i % 2)), ys = z.filter((_, i) => i % 2); return [Math.min(...xs) + 90, Math.round((Math.min(...ys) + Math.max(...ys)) / 2)]; };
  /** The counters of an open VASSAL game, as readSave gives those of a file. `rows`: [id, label, map, x, y, text]. */
  const livePieces = (rows) => rows.map(([id, label, map, x, y, text]) => { const board = map === "Main Map", hex = board ? hexAt(x, y) : ""; return { id, label, map, board, hex, at: hex || (board ? boxAt(x, y) : ""), text: text || "" }; });
  /** Our counters by unit: a map from the unit's id to its pieces, wherever they lie. */
  function piecesOf(game, pieces) {
    const units = Object.values(game.units), byRef = new Map(units.filter((u) => u.ref).map((u) => [u.ref, u])), groups = units.filter((u) => u.group), out = new Map();
    for (const p of pieces) { const ref = V.counters[p.label], u = ref ? byRef.get(ref) : groups.length && NATION[game.side].includes(p.label.slice(0, 2)) ? groupOf(groups, p.label) : null; if (u) out.set(u.id, [...(out.get(u.id) || []), p]); }
    return out;
  }
  const labels = new Map(); for (const [l, k] of Object.entries(V.counters)) labels.set(k, [...(labels.get(k) || []), l]);
  /** Of several counters for one unit, such as a brigade that was renamed, the one with its number. */
  const best = (u, list, label = (x) => x) => { const no = (/^\d+/.exec(u.name) || [""])[0]; return list.find((x) => label(x).slice(3).split(" ")[0] === no) || list[0]; };
  /** Where a unit stands by itself. One on the way between two boxes is in the box between them. */
  function placeOf(u) {
    const hex = spot(u); if (hex) return hex; const m = /^Between (.+) and (.+)$/.exec(u.camp || ""), box = (k) => (V.boxes[k] ? `@${k}` : ""), end = (k) => (k === "the map" ? "Nofilia" : k); return m ? box(`${end(m[1])}-${end(m[2])}`) || box(`${end(m[2])}-${end(m[1])}`) : box(u.camp || "");
  }
  const tidy = (name) => String(name).replace(/[<>$|\t\r\n]/g, "").trim().slice(0, 40);
  const stock = (u) => { const nat = u.side === "ax" ? (/^it/i.test(u.nat || "") ? "IT" : "GE") : "AL", kind = { infantry: "Inf", tank: "Tank" }[u.cls] || "Gun"; return `${nat} m${kind} Repl`; };
  /** Everything of ours that has a counter. units: id -> { id, name, at, parent, spot, and u (a printed unit or battle group), label (one certain counter) or mark (a marker with the name on it) }.
   *  spots: "marker|hex" for markers that belong to a hex and not to a unit. */
  function boardOf(game) {
    const M = MARKS[game.side], units = new Map(), spots = new Set(), put = (x) => units.set(x.id, x), squads = Object.values(game.units).filter((u) => u.cls === "squad");
    for (const u of Object.values(game.units)) {
      const x = { id: u.id, name: u.name, at: u.parent ? "" : placeOf(u), parent: u.parent || "", spot: spot(u) };
      if (E.isConvoy(u) && !u.group) x.mark = M.truck; else if (u.rp) x.mark = stock(u); else if (u.cls === "squad") { const l = /\b([ABC])$/.exec(u.name); x.label = M.tanks[l && game.side === "cw" ? "ABC".indexOf(l[1]) : squads.indexOf(u)] || ""; } else x.u = u; put(x);
      if (!u.parent && x.spot && u.stage && ["I", "II"].includes(u.stage.reserve)) spots.add(`mReserve ${u.stage.reserve.length}|${x.spot}`);
    }
    const nat = game.side === "cw" ? ["AL"] : ["IT", "GE"], sgsu = Object.keys(V.homes).filter((k) => nat.includes(k.slice(0, 2)) && k.slice(3, 7) === "SGSU"), hex = (h) => spot({ hex: h });
    for (const q of Object.values((game.air || {}).sq || {})) if (!q.raid) put({ id: `sq ${q.id}`, name: `Squadron ${q.name}`, at: q.dead ? "" : hex(q.base), parent: "", spot: "", label: sgsu.find((k) => flat(k.slice(8)) === flat(q.name)) || "" });
    for (const r of E.raidTeams(game)) put({ id: `raid ${r.name}`, name: r.name, at: hex(r.hex), parent: "", spot: "", label: Object.keys(V.homes).find((k) => flat(k.slice(3)) === flat(r.name)) || "" });
    if (game.side === "ax" && E.rommelHex) put({ id: "Rommel", name: "Rommel", at: hex(E.rommelHex(game)), parent: "", spot: "", label: "GE Rommel - DAK" });
    for (const m of game.markers || []) if (hex(m.hex) && (!m.side || m.side === game.side)) spots.add(`${m.dead ? M.dead : M.down}|${hex(m.hex)}`);
    for (const h of new Set([...Object.keys(game.places || {}), ...Object.keys(game.stocks || {})])) if (validHex(h)) { const q = E.placeAt(game, h); if (q.kind !== "city" && q.dump !== "none" && !E.endless(game, h)) spots.add(`${M.dump}|${hex(h)}`); }
    return { units, spots };
  }
  const differs = (a, b) => !a || !b || a.at !== b.at || a.parent !== b.parent || a.spot !== b.spot;
  /** What VASSAL must do after a change of the book.
   *  A unit that stands by itself is put where the book has it, from wherever its counter lies. One that is attached goes to its place on the organization chart, as does one that leaves the game or the map.
   *  An attached counter that stands on the map with its headquarters goes along with it. Trucks and Replacement Points are markers with their name on them. missing: only put what is not on the map yet.
   *  orders: { op: put, new or gone, id, unit, name, at, map, x, y, label, text }; notes: texts about what was not done; failed: the names and hexes in them. */
  function linkPlan(was, now, pieces, missing = false) {
    const A = boardOf(was), B = boardOf(now), have = piecesOf({ side: now.side, units: { ...was.units, ...now.units } }, pieces), orders = [], notes = [], failed = [], used = new Set(), note = (name, text) => { notes.push(text); failed.push(name); };
    const send = (op, x, p, at, more = {}) => { const [px, py] = at ? middle(at) : [0, 0]; if (p) used.add(p.id); orders.push({ op, id: p ? p.id : "", unit: x.id, name: x.name, at, map: "Main Map", x: px, y: py, label: p ? p.label : "", text: "", ...more }); };
    const home = (x, p) => { const h = V.homes[p.label]; if (h) send("put", x, p, "", { map: V.maps[h[0]], x: h[1], y: h[2] }); else note(x.name, `${x.name}: take its counter off the map yourself.`); };
    /** The counters of a thing. A marker is known by the name on it; one without a name counts if it stands where the thing stood. */
    const found = (x, old) => { if (x.u) return have.get(x.id) || []; if (x.label) return pieces.filter((p) => p.label === x.label); const names = [x.name, old && old.name].filter(Boolean).map(tidy), l = pieces.filter((p) => p.label === x.mark && !used.has(p.id)), named = l.filter((p) => names.includes(p.text)); if (named.length) return named.slice(0, 1); return l.filter((p) => BLANK.includes(p.text) && p.at && p.at === ((old && old.at) || x.at)).slice(0, 1); };
    const ids = [...new Set([...A.units.keys(), ...B.units.keys()])].filter((id) => differs(A.units.get(id), B.units.get(id))), bare = [];
    for (const id of ids) {      // what leaves the map
      const a = A.units.get(id), b = B.units.get(id); if (missing || (b && b.at) || (b && b.parent && !(a && (a.at || a.parent !== b.parent)))) continue; if (b && b.parent && !a.at && a.parent) continue;
      const x = b || a; for (const p of found(x, a).filter((q) => q.board)) if (x.mark) send("gone", x, p, ""); else home(x, p);
    }
    for (const id of ids) {      // what stands by itself
      const a = A.units.get(id), b = B.units.get(id); if (!b || !b.at || (a && a.at === b.at)) continue; const all = found(b, a), l = all.filter((p) => p.board), text = b.mark ? tidy(b.name) : "";
      if (l.length > 1) { if (!missing) note(b.name, `${b.name} has ${l.length} counters on the map. None was moved.`); continue; }
      if (l.length) { if (l[0].at !== b.at ? !missing : text && l[0].text !== text) send("put", b, l[0], b.at, { text }); else used.add(l[0].id); continue; }
      const p = b.u ? best(b.u, all, (q) => q.label) : all[0]; if (p) { send("put", b, p, b.at, { text }); continue; }
      const label = b.mark || b.label || (b.u && b.u.ref ? best(b.u, labels.get(b.u.ref) || []) : ""); if (label) send("new", b, null, b.at, { label, text }); else bare.push(b);
    }
    for (const id of missing ? [] : ids) {      // what goes along with its headquarters
      const a = A.units.get(id), b = B.units.get(id); if (!a || !b || !b.parent || !a.parent || !a.spot || !b.spot || a.spot === b.spot) continue; const l = found(b, a).filter((p) => p.board && !used.has(p.id)); if (!l.length) continue;
      const top = B.units.get(E.topOf(now, now.units[id]).id); if (l.length > 1) { note(b.name, `${b.name} has ${l.length} counters on the map. None was moved.`); continue; } if (l[0].at === b.spot) continue;
      if ([a.spot, ...found(top, A.units.get(top.id)).filter((p) => p.board).map((p) => p.at)].includes(l[0].at)) send("put", b, l[0], b.spot); else note(b.name, `${b.name} stands ${l[0].at ? `at ${l[0].at.replace("@", "")}` : "beside the map"}, away from ${top.name}. It was not moved.`);
    }
    if (bare.length) { notes.push(`VASSAL has no counter for ${bare.slice(0, 5).map((b) => b.name).join(", ")}${bare.length > 5 ? ` and ${bare.length - 5} more` : ""}. Place one yourself.`); failed.push(...bare.map((b) => b.name)); }
    /* Markers of a hex. One that is no longer due where it was is used again elsewhere. Undo leaves one with a text alone: the player made it, before the book had it. */
    const back = (was.log || []).length > (now.log || []).length;
    const on = (key) => { const [label, hex] = key.split("|"); return pieces.find((p) => p.label === label && p.board && p.hex === hex && !used.has(p.id)); }, name = (key) => key.replace(/^(.. )?m?/, "").replace("|", " at "), free = missing ? [] : [...A.spots].filter((k) => !B.spots.has(k)).map((k) => [k, on(k)]).filter((x) => x[1] && !(back && !BLANK.includes(x[1].text)));
    for (const k of B.spots) if (!A.spots.has(k) && !on(k)) { const [label, hex] = k.split("|"), i = free.findIndex((x) => x[1].label === label), x = { id: k, name: name(k) }; if (i >= 0) send("put", x, free.splice(i, 1)[0][1], hex); else send("new", x, null, hex, { label }); }
    for (const [k, p] of free) send("gone", { id: k, name: name(k) }, p, "");
    const rank = (o) => (!String(o.unit).includes("|") ? 1 : o.unit.startsWith("mReserve") ? 2 : 0); orders.sort((a, b) => rank(a) - rank(b));      // dumps and wrecks below the units, Reserve above
    return { orders, notes, failed };
  }
  /** The other way round from takeHexes: bring the chosen counters to where the book has them. */
  function linkPut(game, save, ids) {
    const units = { ...game.units }; for (const m of compareSave(game, save).moves) if (ids.includes(m.id) && m.to && spot(game.units[m.id])) for (const u of E.membersOf(game, m.id)) units[u.id] = { ...u, hex: m.to };
    return linkPlan({ ...game, units }, game, save.pieces);
  }
  /** Put on the map what the book has there and VASSAL has not. What stands somewhere already is left alone. */
  const linkFill = (game, pieces) => linkPlan({ side: game.side, units: {}, stocks: {}, places: {}, markers: [] }, game, pieces, true);
  /** One line of the message to the plugin. */
  const linkLine = (o) => (o.op === "gone" ? ["gone", o.id] : [o.op, o.op === "new" ? o.label : o.id, o.map, o.x, o.y, o.text]).join("\t");
  /** Did an order end as it should? `row` is the plugin's answer: [number, id, map, x, y]. */
  const linkRight = (o, row) => !!row && (o.op === "gone" || (o.at ? row[2] === "Main Map" && (hexAt(row[3], row[4]) || boxAt(row[3], row[4])) === o.at : row[2] === o.map));
  /** The marker of a truck convoy or of Replacement Points on the map, by the name on it. */
  const markerOf = (game, id, pieces) => { const x = boardOf(game).units.get(id); return x && (x.mark || x.label) ? pieces.find((p) => p.board && (x.mark ? p.label === x.mark && p.text === tidy(x.name) : p.label === x.label)) : undefined; };
  /** The log entries by which two states of the book differ, whether they were added or taken back. */
  const between = (was, now) => (was.log.length < now.log.length ? now.log.slice(was.log.length) : was.log.slice(now.log.length));
  /** Is this change one to pass on? Not hexes that came from VASSAL. */
  function linkWants(was, now) {
    if (was.log === now.log || between(was, now).some((e) => e.title.startsWith("Hexes taken from VASSAL"))) return false; const a = boardOf(was), b = boardOf(now);
    return [...new Set([...a.units.keys(), ...b.units.keys()])].some((id) => differs(a.units.get(id), b.units.get(id))) || a.spots.size !== b.spots.size || [...a.spots].some((k) => !b.spots.has(k));
  }
  /** Did the computer player make this change? */
  const linkAuto = (was, now) => now.log.length > was.log.length && between(was, now).some((e) => e.title.startsWith("Computer: "));
  /** Lines of the computer's list that VASSAL has carried out. A move that says more than breakdowns, such as vehicles lost, is done but for that.
   *  `failed`: names and hexes that went wrong. Returns [entry, number of the line, is something else left to do]. */
  const DOES = /^(Towed: |Rommel (?:is placed|moves) at |Repair at [A-E]\d{4}: |Squadron .* at [A-E]\d{4}|LRDG .*moves|Reserve I: |Released from Reserve|Trucks at the start: |Supplies at the start: |Set up )| attached to |detached|: supply dump at|: leaves (Tripoli|Tunis|Gabes|Tripolitania) to /;
  function linkDone(was, now, failed) {
    const out = [], bad = (l) => failed.some((x) => l.includes(x) || (/ at [A-E]\d{4}$/.test(x) && l.includes(x.slice(-5))));
    for (const e of now.log.slice(was.log.length)) if (e.title.startsWith("Computer: ")) e.lines.forEach((l, i) => {
      if (bad(l)) return; const m = /^Move .+?: [A-E]\d{4} to [A-E]\d{4}(?: by [A-E\d, ]+)? \([\d.,½¼¾ ]+CP\)(.*)$/.exec(l); if (!m) { if (DOES.test(l)) out.push([e, i, false]); return; }
      out.push([e, i, !!m[1].replace(/ Breakdown, [^:]*: [^=]*= \d+ broken down\.?/g, "").replace(/ \d+ of the \d+ [^.]* broken down stay in [A-E]\d{4} \([\d.]+\)\.?/g, "").replace(/ Left with broken-down trucks of .*?\(21\.45\)\.?/g, "").replace(/[. ]/g, "")]);
    });
    return out;
  }
  Object.assign(E, { vassalMarker, livePieces, piecesOf, boardOf, linkPlan, linkPut, linkFill, linkLine, linkRight, markerOf, linkWants, linkAuto, linkDone, pointOf, readSave, readCommands: (b) => counters(plain(b)), compareSave, takeHexes, standAt, hexAt, unxz });
})(window);
