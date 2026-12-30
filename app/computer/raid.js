/* Desert raiders, commandos and battle groups for both players. */
(function (P) {
  "use strict";
  const E = window.CNA, act = P.act, other = (s) => (s === "cw" ? "ax" : "cw"), G = (s) => P[s], M = { name: "raid" };
  const city = (g, h) => E.placeAt(g, h).kind === "city", two = () => P.d6() + P.d6(), near = (g, from, list) => list.filter((h) => E.skyDist(from, h) <= 26).sort((a, b) => E.skyDist(from, a) - E.skyDist(from, b)).slice(0, 4);
  /** What the enemy has that a raider could go for: [target, hex]. */
  function targets(o) {
    const g = G(o), out = [], men = P.fighters(o); for (const [h, st] of Object.entries(g.stocks)) if (E.validHex(h) && E.isDump(g, h) && E.placeAt(g, h).dump !== "none" && !E.endless(g, h) && !city(g, h) && Object.values(st).some((x) => x > 30)) out.push(["dump", h]);
    for (const u of Object.values(g.units)) if (E.isConvoy(u) && E.validHex(P.hexOf(g, u)) && E.truckTotal(u) >= 1 && !men.has(P.hexOf(g, u))) out.push(["convoy", P.hexOf(g, u), u.id]);
    for (const b of E.airBases(g)) if (E.validHex(b.id || b) && !city(g, b.id || b) && !men.has(b.id || b) && (E.airField(g, b.id || b) || {}).type === "airfield") out.push([E.grounded(g, b.id || b, false).length ? "planes" : "field", b.id || b]); return out;
  }
  function feed(s, name) { const g = G(s), r = E.raidTeams(g).find((x) => x.name === name); if (!r.hex || (r.fed === g.gt && r.water === g.gt)) return; const a = E.feedTeam(g, { name }); if (a.legal) act(s, "raider takes supplies", () => a); }
  function go(s, name) {
    const g = G(s), o = other(s), r = E.raidTeams(g).find((x) => x.name === name); if (!r.hex || (r.fed || 0) < g.gt - 1) return; const foe = P.fighters(o), late = r.fed !== g.gt;
    if (late) { const home = near(g, r.hex, Object.keys(g.stocks).filter((h) => E.validHex(h) && E.have(g, h, "ammo") >= 1 && E.have(g, h, "fuel") >= 2)); for (const h of home) { const a = E.moveTeam(g, { name, hex: h, cp: "", zoc: false }); if (a.legal) { act(s, "raider goes for supplies", () => a); feed(s, name); return; } } P.count("raider finds no fuel in reach"); }
    if (late) return;
    const list = targets(o), safe = Object.keys(g.stocks).filter((h) => E.validHex(h) && E.have(g, h, "ammo") >= 1 && E.have(g, h, "fuel") >= 2), by = near(g, r.hex, [...new Set(list.map((x) => x[1]))].filter((h) => safe.some((q) => E.skyDist(h, q) <= 24))); for (const h of by) {
      const [what, hex, convoy] = list.find((x) => x[1] === h), guarded = what === "dump" && foe.has(hex), guards = guarded ? E.guardStrength(G(o), hex) : "", roll = { dice: guarded ? two() : "", die: P.d6() }, a = E.raidOn(g, { name, what, hex, cp: "", guarded, guards, ...roll }); if (guarded && guards > 6) continue; if (!a.legal) { P.count(`raid not possible: ${P.why(a)[0].replace(/[\d.,]+/g, "#").replace(/[A-E]#/g, "HEX").slice(0, 60)}`); continue; }
      const b = E.raidedBy(G(o), { what, hex, ...roll, convoy, truck: "", cargo: "", rp: "none", lose: {} }); if (!act(s, `raid on ${what}`, () => a)) return; act(o, `raided: ${what}`, () => b); if (!!b.through !== !!a.through) P.note("check", "raids", `${what} at ${hex}: the two sides differ`); return;
    }
  }
  function groups() {
    const g = G("ax"); if (g.gt < 24 || g.ops !== 1 || g.gt % 5) return; for (const x of Object.values(g.units).filter((u) => u.group)) { if (!Object.values(G("ax").units).some((u) => u.parent === x.id)) act("ax", "battle group ends", (n) => E.disband(n, x.id), { quiet: true }); }
    const loose = Object.values(G("ax").units).filter((u) => !u.parent && !u.hq && !u.rp && E.isCombat(u) && E.validHex(u.hex) && !u.flags.working && !u.stage.moved && !u.trip), hexes = [...new Set(loose.map((u) => u.hex))].filter((h) => loose.filter((u) => u.hex === h && u.stage.own < 2).length >= 3); if (!hexes.length || Object.values(G("ax").units).filter((u) => u.group === "de").length > 3) return;
    const here = loose.filter((u) => u.hex === hexes[0] && u.stage.own < 2), nat = here.filter((u) => u.nat === "German").length ? "de" : "it", name = E.groupNames(g, nat)[0]; if (!act("ax", `battle group forms (${nat})`, (n) => E.formGroup(n, { id: here[0].id, nat, name }), { quiet: true })) return;
    const hq = Object.values(G("ax").units).filter((u) => u.group === nat).pop().id; for (const u of here.slice(0, 7)) { const a = E.attach(G("ax"), { id: u.id, hq }); if (a.legal) act("ax", "unit joins a battle group", () => a); else P.count(`battle group is full: ${P.why(a)[0].replace(/^.*? may/, "may").slice(0, 70)}`); }
  }
  M.organize = (s) => { if (s === "ax") groups(); for (const r of E.raidTeams(G(s))) { if (!r.hex && G(s).gt > 3 && !(r.back != null && E.ordOf(G(s)) < r.back)) { const u = E.raidFormers(G(s)).find((x) => E.toeOf(x) >= 2); if (u) act(s, "raider forms", (g) => E.formTeam(g, { name: r.name, id: u.id })); } feed(s, r.name); } };
  M.patrol = (s) => { for (const r of E.raidTeams(G(s))) P.safe("raiders", () => go(s, r.name), s); };
  P.raid = Object.assign(M, { feed, near, city }); P.modules.push(M);
})(window.P);
