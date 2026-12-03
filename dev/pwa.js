/* Runs at the top of every page:
   1. Sign-in gate — no saved sign-in? go to login.html first.
   2. Registers the offline service worker (installable iPad app).
   3. Loads the progress sync (sync.js).
   4. Touch-friendly tweaks.
   Landing pages include it as ../pwa.js. Must NOT be loaded with defer,
   so the gate runs before the page is drawn. */
(function () {
    const here = document.currentScript && document.currentScript.src;
    if (!here) return;
    const base = new URL('./', here);

    /* 1. sign-in gate (login.html and parent.html handle sign-in themselves) */
    const page = location.pathname.split('/').pop() || 'index.html';
    const OPEN_PAGES = ['login.html', 'parent.html'];
    function hasSession() {
        try { return !!(localStorage.getItem('ivaan_cloud_session') || sessionStorage.getItem('ivaan_cloud_session')); }
        catch (e) { return true; } // storage blocked: don't lock him out
    }
    if (!OPEN_PAGES.includes(page) && !hasSession()) {
        location.replace(new URL('login.html', base).href + '?next=' + encodeURIComponent(location.pathname + location.search));
        return;
    }

    /* 2. offline service worker */
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
        window.addEventListener('load', () => {
            navigator.serviceWorker.register(new URL('sw.js', base).href, { scope: base.pathname }).catch(() => {});
        });
    }

    /* 3. cloud progress sync for the Parent Dashboard */
    if (!window.IvaanSync) {
        const sc = document.createElement('script');
        sc.src = new URL('sync.js', base).href;
        document.head.appendChild(sc);
    }

    /* 4. iPad tweaks: no double-tap zoom on buttons and no grey tap flash */
    const style = document.createElement('style');
    style.textContent = `
        button, a, .lc-opt, .option-btn, .card { touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
        body { -webkit-text-size-adjust: 100%; }`;
    document.head.appendChild(style);
})();
