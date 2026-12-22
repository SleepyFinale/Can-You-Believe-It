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
  };
})();
