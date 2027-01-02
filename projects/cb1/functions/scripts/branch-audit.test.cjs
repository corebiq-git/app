'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { canonicalId, catalogFromBranches, classifyRecord, verifiedBranchUpdate } = require('./branch-audit.cjs');
const catalog = catalogFromBranches([
  {id:'BRN-0001', name:'AZHIYUR '},
  {id:'BRN-0002', name:'CHOKLI'},
  {id:'BRN-0003', name:'MAHE'}
]);
test('canonical branch ID mapping', () => {
  assert.equal(canonicalId('B1'), 'BRN-0001');
  assert.equal(canonicalId('BRN-0005'), 'BRN-0005');
  assert.equal(canonicalId('garbage'), '');
});
test('exact name is valid regardless of trailing whitespace', () => {
  assert.equal(classifyRecord({branch:'AZHIYUR ', branchId:'B1'}, catalog).status, 'exact');
});
test('trailing spaces and case are safe only with unique branch', () => {
  assert.deepEqual(classifyRecord({branch:'AZHIYUR',branchId:'BRN-0001'},catalog), {
    status:'safe-candidate', from:'AZHIYUR', to:'AZHIYUR ', branchId:'BRN-0001'
  });
  assert.equal(classifyRecord({branch:'mahe'},catalog).status, 'safe-candidate');
});
test('unmatched name and conflicting branch ID are never treated as safe', () => {
  assert.equal(classifyRecord({branch:'AZHIYUR',branchId:'BRN-0002'},catalog).status, 'id-conflict');
  assert.equal(classifyRecord({branch:'Random Clinic'},catalog).status, 'unknown');
});
test('duplicate normalized branch names are ambiguous', () => {
  const duplicate = catalogFromBranches([
    {id:'BRN-0001', name:'A '}, {id:'BRN-0002', name:'a'}
  ]);
  assert.equal(classifyRecord({branch:' A'},duplicate).status, 'ambiguous');
});

test('exact registered name receives canonical ID without renaming', () => {
  assert.deepEqual(verifiedBranchUpdate({branch:'AZHIYUR '},catalog),{updates:{branchId:'BRN-0001'},targetId:'BRN-0001'});
  assert.deepEqual(verifiedBranchUpdate({branch:'AZHIYUR ',branchId:'B1'},catalog),{updates:{branchId:'BRN-0001'},targetId:'BRN-0001'});
  assert.equal(verifiedBranchUpdate({branch:'AZHIYUR ',branchId:'BRN-0001'},catalog),null);
});
test('unique normalized name receives corrected name plus canonical ID', () => {
  assert.deepEqual(verifiedBranchUpdate({branch:'az hiyur'},catalog),null);
  assert.deepEqual(verifiedBranchUpdate({branch:'az hiyur',branchId:'BRN-0001'},catalog),null);
  assert.deepEqual(verifiedBranchUpdate({branch:'AZHIYUR'},catalog),{updates:{branch:'AZHIYUR ',branchId:'BRN-0001'},targetId:'BRN-0001'});
});
test('conflicts, missing names, unknown names and invalid branch master IDs are excluded', () => {
  assert.equal(verifiedBranchUpdate({branch:'CHOKLI',branchId:'BRN-0001'},catalog),null);
  assert.equal(verifiedBranchUpdate({branch:''},catalog),null);
  assert.equal(verifiedBranchUpdate({branch:'UNKNOWN'},catalog),null);
  const bad=catalogFromBranches([{id:'random',name:'CHOKLI'}]);
  assert.equal(verifiedBranchUpdate({branch:'CHOKLI'},bad),null);
});
