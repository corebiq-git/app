const test = require('node:test');
const assert = require('node:assert/strict');
const {evaluateGroup, planGroups} = require('../functions/scripts/patient-recovery-core.cjs');
const appointment = (id, overrides={}) => ({id,name:'Jane Patient',mobile:'9876543210',branch:'Nadapuram',...overrides});

test('new patient group includes repeated appointments once',()=>{
 const result=evaluateGroup([appointment('APT-0001'),appointment('APT-0002')],[],'APT-0001');
 assert.equal(result.ready,true);
 assert.equal(result.action,'create_patient');
 assert.deepEqual(result.appointmentIds,['APT-0001','APT-0002']);
 assert.deepEqual(result.pendingIds,['APT-0001','APT-0002']);
 assert.equal(planGroups([appointment('APT-0001'),appointment('APT-0002')],[]).candidates.length,1);
});
test('existing patient can be linked without a new patient',()=>{
 const result=evaluateGroup([appointment('APT-0001')],[appointment('PAT-0001')],'APT-0001');
 assert.equal(result.action,'link_existing');
 assert.equal(result.patientId,'PAT-0001');
});
test('different names sharing a branch and phone number require manual review',()=>{
 const result=evaluateGroup([appointment('APT-0001'),appointment('APT-0002',{name:'Other'})],[],'APT-0001');
 assert.equal(result.ready,false);
 assert.equal(result.reason,'identity_conflict');
});
test('stale patient IDs and multiple existing patients block writes',()=>{
 assert.equal(evaluateGroup([appointment('APT-0001',{patientId:'PAT-0999'})],[],'APT-0001').ready,false);
 assert.equal(evaluateGroup([appointment('APT-0001')],[appointment('PAT-0001'),appointment('PAT-0002')],'APT-0001').ready,false);
});
test('branch ID differences, malformed identity, and group size are rejected',()=>{
 assert.equal(evaluateGroup([appointment('APT-0001',{branchId:'BRN-0001'}),appointment('APT-0002',{branchId:'BRN-0002'})],[],'APT-0001').reason,'identity_conflict');
 assert.equal(evaluateGroup([appointment('APT-0001',{mobile:'garbled'})],[],'APT-0001').ready,false);
 assert.equal(evaluateGroup(Array.from({length:101},(_,i)=>appointment('APT-'+String(i).padStart(4,'0'))),[],'APT-0000').reason,'group_too_large');
});
test('repeat invocation is idempotent',()=>{
 const a=appointment('APT-0001',{patientId:'PAT-0001'});
 const p=appointment('PAT-0001');
 const result=evaluateGroup([a],[p],'APT-0001');
 assert.equal(result.ready,true);
 assert.deepEqual(result.pendingIds,[]);
});
