import {test,before,after} from 'node:test';
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment,assertSucceeds,assertFails} from '@firebase/rules-unit-testing';
import {collection,query,where,getDocs,doc,getDoc,setDoc,updateDoc,deleteDoc,serverTimestamp,writeBatch,runTransaction,Timestamp} from 'firebase/firestore';
let env;
before(async()=>{
 env=await initializeTestEnvironment({projectId:'demo-stracare',firestore:{rules:readFileSync(new URL('./firestore.rules',import.meta.url),'utf8')}});
 await env.clearFirestore();
 await env.withSecurityRulesDisabled(async ctx=>{
 const db=ctx.firestore();
 for(const [id,data] of Object.entries({
  'admin@example.test':{authUid:'admin',role:'admin'},
  'attendance-only@example.test':{authUid:'attendance-only',role:'user',branch:'A',modulePermissions:{'view-attendance':{view:true}}},
   'attendance-writer@example.test':{authUid:'attendance-writer',role:'user',branch:'A',modulePermissions:{'view-attendance':{view:true,add:true,edit:true,delete:false}}},
  'payroll-viewer@example.test':{authUid:'payroll-viewer',role:'user',branch:'A',modulePermissions:{'view-payroll':{view:true,add:true}}},
  'leave-writer@example.test':{authUid:'leave-writer',role:'user',branch:'A',modulePermissions:{'view-attendance':{add:true,view:true}}},
  'qa-auditor@example.test':{authUid:'qa-auditor',role:'user',branch:'A',modulePermissions:Object.fromEntries([
   'view-patients','view-appointments','view-public-booking','view-staff','view-therapist','view-attendance','view-payroll','view-transaction','view-my-tasks','view-ledgers'
  ].map(module=>[module,{view:true}]))},
  'branch@example.test':{authUid:'branch',role:'user',branch:'A',modulePermissions:{
   'view-patients':{view:true},
   'view-transaction':{view:true,add:true,edit:true,delete:false}
  }},
  'intake@example.test':{authUid:'intake',role:'user',branch:'A',modulePermissions:{
   'view-appointments':{view:true,add:true}
  }},
  'appointment-viewer@example.test':{authUid:'appointment-viewer',role:'user',branch:'A',modulePermissions:{
   'view-appointments':{view:true}
  }}
 }))await setDoc(doc(db,'users',id),data);
 const samples=JSON.parse(readFileSync(new URL('./qa-samples.json',import.meta.url),'utf8'));
 for(const [collectionName,records] of Object.entries(samples.collections)) {
  for(const [id,data] of Object.entries(records)) await setDoc(doc(db,collectionName,id),data);
 }
 await setDoc(doc(db,'branches','QA-BRN-2'),{name:'B',address:'Other QA branch'});
 await setDoc(doc(db,'branches','BRN-0001'),{name:'A',address:'QA branch A'});
 await setDoc(doc(db,'branches','BRN-0002'),{name:'B',address:'QA branch B'});
  await setDoc(doc(db,'id_counters','daily_attendance'),{lastIssued:9000,updatedAt:Timestamp.fromDate(new Date('2026-12-01T00:00:00Z'))});
 await setDoc(doc(db,'patients','p1'),{branch:'A',name:'Synthetic Patient',mobile:'1234567890'});
 await setDoc(doc(db,'patients','p2'),{branch:'B'});
 await setDoc(doc(db,'transactions','t1'),{branch:'A',type:'Sales',cashOut:100});
 await setDoc(doc(db,'transactions','pay1'),{branch:'A',linkedPayrollId:'payroll1'});
 });
});
after(async()=>{await env?.cleanup()});
const admin=()=>env.authenticatedContext('admin',{email:'admin@example.test'}).firestore();
const branch=()=>env.authenticatedContext('branch',{email:'branch@example.test'}).firestore();
test('anonymous patient access denied',async()=>assertFails(getDoc(doc(env.unauthenticatedContext().firestore(),'patients','p1'))));
test('branch patient isolation',async()=>{await assertSucceeds(getDoc(doc(branch(),'patients','p1')));await assertFails(getDoc(doc(branch(),'patients','p2')))});
test('branch access requires explicit module permissions',async()=>{
 await env.withSecurityRulesDisabled(async ctx=>setDoc(doc(ctx.firestore(),'users','unconfigured@example.test'),{authUid:'unconfigured',role:'user',branch:'A'}));
 const unconfigured=env.authenticatedContext('unconfigured',{email:'unconfigured@example.test'}).firestore();
 await assertFails(getDoc(doc(unconfigured,'patients','p1')));
});
test('appointment-only branch staff can register patients without patient edit privileges',async()=>{
 const db=env.authenticatedContext('intake',{email:'intake@example.test'}).firestore();
 const viewer=env.authenticatedContext('appointment-viewer',{email:'appointment-viewer@example.test'}).firestore();
 const record=id=>({id,patientId:id,name:'Example Intake Patient',mobile:'9876543210',branch:'A',branchId:'BRN-0001',createdAt:serverTimestamp()});
 await assertSucceeds(getDocs(query(collection(db,'patients'),where('branch','==','A'))));
 await assertFails(getDocs(collection(db,'patients')));
 await assertFails(getDocs(query(collection(db,'patients'),where('branch','==','B'))));
 await assertFails(getDoc(doc(db,'patients','p2')));
 const id='PAT-99111';
 await assertSucceeds(setDoc(doc(db,'patients',id),record(id)));
 await assertSucceeds(getDoc(doc(db,'patients',id)));
 await assertFails(updateDoc(doc(db,'patients',id),{name:'Unauthorized edit'}));
 await assertFails(deleteDoc(doc(db,'patients',id)));
 await assertFails(setDoc(doc(db,'patients','PAT-99112'),{...record('PAT-99112'),branch:'B',branchId:'BRN-0002'}));
 await assertFails(setDoc(doc(db,'patients','PAT-99113'),{...record('PAT-99113'),name:'',mobile:'1234'}));
 await assertFails(setDoc(doc(db,'patients','PAT-99114'),{...record('PAT-99114'),unexpectedField:'no'}));
 await assertFails(setDoc(doc(viewer,'patients','PAT-99115'),record('PAT-99115')));
 await assertFails(getDocs(query(collection(viewer,'patients'),where('branch','==','A'))));
});
test('appointment intake may reserve patient IDs but not unrelated counters',async()=>{
 const db=env.authenticatedContext('intake',{email:'intake@example.test'}).firestore();
 await env.withSecurityRulesDisabled(async ctx=>setDoc(doc(ctx.firestore(),'id_counters','patients'),{lastIssued:99120,updatedAt:serverTimestamp()}));
 const ref=doc(db,'id_counters','patients');
 await assertSucceeds(getDoc(ref));
 await assertSucceeds(updateDoc(ref,{lastIssued:99121,updatedAt:serverTimestamp()}));
 await assertFails(updateDoc(ref,{lastIssued:99120,updatedAt:serverTimestamp()}));
 await assertFails(getDoc(doc(db,'id_counters','therapists')));
});
test('administrator cross branch read',async()=>assertSucceeds(getDoc(doc(admin(),'patients','p2'))));
test('branch cannot change patient branch',async()=>assertFails(updateDoc(doc(branch(),'patients','p1'),{branch:'B'})));
test('payroll linked transaction protected',async()=>assertFails(updateDoc(doc(admin(),'transactions','pay1'),{cashOut:999})));
test('unaudited migration denied',async()=>assertFails(updateDoc(doc(admin(),'transactions','t1'),{patientId:'p1'})));
test('atomic audited migration and immutable audit',async()=>{
 const db=admin(),batch=writeBatch(db);
 batch.update(doc(db,'transactions','t1'),{patientId:'p1',patientLinkReviewedAt:serverTimestamp(),patientLinkReviewedBy:'admin'});
 batch.set(doc(db,'patient_link_audits','t1'),{patientId:'p1',reviewedAt:serverTimestamp(),reviewedBy:'admin'});
 await assertSucceeds(batch.commit());
 await assertFails(updateDoc(doc(db,'patient_link_audits','t1'),{patientId:'p2'}));
 await assertFails(deleteDoc(doc(db,'patient_link_audits','t1')));
 await assertFails(getDoc(doc(branch(),'patient_link_audits','t1')));
});

