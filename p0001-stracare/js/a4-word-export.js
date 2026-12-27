const careStylesheet = new URL('../css/care-theme.css', import.meta.url);

function safeFileName(value) {
    return String(value || 'Document')
        .replace(/[<>:"/\\|?*\u0000-\u001F]/g, '-')
        .replace(/\s+/g, '_')
        .replace(/-+/g, '-')
        .replace(/^[.]+|[.]+$/g, '') || 'Document';
}

function dataUrlFromBlob(blob) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error || new Error('Could not embed a document image.'));
        reader.readAsDataURL(blob);
    });
}

async function embedImages(root) {
    await Promise.all([...root.querySelectorAll('img[src]')].map(async image => {
        try {
            const response = await fetch(new URL(image.getAttribute('src'), document.baseURI));
            if (!response.ok) throw new Error(`Image request failed with status ${response.status}.`);
            image.src = await dataUrlFromBlob(await response.blob());
        } catch (error) {
            console.warn(`Could not embed Word document image "${image.getAttribute('src')}":`, error);
            image.removeAttribute('src');
        }
    }));
}

function replaceFormControls(root) {
    root.querySelectorAll('.care-date-display').forEach(wrapper => {
        const input = wrapper.querySelector('input[type=date]');
        if (input) wrapper.replaceWith(input);
    });
    root.querySelectorAll('input, textarea, select').forEach(control => {
        const value = control instanceof HTMLSelectElement
            ? control.selectedOptions[0]?.textContent || ''
            : control.value;
        const text = document.createElement('span');
        text.className = `${control.className || ''} word-form-value`;
        text.textContent = control instanceof HTMLInputElement && control.type === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value.split('-').reverse().join('-') : value;
        text.style.cssText = control.getAttribute('style') || '';
        text.style.whiteSpace = 'pre-wrap';
        if (control instanceof HTMLTextAreaElement) {
            text.style.display = 'block';
            text.style.width = '100%';
        }
        control.replaceWith(text);
    });
    root.querySelectorAll('[contenteditable]').forEach(element => {
        element.removeAttribute('contenteditable');
    });
}

function copyFormControlValues(source, clone) {
    const sourceControls = [...source.querySelectorAll('input, textarea, select')];
    const clonedControls = [...clone.querySelectorAll('input, textarea, select')];
    clonedControls.forEach((control, index) => {
        const original = sourceControls[index];
        if (!original) return;
        if (control instanceof HTMLInputElement && original instanceof HTMLInputElement) {
            control.value = original.value;
            control.checked = original.checked;
        } else if (control instanceof HTMLTextAreaElement && original instanceof HTMLTextAreaElement) {
            control.value = original.value;
            control.textContent = original.value;
        } else if (control instanceof HTMLSelectElement && original instanceof HTMLSelectElement) {
            control.selectedIndex = original.selectedIndex;
        }
    });
}

export async function printA4Document(source, stylesheetUrl, { flattenControls = false } = {}) {
    const moduleRoot = source?.closest('.module-container');
    if (!(source instanceof HTMLElement)) throw new Error('The document preview is not available.');

    document.querySelector('iframe[data-care-print]')?.remove();
    const frame = document.createElement('iframe');
    frame.dataset.carePrint = '';
    frame.title = 'Document print preview';
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    frame.style.cssText = 'position:fixed;inset:0 auto auto 0;width:210mm;height:297mm;border:0;opacity:0;pointer-events:none';
    document.body.appendChild(frame);

    try {
        const printWindow = frame.contentWindow;
        const printDocument = frame.contentDocument;
        const base = printDocument.createElement('base');
        base.href = document.baseURI;
        printDocument.head.appendChild(base);
        document.querySelectorAll('link[rel="stylesheet"][href^="https://fonts.googleapis.com/"]').forEach(font => {
            printDocument.head.appendChild(font.cloneNode());
        });
        const theme = printDocument.createElement('link');
        theme.rel = 'stylesheet';
        theme.href = careStylesheet.href;
        const themed = new Promise((resolve, reject) => {
            theme.onload = resolve;
            theme.onerror = () => reject(new Error('Could not load the Care print theme.'));
        });
        printDocument.head.appendChild(theme);
        const stylesheet = printDocument.createElement('link');
        stylesheet.rel = 'stylesheet';
        stylesheet.href = stylesheetUrl;
        const styled = new Promise((resolve, reject) => {
            stylesheet.onload = resolve;
            stylesheet.onerror = () => reject(new Error('Could not load the template print styles.'));
        });
        printDocument.head.appendChild(stylesheet);

        const wrapper = moduleRoot ? moduleRoot.cloneNode(false) : printDocument.createElement('div');
        const page = source.cloneNode(true);
        copyFormControlValues(source, page);
        if (flattenControls) replaceFormControls(page);
        page.querySelectorAll('.no-print, button, script').forEach(element => element.remove());
        page.setAttribute('data-care-print-paper', '');
        wrapper.appendChild(page);
        printDocument.body.appendChild(wrapper);

        const sizing = printDocument.createElement('style');
        sizing.textContent = `
            @page { size: A4 portrait; margin: 0; }
            html, body { margin: 0; padding: 0; }
            body { font-family: var(--font-family); print-color-adjust: exact; -webkit-print-color-adjust: exact; }
            @media print {
                [data-care-print-paper] {
                    width: 210mm !important;
                    max-width: none !important;
                    min-height: 296mm !important;
                    height: auto !important;
                    max-height: none !important;
                    box-sizing: border-box !important;
                    transform: none !important;
                    margin: 0 !important;
                    box-shadow: none !important;
                    overflow: visible !important;
                }
            }
        `;
        printDocument.head.appendChild(sizing);

        await Promise.all([themed, styled]);
        await Promise.all([...page.querySelectorAll('img')].map(image => image.decode?.().catch(() => {})));
        await printDocument.fonts?.ready;
        if (!frame.isConnected) return;
        if (flattenControls && (page.scrollHeight > page.clientHeight + 2 || page.scrollWidth > page.clientWidth + 2)) {
            throw new Error('Report exceeds the A4 page. Shorten the notes before printing.');
        }
        printWindow.addEventListener('afterprint', () => frame.remove(), { once: true });
        printWindow.focus();
        printWindow.print();
    } catch (error) {
        frame.remove();
        throw error;
    }
}

