/* The github.io copy's service worker (issue #481). tools/github_io.py puts it in place of the real sw.js there.

   Browsers that opened loopy on amalrajvinoth.github.io/loopy before kept a saved copy of the whole site, and
   loopy's old helper opened every page from it. When such a browser next checks for an update, it gets this file.
   It throws the saved copy away and reloads open loopy tabs, which then get the page that moves to loopykids.de.
   It answers no requests itself, so every page comes from the github.io copy as it is now. */
self.addEventListener("install", function () { self.skipWaiting(); });

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (names) {
    var old = names.filter(function (n) { return n.indexOf("loopy-") === 0; });
    return Promise.all(old.map(function (n) { return caches.delete(n); })).then(function () {
      // Only a browser that had the old copy has a tab showing an old page. A first visit reloads nothing.
      if (!old.length) return null;
      return self.clients.claim().then(function () {
        return self.clients.matchAll({ type: "window" });
      }).then(function (tabs) {
        return Promise.all(tabs.map(function (tab) { return tab.navigate(tab.url).catch(function () { return null; }); }));
      });
    });
  }));
});