test('transaction master reassignment denied',async()=>{
 await assertFails(updateDoc(doc(admin(),'transactions','t1'),{masterId:'other'}));
 await assertFails(updateDoc(doc(branch(),'transactions','t1'),{masterId:'other'}));
});
test('anonymous transaction writes denied',async()=>assertFails(setDoc(doc(env.unauthenticatedContext().firestore(),'transactions','anon'),{branch:'A',cashIn:100})));
test('branch cannot move transaction across branches',async()=>assertFails(updateDoc(doc(branch(),'transactions','t1'),{branch:'B'})));

test('branch cannot create transaction for another branch',async()=>{
 await assertFails(setDoc(doc(branch(),'transactions','cross-branch'),{branch:'B',type:'Receipt',cashIn:100,cashOut:0}));
});
test('branch cannot read another branch transaction',async()=>{
 await env.withSecurityRulesDisabled(async ctx=>setDoc(doc(ctx.firestore(),'transactions','branch-b'),{branch:'B',type:'Receipt',cashIn:100,cashOut:0}));
 await assertFails(getDoc(doc(branch(),'transactions','branch-b')));
 await assertSucceeds(getDoc(doc(admin(),'transactions','branch-b')));
});
test('branch cannot delete transactions',async()=>{
 await assertFails(deleteDoc(doc(branch(),'transactions','t1')));
});
test('administrator cannot delete payroll linked transaction',async()=>{
 await assertFails(deleteDoc(doc(admin(),'transactions','pay1')));
});
test('branch cannot forge payroll linked transaction',async()=>{
 await assertFails(setDoc(doc(branch(),'transactions','forged-payroll'),{branch:'A',linkedPayrollId:'payroll1',type:'Payment',cashIn:0,cashOut:100}));
});

test('invalid transaction amounts denied',async()=>{
 const db=admin();
 for(const [i,amount] of [-1,'100',null,Infinity].entries()){
  await assertFails(setDoc(doc(db,'transactions','invalid-'+i),{branch:'A',type:'Receipt',cashIn:amount,cashOut:0}));
 }
 await assertFails(updateDoc(doc(db,'transactions','t1'),{cashOut:-1}));
 await assertSucceeds(setDoc(doc(db,'transactions','valid-amount'),{branch:'A',type:'Receipt',cashIn:100.25,cashOut:0}));
});

test('transaction amount limits and branch update validation',async()=>{
 const a=admin(), b=branch();
 await assertFails(setDoc(doc(a,'transactions','over-limit'),{branch:'A',type:'Receipt',cashIn:90071992547410,cashOut:0}));
 await assertFails(setDoc(doc(b,'transactions','branch-invalid-amount'),{branch:'A',type:'Payment',cashIn:0,cashOut:-100}));
 await assertSucceeds(setDoc(doc(b,'transactions','branch-valid-amount'),{branch:'A',type:'Receipt',cashIn:25.50,cashOut:0}));
 await assertFails(updateDoc(doc(b,'transactions','branch-valid-amount'),{cashIn:'25.50'}));
 await assertFails(updateDoc(doc(b,'transactions','branch-valid-amount'),{cashOut:null}));
 await assertSucceeds(updateDoc(doc(b,'transactions','branch-valid-amount'),{cashIn:30.25}));
});
test('transaction appointment link cannot be reassigned',async()=>{
 await env.withSecurityRulesDisabled(async ctx=>setDoc(doc(ctx.firestore(),'transactions','apt-linked-test'),{branch:'A',linkedAptId:'apt1',cashIn:100,cashOut:0}));
 await assertFails(updateDoc(doc(admin(),'transactions','apt-linked-test'),{linkedAptId:'apt2'}));
 await assertFails(updateDoc(doc(branch(),'transactions','apt-linked-test'),{linkedAptId:''}));
});

const auditor=()=>env.authenticatedContext('qa-auditor',{email:'qa-auditor@example.test'}).firestore();