// CDN failover for clinic networks that cannot reach one script host.
// Keep the loaded library global for other templates, and do not run duplicate downloads.
const exportLibraryPromises=new Map();
async function loadExportLibrary(globalName,urls,label) {
    if(typeof window[globalName]==='function')return;
    if(exportLibraryPromises.has(globalName))return exportLibraryPromises.get(globalName);
    const promise=(async()=>{
        for(const url of urls){
            try{
                await new Promise((resolve,reject)=>{
                    const script=document.createElement('script');
                    script.src=url;
                    script.crossOrigin='anonymous';
                    script.referrerPolicy='no-referrer';
                    const timer=setTimeout(()=>{script.remove();reject(Error('Export script timed out'));},7000);
                    script.onload=()=>{clearTimeout(timer);typeof window[globalName]==='function'?resolve():reject(Error('Export script API unavailable'));};
                    script.onerror=()=>{clearTimeout(timer);script.remove();reject(Error('Export source unavailable'));};
                    document.head.appendChild(script);
                });
                if(typeof window[globalName]==='function')return;
            }catch(error){console.warn(label+' source failed:',url,error);}
        }
        throw Error(label+' is unavailable. Check your connection or use Print / Save as PDF.');
    })();
    exportLibraryPromises.set(globalName,promise);
    try{await promise;}catch(error){exportLibraryPromises.delete(globalName);throw error;}
}
async function ensureHtml2Pdf() {
    return loadExportLibrary('html2pdf',[
        'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js',
        'https://cdn.jsdelivr.net/npm/html2pdf.js@0.10.1/dist/html2pdf.bundle.min.js',
        'https://unpkg.com/html2pdf.js@0.10.1/dist/html2pdf.bundle.min.js'
    ],'PDF export');
}
async function ensureHtml2Canvas() {
    return loadExportLibrary('html2canvas',[
        'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js',
        'https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js',
        'https://unpkg.com/html2canvas@1.4.1/dist/html2canvas.min.js'
    ],'JPEG export');
}

