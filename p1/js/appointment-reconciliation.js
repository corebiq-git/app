import {auth,db} from './firebase-config.js';
import {collection,query,getDocsFromServer,limit,startAfter} from 'https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js';
import {planPatientRecovery} from './patient-recovery-plan.mjs';
import {classifyAppointmentLinks} from './appointment-reconciliation-core.mjs';
export async function previewAppointmentReconciliation({signal,onProgress}={}){
 const uid=auth.currentUser?.uid,profile=window.currentUser;
 const check=()=>{if(signal?.aborted)throw Error('Audit cancelled');if(!uid||auth.currentUser?.uid!==uid||window.currentUser!==profile||profile?.role!=='admin')throw Error('Administrator access required');};
 async function read(name){const rows=[];let cursor;while(true){check();const page=await getDocsFromServer(query(collection(db,name),...(cursor?[startAfter(cursor)]:[]),limit(200)));check();for(const d of page.docs)rows.push({...d.data(),id:d.id});onProgress?.({collection:name,records:rows.length});if(page.size<200)return rows;cursor=page.docs.at(-1);}}
 const appointments=await read('appointments'),patients=await read('patients'),transactions=await read('transactions'),links=await read('ledger_master_links'),masters=await read('ledger_masters');
 check();return {rows:classifyAppointmentLinks({appointments,patients,transactions,links,masters}),recovery:planPatientRecovery(appointments,patients),readOnly:true,consistentSnapshot:false};
}
