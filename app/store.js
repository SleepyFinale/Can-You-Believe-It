/* Saved games, kept in this browser (IndexedDB). One record per game. */
(function () {
  "use strict";
  let opening;
  const open = () => (opening = opening || new Promise((ok, no) => {
    const r = indexedDB.open("cna-staff", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("games", { keyPath: "id" });
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  }));
  let copies;                                                                  // a database of its own, so an older tab cannot block it
  const openCopies = () => (copies = copies || new Promise((ok, no) => {
    const r = indexedDB.open("cna-staff-copies", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("copies", { keyPath: "id" });
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  }));
  const run = async (mode, f) => {
    const db = await open();
    return new Promise((ok, no) => {
      const t = db.transaction("games", mode), r = f(t.objectStore("games"));
      t.oncomplete = () => ok(r.result);
      t.onerror = t.onabort = () => no(t.error);
    });
  };
  window.CNAStore = {
    list: () => run("readonly", (s) => s.getAll()),
    /** Refuses with an error named "conflict" if another tab has saved this game since. */
    put: async (g, base) => {
      const db = await open();
      return new Promise((ok, no) => {
        const t = db.transaction("games", "readwrite"), s = t.objectStore("games"), r = s.get(g.id);
        let clash = false, gone = false;
        r.onsuccess = () => { if ((r.result ? r.result.rev || 0 : null) !== base) { clash = true; gone = !r.result; t.abort(); } else s.put(g); };
        t.oncomplete = () => ok();
        t.onerror = t.onabort = () => no(clash ? Object.assign(new Error("changed in another tab"), { name: "conflict", gone }) : t.error);
      });
    },
    remove: (id) => run("readwrite", (s) => s.delete(id)),
    /** A copy of the game as it stood, kept apart from the games. The newest dozen of each game stay. */
    snap: async (g) => {
      const db = await openCopies();
      return new Promise((ok, no) => {
        const t = db.transaction("copies", "readwrite"), s = t.objectStore("copies"), r = s.getAll();
        r.onsuccess = () => {
          const id = `${g.id}|${String(g.gt).padStart(3, "0")}${g.ops}`, old = r.result.filter((x) => x.of === g.id && x.id !== id).sort((a, b) => (a.at < b.at ? 1 : -1));
          for (const x of old.slice(11)) s.delete(x.id);
          s.put({ id, of: g.id, gt: g.gt, ops: g.ops, at: new Date().toISOString(), game: { ...g, log: g.log.map((e) => ({ ...e, undo: null })) } });
        };
        t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error);
      });
    },
    snaps: async (of) => { const db = await openCopies(); return new Promise((ok, no) => { const r = db.transaction("copies").objectStore("copies").getAll(); r.onsuccess = () => ok(r.result.filter((x) => !of || x.of === of).sort((a, b) => (a.at < b.at ? 1 : -1))); r.onerror = () => no(r.error); }); },
    dropSnaps: async (of) => { const db = await openCopies(), all = await window.CNAStore.snaps(of); return new Promise((ok, no) => { const t = db.transaction("copies", "readwrite"); for (const x of all) t.objectStore("copies").delete(x.id); t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error); }); },
    /** Ask the browser not to clear saved games when the disk is full. */
    keep: async () => { try { return await navigator.storage.persist(); } catch { return false; } },
  };
})();
