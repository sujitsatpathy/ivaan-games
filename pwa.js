/* Runs at the top of every page:
   1. Sign-in gate — no saved sign-in? go to login.html first.
   2. Registers the offline service worker (installable iPad app).
   3. Loads the progress sync (sync.js).
   4. Touch-friendly tweaks.
   5. Buttons that visibly press down when tapped.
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
    const CLICKABLE = 'button, a, select, summary, [role="button"], .lc-opt, .chip, .stop, .block, .tile, .res, .island, .belt, .wallet-word, .game';
    const style = document.createElement('style');
    style.textContent = `
        button, a, .lc-opt, .option-btn, .card { touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
        body { -webkit-text-size-adjust: 100%; }

        /* 5. every button visibly "clicks": it sinks when pressed and springs back */
        :is(${CLICKABLE}) { transition: transform 0.14s cubic-bezier(.3, 1.7, .5, 1), box-shadow 0.12s ease, filter 0.12s ease; }
        html .is-pressed { transform: translateY(3px) scale(0.96) !important; filter: brightness(0.93); transition-duration: 0.05s !important; }
        /* chunky buttons with a solid "base" press all the way down onto it */
        html .is-pressed:is(.big-btn, .lc-next, .btn) { transform: translateY(5px) !important; box-shadow: 0 1px 0 var(--sun-deep, #E0A100) !important; }
        html .is-pressed.big-btn.secondary { box-shadow: 0 1px 0 var(--surface-line, #D5E6F5) !important; }
        html .is-pressed.lc-opt { transform: translateY(4px) !important; box-shadow: 0 1px 0 var(--surface-line, #D5E6F5) !important; }
        html .is-pressed.block { transform: translateY(6px) !important; box-shadow: 0 1px 0 color-mix(in srgb, var(--c) 62%, #000) !important; }
        html .is-pressed.stop { transform: scale(0.95) !important; filter: none; }
        @media (prefers-reduced-motion: reduce) { html .is-pressed { transform: none !important; } }`;
    document.head.appendChild(style);

    /* Safari only shows :active while a finger is held down, so quick taps looked
       like nothing happened. Add a "pressed" class that stays for a moment. */
    document.addEventListener('touchstart', function () {}, { passive: true });
    const MIN_PRESS = 140;
    let pressed = null, pressedAt = 0;
    function clickableFrom(t) {
        const el = t && t.closest ? t.closest(CLICKABLE) : null;
        if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true') return null;
        return el;
    }
    function release() {
        if (!pressed) return;
        const el = pressed; pressed = null;
        setTimeout(() => el.classList.remove('is-pressed'), Math.max(0, MIN_PRESS - (Date.now() - pressedAt)));
    }
    document.addEventListener('pointerdown', e => {
        if (e.button > 0) return;
        const el = clickableFrom(e.target);
        if (!el) return;
        pressed = el; pressedAt = Date.now();
        el.classList.add('is-pressed');
    }, { passive: true });
    ['pointerup', 'pointercancel', 'dragstart'].forEach(ev => document.addEventListener(ev, release, { passive: true }));
    document.addEventListener('scroll', release, { passive: true, capture: true });

    /* Let the press be seen before the page changes (links to other pages). */
    document.addEventListener('click', e => {
        const a = e.target.closest && e.target.closest('a[href]');
        if (!a || e.defaultPrevented || a.target || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        const url = new URL(a.href, location.href);
        if (url.origin !== location.origin || (url.pathname === location.pathname && url.hash)) return;
        e.preventDefault();
        setTimeout(() => { location.href = url.href; }, 110);
    });

})();
