// Pure read-only discrepancy classifier. No patient names or mobile numbers returned.
export function classifyAppointmentLinks({appointments,patients,transactions,links,masters}) {
 const norm=v=>String(v??'').trim().toLowerCase();
 const key=r=>JSON.stringify([norm(r.branch),String(r.mobile??'').trim().replace(/^\+91\s*/,'')]);
 const valid=r=>!!norm(r.branch)&&/^\d{10}$/.test(JSON.parse(key(r))[1]);
 const byId=new Map(patients.map(p=>[p.id,p])), groups=new Map(), bills=new Map();
 for(const p of patients){if(!valid(p))continue;const k=key(p);groups.set(k,[...(groups.get(k)||[]),p]);}
 for(const t of transactions){if(t.linkedAptId&&!t.linkedPayrollId)bills.set(t.linkedAptId,[...(bills.get(t.linkedAptId)||[]),t]);}
 const lm=new Map(links.map(l=>[l.id,l])), mm=new Map(masters.map(m=>[m.id,m]));
 return appointments.map(a=>{
  const issues=[];let p=byId.get(a.patientId);
  if(!a.patientId){issues.push('missing_patient_id');const matches=valid(a)?groups.get(key(a))||[]:[];if(matches.length===1)p=matches[0];else issues.push(matches.length?'ambiguous_patient':'missing_patient');}
  else if(!p||norm(p.branch)!==norm(a.branch)){issues.push('invalid_patient_link');p=undefined;}
  let master;
  if(p){const l=lm.get(encodeURIComponent('patients:'+p.id));master=l&&mm.get(l.masterId);if(!master||l.sourceCollection!=='patients'||l.sourceId!==p.id||master.sourceCollection!=='patients'||master.sourceId!==p.id){issues.push('missing_or_invalid_ledger');master=undefined;}else if(a.masterId!==master.id)issues.push('appointment_ledger_mismatch');}
  const amount=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null;
  const fee=amount(a.fee),advance=amount(a.advance), rows=bills.get(a.id)||[];
  if(fee===null||advance===null)issues.push('invalid_amount');
  const cancelled=['cancelled','canceled'].includes(norm(a.status));
  for(const [type,value] of [['Sales',fee],['Receipt',advance]]){
   const found=rows.filter(t=>t.type===type);
   if(!cancelled&&value>0&&!found.length)issues.push('missing_'+type.toLowerCase());
   if(found.length>1)issues.push('duplicate_'+type.toLowerCase());
   if(found.some(t=>norm(t.branch)!==norm(a.branch)||!p||t.patientId!==p.id||!master||t.masterId!==master.id))issues.push('invalid_'+type.toLowerCase()+'_link');
  }
  return {appointmentId:a.id,branch:String(a.branch??''),patientId:p?.id??null,masterId:master?.id??null,fee,advance,issues,zeroValue:fee===0&&advance===0,cancelled};
 });
}
