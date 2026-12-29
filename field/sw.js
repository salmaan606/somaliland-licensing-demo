// Field App offline support: keeps the app's files on the phone so it opens without signal.
// Data changes made offline are queued by the app itself and sent when the phone reconnects.
const CACHE = 'sl-field-v9';
const SHELL = ['/field/', '/css/style.css', '/js/i18n.js', '/js/state.js', '/js/db.js', '/js/public.js', '/js/names.js', '/js/account.js', '/js/docs.js', '/js/staff.js', '/js/files.js', '/js/lifecycle.js', '/js/perf.js', '/js/sms.js', '/js/evaluator.js', '/js/admin.js', '/js/demo.js', '/js/app.js',
  '/field/icon.svg', '/field/manifest.webmanifest',
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/dist/umd/supabase.min.js',
  'https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => {})))));
  self.skipWaiting();
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});
// App files: try the network first so updates arrive, fall back to the saved copy offline.
// Database calls (supabase.co) are never cached.
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.hostname.endsWith('supabase.co')) return;
  e.respondWith(fetch(e.request).then(res => {
    if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('/field/'))));
});