const attendanceOnly=()=>env.authenticatedContext('attendance-only',{email:'attendance-only@example.test'}).firestore();
test('attendance-only users can read their own branch staff and therapist directories',async()=>{
  const db=attendanceOnly();
  await assertSucceeds(getDoc(doc(db,'staff','QA-STA-1')));
  await assertSucceeds(getDoc(doc(db,'therapists','QA-THE-1')));
  await assertSucceeds(getDocs(query(collection(db,'staff'),where('branch','==','A'))));
  await assertSucceeds(getDocs(query(collection(db,'therapists'),where('branch','==','A'))));
});
test('attendance-only users cannot read other branches or modify employee records',async()=>{
  const db=attendanceOnly();
  await assertFails(getDocs(collection(db,'staff')));
  await assertFails(getDocs(collection(db,'therapists')));
  await assertFails(getDocs(query(collection(db,'staff'),where('branch','==','B'))));
  await assertFails(getDocs(query(collection(db,'therapists'),where('branch','==','B'))));
  await assertFails(getDoc(doc(db,'staff','QA-OTHER-BRANCH')));
  await assertFails(getDoc(doc(db,'therapists','QA-OTHER-BRANCH')));
  await assertFails(updateDoc(doc(db,'staff','QA-STA-1'),{name:'Changed'}));
  await assertFails(updateDoc(doc(db,'therapists','QA-THE-1'),{name:'Changed'}));
});

const isolatedCollections=['patients','appointments','booking_requests','staff','therapists','daily_attendance','leave_requests','payroll','transactions'];

test('branches: administrator lists saved records, branch staff only their own branch',async()=>{
 const a=admin(), b=branch();
 await assertSucceeds(getDocs(collection(a,'branches')));
 await assertSucceeds(getDocs(query(collection(b,'branches'),where('name','==','A'))));
 await assertSucceeds(getDoc(doc(b,'branches','QA-BRN-1')));
 await assertFails(getDoc(doc(b,'branches','QA-BRN-2')));
 await assertFails(getDocs(collection(b,'branches')));
 await assertFails(getDocs(query(collection(b,'branches'),where('name','==','B'))));
 await assertFails(getDocs(collection(env.unauthenticatedContext().firestore(),'branches')));
});

test('branches: direct creation/deletion blocked; admin edit succeeds, staff edit denied',async()=>{
 const a=admin(), b=branch();
 await assertFails(setDoc(doc(a,'branches','UNLICENSED-NEW'),{name:'C',address:'No'}));
 await assertFails(deleteDoc(doc(a,'branches','QA-BRN-1')));
 await assertFails(updateDoc(doc(b,'branches','QA-BRN-1'),{address:'Changed'}));
 await assertFails(updateDoc(doc(a,'branches','QA-BRN-1'),{name:'Renamed'}));
 await assertSucceeds(updateDoc(doc(a,'branches','QA-BRN-1'),{address:'QA-only, updated'}));
});

test('all branch-scoped clinical and accounting collections deny unscoped and cross-branch lists',async()=>{
 const a=admin(), b=auditor();
 for(const collectionName of isolatedCollections){
  await env.withSecurityRulesDisabled(async ctx=>{
   await setDoc(doc(ctx.firestore(),collectionName,'QA-OTHER-BRANCH'),{branch:'B',name:'Not visible to branch A'});
  });
  await assertSucceeds(getDocs(query(collection(b,collectionName),where('branch','==','A'))));
  await assertFails(getDocs(collection(b,collectionName)));
  await assertFails(getDocs(query(collection(b,collectionName),where('branch','==','B'))));
  await assertFails(getDoc(doc(b,collectionName,'QA-OTHER-BRANCH')));
  await assertSucceeds(getDocs(collection(a,collectionName)));
 }
});

test('tasks: device-local policy denies branch cloud reads and writes; admin recovery is read-only',async()=>{
 const b=auditor(), a=admin();
 await assertFails(getDocs(query(collection(b,'tasks'),where('ownerUid','==','qa-auditor'))));
 await assertFails(getDocs(collection(b,'tasks')));
 await assertFails(getDoc(doc(b,'tasks','QA-LEGACY-TASK')));
 await assertFails(setDoc(doc(b,'tasks','QA-LEGACY-TASK'),{ownerUid:'qa-auditor'}));
 await assertSucceeds(getDocs(collection(a,'tasks')));
 await assertFails(setDoc(doc(a,'tasks','QA-LEGACY-TASK'),{ownerUid:'qa-auditor'}));
});

test('forged or mismatched profile UID cannot view saved branches',async()=>{
 await env.withSecurityRulesDisabled(async ctx=>{
  await setDoc(doc(ctx.firestore(),'users','qa-mismatch@example.test'),{authUid:'other-uid',role:'admin'});
 });
 const mismatch=env.authenticatedContext('not-matching',{email:'qa-mismatch@example.test'}).firestore();
 await assertFails(getDocs(collection(mismatch,'branches')));
});

test('legacy active licence requires server timestamp before branch reads are permitted',async()=>{
 const ref=doc(admin(),'settings','licence');
 await env.withSecurityRulesDisabled(async ctx=>{
  await setDoc(doc(ctx.firestore(),'settings','licence'),{validUntil:'2099-12-31'});
 });
 try {
  await assertFails(getDocs(collection(admin(),'branches')));
  await assertFails(getDocs(query(collection(auditor(),'branches'),where('name','==','A'))));
  // The getCareAccess callable repairs this field using Admin SDK for active
  // legacy licences; these assertions cover the exact Firestore rule boundary.
  await env.withSecurityRulesDisabled(async ctx=>{
   await updateDoc(doc(ctx.firestore(),'settings','licence'),{
    validUntilAt:Timestamp.fromDate(new Date('2099-12-31T18:29:59.999Z'))
   });
  });
  await assertSucceeds(getDocs(collection(admin(),'branches')));
  await assertSucceeds(getDocs(query(collection(auditor(),'branches'),where('name','==','A'))));
 } finally {
  await env.withSecurityRulesDisabled(async ctx=>{
   await deleteDoc(doc(ctx.firestore(),'settings','licence'));
  });
 }
});

