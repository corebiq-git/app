// Exit the app without signing out. Browsers retain authority over window closure.
// The current entry is the synthetic Back guard; the preceding entry is its root.
export function careExitDelta(nav, historyLength, appBase, standalone) {
    const entry = nav?.currentEntry;
    if (entry && typeof nav.entries === 'function' && entry.index >= 0) {
        const entries = nav.entries();
        for (let i = entry.index - 2; i >= 0; i--) {
            const url = entries[i]?.url;
            if (!url) break;
            if (!url.startsWith(appBase)) return i - entry.index;
        }
        // Do not return to another Care login/splash entry and immediately reopen.
        return entry.index > 0 ? -1 : 0;
    }
    // Without Navigation API, only use older browser history in a normal tab.
    return !standalone && historyLength > 2 ? -2 : historyLength > 1 ? -1 : 0;
}

export function exitCareApp(onStay) {
    const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    const delta = careExitDelta(window.navigation, history.length, new URL('./', location.href).href, standalone);
    // Native/PWA hosts or script-opened windows may support close; normal tabs may not.
    try { window.close(); } catch {}
    let left = false;
    const cancel = () => { left = true; clearTimeout(timer); };
    const timer = setTimeout(() => {
        window.removeEventListener('pagehide', cancel);
        if (left || document.visibilityState === 'hidden') { onStay?.(); return; }
        const message = standalone
            ? 'Use your device’s Back or Home button to leave Care. Your browser does not allow automatic app closure.'
            : 'Use your browser’s Back button or close this tab to leave Care. Your browser does not allow automatic tab closure.';
        Promise.resolve(window.careNotice ? window.careNotice(message, 'info') : window.alert(message))
            .finally(() => onStay?.());
    }, 650);
    window.addEventListener('pagehide', cancel, { once: true });
    // Always release at least the synthetic guard when there is no earlier page.
    if (delta) history.go(delta);
}
