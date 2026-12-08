import {auth,db} from './firebase-config.js';
import {collection,getDocs,doc,query,where,runTransaction,serverTimestamp} from 'https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js';

// Advisory preview only. Never writes or returns patient names or phone numbers.
export async function previewPatientReconciliation(){
 if(!auth.currentUser || window.currentUser?.role !== 'admin') throw Error('Administrator access required.');
 const [patients,transactions,links,masters]=await Promise.all([
  getDocs(collection(db,'patients')),
  getDocs(query(collection(db,'transactions'),where('type','in',['Sales','Receipt']))),
  getDocs(query(collection(db,'ledger_master_links'),where('sourceCollection','==','patients'))),
  getDocs(query(collection(db,'ledger_masters'),where('sourceCollection','==','patients')))
 ]);
 const linkMap=new Map(links.docs.map(d=>[d.id,d.data()])),masterMap=new Map(masters.docs.map(d=>[d.id,d.data()]));
 const normalize=v=>String(v??'').trim().toLowerCase();
 const key=r=>JSON.stringify([normalize(r.branch),normalize(r.mobile)]);
 const groups=new Map(), byId=new Map();
 for(const entry of patients.docs){
  const p=entry.data();byId.set(entry.id,p);
  if(!normalize(p.branch)||!/^\d{10}$/.test(normalize(p.mobile)))continue;
  const k=key(p);const group=groups.get(k)||[];group.push(entry);groups.set(k,group);
 }
 const result={eligible:[],ambiguous:[],unmatched:[],invalidLinks:[],verified:0,excluded:0,missingMasters:[],invalidMasters:[],verifiedMasters:0};
 for(const entry of transactions.docs){
  const t=entry.data();
  if(t.linkedPayrollId||!['Sales','Receipt'].includes(t.type)){result.excluded++;continue;}
  if(t.patientId){
   const p=byId.get(t.patientId);
   if(p&&normalize(p.branch)===normalize(t.branch)){
    result.verified++;
    const link=linkMap.get(encodeURIComponent('patients:'+t.patientId));
    const master=link&&masterMap.get(link.masterId);
    if(!link||!master||link.sourceCollection!=='patients'||link.sourceId!==t.patientId||master.sourceCollection!=='patients'||master.sourceId!==t.patientId)result.invalidMasters.push(entry.id);
    else if(!t.masterId)result.missingMasters.push({transactionId:entry.id,patientId:t.patientId,proposedMasterId:link.masterId});
    else if(t.masterId!==link.masterId)result.invalidMasters.push(entry.id);
    else result.verifiedMasters++;
   }
   else result.invalidLinks.push(entry.id);
   continue;
  }
  const matches=groups.get(key(t))||[];
  if(matches.length>1){result.ambiguous.push(entry.id);continue;}
  if(matches.length!==1||!normalize(t.name)||normalize(matches[0].data().name)!==normalize(t.name)){
   result.unmatched.push(entry.id);continue;
  }
  result.eligible.push({transactionId:entry.id,proposedPatientId:matches[0].id});
 }
 return result;
}

 // Explicit single-record approval; no bulk migration.
 export async function approvePatientLink(transactionId,patientId){
  if(!auth.currentUser||window.currentUser?.role!=='admin')throw Error('Administrator access required.');
  if(![transactionId,patientId].every(v=>typeof v==='string'&&v&&!v.includes('/')))throw Error('Invalid record ID.');
  const tRef=doc(db,'transactions',transactionId),pRef=doc(db,'patients',patientId);
  await runTransaction(db,async tx=>{
   const [t,p]=await Promise.all([tx.get(tRef),tx.get(pRef)]);
   if(!t.exists()||!p.exists())throw Error('Record unavailable.');
   const a=t.data(),b=p.data(),norm=v=>String(v??'').trim().toLowerCase();
   if(a.patientId||a.linkedPayrollId||!['Sales','Receipt'].includes(a.type)||!norm(a.name)||!/^[0-9]{10}$/.test(norm(a.mobile))||!norm(b.branch)||!/^\d{10}$/.test(norm(b.mobile))||!['branch','mobile','name'].every(k=>norm(a[k])===norm(b[k])))throw Error('Mapping changed; review again.');
   tx.update(tRef,{patientId,patientLinkReviewedAt:serverTimestamp(),patientLinkReviewedBy:auth.currentUser.uid});
   tx.set(doc(db,'patient_link_audits',transactionId),{patientId,reviewedBy:auth.currentUser.uid,reviewedAt:serverTimestamp()});
  });
 }
