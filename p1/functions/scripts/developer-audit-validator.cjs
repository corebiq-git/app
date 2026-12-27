'use strict';
const SHA=/^[a-f0-9]{40}$/;
const ISSUE=/^[a-f0-9]{24}$/;
const SEVERITIES=new Set(['high','medium','low']);
const CATEGORIES=new Set(['CSS','Firebase queries','Code quality','Unused files']);
function validateAuditReport(input){
  if(!input||typeof input!=='object'||Array.isArray(input))throw Error('Invalid audit report');
  const {commit,at,total,findings}=input;
  if(typeof commit!=='string'||!SHA.test(commit))throw Error('Invalid commit');
  if(typeof at!=='string'||at.length>40||!Number.isFinite(Date.parse(at))||Date.parse(at)>Date.now()+3600000)throw Error('Invalid audit timestamp');
  if(!Number.isSafeInteger(total)||total<0||total>100000)throw Error('Invalid finding total');
  if(!Array.isArray(findings)||findings.length>300||findings.length>total)throw Error('Invalid finding count');
  const ids=new Set();
  const safe=findings.map(x=>{
    if(!x||typeof x!=='object'||Array.isArray(x)||
       typeof x.id!=='string'||!ISSUE.test(x.id)||ids.has(x.id)||
       typeof x.category!=='string'||!CATEGORIES.has(x.category)||
       typeof x.file!=='string'||x.file.length<1||x.file.length>250||
       x.file.startsWith('/')||x.file.split(/[\\/]/).includes('..')||
       !Number.isSafeInteger(x.line)||x.line<0||x.line>1000000||
       typeof x.message!=='string'||x.message.length<1||x.message.length>200||
       !SEVERITIES.has(x.severity))throw Error('Invalid audit finding');
    ids.add(x.id);
    return {id:x.id,category:x.category,file:x.file,line:x.line,message:x.message,severity:x.severity};
  });
  return {commit,at,total,findings:safe,source:'github-actions'};
}
module.exports={validateAuditReport};