export async function downloadA4JpegDocument(container, fileName) {
    const source = typeof container === 'string' ? document.getElementById(container) : container;
    if (!(source instanceof HTMLElement)) throw new Error('The document preview is not available.');
    await ensureHtml2Canvas();

    const moduleRoot = source.closest('.module-container');
    const documentClone = source.cloneNode(true);
    copyFormControlValues(source, documentClone);
    const page = moduleRoot && moduleRoot !== source ? moduleRoot.cloneNode(false) : documentClone;
    if (page !== documentClone) page.appendChild(documentClone);
    page.querySelectorAll('script, .no-print, button').forEach(element => element.remove());
    replaceFormControls(page);
    await embedImages(page);
    if (document.fonts?.ready) await document.fonts.ready;

    const canvasElement = documentClone;
    if (!(canvasElement instanceof HTMLElement)) throw new Error('The A4 page is not available.');
    Object.assign(page.style, {
        position: 'fixed',
        left: '0',
        top: '0',
        display: 'block',
        width: '210mm',
        maxWidth: 'none',
        margin: '0',
        padding: '0',
        background: '#ffffff',
        zIndex: '2147483000',
        visibility: 'hidden',
        pointerEvents: 'none'
    });
    Object.assign(canvasElement.style, {
        width: '210mm',
        height: '297mm',
        minHeight: '297mm',
        maxHeight: '297mm',
        maxWidth: 'none',
        margin: '0',
        overflow: 'hidden',
        boxSizing: 'border-box',
        transform: 'none'
    });
    const exportId = `a4-jpeg-export-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    page.dataset.a4JpegExportId = exportId;
    document.body.appendChild(page);

    try {
        if (canvasElement.scrollHeight > canvasElement.clientHeight + 2 || canvasElement.scrollWidth > canvasElement.clientWidth + 2) throw new Error('Document exceeds A4 portrait. Reduce content before exporting.');
        const canvas = await window.html2canvas(canvasElement, {
            scale: 2,
            useCORS: true,
            logging: false,
            backgroundColor: '#ffffff',
            windowWidth: 794,
            windowHeight: 1123,
            width: 794,
            height: 1123,
            scrollX: 0,
            scrollY: 0,
            onclone: clonedDocument => {
                const clonedPage = clonedDocument.querySelector(`[data-a4-jpeg-export-id="${exportId}"]`);
                if (clonedPage) clonedPage.style.visibility = 'visible';
            }
        });
        const blob = await new Promise((resolve, reject) => {
            canvas.toBlob(result => {
                if (result) resolve(result);
                else reject(new Error('Could not encode the A4 page as a JPEG image.'));
            }, 'image/jpeg', 0.95);
        });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${safeFileName(fileName).replace(/\.jpe?g$/i, '')}.jpg`;
        link.style.display = 'none';
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    } finally {
        page.remove();
    }
}

