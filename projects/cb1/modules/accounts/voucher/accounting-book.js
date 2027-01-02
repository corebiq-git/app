
import {auth,db} from '../../../js/firebase-config.js';
import {collection,doc,query,where,orderBy,documentId,limit,startAfter,getDocsFromServer,getDocFromServer,setDoc,runTransaction,serverTimestamp} from 'https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js';
import {reserveNextDocumentIds} from '../../../js/document-ids.js';
import {moneyPaise,makeReport,proposePatientPosting} from '../../../js/accounting-engine.mjs';

const root=document.getElementById('accounting-book');
if(root && window.currentUser?.role==='admin') init();
function init(){
 const $=id=>root.querySelector('#ab-'+id);
 const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const dateOK=d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&!Number.isNaN(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
 const currency=p=>(p/100).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
 const side=p=>p===0?'0.00':currency(Math.abs(p))+' '+(p>0?'Dr':'Cr');
 const status=(s)=>{$('status').textContent=s};
 const reportStatus=s=>{$('report-status').textContent=s};
 const uid=auth.currentUser?.uid;
 const check=()=>{if(!uid||auth.currentUser?.uid!==uid||window.currentUser?.role!=='admin')throw Error('Administrator session changed. Reopen module.');};
 let accounts=[], source=null, lastRows=null, reportName='', busy=false, batchPreview=[], branchIds=new Map(), accountsLoadedAt=0;
 window.addEventListener('care:directory-changed',()=>{accountsLoadedAt=0;});
 const typeMap={Sales:'Sales',Receipt:'Receipt',Payment:'Payment',Expense:'Payment'};
 root.hidden=false;
 $('date').value=$('to').value=today();$('from').value=today().slice(0,8)+'01';
 async function all(name, constraints=[], orderField=''){
   const items=[];let cursor=null;
   do{
     check();
     const page=await getDocsFromServer(query(collection(db,name),...constraints,...(orderField?[orderBy(orderField)]:[]),orderBy(documentId()),...(cursor?[startAfter(cursor)]:[]),limit(200)));
     items.push(...page.docs.map(d=>({...d.data(),id:d.id})));
     if(items.length>10000)throw Error(name+' exceeds this report limit. No partial report generated.');
     cursor=page.size===200?page.docs.at(-1):null;
   }while(cursor);
   check();return items;
 }
 function fill(select,rows,placeholder){
   const prev=select.value;select.replaceChildren(new Option(placeholder,''));
   for(const a of rows)select.add(new Option(a.label,a.id));
   if(rows.some(a=>a.id===prev))select.value=prev;
 }
 async function loadAccounts(force=false){
   check();
   if(!force&&accountsLoadedAt&&Date.now()-accountsLoadedAt<30000)return;
   const [ledgers,masters,branches]=await Promise.all([all('ledgers'),all('ledger_masters'),all('branches')]);
   const mapped=ledgers.map(a=>{
     const n=moneyPaise(a.opAmt??0);
     if(n&& !['Dr','Cr'].includes(a.opType))throw Error('Invalid opening balance for '+a.id);
     return {id:a.id,label:(a.ledgerNo||a.id)+' · '+(a.name||a.id),name:a.name||a.id,group:a.group||'Unclassified',subgroup:a.subgroup||a.category||'',opening:a.opType==='Cr'?-n:n};
   });
   for(const a of masters)if(['patients','staff','therapists'].includes(a.sourceCollection))mapped.push({id:a.id,label:a.id+' · '+(a.name||a.sourceId),name:a.name||a.sourceId,group:a.sourceCollection==='patients'?'Assets':'Liability',subgroup:a.sourceCollection==='patients'?'Sundry Debtors':'Sundry Creditors',opening:0,sourceCollection:a.sourceCollection,sourceId:a.sourceId});
   accounts=mapped.sort((a,b)=>a.name.localeCompare(b.name));
   for(const id of ['debit','credit','account'])fill($(id),accounts,'Select ledger');
   branchIds=new Map();
   for(const branch of branches){if(!branch.name)continue;branchIds.set(branch.name,branchIds.has(branch.name)?null:branch.id);}
   const branchOptions=[...new Set(branches.map(b=>b.name).filter(Boolean))].sort().map(name=>({id:name,label:name}));
   fill($('branch'),branchOptions,'Select branch');
   fill($('batch-branch'),branchOptions,'Select branch');
   fill($('batch-income'),accounts.filter(a=>a.group==='Income'&&!a.sourceCollection),'Select income ledger');
   fill($('batch-cash'),accounts.filter(a=>a.group==='Assets'&&['Cash in Hand','Cash-in-Hand'].includes(a.subgroup)),'Select cash ledger');
   fill($('batch-bank'),accounts.filter(a=>a.group==='Assets'&&['Bank Account','Bank Accounts'].includes(a.subgroup)),'Select bank ledger');
   accountsLoadedAt=Date.now();$('workspace').hidden=false;status(accounts.length+' accounts loaded. '+(accounts.length<2?'Create at least two ledger accounts first.':''));
 }
 $('load').onclick=async()=>{if(busy)return;busy=true;$('load').disabled=true;try{await loadAccounts(true);}catch(e){status(e.message);}finally{busy=false;$('load').disabled=false;}};
 function clearSource(){source=null;for(const id of ['date','type','branch','amount'])$(id).disabled=false;}
 $('source').oninput=clearSource;
 $('entry').addEventListener('reset',()=>{clearSource();queueMicrotask(()=>{$('date').value=today();});});
 $('source-load').onclick=async()=>{
   if(busy)return;busy=true;$('source-load').disabled=true;
   try{
     check();clearSource();const id=$('source').value.trim();if(!id||id.includes('/'))throw Error('Enter a valid transaction ID.');
     const [snap,link]=await Promise.all([getDocFromServer(doc(db,'transactions',id)),getDocFromServer(doc(db,'accounting_voucher_links',id))]);check();
     if(!snap.exists())throw Error('Transaction not found.');if(link.exists())throw Error('Already posted as '+link.data().voucherId);
     const t=snap.data(),type=typeMap[t.type],date=t.dateKey||t.date;
     if(!type||!dateOK(date))throw Error('Unsupported source type or date. Complete transaction reconciliation first.');
     const p=moneyPaise(t.type==='Receipt'?t.cashIn:t.cashOut);if(p<=0)throw Error('Source amount must be positive.');
     if(!Array.from($('branch').options).some(o=>o.value===t.branch))throw Error('Source branch is not registered.');
     source={id,type,date,branch:t.branch,amountPaise:p};
     $('date').value=date;$('type').value=type;$('branch').value=t.branch;$('amount').value=(p/100).toFixed(2);
     $('narration').value=String(t.notes||t.name||'').slice(0,500);
     for(const k of ['date','type','branch','amount'])$(k).disabled=true;
     const matchingPatient=accounts.find(a=>a.id===t.masterId && a.subgroup==='Sundry Debtors');
     const liquidity=accounts.filter(a=>t.mode==='Cash'?['Cash in Hand','Cash-in-Hand'].includes(a.subgroup):t.mode==='Bank/UPI'?['Bank Account','Bank Accounts'].includes(a.subgroup):false);
     const income=accounts.filter(a=>a.group==='Income'&&a.subgroup==='Sales');
     $('debit').value='';$('credit').value='';
     if(t.type==='Receipt'){if(matchingPatient)$('credit').value=matchingPatient.id;if(liquidity.length===1)$('debit').value=liquidity[0].id;}
     if(t.type==='Sales'){if(matchingPatient)$('debit').value=matchingPatient.id;if(income.length===1)$('credit').value=income[0].id;}
     if(['Payment','Expense'].includes(t.type)&&liquidity.length===1)$('credit').value=liquidity[0].id;
     status('Loaded '+id+' · '+(t.name||'')+'. Verify the suggested accounts and select any missing account before saving.');
   }catch(e){status(e.message);}finally{busy=false;$('source-load').disabled=false;}
 };
 $('entry').onsubmit=async e=>{
   e.preventDefault();if(busy)return;busy=true;$('save').disabled=true;
   try{
     check();
     const sourceId=$('source').value.trim();
     if(sourceId&&source?.id!==sourceId)throw Error('Load the source transaction before saving.');
     const data={date:$('date').value,type:$('type').value,branch:$('branch').value,debitId:$('debit').value,creditId:$('credit').value,amountPaise:moneyPaise($('amount').value),narration:$('narration').value.trim(),sourceId,createdBy:uid};
     if(!dateOK(data.date)||!data.branch||data.amountPaise<=0||!data.debitId||!data.creditId||data.debitId===data.creditId)throw Error('Choose distinct debit and credit accounts, date, branch and positive amount.');
     const debit=accounts.find(a=>a.id===data.debitId),credit=accounts.find(a=>a.id===data.creditId);
     if(!debit||!credit)throw Error('Reload accounts.');
     const liquid=a=>['Cash in Hand','Cash-in-Hand','Bank Account','Bank Accounts'].includes(a.subgroup);
     if(data.type==='Contra'&&(!liquid(debit)||!liquid(credit)))throw Error('Contra requires two cash/bank ledgers.');
     if(data.type==='Receipt'&&!liquid(debit))throw Error('Receipt requires a cash/bank debit ledger.');
     if(data.type==='Payment'&&!liquid(credit))throw Error('Payment requires a cash/bank credit ledger.');
     if(source&&(source.date!==data.date||source.type!==data.type||source.branch!==data.branch||source.amountPaise!==data.amountPaise))throw Error('Source details changed. Reload it.');
     const [id]=await reserveNextDocumentIds(db,'accounting_vouchers','VCH',1,true);
     check();
     await runTransaction(db,async tx=>{
       check();const ref=doc(db,'accounting_vouchers',id),existing=await tx.get(ref);
       if(existing.exists())throw Error('Voucher ID conflict.');
       let link;
       if(sourceId){
         link=doc(db,'accounting_voucher_links',sourceId);
         const prior=await tx.get(link);
         if(prior.exists())throw Error('Already posted as '+prior.data().voucherId);
       }
       tx.set(ref,{...data,createdAt:serverTimestamp()});
       if(link)tx.set(link,{voucherId:id});
     });
     $('entry').reset();status('Voucher saved successfully · '+id);
     $('print').disabled=$('export').disabled=true;lastRows=null;reportStatus('Voucher saved. Generate the report again.');
   }catch(err){status(err.message);}finally{busy=false;$('save').disabled=false;}
 };

 function clearBatch(message=''){
   batchPreview=[];$('batch-post').disabled=true;$('batch-table').tBodies[0].replaceChildren();$('batch-status').textContent=message;
 }
 for(const id of ['batch-branch','batch-income','batch-cash','batch-bank','from','to'])$(id).addEventListener('change',()=>clearBatch('Settings changed. Generate a new preview.'));
 const batchMapping=()=>({branch:$('batch-branch').value,income:$('batch-income').value,cash:$('batch-cash').value,bank:$('batch-bank').value});

 function mappingBranchId(){
   const name=$('batch-branch').value,id=branchIds.get(name);
   if(!name||!id)throw Error('Select a registered branch with a unique name.');
   return id;
 }
 $('mapping-load').onclick=async()=>{
   if(busy)return;busy=true;$('mapping-load').disabled=true;clearBatch('Reading saved mapping…');
   try{
     check();const id=mappingBranchId(),name=$('batch-branch').value;
     const snap=await getDocFromServer(doc(db,'accounting_branch_mappings',id));check();
     if($('batch-branch').value!==name)throw Error('Branch selection changed.');
     if(!snap.exists())throw Error('No saved mapping for this branch.');
     const data=snap.data();
     if(data.branch!==name)throw Error('Branch name changed. Verify and save a new mapping.');
     for(const key of ['income','cash','bank']){
       const select=$('batch-'+key),value=data[key+'Id']||'';
       select.value=Array.from(select.options).some(o=>o.value===value)?value:'';
     }
     const missing=['income','cash','bank'].filter(k=>data[k+'Id']&&!$('batch-'+k).value);
     clearBatch(missing.length?'Saved mapping loaded, but '+missing.join(', ')+' requires review.':'Saved mapping loaded. Preview entries before posting.');
   }catch(e){clearBatch(e.message);}finally{busy=false;$('mapping-load').disabled=false;}
 };
 $('mapping-save').onclick=async()=>{
   if(busy)return;busy=true;$('mapping-save').disabled=true;clearBatch('');
   try{
     check();const id=mappingBranchId(),m=batchMapping();
     if(!(m.income||m.cash||m.bank))throw Error('Select at least one accounting ledger.');
     if(new Set([m.income,m.cash,m.bank].filter(Boolean)).size!==[m.income,m.cash,m.bank].filter(Boolean).length)throw Error('Choose distinct accounting ledgers.');
     if(!window.confirm('Save these ledger mappings for '+m.branch+'? This does not post any transactions.'))return;
     await setDoc(doc(db,'accounting_branch_mappings',id),{branch:m.branch,incomeId:m.income,cashId:m.cash,bankId:m.bank,updatedBy:uid,updatedAt:serverTimestamp()});check();
     clearBatch('Branch mapping saved. Preview and confirm the entries before posting.');
   }catch(e){clearBatch(e.message);}finally{busy=false;$('mapping-save').disabled=false;}
 };
 const samePosting=(a,b)=>a&&b&&['sourceId','date','type','branch','debitId','creditId','amountPaise','narration'].every(k=>a[k]===b[k]);
 $('batch-preview').onclick=async()=>{
   if(busy)return;busy=true;$('batch-preview').disabled=true;clearBatch('Reading unposted patient transactions…');
   try{
     check();await loadAccounts();const mapping=batchMapping(),from=$('from').value,to=$('to').value;
     if(!mapping.branch||!dateOK(from)||!dateOK(to)||from>to||!(mapping.income||mapping.cash||mapping.bank))throw Error('Select branch, dates and at least one account mapping.');
     // Fetch only this branch and period. Legacy normalized ISO dates may
     // exist in either field until the date-key migration completes.
     const migration=await getDocFromServer(doc(db,'migration_status','transaction_date_key_v2'));
     const fields=migration.exists()&&migration.data().status==='complete'?['dateKey']:['dateKey','date'];
     const pages=await Promise.all(fields.map(field=>all('transactions',[where('branch','==',mapping.branch),where(field,'>=',from),where(field,'<=',to)],field)));
     const legacy=[...new Map(pages.flat().map(t=>[t.id,t])).values()];
     const eligible=legacy.map(t=>proposePatientPosting(t,accounts,mapping,from,to)).filter(Boolean);
     const links=[];
     // Only look up reconciliation links for the eligible source IDs.
     for(let i=0;i<eligible.length;i+=30){
       const ids=eligible.slice(i,i+30).map(v=>v.sourceId);
       links.push(...await all('accounting_voucher_links',[where(documentId(),'in',ids)]));
     }
     if(JSON.stringify(mapping)!==JSON.stringify(batchMapping())||from!==$('from').value||to!==$('to').value)throw Error('Settings changed. Preview again.');
     const linked=new Set(links.map(l=>l.id));
     const candidates=eligible.filter(t=>!linked.has(t.sourceId)).sort((a,b)=>a.date.localeCompare(b.date)||a.sourceId.localeCompare(b.sourceId));
     batchPreview=candidates.slice(0,50);
     const names=new Map(accounts.map(a=>[a.id,a.label]));
     for(const v of batchPreview){const row=$('batch-table').tBodies[0].insertRow();for(const x of [v.sourceId,v.date,v.type,names.get(v.debitId),names.get(v.creditId),currency(v.amountPaise)])row.insertCell().textContent=x;}
     $('batch-status').textContent=batchPreview.length+' of '+candidates.length+' eligible entries ready for review. No records written.';
     $('batch-post').disabled=!batchPreview.length;
   }catch(e){clearBatch(e.message);}finally{busy=false;$('batch-preview').disabled=false;}
 };
 $('batch-post').onclick=async()=>{
   if(busy||!batchPreview.length)return;
   const plan=batchPreview.slice(),mapping=batchMapping(),from=$('from').value,to=$('to').value;
   if(!window.confirm('Post '+plan.length+' reviewed vouchers for '+mapping.branch+'? Verify that none of these movements is already included in opening balances. Posted vouchers cannot be edited or deleted.'))return;
   busy=true;$('batch-post').disabled=$('batch-preview').disabled=true;let posted=0,skipped=0;
   try{
     check();
     const ids=await reserveNextDocumentIds(db,'accounting_vouchers','VCH',plan.length,true);
     for(let i=0;i<plan.length;i++){
       check();const proposed=plan[i],id=ids[i];
       const outcome=await runTransaction(db,async tx=>{
         check();
         const ref=doc(db,'accounting_vouchers',id),link=doc(db,'accounting_voucher_links',proposed.sourceId);
         const [current,prior,collision]=await Promise.all([tx.get(doc(db,'transactions',proposed.sourceId)),tx.get(link),tx.get(ref)]);
         if(prior.exists())return 'skipped';
         if(collision.exists())throw Error('Reserved voucher ID already exists.');
         if(!current.exists()||!samePosting(proposed,proposePatientPosting({...current.data(),id:current.id},accounts,mapping,from,to)))return 'skipped';
         // Check the current source identity and both ledger definitions before posting.
         const patientId=proposed.type==='Sales'?proposed.debitId:proposed.creditId;
         const targetId=proposed.type==='Sales'?proposed.creditId:proposed.debitId;
         const [master,target,patient]=await Promise.all([tx.get(doc(db,'ledger_masters',patientId)),tx.get(doc(db,'ledgers',targetId)),tx.get(doc(db,'patients',current.data().patientId))]);
         if(!master.exists()||!target.exists()||!patient.exists()||patient.data().branch!==proposed.branch)return 'skipped';
         const verifiedAccounts=[{...master.data(),id:master.id},{...target.data(),id:target.id,subgroup:target.data().subgroup||target.data().category||''}];
         if(!samePosting(proposed,proposePatientPosting({...current.data(),id:current.id},verifiedAccounts,mapping,from,to)))return 'skipped';
         tx.set(ref,{...proposed,createdBy:uid,createdAt:serverTimestamp()});tx.set(link,{voucherId:id});return 'posted';
       });
       if(outcome==='posted')posted++;else skipped++;
       $('batch-status').textContent='Posted '+posted+' · skipped '+skipped+' · '+(i+1)+' / '+plan.length;
     }
     clearBatch('Posted '+posted+' voucher(s); skipped '+skipped+' changed or already-posted entries. Preview again for remaining entries.');
   }catch(e){clearBatch('Stopped after '+posted+' posted and '+skipped+' skipped: '+e.message+'. Preview again before retrying.');}
   finally{busy=false;$('batch-preview').disabled=false;lastRows=null;$('print').disabled=$('export').disabled=true;reportStatus('Generate the report again after posting.');}
 };
 $('report').onchange=()=>{$('account-field').hidden=$('report').value!=='ledger';};
 function table(headers,rows){
   const table=$('report-output').querySelector('table'),tr=document.createElement('tr');
   for(const h of headers){const th=document.createElement('th');th.textContent=h;tr.append(th);}
   table.tHead.replaceChildren(tr);const body=table.tBodies[0];body.replaceChildren();
   for(const values of rows){const row=body.insertRow();for(const value of values)row.insertCell().textContent=String(value??'');}
   lastRows=[headers,...rows];$('print').disabled=$('export').disabled=false;
 }
 $('run').onclick=async()=>{
   if(busy)return;busy=true;$('run').disabled=true;$('print').disabled=$('export').disabled=true;lastRows=null;
   try{
     check();const from=$('from').value,to=$('to').value,kind=$('report').value;
     if(!dateOK(from)||!dateOK(to)||from>to)throw Error('Select a valid report period.');
     if(kind==='ledger'&&!$('account').value)throw Error('Select a ledger.');
     reportStatus('Reading requested accounting records…');
     await loadAccounts();
     const audit=kind==='unposted'||$('verify-legacy').checked;
     const periodOnly=!audit&&['day','profit'].includes(kind);
     // Full legacy validation is intentionally opt-in; routine statements only
     // read vouchers through the closing date (or just period movements).
     const voucherRead=audit?all('accounting_vouchers'):all('accounting_vouchers',[where('date','<=',to),...(periodOnly?[where('date','>=',from)]:[])],'date');
     const [vouchers,links,legacy]=await Promise.all([voucherRead,audit?all('accounting_voucher_links'):Promise.resolve([]),audit?all('transactions'):Promise.resolve([])]);
     const voucherMap=new Map(vouchers.map(v=>[v.id,v]));
     const legacyMap=new Map(legacy.map(t=>[t.id,t]));
     const linked=new Set(), sourceIssues=[];
     for(const l of links){
       const v=voucherMap.get(l.voucherId),t=legacyMap.get(l.id);
       if(!v||!t||v.sourceId!==l.id){sourceIssues.push(l.id+': missing or inconsistent source link');continue;}
       let amount;
       try{amount=moneyPaise(t.type==='Receipt'?t.cashIn:t.cashOut);}catch{amount=null;}
       if(v.amountPaise!==amount||v.date!==(t.dateKey||t.date)||v.branch!==t.branch||v.type!==typeMap[t.type]){
         sourceIssues.push(l.id+': transaction changed after posting');continue;
       }
       linked.add(l.id);
     }
     const unposted=legacy.filter(t=>!linked.has(t.id)&&(!(t.dateKey||t.date)||!dateOK(t.dateKey||t.date)||(t.dateKey||t.date)<=to));
     const result=makeReport(accounts,vouchers,from,to), rows=result.rows;
     const names=new Map(rows.map(a=>[a.id,a.name]));
     const period=vouchers.filter(v=>v.date>=from&&v.date<=to).sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
     reportName=$('report').selectedOptions[0].textContent+' · '+from+' to '+to;
     $('report-title').textContent=reportName;
     if(kind==='day')table(['ID','Date','Type','Branch','Debit ledger','Credit ledger','Amount','Source','Narration'],period.map(v=>[v.id,v.date,v.type,v.branch,names.get(v.debitId)||v.debitId,names.get(v.creditId)||v.creditId,currency(v.amountPaise),v.sourceId,v.narration]));
     if(kind==='unposted'){
       table(['Transaction ID','Date','Type','Branch','Name','Money in','Money out'],unposted.map(t=>[t.id,t.dateKey||t.date,t.type,t.branch,t.name,t.cashIn,t.cashOut]));
       for(const row of $('report-output').querySelector('tbody').rows){
         const id=row.cells[0].textContent;
         if(links.some(l=>l.id===id))continue;
         const button=document.createElement('button');button.type='button';button.className='btn btn-outline';button.textContent='Post';
         button.addEventListener('click',()=>{$('source').value=id;$('source-load').click();$('entry').scrollIntoView({block:'start',behavior:'smooth'});});
         row.cells[0].append(document.createElement('br'),button);
       }
     }
     if(kind==='ledger'){
       const a=rows.find(x=>x.id===$('account').value);if(!a)throw Error('Ledger not found.');
       let balance=a.opening;
       const lines=[['Opening','','','','',side(balance)]];
       for(const v of period.filter(v=>v.debitId===a.id||v.creditId===a.id)){
         const dr=v.debitId===a.id;balance+=(dr?1:-1)*v.amountPaise;
         lines.push([v.id,v.date,names.get(dr?v.creditId:v.debitId)||'Unknown',dr?currency(v.amountPaise):'',dr?'':currency(v.amountPaise),side(balance)]);
       }
       lines.push(['Closing','','','','',side(balance)]);
       table(['Voucher','Date','Particulars','Debit','Credit','Balance'],lines);
     }
     if(kind==='trial'){
       const dr=rows.reduce((n,a)=>n+Math.max(a.closing,0),0),cr=rows.reduce((n,a)=>n+Math.max(-a.closing,0),0);
       table(['Ledger ID','Ledger','Group','Opening','Debit turnover','Credit turnover','Closing Dr','Closing Cr'],[...rows.map(a=>[a.id,a.name,a.group,side(a.opening),currency(a.debit),currency(a.credit),currency(Math.max(a.closing,0)),currency(Math.max(-a.closing,0))]),['','TOTAL','',side(result.totals.opening),currency(result.totals.debit),currency(result.totals.credit),currency(dr),currency(cr)]]);
     }
     if(kind==='profit'){
       const pl=rows.filter(a=>['Income','Expenses'].includes(a.group)),income=pl.filter(a=>a.group==='Income').reduce((s,a)=>s+a.credit-a.debit,0),expense=pl.filter(a=>a.group==='Expenses').reduce((s,a)=>s+a.debit-a.credit,0);
       table(['Ledger','Group','Period amount'],[...pl.map(a=>[a.name,a.group,currency(a.group==='Income'?a.credit-a.debit:a.debit-a.credit)]),['Total income','',currency(income)],['Total expenses','',currency(expense)],['Net profit / (loss)','',currency(income-expense)]]);
     }
     if(kind==='balance'){
       const bs=rows.filter(a=>['Assets','Liability'].includes(a.group)),assets=bs.filter(a=>a.group==='Assets').reduce((s,a)=>s+a.closing,0),liabilities=bs.filter(a=>a.group==='Liability').reduce((s,a)=>s-a.closing,0),earnings=rows.filter(a=>['Income','Expenses'].includes(a.group)).reduce((s,a)=>s-a.closing,0);
       table(['Ledger','Group','Closing balance'],[...bs.map(a=>[a.name,a.group,side(a.closing)]),['Total assets','',currency(assets)],['Liabilities / capital','',currency(liabilities)],['Cumulative earnings','',currency(earnings)],['Difference','',currency(assets-liabilities-earnings)]]);
     }
     const unknown=rows.filter(a=>!['Assets','Liability','Income','Expenses'].includes(a.group)&&(a.opening||a.debit||a.credit));
     const warnings=[audit?(unposted.length?unposted.length+' legacy transactions remain unposted through the report end date.':'All loaded legacy transactions through the report end date have links.'):'Legacy completeness not checked. Run the reconciliation report or enable full legacy verification before financial use.',periodOnly?'Period movement only; opening/closing balances not checked.':result.totals.closing?'Opening or closing balances do not balance.':'Debit and credit balances agree.',unknown.length?unknown.length+' accounts require classification.':'',sourceIssues.length?sourceIssues.length+' linked sources require reconciliation. '+sourceIssues.slice(0,3).join('; '):'',...result.issues.slice(0,5)];
     reportStatus(warnings.filter(Boolean).join(' ')+' Reports include posted vouchers only; opening balances are company-wide. Reconcile before financial use.');
   }catch(e){reportStatus(e.message);$('report-title').textContent='';$('report-output').querySelector('thead').replaceChildren();$('report-output').querySelector('tbody').replaceChildren();}
   finally{busy=false;$('run').disabled=false;}
 };
 $('print').onclick=()=>{
   if(!lastRows)return;const w=window.open('','_blank');if(!w){reportStatus('Allow popups to print.');return;}
   w.document.title=reportName;
   const heading=w.document.createElement('h2');heading.textContent=reportName;w.document.body.append(heading);
   const note=w.document.createElement('p');note.textContent=$('report-status').textContent;w.document.body.append(note);
   const style=w.document.createElement('style');style.textContent='body{font:12px Arial;margin:24px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #aaa;padding:6px;text-align:left}tr{break-inside:avoid}';w.document.head.append(style);
   const printable=w.document.importNode($('report-output').querySelector('table'),true);printable.querySelectorAll('button').forEach(b=>b.remove());w.document.body.append(printable);w.focus();w.print();
 };
 $('export').onclick=()=>{
   if(!lastRows)return;const escape=v=>'"'+String(v??'').replace(/^[=+@-]/,"'$&").replace(/"/g,'""')+'"';
   const csv=[['Report',reportName],['Reconciliation',$('report-status').textContent],...lastRows].map(r=>r.map(escape).join(',')).join('\r\n');
   const url=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));
   const a=document.createElement('a');a.href=url;a.download='accounting-report.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
}
