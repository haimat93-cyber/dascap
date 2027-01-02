/* ============================================================================
 * DASCAP info · sw.js (service worker) – GitHub Pages https://haimat93-cyber.github.io/dascap/
 * - index.html (bản 15/12): dùng bản đã lưu NGAY (mở app không phải chờ GitHub), đồng thời tải bản mới ngầm;
 *   bản mới khác bản đã lưu → lưu lại + báo app ('dascap-new') → app tự tải lại lúc rảnh (xem index.html, KHỐI JS-01).
 *   Chưa có bản lưu (lần đầu) → chờ mạng như cũ.
 * - trang/*.html, ảnh, icon: dùng bản đã lưu ngay (mở tức thì), đồng thời tải bản mới ngầm cho lần sau.
 * - KHÔNG BAO GIỜ lưu/đụng tới lệnh gọi máy chủ (script.google.com, googleusercontent.com): luôn đi thẳng mạng.
 * - Thông báo điện thoại (19/12): nhận tin nhắc điền Sổ PT, báo bác sĩ VAS > 5 (push) → hiện thông báo; bấm → mở/đưa app lên, chuyển tới Sổ PT.
 * - Đổi bản: sửa VERSION → bộ nhớ đệm cũ bị xoá, app đang mở tự tải lại 1 lần (index.html – controllerchange).
 * ========================================================================== */
var VERSION = '2026-12-19b';
var CACHE = 'dascap-' + VERSION;
var CORE = ['./', 'index.html', 'manifest.json', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];
var PG_FILES = ['trang/MoTim.html', 'trang/GayTeVung.html', 'trang/SieuAmHoiSuc.html', 'trang/GayMeBeoPhi.html', 'trang/DatNKQKho.html', 'trang/ECMO.html', 'trang/CRRT.html', 'trang/ChongDong.html', 'trang/CapCuuTrongMo.html', 'trang/ChinhLieuSuyThan.html', 'trang/CongCuTinh.html'];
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
  // Trang phác đồ có ?v=…: đúng bản thì mở ngay; app đã lên bản mới thì tải bản mới trước (24/12)
  if (same && /\/trang\/[^\/]+\.html$/.test(u.pathname) && u.searchParams.get('v')) { e.respondWith(pageByVer(req, u, e)); return; }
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

function pageByVer(req, u, e) {
  var base = keyOf(u), key = base + '?v=' + encodeURIComponent(u.searchParams.get('v'));
  return caches.open(CACHE).then(function (c) {
    return c.match(key).then(function (hit) {
      var net = fetch(req, { cache: 'no-cache' }).then(function (r) {
        if (!r || !r.ok) throw new Error('HTTP');
        var cp = r.clone();
        e.waitUntil(c.put(key, cp).then(function () { return c.keys(); }).then(function (ks) {
          return Promise.all(ks.filter(function (k) { return k.url !== key && k.url.split('?')[0] === base; }).map(function (k) { return c.delete(k); }));
        }).catch(function () {}));
        return r;
      });
      if (hit) { e.waitUntil(net.then(function () {}, function () {})); return hit; }
      var old = function () { return c.match(base, { ignoreSearch: true }); };
      var timer = new Promise(function (res) { setTimeout(res, NET_TIMEOUT); });
      return Promise.race([net.catch(function () { return null; }), timer]).then(function (r) {
        return r || old().then(function (o) { return o || net; });   // mất mạng hoặc quá chậm → bản đã lưu
      });
    });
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

/* ----- Thông báo điện thoại (19/12/2026): nhắc điền Sổ PT lúc 16h ----- */
self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { body: e.data ? e.data.text() : '' }; }
  var title = String(d.title || 'DASCAP').slice(0, 80);
  e.waitUntil(self.registration.showNotification(title, {
    body: String(d.body || '').slice(0, 300),
    icon: 'icon-192.png', badge: 'icon-192.png',
    tag: String(d.tag || 'dascap'), renotify: true,
    data: { url: typeof d.url === 'string' && /^\.\/\?tab=[a-z]+(&gd=[A-Za-z0-9_-]{1,40})?$/.test(d.url) ? d.url : './' }
  }));
});
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var url = (e.notification.data && e.notification.data.url) || './';
  var tab = (/[?&]tab=([a-z]+)/.exec(url) || [])[1] || '', gd = (/[?&]gd=([A-Za-z0-9_-]+)/.exec(url) || [])[1] || '';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (cs) {
    for (var i = 0; i < cs.length; i++) {
      var w = cs[i];
      if (w.url.indexOf(self.registration.scope) === 0 && 'focus' in w) {
        try { if (tab) w.postMessage({ t: 'dascap-tab', tab: tab, gd: gd }); } catch (x) {}
        return w.focus();
      }
    }
    return self.clients.openWindow(new URL(url, self.registration.scope).href);
  }));
});
