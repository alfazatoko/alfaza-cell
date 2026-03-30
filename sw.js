// ============================================================
// SERVICE WORKER - Alfaza Cell Pro
// Versi: 1.0
// Fungsi: Cache app untuk bisa dipakai OFFLINE
// ============================================================

const CACHE_NAME = 'alfaza-cell-v1';

// File yang dicache untuk offline
const ASSETS_TO_CACHE = [
    './',
    './index.html',
    './manifest.json',
    './icon-192.png',
    './icon-512.png',
    './apple-touch-icon.png',
    // Library CDN (dicache agar bisa offline)
    'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css',
    'https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js',
    'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js',
    'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
    // Firebase SDK
    'https://www.gstatic.com/firebasejs/9.22.2/firebase-app-compat.js',
    'https://www.gstatic.com/firebasejs/9.22.2/firebase-auth-compat.js',
    'https://www.gstatic.com/firebasejs/9.22.2/firebase-firestore-compat.js'
];

// ── INSTALL: cache semua assets ──────────────────────────────
self.addEventListener('install', event => {
    console.log('[SW] Installing Alfaza Cell Service Worker...');
    event.waitUntil(
        caches.open(CACHE_NAME).then(cache => {
            console.log('[SW] Caching app assets');
            // Cache satu per satu agar kalau ada yang gagal tidak berhenti semua
            return Promise.allSettled(
                ASSETS_TO_CACHE.map(url => cache.add(url).catch(e => console.log('[SW] Skip cache:', url)))
            );
        }).then(() => {
            console.log('[SW] Install complete');
            return self.skipWaiting(); // Langsung aktif tanpa tunggu reload
        })
    );
});

// ── ACTIVATE: hapus cache lama ───────────────────────────────
self.addEventListener('activate', event => {
    console.log('[SW] Activating...');
    event.waitUntil(
        caches.keys().then(cacheNames => {
            return Promise.all(
                cacheNames
                    .filter(name => name !== CACHE_NAME)
                    .map(name => {
                        console.log('[SW] Deleting old cache:', name);
                        return caches.delete(name);
                    })
            );
        }).then(() => {
            console.log('[SW] Activated & old caches cleared');
            return self.clients.claim(); // Ambil kontrol semua tab
        })
    );
});

// ── FETCH: strategi cache ────────────────────────────────────
self.addEventListener('fetch', event => {
    const url = new URL(event.request.url);

    // Firebase & Google APIs: selalu ambil dari network (butuh realtime)
    if (url.hostname.includes('firebase') ||
        url.hostname.includes('google') ||
        url.hostname.includes('firestore') ||
        url.hostname.includes('googleapis')) {
        return; // Biarkan browser handle normal
    }

    // Untuk request lain: Cache First, fallback ke network
    event.respondWith(
        caches.match(event.request).then(cached => {
            if (cached) {
                // Ada di cache: langsung pakai, update di background
                fetch(event.request).then(response => {
                    if (response && response.status === 200) {
                        caches.open(CACHE_NAME).then(cache => {
                            cache.put(event.request, response.clone());
                        });
                    }
                }).catch(() => {}); // Gagal update cache tidak masalah
                return cached;
            }

            // Tidak ada di cache: ambil dari network
            return fetch(event.request).then(response => {
                if (!response || response.status !== 200) return response;

                // Simpan ke cache untuk berikutnya
                const toCache = response.clone();
                caches.open(CACHE_NAME).then(cache => {
                    cache.put(event.request, toCache);
                });
                return response;
            }).catch(() => {
                // Offline & tidak ada cache: tampilkan halaman offline
                if (event.request.destination === 'document') {
                    return caches.match('./index.html');
                }
            });
        })
    );
});

// ── BACKGROUND SYNC (jika browser support) ───────────────────
self.addEventListener('sync', event => {
    if (event.tag === 'sync-data') {
        console.log('[SW] Background sync triggered');
        // Data sync dihandle oleh Firebase SDK secara otomatis
    }
});

// ── PUSH NOTIFICATION (siap untuk fitur notifikasi) ──────────
self.addEventListener('push', event => {
    const data = event.data ? event.data.json() : {};
    const title = data.title || 'Alfaza Cell';
    const options = {
        body: data.body || 'Ada notifikasi baru',
        icon: './icon-192.png',
        badge: './icon-72.png',
        vibrate: [100, 50, 100],
        data: { url: data.url || './' }
    };
    event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', event => {
    event.notification.close();
    event.waitUntil(clients.openWindow(event.notification.data.url));
});

console.log('[SW] Service Worker script loaded');
