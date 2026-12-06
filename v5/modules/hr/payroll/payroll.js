import {auth,db} from '../../../js/firebase-config.js';
import {collection,getDocs,query,where,doc,runTransaction,serverTimestamp} from 'https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js';
import {sharedRead,readEmployees} from '../../../js/firebase-reads.js';
import {normalizeDateKey} from '../../../js/date-utils.js';
import {reserveNextDocumentIds} from '../../../js/document-ids.js';
import {ensureLedgerMaster} from '../../../js/ledger-master-service.js';
const root=document.getElementById('payroll-module');
if(root && window.currentUser?.role==='admin'){
const el=id=>root.querySelector('#'+id);
let people=[];
const render=()=>{const filter=el('payroll-filter').value;const list=el('payroll-directory');list.replaceChildren();for(const p of people.filter(p=>filter==='all'||p.type===filter)){const row=document.createElement('div');row.className='payroll-person';row.dataset.recordId=p.id;const name=document.createElement('strong');name.textContent=p.name;const meta=document.createElement('small');meta.textContent=[p.type==='staff'?'Employee':'Therapist',p.branch].filter(Boolean).join(' · ');row.append(name,meta);list.append(row);}};
el('payroll-filter').addEventListener('change',render);
el('payroll-add').onclick=()=>{el('payroll-draft').showModal();el('payroll-person').focus();};
el('payroll-close').onclick=()=>{el('payroll-draft').close();};
el('payroll-month').value=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit'}).format(new Date());
let selectedMonth=el('payroll-month').value;let seq=0;let attendanceSnapshot=null;
const loadAttendance=async()=>{const token=++seq;attendanceSnapshot=null;const person=people.find(p=>p.id===el('payroll-person').value);const box=el('payroll-attendance');if(!person){box.textContent='Select a person to view monthly attendance.';return;}box.textContent='Loading attendance…';try{const key=selectedMonth;const [y,m]=key.split('-').map(Number);const last=new Date(y,m,0).getDate();const type=person.type==='staff'?'staff':'therapist';const ids=[...new Set(person.legacyIds.map(String))];if(!person.branch||!ids.length)throw Error('Employee attendance identifiers are unavailable.');const requests=[];for(let i=0;i<ids.length;i+=30){const batch=ids.slice(i,i+30);requests.push(sharedRead(['payroll-attendance',person.branch,type,batch,key],()=>getDocs(query(collection(db,'daily_attendance'),where('branch','==',person.branch),where('empType','==',type),where('empId','in',batch),where('date','>=',key+'-01'),where('date','<=',key+'-'+last)))));}const snapshots=await Promise.all(requests);if(token!==seq)return;const days=new Map();for(const snap of snapshots)for(const d of snap.docs){const x=d.data();const date=normalizeDateKey(x.date);if(!date||!date.startsWith(key))continue;const old=days.get(date);const time=v=>v?.toMillis?.()||Date.parse(v||'')||0;if(!old||time(x.updatedAt||x.createdAt)>=time(old.updatedAt||old.createdAt))days.set(date,x);}const count=status=>[...days.values()].filter(x=>String(x.status).toLowerCase()===status).length;attendanceSnapshot={personId:person.id,month:key,present:count('present'),absent:count('absent'),half:count('half-day'),leave:count('leave'),recordCount:days.size};box.textContent='Attendance records: '+days.size+'\nPresent: '+count('present')+'  |  Absent: '+count('absent')+'\nHalf-day: '+count('half-day')+'  |  Leave: '+count('leave');}catch(e){if(token===seq)box.textContent='Attendance unavailable. Please retry.';}};
const todayParts=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',year:'numeric',month:'numeric'}).formatToParts(new Date());const nowYear=Number(todayParts.find(p=>p.type==='year').value),nowMonth=Number(todayParts.find(p=>p.type==='month').value);const currentFY=nowMonth<4?nowYear-1:nowYear;const cutoff=new Date(nowYear,nowMonth-2,1);const lastKey=cutoff.getFullYear()+'-'+String(cutoff.getMonth()+1).padStart(2,'0');const fySelect=el('payroll-fy');fySelect.replaceChildren();for(let y=Math.min(2025,currentFY);y<=currentFY;y++){const o=document.createElement('option');o.value=String(y);o.textContent=y+'–'+String(y+1).slice(-2);fySelect.append(o);}fySelect.value=String(currentFY);selectedMonth=lastKey;
const calendar=()=>{const fy=Number(fySelect.value),select=el('payroll-calendar');select.replaceChildren();for(let i=0;i<12;i++){const date=new Date(fy,3+i,1);const key=date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0');if(key>lastKey)continue;const o=document.createElement('option');o.value=key;o.textContent=date.toLocaleDateString('en-GB',{month:'long',year:'numeric'});select.append(o);}if(![...select.options].some(o=>o.value===selectedMonth))selectedMonth=select.options[select.options.length-1]?.value||'';select.value=selectedMonth;el('payroll-month').value=selectedMonth;el('payroll-add').disabled=!selectedMonth;if(!selectedMonth){const o=document.createElement('option');o.textContent='No completed months';o.value='';select.append(o);}select.disabled=!selectedMonth;};
fySelect.onchange=()=>{calendar();loadAttendance();loadPayroll();};el('payroll-calendar').onchange=()=>{selectedMonth=el('payroll-calendar').value;el('payroll-month').value=selectedMonth;loadAttendance();loadPayroll();};el('payroll-person').onchange=loadAttendance;calendar();
const calculate=()=>{const val=id=>Math.max(0,Number(el(id).value)||0);el('payroll-net').textContent=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(val('payroll-basic')+val('payroll-allowance')-val('payroll-deduction'));};
for(const id of ['payroll-basic','payroll-allowance','payroll-deduction'])el(id).addEventListener('input',calculate);
let payrollVersion=0;
const currency=n=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(n/100);
async function approvePayroll(id,button){
 const uid=auth.currentUser?.uid;
 if(!uid||window.currentUser?.role!=='admin'||button.disabled)return;
 if(!await (window.careConfirm ?? window.confirm.bind(window))('Approve payroll '+id+'? This does not record payment.'))return;
 if(auth.currentUser?.uid!==uid)return;
 button.disabled=true;
 try{const ref=doc(db,'payroll',id);await runTransaction(db,async tx=>{
 const snap=await tx.get(ref);if(!snap.exists()||snap.data().status!=='Draft')throw Error('Only a draft can be approved.');
 const d=snap.data();if(!Number.isSafeInteger(d.netPaise)||d.netPaise<0)throw Error('Invalid payroll amount.');
 tx.update(ref,{status:'Approved',approvedAt:serverTimestamp(),approvedBy:uid});
 });await loadPayroll();}catch(e){alert(e.message); }finally{button.disabled=false;}
}
async function recordPayrollPayment(id,button,mode,reference){
 const uid=auth.currentUser?.uid;
 if(!uid||window.currentUser?.role!=='admin'||button.disabled||!['Cash','Bank'].includes(mode))return;
 if(mode==='Bank'&&!reference.trim()){alert('Enter the bank payment reference.');return;}
 button.disabled=true;
 try{
 if(!await (window.careConfirm ?? window.confirm.bind(window))('Confirm salary '+id+' has already been paid via '+mode+'?'))return;
 if(auth.currentUser?.uid!==uid)throw Error('Account changed.');
 const [transactionId]=await reserveNextDocumentIds(db,'transactions','TRA',1,true);
 const ref=doc(db,'payroll',id),payment=doc(db,'transactions',transactionId);
 const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 await runTransaction(db,async tx=>{
 const [snap,existing]=await Promise.all([tx.get(ref),tx.get(payment)]);
 if(!snap.exists()||snap.data().status!=='Approved'||existing.exists())throw Error('Payroll is not approved, already paid, or transaction ID exists.');
 const d=snap.data();if(!Number.isSafeInteger(d.netPaise)||d.netPaise<=0||!d.branch||!d.masterId)throw Error('Invalid salary amount, branch or master link.');
 tx.set(payment,{id:transactionId,txnId:transactionId,type:'Payment',date,dateKey:date,branch:d.branch,name:d.name,mobile:'',mobileKey:'',mode,ref:reference.trim(),cashIn:0,cashOut:d.netPaise/100,notes:'Salary '+d.month+' · '+id,linkedPayrollId:id,masterId:d.masterId,createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
 tx.update(ref,{status:'Paid',paymentTransactionId:transactionId,paymentMode:mode,paymentReference:reference.trim(),paidAt:serverTimestamp(),paidBy:uid});
 });window.dispatchEvent(new Event('care:transactions-changed'));await loadPayroll();
 }catch(e){alert(e.message);}finally{button.disabled=false;}
}
async function cancelPayroll(id,button){
 const uid=auth.currentUser?.uid;if(!uid||window.currentUser?.role!=='admin'||button.disabled)return;
 const reason=window.prompt('Reason for cancelling '+id+' (unpaid payroll only):')?.trim();
 if(!reason||reason.length>300)return;
 button.disabled=true;
 try{await runTransaction(db,async tx=>{const ref=doc(db,'payroll',id),snap=await tx.get(ref);if(!snap.exists()||!['Draft','Approved'].includes(snap.data().status)||auth.currentUser?.uid!==uid)throw Error('Only unpaid payroll can be cancelled.');tx.update(ref,{status:'Cancelled',cancelReason:reason,cancelledAt:serverTimestamp(),cancelledBy:uid});});await loadPayroll();}catch(e){alert(e.message);}finally{button.disabled=false;}
}
async function reversePayroll(id,button){
 const uid=auth.currentUser?.uid;if(!uid||window.currentUser?.role!=='admin'||button.disabled)return;
 const reason=window.prompt('Reason for full salary recovery (maximum 300 characters):')?.trim();if(!reason||reason.length>300)return;
 const reference=window.prompt('Recovery receipt or bank reference:')?.trim();if(!reference||reference.length>150)return;
 if(!await (window.careConfirm ?? window.confirm.bind(window))('Confirm the full salary has actually been recovered through the original payment mode?'))return;
 button.disabled=true;
 try{if(auth.currentUser?.uid!==uid)throw Error('Account changed.');
 const [tid]=await reserveNextDocumentIds(db,'transactions','TRA',1,true);
 const ref=doc(db,'payroll',id),receipt=doc(db,'transactions',tid);
 const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 await runTransaction(db,async tx=>{const [snap,existing]=await Promise.all([tx.get(ref),tx.get(receipt)]);if(!snap.exists()||snap.data().status!=='Paid'||existing.exists())throw Error('Payroll is not eligible for reversal.');
 const d=snap.data(),original=await tx.get(doc(db,'transactions',d.paymentTransactionId));if(!original.exists()||original.data().linkedPayrollId!==id||original.data().cashOut!==d.netPaise/100||original.data().mode!==d.paymentMode||original.data().branch!==d.branch||original.data().type!=='Payment'||!Number.isSafeInteger(d.netPaise)||d.netPaise<=0)throw Error('Original payment does not reconcile.');
 tx.set(receipt,{id:tid,txnId:tid,type:'Receipt',date,dateKey:date,branch:d.branch,name:d.name,mobile:'',mobileKey:'',mode:d.paymentMode,ref:reference,cashIn:d.netPaise/100,cashOut:0,notes:'Salary recovery '+id,linkedPayrollId:id,reversesTransactionId:d.paymentTransactionId,masterId:d.masterId,createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
 tx.update(ref,{status:'Reversed',reversalTransactionId:tid,reversedAt:serverTimestamp(),reversedBy:uid,reversalReason:reason,reversalReference:reference});});window.dispatchEvent(new Event('care:transactions-changed'));await loadPayroll();
 }catch(e){alert(e.message);}finally{button.disabled=false;}
}
async function loadPayroll(){
 const v=++payrollVersion,uid=auth.currentUser?.uid,month=selectedMonth,list=el('payroll-records');
 list.replaceChildren();const tiles=root.querySelectorAll('.payroll-tile strong');tiles.forEach(t=>t.textContent='—');
 if(!uid||!month||window.currentUser?.role!=='admin')return;
 try{const snap=await sharedRead(['payroll-month',month],()=>getDocs(query(collection(db,'payroll'),where('month','==',month))));if(v!==payrollVersion||auth.currentUser?.uid!==uid)return;
 let net=0,deductions=0,paid=0;for(const item of snap.docs){const d=item.data();if(!['Cancelled','Reversed'].includes(d.status))net+=Number(d.netPaise)||0;if(d.status==='Paid')paid+=Number(d.netPaise)||0;if(!['Cancelled','Reversed'].includes(d.status))deductions+=Number(d.deductionPaise)||0;const row=document.createElement('div');row.className='payroll-person';row.dataset.recordId=item.id;row.textContent=[item.id,d.name,currency(d.netPaise),d.status||'Unknown'].join(' · ');if(d.status==='Draft'){const button=document.createElement('button');button.type='button';button.textContent='Approve';button.style.marginLeft='8px';button.onclick=()=>approvePayroll(item.id,button);row.append(button);}if(d.status==='Approved'){const mode=document.createElement('select');for(const value of ['Cash','Bank']){const option=document.createElement('option');option.value=value;option.textContent=value;mode.append(option);}const reference=document.createElement('input');reference.placeholder='Payment reference';reference.maxLength=150;const button=document.createElement('button');button.type='button';button.textContent='Record payment';button.onclick=()=>recordPayrollPayment(item.id,button,mode.value,reference.value);row.append(mode,reference,button);}if(['Approved','Paid'].includes(d.status)){const view=document.createElement('button');view.type='button';view.textContent='View Payslip';view.style.marginLeft='8px';view.onclick=async()=>{if(auth.currentUser?.uid!==uid||window.currentUser?.role!=='admin')return;view.disabled=true;try{await window.switchView('view-payroll-template');const target=document.getElementById('view-payroll-template');const input=target?.querySelector('#pt-payroll-id'),load=target?.querySelector('#pt-load');if(!target?.classList.contains('active')||!input||!load)throw Error('Payslip Studio is not ready. Open it and enter '+item.id);input.value=item.id;load.click();}catch(e){alert(e.message);}finally{view.disabled=false;}};row.append(view);}if(['Draft','Approved'].includes(d.status)){const cancel=document.createElement('button');cancel.type='button';cancel.textContent='Cancel payroll';cancel.onclick=()=>cancelPayroll(item.id,cancel);row.append(cancel);}if(d.status==='Paid'){const reverse=document.createElement('button');reverse.type='button';reverse.textContent='Record salary recovery';reverse.onclick=()=>reversePayroll(item.id,reverse);row.append(reverse);}if(d.status==='Reversed'){const info=document.createElement('small');info.textContent='Recovery: '+d.reversalTransactionId+' · '+d.reversalReason;row.append(info);}if(d.status==='Cancelled'){const reason=document.createElement('small');reason.textContent=d.cancelReason||'Cancelled';row.append(reason);}list.append(row);}
 [net,paid,net-paid,deductions].forEach((n,i)=>tiles[i].textContent=currency(n));
 }catch(e){if(v===payrollVersion&&auth.currentUser?.uid===uid)list.textContent='Unable to load payroll: '+e.message;}
}
el('payroll-save').onclick=async()=>{
 const btn=el('payroll-save'),status=el('payroll-save-status'),uid=auth.currentUser?.uid;
 if(btn.disabled||!uid||window.currentUser?.role!=='admin')return;
 const person=people.find(p=>p.id===el('payroll-person').value),month=selectedMonth;
 const amounts=['payroll-basic','payroll-allowance','payroll-deduction'].map(id=>Math.round(Number(el(id).value||0)*100));
 const [basicPaise,allowancePaise,deductionPaise]=amounts,netPaise=basicPaise+allowancePaise-deductionPaise;
 if(!person||!month||month>lastKey||amounts.some(n=>!Number.isSafeInteger(n)||n<0)||!Number.isSafeInteger(netPaise)||netPaise<0){status.textContent='Select a person and completed month, and enter valid salary amounts.';return;}
 const attendance=attendanceSnapshot?.personId===person.id&&attendanceSnapshot?.month===month?{...attendanceSnapshot}:null;
 btn.disabled=true;status.textContent='Saving draft…';
 try{const sourceId=person.id.slice(person.type.length+1),masterId=await ensureLedgerMaster(person.type,sourceId,person.name);
 const [id]=await reserveNextDocumentIds(db,'payroll','PAY',1,true);
 const ref=doc(db,'payroll',id),key=doc(db,'payroll_keys',encodeURIComponent(person.id+':'+month));
 if(auth.currentUser?.uid!==uid)throw Error('Account changed.');
 await runTransaction(db,async tx=>{const [existing,lock]=await Promise.all([tx.get(ref),tx.get(key)]);if(existing.exists()||lock.exists())throw Error('Payroll draft already exists for this employee and month.');tx.set(ref,{id,sourceCollection:person.type,sourceId,name:person.name,branch:person.branch,month,masterId,attendance,basicPaise,allowancePaise,deductionPaise,netPaise,status:'Draft',createdAt:serverTimestamp(),createdBy:uid});tx.set(key,{payrollId:id});});
 status.textContent='Saved '+id;await loadPayroll();
 }catch(e){status.textContent=e.message;}finally{btn.disabled=false;}
};
loadPayroll();
const types=['staff','therapists'];Promise.allSettled(types.map(t=>readEmployees(t,true,''))).then(results=>{if(!root.isConnected||window.currentUser?.role!=='admin')return;people=results.flatMap((r,i)=>r.status==='fulfilled'?r.value.docs.map(d=>({id:types[i]+':'+d.id,type:types[i],name:String(d.data().name||'Unnamed'),branch:String(d.data().branch||''),legacyIds:[d.id,d.data().id,d.data().empId,d.data().therapistId].filter(Boolean).map(String)})):[]).sort((a,b)=>a.name.localeCompare(b.name));for(const p of people){const opt=document.createElement('option');opt.value=p.id;opt.textContent=p.name+' · '+(p.type==='staff'?'Employee':'Therapist')+(p.branch?' · '+p.branch:'');el('payroll-person').append(opt);}el('payroll-directory-status').textContent=results.some(r=>r.status==='rejected')?'Some directory records could not be loaded.':people.length+' people';render();});
}