test('expired licence denies saved-branch reads without weakening access rules',async()=>{
 await env.withSecurityRulesDisabled(async ctx=>{
  await setDoc(doc(ctx.firestore(),'settings','licence'),{
   validUntil:'2020-01-01',validUntilAt:Timestamp.fromDate(new Date('2020-01-01T18:29:59.999Z'))
  });
 });
 try {
  await assertFails(getDocs(collection(admin(),'branches')));
  await assertFails(getDocs(query(collection(auditor(),'branches'),where('name','==','A'))));
 } finally {
  await env.withSecurityRulesDisabled(async ctx=>{
   await deleteDoc(doc(ctx.firestore(),'settings','licence'));
  });
 }
});

test('payroll: staff cannot approve or mark paid; admin approval requires audit fields',async()=>{
 const id='QA-PAYROLL-APPROVAL';
 await env.withSecurityRulesDisabled(async ctx=>setDoc(doc(ctx.firestore(),'payroll',id),{id,branch:'A',status:'Draft',netPaise:1550000,masterId:''}));
 const a=admin(), b=auditor();
 await assertFails(updateDoc(doc(b,'payroll',id),{status:'Approved',approvedAt:serverTimestamp(),approvedBy:'qa-auditor',masterId:'QA-MASTER'}));
 await assertFails(updateDoc(doc(a,'payroll',id),{status:'Approved'}));
 await assertSucceeds(updateDoc(doc(a,'payroll',id),{status:'Approved',approvedAt:serverTimestamp(),approvedBy:'admin',masterId:'QA-MASTER'}));
 await assertFails(updateDoc(doc(a,'payroll',id),{status:'Paid',paidAt:serverTimestamp(),paidBy:'admin',paymentMode:'Cash',paymentTransactionId:'QA-MISSING'}));
});
test('payroll: approval cannot silently alter net salary',async()=>{
 const id='QA-PAYROLL-TAMPER';
 await env.withSecurityRulesDisabled(async ctx=>setDoc(doc(ctx.firestore(),'payroll',id),{id,branch:'A',status:'Draft',netPaise:1550000,masterId:''}));
 await assertFails(updateDoc(doc(admin(),'payroll',id),{status:'Approved',approvedAt:serverTimestamp(),approvedBy:'admin',masterId:'QA-MASTER',netPaise:1}));
});

test('administrator can edit draft payroll but cannot delete finalized payroll',async()=>{
 const db=admin();
 await env.withSecurityRulesDisabled(async ctx=>{
  for(const status of ['Draft','Approved','Paid','Reversed','Cancelled']){
   const id='QA-PROTECT-'+status;
   await setDoc(doc(ctx.firestore(),'payroll',id),{id,branch:'A',status,netPaise:10000,dailyWagePaise:10000});
   await setDoc(doc(ctx.firestore(),'payroll_keys',id),{payrollId:id,branch:'A'});
  }
 });
 await assertSucceeds(updateDoc(doc(db,'payroll','QA-PROTECT-Draft'),{dailyWagePaise:12000,netPaise:12000,updatedAt:serverTimestamp()}));
 for(const status of ['Approved','Paid','Reversed','Cancelled']){
  await assertFails(deleteDoc(doc(db,'payroll','QA-PROTECT-'+status)));
  await assertFails(deleteDoc(doc(db,'payroll_keys','QA-PROTECT-'+status)));
 }
 const batch=writeBatch(db);
 batch.delete(doc(db,'payroll_keys','QA-PROTECT-Draft'));
 batch.delete(doc(db,'payroll','QA-PROTECT-Draft'));
 await assertSucceeds(batch.commit());
});

test('branch-scoped leave requests may include a verified permanent branch ID',async()=>{
 const db=env.authenticatedContext('leave-writer',{email:'leave-writer@example.test'}).firestore();
 const create=(id,branchId,branch='A')=>setDoc(doc(db,'leave_requests',id),{
   leaveId:id,date:'2026-12-26',empId:'QA-STA-1',empName:'QA Staff Member',
   empType:'staff',branch,branchId,reason:'Test leave request',status:'Pending',createdAt:serverTimestamp()
 });
 await assertSucceeds(create('LEV-9001','BRN-0001'));
 await assertFails(create('LEV-9002','BRN-0002'));
 await assertFails(create('LEV-9003','BRN-9999'));
 await assertFails(create('LEV-9004','BRN-0001','B'));
});

const attendanceWriter=()=>env.authenticatedContext('attendance-writer',{email:'attendance-writer@example.test'}).firestore();
test('branch attendance writer can read same-day records and reserve an ID with role-scoped permissions',async()=>{
 const db=attendanceWriter();
 await assertSucceeds(getDocs(query(collection(db,'daily_attendance'),where('branch','==','A'),where('date','==','2026-12-27'))));
 await assertFails(getDocs(collection(db,'daily_attendance')));
 const attendanceId=await assertSucceeds(runTransaction(db,async tx=>{
   const counterRef=doc(db,'id_counters','daily_attendance');
   const counter=await tx.get(counterRef);
   const next=Number(counter.data().lastIssued)+1;
   const id='ATT-'+String(next).padStart(4,'0');
   const target=doc(db,'daily_attendance',id);
   const existing=await tx.get(target);
   if(existing.exists())throw Error('Synthetic test ID collision');
   tx.update(counterRef,{lastIssued:next,updatedAt:serverTimestamp()});
   return id;
 }));
 await assertSucceeds(setDoc(doc(db,'daily_attendance',attendanceId),{
   id:attendanceId,date:'2026-12-27',empId:'QA-STA-1',empName:'QA Staff Member',
   empType:'Staff',branch:'A',branchId:'BRN-0001',status:'Present',notes:'',
   createdAt:serverTimestamp(),updatedAt:serverTimestamp()
 }));
 await assertSucceeds(updateDoc(doc(db,'daily_attendance',attendanceId),{status:'Half-Day',updatedAt:serverTimestamp()}));
 await assertFails(updateDoc(doc(db,'daily_attendance',attendanceId),{branch:'B',branchId:'BRN-0002'}));
 await assertFails(deleteDoc(doc(db,'daily_attendance',attendanceId)));
});

test('attendance view-only branch account cannot create or reserve IDs',async()=>{
 const db=attendanceOnly();
 await assertSucceeds(getDocs(query(collection(db,'daily_attendance'),where('branch','==','A'),where('date','==','2026-12-27'))));
 await assertFails(getDoc(doc(db,'id_counters','daily_attendance')));
 await assertFails(setDoc(doc(db,'daily_attendance','ATT-9989'),{
   id:'ATT-9989',date:'2026-12-27',empId:'QA-STA-1',
   empName:'QA Staff Member',empType:'Staff',branch:'A',branchId:'BRN-0001',
   status:'Present',notes:''
 }));
});

