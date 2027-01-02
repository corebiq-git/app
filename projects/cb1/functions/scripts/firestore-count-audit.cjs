// Aggregate-only inventory; no document data or identifiers are exported.
'use strict';
const {initializeApp,applicationDefault}=require('firebase-admin/app');
const {getFirestore}=require('firebase-admin/firestore');
const fs=require('node:fs');
const known=["accounting_branch_mappings","accounting_voucher_links","accounting_vouchers","app_updates","appointments","booking_requests","branches","daily_attendance","estimates","id_counters","leave_requests","ledger_categories","ledger_master_links","ledger_masters","ledgers","migration_status","patient_link_audits","patients","payroll","payroll_keys","public_booking_rate_limits","registration_requests","settings","staff","tasks","therapists","transactions","users"];
(async()=>{
 const project=process.env.GOOGLE_CLOUD_PROJECT||'cmp0001-stracare';
 if(project!=='cmp0001-stracare')throw Error('Unexpected project');
 const db=getFirestore(initializeApp({projectId:project,credential:applicationDefault()}),'cmdb-p0001-stracare');
 let discovered=[],discoveryError=null;
 try{discovered=(await db.listCollections()).map(c=>c.id);}catch(e){discoveryError=String(e.code||'unavailable');}
 const names=[...new Set([...known,...discovered])].sort(),counts=[];
 for(const name of names){
  try{const snap=await db.collection(name).count().get();counts.push({collection:name,count:snap.data().count});}
  catch(e){counts.push({collection:name,count:null,error:String(e.code||'unavailable')});}
 }
 const report={project,database:'cmdb-p0001-stracare',generatedAt:new Date().toISOString(),scope:'top-level collections only',discoveryError,counts,totalKnown:counts.reduce((n,r)=>n+(r.count||0),0),complete:!discoveryError&&counts.every(r=>r.count!==null)};
 fs.writeFileSync('firestore-count-report.json',JSON.stringify(report,null,2)+'\n',{mode:0o600});
 console.log(JSON.stringify(report,null,2));
 if(counts.some(r=>r.count===null))process.exitCode=1;
})().catch(e=>{console.error('Count audit failed:',e.code||e.message);process.exitCode=1;});
