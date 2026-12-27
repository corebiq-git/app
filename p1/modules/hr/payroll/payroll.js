import {auth,db} from '../../../js/firebase-config.js';
import {collection,getDocs,getDoc,query,where,doc,runTransaction,serverTimestamp} from 'https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js';
import {sharedRead,readEmployees,resolveRegisteredBranchId} from '../../../js/firebase-reads.js';
import {normalizeDateKey,legacyDateValues,chunkValues} from '../../../js/date-utils.js';
import {reserveNextDocumentIds} from '../../../js/document-ids.js';
import {ensureLedgerMaster} from '../../../js/ledger-master-service.js';

const root=document.getElementById('payroll-module');
if(root&&['admin','user'].includes(window.currentUser?.role)&&window.canCarePerformAction('view-payroll','view')){
  const isAdmin=window.currentUser.role==='admin';
  const userBranch=isAdmin?'':String(window.currentUser.branch||'');
  const el=id=>root.querySelector('#'+id);
  const people=[];
  let selectedPersonId='';
  let selectedMonth='';
  let attendanceSnapshot=null;
  let attendanceRequest=0;
  let payrollVersion=0;
  let payrollRecords=[];
  let editingPayrollId='';
  let savingDraft=false;
  let directoryStatus='Loading Staff and Therapists…';
  let directoryReady=false;
  let directoryIncomplete=false;
  let previewVersion=0;
  let previewRows=[];
  let previewLoaded=false;
  const previewOverrides=new Map();

  const todayParts=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',year:'numeric',month:'numeric'}).formatToParts(new Date());
  const currentYear=Number(todayParts.find(part=>part.type==='year').value);
  const currentMonth=Number(todayParts.find(part=>part.type==='month').value);
  const currentKey=currentYear+'-'+String(currentMonth).padStart(2,'0');
  const indiaToday=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const lastCompletedDate=new Date(currentYear,currentMonth-2,1);
  const lastKey=lastCompletedDate.getFullYear()+'-'+String(lastCompletedDate.getMonth()+1).padStart(2,'0');
  const monthName=(key)=>{if(!key)return '';const [year,month]=key.split('-').map(Number);return new Date(year,month-1,1).toLocaleDateString('en-GB',{month:'long',year:'numeric'});};
  const currency=paise=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format((Number(paise)||0)/100);
  const amountPaise=id=>Math.round((Number(el(id).value)||0)*100);
  const validAmount=id=>Number.isFinite(Number(el(id).value||0))&&Number(el(id).value||0)>=0;

  function yearsFor(select){
    select.replaceChildren();
    for(let year=Math.min(2025,currentYear);year<=currentYear;year++)select.add(new Option(String(year),String(year)));
  }

  function fillMonths(select,year,preferred=''){
    select.replaceChildren();
    for(let month=1;month<=12;month++){
      const key=String(year)+'-'+String(month).padStart(2,'0');
      if(key>(select.id==='payroll-calendar'?currentKey:lastKey))continue;
      select.add(new Option(new Date(Number(year),month-1,1).toLocaleDateString('en-GB',{month:'long'}),key));
    }
    if(preferred&&[...select.options].some(option=>option.value===preferred))select.value=preferred;
    else select.selectedIndex=select.options.length-1;
    select.disabled=!select.options.length;
  }

  function setDraftMonth(key){
    if(!key)return;
    const [year]=key.split('-');
    el('payroll-draft-year').value=year;
    fillMonths(el('payroll-draft-month'),year,key);
  }

  function draftMonthKey(){return el('payroll-draft-month').value||'';}

  function initPeriodSelectors(){
    yearsFor(el('payroll-year'));
    yearsFor(el('payroll-draft-year'));
    el('payroll-year').value=currentKey.slice(0,4);
    fillMonths(el('payroll-calendar'),el('payroll-year').value,currentKey);
    selectedMonth=el('payroll-calendar').value||'';
    setDraftMonth(selectedMonth===currentKey?lastKey:selectedMonth);
    el('payroll-period-label').textContent=monthName(selectedMonth);
  }

  function applyPayrollFilters(){
    const term=el('payroll-search').value.trim().toLowerCase();
    const status=el('payroll-status-filter').value;
    root.querySelectorAll('#payroll-preview-rows .payroll-preview-person').forEach(row=>{
      row.hidden=Boolean(term&&!row.dataset.search.includes(term));
    });
    root.querySelectorAll('#payroll-records .payroll-person').forEach(row=>{
      row.hidden=Boolean((term&&!row.textContent.toLowerCase().includes(term))||(status&&row.dataset.status!==status));
    });
  }

  function choosePerson(person){
    selectedPersonId=person.id;
    el('payroll-person-search').value=person.label;
    el('payroll-person-search').setAttribute('aria-expanded','false');
    el('payroll-person-options').hidden=true;
    el('payroll-person-options').replaceChildren();
    loadAttendance();
  }

  function renderPersonOptions(){
    const queryText=selectedPersonId?'':el('payroll-person-search').value.trim().toLowerCase();
    const options=el('payroll-person-options');
    options.replaceChildren();
    const matching=people.filter(person=>!queryText||person.label.toLowerCase().includes(queryText)||person.name.toLowerCase().includes(queryText)||person.branch.toLowerCase().includes(queryText));
    for(const person of matching.slice(0,30)){
      const button=document.createElement('button');
      button.type='button';
      button.setAttribute('role','option');
      button.setAttribute('aria-selected',String(person.id===selectedPersonId));
      button.append(document.createTextNode(person.name));
      const meta=document.createElement('small');
      meta.textContent=[person.type==='staff'?'Staff':'Therapist',person.branch].filter(Boolean).join(' · ');
      button.append(meta);
      button.addEventListener('click',()=>choosePerson(person));
      options.append(button);
    }
    if(!matching.length){
      const empty=document.createElement('div');
      empty.className='payroll-empty';
      empty.textContent=people.length?'No staff or therapist matches.':directoryStatus;
      options.append(empty);
    }
    options.hidden=false;
    el('payroll-person-search').setAttribute('aria-expanded','true');
  }

  function updateCalculation(){
    const snapshot=attendanceSnapshot&&attendanceSnapshot.personId===selectedPersonId&&attendanceSnapshot.month===draftMonthKey()?attendanceSnapshot:null;
    const payableUnits=snapshot?snapshot.present+(snapshot.half*0.5):0;
    const dailyWagePaise=validAmount('payroll-daily-wage')?amountPaise('payroll-daily-wage'):0;
    const basicPaise=Math.round(dailyWagePaise*payableUnits);
    const allowancePaise=validAmount('payroll-allowance')?amountPaise('payroll-allowance'):0;
    const deductionPaise=validAmount('payroll-deduction')?amountPaise('payroll-deduction'):0;
    const netPaise=basicPaise+allowancePaise-deductionPaise;
    el('payroll-attendance-count').textContent=snapshot?payableUnits+' days':'—';
    el('payroll-daily-display').textContent=currency(dailyWagePaise);
    el('payroll-calculated').textContent=currency(basicPaise);
    el('payroll-net').textContent=currency(netPaise);
    el('payroll-calculated').dataset.payableUnits=String(payableUnits);
    if(!savingDraft)el('payroll-save').disabled=!snapshot||!selectedPersonId;
    return {snapshot,payableUnits,dailyWagePaise,basicPaise,allowancePaise,deductionPaise,netPaise};
  }

  async function loadAttendance(){
    const request=++attendanceRequest;
    attendanceSnapshot=null;
    const person=people.find(entry=>entry.id===selectedPersonId);
    const box=el('payroll-attendance');
    if(!person){box.textContent='Select a person to view monthly attendance.';updateCalculation();return;}
    const key=draftMonthKey();
    if(!key){box.textContent='Select a completed salary month.';updateCalculation();return;}
    box.textContent='Loading attendance…';
    updateCalculation();
    try{
      const [year,month]=key.split('-').map(Number);
      const lastDay=String(new Date(year,month,0).getDate()).padStart(2,'0');
      const types=person.type==='staff'?['Staff','staff']:['Therapist','therapist','therapists'];
      const ids=[...new Set(person.legacyIds.map(String))];
      if(!person.branch||!ids.length)throw Error('Employee attendance identifiers are unavailable.');
      const requests=[];
      for(const type of types)for(let index=0;index<ids.length;index+=30){
        const batch=ids.slice(index,index+30);
        requests.push(sharedRead(['payroll-attendance',person.branch,type,batch,key],()=>getDocs(query(
          collection(db,'daily_attendance'),
          where('branch','==',person.branch),
          where('empType','==',type),
          where('empId','in',batch),
          where('date','>=',key+'-01'),
          where('date','<=',key+'-'+lastDay)
        ))));
      }
      const snapshots=await Promise.all(requests);
      if(request!==attendanceRequest||selectedPersonId!==person.id||draftMonthKey()!==key||!root.isConnected)return;
      const days=new Map();
      for(const snapshot of snapshots)for(const item of snapshot.docs){
        const data=item.data();
        const date=normalizeDateKey(data.date);
        if(!date||!date.startsWith(key))continue;
        const previous=days.get(date);
        const timestamp=value=>value?.toMillis?.()||Date.parse(value||'')||0;
        if(!previous||timestamp(data.updatedAt||data.createdAt)>=timestamp(previous.updatedAt||previous.createdAt))days.set(date,data);
      }
      const count=status=>[...days.values()].filter(data=>String(data.status||'').toLowerCase()===status).length;
      attendanceSnapshot={
        personId:person.id,month:key,
        present:count('present'),absent:count('absent'),half:count('half-day'),leave:count('leave'),recordCount:days.size
      };
      attendanceSnapshot.payableUnits=attendanceSnapshot.present+attendanceSnapshot.half*0.5;
      box.textContent='Attendance: '+attendanceSnapshot.recordCount+' days\nPresent: '+attendanceSnapshot.present+' · Half-day: '+attendanceSnapshot.half+' · Absent: '+attendanceSnapshot.absent+' · Leave: '+attendanceSnapshot.leave+'\nPayable attendance: '+attendanceSnapshot.payableUnits+' days';
      updateCalculation();
    }catch(error){
      if(request===attendanceRequest){box.textContent='Attendance unavailable. '+(error.message||'Please retry.');updateCalculation();}
    }
  }

  async function approvePayroll(id,button){
    const uid=auth.currentUser?.uid;
    if(!uid||!isAdmin||button.disabled)return;
    button.disabled=true;
    if(!await (window.careConfirm??window.confirm.bind(window))('Approve payroll '+id+'? This does not record payment.')){button.disabled=false;return;}
    if(auth.currentUser?.uid!==uid){button.disabled=false;return;}
    try{
      const reference=doc(db,'payroll',id);
      const initial=await getDoc(reference);
      if(!initial.exists()||initial.data().status!=='Draft')throw Error('Only a draft can be approved.');
      const data=initial.data();
      if(!Number.isSafeInteger(data.netPaise)||data.netPaise<=0)throw Error('Payroll must have a positive net salary before approval. Edit the draft first.');
      const masterId=data.masterId||await ensureLedgerMaster(data.sourceCollection,data.sourceId,data.name);
      await runTransaction(db,async transaction=>{
        const snapshot=await transaction.get(reference);
        if(!snapshot.exists()||snapshot.data().status!=='Draft'||snapshot.data().sourceId!==data.sourceId||snapshot.data().sourceCollection!==data.sourceCollection||['netPaise','basicPaise','dailyWagePaise','attendanceUnits','allowancePaise','deductionPaise','branch','month'].some(key=>snapshot.data()[key]!==data[key]))throw Error('This payroll draft changed before approval. Reload and review it.');
        transaction.update(reference,{status:'Approved',masterId,approvedAt:serverTimestamp(),approvedBy:uid});
      });
      alert(`Payroll approved successfully!\nPayroll ID: ${id}`);
      await loadPayroll();
    }catch(error){alert(error.message);}finally{button.disabled=false;}
  }

  async function recordPayrollPayment(id,button,mode,referenceText){
    const uid=auth.currentUser?.uid;
    if(!uid||!isAdmin||button.disabled||!['Cash','Bank'].includes(mode))return;
    if(mode==='Bank'&&!referenceText.trim()){alert('Enter the bank payment reference.');return;}
    button.disabled=true;
    try{
      if(!await (window.careConfirm??window.confirm.bind(window))('Confirm salary '+id+' has already been paid via '+mode+'?'))return;
      if(auth.currentUser?.uid!==uid)throw Error('Account changed.');
      const preview=await getDoc(doc(db,'payroll',id));
      if(!preview.exists()||typeof preview.data().branch!=='string')throw Error('Payroll branch is unavailable.');
      const expectedBranch=preview.data().branch;
      const verifiedBranchId=await resolveRegisteredBranchId(expectedBranch);
      if(preview.data().branchId&&preview.data().branchId!==verifiedBranchId)throw Error('Payroll branch ID conflicts with registered branch.');
      const [transactionId]=await reserveNextDocumentIds(db,'transactions','TRA',1,true);
      const payrollRef=doc(db,'payroll',id),paymentRef=doc(db,'transactions',transactionId);
      const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
      await runTransaction(db,async transaction=>{
        const [snapshot,existing]=await Promise.all([transaction.get(payrollRef),transaction.get(paymentRef)]);
        if(!snapshot.exists()||snapshot.data().status!=='Approved'||existing.exists())throw Error('Payroll is not approved, already paid, or transaction ID exists.');
        const data=snapshot.data();
        if(data.branch!==expectedBranch||(data.branchId&&data.branchId!==verifiedBranchId))throw Error('Payroll branch changed; reload before paying.');
        if(!Number.isSafeInteger(data.netPaise)||data.netPaise<=0||!data.branch||!data.masterId)throw Error('Invalid salary amount, branch or master link.');
        transaction.set(paymentRef,{id:transactionId,txnId:transactionId,type:'Payment',date,dateKey:date,branch:data.branch,branchId:verifiedBranchId,name:data.name,mobile:'',mobileKey:'',mode,ref:referenceText.trim(),cashIn:0,cashOut:data.netPaise/100,notes:'Salary '+data.month+' · '+id,linkedPayrollId:id,masterId:data.masterId,createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
        transaction.update(payrollRef,{status:'Paid',paymentTransactionId:transactionId,paymentMode:mode,paymentReference:referenceText.trim(),paidAt:serverTimestamp(),paidBy:uid});
      });
      alert(`Payroll payment saved successfully!\nPayroll ID: ${id}\nTransaction ID: ${transactionId}`);
      window.dispatchEvent(new Event('care:transactions-changed'));
      await loadPayroll();
    }catch(error){alert(error.message);}finally{button.disabled=false;}
  }

  async function cancelPayroll(id,button){
    const uid=auth.currentUser?.uid;
    if(!uid||!isAdmin||button.disabled)return;
    const reason=window.prompt('Reason for cancelling '+id+' (unpaid payroll only):')?.trim();
    if(!reason||reason.length>300)return;
    button.disabled=true;
    try{
      await runTransaction(db,async transaction=>{
        const reference=doc(db,'payroll',id),snapshot=await transaction.get(reference);
        if(!snapshot.exists()||!['Draft','Approved'].includes(snapshot.data().status)||auth.currentUser?.uid!==uid)throw Error('Only unpaid payroll can be cancelled.');
        transaction.update(reference,{status:'Cancelled',cancelReason:reason,cancelledAt:serverTimestamp(),cancelledBy:uid});
      });
      await loadPayroll();
    }catch(error){alert(error.message);}finally{button.disabled=false;}
  }

  async function reversePayroll(id,button){
    const uid=auth.currentUser?.uid;
    if(!uid||!isAdmin||button.disabled)return;
    const reason=window.prompt('Reason for full salary recovery (maximum 300 characters):')?.trim();
    if(!reason||reason.length>300)return;
    const referenceText=window.prompt('Recovery receipt or bank reference:')?.trim();
    if(!referenceText||referenceText.length>150)return;
    if(!await (window.careConfirm??window.confirm.bind(window))('Confirm the full salary has actually been recovered through the original payment mode?'))return;
    button.disabled=true;
    try{
      if(auth.currentUser?.uid!==uid)throw Error('Account changed.');
      const preview=await getDoc(doc(db,'payroll',id));
      if(!preview.exists()||typeof preview.data().branch!=='string')throw Error('Payroll branch is unavailable.');
      const expectedBranch=preview.data().branch;
      const verifiedBranchId=await resolveRegisteredBranchId(expectedBranch);
      if(preview.data().branchId&&preview.data().branchId!==verifiedBranchId)throw Error('Payroll branch ID conflicts with registered branch.');
      const [transactionId]=await reserveNextDocumentIds(db,'transactions','TRA',1,true);
      const payrollRef=doc(db,'payroll',id),receiptRef=doc(db,'transactions',transactionId);
      const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
      await runTransaction(db,async transaction=>{
        const [snapshot,existing]=await Promise.all([transaction.get(payrollRef),transaction.get(receiptRef)]);
        if(!snapshot.exists()||snapshot.data().status!=='Paid'||existing.exists())throw Error('Payroll is not eligible for reversal.');
        const data=snapshot.data();
        if(data.branch!==expectedBranch||(data.branchId&&data.branchId!==verifiedBranchId))throw Error('Payroll branch changed; reload before recovery.');
        const original=await transaction.get(doc(db,'transactions',data.paymentTransactionId));
        if(!original.exists()||original.data().linkedPayrollId!==id||original.data().cashOut!==data.netPaise/100||original.data().mode!==data.paymentMode||original.data().branch!==data.branch||original.data().type!=='Payment'||!Number.isSafeInteger(data.netPaise)||data.netPaise<=0)throw Error('Original payment does not reconcile.');
        transaction.set(receiptRef,{id:transactionId,txnId:transactionId,type:'Receipt',date,dateKey:date,branch:data.branch,branchId:verifiedBranchId,name:data.name,mobile:'',mobileKey:'',mode:data.paymentMode,ref:referenceText,cashIn:data.netPaise/100,cashOut:0,notes:'Salary recovery '+id,linkedPayrollId:id,reversesTransactionId:data.paymentTransactionId,masterId:data.masterId,createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
        transaction.update(payrollRef,{status:'Reversed',reversalTransactionId:transactionId,reversedAt:serverTimestamp(),reversedBy:uid,reversalReason:reason,reversalReference:referenceText});
      });
      alert(`Payroll reversal saved successfully!\nPayroll ID: ${id}\nTransaction ID: ${transactionId}`);
      window.dispatchEvent(new Event('care:transactions-changed'));
      await loadPayroll();
    }catch(error){alert(error.message);}finally{button.disabled=false;}
  }

  function actionButton(label,icon,handler){
    const button=document.createElement('button');
    button.type='button';
    button.className='payroll-icon-action';
    button.title=label;
    button.setAttribute('aria-label',label);
    button.innerHTML=icon;
    button.addEventListener('click',handler);
    return button;
  }

  async function deleteDraftPayroll(item,button){
    if(button.disabled||!window.canCarePerformAction('view-payroll','delete'))return;
    if(!await (window.careConfirm??window.confirm.bind(window))('Delete draft payroll '+item.id+'?'))return;
    button.disabled=true;
    try{
      await runTransaction(db,async transaction=>{
        const payrollRef=doc(db,'payroll',item.id);
        const snapshot=await transaction.get(payrollRef);
        if(!snapshot.exists()||snapshot.data().status!=='Draft'||(!isAdmin&&snapshot.data().branch!==userBranch))throw Error('Only an unapproved payroll draft in your assigned branch can be deleted.');
        const keyRef=doc(db,'payroll_keys',encodeURIComponent(snapshot.data().sourceCollection+':'+snapshot.data().sourceId+':'+snapshot.data().month));
        const key=await transaction.get(keyRef);
        transaction.delete(payrollRef);
        if(key.exists()&&key.data().payrollId===item.id)transaction.delete(keyRef);
      });
      await loadPayroll();
    }catch(error){alert(error.message);}finally{button.disabled=false;}
  }


  const reportHeaders=['Payroll ID','Employee','Designation','Branch','Month','Status','Present','Half-day','Absent','Leave','Payable days','Daily rate (INR)','Basic (INR)','Allowances (INR)','Gross (INR)','Deductions (INR)','Net (INR)'];
  let reportRows=[];
  const reportAllowed=()=>isAdmin&&window.currentUser?.role==='admin'&&Boolean(auth.currentUser?.uid);
  const decimal=p=>(p/100).toFixed(2);
  function reportValues(item){
    const d=item.data,a=d.attendance||{};
    return [item.id,d.name||'',d.sourceCollection==='staff'?'Staff':'Therapist',d.branch||'',d.month,d.status,a.present??'',a.half??'',a.absent??'',a.leave??'',d.attendanceUnits??a.payableUnits??'',Number.isSafeInteger(d.dailyWagePaise)?decimal(d.dailyWagePaise):'',decimal(d.basicPaise),decimal(d.allowancePaise),decimal(d.basicPaise+d.allowancePaise),decimal(d.deductionPaise),decimal(d.netPaise)];
  }
  function renderReports(){
    const panel=el('payroll-reports'),list=el('payroll-report-list');
    panel.hidden=!reportAllowed()||selectedMonth===currentKey;
    list.replaceChildren();
    reportRows=panel.hidden?[]:payrollRecords.filter(x=>x.data.month===selectedMonth&&['Approved','Paid'].includes(x.data.status));
    const valid=reportRows.every(({data:d})=>[d.basicPaise,d.allowancePaise,d.deductionPaise,d.netPaise].every(Number.isSafeInteger)&&d.basicPaise+d.allowancePaise-d.deductionPaise===d.netPaise);
    el('payroll-report-month').textContent=monthName(selectedMonth);
    el('payroll-report-pdf').disabled=el('payroll-report-csv').disabled=!reportRows.length||!valid;
    if(!valid){list.textContent='A payroll amount does not reconcile. Correct the record before exporting.';return;}
    if(!reportRows.length){list.textContent='No approved or paid payrolls for this month.';return;}
    for(const item of reportRows){
      const row=document.createElement('div');row.className='payroll-preview-net';
      const label=document.createElement('span');label.textContent=item.data.name+' · '+currency(item.data.netPaise);
      const button=document.createElement('button');button.type='button';button.className='payroll-light';button.textContent='Payslip';
      button.onclick=async()=>{try{if(!reportAllowed())return;await window.switchView('view-payroll-template');const template=document.querySelector('#view-payroll-template.active #payroll-template-module');if(!template?.loadPayrollRecord)throw Error('Payslip template unavailable.');await template.loadPayrollRecord(item.id);}catch(e){alert(e.message);}};
      row.append(label,button);list.append(row);
    }
    const total=document.createElement('strong');total.textContent='Total net salary: '+currency(reportRows.reduce((sum,x)=>sum+x.data.netPaise,0));list.append(total);
  }
  function statementRows(){
    const total=Array(reportHeaders.length).fill('');total[0]='TOTAL';
    for(const i of [12,13,14,15,16])total[i]=decimal(reportRows.reduce((sum,x)=>sum+Math.round(Number(reportValues(x)[i])*100),0));
    return [reportHeaders,...reportRows.map(reportValues),total];
  }
  el('payroll-report-csv').onclick=()=>{
    if(!reportAllowed()||el('payroll-report-csv').disabled)return;
    const cell=v=>{let s=String(v??'');if(/^[\\s]*[=+@-]/.test(s)&&!/^[-]?\\d+(?:\\.\\d+)?$/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
    const csv='\\uFEFF'+statementRows().map(row=>row.map(cell).join(',')).join('\\r\\n');
    const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='salary-statement-'+selectedMonth+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  el('payroll-report-pdf').onclick=()=>{
    if(!reportAllowed()||el('payroll-report-pdf').disabled)return;
    const w=window.open('','_blank');if(!w){alert('Allow popups to print the salary statement.');return;}
    const d=w.document;d.title='Salary statement '+selectedMonth;
    const style=d.createElement('style');style.textContent='@page{size:A4 landscape;margin:10mm}body{font:11px Arial;color:#222}table{border-collapse:collapse;width:100%}th,td{border:1px solid #bbb;padding:5px;text-align:left;overflow-wrap:anywhere}thead{display:table-header-group}tr{break-inside:avoid}th{background:#eee}';d.head.append(style);
    const title=d.createElement('h2');title.textContent='Monthly Salary Statement · '+monthName(selectedMonth);d.body.append(title);
    const table=d.createElement('table');const head=table.createTHead(),body=table.createTBody();
    statementRows().forEach((values,i)=>{const tr=(i?body:head).insertRow();values.forEach(value=>{const td=d.createElement(i?'td':'th');td.textContent=String(value??'');tr.append(td);});});d.body.append(table);
    w.opener=null;w.focus();w.print();
  };

  function renderPayrollRows(){
    renderReports();
    const list=el('payroll-records');
    list.replaceChildren();
    if(!payrollRecords.length){
      const empty=document.createElement('p');
      empty.className='payroll-empty';
      empty.textContent='No saved payrolls for '+monthName(selectedMonth)+'.';
      list.append(empty);
      return;
    }
    for(const item of payrollRecords){
      const data=item.data;
      const row=document.createElement('article');
      row.className='payroll-person';
      row.dataset.recordId=item.id;
      row.dataset.status=data.status||'Unknown';
      const top=document.createElement('div');
      top.className='payroll-record-top';
      const title=document.createElement('div');
      title.className='payroll-record-title';
      const name=document.createElement('strong');
      name.textContent=data.name||'Unnamed employee';
      const detail=document.createElement('small');
      detail.textContent=[item.id,data.sourceCollection==='staff'?'Staff':'Therapist',data.branch,monthName(data.month)].filter(Boolean).join(' · ');
      title.append(name,detail);
      const status=document.createElement('span');
      status.className='payroll-status';
      status.dataset.status=data.status||'Unknown';
      status.textContent=data.status||'Unknown';
      top.append(title,status);
      const bottom=document.createElement('div');
      bottom.className='payroll-record-bottom';
      const amount=document.createElement('span');
      amount.className='payroll-amount';
      amount.textContent='Net salary · '+currency(data.netPaise);
      const actions=document.createElement('div');
      actions.className='payroll-record-actions';
      if(data.status==='Draft'){
        actions.dataset.layout='draft';
        if(isAdmin){
          const approve=document.createElement('button');
          approve.type='button';approve.textContent='Approve';approve.className='payroll-filled';approve.setAttribute('aria-label','Approve');approve.addEventListener('click',()=>approvePayroll(item.id,approve));
          actions.append(approve);
        }
        if(window.canCarePerformAction('view-payroll','edit')){
          const edit=document.createElement('button');edit.type='button';edit.textContent='Edit';edit.className='payroll-outlined';edit.setAttribute('aria-label','Edit draft');edit.addEventListener('click',()=>editDraft(item));actions.append(edit);
        }
        if(window.canCarePerformAction('view-payroll','delete')){
          const remove=document.createElement('button');remove.type='button';remove.textContent='Delete';remove.className='payroll-danger';remove.setAttribute('aria-label','Delete draft');remove.addEventListener('click',()=>deleteDraftPayroll(item,remove));actions.append(remove);
        }
      }
      if(data.status==='Approved'&&isAdmin){
        const mode=document.createElement('select');mode.setAttribute('aria-label','Payment method');
        for(const value of ['Cash','Bank'])mode.add(new Option(value,value));
        const reference=document.createElement('input');reference.placeholder='Payment reference';reference.maxLength=150;reference.setAttribute('aria-label','Payment reference');
        const payment=document.createElement('button');payment.type='button';payment.textContent='Record payment';payment.className='payroll-filled';payment.setAttribute('aria-label','Record payment');payment.addEventListener('click',()=>recordPayrollPayment(item.id,payment,mode.value,reference.value));
        actions.append(mode,reference,payment);
      }
      if(isAdmin&&['Approved','Paid'].includes(data.status)){
        const view=actionButton('View payslip','<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/></svg>',async()=>{
          const uid=auth.currentUser?.uid;
          if(!uid||window.currentUser?.role!=='admin')return;
          view.disabled=true;
          try{
            await window.switchView('view-payroll-template');
            const target=document.getElementById('view-payroll-template');
            const template=target?.querySelector('#payroll-template-module');
            if(!target?.classList.contains('active')||!template?.loadPayrollRecord)throw Error('Payslip template is not ready.');
            await template.loadPayrollRecord(item.id);
          }catch(error){alert(error.message);}finally{view.disabled=false;}
        });
        actions.append(view);
      }
      if(isAdmin&&['Draft','Approved'].includes(data.status)){
        const cancel=document.createElement('button');cancel.type='button';cancel.textContent='Cancel';cancel.className='payroll-light';cancel.setAttribute('aria-label','Cancel');cancel.addEventListener('click',()=>cancelPayroll(item.id,cancel));actions.append(cancel);
      }
      if(isAdmin&&data.status==='Paid'){
        const reverse=document.createElement('button');reverse.type='button';reverse.textContent='Record recovery';reverse.className='payroll-outlined';reverse.setAttribute('aria-label','Record recovery');reverse.addEventListener('click',()=>reversePayroll(item.id,reverse));actions.append(reverse);
      }
      if(data.status==='Reversed'||data.status==='Cancelled'){
        const note=document.createElement('small');note.textContent=data.status==='Reversed'?'Recovery: '+(data.reversalTransactionId||'—')+' · '+(data.reversalReason||''):(data.cancelReason||'Cancelled');
        actions.append(note);
      }
      const breakdown=document.createElement('small');breakdown.textContent='Basic '+currency(data.basicPaise)+' · Allowances '+currency(data.allowancePaise)+' · Deductions '+currency(data.deductionPaise)+(data.paymentTransactionId?' · Payment '+data.paymentTransactionId:'');
      bottom.append(amount,actions);
      row.append(top,breakdown,bottom);
      list.append(row);
    }
    applyPayrollFilters();
  }


  // Read-only accrual: branch-scoped attendance, no payroll/ledger writes.
function normalizeEmployeeType(value){const type=String(value||'').trim().toLowerCase();return type==='therapist'||type==='therapists'?'therapists':type==='staff'?'staff':'';}

function normalizePayrollBranch(value){return String(value||'').trim().toLowerCase();}

function summarizePreviewAttendance(records,first,through,people,normalizeDateKey){
 const aliases=new Map(),groups=new Map();
 for(const person of people){
  groups.set(person.id,new Map());
  const type=normalizeEmployeeType(person.type),branch=normalizePayrollBranch(person.branch);
  if(!type||!branch)continue;
  for(const id of new Set(person.legacyIds.map(String))){
   if(!id)continue;
   const key=JSON.stringify([branch,type,id]);
   if(aliases.has(key)&&aliases.get(key)!==person.id)aliases.set(key,null);
   else if(!aliases.has(key))aliases.set(key,person.id);
  }
 }
 let unmatched=0;
 const timestamp=value=>value?.toMillis?.()||Date.parse(value||'')||0;
 for(const data of records){
  const date=normalizeDateKey(data.date);
  if(!date||date<first||date>through)continue;
  const type=normalizeEmployeeType(data.empType),branch=normalizePayrollBranch(data.branch);
  const id=type&&branch&&data.empId?aliases.get(JSON.stringify([branch,type,String(data.empId)])):null;
  if(!id){unmatched++;continue;}
  const days=groups.get(id),previous=days.get(date);
  if(!previous||timestamp(data.updatedAt||data.createdAt)>=timestamp(previous.updatedAt||previous.createdAt))days.set(date,data);
 }
 return {groups,unmatched};
}

  function previewAmount(row){
    if(row.recordCount===0)return null;
    if(!Number.isSafeInteger(row.rate)||row.rate<=0||!Number.isSafeInteger(row.allowance)||row.allowance<0||!Number.isSafeInteger(row.deduction)||row.deduction<0)return null;
    const basic=Math.round(row.rate*row.units),net=basic+row.allowance-row.deduction;
    return Number.isSafeInteger(basic)&&Number.isSafeInteger(net)&&net>=0?{basic,net}:null;
  }

  function updatePreviewTotal(){
    const calculated=previewRows.map(previewAmount).filter(Boolean);
    const total=calculated.reduce((sum,item)=>sum+item.net,0);
    el('payroll-preview-total').textContent=calculated.length?currency(total):'—';
    const noAttendance=previewRows.filter(row=>row.recordCount===0).length;
    const missingRate=previewRows.filter(row=>!Number.isSafeInteger(row.rate)||row.rate<=0).length;
    el('payroll-preview-coverage').textContent=calculated.length+' of '+previewRows.length+' employees calculated'+(noAttendance?' · '+noAttendance+' without matched attendance':'')+(missingRate?' · '+missingRate+' without a valid wage rate':'')+(directoryIncomplete?' · directory incomplete':'');
  }

  function renderPreviewRows(){
    const list=el('payroll-preview-rows');
    list.replaceChildren();
    for(const item of previewRows.filter(item=>item.recordCount>0)){
      const row=document.createElement('article');
      row.className='payroll-preview-person';
      row.dataset.search=item.person.label.toLowerCase();
      const name=document.createElement('h4');name.textContent=item.person.name;
      const meta=document.createElement('small');meta.className='payroll-preview-meta';meta.textContent=[item.person.type==='staff'?'Staff':'Therapist',item.person.branch].filter(Boolean).join(' · ');
      const stats=document.createElement('div');stats.className='payroll-preview-stats';
      for(const [label,value] of [['Present',item.present],['Half-day',item.half],['Absent',item.absent],['Leave',item.leave]]){
        const cell=document.createElement('div'),caption=document.createElement('small'),count=document.createElement('strong');caption.textContent=label;count.textContent=String(value);cell.append(caption,count);stats.append(cell);
      }
      const info=document.createElement('small');info.className='payroll-preview-meta';
      const details=document.createElement('details'),summary=document.createElement('summary');summary.textContent='Rate & adjustments';
      const inputs=document.createElement('div');inputs.className='payroll-preview-inputs';
      const net=document.createElement('div');net.className='payroll-preview-net';
      const label=document.createElement('span');label.textContent='Est. net salary';
      const amount=document.createElement('strong');net.append(label,amount);
      const refresh=()=>{
        const result=previewAmount(item);
        info.textContent=item.units+' payable days · '+item.recordCount+' recorded days · '+(item.rate>0?currency(item.rate)+'/day · '+item.rateSource:'Daily wage not set');
        amount.textContent=result?currency(result.net):(item.recordCount===0?'No attendance recorded':item.rate>0?'Check amounts':'Rate required');
      };
      for(const [field,title] of [['rate','Daily wage (₹)'],['allowance','Allowances (₹)'],['deduction','Deductions (₹)']]){
        const inputLabel=document.createElement('label');inputLabel.textContent=title;
        const input=document.createElement('input');input.type='number';input.min='0';input.step='0.01';input.inputMode='decimal';
        input.setAttribute('aria-label',item.person.name+' '+title);
        input.value=item[field]==null?'':String(item[field]/100);
        input.addEventListener('input',()=>{
          const raw=input.value.trim(),n=Number(raw),paise=Math.round(n*100);
          item[field]=raw&&Number.isSafeInteger(paise)&&n>=0?paise:(field==='rate'||raw?null:0);
          if(field==='rate')item.rateSource='Manual preview rate';
          const override=previewOverrides.get(item.person.id)||{};
          override[field]=item[field];if(field==='rate')override.rateSource=item.rateSource;
          previewOverrides.set(item.person.id,override);refresh();updatePreviewTotal();
        });
        inputLabel.append(input);inputs.append(inputLabel);
      }
      details.append(summary,inputs);if(!item.rate)details.open=true;
      row.append(name,meta,stats,info,net,details);list.append(row);refresh();
    }
    updatePreviewTotal();applyPayrollFilters();
  }

  async function loadCurrentPreview(){
    const version=++previewVersion,uid=auth.currentUser?.uid,profile=window.currentUser;
    const through=indiaToday(),first=currentKey+'-01';
    const box=el('payroll-preview-status'),button=el('payroll-preview-refresh');
    el('payroll-preview-period').textContent=monthName(currentKey)+' · through '+through.split('-').reverse().join('-')+' (IST)';
    if(!directoryReady){box.textContent='Loading employee directory…';return;}
    if(!uid||!profile||(!isAdmin&&!userBranch)||selectedMonth!==currentKey)return;
    if(!through.startsWith(currentKey)){box.textContent='A new month has started. Refresh the application to update the payroll period.';return;}
    button.disabled=true;box.textContent='Loading attendance and previous month rates…';
    previewLoaded=false;el('payroll-preview-print').disabled=true;
    previewRows=[];el('payroll-preview-rows').replaceChildren();updatePreviewTotal();
    try{
      const constraints=isAdmin?[]:[where('branch','==',userBranch)];
      const requests=[sharedRead(['payroll-preview-attendance',userBranch,first,through],()=>getDocs(query(collection(db,'daily_attendance'),...constraints,where('date','>=',first),where('date','<=',through))))];
      for(const chunk of chunkValues(legacyDateValues(first,through))){
        requests.push(sharedRead(['payroll-preview-legacy',userBranch,chunk],()=>getDocs(query(collection(db,'daily_attendance'),...constraints,where('date','in',chunk)))));
      }
      const [attendanceResult,rateResult]=await Promise.allSettled([
        Promise.all(requests),
        sharedRead(['payroll-month',lastKey,userBranch],()=>getDocs(query(collection(db,'payroll'),where('month','==',lastKey),...constraints)))
      ]);
      if(version!==previewVersion||auth.currentUser?.uid!==uid||window.currentUser!==profile||!root.isConnected||selectedMonth!==currentKey)return;
      if(attendanceResult.status!=='fulfilled')throw attendanceResult.reason;
      const docs=new Map();
      for(const snapshot of attendanceResult.value)for(const item of snapshot.docs)docs.set(item.id,item.data());
      const {groups,unmatched}=summarizePreviewAttendance([...docs.values()],first,through,people,normalizeDateKey);
      const rates=new Map(),rank={Paid:3,Approved:2,Draft:1};
      if(rateResult.status==='fulfilled')for(const item of rateResult.value.docs){
        const data=item.data();
        if(!rank[data.status]||!Number.isSafeInteger(data.dailyWagePaise)||data.dailyWagePaise<=0)continue;
        const key=JSON.stringify([data.sourceCollection+':'+data.sourceId,data.branch]),old=rates.get(key);
        if(!old||rank[data.status]>rank[old.status])rates.set(key,data);
      }
      previewRows=people.map(person=>{
        const days=[...groups.get(person.id).values()];
        const count=status=>days.filter(data=>String(data.status||'').trim().toLowerCase()===status).length;
        const rate=rates.get(JSON.stringify([person.id,person.branch]));
        const present=count('present'),half=count('half-day');
        return {person,present,half,absent:count('absent'),leave:count('leave'),recordCount:days.length,units:present+half*0.5,
          rate:rate?.dailyWagePaise??null,rateSource:rate?monthName(lastKey)+' '+rate.status+' rate':'No previous month rate',allowance:0,deduction:0,...previewOverrides.get(person.id)};
      });
      previewLoaded=true;renderPreviewRows();
      el('payroll-preview-print').disabled=!reportAllowed()||!previewRows.some(item=>item.recordCount>0);
      box.textContent=[directoryIncomplete?'Some employee directory records could not be loaded.':'',rateResult.status==='rejected'?'Previous month rates unavailable; enter a preview rate manually.':'',unmatched?unmatched+' attendance records could not be safely matched to an employee.':'',!previewRows.length?'No employees available.':''].filter(Boolean).join(' ');
    }catch(error){
      if(version===previewVersion&&auth.currentUser?.uid===uid&&selectedMonth===currentKey)box.textContent='Attendance unavailable. '+(error.message||'Please retry.');
    }finally{if(version===previewVersion)button.disabled=false;}
  }

  async function loadPayroll(){
    const current=selectedMonth===currentKey;
    el('payroll-current-panel').hidden=!current;
    el('payroll-saved-panel').hidden=current;
    el('payroll-status-filter').disabled=current;
    if(current){++payrollVersion;payrollRecords=[];renderReports();return loadCurrentPreview();}
    ++previewVersion;
    el('payroll-preview-refresh').disabled=false;
    const version=++payrollVersion;
    const uid=auth.currentUser?.uid;
    const month=selectedMonth;
    payrollRecords=[];
    renderPayrollRows();
    if(!uid||!month||!['admin','user'].includes(window.currentUser?.role))return;
    el('payroll-period-label').textContent=monthName(month);
    try{
      const snapshot=await sharedRead(['payroll-month',month,userBranch],()=>getDocs(query(collection(db,'payroll'),where('month','==',month),...(isAdmin?[]:[where('branch','==',userBranch)]))));
      if(version!==payrollVersion||auth.currentUser?.uid!==uid)return;
      payrollRecords=snapshot.docs.map(item=>({id:item.id,data:item.data()})).sort((a,b)=>String(a.data.name||'').localeCompare(String(b.data.name||''))||a.id.localeCompare(b.id));
      renderPayrollRows();
    }catch(error){
      if(version===payrollVersion&&auth.currentUser?.uid===uid){
        const list=el('payroll-records');list.replaceChildren();
        const message=document.createElement('p');message.className='payroll-empty';message.textContent='Unable to load payroll: '+error.message;list.append(message);
      }
    }
  }

  function resetDraft(){
    editingPayrollId='';
    el('payroll-person-search').disabled=false;
    el('payroll-draft-year').disabled=false;
    el('payroll-draft-month').disabled=false;
    selectedPersonId='';
    attendanceSnapshot=null;
    attendanceRequest++;
    el('payroll-person-search').value='';
    el('payroll-person-options').replaceChildren();
    el('payroll-person-options').hidden=true;
    el('payroll-person-search').setAttribute('aria-expanded','false');
    setDraftMonth(selectedMonth===currentKey?lastKey:selectedMonth);
    el('payroll-daily-wage').value='';
    el('payroll-allowance').value='0';
    el('payroll-deduction').value='0';
    el('payroll-attendance').textContent='Select a person to view monthly attendance.';
    el('payroll-save-status').textContent='';
    el('payroll-save').disabled=true;
    el('payroll-save').textContent='Save draft';
    updateCalculation();
  }

  el('payroll-add').hidden=!window.canCarePerformAction('view-payroll','add');
  el('payroll-add').addEventListener('click',()=>{resetDraft();el('payroll-draft').showModal();el('payroll-person-search').focus();renderPersonOptions();});
  el('payroll-draft').addEventListener('cancel',event=>{if(savingDraft)event.preventDefault();});
  el('payroll-close').addEventListener('click',()=>el('payroll-draft').close());
  el('payroll-cancel').addEventListener('click',()=>el('payroll-draft').close());
  el('payroll-person-search').addEventListener('focus',renderPersonOptions);
  el('payroll-person-search').addEventListener('input',()=>{
    selectedPersonId='';attendanceSnapshot=null;attendanceRequest++;
    el('payroll-attendance').textContent='Select a person to view monthly attendance.';
    updateCalculation();renderPersonOptions();
  });
  el('payroll-person-search').addEventListener('keydown',event=>{
    if(event.key==='Escape'){el('payroll-person-options').hidden=true;el('payroll-person-search').setAttribute('aria-expanded','false');}
    if(event.key==='ArrowDown'){event.preventDefault();el('payroll-person-options').querySelector('button')?.focus();}
  });
  el('payroll-person-search').addEventListener('blur',()=>setTimeout(()=>{
    if(!el('payroll-person-options').contains(document.activeElement)){el('payroll-person-options').hidden=true;el('payroll-person-search').setAttribute('aria-expanded','false');}
  },120));

  el('payroll-year').addEventListener('change',()=>{
    fillMonths(el('payroll-calendar'),el('payroll-year').value);
    selectedMonth=el('payroll-calendar').value||'';
    el('payroll-period-label').textContent=monthName(selectedMonth);
    loadPayroll();
  });
  el('payroll-calendar').addEventListener('change',()=>{
    selectedMonth=el('payroll-calendar').value||'';
    el('payroll-period-label').textContent=monthName(selectedMonth);
    loadPayroll();
  });
  el('payroll-draft-year').addEventListener('change',()=>{
    fillMonths(el('payroll-draft-month'),el('payroll-draft-year').value);
    attendanceSnapshot=null;el('payroll-attendance').textContent='Select a person to view monthly attendance.';
    loadAttendance();
  });
  el('payroll-draft-month').addEventListener('change',()=>{
    attendanceSnapshot=null;el('payroll-attendance').textContent='Select a person to view monthly attendance.';
    loadAttendance();
  });
  el('payroll-search').addEventListener('input',applyPayrollFilters);
  el('payroll-status-filter').addEventListener('change',applyPayrollFilters);
  for(const id of ['payroll-daily-wage','payroll-allowance','payroll-deduction'])el(id).addEventListener('input',updateCalculation);

  async function editDraft(item){
    if(!window.canCarePerformAction('view-payroll','edit')||item.data.status!=='Draft')return;
    const person=people.find(entry=>entry.type===item.data.sourceCollection&&entry.id.slice(entry.type.length+1)===item.data.sourceId);
    if(!person){alert('The employee is not available in your assigned branch.');return;}
    resetDraft();editingPayrollId=item.id;selectedPersonId=person.id;el('payroll-person-search').value=person.label;
    setDraftMonth(item.data.month);el('payroll-person-search').disabled=true;el('payroll-draft-year').disabled=true;el('payroll-draft-month').disabled=true;
    await loadAttendance();
    if(item.data.dailyWagePaise!=null)el('payroll-daily-wage').value=(item.data.dailyWagePaise/100).toFixed(2);
    if(item.data.allowancePaise!=null)el('payroll-allowance').value=(item.data.allowancePaise/100).toFixed(2);
    if(item.data.deductionPaise!=null)el('payroll-deduction').value=(item.data.deductionPaise/100).toFixed(2);
    updateCalculation();el('payroll-save').textContent='Update Draft';el('payroll-draft').showModal();
  }

  initPeriodSelectors();
  el('payroll-preview-refresh').addEventListener('click',loadCurrentPreview);
  el('payroll-preview-calculate').addEventListener('click',()=>{el('payroll-preview-rows').hidden=false;el('payroll-preview-toggle').setAttribute('aria-expanded','true');el('payroll-preview-toggle').textContent='Hide report';loadCurrentPreview();});
  el('payroll-preview-toggle').addEventListener('click',()=>{const list=el('payroll-preview-rows');list.hidden=!list.hidden;el('payroll-preview-toggle').setAttribute('aria-expanded',String(!list.hidden));el('payroll-preview-toggle').textContent=list.hidden?'View report':'Hide report';});
  el('payroll-preview-print').addEventListener('click',()=>{
    if(!reportAllowed()||!previewLoaded||selectedMonth!==currentKey)return;
    const w=window.open('','_blank');if(!w){alert('Allow popups to print the salary statement.');return;}
    w.opener=null;
    const d=w.document;d.title='Estimated payroll statement';
    const style=d.createElement('style');style.textContent='body{font:12px Arial,sans-serif;color:#172b40;margin:24px}table{border-collapse:collapse;width:100%}th,td{border:1px solid #ccc;padding:7px;text-align:left}th{background:#eee}tr{break-inside:avoid}@page{size:A4 landscape;margin:12mm}';d.head.append(style);
    const add=(tag,value,parent=d.body)=>{const node=d.createElement(tag);node.textContent=value;parent.append(node);return node;};
    add('h1','CARE ADMIN — Estimated salary statement');add('p',monthName(currentKey)+' · through '+indiaToday()+' (IST)');add('p','Estimate only; not approved payroll. '+el('payroll-preview-coverage').textContent+' '+el('payroll-preview-status').textContent);
    const table=d.createElement('table');d.body.append(table);const header=table.insertRow();for(const label of ['Employee','Branch','Present','Half-day','Absent','Leave','Payable days','Daily wage','Allowance','Deduction','Estimated net'])add('th',label,header);
    let total=0;for(const item of previewRows.filter(row=>row.recordCount>0)){const result=previewAmount(item);if(result)total+=result.net;const row=table.insertRow();for(const value of [item.person.name,item.person.branch,item.present,item.half,item.absent,item.leave,item.units,item.rate==null?'Not set':currency(item.rate),item.allowance==null?'Invalid':currency(item.allowance),item.deduction==null?'Invalid':currency(item.deduction),result?currency(result.net):'Not calculated'])add('td',String(value),row);}
    add('h3','Total calculated net salary: '+currency(total));w.focus();w.print();
  });
  const payrollView=root.closest('.view-section');
  if(payrollView){const observer=new MutationObserver(()=>{if(!root.isConnected){observer.disconnect();return;}if(payrollView.classList.contains('active')&&selectedMonth===currentKey&&directoryReady)loadCurrentPreview();});observer.observe(payrollView,{attributes:true,attributeFilter:['class']});}

  el('payroll-save').addEventListener('click',async()=>{
    const button=el('payroll-save'),status=el('payroll-save-status'),uid=auth.currentUser?.uid;
    if(button.disabled||!uid||(!isAdmin&&!window.canCarePerformAction('view-payroll',editingPayrollId?'edit':'add')))return;
    const person=people.find(entry=>entry.id===selectedPersonId);
    const month=draftMonthKey();
    const amountsValid=['payroll-daily-wage','payroll-allowance','payroll-deduction'].every(validAmount);
    const calculation=updateCalculation();
    if(!person||(!isAdmin&&person.branch!==userBranch)||!month||month>lastKey||!calculation.snapshot||calculation.snapshot.personId!==person.id||calculation.snapshot.month!==month){status.textContent='Select a staff member or therapist in your assigned branch and load attendance for a completed month.';return;}
    const enteredAmounts=['payroll-daily-wage','payroll-allowance','payroll-deduction'].map(amountPaise);
    if(!amountsValid||enteredAmounts.some(amount=>!Number.isSafeInteger(amount))||calculation.dailyWagePaise<=0||!Number.isSafeInteger(calculation.basicPaise)||!Number.isSafeInteger(calculation.netPaise)||calculation.netPaise<0){status.textContent='Enter valid daily wages, allowances and deductions. Salary cannot be negative.';return;}
    const attendance={...calculation.snapshot,payableUnits:calculation.payableUnits};
    const draftId=editingPayrollId;
    savingDraft=true;button.disabled=true;status.textContent='Saving draft…';
    const controls=[...el('payroll-draft').querySelectorAll('input,select,button')];
    const previousDisabled=controls.map(control=>control.disabled);
    controls.forEach(control=>control.disabled=true);
    try{
      const sourceId=person.id.slice(person.type.length+1);
      const branchId=await resolveRegisteredBranchId(person.branch);
      const masterId=isAdmin?await ensureLedgerMaster(person.type,sourceId,person.name):'';
      const [id]=draftId?[draftId]:await reserveNextDocumentIds(db,'payroll','PAY',1,isAdmin);
      const payrollRef=doc(db,'payroll',id),keyRef=doc(db,'payroll_keys',encodeURIComponent(person.id+':'+month));
      if(auth.currentUser?.uid!==uid)throw Error('Account changed.');
      await runTransaction(db,async transaction=>{
        const existing=await transaction.get(payrollRef);
        if(draftId){
          if(!existing.exists()||existing.data().status!=='Draft'||existing.data().sourceId!==sourceId||existing.data().sourceCollection!==person.type||existing.data().branch!==person.branch||(!isAdmin&&existing.data().branch!==userBranch)||(existing.data().branchId&&existing.data().branchId!==branchId))throw Error('This draft has a different staff or branch identity; reconcile it before editing.');
          transaction.update(payrollRef,{attendance,dailyWagePaise:calculation.dailyWagePaise,attendanceUnits:calculation.payableUnits,basicPaise:calculation.basicPaise,allowancePaise:calculation.allowancePaise,deductionPaise:calculation.deductionPaise,netPaise:calculation.netPaise,updatedAt:serverTimestamp()});
          return;
        }
        const lock=await transaction.get(keyRef);
        if(existing.exists()||lock.exists())throw Error('Payroll draft already exists for this employee and month.');
        transaction.set(payrollRef,{
          id,sourceCollection:person.type,sourceId,name:person.name,branch:person.branch,branchId,month,masterId,attendance,
          dailyWagePaise:calculation.dailyWagePaise,attendanceUnits:calculation.payableUnits,
          basicPaise:calculation.basicPaise,allowancePaise:calculation.allowancePaise,deductionPaise:calculation.deductionPaise,
          netPaise:calculation.netPaise,status:'Draft',createdAt:serverTimestamp(),createdBy:uid
        });
        transaction.set(keyRef,{payrollId:id,branch:person.branch,branchId});
      });
      status.textContent='Saved '+id;
      alert(`Payroll draft saved successfully!\nPayroll ID: ${id}`);
      el('payroll-draft').close();
      if(selectedMonth!==month){el('payroll-year').value=month.slice(0,4);fillMonths(el('payroll-calendar'),month.slice(0,4),month);selectedMonth=month;}
      await loadPayroll();
    }catch(error){status.textContent=error.message;}finally{savingDraft=false;controls.forEach((control,index)=>control.disabled=previousDisabled[index]);updateCalculation();}
  });

  loadPayroll();
  Promise.allSettled(['staff','therapists'].map(type=>readEmployees(type,isAdmin,isAdmin?'':userBranch))).then(results=>{
    if(!root.isConnected||!['admin','user'].includes(window.currentUser?.role))return;
    directoryStatus=results.some(result=>result.status==='rejected')?'Unable to load the Staff/Therapist directory.':'No Staff or Therapist records found.';
    results.forEach((result,index)=>{
      if(result.status!=='fulfilled')return;
      const type=index===0?'staff':'therapists';
      for(const document of result.value.docs){
        const data=document.data();
        const person={id:type+':'+document.id,type,name:String(data.name||'Unnamed'),branch:String(data.branch||''),legacyIds:[document.id,data.id,data.empId,data.therapistId].filter(Boolean).map(String)};
        person.label=person.name+' · '+(type==='staff'?'Staff':'Therapist')+(person.branch?' · '+person.branch:'');
        people.push(person);
      }
    });
    people.sort((first,second)=>first.name.localeCompare(second.name));
    directoryIncomplete=results.some(result=>result.status==='rejected');
    directoryReady=true;
    if(selectedMonth===currentKey)loadCurrentPreview();
    if(el('payroll-draft').open)renderPersonOptions();
  });
}