test('attendance writer cannot post another branch or use a mismatched registered branch ID',async()=>{
 const db=attendanceWriter();
 const record={date:'2026-12-27',empId:'QA-STA-1',empName:'QA Staff Member',
   empType:'Staff',branch:'A',branchId:'BRN-0001',status:'Present',notes:''};
 await assertFails(setDoc(doc(db,'daily_attendance','ATT-9990'),{...record,branch:'B',branchId:'BRN-0002'}));
 await assertFails(setDoc(doc(db,'daily_attendance','ATT-9991'),{...record,branchId:'BRN-0002'}));
 await assertFails(setDoc(doc(db,'daily_attendance','ATT-9992'),{...record,branchId:'BRN-9999'}));
});


const payrollViewer=()=>env.authenticatedContext('payroll-viewer',{email:'payroll-viewer@example.test'}).firestore();
test('branch payroll viewers can read own-branch staff, therapists and attendance but cannot read other branches',async()=>{
 const db=payrollViewer();
 for(const collectionName of ['staff','therapists','daily_attendance']){
   await assertSucceeds(getDocs(query(collection(db,collectionName),where('branch','==','A'))));
   await assertFails(getDocs(collection(db,collectionName)));
   await assertFails(getDocs(query(collection(db,collectionName),where('branch','==','B'))));
 }
 await assertSucceeds(getDoc(doc(db,'staff','QA-STA-1')));
 await assertSucceeds(getDoc(doc(db,'therapists','QA-THE-1')));
 await assertFails(getDoc(doc(db,'staff','QA-OTHER-BRANCH')));
 await assertFails(getDoc(doc(db,'therapists','QA-OTHER-BRANCH')));
 await assertFails(setDoc(doc(db,'daily_attendance','ATT-NO-WRITE'),{branch:'A',date:'2026-12-27',status:'Present'}));
});

test('accounting vouchers are balanced, admin-only and immutable',async()=>{
 const db=admin();
 await env.withSecurityRulesDisabled(async ctx=>{
  const seed=ctx.firestore();
  await setDoc(doc(seed,'ledgers','LDR-9901'),{name:'QA Cash',group:'Assets',subgroup:'Cash in Hand',opAmt:0});
  await setDoc(doc(seed,'ledgers','LDR-9902'),{name:'QA Income',group:'Income',subgroup:'Sales',opAmt:0});
 });
 const v={date:'2026-12-01',type:'Receipt',branch:'A',debitId:'LDR-9901',creditId:'LDR-9902',amountPaise:12345,narration:'QA voucher',sourceId:'',createdBy:'admin',createdAt:serverTimestamp()};
 await assertFails(setDoc(doc(db,'accounting_vouchers','VCH-9900'),{...v,creditId:v.debitId}));
 await assertFails(setDoc(doc(db,'accounting_vouchers','VCH-9900'),{...v,amountPaise:12.5}));
 await assertFails(setDoc(doc(db,'accounting_vouchers','VCH-9900'),{...v,creditId:'missing'}));
 await assertFails(setDoc(doc(db,'accounting_vouchers','invalid-id'),v));
 await assertFails(setDoc(doc(branch(),'accounting_vouchers','VCH-9900'),{...v,createdBy:'branch'}));
 await assertSucceeds(setDoc(doc(db,'accounting_vouchers','VCH-9901'),v));
 await assertFails(updateDoc(doc(db,'accounting_vouchers','VCH-9901'),{amountPaise:1}));
 await assertFails(deleteDoc(doc(db,'accounting_vouchers','VCH-9901')));
 await assertFails(getDoc(doc(branch(),'accounting_vouchers','VCH-9901')));
 await assertSucceeds(setDoc(doc(db,'id_counters','accounting_vouchers'),{lastIssued:9901,updatedAt:serverTimestamp()}));
});
test('legacy voucher link requires atomic matching source and rejects duplicate posting',async()=>{
 const db=admin();
 await env.withSecurityRulesDisabled(async ctx=>{
  const seed=ctx.firestore();
  await setDoc(doc(seed,'ledgers','LDR-9911'),{name:'QA Cash',group:'Assets',subgroup:'Cash in Hand'});
  await setDoc(doc(seed,'ledgers','LDR-9912'),{name:'QA Patient',group:'Assets',subgroup:'Sundry Debtors'});
  await setDoc(doc(seed,'transactions','TRA-9911'),{type:'Receipt',branch:'A',date:'2026-12-01',dateKey:'2026-12-01',cashIn:12.34,cashOut:0});
 });
 const v={date:'2026-12-01',type:'Receipt',branch:'A',debitId:'LDR-9911',creditId:'LDR-9912',amountPaise:1234,narration:'QA source',sourceId:'TRA-9911',createdBy:'admin',createdAt:serverTimestamp()};
 await assertFails(setDoc(doc(db,'accounting_vouchers','VCH-9910'),v));
 await assertFails(setDoc(doc(db,'accounting_voucher_links','TRA-9911'),{voucherId:'VCH-9910'}));
 const wrong=writeBatch(db);
 wrong.set(doc(db,'accounting_vouchers','VCH-9910'),{...v,amountPaise:1235});
 wrong.set(doc(db,'accounting_voucher_links','TRA-9911'),{voucherId:'VCH-9910'});
 await assertFails(wrong.commit());
 const batch=writeBatch(db);
 batch.set(doc(db,'accounting_vouchers','VCH-9911'),v);
 batch.set(doc(db,'accounting_voucher_links','TRA-9911'),{voucherId:'VCH-9911'});
 await assertSucceeds(batch.commit());
 const dup=writeBatch(db);
 dup.set(doc(db,'accounting_vouchers','VCH-9912'),v);
 dup.set(doc(db,'accounting_voucher_links','TRA-9911'),{voucherId:'VCH-9912'});
 await assertFails(dup.commit());
});

