import {app,auth,db} from './firebase-config.js';
import {getFunctions,httpsCallable} from 'https://www.gstatic.com/firebasejs/10.8.1/firebase-functions.js';
import {doc,getDoc,runTransaction,serverTimestamp} from 'https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js';
import {reserveNextDocumentIds} from './document-ids.js';
export async function ensureLedgerMaster(sourceCollection,sourceId,name){
 if(!auth.currentUser||window.currentUser?.role!=='admin')throw Error('Administrator access required.');
 if(!['ledgers','patients','staff','therapists','appointments'].includes(sourceCollection)||!sourceId||sourceId.includes('/'))throw Error('Invalid source reference.');
 const source=doc(db,sourceCollection,sourceId),key=doc(db,'ledger_master_links',encodeURIComponent(sourceCollection+':'+sourceId));
 const validateLink=async(link,read)=>{
 const data=link.data(),id=data.masterId;
 if(typeof id!=='string'||!id||id.includes('/')||data.sourceCollection!==sourceCollection||data.sourceId!==sourceId)throw Error('Invalid Ledger Master link; reconciliation required.');
 const master=await read(doc(db,'ledger_masters',id));
 if(!master.exists()||master.data().sourceCollection!==sourceCollection||master.data().sourceId!==sourceId)throw Error('Ledger Master mapping mismatch; reconciliation required.');
 return id;
 };
 const prior=await getDoc(key);if(prior.exists())return validateLink(prior,getDoc);
 const [id]=await reserveNextDocumentIds(db,'ledger_masters','LDM',1,true);
 const ref=doc(db,'ledger_masters',id);
 return runTransaction(db,async tx=>{
 const [link,record,existing]=await Promise.all([tx.get(key),tx.get(source),tx.get(ref)]);
 if(link.exists())return validateLink(link,ref=>tx.get(ref));
 if(!record.exists()||existing.exists())throw Error('Source unavailable or master ID collision.');
 tx.set(ref,{name:String(name||record.data().name||sourceId).trim().slice(0,150),sourceCollection,sourceId,createdAt:serverTimestamp()});
 tx.set(key,{masterId:id,sourceCollection,sourceId});return id;
 });
}
export async function tryLedgerMaster(sourceCollection,sourceId,name){
 if(window.currentUser?.role!=='admin')return null;
 try{return await ensureLedgerMaster(sourceCollection,sourceId,name);}catch(error){console.error('Ledger Master link pending:',sourceCollection,sourceId,error);return null;}
}
export async function lookupPatientLedgerMaster(patientId){
 if(!auth.currentUser||typeof patientId!=='string'||!patientId||patientId.includes('/'))throw Error('Invalid patient reference.');
 const link=await getDoc(doc(db,'ledger_master_links',encodeURIComponent('patients:'+patientId)));
 if(!link.exists())throw Error('Patient Ledger Master missing; contact administrator.');
 const data=link.data();
 if(data.sourceCollection!=='patients'||data.sourceId!==patientId||typeof data.masterId!=='string'||!data.masterId||data.masterId.includes('/'))throw Error('Invalid patient ledger mapping.');
 const master=await getDoc(doc(db,'ledger_masters',data.masterId));
 if(!master.exists()||master.data().sourceCollection!=='patients'||master.data().sourceId!==patientId)throw Error('Patient ledger mapping mismatch.');
 return data.masterId;
}

export async function ensureCarePatientLedger(patientId, appointmentId=null){
 if(!auth.currentUser||typeof patientId!=='string'||!patientId||patientId.includes('/'))throw Error('Invalid patient reference.');
 const result=await httpsCallable(getFunctions(app,'us-central1'),'ensureCarePatientLedger')({patientId,appointmentId});
 const masterId=result.data?.masterId;
 if(typeof masterId!=='string'||!masterId||masterId.includes('/'))throw Error('Patient ledger verification returned an invalid reference.');
 return masterId;
}
