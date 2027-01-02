const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '../modules/crm/appointments/appointments.js'), 'utf8');
const start = source.indexOf('window.saveAppointment=async()=>');
const end = source.indexOf('const pendingAppointmentSyncs=', start);
const save = source.slice(start, end);
const syncStart = source.indexOf('async function syncAppointmentTransactions(');
const syncEnd = source.indexOf('window.viewNotes=', syncStart);
const billing = source.slice(syncStart, syncEnd);

test('appointment persists only after patient and ledger preflight', () => {
  assert.ok(start >= 0 && end > start, 'save handler found');
  const patient = save.indexOf("await setDoc(doc(db,'patients'");
  const master = save.indexOf("const masterId=window.currentUser?.role==='admin'");
  const appointment = save.indexOf('let appointmentId=id;');
  const synchronize = save.indexOf('await window.syncTransactions(appointmentId,payload)');
  assert.ok(patient >= 0 && patient < master, 'patient saved before master check');
  assert.ok(master < appointment, 'master checked before appointment write');
  assert.ok(appointment < synchronize, 'billing is invoked after appointment write');
  assert.match(save, /payload\.patientId=savedPatientId;/);
  assert.match(save, /payload\.masterId=masterId;/);
});

test('billing state is finalized in the same Firestore transaction as billing writes', () => {
  assert.match(source, /billingSyncStatus:'pending'/);
  assert.match(billing, /tx\.update\(aptRef,\{\.\.\.slots,billingSyncStatus:'complete',billingSyncedAt:serverTimestamp\(\)\}\)/);
  assert.match(billing, /Administrator reconciliation is required/);
});

test('patient module route and browser import use app-relative paths', () => {
  const routes = fs.readFileSync(path.join(__dirname, '../js/app-metadata.js'), 'utf8');
  const shell = fs.readFileSync(path.join(__dirname, '../js/index.js'), 'utf8');
  const patientHtml = fs.readFileSync(path.join(__dirname, '../modules/crm/patients/patients.html'), 'utf8');
  assert.ok(routes.includes("'view-patients': 'modules/crm/patients/patients.html'"));
  assert.ok(patientHtml.includes('<script type="module" src="./patients.js"></script>'));
  assert.ok(shell.includes("new URL(filename, document.baseURI)"));
  assert.ok(shell.includes("scriptUrl.searchParams.set('careRelease'"));
  assert.ok(shell.includes("await import(scriptUrl.href)"));
  assert.ok(shell.includes("routeError"));
});

test('pending branch bookings cannot post unverified payments', () => {
  assert.ok(save.includes("const branchBooking=!id && profile?.role==='user'"));
  assert.ok(save.includes('if(pendingReason && !branchBooking)throw'));
  assert.ok(save.includes('if(!pendingReason && (!payload.patientId || !payload.masterId))throw'));
  assert.ok(save.includes('if(!pendingReason)await window.syncTransactions(appointmentId,payload)'));
  assert.ok(save.includes('No payment was posted.'));
});

test('existing appointment edits verify branch and reuse patient links without patient writes', () => {
  const marker = save.indexOf('// An appointment payment/update is not a patient registration');
  const createBranch = save.indexOf("    }else{\n    stage='patient lookup';", marker);
  assert.ok(marker >= 0 && createBranch > marker, 'existing updates have an isolated branch');
  const edit = save.slice(marker, createBranch);
  assert.match(edit, /await getDoc\(doc\(db,'appointments',id\)\)/);
  assert.match(edit, /existing\.branch!==payload\.branch/);
  assert.match(edit, /existing\.branchId!==payload\.branchId/);
  assert.match(edit, /if\(patientChanged\)/);
  assert.match(edit, /if\(!existing\.patientId\)/);
  assert.match(edit, /payload\.patientId=existing\.patientId/);
  assert.match(edit, /payload\.masterId=existing\.masterId/);
  assert.doesNotMatch(edit, /setDoc\(doc\(db,'patients'/);
  assert.doesNotMatch(edit, /reserveNextDocumentIds\(db,'patients'/);
});

test('missing appointment ledger uses guarded resolver and registration provisions branch ledger',()=>{
  assert.match(save,/ensureCarePatientLedger\(existing\.patientId,id\)/);
  assert.match(save,/ensureCarePatientLedger\(savedPatientId\)/);
  const patients=fs.readFileSync(path.join(__dirname,'../modules/crm/patients/patients.js'),'utf8');
  assert.match(patients,/await ensureCarePatientLedger\(generatedId\)/);
  const functions=fs.readFileSync(path.join(__dirname,'../functions/index.js'),'utf8');
  const resolver=functions.slice(functions.indexOf('exports.ensureCarePatientLedger ='));
  assert.match(resolver,/data\.branch!==p\.branch/);
  assert.match(resolver,/appointment\.patientId!==patientId/);
  assert.match(resolver,/candidates\.length>1/);
  assert.match(resolver,/tx\.create\(linkRef/);
  assert.match(resolver,/financial ledger conflicts/);
  assert.doesNotMatch(resolver,/tx\.(?:update|set|create)\(db\.doc\('transactions\//);
});
