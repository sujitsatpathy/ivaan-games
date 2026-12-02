/* Turns the site into an installable iPad app:
   registers the offline service worker and adds touch-friendly tweaks.
   Included on every page (landing pages use ../pwa.js). */
(function () {
    const here = document.currentScript && document.currentScript.src;
    if ('serviceWorker' in navigator && here && location.protocol !== 'file:') {
        const swUrl = new URL('sw.js', here);
        window.addEventListener('load', () => {
            navigator.serviceWorker.register(swUrl.href, { scope: new URL('./', here).pathname }).catch(() => {});
        });
    }

    // iPad tweaks: no double-tap zoom on buttons and no grey tap flash.
    const css = `
        button, a, .lc-opt, .option-btn, .card { touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
        body { -webkit-text-size-adjust: 100%; }`;
    const style = document.createElement('style');
    style.textContent = css;
    document.head.appendChild(style);
})();
