/* The Mediterranean Fleet (30.1 to 30.4, 30.6) and guns against facilities and ships (12.5, 30.2, 30.35).
 * A ship stands at "Alexandria", "Valetta", on the way ("to:Valetta", "to:Alexandria") or in a hex, which counts as at sea.
 * Its Gun Rating is both its strength and its hit points: hit = points lost. */
(function (root) {
  "use strict";
  const E = root.CNA, { REF, sum, fmt, normHex, validHex, stageKey } = E, F = REF.fleet, SHIPS = F.ships, SG = "San Giorgio", OURS = Object.keys(SHIPS).filter((k) => SHIPS[k].side === "cw"), SHIFT = REF.combat.shifts;
  const ALEX = REF.places.find((p) => p.name === "Alexandria").hexes, TOBRUK = REF.sea.ports.Tobruk.hexes[0], TYPES = { BB: "Battleship", CA: "Heavy cruiser", CL: "Light cruiser", CLAA: "AA cruiser", DD: "Destroyer" };
  const some = (n, one, more = `${one}s`) => `${fmt(n)} ${n === 1 ? one : more}`, whole = (x) => Math.max(0, Math.floor(Number(x) || 0)), rulesOf = (g) => ({ ...E.defaultRulings(), ...g.rulings }), isD6 = (d) => [1, 2, 3, 4, 5, 6].includes(d);
  const ordAt = (gt, ops) => 3 * gt + ops, LIMIT = 3, REST = 2, MEND = 6, BERTHS = 5;

  /* ---------- the books ---------- */
  const book = (g) => ({ grp: "", ships: {}, raid: null, ...(g.fleet || {}) });
  const ref = (n) => (n.fleet = book(n)); E.shipRef = (n, k) => ref(n).ships[k];
  const blank = (at) => ({ at, hit: 0, sea: 0, owe: 0, alx: 0, fix: 0 });
  /** One name for a place: both hexes of Alexandria are Alexandria. */
  const harbor = (at) => { const t = String(at || "").trim(), h = normHex(t.split(" ")[0]); return /^alexandria$/i.test(t) || ALEX.includes(h) ? "Alexandria" : /^valett?a$/i.test(t) ? "Valetta" : validHex(h) ? h : ""; };
  const atSea = (x) => validHex(x.at), moving = (x) => /^to:/.test(x.at);
  /** A ship with its ratings as they are now. AA falls in proportion (30.13). */
  function shipNow(g, name) {
    const x = book(g).ships[name], s = SHIPS[name]; if (!x) return null; const left = Math.max(0, s.gun - x.hit);
    return { ...blank("Alexandria"), ...x, name, s, left, aaNow: Math.floor(s.aa * left / s.gun + 1e-9), sunk: left <= 0, fired: x.fired === stageKey(g), placed: x.set === stageKey(g) };
  }
  const fleet = (g) => (g.side === "cw" ? OURS.filter((k) => book(g).ships[k]).map((k) => shipNow(g, k)) : []);
  const fleetAt = (g, at) => { const key = harbor(at); return key ? fleet(g).filter((x) => !x.sunk && x.at === key) : []; };
  /** The San Giorgio lies half sunk in Tobruk until the harbor is cleared (30.17). */
  const giorgio = (g) => (g.side === "ax" && E.portOf(g, "Tobruk").ship > 0 && E.portOf(g, "Tobruk").held !== "cw" ? { name: SG, s: SHIPS[SG], left: SHIPS[SG].gun, aaNow: SHIPS[SG].aa, at: TOBRUK } : null);
  /** Ships of ours that fire at planes over a place (30.38). */
  const shipGuns = (g, at) => { const sg = giorgio(g); return [...fleetAt(g, at), ...(sg && harbor(at) === TOBRUK ? [sg] : [])].filter((x) => x.aaNow > 0); };
  const where = (at) => (/^to:/.test(at) ? `on the way to ${at.slice(3)}` : at === "Alexandria" || at === "Valetta" ? at : E.airPlace(at));

  /* ---------- setting up, reinforcements (30.6, 60.45) ---------- */
  const setupOf = (id) => F.setups.find((x) => x.id === id), CLASS = { battleship: ["BB"], cruiser: ["CA", "CL", "CLAA"], heavy_cruiser: ["CA"], light_cruiser: ["CL", "CLAA"], destroyer: ["DD"] };
  const here = (g, k) => 3 * SHIPS[k].gt + SHIPS[k].ops <= E.ordOf(g);
  /** Where each ship starts. Which three light cruisers and four destroyers, in the last scenario, is the player's choice. */
  function openFleet(g, grp) {
    const set = setupOf(grp), out = Object.fromEntries(OURS.map((k) => [k, ""])); if (!set) return out;
    if (set.ships === "all") for (const k of OURS) out[k] = "Alexandria"; else if (grp === "60") for (const k of OURS) out[k] = here(g, k) ? "Alexandria" : "";
    else for (const [c, n] of Object.entries(set.ships)) for (const k of OURS.filter((y) => CLASS[c].includes(SHIPS[y].type)).slice(0, n)) out[k] = "Alexandria";
    return out;
  }
  function setFleet(game, grp, list) {
    const [issues, add] = E.issueList(), set = setupOf(grp), got = OURS.filter((k) => list[k]); if (game.side !== "cw") add("stop", "Only the Commonwealth has a fleet.", "30.0"); if (!set) add("stop", "Choose the scenario."); else if (!got.length) add("stop", "Choose at least one ship.");
    else {
      if (grp === "60") for (const k of got) if (!here(game, k)) add("illegal", `${k} arrives in GT ${SHIPS[k].gt}/${SHIPS[k].ops}.`, "30.6");
      if (grp === "60") { const miss = OURS.filter((k) => here(game, k) && !list[k]); if (miss.length) add("note", `Left out, though due by now: ${miss.join(", ")}.`, "30.6"); }
      else if (set.ships === "all") { if (got.length < OURS.length) add("note", `This scenario has all ${fmt(OURS.length)} ships. Chosen: ${fmt(got.length)}.`, grp === "61" ? "61.37" : "62.37"); }
      else for (const [c, n] of Object.entries(set.ships)) { const k = got.filter((y) => CLASS[c].includes(SHIPS[y].type)).length; if (k !== n) add("illegal", `This scenario has ${some(n, c.replace("_", " "))}. Chosen: ${fmt(k)}.`, "63.36"); }
      const malta = got.filter((k) => list[k] === "Valetta"), n = (c) => malta.filter((k) => SHIPS[k].malta === c).length;
      if (malta.length && (grp !== "60" || game.gt > 1)) add("note", "The scenario puts every ship at Alexandria. Use Valetta only for ships already moved there.", "30.6"); else if (malta.some((k) => !SHIPS[k].malta) || n("cruiser") > 1 || n("destroyer") > 2) add("illegal", "Only one of the light cruisers and two of the destroyers may start at Valetta.", "30.6"); if (malta.length > BERTHS) add("illegal", `Only ${fmt(BERTHS)} ships may be in Valetta.`, "30.18");
    }
    if (Object.keys(book(game).ships).length) add("note", "This replaces the fleet on your books, damage included.");
    return E.action(game, `The fleet: ${some(got.length, "ship")}`, issues, (n, lines) => { const b = ref(n); b.grp = grp; b.from = E.ordOf(n); b.ships = Object.fromEntries(got.map((k) => [k, blank(list[k])])); for (const at of ["Alexandria", "Valetta"]) { const l = got.filter((k) => list[k] === at); if (l.length) lines.push(`${at}: ${l.join(", ")}`); } });
  }
  /** Ships whose date has come since the fleet was set up. One left out at set-up stays out. */
  const shipsDue = (g) => (g.side === "cw" && book(g).grp === "60" ? OURS.filter((k) => !book(g).ships[k] && here(g, k) && (book(g).from == null || 3 * SHIPS[k].gt + SHIPS[k].ops > book(g).from)) : []);
  function landShips(game) { const [issues, add] = E.issueList(), due = shipsDue(game); if (!due.length) add("stop", "No ship is due now.", "30.6"); return E.action(game, `Ships arrive at Alexandria: ${due.join(", ")}`, issues, (n, lines) => { const b = ref(n); for (const k of due) { b.ships[k] = blank("Alexandria"); lines.push(`${k}: Gun Rating ${fmt(SHIPS[k].gun)}, AA ${fmt(SHIPS[k].aa)}`); } }); }
  /** From when the scenario lets the ships move, as an ordinal, or 0. */
  const freeFrom = (g) => { const s = setupOf(book(g).grp); return s && s.from ? 3 * s.from[0] + s.from[1] : 0; };

  /* ---------- placing ships (30.14 to 30.18) ---------- */
  /** Maps run from A in the west to E in the east. Low columns are west. */
  function tooFar(g, hex) { const west = rulesOf(g).fleetRange === "row" ? 29 : 25; return hex[0] === "A" || (hex[0] === "B" && +hex.slice(3) < west) ? west : 0; }
  function assignShips(game, { ids = [], to = "" }) {
    const [issues, add] = E.issueList(), goal = harbor(to), all = ids.map((k) => shipNow(game, k)).filter(Boolean), go = all.filter((x) => !x.sunk && x.at !== goal), hex = validHex(goal) ? goal : "";
    if (!all.length) add("stop", "Choose the ships."); if (!goal) add("stop", "Enter a sea or coastal hex, Alexandria or Valetta."); else if (all.length && !go.length) add("stop", all.every((x) => x.sunk) ? "These ships are sunk." : "They are there already.");
    if (goal && go.length) {
      if (E.ordOf(game) < freeFrom(game)) add("illegal", `In this scenario the fleet moves from ${E.ordText(freeFrom(game))}.`, book(game).grp === "61" ? "61.37" : "60.45"); const west = hex && tooFar(game, hex); if (west) add("illegal", `${E.airPlace(hex)} is more than 100 sea hexes from Alexandria: ships go no further west than column ${west} of map B.`, "30.15");
      if (goal === "Valetta") { const n = fleet(game).filter((x) => !x.sunk && ["Valetta", "to:Valetta"].includes(x.at)).length; if (n + go.length > BERTHS) add("illegal", `Only ${fmt(BERTHS)} ships may be in Valetta. ${fmt(n)} are there or on the way.`, "30.18"); }
      for (const x of go) {
        const port = !atSea(x); if (x.placed) add("illegal", `${x.name} was already placed this stage.`, "30.15"); if (moving(x)) { add("illegal", `${x.name} is still on the way to ${x.at.slice(3)}.`, "30.18"); continue; }
        if (goal === "Valetta" ? x.at !== "Alexandria" : x.at === "Valetta" && goal !== "Alexandria") add("illegal", `${x.name}: ships sail to Valetta from Alexandria, and from Valetta only to Alexandria.`, "30.18");
        if (port && x.held) add("illegal", `${x.name} has ${fmt(x.left)} of ${fmt(x.s.gun)} Gun Points. It may not leave port until it is repaired to more than half.`, "30.36");
        if (goal !== "Alexandria" && x.alx > 0) add("illegal", `${x.name} bombarded and must spend ${some(x.alx, "more stage")} in Alexandria.`, "30.25"); else if (hex && port && x.owe > 0) add("illegal", `${x.name} owes ${some(x.owe, "more stage")} in port: two for each at sea.`, "30.16"); else if (goal === "Valetta" && x.owe > 0) add("note", `${x.name} still owes ${some(x.owe, "stage")} in port. The stage on the way does not count towards them.`, "30.16, 30.18");
        if (hex && !port && x.sea >= LIMIT) add("illegal", `${x.name} has been at sea for ${fmt(x.sea)} stages. Three in a row is the most.`, "30.16"); if (x.fix > 0) add("cost", `${x.name} loses ${some(x.fix, "stage")} of repair work.`, "30.37");
      }
      if (hex && E.map && !E.map.sail(hex)) add("illegal", `${E.airPlace(hex)} is neither a sea hex nor a coastal hex.`, "30.14");
    }
    return E.action(game, `${go.map((x) => x.name).join(", ") || "Ships"} to ${goal ? where(goal) : "?"}`, issues, (n, lines) => {
      const b = ref(n); for (const x of go) { const y = b.ships[x.name], slow = !atSea(x) && !hex; y.at = slow ? `to:${goal}` : goal; y.set = stageKey(n); y.fix = 0; lines.push(slow ? `${x.name} sails and arrives when the stage ends` : `${x.name}: from ${where(x.at)}`); }
      if (hex) lines.push("Each stage at sea costs two in port (30.16)");
    }, { go });
  }
  /** Correct a ship by hand. */
  const PARTS = { at: "place", hit: "Gun Points lost", sea: "stages at sea in a row", owe: "stages owed in port", alx: "stages owed in Alexandria", fix: "stages of repair" };
  function fixShip(game, name, k, v) {
    const [issues, add] = E.issueList(), x = shipNow(game, name), to = k === "at" ? (/^to:(Alexandria|Valetta)$/.test(v) ? v : harbor(v)) : Number(v), top = { hit: x ? x.s.gun : 0, fix: MEND - 1 }[k]; if (!x) add("stop", "Choose the ship."); if (!PARTS[k]) add("stop", "Choose what to correct."); else if (k === "at" ? !to : !Number.isInteger(to) || v === "" || to < 0 || (top != null && to > top)) add("stop", k === "at" ? "Enter a hex, Alexandria or Valetta." : `Enter a whole number${top == null ? "" : ` up to ${fmt(top)}`}.`);
    return E.action(game, `${name || "Ship"}, ${PARTS[k] || ""}: ${x ? (k === "at" ? where(x.at) : fmt(x[k])) : ""} to ${k === "at" ? (to ? where(to) : "?") : fmt(to || 0)}`, issues, (n) => { const y = ref(n).ships[name]; y[k] = to; if (k === "hit") { const left = x.s.gun - to; if (left < x.s.gun / 2) y.held = true; else if (left > x.s.gun / 2) delete y.held; if (!to) y.fix = 0; } });
  }

  /* ---------- damage (30.34, 30.36) ---------- */
  function hurtShips(n, parts, lines) {
    const b = ref(n); for (const p of parts.filter((x) => x.lost > 0)) {
      const x = b.ships[p.id], s = SHIPS[p.id]; if (!x.hit) x.hurt = stageKey(n); x.hit = Math.min(s.gun, x.hit + p.lost); const now = shipNow(n, p.id); if (now.left < s.gun / 2) x.held = true;
      lines.push(now.sunk ? `${p.id} is sunk. A commando aboard is lost with it (30.36)` : `${p.id}: Gun Rating ${fmt(now.left)} of ${fmt(s.gun)}, AA ${fmt(now.aaNow)}${x.held ? `. Below half: it may not leave port until it is repaired to more than half` : ""}`);
    }
  }
  const targets = (g, at) => fleetAt(g, at).map((x) => ({ id: x.name, name: x.name, size: x.left }));
  /** Damage typed in: from a Chariot raid (o.raid, with its dice) or any other cause. */
  function hitFleet(game, o) {
    const [issues, add] = E.issueList(), at = o.raid ? "Alexandria" : harbor(o.at), die = Number(o.die), dice = o.raid && isD6(die) ? F.chariot[die] : null, s = Number(o.sum), points = o.raid ? (dice === 0 ? 0 : dice && Number.isInteger(s) && o.sum !== "" && s >= dice && s <= 6 * dice ? s : null) : whole(o.points), list = targets(game, at), r = E.shareLoss(list, points || 0, o.lose || {}), now = E.ordOf(game), b = book(game);
    if (game.side !== "cw") add("stop", "Only Commonwealth ships are on these books."); if (o.raid) {
      if (dice == null) add("stop", "Roll one die.", "30.44"); else if (points == null) add("stop", `Roll ${some(dice, "die", "dice")} and enter the sum.`, "30.46"); if (b.raid && b.raid.done) add("illegal", "The Chariot raid may be tried only once in a game.", "30.45"); if (now < ordAt(39, 1)) add("illegal", "The raid is possible only from July 1941, Game-Turn 39.", "30.41"); raidScene(["60", "61"].includes(b.grp) ? "camp" : b.grp, now, add);   // 64.2: the shorter Campaign Game begins with the ships of 61, whose own scenario ends before GT 39
    } else { if (!at) add("stop", "Enter where the ships are."); if (!points) add("stop", "Enter the Damage Points."); }
    if (at && !list.length && !(o.raid && points === 0)) (o.raid ? add("note", "No ship of ours is in Alexandria.") : add("stop", `No ship of ours is at ${where(at)}.`)); else if (points && !r.ok) add("stop", `The damage must add up to ${fmt(r.want)}. Now it makes ${fmt(r.got)}.`);
    return E.action(game, o.raid ? "Italian Chariot raid on Alexandria" : `Damage to ships at ${at ? where(at) : "?"}`, issues, (n, lines) => { if (o.raid) { ref(n).raid = { done: stageKey(n) }; lines.push(`Rolled ${die}: ${dice ? `${some(points, "Damage Point")} from ${some(dice, "die", "dice")}` : "no damage"}`); } hurtShips(n, r.parts, lines); }, { points: points || 0, dice, share: r });
  }

  /* ---------- the Chariot raid, Axis side (30.4) ---------- */
  /** Which games allow it (30.45, 62.37, 63.5). */
  function raidScene(scene, ord, add) {
    if (scene === "62") { if (ord < ordAt(59, 1)) add("illegal", "In this scenario the raid may not take place before Game-Turn 59.", "62.37"); } else if (scene && scene !== "camp") add("illegal", "The raid belongs to the Campaign Game, not to this scenario.", "30.45, 63.5");
  }
  const RAID_WAIT = 7, raidAt = (g) => { const r = book(g).raid; return r && r.at != null ? r.at + RAID_WAIT : null; };
  function planRaid(game, scene) {
    const [issues, add] = E.issueList(), r = book(game).raid, at = E.ordOf(game), due = at + RAID_WAIT; if (game.side !== "ax") add("stop", "Only the Axis plans this raid.", "30.4"); if (r && r.done) add("illegal", "The raid may be tried only once in a game.", "30.45"); else if (r && r.at != null) add("stop", `It is already planned for ${E.ordText(raidAt(game))}.`);
    if (due < ordAt(39, 1)) add("illegal", `Planned now, it would take place in ${E.ordText(due)}. The first possible date is GT 39/1, planned in GT 36/3.`, "30.41, 30.42"); raidScene(scene, due, add);
    return E.action(game, "Chariot raid planned", issues, (n, lines) => { ref(n).raid = { at }; n.fleet.grp = scene; lines.push(`It takes place in ${E.ordText(due)}, the seventh Operations Stage from now, after the ships have been placed (30.42, 30.43)`); }, { due });
  }
  function dropRaid(game) { const [issues, add] = E.issueList(), r = book(game).raid; if (!r || r.at == null) add("stop", "No raid is planned."); return E.action(game, "Chariot raid called off", issues, (n) => { ref(n).raid = null; }); }
  function rollRaid(game, o) {
    const [issues, add] = E.issueList(), due = raidAt(game), now = E.ordOf(game), die = Number(o.die), dice = isD6(die) ? F.chariot[die] : null, s = Number(o.sum), sumOk = o.sum !== "" && Number.isInteger(s) && dice && s >= dice && s <= 6 * dice;
    if (due == null) add("stop", "Plan the raid first.", "30.42"); else if (due !== now) add("illegal", `The raid is planned for ${E.ordText(due)}.`, "30.42"); if (dice == null) add("stop", "Roll one die.", "30.44"); else if (dice && !sumOk) add("stop", `Roll ${some(dice, "die", "dice")} and enter the sum.`, "30.46");
    return E.action(game, "Chariot raid on Alexandria", issues, (n, lines) => { ref(n).raid = { done: stageKey(n) }; lines.push(`Rolled ${die}: ${dice ? `${some(s, "Damage Point")} from ${some(dice, "die", "dice")}. Share them out among the ships in Alexandria as you like, and tell the enemy` : "no damage"}`); }, { dice, points: dice ? (sumOk ? s : null) : 0 });
  }

  /* ---------- when a stage ends (30.16, 30.18, 30.37) ---------- */
  function shipsEnd(n, lines) {
    const b = ref(n), now = stageKey(n); for (const [k, x] of Object.entries(b.ships)) {
      const s = SHIPS[k]; if (x.hit >= s.gun) continue;
      if (atSea(x)) { x.sea += 1; x.owe += REST; if (x.sea > LIMIT) lines.push(`${k} has been at sea for ${fmt(x.sea)} stages in a row. Three is the most (30.16)`); if (x.alx > 0 && x.fired !== now) lines.push(`${k} bombarded and should be in Alexandria (30.25)`); continue; }
      x.sea = 0; if (moving(x)) { x.at = x.at.slice(3); lines.push(`${k} arrives at ${x.at}`); continue; } x.owe = Math.max(0, x.owe - 1); if (x.at !== "Alexandria") continue; if (x.fired !== now) x.alx = Math.max(0, x.alx - 1);
      if (x.hit > 0 && x.hurt !== now) { x.fix += 1; if (x.fix >= MEND) { x.hit -= 1; x.fix = 0; const left = s.gun - x.hit; if (x.held && left > s.gun / 2) delete x.held; lines.push(`${k} is repaired by one Gun Point, to ${fmt(left)} of ${fmt(s.gun)} (30.37)`); } }
    }
  }
  /** What the turn page should point out. */
  function fleetDue(game) {
    const out = [], add = (level, text, cite) => out.push([level, text, cite, "sea-fleet"]), b = book(game), names = (l) => l.map((x) => x.name || x).join(", ");
    if (game.side === "cw") {
      const due = shipsDue(game); if (due.length) add("note", `Ships arrive at Alexandria: ${names(due)}.`, "30.6"); const out3 = fleet(game).filter((x) => !x.sunk && atSea(x) && !x.placed), back = out3.filter((x) => x.alx > 0 && !x.fired), tired = out3.filter((x) => x.sea >= LIMIT && !back.includes(x));
      if (back.length) add("cost", `${names(back)} bombarded and must go to Alexandria now.`, "30.25"); if (tired.length) add("cost", `${names(tired)}: three stages at sea in a row. Return to port now.`, "30.16");
    } else { const due = raidAt(game), now = E.ordOf(game); if (due != null && due <= now) add("cost", due === now ? "The Chariot raid takes place this stage, after the enemy has placed the ships." : `The Chariot raid was planned for ${E.ordText(due)}. Call it off and plan it again.`, "30.42, 30.43"); }
    return out;
  }

  /* ---------- guns against facilities and ships (12.5, 30.35) ---------- */
  /** act: uses Actual points (12.53), else Raw points as Bomb Points (12.54, 30.35). `what` names the same attack from the air. */
  const AIMS = { fort: { name: "City or fortification", what: "bFort", row: "fortification", act: true }, road: { name: "Road", what: "bRoad", row: "road", act: true }, rail: { name: "Railroad", what: "bRoad", row: "railroad", act: true }, dump: { name: "Supply dump", what: "bDump", row: "supply_dump" }, field: { name: "Air facility", what: "bField", row: "air_facility_or_port" }, ship: { name: "Ships", what: "bShips", row: "trucks_flak_units_fleet" } };
  /** Columns to the left. Only the best cover counts (12.34). */
  function shellShift(g, aim, terrain, fort) {
    if (aim === "ship") return 0; const how = rulesOf(g).shellShift, bar = fort ? SHIFT[`fortification_${fort}`].bar : 0; if (how === "bombs") return aim === "dump" ? bar : 0;
    return Math.min(0, (SHIFT[terrain] || {}).bar || 0, aim === "fort" && how !== "all" ? 0 : bar);
  }
  /** One salvo on table 41.5. raw: Raw points in all. */
  function shelling(g, { aim, raw, terrain = "clear", fort = 0, roll = "" }) {
    const A = AIMS[aim], shift = shellShift(g, aim, terrain, +fort || 0); if (!A.act) return { act: false, ...E.strike("bomb", A.row, Math.floor(raw + 1e-9), shift, roll) };
    const points = Math.floor(raw / 10 + 0.5 + 1e-9), i = points < 1 ? -1 : Math.min(10, Math.floor((points - 1) / 2)), s = E.strike("bomb", A.row, i < 0 ? 0 : F.facility[i][1], shift, roll), to = Math.max(i + 1, -shift);
    return { ...s, act: true, points, label: s.col < 0 ? "" : s.col === 10 ? "21 or more" : `${2 * s.col + 1} to ${2 * s.col + 2}`, next: to > 10 || s.col === 10 ? null : 10 * F.facility[to][0] - 5 - raw };
  }
  /** Do two hexes touch? null: on different maps, but close enough that they may. */
  const beside = (a, b) => { const t = E.touching(a, b); return t !== null ? t : E.skyDist(a, b) <= 2 ? null : false; };
  const emplaced = (u) => (E.codeOf(u) || {}).cpa === 0;
  /** Ships of ours that could fire at a hex, and what part of their strength reaches it (30.21, 30.22). reach: 1, 0.5, 0 out of reach, null no target yet. */
  function shipFire(g, f) {
    const at = validHex(normHex(f.at)) ? normHex(f.at) : "", sg = giorgio(g), list = [...fleet(g).filter((x) => !x.sunk && !moving(x) && x.at !== "Valetta"), ...(sg ? [sg] : [])], out = list.map((x) => {
      const from = x.at === "Alexandria" ? ALEX : [x.at], near = at ? from.map((h) => beside(h, at)) : [], next = near.includes(true), blind = !next && near.includes(null), big = x.s.far; let reach = null;
      if (at) reach = from.includes(at) ? (x.name === SG && f.target !== "ship" ? 0 : 1) : next || blind ? (x.name === SG ? 1 : big ? 0.5 : 0) : 0; return { ...x, reach, blind: blind && reach > 0, used: !!(f.ships || {})[x.name], points: x.left * (reach == null ? 1 : reach) };
    });
    return { at, list: out, used: out.filter((x) => x.used), points: sum(out.filter((x) => x.used), (x) => x.points) };
  }
  /** Raw points against ships: halved, except for emplaced guns and the San Giorgio (30.35, 30.39). list: {used, rate, u}. */
  const againstShips = (list, ships) => sum(list, (x) => x.used * x.rate * (emplaced(x.u) ? 1 : 0.5)) + ships;
  /** Air facilities at a hex that guns can hit: `land` a field or strip, `basin` a flying boat basin. An alighting area is only water (36.3, 36.4). */
  function shellFields(g, hex) { const at = E.warPlace(hex), wet = validHex(at) ? E.airField(g, at, true) : null; return { land: !!(validHex(at) && E.airField(g, at, false)), basin: !!wet && wet.type === "basin", water: !!wet && wet.type !== "basin" }; }
  /** The enemy shells a facility or ships of ours. f is the Fight form: f.hitOn, f.at, enemy guns in f.foe and f.extra, their ships in f.guns, unhalved points in f.full. */
  function shellUs(game, f) {
    const aim = f.hitOn, A = AIMS[aim], raw = E.theirs(game, f).raw, air = aim === "field" ? shellFields(game, f.at) : {}, guns = Math.max(0, Number(f.guns) || 0), full = Math.max(0, Number(f.full) || 0);
    return E.hitUs(game, { ...E.newRaid(), what: A.what, line: aim === "rail" ? "rail" : "road", place: f.at, boat: !!air.basin && (!!f.boat || !air.land), roll: f.roll, lose: f.lose, shell: { aim, water: !!air.water, raw: aim === "ship" ? raw / 2 + full : raw + 10 * guns, terrain: f.terrain, fort: f.fort } });
  }

  Object.assign(E, { FLEET: OURS, SHIP_TYPES: TYPES, FLEET_LIMITS: { sea: LIMIT, rest: REST, mend: MEND, berths: BERTHS }, fleetBook: book, shipNow, fleet, fleetAt, giorgio, shipGuns, shipPlace: where, harborOf: harbor, openFleet, setFleet, shipsDue, landShips, fleetFree: freeFrom, assignShips, fixShip, SHIP_PARTS: PARTS, hurtShips, shipTargets: targets, hitFleet,
    raidAt, planRaid, dropRaid, rollRaid, shipsEnd, fleetDue, AIMS, beside, shellShift, shelling, emplaced, shipFire, againstShips, shellFields, shellUs });
})(typeof window !== "undefined" ? window : globalThis);
