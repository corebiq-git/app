import {auth,db} from '../../../js/firebase-config.js';
import {doc,getDoc} from 'https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js';
import {printA4Document,downloadA4PdfDocument,downloadA4WordDocument,downloadA4JpegDocument,createA4PdfBlob} from '../../../js/a4-word-export.js';

const root=document.getElementById('payroll-template-module');
if(root){
  const fy=root.querySelector('#pt-fy');
  const month=root.querySelector('#pt-month');
  if(fy&&month){
    const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',year:'numeric',month:'numeric'}).formatToParts(new Date());
    const year=Number(parts.find(part=>part.type==='year').value);
    const currentMonth=Number(parts.find(part=>part.type==='month').value);
    const currentFY=currentMonth<4?year-1:year;
    const cutoffDate=new Date(year,currentMonth-2,1);
    const cutoff=cutoffDate.getFullYear()+'-'+String(cutoffDate.getMonth()+1).padStart(2,'0');
    for(let value=Math.min(2025,currentFY);value<=currentFY;value++)fy.add(new Option(value+'-'+String(value+1).slice(-2),String(value)));
    fy.value=String(currentFY);
    const populateMonths=()=>{
      month.replaceChildren();
      for(let index=0;index<12;index++){
        const date=new Date(Number(fy.value),3+index,1);
        const key=date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0');
        if(key<=cutoff)month.add(new Option(date.toLocaleDateString('en-GB',{month:'long',year:'numeric'}),key));
      }
      month.selectedIndex=month.options.length-1;
      month.disabled=!month.options.length;
    };
    populateMonths();
    fy.addEventListener('change',()=>{populateMonths();month.dispatchEvent(new Event('input'));});
    month.addEventListener('change',()=>month.dispatchEvent(new Event('input')));
  }

  const inputs=[...root.querySelectorAll('[data-pt]')];
  const get=key=>inputs.find(input=>input.dataset.pt===key)?.value||'';
  const out=(key,value)=>root.querySelectorAll('[data-out="'+key+'"]').forEach(element=>element.textContent=value);
  const money=value=>Number(value||0).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
  const numeric=key=>Math.max(0,Number(get(key))||0);
  const render=()=>{
    for(const input of inputs){
      const key=input.dataset.pt;
      const moneyFields=['dailyWage','basic','allow','overtime','ded'];
      out(key,moneyFields.includes(key)?money(numeric(key)):(get(key)||'—'));
    }
    const gross=numeric('basic')+numeric('allow')+numeric('overtime');
    out('gross',money(gross));
    out('net',money(gross-numeric('ded')));
  };
  inputs.forEach(input=>input.addEventListener('input',render));
  render();

  let loadedId='';
  let loadedUid='';
  let loadVersion=0;
  let loadingPayroll=false;
  let loadFailed=false;
  const loadButton=root.querySelector('#pt-load');
  const status=root.querySelector('#pt-status');
  const exportButtons=[...root.querySelectorAll('#pt-print,#pt-download,#pt-share,#pt-word,#pt-jpeg')];
  exportButtons.forEach(button=>button.disabled=true);
  const set=(key,value)=>{
    const input=inputs.find(entry=>entry.dataset.pt===key);
    if(input)input.value=value===null||value===undefined?'':String(value);
  };

  loadButton.addEventListener('click',async()=>{
    if(loadingPayroll)return;
    loadFailed=true;
    loadedId='';
    loadedUid='';
    exportButtons.forEach(button=>button.disabled=true);
    const uid=auth.currentUser?.uid;
    const id=root.querySelector('#pt-payroll-id').value.trim();
    const version=++loadVersion;
    if(!uid||window.currentUser?.role!=='admin'||!/^PAY-\d{4,}$/.test(id)){status.textContent='Enter a valid payroll ID as administrator.';return;}
    loadButton.disabled=true;
    loadingPayroll=true;
    try{
      const [snapshot,profile]=await Promise.all([
        getDoc(doc(db,'payroll',id)),
        getDoc(doc(db,'settings','company_profile')).catch(()=>null)
      ]);
      if(version!==loadVersion||auth.currentUser?.uid!==uid)return;
      if(!snapshot.exists())throw Error('Approved or paid payroll required.');
      const data=snapshot.data();
      if(!['Approved','Paid'].includes(data.status))throw Error('Approved or paid payroll required.');
      if(![data.basicPaise,data.allowancePaise,data.deductionPaise,data.netPaise].every(Number.isSafeInteger)||data.basicPaise+data.allowancePaise-data.deductionPaise!==data.netPaise)throw Error('Payroll amounts do not reconcile.');
      const units=Number.isFinite(data.attendanceUnits)?data.attendanceUnits:Number(data.attendance?.payableUnits??((Number(data.attendance?.present)||0)+(Number(data.attendance?.half)||0)*0.5));
      const dailyWage=data.dailyWagePaise!==undefined?data.dailyWagePaise/100:(units>0?data.basicPaise/100/units:0);
      const payrollYear=Number(data.month.slice(0,4))-(Number(data.month.slice(5))<4?1:0);
      fy.value=String(payrollYear);
      fy.dispatchEvent(new Event('change'));
      set('month',data.month);
      if(get('month')!==data.month)throw Error('Payroll month unavailable.');
      const attendance=data.attendance||{};
      for(const [key,value] of Object.entries({
        name:data.name,id:data.sourceId,branch:data.branch,role:data.sourceCollection==='staff'?'Staff':'Therapist',
        attendanceTotal:attendance.recordCount??'',payableUnits:units,dailyWage,
        present:attendance.present??'',leave:attendance.leave??'',absent:attendance.absent??'',half:attendance.half??'',
        basic:data.basicPaise/100,allow:data.allowancePaise/100,overtime:0,ded:data.deductionPaise/100
      }))set(key,value);
      const company=String(profile?.data()?.name||'').trim();
      set('company',company);
      for(const input of inputs){
        if(input.dataset.pt==='company'){input.readOnly=Boolean(company);continue;}
        if(input.tagName==='SELECT')input.disabled=true;
        else input.readOnly=true;
      }
      fy.disabled=true;
      loadedId=id;
      loadedUid=uid;
      root.querySelector('#pt-document-status').textContent=data.status==='Paid'?'PAID · Recorded salary payment':'APPROVED · Not proof of payment';
      out('payrollRef',id+(data.paymentTransactionId?' · '+data.paymentTransactionId:''));
      render();
      loadFailed=false;
      exportButtons.forEach(button=>button.disabled=false);
      status.textContent='Loaded '+id+(company?'':' · Organisation profile unavailable; enter organisation manually.');
    }catch(error){status.textContent=error.message;}
    finally{loadButton.disabled=false;loadingPayroll=false;}
  });

  const run=async action=>{
    try{
      if(loadingPayroll||loadFailed||!loadedId)throw Error('Load a valid approved or paid payroll record before exporting.');
      if(auth.currentUser?.uid!==loadedUid)throw Error('Account changed. Reload payroll.');
      if(!get('name')||!get('month')||!get('company'))throw Error('Enter organisation, employee and salary month.');
      const message=await action(root.querySelector('.pt-paper'));
      status.textContent=message||'';
    }catch(error){status.textContent=error.message;}
  };
  root.querySelector('#pt-print').addEventListener('click',()=>run(page=>printA4Document(page,new URL('./payroll-template.css',import.meta.url).href)));
  root.querySelector('#pt-download').addEventListener('click',()=>run(async page=>{await downloadA4PdfDocument(page,loadedId);return 'Payslip PDF downloaded.';}));
  root.querySelector('#pt-word').addEventListener('click',()=>run(async page=>{await downloadA4WordDocument(page,loadedId+'.doc');return 'Payslip Word document downloaded.';}));
  root.querySelector('#pt-jpeg').addEventListener('click',()=>run(async page=>{await downloadA4JpegDocument(page,loadedId+'.jpg');return 'Payslip image downloaded.';}));
  root.querySelector('#pt-share').addEventListener('click',()=>run(async page=>{
    const blob=await createA4PdfBlob(page,loadedId);
    const file=new File([blob],loadedId+'.pdf',{type:'application/pdf'});
    if(typeof navigator.share==='function'&&navigator.canShare?.({files:[file]})){
      await navigator.share({title:'Payroll payslip '+loadedId,text:'Payslip for '+get('name')+' · '+get('month'),files:[file]});
      return 'Payslip sent.';
    }
    await downloadA4PdfDocument(page,loadedId);
    return 'Payslip PDF downloaded. Use the device share option to send it.';
  }));
}
