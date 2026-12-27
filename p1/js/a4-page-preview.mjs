const FRAME_CLASS = 'care-a4-page-frame';
const PAGE_CLASS = 'care-a4-scaled-page';
const STYLE_ID = 'care-a4-page-preview-print-styles';

function addPrintStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
        @media screen {
            .${PAGE_CLASS} { transform: scale(var(--care-a4-preview-scale, 1)); }
        }
        @media print {
            .${FRAME_CLASS} { display: contents !important; width: auto !important; height: auto !important; max-width: none !important; overflow: visible !important; }
            .${PAGE_CLASS} { transform: none !important; }
        }
    `;
    document.head.append(style);
}

/** Fit a physical A4 page into its available screen width without reflowing its contents. */
export function mountA4PagePreview(page) {
    if (!(page instanceof HTMLElement) || page.dataset.careA4Preview === 'true') return;
    if (page.parentElement?.classList.contains(FRAME_CLASS)) return;

    addPrintStyles();
    const frame = document.createElement('div');
    frame.className = FRAME_CLASS;
    frame.style.cssText = 'position:relative;display:block;box-sizing:border-box;width:100%;max-width:210mm;min-width:0;margin:0 auto;overflow:hidden;flex:0 0 auto;';
    page.before(frame);
    frame.append(page);

    page.classList.add(PAGE_CLASS);
    page.dataset.careA4Preview = 'true';
    for (const [property, value] of Object.entries({
        width: '210mm',
        'min-width': '210mm',
        'max-width': 'none',
        'min-height': '297mm',
        'box-sizing': 'border-box',
        'transform-origin': 'top left',
        'flex-shrink': '0',
        margin: '0'
    })) page.style.setProperty(property, value, 'important');

    const parent = frame.parentElement;
    const previousOverflow = parent ? {
        x: parent.style.overflowX,
        y: parent.style.overflowY,
        all: parent.style.overflow
    } : null;
    const parentComputedOverflow = parent ? getComputedStyle(parent).overflowX : '';
    const shouldRestoreParentOverflow = Boolean(parent && ['auto', 'scroll'].includes(parentComputedOverflow));
    const fit = () => {
        if (!frame.isConnected || !parent || !parent.clientWidth || !page.offsetWidth) return;
        const parentStyle = getComputedStyle(parent);
        const horizontalPadding = parseFloat(parentStyle.paddingLeft || '0') + parseFloat(parentStyle.paddingRight || '0');
        const pageWidth = page.offsetWidth;
        const availableWidth = Math.min(Math.max(0, parent.clientWidth - horizontalPadding), pageWidth);
        const scale = Math.min(1, availableWidth / pageWidth);
        page.style.removeProperty('transform');
        page.style.setProperty('--care-a4-preview-scale', String(scale));
        frame.style.width = `${pageWidth * scale}px`;
        frame.style.height = `${page.offsetHeight * scale}px`;
    };

    const restoreForPrint = () => {
        page.style.setProperty('transform', 'none', 'important');
        frame.style.width = '210mm';
        frame.style.height = 'auto';
        if (shouldRestoreParentOverflow) parent.style.overflow = 'visible';
    };
    const restoreAfterPrint = () => {
        page.style.removeProperty('transform');
        if (shouldRestoreParentOverflow && previousOverflow) {
            parent.style.overflow = previousOverflow.all;
            parent.style.overflowX = previousOverflow.x;
            parent.style.overflowY = previousOverflow.y;
        }
        requestAnimationFrame(fit);
    };

    if (shouldRestoreParentOverflow) parent.style.overflow = 'visible';
    const observer = new ResizeObserver(fit);
    observer.observe(parent);
    observer.observe(page);
    window.addEventListener('resize', fit, { passive: true });
    window.addEventListener('beforeprint', restoreForPrint);
    window.addEventListener('afterprint', restoreAfterPrint);
    if (document.fonts?.ready) document.fonts.ready.then(fit);
    requestAnimationFrame(fit);
}
