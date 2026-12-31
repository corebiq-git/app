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

test('patient module route stays inside Care Admin and browser imports use deployed version', () => {
  const routes = fs.readFileSync(path.join(__dirname, '../js/app-metadata.js'), 'utf8');
  const shell = fs.readFileSync(path.join(__dirname, '../js/index.js'), 'utf8');
  const patientHtml = fs.readFileSync(path.join(__dirname, '../modules/crm/patients/patients.html'), 'utf8');
  assert.match(routes, /'view-patients': 'modules\\/crm\\/patients\\/patients.html'/);
  assert.match(patientHtml, /<script type="module" src="\\.\\/patients\\.js"><\\/script>/);
  assert.match(shell, /new URL\\(filename, document\\.baseURI\\)/);
  assert.match(shell, /scriptUrl\\.searchParams\\.set\\('careRelease'/);
  assert.match(shell, /await import\\(scriptUrl\\.href\\)/);
  assert.match(shell, /routeError/);
});
