import {getFirestore,FieldValue} from 'firebase-admin/firestore';
import {onCall,HttpsError} from 'firebase-functions/v2/https';
import {createHash} from 'node:crypto';
const definitions={staff:{prefix:'STF',roles:['super-admin','admin','branch-manager']},serviceCategories:{prefix:'CAT',roles:['super-admin','admin','branch-manager']},ledgers:{prefix:'LGR',roles:['super-admin','admin','accountant']}};
const valid=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(v);
export const createMaster=onCall({region:'asia-south1',enforceAppCheck:true},async req=>{
 if(!req.auth)throw new HttpsError('unauthenticated','Sign in required');
 const {kind,branchId,requestId,name,accountType}=req.data||{};const def=Object.hasOwn(definitions,kind)?definitions[kind]:null;
 if(!def||!valid(branchId)||!valid(requestId)||typeof name!=='string'||!name.trim()||name.length>120||(kind==='ledgers'&&!['asset','liability','equity','income','expense'].includes(accountType)))throw new HttpsError('invalid-argument','Invalid master data');
 const db=getFirestore(),uid=req.auth.uid,year=new Intl.DateTimeFormat('en-GB',{year:'numeric',timeZone:'Asia/Kolkata'}).format(new Date());
 const fields={name:name.trim(),...(kind==='ledgers'?{accountType}:{})};
 const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
 return db.runTransaction(async tx=>{
 const p=(await tx.get(db.doc('users/'+uid))).data();if(p?.active!==true||!def.roles.includes(p.role)||!valid(p.organizationId)||!Array.isArray(p.branchIds)||!p.branchIds.includes(branchId))throw new HttpsError('permission-denied','Access restricted');
 const org=p.organizationId,b=(await tx.get(db.doc('branches/'+branchId))).data();if(b?.active!==true||b.organizationId!==org)throw new HttpsError('permission-denied','Branch unavailable');
 const op=db.doc('operationRequests/'+hash([org,uid,kind,requestId])),fingerprint=hash([branchId,fields]),prior=(await tx.get(op)).data();if(prior){if(prior.fingerprint!==fingerprint)throw new HttpsError('already-exists','Request conflict');return prior.result}
 const unique=db.doc('masterKeys/'+hash([org,branchId,kind,fields.name.normalize('NFKC').toLowerCase()]));if((await tx.get(unique)).exists)throw new HttpsError('already-exists','Master name exists');
 const counter=db.doc('counters/'+org+'_'+def.prefix+'_'+year),last=(await tx.get(counter)).data()?.last??0;if(!Number.isSafeInteger(last)||last<0||last>=9999)throw new HttpsError('resource-exhausted','Counter unavailable');
 const ref=db.collection(kind).doc(),result={documentId:ref.id,businessId:def.prefix+year.slice(-2)+'-'+String(last+1).padStart(4,'0')};
 tx.set(counter,{last:last+1,organizationId:org,year},{merge:true});tx.create(ref,{...fields,...result,organizationId:org,branchId,active:true,createdBy:uid,createdAt:FieldValue.serverTimestamp()});tx.create(unique,{documentId:ref.id});tx.create(op,{fingerprint,result,createdAt:FieldValue.serverTimestamp()});tx.create(db.collection('auditLogs').doc(),{organizationId:org,branchId,actorUid:uid,action:kind+'.create',targetId:ref.id,createdAt:FieldValue.serverTimestamp()});return result;
 });
});