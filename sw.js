// Service worker tối thiểu để Chrome cho phép "Cài đặt ứng dụng".
// Không lưu bộ nhớ đệm: mọi dữ liệu luôn lấy mới từ Apps Script.
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
