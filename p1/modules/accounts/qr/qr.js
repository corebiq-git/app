import { patientAppointmentPages } from '../../../js/appointment-queries.js';
import '../../../js/corebiq-locale.js';
import { normalizeDateKey, formatDisplayDate } from '../../../js/date-utils.js';
import { auth, db } from '../../../js/firebase-config.js';
        import { collection, query, where, getDocs, orderBy, startAt, endAt, limit } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js";

        window.qrPatientsCache = {};

        const scriptLoads = new Map();
        function loadExternalScript(src) {
            if (scriptLoads.has(src)) return scriptLoads.get(src);
            const promise = new Promise((resolve, reject) => {
                const script = document.createElement('script');
                script.src = src;
                script.onload = resolve;
                script.onerror = () => { script.remove(); reject(new Error('Library load failed')); };
                document.head.appendChild(script);
            });
            scriptLoads.set(src, promise);
            promise.catch(() => scriptLoads.delete(src));
            return promise;
        }
        const qrSources = [
            'https://cdnjs.cloudflare.com/ajax/libs/qrious/4.0.2/qrious.min.js',
            'https://cdn.jsdelivr.net/npm/qrious@4.0.2/dist/qrious.min.js',
            'https://unpkg.com/qrious@4.0.2/dist/qrious.min.js'
        ];
        const loadQR = async () => {
            if (window.QRious) return;
            for (const src of qrSources) {
                try {
                    await Promise.race([
                        loadExternalScript(src),
                        new Promise((_,reject)=>setTimeout(()=>reject(new Error('QR library timed out')),7000))
                    ]);
                    if (window.QRious) return;
                } catch(error) { console.warn('QR library source unavailable:',src,error); }
            }
            throw new Error('QR library unavailable. Connect to the internet and try generating again.');
        };
        const loadPDF = () => window.jspdf?.jsPDF ? Promise.resolve() : loadExternalScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');

        // Helper to load images safely as a Promise (Crucial for Canvas rendering)
        function loadCanvasImage(src) {
            return new Promise((resolve, reject) => {
                const img = new Image();
                img.onload = () => resolve(img);
                img.onerror = () => reject(new Error(`Failed to load image: ${src}`));
                img.src = src;
            });
        }

        let searchTimer, searchVersion = 0, balanceVersion = 0;
        function initQRModule() {
            const input = document.getElementById('qrPatientSearch');
            if (!input) return;
            input.oninput = () => {
                if (Object.hasOwn(window.qrPatientsCache, input.value)) {
                    clearTimeout(searchTimer);
                    ++searchVersion;
                    return;
                }
                ++balanceVersion;
                ++searchVersion;
                clearTimeout(searchTimer);
                window.qrPatientsCache = Object.create(null);
                document.getElementById('qr-patients-datalist').replaceChildren();
                document.getElementById('qrMobile').value = '';
                document.getElementById('qrAmount').value = '';
                searchTimer = setTimeout(() => window.loadQRPatients(), 300);
            };
        }

        window.loadQRPatients = async function() {
            const input = document.getElementById('qrPatientSearch');
            const dataList = document.getElementById('qr-patients-datalist');
            const term = input?.value.trim();
            const version = ++searchVersion;
            const user = window.currentUser;
            if (!dataList || !term || term.length < 2 || !auth.currentUser || !user || (user.role !== 'admin' && !user.branch)) return;
            const uid = auth.currentUser.uid;
            const field = /^\+?\d+$/.test(term) ? 'mobile' : 'name';
            const filters = user.role === 'admin' ? [] : [where('branch', '==', user.branch)];
            try {
                const snap = await getDocs(query(collection(db, 'patients'), ...filters,
                    orderBy(field), startAt(term), endAt(term + '\uf8ff'), limit(20)));
                if (version !== searchVersion || !input.isConnected || input.value.trim() !== term || auth.currentUser?.uid !== uid || window.currentUser !== user) return;
                const cache = Object.create(null);
                const options = [];
                snap.forEach(doc => {
                    const p = doc.data();
                    if (!p.name || !p.mobile) return;
                    const key = String(p.mobile);
                    cache[key] = { name: p.name, mobile: p.mobile };
                    const option = document.createElement('option');
                    option.value = key;
                    option.label = p.name;
                    options.push(option);
                });
                window.qrPatientsCache = cache;
                dataList.replaceChildren(...options);
                input.setCustomValidity('');
            } catch(e) {
                if (version === searchVersion && input.isConnected) {
                    input.setCustomValidity('Patient search unavailable. Please retry.');
                    input.reportValidity();
                }
                console.error('Error loading QR patients', e);
            }
        };

        window.handleQRPatientSelect = async function() {
            const selectedMobile = document.getElementById('qrPatientSearch').value;
            const pData = window.qrPatientsCache[selectedMobile];
            
            if (pData) {
                const version = ++balanceVersion;
                const amountInput = document.getElementById('qrAmount');
                const isCurrent = () => version === balanceVersion && amountInput.isConnected;
                // Clear search bar and show name, log mobile
                document.getElementById('qrPatientSearch').value = pData.name;
                document.getElementById('qrMobile').value = pData.mobile || '';
                document.getElementById('qrAmount').value = 'Loading...';
                
                let opBalance = 0;
                try {
                    const readPage = patientAppointmentPages({ mobile: pData.mobile, adminBranch: pData.branch || '' });
                    // Preserve legacy numeric-string balances while bounding each response.
                    let cursor = null;
                    while (isCurrent()) {
                        const page = await readPage(cursor);
                        if (!isCurrent()) return;
                        page.forEach(doc => { opBalance += parseFloat(doc.data().balance) || 0; });
                        if (page.size < 100) break;
                        cursor = page.docs[page.docs.length - 1];
                    }
                    
                    if (!isCurrent()) return;
                    document.getElementById('qrAmount').value = opBalance > 0 ? opBalance.toFixed(2) : '';
                    if(opBalance <= 0) alert("This patient currently has no pending dues.");
                } catch(e) { 
                    if (!isCurrent()) return;
                    console.error("Error fetching balance", e); 
                    document.getElementById('qrAmount').value = '';
                }
            }
        };

        // --- PREMIUM CANVAS GENERATION ---
        window.generateUPIQR = async function() {
            generatedRequest=null;document.querySelectorAll('#view-qr .qr-hero-actions button, #upi-qr-module .qr-hero-actions button').forEach(b=>b.disabled=true);
            generatedRequest=null;document.querySelectorAll('#view-qr .qr-hero-actions button, #upi-qr-module .qr-hero-actions button').forEach(b=>b.disabled=true);
            document.getElementById('qrActionButtons').style.display='none';
            const amount = parseFloat(document.getElementById('qrAmount').value);
            const upiId = document.getElementById('qrUpiId').value.trim();
            const payeeName = document.getElementById('qrPayeeName').value.trim();
            const narration = document.getElementById('qrNarration').value.trim() || 'Clinic Payment';
            
            // Get patient name (fallback if user didn't use dropdown)
            let patientName = document.getElementById('qrPatientSearch').value.trim() || 'Valued Patient';

            if (!Number.isFinite(amount) || amount <= 0 || !/^[^\s@]+@[^\s@]+$/.test(upiId) || !payeeName) return alert("Please enter a valid amount and UPI ID.");

            // Generate UPI String
            const upiString = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(payeeName)}&am=${amount}&cu=INR&tn=${encodeURIComponent(narration)}`;

            const cvs = document.getElementById('compositeCanvas');
            const ctx = cvs.getContext('2d');
            if (!ctx) return alert('Your browser cannot generate the payment image.');
            const width = 500;
            const height = 720; // Increased height to accommodate the 1x1 footer nicely

            // 1. Draw Canvas Base & Border
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, width, height);
            ctx.strokeStyle = "#E2E8F0";
            ctx.lineWidth = 2;
            ctx.strokeRect(1, 1, width - 2, height - 2);

            // 2. Draw Top Gradient Header
            const grad = ctx.createLinearGradient(0, 0, width, 0);
            grad.addColorStop(0, "#F8FAFC");
            grad.addColorStop(1, "#E8EEF7");
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, width, 140);

            try {
                await loadQR();
                // Preload logos
                // The logo is optional: an unavailable image must never stop a payment QR.
                try {
                    const mainLogo = await loadCanvasImage(new URL('../../../assets/logo-client-display.png', import.meta.url).href);
                    const ratio = mainLogo.naturalWidth / Math.max(1,mainLogo.naturalHeight);
                    const logoW = Math.min(85, 85*ratio);
                    const logoH = logoW/ratio;
                    const nameLogo=await loadCanvasImage(new URL('../../../assets/name-client-display.png',import.meta.url).href);
                    const nameRatio=nameLogo.naturalWidth/Math.max(1,nameLogo.naturalHeight);
                    const nameW=Math.min(260,70*nameRatio),nameH=nameW/nameRatio;
                    const left=(width-logoW-12-nameW)/2;
                    ctx.drawImage(mainLogo,left,(140-logoH)/2,logoW,logoH);
                    ctx.drawImage(nameLogo,left+logoW+12,(140-nameH)/2,nameW,nameH);
                } catch(logoError) {
                    console.warn('QR header image unavailable:',logoError);
                    ctx.fillStyle='#0A2552';
                    ctx.textAlign='center';
                    ctx.font='700 28px Arial, sans-serif';
                    ctx.fillText('STRA CARE',width/2,83);
                }

                await document.fonts.ready;
                const typography = getComputedStyle(document.documentElement);
                const fontFamily = typography.getPropertyValue('--font-family');
                ctx.textAlign = "center";
                
                // 4. Draw Financial Info
                ctx.fillStyle = "#0B1F4B"; // Primary Blue
                ctx.font = `bold ${typography.getPropertyValue('--font-size-46px')} ${fontFamily}`;
                const displayAmount = window.formatCorebiqCurrency
                    ? window.formatCorebiqCurrency(amount)
                    : `₹ ${amount.toLocaleString('en-IN', {minimumFractionDigits: 2})}`;
                ctx.fillText(displayAmount, width / 2, 200);
                
                ctx.fillStyle = "#64748B"; // Muted text
                ctx.font = `600 ${typography.getPropertyValue('--font-md')} ${fontFamily}`;
                ctx.fillText(`Payment Request for: ${patientName}`, width / 2, 235);

                // 5. Draw Divider
                ctx.beginPath();
                ctx.moveTo(60, 260);
                ctx.lineTo(width - 60, 260);
                ctx.strokeStyle = "#E2E8F0";
                ctx.lineWidth = 1;
                ctx.stroke();

                // 6. Generate QR using QRious
                const qr = new QRious({
                    value: upiString,
                    size: 260,
                    level: 'H'
                });
                const qrImage = await loadCanvasImage(qr.toDataURL());

                // 7. Draw Soft Shadow Box for QR Code
                ctx.shadowColor = 'rgba(15, 23, 42, 0.08)';
                ctx.shadowBlur = 20;
                ctx.shadowOffsetY = 10;
                ctx.fillStyle = '#ffffff';
                
                // Rounded rect path for background box
                ctx.beginPath();
                ctx.roundRect((width - 300) / 2, 280, 300, 300, 20);
                ctx.fill();
                
                // Reset shadow before drawing image
                ctx.shadowColor = 'transparent';
                ctx.drawImage(qrImage, (width - 260) / 2, 300, 260, 260);
                
                // 8. Draw Payee Info Below QR
                ctx.fillStyle = "#0F172A";
                ctx.font = `bold ${typography.getPropertyValue('--font-lg')} ${fontFamily}`;
                ctx.fillText(payeeName, width / 2, 620);
                
                ctx.fillStyle = "#64748B";
                ctx.font = `500 ${typography.getPropertyValue('--font-button')} ${fontFamily}`;
                ctx.fillText(`UPI ID: ${upiId}`, width / 2, 645);

                // --- 9. MUTED FOOTER WITH COREBIQ WORDMARK ---
                ctx.beginPath();
                ctx.moveTo(0, 680);
                ctx.lineTo(width, 680);
                ctx.strokeStyle = "#F1F5F9";
                ctx.lineWidth = 1;
                ctx.stroke();

                try {
                    const footer=await loadCanvasImage(new URL('../../../assets/poweredby.png',import.meta.url).href);
                    const ratio=footer.naturalWidth/Math.max(1,footer.naturalHeight);
                    const fw=Math.min(180,32*ratio),fh=fw/ratio;
                    ctx.drawImage(footer,(width-fw)/2,680+(40-fh)/2,fw,fh);
                } catch(error){console.warn('Powered by logo unavailable',error);}

                generatedRequest={id:crypto.randomUUID(),date:normalizeDateKey(new Date()),amount,upi:upiId,payee:payeeName};
                // Reveal UI
                document.getElementById('preview-placeholder').style.display = 'none';
                cvs.style.display = 'block';
                document.getElementById('qrActionButtons').style.display = 'grid';
                document.querySelectorAll('#view-qr .qr-hero-actions button, #upi-qr-module .qr-hero-actions button').forEach(b=>b.disabled=false);

            } catch (err) {
                console.error("Canvas Drawing Error:", err);
                alert("Failed to render digital receipt. Please check the clinic logo and try again.");
            }
        };

        // 5. Download Handlers
        window.downloadQR = async function(format) {
            if(!generatedRequest)return;
            const cvs = document.getElementById('compositeCanvas');
            const patientName = document.getElementById('qrPatientSearch').value.split('-')[0].trim().replace(/\s+/g, '_') || 'Patient';
            const fileName = `COREBIQ_Payment_Request_${patientName}`;

            if (format === 'jpeg') {
                const link = document.createElement('a');
                link.download = `${fileName}.jpg`;
                link.href = cvs.toDataURL('image/jpeg', 1.0);
                link.click();
            } else if (format === 'pdf') {
                try { await loadPDF(); } catch (e) { alert('PDF library unavailable. Please retry.'); return; }
                const { jsPDF } = window.jspdf;
                const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
                const imgData = cvs.toDataURL('image/jpeg', 1.0);
                doc.addImage(imgData, 'JPEG', 12, 14.58, 186, 267.84);
                doc.save(`${fileName}.pdf`);
            }
        };

        // 6. Share to WhatsApp
        window.shareToWhatsApp = async function() {
            if(!generatedRequest)return;
            const cvs = document.getElementById('compositeCanvas');
            const mobile = document.getElementById('qrMobile').value.trim();
            const amount = document.getElementById('qrAmount').value;
            const upiId = document.getElementById('qrUpiId').value.trim();
            
            const displayAmount = window.formatCorebiqCurrency
                ? window.formatCorebiqCurrency(amount)
                : `₹${amount}`;
            const message = `Hello, please find your clinic payment request for ${displayAmount}. You can scan the attached QR code or pay directly using UPI ID: ${upiId}.`;

            if (navigator.canShare) {
                cvs.toBlob(async (blob) => {
                    const file = new File([blob], "CM_Payment_Request.jpg", { type: "image/jpeg" });
                    if (navigator.canShare({ files: [file] })) {
                        try {
                            await navigator.share({
                                files: [file],
                                title: 'CM Payment Request',
                                text: message
                            });
                            return; 
                        } catch (err) {
                            console.log("Share cancelled or failed.", err);
                        }
                    } else { fallbackWA(mobile, message); }
                }, 'image/jpeg', 1.0);
            } else {
                fallbackWA(mobile, message);
            }
        };

        function fallbackWA(mobile, message) {
            alert("Direct image sharing is supported mostly on mobile devices. The receipt will download now. Please attach it manually in WhatsApp.");
            window.downloadQR('jpeg'); 
            
            setTimeout(() => {
                const waUrl = mobile ? `https://wa.me/91${mobile}?text=${encodeURIComponent(message)}` : `https://wa.me/?text=${encodeURIComponent(message)}`;
                window.open(waUrl, '_blank');
            }, 1000);
        }

        let generatedRequest = null;
        const qrKey = () => {
            if (!auth.currentUser?.uid) throw Error('Sign in before saving QR requests.');
            return 'stracare:qr:'+db.app.options.projectId+':'+auth.currentUser.uid;
        };
        const readSaved = () => JSON.parse(localStorage.getItem(qrKey()) || '[]');
        window.renderSavedQR = () => {
            const list=document.getElementById('qrSavedList'); if(!list)return;
            list.replaceChildren();
            try {
                const search=document.getElementById('qrSavedSearch').value.toLowerCase();
                const filter=document.getElementById('qrSavedFilter').value;
                const today=normalizeDateKey(new Date());
                const start=new Date();start.setDate(start.getDate()-6);
                const records=readSaved().filter(r=>(filter==='all'||(filter==='today'?r.date===today:r.date>=normalizeDateKey(start))) && [r.payee,r.upi,r.amount,r.date].join(' ').toLowerCase().includes(search));
                if(!records.length)list.textContent='No saved QR requests.';
                for(const r of records){
                    const row=document.createElement('div');row.className='qr-saved-row';
                    const info=document.createElement('div');info.textContent=r.payee+' · ₹'+Number(r.amount).toFixed(2)+' · '+formatDisplayDate(r.date)+' · '+r.upi;
                    const open=document.createElement('button');open.className='btn-outline';open.textContent='View QR';
                    open.onclick=async()=>{window.openQRForm();document.getElementById('qrAmount').value=r.amount;document.getElementById('qrUpiId').value=r.upi;document.getElementById('qrPayeeName').value=r.payee;await window.generateUPIQR();};
                    row.append(info,open);list.append(row);
                }
            }catch(e){list.textContent='Saved QR requests unavailable.';}
        };
        window.openQRForm=()=>{
            ++searchVersion; ++balanceVersion; clearTimeout(searchTimer);
            window.qrPatientsCache = Object.create(null);
            document.getElementById('qr-patients-datalist').replaceChildren();
            document.getElementById('qrPatientSearch').setCustomValidity('');
            initQRModule();
            generatedRequest=null;
            for(const id of ['qrPatientSearch','qrMobile','qrAmount'])document.getElementById(id).value='';
            document.getElementById('qrEditor').hidden=false;
            if (window.matchMedia('(max-width: 768px)').matches && document.getElementById('view-qr')?.classList.contains('active')) {
                document.getElementById('main-content')?.scrollTo({ top: 0, behavior: 'auto' });
            }
            document.getElementById('compositeCanvas').style.display='none';
            document.getElementById('qrActionButtons').style.display='none';
            document.getElementById('preview-placeholder').style.display='';
        };
        window.closeQRForm=()=>{++searchVersion; ++balanceVersion; clearTimeout(searchTimer); window.qrPatientsCache = Object.create(null);document.getElementById('qrEditor').hidden=true;generatedRequest=null;document.querySelectorAll('.qr-hero-actions button').forEach(b=>b.disabled=true);};
        window.saveGeneratedQR=()=>{
            if(!generatedRequest)return alert('Generate a QR first.');
            try{
                const records=readSaved();
                if(!records.some(r=>r.id===generatedRequest.id))records.unshift(generatedRequest);
                localStorage.setItem(qrKey(),JSON.stringify(records));
                window.renderSavedQR();
                alert(`QR request saved on this device.\nQR Request ID: ${generatedRequest.id}`);
            }catch(e){alert('Unable to save QR request: '+e.message);}
        };
        window.renderSavedQR();
        initQRModule();
