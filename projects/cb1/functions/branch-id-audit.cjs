// Run with authorized Application Default Credentials from functions directory.
// Read-only: never writes Firestore or prints patient/user identifiers.
const {initializeApp}=require('firebase-admin/app');
const {getFirestore}=require('firebase-admin/firestore');
initializeApp({projectId:'cmp0001-stracare'});
const db=getFirestore('cmdb-p0001-stracare');
const norm=v=>typeof v==='string'?v.trim().toLowerCase():'';
const canonical=v=>{const m=String(v||'').match(/^(?:BRN|BRA|B)[-_ ]*0*(\d+)$/i);const n=m?Number(m[1]):0;return Number.isSafeInteger(n)&&n>0?'BRN-'+String(n).padStart(4,'0'):'';};
async function main(){
 const master=await db.collection('branches').get();
 const byName=new Map(),byId=new Map();
 for(const d of master.docs){
  const name=d.get('name'),id=canonical(d.id);
  if(!id||id!==d.id||!norm(name)||byId.has(id))throw Error('Invalid branch master identifier or name');
  byId.set(id,name);
  const k=norm(name);byName.set(k,[...(byName.get(k)||[]),id]);
 }
 console.log(JSON.stringify({branches:[...byId].map(([id,name])=>({id,name})),duplicateNormalizedNames:[...byName].filter(([,ids])=>ids.length>1).map(([name])=>name)}));
 for(const collection of ['users','staff','therapists','daily_attendance','leave_requests','patients','appointments','booking_requests','transactions','ledgers','payroll']){
  const counts={exact:0,missingId:0,legacyId:0,nameMismatch:0,conflict:0,unresolved:0,excluded:0};
  const stream=db.collection(collection).stream();
  for await(const d of stream){
   const x=d.data();
   if(collection==='users'&&x.role!=='user'){counts.excluded++;continue;}
   const candidates=byName.get(norm(x.branch))||[];
   const id=canonical(x.branchId);
   if(candidates.length!==1){counts.unresolved++;continue;}
   if(x.branchId&&(!id||!byId.has(id)||id!==candidates[0])){counts.conflict++;continue;}
   if(!x.branchId)counts.missingId++;
   else if(x.branchId!==id)counts.legacyId++;
   if(x.branch!==byId.get(candidates[0]))counts.nameMismatch++;
   if(x.branchId===candidates[0]&&x.branch===byId.get(candidates[0]))counts.exact++;
  }
  console.log(JSON.stringify({collection,...counts}));
 }
}
main().catch(e=>{console.error('Audit failed:',e.code||e.message);process.exitCode=1;});
