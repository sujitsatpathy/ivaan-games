/* ───────────────────────────────────────────────────────────────
   Shared theme: light/dark switch and the landscape header band.
   Load in <head> (not deferred) so the right theme is set before drawing:
     <link rel="stylesheet" href="shared/theme.css">
     <script src="shared/theme.js"></script>
   Then, in the page:
     IvaanTheme.band({ title, icon, color, sub })  → header HTML
     IvaanTheme.mount(element)                     → wires the switch & stars
   The choice is remembered on the device (same setting as the home page).
   ─────────────────────────────────────────────────────────────── */
(function () {
    var KEY = 'ivaan_theme';
    function current() {
        var t = null;
        try { t = localStorage.getItem(KEY); } catch (e) {}
        if (t !== 'light' && t !== 'dark') t = window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
        return t;
    }
    document.documentElement.setAttribute('data-theme', current());

    var uid = 0;
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    function stars() {
        try {
            if (window.LC && LC.totalStars) return LC.totalStars();
            var s = JSON.parse(localStorage.getItem('ivaan_stars') || 'null');
            return s ? s.total : 0;
        } catch (e) { return 0; }
    }

    function scene() {
        var id = 'bandsky' + (++uid);
        return '<svg class="band-scene" viewBox="0 0 1200 300" preserveAspectRatio="xMinYMax slice" aria-hidden="true">' +
            '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="sky-top"/><stop offset="1" class="sky-bottom"/></linearGradient></defs>' +
            '<rect width="1200" height="300" fill="url(#' + id + ')"/>' +
            '<g class="day"><circle cx="660" cy="64" r="34" fill="#FFD84D"/><circle cx="660" cy="64" r="50" fill="#FFD84D" opacity="0.25"/>' +
            '<g fill="#FFFFFF" opacity="0.95"><ellipse cx="300" cy="60" rx="52" ry="18"/><ellipse cx="336" cy="48" rx="32" ry="20"/><ellipse cx="470" cy="96" rx="40" ry="14"/></g></g>' +
            '<g class="night"><circle cx="660" cy="64" r="30" fill="#FFE7A0"/><circle cx="674" cy="54" r="26" fill="var(--sky-top)"/>' +
            '<g fill="#FFFFFF"><circle class="twinkle" cx="90" cy="40" r="2.5"/><circle class="twinkle" cx="240" cy="96" r="2"/><circle class="twinkle" cx="420" cy="30" r="3"/>' +
            '<circle class="twinkle" cx="540" cy="110" r="2"/><circle class="twinkle" cx="800" cy="36" r="2.5"/><circle class="twinkle" cx="930" cy="120" r="2"/>' +
            '<circle class="twinkle" cx="1080" cy="50" r="3"/><circle class="twinkle" cx="1150" cy="130" r="2"/></g></g>' +
            '<path class="hill-back" d="M0 200 C 200 150, 400 150, 600 190 S 950 150, 1200 180 L1200 300 L0 300 Z"/>' +
            '<path class="hill-mid" d="M0 236 C 240 196, 460 220, 680 240 S 1020 200, 1200 226 L1200 300 L0 300 Z"/>' +
            '<path class="hill-front" d="M0 268 C 280 244, 560 274, 820 262 S 1100 250, 1200 262 L1200 300 L0 300 Z"/>' +
            '<path class="ground" d="M0 288 C 300 274, 640 296, 940 284 S 1160 280, 1200 286 L1200 300 L0 300 Z"/>' +
            '</svg>';
    }

    function band(o) {
        o = o || {};
        var dark = document.documentElement.getAttribute('data-theme') === 'dark';
        return '<header class="band' + (o.overlap === false ? ' no-overlap' : '') + '">' + scene() +
            '<div class="band-inner">' +
            '<div class="band-top"><a class="home-pill" href="' + esc(o.home || '../index.html') + '">🏠 Home</a><span class="spacer"></span>' +
            '<span class="pill" title="Stars">⭐ <span data-stars>' + stars() + '</span></span>' +
            '<button class="theme-btn" type="button" aria-pressed="' + dark + '" aria-label="' + (dark ? 'Switch to day mode' : 'Switch to night mode') + '"><span class="knob">' + (dark ? '🌙' : '☀️') + '</span></button></div>' +
            (o.title ? '<div class="band-title">' + (o.icon ? '<span class="band-icon" style="--c:' + esc(o.color || '#1D5FD1') + '" aria-hidden="true">' + o.icon + '</span>' : '') +
                '<div><h1>' + esc(o.title) + '</h1>' + (o.sub ? '<p>' + esc(o.sub) + '</p>' : '') + '</div></div>' : '') +
            '</div></header>';
    }

    function set(t) {
        document.documentElement.setAttribute('data-theme', t);
        try { localStorage.setItem(KEY, t); } catch (e) {}
        document.querySelectorAll('.theme-btn').forEach(function (b) {
            b.setAttribute('aria-pressed', String(t === 'dark'));
            b.setAttribute('aria-label', t === 'dark' ? 'Switch to day mode' : 'Switch to night mode');
            var k = b.querySelector('.knob'); if (k) k.textContent = t === 'dark' ? '🌙' : '☀️';
        });
    }

    function mount(root) {
        (root || document).querySelectorAll('.theme-btn').forEach(function (b) {
            if (b._wired) return; b._wired = true;
            b.addEventListener('click', function () { set(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'); });
        });
        if (!window._ivaanStarTimer) {
            window._ivaanStarTimer = setInterval(function () {
                var n = stars();
                document.querySelectorAll('[data-stars]').forEach(function (el) { if (el.textContent !== String(n)) el.textContent = n; });
            }, 700);
        }
    }

    /* insert the band at the top of <body> */
    function insert(o) {
        var holder = document.createElement('div');
        holder.innerHTML = band(o);
        var el = holder.firstChild;
        document.body.insertBefore(el, document.body.firstChild);
        document.body.classList.add('themed');
        mount(el);
        return el;
    }

    window.IvaanTheme = { band: band, mount: mount, insert: insert, set: set, current: current };
})();
