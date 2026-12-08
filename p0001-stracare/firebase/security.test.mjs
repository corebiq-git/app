import {test,before,after} from 'node:test';
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment,assertSucceeds,assertFails} from '@firebase/rules-unit-testing';
import {doc,getDoc,setDoc,updateDoc,deleteDoc,serverTimestamp,writeBatch} from 'firebase/firestore';
let env;
before(async()=>{
 env=await initializeTestEnvironment({projectId:'demo-stracare',firestore:{rules:readFileSync(new URL('./firestore.rules',import.meta.url),'utf8')}});
 await env.clearFirestore();
 await env.withSecurityRulesDisabled(async ctx=>{
 const db=ctx.firestore();
 for(const [id,data] of Object.entries({
  'admin@example.test':{authUid:'admin',role:'admin'},
  'branch@example.test':{authUid:'branch',role:'user',branch:'A',modulePermissions:{
   'view-patients':{view:true},
   'view-transaction':{view:true,add:true,edit:true,delete:false}
  }}
 }))await setDoc(doc(db,'users',id),data);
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
