/* Rules engine: pure functions, no screen code.
 * Numbers in brackets are case numbers in the July 2021 rulebooks.
 * CP can be quarters, which binary fractions hold exactly, so plain numbers are safe. */
(function (root) {
  "use strict";
  const REF = root.CNA_REF;
  const TRUCKS = ["light", "medium", "heavy"];
  const SUPPLIES = ["ammo", "fuel", "stores", "water"];
  const ROLLS = [];
  for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) ROLLS.push(10 * a + b);

  /* ---------- house rulings: where the rules are silent or disagree ---------- */
  const RULINGS = [
    { key: "cpCap", title: "150% limit for units on foot", cases: "8.17",
      why: "The rule limits CP spent \"during their portion\" of the stage. It does not say whether CP already spent in the enemy's half count.",
      options: [["own", "Count only CP spent in the unit's own half"], ["all", "Count all CP spent this stage"]] },
    { key: "fuelRound", title: "Fuel for part of 5 CP", cases: "49.13, 49.19",
      why: "The rule charges each 5 CP \"or fraction\". The 1979 chart instead prorates 1 to 4 CP.",
      options: [["up", "Round up to the next 5 CP, each Movement Segment"], ["prorate", "Prorate, as the 1979 chart does"]] },
    { key: "fuelUnrated", title: "Vehicles with no printed fuel rate", cases: "49.12, 49.13",
      why: "Engineers, some headquarters and a few motorized companies move by vehicle, but no chart gives them a fuel rate.",
      options: [["1", "1 per TOE point, like trucks and recce"], ["0", "They use no fuel"]] },
    { key: "mine", title: "Enemy minefield with Engineers", cases: "6.3, 23.21, 26.24",
      why: "Three rules give three costs. All are on top of the terrain cost.",
      options: [["chart", "+2 on foot, +4 motorized (chart 6.3)"], ["four", "+4 for everyone (26.24)"]] },
    { key: "formation", title: "Terrain cost for a mixed formation", cases: "6.15, 8.31",
      why: "The rules set a formation's CPA by its slowest unit, but not which terrain column applies when some units walk and some ride.",
      options: [["highest", "The dearer of the two costs, hex by hex"], ["foot", "The non-motorized column"]] },
    { key: "track", title: "Cost of a track hex", cases: "8.37, 8.46",
      why: "The 2021 correction halves the terrain cost. Case 8.46 still says 1 CP.",
      options: [["half", "Half the terrain cost"], ["one", "1 CP"]] },
    { key: "storm", title: "What a sandstorm doubles", cases: "29.44",
      why: "The rule doubles costs \"for hexes\" and does not mention hexsides.",
      options: [["all", "Hex and hexside costs"], ["hex", "Hex costs only"]] },
    { key: "hqStores", title: "Stores for headquarters and engineers with weapons", cases: "51.11, 51.13",
      why: "Case 51.13 gives a headquarters or engineer unit 1 a turn, as an exception to 4 for each point, and says nothing of tanks or guns assigned to it.",
      options: [["one", "1 only"], ["plus", "1, plus 4 for each assigned weapon point"]] },
    { key: "attrition", title: "Losses from lack of stores", cases: "51.22",
      why: "The rule takes a percentage from \"units in a hex\". Worked out unit by unit, losses of 2% and 4% mostly round to nothing.",
      options: [["hex", "The hex together, spread over its units"], ["unit", "Unit by unit"]] },
    { key: "evapTanks", title: "Weekly evaporation from vehicle fuel tanks", cases: "49.3, 29.34",
      why: "Fuel evaporates \"regardless of where it is kept\", but the hot-weather rule leaves out fuel in tanks.",
      options: [["yes", "It evaporates too, except from hot weather"], ["no", "Fuel in tanks is exempt"]] },
    { key: "wellDraw", title: "How often a well gives water", cases: "52.13",
      why: "Each draw costs 1 CP and one die. The rule does not say whether several units may draw from the same well in one stage.",
      options: [["once", "Once in each Operations Stage"], ["any", "Once for each unit that pays the CP"]] },
    { key: "shells", title: "Weak formations in stacking", cases: "9.26 to 9.28",
      why: "A battalion below half its TOE (artillery below a quarter), a brigade with too few battalions and a division with too few brigades are shells and count as the next smaller size. The limits come from how many units may be assigned, which the app takes from chart 19.3.",
      options: [["yes", "Shells count less"], ["no", "Every unit counts its printed Stacking Points"]] },
    { key: "axisRail", title: "Water from working railroad hexes", cases: "52.22, 52.23, 54.46, 63.73",
      why: "Case 52.22 names only the Commonwealth, but bars the Axis from one line alone, and 54.46 gives the Axis the same use of the railroad. The hex must be working, connected to a Major City and controlled. The app checks that once the line is recorded on the Railroad page.",
      options: [["both", "Both sides"], ["cw", "Commonwealth only, plus the Axis from GT 102"]] },
    { key: "fort2", title: "Level 2 fortification in Close Assault", cases: "8.37, 15.35",
      why: "The Terrain Effects Chart gives 3 columns. The example in 15.35 uses 2.",
      options: [["three", "3 columns, as the chart"], ["two", "2 columns, as the example"]] },
    { key: "combArms", title: "Tanks without infantry, attacking from several hexes", cases: "15.4",
      why: "The reduction is at most 4 points. The rule does not say whether that is for each hex or for the whole assault.",
      options: [["all", "At most 4 for the assault"], ["hex", "At most 4 for each hex"]] },
    { key: "outFire", title: "Terrain and anti-armor fire by the non-phasing side", cases: "14.32, 14.6",
      why: "The text speaks of fire at the defender. The notes on the table and the worked example also shift the defender's own fire. Minefields and fire down an escarpment shift only the attacker.",
      options: [["both", "Terrain shifts fire both ways"], ["in", "It shifts only fire by the phasing side"]] },
    { key: "crtGap", title: "Close Assault at +2, defender rolls 34 to 36", cases: "15.79",
      why: "The table prints no result for these rolls. The neighbouring results are 10% and 5%.",
      options: [["10", "10%"], ["5", "5%"]] },
    { key: "moraleGap", title: "Morale at Cohesion \u22124, roll of 56", cases: "17.4",
      why: "The table skips this roll. The neighbouring results are \u22122 and \u22123.",
      options: [["-2", "\u22122"], ["-3", "\u22123"]] },
    { key: "recceProbe", title: "Losses of a Probe by recce units", cases: "15.95",
      why: "The losses are \"reduced by 10%\". That can mean ten percentage points or a tenth.",
      options: [["points", "10 percentage points less"], ["tenth", "A tenth less"]] },
    { key: "pak38", title: "Close Assault of the 5cm Pak 38", cases: "4.49",
      why: "The chart misprints it as \"1\u00bd1\". Every other towed anti-tank gun is 1 and 1.",
      options: [["one", "1 in attack, 1 in defence"], ["none", "No Close Assault Rating"]] },
    { key: "reserveHex", title: "The one hex a unit in Reserve I may move", cases: "18.22",
      why: "It may move one hex \"regardless of Capability Point expenditure\". That can mean the CP are charged but no limit applies, or that the hex is free.",
      options: [["pay", "Charge the CP, with no CP limit"], ["free", "No CP"]] },
    { key: "squadTow", title: "Tank squadrons when they tow", cases: "22.63, 22.65",
      why: "They tow at 20 CP. The rule does not say whether the squadron goes along and uses its own CP.",
      options: [["goes", "It goes along and pays the CP"], ["stays", "It stays and pays nothing"]] },
    { key: "squadRest", title: "How long a squadron that towed may not repair", cases: "22.65",
      why: "The rule bars repairs \"in a turn in which they tow\". That can mean the Operations Stage or the Game-Turn.",
      options: [["stage", "That Operations Stage"], ["turn", "The rest of that Game-Turn"]] },
    { key: "prodDate", title: "Which date picks the Commonwealth production column", cases: "20.72, 20.78",
      why: "Rule 20.72 says to use the table for the month the points arrive. The printed charts say the Game-Turn on which they are planned, four turns earlier.",
      options: [["arrive", "The turn they arrive"], ["plan", "Four turns earlier"]] },
    { key: "trainReady", title: "When trained Replacement Points may join a unit", cases: "20.49, 5.2, 48.0",
      why: "The segments of the Organization Phase may be taken in any order, so training can be completed before units are reorganized in the same stage.",
      options: [["next", "In the stage right after their last stage of training"], ["later", "One stage after that"]] },
    { key: "rpTeacher", title: "Whether Replacement Points need an instructor battalion", cases: "17.35, 20.43",
      why: "Rule 20.43 applies the training rules for units to Replacement Points, but does not name the instructor. Guns are only uncrated and never need one here.",
      options: [["units", "Yes, as units do"], ["none", "No"]] },
    { key: "trainBreak", title: "Training interrupted by spending CP", cases: "17.33",
      why: "The rule says the training is interrupted. It does not say whether earlier stages still count.",
      options: [["keep", "Only that stage does not count"], ["lose", "Progress starts again"]] },
    { key: "tobruk", title: "Full Efficiency Level of Tobruk", cases: "55.12, 55.25, 60.7, 61.6",
      why: "Rule 55.12 and the chart say 5, and the San Giorgio takes 3 away, which leaves 2. The scenarios start Tobruk at 7, which looks like 10 less 3.",
      options: [["five", "5: with the San Giorgio it starts at 2 of 5"], ["ten", "10: with the San Giorgio it starts at 7 of 10"]] },
    { key: "portSpan", title: "What a port's capacity covers", cases: "55.14, 55.16, 55.3",
      why: "The chart and the example of Benghazi give tons for one Operations Stage. Rule 55.16 says capacity covers everything received in a Game-Turn.",
      options: [["stage", "One Operations Stage"], ["turn", "The whole Game-Turn"]] },
    { key: "portMix", title: "Whether troops and supplies crowd each other in a port", cases: "30.57, 55.3",
      why: "The corrected rule 30.57 takes 10% off the tonnage for each Stacking Point landed, and a third off the Stacking Points once half the tonnage comes in. The chart says neither affects the other.",
      options: [["yes", "Yes, as rule 30.57 says"], ["no", "No, as the chart says"]] },
    { key: "portPoints", title: "Which Axis Replacement Points cut a port's tonnage", cases: "30.57, 55.15, 55.3",
      why: "Rule 30.57 cuts tonnage for every Stacking Point landed, and chart 55.3 lands all Replacement Points by Stacking Points. Both rules open by speaking of troops.",
      options: [["all", "All of them"], ["men", "Infantry only"], ["none", "None"]] },
    { key: "overPort", title: "Convoy cargo a port cannot take", cases: "56.27, 55.3",
      why: "The rules forbid landing more than the port can take. They do not say what happens to the rest, except that level G convoys may use Tripoli.",
      options: [["wait", "It waits and may land in a later stage"], ["lost", "It is lost"]] },
    { key: "cutConvoy", title: "Replacement Points in a cancelled convoy", cases: "56.15",
      why: "A convoy to a captured port never sails. The rule does not say what becomes of the Replacement Points in it.",
      options: [["pool", "They go back to the pool"], ["lost", "They are lost"]] },
    { key: "convoyLevel", title: "How the monthly convoy level is found", cases: "56.4, 56.29",
      why: "An optional rule lets the Axis choose each month's letter. Each letter may be used as often as it stands on the chart, and none above B twice running.",
      options: [["chart", "From the chart"], ["choose", "The Axis chooses (optional rule 56.29)"]] },
    { key: "shipLoad", title: "CP that coastal ships spend on loading", cases: "56.31, 56.34",
      why: "The 50 CP of a ship are \"for movement only\", but loading and unloading cost 5 CP each.",
      options: [["counts", "They count against the 50 CP"], ["free", "All 50 CP are for movement"]] },
    { key: "evapBox", title: "Evaporation in Tripoli and Tunis", cases: "49.3, 8.81, 8.88, 29.1",
      why: "Fuel evaporates \"regardless of where it is kept\", and only convoys at sea are left out. Other rules call these boxes off the map. Hot weather never reaches them, so only the weekly loss applies.",
      options: [["yes", "The weekly loss, as anywhere else"], ["none", "None off the map"]] },
    { key: "patrolBar", title: "Combat that keeps a player from patrolling", cases: "16.0, 16.21, 48.0",
      why: "One rule bars patrols if the phasing player made an anti-armor or Close Assault attack this stage. The general rule says \"no\" such combat, and the turn sequence says no combat at all.",
      options: [["own", "Our own anti-armor or Close Assault attacks"], ["any", "Any anti-armor fire or Close Assault, by either side"], ["all", "Any combat, barrage included"]] },
    { key: "patrolLimit", title: "Limits of 2 Patrol Points from a hex and 3 to a hex", cases: "16.13, 16.14, 16.21",
      why: "A player may send as many patrols as they wish. The rules do not say whether the limits hold for one patrol or for the whole phase.",
      options: [["phase", "For the whole stage"], ["each", "For each patrol"]] },
    { key: "patrolOne", title: "One killed and one captured, when only one point went", cases: "16.33, 16.6",
      why: "The table asks for two points where there is one.",
      options: [["killed", "It is killed"], ["captured", "It is captured"]] },
    { key: "patrolPow", title: "Captured Patrol Points that become prisoners", cases: "16.33, 28.11",
      why: "The patrol rule says captured points become Prisoner Points. The prisoner rule says only infantry does.",
      options: [["all", "All of them"], ["infantry", "Infantry only"]] },
    { key: "patrolTruck", title: "Trucks lost with motorized infantry on patrol", cases: "16.33, 12.46",
      why: "Losses are \"including trucks\", but no number is given. In a barrage it is one Truck Point for each TOE point.",
      options: [["one", "One Truck Point for each point lost"], ["none", "None"]] },
    { key: "fortRun", title: "A broken stage of work on a fortification", cases: "24.12, 24.42",
      why: "A stage in which the crew spends CP does not count. For fortifications the rule asks for \"three complete Construction Segments\" without spending any, which may mean three in a row.",
      options: [["pause", "Work pauses and goes on later"], ["restart", "The three stages start again"]] },
    { key: "stormStart", title: "Starting construction in a storm", cases: "24.22",
      why: "A stage with a storm does not count, but the rule does not say whether work may begin in one.",
      options: [["no", "Not allowed"], ["yes", "Allowed, but the stage does not count"]] },
    { key: "wreckStorm", title: "Clearing mines and destroying railroads in a storm or while pinned", cases: "24.22, 24.23, 26.13",
      why: "Storms and pins stop construction. The rules for removing a minefield and for destroying track do not mention them.",
      options: [["free", "Storms and pins do not matter"], ["stop", "The stage does not count"]] },
    { key: "hotWork", title: "Water for construction in hot weather", cases: "24.21",
      why: "Each site needs 10 Water Points \"during hot weather\". The rule does not say how often.",
      options: [["stage", "In every hot stage"], ["once", "Once for the whole project"]] },
    { key: "sarc", title: "Road hexes built by the 1st South African Road Construction unit", cases: "23.13, 24.5, 24.53",
      why: "A battalion builds three hexes a stage and a company one. Case 24.5 and the scenario lists call this unit a battalion.",
      options: [["three", "Three hexes a stage"], ["one", "One hex a stage"]] },
    { key: "hqWater", title: "Water for headquarters and Engineers without weapons", cases: "52.41, 52.42",
      why: "They are neither infantry battalions nor vehicle TOE points.",
      options: [["none", "None"], ["one", "1 per unit when it moves"]] },
    { key: "airOff", title: "SGSUs at the fields off the map", cases: "8.87, 34.82, 35.17, 36.5, 63.33",
      why: "Only an SGSU can ready planes, but the Tripoli-Tunisia boxes have maintenance crews for every Axis plane, a scenario note says off-map bases need no SGSUs, and the number of SGSUs counts only planes on the map.",
      options: [["none", "Not needed"], ["sgsu", "Needed, as on the map"]] },
    { key: "airNew", title: "Newly arrived planes", cases: "34.81, 38.31",
      why: "All planes start a scenario refitted. The rules do not say in what state later arrivals come.",
      options: [["fit", "Refitted, with no fuel or ammunition"], ["none", "They need everything"]] },
    { key: "airUpkeep", title: "An SGSU without its own supplies", cases: "35.14",
      why: "It \"may not repair\" planes, while \"maintaining\" them takes other supplies. The rule does not say whether it may still fuel and arm them.",
      options: [["refit", "No refits or repairs, but it may fuel and arm"], ["all", "It may do nothing"]] },
    { key: "refitNat", title: "Nationality for the refit roll", cases: "38.35, 38.38",
      why: "The rulebook adds for Italian and German planes. The chart adds for the nationality of the SGSU. They differ for German planes in Italian squadrons and for captured planes.",
      options: [["plane", "The planes"], ["sgsu", "The SGSU"]] },
    { key: "airArm", title: "How long ammunition for TacAir lasts", cases: "38.43, 40.75, 50.15",
      why: "Each squadron needs 1 Ammunition Point to use its TacAir Ratings. Ammunition is spent when it is used, and only bombs are said to be lost unused.",
      options: [["fight", "Until the planes fight, strafe or suppress flak"], ["mission", "One mission. A transfer uses none"]] },
    { key: "aces", title: "Create your own aces", cases: "40.18",
      why: "An optional rule for the full campaign. Every pilot starts at 0 and gains one rating for each five planes he shoots down. No pilots arrive.",
      options: [["no", "No. Rated pilots arrive as printed"], ["yes", "Yes, use the optional rule"]] },
    { key: "bf110", title: "Bombing by the Bf 110", cases: "4.44, 34.18",
      why: "The chart gives its bomber version 5 Bomb Points but only the capability for reconnaissance.",
      options: [["bomb", "It may bomb by day"], ["no", "Reconnaissance only"]] },
    { key: "maltaAa", title: "Suppressing the guns of Malta", cases: "40.74, 44.18",
      why: "Only light guns and ships can be suppressed. Malta's AA Points are not split into light and heavy.",
      options: [["light", "All of them can be suppressed"], ["heavy", "None of them can"]] },
    { key: "capAfrica", title: "Commonwealth fighters from Africa over the convoy lanes", cases: "40.24, 41.63",
      why: "One rule forbids planes based in Africa to fly CAP \"for or against\" convoys. The convoy rule allows Commonwealth fighters over any lane in range.",
      options: [["none", "Only to suppress flak. CAP only from Malta"], ["any", "CAP too, within range"]] },
    { key: "airLeave", title: "Where a withdrawn Commonwealth squadron may stand", cases: "34.85",
      why: "The rulebook says Malta or map E. The scanned chart allows any base.",
      options: [["book", "Malta, map E, or the fields beyond it"], ["any", "Any base"]] },
    { key: "jan41", title: "Commonwealth planes for January 1941", cases: "34.84",
      why: "The example in the rulebook has 59 planes, with 2 Wellingtons and a Maryland. The schedule in the scan has 57, with 1 Wellington and no Maryland.",
      options: [["book", "59, as in the rulebook"], ["scan", "57, as in the schedule"]] },
    { key: "airLimp", title: "Shot-down planes that limp home and are not repaired", cases: "45.6, 45.64",
      why: "The chart allows a repair only in the first Maintenance Segment after the loss. The rulebook sets no time limit.",
      options: [["first", "Lost if not repaired at the end of that stage"], ["keep", "They wait until they are repaired"]] },
    { key: "strafeOpen", title: "Strafing infantry outside fortifications", cases: "25.16, 40.8",
      why: "The chart moves one column left for infantry in a hex of Fortification Level 0 or 1. Level 0 is a fortification that has been destroyed, but could be read as any open hex.",
      options: [["fort", "No column shift in the open"], ["all", "One column left in the open as well"]] },
    { key: "bombFort", title: "Bombing units in a Level 2 fortification", cases: "25.23, 41.31",
      why: "Case 25.23 gives the same column shifts as artillery barrage, which is two columns for a Level 2 fortification and none for armor. The clarification to case 41.31 says one column left.",
      options: [["note", "One column left, for every kind of unit"], ["barrage", "As for barrage: two columns left, none for armor"]] },
    { key: "fleetRange", title: "How far west the fleet may go", cases: "30.15, 30.23",
      why: "The rule stops ships at column 29 of map B, 100 sea hexes from Alexandria. Its own example then sends two ships to Derna, which is in column 25.",
      options: [["derna", "As far as Derna, column 25"], ["row", "No further than column 29"]] },
    { key: "shellShift", title: "Cover against guns that fire at facilities", cases: "12.33, 12.52, 41.5",
      why: "Barrage of a facility follows the rules of normal barrage, where terrain and fortifications move the column left. The same attack from the air is shifted only for dumps. Nothing says whether a fortification covers itself.",
      options: [["own", "As in normal barrage, but a city or fortification is not covered by its own level"], ["all", "As in normal barrage, always"], ["bombs", "As from the air: only dumps in a fortification"]] },
  ];
  const defaultRulings = () => Object.fromEntries(RULINGS.map((r) => [r.key, r.options[0][0]]));

  /* ---------- small helpers ---------- */
  const sum = (list, f) => list.reduce((t, x) => t + (f ? f(x) : x), 0);
  const fmt = (n) => {
    if (n == null) return "?";
    if (n === Infinity) return "unlimited";
    const r = Math.round(n * 100) / 100;
    return String(Object.is(r, -0) ? 0 : r).replace("-", "\u2212");
  };
  /** Where each default comes from: other players' published rulings, the wording of the rules, or the more sensible reading. */
  const BASIS = {
    players: "cpCap fuelRound formation track hqStores shells fort2 moraleGap pak38 squadRest prodDate rpTeacher trainBreak tobruk portSpan portMix convoyLevel shipLoad patrolBar patrolPow airUpkeep refitNat capAfrica airLeave strafeOpen bombFort wellDraw",
    text: "fuelUnrated mine storm evapTanks combArms outFire squadTow trainReady portPoints evapBox patrolLimit patrolTruck fortRun wreckStorm hotWork sarc hqWater aces airOff airArm bf110 maltaAa jan41 airLimp attrition axisRail crtGap fleetRange",
    sense: "recceProbe reserveHex overPort cutConvoy patrolOne stormStart airNew shellShift",
  };
  const basisOf = (key) => Object.keys(BASIS).find((k) => BASIS[k].split(" ").includes(key)) || "sense";
  const emptyStage = () => ({ own: 0, enemy: 0, bp: 0, bpLight: 0, cols: {}, watered: false, wateredTrucks: 0, rode: 0, rodeEnemy: 0, moved: false, contact: "none" });
  const emptyFlags = () => ({ release: "none", halfRations: false, noWater: false, noPasta: false, pinned: false, working: false, rail: false });
  const truckTotal = (u) => sum(TRUCKS, (t) => u.trucks[t] || 0);
  const normHex = (h) => String(h || "").trim().toUpperCase().replace(/\s+/g, "");
  const validHex = (h) => /^[A-E]\d{4}$/.test(normHex(h));
  // A hex where two maps overlap has two names (4.1). They are kept as typed, not merged.

  function makeUnit(key, id) {
    const r = REF.units[key];
    const code = r.code ? REF.codes[r.code] : null;
    const u = {
      id, ref: key, name: r.name, side: r.side, nat: r.nat, code: r.code, cls: code ? code.cls : r.cls || (r.hq ? "hq" : r.eng ? "engineer" : "infantry"),
      hq: r.hq, eng: r.eng || (code && code.cls === "engineer") || false, morale: r.morale, max: r.max,
      mob: code ? code.mob : r.mob || "foot", sp: r.sp == null ? 1 : r.sp, spGuess: r.spDerived || r.sp == null,
      cpaSet: null, groups: r.groups.map((g) => ({ w: g.w, toe: g.toe })), gap: !!r.gap,
      hex: "", parent: null, trucks: { light: 0, medium: 0, heavy: 0 }, cargo: { ammo: 0, fuel: 0, stores: 0, water: 0 },
      coh: 0, fuel: 0, note: "", stage: emptyStage(), flags: emptyFlags(),
    };
    return u;
  }

  /** The headquarters a unit is assigned to on a date (the 5th Light became the 21st Panzer in GT 58/2). */
  function parentRef(ref, gt, ops) {
    const r = REF.units[ref] || {};
    return r.parentEarly && (gt < 58 || (gt === 58 && ops < 2)) ? r.parentEarly : r.parent || null;
  }

  /* ---------- game-turn helpers ---------- */
  const seasonOf = (gt) => (REF.seasons.find((s) => s.gts.some(([a, b]) => gt >= a && gt <= b)) || {}).season || null;
  const dateOf = (gt) => REF.turns[gt] || `GT ${gt}`;
  function weatherAt(game, hex) {
    const w = game.weather;
    if (w.kind !== "sandstorm" && w.kind !== "rainstorm") return w.kind;      // hot and normal cover every map
    return w.maps.includes(normHex(hex)[0]) ? w.kind : "normal";
  }

  /* ---------- places and what a hex can supply ---------- */
  const CITIES = new Set(REF.places.filter((p) => p.city).flatMap((p) => p.hexes));
  /** What is known about a hex. kind: city, village, bir, oasis or "". dump: real, dummy or none. */
  function placeAt(game, hex) {
    const p = (game.places || {})[hex] || {}, kind = CITIES.has(hex) ? "city" : p.kind || (root.CNA.map ? root.CNA.map.kindOn(hex) : "");
    return { ...p, kind, dump: kind === "city" || endless(game, hex) ? "real" : p.dump || (game.stocks[hex] ? "real" : "none"), well: p.well || "ok" };
  }
  const endless = (game, hex) => game.side === "cw" && REF.supply.unlimited.includes(hex);      // 57.0
  /** May this player draw water from a working railroad? */
  const railWater = (game) => game.side === "cw" || { ...defaultRulings(), ...game.rulings }.axisRail === "both" || game.gt >= 102;
  /** A pipeline gives water as far as its hexes still join a Major City or a working railroad (52.25). Without the map every recorded hex counts. */
  function fed(game, hex) {
    const near = root.CNA.map ? root.CNA.map.near : null, seen = new Set([hex]), todo = [hex]; if (!near) return true;
    while (todo.length) { const at = todo.pop(); if (CITIES.has(at) || (railWater(game) && root.CNA.railWet(game, at))) return true; for (const x of near(at)) if (!seen.has(x) && (CITIES.has(x) || ((game.places || {})[x] || {}).pipe)) { seen.add(x); todo.push(x); } }
    return false;
  }
  /** A pipeline or working railroad hex gives water without limit (52.22, 52.23). */
  function piped(game, hex) {
    const pipe = placeAt(game, hex).pipe;
    return (pipe === "pipe" && fed(game, hex)) || (railWater(game) && root.CNA.railWet(game, hex));
  }
  /** Points of a supply usable in a hex, not counting trucks. */
  function have(game, hex, s) {
    if (endless(game, hex)) return Infinity;
    const kind = placeAt(game, hex).kind;
    if (s === "water" && (kind === "city" || kind === "oasis" || piped(game, hex))) return Infinity;
    return Number((game.stocks[hex] || {})[s]) || 0;
  }
  const noStock = () => ({ ammo: 0, fuel: 0, stores: 0, water: 0 });
  /** Take from a hex; endless sources are not counted down. */
  function takeStock(n, hex, s, amount) {
    if (!amount || have(n, hex, s) === Infinity) return;
    n.stocks[hex][s] -= amount;
    const p = (n.places || {})[hex]; if (s === "water" && p && p.drawn) p.drawn = Math.max(0, p.drawn - amount);     // well water goes first
    // Supplies used up here no longer count as carried this stage (53.25).
    const list = ((n.fresh || {})[hex] || []).filter((b) => b.s === s); let over = sum(list, (b) => b.n) - n.stocks[hex][s];
    for (const b of list) { if (over <= 0) break; const x = Math.min(over, b.n); b.n -= x; over -= x; }
  }
  const stageKey = (g) => `${g.gt}/${g.ops}`;

  /* ---------- unit profile ---------- */
  const codeOf = (u) => (u.code ? REF.codes[u.code] : null);
  const toeOf = (u) => sum(u.groups, (g) => g.toe);
  const ownToe = (u) => sum(u.groups.filter((g) => !g.w), (g) => g.toe);
  const barOf = (w, gt) => (gt < 31 && w.barEarly != null ? w.barEarly : w.bar);

  /** Is a unit on foot (or with sited "0+" guns) fully carried by its trucks? (6.17, 8.92) */
  /** Can these trucks hold `need` points of men (or guns) and the cargo, each truck carrying one or the other? (8.95, 53.11) */
  function carriesBoth(trucks, per, need, cargo) {
    if (!SUPPLIES.some((s) => (cargo[s] || 0) > 0)) return true;
    const [L, M, H] = TRUCKS.map((t) => trucks[t] || 0);
    for (let l = 0; l <= (per.light ? L : 0); l++) for (let m = 0; m <= M; m++) {
      const rest = need - l * per.light - m * per.medium, h = rest > 1e-9 ? Math.ceil(rest / per.heavy - 1e-9) : 0;
      if (h <= H && truckLoad(cargo, { light: L - l, medium: M - m, heavy: H - h }) <= 1 + 1e-9) return true;
      if (rest <= 0) break;
    }
    return false;
  }
  const INF_PER = Object.fromEntries(TRUCKS.map((t) => [t, REF.trucks[t].inf])), GUN_PER = { light: 0, medium: 1, heavy: 1 };

  /** A combat unit's own men carry ammunition to fire once (50.17), so that much takes no room in its trucks. */
  const packed = (u, cargo = u.cargo) => { const own = root.CNA.oneFire ? root.CNA.oneFire(u) : 0; return own && cargo.ammo > 0 ? { ...cargo, ammo: Math.max(0, cargo.ammo - own) } : cargo; };
  const loadOf = (u, cargo = u.cargo, trucks = u.trucks) => truckLoad(packed(u, cargo), trucks);
  /** TOE points are gone: of the ammunition they carried themselves (50.17), what the others and the trucks cannot take goes with them. `was`: oneFire before the loss, `trucks`: those that were there then. */
  function dropAmmo(u, was, lines, { trucks = u.trucks, words = "they carried is lost with them" } = {}) {
    const fits = () => loadOf(u, u.cargo, trucks) <= 1 + 1e-9;
    const ammo = Number(u.cargo.ammo) || 0, most = Math.min(ammo, was - root.CNA.oneFire(u)); if (!(most > 0) || fits()) return 0;
    let gone = 0; while (gone < most && !fits()) { gone = Math.min(most, gone + 1); u.cargo.ammo = ammo - gone; }
    lines.push(`${u.name}: ${fmt(gone)} ammunition ${words} (50.17)`); return gone;
  }
  /** Trucks are gone: an even part of every kind of cargo stays behind until the rest fits. Returns what stays. */
  function dropCargo(u) {
    const own = u.cargo.ammo - packed(u).ammo, load = loadOf(u), lost = {}; if (load <= 1 + 1e-9) return lost;
    for (const s of SUPPLIES) { const spare = s === "ammo" ? own || 0 : 0, keep = spare + Math.floor(((u.cargo[s] || 0) - spare) / load + 1e-9); if (u.cargo[s] > keep) { lost[s] = u.cargo[s] - keep; u.cargo[s] = keep; } }
    return lost;
  }
  function motorizing(u) {
    const zero = sum(u.groups.filter((g) => g.w && REF.weapons[g.w].zeroPlus), (g) => g.toe);
    if (zero) {
      const have = (u.trucks.medium || 0) + (u.trucks.heavy || 0);
      const full = have >= zero && !carriesBoth(u.trucks, GUN_PER, zero, packed(u));
      return { applies: true, need: zero, have, full, ok: have >= zero && !full, cpa: 15, what: "Medium or Heavy Truck Points" };
    }
    if (u.mob !== "foot") return { applies: false, ok: false, need: 0, have: 0 };
    const need = ownToe(u);
    const have = sum(TRUCKS, (t) => (u.trucks[t] || 0) * REF.trucks[t].inf);
    const used = TRUCKS.filter((t) => u.trucks[t] > 0);
    // With more trucks than needed, drop the slower ones first when the light trucks alone suffice.
    const lightOnly = (u.trucks.light || 0) * REF.trucks.light.inf >= need && need > 0;
    const cpa = lightOnly ? REF.trucks.light.cpaInf : used.length ? Math.min(...used.map((t) => REF.trucks[t].cpaInf)) : null;
    const full = need > 0 && have >= need && !carriesBoth(u.trucks, INF_PER, need, packed(u));
    return { applies: true, need, have, full, ok: need > 0 && have >= need && !full, cpa, what: "carrying capacity" };
  }

  function profile(u) {
    const code = codeOf(u), mot = motorizing(u), weaponGroups = u.groups.filter((g) => g.w && g.toe > 0);
    let base, why;
    if (u.cls === "convoy") {
      const used = TRUCKS.filter((t) => u.trucks[t] > 0);
      base = used.length ? Math.min(...used.map((t) => (t === "light" ? 40 : 30))) : null; why = used.length ? "convoy trucks, extended CPA (53.22)" : "no trucks left";
    }
    else if (u.cpaSet != null) { base = u.cpaSet; why = "set by hand"; }
    else if (u.rp && u.cpaFor != null) { base = u.cpaFor; why = "the CPA of the unit it is for (20.42)"; }
    else if (u.cls === "squad") { base = 25; why = "tank squadron (22.63)"; }
    else if (!code && (u.cls === "tank" || u.rp) && weaponGroups.length) {
      const w = weaponGroups.map((g) => REF.weapons[g.w]).reduce((a, b) => (b.cpa < a.cpa ? b : a));
      base = w.cpa; why = `slowest weapon, ${w.name} (4.46)`;
    }
    else if (!code) { base = null; why = "no unit code"; }
    else {
      base = code.cpa; why = `unit code ${u.code.split(":")[1]}`;
      const added = u.hq ? root.CNA.addedGuns(u) : [];
      if (added.length) { base = Math.min(...added.map((g) => REF.weapons[g.w].cpa)); why = "its anti-tank guns (19.85)"; }
      else if (weaponGroups.length && !code.fixedCpa && base !== 0) {
        const slow = weaponGroups.reduce((a, g) => (REF.weapons[g.w].cpa < REF.weapons[a.w].cpa ? g : a));
        const w = REF.weapons[slow.w];
        const lower = u.hq || u.mob === "foot" ? Math.min(base, w.cpa) : w.cpa;
        if (lower !== base) { base = lower; why = `slowest weapon, ${w.name} (4.46)`; }
      }
    }
    const motorized = mot.applies ? mot.ok : u.mob !== "foot" && u.mob !== "camel";
    let cpa = base;
    if (mot.applies && mot.ok && u.cpaSet == null) { cpa = mot.cpa; why = "carried by its trucks (8.92)"; }
    if (cpa && u.stage && u.stage.rommel && u.cpaSet == null && u.cls !== "convoy") { cpa += 5; why += ", and Rommel stays with it: +5 (31.0)"; }
    const vehicles = u.mob === "motorized" || weaponGroups.length > 0 || truckTotal(u) > 0;
    return { cpa, base, why, motorized, motorizing: mot, vehicles,
      immobile: cpa === 0, foot: !motorized, code };
  }

  /* ---------- organization ---------- */
  const childrenOf = (game, id) => Object.values(game.units).filter((u) => u.parent === id);
  function membersOf(game, id) {
    const out = [game.units[id]];
    for (const c of childrenOf(game, id)) out.push(...membersOf(game, c.id));
    return out;
  }
  /** In the same hex, or off the map in the same box or on the same road. */
  const samePlace = (game, a, b) => { const x = topOf(game, a), y = topOf(game, b), h = normHex(x.hex); return h === normHex(y.hex) && (validHex(h) || ((x.camp || "") === (y.camp || "") && JSON.stringify(x.trip || 0) === JSON.stringify(y.trip || 0))); };
  const topOf = (game, u) => { while (u.parent && game.units[u.parent]) u = game.units[u.parent]; return u; };
  const isCombat = (u) => !u.rp && !["hq", "engineer", "convoy", "squad"].includes(u.cls);       // rp: Replacement Points not yet in a unit
  /** Stacking Points a counter takes: a bare HQ is 0 (3.33), and a shell counts as the next smaller size (9.26). */
  const spOf = (game, u) => (u.hq && !membersOf(game, u.id).some(isCombat) ? 0 : u.rp ? Math.ceil(toeOf(u) / 5) : (root.CNA.shellOf(game, u) || u).sp);
  /* Where the units of a garrison sheet belong (9.16). */
  const GARRISON = { "Benghazi Garrison": "A4827", "The Tobruk Garrison": "C4807", "Bardia Garrison": "C4321", "Derna Garrison": "B5925", "Giariabub Oasis Complex Garrison": "C1014", "Selby Force / The Matruh Garrison": "D3714" }, MINOR = [["Sceferzen", "C3419"], ["Maddalenna", "C3019"], ["EGUG", "C1715"], ["Benina", "A4829"], ["Mechili", "B4921"], ["Soluch", "A4130"]];
  const garrisonOf = (u) => { const r = REF.units[u.ref]; return !r ? "" : r.sheet === "Minor Garrison Units" ? (MINOR.find(([k]) => r.name.includes(k)) || ["", ""])[1] : GARRISON[r.sheet] || ""; };
  const allOf = (u, f) => { const l = u.groups.filter((g) => g.toe > 0); return l.length > 0 && l.every((g) => g.w && f(REF.weapons[g.w])); };
  /** Which units stand free in a hex: a garrison in its own hex, sited "0+" guns, and anti-aircraft units: all in a Major City, three at an airfield, one at a landing strip (9.16, 46.17). Ask once for each unit. */
  function freeIn(game, hex) {
    const E = root.CNA, at = normHex(hex), f = E.airField && validHex(at) ? E.airField(game, at, false) : null; let room = E.map && E.map.groundAt(at) === "major_city" ? Infinity : f ? (f.type === "airfield" ? 3 : f.type === "strip" ? 1 : 0) : 0;
    return (u) => { if (at && garrisonOf(u) === at) return true; if (u.hq || u.rp) return false; if (!truckTotal(u) && allOf(u, (w) => w.zeroPlus)) return true; if (room > 0 && allOf(u, (w) => w.cat === "anti_air")) { room--; return true; } return false; };
  }
  /** Stacking Points these units take together in a hex. The places for anti-aircraft units go to those that need one. */
  const stackIn = (game, hex, list) => { const free = freeIn(game, hex); return sum(list, (u) => { const n = spOf(game, u); return n && !free(u) ? n : 0; }); };
  /** Companies and batteries that stand alone: at most five in a hex outside a Major City (9.25). Those that stand free do not count; units with Stacking Points take the free places first. */
  function loose(game, hex, list) {
    if (root.CNA.map && root.CNA.map.groundAt(normHex(hex)) === "major_city") return 0; const free = freeIn(game, hex); for (const u of list) if (spOf(game, u)) free(u);
    return list.filter((u) => !u.parent && !u.hq && !u.rp && !["convoy", "squad"].includes(u.cls) && u.sp === 0 && toeOf(u) > 0 && !free(u)).length;
  }

  /** Is this unit an infantry-type unit now riding on trucks? */
  const rides = (m) => m.u.mob === "foot" && m.p.motorized;

  /** Trucks held by a headquarters may carry its battalions without being split up (8.95, 8.96). */
  function poolTrucks(game, members) {
    const load = (list) => sum(list, (m) => sum(TRUCKS, (t) => (m.u.trucks[t] || 0) * REF.trucks[t].inf));
    const onFoot = new Set(members.filter((m) => m.u.mob === "foot" && m.p.foot && ownToe(m.u) && !m.u.groups.some((g) => g.w && REF.weapons[g.w].zeroPlus)));
    for (const h of [...members].reverse()) {                             // lowest headquarters first
      if (!h.u.hq || !h.u.carry) continue;
      const under = new Set(membersOf(game, h.u.id).map((u) => u.id)), below = members.filter((m) => under.has(m.u.id));
      const walkers = below.filter((m) => m !== h && onFoot.has(m)), carriers = below.filter((m) => m.u.hq && m.u.carry);
      const from = [...new Set([...carriers, ...walkers])], need = sum(walkers, (m) => ownToe(m.u)), have = load(from);
      const all = (box, keys) => Object.fromEntries(keys.map((k) => [k, sum(from, (m) => m.u[box][k] || 0)]));
      const full = need > 0 && have >= need && !carriesBoth(all("trucks", TRUCKS), INF_PER, need, all("cargo", SUPPLIES));
      h.pool = { need, have, full };
      if (!need || have < need || full) continue;
      for (const c of carriers) if (c !== h) c.pool = null;
      const cpa = Math.min(...TRUCKS.filter((t) => from.some((m) => m.u.trucks[t] > 0)).map((t) => REF.trucks[t].cpaInf));
      for (const m of walkers) m.p = { ...m.p, cpa: m.u.cpaSet != null ? m.p.cpa : cpa, why: `carried by the trucks of ${h.u.name} (8.96)`, motorized: true, foot: false };
    }
    return members;
  }

  function formation(game, ids) {
    const members = poolTrucks(game, ids.flatMap((id) => membersOf(game, id)).map((u) => ({ u, p: profile(u) })));
    const known = members.filter((m) => m.p.cpa != null);
    const slow = known.length ? known.reduce((a, m) => (m.p.cpa < a.p.cpa ? m : a)) : null;
    return { members, cpa: slow ? slow.p.cpa : null, slow, anyFoot: members.some((m) => m.p.foot), anyMot: members.some((m) => !m.p.foot) };
  }

  /** One unit and all attached to it, where they stand: trucks of a higher headquarters still count. */
  function inPlace(game, id) {
    const own = new Set(membersOf(game, id).map((u) => u.id));
    return formation(game, [topOf(game, game.units[id]).id]).members.filter((m) => own.has(m.u.id));
  }

  /* ---------- one step of a route ---------- */
  const PASS_SALT = (m) => m.u.mob !== "motorized" || m.u.cls === "recce" || m.u.cls === "convoy";

  function stepCost(step, ctx) {
    const { rulings, form, weather } = ctx;
    const T = REF.terrain[step.terrain], sides = (step.sides || []).map((s) => ({ id: s, ...REF.terrain[s] }));
    const lines = [], bad = [], unknown = [];
    const rain = weather === "rainstorm", storm = weather === "sandstorm" && step.terrain !== "delta";
    const road = step.path === "road", track = step.path === "track", rail = step.path === "rail";
    const asTrack = track || (road && rain);
    const vehicles = form.members.filter((m) => m.p.vehicles);
    const has = (id) => sides.some((s) => s.id === id);

    // Prohibitions
    if (vehicles.length) {
      if (has("up_escarpment")) bad.push(["No vehicle may move up an escarpment", "8.42"]);
      if (has("down_escarpment") && !track && !road) bad.push(["Vehicles go down an escarpment only by track", "8.42"]);
      if (has("major_river") && !road && !rail) bad.push(["Vehicles cross a major river only by road or railroad", "8.37 note 11"]);
      const offPath = !road && !track;
      if (offPath && (step.terrain === "salt_marsh" || ctx.prevTerrain === "salt_marsh")) {
        const stuck = vehicles.filter((m) => !PASS_SALT(m) || (m.u.trucks.medium || 0) + (m.u.trucks.heavy || 0) > 0
          || m.u.groups.some((g) => g.w && REF.weapons[g.w].cat !== "recce"));
        if (stuck.length) bad.push([`Only light trucks, recce and motorcycles may cross salt marsh off a road or track: ${names(stuck)}`, "8.44"]);
      }
      if (step.terrain === "desert") {
        const stuck = form.members.filter((m) => (m.u.trucks.light || 0) > 0 || m.u.mob === "motorcycle");
        if (stuck.length) bad.push([`Light trucks and motorcycles may never enter desert: ${names(stuck)}`, "8.45"]);
      }
      if (rain && !road && !rail && (step.terrain === "delta" || ctx.prevTerrain === "delta")) bad.push(["In a rainstorm vehicles cross delta only by road or railroad", "29.58"]);
    } else if (step.terrain === "desert" && form.members.some((m) => m.u.mob === "motorcycle")) {
      bad.push(["Motorcycles may never enter desert", "8.45"]);
    }
    if (rain && has("wadi") && !road && !rail) bad.push(["In a rainstorm a wadi can be crossed only by road or railroad", "8.41"]);
    if (rain && (has("minor_river") || has("major_river")) && !road && !rail) bad.push(["In a rainstorm a river can be crossed only by road or railroad", "29.57"]);
    if (step.terrain === "swamp" && !road && !rail) bad.push(["Swamp can be entered only by road or railroad", "8.37"]);

    // CP for one mobility column
    const cpFor = (col) => {
      const vehicle = col === "mot";
      let hex = T[col], side = 0, extra = 0, note = [];
      if (hex == null && rail) { hex = REF_ROAD[col]; note.push("swamp by railroad, at the road rate"); }                // no printed cost
      if (hex == null && road && rain) { hex = REF.terrain.clear[col]; note.push("swamp in rain, as clear ground"); }             // no printed cost
      if (hex == null && !(road && !rain)) { unknown.push("The charts print no cost for swamp here. Use the extra CP field."); hex = 0; }
      for (const s of sides) {
        if (vehicle && s.id === "down_escarpment") { extra += s.mot; note.push("escarpment +8, never halved"); continue; }
        if (s.id === "major_river" && (road || rail) && (vehicle || !rain)) continue;
        if (s.id === "wadi" && rain && (road || rail)) { extra += 2; note.push("wadi in rain +2"); continue; }
        side += s[col] == null ? 0 : s[col];
      }
      let cost;
      if (road && !rain) { cost = REF_ROAD[col]; note.unshift("road"); hex = cost; side = 0; }
      else if (asTrack) {
        if (rulings.track === "one") { hex = 1; side = 0; } else { hex /= 2; side /= 2; }
        cost = hex + side; note.unshift(road ? "road in rain counts as track" : "track");
      } else cost = hex + side;
      if (storm) {
        cost = rulings.storm === "all" ? (cost + extra) * 2 : hex * 2 + side + extra; extra = 0;
        note.push("sandstorm doubles");
      }
      let mine = 0;
      if (step.mine === "friendly") mine = ctx.engineer ? 0 : vehicle ? 4 : 1;
      if (step.mine === "enemy") {
        if (ctx.engineer) mine = rulings.mine === "four" ? 4 : vehicle ? 4 : 2;
        else mine = vehicle ? form.cpa || 0 : 4;
      }
      if (mine) note.push(`minefield +${fmt(mine)}`);
      return { cost: cost + extra + mine, note };
    };
    const foot = form.anyFoot ? cpFor("foot") : null, mot = form.anyMot ? cpFor("mot") : null;
    let pick = foot || mot;
    if (foot && mot) pick = rulings.formation === "foot" ? foot : mot.cost > foot.cost ? mot : foot;

    // Breakdown Points (21.2)
    let bp = 0, bpLight = 0;
    const sideBp = sum(sides, (s) => (s.id === "down_escarpment" || (s.id === "major_river" && (road || rail)) ? 0 : s.bp || 0));
    if (road && !rain) bp = 0.5;
    else if (road && rain && has("wadi")) bp = 0.5;                       // 8.41 is the specific case
    else bp = ((T.bp == null ? (rail ? 0.5 : REF.terrain.clear.bp) : T.bp) + sideBp) * (asTrack ? 0.5 : 1);
    if (has("down_escarpment")) bp += 6;
    if (step.mine === "enemy") bp += 2;
    bpLight = bp + (road ? 0 : 1 + sides.length);

    lines.push(...pick.note);
    return { cp: pick.cost, bp, bpLight, notes: lines, bad, unknown: [...new Set(unknown)], storm };
  }
  const REF_ROAD = { foot: 1, mot: 0.5 };
  const names = (ms) => {
    const n = [...new Set(ms.map((m) => m.u.name))];
    return n.length > 3 ? `${n.slice(0, 3).join(", ")} and ${n.length - 3} more` : n.join(", ");
  };

  /* ---------- Cohesion ---------- */
  /** Cohesion lost by going over the CPA. Replacement Points count as -26 once they do (20.42). */
  function cohLoss(u, cpa, cost) { const before = u.stage.own + u.stage.enemy; return u.rp && cost > 0 && cpa != null && before + cost > cpa ? Math.max(0, u.coh + 26) : dpFor(cpa, before, cost); }
  function dpFor(cpa, before, cost) { return cpa == null ? 0 : Math.max(0, before + cost - cpa) - Math.max(0, before - cpa); }
  function crossed(u, from, to) {
    return REF.cohesion.filter((t) => from > t.at && to <= t.at && !(t.at === -10 && u.nat !== "Italian"));
  }
  const restsNeeded = (coh) => (coh < 0 ? Math.ceil(-coh / 5) : 0);

  const pastaBroken = (u) => u.flags.noPasta && u.nat === "Italian" && u.coh <= -10 && isCombat(u);

  /** Does a bombing pin still bind this unit in this half of the stage? One on the first player ends with their own half (41.91, 41.92). */
  const airPinned = (game, u, half) => !!u.flags.pinned && !(half === "enemy" && ((game.guide || {}).firsts || {})[stageKey(game)] === "us");

  /** The most CP a unit may choose to spend, with the reason. null = no limit. */
  function ceilingFor(u, p, cpa, rulings, work) {                           // work: spending CP on the spot, not moving
    const s = u.stage, spent = s.own + s.enemy, out = [], rode = Math.min(s.rode || 0, s.own), rodeEnemy = Math.min(s.rodeEnemy || 0, s.enemy);
    // 21.45: CP spent riding count against the walking allowance, but never for more than the CPA on foot.
    const walked = (all, rode) => all - rode + Math.min(rode, p.base);
    const add = (total, counted, why) => out.push({ total, left: Math.max(0, total - counted), why });
    if (u.coh <= -26) add(0, 0, "Cohesion \u221226 or worse: may not spend CP by choice (6.26)");
    if (p.immobile && !work) add(0, 0, "CPA 0: cannot move (6.11)");
    if (pastaBroken(u)) add(0, 0, "No Pasta Point at Cohesion \u221210 or worse: counts as \u221226, may not spend CP by choice (52.6)");
    if (u.flags.working && !work) add(0, 0, "Building or training: may not move (17.33, 24.12)");
    if (u.flags.noWater && p.vehicles && !work) add(0, 0, "Vehicles without water may not move (52.51)");
    if (p.foot && p.base != null && p.base <= 10 && !(work && !p.base)) {
      add(Math.floor(p.base * 1.5), rulings.cpCap === "all" ? walked(spent, rode + rodeEnemy) : walked(s.own, rode), "On foot: 150% of CPA in its own half (8.17)");
    }
    if (u.cls === "convoy" && cpa != null) add(cpa, spent, "Convoy trucks may never go past their extended CPA (53.22)");
    if (u.cls === "squad" && cpa != null) add(cpa, spent, "Tank squadrons may never go past their CPA by choice (22.63)");
    if (u.rp && cpa != null) add(cpa, spent, "Replacement Points may never go past their CPA (20.42)");
    if (!work && s.lag != null && SUPPLIES.some((x) => u.cargo[x] > 0)) add(s.cargoCap - s.lag, spent, "The cargo was already carried this stage and may not outrun its first truck (53.25)");
    if (cpa != null) {
      if (u.flags.release === "I") add(cpa, spent, "Released from Reserve I: CPA only (18.23)");
      if (u.flags.release === "II") add(Math.floor(cpa / 2), spent, "Released from Reserve II: half CPA (18.24)");
      if (u.flags.pinned) add(Math.floor(cpa / 2), spent, "Pinned by bombing: half CPA (41.91)");
      if (s.flown) add(cpa, spent, s.flown === "drop" ? "Dropped by air: CPA only (42.47)" : "Flown in by air: CPA only (42.34)");
      if (u.flags.halfRations) add(cpa, spent, "Half rations: CPA only (51.23)");
      if (u.flags.noWater) add(cpa, spent, "No water: CPA only (52.52)");
      if (u.flags.noPasta) add(cpa, spent, "No Pasta Point: CPA only this Game-Turn (52.6)");
    }
    return out.length ? out.reduce((a, b) => (b.left < a.left ? b : a)) : null;
  }

  /* ---------- fuel and water ---------- */
  /** Fuel used per 5 CP by one unit, by type. */
  function fuelRates(u, rulings) {
    const out = [], code = codeOf(u);
    for (const g of u.groups) {
      if (!g.toe || root.CNA.inParen(u, g)) continue;                                       // 49.12: HQ points in parentheses burn none
      if (g.w) out.push({ label: REF.weapons[g.w].name, toe: g.toe, rate: REF.weapons[g.w].fuel });
      else if (u.mob === "motorized") {
        const rated = u.cls === "recce";
        out.push({ label: rated ? "Recce" : u.name, toe: g.toe, rate: rated ? 1 : Number(rulings.fuelUnrated), assumed: !rated });
      }
    }
    for (const t of TRUCKS) if (u.trucks[t]) out.push({ label: `${t[0].toUpperCase()}${t.slice(1)} trucks`, toe: u.trucks[t], rate: REF.trucks[t].fuel, truck: true });
    return out;
  }
  const perFive = (rates) => sum(rates, (r) => r.toe * r.rate);
  const fuelFor = (rate, cp, rulings) => (rulings.fuelRound === "prorate" ? rate * cp / 5 : rate * Math.ceil(cp / 5));
  /** Fuel for one move. Convoys have a single Movement Segment, so their legs in a stage are rounded together (8.98, 49.13). */
  function legFuel(u, rate, cp, rulings) {
    return u.cls === "convoy" ? sum(legsOf(u), (g) => fuelFor(g.n, g.cp + cp, rulings) - fuelFor(g.n, g.cp, rulings)) : fuelFor(rate, cp, rulings);
  }
  /** A convoy's Truck Points by the movement CP each has paid fuel for this stage. Trucks burn 1 a point (54.2). */
  function legsOf(u) {
    const out = []; let left = truckTotal(u);
    for (const g of u.stage.legs || [{ n: left, cp: u.stage.moveCp || 0 }]) { const n = Math.min(left, g.n); if (n > 0) out.push({ n, cp: g.cp }); left -= n; }
    if (left > 0) out.push({ n: left, cp: 0 });
    return out;
  }
  /** Fuel the unit's own tanks can hold (49.14). Truck tanks use the printed chart value. */
  function tankCapacity(u, rulings) {
    const code = codeOf(u), fives = (cpa) => (rulings.fuelRound === "prorate" ? cpa / 5 : Math.ceil(cpa / 5 - 1e-9));
    let cap = 0;
    for (const g of u.groups) {
      if (root.CNA.inParen(u, g)) continue;
      if (g.w) cap += g.toe * REF.weapons[g.w].fuel * fives(REF.weapons[g.w].cpa);
      else if (u.mob === "motorized" && (code || u.rp)) cap += g.toe * (u.cls === "recce" ? 1 : Number(rulings.fuelUnrated)) * fives(code ? code.cpa : u.cpaSet || u.cpaFor || 0);
    }
    for (const t of TRUCKS) cap += (u.trucks[t] || 0) * REF.trucks[t].tank;
    return cap;
  }

  /** Units that walk or ride animals draw water by the battalion, not by the point (52.41, 52.52). */
  const walks = (u) => u.cls === "infantry" || (u.cls === "recce" && (u.mob === "foot" || u.mob === "camel"));

  /** Water one unit still needs this stage if it now uses CP (52.4). */
  function waterFor(u, hot, rulings) {
    const out = [], k = hot ? 2 : 1;
    if (u.flags.noWater || u.landed) return out;                                              // commandos put ashore bring their own (27.74, 27.84)
    if (walks(u) && !u.stage.men) out.push({ label: "Infantry unit", n: k * (u.rp ? Math.ceil(toeOf(u) / 5) : 1) });      // five Replacement Points count as a battalion (20.45)
    if (!u.stage.watered) {
      const vehicles = sum(u.groups.filter((g) => g.w), (g) => g.toe) + (u.cls === "recce" && !walks(u) ? ownToe(u) : 0);
      if (vehicles) out.push({ label: "Vehicles and guns", n: vehicles * k });
      if (!out.length && !walks(u) && u.cls !== "convoy" && rulings.hqWater === "one") out.push({ label: u.hq ? "Headquarters" : u.cls === "squad" ? "Tank squadron" : "Engineers", n: k });
    }
    const newTrucks = Math.max(0, truckTotal(u) - (u.stage.wateredTrucks || 0));
    if (newTrucks) out.push({ label: "Trucks", n: newTrucks * k });
    return out;
  }

  /* ---------- breakdown ---------- */
  function columnFor(bp, shift) {
    const n = Math.ceil(bp);
    if (n <= 3) return { base: 0, col: 0 };                                // 21.27
    const base = REF.breakdown.findIndex((c) => n >= c.min && (c.max == null || n <= c.max));
    return { base, col: Math.max(0, Math.min(REF.breakdown.length - 1, base + shift)) };
  }
  function percentFor(col, roll) {
    const hit = REF.breakdown[col].results.find(([a, b]) => roll >= a && roll <= b);
    return hit ? hit[2] : 0;
  }
  function lossFor(size, pct) {
    if (!pct || !size || (size === 1 && pct === 10)) return 0;             // 21.35
    return pct === 33 ? Math.ceil(size / 3) : Math.ceil(size * pct / 100);
  }
  function odds(size, col) {
    const losses = ROLLS.map((r) => lossFor(size, percentFor(col, r)));
    return { none: losses.filter((x) => !x).length, expected: sum(losses) / 36, worst: Math.max(...losses) };
  }

  /** Groups that roll together after this move (21.28, 21.29). */
  function breakdownGroups(members, add, opts) {
    const groups = new Map();
    const put = (u, cat, label, bar, bp, size, where) => {
      if (!size) return;
      const shift = bar + (opts.hot ? 1 : 0) + (opts.storm(u) ? 1 : 0), c = columnFor(bp, shift);
      const last = u.stage.cols[cat] || 0;
      const key = `${cat}|${c.col}|${c.col > last}`;
      if (!groups.has(key)) groups.set(key, { key, cat, label, bar, shift, bp: Math.ceil(bp), base: c.base, col: c.col, due: c.col > 0 && c.col > last, already: c.col > 0 && c.col <= last, size: 0, parts: [] });
      const g = groups.get(key);
      g.size += size; g.bp = Math.max(g.bp, Math.ceil(bp));
      g.parts.push({ id: u.id, unit: u.name, size, ...where });
    };
    for (const { u } of members) {
      const bp = u.stage.bp + add.bp, bpL = u.stage.bpLight + add.bpLight;
      for (const t of TRUCKS) put(u, t === "light" ? "truckLight" : "truck", t === "light" ? "Light trucks" : "Medium and heavy trucks", REF.trucks[t].bar, t === "light" ? bpL : bp, u.trucks[t] || 0, { truck: t, what: `${t} trucks` });
      if (u.hq) continue;                                                  // 21.11 addition
      u.groups.forEach((g, i) => {
        const w = g.w ? REF.weapons[g.w] : null, code = codeOf(u);
        if (w && w.cat === "recce") put(u, "recce", "Recce and armored cars", -1, bp, g.toe, { group: i, what: w.name });
        else if (w && w.sp) { const bar = barOf(w, opts.gt); put(u, `armor${bar}`, `Tanks and SP guns, rating ${ratingName(bar)}`, bar, bp, g.toe, { group: i, what: w.name }); }
        else if (!w && u.cls === "recce" && (u.rp || (code && code.armored))) put(u, "recce", "Recce and armored cars", -1, bp, g.toe, { group: i, what: "Recce" });
      });
    }
    return [...groups.values()].map((g) => ({ ...g, column: REF.breakdown[g.col].label, odds: odds(g.size, g.col) }));
  }
  const ratingName = (b) => (b === 0 ? "0" : b > 0 ? `${b}R` : `${-b}L`);

  /** Spread a loss as evenly as possible over the parts of a group (21.36). */
  function spreadLoss(parts, loss) {
    const total = sum(parts, (p) => p.size);
    if (!total || !loss) return parts.map(() => 0);
    const exact = parts.map((p) => p.size * loss / total), out = exact.map(Math.floor);
    let left = loss - sum(out);
    const order = exact.map((x, i) => [x - out[i], parts[i].size, i]).sort((a, b) => b[0] - a[0] || b[1] - a[1] || a[2] - b[2]);
    for (const [, , i] of order) if (left > 0 && out[i] < parts[i].size) { out[i]++; left--; }
    return out;
  }

  /* ---------- drawing supply ---------- */
  /** Pay `needs` ([{id, n}]) from hex stock, truck cargo and (fuel only) each unit's own tanks. */
  function draw(needs, pools, order) {
    const left = { ...pools, tanks: { ...(pools.tanks || {}) } }, used = { hex: 0, cargo: 0, tanks: {} };
    const shortBy = {};
    let short = 0;
    const pay = (n, amount, from) => {
      let want = amount;
      for (const src of from) {
        if (src === "tanks") {
          const x = Math.min(want, left.tanks[n.id] || 0);
          left.tanks[n.id] = (left.tanks[n.id] || 0) - x; used.tanks[n.id] = (used.tanks[n.id] || 0) + x; want -= x;
        } else { const x = Math.min(want, left[src] || 0); left[src] -= x; used[src] += x; want -= x; }
      }
      if (want > 0) { short += want; shortBy[n.id] = (shortBy[n.id] || 0) + want; }
    };
    // Shared fuel goes first to units whose own tanks cannot cover the move.
    const shared = order.filter((s) => s !== "tanks"), split = order.includes("tanks") && order[0] !== "tanks";
    const lack = needs.map((n) => (split ? Math.max(0, n.n - (left.tanks[n.id] || 0)) : 0));
    needs.forEach((n, i) => { if (lack[i]) pay(n, lack[i], shared); });
    needs.forEach((n, i) => { if (n.n > lack[i]) pay(n, n.n - lack[i], order); });
    return { short, shortBy, used, left };
  }

  /* ---------- the move planner ---------- */
  const newStep = () => ({ hex: "", n: 1, terrain: "clear", path: "none", sides: [], mine: "none", zoc: false, friend: false, cleared: false, onRoad: 0 });
  const newPlan = (ids) => ({ ids, half: "own", breakOff: "none", startTerrain: "clear", nearEnemy: false, steps: [newStep()], extraCp: 0, fuelOrder: "hex", water: true, override: "" });

  function planMove(game, plan) {
    const rulings = { ...defaultRulings(), ...game.rulings };
    const issues = [], add = (level, text, cite) => { if (!issues.some((i) => i.text === text)) issues.push({ level, text, cite }); };
    const ids = plan.ids.filter((id) => game.units[id]);
    // Moving an HQ moves everything attached, so drop ids already covered by a chosen parent.
    const tops = ids.filter((id) => { let p = game.units[id].parent; while (p) { if (ids.includes(p)) return false; p = (game.units[p] || {}).parent; } return true; });
    if (!tops.length) return null;
    const form = formation(game, tops), start = normHex(topOf(game, game.units[tops[0]]).hex);
    // A stack is one or more formations. Each pays its own terrain costs and answers to its own CPA (6.13, 6.15, 6.21).
    const parts = tops.map((id) => ({ id, name: game.units[id].name, form: formation(game, [id]), cp: 0, stormCp: 0 }));
    const partOf = new Map(parts.flatMap((x) => x.form.members.map((m) => [m.u.id, x])));
    const hot = game.weather.kind === "hot";
    // 26.24: Engineer units, and Commonwealth headquarters with Engineers. Axis headquarters do not count.
    const engineer = form.members.some((m) => m.u.cls === "engineer" || (m.u.eng && m.u.side === "cw"));

    for (const id of tops) if (game.units[id].parent) add("illegal", `${game.units[id].name} is attached to ${game.units[game.units[id].parent].name}. Detach it first (1 CP to each).`, "19.43");
    if (tops.some((id) => normHex(topOf(game, game.units[id]).hex) !== start)) add("illegal", "These units are in different hexes. A stack must start together.", "8.1");
    for (const m of form.members) {
      if (m.u.stage.pin && m.u.stage.segBy !== "att" && plan.half === "enemy") add("illegal", `${m.u.name} is pinned and may not move in this Combat Segment.`, "12.44");
      if (plan.half === "enemy" && m.u.flags.pinned && airPinned(game, m.u, "enemy")) add((game.guide && (game.guide.firsts || {})[stageKey(game)]) ? "illegal" : "cost", `${m.u.name} is pinned by bombing. If the enemy goes first this stage, it may not move by choice in his half.`, "41.92");
      if (plan.half === "own" && m.u.flags.pinned && /^(contact|engaged|engagedFree)$/.test(plan.breakOff || "")) add("illegal", `${m.u.name} was pinned by bombing in an enemy Zone of Control and may not leave it by choice.`, "41.91");
      if (m.u.stage.flown === "lift") add(plan.half === "own" ? "illegal" : "note", `${m.u.name} was flown in this stage and may not move by choice.`, "42.34");
      if (m.p.cpa == null) add("unknown", m.u.rp ? `${m.u.name} have no CPA yet. Assign them to a unit on the Replacements tab.` : `${m.u.name} has no CPA. Enter one on its unit page.`, m.u.rp ? "20.41, 20.42" : "4.46");
      if (m.u.gap && m.u.cpaSet == null) add("unknown", `${m.u.name}: the charts leave some ratings blank.`, "4.45");
    }

    // Reserve (18.2)
    const held = plan.half === "own" ? form.members.filter((m) => m.u.stage.reserve) : [], heldI = held.filter((m) => m.u.stage.reserve === "I"), heldII = held.filter((m) => m.u.stage.reserve === "II");
    if (heldII.length) add("illegal", `In Reserve II and may not move until released: ${names(heldII)}.`, "18.22");
    if (heldI.length) {
      if (sum(plan.steps, (s) => Number(s.n) || 0) > 1) add("illegal", `In Reserve I and may move only one hex: ${names(heldI)}.`, "18.22");
      if (heldI.some((m) => m.u.stage.moved)) add("illegal", `Already moved its one hex in this Movement Segment: ${names(heldI.filter((m) => m.u.stage.moved))}.`, "18.22");
      if (plan.steps.some((s) => s.zoc && !s.friend)) add("illegal", "Units in Reserve I may not enter an enemy-controlled hex.", "18.22");
    }
    if (plan.half === "enemy" && form.members.some((m) => m.u.stage.reserve)) add("note", "These units are still in Reserve. The rules do not say whether such units may React or retreat.", "18.14");
    const free = new Set(rulings.reserveHex === "free" ? parts.filter((x) => plan.half === "own" && x.form.members.every((m) => m.u.stage.reserve === "I")) : []);

    // Route
    let bp = 0, bpLight = 0, prev = plan.startTerrain, lastHex = start, known = validHex(start);
    const breakOff = plan.breakOff === "contact" ? 2 : plan.breakOff === "engaged" || plan.breakOff === "engagedFree" ? 4 : 0;
    const steps = [];
    const active = plan.steps.filter((s) => s.n > 0);
    active.forEach((step, i) => {
      const hex = normHex(step.hex);
      if (hex && !validHex(hex)) add("unknown", `Step ${i + 1}: "${step.hex}" is not a hex number (a map letter A to E and four digits).`, "4.1");
      const section = validHex(hex) ? hex : lastHex, weather = weatherAt(game, section);
      const k = step.n - 1, by = parts.map((x) => {
        const one = (prevTerrain) => stepCost(step, { rulings, form: x.form, weather, engineer, prevTerrain });
        const first = one(prev), rest = k ? one(step.terrain) : null;
        for (const [text, cite] of [...first.bad, ...(rest ? rest.bad : [])]) add("illegal", `Step ${i + 1}: ${text}`, cite);
        for (const text of first.unknown) add("unknown", `Step ${i + 1}: ${text}`, "8.37");
        const cp = first.cp + (rest ? rest.cp * k : 0);
        x.cp += cp; if (first.storm) x.stormCp += cp;
        return { each: first.cp, cp, bp: first.bp + (rest ? rest.bp * k : 0), bpLight: first.bpLight + (rest ? rest.bpLight * k : 0), notes: first.notes };
      });
      const r = { step, n: step.n, by, bp: by[0].bp, bpLight: by[0].bpLight, weather };      // BP depend on the route, not the unit
      bp += r.bp; bpLight += r.bpLight;
      if (step.zoc && !step.friend) {
        if (step.n > 1) add("illegal", `Step ${i + 1}: a unit must stop in the first hex of an enemy Zone of Control. Give that hex its own step.`, "8.14");
        else if (i < active.length - 1) add("illegal", `Step ${i + 1}: entering an enemy Zone of Control ends the move.`, "8.14");
        if (i === 0 && (plan.breakOff === "contact" || plan.breakOff === "engaged") && !step.cleared) add("illegal", "A unit may not move directly from one enemy Zone of Control into another, unless combat or a retreat has just emptied the hex.", "8.15, 10.24");
        if (plan.half === "own" && form.members.some((m) => m.u.flags.pinned)) add("illegal", "Units pinned by bombing may not enter an enemy Zone of Control by choice.", "41.91");
        if (form.members.some((m) => m.u.flags.halfRations)) add("illegal", "Units on half rations may not enter an enemy Zone of Control.", "51.23");
        if (plan.half === "own" && form.members.some((m) => isCombat(m.u)) && !form.members.some((m) => m.u.cargo.ammo > 0) && !(validHex(hex) && armedAt(game, hex))) add("illegal", "Units without ammunition may not enter an enemy Zone of Control, unless a friendly unit with ammunition or a supply dump is in the hex.", "50.12");
        if (!form.members.some((m) => isCombat(m.u))) add("illegal", "Non-combat units may not enter an enemy Zone of Control on their own.", "10.29");
      }
      if ((step.path === "road" || step.path === "track") && form.anyMot) {
        const big = Math.max(...tops.map((id) => spOf(game, game.units[id])));
        if (big + (Number(step.onRoad) || 0) > 5) add("illegal", `Step ${i + 1}: more than 5 Stacking Points on the road. Go around at the normal terrain cost.`, "9.33");
      }
      if (game.units[tops[0]].side === "cw" && /^A\d{4}$/.test(hex)) {
        const x = Number(hex.slice(3)) - (Number(hex.slice(1, 3)) % 2 ? 0.5 : 0);
        if (x < 8.5) add("illegal", `Step ${i + 1}: no Commonwealth land unit may go west of Marble Arch (A2109).`, "8.19");
      }
      if (game.works && validHex(hex)) root.CNA.warnStep(game, step, hex, add, i);
      if (root.CNA.map) { if (known && validHex(hex)) root.CNA.map.checkStep(game, step, root.CNA.map.onSheet(lastHex), root.CNA.map.onSheet(hex), add, i); known = validHex(hex); }
      steps.push(r); prev = step.terrain; if (validHex(hex)) lastHex = hex;
    });
    const extra = Number(plan.extraCp) || 0;
    for (const x of parts) {
      x.moveCp = x.cp; x.total = (free.has(x) ? 0 : breakOff + x.cp) + extra; x.cpa = x.form.cpa;
      x.storm = x.cp > 0 && x.stormCp / x.cp >= 0.5;
      x.dp = Math.max(...x.form.members.map((m) => cohLoss(m.u, x.cpa, x.total)));
    }
    // The headline figures are those of the formation the move costs most.
    const lead = parts.reduce((a, x) => (x.dp > a.dp || (x.dp === a.dp && x.total > a.total) ? x : a)), li = parts.indexOf(lead);
    for (const r of steps) Object.assign(r, { each: r.by[li].each, cp: r.by[li].cp, notes: r.by[li].notes });
    const moveCp = lead.moveCp, total = lead.total;
    const endHex = active.length ? normHex(active[active.length - 1].hex) : start;
    if (active.length && !validHex(endHex)) add("note", "Enter the hex number of the last step so the units can be placed there.", null);

    // CP, Disorganization and Cohesion
    const units = form.members.map(({ u, p }) => {
      const x = partOf.get(u.id), before = u.stage.own + u.stage.enemy, dp = cohLoss(u, x.cpa, x.total), after = u.coh - dp;
      if (u.rp && dp) add("cost", `${u.name}: Replacement Points that go over their CPA, for any reason, count as Cohesion \u221226.`, "20.42");
      const limit = plan.half === "own" ? ceilingFor(u, p, x.cpa, rulings) : (u.coh <= -26 || pastaBroken(u) || p.immobile || (u.flags.noWater && p.vehicles) || u.stage.flown || u.cls === "convoy" ? ceilingFor(u, p, x.cpa, rulings) : null);
      if (limit && x.total > limit.left && !(u.stage.reserve === "I" && limit.total > 0)) add("illegal", `${u.name} may spend ${fmt(limit.left)} more CP; this move needs ${fmt(x.total)}. ${limit.why}`, null);
      return { id: u.id, name: u.name, cpa: p.cpa, why: p.why, before, cpaUsed: x.cpa, rides: rides({ u, p }), after: before + x.total, dp, coh: u.coh, cohAfter: after, limit, crossed: crossed(u, u.coh, after), rests: restsNeeded(after) };
    });
    const leadIds = new Set(lead.form.members.map((m) => m.u.id));
    const worst = units.filter((x) => leadIds.has(x.id)).reduce((a, b) => (b.dp > a.dp || (b.dp === a.dp && b.after > a.after) ? b : a));
    for (const x of parts) if (x.dp > 0) add("cost", `${parts.length > 1 ? `${x.name}: over its` : "Over the"} CPA of ${fmt(x.cpa)}, ${fmt(x.dp)} Disorganization ${x.dp === 1 ? "Point" : "Points"}.`, "6.21");
    if (plan.half === "own" && ["none", "contact"].includes(plan.breakOff) && active.length && form.members.some((m) => m.u.stage.contact === "engaged")) add("illegal", "An Engaged unit pays 4 CP to break off, also when no enemy Zone of Control is there any more.", "8.24, 8.63");
    if (plan.half === "own" && plan.breakOff === "none" && active.length && form.members.some((m) => m.u.stage.contact === "contact")) add("note", "The last move ended in an enemy Zone of Control. If the enemy is still there, choose Contact: 2 CP to break off.", "8.24, 8.62");
    if (plan.half === "enemy" && plan.breakOff === "none" && active.length && form.members.some((m) => m.u.stage.contact === "contact")) add("note", "The last move ended in an enemy Zone of Control. A unit still in one may not React. It may Retreat Before Assault, and then pays 2 CP to break off.", "8.53c, 8.64");
    if (breakOff && !plan.nearEnemy) add("note", "If the enemy next to the start hex is larger than a battalion, tick the box for it: half of any breakdowns then stay in the start hex.", "21.41");
    const packed = form.members.filter((m) => m.p.motorizing.full && !m.p.motorized);
    if (packed.length) add("note", `The cargo of ${names(packed)} fills trucks needed to carry it, so it walks. Unload some to ride.`, "8.95, 53.11");
    for (const m of form.members) {
      if (!m.u.hq || !truckTotal(m.u)) continue;
      if (m.pool && m.pool.full) add("note", `The cargo on the trucks of ${m.u.name} and its battalions leaves too little room for the ${fmt(m.pool.need)} TOE points on foot, so nobody rides.`, "8.95, 53.11");
      else if (m.pool && m.pool.need > m.pool.have) add("note", `The trucks of ${m.u.name} and its battalions can carry ${fmt(m.pool.have)} of the ${fmt(m.pool.need)} TOE points on foot under it, so nobody rides.`, "8.96");
      else if (!m.u.carry && membersOf(game, m.u.id).some((u) => u.mob === "foot" && ownToe(u) && form.members.some((x) => x.u.id === u.id && !x.p.motorized))) add("note", `${m.u.name} holds trucks but its battalions walk. To have them ride, tick "Trucks carry its battalions" on its page.`, "8.95, 8.96");
    }
    for (const t of new Map(units.flatMap((x) => x.crossed.map((c) => [c.effect, c]))).values()) add("cost", `Cohesion reaches ${fmt(t.at)}: ${t.effect}`, t.case);
    if (plan.half === "enemy" && form.anyFoot) add("note", "In the enemy's half a move is a Reaction or a Retreat Before Assault. Units on foot may not React.", "8.53a");
    if (plan.half === "enemy" && breakOff) add("note", "A unit in Contact or Engaged may Retreat Before Assault, but may not React.", "8.53, 8.64");
    const again = plan.half === "own" ? form.members.filter((m) => m.u.cls !== "convoy") : [];
    if (again.length && again.every((m) => m.u.stage.freed)) add("note", "Released from Reserve: it may move in this Movement Segment even if no enemy unit is within 2 hexes.", "18.25");
    else if (again.some((m) => m.u.stage.freed === false)) add("note", "It was released from Reserve earlier this stage. Its free move is for the Movement Segment right after the release only. In a later one it may move only if it stopped within 2 hexes of an enemy unit.", "18.25, 8.23");
    else if (again.some((m) => m.u.stage.moved && !m.u.stage.reserve && !m.u.stage.freed)) add("note", "This stack has already moved this stage. It may move again only if it stopped within 2 hexes of an enemy unit.", "8.23");
    if (plan.half === "enemy") for (const { u } of form.members) if (u.flags.release !== "none") { const c = partOf.get(u.id).cpa, most = c == null ? null : u.flags.release === "II" ? Math.floor(c / 2) : c, x = partOf.get(u.id).total + u.stage.own + u.stage.enemy; if (most != null && x > most) add("note", `${u.name} was released from Reserve ${u.flags.release}. If this move is its own choice, it may spend at most ${fmt(most)} CP in the whole stage; this makes ${fmt(x)}.`, u.flags.release === "II" ? "18.24" : "18.23"); }
    if (form.members.some((m) => m.u.rp)) {
      add("note", "Replacement Points move in the Truck Convoy Phase.", "20.46");
      if (plan.half === "own" && plan.steps.some((s) => s.zoc && !s.friend)) add("illegal", "Replacement Points may enter an enemy Zone of Control only where a friendly unit already stands.", "20.42");
    }
    const escorted = Object.values(game.units).some((u) => isCombat(u) && ownToe(u) > 0 && normHex(topOf(game, u).hex) === start);
    if (form.members.some((m) => m.u.cls === "squad")) {
      add("note", "Tank squadrons do not move in the Movement Segment, unless attached.", "5.2");
      if (plan.steps.some((s) => s.zoc)) add("illegal", "Tank squadrons may not enter an enemy Zone of Control.", "22.63");
      if (plan.half === "enemy" && !escorted) add("note", "A tank squadron alone in its hex is eliminated when an enemy combat unit comes next to it. It gets away only together with a combat unit.", "22.63");
    }
    for (const x of parts) {
      const others = x.form.members.filter((m) => m.p.cpa != null && m.p.cpa > x.cpa), slow = x.form.members.filter((m) => m.p.cpa === x.cpa);
      if (others.length && slow.length) add("note", `${parts.length > 1 ? `${x.name}: ` : ""}CPA is ${fmt(x.cpa)} because of ${names(slow)}. Without ${slow.length > 1 ? "them" : "it"} the CPA would be ${fmt(Math.min(...others.map((m) => m.p.cpa)))}.`, "6.15");
    }

    if (form.members.some((m) => m.u.cls === "convoy")) {
      if (form.members.some((m) => m.u.cls !== "convoy")) add("illegal", "Convoy trucks move on their own, in the Truck Convoy Phase. Move the combat units separately.", "8.18, 53.21");
      if (plan.half === "enemy") {
        if (escorted) add("note", "Trucks may React only while stacked with a combat unit, and only if the CPA of the enemy unit is less than 6 above theirs or no assault on them is announced.", "8.53a, 8.53b");
        else add("illegal", "Convoy trucks may move in the enemy's half only to React, and only when stacked with a combat unit of ours.", "8.53a");
      }
    }

    // Fuel
    const movers = form.members;
    const pools = (s) => ({ hex: have(game, start, s), cargo: sum(movers, (m) => Number(m.u.cargo[s]) || 0) });
    const fuelRows = new Map(), fuelNeeds = [];
    for (const { u } of movers) {
      const rates = fuelRates(u, rulings), mcp = partOf.get(u.id).moveCp, n = legFuel(u, perFive(rates), mcp, rulings);
      if (n) fuelNeeds.push({ id: u.id, n });
      for (const r of u.cls === "convoy" ? legsOf(u).map((g) => ({ label: "Convoy trucks", toe: g.n, rate: 1, prior: g.cp })) : rates) {
        const prior = r.prior || 0, key = `${r.label}|${r.rate}|${mcp}|${prior}`, row = fuelRows.get(key) || { label: r.label, rate: r.rate, cp: mcp, prior, fives: Math.ceil((prior + mcp) / 5) - Math.ceil(prior / 5), toe: 0, assumed: !!r.assumed };
        row.toe += r.toe; fuelRows.set(key, row);
      }
    }
    const tanks = Object.fromEntries(movers.map((m) => [m.u.id, Number(m.u.fuel) || 0]));
    const fuelPools = { ...pools("fuel"), tanks }, order = plan.fuelOrder === "tanks" ? ["tanks", "hex", "cargo"] : ["hex", "cargo", "tanks"];
    const fuelNeed = sum(fuelNeeds, (n) => n.n), fuelDraw = draw(fuelNeeds, fuelPools, order);
    const reach = fuelNeed || movers.some((m) => perFive(fuelRates(m.u, rulings))) ? greatestCp(movers, fuelPools, order, rulings) : null;
    const fuel = { need: fuelNeed, rows: [...fuelRows.values()].map((r) => ({ ...r, n: fuelFor(r.toe * r.rate, r.prior + r.cp, rulings) - fuelFor(r.toe * r.rate, r.prior, rulings) })), have: fuelPools.hex + fuelPools.cargo + sum(Object.values(tanks)),
      hex: fuelPools.hex, cargo: fuelPools.cargo, tanks: sum(Object.values(tanks)), draw: fuelDraw, short: fuelDraw.short, reach };
    if (fuel.short > 0) add("illegal", `${fmt(fuel.short)} Fuel Points short. This fuel pays for at most ${fmt(reach)} CP of movement.`, "49.15");
    if (fuel.rows.some((r) => r.assumed && r.n)) add("note", `No fuel rate is printed for ${fuel.rows.filter((r) => r.assumed).map((r) => r.label).join(", ")}. The house ruling is used.`, "49.13");

    // Water
    const waterNeeds = [], waterRows = new Map(), byUnit = {};
    if (plan.water && lead.total > 0) for (const { u } of movers) {
      const list = waterFor(u, hot, rulings), n = sum(list, (x) => x.n);
      const due = Math.max(0, n - (u.stage.waterPaid || 0));
      if (due) { waterNeeds.push({ id: u.id, n: due }); byUnit[u.id] = due; }
      for (const x of list) waterRows.set(x.label, (waterRows.get(x.label) || 0) + x.n);
      if (n - due) waterRows.set("Already issued", (waterRows.get("Already issued") || 0) - (n - due));
    }
    const waterPools = pools("water"), waterDraw = draw(waterNeeds, waterPools, ["hex", "cargo"]);
    const water = { need: sum(waterNeeds, (n) => n.n), rows: [...waterRows].map(([label, n]) => ({ label, n })), have: waterPools.hex + waterPools.cargo, hex: waterPools.hex, cargo: waterPools.cargo, draw: waterDraw, byUnit, short: waterDraw.short, hot, tracked: plan.water };
    const dry = { stop: [], over: [], walk: [] };
    for (const m of movers) {
      const x = partOf.get(m.u.id);
      if (!waterDraw.shortBy[m.u.id]) continue;
      if (m.p.vehicles || m.p.motorized) dry.stop.push(m);
      else if (plan.half === "own" && x.cpa != null && m.u.stage.own + m.u.stage.enemy + x.total > x.cpa) dry.over.push(m);
      else dry.walk.push(m);
    }
    const lacking = (ms) => fmt(sum(ms, (m) => waterDraw.shortBy[m.u.id]));
    if (dry.stop.length) add("illegal", `${lacking(dry.stop)} Water Points short for ${names(dry.stop)}. Vehicles without water may not move.`, "52.51");
    if (dry.over.length) add("illegal", `No water for ${names(dry.over)}. Infantry without water may not go over its CPA.`, "52.52");
    if (dry.walk.length) add("note", `No water for ${names(dry.walk)}. Infantry without water may not go over its CPA or attack.`, "52.52");

    // Breakdown
    const storm = lead.storm;
    const groups = breakdownGroups(movers, { bp, bpLight }, { hot, storm: (u) => partOf.get(u.id).storm, gt: game.gt });
    // Stacking at the end
    if (validHex(endHex) && active.length) {
      const limit = REF.terrain[active[active.length - 1].terrain].stack, stay = Object.values(game.units).filter((u) => !u.parent && normHex(u.hex) === endHex && !tops.includes(u.id)), go = tops.map((id) => game.units[id]), there = stackIn(game, endHex, stay), all = stackIn(game, endHex, [...stay, ...go]);
      if (limit != null && all > there && all > limit) add("illegal", `${endHex} would hold ${fmt(all)} Stacking Points; its limit is ${limit}.`, "9.31");
      const small = loose(game, endHex, [...stay, ...go]); if (small > 5 && small > loose(game, endHex, stay)) add("illegal", `${endHex} would hold ${small} companies and batteries that are attached to nothing; its limit is 5.`, "9.25");
    }
    const rank = { illegal: 0, unknown: 1, cost: 2, note: 3 };
    issues.sort((a, b) => rank[a.level] - rank[b.level]);
    return { tops, form, parts, cpa: lead.cpa, start, endHex, steps, breakOff, extra, moveCp, total, bp, bpLight, storm, units, worst, fuel, water, groups, issues, legal: !issues.some((i) => i.level === "illegal"), engineer };
  }

  /** Greatest movement CP the fuel allows, in one segment. */
  /** Fuel Points short when each formation of a stack spends its own `cp` moving. */
  function fuelShort(game, parts, start) {
    const rulings = { ...defaultRulings(), ...game.rulings }, ms = parts.flatMap((x) => x.members.map((m) => ({ u: m.u, cp: x.cp })));
    return draw(ms.map(({ u, cp }) => ({ id: u.id, n: legFuel(u, perFive(fuelRates(u, rulings)), cp, rulings) })), { hex: have(game, start, "fuel"), cargo: sum(ms, (m) => Number(m.u.cargo.fuel) || 0), tanks: Object.fromEntries(ms.map((m) => [m.u.id, Number(m.u.fuel) || 0])) }, ["hex", "cargo", "tanks"]).short;
  }
  function greatestCp(movers, pools, order, rulings) {
    const cost = (cp) => draw(movers.map(({ u }) => ({ id: u.id, n: legFuel(u, perFive(fuelRates(u, rulings)), cp, rulings) })), pools, order).short;
    const step = 0.5;
    let cp = 0;
    while (cp < 200 && cost(cp + step) <= 1e-9) cp += step;
    return cp;
  }

  /* ---------- committing: every change is one undoable log entry ---------- */
  /** A copy that shares nothing. Like a trip through JSON, which a saved game makes anyway, but three times faster: no undefined, no NaN. */
  function clone(x) {
    if (x === null || typeof x !== "object") return typeof x === "number" && !Number.isFinite(x) ? null : x;
    if (Array.isArray(x)) { const n = x.length, out = new Array(n); for (let i = 0; i < n; i++) out[i] = x[i] === undefined ? null : clone(x[i]); return out; }
    const out = {}; for (const k of Object.keys(x)) if (x[k] !== undefined) out[k] = clone(x[k]); return out;
  }
  /** Would the two be saved as the same thing? */
  function alike(a, b) {
    if (a === b) return true; if (a === null || b === null || typeof a !== "object" || typeof b !== "object") return clone(a) === clone(b);
    if (Array.isArray(a) !== Array.isArray(b)) return false; if (Array.isArray(a)) return a.length === b.length && a.every((x, i) => alike(x, b[i]));
    const ka = Object.keys(a).filter((k) => a[k] !== undefined), kb = Object.keys(b).filter((k) => b[k] !== undefined); return ka.length === kb.length && ka.every((k) => k in b && alike(a[k], b[k]));
  }
  const FIELDS = ["gt", "ops", "weather", "rulings", "routes", "markers", "seq", "name", "side", "note", "places", "supply", "fresh", "mend", "replace", "sea", "works", "recon", "air", "fleet", "rail", "gone", "score", "rommel", "scenario", "setup", "raids", "notes", "pilot"];
  function commit(game, title, lines, change) {
    const next = clone({ ...game, log: [] });
    change(next);
    const undo = { units: {}, stocks: {}, fields: {} };
    for (const box of ["units", "stocks"]) {
      for (const k of new Set([...Object.keys(game[box]), ...Object.keys(next[box])])) {
        if (!alike(game[box][k], next[box][k])) undo[box][k] = game[box][k] === undefined ? null : clone(game[box][k]);
      }
    }
    for (const f of FIELDS) if (!alike(game[f], next[f])) undo.fields[f] = game[f] === undefined ? null : clone(game[f]);
    next.log = [...game.log, { n: game.log.length + 1, gt: game.gt, ops: game.ops, title, lines, undo, at: new Date().toISOString() }];
    return next;
  }
  function undo(game) {
    if (!game.log.length || !game.log[game.log.length - 1].undo) return game;
    const next = clone({ ...game, log: [] }), last = game.log[game.log.length - 1];
    for (const box of ["units", "stocks"]) for (const [k, v] of Object.entries(last.undo[box])) { if (v === null) delete next[box][k]; else next[box][k] = clone(v); }
    for (const [f, v] of Object.entries(last.undo.fields)) { if (v === null) delete next[f]; else next[f] = clone(v); }
    next.log = game.log.slice(0, -1);
    return next;
  }

  /** The log keeps every line, but only the last stages keep what Undo needs, so a long campaign does not grow without end. */
  function trimLog(game, stages = 3) {
    const now = 3 * game.gt + game.ops; let last = -1; game.log.forEach((e, i) => { if (now - (3 * e.gt + e.ops) > stages) last = i; });
    return last < 0 || !game.log[last].undo ? game : { ...game, log: game.log.map((e, i) => (i <= last && e.undo ? { ...e, undo: null } : e)) };
  }
  /** Our next Movement Segment starts: those just released may move in it, and Reserve II can no longer be released as Reserve I (18.13, 18.25). */
  /** Ammunition in a hex, on the ground or with a unit (50.12). */
  const armedAt = (game, hex) => have(game, hex, "ammo") > 0 || Object.values(game.units).some((u) => u.cargo.ammo > 0 && u.cls !== "convoy" && normHex(topOf(game, u).hex) === hex);
  function segmentBegins(n) { for (const u of Object.values(n.units)) { if (u.stage.freed === "next") u.stage.freed = true; delete u.stage.wasI; } }
  /** What a marker needs to remember so the vehicles can be repaired: type and nationality. */
  function madeOf(u, truck, group) {
    const w = truck ? null : u.groups[group].w, nat = w ? w.split("|")[0] : u.side === "cw" ? "cw" : u.nat === "German" ? "de" : u.nat === "Italian" ? "it" : "";
    return { nat, ...(truck ? { truck } : w ? { w } : { code: u.code }) };
  }
  /** Commit a planned move. `rolls` maps breakdown group key to a two-dice result. */
  function commitMove(game, plan, rolls) {
    const r = planMove(game, plan);
    const lines = [], results = [];
    for (const g of r.groups.filter((x) => x.due)) {
      const roll = rolls[g.key];
      if (!ROLLS.includes(roll)) throw new Error(`Enter the breakdown roll for ${g.label} (two dice, 11 to 66).`);
      const pct = percentFor(g.col, roll), loss = lossFor(g.size, pct), split = spreadLoss(g.parts, loss);
      results.push({ g, loss, split });
      lines.push(`Breakdown, ${g.label}: column ${g.column}, roll ${roll}, ${pct}% of ${g.size} = ${loss} broken down`);
    }
    const title = `${r.tops.map((id) => game.units[id].name).join(", ")}: ${r.start || "?"} to ${r.endHex || "?"}, ${fmt(r.total)} CP`;
    const cps = r.parts.map((x) => `${r.parts.length > 1 ? `${x.name}: ` : ""}CP ${fmt(x.total)} of ${fmt(x.cpa)}. Disorganization ${fmt(x.dp)}.`).join(" ");
    lines.unshift(`${cps} Fuel ${fmt(r.fuel.need)}. Water ${fmt(r.water.need)}${r.water.short > 0 ? `, ${fmt(r.water.short)} short` : ""}. Breakdown Points ${fmt(r.bp)}.`);
    if (!r.legal) lines.push(`Played against the rules: ${r.issues.filter((i) => i.level === "illegal").map((i) => i.text).join(" ")}${plan.override ? ` Reason: ${plan.override}` : ""}`);
    const rulings = { ...defaultRulings(), ...game.rulings };
    return commit(game, title, lines, (n) => {
      if (plan.half === "own") for (const u of Object.values(n.units)) { delete u.stage.seg; delete u.stage.pin; delete u.stage.segBy; delete u.stage.shot; }     // a new Movement Segment ends the Combat Segment
      const total = new Map(r.parts.flatMap((x) => x.form.members.map((m) => [m.u.id, x.total]))), broke = new Map();
      const takeCargo = (s, amount) => { for (const { u } of r.form.members) { const c = n.units[u.id].cargo, x = Math.min(amount, c[s]); c[s] -= x; amount -= x; } };
      for (const [s, d] of [["fuel", r.fuel.draw], ["water", r.water.draw]]) {
        takeStock(n, r.start, s, d.used.hex);
        takeCargo(s, d.used.cargo);
      }
      if (plan.half === "own" && r.units.some((x) => !["convoy", "squad"].includes(n.units[x.id].cls) && !n.units[x.id].rp)) segmentBegins(n);
      for (const x of r.units) {
        const u = n.units[x.id], s = u.stage;
        s[plan.half === "own" ? "own" : "enemy"] += total.get(x.id); if (total.get(x.id) > 0) s.went = true;
        if (x.rides) { const k = plan.half === "own" ? "rode" : "rodeEnemy"; s[k] = (s[k] || 0) + total.get(x.id); }
        u.coh = x.cohAfter; s.bp += r.bp; s.bpLight += r.bpLight; if (plan.half === "own") { s.moved = true; if (s.freed) s.freed = false; } if (u.cls === "convoy") { s.legs = legsOf(u).map((g) => ({ n: g.n, cp: g.cp + r.moveCp })); s.moveCp = (s.moveCp || 0) + r.moveCp; }
        s.contact = r.steps.length && r.steps[r.steps.length - 1].step.zoc ? "contact" : "none";
        u.fuel = Math.max(0, u.fuel - (r.fuel.draw.used.tanks[x.id] || 0));
        // A unit counts as watered only if it got all it needed; points paid towards a shortage are remembered.
        if (r.water.tracked && total.get(x.id) > 0 && !u.flags.noWater) {
          const lack = r.water.draw.shortBy[x.id] || 0;
          if (lack) s.waterPaid = (s.waterPaid || 0) + (r.water.byUnit[x.id] || 0) - lack;
          else { s.watered = true; if (walks(u)) s.men = true; s.wateredTrucks = truckTotal(u); s.waterPaid = 0; if (u.dry) u.dry = 0; }
        }
        if (r.endHex) { if (r.endHex !== u.hex && root.CNA.partSas) root.CNA.partSas(n, u); u.hex = r.endHex; }
        if (r.tops.includes(x.id) && u.parent && r.endHex && r.endHex !== r.start) {
          u.parent = null; lines.push(`${u.name} was still attached, so it is now detached. No CP was charged for that (19.43).`);
        }
      }
      for (const g of r.groups) if (g.col > 0) for (const p of g.parts) n.units[p.id].stage.cols[g.cat] = Math.max(g.col, n.units[p.id].stage.cols[g.cat] || 0);
      const end = r.endHex || r.start, stay = plan.nearEnemy && r.start && end !== r.start;
      for (const { g, loss, split } of results) {
        let behind = stay ? Math.ceil(loss / 2) : 0;                       // 21.41
        g.parts.forEach((p, i) => {
          if (!split[i]) return;
          const u = n.units[p.id], back = Math.min(behind, split[i]); behind -= back;
          if (p.truck) u.trucks[p.truck] -= split[i]; else u.groups[p.group].toe -= split[i];
          for (const [hex, count] of [[r.start, back], [end, split[i] - back]]) if (count) {
            const m = { id: ++n.seq, hex, what: p.what, n: count, from: u.name, side: u.side, gt: n.gt, ops: n.ops, ...madeOf(u, p.truck, p.group) };
            n.markers.push(m);
            if (p.truck) { if (!broke.has(u.id)) broke.set(u.id, []); broke.get(u.id).push({ m, truck: p.truck }); }
          }
        });
        if (stay && loss) lines.push(`${Math.ceil(loss / 2)} of the ${loss} ${g.label} broken down stay in ${r.start} (21.41)`);
      }
      for (const x of r.units) dropAmmo(n.units[x.id], root.CNA.oneFire(game.units[x.id]), lines, { trucks: game.units[x.id].trucks });
      // 21.43: cargo the remaining trucks cannot hold stays with the broken-down ones.
      for (const [id, list] of broke) {
        const u = n.units[id], lost = dropCargo(u);
        if (!Object.keys(lost).length) continue;
        const weight = (x) => x.m.n * REF.trucks[x.truck].cap.fuel, all = sum(list, weight);
        list.forEach((x, i) => {
          x.m.cargo = {};
          for (const s of Object.keys(lost)) { const share = i === list.length - 1 ? lost[s] - sum(list.slice(0, -1), (y) => y.m.cargo[s] || 0) : Math.floor(lost[s] * weight(x) / all); if (share) x.m.cargo[s] = share; }
        });
        for (const x of list) if (!Object.keys(x.m.cargo).length) delete x.m.cargo;
        lines.push(`Left with broken-down trucks of ${u.name}: ${Object.entries(lost).map(([s, v]) => `${fmt(v)} ${s}`).join(", ")} (21.43). Moving it to other trucks costs 2 CP (21.45).`);
      }
      for (const x of r.units) { const u = n.units[x.id]; u.fuel = Math.min(u.fuel, Math.max(tankCapacity(u, rulings), 0)); u.stage.wateredTrucks = Math.min(u.stage.wateredTrucks || 0, truckTotal(u)); }
    });
  }

  /** How full a unit's trucks are: 1 is full, more is overloaded. */
  function truckLoad(cargo, trucks) {
    const load = SUPPLIES.filter((s) => cargo[s] > 0), types = TRUCKS.filter((t) => trucks[t] > 0), cap = (t, s) => REF.trucks[t].cap[s]; if (!load.length) return 0; if (!types.length) return Infinity;
    // The best way to share the load among the types. Each type has a price per point; the hardest set of prices gives the answer, and it is one where some supplies fit two types equally well.
    const at = (w) => sum(load, (s) => cargo[s] * Math.min(...types.map((t) => w[t] / cap(t, s)))) / sum(types, (t) => trucks[t] * w[t]); let worst = 0;
    const grow = (w) => { const rest = types.filter((t) => !w[t]); if (!rest.length) { worst = Math.max(worst, at(w)); return; } for (const t of rest) for (const u of types) if (w[u]) for (const s of load) grow({ ...w, [t]: w[u] * cap(t, s) / cap(u, s) }); };
    grow({ [types[0]]: 1 }); return worst;
  }

  /** CPA for anything but movement: CPA 0 counts as 10 (6.11). */
  function workCpa(game, id) {
    const known = inPlace(game, id).filter((m) => m.p.cpa != null).map((m) => m.p.cpa || 10);
    return known.length ? Math.min(...known) : null;
  }
  /** CP spent on anything other than movement: combat, attaching, digging in. */
  function spendCp(game, ids, cp, half, label) {
    const lines = [];
    return commit(game, `${ids.map((id) => game.units[id].name).join(", ")}: ${fmt(cp)} CP, ${label}`, lines, (n) => {
      for (const id of ids) {
        const cpa = workCpa(game, id);
        for (const { u, p } of inPlace(game, id)) {
          const x = n.units[u.id], convoy = u.cls === "convoy", dp = convoy ? 0 : cohLoss(u, cpa, cp);
          if (convoy && cpa != null && u.stage.own + u.stage.enemy + cp > cpa) lines.push(`${u.name} is past its extended CPA of ${fmt(cpa)}. Its trucks count as broken down (53.22)`);
          x.stage[half === "own" ? "own" : "enemy"] += cp; x.coh -= dp;
          if (rides({ u, p })) { const k = half === "own" ? "rode" : "rodeEnemy"; x.stage[k] = (x.stage[k] || 0) + cp; }
          if (dp) lines.push(`${u.name}: ${fmt(dp)} Disorganization, Cohesion ${fmt(u.coh)} to ${fmt(x.coh)}`);
        }
      }
    });
  }

  /** End the Operations Stage: rest recovery first, then the ledger is cleared. */
  function endStage(game) {
    const lines = [], dry = [], parched = [], rulings = { ...defaultRulings(), ...game.rulings };
    const last = game.ops === 3, gt = last ? game.gt + 1 : game.gt, ops = last ? 1 : game.ops + 1;
    const next = commit(game, `End of GT ${game.gt}, Operations Stage ${game.ops}`, lines, (n) => {
      const teaching = new Set(Object.values(n.units).map((u) => u.stage.train)), building = n.works ? root.CNA.worksEnd(n, `${gt}/${ops}`, lines) : [];
      for (const u of Object.values(n.units)) {
        const s = u.stage;
        const rests = !s.flown && !u.flags.working && !u.flags.rail && !s.train && !teaching.has(u.id);                            // 6.24
        if (u.train || s.train) root.CNA.trainingEnds(n, u, `${gt}/${ops}`, lines, rulings);
        if (s.own + s.enemy === 0 && u.coh < 0 && rests) {
          const to = Math.min(0, u.coh + 5);
          lines.push(`${u.name} rested: Cohesion ${fmt(u.coh)} to ${fmt(to)}`); u.coh = to;
        }
        if (walks(u) && !s.watered && !s.men && !u.landed && u.hex && !u.flags.noWater) dry.push(u.name);
        if (u.hex && s.own + s.enemy > 0 && !u.flags.noWater && sum(waterFor(u, game.weather.kind === "hot", rulings).filter((x) => x.label !== "Infantry unit"), (x) => x.n) > (s.waterPaid || 0)) parched.push(u.name);
        const keep = { halfRations: u.flags.halfRations && !last, noPasta: u.flags.noPasta && !last };
        if (u.cls === "squad" && s.own + s.enemy > (profile(u).cpa || 25)) keep.tired = true;               // 22.66
        const contact = s.contact === "engaged" ? "contact" : s.contact; if (u.landed) { u.landed -= 1; if (!u.landed) delete u.landed; } u.stage = { ...emptyStage(), contact }; u.flags = { ...emptyFlags(), ...keep };
      }
      if (last && root.CNA.raidsEnd) root.CNA.raidsEnd(n, game.gt, lines);
      for (const [hex, p] of Object.entries(n.places || {})) {
        if (!p.drawn) continue;
        const left = Math.min(p.drawn, (n.stocks[hex] || {}).water || 0); delete p.drawn;
        if (left && !root.CNA.isDump(n, hex)) { n.stocks[hex].water -= left; lines.push(`${fmt(left)} water drawn at ${hex} is lost: there is no dump to keep it in (54.13)`); }
      }
      if (n.air) root.CNA.airEnd(n, lines);
      for (const id of building) root.CNA.crewOf(n, id).flags.working = true;
      if (n.sea) root.CNA.portsEnd(n, lines);
      if (n.fleet) root.CNA.shipsEnd(n, lines);
      n.fresh = {};
      // Convoys without a truck and replacement entries without a point are only names, and a long campaign makes hundreds.
      const used = new Set([...Object.values(n.units).map((u) => u.parent), ...((n.works || {}).jobs || []).flatMap((j) => j.crew || []), ...Object.values((n.gone || {}).picks || {}).flat()]);
      const shells = Object.values(n.units).filter((u) => (u.cls === "convoy" || u.rp) && !used.has(u.id) && !u.trip && !truckTotal(u) && !sum(u.groups, (g) => g.toe || 0) && !u.fuel && !SUPPLIES.some((s) => u.cargo[s]));
      for (const u of shells) delete n.units[u.id];
      if (shells.length) lines.push(`Empty and taken off the list: ${shells.slice(0, 12).map((u) => u.name).join(", ")}${shells.length > 12 ? ` and ${shells.length - 12} more` : ""}`);
      n.gt = gt; n.ops = ops; n.weather = { kind: "normal", maps: [], set: false };
    });
    if (dry.length) lines.push(`No water recorded for: ${dry.slice(0, 12).join(", ")}${dry.length > 12 ? ` and ${dry.length - 12} more` : ""}. Infantry need 1 per unit each stage (52.41).`);
    if (parched.length) lines.push(`No water recorded for the vehicles of: ${parched.slice(0, 12).join(", ")}${parched.length > 12 ? ` and ${parched.length - 12} more` : ""}. They spent CP, so each point needed 1 (52.42).`);
    return next;
  }

  function newGame(o) {
    return { format: 1, id: o.id, name: o.name, side: o.side, gt: o.gt, ops: o.ops || 1, weather: { kind: "normal", maps: [], set: false }, rulings: defaultRulings(), units: {}, stocks: {}, markers: [], routes: [], places: {}, supply: {}, fresh: {}, seq: 0, log: [] };
  }

  root.CNA = { stackIn, looseIn: loose, garrisonOf, fuelShort, basisOf, samePlace, trimLog, airPinned, cohLoss, segmentBegins, madeOf, names, legsOf, ceilingFor, sum, ownToe, walks, codeOf, draw, placeAt, endless, railWater, piped, have, noStock, takeStock, stageKey, perFive, fuelFor, REF, RULINGS, TRUCKS, SUPPLIES, ROLLS, defaultRulings, makeUnit, profile, formation, inPlace, rides, membersOf, childrenOf, topOf, spOf, isCombat, stepCost, planMove, commitMove, commit, undo, spendCp, endStage, newGame, newStep, newPlan,
    odds, columnFor, percentFor, lossFor, spreadLoss, breakdownGroups, tankCapacity, fuelRates, waterFor, motorizing, truckLoad, loadOf, dropAmmo, dropCargo, parentRef, workCpa, barOf, ratingName, toeOf, dpFor, restsNeeded, seasonOf, dateOf, weatherAt, truckTotal, normHex, validHex, fmt, clone, emptyStage, emptyFlags };
})(typeof window !== "undefined" ? window : globalThis);