export async function downloadA4WordDocument(container, fileName, stylesheetUrl) {
    const source = typeof container === 'string' ? document.getElementById(container) : container;
    if (!(source instanceof HTMLElement)) throw new Error('The document preview is not available.');

    const page = source.cloneNode(true);
    copyFormControlValues(source, page);
    page.style.setProperty('transform', 'none', 'important');
    page.querySelectorAll('script, .no-print, button').forEach(element => element.remove());
    page.querySelectorAll('style').forEach(element => element.remove());
    replaceFormControls(page);
    await embedImages(page);

    let pageContent = page;
    const moduleRoot = source.closest('.module-container');
    if (moduleRoot && source !== moduleRoot) {
        const wrapper = document.createElement('div');
        wrapper.id = moduleRoot.id;
        wrapper.className = moduleRoot.className;
        wrapper.appendChild(page);
        pageContent = wrapper;
    }

    const styles = [
        ...document.head.querySelectorAll('style'),
        ...(moduleRoot?.parentElement?.querySelectorAll('style') || []),
        ...(moduleRoot?.querySelectorAll('style') || [])
    ]
        .map(style => style.textContent)
        .join('\n');
    const templateStyles = stylesheetUrl ? await fetch(stylesheetUrl).then(response => {
        if (!response.ok) throw new Error('Could not load the document template styles.');
        return response.text();
    }) : '';
    const pageSizing = `
        @page Section1 { size: 595.3pt 841.9pt; margin: 0; }
        div.Section1 { page: Section1; }
        html, body { width: 210mm; height: 297mm; margin: 0; padding: 0; }
        body { font-family: var(--font-family); }
        .a4-word-page { width: 210mm; min-height: 297mm; overflow: visible; page-break-after: auto; }
        #invoice-container, #letterhead-module .a4-canvas {
            width: 210mm !important; height: 297mm !important; min-height: 297mm !important;
            max-height: 297mm !important; margin: 0 !important; overflow: hidden !important;
            box-sizing: border-box !important;
        }
        img { max-width: 100%; }
        .word-form-value { display: inline-block; min-height: 1em; padding: 0; border: 0; background: transparent; color: inherit; font: inherit; white-space: pre-wrap; vertical-align: baseline; }
    `;
    // Word's HTML importer needs literal font settings in the exported stylesheet.
    const typography = getComputedStyle(document.documentElement);
    const resolveTypography = css => css.replace(
        /var\((--(?:font|ledger)-[\w-]+)\)/g,
        (reference, token) => typography.getPropertyValue(token).trim() || reference
    );
    const wordStyles = resolveTypography([styles, templateStyles, pageSizing].join('\n'));
    [pageContent, ...pageContent.querySelectorAll('[style]')].forEach(element => {
        if (element.hasAttribute('style')) {
            element.setAttribute('style', resolveTypography(element.getAttribute('style')));
        }
    });
    const html = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8">
<meta name="ProgId" content="Word.Document">
<title>${safeFileName(fileName).replace(/\.doc$/i, '')}</title>
<style>${wordStyles}</style>
</head>
<body><div class="Section1"><div class="a4-word-page">${pageContent.outerHTML}</div></div></body>
</html>`;
    const blob = new Blob(['\ufeff', html], { type: 'application/msword;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = safeFileName(fileName).replace(/\.doc$/i, '') + '.doc';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export async function createA4PdfBlob(container, fileName, { multiPage = false } = {}) {
    const source = typeof container === 'string' ? document.getElementById(container) : container;
    if (!(source instanceof HTMLElement)) throw new Error('The document preview is not available.');
    await Promise.all([ensureHtml2Pdf(), ensureHtml2Canvas()]);

    const moduleRoot = source.closest('.module-container');
    const documentClone = source.cloneNode(true);
    copyFormControlValues(source, documentClone);
    const page = moduleRoot && moduleRoot !== source ? moduleRoot.cloneNode(false) : documentClone;
    if (page !== documentClone) page.appendChild(documentClone);
    page.querySelectorAll('script, .no-print, button').forEach(element => element.remove());
    replaceFormControls(page);
    await embedImages(page);
    Object.assign(page.style, {
        position: 'fixed',
        left: '0',
        top: '0',
        width: '210mm',
        maxWidth: 'none',
        margin: '0',
        padding: '0',
        background: '#ffffff',
        zIndex: '2147483000',
        visibility: 'visible',
        display: 'block',
        opacity: '1',
        transform: 'none',
        pointerEvents: 'none'
    });
    const exportId = `a4-pdf-export-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    page.dataset.a4PdfExportId = exportId;
    const canvas = documentClone;
    if (!(canvas instanceof HTMLElement)) throw new Error('The A4 page is not available.');
    Object.assign(canvas.style, {
        width: '210mm',
        height: multiPage ? 'auto' : '297mm',
        minHeight: '297mm',
        maxHeight: multiPage ? 'none' : '297mm',
        maxWidth: 'none',
        margin: '0',
        overflow: multiPage ? 'visible' : 'hidden',
        boxSizing: 'border-box',
        transform: 'none'
    });
    document.body.appendChild(page);
    try {
        await document.fonts?.ready;
        await Promise.all([...canvas.querySelectorAll('img')].map(img => img.decode?.().catch(() => {})));
        if ((!multiPage && canvas.scrollHeight > canvas.clientHeight + 2) || canvas.scrollWidth > canvas.clientWidth + 2) throw new Error('Document exceeds A4 portrait. Reduce content before exporting.');
        const rendered = await window.html2canvas(canvas, {
            scale: 2, useCORS: true, logging: false, backgroundColor: '#ffffff',
            windowWidth: 794, windowHeight: 1123, scrollX: 0, scrollY: 0,
            width: canvas.offsetWidth, height: multiPage ? Math.max(canvas.offsetHeight, canvas.scrollHeight) : canvas.offsetHeight
        });
        if (!rendered.width || !rendered.height) throw new Error('Document capture has no dimensions.');
        const pixels = rendered.getContext('2d').getImageData(0, 0, rendered.width, rendered.height).data;
        let ink = false;
        for (let i = 0; i < pixels.length; i += 4) {
            if (pixels[i+3] > 0 && Math.min(pixels[i], pixels[i+1], pixels[i+2]) < 220) { ink = true; break; }
        }
        if (!ink) throw new Error('The document rendered blank. Please reopen the template and retry.');
        return await window.html2pdf().set({
            margin: 0,
            filename: `${safeFileName(fileName).replace(/\.pdf$/i, '')}.pdf`,
            image: { type: 'jpeg', quality: 0.98 },
            html2canvas: {
                scale: 2,
                useCORS: true,
                logging: false,
                backgroundColor: '#ffffff',
                onclone: clonedDocument => {
                    const clonedPage = clonedDocument.querySelector(`[data-a4-pdf-export-id="${exportId}"]`);
                    if (clonedPage) clonedPage.style.visibility = 'visible';
                },
                windowWidth: 794,
                windowHeight: 1123,
                width: 794,
                height: 1123,
                scrollX: 0,
                scrollY: 0
            },
            jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
            pagebreak: { mode: [] }
        }).from(rendered, 'canvas').outputPdf('blob');
    } finally {
        page.remove();
    }
}

export async function downloadA4PdfDocument(container, fileName, options) {
    const blob = await createA4PdfBlob(container, fileName, options);
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = safeFileName(fileName).replace(/\.pdf$/i, '') + '.pdf';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
}
