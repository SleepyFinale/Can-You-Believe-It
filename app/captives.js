/* Prisoners, guards and surrender (15.85 to 15.88, 17.5, 28). Points held stay in game.places[hex]: prisoners, guards, feed.
 * game.supply.sent counts the Prisoner Points that reached their departure point. */
(function (root) {
  "use strict";
  const E = root.CNA, { REF, sum, fmt, normHex, validHex, topOf, stageKey } = E, MOST = 40, CPA = 8;
  const rulesOf = (g) => ({ ...E.defaultRulings(), ...g.rulings }), hexOf = (g, u) => normHex(topOf(g, u).hex), spent = (u) => u.stage.own + u.stage.enemy, whole = (n) => Number.isInteger(n) && n > 0;
  const some = (n, one) => `${fmt(n)} ${one}${n === 1 ? "" : "s"}`, at = (g, hex) => (g.places || {})[hex] || {};
  const DEPART = { cw: REF.places.filter((p) => ["Alexandria", "Cairo"].includes(p.name)).flatMap((p) => p.hexes), ax: ["Sirte"] };
  /** Guard Points a hex needs: one for a camp, one for every five on the march (28.17). */
  const guardsFor = (n, moving) => (n ? (moving ? Math.ceil(n / 5) : 1) : 0);

  /** Turn infantry into guards, or send them back to their unit (28.22). */
  function formGuards(game, { id, n: count, back }) {
    const [issues, add] = E.issueList(), u = game.units[id], hex = u ? hexOf(game, u) : "", i = u ? u.groups.findIndex((g) => !g.w) : -1, had = at(game, hex).guards || 0, men = u && i >= 0 ? u.groups[i].toe : 0;
    if (!u || u.cls !== "infantry" || u.hq || u.rp) add("stop", "Choose an infantry unit."); else if (!validHex(hex)) add("stop", `${u.name} is not in a hex.`); if (!whole(count)) add("stop", "Enter how many points.");
    if (u && whole(count)) { if (back) { if (count > had) add("stop", `There are ${some(had, "Guard Point")} at ${hex}.`); if (u.max > 0 && E.ownToe(u) + count > u.max) add("illegal", `${u.name} can hold ${fmt(u.max)} TOE.`, "28.22"); if ((at(game, hex).prisoners || 0) && count >= had) add("cost", "The prisoners there would have no guard and escape.", "28.23"); } else if (count > men) add("stop", `${u.name} has ${fmt(men)} infantry TOE.`); }
    if (back) add("note", "Guards may go back only to the unit they came from.", "28.22");
    return E.action(game, u ? `${some(count || 0, "Guard Point")} ${back ? `back to ${u.name}` : `from ${u.name}`}` : "Guards", issues, (n, lines) => { const x = n.units[id], p = E.placeOf(n, hex), was = E.oneFire(x); if (back && i < 0) x.groups.push({ w: null, toe: count }); else x.groups[i].toe += back ? count : -count; p.guards = had + (back ? -count : count); lines.push(`${hex} now has ${some(p.guards, "Guard Point")}`); if (!back) E.dropAmmo(x, was, lines, { words: "the guards carried goes with them" }); });
  }
  /** Prisoners walk with their guards, or leave the game at the departure point (28.13 to 28.17). */
  function march(game, { from, to, n: count, guards, cp, free }) {
    const [issues, add] = E.issueList(), a = normHex(from), gone = game.side === "ax" ? /^sirte$/i.test(String(to || "").trim()) : DEPART.cw.includes(normHex(to)), b = gone && game.side === "ax" ? "Sirte" : normHex(to), p = at(game, a), g = Number(guards) || 0, walk = Number(cp) || 0, need = guardsFor(count || 0, true), left = (p.prisoners || 0) - (count || 0), stay = (p.guards || 0) - g;
    if (!validHex(a)) add("stop", "Enter the hex they leave."); if (!gone && !validHex(b)) add("stop", game.side === "ax" ? "Enter the hex they reach, or Sirte for the departure box. The road there leaves the map at A2802." : "Enter the hex they reach."); if (a === b) add("stop", "Enter two different hexes."); if (!whole(count)) add("stop", "Enter how many Prisoner Points go."); else if (count > (p.prisoners || 0)) add("stop", `${a} holds ${some(p.prisoners || 0, "Prisoner Point")}.`); if (!Number.isInteger(g) || g < 0 || g > (p.guards || 0)) add("stop", `${a} has ${some(p.guards || 0, "Guard Point")}.`);
    if (free) { const far = validHex(a) && validHex(b) ? E.hexDist(a, b) : null; if (far > 3) add("illegal", "New prisoners may be moved up to three hexes.", "28.12"); }
    else { if (walk > CPA) add("illegal", `Prisoners have ${CPA} CP and may never spend more.`, "28.13"); if (!walk) add("note", "Enter the CP of the route, so their limit of 8 can be checked.", "28.13"); if (g < need) add("illegal", `${some(count || 0, "point")} on the march need ${some(need, "Guard Point")}. The rest would escape.`, "28.17, 28.23"); if (p.walked === stageKey(game)) add("note", "Prisoners already arrived here this stage. Those may not go on.", "28.13"); }
    if (left > 0 && stay < 1 && !free) add("illegal", `${some(left, "point")} would stay at ${a} without a guard and escape.`, "28.17, 28.23"); if (!gone && validHex(b) && (at(game, b).prisoners || 0) + (count || 0) > MOST) add("illegal", `A hex holds at most ${MOST} Prisoner Points. ${b} would have ${fmt((at(game, b).prisoners || 0) + (count || 0))}.`, "28.14");
    if (gone && g) add("note", `The guards ${game.side === "ax" ? "stay at " + a + " on the record. Move them by hand if they went along" : `wait at ${b}`}.`, "28.22");
    return E.action(game, `${some(count || 0, "Prisoner Point")} ${gone ? `delivered to ${b}` : `from ${a} to ${b || "?"}`}`, issues, (n, lines) => {
      const x = E.placeOf(n, a); x.prisoners = left; if (!gone || game.side === "cw") { x.guards = stay; if (g) { const y = E.placeOf(n, b); y.guards = (y.guards || 0) + g; } }
      if (gone) { const s = E.supplyOf(n); s.sent = (s.sent || 0) + count; lines.push(`They leave the game. ${fmt(s.sent)} delivered so far`); } else { const y = E.placeOf(n, b); y.prisoners = (y.prisoners || 0) + count; if (!free) y.walked = stageKey(n); lines.push(`${b} now holds ${fmt(y.prisoners)}`); }
    });
  }
  /** Points in a hex beyond what the guards can hold (28.23). */
  function escape(game, { hex, n: count }) {
    const [issues, add] = E.issueList(), h = normHex(hex), held = at(game, h).prisoners || 0; if (!held) add("stop", "No prisoners are held there."); if (!whole(count) || count > held) add("stop", `Enter 1 to ${fmt(held)}.`);
    add("note", "If they are within 8 CP of a unit of their own side, the enemy takes them off the map and has them back as Replacement Points a month later. Tell the enemy.", "28.24"); return E.action(game, `${some(count || 0, "Prisoner Point")} escaped at ${h}`, issues, (n) => { E.placeOf(n, h).prisoners = held - count; });
  }
  /** New prisoners from a fight, placed within three hexes of it (28.11, 28.12). */
  function take(game, { n: count, hex, from, reach = 3 }) {
    const [issues, add] = E.issueList(), h = normHex(hex); if (!whole(count)) add("stop", "Enter how many infantry points were captured."); E.checkHold(game, h, [].concat(from || []).map(normHex).filter(validHex), add, reach);
    if (whole(count) && (at(game, h).prisoners || 0) < MOST && (at(game, h).prisoners || 0) + count > MOST) add("illegal", `${h} would hold ${fmt((at(game, h).prisoners || 0) + count)} Prisoner Points, and ${MOST} is the most.`, "28.14"); if (validHex(h) && !at(game, h).guards) add("note", "They need a Guard Point there, or they escape.", "28.17");
    return E.action(game, `${some(count || 0, "Prisoner Point")} taken`, issues, (n, lines) => E.holdPrisoners(n, h, count, lines));
  }

  /** Guns, vehicles and trucks taken whole become our Replacement Points at once, without repair or training (28.3, 15.86, 17.51). */
  function takeGear(game, { hex, type, n: count }) {
    const [issues, add] = E.issueList(), h = normHex(hex), truck = /^truck:/.test(type || "") ? type.slice(6) : "", w = !truck && REF.weapons[type] ? type : null, nat = w ? w.split("|")[0] : game.side === "ax" ? "cw" : "";
    if (!validHex(h)) add("stop", "Enter the hex where they were taken."); if (!truck && !w) add("stop", "Choose what was taken."); if (!whole(count)) add("stop", "Enter how many points."); if (w && (nat === "cw") === (game.side === "cw")) add("stop", "Choose a type of the enemy's.");
    add("note", "Broken-down vehicles and destroyed tanks must be repaired first. Enter those on the Repair page.", "14.5, 21.5"); const what = truck ? `${truck} Truck Point${count === 1 ? "" : "s"}` : w ? REF.weapons[w].name : "";
    return E.action(game, `Captured: ${fmt(count || 0)} ${what || "?"}`, issues, (n, lines) => lines.push(`Now with ${E.putBack(n, { hex: h, n: count, side: n.side, nat, ...(truck ? { truck, what: `${truck} trucks` } : { w, what: REF.weapons[w].name }) }, lines, "Captured")}`));
  }

  /** What one of our units hands over: prisoners, vehicles and guns by type, trucks. */
  const kindOf = (u, g) => (g.w ? REF.weapons[g.w].cat : u.cls === "hq" || u.cls === "engineer" ? "infantry" : u.cls);
  /** Our units surrender. `guns` and `trucks` are the dice of an attempt to destroy equipment first (17.55, 17.56). */
  function surrender(game, { ids, forced, guns, trucks }) {
    const [issues, add] = E.issueList(), list = [...new Map(ids.flatMap((id) => (game.units[id] ? E.membersOf(game, id) : [])).map((u) => [u.id, u])).values()], hexes = [...new Set(list.map((u) => hexOf(game, u)))], hex = hexes[0], die = (d) => Number.isInteger(d) && d >= 1 && d <= 6;
    if (!list.length) add("stop", "Choose who surrenders."); else if (hexes.length > 1 || !validHex(hex)) add("stop", "They must be in one hex.");
    if (list.length && !forced) { const rest = Object.values(game.units).filter((u) => hexOf(game, u) === hex && !list.some((x) => x.id === u.id)); if (rest.length) add("illegal", `Everything in the hex surrenders together. Left out: ${rest.slice(0, 3).map((u) => u.name).join(", ")}${rest.length > 3 ? " and more" : ""}.`, "17.52"); add("note", "An enemy combat unit must be next to you and able to enter, and it pays 2 CP to accept. This cannot be done during steps b to f of a Combat Segment.", "17.52 to 17.54"); }
    if (forced && (guns || trucks)) add("illegal", "Equipment may be destroyed first only in a voluntary surrender.", "17.55");
    const got = { men: 0, gear: new Map(), trucks: { light: 0, medium: 0, heavy: 0 } }, wreck = { gear: 0, trucks: 0 };
    for (const u of list) { for (const g of u.groups) if (g.toe > 0) { const k = kindOf(u, g); if (k === "infantry") got.men += g.toe; else { const name = g.w ? REF.weapons[g.w].name : `${{ recce: "reconnaissance", artillery: "artillery", anti_tank: "anti-tank", anti_air: "anti-aircraft", tank: "tank" }[k] || k} points`; got.gear.set(name, (got.gear.get(name) || 0) + g.toe); } } for (const t of E.TRUCKS) got.trucks[t] += u.trucks[t] || 0; }
    const ruin = (n, d, each) => (die(d) ? Math.floor(n * (d - 1) * each / 100 + 1e-9) : 0), all = sum([...got.gear.values()], (x) => x), tp = sum(Object.values(got.trucks), (x) => x); wreck.gear = ruin(all, guns, 10); wreck.trucks = ruin(tp, trucks, 20);
    const shrink = (entries, n) => { const cut = E.spreadLoss(entries.map(([, x]) => ({ size: x })), n); return entries.map(([k, x], i) => [k, x - cut[i]]).filter(([, x]) => x > 0); }, gear = shrink([...got.gear], wreck.gear), left = shrink(Object.entries(got.trucks), wreck.trucks);
    const tell = [`${some(got.men, "Prisoner Point")}`, ...gear.map(([k, x]) => `${fmt(x)} ${k}`), ...left.map(([k, x]) => `${fmt(x)} ${k} Truck Point${x === 1 ? "" : "s"}`)].join(", ");
    return E.action(game, `Surrendered at ${hex || "?"}: ${list.length > 4 ? some(list.length, "unit") : list.map((u) => u.name).join(", ") || "nobody"}`, issues, (n, lines) => {
      if (wreck.gear || wreck.trucks) lines.push(`Destroyed first: ${[wreck.gear ? `${fmt(wreck.gear)} TOE of tanks and guns` : "", wreck.trucks ? some(wreck.trucks, "Truck Point") : ""].filter(Boolean).join(", ")}`);
      lines.push(`The enemy receives: ${tell}`); const load = E.SUPPLIES.map((s) => [s, sum(list, (u) => Number(u.cargo[s]) || 0) + (s === "fuel" ? sum(list, (u) => Number(u.fuel) || 0) : 0)]).filter(([, x]) => x > 0); if (load.length) lines.push(`Lost with them, in trucks and tanks: ${load.map(([s, x]) => `${fmt(x)} ${E.supplyNames[s]}`).join(", ")}`);
      E.forget(n, list); for (const u of list) delete n.units[u.id]; for (const u of Object.values(n.units)) if (u.parent && !n.units[u.parent]) u.parent = null;
    }, { tell, got, wreck, list, all, tp });
  }
  function captiveDue(game) {
    const out = [], p = Object.entries(game.places || {}), names = (l) => l.map(([h]) => h).join(", "); const alone = p.filter(([, x]) => x.prisoners > 0 && !x.guards), full = p.filter(([, x]) => x.prisoners > MOST);
    if (alone.length) out.push(["cost", `Prisoners without a guard at ${names(alone)}. They escape unless you post one.`, "28.17, 28.23", "captives"]); if (full.length) out.push(["illegal", `More than ${MOST} Prisoner Points at ${names(full)}.`, "28.14", "captives"]); return out;
  }
  Object.assign(E, { guardsFor, formGuards, marchPrisoners: march, escapePrisoners: escape, takePrisoners: take, takeGear, surrender, captiveDue, DEPARTURE: DEPART });
})(typeof window !== "undefined" ? window : globalThis);
