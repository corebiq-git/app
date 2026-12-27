'use strict';
const fs=require('node:fs'),crypto=require('node:crypto');
const r=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
if(!/^[a-f0-9]{40}$/.test(r.commit)||r.commit!==process.env.GITHUB_SHA)throw Error('Invalid revision');
const severity=x=>x.category==='Code quality'?'high':x.category==='Firebase queries'?'medium':'low';
const findings=r.findings.map(x=>({id:crypto.createHash('sha256').update(JSON.stringify([x.category,x.file,x.line,x.message])).digest('hex').slice(0,24),category:x.category,file:x.file,line:x.line||0,message:x.message.slice(0,200),severity:severity(x)})).sort((a,b)=>['high','medium','low'].indexOf(a.severity)-['high','medium','low'].indexOf(b.severity)).slice(0,300);
const report={commit:r.commit,at:r.at,total:r.findings.length,findings};
const val=x=>typeof x==='string'?{stringValue:x}:typeof x==='number'?{integerValue:String(x)}:Array.isArray(x)?{arrayValue:{values:x.map(val)}}:{mapValue:{fields:Object.fromEntries(Object.entries(x).map(([k,v])=>[k,val(v)]))}};
(async()=>{const res=await fetch('https://firestore.googleapis.com/v1/projects/cmp0001-stracare/databases/cmdb-p0001-stracare/documents/developer_audit_reports/'+r.commit,{method:'PATCH',headers:{Authorization:'Bearer '+process.env.AUDIT_ACCESS_TOKEN,'Content-Type':'application/json'},body:JSON.stringify({fields:val(report).mapValue.fields})});if(!res.ok)throw Error('Audit synchronization HTTP '+res.status);console.log('Synced bounded audit report');})().catch(e=>{console.error(e.message);process.exitCode=1;});
