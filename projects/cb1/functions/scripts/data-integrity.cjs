'use strict';
// Audit-only engine. Never write to Firestore or return source record contents.
const LIMIT=200;
const FIELDS={
 branches:['name'],users:['role','branch','branchId','modulePermissions'],
 patients:['branch','branchId','id','patientId'],
 staff:['branch','branchId','id'],therapists:['branch','branchId','id'],
 appointments:['branch','branchId','date','patientId','autoSaleTransactionId','autoReceiptTransactionId'],
 daily_attendance:['branch','branchId','date','empType','empId','status'],
 transactions:['branch','branchId','date','dateKey','mobileKey','mobile','type','cashIn','cashOut','linkedAptId','linkedPayrollId','patientId','masterId'],
 ledger_masters:['branch','sourceCollection','sourceId'],
 id_counters:['lastIssued']
};
const CORE=['view-appointments','view-calender','view-attendance','view-transaction'];
const ACTIONS=['view','add','edit'];
const PREFIX={appointments:'APT',patients:'PAT',staff:'STA',therapists:'THE',daily_attendance:'ATT',transactions:'TRA',branches:'BRN'};
const PROPOSALS={
 missing_branch_id:'Preview branch ID only when exact branch name resolves uniquely.',
 invalid_branch_reference:'Review branch assignment; never move records automatically.',
 branch_permissions:'Review required branch operation grants; never grant delete automatically.',
 legacy_date:'Preview unambiguous day-first date normalization.',
 invalid_date:'Review date manually; do not guess.',
 missing_date_key:'Preview dateKey from a valid date.',
 mismatched_date_key:'Review conflicting date and dateKey.',
 missing_mobile_key:'Preview digit-only mobile key from verified mobile.',
 invalid_mobile_key:'Review conflicting mobile key.',
 duplicate_attendance:'Review duplicate attendance; never merge or delete automatically.',
 duplicate_linked_transaction:'Review multiple same-type appointment-linked transactions; legitimate split payments are possible. Never merge or delete.',
 invalid_attendance_status:'Review attendance status; never change automatically.',
 employee_reference:'Review employee reference using verified branch and identity.',
 patient_reference:'Review patient reference; never infer patient identity.',
 transaction_reference:'Review appointment/transaction link; never post or delete money.',
 missing_patient_reference:'Review missing appointment patient reference.',
 missing_ledger_reference:'Review missing transaction patient ledger reference.',
 invalid_ledger_reference:'Review inconsistent patient ledger identity; never change posted transactions automatically.',
 invalid_amount:'Review amount; never alter financial values automatically.',
 invalid_transaction_type:'Review transaction type manually.',
 counter_behind:'Preview monotonic counter increase; never reset or reduce counters.',
 invalid_counter:'Review counter metadata manually.',
 duplicate_branch_name:'Review ambiguous branch master; do not infer assignment.'
};
function canonicalDate(v){
 if(typeof v!=='string')return null;
 let m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(v),y,mo,d;
 if(m){[,y,mo,d]=m;}else{m=/^(\d{2})([-/])(\d{2})\2(\d{4})$/.exec(v);if(!m)return null;d=m[1];mo=m[3];y=m[4];}
 const key=y+'-'+mo+'-'+d;const time=Date.parse(key+'T00:00:00Z');
 return Number.isFinite(time)&&new Date(time).toISOString().slice(0,10)===key?key:null;
}
function inspect(pages){
 const byName=new Map(), branchIds=new Map(), results={};
 const docs=k=>pages[k]?.docs||[];
 const complete=k=>pages[k]?.complete===true;
 const maps=Object.fromEntries(Object.keys(FIELDS).map(k=>[k,new Map(docs(k).map(x=>[x.id,x.data]))]));
 for(const {id,data} of docs('branches')){branchIds.set(id,data.name);if(typeof data.name==='string'&&data.name){const ids=byName.get(data.name)||[];ids.push(id);byName.set(data.name,ids);}}
 for(const [collection] of Object.entries(FIELDS)){
  const counts={},affected=new Set(),attendanceKeys=new Map(),transactionKeys=new Map();
  const flag=(id,code)=>{affected.add(id);counts[code]=(counts[code]||0)+1;};
  const refBad=(target,id,branch)=>{const found=maps[target]?.get(id);return found?found.branch!==branch:complete(target);};
  for(const {id,data:d} of docs(collection)){
   if(collection==='branches'){if((byName.get(d.name)||[]).length>1)flag(id,'duplicate_branch_name');}
   if(['patients','staff','therapists','appointments','daily_attendance','transactions'].includes(collection)||(collection==='users'&&d.role==='user')){
    const matches=byName.get(d.branch)||[];
    if(!d.branch||matches.length>1||(complete('branches')&&!matches.length)||(d.branchId&&branchIds.has(d.branchId)&&branchIds.get(d.branchId)!==d.branch)||(d.branchId&&complete('branches')&&!branchIds.has(d.branchId)))flag(id,'invalid_branch_reference');
    else if(!d.branchId&&matches.length===1&&complete('branches'))flag(id,'missing_branch_id');
   }
   if(collection==='users'&&d.role==='user'&&CORE.some(k=>ACTIONS.some(a=>d.modulePermissions?.[k]?.[a]!==true)))flag(id,'branch_permissions');
   if(['appointments','daily_attendance','transactions'].includes(collection)){
    const date=canonicalDate(d.date);
    if(!date)flag(id,'invalid_date');else if(date!==d.date)flag(id,'legacy_date');
    if(collection==='daily_attendance'){
     if(!['Present','Leave','Half-Day'].includes(d.status))flag(id,'invalid_attendance_status');
     const target=['staff','Staff'].includes(d.empType)?'staff':['therapists','Therapist','therapist'].includes(d.empType)?'therapists':null;
     if(!target||!d.empId||refBad(target,d.empId,d.branch))flag(id,'employee_reference');
     if(date&&target&&d.empId&&d.branch){const key=JSON.stringify([d.branch,date,target,d.empId]);const first=attendanceKeys.get(key);if(first){if(!first.flagged){flag(first.id,'duplicate_attendance');first.flagged=true;}flag(id,'duplicate_attendance');}else attendanceKeys.set(key,{id,flagged:false});}
    }
    if(collection==='appointments'){
     if(!d.patientId)flag(id,'missing_patient_reference');else if(refBad('patients',d.patientId,d.branch))flag(id,'patient_reference');
     for(const field of ['autoSaleTransactionId','autoReceiptTransactionId'])if(d[field]){const t=maps.transactions.get(d[field]);if(t?(t.linkedAptId!==id||t.branch!==d.branch||t.type!==(field==='autoSaleTransactionId'?'Sales':'Receipt')):complete('transactions')){flag(id,'transaction_reference');break;}}
    }
    if(collection==='transactions'){
     if(date&&!d.dateKey)flag(id,'missing_date_key');else if(date&&d.dateKey!==date)flag(id,'mismatched_date_key');
     const mobile=typeof d.mobile==='string'?d.mobile.replace(/\D/g,''):null;
     if(mobile!==null&&d.mobileKey==null)flag(id,'missing_mobile_key');else if(mobile!==null&&d.mobileKey!==mobile)flag(id,'invalid_mobile_key');
     if(!['Sales','Receipt','Payment','Expense'].includes(d.type))flag(id,'invalid_transaction_type');
     if(['cashIn','cashOut'].some(k=>typeof d[k]!=='number'||!Number.isFinite(d[k])||d[k]<0))flag(id,'invalid_amount');
     if(d.linkedAptId&&refBad('appointments',d.linkedAptId,d.branch))flag(id,'transaction_reference');
     if(d.patientId&&refBad('patients',d.patientId,d.branch))flag(id,'patient_reference');
     if(d.patientId&&!d.masterId)flag(id,'missing_ledger_reference');
     if(d.patientId&&d.masterId){
      const ledger=maps.ledger_masters.get(d.masterId);
      if(ledger?(ledger.sourceCollection!=='patients'||ledger.sourceId!==d.patientId||(ledger.branch&&ledger.branch!==d.branch)):complete('ledger_masters'))flag(id,'invalid_ledger_reference');
     }
     if(d.linkedAptId&&d.branch&&['Sales','Receipt'].includes(d.type)){
      const key=JSON.stringify([d.branch,d.linkedAptId,d.type]),first=transactionKeys.get(key);
      if(first){if(!first.flagged){flag(first.id,'duplicate_linked_transaction');first.flagged=true;}flag(id,'duplicate_linked_transaction');}
      else transactionKeys.set(key,{id,flagged:false});
     }
    }
   }
   if(collection==='id_counters'){
    if(!Number.isSafeInteger(d.lastIssued)||d.lastIssued<0)flag(id,'invalid_counter');
    else if(PREFIX[id]&&docs(id).some(x=>{const m=new RegExp('^'+PREFIX[id]+'-(\\d+)$').exec(x.id);return m&&Number(m[1])>d.lastIssued;}))flag(id,'counter_behind');
   }
  }
  results[collection]={scanned:docs(collection).length,affected:affected.size,complete:complete(collection),issues:Object.entries(counts).map(([code,count])=>({code,count,proposal:PROPOSALS[code]}))};
 }
 return {mode:'audit-only',limitPerCollection:LIMIT,collections:results,scanned:Object.values(results).reduce((s,x)=>s+x.scanned,0),affected:Object.values(results).reduce((s,x)=>s+x.affected,0),partial:Object.values(results).some(x=>!x.complete)};
}
module.exports={LIMIT,FIELDS,canonicalDate,inspect};
