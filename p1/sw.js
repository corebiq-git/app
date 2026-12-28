// COREBIQ STRACARE offline shell - network-first for live application code.
const CACHE_PREFIX = `stracare:${self.registration.scope}:`;
const CACHE = `${CACHE_PREFIX}v192-navigation-style-isolation`;
const CORE = [
    "./", "./index.html", "./login.html", "./js/pull-to-refresh.mjs",
    "./components/splash-screen.html", "./components/logo-reveal.html", "./components/header.html", "./components/bottomnav.html", "./js/index.js", "./manifest.webmanifest",
    "./assets/app-icon.png?v=1.002", "./assets/header-square-logo.svg", "./assets/logo-client.png",
    "./assets/logo-client-display.png", "./assets/document-logo.webp",
    "./assets/name-client-display.png", "./assets/logo.png",
    "./assets/card-bg1.webp", "./assets/card-bg2.webp",
    "./assets/card-bg3.webp", "./assets/card-bg4.webp",
    "./assets/card-bg5.webp", "./assets/header-brand.png",
    "./assets/sidebar-brand.webp", "./assets/poweredby.png", "./assets/corebiq-footer-blue.webp", "./components/sidebar.html",
    "./assets/name.png", "./css/index.css", "./css/corebiq.css", "./css/corebiq.css?v=20261227-css-audit1",
    "./modules/hr/payroll/payroll.css", "./modules/settings/users/users.css",
    "./css/care-theme.css", "./css/care-ui-standards.css", "./css/care-responsive.css", "./css/week-calendar.css",
    "./css/sign-in.css", "./css/care-loader.css", "./css/app-lock.css",
    "./js/care-loader.js",
    "./assets/biq-ai-logo.svg", "./js/sign-in.js",
    "./js/care-access.js", "./js/care-exit.mjs", "./js/care-exit.mjs?v=20261228-exit1", "./js/sign-in.js?v=20261228-exit1", "./js/app-lock.js", "./js/indian-phone.mjs",
    "./css/ledger-shared.css", "./css/module-page.css", "./css/care-dialogs.css",
    "./js/care-dialogs.js", "./js/module-page.mjs",
    "./components/form-view.css", "./js/firebase-config.js", "./js/accounting-engine.mjs", "./modules/accounts/voucher/accounting-book.js",
    "./modules/developer/developer.html", "./modules/developer/developer.css", "./modules/developer/developer.js",
    "./js/corebiq-locale.js", "./js/app-metadata.js",
    "./js/patient-search.mjs", "./js/firebase-reads.js",
    "./js/icons.js", "./js/care-form-dates.js", "./js/date-utils.js", "./js/document-ids.js", "./js/appointment-queries.js",
    "./modules/app-info/aboutapp/aboutapp.html", "./modules/app-info/updates/updates.html",
    "./modules/app-info/licenceinfo/licenceinfo.html", "./modules/app-info/privacy/privacy.html",
    "./modules/tools/calc/calc.html",
    "./modules/crm/appointments/appointments.html", "./modules/crm/appointments/appointments.css", "./modules/crm/appointments/appointments.js",
    "./modules/templates/template-invoice/template-invoice.html",
    "./modules/templates/template-invoice/template-invoice.css",
    "./modules/templates/template-invoice/template-invoice.js",
    "./modules/templates/template-invoice/template-invoice-2.js",
    "./assets/image-welcome.png", "./assets/sign-shyn.png", "./assets/app-icon.png",
    "./manifest.webmanifest?v=1.002", "./css/index.css?v=20261227-email1",
    "./css/care-dialogs.css?v=20261227-compact1", "./css/care-loader.css?v=20261227-css-audit1",
    "./css/app-lock.css?v=20261227-1", "./css/sign-in.css?v=20261228-footer1",
    "./js/index.js?v=20261228-exit1", "./js/care-loader.js?v=20261227-ecg3", "./js/pull-to-refresh.mjs?v=20261227-ecg3"
];

self.addEventListener("install", event => {
    event.waitUntil(
        caches.open(CACHE).then(cache =>
            Promise.allSettled(CORE.map(path => cache.add(path)))
        ).then(() => self.skipWaiting())
    );
});

self.addEventListener("activate", event => {
    event.waitUntil(
        caches.keys()
            .then(keys => Promise.all(keys
                .filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE)
                .map(key => caches.delete(key))))
            .then(() => self.clients.claim())
    );
});

self.addEventListener("fetch", event => {
    const request = event.request;
    if (request.method !== "GET") return;
    const url = new URL(request.url);
    if (url.origin !== self.location.origin || !url.href.startsWith(self.registration.scope)) return;

    // Leave the reveal MP4 to the browser/network: native byte-range playback
    // must not receive a cached full response or cache a partial (206) response.
    if (url.pathname.endsWith('/assets/logo-video.mp4')) return;

    // HTML, JavaScript, CSS and JSON are network-first, preventing stale
    // deployments and mismatched bundles. Cache serves offline fallback only.
    const liveCode = request.mode === "navigate" ||
        /\.(?:html?|m?js|css|json|webmanifest)$/i.test(url.pathname);
    if (liveCode) {
        event.respondWith(
            fetch(request, {cache:"no-cache"}).then(response => {
                if (response.ok) {
                    const copy = response.clone();
                    event.waitUntil(caches.open(CACHE).then(cache => cache.put(request, copy)));
                }
                return response;
            }).catch(async () => {
                const cached = await (await caches.open(CACHE)).match(request);
                return cached || Response.error();
            })
        );
        return;
    }

    // Versioned/visual assets can load from cache for quick repeat visits.
    event.respondWith(
        caches.open(CACHE).then(cache => cache.match(request)).then(cached => cached || fetch(request).then(response => {
            if (response.ok) {
                const copy = response.clone();
                event.waitUntil(caches.open(CACHE).then(cache => cache.put(request, copy)));
            }
            return response;
        }))
    );
});
