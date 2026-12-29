/* Who fits under a headquarters: assigned slots (19.3) and units taken on beyond them (19.4, 19.5, 19.7). */
(function (root) {
  "use strict";
  const E = root.CNA, { REF, sum, fmt } = E, O = REF.org, inTurn = (r, gt) => (r.from == null || gt >= r.from) && (r.to == null || gt <= r.to);
  const GUARDS = /^22nd Guards B/, AFRIKA = /^[12](st|nd) Afrika Arty Regt HQ/, ARKO = /^Artillery Command 104 HQ/;                        // sheet notes of 4.45
  const info = (u) => { const i = (u && u.ref && O.units[u.ref]) || null; return i && u.hq && GUARDS.test(u.name) ? { ...i, fills: [...i.fills, "support-group"] } : i; }, nation = (u) => (u.side === "cw" ? "cw" : u.nat === "German" ? "de" : "it");
  /** The headquarters a unit is assigned to: the printed one, or the one it was reassigned to (19.2). */
  const parentOf = (g, u) => (u.assigned != null ? u.assigned : u.ref && E.parentRef(u.ref, g.gt, g.ops)) || null;                                            // "" is independent
  /** Units the sheets print as arriving attached to a division. They need no place in it. */
  const GUESTS = [[/^(9th CCNN Legion HQ|59th CCNN Bn|60th CCNN Bn)$/, /Pavia Div HQ/], [/^7th CCNN Legion HQ$/, /Savona Div HQ/], [/^(33rd|56th) CCNN Bn$/, /Brescia Div HQ/], [/^32nd CCNN Bn$/, /Bologna Div HQ/], [/^13th Duke of Connaught/, /^18th Indian .*HQ/]], guest = (u, h) => GUESTS.some(([a, b]) => a.test(u.name) && b.test(h.name));
  const NOTFOOT = /machine|mitrg|mitrag|\bMG\b|heavy w|schwinf/i;
  const assignedTo = (g, u, h) => { const p = parentOf(g, u); return !!p && [h.ref, ...(h.asRef || [])].includes(p); };
  const company = (u) => !u.hq && (REF.units[u.ref] || {}).sp === 0, sizeOf = (g, u) => (u.hq ? Math.max(1, sum(Object.values(g.units).filter((x) => x.parent === u.id), (x) => sizeOf(g, x))) : company(u) ? 1 / 3 : 1);
  /** The unit's battalions by kind. Machine-gun and heavy-weapons battalions do not count as infantry (19.5). */
  function kinds(g, u, out = {}) {
    const kids = u.hq ? Object.values(g.units).filter((x) => x.parent === u.id) : []; if (kids.length) { for (const k of kids) kinds(g, k, out); return out; }
    const f = (info(u) || {}).fills || [], c = u.hq ? "" : u.cls, k = c === "infantry" && (f.some((x) => /machinegun|heavy-weapons/.test(x)) || NOTFOOT.test(u.name)) ? "" : ["anti_tank", "artillery", "anti_air"].includes(c) ? "gun" : c;
    if (k) out[k] = (out[k] || 0) + sizeOf(g, u); if (k === "gun") (out.guns = out.guns || new Set()).add(c); return out;
  }
  const slotsOf = (h, gt, over = null) => { if (AFRIKA.test(h.name) || ARKO.test(h.name)) return Array.from({ length: ARKO.test(h.name) ? 5 : 3 }, () => ({ any: ["@artillery"], by: [], parts: 0 })); let i = info(h); if (i && GUARDS.test(h.name) && over && (info(over) || {}).org === "armoured-division") i = { ...i, org: "support-group" }; const r = i && i.org && O.rows.find((x) => x.nation === nation(h) && x.parent === i.org && inTurn(x, gt)); return r ? r.slots.flatMap((s) => Array.from({ length: s.n }, () => ({ any: s.any, by: [], parts: 0 }))) : []; };
  const capOf = (h, gt) => { const i = h.group ? { cap: ["battle-group"] } : info(h); return (i && i.cap && O.caps.find((x) => x.nation === nation(h) && i.cap.includes(x.parent) && inTurn(x, gt))) || null; };
  /** Would everything under this headquarters fit in the unit it stands in for (19.45)? Companies are not counted. */
  function fitsAs(g, u, any) {
    const kids = Object.values(g.units).filter((x) => x.parent === u.id && !x.rp && !["convoy", "squad"].includes(x.cls) && !company(x) && !(x.groups.length && !x.hq && !(E.toeOf(x) > 0))), rows = O.rows.filter((r) => r.nation === nation(u) && any.includes(r.parent) && (info(u) || { fills: [] }).fills.includes(r.parent) && inTurn(r, g.gt)); if (!kids.length || !rows.length) return true;
    return rows.some((r) => { const s = r.slots.flatMap((y) => Array.from({ length: y.n }, () => ({ any: y.any, by: [], parts: 0 }))); return kids.every((k) => place(s, k)); });
  }
  function place(slots, u, ok = () => true) {
    const i = info(u); if (!i) return false; const wide = (s) => s.any.length + (s.any.includes("unit") ? 9 : 0), open = [...slots].sort((a, b) => wide(a) - wide(b));
    const whole = open.find((s) => !s.by.length && ok(s) && s.any.some((x) => i.fills.includes(x) || (x === "@artillery" && u.cls === "artillery" && !u.hq))), part = (i.part || []).length ? open.filter((s) => (!s.by.length || (s.parts && s.by.length < s.parts)) && s.any.some((x) => i.part.includes(x))).sort((a, b) => b.by.length - a.by.length)[0] : null;
    const s = whole || part; if (!s) return false; if (!whole) s.parts = O.parts[s.any.find((x) => i.part.includes(x))] || 1; s.by.push(u.id); return true;
  }
  /** What `hq` holds: units in assigned slots, stand-ins for missing ones (19.45), and extras counted against 19.5. `plus` is a unit about to join. */
  function establishment(game, hq, plus = null) {
    const h = game.units[hq]; if (!h || !h.hq) return null; const slots = slotsOf(h, game.gt, game.units[h.parent]), all = Object.values(game.units).filter((u) => u.id !== hq && !["convoy", "squad"].includes(u.cls) && !u.rp);
    const mine = all.filter((u) => assignedTo(game, u, h)), gone = (u) => !u.hq && u.groups.length > 0 && !(E.toeOf(u) > 0) && !(game.markers || []).some((x) => x.what === "broken" && x.from === u.name), own = mine.filter((u) => !gone(u)), direct = all.filter((u) => (u.parent === hq || u.id === plus) && !mine.includes(u) && !guest(u, h) && (u.id === plus || !gone(u)));                       // 19.23: eliminated units leave their place
    const narrow = (u) => { const i = info(u); return i ? i.fills.length + (i.part || []).length : 0; }; for (const u of [...own].sort((a, b) => narrow(a) - narrow(b))) place(slots, u);
    const stand = [], extra = []; for (const u of [...direct].sort((a, b) => (a.id === plus) - (b.id === plus) || narrow(a) - narrow(b))) (place(slots, u, u.hq ? (s) => fitsAs(game, u, s.any) : undefined) ? stand : extra).push(u);
    for (const c of [...own.filter((u) => u.parent === hq || u.id === plus), ...extra]) if (c.hq && own.includes(c)) { const e = establishment(game, c.id); if (e) for (const x of e.extra) if (!assignedTo(game, x, h)) extra.push(x); }        // 19.46
    return { hq: h, slots, own, stand, extra, cap: capOf(h, game.gt) };
  }
  /** Why the extras break the Maximum Attachment Chart, or "". */
  function overCap(game, e) {
    const c = e.cap; if (ARKO.test(e.hq.name) && e.extra.length) return `${e.hq.name} may hold at most five artillery units, and nothing else.`; if (!c || !e.extra.length) return ""; const wide = !["battalion", "artillery-brigade-hq"].includes(c.parent), small = e.extra.filter(company), free = !wide ? 0 : c.parent === "battle-group" && c.nation === "it" ? 1 : 2, loose = small.slice(0, free), counted = e.extra.filter((u) => !loose.includes(u)), n = sum(counted, (u) => sizeOf(game, u));
    if (c.kind === "artillery" && e.extra.some((u) => u.cls !== "artillery")) return `${e.hq.name} may take on only an artillery unit.`;
    const by = {}; for (const u of c.parent === "battle-group" ? counted : e.extra) kinds(game, u, by); const lim = c.parent === "battle-group" ? { infantry: 2, tank: 1 } : c.limits, word = { infantry: "infantry", tank: "tank", recce: "reconnaissance" };
    if (c.together) { if ((by.infantry || 0) + (by.tank || 0) > 1 + 1e-9) return `${e.hq.name} may take on only one infantry or tank battalion.`; }
    else for (const k of ["tank", "recce", "infantry"]) if (lim[k] != null && (by[k] || 0) > lim[k] + 1e-9 && !(k === "infantry" && c.brigade != null && counted.some((u) => u.hq))) return lim[k] ? `${e.hq.name} may take on at most ${fmt(lim[k])} ${word[k]} battalion${lim[k] === 1 ? "" : "s"}.` : `${e.hq.name} may not take on ${word[k]} units.`;
    if (c.parent === "battle-group" && c.nation === "de") {
      const guns = sum(counted.filter((u) => u.cls === "artillery" && !u.hq), (u) => sizeOf(game, u)); if (guns > 2 + 1e-9 && !e.extra.some((u) => u.hq && /Afrika Art/i.test(u.name))) return `${e.hq.name} may hold at most two artillery units.`;
      const all = Object.values(game.units).filter((u) => u.group === "de").flatMap((g) => (g.id === e.hq.id ? e.extra : Object.values(game.units).filter((u) => u.parent === g.id))).filter((u) => u.nat === "Italian"); if (all.length > 3 && e.extra.some((u) => u.nat === "Italian")) return "The German battle groups together may hold at most three Italian units.";
    }
    if (lim.gun != null && by.guns && by.guns.size > lim.gun) return `${e.hq.name} may take on only one class of gun.`;
    if (n <= c.max + 1e-9) return ""; const brig = counted.filter((u) => u.hq); if (c.brigade != null && brig.length === 1 && sum(counted.filter((u) => !u.hq), (u) => sizeOf(game, u)) <= c.brigade + 1e-9) return "";
    return `${e.hq.name} may take on ${fmt(c.max)} battalion-size unit${c.max === 1 ? "" : "s"} beyond those assigned to it${c.brigade != null ? `, or a brigade${c.brigade ? ` and ${fmt(c.brigade)} more` : ""}` : ""}. This would make ${fmt(Math.round(100 * n) / 100)}.`;
  }
  /** Checks one unit joining one headquarters, and every formation above it (19.46). Returns [[level, text, case]]. */
  function fitCheck(game, id, hq) {
    const u = game.units[id], h = game.units[hq], out = []; if (!u || !h || !h.hq || !(info(u) || u.group) || !(info(h) || h.group)) return out; if (nation(u) !== nation(h) && u.side === "cw") return out;
    const own = assignedTo(game, u, h), e = establishment(game, hq, id), bad = overCap(game, e); if (guest(u, h)) { out.push(["note", "Its sheet prints it attached here.", "4.45"]); return out; } if (e.stand.some((x) => x.id === id)) { out.push(["note", `It stands in for a unit ${h.name} is missing.`, "19.45"]); return out; }
    if (own) { if (u.hq && bad && !overCap(game, establishment(game, hq))) out.push(["illegal", bad, "19.46"]); } else if (bad) out.push(["illegal", bad, e.cap.parent === "battle-group" ? (nation(h) === "de" ? "19.72" : "19.73") : "19.5"]); else if (e.cap) out.push(["note", `It counts as extra: ${h.name} may take on ${fmt(e.cap.max)} battalion-size unit${e.cap.max === 1 ? "" : "s"} beyond those assigned to it.`, "19.5"]);
    const g = { ...game, units: { ...game.units, [id]: { ...u, parent: hq } } }; let c = h; for (let k = 0; k < 5 && c.parent && game.units[c.parent]; k++) { const p = game.units[c.parent]; if (guest(c, p)) break; if (!assignedTo(game, u, p)) { const x = establishment(g, p.id), b = overCap(g, x), old = establishment(game, p.id), was = overCap(game, old); if (x.stand.some((y) => y.id === c.id)) break; if (b && !was) out.push(["illegal", b, "19.46"]); } c = p; }
    return out;
  }
  /** An attached unit becomes part of its headquarters (19.21 to 19.28). */
  function assign(game, { id, force = false }) {
    const [issues, add] = E.issueList(), u = game.units[id], h = u && game.units[u.parent]; if (!h) add("stop", "Attach the unit first. Only an attached unit can be assigned.", "19.21"); else if (h.group || !h.ref || !u.ref) add("stop", "Units are not assigned to a battle group.", "19.7"); else if (assignedTo(game, u, h)) add("stop", `${u.name} is assigned to ${h.name} already.`);
    else {
      const p = parentOf(game, u), old = p && Object.values(game.units).find((x) => x.hq && [x.ref, ...(x.asRef || [])].includes(p)), shuffle = u.side === "cw" && !u.hq && /brigade/.test((info(h) || {}).org || ""); const slots = slotsOf(h, game.gt, game.units[h.parent]); for (const x of establishment(game, h.id).own) place(slots, x); if (!place(slots, u)) add("illegal", `${h.name} has no free place for it.`, "19.21");
      if (old && !shuffle) add(force ? "cost" : "illegal", `${u.name} is assigned to ${old.name}. Only independent units, Commonwealth battalions between brigades, and shifts noted on the organization sheets may be reassigned.`, "19.24, 19.26, 19.28"); else if (p && !old && !shuffle) add("cost", "Only if its own headquarters has been eliminated.", "19.22"); add("note", "In the Reorganization Segment.", "19.2");
    }
    return E.action(game, u && h ? `${u.name} assigned to ${h.name}` : "Assign", issues, (n) => { n.units[id].assigned = h.ref; });
  }
  /** Names no battle group in play has taken. */
  const groupNames = (game, nat) => { const on = new Set(Object.values(game.units).filter((u) => u.group === nat).map((u) => u.name.replace(/^(Kampfgruppe|Gruppo) /, ""))); return O.groups[nat].filter((x) => !on.has(x)); };
  /** A battle group headquarters appears where unit `id` stands (19.7). Its units are attached afterwards like any others. */
  function formGroup(game, { id, nat, name }) {
    const [issues, add] = E.issueList(), u = game.units[id], at = u ? E.campOf(game, u) : ""; if (game.side !== "ax") add("stop", "Only the Axis form battle groups.", "19.71"); if (!u || !at) add("stop", "Choose a unit on the map."); if (!["de", "it"].includes(nat) || !O.groups[nat].includes(name)) add("stop", "Choose a name.");
    else if (!groupNames(game, nat).includes(name)) add("stop", `${name} is already in play.`); if (nat === "it" && Object.values(game.units).filter((x) => x.group === "it").length >= 2) add("illegal", "At most two Italian battle groups at a time.", "19.73");
    if (u && E.topOf(game, u).trip) add("stop", `${u.name} is travelling.`); add("note", "Battle groups form in the Organization Phase.", "19.71");
    return E.action(game, `${nat === "it" ? "Gruppo" : "Kampfgruppe"} ${name || "?"} is formed`, issues, (n, lines) => {
      const x = { ...E.makeConvoy(`u${++n.seq}`, `${nat === "it" ? "Gruppo" : "Kampfgruppe"} ${name}`, {}, E.validHex(at) ? at : "", "ax"), nat: nat === "it" ? "Italian" : "German", cls: "hq", hq: true, code: nat === "it" ? null : "de:b", morale: u.morale, sp: 2, group: nat, ...(nat === "it" ? { cpaSet: 30 } : {}) }; if (!E.validHex(at)) x.camp = at;
      n.units[x.id] = x; lines.push(`Its headquarters is at ${at}. Attach its units there`);
    });
  }
  Object.assign(E, { groupNames, formGroup, establishment, overCap, fitCheck, assignedTo, parentOf, assignUnit: assign });
})(typeof window === "undefined" ? globalThis : window);
