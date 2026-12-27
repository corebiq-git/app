import { compareRecordIdsDescending } from '../../../js/module-page.mjs';
import { formatDisplayDate } from '../../../js/date-utils.js';
import { forEachQueryPage, getDocsPaged, readBranches, readEmployees, sharedRead, resolveRegisteredBranchId } from '../../../js/firebase-reads.js';
import {tryLedgerMaster} from '../../../js/ledger-master-service.js';
function independentAppointmentDue(item) {
  if (['cancelled','canceled'].includes(String(item.status || '').trim().toLowerCase())) return 0;
  const fee = Number(item.fee ?? item.totalFee ?? 0);
  const advance = Number(item.advance ?? 0);
  if (!Number.isFinite(fee) || !Number.isFinite(advance)) throw new Error('Invalid appointment financial data');
  return fee - advance;
}
import { indianMobileDigits } from '../../../js/indian-phone.mjs';
import { normalizePatientName, patientBranchFilters } from '../../../js/patient-search.mjs';
import { auth, db } from '../../../js/firebase-config.js';
import { advanceDocumentIdCounter, reserveNextDocumentIds } from '../../../js/document-ids.js';
import { chunkValues, legacyDateValues, normalizeDateKey, normalizeMobileKey } from '../../../js/date-utils.js';
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-auth.js";
import { collection, query, where, limit, getDocs, getAggregateFromServer, sum, count, updateDoc, doc, deleteDoc, getDoc, runTransaction, serverTimestamp, setDoc, orderBy, documentId, startAfter } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js";

window.appointmentsDataCache={}; window.allBranchesString='';
let clientSearchTimer;
let clientSearchVersion=0;
let clientDueVersion=0;
const clientSearchCache=new Map();
let allAppointments=[]; let sortMode='dateDesc'; let appointmentCursor=null; let appointmentHasMore=false; let appointmentDateSources=[]; let appointmentTherapistNames=new Set();let appointmentTherapistList=[];let appointmentTherapistLoadVersion=0;
const appointmentsRequestCache=new Map();
let appointmentsLoadVersion=0;

