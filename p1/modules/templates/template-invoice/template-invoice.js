// Currency formatter
        const formatCurrency = amount => window.formatCorebiqNumber
            ? window.formatCorebiqNumber(amount)
            : amount.toFixed(2);

        // Toast Notification
        const showToast = (message, isError = false) => {
            const toast = document.getElementById('toastMessage');
            const toastText = document.getElementById('toastText');
            const icon = document.getElementById('toastIcon');
            
            toastText.textContent = message;
            toast.style.backgroundColor = isError ? 'var(--md-sys-color-error)' : '#313033';
            icon.textContent = isError ? 'error' : 'check_circle';
            
            toast.classList.add('show');
            setTimeout(() => toast.classList.remove('show'), 3500);
        };
        window.showToast = showToast;

        const invoiceSealSelections = { left: '', right: '' };
        const invoiceSignatureSelections = { left: '', right: '' };
        const invoiceSignatureAssets = {signature:{src:'../../../assets/sign-shyn.png',label:'Authorised signature (Shyn)'},thejaswi:{src:'../../../assets/sign-thejaswi.png',label:'Thejaswi signature'},shyn:{src:'../../../assets/sign-shyn.png',label:'Shyn signature'}};
        const invoiceSealTypes = new Set(['company', 'doctor', 'payment']);
        const invoiceSealProfile = {
            companyName: 'Company name not set',
            signatoryName: 'Authorised signatory name not set',
            designation: 'Designation not set',
            qualificationLicence: 'Qualification / Licence No. not set'
        };

        function createInvoiceSeal(sealType) {
            const seal = document.createElement('div');
            const addText = (className, text) => {
                const element = document.createElement('div');
                element.className = className;
                element.textContent = text;
                seal.appendChild(element);
            };

            if (sealType === 'company') {
                seal.className = 'seal-box-company';
                addText('seal-name', `FOR ${invoiceSealProfile.companyName}`);
                const signatureLine = document.createElement('div');
                signatureLine.className = 'signature-line';
                seal.appendChild(signatureLine);
                addText('seal-role', invoiceSealProfile.designation);
            } else if (sealType === 'doctor') {
                seal.className = 'seal-box-doctor';
                addText('doc-name', invoiceSealProfile.signatoryName);
                addText('doc-qual', invoiceSealProfile.designation);
                addText('doc-reg', invoiceSealProfile.qualificationLicence);
            } else if (sealType === 'sincerely') {
                seal.className = 'seal-box-sincerely';
                addText('sincerely-title', 'Sincerely');
                const signatureGap = document.createElement('div');
                signatureGap.className = 'sincerely-signature-gap';
                signatureGap.setAttribute('aria-hidden', 'true');
                seal.appendChild(signatureGap);
                addText('sincerely-administration', 'Administration');
                addText('sincerely-company', invoiceSealProfile.companyName);
            } else if (sealType === 'payment') {
                seal.className = 'seal-box-payment';
                seal.textContent = 'Payment Received';
            } else {
                throw new Error(`Unsupported invoice seal: ${sealType}`);
            }
            return seal;
        }

        function renderInvoiceSeals() {
            const sealArea = document.getElementById('invoice-seal-area');
            const slots = ['left', 'right']
                .filter(position => invoiceSealSelections[position] || invoiceSignatureSelections[position])
                .map(position => {
                    const slot = document.createElement('div');
                    slot.className = `invoice-seal-slot invoice-seal-slot-${position}`;
                    if(invoiceSignatureSelections[position]){
                        const asset=invoiceSignatureAssets[invoiceSignatureSelections[position]];
                        const box=document.createElement('div');box.className='seal-box-signature';
                        const image=document.createElement('img');image.src=new URL(asset.src,document.baseURI).href;image.alt=asset.label;box.append(image);slot.append(box);
                    }
                    if(invoiceSealSelections[position]) slot.appendChild(createInvoiceSeal(invoiceSealSelections[position]));
                    return slot;
                });
            if (!slots.length) {
                sealArea.replaceChildren();
                sealArea.classList.remove('visible');
                return;
            }

            sealArea.replaceChildren(...slots);
            sealArea.classList.add('visible');
        }

        window.selectInvoiceSeal = (position, sealType) => {
            if (!Object.hasOwn(invoiceSealSelections, position)) {
                throw new Error(`Unsupported invoice seal position: ${position}`);
            }
            if (sealType && !invoiceSealTypes.has(sealType)) {
                throw new Error(`Unsupported invoice seal: ${sealType}`);
            }
            invoiceSealSelections[position] = sealType;
            renderInvoiceSeals();
        };

        window.selectInvoiceSignature = (position, value) => {
            if (!Object.hasOwn(invoiceSignatureSelections,position) || (value && !Object.hasOwn(invoiceSignatureAssets,value))) return;
            invoiceSignatureSelections[position]=value;
            renderInvoiceSeals();
        };

        // Generate the UPI QR locally, so exported invoices contain an embedded
        // same-origin data image instead of an unreliable external QR image URL.
        let invoiceQrPromise=Promise.resolve();
        let invoiceQrLoad=null;
        const loadInvoiceQr=()=>invoiceQrLoad ||= (async()=>{
            if(window.QRious)return;
            const sources=[
                'https://cdnjs.cloudflare.com/ajax/libs/qrious/4.0.2/qrious.min.js',
                'https://cdn.jsdelivr.net/npm/qrious@4.0.2/dist/qrious.min.js',
                'https://unpkg.com/qrious@4.0.2/dist/qrious.min.js'
            ];
            for(const src of sources){
                try{
                    await new Promise((resolve,reject)=>{
                        const script=document.createElement('script');
                        const timer=setTimeout(()=>{script.remove();reject(Error('QR library timed out'));},7000);
                        script.onload=()=>{clearTimeout(timer);window.QRious?resolve():reject(Error('QR library API missing'));};
                        script.onerror=()=>{clearTimeout(timer);script.remove();reject(Error('QR source unavailable'));};
                        script.src=src;document.head.append(script);
                    });
                    if(window.QRious)return;
                }catch(error){console.warn('Invoice QR source failed:',src,error)}
            }
            throw Error('UPI QR generator could not load.');
        })().catch(error=>{invoiceQrLoad=null;throw error});
        const updateQRCode=()=>{
            const qrImage=document.getElementById('upi-qr');
            const upiElement=document.getElementById('upi-id');
            if(!qrImage||!upiElement)return Promise.resolve();
            const upiId=upiElement.textContent.trim();
            qrImage.hidden=true;
            qrImage.removeAttribute('src');
            if(!upiId)return Promise.resolve();
            const companyName=document.getElementById('company-name')?.textContent?.trim()||'STRA CARE';
            const uri='upi://pay?pa='+encodeURIComponent(upiId)+'&pn='+encodeURIComponent(companyName)+'&cu=INR';
            invoiceQrPromise=(async()=>{
                await loadInvoiceQr();
                const qr=new window.QRious({value:uri,size:180,level:'H',foreground:'#0A2552',background:'#FFFFFF'});
                qrImage.src=qr.toDataURL('image/png');
                qrImage.hidden=false;
                if(!qrImage.complete)await new Promise(resolve=>{qrImage.addEventListener('load',resolve,{once:true});qrImage.addEventListener('error',resolve,{once:true})});
            })().catch(error=>{
                console.warn('Invoice UPI QR could not be generated:',error);
                qrImage.hidden=true;
                const label=document.getElementById('upi-qr-container');
                if(label)label.title='QR unavailable. Use the printed UPI ID to pay; retry while online.';
            });
            return invoiceQrPromise;
        };

        window.applyCompanyProfile = (profile) => {
            window.applyCorebiqSettings?.(profile);
            invoiceSealProfile.companyName = String(profile.name || '').trim() || 'Company name not set';
            invoiceSealProfile.signatoryName = String(profile.authorisedSignatoryName || '').trim() || 'Authorised signatory name not set';
            invoiceSealProfile.designation = String(profile.authorisedSignatoryDesignation || '').trim() || 'Designation not set';
            invoiceSealProfile.qualificationLicence = String(profile.authorisedSignatoryQualificationLicence || '').trim() || 'Qualification / Licence No. not set';
            renderInvoiceSeals();
            const set = (id, value) => {
                document.getElementById(id).textContent = value || '';
            };
            const formatAddressParts = values => values
                .filter(value => typeof value === 'string' && value.trim())
                .map(value => value.trim())
                .join(', ');
            const addressLine1 = formatAddressParts([
                profile.buildingNo,
                profile.buildingName,
                profile.area
            ]);
            const addressLine2 = formatAddressParts([
                profile.district,
                profile.state,
                profile.country,
                profile.postalCode
            ]);
            set('company-name', profile.name);
            set('company-tagline', profile.tagline);
            set('company-address-line-1', addressLine1 || profile.address);
            set('company-address-line-2', addressLine2);
            set('company-phone', [profile.phone1, profile.phone2].filter(Boolean).join(' | '));
            set('company-email', profile.email);
            set('company-website', profile.website);
            set('account-name', profile.accName);
            set('account-number', profile.accNo);
            set('ifsc-code', profile.ifsc);
            set('upi-id', profile.upi);
            set('bank-name', profile.bankName);
            document.getElementById('bank-name-row').style.display = profile.bankName ? 'grid' : 'none';
            document.getElementById('upi-detail-row').style.display = profile.upi ? 'grid' : 'none';
            document.getElementById('upi-qr-container').style.display = profile.upi ? 'flex' : 'none';
            updateQRCode();
        };

        // Recalculate totals
        const calculateTotals = () => {
            const tbody = document.getElementById('table-body');
            const rows = tbody.querySelectorAll('tr');
            let subtotal = 0;
            const amountColor = (element, value, status = '') => {
                const color = status === 'due' || (!status && value < 0) ? '#C62828'
                    : status === 'credit' ? '#08765C' : '';
                if (color) element.style.setProperty('color', color, 'important');
                else element.style.removeProperty('color');
            };

            rows.forEach(row => {
                const qtyInput = row.querySelector('.qty-input');
                const rateInput = row.querySelector('.rate-input');
                const amountCell = row.querySelector('.amount-cell');

                if (qtyInput && rateInput && amountCell) {
                    const qty = parseFloat(qtyInput.value) || 0;
                    const rate = parseFloat(rateInput.value) || 0;
                    const amount = qty * rate;
                    
                    amountCell.textContent = formatCurrency(amount);
                    amountColor(amountCell, amount);
                    subtotal += amount;
                }
            });

            document.getElementById('subtotal-amount').textContent = `₹ ${formatCurrency(subtotal)}`;

            const appointment = window.invoicePayload?.appointment;
            const isAppointmentInvoice = Boolean(appointment);
            const previousDues = isAppointmentInvoice ? Number(appointment.prevDues ?? appointment.previousDues) || 0 : 0;
            const advance = isAppointmentInvoice ? Number(appointment.advance) || 0 : 0;
            const balanceDue = isAppointmentInvoice
                ? subtotal + previousDues - advance
                : subtotal;
            document.getElementById('fee-label').textContent = isAppointmentInvoice ? 'Fee' : 'Subtotal';
            document.getElementById('previous-dues-amount').textContent = `₹ ${formatCurrency(previousDues)}`;
            document.getElementById('advance-paid-amount').textContent = `₹ ${formatCurrency(advance)}`;
            document.getElementById('previous-dues-row').classList.toggle('hidden', !isAppointmentInvoice);
            document.getElementById('advance-paid-row').classList.toggle('hidden', !isAppointmentInvoice);
            document.getElementById('total-label').textContent = isAppointmentInvoice
                ? balanceDue < 0 ? 'Credit Balance' : 'Pending Due'
                : 'Total Amount';
            document.getElementById('total-amount').textContent =
                `₹ ${formatCurrency(isAppointmentInvoice && balanceDue < 0 ? Math.abs(balanceDue) : balanceDue)}`;
            amountColor(document.getElementById('subtotal-amount'), subtotal);
            amountColor(document.getElementById('previous-dues-amount'), previousDues, previousDues > 0 ? 'due' : previousDues < 0 ? 'credit' : '');
            amountColor(document.getElementById('advance-paid-amount'), advance);
            amountColor(document.getElementById('total-amount'), balanceDue,
                isAppointmentInvoice ? balanceDue > 0 ? 'due' : balanceDue < 0 ? 'credit' : '' : '');

        };

        // Add line item
        const addRow = () => {
            const tbody = document.getElementById('table-body');
            const tr = document.createElement('tr');
            tr.className = 'group hover:bg-gray-50/50 transition-colors';
            
            tr.innerHTML = `
                <td class="py-1.5 px-2 align-top">
                    <input type="text" class="clean-input font-medium text-gray-900" placeholder="Item description">
                    <input type="text" class="clean-input text-[11px] text-gray-500" placeholder="Additional details (optional)">
                </td>
                <td class="py-1.5 px-2 text-right align-top">
                    <input type="number" class="clean-input text-right qty-input" value="1" min="0" step="1" onchange="calculateTotals()" onkeyup="calculateTotals()">
                </td>
                <td class="py-1.5 px-2 text-right align-top">
                    <input type="number" class="clean-input text-right rate-input" value="0.00" min="0" step="0.01" onchange="calculateTotals()" onkeyup="calculateTotals()">
                </td>
                <td class="py-1.5 px-2 text-right font-medium text-gray-900 amount-cell align-top pt-2">
                    0.00
                </td>
                <td class="py-1.5 px-1 text-center align-top pt-1.5 no-print">
                    <button onclick="removeRow(this)" class="text-gray-300 hover:text-red-500 transition-colors p-0.5 rounded-full" title="Remove item">
                        <span class="material-symbols-outlined text-[15px]">close</span>
                    </button>
                </td>
            `;
            
            tbody.appendChild(tr);
            const firstInput = tr.querySelector('input');
            if (firstInput) firstInput.focus();
        };

        // Remove line item
        const removeRow = (btn) => {
            const tbody = document.getElementById('table-body');
            if (tbody.querySelectorAll('tr').length <= 1) {
                showToast("Cannot remove the last line item.", true);
                return;
            }
            
            const row = btn.closest('tr');
            row.style.opacity = '0';
            row.style.transform = 'translateX(-10px)';
            row.style.transition = 'all 0.2s ease';
            
            setTimeout(() => {
                row.remove();
                calculateTotals();
            }, 200);
        };

        const setPrintEmpty = (element, isEmpty) => {
            if (!element) return;
            element.dataset.printEmpty = String(isEmpty);
        };

        const prepareInvoiceOutput = () => {
            const container = document.getElementById('invoice-container');
            container.querySelectorAll('.patient-report-field').forEach(field => {
                const values = field.querySelectorAll('.patient-report-value, [contenteditable="true"]');
                setPrintEmpty(field, !Array.from(values).some(value => value.textContent.trim()));
            });

            const meta = document.getElementById('invoice-meta');
            const metaChildren = Array.from(meta.children);
            for (let index = 0; index < metaChildren.length; index += 2) {
                const label = metaChildren[index];
                const value = metaChildren[index + 1];
                const isEmpty = !value?.textContent.trim();
                setPrintEmpty(label, isEmpty);
                setPrintEmpty(value, isEmpty);
            }
            setPrintEmpty(meta, !meta.querySelector('[data-print-empty="false"]'));

            [
                ['.invoice-address-contact', ['company-address-line-1', 'company-address-line-2']],
                ['.invoice-phone-contact', ['company-phone']],
                ['.invoice-email-contact', ['company-email']],
                ['.invoice-website-contact', ['company-website']]
            ].forEach(([selector, ids]) => {
                const contact = container.querySelector(selector);
                setPrintEmpty(contact, ids.every(id => !document.getElementById(id).textContent.trim()));
            });
            const contactRow = container.querySelector('.invoice-contact-row');
            setPrintEmpty(contactRow, Array.from(contactRow.children).every(contact => contact.dataset.printEmpty === 'true'));

            const rows = Array.from(document.querySelectorAll('#table-body tr'));
            rows.forEach(row => {
                const description = row.querySelector('td:first-child input:nth-of-type(1)')?.value.trim();
                const details = row.querySelector('td:first-child input:nth-of-type(2)')?.value.trim();
                const rate = Number(row.querySelector('.rate-input')?.value) || 0;
                row.classList.toggle('invoice-item-row-empty', !description && !details && rate <= 0);
            });
            const hasItems = rows.some(row => !row.classList.contains('invoice-item-row-empty'));
            container.querySelector('.invoice-items-section').classList.toggle('invoice-items-empty', !hasItems);

            const bankValues = ['account-name', 'bank-name', 'account-number', 'ifsc-code', 'upi-id'];
            setPrintEmpty(
                document.getElementById('bank-details-container'),
                bankValues.every(id => !document.getElementById(id).textContent.trim())
            );
            [
                ['account-name-row', 'account-name'],
                ['bank-name-row', 'bank-name'],
                ['account-number-row', 'account-number'],
                ['ifsc-code-row', 'ifsc-code'],
                ['upi-detail-row', 'upi-id'],
                ['upi-qr-container', 'upi-id']
            ].forEach(([rowId, valueId]) => {
                setPrintEmpty(
                    document.getElementById(rowId),
                    !document.getElementById(valueId).textContent.trim()
                );
            });
            setPrintEmpty(
                document.getElementById('client-phone-row'),
                !document.getElementById('client-phone').textContent.trim()
            );
            setPrintEmpty(
                document.getElementById('client-email-row'),
                !document.getElementById('client-email').textContent.trim()
            );
            setPrintEmpty(
                document.getElementById('client-address'),
                !document.getElementById('client-address').textContent.trim()
            );

            const appointmentCards = Array.from(document.querySelectorAll('#appointment-details > div'));
            appointmentCards.forEach(card => {
                const value = card.querySelector('[id]');
                setPrintEmpty(card, !value?.textContent.trim() || value.textContent.trim() === '—');
            });
            setPrintEmpty(
                document.getElementById('appointment-details'),
                appointmentCards.every(card => card.dataset.printEmpty === 'true')
            );
            setPrintEmpty(
                container.querySelector('.invoice-branch-footer'),
                !document.getElementById('invoice-branches').textContent.trim()
            );
        };

        const clearInvoiceOutputState = () => {
            const container = document.getElementById('invoice-container');
            container.classList.remove('pdf-export-mode');
            container.querySelectorAll('[data-print-empty]').forEach(element => delete element.dataset.printEmpty);
            container.querySelectorAll('.invoice-item-row-empty').forEach(row => row.classList.remove('invoice-item-row-empty'));
            container.querySelector('.invoice-items-section').classList.remove('invoice-items-empty');
        };

        window.addEventListener('beforeprint', prepareInvoiceOutput);
        window.addEventListener('afterprint', clearInvoiceOutputState);

        // Action 1: View / Print A4 PDF
        const handlePrint = async () => {
            await waitForInvoiceAssets();
            calculateTotals();
            prepareInvoiceOutput();
            const element = document.getElementById('invoice-container');
            element.classList.add('pdf-export-mode');
            try {
                ensureInvoiceFitsA4(element);
                window.print();
            } catch (error) {
                console.error('Invoice print failed:', error);
                clearInvoiceOutputState();
                showToast(error.message || 'Invoice print failed.', true);
            }
        };

        const getInvoiceCanvasOptions = () => ({
            // Reduce peak canvas memory on small Android devices.
            scale: window.innerWidth <= 640 ? 1.5 : 2,
            useCORS: true,
            logging: false,
            backgroundColor: '#ffffff',
            windowWidth: 794,
            windowHeight: 1123,
            width: 794,
            height: 1123,
            scrollX: 0,
            scrollY: 0
        });

        const waitForInvoiceAssets = async () => {
            await invoiceQrPromise;
            if (document.fonts?.ready) await document.fonts.ready;
            const images = Array.from(document.querySelectorAll('#invoice-container img'))
                .filter(image => !image.hidden && getComputedStyle(image).display !== 'none');
            await Promise.all(images.map(image => {
                if (image.complete) return Promise.resolve();
                return Promise.race([
                    new Promise(resolve => { image.addEventListener('load', resolve, { once: true }); image.addEventListener('error', resolve, { once: true }); }),
                    new Promise(resolve => setTimeout(resolve, 3500))
                ]);
            }));
        };

        const ensureInvoiceFitsA4 = element => {
            if (element.scrollHeight > element.clientHeight + 2 || element.scrollWidth > element.clientWidth + 2) {
                throw new Error('Invoice content exceeds one A4 page. Shorten the report or remove line items before exporting.');
            }
        };

        const getSafeInvoiceFileName = extension => {
            const invoiceNo = document.getElementById('invoice-no').innerText.trim();
            const safeInvoiceNo = (invoiceNo || 'Invoice')
                .replace(/[<>:"/\\|?*\u0000-\u001F]/g, '-')
                .replace(/\s+/g, '_')
                .replace(/-+/g, '-')
                .replace(/^[.]+|[.]+$/g, '') || 'Invoice';
            return `Invoice_${safeInvoiceNo}.${extension}`;
        };

        const downloadInvoiceWord = async () => {
            const button = document.getElementById('download-invoice-word-btn');
            if (button.disabled) return;
            button.disabled = true;
            calculateTotals();
            prepareInvoiceOutput();
            const element = document.getElementById('invoice-container');
            element.classList.add('pdf-export-mode');
            try {
                await waitForInvoiceAssets();
                const { downloadA4WordDocument } = await import('../../../js/a4-word-export.js');
                await downloadA4WordDocument(element, getSafeInvoiceFileName('doc'));
                showToast('A4 Word invoice downloaded.');
            } catch (error) {
                console.error('Invoice Word download failed:', error);
                showToast(error.message || 'Word download failed.', true);
            } finally {
                element.classList.remove('pdf-export-mode');
                clearInvoiceOutputState();
                button.disabled = false;
            }
        };
        window.downloadInvoiceWord = downloadInvoiceWord;

        const createInvoiceCanvas = async () => {
            if (typeof html2pdf !== 'function') {
                throw new Error('Invoice image export is unavailable. Check your internet connection and try again.');
            }
            const element = document.getElementById('invoice-container');
            calculateTotals();
            prepareInvoiceOutput();
            element.classList.add('pdf-export-mode');
            try {
                await waitForInvoiceAssets();
                ensureInvoiceFitsA4(element);
                const worker = html2pdf()
                    .set({ margin: 0, html2canvas: getInvoiceCanvasOptions() })
                    .from(element)
                    .toCanvas();
                const canvas = await worker.get('canvas');
                if (!(canvas instanceof HTMLCanvasElement)) {
                    throw new Error('Could not render the invoice image.');
                }
                return canvas;
            } finally {
                element.classList.remove('pdf-export-mode');
                clearInvoiceOutputState();
            }
        };

        const createInvoiceJpeg = async () => {
            const canvas = await createInvoiceCanvas();
            const blob = await new Promise((resolve, reject) => {
                canvas.toBlob(result => {
                    if (result) resolve(result);
                    else reject(new Error('Could not encode the invoice as a JPEG image.'));
                }, 'image/jpeg', 0.95);
            });
            return blob;
        };

        const downloadBlob = (blob, filename) => {
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = filename;
            link.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        };

        const downloadJPEG = async () => {
            const button = document.getElementById('download-invoice-jpeg-btn');
            if (button.disabled) return;
            button.disabled = true;
            showToast('Preparing A4 JPEG download...');
            try {
                const jpeg = await createInvoiceJpeg();
                downloadBlob(jpeg, getSafeInvoiceFileName('jpeg'));
                showToast('A4 invoice JPEG downloaded.');
            } catch (error) {
                console.error('Invoice JPEG download failed:', error);
                showToast(error.message || 'JPEG download failed.', true);
            } finally {
                button.disabled = false;
            }
        };

        // Action 2: Direct PDF Download via html2pdf
        const downloadPDF = async () => {
            calculateTotals();
            const downloadButton = document.getElementById('download-invoice-btn');
            downloadButton?.classList.remove('download-requested');
            if (typeof html2pdf !== 'function') {
                try { const {downloadA4PdfDocument}=await import('../../../js/a4-word-export.js'); prepareInvoiceOutput(); await waitForInvoiceAssets(); await downloadA4PdfDocument(document.getElementById('invoice-container'),getSafeInvoiceFileName('pdf')); } catch(error){showToast('PDF download failed. Use View / Print to save as PDF.',true);} finally {clearInvoiceOutputState();} return;
            }
            const element = document.getElementById('invoice-container');
            const invoiceNo = document.getElementById('invoice-no').innerText.trim();
            const safeInvoiceNo = (invoiceNo || 'Invoice')
                .replace(/[<>:"/\\|?*\u0000-\u001F]/g, '-')
                .replace(/\s+/g, '_')
                .replace(/-+/g, '-')
                .replace(/^[.]+|[.]+$/g, '') || 'Invoice';

            if (downloadButton?.disabled) return;
            if (downloadButton) downloadButton.disabled = true;
            showToast("Preparing PDF download...");

            const opt = {
                margin:       0,
                filename:     `Invoice_${safeInvoiceNo}.pdf`,
                image:        { type: 'jpeg', quality: 0.98 },
                html2canvas:  getInvoiceCanvasOptions(),
                jsPDF:        { unit: 'mm', format: 'a4', orientation: 'portrait' }
            };

            try {
                prepareInvoiceOutput();
                element.classList.add('pdf-export-mode');
                await waitForInvoiceAssets();
                ensureInvoiceFitsA4(element);
                await html2pdf().set(opt).from(element).save();
                showToast("PDF downloaded successfully!");
            } catch (error) {
                console.error('Invoice PDF download failed:', error);
                showToast(error.message || "PDF download failed. Use View / Print and save as PDF.", true);
            } finally {
                element.classList.remove('pdf-export-mode');
                clearInvoiceOutputState();
                if (downloadButton) downloadButton.disabled = false;
            }
        };

        // Action 3: Send via Email
        const sendEmail = () => {
            const clientEmail = document.getElementById('client-email')?.innerText.trim() || '';
            const clientName = document.getElementById('client-name').innerText.trim() || 'Customer';
            const invoiceNo = document.getElementById('invoice-no').innerText.trim();
            const totalAmount = document.getElementById('total-amount').innerText.trim();
            const companyName = document.getElementById('company-name').innerText.trim();
            const bankDetails = [
                document.getElementById('account-name').innerText.trim(),
                document.getElementById('bank-name').innerText.trim(),
                document.getElementById('account-number').innerText.trim(),
                document.getElementById('ifsc-code').innerText.trim(),
                document.getElementById('upi-id').innerText.trim()
            ].filter(Boolean).join('\n');

            if (!clientEmail || !clientEmail.includes('@')) {
                showToast("Please provide a valid client email address.", true);
                return;
            }

            const subject = encodeURIComponent(`Invoice ${invoiceNo}${companyName ? ` - ${companyName}` : ''}`);
            const body = encodeURIComponent(
                `Dear ${clientName},\n\nInvoice ${invoiceNo}\nTotal Amount: ${totalAmount}\n\n` +
                (bankDetails ? `Payment Details:\n${bankDetails}\n\n` : '') +
                `Regards${companyName ? `,\n${companyName}` : ''}`
            );

            window.location.href = `mailto:${clientEmail}?subject=${subject}&body=${body}`;
            showToast("Opening email client...");
        };

        // Action 4: Send via WhatsApp
        const sendWhatsApp = async () => {
            const clientPhoneRaw = document.getElementById('client-phone').innerText;
            const clientName = document.getElementById('client-name').innerText.trim() || 'Customer';
            const invoiceNo = document.getElementById('invoice-no').innerText.trim();
            const totalAmount = document.getElementById('total-amount').innerText.trim();
            const companyName = document.getElementById('company-name').innerText.trim();
            const bankDetails = [
                document.getElementById('account-name').innerText.trim(),
                document.getElementById('bank-name').innerText.trim(),
                document.getElementById('account-number').innerText.trim(),
                document.getElementById('ifsc-code').innerText.trim(),
                document.getElementById('upi-id').innerText.trim()
            ].filter(Boolean).join(' | ');
            
            let clientPhone = clientPhoneRaw.replace(/\D/g, '');
            if (clientPhone.length === 11 && clientPhone.startsWith('0')) clientPhone = clientPhone.slice(1);
            if (clientPhone.length === 10) clientPhone = `91${clientPhone}`;

            if (!/^91\d{10}$/.test(clientPhone)) {
                showToast("Please enter a valid client mobile number.", true);
                return;
            }

            const message = `Hello ${clientName},\n\nInvoice ${invoiceNo}${companyName ? ` from ${companyName}` : ''}: ${totalAmount}${bankDetails ? `\n\nPayment Details:\n${bankDetails}` : ''}`;
            const fileName = getSafeInvoiceFileName('jpeg');
            let canShareImage = false;
            if (typeof File === 'function' && typeof navigator.share === 'function' && typeof navigator.canShare === 'function') {
                try {
                    canShareImage = navigator.canShare({
                        files: [new File([], fileName, { type: 'image/jpeg' })]
                    });
                } catch (error) {
                    console.warn('Native invoice image sharing is unavailable:', error);
                }
            }

            const whatsappWindow = canShareImage ? null : window.open('about:blank', '_blank');
            if (!canShareImage && !whatsappWindow) {
                showToast('Allow pop-ups to open WhatsApp, or download the JPEG and attach it manually.', true);
                return;
            }

            const button = document.getElementById('send-invoice-whatsapp-btn');
            if (button.disabled) {
                whatsappWindow?.close();
                return;
            }
            button.disabled = true;
            showToast('Preparing invoice JPEG for WhatsApp...');
            try {
                const jpeg = await createInvoiceJpeg();
                const file = canShareImage ? new File([jpeg], fileName, { type: 'image/jpeg' }) : null;
                if (file && navigator.canShare({ files: [file] })) {
                    await navigator.share({
                        title: `Invoice ${invoiceNo}`,
                        text: message,
                        files: [file]
                    });
                    showToast('Choose WhatsApp in the share menu to send the invoice image and message.');
                    return;
                }

                downloadBlob(jpeg, fileName);
                whatsappWindow.location.href = `https://wa.me/${clientPhone}?text=${encodeURIComponent(message)}`;
                showToast('JPEG downloaded and WhatsApp opened. Attach the image to the prefilled message.');
            } catch (error) {
                whatsappWindow?.close();
                if (error.name !== 'AbortError') {
                    console.error('Invoice WhatsApp sharing failed:', error);
                    showToast(error.message || 'Could not prepare the invoice for WhatsApp.', true);
                }
            } finally {
                button.disabled = false;
            }
        };

        const formatInvoiceDate = (value) => {
            if (!value) return '';
            const date = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
                ? new Date(`${value}T00:00:00`)
                : new Date(value);
            if (Number.isNaN(date.getTime())) return '';
            return [String(date.getDate()).padStart(2,'0'), String(date.getMonth()+1).padStart(2,'0'), date.getFullYear()].join('-');
        };

        const formatInvoiceTime = (value) => {
            const match = String(value || '').trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i);
            if (!match) return value || '';
            let hours = Number(match[1]);
            const minutes = match[2];
            const meridiem = match[3]?.toUpperCase();
            if (meridiem) return hours >= 1 && hours <= 12 ? `${String(hours).padStart(2, '0')}:${minutes} ${meridiem}` : value;
            if (hours > 23) return value;
            const period = hours >= 12 ? 'PM' : 'AM';
            hours = hours % 12 || 12;
            return `${String(hours).padStart(2, '0')}:${minutes} ${period}`;
        };

        const cleanInvoiceNotes = value => String(value || '').replace(/\[(?:Moved|Copied) from:[^\]\r\n]*\]/gi, '').trim();
        const displayInvoiceId = value => { try { return decodeURIComponent(String(value || '')); } catch { return String(value || ''); } };
        const applyAppointmentData = (appointment = {}) => {
            const set = (id, value) => {
                document.getElementById(id).textContent = value == null ? '' : String(value);
            };
            const firstRow = document.querySelector('#table-body tr');
            const descriptionInput = firstRow?.querySelector('td:first-child input:nth-of-type(1)');
            const notesInput = firstRow?.querySelector('td:first-child input:nth-of-type(2)');
            const quantityInput = firstRow?.querySelector('.qty-input');
            const rateInput = firstRow?.querySelector('.rate-input');
            set('invoice-no', displayInvoiceId(appointment.invoiceNo || appointment.billNo || (appointment.id ? `INV-${appointment.id}` : '')));
            set('invoice-date', formatInvoiceDate(appointment.billDate || appointment.date || new Date()));
            set('client-name', appointment.patientName || appointment.name);
            set('client-address', appointment.location || appointment.address);
            set('client-phone', appointment.mobile || appointment.mobileNo || appointment.phone);
            set('client-email', appointment.email);
            set('patient-duration', appointment.duration);
            set('patient-sessions-per-day', appointment.sessionsPerDay);
            set('patient-report-detail', cleanInvoiceNotes(appointment.invoiceNotes || [appointment.diagnosis, appointment.notes, appointment.patientNotes].filter(Boolean).join('\n\n')));
            document.getElementById('client-email-row').style.display = appointment.email ? 'flex' : 'none';
            const patientMeta = [appointment.age ? `${appointment.age} years` : '', appointment.gender].filter(Boolean).join(' · ');
            set('client-meta', patientMeta);
            document.getElementById('appointment-details').style.display = 'grid';
            const schedule = [formatInvoiceDate(appointment.date), formatInvoiceTime(appointment.time)].filter(Boolean).join(' · ');
            set('appointment-schedule', schedule);
            set('appointment-branch', appointment.branch || '—');
            set('appointment-therapist', appointment.therapist || '—');
            set('appointment-status', [appointment.category, appointment.status].filter(Boolean).join(' · ') || '—');
            if (descriptionInput) descriptionInput.value = appointment.invoiceDescription || appointment.serviceName || appointment.service || appointment.duration || 'Therapy Session';
            if (notesInput) notesInput.value = cleanInvoiceNotes(appointment.invoiceNotes || [appointment.diagnosis || appointment.notes, appointment.patientNotes].filter(Boolean).join('\n\n'));
            if (quantityInput) quantityInput.value = '1';
            if (rateInput) rateInput.value = String(Number(appointment.fee ?? appointment.totalFee ?? 0));
            if (rateInput) rateInput.dispatchEvent(new Event('input', { bubbles: true }));
            calculateTotals();
        };

        const promptForInvoiceDownload = () => {
            const downloadButton = document.getElementById('download-invoice-btn');
            window.scrollTo(0, 0);
            downloadButton?.classList.add('download-requested');
            downloadButton?.focus({ preventScroll: true });
            showToast('Invoice is ready. Select the download icon at the top to save it.');
        };

        window.invoicePayload = null;
        let storedInvoicePayload = sessionStorage.getItem('bizodit.invoicePayload');
        if (!storedInvoicePayload && window.name.startsWith('corebiq-invoice:')) {
            storedInvoicePayload = window.name.slice('corebiq-invoice:'.length);
            window.name = '';
        }
        if (storedInvoicePayload) {
            try {
                window.invoicePayload = JSON.parse(storedInvoicePayload);
                sessionStorage.removeItem('bizodit.invoicePayload');
            } catch (error) {
                console.error('Invoice data could not be read:', error);
                showToast('Invoice data could not be read.', true);
            }
        }

        // Init
        document.addEventListener('DOMContentLoaded', () => {
            if (window.invoicePayload) {
                applyAppointmentData(window.invoicePayload.appointment || {});
                if(window.invoicePayload.company) window.applyCompanyProfile(window.invoicePayload.company);
                if(window.invoicePayload.companyProfileError) showToast(window.invoicePayload.companyProfileError,true);
                if (window.invoicePayload.invoiceLinkError) showToast(window.invoicePayload.invoiceLinkError, true);
                if (window.invoicePayload.patientLinkError) showToast(window.invoicePayload.patientLinkError, true);
            } else {
                document.getElementById('invoice-date').textContent = formatInvoiceDate(new Date());
            }
            calculateTotals();
            
            document.querySelectorAll('.qty-input, .rate-input').forEach(input => {
                input.addEventListener('input', calculateTotals);
            });
            if (new URLSearchParams(window.location.search).get('action') === 'download') {
                promptForInvoiceDownload();
            }
        });

        window.addEventListener('message', event => {
            if (event.source !== window.parent) return;
            if (window.location.origin !== 'null' && event.origin !== window.location.origin) return;
            if (event.data?.type !== 'corebiq:invoice' || !event.data.payload) return;

            window.invoicePayload = event.data.payload;
            const appointment = window.invoicePayload.appointment || {};
            if (!document.querySelector('#table-body tr')) {
                console.error('Invoice line item row is missing; appointment data was not applied.');
                showToast('Invoice line item is unavailable. Reload the invoice and try again.', true);
                return;
            }
            applyAppointmentData(appointment);
            if (window.applyCompanyProfile && window.invoicePayload.company) {
                window.applyCompanyProfile(window.invoicePayload.company);
            }
            if (window.invoicePayload.companyProfileError) {
                showToast(window.invoicePayload.companyProfileError, true);
            }
            if (window.invoicePayload.invoiceLinkError) {
                showToast(window.invoicePayload.invoiceLinkError, true);
            }
            if (window.invoicePayload.patientLinkError) {
                showToast(window.invoicePayload.patientLinkError, true);
            }
            if (event.data.action === 'download') promptForInvoiceDownload();
        });

        document.addEventListener('DOMContentLoaded', () => {
            window.parent.postMessage(
                { type: 'corebiq:invoice:ready' },
                window.location.origin === 'null' ? '*' : window.location.origin
            );
        }, { once: true });

window.downloadPDF=downloadPDF;window.calculateTotals=calculateTotals;
