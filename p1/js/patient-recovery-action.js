import {auth,db} from './firebase-config.js';
import {collection,query,getDocsFromServer,limit,startAfter,doc,runTransaction,serverTimestamp} from 'https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js';
import {reserveNextDocumentIds} from './document-ids.js';
import {planPatientRecovery} from './patient-recovery-plan.mjs';
export async function recoverOnePatient(appointmentId){
 const uid=auth.currentUser?.uid;
 const check=()=>{if(!uid||auth.currentUser?.uid!==uid||window.currentUser?.role!=='admin')throw Error('Administrator required');};
 async function read(name){const rows=[];let cursor;for(;;){check();const page=await getDocsFromServer(query(collection(db,name),...(cursor?[startAfter(cursor)]:[]),limit(200)));for(const d of page.docs)rows.push({...d.data(),id:d.id});if(page.size<200)return rows;cursor=page.docs.at(-1);}}
 check();
 const [appointments,patients]=await Promise.all([read('appointments'),read('patients')]);
 const candidate=planPatientRecovery(appointments,patients).candidates.find(c=>c.appointmentIds.includes(appointmentId));
 if(!candidate||candidate.action!=='create_patient')throw Error('Candidate changed or already exists. Refresh preview.');
 if(candidate.appointmentIds.length>100)throw Error('Large group requires manual review.');
 const [id]=await reserveNextDocumentIds(db,'patients','PAT',1,true);
 const refs=candidate.appointmentIds.map(x=>doc(db,'appointments',x));
 const patientRef=doc(db,'patients',id);
 await runTransaction(db,async tx=>{
 check();const snapshots=await Promise.all(refs.map(r=>tx.get(r)));const target=await tx.get(patientRef);
 if(target.exists()||snapshots.some(s=>!s.exists()||s.data().patientId))throw Error('Records changed. Refresh preview.');
 const fresh=planPatientRecovery(snapshots.map(s=>({...s.data(),id:s.id})),[]).candidates;
 if(fresh.length!==1||JSON.stringify(fresh[0].patient)!==JSON.stringify(candidate.patient))throw Error('Identity changed. Refresh preview.');
 tx.set(patientRef,{...candidate.patient,id,patientId:id,createdAt:serverTimestamp(),recoveredBy:uid,recoveredAt:serverTimestamp()});
 for(const ref of refs)tx.update(ref,{patientId:id,patientRecoveryAt:serverTimestamp(),patientRecoveryBy:uid});
 });
 return id;
}
