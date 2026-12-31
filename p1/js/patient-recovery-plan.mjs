// Recovery preview only. Shared phone numbers and conflicting names require review.
export function planPatientRecovery(appointments, patients) {
 const norm=v=>String(v??'').trim().toLowerCase().replace(/\s+/g,' ');
 const mobile=v=>String(v??'').trim().replace(/^\+91\s*/,'');
 const key=r=>JSON.stringify([norm(r.branch),mobile(r.mobile)]);
 const valid=r=>norm(r.branch)&&/^\d{10}$/.test(mobile(r.mobile))&&norm(r.name);
 const groups=new Map(),existing=new Map(),byId=new Map(patients.map(p=>[p.id,p])),review=[];
 for(const p of patients){const k=key(p);existing.set(k,[...(existing.get(k)||[]),p]);}
 for(const a of appointments){if(!valid(a)){review.push({appointmentId:a.id,reason:'incomplete_identity'});continue;}const k=key(a);groups.set(k,[...(groups.get(k)||[]),a]);}
 const candidates=[];
 for(const [k,rows] of groups){
 const matches=existing.get(k)||[],names=new Set(rows.map(a=>norm(a.name)));
 const conflict=matches.length>1||names.size!==1||matches.some(p=>norm(p.name)!==norm(rows[0].name))||rows.some(a=>a.patientId&&(!byId.has(a.patientId)||matches.length!==1||matches[0].id!==a.patientId));
 if(conflict){for(const a of rows)review.push({appointmentId:a.id,reason:'conflicting_identity'});continue;}
 const a=rows[0];
 candidates.push({action:matches.length?'link_existing':'create_patient',patientId:matches[0]?.id??null,appointmentIds:rows.map(a=>a.id),patient:{name:String(a.name).trim(),mobile:mobile(a.mobile),branch:a.branch,age:a.age??'',gender:a.gender??'',category:a.category??'',location:a.location??''}});
 }
 return {candidates,review};
}
