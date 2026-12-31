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
  const NATION = { cw: ["BR", "IN", "AU", "NZ", "SA", "AL"], ax: ["IT", "GE"] };
  /** Where our counters differ from the book. Nothing about the other side's counters is given.
   *  moves: { id, name, from, to, with, by, why, sure } can be put right; apart: attached units away from their headquarters; off, extra, unknown: only to look at. */
  function compareSave(game, save) {
    const at = {}, unknown = [], units = Object.values(game.units), groups = units.filter((u) => u.group);
    for (const p of save.pieces) {
      const ref = V.counters[p.label], nat = p.label.slice(0, 2); if (ref) { if (U[ref].side === game.side) { const x = (at[ref] = at[ref] || { hexes: [] }); if (p.hex && !x.hexes.includes(p.hex)) x.hexes.push(p.hex); } continue; }
      if (!p.hex || !NATION[game.side].includes(nat) || p.label[2] !== " " || /^.. (- |m[A-Z]|SGSU|TnkDel|LRDG|Air|Boat)/.test(p.label)) continue;
      const q = flat(p.label.slice(3).replace(/^KG /, "").replace(/ - .*$/, "")), g = q && groups.find((u) => flat(u.name).endsWith(q)); if (g) at[g.id] = { hexes: [p.hex] }; else unknown.push({ label: p.label, hex: p.hex });
    }
    const seen = (u) => at[u.ref || u.id] || { hexes: [] }, spot = (u) => { const h = normHex(u.hex); return validHex(h) ? E.map.onSheet(h) : ""; }, moves = [], apart = [], off = []; let same = 0;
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
  Object.assign(E, { readSave, readCommands: (b) => counters(plain(b)), compareSave, takeHexes, standAt, hexAt, unxz });
})(window);
