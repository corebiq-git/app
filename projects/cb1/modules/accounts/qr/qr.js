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
                document.getElementById('qrAmount').disabled=false;document.getElementById('qrAmount').placeholder='0.00';searchTimer = setTimeout(() => window.loadQRPatients(), 300);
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
                    cache[key] = { name: p.name, mobile: p.mobile, branch: p.branch || '' };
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
                amountInput.value = ''; amountInput.placeholder='Loading dues…'; amountInput.disabled=true;
                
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
                    amountInput.value=opBalance>0?opBalance.toFixed(2):'';amountInput.disabled=false;amountInput.placeholder='0.00';
                    if(opBalance <= 0) alert("This patient currently has no pending dues.");
                } catch(e) { 
                    if (!isCurrent()) return;
                    console.error("Error fetching balance", e); 
                    amountInput.value='';amountInput.disabled=false;amountInput.placeholder='0.00';
                }
            }
        };

        // --- PREMIUM CANVAS GENERATION ---
        window.generateUPIQR = async function(persist = true) {
            const uid=auth.currentUser?.uid, editor=document.getElementById('qrEditor');
            if(!uid||!editor.open)return;
            if(document.getElementById('qrAmount').disabled)return alert('Please wait for pending dues.');
            const amount=Number(document.getElementById('qrAmount').value);
            const upiId=document.getElementById('qrUpiId').value.trim(),payeeName=document.getElementById('qrPayeeName').value.trim();
            const narration=document.getElementById('qrNarration').value.trim()||'Clinic Payment';
            const patientName=document.getElementById('qrPatientSearch').value.trim()||'Valued Patient';
            const mobile=document.getElementById('qrMobile').value.trim();
            if(!Number.isFinite(amount)||amount<=0||Math.abs(amount*100-Math.round(amount*100))>0.00001||!/^[^\s@]+@[^\s@]+$/.test(upiId)||!payeeName)return alert('Enter a valid amount, UPI ID and payee name.');
            const version=++generationVersion,draft=editingRequest;
            const active=()=>generationVersion===version&&auth.currentUser?.uid===uid&&editor.open;
            generatedRequest=null;setExports(false);
            document.getElementById('qrActionButtons').style.display='none';
            document.getElementById('qrGenerate').disabled=true;
            document.getElementById('compositeCanvas').style.display='none';
            document.getElementById('preview-placeholder').style.display='';
            // Generate UPI String
            const upiString = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(payeeName)}&am=${amount}&cu=INR&tn=${encodeURIComponent(narration)}`;

            const cvs=document.createElement('canvas');cvs.width=500;cvs.height=720;
            const ctx = cvs.getContext('2d');
            if(!ctx){document.getElementById('qrGenerate').disabled=false;return alert('Unable to generate the payment image.');}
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

                if(!active())return;
                generatedRequest={id:draft?.id||crypto.randomUUID(),date:draft?.date||normalizeDateKey(new Date()),createdAt:draft?.createdAt||Date.now(),amount,upi:upiId,payee:payeeName,patientName,mobile,narration};generatedOwner=uid;
                const display=document.getElementById('compositeCanvas');
                display.getContext('2d').clearRect(0,0,display.width,display.height);display.getContext('2d').drawImage(cvs,0,0);
                display.style.display='block';document.getElementById('preview-placeholder').style.display='none';
                document.getElementById('qrActionButtons').style.display='grid';setExports(true);
                if(persist){
                    try { persistQR(generatedRequest); editingRequest=generatedRequest; window.renderSavedQR(true); }
                    catch(error){alert('QR generated, but could not save on this device: '+error.message+'. Use Save QR to retry.');}
                }
            }catch(err){if(active()){console.error(err);alert('Failed to generate QR. Please retry.');}}
            finally{if(version===generationVersion)document.getElementById('qrGenerate').disabled=false;}
        };
        // 5. Download Handlers
        window.downloadQR = async function(format) {
            if(!validGenerated())return;
            const cvs = document.getElementById('compositeCanvas');
            const jpg=cvs.toDataURL('image/jpeg',1.0);
            const patientName=(generatedRequest.patientName||'Patient').replace(/[^\p{L}\p{N}_-]+/gu,'_');
            const fileName = `COREBIQ_Payment_Request_${patientName}`;

            if (format === 'jpeg') {
                const link = document.createElement('a');
                link.download = `${fileName}.jpg`;
                link.href = jpg;
                link.click();
            } else if (format === 'pdf') {
                try { await loadPDF(); } catch (e) { alert('PDF library unavailable. Please retry.'); return; }
                const { jsPDF } = window.jspdf;
                const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
                const imgData = jpg;
                doc.addImage(imgData, 'JPEG', 12, 14.58, 186, 267.84);
                doc.save(`${fileName}.pdf`);
            }
        };

        // 6. Share to WhatsApp
        window.shareToWhatsApp = async function() {
            if(!validGenerated())return;
            const cvs = document.getElementById('compositeCanvas');
            const request=generatedRequest;const {mobile,amount,upi:upiId}=request;
            
            const displayAmount = window.formatCorebiqCurrency
                ? window.formatCorebiqCurrency(amount)
                : `₹${amount}`;
            const message = `Hello, please find your clinic payment request for ${displayAmount}. You can scan the attached QR code or pay directly using UPI ID: ${upiId}.`;

            if (navigator.canShare) {
                cvs.toBlob(async (blob) => {
                    if(!blob||!validGenerated()||generatedRequest!==request)return;const file = new File([blob], "CM_Payment_Request.jpg", { type: "image/jpeg" });
                    if (navigator.canShare({ files: [file] })) {
                        try {
                            await navigator.share({
                                files: [file],
                                title: 'CM Payment Request',
                                text: message
                            });
                            return; 
                        } catch (err) {
                            if(err.name!=='AbortError')fallbackWA(mobile,message);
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
                const digits=String(mobile||'').replace(/\D/g,'');const recipient=digits.length===10?'91'+digits:digits.length>=11&&digits.length<=15?digits:'';const waUrl='https://wa.me/'+recipient+'?text='+encodeURIComponent(message);
                window.open(waUrl, '_blank');
            }, 1000);
        }

        let generatedRequest=null,generatedOwner=null,editingRequest=null,generationVersion=0,page=0;
        const el=id=>document.getElementById(id);
        const validGenerated=()=>!!generatedRequest&&generatedOwner===auth.currentUser?.uid;
        function setExports(on){document.querySelectorAll('#view-qr .qr-hero-actions button,#upi-qr-module .qr-hero-actions button').forEach(b=>b.disabled=!on);if(el('qrPDF'))el('qrPDF').disabled=!on;}
        const qrKey=()=>{if(!auth.currentUser?.uid)throw Error('Sign in first');return 'stracare:qr:'+db.app.options.projectId+':'+auth.currentUser.uid;};
        const readSaved=()=>{const data=JSON.parse(localStorage.getItem(qrKey())||'[]');if(!Array.isArray(data)||data.some(r=>!r||typeof r.id!=='string'))throw Error('Saved QR data has an invalid format');return data;};
        const writeSaved=records=>localStorage.setItem(qrKey(),JSON.stringify(records));
        function persistQR(request){if(!validGenerated()||request!==generatedRequest)throw Error('Sign in again to save this QR');const records=readSaved(),index=records.findIndex(r=>r.id===request.id);if(index<0)records.unshift(request);else records[index]=request;writeSaved(records);}
        function node(tag,cls,text){const n=document.createElement(tag);n.className=cls||'';if(text!==undefined)n.textContent=text;return n;}
        function action(label,icon,fn){const b=node('button','qr-icon');b.type='button';b.title=label;b.setAttribute('aria-label',label);b.append(node('span','material-symbols-rounded',icon));b.onclick=fn;return b;}
        window.resetQRList=()=>{el('qrSavedSearch').value='';el('qrSavedFilter').value='all';el('qrSavedSort').value='new';document.querySelector('#upi-qr-module .qr-more').open=false;window.renderSavedQR(true);};
        window.qrPage=delta=>{page+=delta;window.renderSavedQR();};
        window.renderSavedQR=(reset=false)=>{
            const list=el('qrSavedList');if(!list)return;if(reset)page=0;list.replaceChildren();
            try{
                const search=el('qrSavedSearch').value.trim().toLowerCase(),filter=el('qrSavedFilter').value,sort=el('qrSavedSort').value;
                const today=normalizeDateKey(new Date()),start=new Date();start.setDate(start.getDate()-6);
                const all=readSaved(),records=all.filter(r=>(filter==='all'||(filter==='today'?r.date===today:r.date>=normalizeDateKey(start)&&r.date<=today))&&[r.patientName,r.mobile,r.payee,r.upi,r.amount,r.date,r.narration].join(' ').toLowerCase().includes(search));
                const recent=(a,b)=>String(b.date||'').localeCompare(String(a.date||''))||(Number(b.createdAt)||0)-(Number(a.createdAt)||0);
                records.sort((a,b)=>sort==='old'?-recent(a,b):sort==='name'?String(a.patientName||a.payee||'').localeCompare(String(b.patientName||b.payee||''))||recent(a,b):sort==='high'?Number(b.amount)-Number(a.amount)||recent(a,b):sort==='low'?Number(a.amount)-Number(b.amount)||recent(a,b):recent(a,b));
                const pages=Math.max(1,Math.ceil(records.length/10));page=Math.max(0,Math.min(page,pages-1));
                el('qrCount').textContent=records.length+' / '+all.length;el('qrPages').hidden=records.length<=10;el('qrPageLabel').textContent='Page '+(page+1)+' of '+pages;
                const arrows=el('qrPages').querySelectorAll('button');arrows[0].disabled=page===0;arrows[1].disabled=page>=pages-1;
                if(!records.length)list.append(node('p','qr-note',all.length?'No matching requests.':'No saved requests. Select + Add.'));
                for(const r of records.slice(page*10,page*10+10)){
                    const row=node('article','qr-saved-row'),info=node('div','qr-record-info'),actions=node('div','qr-record-actions');
                    info.append(node('strong','qr-name',r.patientName||r.payee||'Payment request'),node('span','qr-note',[r.mobile,formatDisplayDate(r.date),r.upi].filter(Boolean).join(' · ')));
                    if(r.narration)info.append(node('span','qr-note',r.narration));
                    actions.append(action('View / edit QR','qr_code_2',()=>window.openQRForm(r)),action('Delete QR','delete',()=>{
                        if(!confirm('Delete this saved request from this device?'))return;
                        try{writeSaved(readSaved().filter(x=>x.id!==r.id));if(generatedRequest?.id===r.id){generatedRequest=null;setExports(false);}window.renderSavedQR();}catch(e){alert('Unable to delete request.');}
                    }));
                    row.classList.toggle('qr-selected',validGenerated()&&generatedRequest.id===r.id);
                    row.append(info,node('strong','qr-record-amount',Number(r.amount).toLocaleString('en-IN',{style:'currency',currency:'INR'})),actions);list.append(row);
                }
            }catch(e){list.append(node('p','qr-note','Saved requests unavailable. Sign in or check device storage.'));el('qrCount').textContent='';el('qrPages').hidden=true;}
        };
        function resetPreview(){++generationVersion;generatedRequest=null;setExports(false);el('qrGenerate').disabled=false;el('compositeCanvas').style.display='none';el('qrActionButtons').style.display='none';el('preview-placeholder').style.display='';}
        window.openQRForm=(record=null)=>{
            if(!auth.currentUser?.uid)return alert('Sign in first.');
            ++searchVersion;++balanceVersion;clearTimeout(searchTimer);window.qrPatientsCache=Object.create(null);el('qr-patients-datalist').replaceChildren();el('qrPatientSearch').setCustomValidity('');
            resetPreview();editingRequest=record;el('qrAmount').disabled=false;el('qrAmount').placeholder='0.00';
            el('qrPatientSearch').value=record?.patientName==='Valued Patient'?'':record?.patientName||'';el('qrMobile').value=record?.mobile||'';el('qrAmount').value=record?.amount??'';
            el('qrNarration').value=record?.narration||'Clinic Payment';el('qrUpiId').value=record?.upi||el('qrUpiId').defaultValue;el('qrPayeeName').value=record?.payee||el('qrPayeeName').defaultValue;
            el('qrDialogTitle').textContent=record?'Saved UPI QR':'New UPI QR';if(!el('qrEditor').open)el('qrEditor').showModal();if(record)window.generateUPIQR(false);
        };
        window.closeQRForm=()=>{if(el('qrEditor')?.open)el('qrEditor').close();};
        el('qrEditor').addEventListener('close',()=>{
            if(el('qrEditor').open)return;++searchVersion;++balanceVersion;++generationVersion;clearTimeout(searchTimer);
            let saved=false;try{saved=validGenerated()&&readSaved().some(r=>r.id===generatedRequest.id&&r.amount===generatedRequest.amount&&r.upi===generatedRequest.upi&&r.payee===generatedRequest.payee&&(r.patientName||'Valued Patient')===generatedRequest.patientName&&(r.mobile||'')===generatedRequest.mobile&&(r.narration||'Clinic Payment')===generatedRequest.narration);}catch{}
            if(!saved)generatedRequest=null;setExports(saved);editingRequest=null;window.renderSavedQR();
        });
        window.saveGeneratedQR=()=>{
            if(!validGenerated())return alert('Generate a QR first.');
            try{persistQR(generatedRequest);editingRequest=generatedRequest;page=0;window.closeQRForm();alert('QR request saved on this device.');}
            catch(e){alert('Unable to save QR request: '+e.message);}
        };
        el('qrEditor').addEventListener('input',event=>{if(event.target.matches('input'))resetPreview();});
        auth.onAuthStateChanged(()=>{if(generatedOwner!==auth.currentUser?.uid){generatedRequest=null;setExports(false);if(el('qrEditor')?.open)el('qrEditor').close();}window.renderSavedQR(true);});
        window.renderSavedQR();initQRModule();
