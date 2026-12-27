import { compareRecordIdsDescending } from '../../../js/module-page.mjs';
import { formatDisplayDate } from '../../../js/date-utils.js';
import { forEachQueryPage, getDocsPaged, readBranches, readEmployees, sharedRead, resolveRegisteredBranchId } from '../../../js/firebase-reads.js';
import {tryLedgerMaster} from '../../../js/ledger-master-service.js';
import { indianMobileDigits } from '../../../js/indian-phone.mjs';
import { normalizePatientName, patientBranchFilters } from '../../../js/patient-search.mjs';
import { auth, db } from '../../../js/firebase-config.js';
import { advanceDocumentIdCounter, reserveNextDocumentIds } from '../../../js/document-ids.js';
import { chunkValues, legacyDateValues, normalizeDateKey, normalizeMobileKey } from '../../../js/date-utils.js';
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-auth.js";
import { collection, query, where, limit, getDocs, getAggregateFromServer, sum, count, updateDoc, doc, deleteDoc, getDoc, runTransaction, serverTimestamp, setDoc, orderBy, documentId, startAfter } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js";
const esc=v=>String(v??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[m]));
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
const todayISO=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const currentIndiaTime=()=>new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date());

window.publicBookingRequestsCache={};
window.canReviewPublicBookingRequest=request=>
  Boolean(window.currentUser)&&window.canCarePerformAction?.('view-public-booking','view')&&window.canCarePerformAction?.('view-appointments','add')&&(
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
    const snapshot=await getDocs(query(collection(db,'booking_requests'),...scope,where('status','==','pending')));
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
        <div><div class="public-booking-request-name">${esc(request.name||'')}</div><div class="public-booking-request-meta">${esc(request.mobile||'')}<br>${esc(request.branch||'')} · ${formatDisplayDate(request.date)} ${esc(time)}${request.notes?`<br>Message: ${esc(request.notes)}`:''}</div></div>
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
    window.invalidateAppointmentBookingCache?.();
    delete window.publicBookingRequestsCache[requestId];
    await window.loadPublicBookingRequests();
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
onAuthStateChanged(auth,user=>{if(!user){window.publicBookingRequestsCache={};const list=document.getElementById('publicBookingList');if(list)list.replaceChildren();}});