test('branch accounting defaults are admin-only and verify real ledger groups',async()=>{
 const db=admin();
 await env.withSecurityRulesDisabled(async ctx=>{
  const seed=ctx.firestore();
  await setDoc(doc(seed,'ledgers','LDR-9921'),{name:'QA Cash',group:'Assets',subgroup:'Cash in Hand'});
  await setDoc(doc(seed,'ledgers','LDR-9922'),{name:'QA Income',group:'Income',subgroup:'Sales'});
  await setDoc(doc(seed,'ledgers','LDR-9923'),{name:'QA Bank',group:'Assets',subgroup:'Bank Account'});
 });
 const data={branch:'A',incomeId:'LDR-9922',cashId:'LDR-9921',bankId:'LDR-9923',updatedBy:'admin',updatedAt:serverTimestamp()};
 const ref=doc(db,'accounting_branch_mappings','BRN-0001');
 await assertFails(setDoc(ref,{...data,branch:'B'}));
 await assertFails(setDoc(ref,{...data,cashId:'LDR-9922'}));
 await assertFails(setDoc(ref,{...data,bankId:'LDR-9921'}));
 await assertFails(setDoc(doc(branch(),'accounting_branch_mappings','BRN-0001'),{...data,updatedBy:'branch'}));
 await assertSucceeds(setDoc(ref,data));
 await assertSucceeds(getDoc(ref));
 await assertFails(getDoc(doc(branch(),'accounting_branch_mappings','BRN-0001')));
 await assertFails(deleteDoc(ref));
});

test('Developer audit reports and issue statuses cannot be accessed through client Firestore rules',async()=>{
 for(const name of ['developer_audit_reports','developer_audit_issues']){
  await env.withSecurityRulesDisabled(async ctx=>{
   await setDoc(doc(ctx.firestore(),name,'QA-PRIVATE-AUDIT'),{commit:'a'.repeat(40),status:'open'});
  });
  for(const client of [admin(),branch()]){
   await assertFails(getDoc(doc(client,name,'QA-PRIVATE-AUDIT')));
   await assertFails(getDocs(collection(client,name)));
   await assertFails(setDoc(doc(client,name,'QA-PRIVATE-NEW'),{commit:'b'.repeat(40)}));
   await assertFails(deleteDoc(doc(client,name,'QA-PRIVATE-AUDIT')));
  }
 }
});

test('active patient recovery maintenance blocks all client patient and appointment writes but preserves reads',async()=>{
  const maintenance=doc(admin(),'settings','patient_recovery');
  await env.withSecurityRulesDisabled(async ctx=>{
    await setDoc(doc(ctx.firestore(),'settings','patient_recovery'),{
      active:true,startedBy:'admin',sessionId:'qa-guard',
      expiresAt:Timestamp.fromMillis(Date.now()+10*60*1000)
    });
  });
  try{
    await assertSucceeds(getDoc(doc(admin(),'patients','p1')));
    await assertFails(setDoc(doc(admin(),'patients','PAT-9999'),{name:'Blocked',mobile:'9876543210',branch:'A'}));
    await assertFails(updateDoc(doc(admin(),'patients','p1'),{notes:'blocked during maintenance'}));
    await assertFails(setDoc(doc(admin(),'appointments','APT-9999'),{name:'Blocked',mobile:'9876543210',branch:'A',date:'2026-12-31'}));
    await assertFails(setDoc(doc(admin(),'id_counters','patients'),{lastIssued:9999,updatedAt:serverTimestamp()}));
    await assertSucceeds(getDoc(maintenance));
  }finally{
    await env.withSecurityRulesDisabled(async ctx=>{
      await deleteDoc(doc(ctx.firestore(),'settings','patient_recovery'));
    });
  }
  await assertSucceeds(updateDoc(doc(admin(),'patients','p1'),{notes:'allowed after maintenance'}));
});

test('single therapist attendance preserves legacy metadata and skips inaccessible occupied IDs atomically',async()=>{
 const {createBranchAttendance}=await import('../modules/hr/attendance/create-attendance.mjs');
 const db=attendanceWriter(), counter=doc(db,'id_counters','daily_attendance');
 const payload={date:'2027-01-01',branch:'A',branchId:'BRN-0001',empType:'Therapist',empId:'QA-TH-1',empName:'QA Therapist',status:'Present',notes:''};
 await env.withSecurityRulesDisabled(async ctx=>{
   const seed=ctx.firestore();
   await setDoc(doc(seed,'id_counters','daily_attendance'),{lastIssued:12000,legacy:true,updatedAt:serverTimestamp()});
   await setDoc(doc(seed,'daily_attendance','ATT-12001'),{...payload,branch:'B',branchId:'BRN-0002'});
 });
 const create=data=>createBranchAttendance(db,data,{doc,runTransaction,serverTimestamp},()=>{});
 await assertFails(getDoc(doc(db,'daily_attendance','ATT-12001')));
 await assertFails(updateDoc(counter,{legacy:false,lastIssued:12001,updatedAt:serverTimestamp()}));
 const id=await assertSucceeds(create(payload));
 if(id!=='ATT-12002'||(await getDoc(counter)).data().legacy!==true)throw Error('Unexpected reservation');
 if((await getDoc(doc(db,'daily_attendance',id))).data().branch!=='A')throw Error('Branch mismatch');
 await assertFails(create({...payload,branch:'B',branchId:'BRN-0002'}));
 if((await getDoc(counter)).data().lastIssued!==12002)throw Error('Failed write advanced the counter');
});

