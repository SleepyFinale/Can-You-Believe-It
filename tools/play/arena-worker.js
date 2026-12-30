/* One thread of the arena: plays whole games between two players and reports what came of them. Started by arena.html. */
self.window = self;
const APP = ["reference", "engine", "supply", "repair", "replace", "port", "build", "rail", "patrol", "air", "combat", "campaign", "captives", "army", "organize", "turn", "airwar", "airhit", "malta", "fleet", "setup", "mapdata", "map", "raid"].map((n) => `/app/${n}.js`);
const PLAY = ["core", "land", "base", "staff", "sea"].map((n) => `/app/computer/${n}.js`).concat(["air", "raid"].map((n) => `/tools/play/${n}.js`), ["computer", "strong"].map((n) => `/app/computer/${n}.js`));
importScripts(...APP, ...PLAY);
self.onmessage = async (m) => {
  const job = m.data; let out;
  try { out = await P.match(job, (text) => self.postMessage({ say: text })); } catch (e) { out = { error: `${e.message} ${String(e.stack).slice(0, 600)}` }; }
  self.postMessage({ job, out });
};
