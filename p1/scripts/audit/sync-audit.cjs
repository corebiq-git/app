'use strict';
const fs=require('node:fs');
const crypto=require('node:crypto');
const {validateAuditReport}=require('../../functions/scripts/developer-audit-validator.cjs');
const r=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
if(!/^[a-f0-9]{40}$/.test(r.commit)||r.commit!==process.env.GITHUB_SHA)throw Error('Invalid revision');
const severity=x=>x.category==='Code quality'?'high':x.category==='Firebase queries'?'medium':'low';
const findings=r.findings.map(x=>({
 id:crypto.createHash('sha256').update(JSON.stringify([x.category,x.file,x.line,x.message])).digest('hex').slice(0,24),
 category:x.category,file:x.file,line:x.line||0,message:x.message.slice(0,200),severity:severity(x)
})).sort((a,b)=>['high','medium','low'].indexOf(a.severity)-['high','medium','low'].indexOf(b.severity)).slice(0,300);
const report=validateAuditReport({commit:r.commit,at:r.at,total:r.findings.length,findings});
(async()=>{
 const token=process.env.AUDIT_ID_TOKEN;
 if(!token||token.length<100)throw Error('Missing CI identity token');
 const res=await fetch('https://us-central1-cmp0001-stracare.cloudfunctions.net/publishDeveloperAudit',{
 method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
 body:JSON.stringify(report),signal:AbortSignal.timeout(25000)
 });
 if(!res.ok)throw Error('Audit publication HTTP '+res.status);
 const result=await res.json();
 if(result.ok!==true||result.commit!==report.commit||result.received!==report.findings.length)throw Error('Invalid publication acknowledgement');
 console.log('Synchronized '+result.received+' findings for '+report.commit);
})().catch(e=>{console.error(e.message);process.exitCode=1;});
