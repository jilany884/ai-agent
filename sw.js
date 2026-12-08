// ===== অফলাইন মোড =====
// নতুন আপডেট দিলে নিচের নম্বরটা এক বাড়িয়ে দেবেন (v2, v3...)
const CACHE = "agent-v7";
const FILES = ["./", "index.html", "style.css", "app.js", "emergency.js", "lock.js", "backup.js", "voice.js",
  "manifest.json", "icon.svg", "icon-192.png", "icon-512.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)));
  self.skipWaiting();
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// আগে ইন্টারনেট থেকে নতুন ফাইল আনার চেষ্টা, না পেলে সেভ করা কপি
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  if (!e.request.url.startsWith(self.location.origin)) return; // AI-র রিকোয়েস্ট বাদ

  e.respondWith(
    fetch(e.request)
      .then(res => {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request))
  );
});