test('branch roster saves 38 marks across an inaccessible occupied ID, then edits without duplicate records',async()=>{
 const {saveBranchRoster}=await import('../modules/hr/attendance/create-attendance.mjs');
 const db=attendanceWriter(),api={doc,runTransaction,serverTimestamp};
 const date='2027-01-08';
 // Model production accounts that cannot read any unallocated attendance ID.
 const guardedApi={...api,runTransaction:(store,fn)=>runTransaction(store,tx=>fn({
   get(ref){if(ref.path.startsWith('daily_attendance/'))throw Error('Unexpected candidate read');return tx.get(ref);},
   set:(...args)=>tx.set(...args),update:(...args)=>tx.update(...args)
 }))};
 await env.withSecurityRulesDisabled(async ctx=>{
   const seed=ctx.firestore();
   await setDoc(doc(seed,'id_counters','daily_attendance'),{lastIssued:15000,legacy:true});
   await setDoc(doc(seed,'daily_attendance','ATT-15002'),{branch:'B',date});
   await setDoc(doc(seed,'daily_attendance','ATT-15004'),{branch:'A',date:'2026-12-31',empId:'original'});
 });
 const rows=Array.from({length:38},(_,i)=>({data:{date,branch:'A',branchId:'BRN-0001',empType:i%2?'Staff':'Therapist',empId:'QA-'+i,empName:'Example '+i,status:i===1||i===2?'Leave':'Present',notes:''}}));
 let confirmed=0;
 const save=items=>saveBranchRoster(db,items,items.every(r=>!r.id)?guardedApi:api,()=>{},group=>{confirmed+=group.length;});
 await assertSucceeds(save(rows));
 const read=()=>getDocs(query(collection(db,'daily_attendance'),where('branch','==','A'),where('date','==',date)));
 const saved=await read();
 if(confirmed!==38||saved.size!==38||saved.docs.filter(d=>d.data().status==='Present').length!==36)throw Error('Wrong attendance totals');
 await assertSucceeds(save(saved.docs.map(d=>({id:d.id,original:d.data().status,data:{...d.data(),status:'Present'}}))));
 if((await read()).size!==38||confirmed!==76)throw Error('Edit created duplicates');
 await assertFails(save([{data:{...rows[0].data,branch:'B',branchId:'BRN-0002'}}]));
});

test('server-stamped attendance creation cannot replace an existing same-branch mark',async()=>{
 const db=attendanceWriter(), ref=doc(db,'daily_attendance','ATT-19000');
 const payload={branch:'A',branchId:'BRN-0001',empId:'original',status:'Present',date:'2027-01-01'};
 await env.withSecurityRulesDisabled(async ctx=>setDoc(doc(ctx.firestore(),'daily_attendance','ATT-19000'),payload));
 await assertFails(setDoc(ref,{...payload,empId:'replacement',createdAt:serverTimestamp()}));
 await assertSucceeds(updateDoc(ref,{status:'Leave',updatedAt:serverTimestamp()}));
 if((await getDoc(ref)).data().empId!=='original')throw Error('Overwrote original employee');
});

test('six branch editors can duplicate-check and update own appointments with registered branch IDs only',async()=>{
 const names=['QA Clinic One','QA Clinic Two','QA Clinic Three','QA Clinic Four','QA Clinic Five','QA Home Care'];
 await env.withSecurityRulesDisabled(async ctx=>{
   const db=ctx.firestore();
   for(let i=0;i<names.length;i++){
     const uid='apt-editor-'+i, branchId='BRN-'+String(101+i).padStart(4,'0'), name=names[i];
     await setDoc(doc(db,'branches',branchId),{name});
     await setDoc(doc(db,'users',uid+'@example.test'),{authUid:uid,role:'user',branch:name,branchId,modulePermissions:{'view-appointments':{view:true,add:true,edit:true}}});
     await setDoc(doc(db,'appointments','QA-EDIT-'+i),{branch:name,branchId,date:'2027-01-02',time:'10:00',therapist:'Synthetic Therapist',mobile:'9876543210',patientId:'PAT-9000',masterId:'LDM-9000',fee:500,advance:0});
   }
 });
 for(let i=0;i<names.length;i++){
   const uid='apt-editor-'+i, branchId='BRN-'+String(101+i).padStart(4,'0'), name=names[i];
   const db=env.authenticatedContext(uid,{email:uid+'@example.test'}).firestore();
   const ref=doc(db,'appointments','QA-EDIT-'+i);
   const other=(i+1)%names.length;
   await assertSucceeds(getDoc(ref));
   await assertSucceeds(getDocs(query(collection(db,'appointments'),where('branch','==',name),where('date','==','2027-01-02'),where('time','==','10:00'),where('therapist','==','Synthetic Therapist'),where('mobile','==','9876543210'))));
   await assertSucceeds(updateDoc(ref,{branch:name,branchId,advance:100,billingSyncStatus:'pending',updatedAt:serverTimestamp()}));
   await assertFails(updateDoc(ref,{branch:names[other],branchId:'BRN-'+String(101+other).padStart(4,'0')}));
   await assertFails(updateDoc(ref,{branchId:'BRN-'+String(101+other).padStart(4,'0')}));
   await assertFails(updateDoc(doc(db,'appointments','QA-EDIT-'+other),{advance:999}));
 }
 const viewer=env.authenticatedContext('appointment-viewer',{email:'appointment-viewer@example.test'}).firestore();
 await env.withSecurityRulesDisabled(ctx=>setDoc(doc(ctx.firestore(),'appointments','QA-VIEW-ONLY'),{branch:'A',branchId:'BRN-0001'}));
 await assertFails(updateDoc(doc(viewer,'appointments','QA-VIEW-ONLY'),{advance:100}));
});

test('standalone patient registration with full form fields is branch scoped',async()=>{
 await env.withSecurityRulesDisabled(async ctx=>{
   const db=ctx.firestore();
   await setDoc(doc(db,'users','patient-writer@example.test'),{authUid:'patient-writer',role:'user',branch:'A',branchId:'BRN-0001',modulePermissions:{'view-patients':{view:true,add:true,edit:true}}});
 });
 const db=env.authenticatedContext('patient-writer',{email:'patient-writer@example.test'}).firestore();
 const data={id:'PAT-99880',patientId:'PAT-99880',mobile:'9876543210',name:'Synthetic Registration',nameSearch:'synthetic registration',age:'35',category:'Orthopedics',diagnosisCategory:'Orthopedics',gender:'Female',branch:'A',branchId:'BRN-0001',address:'Synthetic address',notes:'',createdAt:serverTimestamp()};
 await assertSucceeds(getDocs(query(collection(db,'patients'),where('branch','==','A'),where('mobile','==',data.mobile))));
 await assertSucceeds(setDoc(doc(db,'patients',data.id),data));
 await assertSucceeds(updateDoc(doc(db,'patients',data.id),{notes:'Synthetic update'}));
 await assertFails(updateDoc(doc(db,'patients',data.id),{branch:'B',branchId:'BRN-0002'}));
 await assertFails(setDoc(doc(db,'patients','PAT-99881'),{...data,id:'PAT-99881',patientId:'PAT-99881',branchId:'BRN-0002'}));
 const viewer=env.authenticatedContext('branch',{email:'branch@example.test'}).firestore();
 await assertFails(setDoc(doc(viewer,'patients','PAT-99882'),{...data,id:'PAT-99882',patientId:'PAT-99882'}));
});

