// Inlined into the web app's index.html by scripts/build-site.mjs, in place of the app's own <script> tags.
// The app starts only once sw.js has made the page cross-origin isolated (the phone database needs it).
(function () {
  var base = '__BASE__';
  var scripts = __SCRIPTS__;
  var sw = navigator.serviceWorker;
  var FLAG = 'glubby-reloaded';

  // 404.html is this page too: an address outside the app (a mistyped link) would wait forever for sw.js, which only
  // covers the app. Send it to the profile page instead (…/u/<name> to that profile).
  if (location.pathname.indexOf(base) !== 0) {
    var u = location.pathname.match(/\/u\/([a-zA-Z0-9_]{3,20})\/?$/);
    location.replace(base.replace(/app\/$/, '') + (u ? '?u=' + u[1].toLowerCase() : ''));
    return;
  }

  function say(title, text) {
    var root = document.getElementById('root');
    root.innerHTML = '';
    var box = document.createElement('div');
    box.style.cssText = 'margin:auto;max-width:320px;padding:24px;text-align:center;font:16px/1.4 -apple-system,system-ui,sans-serif;color:#e8eaed';
    var h = document.createElement('div');
    h.style.cssText = 'font-size:20px;font-weight:600;margin-bottom:8px';
    h.textContent = title;
    var p = document.createElement('div');
    p.style.color = '#9aa0a6';
    p.textContent = text;
    box.appendChild(h); box.appendChild(p); root.appendChild(box);
  }
  // One tab at a time: the database's files can be open in only one. A second tab waits, and starts once the first closes.
  function start() {
    sessionStorage.removeItem(FLAG);
    if (!navigator.locks) { load(); return; }
    navigator.locks.request('glubby-app', { ifAvailable: true }, function (lock) {
      if (lock) { load(); return new Promise(function () {}); } // held until this tab closes
      say('Glubby Fitness is open in another tab', 'Close it and the app starts here.');
      navigator.locks.request('glubby-app', function () { location.reload(); });
    });
  }
  function load() {
    scripts.forEach(function (src) {
      var s = document.createElement('script');
      s.src = src; s.async = false;
      document.body.appendChild(s);
    });
  }

  if (sw) {
    // A new version took over: switch to it once the app is out of sight, never in the middle of a tap.
    var hadOne = !!sw.controller;
    sw.addEventListener('controllerchange', function () {
      if (!hadOne) return;
      var go = function () { if (document.visibilityState === 'hidden') location.reload(); };
      if (document.visibilityState === 'hidden') location.reload();
      else document.addEventListener('visibilitychange', go);
    });
  }

  if (self.crossOriginIsolated) {
    start();
    if (sw) sw.register(base + 'sw.js', { scope: base }).catch(function () {});
    return;
  }
  if (!sw) {
    say('This browser can’t run Glubby Fitness', 'Open this page in Safari or Chrome. Private browsing doesn’t work either.');
    return;
  }
  // First visit: install the service worker, then load again through it.
  sw.register(base + 'sw.js', { scope: base })
    .then(function () { return sw.ready; })
    .then(function () {
      if (sessionStorage.getItem(FLAG)) {
        say('Glubby Fitness couldn’t start', 'Close this tab and open the link again. If that doesn’t help, update your browser.');
        return;
      }
      sessionStorage.setItem(FLAG, '1');
      location.reload();
    }, function () {
      say('Glubby Fitness couldn’t start', 'This browser blocked what the app needs to save your data. Private browsing doesn’t work: open it in a normal tab.');
    });
})();
