'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const {validateAuditReport}=require('../functions/scripts/developer-audit-validator.cjs');
const valid={commit:'a'.repeat(40),at:new Date().toISOString(),total:1,findings:[{id:'b'.repeat(24),category:'CSS',file:'css/care-theme.css',line:12,message:'Review shared token',severity:'low'}]};
test('Audit publisher validates bounded diagnostic-only payloads',()=>{
 const parsed=validateAuditReport(valid);assert.equal(parsed.source,'github-actions');
 assert.deepEqual(parsed.findings,valid.findings);
 for(const invalid of [
 {...valid,commit:'../secret'},
 {...valid,total:0},
 {...valid,findings:[{...valid.findings[0],file:'../patients/private.json'}]},
 {...valid,findings:[{...valid.findings[0],severity:'critical'}]},
 {...valid,findings:[{...valid.findings[0],message:'x'.repeat(250)}]},
 {...valid,findings:Array.from({length:301},(_,i)=>({...valid.findings[0],id:i.toString(16).padStart(24,'0')})),total:301}
 ])assert.throws(()=>validateAuditReport(invalid));
});
test('Developer audit is located independently and allowed for verified Super Admin or registered Developer',()=>{
 const f=read('functions/index.js'),ui=read('modules/developer/developer.js'),routes=read('js/app-metadata.js');
 assert.match(f,/async function requireDeveloperAuditRole\(/);
 assert.match(f,/profile\?\.role === 'developer'/);
 assert.match(f,/isSuperAdminIdentity\(request\.auth\) && profile\?\.role === 'admin'/);
 assert.match(ui,/data\.canAudit !== true/);
 assert.match(routes,/'view-developer': 'modules\/developer\/developer\.html'/);
});
test('CI synchronization uses Google identity token verified at target audience rather than Firestore client write',()=>{
 const f=read('functions/index.js'),ci=fs.readFileSync(path.join(root,'..','.github/workflows/care-admin-system-audit.yml'),'utf8'),script=read('scripts/audit/sync-audit.cjs');
 assert.match(f,/auditTokenVerifier\.verifyIdToken/);
 assert.match(f,/AUDIT_WRITER_EMAIL/);
 assert.match(ci,/token_format: id_token/);
 assert.match(ci,/workflow_run:/);
 assert.match(script,/publishDeveloperAudit/);
 assert.doesNotMatch(script,/firestore\.googleapis\.com/);
});

test('Verified Super Admin can refresh and print audit; legacy developer-role-only gates absent',()=>{
 const js=read('modules/developer/developer.js');
 assert.doesNotMatch(js,/workspace\?\.role\s*===\s*'developer'/);
 assert.match(js,/if\(workspace\?\.canAudit===true\)void syncAudit\(\)/);
 assert.match(js,/if\(workspace\?\.canAudit===true\)renderRuntime\(\)/);
});

test('Non-superadmin Developer can audit without account-provisioning or approval UI',()=>{
 const js=read('modules/developer/developer.js');
 const html=read('modules/developer/developer.html');
 assert.match(js,/provisioning\.hidden = data\.isSuperAdmin !== true/);
 assert.match(js,/byId\('approval-panel'\)\.hidden = data\.isSuperAdmin !== true/);
 assert.match(html,/id="developer-approval-panel"/);
});

test('Developer role can open independent Developer menu but not other restricted modules',()=>{
 const s=read('js/index.js');
 assert.match(s,/moduleId === 'view-developer' && user\.role === 'developer' && action === 'view'/);
 assert.match(s,/target === 'view-developer' && isDeveloper/);
 assert.match(s,/const privateDeveloperViews = new Set/);
});