test('previous-date roster edits commit before missing-record creation and denied groups split safely',async()=>{
 const {saveBranchRoster}=await import('../modules/hr/attendance/create-attendance.mjs');
 const db=attendanceWriter(), date='2027-01-01';
 const counter=doc(db,'id_counters','daily_attendance'), existing=doc(db,'daily_attendance','ATT-21000');
 const base={date,branch:'A',branchId:'BRN-0001',empType:'Staff',empName:'Synthetic Employee',status:'Present',notes:''};
 await env.withSecurityRulesDisabled(async ctx=>{
   const seed=ctx.firestore();
   await setDoc(doc(seed,counter.path),{lastIssued:21000,legacy:true});
   await setDoc(doc(seed,existing.path),{...base,empId:'QA-OLD'});
 });
 let denied=0, editsBeforeCounter=false, confirmed=0;
 const api={doc,serverTimestamp,runTransaction:(store,fn)=>runTransaction(store,async tx=>{
   let marks=0;
   await fn({
     get(ref){if(ref.path===counter.path&&confirmed===1)editsBeforeCounter=true;return tx.get(ref);},
     update(ref,data){if(ref.path.startsWith('daily_attendance/'))marks++;return tx.update(ref,data);},
     set(ref,data){if(ref.path.startsWith('daily_attendance/'))marks++;return tx.set(ref,data);}
   });
   if(marks>1){denied++;throw Object.assign(Error('Simulated group denial'),{code:'permission-denied'});}
 })};
 await assertSucceeds(saveBranchRoster(db,[
   {data:{...base,empId:'QA-MISSING-1'}},
   {id:'ATT-21000',original:'Present',data:{...base,empId:'QA-OLD',status:'Half-Day'}},
   {data:{...base,empId:'QA-MISSING-2'}}
 ],api,()=>{},group=>{confirmed+=group.length;}));
 const saved=await getDocs(query(collection(db,'daily_attendance'),where('branch','==','A'),where('date','==',date)));
 const expectedEmployees=['QA-OLD','QA-MISSING-1','QA-MISSING-2'];
 const fixtureRows=saved.docs.filter(mark=>expectedEmployees.includes(mark.data().empId));
 if(!denied||!editsBeforeCounter||confirmed!==3||fixtureRows.length!==3||new Set(fixtureRows.map(mark=>mark.data().empId)).size!==3)
   throw Error('Historical mixed save failed: denied='+denied+', editsFirst='+editsBeforeCounter+', confirmed='+confirmed+', fixtureRows='+fixtureRows.length);
 if((await getDoc(existing)).data().status!=='Half-Day')throw Error('Existing mark was not updated');
 if((await getDoc(counter)).data().lastIssued!==21002)throw Error('Failed group advanced the counter');
 confirmed=0;
 await assertFails(saveBranchRoster(db,[
   {data:{...base,empId:'QA-DENIED',branch:'B',branchId:'BRN-0002'}},
   {id:'ATT-21000',original:'Half-Day',data:{...base,empId:'QA-OLD',status:'Leave'}}
 ],{doc,runTransaction,serverTimestamp},()=>{},group=>{confirmed+=group.length;}));
 if(confirmed!==1||(await getDoc(existing)).data().status!=='Leave')throw Error('Correction was blocked by denied creation');
 if((await getDoc(counter)).data().lastIssued!==21002)throw Error('Denied creation advanced counter');
});


test('edit-only branch user can correct legacy attendance status without changing identity or counters',async()=>{
 const {saveBranchRoster}=await import('../modules/hr/attendance/create-attendance.mjs');
 const uid='attendance-status-editor',email=uid+'@example.test',id='ATT-QA-LEGACY-STATUS';
 const base={date:'2027-01-02',branch:'A',branchId:'legacy-branch-id',empId:'QA-STA-1',empType:'Staff',empName:'Synthetic employee',status:'Present',notes:'Preserve notes'};
 await env.withSecurityRulesDisabled(async ctx=>{
   const db=ctx.firestore();
   await setDoc(doc(db,'users',email),{authUid:uid,role:'user',branch:'A',modulePermissions:{'view-attendance':{view:true,edit:true}}});
   await setDoc(doc(db,'daily_attendance',id),base);
   await setDoc(doc(db,'daily_attendance',id+'-OTHER'),{...base,branch:'B'});
 });
 const db=env.authenticatedContext(uid,{email}).firestore(),ref=doc(db,'daily_attendance',id);
 const api={doc,runTransaction,serverTimestamp};
 let confirmed=0;
 await assertSucceeds(saveBranchRoster(db,[{id,original:'Present',data:{...base,status:'Leave',branchId:'BRN-0001'}}],api,()=>{},rows=>{confirmed+=rows.length;}));
 const saved=(await getDoc(ref)).data();
 if(confirmed!==1||saved.status!=='Leave'||saved.branchId!==base.branchId||saved.empId!==base.empId||saved.notes!==base.notes||saved.date!==base.date)throw Error('Legacy status correction changed identity or failed');
 await assertFails(updateDoc(ref,{branch:'B',status:'Half-Day',updatedAt:serverTimestamp()}));
 await assertFails(updateDoc(ref,{branchId:'BRN-0002',status:'Half-Day',updatedAt:serverTimestamp()}));
 await assertFails(updateDoc(ref,{empId:'other',status:'Half-Day',updatedAt:serverTimestamp()}));
 await assertFails(updateDoc(doc(db,'daily_attendance',id+'-OTHER'),{status:'Leave',updatedAt:serverTimestamp()}));
 await assertFails(updateDoc(doc(attendanceOnly(),'daily_attendance',id),{status:'Present',updatedAt:serverTimestamp()}));
 await assertFails(getDoc(doc(db,'id_counters','daily_attendance')));
 await assertFails(setDoc(doc(db,'daily_attendance',id+'-NEW'),{...base,branchId:'BRN-0001',createdAt:serverTimestamp()}));
});
