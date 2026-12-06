/* Offline support for Ivaan's Learning Centre.
   • Online: always fetch the latest version (so new games show up straight
     away after a push) and keep a copy in the cache.
   • Offline: serve the cached copy.
   Bump CACHE_VERSION if you ever want to force-clear old caches.
   PRECACHE lists the files saved at install time so every game works
   offline even if it has never been opened. Pages you add later are still
   cached the first time they are opened online. */
const CACHE_VERSION = 'ivaan-v9';

const PRECACHE = [
    './',
    './index.html',
    './manifest.webmanifest',
    './pwa.js',
    './sync.js',
    './login.html',
    './parent.html',
    './parent.webmanifest',
    './icons/parent-180.png',
    './icons/parent-192.png',
    './icons/icon-180.png',
    './icons/icon-192.png',
    './icons/icon-512.png',
    './landing/index.html',
    './landing/addition.html',
    './landing/subtraction.html',
    './landing/multiplication.html',
    './landing/division.html',
    './landing/country-capitals.html',
    './landing/flags.html',
    './landing/periodic-table.html',
    './landing/verbal-reasoning.html',
    './landing/non-verbal-reasoning.html',
    './landing/school-curriculum.html',
    './landing/daily-quest.html',
    './landing/word-of-the-day.html',
    './landing/alphabet-ninja.html',
    './landing/lessons.html',
    './landing/talking-time.html',
    './landing/questions/social.js',
    './landing/shared/school-week.js',
    './landing/questions/school/year2-lessons.json',
    './landing/shared/learning-core.js',
    './landing/shared/learning-core.css',
    './landing/shared/game-page.js',
    './landing/shared/theme.css',
    './landing/shared/theme.js',
    './landing/questions/capitals.js',
    './landing/questions/flags.js',
    './landing/questions/elements.js',
    './landing/questions/words.js',
    './landing/questions/verbal-reasoning.js',
    './landing/questions/non-verbal-reasoning.js',
    './landing/questions/curriculum/loader.js',
    './landing/questions/curriculum/manifest.json',
    './landing/questions/curriculum/year2-curriculum.json',
    './landing/questions/curriculum/year2-term2.json',
];

self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE_VERSION).then(cache =>
            // add files one by one so a single missing file can't break install
            Promise.all(PRECACHE.map(url => cache.add(new Request(url, { cache: 'reload' })).catch(() => {})))
        ).then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys()
            .then(keys => Promise.all(keys.filter(k => k !== CACHE_VERSION).map(k => caches.delete(k))))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', event => {
    const req = event.request;
    if (req.method !== 'GET') return;
    const url = new URL(req.url);

    // Google Fonts: cache-first (they never change)
    if (url.hostname.endsWith('googleapis.com') || url.hostname.endsWith('gstatic.com')) {
        event.respondWith(
            caches.match(req).then(hit => hit || fetch(req).then(res => {
                const copy = res.clone();
                caches.open(CACHE_VERSION).then(c => c.put(req, copy));
                return res;
            }).catch(() => hit))
        );
        return;
    }

    if (url.origin !== self.location.origin) return;

    // Our own files: network-first, fall back to cache when offline
    event.respondWith(
        fetch(req).then(res => {
            if (res.ok) {
                const copy = res.clone();
                caches.open(CACHE_VERSION).then(c => c.put(req, copy));
            }
            return res;
        }).catch(() =>
            caches.match(req, { ignoreSearch: true }).then(hit =>
                hit || (req.mode === 'navigate' ? caches.match('./index.html') : undefined)
            )
        )
    );
});
