import {auth,db} from '../../../js/firebase-config.js';
import {collection,addDoc,query,orderBy,limit,getDocsFromServer,serverTimestamp} from 'https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js';
const root=document.getElementById('care-app-updates');
if(root){
 const el=id=>root.querySelector('#'+id), dialog=el('app-update-dialog'), form=el('app-update-form'), list=el('app-update-list'), status=el('app-update-status');
 const canPublish=()=>auth.currentUser?.emailVerified===true&&auth.currentUser?.email?.toLowerCase()==='corebiq@gmail.com';
 let version=0;
 async function loadUpdates(){
   const request=++version,user=auth.currentUser;
   list.replaceChildren();el('add-app-update').hidden=!canPublish();
   if(!user){status.textContent='Sign in to view updates.';return;}
   status.textContent='Loading updates…';
   try{
     const snap=await getDocsFromServer(query(collection(db,'app_updates'),orderBy('date','desc'),limit(100)));
     if(!root.isConnected||request!==version||auth.currentUser?.uid!==user.uid)return;
     list.replaceChildren();status.textContent=snap.empty?'No updates published yet.':'';
     for(const doc of snap.docs){
       const d=doc.data(),card=document.createElement('article');card.className='update-card';
       const icon=document.createElement('span');icon.className='update-symbol';icon.setAttribute('aria-hidden','true');icon.innerHTML='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
       const body=document.createElement('div');body.className='update-content';const title=document.createElement('h2');title.textContent='App Update';const date=document.createElement('div');date.className='update-date';date.textContent=String(d.date||'').split('-').reverse().join('-');const text=document.createElement('p');text.textContent=d.updates||'';body.append(title,date,text);card.append(icon,body);list.append(card);
     }
   }catch(error){if(root.isConnected&&request===version){list.replaceChildren();status.textContent='Unable to load updates. Check access and connection.';}}
 }
 auth.authStateReady().then(()=>{if(root.isConnected)loadUpdates();}).catch(()=>{status.textContent='Unable to verify sign-in.';});
 el('add-app-update').onclick=()=>{if(!canPublish())return;form.reset();el('app-update-error').textContent='';el('app-update-date').value=window.getLocalDateString();dialog.showModal();};
 el('cancel-app-update').onclick=()=>dialog.close();
 form.onsubmit=async e=>{e.preventDefault();if(!canPublish())return;const date=el('app-update-date').value,updates=el('app-update-text').value.trim(),button=el('save-app-update');if(!date||!updates||button.disabled)return;button.disabled=true;el('app-update-error').textContent='';try{await addDoc(collection(db,'app_updates'),{date,updates,createdAt:serverTimestamp(),createdBy:auth.currentUser.uid});dialog.close();form.reset();await loadUpdates();}catch(e){el('app-update-error').textContent='Unable to publish. Check Firestore permissions and connection.';}finally{button.disabled=false;}};
}
