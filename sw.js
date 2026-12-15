/* ============================================================================
 * DASCAP info · sw.js (service worker) – GitHub Pages https://haimat93-cyber.github.io/dascap/
 * - index.html (bản 15/12): dùng bản đã lưu NGAY (mở app không phải chờ GitHub), đồng thời tải bản mới ngầm;
 *   bản mới khác bản đã lưu → lưu lại + báo app ('dascap-new') → app tự tải lại lúc rảnh (xem index.html, KHỐI JS-01).
 *   Chưa có bản lưu (lần đầu) → chờ mạng như cũ.
 * - trang/*.html, ảnh, icon: dùng bản đã lưu ngay (mở tức thì), đồng thời tải bản mới ngầm cho lần sau.
 * - KHÔNG BAO GIỜ lưu/đụng tới lệnh gọi máy chủ (script.google.com, googleusercontent.com): luôn đi thẳng mạng.
 * - Đổi bản: sửa VERSION → bộ nhớ đệm cũ bị xoá, app đang mở tự tải lại 1 lần (index.html – controllerchange).
 * ========================================================================== */
var VERSION = '2026-12-15d';
var CACHE = 'dascap-' + VERSION;
var CORE = ['./', 'index.html', 'manifest.json', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];
var PG_FILES = ['trang/MoTim.html', 'trang/GayTeVung.html', 'trang/SieuAmHoiSuc.html', 'trang/GayMeBeoPhi.html', 'trang/DatNKQKho.html'];
var NET_TIMEOUT = 4000;

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    // Lưu sẵn từng file (1 file lỗi không làm hỏng cả lượt cài)
    return Promise.all(CORE.concat(PG_FILES).map(function (u) {
      return fetch(u, { cache: 'no-cache' }).then(function (r) { if (r.ok) return c.put(u, r); }).catch(function () {});
    }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

function isApi(u) { return /(^|\.)script\.google\.com$|\.googleusercontent\.com$/.test(u.hostname); }
// Khóa lưu: bỏ phần ?v=… để trang/*.html luôn trùng 1 bản
function keyOf(u) { return u.origin + u.pathname; }

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var u; try { u = new URL(req.url); } catch (x) { return; }
  if (isApi(u)) return;                                   // máy chủ: không đụng tới
  var same = u.origin === self.location.origin;
  var font = /^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);
  if (!same && !font) return;

  // Trang chính: bản đã lưu ngay + tải bản mới ngầm (có bản mới thì báo app)
  if (req.mode === 'navigate' || (same && /\/(index\.html)?$/.test(u.pathname))) {
    e.respondWith(pageFast(req, same ? u.origin + u.pathname.replace(/index\.html$/, '') : keyOf(u), e));
    return;
  }
  if (same && /\/sw\.js$/.test(u.pathname)) return;
  // Trang tra cứu, ảnh, icon, font: dùng bản lưu ngay + cập nhật ngầm
  if (font || /\/trang\/[^\/]+\.html$/.test(u.pathname) || /\.(png|jpe?g|webp|gif|svg|ico|json)$/i.test(u.pathname)) {
    e.respondWith(staleWhileRevalidate(req, font ? req.url : keyOf(u), e));
  }
});

function pageFast(req, key, e) {
  return caches.open(CACHE).then(function (c) {
    return c.match(key).then(function (hit) { return hit || c.match('index.html'); }).then(function (hit) {
      if (!hit) return networkFirst(req, key);          // lần đầu: chưa có bản lưu
      var old = hit.clone();                            // bản để so (hit trả cho trang ngay)
      e.waitUntil(fetch(req, { cache: 'no-cache' }).then(function (r) {
        if (!r || !r.ok || r.redirected) return;
        var et = r.headers.get('etag'), et0 = old.headers.get('etag');
        if (et && et0 && et === et0) return;               // không đổi
        return Promise.all([r.clone().text(), old.text()]).then(function (t) {
          if (t[0] === t[1]) return;
          return c.put(key, r).then(function () {
            return self.clients.matchAll({ type: 'window' }).then(function (cs) {
              cs.forEach(function (w) { try { w.postMessage({ t: 'dascap-new' }); } catch (x) {} });
            });
          });
        });
      }).catch(function () {}));
      return hit;
    });
  });
}

function networkFirst(req, key) {
  return caches.open(CACHE).then(function (c) {
    var net = fetch(req, { cache: 'no-cache' }).then(function (r) {
      if (r && r.ok) c.put(key, r.clone());
      return r;
    });
    var timer = new Promise(function (res) { setTimeout(res, NET_TIMEOUT); });
    var fromCache = function () {
      return c.match(key).then(function (hit) { return hit || c.match('index.html'); })
        .then(function (hit) { return hit || net; });          // chưa có bản lưu → đành chờ mạng
    };
    return Promise.race([net.catch(function () { return null; }), timer])
      .then(function (r) { return r || fromCache(); });
  });
}

function staleWhileRevalidate(req, key, e) {
  return caches.open(CACHE).then(function (c) {
    return c.match(key).then(function (hit) {
      var net = fetch(req, { cache: 'no-cache' }).then(function (r) {
        if (r && (r.ok || r.type === 'opaque')) c.put(key, r.clone());
        return r;
      });
      if (hit) { e.waitUntil(net.then(function () {}, function () {})); return hit; }
      return net;
    });
  });
}
