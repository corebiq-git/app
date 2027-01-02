export function mountPullToRefresh(scroller, indicator, refresh) {
    if (!scroller || !indicator) return;

    // Use the same ECG loader as module loading.
    const threshold = 76;
    let start = null;
    let ready = false;

    function reset() {
        start = null;
        ready = false;
        indicator.hidden = true;
        indicator.replaceChildren();
        indicator.classList.remove('is-ready');
    }

    scroller.addEventListener('touchstart', event => {
        reset();
        if (event.touches.length !== 1 || scroller.scrollTop > 0) return;
        const target = event.target;
        if (target.closest('input, textarea, select, [contenteditable], dialog, [role="dialog"]')) return;
        for (let node = target; node && node !== scroller; node = node.parentElement) {
            // Let nested vertical lists and panels handle their own scrolling.
            if (node.scrollHeight > node.clientHeight + 1 && /^(auto|scroll)$/.test(getComputedStyle(node).overflowY)) return;
        }
        const touch = event.touches[0];
        start = { x: touch.clientX, y: touch.clientY };
    }, { passive: true });

    scroller.addEventListener('touchmove', event => {
        if (!start) return;
        if (event.touches.length !== 1 || scroller.scrollTop > 0) {
            reset();
            return;
        }
        const touch = event.touches[0];
        const x = Math.abs(touch.clientX - start.x);
        const y = touch.clientY - start.y;
        if (y < -8 || (x > 12 && x >= y)) {
            reset();
            return;
        }
        if (y < 12) {
            ready = false;
            indicator.hidden = true;
            indicator.replaceChildren();
            return;
        }
        if (event.cancelable) event.preventDefault();
        ready = y >= threshold;
        const label = ready ? 'Release to refresh' : 'Pull down to refresh';
        indicator.setAttribute('aria-label', label);
        if(!indicator.firstChild){
            const loader=window.createCareLoader?.(label,'inline');
            if(loader) indicator.append(loader);
            else indicator.textContent=label;
        }
        const caption=indicator.querySelector('.care-loading-label');
        if(caption)caption.textContent=label;
        else indicator.textContent=label;
        indicator.classList.toggle('is-ready', ready);
        indicator.hidden = false;
    }, { passive: false });

    scroller.addEventListener('touchend', event => {
        const shouldRefresh = ready && event.touches.length === 0;
        reset();
        if (shouldRefresh) refresh();
    }, { passive: true });
    scroller.addEventListener('touchcancel', reset, { passive: true });
}
