/* أذكاري — خدمة العمل بدون إنترنت */
var CACHE = 'athkar-v26';
var AUDIO = 'athkar-audio-v1';
var AUDIO_HOSTS = ['everyayah.com', 'www.hisnmuslim.com'];
var ASSETS = [
  './',
  './index.html',
  './styles.css?v=1.12',
  './app.js?v=2.8',
  './data.js?v=2.0',
  './config.js?v=3',
  './tracker.js?v=3',
  './privacy.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png'
];


function sliceFrom(cached, rangeHeader) {
  return cached.arrayBuffer().then(function (buf) {
    var total = buf.byteLength;
    var start = 0;
    var end = total - 1;
    var m = /bytes=(\d*)-(\d*)/.exec(rangeHeader || '');
    if (m) {
      if (m[1]) start = parseInt(m[1], 10);
      if (m[2]) end = parseInt(m[2], 10);
      if (isNaN(start)) start = 0;
      if (isNaN(end) || end >= total) end = total - 1;
    }
    if (start > end) start = 0;
    var chunk = buf.slice(start, end + 1);
    return new Response(chunk, {
      status: 206,
      statusText: 'Partial Content',
      headers: {
        'Content-Type': cached.headers.get('Content-Type') || 'audio/mpeg',
        'Content-Range': 'bytes ' + start + '-' + end + '/' + total,
        'Content-Length': String(chunk.byteLength),
        'Accept-Ranges': 'bytes'
      }
    });
  });
}

function handleAudio(req) {
  var range = req.headers.get('range');
  return caches.open(AUDIO).then(function (cache) {
    return cache.match(req.url).then(function (hit) {
      if (hit) return range ? sliceFrom(hit, range) : hit;
      return fetch(req).then(function (res) {
        if (res && res.status === 200) cache.put(req.url, res.clone());
        return res;
      });
    });
  });
}

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) { return cache.addAll(ASSETS); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; })
        .map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;

  var host = '';
  try { host = new URL(req.url).host; } catch (e) {}
  if (AUDIO_HOSTS.indexOf(host) !== -1) {
    event.respondWith(handleAudio(req));
    return;
  }

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).catch(function () {
        return caches.match('./index.html');
      })
    );
    return;
  }

  event.respondWith(
    caches.match(req).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) {
        if (res && res.status === 200 && res.type === 'basic') {
          var copy = res.clone();
          caches.open(CACHE).then(function (cache) { cache.put(req, copy); });
        }
        return res;
      }).catch(function () { return hit; });
    })
  );
});
