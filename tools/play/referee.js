/* A referee for games between computer players. It looks at both books after every action, with no regard to how the
 * players came to it, and writes down what the rules do not allow. The arena reports it with the other faults. */
(function (P) {
  "use strict";
  const E = window.CNA, { REF, normHex, validHex } = E, other = (s) => (s === "cw" ? "ax" : "cw"), stage = () => `${P.cw.gt}/${P.cw.ops}`;
  const limit = (h) => { const n = (REF.terrain[E.map.groundAt(h)] || {}).stack; return n == null ? Infinity : n; };
  const topsAt = (g, h) => Object.values(g.units).filter((u) => (!u.parent || !g.units[u.parent]) && normHex(u.hex) === h);
  const full = { cw: new Map(), ax: new Map() }, near = { cw: null, ax: null }, fought = { cw: "", ax: "" };
  const fault = (what, text, more) => P.note("check", `referee, ${what}`, text, `first ${stage()} ${more || ""}`);
  /* The limit holds at the end of a Movement Segment and of a stage (9.3), so what arrives may stand too close until its side has moved. Units that come back must fit at once (20.14). */
  const LATER = /arrive|convoy lands|travel off the map/, given = { cw: null, ax: null }, last = { cw: "", ax: "" }, lost = { cw: {}, ax: {} }, book = { cw: null, ax: null }, went = { cw: "", ax: "" };
  /** Every hex of a side: no more than fits, or than the scenario itself placed there and is still there. */
  function crowds(s, when, g = P[s]) {
    const now = new Map(), hexes = new Set(Object.values(g.units).filter((u) => (!u.parent || !g.units[u.parent]) && validHex(normHex(u.hex))).map((u) => normHex(u.hex)));
    for (const h of hexes) { const l = topsAt(g, h), n = E.stackIn(g, h, l); if (n <= limit(h) + 1e-9) continue; const was = given[s] ? given[s].get(h) || 0 : n; if (n > was + 1e-9) fault("9.31", `${s}, ${when}: too many Stacking Points`, `${h} ${n}, limit ${limit(h)}: ${l.filter((u) => E.spOf(g, u) > 0).map((u) => u.name).slice(0, 5).join(", ")}`); else now.set(h, n); }
    given[s] = now;
  }
  /** 9.31, 9.25: what was too much at the start may stay, but may not grow. */
  function stacks(s, hexes, what) {
    const g = P[s]; for (const h of hexes) {
      if (!validHex(h)) continue; const l = topsAt(g, h), n = E.stackIn(g, h, l), was = full[s].get(h) || 0; full[s].set(h, n);
      if (what !== "set-up" && !LATER.test(what) && n > limit(h) + 1e-9 && n > was + 1e-9) fault("9.31", `${s}, after ${what}: too many Stacking Points`, `${h} ${n}, before ${was}, limit ${limit(h)}`);
      const c = E.looseIn(g, h, l); if (c > 5) fault("9.25", `${s}, after ${what}: more than five companies`, `${h} ${c}`);
    }
  }
  const check = P.check;
  P.check = (s, what) => {
    if (/^(barrage|anti-armor fire|assault)$/.test(what)) shot(s); check(s, what); const g = P[s], e = g.log[g.log.length - 1], old = book[s] || g; book[s] = g; if (!e || !e.undo || !P.cw || !P.ax) return;
    if (!/^set-up/.test(what) && (!given[s] || last[s] !== E.stageKey(g))) { last[s] = E.stageKey(g); P.safe("referee", () => crowds(s, "end of a stage", old), s); }
    if (/^surrender/.test(what)) { const m = other(s); if (lost[m].at !== stage()) lost[m] = { at: stage(), hexes: [] }; for (const was of Object.values(e.undo.units)) if (was && validHex(normHex(was.hex))) lost[m].hexes.push(normHex(was.hex)); }      // they stood there when his Movement Segment ended
    const hexes = new Set(); for (const [id, was] of Object.entries(e.undo.units)) { const u = g.units[id], a = was && normHex(was.hex), b = u && normHex(u.hex); if (a !== b || !u || !was || was.parent !== u.parent || was.sp !== u.sp || was.cls !== u.cls) { if (a) hexes.add(a); if (b) hexes.add(b); } }
    if (hexes.size) P.safe("referee", () => stacks(s, hexes, what), s);
  };
  /** 8.23 (Replacement Points move in the Truck Convoy Phase, 20.45): who may move again once there was fighting. 10.1: no one enters a hex with enemy troops. */
  const moving = P.moving;
  P.moving = function* (s, what, plan, o) {
    if (what === "retreat before assault") shot(other(s)); const g0 = P[s], from = new Map(plan.ids.map((id) => [id, normHex(E.topOf(g0, g0.units[id] || {}).hex)])), r = yield* moving(s, what, plan, o); if (!r || plan.half !== "own") return r; if (!plan.ids.every((id) => ((P[s].units[id] || {}).cls) === "convoy")) went[s] = stage();
    const his = P.fighters(other(s)); for (const id of plan.ids) { const u = P[s].units[id]; if (!u) continue; const h = normHex(E.topOf(P[s], u).hex); if (his.has(h) && u.cls !== "convoy") fault("10.1", `${s}, ${what}: entered a hex the enemy holds`, `${u.name} ${h}`); if (near[s] && fought[s] === stage() && !near[s].has(id) && u.stage.reserve == null && u.flags.release === "none" && u.cls !== "convoy" && !u.rp) fault("8.23", `${s}, ${what}: moved again without being near the enemy`, `${u.name} from ${from.get(id)}`); }
    return r;
  };
  /** The first shot of a side in a stage ends its Movement Segment: who is within two hexes of an enemy then may move again. */
  function shot(m) { if (fought[m] === stage()) return; fought[m] = stage(); if (went[m] === stage()) P.safe("referee", () => crowds(m, "end of a Movement Segment"), m); const g = P[m], his = [...P.fighters(other(m)).keys(), ...(lost[m].at === stage() ? lost[m].hexes : [])]; near[m] = new Set(Object.values(g.units).filter((u) => { const h = normHex(E.topOf(g, u).hex); return validHex(h) && his.some((x) => E.map.apart(x, h) <= 2); }).map((u) => u.id)); }
  const start = P.start;
  P.start = (...a) => { for (const s of ["cw", "ax"]) { full[s].clear(); near[s] = null; given[s] = null; book[s] = null; went[s] = fought[s] = ""; } return start(...a); };
  /** Nobody of both sides in one hex at the end of a stage. */
  const audit = P.audit;
  P.audit = (s) => { if (s === "ax") { const a = P.fighters("ax"); for (const h of P.fighters("cw").keys()) if (a.has(h)) fault("10.1", "both sides in one hex at the end of a stage", h); } return audit(s); };
})(window.P);