const esc=v=>String(v??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[m]));
const money=v=>(parseFloat(v)||0).toFixed(2);
const displayMoney=v=>window.formatCorebiqCurrency?window.formatCorebiqCurrency(v):`₹${money(v)}`;
const formatTime12Hour=value=>{
  const match=String(value||'').trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i);
  if(!match)return value||'';
  let hours=Number(match[1]);
  const minutes=match[2],meridiem=match[3]?.toUpperCase();
  if(meridiem)return hours>=1&&hours<=12?`${String(hours).padStart(2,'0')}:${minutes} ${meridiem}`:value;
  if(hours>23)return value;
  const period=hours>=12?'PM':'AM';
  hours=hours%12||12;
  return `${String(hours).padStart(2,'0')}:${minutes} ${period}`;
};
function balanceDisplay(v){
  const n=Number(v)||0;
  if(Math.abs(n)<0.005) return {text:'No Due',cls:'no-due'};
  if(n<0) return {text:`Excess ${displayMoney(Math.abs(n))}`,cls:'excess'};
  return {text:`Due ${displayMoney(n)}`,cls:'due'};
}
function paymentStatusDisplay(v){
  const n=Number(v)||0;
  if(Math.abs(n)<0.005) return {text:'Paid',cls:'payment-paid',detail:''};
  if(n<0) return {text:'Excess',cls:'payment-excess',detail:displayMoney(Math.abs(n))};
  return {text:'Not Paid',cls:'payment-not-paid',detail:`Due ${displayMoney(n)}`};
}
const todayISO=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const currentIndiaTime=()=>new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date());
const setAppointmentDateBounds=()=>{
  const today=todayISO();
  for(const id of ['aptDate','aptRescheduleDate']){
    const input=document.getElementById(id);
    if(input) input.min=today;
  }
};
document.getElementById('filterDateFrom').value=todayISO();
document.getElementById('filterDateTo').value=todayISO();
let selectedAppointmentDate=todayISO();
setAppointmentDateBounds();
function appointmentDateFromKey(dateKey){
  const [year,month,day]=dateKey.split('-').map(Number);
  return new Date(year,month-1,day);
}
function renderAppointmentWeek(){
  const selectedDate=appointmentDateFromKey(selectedAppointmentDate);
  const weekStart=new Date(selectedDate);
  weekStart.setDate(weekStart.getDate()-((weekStart.getDay()+6)%7));
  const weekEnd=new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate()+6);
  const label=document.getElementById('appointmentWeekLabel');
  const days=document.getElementById('appointmentWeekDays');
  if(!label||!days)return;
  label.textContent = `${formatDisplayDate(weekStart)} – ${formatDisplayDate(weekEnd)}`;
  days.replaceChildren();
  for(let index=0;index<7;index++){
    const date=new Date(weekStart);
    date.setDate(weekStart.getDate()+index);
    const dateKey=`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
    const button=document.createElement('button');
    button.type='button';
    button.className='dashboard-week-day';
    if(dateKey===todayISO())button.classList.add('dashboard-week-day-today');
    button.setAttribute('aria-pressed',String(dateKey===selectedAppointmentDate));
    button.setAttribute('aria-label',date.toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'long',year:'numeric'}));
    const dayName=document.createElement('span');
    dayName.className='dashboard-week-day-name';
    dayName.textContent=date.toLocaleDateString('en-IN',{weekday:'short'});
    const dayNumber=document.createElement('span');
    dayNumber.className='dashboard-week-day-number';
    dayNumber.textContent=String(date.getDate()).padStart(2,'0');
    const year=document.createElement('span');
    year.className='dashboard-week-day-year';
    year.textContent=`'${String(date.getFullYear()).slice(-2)}`;
    button.append(dayName,dayNumber,year);
    button.addEventListener('click',()=>{
      selectedAppointmentDate=dateKey;
      document.getElementById('filterDateFrom').value=dateKey;
      document.getElementById('filterDateTo').value=dateKey;
      renderAppointmentWeek();
      window.loadAppointments();
    });
    days.appendChild(button);
  }
}
function shiftAppointmentWeek(days){
  const date=appointmentDateFromKey(selectedAppointmentDate);
  date.setDate(date.getDate()+days);
  selectedAppointmentDate=`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
  document.getElementById('filterDateFrom').value=selectedAppointmentDate;
  document.getElementById('filterDateTo').value=selectedAppointmentDate;
  renderAppointmentWeek();
  window.loadAppointments();
}
document.getElementById('appointmentPreviousWeek').addEventListener('click',()=>shiftAppointmentWeek(-7));
document.getElementById('appointmentNextWeek').addEventListener('click',()=>shiftAppointmentWeek(7));
document.getElementById('appointmentCurrentWeek').addEventListener('click',()=>{
  selectedAppointmentDate=todayISO();
  document.getElementById('filterDateFrom').value=selectedAppointmentDate;
  document.getElementById('filterDateTo').value=selectedAppointmentDate;
  renderAppointmentWeek();
  window.loadAppointments();
});
renderAppointmentWeek();
window.appointmentDateFilterChanged=()=>{
  const from=document.getElementById('filterDateFrom').value;
  if(from)selectedAppointmentDate=from;
  renderAppointmentWeek();
  return window.loadAppointments();
};
window.formatIndianDate = formatDisplayDate;
const attendanceDayInitial=dateStr=>{
  const match=String(dateStr||'').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if(!match)return'';
  const [,year,month,day]=match;
  const date=new Date(Number(year),Number(month)-1,Number(day));
  if(date.getFullYear()!==Number(year)||date.getMonth()!==Number(month)-1||date.getDate()!==Number(day))return'';
  return['S','M','T','W','T','F','S'][date.getDay()];
};
const appointmentTool = document.getElementById('moreTool');
const appointmentPopup = document.getElementById('appointmentActionsPopup');
const appointmentTrigger = appointmentTool.querySelector('.more-actions-btn');
const nativePopup = typeof appointmentPopup.showPopover === 'function';
if (nativePopup) appointmentPopup.setAttribute('popover','auto');
function syncAppointmentMenu(open) {
  appointmentTool.classList.toggle('open',open);
  appointmentTrigger.setAttribute('aria-expanded',String(open));
  if(!open) document.getElementById('bulkDateArea').style.display='none';
}
function closeTools() {
  if(nativePopup && appointmentPopup.matches(':popover-open')) appointmentPopup.hidePopover();
  syncAppointmentMenu(false);
}
window.closeAppointmentActions = closeTools;
const listForm=document.getElementById('appointmentListForm');
const listReport=document.getElementById('therapistWiseReport');
const listAnchor=document.createComment('appointment list home');
listReport.before(listAnchor);
window.openAppointmentListForm=()=>{
  closeTools();
  if(listForm.open)return;
  document.getElementById('appointmentListFormBody').append(listReport);
  try{listForm.showModal();}catch(error){listAnchor.after(listReport);throw error;}
};
window.closeAppointmentListForm=()=>{if(listForm.open)listForm.close();};
listForm.addEventListener('close',()=>{listAnchor.after(listReport);if(appointmentViewActive())appointmentTrigger.focus();});
listForm.addEventListener('click',event=>{
  if(event.target.closest('.act.edit,.act.inv')){listForm.close();listAnchor.after(listReport);}
},true);

function positionAppointmentMenu() {
  const rect=appointmentTrigger.getBoundingClientRect(), vv=window.visualViewport;
  const left=vv?.offsetLeft||0, top=vv?.offsetTop||0, width=vv?.width||innerWidth, height=vv?.height||innerHeight;
  const footer=document.querySelector('#bottomnav-container .bottom-nav');
  const footerRect=footer?.getBoundingClientRect();
  const header=document.querySelector('.dashboard-header')?.getBoundingClientRect();
  const minTop=Math.max(top+8,header?.bottom||0)+4;
  const maxBottom=Math.min(top+height-8,footerRect?.height?footerRect.top-8:top+height-8);
  const menuWidth=Math.min(290,width-24), gap=6;
  const roomBelow=maxBottom-rect.bottom-gap,roomAbove=rect.top-minTop-gap;
  const useBelow=roomBelow>=Math.min(320,appointmentPopup.scrollHeight)||roomBelow>=roomAbove;
  const available=Math.max(120,useBelow?roomBelow:roomAbove);
  const menuHeight=Math.min(appointmentPopup.scrollHeight,available,480,Math.max(120,maxBottom-minTop));
  Object.assign(appointmentPopup.style,{
    width:menuWidth+'px',maxHeight:menuHeight+'px',
    left:Math.max(left+12,Math.min(rect.right-menuWidth,left+width-menuWidth-12))+'px',
    top:Math.max(minTop,Math.min(useBelow?rect.bottom+gap:rect.top-gap-menuHeight,maxBottom-menuHeight))+'px',
    right:'auto',bottom:'auto',margin:'0'
  });
}
window.toggleAppointmentActions=()=>{
  if(appointmentTool.classList.contains('open')){closeTools();return;}
  syncAppointmentMenu(true);
  if(nativePopup) appointmentPopup.showPopover();
  appointmentPopup.scrollTop=0;
  positionAppointmentMenu();
};
appointmentPopup.addEventListener('toggle',()=>{
  if(nativePopup&&!appointmentPopup.matches(':popover-open'))syncAppointmentMenu(false);
});
appointmentPopup.addEventListener('click',event=>{
  const button=event.target.closest('button');
  if(button&&!button.hasAttribute('data-keep-open'))closeTools();
});
const appointmentViewActive=()=>document.getElementById('appointment-module')?.closest('.view-section')?.classList.contains('active');
document.addEventListener('click',event=>{if(appointmentTool.classList.contains('open')&&!appointmentTool.contains(event.target))closeTools();});
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&appointmentTool.classList.contains('open')){closeTools();if(appointmentViewActive())appointmentTrigger.focus();}});
document.addEventListener('scroll',event=>{if(appointmentTool.classList.contains('open')&&!appointmentPopup.contains(event.target))closeTools();},{capture:true,passive:true});
window.addEventListener('resize',()=>{if(appointmentViewActive()){closeTools();window.updateSelectionBar?.();}});
window.visualViewport?.addEventListener('resize',()=>{if(appointmentViewActive())closeTools();});
window.closeModal=id=>document.getElementById(id)?.classList.remove('show');

onAuthStateChanged(auth,user=>{
  if(!user){
    appointmentsLoadVersion++;
    invalidateAppointmentsRequestCache();
    clearClientSearch();
    allAppointments=[];
    window.appointmentsDataCache={};
    window.publicBookingRequestsCache={};
    window.dashboardPendingDuesRequested=false;
    const root=document.getElementById('appointment-module');
    if(root)root.hidden=true;
    return;
  }
  const root=document.getElementById('appointment-module');
  if(root)root.hidden=false;
  if (!window.currentUser || auth.currentUser?.uid !== user.uid) return;
  window.loadPublicBookingRequests()
    .catch(e=>{console.error('Unable to initialize public booking requests:',e);const list=document.getElementById('publicBookingList');if(list && auth.currentUser?.uid === user.uid)list.innerHTML='<div class="public-booking-empty" style="color:var(--danger)">Unable to load booking requests. Check Firestore permissions.</div>'});
  window.loadBranchesForApt(); window.loadTherapistsForApt();
  document.getElementById('todayLabel').textContent='Today: '+window.formatIndianDate(todayISO());
  window.resetAptForm();
  window.appointmentsLoadPromise=window.loadAppointments();
  window.appointmentsLoadPromise.then(()=>{
    if(window.dashboardPendingDuesRequested){
      window.dashboardPendingDuesRequested=false;
      window.showPendingDues();
    }
  });
});

function clearClientSearch(){
  clearTimeout(clientSearchTimer);
  clientSearchVersion++;
  clientDueVersion++;
  document.getElementById('aptClientResults')?.replaceChildren();
}
window.searchAppointmentClients=input=>{
  clearClientSearch();
  delete input.dataset.patientId;
  const term=input.value.trim();
  if(term.length<2)return;
  if(/^\d+$/.test(term)&&term.length!==10)return;
  const version=clientSearchVersion;
  clientSearchTimer=setTimeout(async()=>{
    const results=document.getElementById('aptClientResults');
    if(!results)return;
    results.textContent='Searching…';
    try{
      const user=window.currentUser;
      const scope=patientBranchFilters(user,where);
      const cacheKey=JSON.stringify([user.email,user.role,user.branch,term]);
      const cached=clientSearchCache.get(cacheKey);
      const patients=collection(db,'patients');
      const prefixQuery=(field,value,count)=>sharedRead(['appointment-patient-prefix',field,value,count],()=>getDocs(query(patients,...scope,
        where(field,'>=',value),where(field,'<=',value+'\uf8ff'),limit(count))));
      const normalized=normalizePatientName(term);
      const hasCachedResults=cached&&cached.expires>Date.now();
      const snapshots=hasCachedResults?[]:/^\d{10}$/.test(term)
        ? [await sharedRead(['appointment-patient-mobile',term,10],()=>getDocs(query(patients,...scope,where('mobile','==',term),limit(10))))]
        : [await prefixQuery('nameSearch',normalized,10)];
      const matches=hasCachedResults?cached.matches:new Map(snapshots.flatMap(snapshot=>snapshot.docs.map(item=>[item.id,item])));
      if(!hasCachedResults&&!/^\d+$/.test(term)&&matches.size<10){
        const variants=new Set([term,normalized.replace(/(^|\s)\S/g,x=>x.toUpperCase()),normalized,normalized.toUpperCase()]);
        for(const variant of variants){
          if(version!==clientSearchVersion||matches.size>=10)break;
          const legacy=await prefixQuery('name',variant,10);
          legacy.docs.forEach(item=>{if(matches.size<10)matches.set(item.id,item)});
        }
      }
      if(version!==clientSearchVersion||!input.isConnected||window.currentUser!==user)return;
      if(!hasCachedResults){
        if(clientSearchCache.size>=40)clientSearchCache.delete(clientSearchCache.keys().next().value);
        clientSearchCache.set(cacheKey,{matches,expires:Date.now()+30_000});
      }
      results.replaceChildren();
      if(!matches.size){results.textContent='No clients found.';return}
      for(const item of matches.values()){
        const client=item.data();
        const option=document.createElement('button');
        option.type='button';
        option.className='btn btn-outline';
        option.textContent=[client.name,client.mobile?'•••• '+String(client.mobile).slice(-4):'',client.branch].filter(Boolean).join(' · ');
        option.addEventListener('click',()=>applyAppointmentClient(item));
        results.append(option);
      }
    }catch(error){
      console.error('Client search failed:',error);
      if(version===clientSearchVersion)results.textContent='Client search unavailable. You can enter the details manually.';
    }
  },300);
};
window.loadBranchesForApt=async()=>{
  const a=document.getElementById('aptBranch'),f=document.getElementById('filterBranch');
  if(window.currentUser&&window.currentUser.role!=='admin'){const b=window.currentUser.branch;a.innerHTML=`<option value="${esc(b)}">${esc(b)}</option>`;f.innerHTML=`<option value="${esc(b)}">${esc(b)}</option>`;a.disabled=true;window.allBranchesString=b;return}
  try{const s=await readBranches();let l=[];s.forEach(d=>{if(d.data().name)l.push(d.data().name)});l.sort();window.allBranchesString=l.join(' | ');a.innerHTML='<option value="">Select Branch</option>'+l.map(x=>`<option>${esc(x)}</option>`).join('');f.innerHTML='<option value="">All Branches</option>'+l.map(x=>`<option>${esc(x)}</option>`).join('')}catch(e){console.error(e)}
};
window.loadTherapistsForApt=async(selectedBranch='')=>{
  const loadVersion=++appointmentTherapistLoadVersion;
  const therapistInput=document.getElementById('aptTherapist');if(!therapistInput)return;
  const profile=window.currentUser,admin=!profile||profile.role==='admin',branch=String(selectedBranch||(!admin?profile?.branch:'')||'');
  appointmentTherapistNames=new Set();
  appointmentTherapistList=[];
  if(!branch){renderAppointmentTherapistOptions();return;}
  renderAppointmentTherapistOptions('Loading therapists…');
  try{
    const s=await readEmployees('therapists',admin,branch);
    if(loadVersion!==appointmentTherapistLoadVersion)return;
    const names=[...new Set(s.docs.map(d=>String(d.data().name||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
    appointmentTherapistNames=new Set(names.map(name=>name.toLowerCase()));
    appointmentTherapistList=names;
    renderAppointmentTherapistOptions();
  }catch(e){if(loadVersion!==appointmentTherapistLoadVersion)return;console.error('Unable to load branch therapists:',e);renderAppointmentTherapistOptions('Therapist list could not be loaded. Please retry.')}
};
function renderAppointmentTherapistOptions(message=''){
  const results=document.getElementById('aptTherapistResults');
  if(!results)return;
  const search=String(document.getElementById('aptTherapistSearch')?.value||'').trim().toLocaleLowerCase();
  const matches=appointmentTherapistList.filter(name=>name.toLocaleLowerCase().includes(search));
  results.replaceChildren();
  if(message||!matches.length){
    const empty=document.createElement('div');empty.className='apt-therapist-empty';
    empty.textContent=message||(!appointmentTherapistList.length?'No therapists are available for this branch.':'No therapists match your search.');
    results.append(empty);return;
  }
  const selected=String(document.getElementById('aptTherapist')?.value||'').toLocaleLowerCase();
  for(const name of matches){
    const option=document.createElement('button');option.type='button';option.className='apt-therapist-option';option.setAttribute('role','option');option.setAttribute('aria-selected',String(name.toLocaleLowerCase()===selected));option.textContent=name;
    option.addEventListener('click',()=>{document.getElementById('aptTherapist').value=name;document.getElementById('aptTherapistDialog').close();document.getElementById('aptTherapist').focus()});
    results.append(option);
  }
}
const therapistPicker=document.getElementById('aptTherapistDialog');
const openTherapistPicker=()=>{
  if(!therapistPicker||therapistPicker.open)return;
  document.getElementById('aptTherapistSearch').value='';
  renderAppointmentTherapistOptions();
  therapistPicker.showModal();
  requestAnimationFrame(()=>document.getElementById('aptTherapistSearch').focus());
};
document.getElementById('openAptTherapistPicker')?.addEventListener('click',openTherapistPicker);
document.getElementById('aptTherapist')?.addEventListener('click',openTherapistPicker);
document.getElementById('aptTherapist')?.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();openTherapistPicker()}});
document.getElementById('closeAptTherapistPicker')?.addEventListener('click',()=>therapistPicker?.close());
document.getElementById('aptTherapistSearch')?.addEventListener('input',()=>renderAppointmentTherapistOptions());
therapistPicker?.addEventListener('click',event=>{if(event.target===therapistPicker)therapistPicker.close()});
document.getElementById('aptBranch')?.addEventListener('change', async event=>{
  const therapist=document.getElementById('aptTherapist');
  if(therapist) therapist.value='';
  await window.loadTherapistsForApt(event.target.value);
});
async function applyAppointmentClient(item){
  clearClientSearch();
  const version=clientDueVersion;
  const p=item.data();
  document.getElementById('aptPatientSearch').dataset.patientId=item.id;
  document.getElementById('aptPatientSearch').value=p.name||'';
  const ids=['aptName','aptMobile','aptAge','aptGender','aptLocation','aptPatientNotes'],keys=['name','mobile','age','gender','location','notes'];ids.forEach((id,i)=>document.getElementById(id).value=p[keys[i]]||'');
  document.getElementById('aptCategory').value=p.category||'Normal';if(p.branch&&!document.getElementById('aptBranch').disabled){document.getElementById('aptBranch').value=p.branch;await window.loadTherapistsForApt(p.branch);}
  const previousDues=document.getElementById('aptPrevDues');
  previousDues.value='0.00';
  window.calcBalance();
  try{
    if(!p.mobile||!p.branch)return;
    const current=document.getElementById('aptDocId').value;
    if(version!==clientDueVersion||!previousDues.isConnected)return;
    let due=0;
    const base=collection(db,'appointments'),scope=[where('mobile','==',p.mobile),where('branch','==',p.branch)];
    const allQuery=query(base,...scope);
    const cancelledQuery=query(base,...scope,where('statusKey','in',['cancelled','canceled']));
    const [all,cancelled,validFees,normalizedStatuses]=await Promise.all([
      getAggregateFromServer(allQuery,{records:count(),fees:sum('fee'),advances:sum('advance')}),
      getAggregateFromServer(cancelledQuery,{fees:sum('fee'),advances:sum('advance')}),
      getAggregateFromServer(query(base,...scope,where('fee','>=',0)),{records:count()}),
      getAggregateFromServer(query(base,...scope,where('statusKey','>=','')),{records:count()})
    ]);
    const totals=all.data(),voided=cancelled.data();
    if(totals.records===validFees.data().records&&totals.records===normalizedStatuses.data().records){
      due=(Number(totals.fees)||0)-(Number(totals.advances)||0)-(Number(voided.fees)||0)+(Number(voided.advances)||0);
      if(current){const existing=window.appointmentsDataCache[current];if(existing&&!['cancelled','canceled'].includes(String(existing.status||'').trim().toLowerCase()))due-=independentAppointmentDue(existing)}
    }else{
      await forEachQueryPage(base,scope,[],page=>{for(const record of page)if(record.id!==current)due+=independentAppointmentDue(record.data())});
    }
    if(version!==clientDueVersion||!previousDues.isConnected)return;
    previousDues.value=due.toFixed(2);
    window.calcBalance();
  }catch(error){console.error('Unable to load client dues:',error)}
}
window.calcBalance=()=>{
  const f=parseFloat(document.getElementById('aptFee').value)||0;
  const a=parseFloat(document.getElementById('aptAdvance').value)||0;
  document.getElementById('aptPaymentModeField').style.display=a>0?'':'none';
  const p=parseFloat(document.getElementById('aptPrevDues').value)||0;
  const n=f+p-a;
  const state=balanceDisplay(n);
  const input=document.getElementById('aptBalance');
  const label=document.getElementById('aptBalanceState');
  const previousInput=document.getElementById('aptPrevDues');
  const previousState=balanceDisplay(p);
  previousInput.classList.remove('due','excess','no-due');
  previousInput.classList.add(previousState.cls);
  input.classList.remove('due','excess','no-due');
  input.classList.add(state.cls);
  input.value=Math.abs(n)<0.005?'0.00':money(n);
  label.textContent=state.text;
  label.className=state.cls;
};
window.toggleReschedule=s=>{const c=document.getElementById('reschedule-container');c.style.display=s.value==='Rescheduled'?'block':'none';if(s.value!=='Rescheduled')document.getElementById('aptRescheduleDate').value=''};
window.openLocationMap=()=>{const l=document.getElementById('aptLocation').value;if(!l)return alert('Please enter an address or map link first.');window.open(l.startsWith('http')?l:'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(l),'_blank')};
window.getCurrentLocation=btn=>{if(!navigator.geolocation)return alert('Geolocation is not supported.');const old=btn.innerHTML;btn.innerHTML='<span class="material-symbols-rounded">sync</span>';navigator.geolocation.getCurrentPosition(p=>{document.getElementById('aptLocation').value=`https://www.google.com/maps?q=${p.coords.latitude},${p.coords.longitude}`;btn.innerHTML=old},()=>{alert('Unable to get location.');btn.innerHTML=old})};

window.resetAptForm=()=>{
  clearClientSearch();
  delete document.getElementById('aptPatientSearch').dataset.patientId;
  document.getElementById('add-appointment-form').reset();document.getElementById('aptDocId').value='';document.getElementById('aptPatientSearch').value='';
  document.getElementById('aptCategory').value='Normal';document.getElementById('aptStatus').value='Pending';document.getElementById('aptPaymentMode').value='Cash';
  document.getElementById('aptPrevDues').value='0.00';document.getElementById('aptBalance').value='0.00';document.getElementById('aptBalanceState').textContent='No Due';document.getElementById('aptBalanceState').className='no-due';document.getElementById('saveAptBtn').textContent='Save Appointment';document.getElementById('formTitle').textContent='New Appointment';
  setAppointmentDateBounds();document.getElementById('aptDate').value=todayISO();document.getElementById('aptRescheduleDate').value='';document.getElementById('reschedule-container').style.display='none';
  if(window.currentUser&&window.currentUser.role!=='admin')document.getElementById('aptBranch').value=window.currentUser.branch;
  void window.loadTherapistsForApt(document.getElementById('aptBranch').value);
  window.calcBalance();
};
let checkingAppointmentMasters = false;
window.openAppointmentForm=async()=>{
  if(checkingAppointmentMasters)return;
  checkingAppointmentMasters=true;
  closeTools();
  try {
    const profile=window.currentUser;
    if(!profile)return;
    const admin=profile.role==='admin';
    const branches=await readBranches();
    const available=branches.docs.some(d=>d.data().name && (admin||d.data().name===profile.branch));
    const therapists=available && !admin ? await readEmployees('therapists',false,profile.branch||'') : null;
    const missing=!available ? {name:'branch',view:'view-branches'} : !admin && !therapists.docs.some(d=>String(d.data().name||'').trim()) ? {name:'therapist',view:'view-therapist'} : null;
    if(missing){
      if(admin && window.careConfirm){
        const add=await window.careConfirm('No '+missing.name+' registered. Add one before creating an appointment.',{title:'Required master data',action:'Add '+missing.name});
        if(add)await window.switchView(missing.view,null);
      }else alert('No '+missing.name+' available for your account. Contact your administrator.');
      return;
    }
    await Promise.all([window.loadBranchesForApt(),window.loadTherapistsForApt()]);
    window.resetAptForm();
    document.getElementById('aptModal').classList.add('show');
    setTimeout(()=>document.getElementById('aptMobile').focus(),80);
  }catch(error){console.error(error);alert('Unable to load appointment master data. Please try again.');}
  finally{checkingAppointmentMasters=false;}
};
window.closeAppointmentForm=()=>{clearClientSearch();document.getElementById('aptModal').classList.remove('show')};

window.publicBookingRequestsCache={};
window.canReviewPublicBookingRequest=request=>
  Boolean(window.currentUser)&&(
    window.currentUser.role==='admin'
    || (Boolean(window.currentUser.branch)&&request?.branch===window.currentUser.branch)
  );
window.loadPublicBookingRequests=async()=>{
  const list=document.getElementById('publicBookingList');
  const requestUid=auth.currentUser?.uid;
  list.innerHTML='<div class="public-booking-empty">Loading public booking requests…</div>';
  try{
    if(!window.currentUser)throw new Error('Your account profile is not available.');
    const scope=patientBranchFilters(window.currentUser,where);
    const snapshot=await sharedRead(['appointment-public-bookings',window.currentUser.role,window.currentUser.branch||''],()=>getDocs(query(collection(db,'booking_requests'),...scope,where('status','==','pending'))));
    if(!requestUid||auth.currentUser?.uid!==requestUid)return;
    window.publicBookingRequestsCache=Object.fromEntries(snapshot.docs.map(item=>[item.id,item.data()]));
    window.renderPublicBookingRequests();
  }catch(error){
    if(!requestUid||auth.currentUser?.uid!==requestUid)return;
    console.error('Public booking request load failed:',error);
    document.getElementById('publicBookingCount').textContent='!';
    list.innerHTML='<div class="public-booking-empty" style="color:var(--danger)">Unable to load requests. Check deployed Firestore rules.</div>';
    throw error;
  }
};
window.renderPublicBookingRequests=()=>{
  const requests=Object.entries(window.publicBookingRequestsCache||{}).sort(([,a],[,b])=>
    `${a.date||''} ${a.time||''}`.localeCompare(`${b.date||''} ${b.time||''}`)
  );
  document.getElementById('publicBookingCount').textContent=String(requests.length);
  if(!requests.length){
    document.getElementById('publicBookingList').innerHTML='<div class="public-booking-empty">No pending public requests.</div>';
    return;
  }
  document.getElementById('publicBookingList').innerHTML=requests.map(([id,request])=>{
    const matchLabel='Client match checked during conversion';
      const time=formatTime12Hour(request.time);
    return `<article class="public-booking-request" data-record-id="${esc(id)}">
      <div class="public-booking-request-top">
        <div><div class="public-booking-request-name">${esc(request.name||'')}</div><div class="public-booking-request-meta">${esc(request.mobile||'')}<br>${esc(request.branch||'')} · ${window.formatIndianDate(request.date)} ${esc(time)}${request.notes?`<br>Message: ${esc(request.notes)}`:''}</div></div>
        <span class="patient-match">${matchLabel}</span>
      </div>
      <div class="public-booking-actions">
        <button class="btn primary" type="button" onclick="window.convertPublicBooking('${esc(id)}')"><span class="material-symbols-rounded" style="font-size:var(--font-size-17px)">event_available</span> Convert</button>
        <button class="btn" type="button" onclick="window.declinePublicBooking('${esc(id)}')"><span class="material-symbols-rounded" style="font-size:var(--font-size-17px)">close</span> Decline</button>
      </div>
    </article>`;
  }).join('');
};
window.convertPublicBooking=async requestId=>{
  const request=window.publicBookingRequestsCache?.[requestId];
  if(!request)return alert('This booking request is no longer pending. Refresh the request list.');
  if(!window.canReviewPublicBookingRequest(request))return alert('You can only approve public bookings for your assigned branch.');
  if(String(request.date||'')<todayISO()||(request.date===todayISO()&&String(request.time||'')<=currentIndiaTime()))return alert('This requested booking time has passed. Decline the request and ask the patient to submit a new date and time.');
  let verifiedBookingBranchId;
  try {
    verifiedBookingBranchId=await resolveRegisteredBranchId(request.branch);
    if(request.branchId && request.branchId!==verifiedBookingBranchId)throw new Error('Booking branch ID conflicts with registered branch. Contact an administrator.');
  }catch(error){return alert(error.message)}
  const patientQuery=query(
    collection(db,'patients'),
    where('mobile','==',request.mobile),
    where('branch','==',request.branch),
    limit(1)
  );
  const patientSnapshot=await getDocs(patientQuery);
  const existingPatient=patientSnapshot.docs[0]?.data()||null;
  const requestRef=doc(db,'booking_requests',requestId);
  let appointmentId;
  try{
    [appointmentId]=await reserveNextDocumentIds(db,'appointments','APT',1,window.currentUser?.role==='admin');
  }catch(error){
    console.error('Could not allocate appointment ID:',error);
    alert(error.message);
    return;
  }
  const appointmentRef=doc(db,'appointments',appointmentId);
  const appointment={
    id:appointmentId,
    mobile:request.mobile,
    name:existingPatient?.name||request.name,
    age:existingPatient?.age||'',
    gender:existingPatient?.gender||'',
    category:existingPatient?.category||'Normal',
    location:existingPatient?.location||'',
    patientNotes:existingPatient?.notes||'',
    branch:request.branch,
    branchId:verifiedBookingBranchId,
    date:request.date,
    time:request.time,
    previousDate:'',
    previousTime:'',
    duration:'',
    sessionsPerDay:'',
    therapist:'',
    status:'Pending',
    fee:0,
    advance:0,
    balance:0,
    prevDues:0,
    notes:request.notes?`Public booking message: ${request.notes}`:'',
    paymentMode:'Cash',
    paymentReference:'',
    paymentRemarks:'',
    publicBookingRequestId:requestId,
    createdAt:serverTimestamp(),
    updatedAt:serverTimestamp()
  };
  let newPatientId=null;
  if(!existingPatient){
    try{
      [newPatientId]=await reserveNextDocumentIds(db,'patients','PAT',1,window.currentUser?.role==='admin');
    }catch(error){
      console.error('Could not allocate patient ID:',error);
      alert(error.message);
      return;
    }
  }
  const patientRef=newPatientId?doc(db,'patients',newPatientId):null;
  const patientData=patientRef?{
    id:newPatientId,
    patientId:newPatientId,
    mobile:request.mobile,
    name:request.name,
    nameSearch:normalizePatientName(request.name),
    category:'Normal',
    branch:request.branch,
    branchId:verifiedBookingBranchId,
    location:'',
    notes:'',
    createdAt:serverTimestamp()
  }:null;
  try{
    await runTransaction(db,async transaction=>{
      const requestSnapshot=await transaction.get(requestRef);
      if(!requestSnapshot.exists()||requestSnapshot.data().status!=='pending'){
        throw new Error('This booking request has already been handled.');
      }
      transaction.set(appointmentRef,appointment);
      if(patientRef&&patientData)transaction.set(patientRef,patientData);
      transaction.update(requestRef,{
        status:'converted',
        appointmentId,
        patientMatch:existingPatient?'existing':'new',
        reviewedAt:serverTimestamp()
      });
    });
    invalidateAppointmentsRequestCache();
    delete window.publicBookingRequestsCache[requestId];
    await Promise.all([window.loadAppointments(),window.loadPublicBookingRequests()]);
    alert(`Booking converted to appointment.${existingPatient?' Existing patient record matched by mobile and branch.':' New patient record created.'}\nAppointment ID: ${appointmentId}`);
  }catch(error){
    console.error('Public booking conversion failed:',error);
    alert(`Could not convert booking request: ${error.message}`);
  }
};
window.declinePublicBooking=async requestId=>{
  const request=window.publicBookingRequestsCache?.[requestId];
  if(!request)return;
  if(!window.canReviewPublicBookingRequest(request))return alert('You can only decline public bookings for your assigned branch.');
  if(!await (window.careConfirm ?? window.confirm.bind(window))(`Decline the booking request from ${request.name||'this patient'}?`))return;
  try{
    await updateDoc(doc(db,'booking_requests',requestId),{status:'declined',reviewedAt:serverTimestamp()});
    delete window.publicBookingRequestsCache[requestId];
    window.renderPublicBookingRequests();
  }catch(error){
    console.error('Public booking decline failed:',error);
    alert('Could not decline this booking request. Check Firestore permissions.');
  }
};

window.loadAppointments=async(loadMore=false)=>{
  const requestVersion=++appointmentsLoadVersion;
  const requestUid=auth.currentUser?.uid;
  const report=document.getElementById('therapistWiseReportContent');
  if(!loadMore){allAppointments=[];appointmentCursor=null;appointmentHasMore=false;appointmentDateSources=[]}
  if(!loadMore)report.innerHTML='<div class="empty">Loading appointments...</div>';
  const moreButton=document.getElementById('loadMoreAppointments');if(moreButton)moreButton.disabled=true;
  try{
    if(!window.currentUser)throw new Error('Your account profile is not available. Please sign out and sign in again.');
    const branch=window.currentUser.role!=='admin'
      ?String(window.currentUser.branch||'')
      :document.getElementById('filterBranch').value;
    if(window.currentUser.role!=='admin'&&(!branch||branch==='Unknown')){
      throw new Error('Your account has no assigned branch. Ask an administrator to set your branch in Users.');
    }
    const from=document.getElementById('filterDateFrom').value;
    const to=document.getElementById('filterDateTo').value;
    if(!from&&!to){
      if(!loadMore){appointmentCursor=null;appointmentHasMore=false;allAppointments=[]}
      const constraints=[];if(branch)constraints.push(where('branch','==',branch));
      const pageQuery=query(collection(db,'appointments'),...constraints,orderBy(documentId(),'desc'),limit(100),...(loadMore&&appointmentCursor?[startAfter(appointmentCursor)]:[]));
      const pageSnapshot=await getDocs(pageQuery);
      if(requestVersion!==appointmentsLoadVersion||!requestUid||auth.currentUser?.uid!==requestUid)return;
      if(pageSnapshot.docs.length)appointmentCursor=pageSnapshot.docs[pageSnapshot.docs.length-1];
      appointmentHasMore=pageSnapshot.size===100;
      const pageRecords=pageSnapshot.docs.map(item=>{const data=item.data();return{id:item.id,data:{...data,date:normalizeDateKey(data.date)||data.date}}});
      allAppointments=deduplicateAppointments([...allAppointments,...pageRecords]);
    }else{
    if(!from||!to)throw new Error('Choose both appointment dates, or clear both dates.');
    const startDate=new Date(`${from}T00:00:00`),endDate=new Date(`${to}T00:00:00`);
    const rangeDays=Math.round((endDate-startDate)/86400000)+1;
    if(!Number.isFinite(rangeDays)||rangeDays<1||rangeDays>31)throw new Error('Choose an appointment date range of 31 days or less, then use Load more to browse results.');
    if(!loadMore){
      allAppointments=[];
      appointmentDateSources=[];
      const branchConstraint=branch?[where('branch','==',branch)]:[];
      appointmentDateSources.push({constraints:[...branchConstraint,where('date','>=',from),where('date','<=',to)],cursor:null,hasMore:true});
      for(const dateChunk of chunkValues(legacyDateValues(from,to)))
        appointmentDateSources.push({constraints:[...branchConstraint,where('date','in',dateChunk)],cursor:null,hasMore:true});
    }
    const base=collection(db,'appointments');
    const pages=await Promise.all(appointmentDateSources.map(async source=>{
      if(!source.hasMore)return {source,docs:[],hasMore:false};
      const pageQuery=query(base,...source.constraints,orderBy('date','desc'),orderBy(documentId(),'desc'),limit(50),...(source.cursor?[startAfter(source.cursor)]:[]));
      const snapshot=await getDocs(pageQuery);
      return {source,docs:snapshot.docs,hasMore:snapshot.size===50};
    }));
    if(requestVersion!==appointmentsLoadVersion||!requestUid||auth.currentUser?.uid!==requestUid)return;
    const pageRecords=[];
    pages.forEach(({source,docs,hasMore})=>{
      if(docs.length)source.cursor=docs[docs.length-1];
      source.hasMore=hasMore;
      docs.forEach(item=>{const data=item.data();pageRecords.push({id:item.id,data:{...data,date:normalizeDateKey(data.date)||data.date}})});
    });
    appointmentHasMore=appointmentDateSources.some(source=>source.hasMore);
    allAppointments=deduplicateAppointments([...allAppointments,...pageRecords]);
    }
    window.appointmentsDataCache={};
    allAppointments.forEach(item=>{window.appointmentsDataCache[item.id]=item.data});
    renderAppointments();
    if(from===todayISO()&&to===todayISO()){
      if(appointmentHasMore){['kpiCompleted','kpiPending'].forEach(id=>document.getElementById(id).textContent='—')}
      else updateKPIs(allAppointments);
    }else{
      try{
        const today=todayISO();
        const base=collection(db,'appointments'),scope=[where('date','in',[...new Set([today,...legacyDateValues(today,today)])]),...(branch?[where('branch','==',branch)]:[])];
        const [all,normalized,completed,pending]=await Promise.all([
          getAggregateFromServer(query(base,...scope),{records:count()}),
          getAggregateFromServer(query(base,...scope,where('statusKey','>=','')),{records:count()}),
          getAggregateFromServer(query(base,...scope,where('statusKey','==','completed')),{records:count()}),
          getAggregateFromServer(query(base,...scope,where('statusKey','==','pending')),{records:count()})
        ]);
        if(requestVersion===appointmentsLoadVersion&&requestUid&&auth.currentUser?.uid===requestUid){
          if(all.data().records===normalized.data().records){
            document.getElementById('kpiCompleted').textContent=Number(completed.data().records||0);
            document.getElementById('kpiPending').textContent=Number(pending.data().records||0);
          }else ['kpiCompleted','kpiPending'].forEach(id=>document.getElementById(id).textContent='Review required');
        }
      }catch(error){
        console.error('Unable to load today appointment totals:',error);
        if(requestVersion===appointmentsLoadVersion&&requestUid&&auth.currentUser?.uid===requestUid){
          ['kpiCompleted','kpiPending'].forEach(id=>document.getElementById(id).textContent='—');
        }
      }
    }
    const pageStatus=document.getElementById('appointmentPageStatus');if(pageStatus)pageStatus.textContent=appointmentHasMore?'Showing loaded appointments. Load more to continue; totals remain unavailable until all matching rows are loaded.':'All matching appointment rows are loaded.';
    return allAppointments;
  }catch(e){
    if(requestVersion!==appointmentsLoadVersion||!requestUid||auth.currentUser?.uid!==requestUid)return;
    console.error('Appointment load failed:',e);
    const detail=e?.code==='permission-denied'
      ?'Firestore denied this query. Confirm the deployed appointments rule allows this user branch and that the user profile branch exactly matches appointment.branch.'
      :e?.code==='failed-precondition'
        ?'A Firestore composite index is required. Deploy firestore.indexes.json, or open the full error in the browser console and use its index link. Wait for the index to finish building.'
        :e?.message||'An unexpected error occurred.';
    report.innerHTML=`<div class="empty" role="alert" style="color:var(--danger)">Unable to load appointments: ${esc(detail)}${e?.code?` <small>(${esc(e.code)})</small>`:''}</div>`;
  }finally{if(moreButton){moreButton.hidden=!appointmentHasMore;moreButton.disabled=false}}
};
document.getElementById('loadMoreAppointments')?.addEventListener('click',()=>window.loadAppointments(true));
function invalidateAppointmentsRequestCache(){appointmentsRequestCache.clear()}
function appointmentTimestamp(value){
  if(value&&typeof value.toMillis==='function')return value.toMillis();
  const parsed=value instanceof Date?value.getTime():Date.parse(value||'');
  return Number.isFinite(parsed)?parsed:0;
}
function deduplicateAppointments(records){
  const unique=new Map();
  records.forEach(record=>{
    const data=record.data;
    const identity=[data.branch,data.date,data.time,data.therapist,data.mobile]
      .map(value=>String(value||'').trim().toLowerCase());
    const key=identity.slice(0,3).every(Boolean)&&identity[4]
      ?identity.join('|')
      :record.id;
    const existing=unique.get(key);
    const isActive=String(data.status||'').toLowerCase()!=='cancelled';
    const existingIsActive=existing&&String(existing.data.status||'').toLowerCase()!=='cancelled';
    const timestamp=appointmentTimestamp(data.updatedAt)||appointmentTimestamp(data.createdAt);
    const existingTimestamp=existing
      ?appointmentTimestamp(existing.data.updatedAt)||appointmentTimestamp(existing.data.createdAt)
      :-1;
    if(!existing||(isActive&&!existingIsActive)||(isActive===existingIsActive&&timestamp>=existingTimestamp)){
      unique.set(key,record);
    }
  });
  return [...unique.values()];
}
async function createAppointmentIfMissing(appointment,{checkLegacyDuplicates=true,id:requestedId,allowCancelledIdReuse=true}={}){
  if(String(appointment.date||'')<todayISO())throw new Error('Previous-day appointments are not allowed. Choose today or a future date.');
  const [generatedId]=requestedId
    ?[requestedId]
    :await reserveNextDocumentIds(db,'appointments','APT',1,window.currentUser?.role==='admin');
  const id=requestedId||generatedId;
  const branchId=await resolveRegisteredBranchId(appointment.branch);
  if(appointment.branchId && appointment.branchId!==branchId)throw new Error('Appointment branch ID conflicts with registered branch.');
  const appointmentData={...appointment,branchId,statusKey:String(appointment.status||'').trim().toLowerCase(),id};
  if(checkLegacyDuplicates){
    const existingQuery=query(
      collection(db,'appointments'),
      where('branch','==',appointment.branch),
      where('date','==',appointment.date),
      where('time','==',appointment.time),
      where('therapist','==',appointment.therapist),
      where('mobile','==',appointment.mobile)
    );
    const matches=await getDocs(existingQuery);
    if(matches.docs.some(item=>{
      const existing=item.data();
      return existing.date===appointment.date
        && existing.time===appointment.time
        && existing.therapist===appointment.therapist
        && existing.mobile===appointment.mobile
        && String(existing.status||'').toLowerCase()!=='cancelled';
    })){
      throw new Error('An appointment already exists for this patient, therapist, branch, date, and time.');
    }
  }
  const appointmentRef=doc(db,'appointments',id);
  await runTransaction(db,async transaction=>{
    const existing=await transaction.get(appointmentRef);
    if(existing.exists()){
      if(!allowCancelledIdReuse) throw new Error('An appointment with this ID already exists.');
      if(String(existing.data().status||'').toLowerCase()!=='cancelled'){
        throw new Error('An appointment already exists for this patient, therapist, branch, date, and time.');
      }
      throw new Error('Appointment IDs are never reused, including cancelled appointments.');
    }
    if(requestedId&&!existing.exists()){
      const counterRef=doc(db,'id_counters','appointments');
      const counter=await transaction.get(counterRef);
      const serial=Number(String(id).match(/^APT-(\d{4,})$/)?.[1]);
      const lastIssued=Number(counter.data()?.lastIssued);
      if(!counter.exists()||!Number.isSafeInteger(lastIssued)||lastIssued<0){
        throw new Error('The appointment ID counter is unavailable. Ask an administrator to initialize it.');
      }
      if(!Number.isSafeInteger(serial)||serial<=lastIssued){
        throw new Error('This appointment ID was already reserved or used. Import a new, higher appointment ID.');
      }
      transaction.update(counterRef,{lastIssued:serial,updatedAt:serverTimestamp()});
    }
    transaction.set(appointmentRef,appointmentData);
  });
  return id;
}
function updateKPIs(appointments=allAppointments){
  const t=todayISO(),tod=appointments.filter(x=>normalizeDateKey(x.data.date)===t),done=tod.filter(x=>String(x.data.status||'').toLowerCase()==='completed').length,pending=tod.filter(x=>String(x.data.status||'').toLowerCase()==='pending').length;
  document.getElementById('kpiCompleted').textContent=done;document.getElementById('kpiPending').textContent=pending;
}
function filteredAppointments(){
  const fr=document.getElementById('filterDateFrom').value,to=document.getElementById('filterDateTo').value,st=document.getElementById('filterStatus').value.toLowerCase(),cat=document.getElementById('filterCategory').value.toLowerCase(),pay=document.getElementById('filterPayment').value,br=document.getElementById('filterBranch').value.toLowerCase(),term=document.getElementById('aptSearchInput').value.toLowerCase().trim();
  let a=allAppointments.filter(x=>{const d=x.data,date=normalizeDateKey(d.date),b=(d.branch||'').toLowerCase(),s=(d.status||'Pending').toLowerCase(),c=(d.category||'Normal').toLowerCase(),bal=parseFloat(d.balance)||0,text=`${d.name||''} ${d.mobile||''} ${d.therapist||''} ${d.branch||''} ${d.date||''}`.toLowerCase();return(!fr||date>=fr)&&(!to||date<=to)&&(!st||s===st)&&(!cat||c===cat)&&(!br||b===br)&&(!term||text.includes(term))&&(!pay||(pay==='pending'&&bal>0)||(pay==='paid'&&bal<=0))});
  a.sort((x,y)=>{const A=x.data,B=y.data;switch(sortMode){case'nameAsc':return String(A.name||'').localeCompare(String(B.name||''));case'doctorAsc':return String(A.therapist||'').localeCompare(String(B.therapist||''));case'balanceDesc':return (parseFloat(B.balance)||0)-(parseFloat(A.balance)||0);case'balanceAsc':return (parseFloat(A.balance)||0)-(parseFloat(B.balance)||0);case'dateAsc':return String(A.date||'').localeCompare(String(B.date||''))||String(A.time||'').localeCompare(String(B.time||''));default:return compareRecordIdsDescending(x.id, y.id)}});
  return a;
}
function groupAppointmentRows(appointments) {
  const therapistOf = ({ data }) => String(data.therapist || '').trim() || 'Unassigned';
  if (sortMode === 'dateDesc') {
    // In ID order, a therapist can reappear later. Keep each run in sequence.
    const runs = [];
    for (const appointment of appointments) {
      const therapist = therapistOf(appointment);
      if (runs.at(-1)?.[0] !== therapist) runs.push([therapist, []]);
      runs.at(-1)[1].push(appointment);
    }
    return runs;
  }
  const grouped = new Map();
  for (const appointment of appointments) {
    const therapist = therapistOf(appointment);
    if (!grouped.has(therapist)) grouped.set(therapist, []);
    grouped.get(therapist).push(appointment);
  }
  return [...grouped];
}
function renderTherapistWiseReport(appointments){
  const content=document.getElementById('therapistWiseReportContent');
  if(!appointments.length){
    content.innerHTML='<div class="empty">No appointments match the selected date and filters.</div>';
    return;
  }
  const groups = groupAppointmentRows(appointments);
  const reportGroups=groups.map(([therapist,items])=>`
    <section class="therapist-report-group">
      <h3>${esc(therapist)} <span>${items.length} appointment${items.length===1?'':'s'}</span></h3>
      <div class="therapist-report-table-wrap">
        <table class="therapist-report-table">
          <thead><tr><th class="no-print">Select</th><th>Patient</th><th>Date &amp; Time</th><th>Branch</th><th>Fee</th><th>Patient O/S Due</th><th>Payment Status</th><th>Appointment Status</th><th class="no-print">Actions</th></tr></thead>
          <tbody>${items.map(({id,data:item})=>{
            const payment=paymentStatusDisplay(item.balance);
            const previousDue=balanceDisplay(item.prevDues);
            const status=String(item.status||'Pending');
            const statusClass={Completed:'completed',Reported:'reported',Rescheduled:'rescheduled',Cancelled:'cancelled',Pending:'pending'}[status]||'pending';
            return `<tr>
              <td class="no-print"><input type="checkbox" class="apt-checkbox" value="${esc(id)}" aria-label="Select appointment for ${esc(item.name||'Unnamed patient')}" onchange="window.updateSelectionBar()"></td>
              <td><span class="therapist-report-patient">${esc(item.name||'Unnamed patient')}</span><span class="therapist-report-mobile">${esc(item.mobile||'')}</span></td>
              <td>${esc(attendanceDayInitial(item.date))} · ${esc(window.formatIndianDate(item.date))} · ${esc(formatTime12Hour(item.time))}</td>
              <td>${esc(item.branch||'—')}</td>
              <td>₹${money(item.fee)}</td>
              <td><span class="${previousDue.cls}">${esc(previousDue.text)}</span></td>
              <td><span class="badge payment-status ${payment.cls}">${esc(payment.text)}${payment.detail ? ` · ${esc(payment.detail)}` : ""}</span></td>
              <td><span class="badge ${statusClass}">${esc(status)}</span></td>
              <td class="no-print">${actionHTML(id)}</td>
            </tr>`;
          }).join('')}</tbody>
        </table>
      </div>
    </section>
  `).join('');
  content.innerHTML=
    `<p class="therapist-report-meta">${appointments.length} appointments · ${new Set(groups.map(([therapist]) => therapist)).size} therapists</p>${reportGroups}`;
}
// Mobile saved appointments use a compact record card while keeping selection and row actions.
function renderMobileAppointmentList(appointments) {
  const root = document.getElementById('appointmentMobileList');
  if (!root) return;
  if (!appointments.length) {
    root.innerHTML = '<p class="appointment-mobile-empty">No appointments match the selected filters.</p>';
    return;
  }
  root.innerHTML = `<section class="apt-mobile-group" aria-label="Saved appointments"><div class="apt-mobile-group-rows">
    ${appointments.map(({id, data:item}) => {
      const status = String(item.status || 'Pending');
      const payment = paymentStatusDisplay(item.balance);
      const balance = balanceDisplay(item.balance);
      const statusClass = {Completed:'completed',Reported:'reported',Rescheduled:'rescheduled',Cancelled:'cancelled',Pending:'pending'}[status] || 'pending';
      const subtitle = [item.therapist || 'Unassigned', item.branch, item.mobile].filter(Boolean).join(' · ');
      const schedule = [window.formatIndianDate(item.date), formatTime12Hour(item.time)].filter(Boolean).join(' · ');
      return `<article class="apt-mobile-row">
        <div class="apt-mobile-card-top">
          <label class="apt-mobile-select"><input type="checkbox" class="apt-checkbox" value="${esc(id)}" aria-label="Select appointment for ${esc(item.name || 'Unnamed patient')}" onchange="window.updateSelectionBar()"></label>
          <span class="apt-mobile-id">${esc(id)}</span>
          <span class="apt-mobile-row-status"><span class="badge ${statusClass}">${esc(status)}</span></span>
          <div class="apt-mobile-row-actions">${actionHTML(id)}</div>
        </div>
        <div class="apt-mobile-patient">${esc(item.name || 'Unnamed patient')}</div>
        <div class="apt-mobile-subtitle">${esc(subtitle || 'Therapist not assigned')}</div>
        <div class="apt-mobile-divider"></div>
        <div class="apt-mobile-card-footer">
          <span class="apt-mobile-schedule"><span class="material-symbols-rounded" aria-hidden="true">event</span><span>${esc(schedule || 'Date not set')}</span></span>
          <span class="apt-mobile-amount"><strong>${esc(displayMoney(item.fee))}</strong><small class="${balance.cls}">${esc(payment.text + (payment.detail ? ' · ' + payment.detail : ' · ' + balance.text))}</small></span>
        </div>
      </article>`;
    }).join('')}
  </div></section>`;
}

function actionHTML(id){
  return `<div class="actions"><button class="act edit" title="Edit Appointment" aria-label="Edit Appointment" onclick="window.editAppointment('${id}')"><span class="material-symbols-rounded">edit</span></button><button class="act inv" title="View Invoice" aria-label="View Invoice" onclick="window.printInvoice('${id}')"><span class="material-symbols-rounded">visibility</span></button></div>`;
}
function renderAppointments(){
  const appointments = filteredAppointments();
  renderTherapistWiseReport(appointments);
  renderMobileAppointmentList(appointments);
  window.applyLucideIcons?.(document.getElementById('appointmentMobileList'));
  updateSelectionBar();
}
window.filterTable=renderAppointments;
window.setFilterToday=()=>{const s=todayISO();selectedAppointmentDate=s;document.getElementById('filterDateFrom').value=s;document.getElementById('filterDateTo').value=s;renderAppointmentWeek();return window.loadAppointments()};
window.showPreviousAppointments=()=>{
  const end=new Date(todayISO()+'T12:00:00');
  end.setDate(end.getDate()-1);
  const start=new Date(end);
  start.setDate(start.getDate()-29);
  const toKey=date=>[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
  document.getElementById('filterDateFrom').value=toKey(start);
  document.getElementById('filterDateTo').value=toKey(end);
  document.getElementById('filtersBar').classList.add('show');
  return window.loadAppointments();
};
window.clearFilters=()=>{document.getElementById('filterStatus').value='';document.getElementById('filterCategory').value='';document.getElementById('filterPayment').value='';if(!window.currentUser||window.currentUser.role==='admin')document.getElementById('filterBranch').value='';document.getElementById('aptSearchInput').value='';return window.setFilterToday()};
window.showFilters=()=>{closeTools();document.getElementById('filtersBar').classList.add('show')};
window.showPendingDues=async()=>{
  if(window.appointmentsLoadPromise)await window.appointmentsLoadPromise;
  document.getElementById('filterDateFrom').value='';
  document.getElementById('filterDateTo').value='';
  document.getElementById('filterStatus').value='';
  document.getElementById('filterCategory').value='';
  document.getElementById('filterPayment').value='pending';
  document.getElementById('aptSearchInput').value='';
  document.getElementById('filtersBar').classList.add('show');
  await window.loadAppointments();
};
window.setSort=m=>{sortMode=m;const select=document.getElementById('aptSortSelect');if(select)select.value=m;renderAppointments();closeTools()};
window.updateSelectionBar=()=>{
  const ids=selectedIds();document.getElementById('selectedCount').textContent=ids.length;document.getElementById('bulkBar').classList.toggle('show',ids.length>0);
};
window.clearSelection=()=>{document.querySelectorAll('.apt-checkbox').forEach(x=>x.checked=false);window.updateSelectionBar()};
function selectedIds(){const root=matchMedia('(max-width:700px)').matches?document.getElementById('appointmentMobileList'):document.getElementById('therapistWiseReportContent');return [...new Set([...root.querySelectorAll('.apt-checkbox:checked')].map(x=>x.value))]}
window.editSelectedAppointment=()=>{
  const ids=selectedIds();closeTools();
  if(ids.length!==1)return alert('Please select exactly one appointment to edit.');
  if(!window.appointmentsDataCache[ids[0]])return alert('Selected appointment data not found. Please reload the appointments.');
  window.editAppointment(ids[0]);
};
window.openSelectedNew=()=>{
  const ids=selectedIds();if(!ids.length)return alert('Please select at least one appointment first.');
  const d=window.appointmentsDataCache[ids[0]];if(!d)return;
  showConfirm('Create New Appointment','Create a new appointment using the first selected appointment as the patient/template?','Continue',()=>{window.editAppointmentData(d,null,true)});
};
window.editAppointmentData=async(d,id=null,isNew=false)=>{
  if(!d.branch)return alert('This appointment has no branch. Assign a branch before editing its balance.');
  clearClientSearch();
  setAppointmentDateBounds();
  delete document.getElementById('aptPatientSearch').dataset.patientId;
  const fields={aptDocId:id||'',aptMobile:d.mobile||'',aptName:d.name||'',aptAge:d.age||'',aptGender:d.gender||'',aptCategory:d.category||'Normal',aptLocation:d.location||'',aptPatientNotes:d.patientNotes||'',aptBranch:d.branch||'',aptDate:isNew?todayISO():(d.date||''),aptTime:isNew?'':(d.time||''),aptPreviousDate:d.previousDate||'',aptPreviousTime:d.previousTime||'',aptDuration:d.duration||'',aptSessionsPerDay:d.sessionsPerDay||'',aptTherapist:d.therapist||'',aptStatus:isNew?'Pending':(d.status||'Pending'),aptFee:d.fee??'',aptAdvance:isNew?'':(d.advance??''),aptNotes:d.notes||'',aptPaymentMode:d.paymentMode||'Cash',aptPaymentReference:isNew?'':(d.paymentReference||''),aptPaymentRemarks:isNew?'':(d.paymentRemarks||'')};
  Object.entries(fields).forEach(([k,v])=>document.getElementById(k).value=v);
  await window.loadTherapistsForApt(d.branch);
  document.getElementById('aptPatientSearch').value=d.name||'';document.getElementById('saveAptBtn').textContent=isNew?'Save Appointment':'Update Appointment';document.getElementById('formTitle').textContent=isNew?'New Appointment from Selected':'Edit Appointment';
  let due=0;try{
    const scope=[where('mobile','==',d.mobile),where('branch','==',d.branch)];
    const allQuery=query(collection(db,'appointments'),...scope);
    const cancelledQuery=query(collection(db,'appointments'),...scope,where('statusKey','in',['cancelled','canceled']));
    const [all,cancelled,validFeeCount,normalizedStatusCount]=await Promise.all([
      getAggregateFromServer(allQuery,{records:count(),fees:sum('fee'),advances:sum('advance')}),
      getAggregateFromServer(cancelledQuery,{records:count(),fees:sum('fee'),advances:sum('advance')}),
      getAggregateFromServer(query(collection(db,'appointments'),...scope,where('fee','>=',0)),{records:count()}),
      getAggregateFromServer(query(collection(db,'appointments'),...scope,where('statusKey','>=','')),{records:count()})
    ]);
    const totals=all.data(),voided=cancelled.data();
    const usedAggregate=totals.records===validFeeCount.data().records&&totals.records===normalizedStatusCount.data().records;
    if(usedAggregate){
      due=(Number(totals.fees)||0)-(Number(totals.advances)||0)-(Number(voided.fees)||0)+(Number(voided.advances)||0);
    }else{
      // Legacy totalFee records need the exact compatibility calculation.
      await forEachQueryPage(collection(db,'appointments'),scope,[],page=>{for(const item of page)if(item.id!==id)due+=independentAppointmentDue(item.data())});
    }
    if(id&&usedAggregate){
      let current=window.appointmentsDataCache[id];
      if(!current){const snapshot=await getDoc(doc(db,'appointments',id));if(snapshot.exists())current=snapshot.data()}
      if(current&&!['cancelled','canceled'].includes(String(current.status||'').toLowerCase()))due-=independentAppointmentDue(current);
    }
    document.getElementById('aptPrevDues').value=due.toFixed(2)
  }catch(e){
    console.warn('Appointment aggregate dues unavailable; attempting a branch-scoped ledger fallback:',e);
    try {
      // Aggregation indexes may not exist for older clinic records. A bounded,
      // branch+mobile query preserves the exact balance without relaxing rules.
      due=0;
      await forEachQueryPage(collection(db,'appointments'),scope,[],page=>{
        for(const item of page)if(item.id!==id)due+=independentAppointmentDue(item.data());
      });
      document.getElementById('aptPrevDues').value=due.toFixed(2);
    }catch(fallbackError){
      console.error('Unable to verify prior appointment dues:',fallbackError);
      alert('Could not verify previous dues for this patient. The appointment cannot be safely edited until the clinic branch and Firestore permissions are available. '+(fallbackError.message||''));
      return;
    }
  }
  window.calcBalance();window.toggleReschedule(document.getElementById('aptStatus'));document.getElementById('aptModal').classList.add('show');
};
window.editAppointment=async id=>{
  const d=window.appointmentsDataCache[id];
  if(!d)return alert('This appointment is not in the loaded list. Select the date and reload appointments.');
  try{await window.editAppointmentData(d,id,false)}
  catch(error){console.error('Appointment editor failed:',error);alert('Could not open appointment editor: '+(error.message||'Retry.'))}
};
window.saveAppointment=async()=>{
  const btn=document.getElementById('saveAptBtn'),id=document.getElementById('aptDocId').value,get=x=>document.getElementById(x).value.trim(),fee=parseFloat(get('aptFee'))||0,advance=parseFloat(get('aptAdvance'))||0,prev=parseFloat(get('aptPrevDues'))||0;
  if(btn.disabled)return;
  let status=get('aptStatus'),date=get('aptDate'),notes=get('aptNotes'),res=get('aptRescheduleDate');const req=['aptMobile','aptName','aptBranch','aptDate','aptTime','aptTherapist','aptCategory'];if(req.some(x=>!get(x)))return alert('Please fill all required (*) fields.');
  const today=todayISO();
  if(!id && date<today)return alert('New appointments must be scheduled for today or a future date. Existing appointments can be corrected.');
  const therapist=get('aptTherapist');
  if(!appointmentTherapistNames.has(therapist.toLowerCase()))return alert('Select a saved therapist from the selected branch.');
  const appointmentTime=get('aptTime');if(!/^(0[9]|1\d|20):[0-5]\d$|^21:00$/.test(appointmentTime))return alert('Appointment time must be between 9:00 AM and 9:00 PM.');
  if(status==='Rescheduled'){if(!res)return alert('Please pick a new reschedule date.');if(res<today)return alert('Previous-day appointments are not allowed. Choose today or a future date.');notes=notes.replace(/\[Moved from: .*?\]/g,'').trim()+(notes.trim()?'\n':'')+`[Moved from: ${window.formatIndianDate(date)}]`;date=res}
  const payload={mobile:get('aptMobile'),name:get('aptName'),age:get('aptAge'),gender:get('aptGender'),category:get('aptCategory'),location:get('aptLocation'),patientNotes:get('aptPatientNotes'),branch:get('aptBranch'),date,time:appointmentTime,previousDate:get('aptPreviousDate'),previousTime:get('aptPreviousTime'),duration:get('aptDuration'),sessionsPerDay:get('aptSessionsPerDay'),therapist,status,statusKey:String(status||'').trim().toLowerCase(),fee,advance,balance:fee+prev-advance,prevDues:prev,notes,paymentMode:get('aptPaymentMode'),paymentReference:get('aptPaymentReference'),paymentRemarks:get('aptPaymentRemarks'),updatedAt:new Date()};
  btn.disabled=true;btn.textContent='Saving...';
  let savedAppointmentId = null;
  try{
    payload.branch=document.getElementById('aptBranch').value;
    payload.branchId=await resolveRegisteredBranchId(payload.branch);
    const pdata={mobile:payload.mobile,name:payload.name,nameSearch:normalizePatientName(payload.name),age:payload.age,gender:payload.gender,category:payload.category,location:payload.location,notes:payload.patientNotes,branch:payload.branch,branchId:payload.branchId};
    let appointmentId=id;
    if(id){
      const existingQuery=query(
        collection(db,'appointments'),
        where('branch','==',payload.branch),
        where('date','==',payload.date),
        where('time','==',payload.time),
        where('therapist','==',payload.therapist),
        where('mobile','==',payload.mobile)
      );
      const duplicateAppointments=await getDocs(existingQuery);
      if(duplicateAppointments.docs.some(item=>item.id!==id&&String(item.data().status||'').toLowerCase()!=='cancelled')){
        throw new Error('An appointment already exists for this patient, therapist, branch, date, and time.');
      }
      await updateDoc(doc(db,'appointments',id),{...payload,id});
    }else{
      payload.createdAt=new Date();
      appointmentId=await createAppointmentIfMissing(payload);
    }
    savedAppointmentId=appointmentId;
    document.getElementById('aptDocId').value=appointmentId;
    const selectedPatientId=document.getElementById('aptPatientSearch').dataset.patientId;
    let patientId;
    if(selectedPatientId){
      const selected=await getDoc(doc(db,'patients',selectedPatientId));
      const client=selected.data();
      if(client?.mobile===payload.mobile&&client?.branch===payload.branch)patientId=selected.id;
    }
    if(!patientId){
      const patientQuery=query(collection(db,'patients'),where('mobile','==',payload.mobile),where('branch','==',payload.branch),limit(1));
      patientId=(await getDocs(patientQuery)).docs[0]?.id;
    }
    const [generatedPatientId]=patientId
      ?[patientId]
      :await reserveNextDocumentIds(db,'patients','PAT',1,window.currentUser?.role==='admin');
    const savedPatientId=patientId||generatedPatientId;
    await setDoc(doc(db,'patients',savedPatientId),{
      id:savedPatientId,
      patientId:savedPatientId,
      ...(!patientId?{createdAt:new Date()}:{}),
      ...pdata
    },{merge:true});
    clientSearchCache.clear();
    const {ensureLedgerMaster,lookupPatientLedgerMaster}=await import('../../../js/ledger-master-service.js');
    const masterId=window.currentUser?.role==='admin'
      ?await ensureLedgerMaster('patients',savedPatientId,pdata.name)
      :await lookupPatientLedgerMaster(savedPatientId);
    await window.syncTransactions(appointmentId,{...payload,patientId:savedPatientId,masterId});
    // The patient Ledger Master was verified above (masterId). Avoid repeating
    // the same Firestore link + master reads when creating the appointment link.
    const appointmentMasterId = window.currentUser?.role==='admin'
      ? await tryLedgerMaster('appointments',appointmentId,pdata.name)
      : null;
    if(window.currentUser?.role==='admin' && !appointmentMasterId) alert('Appointment saved; Ledger Master linking pending.');
    alert((id?'Appointment updated successfully!':'New appointment saved successfully!')+`\nAppointment ID: ${appointmentId}`);
    window.closeAppointmentForm();window.resetAptForm();document.getElementById('filterDateFrom').value=payload.date;document.getElementById('filterDateTo').value=payload.date;invalidateAppointmentsRequestCache();await window.loadAppointments();
  }catch(e){
    console.error('Appointment save failed:',e);
    const isQuotaError=e?.code==='resource-exhausted'||/quota exceeded/i.test(e?.message||'');
    const detail=isQuotaError
      ?'Firebase Firestore quota has been reached. This save now checks only appointments matching the same branch, date, time, therapist, and patient. Check Firebase Console → Firestore → Usage and project quotas; if a limit is exhausted, wait for its reset or enable billing as appropriate.'
      :e?.code==='permission-denied'
        ?'Firestore denied a patient, appointment, or transaction operation. Confirm the latest firestore.rules are deployed and your profile branch matches the appointment branch.'
        :e?.message||'An unexpected error occurred.';
    alert(savedAppointmentId ? `Appointment ${savedAppointmentId} was saved, but billing or follow-up processing could not be confirmed. Retry Update Appointment to reconcile the linked records. ${detail}` : `Failed to save appointment: ${detail}`);
  }finally{btn.disabled=false;btn.textContent=(id||savedAppointmentId)?'Update Appointment':'Save Appointment'}
};
const pendingAppointmentSyncs=new Map();
window.syncTransactions=(aptId,payload)=>{
  const previous=pendingAppointmentSyncs.get(aptId)||Promise.resolve();
  const pending=previous.catch(()=>{}).then(async()=>{
    const result=await syncAppointmentTransactions(aptId,payload);
    // Only invalidate transaction views after the atomic billing operation commits.
    // A failed validation/read must not masquerade as a changed transaction.
    window.dispatchEvent(new Event('care:transactions-changed'));
    return result;
  });
  pendingAppointmentSyncs.set(aptId,pending);
  const release=()=>{if(pendingAppointmentSyncs.get(aptId)===pending)pendingAppointmentSyncs.delete(aptId)};
  pending.then(release,release);
  return pending;
};
// Atomically claim the automatic transaction slot on the appointment.
async function createLinkedTransactionOnce(aptId, slot, payload) {
  const dateKey=normalizeDateKey(payload.date);
  if(!dateKey)throw Error('Invalid linked transaction date.');
  const [candidate]=await reserveNextDocumentIds(db,'transactions','TRA',1,window.currentUser?.role==='admin');
  const appointmentRef=doc(db,'appointments',aptId);
  return runTransaction(db,async tx=>{
    const appointment=await tx.get(appointmentRef);
    if(!appointment.exists())throw new Error('Appointment no longer exists.');
    const data=appointment.data();
    if(data.branch!==payload.branch)throw new Error('Appointment branch changed; reload before billing.');
    if(data[slot])throw new Error('Another session already created this linked transaction. Reload and retry.');
    tx.set(doc(db,'transactions',candidate),{...payload,dateKey,mobileKey:normalizeMobileKey(payload.mobile),id:candidate,txnId:candidate,createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
    tx.update(appointmentRef,{[slot]:candidate});
    return candidate;
  });
}
function readLinkedAppointmentTransactions(aptId) {
  const user=window.currentUser;
  if(!user || (user.role!=='admin'&&!user.branch)) throw new Error('Branch access unavailable.');
  return getDocs(query(collection(db,'transactions'),where('linkedAptId','==',aptId),...(user.role==='admin'?[]:[where('branch','==',user.branch)])));
}
async function syncAppointmentTransactions(aptId,payload){
  const branchId=await resolveRegisteredBranchId(payload.branch);
  if(payload.branchId && payload.branchId!==branchId)throw Error('Billing branch ID conflicts with registered branch.');
  const snapshot=await readLinkedAppointmentTransactions(aptId);
  let sale=null,receipt=null,receiptData=null,saleCount=0,receiptCount=0;
  snapshot.forEach(transactionDoc=>{
    const data=transactionDoc.data();
    const type=String(data.type||'').toLowerCase();
    if(type==='sales'){saleCount++;if(!sale)sale=transactionDoc.id;}
    if(type==='receipt'){receiptCount++;if(!receipt){receipt=transactionDoc.id;receiptData=data}}
  });
  if(saleCount>1||receiptCount>1)throw new Error('Multiple linked transactions found. Reconcile appointment transactions before automatic synchronization.');
  if(payload.patientId&&payload.masterId){
    for(const entry of snapshot.docs){
      const record=entry.data();
      if(!['sales','receipt'].includes(String(record.type||'').toLowerCase()))continue;
      if(record.branch!==payload.branch || (record.patientId&&record.patientId!==payload.patientId) || (record.masterId&&record.masterId!==payload.masterId)){
        throw new Error('Existing appointment billing identity conflicts with the patient ledger. Reconcile before saving.');
      }
    }
  }
  const mode=payload.paymentMode||'Cash';
  const invoiceNo=payload.invoiceNo||`INV-${aptId}`;
  const fee=Number(payload.fee||0),advance=Number(payload.advance||0);
  if(![fee,advance].every(v=>Number.isFinite(v)&&v>=0))throw Error('Invalid appointment billing amount.');
  const plans=[
    {id:sale,slot:'autoSaleTransactionId',amount:fee,data:{date:payload.date,type:'Sales',mobile:payload.mobile,name:payload.name,mode,ref:'Auto-Bill',invoiceNo,cashIn:0,cashOut:fee,notes:fee>0?'Consultation / Therapy Billed':'Appointment bill voided',linkedAptId:aptId,branch:payload.branch,branchId}},
    {id:receipt,slot:'autoReceiptTransactionId',amount:advance,data:{date:receiptData&&Number(receiptData.cashIn||0)===advance&&receiptData.date?receiptData.date:todayISO(),type:'Receipt',mobile:payload.mobile,name:payload.name,mode,ref:payload.paymentReference||'Auto-Advance',cashIn:advance,cashOut:0,notes:advance>0?(payload.paymentRemarks||'Appointment receipt received today'):'Appointment receipt voided',linkedAptId:aptId,branch:payload.branch,branchId}}
  ].filter(p=>p.id||p.amount>0);
  for(const p of plans){
    p.data.dateKey=normalizeDateKey(p.data.date);
    if(!p.data.dateKey)throw Error('Invalid appointment transaction date.');
    p.data.mobileKey=normalizeMobileKey(p.data.mobile);
  }
  const needed=plans.filter(p=>!p.id);
  if(needed.length){
    const ids=await reserveNextDocumentIds(db,'transactions','TRA',needed.length,window.currentUser?.role==='admin');
    needed.forEach((p,i)=>p.candidate=ids[i]);
  }
  const aptRef=doc(db,'appointments',aptId);
  await runTransaction(db,async tx=>{
    const appointment=await tx.get(aptRef);
    if(!appointment.exists()||appointment.data().branch!==payload.branch)throw Error('Appointment changed; reload before billing.');
    const records=await Promise.all(plans.map(p=>tx.get(doc(db,'transactions',p.id||p.candidate))));
    const slots={};
    for(let i=0;i<plans.length;i++){
      const p=plans[i],record=records[i],id=p.id||p.candidate,slot=appointment.data()[p.slot];
      if(slot&&slot!==id)throw Error('Billing slot changed; reload and reconcile.');
      if(p.id){
        if(!record.exists())throw Error('Linked transaction missing.');
        const current=record.data();
        if(current.linkedAptId!==aptId||current.branch!==payload.branch||current.type!==p.data.type||current.linkedPayrollId||(payload.patientId&&current.patientId&&current.patientId!==payload.patientId)||(payload.masterId&&current.masterId&&current.masterId!==payload.masterId))throw Error('Linked transaction identity changed.');
        if(Object.entries(p.data).some(([k,v])=>current[k]!==v))tx.update(record.ref,{...p.data,id,txnId:id,updatedAt:serverTimestamp()});
      }else{
        if(record.exists())throw Error('Transaction ID collision.');
        tx.set(record.ref,{...p.data,...(payload.patientId&&payload.masterId?{patientId:payload.patientId,masterId:payload.masterId}:{}),id,txnId:id,createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
      }
      if(!slot)slots[p.slot]=id;
    }
    if(Object.keys(slots).length)tx.update(aptRef,slots);
  });
};
window.viewNotes=id=>{const d=window.appointmentsDataCache[id];if(!d)return;document.getElementById('modalPatientName').textContent=d.name||'';document.getElementById('modalPatientMeta').textContent=`Mobile: +91 ${d.mobile||''} | Scheduled: ${window.formatIndianDate(d.date)} ${formatTime12Hour(d.time)} | Doctor: ${d.therapist||'--'}`;let n='';if(d.patientNotes)n+=`[Medical History]\n${d.patientNotes}\n\n`;if(d.notes)n+=`[Diagnosis Report]\n${d.notes}`;document.getElementById('modalPatientNotesText').textContent=n||'No notes recorded for this patient.';document.getElementById('notesModal').classList.add('show')};
window.printModalNotes=()=>{const c=document.getElementById('printNotesArea').innerHTML,w=window.open('','_blank');if(!w)return;w.document.write(`<html><head><link rel="stylesheet" href="${new URL('../../../css/care-theme.css', import.meta.url).href}"><style>body{font-family:var(--font-family)}</style><title>Patient Report</title></head><body><h2>Patient Report</h2>${c}<script>window.onload=()=>window.print()<\/script></body></html>`);w.document.close()};
window.openInvoiceTemplate=async(id,action='view')=>{
  let d=window.appointmentsDataCache[id];
  if(!d){
    try{
      const appointmentSnapshot=await getDoc(doc(db,'appointments',id));
      if(appointmentSnapshot.exists())d=appointmentSnapshot.data();
    }catch(error){
      console.error('Could not load appointment for invoice:',error);
      return alert('Could not load appointment data for this invoice. Check your database access.');
    }
  }
  if(!d)return alert('Appointment data not found.');
  const diagnosisNotes=[d.diagnosis,d.notes].filter((value,index,array)=>value&&array.indexOf(value)===index).join('\n');
  let invoiceData={...d,invoiceNo:d.invoiceNo||`INV-${id}`,billDate:new Date().toISOString()};
  let invoiceLinkError='',patientLinkError='';
  if(d.mobile){
    try{
      let patientQuery=query(collection(db,'patients'),where('mobile','==',d.mobile),limit(1));
      if(window.currentUser&&window.currentUser.role!=='admin'){
        patientQuery=query(
          collection(db,'patients'),
          where('mobile','==',d.mobile),
          where('branch','==',window.currentUser.branch),
          limit(1)
        );
      }else if(d.branch){
        patientQuery=query(
          collection(db,'patients'),
          where('mobile','==',d.mobile),
          where('branch','==',d.branch),
          limit(1)
        );
      }
      let patientSnapshot=await getDocs(patientQuery);
      const patient=patientSnapshot.docs[0]?.data();
      if(patient){
        invoiceData={
          ...invoiceData,
          patientId:patient.patientId||invoiceData.patientId,
          name:patient.name||invoiceData.name,
          age:patient.age||invoiceData.age,
          gender:patient.gender||invoiceData.gender,
          category:patient.category||invoiceData.category,
          mobile:patient.mobile||invoiceData.mobile,
          email:patient.email||invoiceData.email,
          address:patient.address||patient.location||invoiceData.address||invoiceData.location,
          location:patient.address||patient.location||invoiceData.location||invoiceData.address,
          patientNotes:invoiceData.patientNotes||patient.notes
        };
      }else{
        patientLinkError='Patient profile was not found. Invoice uses appointment details.';
      }
    }catch(error){
      console.error('Could not link patient profile to invoice:',error);
      patientLinkError='Patient profile details could not be linked. Invoice uses appointment details.';
    }
  }else{
    patientLinkError='Patient mobile number is missing; patient profile could not be linked.';
  }
  try{
    const linkedSnapshot=await readLinkedAppointmentTransactions(id);
    let billed=0,advance=0,hasSales=false,hasReceipts=false,salesCount=0;
    linkedSnapshot.forEach(transactionDoc=>{
      const transaction=transactionDoc.data();
      const type=String(transaction.type||'').toLowerCase();
      if(type==='sales'){
        hasSales=true;
        salesCount++;
        billed+=Number(transaction.cashOut)||0;
        invoiceData.invoiceNo=transaction.invoiceNo||invoiceData.invoiceNo;
        invoiceData.billDate=transaction.date||invoiceData.billDate;
      }else if(type==='receipt'){
        hasReceipts=true;
        advance+=Number(transaction.cashIn)||0;
      }
    });
    if(salesCount>1)return alert('Multiple linked sales found. Reconcile the appointment bill before generating an invoice.');
    invoiceData.fee=hasSales?billed:Number(d.fee??d.totalFee)||0;
    invoiceData.advance=hasReceipts?advance:Number(d.advance)||0;
  }catch(error){
    console.error('Unable to load linked sales and receipt records for invoice:',error);
    invoiceLinkError='Sales and receipt details could not be loaded. Invoice uses appointment amounts.';
  }
  const payload={
    appointment:{
      ...invoiceData,
      id,
      appointmentId:id,
      serviceName:d.serviceName||d.service||d.duration||'Therapy Session',
      diagnosis:diagnosisNotes,
      invoiceNotes:[diagnosisNotes,d.patientNotes].filter(Boolean).join('\n\n')
    },
    company:{},
    companyProfileError:false,
    invoiceLinkError,
    patientLinkError
  };
  try{
    const snap=await getDoc(doc(db,'settings','company_profile'));
    if(snap.exists())payload.company=snap.data();
    else payload.companyProfileError='Company profile was not found.';
  }catch(e){
    console.error('Unable to load company profile for invoice:',e);
    payload.companyProfileError='Invoice opened, but company profile details could not be loaded. Check Firestore permissions.';
  }
  const invoiceFrame=document.getElementById('invoice-frame');
  if(!invoiceFrame)return alert('Invoice template is unavailable. Please reload the dashboard and try again.');
  window.pendingInvoicePayload=null;
  let payloadStored=false;
  try{
    const invoiceUrl=new URL('../../templates/template-invoice/template-invoice.html', import.meta.url);
    invoiceUrl.searchParams.set('invoiceRequest',`${Date.now()}`);
    if(action==='download')invoiceUrl.searchParams.set('action','download');
    sessionStorage.setItem('bizodit.invoicePayload',JSON.stringify(payload));
    invoiceFrame.dataset.ready='false';
    invoiceFrame.src=invoiceUrl.href;
    payloadStored=true;
  }catch(error){
    console.error('Could not prepare invoice data for the template:',error);
    try{sessionStorage.removeItem('bizodit.invoicePayload')}catch(storageError){console.error('Could not clear unsent invoice data:',storageError)}
    window.pendingInvoicePayload={payload,action};
  }
  window.switchView('view-invoice',null);
  if(!payloadStored)window.dispatchInvoicePayload();
};
window.printInvoice=id=>window.openInvoiceTemplate(id);
window.downloadInvoice=id=>window.openInvoiceTemplate(id,'download');
window.sendInvoiceWhatsApp=id=>{
  const d=window.appointmentsDataCache[id];if(!d)return alert('Appointment data not found.');
  let phone=String(d.mobile||'').replace(/\D/g,'');
  if(phone.length===11&&phone.startsWith('0'))phone=phone.slice(1);
  if(phone.length===10)phone='91'+phone;
  if(!/^91\d{10}$/.test(phone))return alert('Patient mobile number must be a valid 10-digit Indian number.');
  const amount=money(d.fee),paid=money(d.advance),balance=balanceDisplay(d.balance).text;
  const message=`Hello ${d.name||''}, here are your invoice details (Invoice INV-${id}):\nAppointment: ${window.formatIndianDate(d.date)} ${formatTime12Hour(d.time)}\nService: ${d.duration||'Therapy session'}\nFee: ${displayMoney(amount)}\nAdvance paid: ${displayMoney(paid)}\nBalance: ${balance}`;
  window.open(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`,'_blank','noopener');
};
window.executeBulkDelete=async()=>{
  const ids=selectedIds();if(!ids.length)return alert('Please select appointments to delete.');for(const id of ids){const d=window.appointmentsDataCache[id];if(d&&d.status!=='Pending'&&d.status!=='Cancelled')return alert('You can only bulk delete Pending or Cancelled appointments.')}
  showConfirm('Delete Appointments',`Permanently delete ${ids.length} selected appointment${ids.length>1?'s':''}?`,'Delete',async()=>{try{for(const id of ids)await deleteDoc(doc(db,'appointments',id));alert('Selected appointments deleted.');invalidateAppointmentsRequestCache();await window.setFilterToday()}catch(e){console.error(e);alert('Error deleting appointments.')}})
};
window.showBulkDate=()=>{if(!selectedIds().length){closeTools();return alert('Please select appointments first.')}const area=document.getElementById('bulkDateArea');area.style.display='flex';positionAppointmentMenu();area.scrollIntoView({block:'nearest'});};
window.confirmBulkCopy=async()=>{
  const nd=document.getElementById('bulkDateInput').value,ids=selectedIds();if(!nd)return alert('Please select a date.');
  closeTools();
  if(!ids.length)return alert('Please select appointments first.');
  showConfirm('Copy Selected Appointments',`Create ${ids.length} new Pending appointment${ids.length>1?'s':''} on ${window.formatIndianDate(nd)}? The original records will remain unchanged.`,'Copy',async()=>{
    const failures=[];let copied=0;
    for(const id of ids){
      const d=window.appointmentsDataCache[id];
      if(!d){failures.push('Selected appointment data is no longer available. Reload the appointments and try again.');continue}
      try{
        let notes=String(d.notes||'').replace(/\[Copied from: .*?\]/g,'').trim();
        notes+=(notes?'\n':'')+`[Copied from: ${window.formatIndianDate(d.date)}]`;
        await createAppointmentIfMissing(
          {...d,date:nd,status:'Pending',notes,createdAt:new Date(),updatedAt:new Date()},
          {checkLegacyDuplicates:false}
        );
        copied++;
      }catch(error){
        console.error(`Could not copy appointment ${id}:`,error);
        failures.push(`${d.name||d.mobile||id}: ${error?.message||'Unknown error'}`);
      }
    }
    document.getElementById('bulkDateArea').style.display='none';
    document.getElementById('bulkDateInput').value='';
    if(copied){
      window.clearSelection();
      invalidateAppointmentsRequestCache();
      try{await window.setFilterToday()}
      catch(error){console.error('Appointments were copied, but the list could not be refreshed:',error);alert('The appointments were copied, but the list could not be refreshed. Reload the page to see them.')}
    }
    if(failures.length){
      alert(`Copied: ${copied}\nFailed: ${failures.length}\n\n${failures.slice(0,10).join('\n')}${failures.length>10?'\nMore errors are in the browser console.':''}`);
      if(!copied)window.clearSelection();
      return;
    }
    alert(`${copied} appointment${copied===1?'':'s'} copied to ${window.formatIndianDate(nd)}.`);
  })
};
window.executeBulkCopy=()=>window.showBulkDate();
window.confirmBulkReschedule=window.confirmBulkCopy;
window.executeBulkReschedule=window.executeBulkCopy;
async function showConfirm(title,message,ok,fn){
  const accepted=await (window.careConfirm ?? window.confirm.bind(window))(message,{title,action:ok});
  if(accepted)await fn();
}

const CSV_HEADERS=['id','mobile','name','age','gender','category','location','patientNotes','branch','date','time','previousDate','previousTime','duration','sessionsPerDay','therapist','status','fee','advance','prevDues','notes','paymentMode','paymentReference','paymentRemarks'];
function csvCell(v){const s=String(v??'');return /[",\n\r]/.test(s)?`"${s.replace(/"/g,'""')}"`:s}
window.downloadAppointmentSampleCSV=()=>{const row=['APT-0001','9744902555','Sample Patient','40','Male','Normal','','Medical/admin notes','Branch Name',todayISO(),'10:30','','','30 minutes','1','Therapist Name','Pending','1000','500','0','Appointment notes','UPI','REFERENCE123',''];const blob=new Blob([[CSV_HEADERS,row].map(r=>r.map(csvCell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='appointments-sample.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};
function parseCSV(text){
  text=String(text||'').replace(/^\uFEFF/,'');
  const firstLine=text.split(/\r?\n/,1)[0];
  const delimiter=(firstLine.match(/\t/g)||[]).length>(firstLine.match(/,/g)||[]).length?'\t':',';
  const rows=[];let row=[],cell='',quoted=false;
  for(let i=0;i<text.length;i++){
    const character=text[i];
    if(quoted){
      if(character==='"'){
        if(text[i+1]==='"'){cell+='"';i++}
        else quoted=false;
      }else cell+=character;
    }else if(character==='"'&&cell==='')quoted=true;
    else if(character===delimiter){row.push(cell);cell=''}
    else if(character==='\n'){row.push(cell);rows.push(row);row=[];cell=''}
    else if(character!=='\r')cell+=character;
  }
  if(quoted)throw Error('CSV contains an unterminated quoted field');
  if(cell!==''||row.length){row.push(cell);rows.push(row)}
  return rows.filter(values=>values.some(value=>String(value).trim()!==''));
}
const norm=v=>String(v||'').trim().toLowerCase().replace(/[\s_\-\/]+/g,'');
function normalizeCsvDate(value){
  const date=String(value||'').trim();
  const match=date.match(/^(\d{2})-(\d{2})-(\d{4})$/);
  const normalized=match?`${match[3]}-${match[2]}-${match[1]}`:date;
  const valid=normalized.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if(!valid)return'';
  const [,year,month,day]=valid;
  const parsed=new Date(Number(year),Number(month)-1,Number(day));
  return parsed.getFullYear()===Number(year)&&parsed.getMonth()===Number(month)-1&&parsed.getDate()===Number(day)?normalized:'';
}
window.importAppointmentsCSV=async file=>{
  if(!file)return;try{const rows=parseCSV(await file.text());if(rows.length<2)throw Error('CSV contains no appointment rows.');const hm={};rows[0].forEach((h,i)=>hm[norm(h)]=i);const req=['id','mobile','name','branch','date','time','therapist'];const miss=req.filter(k=>hm[norm(k)]===undefined);if(miss.length)throw Error('Missing required columns: '+miss.join(', '));
    let ok=0,fail=[],importedIds=[],billingPending=[];
    const importRows=rows.slice(1).map((row,index)=>({row,rowNumber:index+2})).sort((a,b)=>{
      const serial=item=>Number(String(item.row[hm[norm('id')]]||'').trim().match(/^APT-(\d{4,})$/)?.[1]||Number.MAX_SAFE_INTEGER);
      return serial(a)-serial(b);
    });
    for(const {row:csvRow,rowNumber} of importRows){
      try{
        const r={};
        CSV_HEADERS.forEach(k=>r[k]=hm[norm(k)]===undefined?'':String(csvRow[hm[norm(k)]]??'').trim());
        if(!/^APT-\d{4,}$/.test(r.id))throw Error('ID must use APT-0001 format');
        r.date=normalizeCsvDate(r.date);
        r.previousDate=normalizeCsvDate(r.previousDate);
        const mobile=r.mobile.replace(/\D/g,'');
        if(!/^\d{10}$/.test(mobile))throw Error('Mobile must be 10 digits');
        if(!r.name||!r.branch||!/^\d{4}-\d{2}-\d{2}$/.test(r.date)||!/^(0[9]|1\d|20):[0-5]\d$|^21:00$/.test(r.time)||!r.therapist)throw Error('Required value missing or invalid date/time (time must be 9:00 AM–9:00 PM)');
        if(r.date<todayISO())throw Error('Previous-day bookings are not allowed.');
        if(!window.currentUser||window.currentUser.role!=='admin'){if(r.branch!==window.currentUser.branch)throw Error('Branch mismatch')}
        const branchId=await resolveRegisteredBranchId(r.branch);
        const fee=parseFloat(r.fee)||0,adv=parseFloat(r.advance)||0,prev=parseFloat(r.prevDues)||0;
        const payload={mobile,name:r.name,age:r.age,gender:r.gender,category:r.category||'Normal',location:r.location,patientNotes:r.patientNotes,branch:r.branch,branchId,date:r.date,time:r.time,previousDate:r.previousDate,previousTime:r.previousTime,duration:r.duration,sessionsPerDay:r.sessionsPerDay,therapist:r.therapist,status:r.status||'Pending',statusKey:String(r.status||'Pending').trim().toLowerCase(),fee,advance:adv,balance:fee+prev-adv,prevDues:prev,notes:r.notes,paymentMode:r.paymentMode||'Cash',paymentReference:r.paymentReference,paymentRemarks:r.paymentRemarks,createdAt:new Date(),updatedAt:new Date()};
        const patientQuery=query(collection(db,'patients'),where('mobile','==',mobile),where('branch','==',r.branch),limit(1));
        const patientSnapshot=await getDocs(patientQuery);
        const existingPatientId=patientSnapshot.docs[0]?.id;
        const patientId=existingPatientId||(
          await reserveNextDocumentIds(db,'patients','PAT',1,window.currentUser?.role==='admin')
        )[0];
        const patientData={id:patientId,patientId,mobile,name:r.name,nameSearch:normalizePatientName(r.name),age:r.age,gender:r.gender,category:payload.category,location:r.location,notes:r.patientNotes,branch:r.branch,branchId};
        if(patientSnapshot.empty){
          await setDoc(doc(db,'patients',patientId),{...patientData,createdAt:new Date()},{merge:true});
        }else{
          await updateDoc(doc(db,'patients',patientId),patientData);
        }
        // Verify the patient ledger before posting any automatic sale or receipt.
        // Never silently mark a row as fully imported when its billing failed.
        const {ensureLedgerMaster,lookupPatientLedgerMaster}=await import('../../../js/ledger-master-service.js');
        const masterId=window.currentUser?.role==='admin'
          ?await ensureLedgerMaster('patients',patientId,r.name)
          :await lookupPatientLedgerMaster(patientId);
        const linkedPayload={...payload,patientId,masterId};
        const appointmentId=await createAppointmentIfMissing(linkedPayload,{id:r.id,allowCancelledIdReuse:false});
        importedIds.push(appointmentId);
        try{
          await window.syncTransactions(appointmentId,linkedPayload);
          ok++;
        }catch(tx){
          console.error('CSV appointment saved but billing requires reconciliation:',appointmentId,tx);
          billingPending.push('Row '+rowNumber+' ('+appointmentId+'): appointment saved, billing not confirmed. '+String(tx.message||'Verify linked transactions before retrying.'));
        }
      }catch(e){fail.push(`Row ${rowNumber}: ${e.message}`)}
    }
    alert(`CSV import complete.\n\nFully imported: ${ok}\nBilling pending: ${billingPending.length}\nFailed before appointment save: ${fail.length}${billingPending.length?'\n\nBilling reconciliation required (do not re-import these IDs):\n'+billingPending.slice(0,10).join('\n'):''}${fail.length?'\n\n'+fail.slice(0,15).join('\n'):''}`);
    if(importedIds.length){
      await advanceDocumentIdCounter(db,'appointments','APT',importedIds,window.currentUser?.role==='admin');
      invalidateAppointmentsRequestCache();
      await window.setFilterToday()
    }
  }catch(e){console.error(e);alert('CSV import failed: '+e.message)}finally{document.getElementById('aptCsvInput').value=''}};
window.exportAppointmentsCSV=()=>{const list=filteredAppointments();const rows=[CSV_HEADERS,...list.map(x=>{const d=x.data;return CSV_HEADERS.map(k=>k==='id'?x.id:d[k]??'')})];const csv=rows.map(r=>r.map(csvCell).join(',')).join('\r\n');const blob=new Blob([csv],{type:'text/csv;charset=utf-8'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`appointments-${todayISO()}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};

/**
 * Print a self-contained snapshot of the currently filtered appointment report.
 * The application shell is intentionally excluded: on Android it uses a
 * viewport-locked flex layout which otherwise shrinks to fit the paper.
 */
window.printAppointmentReport=()=>{
  const report=document.getElementById('therapistWiseReportContent');
  if(!report)return;
  const rows=filteredAppointments();
  const groups=groupAppointmentRows(rows);
  const from=document.getElementById('filterDateFrom')?.value||'';
  const to=document.getElementById('filterDateTo')?.value||'';
  const selected=(id)=>document.getElementById(id)?.selectedOptions?.[0]?.textContent?.trim()||'';
  const filters=[
    from||to ? `Period: ${from ? window.formatIndianDate(from) : 'Any'} – ${to ? window.formatIndianDate(to) : 'Any'}` : 'Period: All dates',
    document.getElementById('filterStatus')?.value ? `Status: ${selected('filterStatus')}` : '',
    document.getElementById('filterCategory')?.value ? `Category: ${selected('filterCategory')}` : '',
    document.getElementById('filterPayment')?.value ? `Payment: ${selected('filterPayment')}` : '',
    document.getElementById('filterBranch')?.value ? `Branch: ${selected('filterBranch')}` : '',
    document.getElementById('aptSearchInput')?.value?.trim() ? `Search: ${document.getElementById('aptSearchInput').value.trim()}` : ''
  ].filter(Boolean);
  const printable=report.cloneNode(true);
  printable.querySelectorAll('.no-print,button,input,select,.act,.actions').forEach(node=>node.remove());
  printable.querySelectorAll('th,td').forEach(cell=>{if(cell.hasAttribute('colspan'))return;});
  const now=new Date();
  const stamp=now.toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'});
  const escapeHTML=value=>String(value).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const styles=`
    @page { size:A4 portrait; margin:12mm 10mm; }
    *{box-sizing:border-box}
    html,body{height:auto!important;min-height:0!important;overflow:visible!important}
    body{margin:0;background:#fff;color:#172033;font:11px/1.45 Arial,Helvetica,sans-serif}
    .print-heading{padding:0 0 12px;border-bottom:2px solid #174a89;margin-bottom:13px}
    .print-heading h1{margin:0 0 4px;color:#174a89;font-size:19px}
    .print-heading .sub{color:#536477;font-size:10px}
    .print-filters{margin:8px 0;display:flex;flex-wrap:wrap;gap:5px 14px;color:#334155;font-size:10px}
    .print-summary{display:flex;gap:24px;border:1px solid #dce4ec;background:#f6f9fc;padding:8px 11px;margin-bottom:13px}
    .print-summary strong{font-size:13px;color:#163c72}
    .therapist-report-meta{display:none}
    .therapist-report-group{margin:0 0 15px;break-inside:auto;page-break-inside:auto}
    .therapist-report-group h3{font-size:12px;background:#edf3fa;border-left:3px solid #174a89;color:#174a89;padding:7px 9px;margin:0 0 0;break-after:avoid;page-break-after:avoid}
    .therapist-report-group h3 span{font-size:10px;font-weight:normal;float:right;color:#475569}
    .therapist-report-table-wrap{overflow:visible!important;max-height:none!important}
    table{width:100%!important;min-width:0!important;border-collapse:collapse;table-layout:auto}
    thead{display:table-header-group}
    th,td{text-align:left;vertical-align:top;padding:6px 5px;border:1px solid #dce4ec;font-size:9px;word-break:normal;overflow-wrap:anywhere}
    th{background:#f1f5f9;color:#334155;font-size:9px}
    tr{break-inside:avoid;page-break-inside:avoid}
    .therapist-report-patient{font-weight:700}
    .therapist-report-mobile{display:block;color:#64748b;font-size:9px}
    .badge{display:inline;color:inherit;background:none!important;padding:0;font-size:9px;font-weight:600}
    .empty{padding:30px 8px;text-align:center;color:#64748b}
    .print-footer{font-size:9px;color:#6b7280;border-top:1px solid #dce4ec;margin-top:12px;padding-top:6px}
    @media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
  `;
  const w=window.open('','_blank');
  if(!w){
    alert('Please allow pop-ups to print the appointment report.');
    return;
  }
  const html=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Appointment Report</title><style>${styles}</style></head><body>
    <header class="print-heading"><h1>Appointments by Doctor / Therapist</h1>
      <div class="sub">Stra Care Centre for Physiotherapy · Printed ${escapeHTML(stamp)}</div>
      <div class="print-filters">${filters.map(x=>`<span>${escapeHTML(x)}</span>`).join('')}</div>
    </header>
    <div class="print-summary"><span>Appointments: <strong>${rows.length}</strong></span><span>Therapists: <strong>${new Set(groups.map(([therapist])=>therapist)).size}</strong></span></div>
    <main>${printable.innerHTML}</main>
    <footer class="print-footer">Stra Care · Appointment schedule report</footer>
    <script>window.addEventListener('load',()=>{setTimeout(()=>window.print(),200)});<\/script>
  </body></html>`;
  w.document.open();
  w.document.write(html);
  w.document.close();
};
window.exportAptPDF=()=>window.printAppointmentReport();
window.openBulkReschedule=window.executeBulkReschedule;

document.getElementById('aptModal').addEventListener('click',e=>{if(e.target.id==='aptModal')window.closeAppointmentForm()});
document.getElementById('notesModal').addEventListener('click',e=>{if(e.target.id==='notesModal')window.closeModal('notesModal')});

document.getElementById('aptMobile')?.addEventListener('input', event => {
    event.target.value = indianMobileDigits(event.target.value);
});


