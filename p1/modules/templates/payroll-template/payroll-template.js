import {auth,db} from '../../../js/firebase-config.js';
import {doc,getDoc} from 'https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js';
import {printA4Document,downloadA4PdfDocument,downloadA4WordDocument,downloadA4JpegDocument,createA4PdfBlob} from '../../../js/a4-word-export.js';
const root=document.getElementById('payroll-template-module');
if(root){
 const status=root.querySelector('#pt-status'),buttons=[...root.querySelectorAll('.pt-tools button')];
 const out=(k,v)=>root.querySelectorAll('[data-out="'+k+'"]').forEach(e=>e.textContent=v??'—');
 const money=p=>(p/100).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
 let id='',uid='',version=0,name='',month='';
 root.clearPayrollRecord=()=>{
   ++version;id='';uid='';name='';month='';buttons.forEach(b=>b.disabled=true);
   root.querySelectorAll('[data-out]').forEach(e=>e.textContent='—');
   root.querySelector('#pt-document-status').textContent='TEMPLATE PREVIEW · Not a salary document';status.textContent='';
 };
 root.clearPayrollRecord();
 root.loadPayrollRecord=async key=>{
   root.clearPayrollRecord();const v=version,u=auth.currentUser?.uid;
   if(!u||window.currentUser?.role!=='admin'||!/^PAY-\\d{4,}$/.test(key))throw Error('Administrator access and valid payroll ID required.');
   status.textContent='Loading payslip…';
   try{
     const [snap,profile]=await Promise.all([getDoc(doc(db,'payroll',key)),getDoc(doc(db,'settings','company_profile'))]);
     if(v!==version||auth.currentUser?.uid!==u||!root.closest('.view-section')?.classList.contains('active'))return;
     const d=snap.data();if(!d||!['Approved','Paid'].includes(d.status))throw Error('Approved or paid payroll required.');
     if(![d.basicPaise,d.allowancePaise,d.deductionPaise,d.netPaise].every(Number.isSafeInteger)||d.basicPaise+d.allowancePaise-d.deductionPaise!==d.netPaise)throw Error('Payroll amounts do not reconcile.');
     const company=String(profile.data()?.name||'').trim();if(!company)throw Error('Company profile name is required.');
     const a=d.attendance||{},units=d.attendanceUnits??a.payableUnits??((Number(a.present)||0)+(Number(a.half)||0)*0.5);
     for(const [k,value] of Object.entries({company,branch:d.branch,name:d.name,id:d.sourceId,role:d.sourceCollection==='staff'?'Staff':'Therapist',month:d.month,attendanceTotal:a.recordCount,payableUnits:units,present:a.present,half:a.half,absent:a.absent,leave:a.leave,dailyWage:money(d.dailyWagePaise??(units?d.basicPaise/units:0)),basic:money(d.basicPaise),allow:money(d.allowancePaise),ded:money(d.deductionPaise),gross:money(d.basicPaise+d.allowancePaise),net:money(d.netPaise),payrollRef:key+(d.paymentTransactionId?' · '+d.paymentTransactionId:'')}))out(k,value);
     id=key;uid=u;name=d.name;month=d.month;root.querySelector('#pt-document-status').textContent=d.status==='Paid'?'PAID · Recorded salary payment':'APPROVED · Not proof of payment';buttons.forEach(b=>b.disabled=false);status.textContent='Loaded '+key;
   }catch(e){if(v===version)status.textContent=e.message;throw e;}
 };
 const run=async action=>{try{if(!id||auth.currentUser?.uid!==uid||window.currentUser?.role!=='admin')throw Error('Open a valid payroll report first.');await action(root.querySelector('.pt-paper'));}catch(e){status.textContent=e.message;}};
 root.querySelector('#pt-print').onclick=()=>run(p=>printA4Document(p,new URL('./payroll-template.css',import.meta.url).href));
 root.querySelector('#pt-download').onclick=()=>run(p=>downloadA4PdfDocument(p,id));
 root.querySelector('#pt-word').onclick=()=>run(p=>downloadA4WordDocument(p,id+'.doc'));
 root.querySelector('#pt-jpeg').onclick=()=>run(p=>downloadA4JpegDocument(p,id+'.jpg'));
 root.querySelector('#pt-share').onclick=()=>run(async p=>{const blob=await createA4PdfBlob(p,id);const file=new File([blob],id+'.pdf',{type:'application/pdf'});if(navigator.canShare?.({files:[file]}))await navigator.share({title:'Payslip '+id,text:name+' · '+month,files:[file]});else await downloadA4PdfDocument(p,id);});
}
