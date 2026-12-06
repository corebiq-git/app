import { sharedRead } from '../../../js/firebase-reads.js';
import {auth,db} from '../../../js/firebase-config.js';
import {collection,getDocs} from 'https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js';
import {ensureLedgerMaster} from '../../../js/ledger-master-service.js';
const root=document.getElementById('ledger-master-module'), el=id=>root.querySelector('#'+id);
const status=message=>{el('lmStatus').textContent=message};
function renderRecord(item) {
    const record = item.data();
    const row = document.createElement('li');
    row.className = 'lm-record';
    row.dataset.recordId = item.id;
    const name = document.createElement('strong');
    name.className = 'lm-record-name';
    name.textContent = record.name || item.id;
    const metadata = document.createElement('span');
    metadata.className = 'lm-record-meta';
    metadata.textContent = [item.id, record.sourceCollection, record.sourceId].filter(Boolean).join(' · ');
    row.append(name, metadata);
    return row;
}

const allowed=()=>auth.currentUser&&window.currentUser?.role==='admin';
let version=0;
async function load(){const v=++version,uid=auth.currentUser?.uid;el('lmList').replaceChildren();if(!allowed()){status('Administrator access required.');return;}try{const snap=await sharedRead('ledger-masters:list',()=>getDocs(collection(db,'ledger_masters')));if(v!==version||auth.currentUser?.uid!==uid)return;const records=document.createDocumentFragment();for(const item of snap.docs)records.append(renderRecord(item));el('lmList').replaceChildren(records);status(snap.empty?'No master records yet.':'');}catch(e){if(v===version&&auth.currentUser?.uid===uid)status(e.message);}}
el('lmAdd').onclick=()=>{if(allowed()){el('lmFormStatus').textContent='';el('lmDialog').showModal();}else status('Administrator access required.');};
el('lmClose').onclick=el('lmCancel').onclick=()=>el('lmDialog').close();
el('lmForm').onsubmit=async event=>{event.preventDefault();if(!allowed()||el('lmSave').disabled)return;const sourceCollection=el('lmSource').value,sourceId=el('lmRef').value.trim(),name=el('lmName').value.trim();if(!sourceId||sourceId.includes('/')||!name){el('lmFormStatus').textContent='Enter an existing record ID without slashes and a display name.';return;}el('lmFormStatus').textContent='';el('lmSave').disabled=true;try{const id=await ensureLedgerMaster(sourceCollection,sourceId,name);el('lmDialog').close();el('lmForm').reset();await load();status('Ledger Master linked: '+id);}catch(e){el('lmFormStatus').textContent=e.message;}finally{el('lmSave').disabled=false;}};
load();