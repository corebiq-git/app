import { sharedRead } from '../../../js/firebase-reads.js';
import {auth,db} from '../../../js/firebase-config.js';
import {collection,getDocs} from 'https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js';
import {ensureLedgerMaster} from '../../../js/ledger-master-service.js';
const root=document.getElementById('ledger-master-module'), el=id=>root.querySelector('#'+id);
const status=message=>{el('lmStatus').textContent=message};
const allowed=()=>auth.currentUser&&window.currentUser?.role==='admin';
let version=0;
async function load(){const v=++version,uid=auth.currentUser?.uid;el('lmList').replaceChildren();if(!allowed()){status('Administrator access required.');return;}try{const snap=await sharedRead('ledger-masters:list',()=>getDocs(collection(db,'ledger_masters')));if(v!==version||auth.currentUser?.uid!==uid)return;for(const item of snap.docs){const d=item.data();const row=document.createElement('div');row.className='lm-record';row.textContent=[item.id,d.name,d.sourceCollection,d.sourceId].join(' · ');el('lmList').append(row);}status(snap.empty?'No master records yet.':'');}catch(e){if(v===version&&auth.currentUser?.uid===uid)status(e.message);}}
el('lmAdd').onclick=()=>{if(allowed())el('lmDialog').showModal();else status('Administrator access required.');};
el('lmCancel').onclick=()=>el('lmDialog').close();
el('lmForm').onsubmit=async event=>{event.preventDefault();if(!allowed()||el('lmSave').disabled)return;const sourceCollection=el('lmSource').value,sourceId=el('lmRef').value.trim(),name=el('lmName').value.trim();if(!sourceId||sourceId.includes('/')||!name)return;el('lmSave').disabled=true;try{const id=await ensureLedgerMaster(sourceCollection,sourceId,name);el('lmDialog').close();el('lmForm').reset();await load();status('Ledger Master linked: '+id);}catch(e){status(e.message); }finally{el('lmSave').disabled=false;}};
load();