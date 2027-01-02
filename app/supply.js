/* Supply: weekly stores, water, evaporation, wells, dumps, truck convoys, railroad, forecast.
 * Every action returns { title, issues, lines, legal, change } and alters nothing.
 * `enact` commits one as a single undoable log entry. */
(function (root) {
  "use strict";
  const E = root.CNA, { REF, SUPPLIES, TRUCKS, sum, fmt, have, placeAt, topOf, normHex, validHex, truckTotal, stageKey } = E;
  const S = REF.supply;
  const NAMES = { ammo: "ammunition", fuel: "fuel", stores: "stores", water: "water" };
  const copy = (g) => E.clone({ ...g, log: [] });
  const hexOf = (game, u) => normHex(topOf(game, u).hex);
  const spent = (u) => u.stage.own + u.stage.enemy;
  const isConvoy = (u) => u.cls === "convoy";
  const amount = (o) => SUPPLIES.filter((s) => o[s]).map((s) => `${fmt(o[s])} ${NAMES[s]}`).join(", ");
  const roll = (d) => Number.isInteger(d) && d >= 1 && d <= 6;

  /** Collects the problems with an action, then dry-runs it so its lines can be shown first. */
  function action(game, title, issues, body, extra) {
    const lines = [];
    const blocked = issues.some((i) => i.level === "stop");
    if (!blocked) body(copy(game), lines);
    return { title, issues, lines, blocked, legal: !issues.some((i) => i.level === "illegal" || i.level === "stop"), change: (n) => body(n, []), ...extra };
  }
  function enact(game, a, why) {
    if (a.blocked) throw new Error(a.issues.find((i) => i.level === "stop").text);
    const lines = [...a.lines];
    if (!a.legal) lines.push(`Played against the rules: ${a.issues.filter((i) => i.level === "illegal").map((i) => i.text).join(" ")}${why ? ` Reason: ${why}` : ""}`);
    return E.commit(game, a.title, lines, a.change);
  }
  const issueList = () => { const list = []; const add = (level, text, cite) => list.push({ level, text, cite }); return [list, add]; };

  function placeOf(n, hex) { n.places = n.places || {}; return (n.places[hex] = n.places[hex] || {}); }
  const supplyOf = (n) => (n.supply = n.supply || {});
  /** The stock of a hex. A hex first used now has no constructed dump, and that is written down. */
  function stockOf(n, hex) {
    if (!n.stocks[hex]) { const p = placeAt(n, hex); if (p.kind !== "city" && !E.endless(n, hex)) placeOf(n, hex).dump = p.dump; n.stocks[hex] = E.noStock(); }
    return n.stocks[hex];
  }

  /** Units by hex, convoys apart: their loads must be taken off before anyone else may use them (49.16, 51.15). */
  function unitsByHex(game) {
    const map = new Map();
    for (const u of Object.values(game.units)) {
      const h = hexOf(game, u); if (!validHex(h)) continue;
      if (!map.has(h)) map.set(h, { units: [], convoys: [] });
      map.get(h)[isConvoy(u) ? "convoys" : "units"].push(u);
    }
    return new Map([...map].sort(([a], [b]) => a.localeCompare(b)));
  }
  const cargoOf = (units, s) => sum(units, (u) => Number(u.cargo[s]) || 0);
  /** Pay from the dump first, then from the trucks of the units there. */
  function pay(n, hex, ids, s, want) {
    const x = Math.min(want, have(n, hex, s)); E.takeStock(n, hex, s, x); want -= x;
    for (const id of ids) { const c = n.units[id].cargo, y = Math.min(want, c[s]); c[s] -= y; want -= y; }
    return want;
  }

  /* ---------- evaporation (49.3, 29.34, 52.44) ---------- */
  function rateFor(game, trigger) {
    const r = S.evaporation.find((x) => x.trigger === trigger && (!x.side || x.side === game.side) && game.gt >= x.from && (x.to == null || game.gt <= x.to));
    return r ? r.pct : 0;
  }
  const lossAt = (level, pct) => Math.floor(level * pct / 100 + 1e-9);
  function evaporate(n, pct, tanks, lines, hot = false) {
    const box = E.sea(n).box, spare = hot || { ...E.defaultRulings(), ...n.rulings }.evapBox !== "yes";                     // hot weather never reaches the boxes (29.1)
    const total = { fuel: 0, water: 0 }, dumps = [];
    const cut = (o) => { const out = {}; for (const s of ["fuel", "water"]) { const x = lossAt(Number(o[s]) || 0, pct); if (x) { o[s] -= x; total[s] += x; out[s] = x; } } return out; };
    for (const [hex, st] of Object.entries(n.stocks)) { if (E.endless(n, hex)) continue; const x = cut(st); if (x.fuel || x.water) dumps.push(`${hex}: ${amount(x)}`); }
    for (const u of Object.values(n.units)) { const camp = E.campOf(n, u); if (spare && camp && !validHex(camp)) continue; cut(u.cargo); if (tanks) { const x = lossAt(u.fuel || 0, pct); u.fuel -= x; total.fuel += x; } }
    for (const m of n.markers) if (m.cargo) cut(m.cargo);
    if (!spare) for (const [name, st] of Object.entries(box)) { const x = cut(st); if (x.fuel || x.water) dumps.push(`${name}: ${amount(x)}`); }
    lines.push(total.fuel || total.water ? `Evaporation ${pct}%: ${amount(total)} lost in all${dumps.length ? `. Dumps: ${dumps.join("; ")}` : ""}` : `Evaporation ${pct}%: nothing lost`);
    return total;
  }

  /* ---------- weekly stores (51, 52.6) ---------- */
  function storesNeed(u, rulings) {
    if (isConvoy(u) || u.landed) return { full: 0, half: 0, what: u.landed ? "landed with its own" : "" };
    if (u.hq) {
      const code = E.codeOf(u), inside = code && code.paren ? code.max || 0 : 0, own = E.ownToe(u);   // points in parentheses are the headquarters itself
      const extra = rulings.hqStores === "one" ? 0 : Math.max(0, E.toeOf(u) - own - Math.max(0, inside - own));
      return { full: 1 + 4 * extra, half: 1 + 2 * extra, what: extra ? `headquarters 1, ${extra} \u00d7 4` : "headquarters 1" };
    }
    if (u.cls === "engineer") {
      const extra = rulings.hqStores === "one" ? 0 : sum(u.groups.filter((g) => g.w), (g) => g.toe);
      return { full: 1 + 4 * extra, half: 1 + 2 * extra, what: extra ? `engineers 1, ${extra} \u00d7 4` : "engineers 1" };
    }
    const toe = E.toeOf(u);
    return { full: 4 * toe, half: 2 * toe, what: `${fmt(toe)} \u00d7 4` };
  }
  /** Italian units of battalion size need a Pasta Point. */
  const eatsPasta = (u) => u.nat === "Italian" && !u.rp && !u.hq && !isConvoy(u) && !(u.code ? E.codeOf(u).company : /\b(Coy|Company)\b/i.test(u.name)) && E.toeOf(u) > 0;

  /** `pick.stores` and `pick.pasta` override the suggestion, by unit id. */
  function storesWeek(game, pick = {}) {
    const rulings = { ...E.defaultRulings(), ...game.rulings }, [issues, add] = issueList(), hexes = [];
    const want = pick.stores || {}, wantPasta = pick.pasta || {};
    if ((game.supply || {}).week === game.gt) add("illegal", `Stores were already issued for Game-Turn ${game.gt}.`, "48.0 IV");
    else if (game.ops > 1) add("note", "Stores are issued before the first Operations Stage. If that was done before you set up this game, skip it until next Game-Turn.", "48.0 IV");
    const lost = Object.values(game.units).filter((u) => !isConvoy(u) && !validHex(hexOf(game, u)));
    if (lost.length) add("note", `${lost.length} unit${lost.length > 1 ? "s are" : " is"} not on the map and left out.`, null);

    const by = unitsByHex(game), held = Object.entries(game.places || {}).filter(([, p]) => p.guards), all = new Set([...by.keys(), ...held.map(([h]) => h)]);
    for (const hex of [...all].sort()) {
      const place = placeAt(game, hex);
      hexes.push({ hex, oasis: place.kind === "oasis", units: (by.get(hex) || { units: [] }).units, guards: (place.guards || 0) * 2, from: place.feed && place.feed !== hex ? place.feed : null, rows: [] });
    }
    // Guards fed from elsewhere draw first, and only from the dump itself (51.17).
    const afar = {}, claims = {};
    for (const h of hexes) if (h.guards) { const at = h.from || h.hex; if (placeAt(game, at).kind !== "oasis") claims[at] = (claims[at] || 0) + h.guards; }
    for (const h of hexes) if (h.guards && h.from) {
      const free = placeAt(game, h.from).kind === "oasis", dump = have(game, h.from, "stores") - (afar[h.from] || 0);
      h.sent = free ? h.guards : Math.min(h.guards, dump);
      if (!free) afar[h.from] = (afar[h.from] || 0) + h.sent;
      if (h.sent < h.guards) lacking(game, add, h.guards, h.from, `Guards at ${h.hex} need ${fmt(h.guards)} stores and the dump at ${h.from} can give ${fmt(h.sent)}.`, "51.17", claims);
    }
    for (const h of hexes) {
      const { hex, oasis, units } = h, need = new Map(units.map((u) => [u.id, storesNeed(u, rulings)]));
      h.dump = oasis ? Infinity : have(game, hex, "stores"); h.cargo = cargoOf(units, "stores"); h.have = h.dump + h.cargo;
      const here = h.from ? 0 : h.guards, after = h.have - (oasis ? 0 : afar[hex] || 0);
      if (after < here) lacking(game, add, here, hex, `${hex}: guards need ${fmt(here)} stores and there are ${fmt(after)}.`, "51.17", claims);
      let left = Math.max(0, after - here); h.fed = here ? Math.min(here, Math.max(0, after)) : 0;
      h.total = sum([...need.values()], (x) => x.full);
      const enough = left >= h.total, got = {};
      // Choices already made come first, if the stores cover them.
      for (const u of units) if (want[u.id]) {
        const x = need.get(u.id); let w = want[u.id];
        if (w !== "none" && x[w] > left) { add("illegal", `${hex}: not enough stores for ${u.name}, so it gets none.`, "51.21"); w = "none"; }
        got[u.id] = w; left -= w === "none" ? 0 : x[w];
        if (w === "half" && enough && x.half < x.full) add("illegal", `${hex}: half-rations are only for when stores do not go round. ${u.name} can have full rations.`, "51.23");
      }
      // Suggestion for the rest: full rations if they reach; otherwise feed as many units as possible, then raise some to full.
      const open = units.filter((u) => !want[u.id]).sort((a, b) => need.get(a.id).half - need.get(b.id).half);
      if (left >= sum(open, (u) => need.get(u.id).full)) for (const u of open) { got[u.id] = "full"; left -= need.get(u.id).full; }
      else {
        for (const u of open) { const x = need.get(u.id); if (x.half <= left) { got[u.id] = "half"; left -= x.half; } else got[u.id] = "none"; }
        for (const u of open) { const x = need.get(u.id); if (got[u.id] === "half" && x.full - x.half <= left) { got[u.id] = "full"; left -= x.full - x.half; } }
      }
      let water = have(game, hex, "water") + cargoOf(units, "water");
      h.waterHave = water;
      for (const u of units) {
        const x = need.get(u.id), g = got[u.id] === "half" && x.full === x.half ? "full" : got[u.id], pasta = eatsPasta(u); let gotPasta = false;
        if (pasta && g !== "none" && wantPasta[u.id] !== false && water >= 1) { water -= 1; gotPasta = true; }
        const short = g === "none" ? (u.short || 0) + 1 : 0;
        h.rows.push({ id: u.id, name: u.name, what: x.what, full: x.full, half: x.half, got: g, n: g === "none" ? 0 : x[g], short, pct: short && short % 2 === 0 ? short : 0, pasta, gotPasta,
          men: u.cls === "infantry" ? E.ownToe(u) : 0, coh: u.coh });
      }
      h.used = sum(h.rows, (r) => r.n) + h.fed; h.left = left; h.pasta = h.rows.filter((r) => r.gotPasta).length; h.enough = enough;
      // 51.22: every second Game-Turn in a row without stores costs infantry points, to the nearest whole.
      const hit = h.rows.filter((r) => r.pct && r.men);
      for (const r of h.rows) r.loss = 0;
      if (rulings.attrition === "hex") {
        for (const pct of new Set(hit.map((r) => r.pct))) {
          const list = hit.filter((r) => r.pct === pct), loss = Math.floor(sum(list, (r) => r.men) * pct / 100 + 0.5);
          E.spreadLoss(list.map((r) => ({ size: r.men })), loss).forEach((x, i) => { list[i].loss = x; });
        }
      } else for (const r of hit) r.loss = Math.floor(r.men * r.pct / 100 + 0.5);
    }
    const pct = rateFor(game, "weekly");
    const body = (n, lines) => {
      for (const h of hexes) if (h.guards && h.from) {
        if (placeAt(n, h.from).kind !== "oasis") E.takeStock(n, h.from, "stores", h.sent);
        lines.push(`Guards at ${h.hex}: ${fmt(h.sent)} stores from ${h.from}${h.sent < h.guards ? `, ${fmt(h.guards - h.sent)} short` : ""}`);
      }
      for (const h of hexes) {
        if (h.guards && !h.from) lines.push(`Guards at ${h.hex}: ${h.oasis ? "stores free in the oasis" : `${fmt(h.fed)} stores${h.fed < h.guards ? `, ${fmt(h.guards - h.fed)} short` : ""}`}`);
        const ids = h.units.map((u) => u.id), fed = h.rows.filter((r) => r.got !== "none");
        if (!h.oasis) pay(n, h.hex, ids, "stores", h.used);
        if (h.pasta) pay(n, h.hex, ids, "water", h.pasta);
        if (h.rows.length) lines.push(`${h.hex}: ${h.oasis ? "stores free in the oasis" : `${fmt(h.used)} stores used of ${fmt(h.have)}`}, ${fed.length} of ${h.rows.length} units supplied${h.pasta ? `, ${h.pasta} Pasta Points` : ""}`);
        for (const r of h.rows) {
          const u = n.units[r.id];
          u.short = r.short; u.flags.halfRations = r.got === "half"; u.flags.noPasta = r.pasta && !r.gotPasta;
          if (r.got === "none") { u.coh -= 1; lines.push(`${r.name}: no stores, turn ${r.short} in a row. Cohesion ${fmt(r.coh)} to ${fmt(u.coh)}`); }
          if (r.got === "half") lines.push(`${r.name}: half-rations`);
          if (u.flags.noPasta) lines.push(`${r.name}: no Pasta Point`);
          if (r.loss) { const was = E.oneFire(u); removeMen(u, r.loss); u.fuel = Math.min(u.fuel, Math.max(0, E.tankCapacity(u, rulings))); lines.push(`${r.name}: ${r.loss} TOE lost to hunger (${r.pct}% of ${fmt(r.men)})`); E.dropAmmo(u, was, lines); }
        }
      }
      evaporate(n, pct, rulings.evapTanks === "yes", lines);
      supplyOf(n).week = n.gt;
    };
    return action(game, `Stores for Game-Turn ${game.gt}`, issues, body, { hexes, pct });
  }
  function removeMen(u, loss) {
    for (const g of u.groups) if (!g.w) { const x = Math.min(loss, g.toe); g.toe -= x; loss -= x; }
  }

  /* ---------- water and prisoners, each Operations Stage (52.4, 52.5, 28.15) ---------- */
  /** Guards or prisoners go short: against the rules while another dump could feed them, and otherwise simply what happens. */
  function lacking(game, add, need, from, text, cite, claims = {}) {
    // `claims`: stores other camps draw from each dump in the same step. The unlimited sources have no stock line of their own.
    const all = new Set([...Object.keys(game.stocks), ...(game.side === "cw" ? REF.supply.unlimited : [])]), other = [...all].filter((h) => h !== from && isDump(game, h) && have(game, h, "stores") - (claims[h] || 0) >= need);
    if (other.length) add("illegal", `${text} Choose the nearest dump that has stores: ${other.slice(0, 3).join(", ")}${other.length > 3 ? " and others" : ""}.`, cite); else add("cost", `${text} No other dump has enough, so they go short.`, cite);
  }
  function waterStage(game, opts = {}) {
    const rulings = { ...E.defaultRulings(), ...game.rulings }, hot = game.weather.kind === "hot", k = hot ? 2 : 1, [issues, add] = issueList(), hexes = [];
    const done = (game.supply || {}).water === stageKey(game);
    if (done) add("note", "Water was already issued this stage. Only units that still need it are listed.", null);
    if (!game.weather.set) add("note", "The weather is not set yet. Hot weather doubles the need.", "29.35");
    const by = unitsByHex(game), places = Object.entries(game.places || {}).filter(([, p]) => p.prisoners);
    const feed = [], claims = {};
    for (const [hex, p] of places) { const at = p.feed || hex; if (placeAt(game, at).kind !== "oasis") claims[at] = (claims[at] || 0) + Math.ceil(p.prisoners / 5); }
    if ((game.supply || {}).prisoners !== stageKey(game)) for (const [hex, p] of places) {
      const from = p.feed || hex, need = Math.ceil(p.prisoners / 5), oasis = placeAt(game, from).kind === "oasis";
      const before = sum(feed.filter((f) => f.from === from), (f) => f.need), avail = oasis ? Infinity : have(game, from, "stores") - before;
      if (avail < need) lacking(game, add, need, from, `Prisoners at ${hex} need ${need} stores and ${from} has ${fmt(Math.max(0, avail))}.`, "28.15", claims);
      feed.push({ hex, from, need, oasis });
    }
    for (const [hex, { units, convoys }] of by) {
      let left = have(game, hex, "water") + cargoOf(units, "water"), drawn = 0; const rows = [];
      const one = (u, part) => {
        const men = part === "men", list = E.waterFor({ ...u, flags: { ...u.flags, noWater: false } }, hot, rulings), men1 = list.filter((x) => x.label === "Infantry unit");
        const m0 = sum(men1, (x) => x.n), paid = u.stage.waterPaid || 0, credit = Math.min(paid, m0), need = men ? m0 - credit : Math.max(0, sum(list, (x) => x.n) - m0 - (paid - credit));
        if (!need) return;
        const ok = left >= need && !(opts.skip || {})[`${u.id}|${part}`]; if (ok) left -= need;
        rows.push({ id: u.id, name: u.name, part, need, ok, credit, again: !!u.stage.went, dry: men && !ok ? (u.dry || 0) + (u.stage.went ? 0 : 1) : 0 });
      };
      for (const u of units) if (E.walks(u)) one(u, "men");
      for (const u of units) if (opts.vehicles || spent(u)) one(u, "vehicles");
      const used = sum(rows.filter((r) => r.ok), (r) => r.need), after = left;
      // Convoys share the dump, then use their own cargo; nobody else may (51.15).
      let dump = Math.max(0, have(game, hex, "water") - used); const start = dump;
      for (const u of convoys) if (spent(u)) {
        left = dump + (Number(u.cargo.water) || 0); const at = rows.length; one(u, "vehicles");
        const r = rows[at]; if (r) { r.convoy = true; if (r.ok) { drawn += start === Infinity ? r.need : Math.min(dump, r.need); dump = Math.max(0, dump - r.need); } }
      }
      left = after;
      if (rows.length) hexes.push({ hex, rows, have: have(game, hex, "water") + cargoOf(units, "water"), used, drawn, left, units, convoys: convoys.length });
    }
    if (!hexes.length && !feed.length) add("note", "Nothing needs water now.", null);
    const body = (n, lines) => {
      for (const f of feed) { const x = f.oasis ? 0 : pay(n, f.from, [], "stores", f.need); lines.push(`Prisoners at ${f.hex}: ${fmt(f.need - x)} stores from ${f.from}${x ? `, ${fmt(x)} short` : ""}`); }
      for (const h of hexes) {
        pay(n, h.hex, h.units.map((u) => u.id), "water", h.used);
        if (h.rows.some((r) => !r.convoy)) lines.push(`${h.hex}: ${fmt(h.used)} water issued of ${fmt(h.have)}`);
        for (const r of h.rows) if (r.convoy && r.ok) { pay(n, h.hex, [r.id], "water", r.need); lines.push(`${r.name}: ${fmt(r.need)} water at ${h.hex}`); }
        for (const r of h.rows) {
          const u = n.units[r.id];
          if (r.part === "vehicles") {
            if (r.ok) { if (!E.walks(u)) u.flags.noWater = false; u.stage.watered = true; u.stage.wateredTrucks = truckTotal(u); u.stage.waterPaid = !E.walks(u) || u.stage.men ? 0 : r.credit; } else { if (!E.walks(u)) u.flags.noWater = true; lines.push(`${r.name}: ${fmt(r.need)} short for its vehicles. They may not move or attack until they get it (52.51)`); }
            continue;
          }
          if (r.ok) { u.stage.waterPaid = Math.max(0, (u.stage.waterPaid || 0) - r.credit); u.stage.men = true; u.dry = 0; u.flags.noWater = false; continue; }
          u.flags.noWater = true; u.dry = r.dry; u.stage.went = true;
          const lose = !r.again && r.dry > 1 && E.ownToe(u) > 0, was = E.oneFire(u);
          if (lose) { removeMen(u, 1); u.fuel = Math.min(u.fuel, Math.max(0, E.tankCapacity(u, rulings))); }
          lines.push(`${r.name}: no water, stage ${r.dry} in a row${lose ? ". 1 TOE lost (52.53)" : ""}`);
          if (lose) E.dropAmmo(u, was, lines);
        }
      }
      supplyOf(n).water = stageKey(n); supplyOf(n).prisoners = stageKey(n);
    };
    return action(game, `Water for Game-Turn ${game.gt}, Operations Stage ${game.ops}`, issues, body, { hexes, feed, hot, k });
  }

  /* ---------- weather (29.34, 52.15) ---------- */
  function setWeather(game, weather) {
    const key = stageKey(game), again = weather.kind === "hot" && (game.supply || {}).hot === key;
    const body = (n, lines) => {
      n.weather = { ...weather, set: true };
      if (weather.kind === "hot" && !again) { evaporate(n, rateFor(n, "hot_weather"), false, lines, true); supplyOf(n).hot = key; }
      if (weather.kind === "rainstorm") for (const [hex, p] of Object.entries(n.places || {})) if (p.well === "depleted" && weather.maps.includes(hex[0])) { p.well = "ok"; lines.push(`The well at ${hex} fills again (52.15)`); }
    };
    return action(game, `Weather: ${weather.kind}${weather.maps.length ? ` on ${weather.maps.join(", ")}` : ""}`, [], body);
  }

  /* ---------- CP for supply work ---------- */
  function workIssues(game, u, cp, add, never, all) {
    const cpa = E.workCpa(game, u.id), rulings = { ...E.defaultRulings(), ...game.rulings }, who = E.inPlace(game, u.id).filter((m) => all || m.u.id === u.id), over = cpa == null ? 0 : Math.max(0, spent(u) + cp - cpa);
    if (isConvoy(u)) { if (cpa != null && over) add("illegal", `${u.name} has ${fmt(Math.max(0, cpa - spent(u)))} CP left and may never go past ${fmt(cpa)}.`, "53.22"); }
    else for (const { u: x } of who) {
      if (never && cpa != null && spent(x) + cp > cpa) add("illegal", `${x.name} may not go over its CPA for this. It has ${fmt(Math.max(0, cpa - spent(x)))} CP left.`, never);
      else if (E.cohLoss(x, cpa, cp)) add("cost", `${x.name} goes over its CPA of ${fmt(cpa)}: ${fmt(E.cohLoss(x, cpa, cp))} Disorganization.`, "6.21");
    }
    if (cp && !isConvoy(u)) for (const m of who) {
      const limit = E.ceilingFor(m.u, m.p, cpa, rulings, true);
      if (limit && cp > limit.left) add("illegal", `${m.u.name} may spend ${fmt(limit.left)} more CP; this needs ${fmt(cp)}. ${limit.why}`, null);
    }
    if (cp) {
      const water = sum(who, (m) => Math.max(0, sum(E.waterFor(m.u, game.weather.kind === "hot", rulings).filter((x) => x.label !== "Infantry unit"), (x) => x.n) - (m.u.stage.waterPaid || 0)));
      if (water) add("note", `Vehicles that use CP need water. Issue ${fmt(water)} to ${u.name} on the Water page, unless it also moves this stage.`, "52.42");
    }
  }
  function workCp(n, game, id, cp, lines, cpa = E.workCpa(game, id), half = "own") {
    if (!cp) return;
    const old = game.units[id], u = n.units[id], dp = isConvoy(old) ? 0 : E.cohLoss(old, cpa, cp);
    u.stage[half] += cp; u.coh -= dp;
    const m = E.inPlace(game, id).find((x) => x.u.id === id), rode = half === "own" ? "rode" : "rodeEnemy";
    if (m && E.rides(m)) u.stage[rode] = (u.stage[rode] || 0) + cp;
    lines.push(`${u.name}: ${fmt(cp)} CP${dp ? `, ${fmt(dp)} Disorganization` : ""}`);
  }
  /** Shared opening checks: the unit exists and stands in the hex. */
  function presence(game, id, hex, add) {
    const u = game.units[id];
    if (!u) add("stop", "Choose a unit first.");
    else if (hexOf(game, u) !== hex) add("stop", `${u.name} is not in ${hex}.`);
    return u;
  }

  /* ---------- dumps (24.9, 54.1) ---------- */
  /** A constructed dump, or a working air facility of ours, which serves as one (36.17, 36.2). */
  const isDump = (game, hex) => placeAt(game, hex).dump === "real" || [false, true].some((boat) => ((E.airField(game, hex, boat) || {}).level || 0) > 0);
  /** Points a hex may hold, or null for no limit (54.13). */
  function capacity(game, hex) {
    const p = placeAt(game, hex);
    if (p.kind === "city" || E.endless(game, hex)) return null;
    if (!isDump(game, hex)) return p.kind === "oasis" ? { ...S.dumpCap.non_dump, stores: S.dumpCap.other_terrain.stores, water: S.dumpCap.other_terrain.water } : S.dumpCap.non_dump;
    return p.kind === "village" ? S.dumpCap.village : S.dumpCap.other_terrain;
  }
  function buildDump(game, { id, hex, dummy }) {
    const [issues, add] = issueList(), u = presence(game, id, hex, add), p = placeAt(game, hex);
    if (u) {
      if (E.jobsAt(game, hex).some((j) => j.kind === "fort" && E.jobActive(game, j))) add("illegal", `A fortification is going up at ${hex}, and nothing else may be built there.`, "24.46");
      if (p.kind === "city") add("illegal", `${hex} is a Major City, which is already a dump.`, "54.11");
      else if (p.dump === "real") add("illegal", `${hex} already has a dump.`, null);
      if (dummy) { const all = new Set([...Object.keys(game.places || {}), ...Object.keys(game.stocks)]), n = (k) => [...all].filter((h) => { const q = placeAt(game, h); return q.kind !== "city" && q.dump === k; }).length, fake = n("dummy"), real = n("real"); if (2 * (fake + 1) > real) add("illegal", `There may be at most half as many dummy dumps as real ones. You have ${fmt(real)} real and ${fmt(fake)} dummy.`, "24.17"); }
      if (E.toeOf(u) < 1) add("illegal", `${u.name} has no TOE point to do the work.`, "24.9");
      workIssues(game, u, 3, add);
      const here = Object.values(game.units).filter((x) => !isConvoy(x) && hexOf(game, x) === hex), avail = have(game, hex, "stores") + cargoOf(here, "stores");
      if (!dummy && avail < 20) add("stop", `A dump takes 20 stores. ${hex} has ${fmt(avail)}, not counting convoys.`, "24.9");
    }
    return action(game, `${u ? u.name : "?"}: ${dummy ? "dummy dump" : "supply dump"} at ${hex}`, issues, (n, lines) => {
      workCp(n, game, id, 3, lines); stockOf(n, hex); placeOf(n, hex).dump = dummy ? "dummy" : "real";
      if (!dummy) { pay(n, hex, Object.values(n.units).filter((x) => !isConvoy(x) && hexOf(n, x) === hex).map((x) => x.id), "stores", 20); lines.push("20 stores used"); }
    });
  }
  const GUNS = ["artillery", "anti_tank", "anti_air"];
  /** Blow a dump. `extra` is 0, 1 or 2 further thirds of the CPA, announced before rolling (54.14, 54.17). */
  function blowDump(game, { id, hex, retreat = false, extra = 0, division = false, captured = false, far = false, die }) {
    const [issues, add] = issueList(), tried = `${stageKey(game)}${retreat ? "/enemy" : ""}`, u = presence(game, id, hex, add), p = placeAt(game, hex), st = game.stocks[hex] || E.noStock(), total = sum(SUPPLIES, (s) => (st[s] || 0) + E.landedOf(game, hex, s));
    let cost = 0, mod = 0; const mods = [];
    const m = (x, why) => { mod += x; mods.push(`${x > 0 ? "+" : "\u2212"}${Math.abs(x)} ${why}`); };
    if (u) {
      const base = Math.min(...E.membersOf(game, u.id).map((x) => E.profile(x).base || 10)); cost = Math.ceil((1 + extra) * base / 3 - 1e-9);
      if (!total) add("stop", `${hex} holds no supplies.`);
      if (E.endless(game, hex)) add("stop", "This is an unlimited source. There is no stock to destroy.");
      if (GUNS.includes(u.cls) || isConvoy(u)) add("illegal", `${u.name} is a gun unit or a convoy and may not blow a dump.`, "54.14");
      if (p.blown === tried || (!retreat && p.blown === stageKey(game))) add("illegal", "One attempt was already made on this dump in this half of the stage. Only one is allowed in each player's turn.", "54.14");
      if (retreat) { if (extra) add("illegal", "A unit that retreats before assault may spend only one third of its CPA on this.", "54.14"); add("cost", `${u.name} must leave ${hex}, whatever the result. Plan the retreat next.`, "54.14"); }
      workIssues(game, u, cost, add, "54.14", true);
      const here = E.sum(E.membersOf(game, u.id), (x) => (x.hq ? 0 : x.sp));
      if (extra) m(extra, "extra CP");
      if (division) m(1, "full division"); else if (Math.max(E.spOf(game, u), u.hq ? 0 : here) <= 1) m(-1, "one Stacking Point or less");
      if (p.kind === "city") m(-2, "Major City"); else if (total <= 500) m(1, "500 points or fewer"); else if (total >= 4000) m(-1, "4,000 points or more");
      if (captured) m(1, "just captured"); else if (far) m(-1, "enemy 20 CP away or more");
    }
    const pctOf = (d) => S.demolition[Math.max(-2, Math.min(8, d + mod))], results = [1, 2, 3, 4, 5, 6].map(pctOf);
    if (!roll(die)) add("stop", "Roll one die for the demolition.");
    return action(game, `${u ? u.name : "?"} blows the dump at ${hex}`, issues, (n, lines) => {
      const cpa = E.workCpa(game, id); for (const m of E.membersOf(game, id)) workCp(n, game, m.id, cost, lines, cpa, retreat ? "enemy" : "own");
      const pct = pctOf(die), s0 = stockOf(n, hex), gone = {};
      for (const s of SUPPLIES) { const x = Math.min(s0[s], Math.ceil(s0[s] * pct / 100 - 1e-9)); if (x) { gone[s] = x; E.takeStock(n, hex, s, x); } }
      E.loseLanded(n, hex, pct, lines); placeOf(n, hex).blown = tried;
      lines.push(`Roll ${die}, ${mod >= 0 ? "+" : "\u2212"}${Math.abs(mod)}: ${pct}% destroyed${pct ? `, ${amount(gone)}` : ""}`);
    }, { cost, mods, results, average: sum(results) / 6 });
  }

  /* ---------- loading and hand-off (53.24, 53.25, 6.3) ---------- */
  const freshAt = (game, hex, s) => ((game.fresh || {})[hex] || []).filter((b) => b.s === s && b.n > 0);
  const truckCpa = (u) => { const t = TRUCKS.filter((x) => u.trucks[x] > 0); return t.length ? Math.min(...t.map((x) => (isConvoy(u) ? (x === "light" ? 40 : 30) : REF.trucks[x].cpaInf))) : 0; };
  /** Split what is loaded into stock that rested here and stock another truck brought this stage. */
  function pickBatches(game, hex, s, want) {
    const list = freshAt(game, hex, s), rested = Math.max(0, have(game, hex, s) - sum(list, (b) => b.n)), out = [];
    let left = want - Math.min(want, rested);
    for (const b of [...list].sort((a, b2) => (a.cp - a.cap) - (b2.cp - b2.cap))) { if (left <= 0) break; const x = Math.min(left, b.n); out.push({ b, n: x }); left -= x; }
    return out;
  }
  function transfer(game, { id, hex, dir, amounts, free }) {
    const [issues, add] = issueList(), u = presence(game, id, hex, add), load = dir === "load", cp = free ? 0 : 2, p = placeAt(game, hex);
    const list = SUPPLIES.filter((s) => amounts[s] > 0), taken = [];
    if (!list.length) add("stop", "Enter how much to move.");
    if (u && list.length) {
      if (!truckTotal(u) && !(E.oneFire(u) && list.every((s) => s === "ammo"))) add("stop", `${u.name} has no trucks.`);
      if (!truckTotal(u) && load && E.oneFire(u)) add("note", `Its men can carry ${fmt(E.oneFire(u))} ammunition, enough to fire once.`, "50.17");
      workIssues(game, u, cp, add);
      if (free && spent(u)) add("illegal", "Loading is free only in the Supply Distribution Segment, before the unit spends CP.", "53.24");
      if (load) {
        const source = list.every((s) => s === "water") && (E.piped(game, hex) || amounts.water <= (p.drawn || 0));      // 52.13, 52.23
        if (isConvoy(u) && p.dump !== "real" && !E.endless(game, hex) && !source && !(p.kind === "oasis" && list.every((s) => s === "stores" || s === "water"))) add("illegal", `Convoy trucks may load only at a constructed dump, and ${hex} has none.`, "24.9");
        const after = { ...u.cargo };
        for (const s of list) {
          const there = have(game, hex, s); after[s] = (Number(after[s]) || 0) + amounts[s];
          if (there < amounts[s]) add("stop", `${hex} has ${fmt(there)} ${NAMES[s]}.`);
          else if (there !== Infinity) taken.push(...pickBatches(game, hex, s, amounts[s]));
        }
        if (p.kind === "oasis" && list.includes("stores") && have(game, hex, "stores") >= amounts.stores) add("note", "Oasis stores are free only for units in the oasis. Only stores in the dump can be loaded.", "52.3");
        const top = topOf(game, u);
        const lost = E.formation(game, [top.id]).members.filter(E.rides).map((m) => m.u.name), still = new Set(E.formation({ ...game, units: { ...game.units, [id]: { ...u, cargo: after } } }, [top.id]).members.filter(E.rides).map((m) => m.u.name)), walk = lost.filter((x) => !still.has(x));
        if (walk.length) add("cost", `This fills trucks that carry men, so ${walk.slice(0, 3).join(", ")}${walk.length > 3 ? ` and ${walk.length - 3} more` : ""} will walk.`, "8.95, 53.11");
        if (E.loadOf(u, after) > 1 + 1e-9) add("illegal", `The trucks of ${u.name} cannot hold all that.`, "54.2");
        for (const { b } of taken) {
          if (b.cap === 0) { add("illegal", "Supplies that came by rail may not move again this stage.", "54.35"); break; }
          if (b.cp + cp > b.cap) { add("illegal", `Some of this was already carried ${fmt(b.cp)} CP this stage and may go no further than ${fmt(b.cap)}.`, "53.25"); break; }
        }
      } else {
        const cap = capacity(game, hex);
        for (const s of list) {
          if ((u.cargo[s] || 0) < amounts[s]) add("stop", `${u.name} carries ${fmt(u.cargo[s] || 0)} ${NAMES[s]}.`);
          const there = (Number((game.stocks[hex] || {})[s]) || 0) + E.landedOf(game, hex, s);
          if (cap && there + amounts[s] > cap[s]) add("illegal", `${hex} may hold ${fmt(cap[s])} ${NAMES[s]}${isDump(game, hex) ? "" : " without a dump"}; it would have ${fmt(there + amounts[s])}.`, "54.13");
        }
        if (u.stage.lag != null && spent(u) + cp + u.stage.lag > u.stage.cargoCap) add("illegal", "Unloading would take this cargo past the CPA of the first truck that carried it.", "53.25");
      }
    }
    return action(game, `${u ? u.name : "?"} ${load ? "loads" : "unloads"} at ${hex}: ${amount(amounts)}`, issues, (n, lines) => {
      const x = n.units[id], before = spent(x);
      if (load) {
        n.fresh = n.fresh || {};
        if (!SUPPLIES.some((s) => x.cargo[s] > 0)) { delete x.stage.lag; delete x.stage.cargoCap; }
        for (const { b, n: k } of taken) {
          const real = (n.fresh[hex] || []).find((y) => y.s === b.s && y.cp === b.cp && y.cap === b.cap); if (real) real.n -= k;
          const lag = b.cp - before; x.stage.lag = x.stage.lag == null ? lag : Math.max(x.stage.lag, lag); x.stage.cargoCap = Math.min(x.stage.cargoCap == null ? Infinity : x.stage.cargoCap, b.cap);
        }
        if (taken.length) n.fresh[hex] = n.fresh[hex].filter((y) => y.n > 0);
        for (const s of list) { E.takeStock(n, hex, s, amounts[s]); x.cargo[s] = (Number(x.cargo[s]) || 0) + amounts[s]; }
      }
      workCp(n, game, id, cp, lines);
      if (!load) {
        const st = stockOf(n, hex), moved = spent(x) > cp || x.stage.lag != null || x.stage.moved;
        if (p.dump !== "real") lines.push(`${hex} has no constructed dump, so convoys cannot load there`);
        for (const s of list) {
          x.cargo[s] -= amounts[s]; st[s] = (Number(st[s]) || 0) + amounts[s];
          if (moved) { n.fresh = n.fresh || {}; const at = (n.fresh[hex] = n.fresh[hex] || []), b = { s, cp: spent(x) + (x.stage.lag || 0), cap: x.stage.cargoCap == null ? truckCpa(x) : x.stage.cargoCap }, same = at.find((y) => y.s === s && y.cp === b.cp && y.cap === b.cap); if (same) same.n += amounts[s]; else at.push({ ...b, n: amounts[s] }); }
        }
        if (!SUPPLIES.some((s) => x.cargo[s] > 0)) { delete x.stage.lag; delete x.stage.cargoCap; }
      }
    }, { cp });
  }
  /** Truck Points needed for a load if one type of truck carries it; each point holds one kind of supply. */
  function trucksFor(amounts) {
    return Object.fromEntries(TRUCKS.map((t) => [t, sum(SUPPLIES, (s) => Math.ceil((amounts[s] || 0) / REF.trucks[t].cap[s]))]));
  }

  /* ---------- convoys (53) ---------- */
  function makeConvoy(id, name, trucks, hex, side) {
    return { id, ref: null, name, side, nat: "", code: null, cls: "convoy", hq: false, eng: false, morale: null, max: null, mob: "motorized", sp: 0, spGuess: false, cpaSet: null, groups: [], gap: false,
      hex, parent: null, trucks: { light: 0, medium: 0, heavy: 0, ...trucks }, cargo: E.noStock(), coh: 0, fuel: 0, note: "", stage: E.emptyStage(), flags: E.emptyFlags() };
  }
  /** The first of "Name", "Name 2", ... that no unit has yet. */
  function freeName(game, base, from = 2) {
    const used = new Set(Object.values(game.units).map((u) => u.name)); if (!used.has(base)) return base;
    while (used.has(`${base} ${from}`)) from++;
    return `${base} ${from}`;
  }
  const nextConvoy = (game) => { let i = 1; const used = new Set(Object.values(game.units).map((u) => u.name)); while (used.has(`Convoy ${i}`)) i++; return `Convoy ${i}`; };
  function newConvoy(game, { name, trucks, hex }) {
    const [issues, add] = issueList(), total = sum(TRUCKS, (t) => trucks[t] || 0);
    if (!total) add("stop", "Enter how many Truck Points it has.");
    if (!validHex(hex)) add("stop", "Enter the hex it is in, such as C4807.");
    return action(game, `New convoy: ${name}`, issues, (n, lines) => {
      const u = makeConvoy(`u${++n.seq}`, name, trucks, hex, n.side); u.fuel = E.tankCapacity(u, n.rulings); n.units[u.id] = u; lines.push(`${total} Truck Points at ${hex}, full tanks`);
    });
  }
  /** Move Truck Points between units and convoys. Attached trucks change hands in the Organization Phase (53.11, 8.97);
   *  convoys split and join freely in the Truck Convoy Phase, taking CP, Breakdown Points and cargo with them (8.98). `to` may be "new". */
  function reassign(game, { from, to, trucks, cargo = {}, name }) {
    const [issues, add] = issueList(), a = game.units[from], split = to === "new", list = TRUCKS.filter((t) => trucks[t] > 0), load = SUPPLIES.filter((s) => cargo[s] > 0);
    const b = split && a ? { ...makeConvoy("new", name || freeName(game, `${a.name.replace(/, part( \d+)?$/, "")}, part`), {}, hexOf(game, a), a.side), ...(validHex(hexOf(game, a)) ? {} : Object.fromEntries(["camp", "trip"].filter((k) => topOf(game, a)[k]).map((k) => [k, E.clone(topOf(game, a)[k])]))) } : game.units[to], free = a && b && isConvoy(a) && isConvoy(b);
    if (!a || !b || a === b) add("stop", "Choose two different units.");
    else {
      if (split && !isConvoy(a)) add("illegal", "Trucks leaving a unit become a convoy only in the Organization Phase.", "8.97");
      if (!E.samePlace(game, a, b)) add("stop", "They must be in the same hex, or the same place off the map.");
      if (!list.length) add("stop", "Enter how many Truck Points to move.");
      for (const t of list) if (trucks[t] > a.trucks[t]) add("stop", `${a.name} has ${fmt(a.trucks[t])} ${t} Truck Points.`);
      if (!free && (spent(a) || spent(b))) add("illegal", "Attached trucks change hands only in the Organization Phase, before anyone spends CP.", "53.11, 8.97");
      if (!isConvoy(a) && a.coh <= -5) add("illegal", `${a.name} is at Cohesion ${fmt(a.coh)} and may not give up trucks by choice.`, "53.23");
      if (load.length && !free) add("stop", "Cargo goes along only between convoys. Unload it instead.");
      for (const s of load) if (cargo[s] > (a.cargo[s] || 0)) add("stop", `${a.name} carries ${fmt(a.cargo[s] || 0)} ${NAMES[s]}.`);
      const rest = Object.fromEntries(TRUCKS.map((t) => [t, a.trucks[t] - (trucks[t] || 0)])), kept = Object.fromEntries(SUPPLIES.map((s) => [s, (a.cargo[s] || 0) - (cargo[s] || 0)]));
      if (E.loadOf(a, kept, rest) > 1 + 1e-9) add("illegal", `The trucks left with ${a.name} cannot hold its cargo. ${free ? "Send more of it along, or unload first." : "Unload first."}`, "54.2");
      if (load.length && E.truckLoad(Object.fromEntries(SUPPLIES.map((s) => [s, (b.cargo[s] || 0) + (cargo[s] || 0)])), Object.fromEntries(TRUCKS.map((t) => [t, (b.trucks[t] || 0) + (trucks[t] || 0)]))) > 1 + 1e-9) add("illegal", `The trucks of ${b.name} cannot hold all that.`, "54.2");
    }
    return action(game, a && b ? `Trucks from ${a.name} to ${b.name}` : "Trucks", issues, (n, lines) => {
      const x = n.units[from]; let y = n.units[to];
      if (split) { y = E.clone({ ...b, id: `u${++n.seq}` }); n.units[y.id] = y; }
      const moved = sum(list, (t) => trucks[t]);
      for (const z of [x, y]) z.stage.wateredTrucks = Math.min(z.stage.wateredTrucks || 0, truckTotal(z));
      const wet = Math.min(moved, x.stage.wateredTrucks), legs = [E.legsOf(x), E.legsOf(y)];
      for (const t of list) {
        const room = E.tankCapacity(x, n.rulings), tank = room ? Math.min(x.fuel, Math.round(Math.min(x.fuel, room) * trucks[t] * REF.trucks[t].tank / room)) : 0;       // every tank is equally full (49.14)
        x.trucks[t] -= trucks[t]; y.trucks[t] += trucks[t]; x.fuel -= tank; y.fuel += tank;
      }
      if (x.stage.boxed) y.stage.boxed = true;                                             // 8.88 goes with the trucks
      x.stage.wateredTrucks = (x.stage.wateredTrucks || 0) - wet; y.stage.wateredTrucks = (y.stage.wateredTrucks || 0) + wet;
      if (free) {
        // Whoever joins counts as having done the most that any of the trucks did.
        const p = x.stage, q = y.stage, px = spent(x), py = spent(y), carried = [];
        if (SUPPLIES.some((s) => y.cargo[s] > 0) && (q.lag != null || py)) carried.push([py + (q.lag || 0), q.cargoCap == null ? truckCpa(y) : q.cargoCap]);
        if (load.length && (p.lag != null || px)) carried.push([px + (p.lag || 0), p.cargoCap == null ? truckCpa(game.units[from]) : p.cargoCap]);
        for (const k of ["own", "enemy", "bp", "bpLight", "moveCp"]) q[k] = Math.max(q[k] || 0, p[k] || 0);
        for (const [k, v] of Object.entries(p.cols)) q.cols[k] = Math.max(v, q.cols[k] || 0);
        q.moved = q.moved || p.moved;
        // Fuel is owed by each truck for its own movement, so the paid CP stay with the trucks (49.13).
        let k = moved; const go = [];
        for (const g of legs[0]) { const m = Math.min(k, g.n); if (m) go.push({ n: m, cp: g.cp }); g.n -= m; k -= m; }
        p.legs = legs[0].filter((g) => g.n > 0); q.legs = [...legs[1], ...go];
        for (const s of load) { x.cargo[s] -= cargo[s]; y.cargo[s] = (y.cargo[s] || 0) + cargo[s]; }
        if (carried.length) { q.lag = Math.max(...carried.map((c) => c[0])) - spent(y); q.cargoCap = Math.min(...carried.map((c) => c[1])); }
        if (!SUPPLIES.some((s) => x.cargo[s] > 0)) { delete p.lag; delete p.cargoCap; }
      }
      lines.push(`${list.map((t) => `${fmt(trucks[t])} ${t}`).join(", ")}${load.length ? `, with ${amount(cargo)}` : ""}`);
    });
  }

  /* ---------- wells (52.1) ---------- */
  function wellAction(game, { id, hex, what, die, second, free }) {
    const [issues, add] = issueList(), u = presence(game, id, hex, add), p = placeAt(game, hex), cp = what === "sweeten" ? 5 : what === "draw" && free ? 0 : 1;
    if (p.kind !== "village" && p.kind !== "bir") add("stop", p.kind === "city" || p.kind === "oasis" ? "Water here is unlimited. Load it straight onto trucks; it cannot be poisoned." : `${hex} has no well. Mark it as a village or bir if your map shows one.`, "52.11");
    if (!roll(die)) add("stop", "Roll one die.");
    const table = p.kind === "village" || p.kind === "bir" ? S.wells[p.kind][die] : null;
    if (what === "draw" && table && table[1] && p.well === "ok" && !roll(second)) add("stop", "This result needs a second die: a 1 empties the well.", "52.13");
    if (u) workIssues(game, u, cp, add, what === "sweeten" ? "52.17" : null);
    if (free && u && spent(u)) add("illegal", "Drawing is free only in the Organization Phase, before the unit spends CP.", "6.3");
    if (what === "draw" && p.drew === stageKey(game) && { ...E.defaultRulings(), ...game.rulings }.wellDraw === "once") add("illegal", "Water was already drawn from this well this stage.", "52.13");
    if (what === "poison" && p.tried === stageKey(game)) add("illegal", "Poisoning already failed here this stage.", "52.16");
    if (what === "sweeten" && p.well !== "poisoned") add("stop", "This well is not poisoned.");
    return action(game, `${u ? u.name : "?"} ${{ draw: "draws water", poison: "tries to poison the well", sweeten: "tries to sweeten the well" }[what]} at ${hex}`, issues, (n, lines) => {
      workCp(n, game, id, cp, lines); const q = placeOf(n, hex);
      if (what === "draw") q.drew = stageKey(n);
      if (what === "poison") { if (die === 1) { q.well = "poisoned"; lines.push(`Roll ${die}: poisoned`); } else { q.tried = stageKey(n); lines.push(`Roll ${die}: failed`); } return; }
      if (what === "sweeten") { if (die <= 3) { q.well = "ok"; lines.push(`Roll ${die}: the water is good again`); } else lines.push(`Roll ${die}: failed`); return; }
      if (p.well !== "ok") { lines.push(`The well is ${p.well}. No water`); return; }
      const st = stockOf(n, hex);
      const cap = capacity(n, hex), limit = isDump(n, hex) && cap ? cap.water : Infinity, kept = E.piped(n, hex) ? 0 : Math.max(0, Math.min(table[0], limit - (st.water || 0)));
      st.water = (st.water || 0) + kept; q.drawn = (q.drawn || 0) + kept;
      lines.push(`Roll ${die}: ${table[0]} water${kept < table[0] ? `, ${fmt(kept)} kept (the dump is full)` : ""}`);
      if (placeAt(n, hex).dump !== "real") lines.push("There is no dump here. Use it or load it this stage; the rest is lost");
      if (table[1]) { if (second === 1) { q.well = "depleted"; lines.push("Second die 1: the well is empty until it rains"); } else lines.push(`Second die ${second}: the well holds`); }
    });
  }

  /* ---------- railroad (54.3, 54.4) ---------- */
  const monthOf = (gt) => E.dateOf(gt).replace(/\s+[IV]+\s+/, " ");
  function railMove(game, { from, to, s, n: points, dir }) {
    const [issues, add] = issueList(), sup = game.supply || {}, used = E.railUsed(game);
    const cw = game.side === "cw", tons = cw ? 1500 : Math.min(1500, 300 * (sup.sets || 0)), most = Math.floor(tons / S.tons[s] + 1e-9);
    if (!validHex(from) || !validHex(to) || from === to) add("stop", "Enter two different railroad hexes.");
    if (!(points > 0)) add("stop", "Enter how much to send.");
    E.trainIssues(game, from, to, dir, add);
    if (s === "water") add("stop", "Water does not go by rail. Working railroad hexes are pipelines.", "54.33");
    if (points > most) add("illegal", `The limit is ${fmt(most)} ${NAMES[s]} (${fmt(tons)} tons).`, "54.32");
    if (validHex(from) && have(game, from, s) < points) add("stop", `${from} has ${fmt(have(game, from, s))} ${NAMES[s]}.`);
    const brought = validHex(from) && points > 0 && have(game, from, s) !== Infinity ? pickBatches(game, from, s, points) : [];
    if (brought.some(({ b }) => b.cap === 0)) add("illegal", "Supplies that came by rail may not move again this stage.", "54.35");
    const cap = validHex(to) ? capacity(game, to) : null, there = (Number((game.stocks[to] || {})[s]) || 0) + E.landedOf(game, to, s);
    if (cap && there + points > cap[s]) add("illegal", `${to} may hold ${fmt(cap[s])} ${NAMES[s]}; it would have ${fmt(there + points)}.`, "54.13");
    return action(game, `Railroad ${dir}: ${fmt(points)} ${NAMES[s]}, ${from} to ${to}`, issues, (n, lines) => {
      for (const { b, n: k } of brought) { const x = n.fresh[from].find((y) => y.s === b.s && y.cp === b.cp && y.cap === b.cap); x.n -= k; }
      E.takeStock(n, from, s, points);
      const st = stockOf(n, to);
      st[s] = (Number(st[s]) || 0) + points;
      n.fresh = n.fresh || {}; (n.fresh[to] = n.fresh[to] || []).push({ s, n: points, cp: 0, cap: 0 });
      supplyOf(n).rail = { ...used, [dir]: true }; lines.push(`${fmt(points * S.tons[s])} of ${fmt(tons)} tons. It may be used on arrival but not moved again this stage`);
    }, { most, tons });
  }
  function closeRail(game) {
    const month = monthOf(game.gt), [issues, add] = issueList(), sup = game.supply || {};
    if ((sup.closed || {})[month]) add("stop", `The railroad was already closed for a stage in ${month}.`);
    if (sup.rail && sup.rail.at === stageKey(game)) add("illegal", "The railroad has already run this stage.", "54.34");
    return action(game, `Railroad closed this stage, for ${month}`, issues, (n) => { const x = supplyOf(n); x.closed = { ...(x.closed || {}), [month]: stageKey(n) }; });
  }

  /** Axis rolling stock: each set carries 300 tons a stage for the rest of the game (54.43). */
  function rollingStock(game, { hex }) {
    const [issues, add] = issueList();
    if (game.side === "cw") add("stop", "Only the Axis has to buy rolling stock.");
    if (!validHex(hex)) add("stop", "Enter the hex the supplies come from.");
    else if (have(game, hex, "stores") < 250 || have(game, hex, "fuel") < 100) add("stop", `This takes 250 stores and 100 fuel. ${hex} has ${fmt(have(game, hex, "stores"))} and ${fmt(have(game, hex, "fuel"))}.`, "54.43");
    if (!E.railRecorded(game)) add("note", "The Axis must control at least five railroad hexes in a row. No line is recorded, so check that on your map.", "54.41");
    else { const net = E.railNet(game); if (net.run < 5) add("illegal", `The Axis must control at least five railroad hexes in a row. It holds ${net.run}.`, "54.41"); if (validHex(hex) && !net.partOf(hex)) add("illegal", `Bring the supplies to a working railroad hex you hold. ${hex} is not one.`, "54.43"); }
    return action(game, `Rolling stock from ${hex}`, issues, (n, lines) => { E.takeStock(n, hex, "stores", 250); E.takeStock(n, hex, "fuel", 100); const x = supplyOf(n); x.sets = (x.sets || 0) + 1; lines.push(`The Axis railroad can now carry ${fmt(Math.min(1500, 300 * x.sets))} tons a stage`); });
  }

  /** Take an enemy dump: a third of the ammunition, half the stores and all the fuel can be used (50.16, 51.16, 49.19). */
  function capture(game, { hex, amounts }) {
    const [issues, add] = issueList();
    if (!validHex(hex)) add("stop", "Enter the hex of the dump.");
    if (!SUPPLIES.some((s) => amounts[s] > 0)) add("stop", "Enter what the enemy had there.");
    if (amounts.water > 0) add("note", "The rules give no share for captured water. All of it is kept.", null);
    const got = { ammo: Math.ceil((amounts.ammo || 0) / 3 - 1e-9), fuel: amounts.fuel || 0, stores: Math.ceil((amounts.stores || 0) / 2 - 1e-9), water: amounts.water || 0 };
    return action(game, `Captured the dump at ${hex}`, issues, (n, lines) => {
      const st = stockOf(n, hex); placeOf(n, hex).dump = "real";
      for (const s of SUPPLIES) st[s] = (Number(st[s]) || 0) + got[s];
      lines.push(`Of ${amount(amounts)}, usable: ${amount(got) || "nothing"}`);
    }, { got });
  }

  /** The other side of a capture: what the enemy finds, to be entered in their book, and our dump is gone. */
  function dumpLost(game, { hex }) {
    const [issues, add] = issueList(), ok = validHex(hex), p = ok ? placeAt(game, hex) : {}, st = (ok && game.stocks[hex]) || {}, had = Object.fromEntries(SUPPLIES.map((s) => [s, (Number(st[s]) || 0) + (ok ? E.landedOf(game, hex, s) : 0)]));
    if (!ok) add("stop", "Enter the hex of the dump."); else if (!SUPPLIES.some((s) => had[s] > 0) && !["real", "dummy"].includes(p.dump)) add("stop", `We have no dump at ${hex}.`);
    const men = ok ? Object.values(game.units).filter((u) => hexOf(game, u) === hex && u.cls !== "convoy" && !u.rp && E.toeOf(u) > 0) : []; if (men.length) add("illegal", `${men[0].name}${men.length > 1 ? ` and ${men.length - 1} more are` : " is"} still there. Record what became of them first.`);
    if (p.guards > 0 || p.prisoners > 0) add("cost", "The guards and prisoners here go with it. Move them first if they got away.");
    return action(game, `Dump at ${hex || "?"} lost to the enemy`, issues, (n, lines) => {
      const q = placeOf(n, hex); if (p.guards > 0) lines.push(`${fmt(p.guards)} Guard Points are lost with it`); if (p.prisoners > 0) lines.push(`${fmt(p.prisoners)} Prisoner Points go free`); if (p.guards > 0) q.guards = 0; if (p.prisoners > 0) q.prisoners = 0;
      if (n.stocks[hex]) n.stocks[hex] = E.noStock(); if (n.fresh) delete n.fresh[hex]; E.loseLanded(n, hex, 100, []); placeOf(n, hex).dump = "none";
      lines.push(p.dump === "dummy" ? "It was a dummy. The enemy finds nothing." : `The enemy finds ${amount(had) || "nothing"}. Enter that under Capture an enemy dump in their book.`);
    }, { had });
  }

  /** What one truck type needs to bring a load over a route of `cp` CP, there and back (53.22, 54.2). */
  function convoyPlan({ amounts, cp, hot }) {
    const need = trucksFor(amounts);
    return TRUCKS.filter((t) => need[t]).map((t) => {
      const cpa = t === "light" ? 40 : 30, tp = need[t], burn = tp * REF.trucks[t].fuel * Math.ceil(cp / 5 - 1e-9);
      const out = Math.max(1, Math.ceil((cp + 4) / cpa - 1e-9)), round = Math.max(1, Math.ceil((2 * cp + 4) / cpa - 1e-9));
      return { truck: t, tp, cpa, burn, burnBack: 2 * burn, water: tp * (hot ? 2 : 1), out, round, net: amounts.fuel ? Math.max(0, amounts.fuel - 2 * burn) : null };
    });
  }

  /* ---------- forecast ---------- */
  /** How long the supplies in each hex last if nothing arrives. */
  function forecast(game) {
    const rulings = { ...E.defaultRulings(), ...game.rulings }, weekly = rateFor(game, "weekly"), out = [];
    const by = unitsByHex(game), held = {};
    for (const [hex, p] of Object.entries(game.places || {})) if (p.guards || p.prisoners) held[p.feed || hex] = (held[p.feed || hex] || 0) + 2 * (p.guards || 0) + 3 * Math.ceil((p.prisoners || 0) / 5);
    const hexes = new Set([...by.keys(), ...Object.keys(game.stocks), ...Object.keys(held)]);
    for (const hex of [...hexes].sort()) {
      const { units, convoys } = by.get(hex) || { units: [], convoys: [] }, oasis = placeAt(game, hex).kind === "oasis";
      const total = (s) => have(game, hex, s) + cargoOf(units, s);
      const stores = sum(units, (u) => storesNeed(u, rulings).full) + (held[hex] || 0), pasta = units.filter(eatsPasta).length;
      const fresh = (u) => E.waterFor({ ...u, stage: E.emptyStage(), flags: E.emptyFlags() }, false, rulings);
      const men = sum(units, (u) => sum(fresh(u).filter((x) => x.label === "Infantry unit"), (x) => x.n)), all = sum(units, (u) => sum(fresh(u), (x) => x.n));
      const full = sum(units, (u) => { const top = E.inPlace(game, u.id).find((m) => m.u.id === u.id).p.cpa || 0; return E.fuelFor(E.perFive(E.fuelRates(u, rulings)), top, rulings); });
      const tanks = sum(units, (u) => u.fuel || 0), fuelHave = total("fuel");
      const stages = (need) => {
        if (!need) return null; let w = total("water"), k = 0; if (w === Infinity) return Infinity;
        for (let ops = game.ops, gt = game.gt; k < 60; k++) { if (w < need) break; w -= need; if (++ops > 3) { ops = 1; gt++; w = Math.max(0, w - pasta); w -= lossAt(w, rateFor({ ...game, gt }, "weekly")); } }
        return k;
      };
      out.push({ hex, units: units.length, convoys: convoys.length, stores: { have: oasis ? Infinity : total("stores"), need: stores, held: held[hex] || 0, turns: !stores ? null : oasis ? Infinity : Math.floor(total("stores") / stores + 1e-9) },
        water: { have: total("water"), men, all, menStages: stages(men), allStages: stages(all), pasta }, fuel: { have: fuelHave, tanks, full, moves: full ? Math.floor((fuelHave + tanks) / full + 1e-9) : null },
        ammo: total("ammo"), loss: { fuel: E.endless(game, hex) ? 0 : lossAt(Number((game.stocks[hex] || {}).fuel) || 0, weekly), water: E.endless(game, hex) ? 0 : lossAt(Number((game.stocks[hex] || {}).water) || 0, weekly) } });
    }
    return out;
  }
  /** What the app should remind the player to do now. */
  function dueNow(game) {
    const out = [], sup = game.supply || {};
    const any = Object.values(game.units).some((u) => !isConvoy(u) && validHex(hexOf(game, u))) || Object.values(game.places || {}).some((p) => p.guards) || Object.values(game.stocks).some((x) => x.fuel || x.water) || ({ ...E.defaultRulings(), ...game.rulings }.evapBox === "yes" && Object.values((game.sea || {}).box || {}).some((x) => x.fuel || x.water));
    if (any && sup.week !== game.gt && game.ops === 1) out.push("stores");
    if (sup.water !== stageKey(game)) { const w = waterStage(game); if (w.hexes.length || w.feed.length) out.push("water"); }
    return out;
  }

  Object.assign(E, { action, issueList, pay, stockOf, supplyOf, placeOf, nextConvoy, freeName, enact, storesNeed, storesWeek, waterStage, setWeather, capacity, isDump, buildDump, blowDump, transfer, trucksFor, makeConvoy, newConvoy, reassign, wellAction, railMove, closeRail, rollingStock, capture, dumpLost, convoyPlan, monthOf, forecast, dueNow, rateFor, eatsPasta, isConvoy, supplyNames: NAMES });
})(typeof window !== "undefined" ? window : globalThis);
