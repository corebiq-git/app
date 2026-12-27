'use strict';
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const root=path.resolve(__dirname,'../..');
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?(['node_modules','.git'].includes(e.name)?[]:walk(path.join(d,e.name))):[path.join(d,e.name)]);
const files=walk(root).filter(f=>!f.includes('/reports/'));
const sources=files.filter(f=>/\.(css|html|js|mjs|cjs)$/.test(f));
const contents=new Map(sources.map(f=>[f,fs.readFileSync(f,'utf8')]));
const findings=[];const add=(category,f,line,message)=>findings.push({category,file:path.relative(root,f),line,message});
for(const [f,s] of contents){
 if(f.endsWith('.css')){
  const seen=new Set();
  for(const m of s.matchAll(/(?:^|})\s*([^{}@]+)\{/g)){
   const selector=m[1].trim().replace(/\s+/g,' ');
   if(seen.has(selector))add('CSS',f,s.slice(0,m.index).split('\n').length,'Repeated selector candidate: '+selector.slice(0,180));
   seen.add(selector);
  }
 }
 const lines=s.split('\n');
 lines.forEach((l,i)=>{
  if(f.endsWith('.css')&&/!important/.test(l))add('CSS',f,i+1,'Review important declaration');
  if(f.endsWith('.css')&&/#[0-9a-f]{6}\b/i.test(l))add('CSS',f,i+1,'Review literal colour against shared tokens');
  if(/\bgetDocs\s*\(\s*collection\s*\(/.test(l))add('Firebase queries',f,i+1,'Potential unbounded collection read; verify scope');
  if(/\bonSnapshot\s*\(/.test(l))add('Firebase queries',f,i+1,'Review listener lifecycle and scope');
 });
 if(/\.(js|mjs|cjs)$/.test(f)){const r=cp.spawnSync(process.execPath,['--check',f],{encoding:'utf8',timeout:10000});if(r.status!==0)add('Code quality',f,null,'JavaScript syntax check failed or unavailable');}
}
const refs=[...contents.values()].join('\n');
for(const f of sources){if(!refs.includes(path.basename(f))&&!/\/(tests|scripts|functions|firebase)\//.test(f))add('Unused files',f,null,'Candidate only: filename not found in scanned text; verify dynamic routes');}
const report={at:new Date().toISOString(),commit:process.env.GITHUB_SHA||null,files:files.length,bytes:files.reduce((n,f)=>n+fs.statSync(f).size,0),findings,limitations:['Heuristic findings, not proof of dead code or billed reads','Security and regression results are separate CI jobs']};
fs.writeFileSync(process.argv[2]||'system-audit.json',JSON.stringify(report,null,2));
console.log(JSON.stringify({files:report.files,findings:findings.length}));
