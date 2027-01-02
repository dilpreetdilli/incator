/* IncAtor service worker: lets the app open instantly and when offline, and shows work order notifications from your IncAtor server.
   Your data is never touched (it lives in the browser / your Google Drive).
   v141: IncAtor is index.html + app.js + styles.css. The page asks for app.js?v=<update> and styles.css?v=<fingerprint>, so a new
   index.html always asks for its own app.js: an old app.js can never be used with a new page. The app's own files are always
   checked with GitHub first (fresh after an upload) and the copy kept here is only for when there is no connection.
   This file has no version in it, so it only needs uploading again when what it does changes. */
var CACHE = 'incator-files';
self.addEventListener('install', function (e) { self.skipWaiting(); });
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); }));
});
var OWN = /\.(html?|js|css|webmanifest)$/;
self.addEventListener('fetch', function (e) {
  var r = e.request, u = new URL(r.url);
  if (r.method !== 'GET') return;
  if (/(^|\.)(google|googleapis|gstatic|googleusercontent)\.com$/.test(u.hostname) && !/fonts\./.test(u.hostname)) return;   // never cache sign-in or Drive traffic
  if (/(^|\.)open-meteo\.com$/.test(u.hostname)) return;              // the weather outside his windows: always live
  if (/(^|\.)arcgis\.com$/.test(u.hostname) || (u.origin !== self.location.origin && /\/rest\/services\//.test(u.pathname))) return;   // aerial photos of a city: RoofVision keeps the ones it needs itself
  var own = u.origin === self.location.origin && (r.mode === 'navigate' || OWN.test(u.pathname) || /\/$/.test(u.pathname));
  e.respondWith(
    fetch(own ? new Request(r.url, { cache: 'no-cache', credentials: 'same-origin' }) : r).then(function (res) {
      if (res && res.ok) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) {
          c.put(r, copy);
          // keep only this update's app.js and styles.css (older ?v= copies go)
          if (own && u.search && /\/(app\.js|styles\.css)$/.test(u.pathname)) c.keys().then(function (ks) { ks.forEach(function (k) { var ku = new URL(k.url); if (ku.pathname === u.pathname && ku.search !== u.search) c.delete(k); }); });
        });
      }
      return res;
    }).catch(function () {
      return caches.match(r).then(function (m) { return m || (r.mode === 'navigate' ? caches.match('./index.html').then(function (x) { return x || caches.match('./'); }) : undefined); });
    })
  );
});

/* notifications from your IncAtor server (work orders found in Gmail). Tapping one opens IncAtor on that work order. */
self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { title: 'IncAtor', body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'IncAtor', { body: d.body || '', tag: d.tag || undefined, icon: 'icon-192.png', badge: 'icon-192.png', data: { url: d.url || './' } }));
});
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var url = new URL((e.notification.data && e.notification.data.url) || './', self.location).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (c.url.split('#')[0] === url.split('#')[0] && 'focus' in c) { c.postMessage({ type: 'incator-open', url: url }); return c.focus(); }
    }
    return self.clients.openWindow ? self.clients.openWindow(url) : undefined;
  }));
});
