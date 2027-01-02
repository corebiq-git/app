'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const ROOT=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(ROOT,p),'utf8');
const exists=p=>fs.existsSync(path.join(ROOT,p));
function walk(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>{
  const p=path.join(dir,e.name);return e.isDirectory()?walk(p):[p];
});}
test('startup remains a full app, not a blank loading document',()=>{
 const s=read('index.html');
 for(const id of ['care-startup','app-container','main-content','header-container','bottomnav-container','view-dashboard'])
   assert.ok(s.includes('id="'+id+'"'),'Missing app section: '+id);
 for(const p of ['js/care-loader.js','js/index.js','css/corebiq.css','css/index.css','css/care-loader.css'])
   assert.ok(s.includes(p),'Missing app dependency: '+p);
 assert.equal((s.match(/id="care-startup"/g)||[]).length,1);
 assert.equal((s.match(/class="care-ecg-container"/g)||[]).length,1);
 assert.ok(!s.includes("care-refresh-app-icon")&&!s.includes("care-startup-refresh-loader"));
 assert.ok(s.includes("components/splash-screen.html"));
 const welcome=read("components/splash-screen.html");
 assert.ok(welcome.includes("Happy New Year")&&welcome.includes("SHYN PM")&&welcome.includes("DR. THEJASWI MK"));
 assert.ok(welcome.includes("data:image/webp;base64,"));
 assert.ok(read("components/sidebar.html").includes("assets/sidebar-brand.webp")&&s.includes("assets/app-icon.png"));
});
test('all local HTML assets exist',()=>{
 for(const name of ['index.html','login.html']){
  const refs=[...read(name).matchAll(/(?:src|href)="([^"]+)"/g)].map(m=>m[1]);
  for(const ref of refs){
   if(/^(https?:|mailto:|tel:|data:|#|\/\/)/i.test(ref))continue;
   const p=ref.split(/[?#]/)[0].replace(/^\.\//,'');
   assert.ok(exists(p),name+' missing '+ref);
  }
 }
});
test('offline files exist and app refresh clears the matching scoped cache',()=>{
 const sw=read('sw.js');
 assert.ok(sw.includes('const CACHE_PREFIX = '+String.fromCharCode(96)+'stracare:'+'$'+'{self.registration.scope}:'+String.fromCharCode(96)));
 const start=sw.indexOf('const CORE = [');
 assert.ok(start>=0);
 const core=sw.slice(start,sw.indexOf('];',start));
 const refs=[...core.matchAll(/"(\.\/[^"]*)"/g)].map(m=>m[1]);
 assert.ok(refs.length>35);
 for(const ref of refs)if(ref!=='./')assert.ok(exists(ref.slice(2).split('?')[0]),'Missing offline '+ref);
 assert.ok(refs.includes('./css/care-ui-standards.css'));
 assert.ok(read('js/index.js').includes("prefix='stracare:'+scope+':'"));
});
test('every registered module exists and unavailable services stay hidden',()=>{
 const routes=[...read('js/app-metadata.js').matchAll(/'(view-[^']+)':\s*'([^']+)'/g)];
 assert.ok(routes.length>=25);
 for(const route of routes)assert.ok(exists(route[2]),'Missing module: '+route[1]+' -> '+route[2]);
 const nav=read('components/sidebar.html');
 const code=read('js/index.js');
 for(const blocked of ['view-razorpay']){
   assert.ok(!nav.includes('data-target="'+blocked+'"'),'Unconfigured integration still in sidebar: '+blocked);
   assert.ok(!routes.some(m=>m[1]===blocked),'Unconfigured integration mapped: '+blocked);
   assert.ok(code.includes("'"+blocked+"'"),'Unconfigured navigation not guarded: '+blocked);
 }
 assert.ok(code.includes("if (targetId === 'view-calc')"),'Calculator special route must remain functional');
});
test('authentication and shared design tokens remain present',()=>{
 const html=read('login.html'),js=read('js/sign-in.js');
 for(const id of ['loginEmail','loginPassword','rememberMe','login-form','reset-form','resetEmail','access-panel','toggle-login-password'])
   assert.ok(html.includes('id="'+id+'"'),'Missing authentication control '+id);
 assert.match(html,/class="auth-methods"[^>]*hidden/);
 for(const name of ['signInWithEmailAndPassword','sendPasswordResetEmail','browserLocalPersistence','browserSessionPersistence','resolveCareAccess'])
   assert.ok(js.includes(name),'Missing authentication integration '+name);
 const core=read('css/corebiq.css'),ui=read('css/care-ui-standards.css'),auth=read('css/sign-in.css');
 assert.ok(core.includes('care-ui-standards.css'));
 for(const k of ['--care-ui-primary','--care-ui-success','--care-ui-radius','--care-ui-border'])assert.ok(ui.includes(k));
 for(const c of ['.auth-input','.auth-submit','.remember-option','.password-toggle','.welcome-brand','.sign-in-footer'])assert.ok(auth.includes(c));
 assert.ok(html.includes('class="welcome-brand"')&&html.includes('class="sign-in-footer"')&&html.includes('alt="Powered by CM"'),'Missing welcome branding');
 assert.ok(auth.length<15000,'Duplicated auth CSS has returned');
});
test('public bookings have bounded submission and stable database configuration',()=>{
 const booking=read('modules/crm/public-booking/public-booking.js');
 assert.match(booking,/createPublicBooking',\s*\{\s*timeout:\s*25000\s*\}/);
 assert.match(booking,/getPublicBranches',\s*\{\s*timeout:\s*15000\s*\}/);
 assert.ok(booking.includes('finally'));
 assert.equal(JSON.parse(read('firebase.json')).firestore[0].database,'cmdb-p0001-stracare');
 assert.ok(read('js/firebase-config.js').includes('getFirestore(app, "cmdb-p0001-stracare")'));
});
test('client-side JavaScript parses throughout all app modules',()=>{
 const candidates=[...walk(path.join(ROOT,'js')),...walk(path.join(ROOT,'modules')),path.join(ROOT,'sw.js')]
   .filter(p=>/\.(?:js|mjs|cjs)$/.test(p));
 assert.ok(candidates.length>=40);
 for(const p of candidates){
  try{execFileSync(process.execPath,['--check',p],{stdio:'pipe',timeout:10000});}
  catch(e){assert.fail(path.relative(ROOT,p)+': '+String(e.stderr||e.message).slice(0,1200));}
 }
});


test('appointment billing linkage preserves atomic writes and avoids duplicate ledger reads',()=>{
 const appointments=read('modules/crm/appointments/appointments.js');
 const transactions=read('modules/accounts/transaction/transaction.js');
 const ledger=read('js/ledger-master-service.js');
 const reads=read('js/firebase-reads.js');
 assert.ok(appointments.includes("linkedAptId:aptId"),'automatic billing must retain appointment references');
 assert.ok(appointments.includes("autoSaleTransactionId")&&appointments.includes("autoReceiptTransactionId"),
   'appointment billing slots must retain stable document IDs');
 assert.ok(appointments.includes("await runTransaction(db,async tx=>"),'linked billing requires atomic Firestore writes');
 assert.ok(appointments.includes("if(saleCount>1||receiptCount>1)"),'duplicate linked transaction detection missing');
 assert.ok(transactions.includes("if (stored.linkedPayrollId || stored.linkedAptId)"),
   'direct transaction editing must reject linked accounting entries');
 assert.ok(ledger.includes("export async function ensureLedgerMaster"),'patient ledger verification missing');
 assert.ok(appointments.includes("const appointmentMasterId = window.currentUser?.role==='admin'"),
   'do not repeat patient ledger reads after a verified masterId');
 assert.ok(!appointments.includes("tryLedgerMaster('patients',savedPatientId,pdata.name)"),
   'patient ledger link is read twice in appointment save');
 assert.ok(appointments.includes("const result=await syncAppointmentTransactions(aptId,payload);"),
   'linked transaction sync must finish before invalidation');
 assert.ok(!appointments.includes("finally{window.dispatchEvent(new Event('care:transactions-changed'))}"),
   'failed billing must not broadcast a successful write');
 assert.ok(transactions.includes("adminBranchesSnapshot ??= await readBranches(true)"),
   'transaction filters must reuse a branch directory snapshot');
 assert.ok(reads.includes('const DIRECTORY_TTL = 30000'),'missing short-lived branch directory caching');
 assert.ok(!/\bonSnapshot\s*\(/.test(appointments)&&!/\bonSnapshot\s*\(/.test(transactions),
   'unexpected continuous Firestore listeners in appointment/transaction modules');
});

test('CSV appointment import reports billing failures without false success',()=>{
 const appointments=read('modules/crm/appointments/appointments.js');
 const section=appointments.slice(appointments.indexOf('window.importAppointmentsCSV=async file=>'),appointments.indexOf('window.exportAppointmentsCSV='));
 assert.ok(section.includes("const linkedPayload={...payload,patientId,masterId,billingSyncStatus:'pending'}"),
   'CSV imported billing must retain verified patient and ledger master IDs');
 assert.ok(section.includes('ensureLedgerMaster(')&&section.includes('lookupPatientLedgerMaster('),
   'CSV billing must verify a patient ledger before posting linked transactions');
 assert.ok(section.includes('billingPending.push('),'billing failures must be reported');
 assert.ok(section.includes('Fully imported: '),'partially billed rows must not count as fully imported');
 assert.ok(section.includes('if(importedIds.length)'),'saved appointments must update the import result even if billing is pending');
 assert.ok(!section.includes('try{await window.syncTransactions(appointmentId,payload)}catch(tx){console.error(tx)}'),
   'silent CSV billing failures are prohibited');
});

test('attendance branch saves use day-scoped queries and permission-specific feedback',()=>{
 const source=read('modules/hr/attendance/attendance.js');
 const start=source.indexOf('async function getAttendanceForDate(date, branch)');
 assert.ok(start>0,'missing day-scoped attendance reader');
 const day=source.slice(start,source.indexOf('function canWriteAttendance(action)',start));
 assert.ok(day.includes("where('branch', '==', branch)")&&day.includes("where('date', '==', value)"),
   'attendance date read must use equality filters for the active branch');
 assert.ok(day.includes('legacyDateValues(dateKey, dateKey)'),'legacy attendance date formats must be checked for duplicate records');
 const save=source.slice(source.indexOf('window.saveAttendance = async function()'),source.indexOf('window.editAtt = function'));
 assert.ok(save.includes('getAttendanceForDate(date,branch)'),'attendance save must not scan the whole month');
 assert.ok(!save.includes('getAttendanceMonth('),'attendance save still scans full month');
 const dailyLog=source.slice(source.indexOf('window.loadAttendanceLog = async function()'),source.indexOf('window.filterAttTable = function'));
 assert.ok(dailyLog.includes("period === 'today'")&&dailyLog.includes("getAttendanceForDate(selectedAttendanceDate, isAdmin ? '' : currentUserBranch)"),
   'selected attendance calendar day must use a branch-scoped equality query, not month-wide reads');
 assert.ok(save.includes('canWriteAttendance(attendanceAction)'),'attendance save must verify Add/Edit permission');
 assert.ok(save.includes('attendanceSaveFailure(error)'),'attendance save must report specific backend failures');
 const bulk=source.slice(source.indexOf('window.submitBulkAttendance = async function()'),source.indexOf('window.submitBulkAttendance = async function()')+7800);
 assert.ok(bulk.includes('getAttendanceForDate(date, branch)'),'bulk attendance duplicate detection must read only the day');
 assert.ok(bulk.includes("!canWriteAttendance('add')")&&bulk.includes("!canWriteAttendance('edit')"),
   'bulk attendance must enforce both Add/Edit permission types');
 const rules=read('firebase/firestore.rules');
 assert.ok(rules.includes("modulePermission('view-attendance','add')"),
   'branch attendance creation must require explicit permission');
 assert.ok(rules.includes("modulePermission('view-attendance','edit')"),
   'branch attendance updates must require explicit permission');
 const html=read('modules/hr/attendance/attendance.html');
 assert.match(html, /id="repairAttendanceCounterBtn"[^>]*hidden/,
   'attendance ID repair must be hidden by default');
 assert.ok(source.includes("if (!isAdmin || window.currentUser?.role !== 'admin')"),
   'only an administrator may initialize attendance IDs');
 assert.ok(source.includes("initializeMissingDocumentIdCounter(db, 'daily_attendance')"),
   'admin repair must initialize only the attendance ID counter');
});


test('clinic critical modules stay connected and branch data reads remain scoped',()=>{
 const index=read('js/index.js');
 const calc=read('modules/tools/calc/calc.html');
 assert.ok(index.includes('modules/tools/calc/calc.html'),'Calculator iframe route missing');
 assert.ok(calc.includes('data-key="="')&&calc.includes('const calculate='),'Calculator arithmetic missing');
 const attendance=read('modules/hr/payroll/payroll.js'),rules=read('firebase/firestore.rules');
 assert.ok(attendance.includes("readEmployees(type,isAdmin,isAdmin?'':userBranch)"),'Payroll employees must be branch scoped');
 assert.ok(rules.includes("modulePermission('view-payroll','view')"),'Payroll branch staff read-only permissions missing');
 const data=read('modules/settings/backup/backup.js');
 assert.ok(data.includes('where("name", "==", window.currentUser.branch)'),'Branch master export must query own registered name');
 const ledger=read('js/ledger-view.js');
 assert.ok(ledger.includes("elements.from.value = '';")&&ledger.includes("elements.to.value = '';"),'Cash and bank ledger must load history without forcing migration');
 const appointments=read('modules/crm/appointments/appointments.js');
 assert.ok(appointments.includes('window.showTherapistWise=')&&appointments.includes('window.editAppointment=async id=>')&&appointments.includes('selectedAppointmentDate')&&appointments.includes('groupAppointmentRows(appointments)'),'Selected-date therapist grouping and edit controls missing');
 const transaction=read('modules/accounts/transaction/transaction.js');
 assert.ok(transaction.includes('window.showRecentTransactions = function()'),'Recent transaction history missing');
});
test('document exports have functioning QR and correct seal/signature assets',()=>{
 const invoice=read('modules/templates/template-invoice/template-invoice.js');
 assert.ok(invoice.includes('qr.toDataURL')&&invoice.includes('await invoiceQrPromise'),'Invoice UPI QR must be embedded before print');
 const qr=read('modules/accounts/qr/qr.js');
 assert.ok(qr.includes('const qrSources = [')&&qr.includes('cdnjs.cloudflare.com/ajax/libs/qrious/')&&qr.includes('cdn.jsdelivr.net/npm/qrious@')&&qr.includes('unpkg.com/qrious@')&&qr.includes('for (const src of qrSources)')&&qr.includes('QR library timed out'),'Payment QR must retry independent CDN sources');
 assert.ok(qr.includes('logo-client-display.png')&&qr.includes('name-client-display.png')&&qr.includes('catch(logoError)')&&qr.includes("ctx.fillText('STRA CARE',width/2,83)"),'Payment QR must continue with a text header when logos fail');
 for(const logo of ['logo-client-display.png','name-client-display.png'])assert.ok(exists('assets/'+logo),'Missing QR logo asset: '+logo);
 for(const section of ['template-report','template-letterhead']){
    const dir='modules/templates/'+section+'/';
    const javascript=read(dir+section+'.js');
    assert.ok(javascript.includes("new URL('../../../assets/sign-shyn.png', import.meta.url).href"),'Signature URL must resolve from module script: '+section);
    const css=read(dir+section+'.css');
    assert.ok(css.includes('--stamp-green: #254F79')&&css.includes('#007A59'),'Document seal colors must be healthcare blue/green: '+section);
 }
 const exportHelper=read('js/a4-word-export.js');
 assert.ok(exportHelper.includes('https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/')&&exportHelper.includes('https://cdn.jsdelivr.net/npm/html2pdf.js@0.10.1/'),'A4 export library fallbacks missing');
});

test('invoice layout has a single stylesheet and one header rule',()=>{
 const dir='modules/templates/template-invoice/';
 const html=read(dir+'template-invoice.html'), css=read(dir+'template-invoice.css');
 assert.ok(!/<style(?:\s|>)/i.test(html),'Invoice design belongs in its stylesheet');
 assert.equal((css.match(/#invoice-container \.invoice-header-accent\s*\{/g)||[]).length,1);
 assert.ok(css.includes('#61913C 0 3px,transparent 3px 7px,#164683 7px 10px'));
 assert.ok(css.includes('grid-template-columns:minmax(0,45fr) minmax(0,55fr)'));
 assert.ok(css.includes('text-align:center;'));
 assert.ok(read(dir+'template-invoice.js').includes('element.scrollWidth > element.clientWidth + 2'));
});
test('shared bottom navigation height and CSS cache versions stay synchronized',()=>{
 const shell=read('css/index.css'),loader=read('css/care-loader.css'),nav=read('components/bottomnav.html'),sw=read('sw.js');
 assert.ok(shell.includes('--care-bottom-nav-height:calc(73px'));
 assert.ok(loader.includes('var(--care-bottom-nav-height'));
 assert.ok(nav.includes('var(--care-bottom-nav-height'));
 assert.ok(sw.includes('"./components/bottomnav.html"'));
 for(const name of ['index.html','login.html']){
   const styles=[...read(name).matchAll(/href="(css\/[^"]+\.css\?[^"]+)"/g)].map(m=>m[1]);
   for(const style of styles)assert.ok(sw.includes('"./'+style+'"'),'Missing versioned offline style: '+style);
 }
});
test('receipt styles are isolated and touch zoom is enabled',()=>{
 const dir='modules/templates/template-receipt/';
 const css=read(dir+'template-receipt.css');
 assert.ok(read(dir+'template-receipt.html').includes('class="page receipt-template-page"'));
 assert.ok(!/^\s*(?:body|:root|\*)\s*\{/m.test(css));
 assert.ok(read('css/corebiq.css').includes('touch-action: pan-x pan-y pinch-zoom'));
});

test('New Year splash is session-only, expires after 72 hours and replaces legacy intros',()=>{
 const vm=require('node:vm');
 const index=read('index.html');
 const page=read('components/splash-screen.html');
 const gate=index.match(/<script>\s*\(function\(\)\{[\s\S]*?<\/script>/)[0].replace(/^<script>|<\/script>$/g,'');
 const start=Date.parse('2027-01-01T06:10:58+05:30'),end=Date.parse('2027-01-04T06:10:58+05:30');
 assert.equal(end-start,72*60*60*1000);
 function run(now,initial={},blocked=false){
   const map=new Map(Object.entries(initial)),redirects=[];
   const storage={getItem:key=>{if(blocked)throw Error('storage disabled');return map.get(key)||null},setItem:(key,value)=>{if(blocked)throw Error('storage disabled');map.set(key,value)}};
   vm.runInNewContext(gate,{Date:{now:()=>now,parse:Date.parse},location:{search:'?module=patients',hash:'#test',replace:value=>redirects.push(value)},sessionStorage:storage});
   return {redirects,map};
 }
 assert.deepEqual(run(start-1).redirects,[]);
 const first=run(start);
 assert.deepEqual(first.redirects,['./components/splash-screen.html']);
 assert.equal(first.map.get('care-new-year-2027-return'),'?module=patients#test');
 assert.deepEqual(run(start,Object.fromEntries(first.map)).redirects,['./components/splash-screen.html']);
 assert.deepEqual(run(start,{'care-new-year-2027-v2-seen':'1'}).redirects,[]);
 assert.deepEqual(run(end-1).redirects,['./components/splash-screen.html']);
 assert.deepEqual(run(end).redirects,[]);
 assert.deepEqual(run(start,{},true).redirects,[]);
 assert.ok(!index.includes('components/logo-reveal.html'));
 assert.ok(!read('components/logo-reveal.html').includes('<video'));
 assert.ok(!read('sw.js').includes('./components/logo-reveal.html'));
 const script=page.match(/<script>([\s\S]*?)<\/script>/)[1];
 function direct(now){
   const redirects=[],timers=[],classes=[],storage=new Map([['care-new-year-2027-return','?module=patients#test']]);
   const window={};
   vm.runInNewContext(script,{Date:{now:()=>now,parse:Date.parse},window,location:{replace:v=>redirects.push(v)},document:{documentElement:{classList:{add:v=>classes.push(v)}},addEventListener:()=>{}},sessionStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},setTimeout:(fn,ms)=>timers.push({fn,ms})});
   return {redirects,timers,classes,window};
 }
 const active=direct(start);
 assert.deepEqual(active.classes,['active']);
 assert.equal(active.timers.length,0);
 assert.deepEqual(active.redirects,[]);
 active.window.finishNewYearSplash();
 assert.deepEqual(active.redirects,['../index.html?module=patients#test']);
 assert.deepEqual(direct(end).redirects,['../index.html?module=patients#test']);
 assert.equal(direct(end-1).timers.length,0);
 assert.ok(page.includes("Let's Start")&&page.includes('fonts.googleapis.com/css2?family=Google+Sans'));
 assert.ok(!script.includes('setTimeout')&&!script.includes('visibilitychange'));
 assert.ok(read('sw.js').includes('./components/splash-screen.html'));
 assert.ok(read('sw.js').includes("url.pathname.endsWith('/assets/logo-video.mp4')"));
});


test('Gmail opens externally using browser authentication, not an iframe',()=>{
 const html=read('index.html');
 const section=html.slice(html.indexOf('id="view-email"'),html.indexOf('id="view-my-tasks"'));
 assert.ok(!section.includes('<iframe'));
 assert.match(section,/href="https:\/\/mail\.google\.com\/mail\/" target="_blank" rel="noopener noreferrer"/);
 assert.ok(html.includes('popup.opener = null'));
 assert.ok(html.includes("popup.location.replace(url)"));
 for(const file of ['components/sidebar.html','components/header.html'])assert.ok(read(file).includes("window.openCareEmail?.(); window.switchView('view-email', this)"));
});

test('accounting reports avoid unconditional full legacy downloads',()=>{
 const source=read('modules/accounts/voucher/accounting-book.js'),html=read('modules/accounts/voucher/voucher.html');
 assert.ok(html.includes('id="ab-verify-legacy"'));
 assert.ok(source.includes("kind==='unposted'||$('verify-legacy').checked"));
 assert.ok(source.includes("where('date','<=',to)")&&source.includes("where('date','>=',from)"));
 assert.ok(source.includes("where('branch','==',mapping.branch)")&&source.includes("where(documentId(),'in',ids)"));
 assert.ok(source.includes("Legacy completeness not checked")&&source.includes("Period movement only"));
});

test('updates do not maintain a permanent Firestore listener and duplicate patient balances are coalesced',()=>{
 const updates=read('modules/app-info/updates/updates.js'),ledger=read('modules/accounts/ledgers/ledgers.js');
 assert.ok(!updates.includes('onSnapshot(')&&updates.includes('getDocsFromServer(query(')&&updates.includes('await loadUpdates()'));
 assert.ok(ledger.includes('const pageReceivables = new Map()')&&ledger.includes('pageReceivables.get(balanceKey)'));
});

// Removed integration must not be shipped or registered.
require('node:test')('BIQ AI removed from application',()=>{for(const p of ['index.html','js/index.js','js/module-page.mjs','functions/index.js','modules/settings/users/users.js','sw.js','components/sidebar.html','js/app-metadata.js'])assert.ok(!/biq-ai/i.test(read(p)),p);assert.ok(!exists('assets/biq-ai-logo.svg'));});

test('central screen geometry distinguishes structural tiles from action buttons',()=>{
 const theme=read('css/care-theme.css');
 const layer=theme.slice(theme.indexOf('@layer care-button-shape'));
 assert.match(theme,/--radius-card:\s*8px/);
 assert.match(theme,/--care-action-radius:\s*999px/);
 assert.match(layer,/:where\([\s\S]*?button[\s\S]*?\)\s*\{\s*border-radius:\s*var\(--care-action-radius/);
 assert.match(layer,/:is\(\.dashboard-week-day,\.day-cell,\.dashboard-quick-tool,[\s\S]*?\)\s*\{\s*border-radius:\s*var\(--care-tile-radius\)/);
 assert.match(layer,/:is\(\.dashboard-count-icon,\.page-title-icon\)\s*\{\s*border-radius:\s*var\(--care-icon-radius\)/);
 assert.match(layer,/:is\(\.dashboard-activity-bar,\.care-flat-report\)\s*\{\s*border-radius:\s*var\(--care-row-radius\)/);
 assert.match(layer,/--care-tile-radius:\s*var\(--radius-card\)/);
 assert.match(layer,/--care-row-radius:\s*0px/);
});

test('week navigation, more and expand utilities retain square corners independently of action pills',()=>{
 const theme=read('css/care-theme.css');
 const layer=theme.slice(theme.indexOf('@layer care-button-shape'));
 assert.match(layer,/:is\(\.dashboard-week-control,\.care-mobile-more,\.attendance-expand,\.apt-grid-expand,\.care-square-action\)\s*\{\s*border-radius:\s*var\(--care-tile-radius\)/);
 assert.match(layer,/\.care-mobile-more,\.attendance-expand,\.apt-grid-expand,\.care-square-action\)[\s\S]*?width:\s*36px\s*!important/);
});

test('shared screen geometry applies to all modules without changing action or print geometry',()=>{
 const theme=read('css/care-theme.css');
 const layer=theme.slice(theme.indexOf('@layer care-button-shape'));
 assert.match(layer,/@media screen/);
 for(const token of ['radius-button','radius-input','radius-sm','radius-md','radius-lg','care-ui-radius']){
   assert.ok(layer.includes('--'+token+': var(--radius-card) !important;'),token+' uses shared radius');
 }
 assert.match(layer,/--care-surface-radius:\s*var\(--radius-card\)/);
 assert.match(layer,/--care-field-radius:\s*var\(--radius-card\)/);
 assert.match(layer,/select,textarea,\.form-input,\.form-control/);
 assert.match(layer,/border-radius:\s*var\(--care-field-radius\) !important/);
 assert.match(layer,/border-radius:\s*var\(--care-surface-radius\) !important/);
 assert.match(layer,/\.nav-item,\.bottom-nav-item,\.bottom-nav-icon/);
 assert.match(layer,/\.contact-action,\.contacts-tab,\.cal-nav-btn,\.voucher-tabs button/);
 assert.match(layer,/\[data-care-shape="pill"\][\s\S]*?border-radius:\s*var\(--care-action-radius\)/);
});


test('partial attendance saves only changed, nonblank and permitted marks',()=>{
 const source=read('modules/hr/attendance/attendance.js');
 const markExpression=source.match(/const changedMark=(.*);/)[1];
 const changedMark=require('node:vm').runInNewContext(markExpression);
 const rows=Array.from({length:39},(_,index)=>({disabled:false,value:index===38?'':index===2?'Half-Day':'Present',dataset:{original:''}}));
 assert.equal(rows.filter(changedMark).length,38);
 assert.equal(changedMark({disabled:true,value:'Present',dataset:{original:''}}),false);
 assert.equal(changedMark({disabled:false,value:'Present',dataset:{original:'Present'}}),false);
 assert.equal(changedMark({disabled:false,value:'Half-Day',dataset:{original:'Present'}}),true);
 assert.ok(source.includes("ba('submitBulkAttendanceBtn').disabled=busy||!dirty();"));
 assert.ok(source.includes('if(!changedMark(select))return false;'));
 assert.ok(source.includes('unmarked and will remain unchanged.'));
});
test('expanded appointment edit closes the native dialog and opens the actual editor',()=>{
 const source=read('modules/crm/appointments/appointments.js');
 const details=source.slice(source.indexOf("content.querySelectorAll('.apt-grid-expand')"),source.indexOf('// Mobile saved appointments'));
 assert.ok(details.includes("()=>window.editAppointment(id)"));
 assert.ok(details.includes("action.addEventListener('click',()=>{dialog.close();handler();});"));
 assert.ok(!details.includes('cloneNode'));
 const editor=source.slice(source.indexOf('window.editAppointmentData=async'),source.indexOf('window.editAppointment=async id=>'));
 assert.ok(editor.indexOf("editor.classList.add('show')")<editor.indexOf('await window.loadTherapistsForApt'));
 assert.ok(editor.includes('form.inert=true;save.disabled=true'));
 assert.ok(editor.includes('form.inert=false;save.disabled=false'));
 assert.ok(editor.includes('if(!current())return;'));
});


test('saved attendance expand opens details with permission-gated Edit, not leave requests',()=>{
 const source=read('modules/hr/attendance/attendance.js');
 const leave=source.slice(source.indexOf('window.loadLeaveRequests = async function()'),source.indexOf('window.approveLeave = async function'));
 assert.ok(!leave.includes('attendance-expand'),'leave rows have no attendance expand control');
 const log=source.slice(source.indexOf('window.loadAttendanceLog = async function()'),source.indexOf('// --- 5. DYNAMIC FILTERING'));
 assert.ok(log.includes('class="attendance-expand"'));
 const start=log.indexOf("tr.querySelector('.attendance-expand').addEventListener('click', () => {");
 assert.ok(start>=0);
 const end=log.indexOf('tableBody.appendChild(tr);',start);
 const listener=log.slice(start,end).trim();
 const vm=require('node:vm');
 function node(tag){return {tag,children:[],append(...items){this.children.push(...items)},addEventListener(event,handler){if(event==='close')this.onclose=handler;else this[event]=handler},close(){this.closed=true;this.onclose?.()},showModal(){this.open=true},remove(){}}}
 for(const allowed of [true,false]){
   const expand=node('button'),body=node('body'),calls=[];
   vm.runInNewContext(listener,{
     tr:{querySelector:()=>expand},document:{createElement:node,body},
     data:{empName:'Demo Employee',empType:'Staff',branch:'Demo',status:'Present'},
     formattedDate:'01-01-2027',docId:'ATT-0001',canEditSavedAttendance:()=>allowed,
     window:{editAtt:id=>calls.push(id)}
   });
   expand.click();
   const dialog=body.children[0];
   assert.equal(dialog.open,true);
   const footer=dialog.children.at(-1);
   assert.equal(footer.children.length,allowed?2:1);
   if(allowed){footer.children[1].click();assert.equal(dialog.closed,true);assert.deepEqual(calls,['ATT-0001']);}
 }
 const permissionCheck=source.slice(source.indexOf('function canEditSavedAttendance(data)'),source.indexOf('function escapeAttendanceText'));
 assert.ok(permissionCheck.includes("canWriteAttendance('edit')")&&permissionCheck.includes('canManageAttendanceRecord(data)')&&permissionCheck.includes('!isAttendanceSunday(date)')&&permissionCheck.includes('date<=todayString'));
});
